interface ClassroomPresence {
  inRoom(): boolean;
  place(): string;
  connectionLost(): void;
}

class ClassroomPresenceSlot implements ClassroomPresence {
  private target: ClassroomPresence | null = null;

  attach(target: ClassroomPresence): void {
    this.target = target;
  }

  inRoom(): boolean {
    return !!this.target && this.target.inRoom();
  }

  place(): string {
    return this.target ? this.target.place() : CollectionClassroomRoute.LOBBY;
  }

  connectionLost(): void {
    if (this.target) this.target.connectionLost();
  }
}

class CollectionNetPace {
  static readonly FIREBASE_POSITION_MS = 143;
  static readonly CLASSROOM_POSITION_MS = 50;
  static readonly FIREBASE_BATCH_MS = 150;
  static readonly CLASSROOM_BATCH_MS = 50;

  static positionMs(): number {
    const classroom = typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom();
    return classroom ? CollectionNetPace.CLASSROOM_POSITION_MS : CollectionNetPace.FIREBASE_POSITION_MS;
  }

  static batchMs(): number {
    const classroom = typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom();
    return classroom ? CollectionNetPace.CLASSROOM_BATCH_MS : CollectionNetPace.FIREBASE_BATCH_MS;
  }
}

class CollectionClassroomRoute {
  static readonly ROUTES = "games/32.minigames/lan-routes.json";
  static readonly LOBBY = "로비";
  static readonly WAITING = "대기방";
  static readonly PLAYING = "게임중";
  static readonly PLACE_MS = 1000;

  private shownPlace = CollectionClassroomRoute.LOBBY;

  constructor(private readonly backend: RoomBackend, private readonly env: BrowserEnv, private readonly presence: ClassroomPresence) {}

  static coded(label: string, code: string): string {
    return label + "(코드 " + code + ")";
  }

  open(ready: () => void): void {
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

  private use(database: FirebaseDatabase | null): void {
    this.backend.useDatabase(database, (root) => CollectionClassroomRoute.localKeys(database, root));
    if (LanClassroom.shared().usingClassroom()) this.env.everyMs(CollectionClassroomRoute.PLACE_MS, () => this.followPlace());
  }

  private followPlace(): void {
    const place = this.presence.place();
    if (place === this.shownPlace) return;
    this.shownPlace = place;
    LanClassroom.shared().setPlace(place);
  }

  private static localKeys(database: FirebaseDatabase | null, root: string): Promise<string[]> | null {
    if (database instanceof LanSplitDatabase && database.isLocal(root)) return database.local.childKeys(root);
    return null;
  }
}
