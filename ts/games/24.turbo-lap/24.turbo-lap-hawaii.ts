class TurboHeightField {
  readonly columns: number;
  readonly rows: number;
  readonly values: Float32Array;

  constructor(readonly x0: number, readonly z0: number, width: number, depth: number, readonly cell: number, heightAt: (x: number, z: number) => number) {
    this.columns = Math.ceil(width / cell) + 1; this.rows = Math.ceil(depth / cell) + 1;
    this.values = new Float32Array(this.columns * this.rows);
    for (let row = 0; row < this.rows; row++) for (let column = 0; column < this.columns; column++) this.values[row * this.columns + column] = heightAt(x0 + column * cell, z0 + row * cell);
  }

  valueAt(column: number, row: number): number {
    return this.values[Math.max(0, Math.min(this.rows - 1, row)) * this.columns + Math.max(0, Math.min(this.columns - 1, column))];
  }

  sample(x: number, z: number): number {
    const u = (x - this.x0) / this.cell, v = (z - this.z0) / this.cell, column = Math.floor(u), row = Math.floor(v), a = u - column, b = v - row;
    const near = this.valueAt(column, row) * (1 - a) + this.valueAt(column + 1, row) * a, far = this.valueAt(column, row + 1) * (1 - a) + this.valueAt(column + 1, row + 1) * a;
    return near * (1 - b) + far * b;
  }
}

class TurboIslandLand {
  static readonly FRAME = { x: -900, z: -480, width: 1700, depth: 1320 };
  static readonly CELL = 9;
  static readonly SPACIOUS_CELL = 45;
  static readonly SEA_LEVEL = 0;
  static readonly SEA_BED = -9;
  static readonly ROAD_SINK = 0.8;
  static readonly COAST: readonly number[][] = [
    [-730, 210], [-745, 400], [-660, 545], [-575, 590], [-510, 632], [-300, 640], [-105, 636], [-20, 606], [60, 612], [135, 628], [225, 566], [330, 580], [430, 522], [545, 478],
    [596, 420], [604, 330], [580, 262], [592, 178], [558, 118], [540, 30], [532, -66], [450, -112], [352, -88], [262, -48], [150, -62], [60, -104], [-20, -140], [-52, -196],
    [-46, -286], [-120, -314], [-300, -318], [-480, -314], [-556, -290], [-552, -236], [-505, -130], [-610, 10], [-700, 100]
  ];
  static readonly DRY_SLOPE = { x: -430, z: 330, from: 210, to: 380 };
  static readonly REEF = { edge: 18, edgeDepth: 1.6, end: 155 };
  static readonly MOUNTAINS = { height: 175, clearOfRoad: 34, fullAt: 185, southEdge: 190, northFull: 40, westEdge: -430, eastFull: -130 };
  readonly field: TurboHeightField;
  private readonly spacious: TurboHeightField;

  constructor(private readonly line: TurboCourseLine) {
    const { x, z, width, depth } = TurboIslandLand.FRAME;
    this.spacious = new TurboHeightField(x, z, width, depth, TurboIslandLand.SPACIOUS_CELL, (px, pz) => this.roadHeight(px, pz, Infinity, 2, 55));
    this.field = new TurboHeightField(x, z, width, depth, TurboIslandLand.CELL, (px, pz) => this.shape(px, pz));
  }

  heightAt(x: number, z: number): number { return this.field.sample(x, z); }

  slopeAt(x: number, z: number): number {
    const reach = TurboIslandLand.CELL;
    return Math.hypot(this.heightAt(x + reach, z) - this.heightAt(x - reach, z), this.heightAt(x, z + reach) - this.heightAt(x, z - reach)) / (reach * 2);
  }

