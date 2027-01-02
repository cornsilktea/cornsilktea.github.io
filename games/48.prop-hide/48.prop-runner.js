"use strict";
class PhRunner {
    constructor(stage, record, link, looks, pace = PhTiming.INTERNET) {
        this.stage = stage;
        this.record = record;
        this.link = link;
        this.onEnd = () => undefined;
        this.swungAt = new Map();
        this.presses = new Map();
        this.watched = 0;
        this.target = -1;
        this.endClock = -1;
        this.finished = false;
        this.lastTick = -1;
        this.doorOpened = false;
        this.lastBolt = -1;
        this.court = new PhCourt(record, link, stage.mansion, pace);
        this.court.onEvent = (event) => this.happened(event);
        this.court.onSwing = (seat) => this.swing(seat);
        this.lastTime = link.time();
        stage.hud.reset(true);
        stage.hud.watch.onPick = (seat) => { this.watched = seat; this.snap(); };
        if (this.spectating)
            stage.hud.showControls(false);
        else
            stage.hud.introduce(this.me.role);
        stage.hud.board.show(this.match, link.mySeat);
        stage.world.cast(this.match, looks);
        stage.world.stars.shown = this.me.role === "hider";
        const at = this.match.poseOf(this.me);
        stage.world.rig.watch(this.me.role);
        this.snap();
        stage.world.rig.follow(at.x, at.z, 1);
        stage.world.warm();
        stage.world.playing = true;
    }
    get match() { return this.court.match; }
    get mySeat() { return this.link.mySeat; }
    get spectating() { return this.link.mySeat < 0; }
    get ended() { return this.match.winner !== null; }
    get me() { return this.match.seats[this.spectating ? this.watched : this.link.mySeat]; }
    snap() { const at = this.match.poseOf(this.me); this.stage.world.rig.snap(at.x, at.z); }
    sync(events) { this.court.sync(events); this.stage.hud.board.show(this.match, this.link.mySeat); }
    receiveState(key, raw) { this.court.receiveState(key, raw); }
    receivePress(id, record) {
        if (!record || record.m !== this.record.id || !record.p || this.presses.get(id) === record.n)
            return;
        this.presses.set(id, record.n);
        this.court.receivePress(id, record.p);
    }
    dispose() {
        this.stage.world.playing = false;
        this.stage.world.clear();
        this.stage.hud.reset(false);
        this.stage.input.joystick.reset();
    }
    act() {
        const time = this.link.time(), me = this.me;
        if (this.spectating || this.match.winner || time < 0 || !me.alive || me.away)
            return;
        if (me.role === "hunter")
            this.hammer(time, me);
        else if (this.target >= 0 && time - me.morphedAt >= PhBalance.MORPH_COOLDOWN)
            this.court.press({ k: "morph", b: this.target });
    }
    hammer(time, me) {
        if (time < PhBalance.HIDE_SECONDS || time < me.stunUntil || me.charges.at(time) < 1)
            return;
        this.court.swings++;
        this.swing(me.index);
        this.stage.hud.sound.swing();
        if (this.target >= 0)
            this.court.press({ k: "hit", b: this.target });
    }
    eye() {
        if (this.match.winner)
            return null;
        const me = this.me, seat = me.alive ? me : this.match.seats[Math.max(0, me.captor)], at = this.match.poseOf(seat);
        return { x: at.x, z: at.z, self: seat.body, radius: seat.sight, glow: PhStorm.glow(this.link.time()) };
    }
    sees(id) { const eye = this.eye(); return !eye || eye.glow > 0 || this.match.sight.sees(eye, eye.self, eye.radius, { id, box: this.match.bodies[id].solid.box }); }
    happened(event) {
        const { world, hud } = this.stage, now = performance.now() / 1000, mine = this.me.index;
        if (event.k === "end") {
            this.finish(event.w, now);
            return;
        }
        if (this.court.quiet)
            return;
        hud.board.show(this.match, this.link.mySeat);
        switch (event.k) {
            case "morph": {
                const body = this.match.seats[event.s].body, at = this.match.bodies[body].pose;
                if (!this.sees(body))
                    return;
                world.puff(at.x, at.z);
                hud.sound.morph();
                return;
            }
            case "catch": {
                hud.feed.add(this.record.seats[event.h].nick, this.record.seats[event.s].nick);
                this.swing(event.h);
                if (event.h !== mine && event.s !== mine && !this.sees(event.b))
                    return;
                world.burst(event.s, event.x, event.z, now);
                world.rig.shake(0.22);
                hud.sound.caught();
                return;
            }
            case "miss": {
                if (event.h === mine)
                    hud.flash.show(PhWords.MISSED, "miss", 1.2);
                this.swing(event.h);
                if (event.h !== mine && !this.sees(event.b))
                    return;
                world.clang(event.x, event.z);
                hud.sound.missed();
                return;
            }
            case "star": return;
            case "take": {
                world.particles.burst(event.x, 1, event.z, 12, PhWorldView.SPARK, 3.4, 0.16, 0.7, true);
                if (event.s === mine)
                    hud.flash.show(PhWords.GOT_STAR, "star", 1);
                if (this.me.role === "hider")
                    hud.sound.star();
                return;
            }
            case "back": {
                if (event.s !== mine)
                    return;
                world.rig.snap(event.x, event.z);
                hud.sound.back();
                return;
            }
        }
    }
    finish(winner, now) {
        const { world, hud } = this.stage;
        if (this.endClock >= 0)
            return;
        this.endClock = now;
        hud.board.show(this.match, this.link.mySeat);
        hud.sound.end(this.spectating || this.me.role === winner);
        world.markers.clear();
        world.reveal(this.match, now);
        hud.map.show(false);
        this.onEnd();
    }
    swing(hunter) {
        const figure = this.stage.world.hunter(hunter), now = performance.now() / 1000;
        if (!figure || now - (this.swungAt.get(hunter) || -PhRunner.SWING_GAP) < PhRunner.SWING_GAP)
            return;
        this.swungAt.set(hunter, now);
        figure.swing(now);
    }
    frame() {
        const { world, hud, input } = this.stage, time = this.link.time(), dt = Math.max(0, time - this.lastTime), now = performance.now() / 1000, way = input.direction(), smooth = Math.min(PhRunner.MAX_STEP, dt);
        this.lastTime = time;
        this.court.advance(time, dt, way.x, way.z);
        this.announce(time);
        this.aim(now);
        if (this.match.winner)
            world.rig.overview(smooth);
        else {
            const eye = this.eye();
            world.rig.follow(eye.x, eye.z, smooth);
        }
        world.draw(this.match, this.eye(), time, now, smooth);
        hud.update(Math.min(time, this.match.winner ? this.match.endedAt : Infinity), this.match.score, this.countdown(time));
        if (!this.match.winner)
            hud.map.paint(this.match, this.me, time);
        this.paintControls(time);
        if (this.match.winner && !this.finished && now - this.endClock > PhRunner.RESULT_SECONDS) {
            this.finished = true;
            hud.finish({ match: this.match, mySeat: this.link.mySeat });
        }
    }
    paintControls(time) {
        const { hud } = this.stage, live = !this.match.winner, alive = this.me.alive;
        hud.expose(live && !alive);
        hud.showControls(live && alive && !this.spectating);
        if (this.spectating && live)
            hud.watch.show(this.match, this.watched);
        else
            hud.watch.hide();
        if (!this.spectating)
            this.paintButton(time);
    }
    countdown(time) {
        const me = this.me, back = me.caughtAt + PhBalance.RETURN_SECONDS, bolt = PhStorm.until(time);
        if (this.match.winner || time < 0)
            return null;
        if (time < PhBalance.HIDE_SECONDS)
            return { name: PhWords.DOOR, seconds: Math.ceil(PhBalance.HIDE_SECONDS - time) };
        if (!me.alive)
            return back < PhBalance.MATCH_SECONDS ? { name: PhWords.BACK, seconds: Math.ceil(back - time) } : null;
        return me.role === "hider" && bolt <= PhBalance.BOLT_WARNING ? { name: PhWords.BOLT, seconds: Math.ceil(bolt) } : null;
    }
    announce(time) {
        const struck = PhStorm.current(time);
        if (struck > this.lastBolt) {
            this.lastBolt = struck;
            if (!this.match.winner)
                this.stage.hud.sound.thunder();
        }
        const second = Math.ceil(PhBalance.HIDE_SECONDS - time), last = Math.ceil(PhBalance.MATCH_SECONDS - time), mark = second > 0 && second <= 3 ? second : last > 0 && last <= 5 ? 100 + last : -1;
        if (mark >= 0 && mark !== this.lastTick && !this.match.winner)
            this.stage.hud.sound.tick();
        this.lastTick = mark;
        if (time >= PhBalance.HIDE_SECONDS && !this.doorOpened) {
            this.doorOpened = true;
            this.stage.hud.sound.door();
        }
    }
    aim(now) {
        const { markers } = this.stage.world, me = this.me, live = !this.match.winner && me.alive;
        this.target = !live ? -1 : me.role === "hunter" ? PhAim.hammer(this.match, me) : PhAim.morph(this.match, me);
        markers.target(this.target < 0 ? null : this.match.bodies[this.target], now);
        markers.hold(live ? this.court.hold : null);
        markers.mine(live && !this.spectating ? this.match.poseOf(me) : null, me.role === "hunter" ? 2.75 : PhKinds.LIST[this.match.bodies[me.body].kind].h, now);
    }
    paintButton(time) {
        const me = this.me, hasTarget = this.target >= 0;
        if (me.role === "hunter") {
            const charges = me.charges.at(Math.max(0, time)), ready = time >= PhBalance.HIDE_SECONDS && time >= me.stunUntil && charges > 0;
            this.stage.hud.button.show({ badge: String(charges), ready, fill: charges > 0 ? 1 : me.charges.progress(time), hot: ready && hasTarget });
            return;
        }
        const cool = (time - me.morphedAt) / PhBalance.MORPH_COOLDOWN, ready = time >= 0 && cool >= 1 && hasTarget;
        this.stage.hud.button.show({ badge: "", ready, fill: Math.min(1, cool), hot: ready });
    }
}
PhRunner.RESULT_SECONDS = 3.2;
PhRunner.SWING_GAP = 0.6;
PhRunner.MAX_STEP = 0.1;
class PhMenuBackdrop {
    constructor(stage) {
        this.stage = stage;
        this.court = null;
        this.time = 0;
    }
    stop() { this.court = null; }
    begin() {
        const seed = Math.floor(Math.random() * 4294967295), record = { id: 0, seed, startAt: 0, seats: PhRoster.build([], []) };
        const court = new PhCourt(record, { mySeat: -1, host: true, time: () => this.time, sendEvent: () => undefined, sendPress: () => undefined, sendState: () => undefined, sendDriven: () => undefined }, this.stage.mansion);
        this.time = PhMenuBackdrop.START;
        this.stage.world.cast(court.match, record.seats.map(() => CharacterLooks.random()));
        this.stage.world.stars.shown = true;
        court.onEvent = (event) => {
            const world = this.stage.world, now = performance.now() / 1000;
            if (event.k === "catch" || event.k === "miss") {
                const figure = world.hunter(event.h);
                if (figure)
                    figure.swing(now);
            }
            if (event.k === "catch")
                world.burst(event.s, event.x, event.z, now);
            if (event.k === "miss")
                world.clang(event.x, event.z);
            if (event.k === "morph") {
                const at = court.match.bodies[court.match.seats[event.s].body].pose;
                world.puff(at.x, at.z);
            }
        };
        return court;
    }
    frame(dt) {
        const now = performance.now() / 1000, step = Math.min(PhRunner.MAX_STEP, dt);
        if (!this.court || this.court.match.winner)
            this.court = this.begin();
        this.time += step;
        this.court.advance(this.time, step, 0, 0);
        this.stage.world.rig.orbit(now);
        this.stage.world.draw(this.court.match, null, this.time, now, step);
    }
}
PhMenuBackdrop.START = 8;
