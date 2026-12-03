"use strict";
class TurboLapClassroomRoute {
    constructor(view) {
        this.view = view;
        this.shownPlace = TurboLapClassroomRoute.LOBBY;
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
            routes: TurboLapClassroomRoute.ROUTES,
            place: TurboLapClassroomRoute.LOBBY,
            busy: () => this.view.inRoom(),
            lost: () => this.view.connectionLost()
        }, (database) => {
            if (LanClassroom.shared().usingClassroom())
                setInterval(() => this.followPlace(), TurboLapClassroomRoute.PLACE_MS);
            ready(database);
        });
    }
    place() {
        if (!this.view.inRoom())
            return TurboLapClassroomRoute.LOBBY;
        const label = this.view.racing() ? TurboLapClassroomRoute.PLAYING : TurboLapClassroomRoute.WAITING;
        return TurboLapClassroomRoute.coded(label, this.view.code());
    }
    followPlace() {
        const place = this.place();
        if (place === this.shownPlace)
            return;
        this.shownPlace = place;
        LanClassroom.shared().setPlace(place);
    }
}
TurboLapClassroomRoute.ROUTES = "games/24.turbo-lap/lan-routes.json";
TurboLapClassroomRoute.LOBBY = "로비";
TurboLapClassroomRoute.WAITING = "대기방";
TurboLapClassroomRoute.PLAYING = "게임중";
TurboLapClassroomRoute.PLACE_MS = 1000;
