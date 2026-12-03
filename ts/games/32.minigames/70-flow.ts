interface GameShell {
  readonly libs: ThreeLibs;
  readonly page: Page;
  readonly env: BrowserEnv;
  readonly clock: Clock;
  readonly render: RenderHost;
  readonly characters: CharacterSet;
  readonly localId: string;
  readonly host: HostGate;
}

class GameRuntime implements ActionSink {
  private active: MiniGame | null = null;
  private activeRound: CollectionRound | null = null;
  private activeSession: CollectionSession | null = null;

  constructor(private readonly catalog: GameCatalog, private readonly shell: GameShell, private readonly hub: ActionHub) {}

  get game(): MiniGame | null { return this.active; }
  get round(): CollectionRound | null { return this.activeRound; }

  isRoundStarted(startAt: number): boolean {
    return this.activeRound !== null && this.activeRound.startAt === startAt;
  }

  begin(round: CollectionRound, participants: MatchParticipant[], looks: ReadonlyMap<string, CharacterLook>, session: CollectionSession): boolean {
    this.dispose();
    const definition = this.catalog.find(round.kind);
    if (!definition) return false;
    const shell = this.shell;
    const game = definition.create({
      seed: round.seed, startAt: round.startAt, participants, looks,
      localId: shell.localId, clock: shell.clock, wire: session.wireFor(round.kind), host: shell.host, render: shell.render,
      movement: this.hub, libs: shell.libs, page: shell.page, env: shell.env, characters: shell.characters
    });
    this.active = game;
    this.activeRound = round;
    this.activeSession = session;
    session.listenGame(round.kind, game.streams(), (stream, key, value) => game.receive(stream, key, value));
    this.hub.configure(game.controls(), this);
    return true;
  }

  step(dt: number, draw: boolean): void {
    if (this.active) this.active.tick(dt, draw);
  }

  conclude(): void {
    if (this.active) this.active.conclude();
  }

  playerDeparted(id: string): void {
    if (this.active) this.active.playerDeparted(id);
  }

  onAction(action: string): void {
    if (this.active) this.active.perform(action);
  }

  onSpectateNext(): void {
    if (this.active) this.active.spectateNext();
  }

  onSpectateTo(id: string): void {
    if (this.active) this.active.spectateTo(id);
  }

  dispose(): void {
    if (this.activeSession) this.activeSession.closeGame();
    if (this.active) this.active.dispose();
    this.active = null;
    this.activeRound = null;
    this.activeSession = null;
    this.hub.clear();
    this.shell.render.clear();
  }
}

class MenuBackdropDirector {
  private current: GameBackdrop | null = null;
  private ready = false;

  constructor(private readonly catalog: GameCatalog, private readonly context: BackdropContext, private readonly random: RandomSource) {}

  markReady(): void {
    this.ready = true;
  }

  render(dt: number): void {
    if (!this.current && this.ready) {
      const definition = this.catalog.pickRandom(this.random);
      this.current = definition ? definition.createBackdrop(this.context) : null;
    }
    if (this.current) this.current.render(dt);
    else this.context.render.clear();
  }

  release(): void {
    if (this.current) this.current.dispose();
    this.current = null;
  }
}

interface CollectionSessionAccess {
  session(): CollectionSession | null;
}

interface CollectionServices extends CollectionSessionAccess {
  readonly clock: Clock;
  readonly screens: CollectionScreens;
  readonly runtime: GameRuntime;
  readonly hud: CollectionHud;
  readonly spectatorBar: SpectatorViewBar;
  readonly messages: MessageView;
  readonly hub: ActionHub;
  readonly render: RenderHost;
  readonly backdrops: MenuBackdropDirector;
  readonly catalog: GameCatalog;
  readonly lobbyView: CollectionLobbyView;
  readonly resultView: CollectionResultView;
  readonly profilePanel: ProfilePanel;
  readonly startProfileHost: HTMLElement;
  readonly lobbyProfileHost: HTMLElement;
  readonly practiceProfileHost: HTMLElement;
  readonly partyProfileHost: HTMLElement;
  readonly localId: string;
  readonly directory: ParticipantDirectory;
  readonly matchedInfo: MatchedResultInfo;
}