  inlandOf(x: number, z: number): number {
    const coast = TurboIslandLand.COAST;
    let nearest = Infinity, inside = false;
    for (let i = 0, j = coast.length - 1; i < coast.length; j = i++) {
      const [ax, az] = coast[j], [bx, bz] = coast[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      nearest = Math.min(nearest, Math.hypot(x - ax - dx * t, z - az - dz * t));
      if ((bz > z) !== (az > z) && x < (ax - bx) * (z - bz) / (az - bz) + bx) inside = !inside;
    }
    return (inside ? nearest : -nearest) + (this.noise(x / 60, z / 60) - 0.5) * 16;
  }

  private shape(x: number, z: number): number {
    const inland = this.inlandOf(x, z), beach = inland > 0 ? Math.min(4, inland * 0.13) : this.reefFloor(-inland), near = this.line.grid.nearestWithin(x, z, 230), away = near ? Math.sqrt(near.d2) : 230;
    const upland = Math.max(3.6, this.spacious.sample(x, z) * 0.86) + this.mountains(x, z, away);
    const natural = beach + (upland - beach) * TurboIslandLand.smooth(inland, 14, 74);
    const reach = inland < 0 || this.dryness(x, z) > 0.5 ? 38 : 62, onRoad = 1 - TurboIslandLand.smooth(away, 16, reach);
    if (onRoad <= 0) return natural;
    return natural + (this.roadHeight(x, z, 90, 6, 2) - TurboIslandLand.ROAD_SINK - natural) * onRoad;
  }

  dryness(x: number, z: number): number { const slope = TurboIslandLand.DRY_SLOPE; return 1 - TurboIslandLand.smooth(Math.hypot(x - slope.x, z - slope.z), slope.from, slope.to); }

  private reefFloor(out: number): number {
    const { edge, edgeDepth, end } = TurboIslandLand.REEF;
    if (out < edge) return -edgeDepth * out / edge;
    return -edgeDepth + (TurboIslandLand.SEA_BED + edgeDepth) * Math.min(1, (out - edge) / (end - edge));
  }

  private roadHeight(x: number, z: number, reach: number, power: number, soften: number): number {
    let sum = 0, total = 0;
    const add = (y: number, d2: number) => { const weight = 1 / Math.pow(d2 + soften * soften, power / 2); sum += y * weight; total += weight; };
    if (reach === Infinity) this.line.points.forEach((s, i) => { if (i % 8 === 0) add(s.p.y, (s.p.x - x) ** 2 + (s.p.z - z) ** 2); });
    else this.line.grid.sumWithin(x, z, reach, (p, d2) => add(p.y, d2));
    return total ? sum / total : 0;
  }

  private mountains(x: number, z: number, away: number): number {
    const { height, clearOfRoad, fullAt, southEdge, northFull, westEdge, eastFull } = TurboIslandLand.MOUNTAINS;
    const ridges = this.ridge(x / 150 + 3.1, z / 210) * 0.62 + this.ridge(x / 62, z / 80 + 9.4) * 0.27 + this.ridge(x / 27, z / 31) * 0.11;
    return height * TurboIslandLand.smooth(away, clearOfRoad, fullAt) * (0.1 + 0.9 * TurboIslandLand.smooth(-z, -southEdge, -northFull)) * (1 - this.dryness(x, z)) * (0.12 + 0.88 * TurboIslandLand.smooth(x, westEdge, eastFull)) * (0.32 + ridges);
  }

  private ridge(x: number, z: number): number { const k = 1 - Math.abs(this.noise(x, z) * 2 - 1); return k * k; }

  private noise(x: number, z: number): number {
    const cx = Math.floor(x), cz = Math.floor(z), a = TurboIslandLand.smooth(x - cx, 0, 1), b = TurboIslandLand.smooth(z - cz, 0, 1);
    const near = this.speck(cx, cz) * (1 - a) + this.speck(cx + 1, cz) * a, far = this.speck(cx, cz + 1) * (1 - a) + this.speck(cx + 1, cz + 1) * a;
    return near * (1 - b) + far * b;
  }

  private speck(x: number, z: number): number { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }

  static smooth(value: number, from: number, to: number): number { const k = Math.max(0, Math.min(1, (value - from) / (to - from))); return k * k * (3 - 2 * k); }
}

class TurboHawaiiMaterials {
  private made: TurboHawaiiMaterialSet | null = null;

  constructor(private readonly three: ThreeModule, private readonly tex: TurboTextureKit, private readonly common: TurboCommonMaterials) {}

