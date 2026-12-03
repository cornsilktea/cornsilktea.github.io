"use strict";
class SnNetPace {
    static sendMs() {
        const classroom = typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom();
        return classroom ? SnNetPace.CLASSROOM_SEND_MS : SnNetPace.FIREBASE_SEND_MS;
    }
}
SnNetPace.FIREBASE_SEND_MS = 100;
SnNetPace.CLASSROOM_SEND_MS = 50;
class SnClassroomRoute {
    constructor(view) {
        this.view = view;
        this.shownPlace = SnClassroomRoute.LOBBY;
    }
    static coded(label, code) {
        return label + "(코드 " + code + ")";
    }
    static roomKeys(database, root) {
        if (database instanceof LanSplitDatabase && database.isLocal(root))
            return database.local.childKeys(root);
        return null;
    }
    open(backend) {
        const remote = backend.database;
        if (!remote)
            return Promise.resolve();
        return new Promise((done) => {
            LanClassroom.shared().open(remote, {
                routes: SnClassroomRoute.ROUTES,
                place: SnClassroomRoute.LOBBY,
                busy: () => this.view.inRoom(),
                lost: () => this.view.connectionLost()
            }, (database) => {
                if (LanClassroom.shared().usingClassroom()) {
                    backend.useDatabase(database, (root) => SnClassroomRoute.roomKeys(database, root));
                    setInterval(() => this.followPlace(), SnClassroomRoute.PLACE_MS);
                }
                done();
            });
        });
    }
    place() {
        if (!this.view.inRoom())
            return SnClassroomRoute.LOBBY;
        const label = this.view.racing() ? SnClassroomRoute.PLAYING : SnClassroomRoute.WAITING;
        return SnClassroomRoute.coded(label, this.view.code());
    }
    followPlace() {
        const place = this.place();
        if (place === this.shownPlace)
            return;
        this.shownPlace = place;
        LanClassroom.shared().setPlace(place);
    }
}
SnClassroomRoute.ROUTES = "games/38.snow-royale/lan-routes.json";
SnClassroomRoute.LOBBY = "로비";
SnClassroomRoute.WAITING = "대기방";
SnClassroomRoute.PLAYING = "게임중";
SnClassroomRoute.PLACE_MS = 1000;
