type PhRole = "hunter" | "hider";

interface PhSeatRecord { id: string; nick: string; bot: boolean; look?: CharacterLook | null }
interface PhMatchRecord { id: number; seed: number; startAt: number; seats: PhSeatRecord[] }
interface PhPose { x: number; z: number; yaw: number; still: boolean }

type PhEvent =
  | { k: "morph"; t: number; s: number; to: number }
  | { k: "catch"; t: number; h: number; b: number; s: number; x: number; z: number }
  | { k: "miss"; t: number; h: number; b: number; x: number; z: number }
  | { k: "star"; t: number; n: number; x: number; z: number }
  | { k: "take"; t: number; s: number; n: number; x: number; z: number }
  | { k: "back"; t: number; s: number; to: number; x: number; z: number; q: number }
  | { k: "away"; t: number; s: number }
  | { k: "here"; t: number; s: number }
  | { k: "end"; t: number; w: PhRole };

type PhPress = { k: "hit"; b: number } | { k: "morph"; b: number };

class PhBalance {
  static readonly HUNTERS = 2;
  static readonly HIDERS = 6;
  static readonly SEATS = 8;
  static readonly INTRO_SECONDS = 4;
  static readonly HIDE_SECONDS = 10;
  static readonly MATCH_SECONDS = 90;
  static readonly LAST_SECONDS = 15;
  static readonly HUNTER_SPEED = 5.2;
  static readonly HIDER_SPEED = 3.8;
  static readonly HUNTER_SIGHT = 12;
  static readonly HIDER_SIGHT = 15;
  static readonly SIGHT_FADE = 0.2;
  static readonly MORPH_REACH = 2;
  static readonly MORPH_COOLDOWN = 1;
  static readonly HAMMER_REACH = 2;
  static readonly HAMMER_FRONT = 0.2;
  static readonly REACH_SLACK = 1.6;
  static readonly CHARGES = 2;
  static readonly CHARGE_SECONDS = 5;
  static readonly STUN_SECONDS = 2;
  static readonly SHAKE_SECONDS = 0.6;
  static readonly SETTLE_SECONDS = 0.25;
  static readonly STAR_GOAL = 12;
  static readonly STARS_OUT = 4;
  static readonly STAR_REACH = 1.5;
  static readonly STAR_SECONDS = 3;
  static readonly SPARK_SECONDS = 3;
  static readonly RETURN_SECONDS = 5;
  static readonly AWAY_SECONDS = 1;
  static readonly BOLTS: readonly number[] = [30, 50, 70];
  static readonly BOLT_SECONDS = 1;
  static readonly BOLT_WARNING = 3;

  static roleOf(seat: number): PhRole { return seat < PhBalance.HUNTERS ? "hunter" : "hider"; }
  static sightOf(role: PhRole): number { return role === "hunter" ? PhBalance.HUNTER_SIGHT : PhBalance.HIDER_SIGHT; }
}

type PhAwardName = "furniture" | "rich" | "sharp";

class PhAwardJudge {
  static of(match: PhMatch): Readonly<Record<PhAwardName, number>> {
    const hidden = (seat: PhSeat): number => seat.log.at(match.endedAt).longest;
    return {
      furniture: PhAwardJudge.best(match, "hider", (seat) => [hidden(seat), seat.stars]),
      rich: PhAwardJudge.best(match, "hider", (seat) => [seat.stars, -seat.caught, hidden(seat)]),
      sharp: PhAwardJudge.best(match, "hunter", (seat) => [seat.catches, -seat.misses]),
    };
  }

  private static best(match: PhMatch, role: PhRole, marks: (seat: PhSeat) => number[]): number {
    const order = match.seats.filter((seat) => seat.role === role).map((seat) => ({ seat, marks: marks(seat) })).sort((a, b) => a.marks.reduce((diff, mark, k) => diff || b.marks[k] - mark, 0) || a.seat.index - b.seat.index);
    return order[0].marks[0] > 0 ? order[0].seat.index : -1;
  }
}

