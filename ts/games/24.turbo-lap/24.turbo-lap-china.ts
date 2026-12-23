class TurboChinaMaterials {
  private made: TurboChinaMaterialSet | null = null;

  constructor(private readonly three: ThreeModule, private readonly tex: TurboTextureKit, private readonly common: TurboCommonMaterials) {}

  get(): TurboChinaMaterialSet { return this.made || (this.made = this.make()); }

  private repeated(texture: TurboTexture, across: number, along: number): TurboTexture { texture.repeat.set(across, along); return texture; }

  private make() {
    const std = (params: TurboMaterialParams) => new this.three.MeshStandardMaterial(params), both = this.three.DoubleSide, wall = new TurboGreatWallPictures(this.tex), city = new TurboShanghaiPictures(this.tex), pit = new TurboPitPictures(this.tex), dirt = pit.trodden(), bare = pit.bareLedge(), edging = pit.edging("#4A3322", "#D8B98C", "#B98F62"), danger = pit.edging("#3A2016", "#F0E2C6", "#C8402A");
    return {
      painted: std({ vertexColors: true, roughness: 0.95, side: both }),
      land: std({ vertexColors: true, roughness: 1 }),
      plain: std({ color: new this.three.Color(0.33, 0.31, 0.27), roughness: 1 }),
      nightPlain: std({ color: 0x14161C, roughness: 1 }),
      brickFloor: std({ map: this.repeated(wall.paving(), 4, 1), roughness: 0.95 }),
      brickSide: std({ map: this.repeated(wall.face(), 1.4, 3), roughness: 0.95, side: both }),
      brick: std({ map: wall.face(), roughness: 0.95 }),
      stone: this.tex.facadeMaterial({ map: city.stone(false), emissiveMap: city.stone(true), emissive: 0xFFFFFF, emissiveIntensity: 0.95, roughness: 0.85 }, 20, 0x3A3026),
      tower: this.tex.facadeMaterial({ map: city.tower(false), emissiveMap: city.tower(true), emissive: 0xFFFFFF, emissiveIntensity: 1, roughness: 0.5 }, 32, 0x10141E, 64),
      pearl: std({ vertexColors: true, emissive: 0x5A3A7A, emissiveIntensity: 0.7, roughness: 0.6 }),
      ball: new this.three.MeshBasicMaterial({ map: city.ball() }),
      belt: new this.three.MeshBasicMaterial({ color: 0xFF7AC0, side: both }),
      river: std({ color: 0x0B1626, emissive: 0x101E36, emissiveIntensity: 0.6, roughness: 0.18, metalness: 0.4 }),
      clayWall: std({ color: 0x8A6A4C, emissive: 0x6A4526, emissiveIntensity: 0.42, roughness: 1, side: both }),
      clayFloor: std({ color: 0x7A5C42, emissive: 0x5A3A20, emissiveIntensity: 0.4, roughness: 1, side: both }),
      dirtRoad: std({ map: dirt, emissiveMap: dirt, emissive: 0xFFFFFF, emissiveIntensity: 0.34, roughness: 1 }),
      dirtLedge: std({ map: bare, emissiveMap: bare, emissive: 0xFFFFFF, emissiveIntensity: 0.34, roughness: 1 }),
      dangerEdge: std({ map: danger, emissiveMap: danger, emissive: 0xFFFFFF, emissiveIntensity: 0.55, roughness: 1 }),
      warning: new this.three.MeshBasicMaterial({ map: pit.warning() }),
      dirtEdge: std({ map: edging, emissiveMap: edging, emissive: 0xFFFFFF, emissiveIntensity: 0.4, roughness: 1 }),
      clay: std({ vertexColors: true, emissive: 0x5E3C22, emissiveIntensity: 0.55, roughness: 1 }),
      glow: new this.three.MeshBasicMaterial({ color: 0xFFD79A, side: both }),
      sidewalk: std({ color: 0xB0A896, roughness: 0.95 }),
      concrete: std({ color: 0x8E8A80, roughness: 0.95, side: both }),
      deck: std({ color: 0x5E5F66, roughness: 0.95, side: both }),
      barrier: std({ color: 0xD8D2C4, roughness: 0.85, side: both }),
      yellow: std({ color: 0xE8B21E, roughness: 0.7 }),
      lamp: this.common.pole,
      glass: this.common.pole
    };
  }
}

