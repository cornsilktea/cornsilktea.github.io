interface ChessSoloView {
  readonly game: ChessGame;
  readonly me: ChessPlayer;
  readonly shown: ChessPlayer;
  readonly fighting: boolean;
  readonly opponent: string | null;
  readonly selected: number;
  readonly armedGear: number;
  readonly pickedMaterials: readonly number[];
  readonly inspected: ChessFighter | null;
  face(id: string): string;
  unitFace(id: ChessUnitId): string;
  unitArt(id: ChessUnitId): string;
  preview(key: number): ChessFighter | null;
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

  static kinds(id: ChessUnitId): string {
    const spec = ChessUnitBook.get(id);
    return ChessTraitBook.get(spec.origin).name + " / " + ChessTraitBook.get(spec.role).name;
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

  static streak(p: ChessPlayer): string {
    return Math.abs(p.streak) >= 2 ? (p.streak > 0 ? "🔥" : "💧") + Math.abs(p.streak) : "";
  }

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
      const head = ChessDom.make("div", "hp-head");
      head.appendChild(ChessDom.make("span", "hp-name", (view.opponent === p.id ? "⚔ " : "") + p.seat.name));
      head.appendChild(ChessDom.make("span", "hp-tags", p.alive ? ChessHpBoard.streak(p) : ""));
      head.appendChild(ChessDom.make("span", "hp-level", p.alive ? "Lv" + p.level : p.rank + "등"));
      const bar = ChessDom.make("div", "hp-bar");
      const fill = ChessDom.make("i");
      fill.style.width = Math.max(0, p.hp / ChessBalance.START_HP * 100) + "%";
      bar.appendChild(fill);
      bar.appendChild(ChessDom.make("span", "hp-num", String(Math.max(0, p.hp))));
      body.append(head, bar);
      row.appendChild(body);
      row.addEventListener("click", () => this.commands.watch(p.id));
      this.root.appendChild(row);
    }
  }
}

class ChessTraitPanel {
  private readonly root = ChessDom.byId("traitPanel");
  private face: (id: ChessUnitId) => string = () => "";

  constructor(tip: ChessTipBox) {
    this.root.addEventListener("click", (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>("[data-trait]");
      if (row) tip.show(row, ChessCodexCard.trait(row.dataset.trait as ChessTraitId, Number(row.dataset.count), this.face));
    });
  }

