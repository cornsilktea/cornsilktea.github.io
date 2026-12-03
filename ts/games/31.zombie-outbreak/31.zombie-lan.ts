interface ZombieRoomView {
  inRoom(): boolean;
  racing(): boolean;
  code(): string;
  connectionLost(): void;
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
