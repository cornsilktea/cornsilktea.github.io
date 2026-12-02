"use strict";
class FreezePushButton {
}
FreezePushButton.ACTION = "push";
class FreezePushInput {
    constructor() {
        this.pending = false;
    }
    handle(action) {
        if (action === FreezePushButton.ACTION)
            this.pending = true;
    }
    consume() {
        const asked = this.pending;
        this.pending = false;
        return asked;
    }
}
class FreezeAiTuning {
}
FreezeAiTuning.GO_DELAY_MIN_MS = 80;
FreezeAiTuning.GO_DELAY_MAX_MS = 350;
FreezeAiTuning.LATE_MIN_MS = 500;
FreezeAiTuning.LATE_MAX_MS = 900;
FreezeAiTuning.WANDER = 2.5;
FreezeAiTuning.STEER_GAIN = 1.5;
FreezeAiTuning.PUSH_EDGE_MS = 150;
class FreezeAiTemperament {
}
class FreezeCautiousTemperament extends FreezeAiTemperament {
    marginMs() { return 650; }
    jitterMs() { return 220; }
    lateChance() { return 0.03; }
    pushChance() { return 0.1; }
}
class FreezeSteadyTemperament extends FreezeAiTemperament {
    marginMs() { return 350; }
    jitterMs() { return 280; }
    lateChance() { return 0.07; }
    pushChance() { return 0.3; }
}
class FreezeBoldTemperament extends FreezeAiTemperament {
    marginMs() { return 40; }
    jitterMs() { return 420; }
    lateChance() { return 0.14; }
    pushChance() { return 0.7; }
}
class FreezeTemperaments {
    static forSlot(slot) {
        return FreezeTemperaments.ALL[Math.abs(slot) % FreezeTemperaments.ALL.length];
    }
}
FreezeTemperaments.ALL = [new FreezeSteadyTemperament(), new FreezeBoldTemperament(), new FreezeCautiousTemperament()];
class FreezeDriver {
    pushRequested(runner, situation) {
        return false;
    }
    advance(runner, dt, situation, endAt, covered) {
        if (!this.simulatesHere()) {
            runner.stepObserved(dt, situation.now);
            return FreezeStepResult.NONE;
        }
        runner.covered = covered;
        return runner.advance(dt, situation.now, this.steer(runner, situation), covered, situation.log.isDangerous(situation.now), endAt);
    }
}
class FreezeStillSteer {
}
FreezeStillSteer.NONE = { x: 0, d: 0 };
class FreezeLocalDriver extends FreezeDriver {
    constructor(movement, pushInput) {
        super();
        this.movement = movement;
        this.pushInput = pushInput;
    }
    simulatesHere() {
        return true;
    }
    pushRequested(runner, situation) {
        return this.pushInput.consume();
    }
    steer(runner, situation) {
        const stick = this.movement.axis();
        return stick.x || stick.z ? { x: stick.x, d: -stick.z } : FreezeStillSteer.NONE;
    }
}
class FreezeRemoteDriver extends FreezeDriver {
    simulatesHere() {
        return false;
    }
    steer(runner, situation) {
        return FreezeStillSteer.NONE;
    }
}
class FreezeAiDriver extends FreezeDriver {
    constructor(temperament, host, random) {
        super();
        this.temperament = temperament;
        this.host = host;
        this.random = random;
        this.plannedCycle = -1;
        this.goAt = 0;
        this.stopAt = 0;
        this.targetX = 0;
        this.pushAt = Infinity;
    }
    simulatesHere() {
        return this.host.isHost();
    }
    pushRequested(runner, situation) {
        const cycle = situation.log.cycleAt(situation.now);
        if (!cycle)
            return false;
        if (cycle.n !== this.plannedCycle)
            this.plan(cycle, runner);
        if (situation.now < this.pushAt)
            return false;
        this.pushAt = Infinity;
        return true;
    }
    steer(runner, situation) {
        const cycle = situation.log.cycleAt(situation.now);
        if (!cycle)
            return FreezeStillSteer.NONE;
        if (cycle.n !== this.plannedCycle)
            this.plan(cycle, runner);
        if (situation.now < this.goAt || situation.now >= this.stopAt)
            return FreezeStillSteer.NONE;
        const sideways = MathUtil.clamp((this.targetX - runner.x) * FreezeAiTuning.STEER_GAIN, -1, 1);
        return { x: sideways, d: 1 };
    }
    plan(cycle, runner) {
        this.plannedCycle = cycle.n;
        this.goAt = cycle.at + this.random.between(FreezeAiTuning.GO_DELAY_MIN_MS, FreezeAiTuning.GO_DELAY_MAX_MS);
        const jitter = this.temperament.jitterMs();
        let stopAt = cycle.safeEnd() - this.temperament.marginMs() + this.random.between(-jitter, jitter);
        if (this.random.chance(this.temperament.lateChance()))
            stopAt += this.random.between(FreezeAiTuning.LATE_MIN_MS, FreezeAiTuning.LATE_MAX_MS);
        this.stopAt = Math.max(this.goAt, stopAt);
        const limit = FreezeRules.FIELD_WIDTH / 2 - FreezeRules.BODY_RADIUS;
        this.targetX = MathUtil.clamp(runner.x + this.random.between(-FreezeAiTuning.WANDER, FreezeAiTuning.WANDER), -limit, limit);
        const lookStart = cycle.warningEnd() + FreezeRules.GRACE_MS + FreezeAiTuning.PUSH_EDGE_MS;
        this.pushAt = this.random.chance(this.temperament.pushChance()) ? lookStart + this.random.between(0, Math.max(0, cycle.record.look - FreezeRules.GRACE_MS - 2 * FreezeAiTuning.PUSH_EDGE_MS)) : Infinity;
    }
}
class FreezeDriverFactory {
    constructor(localId, movement, pushInput, host, random) {
        this.localId = localId;
        this.movement = movement;
        this.pushInput = pushInput;
        this.host = host;
        this.random = random;
    }
    create(participant) {
        if (participant.id === this.localId)
            return new FreezeLocalDriver(this.movement, this.pushInput);
        if (participant.ai)
            return this.createAi(participant);
        return new FreezeRemoteDriver();
    }
    createAi(participant) {
        return new FreezeAiDriver(FreezeTemperaments.forSlot(participant.slot), this.host, new RandomRange(this.random));
    }
}
class FreezeContestant {
    constructor(runner, driver) {
        this.runner = runner;
        this.driver = driver;
    }
}
class FreezeArena {
    constructor(participants, seed, drivers) {
        this.drivers = drivers;
        this.byId = new Map();
        const spots = FreezeStartSpots.assign(participants.map((participant) => participant.id), seed);
        this.contestants = participants.map((participant) => new FreezeContestant(new FreezeRunnerState(participant, spots.get(participant.id)), drivers.create(participant)));
        this.contestants.forEach((contestant) => this.byId.set(contestant.runner.id, contestant));
    }
    all() {
        return this.contestants;
    }
    runners() {
        return this.contestants.map((contestant) => contestant.runner);
    }
    onField() {
        return this.runners().filter((runner) => !runner.isFinished());
    }
    get(id) {
        return this.byId.get(id) || null;
    }
    isCovered(runner) {
        return FreezeCover.isCovered(runner, this.onField());
    }
    shadows() {
        return FreezeCover.shadows(this.onField());
    }
    separate(runner, now) {
        if (!runner.isFinished() && !runner.isLocked(now))
            FreezeSeparation.resolve(runner, this.runners(), now);
    }
    handOverToAi(id) {
        const contestant = this.byId.get(id);
        if (contestant && !contestant.runner.isFinished())
            contestant.driver = this.drivers.createAi(contestant.runner.participant);
    }
}
class FreezePushLedger {
    constructor() {
        this.seen = new Set();
        this.lastBy = new Map();
    }
    accept(record, now) {
        const key = record.by + "_" + record.n;
        if (this.seen.has(key) || Math.abs(now - record.at) > FreezeRules.PUSH_MAX_AGE_MS)
            return false;
        const last = this.lastBy.get(record.by);
        if (last !== undefined && record.at - last < FreezeRules.PUSH_COOLDOWN_MS - FreezeRules.PUSH_MS)
            return false;
        this.seen.add(key);
        this.lastBy.set(record.by, record.at);
        return true;
    }
}
class FreezeWire {
    static streams() {
        return [
            { name: FreezeWire.POSITIONS, events: ["child_added", "child_changed"] },
            { name: FreezeWire.CYCLES, events: ["child_added"] },
            { name: FreezeWire.HITS, events: ["child_added"] },
            { name: FreezeWire.FINISHES, events: ["child_added"] },
            { name: FreezeWire.PUSHES, events: ["child_added"] }
        ];
    }
    static handlers(target) {
        return {
            [FreezeWire.POSITIONS]: (key, value) => target.receivePosition(key, value),
            [FreezeWire.CYCLES]: (key, value) => target.receiveCycle(value),
            [FreezeWire.HITS]: (key, value) => target.receiveHit(value),
            [FreezeWire.FINISHES]: (key, value) => target.receiveFinish(key, value),
            [FreezeWire.PUSHES]: (key, value) => target.receivePush(key, value)
        };
    }
    constructor(wire) {
        this.wire = wire;
    }
    publishPositions(values) {
        this.wire.writeMany(FreezeWire.POSITIONS, values);
    }
    publishCycle(record) {
        this.wire.set(FreezeWire.CYCLES, String(record.n), record);
    }
    publishHit(record) {
        this.wire.set(FreezeWire.HITS, record.id + "_" + record.n, record);
    }
    publishPush(record) {
        this.wire.set(FreezeWire.PUSHES, record.by + "_" + record.n, record);
    }
    publishFinish(id, record) {
        this.wire.set(FreezeWire.FINISHES, id, record);
    }
}
FreezeWire.POSITIONS = "pos";
FreezeWire.CYCLES = "cyc";
FreezeWire.HITS = "hit";
FreezeWire.FINISHES = "fin";
FreezeWire.PUSHES = "push";
class FreezeReferee {
    constructor(host, startAt, endAt, arena, log, random, outlet) {
        this.host = host;
        this.startAt = startAt;
        this.endAt = endAt;
        this.arena = arena;
        this.log = log;
        this.random = random;
        this.outlet = outlet;
    }
    step(now) {
        if (!this.host.isHost())
            return;
        this.scheduleCycle(now);
        if (now >= this.startAt)
            this.confirmFinishes();
    }
    scheduleCycle(now) {
        if (now >= this.endAt)
            return;
        const latest = this.log.latest();
        if (!latest) {
            this.outlet.publishCycle(FreezeCycleDraft.draw(0, this.startAt, this.random));
            return;
        }
        if (latest.end() - now > FreezeRules.CYCLE_LEAD_MS)
            return;
        this.outlet.publishCycle(FreezeCycleDraft.draw(latest.n + 1, Math.max(latest.end(), now), this.random));
    }
    confirmFinishes() {
        this.arena.runners().forEach((runner) => {
            if (runner.finishConfirmed)
                return;
            const reported = runner.finishedAt > 0 ? runner.finishedAt : runner.reportedFinishAt;
            if (reported <= 0)
                return;
            this.outlet.confirmFinish(runner.id, MathUtil.clamp(reported, this.startAt, this.endAt));
        });
    }
}