  get(): TurboHawaiiMaterialSet { return this.made || (this.made = this.make()); }

  private make() {
    const std = (params: TurboMaterialParams) => new this.three.MeshStandardMaterial(params), both = this.three.DoubleSide;
    const grain = this.tex.srgbCanvas(256, 256, (c, w, h) => {
      c.fillStyle = "#D8D8D8"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 5200; i++) { const light = Math.random() < 0.5; c.fillStyle = (light ? "rgba(255,255,255," : "rgba(70,70,70,") + TurboRandom.between(0.05, 0.22).toFixed(2) + ")"; const s = TurboRandom.between(1, 5); c.fillRect(TurboRandom.between(0, w), TurboRandom.between(0, h), s, s); }
    }, [1, 1]);
    return {
      land: this.tex.worldUvMaterial({ map: grain, vertexColors: true, roughness: 0.96 }, 7, true),
      sidewalk: this.tex.worldUvMaterial({ map: grain, color: 0xD9C196, roughness: 0.96 }, 5, false),
      concrete: std({ color: 0x5A5048, roughness: 0.95, side: both }),
      deck: std({ color: 0x5A5048, roughness: 0.95, side: both }),
      barrier: std({ map: this.common.real.get("stone_block"), normalMap: this.common.real.get("stone_blockN"), color: 0xD8CFC4, roughness: 0.9, side: both }),
      farHill: std({ vertexColors: true, color: 0xF0C49A, roughness: 1 }),
      rail: std({ color: 0xE9E4D8, roughness: 0.7, side: both }),
      railPost: std({ color: 0x6B5644, roughness: 0.9 }),
      homeWall: std({ color: 0xE9E3D6, roughness: 0.9 }),
      homeRoof: std({ color: 0xFFFFFF, roughness: 0.85 }),
      yellow: std({ color: 0xE8B21E, roughness: 0.7 }),
      lamp: this.common.pole,
      glass: this.common.pole
    };
  }
}

type TurboHawaiiMaterialSet = ReturnType<TurboHawaiiMaterials["make"]>;

class TurboIslandSea {
  static readonly SPAN = 22000;
  static readonly CHART = 256;
  static readonly DEEP_AT = 9;
  readonly mesh: Three<"Mesh">;
  private readonly clock = { value: 0 };