type TurboChinaMaterialSet = ReturnType<TurboChinaMaterials["make"]>;

class TurboChinaScenery extends TurboScenery {
  static readonly DECK_M = 1.7;
  static readonly PIER_EVERY = 18;
  static readonly LAMP_EVERY = 13;
  static readonly BRICK_TILE_M = 4.5;
  static readonly LEAVES = [0xC4471E, 0xD9661F, 0xE08A2A, 0xB2331C, 0xD8A838, 0x6E7B34, 0x4F6330];
  static readonly HOUSES = { x0: 300, x1: 1110, z0: 470, z1: 1060, every: 38 };
  static readonly BUILDING_GAP_M = 20;
  static readonly PUDONG = { x0: 1240, x1: 2240, z0: 1140, z1: 1480, every: 52 };
  static readonly WARRIORS_PER_ROOM = 160;
  static readonly GATES = [0.249, 0.2791];
  static readonly THRONE = { x: 742, z: 560 };
  protected readonly materials: TurboChinaMaterialSet;
  private readonly land: TurboChinaLand;
  private readonly byDay: TurboObject;
  private readonly byNight: TurboObject;

  constructor(kit: TurboCityKit, line: TurboCourseLine, shelf: TurboChinaMaterials, private readonly sunset: TurboSunset) {
    super(kit, line);
    this.materials = shelf.get();
    this.land = new TurboChinaLand(line, new TurboLandNoise(this.shapes));
    this.byDay = new this.three.Group(); this.byNight = new this.three.Group(); this.byNight.visible = false;
  }

  showNight(on: boolean): void { this.byDay.visible = !on; this.byNight.visible = on; }

  protected baseHeight(x: number, z: number): number { return this.land.heightAt(x, z); }

  protected coveringMaterials(): TurboMaterial[] { return super.coveringMaterials().concat(this.materials.brickFloor, this.materials.dirtRoad, this.materials.dirtLedge); }

  protected coveredMaterials(): TurboMaterial[] { return [this.materials.painted, this.materials.plain, this.materials.land]; }

  protected finishLook(): void {
    new TurboLongMeshSplitter(this.three, new Set<TurboMaterialSlot>([this.common.line, this.common.curb, this.materials.yellow])).split(this.group);
    this.group.add(this.byDay, this.byNight);
    new TurboSunsetMatte(this.three, this.sunset, new Set([this.common.asphalt])).apply(this.group);
  }

  protected build(): void {
    const { WALL, TUNNEL } = TurboChinaPlan, wallEnd = this.line.indexAt(WALL.to), pit = [this.line.indexAt(TUNNEL.from), this.line.indexAt(TUNNEL.to)];
    this.buildRoadSurface([[0, wallEnd], pit]);
    [[wallEnd, pit[0]], [pit[1], this.line.count - 1]].forEach(([from, to]) => this.buildRoadside(from, to));
    const ledge = this.line.points.flatMap((point, i) => point.ledge ? [i] : []), [drop, rise] = [ledge[0], ledge[ledge.length - 1]];
    this.buildDirtRoad(pit[0], drop); this.buildBareLedge(drop, rise); this.buildDirtRoad(rise, pit[1]);
    this.buildGreatWall(wallEnd);
    this.buildPalace(wallEnd);
    this.buildPit();
    this.buildBridge();
    new TurboLandMesh(this.three, this.land, this.materials.land).build(this.group, true);
    this.buildPlains();
    this.buildShanghai();
    this.plantTrees(this.autumnTrees(wallEnd));
  }

  private modeller(): TurboRodModel { return new TurboRodModel(this.three, this.mergeGeometries); }

  private place(half: TurboObject, geometry: TurboGeometry, material: TurboMaterialSlot): Three<"Mesh"> { return this.mesh(half, geometry, material, 0, 0, 0); }

  private edges(off: number, side: number, step: number, from: number, to: number): TurboPoint[] { return this.line.railPoints(off, side, step).idx.filter(i => i >= from && i <= to).map(i => this.line.edgeAt(i, off * side, 0)); }

  private buildDirtRoad(from: number, to: number): void {
    const edge = this.line.width / 2, outer = edge + TurboCourseLine.SHOULDER + 0.6, long = (to - from) * this.line.step, { dirtRoad, clayWall } = this.materials;
    this.ribbon(this.group, this.line.band(outer, -outer, 0.04, 0.04), Math.round(long / TurboPitPictures.TILE_M), dirtRoad, from, to).receiveShadow = true;
    this.layEdging(from, to, this.materials.dirtEdge);
    [1, -1].forEach(side => this.group.add(this.wallStrip(this.edges(edge + TurboCourseLine.SHOULDER, side, 3, from, to), 0, 0.8, clayWall)));
  }

