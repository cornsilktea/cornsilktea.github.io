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
        this.auto = null;
        this.autoUntil = -1;
        this.autoReadyAt = 0;
        this.gestureUntil = -1;
        this.gestureMotion = FaMotion.IDLE;
        this.standUntil = -1;
        this.obeyed = -1;
        this.workingSince = -1;
        this.random = new FaRandom(Math.floor(Math.random() * 4294967295));
        this.pose = { x: 0, z: 0, dir: 0, motion: FaMotion.IDLE };
        if (seat.body >= 0)
            this.takeBody(0, true);
    }
    get alive() { return this.seat.body >= 0 && !this.seat.away; }
    get working() { return this.workingSince >= 0; }
    restore(pose) { this.pose = { x: pose.x, z: pose.z, dir: pose.dir, motion: FaMotion.IDLE }; this.auto = null; }
    takeBody(time, first) {
        this.slot = this.seat.body;
        const entry = this.match.bodies[this.slot].entry;
        this.pose = { x: entry.x, z: entry.z, dir: entry.dir, motion: entry.motion };
        this.stopWork();
        this.gestureUntil = this.standUntil = -1;
        this.nextGoal();
        this.auto = null;
        if (!first)
            this.drive(Math.max(time, this.seat.aliveSince));
    }
    drive(time) {
        this.auto = this.match.autoPlan(this.pose, time, Math.floor(this.random.next() * 4294967295));
        this.autoUntil = time + FaBalance.AUTO_SECONDS;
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
        if (this.auto) {
            this.followAuto(time, direction);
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
        if (time < this.standUntil) {
            this.pose = { x: this.pose.x, z: this.pose.z, dir: this.pose.dir, motion: FaMotion.STAND };
            return;
        }
        if (time < this.gestureUntil && direction < 0) {
            this.pose = { x: this.pose.x, z: this.pose.z, dir: this.pose.dir, motion: this.gestureMotion };
            return;
        }
        if (this.gestureUntil > 0)
            this.endGesture(time);
        if (time < this.standUntil)
            return;
        if (direction < 0 || time < 0) {
            this.pose = { x: this.pose.x, z: this.pose.z, dir: this.pose.dir, motion: FaMotion.IDLE };
            return;
        }
        this.pose = FaStride.walk(this.match.map, this.pose, direction, FaPace.ROBOT * dt);
    }
    followAuto(time, direction) {
        const plan = this.auto;
        this.pose = plan.at(time);
        const over = time >= this.autoUntil && (this.pose.motion !== FaMotion.WALK || time >= this.autoUntil + FaAgentPilot.AUTO_TAIL);
        if (direction < 0 && !over)
            return;
        this.auto = null;
        if (this.pose.motion === FaMotion.SIT) {
            this.gestureMotion = FaMotion.SIT;
            this.endGesture(time);
        }
        else if (this.pose.motion > FaMotion.WALK && direction < 0 && this.pose.motion !== FaMotion.WORK) {
            this.gestureMotion = this.pose.motion;
            this.gestureUntil = time + 1;
        }
    }
    endGesture(time) {
        this.gestureUntil = -1;
        if (this.gestureMotion === FaMotion.SIT) {
            this.standUntil = time + FaPace.STAND_UP;
            this.pose = { x: this.pose.x, z: this.pose.z, dir: this.pose.dir, motion: FaMotion.STAND };
        }
        this.gestureMotion = FaMotion.IDLE;
    }
    stopWork() { this.workingSince = -1; if (this.hud.mini.open)
        this.hud.mini.close(); }
    order(time) {
        const command = FaCommandPlan.activeAt(this.match.commands, time);
        return command && command.kind !== "gather" && command.index !== this.obeyed ? command : null;
    }
    obey(command, time) {
        this.stopWork();
        this.auto = null;
        this.obeyed = command.index;
        this.gestureMotion = FaMotion.OF_COMMAND[command.kind];
        this.gestureUntil = time + this.random.between(FaPace.GESTURE[0], FaPace.GESTURE[1]);
    }
    atGoal() {
        const station = this.goal >= 0 ? this.match.map.stations[this.goal] : null;
        return station && FaMap.gapTo(station.box, this.pose.x, this.pose.z) <= FaMap.WORK_REACH ? station : null;
    }
    big(time) {
        if (!this.alive || time < 0 || time < this.standUntil)
            return;
        if (this.working) {
            this.hud.mini.press();
            this.hud.sound.tap();
            return;
        }
        const command = this.order(time);
        if (command) {
            this.obey(command, time);
            return;
        }
        const station = this.atGoal();
        if (!station || this.auto)
            return;
        this.workingSince = time;
        this.gestureUntil = -1;
        this.pose = { x: this.pose.x, z: this.pose.z, dir: FaMap.facing(station, this.pose.x, this.pose.z), motion: FaMotion.WORK };
        this.hud.mini.start();
    }
    small(time) {
        if (!this.alive || time < 0)
            return;
        const command = this.working ? this.order(time) : null;
        if (command) {
            this.obey(command, time);
            return;
        }
        if (this.auto) {
            this.auto = null;
            return;
        }
        if (time < this.autoReadyAt || time < this.standUntil)
            return;
        this.stopWork();
        this.gestureUntil = -1;
        this.autoReadyAt = time + FaBalance.AUTO_COOLDOWN;
        this.drive(time);
    }
    paint(time) {
        const command = this.order(time), working = this.working, station = this.atGoal(), gesture = command ? FaWords.GESTURE[command.kind] : "";
        this.hud.big.show({ name: working ? FaWords.WORK : command ? gesture : FaWords.WORK, badge: "", ready: this.alive && (working || !!command || (!!station && !this.auto)), fill: 1, hot: !!command && !working, look: command && !working ? "gesture" : "work" });
        const wait = Math.max(0, this.autoReadyAt - Math.max(0, time));
        if (working && command)
            this.hud.small.show({ name: gesture, badge: "", ready: true, fill: 1, hot: true, look: "gesture" });
        else
            this.hud.small.show({ name: FaWords.AUTO, badge: this.auto ? String(Math.max(0, Math.ceil(this.autoUntil - time))) : wait > 0 ? String(Math.ceil(wait)) : "", ready: this.alive && (!!this.auto || wait <= 0), fill: this.auto ? 1 : 1 - wait / FaBalance.AUTO_COOLDOWN, hot: !!this.auto, look: "auto" });
    }
}
FaAgentPilot.AUTO_TAIL = 1.4;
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
        this.scanPendingUntil = -1;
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
    big(time) {
        if (this.ring < 0 || this.stunned(time) || time < this.pendingUntil || this.seat.charges.at(time) < 1)
            return;
        this.pendingUntil = time + FaDetectivePilot.PENDING_SECONDS;
        this.swings++;
        this.onSwing();
        this.press({ k: "hit", b: this.ring, n: 0 });
    }
    small(time) {
        if (time < FaBalance.GATE_SECONDS || time - this.seat.scanAt < FaBalance.SCAN_COOLDOWN || time < this.scanPendingUntil)
            return;
        this.scanPendingUntil = time + FaDetectivePilot.PENDING_SECONDS;
        this.press({ k: "scan", n: 0 });
    }
    paint(time) {
        const count = this.seat.charges.at(time), wait = Math.max(0, this.seat.scanAt + FaBalance.SCAN_COOLDOWN - time), open = time >= FaBalance.GATE_SECONDS;
        this.hud.big.show({ name: FaWords.HAMMER, badge: String(count), ready: count > 0 && this.ring >= 0 && time >= this.pendingUntil, fill: count > 0 ? 1 : this.seat.charges.progress(time), hot: count > 0 && this.ring >= 0, look: "hammer" });
        this.hud.small.show({ name: FaWords.SCAN, badge: wait > 0 && open ? String(Math.ceil(wait)) : "", ready: open && wait <= 0, fill: 1 - Math.min(1, wait / FaBalance.SCAN_COOLDOWN), hot: false, look: "scan" });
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
