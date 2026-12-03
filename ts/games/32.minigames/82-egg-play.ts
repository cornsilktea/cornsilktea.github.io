interface EggScramblePositionSnapshot {
  readonly x: number;
  readonly z: number;
  readonly vx: number;
  readonly vz: number;
  readonly yaw: number;
  readonly dashUntil: number;
  readonly sentAt: number;
}

class EggScrambleRunner {
  x: number;
  z: number;
  vx = 0;
  vz = 0;
  yaw: number;
  dashUntil = 0;
  dashReadyAt = 0;
  dashX = 0;
  dashZ = 0;
  steerX = 0;
  steerZ = 0;
  speedFactor = 1;
  wasDashing = false;
  private goal: EggScramblePositionSnapshot;

  constructor(readonly participant: MatchParticipant, x: number, z: number) {
    this.x = x;
    this.z = z;
    this.yaw = Math.atan2(-x, -z);
    this.goal = { x, z, vx: 0, vz: 0, yaw: this.yaw, dashUntil: 0, sentAt: 0 };
  }

  get id(): string { return this.participant.id; }

  isDashing(t: number): boolean { return t < this.dashUntil; }
  speed(): number { return Math.hypot(this.vx, this.vz); }

  steer(x: number, z: number, factor: number): void {
    this.steerX = x;
    this.steerZ = z;
    this.speedFactor = factor;
  }

  dashCooldownLeft(t: number): number {
    return MathUtil.clamp((this.dashReadyAt - t) / EggScrambleRules.DASH_COOLDOWN_MS, 0, 1);
  }

  canDash(t: number, carrying: boolean): boolean {
    return !carrying && t >= this.dashReadyAt && !this.isDashing(t);
  }

  tryDash(t: number, dirX: number, dirZ: number, carrying: boolean): boolean {
    if (!this.canDash(t, carrying)) return false;
    const direction = this.dashDirection(dirX, dirZ);
    this.dashX = direction.x;
    this.dashZ = direction.z;
    this.dashUntil = t + EggScrambleRules.DASH_TIME_MS;
    this.dashReadyAt = t + EggScrambleRules.DASH_COOLDOWN_MS;
    this.yaw = Math.atan2(direction.x, direction.z);
    return true;
  }

  endDash(t: number): void {
    if (this.isDashing(t)) this.dashUntil = t;
  }

  observe(snapshot: EggScramblePositionSnapshot): void {
    if (snapshot.sentAt >= this.goal.sentAt) this.goal = snapshot;
  }

  stepObserved(dt: number, t: number): void {
    const goal = this.goal;
    const age = MathUtil.clamp((t - goal.sentAt) / 1000, 0, EggScrambleRules.OBSERVE_EXTRAPOLATE_S);
    const targetX = goal.x + goal.vx * age, targetZ = goal.z + goal.vz * age;
    if (MathUtil.distance(targetX, targetZ, this.x, this.z) > EggScrambleRules.OBSERVE_SNAP_DISTANCE) {
      this.x = targetX;
      this.z = targetZ;
    } else {
      const ratio = Math.min(1, dt * EggScrambleRules.OBSERVE_SMOOTHING);
      this.x += (targetX - this.x) * ratio;
      this.z += (targetZ - this.z) * ratio;
    }
    this.vx = goal.vx;
    this.vz = goal.vz;
    this.yaw = goal.yaw;
    this.dashUntil = goal.dashUntil;
  }

  private dashDirection(dirX: number, dirZ: number): EggScrambleSpot {
    const candidates = [{ x: dirX, z: dirZ }, { x: this.vx, z: this.vz }, { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }];
    const chosen = candidates.find((candidate) => Math.hypot(candidate.x, candidate.z) > 0.1) || { x: 0, z: 1 };
    const length = Math.hypot(chosen.x, chosen.z);
    return { x: chosen.x / length, z: chosen.z / length };
  }
}

