"use strict";
class TurboDriveRules {
    static wrapAngle(angle) {
        while (angle > Math.PI)
            angle -= 2 * Math.PI;
        while (angle < -Math.PI)
            angle += 2 * Math.PI;
        return angle;
    }
}
TurboDriveRules.MAX_SPEED = 44;
TurboDriveRules.ACCEL = 20;
TurboDriveRules.BRAKE = 42;
TurboDriveRules.REVERSE_MAX = 12;
TurboDriveRules.COAST_DRAG = 0.45;
TurboDriveRules.STEER_RATE = 2.1;
TurboDriveRules.STEER_FULL_AT = 0.3;
TurboDriveRules.STEER_HIGH_SPEED = 0.55;
TurboDriveRules.OFFROAD_MAX = 15;
TurboDriveRules.OFFROAD_DRAG = 2.4;
TurboDriveRules.WALL_KEEP = 0.3;
TurboDriveRules.OFFROAD_WALL_KEEP = 0.7;
TurboDriveRules.GRAVITY = 40;
TurboDriveRules.CORNER_DRAG = 0.12;
TurboDriveRules.DOWNHILL_MAX = 1.1;
TurboDriveRules.WHEEL_STEER_MAX = 0.3;
TurboDriveRules.WHEEL_STEER_FALLOFF = 6;
TurboDriveRules.WHEEL_STEER_RATE = 3;
TurboDriveRules.BODY_ROLL_RATE = 4;
TurboDriveRules.KMH = 4;
class TurboContactRules {
}
TurboContactRules.IMPACT = 0.1;
TurboContactRules.RADIUS = 0.82;
TurboContactRules.OFFSET = 1.08;
TurboContactRules.RESTITUTION = 0.45;
TurboContactRules.PUSH = 0.55;
TurboContactRules.SPIN_GAIN = 0.55;
TurboContactRules.SPIN_MAX = 0.8;
TurboContactRules.SPIN_FRICTION = 3.2;
TurboContactRules.SLIDE_FRICTION = 2.6;
TurboContactRules.INERTIA = 1.45;
TurboContactRules.NOTICE_GAP_MS = 250;
TurboContactRules.NOTICE_DEDUPE_MS = 300;
TurboContactRules.NOTICE_STALE_MS = 1000;
TurboContactRules.NOTICE_MAX_IMPULSE = 25;
class TurboLedgeFall {
    constructor() {
        this.active = false;
        this.from = 0;
        this.side = 1;
        this.sec = 0;
    }
    get drop() { return this.active ? Math.min(TurboLedgeFall.DEPTH_M, TurboLedgeFall.GRAVITY * this.sec * this.sec / 2) : 0; }
    get lean() { return this.active ? this.side * TurboLedgeFall.LEAN * Math.sin(Math.PI * Math.min(1, this.sec / TurboLedgeFall.LAND_SEC)) : 0; }
    get over() { return this.sec >= TurboLedgeFall.BACK_SEC; }
    begin(from, lateral) { this.active = true; this.from = from; this.side = lateral > 0 ? 1 : -1; this.sec = 0; }
    end() { this.active = false; }
    step(dt) {
        const inAir = this.sec < TurboLedgeFall.LAND_SEC;
        this.sec += dt;
        return inAir && this.sec >= TurboLedgeFall.LAND_SEC;
    }
    pushedOut(lateral, edge, dt) {
        const reached = Math.max(edge, lateral * this.side), clear = edge + TurboLedgeFall.CLEAR_M;
        return this.side * Math.min(edge + TurboLedgeFall.FAR_M, reached < clear ? Math.min(clear, reached + TurboLedgeFall.OUT_MPS * dt) : reached);
    }
}
TurboLedgeFall.DEPTH_M = 3;
TurboLedgeFall.GRAVITY = 14;
TurboLedgeFall.BACK_SEC = 1;
TurboLedgeFall.SLOWING = 2.4;
TurboLedgeFall.OUT_MPS = 5;
TurboLedgeFall.CLEAR_M = 2.6;
TurboLedgeFall.FAR_M = 7;
TurboLedgeFall.LEAN = 0.45;
TurboLedgeFall.LAND_SEC = Math.sqrt(2 * TurboLedgeFall.DEPTH_M / TurboLedgeFall.GRAVITY);
class TurboRoad {
    constructor(line) {
        this.line = line;
    }
    get raceMetres() { return this.line.open ? (this.line.finish - this.line.start) * this.line.step : this.line.length; }
    get raceLaps() { return this.line.open ? 1 : this.line.def.laps; }
    point(i) { return this.line.points[this.line.wrap(i)]; }
    nearest(x, z, from, span = TurboRoad.SEARCH) {
        let found = from, best = Infinity;
        for (let k = -span; k <= span; k++) {
            const i = this.line.wrap(from + k), s = this.line.points[i], dx = s.p.x - x, dz = s.p.z - z, d = dx * dx + dz * dz;
            if (d < best) {
                best = d;
                found = i;
            }
        }
        return found;
    }
    nearestAnywhere(x, z) {
        let found = 0, best = Infinity;
        this.line.points.forEach((s, i) => { const d = (s.p.x - x) * (s.p.x - x) + (s.p.z - z) * (s.p.z - z); if (d < best) {
            best = d;
            found = i;
        } });
        return found;
    }
    locate(x, z, progress) {
        if (!this.line.open || progress < 0)
            return this.nearestAnywhere(x, z);
        const i = this.nearest(x, z, this.line.indexAt(progress)), p = this.line.points[i].p;
        return Math.hypot(p.x - x, p.z - z) < this.line.width ? i : this.nearestAnywhere(x, z);
    }
    lateral(i, x, z) { const s = this.line.points[i]; return (x - s.p.x) * s.n.x + (z - s.p.z) * s.n.z; }
    along(i, x, z) { const s = this.line.points[i]; return (x - s.p.x) * s.t.x + (z - s.p.z) * s.t.z; }
    heightAt(i, along) {
        const here = this.line.points[i], next = this.point(i + (along >= 0 ? 1 : -1));
        return here.p.y + (next.p.y - here.p.y) * Math.min(1, Math.abs(along) / this.line.step);
    }
    pitchAt(i, heading) {
        const span = TurboRoad.SLOPE_SPAN, s = this.line.points[i];
        return Math.atan2(this.point(i + span).p.y - this.point(i - span).p.y, this.line.step * span * 2) * (-Math.sin(heading) * s.t.x + -Math.cos(heading) * s.t.z);
    }
    isOff(i, lateral) { const s = this.line.points[i]; return Math.abs(lateral) > (s.lim ? s.lim + 1 : this.edge); }
    get edge() { return this.line.width / 2 + TurboRoad.EDGE_SLACK_M; }
    onLedge(i) { return !!this.line.points[i].ledge; }
    isPastLedge(i, x, z) { return this.onLedge(i) && Math.abs(this.lateral(i, x, z)) > this.edge; }
    ledgeSoon(i) { return this.onLedge(i) || this.onLedge(this.line.wrap(i + Math.round(TurboRoad.LEDGE_NOTICE_M / this.line.step))); }
    wallAt(i, heading) { return this.line.def.bodyClear ? this.bodyClearAt(i, heading) : this.line.points[i].lim || this.line.width / 2 + TurboCourseLine.SHOULDER - 1.0; }
    keptInside(i, x, z, heading) {
        const at = { x, z };
        if (!this.line.def.bodyClear)
            return at;
        const { long, wide } = TurboRoad.CAR_HALF, fx = -Math.sin(heading), fz = -Math.cos(heading);
        for (let pass = 0; pass < TurboRoad.TUCK_PASSES; pass++)
            for (const [ahead, aside] of TurboRoad.CORNERS)
                this.tuckCorner(at, i, fx * long * ahead - fz * wide * aside, fz * long * ahead + fx * wide * aside);
        return at;
    }
    tuckCorner(at, from, cornerX, cornerZ) {
        const x = at.x + cornerX, z = at.z + cornerZ, i = this.nearest(x, z, from, TurboRoad.CORNER_SEARCH), lat = this.lateral(i, x, z), over = Math.abs(lat) - this.faceAt(i);
        if (over <= 0 || this.onLedge(i))
            return;
        const { n } = this.line.points[i], back = lat > 0 ? over : -over;
        at.x -= n.x * back;
        at.z -= n.z * back;
    }
    faceAt(i) { const { lim } = this.line.points[i]; return lim ? lim + TurboRoad.NARROW_FACE_M : this.line.width / 2 + TurboCourseLine.SHOULDER - TurboRoad.RAIL_ROOM_M; }
    bodyClearAt(i, heading) {
        const { n, t } = this.line.points[i], fx = -Math.sin(heading), fz = -Math.cos(heading);
        return this.faceAt(i) - TurboRoad.CAR_HALF.long * Math.abs(fx * n.x + fz * n.z) - TurboRoad.CAR_HALF.wide * Math.abs(fx * t.x + fz * t.z);
    }
    progressOf(i, laps) {
        return this.line.open ? (i - this.line.start) / Math.max(1, this.line.finish - this.line.start) : laps + i / this.line.count;
    }
    currentProgress(sent, i) {
        if (this.line.open)
            return this.progressOf(i, 0);
        const n = this.line.count;
        let drift = i - (sent - Math.floor(sent)) * n;
        if (drift > n / 2)
            drift -= n;
        else if (drift < -n / 2)
            drift += n;
        return sent + drift / n;
    }
}
TurboRoad.CAR_HALF = { long: 1.98, wide: 0.95 };
TurboRoad.NARROW_FACE_M = 0.62;
TurboRoad.RAIL_ROOM_M = 0.35;
TurboRoad.CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
TurboRoad.TUCK_PASSES = 3;
TurboRoad.CORNER_SEARCH = 6;
TurboRoad.SEARCH = 40;
TurboRoad.SLOPE_SPAN = 5;
TurboRoad.EDGE_SLACK_M = 0.8;
TurboRoad.LEDGE_NOTICE_M = 70;
class TurboBooster {
    constructor() {
        this.v = 0;
        this.chase = 0;
        this.chaseKmh = 0;
        this.tailT = 0;
        this.tailLostT = 0;
        this.offLine = false;
        this.boostOn = false;
        this.boostT = 0;
        this.boostCap = 0;
        this.boostGain = 0;
        this.boostCool = 0;
        this.surgeVis = 0;
        this.surgeFlash = 0;
    }
    resetBoost() {
        this.chase = this.chaseKmh = this.tailT = this.tailLostT = this.boostT = this.boostCap = this.boostGain = this.boostCool = this.surgeVis = this.surgeFlash = 0;
        this.offLine = this.boostOn = false;
    }
    stepBoost(gap, startLockSec, dt) {
        this.followLeader(gap.behind);
        this.burnBoost(dt);
        this.boostCool = Math.max(0, this.boostCool - dt, startLockSec);
        this.chargeTail(gap, dt);
        if (this.tailT < TurboBooster.TAIL_SEC)
            return false;
        this.tailT = 0;
        this.tailLostT = 0;
        this.boostOn = true;
        this.boostT = 0;
        this.boostCap = 0;
        this.boostCool = TurboBooster.COOLDOWN_SEC;
        return true;
    }
    chaseText() {
        if (this.boostOn)
            return "🔥 부스트!";
        if (this.tailT > 0) {
            const bars = Math.min(4, Math.floor(this.tailT / TurboBooster.TAIL_SEC * 5));
            return "부스트 충전 " + "▮".repeat(bars) + "▯".repeat(4 - bars);
        }
        if (this.boostCool > 0)
            return "부스트 재충전 " + Math.ceil(this.boostCool) + "초";
        return this.offLine ? "앞차 바로 뒤로 붙으세요" : "";
    }
    followLeader(behind) {
        const low = TurboBooster.stepKmh(behind - TurboBooster.STICKY_M), high = TurboBooster.stepKmh(behind + TurboBooster.STICKY_M);
        if (behind <= 0)
            this.chaseKmh = 0;
        else if (!(this.chaseKmh >= low && this.chaseKmh <= high))
            this.chaseKmh = TurboBooster.stepKmh(behind);
        this.chase = this.chaseKmh / TurboDriveRules.KMH;
    }
    burnBoost(dt) {
        this.boostGain = 0;
        if (!this.boostOn)
            return;
        this.boostT += dt;
        const cap = TurboBooster.BOOST_KMH / TurboDriveRules.KMH * TurboBooster.level(this.boostT);
        this.boostGain = Math.max(0, cap - this.boostCap);
        this.boostCap = cap;
        if (this.boostT >= TurboBooster.HOLD_SEC + TurboBooster.FADE_SEC) {
            this.boostOn = false;
            this.boostCap = 0;
        }
    }
    chargeTail(gap, dt) {
        const inRange = gap.behind > 0 && gap.behind <= TurboBooster.TAIL_M + (this.tailT > 0 ? TurboBooster.STICKY_M : 0);
        this.offLine = inRange && gap.side > TurboBooster.TAIL_SIDE_M + (this.offLine ? -TurboBooster.STICKY_SIDE_M : TurboBooster.STICKY_SIDE_M);
        if (inRange && !this.offLine && !this.boostCool) {
            this.tailT += dt;
            this.tailLostT = 0;
        }
        else if (this.tailT > 0) {
            this.tailLostT += dt;
            if (this.tailLostT > TurboBooster.TAIL_GRACE_SEC || this.boostCool) {
                this.tailT = 0;
                this.tailLostT = 0;
            }
        }
    }
    static level(t) {
        if (t < TurboBooster.RAMP_SEC)
            return t / TurboBooster.RAMP_SEC;
        return Math.max(0, Math.min(1, 1 - (t - TurboBooster.HOLD_SEC) / TurboBooster.FADE_SEC));
    }
    static stepKmh(behind) {
        const step = behind > 0 && TurboBooster.GAP_STEPS.find(item => behind >= item.overM);
        return step ? step.kmh : 0;
    }
}
TurboBooster.GAP_STEPS = [{ overM: 30, kmh: 25 }, { overM: 20, kmh: 15 }, { overM: 10, kmh: 10 }, { overM: 0, kmh: 5 }];
TurboBooster.TAIL_M = 25;
TurboBooster.TAIL_SIDE_M = 2.5 * 2 * TurboContactRules.RADIUS;
TurboBooster.TAIL_SEC = 3;
TurboBooster.BOOST_KMH = 40;
TurboBooster.RAMP_SEC = 0.5;
TurboBooster.HOLD_SEC = 1;
TurboBooster.FADE_SEC = 1.5;
TurboBooster.COOLDOWN_SEC = 6;
TurboBooster.START_LOCK_SEC = 5;
TurboBooster.STICKY_M = 3;
TurboBooster.STICKY_SIDE_M = 0.4;
TurboBooster.TAIL_GRACE_SEC = 0.5;
TurboBooster.SURGE_FROM_RATIO = 0.85;
TurboBooster.SURGE_FULL_KMH = 20;
TurboBooster.NO_RIVAL = { behind: 0, side: 0 };
class TurboDriver extends TurboBooster {
    constructor(roadNow, events) {
        super();
        this.roadNow = roadNow;
        this.events = events;
        this.x = 0;
        this.y = 0;
        this.z = 0;
        this.h = 0;
        this.ci = 0;
        this.prevCi = 0;
        this.lap = 0;
        this.expected = 0;
        this.fin = 0;
        this.off = false;
        this.wallT = 0;
        this.steerVis = 0;
        this.rollVis = 0;
        this.kx = 0;
        this.kz = 0;
        this.spin = 0;
        this.bumpT = 0;
        this.fall = new TurboLedgeFall();
    }
    get road() { return this.roadNow(); }
    get progress() {
        const line = this.road.line;
        if (line.open)
            return this.road.progressOf(this.ci, 0);
        return this.expected === 0 ? (this.ci - line.count) / line.count : this.lap + this.ci / line.count;
    }
    placeAt(index, lat = 0) {
        const i = this.road.line.wrap(index), s = this.road.line.points[i];
        this.x = s.p.x + s.n.x * lat;
        this.z = s.p.z + s.n.z * lat;
        this.y = s.p.y;
        this.v = 0;
        this.ci = this.prevCi = i;
        this.h = Math.atan2(-s.t.x, -s.t.z);
        this.fall.end();
        this.stopSliding();
    }
    placeOnGrid(order) {
        const slot = this.road.line.gridSlot(order);
        this.placeAt(slot.index, slot.lat);
        this.off = false;
        this.wallT = 0;
        this.steerVis = 0;
        this.rollVis = 0;
        this.fin = 0;
        this.resetBoost();
    }
    startRace() { this.lap = 0; this.expected = 0; }
    recover() { this.placeAt(this.fall.active ? this.fall.from : this.ci); this.off = false; }
    roadNotice() {
        if (this.fall.active)
            return "떨어졌어요 — 곧 길로 돌아갑니다";
        if (this.off)
            return "오프로드 — 감속 중";
        return this.road.ledgeSoon(this.ci) ? "난간 없는 길 — 떨어지지 않게 조심!" : "";
    }
    step(dt, input) {
        const racing = input.phase === "race", pedals = input.pedals;
        const throttle = racing ? (pedals.up ? 1 : 0) - (pedals.down ? 1 : 0) : 0, steer = racing ? (pedals.left ? 1 : 0) - (pedals.right ? 1 : 0) : 0;
        if (this.fall.active) {
            this.fallDown(dt);
            return;
        }
        this.useBoost(input, dt);
        this.changeSpeed(throttle, input.phase, dt);
        this.turn(steer, dt);
        this.move(dt);
        if (input.collide)
            input.collide();
        this.settleOnRoad(dt);
        if (racing)
            this.countLap();
    }
    bump(nx, nz, impulse, fromX, fromZ) {
        if (this.fall.active)
            return;
        const fx = -Math.sin(this.h), fz = -Math.cos(this.h), rx = fromX - this.x, rz = fromZ - this.z;
        const dvx = nx * impulse * TurboContactRules.IMPACT, dvz = nz * impulse * TurboContactRules.IMPACT, along = dvx * fx + dvz * fz;
        this.v += along;
        this.kx += dvx - fx * along;
        this.kz += dvz - fz * along;
        this.spin = Math.max(-TurboContactRules.SPIN_MAX, Math.min(TurboContactRules.SPIN_MAX, this.spin + (rz * dvx - rx * dvz) / TurboContactRules.INERTIA * TurboContactRules.SPIN_GAIN));
        if (this.bumpT !== 0 || impulse <= 1)
            return;
        this.bumpT = 0.25;
        this.events.bumped(impulse, fromX, this.y, fromZ, nx, nz);
    }
    stopSliding() { this.kx = 0; this.kz = 0; this.spin = 0; }
    useBoost(input, dt) {
        const fired = this.stepBoost(input.gap, input.startLockSec, dt);
        this.v += this.boostGain;
        if (fired) {
            const nearTopSpeed = this.v >= TurboDriveRules.MAX_SPEED * TurboBooster.SURGE_FROM_RATIO;
            if (nearTopSpeed)
                this.surgeFlash = 1;
            this.events.boostFired(nearTopSpeed);
        }
        const surge = this.boostOn ? Math.max(0, Math.min(1, (Math.abs(this.v) - TurboDriveRules.MAX_SPEED) / (TurboBooster.SURGE_FULL_KMH / TurboDriveRules.KMH))) : 0;
        this.surgeVis += (surge - this.surgeVis) * Math.min(1, dt * 6);
        this.surgeFlash = Math.max(0, this.surgeFlash - dt * 2.2);
    }
    changeSpeed(throttle, phase, dt) {
        const top = TurboDriveRules.MAX_SPEED + this.chase + this.boostCap, slope = this.road.pitchAt(this.ci, this.h), ratio = Math.abs(this.v) / top;
        if (throttle > 0)
            this.v += TurboDriveRules.ACCEL * (1 - ratio * ratio) * dt;
        else if (throttle < 0) {
            if (this.v > 0.5)
                this.v -= TurboDriveRules.BRAKE * dt;
            else
                this.v -= TurboDriveRules.ACCEL * 0.6 * dt;
        }
        else
            this.v -= this.v * TurboDriveRules.COAST_DRAG * dt;
        this.v -= TurboDriveRules.GRAVITY * Math.sin(slope) * dt;
        if (throttle <= 0 && this.v > 0)
            this.v -= TurboDriveRules.ACCEL * ratio * ratio * dt;
        if (phase === "done")
            this.v -= this.v * (this.road.line.open ? 3.5 : 1.5) * dt;
        if (this.off)
            this.v -= this.v * TurboDriveRules.OFFROAD_DRAG * dt;
        const cap = (this.off ? TurboDriveRules.OFFROAD_MAX : top) * (slope < 0 ? TurboDriveRules.DOWNHILL_MAX : 1);
        if (this.v > cap)
            this.v = Math.max(cap, this.v - 40 * dt);
        if (this.v < -TurboDriveRules.REVERSE_MAX)
            this.v = -TurboDriveRules.REVERSE_MAX;
        if (Math.abs(this.v) < 0.02 && throttle === 0)
            this.v = 0;
        if (phase === "countdown" || phase === "menu") {
            this.v = 0;
            this.stopSliding();
        }
    }
    turn(steer, dt) {
        const ratio = Math.abs(this.v) / TurboDriveRules.MAX_SPEED;
        const turn = steer * TurboDriveRules.STEER_RATE * (Math.min(1, ratio / TurboDriveRules.STEER_FULL_AT) * (1 - (1 - TurboDriveRules.STEER_HIGH_SPEED) * ratio));
        this.h += turn * dt * (this.v >= 0 ? 1 : -1);
        this.v -= TurboDriveRules.CORNER_DRAG * Math.abs(turn) * this.v * dt;
        const wheel = steer * TurboDriveRules.WHEEL_STEER_MAX / (1 + TurboDriveRules.WHEEL_STEER_FALLOFF * Math.min(1, ratio));
        this.steerVis += (wheel - this.steerVis) * Math.min(1, dt * TurboDriveRules.WHEEL_STEER_RATE);
        this.rollVis += (-steer * Math.min(1, ratio) * 0.05 - this.rollVis) * Math.min(1, dt * TurboDriveRules.BODY_ROLL_RATE);
    }
    move(dt) {
        this.h += this.spin * dt;
        this.spin *= Math.exp(-TurboContactRules.SPIN_FRICTION * dt);
        const fx = -Math.sin(this.h), fz = -Math.cos(this.h), keep = Math.exp(-TurboContactRules.SLIDE_FRICTION * dt);
        this.x += fx * this.v * dt + this.kx * dt;
        this.z += fz * this.v * dt + this.kz * dt;
        this.kx *= keep;
        this.kz *= keep;
        this.bumpT = Math.max(0, this.bumpT - dt);
    }
    settleOnRoad(dt) {
        this.prevCi = this.ci;
        this.ci = this.road.nearest(this.x, this.z, this.ci);
        const lat = this.road.lateral(this.ci, this.x, this.z), along = this.road.along(this.ci, this.x, this.z);
        this.y = this.road.heightAt(this.ci, along);
        if (this.road.isPastLedge(this.ci, this.x, this.z)) {
            this.dropOff(lat);
            return;
        }
        this.off = this.road.isOff(this.ci, lat);
        this.wallT = Math.max(0, this.wallT - dt);
        if (Math.abs(lat) > this.road.wallAt(this.ci, this.h))
            this.hitWall(lat > 0 ? 1 : -1, along, dt);
        ({ x: this.x, z: this.z } = this.road.keptInside(this.ci, this.x, this.z, this.h));
        this.stopAtRoadEnd(along);
    }
    dropOff(lateral) {
        this.fall.begin(this.ci, lateral);
        this.off = this.boostOn = false;
        this.boostCap = this.boostGain = this.tailT = this.surgeVis = this.surgeFlash = 0;
        this.stopSliding();
    }
    fallDown(dt) {
        const landed = this.fall.step(dt);
        this.v *= Math.exp(-TurboLedgeFall.SLOWING * dt);
        const x = this.x - Math.sin(this.h) * this.v * dt, z = this.z - Math.cos(this.h) * this.v * dt, at = this.road.nearest(x, z, this.ci), inside = this.road.onLedge(at);
        if (inside)
            this.ci = this.prevCi = at;
        else
            this.v = 0;
        const s = this.road.line.points[this.ci], along = inside ? this.road.along(this.ci, x, z) : 0, lat = this.fall.pushedOut(this.road.lateral(this.ci, x, z), this.road.edge, dt);
        this.x = s.p.x + s.n.x * lat + s.t.x * along;
        this.z = s.p.z + s.n.z * lat + s.t.z * along;
        this.y = this.road.heightAt(this.ci, along) - this.fall.drop;
        if (landed)
            this.events.landed(this.x, this.y, this.z);
        if (this.fall.over) {
            this.recover();
            this.events.climbedBack();
        }
    }
    hitWall(side, along, dt) {
        const s = this.road.line.points[this.ci], limit = this.road.wallAt(this.ci, this.h);
        this.x = s.p.x + s.n.x * limit * side + s.t.x * along;
        this.z = s.p.z + s.n.z * limit * side + s.t.z * along;
        const wallX = this.x + s.n.x * side * 0.9, wallZ = this.z + s.n.z * side * 0.9;
        if (this.wallT === 0 && Math.abs(this.v) > 6) {
            this.events.wallHit(wallX, this.y, wallZ, -s.n.x * side, -s.n.z * side);
            this.v *= s.keep || (s.lim ? TurboDriveRules.WALL_KEEP : TurboDriveRules.OFFROAD_WALL_KEEP);
        }
        else if (Math.abs(this.v) > 10 && Math.random() < dt * 25)
            this.events.wallScraped(wallX, this.y, wallZ, -s.n.x * side, -s.n.z * side);
        this.wallT = 0.4;
        const into = (this.kx * s.n.x + this.kz * s.n.z) * side;
        if (into > 0) {
            this.kx -= s.n.x * side * into * 1.3;
            this.kz -= s.n.z * side * into * 1.3;
        }
        this.spin *= 0.5;
    }
    stopAtRoadEnd(along) {
        const line = this.road.line, s = line.points[this.ci];
        const gap = !line.open ? 0 : this.ci === 0 ? Math.min(0, along) : this.ci === line.count - 1 ? Math.max(0, along) : 0;
        if (!gap)
            return;
        this.x -= s.t.x * gap;
        this.z -= s.t.z * gap;
        if (this.wallT === 0 && Math.abs(this.v) > 6)
            this.events.roadEndHit();
        this.v *= 0.2;
        this.wallT = 0.4;
    }
    countLap() { if (this.road.line.open)
        this.countOpenCourse();
    else
        this.countCircuit(); }
    countOpenCourse() {
        const line = this.road.line, next = line.start + (this.expected + 1) * (line.finish - line.start) / 8;
        if (this.expected < 7 && this.ci >= next)
            this.expected++;
        if (this.expected >= 7 && this.ci >= line.finish) {
            this.lap = 1;
            this.events.lapDone(true);
        }
    }
    countCircuit() {
        const n = this.road.line.count, quarter = Math.floor(this.ci * 4 / n);
        const forward = this.prevCi > n * 0.9 && this.ci < n * 0.1, backward = this.prevCi < n * 0.1 && this.ci > n * 0.9;
        if (this.expected < 4 && quarter === this.expected % 4 && (this.expected > 0 || forward))
            this.expected++;
        if (forward && this.expected >= 4) {
            this.lap++;
            this.expected = 1;
            this.events.lapDone(this.lap >= this.road.raceLaps);
        }
        else if (backward)
            this.expected = 0;
    }
}
