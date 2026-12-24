type TurboShanghaiMerge = (geometries: TurboGeometry[]) => TurboGeometry | null;

class TurboLotBook {
  private readonly taken: number[][][] = [];

  static corners(x: number, z: number, yaw: number, wide: number, deep: number): number[][] {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [x + a * wide / 2 * c + b * deep / 2 * s, z - a * wide / 2 * s + b * deep / 2 * c]);
  }

  static outline(corners: number[][]): number[][] { return corners.flatMap(([x, z], k) => { const [nx, nz] = corners[(k + 1) % 4]; return [0, 0.25, 0.5, 0.75].map(t => [x + (nx - x) * t, z + (nz - z) * t]); }); }

  claim(corners: number[][]): boolean { if (this.taken.some(other => TurboLotBook.meet(corners, other))) return false; this.taken.push(corners); return true; }

  awayFrom(x: number, z: number): number { return this.taken.reduce((best, lot) => Math.hypot(lot[0][0] - x, lot[0][1] - z) > 90 ? best : Math.min(best, ...TurboLotBook.outline(lot).map(([px, pz]) => Math.hypot(px - x, pz - z))), 60); }

  private static meet(a: number[][], b: number[][]): boolean {
    return [a, b].every(shape => [0, 1].every(k => {
      const nx = shape[k + 1][1] - shape[k][1], nz = shape[k][0] - shape[k + 1][0], reach = (lot: number[][]) => lot.map(([x, z]) => x * nx + z * nz), [p, q] = [reach(a), reach(b)];
      return Math.max(...p) > Math.min(...q) && Math.max(...q) > Math.min(...p);
    }));
  }
}

class TurboFacadeRelief {
  static readonly GRID = { x: 0.5, y: 0.25, high: 20 };
  private readonly columns: number;
  private readonly rows: number;
  private readonly depths: Float32Array;

  constructor(shape: TurboGeometry, readonly wide: number) {
    const { x, y, high } = TurboFacadeRelief.GRID; this.columns = Math.ceil(wide / x) + 1; this.rows = Math.ceil(high / y) + 1; this.depths = new Float32Array(this.columns * this.rows).fill(-99);
    const spots = shape.attributes.position, order = shape.index, count = order ? order.count : spots.count, at = (k: number) => { const n = order ? order.getX(k) : k; return [spots.getX(n), spots.getY(n), spots.getZ(n)]; };
    for (let k = 0; k < count; k += 3) this.press(at(k), at(k + 1), at(k + 2));
  }

  private press(a: number[], b: number[], c: number[]): void {
    const { x: dx, y: dy } = TurboFacadeRelief.GRID, area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(area) < 1e-6) return;
    const column = (x: number) => (x + this.wide / 2) / dx, lowest = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) / dy)), highest = Math.min(this.rows - 1, Math.floor(Math.max(a[1], b[1], c[1]) / dy)), first = Math.max(0, Math.ceil(column(Math.min(a[0], b[0], c[0])))), last = Math.min(this.columns - 1, Math.floor(column(Math.max(a[0], b[0], c[0]))));
    for (let row = lowest; row <= highest; row++) for (let n = first; n <= last; n++) {
      const x = n * dx - this.wide / 2, y = row * dy, v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area, w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area; if (v < -0.001 || w < -0.001 || v + w > 1.001) continue;
      const slot = n * this.rows + row; this.depths[slot] = Math.max(this.depths[slot], a[2] + (b[2] - a[2]) * v + (c[2] - a[2]) * w);
    }
  }

  depthAt(x: number, y: number): number {
    const grid = TurboFacadeRelief.GRID, column = Math.round((x + this.wide / 2) / grid.x), row = Math.round(y / grid.y); return column < 0 || row < 0 || column >= this.columns || row >= this.rows ? -99 : this.depths[column * this.rows + row];
  }

  reach(x: number, low: number, high: number): { near: number; far: number } {
    const { x: dx, y: dy } = TurboFacadeRelief.GRID, all: number[] = []; for (let y = low; y <= high; y += dy) [-dx, 0, dx].forEach(aside => all.push(this.depthAt(x + aside, y)));
    return { near: Math.max(...all), far: Math.min(...all) };
  }
}

