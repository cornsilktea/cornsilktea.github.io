"use strict";
class FaRunner {
    constructor(stage, record, link, looks) {
        this.stage = stage;
        this.record = record;
        this.link = link;
        this.feed = new FaCrowdFeed();
        this.observer = new FaObserver();
        this.onEnd = () => undefined;
        this.streak = "";
        this.pilot = null;
        this.referee = null;
        this.refereeSince = 0;
        this.watched = 0;
        this.sendAt = -Infinity;
        this.frozen = new Map();
        this.swingsSeen = new Map();
        this.swungAt = new Map();
        this.returning = new Map();
        this.presses = new Map();
        this.flashed = new Set();
        this.endClock = -1;
        this.stage2 = 0;
        this.drawnTime = 0;
        this.lastTick = -1;
        this.gateOpened = false;
        this.quiet = false;
        this.unmasked = new Set();
        this.warnings = Array.from({ length: FaBalance.DETECTIVES }, () => new FaRadar(FaBalance.SCAN_RADIUS + FaBalance.SCAN_MARGIN));
        this.radar = new FaRadar(FaBalance.SCAN_RADIUS, (pose) => {
            this.stage.world.markers.sweep(pose.x, pose.z, performance.now() / 1000);
            this.stage.hud.sound.scan();
        });
        this.feed.timing = FaClassroomRoute.timing();
        this.feed.localPose = (seat) => this.localPose(seat);
        this.match = this.fresh();
        stage.hud.reset(true);
        stage.hud.board.show(this.match, link.mySeat);
        stage.hud.onWatch = (seat) => { this.watched = seat; this.snap(); };
        stage.world.cast(this.match, looks, true);
        this.board();
        this.snap();
        this.stage.world.rig.follow(this.focus().x, this.focus().z, 1);
        stage.world.warm();
        stage.world.playing = true;
    }
    get spectating() { return this.link.mySeat < 0; }
    get ended() { return this.match.winner !== null; }
    get mySeat() { return this.link.mySeat; }
    get myRole() { return this.spectating ? null : FaBalance.roleOf(this.link.mySeat); }
    fresh() {
        const match = new FaMatch(this.record, this.feed, this.stage.field);
        this.feed.attach(match);
        match.onEvent = (event) => this.happened(event);
        return match;
    }
    board() {
        if (this.spectating)
            return;
        const seat = this.match.seats[this.link.mySeat], press = (one) => this.request(one);
        if (seat.role === "agent")
            this.pilot = new FaAgentPilot(this.match, seat, this.stage.hud, press);
        else {
            const pilot = new FaDetectivePilot(this.match, seat, this.stage.hud, press, (slot) => this.drawPose(slot));
            pilot.onSwing = () => this.swing(seat.index);
            this.pilot = pilot;
        }
    }
    dispose() {
        this.stage.world.playing = false;
        this.stage.world.clear();
        this.stage.hud.reset(false);
        this.stage.input.joystick.reset();
    }
    act() { if (this.pilot && !this.ended)
        this.pilot.act(this.link.time()); }
    side(step) { if (this.spectating) {
        this.watched = (this.watched + (step > 0 ? 1 : FaBalance.DETECTIVES - 1)) % FaBalance.DETECTIVES;
        this.snap();
    } }
    request(press) {
        if (this.referee)
            this.referee.press(this.link.mySeat, press, this.link.time());
        else
            this.link.sendPress(press);
    }
    receivePress(id, raw) {
        const record = raw;
        if (!record || record.m !== this.record.id || !record.p || this.presses.get(id) === record.n)
            return;
        this.presses.set(id, record.n);
        const seat = this.record.seats.findIndex((one) => one.id === id);
        if (this.referee && seat >= 0)
            this.referee.press(seat, record.p, this.link.time());
    }
    receiveState(id, raw) {
        const now = this.link.time(), sent = Number(raw.split(",")[0]) / 1000;
        if (!isFinite(sent) || sent > now + 3 || sent < now - 30)
            return;
        if (id.charAt(0) === FaRoomRules.DRIVEN_PREFIX && id.length === 2) {
            const seat = Number(id.slice(1));
            if (seat < FaBalance.DETECTIVES && this.match.seats[seat].driven && !this.referee)
                this.feed.receiveDriven(seat, raw, now);
            return;
        }
        const seat = this.record.seats.findIndex((one) => one.id === id);
        if (seat < 0)
            return;
        if (this.match.seats[seat].away)
            this.countReturn(seat, now);
        if (this.match.seats[seat].away && FaBalance.roleOf(seat) === "detective")
            return;
        this.feed.receive(seat, raw, now);
    }
    countReturn(seat, now) {
        const before = this.returning.get(seat), hits = before && now - before.at < FaRunner.RETURN_GAP ? before.hits + 1 : 1;
        this.returning.set(seat, { at: now, hits });
        if (hits < FaRunner.RETURN_HITS || !this.referee)
            return;
        this.returning.delete(seat);
        this.referee.markBack(seat, now);
    }
    sync(events) {
        const mine = this.match.events, both = Math.min(mine.length, events.length);
        for (let k = 0; k < both; k++)
            if (mine[k].k !== events[k].k || mine[k].t !== events[k].t) {
                this.replay(events);
                return;
            }
        if (events.length < mine.length) {
            if (!this.referee)
                this.replay(events);
            return;
        }
        this.quiet = events.length - mine.length > 6;
        for (let k = mine.length; k < events.length && !this.match.winner; k++)
            this.match.apply(events[k]);
        this.quiet = false;
    }
    replay(events) {
        const pose = this.pilot ? this.pilot.pose : null;
        this.quiet = true;
        this.match = this.fresh();
        this.referee = null;
        events.forEach((event) => this.match.apply(event));
        this.stage.hud.board.show(this.match, this.link.mySeat);
        this.board();
        if (pose && this.pilot)
            this.pilot.restore(pose);
        this.quiet = false;
    }
    localPose(seat) {
        if (seat === this.link.mySeat && this.pilot && !this.match.seats[seat].away)
            return this.pilot.pose;
        return this.referee && this.match.seats[seat].driven ? this.referee.sleuthPose(seat) : null;
    }
    drawPose(slot) {
        const held = this.frozen.get(slot);
        if (held && this.drawnTime < held.until)
            return held.pose;
        return this.feed.bodyPose(slot, this.drawnTime);
    }
    detectivePose(seat) { return this.localPose(seat) || this.feed.personPose(seat, this.drawnTime); }
    focus() {
        if (this.pilot && this.myRole === "agent")
            return this.pilot.pose;
        return this.detectivePose(this.spectating ? this.watched : this.link.mySeat);
    }
    snap() { const at = this.focus(); this.stage.world.rig.snap(at.x, at.z); }
    near(x, z) { const at = this.focus(); return Math.hypot(at.x - x, at.z - z) < FaRunner.EAR_SHOT; }
    swing(seat) {
        const figure = this.stage.world.detective(seat), clock = performance.now() / 1000;
        if (!figure || clock - (this.swungAt.get(seat) || -10) < 0.6)
            return;
        this.swungAt.set(seat, clock);
        figure.swing(clock);
        const at = this.detectivePose(seat);
        if (this.near(at.x, at.z))
            this.stage.hud.sound.swing();
    }
    happened(event) {
        this.stage.hud.gauge.set(this.match.gauge);
        this.stage.hud.board.show(this.match, this.link.mySeat);
        if (event.k === "end") {
            this.finish();
            return;
        }
        const mine = this.link.mySeat, pilot = this.pilot;
        if (event.k === "enter" && event.a === mine)
            window.setTimeout(() => { if (!this.ended)
                this.snap(); }, 0);
        if (event.k === "task" && event.a === mine && pilot instanceof FaAgentPilot) {
            pilot.nextGoal();
            if (!this.quiet)
                this.stage.hud.sound.taskDone();
        }
        if (this.quiet)
            return;
        if (event.k === "hit")
            this.struck(event);
    }
    struck(event) {
        const { world, hud } = this.stage, clock = performance.now() / 1000, mine = this.link.mySeat, hunter = this.match.seats[event.d];
        this.swing(event.d);
        const doer = event.d === mine || (this.spectating && this.watched === event.d), close = this.near(event.x, event.z);
        if (event.d === mine && this.pilot instanceof FaDetectivePilot)
            this.pilot.settle();
        this.frozen.set(event.b, { pose: { x: event.x, z: event.z, dir: event.r, motion: FaMotion.IDLE }, until: event.t + (event.a >= 0 ? 0.35 : 0.05) });
        if (event.a >= 0) {
            const prey = this.match.seats[event.a];
            world.caught(event.a, event.b, event.x, event.z, clock);
            hud.feed.add(hunter.record.nick, prey.record.nick);
            hud.sound.caught(doer || event.a === mine || close);
            if (doer)
                hud.center.show(FaWords.CAUGHT_IT, "catch", FaRunner.SAY_SECONDS);
            if (doer || event.a === mine)
                world.rig.shake(0.3);
            return;
        }
        world.clang(event.b, event.x, event.z, clock);
        const figure = world.detective(event.d);
        if (figure)
            world.later(clock + 0.14, () => figure.bounce(performance.now() / 1000));
        hud.feed.add(hunter.record.nick, null);
        hud.sound.clang(doer || close);
        if (doer)
            hud.center.show(FaWords.WAS_ROBOT, "miss", FaRunner.SAY_SECONDS);
    }
    finish() {
        if (this.endClock >= 0)
            return;
        this.endClock = performance.now() / 1000;
        const { hud } = this.stage, role = this.myRole, won = role === null ? true : (role === "agent") === (this.match.winner === "a");
        hud.mini.close();
        hud.exposure(0);
        hud.order(null);
        hud.center.show(FaWords.WIN[this.match.winner || "d"], this.match.winner === "a" ? "winAgent" : "winDetective", FaRunner.REVEAL_SECONDS);
        hud.sound.end(won);
        this.onEnd();
    }
    judge(time) {
        if (!this.link.host) {
            this.referee = null;
            return;
        }
        if (this.ended)
            return;
        if (!this.referee) {
            this.referee = new FaReferee(this.match, (event) => this.link.sendEvent(this.match.events.length - 1, event), new FaRandom(Math.floor(Math.random() * 4294967295)));
            this.referee.resumeAt(Math.max(0, time));
            this.refereeSince = time;
        }
        if (time < 0)
            return;
        this.referee.tick(time);
        this.record.seats.forEach((one, seat) => {
            const state = this.match.seats[seat];
            if (one.bot || !this.referee || this.ended)
                return;
            if (seat === this.link.mySeat) {
                if (state.away)
                    this.referee.markBack(seat, time);
                return;
            }
            if (state.away)
                return;
            const heard = Math.max(this.feed.heardAt(seat), this.refereeSince + FaRunner.HOST_GRACE - FaBalance.AWAY_SECONDS, FaRunner.HOST_GRACE - FaBalance.AWAY_SECONDS);
            if (time - heard > FaBalance.AWAY_SECONDS)
                this.referee.markAway(seat, time, this.feed.pose(seat));
        });
    }
    tell(time) {
        if (this.ended || time < -FaBalance.INTRO_SECONDS || time - this.sendAt < this.feed.timing.send * 0.95)
            return;
        this.sendAt = time;
        const pilot = this.pilot;
        if (pilot) {
            const extra = pilot instanceof FaDetectivePilot ? { ring: pilot.ring, swings: pilot.swings } : null;
            this.link.sendState(FaStateCodec.encode(Object.assign({ t: time }, pilot.pose), extra));
        }
        if (!this.referee)
            return;
        for (let seat = 0; seat < FaBalance.DETECTIVES; seat++) {
            const pose = this.match.seats[seat].driven ? this.referee.sleuthPose(seat) : null;
            if (pose)
                this.link.sendDriven(seat, FaStateCodec.encode(Object.assign({ t: time }, pose), { ring: this.sleuthRing(seat, pose, time), swings: 0 }));
        }
    }
    sleuthRing(seat, pose, time) {
        return time < FaBalance.GATE_SECONDS || time < this.match.seats[seat].stunUntil ? -1 : FaHammerAim.pick(this.match, pose, time, (slot) => this.match.pose(slot, time));
    }
    frame(dt) {
        const time = this.link.time(), clock = performance.now() / 1000, { world, hud } = this.stage;
        this.judge(time);
        if (!this.ended) {
            this.drawnTime = time;
            this.steer(time, dt);
            this.tell(time);
            this.observer.watch(this.match, time, (slot) => this.drawPose(slot));
        }
        this.unmask(time);
        this.drawCrowd(clock, dt);
        this.drawDetectives(clock, dt);
        if (this.ended)
            this.showEnd(clock, dt);
        else {
            this.paintHud(time);
            this.paintMarkers(time, clock);
            const at = this.focus();
            world.rig.follow(at.x, at.z, dt);
            hud.sound.music(time, time > FaBalance.MATCH_SECONDS - FaBalance.LAST_SECONDS);
        }
        world.factoryView.update(this.drawnTime, dt, this.match.flashingAt(this.drawnTime));
        this.hearFlashes();
        world.draw(clock, dt);
    }
    steer(time, dt) {
        const pilot = this.pilot;
        if (!pilot)
            return;
        const seat = this.match.seats[this.link.mySeat];
        if (seat.away && pilot instanceof FaDetectivePilot) {
            pilot.restore(this.feed.personPose(seat.index, time));
            return;
        }
        pilot.update(time, dt, this.stage.input.direction());
    }
    hearFlashes() {
        this.match.flashingAt(this.drawnTime).forEach((flash) => {
            if (this.flashed.has(flash))
                return;
            this.flashed.add(flash);
            const station = this.match.map.stations[flash.station];
            if (this.near(station.x, station.z))
                this.stage.hud.sound.flash();
        });
    }
    unmaskedSlots(time) {
        if (this.ended)
            return [];
        const radars = this.myRole === "agent" ? this.warnings : [this.radar];
        return radars.reduce((all, radar, k) => {
            const seat = this.myRole === "agent" ? k : this.spectating ? this.watched : this.link.mySeat;
            return radar.watch(this.match, seat, this.detectivePose(seat), time) === null ? all : all.concat(radar.unmasked(this.match, time));
        }, []);
    }
    unmask(time) {
        const before = this.unmasked, { world } = this.stage;
        this.unmasked = new Set(this.unmaskedSlots(time));
        this.match.seats.forEach((seat) => {
            if (seat.role === "agent")
                world.unmask(seat.index, seat.body >= 0 && this.unmasked.has(seat.body) ? this.drawPose(seat.body) : null);
        });
        this.match.bodies.forEach((body) => { if (body.owner >= 0 && before.has(body.slot) !== this.unmasked.has(body.slot))
            world.sparkle(this.drawPose(body.slot)); });
    }
    drawCrowd(clock, dt) {
        const crowd = this.stage.world.crowd;
        this.match.bodies.forEach((body) => {
            const held = this.frozen.get(body.slot), visible = !this.unmasked.has(body.slot) && this.match.visible(body.slot, this.drawnTime) && !(held && this.drawnTime < held.until && body.hiddenUntil > held.until);
            crowd.place(body.slot, this.drawPose(body.slot), visible, clock, dt);
        });
    }
    drawDetectives(clock, dt) {
        for (let seat = 0; seat < FaBalance.DETECTIVES; seat++) {
            const figure = this.stage.world.detective(seat);
            if (!figure)
                continue;
            if (seat !== this.link.mySeat) {
                const swings = this.feed.extra(seat).swings, before = this.swingsSeen.get(seat);
                if (before !== undefined && swings > before)
                    this.swing(seat);
                this.swingsSeen.set(seat, swings);
            }
            if (this.ended && this.match.winner === "d") {
                figure.cheer(dt);
                continue;
            }
            figure.update(this.detectivePose(seat), clock, dt, this.drawnTime < this.match.seats[seat].stunUntil);
        }
    }
    paintMarkers(time, clock) {
        const markers = this.stage.world.markers, pilot = this.pilot;
        let ring = -1;
        if (pilot instanceof FaDetectivePilot)
            ring = pilot.ring;
        else if (this.spectating)
            ring = this.referee && this.match.seats[this.watched].driven ? this.sleuthRing(this.watched, this.detectivePose(this.watched), time) : this.feed.extra(this.watched).ring;
        markers.target(ring >= 0 && ring < FaBalance.BODIES ? this.drawPose(ring) : null, clock);
        const agent = pilot instanceof FaAgentPilot && pilot.alive ? pilot : null;
        markers.mine(agent ? agent.pose : null, clock);
        markers.goal(agent && agent.goal >= 0 && !agent.working ? this.match.map.stations[agent.goal] : null, agent ? agent.pose : null, clock);
    }
    paintHud(time) {
        const { hud } = this.stage, pilot = this.pilot, seat = this.spectating ? this.match.seats[this.watched] : this.match.seats[this.link.mySeat];
        hud.time(time);
        hud.roleCard(this.myRole, -time);
        const command = time >= 0 ? FaCommandPlan.activeAt(this.match.commands, time) : null;
        if (hud.order(command))
            hud.sound.siren();
        if (pilot)
            pilot.paint(time);
        hud.gateCount(time >= 0 ? FaBalance.GATE_SECONDS - time : 0);
        if (!this.gateOpened && time >= FaBalance.GATE_SECONDS) {
            this.gateOpened = true;
            if (time < FaBalance.GATE_SECONDS + 1)
                hud.sound.gate();
        }
        hud.exposure(this.myRole === "agent" && seat.body < 0 ? Math.max(0.01, seat.caughtAt + FaBalance.RESPAWN_SECONDS - time) : 0);
        hud.nearby(seat.role === "detective" ? this.radar.watch(this.match, seat.index, this.detectivePose(seat.index), time) : null);
        hud.charges(seat.charges.at(Math.max(0, time)), seat.charges.progress(Math.max(0, time)), this.spectating);
        if (this.spectating)
            hud.watching(this.match.seats.slice(0, FaBalance.DETECTIVES).map((one) => one.record.nick), this.watched);
        const left = Math.ceil(FaBalance.MATCH_SECONDS - time);
        if (left <= 5 && left > 0 && left !== this.lastTick) {
            this.lastTick = left;
            hud.sound.tick();
        }
    }
    showEnd(clock, dt) {
        const { world, hud } = this.stage, age = clock - this.endClock;
        if (this.stage2 === 0) {
            this.stage2 = 1;
            world.markers.clear();
            FaDom.show(FaDom.el("controls"), false);
            FaDom.show(FaDom.el("watchBar"), false);
            hud.nearby(null);
            hud.charges(0, 0, false);
            hud.gateCount(0);
            hud.roleCard(null, 0);
        }
        if (this.stage2 === 1 && age > 0.9) {
            this.stage2 = 2;
            world.reveal(this.match, (slot) => this.drawPose(slot), this.link.mySeat);
        }
        if (this.stage2 === 2 && age > FaRunner.REVEAL_SECONDS) {
            this.stage2 = 3;
            hud.result.show({ mySeat: this.link.mySeat, match: this.match, observer: this.observer, streak: this.streak });
        }
        if (age > 0.5)
            world.rig.overview(dt);
    }
}
FaRunner.REVEAL_SECONDS = 3.4;
FaRunner.HOST_GRACE = 3;
FaRunner.RETURN_GAP = 0.4;
FaRunner.RETURN_HITS = 3;
FaRunner.EAR_SHOT = 14;
FaRunner.SAY_SECONDS = 0.8;
class FaMenuBackdrop {
    constructor(world, field) {
        this.world = world;
        this.field = field;
        this.match = null;
        this.feed = null;
        this.startedAt = 0;
    }
    stop() { this.match = null; }
    frame(dt) {
        const clock = performance.now() / 1000;
        if (!this.match || clock - this.startedAt > FaBalance.MATCH_SECONDS - 14) {
            const seed = Math.floor(Math.random() * 4294967295);
            this.startedAt = clock;
            this.feed = new FaCrowdFeed();
            this.match = new FaMatch({ id: 1, seed, startAt: 0, seats: FaRoster.build([], []) }, this.feed, this.field);
            this.feed.attach(this.match);
            this.world.clear();
        }
        const time = clock - this.startedAt + 4, feed = this.feed;
        this.match.bodies.forEach((body) => this.world.crowd.place(body.slot, feed.bodyPose(body.slot, time), true, clock, dt));
        this.world.factoryView.update(time + FaBalance.GATE_SECONDS, dt, []);
        this.world.rig.orbit(clock);
        this.world.draw(clock, dt);
    }
}