interface PhTurnCandidate { id: string; gap: number }

class PhHunterTurn {
  static readonly LONELY_GAP = 3;
  static readonly PAIR_PEOPLE = 4;

  static pick(people: readonly PhTurnCandidate[], seed: number): string[] {
    const random = new PhRandom(PhRandom.mix(seed, 0x7A6));
    const order = random.shuffle(people.slice().sort((a, b) => (a.id < b.id ? -1 : 1))).sort((a, b) => b.gap - a.gap);
    if (order.length === 1) return order[0].gap >= PhHunterTurn.LONELY_GAP ? [order[0].id] : [];
    return order.slice(0, order.length < PhHunterTurn.PAIR_PEOPLE ? 1 : PhBalance.HUNTERS).map((one) => one.id);
  }

  static next(gap: number, role: PhRole): number { return role === "hunter" ? 0 : Math.max(0, Math.floor(gap)) + 1; }
}

class PhRoster {
  static readonly BOT_NICKS: readonly string[] = ["호박", "촛대", "방석", "찻잔", "빗자루", "양초", "단추", "솥뚜껑"];

  static build(people: readonly PhSeatRecord[], hunters: readonly string[]): PhSeatRecord[] {
    const front = people.filter((one) => hunters.indexOf(one.id) >= 0).slice(0, PhBalance.HUNTERS), rest = people.filter((one) => front.indexOf(one) < 0).slice(0, PhBalance.HIDERS), seats: PhSeatRecord[] = [];
    let bots = 0;
    const bot = (): PhSeatRecord => { const nick = PhRoster.BOT_NICKS[bots % PhRoster.BOT_NICKS.length]; bots++; return { id: "bot" + bots, nick, bot: true, look: null }; };
    for (let k = 0; k < PhBalance.HUNTERS; k++) seats.push(front[k] || bot());
    for (let k = 0; k < PhBalance.HIDERS; k++) seats.push(rest[k] || bot());
    return seats;
  }
}

class PhCharges {
  private count = PhBalance.CHARGES;
  private since = 0;

  private settle(time: number): void {
    while (this.count < PhBalance.CHARGES && time - this.since >= PhBalance.CHARGE_SECONDS) { this.count++; this.since += PhBalance.CHARGE_SECONDS; }
  }

  at(time: number): number { this.settle(time); return this.count; }

  progress(time: number): number {
    this.settle(time);
    return this.count >= PhBalance.CHARGES ? 1 : Math.max(0, Math.min(1, (time - this.since) / PhBalance.CHARGE_SECONDS));
  }

  spend(time: number): void {
    this.settle(time);
    if (this.count >= PhBalance.CHARGES) this.since = time;
    this.count = Math.max(0, this.count - 1);
  }
}

interface PhHideRecord { longest: number; kind: number; seconds: number }

class PhHideLog {
  private longest = 0;
  private bestKind = -1;
  private bestSeconds = 0;
  private worn = -1;
  private wornFrom = 0;
  private hiddenFrom = 0;

  private static counted(time: number): number { return Math.max(PhBalance.HIDE_SECONDS, time); }

  start(kind: number, time: number): void { this.worn = kind; this.wornFrom = this.hiddenFrom = PhHideLog.counted(time); }

  change(kind: number, time: number): void {
    this.keep(this.at(time));
    this.worn = kind;
    this.wornFrom = PhHideLog.counted(time);
  }

  stop(time: number): void {
    this.keep(this.at(time));
    this.worn = -1;
  }

  private keep(record: PhHideRecord): void {
    this.longest = record.longest;
    this.bestKind = record.kind;
    this.bestSeconds = record.seconds;
  }

