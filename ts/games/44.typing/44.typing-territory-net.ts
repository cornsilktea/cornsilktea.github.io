type TerritoryBotLevel = "easy" | "normal" | "hard";

interface TerritorySeatRecord { g: number; f: number; s: number; k: number }

interface TerritoryNetSeat { readonly id: string; readonly name: string; readonly bot: boolean; readonly rec?: TerritorySeatRecord }

interface TerritoryPlayerRecord extends RkPlayerRecord { rec?: TerritorySeatRecord }

interface TerritoryRoomMatch {
  readonly id: number;
  readonly seed: number;
  readonly lang: TypingLanguage;
  readonly level: TerritoryBotLevel;
  readonly start: number;
  readonly seats: Readonly<Record<string, TerritoryNetSeat>>;
}

type TerritoryLogEntry =
  | { readonly k: "c"; readonly m: number; readonly p: number; readonly w: string; readonly at: number }
  | { readonly k: "t"; readonly m: number; readonly at: number };

interface TerritoryRequestRecord { readonly m?: number; readonly p?: number; readonly w?: string; readonly id?: string }

class WordTerritoryRoomRules {
  static readonly RULES: RkRoomRules = { root: "typingterritory/rooms", seatCount: 4, spectatorSlot: 9, seatOrder: [0, 1, 2, 3], spectatorLimit: 4 };
  static readonly VALUES: readonly string[] = ["match", "lang", "level"];
  static readonly VERSUS_MS = 4500;
  static readonly COUNTDOWN_MS = 3000;
  static readonly BOT_ID = "ai";
  static readonly BOT_NAME = "AI ";
  static readonly LEVEL_NAMES: Readonly<Record<TerritoryBotLevel, string>> = { easy: "쉬움", normal: "보통", hard: "어려움" };
  static readonly WORD_MAX = 40;

  static level(raw: unknown): TerritoryBotLevel {
    return raw === "easy" || raw === "hard" ? raw : "normal";
  }

  static lang(raw: unknown): TypingLanguage {
    return raw === "en" ? "en" : "ko";
  }

  static seatKey(index: number): string {
    return "s" + index;
  }

  static seatList(match: TerritoryRoomMatch): TerritoryNetSeat[] {
    const list: TerritoryNetSeat[] = [];
    for (let i = 0; i < WordTerritoryRoomRules.RULES.seatCount; i++) {
      const seat = match.seats ? match.seats[WordTerritoryRoomRules.seatKey(i)] : undefined;
      if (seat) list.push(seat);
    }
    return list;
  }

  static botSeat(index: number): TerritoryNetSeat {
    return { id: WordTerritoryRoomRules.BOT_ID + (index + 1), name: WordTerritoryRoomRules.BOT_NAME + (index + 1), bot: true };
  }

  static botKpm(level: TerritoryBotLevel): number {
    return WordTerritoryBot.LEVELS[level] as number;
  }
}

class WordTerritoryLogKey {
  static of(index: number): string {
    return "e" + String(index).padStart(6, "0");
  }

  static index(key: string): number {
    return /^e\d+$/.test(key) ? Number(key.slice(1)) : -1;
  }
}

class WordTerritoryLogBook {
  private readonly pending = new Map<number, TerritoryLogEntry>();
  private next = 0;
  private listener: ((snapshot: FirebaseSnapshot) => void) | null = null;
  private closed = false;

  constructor(private readonly ref: FirebaseRef, private readonly take: (entry: TerritoryLogEntry, quiet: boolean, applied: boolean) => void, private readonly caughtUp: () => void) {}

  async open(): Promise<void> {
    const snapshot = await this.ref.once("value");
    if (this.closed) return;
    const all = snapshot.val<Record<string, TerritoryLogEntry>>() || {};
    Object.keys(all).forEach((key) => this.hold(key, all[key] as TerritoryLogEntry));
    this.drain(true);
    this.caughtUp();
    this.listener = this.ref.on("child_added", (child) => {
      this.hold(child.key, child.val<TerritoryLogEntry>());
      this.drain(false);
    });
  }

  write(entry: TerritoryLogEntry): void {
    const index = this.next++;
    void this.ref.child(WordTerritoryLogKey.of(index)).set(entry);
    this.take(entry, false, true);
  }

  close(): void {
    this.closed = true;
    if (this.listener) this.ref.off("child_added", this.listener);
    this.listener = null;
  }

  private hold(key: string, entry: TerritoryLogEntry | null): void {
    const index = WordTerritoryLogKey.index(key);
    if (index >= this.next && entry) this.pending.set(index, entry);
  }

  private drain(quiet: boolean): void {
    let entry = this.pending.get(this.next);
    while (entry) {
      this.pending.delete(this.next);
      this.next++;
      this.take(entry, quiet, false);
      entry = this.pending.get(this.next);
    }
  }
}

interface WordTerritoryNetHooks {
  events(list: readonly WordTerritoryEvent[], quiet: boolean): void;
  ended(quiet: boolean): void;
}

class WordTerritoryNetMatch {
  static readonly LOBBY_AFTER_MS = 1500;
  readonly match: WordTerritoryMatch;
  readonly seats: readonly TerritoryNetSeat[];
  readonly names: readonly string[];
  readonly bots: readonly boolean[];
  readonly mySeat: number;
  private readonly botPlayers: WordTerritoryBot[];
  private readonly book: WordTerritoryLogBook;
  private readonly queue: { p: number; w: string }[] = [];
  private desk: WordTerritoryRequestDesk | null = null;
  private seen = 0;
  private ready = false;
  private endedNoted = false;
  private finishAt = 0;
  private finished = false;
  private serial = 0;

  constructor(private readonly session: RkSession<TerritoryPlayerRecord>, private readonly backend: RkBackend, readonly live: TerritoryRoomMatch, private readonly hooks: WordTerritoryNetHooks) {
    this.seats = WordTerritoryRoomRules.seatList(live);
    this.names = this.seats.map((seat) => seat.bot ? seat.name + " · " + WordTerritoryRoomRules.LEVEL_NAMES[live.level] : seat.name);
    this.bots = this.seats.map((seat) => seat.bot);
    this.mySeat = this.seats.findIndex((seat) => !seat.bot && seat.id === session.myId);
    this.match = new WordTerritoryMatch(live.lang, live.seed);
    this.botPlayers = this.seats.map((seat, index) => seat.bot ? new WordTerritoryBot(index, WordTerritoryRoomRules.botKpm(live.level), new WordTerritoryRandom(live.seed + 7919 * (index + 1))) : null).filter((bot): bot is WordTerritoryBot => !!bot);
    this.book = new WordTerritoryLogBook(session.ref.child("log"), (entry, quiet, applied) => this.take(entry, quiet, applied), () => { this.ready = true; });
  }

  get hosting(): boolean { return this.session.isHost(); }
  get caughtUp(): boolean { return this.ready; }

  open(): void {
    void this.book.open().catch(() => undefined);
  }

  clock(): number {
    return this.backend.now() - this.live.start;
  }