abstract class CollectionPhase {
  constructor(protected readonly services: CollectionServices) {}

  abstract enter(): void;
  abstract update(dt: number, draw: boolean): void;

  exit(): void {
    return;
  }

  refresh(): void {
    return;
  }
}

class CollectionPhaseMachine {
  private current: CollectionPhase | null = null;

  goTo(phase: CollectionPhase): void {
    if (this.current === phase) {
      phase.refresh();
      return;
    }
    if (this.current) this.current.exit();
    this.current = phase;
    phase.enter();
  }

  update(dt: number, draw: boolean): void {
    if (this.current) this.current.update(dt, draw);
  }
}

abstract class MenuScreenPhase extends CollectionPhase {
  update(dt: number, draw: boolean): void {
    if (draw) this.services.backdrops.render(dt);
  }

  protected showMenu(screen: CollectionScreenName, profileHost: HTMLElement): void {
    this.services.screens.show(screen);
    this.services.profilePanel.setActive(true);
    this.services.profilePanel.mountInto(profileHost);
  }
}

class StartScreenPhase extends MenuScreenPhase {
  enter(): void {
    this.showMenu("start", this.services.startProfileHost);
  }
}

class LobbyScreenPhase extends MenuScreenPhase {
  enter(): void {
    this.showMenu("lobby", this.services.lobbyProfileHost);
    this.refresh();
  }

  refresh(): void {
    const session = this.services.session();
    if (session && this.services.screens.current === "lobby") this.services.lobbyView.render(session);
  }
}

class PartyScreenPhase extends MenuScreenPhase {
  enter(): void {
    this.showMenu("party", this.services.partyProfileHost);
  }
}

class PracticeScreenPhase extends MenuScreenPhase {
  enter(): void {
    this.showMenu("practice", this.services.practiceProfileHost);
  }
}

class PlayScreenPhase extends CollectionPhase {
  private static readonly ROSTER_REFRESH_SECONDS = 0.2;
  private rosterClock = 0;

  enter(): void {
    this.services.backdrops.release();
    this.services.screens.show("game");
    this.services.profilePanel.setActive(false);
    this.rosterClock = PlayScreenPhase.ROSTER_REFRESH_SECONDS;
  }

  exit(): void {
    this.services.spectatorBar.hide();
  }

  update(dt: number, draw: boolean): void {
    const game = this.services.runtime.game;
    const session = this.services.session();
    if (!game || !session || !session.round) return;
    this.services.runtime.step(dt, draw);
    const model = game.hud(this.services.clock.now());
    this.rosterClock += dt;
    if (this.rosterClock > PlayScreenPhase.ROSTER_REFRESH_SECONDS) {
      this.rosterClock = 0;
      this.services.hud.renderRoster(model, this.services.localId, this.roundLabel(session, session.round), this.spectatorNames(session, session.round));
    }
    this.services.hud.renderLive(model);
    model.cooldowns.forEach((cooldown) => this.services.hub.setCooldown(cooldown.action, cooldown.left));
    this.services.messages.showBanner(model.bannerHtml, model.bannerWarning);
    this.services.messages.showCenter(model.centerText);
    this.services.spectatorBar.render(model);
  }

  private roundLabel(session: CollectionSession, round: CollectionRound): string {
    const definition = this.services.catalog.find(round.kind);
    return round.n + " / " + session.plan.length + " · " + (definition ? definition.title : "");
  }

  private spectatorNames(session: CollectionSession, round: CollectionRound): string[] {
    return session.playerIds().filter((id) => round.roster.indexOf(id) < 0).map((id) => session.player(id).nick);
  }
}

class ResultScreenPhase extends CollectionPhase {
  private static readonly STALL_MS = 8000;
  private stalled = false;

  enter(): void {
    this.stalled = false;
    this.services.screens.show("result");
    this.services.runtime.conclude();
    this.services.profilePanel.setActive(false);
    this.refresh();
  }

  update(dt: number, draw: boolean): void {
    this.services.runtime.step(dt, draw);
    this.showCountdown();
    this.watchStall();
  }