class EggScrambleMovement {
  constructor(private readonly grid: EggScrambleHexGrid) {}

  advance(runner: EggScrambleRunner, dt: number, t: number, carrying: boolean): void {
    if (carrying) runner.endDash(t);
    const dashing = runner.isDashing(t);
    if (dashing) {
      runner.vx = runner.dashX * EggScrambleRules.DASH_SPEED;
      runner.vz = runner.dashZ * EggScrambleRules.DASH_SPEED;
    } else {
      if (runner.wasDashing) this.limitSpeed(runner, EggScrambleRules.DASH_EXIT_SPEED);
      this.accelerate(runner, dt, carrying);
    }
    runner.wasDashing = dashing;
    this.integrate(runner, dt);
    if (runner.speed() > 0.6) runner.yaw = Math.atan2(runner.vx, runner.vz);
  }

  place(runner: EggScrambleRunner): void {
    const inside = this.grid.clampInside(runner.x, runner.z, EggScrambleRules.BODY_RADIUS);
    runner.x = inside.x;
    runner.z = inside.z;
  }

  private integrate(runner: EggScrambleRunner, dt: number): void {
    const travel = runner.speed() * dt;
    const steps = Math.max(1, Math.ceil(travel / EggScrambleRules.MOVE_SUBSTEP));
    for (let step = 0; step < steps; step++) {
      const wantX = runner.x + runner.vx * dt / steps, wantZ = runner.z + runner.vz * dt / steps;
      const inside = this.grid.clampInside(wantX, wantZ, EggScrambleRules.BODY_RADIUS);
      runner.x = inside.x;
      runner.z = inside.z;
    }
  }

  private accelerate(runner: EggScrambleRunner, dt: number, carrying: boolean): void {
    const steerLength = Math.hypot(runner.steerX, runner.steerZ);
    const top = EggScrambleRules.MAX_SPEED * runner.speedFactor * (carrying ? EggScrambleRules.CARRY_SPEED_FACTOR : 1);
    const moving = steerLength > 0.01;
    const wantX = moving ? runner.steerX / steerLength * top : 0;
    const wantZ = moving ? runner.steerZ / steerLength * top : 0;
    const gapX = wantX - runner.vx, gapZ = wantZ - runner.vz;
    const gap = Math.hypot(gapX, gapZ);
    const allowed = (moving ? EggScrambleRules.ACCEL : EggScrambleRules.FRICTION) * dt;
    if (gap <= allowed) {
      runner.vx = wantX;
      runner.vz = wantZ;
    } else {
      runner.vx += gapX / gap * allowed;
      runner.vz += gapZ / gap * allowed;
    }
  }

  private limitSpeed(runner: EggScrambleRunner, limit: number): void {
    const speed = runner.speed();
    if (speed <= limit) return;
    runner.vx *= limit / speed;
    runner.vz *= limit / speed;
  }
}

class EggScramblePositionCodec {
  private static readonly FIELD_COUNT = 7;

  static encode(runner: EggScrambleRunner, t: number): string {
    return [
      MathUtil.round2(runner.x), MathUtil.round2(runner.z), MathUtil.round2(runner.vx), MathUtil.round2(runner.vz),
      MathUtil.round2(runner.yaw), Math.round(runner.dashUntil), Math.round(t)
    ].join(",");
  }

  static decode(raw: unknown): EggScramblePositionSnapshot | null {
    const parts = String(raw).split(",").map((part) => +part);
    if (parts.length < EggScramblePositionCodec.FIELD_COUNT || parts.some((part) => !isFinite(part))) return null;
    return { x: parts[0], z: parts[1], vx: parts[2], vz: parts[3], yaw: parts[4], dashUntil: parts[5], sentAt: parts[6] };
  }
}

interface EggScrambleSituation {
  readonly now: number;
  readonly arena: EggScrambleArena;
  readonly board: EggScrambleBoard;
}

