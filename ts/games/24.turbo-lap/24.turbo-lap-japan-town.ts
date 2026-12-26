interface TurboLot { x: number; y: number; z: number; w: number; h: number; d: number; turn: number; low: boolean; front: boolean; builder: TurboTokyoBuilding }

interface TurboKeptPlace { x: number; z: number; radius: number }

class TurboStreetFront {
  static readonly SETBACK_M = 7.6;
  static readonly OLD_TOWN_UNTIL = 0.056;
  static readonly BLOCK_M = 34;
  static readonly POCKET_M = 5;
  static readonly POCKET_REACH_M = 34;
  readonly lots: TurboLot[] = [];

  constructor(private readonly line: TurboCourseLine, private readonly groundAt: (x: number, z: number) => number, private readonly kept: readonly TurboKeptPlace[], private readonly builders: TurboTokyoBuilders) {}

  lineStreet(from: number, to: number): void {
    const edge = this.line.width / 2 + TurboCourseLine.SHOULDER + TurboStreetFront.SETBACK_M;
    [1, -1].forEach(side => {
      for (let at = from; at < to;) {
        const progress = (at - this.line.start) / (this.line.finish - this.line.start), low = progress < TurboStreetFront.OLD_TOWN_UNTIL, builder = low ? this.builders.shop : this.builders.onStreet(this.lots.length), w = TurboRandom.between(...builder.widths), d = TurboRandom.between(...builder.depth), h = TurboRandom.between(...builder.heights);
        const s = this.line.points[at], spot = this.line.edgeAt(at, side * (edge + d / 2 - builder.closer), 0), placed = this.place({ x: spot.x, y: 0, z: spot.z, w, h, d, turn: Math.atan2(-side * s.n.x, -side * s.n.z), low, front: true, builder });
        at += placed ? Math.max(3, Math.round((w + 0.6) / this.line.step)) : 2;
      }
    });
  }

  fill(x0: number, x1: number, z0: number, z1: number): void {
    const size = TurboStreetFront.BLOCK_M;
    for (let x = x0; x < x1; x += size) for (let z = z0; z < z1; z += size) this.place({ x: x + TurboRandom.between(-3, 3), y: 0, z: z + TurboRandom.between(-3, 3), w: TurboRandom.between(18, 27), h: 12 + 62 * Math.pow(Math.random(), 2.1), d: TurboRandom.between(18, 27), turn: 0, low: false, front: false, builder: this.builders.back });
  }

  fillPockets(x0: number, x1: number, z0: number, z1: number): void {
    const size = TurboStreetFront.POCKET_M;
    for (let x = x0; x < x1; x += size) for (let z = z0; z < z1; z += size) {
      if (!this.line.near(x, z, TurboStreetFront.POCKET_REACH_M)) continue;
      const road = this.line.points.reduce((best, s) => (s.p.x - x) ** 2 + (s.p.z - z) ** 2 < (best.p.x - x) ** 2 + (best.p.z - z) ** 2 ? s : best).p;
      const builder = this.builders.onStreet(this.lots.length), turn = Math.atan2(road.x - x, road.z - z);
      [[14, 11], [10, 9], [8, 7]].some(([w, d]) => this.place({ x, y: 0, z, w, h: TurboRandom.between(9, 17), d, turn, low: false, front: true, builder }));
    }
  }

