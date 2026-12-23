class TurboPitPictures {
  static readonly TILE_M = 14;
  static readonly LEDGE_HALF_M = 8.4;

  constructor(private readonly tex: TurboTextureKit) {}

  trodden(): TurboTexture {
    return this.tex.cityCanvas(1024, 512, (c, w, h) => {
      const across = c.createLinearGradient(0, 0, w, 0); [[0, "#6B4A30"], [0.17, "#76543A"], [0.2, "#A27A54"], [0.5, "#B08960"], [0.8, "#A27A54"], [0.83, "#76543A"], [1, "#6B4A30"]].forEach(([at, color]) => across.addColorStop(at as number, color as string));
      c.fillStyle = across; c.fillRect(0, 0, w, h);
      [0.31, 0.39, 0.61, 0.69].forEach(at => { const rut = c.createLinearGradient((at - 0.022) * w, 0, (at + 0.022) * w, 0); rut.addColorStop(0, "rgba(74,48,28,0)"); rut.addColorStop(0.5, "rgba(74,48,28,0.5)"); rut.addColorStop(1, "rgba(74,48,28,0)"); c.fillStyle = rut; c.fillRect((at - 0.022) * w, 0, 0.044 * w, h); });
      for (let k = 0; k < 2600; k++) this.speck(c, w, h, k);
      for (let k = 0; k < 26; k++) this.crack(c, w, h);
    });
  }

  bareLedge(): TurboTexture {
    return this.tex.cityCanvas(512, 512, (c, w, h) => {
      const across = c.createLinearGradient(0, 0, w, 0); [[0, "#A27A54"], [0.5, "#B08960"], [1, "#A27A54"]].forEach(([at, color]) => across.addColorStop(at as number, color as string));
      c.fillStyle = across; c.fillRect(0, 0, w, h);
      [0.215, 0.335, 0.665, 0.785].forEach(at => { const x = at * w, rut = c.createLinearGradient(x - 17, 0, x + 17, 0); rut.addColorStop(0, "rgba(74,48,28,0)"); rut.addColorStop(0.5, "rgba(74,48,28,0.5)"); rut.addColorStop(1, "rgba(74,48,28,0)"); c.fillStyle = rut; c.fillRect(x - 17, 0, 34, h); });
      for (let k = 0; k < 1300; k++) this.speck(c, w, h, k);
      for (let k = 0; k < 13; k++) this.crack(c, w, h);
    });
  }

  warning(): TurboTexture {
    return this.tex.cityCanvas(512, 256, (c, w, h) => {
      c.fillStyle = "#F2C230"; c.fillRect(0, 0, w, h); c.strokeStyle = "#2A1A10"; c.lineWidth = 14; c.strokeRect(14, 14, w - 28, h - 28);
      c.fillStyle = "#2A1A10"; c.beginPath(); c.moveTo(110, 56); c.lineTo(182, 196); c.lineTo(38, 196); c.closePath(); c.fill();
      c.fillStyle = "#F2C230"; c.fillRect(102, 100, 16, 52); c.fillRect(102, 164, 16, 16);
      c.fillStyle = "#2A1A10"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = 'bold 66px "Nanum Gothic", "Malgun Gothic", sans-serif'; c.fillText("난간 없음", 342, 100);
      c.font = 'bold 44px "Nanum Gothic", "Malgun Gothic", sans-serif'; c.fillText("떨어짐 주의", 342, 172);
    });
  }

  edging(ground: string, odd: string, even: string): TurboTexture {
    return this.tex.cityCanvas(128, 256, (c, w, h) => {
      c.fillStyle = ground; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 4; k++) { c.fillStyle = k % 2 ? odd : even; c.fillRect(6, k * h / 4 + 4, w - 12, h / 4 - 8); }
    });
  }

  private speck(c: CanvasRenderingContext2D, w: number, h: number, k: number): void {
    const x = Math.random() * w, y = Math.random() * h, r = 0.8 + Math.random() * (k % 9 ? 3 : 12);
    c.fillStyle = k % 9 === 0 ? "rgba(92,62,38,0.14)" : k % 2 ? "rgba(214,178,132,0.35)" : "rgba(62,40,24,0.35)"; c.beginPath(); c.ellipse(x, y, r, r * 0.8, 0, 0, 7); c.fill();
  }

  private crack(c: CanvasRenderingContext2D, w: number, h: number): void {
    let x = Math.random() * w, y = 60 + Math.random() * (h - 120); c.strokeStyle = "rgba(58,36,20,0.45)"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 34; y += (Math.random() - 0.5) * 20; c.lineTo(x, y); } c.stroke();
  }
}

