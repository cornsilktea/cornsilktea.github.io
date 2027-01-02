type PhScreenName = "start" | "lobby" | "party" | "game";
type PhLoadStep = "library" | "characters" | "models" | "mansion";

class PhLobbyView {
  static humans(session: RkSession<PhPlayerRecord>, plan: RkSeatPlan): string[] {
    return plan.humanSeats(session.players).filter((id): id is string => !!id);
  }

  render(session: RkSession<PhPlayerRecord>, plan: RkSeatPlan): void {
    const host = session.isHost(), seats = plan.humanSeats(session.players), count = PhLobbyView.humans(session, plan).length;
    PhDom.text(PhDom.el("lobbyCode"), session.code);
    PhDom.html(PhDom.el("lobbySeats"), seats.map((id) => {
      const record = id ? session.players.get(id) : null;
      return "<div class=\"seat" + (record ? " taken" : "") + (id === session.myId ? " mine" : "") + "\">" + (record ? PhDom.esc(record.nick) + (id === session.hostId ? " 👑" : "") : "<span class=\"empty\">AI</span>") + "</div>";
    }).join(""));
    const watchers = plan.spectators(session.players).map((id) => PhDom.esc((session.players.get(id) as PhPlayerRecord).nick));
    PhDom.html(PhDom.el("lobbySpectators"), watchers.length ? "관전: " + watchers.join(", ") : "");
    PhDom.show(PhDom.el("btnStart"), host);
    PhDom.el<HTMLButtonElement>("btnStart").disabled = count < 1;
    PhDom.text(PhDom.el("btnSeatMode"), session.isSpectator() ? "선수로 참가" : "관전하기");
    PhDom.text(PhDom.el("lobbyHint"), "학생 " + count + "명" + (host ? "" : " · 방장이 시작하면 시작해요."));
  }
}

class PhGame {
  static readonly STALL_MS = 250;
  static readonly WATCHDOG_MS = 100;
  static readonly LEAVE_CONFIRM_MS = 3000;
  private readonly touch = matchMedia("(pointer: coarse)").matches;
  private readonly backend = new RkBackend();
  private readonly directory = new RkDirectory<PhPlayerRecord>(this.backend, PhRoomRules.RULES);
  private readonly seatPlan = new RkSeatPlan(PhRoomRules.RULES);
  private readonly myId = RkReloadResume.identity(PhRoomRules.RULES);
  private readonly account = new PhAccount();
  private readonly turns = new PhTurnMemory(this.account);
  private readonly lobby = new PhLobbyView();
  private readonly curtain = new PhVersusCurtain(PhDom.el("versusCurtain"), {
    phase: () => (!this.session ? "none" : this.session.status === "lobby" ? "lobby" : "playing"),
    ticket: () => this.inRandomMatch(),
    castAt: () => { const cast = this.session ? this.session.value<PhCastRecord>("cast") : null; return cast ? cast.at : 0; },
    lineup: () => this.lineup(),
    now: () => this.backend.now()
  });
  private readonly classroom = new PhClassroomRoute({
    inRoom: () => !!this.session,
    playing: () => !!this.session && this.session.status === "playing",
    code: () => (this.session ? this.session.code : ""),
    connectionLost: () => { if (this.session) this.exitToStart("연결이 끊겼어요."); }
  });
  private stage: PhStage | null = null;
  private profile: PlayerProfile | null = null;
  private editor: ProfileEditor | null = null;
  private backdrop: PhMenuBackdrop | null = null;
  private session: RkSession<PhPlayerRecord> | null = null;
  runner: PhRunner | null = null;
  private practice: PhRole | null = null;
  private flow: MkRandomFlow | null = null;
  private holding = false;
  private matchId = 0;
  private reported = 0;
  private startTimer = 0;
  private lastMs = 0;
  private leaveAskedAt = -1;

