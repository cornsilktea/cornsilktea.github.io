"use strict";
class PhRoomRules {
    static events(raw, matchId) {
        const book = raw && typeof raw === "object" ? raw[PhRoomPaths.log(matchId)] : null, list = [];
        if (!book)
            return list;
        for (let k = 0; book[k]; k++)
            list.push(book[k]);
        return list;
    }
    static seats(raw) {
        if (!raw || typeof raw !== "object")
            return [];
        const source = raw;
        return Array.from({ length: PhBalance.SEATS }, (_, k) => source[k]).filter((seat) => !!seat).map((seat) => ({ id: String(seat.id), nick: String(seat.nick || ""), bot: !!seat.bot, look: seat.look ? CharacterLooks.clean(seat.look) : null }));
    }
}
PhRoomRules.SPECTATORS = 3;
PhRoomRules.SPECTATOR_SLOT = 8;
PhRoomRules.RULES = { root: PhRoomPaths.ROOMS, seatCount: PhBalance.SEATS, spectatorSlot: PhRoomRules.SPECTATOR_SLOT, spectatorLimit: PhRoomRules.SPECTATORS };
PhRoomRules.VALUES = ["match", "log", "cast", "assign"];
PhRoomRules.CLEAN = { match: null, log: null, cast: null, st: null, in: null };
class PhRoomLink {
    constructor(session, backend, match, mySeat) {
        this.session = session;
        this.backend = backend;
        this.match = match;
        this.mySeat = mySeat;
        this.pressCount = Date.now();
    }
    get host() { return this.session.isHost() && this.session.values.has("log"); }
    time() { return (this.backend.now() - this.match.startAt) / 1000; }
    sendEvent(index, event) { this.session.ref.child("log/" + PhRoomPaths.log(this.match.id) + "/" + index).set(event); }
    sendPress(press) { this.pressCount++; this.session.writePress({ m: this.match.id, n: this.pressCount, p: press }); }
    sendState(raw) { this.session.writeState(raw); }
    sendDriven(seat, raw) { this.session.ref.child("st/" + PhRoomPaths.driven(seat)).set(raw); }
}
class PhClassroomRoute {
    constructor(view) {
        this.view = view;
        this.shownPlace = PhClassroomRoute.LOBBY;
    }
    static pace() { return typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom() ? PhTiming.CLASSROOM : PhTiming.INTERNET; }
    static roomKeys(database, root) { return database instanceof LanSplitDatabase && database.isLocal(root) ? database.local.childKeys(root) : null; }
    open(backend) {
        const remote = backend.database;
        if (!remote)
            return Promise.resolve();
        return new Promise((done) => {
            LanClassroom.shared().open(remote, {
                routes: PhRoomPaths.ROUTES,
                place: PhClassroomRoute.LOBBY,
                busy: () => this.view.inRoom(),
                lost: () => this.view.connectionLost()
            }, (database) => {
                if (LanClassroom.shared().usingClassroom()) {
                    backend.useDatabase(database, (root) => PhClassroomRoute.roomKeys(database, root));
                    setInterval(() => this.followPlace(), PhClassroomRoute.PLACE_MS);
                }
                done();
            });
        });
    }
    place() { return this.view.inRoom() ? (this.view.playing() ? PhClassroomRoute.PLAYING : PhClassroomRoute.WAITING) + "(코드 " + this.view.code() + ")" : PhClassroomRoute.LOBBY; }
    followPlace() {
        const place = this.place();
        if (place === this.shownPlace)
            return;
        this.shownPlace = place;
        LanClassroom.shared().setPlace(place);
    }
}
PhClassroomRoute.LOBBY = "로비";
PhClassroomRoute.WAITING = "대기방";
PhClassroomRoute.PLAYING = "게임중";
PhClassroomRoute.PLACE_MS = 1000;
