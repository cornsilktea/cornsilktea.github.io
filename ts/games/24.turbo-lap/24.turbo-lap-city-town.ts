interface TurboCityBuildingKit extends TurboBuildingKit { banners: TurboAtlasBoards }

interface TurboCityLook extends TurboTownLook { banners: TurboMaterialSlot }

interface TurboLotRule { y: number; district: number; footing?: number; heights?: readonly [number, number] }

interface TurboCityLot extends TurboLot { footing: number; district: number }

type TurboCourseSpot = TurboCourseLine["points"][number];

interface TurboCityRules {
  blocked(x: number, z: number, pad: number): boolean;
  street(spot: TurboCourseSpot, side: number): TurboLotRule | null;
  behind(x: number, z: number): TurboLotRule | null;
}

interface TurboCityBuilders { street: TurboTokyoBuilding[][]; behind: TurboTokyoBuilding[][] }

abstract class TurboCityBuilding extends TurboTokyoBuilding {
  constructor(protected readonly kit: TurboCityBuildingKit) { super(kit); }

  protected base(lot: TurboLot, color: number): void {
    if (!this.arcade) { super.base(lot, color); return; }
    const m = this.kit.model, G = TurboTokyoBuilding.GROUND_M, { w, d } = lot, posts = Math.max(2, Math.round(w / 4.4));
    m.slab(w, G, d - this.arcade, 0, 0, -this.arcade / 2, color); m.box(w, 0.4, this.arcade + 0.05, 0, G - 0.4, d / 2 - this.arcade / 2, color);
    for (let k = 0; k <= posts; k++) m.slab(0.62, G - 0.3, 0.62, -w / 2 + 0.31 + k * (w - 0.62) / posts, 0, d / 2 - 0.32, color);
  }

  protected banner(x: number, y: number, z: number, wide: number, tall: number, cell: number, stand: Three<"Matrix4">): void {
    this.kit.model.slab(wide + 0.12, tall + 0.12, 0.24, x, y - 0.06, z + 0.1, 0x33373C); this.kit.banners.add(new this.kit.three.PlaneGeometry(wide, tall).translate(x, y + tall / 2, z + 0.24), cell % 16, 1, stand);
  }

  protected coolers(x: number, y: number, z: number, turned: boolean): void {
    const m = this.kit.model; m.slab(0.92, 0.68, 0.42, x, y, z + 0.22, 0xE2E3DE); m.slab(0.46, 0.46, 0.04, x - 0.12, y + 0.11, z + 0.45, 0x6B7175); if (turned) m.slab(1, 0.07, 0.5, x, y - 0.08, z + 0.25, 0x7A7E80);
  }
}

class TurboCityBackBuilding extends TurboCityBuilding {
  static readonly DEPTH = [16, 24] as const;
  readonly depth = TurboCityBackBuilding.DEPTH;

  constructor(kit: TurboCityBuildingKit, private readonly skins: ReadonlyArray<readonly [number, number]>, readonly widths: readonly [number, number], readonly heights: readonly [number, number], private readonly roof = 0xFFFFFF) { super(kit); }

  protected shape({ w, h, d }: TurboLot, _stand: Three<"Matrix4">, order: number): void {
    const { facade } = this.kit, [skin, side] = this.skins[order % this.skins.length], tint = this.pick(TurboTokyoBuilding.PALE), low = 4.2, split = h > 40 ? this.pick([1, 0.6, 0.75]) : 1, body = Math.max(3.3, Math.round((h * split - low) / 3.3) * 3.3), gray = TurboTokyoFacades.CELL.sideGray;
    facade.block(w + 0.4, low, d + 0.4, 0, 0, 0, gray, gray, 0xA9A6A0); facade.block(w, body, d, 0, low, 0, skin, side, tint);
    const rest = Math.round((h - low - body) / 3.3) * 3.3, top = low + body + Math.max(0, rest), wide = rest > 0 ? 0.72 : 1; if (rest > 0) facade.block(w * wide, rest, d * wide, 0, low + body, 0, skin, side, tint);
    facade.block(w * 0.34 * wide, 3.3, d * 0.36 * wide, w * 0.08, top, 0, gray, gray, this.roof); facade.block(w * 0.15 * wide, 1.8, d * 0.2 * wide, -w * 0.22 * wide, top, d * 0.14, gray, gray, 0xFFFFFF);
  }
}

