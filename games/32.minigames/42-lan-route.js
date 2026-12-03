"use strict";
class ClassroomPresenceSlot {
    constructor() {
        this.target = null;
    }
    attach(target) {
        this.target = target;
    }
    inRoom() {
        return !!this.target && this.target.inRoom();
    }
    place() {
        return this.target ? this.target.place() : CollectionClassroomRoute.LOBBY;
    }
    connectionLost() {
        if (this.target)
            this.target.connectionLost();
    }
}
class CollectionNetPace {
    static positionMs() {
        const classroom = typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom();
        return classroom ? CollectionNetPace.CLASSROOM_POSITION_MS : CollectionNetPace.FIREBASE_POSITION_MS;
    }
    static batchMs() {
        const classroom = typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom();
        return classroom ? CollectionNetPace.CLASSROOM_BATCH_MS : CollectionNetPace.FIREBASE_BATCH_MS;
    }
}
CollectionNetPace.FIREBASE_POSITION_MS = 143;
CollectionNetPace.CLASSROOM_POSITION_MS = 50;
CollectionNetPace.FIREBASE_BATCH_MS = 150;
CollectionNetPace.CLASSROOM_BATCH_MS = 50;
class CollectionClassroomRoute {
    constructor(backend, env, presence) {
        this.backend = backend;
        this.env = env;
        this.presence = presence;
        this.shownPlace = CollectionClassroomRoute.LOBBY;
    }
    static coded(label, code) {
        return label + "(코드 " + code + ")";
    }
    open(ready) {
        LanClassroom.shared().open(this.backend.database, {
            routes: CollectionClassroomRoute.ROUTES,
            place: CollectionClassroomRoute.LOBBY,
            busy: () => this.presence.inRoom(),
            lost: () => this.presence.connectionLost()
        }, (database) => {
            this.use(database);
            ready();
        });
    }
    use(database) {
        this.backend.useDatabase(database, (root) => CollectionClassroomRoute.localKeys(database, root));
        if (LanClassroom.shared().usingClassroom())
            this.env.everyMs(CollectionClassroomRoute.PLACE_MS, () => this.followPlace());
    }
    followPlace() {
        const place = this.presence.place();
        if (place === this.shownPlace)
            return;
        this.shownPlace = place;
        LanClassroom.shared().setPlace(place);
    }
    static localKeys(database, root) {
        if (database instanceof LanSplitDatabase && database.isLocal(root))
            return database.local.childKeys(root);
        return null;
    }
}
CollectionClassroomRoute.ROUTES = "games/32.minigames/lan-routes.json";
CollectionClassroomRoute.LOBBY = "로비";
CollectionClassroomRoute.WAITING = "대기방";
CollectionClassroomRoute.PLAYING = "게임중";
CollectionClassroomRoute.PLACE_MS = 1000;
