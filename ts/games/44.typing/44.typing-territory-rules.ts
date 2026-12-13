type WordTerritoryCellKind = "plain" | "lucky" | "gold" | "bomb";
type WordTerritoryLuck = "spread" | "steal" | "shield" | "short" | "miss";
type WordTerritoryWordTier = "empty" | "steal" | "wall";
type WordTerritoryEventKind = "claim" | "steal" | "enclose" | "luck" | "bomb" | "meteorWarn" | "meteor" | "bombGift" | "blocked" | "end";

interface WordTerritoryEvent { kind: WordTerritoryEventKind; at: number; seat: number; from: number; cells: number[]; luck?: WordTerritoryLuck }

class WordTerritoryRules {
  static readonly RADIUS = 4;
  static readonly SEATS = 4;
  static readonly MATCH_MS = 60000;
  static readonly WALL_MS = 10000;
  static readonly SHIELD_MS = 7000;
  static readonly SHORT_COUNT = 3;
  static readonly ENCLOSE_MAX = 5;
  static readonly STEAL_COUNT = 2;
  static readonly STEAL_PER_RANK = 6;
  static readonly METEOR_ENABLED = false;
  static readonly METEOR_FIRST_MS = 20000;
  static readonly METEOR_EVERY_MS = 20000;
  static readonly METEOR_WARN_MS = 3000;
  static readonly COMEBACK_LEFT_MS = 10000;
  static readonly CATCHUP_EASY_RANK = 3;
  static readonly LUCK_BOX_RATIO = 0.15;
  static readonly LUCK_BOX_REFILL = 1;
  static readonly LUCK_GOLD = 8;
  static readonly LUCK_BOMB = 3;
  static readonly LUCK_METEOR_MIN = 12;
  static readonly LUCK_METEOR_MAX = 16;
  static readonly LUCK_METEOR_EMPTY = 0;
  static readonly LUCK_METEOR_CATCHUP = 12;
  static readonly LUCK_CATCHUP = 8;
  static readonly LUCK_SPREAD = 25;
  static readonly LUCK_STEAL = 20;
  static readonly LUCK_SHIELD = 20;
  static readonly LUCK_SHORT = 20;
  static readonly LUCK_MISS = 0;

  static catchupFactor(rank: number, strength: number): number {
    return 1 + strength * (Math.max(1, Math.min(WordTerritoryRules.SEATS, rank)) - 1) / (WordTerritoryRules.SEATS - 1);
  }
}

class WordTerritoryRandom {
  private state: number;

  constructor(seed: number) { this.state = (seed >>> 0) || 1; }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(count: number): number { return Math.floor(this.next() * count); }
  pick<T>(list: readonly T[]): T { return list[this.int(list.length)] as T; }

  shuffle<T>(list: T[]): T[] {
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const swap = list[i] as T;
      list[i] = list[j] as T;
      list[j] = swap;
    }
    return list;
  }

  weighted<T>(entries: readonly (readonly [T, number])[]): T {
    const total = entries.reduce((sum, [, weight]) => sum + Math.max(0, weight), 0);
    let roll = this.next() * total;
    for (const [value, weight] of entries) {
      roll -= Math.max(0, weight);
      if (roll < 0) return value;
    }
    return (entries[entries.length - 1] as readonly [T, number])[0];
  }
}

class WordTerritoryHex {
  static readonly DIRECTIONS: readonly (readonly [number, number])[] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  readonly q: number[] = [];
  readonly r: number[] = [];
  readonly neighbors: number[][] = [];
  readonly corners: number[];
  private readonly index = new Map<string, number>();

  constructor(readonly radius: number) {
    for (let q = -radius; q <= radius; q++) {
      for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) {
        this.index.set(q + "," + r, this.q.length);
        this.q.push(q);
        this.r.push(r);
      }
    }
    for (let i = 0; i < this.q.length; i++) {
      this.neighbors.push(WordTerritoryHex.DIRECTIONS.map(([dq, dr]) => this.at((this.q[i] as number) + dq, (this.r[i] as number) + dr)).filter((n) => n >= 0));
    }
    this.corners = [[radius, -radius], [radius, 0], [-radius, radius], [-radius, 0]].map(([q, r]) => this.at(q as number, r as number));
  }

  get size(): number { return this.q.length; }

  at(q: number, r: number): number { return this.index.get(q + "," + r) ?? -1; }
}

class WordTerritoryWordDeck {
  static readonly SENTENCE_END = /\.$/;
  private readonly pools: Record<WordTerritoryWordTier, readonly string[]>;
  private readonly easyPools: Record<WordTerritoryWordTier, readonly string[]>;
  private readonly used = new Set<string>();

