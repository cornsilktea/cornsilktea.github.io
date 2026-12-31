type FaRole = "detective" | "agent";
type FaWinner = "a" | "d";

interface FaSeatRecord { id: string; nick: string; bot: boolean; look?: CharacterLook | null }
interface FaMatchRecord { id: number; seed: number; startAt: number; seats: FaSeatRecord[] }

type FaEvent =
  | { k: "task"; t: number; a: number; s: number; w: number }
  | { k: "hit"; t: number; d: number; b: number; a: number; x: number; z: number; r: number; c: number }
  | { k: "enter"; t: number; a: number; b: number; c: number }
  | { k: "away"; t: number; a: number; x: number; z: number; r: number; c: number }
  | { k: "back"; t: number; a: number }
  | { k: "end"; t: number; w: FaWinner };

type FaPress =
  | { k: "hit"; b: number; n: number }
  | { k: "task"; s: number; w: number; n: number };

class FaBalance {
  static readonly DETECTIVES = 2;
  static readonly AGENTS = 6;
  static readonly SEATS = 8;
  static readonly AI_ROBOTS = 24;
  static readonly BODIES = 30;
  static readonly MATCH_SECONDS = 90;
  static readonly FINAL_HOLD = 0.6;
  static readonly INTRO_SECONDS = 4;
  static readonly GATE_SECONDS = 8;
  static readonly LAST_SECONDS = 15;
  static readonly GAUGE = 25;
  static readonly TASK_GAIN = 1;
  static readonly MISS_GAIN = 1;
  static readonly CATCH_LOSS = 2;
  static readonly DETECTIVE_SPEED = 5.7;
  static readonly HAMMER_REACH = 2;
  static readonly HAMMER_SLACK = 2.3;
  static readonly CHARGES = 2;
  static readonly CHARGE_SECONDS = 5;
  static readonly STUN_SECONDS = 2;
  static readonly BROKEN_SECONDS = 3;
  static readonly SAME_BODY_SECONDS = 0.6;
  static readonly RESPAWN_SECONDS = 5;
  static readonly REBOOT_SECONDS = 2.5;
  static readonly FLASH_DELAY = 0;
  static readonly FLASH_SECONDS = 1.6;
  static readonly SCAN_RADIUS = 6.8;
  static readonly SCAN_EVERY = 15;
  static readonly SCAN_SWEEP = 0.6;
  static readonly SCAN_SHOW = 3;
  static readonly UNMASK_SECONDS = 1;
  static readonly SCAN_MARGIN = 1.5;
  static readonly TASK_SLACK = 2.4;
  static readonly AWAY_SECONDS = 1;

  static roleOf(seat: number): FaRole { return seat < FaBalance.DETECTIVES ? "detective" : "agent"; }
}

interface FaTurnCandidate { id: string; gap: number }

class FaDetectiveTurn {
  static readonly LONELY_GAP = 3;

  static pick(people: readonly FaTurnCandidate[], seed: number): string[] {
    const random = new FaRandom(FaRandom.mix(seed, 0xDE7));
    const order = random.shuffle(people.slice().sort((a, b) => (a.id < b.id ? -1 : 1))).sort((a, b) => b.gap - a.gap);
    if (order.length === 1) return order[0].gap >= FaDetectiveTurn.LONELY_GAP ? [order[0].id] : [];
    return order.slice(0, FaBalance.DETECTIVES).map((one) => one.id);
  }

  static next(gap: number, role: FaRole): number { return role === "detective" ? 0 : Math.max(0, Math.floor(gap)) + 1; }
}

class FaRoster {
  static readonly BOT_NICKS: readonly string[] = ["너트", "볼트", "기어", "스패너", "렌치", "코일", "피스톤", "드릴"];

