interface PhSeen { id: number; box: PhBox }

class PhSight {
  static readonly RAYS = 240;
  static readonly NUDGE = 0.0004;
  static readonly INSET = 0.12;
  screens: () => readonly PhSolid[] = () => [];

  constructor(private readonly ground: PhGround) {}

  private blockers(eye: PhPoint, self: number, target: number, radius: number): PhBox[] {
    const out: PhBox[] = this.ground.mansion.walls.filter((wall) => PhSpace.gap(wall, eye.x, eye.z) < radius);
    if (!this.ground.gatesOpen) out.push(...this.ground.mansion.gates);
    this.screens().forEach((one) => { if (one.id !== self && one.id !== target && PhSpace.gap(one.box, eye.x, eye.z) < radius) out.push(one.box); });
    return out;
  }

  sees(eye: PhPoint, self: number, radius: number, target: PhSeen): boolean {
    const box = target.box, cx = (box.x0 + box.x1) / 2, cz = (box.z0 + box.z1) / 2;
    if ((cx - eye.x) * (cx - eye.x) + (cz - eye.z) * (cz - eye.z) > radius * radius) return false;
    const walls = this.blockers(eye, self, target.id, radius), inset = PhSight.INSET;
    const open = (x: number, z: number): boolean => !walls.some((wall) => PhSpace.crosses(wall, eye.x, eye.z, x, z));
    return open(cx, cz) || open(box.x0 + inset, box.z0 + inset) || open(box.x1 - inset, box.z0 + inset) || open(box.x0 + inset, box.z1 - inset) || open(box.x1 - inset, box.z1 - inset);
  }

  seesPoint(eye: PhPoint, self: number, radius: number, x: number, z: number): boolean {
    if ((x - eye.x) * (x - eye.x) + (z - eye.z) * (z - eye.z) > radius * radius) return false;
    return !this.blockers(eye, self, -1, radius).some((wall) => PhSpace.crosses(wall, eye.x, eye.z, x, z));
  }

  outline(eye: PhPoint, self: number, radius: number): Array<{ angle: number; reach: number; hit: boolean }> {
    const walls = this.blockers(eye, self, -1, radius), angles: number[] = [];
    for (let k = 0; k < PhSight.RAYS; k++) angles.push(k / PhSight.RAYS * Math.PI * 2 - Math.PI);
    walls.forEach((wall) => [wall.x0, wall.x1].forEach((x) => [wall.z0, wall.z1].forEach((z) => {
      if (Math.hypot(x - eye.x, z - eye.z) > radius + 1) return;
      const angle = Math.atan2(x - eye.x, z - eye.z);
      angles.push(Math.max(-Math.PI, angle - PhSight.NUDGE), angle, Math.min(Math.PI, angle + PhSight.NUDGE));
    })));
    angles.sort((a, b) => a - b);
    return angles.map((angle) => {
      const reach = PhSight.cast(walls, eye, Math.sin(angle), Math.cos(angle), radius);
      return { angle, reach, hit: reach < radius };
    });
  }

  private static cast(walls: readonly PhBox[], eye: PhPoint, dx: number, dz: number, radius: number): number {
    let best = radius;
    for (const wall of walls) {
      let from = 0, to = best;
      if (Math.abs(dx) < 1e-9) { if (eye.x < wall.x0 || eye.x > wall.x1) continue; }
      else { const a = (wall.x0 - eye.x) / dx, b = (wall.x1 - eye.x) / dx; from = Math.max(from, Math.min(a, b)); to = Math.min(to, Math.max(a, b)); }
      if (Math.abs(dz) < 1e-9) { if (eye.z < wall.z0 || eye.z > wall.z1) continue; }
      else { const a = (wall.z0 - eye.z) / dz, b = (wall.z1 - eye.z) / dz; from = Math.max(from, Math.min(a, b)); to = Math.min(to, Math.max(a, b)); }
      if (from <= to && from < best) best = from;
    }
    return best;
  }
}
