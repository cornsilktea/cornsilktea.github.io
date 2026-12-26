class TurboJapanMaterials {
  private made: TurboJapanMaterialSet | null = null;

  constructor(private readonly three: ThreeModule, private readonly tex: TurboTextureKit, private readonly common: TurboCommonMaterials) {}

  get(): TurboJapanMaterialSet { return this.made || (this.made = this.make()); }

  private lampPicture(): TurboTexture {
    return this.tex.cityCanvas(128, 128, (c, w, h) => { c.fillStyle = "#000000"; c.fillRect(0, 0, w, h); const light = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); light.addColorStop(0, "#6B5534"); light.addColorStop(0.4, "#3A2D1C"); light.addColorStop(1, "#000000"); c.fillStyle = light; c.fillRect(0, 0, w, h); });
  }

  private grainy(material: TurboMaterial): TurboMaterial {
    material.onBeforeCompile = shader => {
      shader.vertexShader = "varying vec2 vGround;\n" + shader.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\n\tvGround = position.xz;");
      shader.fragmentShader = "varying vec2 vGround;\n" + shader.fragmentShader.replace("#include <map_fragment>", "float blades = dot(texture2D(map, vGround * 0.21).rgb, vec3(0.8, 1.6, 0.3)), clumps = dot(texture2D(map, vGround.yx * 0.031).rgb, vec3(0.8, 1.6, 0.3)), broad = dot(texture2D(map, vGround * 0.0071).rgb, vec3(0.8, 1.6, 0.3));\n\tdiffuseColor.rgb *= clamp(0.34 + blades * 0.9 + clumps * 0.6 + broad * 0.5, 0.55, 1.6);");
    };
    material.customProgramCacheKey = () => "grainyLand";
    return material;
  }

  private make() {
    const std = (params: TurboMaterialParams) => new this.three.MeshStandardMaterial(params), both = this.three.DoubleSide;
    const once = (make: () => TurboTexture) => this.tex.uploadedOnce(make), real = (name: string) => this.common.real.get(name), signs = new TurboTokyoSigns(this.tex), flowers = new TurboBlossomPictures(this.tex), tunnelPictures = new TurboTunnelPictures(this.tex), shopPicture = once(() => signs.shops()), boardPicture = once(() => signs.boards()), screenPicture = once(() => signs.screens()), flowerPicture = once(() => flowers.clusters()), glowing = (params: import("three").MeshBasicMaterialParameters) => new this.three.MeshBasicMaterial(params);
    return {
      painted: std({ vertexColors: true, roughness: 0.95 }),
      plain: std({ color: new this.three.Color(0.21, 0.24, 0.15), roughness: 1 }),
      facades: std({ map: once(() => new TurboTokyoFacades(this.tex).picture()), vertexColors: true, roughness: 0.8 }),
      shops: std({ map: shopPicture, roughness: 0.8 }),
      boards: std({ map: boardPicture, roughness: 0.7 }),
      screens: new this.three.MeshBasicMaterial({ map: screenPicture }),
      lantern: std({ map: once(() => signs.lantern()), emissive: 0x5A0E08, emissiveIntensity: 0.5, roughness: 0.75, side: both }),
      wire: new this.three.LineBasicMaterial({ color: 0x24262B }),
      blossom: TurboBlossomTree.evenlyLit(std({ map: flowerPicture, vertexColors: true, alphaTest: 0.45, side: both, roughness: 0.9 })),
      cherryBark: std({ color: 0x54423D, roughness: 0.95 }),
      fallen: TurboFallenPetals.scattered(std({ map: once(() => flowers.fallen()), color: 0xC4C4C4, transparent: true, depthWrite: false, roughness: 0.95 })),
      tea: TurboBlossomTree.evenlyLit(std({ map: once(() => flowers.hedge(false)), vertexColors: true, side: both, roughness: 0.95 })),
      train: std({ map: once(() => TurboBulletTrain.picture(this.tex)), roughness: 0.45 }),
      land: this.grainy(std({ map: this.common.grass.map, vertexColors: true, roughness: 0.95 })),
      hedge: std({ map: once(() => flowers.hedge()), side: both, roughness: 0.95 }),
      nightFacades: glowing({ map: once(() => new TurboNightFacades(this.tex, 1024).picture()), vertexColors: true }),
      nightDetails: glowing({ vertexColors: true, color: new this.three.Color(0.15, 0.14, 0.2) }),
      nightShops: glowing({ map: shopPicture }),
      nightBoards: glowing({ map: boardPicture, color: new this.three.Color(0.85, 0.82, 0.82) }),
      neonScreens: glowing({ map: screenPicture }),
      neon: glowing({ map: once(() => new TurboNeonPictures(this.tex).picture()), color: new this.three.Color(0.95, 0.88, 0.95) }),
      glow: glowing({ vertexColors: true, side: both, color: new this.three.Color(0.85, 0.85, 0.85) }),
      lampPool: new this.three.MeshBasicMaterial({ map: this.lampPicture(), transparent: true, depthWrite: false, blending: this.three.AdditiveBlending, side: both }),
      nightBlossom: TurboBlossomTree.evenlyLit(std({ map: flowerPicture, emissiveMap: flowerPicture, emissive: 0xFFB4CF, emissiveIntensity: 0.3, vertexColors: true, alphaTest: 0.45, side: both, roughness: 0.9 })),
      runner: glowing({ map: once(() => new TurboRunnerPicture(this.tex).picture()), color: new this.three.Color(0.92, 0.92, 0.92) }),
      castle: glowing({ map: once(() => new TurboCastlePictures(this.tex).picture()), vertexColors: true, side: both }),
      farm: std({ map: once(() => new TurboFarmPictures(this.tex).picture()), vertexColors: true, side: both, roughness: 0.95 }),
      tube: glowing({ map: once(() => tunnelPictures.lining()), color: new this.three.Color(0.72, 0.72, 0.74), vertexColors: true, side: both, fog: false }),
      tubeShine: glowing({ vertexColors: true, side: both, transparent: true, depthWrite: false, blending: this.three.AdditiveBlending, fog: false }),
      tubeRing: glowing({ vertexColors: true, side: both, fog: false }),
      tubeLamp: glowing({ color: 0xFFF1D6, side: both, fog: false }),
      plaque: std({ map: once(() => tunnelPictures.plaque()), roughness: 0.7 }),
      sidewalk: this.tex.worldUvMaterial({ map: real("paving"), color: 0xDAD6CE, roughness: 0.95 }, 3, false),
      concrete: std({ color: 0x9A9890, roughness: 0.95, side: both }),
      deck: std({ color: 0x77766F, roughness: 0.95, side: both }),
      barrier: std({ color: 0xC9C6BD, roughness: 0.85, side: both }),
      yellow: std({ color: 0xE8B21E, roughness: 0.7 }),
      lamp: this.common.pole,
      glass: this.common.pole
    };
  }
}

