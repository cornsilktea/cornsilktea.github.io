interface FpsRoomView {
  inRoom(): boolean;
  racing(): boolean;
  code(): string;
  connectionLost(): void;
}

class FpsNetPace {
  static readonly FIREBASE_SEND_MS = 143;
  static readonly CLASSROOM_SEND_MS = 50;
  static readonly FIREBASE_LERP_MS = 160;
  static readonly CLASSROOM_LERP_MS = 100;

  private static classroom(): boolean {
    return typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom();
  }

  static sendMs(): number {
    return FpsNetPace.classroom() ? FpsNetPace.CLASSROOM_SEND_MS : FpsNetPace.FIREBASE_SEND_MS;
  }

  static lerpMs(): number {
    return FpsNetPace.classroom() ? FpsNetPace.CLASSROOM_LERP_MS : FpsNetPace.FIREBASE_LERP_MS;
  }
}

class FpsClassroomRoute {
  static readonly ROUTES = "games/25.fps-survival/lan-routes.json";
  static readonly LOBBY = "로비";
  static readonly WAITING = "대기방";
  static readonly PLAYING = "게임중";
  static readonly PLACE_MS = 1000;

  private shownPlace = FpsClassroomRoute.LOBBY;

  constructor(private readonly view: FpsRoomView) {}

  static coded(label: string, code: string): string {
    return label + "(코드 " + code + ")";
  }

  static roomKeys(database: FirebaseDatabase, root: string): Promise<string[]> | null {
    if (database instanceof LanSplitDatabase && database.isLocal(root)) return database.local.childKeys(root);
    return null;
  }

  open(remote: FirebaseDatabase, ready: (database: FirebaseDatabase) => void): void {
    LanClassroom.shared().open(remote, {
      routes: FpsClassroomRoute.ROUTES,
      place: FpsClassroomRoute.LOBBY,
      busy: () => this.view.inRoom(),
      lost: () => this.view.connectionLost()
    }, (database) => {
      if (LanClassroom.shared().usingClassroom()) setInterval(() => this.followPlace(), FpsClassroomRoute.PLACE_MS);
      ready(database as FirebaseDatabase);
    });
  }

  private place(): string {
    if (!this.view.inRoom()) return FpsClassroomRoute.LOBBY;
    const label = this.view.racing() ? FpsClassroomRoute.PLAYING : FpsClassroomRoute.WAITING;
    return FpsClassroomRoute.coded(label, this.view.code());
  }

  private followPlace(): void {
    const place = this.place();
    if (place === this.shownPlace) return;
    this.shownPlace = place;
    LanClassroom.shared().setPlace(place);
  }
}
