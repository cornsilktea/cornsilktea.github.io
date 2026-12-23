class TurboChinaPlan {
  static readonly LAND: TurboLandFrame = { x: -420, z: -420, width: 2460, depth: 2820, cell: 12 };
  static readonly WALL = { from: -0.002, to: 0.2345 };
  static readonly CITY = { from: 0.2345, to: 0.4295 };
  static readonly TUNNEL = { from: 0.431, to: 0.5755 };
  static readonly BRIDGE = { from: 0.741, to: 0.942 };
  static readonly NORTH = 30;
  static readonly SOUTH = 3.3;
  static readonly SLOPE = { z0: 1135, z1: 1290 };
  static readonly DAY_PLAIN = { y: 29.2, z: 1135 };
  static readonly NIGHT_PLAIN = 2.6;
  static readonly WATER = 0.6;
  static readonly BUND = [[700, 1300], [786, 1519], [821, 1723], [880, 1850], [932, 2047], [965, 2160], [1010, 2400]];
  static readonly RIVER = { bank: 44, wide: 225, north: 1300 };
  static readonly PEARL = { x: 1500, z: 2035 };
}

class TurboChinaLand extends TurboRoadLand {
  static readonly WALL_TALL_M = 8;
  static readonly WALL_BLEND_M = 125;
  static readonly COVER_M = 16;
  static readonly EDGE_M = 200;
  static readonly PEAK_M = 150;
  static readonly COLORS = { stone: [0.33, 0.31, 0.27], street: [0.075, 0.078, 0.088], grass: [0.2, 0.22, 0.09], pine: [0.09, 0.16, 0.07], gold: [0.5, 0.29, 0.06], red: [0.42, 0.1, 0.05], rock: [0.3, 0.28, 0.25] };

  constructor(line: TurboCourseLine, private readonly noise: TurboLandNoise) {
    super(TurboChinaPlan.LAND, line, TurboChinaPlan.BRIDGE, TurboChinaPlan.TUNNEL);
    this.settle();
  }

  static bundAt(z: number): number {
    const bank = TurboChinaPlan.BUND, k = Math.max(0, Math.min(bank.length - 2, bank.findIndex(spot => spot[1] > z) - 1)), [x0, z0] = bank[k], [x1, z1] = bank[k + 1];
    return x0 + (x1 - x0) * (z - z0) / (z1 - z0);
  }

  protected sinkAt(road: TurboPoint): number { return TurboRoadLand.ROAD_SINK + (TurboChinaLand.WALL_TALL_M - TurboRoadLand.ROAD_SINK) * TurboIslandLand.smooth(road.y, TurboChinaPlan.NORTH + 1, TurboChinaPlan.NORTH + 13); }

  protected blendAt(road: TurboPoint): number { return road.y > TurboChinaPlan.NORTH + 1 ? TurboChinaLand.WALL_BLEND_M : TurboRoadLand.BLEND_M; }

  protected widestBlend(): number { return TurboChinaLand.WALL_BLEND_M; }

  protected coverM(): number { return TurboChinaLand.COVER_M; }

  paintAt(x: number, z: number, height: number): number[] {
    const { stone, street, grass, pine, gold, red, rock } = TurboChinaLand.COLORS, smooth = TurboIslandLand.smooth, grain = 0.84 + 0.32 * this.noise.at(x * 0.03, 4, z * 0.03);
    const leaf = this.noise.at(x * 0.022, 8, z * 0.022), wood = leaf > 0.56 ? red : leaf > 0.46 ? gold : leaf > 0.38 ? grass : pine;
    const north = 1 - smooth(z, TurboChinaPlan.SLOPE.z0, TurboChinaPlan.SLOPE.z1), wooded = north * smooth(height, 31, 37), bare = smooth(height, 118, 150);
    return stone.map((value, k) => ((street[k] * (1 - north) + value * north) * (1 - wooded) + (wood[k] * (1 - bare) + rock[k] * bare) * wooded) * grain);
  }

  protected natural(x: number, z: number): number {
    const smooth = TurboIslandLand.smooth, { NORTH, SOUTH, SLOPE, RIVER } = TurboChinaPlan, plain = NORTH + (SOUTH - NORTH) * smooth(z, SLOPE.z0, SLOPE.z1);
    if (z > RIVER.north) {
      const off = x - TurboChinaLand.bundAt(z) - RIVER.bank, wet = smooth(off, 0, 14) * (1 - smooth(off, RIVER.wide, RIVER.wide + 14));
      return plain - 9 * wet;
    }
    return plain + this.mountain(x, z);
  }

  private mountain(x: number, z: number): number {
    const smooth = TurboIslandLand.smooth, { frame } = this, { EDGE_M, PEAK_M } = TurboChinaLand;
    const range = 1 - smooth(z - 0.2 * Math.max(0, x - 700), 330, 620), edge = Math.min(smooth(x - frame.x, 0, EDGE_M), smooth(z - frame.z, 0, EDGE_M), smooth(frame.x + frame.width - x, 0, EDGE_M));
    if (range * edge <= 0) return 0;
    const near = this.grounded.nearestWithin(x, z, 330), away = near ? smooth(Math.sqrt(near.d2), 110, 330) : 1, ridge = 1 - Math.abs(this.noise.at(x * 0.0042 + 3, 2, z * 0.0042 + 7) - 0.5) * 3.2;
    return range * edge * (6 + 14 * this.noise.at(x * 0.013, 6, z * 0.013) + away * PEAK_M * Math.max(0.12, ridge) * (0.7 + 0.5 * this.noise.at(x * 0.011, 1, z * 0.011)));
  }
}