  seatOf(id: string): number {
    return this.seats.findIndex((seat) => !seat.bot && seat.id === id);
  }

  humanCount(): number {
    return this.seats.filter((seat) => !seat.bot).length;
  }

  submit(text: string): void {
    if (this.mySeat < 0 || this.match.ended) return;
    const word = text.slice(0, WordTerritoryRoomRules.WORD_MAX);
    if (this.hosting) {
      this.queue.push({ p: this.mySeat, w: word });
      this.update();
      return;
    }
    const key = this.session.myId + "_" + Date.now().toString(36) + "_" + this.serial++;
    void this.session.ref.child("req/" + key).set({ m: this.live.id, p: this.mySeat, w: word, id: this.session.myId });
  }

  enqueue(record: TerritoryRequestRecord): void {
    if (record.m !== this.live.id || typeof record.p !== "number" || typeof record.w !== "string" || typeof record.id !== "string") return;
    const seat = this.seats[record.p];
    if (!seat || seat.bot || seat.id !== record.id) return;
    this.queue.push({ p: record.p, w: record.w.slice(0, WordTerritoryRoomRules.WORD_MAX) });
  }

  update(): void {
    if (!this.ready) return;
    if (this.hosting && !this.desk) this.desk = new WordTerritoryRequestDesk(this, this.session.ref.child("req"));
    if (!this.hosting && this.desk) {
      this.desk.close();
      this.desk = null;
    }
    if (this.hosting) this.drive();
  }

  close(): void {
    this.book.close();
    if (this.desk) this.desk.close();
    this.desk = null;
  }

  private drive(): void {
    const t = this.clock();
    if (t < 0) return;
    if (this.match.ended) {
      this.finishRoom();
      return;
    }
    const at = Math.min(Math.round(t), WordTerritoryRules.MATCH_MS);
    this.tickAt(at);
    if (this.match.ended) return;
    this.queue.splice(0).forEach((request) => this.claimAt(request.p, request.w, at));
    for (const bot of this.botPlayers) {
      const plan = bot.plan;
      const event = bot.step(this.match, at);
      if (event && plan) this.book.write({ k: "c", m: this.live.id, p: bot.seat, w: plan.text, at });
    }
  }

  private tickAt(at: number): void {
    const before = this.match.progressMark();
    this.match.tick(at);
    if (this.match.progressMark() !== before) this.book.write({ k: "t", m: this.live.id, at });
  }

  private claimAt(seat: number, word: string, at: number): void {
    const event = this.match.claim(seat, word, at);
    if (event) this.book.write({ k: "c", m: this.live.id, p: seat, w: word, at });
  }

  private finishRoom(): void {
    if (this.finished) return;
    const now = this.backend.now();
    if (!this.finishAt) this.finishAt = now + WordTerritoryNetMatch.LOBBY_AFTER_MS;
    if (now < this.finishAt) return;
    this.finished = true;
    void this.session.ref.update({ status: "lobby" });
  }

  private take(entry: TerritoryLogEntry, quiet: boolean, applied: boolean): void {
    if (!entry || entry.m !== this.live.id) return;
    if (!applied) {
      if (entry.k === "t") this.match.tick(entry.at);
      else this.match.claim(entry.p, entry.w, entry.at);
    }
    const list = this.match.events.slice(this.seen);
    this.seen = this.match.events.length;
    if (list.length) this.hooks.events(list, quiet);
    if (this.match.ended && !this.endedNoted) {
      this.endedNoted = true;
      this.hooks.ended(quiet);
    }
  }
}

class WordTerritoryRequestDesk {
  private readonly listener: (snapshot: FirebaseSnapshot) => void;

  constructor(private readonly net: WordTerritoryNetMatch, private readonly ref: FirebaseRef) {
    this.listener = ref.on("child_added", (snapshot) => this.take(snapshot));
  }

  close(): void {
    this.ref.off("child_added", this.listener);
  }

  private take(snapshot: FirebaseSnapshot): void {
    const raw = snapshot.val<TerritoryRequestRecord>();
    void this.ref.child(snapshot.key).remove();
    if (raw && typeof raw === "object") this.net.enqueue(raw);
  }
}

class WordTerritoryDemo {
  static readonly SPEEDS: readonly number[] = [210, 170, 240, 190];
  match: WordTerritoryMatch;
  private bots: WordTerritoryBot[] = [];
  private startedAt = 0;
  private restartAt = 0;
  readonly names: readonly string[] = ["", "", "", ""];
  readonly bots4: readonly boolean[] = [true, true, true, true];
  onEvents: (list: readonly WordTerritoryEvent[]) => void = () => undefined;
  private seen = 0;

  constructor() {
    this.match = this.fresh();
  }

  private fresh(): WordTerritoryMatch {
    const seed = (Math.random() * 0x7fffffff) >>> 0;
    const match = new WordTerritoryMatch("ko", seed);
    this.bots = WordTerritoryDemo.SPEEDS.map((kpm, seat) => new WordTerritoryBot(seat, kpm, new WordTerritoryRandom(seed + seat + 1)));
    this.startedAt = performance.now();
    this.restartAt = 0;
    this.seen = 0;
    return match;
  }

  clock(): number {
    return performance.now() - this.startedAt;
  }

  step(): void {
    const now = performance.now();
    if (this.match.ended) {
      if (!this.restartAt) this.restartAt = now + 3000;
      if (now >= this.restartAt) this.match = this.fresh();
      return;
    }
    const at = Math.min(Math.round(this.clock()), WordTerritoryRules.MATCH_MS);
    this.match.tick(at);
    this.bots.forEach((bot) => bot.step(this.match, at));
    const list = this.match.events.slice(this.seen);
    this.seen = this.match.events.length;
    if (list.length) this.onEvents(list);
  }
}

interface WordTerritoryViewSource {
  readonly match: WordTerritoryMatch;
  readonly mySeat: number;
  readonly names: readonly string[];
  readonly bots: readonly boolean[];
  clock(): number;
  submit(text: string): void;
  leftSeats(): ReadonlySet<number>;
  roomCode(): string;
}

class WordTerritoryPlayView {
  static readonly PENDING_MS = 1500;
  static readonly HURRY_MS = 15000;
  readonly root = TypingDom.byId("terrPlay");
  readonly banner = new WordTerritoryEndBanner(TypingDom.byId("terrBanner"));
  readonly painter: WordTerritoryBoardPainter;
  private readonly scoreboard = new WordTerritoryScoreboard(TypingDom.byId("terrBoard"));
  private readonly feed = new WordTerritoryFeed(TypingDom.byId("terrFeed"));
  private readonly hud = TypingDom.byId("terrHud");
  private readonly clockText = TypingDom.byId("terrClock");
  private readonly roomTag = TypingDom.byId("terrRoomTag");
  private readonly input = TypingDom.byId<HTMLInputElement>("terrInput");
  private readonly inputRow = TypingDom.byId("terrInputRow");
  private readonly kpmText = TypingDom.byId("terrKpm");
  private readonly watchTag = TypingDom.byId("terrWatch");
  private source: WordTerritoryViewSource | null = null;
  private live = false;
  private composing = false;
  private enterPending = false;
  private pending = -1;
  private pendingAt = 0;
  private readonly lastClaim = new Map<number, number>();

