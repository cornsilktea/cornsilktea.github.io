class TurboChinaMaterials {
  private made: TurboChinaMaterialSet | null = null;

  constructor(private readonly three: ThreeModule, private readonly tex: TurboTextureKit, private readonly common: TurboCommonMaterials) {}

  get(): TurboChinaMaterialSet { return this.made || (this.made = this.make()); }

  private repeated(texture: TurboTexture, across: number, along: number): TurboTexture { texture.repeat.set(across, along); return texture; }

  private masonry(picture: TurboMasonryPicture, strength: number, across: number, along: number) { return { map: this.repeated(picture.map(), across, along), normalMap: this.repeated(picture.normal(strength), across, along) }; }

  private make() {
    const { width, depth } = TurboChinaPlan.LAND;
    const [verge, vergeBack] = [1, -1].map(across => new this.three.MeshStandardMaterial({ map: this.repeated(new TurboGreatWallPictures(this.tex).verge(), across, 1), roughness: 1, transparent: true, depthWrite: false }));
    const std = (params: TurboMaterialParams) => new this.three.MeshStandardMaterial(params), both = this.three.DoubleSide, wall = new TurboGreatWallPictures(this.tex), roof = new TurboChinaRoofPictures(this.tex), face = this.masonry(wall.face(), 3, 1, 1), sideFace = Object.fromEntries(Object.entries(face).map(([name, texture]) => { const copy = texture.clone(); copy.repeat.set(4 / TurboGreatWallPictures.FACE_M, 3); return [name, copy]; })), city = new TurboShanghaiPictures(this.tex), pit = new TurboPitPictures(this.tex), clay = new TurboClayPictures(this.tex), earth = clay.rammed(), lit = (map: TurboTexture) => new this.three.MeshBasicMaterial({ map, vertexColors: true, side: both }), palace = new TurboPalacePictures(this.tex), dirt = pit.trodden(), bare = pit.bareLedge(), edging = pit.edging("#4A3322", "#D8B98C", "#B98F62");
    return {
      painted: std({ vertexColors: true, roughness: 0.95, side: both }),
      land: std({ map: this.repeated(new TurboChinaSoil(this.tex).picture(), width / 9, depth / 9), vertexColors: true, roughness: 1 }),
      wood: TurboYanMountains.cover(this.three, this.tex),
      ridges: [0, 1, 2].map(layer => TurboFarRidges.unclipped(std({ vertexColors: true, roughness: 1, side: both, fog: false }), layer)),
      autumnLeaves: TurboBlossomTree.evenlyLit(std({ map: this.tex.uploadedOnce(() => new TurboAutumnLeafPictures(this.tex).clusters()), vertexColors: true, alphaTest: 0.45, side: both, roughness: 0.9 })),
      plain: std({ color: new this.three.Color(0.33, 0.31, 0.27), roughness: 1 }),
      nightPlain: std({ color: 0x14161C, roughness: 1 }),
      brickFloor: std({ color: 0xF2E8D8, ...this.masonry(wall.paving(), 3.4, 4, 1), roughness: 0.95 }),
      verge, vergeBack,
      brickSide: std({ color: 0xF6ECDC, ...sideFace, roughness: 0.95, side: both }),
      brick: std({ color: 0xF6ECDC, ...face, vertexColors: true, roughness: 0.95 }),
      inscription: std({ map: wall.inscription(), roughness: 0.9 }),
      tiles: std({ map: roof.tiles(), vertexColors: true, roughness: 0.55, side: both }),
      plaster: std({ map: palace.plaster(), vertexColors: true, roughness: 0.95 }),
      terrace: std({ map: palace.terrace(), vertexColors: true, roughness: 0.8 }),
      plaque: std({ map: palace.plaque(), roughness: 0.6 }),
      timber: std({ map: roof.timber(), vertexColors: true, roughness: 0.8 }),
      ball: new this.three.MeshBasicMaterial({ map: city.ball() }),
      shanghai: new this.three.MeshBasicMaterial({ map: this.tex.uploadedOnce(() => new TurboShanghaiFacades(this.tex, 2048).picture()), vertexColors: true }),
      streets: new this.three.MeshBasicMaterial({ map: this.repeated(wall.paving().map(), width / TurboNightStreets.TILE_M, depth / TurboNightStreets.TILE_M), vertexColors: true }),
      quayWalk: std({ color: 0xD8CDBA, emissive: 0x5A4024, emissiveIntensity: 0.5, ...this.masonry(wall.paving(), 2.6, 1, 1), roughness: 0.95, side: both }),
      quayWall: std({ color: 0x9A8E7C, emissive: 0x4A3218, emissiveIntensity: 0.6, ...this.masonry(wall.face(), 3, 1, 1), roughness: 0.95, side: both }),
      clayWall: std({ map: earth, emissiveMap: earth, emissive: 0xFFFFFF, emissiveIntensity: 0.4, roughness: 1, side: both }),
      earthWall: lit(earth),
      earthFloor: lit(clay.ground()),
      vault: lit(clay.roof()),
      gallery: lit(clay.gallery()),
      logBeds: lit(clay.logBeds()),
      museum: std({ map: TurboPitMuseum.sign(this.tex), roughness: 0.7 }),
      paving: std({ color: 0xB4AEA2, ...this.masonry(wall.paving(), 2.6, 1, 1), roughness: 0.95 }),
      truss: new this.three.MeshBasicMaterial({ vertexColors: true }),
      dirtRoad: std({ map: dirt, emissiveMap: dirt, emissive: 0xFFFFFF, emissiveIntensity: 0.34, roughness: 1 }),
      dirtLedge: std({ map: bare, emissiveMap: bare, emissive: 0xFFFFFF, emissiveIntensity: 0.34, roughness: 1 }),
      dirtEdge: std({ map: edging, emissiveMap: edging, emissive: 0xFFFFFF, emissiveIntensity: 0.4, roughness: 1 }),
      beam: std({ vertexColors: true, emissive: 0x4A3018, emissiveIntensity: 0.45, roughness: 1 }),
      clay: new this.three.MeshBasicMaterial({ map: clay.warrior(), vertexColors: true }),
      glow: new this.three.MeshBasicMaterial({ color: 0xFFD79A, side: both }),
      sidewalk: std({ color: 0xC9C4B8, ...this.masonry(wall.paving(), 2.6, 1, 1), roughness: 0.95 }),
      concrete: std({ color: 0x8E8A80, roughness: 0.95, side: both }),
      deck: std({ color: 0x5E5F66, roughness: 0.95, side: both }),
      barrier: std({ map: palace.railing(), roughness: 0.85, side: both }),
      yellow: std({ color: 0xE8B21E, roughness: 0.7 }),
      neonSigns: new this.three.MeshBasicMaterial({ map: this.tex.uploadedOnce(() => new TurboNanjingPictures(this.tex).signs()) }),
      festive: new this.three.MeshBasicMaterial({ vertexColors: true }),
      lampPool: new this.three.MeshBasicMaterial({ map: new TurboNanjingPictures(this.tex).pool(), transparent: true, depthWrite: false, blending: this.three.AdditiveBlending, side: both, fog: false }),
      searchBeam: new this.three.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: this.three.AdditiveBlending, side: both, fog: false }),
      treeLights: new this.three.PointsMaterial({ color: 0xFFC46A, size: 0.3, sizeAttenuation: true, fog: false }),
      lamp: this.common.pole,
      glass: this.common.pole
    };
  }
}

