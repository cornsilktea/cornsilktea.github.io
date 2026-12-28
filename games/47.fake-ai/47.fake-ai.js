"use strict";
class FaLobbyView {
    static humans(session, plan) {
        return plan.humanSeats(session.players).filter((id) => !!id);
    }
    render(session, plan) {
        const host = session.isHost(), seats = plan.humanSeats(session.players), count = FaLobbyView.humans(session, plan).length;
        FaDom.text(FaDom.el("lobbyCode"), session.code);
        FaDom.html(FaDom.el("lobbySeats"), seats.map((id) => {
            const record = id ? session.players.get(id) : null;
            return "<div class=\"seat" + (record ? " taken" : "") + (id === session.myId ? " mine" : "") + "\">" + (record ? FaDom.esc(record.nick) + (id === session.hostId ? " 👑" : "") : "<span class=\"empty\">AI</span>") + "</div>";
        }).join(""));
        const watchers = plan.spectators(session.players).map((id) => FaDom.esc(session.players.get(id).nick));
        FaDom.html(FaDom.el("lobbySpectators"), watchers.length ? "관전: " + watchers.join(", ") : "");
        FaDom.show(FaDom.el("btnStart"), host);
        FaDom.el("btnStart").disabled = count < 1;
        FaDom.text(FaDom.el("btnSeatMode"), session.isSpectator() ? "선수로 참가" : "관전하기");
        FaDom.text(FaDom.el("lobbyHint"), "학생 " + count + "명" + (host ? "" : " · 방장이 시작하면 시작해요."));
    }
}
class FaGame {
    constructor(libs, gauge) {
        this.libs = libs;
        this.gauge = gauge;
        this.touch = matchMedia("(pointer: coarse)").matches;
        this.backend = new RkBackend();
        this.directory = new RkDirectory(this.backend, FaRoomRules.RULES);
        this.seatPlan = new RkSeatPlan(FaRoomRules.RULES);
        this.myId = RkReloadResume.identity(FaRoomRules.RULES);
        this.account = new FaAccount();
        this.turns = new FaTurnMemory(this.account);
        this.lobby = new FaLobbyView();
        this.curtain = new FaVersusCurtain(FaDom.el("versusCurtain"), {
            phase: () => (!this.session ? "none" : this.session.status === "lobby" ? "lobby" : "playing"),
            ticket: () => this.inRandomMatch(),
            castAt: () => { const cast = this.session ? this.session.value("cast") : null; return cast ? cast.at : 0; },
            lineup: () => this.lineup(),
            now: () => this.backend.now()
        });
        this.classroom = new FaClassroomRoute({
            inRoom: () => !!this.session,
            playing: () => !!this.session && this.session.status === "playing",
            code: () => (this.session ? this.session.code : ""),
            connectionLost: () => { if (this.session)
                this.exitToStart("연결이 끊겼어요."); }
        });
        this.stage = null;
        this.profile = null;
        this.editor = null;
        this.backdrop = null;
        this.session = null;
        this.runner = null;
        this.practice = null;
        this.flow = null;
        this.holding = false;
        this.matchId = 0;
        this.reported = 0;
        this.startTimer = 0;
        this.lastMs = 0;
        this.leaveAskedAt = -1;
        this.start().catch((error) => this.gauge.fail("불러오지 못했어요: " + LoadGauge.describe(error)));
    }
    async start() {
        const assets = new CharacterAssets(this.libs), library = new FaModelLibrary(this.libs);
        assets.onProgress = (progress) => this.gauge.count("characters", progress);
        await assets.load();
        await library.load(new LoadCounter((counter) => this.gauge.count("models", counter)));
        await this.gauge.phase("factory");
        const factory = new CharacterModelFactory(this.libs, assets), map = new FaMap(), clips = new Map(assets.clips);
        library.clips.forEach((clip, name) => clips.set(name, clip));
        const world = new FaWorldView(this.libs, FaDom.el("view"), this.touch, { library, bake: new FaRobotBake(this.libs, library), factory, clips }, map);
        const input = new FaInput(), hud = new FaHud(() => this.press(true), () => this.press(false));
        this.stage = { world, hud, input, field: { map, navigator: new FaNavigator(map) } };
        this.backdrop = new FaMenuBackdrop(world, this.stage.field);
        input.keyboard.onBig = () => this.press(true);
        input.keyboard.onSmall = () => this.press(false);
        input.keyboard.onSide = (step) => { if (this.runner)
            this.runner.side(step); };
        this.profile = new PlayerProfile();
        this.editor = new ProfileEditor(this.libs, factory, assets, this.profile);
        this.editor.onChange(() => this.pushProfile());
        FoldCard.bindAll(document);
        this.bindMenus();
        document.body.classList.toggle("touch", this.touch);
        await this.classroom.open(this.backend);
        this.gauge.finish();
        window.addEventListener("pagehide", () => { if (this.session)
            this.session.removeMineOnUnload(); });
        this.showScreen("start");
        this.updateStartButtons();
        RkReloadResume.resumeInto(this.backend, FaRoomRules.RULES, (code) => this.enterRoom(code, false));
        this.lastMs = performance.now();
        requestAnimationFrame((ms) => this.frame(ms));
        window.setInterval(() => { const now = performance.now(); if (now - this.lastMs > FaGame.STALL_MS)
            this.step(now); }, FaGame.WATCHDOG_MS);
    }
    bindMenus() {
        const on = (id, fn) => FaDom.el(id).addEventListener("click", fn);
        this.account.bind();
        on("btnCreate", () => this.createRoom());
        on("btnRandom", () => this.createParty());
        on("btnJoin", () => this.joinRoom());
        FaDom.el("joinCode").addEventListener("keydown", (e) => { if (e.key === "Enter")
            this.joinRoom(); });
        on("btnPracticeAgent", () => this.startPractice("agent"));
        on("btnPracticeDetective", () => this.startPractice("detective"));
        on("btnStart", () => this.startMatch());
        on("btnSeatMode", () => this.toggleSeatMode());
        on("btnLeave", () => this.leaveRoom(""));
        on("btnAgain", () => this.afterResult());
        on("btnResultLeave", () => this.leaveRoom(""));
        on("btnGameLeave", () => this.askLeave());
        on("btnMute", () => { if (this.stage)
            FaDom.text(FaDom.el("btnMute"), this.stage.hud.sound.toggle() ? "🔇" : "🔊"); });
    }
    press(big) { if (this.runner) {
        if (big)
            this.runner.big();
        else
            this.runner.small();
    } }
    showScreen(name) {
        this.resetLeave();
        FaDom.show(FaDom.el("startScreen"), name === "start");
        FaDom.show(FaDom.el("lobbyScreen"), name === "lobby");
        FaDom.show(FaDom.el("partyScreen"), name === "party");
        ["touchZone", "btnGameLeave", "btnMute"].forEach((id) => FaDom.show(FaDom.el(id), name === "game"));
        const editor = this.editor;
        if (!editor)
            return;
        if (name === "game") {
            editor.setActive(false);
            return;
        }
        editor.mount(FaDom.el(name === "start" ? "profileHost" : name === "party" ? "partyProfileHost" : "lobbyProfileHost"));
        editor.setActive(true);
    }
    startMessage(text) { FaDom.text(FaDom.el("startMsg"), text); }
    updateStartButtons() {
        const ok = !!this.backend.database;
        ["btnCreate", "btnRandom", "btnJoin"].forEach((id) => { FaDom.el(id).disabled = !ok; });
        if (!ok)
            this.startMessage("온라인 연결을 할 수 없어요. 연습은 할 수 있어요.");
    }
    pushProfile() {
        const profile = this.profile;
        if (this.session && profile)
            this.session.pushProfile({ nick: profile.nickOrDefault(), look: profile.look });
        if (this.flow)
            this.flow.updateMe();
    }
    myRecord() {
        const profile = this.profile, card = this.turns.card();
        const record = { nick: profile.nickOrDefault(), isBot: false, joinedAt: this.backend.now(), slot: 0, look: profile.look, spectator: false, gap: this.turns.gap() };
        if (card)
            record.vs = card;
        return record;
    }
    randomFlow() {
        if (!this.flow) {
            this.flow = FaRandomSetup.create(this.backend, this.directory, this.myId, new AccountStatsOpener(() => this.account.openStats(), this.account.pendingGuard(() => (this.inRandomMatch() ? this.leaveReport() : null))), {
                myRecord: () => this.myRecord(),
                enterTicketRoom: (code, hosting) => this.enterTicketRoom(code, hosting),
                leaveRoomQuietly: () => this.closeRoom(true),
                startMatch: () => this.startMatch(),
                showParty: () => { this.showScreen("party"); if (this.flow)
                    this.flow.render(); },
                showStart: (message) => { this.showScreen("start"); this.updateStartButtons(); this.startMessage(message); },
                presentIds: () => (this.session ? RkMatchHooks.humanIds(this.session.players) : [])
            });
        }
        return this.flow;
    }
    inRandomMatch() { return !!this.flow && !!this.flow.ticket(); }
    inParty() { return !!this.flow && this.flow.inParty(); }
    async createParty() {
        if (!this.backend.database)
            return;
        this.startMessage("");
        try {
            await this.turns.load();
            this.startMessage(await this.randomFlow().create());
        }
        catch (error) {
            this.startMessage("랜덤 매칭 방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)");
        }
    }
    async enterTicketRoom(code, hosting) {
        if (!hosting) {
            const outcome = await this.directory.join(code, this.myId, this.myRecord(), false, true).catch(() => null);
            if (!outcome || !outcome.ok)
                return false;
        }
        this.enterRoom(code, hosting);
        FaDom.el("lobbyScreen").classList.add("matched");
        return true;
    }
    async createRoom() {
        if (!this.backend.database)
            return;
        this.startMessage("");
        try {
            await this.turns.load();
            const code = await this.directory.create(this.myId, this.myRecord(), {}, (taken) => this.randomFlow().codeTaken(taken));
            if (code)
                this.enterRoom(code, true);
            else
                this.startMessage("방을 만들지 못했어요. 다시 눌러 주세요.");
        }
        catch (error) {
            this.startMessage("방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)");
        }
    }
    async joinRoom() {
        if (!this.backend.database)
            return;
        const code = FaDom.el("joinCode").value.replace(/\D/g, "");
        if (code.length !== 5) {
            this.startMessage("방 코드 5자리를 입력해 주세요.");
            return;
        }
        this.startMessage("");
        try {
            await this.turns.load();
            const party = await this.randomFlow().tryJoin(code);
            if (party.handled) {
                this.startMessage(party.message);
                return;
            }
            const outcome = await this.directory.join(code, this.myId, this.myRecord(), false);
            if (outcome.ok) {
                this.enterRoom(code, false);
                FaDom.text(FaDom.el("lobbyNotice"), outcome.message);
            }
            else
                this.startMessage(outcome.message);
        }
        catch (error) {
            this.startMessage("방을 불러오지 못했어요.");
        }
    }
    enterRoom(code, hosting) {
        this.stopRunner();
        this.practice = null;
        this.matchId = 0;
        FaDom.text(FaDom.el("hudRoomCode"), "방 코드 " + code);
        FaDom.el("joinCode").value = code;
        FaDom.text(FaDom.el("lobbyNotice"), "");
        const session = new RkSession(this.backend, FaRoomRules.RULES, code, this.myId, hosting, FaRoomRules.VALUES);
        this.session = session;
        session.onChange = (kind) => this.onSessionChange(kind);
        session.onRemoteState = (id, raw) => { if (this.runner)
            this.runner.receiveState(id, raw); };
        session.onPress = (id, record) => { if (this.runner)
            this.runner.receivePress(id, record); };
        session.onClosed = (message) => this.exitToStart(message);
        session.connect();
        this.showScreen("lobby");
        this.lobby.render(session, this.seatPlan);
        this.curtain.sync();
    }
    onSessionChange(kind) {
        const session = this.session;
        if (!session)
            return;
        if (!this.runner && kind !== "log")
            this.lobby.render(session, this.seatPlan);
        if (kind === "log" && this.runner)
            this.runner.sync(FaRoomRules.events(session.value("log"), this.runner.record.id));
        if (kind !== "log")
            this.syncPhase();
        if (kind === "host")
            this.refreshAgain();
        const flow = this.flow;
        if (flow && (kind === "players" || kind === "host" || kind === "status"))
            flow.roomChanged(FaLobbyView.humans(session, this.seatPlan).length, session.isHost(), session.status === "lobby");
        if (flow && kind === "match")
            flow.armMatch();
        if (kind !== "log")
            this.curtain.sync();
    }
    syncPhase() {
        const session = this.session, stage = this.stage;
        if (!session || !stage)
            return;
        if (session.status === "lobby") {
            if (this.runner && this.runner.ended) {
                this.holding = true;
                FaDom.show(FaDom.el("btnAgain"), true);
                return;
            }
            if (!this.runner)
                return;
            this.stopRunner();
            this.matchId = 0;
            this.showScreen("lobby");
            this.lobby.render(session, this.seatPlan);
            return;
        }
        const raw = session.value("match"), me = session.me();
        if (!raw || !me || raw.id === this.matchId)
            return;
        const record = { id: raw.id, seed: raw.seed, startAt: raw.startAt, seats: FaRoomRules.seats(raw.seats) };
        if (record.seats.length < FaBalance.SEATS)
            return;
        this.stopRunner();
        if (this.backdrop)
            this.backdrop.stop();
        this.matchId = record.id;
        this.holding = false;
        const mySeat = record.seats.findIndex((seat) => seat.id === this.myId);
        this.launch(record, new FaRoomLink(session, this.backend, record, mySeat));
        const runner = this.runner;
        runner.sync(FaRoomRules.events(session.value("log"), record.id));
        session.replayStates();
        if (mySeat >= 0 && !runner.ended)
            this.countTurn(session, record.id, FaBalance.roleOf(mySeat));
        this.refreshAgain();
        const matched = this.inRandomMatch();
        FaDom.text(FaDom.el("btnAgain"), "대기실로");
        FaDom.text(FaDom.el("btnResultLeave"), matched ? "랜덤 매칭 대기실로" : "방 나가기");
    }
    refreshAgain() {
        if (this.session && this.runner && !this.holding)
            FaDom.show(FaDom.el("btnAgain"), this.session.isHost() && !this.inRandomMatch());
    }
    countTurn(session, matchId, role) {
        this.turns.alreadyCounted(matchId);
        if (this.turns.played(matchId, role))
            session.ref.child("players/" + this.myId).update({ gap: this.turns.gap() });
    }
    launch(record, link) {
        const stage = this.stage;
        this.showScreen("game");
        this.runner = new FaRunner(stage, record, link, record.seats.map((seat) => CharacterLooks.clean(seat.look)));
        this.runner.onEnd = () => this.matchEnded();
    }
    stopRunner() { if (this.runner) {
        this.runner.dispose();
        this.runner = null;
    } this.holding = false; }
    matchKey(session, record) {
        const ticket = this.flow ? this.flow.ticket() : null;
        return ticket ? ticket.matchId : session.code + "_" + record.id + "_" + record.seed;
    }
    matchEnded() {
        const session = this.session, runner = this.runner;
        if (!session || !runner || this.reported === runner.record.id)
            return;
        if (session.isHost())
            session.ref.update({ status: "ended" });
        if (runner.mySeat < 0)
            return;
        this.reported = runner.record.id;
        const report = FaReportBuilder.of(this.matchKey(session, runner.record), runner.match, runner.mySeat, 1, false, this.inRandomMatch(), runner.match.endedAt);
        this.account.record(report);
        this.turns.note(report);
        const flow = this.flow;
        if (!flow || !flow.ticket())
            return;
        const show = () => { runner.streak = flow.endHint(); FaDom.text(FaDom.el("resultStreak"), runner.streak); };
        show();
        flow.matchEnded({ result: new FaAccountPlan(report).win ? "win" : "lose" }, show);
    }
    lineup() {
        const session = this.session;
        if (!session)
            return null;
        const cast = session.value("cast"), seats = cast ? FaRoomRules.seats(cast.seats) : [], ticket = this.flow ? this.flow.ticket() : null;
        if (seats.length === FaBalance.SEATS)
            return FaVersusBuilder.fromCast(seats, session.players, this.myId);
        return FaVersusBuilder.waiting((ticket && ticket.rivalIds) || {}, session.players, this.myId);
    }
    startMatch() {
        const session = this.session;
        if (!session || !session.isHost() || session.status !== "lobby" || this.startTimer)
            return;
        const ids = FaLobbyView.humans(session, this.seatPlan);
        if (!ids.length)
            return;
        const seed = Math.floor(Math.random() * 4294967295);
        const people = ids.map((id) => { const record = session.players.get(id); return { id, nick: record.nick, bot: false, look: record.look, gap: Number(record.gap) || 0 }; });
        const detectives = FaDetectiveTurn.pick(people.map((one) => ({ id: one.id, gap: one.gap })), seed);
        const seats = FaRoster.build(people.map((one) => ({ id: one.id, nick: one.nick, bot: false, look: one.look })), detectives);
        seats.forEach((seat) => { if (seat.bot)
            seat.look = CharacterLooks.random(); });
        const cast = { at: this.backend.now(), seed, seats };
        session.ref.update(Object.assign({}, FaRoomRules.CLEAN, { cast }));
        this.startTimer = window.setTimeout(() => {
            this.startTimer = 0;
            if (this.session !== session || !session.isHost() || session.status !== "lobby")
                return;
            const match = { id: 1 + Math.floor(Math.random() * 1e9), seed, startAt: this.backend.now() + FaBalance.INTRO_SECONDS * 1000, seats };
            session.ref.update(Object.assign({}, FaRoomRules.CLEAN, { match, status: "playing" }));
        }, FaVersusCurtain.SHOW_MS);
    }
    startPractice(role) {
        const profile = this.profile, me = { id: this.myId, nick: profile.nickOrDefault(), bot: false, look: profile.look };
        this.stopRunner();
        if (this.backdrop)
            this.backdrop.stop();
        this.practice = role;
        const seats = FaRoster.build([me], role === "detective" ? [me.id] : []);
        seats.forEach((seat) => { if (seat.bot)
            seat.look = CharacterLooks.random(); });
        FaDom.text(FaDom.el("hudRoomCode"), "");
        this.launch({ id: 1 + Math.floor(Math.random() * 1e9), seed: Math.floor(Math.random() * 4294967295), startAt: 0, seats }, new FaPracticeLink(seats.indexOf(me)));
        FaDom.show(FaDom.el("btnAgain"), true);
        FaDom.text(FaDom.el("btnAgain"), "다시 하기");
        FaDom.text(FaDom.el("btnResultLeave"), "나가기");
    }
    afterResult() {
        if (this.practice) {
            this.startPractice(this.practice);
            return;
        }
        const session = this.session;
        if (!session)
            return;
        if (this.holding) {
            this.stopRunner();
            this.matchId = 0;
            this.showScreen("lobby");
            this.lobby.render(session, this.seatPlan);
            return;
        }
        if (!session.isHost())
            return;
        this.stopRunner();
        this.matchId = 0;
        this.showScreen("lobby");
        session.ref.update(Object.assign({}, FaRoomRules.CLEAN, { status: "lobby" }));
    }
    toggleSeatMode() {
        const session = this.session;
        if (!session || session.status !== "lobby")
            return;
        const mine = session.ref.child("players/" + session.myId);
        if (!session.isSpectator()) {
            if (this.seatPlan.spectators(session.players).length < FaRoomRules.SPECTATORS)
                mine.update({ slot: FaRoomRules.SPECTATOR_SLOT, spectator: true });
            return;
        }
        const seat = this.seatPlan.freeSeat(session.players);
        if (seat >= 0)
            mine.update({ slot: seat, spectator: false });
    }
    progress() {
        const runner = this.runner;
        return runner && this.session && !runner.ended ? MkForfeit.clamp(runner.link.time() / FaBalance.MATCH_SECONDS) : 0;
    }
    forfeits() {
        const runner = this.runner;
        return !!this.session && !!runner && !runner.ended && runner.mySeat >= 0 && (this.inRandomMatch() || this.progress() >= AccountForfeit.AT);
    }
    leaveReport() {
        const session = this.session, runner = this.runner;
        if (!session || !runner || !this.forfeits())
            return null;
        return FaReportBuilder.of(this.matchKey(session, runner.record), runner.match, runner.mySeat, AccountForfeit.progressOnLeave(this.inRandomMatch(), this.progress()), true, this.inRandomMatch(), Math.max(0, runner.link.time()));
    }
    askLeave() {
        const button = FaDom.el("btnGameLeave"), now = performance.now();
        if (this.leaveAskedAt >= 0 && now - this.leaveAskedAt < FaGame.LEAVE_CONFIRM_MS) {
            const report = this.leaveReport();
            this.resetLeave();
            if (report) {
                this.account.record(report);
                this.turns.note(report);
            }
            if (this.flow)
                this.flow.forfeitIfLate(this.progress());
            this.leaveRoom("");
            return;
        }
        this.leaveAskedAt = now;
        button.classList.add("confirm");
        FaDom.text(button, this.forfeits() ? MkForfeit.TAP_AGAIN : "한 번 더 누르면 나가요");
        window.setTimeout(() => { if (performance.now() - this.leaveAskedAt >= FaGame.LEAVE_CONFIRM_MS - 50)
            this.resetLeave(); }, FaGame.LEAVE_CONFIRM_MS);
    }
    resetLeave() {
        this.leaveAskedAt = -1;
        FaDom.el("btnGameLeave").classList.remove("confirm");
        FaDom.text(FaDom.el("btnGameLeave"), "나가기");
    }
    leaveRoom(message) {
        if (this.practice) {
            this.practice = null;
            this.stopRunner();
            this.showScreen("start");
            this.updateStartButtons();
            return;
        }
        if (this.inParty()) {
            this.flow.backToParty(message);
            return;
        }
        this.closeRoom(true);
        this.exitToStart(message);
    }
    closeRoom(leave) {
        window.clearTimeout(this.startTimer);
        this.startTimer = 0;
        if (this.session) {
            if (leave)
                this.session.leave();
            else
                this.session.silentClose();
        }
        this.session = null;
        this.stopRunner();
        this.matchId = 0;
        FaDom.el("lobbyScreen").classList.remove("matched");
        this.curtain.sync();
    }
    exitToStart(message) {
        this.closeRoom(false);
        if (this.inParty()) {
            this.flow.backToParty(message);
            return;
        }
        this.showScreen("start");
        this.updateStartButtons();
        this.startMessage(message);
    }
    frame(ms) {
        requestAnimationFrame((next) => this.frame(next));
        this.step(ms);
    }
    step(ms) {
        const dt = Math.min(0.1, Math.max(0, (ms - this.lastMs) / 1000));
        this.lastMs = ms;
        if (this.runner)
            this.runner.frame(dt);
        else if (this.backdrop)
            this.backdrop.frame(dt);
    }
}
FaGame.STALL_MS = 250;
FaGame.WATCHDOG_MS = 100;
FaGame.LEAVE_CONFIRM_MS = 3000;
class FaRandomSetup {
    static create(backend, directory, myId, stats, port) {
        return RkRandomSetup.create({
            backend, directory, myId, port,
            rules: FaRoomRules.RULES,
            options: {
                gameRoot: "fakeai",
                queue: "fakeai",
                clientVersion: AutoRefresh.buildNumber(),
                partyLimit: 1,
                matcher: new MkBalancedRoomMatcher(1, FaBalance.SEATS, FaRandomSetup.MIN_PEOPLE, FaRandomSetup.WAIT_MS),
                intro: "매칭 시작을 누르면 다른 학생들과 만나요. 모자란 자리는 AI가 채워요.",
                allowBots: false,
                aiFallbackMs: FaRandomSetup.AI_MS,
                stats,
                solo: true
            },
            assign: (plan) => MkSeatAssign.bySide(plan, 1),
            screen: FaDom.el("partyScreen"),
            mount: FaDom.el("partyMount")
        });
    }
}
FaRandomSetup.MIN_PEOPLE = 4;
FaRandomSetup.AI_MS = 75000;
FaRandomSetup.WAIT_MS = { 4: 30000, 5: 25000, 6: 20000, 7: 12000, 8: 4000, 9: 12000, 10: 8000 };
class FaLoading {
    static gauge() { return new LoadGauge({ title: "로봇 공장 준비 중", phases: FaLoading.PHASES }); }
}
FaLoading.PHASES = {
    library: { at: 0.06, text: "그래픽 라이브러리 받는 중…" },
    characters: { at: 0.1, span: 0.4, text: "감별사 부르는 중…" },
    models: { at: 0.5, span: 0.35, text: "로봇 부품 받는 중…" },
    factory: { at: 0.9, text: "로봇 공장 돌리는 중…" },
};
class FaBoot {
    constructor(importer) {
        const gauge = FaLoading.gauge();
        this.three = new ThreeBoot(gauge, "library", importer, (libs) => new FaGame(libs, gauge));
    }
    get game() { return this.three.started; }
}
