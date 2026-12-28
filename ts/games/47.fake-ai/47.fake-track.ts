interface FaSample extends FaPose { t: number }

interface FaDetectiveExtra { ring: number; swings: number }

class FaStateCodec {
  static encode(sample: FaSample, extra: FaDetectiveExtra | null = null): string {
    const head = [Math.round(sample.t * 1000), Math.round(sample.x * 100), Math.round(sample.z * 100), sample.dir, sample.motion];
    return (extra ? head.concat([extra.ring, extra.swings]) : head).join(",");
  }

  static decode(raw: string): { sample: FaSample; extra: FaDetectiveExtra } | null {
    const v = raw.split(",").map(Number);
    if (v.length < 5 || v.some((n) => !isFinite(n))) return null;
    const x = Math.max(-FaMap.HALF_X, Math.min(FaMap.HALF_X, v[1] / 100)), z = Math.max(-FaMap.HALF_Z, Math.min(FaMap.HALF_Z, v[2] / 100));
    return { sample: { t: v[0] / 1000, x, z, dir: FaDir.wrap(Math.round(v[3])), motion: Math.max(0, Math.min(FaMotion.BROKEN, Math.round(v[4]))) }, extra: { ring: v.length > 5 ? v[5] : -1, swings: v.length > 6 ? v[6] : 0 } };
  }
}

class FaTiming {
  static readonly CLASSROOM = { send: 0.05, buffer: 0.1 };
  static readonly INTERNET = { send: 0.1, buffer: 0.2 };
}

class FaTrack {
  static readonly KEEP_SECONDS = 1.6;
  static readonly HEAL_SECONDS = 0.12;
  static readonly STARVE_MIN = 0.02;
  private samples: FaSample[] = [];
  private shown: FaPose = { x: 0, z: 0, dir: 0, motion: 0 };
  private errorX = 0;
  private errorZ = 0;
  private starvedSince = -1;
  private lastRender = -Infinity;
  onStarved: (seconds: number, render: number) => void = () => undefined;

  get newest(): number { return this.samples.length ? this.samples[this.samples.length - 1].t : -Infinity; }
  get last(): FaSample | null { return this.samples.length ? this.samples[this.samples.length - 1] : null; }

  clear(): void { this.samples = []; this.errorX = this.errorZ = 0; this.starvedSince = -1; }

  push(sample: FaSample): void {
    if (sample.t <= this.newest) return;
    this.samples.push(sample);
    while (this.samples.length > 3 && this.samples[1].t < sample.t - FaTrack.KEEP_SECONDS) this.samples.shift();
  }

  at(render: number): FaPose {
    if (!this.samples.length) return this.shown;
    const dt = this.lastRender === -Infinity ? 0 : Math.max(0, render - this.lastRender), starving = render > this.newest;
    const target = this.interpolate(render);
    if (starving) {
      if (this.starvedSince < 0) this.starvedSince = this.newest;
    } else if (this.starvedSince >= 0) {
      const seconds = render - this.starvedSince;
      if (seconds > FaTrack.STARVE_MIN) this.onStarved(seconds, render);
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

  private interpolate(render: number): FaPose {
    const list = this.samples, last = list[list.length - 1];
    if (render >= last.t) return last;
    let k = list.length - 1;
    while (k > 0 && list[k - 1].t > render) k--;
    if (k === 0) return list[0];
    const a = list[k - 1], b = list[k], f = (render - a.t) / (b.t - a.t);
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, dir: a.dir, motion: a.motion };
  }
}

class FaSenderClock {
  static readonly WINDOW = 24;
  static readonly DRIFT = 0.06;
  private readonly gaps: number[] = [];
  private lag: number | null = null;
  private updatedAt = 0;

  arrived(sampleTime: number, now: number): void {
    this.gaps.push(now - sampleTime);
    if (this.gaps.length > FaSenderClock.WINDOW) this.gaps.shift();
  }

  lagAt(now: number): number {
    if (!this.gaps.length) return 0;
    const best = Math.min(...this.gaps);
    if (this.lag === null) this.lag = best;
    else {
      const room = FaSenderClock.DRIFT * Math.max(0, Math.min(0.5, now - this.updatedAt));
      this.lag += Math.max(-room, Math.min(room, best - this.lag));
    }
    this.updatedAt = now;
    return this.lag;
  }
}

class FaLagMirror {
  static readonly SPREAD: readonly [number, number] = [0.2, 2.5];
  private readonly random = new FaRandom(Math.floor(Math.random() * 4294967295));
  private readonly plans = new Map<number, Array<{ from: number; until: number }>>();
  private peopleTotal = 0;
  private robotTotal = 0;

  robotStarved(seconds: number): void { this.robotTotal += seconds; }

  copy(seconds: number, render: number, robots: readonly number[], people: number, step: number): void {
    if (!robots.length || people < 1) return;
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

  private waiting(render: number): number {
    let sum = 0;
    this.plans.forEach((list) => list.forEach((p) => { if (p.until > render) sum += p.until - p.from; }));
    return sum;
  }

  limit(slot: number, render: number): number {
    const list = this.plans.get(slot);
    if (!list) return Infinity;
    const left = list.filter((p) => p.until > render);
    if (left.length !== list.length) this.plans.set(slot, left);
    const active = left.find((p) => render >= p.from - 0.25);
    return active ? active.from : Infinity;
  }
}

class FaCrowdFeed implements FaLiveSource {
  static readonly STAGGER = 0.618;
  readonly tracks: readonly FaTrack[];
  readonly people = new Map<number, FaTrack>();
  private readonly fed: number[];
  private readonly clocks = new Map<number, FaSenderClock>();
  private readonly heard = new Map<number, number>();
  private readonly extras = new Map<number, FaDetectiveExtra>();
  private readonly mirror = new FaLagMirror();
  private readonly ownerSeen: number[];
  private readonly settled = new Map<number, number>();
  localPose: (seat: number) => FaPose | null = () => null;
  timing = FaTiming.INTERNET;