  at(time: number): PhHideRecord {
    if (this.worn < 0) return { longest: this.longest, kind: this.bestKind, seconds: this.bestSeconds };
    const until = PhHideLog.counted(time), held = until - this.wornFrom, better = held > this.bestSeconds;
    return { longest: Math.max(this.longest, until - this.hiddenFrom), kind: better ? this.worn : this.bestKind, seconds: better ? held : this.bestSeconds };
  }
}

class PhSeat {
  readonly role: PhRole;
  readonly charges = new PhCharges();
  readonly log = new PhHideLog();
  away = false;
  hereAt = -Infinity;
  lives = 0;
  captor = -1;
  body = -1;
  caughtAt = -1;
  catches = 0;
  misses = 0;
  stars = 0;
  caught = 0;
  stunUntil = -Infinity;
  morphedAt = -Infinity;

  constructor(readonly index: number, readonly record: PhSeatRecord) { this.role = PhBalance.roleOf(index); }

  get alive(): boolean { return this.caughtAt < 0; }
  get driven(): boolean { return this.record.bot || this.away; }
  get sight(): number { return PhBalance.sightOf(this.role); }
}

class PhBody {
  gone = false;
  shakenAt = -Infinity;
  pose: PhPose;
  solid: PhSolid;

  constructor(readonly id: number, public kind: number, fit: PhFit, readonly owner: number) {
    this.pose = { x: fit.x, z: fit.z, yaw: PhQuarter.yaw(fit.q), still: true };
    this.solid = PhBody.solidOf(id, kind, this.pose);
  }

  private static solidOf(id: number, kind: number, pose: PhPose): PhSolid {
    const q = PhQuarter.nearest(pose.yaw);
    return { id, kind, q, box: PhKinds.box(kind, pose.x, pose.z, q) };
  }

  follow(pose: PhPose): void { this.pose = pose; this.solid = PhBody.solidOf(this.id, this.kind, pose); }
}

interface PhPoseSource { seatPose(seat: number): PhPose | null }

class PhMatch {
  static readonly FURNISH_TRIES = 60;
  static readonly LAYOUT_TRIES = 6;
  readonly mansion: PhMansion;
  readonly ground: PhGround;
  readonly sight: PhSight;
  readonly seats: readonly PhSeat[];
  readonly bodies: readonly PhBody[];
  readonly events: PhEvent[] = [];
  readonly stars: PhStar[] = [];
  readonly sparks: PhSpark[] = [];
  score = 0;
  starSerial = 0;
  lastStarRoom = -1;
  winner: PhRole | null = null;
  endedAt = -1;
  onEvent: (event: PhEvent) => void = () => undefined;
  private solids: PhSolid[] = [];
  private screens: PhSolid[] = [];

  constructor(readonly record: PhMatchRecord, private readonly source: PhPoseSource, mansion: PhMansion = new PhMansion()) {
    this.mansion = mansion;
    this.ground = new PhGround(mansion);
    this.sight = new PhSight(this.ground);
    this.seats = record.seats.map((seat, index) => new PhSeat(index, seat));
    this.bodies = this.furnish();
    this.ground.solids = () => this.solids;
    this.sight.screens = () => this.screens;
    this.seats.forEach((seat) => { if (seat.role === "hider") seat.log.start(this.bodies[seat.body].kind, 0); });
    this.refresh(0);
  }

  private furnish(): PhBody[] {
    let spots: PhSpot[] = [];
    this.ground.gatesOpen = true;
    for (let attempt = 0; attempt < PhMatch.FURNISH_TRIES; attempt++) {
      if (attempt % PhMatch.LAYOUT_TRIES === 0) spots = PhLayout.build(this.mansion, PhRandom.mix(this.record.seed, attempt));
      const bodies = this.people(spots, new PhRandom(PhRandom.mix(this.record.seed, 0xB0D1 + attempt)));
      if (bodies && this.touchable(bodies)) return bodies;
    }
    throw new Error("시작 자리를 찾지 못했습니다: " + this.record.seed);
  }