  private watchStall(): void {
    const session = this.services.session();
    const stalled = !!session && session.status === "roundEnd" && !!session.nextAt && session.now() >= session.nextAt + ResultScreenPhase.STALL_MS;
    if (stalled === this.stalled) return;
    this.stalled = stalled;
    this.refresh();
  }

  refresh(): void {
    const session = this.services.session();
    if (!session || !session.round) return;
    const view = this.services.resultView;
    const final = session.status === "final";
    const scores = new TournamentScores(session.resultsRecord());
    if (final) view.renderFinal(scores, this.services.localId, this.services.directory);
    else view.renderRound(session.round, session.plan.length, scores, (session.resultsRecord() || {})[session.round.n] || {}, this.services.localId, this.services.directory);
    view.showButtons(final, session.isHost(), this.services.matchedInfo, this.stalled && !final);
  }

  private showCountdown(): void {
    const session = this.services.session();
    if (!session || session.status !== "roundEnd" || !session.round) return;
    const left = Math.max(0, Math.ceil((session.nextAt - session.now()) / 1000));
    const next = this.services.catalog.find(session.plan[session.round.n] || "");
    if (session.practice) {
      this.services.resultView.showCountdown("연습 끝 · " + left + "초 후 종목 선택으로 돌아가요");
      return;
    }
    this.services.resultView.showCountdown(next ?"다음 종목 · " + next.title + " · " + left + "초 후 시작" : "최종 결과 " + left + "초 후");
  }
}

interface CollectionFlowServices {
  readonly env: BrowserEnv;
  readonly backend: RoomBackend;
  readonly directory: CollectionDirectory;
  readonly catalog: GameCatalog;
  readonly profile: PlayerProfile;
  readonly startView: StartView;
  readonly practiceEntry: PracticeEntryView;
  readonly practiceMenu: PracticeMenuView;
  readonly randomEntry: RandomEntryView;
  readonly partyScreen: HTMLElement;
  readonly partyMount: HTMLElement;
  readonly partyPhase: CollectionPhase;
  readonly versusScreen: CollectionVersusScreen;
  readonly screens: CollectionScreens;
  readonly lobbyView: CollectionLobbyView;
  readonly resultView: CollectionResultView;
  readonly runtime: GameRuntime;
  readonly hub: ActionHub;
  readonly phases: CollectionPhaseMachine;
  readonly startPhase: CollectionPhase;
  readonly lobbyPhase: CollectionPhase;
  readonly practicePhase: CollectionPhase;
  readonly playPhase: CollectionPhase;
  readonly resultPhase: CollectionPhase;
  readonly random: RandomRange;
  readonly localId: string;
}

class CollectionFlow implements CollectionListener, HostGate, CollectionSessionAccess, ParticipantDirectory, ClassroomPresence {
  private static readonly DEPARTURE_GRACE_MS = 15000;
  private readonly departing = new Set<string>();
  private current: CollectionSession | null = null;
  private director: CollectionDirector | null = null;
  private readonly resume = new RoomResumeStore("minigames");
  private readonly statusHandlers: Readonly<Record<CollectionStatus, () => void>>;
  readonly random: CollectionRandomMatch;
  private readonly rates: CollectionVersusRates;
  private readonly versus: CollectionVersusCurtain;

