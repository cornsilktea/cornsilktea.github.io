interface PhPace { send: number; buffer: number }
interface PhSample extends PhPose { t: number }
interface PhReport { sample: PhSample; life: number; swings: number }

class PhTiming {
  static readonly CLASSROOM: PhPace = { send: 0.05, buffer: 0.1 };
  static readonly INTERNET: PhPace = { send: 0.1, buffer: 0.2 };
}

class PhStateCodec {
  static readonly CELLS = 7;
  static readonly SQUARE = 0.002;

  static angle(yaw: number): number { return Math.atan2(Math.sin(yaw), Math.cos(yaw)); }

  static encode(time: number, pose: PhPose, life: number, swings: number): string {
    return [time, pose.x, pose.z, PhStateCodec.angle(pose.yaw)].map((value) => Math.round(value * 1000)).concat([pose.still ? 1 : 0, life, swings]).join(",");
  }

  static decode(raw: string): PhReport | null {
    const cells = raw.split(",").map(Number);
    if (cells.length !== PhStateCodec.CELLS || cells.some((cell) => !isFinite(cell))) return null;
    const x = Math.max(-PhMansion.HALF_X, Math.min(PhMansion.HALF_X, cells[1] / 1000)), z = Math.max(-PhMansion.HALF_Z, Math.min(PhMansion.HALF_Z, cells[2] / 1000)), still = cells[4] === 1;
    return { sample: { t: cells[0] / 1000, x, z, yaw: PhStateCodec.squared(cells[3] / 1000), still }, life: cells[5], swings: cells[6] };
  }

  private static squared(yaw: number): number {
    const square = Math.round(yaw / (Math.PI / 2)) * Math.PI / 2;
    return Math.abs(square - yaw) < PhStateCodec.SQUARE ? square : yaw;
  }
}

class PhTrack {
  static readonly KEEP_SECONDS = 1.6;
  static readonly HEAL_SECONDS = 0.12;
  static readonly HEALED = 0.004;
  private samples: PhSample[] = [];
  private shown: PhPose | null = null;
  private errorX = 0;
  private errorZ = 0;
  private starving = false;
  private lastRender = -Infinity;

  get last(): PhSample | null { return this.samples.length ? this.samples[this.samples.length - 1] : null; }

  restart(sample: PhSample): void {
    this.samples = [sample];
    this.shown = null;
    this.errorX = this.errorZ = 0;
    this.starving = false;
    this.lastRender = -Infinity;
  }

  push(sample: PhSample): void {
    const last = this.last;
    if (last && sample.t <= last.t) return;
    this.samples.push(sample);
    while (this.samples.length > 3 && this.samples[1].t < sample.t - PhTrack.KEEP_SECONDS) this.samples.shift();
  }

  at(render: number): PhPose | null {
    const last = this.last;
    if (!last) return null;
    const target = this.between(render), dt = this.lastRender === -Infinity ? 0 : Math.max(0, render - this.lastRender), keep = Math.max(0, 1 - dt / PhTrack.HEAL_SECONDS);
    if (render > last.t) this.starving = true;
    else if (this.starving) {
      this.starving = false;
      if (this.shown) { this.errorX = this.shown.x - target.x; this.errorZ = this.shown.z - target.z; }
    }
    this.errorX *= keep;
    this.errorZ *= keep;
    this.lastRender = Math.max(this.lastRender, render);
    const healed = Math.abs(this.errorX) + Math.abs(this.errorZ) < PhTrack.HEALED;
    this.shown = healed ? { x: target.x, z: target.z, yaw: target.yaw, still: target.still } : { x: target.x + this.errorX, z: target.z + this.errorZ, yaw: target.yaw, still: false };
    return this.shown;
  }

  private between(render: number): PhPose {
    const list = this.samples, last = list[list.length - 1];
    if (render >= last.t) return last;
    let k = list.length - 1;
    while (k > 0 && list[k - 1].t > render) k--;
    if (k === 0) return list[0];
    const a = list[k - 1], b = list[k], f = (render - a.t) / (b.t - a.t);
    if (a.still && b.still && a.x === b.x && a.z === b.z) return a;
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, yaw: a.yaw + PhStateCodec.angle(b.yaw - a.yaw) * f, still: false };
  }
}

class PhSenderClock {
  static readonly WINDOW = 24;
  static readonly DRIFT = 0.06;
  private readonly gaps: number[] = [];
  private lag: number | null = null;
  private updatedAt = 0;

  arrived(sampleTime: number, now: number): void {
    this.gaps.push(now - sampleTime);
    if (this.gaps.length > PhSenderClock.WINDOW) this.gaps.shift();
  }

  lagAt(now: number): number {
    if (!this.gaps.length) return 0;
    const best = Math.min(...this.gaps);
    if (this.lag === null) this.lag = best;
    else {
      const room = PhSenderClock.DRIFT * Math.max(0, Math.min(0.5, now - this.updatedAt));
      this.lag += Math.max(-room, Math.min(room, best - this.lag));
    }
    this.updatedAt = now;
    return this.lag;
  }
}

class PhSeatFeed {
  static readonly RETURN_GAP = 0.4;
  static readonly RETURN_HITS = 3;
  readonly track = new PhTrack();
  heardAt = -Infinity;
  private clock = new PhSenderClock();
  private swings = -1;
  private hits = 0;
  onSwing: () => void = () => undefined;

  accept(report: PhReport, now: number): void {
    this.clock.arrived(report.sample.t, now);
    this.track.push(report.sample);
    if (this.swings >= 0 && report.swings > this.swings) this.onSwing();
    this.swings = report.swings;
  }

  returned(now: number): boolean {
    this.hits = now - this.heardAt < PhSeatFeed.RETURN_GAP ? this.hits + 1 : 1;
    this.heardAt = now;
    if (this.hits < PhSeatFeed.RETURN_HITS) return false;
    this.hits = 0;
    return true;
  }

  changeSender(): void { this.clock = new PhSenderClock(); this.swings = -1; }

  pose(now: number, buffer: number): PhPose | null { return this.track.at(now - this.clock.lagAt(now) - buffer); }
}
