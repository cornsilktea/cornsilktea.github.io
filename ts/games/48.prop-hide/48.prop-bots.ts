type PhPressHandler = (seat: number, press: PhPress, time: number) => void;

abstract class PhBot {
  static readonly STUCK_SECONDS = 0.5;
  static readonly WRIGGLE_WAYS = 16;
  static readonly WRIGGLE_STEPS = 10;
  static readonly WRIGGLE_STEP = 0.12;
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
    if (this.stuckFor <= PhBot.STUCK_SECONDS) return;
    this.stuckFor = 0;
    this.squeeze();
  }

  protected squeeze(): void { this.route = [this.wayOut()]; }

  private wayOut(): PhPoint {
    const { ground } = this.match, hunter = this.seat.role === "hunter";
    let best: PhPoint = this.pose, most = -Infinity;
    for (let way = 0; way < PhBot.WRIGGLE_WAYS; way++) {
      const angle = way / PhBot.WRIGGLE_WAYS * Math.PI * 2, dx = Math.sin(angle) * PhBot.WRIGGLE_STEP, dz = Math.cos(angle) * PhBot.WRIGGLE_STEP;
      let at: PhPoint = this.pose;
      for (let k = 0; k < PhBot.WRIGGLE_STEPS; k++) at = ground.slide(at, dx, dz, this.seat.body, hunter);
      const merit = Math.hypot(at.x - this.pose.x, at.z - this.pose.z) + Math.min(1, ground.clearance(at.x, at.z, this.seat.body)) + this.random.between(0, 0.4);
      if (merit > most) { best = at; most = merit; }
    }
    return best;
  }

  protected beside(body: PhBody): PhPoint {
    const box = body.solid.box, side = this.random.index(4), reach = 0.9;
    return side === 0 ? { x: body.pose.x, z: box.z1 + reach } : side === 1 ? { x: box.x1 + reach, z: body.pose.z } : side === 2 ? { x: box.x0 - reach, z: body.pose.z } : { x: body.pose.x, z: box.z0 - reach };
  }
}

class PhHiderBot extends PhBot {
  static readonly LOOK_SECONDS = 0.2;
  static readonly STAR_SPREAD = 0.85;
  static readonly STORM_CARE = 1.2;
  static readonly FORGET_STORM = 0.3;
  static readonly URGENT_SECONDS = 14;
  static readonly RELAX: readonly [number, number] = [4, 12];
  static readonly DOOR_STEP = 0.45;
  static readonly PEEK: readonly [number, number] = [0.7, 2];
  static readonly CALM_SECONDS = 0.8;
  static readonly LANDING_SECONDS = 3;
  static readonly SURVEY: readonly [number, number] = [3, 9];
  static readonly RESTYLE = 0.92;
  private readonly glider: PhGlider;
  private readonly nature: PhNature;
  private readonly alarm: PhAlarm;
  private readonly choice: PhStarChoice;
  private moveAt: number;
  private lookAt = 0;
  private mood: PhMood = "free";
  private arriving = false;
  private stillUntil = -Infinity;
  private restingSince = 0;
  private awaitedBolt = -1;
  private careless = false;
  private room = -1;
  private restAfterStar: number;
  private peekAt = Infinity;
  private peekUntil = -Infinity;

  constructor(match: PhMatch, seat: PhSeat, random: PhRandom, press: PhPressHandler) {
    super(match, seat, random, press);
    this.glider = new PhGlider(match, seat);
    this.nature = new PhNature(random);
    this.alarm = new PhAlarm(match, seat, this.nature);
    this.choice = new PhStarChoice(match, seat, this.alarm, this.nature);
    this.moveAt = random.between(0.4, 3);
    this.restAfterStar = this.pause();
  }

  get pose(): PhPose { return this.glider.pose; }
  override refit(): void { this.glider.refit(); }