type TurboJapanMaterialSet = ReturnType<TurboJapanMaterials["make"]>;

class TurboLongMeshSplitter {
  static readonly CHUNK_CORNERS = 4800;

  static readonly THIN_SEEN_M = 520;

  constructor(private readonly three: ThreeModule, private readonly thin: ReadonlySet<TurboMaterialSlot>) {}

  split(group: TurboObject): void {
    const long: Three<"Mesh">[] = [];
    group.traverse(object => { const mesh = object as Three<"Mesh">; if (mesh.isMesh && !(mesh as Three<"InstancedMesh">).isInstancedMesh && !Array.isArray(mesh.material) && mesh.geometry.index && mesh.geometry.index.count > TurboLongMeshSplitter.CHUNK_CORNERS * 1.5) long.push(mesh); });
    long.forEach(mesh => this.replace(mesh));
  }

  private replace(mesh: Three<"Mesh">): void {
    const index = mesh.geometry.index!.array, size = TurboLongMeshSplitter.CHUNK_CORNERS, parent = mesh.parent!;
    for (let from = 0; from < index.length; from += size) {
      const geometry = new this.three.BufferGeometry(), part = index.slice(from, from + size), box = new this.three.Box3(), spot = new this.three.Vector3(), places = mesh.geometry.attributes.position;
      Object.entries(mesh.geometry.attributes).forEach(([name, attribute]) => geometry.setAttribute(name, attribute)); geometry.setIndex(new this.three.BufferAttribute(part, 1));
      part.forEach(corner => box.expandByPoint(spot.fromBufferAttribute(places, corner))); geometry.boundingBox = box; geometry.boundingSphere = box.getBoundingSphere(new this.three.Sphere());
      const chunk = new this.three.Mesh(geometry, mesh.material); chunk.position.copy(mesh.position); chunk.quaternion.copy(mesh.quaternion); chunk.scale.copy(mesh.scale);
      chunk.castShadow = mesh.castShadow; chunk.receiveShadow = mesh.receiveShadow; chunk.renderOrder = mesh.renderOrder;
      if (!this.thin.has(mesh.material)) { parent.add(chunk); continue; }
      const near = new this.three.LOD(); near.position.copy(geometry.boundingSphere.center); chunk.position.sub(near.position);
      near.addLevel(chunk, 0); near.addLevel(new this.three.Object3D(), TurboLongMeshSplitter.THIN_SEEN_M + geometry.boundingSphere.radius); parent.add(near);
    }
    parent.remove(mesh);
  }
}