  static build(people: readonly FaSeatRecord[], detectives: readonly string[]): FaSeatRecord[] {
    const front = people.filter((p) => detectives.indexOf(p.id) >= 0).slice(0, FaBalance.DETECTIVES);
    const rest = people.filter((p) => front.indexOf(p) < 0).slice(0, FaBalance.AGENTS);
    const seats: FaSeatRecord[] = [];
    let bots = 0;
    const bot = (): FaSeatRecord => { const nick = FaRoster.BOT_NICKS[bots % FaRoster.BOT_NICKS.length]; bots++; return { id: "bot" + bots, nick, bot: true, look: null }; };
    for (let k = 0; k < FaBalance.DETECTIVES; k++) seats.push(front[k] || bot());
    for (let k = 0; k < FaBalance.AGENTS; k++) seats.push(rest[k] || bot());
    return seats;
  }
}

class FaCharges {
  private count = FaBalance.CHARGES;
  private since = 0;

  private settle(time: number): void {
    while (this.count < FaBalance.CHARGES && time - this.since >= FaBalance.CHARGE_SECONDS) { this.count++; this.since += FaBalance.CHARGE_SECONDS; }
  }

  at(time: number): number { this.settle(time); return this.count; }

  progress(time: number): number {
    this.settle(time);
    return this.count >= FaBalance.CHARGES ? 1 : Math.max(0, Math.min(1, (time - this.since) / FaBalance.CHARGE_SECONDS));
  }

  spend(time: number): void {
    this.settle(time);
    if (this.count >= FaBalance.CHARGES) this.since = time;
    this.count = Math.max(0, this.count - 1);
  }
}

class FaSeat {
  readonly role: FaRole;
  readonly charges = new FaCharges();
  body = -1;
  away = false;
  caughtAt = -1;
  aliveSince = 0;
  longest = 0;
  tasks = 0;
  caught = 0;
  catches = 0;
  misses = 0;
  stunUntil = -Infinity;
  lastTaskAt = -Infinity;

  constructor(readonly index: number, readonly record: FaSeatRecord) { this.role = FaBalance.roleOf(index); }

  get driven(): boolean { return this.record.bot || this.away; }
  closeLife(time: number): void { if (this.role === "agent" && this.body >= 0) this.longest = Math.max(this.longest, time - this.aliveSince); }
}

class FaBody {
  owner = -1;
  plan: FaPlan | null = null;
  hiddenUntil = -Infinity;
  brokenUntil = -Infinity;
  entry: FaPose = { x: 0, z: 0, dir: 0, motion: FaMotion.IDLE };

  constructor(readonly slot: number) {}

  get live(): boolean { return this.plan === null; }
}

interface FaFlash { station: number; at: number }

interface FaLiveSource { pose(seat: number): FaPose | null }

class FaMatch {
  readonly map: FaMap;
  readonly navigator: FaNavigator;
  readonly commands: readonly FaCommand[];
  readonly seats: readonly FaSeat[];
  readonly bodies: readonly FaBody[];
  readonly flashes: FaFlash[] = [];
  readonly events: FaEvent[] = [];
  gauge = 0;
  winner: FaWinner | null = null;
  endedAt = -1;
  onEvent: (event: FaEvent) => void = () => undefined;

  constructor(readonly record: FaMatchRecord, private readonly live: FaLiveSource, readonly field: FaField = new FaField()) {
    this.map = field.map;
    this.navigator = field.navigator;
    this.commands = FaCommandPlan.forSeed(record.seed);
    this.seats = record.seats.map((seat, index) => new FaSeat(index, seat));
    const random = new FaRandom(FaRandom.mix(record.seed, 0xB0D1)), slots = random.shuffle(Array.from({ length: FaBalance.BODIES }, (_, k) => k));
    this.bodies = slots.map((_, slot) => new FaBody(slot));
    this.seats.forEach((seat) => {
      if (seat.role !== "agent") return;
      seat.body = slots[seat.index];
      this.bodies[seat.body].owner = seat.index;
    });
    this.bodies.forEach((body) => this.placeFirst(body, random));
  }

