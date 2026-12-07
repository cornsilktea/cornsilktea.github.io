interface ChessSoloView {
  readonly game: ChessGame;
  readonly me: ChessPlayer;
  readonly shown: ChessPlayer;
  readonly fighting: boolean;
  readonly opponent: string | null;
  readonly selected: number;
  readonly armedGear: number;
  readonly pickedMaterials: readonly number[];
  face(id: string): string;
  unitFace(id: ChessUnitId): string;
  unitArt(id: ChessUnitId): string;
}

interface ChessSoloCommands {
  buy(slot: number): void;
  reroll(): void;
  levelUp(): void;
  lock(): void;
  sell(key: number): void;
  select(key: number): void;
  pickMaterial(index: number): void;
  craft(): void;
  openOrb(): void;
  chooseOrb(choice: number): void;
  skipPrep(): void;
  watch(id: string): void;
}

interface ChessClockInfo {
  readonly label: string;
  readonly fraction: number;
  readonly skippable: boolean;
}

class ChessDom {
  static byId<T extends HTMLElement = HTMLElement>(id: string): T {
    const node = document.getElementById(id);
    if (!node) throw new Error("화면 요소 없음: " + id);
    return node as T;
  }

  static make(tag: string, cls: string = "", text: string = ""): HTMLElement {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  static img(src: string, cls: string = ""): HTMLImageElement {
    const node = document.createElement("img");
    node.alt = "";
    node.draggable = false;
    if (cls) node.className = cls;
    if (src) node.src = src;
    return node;
  }

  static stars(star: ChessStar): string {
    return "★".repeat(star);
  }
}

class ChessCostLook {
  static readonly COLORS: readonly string[] = ["#888", "#9AA3AD", "#4CB86A", "#3D8BE0", "#A55BE0"];

  static color(cost: number): string {
    return ChessCostLook.COLORS[cost] ?? ChessCostLook.COLORS[0];
  }
}

class ChessUnitText {
  static traits(id: ChessUnitId): string {
    const spec = ChessUnitBook.get(id);
    return ChessTraitBook.get(spec.origin).icon + ChessTraitBook.get(spec.origin).name + " · " + ChessTraitBook.get(spec.role).icon + ChessTraitBook.get(spec.role).name;
  }

  static itemIcons(items: readonly ChessItemId[]): string {
    return items.map((id) => ChessUnitText.icon(id)).join("");
  }

  static icon(id: ChessItemId): string {
    return ChessItemBook.LIST.find((spec) => spec.id === id)?.icon ?? "?";
  }
}

class ChessTopBar {
  private readonly round = ChessDom.byId("topRound");
  private readonly phase = ChessDom.byId("topPhase");
  private readonly fill = ChessDom.byId("topFill");
  private readonly skip = ChessDom.byId<HTMLButtonElement>("btnSkip");
  private lastLabel = "";

  constructor(commands: ChessSoloCommands) {
    this.skip.addEventListener("click", () => commands.skipPrep());
  }

  roundLine(text: string): void {
    if (this.round.textContent !== text) this.round.textContent = text;
  }

  clock(info: ChessClockInfo): void {
    if (info.label !== this.lastLabel) {
      this.lastLabel = info.label;
      this.phase.textContent = info.label;
    }
    this.fill.style.transform = "scaleX(" + Math.max(0, Math.min(1, info.fraction)).toFixed(3) + ")";
    this.skip.hidden = !info.skippable;
  }
}

class ChessHpBoard {
  private readonly root = ChessDom.byId("hpBoard");

  constructor(private readonly commands: ChessSoloCommands) {}

  render(view: ChessSoloView): void {
    this.root.textContent = "";
    const order = [...view.game.players].sort((a, b) => (a.alive === b.alive ? b.hp - a.hp : a.alive ? -1 : 1) || a.rank - b.rank);
    for (const p of order) {
      const row = ChessDom.make("button", "hp-row");
      if (p === view.me) row.classList.add("me");
      if (p === view.shown) row.classList.add("shown");
      if (!p.alive) row.classList.add("out");
      if (view.opponent === p.id) row.classList.add("foe");
      row.appendChild(ChessDom.img(view.face(p.id), "hp-face"));
      const body = ChessDom.make("div", "hp-body");
      const name = ChessDom.make("div", "hp-name", (view.opponent === p.id ? "⚔ " : "") + p.seat.name);
      const bar = ChessDom.make("div", "hp-bar");
      const fill = ChessDom.make("i");
      fill.style.width = Math.max(0, p.hp / ChessBalance.START_HP * 100) + "%";
      bar.appendChild(fill);
      const line = ChessDom.make("div", "hp-line", p.alive ? "❤ " + p.hp + " · Lv " + p.level + (Math.abs(p.streak) >= 2 ? (p.streak > 0 ? " · 🔥" : " · 💧") + Math.abs(p.streak) : "") : p.rank + "등");
      body.append(name, bar, line);
      row.appendChild(body);
      row.addEventListener("click", () => this.commands.watch(p.id));
      this.root.appendChild(row);
    }
  }
}

class ChessTraitPanel {
  private readonly root = ChessDom.byId("traitPanel");

