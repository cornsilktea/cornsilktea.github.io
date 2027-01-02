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
    warp(pose, time) { void pose; void time; }
    get travelling() { return this.route.length > 0; }
    halt() { this.route = []; }
    head(to) {
        this.route = this.navigator.route(this.pose, to, this.seat.body) || [];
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
        this.awaitedBolt = -1;
        this.careless = false;
        this.glider = new PhGlider(match, seat);
        this.moveAt = random.between(0.4, 2.5);
    }
    get pose() { return this.glider.pose; }
    refit() { this.glider.refit(); }
    warp(pose, time) {
        this.glider.warp(pose);
        this.halt();
        this.frozen = false;
        this.disguised = true;
        this.moveAt = time + this.random.between(1, 4);
    }
    tick(time, dt) {
        if (!this.seat.alive)
            return;
        if (time >= this.lookAt) {
            this.lookAt = time + PhHiderBot.LOOK_SECONDS;
            this.frozen = this.threatened() || this.sheltering(time);
        }
        if (!this.travelling && !this.frozen && time >= this.moveAt && !this.gathering())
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
    sheltering(time) {
        if (PhStorm.on(time))
            return !this.careless;
        const next = PhStorm.next(time);
        if (next === null || next - time > PhHiderBot.STORM_CARE)
            return false;
        if (next !== this.awaitedBolt) {
            this.awaitedBolt = next;
            this.careless = this.random.chance(PhHiderBot.FORGET_STORM);
        }
        return !this.careless;
    }
    gathering() {
        const body = this.match.bodies[this.seat.body], room = this.match.mansion.roomAt(body.pose.x, body.pose.z);
        return this.match.stars.some((star) => !!room && star.room === room.index && PhSpace.gap(body.solid.box, star.x, star.z) <= PhBalance.STAR_REACH);
    }
    chase() {
        const far = (star) => Math.hypot(star.x - this.pose.x, star.z - this.pose.z), near = this.match.stars.slice().sort((a, b) => far(a) - far(b)).slice(0, 2);
        if (!near.length || !this.random.chance(PhHiderBot.GREED))
            return null;
        const star = this.random.pick(near), spread = PhHiderBot.STAR_SPREAD;
        return { x: star.x + this.random.between(-spread, spread), z: star.z + this.random.between(-spread, spread) };
    }
    leave(time) {
        const wanted = this.random.pick(this.match.bodies.filter((body) => !body.gone && body.id !== this.seat.body && !PhKinds.LIST[body.kind].tall));
        this.moveAt = time + this.random.between(PhHiderBot.WAIT[0], PhHiderBot.WAIT[1]);
        this.disguised = !this.head(this.chase() || this.beside(wanted));
    }
    disguise(time) {
        this.disguised = true;
        const target = PhAim.morph(this.match, this.seat);
        if (target >= 0)
            this.press(this.seat.index, { k: "morph", b: target }, time);
    }
}
PhHiderBot.WAIT = [1, 4];
PhHiderBot.LOOK_SECONDS = 0.25;
PhHiderBot.ALARM = 13;
PhHiderBot.GREED = 1;
PhHiderBot.STAR_SPREAD = 0.8;
PhHiderBot.STORM_CARE = 1.2;
PhHiderBot.FORGET_STORM = 0.3;
class PhHunterBot extends PhBot {
    constructor(match, seat, random, press) {
        super(match, seat, random, press);
        this.target = -1;
        this.targetSince = 0;
        this.lookAt = 0;
        this.swingAt = 0;
        this.cleared = new Set();
        this.heard = null;
        this.lead = null;
        this.walker = new PhWalker(match, seat);
        this.guessAt = PhBalance.HIDE_SECONDS + random.between(4, 9);
    }
    get pose() { return this.walker.pose; }
    tick(time, dt) {
        if (time < this.seat.stunUntil) {
            this.walker.stop();
            return;
        }
        if (time >= PhBalance.HIDE_SECONDS && time >= this.lookAt) {
            this.lookAt = time + PhHunterBot.LOOK_SECONDS;
            this.look(time);
        }
        if (!this.travelling && this.target < 0)
            this.wander(time);
        const before = this.pose, way = this.heading();
        this.walker.step(way.x, way.z, dt);
        this.noteProgress(before, PhBalance.HUNTER_SPEED, dt);
        this.strike(time);
    }
    look(time) {
        if (this.target >= 0 && (this.match.bodies[this.target].gone || time - this.targetSince > PhHunterBot.GIVE_UP))
            this.target = -1;
        this.listen(time);
        const bolt = PhStorm.on(time), seen = this.match.bodies.filter((body) => !this.cleared.has(body.id) && (this.match.sees(this.seat, body) || (bolt && !body.gone && Math.hypot(body.pose.x - this.pose.x, body.pose.z - this.pose.z) < PhHunterBot.BOLT_RANGE))), moving = seen.filter((body) => !body.pose.still);
        if (moving.length && this.target < 0 && this.random.chance(bolt ? PhHunterBot.BOLT_NOTICE : PhHunterBot.NOTICE))
            this.pick(moving[0].id, time);
        else if (this.target < 0 && time >= this.guessAt && seen.length) {
            this.guessAt = time + this.random.between(PhHunterBot.GUESS_SECONDS[0], PhHunterBot.GUESS_SECONDS[1]);
            this.pick(this.suspect(seen).id, time);
        }
        if (this.target >= 0)
            this.approach();
    }
    listen(time) {
        const spark = this.match.sparks[this.match.sparks.length - 1];
        if (!spark || spark === this.heard)
            return;
        this.heard = spark;
        if (this.target >= 0 || !this.random.chance(PhHunterBot.CURIOUS) || !this.head(spark))
            return;
        this.lead = spark;
        this.guessAt = time + Math.max(0, Math.hypot(spark.x - this.pose.x, spark.z - this.pose.z) - 4) / PhBalance.HUNTER_SPEED;
    }
    suspect(seen) {
        const lead = this.lead;
        this.lead = null;
        return lead ? seen.reduce((best, body) => (PhSpace.gap(body.solid.box, lead.x, lead.z) < PhSpace.gap(best.solid.box, lead.x, lead.z) ? body : best)) : this.random.pick(seen);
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
    wander(time) {
        const { rooms } = this.match.mansion, room = (time < PhBalance.HIDE_SECONDS ? rooms[PhMansion.HALL] : this.random.pick(rooms)).box;
        this.head({ x: this.random.between(room.x0 + 2, room.x1 - 2), z: this.random.between(room.z0 + 2, room.z1 - 2) });
    }
    strike(time) {
        if (this.target < 0 || time < this.swingAt || this.seat.charges.at(time) < 1)
            return;
        const body = this.match.bodies[this.target];
        if (body.gone || PhSpace.gap(body.solid.box, this.pose.x, this.pose.z) > PhBalance.HAMMER_REACH - 0.3 || !this.match.sees(this.seat, body))
            return;
        this.swingAt = time + PhHunterBot.SWING_GAP;
        this.target = -1;
        this.halt();
        this.press(this.seat.index, { k: "hit", b: body.id }, time);
        if (!body.gone)
            this.cleared.add(body.id);
    }
}
PhHunterBot.LOOK_SECONDS = 0.2;
PhHunterBot.NOTICE = 0.03;
PhHunterBot.GUESS_SECONDS = [9, 14];
PhHunterBot.SWING_GAP = 1.1;
PhHunterBot.GIVE_UP = 7;
PhHunterBot.CURIOUS = 0.2;
PhHunterBot.BOLT_NOTICE = 0.15;
PhHunterBot.BOLT_RANGE = 17;
class PhBotCrew {
    constructor(match, press, seed) {
        this.match = match;
        this.press = press;
        this.seed = seed;
        this.bots = new Map();
        this.enlist();
    }
    enlist() {
        this.match.seats.forEach((seat) => {
            if (!seat.driven) {
                this.bots.delete(seat.index);
                return;
            }
            if (this.bots.has(seat.index))
                return;
            const random = new PhRandom(PhRandom.mix(this.seed, 500 + seat.index + 16 * this.match.events.length));
            this.bots.set(seat.index, seat.role === "hunter" ? new PhHunterBot(this.match, seat, random, this.press) : new PhHiderBot(this.match, seat, random, this.press));
        });
    }
    pose(seat) { const bot = this.bots.get(seat); return bot ? bot.pose : null; }
    refit(seat) { const bot = this.bots.get(seat); if (bot)
        bot.refit(); }
    warp(seat, pose, time) { const bot = this.bots.get(seat); if (bot)
        bot.warp(pose, time); }
    tick(time, dt) { if (time >= 0)
        this.bots.forEach((bot) => bot.tick(time, dt)); }
}
