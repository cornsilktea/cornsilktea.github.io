"use strict";
class FaStride {
    static walk(map, from, direction, step) {
        const spot = map.slide(from, FaDir.X[direction] * step, FaDir.Z[direction] * step), moved = Math.hypot(spot.x - from.x, spot.z - from.z);
        if (moved >= step * 0.98)
            return { x: spot.x, z: spot.z, dir: direction, motion: FaMotion.WALK };
        const way = moved >= step * FaStride.BLOCKED ? FaDir.nearest(spot.x - from.x, spot.z - from.z) : FaStride.around(map, from, direction, step);
        if (way < 0)
            return { x: from.x, z: from.z, dir: from.dir, motion: FaMotion.IDLE };
        const next = map.slide(from, FaDir.X[way] * step, FaDir.Z[way] * step);
        return { x: next.x, z: next.z, dir: way, motion: FaMotion.WALK };
    }
    static around(map, from, direction, step) {
        for (let off = FaStride.PROBE; off <= FaStride.CORNER; off += FaStride.PROBE) {
            for (const turn of [4, 12]) {
                const way = FaDir.wrap(direction + turn), x = from.x + FaDir.X[way] * off, z = from.z + FaDir.Z[way] * off;
                if (map.free(x, z, FaMap.BODY) && map.free(x + FaDir.X[direction] * step * 3, z + FaDir.Z[direction] * step * 3, FaMap.BODY))
                    return way;
            }
        }
        return -1;
    }
}
FaStride.BLOCKED = 0.3;
FaStride.CORNER = 0.75;
FaStride.PROBE = 0.15;
class FaAgentPilot {
    constructor(match, seat, hud, press) {
        this.match = match;
        this.seat = seat;
        this.hud = hud;
        this.press = press;
        this.goal = -1;
        this.slot = -1;
        this.handover = null;
        this.handoverUntil = -1;
        this.workingSince = -1;
        this.random = new FaRandom(Math.floor(Math.random() * 4294967295));
        this.pose = { x: 0, z: 0, dir: 0, motion: FaMotion.IDLE };
        if (seat.body >= 0)
            this.takeBody(0, true);
    }
    get alive() { return this.seat.body >= 0 && !this.seat.away; }
    get working() { return this.workingSince >= 0; }
    restore(pose) { this.pose = { x: pose.x, z: pose.z, dir: pose.dir, motion: FaMotion.IDLE }; this.handover = null; }
    takeBody(time, first) {
        this.slot = this.seat.body;
        const entry = this.match.bodies[this.slot].entry;
        this.pose = { x: entry.x, z: entry.z, dir: entry.dir, motion: entry.motion };
        this.stopWork();
        this.nextGoal();
        this.handover = null;
        if (!first)
            this.keepWalking(Math.max(time, this.seat.aliveSince));
    }
    keepWalking(time) {
        this.handover = this.match.carryOn(this.pose, time, Math.floor(this.random.next() * 4294967295));
        this.handoverUntil = time + FaAgentPilot.HANDOVER_SECONDS;
    }
    nextGoal() { this.goal = FaErrand.next(this.match.map, this.pose.x, this.pose.z, this.goal, this.random); }
    update(time, dt, direction) {
        if (this.seat.body < 0) {
            this.slot = -1;
            this.stopWork();
            return;
        }
        if (this.seat.body !== this.slot)
            this.takeBody(time, false);
        if (this.seat.away) {
            const at = this.match.pose(this.slot, time);
            this.restore(at);
            this.pose.motion = at.motion;
            this.stopWork();
            return;
        }
        if (this.handover) {
            this.pose = this.handover.at(time);
            if (direction >= 0 || time >= this.handoverUntil)
                this.handover = null;
            return;
        }
        if (this.working) {
            const result = this.hud.mini.tick(dt);
            if (result === "missed")
                this.hud.sound.miniMiss();
            if (result === "done") {
                this.press({ k: "task", s: this.goal, w: Math.round((time - this.workingSince) * 100) / 100, n: 0 });
                this.stopWork();
            }
            else if (direction >= 0)
                this.stopWork();
            else {
                this.pose = { x: this.pose.x, z: this.pose.z, dir: this.pose.dir, motion: FaMotion.WORK };
                return;
            }
        }
        if (direction < 0 || time < 0) {
            this.pose = { x: this.pose.x, z: this.pose.z, dir: this.pose.dir, motion: FaMotion.IDLE };
            return;
        }
        this.pose = FaStride.walk(this.match.field.groundAt(time).map, this.pose, direction, FaPace.ROBOT * dt);
    }
    stopWork() { this.workingSince = -1; if (this.hud.mini.open)
        this.hud.mini.close(); }
    atGoal() {
        const station = this.goal >= 0 ? this.match.map.stations[this.goal] : null;
        return station && FaMap.gapTo(station.box, this.pose.x, this.pose.z) <= FaMap.WORK_REACH ? station : null;
    }
    act(time) {
        if (!this.alive || time < FaBalance.GATE_SECONDS)
            return;
        if (this.working) {
            this.hud.mini.press();
            this.hud.sound.tap();
            return;
        }
        const station = this.atGoal();
        if (!station)
            return;
        this.handover = null;
        this.workingSince = time;
        this.pose = { x: this.pose.x, z: this.pose.z, dir: FaMap.facing(station, this.pose.x, this.pose.z), motion: FaMotion.WORK };
        this.hud.mini.start();
    }
    paint(time) {
        const ready = this.alive && time >= FaBalance.GATE_SECONDS && (this.working || !!this.atGoal());
        this.hud.pad.show({ name: FaWords.WORK, badge: "", ready, fill: 1, hot: ready && !this.working, look: "work" });
    }
}
FaAgentPilot.HANDOVER_SECONDS = 2;
class FaDetectivePilot {
    constructor(match, seat, hud, press, shown) {
        this.match = match;
        this.seat = seat;
        this.hud = hud;
        this.press = press;
        this.shown = shown;
        this.ring = -1;
        this.swings = 0;
        this.pendingUntil = -1;
        this.onSwing = () => undefined;
        const spawn = FaMap.DETECTIVE_SPAWNS[seat.index];
        this.pose = { x: spawn.x, z: spawn.z, dir: 8, motion: FaMotion.IDLE };
    }
    restore(pose) { this.pose = { x: pose.x, z: pose.z, dir: pose.dir, motion: FaMotion.IDLE }; }
    settle() { this.pendingUntil = -1; }
    stunned(time) { return time < this.seat.stunUntil; }
    update(time, dt, direction) {
        const stuck = time < FaBalance.GATE_SECONDS || this.stunned(time) || direction < 0;
        if (stuck)
            this.pose = { x: this.pose.x, z: this.pose.z, dir: this.pose.dir, motion: FaMotion.IDLE };
        else
            this.pose = FaStride.walk(this.match.map, this.pose, direction, FaBalance.DETECTIVE_SPEED * dt);
        this.ring = time < FaBalance.GATE_SECONDS || this.stunned(time) ? -1 : FaHammerAim.pick(this.match, this.pose, time, this.shown);
    }
    act(time) {
        if (this.ring < 0 || this.stunned(time) || time < this.pendingUntil || this.seat.charges.at(time) < 1)
            return;
        this.pendingUntil = time + FaDetectivePilot.PENDING_SECONDS;
        this.swings++;
        this.onSwing();
        this.press({ k: "hit", b: this.ring, n: 0 });
    }
    paint(time) {
        const count = this.seat.charges.at(time);
        this.hud.pad.show({ name: FaWords.HAMMER, badge: String(count), ready: count > 0 && this.ring >= 0 && time >= this.pendingUntil, fill: count > 0 ? 1 : this.seat.charges.progress(time), hot: count > 0 && this.ring >= 0, look: "hammer" });
    }
}
FaDetectivePilot.PENDING_SECONDS = 1.2;
class FaHammerAim {
    static pick(match, from, time, shown) {
        let best = -1, score = Infinity;
        match.bodies.forEach((body) => {
            if (!match.visible(body.slot, time) || time < body.brokenUntil)
                return;
            const pose = shown(body.slot), dx = pose.x - from.x, dz = pose.z - from.z, d = Math.hypot(dx, dz);
            if (d > FaBalance.HAMMER_REACH)
                return;
            const facing = d > 0.05 ? (dx * FaDir.X[from.dir] + dz * FaDir.Z[from.dir]) / d : 1;
            const value = d - facing * FaHammerAim.FACING_WORTH + (facing < -0.2 ? 3 : 0);
            if (value < score) {
                score = value;
                best = body.slot;
            }
        });
        return best;
    }
}
FaHammerAim.FACING_WORTH = 0.9;
class FaRadar {
    constructor(onSweep) {
        this.onSweep = onSweep;
        this.pulse = 0;
        this.seat = -1;
        this.count = 0;
    }
    static startOf(pulse) { return FaBalance.GATE_SECONDS + pulse * FaBalance.SCAN_EVERY; }
    watch(match, seat, pose, time) {
        const pulse = Math.floor((time - FaBalance.GATE_SECONDS) / FaBalance.SCAN_EVERY), age = time - FaRadar.startOf(pulse);
        if (pulse < 1 || age >= FaBalance.SCAN_SWEEP + FaBalance.SCAN_SHOW)
            return null;
        if (pulse !== this.pulse || seat !== this.seat) {
            this.pulse = pulse;
            this.seat = seat;
            this.count = match.agentsWithin(pose.x, pose.z, FaBalance.SCAN_RADIUS, time);
            this.onSweep(pose);
        }
        return age >= FaBalance.SCAN_SWEEP ? this.count : null;
    }
}