  render(p: ChessPlayer): void {
    this.root.textContent = "";
    const counts = ChessTraitBook.count(p.board().map((x) => x.unit));
    const rows = [...counts].map(([id, count]) => ({ spec: ChessTraitBook.get(id), count, tier: ChessTraitBook.tier(id, count) }));
    rows.sort((a, b) => b.tier - a.tier || b.count - a.count);
    if (!rows.length) this.root.appendChild(ChessDom.make("div", "trait-empty", "말을 판에 놓으면 시너지가 보여요"));
    for (const row of rows) {
      const item = ChessDom.make("div", "trait" + (row.tier > 0 ? " on tier" + row.tier : ""));
      item.appendChild(ChessDom.make("span", "trait-icon", row.spec.icon));
      const body = ChessDom.make("div", "trait-body");
      body.appendChild(ChessDom.make("b", "", row.spec.name));
      const steps = ChessDom.make("small", "", row.spec.steps.map((step) => (row.count >= step ? "[" + step + "]" : String(step))).join(" › "));
      body.appendChild(steps);
      item.appendChild(body);
      item.appendChild(ChessDom.make("span", "trait-count", String(row.count)));
      this.root.appendChild(item);
    }
  }
}

class ChessInventoryPanel {
  private readonly root = ChessDom.byId("invPanel");

  constructor(private readonly commands: ChessSoloCommands) {}

  render(view: ChessSoloView): void {
    const p = view.me;
    this.root.textContent = "";
    this.root.hidden = !p.materials.length && !p.gears.length && !p.orbs.length;
    if (p.orbs.length) {
      const orb = ChessDom.make("button", "orb-btn", "🎁 보상 고르기 ×" + p.orbs.length);
      orb.addEventListener("click", () => this.commands.openOrb());
      this.root.appendChild(orb);
    }
    if (p.materials.length) {
      this.root.appendChild(ChessDom.make("div", "inv-title", "재료 (두 개를 눌러 조합)"));
      const line = ChessDom.make("div", "inv-line");
      p.materials.forEach((id, i) => {
        const chip = ChessDom.make("button", "chip" + (view.pickedMaterials.includes(i) ? " picked" : ""), ChessUnitText.icon(id));
        chip.title = ChessItemBook.label(id);
        chip.addEventListener("click", () => this.commands.pickMaterial(i));
        line.appendChild(chip);
      });
      this.root.appendChild(line);
      const recipe = this.recipe(view);
      if (recipe) this.root.appendChild(recipe);
    }
    if (p.gears.length) {
      this.root.appendChild(ChessDom.make("div", "inv-title", "완성 아이템 (말에 끌어 놓기)"));
      const line = ChessDom.make("div", "inv-line");
      p.gears.forEach((id, i) => {
        const chip = ChessDom.make("div", "chip gear" + (view.armedGear === i ? " picked" : ""), ChessUnitText.icon(id));
        chip.title = ChessItemBook.label(id);
        chip.dataset.gear = String(i);
        line.appendChild(chip);
      });
      this.root.appendChild(line);
      if (view.armedGear >= 0 && p.gears[view.armedGear]) this.root.appendChild(ChessDom.make("div", "inv-hint", ChessItemBook.label(p.gears[view.armedGear]) + " → 장착할 말을 누르세요"));
    }
  }