  constructor(private readonly services: CollectionFlowServices) {
    this.random = new CollectionRandomMatch(services.backend.database, services.backend.clock, services.localId, {
      member: () => { const record = this.myRecord(0, false); return { nick: record.nick, joinedAt: record.joinedAt, look: record.look }; },
      createMatchedRoom: (matchId) => services.directory.create(services.localId, this.myRecord(0, false), false, (code) => this.random.codeTaken(code), { matchId }),
      discardRoom: (code) => services.backend.ref(CollectionRules.ROOM_ROOT + "/" + code).remove(),
      enterTicketRoom: (code, hosting) => this.enterTicketRoom(code, hosting),
      leaveRoomQuietly: () => this.leaveRoomQuietly(),
      startCollection: () => this.versus.startAfterShow(() => { if (this.director) this.director.startCollection(); }),
      showParty: () => this.services.phases.goTo(this.services.partyPhase),
      showStart: (message) => this.returnToStart(message),
      presentIds: () => (this.current ? this.current.humanIds() : [])
    }, services.partyScreen, services.partyMount);
    this.rates = new CollectionVersusRates(services.env, CollectionRandomMatch.STATS_KEY);
    this.versus = new CollectionVersusCurtain(services.env, services.versusScreen, this.rates, {
      session: () => this.current,
      match: () => (this.current ? this.random.versusMatch() : null),
      screen: () => services.screens.current
    });
    this.rates.loadOnce();
    services.randomEntry.onClick(() => this.createParty());
    this.statusHandlers = {
      lobby: () => this.openLobby(),
      play: () => this.openRound(),
      roundEnd: () => this.services.phases.goTo(this.services.resultPhase),
      final: () => this.services.phases.goTo(this.services.resultPhase)
    };
    services.startView.onCreate(() => this.createRoom(false));
    services.practiceEntry.onClick(() => this.createRoom(true));
    services.practiceMenu.onPick((gameId) => { if (this.director) this.director.startPractice(gameId); });
    services.practiceMenu.onLeave(() => this.leaveRoom());
    services.lobbyView.onSwitchSeat(() => { if (this.current) this.current.switchSeat(); });
    services.startView.onJoin(() => this.joinRoom());
    services.startView.onEnterInCode(() => this.joinRoom());
    services.lobbyView.onStart(() => this.versus.hostStart(() => { if (this.director) this.director.startCollection(); }));
    services.lobbyView.onLeave(() => this.leaveRoom());
    services.resultView.onLeave(() => this.leaveRoom());
    services.resultView.onToLobby(() => { if (this.director) this.director.backToLobby(); });
    services.env.onPageHide(() => { this.saveResume(true); if (this.current) this.current.removeMineOnUnload(); });
  }

  private saveResume(closed: boolean = false): void {
    const session = this.current;
    if (!session || session.practice || !session.hasPlayer(session.myId)) return;
    const record = session.player(session.myId) as unknown as Record<string, unknown>;
    this.resume.save(session.code, session.myId, record);
    CollectionSeatMemory.save(session.code, session.myId, record, closed);
  }

  private forgetSeat(): void {
    this.resume.clear();
    CollectionSeatMemory.clear();
  }

  async resumeAfterReload(): Promise<void> {
    const database = this.services.backend.database;
    if (!database || !this.resume.read()) return;
    this.services.startView.showMessage("이어서 들어가는 중…");
    try {
      const code = await this.resume.rejoin(database, CollectionRules.ROOM_ROOT);
      this.services.startView.showMessage("");
      if (code) this.enterRoom(code, false);
      else this.forgetSeat();
    } catch (error) {
      this.services.startView.showMessage("");
      this.forgetSeat();
    }
  }

  session(): CollectionSession | null {
    return this.current;
  }

  inRoom(): boolean {
    return !!this.current || this.random.inParty();
  }

  place(): string {
    const session = this.current;
    if (!session) return this.random.inParty() ? CollectionClassroomRoute.WAITING : CollectionClassroomRoute.LOBBY;
    return CollectionClassroomRoute.coded(session.status === "play" || session.status === "roundEnd" ? CollectionClassroomRoute.PLAYING : CollectionClassroomRoute.WAITING, session.code);
  }

  connectionLost(): void {
    if (this.current) this.exitToStart("연결이 끊겼어요");
  }

  isHost(): boolean {
    return !!this.current && this.current.isHost();
  }

  lookup(id: string): ParticipantInfo | null {
    const session = this.current;
    if (!session || !session.hasPlayer(id)) return null;
    const record = session.player(id);
    return { nick: record.nick, slot: record.slot, ai: record.isAI };
  }

  tickVersus(): void {
    this.versus.update();
  }

  tickHost(): void {
    if (this.director) this.director.tick(this.services.runtime.game);
  }

  pushProfile(): void {
    if (this.random.flow) this.random.flow.updateMe();
    const session = this.current;
    if (!session || !session.hasPlayer(session.myId)) return;
    session.pushProfile(this.services.profile.nick || session.player(session.myId).nick, this.services.profile.look);
  }

