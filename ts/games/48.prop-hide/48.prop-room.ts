interface PhPlayerRecord extends RkPlayerRecord {
  gap?: number;
  vs?: unknown;
}

interface PhCastRecord { at: number; seed: number; seats: PhSeatRecord[] }
interface PhPressRecord { m: number; n: number; p: PhPress }

class PhRoomRules {
  static readonly SPECTATORS = 3;
  static readonly SPECTATOR_SLOT = 8;
  static readonly RULES: RkRoomRules = { root: PhRoomPaths.ROOMS, seatCount: PhBalance.SEATS, spectatorSlot: PhRoomRules.SPECTATOR_SLOT, spectatorLimit: PhRoomRules.SPECTATORS };
  static readonly VALUES: readonly string[] = ["match", "log", "cast", "assign"];
  static readonly CLEAN: Readonly<Record<string, null>> = { match: null, log: null, cast: null, st: null, in: null };

  static events(raw: unknown, matchId: number): PhEvent[] {
    const book = raw && typeof raw === "object" ? (raw as Record<string, Record<string, PhEvent>>)[PhRoomPaths.log(matchId)] : null, list: PhEvent[] = [];
    if (!book) return list;
    for (let k = 0; book[k]; k++) list.push(book[k]);
    return list;
  }

  static seats(raw: unknown): PhSeatRecord[] {
    if (!raw || typeof raw !== "object") return [];
    const source = raw as Record<string, PhSeatRecord>;
    return Array.from({ length: PhBalance.SEATS }, (_, k) => source[k]).filter((seat) => !!seat).map((seat) => ({ id: String(seat.id), nick: String(seat.nick || ""), bot: !!seat.bot, look: seat.look ? CharacterLooks.clean(seat.look) : null }));
  }
}

class PhRoomLink implements PhLink {
  private pressCount = Date.now();

  constructor(private readonly session: RkSession<PhPlayerRecord>, private readonly backend: RkBackend, private readonly match: PhMatchRecord, readonly mySeat: number) {}

  get host(): boolean { return this.session.isHost() && this.session.values.has("log"); }
  time(): number { return (this.backend.now() - this.match.startAt) / 1000; }
  sendEvent(index: number, event: PhEvent): void { this.session.ref.child("log/" + PhRoomPaths.log(this.match.id) + "/" + index).set(event); }
  sendPress(press: PhPress): void { this.pressCount++; this.session.writePress({ m: this.match.id, n: this.pressCount, p: press }); }
  sendState(raw: string): void { this.session.writeState(raw); }
  sendDriven(seat: number, raw: string): void { this.session.ref.child("st/" + PhRoomPaths.driven(seat)).set(raw); }
}

interface PhRoomPlace {
  inRoom(): boolean;
  playing(): boolean;
  code(): string;
  connectionLost(): void;
}

class PhClassroomRoute {
  static readonly LOBBY = "로비";
  static readonly WAITING = "대기방";
  static readonly PLAYING = "게임중";
  static readonly PLACE_MS = 1000;
  private shownPlace = PhClassroomRoute.LOBBY;

  constructor(private readonly view: PhRoomPlace) {}

  static pace(): PhPace { return typeof LanClassroom !== "undefined" && LanClassroom.shared().usingClassroom() ? PhTiming.CLASSROOM : PhTiming.INTERNET; }

  static roomKeys(database: FirebaseDatabase | null, root: string): Promise<string[]> | null { return database instanceof LanSplitDatabase && database.isLocal(root) ? database.local.childKeys(root) : null; }

  open(backend: RkBackend): Promise<void> {
    const remote = backend.database;
    if (!remote) return Promise.resolve();
    return new Promise((done) => {
      LanClassroom.shared().open(remote, {
        routes: PhRoomPaths.ROUTES,
        place: PhClassroomRoute.LOBBY,
        busy: () => this.view.inRoom(),
        lost: () => this.view.connectionLost()
      }, (database) => {
        if (LanClassroom.shared().usingClassroom()) {
          backend.useDatabase(database, (root) => PhClassroomRoute.roomKeys(database, root));
          setInterval(() => this.followPlace(), PhClassroomRoute.PLACE_MS);
        }
        done();
      });
    });
  }

  private place(): string { return this.view.inRoom() ? (this.view.playing() ? PhClassroomRoute.PLAYING : PhClassroomRoute.WAITING) + "(코드 " + this.view.code() + ")" : PhClassroomRoute.LOBBY; }

  private followPlace(): void {
    const place = this.place();
    if (place === this.shownPlace) return;
    this.shownPlace = place;
    LanClassroom.shared().setPlace(place);
  }
}