class EggScrambleIntent {
  static readonly IDLE = new EggScrambleIntent(0, 0, false, false);

  constructor(readonly x: number, readonly z: number, readonly dash: boolean, readonly moving: boolean) {}

  static toward(x: number, z: number, dash: boolean): EggScrambleIntent {
    return new EggScrambleIntent(x, z, dash, true);
  }
}

abstract class EggScrambleBehavior {
  abstract readonly forced: boolean;
  abstract desire(self: EggScrambleRunner, situation: EggScrambleSituation): number;
  abstract intent(self: EggScrambleRunner, situation: EggScrambleSituation, random: RandomRange): EggScrambleIntent;

  protected distance(self: EggScrambleRunner, spot: EggScrambleSpot): number {
    return MathUtil.distance(self.x, self.z, spot.x, spot.z);
  }

  protected rivalCloser(self: EggScrambleRunner, situation: EggScrambleSituation, spot: EggScrambleSpot): boolean {
    const mine = this.distance(self, spot);
    return situation.arena.runners().some((other) => other !== self && !situation.board.isCarrying(other.id) && MathUtil.distance(other.x, other.z, spot.x, spot.z) < mine * 0.7);
  }
}

class EggScrambleReturnBehavior extends EggScrambleBehavior {
  readonly forced = true;

  desire(self: EggScrambleRunner, situation: EggScrambleSituation): number {
    return situation.board.isCarrying(self.id) ? EggScrambleAiTuning.RETURN_DESIRE : 0;
  }

  intent(self: EggScrambleRunner, situation: EggScrambleSituation): EggScrambleIntent {
    const home = situation.arena.nestSpot(self.id);
    return home ? EggScrambleIntent.toward(home.x, home.z, false) : EggScrambleIntent.IDLE;
  }
}

class EggScrambleHuntBehavior extends EggScrambleBehavior {
  readonly forced = true;

  desire(self: EggScrambleRunner, situation: EggScrambleSituation): number {
    return this.prey(self, situation) ? EggScrambleAiTuning.HUNT_DESIRE : 0;
  }

  intent(self: EggScrambleRunner, situation: EggScrambleSituation, random: RandomRange): EggScrambleIntent {
    const prey = this.prey(self, situation);
    if (!prey) return EggScrambleIntent.IDLE;
    const x = prey.x + prey.vx * EggScrambleAiTuning.HUNT_LEAD_S, z = prey.z + prey.vz * EggScrambleAiTuning.HUNT_LEAD_S;
    const distance = MathUtil.distance(self.x, self.z, x, z);
    const dash = distance >= EggScrambleAiTuning.HUNT_DASH_MIN && distance <= EggScrambleAiTuning.HUNT_DASH_MAX && random.chance(EggScrambleAiTuning.HUNT_DASH_CHANCE);
    return EggScrambleIntent.toward(x, z, dash);
  }

  private prey(self: EggScrambleRunner, situation: EggScrambleSituation): EggScrambleRunner | null {
    if (situation.board.isCarrying(self.id) || !self.canDash(situation.now, false)) return null;
    let best: EggScrambleRunner | null = null;
    let bestDistance = EggScrambleAiTuning.HUNT_RANGE;
    situation.arena.runners().forEach((other) => {
      if (other === self || !situation.board.isCarrying(other.id)) return;
      const distance = MathUtil.distance(self.x, self.z, other.x, other.z);
      if (distance < bestDistance && situation.arena.grid.lineClear(self.x, self.z, other.x, other.z, EggScrambleRules.BODY_RADIUS)) {
        best = other;
        bestDistance = distance;
      }
    });
    return best;
  }
}

class EggScrambleGatherBehavior extends EggScrambleBehavior {
  readonly forced = false;

  desire(self: EggScrambleRunner, situation: EggScrambleSituation): number {
    const target = this.target(self, situation);
    return target ? target.score : 0;
  }

