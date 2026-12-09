type ChessNetEntry =
  | { readonly k: "a"; readonly m: number; readonly p: string; readonly r: ChessRequest; readonly q: string; readonly x?: string }
  | { readonly k: "bots"; readonly m: number; readonly at: number }
  | { readonly k: "fight"; readonly m: number; readonly at: number }
  | { readonly k: "settle"; readonly m: number; readonly at: number }
  | { readonly k: "quit"; readonly m: number; readonly p: string }
  | { readonly k: "prep"; readonly m: number; readonly at: number; readonly until: number };

interface ChessNetSeat { readonly id: string; readonly name: string; readonly bot: boolean; readonly look?: CharacterLook; readonly rec?: ChessSeatRecordData }

interface ChessPlayerRecord extends RkPlayerRecord { rec?: ChessSeatRecordData }

interface ChessRoomExits extends ChessMatchExits {
  question(): string;
  matched(): boolean;
}

interface ChessRoomMatch {
  readonly id: number;
  readonly seed: number;
  readonly level: ChessBotLevel;
  readonly seats: Readonly<Record<string, ChessNetSeat>>;
}

interface ChessNetRequestRecord { readonly p?: string; readonly r?: ChessRequest; readonly m?: number }

interface ChessRoomSeatView { readonly name: string; readonly face: string; readonly me: boolean; readonly bot: boolean }

interface ChessRoomView {
  readonly code: string;
  readonly seats: readonly ChessRoomSeatView[];
  readonly watchers: number;
  readonly host: boolean;
  readonly spectator: boolean;
  readonly level: ChessBotLevel;
  readonly note: string;
  readonly matched: boolean;
}

interface ChessRoomActions {
  start(): void;
  leave(): void;
  level(level: ChessBotLevel): void;
}

class ChessRoomRules {
  static readonly RULES: RkRoomRules = { root: "arenachess/rooms", seatCount: 4, spectatorSlot: 9, seatOrder: [0, 1, 2, 3], spectatorLimit: 4 };
  static readonly VALUES: readonly string[] = ["match", "level"];
  static readonly SEAT_KEY = "s";
  static readonly BOT_ID = "ai";
  static readonly BOT_NAME = "AI ";

  static seatKey(index: number): string {
    return ChessRoomRules.SEAT_KEY + index;
  }

  static seatList(match: ChessRoomMatch): ChessNetSeat[] {
    const list: ChessNetSeat[] = [];
    for (let i = 0; i < ChessRoomRules.RULES.seatCount; i++) {
      const seat = match.seats ? match.seats[ChessRoomRules.seatKey(i)] : undefined;
      if (seat) list.push(seat);
    }
    return list;
  }

  static botSeat(index: number): ChessNetSeat {
    return { id: ChessRoomRules.BOT_ID + (index + 1), name: ChessRoomRules.BOT_NAME + (index + 1), bot: true };
  }

  static level(raw: unknown): ChessBotLevel {
    return raw === "easy" ? "easy" : "normal";
  }
}

class ChessNetLogKey {
  static readonly PREFIX = "e";
  static readonly WIDTH = 6;

  static of(index: number): string {
    return ChessNetLogKey.PREFIX + String(index).padStart(ChessNetLogKey.WIDTH, "0");
  }

  static index(key: string): number {
    return /^e\d+$/.test(key) ? Number(key.slice(1)) : -1;
  }
}

class ChessNetBook {
  private readonly pending = new Map<number, ChessNetEntry>();
  private next = 0;
  private listener: ((snapshot: FirebaseSnapshot) => void) | null = null;
  private closed = false;

  constructor(private readonly ref: FirebaseRef, private readonly take: (entry: ChessNetEntry, quiet: boolean, applied: boolean) => void, private readonly caughtUp: () => void) {}

  async open(): Promise<void> {
    const snapshot = await this.ref.once("value");
    if (this.closed) return;
    const all = snapshot.val<Record<string, ChessNetEntry>>() || {};
    Object.keys(all).forEach((key) => this.hold(key, all[key]));
    this.drain(true);
    this.caughtUp();
    this.listener = this.ref.on("child_added", (child) => {
      this.hold(child.key, child.val<ChessNetEntry>());
      this.drain(false);
    });
  }