  constructor(private readonly libs: ThreeLibs, private readonly gauge: LoadGauge<PhLoadStep>) {
    this.start().catch((error) => this.gauge.fail("불러오지 못했어요: " + LoadGauge.describe(error)));
  }

  private async start(): Promise<void> {
    const assets = new CharacterAssets(this.libs), library = new PhModelLibrary(this.libs), mansion = new PhMansion();
    assets.onProgress = (progress) => this.gauge.count("characters", progress);
    await assets.load();
    await library.load(new LoadCounter((counter) => this.gauge.count("models", counter)));
    await this.gauge.phase("mansion");
    const factory = new CharacterModelFactory(this.libs, assets), clips = new Map(assets.clips);
    library.clips.forEach((clip, name) => clips.set(name, clip));
    const world = new PhWorldView(this.libs, PhDom.el<HTMLCanvasElement>("view"), this.touch, { library, factory, clips }, mansion);
    const input = new PhInput(), hud = new PhHud(mansion, () => this.act());
    this.stage = { world, hud, input, mansion };
    this.backdrop = new PhMenuBackdrop(this.stage);
    input.keyboard.onAct = () => this.act();
    this.profile = new PlayerProfile();
    this.editor = new ProfileEditor(this.libs, factory, assets, this.profile);
    this.editor.onChange(() => this.pushProfile());
    FoldCard.bindAll(document);
    this.bindMenus();
    document.body.classList.toggle("touch", this.touch);
    await this.classroom.open(this.backend);
    this.gauge.finish();
    window.addEventListener("pagehide", () => { if (this.session) this.session.removeMineOnUnload(); });
    this.showScreen("start");
    this.updateStartButtons();
    RkReloadResume.resumeInto(this.backend, PhRoomRules.RULES, (code) => this.enterRoom(code, false));
    this.lastMs = performance.now();
    requestAnimationFrame((ms) => this.frame(ms));
    window.setInterval(() => { const now = performance.now(); if (now - this.lastMs > PhGame.STALL_MS) this.step(now); }, PhGame.WATCHDOG_MS);
  }

  private bindMenus(): void {
    const on = (id: string, fn: () => void): void => PhDom.el(id).addEventListener("click", fn);
    this.account.bind();
    on("btnCreate", () => this.createRoom());
    on("btnRandom", () => this.createParty());
    on("btnJoin", () => this.joinRoom());
    PhDom.el("joinCode").addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") this.joinRoom(); });
    on("btnPlayHider", () => this.startPractice("hider"));
    on("btnPlayHunter", () => this.startPractice("hunter"));
    on("btnStart", () => this.startMatch());
    on("btnSeatMode", () => this.toggleSeatMode());
    on("btnLeave", () => this.leaveRoom(""));
    on("btnAgain", () => this.afterResult());
    on("btnResultLeave", () => this.leaveRoom(""));
    on("btnGameLeave", () => this.askLeave());
    on("btnMute", () => { if (this.stage) PhDom.text(PhDom.el("btnMute"), this.stage.hud.sound.toggle() ? "🔇" : "🔊"); });
  }

  private act(): void { if (this.runner) this.runner.act(); }

  private showScreen(name: PhScreenName): void {
    this.resetLeave();
    PhDom.show(PhDom.el("startScreen"), name === "start");
    PhDom.show(PhDom.el("lobbyScreen"), name === "lobby");
    PhDom.show(PhDom.el("partyScreen"), name === "party");
    ["touchZone", "btnGameLeave", "btnMute"].forEach((id) => PhDom.show(PhDom.el(id), name === "game"));
    const editor = this.editor;
    if (!editor) return;
    if (name === "game") { editor.setActive(false); return; }
    editor.mount(PhDom.el(name === "start" ? "profileHost" : name === "party" ? "partyProfileHost" : "lobbyProfileHost"));
    editor.setActive(true);
  }

  private startMessage(text: string): void { PhDom.text(PhDom.el("startMsg"), text); }

