interface ChessCube { readonly x: number; readonly y: number; readonly z: number }
interface ChessPoint { readonly x: number; readonly y: number }

class ChessHex {
  static readonly ROWS = ChessBalance.SIDE_ROWS * 2;
  static readonly COLS = ChessBalance.SIDE_COLS;
  static readonly CELLS = ChessHex.ROWS * ChessHex.COLS;
  static readonly SIDE_CELLS = ChessBalance.SIDE_ROWS * ChessBalance.SIDE_COLS;
  static readonly DIRECTIONS: readonly ChessCube[] = [
    { x: 1, y: -1, z: 0 }, { x: 1, y: 0, z: -1 }, { x: 0, y: 1, z: -1 },
    { x: -1, y: 1, z: 0 }, { x: -1, y: 0, z: 1 }, { x: 0, y: -1, z: 1 }
  ];
  private static readonly NEIGHBORS: readonly (readonly number[])[] = ChessHex.buildNeighbors();

  static row(cell: number): number {
    return Math.floor(cell / ChessHex.COLS);
  }

  static col(cell: number): number {
    return cell % ChessHex.COLS;
  }

  static index(row: number, col: number): number {
    return row * ChessHex.COLS + col;
  }

  static valid(row: number, col: number): boolean {
    return row >= 0 && row < ChessHex.ROWS && col >= 0 && col < ChessHex.COLS;
  }

  static cube(cell: number): ChessCube {
    const r = ChessHex.row(cell), c = ChessHex.col(cell);
    const x = c - (r - (r & 1)) / 2;
    return { x, y: -x - r, z: r };
  }

  static fromCube(cube: ChessCube): number {
    const r = cube.z, c = cube.x + (r - (r & 1)) / 2;
    return ChessHex.valid(r, c) ? ChessHex.index(r, c) : -1;
  }

  static dist(a: number, b: number): number {
    const p = ChessHex.cube(a), q = ChessHex.cube(b);
    return Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.z - q.z));
  }

  static center(cell: number): ChessPoint {
    const r = ChessHex.row(cell);
    return { x: ChessHex.col(cell) + 0.5 * (r & 1), y: r * 0.8660254 };
  }

  static neighbors(cell: number): readonly number[] {
    return ChessHex.NEIGHBORS[cell];
  }

  static within(cell: number, radius: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < ChessHex.CELLS; i++) if (ChessHex.dist(cell, i) <= radius) out.push(i);
    return out;
  }

  static step(cell: number, dir: number): number {
    const c = ChessHex.cube(cell), d = ChessHex.DIRECTIONS[dir];
    return ChessHex.fromCube({ x: c.x + d.x, y: c.y + d.y, z: c.z + d.z });
  }

  static line(from: number, dir: number, length: number): number[] {
    const out: number[] = [];
    let cell = from;
    for (let i = 0; i < length; i++) {
      cell = ChessHex.step(cell, dir);
      if (cell < 0) break;
      out.push(cell);
    }
    return out;
  }

  static wideLine(from: number, dir: number, length: number): number[] {
    const core = ChessHex.line(from, dir, length);
    const out = new Set<number>(core);
    for (const cell of core) for (const n of ChessHex.neighbors(cell)) if (n !== from) out.add(n);
    return [...out].sort((a, b) => a - b);
  }

  static directionToward(from: number, to: number): number {
    const a = ChessHex.center(from), b = ChessHex.center(to);
    const dx = b.x - a.x, dy = b.y - a.y;
    let best = 0, bestDot = -Infinity;
    for (let dir = 0; dir < 6; dir++) {
      const next = ChessHex.step(from, dir);
      const p = next >= 0 ? ChessHex.center(next) : ChessHex.virtualCenter(from, dir);
      const dot = (p.x - a.x) * dx + (p.y - a.y) * dy;
      if (dot > bestDot + 1e-9) { bestDot = dot; best = dir; }
    }
    return best;
  }

  static sideToCombat(local: number, team: 0 | 1): number {
    if (team === 0) return local;
    const r = ChessHex.row(local), c = ChessHex.col(local);
    return ChessHex.index(ChessHex.ROWS - 1 - r, ChessHex.COLS - 1 - c);
  }

  static localRow(local: number): number {
    return ChessHex.row(local);
  }

  static isFrontRow(local: number): boolean {
    return ChessHex.row(local) === ChessBalance.SIDE_ROWS - 1;
  }

  private static virtualCenter(cell: number, dir: number): ChessPoint {
    const c = ChessHex.cube(cell), d = ChessHex.DIRECTIONS[dir];
    const z = c.z + d.z, x = c.x + d.x;
    return { x: x + (z - (z & 1)) / 2 + 0.5 * (z & 1), y: z * 0.8660254 };
  }

  private static buildNeighbors(): number[][] {
    const out: number[][] = [];
    for (let cell = 0; cell < ChessHex.CELLS; cell++) {
      const list: number[] = [];
      for (let dir = 0; dir < 6; dir++) {
        const next = ChessHex.step(cell, dir);
        if (next >= 0) list.push(next);
      }
      out.push(list);
    }
    return out;
  }
}