  private touchable(bodies: readonly PhBody[]): boolean {
    const touch = new PhTouch(this.ground);
    return bodies.every((body) => touch.reaches(body.solid.box));
  }

  private people(spots: readonly PhSpot[], random: PhRandom): PhBody[] | null {
    const total = spots.length + PhBalance.HIDERS;
    const ids = random.shuffle(Array.from({ length: total }, (_, k) => k)), bodies: PhBody[] = spots.map((spot, k) => new PhBody(ids[k], spot.kind, spot, -1));
    const rooms = random.shuffle(this.mansion.rooms.map((room) => room.index).filter((index) => index !== PhMansion.HALL));
    this.ground.solids = () => bodies.map((body) => body.solid);
    const settled = this.seats.filter((seat) => seat.role === "hider").every((seat, k) => {
      const twin = random.pick(spots.filter((spot) => spot.room === rooms[k])), fit = this.ground.settle(twin.kind, twin.x, twin.z, PhQuarter.yaw(twin.q), -1);
      if (!fit || this.mansion.roomAt(fit.x, fit.z) !== this.mansion.rooms[twin.room]) return false;
      seat.body = ids[spots.length + k];
      bodies.push(new PhBody(seat.body, twin.kind, fit, seat.index));
      return true;
    });
    return settled ? bodies.sort((a, b) => a.id - b.id) : null;
  }

  refresh(time: number): void {
    this.ground.gatesOpen = time >= PhBalance.HIDE_SECONDS;
    this.solids = [];
    this.screens = [];
    for (const body of this.bodies) {
      if (body.gone) continue;
      if (body.owner >= 0) { const pose = this.source.seatPose(body.owner); if (pose) body.follow(pose); }
      if (body.pose.still) this.solids.push(body.solid);
      if (PhKinds.LIST[body.kind].tall) this.screens.push(body.solid);
    }
  }

  hunterPose(seat: number): PhPose { return this.source.seatPose(seat) || { x: PhMansion.HUNTER_SPAWNS[seat].x, z: PhMansion.HUNTER_SPAWNS[seat].z, yaw: Math.PI, still: true }; }
  poseOf(seat: PhSeat): PhPose { return seat.role === "hunter" ? this.hunterPose(seat.index) : this.bodies[seat.body].pose; }

  sees(seat: PhSeat, body: PhBody): boolean { return !body.gone && this.sight.sees(this.poseOf(seat), seat.body, seat.sight, body.solid); }

  apply(event: PhEvent): void {
    if (this.winner) return;
    this.events.push(event);
    switch (event.k) {
      case "morph": this.applyMorph(event); break;
      case "catch": this.applyCatch(event); break;
      case "miss": this.applyMiss(event); break;
      case "star": this.applyStar(event); break;
      case "take": this.applyTake(event); break;
      case "back": this.applyBack(event); break;
      case "away": this.seats[event.s].away = true; break;
      case "here": this.seats[event.s].away = false; this.seats[event.s].hereAt = event.t; break;
      case "end": this.applyEnd(event); break;
    }
    this.onEvent(event);
  }

  private applyEnd(event: Extract<PhEvent, { k: "end" }>): void {
    this.winner = event.w;
    this.endedAt = event.t;
    this.seats.forEach((seat) => { if (seat.role === "hider" && seat.alive) seat.log.stop(event.t); });
  }

  private applyMorph(event: Extract<PhEvent, { k: "morph" }>): void {
    const seat = this.seats[event.s], body = this.bodies[seat.body];
    seat.morphedAt = event.t;
    seat.log.change(event.to, event.t);
    body.kind = event.to;
    body.follow(body.pose);
  }

  private applyCatch(event: Extract<PhEvent, { k: "catch" }>): void {
    const hunter = this.seats[event.h];
    hunter.charges.spend(event.t);
    hunter.catches++;
    const prey = this.seats[event.s];
    prey.caughtAt = event.t;
    prey.captor = event.h;
    prey.caught++;
    prey.log.stop(event.t);
    this.bodies[event.b].gone = true;
  }