  private placeFirst(body: FaBody, random: FaRandom): void {
    const spot = this.field.groundAt(0).map.openSpot(random), dir = random.index(FaDir.COUNT), seat = body.owner >= 0 ? this.seats[body.owner] : null;
    body.entry = { x: spot.x, z: spot.z, dir, motion: FaMotion.IDLE };
    if (!seat || seat.driven) body.plan = this.planFrom({ at: 0, x: spot.x, z: spot.z, dir, seed: FaRandom.mix(this.record.seed, 100 + body.slot), goal: -1, bot: !!seat, broken: 0 });
  }

  private planFrom(start: FaPlanStart): FaPlan { return new FaPlan(this.field, this.commands, start); }

  carryOn(pose: FaPose, at: number, seed: number): FaPlan {
    return this.planFrom({ at, x: pose.x, z: pose.z, dir: pose.dir, seed, goal: -1, bot: false, broken: 0 });
  }

  pose(slot: number, time: number): FaPose {
    const body = this.bodies[slot];
    if (body.plan) return body.plan.at(time);
    return this.live.pose(body.owner) || body.entry;
  }

  detectivePose(seat: number): FaPose {
    return this.live.pose(seat) || { x: FaMap.DETECTIVE_SPAWNS[seat].x, z: FaMap.DETECTIVE_SPAWNS[seat].z, dir: 8, motion: FaMotion.IDLE };
  }

  visible(slot: number, time: number): boolean { return time >= this.bodies[slot].hiddenUntil; }

  agentsWithin(x: number, z: number, radius: number, time: number): number[] {
    return this.bodies.filter((body) => {
      if (body.owner < 0 || !this.visible(body.slot, time)) return false;
      const pose = this.pose(body.slot, time);
      return (pose.x - x) * (pose.x - x) + (pose.z - z) * (pose.z - z) <= radius * radius;
    }).map((body) => body.slot);
  }

  flashingAt(time: number): FaFlash[] { return this.flashes.filter((f) => time >= f.at && time < f.at + FaBalance.FLASH_SECONDS); }

  apply(event: FaEvent): void {
    if (this.winner) return;
    this.events.push(event);
    switch (event.k) {
      case "task": this.applyTask(event); break;
      case "hit": this.applyHit(event); break;
      case "enter": this.applyEnter(event); break;
      case "away": this.applyAway(event); break;
      case "back": this.applyBack(event); break;
      case "end": this.applyEnd(event); break;
    }
    this.onEvent(event);
  }

  private applyTask(event: Extract<FaEvent, { k: "task" }>): void {
    const seat = this.seats[event.a];
    seat.tasks++;
    seat.lastTaskAt = event.t;
    this.gauge = Math.min(FaBalance.GAUGE, this.gauge + FaBalance.TASK_GAIN);
    this.flashes.push({ station: event.s, at: event.t + FaBalance.FLASH_DELAY });
  }

  private applyHit(event: Extract<FaEvent, { k: "hit" }>): void {
    const seat = this.seats[event.d], body = this.bodies[event.b];
    seat.charges.spend(event.t);
    if (event.a < 0) {
      seat.misses++;
      seat.stunUntil = event.t + FaBalance.STUN_SECONDS;
      this.gauge = Math.min(FaBalance.GAUGE, this.gauge + FaBalance.MISS_GAIN);
      const goal = body.plan ? body.plan.goalAt(event.t) : -1;
      body.brokenUntil = event.t + FaBalance.BROKEN_SECONDS;
      body.plan = this.planFrom({ at: event.t, x: event.x, z: event.z, dir: event.r, seed: event.c, goal, bot: false, broken: FaBalance.BROKEN_SECONDS });
      return;
    }
    const agent = this.seats[event.a];
    agent.closeLife(event.t);
    agent.body = -1;
    agent.caught++;
    agent.caughtAt = event.t;
    seat.catches++;
    this.gauge = Math.max(0, this.gauge - FaBalance.CATCH_LOSS);
    const dock = event.c % FaMap.DOCKS.length;
    body.owner = -1;
    body.hiddenUntil = event.t + FaBalance.REBOOT_SECONDS;
    body.plan = this.planFrom({ at: body.hiddenUntil, x: FaMap.DOCKS[dock].x, z: FaMap.DOCKS[dock].z, dir: FaMap.DOCK_DIRS[dock], seed: event.c, goal: -1, bot: false, broken: 0 });
  }