  constructor(readonly language: TypingLanguage, private readonly rng: WordTerritoryRandom) {
    const length = (text: string): number => Array.from(text).length;
    if (language === "ko") {
      const words = MeteorWordBank.KO_WORDS;
      const lines = MeteorWordBank.KO_LINES;
      const wallLines = lines.map((l) => l.replace(WordTerritoryWordDeck.SENTENCE_END, "")).filter((l) => length(l) <= 16);
      this.pools = { empty: words.filter((w) => length(w) <= 3), steal: words.filter((w) => length(w) >= 4), wall: wallLines };
      this.easyPools = { empty: words.filter((w) => length(w) === 2), steal: words.filter((w) => length(w) === 3), wall: words.filter((w) => length(w) >= 4) };
    } else {
      const words = MeteorWordBank.EN_WORDS;
      this.pools = { empty: words.filter((w) => w.length >= 3 && w.length <= 5), steal: words.filter((w) => w.length >= 6), wall: words.filter((w) => w.length >= 7) };
      this.easyPools = { empty: words.filter((w) => w.length <= 3), steal: words.filter((w) => w.length >= 4 && w.length <= 5), wall: words.filter((w) => w.length >= 6) };
    }
  }

  draw(tier: WordTerritoryWordTier, easy: boolean): string {
    const pool = (easy ? this.easyPools : this.pools)[tier];
    for (let tries = 0; tries < 40; tries++) {
      const word = this.rng.pick(pool);
      if (this.used.has(word)) continue;
      this.used.add(word);
      return word;
    }
    return this.rng.pick(pool);
  }

  release(word: string): void { this.used.delete(word); }
}

class WordTerritoryCell {
  owner = -1;
  kind: WordTerritoryCellKind = "plain";
  word = "";
  easy = "";
  heldAt = 0;
  wall = false;
  home = false;
}

interface WordTerritorySeat { shieldUntil: number; shortLeft: number; claims: number; keys: number }

class WordTerritoryMatch {
  readonly board = new WordTerritoryHex(WordTerritoryRules.RADIUS);
  readonly cells: WordTerritoryCell[] = [];
  readonly seats: WordTerritorySeat[] = [];
  readonly events: WordTerritoryEvent[] = [];
  readonly rng: WordTerritoryRandom;
  readonly deck: WordTerritoryWordDeck;
  meteorCells: number[] = [];
  meteorAt = WordTerritoryRules.METEOR_FIRST_MS;
  ended = false;
  private comebackDone = false;
  private warned = false;

  constructor(readonly language: TypingLanguage, readonly seed: number) {
    this.rng = new WordTerritoryRandom(seed);
    this.deck = new WordTerritoryWordDeck(language, this.rng);
    for (let i = 0; i < this.board.size; i++) this.cells.push(new WordTerritoryCell());
    for (let s = 0; s < WordTerritoryRules.SEATS; s++) this.seats.push({ shieldUntil: 0, shortLeft: 0, claims: 0, keys: 0 });
    this.setup();
  }

  private setup(): void {
    this.board.corners.forEach((corner, seat) => {
      const cell = this.cells[corner] as WordTerritoryCell;
      cell.owner = seat;
      cell.home = true;
    });
    const free = this.rng.shuffle(this.cells.map((_, i) => i).filter((i) => !this.nearHome(i)));
    const take = (count: number, kind: WordTerritoryCellKind): void => {
      for (let n = 0; n < count && free.length; n++) (this.cells[free.pop() as number] as WordTerritoryCell).kind = kind;
    };
    take(this.luckyTarget(), "lucky");
    take(WordTerritoryRules.LUCK_GOLD, "gold");
    take(WordTerritoryRules.LUCK_BOMB, "bomb");
    this.cells.forEach((cell) => this.rewordCell(cell));
  }

  private luckyTarget(): number { return Math.round(this.board.size * WordTerritoryRules.LUCK_BOX_RATIO); }

  private nearHome(index: number): boolean {
    return this.board.corners.includes(index) || (this.board.neighbors[index] as number[]).some((n) => this.board.corners.includes(n));
  }

  private tierOf(cell: WordTerritoryCell): WordTerritoryWordTier {
    return cell.owner < 0 ? "empty" : cell.wall ? "wall" : "steal";
  }

  private rewordCell(cell: WordTerritoryCell): void {
    if (cell.word) this.deck.release(cell.word);
    if (cell.easy) this.deck.release(cell.easy);
    if (cell.home) { cell.word = cell.easy = ""; return; }
    const tier = this.tierOf(cell);
    cell.word = this.deck.draw(tier, false);
    cell.easy = this.deck.draw(tier, true);
  }