  override warp(pose: PhPose, time: number): void {
    this.glider.warp(pose);
    this.halt();
    this.alarm.reset();
    this.mood = "free";
    this.restingSince = time;
    this.arriving = false;
    this.moveAt = time + this.random.between(0.8, 3);
  }

  tick(time: number, dt: number): void {
    if (!this.seat.alive) return;
    if (time >= this.lookAt) { this.lookAt = time + PhHiderBot.LOOK_SECONDS; this.judge(time); }
    if (this.pose.still && this.gathering()) this.moveAt = Math.max(this.moveAt, time + this.restAfterStar);
    else if (!this.travelling && this.mood === "free" && time >= this.moveAt + (this.arriving ? PhHiderBot.LANDING_SECONDS : 0)) this.leave(time);
    const before = this.pose, resting = this.mood === "still" || (this.mood === "free" && this.peeking(time)), way = resting ? { x: 0, z: 0 } : this.heading();
    this.glider.step(way.x, way.z, dt);
    if (!resting) this.noteProgress(before, PhBalance.HIDER_SPEED, dt);
    if (!this.travelling && this.arriving && this.pose.still) this.arrive(time);
  }

  private pause(): number { return this.random.between(PhHiderBot.RELAX[0], PhHiderBot.RELAX[1]) * (1.4 - 0.8 * this.nature.bold); }

  private urgent(time: number): boolean { return PhBalance.MATCH_SECONDS - time < PhHiderBot.URGENT_SECONDS && this.match.score < PhBalance.STAR_GOAL; }

  private judge(time: number): void {
    this.alarm.look(this.pose, time);
    const mood = this.alarm.mood(time, this.urgent(time));
    if (mood === "flee") { if (this.mood !== "flee" || !this.travelling) this.flee(time); return; }
    if (this.mood === "flee" && this.travelling && this.alarm.nearest(time)) return;
    if (this.sheltering(time) || mood === "still") { if (this.mood !== "still") this.stillUntil = time + PhHiderBot.CALM_SECONDS; this.mood = "still"; }
    else if (time >= this.stillUntil) this.mood = mood;
  }

  private flee(time: number): void {
    const hunter = this.alarm.nearest(time), door = hunter ? this.alarm.escape(hunter) : null, { mansion } = this.match, here = mansion.roomAt(this.pose.x, this.pose.z);
    if (!door || !here) return;
    const beyond = mansion.rooms[door.rooms[0] === here.index ? door.rooms[1] : door.rooms[0]], twins = this.twinsIn(beyond).sort((p, q) => Math.hypot(p.pose.x - door.x, p.pose.z - door.z) - Math.hypot(q.pose.x - door.x, q.pose.z - door.z)).slice(0, 5);
    this.mood = twins.length && this.head(this.beside(this.random.pick(twins))) ? "flee" : "still";
    this.arriving = true;
  }