  private applyEnter(event: Extract<FaEvent, { k: "enter" }>): void {
    const seat = this.seats[event.a], body = this.bodies[event.b];
    body.entry = this.pose(event.b, event.t);
    body.owner = event.a;
    seat.body = event.b;
    seat.aliveSince = event.t;
    body.plan = seat.driven ? this.planFrom({ at: event.t, x: body.entry.x, z: body.entry.z, dir: body.entry.dir, seed: event.c, goal: -1, bot: true, broken: 0 }) : null;
  }

  private applyAway(event: Extract<FaEvent, { k: "away" }>): void {
    const seat = this.seats[event.a];
    seat.away = true;
    if (seat.body < 0) return;
    this.bodies[seat.body].plan = this.planFrom({ at: event.t, x: event.x, z: event.z, dir: event.r, seed: event.c, goal: -1, bot: true, broken: 0 });
  }

  private applyBack(event: Extract<FaEvent, { k: "back" }>): void {
    const seat = this.seats[event.a];
    seat.away = false;
    if (seat.body < 0) return;
    const body = this.bodies[seat.body];
    body.entry = this.pose(seat.body, event.t);
    body.plan = null;
  }

  private applyEnd(event: Extract<FaEvent, { k: "end" }>): void {
    this.winner = event.w;
    this.endedAt = event.t;
    this.seats.forEach((seat) => seat.closeLife(event.t));
  }
}

interface FaAwards { robot: number; sleuth: number; worker: number }

class FaAwardJudge {
  static of(match: FaMatch): FaAwards {
    const agents = match.seats.filter((s) => s.role === "agent"), detectives = match.seats.filter((s) => s.role === "detective");
    const best = (list: FaSeat[], better: (a: FaSeat, b: FaSeat) => number, worthy: (s: FaSeat) => boolean): number => {
      const top = list.slice().sort(better).filter(worthy)[0];
      return top ? top.index : -1;
    };
    return {
      robot: best(agents, (a, b) => b.longest - a.longest || a.caught - b.caught, (s) => s.longest > 0 && s.tasks > 0),
      sleuth: best(detectives, (a, b) => b.catches - a.catches || a.misses - b.misses, (s) => s.catches > 0),
      worker: best(agents, (a, b) => b.tasks - a.tasks || a.caught - b.caught, (s) => s.tasks > 0),
    };
  }
}

class FaReferee {
  static readonly ENTER_LEAD = 0.4;
  static readonly FAR_CHOICES = 6;
  static readonly BOT_TASK_CHANCE = 0.92;
  private lastTick = 0;
  private readonly entering = new Set<number>();
  private readonly sleuths = new Map<number, FaBotSleuth>();

  constructor(readonly match: FaMatch, private readonly emit: (event: FaEvent) => void, private readonly random: FaRandom) {}

  static round(value: number): number { return Math.round(value * 1000) / 1000; }

  resumeAt(time: number): void { this.lastTick = time; }

  private send(event: FaEvent): void {
    this.match.apply(event);
    this.emit(event);
  }

  private seed(): number { return Math.floor(this.random.next() * 4294967295); }

  sleuthPose(seat: number): FaPose | null {
    const sleuth = this.sleuths.get(seat);
    return sleuth ? sleuth.pose : null;
  }

  tick(time: number): void {
    if (this.match.winner) return;
    if (this.lastTick < FaBalance.MATCH_SECONDS) this.play(Math.min(time, FaBalance.MATCH_SECONDS));
    this.checkEnd(time);
  }