  playersChanged(): void {
    this.saveResume();
    this.services.lobbyPhase.refresh();
    const session = this.current;
    if (session && this.random.flow) this.random.flow.roomChanged(session.playingHumanCount(), session.isHost(), session.status === "lobby");
  }
  hostChanged(): void {
    this.services.lobbyPhase.refresh();
    if (this.current && (this.current.status === "roundEnd" || this.current.status === "final")) this.services.resultPhase.refresh();
    this.settleDepartures();
  }
  winsChanged(): void { this.services.lobbyPhase.refresh(); }
  statusChanged(): void {
    this.syncPhase();
    this.reportFinalToParty();
  }

  private reportFinalToParty(): void {
    const session = this.current;
    if (session && session.status === "final") this.rates.reloadAfter(this.random.reportFinal(new TournamentScores(session.resultsRecord()), () => this.services.resultPhase.refresh()));
  }
  roundChanged(): void { this.syncPhase(); }
  closed(message: string): void { this.exitToStart(message); }

  playerLeft(id: string): void {
    this.scheduleDeparture(id);
  }

  resultsChanged(): void {
    const session = this.current;
    if (session && (session.status === "roundEnd" || session.status === "final")) this.services.resultPhase.refresh();
    this.reportFinalToParty();
  }

  private settleDepartures(): void {
    const session = this.current;
    const round = this.services.runtime.round;
    if (!session || !round || !session.isHost() || session.status !== "play") return;
    round.roster.filter((id) => !session.hasPlayer(id)).forEach((id) => this.scheduleDeparture(id));
  }

  private scheduleDeparture(id: string): void {
    if (this.departing.has(id)) return;
    this.departing.add(id);
    this.services.env.afterMs(CollectionFlow.DEPARTURE_GRACE_MS, () => {
      this.departing.delete(id);
      if (this.current && this.current.hasPlayer(id)) return;
      this.services.runtime.playerDeparted(id);
    });
  }

  private myRecord(slot: number, spectator: boolean): CollectionPlayerRecord {
    const profile = this.services.profile;
    const record: CollectionPlayerRecord = Object.assign({ nick: PlayerProfile.cleanNick(profile.nick) || profile.nickOrDefault(), isAI: false, joinedAt: this.services.backend.clock.now(), slot, look: profile.look }, this.versus.seatExtra());
    if (spectator) record.spectator = true;
    return record;
  }

  private setCreateBusy(busy: boolean): void {
    this.services.startView.setCreateEnabled(!busy);
    this.services.practiceEntry.setEnabled(!busy);
    this.services.randomEntry.setEnabled(!busy);
  }

  private async createParty(): Promise<void> {
    const flow = this.random.flow;
    if (!flow) return;
    this.rates.loadOnce();
    this.setCreateBusy(true);
    this.services.startView.showMessage("");
    try {
      this.services.startView.showMessage(await flow.create());
    } catch (error) {
      this.services.startView.showMessage("랜덤 매칭 방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)");
    }
    this.setCreateBusy(false);
  }

  private async enterTicketRoom(code: string, hosting: boolean): Promise<boolean> {
    if (!hosting) {
      const outcome = await this.services.directory.join(code, this.services.localId, (existing, spectator) => this.myRecord(spectator ? CollectionRules.SPECTATOR_SLOT : SlotAllocator.freeSlot(existing.values()), spectator)).catch(() => null);
      if (!outcome || !outcome.ok) return false;
    }
    this.enterRoom(code, false);
    this.services.screens.setMatched(true);
    return true;
  }

  private leaveRoomQuietly(): void {
    this.forgetSeat();
    if (this.current) this.current.leave();
    this.current = null;
    this.director = null;
    this.services.runtime.dispose();
    this.services.hub.releaseAll();
    this.services.screens.setMatched(false);
  }

  private async createRoom(practice: boolean): Promise<void> {
    const view = this.services.startView;
    if (!this.services.backend.isOnline()) return;
    this.setCreateBusy(true);
    view.showMessage("");
    try {
      const code = await this.services.directory.create(this.services.localId, this.myRecord(0, false), practice, (taken) => this.random.codeTaken(taken));
      if (code) this.enterRoom(code, practice);
      else view.showMessage("방을 만들지 못했어요. 다시 눌러 주세요.");
    } catch (error) {
      view.showMessage("방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)");
    }
    this.setCreateBusy(false);
  }

