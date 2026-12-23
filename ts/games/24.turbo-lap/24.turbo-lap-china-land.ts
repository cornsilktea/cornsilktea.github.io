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

class TurboChinaLand extends TurboRoadLand {
  static readonly WALL_TALL_M = 8;
  static readonly WALL_BLEND_M = 125;
  static readonly QUAY_BLEND_M = 46;
  static readonly COVER_M = 16;
  static readonly EDGE_M = 200;
  static readonly PEAK_M = 150;
  static readonly COLORS = { stone: [0.33, 0.31, 0.27], street: [0.075, 0.078, 0.088], grass: [0.2, 0.22, 0.09], pine: [0.09, 0.16, 0.07], gold: [0.5, 0.29, 0.06], red: [0.42, 0.1, 0.05], rock: [0.3, 0.28, 0.25] };

  constructor(line: TurboCourseLine, private readonly noise: TurboLandNoise) {
    super(TurboChinaPlan.LAND, line, TurboChinaPlan.BRIDGE, TurboChinaPlan.TUNNEL);
    this.settle();
  }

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
    const { stone, street, grass, pine, gold, red, rock } = TurboChinaLand.COLORS, smooth = TurboIslandLand.smooth, grain = 0.84 + 0.32 * this.noise.at(x * 0.03, 4, z * 0.03);
    const leaf = this.noise.at(x * 0.022, 8, z * 0.022), wood = leaf > 0.56 ? red : leaf > 0.46 ? gold : leaf > 0.38 ? grass : pine;
    const north = 1 - this.southAt(x, z), wooded = north * smooth(height, 31, 37), bare = smooth(height, 118, 150);
    return stone.map((value, k) => ((street[k] * (1 - north) + value * north) * (1 - wooded) + (wood[k] * (1 - bare) + rock[k] * bare) * wooded) * grain);
  }

  protected natural(x: number, z: number): number {
    const smooth = TurboIslandLand.smooth, { NORTH, SOUTH, RIVER } = TurboChinaPlan, plain = NORTH + (SOUTH - NORTH) * this.southAt(x, z);
    return z > RIVER.z && x > RIVER.x ? plain - RIVER.deep * smooth(TurboChinaLand.intoRiver(x, z), 0, RIVER.shore) : plain + this.mountain(x, z);
  }

  private southAt(x: number, z: number): number { const smooth = TurboIslandLand.smooth, { z0, z1, east, back } = TurboChinaPlan.SLOPE; return smooth(z + back * smooth(x, east, east + 250), z0, z1); }

  private mountain(x: number, z: number): number {
    const smooth = TurboIslandLand.smooth, { frame } = this, { EDGE_M, PEAK_M } = TurboChinaLand;
    const range = 1 - smooth(z - 0.2 * Math.max(0, x - 700), 330, 620), edge = Math.min(smooth(x - frame.x, 0, EDGE_M), smooth(z - frame.z, 0, EDGE_M), smooth(frame.x + frame.width - x, 0, EDGE_M));
    if (range * edge <= 0) return 0;
    const near = this.grounded.nearestWithin(x, z, 330), away = near ? smooth(Math.sqrt(near.d2), 110, 330) : 1, ridge = 1 - Math.abs(this.noise.at(x * 0.0042 + 3, 2, z * 0.0042 + 7) - 0.5) * 3.2;
    return range * edge * (6 + 14 * this.noise.at(x * 0.013, 6, z * 0.013) + away * PEAK_M * Math.max(0.12, ridge) * (0.7 + 0.5 * this.noise.at(x * 0.011, 1, z * 0.011)));
  }
}