  private play(time: number): void {
    const match = this.match;
    this.countBotTasks(time);
    this.bringBack(time);
    match.seats.forEach((seat) => {
      if (seat.role !== "detective" || match.winner) return;
      if (!seat.driven) { this.sleuths.delete(seat.index); return; }
      let sleuth = this.sleuths.get(seat.index);
      if (!sleuth) { sleuth = new FaBotSleuth(match, seat, match.detectivePose(seat.index), new FaRandom(this.seed())); this.sleuths.set(seat.index, sleuth); }
      const target = sleuth.tick(time, time - this.lastTick);
      if (target >= 0) this.hit(seat, target, time, sleuth.pose);
    });
    this.lastTick = time;
  }

  private checkEnd(time: number): void {
    if (this.match.winner) return;
    if (this.match.gauge >= FaBalance.GAUGE) this.send({ k: "end", t: FaReferee.round(time), w: "a" });
    else if (time >= FaBalance.MATCH_SECONDS + FaBalance.FINAL_HOLD) this.send({ k: "end", t: FaBalance.MATCH_SECONDS, w: "d" });
  }

  private countBotTasks(time: number): void {
    this.match.seats.forEach((seat) => {
      if (seat.role !== "agent" || !seat.driven || seat.body < 0 || this.match.gauge >= FaBalance.GAUGE) return;
      const plan = this.match.bodies[seat.body].plan;
      if (!plan) return;
      plan.worksDone(this.lastTick, time).forEach((leg) => {
        if (this.random.chance(FaReferee.BOT_TASK_CHANCE)) this.send({ k: "task", t: FaReferee.round(leg.t1), a: seat.index, s: leg.station, w: FaReferee.round(leg.t1 - leg.t0) });
      });
    });
  }

  private bringBack(time: number): void {
    this.match.seats.forEach((seat) => {
      if (seat.role !== "agent" || seat.body >= 0) return;
      if (time < seat.caughtAt + FaBalance.RESPAWN_SECONDS - FaReferee.ENTER_LEAD) return;
      const slot = this.farBody(time);
      if (slot < 0) return;
      this.send({ k: "enter", t: FaReferee.round(time + FaReferee.ENTER_LEAD), a: seat.index, b: slot, c: this.seed() });
    });
  }

  private farBody(time: number): number {
    const at = time + FaReferee.ENTER_LEAD, detectives = this.match.seats.filter((s) => s.role === "detective").map((s) => this.match.detectivePose(s.index));
    const list = this.match.bodies.filter((body) => body.owner < 0 && this.match.visible(body.slot, at - 1) && at > body.brokenUntil + 1).map((body) => {
      const pose = this.match.pose(body.slot, at);
      const gap = Math.min(...detectives.map((d) => Math.hypot(d.x - pose.x, d.z - pose.z)));
      return { slot: body.slot, gap: gap - (pose.motion === FaMotion.WORK ? 6 : 0) };
    }).sort((a, b) => b.gap - a.gap).slice(0, FaReferee.FAR_CHOICES);
    return list.length ? list[this.random.index(list.length)].slot : -1;
  }

  press(seatIndex: number, press: FaPress, time: number): void {
    const seat = this.match.seats[seatIndex];
    if (!seat || seat.driven || this.match.winner || time < 0 || time >= FaBalance.MATCH_SECONDS) return;
    if (press.k === "hit") this.hit(seat, press.b, time, this.match.detectivePose(seatIndex));
    else this.task(seat, press.s, press.w, time);
    this.checkEnd(time);
  }

  private hit(seat: FaSeat, slot: number, time: number, from: FaPose): void {
    const match = this.match, body = match.bodies[slot];
    if (!body || seat.role !== "detective" || time < FaBalance.GATE_SECONDS - 0.3 || time < seat.stunUntil - 0.2) return;
    if (seat.charges.at(time + 0.3) < 1 || !match.visible(slot, time) || time < body.brokenUntil) return;
    const pose = match.pose(slot, time);
    if (Math.hypot(pose.x - from.x, pose.z - from.z) > FaBalance.HAMMER_REACH + FaBalance.HAMMER_SLACK) return;
    this.send({ k: "hit", t: FaReferee.round(time), d: seat.index, b: slot, a: body.owner, x: FaReferee.round(pose.x), z: FaReferee.round(pose.z), r: pose.dir, c: this.seed() });
  }

