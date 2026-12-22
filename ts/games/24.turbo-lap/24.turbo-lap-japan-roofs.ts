type TurboModelSpot = readonly [number, number, number];

interface TurboRoofCells { roof: number; face: number; edge: number; under: number; gold: number }

interface TurboRoofSide { along: TurboModelSpot; out: TurboModelSpot; half: number; deep: number }

class TurboPictureModel {
  static readonly INSET = 0.012;
  private readonly spots: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];

  constructor(protected readonly three: ThreeModule, private readonly columns: number, private readonly rows: number) {}

  quad(a: TurboModelSpot, b: TurboModelSpot, c: TurboModelSpot, d: TurboModelSpot, cell: number, tint = 1, from: readonly [number, number] = [0, 0], to: readonly [number, number] = [1, 1]): void {
    const corners: Array<[TurboModelSpot, number, number]> = [[a, from[0], from[1]], [b, to[0], from[1]], [c, to[0], to[1]], [d, from[0], to[1]]];
    [0, 1, 2, 0, 2, 3].forEach(k => this.corner(cell, tint, ...corners[k]));
  }

  corner(cell: number, tint: number, spot: TurboModelSpot, u: number, v: number): void {
    const { INSET } = TurboPictureModel, fit = (value: number) => INSET + Math.max(0, Math.min(1, value)) * (1 - INSET * 2);
    this.spots.push(...spot); this.colors.push(tint, tint, tint);
    this.uvs.push((cell % this.columns + fit(u)) / this.columns, 1 - (Math.floor(cell / this.columns) + 1 - fit(v)) / this.rows);
  }

  wall(a: TurboModelSpot, b: TurboModelSpot, c: TurboModelSpot, d: TurboModelSpot, cell: number, across: number, up: number, tint = 1): void {
    const at = (u: number, v: number): TurboModelSpot => { const mix = (k: number) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v; return [mix(0), mix(1), mix(2)]; };
    for (let x = 0; x < across; x++) for (let y = 0; y < up; y++) this.quad(at(x / across, y / up), at((x + 1) / across, y / up), at((x + 1) / across, (y + 1) / up), at(x / across, (y + 1) / up), cell, tint);
  }

  block(w: number, h: number, d: number, x: number, y: number, z: number, side: number, top = side, tint = 1, across = 1, up = 1): void {
    const a = w / 2, b = d / 2, deep = Math.max(1, Math.round(across * d / w)), low = y, high = y + h;
    this.wall([x - a, low, z + b], [x + a, low, z + b], [x + a, high, z + b], [x - a, high, z + b], side, across, up, tint);
    this.wall([x + a, low, z - b], [x - a, low, z - b], [x - a, high, z - b], [x + a, high, z - b], side, across, up, tint * 0.9);
    this.wall([x + a, low, z + b], [x + a, low, z - b], [x + a, high, z - b], [x + a, high, z + b], side, deep, up, tint * 0.94);
    this.wall([x - a, low, z - b], [x - a, low, z + b], [x - a, high, z + b], [x - a, high, z - b], side, deep, up, tint * 0.94);
    this.quad([x - a, high, z + b], [x + a, high, z + b], [x + a, high, z - b], [x - a, high, z - b], top, tint); this.quad([x - a, low, z - b], [x + a, low, z - b], [x + a, low, z + b], [x - a, low, z + b], top, tint * 0.7);
  }

  beam(from: TurboModelSpot, to: TurboModelSpot, thick: number, cell: number, tint = 1): void {
    const a = new this.three.Vector3(...from), b = new this.three.Vector3(...to), way = b.clone().sub(a).normalize(), aside = new this.three.Vector3(Math.abs(way.y) > 0.9 ? 1 : 0, Math.abs(way.y) > 0.9 ? 0 : 1, 0).cross(way).normalize(), up = way.clone().cross(aside).normalize();
    const at = (end: Three<"Vector3">, p: number, q: number): TurboModelSpot => { const v = end.clone().addScaledVector(aside, p * thick / 2).addScaledVector(up, q * thick / 2); return [v.x, v.y, v.z]; };
    [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]].forEach(([p, q, r, s]) => this.quad(at(a, p, q), at(b, p, q), at(b, r, s), at(a, r, s), cell, tint * (q + s > 0 ? 1 : 0.78)));
  }

  take(matrix: Three<"Matrix4">): TurboGeometry {
    const geometry = new this.three.BufferGeometry(), put = (name: string, list: number[], size: number) => { geometry.setAttribute(name, new this.three.Float32BufferAttribute(list, size)); list.length = 0; };
    put("position", this.spots, 3); put("uv", this.uvs, 2); put("color", this.colors, 3); geometry.computeVertexNormals();
    return geometry.applyMatrix4(matrix);
  }
}

class TurboRoofModel extends TurboPictureModel {
  static readonly EAVE_PARTS = 6;
  static readonly SLOPE_PARTS = 6;

  constructor(three: ThreeModule, columns: number, rows: number, private readonly cells: TurboRoofCells) { super(three, columns, rows); }