  private buildBareLedge(from: number, to: number): void {
    const half = TurboPitPictures.LEDGE_HALF_M;
    this.ribbon(this.group, this.line.band(half, -half, 0.04, 0.04), Math.round((to - from) * this.line.step / TurboPitPictures.TILE_M * 2), this.materials.dirtLedge, from, to).receiveShadow = true;
    this.layEdging(from, to, this.materials.dangerEdge);
  }

  private layEdging(from: number, to: number, material: TurboMaterialSlot): void {
    const edge = this.line.width / 2, repeat = Math.round((to - from) * this.line.step / 4);
    [[edge + 0.9, edge, 0.14, 0.08], [-edge, -edge - 0.9, 0.08, 0.14]].forEach(([a, b, ya, yb]) => { this.ribbon(this.group, this.line.band(a, b, ya, yb), repeat, material, from, to); });
  }

  private buildRoadside(from: number, last: number): void {
    const guard = this.line.width / 2 + TurboCourseLine.SHOULDER, outer = guard + 1.5, inner = this.line.width / 2 - 0.3, offs = this.line.unfoldedOffsets(outer), bridge = [this.line.indexAt(TurboChinaPlan.BRIDGE.from), this.line.indexAt(TurboChinaPlan.BRIDGE.to)];
    [1, -1].forEach(side => {
      const top = (i: number) => { const pair = [this.line.edgeAt(i, side * offs[side][i], -0.02), this.line.edgeAt(i, side * inner, -0.02)]; return side > 0 ? pair : pair.reverse(); };
      this.ribbon(this.group, top, 1, this.materials.sidewalk, from, last).receiveShadow = true;
      this.ribbon(this.group, i => [this.line.edgeAt(i, side * offs[side][i], -0.02), this.line.edgeAt(i, side * offs[side][i], -TurboChinaScenery.DECK_M)], 1, this.materials.concrete, from, last);
      this.buildGuard(this.edges(guard, side, 3, from, last));
    });
    [[0.12, 0.3], [-0.12, -0.3]].forEach(([a, b]) => { this.ribbon(this.group, this.line.band(a, b, 0.064, 0.064), 1, this.materials.yellow, from, last).receiveShadow = true; });
    if (from < bridge[0] && last > bridge[1]) this.ribbon(this.group, this.line.band(-outer, outer, -TurboChinaScenery.DECK_M, -TurboChinaScenery.DECK_M), 1, this.materials.deck, bridge[0], bridge[1]);
  }

  protected buildGuard(edge: TurboPoint[]): void {
    let run: TurboPoint[] = [];
    edge.forEach((spot, k) => { if (k && spot.distanceTo(edge[k - 1]) > 40) { if (run.length > 1) this.group.add(this.openStrip(run)); run = []; } run.push(spot); });
    if (run.length > 1) this.group.add(this.openStrip(run));
  }

  private openStrip(run: TurboPoint[]): Three<"Mesh"> { return this.wallStrip(run, 0, 1.05, this.materials.barrier); }

  private buildGreatWall(to: number): void {
    const wall = new TurboGreatWall(this.three, this.shapes, this.mergeGeometries), { BRICK_TILE_M } = TurboChinaScenery, floor = [1, 0.5, 0, -0.5, -1], edge = (i: number, off: number) => this.line.points[i].lim! + TurboCourseLine.WALL_GAP_M + off, along = (off: number, side: number) => Array.from({ length: to + 1 }, (_, i) => this.line.edgeAt(i, side * edge(i, off), 0));
    this.ribbon(this.group, i => floor.map(share => this.line.edgeAt(i, share * edge(i, 0.4), 0.04)), Math.round(to * this.line.step / BRICK_TILE_M), this.materials.brickFloor, 0, to).receiveShadow = true;
    [1, -1].forEach(side => {
      this.group.add(this.wallStrip(along(0.4, side), -TurboChinaLand.WALL_TALL_M - 1.5, 0.05, this.materials.brickSide));
      this.place(this.group, this.mergeGeometries(wall.battlement(along(0, side)))!, this.materials.brick);
    });
    [0.108, TurboChinaPlan.WALL.to - 0.0012].forEach(at => { const i = this.line.indexAt(at), point = this.line.points[i]; this.place(this.group, wall.tower(point, along => this.line.points[this.line.wrap(i + Math.round(along / this.line.step))].p.y - point.p.y), this.materials.brick); });
  }

