"use strict";
class EggScrambleRunner {
    constructor(participant, x, z) {
        this.participant = participant;
        this.vx = 0;
        this.vz = 0;
        this.dashUntil = 0;
        this.dashReadyAt = 0;
        this.dashX = 0;
        this.dashZ = 0;
        this.steerX = 0;
        this.steerZ = 0;
        this.speedFactor = 1;
        this.wasDashing = false;
        this.x = x;
        this.z = z;
        this.yaw = Math.atan2(-x, -z);
        this.goal = { x, z, vx: 0, vz: 0, yaw: this.yaw, dashUntil: 0, sentAt: 0 };
    }
    get id() { return this.participant.id; }
    isDashing(t) { return t < this.dashUntil; }
    speed() { return Math.hypot(this.vx, this.vz); }
    steer(x, z, factor) {
        this.steerX = x;
        this.steerZ = z;
        this.speedFactor = factor;
    }
    dashCooldownLeft(t) {
        return MathUtil.clamp((this.dashReadyAt - t) / EggScrambleRules.DASH_COOLDOWN_MS, 0, 1);
    }
    canDash(t, carrying) {
        return !carrying && t >= this.dashReadyAt && !this.isDashing(t);
    }
    tryDash(t, dirX, dirZ, carrying) {
        if (!this.canDash(t, carrying))
            return false;
        const direction = this.dashDirection(dirX, dirZ);
        this.dashX = direction.x;
        this.dashZ = direction.z;
        this.dashUntil = t + EggScrambleRules.DASH_TIME_MS;
        this.dashReadyAt = t + EggScrambleRules.DASH_COOLDOWN_MS;
        this.yaw = Math.atan2(direction.x, direction.z);
        return true;
    }
    endDash(t) {
        if (this.isDashing(t))
            this.dashUntil = t;
    }
    observe(snapshot) {
        if (snapshot.sentAt >= this.goal.sentAt)
            this.goal = snapshot;
    }
    stepObserved(dt, t) {
        const goal = this.goal;
        const age = MathUtil.clamp((t - goal.sentAt) / 1000, 0, EggScrambleRules.OBSERVE_EXTRAPOLATE_S);
        const targetX = goal.x + goal.vx * age, targetZ = goal.z + goal.vz * age;
        if (MathUtil.distance(targetX, targetZ, this.x, this.z) > EggScrambleRules.OBSERVE_SNAP_DISTANCE) {
            this.x = targetX;
            this.z = targetZ;
        }
        else {
            const ratio = Math.min(1, dt * EggScrambleRules.OBSERVE_SMOOTHING);
            this.x += (targetX - this.x) * ratio;
            this.z += (targetZ - this.z) * ratio;
        }
        this.vx = goal.vx;
        this.vz = goal.vz;
        this.yaw = goal.yaw;
        this.dashUntil = goal.dashUntil;
    }
    dashDirection(dirX, dirZ) {
        const candidates = [{ x: dirX, z: dirZ }, { x: this.vx, z: this.vz }, { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }];
        const chosen = candidates.find((candidate) => Math.hypot(candidate.x, candidate.z) > 0.1) || { x: 0, z: 1 };
        const length = Math.hypot(chosen.x, chosen.z);
        return { x: chosen.x / length, z: chosen.z / length };
    }
}
class EggScrambleMovement {
    constructor(grid) {
        this.grid = grid;
    }
    advance(runner, dt, t, carrying) {
        if (carrying)
            runner.endDash(t);
        const dashing = runner.isDashing(t);
        if (dashing) {
            runner.vx = runner.dashX * EggScrambleRules.DASH_SPEED;
            runner.vz = runner.dashZ * EggScrambleRules.DASH_SPEED;
        }
        else {
            if (runner.wasDashing)
                this.limitSpeed(runner, EggScrambleRules.DASH_EXIT_SPEED);
            this.accelerate(runner, dt, carrying);
        }
        runner.wasDashing = dashing;
        this.integrate(runner, dt);
        if (runner.speed() > 0.6)
            runner.yaw = Math.atan2(runner.vx, runner.vz);
    }
    place(runner) {
        const inside = this.grid.clampInside(runner.x, runner.z, EggScrambleRules.BODY_RADIUS);
        runner.x = inside.x;
        runner.z = inside.z;
    }
    integrate(runner, dt) {
        const travel = runner.speed() * dt;
        const steps = Math.max(1, Math.ceil(travel / EggScrambleRules.MOVE_SUBSTEP));
        for (let step = 0; step < steps; step++) {
            const wantX = runner.x + runner.vx * dt / steps, wantZ = runner.z + runner.vz * dt / steps;
            const inside = this.grid.clampInside(wantX, wantZ, EggScrambleRules.BODY_RADIUS);
            runner.x = inside.x;
            runner.z = inside.z;
        }
    }
    accelerate(runner, dt, carrying) {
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
        }
        else {
            runner.vx += gapX / gap * allowed;
            runner.vz += gapZ / gap * allowed;
        }
    }
    limitSpeed(runner, limit) {
        const speed = runner.speed();
        if (speed <= limit)
            return;
        runner.vx *= limit / speed;
        runner.vz *= limit / speed;
    }
}
class EggScramblePositionCodec {
    static encode(runner, t) {
        return [
            MathUtil.round2(runner.x), MathUtil.round2(runner.z), MathUtil.round2(runner.vx), MathUtil.round2(runner.vz),
            MathUtil.round2(runner.yaw), Math.round(runner.dashUntil), Math.round(t)
        ].join(",");
    }
    static decode(raw) {
        const parts = String(raw).split(",").map((part) => +part);
        if (parts.length < EggScramblePositionCodec.FIELD_COUNT || parts.some((part) => !isFinite(part)))
            return null;
        return { x: parts[0], z: parts[1], vx: parts[2], vz: parts[3], yaw: parts[4], dashUntil: parts[5], sentAt: parts[6] };
    }
}
EggScramblePositionCodec.FIELD_COUNT = 7;
class EggScrambleIntent {
    constructor(x, z, dash, moving) {
        this.x = x;
        this.z = z;
        this.dash = dash;
        this.moving = moving;
    }
    static toward(x, z, dash) {
        return new EggScrambleIntent(x, z, dash, true);
    }
}
EggScrambleIntent.IDLE = new EggScrambleIntent(0, 0, false, false);
class EggScrambleBehavior {
    distance(self, spot) {
        return MathUtil.distance(self.x, self.z, spot.x, spot.z);
    }
    rivalCloser(self, situation, spot) {
        const mine = this.distance(self, spot);
        return situation.arena.runners().some((other) => other !== self && !situation.board.isCarrying(other.id) && MathUtil.distance(other.x, other.z, spot.x, spot.z) < mine * 0.7);
    }
}
class EggScrambleReturnBehavior extends EggScrambleBehavior {
    constructor() {
        super(...arguments);
        this.forced = true;
    }
    desire(self, situation) {
        return situation.board.isCarrying(self.id) ? EggScrambleAiTuning.RETURN_DESIRE : 0;
    }
    intent(self, situation) {
        const home = situation.arena.nestSpot(self.id);
        return home ? EggScrambleIntent.toward(home.x, home.z, false) : EggScrambleIntent.IDLE;
    }
}
class EggScrambleHuntBehavior extends EggScrambleBehavior {
    constructor() {
        super(...arguments);
        this.forced = true;
    }
    desire(self, situation) {
        return this.prey(self, situation) ? EggScrambleAiTuning.HUNT_DESIRE : 0;
    }
    intent(self, situation, random) {
        const prey = this.prey(self, situation);
        if (!prey)
            return EggScrambleIntent.IDLE;
        const x = prey.x + prey.vx * EggScrambleAiTuning.HUNT_LEAD_S, z = prey.z + prey.vz * EggScrambleAiTuning.HUNT_LEAD_S;
        const distance = MathUtil.distance(self.x, self.z, x, z);
        const dash = distance >= EggScrambleAiTuning.HUNT_DASH_MIN && distance <= EggScrambleAiTuning.HUNT_DASH_MAX && random.chance(EggScrambleAiTuning.HUNT_DASH_CHANCE);
        return EggScrambleIntent.toward(x, z, dash);
    }
    prey(self, situation) {
        if (situation.board.isCarrying(self.id) || !self.canDash(situation.now, false))
            return null;
        let best = null;
        let bestDistance = EggScrambleAiTuning.HUNT_RANGE;
        situation.arena.runners().forEach((other) => {
            if (other === self || !situation.board.isCarrying(other.id))
                return;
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
    constructor() {
        super(...arguments);
        this.forced = false;
    }
    desire(self, situation) {
        const target = this.target(self, situation);
        return target ? target.score : 0;
    }
    intent(self, situation) {
        const target = this.target(self, situation);
        return target ? EggScrambleIntent.toward(target.egg.x, target.egg.z, false) : EggScrambleIntent.IDLE;
    }
    target(self, situation) {
        if (situation.board.isCarrying(self.id))
            return null;
        let best = null;
        situation.board.fieldEggs().forEach((egg) => {
            if (egg.lockedFor(self.id, situation.now))
                return;
            const weight = egg.isGold() ? EggScrambleAiTuning.GOLD_WEIGHT : 1;
            let score = EggScrambleAiTuning.GATHER_WEIGHT * weight / (1 + this.distance(self, egg) * EggScrambleAiTuning.DISTANCE_WEIGHT);
            if (this.rivalCloser(self, situation, egg))
                score /= EggScrambleAiTuning.RIVAL_CLOSER_PENALTY;
            if (!best || score > best.score)
                best = { egg, score };
        });
        return best;
    }
}
class EggScrambleStealBehavior extends EggScrambleBehavior {
    constructor(greed) {
        super();
        this.greed = greed;
        this.forced = false;
    }
    desire(self, situation) {
        const target = this.target(self, situation);
        return target ? target.score : 0;
    }
    intent(self, situation) {
        const target = this.target(self, situation);
        return target ? EggScrambleIntent.toward(target.spot.x, target.spot.z, false) : EggScrambleIntent.IDLE;
    }
    target(self, situation) {
        if (situation.board.isCarrying(self.id) || this.greed <= 0)
            return null;
        let best = null;
        situation.arena.runners().forEach((owner) => {
            const nest = situation.board.nest(owner.id);
            const spot = situation.arena.nestSpot(owner.id);
            if (owner === self || !nest || !spot)
                return;
            const travelMs = this.distance(self, spot) / EggScrambleRules.MAX_SPEED * 1000;
            const value = nest.stealableValue(situation.now + travelMs);
            if (value === 0)
                return;
            const guarded = MathUtil.distance(owner.x, owner.z, spot.x, spot.z) < EggScrambleAiTuning.STEAL_GUARD_DISTANCE;
            const leader = situation.board.scoreOf(owner.id) >= situation.board.scoreOf(self.id) ? 1.3 : 0.8;
            const score = EggScrambleAiTuning.STEAL_WEIGHT * this.greed * value * leader / (1 + this.distance(self, spot) * EggScrambleAiTuning.DISTANCE_WEIGHT) / (guarded ? 3 : 1);
            if (!best || score > best.score)
                best = { spot, score };
        });
        return best;
    }
}
class EggScrambleWanderBehavior extends EggScrambleBehavior {
    constructor() {
        super(...arguments);
        this.forced = false;
    }
    desire() {
        return EggScrambleAiTuning.WANDER_DESIRE;
    }
    intent(self, situation, random) {
        return EggScrambleIntent.toward(random.between(-2, 2), random.between(-2, 2), false);
    }
}
class EggScrambleDriver {
    advance(runner, dt, situation, movement) {
        if (this.simulatesHere()) {
            this.decide(runner, situation);
            movement.advance(runner, dt, situation.now, situation.board.isCarrying(runner.id));
        }
        else {
            runner.stepObserved(dt, situation.now);
        }
    }
}
class EggScrambleLocalDriver extends EggScrambleDriver {
    constructor(movement) {
        super();
        this.movement = movement;
    }
    simulatesHere() {
        return true;
    }
    decide(runner) {
        const axis = this.movement.axis();
        runner.steer(axis.x, axis.z, 1);
    }
}
class EggScrambleRemoteDriver extends EggScrambleDriver {
    simulatesHere() {
        return false;
    }
    decide() {
        return;
    }
}
class EggScrambleAiDriver extends EggScrambleDriver {
    constructor(behaviors, host, random, path) {
        super();
        this.behaviors = behaviors;
        this.host = host;
        this.random = random;
        this.path = path;
        this.intent = EggScrambleIntent.IDLE;
        this.waypoint = { x: 0, z: 0 };
        this.chosen = null;
        this.chosenUntil = 0;
        this.nextThinkAt = 0;
    }
    simulatesHere() {
        return this.host.isHost();
    }
    decide(runner, situation) {
        if (situation.now >= this.nextThinkAt)
            this.think(runner, situation);
        if (!this.intent.moving) {
            runner.steer(0, 0, 0);
            return;
        }
        if (MathUtil.distance(runner.x, runner.z, this.waypoint.x, this.waypoint.z) < EggScrambleAiTuning.WAYPOINT_REACHED)
            this.route(runner);
        const dx = this.waypoint.x - runner.x, dz = this.waypoint.z - runner.z;
        const length = Math.hypot(dx, dz);
        if (length < EggScrambleAiTuning.MIN_LENGTH)
            runner.steer(0, 0, 0);
        else
            runner.steer(dx / length, dz / length, EggScrambleAiTuning.SPEED_FACTOR);
    }
    think(runner, situation) {
        this.nextThinkAt = situation.now + this.random.between(EggScrambleAiTuning.THINK_MIN_MS, EggScrambleAiTuning.THINK_MAX_MS);
        const behavior = this.pick(runner, situation);
        this.intent = behavior.intent(runner, situation, this.random);
        this.route(runner);
        if (!this.intent.dash)
            return;
        const dx = this.intent.x - runner.x, dz = this.intent.z - runner.z;
        const noise = this.random.between(-EggScrambleAiTuning.AIM_NOISE, EggScrambleAiTuning.AIM_NOISE);
        runner.tryDash(situation.now, dx * Math.cos(noise) - dz * Math.sin(noise), dx * Math.sin(noise) + dz * Math.cos(noise), situation.board.isCarrying(runner.id));
    }
    route(runner) {
        this.waypoint = this.intent.moving ? this.path.waypoint(runner.x, runner.z, this.intent.x, this.intent.z, EggScrambleRules.BODY_RADIUS) : { x: runner.x, z: runner.z };
    }
    pick(runner, situation) {
        const scored = this.behaviors.map((behavior) => ({ behavior, desire: behavior.desire(runner, situation) })).filter((entry) => entry.desire > 0);
        const forced = scored.filter((entry) => entry.behavior.forced).sort((a, b) => b.desire - a.desire)[0];
        if (forced)
            return this.remember(forced.behavior, situation.now);
        const best = scored.sort((a, b) => b.desire - a.desire)[0];
        const kept = this.chosen && situation.now < this.chosenUntil ? scored.find((entry) => entry.behavior === this.chosen) : undefined;
        if (kept && kept.desire * EggScrambleAiTuning.SWITCH_RATIO >= best.desire)
            return kept.behavior;
        return this.remember(best.behavior, situation.now);
    }
    remember(behavior, now) {
        if (behavior !== this.chosen) {
            this.chosen = behavior;
            this.chosenUntil = now + EggScrambleAiTuning.COMMIT_MS;
        }
        return behavior;
    }
}
class EggScrambleDriverFactory {
    constructor(localId, movement, host, random, path) {
        this.localId = localId;
        this.movement = movement;
        this.host = host;
        this.random = random;
        this.path = path;
    }
    create(participant) {
        if (participant.id === this.localId)
            return new EggScrambleLocalDriver(this.movement);
        if (participant.ai)
            return this.ai(participant);
        return new EggScrambleRemoteDriver();
    }
    ai(participant) {
        const greed = EggScrambleDriverFactory.GREED_BY_SLOT[participant.slot % EggScrambleDriverFactory.GREED_BY_SLOT.length];
        const behaviors = [
            new EggScrambleReturnBehavior(), new EggScrambleHuntBehavior(), new EggScrambleGatherBehavior(),
            new EggScrambleStealBehavior(greed), new EggScrambleWanderBehavior()
        ];
        return new EggScrambleAiDriver(behaviors, this.host, new RandomRange(this.random), this.path);
    }
}
EggScrambleDriverFactory.GREED_BY_SLOT = [0.6, 1, 0.3, 0.8, 0.45, 1.1];
class EggScrambleContestant {
    constructor(runner, driver, nestTile, nestSpot) {
        this.runner = runner;
        this.driver = driver;
        this.nestTile = nestTile;
        this.nestSpot = nestSpot;
    }
}
class EggScrambleArena {
    constructor(grid, participants, drivers, seed) {
        this.grid = grid;
        this.drivers = drivers;
        this.byId = new Map();
        this.departed = new Set();
        const tiles = EggScrambleNestSites.assign(grid, participants.map((participant) => participant.id), seed);
        this.contestants = participants.map((participant) => {
            const tile = tiles.get(participant.id) || grid.cornerTile(0);
            const spot = grid.centerOf(tile);
            const runner = new EggScrambleRunner(participant, spot.x * 0.9, spot.z * 0.9);
            return new EggScrambleContestant(runner, drivers.create(participant), tile, spot);
        });
        this.contestants.forEach((contestant) => this.byId.set(contestant.runner.id, contestant));
    }
    all() {
        return this.contestants;
    }
    runners() {
        return this.contestants.map((contestant) => contestant.runner);
    }
    ids() {
        return this.contestants.map((contestant) => contestant.runner.id);
    }
    get(id) {
        return this.byId.get(id) || null;
    }
    nestSpot(id) {
        const contestant = this.byId.get(id);
        return contestant ? contestant.nestSpot : null;
    }
    isDeparted(id) {
        return this.departed.has(id);
    }
    markDeparted(id) {
        const contestant = this.byId.get(id);
        if (!contestant || this.departed.has(id))
            return false;
        this.departed.add(id);
        contestant.driver = this.drivers.ai(contestant.runner.participant);
        return true;
    }
}
class EggScrambleReferee {
    constructor(host, startAt, arena, board, plan, outlet) {
        this.host = host;
        this.startAt = startAt;
        this.arena = arena;
        this.board = board;
        this.plan = plan;
        this.outlet = outlet;
        this.hitDashes = new Map();
    }
    step(now) {
        if (!this.host.isHost() || now < this.startAt || now > this.startAt + EggScrambleRules.GAME_MS)
            return;
        const changes = [this.spawnDue(now), this.knockOut(now), this.depositAndSteal(now), this.pickUp(now)];
        if (changes.some((changed) => changed))
            this.publish();
    }
    departed(id, now) {
        if (!this.host.isHost())
            return;
        const contestant = this.arena.get(id);
        if (contestant && this.dropFrom(contestant.runner, now))
            this.publish();
    }
    publish() {
        this.board.seq++;
        this.outlet.publishBoard(this.board);
    }
    spawnDue(now) {
        const elapsed = now - this.startAt;
        let changed = false;
        while (this.plan.goldAt(this.board.nextGold) <= elapsed) {
            this.board.nextGold++;
            if (this.board.onMapCount() < EggScrambleRules.MAX_FIELD_EGGS)
                this.plan.spawn(this.board, EggScrambleRules.GOLD_VALUE);
            changed = true;
        }
        while (this.plan.normalAt(this.board.nextNormal) <= elapsed) {
            this.board.nextNormal++;
            if (this.board.onMapCount() < EggScrambleRules.MAX_FIELD_EGGS)
                this.plan.spawn(this.board, EggScrambleRules.NORMAL_VALUE);
            changed = true;
        }
        return changed;
    }
    knockOut(now) {
        let changed = false;
        this.arena.runners().forEach((dasher) => {
            if (!dasher.isDashing(now) || this.board.isCarrying(dasher.id) || this.hitDashes.get(dasher.id) === dasher.dashUntil)
                return;
            const victim = this.arena.runners().find((other) => other !== dasher && this.board.isCarrying(other.id) && MathUtil.distance(other.x, other.z, dasher.x, dasher.z) < EggScrambleRules.DASH_HIT_RANGE);
            if (!victim)
                return;
            this.hitDashes.set(dasher.id, dasher.dashUntil);
            if (this.dropFrom(victim, now))
                changed = true;
        });
        return changed;
    }
    depositAndSteal(now) {
        let changed = false;
        this.arena.all().forEach((contestant) => {
            const runner = contestant.runner;
            if (this.board.isCarrying(runner.id)) {
                if (MathUtil.distance(runner.x, runner.z, contestant.nestSpot.x, contestant.nestSpot.z) < EggScrambleRules.NEST_RANGE && this.board.deposit(runner.id))
                    changed = true;
                return;
            }
            const target = this.arena.all().find((owner) => owner !== contestant && MathUtil.distance(runner.x, runner.z, owner.nestSpot.x, owner.nestSpot.z) < EggScrambleRules.NEST_RANGE);
            if (target && this.board.steal(runner.id, target.runner.id, now))
                changed = true;
        });
        return changed;
    }
    pickUp(now) {
        let changed = false;
        this.board.fieldEggs().forEach((egg) => {
            let taker = null;
            let best = EggScrambleRules.PICKUP_RANGE;
            this.arena.runners().forEach((runner) => {
                if (this.board.isCarrying(runner.id) || !egg.canBePickedBy(runner.id, now))
                    return;
                const distance = MathUtil.distance(runner.x, runner.z, egg.x, egg.z);
                if (distance < best) {
                    best = distance;
                    taker = runner;
                }
            });
            if (taker && this.board.pickUp(egg, taker.id))
                changed = true;
        });
        return changed;
    }
    dropFrom(runner, now) {
        const egg = this.board.carriedBy(runner.id);
        if (!egg)
            return false;
        return this.board.drop(runner.id, runner.x, runner.z, this.plan.landing(runner.x, runner.z, egg), now);
    }
}
class EggScrambleWire {
    static streams() {
        return [
            { name: EggScrambleWire.POSITIONS, events: ["child_added", "child_changed"] },
            { name: EggScrambleWire.EGGS, events: ["child_added", "child_changed"] }
        ];
    }
    static handlers(target) {
        return {
            [EggScrambleWire.POSITIONS]: (key, value) => target.receivePosition(key, value),
            [EggScrambleWire.EGGS]: (key, value) => target.receiveBoard(value)
        };
    }
    constructor(wire) {
        this.wire = wire;
    }
    publishPositions(values) {
        this.wire.writeMany(EggScrambleWire.POSITIONS, values);
    }
    publishBoard(board) {
        this.wire.set(EggScrambleWire.EGGS, EggScrambleWire.STATE_KEY, EggScrambleStateCodec.encode(board));
    }
}
EggScrambleWire.POSITIONS = "pos";
EggScrambleWire.EGGS = "eggs";
EggScrambleWire.STATE_KEY = "state";
class EggScrambleSilentOutlet {
    publishBoard() {
        return;
    }
}
class EggScrambleMatch {
    constructor(seed, startAt, participants, localId, movementSource, host, random, outlet) {
        this.startAt = startAt;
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
    advance(dt, now) {
        if (now >= this.startAt && now <= this.startAt + EggScrambleRules.GAME_MS) {
            const situation = { now, arena: this.arena, board: this.board };
            this.arena.all().forEach((contestant) => contestant.driver.advance(contestant.runner, dt, situation, this.movement));
        }
        this.referee.step(now);
    }
    isOver(now) {
        return now >= this.startAt + EggScrambleRules.GAME_MS + EggScrambleRules.END_GRACE_MS;
    }
    ranking() {
        return EggScrambleStandings.ranking(this.board, this.arena.ids());
    }
    timeLeftMs(now) {
        return MathUtil.clamp(this.startAt + EggScrambleRules.GAME_MS - now, 0, EggScrambleRules.GAME_MS);
    }
}
