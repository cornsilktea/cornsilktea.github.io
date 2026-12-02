type FreezePhaseKind = "idle" | "safe" | "warning" | "look";
type FreezePose = "idle" | "run" | "hit" | "cheer" | "push" | "stagger";

class FreezeRules {
  static readonly TRACK_LENGTH = 72;
  static readonly FIELD_WIDTH = 16;
  static readonly WATCHER_Z = -(FreezeRules.TRACK_LENGTH + 5);
  static readonly BODY_RADIUS = 0.6;
  static readonly MIN_DIST = -2;
  static readonly MOVE_EPS = 0.05;
  static readonly START_SPOTS = 6;
  static readonly START_SPACING = 2.6;
  static readonly COVER_RATIO = 0.45;
  static readonly COVER_WEDGE_SCALE = 1.05;
  static readonly PUSH_RANGE = 1.4;
  static readonly PUSH_HALF_ANGLE = Math.PI / 4;
  static readonly PUSH_DISTANCE = 0.6;
  static readonly PUSH_MS = 150;
  static readonly PUSH_COOLDOWN_MS = 1200;
  static readonly PUSH_MAX_AGE_MS = 1500;
  static readonly PUSH_REACH_SLACK = 1;
  static readonly PUSH_ANIM_MS = 450;
  static readonly PUSH_LOCK_MS = 500;
  static readonly RUN_SPEED = 2.9;
  static readonly ACCEL_S = 0.12;
  static readonly GAME_MS = 60000;
  static readonly END_GRACE_MS = 1200;
  static readonly ALL_FINISHED_DELAY_MS = 1500;
  static readonly SAFE_MIN_MS = 2000;
  static readonly SAFE_MAX_MS = 4500;
  static readonly WARNING_MS = 300;
  static readonly LOOK_MIN_MS = 1200;
  static readonly LOOK_MAX_MS = 2500;
  static readonly GRACE_MS = 250;
  static readonly PULL_MS = 500;
  static readonly RESUME_MS = 800;
  static readonly CYCLE_LEAD_MS = 600;
  static readonly TREND_LIMIT = 0.6;
  static readonly TAIL_FACTORS: readonly number[] = [0.45, 1, 1, 2.2];
  static readonly CHEER_TEXT = "무궁화꽃이 피었습니다";
  static readonly NET_MS = 143;
  static readonly OBSERVE_SMOOTHING = 14;
  static readonly OBSERVE_EXTRAPOLATE_S = 0.3;
  static readonly OBSERVE_SNAP_DISTANCE = 8;
  static readonly COMPARE_STEP = 0.1;
}

interface FreezeCycleRecord {
  readonly n: number;
  readonly at: number;
  readonly safe: number;
  readonly look: number;
  readonly trend: number;
  readonly tail: number;
}

interface FreezeHitRecord {
  readonly id: string;
  readonly n: number;
  readonly t: number;
  readonly d: number;
}

interface FreezeFinishRecord {
  readonly t: number;
}

interface FreezePushRecord {
  readonly by: string;
  readonly to: string;
  readonly n: number;
  readonly at: number;
  readonly dx: number;
  readonly dd: number;
}

interface FreezePositionSnapshot {
  readonly x: number;
  readonly d: number;
  readonly vx: number;
  readonly vd: number;
  readonly hits: number;
  readonly fin: number;
  readonly sentAt: number;
}

class FreezeRecords {
  static cycle(value: unknown): FreezeCycleRecord | null {
    const raw = value as Partial<Record<keyof FreezeCycleRecord, unknown>> | null;
    if (!raw || typeof raw !== "object") return null;
    const numbers = [raw.n, raw.at, raw.safe, raw.look, raw.trend, raw.tail];
    if (numbers.some((entry) => typeof entry !== "number" || !isFinite(entry))) return null;
    return { n: raw.n as number, at: raw.at as number, safe: raw.safe as number, look: raw.look as number, trend: raw.trend as number, tail: raw.tail as number };
  }