class TurboCityPodium extends TurboCityBuilding {
  static readonly BAY_M = 7;
  readonly widths = [40, 170] as const;
  readonly heights = [14, 30] as const;

  constructor(kit: TurboCityBuildingKit, private readonly skin: number, private readonly trim: number) { super(kit); }

  protected shape({ w, h, d }: TurboLot, stand: Three<"Matrix4">, order: number): void {
    const { facade, model: m, screens, three } = this.kit, low = 5.4, { BAY_M } = TurboCityPodium, across = Math.round(w / BAY_M), along = Math.round(d / BAY_M);
    facade.block(w - 2.4, low, d - 2.4, 0, 0, 0, this.skin, this.skin, 0xD8DEE2); facade.block(w, h - low, d, 0, low, 0, this.skin, this.skin, 0xFFFFFF);
    [low - 0.5, low + (h - low) / 2, h - 0.7].forEach((y, k) => m.box(w + (k ? 0.8 : 1.6), k === 1 ? 0.5 : 1, d + (k ? 0.8 : 1.6), 0, y, 0, this.trim));
    for (let k = 0; k <= across; k++) [-1, 1].forEach(side => m.box(0.55, h, 0.7, -w / 2 + k * w / across, 0, side * (d / 2 + 0.1), this.trim)); for (let k = 1; k < along; k++) [-1, 1].forEach(side => m.box(0.7, h, 0.55, side * (w / 2 + 0.1), 0, -d / 2 + k * d / along, this.trim));
    m.slab(w * 0.3, 3.4, d * 0.3, w * 0.2, h, 0, this.trim); m.slab(w * 0.16, 2.4, d * 0.24, -w * 0.25, h, 0, 0x9BA0A3); const wide = Math.min(22, w * 0.24), tall = Math.min(h - low - 2.4, wide / 2);
    [0, Math.PI].forEach(turn => screens.add(new three.PlaneGeometry(tall * 2, tall).translate(0, low + 1.2 + tall / 2, d / 2 + 0.7).rotateY(turn), order % 4, 1, stand));
  }
}

abstract class TurboCitySigns {
  constructor(private readonly tex: TurboTextureKit) {}

  protected atlas(w: number, h: number, scale: number, columns: number, names: readonly string[], draw: (c: CanvasRenderingContext2D, name: string, k: number, w: number, h: number) => void): TurboTexture {
    const rows = names.length / columns; return this.tex.scaledCanvas(w, h, scale, c => names.forEach((name, k) => { c.save(); c.translate(k % columns * w / columns, Math.floor(k / columns) * h / rows); c.beginPath(); c.rect(0, 0, w / columns, h / rows); c.clip(); c.textAlign = "center"; c.textBaseline = "middle"; draw(c, name, k, w / columns, h / rows); c.restore(); }));
  }
}

class TurboCityLots {
  static readonly SETBACK_M = 6;
  static readonly NEAR_M = 118;
  static readonly STREET_GAP = [0.5, 1.8] as const;
  readonly street: TurboCityLot[] = [];
  readonly behind: TurboCityLot[] = [];

  constructor(private readonly line: TurboCourseLine, private readonly rules: TurboCityRules, private readonly builders: TurboCityBuilders) {}

  get all(): TurboCityLot[] { return this.street.concat(this.behind); }

  lineStreet(): void {
    const { line } = this;
    [1, -1].forEach(side => { for (let i = 0; i < line.count;) { const lot = this.streetLot(i, side); if (lot) this.street.push(lot); i += Math.max(1, Math.round((lot ? lot.w + TurboRandom.between(...TurboCityLots.STREET_GAP) : 3) / line.step)); } });
  }

