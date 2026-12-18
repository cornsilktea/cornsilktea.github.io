interface HordeRoomView {
  inRoom(): boolean;
  racing(): boolean;
  code(): string;
  connectionLost(): void;
}

class HordeNetPace {
  static readonly FIREBASE_SEND_MS = 100;
  static readonly CLASSROOM_SEND_MS = 50;
  static readonly FIREBASE_BOT_SEND_MS = 143;
  static readonly CLASSROOM_BOT_SEND_MS = 50;
  static readonly FIREBASE_LERP_MS = 100;
  static readonly CLASSROOM_LERP_MS = 75;

  private static classroom(): boolean {
    return typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom();
  }

  static sendMs(): number {
    return HordeNetPace.classroom() ? HordeNetPace.CLASSROOM_SEND_MS : HordeNetPace.FIREBASE_SEND_MS;
  }

  static botSendMs(): number {
    return HordeNetPace.classroom() ? HordeNetPace.CLASSROOM_BOT_SEND_MS : HordeNetPace.FIREBASE_BOT_SEND_MS;
  }

  static lerpMs(): number {
    return HordeNetPace.classroom() ? HordeNetPace.CLASSROOM_LERP_MS : HordeNetPace.FIREBASE_LERP_MS;
  }
}

class HordeClassroomRoute {
  static readonly ROUTES = "games/46.zombie-horde/lan-routes.json";
  static readonly LOBBY = "로비";
  static readonly WAITING = "대기방";
  static readonly PLAYING = "게임중";
  static readonly PLACE_MS = 1000;

  private shownPlace = HordeClassroomRoute.LOBBY;

  constructor(private readonly view: HordeRoomView) {}

  static coded(label: string, code: string): string {
    return label + "(코드 " + code + ")";
  }

  static roomKeys(database: FirebaseDatabase, root: string): Promise<string[]> | null {
    if (database instanceof LanSplitDatabase && database.isLocal(root)) return database.local.childKeys(root);
    return null;
  }

  open(remote: FirebaseDatabase, ready: (database: FirebaseDatabase) => void): void {
    LanClassroom.shared().open(remote, {
      routes: HordeClassroomRoute.ROUTES,
      place: HordeClassroomRoute.LOBBY,
      busy: () => this.view.inRoom(),
      lost: () => this.view.connectionLost()
    }, (database) => {
      if (LanClassroom.shared().usingClassroom()) setInterval(() => this.followPlace(), HordeClassroomRoute.PLACE_MS);
      ready(database as FirebaseDatabase);
    });
  }

  private place(): string {
    if (!this.view.inRoom()) return HordeClassroomRoute.LOBBY;
    const label = this.view.racing() ? HordeClassroomRoute.PLAYING : HordeClassroomRoute.WAITING;
    return HordeClassroomRoute.coded(label, this.view.code());
  }

  private followPlace(): void {
    const place = this.place();
    if (place === this.shownPlace) return;
    this.shownPlace = place;
    LanClassroom.shared().setPlace(place);
  }
}
