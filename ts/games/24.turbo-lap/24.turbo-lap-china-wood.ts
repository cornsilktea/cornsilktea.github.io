class TurboChinaSoil {
  constructor(private readonly tex: TurboTextureKit) {}

  picture(): TurboTexture {
    return this.tex.cityCanvas(512, 512, (c, w, h) => {
      c.fillStyle = "#D8D8D4"; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 5200; k++) { c.fillStyle = ["rgba(0,0,0,0.16)", "rgba(255,255,255,0.3)", "rgba(80,60,30,0.2)"][k % 3]; const r = TurboRandom.between(1, 5); c.fillRect(Math.random() * w, Math.random() * h, r, r * TurboRandom.between(0.5, 1.4)); }
    });
  }
}

class TurboAutumnLeafPictures extends TurboBlossomPictures {
  static readonly LAYERS = [["#5E5148", "#6E5F52"], ["#A39484", "#B5A592"], ["#F6EBDC", "#FFFFFF", "#E2D2BE"]];

  protected haze(): string { return "rgba(190,172,150,0.02)"; }

  protected flower(c: CanvasRenderingContext2D, x: number, y: number, r: number, layer: number): void {
    const colors = TurboAutumnLeafPictures.LAYERS[layer], turn = Math.random() * 6.28; c.fillStyle = colors[(Math.random() * colors.length) | 0]; c.beginPath();
    for (let k = 0; k < 10; k++) { const a = turn + k * 0.6283, out = r * (k % 2 ? 0.38 : 1.05); c.lineTo(x + Math.cos(a) * out, y + Math.sin(a) * out); }
    c.fill();
  }
}

class TurboWoodLand implements TurboLandGrid {
  readonly frame: TurboLandFrame;
  readonly cell: number;
  readonly columns: number;
  readonly rows: number;
  readonly paintAt?: (x: number, z: number, height: number) => number[];

  constructor(private readonly land: TurboChinaLand, private readonly wooded: boolean) { this.frame = land.frame; this.cell = land.cell; this.columns = land.columns; this.rows = land.rows; if (!wooded) this.paintAt = (x, z, height) => land.paintAt(x, z, height); }

  valueAt(column: number, row: number): number { return this.land.valueAt(column, row); }

  openAt(x: number, z: number): boolean { return this.land.openAt(x, z) || this.land.isWood(x, z) !== this.wooded || this.land.isStreet(x, z); }
}

interface TurboFarWallSpot { spot: TurboPoint; deeper: number }

class TurboFarWall {
  static readonly STEP_M = 14;
  static readonly REACH = 2;
  static readonly BEND_COST = 9;
  static readonly SPLITS = 4;
  static readonly EASE = 5;
  static readonly LIFT = { reach: 2, over: 0.6 };
  static readonly HALF_M = 3.9;
  static readonly BURIED_M = 5;
  static readonly SPAN = 32;
  static readonly TOWER_EVERY = 22;
  static readonly TOWER_HALF_M = 5.3;
  static readonly ROAD_CLEAR_M = 120;
  static readonly PROFILE = [[-3.4, -6], [-3.1, 5.4], [-2.6, 5.4], [-2.6, 4.3], [2.6, 4.3], [2.6, 5.4], [3.1, 5.4], [3.4, -6]];
  static readonly TINT = 0xE4DBC8;

  constructor(private readonly three: ThreeModule, private readonly land: TurboChinaLand, private readonly line: TurboCourseLine, private readonly model: TurboMasonryModel) {}

  build(x0: number, x1: number, z0: number, z1: number): TurboGeometry[] {
    const spots = this.seated(this.crest(x0, x1, z0, z1)), { SPAN, TOWER_EVERY, PROFILE, TINT } = TurboFarWall, parts: TurboGeometry[] = [];
    for (let first = 0; first < spots.length - 1; first += SPAN) {
      const run = spots.slice(first, first + SPAN + 1); this.model.run(run.map(({ spot }) => spot), 1, PROFILE, PROFILE.map(() => TINT), run.map(({ deeper }) => deeper));
      run.slice(0, -1).forEach(({ spot }, k) => { this.tooth(spot, run[k + 1].spot); if ((first + k) % TOWER_EVERY === 8) this.tower(spot, run[k + 1].spot); });
      parts.push(this.model.take());
    }
    return parts;
  }

