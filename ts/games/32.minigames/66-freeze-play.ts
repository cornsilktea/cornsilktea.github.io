class FreezePushButton {
  static readonly ACTION = "push";
}

class FreezePushInput {
  private pending = false;

  handle(action: string): void {
    if (action === FreezePushButton.ACTION) this.pending = true;
  }

  consume(): boolean {
    const asked = this.pending;
    this.pending = false;
    return asked;
  }
}

class FreezeAiTuning {
  static readonly GO_DELAY_MIN_MS = 80;
  static readonly GO_DELAY_MAX_MS = 350;
  static readonly LATE_MIN_MS = 500;
  static readonly LATE_MAX_MS = 900;
  static readonly WANDER = 2.5;
  static readonly STEER_GAIN = 1.5;
  static readonly PUSH_EDGE_MS = 150;
}

abstract class FreezeAiTemperament {
  abstract marginMs(): number;
  abstract jitterMs(): number;
  abstract lateChance(): number;
  abstract pushChance(): number;
}

class FreezeCautiousTemperament extends FreezeAiTemperament {
  marginMs(): number { return 650; }
  jitterMs(): number { return 220; }
  lateChance(): number { return 0.03; }
  pushChance(): number { return 0.1; }
}

class FreezeSteadyTemperament extends FreezeAiTemperament {
  marginMs(): number { return 350; }
  jitterMs(): number { return 280; }
  lateChance(): number { return 0.07; }
  pushChance(): number { return 0.3; }
}

class FreezeBoldTemperament extends FreezeAiTemperament {
  marginMs(): number { return 40; }
  jitterMs(): number { return 420; }
  lateChance(): number { return 0.14; }
  pushChance(): number { return 0.7; }
}

class FreezeTemperaments {
  private static readonly ALL: readonly FreezeAiTemperament[] = [new FreezeSteadyTemperament(), new FreezeBoldTemperament(), new FreezeCautiousTemperament()];

  static forSlot(slot: number): FreezeAiTemperament {
    return FreezeTemperaments.ALL[Math.abs(slot) % FreezeTemperaments.ALL.length];
  }
}

interface FreezeSituation {
  readonly now: number;
  readonly log: FreezeCycleLog;
}

abstract class FreezeDriver {
  abstract simulatesHere(): boolean;

  protected abstract steer(runner: FreezeRunnerState, situation: FreezeSituation): FreezeSteer;

  pushRequested(runner: FreezeRunnerState, situation: FreezeSituation): boolean {
    return false;
  }

  advance(runner: FreezeRunnerState, dt: number, situation: FreezeSituation, endAt: number, covered: boolean): FreezeStepResult {
    if (!this.simulatesHere()) {
      runner.stepObserved(dt, situation.now);
      return FreezeStepResult.NONE;
    }
    runner.covered = covered;
    return runner.advance(dt, situation.now, this.steer(runner, situation), covered, situation.log.isDangerous(situation.now), endAt);
  }
}

class FreezeStillSteer {
  static readonly NONE: FreezeSteer = { x: 0, d: 0 };
}

class FreezeLocalDriver extends FreezeDriver {
  constructor(private readonly movement: MovementSource, private readonly pushInput: FreezePushInput) {
    super();
  }

  simulatesHere(): boolean {
    return true;
  }

  pushRequested(runner: FreezeRunnerState, situation: FreezeSituation): boolean {
    return this.pushInput.consume();
  }

  protected steer(runner: FreezeRunnerState, situation: FreezeSituation): FreezeSteer {
    const stick = this.movement.axis();
    return stick.x || stick.z ? { x: stick.x, d: -stick.z } : FreezeStillSteer.NONE;
  }
}

class FreezeRemoteDriver extends FreezeDriver {
  simulatesHere(): boolean {
    return false;
  }

  protected steer(runner: FreezeRunnerState, situation: FreezeSituation): FreezeSteer {
    return FreezeStillSteer.NONE;
  }
}

class FreezeAiDriver extends FreezeDriver {
  private plannedCycle = -1;
  private goAt = 0;
  private stopAt = 0;
  private targetX = 0;
  private pushAt = Infinity;

  constructor(private readonly temperament: FreezeAiTemperament, private readonly host: HostGate, private readonly random: RandomRange) {
    super();
  }

  simulatesHere(): boolean {
    return this.host.isHost();
  }

  pushRequested(runner: FreezeRunnerState, situation: FreezeSituation): boolean {
    const cycle = situation.log.cycleAt(situation.now);
    if (!cycle) return false;
    if (cycle.n !== this.plannedCycle) this.plan(cycle, runner);
    if (situation.now < this.pushAt) return false;
    this.pushAt = Infinity;
    return true;
  }