class TurboJapanScenery extends TurboScenery {
  static readonly DECK_M = 1.7;
  static readonly PIER_EVERY = 18;
  static readonly BLOSSOM_PINKS = [0xFFFFFF, 0xFFE9F0, 0xFFDDE8, 0xFFF4F7];
  static readonly BLOSSOM_KINDS = 2;
  static readonly BRIDGE = { fromX: 352, toX: 92, towersX: [298, 146], outM: 13.6 };
  static readonly PETALS_FROM_X = 380;
  static readonly CROWN_TURNS = [0, 0.6, -0.6, 1.2, -1.2, 2, -2, 3.14];
  static readonly CROWN_SIZES = [1, 0.85, 0.72];
  protected readonly materials: TurboJapanMaterialSet;
  private readonly noise: TurboLandNoise;
  private readonly land: TurboJapanLand;
  private readonly sea: TurboIslandSea;
  private readonly byDay: TurboObject;
  private readonly byNight: TurboObject;
  private mirror: TurboWetMirror | null = null;
  private drizzle: TurboDrizzle | null = null;
  private easedTo = 0;

  constructor(kit: TurboCityKit, line: TurboCourseLine, shelf: TurboJapanMaterials, private readonly sunset: TurboSunset) {
    super(kit, line);
    this.materials = shelf.get();
    this.land = new TurboJapanLand(line, this.noise = new TurboLandNoise(this.shapes));
    this.sea = new TurboIslandSea(this.three, this.tex, this.land, sunset);
    this.byDay = new this.three.Group(); this.byNight = new this.three.Group(); this.byNight.visible = false;
  }

  showNight(on: boolean): void { this.byDay.visible = !on; this.byNight.visible = on; }

  easeWeather(level: number): boolean {
    if (!this.byNight.visible || this.easedTo >= level) return false;
    this.easedTo = level; this.mirror!.simplify(true); this.drizzle!.thin(level > 1 ? 0 : 0.45); if (level > 1) this.mirror!.hide();
    return true;
  }

  protected baseHeight(x: number, z: number): number { return this.land.heightAt(x, z); }

  protected coveredMaterials(): TurboMaterial[] { return [this.materials.painted, this.materials.plain, this.materials.land]; }

  protected finishLook(): void {
    new TurboLongMeshSplitter(this.three, new Set<TurboMaterialSlot>([this.common.line, this.common.curb, ...this.common.curbStones.all(), this.materials.yellow])).split(this.group);
    new TurboSunsetMatte(this.three, this.sunset, new Set([this.common.asphalt])).apply(this.group);
    this.group.add(this.byDay, this.byNight);
    [this.byDay, this.byNight].forEach(half => new TurboSunsetMatte(this.three, this.sunset, new Set()).apply(half));
  }