  static hit(value: unknown): FreezeHitRecord | null {
    const raw = value as Partial<Record<keyof FreezeHitRecord, unknown>> | null;
    if (!raw || typeof raw !== "object" || typeof raw.id !== "string") return null;
    const numbers = [raw.n, raw.t, raw.d];
    if (numbers.some((entry) => typeof entry !== "number" || !isFinite(entry))) return null;
    return { id: raw.id, n: raw.n as number, t: raw.t as number, d: raw.d as number };
  }

  static push(value: unknown): FreezePushRecord | null {
    const raw = value as Partial<Record<keyof FreezePushRecord, unknown>> | null;
    if (!raw || typeof raw !== "object" || typeof raw.by !== "string" || typeof raw.to !== "string") return null;
    const numbers = [raw.n, raw.at, raw.dx, raw.dd];
    if (numbers.some((entry) => typeof entry !== "number" || !isFinite(entry))) return null;
    return { by: raw.by, to: raw.to, n: raw.n as number, at: raw.at as number, dx: raw.dx as number, dd: raw.dd as number };
  }

  static finish(value: unknown): FreezeFinishRecord | null {
    const raw = value as Partial<FreezeFinishRecord> | null;
    if (!raw || typeof raw !== "object" || typeof raw.t !== "number" || !isFinite(raw.t)) return null;
    return { t: raw.t };
  }
}

class FreezePositionCodec {
  private static readonly FIELD_COUNT = 7;

  static encode(runner: FreezeRunnerState, sentAt: number): string {
    return [MathUtil.round2(runner.x), MathUtil.round2(runner.dist), MathUtil.round2(runner.vx), MathUtil.round2(runner.vd), runner.hits, Math.round(Math.max(runner.finishedAt, runner.reportedFinishAt)), Math.round(sentAt)].join(",");
  }

  static decode(raw: unknown): FreezePositionSnapshot | null {
    const parts = String(raw).split(",").map((part) => +part);
    if (parts.length < FreezePositionCodec.FIELD_COUNT || parts.some((part) => !isFinite(part))) return null;
    return { x: parts[0], d: parts[1], vx: parts[2], vd: parts[3], hits: parts[4], fin: parts[5], sentAt: parts[6] };
  }
}

interface FreezePhase {
  readonly kind: FreezePhaseKind;
  readonly sinceMs: number;
  readonly leftMs: number;
  readonly cycle: FreezeCycle | null;
}

class FreezeCheer {
  private static readonly SYLLABLES = FreezeRules.CHEER_TEXT.replace(/ /g, "").length;
  private static readonly MIN_WEIGHT = 0.15;

  static starts(safeMs: number, trend: number, tail: number): number[] {
    const count = FreezeCheer.SYLLABLES;
    const weights: number[] = [];
    for (let index = 0; index < count; index++) {
      const slope = 1 + trend * (2 * index / (count - 1) - 1);
      weights.push(Math.max(FreezeCheer.MIN_WEIGHT, index >= count - 2 ? slope * tail : slope));
    }
    const unit = safeMs / weights.reduce((sum, weight) => sum + weight, 0);
    const starts: number[] = [];
    let at = 0;
    weights.forEach((weight) => {
      starts.push(at);
      at += weight * unit;
    });
    return starts;
  }

  static text(starts: readonly number[], elapsedMs: number): string {
    const shown = starts.filter((start) => start <= elapsedMs).length;
    let seen = 0;
    let out = "";
    let pendingSpace = false;
    for (const letter of FreezeRules.CHEER_TEXT) {
      if (letter === " ") {
        pendingSpace = true;
        continue;
      }
      if (seen >= shown) break;
      if (pendingSpace) out += " ";
      pendingSpace = false;
      out += letter;
      seen++;
    }
    return out;
  }
}

class FreezeCycle {
  private readonly starts: readonly number[];

