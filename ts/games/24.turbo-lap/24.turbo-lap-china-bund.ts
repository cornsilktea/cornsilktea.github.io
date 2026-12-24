interface TurboBundPlan { wide: number; deep: number; draw: (model: TurboShanghaiModel) => void; }

class TurboBundBuildings {
  static readonly TRIM = 0xEFC07C;
  static readonly STONE = 0xF6D7A4;
  static readonly BASE_M = 5.6;
  static readonly SHADE = { front: 0.92, side: 0.6, back: 0.42, top: 0.13 };
  private readonly model: TurboShanghaiModel;

  constructor(private readonly three: ThreeModule) { this.model = new TurboShanghaiModel(three); }

  plans(): TurboBundPlan[] {
    return [
      { wide: 40, deep: 28, draw: m => this.bank(m) },
      { wide: 32, deep: 26, draw: m => this.clockHouse(m) },
      { wide: 27, deep: 27, draw: m => this.copperHotel(m) },
      { wide: 32, deep: 24, draw: m => this.brickHotel(m) },
      { wide: 25, deep: 27, draw: m => this.easternDeco(m) },
      { wide: 34, deep: 25, draw: m => this.pediment(m) },
      { wide: 28, deep: 26, draw: m => this.roundCorner(m) },
      { wide: 26, deep: 25, draw: m => this.stepped(m) }
    ];
  }

  rowPlans(): TurboBundPlan[] { return [[30, 24, 24], [32, 24, 32], [27, 24, 40]].map(([wide, deep, tall], k) => ({ wide, deep, draw: m => this.plainBlock(m, wide, deep, tall, k) })); }

  build(plan: TurboBundPlan): TurboGeometry {
    this.model.uplight = 0.55; plan.draw(this.model); const geometry = this.model.take(new this.three.Matrix4()), { normal, color } = geometry.attributes, { SHADE } = TurboBundBuildings;
    for (let k = 0; k < normal.count; k++) { const nx = Math.abs(normal.getX(k)), ny = normal.getY(k), nz = normal.getZ(k), light = ny > 0.75 ? SHADE.top : nx * nx * SHADE.side + nz * nz * (nz > 0 ? SHADE.front : SHADE.back) + ny * ny * SHADE.side; color.setXYZ(k, color.getX(k) * light, color.getY(k) * light, color.getZ(k) * light); }
    return geometry;
  }

  private cornice(m: TurboShanghaiModel, w: number, d: number, y: number, z = 0, out = 0.9): void { m.slab(w + out * 2, 0.55, d + out * 2, 0, y, z, TurboBundBuildings.TRIM, 1.25); m.slab(w + out, 0.4, d + out, 0, y - 0.4, z, 0x7A4E24); }

  private balustrade(m: TurboShanghaiModel, w: number, d: number, y: number, z = 0): void {
    const { TRIM } = TurboBundBuildings; m.slab(w, 0.22, 0.5, 0, y + 1, z + d / 2 - 0.3, TRIM, 1.2); m.slab(0.5, 0.22, d, w / 2 - 0.3, y + 1, z, TRIM, 1.1); m.slab(0.5, 0.22, d, -w / 2 + 0.3, y + 1, z, TRIM, 1.1);
    const posts = Math.round(w / 3.4); for (let k = 0; k <= posts; k++) m.slab(0.6, 1.3, 0.6, -w / 2 + 0.3 + k * (w - 0.6) / posts, y, z + d / 2 - 0.3, TRIM, 1.05);
  }

  private body(m: TurboShanghaiModel, w: number, d: number, floors: number[][], front: number[]): number {
    const { CELL } = TurboShanghaiFacades, { STONE, BASE_M } = TurboBundBuildings; let y = BASE_M;
    m.wrap(w + 0.7, BASE_M, d + 0.7, 0, 0, 0, front[0], CELL.arcade, STONE, BASE_M); m.slab(w + 1.5, 0.4, d + 1.5, 0, BASE_M - 0.1, 0, TurboBundBuildings.TRIM, 1.15);
    floors.forEach(([tall, unit], k) => { m.wrap(w, tall, d, 0, y, 0, front[k + 1], front[k + 1] === CELL.giant ? CELL.windows : front[k + 1], STONE, unit); y += tall; });
    m.lid(w, d, 0, y, 0);
    return y;
  }