  protected curbAt(index: number): TurboMaterial {
    const { VIADUCT, TUNNEL } = TurboJapanPlan, at = (progress: number) => this.line.indexAt(progress);
    if (index >= at(TUNNEL.from) && index < at(TUNNEL.to)) return this.common.curbStones.get(TurboCurbStones.TUNNEL);
    return index >= at(VIADUCT.to) && index < at(TUNNEL.from) ? this.common.curbStones.get(TurboCurbStones.GRANITE) : this.common.curb;
  }

  protected build(): void {
    this.buildRoadSurface();
    this.buildRiverRoadside({ z0: Infinity, z1: -Infinity, water: 0 }, true, () => TurboJapanScenery.DECK_M);
    [[0.12, 0.3], [-0.12, -0.3]].forEach(([a, b]) => { this.ribbon(this.group, this.line.band(a, b, 0.064, 0.064), 1, this.materials.yellow).receiveShadow = true; });
    new TurboLandMesh(this.three, this.land, this.materials.land).build(this.group, true);
    this.buildPlains(); this.buildViaduct(); this.buildTunnel(); this.buildDayside();
    const tokyo = new TurboTokyoTown(this.kit, this.line, this.materials, this.byDay, (x, z) => this.land.heightAt(x, z));
    const avenue = new TurboBlossomAvenue(this.line, new TurboRodModel(this.three, this.mergeGeometries));
    tokyo.build(); this.buildAvenue(avenue); this.buildHarborBridge();
    const osaka = this.buildOsaka();
    const blossoms = this.blossomTrees(tokyo, avenue); this.dropPetals(blossoms);
    this.plantTrees(this.buildCountry().filter(tree => tree.kind! > 1 || !osaka.crowds(tree.x, tree.z, 3 * tree.sc)).concat(blossoms, this.nightBlossoms(osaka)));
  }

  private buildPlains(): void {
    const { x, z, width, depth } = TurboJapanPlan.LAND, far = 7000, y = TurboJapanPlan.PLAIN;
    [[-far, far, -far, z + 6], [x + width - 6, far, z, 240], [-far, x + 6, z, far], [x, -480, z + depth - 6, far]].forEach(([x0, x1, z0, z1]) => this.flatPlane(this.materials.plain, x0, x1, z0, z1, y));
  }

  protected treeKinds(): TurboPlantableKind[] {
    const { blossom, cherryBark } = this.materials;
    return super.treeKinds().concat(Array.from({ length: TurboJapanScenery.BLOSSOM_KINDS }, () => new TurboBlossomTree(this.three, this.mergeGeometries).kind(blossom, cherryBark, TurboJapanScenery.BLOSSOM_PINKS)), new TurboBlossomTree(this.three, this.mergeGeometries).kind(this.materials.nightBlossom, cherryBark, TurboJapanScenery.BLOSSOM_PINKS));
  }

  private underDeck(x: number, y: number, z: number, reach: number): boolean { const wide = this.line.width / 2 + TurboCourseLine.SHOULDER + 1.5 + reach; return this.line.points.some(s => s.p.y - y > 2.6 && Math.hypot(s.p.x - x, s.p.z - z) < wide); }

  private roomForCrown(town: TurboJapaneseTown, tree: TurboTreePlan): TurboTreePlan | null {
    const { LEAN_M, SPREAD_M } = TurboBlossomTree;
    for (const size of TurboJapanScenery.CROWN_SIZES) for (const turn of TurboJapanScenery.CROWN_TURNS) {
      const sc = tree.sc * size, rot = tree.rot + turn, x = tree.x + Math.cos(rot) * LEAN_M * sc, z = tree.z - Math.sin(rot) * LEAN_M * sc, reach = SPREAD_M * sc;
      if (!town.crowds(x, z, reach) && !this.underDeck(x, tree.y!, z, reach)) return { ...tree, sc, rot };
    }
    return null;
  }