  private applyMiss(event: Extract<PhEvent, { k: "miss" }>): void {
    const hunter = this.seats[event.h];
    hunter.charges.spend(event.t);
    hunter.misses++;
    hunter.stunUntil = event.t + PhBalance.STUN_SECONDS;
    this.bodies[event.b].shakenAt = event.t;
  }

  private applyStar(event: Extract<PhEvent, { k: "star" }>): void {
    const room = this.mansion.roomAt(event.x, event.z);
    this.stars.push({ n: event.n, x: event.x, z: event.z, room: room ? room.index : -1 });
    this.starSerial = event.n + 1;
  }

  private applyTake(event: Extract<PhEvent, { k: "take" }>): void {
    const at = this.stars.findIndex((star) => star.n === event.n);
    if (at >= 0) this.lastStarRoom = this.stars.splice(at, 1)[0].room;
    this.sparks.push({ t: event.t, x: event.x, z: event.z });
    this.seats[event.s].stars++;
    this.score++;
  }

  private applyBack(event: Extract<PhEvent, { k: "back" }>): void {
    const seat = this.seats[event.s], body = this.bodies[seat.body];
    seat.caughtAt = -1;
    seat.lives++;
    seat.log.start(event.to, event.t);
    body.gone = false;
    body.kind = event.to;
    body.follow({ x: event.x, z: event.z, yaw: PhQuarter.yaw(event.q), still: true });
  }
}

class PhAim {
  static hammer(match: PhMatch, seat: PhSeat): number {
    const from = match.hunterPose(seat.index), fx = Math.sin(from.yaw), fz = Math.cos(from.yaw);
    let best = -1, score = Infinity;
    for (const body of match.bodies) {
      const box = body.solid.box, gap = PhSpace.gap(box, from.x, from.z);
      if (body.gone || gap > PhBalance.HAMMER_REACH) continue;
      const dx = Math.max(box.x0, Math.min(box.x1, from.x)) - from.x, dz = Math.max(box.z0, Math.min(box.z1, from.z)) - from.z, far = Math.hypot(dx, dz), front = far < 0.05 ? 1 : (dx * fx + dz * fz) / far;
      const mark = gap + (1 - front) * 1.6;
      if (front < PhBalance.HAMMER_FRONT || mark >= score || !match.sees(seat, body)) continue;
      best = body.id;
      score = mark;
    }
    return best;
  }

  static morph(match: PhMatch, seat: PhSeat): number {
    const own = match.bodies[seat.body], from = own.pose;
    let best = -1, score = PhBalance.MORPH_REACH;
    for (const body of match.bodies) {
      if (body.gone || body === own || body.kind === own.kind) continue;
      const gap = PhSpace.gap(body.solid.box, from.x, from.z);
      if (gap >= score || !match.sees(seat, body)) continue;
      best = body.id;
      score = gap;
    }
    return best;
  }
}

class PhReferee {
  private readonly gathers = new Map<number, PhGather>();

  constructor(readonly match: PhMatch, private readonly emit: (event: PhEvent) => void) {}

  static round(value: number): number { return Math.round(value * 1000) / 1000; }

  private send(event: PhEvent): void {
    this.match.apply(event);
    this.emit(event);
  }

  tick(time: number): void {
    if (this.match.winner) return;
    if (time >= PhBalance.MATCH_SECONDS) { this.send({ k: "end", t: PhBalance.MATCH_SECONDS, w: "hunter" }); return; }
    if (time < PhBalance.HIDE_SECONDS) return;
    this.welcomeBack(time);
    this.collect(time);
    if (!this.match.winner) this.hang(time);
  }

  markAway(index: number, time: number): void { if (!this.match.winner && !this.match.seats[index].driven) this.send({ k: "away", t: PhReferee.round(time), s: index }); }
  markHere(index: number, time: number): void { if (!this.match.winner && this.match.seats[index].away) this.send({ k: "here", t: PhReferee.round(time), s: index }); }