  private updateStartButtons(): void {
    const ok = !!this.backend.database;
    ["btnCreate", "btnRandom", "btnJoin"].forEach((id) => { PhDom.el<HTMLButtonElement>(id).disabled = !ok; });
    if (!ok) this.startMessage("온라인 연결을 할 수 없어요. 연습은 할 수 있어요.");
  }

  private pushProfile(): void {
    const profile = this.profile;
    if (this.session && profile) this.session.pushProfile({ nick: profile.nickOrDefault(), look: profile.look });
    if (this.flow) this.flow.updateMe();
  }

  private myRecord(): PhPlayerRecord {
    const profile = this.profile as PlayerProfile, card = this.turns.card();
    const record: PhPlayerRecord = { nick: profile.nickOrDefault(), isBot: false, joinedAt: this.backend.now(), slot: 0, look: profile.look, spectator: false, gap: this.turns.gap() };
    if (card) record.vs = card;
    return record;
  }

  private randomFlow(): MkRandomFlow {
    if (!this.flow) {
      this.flow = PhRandomSetup.create(this.backend, this.directory, this.myId, new AccountStatsOpener(() => this.account.openStats(), this.account.pendingGuard(() => (this.inRandomMatch() ? this.leaveReport() : null))), {
        myRecord: () => this.myRecord(),
        enterTicketRoom: (code, hosting) => this.enterTicketRoom(code, hosting),
        leaveRoomQuietly: () => this.closeRoom(true),
        startMatch: () => this.startMatch(),
        showParty: () => { this.showScreen("party"); if (this.flow) this.flow.render(); },
        showStart: (message) => { this.showScreen("start"); this.updateStartButtons(); this.startMessage(message); },
        presentIds: () => (this.session ? RkMatchHooks.humanIds(this.session.players) : [])
      });
    }
    return this.flow;
  }

  private inRandomMatch(): boolean { return !!this.flow && !!this.flow.ticket(); }
  private inParty(): boolean { return !!this.flow && this.flow.inParty(); }

  private async createParty(): Promise<void> {
    if (!this.backend.database) return;
    this.startMessage("");
    try {
      await this.turns.load();
      this.startMessage(await this.randomFlow().create());
    } catch (error) { this.startMessage("랜덤 매칭 방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)"); }
  }

  private async enterTicketRoom(code: string, hosting: boolean): Promise<boolean> {
    if (!hosting) {
      const outcome = await this.directory.join(code, this.myId, this.myRecord(), false, true).catch(() => null);
      if (!outcome || !outcome.ok) return false;
    }
    this.enterRoom(code, hosting);
    PhDom.el("lobbyScreen").classList.add("matched");
    return true;
  }

  private async createRoom(): Promise<void> {
    if (!this.backend.database) return;
    this.startMessage("");
    try {
      await this.turns.load();
      const code = await this.directory.create(this.myId, this.myRecord(), {}, (taken) => this.randomFlow().codeTaken(taken));
      if (code) this.enterRoom(code, true);
      else this.startMessage("방을 만들지 못했어요. 다시 눌러 주세요.");
    } catch (error) { this.startMessage("방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)"); }
  }

  private async joinRoom(): Promise<void> {
    if (!this.backend.database) return;
    const code = PhDom.el<HTMLInputElement>("joinCode").value.replace(/\D/g, "");
    if (code.length !== 5) { this.startMessage("방 코드 5자리를 입력해 주세요."); return; }
    this.startMessage("");
    try {
      await this.turns.load();
      const party = await this.randomFlow().tryJoin(code);
      if (party.handled) { this.startMessage(party.message); return; }
      const outcome = await this.directory.join(code, this.myId, this.myRecord(), false);
      if (outcome.ok) { this.enterRoom(code, false); PhDom.text(PhDom.el("lobbyNotice"), outcome.message); }
      else this.startMessage(outcome.message);
    } catch (error) { this.startMessage("방을 불러오지 못했어요."); }
  }