  private blossomTrees(tokyo: TurboTokyoTown, avenue: TurboBlossomAvenue): TurboTreePlan[] {
    const spots: TurboTreePlan[] = [], first = super.treeKinds().length;
    const plant = (x: number, z: number, clear: number, sc: number, rot: number) => {
      const y = this.land.heightAt(x, z);
      if (y < 2.4 || this.line.near(x, z, clear) || spots.some(tree => Math.hypot(tree.x - x, tree.z - z) < 5)) return;
      const tree = this.roomForCrown(tokyo, { x, y: y - 0.2, z, sc, rot, kind: first + spots.length % TurboJapanScenery.BLOSSOM_KINDS }); if (tree) spots.push(tree);
    };
    avenue.spots().forEach(({ x, z, turn, clear }) => plant(x, z, clear, TurboRandom.between(1.05, 1.3), turn));
    const along = spots.length;
    for (let n = 0; n < 900 && spots.length < along + 90; n++) { const x = TurboRandom.between(690, 890), z = TurboRandom.between(-430, -80); if (this.line.near(x, z, 34)) plant(x, z, 18, TurboRandom.between(0.95, 1.35), TurboRandom.between(0, 6.28)); }
    return spots;
  }

  private buildOsaka(): TurboOsakaTown {
    const osaka = new TurboOsakaTown(this.kit, this.line, this.materials, this.byNight, (x, z) => this.land.heightAt(x, z)); osaka.build();
    const [from, to] = new TurboCanalBridge(this.three, this.line, new TurboGlowModel(this.three, this.mergeGeometries)).stretch, outer = this.line.width / 2 + TurboCourseLine.SHOULDER + 1.5; this.ribbon(this.group, this.line.band(-outer, outer, -TurboJapanScenery.DECK_M, -TurboJapanScenery.DECK_M), 1, this.materials.deck, from, to + 1);
    const mirror = this.mirror = new TurboWetMirror(this.three, this.tex, this.line), drizzle = this.drizzle = new TurboDrizzle(this.three, this.line.points[this.line.indexAt(TurboJapanPlan.TUNNEL.to)]);
    mirror.addTo(this.byNight); mirror.keepOut(drizzle.mesh); this.byNight.add(drizzle.mesh); this.animations.push(seconds => { if (this.byNight.visible) { mirror.flow(seconds); drizzle.fall(seconds); } });
    return osaka;
  }

  private nightBlossoms(osaka: TurboOsakaTown): TurboTreePlan[] {
    const { x, z, radius } = TurboJapanPlan.CASTLE, kind = super.treeKinds().length + TurboJapanScenery.BLOSSOM_KINDS, spots: TurboTreePlan[] = [], add = (px: number, pz: number, turn: number) => { if (this.line.near(px, pz, 13.6)) return; const tree = this.roomForCrown(osaka, { x: px, y: this.land.heightAt(px, pz) - 0.2, z: pz, sc: TurboRandom.between(0.95, 1.25), rot: turn, kind }); if (tree) spots.push(tree); };
    for (let k = 0; k < 34; k++) { const a = k / 34 * 6.28; add(x + Math.cos(a) * (radius + 4), z + Math.sin(a) * (radius + 1), -a); }
    for (let i = this.line.indexAt(0.652); i < this.line.indexAt(0.772); i += 5) [1, -1].forEach(side => { const s = this.line.points[i], e = this.line.edgeAt(i, side * 14.5, 0); if (Math.hypot(e.x - x, e.z - z) < Math.hypot(s.p.x - x, s.p.z - z)) return; add(e.x, e.z, Math.atan2(side * s.n.z, -side * s.n.x)); });
    return spots;
  }

  private dropPetals(trees: readonly TurboTreePlan[]): void {
    new TurboFallenPetals(this.three, this.line, this.noise).build(this.line.indexAt(0.225), trees).forEach(geometry => { const petals = new this.three.Mesh(geometry, this.materials.fallen); petals.renderOrder = 2; this.byDay.add(petals); });
  }

  private buildAvenue(avenue: TurboBlossomAvenue): void {
    const wall = this.line.width / 2 + TurboCourseLine.SHOULDER, { hedge, painted } = this.materials;
    avenue.stretches().forEach(([from, to]) => [1, -1].forEach(side => {
      const long = (to - from) * this.line.step, strip = (material: TurboMaterial, points: number[][], tile: number) => this.ribbon(this.byDay, i => points.map(([off, up]) => this.line.edgeAt(i, side * off, up)), Math.round(long / tile), material, from, to);
      strip(hedge, [[wall + 1.35, -0.1], [wall + 1.3, 1.1], [wall + 0.9, 1.32], [wall + 0.5, 1.1], [wall + 0.45, -0.1]], 2.4);
    }));
    this.byDay.add(new this.three.Mesh(avenue.lanterns(), painted));
  }