  covers(x: number, z: number, reach: number): boolean {
    return this.lots.some(lot => {
      const dx = x - lot.x, dz = z - lot.z, c = Math.cos(lot.turn), s = Math.sin(lot.turn);
      return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - lot.w / 2), Math.max(0, Math.abs(dx * s + dz * c) - lot.d / 2)) < reach;
    });
  }

  stand(x: number, z: number, w: number, h: number, d: number, turn: number): void { this.place({ x, y: 0, z, w, h, d, turn, low: false, front: true, builder: this.builders.onStreet(this.lots.length) }, true); }

  private place(lot: TurboLot, chosen = false): boolean {
    const ground = this.groundAt(lot.x, lot.z), c = Math.cos(lot.turn), s = Math.sin(lot.turn), clear = this.line.width / 2 + TurboCourseLine.SHOULDER + (lot.low ? 3 : 5);
    if (!chosen && (ground < 2.4 || ground > 9) || !chosen && this.kept.some(place => Math.hypot(place.x - lot.x, place.z - lot.z) < place.radius + lot.w / 2)) return false;
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [0, 0], [-1, 0], [1, 0]]) { const a = u * lot.w / 2, b = v * lot.d / 2; if (this.line.near(lot.x + a * c + b * s, lot.z - a * s + b * c, clear)) return false; }
    if (this.lots.some(other => this.touching(lot, other))) return false;
    lot.y = chosen ? 3 : ground - 0.6; this.lots.push(lot);
    return true;
  }

  private touching(a: TurboLot, b: TurboLot): boolean {
    const dx = b.x - a.x, dz = b.z - a.z;
    if (Math.hypot(dx, dz) > (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2) return false;
    return ![a.turn, a.turn + Math.PI / 2, b.turn, b.turn + Math.PI / 2].some(axis => {
      const ax = Math.cos(axis), az = -Math.sin(axis), reach = (lot: TurboLot) => Math.abs(Math.cos(lot.turn) * ax - Math.sin(lot.turn) * az) * lot.w / 2 + Math.abs(Math.sin(lot.turn) * ax + Math.cos(lot.turn) * az) * lot.d / 2;
      return Math.abs(dx * ax + dz * az) > reach(a) + reach(b) - 0.3;
    });
  }
}

class TurboAtlasBoards {
  private readonly parts: TurboGeometry[] = [];

  constructor(private readonly three: ThreeModule, private readonly mergeGeometries: TurboGeometryMerge, private readonly columns: number, private readonly rows: number) {}

  add(geometry: TurboGeometry, cell: number, cells: number, matrix: Three<"Matrix4">): void {
    const uv = geometry.attributes.uv, column = cell % this.columns, row = Math.floor(cell / this.columns);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (column + uv.getX(i) * cells) / this.columns, 1 - (row + 1 - uv.getY(i)) / this.rows);
    this.parts.push(geometry.applyMatrix4(matrix));
  }

  take(): TurboGeometry { return this.mergeGeometries(this.parts); }

  get empty(): boolean { return !this.parts.length; }
}

interface TurboTownLook { walls: TurboMaterialSlot; details: TurboMaterialSlot; shops: TurboMaterialSlot; boards: TurboMaterialSlot; screens: TurboMaterialSlot }

abstract class TurboJapaneseTown {
  static readonly SHOP_M = 4.6;
  static readonly CELL_M = 120;
  static readonly DETAIL_M = 260;
  protected readonly model: TurboRodModel;
  protected readonly front: TurboStreetFront;
  protected readonly screens: TurboAtlasBoards;
  private readonly signs: TurboAtlasBoards;

  constructor(protected readonly kit: TurboCityKit, protected readonly line: TurboCourseLine, protected readonly look: TurboTownLook, protected readonly group: TurboObject, protected readonly groundAt: (x: number, z: number) => number, private readonly kept: readonly TurboKeptPlace[], private readonly facade: TurboFacadeModel) {
    const { three, mergeGeometries } = kit;
    this.model = new TurboRodModel(three, mergeGeometries); this.signs = new TurboAtlasBoards(three, mergeGeometries, 8, 2); this.screens = new TurboAtlasBoards(three, mergeGeometries, 2, 2);
    this.front = new TurboStreetFront(line, groundAt, kept, new TurboTokyoBuilders({ three, facade, model: this.model, signs: this.signs, screens: this.screens }));
  }

  abstract build(): void;

  crowds(x: number, z: number, reach: number): boolean { return this.front.covers(x, z, reach) || this.kept.some(place => Math.hypot(place.x - x, place.z - z) < place.radius + reach); }

  protected standing(x: number, y: number, z: number, turn: number): Three<"Matrix4"> { return new this.kit.three.Matrix4().makeRotationY(turn).setPosition(x, y, z); }

  protected show(geometry: TurboGeometry, material: TurboMaterialSlot, shaded = true): Three<"Mesh"> {
    const mesh = new this.kit.three.Mesh(geometry, material); mesh.castShadow = shaded; mesh.receiveShadow = true; this.group.add(mesh);
    return mesh;
  }