  write(entry: ChessNetEntry): void {
    const index = this.next++;
    void this.ref.child(ChessNetLogKey.of(index)).set(entry);
    this.take(entry, false, true);
  }

  close(): void {
    this.closed = true;
    if (this.listener) this.ref.off("child_added", this.listener);
    this.listener = null;
  }

  private hold(key: string, entry: ChessNetEntry | null): void {
    const index = ChessNetLogKey.index(key);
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

class ChessNetTimeline {
  kind: "prep" | "fight" | "settle" = "prep";
  at = 0;
  until = 0;
  botsDone = false;
  fightEnd = 0;
  report: ChessRoundReport | null = null;

  prep(at: number, until: number): void {
    this.kind = "prep";
    this.at = at;
    this.until = until;
    this.botsDone = false;
  }

  fight(at: number, report: ChessRoundReport): void {
    const longest = report.fights.reduce((m, f) => Math.max(m, f.time), 0);
    this.kind = "fight";
    this.at = at;
    this.report = report;
    this.fightEnd = at + (ChessBalance.TRANSITION_SECONDS + longest + ChessCombatState.AFTER) * 1000;
  }

  settle(at: number, report: ChessRoundReport): void {
    this.kind = "settle";
    this.at = at;
    this.report = report;
  }
}

class ChessNetPrepState extends ChessMatchState {
  constructor(match: ChessSoloMatch, private readonly director: ChessNetDirector) {
    super(match);
  }

  enter(): void {
    this.match.showPrep();
  }

  update(): void {}

  get showsBoard(): boolean { return true; }

  clock(): ChessClockInfo {
    const until = this.director.timeline.until, total = ChessRoundPlan.prepSeconds(this.match.game.round);
    if (!until) return { label: "준비", fraction: 1, skippable: false };
    const left = Math.max(0, (until - this.director.now()) / 1000);
    return { label: "준비 " + Math.ceil(left) + "초", fraction: Math.min(1, left / total), skippable: false };
  }
}

class ChessNetCombatState extends ChessCombatState {
  constructor(match: ChessSoloMatch, report: ChessRoundReport, private readonly director: ChessNetDirector) {
    super(match, report);
  }

  update(): void {}

  protected fightSeconds(): number {
    return Math.max(0, (this.director.now() - this.director.timeline.at) / 1000);
  }
}

class ChessNetResultState extends ChessResultState {
  private overShown = false;

  update(dt: number): void {
    this.left -= dt;
    if (this.left > 0 || this.overShown) return;
    this.overShown = true;
    if (this.match.game.over || this.report.eliminated.includes(this.match.myId)) this.match.goTo(new ChessOverState(this.match));
  }
}

class ChessNetDirector extends ChessMatchDirector {
  static readonly BOT_DELAY_MS = ChessPrepState.BOT_DELAY * 1000;
  static readonly RESULT_MS = ChessResultState.SECONDS * 1000;
  static readonly PARTY_LABEL = "팀 대기실로";
  readonly game: ChessGame;
  readonly bots: readonly ChessBot[];
  readonly myId: string;
  readonly spectating: boolean;
  readonly keepsRecord: boolean;
  readonly timeline = new ChessNetTimeline();
  private readonly book: ChessNetBook;
  private readonly seen = new Set<string>();
  private readonly humans: ReadonlySet<string>;
  private match: ChessSoloMatch | null = null;
  private serial = 0;
  private ready = false;
  private finished = false;
  private requests: ChessNetRequestDesk | null = null;
  private readonly quitRef: FirebaseRef;
  private readonly quitters = new Set<string>();
  private readonly onQuits = (snapshot: FirebaseSnapshot) => this.readQuits(snapshot);

  constructor(private readonly room: ChessRoomExits, private readonly session: RkSession<ChessPlayerRecord>, private readonly backend: RkBackend, readonly live: ChessRoomMatch) {
    super(room);
    const seats = ChessRoomRules.seatList(live);
    const plain: ChessSeat[] = seats.map((s) => ({ id: s.id, name: s.name, bot: !!s.bot }));
    this.humans = new Set(plain.filter((s) => !s.bot).map((s) => s.id));
    const mine = this.humans.has(session.myId);
    this.spectating = !mine;
    this.keepsRecord = mine;
    this.myId = mine ? session.myId : (plain.find((s) => !s.bot) || plain[0]).id;
    this.game = new ChessGame(live.seed, plain);
    this.bots = ChessBotRoster.build(live.seed, plain, live.level);
    this.book = new ChessNetBook(session.ref.child("log"), (entry, quiet, applied) => this.take(entry, quiet, applied), () => this.catchUp());
    this.quitRef = session.ref.child("quits");
  }

  firstState(match: ChessSoloMatch): ChessMatchState {
    this.match = match;
    return new ChessNetPrepState(match, this);
  }

  open(): void {
    void this.book.open().catch(() => this.match && this.match.say("net"));
    this.quitRef.on("value", this.onQuits);
  }

  forfeit(): void {
    if (this.spectating || this.game.over || !this.game.player(this.myId).alive) return;
    void this.quitRef.child(this.myId).set(this.live.id);
  }

  private readQuits(snapshot: FirebaseSnapshot): void {
    const all = (snapshot.val() || {}) as Record<string, number>;
    for (const id of Object.keys(all)) if (all[id] === this.live.id && this.humans.has(id)) this.quitters.add(id);
  }

  now(): number {
    return this.backend.now();
  }

  submit(req: ChessRequest): ChessReply | null {
    const q = this.session.myId + "_" + Date.now().toString(36) + "_" + this.serial++;
    if (this.hosting) return this.request(this.session.myId, req, q);
    void this.session.ref.child("req/" + q).set({ p: this.session.myId, r: req, m: this.live.id });
    return null;
  }

  request(player: string, req: ChessRequest, q: string): ChessReply {
    if (this.seen.has(q) || !this.humans.has(player)) return { ok: false };
    let reply: ChessReply | undefined;
    req = this.timely(req);
    try {
      reply = this.game.apply(player, req);
    } catch (error) {
      reply = undefined;
    }
    const ok = !!reply && reply.ok, reason = (reply && reply.reason) || "bad";
    const entry: ChessNetEntry = ok ? { k: "a", m: this.live.id, p: player, r: req, q } : { k: "a", m: this.live.id, p: player, r: req, q, x: reason };
    this.book.write(entry);
    return reply || { ok: false };
  }

  private timely(req: ChessRequest): ChessRequest {
    const t = this.timeline;
    if (req.t !== "equip" || req.at === undefined || t.kind !== "fight") return req;
    const elapsed = (this.now() - t.at) / 1000 - ChessBalance.TRANSITION_SECONDS;
    return { t: "equip", gear: req.gear, key: req.key, at: ChessMidFight.moment(Math.max(req.at, elapsed + ChessBalance.GEAR_MIN_LEAD)) };
  }

  write(entry: ChessNetEntry): void {
    this.book.write(entry);
  }

  rankButtons(game: ChessGame): ChessRankButtons {
    if (this.room.matched()) return { again: game.over ? ChessNetDirector.PARTY_LABEL : "관전", leave: ChessNetDirector.PARTY_LABEL, fast: false };
    return { again: game.over ? "방으로" : "관전", leave: "방 나가기", fast: false };
  }

  get exitQuestion(): string { return this.room.question(); }

  get humanCount(): number { return this.humans.size; }

  seatRecord(id: string): ChessSeatRecordData | null {
    const seat = ChessRoomRules.seatList(this.live).find((s) => s.id === id);
    return (seat && seat.rec) || null;
  }

  get hosting(): boolean { return this.session.isHost(); }

  update(): void {
    if (!this.ready) return;
    if (this.hosting && !this.requests) this.requests = new ChessNetRequestDesk(this, this.session.ref.child("req"), this.live.id);
    if (!this.hosting && this.requests) {
      this.requests.close();
      this.requests = null;
    }
    if (this.requests) this.drive();
  }

  end(): void {
    this.book.close();
    this.quitRef.off("value", this.onQuits);
    if (this.requests) this.requests.close();
    this.requests = null;
  }

  private drive(): void {
    const t = this.timeline, now = this.now(), m = this.live.id;
    if (this.game.over) {
      this.finishRoom();
      return;
    }
    if (t.kind !== "fight") {
      for (const id of this.quitters) if (this.game.player(id).alive) this.write({ k: "quit", m, p: id });
      if (this.game.over) return;
    }
    if (t.kind === "prep") {
      if (!t.botsDone && (now >= t.at + ChessNetDirector.BOT_DELAY_MS || now >= t.until)) this.write({ k: "bots", m, at: now });
      if (now >= t.until) this.write({ k: "fight", m, at: now });
    } else if (t.kind === "fight") {
      if (now >= t.fightEnd) this.write({ k: "settle", m, at: now });
    } else if (now >= t.at + ChessNetDirector.RESULT_MS) {
      this.write({ k: "prep", m, at: now, until: now + ChessRoundPlan.prepSeconds(this.game.round) * 1000 });
    }
  }

  private finishRoom(): void {
    if (this.finished) return;
    this.finished = true;
    void this.session.ref.update({ status: "lobby" });
  }

  private take(entry: ChessNetEntry, quiet: boolean, applied: boolean): void {
    if (entry.m !== this.live.id) return;
    const t = this.timeline;
    if (entry.k === "a") {
      this.seen.add(entry.q);
      if (!applied && !entry.x) this.applyRemote(entry.p, entry.r);
      const live = this.game.fightReport;
      if (t.kind === "fight" && live && live !== t.report) t.fight(t.at, live);
      if (!quiet && entry.x && entry.p === this.session.myId && this.match) this.match.say(entry.x);
    } else if (entry.k === "bots") {
      t.botsDone = true;
      for (const bot of this.bots) bot.act(this.game);
    } else if (entry.k === "fight") {
      t.fight(entry.at, this.game.resolve());
    } else if (entry.k === "settle") {
      if (t.report) t.settle(entry.at, this.game.settle(t.report));
    } else if (entry.k === "quit") {
      this.game.forfeit(entry.p);
    } else {
      t.prep(entry.at, entry.until);
    }
    if (!this.match) return;
    this.match.refresh();
    if (quiet || entry.k === "a" || entry.k === "bots") return;
    if (entry.k !== "quit" || this.game.over) this.show();
  }

  private applyRemote(player: string, req: ChessRequest): void {
    try {
      this.game.apply(player, req);
    } catch (error) {
      return;
    }
  }

  private catchUp(): void {
    this.ready = true;
    this.show();
  }

  private show(): void {
    const match = this.match, t = this.timeline;
    if (!match) return;
    if (this.game.over && t.kind !== "fight") match.goTo(new ChessOverState(match));
    else if (t.kind === "fight" && t.report) match.goTo(new ChessNetCombatState(match, t.report, this));
    else if (t.kind === "settle" && t.report) match.goTo(this.game.over ? new ChessOverState(match) : new ChessNetResultState(match, t.report));
    else match.goTo(new ChessNetPrepState(match, this));
  }
}

class ChessNetRequestDesk {
  private readonly listener: (snapshot: FirebaseSnapshot) => void;

  constructor(private readonly director: ChessNetDirector, private readonly ref: FirebaseRef, private readonly matchId: number) {
    this.listener = ref.on("child_added", (snapshot) => this.take(snapshot));
  }

  close(): void {
    this.ref.off("child_added", this.listener);
  }

  private take(snapshot: FirebaseSnapshot): void {
    const raw = snapshot.val<ChessNetRequestRecord>();
    void this.ref.child(snapshot.key).remove();
    if (!raw || raw.m !== this.matchId || typeof raw.p !== "string" || !raw.r || typeof raw.r !== "object") return;
    this.director.request(raw.p, raw.r, snapshot.key);
  }
}

class ChessRoomCard {
  private readonly root = ChessDom.byId("roomScreen");
  private readonly code = ChessDom.byId("roomCode");
  private readonly seats = ChessDom.byId("roomSeats");
  private readonly opts = ChessDom.byId("roomOpts");
  private readonly note = ChessDom.byId("roomNote");
  private readonly start = ChessDom.byId<HTMLButtonElement>("btnRoomStart");

  constructor(actions: ChessRoomActions) {
    this.start.addEventListener("click", () => actions.start());
    ChessDom.byId("btnRoomLeave").addEventListener("click", () => actions.leave());
    this.opts.addEventListener("click", (e) => {
      const button = (e.target as HTMLElement).closest<HTMLElement>("[data-level]");
      if (button) actions.level(ChessRoomRules.level(button.dataset.level));
    });
  }

  get open(): boolean { return !this.root.hidden; }

  show(view: ChessRoomView): void {
    this.code.textContent = "방 코드 " + view.code;
    this.code.appendChild(ChessDom.make("small", "", view.watchers ? "관전 " + view.watchers + "명" : "빈자리는 AI가 채워요"));
    this.seats.textContent = "";
    for (const seat of view.seats) this.seats.appendChild(ChessRoomCard.seat(seat));
    this.opts.querySelectorAll<HTMLButtonElement>("[data-level]").forEach((button) => {
      button.classList.toggle("on", button.dataset.level === view.level);
      button.disabled = !view.host || view.matched;
    });
    this.start.hidden = !view.host || view.matched;
    this.note.textContent = view.note || ChessRoomCard.hint(view);
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  private static hint(view: ChessRoomView): string {
    if (view.matched) return "매칭됐어요! 모두 들어오면 시작해요";
    if (view.spectator) return "관전으로 들어왔어요. 자리가 나면 다음 판에 함께해요";
    return view.host ? "" : "방장이 시작하면 바로 시작해요";
  }

  private static seat(seat: ChessRoomSeatView): HTMLElement {
    const box = ChessDom.make("div", "room-seat" + (seat.me ? " me" : ""));
    if (seat.face) box.appendChild(ChessDom.img(seat.face, ""));
    else box.appendChild(ChessDom.make("div", "seat-face-empty", "🤖"));
    box.appendChild(ChessDom.make("b", "", seat.name));
    box.appendChild(ChessDom.make("span", "", seat.bot ? "AI" : seat.me ? "나" : "플레이어"));
    return box;
  }
}

class ChessRoomPresence {
  private ids: Set<string> | null = null;
  private readonly listener = (snapshot: FirebaseSnapshot) => this.read(snapshot);

  constructor(private readonly ref: FirebaseRef, private readonly changed: () => void) {
    ref.on("value", this.listener);
  }

  present(players: ReadonlyMap<string, ChessPlayerRecord>): Map<string, ChessPlayerRecord> {
    const ids = this.ids, kept = new Map<string, ChessPlayerRecord>();
    players.forEach((record, id) => { if (!ids || ids.has(id)) kept.set(id, record); });
    return kept;
  }

  close(): void {
    this.ref.off("value", this.listener);
  }

  private read(snapshot: FirebaseSnapshot): void {
    this.ids = new Set(Object.keys(snapshot.val<Record<string, unknown>>() || {}));
    this.changed();
  }
}

class ChessRoomController {
  static readonly RANKED_HUMANS = 2;
  static readonly LEAVE_QUESTION = "방에서 나갈까요?";
  private readonly backend = new RkBackend();
  private readonly directory = new RkDirectory<ChessPlayerRecord>(this.backend, ChessRoomRules.RULES);
  private readonly plan = new RkSeatPlan(ChessRoomRules.RULES);
  private readonly myId = RkReloadResume.identity(ChessRoomRules.RULES);
  private readonly card: ChessRoomCard;
  private readonly hudCode = ChessDom.byId("hudRoomCode");
  private readonly startNote = ChessDom.byId("startNote");
  private readonly joinInput = ChessDom.byId<HTMLInputElement>("joinCode");
  private session: RkSession<ChessPlayerRecord> | null = null;
  private director: ChessNetDirector | null = null;
  private presence: ChessRoomPresence | null = null;
  private doneMatch = 0;
  private note = "";
  private busy = false;
  private readonly classroom: Promise<void>;
  private readonly partyScreen = ChessDom.byId("partyScreen");
  private readonly randomRecord = new ChessRandomRecord();
  private randomFlow: MkRandomFlow | null = null;
  private readonly account = new ChessAccount();
  private readonly recorder = new ChessMatchRecorder(this.account);

  constructor(private readonly app: ChessSoloApp) {
    this.card = new ChessRoomCard({ start: () => this.launch(), leave: () => this.leave(""), level: (level) => this.setLevel(level) });
    ChessDom.byId("btnCreate").addEventListener("click", () => { void this.create(); });
    ChessDom.byId("btnRandom").addEventListener("click", () => { void this.createParty(); });
    ChessDom.byId("btnJoin").addEventListener("click", () => { void this.join(); });
    this.joinInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") void this.join();
    });
    window.addEventListener("pagehide", () => {
      this.recorder.keep();
      if (this.session) this.session.removeMineOnUnload();
    });
    this.account.bind();
    void this.account.loadStats().then((node) => { if (node) this.randomRecord.adopt(node.rm); }).catch(() => undefined);
    new ChessGlobalBoardDialog(() => this.backend.database).bind(ChessDom.byId("btnGlobalUnits"));
    this.classroom = new ChessClassroomRoute({
      inRoom: () => !!this.session,
      inParty: () => !!this.randomFlow && this.randomFlow.inParty(),
      playing: () => !!this.director,
      code: () => this.session ? this.session.code : "",
      connectionLost: () => { if (this.session) this.leave("연결이 끊겼어요"); }
    }).open(this.backend);
  }

  resume(): void {
    void this.classroom.then(() => {
      if (this.backend.database && !this.session) RkReloadResume.resumeInto(this.backend, ChessRoomRules.RULES, (code) => this.enter(code, false, ""));
    });
  }

  quit(): void {
    this.recorder.leave();
    if (this.director) this.director.forfeit();
    const session = this.session;
    this.session = null;
    this.director = null;
    if (this.presence) this.presence.close();
    this.presence = null;
    this.hudCode.textContent = "";
    this.card.hide();
    if (session) session.leave();
  }

  leave(message: string): void {
    this.forfeitRandom();
    this.quit();
    const flow = this.randomFlow;
    if (flow && flow.inParty()) {
      flow.backToParty(message);
      return;
    }
    this.partyScreen.hidden = true;
    this.app.toMenu(true);
    this.say(message);
  }

  private flow(): MkRandomFlow {
    if (!this.randomFlow) this.randomFlow = ChessRandomSetup.create(this.backend, this.directory, this.myId, this.port(), new AccountStatsOpener(() => this.account.openStats(), this.account.pendingGuard(() => this.recorder.current())));
    return this.randomFlow;
  }

  private port(): RkMatchPort<ChessPlayerRecord> {
    return {
      myRecord: () => this.record(),
      enterTicketRoom: (code, hosting) => this.enterTicketRoom(code, hosting),
      leaveRoomQuietly: () => this.quit(),
      startMatch: () => this.launch(),
      showParty: () => this.showParty(),
      showStart: (message) => this.showStart(message),
      presentIds: () => this.session ? RkMatchHooks.humanIds(this.players(this.session)) : [],
      memberExtra: () => ({ place: this.randomRecord.place() })
    };
  }

  private async createParty(): Promise<void> {
    if (this.busy) return;
    await this.classroom;
    if (!this.backend.database) {
      this.say("서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요");
      return;
    }
    this.busy = true;
    try {
      this.say(await this.flow().create());
    } catch (error) {
      this.say("랜덤 매칭 방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)");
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

  private showParty(): void {
    this.app.toMenu(false);
    this.partyScreen.hidden = false;
    this.flow().render();
  }

  private showStart(message: string): void {
    this.partyScreen.hidden = true;
    this.app.toMenu(true);
    this.say(message);
  }

  private matched(): boolean {
    return !!this.randomFlow && this.randomFlow.hasTicket();
  }

  private question(): string {
    return this.randomFlow && this.director && this.randomFlow.forfeitApplies() ? MkForfeit.QUESTION : ChessRoomController.LEAVE_QUESTION;
  }

  private forfeitRandom(): void {
    const flow = this.randomFlow, director = this.director;
    if (!flow || !director || !flow.forfeitApplies()) return;
    if (!director.spectating && !director.game.over && director.game.player(director.myId).alive) {
      this.keepPlace(director.game.players.filter((p) => p.alive).length, director.humanCount, []);
    }
    flow.forfeitIfLate();
  }

  private placed(rank: number, units: readonly ChessUnitId[]): void {
    this.recorder.placed();
    const flow = this.randomFlow, director = this.director;
    if (!flow || !director || !flow.hasTicket()) return;
    this.keepPlace(rank, director.humanCount, units);
    flow.matchEnded({ result: rank === 1 ? "win" : "lose", rank, of: ChessRoomRules.RULES.seatCount });
    flow.updateMe();
  }

  private keepPlace(rank: number, humans: number, units: readonly ChessUnitId[]): void {
    if (humans >= ChessRoomController.RANKED_HUMANS) this.randomRecord.add(rank, units);
  }

  private say(message: string): void {
    this.startNote.textContent = message;
  }

  private record(): ChessPlayerRecord {
    return { nick: PlayerProfile.storedNick() || "플레이어", isBot: false, joinedAt: this.backend.now(), slot: 0, look: new PlayerProfile().look, spectator: false, rec: this.randomRecord.toSeat() };
  }

  private async create(): Promise<void> {
    if (this.busy) return;
    await this.classroom;
    if (!this.backend.database) {
      this.say("서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요");
      return;
    }
    this.busy = true;
    try {
      const code = await this.directory.create(this.myId, this.record(), { level: ChessRoomRules.level(undefined) }, (taken) => this.flow().codeTaken(taken));
      if (code) this.enter(code, true, "");
      else this.say("방을 만들지 못했어요. 다시 눌러 주세요");
    } catch (error) {
      this.say("방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)");
    }
    this.busy = false;
  }

  private async join(): Promise<void> {
    const code = this.joinInput.value.replace(/\D/g, "");
    if (this.busy) return;
    await this.classroom;
    if (!this.backend.database) {
      this.say("서버에 연결하지 못했어요");
      return;
    }
    if (code.length !== 5) {
      this.say("방 코드 5자리를 입력해 주세요");
      return;
    }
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

  private enter(code: string, hosting: boolean, note: string): void {
    this.quit();
    const session = new RkSession<ChessPlayerRecord>(this.backend, ChessRoomRules.RULES, code, this.myId, hosting, ChessRoomRules.VALUES);
    this.session = session;
    this.note = note;
    this.doneMatch = 0;
    this.partyScreen.hidden = true;
    this.joinInput.value = code;
    this.hudCode.textContent = "방 코드 " + code;
    this.say("");
    session.onChange = (kind) => this.changed(kind);
    session.onClosed = (message) => this.leave(message);
    session.onHostTakeover = () => this.changed("host");
    session.connect();
    this.presence = new ChessRoomPresence(session.ref.child("players"), () => this.changed("players"));
    this.app.toMenu(false);
    this.draw();
  }

  private changed(kind: string): void {
    const session = this.session;
    if (!session) return;
    if (this.randomFlow && (kind === "players" || kind === "host" || kind === "status")) {
      this.randomFlow.roomChanged(this.plan.humanSeats(this.players(session)).filter((id) => !!id).length, session.isHost(), session.status === "lobby");
    }
    const match = session.value<ChessRoomMatch>("match");
    const fresh = !!match && match.id !== this.doneMatch && (!this.director || this.director.live.id !== match.id);
    if (session.status === "play" && match && fresh) {
      this.startOnline(session, match);
      return;
    }
    if (!this.director && kind !== "st" && kind !== "in") this.draw();
  }

  private players(session: RkSession<ChessPlayerRecord>): Map<string, ChessPlayerRecord> {
    return this.presence ? this.presence.present(session.players) : new Map(session.players);
  }

  private draw(): void {
    const session = this.session;
    if (!session || this.director) return;
    const humans = this.plan.humanSeats(this.players(session));
    const seats = humans.map((id, i): ChessRoomSeatView => {
      const record = id ? session.players.get(id) : undefined;
      if (!id || !record) return { name: ChessRoomRules.botSeat(i).name, face: "", me: false, bot: true };
      this.app.dressSeat(i, record.look);
      return { name: record.nick || "플레이어", face: this.app.seatFace(i), me: id === this.myId, bot: false };
    });
    this.card.show({
      code: session.code,
      seats,
      watchers: this.plan.spectators(this.players(session)).length,
      host: session.isHost(),
      spectator: session.isSpectator(),
      level: ChessRoomRules.level(session.value("level")),
      note: this.note,
      matched: this.matched()
    });
  }

  private setLevel(level: ChessBotLevel): void {
    const session = this.session;
    if (session && session.isHost()) session.writeValue("level", level);
  }

  private launch(): void {
    const session = this.session;
    if (!session || !session.isHost()) return;
    const seats: Record<string, ChessNetSeat> = {};
    this.plan.humanSeats(this.players(session)).forEach((id, i) => {
      const record = id ? session.players.get(id) : undefined;
      seats[ChessRoomRules.seatKey(i)] = id && record ? ChessRoomController.humanSeat(id, record) : ChessRoomRules.botSeat(i);
    });
    const now = this.backend.now(), seed = (Math.random() * 0x7fffffff) >>> 0;
    const match: ChessRoomMatch = { id: now, seed, level: ChessRoomRules.level(session.value("level")), seats };
    const until = now + (ChessVersusCurtain.SHOW_SECONDS + ChessRoundPlan.prepSeconds(1)) * 1000;
    const first: ChessNetEntry = { k: "prep", m: now, at: now, until };
    void session.ref.update({ match, status: "play", log: { [ChessNetLogKey.of(0)]: first }, req: null, quits: null });
  }

  private static humanSeat(id: string, record: ChessPlayerRecord): ChessNetSeat {
    const seat = { id, name: record.nick || "플레이어", bot: false, look: record.look };
    return record.rec ? Object.assign(seat, { rec: record.rec }) : seat;
  }

  private startOnline(session: RkSession<ChessPlayerRecord>, match: ChessRoomMatch): void {
    const seats = ChessRoomRules.seatList(match);
    if (seats.length !== ChessRoomRules.RULES.seatCount) return;
    this.card.hide();
    seats.forEach((seat, i) => { if (seat.look) this.app.dressSeat(i, seat.look); });
    const director = new ChessNetDirector({
      again: () => this.again(),
      leave: () => this.leave(""),
      placed: (rank, units) => this.placed(rank, units),
      finished: () => this.recorder.finish(),
      question: () => this.question(),
      matched: () => this.matched()
    }, session, this.backend, match);
    this.director = director;
    if (!director.spectating) this.recorder.begin(this.matchKey(session, match), director.game, director.myId, this.matched());
    this.note = "";
    this.app.play(director);
    director.open();
  }

  private matchKey(session: RkSession<ChessPlayerRecord>, match: ChessRoomMatch): string {
    const ticket = this.randomFlow ? this.randomFlow.ticket() : null;
    return ticket ? ticket.matchId : session.code + "_" + match.id + "_" + match.seed;
  }

  private again(): void {
    const director = this.director;
    if (director && !director.game.over) {
      this.app.closeRank();
      return;
    }
    if (this.matched()) {
      this.leave("");
      return;
    }
    this.backToRoom();
  }

  private backToRoom(): void {
    if (this.director) this.doneMatch = this.director.live.id;
    this.director = null;
    this.app.toMenu(false);
    this.draw();
  }
}

class ChessRandomSetup {
  static readonly WAIT_MS = 20000;
  static readonly AI_MS = 60000;

  static create(backend: RkBackend, directory: RkDirectory<ChessPlayerRecord>, myId: string, port: RkMatchPort<ChessPlayerRecord>, stats: MkStatsLink): MkRandomFlow {
    const seats = ChessRoomRules.RULES.seatCount, wait = ChessRandomSetup.WAIT_MS;
    return RkRandomSetup.create<ChessPlayerRecord>({
      backend, directory, myId, port,
      rules: ChessRoomRules.RULES,
      options: {
        gameRoot: "arenachess",
        queue: "arenachess",
        partyLimit: 1,
        matcher: new MkRankBandRoomMatcher(1, seats, 2, { 2: wait, 3: wait }),
        intro: "매칭 시작을 누르면 비슷한 실력의 친구 4명이 모여 개인전을 해요.",
        solo: true,
        showRank: true,
        aiFallbackMs: ChessRandomSetup.AI_MS,
        stats
      },
      assign: (plan) => MkSeatAssign.bySide(plan, 1),
      screen: ChessDom.byId("partyScreen"),
      mount: ChessDom.byId("partyMount")
    });
  }
}