  private buildHarborBridge(): void {
    const { fromX, toX, towersX, outM } = TurboJapanScenery.BRIDGE, at = (x: number) => this.indexAtX(x), bridge = new TurboHarborBridge(this.three, this.line, new TurboRodModel(this.three, this.mergeGeometries));
    this.byDay.add(new this.three.Mesh(bridge.build([at(fromX), at(toX)], towersX.map(at), outM), this.materials.painted));
  }

  private indexAtX(x: number): number { const from = this.line.indexAt(0.35), to = this.line.indexAt(0.5); let found = from; for (let i = from; i < to; i++) if (Math.abs(this.line.points[i].p.x - x) < Math.abs(this.line.points[found].p.x - x)) found = i; return found; }

  private buildDayside(): void {
    const petals = new TurboPetals(this.three, TurboJapanScenery.PETALS_FROM_X, this.sunset);
    this.byDay.add(petals.points); this.animations.push(seconds => petals.blow(seconds));
    this.byDay.add(this.sea.mesh);
    this.animations.push(seconds => this.sea.flow(seconds));
    this.byDay.add(new TurboFuji(this.three, this.tex, this.sunset).build());
  }

  private buildViaduct(): void {
    const outer = this.line.width / 2 + TurboCourseLine.SHOULDER + 1.5, from = this.line.indexAt(TurboJapanPlan.VIADUCT.from), to = this.line.indexAt(TurboJapanPlan.VIADUCT.to);
    this.ribbon(this.group, this.line.band(-outer, outer, -TurboJapanScenery.DECK_M, -TurboJapanScenery.DECK_M), 1, this.materials.deck, from, to);
    for (let i = from + 8; i < to; i += TurboJapanScenery.PIER_EVERY) {
      const s = this.line.points[i], top = s.p.y - TurboJapanScenery.DECK_M, floor = Math.min(this.land.heightAt(s.p.x, s.p.z), 3) - 1;
      if (this.onLowerRoad(i, s.p.x, s.p.z) || i > this.line.indexAt(0.3) && s.p.x < TurboJapanScenery.BRIDGE.fromX && s.p.x > TurboJapanScenery.BRIDGE.toX) continue;
      const turn = Math.atan2(-s.n.z, s.n.x);
      this.mesh(this.group, new this.three.BoxGeometry(5, top - floor - 1.4, 2.6), this.materials.concrete, s.p.x, (top + floor - 1.4) / 2, s.p.z).rotation.y = turn;
      this.mesh(this.group, new this.three.BoxGeometry(outer * 1.7, 1.5, 3), this.materials.concrete, s.p.x, top - 0.75, s.p.z).rotation.y = turn;
    }
  }

  private onLowerRoad(own: number, x: number, z: number): boolean { return this.line.points.some((s, i) => Math.abs(i - own) > 40 && Math.hypot(s.p.x - x, s.p.z - z) < 17); }

  private buildTunnel(): void {
    const from = this.line.indexAt(TurboJapanPlan.TUNNEL.from), to = this.line.indexAt(TurboJapanPlan.TUNNEL.to), tunnel = new TurboRoadTunnel(this.three, this.line, from, to), stone = new TurboRodModel(this.three, this.mergeGeometries), plain = (geometry: TurboGeometry, material: TurboMaterialSlot) => { const mesh = this.mesh(this.group, geometry, material, 0, 0, 0); mesh.castShadow = false; return mesh; };
    this.mesh(this.group, tunnel.lining(), this.materials.tube, 0, 0, 0); plain(tunnel.lamps(), this.materials.tubeLamp); plain(this.mergeGeometries(tunnel.rings()), this.materials.tubeRing);
    plain(this.mergeGeometries(tunnel.fittings(new TurboGlowModel(this.three, this.mergeGeometries))), this.materials.tubeRing); plain(tunnel.roadShine(), this.materials.tubeShine).renderOrder = 3;
    [[from, -1], [to, 1]].forEach(([i, facing]) => { this.mesh(this.group, tunnel.headwall(stone, i, facing), this.materials.painted, 0, 0, 0); plain(tunnel.plaque(i, facing), this.materials.plaque); });
    plain(new TurboTunnelMouths(this.three, this.land).ground(), this.materials.land);
  }