interface TurboPitRow { i: number; along: number; spots: number[][] }
interface TurboPitFigure { spot: TurboPoint; yaw: number; light: number }
interface TurboPitFigures { near: TurboPitFigure[]; far: TurboPitFigure[]; horses: TurboPitFigure[] }

class TurboPitSurface {
  private readonly positions: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private readonly index: number[] = [];

  constructor(private readonly three: ThreeModule, private readonly line: TurboCourseLine) {}

  sheet(rows: TurboPitRow[]): void {
    const first = this.positions.length / 3, across = rows[0].spots.length, { EARTH_M } = TurboClayPictures;
    rows.forEach(({ i, along, spots }) => spots.forEach(([off, up, reach, shade]) => { const e = this.line.edgeAt(i, off, up); this.positions.push(e.x, e.y, e.z); this.uvs.push(along / EARTH_M, reach / EARTH_M); this.colors.push(shade, shade, shade); }));
    for (let row = 0; row < rows.length - 1; row++) for (let k = 0; k < across - 1; k++) { const a = first + row * across + k, b = a + across; this.index.push(a, b, a + 1, a + 1, b, b + 1); }
  }

  take(): TurboGeometry {
    const geometry = new this.three.BufferGeometry(), put = (name: string, list: number[], items: number) => geometry.setAttribute(name, new this.three.Float32BufferAttribute(list, items));
    put("position", this.positions, 3); put("uv", this.uvs, 2); put("color", this.colors, 3);
    return geometry.setIndex(this.index);
  }
}

class TurboWarriorPit {
  static readonly MOUTH = { half: 12.6, wall: 4.2, rise: 5.2 };
  static readonly HALL = { half: 33, wall: 7.5, rise: 5 };
  static readonly NARROW_M = 62;
  static readonly WIDEN_M = 55;
  static readonly ARCH = 18;
  static readonly ROWS = { near: [15.6], far: [17.9, 23.4, 25.7], gap: 5 };
  static readonly RIDGE = { offs: [20.6, 28], half: 0.75, tall: 1.5 };
  static readonly FRAME = { every: 4, log: 0.17 };
  static readonly LAMPS = { every: 6, low: 0.62 };
  static readonly TRENCH_EVERY = 22;
  static readonly SINK_M = 20;
  static readonly SIGNS = { before: [55, 6], off: 14.4, up: 3.4 };
  static readonly SHOULDER_HALF_M = 12.6;
  readonly ledge: number[];

  constructor(private readonly three: ThreeModule, private readonly line: TurboCourseLine, private readonly from: number, private readonly to: number) {
    const { ledge } = line.def;
    this.ledge = ledge ? [line.indexAt(ledge.from), line.indexAt(ledge.to)] : [];
  }

  sunk(i: number): number {
    if (!this.ledge.length) return 0;
    const outside = Math.max(0, this.ledge[0] - i, i - this.ledge[1]) * this.line.step;
    return TurboLedgeFall.DEPTH_M * (1 - TurboIslandLand.smooth(outside, 0, TurboWarriorPit.SINK_M));
  }