  score(seat: number): number {
    let total = 0;
    this.cells.forEach((cell) => { if (cell.owner === seat) total += cell.kind === "gold" ? 2 : 1; });
    return total;
  }

  scores(): number[] { return this.seats.map((_, seat) => this.score(seat)); }

  rankOf(seat: number, scores = this.scores()): number {
    const mine = scores[seat] as number;
    return 1 + scores.filter((value) => value > mine).length;
  }

  shielded(seat: number, now: number): boolean { return seat >= 0 && (this.seats[seat] as WordTerritorySeat).shieldUntil > now; }

  visibleTo(seat: number, index: number): boolean {
    const cell = this.cells[index] as WordTerritoryCell;
    if (cell.owner === seat || cell.home) return false;
    return (this.board.neighbors[index] as number[]).some((n) => (this.cells[n] as WordTerritoryCell).owner === seat);
  }

  display(seat: number, index: number, scores = this.scores()): string | null {
    if (!this.visibleTo(seat, index)) return null;
    const cell = this.cells[index] as WordTerritoryCell;
    const easy = this.rankOf(seat, scores) >= WordTerritoryRules.CATCHUP_EASY_RANK && WordTerritoryRules.LUCK_CATCHUP > 0;
    const text = easy ? cell.easy : cell.word;
    return (this.seats[seat] as WordTerritorySeat).shortLeft > 0 ? (Array.from(text)[0] as string) : text;
  }

  targets(seat: number): { index: number; text: string }[] {
    const scores = this.scores();
    const list: { index: number; text: string }[] = [];
    for (let i = 0; i < this.cells.length; i++) {
      const text = this.display(seat, i, scores);
      if (text !== null) list.push({ index: i, text });
    }
    return list;
  }

  claim(seat: number, typed: string, now: number): WordTerritoryEvent | null {
    if (this.ended) return null;
    const text = typed.trim();
    if (!text) return null;
    const hit = this.targets(seat).filter((target) => target.text === text).map((target) => target.index).sort((a, b) => this.priority(b) - this.priority(a))[0];
    if (hit === undefined) return null;
    const cell = this.cells[hit] as WordTerritoryCell;
    const from = cell.owner;
    if (from >= 0 && this.shielded(from, now)) return this.emit({ kind: "blocked", at: now, seat, from, cells: [hit] });
    const state = this.seats[seat] as WordTerritorySeat;
    if (state.shortLeft > 0) state.shortLeft--;
    state.claims++;
    state.keys += KeystrokeCounter.ofText(text);
    const kind = cell.kind;
    this.take(hit, seat, now);
    const event = this.emit({ kind: from >= 0 ? "steal" : "claim", at: now, seat, from, cells: [hit] });
    if (kind === "lucky") { cell.kind = "plain"; this.refillLucky(); this.rollLuck(seat, hit, now); }
    if (kind === "bomb") { cell.kind = "plain"; this.blast(seat, hit, now); }
    this.encloseAround(seat, hit, now);
    return event;
  }

  private priority(index: number): number {
    const kind = (this.cells[index] as WordTerritoryCell).kind;
    return kind === "bomb" ? 3 : kind === "gold" ? 2 : kind === "lucky" ? 1 : 0;
  }

  private emit(event: WordTerritoryEvent): WordTerritoryEvent {
    this.events.push(event);
    return event;
  }

  private take(index: number, seat: number, now: number): void {
    const cell = this.cells[index] as WordTerritoryCell;
    cell.owner = seat;
    cell.heldAt = now;
    cell.wall = false;
    this.rewordCell(cell);
  }

  private release(index: number): void {
    const cell = this.cells[index] as WordTerritoryCell;
    cell.owner = -1;
    cell.wall = false;
    this.rewordCell(cell);
  }

  private takeable(index: number, seat: number, now: number): boolean {
    const cell = this.cells[index] as WordTerritoryCell;
    return !cell.home && cell.owner !== seat && !this.shielded(cell.owner, now);
  }

  private blast(seat: number, index: number, now: number): void {
    const won = (this.board.neighbors[index] as number[]).filter((n) => this.takeable(n, seat, now));
    won.forEach((n) => this.take(n, seat, now));
    this.emit({ kind: "bomb", at: now, seat, from: -1, cells: won });
  }