type TurboChinaMaterialSet = ReturnType<TurboChinaMaterials["make"]>;

class TurboChinaScenery extends TurboScenery {
  static readonly DECK_M = 1.7;
  static readonly PARAPET_POINTS = 90;
  static readonly BLOCK_M = 360;
  static readonly HALL_SEEN_M = 300;
  static readonly PIER_EVERY = 18;
  static readonly LAMP_EVERY = 13;
  static readonly BRICK_TILE_M = 3.7;
  static readonly AUTUMN_KINDS = 2;
  static readonly LEAVES = [0xA84A2C, 0xB9642F, 0xBE8439, 0x8C3B2A, 0xB79B49, 0x6E7540, 0x56633A];
  static readonly HOUSES = { x0: 300, x1: 1110, z0: 470, z1: 1060, every: 40, clear: 34 };
  static readonly HALL_HALF = { across: 16.6, along: 10.6 };
  static readonly WALL_TOWERS = [0.108, TurboChinaPlan.WALL.to - 0.0012];
  static readonly CROWN = { out: 2.4, reach: 6.8, cypress: 3.6 };
  static readonly COURT = { every: 19, off: 31, apart: 31, tree: 22.5 };
  static readonly ROOM = { warriors: 72, horses: 8, changes: [26, 56], seenM: 250 };
  static readonly BOATS = [[1130, 1690, 1.5], [1390, 1720, 1.7], [1010, 1600, 0.4], [1880, 1590, 1.4], [1300, 1560, -1.5]];
  static readonly CLAY = [0xE8F0F4, 0xD4E0E8, 0xF0E4D4, 0xC8D4DC, 0xE4DCD0, 0xDCE8EC];
  static readonly GATES = [0.249, 0.2791];
  static readonly FAR_WALL: [number, number, number, number] = [-230, 1500, -260, 420];
  static readonly THRONE = { x: 612, z: 756 };
  static readonly OPEN_COURT = { side: -1, from: 0.2875, to: 0.3965 };
  static readonly LANTERNS = { off: 14.7, every: 13 };
  static readonly WALL_GATES = { every: 46 };
  static readonly LIONS = { off: 14.9, ahead: 8 };
  static readonly GINKGO = [0xF2BC34, 0xE8AA2A, 0xFFCB48, 0xDDA02C];
  protected readonly materials: TurboChinaMaterialSet;
  private readonly land: TurboChinaLand;
  private readonly byDay: TurboObject;
  private readonly byNight: TurboObject;
  private shoreTrees: TurboTreePlan[] = [];
  private halls: Array<Three<"Matrix4">> = [];

