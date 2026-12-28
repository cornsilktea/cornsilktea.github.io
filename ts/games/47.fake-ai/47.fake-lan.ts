interface FaRoomPlace {
  inRoom(): boolean;
  playing(): boolean;
  code(): string;
  connectionLost(): void;
}

class FaClassroomRoute {
  static readonly ROUTES = "games/47.fake-ai/lan-routes.json";
  static readonly LOBBY = "로비";
  static readonly WAITING = "대기방";
  static readonly PLAYING = "게임중";
  static readonly PLACE_MS = 1000;
  private shownPlace = FaClassroomRoute.LOBBY;

  constructor(private readonly view: FaRoomPlace) {}

  static timing(): { send: number; buffer: number } {
    return typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom() ? FaTiming.CLASSROOM : FaTiming.INTERNET;
  }

  static roomKeys(database: FirebaseDatabase | null, root: string): Promise<string[]> | null {
    if (database instanceof LanSplitDatabase && database.isLocal(root)) return database.local.childKeys(root);
    return null;
  }

  open(backend: RkBackend): Promise<void> {
    const remote = backend.database;
    if (!remote) return Promise.resolve();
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

  private place(): string {
    if (!this.view.inRoom()) return FaClassroomRoute.LOBBY;
    return (this.view.playing() ? FaClassroomRoute.PLAYING : FaClassroomRoute.WAITING) + "(코드 " + this.view.code() + ")";
  }

  private followPlace(): void {
    const place = this.place();
    if (place === this.shownPlace) return;
    this.shownPlace = place;
    LanClassroom.shared().setPlace(place);
  }
}