  private crest(x0: number, x1: number, z0: number, z1: number): TurboPoint[] {
    const { STEP_M, REACH, BEND_COST, ROAD_CLEAR_M, SPLITS } = TurboFarWall, columns = Math.floor((x1 - x0) / STEP_M), rows = Math.floor((z1 - z0) / STEP_M), worth: number[][] = [], came: number[][] = [];
    for (let column = 0; column <= columns; column++) {
      worth.push([]); came.push([]);
      for (let row = 0; row <= rows; row++) {
        const x = x0 + column * STEP_M, z = z0 + row * STEP_M, own = this.line.near(x, z, ROAD_CLEAR_M) ? -4000 : this.land.heightAt(x, z); let best = column ? -Infinity : 0, from = row;
        if (column) for (let bend = -REACH; bend <= REACH; bend++) { const before = worth[column - 1][row + bend]; if (before !== undefined && before - bend * bend * BEND_COST > best) { best = before - bend * bend * BEND_COST; from = row + bend; } }
        worth[column].push(best + own); came[column].push(from);
      }
    }
    let row = worth[columns].indexOf(Math.max(...worth[columns])); const spots: TurboPoint[] = [];
    for (let column = columns; column >= 0; column--) { spots.push(new this.three.Vector3(x0 + column * STEP_M, 0, z0 + row * STEP_M)); row = came[column][row]; }
    return this.eased(new this.three.CatmullRomCurve3(spots.reverse()).getPoints(columns * SPLITS));
  }

  private eased(path: TurboPoint[]): TurboPoint[] {
    const { EASE } = TurboFarWall, last = path.length - 1;
    const once = (from: TurboPoint[]) => from.map((_, k) => { const reach = Math.min(EASE, k, last - k), sum = new this.three.Vector3(); for (let n = -reach; n <= reach; n++) sum.add(from[k + n]); return sum.divideScalar(reach * 2 + 1); });
    return once(once(path));
  }

  private seated(path: TurboPoint[]): TurboFarWallSpot[] {
    const { LIFT, HALF_M, BURIED_M, PROFILE } = TurboFarWall, last = path.length - 1, window = (k: number) => Array.from({ length: LIFT.reach * 2 + 1 }, (_, n) => Math.max(0, Math.min(last, k + n - LIFT.reach)));
    const ground = path.map(({ x, z }, k) => {
      const back = path[Math.max(0, k - 1)], ahead = path[Math.min(last, k + 1)], long = Math.hypot(ahead.x - back.x, ahead.z - back.z) || 1, ox = (ahead.z - back.z) / long, oz = -(ahead.x - back.x) / long;
      return [-1, -0.5, 0, 0.5, 1].map(share => this.land.heightAt(x + ox * share * HALF_M, z + oz * share * HALF_M));
    });
    const peak = ground.map((_, k) => Math.max(...window(k).flatMap(n => ground[n]))), crown = peak.map((_, k) => window(k).reduce((sum, n) => sum + peak[n], 0) / (LIFT.reach * 2 + 1) + LIFT.over);
    return path.map(({ x, z }, k) => ({ spot: new this.three.Vector3(x, crown[k], z), deeper: Math.max(0, crown[k] - Math.min(...window(k).slice(1, -1).flatMap(n => ground[n])) + BURIED_M + PROFILE[0][1]) }));
  }

  private tooth(a: TurboPoint, b: TurboPoint): void {
    const yaw = Math.atan2(b.x - a.x, b.z - a.z), c = Math.cos(yaw), s = Math.sin(yaw);
    [1, -1].forEach(side => { this.model.box(0.7, 1.5, 1.9, 0, 0, 0, TurboFarWall.TINT).rotateY(yaw).translate((a.x + b.x) / 2 + c * side * 2.85, (a.y + b.y) / 2 + 5.2, (a.z + b.z) / 2 - s * side * 2.85); });
  }

  private tower(a: TurboPoint, b: TurboPoint): void {
    const yaw = Math.atan2(b.x - a.x, b.z - a.z), c = Math.cos(yaw), s = Math.sin(yaw), { TINT, TOWER_HALF_M, BURIED_M } = TurboFarWall, stand = (geometry: TurboGeometry) => geometry.rotateY(yaw).translate(a.x, a.y, a.z);
    const reach = [-1, 0, 1].flatMap(p => [-1, 0, 1].map(q => this.land.heightAt(a.x + (c * p + s * q) * TOWER_HALF_M, a.z + (c * q - s * p) * TOWER_HALF_M))), sunk = a.y - Math.min(...reach) + BURIED_M;
    stand(this.model.box(10.5, 13 + sunk, 10.5, 0, -sunk, 0, TINT)); stand(this.model.box(11.4, 0.7, 11.4, 0, 12.4, 0, 0xF4ECDC));
    [1, -1].forEach(side => [-1, 0, 1].forEach(k => {
      stand(this.model.box(1.7, 1.5, 0.8, k * 4.2, 13, side * 5.1, TINT)); stand(this.model.box(0.8, 1.5, 1.7, side * 5.1, 13, k * 4.2, TINT));
      stand(this.model.box(1.3, 2.4, 0.1, k * 3.1, 7.6, side * 5.27, 0x14110E)); stand(this.model.box(0.1, 2.4, 1.3, side * 5.27, 7.6, k * 3.1, 0x14110E));
    }));
  }
}