  private recipe(view: ChessSoloView): HTMLElement | null {
    const p = view.me, picks = view.pickedMaterials.map((i) => p.materials[i]).filter((id) => !!id);
    if (!picks.length) return null;
    const box = ChessDom.make("div", "craft-line");
    if (picks.length < 2) {
      box.textContent = ChessUnitText.icon(picks[0]) + " " + ChessItemBook.label(picks[0]) + " + ?";
      return box;
    }
    const gear = ChessItemBook.combine(picks[0], picks[1]);
    box.appendChild(ChessDom.make("span", "", ChessUnitText.icon(picks[0]) + "+" + ChessUnitText.icon(picks[1]) + " → " + ChessUnitText.icon(gear) + " " + ChessItemBook.label(gear)));
    const make = ChessDom.make("button", "craft-btn", "만들기");
    make.addEventListener("click", () => this.commands.craft());
    box.appendChild(make);
    return box;
  }
}

class ChessBenchBar {
  private readonly root = ChessDom.byId("benchBar");
  private readonly slots: HTMLElement[] = [];

  constructor() {
    for (let i = 0; i < ChessBalance.BENCH_SLOTS; i++) {
      const slot = ChessDom.make("div", "bench-slot");
      slot.dataset.bench = String(i);
      this.root.appendChild(slot);
      this.slots.push(slot);
    }
  }

  render(view: ChessSoloView): void {
    const p = view.shown;
    this.root.classList.toggle("other", p !== view.me);
    this.slots.forEach((slot, i) => {
      const piece = p.at("bench", i);
      slot.textContent = "";
      slot.classList.toggle("full", !!piece);
      slot.classList.toggle("picked", !!piece && piece.key === view.selected);
      slot.style.borderColor = piece ? ChessCostLook.color(piece.cost) : "";
      if (!piece) return;
      slot.appendChild(ChessDom.img(view.unitFace(piece.unit), "bench-face"));
      slot.appendChild(ChessDom.make("span", "bench-star star" + piece.star, ChessDom.stars(piece.star)));
      if (piece.items.length) slot.appendChild(ChessDom.make("span", "bench-items", ChessUnitText.itemIcons(piece.items)));
    });
  }

  rectOf(spot: number): DOMRect {
    return this.slots[spot].getBoundingClientRect();
  }
}

class ChessShopBar {
  private readonly gold = ChessDom.byId("shopGold");
  private readonly level = ChessDom.byId("shopLevel");
  private readonly xpFill = ChessDom.byId("shopXp");
  private readonly xpBtn = ChessDom.byId<HTMLButtonElement>("btnXp");
  private readonly rerollBtn = ChessDom.byId<HTMLButtonElement>("btnReroll");
  private readonly lockBtn = ChessDom.byId<HTMLButtonElement>("btnLock");
  private readonly cards = ChessDom.byId("shopCards");
  private readonly sellNote = ChessDom.byId("sellNote");
  private readonly bar = ChessDom.byId("shopBar");

  constructor(commands: ChessSoloCommands) {
    this.xpBtn.addEventListener("click", () => commands.levelUp());
    this.rerollBtn.addEventListener("click", () => commands.reroll());
    this.lockBtn.addEventListener("click", () => commands.lock());
    for (let i = 0; i < ChessBalance.SHOP_SLOTS; i++) {
      const card = ChessDom.make("button", "shop-card");
      card.addEventListener("click", () => commands.buy(i));
      this.cards.appendChild(card);
    }
  }

  render(view: ChessSoloView): void {
    const p = view.me;
    this.gold.textContent = String(p.gold);
    this.level.textContent = "Lv " + p.level + " · 말 " + p.board().length + "/" + p.level;
    const need = p.xpToNext();
    this.xpFill.style.width = (need > 0 ? p.xp / need * 100 : 100) + "%";
    this.xpBtn.disabled = p.level >= ChessBalance.MAX_LEVEL || p.gold < ChessBalance.XP_COST;
    this.rerollBtn.disabled = p.gold < ChessBalance.REROLL_COST;
    this.lockBtn.classList.toggle("on", p.shop.locked);
    this.lockBtn.textContent = p.shop.locked ? "🔒 잠김" : "🔓 잠금";
    p.shop.slots.forEach((id, i) => this.card(this.cards.children[i] as HTMLElement, id, p, view));
  }

  selling(gold: number | null): void {
    this.bar.classList.toggle("selling", gold !== null);
    this.sellNote.textContent = gold === null ? "" : "여기에 놓으면 판매 +" + gold + "골드";
  }

