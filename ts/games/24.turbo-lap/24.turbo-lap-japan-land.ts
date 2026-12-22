class TurboJapanPlan {
  static readonly LAND: TurboLandFrame = { x: -1620, z: -840, width: 2880, depth: 1560, cell: 12 };
  static readonly VIADUCT = { from: 0.202, to: 0.474 };
  static readonly TUNNEL = { from: 0.578, to: 0.638 };
  static readonly GROUND = 3.3;
  static readonly PLAIN = 2.7;
  static readonly FUJI = { x: -2375, z: -1315 };
  static readonly LAKE = { x: -190, z: -212, rx: 150, rz: 84, level: 2.9 };
  static readonly CANAL = { x0: -1428, x1: -1168, z0: 416, z1: 445, level: 1.3 };
  static readonly CASTLE = { x: -741, z: 246, radius: 58 };
}

class TurboLandNoise {
  constructor(private readonly shapes: TurboShapes) {}

  at(x: number, y: number, z: number): number { return this.layer(x, y, z) * 0.6 + this.layer(x * 2.1 + 9, y, z * 2.1 + 4) * 0.27 + this.layer(x * 4.3 + 3, y, z * 4.3 + 8) * 0.13; }

  private layer(x: number, y: number, z: number): number {
    const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z), a = TurboIslandLand.smooth(x - cx, 0, 1), b = TurboIslandLand.smooth(y - cy, 0, 1), c = TurboIslandLand.smooth(z - cz, 0, 1);
    const spot = (dx: number, dy: number, dz: number) => this.shapes.hash3(cx + dx, cy + dy, cz + dz), across = (dy: number, dz: number) => spot(0, dy, dz) * (1 - a) + spot(1, dy, dz) * a;
    return (across(0, 0) * (1 - b) + across(1, 0) * b) * (1 - c) + (across(0, 1) * (1 - b) + across(1, 1) * b) * c;
  }
}

class TurboJapanLand implements TurboLandGrid, TurboSeaBed {
  static readonly ROAD_SINK = 0.8;
  static readonly FLAT_M = 17;
  static readonly BLEND_M = 80;
  static readonly OVER_TUNNEL_M = 13;
  static readonly MOUTH_M = 15;
  static readonly HILLS = [{ x: -530, z: -115, rx: 190, rz: 190, height: 62 }, { x: -340, z: -360, rx: 260, rz: 170, height: 48 }, { x: 20, z: -480, rx: 380, rz: 200, height: 40 }, { x: -680, z: -330, rx: 260, rz: 200, height: 70 }, { x: -505, z: 112, rx: 100, rz: 82, height: 44 }];
  static readonly COLORS = { town: [0.2, 0.195, 0.185], field: [0.2, 0.34, 0.1], wood: [0.1, 0.2, 0.075], rape: [0.72, 0.58, 0.06], young: [0.3, 0.44, 0.12], soil: [0.27, 0.2, 0.12], sand: [0.6, 0.5, 0.34] };
  readonly frame = TurboJapanPlan.LAND;
  readonly cell = TurboJapanPlan.LAND.cell;
  readonly columns = Math.ceil(TurboJapanPlan.LAND.width / TurboJapanPlan.LAND.cell) + 1;
  readonly rows = Math.ceil(TurboJapanPlan.LAND.depth / TurboJapanPlan.LAND.cell) + 1;
  private readonly grounded: TurboPointGrid;
  private readonly bored: TurboPointGrid;
  private readonly mouths: TurboPoint[];
  private readonly heights: Float32Array;

  constructor(line: TurboCourseLine, private readonly noise: TurboLandNoise) {
    const at = (progress: number) => line.indexAt(progress), { VIADUCT, TUNNEL } = TurboJapanPlan;
    const within = (i: number, part: { from: number; to: number }) => i >= at(part.from) && i <= at(part.to), spots = line.points.map(s => s.p);
    this.grounded = new TurboPointGrid(spots.filter((_, i) => !within(i, VIADUCT) && !within(i, TUNNEL)), 30);
    this.bored = new TurboPointGrid(spots.filter((_, i) => within(i, TUNNEL)), 30);
    this.mouths = [at(TUNNEL.from), at(TUNNEL.to)].map(i => spots[i]);
    this.heights = new Float32Array(this.columns * this.rows);
    for (let row = 0; row < this.rows; row++) for (let column = 0; column < this.columns; column++) this.heights[row * this.columns + column] = this.shaped(this.frame.x + column * this.cell, this.frame.z + row * this.cell);
  }

