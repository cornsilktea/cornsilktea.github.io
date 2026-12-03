"use strict";
class FpsNetPace {
    static classroom() {
        return typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom();
    }
    static sendMs() {
        return FpsNetPace.classroom() ? FpsNetPace.CLASSROOM_SEND_MS : FpsNetPace.FIREBASE_SEND_MS;
    }
    static lerpMs() {
        return FpsNetPace.classroom() ? FpsNetPace.CLASSROOM_LERP_MS : FpsNetPace.FIREBASE_LERP_MS;
    }
}
FpsNetPace.FIREBASE_SEND_MS = 143;
FpsNetPace.CLASSROOM_SEND_MS = 50;
FpsNetPace.FIREBASE_LERP_MS = 160;
FpsNetPace.CLASSROOM_LERP_MS = 100;
class FpsClassroomRoute {
    constructor(view) {
        this.view = view;
        this.shownPlace = FpsClassroomRoute.LOBBY;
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
            routes: FpsClassroomRoute.ROUTES,
            place: FpsClassroomRoute.LOBBY,
            busy: () => this.view.inRoom(),
            lost: () => this.view.connectionLost()
        }, (database) => {
            if (LanClassroom.shared().usingClassroom())
                setInterval(() => this.followPlace(), FpsClassroomRoute.PLACE_MS);
            ready(database);
        });
    }
    place() {
        if (!this.view.inRoom())
            return FpsClassroomRoute.LOBBY;
        const label = this.view.racing() ? FpsClassroomRoute.PLAYING : FpsClassroomRoute.WAITING;
        return FpsClassroomRoute.coded(label, this.view.code());
    }
    followPlace() {
        const place = this.place();
        if (place === this.shownPlace)
            return;
        this.shownPlace = place;
        LanClassroom.shared().setPlace(place);
    }
}
FpsClassroomRoute.ROUTES = "games/25.fps-survival/lan-routes.json";
FpsClassroomRoute.LOBBY = "로비";
FpsClassroomRoute.WAITING = "대기방";
FpsClassroomRoute.PLAYING = "게임중";
FpsClassroomRoute.PLACE_MS = 1000;