  private card(card: HTMLElement, id: ChessUnitId | null, p: ChessPlayer, view: ChessSoloView): void {
    card.textContent = "";
    card.classList.toggle("empty", !id);
    if (!id) {
      card.style.borderColor = "";
      return;
    }
    const spec = ChessUnitBook.get(id);
    const owned = p.pieces.filter((x) => x.unit === id && x.star === 1).length;
    card.style.borderColor = ChessCostLook.color(spec.cost);
    card.classList.toggle("merge", owned >= 2);
    card.classList.toggle("poor", p.gold < spec.cost);
    card.style.setProperty("--cost", ChessCostLook.color(spec.cost));
    card.appendChild(ChessDom.img(view.unitArt(id), "shop-art"));
    const traits = ChessDom.make("div", "shop-traits");
    for (const trait of [spec.origin, spec.role]) {
      const info = ChessTraitBook.get(trait);
      const line = ChessDom.make("span", "shop-trait");
      line.appendChild(ChessDom.make("i", "", info.icon));
      line.appendChild(ChessDom.make("b", "", info.name));
      traits.appendChild(line);
    }
    card.appendChild(traits);
    const foot = ChessDom.make("div", "shop-foot");
    foot.appendChild(ChessDom.make("b", "shop-name", spec.name));
    foot.appendChild(ChessDom.make("span", "shop-cost", "🟡 " + spec.cost));
    card.appendChild(foot);
    if (owned) card.appendChild(ChessDom.make("span", "shop-owned", "보유 " + owned));
  }
}

class ChessInfoCard {
  private readonly root = ChessDom.byId("infoCard");

  constructor(private readonly commands: ChessSoloCommands) {}

  render(piece: ChessPiece | null, view: ChessSoloView): void {
    this.root.hidden = !piece;
    if (!piece) return;
    this.root.textContent = "";
    const spec = ChessUnitBook.get(piece.unit);
    const head = ChessDom.make("div", "info-head");
    head.appendChild(ChessDom.img(view.unitFace(piece.unit), "info-face"));
    const title = ChessDom.make("div");
    title.appendChild(ChessDom.make("b", "", spec.name + " " + ChessDom.stars(piece.star)));
    title.appendChild(ChessDom.make("small", "", spec.cost + "골드 · " + ChessUnitText.traits(piece.unit)));
    head.appendChild(title);
    this.root.appendChild(head);
    const hp = Math.round(spec.hp * ChessStarScale.hp(spec.cost, piece.star)), atk = Math.round(spec.atk * ChessStarScale.atk(spec.cost, piece.star));
    this.root.appendChild(ChessDom.make("div", "info-stats", "체력 " + hp + " · 공격 " + atk + " · 사거리 " + spec.range + " · 마나 " + spec.manaMax));
    if (piece.items.length) this.root.appendChild(ChessDom.make("div", "info-items", piece.items.map((id) => ChessUnitText.icon(id) + " " + ChessItemBook.label(id)).join("  ")));
    if (view.shown === view.me && !(view.fighting && piece.zone === "board")) {
      const sell = ChessDom.make("button", "info-sell", "판매 +" + piece.sellValue() + "골드 (L)");
      sell.addEventListener("click", () => this.commands.sell(piece.key));
      this.root.appendChild(sell);
    }
  }
}

class ChessOrbPicker {
  private readonly root = ChessDom.byId("orbPicker");
  private readonly choices = ChessDom.byId("orbChoices");

  constructor(commands: ChessSoloCommands) {
    this.choices.addEventListener("click", (e) => {
      const button = (e.target as HTMLElement).closest<HTMLElement>("[data-choice]");
      if (button) commands.chooseOrb(Number(button.dataset.choice));
    });
    ChessDom.byId("orbClose").addEventListener("click", () => this.close());
  }

  get open(): boolean { return !this.root.hidden; }

  show(offer: readonly ChessMaterialId[]): void {
    this.choices.textContent = "";
    offer.forEach((id, i) => {
      const button = ChessDom.make("button", "orb-choice");
      button.dataset.choice = String(i);
      button.appendChild(ChessDom.make("span", "orb-icon", ChessUnitText.icon(id)));
      button.appendChild(ChessDom.make("b", "", ChessItemBook.label(id)));
      this.choices.appendChild(button);
    });
    this.root.hidden = false;
  }

  close(): void {
    this.root.hidden = true;
  }
}

class ChessBanner {
  private readonly root = ChessDom.byId("banner");
  private left = 0;

  flash(text: string, tone: "win" | "loss" | "draw" | "info", seconds: number): void {
    this.root.textContent = text;
    this.root.className = "banner " + tone;
    this.root.hidden = false;
    this.left = seconds;
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) this.root.hidden = true;
  }
}