  static sides(half: number, deep: number): TurboRoofSide[] {
    return [{ along: [1, 0, 0], out: [0, 0, 1], half, deep }, { along: [0, 0, -1], out: [1, 0, 0], half: deep, deep: half }, { along: [-1, 0, 0], out: [0, 0, -1], half, deep }, { along: [0, 0, 1], out: [-1, 0, 0], half: deep, deep: half }];
  }

  private place(side: TurboRoofSide, along: number, out: number, y: number): TurboModelSpot { return [side.along[0] * along + side.out[0] * out, y, side.along[2] * along + side.out[2] * out]; }

  walls(half: number, deep: number, y: number, tall: number, cell: number, bay: number, tint = 1): void {
    TurboRoofModel.sides(half, deep).forEach(side => this.wall(this.place(side, -side.half, side.deep, y), this.place(side, side.half, side.deep, y), this.place(side, side.half, side.deep, y + tall), this.place(side, -side.half, side.deep, y + tall), cell, Math.max(1, Math.round(side.half * 2 / bay)), 1, tint));
  }

  skirt(half: number, deep: number, out: number, y: number, topHalf: number, topDeep: number, rise: number, curl: number, thick: number): void {
    const { roof, edge, under } = this.cells, parts = TurboRoofModel.EAVE_PARTS, tops = TurboRoofModel.sides(topHalf, topDeep);
    TurboRoofModel.sides(half, deep).forEach((side, k) => {
      const row = (t: number, q: number, drop = 0) => { const top = tops[k], lift = curl * Math.pow(Math.abs(t), 3.4) * (1 - q) ** 2; return this.place(side, t * ((side.half + out) * (1 - q) + top.half * q), (side.deep + out) * (1 - q) + top.deep * q, y + rise * q - rise * 0.5 * q * (1 - q) + lift - drop); };
      for (let n = 0; n < parts; n++) {
        const a = n / parts * 2 - 1, b = (n + 1) / parts * 2 - 1;
        this.quad(row(a, 0), row(b, 0), row(b, 0.5), row(a, 0.5), roof, 0.92, [0, 0], [1, 0.5]); this.quad(row(a, 0.5), row(b, 0.5), row(b, 1), row(a, 1), roof, 1.05, [0, 0.5], [1, 1]);
        this.quad(row(a, 0, thick), row(b, 0, thick), row(b, 0), row(a, 0), edge, 1); this.quad(this.place(side, a * side.half, side.deep, y - thick * 0.6), this.place(side, b * side.half, side.deep, y - thick * 0.6), row(b, 0, thick), row(a, 0, thick), under, 0.95);
      }
      const corner = (t: number) => [row(t, 0), row(t, 0.5), row(t, 1)]; corner(1).slice(1).forEach((spot, n) => this.beam(corner(1)[n], spot, thick * 0.8, roof, 1.15));
    });
  }

  gable(which: number, half: number, tall: number, middle: number, y: number, front: number, back: number, thick: number): void {
    const { roof, face, edge, gold } = this.cells, side = TurboRoofModel.sides(1, 1)[which], parts = TurboRoofModel.SLOPE_PARTS, inner = front - thick * 1.3, height = (s: number) => tall * Math.pow(1 - s, 1.28) + thick * 0.7 * Math.pow(s, 5);
    [-1, 1].forEach(hand => {
      for (let k = 0; k < parts; k++) {
        const a = k / parts, b = (k + 1) / parts, at = (s: number, out: number, drop = 0) => this.place(side, middle + hand * half * s, out, y + height(s) - drop), low = (s: number) => this.place(side, middle + hand * half * s, inner, y - thick * 0.4), shade = hand > 0 ? 1.02 : 0.9;
        this.quad(at(b, front), at(b, back), at(a, back), at(a, front), roof, shade, [0, 1 - b], [1, 1 - a]);
        this.quad(at(b, front, thick), at(a, front, thick), at(a, front), at(b, front), edge, 1.05); this.quad(at(b, front, thick), at(a, front, thick), at(a, inner, thick), at(b, inner, thick), this.cells.under, 0.8);
        const u = (s: number) => 0.5 + hand * s * 0.5, v = (s: number) => Math.min(1, height(s) / tall);
        ([[low(b), u(b), 0], [low(a), u(a), 0], [at(a, inner), u(a), v(a)], [low(b), u(b), 0], [at(a, inner), u(a), v(a)], [at(b, inner), u(b), v(b)]] as Array<[TurboModelSpot, number, number]>).forEach(([spot, s, t]) => this.corner(face, 1, spot, s, t));
      }
    });
    const ridge = (out: number) => this.place(side, middle, out, y + tall + thick * 0.35); this.beam(ridge(front + thick * 0.2), ridge(back), thick * 1.2, roof, 1.2);
    this.beam(this.place(side, middle, front + thick * 0.5, y + tall - thick), this.place(side, middle, front + thick * 0.5, y + tall + thick * 2.4), thick * 1.1, gold);
  }
}
