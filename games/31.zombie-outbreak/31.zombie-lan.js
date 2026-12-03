"use strict";
class ZombieNetPace {
    static classroom() {
        return typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom();
    }
    static sendMs() {
        return ZombieNetPace.classroom() ? ZombieNetPace.CLASSROOM_SEND_MS : ZombieNetPace.FIREBASE_SEND_MS;
    }
    static botSendMs() {
        return ZombieNetPace.classroom() ? ZombieNetPace.CLASSROOM_BOT_SEND_MS : ZombieNetPace.FIREBASE_BOT_SEND_MS;
    }
    static lerpMs() {
        return ZombieNetPace.classroom() ? ZombieNetPace.CLASSROOM_LERP_MS : ZombieNetPace.FIREBASE_LERP_MS;
    }
}
ZombieNetPace.FIREBASE_SEND_MS = 100;
ZombieNetPace.CLASSROOM_SEND_MS = 50;
ZombieNetPace.FIREBASE_BOT_SEND_MS = 143;
ZombieNetPace.CLASSROOM_BOT_SEND_MS = 50;
ZombieNetPace.FIREBASE_LERP_MS = 100;
ZombieNetPace.CLASSROOM_LERP_MS = 75;
class ZombieClassroomRoute {
    constructor(view) {
        this.view = view;
        this.shownPlace = ZombieClassroomRoute.LOBBY;
    }
    static coded(label, code) {
        return label + "(코드 " + code + ")";
    }
    static roomKeys(database, root) {
        if (database instanceof LanSplitDatabase && database.isLocal(root))
            return database.local.childKeys(root);
        return null;
    }
    open(remote, ready) {
        LanClassroom.shared().open(remote, {
            routes: ZombieClassroomRoute.ROUTES,
            place: ZombieClassroomRoute.LOBBY,
            busy: () => this.view.inRoom(),
            lost: () => this.view.connectionLost()
        }, (database) => {
            if (LanClassroom.shared().usingClassroom())
                setInterval(() => this.followPlace(), ZombieClassroomRoute.PLACE_MS);
            ready(database);
        });
    }
    place() {
        if (!this.view.inRoom())
            return ZombieClassroomRoute.LOBBY;
        const label = this.view.racing() ? ZombieClassroomRoute.PLAYING : ZombieClassroomRoute.WAITING;
        return ZombieClassroomRoute.coded(label, this.view.code());
    }
    followPlace() {
        const place = this.place();
        if (place === this.shownPlace)
            return;
        this.shownPlace = place;
        LanClassroom.shared().setPlace(place);
    }
}
ZombieClassroomRoute.ROUTES = "games/31.zombie-outbreak/lan-routes.json";
ZombieClassroomRoute.LOBBY = "로비";
ZombieClassroomRoute.WAITING = "대기방";
ZombieClassroomRoute.PLAYING = "게임중";
ZombieClassroomRoute.PLACE_MS = 1000;