  private streetLot(i: number, side: number): TurboCityLot | null {
    const { line } = this, order = this.street.length, setback = line.width / 2 + TurboCourseLine.SHOULDER + TurboCityLots.SETBACK_M;
    for (let attempt = 0; attempt < 4; attempt++) {
      const first = line.points[i % line.count], rule = this.rules.street(first, side); if (!rule) return null;
      const list = this.builders.street[rule.district], builder = list[(order + (attempt > 1 ? attempt : 0)) % list.length], [narrow, broad] = builder.widths, w = attempt % 2 ? narrow : TurboRandom.between(narrow, broad), s = line.points[(i + Math.round(w / 2 / line.step)) % line.count], spot = this.rules.street(s, side); if (!spot) return null;
      const d = TurboRandom.between(...builder.depth), out = setback + d / 2 + (attempt > 1 ? 2.2 : 0), lot = this.lot(s.p.x + s.n.x * out * side, spot.y, s.p.z + s.n.z * out * side, w, d, Math.atan2(-side * s.n.x, -side * s.n.z), builder, spot, true);
      if (TurboCityLots.corners(lot).every(([x, z]) => !line.near(x, z, setback - 1.2) && !this.rules.blocked(x, z, 0)) && this.free(lot, 0.2)) return lot;
    }
    return null;
  }

  fillBehind(x0: number, x1: number, z0: number, z1: number, step: number): void {
    const { line } = this, clear = line.width / 2 + TurboCourseLine.SHOULDER + TurboCityLots.SETBACK_M + 14;
    for (let gx = x0; gx <= x1; gx += step) for (let gz = z0; gz <= z1; gz += step) {
      const x = gx + TurboRandom.between(-3, 3), z = gz + TurboRandom.between(-3, 3), away = line.nearestDistance(x, z, TurboCityLots.NEAR_M); if (away >= TurboCityLots.NEAR_M || away < clear) continue;
      const rule = this.rules.behind(x, z); if (!rule) continue;
      const list = this.builders.behind[rule.district], builder = list[this.behind.length % list.length], lot = this.lot(x, rule.y, z, TurboRandom.between(...builder.widths), TurboRandom.between(...builder.depth), TurboRandom.between(-0.06, 0.06), builder, rule, false);
      if (!this.rules.blocked(x, z, Math.hypot(lot.w, lot.d) / 2) && !line.near(x, z, clear - 8 + Math.max(lot.w, lot.d) / 2) && this.free(lot, 1.5)) this.behind.push(lot);
    }
  }

  private lot(x: number, y: number, z: number, w: number, d: number, turn: number, builder: TurboTokyoBuilding, rule: TurboLotRule, front: boolean): TurboCityLot { return { x, y, z, w, d, turn, builder, front, low: false, footing: rule.footing || 0, district: rule.district, h: TurboRandom.between(...(rule.heights || builder.heights)) }; }

  private free(lot: TurboCityLot, pad: number): boolean { return !this.street.some(other => TurboCityLots.touching(lot, other, pad)) && !this.behind.some(other => TurboCityLots.touching(lot, other, pad)); }

  static corners({ x, z, w, d, turn }: TurboCityLot): number[][] { const c = Math.cos(turn), s = Math.sin(turn); return [[1, 1], [1, -1], [-1, -1], [-1, 1], [0, 1]].map(([a, b]) => [x + a * w / 2 * c + b * d / 2 * s, z - a * w / 2 * s + b * d / 2 * c]); }

  static touching(a: TurboCityLot, b: TurboCityLot, pad: number): boolean {
    const dx = b.x - a.x, dz = b.z - a.z; if (Math.hypot(dx, dz) > (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2 + pad) return false;
    return [a.turn, a.turn + Math.PI / 2, b.turn, b.turn + Math.PI / 2].every(angle => { const c = Math.cos(angle), s = -Math.sin(angle), reach = (o: TurboCityLot) => o.w / 2 * Math.abs(Math.cos(o.turn) * c - Math.sin(o.turn) * s) + o.d / 2 * Math.abs(Math.sin(o.turn) * c + Math.cos(o.turn) * s); return Math.abs(dx * c + dz * s) < reach(a) + reach(b) + pad; });
  }
}

abstract class TurboCityTown {
  static readonly CELL_M = 120;
  static readonly DETAIL_M = 260;
  protected readonly made: TurboCityBuildingKit;
  private lots: TurboCityLots | null = null;

  constructor(protected readonly kit: TurboCityKit, private readonly line: TurboCourseLine, private readonly look: TurboCityLook, private readonly group: TurboObject, facade: TurboFacadeModel, model: TurboRodModel, private readonly shadows: boolean) {
    const board = (columns: number, rows: number) => new TurboAtlasBoards(kit.three, kit.mergeGeometries, columns, rows);
    this.made = { three: kit.three, facade, model, signs: board(8, 2), screens: board(2, 2), banners: board(4, 4) };
  }

