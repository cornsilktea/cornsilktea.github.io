interface TurboSnapshot { t: number; x: number; z: number; h: number; v: number; kx: number; kz: number; w: number }

interface TurboPose { x: number; z: number; h: number; v: number }

interface TurboHitNotice { from: string; seq: number; nx: number; nz: number; impulse: number; at: number }

interface TurboRivalSighting { aheadM: number; lat: number; fin: number }

class TurboStateLine {
  static readonly FIELDS = 7;

  static ofDriver(car: TurboDriver): { body: string; slide: string } {
    return {
      body: [+car.x.toFixed(2), +car.z.toFixed(2), +car.h.toFixed(3), +car.v.toFixed(2), +car.progress.toFixed(4), car.fin, +car.steerVis.toFixed(2)].join(","),
      slide: +car.kx.toFixed(2) + "," + +car.kz.toFixed(2)
    };
  }

  static ofBot(bot: TurboBotDriver, now: number): string {
    return [+bot.x.toFixed(2), +bot.z.toFixed(2), +bot.h.toFixed(3), +bot.v.toFixed(2), +bot.progress.toFixed(4), bot.fin, +bot.steer.toFixed(2), Math.round(now), 0, 0, +bot.dist.toFixed(2), +bot.lat.toFixed(2)].join(",");
  }

  static readNotice(text: string | null): TurboHitNotice | null {
    if (!text) return null;
    const a = String(text).split(","), notice = { from: a[0], seq: +a[1], nx: +a[2], nz: +a[3], impulse: +a[4], at: +a[5] };
    return notice.impulse > 0 && isFinite(notice.nx + notice.nz) ? notice : null;
  }

  static writeNotice(from: string, seq: number, nx: number, nz: number, impulse: number, now: number): string {
    return [from, seq, +nx.toFixed(3), +nz.toFixed(3), +impulse.toFixed(2), Math.round(now)].join(",");
  }
}

class TurboFrameClock {
  static readonly RESET_MS = 50;
  static readonly EASE = 0.02;
  private offset: number | null = null;
  private frameMs = 0;

  startFrame(frameMs: number, wallMs: number): void {
    const gap = wallMs - frameMs;
    this.frameMs = frameMs;
    if (this.offset === null || Math.abs(gap - this.offset) > TurboFrameClock.RESET_MS) this.offset = gap;
    else this.offset += (gap - this.offset) * TurboFrameClock.EASE;
  }

  wallNow(): number { return this.frameMs + (this.offset || 0); }
}

class TurboMotionGuess {
  static readonly MAX_AGE_SEC = 0.8;

  constructor(private readonly x: number, private readonly z: number, private readonly h: number, private readonly v: number, private readonly kx: number, private readonly kz: number, private readonly turning: number, private readonly at: number) {}

  poseAt(now: number): TurboPose {
    const age = Math.max(0, Math.min(TurboMotionGuess.MAX_AGE_SEC, (now - this.at) / 1000)), midway = this.h + this.turning * age * 0.5;
    const slid = (1 - Math.exp(-TurboContactRules.SLIDE_FRICTION * age)) / TurboContactRules.SLIDE_FRICTION;
    return { x: this.x - Math.sin(midway) * this.v * age + this.kx * slid, z: this.z - Math.cos(midway) * this.v * age + this.kz * slid, h: this.h + this.turning * age, v: this.v };
  }
}