  intent(self: EggScrambleRunner, situation: EggScrambleSituation): EggScrambleIntent {
    const target = this.target(self, situation);
    return target ? EggScrambleIntent.toward(target.egg.x, target.egg.z, false) : EggScrambleIntent.IDLE;
  }

  private target(self: EggScrambleRunner, situation: EggScrambleSituation): { egg: EggScrambleEgg; score: number } | null {
    if (situation.board.isCarrying(self.id)) return null;
    let best: { egg: EggScrambleEgg; score: number } | null = null;
    situation.board.fieldEggs().forEach((egg) => {
      if (egg.lockedFor(self.id, situation.now)) return;
      const weight = egg.isGold() ? EggScrambleAiTuning.GOLD_WEIGHT : 1;
      let score = EggScrambleAiTuning.GATHER_WEIGHT * weight / (1 + this.distance(self, egg) * EggScrambleAiTuning.DISTANCE_WEIGHT);
      if (this.rivalCloser(self, situation, egg)) score /= EggScrambleAiTuning.RIVAL_CLOSER_PENALTY;
      if (!best || score > best.score) best = { egg, score };
    });
    return best;
  }
}

class EggScrambleStealBehavior extends EggScrambleBehavior {
  readonly forced = false;

  constructor(private readonly greed: number) {
    super();
  }

  desire(self: EggScrambleRunner, situation: EggScrambleSituation): number {
    const target = this.target(self, situation);
    return target ? target.score : 0;
  }

  intent(self: EggScrambleRunner, situation: EggScrambleSituation): EggScrambleIntent {
    const target = this.target(self, situation);
    return target ? EggScrambleIntent.toward(target.spot.x, target.spot.z, false) : EggScrambleIntent.IDLE;
  }

  private target(self: EggScrambleRunner, situation: EggScrambleSituation): { spot: EggScrambleSpot; score: number } | null {
    if (situation.board.isCarrying(self.id) || this.greed <= 0) return null;
    let best: { spot: EggScrambleSpot; score: number } | null = null;
    situation.arena.runners().forEach((owner) => {
      const nest = situation.board.nest(owner.id);
      const spot = situation.arena.nestSpot(owner.id);
      if (owner === self || !nest || !spot) return;
      const travelMs = this.distance(self, spot) / EggScrambleRules.MAX_SPEED * 1000;
      const value = nest.stealableValue(situation.now + travelMs);
      if (value === 0) return;
      const guarded = MathUtil.distance(owner.x, owner.z, spot.x, spot.z) < EggScrambleAiTuning.STEAL_GUARD_DISTANCE;
      const leader = situation.board.scoreOf(owner.id) >= situation.board.scoreOf(self.id) ? 1.3 : 0.8;
      const score = EggScrambleAiTuning.STEAL_WEIGHT * this.greed * value * leader / (1 + this.distance(self, spot) * EggScrambleAiTuning.DISTANCE_WEIGHT) / (guarded ? 3 : 1);
      if (!best || score > best.score) best = { spot, score };
    });
    return best;
  }
}

class EggScrambleWanderBehavior extends EggScrambleBehavior {
  readonly forced = false;

  desire(): number {
    return EggScrambleAiTuning.WANDER_DESIRE;
  }

  intent(self: EggScrambleRunner, situation: EggScrambleSituation, random: RandomRange): EggScrambleIntent {
    return EggScrambleIntent.toward(random.between(-2, 2), random.between(-2, 2), false);
  }
}

abstract class EggScrambleDriver {
  abstract simulatesHere(): boolean;

  protected abstract decide(runner: EggScrambleRunner, situation: EggScrambleSituation): void;

  advance(runner: EggScrambleRunner, dt: number, situation: EggScrambleSituation, movement: EggScrambleMovement): void {
    if (this.simulatesHere()) {
      this.decide(runner, situation);
      movement.advance(runner, dt, situation.now, situation.board.isCarrying(runner.id));
    } else {
      runner.stepObserved(dt, situation.now);
    }
  }
}

