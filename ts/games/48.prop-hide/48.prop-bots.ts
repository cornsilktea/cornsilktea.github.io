type PhPressHandler = (seat: number, press: PhPress, time: number) => void;

abstract class PhBot {
  static readonly STUCK_SECONDS = 0.5;
  private readonly navigator: PhNavigator;
  private route: PhPoint[] = [];
  private stuckFor = 0;

  constructor(protected readonly match: PhMatch, readonly seat: PhSeat, protected readonly random: PhRandom, protected readonly press: PhPressHandler) { this.navigator = new PhNavigator(match.ground); }

  abstract get pose(): PhPose;
  abstract tick(time: number, dt: number): void;
  refit(): void { return; }
  warp(pose: PhPose, time: number): void { void pose; void time; }

  protected get travelling(): boolean { return this.route.length > 0; }
  protected halt(): void { this.route = []; }

  protected head(to: PhPoint): boolean {
    this.route = this.navigator.route(this.pose, to, this.seat.body) || [];
    this.stuckFor = 0;
    return this.route.length > 0;
  }

  protected heading(): PhPoint {
    while (this.route.length && Math.hypot(this.route[0].x - this.pose.x, this.route[0].z - this.pose.z) < 0.3) this.route.shift();
    return this.route.length ? { x: this.route[0].x - this.pose.x, z: this.route[0].z - this.pose.z } : { x: 0, z: 0 };
  }

  protected noteProgress(before: PhPose, speed: number, dt: number): void {
    const moved = Math.hypot(this.pose.x - before.x, this.pose.z - before.z);
    this.stuckFor = this.travelling && moved < speed * dt * 0.25 ? this.stuckFor + dt : 0;
    if (this.stuckFor > PhBot.STUCK_SECONDS) this.halt();
  }

  protected beside(body: PhBody): PhPoint {
    const box = body.solid.box, side = this.random.index(4), reach = 0.9;
    return side === 0 ? { x: body.pose.x, z: box.z1 + reach } : side === 1 ? { x: box.x1 + reach, z: body.pose.z } : side === 2 ? { x: box.x0 - reach, z: body.pose.z } : { x: body.pose.x, z: box.z0 - reach };
  }
}

class PhHiderBot extends PhBot {
  static readonly WAIT: readonly [number, number] = [1, 4];
  static readonly LOOK_SECONDS = 0.25;
  static readonly ALARM = 13;
  static readonly GREED = 1;
  static readonly STAR_SPREAD = 0.8;
  static readonly STORM_CARE = 1.2;
  static readonly FORGET_STORM = 0.3;
  private readonly glider: PhGlider;
  private moveAt: number;
  private lookAt = 0;
  private frozen = false;
  private disguised = true;
  private awaitedBolt = -1;
  private careless = false;

  constructor(match: PhMatch, seat: PhSeat, random: PhRandom, press: PhPressHandler) {
    super(match, seat, random, press);
    this.glider = new PhGlider(match, seat);
    this.moveAt = random.between(0.4, 2.5);
  }

  get pose(): PhPose { return this.glider.pose; }
  override refit(): void { this.glider.refit(); }

  override warp(pose: PhPose, time: number): void {
    this.glider.warp(pose);
    this.halt();
    this.frozen = false;
    this.disguised = true;
    this.moveAt = time + this.random.between(1, 4);
  }

  tick(time: number, dt: number): void {
    if (!this.seat.alive) return;
    if (time >= this.lookAt) { this.lookAt = time + PhHiderBot.LOOK_SECONDS; this.frozen = this.threatened() || this.sheltering(time); }
    if (!this.travelling && !this.frozen && time >= this.moveAt && !this.gathering()) this.leave(time);
    const before = this.pose, way = this.frozen ? { x: 0, z: 0 } : this.heading();
    this.glider.step(way.x, way.z, dt);
    if (!this.frozen) this.noteProgress(before, PhBalance.HIDER_SPEED, dt);
    if (!this.travelling && !this.disguised && this.pose.still) this.disguise(time);
  }

