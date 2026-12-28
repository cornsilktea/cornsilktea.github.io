"use strict";
class FaMotion {
}
FaMotion.IDLE = 0;
FaMotion.WALK = 1;
FaMotion.WORK = 2;
FaMotion.CHEER = 3;
FaMotion.WAVE = 4;
FaMotion.SIT = 5;
FaMotion.PUSHUP = 6;
FaMotion.STAND = 7;
FaMotion.BROKEN = 8;
FaMotion.OF_COMMAND = { cheer: 3, wave: 4, sit: 5, pushup: 6 };
class FaPace {
}
FaPace.ROBOT = 3.6;
FaPace.STAND_UP = 0.7;
FaPace.GESTURE = [2.6, 4.2];
FaPace.WORK = [2.5, 6];
FaPace.REACT = [0.3, 1.6];
FaPace.REACT_BOT = [0.7, 2.8];
class FaCommandPlan {
    static forSeed(seed) {
        const random = new FaRandom(FaRandom.mix(seed, FaCommandPlan.SALT)), kinds = random.shuffle(FaCommandPlan.KINDS);
        return FaCommandPlan.TIMES.map((time, index) => ({ index, at: Math.round((time + random.between(-FaCommandPlan.SPREAD, FaCommandPlan.SPREAD)) * 10) / 10, kind: kinds[index] }));
    }
    static windowOf(command) {
        return command.kind === "gather" ? FaCommandPlan.GATHER_WINDOW : FaCommandPlan.WINDOW;
    }
    static activeAt(commands, time) {
        return commands.find((c) => time >= c.at && time < c.at + FaCommandPlan.windowOf(c)) || null;
    }
    static gestureSeconds(seed, index) {
        return new FaRandom(FaRandom.mix(seed, 0x6E5 + index)).between(FaPace.GESTURE[0], FaPace.GESTURE[1]);
    }
}
FaCommandPlan.KINDS = ["cheer", "wave", "sit", "pushup", "gather"];
FaCommandPlan.TIMES = [20, 45, 70];
FaCommandPlan.SPREAD = 4;
FaCommandPlan.WINDOW = 5;
FaCommandPlan.GATHER_WINDOW = 9;
FaCommandPlan.SALT = 0x51AB;
class FaErrand {
    static next(map, x, z, last, random) {
        const near = map.stations.filter((s) => s.index !== last).map((s) => ({ index: s.index, gap: (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z) }));
        near.sort((a, b) => a.gap - b.gap || a.index - b.index);
        return near[random.index(FaErrand.CHOICES)].index;
    }
}
FaErrand.CHOICES = 4;
class FaPlan {
    constructor(map, navigator, commands, start) {
        this.map = map;
        this.navigator = navigator;
        this.commands = commands;
        this.start = start;
        this.legs = [];
        this.lastStation = -1;
        this.nextCommand = 0;
        this.cut = false;
        this.cursor = 0;
        this.random = new FaRandom(start.seed);
        this.stride = this.random.chance(FaPlan.KEYBOARD_SHARE) ? 2 : 1;
        this.time = start.at;
        this.x = start.x;
        this.z = start.z;
        this.dir = start.dir;
        this.pendingGoal = start.goal;
        while (this.nextCommand < commands.length && commands[this.nextCommand].at + 2.4 < start.at + start.broken)
            this.nextCommand++;
        if (start.broken > 0)
            this.hold(start.broken, FaMotion.BROKEN);
        else if (start.at <= 0)
            this.hold(this.random.between(0.1, 2.6), FaMotion.IDLE);
    }
    static reactDelay(seed, index, bot) {
        const range = bot ? FaPace.REACT_BOT : FaPace.REACT;
        return new FaRandom(FaRandom.mix(seed, 0xC0DE + index)).between(range[0], range[1]);
    }
    at(time) {
        const leg = this.legAt(time);
        const span = leg.t1 - leg.t0, k = span > 0 ? Math.max(0, Math.min(1, (time - leg.t0) / span)) : 1;
        return { x: leg.x0 + (leg.x1 - leg.x0) * k, z: leg.z0 + (leg.z1 - leg.z0) * k, dir: leg.dir, motion: leg.motion };
    }
    legAt(time) {
        this.ensure(time);
        if (this.cursor >= this.legs.length || this.legs[this.cursor].t0 > time)
            this.cursor = 0;
        while (this.cursor < this.legs.length - 1 && this.legs[this.cursor].t1 <= time)
            this.cursor++;
        return this.legs[this.cursor];
    }
    goalAt(time) {
        this.legAt(time);
        for (let k = this.cursor; k < this.legs.length; k++)
            if (this.legs[k].station >= 0)
                return this.legs[k].station;
        return -1;
    }
    worksDone(after, until) {
        this.ensure(until);
        const done = [];
        for (let k = this.legs.length - 1; k >= 0 && this.legs[k].t1 > after; k--) {
            const leg = this.legs[k];
            if (leg.motion === FaMotion.WORK && leg.finished && leg.t1 <= until)
                done.unshift(leg);
        }
        return done;
    }
    ensure(time) {
        const until = Math.min(time, this.start.at + FaPlan.HORIZON);
        while (!this.legs.length || this.legs[this.legs.length - 1].t1 <= until)
            this.doNext();
    }
    reactAt() {
        const command = this.commands[this.nextCommand];
        if (!command)
            return Infinity;
        const planned = command.at + FaPlan.reactDelay(this.start.seed, command.index, this.start.bot);
        return Math.max(planned, this.start.at + this.start.broken + 0.25);
    }
    add(seconds, x, z, motion, station) {
        if (this.cut)
            return false;
        if (seconds <= 0)
            return true;
        const react = this.reactAt(), end = this.time + seconds;
        const stopped = motion !== FaMotion.BROKEN && react < end, until = stopped ? Math.max(this.time, react) : end;
        const k = stopped ? (until - this.time) / seconds : 1;
        const nx = this.x + (x - this.x) * k, nz = this.z + (z - this.z) * k;
        if (until > this.time)
            this.legs.push({ t0: this.time, t1: until, x0: this.x, z0: this.z, x1: nx, z1: nz, dir: this.dir, motion, station, finished: !stopped });
        this.time = until;
        this.x = nx;
        this.z = nz;
        this.cut = stopped;
        return !stopped;
    }
    hold(seconds, motion, station = -1) { return this.add(seconds, this.x, this.z, motion, station); }
    doNext() {
        if (this.cut || this.reactAt() <= this.time) {
            this.obey();
            return;
        }
        if (this.pendingGoal >= 0) {
            const goal = this.pendingGoal;
            this.pendingGoal = -1;
            this.workAt(goal);
            return;
        }
        const roll = this.random.next(), work = this.start.bot ? 0.93 : 0.7;
        if (roll < work)
            this.workAt(this.pickStation());
        else if (roll < work + (1 - work) * 0.4)
            this.wander(this.map.plazaSpot(this.random), 0.4, 2.6);
        else if (roll < work + (1 - work) * 0.6)
            this.wander(this.map.nudgeFree(FaMap.DOCKS[this.random.index(2)].x, this.random.between(-8, 8), 0.6), 0.8, 2.4);
        else if (roll < work + (1 - work) * 0.8)
            this.wander(this.map.openSpot(this.random), 0.2, 1.8);
        else
            this.hold(this.random.between(0.5, 2.6), FaMotion.IDLE);
    }
    pickStation() { return FaErrand.next(this.map, this.x, this.z, this.lastStation, this.random); }
    workAt(index) {
        const station = this.map.stations[index];
        this.lastStation = index;
        if (!this.walkTo(this.map.workSpot(station, this.random)) || FaMap.gapTo(station.box, this.x, this.z) > FaMap.WORK_REACH)
            return;
        if (this.random.chance(0.55) && !this.hold(this.random.between(0.12, 0.9), FaMotion.IDLE))
            return;
        this.dir = FaMap.facing(station, this.x, this.z);
        if (!this.hold(this.random.between(FaPace.WORK[0], FaPace.WORK[1]), FaMotion.WORK, index))
            return;
        this.hold(this.random.between(0.1, 1.1), FaMotion.IDLE);
    }
    wander(spot, low, high) {
        if (this.walkTo(spot))
            this.hold(this.random.between(low, high), FaMotion.IDLE);
    }
    walkTo(goal) {
        for (let attempt = 0; attempt < FaPlan.REROUTES; attempt++) {
            const route = this.navigator.route({ x: this.x, z: this.z }, goal, this.random) || [];
            let arrived = true;
            for (let k = 0; k < route.length && arrived; k++) {
                if (k === 0 && this.random.chance(0.05) && !this.stepBack())
                    return false;
                if (!this.map.clearLine(this.x, this.z, route[k].x, route[k].z, FaMap.BODY)) {
                    arrived = false;
                    break;
                }
                arrived = this.walkStraight(route[k]);
                if (this.cut)
                    return false;
            }
            if (arrived)
                return true;
        }
        return true;
    }
    stepBack() {
        const dir = FaDir.wrap(this.dir + 8 + this.random.index(3) - 1), length = this.random.between(0.5, 1.8);
        return this.stride === 1 || dir % 2 === 0 ? this.piece(dir, length) : true;
    }
    walkStraight(target) {
        for (let guard = 0; guard < 40; guard++) {
            const dx = target.x - this.x, dz = target.z - this.z, length = Math.sqrt(dx * dx + dz * dz);
            if (length < FaPlan.SHORTEST_PIECE)
                return true;
            if (!this.map.clearLine(this.x, this.z, target.x, target.z, FaMap.BODY))
                return false;
            if (this.random.chance(0.05) && !this.hold(this.random.between(0.08, 0.45), FaMotion.IDLE))
                return false;
            const chunk = Math.min(length, this.random.between(1.6, 4.4));
            if (!this.zigzag(dx * chunk / length, dz * chunk / length))
                return false;
        }
        return true;
    }
    zigzag(dx, dz) {
        const step = this.stride;
        let first = FaDir.nearest(dx, dz);
        if (first % step)
            first = FaDir.wrap(first - 1);
        const cross = FaDir.X[first] * dz - FaDir.Z[first] * dx;
        let second = FaDir.wrap(first + (cross < 0 ? step : -step));
        const det = FaDir.X[first] * FaDir.Z[second] - FaDir.Z[first] * FaDir.X[second];
        let a = (dx * FaDir.Z[second] - dz * FaDir.X[second]) / det, b = (FaDir.X[first] * dz - FaDir.Z[first] * dx) / det;
        if (b > 0 && this.random.chance(0.5)) {
            [first, second] = [second, first];
            [a, b] = [b, a];
        }
        if (!this.fits(first, a, second, b)) {
            [first, second] = [second, first];
            [a, b] = [b, a];
        }
        if (!this.fits(first, a, second, b))
            return this.straightPiece(dx, dz);
        if (a < FaPlan.SHORTEST_PIECE && b < FaPlan.SHORTEST_PIECE)
            return this.straightPiece(dx, dz);
        if (a >= FaPlan.SHORTEST_PIECE && !this.piece(first, a))
            return false;
        return b >= FaPlan.SHORTEST_PIECE ? this.piece(second, b) : true;
    }
    fits(first, a, second, b) {
        const mx = this.x + FaDir.X[first] * a, mz = this.z + FaDir.Z[first] * a;
        return a >= -1e-9 && b >= -1e-9 && this.map.clearLine(this.x, this.z, mx, mz, FaMap.BODY) && this.map.clearLine(mx, mz, mx + FaDir.X[second] * b, mz + FaDir.Z[second] * b, FaMap.BODY);
    }
    straightPiece(dx, dz) {
        this.dir = FaDir.nearest(dx, dz);
        return this.add(Math.sqrt(dx * dx + dz * dz) / FaPace.ROBOT, this.x + dx, this.z + dz, FaMotion.WALK, -1);
    }
    piece(dir, length) {
        const x = this.x + FaDir.X[dir] * length, z = this.z + FaDir.Z[dir] * length;
        if (!this.map.clearLine(this.x, this.z, x, z, FaMap.BODY))
            return true;
        this.dir = dir;
        return this.add(length / FaPace.ROBOT, x, z, FaMotion.WALK, -1);
    }
    obey() {
        const command = this.commands[this.nextCommand];
        this.nextCommand++;
        this.cut = false;
        if (command.kind === "gather") {
            const spot = this.map.plazaSpot(this.random);
            if (!this.walkTo(spot))
                return;
            this.hold(Math.max(this.random.between(0.6, 1.8), command.at + FaCommandPlan.GATHER_WINDOW - 1 - this.time + this.random.between(-0.8, 1.2)), FaMotion.IDLE);
            return;
        }
        this.hold(FaCommandPlan.gestureSeconds(this.start.seed, command.index), FaMotion.OF_COMMAND[command.kind]);
        if (command.kind === "sit")
            this.hold(FaPace.STAND_UP, FaMotion.STAND);
        this.hold(this.random.between(0.1, 0.9), FaMotion.IDLE);
    }
}
FaPlan.HORIZON = 140;
FaPlan.KEYBOARD_SHARE = 0.2;
FaPlan.SHORTEST_PIECE = 0.3;
FaPlan.REROUTES = 4;