class TurboRemoteCar {
  static readonly CATCH_UP_RATE = 5;
  static readonly MAX_DELAY_MS = 1500;
  static readonly LAG_EASE = 0.05;
  static readonly DELAY_RATE = 0.15;
  static readonly MAX_EXTRAPOLATE_SEC = 0.3;
  static readonly KEEP_MS = 2000;
  static readonly JUMP_M = 20;
  x = 0; y = 0; z = 0; h = 0; v = 0;
  ci = 0; prog = -1; fin = 0; seen = false;
  rkx = 0; rkz = 0;
  hitAt = 0; hitSentAt = 0; hitSeq = -1;
  steerVis = 0;
  readonly fall = new TurboLedgeFall();
  private rx = 0; private rz = 0; private rh = 0; private rv = 0; private rw = 0;
  private sentAt = 0; private steer = 0;
  private guess: TurboMotionGuess | null = null; private nextGuess: TurboMotionGuess | null = null;
  private ex = 0; private ez = 0; private eh = 0;
  private readonly snaps: TurboSnapshot[] = [];
  private lagHigh = 0; private playDelay = 0;

  constructor(readonly id: string, public car: Three<"Object3D">, private readonly roadNow: () => TurboRoad) {}

  get road(): TurboRoad { return this.roadNow(); }
  get progressNow(): number { return this.road.currentProgress(this.prog, this.ci); }
  get offRoad(): boolean { return !this.fall.active && this.road.isOff(this.ci, this.road.lateral(this.ci, this.x, this.z)); }

  receive(text: string, now: number, keepSnapshots: boolean): boolean {
    const a = String(text).split(",");
    if (a.length < TurboStateLine.FIELDS) return false;
    const sentAt = +a[7] || 0, previousHeading = this.rh, previousAt = this.sentAt;
    this.rx = +a[0]; this.rz = +a[1]; this.rh = +a[2]; this.rv = +a[3]; this.prog = +a[4]; this.fin = +a[5]; this.steer = +a[6];
    this.sentAt = sentAt; this.rkx = +a[8] || 0; this.rkz = +a[9] || 0;
    this.rw = this.seen && sentAt > previousAt && previousAt ? Math.max(-3, Math.min(3, TurboDriveRules.wrapAngle(this.rh - previousHeading) / ((sentAt - previousAt) / 1000))) : 0;
    this.nextGuess = new TurboMotionGuess(this.rx, this.rz, this.rh, this.rv, this.rkx, this.rkz, this.rw, sentAt || now);
    if (keepSnapshots && sentAt) this.pushSnapshot(sentAt, now);
    if (this.seen) return false;
    this.seen = true; this.v = this.rv; this.ex = this.ez = this.eh = 0; this.guess = null;
    this.jumpTo(this.rx, this.rz, this.rh);
    this.car.visible = true;
    return true;
  }

  update(dt: number, now: number, spectating: boolean): boolean {
    const ease = 1 - Math.exp(-10 * dt), jumped = spectating && this.snaps.length ? this.replay(dt, now) : this.predict(dt, now, ease);
    this.ci = this.road.nearest(this.x, this.z, this.ci);
    if (spectating) this.followLedge(this.x, this.z); else this.followLedge(this.rx, this.rz);
    if (!this.fall.active) ({ x: this.x, z: this.z } = this.road.keptInside(this.ci, this.x, this.z, this.h));
    this.fall.step(dt);
    this.y = this.road.heightAt(this.ci, this.road.along(this.ci, this.x, this.z)) - this.fall.drop;
    this.steerVis += (this.steer - this.steerVis) * ease;
    return jumped;
  }

  private jumpTo(x: number, z: number, h: number): void { this.x = x; this.z = z; this.h = h; this.ci = this.road.locate(x, z, this.prog); }

  private followLedge(x: number, z: number): void {
    if (!this.fall.active && !this.road.onLedge(this.ci)) return;
    const at = this.road.nearest(x, z, this.ci), past = this.road.isPastLedge(at, x, z);
    if (past && !this.fall.active) this.fall.begin(at, this.road.lateral(at, x, z)); else if (!past) this.fall.end();
  }

  private get backOnRoad(): boolean { return this.fall.active && !this.road.isPastLedge(this.road.nearest(this.rx, this.rz, this.ci), this.rx, this.rz); }

