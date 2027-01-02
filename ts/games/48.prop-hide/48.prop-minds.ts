class PhNature {
  readonly react: number;
  readonly bold: number;
  readonly sharp: number;

  constructor(random: PhRandom) {
    this.react = random.between(0.3, 0.8);
    this.bold = random.next();
    this.sharp = random.between(0.6, 1);
  }
}

interface PhGlimpse { kind: number; x: number; z: number; at: number }
interface PhHunch { since: number; at: number }
interface PhLead { x: number; z: number; at: number }

class PhSuspicion {
  static readonly LINKED_SECONDS = 0.5;
  static readonly STUDY_SECONDS = 1.6;
  static readonly NOTICE_NEAR = 0.15;
  static readonly NOTICE_FAR = 0.03;
  static readonly BOLT_NOTICE = 0.12;
  static readonly MOVED = 1;
  static readonly STRANGE = 0.55;
  static readonly FRESH = 0.4;
  static readonly SPARK = 0.4;
  static readonly SPARK_REACH = 1.8;
  static readonly SPARK_MEMORY = 10;
  static readonly SPOT_STRANGE = 0.35;
  static readonly SPOT_FRESH = 0.35;
  private readonly scores = new Map<string, number>();
  private readonly glimpses = new Map<number, PhGlimpse>();
  private readonly hunches = new Map<number, PhHunch>();
  private readonly studied: number[];
  private readonly visited: number[];
  private readonly heard = new Set<PhSpark>();
  private sparks: PhSpark[] = [];
  lead: PhLead | null = null;

  constructor(private readonly match: PhMatch, private readonly random: PhRandom, private readonly nature: PhNature) {
    this.studied = match.mansion.rooms.map(() => 0);
    this.visited = match.mansion.rooms.map(() => -Infinity);
  }

  private static spot(body: PhBody): string { return body.kind + ":" + Math.round(body.pose.x * 20) + ":" + Math.round(body.pose.z * 20); }

  lastVisit(room: number): number { return this.visited[room]; }

  look(from: PhPoint, seen: readonly PhBody[], time: number, step: number, bolt: boolean): void {
    this.hear(time);
    for (const body of seen) this.examine(from, body, time, bolt);
    this.hunches.forEach((hunch, id) => {
      const last = this.glimpses.get(id) as PhGlimpse;
      if (time - last.at <= PhSuspicion.LINKED_SECONDS) return;
      if (time - hunch.at < 2) this.lead = { x: last.x, z: last.z, at: time };
      this.hunches.delete(id);
    });
    const room = this.match.mansion.roomAt(from.x, from.z);
    if (room) { this.studied[room.index] += step; this.visited[room.index] = time; }
  }

  private hear(time: number): void {
    for (const spark of this.match.sparks) if (!this.heard.has(spark)) { this.heard.add(spark); this.sparks.push(spark); this.lead = { x: spark.x, z: spark.z, at: time }; }
    this.sparks = this.sparks.filter((spark) => time - spark.t < PhSuspicion.SPARK_MEMORY);
  }

  private examine(from: PhPoint, body: PhBody, time: number, bolt: boolean): void {
    const { x, z, still } = body.pose, before = this.glimpses.get(body.id), linked = !!before && time - before.at <= PhSuspicion.LINKED_SECONDS;
    const moved = !still || (linked && !!before && (before.kind !== body.kind || Math.hypot(before.x - x, before.z - z) > 0.05));
    this.glimpses.set(body.id, { kind: body.kind, x, z, at: time });
    if (moved && this.random.chance(this.noticing(from, body, bolt))) {
      const hunch = this.hunches.get(body.id);
      if (hunch) hunch.at = time; else this.hunches.set(body.id, { since: time, at: time });
    }
    if (!still) return;
    const spot = PhSuspicion.spot(body), known = this.scores.get(spot);
    if (this.hunches.has(body.id)) this.scores.set(spot, Math.max(known || 0, PhSuspicion.MOVED));
    else if (known === undefined) this.scores.set(spot, this.firstThought(body));
  }

  private noticing(from: PhPoint, body: PhBody, bolt: boolean): number {
    if (bolt) return PhSuspicion.BOLT_NOTICE * this.nature.sharp;
    const far = Math.min(1, Math.hypot(body.pose.x - from.x, body.pose.z - from.z) / PhBalance.HUNTER_SIGHT);
    return (PhSuspicion.NOTICE_NEAR + (PhSuspicion.NOTICE_FAR - PhSuspicion.NOTICE_NEAR) * far) * this.nature.sharp;
  }

  private firstThought(body: PhBody): number {
    const room = this.match.mansion.roomAt(body.pose.x, body.pose.z);
    let score = this.random.between(0, 0.15);
    if (!room) return score;
    if (!PhLayout.belongs(room.name, body.kind) && this.random.chance(PhSuspicion.SPOT_STRANGE * this.nature.sharp)) score += PhSuspicion.STRANGE;
    if (this.studied[room.index] >= PhSuspicion.STUDY_SECONDS && this.random.chance(PhSuspicion.SPOT_FRESH * this.nature.sharp)) score += PhSuspicion.FRESH;
    return score;
  }

  ofBody(body: PhBody, time: number): number {
    const hunch = this.hunches.get(body.id), ready = !!hunch && time - hunch.since >= this.nature.react;
    if (!body.pose.still) return ready ? PhSuspicion.MOVED : 0;
    const base = this.scores.get(PhSuspicion.spot(body)) || 0;
    if (hunch && !ready) return 0;
    return base + (base >= 0 && this.sparks.some((spark) => PhSpace.gap(body.solid.box, spark.x, spark.z) < PhSuspicion.SPARK_REACH) ? PhSuspicion.SPARK : 0);
  }

