interface SnRoomView {
  inRoom(): boolean;
  racing(): boolean;
  code(): string;
  connectionLost(): void;
}

class SnNetPace {
  static readonly FIREBASE_SEND_MS = 100;
  static readonly CLASSROOM_SEND_MS = 50;

  static sendMs(): number {
    const classroom = typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom();
    return classroom ? SnNetPace.CLASSROOM_SEND_MS : SnNetPace.FIREBASE_SEND_MS;
  }
}

class SnClassroomRoute {
  static readonly ROUTES = "games/38.snow-royale/lan-routes.json";
  static readonly LOBBY = "로비";
  static readonly WAITING = "대기방";
  static readonly PLAYING = "게임중";
  static readonly PLACE_MS = 1000;

  private shownPlace = SnClassroomRoute.LOBBY;

  constructor(private readonly view: SnRoomView) {}

  static coded(label: string, code: string): string {
    return label + "(코드 " + code + ")";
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

  private place(): string {
    if (!this.view.inRoom()) return SnClassroomRoute.LOBBY;
    const label = this.view.racing() ? SnClassroomRoute.PLAYING : SnClassroomRoute.WAITING;
    return SnClassroomRoute.coded(label, this.view.code());
  }

  private followPlace(): void {
    const place = this.place();
    if (place === this.shownPlace) return;
    this.shownPlace = place;
    LanClassroom.shared().setPlace(place);
  }
}