  constructor(readonly record: FreezeCycleRecord) {
    this.starts = FreezeCheer.starts(record.safe, record.trend, record.tail);
  }

  get n(): number { return this.record.n; }
  get at(): number { return this.record.at; }
  safeEnd(): number { return this.record.at + this.record.safe; }
  warningEnd(): number { return this.safeEnd() + FreezeRules.WARNING_MS; }
  end(): number { return this.warningEnd() + this.record.look; }

  phaseAt(now: number): FreezePhase {
    if (now < this.safeEnd()) return { kind: "safe", sinceMs: now - this.record.at, leftMs: this.safeEnd() - now, cycle: this };
    if (now < this.warningEnd()) return { kind: "warning", sinceMs: now - this.safeEnd(), leftMs: this.warningEnd() - now, cycle: this };
    if (now < this.end()) return { kind: "look", sinceMs: now - this.warningEnd(), leftMs: this.end() - now, cycle: this };
    return { kind: "idle", sinceMs: now - this.end(), leftMs: 0, cycle: this };
  }

  cheerAt(now: number): string {
    return FreezeCheer.text(this.starts, now - this.record.at);
  }
}

class FreezeCycleLog {
  private readonly ordered: FreezeCycle[] = [];
  private readonly numbers = new Set<number>();

  accept(value: unknown): boolean {
    const record = FreezeRecords.cycle(value);
    return record !== null && this.add(record);
  }

  add(record: FreezeCycleRecord): boolean {
    if (this.numbers.has(record.n)) return false;
    this.numbers.add(record.n);
    this.ordered.push(new FreezeCycle(record));
    this.ordered.sort((a, b) => a.n - b.n);
    return true;
  }

  latest(): FreezeCycle | null {
    return this.ordered.length ? this.ordered[this.ordered.length - 1] : null;
  }

  has(n: number): boolean {
    return this.numbers.has(n);
  }

  cycleAt(now: number): FreezeCycle | null {
    let found: FreezeCycle | null = null;
    this.ordered.forEach((cycle) => {
      if (cycle.at <= now) found = cycle;
    });
    return found;
  }

  phaseAt(now: number): FreezePhase {
    const cycle = this.cycleAt(now);
    return cycle ? cycle.phaseAt(now) : { kind: "idle", sinceMs: 0, leftMs: 0, cycle: null };
  }

  isDangerous(now: number): boolean {
    const phase = this.phaseAt(now);
    return phase.kind === "look" && phase.sinceMs >= FreezeRules.GRACE_MS;
  }
}

class FreezeCycleDraft {
  static draw(n: number, at: number, random: RandomRange): FreezeCycleRecord {
    return {
      n,
      at,
      safe: FreezeCycleDraft.tenMs(random.between(FreezeRules.SAFE_MIN_MS, FreezeRules.SAFE_MAX_MS)),
      look: FreezeCycleDraft.tenMs(random.between(FreezeRules.LOOK_MIN_MS, FreezeRules.LOOK_MAX_MS)),
      trend: MathUtil.round2(random.between(-FreezeRules.TREND_LIMIT, FreezeRules.TREND_LIMIT)),
      tail: FreezeRules.TAIL_FACTORS[random.index(FreezeRules.TAIL_FACTORS.length)]
    };
  }

  private static tenMs(value: number): number {
    return Math.round(value / 10) * 10;
  }
}

class FreezeStartSpots {
  static assign(ids: readonly string[], seed: number): Map<string, number> {
    const spots: number[] = [];
    for (let spot = 0; spot < FreezeRules.START_SPOTS; spot++) spots.push((spot - (FreezeRules.START_SPOTS - 1) / 2) * FreezeRules.START_SPACING);
    const random = new SeededRandom(seed ^ 0x2f6b9c15);
    for (let index = spots.length - 1; index > 0; index--) {
      const swap = Math.floor(random.next() * (index + 1));
      const keep = spots[index];
      spots[index] = spots[swap];
      spots[swap] = keep;
    }
    const assigned = new Map<string, number>();
    ids.forEach((id, index) => assigned.set(id, spots[index % spots.length]));
    return assigned;
  }
}