  private rollLuck(seat: number, index: number, now: number): void {
    const factor = WordTerritoryRules.catchupFactor(this.rankOf(seat), WordTerritoryRules.LUCK_CATCHUP);
    const luck = this.rng.weighted<WordTerritoryLuck>([
      ["spread", WordTerritoryRules.LUCK_SPREAD * factor],
      ["steal", WordTerritoryRules.LUCK_STEAL * factor],
      ["shield", WordTerritoryRules.LUCK_SHIELD * factor],
      ["short", WordTerritoryRules.LUCK_SHORT * factor],
      ["miss", WordTerritoryRules.LUCK_MISS / factor]
    ]);
    const state = this.seats[seat] as WordTerritorySeat;
    let cells: number[] = [];
    if (luck === "spread") {
      cells = (this.board.neighbors[index] as number[]).filter((n) => (this.cells[n] as WordTerritoryCell).owner < 0 && !(this.cells[n] as WordTerritoryCell).home);
      cells.forEach((n) => this.take(n, seat, now));
    } else if (luck === "steal") {
      const scores = this.scores();
      const mine = this.rankOf(seat, scores);
      const pool = this.cells.map((_, i) => i).filter((i) => this.takeable(i, seat, now) && (this.cells[i] as WordTerritoryCell).owner >= 0);
      const ahead = pool.filter((i) => this.rankOf((this.cells[i] as WordTerritoryCell).owner, scores) < mine);
      cells = this.rng.shuffle(ahead.length ? ahead : pool).slice(0, WordTerritoryRules.STEAL_COUNT + WordTerritoryRules.STEAL_PER_RANK * (mine - 1));
      cells.forEach((n) => this.take(n, seat, now));
    } else if (luck === "shield") state.shieldUntil = now + WordTerritoryRules.SHIELD_MS;
    else if (luck === "short") state.shortLeft = WordTerritoryRules.SHORT_COUNT;
    this.emit({ kind: "luck", at: now, seat, from: -1, cells, luck });
  }

  private refillLucky(): void {
    if (!WordTerritoryRules.LUCK_BOX_REFILL) return;
    const count = this.cells.filter((cell) => cell.kind === "lucky").length;
    if (count >= this.luckyTarget()) return;
    const hidden = this.cells.map((_, i) => i).filter((i) => {
      const cell = this.cells[i] as WordTerritoryCell;
      return cell.owner < 0 && cell.kind === "plain" && !cell.home && !(this.board.neighbors[i] as number[]).some((n) => (this.cells[n] as WordTerritoryCell).owner >= 0);
    });
    const pool = hidden.length ? hidden : this.cells.map((_, i) => i).filter((i) => (this.cells[i] as WordTerritoryCell).owner < 0 && (this.cells[i] as WordTerritoryCell).kind === "plain");
    if (pool.length) (this.cells[this.rng.pick(pool)] as WordTerritoryCell).kind = "lucky";
  }

  private encloseAround(seat: number, index: number, now: number): void {
    const won: number[] = [];
    (this.board.neighbors[index] as number[]).forEach((start) => {
      if ((this.cells[start] as WordTerritoryCell).owner === seat || won.includes(start)) return;
      const region = this.pocket(seat, start);
      if (!region) return;
      region.filter((i) => this.takeable(i, seat, now)).forEach((i) => { this.take(i, seat, now); won.push(i); });
    });
    if (won.length) this.emit({ kind: "enclose", at: now, seat, from: -1, cells: won });
  }

  private pocket(seat: number, start: number): number[] | null {
    const seen = new Set<number>([start]);
    const queue = [start];
    while (queue.length) {
      const current = queue.shift() as number;
      if ((this.cells[current] as WordTerritoryCell).home) return null;
      for (const n of this.board.neighbors[current] as number[]) {
        if (seen.has(n) || (this.cells[n] as WordTerritoryCell).owner === seat) continue;
        seen.add(n);
        if (seen.size > WordTerritoryRules.ENCLOSE_MAX) return null;
        queue.push(n);
      }
    }
    return Array.from(seen);
  }