class EggScrambleLocalDriver extends EggScrambleDriver {
  constructor(private readonly movement: MovementSource) {
    super();
  }

  simulatesHere(): boolean {
    return true;
  }

  protected decide(runner: EggScrambleRunner): void {
    const axis = this.movement.axis();
    runner.steer(axis.x, axis.z, 1);
  }
}

class EggScrambleRemoteDriver extends EggScrambleDriver {
  simulatesHere(): boolean {
    return false;
  }

  protected decide(): void {
    return;
  }
}

class EggScrambleAiDriver extends EggScrambleDriver {
  private intent = EggScrambleIntent.IDLE;
  private waypoint: EggScrambleSpot = { x: 0, z: 0 };
  private chosen: EggScrambleBehavior | null = null;
  private chosenUntil = 0;
  private nextThinkAt = 0;

  constructor(
    private readonly behaviors: readonly EggScrambleBehavior[],
    private readonly host: HostGate,
    private readonly random: RandomRange,
    private readonly path: EggScrambleHexPath
  ) {
    super();
  }

  simulatesHere(): boolean {
    return this.host.isHost();
  }

  protected decide(runner: EggScrambleRunner, situation: EggScrambleSituation): void {
    if (situation.now >= this.nextThinkAt) this.think(runner, situation);
    if (!this.intent.moving) {
      runner.steer(0, 0, 0);
      return;
    }
    if (MathUtil.distance(runner.x, runner.z, this.waypoint.x, this.waypoint.z) < EggScrambleAiTuning.WAYPOINT_REACHED) this.route(runner);
    const dx = this.waypoint.x - runner.x, dz = this.waypoint.z - runner.z;
    const length = Math.hypot(dx, dz);
    if (length < EggScrambleAiTuning.MIN_LENGTH) runner.steer(0, 0, 0);
    else runner.steer(dx / length, dz / length, EggScrambleAiTuning.SPEED_FACTOR);
  }

  private think(runner: EggScrambleRunner, situation: EggScrambleSituation): void {
    this.nextThinkAt = situation.now + this.random.between(EggScrambleAiTuning.THINK_MIN_MS, EggScrambleAiTuning.THINK_MAX_MS);
    const behavior = this.pick(runner, situation);
    this.intent = behavior.intent(runner, situation, this.random);
    this.route(runner);
    if (!this.intent.dash) return;
    const dx = this.intent.x - runner.x, dz = this.intent.z - runner.z;
    const noise = this.random.between(-EggScrambleAiTuning.AIM_NOISE, EggScrambleAiTuning.AIM_NOISE);
    runner.tryDash(situation.now, dx * Math.cos(noise) - dz * Math.sin(noise), dx * Math.sin(noise) + dz * Math.cos(noise), situation.board.isCarrying(runner.id));
  }

  private route(runner: EggScrambleRunner): void {
    this.waypoint = this.intent.moving ? this.path.waypoint(runner.x, runner.z, this.intent.x, this.intent.z, EggScrambleRules.BODY_RADIUS) : { x: runner.x, z: runner.z };
  }

  private pick(runner: EggScrambleRunner, situation: EggScrambleSituation): EggScrambleBehavior {
    const scored = this.behaviors.map((behavior) => ({ behavior, desire: behavior.desire(runner, situation) })).filter((entry) => entry.desire > 0);
    const forced = scored.filter((entry) => entry.behavior.forced).sort((a, b) => b.desire - a.desire)[0];
    if (forced) return this.remember(forced.behavior, situation.now);
    const best = scored.sort((a, b) => b.desire - a.desire)[0];
    const kept = this.chosen && situation.now < this.chosenUntil ? scored.find((entry) => entry.behavior === this.chosen) : undefined;
    if (kept && kept.desire * EggScrambleAiTuning.SWITCH_RATIO >= best.desire) return kept.behavior;
    return this.remember(best.behavior, situation.now);
  }