  constructor() {
    this.painter = new WordTerritoryBoardPainter(TypingDom.byId<HTMLCanvasElement>("terrCanvas"), new WordTerritoryHex(WordTerritoryRules.RADIUS), { top: 64, bottom: 92 });
    this.input.addEventListener("compositionstart", () => { this.composing = true; });
    this.input.addEventListener("compositionend", () => {
      this.composing = false;
      if (this.enterPending) { this.enterPending = false; this.submit(); }
    });
    this.input.addEventListener("keydown", (event) => this.keydown(event));
    this.input.addEventListener("paste", (event) => event.preventDefault());
    this.input.addEventListener("drop", (event) => event.preventDefault());
    TypingDom.byId("terrCanvas").addEventListener("pointerdown", () => this.focus());
  }

  get playing(): boolean { return this.live; }

  showLive(source: WordTerritoryViewSource): void {
    this.source = source;
    this.live = true;
    this.painter.aside(false);
    this.painter.effects.clear();
    this.feed.clear();
    this.lastClaim.clear();
    this.pending = -1;
    this.root.hidden = false;
    this.hud.hidden = false;
    this.inputRow.hidden = source.mySeat < 0;
    this.watchTag.hidden = source.mySeat >= 0;
    this.input.value = "";
    this.roomTag.textContent = source.roomCode() ? "방 코드 " + source.roomCode() : "";
    this.focus();
  }

  showDemo(source: WordTerritoryViewSource): void {
    this.source = source;
    this.live = false;
    this.painter.aside(true);
    this.root.hidden = false;
    this.hud.hidden = true;
    this.inputRow.hidden = true;
    this.banner.hide();
  }

  hide(): void {
    this.root.hidden = true;
    this.live = false;
    this.banner.hide();
  }

  focus(): void {
    if (this.live && this.source && this.source.mySeat >= 0) this.input.focus({ preventScroll: true });
  }

  events(list: readonly WordTerritoryEvent[], quiet: boolean): void {
    const source = this.source;
    if (quiet || !source) return;
    const now = performance.now();
    const fx = this.painter.effects;
    list.forEach((event) => {
      const color = event.seat >= 0 ? WordTerritoryPalette.color(event.seat) : WordTerritoryPalette.METEOR;
      if (event.kind === "claim" || event.kind === "steal") {
        fx.claim(event.cells, color, now);
        this.lastClaim.set(event.seat, event.cells[0] as number);
        if (event.seat === source.mySeat && event.cells.includes(this.pending)) this.pending = -1;
      } else if (event.kind === "enclose" || event.kind === "bomb") {
        fx.claim(event.cells, color, now);
        if (event.cells.length) fx.add("label", event.cells[0] as number, color, now, 1200, (event.kind === "bomb" ? "💥 +" : "+") + event.cells.length);
      } else if (event.kind === "luck") {
        fx.claim(event.cells, color, now);
        const at = this.lastClaim.get(event.seat);
        if (at !== undefined) fx.add("label", at, color, now, 1300, "❓ " + WordTerritoryEventText.luckLabel(event));
      } else if (event.kind === "meteor") {
        fx.meteor(event.cells, now);
      } else if (event.kind === "blocked") {
        if (event.seat === source.mySeat) this.pending = -1;
        fx.add("label", event.cells[0] as number, WordTerritoryPalette.SHIELD, now, 1000, "🛡");
      } else if (event.kind === "bombGift" && event.seat === source.mySeat) {
        fx.add("label", event.cells[0] as number, "#FFD27A", now, 1800, "💥 폭탄 선물!");
      }
      if (this.live) {
        const text = WordTerritoryEventText.feed(event, (seat) => source.names[seat] || "?");
        if (text) this.feed.push(text, color);
      }
    });
  }

  frame(): void {
    const source = this.source;
    if (!source || this.root.hidden) return;
    const now = performance.now();
    if (this.pending >= 0 && now - this.pendingAt > WordTerritoryPlayView.PENDING_MS) this.pending = -1;
    const clock = source.clock();
    const countdown = this.live && clock < 0 && clock >= -WordTerritoryRoomRules.COUNTDOWN_MS ? Math.ceil(-clock / 1000) : 0;
    this.painter.paint({ match: source.match, viewer: this.live ? source.mySeat : -1, typed: this.live ? this.input.value : "", pending: this.pending, clock, countdown }, now);
    if (!this.live) return;
    this.feed.update();
    this.drawHud(source, clock);
  }

  private drawHud(source: WordTerritoryViewSource, clock: number): void {
    const elapsed = Math.max(0, Math.min(clock, WordTerritoryRules.MATCH_MS));
    const left = WordTerritoryRules.MATCH_MS - elapsed;
    const seconds = Math.ceil(left / 1000);
    const text = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    if (this.clockText.textContent !== text) this.clockText.textContent = text;
    this.clockText.classList.toggle("hurry", left <= WordTerritoryPlayView.HURRY_MS && left > 0);
    const minutes = Math.max(1 / 60, elapsed / 60000);
    const match = source.match;
    const left2 = source.leftSeats();
    const rows: WordTerritoryStandingRow[] = match.standings().map((row) => ({
      seat: row.seat, name: source.names[row.seat] || "?", rank: row.rank, score: row.score,
      kpm: elapsed > 0 ? Math.round((match.seats[row.seat] as WordTerritorySeat).keys / minutes) : 0,
      me: row.seat === source.mySeat, bot: !!source.bots[row.seat], left: left2.has(row.seat)
    }));
    this.scoreboard.show(rows);
    if (source.mySeat >= 0) {
      const mine = rows.find((row) => row.me);
      const kpm = "타수 " + (mine ? mine.kpm : 0);
      if (this.kpmText.textContent !== kpm) this.kpmText.textContent = kpm;
    }
  }

  private keydown(event: KeyboardEvent): void {
    if (event.key === "Enter") {
      event.preventDefault();
      if (event.isComposing || this.composing) { this.enterPending = true; return; }
      this.submit();
      return;
    }
    if (event.key === " " && !event.isComposing && this.source && this.source.match.language === "en") {
      event.preventDefault();
      this.submit();
    }
  }

  private submit(): void {
    const source = this.source;
    const text = this.input.value.trim();
    if (!source || !this.live || !text || source.mySeat < 0) return;
    if (source.clock() < 0 || source.match.ended) return;
    const hit = source.match.targets(source.mySeat).find((target) => WordTerritoryRules.sameText(target.text, text));
    this.input.value = "";
    this.inputRow.classList.remove("hit", "miss");
    void this.inputRow.offsetWidth;
    if (!hit) {
      this.inputRow.classList.add("miss");
      return;
    }
    this.inputRow.classList.add("hit");
    this.pending = hit.index;
    this.pendingAt = performance.now();
    source.submit(text);
  }
}

