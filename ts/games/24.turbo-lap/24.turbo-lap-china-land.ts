class TurboChinaPlan {
  static readonly LAND: TurboLandFrame = { x: -420, z: -420, width: 2700, depth: 2820, cell: 12 };
  static readonly WALL = { from: -0.002, to: 0.2366 };
  static readonly CITY = { from: 0.2366, to: 0.4335 };
  static readonly TUNNEL = { from: 0.435, to: 0.5808 };
  static readonly BRIDGE = { from: 0.662, to: 0.8 };
  static readonly NORTH = 30;
  static readonly SOUTH = 3.3;
  static readonly SLOPE = { z0: 1135, z1: 1290, east: 1100, back: 210 };
  static readonly DAY_PLAIN = { y: 29.2, z: 1135 };
  static readonly NIGHT_PLAIN = 2.6;
  static readonly WATER = 0.6;
  static readonly RIVER = { x: 780, z: 1290, right: 2280, down: 2030, deep: 9, shore: 10 };
  static readonly SHORE = [[880, 1300], [885, 1560], [830, 1680], [800, 1790], [825, 1895], [880, 1945], [950, 1935], [1090, 1885], [1160, 1878], [1210, 1884], [1245, 1860], [1290, 1850], [1335, 1878], [1362, 1925], [1383, 1957], [1414, 1964], [1437, 1945], [1441, 1900], [1456, 1850], [1500, 1806], [1530, 1775], [1572, 1716], [1602, 1660], [1655, 1628], [1706, 1665], [1660, 1766], [1614, 1845], [1578, 1930], [1600, 2010], [2400, 2010], [2400, 1520], [2050, 1490], [1820, 1470], [1600, 1440], [1380, 1415], [1200, 1430], [1080, 1465], [1010, 1400], [990, 1300]];
  static readonly PEARL = { x: 1812, z: 1396 };
}

class TurboWallRidge {
  static readonly AREA = { x0: -230, x1: 1500, z0: -260, z1: 420 };
  static readonly STEP_M = 14;
  static readonly REACH = 2;
  static readonly BEND_COST = 9;
  static readonly SPLITS = 4;
  static readonly EASE = 5;
  static readonly LEVEL = { reach: 6, aside: 6 };
  static readonly SHOULDER = { flat: 9, gentle: 0.6, steep: 1.25, fade: 50, blend: 100 };
  static readonly ROAD_CLEAR_M = 120;
  readonly spots: TurboPoint[];
  private readonly near: TurboPointGrid;

  constructor(private readonly land: TurboSeaBed, private readonly line: TurboCourseLine) {
    this.spots = this.levelled(this.eased(this.crest()));
    this.near = new TurboPointGrid(this.spots, 30);
  }

  shoulderAt(x: number, z: number, natural: number): number {
    const { flat, gentle, steep, fade, blend } = TurboWallRidge.SHOULDER, found = this.near.nearestWithin(x, z, blend); if (!found) return natural;
    const far = Math.sqrt(found.d2), down = Math.max(0, far - flat), held = Math.max(found.p.y - down * steep, Math.min(found.p.y - down * gentle, natural));
    return natural + (held - natural) * (1 - TurboIslandLand.smooth(far, fade, blend));
  }

  private crest(): TurboPoint[] {
    const { AREA: { x0, x1, z0, z1 }, STEP_M, REACH, BEND_COST, ROAD_CLEAR_M, SPLITS } = TurboWallRidge, columns = Math.floor((x1 - x0) / STEP_M), rows = Math.floor((z1 - z0) / STEP_M), worth: number[][] = [], came: number[][] = [];
    for (let column = 0; column <= columns; column++) {
      worth.push([]); came.push([]);
      for (let row = 0; row <= rows; row++) {
        const x = x0 + column * STEP_M, z = z0 + row * STEP_M, own = this.line.near(x, z, ROAD_CLEAR_M) ? -4000 : this.land.heightAt(x, z); let best = column ? -Infinity : 0, from = row;
        if (column) for (let bend = -REACH; bend <= REACH; bend++) { const before = worth[column - 1][row + bend]; if (before !== undefined && before - bend * bend * BEND_COST > best) { best = before - bend * bend * BEND_COST; from = row + bend; } }
        worth[column].push(best + own); came[column].push(from);
      }
    }
    let row = worth[columns].indexOf(Math.max(...worth[columns])); const lanes: number[] = [];
    for (let column = columns; column >= 0; column--) { lanes.unshift(z0 + row * STEP_M); row = came[column][row]; }
    return Array.from({ length: columns * SPLITS + 1 }, (_, k) => { const column = Math.min(columns - 1, Math.floor(k / SPLITS)), t = k / SPLITS - column; return this.point(x0 + k * STEP_M / SPLITS, 0, lanes[column] + (lanes[column + 1] - lanes[column]) * t); });
  }

  private eased(path: TurboPoint[]): TurboPoint[] {
    const x = this.averaged(this.averaged(path.map(p => p.x), TurboWallRidge.EASE), TurboWallRidge.EASE), z = this.averaged(this.averaged(path.map(p => p.z), TurboWallRidge.EASE), TurboWallRidge.EASE);
    return path.map((_, k) => this.point(x[k], 0, z[k]));
  }