  private threatened(): boolean {
    return this.match.seats.some((seat) => {
      if (seat.role !== "hunter") return false;
      const at = this.match.hunterPose(seat.index);
      return this.match.sight.seesPoint(this.pose, this.seat.body, PhHiderBot.ALARM, at.x, at.z);
    });
  }

  private sheltering(time: number): boolean {
    if (PhStorm.on(time)) return !this.careless;
    const next = PhStorm.next(time);
    if (next === null || next - time > PhHiderBot.STORM_CARE) return false;
    if (next !== this.awaitedBolt) { this.awaitedBolt = next; this.careless = this.random.chance(PhHiderBot.FORGET_STORM); }
    return !this.careless;
  }

  private gathering(): boolean {
    const body = this.match.bodies[this.seat.body], room = this.match.mansion.roomAt(body.pose.x, body.pose.z);
    return this.match.stars.some((star) => !!room && star.room === room.index && PhSpace.gap(body.solid.box, star.x, star.z) <= PhBalance.STAR_REACH);
  }

  private chase(): PhPoint | null {
    const far = (star: PhStar): number => Math.hypot(star.x - this.pose.x, star.z - this.pose.z), near = this.match.stars.slice().sort((a, b) => far(a) - far(b)).slice(0, 2);
    if (!near.length || !this.random.chance(PhHiderBot.GREED)) return null;
    const star = this.random.pick(near), spread = PhHiderBot.STAR_SPREAD;
    return { x: star.x + this.random.between(-spread, spread), z: star.z + this.random.between(-spread, spread) };
  }

  private leave(time: number): void {
    const wanted = this.random.pick(this.match.bodies.filter((body) => !body.gone && body.id !== this.seat.body && !PhKinds.LIST[body.kind].tall));
    this.moveAt = time + this.random.between(PhHiderBot.WAIT[0], PhHiderBot.WAIT[1]);
    this.disguised = !this.head(this.chase() || this.beside(wanted));
  }

  private disguise(time: number): void {
    this.disguised = true;
    const target = PhAim.morph(this.match, this.seat);
    if (target >= 0) this.press(this.seat.index, { k: "morph", b: target }, time);
  }
}

class PhHunterBot extends PhBot {
  static readonly LOOK_SECONDS = 0.2;
  static readonly NOTICE = 0.03;
  static readonly GUESS_SECONDS: readonly [number, number] = [9, 14];
  static readonly SWING_GAP = 1.1;
  static readonly GIVE_UP = 7;
  static readonly CURIOUS = 0.2;
  static readonly BOLT_NOTICE = 0.15;
  static readonly BOLT_RANGE = 17;
  private readonly walker: PhWalker;
  private target = -1;
  private targetSince = 0;
  private lookAt = 0;
  private guessAt: number;
  private swingAt = 0;
  private readonly cleared = new Set<number>();
  private heard: PhSpark | null = null;
  private lead: PhSpark | null = null;

  constructor(match: PhMatch, seat: PhSeat, random: PhRandom, press: PhPressHandler) {
    super(match, seat, random, press);
    this.walker = new PhWalker(match, seat);
    this.guessAt = PhBalance.HIDE_SECONDS + random.between(4, 9);
  }

  get pose(): PhPose { return this.walker.pose; }

  tick(time: number, dt: number): void {
    if (time < this.seat.stunUntil) { this.walker.stop(); return; }
    if (time >= PhBalance.HIDE_SECONDS && time >= this.lookAt) { this.lookAt = time + PhHunterBot.LOOK_SECONDS; this.look(time); }
    if (!this.travelling && this.target < 0) this.wander(time);
    const before = this.pose, way = this.heading();
    this.walker.step(way.x, way.z, dt);
    this.noteProgress(before, PhBalance.HUNTER_SPEED, dt);
    this.strike(time);
  }