  private buildPalace(from: number): void {
    const palace = new TurboPalace(this.three, this.line, this.modeller()), { off, step } = TurboPalace.WALL, to = this.line.indexAt(TurboChinaPlan.CITY.to) - 24, { x, z } = TurboChinaScenery.THRONE;
    [1, -1].forEach(side => { const run = palace.courtWall(this.edges(off, side, step, from + 10, to)); if (run) this.place(this.byDay, run, this.materials.painted); });
    TurboChinaScenery.GATES.forEach(at => this.place(this.byDay, palace.gate(this.line.indexAt(at)), this.materials.painted));
    this.place(this.byDay, palace.throneHall(x, TurboChinaPlan.NORTH, z, -Math.PI / 2), this.materials.painted);
    this.byDay.add(this.houses(palace.sideHall()));
  }

  private houses(shape: TurboGeometry): Three<"InstancedMesh"> {
    const { x0, x1, z0, z1, every } = TurboChinaScenery.HOUSES, hall = TurboChinaScenery.THRONE, places: Three<"Matrix4">[] = [], turn = new this.three.Quaternion();
    for (let x = x0; x < x1; x += every) for (let z = z0; z < z1; z += every) {
      const y = this.land.heightAt(x, z);
      if (this.line.near(x, z, 38) || Math.hypot(x - hall.x, z - hall.z) < 78 || Math.abs(y - TurboChinaPlan.NORTH) > 2.5 || Math.random() < 0.12) continue;
      turn.setFromAxisAngle(this.up, Math.random() < 0.5 ? 0 : Math.PI / 2);
      places.push(new this.three.Matrix4().compose(new this.three.Vector3(x, y - 0.4, z), turn.clone(), new this.three.Vector3(TurboRandom.between(20, 27), TurboRandom.between(8, 12), TurboRandom.between(13, 18))));
    }
    return this.crowd(shape, this.materials.painted, places);
  }

  private crowd(shape: TurboGeometry, material: TurboMaterialSlot, places: Three<"Matrix4">[]): Three<"InstancedMesh"> {
    const crowd = new this.three.InstancedMesh(shape, material, places.length); places.forEach((matrix, k) => crowd.setMatrixAt(k, matrix));
    crowd.computeBoundingSphere(); crowd.receiveShadow = true;
    return crowd;
  }

  private buildPit(): void {
    const from = this.line.indexAt(TurboChinaPlan.TUNNEL.from), to = this.line.indexAt(TurboChinaPlan.TUNNEL.to), pit = new TurboWarriorPit(this.three, this.line, from, to), mouth = new TurboRoadTunnel(this.three, this.line, from, to), stone = this.modeller(), { WARRIORS_PER_ROOM } = TurboChinaScenery;
    this.place(this.group, pit.shell(), this.materials.clayWall).castShadow = false; this.place(this.group, pit.floor(), this.materials.clayFloor).castShadow = false; this.place(this.group, pit.lamps(), this.materials.glow).castShadow = false;
    this.place(this.group, pit.bank(), this.materials.clayWall).castShadow = false;
    pit.signs().forEach(({ spot, yaw }) => { this.mesh(this.group, new this.three.PlaneGeometry(5, 2.5), this.materials.warning, spot.x, spot.y, spot.z).rotation.y = yaw; this.mesh(this.group, new this.three.BoxGeometry(0.2, 2.4, 0.2), this.common.pole, spot.x, spot.y - 2.4, spot.z).rotation.y = yaw; });
    [[from, -1], [to, 1]].forEach(([i, facing]) => this.place(this.group, mouth.headwall(stone, i, facing), this.materials.painted));
    this.place(this.group, new TurboTunnelMouths(this.three, this.land).ground(), this.materials.land).castShadow = false;
    const warrior = new TurboTerracottaWarrior(this.three, this.modeller()).build(), places = pit.warriors().map(({ spot, yaw }) => new this.three.Matrix4().makeRotationY(yaw).scale(new this.three.Vector3(1.25, 1.25, 1.25)).setPosition(spot.x, spot.y, spot.z));
    for (let first = 0; first < places.length; first += WARRIORS_PER_ROOM) this.group.add(this.crowd(warrior, this.materials.clay, places.slice(first, first + WARRIORS_PER_ROOM)));
  }

