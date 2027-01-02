"use strict";
class PhBot {
    constructor(match, seat, random, press) {
        this.match = match;
        this.seat = seat;
        this.random = random;
        this.press = press;
        this.route = [];
        this.stuckFor = 0;
        this.navigator = new PhNavigator(match.ground);
    }
    refit() { return; }
    get travelling() { return this.route.length > 0; }
    halt() { this.route = []; }
    head(to) {
        this.route = this.navigator.route(this.pose, to, this.seat.body, this.seat.role === "hunter") || [];
        this.stuckFor = 0;
        return this.route.length > 0;
    }
    heading() {
        while (this.route.length && Math.hypot(this.route[0].x - this.pose.x, this.route[0].z - this.pose.z) < 0.3)
            this.route.shift();
        return this.route.length ? { x: this.route[0].x - this.pose.x, z: this.route[0].z - this.pose.z } : { x: 0, z: 0 };
    }
    noteProgress(before, speed, dt) {
        const moved = Math.hypot(this.pose.x - before.x, this.pose.z - before.z);
        this.stuckFor = this.travelling && moved < speed * dt * 0.25 ? this.stuckFor + dt : 0;
        if (this.stuckFor > PhBot.STUCK_SECONDS)
            this.halt();
    }
    beside(body) {
        const box = body.solid.box, side = this.random.index(4), reach = 0.9;
        return side === 0 ? { x: body.pose.x, z: box.z1 + reach } : side === 1 ? { x: box.x1 + reach, z: body.pose.z } : side === 2 ? { x: box.x0 - reach, z: body.pose.z } : { x: body.pose.x, z: box.z0 - reach };
    }
}
PhBot.STUCK_SECONDS = 0.5;
class PhHiderBot extends PhBot {
    constructor(match, seat, random, press) {
        super(match, seat, random, press);
        this.lookAt = 0;
        this.frozen = false;
        this.disguised = true;
        this.glider = new PhGlider(match, seat);
        this.moveAt = random.between(0.4, 2.5);
    }
    get pose() { return this.glider.pose; }
    refit() { this.glider.refit(); }
    tick(time, dt) {
        if (!this.seat.alive)
            return;
        if (time >= this.lookAt) {
            this.lookAt = time + PhHiderBot.LOOK_SECONDS;
            this.frozen = this.threatened();
        }
        if (!this.travelling && !this.frozen && time >= this.moveAt)
            this.leave(time);
        const before = this.pose, way = this.frozen ? { x: 0, z: 0 } : this.heading();
        this.glider.step(way.x, way.z, dt);
        if (!this.frozen)
            this.noteProgress(before, PhBalance.HIDER_SPEED, dt);
        if (!this.travelling && !this.disguised && this.pose.still)
            this.disguise(time);
    }
    threatened() {
        return this.match.seats.some((seat) => {
            if (seat.role !== "hunter")
                return false;
            const at = this.match.hunterPose(seat.index);
            return this.match.sight.seesPoint(this.pose, this.seat.body, PhHiderBot.ALARM, at.x, at.z);
        });
    }
    leave(time) {
        const wanted = this.random.pick(this.match.bodies.filter((body) => !body.gone && body.id !== this.seat.body && !PhKinds.LIST[body.kind].tall));
        this.moveAt = time + this.random.between(PhHiderBot.WAIT[0], PhHiderBot.WAIT[1]);
        this.disguised = !this.head(this.beside(wanted));
    }
    disguise(time) {
        this.disguised = true;
        const target = PhAim.morph(this.match, this.seat);
        if (target >= 0)
            this.press(this.seat.index, { k: "morph", b: target }, time);
    }
}
PhHiderBot.WAIT = [5, 14];
PhHiderBot.LOOK_SECONDS = 0.25;
PhHiderBot.ALARM = 9;
class PhHunterBot extends PhBot {
    constructor(match, seat, random, press) {
        super(match, seat, random, press);
        this.target = -1;
        this.targetSince = 0;
        this.lookAt = 0;
        this.swingAt = 0;
        this.cleared = new Set();
        this.walker = new PhWalker(match, seat);
        this.guessAt = PhBalance.HIDE_SECONDS + random.between(4, 9);
    }
    get pose() { return this.walker.pose; }
    tick(time, dt) {
        if (time < PhBalance.HIDE_SECONDS || time < this.seat.stunUntil) {
            this.walker.stop();
            return;
        }
        if (time >= this.lookAt) {
            this.lookAt = time + PhHunterBot.LOOK_SECONDS;
            this.look(time);
        }
        if (!this.travelling && this.target < 0)
            this.wander();
        const before = this.pose, way = this.heading();
        this.walker.step(way.x, way.z, dt);
        this.noteProgress(before, PhBalance.HUNTER_SPEED, dt);
        this.strike(time);
    }
    look(time) {
        if (this.target >= 0 && (this.match.bodies[this.target].gone || time - this.targetSince > PhHunterBot.GIVE_UP))
            this.target = -1;
        const seen = this.match.bodies.filter((body) => !this.cleared.has(body.id) && this.match.sees(this.seat, body)), moving = seen.filter((body) => !body.pose.still);
        if (moving.length && this.target < 0 && this.random.chance(PhHunterBot.NOTICE))
            this.pick(moving[0].id, time);
        else if (this.target < 0 && time >= this.guessAt && seen.length) {
            this.guessAt = time + this.random.between(PhHunterBot.GUESS_SECONDS[0], PhHunterBot.GUESS_SECONDS[1]);
            this.pick(this.random.pick(seen).id, time);
        }
        if (this.target >= 0)
            this.approach();
    }
    pick(id, time) { this.target = id; this.targetSince = time; }
    approach() {
        const body = this.match.bodies[this.target];
        if (PhSpace.gap(body.solid.box, this.pose.x, this.pose.z) < 1.3) {
            this.halt();
            return;
        }
        this.head(body.pose);
    }
    wander() {
        const room = this.random.pick(this.match.mansion.rooms).box;
        this.head({ x: this.random.between(room.x0 + 2, room.x1 - 2), z: this.random.between(room.z0 + 2, room.z1 - 2) });
    }
    strike(time) {
        if (this.target < 0 || time < this.swingAt || this.seat.charges.at(time) < 1)
            return;
        const body = this.match.bodies[this.target];
        if (body.gone || PhSpace.gap(body.solid.box, this.pose.x, this.pose.z) > PhBalance.HAMMER_REACH - 0.3 || !this.match.sees(this.seat, body))
            return;
        this.swingAt = time + PhHunterBot.SWING_GAP;
        this.cleared.add(this.target);
        this.target = -1;
        this.halt();
        this.press(this.seat.index, { k: "hit", b: body.id }, time);
    }
}
PhHunterBot.LOOK_SECONDS = 0.2;
PhHunterBot.NOTICE = 0.08;
PhHunterBot.GUESS_SECONDS = [7, 13];
PhHunterBot.SWING_GAP = 1.1;
PhHunterBot.GIVE_UP = 7;
class PhBotCrew {
    constructor(match, press, seed) {
        this.bots = new Map();
        match.seats.forEach((seat) => {
            if (!seat.record.bot)
                return;
            const random = new PhRandom(PhRandom.mix(seed, 500 + seat.index));
            this.bots.set(seat.index, seat.role === "hunter" ? new PhHunterBot(match, seat, random, press) : new PhHiderBot(match, seat, random, press));
        });
    }
    pose(seat) { const bot = this.bots.get(seat); return bot ? bot.pose : null; }
    refit(seat) { const bot = this.bots.get(seat); if (bot)
        bot.refit(); }
    tick(time, dt) { if (time >= 0)
        this.bots.forEach((bot) => bot.tick(time, dt)); }
}