  private predict(dt: number, now: number, ease: number): boolean {
    const keep = Math.exp(-TurboRemoteCar.CATCH_UP_RATE * dt);
    this.ex *= keep; this.ez *= keep; this.eh *= keep;
    if (this.nextGuess) this.takeNextGuess(this.nextGuess, now);
    const target = this.guess!.poseAt(now), jumped = this.backOnRoad || Math.hypot(this.ex, this.ez) > TurboRemoteCar.JUMP_M;
    if (jumped) { this.ex = this.ez = this.eh = 0; this.jumpTo(target.x, target.z, target.h); }
    this.x = target.x + this.ex; this.z = target.z + this.ez; this.h = target.h + this.eh;
    this.v += (this.rv - this.v) * ease;
    return jumped;
  }

  private takeNextGuess(next: TurboMotionGuess, now: number): void {
    const after = next.poseAt(now);
    if (this.guess) {
      const before = this.guess.poseAt(now);
      this.ex += before.x - after.x; this.ez += before.z - after.z; this.eh = TurboDriveRules.wrapAngle(this.eh + before.h - after.h);
    } else { this.ex = this.x - after.x; this.ez = this.z - after.z; this.eh = TurboDriveRules.wrapAngle(this.h - after.h); }
    this.guess = next; this.nextGuess = null;
  }

  private replay(dt: number, now: number): boolean {
    const rate = TurboRemoteCar.DELAY_RATE * dt * 1000;
    this.playDelay += Math.max(-rate, Math.min(rate, this.wantedDelay() - this.playDelay));
    const pose = this.poseAt(now - this.playDelay), jumped = Math.hypot(pose.x - this.x, pose.z - this.z) > TurboRemoteCar.JUMP_M;
    if (jumped) this.jumpTo(pose.x, pose.z, pose.h);
    this.x = pose.x; this.z = pose.z; this.h = pose.h; this.v = pose.v;
    return jumped;
  }

  private pushSnapshot(sentAt: number, now: number): void {
    const snaps = this.snaps, last = snaps[snaps.length - 1];
    if (last && sentAt <= last.t) return;
    const lag = now - sentAt;
    this.lagHigh = snaps.length ? Math.max(lag, this.lagHigh + (lag - this.lagHigh) * TurboRemoteCar.LAG_EASE) : lag;
    if (!snaps.length) this.playDelay = this.wantedDelay();
    snaps.push({ t: sentAt, x: this.rx, z: this.rz, h: this.rh, v: this.rv, kx: this.rkx, kz: this.rkz, w: this.rw });
    while (snaps.length > 2 && snaps[1].t < sentAt - TurboRemoteCar.KEEP_MS) snaps.shift();
  }

  private wantedDelay(): number { return Math.max(TurboLapNetPace.minDelayMs(), Math.min(TurboRemoteCar.MAX_DELAY_MS, this.lagHigh + TurboLapNetPace.sendMs() + TurboLapNetPace.marginMs())); }

  private poseAt(playT: number): TurboPose {
    const snaps = this.snaps, last = snaps[snaps.length - 1];
    if (playT >= last.t || snaps.length < 2) {
      const age = Math.max(0, Math.min(TurboRemoteCar.MAX_EXTRAPOLATE_SEC, (playT - last.t) / 1000)), velocity = TurboRemoteCar.velocity(last);
      return { x: last.x + velocity[0] * age, z: last.z + velocity[1] * age, h: last.h + last.w * age, v: last.v };
    }
    if (playT <= snaps[0].t) return snaps[0];
    let i = snaps.length - 1;
    while (i > 1 && snaps[i - 1].t > playT) i--;
    return TurboRemoteCar.between(snaps[i - 1], snaps[i], playT);
  }

  private static velocity(s: TurboSnapshot): [number, number] { return [-Math.sin(s.h) * s.v + s.kx, -Math.cos(s.h) * s.v + s.kz]; }

