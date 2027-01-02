"use strict";
class PhRoomPaths {
    static log(matchId) { return "m" + matchId; }
    static driven(seat) { return "d" + seat; }
    static drivenSeat(key) {
        const found = PhRoomPaths.DRIVEN.exec(key);
        return found ? Number(found[1]) : -1;
    }
}
PhRoomPaths.GAME = "prophide";
PhRoomPaths.ROOMS = "prophide/rooms";
PhRoomPaths.PARTIES = "prophide/parties";
PhRoomPaths.QUEUE = "matchQueue/prophide";
PhRoomPaths.ROUTES = "games/48.prop-hide/lan-routes.json";
PhRoomPaths.DRIVEN = /^d([0-7])$/;
class PhPracticeLink {
    constructor(mySeat, clock) {
        this.mySeat = mySeat;
        this.clock = clock;
        this.host = true;
        this.startedAt = clock() + PhBalance.INTRO_SECONDS;
    }
    time() { return this.clock() - this.startedAt; }
    sendEvent() { return; }
    sendPress() { return; }
    sendState() { return; }
    sendDriven() { return; }
}
class PhCourt {
    constructor(record, link, mansion, pace = PhTiming.INTERNET) {
        this.record = record;
        this.link = link;
        this.mansion = mansion;
        this.pace = pace;
        this.hold = null;
        this.swings = 0;
        this.quiet = false;
        this.onEvent = () => undefined;
        this.onSwing = () => undefined;
        this.referee = null;
        this.refereeSince = 0;
        this.thawedAt = -Infinity;
        this.crew = null;
        this.glider = null;
        this.walker = null;
        this.gather = new PhGather();
        this.ready = false;
        this.newest = -1;
        this.sentAt = -Infinity;
        this.clock = link.time();
        this.feeds = record.seats.map((_, seat) => { const feed = new PhSeatFeed(); feed.onSwing = () => this.onSwing(seat); return feed; });
        this.match = this.begin();
        this.appoint(this.clock);
    }
    get judging() { return !!this.referee; }
    begin() {
        this.ready = false;
        const match = new PhMatch(this.record, this, this.mansion);
        match.onEvent = (event) => this.happened(event);
        this.match = match;
        this.ready = true;
        this.glider = this.walker = null;
        const seat = this.link.mySeat >= 0 ? match.seats[this.link.mySeat] : null;
        if (seat && seat.role === "hunter")
            this.walker = new PhWalker(match, seat);
        if (seat && seat.role === "hider")
            this.glider = new PhGlider(match, seat);
        return match;
    }
    appoint(time) {
        if (!this.link.host) {
            this.referee = null;
            this.crew = null;
            return;
        }
        if (this.referee)
            return;
        this.referee = new PhReferee(this.match, (event) => this.link.sendEvent(this.match.events.length - 1, event));
        this.refereeSince = time;
        this.match.refresh(time);
        this.crew = new PhBotCrew(this.match, (index, press, at) => this.judge(index, press, at), this.record.seed);
    }
    seatPose(seat) {
        if (!this.ready)
            return null;
        const mine = seat === this.link.mySeat && !this.match.seats[seat].away ? this.walker || this.glider : null;
        if (mine)
            return mine.pose;
        const driven = this.crew ? this.crew.pose(seat) : null;
        if (driven)
            return driven;
        const feed = this.feeds[seat];
        return seat === this.newest && feed.track.last ? feed.track.last : feed.pose(this.clock, this.pace.buffer);
    }
    judge(seat, press, time) { if (this.referee)
        this.referee.press(seat, press, time); }
    happened(event) {
        if (event.k === "morph") {
            if (this.glider && event.s === this.link.mySeat)
                this.glider.refit();
            if (this.crew)
                this.crew.refit(event.s);
        }
        if (event.k === "back")
            this.settleBack(event);
        if (event.k === "away")
            this.feeds[event.s].changeSender();
        if (event.k === "here")
            this.welcome(event.s);
        this.onEvent(event);
    }
    settleBack(event) {
        const pose = this.match.bodies[this.match.seats[event.s].body].pose;
        this.feeds[event.s].track.restart(Object.assign({ t: event.t }, pose));
        if (this.glider && event.s === this.link.mySeat)
            this.glider.warp(pose);
        if (this.crew)
            this.crew.warp(event.s, pose, this.clock);
    }
    welcome(seat) {
        const feed = this.feeds[seat], left = this.crew ? this.crew.pose(seat) : feed.track.last;
        feed.changeSender();
        if (left && seat === this.link.mySeat)
            this.place(left);
        if (left && this.crew)
            feed.track.restart(Object.assign({}, left, { t: this.clock - this.pace.buffer }));
    }
    place(pose) {
        if (this.glider)
            this.glider.warp(pose);
        if (this.walker)
            this.walker.warp(pose);
    }
    press(press) {
        if (this.referee)
            this.referee.press(this.link.mySeat, press, this.link.time());
        else
            this.link.sendPress(press);
    }
    receivePress(id, press) {
        const seat = this.record.seats.findIndex((one) => one.id === id), time = this.link.time();
        if (!this.referee || seat < 0 || this.match.seats[seat].driven)
            return;
        this.newest = seat;
        this.match.refresh(time);
        this.referee.press(seat, press, time);
        this.newest = -1;
        this.match.refresh(time);
    }
    receiveState(key, raw) {
        const now = this.link.time(), report = PhStateCodec.decode(raw), driven = PhRoomPaths.drivenSeat(key);
        if (!report || report.sample.t > now + 3 || report.sample.t < now - 30)
            return;
        if (driven >= 0) {
            if (this.match.seats[driven].driven && !this.referee)
                this.accept(driven, report, now);
            return;
        }
        const seat = this.record.seats.findIndex((one) => one.id === key);
        if (seat < 0 || this.record.seats[seat].bot)
            return;
        if (this.match.seats[seat].away) {
            if (this.feeds[seat].returned(now) && this.referee)
                this.referee.markHere(seat, now);
            return;
        }
        this.feeds[seat].heardAt = now;
        this.accept(seat, report, now);
    }
    accept(seat, report, now) { if (report.life === this.match.seats[seat].lives)
        this.feeds[seat].accept(report, now); }
    recall(raw) {
        const report = raw ? PhStateCodec.decode(raw) : null, seat = this.link.mySeat >= 0 ? this.match.seats[this.link.mySeat] : null;
        if (report && seat && !seat.away && report.life === seat.lives && report.sample.t >= seat.hereAt)
            this.place({ x: report.sample.x, z: report.sample.z, yaw: report.sample.yaw, still: report.sample.still });
    }
    sync(events) {
        if (this.match.winner && !events.length)
            return;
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
        this.quiet = events.length - mine.length > PhCourt.CATCH_UP;
        for (let k = mine.length; k < events.length && !this.match.winner; k++)
            this.match.apply(events[k]);
        this.quiet = false;
    }
    replay(events) {
        const mine = this.glider || this.walker, pose = mine ? mine.pose : null, lives = mine ? this.match.seats[this.link.mySeat].lives : 0;
        this.quiet = true;
        this.referee = null;
        this.crew = null;
        this.gather = new PhGather();
        this.begin();
        events.forEach((event) => this.match.apply(event));
        if (pose && this.match.seats[this.link.mySeat].lives === lives)
            this.place(pose);
        this.quiet = false;
    }
    advance(time, dt, dx, dz) {
        this.clock = time;
        if (this.match.winner)
            return;
        this.appoint(time);
        if (dt > PhCourt.FROZEN_GAP)
            this.thawedAt = time;
        this.watchPeople(time);
        const span = Math.min(PhCourt.LONGEST_GAP, dt), steps = Math.max(1, Math.ceil(span / PhCourt.STEP)), part = span / steps;
        for (let k = 1; k <= steps && !this.match.winner; k++) {
            const at = time - span + part * k;
            this.clock = at;
            this.match.refresh(at);
            this.steer(at, part, dx, dz);
            if (this.crew)
                this.crew.tick(at, part);
            this.hold = this.holding(at);
            if (this.referee)
                this.referee.tick(at);
        }
        this.clock = time;
        this.match.refresh(time);
        this.tell(time);
    }
    watchPeople(time) {
        const referee = this.referee;
        if (!referee)
            return;
        this.match.seats.forEach((seat) => {
            if (seat.record.bot)
                return;
            if (seat.index === this.link.mySeat) {
                referee.markHere(seat.index, time);
                return;
            }
            const heard = Math.max(this.feeds[seat.index].heardAt, this.thawedAt, Math.max(0, this.refereeSince) + PhCourt.HOST_GRACE - PhBalance.AWAY_SECONDS);
            if (time - heard > PhBalance.AWAY_SECONDS)
                referee.markAway(seat.index, time);
        });
        if (this.crew)
            this.crew.enlist();
    }
    tell(time) {
        if (this.match.winner || time < -PhBalance.INTRO_SECONDS || time - this.sentAt < this.pace.send * 0.95)
            return;
        this.sentAt = time;
        this.match.seats.forEach((seat) => {
            const mine = seat.index === this.link.mySeat, driven = seat.driven && !!this.crew;
            if (!mine && !driven)
                return;
            const pose = this.seatPose(seat.index);
            if (!pose)
                return;
            const raw = PhStateCodec.encode(time, pose, seat.lives, mine ? this.swings : 0);
            if (mine)
                this.link.sendState(raw);
            if (driven)
                this.link.sendDriven(seat.index, raw);
        });
    }
    holding(time) {
        const seat = this.link.mySeat < 0 ? null : this.match.seats[this.link.mySeat];
        return seat && seat.role === "hider" ? this.gather.track(this.match, seat, time) : null;
    }
    steer(time, dt, dx, dz) {
        const seat = this.link.mySeat < 0 ? null : this.match.seats[this.link.mySeat];
        if (!seat || time < 0)
            return;
        if (seat.away) {
            const pose = this.seatPose(seat.index);
            if (pose)
                this.place(pose);
            return;
        }
        if (this.walker) {
            if (time < seat.stunUntil)
                this.walker.stop();
            else
                this.walker.step(dx, dz, dt);
        }
        if (this.glider && seat.alive)
            this.glider.step(dx, dz, dt);
    }
}
PhCourt.HOST_GRACE = 3;
PhCourt.CATCH_UP = 6;
PhCourt.STEP = 0.034;
PhCourt.LONGEST_GAP = 20;
PhCourt.FROZEN_GAP = 0.4;