  private buildCountry(): TurboTreePlan[] {
    const ground = (x: number, z: number) => this.land.heightAt(x, z), model = new TurboRodModel(this.three, this.mergeGeometries), show = (geometry: TurboGeometry, material: TurboMaterial) => { const mesh = new this.three.Mesh(geometry, material); mesh.receiveShadow = true; this.byDay.add(mesh); };
    const north = this.line.points[this.line.indexAt(0.5)].n.z < 0 ? 1 : -1, tea = new TurboTeaFields(this.three, this.line, ground, onNorth => onNorth ? north : -north), village = new TurboFarmVillage(this.three, model, ground), lake = new TurboFujiLake(this.three, this.tex, this.sunset), train = new TurboBulletTrain(this.three, model, this.materials.train, ground);
    tea.rows().forEach(rows => show(rows, this.materials.tea)); village.houses().forEach(house => show(house, this.materials.farm)); [village.torii(), train.portal()].forEach(mark => show(mark, this.materials.painted));
    this.byDay.add(lake.mesh); train.addTo(this.byDay, this.materials.painted); this.animations.push(seconds => { if (this.byDay.visible) { lake.flow(seconds); train.run(seconds); } });
    return this.countryTrees((x, z) => tea.covers(x, z) || village.near(x, z) || this.land.lakeAt(x, z) < 1.12).concat(this.lakesideBlossoms(village));
  }

  private lakesideBlossoms(village: TurboFarmVillage): TurboTreePlan[] {
    const { x, z, rx, rz } = TurboJapanPlan.LAKE, first = super.treeKinds().length, spots: TurboTreePlan[] = [], add = (px: number, pz: number) => { if (!village.near(px, pz) && !this.line.near(px, pz, 15.5) && this.land.lakeAt(px, pz) > 1.08) spots.push({ x: px, y: this.land.heightAt(px, pz) - 0.2, z: pz, sc: TurboRandom.between(0.95, 1.4), rot: TurboRandom.between(0, 6.28), kind: first + spots.length % TurboJapanScenery.BLOSSOM_KINDS }); };
    for (let k = 0; k < 40; k++) { const a = k / 40 * 6.28 + TurboRandom.between(-0.06, 0.06), out = TurboRandom.between(1.17, 1.3); add(x + Math.cos(a) * rx * out, z + Math.sin(a) * rz * out); }
    [0.4805, 0.498, 0.516, 0.534, 0.5535].forEach(progress => [-1, 1].forEach(side => [0, 3].forEach(step => { const e = this.line.edgeAt(this.line.indexAt(progress) + step, side * 15.8, 0); add(e.x, e.z); })));
    return spots;
  }

  static readonly MOUTH_CLEAR_M = 34;

  private countryTrees(taken: (x: number, z: number) => boolean): TurboTreePlan[] {
    const spots: TurboTreePlan[] = [], mouths = [TurboJapanPlan.TUNNEL.from, TurboJapanPlan.TUNNEL.to].map(progress => this.line.points[this.line.indexAt(progress)].p);
    for (let n = 0; n < 6000 && spots.length < 620; n++) {
      const x = TurboRandom.between(-740, 60), z = TurboRandom.between(-560, 170), y = this.land.heightAt(x, z);
      if (y < 2.6 || this.line.near(x, z, 21) || mouths.some(p => Math.hypot(p.x - x, p.z - z) < TurboJapanScenery.MOUTH_CLEAR_M) || taken(x, z) || (y < 14 && (Math.random() < 0.6 || this.noise.at(x * 0.017, 8, z * 0.017) < 0.52))) continue;
      spots.push({ x, y: y - 0.3, z, sc: TurboRandom.between(0.8, 1.5), rot: TurboRandom.between(0, 6.28), kind: Math.random() < 0.55 ? 0 : 1 });
    }
    return spots;
  }
}
