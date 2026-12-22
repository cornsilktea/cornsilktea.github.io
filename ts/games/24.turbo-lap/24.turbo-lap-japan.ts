class TurboJapanMaterials {
  static readonly WINDOWS = ["#FFD9A0", "#FFE9C4", "#CFE4FF", "#FFC27A"];
  private made: TurboJapanMaterialSet | null = null;

  constructor(private readonly three: ThreeModule, private readonly tex: TurboTextureKit, private readonly common: TurboCommonMaterials) {}

  get(): TurboJapanMaterialSet { return this.made || (this.made = this.make()); }

  private windows(wall: string, pane: () => string): TurboTexture {
    return this.tex.cityCanvas(256, 256, (c, w, h) => {
      c.fillStyle = wall; c.fillRect(0, 0, w, h);
      for (let row = 0; row < 8; row++) for (let column = 0; column < 8; column++) { c.fillStyle = pane(); c.fillRect(column * 32 + 5, row * 32 + 8, 22, 17); }
    });
  }

  private make() {
    const std = (params: TurboMaterialParams) => new this.three.MeshStandardMaterial(params), both = this.three.DoubleSide, pick = (colors: string[]) => colors[Math.floor(Math.random() * colors.length)];
    const bright = (r: number, g: number, b: number) => new this.three.Color(r, g, b);
    const real = (name: string) => this.common.real.get(name), signs = new TurboTokyoSigns(this.tex), pink = signs.blossoms();
    const nightPane = () => Math.random() < 0.55 ? "#07080C" : pick(TurboJapanMaterials.WINDOWS);
    return {
      painted: std({ vertexColors: true, roughness: 0.95 }),
      plain: std({ color: new this.three.Color(0.21, 0.24, 0.15), roughness: 1 }),
      towers: [
        this.tex.facadeMaterial({ map: real("facade_office"), color: bright(2.1, 2.05, 1.95), roughness: 0.8 }, 18, 0x8C8A84), this.tex.facadeMaterial({ map: real("facade_glass"), color: bright(1.45, 1.5, 1.55), roughness: 0.4 }, 24, 0x7C8084),
        this.tex.facadeMaterial({ map: real("facade_concrete"), color: bright(1.9, 1.85, 1.75), roughness: 0.8 }, 13, 0x8A8882), this.tex.facadeMaterial({ map: real("facade_brick"), color: bright(1.6, 1.55, 1.5), roughness: 0.85 }, 14, 0x8C8078),
        this.tex.facadeMaterial({ map: signs.balconies("#EDE7DA", "#CFC6B6"), roughness: 0.85 }, 16, 0xA8A49C), this.tex.facadeMaterial({ map: signs.balconies("#D9DEE2", "#F4F4F0"), roughness: 0.85 }, 15, 0x9FA3A6)
      ],
      shops: std({ map: signs.shops(), roughness: 0.8 }),
      boards: std({ map: signs.boards(), roughness: 0.7 }),
      screens: new this.three.MeshBasicMaterial({ map: signs.screens() }),
      lantern: std({ map: signs.lantern(), emissive: 0x5A0E08, emissiveIntensity: 0.5, roughness: 0.75, side: both }),
      wire: new this.three.LineBasicMaterial({ color: 0x24262B }),
      blossom: std({ map: pink, roughness: 0.9 }),
      farBlossom: std({ map: pink, vertexColors: true, roughness: 0.9 }),
      osaka: this.tex.facadeMaterial({ map: this.windows("#3A3C46", nightPane), emissiveMap: this.windows("#000000", nightPane), emissive: 0xFFFFFF, emissiveIntensity: 0.8, roughness: 0.8 }, 26, 0x15161C),
      tube: std({ color: 0x8C8A84, emissive: 0x6B4A28, emissiveIntensity: 0.3, roughness: 0.85, side: both }),
      portal: std({ color: 0xA7A49B, roughness: 0.9 }),
      tubeLamp: new this.three.MeshBasicMaterial({ color: 0xFFC680, side: both }),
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

class TurboJapanScenery extends TurboScenery {
  static readonly DECK_M = 1.7;
  static readonly PIER_EVERY = 18;
  static readonly LOT_M = 36;
  static readonly BLOSSOM_PINKS = [0xFFFFFF, 0xFFE9F0, 0xFFDDE8, 0xFFF4F7];
  static readonly BRIDGE = { fromX: 352, toX: 92, towersX: [298, 146], outM: 13.6 };
  static readonly PETALS_FROM_X = 380;
  static readonly TOWNS = {
    osaka: { x0: -1560, x1: -650, z0: 60, z1: 640, low: 8, high: 40 }
  };
  protected readonly materials: TurboJapanMaterialSet;
  private readonly noise: TurboLandNoise;
  private readonly land: TurboJapanLand;
  private readonly sea: TurboIslandSea;
  private readonly byDay: TurboObject;
  private readonly byNight: TurboObject;

  constructor(kit: TurboCityKit, line: TurboCourseLine, shelf: TurboJapanMaterials, private readonly sunset: TurboSunset) {
    super(kit, line);
    this.materials = shelf.get();
    this.land = new TurboJapanLand(line, this.noise = new TurboLandNoise(this.shapes));
    this.sea = new TurboIslandSea(this.three, this.tex, this.land, sunset);
    this.byDay = new this.three.Group(); this.byNight = new this.three.Group(); this.byNight.visible = false;
  }

  showNight(on: boolean): void { this.byDay.visible = !on; this.byNight.visible = on; }

  protected baseHeight(x: number, z: number): number { return this.land.heightAt(x, z); }

  protected coveredMaterials(): TurboMaterial[] { return [this.materials.painted, this.materials.plain]; }

  protected finishLook(): void {
    new TurboSunsetMatte(this.three, this.sunset, new Set([this.common.asphalt])).apply(this.group);
    this.group.add(this.byDay, this.byNight);
    [this.byDay, this.byNight].forEach(half => new TurboSunsetMatte(this.three, this.sunset, new Set()).apply(half));
  }

  protected build(): void {
    this.buildRoadSurface();
    this.buildRiverRoadside({ z0: Infinity, z1: -Infinity, water: 0 }, true, () => TurboJapanScenery.DECK_M);
    [[0.12, 0.3], [-0.12, -0.3]].forEach(([a, b]) => { this.ribbon(this.group, this.line.band(a, b, 0.064, 0.064), 1, this.materials.yellow).receiveShadow = true; });
    new TurboLandMesh(this.three, this.land, this.materials.painted).build(this.group, true);
    this.buildPlains(); this.buildViaduct(); this.buildTunnel(); this.buildDayside();
    const tokyo = new TurboTokyoTown(this.kit, this.line, this.materials, this.byDay, (x, z) => this.land.heightAt(x, z));
    tokyo.build(); this.buildHarborBridge();
    this.buildTown(TurboJapanScenery.TOWNS.osaka, this.materials.osaka, this.byNight);
    this.plantTrees(this.countryTrees().concat(this.blossomTrees(tokyo)));
  }

  private buildPlains(): void {
    const { x, z, width, depth } = TurboJapanPlan.LAND, far = 7000, y = TurboJapanPlan.PLAIN;
    [[-far, far, -far, z + 6], [x + width - 6, far, z, 240], [-far, x + 6, z, far], [x, -480, z + depth - 6, far]].forEach(([x0, x1, z0, z1]) => this.flatPlane(this.materials.plain, x0, x1, z0, z1, y));
  }

  protected treeKinds(): TurboPlantableKind[] {
    const kinds = super.treeKinds();
    return kinds.concat([{ ...kinds[1], leafMaterial: this.materials.blossom, distantMaterial: this.materials.farBlossom, tints: TurboJapanScenery.BLOSSOM_PINKS }]);
  }

  private blossomTrees(tokyo: TurboTokyoTown): TurboTreePlan[] {
    const spots: TurboTreePlan[] = [], kind = super.treeKinds().length, out = this.line.width / 2 + TurboCourseLine.SHOULDER + 2.4;
    const plant = (x: number, z: number, clear: number, sc: number) => {
      const y = this.land.heightAt(x, z);
      if (y < 2.4 || this.line.near(x, z, clear) || spots.some(tree => Math.hypot(tree.x - x, tree.z - z) < 5)) return;
      spots.push({ x, y: y - 0.2, z, sc, rot: TurboRandom.between(0, 6.28), kind });
    };
    for (let i = 2; i < this.line.indexAt(0.26); i += this.line.points[i].p.z < -440 ? 5 : 9) [1, -1].forEach(side => { const e = this.line.edgeAt(i, side * out, 0); if (Math.abs(i - this.line.indexAt(TurboTokyoTown.GATE_AT)) > 5) plant(e.x, e.z, out - 0.6, TurboRandom.between(0.85, 1.15)); });
    for (let n = 0; n < 900 && spots.length < 260; n++) { const x = TurboRandom.between(690, 890), z = TurboRandom.between(-430, -80); if (!tokyo.blocks(x, z, 2) && this.line.near(x, z, 30)) plant(x, z, 15.5, TurboRandom.between(0.9, 1.4)); }
    return spots;
  }

  private buildHarborBridge(): void {
    const { fromX, toX, towersX, outM } = TurboJapanScenery.BRIDGE, at = (x: number) => this.indexAtX(x), bridge = new TurboHarborBridge(this.line, new TurboRodModel(this.three, this.mergeGeometries));
    this.byDay.add(new this.three.Mesh(bridge.build([at(fromX), at(toX)], towersX.map(at), outM), this.materials.painted));
  }

  private indexAtX(x: number): number { const from = this.line.indexAt(0.35), to = this.line.indexAt(0.5); let found = from; for (let i = from; i < to; i++) if (Math.abs(this.line.points[i].p.x - x) < Math.abs(this.line.points[found].p.x - x)) found = i; return found; }

  private buildDayside(): void {
    const petals = new TurboPetals(this.three, TurboJapanScenery.PETALS_FROM_X, this.sunset);
    this.byDay.add(petals.points); this.animations.push(seconds => petals.blow(seconds));
    this.byDay.add(this.sea.mesh);
    this.animations.push(seconds => this.sea.flow(seconds));
    this.byDay.add(new this.three.Mesh(new TurboFuji(this.three, this.noise).build(), this.materials.painted));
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
    const tunnel = new TurboRoadTunnel(this.three, this.line), from = this.line.indexAt(TurboJapanPlan.TUNNEL.from), to = this.line.indexAt(TurboJapanPlan.TUNNEL.to);
    this.mesh(this.group, tunnel.tube(from, to), this.materials.tube, 0, 0, 0);
    this.mesh(this.group, tunnel.lamps(from, to), this.materials.tubeLamp, 0, 0, 0).castShadow = false;
    [from, to].forEach(i => this.mesh(this.group, tunnel.facade(i), this.materials.portal, 0, 0, 0));
  }

  private buildTown(town: { x0: number; x1: number; z0: number; z1: number; low: number; high: number }, material: TurboMaterial, half: TurboObject): void {
    const lots: number[][] = [], size = TurboJapanScenery.LOT_M, castle = TurboJapanPlan.CASTLE;
    for (let x = town.x0; x < town.x1; x += size) for (let z = town.z0; z < town.z1; z += size) {
      const w = TurboRandom.between(17, 29), d = TurboRandom.between(17, 29), tall = town.low + (town.high - town.low) * Math.pow(Math.random(), 2.2);
      const ground = this.land.heightAt(x, z);
      if (ground < 2.4 || ground > 9 || this.line.near(x, z, 34) || Math.hypot(x - castle.x, z - castle.z) < castle.radius) continue;
      lots.push([x, ground - 1, z, w, tall, d]);
    }
    const blocks = new this.three.InstancedMesh(new this.three.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), material, lots.length), matrix = new this.three.Matrix4(), tint = new this.three.Color();
    lots.forEach(([x, y, z, w, h, d], k) => { blocks.setMatrixAt(k, matrix.makeScale(w, h, d).setPosition(x, y, z)); blocks.setColorAt(k, tint.setHSL(TurboRandom.between(0.05, 0.13), TurboRandom.between(0, 0.22), TurboRandom.between(0.72, 0.95))); });
    blocks.frustumCulled = false; half.add(blocks);
  }

  private countryTrees(): TurboTreePlan[] {
    const spots: TurboTreePlan[] = [];
    for (let n = 0; n < 6000 && spots.length < 620; n++) {
      const x = TurboRandom.between(-740, 60), z = TurboRandom.between(-560, 170), y = this.land.heightAt(x, z);
      if (y < 2.6 || this.line.near(x, z, 21) || (y < 14 && Math.random() < 0.8)) continue;
      spots.push({ x, y: y - 0.3, z, sc: TurboRandom.between(0.8, 1.5), rot: TurboRandom.between(0, 6.28), kind: Math.random() < 0.55 ? 0 : 1 });
    }
    return spots;
  }
}