  private static between(a: TurboSnapshot, b: TurboSnapshot, playT: number): TurboPose {
    const span = (b.t - a.t) / 1000, u = (playT - a.t) / (b.t - a.t), u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2, va = TurboRemoteCar.velocity(a), vb = TurboRemoteCar.velocity(b);
    return {
      x: h00 * a.x + h10 * span * va[0] + h01 * b.x + h11 * span * vb[0],
      z: h00 * a.z + h10 * span * va[1] + h01 * b.z + h11 * span * vb[1],
      h: a.h + TurboDriveRules.wrapAngle(b.h - a.h) * u, v: a.v + (b.v - a.v) * u
    };
  }
}

class TurboCarContact {
  constructor(private readonly notify: (id: string, nx: number, nz: number, impulse: number) => void) {}

  resolve(me: TurboDriver, rivals: TurboRemoteCar[]): void { rivals.forEach(rival => { if (rival.seen && !rival.fin && !rival.fall.active && Math.abs(me.y - rival.y) < TurboCourseLine.STACKED_M) this.touch(me, rival); }); }

  receive(me: TurboDriver, rival: TurboRemoteCar | undefined, notice: TurboHitNotice, now: number): void {
    const nowMs = performance.now();
    if (!rival || !rival.seen || now - notice.at > TurboContactRules.NOTICE_STALE_MS || rival.hitSeq === notice.seq) return;
    rival.hitSeq = notice.seq;
    if (nowMs - rival.hitAt < TurboContactRules.NOTICE_DEDUPE_MS) return;
    rival.hitAt = nowMs;
    me.bump(notice.nx, notice.nz, Math.min(notice.impulse, TurboContactRules.NOTICE_MAX_IMPULSE), (me.x + rival.x) / 2, (me.z + rival.z) / 2);
  }

  private touch(me: TurboDriver, rival: TurboRemoteCar): void {
    const hit = TurboCarContact.deepest(me, rival);
    if (!hit) return;
    me.x += hit.nx * hit.depth * TurboContactRules.PUSH; me.z += hit.nz * hit.depth * TurboContactRules.PUSH;
    const relative = (-Math.sin(me.h) * me.v + me.kx - -Math.sin(rival.h) * rival.v - rival.rkx) * hit.nx + (-Math.cos(me.h) * me.v + me.kz - -Math.cos(rival.h) * rival.v - rival.rkz) * hit.nz;
    if (relative >= 0) return;
    const impulse = -(1 + TurboContactRules.RESTITUTION) * relative / 2, nowMs = performance.now();
    me.bump(hit.nx, hit.nz, impulse, hit.x - hit.nx * TurboContactRules.RADIUS, hit.z - hit.nz * TurboContactRules.RADIUS);
    rival.hitAt = nowMs;
    if (impulse <= 0.4 || nowMs - rival.hitSentAt <= TurboContactRules.NOTICE_GAP_MS) return;
    rival.hitSentAt = nowMs;
    this.notify(rival.id, -hit.nx, -hit.nz, impulse);
  }

  private static circles(x: number, z: number, h: number): number[][] {
    const fx = -Math.sin(h), fz = -Math.cos(h), o = TurboContactRules.OFFSET;
    return [[x + fx * o, z + fz * o], [x - fx * o, z - fz * o]];
  }

  private static deepest(me: TurboPose, rival: TurboPose): { depth: number; nx: number; nz: number; x: number; z: number } | null {
    const reach = TurboContactRules.RADIUS * 2, theirs = TurboCarContact.circles(rival.x, rival.z, rival.h);
    let hit: { depth: number; nx: number; nz: number; x: number; z: number } | null = null;
    for (const a of TurboCarContact.circles(me.x, me.z, me.h)) for (const b of theirs) {
      const dx = a[0] - b[0], dz = a[1] - b[1], d = Math.hypot(dx, dz);
      if (d < reach && (!hit || reach - d > hit.depth)) hit = { depth: reach - d, nx: d > 1e-4 ? dx / d : 1, nz: d > 1e-4 ? dz / d : 0, x: a[0], z: a[1] };
    }
    return hit;
  }
}