  private enterRoom(code: string, hosting: boolean): void {
    this.stopRunner();
    this.practice = null;
    this.matchId = 0;
    PhDom.text(PhDom.el("hudRoomCode"), "방 코드 " + code);
    PhDom.el<HTMLInputElement>("joinCode").value = code;
    PhDom.text(PhDom.el("lobbyNotice"), "");
    const session = new RkSession<PhPlayerRecord>(this.backend, PhRoomRules.RULES, code, this.myId, hosting, PhRoomRules.VALUES);
    this.session = session;
    session.onChange = (kind) => this.onSessionChange(kind);
    session.onRemoteState = (id, raw) => { if (this.runner) this.runner.receiveState(id, raw); };
    session.onPress = (id, record) => { if (this.runner) this.runner.receivePress(id, record as PhPressRecord | null); };
    session.onClosed = (message) => this.exitToStart(message);
    session.connect();
    this.showScreen("lobby");
    this.lobby.render(session, this.seatPlan);
    this.curtain.sync();
  }

  private onSessionChange(kind: string): void {
    const session = this.session;
    if (!session) return;
    if (!this.runner && kind !== "log") this.lobby.render(session, this.seatPlan);
    if (kind === "log" && this.runner) this.runner.sync(PhRoomRules.events(session.value("log"), this.runner.record.id));
    if (kind !== "log") this.syncPhase();
    if (kind === "host") this.refreshAgain();
    const flow = this.flow;
    if (flow && (kind === "players" || kind === "host" || kind === "status")) flow.roomChanged(PhLobbyView.humans(session, this.seatPlan).length, session.isHost(), session.status === "lobby");
    if (flow && kind === "match") flow.armMatch();
    if (kind !== "log") this.curtain.sync();
  }

  private syncPhase(): void {
    const session = this.session, stage = this.stage;
    if (!session || !stage) return;
    if (session.status === "lobby") {
      if (this.runner && this.runner.ended) { this.holding = true; PhDom.show(PhDom.el("btnAgain"), true); return; }
      if (!this.runner) return;
      this.stopRunner();
      this.matchId = 0;
      this.showScreen("lobby");
      this.lobby.render(session, this.seatPlan);
      return;
    }
    const raw = session.value<PhMatchRecord>("match"), me = session.me();
    if (!raw || !me || raw.id === this.matchId) return;
    const record: PhMatchRecord = { id: raw.id, seed: raw.seed, startAt: raw.startAt, seats: PhRoomRules.seats(raw.seats) };
    if (record.seats.length < PhBalance.SEATS) return;
    this.stopRunner();
    if (this.backdrop) this.backdrop.stop();
    this.matchId = record.id;
    this.holding = false;
    const mySeat = record.seats.findIndex((seat) => seat.id === this.myId);
    this.launch(record, new PhRoomLink(session, this.backend, record, mySeat));
    const runner = this.runner as unknown as PhRunner;
    runner.sync(PhRoomRules.events(session.value("log"), record.id));
    runner.court.recall(session.savedOwnState());
    session.replayStates();
    if (mySeat >= 0 && !runner.ended) this.countTurn(session, record.id, PhBalance.roleOf(mySeat));
    this.refreshAgain();
    const matched = this.inRandomMatch();
    PhDom.text(PhDom.el("btnAgain"), "대기실로");
    PhDom.text(PhDom.el("btnResultLeave"), matched ? "랜덤 매칭 대기실로" : "방 나가기");
  }

  private refreshAgain(): void {
    if (this.session && this.runner && !this.holding) PhDom.show(PhDom.el("btnAgain"), this.session.isHost() && !this.inRandomMatch());
  }