interface FreezeSteer {
  readonly x: number;
  readonly d: number;
}

class FreezeStepResult {
  static readonly NONE = new FreezeStepResult(false, false);
  static readonly CAUGHT = new FreezeStepResult(true, false);
  static readonly FINISHED = new FreezeStepResult(false, true);

  private constructor(readonly caught: boolean, readonly finished: boolean) {}
}

interface FreezeShove {
  readonly dx: number;
  readonly dd: number;
  readonly startAt: number;
  done: number;
}

class FreezeRunnerState {
  x: number;
  dist = 0;
  vx = 0;
  vd = 0;
  facingX = 0;
  facingD = 1;
  hits = 0;
  caughtAt = 0;
  finishedAt = 0;
  reportedFinishAt = 0;
  finishConfirmed = false;
  moving = false;
  covered = false;
  pushCount = 0;
  lastPushAt = 0;
  pushAnimAt = 0;
  staggerAt = 0;
  pushLockUntil = 0;
  private static readonly NO_STEER: FreezeSteer = { x: 0, d: 0 };
  private pullFrom = 0;
  private shove: FreezeShove | null = null;
  private goal: FreezePositionSnapshot = { x: 0, d: 0, vx: 0, vd: 0, hits: 0, fin: 0, sentAt: 0 };

  constructor(readonly participant: MatchParticipant, readonly startX: number) {
    this.x = startX;
    this.goal = { x: startX, d: 0, vx: 0, vd: 0, hits: 0, fin: 0, sentAt: 0 };
  }

  get id(): string { return this.participant.id; }
  get speed(): number { return Math.hypot(this.vx, this.vd); }

  isFinished(): boolean { return this.finishedAt > 0; }
  isPulling(now: number): boolean { return this.caughtAt > 0 && now < this.caughtAt + FreezeRules.PULL_MS; }
  isLocked(now: number): boolean { return this.caughtAt > 0 && now < this.caughtAt + FreezeRules.PULL_MS + FreezeRules.RESUME_MS; }
  progress(): number { return MathUtil.clamp(this.dist / FreezeRules.TRACK_LENGTH, 0, 1); }
  canPush(now: number): boolean { return !this.isFinished() && !this.isLocked(now) && now - this.lastPushAt >= FreezeRules.PUSH_COOLDOWN_MS; }

  pose(now: number): FreezePose {
    if (this.isFinished()) return "cheer";
    if (this.caughtAt > 0 && now < this.caughtAt + FreezeRules.PULL_MS) return "hit";
    if (now - this.staggerAt < FreezeRules.PUSH_ANIM_MS) return "stagger";
    if (now - this.pushAnimAt < FreezeRules.PUSH_ANIM_MS) return "push";
    return this.moving ? "run" : "idle";
  }

  applyCatch(n: number, at: number, from: number): boolean {
    if (n <= this.hits) return false;
    this.hits = n;
    this.caughtAt = at;
    this.pullFrom = from;
    this.vx = 0;
    this.vd = 0;
    this.moving = false;
    this.shove = null;
    return true;
  }

  applyPush(dx: number, dd: number, now: number): void {
    this.shove = { dx, dd, startAt: now, done: 0 };
    this.vx = 0;
    this.vd = 0;
  }

  markPushed(at: number): void {
    this.lastPushAt = Math.max(this.lastPushAt, at);
    this.pushAnimAt = at;
    this.pushLockUntil = Math.max(this.pushLockUntil, at + FreezeRules.PUSH_LOCK_MS);
  }

  markStagger(at: number): void {
    this.staggerAt = at;
  }