class TurboBotGuide {
  static readonly GRIP = 0.86;
  static readonly CORNER_SPAN = 3;
  static readonly NEAR_M = 8;
  static readonly AHEAD_FROM_M = 16;
  static readonly AHEAD_TO_M = 55;
  static readonly SMOOTH_M = 12;
  static readonly USE = 0.9;
  static readonly EDGE_GAP = 1.6;
  readonly cornerSpeed: number[];
  readonly pace: number;
  private readonly lat: number[];

  constructor(private readonly road: TurboRoad) { this.pace = road.line.def.botPace || 1; this.cornerSpeed = this.buildCorners(); this.lat = this.buildLine(); }

  lineAt(i: number): number { return this.lat[this.road.line.wrap(i)] || 0; }

  latLimit(i: number): number { return Math.max(0, Math.min(this.road.line.width / 2, this.road.line.points[i].lim || Infinity) - TurboBotGuide.EDGE_GAP); }

  private buildCorners(): number[] {
    const span = TurboBotGuide.CORNER_SPAN, turnLoss = TurboDriveRules.STEER_RATE * (1 - TurboDriveRules.STEER_HIGH_SPEED) / TurboDriveRules.MAX_SPEED;
    return this.road.line.points.map((_, i) => {
      const a = this.road.point(i + span).t, b = this.road.point(i - span).t;
      const bend = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)) / (this.road.line.step * 2 * span);
      return TurboBotGuide.GRIP * this.pace * TurboDriveRules.STEER_RATE / (bend + turnLoss);
    });
  }

  private buildLine(): number[] {
    const steps = (metres: number) => Math.max(1, Math.round(metres / this.road.line.step));
    const bend = this.road.line.points.map((s, i) => { const a = this.road.point(i + 2).t, b = this.road.point(i - 2).t; return ((a.x - b.x) * s.n.x + (a.z - b.z) * s.n.z) / (4 * this.road.line.step); });
    const near = steps(TurboBotGuide.NEAR_M), from = steps(TurboBotGuide.AHEAD_FROM_M), to = steps(TurboBotGuide.AHEAD_TO_M), smooth = steps(TurboBotGuide.SMOOTH_M);
    const raw = bend.map((_, i) => 2 * this.average(bend, i, -near, near) - this.average(bend, i, from, to) - this.average(bend, i, -to, -from));
    const sorted = raw.map(Math.abs).sort((a, b) => a - b), peak = sorted[Math.floor(sorted.length * 0.9)] || 0;
    const shaped = raw.map(value => peak > 0 ? Math.max(-1, Math.min(1, value / (peak * 0.5))) : 0);
    return shaped.map((_, i) => this.average(shaped, i, -smooth, smooth) * this.latLimit(i) * TurboBotGuide.USE);
  }

  private average(values: number[], i: number, from: number, to: number): number {
    let sum = 0;
    for (let k = from; k <= to; k++) sum += values[this.road.line.wrap(i + k)];
    return sum / (to - from + 1);
  }
}

class TurboBotDriver extends TurboBooster {
  static readonly TOP_RATIO = 0.9;
  static readonly BRAKE = 24;
  static readonly LOOK_SAMPLES = 45;
  static readonly LEAD_EASE_M = 60;
  static readonly LEAD_EASE = 0.88;
  static readonly LANE_RATIO = 0.35;
  static readonly LAT_RATE = 6;
  static readonly LAT_PER_SPEED = 0.3;
  static readonly LANE_HOLD_M = 45;
  static readonly LINE_LEAD_SEC = 1.0;
  static readonly DODGE_AHEAD_M = 14;
  static readonly DODGE_GAP = 2.4;
  dist: number; lat: number; x = 0; z = 0; h = 0; ci: number; fin = 0; steer = 0;
  sentAt = 0; sentFin = -1;
  private readonly lane: number;
  private slideLat = 0;
  private readonly heardHits = new Map<string, number>();