  protected steer(runner: FreezeRunnerState, situation: FreezeSituation): FreezeSteer {
    const cycle = situation.log.cycleAt(situation.now);
    if (!cycle) return FreezeStillSteer.NONE;
    if (cycle.n !== this.plannedCycle) this.plan(cycle, runner);
    if (situation.now < this.goAt || situation.now >= this.stopAt) return FreezeStillSteer.NONE;
    const sideways = MathUtil.clamp((this.targetX - runner.x) * FreezeAiTuning.STEER_GAIN, -1, 1);
    return { x: sideways, d: 1 };
  }

  private plan(cycle: FreezeCycle, runner: FreezeRunnerState): void {
    this.plannedCycle = cycle.n;
    this.goAt = cycle.at + this.random.between(FreezeAiTuning.GO_DELAY_MIN_MS, FreezeAiTuning.GO_DELAY_MAX_MS);
    const jitter = this.temperament.jitterMs();
    let stopAt = cycle.safeEnd() - this.temperament.marginMs() + this.random.between(-jitter, jitter);
    if (this.random.chance(this.temperament.lateChance())) stopAt += this.random.between(FreezeAiTuning.LATE_MIN_MS, FreezeAiTuning.LATE_MAX_MS);
    this.stopAt = Math.max(this.goAt, stopAt);
    const limit = FreezeRules.FIELD_WIDTH / 2 - FreezeRules.BODY_RADIUS;
    this.targetX = MathUtil.clamp(runner.x + this.random.between(-FreezeAiTuning.WANDER, FreezeAiTuning.WANDER), -limit, limit);
    const lookStart = cycle.warningEnd() + FreezeRules.GRACE_MS + FreezeAiTuning.PUSH_EDGE_MS;
    this.pushAt = this.random.chance(this.temperament.pushChance()) ? lookStart + this.random.between(0, Math.max(0, cycle.record.look - FreezeRules.GRACE_MS - 2 * FreezeAiTuning.PUSH_EDGE_MS)) : Infinity;
  }
}

class FreezeDriverFactory {
  constructor(
    private readonly localId: string,
    private readonly movement: MovementSource,
    private readonly pushInput: FreezePushInput,
    private readonly host: HostGate,
    private readonly random: RandomSource
  ) {}

  create(participant: MatchParticipant): FreezeDriver {
    if (participant.id === this.localId) return new FreezeLocalDriver(this.movement, this.pushInput);
    if (participant.ai) return this.createAi(participant);
    return new FreezeRemoteDriver();
  }

  createAi(participant: MatchParticipant): FreezeDriver {
    return new FreezeAiDriver(FreezeTemperaments.forSlot(participant.slot), this.host, new RandomRange(this.random));
  }
}

class FreezeContestant {
  constructor(readonly runner: FreezeRunnerState, public driver: FreezeDriver) {}
}

class FreezeArena {
  private readonly contestants: FreezeContestant[];
  private readonly byId = new Map<string, FreezeContestant>();

  constructor(participants: readonly MatchParticipant[], seed: number, private readonly drivers: FreezeDriverFactory) {
    const spots = FreezeStartSpots.assign(participants.map((participant) => participant.id), seed);
    this.contestants = participants.map((participant) => new FreezeContestant(new FreezeRunnerState(participant, spots.get(participant.id) as number), drivers.create(participant)));
    this.contestants.forEach((contestant) => this.byId.set(contestant.runner.id, contestant));
  }

  all(): readonly FreezeContestant[] {
    return this.contestants;
  }

  runners(): FreezeRunnerState[] {
    return this.contestants.map((contestant) => contestant.runner);
  }

  onField(): FreezeRunnerState[] {
    return this.runners().filter((runner) => !runner.isFinished());
  }

  get(id: string): FreezeContestant | null {
    return this.byId.get(id) || null;
  }

  isCovered(runner: FreezeRunnerState): boolean {
    return FreezeCover.isCovered(runner, this.onField());
  }

  shadows(): FreezeShadow[] {
    return FreezeCover.shadows(this.onField());
  }

  separate(runner: FreezeRunnerState, now: number): void {
    if (!runner.isFinished() && !runner.isLocked(now)) FreezeSeparation.resolve(runner, this.runners(), now);
  }