  private remember(behavior: EggScrambleBehavior, now: number): EggScrambleBehavior {
    if (behavior !== this.chosen) {
      this.chosen = behavior;
      this.chosenUntil = now + EggScrambleAiTuning.COMMIT_MS;
    }
    return behavior;
  }
}

class EggScrambleDriverFactory {
  private static readonly GREED_BY_SLOT: readonly number[] = [0.6, 1, 0.3, 0.8, 0.45, 1.1];

  constructor(
    private readonly localId: string,
    private readonly movement: MovementSource,
    private readonly host: HostGate,
    private readonly random: RandomSource,
    private readonly path: EggScrambleHexPath
  ) {}

  create(participant: MatchParticipant): EggScrambleDriver {
    if (participant.id === this.localId) return new EggScrambleLocalDriver(this.movement);
    if (participant.ai) return this.ai(participant);
    return new EggScrambleRemoteDriver();
  }

  ai(participant: MatchParticipant): EggScrambleDriver {
    const greed = EggScrambleDriverFactory.GREED_BY_SLOT[participant.slot % EggScrambleDriverFactory.GREED_BY_SLOT.length];
    const behaviors: EggScrambleBehavior[] = [
      new EggScrambleReturnBehavior(), new EggScrambleHuntBehavior(), new EggScrambleGatherBehavior(),
      new EggScrambleStealBehavior(greed), new EggScrambleWanderBehavior()
    ];
    return new EggScrambleAiDriver(behaviors, this.host, new RandomRange(this.random), this.path);
  }
}

class EggScrambleContestant {
  constructor(readonly runner: EggScrambleRunner, public driver: EggScrambleDriver, readonly nestTile: EggScrambleTile, readonly nestSpot: EggScrambleSpot) {}
}

class EggScrambleArena {
  private readonly contestants: EggScrambleContestant[];
  private readonly byId = new Map<string, EggScrambleContestant>();
  private readonly departed = new Set<string>();

  constructor(readonly grid: EggScrambleHexGrid, participants: readonly MatchParticipant[], private readonly drivers: EggScrambleDriverFactory, seed: number) {
    const tiles = EggScrambleNestSites.assign(grid, participants.map((participant) => participant.id), seed);
    this.contestants = participants.map((participant) => {
      const tile = tiles.get(participant.id) || grid.cornerTile(0);
      const spot = grid.centerOf(tile);
      const runner = new EggScrambleRunner(participant, spot.x * 0.9, spot.z * 0.9);
      return new EggScrambleContestant(runner, drivers.create(participant), tile, spot);
    });
    this.contestants.forEach((contestant) => this.byId.set(contestant.runner.id, contestant));
  }

  all(): readonly EggScrambleContestant[] {
    return this.contestants;
  }

  runners(): EggScrambleRunner[] {
    return this.contestants.map((contestant) => contestant.runner);
  }

  ids(): string[] {
    return this.contestants.map((contestant) => contestant.runner.id);
  }

  get(id: string): EggScrambleContestant | null {
    return this.byId.get(id) || null;
  }

  nestSpot(id: string): EggScrambleSpot | null {
    const contestant = this.byId.get(id);
    return contestant ? contestant.nestSpot : null;
  }

  isDeparted(id: string): boolean {
    return this.departed.has(id);
  }

  markDeparted(id: string): boolean {
    const contestant = this.byId.get(id);
    if (!contestant || this.departed.has(id)) return false;
    this.departed.add(id);
    contestant.driver = this.drivers.ai(contestant.runner.participant);
    return true;
  }
}

interface EggScrambleOutlet {
  publishBoard(board: EggScrambleBoard): void;
}

class EggScrambleReferee {
  private readonly hitDashes = new Map<string, number>();