  private async joinRoom(): Promise<void> {
    const view = this.services.startView;
    if (!this.services.backend.isOnline()) return;
    const code = view.enteredCode();
    if (code.length !== CollectionRules.ROOM_CODE_LENGTH) {
      view.showMessage("방 코드 5자리를 입력해 주세요.");
      return;
    }
    view.setJoinEnabled(false);
    view.showMessage("");
    try {
      const party = this.random.flow ? await this.random.flow.tryJoin(code) : { handled: false, message: "" };
      if (party.handled) {
        view.setJoinEnabled(true);
        view.showMessage(party.message);
        return;
      }
      const outcome = await this.services.directory.join(code, this.services.localId, (existing, spectator) => this.myRecord(spectator ? CollectionRules.SPECTATOR_SLOT : SlotAllocator.freeSlot(existing.values()), spectator));
      view.setJoinEnabled(true);
      if (outcome.ok) this.enterRoom(code, false);
      else view.showMessage(outcome.message);
    } catch (error) {
      view.setJoinEnabled(true);
      view.showMessage("방을 불러오지 못했어요.");
    }
  }

  private enterRoom(code: string, practice: boolean): void {
    this.services.runtime.dispose();
    const session = new CollectionSession(this.services.backend, this.services.env, code, this.services.localId, practice, this);
    this.current = session;
    this.director = new CollectionDirector(session, this.services.catalog, this.services.random);
    session.connect();
    this.resume.keepFresh(() => { this.saveResume(); return null; });
    this.services.lobbyView.showCode(code);
    const roomCodeTag = document.getElementById("hudRoomCode");
    if (roomCodeTag) roomCodeTag.textContent = practice ? "" : "방 코드 " + code;
    const joinInput = document.getElementById("joinCode") as HTMLInputElement | null;
    if (joinInput && !practice) joinInput.value = code;
    this.services.phases.goTo(practice ? this.services.practicePhase : this.services.lobbyPhase);
  }

  private leaveRoom(): void {
    if (this.random.inParty() && this.random.flow) {
      this.random.flow.backToParty("");
      return;
    }
    this.forgetSeat();
    if (this.current) this.current.leave();
    this.returnToStart("");
  }

  private exitToStart(message: string): void {
    this.resume.clear();
    if (message !== CollectionSession.DROPPED_MESSAGE) CollectionSeatMemory.clear();
    if (this.current) this.current.silentClose();
    if (this.random.inParty() && this.random.flow) {
      this.current = null;
      this.director = null;
      this.services.runtime.dispose();
      this.services.screens.setMatched(false);
      this.random.flow.backToParty(message);
      return;
    }
    this.returnToStart(message);
  }

  private returnToStart(message: string): void {
    this.current = null;
    this.director = null;
    this.services.runtime.dispose();
    this.services.hub.releaseAll();
    this.services.phases.goTo(this.services.startPhase);
    this.services.startView.showMessage(message);
  }

  private syncPhase(): void {
    if (this.current) this.statusHandlers[this.current.status]();
  }

  private openLobby(): void {
    this.services.runtime.dispose();
    const practice = !!this.current && this.current.practice;
    this.services.phases.goTo(practice ? this.services.practicePhase : this.services.lobbyPhase);
  }

  private openRound(): void {
    const session = this.current;
    const round = session ? session.round : null;
    if (!session || !round || this.services.runtime.isRoundStarted(round.startAt)) return;
    const participants: MatchParticipant[] = [];
    const looks = new Map<string, CharacterLook>();
    const seats = CollectionSeatNumbers.unique(round.roster.map((id, index) => (session.hasPlayer(id) ? session.player(id).slot || 0 : index)));
    round.roster.forEach((id, index) => {
      const record = session.hasPlayer(id) ? session.player(id) : null;
      participants.push({ id, nick: record ? record.nick || "?" : "?", ai: !!(record && (record.ai || record.isAI)), slot: seats[index] });
      looks.set(id, record ? record.look : CharacterLooks.createDefault());
    });
    if (this.services.runtime.begin(round, participants, looks, session)) this.services.phases.goTo(this.services.playPhase);
  }
}