  constructor(three: ThreeModule, tex: TurboTextureKit, land: TurboIslandLand, sunset: TurboSunset) {
    const { x, z, width, depth } = TurboIslandLand.FRAME, ripples = TurboIslandSea.choppyNormal(tex);
    const material = new three.ShaderMaterial({
      toneMapped: false,
      uniforms: Object.assign({
        clock: this.clock, ripples: { value: ripples }, chart: { value: TurboIslandSea.depthChart(three, land) },
        chartFrame: { value: new three.Vector4(x, z, 1 / width, 1 / depth) }
      }, sunset.uniforms),
      vertexShader: `
        varying vec3 vSpot;
        void main() { vec4 spot = modelMatrix * vec4(position, 1.0); vSpot = spot.xyz; gl_Position = projectionMatrix * viewMatrix * spot; }`,
      fragmentShader: TurboSunset.SKY_GLSL + `
        uniform float clock;
        uniform sampler2D ripples;
        uniform sampler2D chart;
        uniform vec4 chartFrame;
        varying vec3 vSpot;
        void main() {
          vec3 look = vSpot - cameraPosition;
          float far = length(look);
          look /= far;
          vec2 wide = texture2D(ripples, mat2(0.8, 0.6, -0.6, 0.8) * vSpot.xz * 0.0043 + vec2(clock * 0.006, clock * 0.004)).xy;
          vec2 fine = texture2D(ripples, vSpot.xz * 0.019 - vec2(clock * 0.011, clock * -0.008)).xy;
          vec2 tilt = (wide + fine - 1.0) * 0.55 / (1.0 + far * 0.004);
          vec3 up = normalize(vec3(tilt.x, 1.0, tilt.y));
          vec3 mirrored = reflect(look, up); mirrored.y = abs(mirrored.y);
          vec2 at = (vSpot.xz - chartFrame.xy) * chartFrame.zw;
          float inChart = step(0.0, at.x) * step(at.x, 1.0) * step(0.0, at.y) * step(at.y, 1.0);
          float deep = mix(1.0, texture2D(chart, clamp(at, 0.0, 1.0)).r, inChart);
          vec3 body = mix(vec3(0.10, 0.56, 0.55), vec3(0.008, 0.085, 0.25), smoothstep(0.08, 0.95, deep));
          body = mix(body, body * vec3(0.55, 0.36, 0.42), dusk);
          float glance = 0.03 + mix(0.5, 0.8, dusk) * pow(1.0 - max(dot(-look, up), 0.0), 5.0);
          vec3 above = mix(mix(dayHaze, vec3(0.13, 0.27, 0.62), smoothstep(0.0, 0.5, mirrored.y)), duskSky(mirrored), dusk);
          vec3 color = mix(body, above, glance);
          float toSun = max(dot(mirrored, sunDirection), 0.0);
          color += mix(vec3(0.9), vec3(1.0, 0.52, 0.2), dusk) * (pow(toSun, 260.0) * 0.9 + pow(toSun, 34.0) * 0.3 * dusk);
          float wash = 0.10 + 0.045 * sin(clock * 0.9 + (wide.x + wide.y) * 9.0);
          float foam = smoothstep(wash, wash - 0.05, deep) * smoothstep(0.25, 0.75, fine.x + wide.y * 0.6);
          float swell = fract(deep * 4.2 + clock * 0.045 + (wide.x - 0.5) * 0.5);
          float crest = smoothstep(0.0, 0.03, swell) * smoothstep(0.2, 0.05, swell) * smoothstep(0.17, 0.28, deep) * smoothstep(0.92, 0.6, deep);
          foam = max(foam, crest * smoothstep(0.46, 0.62, wide.y * 0.75 + fine.y * 0.25 + 0.04));
          color = mix(color, mix(vec3(0.93, 0.97, 0.98), vec3(0.95, 0.66, 0.52), dusk), foam * 0.8);
          color = mix(color, hazeAt(look), smoothstep(2200.0, 9000.0, far) * mix(0.6, 1.0, dusk));
          gl_FragColor = vec4(min(color, vec3(1.0)), 1.0);
          #include <colorspace_fragment>
        }`
    });
    this.mesh = new three.Mesh(new three.PlaneGeometry(TurboIslandSea.SPAN, TurboIslandSea.SPAN).rotateX(-Math.PI / 2), material);
    this.mesh.position.y = TurboIslandLand.SEA_LEVEL; this.mesh.frustumCulled = false; this.mesh.renderOrder = TurboScenery.DRAW_LAST;
  }

  flow(seconds: number): void { this.clock.value = seconds % 3600; }

  private static choppyNormal(tex: TurboTextureKit): Three<"Texture"> {
    const size = 256, lattice = Array.from({ length: 64 * 64 }, () => Math.random());
    const layer = (x: number, y: number, cells: number) => {
      const u = x / size * cells, v = y / size * cells, column = Math.floor(u), row = Math.floor(v), a = TurboIslandLand.smooth(u - column, 0, 1), b = TurboIslandLand.smooth(v - row, 0, 1);
      const at = (c: number, r: number) => lattice[(r % cells) * 64 + (c % cells)];
      return (at(column, row) * (1 - a) + at(column + 1, row) * a) * (1 - b) + (at(column, row + 1) * (1 - a) + at(column + 1, row + 1) * a) * b;
    };
    return tex.heightNormal(size, size, (x, y) => layer(x, y, 9) * 2.6 + layer(x, y, 21) * 1.2 + layer(x, y, 47) * 0.5, 3);
  }