  tick(now: number): void {
    if (this.ended) return;
    this.cells.forEach((cell) => {
      if (cell.owner >= 0 && !cell.home && !cell.wall && now - cell.heldAt >= WordTerritoryRules.WALL_MS) {
        cell.wall = true;
        this.rewordCell(cell);
      }
    });
    if (WordTerritoryRules.METEOR_ENABLED && this.meteorAt < WordTerritoryRules.MATCH_MS) {
      if (!this.warned && now >= this.meteorAt - WordTerritoryRules.METEOR_WARN_MS) {
        this.warned = true;
        const count = WordTerritoryRules.LUCK_METEOR_MIN + this.rng.int(WordTerritoryRules.LUCK_METEOR_MAX - WordTerritoryRules.LUCK_METEOR_MIN + 1);
        this.meteorCells = this.rng.shuffle(this.cells.map((_, i) => i).filter((i) => !(this.cells[i] as WordTerritoryCell).home)).slice(0, count);
        this.emit({ kind: "meteorWarn", at: now, seat: -1, from: -1, cells: this.meteorCells.slice() });
      }
      if (now >= this.meteorAt) this.dropMeteor(now);
    }
    if (!this.comebackDone && now >= WordTerritoryRules.MATCH_MS - WordTerritoryRules.COMEBACK_LEFT_MS) {
      this.comebackDone = true;
      this.giveComebackBombs(now);
    }
    if (now >= WordTerritoryRules.MATCH_MS) {
      this.ended = true;
      this.emit({ kind: "end", at: now, seat: -1, from: -1, cells: [] });
    }
  }

  private dropMeteor(now: number): void {
    const scores = this.scores();
    const weights = this.seats.map((_, seat) => [seat, WordTerritoryRules.catchupFactor(this.rankOf(seat, scores), WordTerritoryRules.LUCK_METEOR_CATCHUP)] as const);
    this.meteorCells.forEach((index) => {
      if (this.rng.next() < WordTerritoryRules.LUCK_METEOR_EMPTY) this.release(index);
      else this.take(index, this.rng.weighted(weights), now);
    });
    this.emit({ kind: "meteor", at: now, seat: -1, from: -1, cells: this.meteorCells.slice() });
    this.meteorCells = [];
    this.meteorAt += WordTerritoryRules.METEOR_EVERY_MS;
    this.warned = false;
  }

  private giveComebackBombs(now: number): void {
    const scores = this.scores();
    this.seats.forEach((_, seat) => {
      if (this.rankOf(seat, scores) < 3) return;
      const options = this.targets(seat).map((target) => target.index).filter((i) => (this.cells[i] as WordTerritoryCell).kind === "plain");
      if (!options.length) return;
      const index = this.rng.pick(options);
      (this.cells[index] as WordTerritoryCell).kind = "bomb";
      this.emit({ kind: "bombGift", at: now, seat, from: -1, cells: [index] });
    });
  }

  progressMark(): string {
    const walls = this.cells.filter((cell) => cell.wall).length;
    return this.events.length + "|" + walls + "|" + this.meteorAt + "|" + this.warned + "|" + this.comebackDone + "|" + this.ended;
  }

  standings(): { seat: number; score: number; rank: number }[] {
    const scores = this.scores();
    return this.seats.map((_, seat) => ({ seat, score: scores[seat] as number, rank: this.rankOf(seat, scores) })).sort((a, b) => a.rank - b.rank || a.seat - b.seat);
  }
}

interface WordTerritoryBotPlan { index: number; text: string; readyAt: number }

class WordTerritoryBot {
  static readonly LEVELS: Readonly<Record<string, number>> = { easy: 120, normal: 200, hard: 300 };
  plan: WordTerritoryBotPlan | null = null;

  constructor(readonly seat: number, readonly kpm: number, private readonly rng: WordTerritoryRandom) {}

  step(match: WordTerritoryMatch, now: number): WordTerritoryEvent | null {
    if (match.ended) return null;
    if (!this.plan) this.plan = this.choose(match, now);
    if (!this.plan || now < this.plan.readyAt) return null;
    const plan = this.plan;
    this.plan = null;
    if (match.display(this.seat, plan.index) !== plan.text) return null;
    return match.claim(this.seat, plan.text, now);
  }

  private choose(match: WordTerritoryMatch, now: number): WordTerritoryBotPlan | null {
    const scores = match.scores();
    let best: WordTerritoryBotPlan | null = null;
    let bestValue = -1;
    match.targets(this.seat).forEach((target) => {
      const cell = match.cells[target.index] as WordTerritoryCell;
      if (cell.owner >= 0 && match.shielded(cell.owner, now)) return;
      let value = cell.kind === "bomb" ? 3 : cell.kind === "gold" ? 2 : cell.kind === "lucky" ? 1.8 : 1;
      if (cell.owner >= 0) value += match.rankOf(cell.owner, scores) === 1 ? 0.6 : 0.3;
      const cost = KeystrokeCounter.ofText(target.text) + 1;
      const worth = value / cost * (0.75 + this.rng.next() * 0.5);
      if (worth > bestValue) {
        bestValue = worth;
        best = { index: target.index, text: target.text, readyAt: now + cost / this.kpm * 60000 + 400 + this.rng.next() * 500 };
      }
    });
    return best;
  }
}
