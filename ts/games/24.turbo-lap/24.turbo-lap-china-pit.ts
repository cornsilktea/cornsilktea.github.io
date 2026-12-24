class TurboPitPictures {
  static readonly TILE_M = 14;
  static readonly LEDGE_HALF_M = 8.4;

  constructor(private readonly tex: TurboTextureKit) {}

  trodden(): TurboTexture {
    return this.tex.cityCanvas(1024, 512, (c, w, h) => this.dirt(c, w, h, [[0, "#6B4A30"], [0.17, "#76543A"], [0.2, "#9A7552"], [0.5, "#A9845E"], [0.8, "#9A7552"], [0.83, "#76543A"], [1, "#6B4A30"]], [0.31, 0.39, 0.61, 0.69], 0.03));
  }

  bareLedge(): TurboTexture {
    return this.tex.cityCanvas(512, 512, (c, w, h) => this.dirt(c, w, h, [[0, "#9A7552"], [0.5, "#A9845E"], [1, "#9A7552"]], [0.215, 0.335, 0.665, 0.785], 0.045));
  }

  edging(ground: string, odd: string, even: string): TurboTexture {
    return this.tex.cityCanvas(128, 256, (c, w, h) => {
      c.fillStyle = ground; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 4; k++) { c.fillStyle = k % 2 ? odd : even; c.fillRect(6, k * h / 4 + 4, w - 12, h / 4 - 8); }
    });
  }

  private dirt(c: CanvasRenderingContext2D, w: number, h: number, tones: Array<[number, string]>, ruts: number[], wide: number): void {
    const across = c.createLinearGradient(0, 0, w, 0); tones.forEach(([at, color]) => across.addColorStop(at, color)); c.fillStyle = across; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 150; k++) this.cloud(c, w, h, Math.random() * w, Math.random() * h, TurboRandom.between(18, 90), k % 2 ? "70,44,26" : "226,188,140", 0.13);
    ruts.forEach(at => { const x = at * w, half = wide * w, rut = c.createLinearGradient(x - half, 0, x + half, 0); [[0, 0], [0.3, 0.2], [0.5, 0.34], [0.7, 0.2], [1, 0]].forEach(([stop, dark]) => rut.addColorStop(stop, "rgba(66,42,24," + dark + ")")); c.fillStyle = rut; c.fillRect(x - half, 0, half * 2, h); });
    ruts.forEach(at => { for (let k = 0; k < 90; k++) this.cloud(c, w, h, (at + TurboRandom.between(-wide, wide) * 0.8) * w, Math.random() * h, TurboRandom.between(4, 15), k % 3 ? "58,36,20" : "222,184,136", 0.2); });
    for (let k = 0; k < w * h / 60; k++) { const r = TurboRandom.between(0.6, 2); c.fillStyle = k % 2 ? "rgba(52,32,18,0.24)" : "rgba(244,210,164,0.2)"; c.fillRect(Math.random() * w, Math.random() * h, r, r); }
    for (let k = 0; k < w * h / 2600; k++) this.pebble(c, Math.random() * w, Math.random() * h, TurboRandom.between(0.8, 2.6));
  }

  private cloud(c: CanvasRenderingContext2D, w: number, h: number, x: number, y: number, r: number, rgb: string, strength: number): void {
    [-h, 0, h].forEach(dy => { const soft = c.createRadialGradient(x, y + dy, 0, x, y + dy, r); soft.addColorStop(0, "rgba(" + rgb + "," + strength + ")"); soft.addColorStop(1, "rgba(" + rgb + ",0)"); c.fillStyle = soft; c.fillRect(x - r, y + dy - r, r * 2, r * 2); });
  }

  private pebble(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    c.fillStyle = "rgba(44,28,16,0.4)"; c.beginPath(); c.ellipse(x + r * 0.4, y + r * 0.5, r, r * 0.75, 0, 0, 7); c.fill(); c.fillStyle = "rgba(196,164,124,0.75)"; c.beginPath(); c.ellipse(x, y, r, r * 0.7, 0, 0, 7); c.fill();
  }
}

interface TurboPitRow { i: number; along: number; spots: number[][] }
interface TurboPitFigure { spot: TurboPoint; yaw: number; light: number }
interface TurboPitFigures { warriors: TurboPitFigure[]; horses: TurboPitFigure[] }

class TurboPitSurface {
  private readonly positions: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private readonly index: number[] = [];

  constructor(private readonly three: ThreeModule, private readonly line: TurboCourseLine) {}