  constructor(readonly id: string, private readonly road: TurboRoad, private readonly guide: TurboBotGuide, order: number) {
    super();
    const slot = road.line.gridSlot(order);
    this.dist = -slot.stepsBack; this.lat = slot.lat; this.lane = slot.lat * TurboBotDriver.LANE_RATIO; this.ci = road.line.start;
    this.settle();
    this.faceRoad();
  }

  get progress(): number {
    const line = this.road.line;
    return line.open ? this.dist / Math.max(1, line.finish - line.start) : (line.start - line.count + this.dist) / line.count;
  }

  takeOver(text: string | undefined, notBefore: number): void {
    const a = String(text || "").split(",");
    if (a.length < 12 || !(+a[7] >= notBefore)) return;
    this.v = +a[3] || 0; this.fin = +a[5] || 0; this.dist = +a[10] || 0; this.lat = +a[11] || 0;
    this.settle();
    this.h = +a[2] || 0;
    if (!this.h) this.faceRoad();
  }

  continueFrom(car: { x: number; z: number; h: number; v: number; ci: number }, progress: number): void {
    const line = this.road.line;
    this.dist = line.open ? progress * (line.finish - line.start) : progress * line.count - line.start + line.count;
    this.lat = this.road.lateral(car.ci, car.x, car.z); this.v = Math.max(0, car.v);
    this.settle();
    this.h = car.h;
  }

  step(dt: number, rivals: TurboRivalSighting[], raceMs: number): void {
    const go = raceMs >= 0, ahead = go && !this.fin ? TurboBotDriver.nextAhead(rivals) : null;
    this.stepBoost(ahead ? { behind: ahead.aheadM, side: Math.abs(ahead.lat - this.lat) } : TurboBooster.NO_RIVAL, Math.max(0, TurboBooster.START_LOCK_SEC - raceMs / 1000), dt);
    this.changeSpeed(go, go && !this.fin ? this.wantedSpeed(rivals) : 0, dt);
    this.changeLane(go, rivals, ahead, dt);
    this.advance(go, dt);
    if (go && !this.fin && this.progress >= this.road.raceLaps) this.fin = Math.max(1, Math.round(raceMs));
  }

  takeHit(notice: TurboHitNotice, now: number): void {
    if (this.fin || now - notice.at > TurboContactRules.NOTICE_STALE_MS || this.heardHits.get(notice.from) === notice.seq) return;
    this.heardHits.set(notice.from, notice.seq);
    const s = this.road.line.points[this.ci], push = Math.min(notice.impulse, TurboContactRules.NOTICE_MAX_IMPULSE) * TurboContactRules.IMPACT;
    this.v = Math.max(0, this.v + (notice.nx * s.t.x + notice.nz * s.t.z) * push);
    this.slideLat += (notice.nx * s.n.x + notice.nz * s.n.z) * push;
  }

  private static nextAhead(rivals: TurboRivalSighting[]): TurboRivalSighting | null {
    return rivals.filter(rival => !rival.fin && rival.aheadM > 0).sort((p, q) => p.aheadM - q.aheadM)[0] || null;
  }

  private wantedSpeed(rivals: TurboRivalSighting[]): number {
    const line = this.road.line, here = Math.floor(line.start + this.dist);
    let want = TurboDriveRules.MAX_SPEED * TurboBotDriver.TOP_RATIO * this.guide.pace + this.chase + this.boostCap;
    for (let j = 0; j <= TurboBotDriver.LOOK_SAMPLES; j++) {
      const corner = this.guide.cornerSpeed[line.open ? Math.min(line.count - 1, here + j) : line.wrap(here + j)];
      want = Math.min(want, Math.sqrt(corner * corner + 2 * TurboBotDriver.BRAKE * j * line.step));
    }
    return rivals.length && rivals.every(rival => -rival.aheadM > TurboBotDriver.LEAD_EASE_M) ? want * TurboBotDriver.LEAD_EASE : want;
  }