  private static depthChart(three: ThreeModule, land: TurboIslandLand): Three<"DataTexture"> {
    const size = TurboIslandSea.CHART, { x, z, width, depth } = TurboIslandLand.FRAME, data = new Uint8Array(size * size * 4);
    for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
      const below = TurboIslandLand.SEA_LEVEL - land.heightAt(x + (column + 0.5) / size * width, z + (row + 0.5) / size * depth);
      data[(row * size + column) * 4] = Math.max(0, Math.min(1, below / TurboIslandSea.DEEP_AT)) * 255;
    }
    const chart = new three.DataTexture(data, size, size); chart.magFilter = chart.minFilter = three.LinearFilter; chart.needsUpdate = true;
    return chart;
  }
}

class TurboHawaiiScenery extends TurboScenery {
  static readonly CHUNK_CELLS = 24;
  static readonly WAIKIKI = { x0: -480, x1: -80, z: 594 };
  static readonly TURTLE_BEACH = { x0: -520, x1: -90, z: -270 };
  static readonly SUNSET_VIEW = { x: -425, z: -270, half: 34 };
  static readonly SCATTER = { palms: 260, trees: 640, attempts: 9000 };
  static readonly BUSHES = { x0: -700, x1: -190, z0: 120, z1: 500, count: 330 };
  static readonly VILLAGE = { x0: -330, x1: 30, z0: 330, z1: 560, count: 130, tries: 1600, roofs: [0x9A4F38, 0x6E5A4C, 0x8A8C8E, 0xB5714A] };
  static readonly FAR_HILLS: readonly TurboHill[] = [
    { x: 1780, z: 130, r: 360, h: 290, pow: 0.95, seed: 2.2 },
    { x: 1950, z: 640, r: 400, h: 150, pow: 0.42, seed: 4.1 },
    { x: 1900, z: -420, r: 620, h: 150, pow: 0.9, seed: 6.4 },
    { x: 1650, z: -1050, r: 700, h: 260, pow: 1, seed: 8.3 }
  ];
  protected readonly materials: TurboHawaiiMaterialSet;
  private readonly land: TurboIslandLand;
  private readonly sea: TurboIslandSea;

  constructor(kit: TurboCityKit, line: TurboCourseLine, shelf: TurboHawaiiMaterials, sunset: TurboSunset) {
    super(kit, line);
    this.materials = shelf.get();
    this.land = new TurboIslandLand(line);
    this.sea = new TurboIslandSea(this.three, this.tex, this.land, sunset);
  }

  protected baseHeight(x: number, z: number): number { return this.land.heightAt(x, z); }

  protected coveredMaterials(): TurboMaterial[] { return [this.materials.land]; }

  protected build(): void {
    this.buildRoadSurface();
    this.buildRiverRoadside({ z0: Infinity, z1: -Infinity, water: 0 }, true, () => 2.4);
    [[0.12, 0.3], [-0.12, -0.3]].forEach(([a, b]) => { this.ribbon(this.group, this.line.band(a, b, 0.064, 0.064), 1, this.materials.yellow).receiveShadow = true; });
    this.buildLand();
    this.buildFarHills();
    this.buildVillage();
    this.group.add(this.sea.mesh);
    this.animations.push(seconds => this.sea.flow(seconds));
    this.plantTrees(this.roadsidePalms().concat(this.scatteredTrees(), this.drySlopeBushes()));
  }

  private buildLand(): void {
    const field = this.land.field, size = TurboHawaiiScenery.CHUNK_CELLS;
    for (let row = 0; row < field.rows - 1; row += size) for (let column = 0; column < field.columns - 1; column += size) this.buildLandChunk(column, row, Math.min(field.columns - 1, column + size), Math.min(field.rows - 1, row + size));
  }

  protected buildGuard(edge: TurboPoint[]): void {
    this.group.add(this.wallStrip(edge, 0.62, 0.98, this.materials.rail));
    const posts = new this.three.InstancedMesh(new this.three.BoxGeometry(0.22, 1.2, 0.22).translate(0, 0.4, 0), this.materials.railPost, edge.length), matrix = new this.three.Matrix4();
    edge.forEach((at, k) => posts.setMatrixAt(k, matrix.makeTranslation(at.x, at.y, at.z)));
    posts.frustumCulled = false; this.group.add(posts);
  }