  settle(body: PhBody, score: number): void { this.hunches.delete(body.id); this.scores.set(PhSuspicion.spot(body), score); }
}

interface PhShadow { x: number; z: number; at: number; since: number; far: number; facing: number; stunned: boolean }

type PhMood = "free" | "still" | "flee";

class PhAlarm {
  static readonly LINKED_SECONDS = 0.5;
  static readonly HOLD_SECONDS = 4;
  static readonly SAFE_FAR = 15;
  static readonly BEHIND_FAR = 12;
  static readonly BOLD_STEP = 3;
  static readonly FLEE_FAR = 6.5;
  static readonly EXPOSED_SECONDS = 2.5;
  static readonly HEAD_START = 1.5;
  static readonly MEMORY_SECONDS = 6;
  private readonly shadows = new Map<number, PhShadow>();
  private exposedAt = -Infinity;

  constructor(private readonly match: PhMatch, private readonly seat: PhSeat, private readonly nature: PhNature) {}

  reset(): void { this.shadows.clear(); this.exposedAt = -Infinity; }

  look(pose: PhPose, time: number): void {
    for (const hunter of this.match.seats) {
      if (hunter.role !== "hunter") continue;
      const at = this.match.hunterPose(hunter.index);
      if (!this.match.sight.seesPoint(pose, this.seat.body, PhBalance.HIDER_SIGHT, at.x, at.z)) continue;
      const before = this.shadows.get(hunter.index), far = Math.hypot(at.x - pose.x, at.z - pose.z) || 0.01;
      const since = before && time - before.at <= PhAlarm.LINKED_SECONDS ? before.since : time;
      const facing = (Math.sin(at.yaw) * (pose.x - at.x) + Math.cos(at.yaw) * (pose.z - at.z)) / far;
      this.shadows.set(hunter.index, { x: at.x, z: at.z, at: time, since, far, facing: at.still ? 0 : facing, stunned: time < hunter.stunUntil });
      if (!pose.still && far < PhBalance.HUNTER_SIGHT) this.exposedAt = time;
    }
  }

  nearest(time: number): PhShadow | null {
    let best: PhShadow | null = null;
    this.shadows.forEach((one) => { if (time - one.at <= PhAlarm.LINKED_SECONDS && time - one.since >= this.nature.react && (!best || one.far < best.far)) best = one; });
    return best;
  }

  mood(time: number, urgent: boolean): PhMood {
    const near = this.nearest(time);
    if (!near) return this.fresh(time) && !urgent ? "still" : "free";
    if (near.stunned) return "free";
    if (near.far < PhAlarm.FLEE_FAR && near.facing > 0.5 && time - this.exposedAt < PhAlarm.EXPOSED_SECONDS && this.escape(near)) return "flee";
    const safe = (near.facing < -0.2 ? PhAlarm.BEHIND_FAR : PhAlarm.SAFE_FAR) - PhAlarm.BOLD_STEP * this.nature.bold - (urgent ? 2 : 0);
    return near.far > safe ? "free" : "still";
  }

  escape(near: PhShadow): PhDoor | null {
    const here = this.match.poseOf(this.seat), room = this.match.mansion.roomAt(here.x, here.z);
    if (!room) return null;
    return this.match.mansion.doorsOf(room.index).find((door) => Math.hypot(door.x - here.x, door.z - here.z) * PhAlarm.HEAD_START < Math.min(near.far + 1, Math.hypot(door.x - near.x, door.z - near.z))) || null;
  }

  private fresh(time: number): boolean {
    const hold = PhAlarm.HOLD_SECONDS * (1.3 - this.nature.bold);
    return Array.from(this.shadows.values()).some((one) => time - one.at < hold && time - one.since >= this.nature.react && one.far < PhAlarm.SAFE_FAR && one.facing > -0.2);
  }

  worry(at: PhPoint, time: number): number {
    let worst = 0;
    this.shadows.forEach((one) => { const age = time - one.at; if (age < PhAlarm.MEMORY_SECONDS) worst = Math.max(worst, (1 - age / PhAlarm.MEMORY_SECONDS) * Math.max(0, 1 - Math.hypot(one.x - at.x, one.z - at.z) / 12)); });
    return worst;
  }
}

class PhStarChoice {
  static readonly WANDER = 5;
  static readonly WORRY = 40;
  static readonly MATE = 14;
  static readonly MATE_NEAR = 6;
  static readonly LIMIT = 42;
  static readonly LONGING = 4;

  constructor(private readonly match: PhMatch, private readonly seat: PhSeat, private readonly alarm: PhAlarm, private readonly nature: PhNature) {}

  pick(from: PhPoint, random: PhRandom, time: number, urgent: boolean, waited: number): PhStar | null {
    let best: PhStar | null = null, least = urgent ? Infinity : PhStarChoice.LIMIT + waited * PhStarChoice.LONGING;
    for (const star of this.match.stars) {
      const far = Math.hypot(star.x - from.x, star.z - from.z), cost = far + random.between(0, PhStarChoice.WANDER) + this.alarm.worry(star, time) * PhStarChoice.WORRY * (1.2 - 0.6 * this.nature.bold) + (this.taken(star, far) ? PhStarChoice.MATE : 0);
      if (cost < least) { best = star; least = cost; }
    }
    return best;
  }

  private taken(star: PhStar, far: number): boolean {
    return this.match.seats.some((mate) => {
      if (mate.role !== "hider" || mate === this.seat || !mate.alive) return false;
      const at = this.match.poseOf(mate), gap = Math.hypot(at.x - star.x, at.z - star.z);
      return gap < far && gap < PhStarChoice.MATE_NEAR;
    });
  }
}
