"use strict";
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
class EggScrambleRunner {
    constructor(participant, spot, collision) {
        this.participant = participant;
        this.collision = collision;
        this.vx = 0;
        this.vz = 0;
        this.dashUntil = 0;
        this.dashReadyAt = 0;
        this.carrying = false;
        this.steerX = 0;
        this.steerZ = 0;
        this.speedFactor = 1;
        this.dashX = 0;
        this.dashZ = 0;
        this.wasDashing = false;
        this.x = spot.x;
        this.z = spot.z;
        this.yaw = Math.atan2(-spot.x, -spot.z);
        this.goal = { x: spot.x, z: spot.z, vx: 0, vz: 0, yaw: this.yaw, dashUntil: 0, sentAt: 0 };
    }
    get id() { return this.participant.id; }
    isDashing(t) { return t < this.dashUntil; }
    speed() { return Math.hypot(this.vx, this.vz); }
    setCarrying(value) {
        if (value && !this.carrying)
            this.cancelDash();
        this.carrying = value;
    }
    cancelDash() {
        this.dashUntil = 0;
    }
    steer(x, z, factor) {
        this.steerX = x;
        this.steerZ = z;
        this.speedFactor = factor;
    }
    dashCooldownLeft(t) {
        return this.carrying ? 1 : MathUtil.clamp((this.dashReadyAt - t) / EggScrambleRules.DASH_COOLDOWN_MS, 0, 1);
    }
    tryDash(t, dirX, dirZ) {
        if (this.carrying || t < this.dashReadyAt || this.isDashing(t))
            return false;
        const direction = this.dashDirection(dirX, dirZ);
        this.dashX = direction.x;
        this.dashZ = direction.z;
        this.dashUntil = t + EggScrambleRules.DASH_TIME_MS;
        this.dashReadyAt = t + EggScrambleRules.DASH_COOLDOWN_MS;
        this.yaw = Math.atan2(direction.x, direction.z);
        return true;
    }
    step(dt, t) {
        const dashing = this.isDashing(t);
        if (dashing) {
            this.vx = this.dashX * EggScrambleRules.DASH_SPEED;
            this.vz = this.dashZ * EggScrambleRules.DASH_SPEED;
        }
        else {
            if (this.wasDashing)
                this.limitSpeed(EggScrambleRules.DASH_EXIT_SPEED);
            this.accelerate(dt);
        }
        this.wasDashing = dashing;
        this.moveWithCollision(dt);
        if (this.speed() > 0.6)
            this.yaw = Math.atan2(this.vx, this.vz);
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
    moveWithCollision(dt) {
        const wantedX = this.x + this.vx * dt, wantedZ = this.z + this.vz * dt;
        const settled = this.collision.resolve(wantedX, wantedZ, EggScrambleRules.BODY_RADIUS);
        const pushX = settled.x - wantedX, pushZ = settled.z - wantedZ;
        const push = Math.hypot(pushX, pushZ);
        this.x = settled.x;
        this.z = settled.z;
        if (push < 1e-4)
            return;
        const nx = pushX / push, nz = pushZ / push;
        const into = this.vx * nx + this.vz * nz;
        if (into < 0) {
            this.vx -= into * nx;
            this.vz -= into * nz;
        }
    }
    dashDirection(dirX, dirZ) {
        const candidates = [{ x: dirX, z: dirZ }, { x: this.vx, z: this.vz }, { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }];
        const chosen = candidates.find((candidate) => Math.hypot(candidate.x, candidate.z) > 0.1);
        const length = Math.hypot(chosen.x, chosen.z);
        return { x: chosen.x / length, z: chosen.z / length };
    }
    accelerate(dt) {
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
        }
        else {
            this.vx += gapX / gap * allowed;
            this.vz += gapZ / gap * allowed;
        }
    }
    limitSpeed(limit) {
        const speed = this.speed();
        if (speed <= limit)
            return;
        this.vx *= limit / speed;
        this.vz *= limit / speed;
    }
}
class EggScrambleHexPath {
    constructor(grid, obstacles, collision) {
        this.grid = grid;
        this.obstacles = obstacles;
        this.collision = collision;
    }
    heading(fromX, fromZ, toX, toZ) {
        if (this.collision.lineClear(fromX, fromZ, toX, toZ, EggScrambleRules.BODY_RADIUS * 1.3))
            return { x: toX, z: toZ };
        const start = this.grid.nearest(fromX, fromZ);
        const goal = this.grid.nearest(toX, toZ);
        const route = this.route(start, goal);
        if (route.length < 2)
            return { x: toX, z: toZ };
        return this.grid.centerOf(route[1]);
    }
    route(start, goal) {
        const startKey = EggScrambleHexGrid.key(start.q, start.r);
        const cameFrom = new Map([[startKey, null]]);
        const queue = [start];
        for (let head = 0; head < queue.length; head++) {
            const tile = queue[head];
            if (tile.q === goal.q && tile.r === goal.r)
                return this.unwind(tile, cameFrom);
            this.grid.neighbors(tile).forEach((next) => {
                const key = EggScrambleHexGrid.key(next.q, next.r);
                const isGoal = next.q === goal.q && next.r === goal.r;
                if (cameFrom.has(key) || (this.obstacles.isBlocked(next) && !isGoal))
                    return;
                cameFrom.set(key, tile);
                queue.push(next);
            });
        }
        return [];
    }
    unwind(end, cameFrom) {
        const path = [];
        let current = end;
        while (current) {
            path.unshift(current);
            current = cameFrom.get(EggScrambleHexGrid.key(current.q, current.r));
        }
        return path;
    }
}
class EggScramblePlan {
    constructor(x, z, speed, dash) {
        this.x = x;
        this.z = z;
        this.speed = speed;
        this.dash = dash;
    }
    static toward(self, target, path, speed, dash, noise) {
        const heading = path.heading(self.x, self.z, target.x, target.z);
        const dx = heading.x - self.x, dz = heading.z - self.z;
        const length = Math.hypot(dx, dz);
        if (length < EggScrambleAiTuning.MIN_LENGTH)
            return EggScramblePlan.IDLE;
        const ux = dx / length, uz = dz / length;
        const cos = Math.cos(noise), sin = Math.sin(noise);
        return new EggScramblePlan(ux * cos - uz * sin, ux * sin + uz * cos, speed, dash);
    }
}
EggScramblePlan.IDLE = new EggScramblePlan(0, 0, 0, false);
class EggScrambleCarryHomeBehavior {
    applies(self, situation) {
        return self.carrying;
    }
    plan(self, situation, random) {
        const home = situation.arena.nestSpot(self.id);
        if (!home)
            return EggScramblePlan.IDLE;
        return EggScramblePlan.toward(self, home, situation.path, 1, false, random.between(-EggScrambleAiTuning.AIM_NOISE, EggScrambleAiTuning.AIM_NOISE));
    }
}
class EggScrambleHuntBehavior {
    applies(self, situation) {
        return !self.carrying && self.dashCooldownLeft(situation.now) <= 0 && this.target(self, situation) !== null;
    }
    plan(self, situation, random) {
        const target = this.target(self, situation);
        if (!target)
            return EggScramblePlan.IDLE;
        const distance = MathUtil.distance(self.x, self.z, target.x, target.z);
        const dash = distance >= EggScrambleAiTuning.HUNT_DASH_MIN && distance <= EggScrambleAiTuning.HUNT_DASH_MAX && random.chance(EggScrambleAiTuning.HUNT_DASH_CHANCE);
        return EggScramblePlan.toward(self, target, situation.path, 1, dash, random.between(-EggScrambleAiTuning.AIM_NOISE, EggScrambleAiTuning.AIM_NOISE));
    }
    target(self, situation) {
        let best = null;
        let bestDistance = EggScrambleAiTuning.HUNT_RANGE;
        situation.arena.all().forEach((contestant) => {
            const other = contestant.runner;
            if (other === self || !other.carrying)
                return;
            const distance = MathUtil.distance(self.x, self.z, other.x, other.z);
            if (distance < bestDistance) {
                best = other;
                bestDistance = distance;
            }
        });
        return best;
    }
}
class EggScrambleSeekBehavior {
    applies(self, situation) {
        return !self.carrying && this.best(self, situation) !== null;
    }
    plan(self, situation, random) {
        const egg = this.best(self, situation);
        if (!egg)
            return EggScramblePlan.IDLE;
        return EggScramblePlan.toward(self, { x: egg.x, z: egg.z }, situation.path, 1, false, random.between(-EggScrambleAiTuning.AIM_NOISE, EggScrambleAiTuning.AIM_NOISE));
    }
    best(self, situation) {
        let best = null;
        let bestScore = -Infinity;
        situation.board.field().forEach((egg) => {
            if (egg.lockedFor(self.id, situation.now))
                return;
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
class EggScrambleStealBehavior {
    applies(self, situation) {
        return true;
    }
    plan(self, situation, random) {
        const target = this.targetNest(self, situation);
        const noise = random.between(-EggScrambleAiTuning.AIM_NOISE, EggScrambleAiTuning.AIM_NOISE);
        if (!target)
            return EggScramblePlan.toward(self, { x: 0, z: 0 }, situation.path, 0.6, false, noise);
        return EggScramblePlan.toward(self, target, situation.path, 1, false, noise);
    }
    targetNest(self, situation) {
        let best = null;
        let bestScore = -Infinity;
        situation.arena.all().forEach((contestant) => {
            const id = contestant.runner.id;
            const nest = situation.board.nest(id);
            const spot = situation.arena.nestSpot(id);
            if (id === self.id || !nest || !spot || nest.stealableValue() === 0)
                return;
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
class EggScrambleDriver {
    advance(runner, dt, situation) {
        if (this.simulatesHere()) {
            this.decide(runner, situation);
            runner.step(dt, situation.now);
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
    decide(runner, situation) {
        const axis = this.movement.axis();
        runner.steer(axis.x, axis.z, 1);
    }
}
class EggScrambleRemoteDriver extends EggScrambleDriver {
    simulatesHere() {
        return false;
    }
    decide(runner, situation) {
        return;
    }
}
class EggScrambleAiDriver extends EggScrambleDriver {
    constructor(behaviors, host, random) {
        super();
        this.behaviors = behaviors;
        this.host = host;
        this.random = random;
        this.plan = EggScramblePlan.IDLE;
        this.nextThinkAt = 0;
    }
    simulatesHere() {
        return this.host.isHost();
    }
    decide(runner, situation) {
        if (situation.now >= this.nextThinkAt)
            this.think(runner, situation);
        runner.steer(this.plan.x, this.plan.z, this.plan.speed * EggScrambleAiTuning.SPEED_FACTOR);
    }
    think(runner, situation) {
        const behavior = this.behaviors.find((entry) => entry.applies(runner, situation));
        this.plan = behavior.plan(runner, situation, this.random);
        this.nextThinkAt = situation.now + this.random.between(EggScrambleAiTuning.THINK_MIN_MS, EggScrambleAiTuning.THINK_MAX_MS);
        if (this.plan.dash)
            runner.tryDash(situation.now, this.plan.x, this.plan.z);
    }
}
class EggScrambleDriverFactory {
    constructor(localId, movement, host, random) {
        this.localId = localId;
        this.movement = movement;
        this.host = host;
        this.random = random;
        this.behaviors = [new EggScrambleCarryHomeBehavior(), new EggScrambleHuntBehavior(), new EggScrambleSeekBehavior(), new EggScrambleStealBehavior()];
    }
    create(participant) {
        if (participant.id === this.localId)
            return new EggScrambleLocalDriver(this.movement);
        if (participant.ai)
            return new EggScrambleAiDriver(this.behaviors, this.host, new RandomRange(this.random));
        return new EggScrambleRemoteDriver();
    }
}
class EggScrambleContestant {
    constructor(runner, driver) {
        this.runner = runner;
        this.driver = driver;
    }
}
class EggScrambleArena {
    constructor(participants, grid, collision, seed, drivers) {
        this.byId = new Map();
        this.nests = EggScrambleNestSites.spots(grid, participants.map((participant) => participant.id), seed);
        this.contestants = participants.map((participant) => {
            const nest = this.nests.get(participant.id);
            const length = Math.max(1, Math.hypot(nest.x, nest.z));
            const start = collision.resolve(nest.x - nest.x / length * 2.4, nest.z - nest.z / length * 2.4, EggScrambleRules.BODY_RADIUS);
            return new EggScrambleContestant(new EggScrambleRunner(participant, start, collision), drivers.create(participant));
        });
        this.contestants.forEach((contestant) => this.byId.set(contestant.runner.id, contestant));
    }
    all() {
        return this.contestants;
    }
    get(id) {
        return this.byId.get(id) || null;
    }
    ids() {
        return this.contestants.map((contestant) => contestant.runner.id);
    }
    nestSpot(id) {
        return this.nests.get(id) || null;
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
        this.wire.set(EggScrambleWire.EGGS, EggScrambleWire.EGGS_KEY, EggScrambleStateCodec.encode(board));
    }
}
EggScrambleWire.POSITIONS = "pos";
EggScrambleWire.EGGS = "eggs";
EggScrambleWire.EGGS_KEY = "state";
class EggScrambleReferee {
    constructor(host, startAt, arena, board, plan, spawner, bounce, outlet) {
        this.host = host;
        this.startAt = startAt;
        this.arena = arena;
        this.board = board;
        this.plan = plan;
        this.spawner = spawner;
        this.bounce = bounce;
        this.outlet = outlet;
    }
    step(now) {
        if (!this.host.isHost() || now < this.startAt || now >= this.startAt + EggScrambleRules.GAME_MS)
            return;
        let changed = false;
        changed = this.spawnDue(now) || changed;
        changed = this.dashHits(now) || changed;
        changed = this.pickUps(now) || changed;
        changed = this.deposits() || changed;
        changed = this.steals(now) || changed;
        if (changed)
            this.commit();
    }
    departed(id, now) {
        const contestant = this.arena.get(id);
        if (!contestant || !this.host.isHost())
            return;
        if (this.dropEgg(contestant.runner, now))
            this.commit();
    }
    commit() {
        this.board.seq++;
        this.outlet.publishBoard();
    }
    spawnDue(now) {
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
    spawnIfRoom(value) {
        if (this.board.field().length < EggScrambleRules.MAX_FIELD_EGGS)
            this.spawner.spawn(this.board, value);
        return true;
    }
    dashHits(now) {
        let changed = false;
        this.arena.all().forEach((attacker) => {
            if (!attacker.runner.isDashing(now) || attacker.runner.carrying)
                return;
            this.arena.all().forEach((victim) => {
                if (victim === attacker || !this.board.carriedBy(victim.runner.id))
                    return;
                if (MathUtil.distance(attacker.runner.x, attacker.runner.z, victim.runner.x, victim.runner.z) > EggScrambleRules.DASH_HIT_RANGE)
                    return;
                changed = this.dropEgg(victim.runner, now) || changed;
            });
        });
        return changed;
    }
    dropEgg(runner, now) {
        const egg = this.board.carriedBy(runner.id);
        if (!egg)
            return false;
        return this.board.drop(runner.id, this.bounce.landing(runner.x, runner.z, egg.id), runner.x, runner.z, now);
    }
    pickUps(now) {
        let changed = false;
        this.arena.all().forEach((contestant) => {
            const runner = contestant.runner;
            if (this.board.carriedBy(runner.id))
                return;
            const egg = this.nearestPickable(runner, now);
            if (!egg)
                return;
            this.board.pickUp(egg, runner.id);
            changed = true;
        });
        return changed;
    }
    nearestPickable(runner, now) {
        let best = null;
        let bestDistance = EggScrambleRules.PICKUP_RANGE;
        this.board.field().forEach((egg) => {
            if (egg.lockedFor(runner.id, now))
                return;
            const distance = MathUtil.distance(runner.x, runner.z, egg.x, egg.z);
            if (distance < bestDistance) {
                best = egg;
                bestDistance = distance;
            }
        });
        return best;
    }
    deposits() {
        let changed = false;
        this.arena.all().forEach((contestant) => {
            const runner = contestant.runner;
            const home = this.arena.nestSpot(runner.id);
            if (!home || !this.board.carriedBy(runner.id))
                return;
            if (MathUtil.distance(runner.x, runner.z, home.x, home.z) <= EggScrambleRules.NEST_RANGE)
                changed = this.board.deposit(runner.id) || changed;
        });
        return changed;
    }
    steals(now) {
        let changed = false;
        this.arena.all().forEach((thief) => {
            if (this.board.carriedBy(thief.runner.id))
                return;
            this.arena.all().forEach((owner) => {
                const spot = this.arena.nestSpot(owner.runner.id);
                if (owner === thief || !spot || this.board.carriedBy(thief.runner.id))
                    return;
                if (MathUtil.distance(thief.runner.x, thief.runner.z, spot.x, spot.z) > EggScrambleRules.NEST_RANGE)
                    return;
                changed = this.board.steal(thief.runner.id, owner.runner.id, now) || changed;
            });
        });
        return changed;
    }
}