  private task(seat: FaSeat, stationIndex: number, seconds: number, time: number): void {
    const station = this.match.map.stations[stationIndex];
    if (!station || seat.role !== "agent" || seat.body < 0 || time < FaBalance.GATE_SECONDS || time - seat.lastTaskAt < FaBalance.TASK_SLACK) return;
    const pose = this.match.pose(seat.body, time);
    if (FaMap.gapTo(station.box, pose.x, pose.z) > FaMap.WORK_REACH + 1.5) return;
    this.send({ k: "task", t: FaReferee.round(time), a: seat.index, s: stationIndex, w: FaReferee.round(Math.max(0, Math.min(20, seconds))) });
  }

  markAway(seatIndex: number, time: number, pose: FaPose | null): void {
    const seat = this.match.seats[seatIndex];
    if (!seat || seat.driven || this.match.winner) return;
    const at = pose || (seat.body >= 0 ? this.match.bodies[seat.body].entry : this.match.detectivePose(seatIndex));
    const spot = this.match.map.nudgeFree(at.x, at.z, FaMap.BODY);
    this.send({ k: "away", t: FaReferee.round(time), a: seatIndex, x: FaReferee.round(spot.x), z: FaReferee.round(spot.z), r: at.dir, c: this.seed() });
  }

  markBack(seatIndex: number, time: number): void {
    const seat = this.match.seats[seatIndex];
    if (seat && seat.away && !this.match.winner) this.send({ k: "back", t: FaReferee.round(time), a: seatIndex });
  }
}

class FaRadar {
  private pulse = 0;
  private seat = -1;
  private found: Array<{ slot: number; owner: number }> = [];

  constructor(private readonly radius: number, private readonly onSweep: (pose: FaPose) => void = () => undefined) {}

  static startOf(pulse: number): number { return FaBalance.GATE_SECONDS + pulse * FaBalance.SCAN_EVERY; }

  static nextAt(time: number): number | null {
    const pulse = Math.max(1, Math.floor((time - FaBalance.GATE_SECONDS) / FaBalance.SCAN_EVERY) + 1), at = FaRadar.startOf(pulse);
    return at < FaBalance.MATCH_SECONDS ? at : null;
  }

  watch(match: FaMatch, seat: number, pose: FaPose, time: number): number | null {
    const pulse = Math.floor((time - FaBalance.GATE_SECONDS) / FaBalance.SCAN_EVERY), age = time - FaRadar.startOf(pulse);
    if (pulse < 1 || age >= FaBalance.SCAN_SWEEP + FaBalance.SCAN_SHOW) { this.found = []; return null; }
    if (pulse !== this.pulse || seat !== this.seat) {
      this.pulse = pulse;
      this.seat = seat;
      this.found = match.agentsWithin(pose.x, pose.z, this.radius, time).map((slot) => ({ slot, owner: match.bodies[slot].owner }));
      this.onSweep(pose);
    }
    return age >= FaBalance.SCAN_SWEEP ? this.found.length : null;
  }

  unmasked(match: FaMatch, time: number): number[] {
    const age = time - FaRadar.startOf(this.pulse) - FaBalance.SCAN_SWEEP;
    if (age < 0 || age >= FaBalance.UNMASK_SECONDS) return [];
    return this.found.filter((one) => match.bodies[one.slot].owner === one.owner).map((one) => one.slot);
  }
}

class FaBotSleuth {
  static readonly KEEP_TRACK = 0.5;
  static readonly SIGHT = 9;
  static readonly ATTENTION = 0.35;
  static readonly FALSE_ALARM = 0.1;
  static readonly SURE = 0.6;
  static readonly GUESS = 0.12;
  static readonly IDLE_GUESS_SECONDS = 6;
  static readonly FORGET = 0.985;
  static readonly LATE_WORK = 1.95;
  static readonly LATE_ARRIVAL = 5;
  static readonly DISOBEYED = 0.9;
  pose: FaPose;
  private readonly suspicion = new Map<number, number>();
  private readonly workEnd = new Map<number, { station: number; at: number }>();
  private readonly wasWorking = new Map<number, number>();
  private readonly reacted = new Set<number>();
  private commandIndex = -1;
  private commandSeen = new Set<number>();
  private route: FaPoint[] = [];
  private flashesSeen = 0;
  private lastSwing = FaBalance.GATE_SECONDS;
  private nextLook = 0;
  private target = -1;
  private readonly radar = new FaRadar(FaBalance.SCAN_RADIUS);
  private unmasked: number[] = [];