  bank(): TurboGeometry {
    const [first, last] = this.ledge, reach = Math.ceil(TurboWarriorPit.SINK_M / this.line.step), surface = new TurboPitSurface(this.three, this.line), wide = TurboWarriorPit.SHOULDER_HALF_M, bare = TurboPitPictures.LEDGE_HALF_M;
    const run = (a: number, b: number, off: number) => Array.from({ length: b - a + 1 }, (_, k) => [a + k, off]);
    [1, -1].forEach(side => [run(first - reach, first, wide), [[first, wide], [first, bare]], run(first, last, bare), [[last, bare], [last, wide]], run(last, last + reach, wide)].forEach(part => surface.sheet(part.map(([i, off], k) => ({ i, along: part.length === 2 ? k * (wide - bare) : i * this.line.step, spots: [0.05, -this.sunk(i) - 0.2].map(up => [side * off, up, -up, up < 0 ? 0.72 : 1.05]) })))));
    return surface.take();
  }

  signs(): Array<{ spot: TurboPoint; yaw: number }> {
    const { before, off, up } = TurboWarriorPit.SIGNS;
    return before.flatMap(metres => [1, -1].map(side => { const i = this.ledge[0] - Math.round(metres / this.line.step), s = this.line.points[i]; return { spot: this.line.edgeAt(i, side * off, up), yaw: Math.atan2(-s.t.x, -s.t.z) }; }));
  }

  opened(i: number): number {
    const inside = Math.min(i - this.from, this.to - i) * this.line.step;
    return TurboIslandLand.smooth(inside, TurboWarriorPit.NARROW_M, TurboWarriorPit.NARROW_M + TurboWarriorPit.WIDEN_M);
  }

  walls(): TurboGeometry {
    return this.swept(i => { const { half, wall } = this.sizeAt(i), sunk = this.sunk(i), light = this.pool(i); return [1, -1].map(side => [-0.4 - sunk, 1.6, wall].map((up, k) => [side * half, up, -up, [0.62, 0.95, 0.7][k] * light])); });
  }

  vault(): TurboGeometry {
    const { ARCH } = TurboWarriorPit;
    return this.swept(i => { const { half, wall, rise } = this.sizeAt(i), light = 0.6 + 0.4 * this.pool(i); return [Array.from({ length: ARCH + 1 }, (_, k) => { const angle = Math.PI * k / ARCH; return [Math.cos(angle) * half, wall + Math.sin(angle) * rise, k / ARCH * TurboClayPictures.EARTH_M, light]; })]; });
  }

  floor(): TurboGeometry {
    return this.swept(i => { const { half } = this.sizeAt(i), light = this.pool(i), low = -this.sunk(i) - 0.12; return [[1, 0.6, 0.38, -0.38, -0.6, -1].map(share => [half * share, low, half * share, (Math.abs(share) > 0.9 ? 0.6 : 0.88) * light])]; });
  }

  ridges(): TurboGeometry {
    const { offs, half, tall } = TurboWarriorPit.RIDGE;
    return this.swept(i => { const low = -this.sunk(i) - 0.2, high = low + 0.02 + tall * this.standingShare(i), light = this.pool(i); return [1, -1].flatMap(side => offs.map(off => [[-half - 0.12, low, 0.6], [-half, high, 1], [half, high, 1.08], [half + 0.12, low, 0.6]].map(([x, up, shade], k) => [side * off + x, up, k < 2 ? k * tall : tall + (k - 2) * tall + 1, shade * light]))); });
  }