  constructor(kit: TurboCityKit, line: TurboCourseLine, shelf: TurboChinaMaterials, private readonly sunset: TurboSunset) {
    super(kit, line);
    this.materials = shelf.get();
    this.land = new TurboChinaLand(line, new TurboLandNoise(this.shapes));
    this.byDay = new this.three.Group(); this.byNight = new this.three.Group(); this.byNight.visible = false;
  }

  showNight(on: boolean): void { this.byDay.visible = !on; this.byNight.visible = on; }

  protected baseHeight(x: number, z: number): number { return this.land.heightAt(x, z); }

  protected coveringMaterials(): TurboMaterial[] { return super.coveringMaterials().concat(this.materials.brickFloor, this.materials.dirtRoad, this.materials.dirtLedge); }

  protected coveredMaterials(): TurboMaterial[] { return [this.materials.painted, this.materials.plain, this.materials.land, this.materials.wood]; }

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
    new TurboLandMesh(this.three, new TurboWoodLand(this.land, false), this.materials.land, 40).build(this.group, true);
    new TurboLandMesh(this.three, new TurboWoodLand(this.land, true), this.materials.wood).build(this.byDay, true);
    this.buildFarWall();
    new TurboFarRidges(this.three, new TurboLandNoise(this.shapes)).build().forEach((ridge, layer) => { const mesh = this.place(this.byDay, ridge, this.materials.ridges[layer]); mesh.castShadow = mesh.receiveShadow = false; });
    this.buildPlains();
    this.buildShanghai();
    this.plantTrees([...this.autumnTrees(wallEnd), ...this.courtTrees(wallEnd + 30, pit[0] - 40), ...this.shoreTrees]);
  }

  private modeller(): TurboRodModel { return new TurboRodModel(this.three, this.mergeGeometries); }

  private hallModel(): TurboChinaHallModel { return new TurboChinaHallModel(this.three, this.modeller(), this.mergeGeometries); }

  private placeHall(half: TurboObject, { painted, tiles, walls }: TurboHallParts): void {
    if (painted) this.place(half, painted, this.materials.painted); if (tiles) this.place(half, tiles, this.materials.tiles); if (walls) this.place(half, walls, this.materials.timber);
  }

  private place(half: TurboObject, geometry: TurboGeometry, material: TurboMaterialSlot): Three<"Mesh"> { return this.mesh(half, geometry, material, 0, 0, 0); }

  private edges(off: number, side: number, step: number, from: number, to: number): TurboPoint[] { return this.line.railPoints(off, side, step).idx.filter(i => i >= from && i <= to).map(i => this.line.edgeAt(i, off * side, 0)); }

  private buildDirtRoad(from: number, to: number): void {
    const edge = this.line.width / 2, outer = edge + TurboCourseLine.SHOULDER + 0.6, long = (to - from) * this.line.step, { dirtRoad, clayWall } = this.materials;
    this.ribbon(this.group, this.line.band(outer, -outer, 0.04, 0.04), Math.round(long / TurboPitPictures.TILE_M), dirtRoad, from, to).receiveShadow = true;
    this.layEdging(from, to);
    [1, -1].forEach(side => this.group.add(this.wallStrip(this.edges(edge + TurboCourseLine.SHOULDER, side, 3, from, to), 0, 0.8, clayWall)));
  }

  private buildBareLedge(from: number, to: number): void {
    const half = TurboPitPictures.LEDGE_HALF_M;
    this.ribbon(this.group, this.line.band(half, -half, 0.04, 0.04), Math.round((to - from) * this.line.step / TurboPitPictures.TILE_M * 2), this.materials.dirtLedge, from, to).receiveShadow = true;
    this.layEdging(from, to);
  }

  private layEdging(from: number, to: number): void {
    const edge = this.line.width / 2, repeat = Math.round((to - from) * this.line.step / 4);
    [[edge + 0.9, edge, 0.14, 0.08], [-edge, -edge - 0.9, 0.08, 0.14]].forEach(([a, b, ya, yb]) => { this.ribbon(this.group, this.line.band(a, b, ya, yb), repeat, this.materials.dirtEdge, from, to); });
  }

  private buildRoadside(from: number, last: number): void {
    const guard = this.line.width / 2 + TurboCourseLine.SHOULDER, outer = guard + 1.5, inner = this.line.width / 2 - 0.3, offs = this.line.unfoldedOffsets(outer), bridge = [this.line.indexAt(TurboChinaPlan.BRIDGE.from), this.line.indexAt(TurboChinaPlan.BRIDGE.to)];
    [1, -1].forEach(side => {
      const top = (i: number) => { const pair = [this.line.edgeAt(i, side * offs[side][i], -0.02), this.line.edgeAt(i, side * inner, -0.02)]; return side > 0 ? pair : pair.reverse(); };
      this.ribbon(this.group, top, Math.round((last - from) * this.line.step / 5), this.materials.sidewalk, from, last).receiveShadow = true;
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
    const facing = this.facing(), wall = new TurboGreatWall(this.three, this.shapes, this.mergeGeometries), { BRICK_TILE_M } = TurboChinaScenery, floor = [1, 0.5, 0, -0.5, -1], edge = (i: number, off: number) => this.line.points[i].lim! + TurboCourseLine.WALL_GAP_M + off, along = (off: number, side: number) => Array.from({ length: to + 1 }, (_, i) => this.line.edgeAt(i, side * edge(i, off), 0));
    this.ribbon(this.group, i => floor.map(share => this.line.edgeAt(i, share * edge(i, 0.4), 0.04)), Math.round(to * this.line.step / BRICK_TILE_M), this.materials.brickFloor, 0, to).receiveShadow = true;
    [1, -1].forEach(side => {
      this.group.add(this.wallStrip(along(0.4, side), -TurboChinaLand.WALL_TALL_M - 1.5, 0.05, this.materials.brickSide));
      const top = along(0, side).filter((_, i) => i % 2 === 0 || i === to), { PARAPET_POINTS } = TurboChinaScenery;
      for (let k = 0; k < top.length - 1; k += PARAPET_POINTS) this.place(this.group, wall.battlement(top.slice(k, k + PARAPET_POINTS + 1), side * facing), this.materials.brick);
      const verge = (i: number) => [this.line.edgeAt(i, side * edge(i, -0.42), 0.055), this.line.edgeAt(i, side * edge(i, -2.1), 0.055)];
      this.ribbon(this.group, side > 0 ? verge : i => verge(i).reverse(), Math.round(to * this.line.step / 7), side > 0 ? this.materials.verge : this.materials.vergeBack, 0, to).receiveShadow = true;
    });
    TurboChinaScenery.WALL_TOWERS.forEach(at => {
      const i = this.line.indexAt(at), point = this.line.points[i]; this.place(this.group, wall.tower(point, along => this.line.points[this.line.wrap(i + Math.round(along / this.line.step))].p.y - point.p.y), this.materials.brick);
      this.placeHall(this.group, wall.watchHouse(point, this.hallModel()));
      wall.plaqueSpots(point).forEach(({ spot, yaw }) => { this.mesh(this.group, new this.three.PlaneGeometry(5, 1.56), this.materials.inscription, spot.x, spot.y, spot.z).rotation.y = yaw; });
    });
  }

  private buildFarWall(): void {
    const model = new TurboMasonryModel(this.three, this.shapes, this.mergeGeometries, TurboGreatWallPictures.FACE_M * 2);
    new TurboFarWall(this.three, this.land, this.line, model).build(...TurboChinaScenery.FAR_WALL).forEach(part => { this.place(this.byDay, part, this.materials.brick).castShadow = false; });
  }

  private buildPalace(from: number): void {
    const palace = new TurboPalace(this.three, this.line, this.hallModel(), this.shapes, this.mergeGeometries), { off, step } = TurboPalace.WALL, to = this.line.indexAt(TurboChinaPlan.CITY.to) - 24, { x, z } = TurboChinaScenery.THRONE;
    [1, -1].forEach(side => this.placePalace(palace.courtWall(this.edges(off, side, step, from + 10, to).filter(spot => !this.inOpenCourt(spot, side)), side * this.facing())));
    TurboChinaScenery.GATES.map(at => this.line.indexAt(at)).forEach(i => {
      this.placePalace(palace.gate(i)); palace.plaques(i).forEach(({ spot, yaw }) => { this.mesh(this.byDay, new this.three.PlaneGeometry(4.6, 1.72), this.materials.plaque, spot.x, spot.y, spot.z).rotation.y = yaw; });
    });
    this.placePalace(palace.throneHall(x, TurboChinaPlan.NORTH, z, Math.PI));
    this.place(this.byDay, new TurboCourtPaving(this.three, this.land, this.line).build(), this.materials.paving).castShadow = false;
    this.furnishCourt(palace, from + 12, to);
    const taken = this.courtHalls(from + 30, to), distant = this.farHalls(taken); this.halls = [...taken, ...distant];
    this.crowdPalace(palace.sideHall(true), taken); this.crowdPalace(palace.sideHall(false), distant);
  }

  private hallNear(x: number, z: number, room: number): boolean {
    const { across, along } = TurboChinaScenery.HALL_HALF;
    return this.halls.some(({ elements: e }) => { const dx = x - e[12], dz = z - e[14]; return Math.hypot(Math.max(0, Math.abs(dx * e[0] + dz * e[2]) - across), Math.max(0, Math.abs(dx * e[8] + dz * e[10]) - along)) < room; });
  }

  private inOpenCourt(spot: TurboPoint, side: number): boolean {
    const { OPEN_COURT } = TurboChinaScenery; if (side !== OPEN_COURT.side) return false;
    const from = this.line.indexAt(OPEN_COURT.from), to = this.line.indexAt(OPEN_COURT.to), i = this.line.points.reduce((best, { p }, k) => Math.hypot(p.x - spot.x, p.z - spot.z) < Math.hypot(this.line.points[best].p.x - spot.x, this.line.points[best].p.z - spot.z) ? k : best, 0);
    return i > from && i < to;
  }

  private beside(i: number, side: number, off: number, lower = 0): Three<"Matrix4"> { const spot = this.line.edgeAt(i, side * off, -lower), { n } = this.line.points[i]; return new this.three.Matrix4().makeRotationY(Math.atan2(-side * n.x, -side * n.z)).setPosition(spot); }

  private furnishCourt(palace: TurboPalace, from: number, to: number): void {
    const { LANTERNS, WALL_GATES, LIONS, GATES, THRONE, HALL_SEEN_M } = TurboChinaScenery, ornaments = new TurboCourtOrnaments(this.three, this.modeller()), gates = GATES.map(at => this.line.indexAt(at)), clear = (i: number, room: number) => gates.every(gate => Math.abs(gate - i) > room);
    const every = (step: number, start: number, room: number) => Array.from({ length: Math.ceil((to - start) / step) }, (_, k) => start + k * step).filter(i => clear(i, room)), front = (x: number, z: number, y: number, yaw: number, size = 1) => new this.three.Matrix4().makeRotationY(yaw).scale(new this.three.Vector3(size, size, size)).setPosition(THRONE.x + x, TurboChinaPlan.NORTH + y, THRONE.z + z);
    const lanterns = every(LANTERNS.every, from, 6).flatMap(i => [1, -1].map(side => this.beside(i, side, LANTERNS.off))), doors = every(WALL_GATES.every, from + 22, 20).flatMap(i => [1, -1].filter(side => !this.inOpenCourt(this.line.edgeAt(i, side * TurboPalace.WALL.off, 0), side)).map(side => this.beside(i, side, TurboPalace.WALL.off - 0.2)));
    const lions = [...gates.flatMap(i => [1, -1].map(side => { const { t } = this.line.points[i]; return new this.three.Matrix4().makeRotationY(Math.atan2(-t.x, -t.z)).setPosition(this.line.edgeAt(i - LIONS.ahead, side * LIONS.off, 0)); })), front(-20, -38, 0.6, Math.PI, 1.5), front(20, -38, 0.6, Math.PI, 1.5)];
    const burners = [-34, -26, 26, 34].map(x => front(x, -36, 0.5, 0, 1.2)), vats = [-28, -20, 20, 28].flatMap(x => [front(x, -25, 2.8, 0), front(x, -20.5, 4.9, 0)]), pillars = [front(-34, -47, 0, Math.PI, 1.25), front(34, -47, 0, Math.PI, 1.25)];
    this.blocks(lanterns).forEach(block => { this.byDay.add(...[this.crowd(ornaments.lantern(), this.materials.painted, block), this.crowd(ornaments.flame(), this.materials.glow, block)].map(crowd => this.seenNearby(crowd, HALL_SEEN_M))); });
    ([[ornaments.lion(), lions], [ornaments.burner(), burners], [ornaments.vat(), vats], [ornaments.cloudPillar(), pillars]] as Array<[TurboGeometry, Three<"Matrix4">[]]>).forEach(([shape, places]) => this.blocks(places).forEach(block => { const crowd = this.crowd(shape, this.materials.painted, block); crowd.castShadow = true; this.byDay.add(this.seenNearby(crowd, HALL_SEEN_M)); }));
    this.crowdPalace(palace.wallGate(), doors);
  }

  private facing(): number { const { t, n } = this.line.points[0]; return Math.sign(n.x * t.z - n.z * t.x); }

  private palaceLayers({ hall, plaster, terrace, brick }: TurboPalaceParts): Array<[TurboGeometry, TurboMaterialSlot]> {
    const m = this.materials, all: Array<[TurboGeometry | null, TurboMaterialSlot]> = [[hall.painted, m.painted], [hall.tiles, m.tiles], [hall.walls, m.timber], [plaster, m.plaster], [terrace, m.terrace], [brick, m.brick]];
    return all.filter((layer): layer is [TurboGeometry, TurboMaterialSlot] => !!layer[0]);
  }

  private placePalace(parts: TurboPalaceParts): void { this.palaceLayers(parts).forEach(([geometry, material]) => this.place(this.byDay, geometry, material)); }

  private crowdPalace(parts: TurboPalaceParts, places: Three<"Matrix4">[]): void { const blocks = this.blocks(places); this.palaceLayers(parts).forEach(([geometry, material]) => blocks.forEach(block => { const crowd = this.crowd(geometry, material, block); this.byDay.add(material === this.materials.tiles ? crowd : this.seenNearby(crowd, TurboChinaScenery.HALL_SEEN_M)); })); }

  private blocks(places: Three<"Matrix4">[]): Three<"Matrix4">[][] {
    const { BLOCK_M } = TurboChinaScenery, blocks = new Map<string, Three<"Matrix4">[]>();
    places.forEach(place => { const key = [12, 14].map(k => Math.floor(place.elements[k] / BLOCK_M)).join(); blocks.set(key, [...(blocks.get(key) || []), place]); });
    return [...blocks.values()];
  }

  private seenNearby(object: Three<"InstancedMesh">, away: number): TurboObject {
    const { center, radius } = object.boundingSphere!, near = new this.three.LOD(); near.position.copy(center); object.position.copy(center).negate();
    near.addLevel(object, 0); near.addLevel(new this.three.Object3D(), away + radius);
    return near;
  }

  private isCourt(x: number, z: number, y: number): boolean { const hall = TurboChinaScenery.THRONE; return Math.hypot(x - hall.x, z - hall.z) > 78 && Math.abs(y - TurboChinaPlan.NORTH) < 2.5 && !TurboChinaScenery.GATES.some(at => { const { p } = this.line.points[this.line.indexAt(at)]; return Math.hypot(p.x - x, p.z - z) < 56; }); }

  private courtHalls(from: number, to: number): Three<"Matrix4">[] {
    const places: Three<"Matrix4">[] = [], { every, off, apart } = TurboChinaScenery.COURT, spots: TurboPoint[] = [];
    for (let i = from; i < to; i += every) [1, -1].forEach(side => {
      const spot = this.line.edgeAt(i, side * off, 0), y = this.land.heightAt(spot.x, spot.z);
      if (this.inOpenCourt(this.line.edgeAt(i, side * TurboPalace.WALL.off, 0), side) || this.line.near(spot.x, spot.z, off - 1.5) || !this.isCourt(spot.x, spot.z, y) || spots.some(other => Math.hypot(other.x - spot.x, other.z - spot.z) < apart + 4)) return;
      spots.push(spot); places.push(new this.three.Matrix4().makeRotationY(this.yawAcross(this.line.points[i]) + Math.PI / 2).setPosition(spot.x, y - 0.3, spot.z));
    });
    return places;
  }

  private farHalls(taken: Three<"Matrix4">[]): Three<"Matrix4">[] {
    const { x0, x1, z0, z1, every, clear } = TurboChinaScenery.HOUSES, places: Three<"Matrix4">[] = [], own = taken.map(({ elements }) => [elements[12], elements[14]]);
    for (let x = x0; x < x1; x += every) for (let z = z0; z < z1; z += every) {
      const y = this.land.heightAt(x, z);
      if (this.line.near(x, z, 40) || !this.isCourt(x, z, y) || own.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < clear) || Math.random() < 0.1) continue;
      places.push(new this.three.Matrix4().makeRotationY(Math.round(x / every) % 3 ? 0 : Math.PI / 2).setPosition(x, y - 0.3, z));
    }
    return places;
  }

  private crowd(shape: TurboGeometry, material: TurboMaterialSlot, places: Three<"Matrix4">[]): Three<"InstancedMesh"> {
    const crowd = new this.three.InstancedMesh(shape, material, places.length); places.forEach((matrix, k) => crowd.setMatrixAt(k, matrix));
    crowd.computeBoundingSphere(); crowd.receiveShadow = true;
    return crowd;
  }

  private buildPit(): void {
    const from = this.line.indexAt(TurboChinaPlan.TUNNEL.from), to = this.line.indexAt(TurboChinaPlan.TUNNEL.to), pit = new TurboWarriorPit(this.three, this.line, from, to), mouth = new TurboRoadTunnel(this.three, this.line, from, to), stone = this.modeller();
    const { earthWall, earthFloor, vault, gallery, logBeds, glow, truss } = this.materials, inside: Array<[TurboGeometry, TurboMaterialSlot]> = [[pit.walls(), earthWall], [pit.gallery(), gallery], [pit.ridgeSides(), earthWall], [pit.ridgeTops(), logBeds], [pit.bank(), earthWall], [pit.floor(), earthFloor], [pit.vault(), vault], [pit.lamps(), glow], [pit.trusses(this.modeller()), truss]];
    inside.forEach(([geometry, material]) => { this.place(this.group, geometry, material).castShadow = false; });
    this.place(this.group, mouth.headwall(stone, to, 1), this.materials.painted); this.buildMuseum(new TurboPitMuseum(this.three, this.line, from, to), from);
    this.place(this.group, new TurboTunnelMouths(this.three, this.land).ground(), this.materials.land).castShadow = false;
    const { warriors, horses } = pit.figures(), warrior = new TurboTerracottaWarrior(this.three, this.mergeGeometries), { ROOM } = TurboChinaScenery;
    this.placeFigures([warrior.near(), warrior.far(), warrior.tiny()], warriors, 1.2, ROOM.warriors); this.placeFigures([new TurboTerracottaHorse(this.three, this.mergeGeometries).build()], horses, 1.1, ROOM.horses);
  }

  private buildMuseum(museum: TurboPitMuseum, i: number): void {
    const warrior = new TurboTerracottaWarrior(this.three, this.mergeGeometries).near(), guards = museum.guards(i, -1), place = (shape: TurboGeometry, material: TurboMaterialSlot) => this.place(this.byDay, shape, material);
    this.place(this.group, museum.front(this.modeller(), i, -1), this.materials.painted); place(museum.signAt(i, -1), this.materials.museum); place(this.mergeGeometries(museum.pedestals(this.modeller(), i, -1))!, this.materials.painted);
    this.byDay.add(this.seenNearby(this.crowd(warrior, this.materials.clay, guards.map(({ place: spot, tall, base }) => spot.clone().multiply(new this.three.Matrix4().makeScale(tall, tall, tall).setPosition(0, base, 0)))), TurboChinaScenery.HALL_SEEN_M));
  }

  private placeFigures(shapes: TurboGeometry[], figures: TurboPitFigure[], size: number, perRoom: number): void {
    const { CLAY, ROOM } = TurboChinaScenery, color = new this.three.Color();
    for (let first = 0; first < figures.length; first += perRoom) {
      const room = figures.slice(first, first + perRoom), places = room.map(({ spot, yaw }) => { const tall = size * TurboRandom.between(0.95, 1.05); return new this.three.Matrix4().makeRotationY(yaw + TurboRandom.between(-0.07, 0.07)).scale(new this.three.Vector3(tall, tall, tall)).setPosition(spot.x, spot.y, spot.z); }), tones = room.map(({ light }) => color.setHex(CLAY[Math.floor(Math.random() * CLAY.length)]).multiplyScalar(light * TurboRandom.between(0.95, 1.3)).clone());
      const crowds = shapes.map(shape => { const crowd = this.crowd(shape, this.materials.clay, places); tones.forEach((tone, k) => crowd.setColorAt(k, tone)); return crowd; }), { center, radius } = crowds[0].boundingSphere!, seen = new this.three.LOD(); seen.position.copy(center);
      crowds.forEach((crowd, k) => { crowd.position.copy(center).negate(); seen.addLevel(crowd, k ? ROOM.changes[k - 1] : 0); });
      seen.addLevel(new this.three.Object3D(), ROOM.seenM + radius); this.group.add(seen);
    }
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
    const { RIVER, WATER, PEARL } = TurboChinaPlan, city = new TurboShanghaiCity(this.three, this.line, this.land, this.mergeGeometries), quay = new TurboRiverQuay(this.three, this.line), { shanghai, ball, quayWalk, quayWall, barrier } = this.materials;
    city.raise().forEach(part => { this.place(this.byNight, part, shanghai).castShadow = false; });
    new TurboPearlTower(this.three, new TurboShanghaiModel(this.three)).balls().forEach(part => { this.place(this.byNight, part.translate(PEARL.x, this.land.heightAt(PEARL.x, PEARL.z), PEARL.z), ball).castShadow = false; });
    const water = new TurboHuangpuWater(this.three).material(new TurboShanghaiPictures(this.tex).reflection(city.skyline.lights)); this.byNight.add(this.flatPlane(water, RIVER.x, RIVER.right, RIVER.z, RIVER.down, WATER));
    const layers: Array<[TurboGeometry[], TurboMaterialSlot]> = [[quay.walk(), quayWalk], [quay.wall(), quayWall], [quay.rail(), barrier]];
    new TurboLandMesh(this.three, new TurboNightStreets(this.land, city, this.line), this.materials.streets).build(this.byNight, false);
    layers.forEach(([parts, material]) => parts.forEach(part => { this.place(this.byNight, part, material).castShadow = false; }));
    this.shoreTrees = this.quayTrees(quay); this.dressNanjingRoad(new TurboNanjingRoad(this.three, this.line, this.mergeGeometries, city));
    quay.light(); this.byNight.add(...this.streetLamps(quay.lamps), this.crowd(city.boat(), shanghai, TurboChinaScenery.BOATS.map(([x, z, yaw]) => new this.three.Matrix4().makeRotationY(yaw).setPosition(x, WATER, z))));
  }

  private dressNanjingRoad(road: TurboNanjingRoad): void {
    const { neonSigns, festive, lampPool, searchBeam, treeLights } = this.materials, layers: Array<[TurboGeometry, TurboMaterialSlot]> = [[road.signs(), neonSigns], [road.lanterns(this.modeller()), festive], [road.pools(TurboChinaScenery.LAMP_EVERY), lampPool], [road.beams(), searchBeam]];
    layers.forEach(([shape, material], layer) => { const part = this.place(this.byNight, shape, material); part.castShadow = false; part.receiveShadow = false; if (layer > 1) part.renderOrder = 3; });
    this.byNight.add(new this.three.Points(road.treeLights(this.shoreTrees), treeLights));
  }

  private quayTrees(quay: TurboRiverQuay): TurboTreePlan[] { return quay.trees().map(({ x, y, z }, k) => ({ x, y, z, sc: TurboRandom.between(0.55, 0.8), rot: k * 2.4, kind: 1, tint: [0xFFD060, 0xFFC04A, 0xFFDC78][k % 3] })); }

  private streetLamps(quay: TurboPoint[]): Three<"InstancedMesh">[] {
    const places = quay.map(({ x, y, z }) => new this.three.Matrix4().makeTranslation(x, y, z)), off = this.line.width / 2 + TurboCourseLine.SHOULDER + 0.9;
    for (let i = this.line.indexAt(TurboChinaPlan.TUNNEL.to) + 6; i < this.line.count; i += TurboChinaScenery.LAMP_EVERY) [1, -1].forEach(side => { const spot = this.line.edgeAt(i, off * side, 0); if (!this.line.near(spot.x, spot.z, off - 0.8)) places.push(new this.three.Matrix4().makeTranslation(spot.x, spot.y, spot.z)); });
    const pole = this.mergeGeometries([new this.three.CylinderGeometry(0.1, 0.17, 6.4, 6).translate(0, 3.2, 0), new this.three.BoxGeometry(1.7, 0.12, 0.12).translate(0, 5.9, 0)])!, bulbs = this.mergeGeometries([[-0.8, 5.6], [0.8, 5.6], [0, 6.7]].map(([x, y]) => new this.three.SphereGeometry(0.34, 6, 4).translate(x, y, 0)))!;
    return this.blocks(places).flatMap(block => [this.crowd(pole, this.common.pole, block), this.crowd(bulbs, this.materials.glow, block)]);
  }

  private courtTrees(from: number, to: number): TurboTreePlan[] {
    const trees: TurboTreePlan[] = [], { COURT: { tree }, GINKGO } = TurboChinaScenery, first = super.treeKinds().length;
    for (let i = from; i < to; i += 5) [1, -1].forEach(side => {
      const { x, z } = this.line.edgeAt(i, side * (tree + TurboRandom.between(-0.6, 0.6)), 0), y = this.land.heightAt(x, z);
      if ((i + (side > 0 ? 0 : 2)) % 19 > 6 || this.line.near(x, z, tree - 1.5) || !this.isCourt(x, z, y) || this.inOpenCourt(this.line.edgeAt(i, side * tree, 0), side)) return;
      const { CROWN } = TurboChinaScenery, { p } = this.line.points[i], sc = TurboRandom.between(0.6, 0.72), rot = Math.atan2(p.z - z, x - p.x) + TurboRandom.between(-0.3, 0.3), broad = !this.hallNear(x + Math.cos(rot) * CROWN.out * sc, z - Math.sin(rot) * CROWN.out * sc, CROWN.reach * sc), cypress = !broad || Math.random() < 0.3;
      if (cypress && this.hallNear(x, z, CROWN.cypress)) return;
      trees.push({ x, y: y - 0.2, z, sc: cypress ? sc * 1.4 : sc, rot, kind: cypress ? 0 : first + i % TurboChinaScenery.AUTUMN_KINDS, tint: cypress ? undefined : GINKGO[i % GINKGO.length] });
    });
    return trees;
  }

  protected treeKinds(): TurboPlantableKind[] { return super.treeKinds().concat(Array.from({ length: TurboChinaScenery.AUTUMN_KINDS }, () => new TurboBlossomTree(this.three, this.mergeGeometries, 0x8A7A68).kind(this.materials.autumnLeaves, this.common.bark, TurboChinaScenery.LEAVES))); }

  private crownClear(x: number, z: number, sc: number, rot: number, to: number): boolean {
    const { CROWN, WALL_TOWERS } = TurboChinaScenery, cx = x + Math.cos(rot) * CROWN.out * sc, cz = z - Math.sin(rot) * CROWN.out * sc, reach = CROWN.reach * sc, wall = Math.max(...this.line.points.slice(0, to).map(({ lim }) => lim!)) + TurboCourseLine.WALL_GAP_M + 0.6;
    return !this.line.near(cx, cz, wall + reach) && !this.line.near(x, z, wall + 1.5) && WALL_TOWERS.every(at => { const { p } = this.line.points[this.line.indexAt(at)]; return Math.hypot(p.x - cx, p.z - cz) > wall + TurboGreatWall.TOWER.side + 0.5 + reach; });
  }

  private autumnTrees(wallEnd: number): TurboTreePlan[] {
    const spots: TurboTreePlan[] = [], { LEAVES } = TurboChinaScenery, first = super.treeKinds().length;
    for (let n = 0; n < 9000 && spots.length < 660; n++) {
      const s = this.line.points[Math.floor(Math.random() * wallEnd)].p, angle = Math.random() * Math.PI * 2, far = 16 + 82 * Math.pow(Math.random(), 1.2), x = s.x + Math.cos(angle) * far, z = s.z + Math.sin(angle) * far, y = this.land.heightAt(x, z);
      const sc = TurboRandom.between(0.7, 1.35), rot = TurboRandom.between(0, 6.28); if (!this.crownClear(x, z, sc, rot, wallEnd) || (y < 33 && Math.random() < 0.85)) continue;
      const pine = Math.random() < 0.18;
      spots.push({ x, y: y - 0.3, z, sc, rot, kind: pine ? 0 : first + n % TurboChinaScenery.AUTUMN_KINDS, tint: pine ? undefined : LEAVES[Math.floor(Math.random() * LEAVES.length)] });
    }
    return spots;
  }
}