  private buildBridge(): void {
    const outer = this.line.width / 2 + TurboCourseLine.SHOULDER + 1.5, from = this.line.indexAt(TurboChinaPlan.BRIDGE.from), to = this.line.indexAt(TurboChinaPlan.BRIDGE.to);
    for (let i = from + 8; i < to; i += TurboChinaScenery.PIER_EVERY) {
      const s = this.line.points[i], top = s.p.y - TurboChinaScenery.DECK_M, floor = this.land.heightAt(s.p.x, s.p.z) - 1, tall = top - floor - 1.4;
      if (tall < 1 || this.onLowerRoad(i, s.p.x, s.p.z)) continue;
      this.mesh(this.byNight, new this.three.BoxGeometry(6, tall, 2.6), this.materials.concrete, s.p.x, floor + tall / 2, s.p.z).rotation.y = this.yawAcross(s);
      this.mesh(this.byNight, new this.three.BoxGeometry(outer * 1.7, 1.5, 3), this.materials.concrete, s.p.x, top - 0.75, s.p.z).rotation.y = this.yawAcross(s);
    }
  }

  private onLowerRoad(own: number, x: number, z: number): boolean { return this.line.points.some((s, i) => Math.abs(i - own) > 40 && s.p.y < this.line.points[own].p.y && Math.hypot(s.p.x - x, s.p.z - z) < 17); }

  private buildPlains(): void {
    const { x, z, width, depth } = TurboChinaPlan.LAND, { DAY_PLAIN, NIGHT_PLAIN } = TurboChinaPlan, far = 7000, right = x + width, down = z + depth;
    const lay = (half: TurboObject, material: TurboMaterialSlot, y: number, parts: number[][]) => parts.forEach(([x0, x1, z0, z1]) => half.add(this.flatPlane(material, x0, x1, z0, z1, y)));
    lay(this.byDay, this.materials.plain, DAY_PLAIN.y, [[-far, far, -far, z + 6], [-far, x + 6, z, DAY_PLAIN.z + 30], [right - 6, far, z, DAY_PLAIN.z + 30], [-far, far, DAY_PLAIN.z + 30, far]]);
    lay(this.byNight, this.materials.nightPlain, NIGHT_PLAIN, [[-far, far, -far, z + 6], [-far, x + 6, z, far], [right - 6, far, z, far], [x, right, down - 6, far]]);
  }

  private buildShanghai(): void {
    const { RIVER, WATER } = TurboChinaPlan;
    this.byNight.add(this.flatPlane(this.materials.river, RIVER.x, RIVER.right, RIVER.z, RIVER.down, WATER));
    this.byNight.add(this.bund(), this.pudong(), ...this.streetLamps());
    const pearl = new TurboPearlTower(this.three, this.modeller()), stand = new this.three.Group(), { x, z } = TurboChinaPlan.PEARL;
    stand.position.set(x, this.land.heightAt(x, z), z); this.byNight.add(stand);
    this.place(stand, pearl.body(), this.materials.pearl); this.place(stand, this.mergeGeometries(pearl.balls())!, this.materials.ball); this.place(stand, this.mergeGeometries(pearl.belts())!, this.materials.belt);
  }