  constructor(private match: FaMatch | null = null) {
    this.tracks = Array.from({ length: FaBalance.BODIES }, () => new FaTrack());
    this.tracks.forEach((track) => { track.onStarved = (seconds) => this.mirror.robotStarved(seconds); });
    this.fed = Array.from({ length: FaBalance.BODIES }, () => -Infinity);
    this.ownerSeen = Array.from({ length: FaBalance.BODIES }, () => -1);
  }

  attach(match: FaMatch): void { this.match = match; }

  receive(seat: number, raw: string, now: number): void {
    const got = FaStateCodec.decode(raw), match = this.match;
    if (!got || !match || !match.seats[seat] || match.seats[seat].record.bot) return;
    let clock = this.clocks.get(seat);
    if (!clock) { clock = new FaSenderClock(); this.clocks.set(seat, clock); }
    clock.arrived(got.sample.t, now);
    this.heard.set(seat, now);
    this.extras.set(seat, got.extra);
    this.personTrack(seat).push(got.sample);
  }

  receiveDriven(seat: number, raw: string, now: number): void {
    const got = FaStateCodec.decode(raw);
    if (!got) return;
    let clock = this.clocks.get(seat);
    if (!clock) { clock = new FaSenderClock(); this.clocks.set(seat, clock); }
    clock.arrived(got.sample.t, now);
    this.extras.set(seat, got.extra);
    this.personTrack(seat).push(got.sample);
  }

  heardAt(seat: number): number { const at = this.heard.get(seat); return at === undefined ? -Infinity : at; }
  extra(seat: number): FaDetectiveExtra { return this.extras.get(seat) || { ring: -1, swings: 0 }; }

  private personTrack(seat: number): FaTrack {
    let track = this.people.get(seat);
    if (!track) {
      track = new FaTrack();
      if (FaBalance.roleOf(seat) === "agent") track.onStarved = (seconds, render) => this.copyLag(seconds, render);
      this.people.set(seat, track);
    }
    return track;
  }

  private copyLag(seconds: number, render: number): void {
    const match = this.match;
    if (!match || seconds > 1.2) return;
    const planned = match.bodies.filter((b) => b.plan).map((b) => b.slot);
    this.mirror.copy(seconds, render, planned, match.bodies.length - planned.length, this.timing.send);
  }

  pose(seat: number): FaPose | null {
    const mine = this.localPose(seat);
    if (mine) return mine;
    const track = this.people.get(seat);
    return track ? track.last : null;
  }

  bodyPose(slot: number, now: number): FaPose {
    const match = this.match as FaMatch, body = match.bodies[slot];
    if (body.plan) return this.plannedPose(slot, body, body.plan, now);
    const mine = this.localPose(body.owner);
    if (mine) return mine;
    return this.handOver(slot, body, now);
  }

  personPose(seat: number, now: number): FaPose {
    const track = this.people.get(seat), clock = this.clocks.get(seat);
    if (!track || !clock || !track.last) return (this.match as FaMatch).detectivePose(seat);
    return track.at(now - clock.lagAt(now) - this.timing.buffer);
  }

  private render(now: number): number { return now - this.timing.buffer; }

  private plannedPose(slot: number, body: FaBody, plan: FaPlan, now: number): FaPose {
    const track = this.tracks[slot], render = this.render(now), step = this.timing.send;
    if (this.ownerSeen[slot] !== -1) { this.ownerSeen[slot] = -1; this.fed[slot] = Math.max(this.fed[slot], render - step); }
    if (render < plan.start.at) {
      if (body.hiddenUntil === plan.start.at) { track.clear(); this.fed[slot] = plan.start.at; return plan.at(plan.start.at); }
      if (!track.last) return plan.at(render);
      return track.at(render);
    }
    if (this.fed[slot] < render - 1.5) this.fed[slot] = render - 2 * step;
    const phase = (slot * FaCrowdFeed.STAGGER % 1) * step, limit = Math.min(render + 2 * step, this.mirror.limit(slot, render));
    for (let k = Math.floor((this.fed[slot] - phase) / step) + 1; k * step + phase <= limit; k++) {
      const t = k * step + phase, pose = plan.at(Math.max(plan.start.at, t));
      track.push({ t, x: pose.x, z: pose.z, dir: pose.dir, motion: pose.motion });
      this.fed[slot] = t;
    }
    return track.at(render);
  }

  private handOver(slot: number, body: FaBody, now: number): FaPose {
    const seat = body.owner, track = this.tracks[slot], person = this.people.get(seat);
    if (this.ownerSeen[slot] !== seat) {
      this.ownerSeen[slot] = seat;
      const seatState = (this.match as FaMatch).seats[seat];
      this.settled.set(slot, seatState.aliveSince);
      if (!track.last) track.push({ t: seatState.aliveSince - 0.001, x: body.entry.x, z: body.entry.z, dir: body.entry.dir, motion: body.entry.motion });
    }
    if (!person || !person.last) return track.at(this.render(now));
    const clock = this.clocks.get(seat) as FaSenderClock, start = this.settled.get(slot) || 0;
    const render = now - clock.lagAt(now) - this.timing.buffer;
    return render < start || person.newest < start ? track.at(this.render(now)) : person.at(render);
  }
}