  private peeking(time: number): boolean {
    const room = this.match.mansion.roomAt(this.pose.x, this.pose.z);
    if (room && room.index !== this.room) {
      if (this.room >= 0 && !this.urgent(time) && this.random.chance(0.8 - 0.6 * this.nature.bold)) this.peekAt = time + PhHiderBot.DOOR_STEP;
      this.room = room.index;
    }
    if (time >= this.peekAt) { this.peekAt = Infinity; this.peekUntil = time + this.random.between(PhHiderBot.PEEK[0], PhHiderBot.PEEK[1]); }
    return time < this.peekUntil;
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

  private blends(room: PhRoom | null): boolean { return !!room && PhLayout.belongs(room.name, this.match.bodies[this.seat.body].kind); }

  private twinsIn(room: PhRoom): PhBody[] { return this.match.bodies.filter((body) => !body.gone && body.id !== this.seat.body && !PhKinds.LIST[body.kind].tall && PhLayout.belongs(room.name, body.kind) && PhSpace.holds(room.box, body.pose.x, body.pose.z)); }

  private leave(time: number): void {
    const urgent = this.urgent(time), star = this.choice.pick(this.pose, this.random, time, urgent, time - this.restingSince), room = star ? this.match.mansion.rooms[star.room] : null;
    this.restAfterStar = urgent ? 0.2 : this.pause();
    this.moveAt = time + (urgent ? 0.3 : 1);
    if (star) this.restingSince = time;
    if (!star || !room) { if (time < PhBalance.HIDE_SECONDS) this.settleIn(time); return; }
    const twins = urgent || this.blends(room) || !this.random.chance(PhHiderBot.RESTYLE) ? [] : this.twinsIn(room).sort((a, b) => Math.hypot(a.pose.x - star.x, a.pose.z - star.z) - Math.hypot(b.pose.x - star.x, b.pose.z - star.z)).slice(0, 3), spread = PhHiderBot.STAR_SPREAD;
    this.arriving = this.head(twins.length ? this.beside(this.random.pick(twins)) : { x: star.x + this.random.between(-spread, spread), z: star.z + this.random.between(-spread, spread) });
    if (!this.arriving) this.squeeze();
  }

  private settleIn(time: number): void {
    const near = this.match.mansion.rooms.filter((room) => room.index !== PhMansion.HALL && Math.hypot((room.box.x0 + room.box.x1) / 2 - this.pose.x, (room.box.z0 + room.box.z1) / 2 - this.pose.z) < 24), twins = this.twinsIn(this.random.pick(near));
    this.moveAt = time + this.random.between(2, 6);
    if (twins.length) this.arriving = this.head(this.beside(this.random.pick(twins)));
  }

  private arrive(time: number): void {
    const own = this.match.bodies[this.seat.body], room = this.match.mansion.roomAt(own.pose.x, own.pose.z), chased = this.mood === "flee";
    this.arriving = false;
    this.moveAt = Math.max(this.moveAt, time + this.nature.react + (this.urgent(time) ? 0 : this.random.between(PhHiderBot.SURVEY[0], PhHiderBot.SURVEY[1]) * (1.4 - 0.8 * this.nature.bold)));
    if (chased) { this.mood = "still"; this.moveAt = time + this.random.between(1.5, 3.5); }
    if (!room || (this.blends(room) && !chased && !this.random.chance(0.15))) return;
    const close = this.match.bodies.filter((body) => !body.gone && body !== own && body.kind !== own.kind && PhSpace.gap(body.solid.box, own.pose.x, own.pose.z) < PhBalance.MORPH_REACH && this.match.sees(this.seat, body));
    const fitting = close.filter((body) => PhLayout.belongs(room.name, body.kind) && !PhKinds.LIST[body.kind].tall), target = fitting.length ? this.random.pick(fitting) : chased && close.length ? this.random.pick(close) : null;
    if (target) this.press(this.seat.index, { k: "morph", b: target.id }, time);
  }
}

class PhHunterBot extends PhBot {
  static readonly LOOK_SECONDS = 0.2;
  static readonly SURE = 0.5;
  static readonly CAREFUL = 0.8;
  static readonly LAST_SURE = 0.35;
  static readonly BORED_SECONDS: readonly [number, number] = [11, 17];
  static readonly SWING_GAP = 1.1;
  static readonly AIM_SECONDS: readonly [number, number] = [0.15, 0.4];
  static readonly GIVE_UP = 6;
  static readonly REROUTE_SECONDS = 0.35;
  static readonly LEAD_SECONDS = 7;
  static readonly FOLLOW_LEAD = 0.6;
  static readonly LEAD_FAR = 30;
  static readonly PEEK: readonly [number, number] = [0.3, 0.9];
  static readonly BOLT_RANGE = 17;
  static readonly BOXED_SECONDS = 0.8;
  private readonly walker: PhWalker;
  private readonly nature: PhNature;
  private readonly suspicion: PhSuspicion;
  private target = -1;
  private targetSince = 0;
  private routedAt = -Infinity;
  private lookAt = 0;
  private aimedAt = Infinity;
  private swingAt = 0;
  private boredAt: number;
  private restUntil = -Infinity;
  private wandering = false;
  private usedLead: PhLead | null = null;
  private boxedSince = Infinity;