  private bund(): Three<"InstancedMesh"> {
    const places: Three<"Matrix4">[] = [], from = this.line.indexAt(TurboChinaPlan.TUNNEL.to) + 16, to = this.line.count, lifted = this.line.indexAt(TurboChinaPlan.BRIDGE.from), turn = new this.three.Quaternion();
    const stand = (i: number, side: number, off: number, wide: number, tall: number, deep: number) => {
      const spot = this.line.edgeAt(i, side * off, 0);
      const yaw = this.yawAcross(this.line.points[i]), c = Math.cos(yaw), d = Math.sin(yaw);
      const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([p, q]) => [p * deep / 2, q * wide / 2]);
      if (this.line.near(spot.x, spot.z, 24) || corners.some(([p, q]) => { const x = spot.x + p * c + q * d, z = spot.z - p * d + q * c; return this.line.near(x, z, TurboChinaScenery.BUILDING_GAP_M) || TurboChinaLand.intoRiver(x, z) > -4; })) return;
      places.push(new this.three.Matrix4().compose(new this.three.Vector3(spot.x, this.land.heightAt(spot.x, spot.z) - 1, spot.z), turn.setFromAxisAngle(this.up, this.yawAcross(this.line.points[i])).clone(), new this.three.Vector3(deep, tall, wide)));
    };
    for (let i = from; i < to; i += 17) (i < lifted ? [-1, 1] : [-1]).forEach(side => {
      const tall = TurboRandom.between(17, 31); stand(i, side, 38, 33, tall, 26);
      if (i % 3 === 0) stand(i, side, 38, 11, tall + TurboRandom.between(8, 15), 11);
      stand(i, side, 78, 32, TurboRandom.between(20, 38), 28);
    });
    return this.crowd(new this.three.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), this.materials.stone, places);
  }

  private pudong(): Three<"InstancedMesh"> {
    const { x0, x1, z0, z1, every } = TurboChinaScenery.PUDONG, pearl = TurboChinaPlan.PEARL, places: Three<"Matrix4">[] = [], turn = new this.three.Quaternion();
    for (let x = x0; x < x1; x += every) for (let z = z0; z < z1; z += every) {
      const wide = TurboRandom.between(24, 38), tall = Math.random() < 0.12 ? TurboRandom.between(190, 290) : TurboRandom.between(48, 150);
      if (this.line.near(x, z, 42) || this.hidesPearl(x - pearl.x, z - pearl.z) || TurboChinaLand.intoRiver(x, z) > -26) continue;
      places.push(new this.three.Matrix4().compose(new this.three.Vector3(x, this.land.heightAt(x, z) - 2, z), turn.setFromAxisAngle(this.up, TurboRandom.between(-0.3, 0.3)).clone(), new this.three.Vector3(wide, tall, wide * TurboRandom.between(0.8, 1.2))));
    }
    return this.crowd(new this.three.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), this.materials.tower, places);
  }

  private hidesPearl(x: number, z: number): boolean { return Math.hypot(x, z) < 105 || (z > -40 && Math.abs(x) < 130); }

  private streetLamps(): Three<"InstancedMesh">[] {
    const places: Three<"Matrix4">[] = [], off = this.line.width / 2 + TurboCourseLine.SHOULDER + 0.9;
    for (let i = this.line.indexAt(TurboChinaPlan.TUNNEL.to) + 6; i < this.line.count; i += TurboChinaScenery.LAMP_EVERY) [1, -1].forEach(side => { const spot = this.line.edgeAt(i, off * side, 0); if (!this.line.near(spot.x, spot.z, off - 0.8)) places.push(new this.three.Matrix4().makeTranslation(spot.x, spot.y, spot.z)); });
    const pole = this.mergeGeometries([new this.three.CylinderGeometry(0.1, 0.17, 6.4, 6).translate(0, 3.2, 0), new this.three.BoxGeometry(1.7, 0.12, 0.12).translate(0, 5.9, 0)])!, bulbs = this.mergeGeometries([[-0.8, 5.6], [0.8, 5.6], [0, 6.7]].map(([x, y]) => new this.three.SphereGeometry(0.34, 8, 6).translate(x, y, 0)))!;
    return [this.crowd(pole, this.common.pole, places), this.crowd(bulbs, this.materials.glow, places)];
  }

  private autumnTrees(wallEnd: number): TurboTreePlan[] {
    const spots: TurboTreePlan[] = [], { LEAVES } = TurboChinaScenery;
    for (let n = 0; n < 9000 && spots.length < 900; n++) {
      const s = this.line.points[Math.floor(Math.random() * wallEnd)].p, angle = Math.random() * Math.PI * 2, far = 18 + 170 * Math.pow(Math.random(), 1.5), x = s.x + Math.cos(angle) * far, z = s.z + Math.sin(angle) * far, y = this.land.heightAt(x, z);
      if (this.line.near(x, z, 15) || (y < 33 && Math.random() < 0.85)) continue;
      const pine = Math.random() < 0.18;
      spots.push({ x, y: y - 0.3, z, sc: TurboRandom.between(0.7, 1.35), rot: TurboRandom.between(0, 6.28), kind: pine ? 0 : 1, tint: pine ? undefined : LEAVES[Math.floor(Math.random() * LEAVES.length)] });
    }
    return spots;
  }
}