  render(p: ChessPlayer, view: ChessSoloView): void {
    this.face = (id) => view.unitFace(id);
    this.root.textContent = "";
    const counts = ChessTraitBook.count(p.board().map((x) => x.unit));
    const rows = [...counts].map(([id, count]) => ({ spec: ChessTraitBook.get(id), count, tier: ChessTraitBook.tier(id, count) }));
    rows.sort((a, b) => b.tier - a.tier || b.count - a.count);
    if (!rows.length) this.root.appendChild(ChessDom.make("div", "trait-empty", "판에 말을 놓으면 시너지 표시"));
    for (const row of rows) {
      const item = ChessDom.make("button", "trait" + (row.tier > 0 ? " on tier" + row.tier : ""));
      item.dataset.trait = row.spec.id;
      item.dataset.tip = "";
      item.dataset.count = String(row.count);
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

  constructor(private readonly commands: ChessSoloCommands, private readonly tip: ChessTipBox) {}

  render(view: ChessSoloView): void {
    const p = view.shown, mine = p === view.me;
    this.root.textContent = "";
    this.root.classList.toggle("watching", !mine);
    this.root.hidden = !p.materials.length && !p.gears.length && !(mine && p.orbs.length);
    if (mine && p.orbs.length) {
      const orb = ChessDom.make("button", "orb-btn", "🎁 보상 고르기 ×" + p.orbs.length);
      orb.addEventListener("click", () => this.commands.openOrb());
      this.root.appendChild(orb);
    }
    if (p.materials.length) {
      this.root.appendChild(ChessDom.make("div", "inv-title", "재료 (두 개를 눌러 조합)"));
      const line = ChessDom.make("div", "inv-line");
      p.materials.forEach((id, i) => {
        const chip = ChessDom.make("button", "chip" + (mine && view.pickedMaterials.includes(i) ? " picked" : ""), ChessUnitText.icon(id));
        chip.dataset.tip = "";
        chip.addEventListener("click", () => {
          if (mine) this.commands.pickMaterial(i);
          this.tip.show(chip, ChessCodexCard.item(id));
        });
        line.appendChild(chip);
      });
      this.root.appendChild(line);
      const recipe = mine ? this.recipe(view) : null;
      if (recipe) this.root.appendChild(recipe);
    }
    if (p.gears.length) {
      this.root.appendChild(ChessDom.make("div", "inv-title", mine ? "완성 아이템 (말에 끌어 놓기)" : "완성 아이템"));
      const line = ChessDom.make("div", "inv-line");
      p.gears.forEach((id, i) => {
        const chip = ChessDom.make("div", "chip gear" + (mine && view.armedGear === i ? " picked" : ""), ChessUnitText.icon(id));
        if (mine) chip.dataset.gear = String(i);
        chip.dataset.tip = "";
        line.appendChild(chip);
      });
      this.root.appendChild(line);
      if (mine && view.armedGear >= 0 && p.gears[view.armedGear]) this.root.appendChild(ChessDom.make("div", "inv-hint", ChessItemBook.label(p.gears[view.armedGear]) + " → 장착할 말 선택"));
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
    const entry = ChessItemCodex.of(gear);
    box.appendChild(ChessDom.make("div", "craft-info", entry.stats + " · " + entry.text));
    return box;
  }
}

class ChessShopBar {
  private readonly gold = ChessDom.byId("shopGold");
  private readonly level = ChessDom.byId("shopLevel");
  private readonly xpFill = ChessDom.byId("shopXp");
  private readonly xpText = ChessDom.byId("shopXpText");
  private readonly xpBtn = ChessDom.byId<HTMLButtonElement>("btnXp");
  private readonly rerollBtn = ChessDom.byId<HTMLButtonElement>("btnReroll");
  private readonly lockBtn = ChessDom.byId<HTMLButtonElement>("btnLock");
  private readonly cards = ChessDom.byId("shopCards");
  private readonly sellNote = ChessDom.byId("sellNote");
  private readonly bar = ChessDom.byId("shopBar");
  private offer: readonly (ChessUnitId | null)[] = [];
  private shownLevel = 1;

  constructor(commands: ChessSoloCommands, private readonly tip: ChessTipBox, private readonly face: (id: ChessUnitId) => string) {
    this.xpBtn.addEventListener("click", () => commands.levelUp());
    const odds = ChessDom.byId("btnOdds");
    odds.addEventListener("click", () => this.tip.show(odds, ChessCodexCard.odds(this.shownLevel)));
    this.rerollBtn.addEventListener("click", () => commands.reroll());
    this.lockBtn.addEventListener("click", () => commands.lock());
    for (let i = 0; i < ChessBalance.SHOP_SLOTS; i++) {
      const card = ChessDom.make("button", "shop-card");
      card.addEventListener("click", (e) => {
        const id = this.offer[i];
        if ((e.target as HTMLElement).closest(".shop-info")) {
          if (id) this.tip.show(card, ChessCodexCard.unit(id, this.face(id)));
          return;
        }
        commands.buy(i);
      });
      this.cards.appendChild(card);
    }
  }

  render(view: ChessSoloView): void {
    const p = view.shown, mine = p === view.me;
    this.bar.classList.toggle("watching", !mine);
    this.offer = p.shop.slots.slice();
    this.shownLevel = p.level;
    this.gold.textContent = String(p.gold);
    this.level.textContent = "Lv " + p.level + " · 말 " + p.board().length + "/" + p.level;
    const need = p.xpToNext();
    const maxed = p.level >= ChessBalance.MAX_LEVEL || need <= 0;
    const cost = p.levelCost();
    this.xpFill.style.width = (maxed ? 100 : p.xp / need * 100) + "%";
    this.xpText.textContent = maxed ? "최고 레벨" : p.xp + " / " + need;
    this.xpBtn.textContent = maxed ? "레벨업 끝" : "레벨업 " + cost + "골드";
    this.xpBtn.disabled = !mine || maxed || p.gold < cost;
    this.rerollBtn.disabled = !mine || p.gold < ChessBalance.REROLL_COST;
    this.lockBtn.disabled = !mine;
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
    const info = ChessDom.make("span", "shop-info", "i");
    info.dataset.tip = "";
    card.appendChild(info);
  }
}

class ChessInfoCard {
  private readonly root = ChessDom.byId("infoCard");

  constructor(private readonly commands: ChessSoloCommands, private readonly tip: ChessTipBox) {
    this.root.addEventListener("click", (e) => {
      const icon = (e.target as HTMLElement).closest<HTMLElement>("[data-item]");
      if (icon) this.tip.show(icon, ChessCodexCard.item(icon.dataset.item as ChessItemId));
    });
  }

  render(piece: ChessPiece | null, view: ChessSoloView): void {
    const live = view.inspected && view.inspected.alive ? view.inspected : null;
    this.root.hidden = !piece && !live;
    if (!piece && !live) return;
    this.root.textContent = "";
    const unit = piece ? piece.unit : live && ChessUnitBook.isUnit(live.spec.id) ? live.spec.id : null;
    if (!unit) {
      if (live) this.monster(live);
      return;
    }
    const spec = ChessUnitBook.get(unit), star = piece ? piece.star : live ? live.star : 1;
    const head = ChessDom.make("div", "info-head");
    const portrait = ChessDom.make("div", "rank-unit info-portrait");
    portrait.style.setProperty("--cost", ChessCostLook.color(spec.cost));
    portrait.appendChild(ChessDom.img(view.unitArt(unit), "rank-unit-art"));
    portrait.appendChild(ChessDom.make("i", "rank-stars", ChessDom.stars(star)));
    head.appendChild(portrait);
    const title = ChessDom.make("div", "info-title");
    const nameLine = ChessDom.make("div", "info-name");
    nameLine.appendChild(ChessDom.make("b", "", spec.name));
    const cost = ChessDom.make("span", "info-cost", "💰" + spec.cost);
    cost.style.setProperty("--cost", ChessCostLook.color(spec.cost));
    nameLine.appendChild(cost);
    title.appendChild(nameLine);
    title.appendChild(ChessDom.make("div", "info-kinds", ChessUnitText.kinds(unit)));
    head.appendChild(title);
    this.root.appendChild(head);
    this.root.appendChild(this.stats(spec, star, live ?? (piece ? view.preview(piece.key) : null)));
    const items = piece ? piece.items : live ? live.items : [];
    if (items.length) {
      const line = ChessDom.make("div", "info-items");
      for (const id of items) {
        const icon = ChessDom.make("button", "info-item", ChessUnitText.icon(id));
        icon.dataset.item = id;
        icon.dataset.tip = "";
        line.appendChild(icon);
      }
      this.root.appendChild(line);
    }
    this.root.appendChild(ChessCodexCard.skillBlock(unit, false));
    if (piece && view.shown === view.me && !(view.fighting && piece.zone === "board")) {
      const sell = ChessDom.make("button", "info-sell", "판매 +" + piece.sellValue() + "골드 (L)");
      sell.addEventListener("click", () => this.commands.sell(piece.key));
      this.root.appendChild(sell);
    }
  }

  private stats(spec: ChessUnitSpec, star: ChessStar, f: ChessFighter | null): HTMLElement {
    const box = ChessDom.make("div", "info-stats");
    if (!f) {
      const hp = Math.round(spec.hp * ChessStarScale.hp(spec.cost, star)), atk = Math.round(spec.atk * ChessStarScale.atk(spec.cost, star));
      box.appendChild(this.bar("info-hp", hp, hp, "체력 " + hp + " / " + hp));
      const plain = ChessDom.make("div", "info-grid");
      plain.appendChild(this.stat("공격력", atk, atk, ""));
      plain.appendChild(this.stat("공격 속도", spec.aps, spec.aps, "", 2));
      plain.appendChild(this.stat("방어", Math.round(spec.armor * 100), Math.round(spec.armor * 100), "%"));
      plain.appendChild(this.stat("사거리", spec.range, spec.range, ""));
      box.appendChild(plain);
      return box;
    }
    const shield = f.shield > 0 ? " (+" + Math.round(f.shield) + ")" : "";
    box.appendChild(this.bar("info-hp", f.hp, f.maxHp, "체력 " + Math.max(0, Math.round(f.hp)) + " / " + Math.round(f.maxHp) + shield));
    box.appendChild(this.bar("info-mana", f.mana, f.manaMax, "마나 " + Math.round(f.mana) + " / " + f.manaMax));
    const grid = ChessDom.make("div", "info-grid");
    grid.appendChild(this.stat("공격력", Math.round(f.liveAttack), Math.round(f.baseAtk), ""));
    grid.appendChild(this.stat("공격 속도", f.liveRate, f.aps, "", 2));
    grid.appendChild(this.stat("방어", Math.round(f.liveGuard * 100), Math.round(f.armor * 100), "%"));
    grid.appendChild(this.stat("사거리", f.range, spec.range, ""));
    box.appendChild(grid);
    return box;
  }

  private stat(label: string, value: number, base: number, unit: string, digits: number = 0): HTMLElement {
    const cell = ChessDom.make("div", "info-stat");
    cell.appendChild(ChessDom.make("span", "", label));
    const shown = value.toFixed(digits), plain = base.toFixed(digits);
    const tone = shown === plain ? "" : value > base ? " up" : " down";
    cell.appendChild(ChessDom.make("b", tone.trim(), shown + unit));
    return cell;
  }

  private bar(cls: string, value: number, max: number, text: string): HTMLElement {
    const bar = ChessDom.make("div", "info-bar " + cls), fill = ChessDom.make("i");
    fill.style.transform = "scaleX(" + Math.max(0, Math.min(1, max > 0 ? value / max : 0)).toFixed(3) + ")";
    bar.appendChild(fill);
    bar.appendChild(ChessDom.make("span", "", text));
    return bar;
  }

  private monster(live: ChessFighter): void {
    this.root.appendChild(ChessDom.make("b", "info-monster", live.spec.name));
    const box = ChessDom.make("div", "info-stats");
    box.appendChild(this.bar("info-hp", live.hp, live.maxHp, "체력 " + Math.max(0, Math.round(live.hp)) + " / " + Math.round(live.maxHp)));
    this.root.appendChild(box);
  }
}

class ChessRankUpPop {
  static readonly SECONDS = 1.8;
  private readonly root = ChessDom.byId("rankUpPop");
  private left = 0;

  show(name: string, star: ChessStar, face: string): void {
    this.root.textContent = "";
    this.root.className = "star" + star;
    this.root.appendChild(ChessDom.img(face, "rankup-face"));
    const text = ChessDom.make("div", "rankup-text");
    text.appendChild(ChessDom.make("span", "rankup-stars", ChessDom.stars(star)));
    text.appendChild(ChessDom.make("b", "", name + " " + star + "성!"));
    this.root.appendChild(text);
    this.root.hidden = false;
    void this.root.offsetWidth;
    this.root.classList.add("play");
    this.left = ChessRankUpPop.SECONDS;
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) this.root.hidden = true;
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
    gold: "골드 부족",
    full: "대기석 가득 참",
    "board-full": "판에는 레벨 수만큼",
    fighting: "전투 중에는 판의 말 이동·판매 불가",
    "next-fight": "장착 · 다음 전투부터 적용",
    "not-mine": "내 말에만 장착 가능",
    "items-full": "아이템은 말 하나에 3개까지",
    max: "최고 레벨",
    materials: "재료 두 개 선택",
    watching: "관전 중에는 조작할 수 없어요",
    out: "탈락해서 조작할 수 없어요"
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
  readonly units = new ChessUnitLedger();
  games = 0;
  firsts = 0;
  best = 0;
  ranked = new ChessRankTally();

  constructor() {
    try {
      const raw = JSON.parse(localStorage.getItem(ChessSoloRecord.KEY) || "{}") as { games?: number; firsts?: number; best?: number; ranked?: Partial<ChessRankTallyData> };
      this.games = Number(raw.games) || 0;
      this.firsts = Number(raw.firsts) || 0;
      this.best = Number(raw.best) || 0;
      this.ranked = ChessRankTally.from(raw.ranked);
    } catch (error) {
      this.games = 0;
    }
  }

  add(rank: number, units: readonly ChessUnitId[]): boolean {
    const improved = this.best === 0 || rank < this.best;
    this.games++;
    if (rank === 1) this.firsts++;
    if (improved) this.best = rank;
    this.ranked.add(rank);
    this.units.add(units, rank);
    try {
      localStorage.setItem(ChessSoloRecord.KEY, JSON.stringify({ games: this.games, firsts: this.firsts, best: this.best, ranked: this.ranked.toData() }));
    } catch (error) {
      return improved;
    }
    return improved;
  }
}

class ChessStartScreen {
  private readonly root = ChessDom.byId("startScreen");
  level: ChessBotLevel = "normal";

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
  private readonly again = ChessDom.byId<HTMLButtonElement>("btnAgain");
  private readonly leave = ChessDom.byId<HTMLButtonElement>("btnLeave");

  constructor(fast: () => void, again: () => void, leave: () => void) {
    this.fast.addEventListener("click", fast);
    this.again.addEventListener("click", again);
    this.leave.addEventListener("click", leave);
  }

  show(view: ChessSoloView, fresh: boolean, buttons: ChessRankButtons): void {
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
      row.appendChild(this.units(view, p));
      this.table.appendChild(row);
    }
    this.fast.hidden = !buttons.fast;
    this.again.textContent = buttons.again;
    this.leave.textContent = buttons.leave;
    this.root.hidden = false;
  }

  private units(view: ChessSoloView, p: ChessPlayer): HTMLElement {
    const cell = ChessDom.make("td", "rank-units-cell"), final = p.stats.final;
    if (!final || !final.units.length) {
      cell.textContent = "-";
      return cell;
    }
    const strip = ChessDom.make("div", "rank-units");
    cell.appendChild(strip);
    const list = final.units.slice().sort((a, b) => b.star - a.star || ChessUnitBook.get(b.unit).cost - ChessUnitBook.get(a.unit).cost);
    for (const u of list) {
      const unit = ChessDom.make("span", "rank-unit");
      unit.style.setProperty("--cost", ChessCostLook.color(ChessUnitBook.get(u.unit).cost));
      unit.title = ChessUnitBook.get(u.unit).name;
      unit.appendChild(ChessDom.img(view.unitArt(u.unit), "rank-unit-art"));
      unit.appendChild(ChessDom.make("i", "rank-stars", ChessDom.stars(u.star)));
      strip.appendChild(unit);
    }
    return cell;
  }

  hide(): void {
    this.root.hidden = true;
  }
}