  private countTurn(session: RkSession<PhPlayerRecord>, matchId: number, role: PhRole): void {
    this.turns.alreadyCounted(matchId);
    if (this.turns.played(matchId, role)) session.ref.child("players/" + this.myId).update({ gap: this.turns.gap() });
  }

  private launch(record: PhMatchRecord, link: PhLink): void {
    const stage = this.stage as PhStage;
    this.showScreen("game");
    this.runner = new PhRunner(stage, record, link, record.seats.map((seat) => CharacterLooks.clean(seat.look)), PhClassroomRoute.pace());
    this.runner.onEnd = () => this.matchEnded();
  }

  private stopRunner(): void { if (this.runner) { this.runner.dispose(); this.runner = null; } this.holding = false; }

  private matchKey(session: RkSession<PhPlayerRecord>, record: PhMatchRecord): string {
    const ticket = this.flow ? this.flow.ticket() : null;
    return ticket ? ticket.matchId : session.code + "_" + record.id + "_" + record.seed;
  }

  private matchEnded(): void {
    const session = this.session, runner = this.runner;
    if (!session || !runner || this.reported === runner.record.id) return;
    if (session.isHost()) session.ref.update({ status: "ended" });
    if (runner.mySeat < 0) return;
    this.reported = runner.record.id;
    const report = PhReportBuilder.of(this.matchKey(session, runner.record), runner.match, runner.mySeat, 1, false, this.inRandomMatch(), runner.match.endedAt);
    this.account.record(report);
    this.turns.note(report);
    const flow = this.flow;
    if (!flow || !flow.ticket()) return;
    const show = (): void => PhDom.text(PhDom.el("resultStreak"), flow.endHint());
    show();
    flow.matchEnded({ result: new PhAccountPlan(report).win ? "win" : "lose" }, show);
  }

  private lineup(): PhVersusLineup | null {
    const session = this.session;
    if (!session) return null;
    const cast = session.value<PhCastRecord>("cast"), seats = cast ? PhRoomRules.seats(cast.seats) : [], ticket = this.flow ? this.flow.ticket() : null;
    if (seats.length === PhBalance.SEATS) return PhVersusBuilder.fromCast(seats, session.players, this.myId);
    return PhVersusBuilder.waiting((ticket && ticket.rivalIds) || {}, session.players, this.myId);
  }

  private startMatch(): void {
    const session = this.session;
    if (!session || !session.isHost() || session.status !== "lobby" || this.startTimer) return;
    const ids = PhLobbyView.humans(session, this.seatPlan);
    if (!ids.length) return;
    const seed = Math.floor(Math.random() * 4294967295);
    const people = ids.map((id) => { const record = session.players.get(id) as PhPlayerRecord; return { id, nick: record.nick, bot: false, look: record.look, gap: Number(record.gap) || 0 }; });
    const hunters = PhHunterTurn.pick(people.map((one) => ({ id: one.id, gap: one.gap })), seed);
    const seats = PhRoster.build(people.map((one) => ({ id: one.id, nick: one.nick, bot: false, look: one.look })), hunters);
    seats.forEach((seat) => { if (seat.bot) seat.look = CharacterLooks.random(); });
    const cast: PhCastRecord = { at: this.backend.now(), seed, seats };
    session.ref.update(Object.assign({}, PhRoomRules.CLEAN, { cast }));
    this.startTimer = window.setTimeout(() => {
      this.startTimer = 0;
      if (this.session !== session || !session.isHost() || session.status !== "lobby") return;
      const match: PhMatchRecord = { id: 1 + Math.floor(Math.random() * 1e9), seed, startAt: this.backend.now() + PhBalance.INTRO_SECONDS * 1000, seats };
      session.ref.update(Object.assign({}, PhRoomRules.CLEAN, { match, status: "playing" }));
    }, PhVersusCurtain.SHOW_MS);
  }