  protected raiseBuildings(): void {
    const walls = new Map<string, TurboGeometry[]>(), details = new Map<string, TurboGeometry[]>(), keep = (cells: Map<string, TurboGeometry[]>, key: string, geometry: TurboGeometry) => { const list = cells.get(key); if (list) list.push(geometry); else cells.set(key, [geometry]); };
    this.front.lots.forEach((lot, order) => {
      const stand = this.standing(lot.x, lot.y, lot.z, lot.turn), key = Math.floor(lot.x / TurboJapaneseTown.CELL_M) + "," + Math.floor(lot.z / TurboJapaneseTown.CELL_M);
      lot.builder.raise(lot, stand, order);
      keep(walls, key, this.facade.take(stand)); if (!this.model.empty) keep(details, key, this.model.take(stand));
    });
    walls.forEach(list => this.show(this.kit.mergeGeometries(list), this.look.walls)); details.forEach(list => this.showUpClose(this.kit.mergeGeometries(list)));
  }

  protected showUpClose(geometry: TurboGeometry): void {
    const three = this.kit.three, near = new three.LOD(), mesh = new three.Mesh(geometry, this.look.details); geometry.computeBoundingSphere();
    near.position.copy(geometry.boundingSphere!.center); mesh.position.copy(near.position).negate(); mesh.receiveShadow = true;
    near.addLevel(mesh, 0); near.addLevel(new three.Object3D(), TurboJapaneseTown.DETAIL_M); this.group.add(near);
  }

  protected openShops(): void {
    const three = this.kit.three, shops = new TurboAtlasBoards(three, this.kit.mergeGeometries, 8, 2);
    this.front.lots.filter(lot => lot.front).forEach((lot, k) => {
      const count = Math.max(1, Math.min(4, Math.floor(lot.w / TurboJapaneseTown.SHOP_M))), wide = (lot.w - 0.8) / count, stand = this.standing(lot.x, lot.y, lot.z, lot.turn);
      for (let n = 0; n < count; n++) shops.add(new three.PlaneGeometry(wide - 0.15, 4).translate((n - (count - 1) / 2) * wide, 2.7, lot.d / 2 + 0.12), (k * 3 + n * 5) % 16, 1, stand);
    });
    this.show(shops.take(), this.look.shops, false); this.show(this.signs.take(), this.look.boards, false);
  }
}

class TurboTokyoTown extends TurboJapaneseTown {
  static readonly GATE_AT = 0.028;
  static readonly CROSSING = { x: 806, z: -391, long: 34 };
  static readonly PLACES = { pagoda: { x: 1006, z: -500, radius: 15 }, sky: { x: 1130, z: -150, radius: 24 }, redTower: { x: 398, z: -112, radius: 30 }, towerView: { x: 500, z: -128, radius: 30 }, screens: { x: 721, z: -366, radius: 17 } };
  static readonly STREET_TO = 0.4;
  private readonly marks: TurboTokyoLandmarks;

  constructor(kit: TurboCityKit, line: TurboCourseLine, private readonly materials: TurboJapanMaterialSet, group: TurboObject, groundAt: (x: number, z: number) => number) {
    super(kit, line, { walls: materials.facades, details: materials.painted, shops: materials.shops, boards: materials.boards, screens: materials.screens }, group, groundAt, Object.values(TurboTokyoTown.PLACES), new TurboFacadeModel(kit.three));
    this.marks = new TurboTokyoLandmarks(kit.three, this.model);
  }

  build(): void {
    this.front.lineStreet(4, this.line.indexAt(TurboTokyoTown.STREET_TO));
    this.front.fill(430, 1230, -820, 130);
    this.raiseBuildings(); this.openShops(); this.paveCrossing(); this.placeLandmarks(); this.stringWires();
  }

  private paveCrossing(): void {
    const three = this.kit.three, stripes: TurboGeometry[] = [], { x, z, long } = TurboTokyoTown.CROSSING, half = this.line.width / 2 - 1.2;
    const stripe = (sx: number, sz: number, w: number, d: number, turn: number) => stripes.push(new three.PlaneGeometry(w, d).rotateX(-Math.PI / 2).rotateY(turn).translate(sx, 4.066, sz));
    [-long / 2, long / 2].forEach(at => { for (let across = -half + 0.4; across <= half; across += 1.15) stripe(x + at, z + across, 3.8, 0.55, 0); });
    const mesh = this.show(this.kit.mergeGeometries(stripes), this.kit.common.line, false); mesh.renderOrder = 1;
  }