interface TerritoryRoomSeatView { readonly name: string; readonly seat: number; readonly me: boolean; readonly bot: boolean }

interface TerritoryRoomView {
  readonly code: string;
  readonly seats: readonly TerritoryRoomSeatView[];
  readonly watchers: number;
  readonly host: boolean;
  readonly spectator: boolean;
  readonly lang: TypingLanguage;
  readonly level: TerritoryBotLevel;
  readonly note: string;
  readonly matched: boolean;
}

interface TerritoryRoomActions {
  start(): void;
  leave(): void;
  lang(lang: TypingLanguage): void;
  level(level: TerritoryBotLevel): void;
}

class WordTerritoryRoomCard {
  private readonly root = TypingDom.byId("terrRoom");
  private readonly code = TypingDom.byId("terrRoomCode");
  private readonly seats = TypingDom.byId("terrSeats");
  private readonly opts = TypingDom.byId("terrRoomOpts");
  private readonly note = TypingDom.byId("terrRoomNote");
  private readonly start = TypingDom.byId<HTMLButtonElement>("terrRoomStart");

  constructor(actions: TerritoryRoomActions) {
    this.start.addEventListener("click", () => actions.start());
    TypingDom.byId("terrRoomLeave").addEventListener("click", () => actions.leave());
    this.opts.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>("[data-terr-lang],[data-terr-level]");
      if (!button) return;
      if (button.dataset.terrLang) actions.lang(WordTerritoryRoomRules.lang(button.dataset.terrLang));
      else actions.level(WordTerritoryRoomRules.level(button.dataset.terrLevel));
    });
  }

  get open(): boolean { return !this.root.hidden; }

  show(view: TerritoryRoomView): void {
    this.code.textContent = "방 코드 " + view.code;
    this.code.appendChild(TypingDom.make("small", "", view.watchers ? "관전 " + view.watchers + "명" : "빈자리는 AI가 채워요"));
    this.seats.textContent = "";
    view.seats.forEach((seat) => this.seats.appendChild(WordTerritoryRoomCard.seat(seat)));
    this.opts.querySelectorAll<HTMLButtonElement>("[data-terr-lang]").forEach((button) => {
      button.classList.toggle("on", button.dataset.terrLang === view.lang);
      button.disabled = !view.host || view.matched;
    });
    this.opts.querySelectorAll<HTMLButtonElement>("[data-terr-level]").forEach((button) => {
      button.classList.toggle("on", button.dataset.terrLevel === view.level);
      button.disabled = !view.host || view.matched;
    });
    this.start.hidden = !view.host || view.matched;
    this.note.textContent = view.note || WordTerritoryRoomCard.hint(view);
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  private static hint(view: TerritoryRoomView): string {
    if (view.matched) return "매칭됐어요! 모두 들어오면 시작해요";
    if (view.spectator) return "관전으로 들어왔어요. 자리가 나면 다음 판에 함께해요";
    return view.host ? "" : "방장이 시작하면 바로 시작해요";
  }

  private static seat(seat: TerritoryRoomSeatView): HTMLElement {
    const box = TypingDom.make("div", "terr-seat" + (seat.me ? " me" : ""));
    box.style.borderColor = WordTerritoryPalette.color(seat.seat);
    const face = TypingDom.make("i", "", seat.bot ? "🤖" : Array.from(seat.name || "?")[0] || "?");
    face.style.background = WordTerritoryPalette.color(seat.seat);
    box.appendChild(face);
    box.appendChild(TypingDom.make("b", "", seat.name));
    box.appendChild(TypingDom.make("span", "", seat.bot ? "AI" : seat.me ? "나" : "플레이어"));
    return box;
  }
}

interface TerritoryVersusSeat { readonly name: string; readonly seat: number; readonly me: boolean; readonly bot: boolean; readonly level: TerritoryBotLevel; readonly rec: TerritorySeatRecord | null }

class WordTerritoryVersusCurtain {
  private readonly root = TypingDom.byId("terrVersus");
  private readonly grid = TypingDom.byId("terrVsGrid");
  private readonly title = TypingDom.byId("terrVsTitle");
  private shownFor = 0;

  get open(): boolean { return !this.root.hidden; }

  show(matchId: number, title: string, seats: readonly TerritoryVersusSeat[]): void {
    if (this.shownFor === matchId && this.open) return;
    this.shownFor = matchId;
    this.title.textContent = title;
    this.grid.textContent = "";
    seats.forEach((seat) => this.grid.appendChild(WordTerritoryVersusCurtain.card(seat)));
    this.grid.appendChild(TypingDom.make("div", "tvs-mark", "VS"));
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  private static card(seat: TerritoryVersusSeat): HTMLElement {
    const card = TypingDom.make("div", "tvs-card" + (seat.me ? " me" : ""));
    card.style.borderColor = WordTerritoryPalette.color(seat.seat);
    const head = TypingDom.make("div", "tvs-head");
    const face = TypingDom.make("i", "", seat.bot ? "🤖" : Array.from(seat.name || "?")[0] || "?");
    face.style.background = WordTerritoryPalette.color(seat.seat);
    head.appendChild(face);
    const info = TypingDom.make("div", "tvs-info");
    info.appendChild(TypingDom.make("b", "", seat.name));
    info.appendChild(TypingDom.make("small", "", seat.bot ? "🤖 AI · " + WordTerritoryRoomRules.LEVEL_NAMES[seat.level] + " (" + WordTerritoryRoomRules.botKpm(seat.level) + "타)" : seat.me ? "나" : "플레이어"));
    head.appendChild(info);
    card.appendChild(head);
    const stats = TypingDom.make("div", "tvs-stats");
    const rec = seat.rec;
    if (seat.bot) stats.appendChild(TypingDom.make("span", "tvs-none", "컴퓨터"));
    else if (!rec || !rec.g) stats.appendChild(TypingDom.make("span", "tvs-none", "기록 없음"));
    else {
      const stat = (label: string, value: string) => {
        const box = TypingDom.make("span", "tvs-stat");
        box.appendChild(TypingDom.make("small", "", label));
        box.appendChild(TypingDom.make("b", "", value));
        stats.appendChild(box);
      };
      stat("1위", Math.round(rec.f / rec.g * 100) + "%");
      stat("평균 순위", (rec.s / rec.g).toFixed(1) + "위");
      stat("평균 타수", Math.round(rec.k / rec.g) + "타");
      stat("판 수", rec.g + "판");
    }
    card.appendChild(stats);
    return card;
  }
}

class WordTerritoryResultCard {
  private readonly root = TypingDom.byId("terrResult");
  private readonly title = TypingDom.byId("terrResTitle");
  private readonly table = TypingDom.byId("terrResTable");
  private readonly message = TypingDom.byId("terrResMsg");
  private readonly again = TypingDom.byId<HTMLButtonElement>("terrResAgain");
  private readonly leave = TypingDom.byId<HTMLButtonElement>("terrResLeave");