  private buildFarHills(): void {
    TurboHawaiiScenery.FAR_HILLS.forEach(hill => { const far = this.mesh(this.group, this.shapes.hillGeometry(hill, false), this.materials.farHill, hill.x, -4, hill.z); far.castShadow = far.receiveShadow = false; });
  }

  private buildVillage(): void {
    const { x0, x1, z0, z1, count, tries, roofs } = TurboHawaiiScenery.VILLAGE, homes: TurboPoint[] = [];
    for (let n = 0; n < tries && homes.length < count; n++) {
      const x = TurboRandom.between(x0, x1), z = TurboRandom.between(z0, z1);
      if (this.line.near(x, z, 36) || this.land.slopeAt(x, z) > 0.4 || homes.some(home => Math.hypot(home.x - x, home.z - z) < 17)) continue;
      homes.push(new this.three.Vector3(x, this.land.heightAt(x, z) - 1.2, z));
    }
    const walls = new this.three.InstancedMesh(new this.three.BoxGeometry(9, 5.4, 7).translate(0, 2.7, 0), this.materials.homeWall, homes.length);
    const tops = new this.three.InstancedMesh(new this.three.ConeGeometry(7.4, 2.8, 4).rotateY(Math.PI / 4).scale(1, 1, 0.8).translate(0, 6.8, 0), this.materials.homeRoof, homes.length);
    const matrix = new this.three.Matrix4(), turn = new this.three.Quaternion(), size = new this.three.Vector3(), color = new this.three.Color();
    homes.forEach((home, k) => {
      matrix.compose(home, turn.setFromAxisAngle(this.up, TurboRandom.between(0, 6.28)), size.setScalar(TurboRandom.between(0.85, 1.35)));
      walls.setMatrixAt(k, matrix); tops.setMatrixAt(k, matrix); tops.setColorAt(k, color.setHex(roofs[k % roofs.length]));
    });
    [walls, tops].forEach(part => { part.computeBoundingSphere(); this.group.add(part); });
  }