  reset(): void {
    this.x = this.startX;
    this.dist = 0;
    this.vx = 0;
    this.vd = 0;
    this.facingX = 0;
    this.facingD = 1;
    this.hits = 0;
    this.caughtAt = 0;
    this.finishedAt = 0;
    this.reportedFinishAt = 0;
    this.finishConfirmed = false;
    this.moving = false;
    this.covered = false;
    this.pushCount = 0;
    this.lastPushAt = 0;
    this.pushAnimAt = 0;
    this.staggerAt = 0;
    this.pushLockUntil = 0;
    this.pullFrom = 0;
    this.shove = null;
  }

  nextHitNumber(): number {
    return this.hits + 1;
  }

  confirmFinish(t: number): void {
    this.finishConfirmed = true;
    this.finishedAt = t;
    this.reportedFinishAt = t;
    this.dist = FreezeRules.TRACK_LENGTH;
    this.vx = 0;
    this.vd = 0;
    this.moving = false;
    this.shove = null;
  }

  advance(dt: number, now: number, wanted: FreezeSteer, covered: boolean, dangerous: boolean, endAt: number): FreezeStepResult {
    if (this.isFinished() || now >= endAt) {
      this.stop();
      return FreezeStepResult.NONE;
    }
    if (this.isLocked(now)) {
      this.followPull(now);
      return FreezeStepResult.NONE;
    }
    const steer = now < this.pushLockUntil ? FreezeRunnerState.NO_STEER : wanted;
    const wants = steer.x !== 0 || steer.d !== 0;
    const shoved = this.stepShove(now);
    if (dangerous && (shoved || (wants && !covered))) {
      this.applyCatch(this.nextHitNumber(), now, this.dist);
      return FreezeStepResult.CAUGHT;
    }
    this.steerBody(dt, steer, wants);
    this.keepInsideField();
    if (this.dist < FreezeRules.TRACK_LENGTH) return FreezeStepResult.NONE;
    const overshootMs = this.vd > 0 ? (this.dist - FreezeRules.TRACK_LENGTH) / this.vd * 1000 : 0;
    this.reportedFinishAt = Math.max(1, Math.round(now - overshootMs));
    this.finishedAt = this.reportedFinishAt;
    this.dist = FreezeRules.TRACK_LENGTH;
    this.stop();
    return FreezeStepResult.FINISHED;
  }

  keepInsideField(): void {
    const limit = FreezeRules.FIELD_WIDTH / 2 - FreezeRules.BODY_RADIUS;
    if (this.x < -limit || this.x > limit) {
      this.x = MathUtil.clamp(this.x, -limit, limit);
      this.vx = 0;
    }
    if (this.dist < FreezeRules.MIN_DIST) {
      this.dist = FreezeRules.MIN_DIST;
      this.vd = 0;
    }
  }

  observe(snapshot: FreezePositionSnapshot): void {
    if (snapshot.sentAt < this.goal.sentAt) return;
    this.goal = snapshot;
    if (snapshot.fin > 0 && this.reportedFinishAt === 0) this.reportedFinishAt = snapshot.fin;
  }

  stepObserved(dt: number, now: number): void {
    if (this.isFinished()) return;
    if (this.isLocked(now)) {
      this.followPull(now);
      return;
    }
    const goal = this.goal;
    this.vx = goal.vx;
    this.vd = goal.vd;
    this.moving = Math.hypot(goal.vx, goal.vd) > FreezeRules.MOVE_EPS;
    if (this.moving) this.faceToward(goal.vx, goal.vd);
    const age = MathUtil.clamp((now - goal.sentAt) / 1000, 0, FreezeRules.OBSERVE_EXTRAPOLATE_S);
    const targetX = goal.x + goal.vx * age;
    const targetD = Math.min(FreezeRules.TRACK_LENGTH, goal.d + goal.vd * age);
    if (Math.hypot(targetX - this.x, targetD - this.dist) > FreezeRules.OBSERVE_SNAP_DISTANCE) {
      this.x = targetX;
      this.dist = targetD;
      return;
    }
    const blend = Math.min(1, dt * FreezeRules.OBSERVE_SMOOTHING);
    this.x += (targetX - this.x) * blend;
    this.dist += (targetD - this.dist) * blend;
  }