  protected abstract builders(): TurboCityBuilders;

  protected adorn(_lot: TurboCityLot, _stand: Three<"Matrix4">, _order: number): void {}

  podium(x: number, z: number, w: number, h: number, d: number, turn: number, skin: number, trim: number): TurboCityLot { return { x, y: 0, z, w, h, d, turn, low: false, front: false, footing: 0, district: 0, builder: new TurboCityPodium(this.made, skin, trim) }; }

  protected abstract readonly area: readonly [number, number, number, number];
  protected abstract readonly behindStep: number;

  raise(rules: TurboCityRules, places: readonly TurboCityLot[] = []): TurboCityLot[] {
    const lots = this.lots = new TurboCityLots(this.line, rules, this.builders()); lots.lineStreet(); lots.fillBehind(...this.area, this.behindStep);
    const all = lots.all.concat(places), walls = new Map<string, TurboGeometry[]>(), details = new Map<string, TurboGeometry[]>(), keep = (cells: Map<string, TurboGeometry[]>, key: string, geometry: TurboGeometry) => { const list = cells.get(key); if (list) list.push(geometry); else cells.set(key, [geometry]); };
    all.forEach((lot, order) => {
      const stand = this.standing(lot), key = Math.floor(lot.x / TurboCityTown.CELL_M) + "," + Math.floor(lot.z / TurboCityTown.CELL_M); lot.builder.raise(lot, stand, order); this.adorn(lot, stand, order);
      if (lot.footing) this.made.facade.block(lot.w, lot.footing, lot.d, 0, -lot.footing, 0, TurboTokyoFacades.CELL.sideGray, TurboTokyoFacades.CELL.sideGray, 0x9A9890);
      keep(walls, key, this.made.facade.take(stand)); if (!this.made.model.empty) keep(details, key, this.made.model.take(stand));
    });
    walls.forEach(list => this.show(this.kit.mergeGeometries(list), this.look.walls, this.shadows)); details.forEach(list => this.showUpClose(this.kit.mergeGeometries(list)));
    this.openShops(all.filter(lot => lot.front)); this.showBoards(); return all;
  }

  protected standing({ x, y, z, turn }: TurboCityLot): Three<"Matrix4"> { return new this.kit.three.Matrix4().makeRotationY(turn).setPosition(x, y, z); }

  private show(geometry: TurboGeometry, material: TurboMaterialSlot, shaded: boolean): void { const mesh = new this.kit.three.Mesh(geometry, material); mesh.castShadow = shaded; mesh.receiveShadow = this.shadows; this.group.add(mesh); }

  private showUpClose(geometry: TurboGeometry): void {
    const three = this.kit.three, near = new three.LOD(), mesh = new three.Mesh(geometry, this.look.details); geometry.computeBoundingSphere();
    near.position.copy(geometry.boundingSphere!.center); mesh.position.copy(near.position).negate(); mesh.receiveShadow = this.shadows;
    near.addLevel(mesh, 0); near.addLevel(new three.Object3D(), TurboCityTown.DETAIL_M); this.group.add(near);
  }

  private openShops(lots: readonly TurboCityLot[]): void {
    const three = this.kit.three, shops = new TurboAtlasBoards(three, this.kit.mergeGeometries, 8, 2);
    lots.forEach((lot, k) => {
      const count = Math.max(1, Math.min(6, Math.round(lot.w / 4.4))), wide = (lot.w - 0.6) / count, stand = this.standing(lot);
      for (let n = 0; n < count; n++) shops.add(new three.PlaneGeometry(wide - 0.12, 4.5).translate((n - (count - 1) / 2) * wide, 2.3, lot.d / 2 - lot.builder.arcade + 0.12), (k * 3 + n * 5) % 16, 1, stand);
    });
    if (!shops.empty) this.show(shops.take(), this.look.shops, false);
  }

  private showBoards(): void {
    const { signs, banners, screens } = this.made, { look } = this; ([[signs, look.boards], [banners, look.banners], [screens, look.screens]] as Array<[TurboAtlasBoards, TurboMaterialSlot]>).forEach(([atlas, material]) => { if (!atlas.empty) this.show(atlas.take(), material, false); });
  }
}
