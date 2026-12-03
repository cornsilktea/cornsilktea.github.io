interface EggScramblePositionSnapshot {
  readonly x: number;
  readonly z: number;
  readonly vx: number;
  readonly vz: number;
  readonly yaw: number;
  readonly dashUntil: number;
  readonly sentAt: number;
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

class EggScrambleRunner {
  x: number;
  z: number;
  vx = 0;
  vz = 0;
  yaw: number;
  dashUntil = 0;
  dashReadyAt = 0;
  carrying = false;
  private steerX = 0;
  private steerZ = 0;
  private speedFactor = 1;
  private dashX = 0;
  private dashZ = 0;
  private wasDashing = false;
  private goal: EggScramblePositionSnapshot;

  constructor(readonly participant: MatchParticipant, spot: EggScrambleSpot, private readonly collision: EggScrambleCollision) {
    this.x = spot.x;
    this.z = spot.z;
    this.yaw = Math.atan2(-spot.x, -spot.z);
    this.goal = { x: spot.x, z: spot.z, vx: 0, vz: 0, yaw: this.yaw, dashUntil: 0, sentAt: 0 };
  }

  get id(): string { return this.participant.id; }

  isDashing(t: number): boolean { return t < this.dashUntil; }
  speed(): number { return Math.hypot(this.vx, this.vz); }

  setCarrying(value: boolean): void {
    if (value && !this.carrying) this.cancelDash();
    this.carrying = value;
  }

  cancelDash(): void {
    this.dashUntil = 0;
  }

  steer(x: number, z: number, factor: number): void {
    this.steerX = x;
    this.steerZ = z;
    this.speedFactor = factor;
  }

  dashCooldownLeft(t: number): number {
    return this.carrying ? 1 : MathUtil.clamp((this.dashReadyAt - t) / EggScrambleRules.DASH_COOLDOWN_MS, 0, 1);
  }

  tryDash(t: number, dirX: number, dirZ: number): boolean {
    if (this.carrying || t < this.dashReadyAt || this.isDashing(t)) return false;
    const direction = this.dashDirection(dirX, dirZ);
    this.dashX = direction.x;
    this.dashZ = direction.z;
    this.dashUntil = t + EggScrambleRules.DASH_TIME_MS;
    this.dashReadyAt = t + EggScrambleRules.DASH_COOLDOWN_MS;
    this.yaw = Math.atan2(direction.x, direction.z);
    return true;
  }

  step(dt: number, t: number): void {
    const dashing = this.isDashing(t);
    if (dashing) {
      this.vx = this.dashX * EggScrambleRules.DASH_SPEED;
      this.vz = this.dashZ * EggScrambleRules.DASH_SPEED;
    } else {
      if (this.wasDashing) this.limitSpeed(EggScrambleRules.DASH_EXIT_SPEED);
      this.accelerate(dt);
    }
    this.wasDashing = dashing;
    this.moveWithCollision(dt);
    if (this.speed() > 0.6) this.yaw = Math.atan2(this.vx, this.vz);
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

  private moveWithCollision(dt: number): void {
    const wantedX = this.x + this.vx * dt, wantedZ = this.z + this.vz * dt;
    const settled = this.collision.resolve(wantedX, wantedZ, EggScrambleRules.BODY_RADIUS);
    const pushX = settled.x - wantedX, pushZ = settled.z - wantedZ;
    const push = Math.hypot(pushX, pushZ);
    this.x = settled.x;
    this.z = settled.z;
    if (push < 1e-4) return;
    const nx = pushX / push, nz = pushZ / push;
    const into = this.vx * nx + this.vz * nz;
    if (into < 0) {
      this.vx -= into * nx;
      this.vz -= into * nz;
    }
  }

  private dashDirection(dirX: number, dirZ: number): EggScrambleSpot {
    const candidates = [{ x: dirX, z: dirZ }, { x: this.vx, z: this.vz }, { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }];
    const chosen = candidates.find((candidate) => Math.hypot(candidate.x, candidate.z) > 0.1) as EggScrambleSpot;
    const length = Math.hypot(chosen.x, chosen.z);
    return { x: chosen.x / length, z: chosen.z / length };
  }

  private accelerate(dt: number): void {
    const steerLength = Math.hypot(this.steerX, this.steerZ);
    const top = EggScrambleRules.MAX_SPEED * this.speedFactor * (this.carrying ? EggScrambleRules.CARRY_SPEED_FACTOR : 1);
    const wantX = steerLength > 0.01 ? this.steerX / Math.max(1, steerLength) * top : 0;
    const wantZ = steerLength > 0.01 ? this.steerZ / Math.max(1, steerLength) * top : 0;
    const gapX = wantX - this.vx, gapZ = wantZ - this.vz;
    const gap = Math.hypot(gapX, gapZ);
    const allowed = (steerLength > 0.01 ? EggScrambleRules.ACCEL : EggScrambleRules.FRICTION) * dt;
    if (gap <= allowed) {
      this.vx = wantX;
      this.vz = wantZ;
    } else {
      this.vx += gapX / gap * allowed;
      this.vz += gapZ / gap * allowed;
    }
  }

  private limitSpeed(limit: number): void {
    const speed = this.speed();
    if (speed <= limit) return;
    this.vx *= limit / speed;
    this.vz *= limit / speed;
  }
}

class EggScrambleHexPath {
  constructor(private readonly grid: EggScrambleHexGrid, private readonly obstacles: EggScrambleObstacles, private readonly collision: EggScrambleCollision) {}

  heading(fromX: number, fromZ: number, toX: number, toZ: number): EggScrambleSpot {
    if (this.collision.lineClear(fromX, fromZ, toX, toZ, EggScrambleRules.BODY_RADIUS * 1.3)) return { x: toX, z: toZ };
    const start = this.grid.nearest(fromX, fromZ);
    const goal = this.grid.nearest(toX, toZ);
    const route = this.route(start, goal);
    if (route.length < 2) return { x: toX, z: toZ };
    return this.grid.centerOf(route[1]);
  }

  private route(start: EggScrambleTile, goal: EggScrambleTile): EggScrambleTile[] {
    const startKey = EggScrambleHexGrid.key(start.q, start.r);
    const cameFrom = new Map<string, EggScrambleTile | null>([[startKey, null]]);
    const queue: EggScrambleTile[] = [start];
    for (let head = 0; head < queue.length; head++) {
      const tile = queue[head];
      if (tile.q === goal.q && tile.r === goal.r) return this.unwind(tile, cameFrom);
      this.grid.neighbors(tile).forEach((next) => {
        const key = EggScrambleHexGrid.key(next.q, next.r);
        const isGoal = next.q === goal.q && next.r === goal.r;
        if (cameFrom.has(key) || (this.obstacles.isBlocked(next) && !isGoal)) return;
        cameFrom.set(key, tile);
        queue.push(next);
      });
    }
    return [];
  }

  private unwind(end: EggScrambleTile, cameFrom: Map<string, EggScrambleTile | null>): EggScrambleTile[] {
    const path: EggScrambleTile[] = [];
    let current: EggScrambleTile | null | undefined = end;
    while (current) {
      path.unshift(current);
      current = cameFrom.get(EggScrambleHexGrid.key(current.q, current.r));
    }
    return path;
  }
}

class EggScramblePlan {
  static readonly IDLE = new EggScramblePlan(0, 0, 0, false);

  constructor(readonly x: number, readonly z: number, readonly speed: number, readonly dash: boolean) {}

  static toward(self: EggScrambleRunner, target: EggScrambleSpot, path: EggScrambleHexPath, speed: number, dash: boolean, noise: number): EggScramblePlan {
    const heading = path.heading(self.x, self.z, target.x, target.z);
    const dx = heading.x - self.x, dz = heading.z - self.z;
    const length = Math.hypot(dx, dz);
    if (length < EggScrambleAiTuning.MIN_LENGTH) return EggScramblePlan.IDLE;
    const ux = dx / length, uz = dz / length;
    const cos = Math.cos(noise), sin = Math.sin(noise);
    return new EggScramblePlan(ux * cos - uz * sin, ux * sin + uz * cos, speed, dash);
  }
}

interface EggScrambleSituation {
  readonly now: number;
  readonly board: EggScrambleBoard;
  readonly arena: EggScrambleArena;
  readonly path: EggScrambleHexPath;
}

interface EggScrambleBehavior {
  applies(self: EggScrambleRunner, situation: EggScrambleSituation): boolean;
  plan(self: EggScrambleRunner, situation: EggScrambleSituation, random: RandomRange): EggScramblePlan;
}

class EggScrambleCarryHomeBehavior implements EggScrambleBehavior {
  applies(self: EggScrambleRunner, situation: EggScrambleSituation): boolean {
    return self.carrying;
  }

  plan(self: EggScrambleRunner, situation: EggScrambleSituation, random: RandomRange): EggScramblePlan {
    const home = situation.arena.nestSpot(self.id);
    if (!home) return EggScramblePlan.IDLE;
    return EggScramblePlan.toward(self, home, situation.path, 1, false, random.between(-EggScrambleAiTuning.AIM_NOISE, EggScrambleAiTuning.AIM_NOISE));
  }
}

class EggScrambleHuntBehavior implements EggScrambleBehavior {
  applies(self: EggScrambleRunner, situation: EggScrambleSituation): boolean {
    return !self.carrying && self.dashCooldownLeft(situation.now) <= 0 && this.target(self, situation) !== null;
  }

  plan(self: EggScrambleRunner, situation: EggScrambleSituation, random: RandomRange): EggScramblePlan {
    const target = this.target(self, situation);
    if (!target) return EggScramblePlan.IDLE;
    const distance = MathUtil.distance(self.x, self.z, target.x, target.z);
    const dash = distance >= EggScrambleAiTuning.HUNT_DASH_MIN && distance <= EggScrambleAiTuning.HUNT_DASH_MAX && random.chance(EggScrambleAiTuning.HUNT_DASH_CHANCE);
    return EggScramblePlan.toward(self, target, situation.path, 1, dash, random.between(-EggScrambleAiTuning.AIM_NOISE, EggScrambleAiTuning.AIM_NOISE));
  }

  private target(self: EggScrambleRunner, situation: EggScrambleSituation): EggScrambleRunner | null {
    let best: EggScrambleRunner | null = null;
    let bestDistance = EggScrambleAiTuning.HUNT_RANGE;
    situation.arena.all().forEach((contestant) => {
      const other = contestant.runner;
      if (other === self || !other.carrying) return;
      const distance = MathUtil.distance(self.x, self.z, other.x, other.z);
      if (distance < bestDistance) {
        best = other;
        bestDistance = distance;
      }
    });
    return best;
  }
}

class EggScrambleSeekBehavior implements EggScrambleBehavior {
  applies(self: EggScrambleRunner, situation: EggScrambleSituation): boolean {
    return !self.carrying && this.best(self, situation) !== null;
  }

  plan(self: EggScrambleRunner, situation: EggScrambleSituation, random: RandomRange): EggScramblePlan {
    const egg = this.best(self, situation);
    if (!egg) return EggScramblePlan.IDLE;
    return EggScramblePlan.toward(self, { x: egg.x, z: egg.z }, situation.path, 1, false, random.between(-EggScrambleAiTuning.AIM_NOISE, EggScrambleAiTuning.AIM_NOISE));
  }

  private best(self: EggScrambleRunner, situation: EggScrambleSituation): EggScrambleEgg | null {
    let best: EggScrambleEgg | null = null;
    let bestScore = -Infinity;
    situation.board.field().forEach((egg) => {
      if (egg.lockedFor(self.id, situation.now)) return;
      const distance = MathUtil.distance(self.x, self.z, egg.x, egg.z);
      const rivalCloser = situation.arena.all().some((contestant) => contestant.runner !== self && !contestant.runner.carrying && MathUtil.distance(contestant.runner.x, contestant.runner.z, egg.x, egg.z) < distance * 0.6);
      const value = egg.isGold() ? EggScrambleAiTuning.GOLD_WEIGHT : 1;
      const score = value - distance * EggScrambleAiTuning.DISTANCE_WEIGHT - (rivalCloser ? EggScrambleAiTuning.RIVAL_CLOSER_PENALTY : 0);
      if (score > bestScore) {
        best = egg;
        bestScore = score;
      }
    });
    return bestScore > 0 ? best : null;
  }
}

class EggScrambleStealBehavior implements EggScrambleBehavior {
  applies(self: EggScrambleRunner, situation: EggScrambleSituation): boolean {
    return true;
  }

  plan(self: EggScrambleRunner, situation: EggScrambleSituation, random: RandomRange): EggScramblePlan {
    const target = this.targetNest(self, situation);
    const noise = random.between(-EggScrambleAiTuning.AIM_NOISE, EggScrambleAiTuning.AIM_NOISE);
    if (!target) return EggScramblePlan.toward(self, { x: 0, z: 0 }, situation.path, 0.6, false, noise);
    return EggScramblePlan.toward(self, target, situation.path, 1, false, noise);
  }

  private targetNest(self: EggScrambleRunner, situation: EggScrambleSituation): EggScrambleSpot | null {
    let best: EggScrambleSpot | null = null;
    let bestScore = -Infinity;
    situation.arena.all().forEach((contestant) => {
      const id = contestant.runner.id;
      const nest = situation.board.nest(id);
      const spot = situation.arena.nestSpot(id);
      if (id === self.id || !nest || !spot || nest.stealableValue() === 0) return;
      const distance = MathUtil.distance(self.x, self.z, spot.x, spot.z);
      const score = nest.total() * 0.3 + (nest.isProtected(situation.now) ? -1.5 : EggScrambleAiTuning.STEAL_BONUS) - distance * EggScrambleAiTuning.DISTANCE_WEIGHT;
      if (score > bestScore) {
        best = spot;
        bestScore = score;
      }
    });
    return best;
  }
}

abstract class EggScrambleDriver {
  abstract simulatesHere(): boolean;

  protected abstract decide(runner: EggScrambleRunner, situation: EggScrambleSituation): void;

  advance(runner: EggScrambleRunner, dt: number, situation: EggScrambleSituation): void {
    if (this.simulatesHere()) {
      this.decide(runner, situation);
      runner.step(dt, situation.now);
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

  protected decide(runner: EggScrambleRunner, situation: EggScrambleSituation): void {
    const axis = this.movement.axis();
    runner.steer(axis.x, axis.z, 1);
  }
}

class EggScrambleRemoteDriver extends EggScrambleDriver {
  simulatesHere(): boolean {
    return false;
  }

  protected decide(runner: EggScrambleRunner, situation: EggScrambleSituation): void {
    return;
  }
}

class EggScrambleAiDriver extends EggScrambleDriver {
  private plan = EggScramblePlan.IDLE;
  private nextThinkAt = 0;

  constructor(private readonly behaviors: readonly EggScrambleBehavior[], private readonly host: HostGate, private readonly random: RandomRange) {
    super();
  }

  simulatesHere(): boolean {
    return this.host.isHost();
  }

  protected decide(runner: EggScrambleRunner, situation: EggScrambleSituation): void {
    if (situation.now >= this.nextThinkAt) this.think(runner, situation);
    runner.steer(this.plan.x, this.plan.z, this.plan.speed * EggScrambleAiTuning.SPEED_FACTOR);
  }

  private think(runner: EggScrambleRunner, situation: EggScrambleSituation): void {
    const behavior = this.behaviors.find((entry) => entry.applies(runner, situation)) as EggScrambleBehavior;
    this.plan = behavior.plan(runner, situation, this.random);
    this.nextThinkAt = situation.now + this.random.between(EggScrambleAiTuning.THINK_MIN_MS, EggScrambleAiTuning.THINK_MAX_MS);
    if (this.plan.dash) runner.tryDash(situation.now, this.plan.x, this.plan.z);
  }
}

class EggScrambleDriverFactory {
  private readonly behaviors: readonly EggScrambleBehavior[] = [new EggScrambleCarryHomeBehavior(), new EggScrambleHuntBehavior(), new EggScrambleSeekBehavior(), new EggScrambleStealBehavior()];

  constructor(
    private readonly localId: string,
    private readonly movement: MovementSource,
    private readonly host: HostGate,
    private readonly random: RandomSource
  ) {}

  create(participant: MatchParticipant): EggScrambleDriver {
    if (participant.id === this.localId) return new EggScrambleLocalDriver(this.movement);
    if (participant.ai) return new EggScrambleAiDriver(this.behaviors, this.host, new RandomRange(this.random));
    return new EggScrambleRemoteDriver();
  }
}

class EggScrambleContestant {
  constructor(readonly runner: EggScrambleRunner, readonly driver: EggScrambleDriver) {}
}

class EggScrambleArena {
  private readonly contestants: EggScrambleContestant[];
  private readonly byId = new Map<string, EggScrambleContestant>();
  private readonly nests: Map<string, EggScrambleSpot>;

  constructor(participants: readonly MatchParticipant[], grid: EggScrambleHexGrid, collision: EggScrambleCollision, seed: number, drivers: EggScrambleDriverFactory) {
    this.nests = EggScrambleNestSites.spots(grid, participants.map((participant) => participant.id), seed);
    this.contestants = participants.map((participant) => {
      const nest = this.nests.get(participant.id) as EggScrambleSpot;
      const length = Math.max(1, Math.hypot(nest.x, nest.z));
      const start = collision.resolve(nest.x - nest.x / length * 2.4, nest.z - nest.z / length * 2.4, EggScrambleRules.BODY_RADIUS);
      return new EggScrambleContestant(new EggScrambleRunner(participant, start, collision), drivers.create(participant));
    });
    this.contestants.forEach((contestant) => this.byId.set(contestant.runner.id, contestant));
  }

  all(): readonly EggScrambleContestant[] {
    return this.contestants;
  }

  get(id: string): EggScrambleContestant | null {
    return this.byId.get(id) || null;
  }

  ids(): string[] {
    return this.contestants.map((contestant) => contestant.runner.id);
  }

  nestSpot(id: string): EggScrambleSpot | null {
    return this.nests.get(id) || null;
  }
}

class EggScrambleWire {
  private static readonly POSITIONS = "pos";
  private static readonly EGGS = "eggs";
  private static readonly EGGS_KEY = "state";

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
    this.wire.set(EggScrambleWire.EGGS, EggScrambleWire.EGGS_KEY, EggScrambleStateCodec.encode(board));
  }
}

interface EggScrambleWireTarget {
  receivePosition(key: string, value: unknown): void;
  receiveBoard(value: unknown): void;
}

interface EggScrambleOutlet {
  publishBoard(): void;
}

class EggScrambleReferee {
  constructor(
    private readonly host: HostGate,
    private readonly startAt: number,
    private readonly arena: EggScrambleArena,
    private readonly board: EggScrambleBoard,
    private readonly plan: EggScrambleSpawnPlan,
    private readonly spawner: EggScrambleSpawner,
    private readonly bounce: EggScrambleBounce,
    private readonly outlet: EggScrambleOutlet
  ) {}

  step(now: number): void {
    if (!this.host.isHost() || now < this.startAt || now >= this.startAt + EggScrambleRules.GAME_MS) return;
    let changed = false;
    changed = this.spawnDue(now) || changed;
    changed = this.dashHits(now) || changed;
    changed = this.pickUps(now) || changed;
    changed = this.deposits() || changed;
    changed = this.steals(now) || changed;
    if (changed) this.commit();
  }

  departed(id: string, now: number): void {
    const contestant = this.arena.get(id);
    if (!contestant || !this.host.isHost()) return;
    if (this.dropEgg(contestant.runner, now)) this.commit();
  }

  private commit(): void {
    this.board.seq++;
    this.outlet.publishBoard();
  }

  private spawnDue(now: number): boolean {
    const elapsed = now - this.startAt;
    let changed = false;
    if (elapsed >= this.plan.goldAt(this.board.nextGold)) {
      this.board.nextGold++;
      changed = this.spawnIfRoom(EggScrambleRules.GOLD_VALUE) || changed;
    }
    if (elapsed >= this.plan.normalAt(this.board.nextNormal)) {
      this.board.nextNormal++;
      changed = this.spawnIfRoom(EggScrambleRules.NORMAL_VALUE) || changed;
    }
    return changed || false;
  }

  private spawnIfRoom(value: number): boolean {
    if (this.board.field().length < EggScrambleRules.MAX_FIELD_EGGS) this.spawner.spawn(this.board, value);
    return true;
  }

  private dashHits(now: number): boolean {
    let changed = false;
    this.arena.all().forEach((attacker) => {
      if (!attacker.runner.isDashing(now) || attacker.runner.carrying) return;
      this.arena.all().forEach((victim) => {
        if (victim === attacker || !this.board.carriedBy(victim.runner.id)) return;
        if (MathUtil.distance(attacker.runner.x, attacker.runner.z, victim.runner.x, victim.runner.z) > EggScrambleRules.DASH_HIT_RANGE) return;
        changed = this.dropEgg(victim.runner, now) || changed;
      });
    });
    return changed;
  }

  private dropEgg(runner: EggScrambleRunner, now: number): boolean {
    const egg = this.board.carriedBy(runner.id);
    if (!egg) return false;
    return this.board.drop(runner.id, this.bounce.landing(runner.x, runner.z, egg.id), runner.x, runner.z, now);
  }

  private pickUps(now: number): boolean {
    let changed = false;
    this.arena.all().forEach((contestant) => {
      const runner = contestant.runner;
      if (this.board.carriedBy(runner.id)) return;
      const egg = this.nearestPickable(runner, now);
      if (!egg) return;
      this.board.pickUp(egg, runner.id);
      changed = true;
    });
    return changed;
  }

  private nearestPickable(runner: EggScrambleRunner, now: number): EggScrambleEgg | null {
    let best: EggScrambleEgg | null = null;
    let bestDistance = EggScrambleRules.PICKUP_RANGE;
    this.board.field().forEach((egg) => {
      if (egg.lockedFor(runner.id, now)) return;
      const distance = MathUtil.distance(runner.x, runner.z, egg.x, egg.z);
      if (distance < bestDistance) {
        best = egg;
        bestDistance = distance;
      }
    });
    return best;
  }

  private deposits(): boolean {
    let changed = false;
    this.arena.all().forEach((contestant) => {
      const runner = contestant.runner;
      const home = this.arena.nestSpot(runner.id);
      if (!home || !this.board.carriedBy(runner.id)) return;
      if (MathUtil.distance(runner.x, runner.z, home.x, home.z) <= EggScrambleRules.NEST_RANGE) changed = this.board.deposit(runner.id) || changed;
    });
    return changed;
  }

  private steals(now: number): boolean {
    let changed = false;
    this.arena.all().forEach((thief) => {
      if (this.board.carriedBy(thief.runner.id)) return;
      this.arena.all().forEach((owner) => {
        const spot = this.arena.nestSpot(owner.runner.id);
        if (owner === thief || !spot || this.board.carriedBy(thief.runner.id)) return;
        if (MathUtil.distance(thief.runner.x, thief.runner.z, spot.x, spot.z) > EggScrambleRules.NEST_RANGE) return;
        changed = this.board.steal(thief.runner.id, owner.runner.id, now) || changed;
      });
    });
    return changed;
  }
}