  sheet(rows: TurboPitRow[]): void {
    const first = this.positions.length / 3, across = rows[0].spots.length, { EARTH_M } = TurboClayPictures;
    rows.forEach(({ i, along, spots }) => spots.forEach(([off, up, reach, shade]) => { const e = this.spotAt(i, off, up); this.positions.push(e.x, e.y, e.z); this.uvs.push(along / EARTH_M, reach / EARTH_M); this.colors.push(shade, shade, shade); }));
    for (let row = 0; row < rows.length - 1; row++) for (let k = 0; k < across - 1; k++) { const a = first + row * across + k, b = a + across; this.index.push(a, b, a + 1, a + 1, b, b + 1); }
  }

  spotAt(i: number, off: number, up: number): TurboPoint { const whole = Math.floor(i), rest = i - whole, spot = this.line.edgeAt(whole, off, up); return rest ? spot.lerp(this.line.edgeAt(whole + 1, off, up), rest) : spot; }

  take(): TurboGeometry {
    const geometry = new this.three.BufferGeometry(), put = (name: string, list: number[], items: number) => geometry.setAttribute(name, new this.three.Float32BufferAttribute(list, items));
    put("position", this.positions, 3); put("uv", this.uvs, 2); put("color", this.colors, 3);
    return geometry.setIndex(this.index);
  }
}

class TurboWarriorPit {
  static readonly MOUTH = { half: 12.6, wall: 4.2, rise: 5.2, walk: 0 };
  static readonly HALL = { half: 33.6, wall: 8.4, rise: 8.2, walk: 2.4 };
  static readonly NARROW_M = 46;
  static readonly WIDEN_M = 55;
  static readonly ARCH = 20;
  static readonly CLAY_TOP = 1.3;
  static readonly RANKS = [14.9, 16.4, 17.9, 22.4, 23.9, 25.4, 29.7, 31.1, 32.4];
  static readonly TEAM = [15.2, 17.4, 22.8, 25];
  static readonly TEAM_GAP = 5;
  static readonly LOST_SHARE = 0.09;
  static readonly RIDGE = { offs: [20.15, 27.55], half: 1.15, tall: 1.95, fine: 2 };
  static readonly TRUSS = { every: 4, bays: 14, deep: 1.5, steel: 0x8E908C, purlins: [2, 5, 9, 12] };
  static readonly LAMPS = { every: 6, low: 0.9 };
  static readonly TRENCH_EVERY = 22;
  static readonly SHOULDER_HALF_M = 12.6;
  readonly ledge: number[];

  constructor(private readonly three: ThreeModule, private readonly line: TurboCourseLine, private readonly from: number, private readonly to: number) {
    const { ledge } = line.def;
    this.ledge = ledge ? [line.indexAt(ledge.from), line.indexAt(ledge.to)] : [];
  }

  sunk(i: number): number { return TurboLedgeFall.DEPTH_M * TurboIslandLand.smooth(this.opened(i), 0, 0.8); }

  bank(): TurboGeometry {
    const [first, last] = this.ledge, start = this.from + Math.floor(TurboWarriorPit.NARROW_M / this.line.step), end = this.to - Math.floor(TurboWarriorPit.NARROW_M / this.line.step), surface = new TurboPitSurface(this.three, this.line), wide = TurboWarriorPit.SHOULDER_HALF_M, bare = TurboPitPictures.LEDGE_HALF_M;
    const run = (a: number, b: number, off: number) => Array.from({ length: b - a + 1 }, (_, k) => [a + k, off]);
    [1, -1].forEach(side => [run(start, first, wide), [[first, wide], [first, bare]], run(first, last, bare), [[last, bare], [last, wide]], run(last, end, wide)].forEach(part => surface.sheet(part.map(([i, off], k) => ({ i, along: part.length === 2 ? k * (wide - bare) : i * this.line.step, spots: [[0, 0.05, 1.05], [0.12, -0.5, 0.92], [0.35, -this.sunk(i) - 0.2, 0.6]].map(([out, up, shade]) => [side * (off + out), up, -up, shade]) })))));
    return surface.take();
  }

  opened(i: number): number {
    const inside = Math.min(i - this.from, this.to - i) * this.line.step;
    return TurboIslandLand.smooth(inside, TurboWarriorPit.NARROW_M, TurboWarriorPit.NARROW_M + TurboWarriorPit.WIDEN_M);
  }

  walls(): TurboGeometry {
    const { CLAY_TOP } = TurboWarriorPit;
    return this.swept(i => { const { half, walk } = this.sizeAt(i), sunk = this.sunk(i), light = this.pool(i), foot = -0.4 - sunk; return [1, -1].map(side => [[0, foot, 0.5], [0.1, foot + 1.3, 0.8], [0.25, CLAY_TOP, 1.02], [walk + 0.25, CLAY_TOP, 0.85]].map(([out, up, shade], k) => [side * (half + out), up, k === 3 ? walk - CLAY_TOP : -up, shade * light])); });
  }

