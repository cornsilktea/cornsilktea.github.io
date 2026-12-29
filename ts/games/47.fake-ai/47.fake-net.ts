interface FaPlayerRecord extends RkPlayerRecord {
  gap?: number;
  vs?: unknown;
}

interface FaCastRecord { at: number; seed: number; seats: FaSeatRecord[] }
interface FaPressRecord { m: number; n: number; p: FaPress }

class FaRoomRules {
  static readonly ROOT = "fakeai/rooms";
  static readonly PLAYERS = 8;
  static readonly SPECTATORS = 3;
  static readonly SPECTATOR_SLOT = 8;
  static readonly RULES: RkRoomRules = { root: FaRoomRules.ROOT, seatCount: FaRoomRules.PLAYERS, spectatorSlot: FaRoomRules.SPECTATOR_SLOT, spectatorLimit: FaRoomRules.SPECTATORS };
  static readonly VALUES: readonly string[] = ["match", "log", "cast", "assign"];
  static readonly CLEAN: Readonly<Record<string, null>> = { match: null, log: null, cast: null, st: null, in: null };
  static readonly DRIVEN_PREFIX = "d";

  static events(raw: unknown, matchId: number): FaEvent[] {
    const book = raw && typeof raw === "object" ? (raw as Record<string, Record<string, FaEvent>>)[FaLogPath.key(matchId)] : null, list: FaEvent[] = [];
    if (!book) return list;
    const source = book;
    for (let k = 0; source[k]; k++) list.push(source[k]);
    return list;
  }

  static seats(raw: unknown): FaSeatRecord[] {
    if (!raw || typeof raw !== "object") return [];
    const source = raw as Record<string, FaSeatRecord>;
    return Array.from({ length: FaBalance.SEATS }, (_, k) => source[k]).filter((s) => !!s).map((s) => ({ id: String(s.id), nick: String(s.nick || ""), bot: !!s.bot, look: s.look ? CharacterLooks.clean(s.look) : null }));
  }
}

interface FaLink {
  readonly mySeat: number;
  readonly host: boolean;
  time(): number;
  sendEvent(index: number, event: FaEvent): void;
  sendPress(press: FaPress): void;
  sendState(raw: string): void;
  sendDriven(seat: number, raw: string): void;
}

class FaLogPath {
  static key(matchId: number): string { return "m" + matchId; }
}

class FaRoomLink implements FaLink {
  private pressCount = Date.now();

  constructor(private readonly session: RkSession<FaPlayerRecord>, private readonly backend: RkBackend, private readonly match: FaMatchRecord, readonly mySeat: number) {}

  get host(): boolean { return this.session.isHost() && this.session.values.has("log"); }
  time(): number { return (this.backend.now() - this.match.startAt) / 1000; }
  sendEvent(index: number, event: FaEvent): void { this.session.ref.child("log/" + FaLogPath.key(this.match.id) + "/" + index).set(event); }
  sendPress(press: FaPress): void { this.pressCount++; this.session.writePress({ m: this.match.id, n: this.pressCount, p: press }); }
  sendState(raw: string): void { this.session.writeState(raw); }
  sendDriven(seat: number, raw: string): void { this.session.ref.child("st/" + FaRoomRules.DRIVEN_PREFIX + seat).set(raw); }
}

class FaPracticeLink implements FaLink {
  readonly host = true;
  private readonly startedAt = performance.now() + FaBalance.INTRO_SECONDS * 1000;

  constructor(readonly mySeat: number, private readonly speed: number = 1) {}

  time(): number { return (performance.now() - this.startedAt) / 1000 * this.speed; }
  sendEvent(): void { return; }
  sendPress(): void { return; }
  sendState(): void { return; }
  sendDriven(): void { return; }
}

interface FaTally { count: number; reactSum: number; reacts: number; turns: number; still: number; watched: number }

class FaObserver {
  static readonly STEP = 0.1;
  static readonly ALREADY_THERE = 0.3;
  private readonly people = new Map<number, FaTally>();
  private readonly robots: FaTally = FaObserver.empty();
  private readonly before: Array<{ dir: number; motion: number; owner: number }> = [];
  private readonly answered = new Set<string>();
  private next = 0;

  private static empty(): FaTally { return { count: 0, reactSum: 0, reacts: 0, turns: 0, still: 0, watched: 0 }; }

  watch(match: FaMatch, time: number, poseOf: (slot: number) => FaPose): void {
    if (time < 1 || time < this.next || match.winner) return;
    this.next = time + FaObserver.STEP;
    const command = FaCommandPlan.activeAt(match.commands, time);
    match.bodies.forEach((body) => {
      if (!match.visible(body.slot, time - 0.3) || time < body.brokenUntil + 0.5) { delete this.before[body.slot]; return; }
      const seat = body.owner >= 0 ? match.seats[body.owner] : null, tally = seat ? this.tallyOf(seat.index) : this.robots, pose = poseOf(body.slot), old = this.before[body.slot];
      if (seat && (seat.driven || time < seat.aliveSince + 0.5)) { delete this.before[body.slot]; return; }
      tally.watched += FaObserver.STEP;
      if (pose.motion === FaMotion.IDLE) tally.still += FaObserver.STEP;
      if (old && old.owner === body.owner && old.dir !== pose.dir && pose.motion === FaMotion.WALK) tally.turns++;
      if (command) this.react(body, command, pose, time, tally);
      this.before[body.slot] = { dir: pose.dir, motion: pose.motion, owner: body.owner };
    });
  }

  private react(body: FaBody, command: FaCommand, pose: FaPose, time: number, tally: FaTally): void {
    const key = command.index + ":" + body.slot + ":" + body.owner;
    if (this.answered.has(key)) return;
    const obeyed = FaMap.zoneAt(pose.x, pose.z) === "yellow";
    if (obeyed && time - command.at < FaObserver.ALREADY_THERE) { this.answered.add(key); return; }
    if (!obeyed && time - command.at < FaCommandPlan.WINDOW - 0.2) return;
    this.answered.add(key);
    tally.reactSum += Math.min(FaCommandPlan.WINDOW, time - command.at);
    tally.reacts++;
  }

  private tallyOf(seat: number): FaTally {
    let tally = this.people.get(seat);
    if (!tally) { tally = FaObserver.empty(); this.people.set(seat, tally); }
    return tally;
  }

  static numbers(tally: FaTally | null): { react: number | null; turns: number | null; still: number | null } {
    if (!tally || tally.watched < 3) return { react: null, turns: null, still: null };
    return { react: tally.reacts ? tally.reactSum / tally.reacts : null, turns: tally.turns / tally.watched * 10, still: tally.still / tally.watched * 100 };
  }

  person(seat: number): { react: number | null; turns: number | null; still: number | null } { return FaObserver.numbers(this.people.get(seat) || null); }
  crowd(): { react: number | null; turns: number | null; still: number | null } { return FaObserver.numbers(this.robots); }
}