interface TurboBundFront { x: number; y: number; z: number; yaw: number; relief: TurboFacadeRelief }

class TurboShanghaiCity {
  static readonly BLOCK_M = 230;
  static readonly FRONT_M = 22;
  static readonly GAP_M = 1.6;
  static readonly CLEAR_M = 20;
  static readonly PUDONG = { x0: 1200, x1: 2260, z0: 1120, z1: 1480, every: 50 };
  private readonly model: TurboShanghaiModel;
  private readonly lots = new TurboLotBook();
  private readonly parts = new Map<string, TurboGeometry[]>();
  readonly skyline: TurboPudongSkyline;
  readonly fronts: TurboBundFront[] = [];

  constructor(private readonly three: ThreeModule, private readonly line: TurboCourseLine, private readonly land: TurboChinaLand, private readonly merge: TurboShanghaiMerge) {
    this.model = new TurboShanghaiModel(three); this.skyline = new TurboPudongSkyline(three, this.model);
  }

  raise(): TurboGeometry[] {
    this.bund(); this.pudong(); this.pearl();
    return [...this.parts.values()].map(group => this.merge(group)!);
  }

  private keep(x: number, z: number, geometry: TurboGeometry): void {
    const { BLOCK_M } = TurboShanghaiCity, key = Math.floor(x / BLOCK_M) + "," + Math.floor(z / BLOCK_M); this.parts.set(key, [...(this.parts.get(key) || []), geometry]);
  }

  private bund(): void {
    const maker = new TurboBundBuildings(this.three), first = this.line.indexAt(TurboChinaPlan.TUNNEL.to) + 14, lifted = this.line.indexAt(TurboChinaPlan.BRIDGE.from), last = this.line.count - 1, { FRONT_M } = TurboShanghaiCity;
    const front = maker.plans(), rear = maker.rowPlans(), sides: Array<[number, number, number]> = [[-1, first, last], [1, first, lifted + 40]];
    sides.forEach(([side, from, to], turn) => this.row(maker, front, side, from, to, FRONT_M, turn * 3));
    sides.forEach(([side, from, to]) => { this.row(maker, rear, side, from, to, FRONT_M + 33, 0); this.row(maker, rear, side, from, to, FRONT_M + 66, 1); });
  }

  private row(maker: TurboBundBuildings, plans: TurboBundPlan[], side: number, from: number, to: number, set: number, start: number): void {
    let order = start; const reliefs = new Map<TurboBundPlan, TurboFacadeRelief>();
    for (let i = from; i < to; i += 2) {
      const plan = plans[order % plans.length], spot = this.line.edgeAt(i, side * (set + plan.deep / 2), 0), road = this.line.points[i].p, yaw = Math.atan2(road.x - spot.x, road.z - spot.z);
      if (!this.settle(spot.x, spot.z, yaw, plan.wide, plan.deep)) continue;
      const shape = maker.build(plan), y = this.groundAt(spot.x, spot.z); if (set === TurboShanghaiCity.FRONT_M) { if (!reliefs.has(plan)) reliefs.set(plan, new TurboFacadeRelief(shape, plan.wide)); this.fronts.push({ x: spot.x, y, z: spot.z, yaw, relief: reliefs.get(plan)! }); }
      this.keep(spot.x, spot.z, shape.applyMatrix4(new this.three.Matrix4().makeRotationY(yaw).setPosition(spot.x, y, spot.z))); order++;
    }
  }

  private groundAt(x: number, z: number): number { return this.land.heightAt(x, z) - 0.4; }

  private settle(x: number, z: number, yaw: number, wide: number, deep: number): boolean {
    const { GAP_M, CLEAR_M } = TurboShanghaiCity, edge = TurboLotBook.outline(TurboLotBook.corners(x, z, yaw, wide, deep));
    return !this.line.near(x, z, CLEAR_M + 4) && !edge.some(([px, pz]) => this.line.near(px, pz, CLEAR_M) || TurboChinaLand.intoRiver(px, pz) > -16) && this.lots.claim(TurboLotBook.corners(x, z, yaw, wide + GAP_M, deep + GAP_M));
  }