  private stop(): void {
    this.vx = 0;
    this.vd = 0;
    this.moving = false;
  }

  private faceToward(x: number, d: number): void {
    const length = Math.hypot(x, d);
    if (length < FreezeRules.MOVE_EPS) return;
    this.facingX = x / length;
    this.facingD = d / length;
  }

  private steerBody(dt: number, steer: FreezeSteer, wants: boolean): void {
    this.moving = wants;
    if (!wants) {
      this.vx = 0;
      this.vd = 0;
      return;
    }
    this.faceToward(steer.x, steer.d);
    const length = Math.hypot(steer.x, steer.d) || 1;
    const goalX = steer.x / length * FreezeRules.RUN_SPEED, goalD = steer.d / length * FreezeRules.RUN_SPEED;
    const gapX = goalX - this.vx, gapD = goalD - this.vd;
    const gap = Math.hypot(gapX, gapD);
    const step = FreezeRules.RUN_SPEED / FreezeRules.ACCEL_S * dt;
    if (gap <= step) {
      this.vx = goalX;
      this.vd = goalD;
    } else {
      this.vx += gapX / gap * step;
      this.vd += gapD / gap * step;
    }
    this.x += this.vx * dt;
    this.dist += this.vd * dt;
  }

  private stepShove(now: number): boolean {
    const shove = this.shove;
    if (!shove) return false;
    const progress = MathUtil.clamp((now - shove.startAt) / FreezeRules.PUSH_MS, 0, 1);
    const part = progress - shove.done;
    shove.done = progress;
    this.x += shove.dx * part;
    this.dist += shove.dd * part;
    this.keepInsideField();
    if (progress >= 1) this.shove = null;
    return true;
  }

  private followPull(now: number): void {
    this.stop();
    const progress = MathUtil.clamp((now - this.caughtAt) / FreezeRules.PULL_MS, 0, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    this.dist = this.pullFrom * (1 - eased);
  }
}

interface FreezeShadow {
  readonly theta: number;
  readonly alpha: number;
  readonly distance: number;
}

class FreezeCover {
  static shadowOf(runner: FreezeRunnerState): FreezeShadow {
    const forward = FreezeRules.TRACK_LENGTH + 5 - runner.dist;
    const distance = Math.max(0.5, Math.hypot(runner.x, forward));
    return { theta: Math.atan2(runner.x, forward), alpha: Math.asin(Math.min(0.99, FreezeRules.BODY_RADIUS / distance)), distance };
  }

  static shadows(runners: readonly FreezeRunnerState[]): FreezeShadow[] {
    return runners.map((runner) => FreezeCover.shadowOf(runner));
  }

  static coveredShare(target: FreezeRunnerState, others: readonly FreezeRunnerState[]): number {
    const mine = FreezeCover.shadowOf(target);
    const low = mine.theta - mine.alpha, high = mine.theta + mine.alpha;
    const blockers = others.filter((other) => other !== target).map((other) => FreezeCover.shadowOf(other)).filter((shadow) => shadow.distance < mine.distance - 0.01)
      .map((shadow) => [shadow.theta - shadow.alpha, shadow.theta + shadow.alpha]).sort((a, b) => a[0] - b[0]);
    let covered = 0;
    let reached = low;
    blockers.forEach((range) => {
      const from = Math.max(range[0], reached), to = Math.min(range[1], high);
      if (to <= from) return;
      covered += to - from;
      reached = to;
    });
    return covered / (high - low);
  }