  handOverToAi(id: string): void {
    const contestant = this.byId.get(id);
    if (contestant && !contestant.runner.isFinished()) contestant.driver = this.drivers.createAi(contestant.runner.participant);
  }
}

class FreezePushLedger {
  private readonly seen = new Set<string>();
  private readonly lastBy = new Map<string, number>();

  accept(record: FreezePushRecord, now: number): boolean {
    const key = record.by + "_" + record.n;
    if (this.seen.has(key) || Math.abs(now - record.at) > FreezeRules.PUSH_MAX_AGE_MS) return false;
    const last = this.lastBy.get(record.by);
    if (last !== undefined && record.at - last < FreezeRules.PUSH_COOLDOWN_MS - FreezeRules.PUSH_MS) return false;
    this.seen.add(key);
    this.lastBy.set(record.by, record.at);
    return true;
  }
}

class FreezeWire {
  private static readonly POSITIONS = "pos";
  private static readonly CYCLES = "cyc";
  private static readonly HITS = "hit";
  private static readonly FINISHES = "fin";
  private static readonly PUSHES = "push";

  static streams(): readonly WireStream[] {
    return [
      { name: FreezeWire.POSITIONS, events: ["child_added", "child_changed"] },
      { name: FreezeWire.CYCLES, events: ["child_added"] },
      { name: FreezeWire.HITS, events: ["child_added"] },
      { name: FreezeWire.FINISHES, events: ["child_added"] },
      { name: FreezeWire.PUSHES, events: ["child_added"] }
    ];
  }

  static handlers(target: FreezeWireTarget): Readonly<Record<string, (key: string, value: unknown) => void>> {
    return {
      [FreezeWire.POSITIONS]: (key, value) => target.receivePosition(key, value),
      [FreezeWire.CYCLES]: (key, value) => target.receiveCycle(value),
      [FreezeWire.HITS]: (key, value) => target.receiveHit(value),
      [FreezeWire.FINISHES]: (key, value) => target.receiveFinish(key, value),
      [FreezeWire.PUSHES]: (key, value) => target.receivePush(key, value)
    };
  }

  constructor(private readonly wire: GameWire) {}

  publishPositions(values: Record<string, string>): void {
    this.wire.writeMany(FreezeWire.POSITIONS, values);
  }

  publishCycle(record: FreezeCycleRecord): void {
    this.wire.set(FreezeWire.CYCLES, String(record.n), record);
  }

  publishHit(record: FreezeHitRecord): void {
    this.wire.set(FreezeWire.HITS, record.id + "_" + record.n, record);
  }

  publishPush(record: FreezePushRecord): void {
    this.wire.set(FreezeWire.PUSHES, record.by + "_" + record.n, record);
  }

  publishFinish(id: string, record: FreezeFinishRecord): void {
    this.wire.set(FreezeWire.FINISHES, id, record);
  }
}

interface FreezeWireTarget {
  receivePosition(key: string, value: unknown): void;
  receiveCycle(value: unknown): void;
  receiveHit(value: unknown): void;
  receiveFinish(key: string, value: unknown): void;
  receivePush(key: string, value: unknown): void;
}

interface FreezeOutlet {
  publishCycle(record: FreezeCycleRecord): void;
  confirmFinish(id: string, t: number): void;
}

class FreezeReferee {
  constructor(
    private readonly host: HostGate,
    private readonly startAt: number,
    private readonly endAt: number,
    private readonly arena: FreezeArena,
    private readonly log: FreezeCycleLog,
    private readonly random: RandomRange,
    private readonly outlet: FreezeOutlet
  ) {}

  step(now: number): void {
    if (!this.host.isHost()) return;
    this.scheduleCycle(now);
    if (now >= this.startAt) this.confirmFinishes();
  }

  private scheduleCycle(now: number): void {
    if (now >= this.endAt) return;
    const latest = this.log.latest();
    if (!latest) {
      this.outlet.publishCycle(FreezeCycleDraft.draw(0, this.startAt, this.random));
      return;
    }
    if (latest.end() - now > FreezeRules.CYCLE_LEAD_MS) return;
    this.outlet.publishCycle(FreezeCycleDraft.draw(latest.n + 1, Math.max(latest.end(), now), this.random));
  }

  private confirmFinishes(): void {
    this.arena.runners().forEach((runner) => {
      if (runner.finishConfirmed) return;
      const reported = runner.finishedAt > 0 ? runner.finishedAt : runner.reportedFinishAt;
      if (reported <= 0) return;
      this.outlet.confirmFinish(runner.id, MathUtil.clamp(reported, this.startAt, this.endAt));
    });
  }
}