  private pudong(): void {
    const { x0, x1, z0, z1, every } = TurboShanghaiCity.PUDONG, { PEARL } = TurboChinaPlan, { STARS } = TurboPudongSkyline;
    STARS.forEach(([kind, x, z]) => this.keep(x, z, this.skyline.raise(kind, x, z, this.groundAt(x, z))));
    for (let x = x0; x < x1; x += every) for (let z = z0; z < z1; z += every) {
      const px = x + TurboRandom.between(-7, 7), pz = z + TurboRandom.between(-7, 7), wide = TurboRandom.between(24, 37), tall = Math.random() < 0.14 ? TurboRandom.between(170, 225) : TurboRandom.between(48, 140);
      if (this.line.near(px, pz, 60) || this.hidesPearl(px - PEARL.x, pz - PEARL.z) || TurboChinaLand.intoRiver(px, pz) > -34 || STARS.some(([, sx, sz]) => Math.hypot(sx - px, sz - pz) < 52)) continue;
      this.keep(px, pz, this.skyline.tower(px, pz, this.groundAt(px, pz), wide, wide * TurboRandom.between(0.8, 1.15), tall, TurboRandom.between(-0.3, 0.3)));
    }
  }

  private hidesPearl(x: number, z: number): boolean { return Math.hypot(x, z) < 88 || (z > -40 && Math.abs(x) < 110); }

  private pearl(): void {
    const { x, z } = TurboChinaPlan.PEARL; this.keep(x, z, new TurboPearlTower(this.three, this.model).body().translate(x, this.groundAt(x, z), z)); this.skyline.lights.push({ x, wide: 30, tall: 190, hex: 0xFF6AC0 }, { x, wide: 9, tall: 296, hex: 0xE0A0FF });
  }

  facadeAway(x: number, z: number): number { return this.lots.awayFrom(x, z); }

  boat(): TurboGeometry { return new TurboRiverBoat(this.model, this.three).body(); }
}

class TurboNightStreets implements TurboLandGrid {
  static readonly LIGHT = [1, 0.8, 0.6];
  static readonly TILE_M = 7;
  readonly frame: TurboLandFrame;
  readonly cell: number;
  readonly columns: number;
  readonly rows: number;

  constructor(private readonly land: TurboChinaLand, private readonly city: TurboShanghaiCity, private readonly line: TurboCourseLine) { this.frame = land.frame; this.cell = land.cell; this.columns = land.columns; this.rows = land.rows; }

  valueAt(column: number, row: number): number { return this.land.valueAt(column, row); }

  paintAt(x: number, z: number): number[] {
    const road = this.line.nearestDistance(x, z, 60), power = 0.1 + 0.3 * Math.exp(-Math.max(0, road - 10) / 16) + 0.5 * Math.exp(-this.city.facadeAway(x, z) / 9);
    return TurboNightStreets.LIGHT.map(value => value * power);
  }

  openAt(x: number, z: number): boolean { return this.land.openAt(x, z) || !this.land.isStreet(x, z); }
}

class TurboRiverQuay {
  static readonly STEP_M = 4;
  static readonly LAMP_STEPS = 4;
  static readonly WALK = { out: 3.5, back: 13, y: 0.26 };
  readonly lamps: TurboPoint[] = [];
  private readonly runs: Array<Array<{ x: number; z: number; nx: number; nz: number }>> = [];

