"use strict";
class HordeNetPace {
    static classroom() {
        return typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom();
    }
    static sendMs() {
        return HordeNetPace.classroom() ? HordeNetPace.CLASSROOM_SEND_MS : HordeNetPace.FIREBASE_SEND_MS;
    }
    static botSendMs() {
        return HordeNetPace.classroom() ? HordeNetPace.CLASSROOM_BOT_SEND_MS : HordeNetPace.FIREBASE_BOT_SEND_MS;
    }
    static lerpMs() {
        return HordeNetPace.classroom() ? HordeNetPace.CLASSROOM_LERP_MS : HordeNetPace.FIREBASE_LERP_MS;
    }
}
HordeNetPace.FIREBASE_SEND_MS = 100;
HordeNetPace.CLASSROOM_SEND_MS = 50;
HordeNetPace.FIREBASE_BOT_SEND_MS = 143;
HordeNetPace.CLASSROOM_BOT_SEND_MS = 50;
HordeNetPace.FIREBASE_LERP_MS = 100;
HordeNetPace.CLASSROOM_LERP_MS = 75;
class HordeClassroomRoute {
    constructor(view) {
        this.view = view;
        this.shownPlace = HordeClassroomRoute.LOBBY;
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
            routes: HordeClassroomRoute.ROUTES,
            place: HordeClassroomRoute.LOBBY,
            busy: () => this.view.inRoom(),
            lost: () => this.view.connectionLost()
        }, (database) => {
            if (LanClassroom.shared().usingClassroom())
                setInterval(() => this.followPlace(), HordeClassroomRoute.PLACE_MS);
            ready(database);
        });
    }
    place() {
        if (!this.view.inRoom())
            return HordeClassroomRoute.LOBBY;
        const label = this.view.racing() ? HordeClassroomRoute.PLAYING : HordeClassroomRoute.WAITING;
        return HordeClassroomRoute.coded(label, this.view.code());
    }
    followPlace() {
        const place = this.place();
        if (place === this.shownPlace)
            return;
        this.shownPlace = place;
        LanClassroom.shared().setPlace(place);
    }
}
HordeClassroomRoute.ROUTES = "games/46.zombie-horde/lan-routes.json";
HordeClassroomRoute.LOBBY = "로비";
HordeClassroomRoute.WAITING = "대기방";
HordeClassroomRoute.PLAYING = "게임중";
HordeClassroomRoute.PLACE_MS = 1000;