  constructor(
    private readonly host: HostGate,
    private readonly startAt: number,
    private readonly arena: EggScrambleArena,
    private readonly board: EggScrambleBoard,
    private readonly plan: EggScrambleSpawnPlan,
    private readonly outlet: EggScrambleOutlet
  ) {}

  step(now: number): void {
    if (!this.host.isHost() || now < this.startAt || now > this.startAt + EggScrambleRules.GAME_MS) return;
    const changes = [this.spawnDue(now), this.knockOut(now), this.depositAndSteal(now), this.pickUp(now)];
    if (changes.some((changed) => changed)) this.publish();
  }

  departed(id: string, now: number): void {
    if (!this.host.isHost()) return;
    const contestant = this.arena.get(id);
    if (contestant && this.dropFrom(contestant.runner, now)) this.publish();
  }

  private publish(): void {
    this.board.seq++;
    this.outlet.publishBoard(this.board);
  }

  private spawnDue(now: number): boolean {
    const elapsed = now - this.startAt;
    let changed = false;
    while (this.plan.goldAt(this.board.nextGold) <= elapsed) {
      this.board.nextGold++;
      if (this.board.onMapCount() < EggScrambleRules.MAX_FIELD_EGGS) this.plan.spawn(this.board, EggScrambleRules.GOLD_VALUE);
      changed = true;
    }
    while (this.plan.normalAt(this.board.nextNormal) <= elapsed) {
      this.board.nextNormal++;
      if (this.board.onMapCount() < EggScrambleRules.MAX_FIELD_EGGS) this.plan.spawn(this.board, EggScrambleRules.NORMAL_VALUE);
      changed = true;
    }
    return changed;
  }

  private knockOut(now: number): boolean {
    let changed = false;
    this.arena.runners().forEach((dasher) => {
      if (!dasher.isDashing(now) || this.board.isCarrying(dasher.id) || this.hitDashes.get(dasher.id) === dasher.dashUntil) return;
      const victim = this.arena.runners().find((other) => other !== dasher && this.board.isCarrying(other.id) && MathUtil.distance(other.x, other.z, dasher.x, dasher.z) < EggScrambleRules.DASH_HIT_RANGE);
      if (!victim) return;
      this.hitDashes.set(dasher.id, dasher.dashUntil);
      if (this.dropFrom(victim, now)) changed = true;
    });
    return changed;
  }

  private depositAndSteal(now: number): boolean {
    let changed = false;
    this.arena.all().forEach((contestant) => {
      const runner = contestant.runner;
      if (this.board.isCarrying(runner.id)) {
        if (MathUtil.distance(runner.x, runner.z, contestant.nestSpot.x, contestant.nestSpot.z) < EggScrambleRules.NEST_RANGE && this.board.deposit(runner.id)) changed = true;
        return;
      }
      const target = this.arena.all().find((owner) => owner !== contestant && MathUtil.distance(runner.x, runner.z, owner.nestSpot.x, owner.nestSpot.z) < EggScrambleRules.NEST_RANGE);
      if (target && this.board.steal(runner.id, target.runner.id, now)) changed = true;
    });
    return changed;
  }

  private pickUp(now: number): boolean {
    let changed = false;
    this.board.fieldEggs().forEach((egg) => {
      let taker: EggScrambleRunner | null = null;
      let best = EggScrambleRules.PICKUP_RANGE;
      this.arena.runners().forEach((runner) => {
        if (this.board.isCarrying(runner.id) || !egg.canBePickedBy(runner.id, now)) return;
        const distance = MathUtil.distance(runner.x, runner.z, egg.x, egg.z);
        if (distance < best) {
          best = distance;
          taker = runner;
        }
      });
      if (taker && this.board.pickUp(egg, (taker as EggScrambleRunner).id)) changed = true;
    });
    return changed;
  }