class ChessToast {
  static readonly MESSAGES: Readonly<Record<string, string>> = {
    gold: "골드가 부족해요",
    full: "대기석이 가득 찼어요",
    "board-full": "레벨만큼만 판에 놓을 수 있어요",
    fighting: "전투 중에는 판의 말을 바꿀 수 없어요",
    "items-full": "아이템은 말 하나에 3개까지예요",
    max: "이미 최고 레벨이에요",
    materials: "재료 두 개를 골라 주세요"
  };
  private readonly root = ChessDom.byId("toast");
  private left = 0;

  say(reason: string | undefined): void {
    const text = (reason && ChessToast.MESSAGES[reason]) || "";
    if (!text) return;
    this.root.textContent = text;
    this.root.hidden = false;
    this.left = 1.6;
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) this.root.hidden = true;
  }
}

class ChessSoloRecord {
  static readonly KEY = "arenachess_solo_v1";
  games = 0;
  firsts = 0;
  best = 0;

  constructor() {
    try {
      const raw = JSON.parse(localStorage.getItem(ChessSoloRecord.KEY) || "{}") as Partial<ChessSoloRecord>;
      this.games = Number(raw.games) || 0;
      this.firsts = Number(raw.firsts) || 0;
      this.best = Number(raw.best) || 0;
    } catch (error) {
      this.games = 0;
    }
  }

  add(rank: number): boolean {
    const improved = this.best === 0 || rank < this.best;
    this.games++;
    if (rank === 1) this.firsts++;
    if (improved) this.best = rank;
    try {
      localStorage.setItem(ChessSoloRecord.KEY, JSON.stringify({ games: this.games, firsts: this.firsts, best: this.best }));
    } catch (error) {
      return improved;
    }
    return improved;
  }
}

class ChessStartScreen {
  private readonly root = ChessDom.byId("startScreen");
  private level: ChessBotLevel = "normal";

  constructor(start: (level: ChessBotLevel) => void) {
    ChessDom.byId("startOpts").addEventListener("click", (e) => {
      const button = (e.target as HTMLElement).closest<HTMLElement>("[data-level]");
      if (!button) return;
      this.level = button.dataset.level === "easy" ? "easy" : "normal";
      this.mark();
    });
    ChessDom.byId("btnStart").addEventListener("click", () => start(this.level));
    ChessDom.byId("btnList").addEventListener("click", () => { location.href = "index.html" + location.search.replace(/[&?]lab\b/, ""); });
    this.mark();
  }

  show(record: ChessSoloRecord): void {
    ChessDom.byId("recGames").textContent = String(record.games);
    ChessDom.byId("recFirsts").textContent = String(record.firsts);
    ChessDom.byId("recBest").textContent = record.best ? record.best + "등" : "-";
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  private mark(): void {
    this.root.querySelectorAll<HTMLElement>("[data-level]").forEach((button) => button.classList.toggle("on", button.dataset.level === this.level));
  }
}

class ChessRankScreen {
  private readonly root = ChessDom.byId("rankScreen");
  private readonly title = ChessDom.byId("rankTitle");
  private readonly table = ChessDom.byId("rankTable");
  private readonly fast = ChessDom.byId<HTMLButtonElement>("btnFast");

  constructor(fast: () => void, again: () => void, leave: () => void) {
    this.fast.addEventListener("click", fast);
    ChessDom.byId("btnAgain").addEventListener("click", again);
    ChessDom.byId("btnLeave").addEventListener("click", leave);
  }

  show(view: ChessSoloView, fresh: boolean): void {
    const me = view.me;
    this.title.innerHTML = "";
    this.title.appendChild(document.createTextNode(me.rank + "등"));
    const sub = ChessDom.make("span", "", fresh ? "NEW 개인 최고 등수" : view.game.over ? "게임 끝" : "탈락");
    this.title.appendChild(sub);
    this.table.textContent = "";
    const order = [...view.game.players].sort((a, b) => (a.rank || 9) - (b.rank || 9));
    for (const p of order) {
      const row = ChessDom.make("tr", p === me ? "me" : "");
      row.appendChild(ChessDom.make("td", "", p.rank ? p.rank + "등" : "진행 중"));
      const who = ChessDom.make("td");
      who.appendChild(ChessDom.img(view.face(p.id), "rank-face"));
      who.appendChild(document.createTextNode(p.seat.name));
      row.appendChild(who);
      const final = p.stats.final;
      row.appendChild(ChessDom.make("td", "", final ? final.units.map((u) => ChessUnitBook.get(u.unit).name + ChessDom.stars(u.star)).slice(0, 4).join(", ") : "-"));
      this.table.appendChild(row);
    }
    this.fast.hidden = view.game.over;
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }
}
