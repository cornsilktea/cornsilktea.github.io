type ChessBotStyleName = "collector" | "grower" | "synergy";
type ChessBotLevel = "easy" | "normal";

abstract class ChessBotStyle {
  abstract readonly name: ChessBotStyleName;
  abstract levelTarget(round: number): number;
  abstract rerollBudget(p: ChessPlayer, round: number): number;
  abstract reserve(p: ChessPlayer, round: number): number;

  buyScore(p: ChessPlayer, id: ChessUnitId, focus: ReadonlySet<ChessTraitId>): number {
    const spec = ChessUnitBook.get(id);
    const owned = p.pieces.filter((x) => x.unit === id && x.star < 3).reduce((n, x) => n + x.copies, 0);
    let score = owned * 2 + spec.cost * 0.6;
    if (focus.has(spec.origin)) score += 1.5;
    if (focus.has(spec.role)) score += 1.2;
    return score;
  }
}

class ChessCollectorStyle extends ChessBotStyle {
  readonly name = "collector";
  levelTarget(round: number): number { return round < 5 ? 3 : round < 9 ? 4 : round < 13 ? 5 : round < 17 ? 6 : 7; }
  rerollBudget(p: ChessPlayer, round: number): number { return round >= 5 && p.gold > 8 ? p.gold - 8 : 0; }
  reserve(_p: ChessPlayer, round: number): number { return round >= 5 ? 6 : 0; }
  buyScore(p: ChessPlayer, id: ChessUnitId, focus: ReadonlySet<ChessTraitId>): number {
    const base = super.buyScore(p, id, focus);
    return ChessUnitBook.get(id).cost <= 2 ? base + 1.5 : base - 0.5;
  }
}

class ChessGrowerStyle extends ChessBotStyle {
  readonly name = "grower";
  levelTarget(round: number): number { return round < 4 ? 4 : round < 7 ? 5 : round < 10 ? 6 : 7; }
  rerollBudget(p: ChessPlayer, round: number): number { return p.level >= 6 && round >= 9 && p.gold > 10 ? p.gold - 10 : 0; }
  reserve(p: ChessPlayer): number { return p.level < 6 ? 4 : 0; }
  buyScore(p: ChessPlayer, id: ChessUnitId, focus: ReadonlySet<ChessTraitId>): number {
    return super.buyScore(p, id, focus) + (ChessUnitBook.get(id).cost - 2) * 0.6;
  }
}

class ChessSynergyStyle extends ChessBotStyle {
  readonly name = "synergy";
  levelTarget(round: number): number { return round < 4 ? 3 : round < 8 ? 5 : round < 12 ? 6 : 7; }
  rerollBudget(p: ChessPlayer, round: number): number { return round >= 8 && p.gold > 12 ? p.gold - 12 : 0; }
  reserve(_p: ChessPlayer, round: number): number { return round >= 4 ? 2 : 0; }
  buyScore(p: ChessPlayer, id: ChessUnitId, focus: ReadonlySet<ChessTraitId>): number {
    const spec = ChessUnitBook.get(id);
    return super.buyScore(p, id, focus) + (focus.has(spec.origin) ? 1 : 0) + (focus.has(spec.role) ? 1 : 0);
  }
}

class ChessBot {
  static readonly STYLES: readonly (() => ChessBotStyle)[] = [() => new ChessCollectorStyle(), () => new ChessGrowerStyle(), () => new ChessSynergyStyle()];
  static readonly BUY_LINE = 3;

  constructor(readonly id: string, readonly style: ChessBotStyle, readonly difficulty: ChessBotLevel, private readonly rng: ChessRng) {}

  static random(id: string, rng: ChessRng, level: ChessBotLevel = "normal"): ChessBot {
    return new ChessBot(id, rng.pick(ChessBot.STYLES)(), level, rng);
  }

  act(game: ChessGame): void {
    const p = game.player(this.id);
    if (!p.alive || game.phase !== "prep") return;
    this.takeOrbs(game, p);
    this.craft(game, p);
    this.levelUp(game, p);
    this.shop(game, p);
    this.arrange(game, p);
    this.equip(game, p);
  }

  private focus(p: ChessPlayer): Set<ChessTraitId> {
    const counts = ChessTraitBook.count(p.pieces.map((x) => x.unit));
    return new Set([...counts].sort((a, b) => b[1] - a[1]).slice(0, this.style.name === "synergy" ? 3 : 2).map((e) => e[0]));
  }

  private takeOrbs(game: ChessGame, p: ChessPlayer): void {
    while (p.orbs.length) {
      const offer = p.orbs[0];
      const pairable = offer.findIndex((m) => p.materials.includes(m));
      game.apply(this.id, { t: "orb", index: 0, choice: pairable >= 0 ? pairable : this.rng.int(offer.length) });
    }
  }

  private craft(game: ChessGame, p: ChessPlayer): void {
    while (p.materials.length >= 2) game.apply(this.id, { t: "craft", a: 0, b: 1 });
  }