  frames(model: TurboRodModel): TurboGeometry {
    const { every, log } = TurboWarriorPit.FRAME, { offs, half, tall } = TurboWarriorPit.RIDGE, spot = (i: number, off: number, up: number) => this.line.edgeAt(i, off, up).toArray();
    for (let i = this.from + 2; i < this.to - 1; i += every) {
      const { half: wide, wall, rise } = this.sizeAt(i), sunk = this.sunk(i), steel = this.opened(i) > 0.5, tone = steel ? 0x4A4640 : 0x6B4A2C, arch = Array.from({ length: 11 }, (_, k) => { const angle = Math.PI * k / 10; return [Math.cos(angle) * (wide - 0.25), wall + Math.sin(angle) * (rise - 0.2)]; });
      arch.slice(1).forEach(([x, up], k) => model.rod(spot(i, arch[k][0], arch[k][1]), spot(i, x, up), steel ? 0.2 : 0.3, tone));
      [1, -1].forEach(side => { model.rod(spot(i, side * (wide - 0.35), -0.4 - sunk), spot(i, side * (wide - 0.35), wall + 0.1), 0.38, 0x7A5433, 6); if (this.standingShare(i) > 0.99) offs.forEach(off => [0, 2].forEach(step => model.rod(spot(i + step, side * off - half - 0.35, tall - this.sunk(i + step) - 0.1), spot(i + step, side * off + half + 0.35, tall - this.sunk(i + step) - 0.1), log, step ? 0x5F4226 : 0x74512F, 6))); });
    }
    return model.take();
  }

  lamps(): TurboGeometry {
    const positions: number[] = [], index: number[] = [];
    for (let i = this.from + 2; i < this.to - 3; i += TurboWarriorPit.LAMPS.every) [1, -1].forEach(side => {
      const { half, wall, rise } = this.sizeAt(i), first = positions.length / 3, off = half * 0.42, up = wall + rise * Math.sqrt(1 - 0.42 * 0.42) - 0.3;
      [[i, off], [i, off + 0.7], [i + 2, off], [i + 2, off + 0.7]].forEach(([at, x]) => { const e = this.line.edgeAt(at, side * x, up); positions.push(e.x, e.y, e.z); });
      index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
    });
    return new this.three.BufferGeometry().setAttribute("position", new this.three.Float32BufferAttribute(positions, 3)).setIndex(index);
  }

  figures(): TurboPitFigures {
    const { near, far, gap } = TurboWarriorPit.ROWS, found: TurboPitFigures = { near: [], far: [], horses: [] };
    for (let i = this.from; i <= this.to; i++) {
      if (this.opened(i) < 0.999) continue;
      const row = (i - this.from) % TurboWarriorPit.TRENCH_EVERY; if (row > 0 && row < gap) continue;
      [1, -1].forEach(side => { if (row) { near.forEach(off => found.near.push(this.facing(i, side * off))); far.filter((_, k) => !k || i % 2).forEach(off => found.far.push(this.facing(i, side * off))); } else near.concat(far).forEach(off => found.horses.push(this.facing(i + 1, side * off))); });
    }
    return found;
  }

  private facing(i: number, off: number): TurboPitFigure { const s = this.line.points[i]; return { spot: this.line.edgeAt(i, off, -0.12 - this.sunk(i)), yaw: Math.atan2(-s.t.x, -s.t.z), light: this.pool(i) }; }

  private pool(i: number): number { const { every, low } = TurboWarriorPit.LAMPS, inside = Math.min(i - this.from, this.to - i) * this.line.step; return (low + (1 - low) * (0.5 + 0.5 * Math.cos((i - this.from - 3) * Math.PI * 2 / every))) * (0.7 + 0.3 * TurboIslandLand.smooth(inside, 0, 40)); }

  private standingShare(i: number): number { return TurboIslandLand.smooth(this.opened(i), 0.86, 1); }

  private swept(sections: (i: number) => number[][][]): TurboGeometry {
    const surface = new TurboPitSurface(this.three, this.line), rows = Array.from({ length: this.to - this.from + 1 }, (_, k) => ({ i: this.from + k, parts: sections(this.from + k) }));
    rows[0].parts.forEach((_, part) => surface.sheet(rows.map(({ i, parts }) => ({ i, along: (i - this.from) * this.line.step, spots: parts[part] }))));
    return surface.take();
  }

  private sizeAt(i: number): { half: number; wall: number; rise: number } {
    const { MOUTH, HALL } = TurboWarriorPit, t = this.opened(i), mix = (a: number, b: number) => a + (b - a) * t;
    return { half: mix(MOUTH.half, HALL.half), wall: mix(MOUTH.wall, HALL.wall), rise: mix(MOUTH.rise, HALL.rise) };
  }
}