  gallery(): TurboGeometry {
    const { CLAY_TOP } = TurboWarriorPit;
    return this.swept(i => { const { half, wall, walk } = this.sizeAt(i), light = this.pool(i); return [1, -1].map(side => [0, 0.5, 1].map((share, k) => [side * (half + walk + 0.25), CLAY_TOP + (wall - CLAY_TOP) * share, share * TurboClayPictures.EARTH_M, [0.78, 1, 0.92][k] * light])); });
  }

  vault(): TurboGeometry {
    const { ARCH } = TurboWarriorPit;
    return this.swept(i => { const { half, wall, rise, walk } = this.sizeAt(i), light = 0.82 + 0.18 * this.opened(i); return [Array.from({ length: ARCH + 1 }, (_, k) => { const angle = Math.PI * k / ARCH; return [Math.cos(angle) * (half + walk + 0.25), wall + Math.sin(angle) * rise, k / ARCH * TurboClayPictures.EARTH_M, light]; })]; });
  }

  floor(): TurboGeometry {
    return this.swept(i => { const { half } = this.sizeAt(i), light = this.pool(i), low = -this.sunk(i) - 0.12; return [[1, 0.6, 0.38, -0.38, -0.6, -1].map(share => [half * share, low, half * share, (Math.abs(share) > 0.9 ? 0.42 : 0.55) * light])]; });
  }

  ridgeSides(): TurboGeometry {
    const { half } = TurboWarriorPit.RIDGE;
    return this.ridge((low, high, lean) => [[[-half - 0.3 + lean, low, 0.42], [-half - 0.05 + lean, (low + high) / 2, 0.78], [-half + lean, high, 1.02]], [[half + lean, high, 1.02], [half + 0.05 + lean, (low + high) / 2, 0.78], [half + 0.3 + lean, low, 0.42]]]);
  }

  ridgeTops(): TurboGeometry {
    const { half } = TurboWarriorPit.RIDGE;
    return this.ridge((_, high, lean) => [[[-half + lean, high, 0.95], [-half * 0.5 + lean, high + 0.13, 1.1], [half * 0.5 + lean, high + 0.1, 1.1], [half + lean, high, 0.95]]]);
  }

  trusses(model: TurboRodModel): TurboGeometry {
    const { every, bays, deep, steel, purlins } = TurboWarriorPit.TRUSS, { CLAY_TOP } = TurboWarriorPit, spot = (i: number, off: number, up: number) => this.line.edgeAt(i, off, up).toArray();
    const chord = (i: number, inset: number, k: number, of: number) => { const { half, wall, rise, walk } = this.sizeAt(i), angle = Math.PI * k / of; return spot(i, Math.cos(angle) * (half + walk - inset * 0.6), wall + Math.sin(angle) * (rise - inset)); };
    for (let i = this.from + 2; i < this.to - every; i += every) {
      const { half, wall, walk } = this.sizeAt(i), open = this.opened(i), depth = 0.3 + (deep - 0.3) * open, thick = 0.1 + 0.03 * open, wide = half + walk;
      for (let k = 0; k < bays; k++) { model.rod(chord(i, depth, k, bays), chord(i, depth, k + 1, bays), thick, steel); if (open > 0.3) { model.rod(chord(i, depth, k, bays), chord(i, 0.1, k + 0.5, bays), 0.07, steel); model.rod(chord(i, 0.1, k + 0.5, bays), chord(i, depth, k + 1, bays), 0.07, steel); } }
      if (open > 0.3 && i + every * 2 < this.to) purlins.forEach(k => model.rod(chord(i, depth, k, bays), chord(i + every, 0.3 + (deep - 0.3) * this.opened(i + every), k, bays), 0.06, steel));
      [1, -1].forEach(side => {
        model.rod(spot(i, side * (wide - 0.1), open > 0.3 ? CLAY_TOP : -0.4), spot(i, side * (wide - 0.1), wall + 0.1), 0.24, steel);
        if (open < 0.99 || this.opened(i + every) < 0.99) return;
        [0, 2].forEach(step => model.rod(spot(i + step, side * (half + 0.45), CLAY_TOP), spot(i + step, side * (half + 0.45), CLAY_TOP + 1.1), 0.05, 0x5A4A3A, 3));
        [0.6, 1.1].forEach(up => model.rod(spot(i, side * (half + 0.45), CLAY_TOP + up), spot(i + every, side * (half + 0.45), CLAY_TOP + up), 0.05, 0x5A4A3A, 3));
      });
    }
    return model.take();
  }

