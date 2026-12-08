"use strict";
class ChessClassroomRoute {
    constructor(view) {
        this.view = view;
        this.shownPlace = ChessClassroomRoute.LOBBY;
    }
    static coded(label, code) {
        return label + "(코드 " + code + ")";
    }
    static roomKeys(database, root) {
        if (database instanceof LanSplitDatabase && database.isLocal(root))
            return database.local.childKeys(root);
        return null;
    }
    static guardReadsNotice() {
        const guard = document.querySelector("script[data-lan]");
        return !guard || guard.hasAttribute("data-game");
    }
    open(backend) {
        const remote = backend.database;
        if (!remote || typeof LanClassroom === "undefined" || !ChessClassroomRoute.guardReadsNotice())
            return Promise.resolve();
        return new Promise((done) => {
            LanClassroom.shared().open(remote, {
                routes: ChessClassroomRoute.ROUTES,
                place: ChessClassroomRoute.LOBBY,
                busy: () => this.view.inRoom() || this.view.inParty(),
                lost: () => this.view.connectionLost()
            }, (database) => {
                if (LanClassroom.shared().usingClassroom()) {
                    backend.useDatabase(database, (root) => ChessClassroomRoute.roomKeys(database, root));
                    setInterval(() => this.followPlace(), ChessClassroomRoute.PLACE_MS);
                }
                done();
            });
        });
    }
    place() {
        if (!this.view.inRoom())
            return ChessClassroomRoute.LOBBY;
        const label = this.view.playing() ? ChessClassroomRoute.PLAYING : ChessClassroomRoute.WAITING;
        return ChessClassroomRoute.coded(label, this.view.code());
    }
    followPlace() {
        const place = this.place();
        if (place === this.shownPlace)
            return;
        this.shownPlace = place;
        LanClassroom.shared().setPlace(place);
    }
}
ChessClassroomRoute.ROUTES = "games/43.arena-chess/lan-routes.json";
ChessClassroomRoute.LOBBY = "로비";
ChessClassroomRoute.WAITING = "대기방";
ChessClassroomRoute.PLAYING = "게임중";
ChessClassroomRoute.PLACE_MS = 1000;