  valueAt(column: number, row: number): number { return this.heights[Math.max(0, Math.min(this.rows - 1, row)) * this.columns + Math.max(0, Math.min(this.columns - 1, column))]; }

  heightAt(x: number, z: number): number {
    const u = (x - this.frame.x) / this.cell, v = (z - this.frame.z) / this.cell, column = Math.floor(u), row = Math.floor(v), a = u - column, b = v - row;
    return (this.valueAt(column, row) * (1 - a) + this.valueAt(column + 1, row) * a) * (1 - b) + (this.valueAt(column, row + 1) * (1 - a) + this.valueAt(column + 1, row + 1) * a) * b;
  }

  paintAt(x: number, z: number, height: number): number[] {
    const { town, wood, sand } = TurboJapanLand.COLORS, field = this.farmAt(x, z), smooth = TurboIslandLand.smooth, country = smooth(-x, -110, -10) * (1 - smooth(-x, 625, 695)), grain = 0.86 + 0.28 * this.noise.at(x * 0.021, 4, z * 0.021);
    const wooded = smooth(height, 12, 26), shore = 1 - smooth(height, 0.4, 2.6);
    return town.map((value, k) => ((value * (1 - country) + field[k] * country) * (1 - wooded) + wood[k] * wooded) * (1 - shore) * grain + sand[k] * shore);
  }

  private farmAt(x: number, z: number): number[] {
    const { field, rape, young, soil } = TurboJapanLand.COLORS, a = x * 0.94 + z * 0.34, b = z * 0.94 - x * 0.34, kind = this.noise.at(Math.floor(a / 46) * 3.7 + 0.5, 12, Math.floor(b / 30) * 2.9 + 0.5);
    return kind > 0.66 ? rape : kind > 0.52 ? young : kind < 0.34 ? soil : field;
  }

  lakeAt(x: number, z: number): number { const { x: cx, z: cz, rx, rz } = TurboJapanPlan.LAKE; return Math.hypot((x - cx) / rx, (z - cz) / rz) * (0.86 + 0.28 * this.noise.at(x * 0.016, 3, z * 0.016)); }

  private inCanal(x: number, z: number): boolean { const { x0, x1, z0, z1 } = TurboJapanPlan.CANAL; return x > x0 && x < x1 && z > z0 && z < z1; }

  openAt(x: number, z: number): boolean { return this.mouths.some(mouth => Math.hypot(mouth.x - x, mouth.z - z) < TurboJapanLand.MOUTH_M + 3) && !this.outside(x, z); }

  private outside(x: number, z: number): boolean {
    const inner = this.bored.nearestWithin(x, z, 60), outer = this.grounded.nearestWithin(x, z, 60);
    return !!outer && (!inner || outer.d2 < inner.d2 - 60);
  }

  private shaped(x: number, z: number): number {
    if (this.inCanal(x, z)) return -2;
    const natural = this.natural(x, z), inner = this.bored.nearestWithin(x, z, TurboJapanLand.BLEND_M), outer = this.grounded.nearestWithin(x, z, TurboJapanLand.BLEND_M);
    if (inner && (!outer || inner.d2 <= outer.d2)) return Math.max(natural, inner.p.y + TurboJapanLand.OVER_TUNNEL_M * (1 - TurboIslandLand.smooth(Math.sqrt(inner.d2), 26, TurboJapanLand.BLEND_M)));
    if (!outer) return natural;
    const near = 1 - TurboIslandLand.smooth(Math.sqrt(outer.d2), TurboJapanLand.FLAT_M, TurboJapanLand.BLEND_M);
    return natural + (outer.p.y - TurboJapanLand.ROAD_SINK - natural) * near;
  }