  private columns(m: TurboShanghaiModel, count: number, span: number, y: number, tall: number, z: number, r = 0.72): void {
    const { TRIM, STONE } = TurboBundBuildings;
    for (let k = 0; k < count; k++) { const x = -span / 2 + k * span / (count - 1); m.post(r, r * 0.84, tall - 1.4, x, y + 0.6, z, 0xE8BE82, 9, 0.95); m.slab(r * 2.7, 0.6, r * 2.7, x, y, z, TRIM); m.slab(r * 2.8, 0.8, r * 2.8, x, y + tall - 0.8, z, TRIM, 1.2); }
  }

  private gable(m: TurboShanghaiModel, w: number, tall: number, deep: number, y: number, z: number): void {
    const shape = new this.three.Shape([[-w / 2, 0], [w / 2, 0], [0, tall]].map(([a, b]) => new this.three.Vector2(a, b))); m.solid(new this.three.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false }).translate(0, y, z - deep), TurboBundBuildings.STONE, 1.05);
    [-1, 1].forEach(side => m.bar([side * (w / 2 + 0.5), y + 0.1, z + 0.1], [0, y + tall + 0.4, z + 0.1], 0.36, TurboBundBuildings.TRIM, 1.2)); m.slab(w + 1.4, 0.5, 1, 0, y - 0.3, z, TurboBundBuildings.TRIM, 1.2);
  }

  private cupola(m: TurboShanghaiModel, x: number, y: number, z: number, r: number, hex: number): void {
    m.post(r * 1.15, r * 1.15, 0.6, x, y, z, TurboBundBuildings.TRIM, 10, 1.1); for (let k = 0; k < 6; k++) m.post(r * 0.13, r * 0.13, r * 1.9, x + Math.sin(k * Math.PI / 3) * r * 0.85, y + 0.6, z + Math.cos(k * Math.PI / 3) * r * 0.85, TurboBundBuildings.STONE, 5, 1.2);
    m.post(r * 0.55, r * 0.55, r * 1.9, x, y + 0.6, z, 0xFFC87A, 8, 1.5, true); m.post(r * 1.15, r * 1.15, 0.5, x, y + 0.6 + r * 1.9, z, TurboBundBuildings.TRIM, 10, 1.1); m.dome(r, r * 1.1, x, y + 1.1 + r * 1.9, z, hex, 1.2); m.post(0.2, 0.05, r * 1.3, x, y + 1 + r * 3, z, 0xFFE9BC, 5, 1.2, true);
  }

  private bank(m: TurboShanghaiModel): void {
    const { CELL } = TurboShanghaiFacades, { STONE, TRIM } = TurboBundBuildings, y = this.body(m, 40, 27, [[10.4, 10.4], [6.6, 13.2]], [CELL.arcade, CELL.giant, CELL.windows]);
    m.wrap(19, 16, 1.6, 0, 0, 13.6, CELL.giant, CELL.side, STONE, 16); this.columns(m, 6, 16.5, 5.6, 10.6, 15.6, 0.8); m.slab(20, 1.1, 5, 0, 16.2, 14.6, TRIM, 1.2); m.wrap(20, 5.6, 4, 0, 0, 14.6, CELL.arcade, CELL.arcade, STONE, 5.6);
    this.cornice(m, 40, 27, y); this.balustrade(m, 40, 27, y + 0.5);
    m.slab(17, 3, 17, 0, y, 1, STONE); m.loft([TurboShanghaiModel.ring(16, 7.4, y + 3, 0, 1), TurboShanghaiModel.ring(16, 7.4, y + 8.6, 0, 1)], CELL.giant, STONE, 4); m.post(8.2, 8.2, 0.8, 0, y + 8.6, 1, TRIM, 16, 1.2); m.dome(7.5, 6.8, 0, y + 9.4, 1, 0xFFDFA6, 1.25);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.2; m.bar([Math.sin(a) * 7.4, y + 10, 1 + Math.cos(a) * 7.4], [Math.sin(a) * 4.6, y + 15, 1 + Math.cos(a) * 4.6], 0.16, 0xFFF4D6, 1.1); } this.cupola(m, 0, y + 15.6, 1, 1.5, 0xFFDFA6);
  }

  private clockHouse(m: TurboShanghaiModel): void {
    const { CELL } = TurboShanghaiFacades, { STONE, TRIM } = TurboBundBuildings, y = this.body(m, 32, 25, [[9.9, 9.9], [13.2, 13.2]], [CELL.arcade, CELL.giant, CELL.windows]);
    this.columns(m, 4, 11, 0.2, 7.6, 14.4, 0.7); m.slab(14, 1, 4.4, 0, 7.8, 13.8, TRIM, 1.2); this.cornice(m, 32, 25, y); this.balustrade(m, 32, 25, y + 0.5);
    m.wrap(13, 9.9, 13, 0, y, 4, CELL.deco, CELL.deco, STONE, 13.2); m.slab(14.4, 0.7, 14.4, 0, y + 9.9, 4, TRIM, 1.2); m.wrap(10.6, 9.4, 10.6, 0, y + 10.6, 4, CELL.plain, CELL.plain, 0xD8A25C, 9.4); [[0, 5.45], [Math.PI / 2, 5.45], [-Math.PI / 2, 5.45], [Math.PI, 5.45]].forEach(([yaw, out]) => this.clock(m, yaw, out, y + 15.3, 4));
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => { m.slab(1.6, 11.4, 1.6, a * 5, y + 10.6, 4 + b * 5, STONE, 1.1); m.post(0.9, 0.05, 2.6, a * 5, y + 22, 4 + b * 5, TRIM, 4, 1.2); });
    m.slab(12, 0.7, 12, 0, y + 20, 4, TRIM, 1.2); m.wrap(7.6, 5, 7.6, 0, y + 20.7, 4, CELL.giant, CELL.giant, STONE, 5, 1.9); m.slab(8.6, 0.6, 8.6, 0, y + 25.7, 4, TRIM, 1.2); m.loft([TurboShanghaiModel.square(7.4, 7.4, y + 26.3, 0, 4), TurboShanghaiModel.square(3, 3, y + 30.3, 0, 4)], CELL.copper, 0xFFFFFF); m.post(0.6, 0.1, 9, 0, y + 30.3, 4, 0xFFE9BC, 6, 1.3, true);
  }

  private clock(m: TurboShanghaiModel, yaw: number, out: number, y: number, z: number): void {
    const { three } = this, put = (geometry: TurboGeometry, lift: number, hex: number, glow: number) => m.solid(geometry.translate(0, 0, out + lift).rotateY(yaw).translate(0, y, z), hex, glow, true);
    put(new three.CircleGeometry(3.7, 24), 0, 0x6A4420, 1); put(new three.CircleGeometry(3.3, 24), 0.05, 0xFFF6DC, 1.35); for (let k = 0; k < 12; k++) put(new three.PlaneGeometry(0.22, k % 3 ? 0.5 : 0.95).translate(0, 2.65, 0).rotateZ(-k * Math.PI / 6), 0.1, 0x2A1A0C, 1);
    put(new three.PlaneGeometry(0.34, 2).translate(0, 0.8, 0).rotateZ(0.9), 0.12, 0x2A1A0C, 1); put(new three.PlaneGeometry(0.24, 2.9).translate(0, 1.2, 0).rotateZ(-1.05), 0.14, 0x2A1A0C, 1);
  }

  private copperHotel(m: TurboShanghaiModel): void {
    const { CELL } = TurboShanghaiFacades, { STONE, TRIM } = TurboBundBuildings, y = this.body(m, 27, 26, [[26.4, 13.2]], [CELL.arcade, CELL.deco]); this.cornice(m, 27, 26, y, 0, 0.5);
    m.wrap(20, 6.6, 18, 0, y, 3, CELL.deco, CELL.deco, STONE, 13.2); m.slab(21, 0.6, 19, 0, y + 6.6, 3, TRIM, 1.25); [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([a, b]) => { m.slab(3, 8.6, 3, a * 9, y, 3 + b * 8, STONE, 1.1); m.post(1.9, 0.1, 3, a * 9, y + 8.6, 3 + b * 8, 0x7FE0B8, 4, 1.2); });
    m.loft([TurboShanghaiModel.square(15.5, 14, y + 7.2, 0, 3), TurboShanghaiModel.square(8.4, 7.4, y + 17, 0, 3), TurboShanghaiModel.square(2.2, 2, y + 25, 0, 3)], CELL.copper, 0xF0FFF6); m.post(0.35, 0.06, 5, 0, y + 25, 3, 0xD8FFE8, 5, 1.3, true); m.slab(3.4, 4, 0.8, 0, y + 7.4, 9.8, STONE, 1.2); m.slab(1.8, 2.6, 0.2, 0, y + 7.9, 10.3, 0xFFD890, 1.5, true);
  }

  private brickHotel(m: TurboShanghaiModel): void {
    const { CELL } = TurboShanghaiFacades, { TRIM } = TurboBundBuildings, y = this.body(m, 32, 23, [[16.5, 13.2]], [CELL.arcade, CELL.brick]); this.cornice(m, 32, 23, y); this.balustrade(m, 32, 23, y + 0.5);
    [-1, 1].forEach(side => { m.loft([TurboShanghaiModel.ring(8, 3.1, 5.6, side * 15.4, 11), TurboShanghaiModel.ring(8, 3.1, y + 3.4, side * 15.4, 11)], CELL.brick, 0xFFFFFF, 2); m.post(3.6, 3.6, 0.6, side * 15.4, y + 3.4, 11, TRIM, 8, 1.2); this.cupola(m, side * 15.4, y + 4, 11, 2.3, 0xE8885A); });
    this.gable(m, 11, 4.4, 1.4, y + 0.6, 12.4); m.solid(new this.three.CircleGeometry(1.1, 16).translate(0, y + 2.2, 12.5), 0xFFE2A0, 1.5, true); [-8, 0, 8].forEach(x => { m.slab(4.6, 0.35, 1.5, x, 12.2, 12, TRIM, 1.1); m.slab(4.6, 0.9, 0.12, x, 12.5, 12.7, 0x5A3218); });
  }

  private easternDeco(m: TurboShanghaiModel): void {
    const { CELL } = TurboShanghaiFacades, { STONE, TRIM } = TurboBundBuildings, y = this.body(m, 25, 26, [[29.7, 13.2]], [CELL.arcade, CELL.deco]); this.cornice(m, 25, 26, y, 0, 0.5); m.wrap(18, 8, 18, 0, y, 2, CELL.deco, CELL.deco, STONE, 13.2);
    const eave = (y0: number, w: number, tall: number, top: number) => { m.loft([TurboShanghaiModel.square(w * 0.78, w * 0.78, y0 - 1.1, 0, 2), TurboShanghaiModel.square(w, w, y0, 0, 2)], CELL.plain, 0xC47A34); m.loft([[w, 0], [w * 0.78, 0.26], [w * 0.58, 0.58], [top, 1]].map(([size, up]) => TurboShanghaiModel.square(size, size, y0 + up * tall, 0, 2)), CELL.copper, 0x9FD8FF); };
    eave(y + 9, 23.5, 6, 6); m.slab(6.6, 0.8, 6.6, 0, y + 14.8, 2, TRIM, 1.25); m.post(0.5, 0.1, 6, 0, y + 15.6, 2, 0xFFE9BC, 6, 1.3, true); [-1, 1].forEach(side => m.slab(1.1, y - 5, 1, side * 5, 5.6, 13.2, STONE, 1.2)); m.slab(9, 1, 2.4, 0, 5.2, 13.8, TRIM, 1.2);
  }

  private pediment(m: TurboShanghaiModel): void {
    const { CELL } = TurboShanghaiFacades, { STONE, TRIM } = TurboBundBuildings, y = this.body(m, 34, 23, [[13.2, 13.2]], [CELL.arcade, CELL.windows]); this.cornice(m, 34, 23, y); this.balustrade(m, 34, 23, y + 0.5);
    m.wrap(21, 5.6, 4, 0, 0, 13, CELL.arcade, CELL.arcade, STONE, 5.6); this.columns(m, 6, 18.4, 5.6, 12.4, 14, 0.85); m.slab(21, 1.3, 4.6, 0, 18, 13, TRIM, 1.2); this.gable(m, 20.6, 4.8, 3.6, 19.3, 15); [-13, 13].forEach(x => this.cupola(m, x, y + 1, 7, 1.9, 0xFFDFA6)); m.slab(3, 0.5, 3, 0, y, 0, STONE);
  }

  private roundCorner(m: TurboShanghaiModel): void {
    const { CELL } = TurboShanghaiFacades, { STONE, BASE_M, TRIM } = TurboBundBuildings, plan = (grow: number, y: number) => { const curve = Array.from({ length: 7 }, (_, k) => { const a = k * Math.PI / 12; return [3 + Math.sin(a) * (11 + grow), y, 1 + Math.cos(a) * (12 + grow)]; }); return [[-14 - grow, y, 13 + grow], ...curve, [14 + grow, y, -12.5], [-14 - grow, y, -12.5]]; };
    m.loft([plan(0.4, 0), plan(0.4, BASE_M)], CELL.arcade, STONE); m.loft([plan(0, BASE_M), plan(0, 18.8), plan(0, 32)], CELL.windows, STONE); [BASE_M, 18.8, 32].forEach(y => { m.loft([plan(1, y), plan(1, y + 0.6)], CELL.plain, 0xFFE2AC); m.loft([plan(0.1, y - 0.5), plan(1, y)], CELL.plain, 0x7A4E24); }); m.lid(27, 25, 0, 32.55, 0);
    m.loft([TurboShanghaiModel.ring(12, 5, 32.6, 6, 5), TurboShanghaiModel.ring(12, 5, 37.6, 6, 5)], CELL.giant, STONE, 3); m.post(5.6, 5.6, 0.6, 6, 37.6, 5, TRIM, 12, 1.2); m.dome(5, 5.4, 6, 38.2, 5, 0x8FE8C4, 1.15); this.cupola(m, 6, 43, 5, 1.1, 0x8FE8C4);
  }

  private stepped(m: TurboShanghaiModel): void {
    const { CELL } = TurboShanghaiFacades, { STONE, TRIM } = TurboBundBuildings, y = this.body(m, 26, 24, [[19.8, 13.2]], [CELL.arcade, CELL.deco]); this.cornice(m, 26, 24, y, 0, 0.5);
    [[19, 18, 6.6], [13, 13, 6.6], [7.5, 8, 5]].reduce((up, [w, d, tall]) => { m.wrap(w, tall, d, 0, up, 2, CELL.deco, CELL.deco, STONE, 13.2); m.slab(w + 0.8, 0.5, d + 0.8, 0, up + tall, 2, TRIM, 1.25); return up + tall + 0.4; }, y); [-1, 1].forEach(side => m.slab(1.4, y + 3 - 5.6, 1.4, side * 4.4, 5.6, 12.2, STONE, 1.2)); m.post(0.4, 0.08, 9, 0, y + 19, 2, 0xFFE9BC, 5, 1.3, true);
  }

  private plainBlock(m: TurboShanghaiModel, w: number, d: number, tall: number, kind: number): void {
    const { CELL } = TurboShanghaiFacades, cell = [CELL.brick, CELL.flats, CELL.windows][kind], { STONE } = TurboBundBuildings; m.wrap(w, 4.4, d, 0, 0, 0, CELL.shops, CELL.shops, 0xFFFFFF, 4.4); m.wrap(w, tall - 4.4, d, 0, 4.4, 0, cell, cell, STONE, 13.2); m.lid(w, d, 0, tall, 0);
    m.slab(w + 0.8, 0.5, d + 0.8, 0, tall - 0.3, 0, 0xC89654); m.slab(6, 3, 5, w * 0.2, tall, -2, 0x5A4A3A); m.slab(3.4, 2.2, 3, -w * 0.25, tall, 3, 0x4A4640); m.slab(w * 0.7, 0.3, 1.6, 0, 4.3, d / 2 + 0.7, [0xA83228, 0x2C6E5A, 0xB8802C][kind], 1);
  }
}