  constructor(actions: { again(): void; leave(): void }) {
    this.again.addEventListener("click", () => actions.again());
    this.leave.addEventListener("click", () => actions.leave());
  }

  get open(): boolean { return !this.root.hidden; }

  show(title: string, html: string, message: string, againLabel: string, leaveLabel: string): void {
    this.title.textContent = title;
    this.table.innerHTML = html;
    this.message.textContent = message;
    this.again.textContent = againLabel;
    this.leave.textContent = leaveLabel;
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }
}

class WordTerritoryRecorder {
  private key = "";
  private net: WordTerritoryNetMatch | null = null;
  private random = false;
  private done = false;

  constructor(private readonly account: TerritoryAccount, private readonly leftSeats: () => ReadonlySet<number>) {}

  begin(key: string, net: WordTerritoryNetMatch, random: boolean): void {
    this.key = key;
    this.net = net.mySeat >= 0 ? net : null;
    this.random = random;
    this.done = false;
  }

  finish(): TerritoryAccountReport | null {
    const net = this.net;
    if (!net || this.done || !net.match.ended) return null;
    this.done = true;
    const report = this.report(net, false);
    this.account.record(report);
    return report;
  }

  leave(): void {
    const report = this.current();
    this.net = null;
    if (!report) return;
    this.done = true;
    this.account.record(report);
  }

  keep(): void {
    const report = this.current();
    if (report) this.account.stash(report);
  }

  current(): TerritoryAccountReport | null {
    const net = this.net;
    if (!net || this.done) return null;
    if (net.match.ended) return this.report(net, false);
    if (net.clock() < 0 && !this.random) return null;
    return this.report(net, true);
  }

  private report(net: WordTerritoryNetMatch, iLeft: boolean): TerritoryAccountReport {
    const clock = Math.max(0, net.clock());
    const progress = iLeft ? AccountForfeit.progressOnLeave(this.random, clock / WordTerritoryRules.MATCH_MS) : 1;
    const report = TerritoryReportBuilder.build(this.key, net.match, net.names, net.bots, net.mySeat, clock, iLeft, this.random, this.leftSeats());
    return Object.assign(report, { progress });
  }
}

interface TerritoryRoomPlace {
  inRoom(): boolean;
  inParty(): boolean;
  playing(): boolean;
  code(): string;
  connectionLost(): void;
}

class WordTerritoryClassroomRoute {
  static readonly ROUTES = "games/44.typing/lan-routes.json";
  static readonly LOBBY = "로비";
  static readonly WAITING = "대기방";
  static readonly PLAYING = "게임중";
  static readonly PLACE_MS = 1000;
  private shownPlace = WordTerritoryClassroomRoute.LOBBY;

  constructor(private readonly view: TerritoryRoomPlace) {}

  static roomKeys(database: FirebaseDatabase | null, root: string): Promise<string[]> | null {
    if (database instanceof LanSplitDatabase && database.isLocal(root)) return database.local.childKeys(root);
    return null;
  }

  open(backend: RkBackend): Promise<void> {
    const remote = backend.database;
    if (!remote || typeof LanClassroom === "undefined") return Promise.resolve();
    return new Promise((done) => {
      LanClassroom.shared().open(remote, {
        routes: WordTerritoryClassroomRoute.ROUTES,
        place: WordTerritoryClassroomRoute.LOBBY,
        busy: () => this.view.inRoom() || this.view.inParty(),
        lost: () => this.view.connectionLost()
      }, (database) => {
        if (LanClassroom.shared().usingClassroom()) {
          backend.useDatabase(database, (root) => WordTerritoryClassroomRoute.roomKeys(database, root));
          window.setInterval(() => this.followPlace(), WordTerritoryClassroomRoute.PLACE_MS);
        }
        done();
      });
    });
  }

  private place(): string {
    if (!this.view.inRoom()) return WordTerritoryClassroomRoute.LOBBY;
    const label = this.view.playing() ? WordTerritoryClassroomRoute.PLAYING : WordTerritoryClassroomRoute.WAITING;
    return label + "(코드 " + this.view.code() + ")";
  }

  private followPlace(): void {
    const place = this.place();
    if (place === this.shownPlace) return;
    this.shownPlace = place;
    LanClassroom.shared().setPlace(place);
  }
}

class WordTerritoryRandomRecord {
  private tally: TerritorySeatRecord = { g: 0, f: 0, s: 0, k: 0 };

  adopt(rm: TerritoryRandomTally | null | undefined): void {
    if (rm) this.tally = { g: rm.g, f: rm.f, s: rm.s, k: rm.k };
  }

  toSeat(): TerritorySeatRecord {
    return Object.assign({}, this.tally);
  }

  place(): MkPlaceRecord {
    return { g: this.tally.g, s: this.tally.s };
  }

  add(rank: number, kpm: number, win: boolean): void {
    this.tally = { g: this.tally.g + 1, f: this.tally.f + (win ? 1 : 0), s: this.tally.s + rank, k: this.tally.k + kpm };
  }
}

class WordTerritoryRandomSetup {
  static readonly WAIT_MS = 20000;
  static readonly AI_MS = 60000;

  static create(backend: RkBackend, directory: RkDirectory<TerritoryPlayerRecord>, myId: string, port: RkMatchPort<TerritoryPlayerRecord>, stats: MkStatsLink): MkRandomFlow {
    const seats = WordTerritoryRoomRules.RULES.seatCount, wait = WordTerritoryRandomSetup.WAIT_MS;
    return RkRandomSetup.create<TerritoryPlayerRecord>({
      backend, directory, myId, port,
      rules: WordTerritoryRoomRules.RULES,
      options: {
        gameRoot: "typingterritory",
        queue: "typingterritory",
        partyLimit: 1,
        matcher: new MkRankBandRoomMatcher(1, seats, 2, { 2: wait, 3: wait }),
        intro: "매칭 시작을 누르면 비슷한 실력의 친구 4명이 모여 한글 낱말 영토전을 해요.",
        solo: true,
        showRank: true,
        aiFallbackMs: WordTerritoryRandomSetup.AI_MS,
        stats
      },
      assign: (plan) => MkSeatAssign.bySide(plan, 1),
      screen: TypingDom.byId("terrParty"),
      mount: TypingDom.byId("terrPartyMount")
    });
  }
}

class WordTerritoryRoomPresence {
  private ids: Set<string> | null = null;
  private readonly listener = (snapshot: FirebaseSnapshot) => this.read(snapshot);

  constructor(private readonly ref: FirebaseRef, private readonly changed: () => void) {
    ref.on("value", this.listener);
  }

  present(players: ReadonlyMap<string, TerritoryPlayerRecord>): Map<string, TerritoryPlayerRecord> {
    const ids = this.ids, kept = new Map<string, TerritoryPlayerRecord>();
    players.forEach((record, id) => { if (!ids || ids.has(id)) kept.set(id, record); });
    return kept;
  }

  has(id: string): boolean {
    return !this.ids || this.ids.has(id);
  }

  close(): void {
    this.ref.off("value", this.listener);
  }