  constructor(private readonly three: ThreeModule, private readonly line: TurboCourseLine) {
    const { STEP_M } = TurboRiverQuay, shore = TurboChinaPlan.SHORE, { RIVER } = TurboChinaPlan, path = shore.flatMap(([x, z], k) => { const [nx, nz] = shore[(k + 1) % shore.length], count = Math.max(1, Math.round(Math.hypot(nx - x, nz - z) / STEP_M)); return Array.from({ length: count }, (_, n) => [x + (nx - x) * n / count, z + (nz - z) * n / count]); });
    const at = (k: number) => path[(k + path.length) % path.length], smooth = path.map((_, k) => [0, 1].map(axis => [-3, -2, -1, 0, 1, 2, 3].reduce((sum, n) => sum + at(k + n)[axis], 0) / 7));
    let run: Array<{ x: number; z: number; nx: number; nz: number }> = [];
    smooth.forEach(([x, z], k) => {
      const [ax, az] = smooth[(k + smooth.length - 1) % smooth.length], [bx, bz] = smooth[(k + 1) % smooth.length], long = Math.hypot(bx - ax, bz - az) || 1; let nx = (bz - az) / long, nz = -(bx - ax) / long;
      if (TurboChinaLand.intoRiver(x + nx * 5, z + nz * 5) < TurboChinaLand.intoRiver(x - nx * 5, z - nz * 5)) { nx = -nx; nz = -nz; }
      const open = z > RIVER.z + 14 && x < RIVER.right - 4 && z < RIVER.down - 4 && !this.line.near(x, z, 16); if (open) run.push({ x, z, nx, nz }); if ((!open || k === smooth.length - 1) && run.length) { if (run.length > 4) this.runs.push(run); run = []; }
    });
  }

  walk(): TurboGeometry[] { const { out, back, y } = TurboRiverQuay.WALK, top = TurboChinaPlan.SOUTH + y; return this.runs.map(run => this.sheet(run, [[-back, top - 0.5, 0], [-back + 0.4, top, 0.02], [out, top, 1]], 5)); }

  wall(): TurboGeometry[] { const { out, y } = TurboRiverQuay.WALK, top = TurboChinaPlan.SOUTH + y; return this.runs.map(run => this.sheet(run, [[out, top, 1], [out + 0.5, TurboChinaPlan.WATER - 0.6, 0]], 4)); }

  rail(): TurboGeometry[] { const { out, y } = TurboRiverQuay.WALK, top = TurboChinaPlan.SOUTH + y; return this.runs.map(run => this.sheet(run, [[out - 0.4, top, 0], [out - 0.4, top + 1.1, 1]], 3)); }

  light(): void { const { out, y } = TurboRiverQuay.WALK, { LAMP_STEPS } = TurboRiverQuay; this.runs.forEach(run => run.forEach(({ x, z, nx, nz }, k) => { if (k % LAMP_STEPS === 0) this.lamps.push(new this.three.Vector3(x + nx * (out - 1.2), TurboChinaPlan.SOUTH + y, z + nz * (out - 1.2))); })); }

  trees(): TurboPoint[] { const { back } = TurboRiverQuay.WALK; return this.runs.flatMap(run => run.filter((_, k) => k % 3 === 1).map(({ x, z, nx, nz }) => new this.three.Vector3(x - nx * (back - 3), TurboChinaPlan.SOUTH, z - nz * (back - 3)))).filter(({ x, z }) => !this.line.near(x, z, 15)); }

  private sheet(run: Array<{ x: number; z: number; nx: number; nz: number }>, profile: number[][], tile: number): TurboGeometry {
    const spots: number[] = [], uvs: number[] = [], index: number[] = [], wide = profile.length; let gone = 0;
    run.forEach(({ x, z, nx, nz }, k) => {
      if (k) gone += Math.hypot(x - run[k - 1].x, z - run[k - 1].z);
      profile.forEach(([off, y, v]) => { spots.push(x + nx * off, y, z + nz * off); uvs.push(v * (profile.length > 2 ? 3 : 1), gone / tile); });
      if (k) for (let n = 0; n < wide - 1; n++) { const a = (k - 1) * wide + n, b = a + wide; index.push(a, b, a + 1, a + 1, b, b + 1); }
    });
    const sheet = new this.three.BufferGeometry(); sheet.setAttribute("position", new this.three.Float32BufferAttribute(spots, 3)); sheet.setAttribute("uv", new this.three.Float32BufferAttribute(uvs, 2)); sheet.setIndex(index); sheet.computeVertexNormals();
    return sheet;
  }
}
