class TurboWarriorPit {
  static readonly MOUTH = { half: 12.6, wall: 4.2, rise: 5.2 };
  static readonly HALL = { half: 33, wall: 7.5, rise: 5 };
  static readonly NARROW_M = 62;
  static readonly WIDEN_M = 55;
  static readonly ARCH = 18;
  static readonly ROWS = { first: 17, apart: 3.4, count: 4, every: 2 };
  static readonly TRENCH_EVERY = 14;

  constructor(private readonly three: ThreeModule, private readonly line: TurboCourseLine, private readonly from: number, private readonly to: number) {}

  opened(i: number): number {
    const inside = Math.min(i - this.from, this.to - i) * this.line.step;
    return TurboIslandLand.smooth(inside, TurboWarriorPit.NARROW_M, TurboWarriorPit.NARROW_M + TurboWarriorPit.WIDEN_M);
  }

  shell(): TurboGeometry {
    const positions: number[] = [], index: number[] = [], across = TurboWarriorPit.ARCH + 3;
    for (let i = this.from; i <= this.to; i++) this.outline(this.opened(i)).forEach(([side, up]) => { const e = this.line.edgeAt(i, side, up); positions.push(e.x, e.y, e.z); });
    for (let row = 0; row < this.to - this.from; row++) for (let k = 0; k < across - 1; k++) { const a = row * across + k, b = a + across; index.push(a, b, a + 1, a + 1, b, b + 1); }
    return this.finished(positions, index);
  }

  floor(): TurboGeometry {
    const positions: number[] = [], index: number[] = [];
    for (let i = this.from; i <= this.to; i++) { const { half } = this.sizeAt(i); [half, -half].forEach(side => { const e = this.line.edgeAt(i, side, -0.12); positions.push(e.x, e.y, e.z); }); }
    for (let row = 0; row < this.to - this.from; row++) { const a = row * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    return this.finished(positions, index);
  }

  lamps(): TurboGeometry {
    const positions: number[] = [], index: number[] = [];
    for (let i = this.from + 2; i < this.to - 3; i += 6) [1, -1].forEach(side => {
      const { half, wall, rise } = this.sizeAt(i), first = positions.length / 3, off = half * 0.42, up = wall + rise * Math.sqrt(1 - 0.42 * 0.42) - 0.3;
      [[i, off], [i, off + 0.7], [i + 2, off], [i + 2, off + 0.7]].forEach(([at, x]) => { const e = this.line.edgeAt(at, side * x, up); positions.push(e.x, e.y, e.z); });
      index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
    });
    return this.finished(positions, index);
  }

  warriors(): Array<{ spot: TurboPoint; yaw: number }> {
    const { first, apart, count, every } = TurboWarriorPit.ROWS, places: Array<{ spot: TurboPoint; yaw: number }> = [];
    for (let i = this.from; i <= this.to; i += every) {
      if (this.opened(i) < 0.999 || (i - this.from) % TurboWarriorPit.TRENCH_EVERY < every) continue;
      const s = this.line.points[i], yaw = Math.atan2(-s.t.x, -s.t.z);
      [1, -1].forEach(side => { for (let row = 0; row < count; row++) places.push({ spot: this.line.edgeAt(i, side * (first + row * apart), -0.1), yaw }); });
    }
    return places;
  }

  private sizeAt(i: number): { half: number; wall: number; rise: number } {
    const { MOUTH, HALL } = TurboWarriorPit, t = this.opened(i), mix = (a: number, b: number) => a + (b - a) * t;
    return { half: mix(MOUTH.half, HALL.half), wall: mix(MOUTH.wall, HALL.wall), rise: mix(MOUTH.rise, HALL.rise) };
  }

  private outline(t: number): number[][] {
    const { MOUTH, HALL, ARCH } = TurboWarriorPit, mix = (a: number, b: number) => a + (b - a) * t, half = mix(MOUTH.half, HALL.half), wall = mix(MOUTH.wall, HALL.wall), rise = mix(MOUTH.rise, HALL.rise), points = [[half, -0.4], [half, wall]];
    for (let k = 1; k < ARCH; k++) { const angle = Math.PI * k / ARCH; points.push([Math.cos(angle) * half, wall + Math.sin(angle) * rise]); }
    return points.concat([[-half, wall], [-half, -0.4]]);
  }

  private finished(positions: number[], index: number[]): TurboGeometry {
    const geometry = new this.three.BufferGeometry(); geometry.setAttribute("position", new this.three.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index); geometry.computeVertexNormals();
    return geometry;
  }
}