  private read(snapshot: FirebaseSnapshot): void {
    this.ids = new Set(Object.keys(snapshot.val<Record<string, unknown>>() || {}));
    this.changed();
  }
}

interface WordTerritoryScreensPort {
  showStart(message: string): void;
  showParty(): void;
  showRoom(): void;
  showPlay(): void;
}

class WordTerritoryRoomController {
  static readonly LEAVE_QUESTION = "방에서 나갈까요?";
  static readonly SERVER_DOWN = "서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요";
  readonly backend = new RkBackend();
  private readonly directory = new RkDirectory<TerritoryPlayerRecord>(this.backend, WordTerritoryRoomRules.RULES);
  private readonly plan = new RkSeatPlan(WordTerritoryRoomRules.RULES);
  private readonly myId = RkReloadResume.identity(WordTerritoryRoomRules.RULES);
  private readonly card: WordTerritoryRoomCard;
  private readonly curtain = new WordTerritoryVersusCurtain();
  private readonly result: WordTerritoryResultCard;
  private readonly joinInput = TypingDom.byId<HTMLInputElement>("terrJoinCode");
  private readonly startNote = TypingDom.byId("terrNote");
  private readonly randomRecord = new WordTerritoryRandomRecord();
  private readonly recorder: WordTerritoryRecorder;
  private readonly classroom: Promise<void>;
  private session: RkSession<TerritoryPlayerRecord> | null = null;
  private presence: WordTerritoryRoomPresence | null = null;
  private randomFlow: MkRandomFlow | null = null;
  net: WordTerritoryNetMatch | null = null;
  private doneMatch = 0;
  private note = "";
  private busy = false;

  constructor(private readonly account: TerritoryAccount, private readonly view: WordTerritoryPlayView, private readonly screens: WordTerritoryScreensPort) {
    this.recorder = new WordTerritoryRecorder(account, () => this.leftSeats());
    this.card = new WordTerritoryRoomCard({ start: () => this.launch(), leave: () => this.leave(""), lang: (lang) => this.setValue("lang", lang), level: (level) => this.setValue("level", level) });
    this.result = new WordTerritoryResultCard({ again: () => this.again(), leave: () => this.leave("") });
    TypingDom.byId("terrCreate").addEventListener("click", () => { void this.create(); });
    TypingDom.byId("terrRandom").addEventListener("click", () => { void this.createParty(); });
    TypingDom.byId("terrJoin").addEventListener("click", () => { void this.join(); });
    TypingDom.byId("terrLeave").addEventListener("click", () => { if (window.confirm(this.question())) this.leave(""); });
    this.joinInput.addEventListener("keydown", (event) => { if (event.key === "Enter") void this.join(); });
    window.addEventListener("pagehide", () => {
      this.recorder.keep();
      if (this.session) this.session.removeMineOnUnload();
    });
    this.classroom = new WordTerritoryClassroomRoute({
      inRoom: () => !!this.session,
      inParty: () => !!this.randomFlow && this.randomFlow.inParty(),
      playing: () => !!this.net,
      code: () => this.session ? this.session.code : "",
      connectionLost: () => { if (this.session) this.leave("연결이 끊겼어요"); }
    }).open(this.backend);
  }

  adoptStats(node: TerritoryAccountStatsNode | null): void {
    if (node) this.randomRecord.adopt(node.rm);
  }

  get inRoom(): boolean { return !!this.session; }

  resume(): void {
    void this.classroom.then(() => {
      if (this.backend.database && !this.session) RkReloadResume.resumeInto(this.backend, WordTerritoryRoomRules.RULES, (code) => this.enter(code, false, ""));
    });
  }

  update(): void {
    const net = this.net;
    if (!net) return;
    net.update();
    if (net.clock() < -WordTerritoryRoomRules.COUNTDOWN_MS && !net.match.ended) this.showCurtain(net);
    else if (this.curtain.open) {
      this.curtain.hide();
      this.view.focus();
    }
  }

  leaveQuietly(): void {
    this.forfeitRandom();
    this.closeRoom();
  }

  leave(message: string): void {
    this.forfeitRandom();
    this.closeRoom();
    const flow = this.randomFlow;
    if (flow && flow.inParty()) {
      flow.backToParty(message);
      return;
    }
    this.screens.showStart(message);
  }

  private closeRoom(): void {
    this.recorder.leave();
    const session = this.session;
    this.session = null;
    if (this.net) this.net.close();
    this.net = null;
    if (this.presence) this.presence.close();
    this.presence = null;
    this.curtain.hide();
    this.result.hide();
    this.card.hide();
    this.view.banner.hide();
    if (session) session.leave();
  }

  private flow(): MkRandomFlow {
    if (!this.randomFlow) this.randomFlow = WordTerritoryRandomSetup.create(this.backend, this.directory, this.myId, this.port(), new AccountStatsOpener(() => this.account.openStats(), this.account.pendingGuard(() => this.recorder.current())));
    return this.randomFlow;
  }

  private port(): RkMatchPort<TerritoryPlayerRecord> {
    return {
      myRecord: () => this.record(),
      enterTicketRoom: (code, hosting) => this.enterTicketRoom(code, hosting),
      leaveRoomQuietly: () => this.closeRoom(),
      startMatch: () => this.launch(),
      showParty: () => { this.screens.showParty(); this.flow().render(); },
      showStart: (message) => this.screens.showStart(message),
      presentIds: () => this.session ? RkMatchHooks.humanIds(this.players(this.session)) : [],
      memberExtra: () => ({ place: this.randomRecord.place() })
    };
  }

  private matched(): boolean {
    return !!this.randomFlow && this.randomFlow.hasTicket();
  }

  private question(): string {
    return this.randomFlow && this.net && this.randomFlow.forfeitApplies() ? MkForfeit.QUESTION : WordTerritoryRoomController.LEAVE_QUESTION;
  }

  private forfeitRandom(): void {
    const flow = this.randomFlow;
    if (!flow || !this.net || !flow.forfeitApplies()) return;
    flow.forfeitIfLate();
  }

  private say(message: string): void {
    this.startNote.textContent = message;
  }

  private record(): TerritoryPlayerRecord {
    return { nick: PlayerProfile.storedNick() || "플레이어", isBot: false, joinedAt: this.backend.now(), slot: 0, look: new PlayerProfile().look, spectator: false, rec: this.randomRecord.toSeat() };
  }

  private async ready(): Promise<boolean> {
    if (this.busy) return false;
    await this.classroom;
    if (this.backend.database) return true;
    this.say(WordTerritoryRoomController.SERVER_DOWN);
    return false;
  }

  private async create(): Promise<void> {
    if (!(await this.ready())) return;
    this.busy = true;
    try {
      const code = await this.directory.create(this.myId, this.record(), { lang: "ko", level: "normal" }, (taken) => this.flow().codeTaken(taken));
      if (code) this.enter(code, true, "");
      else this.say("방을 만들지 못했어요. 다시 눌러 주세요");
    } catch (error) {
      this.say("방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)");
    }
    this.busy = false;
  }