  constructor(private readonly match: FaMatch, private readonly seat: FaSeat, start: FaPose, private readonly random: FaRandom) {
    this.pose = { x: start.x, z: start.z, dir: start.dir, motion: FaMotion.IDLE };
  }

  tick(time: number, dt: number): number {
    if (time < FaBalance.GATE_SECONDS || time < this.seat.stunUntil) { this.pose = { x: this.pose.x, z: this.pose.z, dir: this.pose.dir, motion: FaMotion.IDLE }; return -1; }
    if (time >= this.nextLook) { this.nextLook = time + 0.2; this.observe(time); this.scan(time); this.decide(time); }
    this.move(Math.min(0.25, dt));
    return this.swing(time);
  }

  private scan(time: number): void {
    const seen = this.radar.watch(this.match, this.seat.index, this.pose, time) === null ? [] : this.radar.unmasked(this.match, time);
    this.unmasked.forEach((slot) => { if (seen.indexOf(slot) < 0) this.suspicion.set(slot, this.random.chance(FaBotSleuth.KEEP_TRACK) ? FaBotSleuth.SURE + 0.2 : 0); });
    seen.forEach((slot) => {
      const pose = this.match.pose(slot, time);
      this.suspicion.set(slot, 3 - Math.hypot(pose.x - this.pose.x, pose.z - this.pose.z) / FaMap.HALF_X);
    });
    this.unmasked = seen;
  }

  private noticed(slot: number, moment: number): boolean {
    return new FaRandom(FaRandom.mix(this.seat.index * 977 + slot, Math.floor(moment * 10))).next() < FaBotSleuth.ATTENTION;
  }

  private add(slot: number, value: number): void { this.suspicion.set(slot, (this.suspicion.get(slot) || 0) + value); }

  private near(slot: number, time: number, radius: number): FaPose | null {
    if (!this.match.visible(slot, time)) return null;
    const pose = this.match.pose(slot, time), dx = pose.x - this.pose.x, dz = pose.z - this.pose.z;
    return dx * dx + dz * dz <= radius * radius ? pose : null;
  }

  private observe(time: number): void {
    this.suspicion.forEach((value, slot) => { if (this.match.visible(slot, time)) this.suspicion.set(slot, value * FaBotSleuth.FORGET); else this.suspicion.delete(slot); });
    const command = FaCommandPlan.activeAt(this.match.commands, time);
    if (command && command.index !== this.commandIndex) { this.commandIndex = command.index; this.reacted.clear(); this.commandSeen.clear(); }
    this.match.bodies.forEach((body) => {
      const pose = this.near(body.slot, time, FaBotSleuth.SIGHT);
      if (!pose) { this.wasWorking.delete(body.slot); return; }
      this.watchWork(body.slot, pose, time);
      if (command) this.watchCommand(body.slot, pose, time - command.at);
    });
    while (this.flashesSeen < this.match.flashes.length && this.match.flashes[this.flashesSeen].at <= time) this.readFlash(this.match.flashes[this.flashesSeen++]);
  }

  private watchWork(slot: number, pose: FaPose, time: number): void {
    const before = this.wasWorking.get(slot);
    if (pose.motion === FaMotion.WORK) {
      const station = this.match.map.stationNear(pose.x, pose.z);
      if (station) this.wasWorking.set(slot, station.index);
    } else if (before !== undefined) {
      this.workEnd.set(slot, { station: before, at: time });
      this.wasWorking.delete(slot);
    }
  }