  private placeLandmarks(): void {
    const { pagoda, sky, redTower, screens } = TurboTokyoTown.PLACES, painted = this.materials.painted, three = this.kit.three, i = this.line.indexAt(TurboTokyoTown.GATE_AT), s = this.line.points[i];
    const gate = this.standing(s.p.x, s.p.y - 0.2, s.p.z, Math.atan2(-s.n.z, s.n.x));
    this.show(this.marks.gate(this.line.width / 2 + TurboCourseLine.SHOULDER + 1.4).scale(1, 1.2, 1.4).applyMatrix4(gate), painted);
    this.show(this.marks.lantern().scale(1.4, 1.35, 1.4).translate(0, 5.4, 0).applyMatrix4(gate), this.materials.lantern);
    this.show(this.marks.pagoda().translate(pagoda.x, this.groundAt(pagoda.x, pagoda.z), pagoda.z), painted);
    this.show(this.marks.skyTower().translate(sky.x, 2, sky.z), painted, false);
    this.show(this.marks.redTower().translate(redTower.x, 2.6, redTower.z), painted, false);
    const wall = this.screens, stand = this.standing(screens.x, 3, screens.z, Math.PI / 2);
    this.model.pillar(7.5, 7.5, 44, 0, 0, 1.5, 0xD9DEE2, 28); this.model.box(19, 31, 12, 13.5, 0, -2, 0xB9C2CA); this.model.box(19, 26, 12, -13.5, 0, -2, 0xA6B0BA);
    this.show(this.model.take(stand), painted);
    wall.add(new three.CylinderGeometry(7.75, 7.75, 15, 24, 1, true, -1.15, 2.3).translate(0, 32, 1.5), 0, 1, stand);
    wall.add(new three.PlaneGeometry(15, 12).translate(13.5, 21, 4.2), 1, 1, stand); wall.add(new three.PlaneGeometry(15, 12).translate(-13.5, 17, 4.2), 3, 1, stand); wall.add(new three.PlaneGeometry(15, 8).translate(13.5, 9.5, 4.2), 2, 1, stand);
    this.show(wall.take(), this.materials.screens, false);
  }

  private stringWires(): void {
    const three = this.kit.three, wires: number[] = [], poles: TurboGeometry[] = [], out = this.line.width / 2 + TurboCourseLine.SHOULDER + 1.6; let before: TurboPoint | null = null;
    for (let i = this.line.indexAt(0.064); i < this.line.indexAt(0.17); i += 13) {
      const at = this.line.edgeAt(i, out, 0), s = this.line.points[i];
      if (this.line.near(at.x, at.z, out - 0.8)) { before = null; continue; }
      this.model.pillar(0.2, 0.14, 10.5, 0, 0, 0, 0x8D8A84, 8); this.model.box(2.2, 0.16, 0.16, 0, 9.6, 0, 0x5C6066); this.model.box(1.7, 0.16, 0.16, 0, 8.7, 0, 0x5C6066); this.model.pillar(0.34, 0.34, 1, 0.55, 7.2, 0, 0xA9B0B6, 8);
      poles.push(this.model.take(this.standing(at.x, at.y - 0.1, at.z, Math.atan2(-s.n.z, s.n.x))));
      if (before) [[-1, 9.75], [0, 9.75], [1, 9.75], [-0.8, 8.85], [0.8, 8.85]].forEach(([, up], k) => {
        const drop = 0.5 + k * 0.12, spot = (t: number) => [before!.x + (at.x - before!.x) * t + (k - 2) * 0.35, before!.y + up - drop * 4 * t * (1 - t), before!.z + (at.z - before!.z) * t];
        for (let n = 0; n < 5; n++) wires.push(...spot(n / 5), ...spot((n + 1) / 5));
      });
      before = at;
    }
    if (poles.length) this.show(this.kit.mergeGeometries(poles), this.materials.painted);
    const strings = new three.BufferGeometry(); strings.setAttribute("position", new three.Float32BufferAttribute(wires, 3));
    this.group.add(new three.LineSegments(strings, this.materials.wire));
  }
}