  constructor(match: PhMatch, seat: PhSeat, random: PhRandom, press: PhPressHandler) {
    super(match, seat, random, press);
    this.walker = new PhWalker(match, seat);
    this.nature = new PhNature(random);
    this.suspicion = new PhSuspicion(match, random, this.nature);
    this.boredAt = PhBalance.HIDE_SECONDS + this.patience();
  }

  get pose(): PhPose { return this.walker.pose; }

  private patience(): number { return this.random.between(PhHunterBot.BORED_SECONDS[0], PhHunterBot.BORED_SECONDS[1]); }

  tick(time: number, dt: number): void {
    if (time < this.seat.stunUntil) { this.walker.stop(); return; }
    if (time >= PhBalance.HIDE_SECONDS && time >= this.lookAt) { this.lookAt = time + PhHunterBot.LOOK_SECONDS; this.look(time); }
    if (!this.travelling && this.target < 0) this.patrol(time);
    const before = this.pose, way = time < this.restUntil && this.target < 0 ? { x: 0, z: 0 } : this.heading();
    this.walker.step(way.x, way.z, dt);
    if (way.x || way.z) this.noteProgress(before, PhBalance.HUNTER_SPEED, dt);
    this.strike(time);
  }

  private seen(bolt: boolean): PhBody[] {
    return this.match.bodies.filter((body) => this.match.sees(this.seat, body) || (bolt && !body.gone && Math.hypot(body.pose.x - this.pose.x, body.pose.z - this.pose.z) < PhHunterBot.BOLT_RANGE));
  }

  private look(time: number): void {
    const bolt = PhStorm.on(time), seen = this.seen(bolt);
    this.suspicion.look(this.pose, seen, time, PhHunterBot.LOOK_SECONDS, bolt);
    if (this.target >= 0) this.review(time);
    if (this.target < 0) this.choose(seen, time);
    if (this.target < 0) this.breakOut(seen, time);
    if (this.target < 0) this.follow(time);
    if (this.target >= 0) this.approach(time);
  }

  private review(time: number): void {
    const body = this.match.bodies[this.target];
    if (!body.gone && time - this.targetSince <= PhHunterBot.GIVE_UP && this.match.sees(this.seat, body)) return;
    if (!body.gone && time - this.targetSince > PhHunterBot.GIVE_UP) this.suspicion.settle(body, 0);
    this.drop();
  }

  private drop(): void { this.target = -1; this.aimedAt = Infinity; this.halt(); }

  private bar(time: number): number {
    const charges = this.seat.charges.at(time);
    if (charges < 1) return Infinity;
    return charges < PhBalance.CHARGES ? PhHunterBot.CAREFUL : time > PhBalance.MATCH_SECONDS - PhBalance.LAST_SECONDS ? PhHunterBot.LAST_SURE : PhHunterBot.SURE;
  }

  private choose(seen: readonly PhBody[], time: number): void {
    const bar = this.bar(time), bored = time >= this.boredAt && bar < Infinity;
    let best: PhBody | null = null, most = -Infinity;
    for (const body of seen) {
      const score = this.suspicion.ofBody(body, time), merit = score - Math.hypot(body.pose.x - this.pose.x, body.pose.z - this.pose.z) * 0.03;
      if (score < (bored ? 0.02 : bar) || merit <= most) continue;
      best = body;
      most = merit;
    }
    if (best) this.chase(best, time);
  }

  private chase(body: PhBody, time: number): void {
    this.target = body.id;
    this.targetSince = time;
    this.aimedAt = Infinity;
    this.routedAt = -Infinity;
  }