  private watchCommand(slot: number, pose: FaPose, elapsed: number): void {
    if (elapsed < 0.4) { if (!this.commandSeen.has(slot) && this.random.chance(FaBotSleuth.FALSE_ALARM)) this.add(slot, 0.8); this.commandSeen.add(slot); return; }
    if (this.reacted.has(slot) || pose.motion === FaMotion.BROKEN) return;
    const stillWorking = elapsed > FaBotSleuth.LATE_WORK && pose.motion === FaMotion.WORK, neverCame = elapsed > FaBotSleuth.LATE_ARRIVAL && FaMap.zoneAt(pose.x, pose.z) !== "yellow" && pose.motion !== FaMotion.WALK;
    if (!stillWorking && !neverCame) return;
    this.reacted.add(slot);
    if (this.noticed(slot, this.commandIndex)) this.add(slot, FaBotSleuth.DISOBEYED);
  }

  private readFlash(flash: FaFlash): void {
    const doneAt = flash.at - FaBalance.FLASH_DELAY, station = this.match.map.stations[flash.station];
    if (Math.hypot(station.x - this.pose.x, station.z - this.pose.z) > FaBotSleuth.SIGHT + 2) return;
    const suspects: number[] = [];
    this.workEnd.forEach((end, slot) => { if (end.station === flash.station && Math.abs(end.at - doneAt) < 0.9) suspects.push(slot); });
    this.match.bodies.forEach((body) => {
      const pose = suspects.indexOf(body.slot) < 0 ? this.near(body.slot, flash.at, FaBotSleuth.SIGHT) : null;
      if (pose && Math.hypot(station.x - pose.x, station.z - pose.z) < 7 && this.noticed(body.slot, flash.at)) suspects.push(body.slot);
    });
    suspects.forEach((slot) => this.add(slot, 1.2 / Math.max(2, suspects.length)));
  }

  private decide(time: number): void {
    let best = -1, score = FaBotSleuth.GUESS;
    const idle = time - this.lastSwing > FaBotSleuth.IDLE_GUESS_SECONDS;
    this.suspicion.forEach((value, slot) => { if (value > score) { best = slot; score = value; } });
    this.target = best >= 0 && (score >= FaBotSleuth.SURE || idle) && this.seat.charges.at(time) > 0 ? best : -1;
    if (this.target >= 0) {
      const pose = this.match.pose(this.target, time);
      this.route = this.match.navigator.route(this.pose, { x: pose.x, z: pose.z }, null) || [];
    } else if (!this.route.length) {
      const station = this.match.map.stations[this.random.index(this.match.map.stations.length)];
      this.route = this.match.navigator.route(this.pose, this.match.map.workSpot(station, this.random), this.random) || [];
    }
  }

  private move(dt: number): void {
    let left = FaBalance.DETECTIVE_SPEED * dt, moved = false;
    while (left > 0 && this.route.length) {
      const goal = this.route[0], dx = goal.x - this.pose.x, dz = goal.z - this.pose.z, gap = Math.sqrt(dx * dx + dz * dz);
      const step = Math.min(left, gap), dir = gap > 0.01 ? FaDir.nearest(dx, dz) : this.pose.dir;
      const k = gap > 0 ? step / gap : 0;
      this.pose = { x: this.pose.x + dx * k, z: this.pose.z + dz * k, dir, motion: FaMotion.WALK };
      moved = true;
      left -= step;
      if (gap - step < 0.05) this.route.shift();
      else break;
    }
    if (!moved) this.pose = { x: this.pose.x, z: this.pose.z, dir: this.pose.dir, motion: FaMotion.IDLE };
  }

  private swing(time: number): number {
    if (this.target < 0 || this.seat.charges.at(time) < 1 || time - this.lastSwing < 1.2) return -1;
    if (!this.near(this.target, time, FaBalance.HAMMER_REACH - 0.2)) return -1;
    const slot = this.target;
    this.lastSwing = time;
    this.target = -1;
    this.route = [];
    this.suspicion.set(slot, -0.6);
    return slot;
  }
}