  private levelUp(game: ChessGame, p: ChessPlayer): void {
    const target = this.style.levelTarget(game.round) - (this.difficulty === "easy" ? 1 : 0);
    while (p.level < target && p.gold >= ChessBalance.XP_COST + this.style.reserve(p, game.round)) {
      if (!game.apply(this.id, { t: "xp" }).ok) break;
    }
  }

  private shop(game: ChessGame, p: ChessPlayer): void {
    let budget = this.style.rerollBudget(p, game.round);
    if (this.difficulty === "easy") budget = Math.floor(budget / 3);
    for (let pass = 0; pass < 40; pass++) {
      this.buyGood(game, p);
      if (budget <= 0 || p.gold < ChessBalance.REROLL_COST) return;
      budget -= ChessBalance.REROLL_COST;
      game.apply(this.id, { t: "reroll" });
    }
  }

  private buyGood(game: ChessGame, p: ChessPlayer): void {
    for (let guard = 0; guard < ChessBalance.SHOP_SLOTS; guard++) {
      const focus = this.focus(p);
      let best = -1, bestScore = -Infinity;
      p.shop.slots.forEach((id, slot) => {
        if (!id) return;
        const score = this.style.buyScore(p, id, focus) + (p.board().length < p.level ? 2 : 0);
        if (score > bestScore) { bestScore = score; best = slot; }
      });
      if (best < 0 || bestScore < ChessBot.BUY_LINE) return;
      const id = p.shop.slots[best]!;
      if (p.gold < ChessUnitBook.get(id).cost) return;
      if (p.freeBench() < 0 && !this.makeRoom(game, p, id)) return;
      if (!game.apply(this.id, { t: "buy", slot: best }).ok) return;
    }
  }

  private makeRoom(game: ChessGame, p: ChessPlayer, wanted: ChessUnitId): boolean {
    const focus = this.focus(p);
    const bench = p.bench().filter((x) => x.unit !== wanted);
    if (!bench.length) return false;
    bench.sort((a, b) => this.value(p, a, focus) - this.value(p, b, focus));
    return game.apply(this.id, { t: "sell", key: bench[0].key }).ok;
  }

  private value(p: ChessPlayer, x: ChessPiece, focus: ReadonlySet<ChessTraitId>): number {
    const spec = ChessUnitBook.get(x.unit);
    const twins = p.pieces.filter((y) => y.unit === x.unit && y.star === x.star).length;
    return x.cost * x.copies * (1 + 0.35 * x.items.length) + (twins >= 2 ? 3 : 0) + (focus.has(spec.origin) ? 1.5 : 0) + (focus.has(spec.role) ? 1 : 0);
  }

  private arrange(game: ChessGame, p: ChessPlayer): void {
    const focus = this.focus(p);
    const ranked = [...p.pieces].sort((a, b) => this.value(p, b, focus) - this.value(p, a, focus));
    const fresh = ranked.filter((x, i) => ranked.findIndex((y) => y.unit === x.unit) === i);
    const chosen = [...fresh, ...ranked.filter((x) => !fresh.includes(x))].slice(0, p.level);
    for (const x of p.board()) {
      if (chosen.includes(x)) continue;
      const free = p.freeBench();
      if (free >= 0) game.apply(this.id, { t: "move", key: x.key, zone: "bench", spot: free });
    }
    const shift = this.rng.int(3) - 1;
    const fronts = chosen.filter((x) => ChessUnitBook.isFrontline(x.unit));
    const backs = chosen.filter((x) => !ChessUnitBook.isFrontline(x.unit));
    const plan = new Map<ChessPiece, number>();
    fronts.forEach((x, i) => plan.set(x, ChessBot.slotFor(3, i, shift)));
    backs.forEach((x, i) => plan.set(x, ChessBot.slotFor(0, i, shift)));
    for (let pass = 0; pass < 3; pass++) {
      for (const [x, cell] of plan) if (x.zone !== "board" || x.spot !== cell) game.apply(this.id, { t: "move", key: x.key, zone: "board", spot: cell });
    }
  }

  private static slotFor(row: number, i: number, shift: number): number {
    const order = ChessFormation.FRONT_ORDER;
    const r = i < order.length ? row : row === 3 ? 2 : 1;
    const col = (order[i % order.length] + shift + ChessHex.COLS) % ChessHex.COLS;
    return ChessHex.index(r, col);
  }

  private equip(game: ChessGame, p: ChessPlayer): void {
    for (let guard = 0; guard < 10 && p.gears.length; guard++) {
      const gear = p.gears[0];
      const tank = ChessItemBook.DEFENSIVE.has(gear);
      const board = p.board().filter((x) => x.items.length < ChessBalance.MAX_ITEMS);
      if (!board.length) return;
      const fits = board.filter((x) => ChessUnitBook.isFrontline(x.unit) === tank);
      const pool = fits.length ? fits : board;
      pool.sort((a, b) => b.cost * b.copies - a.cost * a.copies || b.items.length - a.items.length);
      if (!game.apply(this.id, { t: "equip", gear: 0, key: pool[0].key }).ok) return;
    }
  }
}
