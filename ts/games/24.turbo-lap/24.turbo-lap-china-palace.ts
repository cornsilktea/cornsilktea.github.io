class TurboPalace {
  static readonly WALL = { off: 17, tall: 5.2, thick: 1.1, step: 2 };
  static readonly COLORS = { red: 0x9C2B20, deep: 0x7E2018, gold: 0xD99A22, ridge: 0xF0BC48, marble: 0xD9D4C8, beam: 0x2E6A60, timber: 0x5C1A14 };
  static readonly GATE = { half: 13.6, wing: 25, deep: 13, tall: 10.5 };

  constructor(private readonly three: ThreeModule, private readonly line: TurboCourseLine, private readonly model: TurboRodModel) {}
  private static along(part: TurboGeometry, slope: number, topWidth = 1): TurboGeometry {
    const at = part.getAttribute("position") as import("three").BufferAttribute;
    for (let k = 0; k < at.count; k++) { const y = at.getY(k); at.setXYZ(k, at.getX(k) * (y > 0 ? topWidth : 1), y + at.getZ(k) * slope, at.getZ(k)); }
    part.computeVertexNormals();
    return part;
  }


  courtWall(edge: TurboPoint[]): TurboGeometry | null {
    const { tall, thick } = TurboPalace.WALL, { red, deep, gold, ridge } = TurboPalace.COLORS;
    for (let k = 1; k < edge.length; k++) {
      const a = edge[k - 1], b = edge[k], long = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(b.x - a.x, b.z - a.z);
      if (long < 0.05 || long > 14) continue;
      const slope = (b.y - a.y) / long, stand = (part: TurboGeometry, y: number, hex: number) => this.model.add(TurboPalace.along(part, slope).rotateY(yaw).translate((a.x + b.x) / 2, (a.y + b.y) / 2 + y, (a.z + b.z) / 2), hex);
      stand(new this.three.BoxGeometry(thick + 0.3, 2.2, long + 0.3), 0, deep); stand(new this.three.BoxGeometry(thick, tall, long + 0.3), tall / 2, red);
      stand(TurboPalace.along(new this.three.BoxGeometry(1.9, 0.9, long + 0.3), 0, 0.2), tall + 0.45, gold); stand(new this.three.BoxGeometry(0.42, 0.34, long + 0.3), tall + 0.98, ridge);
    }
    return this.model.empty ? null : this.model.take();
  }

  gate(i: number): TurboGeometry {
    const { half, wing, deep, tall } = TurboPalace.GATE, { red, deep: dark, marble, beam } = TurboPalace.COLORS, side = wing - half;
    [1, -1].forEach(sign => { this.model.box(side, tall, deep, sign * (half + side / 2), 0, 0, red); this.model.box(side + 0.5, 1.6, deep + 0.5, sign * (half + side / 2), -0.2, 0, marble); this.model.box(0.5, tall - 0.4, deep + 0.3, sign * (half + 0.1), 0, 0, dark); });
    this.model.box(wing * 2, 3.4, deep, 0, tall - 1, 0, red); this.model.box(wing * 2 + 0.8, 0.7, deep + 0.8, 0, tall + 2.4, 0, marble); this.model.box(half * 2, 0.5, deep + 0.4, 0, tall - 1.3, 0, beam);
    this.hall(wing * 1.5, deep * 0.8, 5.2, tall + 3.1, 9, true);
    return this.model.take(this.standing(i));
  }

  throneHall(x: number, y: number, z: number, yaw: number): TurboGeometry {
    const { marble } = TurboPalace.COLORS;
    [[96, 60], [86, 51], [76, 42]].forEach(([w, d], k) => { this.model.box(w, 2.4, d, 0, k * 2.4 - 0.6, 0, marble); this.model.box(w + 0.8, 0.5, d + 0.8, 0, k * 2.4 + 1.6, 0, 0xEDE9DF); });
    [-9, 0, 9].forEach(at => this.model.box(7, 1.3, 9, at, -0.2, 33, 0xC9C3B5));
    this.hall(64, 32, 11, 6.7, 12, true);
    return this.model.take(new this.three.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
  }

  sideHall(): TurboGeometry { this.model.box(1.06, 0.12, 1.1, 0, 0, 0, TurboPalace.COLORS.marble); this.model.box(0.92, 0.5, 0.86, 0, 0.1, 0, TurboPalace.COLORS.red); this.model.roof(1.16, 1.24, 0.42, 0.74, 0, 0.6, 0, TurboPalace.COLORS.gold); return this.model.take(); }

  private hall(w: number, d: number, tall: number, y: number, columns: number, twice: boolean): void {
    const { red, gold, ridge, beam, timber } = TurboPalace.COLORS;
    this.model.box(w * 0.88, tall, d * 0.76, 0, y, 0, timber);
    for (let k = 0; k <= columns; k++) [1, -1].forEach(side => this.model.pillar(0.55, 0.55, tall, -w * 0.46 + w * 0.92 * k / columns, y, side * d * 0.44, red, 6));
    this.model.box(w * 0.96, tall * 0.16, d * 0.92, 0, y + tall * 0.86, 0, beam);
    this.model.roof(w * 1.16, d * 1.36, tall * 0.5, w * 0.9, 0, y + tall, 0, gold);
    if (!twice) return;
    this.model.box(w * 0.8, tall * 0.5, d * 0.62, 0, y + tall * 1.22, 0, beam); this.model.roof(w * 1.02, d * 1.08, tall * 0.85, w * 0.66, 0, y + tall * 1.62, 0, gold); this.model.box(w * 0.68, 0.7, 0.9, 0, y + tall * 2.44, 0, ridge);
    [1, -1].forEach(side => this.model.box(0.9, 1.9, 1.1, side * w * 0.34, y + tall * 2.42, 0, ridge));
  }

  private standing(i: number): Three<"Matrix4"> { const s = this.line.points[i]; return new this.three.Matrix4().makeRotationY(Math.atan2(-s.n.z, s.n.x)).setPosition(s.p.x, s.p.y, s.p.z); }
}

class TurboTerracottaWarrior {
  static readonly CLAY = [0xA07A5C, 0x8C6A50, 0xB08A69, 0x7C5D46];

  constructor(private readonly three: ThreeModule, private readonly model: TurboRodModel) {}

  build(): TurboGeometry {
    const [skin, armor, robe, boot] = TurboTerracottaWarrior.CLAY;
    this.model.box(0.74, 0.12, 0.62, 0, 0, 0, boot);
    [1, -1].forEach(side => { this.model.pillar(0.13, 0.15, 0.55, side * 0.17, 0.12, 0, boot, 6); this.model.rod([side * 0.36, 1.5, 0], [side * 0.42, 1, 0.1], 0.1, robe, 5); });
    this.model.pillar(0.4, 0.27, 0.6, 0, 0.6, 0, robe, 8); this.model.pillar(0.29, 0.34, 0.52, 0, 1.08, 0, armor, 8); this.model.box(0.86, 0.14, 0.34, 0, 1.5, 0, armor);
    this.model.add(new this.three.SphereGeometry(0.17, 8, 6).scale(0.92, 1.2, 1).translate(0, 1.84, 0.02), skin); this.model.box(0.15, 0.17, 0.15, 0.05, 2.02, -0.05, boot);
    return this.model.take();
  }
}
