"use strict";
class TurboStateLine {
    static ofDriver(car) {
        return {
            body: [+car.x.toFixed(2), +car.z.toFixed(2), +car.h.toFixed(3), +car.v.toFixed(2), +car.progress.toFixed(4), car.fin, +car.steerVis.toFixed(2)].join(","),
            slide: +car.kx.toFixed(2) + "," + +car.kz.toFixed(2)
        };
    }
    static ofBot(bot, now) {
        return [+bot.x.toFixed(2), +bot.z.toFixed(2), +bot.h.toFixed(3), +bot.v.toFixed(2), +bot.progress.toFixed(4), bot.fin, +bot.steer.toFixed(2), Math.round(now), 0, 0, +bot.dist.toFixed(2), +bot.lat.toFixed(2)].join(",");
    }
    static readNotice(text) {
        if (!text)
            return null;
        const a = String(text).split(","), notice = { from: a[0], seq: +a[1], nx: +a[2], nz: +a[3], impulse: +a[4], at: +a[5] };
        return notice.impulse > 0 && isFinite(notice.nx + notice.nz) ? notice : null;
    }
    static writeNotice(from, seq, nx, nz, impulse, now) {
        return [from, seq, +nx.toFixed(3), +nz.toFixed(3), +impulse.toFixed(2), Math.round(now)].join(",");
    }
}
TurboStateLine.FIELDS = 7;
class TurboFrameClock {
    constructor() {
        this.offset = null;
        this.frameMs = 0;
    }
    startFrame(frameMs, wallMs) {
        const gap = wallMs - frameMs;
        this.frameMs = frameMs;
        if (this.offset === null || Math.abs(gap - this.offset) > TurboFrameClock.RESET_MS)
            this.offset = gap;
        else
            this.offset += (gap - this.offset) * TurboFrameClock.EASE;
    }
    wallNow() { return this.frameMs + (this.offset || 0); }
}
TurboFrameClock.RESET_MS = 50;
TurboFrameClock.EASE = 0.02;
class TurboMotionGuess {
    constructor(x, z, h, v, kx, kz, turning, at) {
        this.x = x;
        this.z = z;
        this.h = h;
        this.v = v;
        this.kx = kx;
        this.kz = kz;
        this.turning = turning;
        this.at = at;
    }
    poseAt(now) {
        const age = Math.max(0, Math.min(TurboMotionGuess.MAX_AGE_SEC, (now - this.at) / 1000)), midway = this.h + this.turning * age * 0.5;
        const slid = (1 - Math.exp(-TurboContactRules.SLIDE_FRICTION * age)) / TurboContactRules.SLIDE_FRICTION;
        return { x: this.x - Math.sin(midway) * this.v * age + this.kx * slid, z: this.z - Math.cos(midway) * this.v * age + this.kz * slid, h: this.h + this.turning * age, v: this.v };
    }
}
TurboMotionGuess.MAX_AGE_SEC = 0.8;
class TurboRemoteCar {
    constructor(id, car, roadNow) {
        this.id = id;
        this.car = car;
        this.roadNow = roadNow;
        this.x = 0;
        this.y = 0;
        this.z = 0;
        this.h = 0;
        this.v = 0;
        this.ci = 0;
        this.prog = -1;
        this.fin = 0;
        this.seen = false;
        this.rkx = 0;
        this.rkz = 0;
        this.hitAt = 0;
        this.hitSentAt = 0;
        this.hitSeq = -1;
        this.steerVis = 0;
        this.fall = new TurboLedgeFall();
        this.rx = 0;
        this.rz = 0;
        this.rh = 0;
        this.rv = 0;
        this.rw = 0;
        this.sentAt = 0;
        this.steer = 0;
        this.guess = null;
        this.nextGuess = null;
        this.ex = 0;
        this.ez = 0;
        this.eh = 0;
        this.snaps = [];
        this.lagHigh = 0;
        this.playDelay = 0;
    }
    get road() { return this.roadNow(); }
    get progressNow() { return this.road.currentProgress(this.prog, this.ci); }
    get offRoad() { return !this.fall.active && this.road.isOff(this.ci, this.road.lateral(this.ci, this.x, this.z)); }
    receive(text, now, keepSnapshots) {
        const a = String(text).split(",");
        if (a.length < TurboStateLine.FIELDS)
            return false;
        const sentAt = +a[7] || 0, previousHeading = this.rh, previousAt = this.sentAt;
        this.rx = +a[0];
        this.rz = +a[1];
        this.rh = +a[2];
        this.rv = +a[3];
        this.prog = +a[4];
        this.fin = +a[5];
        this.steer = +a[6];
        this.sentAt = sentAt;
        this.rkx = +a[8] || 0;
        this.rkz = +a[9] || 0;
        this.rw = this.seen && sentAt > previousAt && previousAt ? Math.max(-3, Math.min(3, TurboDriveRules.wrapAngle(this.rh - previousHeading) / ((sentAt - previousAt) / 1000))) : 0;
        this.nextGuess = new TurboMotionGuess(this.rx, this.rz, this.rh, this.rv, this.rkx, this.rkz, this.rw, sentAt || now);
        if (keepSnapshots && sentAt)
            this.pushSnapshot(sentAt, now);
        if (this.seen)
            return false;
        this.seen = true;
        this.v = this.rv;
        this.ex = this.ez = this.eh = 0;
        this.guess = null;
        this.jumpTo(this.rx, this.rz, this.rh);
        this.car.visible = true;
        return true;
    }
    update(dt, now, spectating) {
        const ease = 1 - Math.exp(-10 * dt), jumped = spectating && this.snaps.length ? this.replay(dt, now) : this.predict(dt, now, ease);
        this.ci = this.road.nearest(this.x, this.z, this.ci);
        if (spectating)
            this.followLedge(this.x, this.z);
        else
            this.followLedge(this.rx, this.rz);
        if (!this.fall.active)
            ({ x: this.x, z: this.z } = this.road.keptInside(this.ci, this.x, this.z, this.h));
        this.fall.step(dt);
        this.y = this.road.heightAt(this.ci, this.road.along(this.ci, this.x, this.z)) - this.fall.drop;
        this.steerVis += (this.steer - this.steerVis) * ease;
        return jumped;
    }
    jumpTo(x, z, h) { this.x = x; this.z = z; this.h = h; this.ci = this.road.locate(x, z, this.prog); }
    followLedge(x, z) {
        if (!this.fall.active && !this.road.onLedge(this.ci))
            return;
        const at = this.road.nearest(x, z, this.ci), past = this.road.isPastLedge(at, x, z);
        if (past && !this.fall.active)
            this.fall.begin(at, this.road.lateral(at, x, z));
        else if (!past)
            this.fall.end();
    }
    get backOnRoad() { return this.fall.active && !this.road.isPastLedge(this.road.nearest(this.rx, this.rz, this.ci), this.rx, this.rz); }
    predict(dt, now, ease) {
        const keep = Math.exp(-TurboRemoteCar.CATCH_UP_RATE * dt);
        this.ex *= keep;
        this.ez *= keep;
        this.eh *= keep;
        if (this.nextGuess)
            this.takeNextGuess(this.nextGuess, now);
        const target = this.guess.poseAt(now), jumped = this.backOnRoad || Math.hypot(this.ex, this.ez) > TurboRemoteCar.JUMP_M;
        if (jumped) {
            this.ex = this.ez = this.eh = 0;
            this.jumpTo(target.x, target.z, target.h);
        }
        this.x = target.x + this.ex;
        this.z = target.z + this.ez;
        this.h = target.h + this.eh;
        this.v += (this.rv - this.v) * ease;
        return jumped;
    }
    takeNextGuess(next, now) {
        const after = next.poseAt(now);
        if (this.guess) {
            const before = this.guess.poseAt(now);
            this.ex += before.x - after.x;
            this.ez += before.z - after.z;
            this.eh = TurboDriveRules.wrapAngle(this.eh + before.h - after.h);
        }
        else {
            this.ex = this.x - after.x;
            this.ez = this.z - after.z;
            this.eh = TurboDriveRules.wrapAngle(this.h - after.h);
        }
        this.guess = next;
        this.nextGuess = null;
    }
    replay(dt, now) {
        const rate = TurboRemoteCar.DELAY_RATE * dt * 1000;
        this.playDelay += Math.max(-rate, Math.min(rate, this.wantedDelay() - this.playDelay));
        const pose = this.poseAt(now - this.playDelay), jumped = Math.hypot(pose.x - this.x, pose.z - this.z) > TurboRemoteCar.JUMP_M;
        if (jumped)
            this.jumpTo(pose.x, pose.z, pose.h);
        this.x = pose.x;
        this.z = pose.z;
        this.h = pose.h;
        this.v = pose.v;
        return jumped;
    }
    pushSnapshot(sentAt, now) {
        const snaps = this.snaps, last = snaps[snaps.length - 1];
        if (last && sentAt <= last.t)
            return;
        const lag = now - sentAt;
        this.lagHigh = snaps.length ? Math.max(lag, this.lagHigh + (lag - this.lagHigh) * TurboRemoteCar.LAG_EASE) : lag;
        if (!snaps.length)
            this.playDelay = this.wantedDelay();
        snaps.push({ t: sentAt, x: this.rx, z: this.rz, h: this.rh, v: this.rv, kx: this.rkx, kz: this.rkz, w: this.rw });
        while (snaps.length > 2 && snaps[1].t < sentAt - TurboRemoteCar.KEEP_MS)
            snaps.shift();
    }
    wantedDelay() { return Math.max(TurboLapNetPace.minDelayMs(), Math.min(TurboRemoteCar.MAX_DELAY_MS, this.lagHigh + TurboLapNetPace.sendMs() + TurboLapNetPace.marginMs())); }
    poseAt(playT) {
        const snaps = this.snaps, last = snaps[snaps.length - 1];
        if (playT >= last.t || snaps.length < 2) {
            const age = Math.max(0, Math.min(TurboRemoteCar.MAX_EXTRAPOLATE_SEC, (playT - last.t) / 1000)), velocity = TurboRemoteCar.velocity(last);
            return { x: last.x + velocity[0] * age, z: last.z + velocity[1] * age, h: last.h + last.w * age, v: last.v };
        }
        if (playT <= snaps[0].t)
            return snaps[0];
        let i = snaps.length - 1;
        while (i > 1 && snaps[i - 1].t > playT)
            i--;
        return TurboRemoteCar.between(snaps[i - 1], snaps[i], playT);
    }
    static velocity(s) { return [-Math.sin(s.h) * s.v + s.kx, -Math.cos(s.h) * s.v + s.kz]; }
    static between(a, b, playT) {
        const span = (b.t - a.t) / 1000, u = (playT - a.t) / (b.t - a.t), u2 = u * u, u3 = u2 * u;
        const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2, va = TurboRemoteCar.velocity(a), vb = TurboRemoteCar.velocity(b);
        return {
            x: h00 * a.x + h10 * span * va[0] + h01 * b.x + h11 * span * vb[0],
            z: h00 * a.z + h10 * span * va[1] + h01 * b.z + h11 * span * vb[1],
            h: a.h + TurboDriveRules.wrapAngle(b.h - a.h) * u, v: a.v + (b.v - a.v) * u
        };
    }
}
TurboRemoteCar.CATCH_UP_RATE = 5;
TurboRemoteCar.MAX_DELAY_MS = 1500;
TurboRemoteCar.LAG_EASE = 0.05;
TurboRemoteCar.DELAY_RATE = 0.15;
TurboRemoteCar.MAX_EXTRAPOLATE_SEC = 0.3;
TurboRemoteCar.KEEP_MS = 2000;
TurboRemoteCar.JUMP_M = 20;
class TurboCarContact {
    constructor(notify) {
        this.notify = notify;
    }
    resolve(me, rivals) { rivals.forEach(rival => { if (rival.seen && !rival.fin && !rival.fall.active && Math.abs(me.y - rival.y) < TurboCourseLine.STACKED_M)
        this.touch(me, rival); }); }
    receive(me, rival, notice, now) {
        const nowMs = performance.now();
        if (!rival || !rival.seen || now - notice.at > TurboContactRules.NOTICE_STALE_MS || rival.hitSeq === notice.seq)
            return;
        rival.hitSeq = notice.seq;
        if (nowMs - rival.hitAt < TurboContactRules.NOTICE_DEDUPE_MS)
            return;
        rival.hitAt = nowMs;
        me.bump(notice.nx, notice.nz, Math.min(notice.impulse, TurboContactRules.NOTICE_MAX_IMPULSE), (me.x + rival.x) / 2, (me.z + rival.z) / 2);
    }
    touch(me, rival) {
        const hit = TurboCarContact.deepest(me, rival);
        if (!hit)
            return;
        me.x += hit.nx * hit.depth * TurboContactRules.PUSH;
        me.z += hit.nz * hit.depth * TurboContactRules.PUSH;
        const relative = (-Math.sin(me.h) * me.v + me.kx - -Math.sin(rival.h) * rival.v - rival.rkx) * hit.nx + (-Math.cos(me.h) * me.v + me.kz - -Math.cos(rival.h) * rival.v - rival.rkz) * hit.nz;
        if (relative >= 0)
            return;
        const impulse = -(1 + TurboContactRules.RESTITUTION) * relative / 2, nowMs = performance.now();
        me.bump(hit.nx, hit.nz, impulse, hit.x - hit.nx * TurboContactRules.RADIUS, hit.z - hit.nz * TurboContactRules.RADIUS);
        rival.hitAt = nowMs;
        if (impulse <= 0.4 || nowMs - rival.hitSentAt <= TurboContactRules.NOTICE_GAP_MS)
            return;
        rival.hitSentAt = nowMs;
        this.notify(rival.id, -hit.nx, -hit.nz, impulse);
    }
    static circles(x, z, h) {
        const fx = -Math.sin(h), fz = -Math.cos(h), o = TurboContactRules.OFFSET;
        return [[x + fx * o, z + fz * o], [x - fx * o, z - fz * o]];
    }
    static deepest(me, rival) {
        const reach = TurboContactRules.RADIUS * 2, theirs = TurboCarContact.circles(rival.x, rival.z, rival.h);
        let hit = null;
        for (const a of TurboCarContact.circles(me.x, me.z, me.h))
            for (const b of theirs) {
                const dx = a[0] - b[0], dz = a[1] - b[1], d = Math.hypot(dx, dz);
                if (d < reach && (!hit || reach - d > hit.depth))
                    hit = { depth: reach - d, nx: d > 1e-4 ? dx / d : 1, nz: d > 1e-4 ? dz / d : 0, x: a[0], z: a[1] };
            }
        return hit;
    }
}
class TurboBotGuide {
    constructor(road) {
        this.road = road;
        this.pace = road.line.def.botPace || 1;
        this.cornerSpeed = this.buildCorners();
        this.lat = this.buildLine();
    }
    lineAt(i) { return this.lat[this.road.line.wrap(i)] || 0; }
    latLimit(i) { return Math.max(0, Math.min(this.road.line.width / 2, this.road.line.points[i].lim || Infinity) - TurboBotGuide.EDGE_GAP); }
    buildCorners() {
        const span = TurboBotGuide.CORNER_SPAN, turnLoss = TurboDriveRules.STEER_RATE * (1 - TurboDriveRules.STEER_HIGH_SPEED) / TurboDriveRules.MAX_SPEED;
        return this.road.line.points.map((_, i) => {
            const a = this.road.point(i + span).t, b = this.road.point(i - span).t;
            const bend = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)) / (this.road.line.step * 2 * span);
            return TurboBotGuide.GRIP * this.pace * TurboDriveRules.STEER_RATE / (bend + turnLoss);
        });
    }
    buildLine() {
        const steps = (metres) => Math.max(1, Math.round(metres / this.road.line.step));
        const bend = this.road.line.points.map((s, i) => { const a = this.road.point(i + 2).t, b = this.road.point(i - 2).t; return ((a.x - b.x) * s.n.x + (a.z - b.z) * s.n.z) / (4 * this.road.line.step); });
        const near = steps(TurboBotGuide.NEAR_M), from = steps(TurboBotGuide.AHEAD_FROM_M), to = steps(TurboBotGuide.AHEAD_TO_M), smooth = steps(TurboBotGuide.SMOOTH_M);
        const raw = bend.map((_, i) => 2 * this.average(bend, i, -near, near) - this.average(bend, i, from, to) - this.average(bend, i, -to, -from));
        const sorted = raw.map(Math.abs).sort((a, b) => a - b), peak = sorted[Math.floor(sorted.length * 0.9)] || 0;
        const shaped = raw.map(value => peak > 0 ? Math.max(-1, Math.min(1, value / (peak * 0.5))) : 0);
        return shaped.map((_, i) => this.average(shaped, i, -smooth, smooth) * this.latLimit(i) * TurboBotGuide.USE);
    }
    average(values, i, from, to) {
        let sum = 0;
        for (let k = from; k <= to; k++)
            sum += values[this.road.line.wrap(i + k)];
        return sum / (to - from + 1);
    }
}
TurboBotGuide.GRIP = 0.86;
TurboBotGuide.CORNER_SPAN = 3;
TurboBotGuide.NEAR_M = 8;
TurboBotGuide.AHEAD_FROM_M = 16;
TurboBotGuide.AHEAD_TO_M = 55;
TurboBotGuide.SMOOTH_M = 12;
TurboBotGuide.USE = 0.9;
TurboBotGuide.EDGE_GAP = 1.6;
class TurboBotDriver extends TurboBooster {
    constructor(id, road, guide, order) {
        super();
        this.id = id;
        this.road = road;
        this.guide = guide;
        this.x = 0;
        this.z = 0;
        this.h = 0;
        this.fin = 0;
        this.steer = 0;
        this.sentAt = 0;
        this.sentFin = -1;
        this.slideLat = 0;
        this.heardHits = new Map();
        const slot = road.line.gridSlot(order);
        this.dist = -slot.stepsBack;
        this.lat = slot.lat;
        this.lane = slot.lat * TurboBotDriver.LANE_RATIO;
        this.ci = road.line.start;
        this.settle();
        this.faceRoad();
    }
    get progress() {
        const line = this.road.line;
        return line.open ? this.dist / Math.max(1, line.finish - line.start) : (line.start - line.count + this.dist) / line.count;
    }
    takeOver(text, notBefore) {
        const a = String(text || "").split(",");
        if (a.length < 12 || !(+a[7] >= notBefore))
            return;
        this.v = +a[3] || 0;
        this.fin = +a[5] || 0;
        this.dist = +a[10] || 0;
        this.lat = +a[11] || 0;
        this.settle();
        this.h = +a[2] || 0;
        if (!this.h)
            this.faceRoad();
    }
    continueFrom(car, progress) {
        const line = this.road.line;
        this.dist = line.open ? progress * (line.finish - line.start) : progress * line.count - line.start + line.count;
        this.lat = this.road.lateral(car.ci, car.x, car.z);
        this.v = Math.max(0, car.v);
        this.settle();
        this.h = car.h;
    }
    step(dt, rivals, raceMs) {
        const go = raceMs >= 0, ahead = go && !this.fin ? TurboBotDriver.nextAhead(rivals) : null;
        this.stepBoost(ahead ? { behind: ahead.aheadM, side: Math.abs(ahead.lat - this.lat) } : TurboBooster.NO_RIVAL, Math.max(0, TurboBooster.START_LOCK_SEC - raceMs / 1000), dt);
        this.changeSpeed(go, go && !this.fin ? this.wantedSpeed(rivals) : 0, dt);
        this.changeLane(go, rivals, ahead, dt);
        this.advance(go, dt);
        if (go && !this.fin && this.progress >= this.road.raceLaps)
            this.fin = Math.max(1, Math.round(raceMs));
    }
    takeHit(notice, now) {
        if (this.fin || now - notice.at > TurboContactRules.NOTICE_STALE_MS || this.heardHits.get(notice.from) === notice.seq)
            return;
        this.heardHits.set(notice.from, notice.seq);
        const s = this.road.line.points[this.ci], push = Math.min(notice.impulse, TurboContactRules.NOTICE_MAX_IMPULSE) * TurboContactRules.IMPACT;
        this.v = Math.max(0, this.v + (notice.nx * s.t.x + notice.nz * s.t.z) * push);
        this.slideLat += (notice.nx * s.n.x + notice.nz * s.n.z) * push;
    }
    static nextAhead(rivals) {
        return rivals.filter(rival => !rival.fin && rival.aheadM > 0).sort((p, q) => p.aheadM - q.aheadM)[0] || null;
    }
    wantedSpeed(rivals) {
        const line = this.road.line, here = Math.floor(line.start + this.dist);
        let want = TurboDriveRules.MAX_SPEED * TurboBotDriver.TOP_RATIO * this.guide.pace + this.chase + this.boostCap;
        for (let j = 0; j <= TurboBotDriver.LOOK_SAMPLES; j++) {
            const corner = this.guide.cornerSpeed[line.open ? Math.min(line.count - 1, here + j) : line.wrap(here + j)];
            want = Math.min(want, Math.sqrt(corner * corner + 2 * TurboBotDriver.BRAKE * j * line.step));
        }
        return rivals.length && rivals.every(rival => -rival.aheadM > TurboBotDriver.LEAD_EASE_M) ? want * TurboBotDriver.LEAD_EASE : want;
    }
    changeSpeed(go, want, dt) {
        this.v += this.boostGain;
        if (!go)
            this.v = 0;
        else if (this.v < want)
            this.v = Math.min(want, this.v + TurboDriveRules.ACCEL * Math.max(0.15, 1 - (this.v / TurboDriveRules.MAX_SPEED) ** 2) * dt);
        else
            this.v = Math.max(want, this.v - (this.fin ? TurboDriveRules.BRAKE * 0.4 : TurboDriveRules.BRAKE) * dt);
    }
    changeLane(go, rivals, ahead, dt) {
        const step = this.road.line.step, limit = this.guide.latLimit(this.ci), slack = TurboBotGuide.EDGE_GAP * 0.5;
        let target = this.dist * step < TurboBotDriver.LANE_HOLD_M ? this.lane : this.guide.lineAt(this.ci + Math.round(this.v * TurboBotDriver.LINE_LEAD_SEC / step));
        if (ahead && ahead.aheadM > TurboBotDriver.DODGE_AHEAD_M && ahead.aheadM <= TurboBooster.TAIL_M && !this.boostCool && !this.boostOn)
            target = ahead.lat;
        rivals.forEach(rival => {
            if (rival.aheadM > 0 && rival.aheadM < TurboBotDriver.DODGE_AHEAD_M && Math.abs(rival.lat - this.lat) < TurboBotDriver.DODGE_GAP)
                target = rival.lat + (this.lat >= rival.lat ? 1 : -1) * TurboBotDriver.DODGE_GAP * 1.3;
        });
        target = Math.max(-limit, Math.min(limit, target));
        const rate = go ? Math.min(TurboBotDriver.LAT_RATE, this.v * TurboBotDriver.LAT_PER_SPEED) : 0, move = Math.max(-rate * dt, Math.min(rate * dt, target - this.lat));
        this.lat = Math.max(-limit - slack, Math.min(limit + slack, this.lat + move + this.slideLat * dt));
        this.slideLat *= Math.exp(-TurboContactRules.SLIDE_FRICTION * dt);
    }
    advance(go, dt) {
        const line = this.road.line, px = this.x, pz = this.z, ph = this.h;
        this.dist = Math.min(line.open ? line.count - 1 - line.start : Infinity, this.dist + this.v * dt / line.step);
        this.settle();
        const dx = this.x - px, dz = this.z - pz;
        if (dx * dx + dz * dz > 1e-6)
            this.h = Math.atan2(-dx, -dz);
        else if (!go)
            this.faceRoad();
        const yawRate = dt > 0 ? TurboDriveRules.wrapAngle(this.h - ph) / dt : 0;
        this.steer += (Math.max(-1, Math.min(1, yawRate / TurboDriveRules.STEER_RATE)) * TurboDriveRules.WHEEL_STEER_MAX - this.steer) * Math.min(1, dt * TurboDriveRules.WHEEL_STEER_RATE);
    }
    settle() {
        const line = this.road.line, at = line.start + this.dist, i = Math.floor(at), f = at - i, s = this.road.point(i), next = this.road.point(i + 1);
        const nx = s.n.x + (next.n.x - s.n.x) * f, nz = s.n.z + (next.n.z - s.n.z) * f;
        this.x = s.p.x + (next.p.x - s.p.x) * f + nx * this.lat;
        this.z = s.p.z + (next.p.z - s.p.z) * f + nz * this.lat;
        this.ci = line.wrap(i + (f > 0.5 ? 1 : 0));
    }
    faceRoad() { const s = this.road.line.points[this.ci]; this.h = Math.atan2(-s.t.x, -s.t.z); }
}
TurboBotDriver.TOP_RATIO = 0.9;
TurboBotDriver.BRAKE = 24;
TurboBotDriver.LOOK_SAMPLES = 45;
TurboBotDriver.LEAD_EASE_M = 60;
TurboBotDriver.LEAD_EASE = 0.88;
TurboBotDriver.LANE_RATIO = 0.35;
TurboBotDriver.LAT_RATE = 6;
TurboBotDriver.LAT_PER_SPEED = 0.3;
TurboBotDriver.LANE_HOLD_M = 45;
TurboBotDriver.LINE_LEAD_SEC = 1.0;
TurboBotDriver.DODGE_AHEAD_M = 14;
TurboBotDriver.DODGE_GAP = 2.4;