  startPractice(role: PhRole, seed: number = Math.floor(Math.random() * 4294967295)): void {
    const profile = this.profile as PlayerProfile, me: PhSeatRecord = { id: this.myId, nick: profile.nick || PhWords.ME, bot: false, look: profile.look };
    if (!this.stage) return;
    this.stopRunner();
    if (this.backdrop) this.backdrop.stop();
    this.practice = role;
    const seats = PhRoster.build([me], role === "hunter" ? [me.id] : []);
    seats.forEach((seat) => { if (seat.bot) seat.look = CharacterLooks.random(); });
    PhDom.text(PhDom.el("hudRoomCode"), "");
    this.launch({ id: 1 + Math.floor(Math.random() * 1e9), seed, startAt: 0, seats }, new PhPracticeLink(seats.indexOf(me), () => performance.now() / 1000));
    PhDom.show(PhDom.el("btnAgain"), true);
    PhDom.text(PhDom.el("btnAgain"), "다시 하기");
    PhDom.text(PhDom.el("btnResultLeave"), "나가기");
  }

  private afterResult(): void {
    if (this.practice) { this.startPractice(this.practice); return; }
    const session = this.session;
    if (!session) return;
    if (this.holding) { this.stopRunner(); this.matchId = 0; this.showScreen("lobby"); this.lobby.render(session, this.seatPlan); return; }
    if (!session.isHost()) return;
    this.stopRunner();
    this.matchId = 0;
    this.showScreen("lobby");
    session.ref.update(Object.assign({}, PhRoomRules.CLEAN, { status: "lobby" }));
  }

  private toggleSeatMode(): void {
    const session = this.session;
    if (!session || session.status !== "lobby") return;
    const mine = session.ref.child("players/" + session.myId);
    if (!session.isSpectator()) { if (this.seatPlan.spectators(session.players).length < PhRoomRules.SPECTATORS) mine.update({ slot: PhRoomRules.SPECTATOR_SLOT, spectator: true }); return; }
    const seat = this.seatPlan.freeSeat(session.players);
    if (seat >= 0) mine.update({ slot: seat, spectator: false });
  }

  private progress(): number {
    const runner = this.runner;
    return runner && this.session && !runner.ended ? MkForfeit.clamp(runner.link.time() / PhBalance.MATCH_SECONDS) : 0;
  }

  private forfeits(): boolean {
    const runner = this.runner;
    return !!this.session && !!runner && !runner.ended && runner.mySeat >= 0 && (this.inRandomMatch() || this.progress() >= AccountForfeit.AT);
  }

  private leaveReport(): PhAccountReport | null {
    const session = this.session, runner = this.runner;
    if (!session || !runner || !this.forfeits()) return null;
    return PhReportBuilder.of(this.matchKey(session, runner.record), runner.match, runner.mySeat, AccountForfeit.progressOnLeave(this.inRandomMatch(), this.progress()), true, this.inRandomMatch(), Math.max(0, runner.link.time()));
  }

  private askLeave(): void {
    const button = PhDom.el("btnGameLeave"), now = performance.now();
    if (this.leaveAskedAt >= 0 && now - this.leaveAskedAt < PhGame.LEAVE_CONFIRM_MS) {
      const report = this.leaveReport();
      this.resetLeave();
      if (report) { this.account.record(report); this.turns.note(report); }
      if (this.flow) this.flow.forfeitIfLate(this.progress());
      this.leaveRoom("");
      return;
    }
    this.leaveAskedAt = now;
    button.classList.add("confirm");
    PhDom.text(button, this.forfeits() ? MkForfeit.TAP_AGAIN : "한 번 더 누르면 나가요");
    window.setTimeout(() => { if (performance.now() - this.leaveAskedAt >= PhGame.LEAVE_CONFIRM_MS - 50) this.resetLeave(); }, PhGame.LEAVE_CONFIRM_MS);
  }

  private resetLeave(): void {
    this.leaveAskedAt = -1;
    PhDom.el("btnGameLeave").classList.remove("confirm");
    PhDom.text(PhDom.el("btnGameLeave"), "나가기");
  }