  private async createParty(): Promise<void> {
    if (!(await this.ready())) return;
    this.busy = true;
    try {
      this.say(await this.flow().create());
    } catch (error) {
      this.say("랜덤 매칭 방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)");
    }
    this.busy = false;
  }

  private async join(): Promise<void> {
    const code = this.joinInput.value.replace(/\D/g, "");
    if (code.length !== 5) {
      this.say("방 코드 5자리를 입력해 주세요");
      return;
    }
    if (!(await this.ready())) return;
    this.busy = true;
    try {
      const outcome = await this.directory.join(code, this.myId, this.record(), false);
      if (outcome.ok) this.enter(code, false, outcome.message);
      else this.say(outcome.message);
    } catch (error) {
      this.say("방을 불러오지 못했어요");
    }
    this.busy = false;
  }

  private async enterTicketRoom(code: string, hosting: boolean): Promise<boolean> {
    if (!hosting) {
      const outcome = await this.directory.join(code, this.myId, this.record(), false, true).catch(() => null);
      if (!outcome || !outcome.ok) return false;
    }
    this.enter(code, hosting, "");
    return true;
  }

  private enter(code: string, hosting: boolean, note: string): void {
    this.closeRoom();
    const session = new RkSession<TerritoryPlayerRecord>(this.backend, WordTerritoryRoomRules.RULES, code, this.myId, hosting, WordTerritoryRoomRules.VALUES);
    this.session = session;
    this.note = note;
    this.doneMatch = 0;
    this.joinInput.value = code;
    this.say("");
    session.onChange = (kind) => this.changed(kind);
    session.onClosed = (message) => this.leave(message);
    session.onHostTakeover = () => this.changed("host");
    session.connect();
    this.presence = new WordTerritoryRoomPresence(session.ref.child("players"), () => this.changed("players"));
    this.screens.showRoom();
    this.draw();
  }

  private changed(kind: string): void {
    const session = this.session;
    if (!session) return;
    if (this.randomFlow && (kind === "players" || kind === "host" || kind === "status")) {
      this.randomFlow.roomChanged(this.plan.humanSeats(this.players(session)).filter((id) => !!id).length, session.isHost(), session.status === "lobby");
    }
    const match = session.value<TerritoryRoomMatch>("match");
    const fresh = !!match && match.id !== this.doneMatch && (!this.net || this.net.live.id !== match.id);
    if (session.status === "play" && match && fresh) {
      this.startOnline(session, match);
      return;
    }
    if (!this.net) this.draw();
  }

  private players(session: RkSession<TerritoryPlayerRecord>): Map<string, TerritoryPlayerRecord> {
    return this.presence ? this.presence.present(session.players) : new Map(session.players);
  }

  private draw(): void {
    const session = this.session;
    if (!session || this.net) return;
    const humans = this.plan.humanSeats(this.players(session));
    const seats = humans.map((id, i): TerritoryRoomSeatView => {
      const record = id ? session.players.get(id) : undefined;
      if (!id || !record) return { name: WordTerritoryRoomRules.botSeat(i).name, seat: i, me: false, bot: true };
      return { name: record.nick || "플레이어", seat: i, me: id === this.myId, bot: false };
    });
    this.card.show({
      code: session.code,
      seats,
      watchers: this.plan.spectators(this.players(session)).length,
      host: session.isHost(),
      spectator: session.isSpectator(),
      lang: WordTerritoryRoomRules.lang(session.value("lang")),
      level: WordTerritoryRoomRules.level(session.value("level")),
      note: this.note,
      matched: this.matched()
    });
  }

  private setValue(name: "lang" | "level", value: string): void {
    const session = this.session;
    if (session && session.isHost() && !this.matched()) session.writeValue(name, value);
  }

  private launch(): void {
    const session = this.session;
    if (!session || !session.isHost()) return;
    const seats: Record<string, TerritoryNetSeat> = {};
    this.plan.humanSeats(this.players(session)).forEach((id, i) => {
      const record = id ? session.players.get(id) : undefined;
      seats[WordTerritoryRoomRules.seatKey(i)] = id && record ? WordTerritoryRoomController.humanSeat(id, record) : WordTerritoryRoomRules.botSeat(i);
    });
    const now = this.backend.now(), seed = (Math.random() * 0x7fffffff) >>> 0;
    const random = this.matched();
    const match: TerritoryRoomMatch = {
      id: now, seed, seats,
      lang: random ? "ko" : WordTerritoryRoomRules.lang(session.value("lang")),
      level: random ? "normal" : WordTerritoryRoomRules.level(session.value("level")),
      start: now + WordTerritoryRoomRules.VERSUS_MS + WordTerritoryRoomRules.COUNTDOWN_MS
    };
    void session.ref.update({ match, status: "play", log: null, req: null });
  }

  private static humanSeat(id: string, record: TerritoryPlayerRecord): TerritoryNetSeat {
    const seat = { id, name: record.nick || "플레이어", bot: false };
    return record.rec ? Object.assign(seat, { rec: record.rec }) : seat;
  }

  private startOnline(session: RkSession<TerritoryPlayerRecord>, live: TerritoryRoomMatch): void {
    const seats = WordTerritoryRoomRules.seatList(live);
    if (seats.length !== WordTerritoryRoomRules.RULES.seatCount) return;
    if (this.net) this.net.close();
    this.card.hide();
    this.result.hide();
    this.view.banner.hide();
    const net = new WordTerritoryNetMatch(session, this.backend, live, {
      events: (list, quiet) => this.view.events(list, quiet),
      ended: (quiet) => this.ended(net, quiet)
    });
    this.net = net;
    this.note = "";
    if (net.mySeat >= 0) {
      this.recorder.begin(this.matchKey(session, live), net, this.matched());
      if (this.randomFlow) this.randomFlow.armMatch();
    }
    this.screens.showPlay();
    this.view.showLive({
      match: net.match, mySeat: net.mySeat, names: net.names, bots: net.bots,
      clock: () => net.clock(), submit: (text) => net.submit(text), leftSeats: () => this.leftSeats(), roomCode: () => session.code
    });
    net.open();
  }

  private showCurtain(net: WordTerritoryNetMatch): void {
    const seats = net.seats.map((seat, index): TerritoryVersusSeat => ({ name: seat.name, seat: index, me: index === net.mySeat, bot: seat.bot, level: net.live.level, rec: seat.rec || null }));
    this.curtain.show(net.live.id, (this.matched() ? "랜덤 매칭" : "낱말 영토전") + " · " + (net.live.lang === "en" ? "영어" : "한글"), seats);
  }

  private leftSeats(): ReadonlySet<number> {
    const net = this.net, presence = this.presence, left = new Set<number>();
    if (!net || !presence) return left;
    net.seats.forEach((seat, index) => { if (!seat.bot && !presence.has(seat.id)) left.add(index); });
    return left;
  }