  static isCovered(target: FreezeRunnerState, others: readonly FreezeRunnerState[]): boolean {
    return FreezeCover.coveredShare(target, others) >= FreezeRules.COVER_RATIO;
  }
}

class FreezePushRules {
  static find(pusher: FreezeRunnerState, runners: readonly FreezeRunnerState[], now: number, reach: number = FreezeRules.PUSH_RANGE): FreezeRunnerState | null {
    let best: FreezeRunnerState | null = null;
    let bestDistance = Infinity;
    runners.forEach((other) => {
      if (other === pusher || other.isFinished() || other.isLocked(now)) return;
      const dx = other.x - pusher.x, dd = other.dist - pusher.dist;
      const distance = Math.hypot(dx, dd);
      if (distance > reach || distance >= bestDistance) return;
      if (distance > 0.01) {
        const across = (dx * pusher.facingX + dd * pusher.facingD) / distance;
        if (Math.acos(MathUtil.clamp(across, -1, 1)) > FreezeRules.PUSH_HALF_ANGLE) return;
      }
      best = other;
      bestDistance = distance;
    });
    return best;
  }

  static shove(dx: number, dd: number): { dx: number; dd: number } {
    const length = Math.hypot(dx, dd);
    if (length < 0.0001) return { dx: 0, dd: FreezeRules.PUSH_DISTANCE };
    return { dx: dx / length * FreezeRules.PUSH_DISTANCE, dd: dd / length * FreezeRules.PUSH_DISTANCE };
  }
}

class FreezeSeparation {
  static resolve(runner: FreezeRunnerState, others: readonly FreezeRunnerState[], now: number): void {
    const minimum = FreezeRules.BODY_RADIUS * 2;
    others.forEach((other) => {
      if (other === runner || other.isFinished() || other.isLocked(now)) return;
      let dx = runner.x - other.x, dd = runner.dist - other.dist;
      let distance = Math.hypot(dx, dd);
      if (distance >= minimum) return;
      if (distance < 0.0001) {
        dx = runner.startX >= other.startX ? 1 : -1;
        dd = 0;
        distance = 1;
      }
      const move = (minimum - Math.hypot(runner.x - other.x, runner.dist - other.dist)) * 0.5;
      runner.x += dx / distance * move;
      runner.dist += dd / distance * move;
    });
    runner.keepInsideField();
  }
}

class FreezeStandings {
  constructor(private readonly runners: readonly FreezeRunnerState[]) {}

  order(): FreezeRunnerState[] {
    return this.runners.slice().sort((a, b) => this.groupOf(a) - this.groupOf(b) || this.valueOf(a) - this.valueOf(b) || (a.id < b.id ? -1 : 1));
  }

  rankOf(id: string): number {
    const ranks = this.rankMap();
    return ranks.get(id) || this.runners.length;
  }

  allFinished(): boolean {
    return this.runners.length > 0 && this.runners.every((runner) => runner.isFinished());
  }

  lastFinishAt(): number {
    return this.runners.reduce((latest, runner) => Math.max(latest, runner.finishedAt), 0);
  }

  ranking(): RankEntry[] {
    const ranks = this.rankMap();
    return this.runners.map((runner) => ({ id: runner.id, rank: ranks.get(runner.id) as number }));
  }

  private rankMap(): Map<string, number> {
    const ranks = new Map<string, number>();
    const ordered = this.order();
    ordered.forEach((runner, index) => {
      const previous = index > 0 ? ordered[index - 1] : null;
      const tied = previous !== null && this.groupOf(previous) === this.groupOf(runner) && this.valueOf(previous) === this.valueOf(runner);
      ranks.set(runner.id, tied && previous ? ranks.get(previous.id) as number : index + 1);
    });
    return ranks;
  }

  private groupOf(runner: FreezeRunnerState): number {
    return runner.isFinished() ? 0 : 1;
  }

  private valueOf(runner: FreezeRunnerState): number {
    return runner.isFinished() ? runner.finishedAt : -Math.round(runner.dist / FreezeRules.COMPARE_STEP);
  }
}