  private buildLandChunk(c0: number, r0: number, c1: number, r1: number): void {
    const field = this.land.field, across = c1 - c0 + 1, positions: number[] = [], normals: number[] = [], colors: number[] = [], index: number[] = [], color = new this.three.Color(), normal = new this.three.Vector3();
    for (let row = r0; row <= r1; row++) for (let column = c0; column <= c1; column++) {
      const x = field.x0 + column * field.cell, z = field.z0 + row * field.cell, y = field.valueAt(column, row);
      normal.set(field.valueAt(column - 1, row) - field.valueAt(column + 1, row), field.cell * 2, field.valueAt(column, row - 1) - field.valueAt(column, row + 1)).normalize();
      this.paintGround(color, x, y, z, normal.y);
      positions.push(x, y, z); normals.push(normal.x, normal.y, normal.z); colors.push(color.r, color.g, color.b);
    }
    for (let row = r0; row < r1; row++) for (let column = c0; column < c1; column++) {
      if (Math.max(field.valueAt(column, row), field.valueAt(column + 1, row), field.valueAt(column, row + 1), field.valueAt(column + 1, row + 1)) < -4) continue;
      const a = (row - r0) * across + column - c0, b = a + 1, c = a + across, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
    if (!index.length) return;
    const geometry = new this.three.BufferGeometry();
    geometry.setAttribute("position", new this.three.Float32BufferAttribute(positions, 3)); geometry.setAttribute("normal", new this.three.Float32BufferAttribute(normals, 3)); geometry.setAttribute("color", new this.three.Float32BufferAttribute(colors, 3));
    geometry.setIndex(index);
    const mesh = new this.three.Mesh(geometry, this.materials.land); mesh.receiveShadow = true; mesh.renderOrder = TurboScenery.DRAW_LAST; this.group.add(mesh);
  }

  private paintGround(color: Three<"Color">, x: number, y: number, z: number, upright: number): void {
    const smooth = TurboIslandLand.smooth, patch = this.shapes.hash3(Math.round(x / 9), 0, Math.round(z / 9));
    const dry = this.land.dryness(x, z);
    color.setHex(0x40682F).lerp(this.shade(0x57803A), patch * 0.6).lerp(this.shade(patch > 0.6 ? 0x5F6334 : 0x8F7340), dry * 0.85);
    color.lerp(this.shade(dry > 0.4 ? 0x7D5C42 : 0x4B4139), 1 - smooth(upright, 0.62, 0.84));
    color.lerp(this.shade(0xD8C296), 1 - smooth(y, 3.7, 5.2));
    color.lerp(this.shade(0xA08860), 1 - smooth(y, 0.1, 1.1));
  }

  private readonly shades = new Map<number, Three<"Color">>();

  private shade(hex: number): Three<"Color"> {
    let found = this.shades.get(hex);
    if (!found) this.shades.set(hex, found = new this.three.Color(hex));
    return found;
  }

  private onStraight(x: number, z: number): boolean {
    return [TurboHawaiiScenery.WAIKIKI, TurboHawaiiScenery.TURTLE_BEACH].some(beach => x > beach.x0 && x < beach.x1 && Math.abs(z - beach.z) < 30);
  }

  private roadsidePalms(): TurboTreePlan[] {
    const spots: TurboTreePlan[] = [], off = this.line.width / 2 + TurboCourseLine.SHOULDER + 4;
    for (let i = 4; i < this.line.count; i += 7) [1, -1].forEach(side => {
      if (this.line.points[i].p.y > 22 && this.line.points[i].p.x < -300) return;
      const beach = this.onStraight(this.line.points[i].p.x, this.line.points[i].p.z);
      if (!beach && TurboRandom.between(0, 1) < 0.62) return;
      this.addTree(spots, this.line.edgeAt(i, side * (off + TurboRandom.between(0, beach ? 1.5 : 9)), 0), off - 1.5, 3, TurboRandom.between(0.95, 1.35));
    });
    return spots;
  }

  private scatteredTrees(): TurboTreePlan[] {
    const spots: TurboTreePlan[] = [], { x, z, width, depth } = TurboIslandLand.FRAME, { palms, trees, attempts } = TurboHawaiiScenery.SCATTER;
    for (let n = 0; n < attempts && spots.length < palms + trees; n++) {
      const at = new this.three.Vector3(x + Math.random() * width, 0, z + Math.random() * depth);
      if (!this.line.near(at.x, at.z, 95) && Math.random() < 0.6) continue;
      if (this.onDrySlope(at.x, at.z)) continue;
      const low = this.land.heightAt(at.x, at.z) < 9;
      this.addTree(spots, at, 17, low ? 3 : Math.random() < 0.3 ? 2 : 1, low ? TurboRandom.between(0.8, 1.25) : TurboRandom.between(0.9, 1.6));
    }
    return spots;
  }

  private onDrySlope(x: number, z: number): boolean { const slope = TurboIslandLand.DRY_SLOPE; return Math.hypot(x - slope.x, z - slope.z) < slope.from + 60 && this.land.heightAt(x, z) > 14; }

  private drySlopeBushes(): TurboTreePlan[] {
    const spots: TurboTreePlan[] = [], { x0, x1, z0, z1, count } = TurboHawaiiScenery.BUSHES;
    for (let n = 0; n < count; n++) {
      const at = new this.three.Vector3(TurboRandom.between(x0, x1), 0, TurboRandom.between(z0, z1));
      if (this.onDrySlope(at.x, at.z)) this.addTree(spots, at, 17, 2, TurboRandom.between(0.22, 0.5));
    }
    return spots;
  }

  private addTree(spots: TurboTreePlan[], at: TurboPoint, clear: number, kind: number, scale: number): void {
    const y = this.land.heightAt(at.x, at.z), view = TurboHawaiiScenery.SUNSET_VIEW;
    if (at.x < view.x && Math.abs(at.z - view.z) < view.half) return;
    if (y < 1.6 || this.line.near(at.x, at.z, clear) || this.land.slopeAt(at.x, at.z) > 0.75) return;
    spots.push({ x: at.x, y: y - 0.25, z: at.z, sc: scale, rot: TurboRandom.between(0, 6.28), kind });
  }
}
