interface PhStar { n: number; x: number; z: number; room: number }
interface PhSpark { t: number; x: number; z: number }

class PhStorm {
  static readonly RISE = 0.2;
  static readonly FALL = 0.4;

  static next(time: number): number | null { const at = PhBalance.BOLTS.find((bolt) => bolt > time); return at === undefined ? null : at; }

  static until(time: number): number { const next = PhStorm.next(time); return next === null ? Infinity : next - time; }

  static current(time: number): number { return PhBalance.BOLTS.findIndex((bolt) => time >= bolt && time < bolt + PhBalance.BOLT_SECONDS); }

  static on(time: number): boolean { return PhStorm.current(time) >= 0; }

  static charge(time: number): number {
    const next = PhStorm.next(time);
    if (next === null) return 0;
    const from = PhBalance.BOLTS.filter((bolt) => bolt <= time).pop() || PhBalance.HIDE_SECONDS;
    return Math.max(0, Math.min(1, (time - from) / (next - from)));
  }

  static glow(time: number): number {
    const index = PhStorm.current(time);
    if (index < 0) return 0;
    const age = time - PhBalance.BOLTS[index], k = Math.max(0, Math.min(1, age / PhStorm.RISE, (PhBalance.BOLT_SECONDS - age) / PhStorm.FALL));
    return k * k * (3 - 2 * k);
  }
}

interface PhHold { star: PhStar; progress: number }

class PhGather {
  private n = -1;
  private since = 0;
  private x = 0;
  private z = 0;

  private static beside(match: PhMatch, seat: PhSeat): PhStar | null {
    const body = match.bodies[seat.body], room = match.mansion.roomAt(body.pose.x, body.pose.z);
    let best: PhStar | null = null, reach = PhBalance.STAR_REACH;
    for (const star of match.stars) {
      const gap = PhSpace.gap(body.solid.box, star.x, star.z);
      if (!room || room.index !== star.room || gap > reach) continue;
      best = star;
      reach = gap;
    }
    return best;
  }

  reset(): void { this.n = -1; }

  track(match: PhMatch, seat: PhSeat, time: number): PhHold | null {
    const pose = match.bodies[seat.body].pose, star = seat.alive && pose.still ? PhGather.beside(match, seat) : null;
    if (!star) { this.reset(); return null; }
    if (star.n !== this.n || pose.x !== this.x || pose.z !== this.z) { this.n = star.n; this.since = time; this.x = pose.x; this.z = pose.z; }
    return { star, progress: Math.min(1, (time - this.since) / PhBalance.STAR_SECONDS) };
  }
}

class PhStarPlacer {
  static readonly TRIES = 50;
  static readonly CLEAR = 0.8;
  static readonly DOOR_CLEAR = 1.8;
  static readonly SHY = 4;

  private readonly seen: Uint8Array;

  constructor(private readonly match: PhMatch) { this.seen = new PhNavigator(match.ground).reachable(PhMansion.HUNTER_SPAWNS[0]); }

  pick(random: PhRandom): PhPoint | null {
    const { mansion, stars, lastStarRoom } = this.match, rooms = random.shuffle(mansion.rooms.filter((room) => room.index !== lastStarRoom && !stars.some((star) => star.room === room.index)));
    for (const shy of [PhStarPlacer.SHY, 0]) for (const room of rooms) {
      const at = this.within(room.box, random, shy);
      if (at) return at;
    }
    return null;
  }

  private within(box: PhBox, random: PhRandom, shy: number): PhPoint | null {
    for (let k = 0; k < PhStarPlacer.TRIES; k++) {
      const cell = PhNavigator.cellAt(random.between(box.x0 + PhStarPlacer.CLEAR, box.x1 - PhStarPlacer.CLEAR), random.between(box.z0 + PhStarPlacer.CLEAR, box.z1 - PhStarPlacer.CLEAR)), x = PhNavigator.x(cell), z = PhNavigator.z(cell);
      if (this.seen[cell] && this.match.ground.clearance(x, z, -1) >= PhStarPlacer.CLEAR && !this.crowded(x, z, shy)) return { x, z };
    }
    return null;
  }

  private crowded(x: number, z: number, shy: number): boolean {
    const { mansion, bodies } = this.match;
    return mansion.doors.some((door) => PhSpace.holds(mansion.doorway(door, PhStarPlacer.DOOR_CLEAR), x, z)) || bodies.some((body) => body.owner >= 0 && !body.gone && PhSpace.gap(body.solid.box, x, z) < shy);
  }
}

interface PhReturnSpot extends PhFit { kind: number }

class PhReturner {
  static readonly FAR_ROOMS = 3;

  constructor(private readonly match: PhMatch) {}

  private distance(room: PhRoom): number {
    const x = (room.box.x0 + room.box.x1) / 2, z = (room.box.z0 + room.box.z1) / 2;
    return Math.min(...this.match.seats.filter((seat) => seat.role === "hunter").map((seat) => { const at = this.match.hunterPose(seat.index); return Math.hypot(at.x - x, at.z - z); }));
  }

  pick(seat: PhSeat, random: PhRandom): PhReturnSpot | null {
    const { mansion, ground, bodies } = this.match, ranked = mansion.rooms.slice().sort((a, b) => this.distance(b) - this.distance(a));
    const rooms = random.shuffle(ranked.slice(0, PhReturner.FAR_ROOMS)).concat(ranked.slice(PhReturner.FAR_ROOMS)), touch = new PhTouch(ground);
    for (const careful of [true, false]) for (const room of rooms) {
      const twins = random.shuffle(bodies.filter((body) => body.owner < 0 && mansion.roomAt(body.pose.x, body.pose.z) === room));
      for (const twin of twins) {
        const fit = ground.settle(twin.kind, twin.pose.x, twin.pose.z, twin.pose.yaw, seat.body);
        if (!fit || mansion.roomAt(fit.x, fit.z) !== room) continue;
        const box = PhKinds.box(twin.kind, fit.x, fit.z, fit.q);
        if (touch.reaches(box) && !(careful && this.watched(seat.body, box))) return { kind: twin.kind, x: fit.x, z: fit.z, q: fit.q };
      }
    }
    return null;
  }

  private watched(id: number, box: PhBox): boolean {
    return this.match.seats.some((seat) => seat.role === "hunter" && this.match.sight.sees(this.match.hunterPose(seat.index), -1, seat.sight, { id, box }));
  }
}

class PhTouch {
  static readonly REACH = 1.9;
  private readonly seen: Uint8Array;

  constructor(ground: PhGround) { this.seen = new PhNavigator(ground).reachable(PhMansion.HUNTER_SPAWNS[0]); }

  reaches(box: PhBox): boolean {
    const size = PhNavigator.CELL, reach = PhTouch.REACH, halfX = PhMansion.HALF_X, halfZ = PhMansion.HALF_Z;
    for (let z = Math.max(size / 2 - halfZ, (Math.floor((box.z0 - reach) / size) + 0.5) * size); z < Math.min(halfZ, box.z1 + reach); z += size) {
      for (let x = Math.max(size / 2 - halfX, (Math.floor((box.x0 - reach) / size) + 0.5) * size); x < Math.min(halfX, box.x1 + reach); x += size) {
        if (this.seen[PhNavigator.cellAt(x, z)] && PhSpace.near(box, x, z, reach) && PhSpace.gap(box, x, z) <= reach) return true;
      }
    }
    return false;
  }
}