  private look(time: number): void {
    if (this.target >= 0 && (this.match.bodies[this.target].gone || time - this.targetSince > PhHunterBot.GIVE_UP)) this.target = -1;
    this.listen(time);
    const bolt = PhStorm.on(time), seen = this.match.bodies.filter((body) => !this.cleared.has(body.id) && (this.match.sees(this.seat, body) || (bolt && !body.gone && Math.hypot(body.pose.x - this.pose.x, body.pose.z - this.pose.z) < PhHunterBot.BOLT_RANGE))), moving = seen.filter((body) => !body.pose.still);
    if (moving.length && this.target < 0 && this.random.chance(bolt ? PhHunterBot.BOLT_NOTICE : PhHunterBot.NOTICE)) this.pick(moving[0].id, time);
    else if (this.target < 0 && time >= this.guessAt && seen.length) { this.guessAt = time + this.random.between(PhHunterBot.GUESS_SECONDS[0], PhHunterBot.GUESS_SECONDS[1]); this.pick(this.suspect(seen).id, time); }
    if (this.target >= 0) this.approach();
  }

  private listen(time: number): void {
    const spark = this.match.sparks[this.match.sparks.length - 1];
    if (!spark || spark === this.heard) return;
    this.heard = spark;
    if (this.target >= 0 || !this.random.chance(PhHunterBot.CURIOUS) || !this.head(spark)) return;
    this.lead = spark;
    this.guessAt = time + Math.max(0, Math.hypot(spark.x - this.pose.x, spark.z - this.pose.z) - 4) / PhBalance.HUNTER_SPEED;
  }

  private suspect(seen: readonly PhBody[]): PhBody {
    const lead = this.lead;
    this.lead = null;
    return lead ? seen.reduce((best, body) => (PhSpace.gap(body.solid.box, lead.x, lead.z) < PhSpace.gap(best.solid.box, lead.x, lead.z) ? body : best)) : this.random.pick(seen);
  }

  private pick(id: number, time: number): void { this.target = id; this.targetSince = time; }

  private approach(): void {
    const body = this.match.bodies[this.target];
    if (PhSpace.gap(body.solid.box, this.pose.x, this.pose.z) < 1.3) { this.halt(); return; }
    this.head(body.pose);
  }

  private wander(time: number): void {
    const { rooms } = this.match.mansion, room = (time < PhBalance.HIDE_SECONDS ? rooms[PhMansion.HALL] : this.random.pick(rooms)).box;
    this.head({ x: this.random.between(room.x0 + 2, room.x1 - 2), z: this.random.between(room.z0 + 2, room.z1 - 2) });
  }

  private strike(time: number): void {
    if (this.target < 0 || time < this.swingAt || this.seat.charges.at(time) < 1) return;
    const body = this.match.bodies[this.target];
    if (body.gone || PhSpace.gap(body.solid.box, this.pose.x, this.pose.z) > PhBalance.HAMMER_REACH - 0.3 || !this.match.sees(this.seat, body)) return;
    this.swingAt = time + PhHunterBot.SWING_GAP;
    this.target = -1;
    this.halt();
    this.press(this.seat.index, { k: "hit", b: body.id }, time);
    if (!body.gone) this.cleared.add(body.id);
  }
}

class PhBotCrew {
  private readonly bots = new Map<number, PhBot>();

  constructor(private readonly match: PhMatch, private readonly press: PhPressHandler, private readonly seed: number) { this.enlist(); }

  enlist(): void {
    this.match.seats.forEach((seat) => {
      if (!seat.driven) { this.bots.delete(seat.index); return; }
      if (this.bots.has(seat.index)) return;
      const random = new PhRandom(PhRandom.mix(this.seed, 500 + seat.index + 16 * this.match.events.length));
      this.bots.set(seat.index, seat.role === "hunter" ? new PhHunterBot(this.match, seat, random, this.press) : new PhHiderBot(this.match, seat, random, this.press));
    });
  }

  pose(seat: number): PhPose | null { const bot = this.bots.get(seat); return bot ? bot.pose : null; }
  refit(seat: number): void { const bot = this.bots.get(seat); if (bot) bot.refit(); }
  warp(seat: number, pose: PhPose, time: number): void { const bot = this.bots.get(seat); if (bot) bot.warp(pose, time); }
  tick(time: number, dt: number): void { if (time >= 0) this.bots.forEach((bot) => bot.tick(time, dt)); }
}