  private levelled(path: TurboPoint[]): TurboPoint[] {
    const { reach, aside } = TurboWallRidge.LEVEL, tops = path.map(({ x, z }) => Math.max(...[-aside, 0, aside].map(off => this.land.heightAt(x, z + off)))), levels = this.averaged(this.averaged(tops, reach), reach);
    return path.map(({ x, z }, k) => this.point(x, levels[k], z));
  }

  private averaged(values: number[], widest: number): number[] {
    return values.map((_, k) => { const reach = Math.min(widest, k, values.length - 1 - k); return values.slice(k - reach, k + reach + 1).reduce((sum, value) => sum + value, 0) / (reach * 2 + 1); });
  }

  private point(x: number, y: number, z: number): TurboPoint { return this.line.points[0].p.clone().set(x, y, z); }
}

class TurboChinaLand extends TurboRoadLand {
  static readonly WALL_TALL_M = 8;
  static readonly WALL_BLEND_M = 80;
  static readonly QUAY_BLEND_M = 46;
  static readonly COVER_M = 20;
  static readonly COLORS = { stone: [0.33, 0.31, 0.27], street: [0.075, 0.078, 0.088], earth: [0.12, 0.095, 0.055], grass: [0.095, 0.11, 0.045], litter: [0.2, 0.105, 0.04] };
  static readonly STREET = { x: 560, z: 1300, reach: 130 };
  static readonly WOOD_FROM_Y = 32.5;
  static readonly WOOD_CLEAR_M = 3;

  private ridge?: TurboWallRidge;
  private mountains?: TurboYanMountains;

  constructor(line: TurboCourseLine, private readonly noise: TurboLandNoise) {
    super(TurboChinaPlan.LAND, line, TurboChinaPlan.BRIDGE, TurboChinaPlan.TUNNEL);
    this.settle();
    this.ridge = new TurboWallRidge(this, line);
    this.settle();
  }

  wallPath(): TurboPoint[] { return this.ridge ? this.ridge.spots : []; }

  static intoRiver(x: number, z: number): number {
    const shore = TurboChinaPlan.SHORE; let inside = false, closest = Infinity;
    shore.forEach(([x1, z1], k) => {
      const [x0, z0] = shore[(k + shore.length - 1) % shore.length], dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)));
      closest = Math.min(closest, Math.hypot(x - x0 - dx * t, z - z0 - dz * t));
      if (z0 > z !== z1 > z && x < x0 + dx * (z - z0) / dz) inside = !inside;
    });
    return inside ? closest : -closest;
  }

  protected sinkAt(road: TurboPoint): number { return TurboRoadLand.ROAD_SINK + (TurboChinaLand.WALL_TALL_M - TurboRoadLand.ROAD_SINK) * TurboIslandLand.smooth(road.y, TurboChinaPlan.NORTH + 1, TurboChinaPlan.NORTH + 13); }

  protected blendAt(road: TurboPoint): number { return road.y > TurboChinaPlan.NORTH + 1 ? TurboChinaLand.WALL_BLEND_M : road.z > TurboChinaPlan.RIVER.z ? TurboChinaLand.QUAY_BLEND_M : TurboRoadLand.BLEND_M; }

  protected widestBlend(): number { return TurboChinaLand.WALL_BLEND_M; }

  protected coverM(): number { return TurboChinaLand.COVER_M; }

  paintAt(x: number, z: number, height: number): number[] {
    const { stone, street, earth, grass, litter } = TurboChinaLand.COLORS, leaf = TurboIslandLand.smooth(this.noise.at(x * 0.03, 8, z * 0.03), 0.35, 0.65), ground = earth.map((value, k) => value * 0.4 + 0.6 * (grass[k] + (litter[k] - grass[k]) * leaf)), grain = 0.84 + 0.32 * this.noise.at(x * 0.03, 4, z * 0.03), north = 1 - this.southAt(x, z), hill = north * TurboIslandLand.smooth(height, 30.6, 32.5);
    return stone.map((value, k) => ((street[k] * (1 - north) + value * north) * (1 - hill) + ground[k] * hill) * grain);
  }

  isWood(x: number, z: number): boolean { return this.southAt(x, z) < 0.02 && this.heightAt(x, z) > TurboChinaLand.WOOD_FROM_Y && !this.grounded.anyWithin(x, z, TurboChinaLand.WOOD_CLEAR_M); }

  isStreet(x: number, z: number): boolean { return z > TurboChinaLand.STREET.z && x > TurboChinaLand.STREET.x && TurboChinaLand.intoRiver(x, z) < 4 && this.grounded.anyWithin(x, z, TurboChinaLand.STREET.reach); }

  protected natural(x: number, z: number): number {
    const smooth = TurboIslandLand.smooth, { NORTH, SOUTH, RIVER } = TurboChinaPlan, plain = NORTH + (SOUTH - NORTH) * this.southAt(x, z);
    return z > RIVER.z && x > RIVER.x ? plain - RIVER.deep * smooth(TurboChinaLand.intoRiver(x, z), 0, RIVER.shore) : this.shouldered(x, z, plain + this.riseAt(x, z));
  }

  private shouldered(x: number, z: number, height: number): number { return this.ridge ? this.ridge.shoulderAt(x, z, height) : height; }

  protected riseAt(x: number, z: number): number { return (this.mountains || (this.mountains = new TurboYanMountains())).riseAt(x, z); }

  private southAt(x: number, z: number): number { const smooth = TurboIslandLand.smooth, { z0, z1, east, back } = TurboChinaPlan.SLOPE; return smooth(z + back * smooth(x, east, east + 250), z0, z1); }
}
