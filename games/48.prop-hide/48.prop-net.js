"use strict";
class PhRoomPaths {
    static room(code) { return PhRoomPaths.ROOMS + "/" + code; }
    static log(code, matchId, index) { return PhRoomPaths.room(code) + "/log/m" + matchId + "/" + index; }
    static state(code, playerId) { return PhRoomPaths.room(code) + "/st/" + playerId; }
    static press(code, playerId) { return PhRoomPaths.room(code) + "/in/" + playerId; }
}
PhRoomPaths.GAME = "prophide";
PhRoomPaths.ROOMS = "prophide/rooms";
PhRoomPaths.PARTIES = "prophide/parties";
PhRoomPaths.QUEUE = "matchQueue/prophide";
PhRoomPaths.ROUTES = "games/48.prop-hide/lan-routes.json";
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
}
class PhCourt {
    constructor(record, link, mansion) {
        this.record = record;
        this.link = link;
        this.gliders = new Map();
        this.walkers = new Map();
        this.gather = new PhGather();
        this.hold = null;
        this.onEvent = () => undefined;
        this.match = new PhMatch(record, this, mansion);
        this.match.onEvent = (event) => this.happened(event);
        this.referee = link.host ? new PhReferee(this.match, (event) => link.sendEvent(this.match.events.length - 1, event)) : null;
        const seat = link.mySeat >= 0 ? this.match.seats[link.mySeat] : null;
        if (seat && seat.role === "hunter")
            this.walkers.set(seat.index, new PhWalker(this.match, seat));
        if (seat && seat.role === "hider")
            this.gliders.set(seat.index, new PhGlider(this.match, seat));
        this.crew = link.host ? new PhBotCrew(this.match, (index, press, time) => this.judge(index, press, time), record.seed) : null;
    }
    seatPose(seat) {
        const mine = this.walkers.get(seat) || this.gliders.get(seat);
        return mine ? mine.pose : this.crew ? this.crew.pose(seat) : null;
    }
    judge(seat, press, time) { if (this.referee)
        this.referee.press(seat, press, time); }
    happened(event) {
        if (event.k === "morph") {
            const glider = this.gliders.get(event.s);
            if (glider)
                glider.refit();
            if (this.crew)
                this.crew.refit(event.s);
        }
        if (event.k === "back")
            this.settleBack(event.s);
        this.onEvent(event);
    }
    settleBack(index) {
        const pose = this.match.bodies[this.match.seats[index].body].pose, glider = this.gliders.get(index);
        if (glider)
            glider.warp(pose);
        if (this.crew)
            this.crew.warp(index, pose, this.link.time());
    }
    press(press) {
        if (this.referee)
            this.referee.press(this.link.mySeat, press, this.link.time());
        else
            this.link.sendPress(press);
    }
    advance(time, dt, dx, dz) {
        const match = this.match;
        if (match.winner)
            return;
        const steps = Math.max(1, Math.ceil(dt / 0.034)), part = dt / steps;
        for (let k = 1; k <= steps && !match.winner; k++) {
            const at = time - dt + part * k;
            match.refresh(at);
            this.steer(at, part, dx, dz);
            if (this.crew)
                this.crew.tick(at, part);
            this.hold = this.holding(at);
            if (this.referee)
                this.referee.tick(at);
        }
        match.refresh(time);
    }
    holding(time) {
        const seat = this.link.mySeat < 0 ? null : this.match.seats[this.link.mySeat];
        return seat && seat.role === "hider" ? this.gather.track(this.match, seat, time) : null;
    }
    steer(time, dt, dx, dz) {
        const seat = this.link.mySeat < 0 ? null : this.match.seats[this.link.mySeat];
        if (!seat || time < 0)
            return;
        const walker = this.walkers.get(seat.index), glider = this.gliders.get(seat.index);
        if (walker) {
            if (time < PhBalance.HIDE_SECONDS || time < seat.stunUntil)
                walker.stop();
            else
                walker.step(dx, dz, dt);
        }
        if (glider && seat.alive)
            glider.step(dx, dz, dt);
    }
}
