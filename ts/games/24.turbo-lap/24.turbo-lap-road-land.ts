interface TurboRoadPart { from: number; to: number }

abstract class TurboRoadLand implements TurboLandGrid, TurboSeaBed {
  static readonly ROAD_SINK = 0.8;
  static readonly FLAT_M = 17;
  static readonly BLEND_M = 80;
  static readonly OVER_TUNNEL_M = 13;
  static readonly ROAD_HALF_M = 12;
  static readonly MOUTH_M = { reach: 52, aside: 32, climb: 9, tube: 14.4, clear: 10.4 };
  readonly cell: number;
  readonly columns: number;
  readonly rows: number;
  protected readonly grounded: TurboPointGrid;
  private readonly bored: TurboPointGrid;
  private readonly mouths: TurboPoint[];
  private readonly heights: Float32Array;

  constructor(readonly frame: TurboLandFrame, line: TurboCourseLine, lifted: TurboRoadPart, tunnel: TurboRoadPart) {
    const at = (progress: number) => line.indexAt(progress), within = (i: number, part: TurboRoadPart) => i >= at(part.from) && i <= at(part.to), spots = line.points.map(s => s.p);
    this.cell = frame.cell; this.columns = Math.ceil(frame.width / frame.cell) + 1; this.rows = Math.ceil(frame.depth / frame.cell) + 1;
    this.grounded = new TurboPointGrid(spots.filter((_, i) => !within(i, lifted) && !within(i, tunnel)), 30);
    this.bored = new TurboPointGrid(spots.filter((_, i) => within(i, tunnel)), 30);
    this.mouths = [at(tunnel.from), at(tunnel.to)].map(i => spots[i]);
    this.heights = new Float32Array(this.columns * this.rows);
  }

  abstract paintAt(x: number, z: number, height: number): number[];

  protected abstract natural(x: number, z: number): number;

  protected forcedAt(_x: number, _z: number): number | null { return null; }

  protected sinkAt(_road: TurboPoint): number { return TurboRoadLand.ROAD_SINK; }

  protected blendAt(_road: TurboPoint): number { return TurboRoadLand.BLEND_M; }

  protected widestBlend(): number { return TurboRoadLand.BLEND_M; }

  protected coverM(): number { return TurboRoadLand.OVER_TUNNEL_M; }

  protected settle(): void {
    for (let row = 0; row < this.rows; row++) for (let column = 0; column < this.columns; column++) this.heights[row * this.columns + column] = this.shaped(this.frame.x + column * this.cell, this.frame.z + row * this.cell);
  }

  valueAt(column: number, row: number): number { return this.heights[Math.max(0, Math.min(this.rows - 1, row)) * this.columns + Math.max(0, Math.min(this.columns - 1, column))]; }

  heightAt(x: number, z: number): number {
    const u = (x - this.frame.x) / this.cell, v = (z - this.frame.z) / this.cell, column = Math.floor(u), row = Math.floor(v), a = u - column, b = v - row;
    return (this.valueAt(column, row) * (1 - a) + this.valueAt(column + 1, row) * a) * (1 - b) + (this.valueAt(column, row + 1) * (1 - a) + this.valueAt(column + 1, row + 1) * a) * b;
  }

  openAt(x: number, z: number): boolean { const { reach, aside } = TurboRoadLand.MOUTH_M; return this.mouths.some(mouth => Math.hypot(mouth.x - x, mouth.z - z) < reach) && this.bored.anyWithin(x, z, aside); }

  patchedCells(): Array<[number, number]> {
    const cells: Array<[number, number]> = [];
    for (let row = 0; row < this.rows - 1; row++) for (let column = 0; column < this.columns - 1; column++) if (this.openAt(this.frame.x + (column + 0.5) * this.cell, this.frame.z + (row + 0.5) * this.cell)) cells.push([column, row]);
    return cells;
  }

  hollowAt(x: number, z: number): boolean {
    const { tube, clear } = TurboRoadLand.MOUTH_M, inner = this.bored.nearestWithin(x, z, tube), outer = this.grounded.nearestWithin(x, z, tube * 2);
    if (inner && (!outer || inner.d2 < outer.d2)) return this.heightAt(x, z) < inner.p.y + clear;
    return !!outer && outer.d2 < tube * tube && this.heightAt(x, z) > outer.p.y - 0.4;
  }

  coversRoad(x: number, z: number): boolean { return (this.bored.anyWithin(x, z, TurboRoadLand.ROAD_HALF_M) || this.grounded.anyWithin(x, z, TurboRoadLand.ROAD_HALF_M)) && this.hollowAt(x, z); }

  private shaped(x: number, z: number): number {
    const forced = this.forcedAt(x, z); if (forced !== null) return forced;
    const natural = this.natural(x, z), inner = this.bored.nearestWithin(x, z, TurboRoadLand.BLEND_M), outer = this.grounded.nearestWithin(x, z, this.widestBlend());
    const smooth = TurboIslandLand.smooth, over = inner ? Math.max(natural, inner.p.y + this.coverM() * (1 - smooth(Math.sqrt(inner.d2), 26, TurboRoadLand.BLEND_M))) : natural;
    const level = outer ? natural + (outer.p.y - this.sinkAt(outer.p) - natural) * (1 - smooth(Math.sqrt(outer.d2), TurboRoadLand.FLAT_M, this.blendAt(outer.p))) : natural;
    if (!inner || !outer) return inner ? over : level;
    return level + (over - level) * smooth(Math.sqrt(outer.d2) - Math.sqrt(inner.d2), 0, TurboRoadLand.MOUTH_M.climb);
  }
}
