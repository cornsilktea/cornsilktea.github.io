"use strict";
class FaStateCodec {
    static encode(sample, extra = null) {
        const head = [Math.round(sample.t * 1000), Math.round(sample.x * 100), Math.round(sample.z * 100), sample.dir, sample.motion];
        return (extra ? head.concat([extra.ring, extra.swings]) : head).join(",");
    }
    static decode(raw) {
        const v = raw.split(",").map(Number);
        if (v.length < 5 || v.some((n) => !isFinite(n)))
            return null;
        const x = Math.max(-FaMap.HALF_X, Math.min(FaMap.HALF_X, v[1] / 100)), z = Math.max(-FaMap.HALF_Z, Math.min(FaMap.HALF_Z, v[2] / 100));
        return { sample: { t: v[0] / 1000, x, z, dir: FaDir.wrap(Math.round(v[3])), motion: Math.max(0, Math.min(FaMotion.BROKEN, Math.round(v[4]))) }, extra: { ring: v.length > 5 ? v[5] : -1, swings: v.length > 6 ? v[6] : 0 } };
    }
}
class FaTiming {
}
FaTiming.CLASSROOM = { send: 0.05, buffer: 0.1 };
FaTiming.INTERNET = { send: 0.1, buffer: 0.2 };
class FaTrack {
    constructor() {
        this.samples = [];
        this.shown = { x: 0, z: 0, dir: 0, motion: 0 };
        this.errorX = 0;
        this.errorZ = 0;
        this.starvedSince = -1;
        this.lastRender = -Infinity;
        this.onStarved = () => undefined;
    }
    get newest() { return this.samples.length ? this.samples[this.samples.length - 1].t : -Infinity; }
    get last() { return this.samples.length ? this.samples[this.samples.length - 1] : null; }
    clear() { this.samples = []; this.errorX = this.errorZ = 0; this.starvedSince = -1; }
    push(sample) {
        if (sample.t <= this.newest)
            return;
        this.samples.push(sample);
        while (this.samples.length > 3 && this.samples[1].t < sample.t - FaTrack.KEEP_SECONDS)
            this.samples.shift();
    }
    at(render) {
        if (!this.samples.length)
            return this.shown;
        const dt = this.lastRender === -Infinity ? 0 : Math.max(0, render - this.lastRender), starving = render > this.newest;
        const target = this.interpolate(render);
        if (starving) {
            if (this.starvedSince < 0)
                this.starvedSince = this.newest;
        }
        else if (this.starvedSince >= 0) {
            const seconds = render - this.starvedSince;
            if (seconds > FaTrack.STARVE_MIN)
                this.onStarved(seconds, render);
            this.errorX = this.shown.x - target.x;
            this.errorZ = this.shown.z - target.z;
            this.starvedSince = -1;
        }
        const keep = Math.max(0, 1 - dt / FaTrack.HEAL_SECONDS);
        this.errorX *= keep;
        this.errorZ *= keep;
        this.lastRender = render;
        this.shown = { x: target.x + this.errorX, z: target.z + this.errorZ, dir: target.dir, motion: target.motion };
        return this.shown;
    }
    interpolate(render) {
        const list = this.samples, last = list[list.length - 1];
        if (render >= last.t)
            return last;
        let k = list.length - 1;
        while (k > 0 && list[k - 1].t > render)
            k--;
        if (k === 0)
            return list[0];
        const a = list[k - 1], b = list[k], f = (render - a.t) / (b.t - a.t);
        return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, dir: a.dir, motion: a.motion };
    }
}
FaTrack.KEEP_SECONDS = 1.6;
FaTrack.HEAL_SECONDS = 0.12;
FaTrack.STARVE_MIN = 0.02;
class FaSenderClock {
    constructor() {
        this.gaps = [];
        this.lag = null;
        this.updatedAt = 0;
    }
    arrived(sampleTime, now) {
        this.gaps.push(now - sampleTime);
        if (this.gaps.length > FaSenderClock.WINDOW)
            this.gaps.shift();
    }
    lagAt(now) {
        if (!this.gaps.length)
            return 0;
        const best = Math.min(...this.gaps);
        if (this.lag === null)
            this.lag = best;
        else {
            const room = FaSenderClock.DRIFT * Math.max(0, Math.min(0.5, now - this.updatedAt));
            this.lag += Math.max(-room, Math.min(room, best - this.lag));
        }
        this.updatedAt = now;
        return this.lag;
    }
}
FaSenderClock.WINDOW = 24;
FaSenderClock.DRIFT = 0.06;
class FaLagMirror {
    constructor() {
        this.random = new FaRandom(Math.floor(Math.random() * 4294967295));
        this.plans = new Map();
        this.peopleTotal = 0;
        this.robotTotal = 0;
    }
    robotStarved(seconds) { this.robotTotal += seconds; }
    copy(seconds, render, robots, people, step) {
        if (!robots.length || people < 1)
            return;
        this.peopleTotal += seconds;
        let owed = this.peopleTotal / people * robots.length - this.robotTotal - this.waiting(render);
        while (owed > seconds / 2) {
            owed -= seconds;
            const slot = robots[this.random.index(robots.length)], from = render + this.random.between(FaLagMirror.SPREAD[0], FaLagMirror.SPREAD[1]);
            const list = this.plans.get(slot) || [];
            list.push({ from, until: from + Math.max(FaTrack.STARVE_MIN, seconds - step / 2) });
            this.plans.set(slot, list);
        }
    }
    waiting(render) {
        let sum = 0;
        this.plans.forEach((list) => list.forEach((p) => { if (p.until > render)
            sum += p.until - p.from; }));
        return sum;
    }
    limit(slot, render) {
        const list = this.plans.get(slot);
        if (!list)
            return Infinity;
        const left = list.filter((p) => p.until > render);
        if (left.length !== list.length)
            this.plans.set(slot, left);
        const active = left.find((p) => render >= p.from - 0.25);
        return active ? active.from : Infinity;
    }
}
FaLagMirror.SPREAD = [0.2, 2.5];
class FaCrowdFeed {
    constructor(match = null) {
        this.match = match;
        this.people = new Map();
        this.clocks = new Map();
        this.heard = new Map();
        this.extras = new Map();
        this.mirror = new FaLagMirror();
        this.settled = new Map();
        this.localPose = () => null;
        this.timing = FaTiming.INTERNET;
        this.tracks = Array.from({ length: FaBalance.BODIES }, () => new FaTrack());
        this.tracks.forEach((track) => { track.onStarved = (seconds) => this.mirror.robotStarved(seconds); });
        this.fed = Array.from({ length: FaBalance.BODIES }, () => -Infinity);
        this.ownerSeen = Array.from({ length: FaBalance.BODIES }, () => -1);
    }
    attach(match) { this.match = match; }
    receive(seat, raw, now) {
        const got = FaStateCodec.decode(raw), match = this.match;
        if (!got || !match || !match.seats[seat] || match.seats[seat].record.bot)
            return;
        let clock = this.clocks.get(seat);
        if (!clock) {
            clock = new FaSenderClock();
            this.clocks.set(seat, clock);
        }
        clock.arrived(got.sample.t, now);
        this.heard.set(seat, now);
        this.extras.set(seat, got.extra);
        this.personTrack(seat).push(got.sample);
    }
    receiveDriven(seat, raw, now) {
        const got = FaStateCodec.decode(raw);
        if (!got)
            return;
        let clock = this.clocks.get(seat);
        if (!clock) {
            clock = new FaSenderClock();
            this.clocks.set(seat, clock);
        }
        clock.arrived(got.sample.t, now);
        this.extras.set(seat, got.extra);
        this.personTrack(seat).push(got.sample);
    }
    heardAt(seat) { const at = this.heard.get(seat); return at === undefined ? -Infinity : at; }
    extra(seat) { return this.extras.get(seat) || { ring: -1, swings: 0 }; }
    personTrack(seat) {
        let track = this.people.get(seat);
        if (!track) {
            track = new FaTrack();
            if (FaBalance.roleOf(seat) === "agent")
                track.onStarved = (seconds, render) => this.copyLag(seconds, render);
            this.people.set(seat, track);
        }
        return track;
    }
    copyLag(seconds, render) {
        const match = this.match;
        if (!match || seconds > 1.2)
            return;
        const planned = match.bodies.filter((b) => b.plan).map((b) => b.slot);
        this.mirror.copy(seconds, render, planned, match.bodies.length - planned.length, this.timing.send);
    }
    pose(seat) {
        const mine = this.localPose(seat);
        if (mine)
            return mine;
        const track = this.people.get(seat);
        return track ? track.last : null;
    }
    bodyPose(slot, now) {
        const match = this.match, body = match.bodies[slot];
        if (body.plan)
            return this.plannedPose(slot, body, body.plan, now);
        const mine = this.localPose(body.owner);
        if (mine)
            return mine;
        return this.handOver(slot, body, now);
    }
    personPose(seat, now) {
        const track = this.people.get(seat), clock = this.clocks.get(seat);
        if (!track || !clock || !track.last)
            return this.match.detectivePose(seat);
        return track.at(now - clock.lagAt(now) - this.timing.buffer);
    }
    render(now) { return now - this.timing.buffer; }
    plannedPose(slot, body, plan, now) {
        const track = this.tracks[slot], render = this.render(now), step = this.timing.send;
        if (this.ownerSeen[slot] !== -1) {
            this.ownerSeen[slot] = -1;
            this.fed[slot] = Math.max(this.fed[slot], render - step);
        }
        if (render < plan.start.at) {
            if (body.hiddenUntil === plan.start.at) {
                track.clear();
                this.fed[slot] = plan.start.at;
                return plan.at(plan.start.at);
            }
            if (!track.last)
                return plan.at(render);
            return track.at(render);
        }
        if (this.fed[slot] < render - 1.5)
            this.fed[slot] = render - 2 * step;
        const phase = (slot * FaCrowdFeed.STAGGER % 1) * step, limit = Math.min(render + 2 * step, this.mirror.limit(slot, render));
        for (let k = Math.floor((this.fed[slot] - phase) / step) + 1; k * step + phase <= limit; k++) {
            const t = k * step + phase, pose = plan.at(Math.max(plan.start.at, t));
            track.push({ t, x: pose.x, z: pose.z, dir: pose.dir, motion: pose.motion });
            this.fed[slot] = t;
        }
        return track.at(render);
    }
    handOver(slot, body, now) {
        const seat = body.owner, track = this.tracks[slot], person = this.people.get(seat);
        if (this.ownerSeen[slot] !== seat) {
            this.ownerSeen[slot] = seat;
            const seatState = this.match.seats[seat];
            this.settled.set(slot, seatState.aliveSince);
            if (!track.last)
                track.push({ t: seatState.aliveSince - 0.001, x: body.entry.x, z: body.entry.z, dir: body.entry.dir, motion: body.entry.motion });
        }
        if (!person || !person.last)
            return track.at(this.render(now));
        const clock = this.clocks.get(seat), start = this.settled.get(slot) || 0;
        const render = now - clock.lagAt(now) - this.timing.buffer;
        return render < start || person.newest < start ? track.at(this.render(now)) : person.at(render);
    }
}
FaCrowdFeed.STAGGER = 0.618;