  private breakOut(seen: readonly PhBody[], time: number): void {
    if (time - this.boxedSince < PhHunterBot.BOXED_SECONDS || this.seat.charges.at(time) < 1) return;
    const near = seen.filter((body) => this.suspicion.ofBody(body, time) > 0).sort((a, b) => PhSpace.gap(a.solid.box, this.pose.x, this.pose.z) - PhSpace.gap(b.solid.box, this.pose.x, this.pose.z))[0];
    if (near) this.chase(near, time);
  }

  private follow(time: number): void {
    const lead = this.suspicion.lead;
    if (!lead || lead === this.usedLead) return;
    this.usedLead = lead;
    if (time - lead.at > PhHunterBot.LEAD_SECONDS || Math.hypot(lead.x - this.pose.x, lead.z - this.pose.z) > PhHunterBot.LEAD_FAR || !this.random.chance(PhHunterBot.FOLLOW_LEAD) || this.mateCloser(lead)) return;
    this.wandering = this.head(lead);
  }

  private mateCloser(at: PhPoint): boolean {
    const far = Math.hypot(at.x - this.pose.x, at.z - this.pose.z);
    return this.mates().some((mate) => Math.hypot(at.x - mate.x, at.z - mate.z) < far);
  }

  private mates(): PhPose[] { return this.match.seats.filter((seat) => seat.role === "hunter" && seat !== this.seat).map((seat) => this.match.hunterPose(seat.index)); }

  private approach(time: number): void {
    const body = this.match.bodies[this.target];
    if (PhSpace.gap(body.solid.box, this.pose.x, this.pose.z) < 1.3) { this.halt(); return; }
    if (this.travelling && time - this.routedAt < PhHunterBot.REROUTE_SECONDS) return;
    if (this.travelling && body.pose.still) return;
    this.routedAt = time;
    if (!this.head(body.pose)) { this.suspicion.settle(body, 0); this.drop(); }
  }

  private patrol(time: number): void {
    const { rooms } = this.match.mansion;
    if (this.wandering) { this.wandering = false; this.restUntil = time + this.random.between(PhHunterBot.PEEK[0], PhHunterBot.PEEK[1]); }
    if (time < this.restUntil) return;
    const mates = this.mates(), merit = (room: PhRoom): number => {
      const x = (room.box.x0 + room.box.x1) / 2, z = (room.box.z0 + room.box.z1) / 2;
      return Math.min(40, time - this.suspicion.lastVisit(room.index)) - Math.hypot(x - this.pose.x, z - this.pose.z) * 0.7 - (mates.some((mate) => Math.hypot(mate.x - x, mate.z - z) < 11) ? 16 : 0) + this.random.between(0, 9);
    };
    const goal = (time < PhBalance.HIDE_SECONDS ? rooms[PhMansion.HALL] : rooms.map((room) => ({ room, merit: merit(room) })).sort((a, b) => b.merit - a.merit)[0].room).box;
    this.wandering = this.head({ x: this.random.between(goal.x0 + 4, goal.x1 - 4), z: this.random.between(goal.z0 + 3.5, goal.z1 - 3.5) });
    this.boxedSince = this.wandering ? Infinity : Math.min(this.boxedSince, time);
  }

  private strike(time: number): void {
    if (this.target < 0 || time < this.swingAt || this.seat.charges.at(time) < 1) return;
    const body = this.match.bodies[this.target];
    if (body.gone || PhSpace.gap(body.solid.box, this.pose.x, this.pose.z) > PhBalance.HAMMER_REACH - 0.3 || !this.match.sees(this.seat, body)) { this.aimedAt = Infinity; return; }
    if (this.aimedAt === Infinity) this.aimedAt = time + this.random.between(PhHunterBot.AIM_SECONDS[0], PhHunterBot.AIM_SECONDS[1]);
    if (time < this.aimedAt) return;
    this.swingAt = time + PhHunterBot.SWING_GAP;
    this.boredAt = time + this.patience();
    this.drop();
    this.press(this.seat.index, { k: "hit", b: body.id }, time);
    if (!body.gone) this.suspicion.settle(body, -1);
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