  private changeSpeed(go: boolean, want: number, dt: number): void {
    this.v += this.boostGain;
    if (!go) this.v = 0;
    else if (this.v < want) this.v = Math.min(want, this.v + TurboDriveRules.ACCEL * Math.max(0.15, 1 - (this.v / TurboDriveRules.MAX_SPEED) ** 2) * dt);
    else this.v = Math.max(want, this.v - (this.fin ? TurboDriveRules.BRAKE * 0.4 : TurboDriveRules.BRAKE) * dt);
  }

  private changeLane(go: boolean, rivals: TurboRivalSighting[], ahead: TurboRivalSighting | null, dt: number): void {
    const step = this.road.line.step, limit = this.guide.latLimit(this.ci), slack = TurboBotGuide.EDGE_GAP * 0.5;
    let target = this.dist * step < TurboBotDriver.LANE_HOLD_M ? this.lane : this.guide.lineAt(this.ci + Math.round(this.v * TurboBotDriver.LINE_LEAD_SEC / step));
    if (ahead && ahead.aheadM > TurboBotDriver.DODGE_AHEAD_M && ahead.aheadM <= TurboBooster.TAIL_M && !this.boostCool && !this.boostOn) target = ahead.lat;
    rivals.forEach(rival => {
      if (rival.aheadM > 0 && rival.aheadM < TurboBotDriver.DODGE_AHEAD_M && Math.abs(rival.lat - this.lat) < TurboBotDriver.DODGE_GAP) target = rival.lat + (this.lat >= rival.lat ? 1 : -1) * TurboBotDriver.DODGE_GAP * 1.3;
    });
    target = Math.max(-limit, Math.min(limit, target));
    const rate = go ? Math.min(TurboBotDriver.LAT_RATE, this.v * TurboBotDriver.LAT_PER_SPEED) : 0, move = Math.max(-rate * dt, Math.min(rate * dt, target - this.lat));
    this.lat = Math.max(-limit - slack, Math.min(limit + slack, this.lat + move + this.slideLat * dt));
    this.slideLat *= Math.exp(-TurboContactRules.SLIDE_FRICTION * dt);
  }

  private advance(go: boolean, dt: number): void {
    const line = this.road.line, px = this.x, pz = this.z, ph = this.h;
    this.dist = Math.min(line.open ? line.count - 1 - line.start : Infinity, this.dist + this.v * dt / line.step);
    this.settle();
    const dx = this.x - px, dz = this.z - pz;
    if (dx * dx + dz * dz > 1e-6) this.h = Math.atan2(-dx, -dz);
    else if (!go) this.faceRoad();
    const yawRate = dt > 0 ? TurboDriveRules.wrapAngle(this.h - ph) / dt : 0;
    this.steer += (Math.max(-1, Math.min(1, yawRate / TurboDriveRules.STEER_RATE)) * TurboDriveRules.WHEEL_STEER_MAX - this.steer) * Math.min(1, dt * TurboDriveRules.WHEEL_STEER_RATE);
  }

  private settle(): void {
    const line = this.road.line, at = line.start + this.dist, i = Math.floor(at), f = at - i, s = this.road.point(i), next = this.road.point(i + 1);
    const nx = s.n.x + (next.n.x - s.n.x) * f, nz = s.n.z + (next.n.z - s.n.z) * f;
    this.x = s.p.x + (next.p.x - s.p.x) * f + nx * this.lat; this.z = s.p.z + (next.p.z - s.p.z) * f + nz * this.lat;
    this.ci = line.wrap(i + (f > 0.5 ? 1 : 0));
  }

  private faceRoad(): void { const s = this.road.line.points[this.ci]; this.h = Math.atan2(-s.t.x, -s.t.z); }
}