  lamps(): TurboGeometry {
    const positions: number[] = [], index: number[] = [];
    for (let i = this.from + 2; i < this.to - 3; i += TurboWarriorPit.LAMPS.every) if (this.opened(i) < 0.3) [1, -1].forEach(side => {
      const { half, wall, rise } = this.sizeAt(i), first = positions.length / 3, off = half * 0.42, up = wall + rise * Math.sqrt(1 - 0.42 * 0.42) - 0.3;
      [[i, off], [i, off + 0.7], [i + 2, off], [i + 2, off + 0.7]].forEach(([at, x]) => { const e = this.line.edgeAt(at, side * x, up); positions.push(e.x, e.y, e.z); });
      index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
    });
    return new this.three.BufferGeometry().setAttribute("position", new this.three.Float32BufferAttribute(positions, 3)).setIndex(index);
  }

  figures(): TurboPitFigures {
    const { RANKS, TEAM, TEAM_GAP, TRENCH_EVERY, LOST_SHARE } = TurboWarriorPit, found: TurboPitFigures = { warriors: [], horses: [] };
    for (let i = this.from; i <= this.to; i++) {
      if (this.opened(i) < 0.999) continue;
      const row = (i - this.from) % TRENCH_EVERY;
      [1, -1].forEach(side => {
        if (!row) TEAM.forEach(off => found.horses.push(this.facing(i + 1, side * off)));
        RANKS.forEach(off => { if ((row < TEAM_GAP && off < 26) || Math.random() < LOST_SHARE) return; found.warriors.push(this.facing(i, side * (off + TurboRandom.between(-0.12, 0.12)))); });
      });
    }
    return found;
  }

  private ridge(section: (low: number, high: number, lean: number) => number[][][]): TurboGeometry {
    const { offs, tall, fine } = TurboWarriorPit.RIDGE;
    return this.swept(i => { const low = -this.sunk(i) - 0.2, light = this.pool(i), share = this.standingShare(i); return [1, -1].flatMap(side => offs.flatMap((off, k) => { const worn = this.worn(i, side * (k + 1)), high = low + 0.02 + tall * worn * share, lean = 0.16 * Math.sin(i * 0.43 + off * side); return section(low, high, lean).map(part => part.map(([x, up, shade]) => [side * off + x, up, x + up, shade * light])); })); }, fine);
  }

  private worn(i: number, which: number): number { const slow = Math.sin(i * 0.31 + which * 2.1) * Math.sin(i * 0.117 + which), quick = Math.sin(i * 2.9 + which * 5) * 0.045; return 0.92 + 0.08 * slow + quick - 0.34 * TurboIslandLand.smooth(Math.sin(i * 0.083 + which * 1.7), 0.9, 1); }

  private facing(i: number, off: number): TurboPitFigure { const s = this.line.points[i]; return { spot: this.line.edgeAt(i, off, -0.12 - this.sunk(i)), yaw: Math.atan2(-s.t.x, -s.t.z), light: this.pool(i) }; }

  private pool(i: number): number { const { every, low } = TurboWarriorPit.LAMPS, inside = Math.min(i - this.from, this.to - i) * this.line.step; return (low + (1 - low) * (0.5 + 0.5 * Math.cos((i - this.from - 3) * Math.PI * 2 / every))) * (0.7 + 0.3 * TurboIslandLand.smooth(inside, 0, 40)); }

  private standingShare(i: number): number { return TurboIslandLand.smooth(this.opened(i), 0.86, 1); }

  private swept(sections: (i: number) => number[][][], fine = 1): TurboGeometry {
    const surface = new TurboPitSurface(this.three, this.line), rows = Array.from({ length: (this.to - this.from) * fine + 1 }, (_, k) => ({ i: this.from + k / fine, parts: sections(this.from + k / fine) }));
    rows[0].parts.forEach((_, part) => surface.sheet(rows.map(({ i, parts }) => ({ i, along: (i - this.from) * this.line.step, spots: parts[part] }))));
    return surface.take();
  }

  private sizeAt(i: number): { half: number; wall: number; rise: number; walk: number } {
    const { MOUTH, HALL } = TurboWarriorPit, t = this.opened(i), mix = (a: number, b: number) => a + (b - a) * t;
    return { half: mix(MOUTH.half, HALL.half), wall: mix(MOUTH.wall, HALL.wall), rise: mix(MOUTH.rise, HALL.rise), walk: mix(MOUTH.walk, HALL.walk) };
  }
}
