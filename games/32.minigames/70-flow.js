"use strict";
class GameRuntime {
    constructor(catalog, shell, hub) {
        this.catalog = catalog;
        this.shell = shell;
        this.hub = hub;
        this.active = null;
        this.activeRound = null;
        this.activeSession = null;
    }
    get game() { return this.active; }
    get round() { return this.activeRound; }
    isRoundStarted(startAt) {
        return this.activeRound !== null && this.activeRound.startAt === startAt;
    }
    begin(round, participants, looks, session) {
        this.dispose();
        const definition = this.catalog.find(round.kind);
        if (!definition)
            return false;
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
    step(dt, draw) {
        if (this.active)
            this.active.tick(dt, draw);
    }
    conclude() {
        if (this.active)
            this.active.conclude();
    }
    playerDeparted(id) {
        if (this.active)
            this.active.playerDeparted(id);
    }
    onAction(action) {
        if (this.active)
            this.active.perform(action);
    }
    onSpectateNext() {
        if (this.active)
            this.active.spectateNext();
    }
    onSpectateTo(id) {
        if (this.active)
            this.active.spectateTo(id);
    }
    dispose() {
        if (this.activeSession)
            this.activeSession.closeGame();
        if (this.active)
            this.active.dispose();
        this.active = null;
        this.activeRound = null;
        this.activeSession = null;
        this.hub.clear();
        this.shell.render.clear();
    }
}
class MenuBackdropDirector {
    constructor(catalog, context, random) {
        this.catalog = catalog;
        this.context = context;
        this.random = random;
        this.current = null;
        this.ready = false;
    }
    markReady() {
        this.ready = true;
    }
    render(dt) {
        if (!this.current && this.ready) {
            const definition = this.catalog.pickRandom(this.random);
            this.current = definition ? definition.createBackdrop(this.context) : null;
        }
        if (this.current)
            this.current.render(dt);
        else
            this.context.render.clear();
    }
    release() {
        if (this.current)
            this.current.dispose();
        this.current = null;
    }
}
class CollectionPhase {
    constructor(services) {
        this.services = services;
    }
    exit() {
        return;
    }
    refresh() {
        return;
    }
}
class CollectionPhaseMachine {
    constructor() {
        this.current = null;
    }
    goTo(phase) {
        if (this.current === phase) {
            phase.refresh();
            return;
        }
        if (this.current)
            this.current.exit();
        this.current = phase;
        phase.enter();
    }
    update(dt, draw) {
        if (this.current)
            this.current.update(dt, draw);
    }
}
class MenuScreenPhase extends CollectionPhase {
    update(dt, draw) {
        if (draw)
            this.services.backdrops.render(dt);
    }
    showMenu(screen, profileHost) {
        this.services.screens.show(screen);
        this.services.profilePanel.setActive(true);
        this.services.profilePanel.mountInto(profileHost);
    }
}
class StartScreenPhase extends MenuScreenPhase {
    enter() {
        this.showMenu("start", this.services.startProfileHost);
    }
}
class LobbyScreenPhase extends MenuScreenPhase {
    enter() {
        this.showMenu("lobby", this.services.lobbyProfileHost);
        this.refresh();
    }
    refresh() {
        const session = this.services.session();
        if (session && this.services.screens.current === "lobby")
            this.services.lobbyView.render(session);
    }
}
class PartyScreenPhase extends MenuScreenPhase {
    enter() {
        this.showMenu("party", this.services.partyProfileHost);
    }
}
class PracticeScreenPhase extends MenuScreenPhase {
    enter() {
        this.showMenu("practice", this.services.practiceProfileHost);
    }
}
class PlayScreenPhase extends CollectionPhase {
    constructor() {
        super(...arguments);
        this.rosterClock = 0;
    }
    enter() {
        this.services.backdrops.release();
        this.services.screens.show("game");
        this.services.profilePanel.setActive(false);
        this.rosterClock = PlayScreenPhase.ROSTER_REFRESH_SECONDS;
    }
    exit() {
        this.services.spectatorBar.hide();
    }
    update(dt, draw) {
        const game = this.services.runtime.game;
        const session = this.services.session();
        if (!game || !session || !session.round)
            return;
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
    roundLabel(session, round) {
        const definition = this.services.catalog.find(round.kind);
        return round.n + " / " + session.plan.length + " · " + (definition ? definition.title : "");
    }
    spectatorNames(session, round) {
        return session.playerIds().filter((id) => round.roster.indexOf(id) < 0).map((id) => session.player(id).nick);
    }
}
PlayScreenPhase.ROSTER_REFRESH_SECONDS = 0.2;
class ResultScreenPhase extends CollectionPhase {
    constructor() {
        super(...arguments);
        this.stalled = false;
    }
    enter() {
        this.stalled = false;
        this.services.screens.show("result");
        this.services.runtime.conclude();
        this.services.profilePanel.setActive(false);
        this.refresh();
    }
    update(dt, draw) {
        this.services.runtime.step(dt, draw);
        this.showCountdown();
        this.watchStall();
    }
    watchStall() {
        const session = this.services.session();
        const stalled = !!session && session.status === "roundEnd" && !!session.nextAt && session.now() >= session.nextAt + ResultScreenPhase.STALL_MS;
        if (stalled === this.stalled)
            return;
        this.stalled = stalled;
        this.refresh();
    }
    refresh() {
        const session = this.services.session();
        if (!session || !session.round)
            return;
        const view = this.services.resultView;
        const final = session.status === "final";
        const scores = new TournamentScores(session.resultsRecord());
        if (final)
            view.renderFinal(scores, this.services.localId, this.services.directory);
        else
            view.renderRound(session.round, session.plan.length, scores, (session.resultsRecord() || {})[session.round.n] || {}, this.services.localId, this.services.directory);
        view.showButtons(final, session.isHost(), this.services.matchedInfo, this.stalled && !final);
    }
    showCountdown() {
        const session = this.services.session();
        if (!session || session.status !== "roundEnd" || !session.round)
            return;
        const left = Math.max(0, Math.ceil((session.nextAt - session.now()) / 1000));
        const next = this.services.catalog.find(session.plan[session.round.n] || "");
        if (session.practice) {
            this.services.resultView.showCountdown("연습 끝 · " + left + "초 후 종목 선택으로 돌아가요");
            return;
        }
        this.services.resultView.showCountdown(next ? "다음 종목 · " + next.title + " · " + left + "초 후 시작" : "최종 결과 " + left + "초 후");
    }
}
ResultScreenPhase.STALL_MS = 8000;
class CollectionFlow {
    constructor(services) {
        this.services = services;
        this.departing = new Set();
        this.current = null;
        this.director = null;
        this.resume = new RoomResumeStore("minigames");
        this.random = new CollectionRandomMatch(services.backend.database, services.backend.clock, services.localId, {
            member: () => { const record = this.myRecord(0, false); return { nick: record.nick, joinedAt: record.joinedAt, look: record.look }; },
            createMatchedRoom: (matchId) => services.directory.create(services.localId, this.myRecord(0, false), false, (code) => this.random.codeTaken(code), { matchId }),
            discardRoom: (code) => services.backend.ref(CollectionRules.ROOM_ROOT + "/" + code).remove(),
            enterTicketRoom: (code, hosting) => this.enterTicketRoom(code, hosting),
            leaveRoomQuietly: () => this.leaveRoomQuietly(),
            startCollection: () => this.versus.startAfterShow(() => { if (this.director)
                this.director.startCollection(); }),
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
        services.practiceMenu.onPick((gameId) => { if (this.director)
            this.director.startPractice(gameId); });
        services.practiceMenu.onLeave(() => this.leaveRoom());
        services.lobbyView.onSwitchSeat(() => { if (this.current)
            this.current.switchSeat(); });
        services.startView.onJoin(() => this.joinRoom());
        services.startView.onEnterInCode(() => this.joinRoom());
        services.lobbyView.onStart(() => this.versus.hostStart(() => { if (this.director)
            this.director.startCollection(); }));
        services.lobbyView.onLeave(() => this.leaveRoom());
        services.resultView.onLeave(() => this.leaveRoom());
        services.resultView.onToLobby(() => { if (this.director)
            this.director.backToLobby(); });
        services.env.onPageHide(() => { this.saveResume(true); if (this.current)
            this.current.removeMineOnUnload(); });
    }
    saveResume(closed = false) {
        const session = this.current;
        if (!session || session.practice || !session.hasPlayer(session.myId))
            return;
        const record = session.player(session.myId);
        this.resume.save(session.code, session.myId, record);
        CollectionSeatMemory.save(session.code, session.myId, record, closed);
    }
    forgetSeat() {
        this.resume.clear();
        CollectionSeatMemory.clear();
    }
    async resumeAfterReload() {
        const database = this.services.backend.database;
        if (!database || !this.resume.read())
            return;
        this.services.startView.showMessage("이어서 들어가는 중…");
        try {
            const code = await this.resume.rejoin(database, CollectionRules.ROOM_ROOT);
            this.services.startView.showMessage("");
            if (code)
                this.enterRoom(code, false);
            else
                this.forgetSeat();
        }
        catch (error) {
            this.services.startView.showMessage("");
            this.forgetSeat();
        }
    }
    session() {
        return this.current;
    }
    inRoom() {
        return !!this.current || this.random.inParty();
    }
    place() {
        const session = this.current;
        if (!session)
            return this.random.inParty() ? CollectionClassroomRoute.WAITING : CollectionClassroomRoute.LOBBY;
        return CollectionClassroomRoute.coded(session.status === "play" || session.status === "roundEnd" ? CollectionClassroomRoute.PLAYING : CollectionClassroomRoute.WAITING, session.code);
    }
    connectionLost() {
        if (this.current)
            this.exitToStart("연결이 끊겼어요");
    }
    isHost() {
        return !!this.current && this.current.isHost();
    }
    lookup(id) {
        const session = this.current;
        if (!session || !session.hasPlayer(id))
            return null;
        const record = session.player(id);
        return { nick: record.nick, slot: record.slot, ai: record.isAI };
    }
    tickVersus() {
        this.versus.update();
    }
    tickHost() {
        if (this.director)
            this.director.tick(this.services.runtime.game);
    }
    pushProfile() {
        if (this.random.flow)
            this.random.flow.updateMe();
        const session = this.current;
        if (!session || !session.hasPlayer(session.myId))
            return;
        session.pushProfile(this.services.profile.nick || session.player(session.myId).nick, this.services.profile.look);
    }
    playersChanged() {
        this.saveResume();
        this.services.lobbyPhase.refresh();
        const session = this.current;
        if (session && this.random.flow)
            this.random.flow.roomChanged(session.playingHumanCount(), session.isHost(), session.status === "lobby");
    }
    hostChanged() {
        this.services.lobbyPhase.refresh();
        if (this.current && (this.current.status === "roundEnd" || this.current.status === "final"))
            this.services.resultPhase.refresh();
        this.settleDepartures();
    }
    winsChanged() { this.services.lobbyPhase.refresh(); }
    statusChanged() {
        this.syncPhase();
        this.reportFinalToParty();
    }
    reportFinalToParty() {
        const session = this.current;
        if (session && session.status === "final")
            this.rates.reloadAfter(this.random.reportFinal(new TournamentScores(session.resultsRecord()), () => this.services.resultPhase.refresh()));
    }
    roundChanged() { this.syncPhase(); }
    closed(message) { this.exitToStart(message); }
    playerLeft(id) {
        this.scheduleDeparture(id);
    }
    resultsChanged() {
        const session = this.current;
        if (session && (session.status === "roundEnd" || session.status === "final"))
            this.services.resultPhase.refresh();
        this.reportFinalToParty();
    }
    settleDepartures() {
        const session = this.current;
        const round = this.services.runtime.round;
        if (!session || !round || !session.isHost() || session.status !== "play")
            return;
        round.roster.filter((id) => !session.hasPlayer(id)).forEach((id) => this.scheduleDeparture(id));
    }
    scheduleDeparture(id) {
        if (this.departing.has(id))
            return;
        this.departing.add(id);
        this.services.env.afterMs(CollectionFlow.DEPARTURE_GRACE_MS, () => {
            this.departing.delete(id);
            if (this.current && this.current.hasPlayer(id))
                return;
            this.services.runtime.playerDeparted(id);
        });
    }
    myRecord(slot, spectator) {
        const profile = this.services.profile;
        const record = Object.assign({ nick: PlayerProfile.cleanNick(profile.nick) || profile.nickOrDefault(), isAI: false, joinedAt: this.services.backend.clock.now(), slot, look: profile.look }, this.versus.seatExtra());
        if (spectator)
            record.spectator = true;
        return record;
    }
    setCreateBusy(busy) {
        this.services.startView.setCreateEnabled(!busy);
        this.services.practiceEntry.setEnabled(!busy);
        this.services.randomEntry.setEnabled(!busy);
    }
    async createParty() {
        const flow = this.random.flow;
        if (!flow)
            return;
        this.rates.loadOnce();
        this.setCreateBusy(true);
        this.services.startView.showMessage("");
        try {
            this.services.startView.showMessage(await flow.create());
        }
        catch (error) {
            this.services.startView.showMessage("랜덤 매칭 방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)");
        }
        this.setCreateBusy(false);
    }
    async enterTicketRoom(code, hosting) {
        if (!hosting) {
            const outcome = await this.services.directory.join(code, this.services.localId, (existing, spectator) => this.myRecord(spectator ? CollectionRules.SPECTATOR_SLOT : SlotAllocator.freeSlot(existing.values()), spectator)).catch(() => null);
            if (!outcome || !outcome.ok)
                return false;
        }
        this.enterRoom(code, false);
        this.services.screens.setMatched(true);
        return true;
    }
    leaveRoomQuietly() {
        this.forgetSeat();
        if (this.current)
            this.current.leave();
        this.current = null;
        this.director = null;
        this.services.runtime.dispose();
        this.services.hub.releaseAll();
        this.services.screens.setMatched(false);
    }
    async createRoom(practice) {
        const view = this.services.startView;
        if (!this.services.backend.isOnline())
            return;
        this.setCreateBusy(true);
        view.showMessage("");
        try {
            const code = await this.services.directory.create(this.services.localId, this.myRecord(0, false), practice, (taken) => this.random.codeTaken(taken));
            if (code)
                this.enterRoom(code, practice);
            else
                view.showMessage("방을 만들지 못했어요. 다시 눌러 주세요.");
        }
        catch (error) {
            view.showMessage("방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)");
        }
        this.setCreateBusy(false);
    }
    async joinRoom() {
        const view = this.services.startView;
        if (!this.services.backend.isOnline())
            return;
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
            if (outcome.ok)
                this.enterRoom(code, false);
            else
                view.showMessage(outcome.message);
        }
        catch (error) {
            view.setJoinEnabled(true);
            view.showMessage("방을 불러오지 못했어요.");
        }
    }
    enterRoom(code, practice) {
        this.services.runtime.dispose();
        const session = new CollectionSession(this.services.backend, this.services.env, code, this.services.localId, practice, this);
        this.current = session;
        this.director = new CollectionDirector(session, this.services.catalog, this.services.random);
        session.connect();
        this.resume.keepFresh(() => { this.saveResume(); return null; });
        this.services.lobbyView.showCode(code);
        const roomCodeTag = document.getElementById("hudRoomCode");
        if (roomCodeTag)
            roomCodeTag.textContent = practice ? "" : "방 코드 " + code;
        const joinInput = document.getElementById("joinCode");
        if (joinInput && !practice)
            joinInput.value = code;
        this.services.phases.goTo(practice ? this.services.practicePhase : this.services.lobbyPhase);
    }
    leaveRoom() {
        if (this.random.inParty() && this.random.flow) {
            this.random.flow.backToParty("");
            return;
        }
        this.forgetSeat();
        if (this.current)
            this.current.leave();
        this.returnToStart("");
    }
    exitToStart(message) {
        this.resume.clear();
        if (message !== CollectionSession.DROPPED_MESSAGE)
            CollectionSeatMemory.clear();
        if (this.current)
            this.current.silentClose();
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
    returnToStart(message) {
        this.current = null;
        this.director = null;
        this.services.runtime.dispose();
        this.services.hub.releaseAll();
        this.services.phases.goTo(this.services.startPhase);
        this.services.startView.showMessage(message);
    }
    syncPhase() {
        if (this.current)
            this.statusHandlers[this.current.status]();
    }
    openLobby() {
        this.services.runtime.dispose();
        const practice = !!this.current && this.current.practice;
        this.services.phases.goTo(practice ? this.services.practicePhase : this.services.lobbyPhase);
    }
    openRound() {
        const session = this.current;
        const round = session ? session.round : null;
        if (!session || !round || this.services.runtime.isRoundStarted(round.startAt))
            return;
        const participants = [];
        const looks = new Map();
        const seats = CollectionSeatNumbers.unique(round.roster.map((id, index) => (session.hasPlayer(id) ? session.player(id).slot || 0 : index)));
        round.roster.forEach((id, index) => {
            const record = session.hasPlayer(id) ? session.player(id) : null;
            participants.push({ id, nick: record ? record.nick || "?" : "?", ai: !!(record && (record.ai || record.isAI)), slot: seats[index] });
            looks.set(id, record ? record.look : CharacterLooks.createDefault());
        });
        if (this.services.runtime.begin(round, participants, looks, session))
            this.services.phases.goTo(this.services.playPhase);
    }
}
CollectionFlow.DEPARTURE_GRACE_MS = 15000;
