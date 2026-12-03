interface ZombieRoomView {
  inRoom(): boolean;
  racing(): boolean;
  code(): string;
  connectionLost(): void;
}

class ZombieNetPace {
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
    return ZombieNetPace.classroom() ? ZombieNetPace.CLASSROOM_SEND_MS : ZombieNetPace.FIREBASE_SEND_MS;
  }

  static botSendMs(): number {
    return ZombieNetPace.classroom() ? ZombieNetPace.CLASSROOM_BOT_SEND_MS : ZombieNetPace.FIREBASE_BOT_SEND_MS;
  }

  static lerpMs(): number {
    return ZombieNetPace.classroom() ? ZombieNetPace.CLASSROOM_LERP_MS : ZombieNetPace.FIREBASE_LERP_MS;
  }
}

class ZombieClassroomRoute {
  static readonly ROUTES = "games/31.zombie-outbreak/lan-routes.json";
  static readonly LOBBY = "로비";
  static readonly WAITING = "대기방";
  static readonly PLAYING = "게임중";
  static readonly PLACE_MS = 1000;

  private shownPlace = ZombieClassroomRoute.LOBBY;

  constructor(private readonly view: ZombieRoomView) {}

  static coded(label: string, code: string): string {
    return label + "(코드 " + code + ")";
  }

  static roomKeys(database: FirebaseDatabase, root: string): Promise<string[]> | null {
    if (database instanceof LanSplitDatabase && database.isLocal(root)) return database.local.childKeys(root);
    return null;
  }

  open(remote: FirebaseDatabase, ready: (database: FirebaseDatabase) => void): void {
    LanClassroom.shared().open(remote, {
      routes: ZombieClassroomRoute.ROUTES,
      place: ZombieClassroomRoute.LOBBY,
      busy: () => this.view.inRoom(),
      lost: () => this.view.connectionLost()
    }, (database) => {
      if (LanClassroom.shared().usingClassroom()) setInterval(() => this.followPlace(), ZombieClassroomRoute.PLACE_MS);
      ready(database as FirebaseDatabase);
    });
  }

  private place(): string {
    if (!this.view.inRoom()) return ZombieClassroomRoute.LOBBY;
    const label = this.view.racing() ? ZombieClassroomRoute.PLAYING : ZombieClassroomRoute.WAITING;
    return ZombieClassroomRoute.coded(label, this.view.code());
  }

  private followPlace(): void {
    const place = this.place();
    if (place === this.shownPlace) return;
    this.shownPlace = place;
    LanClassroom.shared().setPlace(place);
  }
}