  private leaveRoom(message: string): void {
    if (this.practice) { this.practice = null; this.stopRunner(); this.showScreen("start"); this.updateStartButtons(); return; }
    if (this.inParty()) { (this.flow as MkRandomFlow).backToParty(message); return; }
    this.closeRoom(true);
    this.exitToStart(message);
  }

  private closeRoom(leave: boolean): void {
    window.clearTimeout(this.startTimer);
    this.startTimer = 0;
    if (this.session) { if (leave) this.session.leave(); else this.session.silentClose(); }
    this.session = null;
    this.stopRunner();
    this.matchId = 0;
    PhDom.el("lobbyScreen").classList.remove("matched");
    this.curtain.sync();
  }

  private exitToStart(message: string): void {
    this.closeRoom(false);
    if (this.inParty()) { (this.flow as MkRandomFlow).backToParty(message); return; }
    this.showScreen("start");
    this.updateStartButtons();
    this.startMessage(message);
  }

  private frame(ms: number): void {
    requestAnimationFrame((next) => this.frame(next));
    this.step(ms);
  }

  private step(ms: number): void {
    const dt = Math.min(0.1, Math.max(0, (ms - this.lastMs) / 1000));
    this.lastMs = ms;
    if (this.runner) this.runner.frame();
    else if (this.backdrop) this.backdrop.frame(dt);
  }
}

class PhRandomSetup {
  static readonly MIN_PEOPLE = 4;
  static readonly AI_MS = 75000;
  static readonly WAIT_MS: Readonly<Record<number, number>> = { 4: 30000, 5: 25000, 6: 20000, 7: 12000, 8: 4000, 9: 12000, 10: 8000 };

  static create(backend: RkBackend, directory: RkDirectory<PhPlayerRecord>, myId: string, stats: MkStatsLink, port: RkMatchPort<PhPlayerRecord>): MkRandomFlow {
    return RkRandomSetup.create<PhPlayerRecord>({
      backend, directory, myId, port,
      rules: PhRoomRules.RULES,
      options: {
        gameRoot: "prophide",
        queue: "prophide",
        clientVersion: AutoRefresh.buildNumber(),
        partyLimit: 1,
        matcher: new MkBalancedRoomMatcher(1, PhBalance.SEATS, PhRandomSetup.MIN_PEOPLE, PhRandomSetup.WAIT_MS),
        intro: "매칭 시작을 누르면 다른 학생들과 만나요. 모자란 자리는 AI가 채워요.",
        allowBots: false,
        aiFallbackMs: PhRandomSetup.AI_MS,
        stats,
        solo: true
      },
      assign: (plan) => MkSeatAssign.bySide(plan, 1),
      screen: PhDom.el("partyScreen"),
      mount: PhDom.el("partyMount")
    });
  }
}

class PhLoading {
  static readonly PHASES: Readonly<Record<PhLoadStep, LoadGaugePhase>> = {
    library: { at: 0.06, text: "그래픽 라이브러리 받는 중…" },
    characters: { at: 0.1, span: 0.5, text: "술래 부르는 중…" },
    models: { at: 0.6, span: 0.3, text: "가구 들여놓는 중…" },
    mansion: { at: 0.92, text: "촛불 켜는 중…" },
  };

  static gauge(): LoadGauge<PhLoadStep> { return new LoadGauge({ title: "유령의 집 준비 중", phases: PhLoading.PHASES }); }
}

class PhBoot {
  private readonly three: ThreeBoot<string, PhGame>;

  constructor(importer: () => Promise<ThreeLibs>) {
    const gauge = PhLoading.gauge();
    this.three = new ThreeBoot(gauge, "library", importer, (libs) => new PhGame(libs, gauge));
  }

  get game(): PhGame | null { return this.three.started; }
}