  private dice(): PhRandom { return new PhRandom(PhRandom.mix(this.match.record.seed, 7000 + this.match.events.length)); }

  private welcomeBack(time: number): void {
    for (const seat of this.match.seats) {
      if (seat.alive || time - seat.caughtAt < PhBalance.RETURN_SECONDS) continue;
      const spot = new PhReturner(this.match).pick(seat, this.dice());
      if (spot) this.send({ k: "back", t: PhReferee.round(time), s: seat.index, to: spot.kind, x: spot.x, z: spot.z, q: spot.q });
    }
  }

  private gatherOf(seat: PhSeat): PhGather {
    const kept = this.gathers.get(seat.index), one = kept || new PhGather();
    if (!kept) this.gathers.set(seat.index, one);
    return one;
  }

  private collect(time: number): void {
    for (const seat of this.match.seats) {
      if (seat.role !== "hider" || this.match.winner) continue;
      const gather = this.gatherOf(seat), hold = gather.track(this.match, seat, time);
      if (!hold || hold.progress < 1) continue;
      gather.reset();
      this.send({ k: "take", t: PhReferee.round(time), s: seat.index, n: hold.star.n, x: hold.star.x, z: hold.star.z });
      if (this.match.score >= PhBalance.STAR_GOAL) this.send({ k: "end", t: PhReferee.round(time), w: "hider" });
    }
  }

  private hang(time: number): void {
    if (this.match.stars.length >= PhBalance.STARS_OUT) return;
    const placer = new PhStarPlacer(this.match);
    while (this.match.stars.length < PhBalance.STARS_OUT) {
      const at = placer.pick(this.dice());
      if (!at) return;
      this.send({ k: "star", t: PhReferee.round(time), n: this.match.starSerial, x: at.x, z: at.z });
    }
  }

  press(seatIndex: number, press: PhPress, time: number): void {
    const seat = this.match.seats[seatIndex], body = this.match.bodies[press.b];
    if (!seat || !body || body.gone || this.match.winner || time < 0 || time >= PhBalance.MATCH_SECONDS) return;
    if (press.k === "hit") this.hit(seat, body, time);
    else this.morph(seat, body, time);
    this.tick(time);
  }

  private hit(seat: PhSeat, body: PhBody, time: number): void {
    if (seat.role !== "hunter") return;
    const from = this.match.hunterPose(seat.index);
    if (time < PhBalance.HIDE_SECONDS || time < seat.stunUntil || seat.charges.at(time) < 1) return;
    if (PhSpace.gap(body.solid.box, from.x, from.z) > PhBalance.HAMMER_REACH + PhBalance.REACH_SLACK || this.walled(from, body)) return;
    const x = PhReferee.round(body.pose.x), z = PhReferee.round(body.pose.z), t = PhReferee.round(time);
    if (body.owner >= 0) this.send({ k: "catch", t, h: seat.index, b: body.id, s: body.owner, x, z });
    else this.send({ k: "miss", t, h: seat.index, b: body.id, x, z });
  }

  private morph(seat: PhSeat, body: PhBody, time: number): void {
    if (seat.role !== "hider" || !seat.alive || time - seat.morphedAt < PhBalance.MORPH_COOLDOWN) return;
    const own = this.match.bodies[seat.body];
    if (body === own || body.kind === own.kind || this.walled(own.pose, body)) return;
    if (PhSpace.gap(body.solid.box, own.pose.x, own.pose.z) > PhBalance.MORPH_REACH + PhBalance.REACH_SLACK) return;
    this.send({ k: "morph", t: PhReferee.round(time), s: seat.index, to: body.kind });
  }

  private walled(from: PhPoint, body: PhBody): boolean { return !this.match.sight.sees(from, -1, 50, { id: body.id, box: body.solid.box }) && !this.match.sight.seesPoint(from, body.id, 50, body.pose.x, body.pose.z); }
}

