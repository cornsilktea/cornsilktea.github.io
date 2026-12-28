"use strict";
class FaClassroomRoute {
    constructor(view) {
        this.view = view;
        this.shownPlace = FaClassroomRoute.LOBBY;
    }
    static timing() {
        return typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom() ? FaTiming.CLASSROOM : FaTiming.INTERNET;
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
                routes: FaClassroomRoute.ROUTES,
                place: FaClassroomRoute.LOBBY,
                busy: () => this.view.inRoom(),
                lost: () => this.view.connectionLost()
            }, (database) => {
                if (LanClassroom.shared().usingClassroom()) {
                    backend.useDatabase(database, (root) => FaClassroomRoute.roomKeys(database, root));
                    setInterval(() => this.followPlace(), FaClassroomRoute.PLACE_MS);
                }
                done();
            });
        });
    }
    place() {
        if (!this.view.inRoom())
            return FaClassroomRoute.LOBBY;
        return (this.view.playing() ? FaClassroomRoute.PLAYING : FaClassroomRoute.WAITING) + "(코드 " + this.view.code() + ")";
    }
    followPlace() {
        const place = this.place();
        if (place === this.shownPlace)
            return;
        this.shownPlace = place;
        LanClassroom.shared().setPlace(place);
    }
}
FaClassroomRoute.ROUTES = "games/47.fake-ai/lan-routes.json";
FaClassroomRoute.LOBBY = "로비";
FaClassroomRoute.WAITING = "대기방";
FaClassroomRoute.PLAYING = "게임중";
FaClassroomRoute.PLACE_MS = 1000;
