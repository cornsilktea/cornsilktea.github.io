interface ChessRoomPlace {
  inRoom(): boolean;
  inParty(): boolean;
  playing(): boolean;
  code(): string;
  connectionLost(): void;
}

class ChessClassroomRoute {
  static readonly ROUTES = "games/43.arena-chess/lan-routes.json";
  static readonly LOBBY = "로비";
  static readonly WAITING = "대기방";
  static readonly PLAYING = "게임중";
  static readonly PLACE_MS = 1000;

  private shownPlace = ChessClassroomRoute.LOBBY;

  constructor(private readonly view: ChessRoomPlace) {}

  static coded(label: string, code: string): string {
    return label + "(코드 " + code + ")";
  }

  static roomKeys(database: FirebaseDatabase | null, root: string): Promise<string[]> | null {
    if (database instanceof LanSplitDatabase && database.isLocal(root)) return database.local.childKeys(root);
    return null;
  }

  static guardReadsNotice(): boolean {
    const guard = document.querySelector("script[data-lan]");
    return !guard || guard.hasAttribute("data-game");
  }

  open(backend: RkBackend): Promise<void> {
    const remote = backend.database;
    if (!remote || typeof LanClassroom === "undefined" || !ChessClassroomRoute.guardReadsNotice()) return Promise.resolve();
    return new Promise((done) => {
      LanClassroom.shared().open(remote, {
        routes: ChessClassroomRoute.ROUTES,
        place: ChessClassroomRoute.LOBBY,
        busy: () => this.view.inRoom() || this.view.inParty(),
        lost: () => this.view.connectionLost()
      }, (database) => {
        if (LanClassroom.shared().usingClassroom()) {
          backend.useDatabase(database, (root) => ChessClassroomRoute.roomKeys(database, root));
          setInterval(() => this.followPlace(), ChessClassroomRoute.PLACE_MS);
        }
        done();
      });
    });
  }

  private place(): string {
    if (!this.view.inRoom()) return ChessClassroomRoute.LOBBY;
    const label = this.view.playing() ? ChessClassroomRoute.PLAYING : ChessClassroomRoute.WAITING;
    return ChessClassroomRoute.coded(label, this.view.code());
  }

  private followPlace(): void {
    const place = this.place();
    if (place === this.shownPlace) return;
    this.shownPlace = place;
    LanClassroom.shared().setPlace(place);
  }
}