class PhGlider {
  static readonly TURN = 9;
  pose: PhPose;
  private goal: PhFit | null = null;
  private from: PhPose;
  private age = 0;

  constructor(private readonly match: PhMatch, private readonly seat: PhSeat) {
    this.pose = match.bodies[seat.body].pose;
    this.from = this.pose;
  }

  private get kind(): number { return this.match.bodies[this.seat.body].kind; }

  refit(): void { this.land(); }

  warp(pose: PhPose): void { this.pose = this.from = pose; this.goal = null; }

  private get crowded(): boolean {
    const { bodies, seats } = this.match, box = bodies[this.seat.body].solid.box;
    return seats.some((other) => other.role === "hider" && other.index < this.seat.index && !bodies[other.body].gone && bodies[other.body].pose.still && PhSpace.overlap(bodies[other.body].solid.box, box));
  }

  step(dx: number, dz: number, dt: number): void {
    const length = Math.hypot(dx, dz);
    if (this.pose.still && length <= 0.001 && this.crowded) this.land();
    if (length > 0.001) this.glide(dx / length, dz / length, dt);
    else if (!this.pose.still) this.rest(dt);
  }

  private glide(dx: number, dz: number, dt: number): void {
    this.goal = null;
    const far = PhBalance.HIDER_SPEED * dt, at = this.match.ground.slide(this.pose, dx * far, dz * far, this.seat.body, false);
    this.pose = { x: at.x, z: at.z, yaw: PhGlider.toward(this.pose.yaw, Math.atan2(dx, dz), PhGlider.TURN * dt), still: false };
  }

  static toward(yaw: number, target: number, limit: number): number {
    let turn = (target - yaw) % (Math.PI * 2);
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    return yaw + Math.max(-limit, Math.min(limit, turn));
  }

  private land(): void {
    this.goal = this.match.ground.settle(this.kind, this.pose.x, this.pose.z, this.pose.yaw, this.seat.body);
    this.from = this.pose;
    this.age = 0;
    this.pose = { x: this.pose.x, z: this.pose.z, yaw: this.pose.yaw, still: false };
  }

  private rest(dt: number): void {
    if (!this.goal) this.land();
    const goal = this.goal;
    if (!goal) return;
    this.age += dt;
    const k = Math.min(1, this.age / PhBalance.SETTLE_SECONDS), ease = k * (2 - k);
    if (k >= 1) {
      if (!this.match.ground.fits(this.kind, goal.x, goal.z, goal.q, this.seat.body)) { this.land(); return; }
      this.pose = { x: goal.x, z: goal.z, yaw: PhQuarter.yaw(goal.q), still: true };
      this.goal = null;
      return;
    }
    this.pose = { x: this.from.x + (goal.x - this.from.x) * ease, z: this.from.z + (goal.z - this.from.z) * ease, yaw: PhGlider.toward(this.from.yaw, PhQuarter.yaw(goal.q), Math.PI * ease), still: false };
  }
}

class PhWalker {
  static readonly TURN = 14;
  pose: PhPose;

  constructor(private readonly match: PhMatch, private readonly seat: PhSeat) { this.pose = match.hunterPose(seat.index); }

  step(dx: number, dz: number, dt: number): void {
    const length = Math.hypot(dx, dz);
    if (length < 0.001) { this.stop(); return; }
    const far = PhBalance.HUNTER_SPEED * dt, at = this.match.ground.slide(this.pose, dx / length * far, dz / length * far, -1, true);
    this.pose = { x: at.x, z: at.z, yaw: PhGlider.toward(this.pose.yaw, Math.atan2(dx, dz), PhWalker.TURN * dt), still: false };
  }

  warp(pose: PhPose): void { this.pose = pose; }
  stop(): void { if (!this.pose.still) this.pose = { x: this.pose.x, z: this.pose.z, yaw: this.pose.yaw, still: true }; }
}