  private matchKey(session: RkSession<TerritoryPlayerRecord>, live: TerritoryRoomMatch): string {
    const ticket = this.randomFlow ? this.randomFlow.ticket() : null;
    return ticket ? ticket.matchId : session.code + "_" + live.id + "_" + live.seed;
  }

  private ended(net: WordTerritoryNetMatch, quiet: boolean): void {
    const report = this.recorder.finish();
    const standings = net.match.standings();
    const mine = standings.find((row) => row.seat === net.mySeat);
    if (mine && report) {
      const me = report.players[report.myIndex] as TerritoryAccountLine;
      if (net.humanCount() >= TerritoryAccountKeys.RANKED_HUMANS && this.matched()) this.randomRecord.add(mine.rank, me.kpm, mine.rank === 1);
      const flow = this.randomFlow;
      if (flow && flow.hasTicket()) {
        flow.matchEnded({ result: mine.rank === 1 ? "win" : "lose", rank: mine.rank, of: WordTerritoryRoomRules.RULES.seatCount });
        flow.updateMe();
      }
    }
    const title = mine ? (mine.rank === 1 ? "1위! 🏆" : mine.rank + "위") : "경기 끝";
    const sub = mine ? mine.score + "칸" : (net.names[(standings[0] as { seat: number }).seat] || "") + " 1위";
    const show = () => this.showResult(net);
    if (quiet) show();
    else this.view.banner.show(title, sub, show);
  }

  private showResult(net: WordTerritoryNetMatch): void {
    if (this.net !== net) return;
    const clock = Math.min(Math.max(0, net.clock()), WordTerritoryRules.MATCH_MS);
    const report = TerritoryReportBuilder.build("", net.match, net.names, net.bots, net.mySeat, clock, false, false, this.leftSeats());
    const mine = net.mySeat >= 0 ? report.players[net.mySeat] : undefined;
    const title = mine ? (mine.rank === 1 ? "1위! 🏆" : mine.rank + "위") + " · " + mine.cells + "칸" : "경기 결과";
    const matched = this.matched();
    const message = net.mySeat < 0 ? "관전한 경기라 기록하지 않았어요." : window.PORTAL_USER ? (net.humanCount() >= TerritoryAccountKeys.RANKED_HUMANS ? "계정 통계에 저장했어요." : "AI 와만 한 판이라 최근 20매치에만 남아요.") : "로그인하지 않아 기록은 남지 않아요.";
    this.result.show(title, TerritoryResultTable.html(report.players, net.mySeat), message, matched ? "팀 대기실로" : "방으로", matched ? "팀 대기실로" : "방 나가기");
  }

  private again(): void {
    if (this.matched()) {
      this.leave("");
      return;
    }
    if (this.net) this.doneMatch = this.net.live.id;
    if (this.net) this.net.close();
    this.net = null;
    this.result.hide();
    this.view.banner.hide();
    this.screens.showRoom();
    this.draw();
  }
}

class WordTerritoryArena {
  static readonly HIDDEN_DRIVE_MS = 250;
  private readonly startScreen = TypingDom.byId("terrStart");
  private readonly partyScreen = TypingDom.byId("terrParty");
  private readonly roomScreen = TypingDom.byId("terrRoom");
  private readonly view = new WordTerritoryPlayView();
  private readonly demo = new WordTerritoryDemo();
  private controller: WordTerritoryRoomController | null = null;
  private running = false;
  private resumed = false;
  private hiddenDriver = 0;
  private lastLoopAt = 0;
  private readonly demoSource: WordTerritoryViewSource;

  constructor(private readonly account: TerritoryAccount, private readonly hooks: { back(): void }) {
    const demo = this.demo;
    this.demoSource = {
      get match() { return demo.match; },
      mySeat: -1, names: demo.names, bots: demo.bots4,
      clock: () => demo.clock(), submit: () => undefined, leftSeats: () => new Set<number>(), roomCode: () => ""
    };
    this.demo.onEvents = (list) => { if (!this.view.playing) this.view.events(list, false); };
    document.querySelectorAll<HTMLElement>("[data-terr-back]").forEach((button) => button.addEventListener("click", () => { this.close(); this.hooks.back(); }));
  }

  open(): void {
    const controller = this.ensureController();
    this.showStart("");
    void this.account.loadStats().then((node) => { controller.adoptStats(node); this.showRecords(node); }).catch(() => this.showRecords(null));
    if (!this.resumed) {
      this.resumed = true;
      controller.resume();
    }
    if (!this.running) {
      this.running = true;
      requestAnimationFrame(() => this.loop());
    }
    if (!this.hiddenDriver) this.hiddenDriver = window.setInterval(() => this.driveHidden(), WordTerritoryArena.HIDDEN_DRIVE_MS);
  }

  private driveHidden(): void {
    const controller = this.controller;
    const stalled = performance.now() - this.lastLoopAt > WordTerritoryArena.HIDDEN_DRIVE_MS * 2;
    if (this.running && stalled && controller && controller.net) controller.update();
  }

  static hasSavedRoom(): boolean {
    return !!RkReloadResume.store(WordTerritoryRoomRules.RULES).read();
  }

  close(): void {
    if (this.controller) this.controller.leaveQuietly();
    this.running = false;
    this.view.hide();
    [this.startScreen, this.partyScreen, this.roomScreen].forEach((screen) => { screen.hidden = true; });
  }

  private ensureController(): WordTerritoryRoomController {
    if (!this.controller) {
      this.controller = new WordTerritoryRoomController(this.account, this.view, {
        showStart: (message) => this.showStart(message),
        showParty: () => this.showOnly(this.partyScreen),
        showRoom: () => this.showOnly(this.roomScreen),
        showPlay: () => this.showOnly(null)
      });
    }
    return this.controller;
  }

  private showStart(message: string): void {
    this.showOnly(this.startScreen);
    if (message) TypingDom.byId("terrNote").textContent = message;
  }

  private showOnly(screen: HTMLElement | null): void {
    [this.startScreen, this.partyScreen, this.roomScreen].forEach((each) => { each.hidden = each !== screen; });
    if (screen) this.view.showDemo(this.demoSource);
  }

  private showRecords(node: TerritoryAccountStatsNode | null): void {
    const s = node || TerritoryAccountMath.empty();
    TypingDom.byId("terrRecGames").textContent = s.g ? s.g + "판" : "-";
    TypingDom.byId("terrRecWins").textContent = s.g ? s.w + "번" : "-";
    TypingDom.byId("terrRecRank").textContent = s.g ? (s.rk / s.g).toFixed(2) + "위" : "-";
    TypingDom.byId("terrRecKpm").textContent = s.g ? Math.round(s.kp / s.g) + "타" : "-";
    TypingDom.byId("terrRecNote").hidden = !!window.PORTAL_USER;
  }

  private loop(): void {
    if (!this.running) return;
    this.lastLoopAt = performance.now();
    const controller = this.controller;
    if (controller && controller.net) {
      controller.update();
    } else {
      this.demo.step();
    }
    this.view.frame();
    requestAnimationFrame(() => this.loop());
  }
}