  private natural(x: number, z: number): number {
    const smooth = TurboIslandLand.smooth, coast = 14 + 230 * Math.max(smooth(x, 370, 500), smooth(-x, -30, 90)) + 4000 * smooth(-x, 200, 540) + (this.noise.at(x * 0.012, 9, 2) - 0.5) * 34;
    const hills = TurboJapanLand.HILLS.reduce((sum, hill) => sum + hill.height * Math.pow(Math.max(0, 1 - ((x - hill.x) / hill.rx) ** 2 - ((z - hill.z) / hill.rz) ** 2), 1.4) * (0.75 + 0.5 * this.noise.at(x * 0.011, 1, z * 0.011)), 0);
    const lake = this.lakeAt(x, z), shore = smooth(lake, 0.94, 1.1);
    if (shore < 1) return TurboJapanPlan.LAKE.level - 3 + (TurboJapanPlan.GROUND + 0.4 - TurboJapanPlan.LAKE.level + 3) * shore;
    return (TurboJapanPlan.GROUND + hills * smooth(lake, 1.05, 1.7)) * (1 - smooth(z - coast, -6, 44)) - 9 * smooth(z - coast, -6, 44);
  }
}

class TurboRoadTunnel {
  static readonly HALF = 12.6;
  static readonly WALL = 4.2;
  static readonly ARCH = 14;
  static readonly LAMP_EVERY = 5;
  static readonly FACADE = { half: 27, top: 19, depth: 2.4 };

  constructor(private readonly three: ThreeModule, private readonly line: TurboCourseLine) {}

  tube(from: number, to: number): TurboGeometry {
    const outline = this.outline(), positions: number[] = [], index: number[] = [], across = outline.length;
    for (let i = from; i <= to; i++) outline.forEach(([side, up]) => { const e = this.line.edgeAt(i, side, up); positions.push(e.x, e.y, e.z); });
    for (let i = 0; i < to - from; i++) for (let k = 0; k < across - 1; k++) { const a = i * across + k, b = a + across; index.push(a, b, a + 1, a + 1, b, b + 1); }
    return this.finished(positions, index);
  }

  lamps(from: number, to: number): TurboGeometry {
    const positions: number[] = [], index: number[] = [];
    for (let i = from + 2; i < to - 3; i += TurboRoadTunnel.LAMP_EVERY) [1, -1].forEach(side => {
      const base = positions.length / 3;
      [[i, 6.6], [i + 2, 6.6], [i, 6.1], [i + 2, 6.1]].forEach(([at, up]) => { const e = this.line.edgeAt(at, side * (up > 6.3 ? 10.6 : 11.1), up); positions.push(e.x, e.y, e.z); });
      index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    });
    return this.finished(positions, index);
  }

  facade(i: number): TurboGeometry {
    const { half, top, depth } = TurboRoadTunnel.FACADE, shape = new this.three.Shape(), hole = new this.three.Path(), outline = this.outline(), s = this.line.points[i];
    shape.moveTo(-half, -3); shape.lineTo(half, -3); shape.lineTo(half, top - 5); shape.lineTo(half - 7, top); shape.lineTo(7 - half, top); shape.lineTo(-half, top - 5); shape.closePath();
    outline.forEach(([side, up], k) => { if (k) hole.lineTo(side, up); else hole.moveTo(side, up); }); hole.closePath(); shape.holes.push(hole);
    const geometry = new this.three.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
    return geometry.rotateY(Math.atan2(-s.n.z, s.n.x)).translate(s.p.x, s.p.y, s.p.z);
  }

  private outline(): number[][] {
    const { HALF, WALL, ARCH } = TurboRoadTunnel, points = [[HALF, -0.4], [HALF, WALL]];
    for (let k = 1; k < ARCH; k++) { const angle = Math.PI * k / ARCH; points.push([Math.cos(angle) * HALF, WALL + Math.sin(angle) * 5.2]); }
    return points.concat([[-HALF, WALL], [-HALF, -0.4]]);
  }

  private finished(positions: number[], index: number[]): TurboGeometry {
    const geometry = new this.three.BufferGeometry(); geometry.setAttribute("position", new this.three.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index); geometry.computeVertexNormals();
    return geometry;
  }
}