  private dropFrom(runner: EggScrambleRunner, now: number): boolean {
    const egg = this.board.carriedBy(runner.id);
    if (!egg) return false;
    return this.board.drop(runner.id, runner.x, runner.z, this.plan.landing(runner.x, runner.z, egg), now);
  }
}

interface EggScrambleWireTarget {
  receivePosition(key: string, value: unknown): void;
  receiveBoard(value: unknown): void;
}

class EggScrambleWire {
  private static readonly POSITIONS = "pos";
  private static readonly EGGS = "eggs";
  private static readonly STATE_KEY = "state";

  static streams(): readonly WireStream[] {
    return [
      { name: EggScrambleWire.POSITIONS, events: ["child_added", "child_changed"] },
      { name: EggScrambleWire.EGGS, events: ["child_added", "child_changed"] }
    ];
  }

  static handlers(target: EggScrambleWireTarget): Readonly<Record<string, (key: string, value: unknown) => void>> {
    return {
      [EggScrambleWire.POSITIONS]: (key, value) => target.receivePosition(key, value),
      [EggScrambleWire.EGGS]: (key, value) => target.receiveBoard(value)
    };
  }

  constructor(private readonly wire: GameWire) {}

  publishPositions(values: Record<string, string>): void {
    this.wire.writeMany(EggScrambleWire.POSITIONS, values);
  }

  publishBoard(board: EggScrambleBoard): void {
    this.wire.set(EggScrambleWire.EGGS, EggScrambleWire.STATE_KEY, EggScrambleStateCodec.encode(board));
  }
}

class EggScrambleSilentOutlet implements EggScrambleOutlet {
  publishBoard(): void {
    return;
  }
}

class EggScrambleMatch {
  readonly grid: EggScrambleHexGrid;
  readonly obstacles: EggScrambleObstacles;
  readonly path: EggScrambleHexPath;
  readonly plan: EggScrambleSpawnPlan;
  readonly arena: EggScrambleArena;
  readonly board: EggScrambleBoard;
  readonly movement: EggScrambleMovement;
  readonly referee: EggScrambleReferee;

  constructor(seed: number, readonly startAt: number, participants: readonly MatchParticipant[], localId: string, movementSource: MovementSource, host: HostGate, random: RandomSource, outlet: EggScrambleOutlet) {
    this.grid = new EggScrambleHexGrid(EggScrambleRules.RINGS, EggScrambleRules.TILE_RADIUS);
    this.obstacles = new EggScrambleObstacles(this.grid);
    this.path = new EggScrambleHexPath(this.grid);
    this.plan = new EggScrambleSpawnPlan(seed, this.grid);
    this.arena = new EggScrambleArena(this.grid, participants, new EggScrambleDriverFactory(localId, movementSource, host, random, this.path), seed);
    this.board = new EggScrambleBoard(this.arena.ids());
    this.plan.placeStart(this.board);
    this.movement = new EggScrambleMovement(this.grid);
    this.referee = new EggScrambleReferee(host, startAt, this.arena, this.board, this.plan, outlet);
  }

  advance(dt: number, now: number): void {
    if (now >= this.startAt && now <= this.startAt + EggScrambleRules.GAME_MS) {
      const situation: EggScrambleSituation = { now, arena: this.arena, board: this.board };
      this.arena.all().forEach((contestant) => contestant.driver.advance(contestant.runner, dt, situation, this.movement));
    }
    this.referee.step(now);
  }

  isOver(now: number): boolean {
    return now >= this.startAt + EggScrambleRules.GAME_MS + EggScrambleRules.END_GRACE_MS;
  }

  ranking(): RankEntry[] {
    return EggScrambleStandings.ranking(this.board, this.arena.ids());
  }

  timeLeftMs(now: number): number {
    return MathUtil.clamp(this.startAt + EggScrambleRules.GAME_MS - now, 0, EggScrambleRules.GAME_MS);
  }
}
