type TurboObject = Three<"Object3D">;
type TurboMaterialSlot = Three<"Material"> | Three<"Material">[];
type TurboBox = number[];
type TurboKeepOut = (x: number, z: number, pad: number) => boolean;

interface TurboWaterBand { z0: number; z1: number; water: number }

interface TurboTreePlan { x: number; z: number; y?: number; sc: number; rot: number; kind?: number; tint?: number; tall?: number }

interface TurboTreeDetail { pineTeeth: number; pineRows: number; blob: number; trunk: number; frond: number }

interface TurboTreeBody { trunk: TurboGeometry; foliage: TurboGeometry; tints: number[]; share?: number }

interface TurboPlantableKind extends TurboTreeKind { tints: number[]; share?: number }

interface TurboSpot { x: number; z: number }

interface TurboWheelPlan { x: number; z: number; rot: number; r: number; hub: number; depth: number; hubW: number; hubR: number; tube: number; spokes: number; cabins: number; cabR: number; cabL: number; legX: number; legZ: number; legR: number; speed: number; terminal?: boolean }

interface TurboCityMaterialSet {
  sidewalk: TurboMaterial; concrete: TurboMaterial; deck: TurboMaterial; barrier: TurboMaterial; yellow: TurboMaterial; lamp: TurboMaterial; glass: TurboMaterial;
  lampHead?: TurboMaterial; lightPool?: Three<"Material">;
}

interface TurboCityKit {
  three: ThreeModule;
  mergeGeometries: TurboGeometryMerge;
  tex: TurboTextureKit;
  shapes: TurboShapes;
  common: TurboCommonMaterials;
  trees: TurboTreeKindMaker;
}

class TurboTreeKindMaker {
  static readonly FULL = { pineTeeth: 11, pineRows: 6, blob: 2, trunk: 10, frond: 15 };
  static readonly DISTANT = { pineTeeth: 4, pineRows: 2, blob: 0, trunk: 4, frond: 3 };
  private kinds: TurboPlantableKind[] | null = null;

  constructor(private readonly three: ThreeModule, private readonly shapes: TurboShapes, private readonly common: TurboCommonMaterials, private readonly mergeGeometries: TurboGeometryMerge) {}

  get(): TurboPlantableKind[] { return this.kinds || (this.kinds = this.make()); }
  private make(): TurboPlantableKind[] {
    const full = this.bodies(TurboTreeKindMaker.FULL), plain = this.bodies(TurboTreeKindMaker.DISTANT);
    const leafMats = [this.common.leaves, this.common.leaves, this.common.leaves, this.common.palmLeaves], distantMats = new Map();
    const distantMat = (leaf: TurboMaterial) => { if (!distantMats.has(leaf)) { const m = leaf.clone(); m.normalMap = null; m.vertexColors = true; distantMats.set(leaf, m); } return distantMats.get(leaf); };
    return full.map((shape, k) => ({ trunk: shape.trunk, foliage: shape.foliage, distant: this.joined(plain[k]), tints: shape.tints, share: shape.share, barkMaterial: this.common.bark, leafMaterial: leafMats[k], distantMaterial: distantMat(leafMats[k]) }));
  }
  private joined({ trunk, foliage }: TurboTreeBody): TurboGeometry {
    const parts: Array<[TurboGeometry, number[]]> = [[trunk, [0.42, 0.3, 0.24]], [foliage, [1, 1, 1]]];
    return this.mergeGeometries(parts.map(([source, rgb]) => {
      const g = source.index ? source.toNonIndexed() : source.clone(), count = g.attributes.position.count, colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) colors.set(rgb, i * 3);
      g.setAttribute("color", new this.three.BufferAttribute(colors, 3));
      return g;
    }));
  }
  private bodies(d: TurboTreeDetail): TurboTreeBody[] {
    const pineLayers = [[3.1, 4.6, 3.6], [2.45, 4.0, 5.6], [1.75, 3.3, 7.4], [1.0, 2.4, 8.9]].map(([r, h, y], k) => this.shapes.lumpy(this.shapes.branchyCone(r, h, Math.max(3, d.pineTeeth - k * 2), d.pineRows), 0.16).translate(0, y, 0));
    const leafBlobs = [[0, 5.6, 0, 2.5], [1.5, 4.9, 0.6, 1.9], [-1.4, 5.0, -0.5, 2.0], [0.3, 6.9, -0.4, 1.8], [-0.4, 4.6, 1.5, 1.7], [0.6, 4.7, -1.5, 1.7]]
      .map(([x, y, z, r]) => this.shapes.lumpy(new this.three.IcosahedronGeometry(r, d.blob), 0.28, true).translate(x, y, z));
    const rainCanopy = [[0, 6.9, 0, 3.3]].concat([0, 1, 2, 3, 4, 5, 6].map(k => { const a = k / 7 * Math.PI * 2; return [Math.cos(a) * 4.3, 6.2 + (k % 2) * 0.4, Math.sin(a) * 4.3, 2.7]; }))
      .map(([x, y, z, r]) => this.shapes.lumpy(new this.three.IcosahedronGeometry(r, d.blob), 0.3, true).scale(1, 0.48, 1).translate(x, y, z));
    const rainTrunk = this.mergeGeometries([new this.three.CylinderGeometry(0.42, 0.66, 3.6, d.trunk).translate(0, 1.8, 0)]
      .concat([0, 2.1, 4.2].map(a => new this.three.CylinderGeometry(0.2, 0.36, 4.4, Math.max(3, d.trunk - 2)).translate(0, 2.2, 0).rotateZ(0.8).rotateY(a).translate(0, 3.2, 0))));
    const palm = this.shapes.palmGeometries(d.frond);
    return [
      { trunk: new this.three.CylinderGeometry(0.2, 0.38, 4.4, d.trunk).translate(0, 2.2, 0), foliage: this.mergeGeometries(pineLayers), tints: [0x5E8F4E, 0x4F7F45, 0x6A9A55, 0x46743F], share: 0.62 },
      { trunk: new this.three.CylinderGeometry(0.26, 0.44, 5.0, d.trunk).translate(0, 2.5, 0), foliage: this.mergeGeometries(leafBlobs), tints: [0x4F9238, 0x5A9C40, 0x468632, 0x62A044], share: 0.38 },
      { trunk: rainTrunk, foliage: this.mergeGeometries(rainCanopy), tints: [0x5E8F3A, 0x6C9E42, 0x557F32] },
      { trunk: palm.trunk, foliage: palm.foliage, tints: [0x5E9A3A, 0x6BA843, 0x528A33] }
    ];
  }
}

interface TurboLampLightPlan { index: number; side: number; center: number; reach: number; along: number }

class TurboLampLight {
  static readonly ROAD_LIFT = 0.09;
  static readonly CURB_M = 1.3;
  static readonly CURB_TOP_LIFT = 0.19;
  static readonly WALK_LIFT = 0.03;
  static readonly WALK_M = 6;
  private readonly spots: number[] = [];
  private readonly uvs: number[] = [];
  private readonly faces: number[] = [];

  constructor(private readonly three: ThreeModule, private readonly line: TurboCourseLine) {}

  private profile(center: number, reach: number): number[][] {
    const edge = this.line.width / 2, curb = edge + TurboLampLight.CURB_M, outer = Math.min(center + reach, edge + TurboLampLight.WALK_M);
    const { ROAD_LIFT, CURB_TOP_LIFT, WALK_LIFT, CURB_M } = TurboLampLight, climb = (off: number) => ROAD_LIFT + (CURB_TOP_LIFT - ROAD_LIFT) * (off - edge) / CURB_M;
    return [[center - reach, ROAD_LIFT], [edge, ROAD_LIFT], ...(outer > curb ? [[curb, CURB_TOP_LIFT], [curb + 0.02, WALK_LIFT], [outer, WALK_LIFT]] : [[outer, climb(outer)]])];
  }

  shine({ index, side, center, reach, along }: TurboLampLightPlan): void {
    const columns = this.profile(center, reach), first = this.spots.length / 3, rows = Math.max(1, Math.round(along / this.line.step));
    const from = this.line.open ? Math.max(-rows, -index) : -rows, to = this.line.open ? Math.min(rows, this.line.count - 1 - index) : rows;
    for (let row = from; row <= to; row++) columns.forEach(([off, lift], column) => {
      const spot = this.line.edgeAt(index + row, side * off, lift);
      this.spots.push(spot.x, spot.y, spot.z); this.uvs.push((off - center + reach) / (2 * reach), (row + rows) / (2 * rows));
      if (row === to || column === columns.length - 1) return;
      const a = first + (row - from) * columns.length + column, b = a + columns.length;
      this.faces.push(...(side > 0 ? [a, b, a + 1, a + 1, b, b + 1] : [a, a + 1, b, a + 1, b + 1, b]));
    });
  }

  geometry(): TurboGeometry {
    const geometry = new this.three.BufferGeometry();
    geometry.setAttribute("position", new this.three.Float32BufferAttribute(this.spots, 3)); geometry.setAttribute("uv", new this.three.Float32BufferAttribute(this.uvs, 2)); geometry.setIndex(this.faces);
    return geometry;
  }
}

abstract class TurboScenery {
  private static readonly LAMP_LIGHT_M = 7.5;
  private static readonly LAMP_CLEAR_M = 4.6;
  readonly group: Three<"Group">;
  private forest: TurboForest | null = null;
  protected abstract readonly materials: TurboCityMaterialSet;
  protected readonly three: ThreeModule;
  protected readonly mergeGeometries: TurboGeometryMerge;
  protected readonly tex: TurboTextureKit;
  protected readonly shapes: TurboShapes;
  protected readonly common: TurboCommonMaterials;
  protected readonly up: TurboPoint;

  constructor(protected readonly kit: TurboCityKit, readonly line: TurboCourseLine) {
    this.three = kit.three; this.mergeGeometries = kit.mergeGeometries; this.tex = kit.tex; this.shapes = kit.shapes; this.common = kit.common;
    this.up = new this.three.Vector3(0, 1, 0);
    this.group = new this.three.Group();
    this.group.add(this.shadowPassSwitch());
  }

  protected abstract build(): void;

  protected finishLook(): void {}

  protected coveringMaterials(): TurboMaterial[] { return [this.common.asphalt, this.common.line, this.common.curb, ...this.common.curbStones.all(), this.materials.sidewalk, this.materials.barrier]; }

  protected coveredMaterials(): TurboMaterial[] { return [this.common.grass]; }

  private setDrawOrder(): void {
    const first = new Set<TurboMaterialSlot>(this.coveringMaterials()), last = new Set<TurboMaterialSlot>(this.coveredMaterials());
    this.group.traverse(object => {
      const mesh = object as Three<"Mesh">;
      if (!mesh.isMesh) return;
      if (first.has(mesh.material)) mesh.renderOrder = TurboScenery.DRAW_FIRST;
      if (last.has(mesh.material)) mesh.renderOrder = TurboScenery.DRAW_LAST;
    });
  }

  showNight(_on: boolean): void {}

  easeWeather(_level: number): boolean { return false; }

  protected baseHeight(_x: number, _z: number): number { return 0; }

  construct(): this {
    const passSwitch = this.group.children[0];
    this.build();
    new TurboStaticMerger(this.three, this.mergeGeometries).merge(this.group, this.animations, new Set<TurboObject>(this.shadowOnly.concat(passSwitch)));
    this.setDrawOrder();
    this.finishLook();
    return this;
  }

  animate(dt: number, seconds: number): void {
    this.water.forEach(material => { const offset = material.normalMap!.offset; offset.x += dt * 0.012; offset.y += dt * 0.005; });
    this.animations.forEach(step => step(seconds));
  }

  lookFrom(camera: Three<"PerspectiveCamera">, x: number, z: number): void { if (this.forest) this.forest.update(camera, x, z); }

  static readonly DRAW_FIRST = -2;
  static readonly DRAW_LAST = 2;
  static readonly SHADOW_CELL = 160;

  readonly shadowOnly: Three<"Object3D">[] = [];

  protected ribbon(group: TurboObject, edgeFn: (index: number) => TurboPoint[], vRepeat: number, mat: TurboMaterialSlot, from?: number, to?: number) {
    from = from || 0; to = (to === undefined) ? (this.line.open ? this.line.count - 1 : this.line.count) : Math.min(to, this.line.open ? this.line.count - 1 : this.line.count);
    const first = from, edges = this.finerEdges(Array.from({ length: to - first + 1 }, (_, k) => edgeFn(this.line.wrap(first + k))), this.line.def.detail || 1);
    const cnt = edges.length, across = edges[0].length, pos = new Float32Array(cnt * across * 3), uv = new Float32Array(cnt * across * 2), idx: number[] = [];
    for (let k = 0; k < cnt; k++) {
      const e = edges[k], v = k / (cnt - 1) * vRepeat;
      e.forEach((at, column) => {
        const a = k * across + column, b = a + 1, c = a + across, d = c + 1;
        pos.set([at.x, at.y, at.z], a * 3); uv.set([column / (across - 1), v], a * 2);
        if (k < cnt - 1 && column < across - 1) idx.push(a, b, c, b, d, c);
      });
    }
    const g = new this.three.BufferGeometry();
    g.setAttribute("position", new this.three.BufferAttribute(pos, 3));
    g.setAttribute("uv", new this.three.BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new this.three.Mesh(g, mat); group.add(m); return m;
  }

  private finerEdges(edges: TurboPoint[][], detail: number): TurboPoint[][] {
    if (detail === 1) return edges;
    const at = (k: number) => edges[Math.max(0, Math.min(edges.length - 1, k))], out: TurboPoint[][] = [];
    const between = (k: number, column: number, t: number) => {
      const a = at(k - 1)[column], b = at(k)[column], c = at(k + 1)[column], d = at(k + 2)[column], spot = new this.three.Vector3();
      (["x", "y", "z"] as const).forEach(axis => { const u = (c[axis] - a[axis]) / 2, v = (d[axis] - b[axis]) / 2, rise = c[axis] - b[axis]; spot[axis] = b[axis] + t * (u + t * (3 * rise - 2 * u - v + t * (u + v - 2 * rise))); });
      return spot;
    };
    for (let k = 0; k < edges.length - 1; k++) for (let part = 0; part < detail; part++) out.push(part ? edges[k].map((_, column) => between(k, column, part / detail)) : edges[k]);
    return out.concat([edges[edges.length - 1]]);
  }

  protected wallStrip(pts: TurboPoint[], yLo: number, yHi: number, mat: TurboMaterialSlot) {
    const n = pts.length, last = this.line.open ? n - 1 : n, pos = new Float32Array((last + 1) * 6), uv = new Float32Array((last + 1) * 4), idx = [];
    let dist = 0;
    for (let k = 0; k <= last; k++) {
      const p = pts[k % n];
      if (k > 0) dist += p.distanceTo(pts[k - 1]);
      pos.set([p.x, p.y + yHi, p.z, p.x, p.y + yLo, p.z], k * 6);
      uv.set([dist / 4, 1, dist / 4, 0], k * 4);
      if (k < last) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new this.three.BufferGeometry();
    g.setAttribute("position", new this.three.BufferAttribute(pos, 3));
    g.setAttribute("uv", new this.three.BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new this.three.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  protected treeKinds(): TurboPlantableKind[] { return this.kit.trees.get(); }

  protected plantTrees(spots: TurboTreePlan[]) {
    const kinds = this.treeKinds(), up = new this.three.Vector3(0, 1, 0), q = new this.three.Quaternion(), seen = kinds.map(() => 0);
    const trees = spots.map(s => {
      const kind = s.kind !== undefined ? s.kind : (Math.random() < kinds[0].share! ? 0 : 1), tints = kinds[kind].tints, y = s.y || 0;
      const matrix = new this.three.Matrix4().compose(new this.three.Vector3(s.x, y, s.z), q.setFromAxisAngle(up, s.rot), new this.three.Vector3(s.sc, s.sc * (s.tall || 1) * TurboRandom.between(0.9, 1.15), s.sc));
      return { kind, matrix, tint: new this.three.Color(s.tint || tints[seen[kind]++ % tints.length]), x: s.x, y, z: s.z };
    });
    this.forest = this.group.userData.forest = new TurboForest(this.three, this.group, kinds, trees);
    this.shadowOnly.push(...this.forest.shadowCasters);
  }

  protected startGridBox(i: number, lat: number) {
    const s = this.line.points[this.line.wrap(i)], front = this.line.wrap(i + 5), rear = this.line.wrap(i - 5), ahead = this.line.points[front], behind = this.line.points[rear], span = this.line.wrap(front - rear) || 10;
    const box = new this.three.Group(); box.rotation.order = "YXZ";
    box.position.set(s.p.x + s.n.x * lat, s.p.y + 0.09, s.p.z + s.n.z * lat);
    box.rotation.y = Math.atan2(-s.t.x, -s.t.z);
    box.rotation.x = Math.atan2(ahead.p.y - behind.p.y, this.line.step * span);
    [[0, -2.6, 2.7, 0.3], [-1.35, -0.45, 0.24, 4.6], [1.35, -0.45, 0.24, 4.6]].forEach(([x, z, w, d]) => {
      const bar = new this.three.Mesh(new this.three.PlaneGeometry(w, d).rotateX(-Math.PI / 2), this.common.line);
      bar.position.set(x, 0, z); bar.receiveShadow = true; box.add(bar);
    });
    this.group.add(box);
  }

  protected yawAcross(point: TurboCoursePoint): number { return Math.atan2(-point.n.z, point.n.x); }

  protected curbAt(_index: number): TurboMaterial { return this.common.curb; }

  private curbRuns(spans: ReadonlyArray<[number, number | undefined]>): Array<{ from: number; to: number | undefined; material: TurboMaterial }> {
    return spans.flatMap(([from, to]) => {
      const last = to === undefined ? (this.line.open ? this.line.count - 1 : this.line.count) : to, runs: Array<{ from: number; to: number | undefined; material: TurboMaterial }> = [];
      let start = from, material = this.curbAt(this.line.wrap(from));
      for (let i = from + 1; i < last; i++) { const next = this.curbAt(this.line.wrap(i)); if (next === material) continue; runs.push({ from: start, to: i, material }); start = i; material = next; }
      return runs.concat({ from: start, to: start === from ? to : last, material });
    });
  }

  protected buildRoadSurface(gaps: number[][] = []) {
    const ground = (m: Three<"Mesh">) => { m.receiveShadow = true; return m; };
    const last = this.line.count - 1, spans: Array<[number, number | undefined]> = gaps.length ? [0, ...gaps.map(gap => gap[1])].map((from, k): [number, number] => [from, k < gaps.length ? gaps[k][0] : last]).filter(([from, to]) => to > from) : [[0, undefined]];
    const road = (edgeFn: (index: number) => TurboPoint[], vRepeat: number, mat: TurboMaterialSlot) => spans.forEach(([from, to]) => {
      const share = to === undefined ? 1 : (to - from) / (this.line.count - 1);
      ground(this.ribbon(this.group, edgeFn, Math.max(1, Math.round(vRepeat * share)), mat, from, to));
    });
    road(i => this.line.roadRow(i, 0.05), 1, this.common.asphalt);
    [1, -1].forEach(sg => road(this.line.band(sg * (this.line.width / 2 - 0.35), sg * (this.line.width / 2 - 0.6), 0.062, 0.062), 1, this.common.line));
    const curbRep = Math.round(this.line.length / 3);
    this.curbRuns(spans).forEach(({ from, to, material }) => [this.line.band(this.line.width / 2 + 1.3, this.line.width / 2, 0.15, 0.07), this.line.band(-this.line.width / 2, -(this.line.width / 2 + 1.3), 0.07, 0.15)].forEach(edgeFn => {
      const share = to === undefined ? 1 : (to - from) / (this.line.count - 1);
      ground(this.ribbon(this.group, edgeFn, Math.max(1, Math.round(curbRep * share)), material, from, to));
    }));
    const gantry = (gi: number) => {
      ground(this.ribbon(this.group, this.line.band(this.line.width / 2, -this.line.width / 2, 0.075, 0.075), 1, this.common.checker, gi - 2, gi + 3));
      const s0 = this.line.points[gi], side = s0.lim ? s0.lim + TurboCourseLine.WALL_GAP_M : this.line.width / 2 + 2.2, hgt = 9;
      [1, -1].forEach(sg => {
        const post = new this.three.Mesh(new this.three.CylinderGeometry(0.35, 0.42, hgt, 20), this.common.post);
        post.position.set(s0.p.x + s0.n.x * side * sg, s0.p.y + hgt / 2, s0.p.z + s0.n.z * side * sg); post.castShadow = true; this.group.add(post);
      });
      const beam = new this.three.Mesh(new this.three.BoxGeometry(side * 2 + 1, 1.6, 1.0), [this.common.post, this.common.post, this.common.post, this.common.post, this.common.beam, this.common.beam]);
      beam.position.set(s0.p.x, s0.p.y + hgt, s0.p.z); beam.rotation.y = this.yawAcross(s0); beam.castShadow = true; this.group.add(beam);
    };
    gantry(this.line.open ? this.line.start + 8 : 2);
    for (let order = 0; order < TurboCourseLine.GRID_SLOTS; order++) { const slot = this.line.gridSlot(order); this.startGridBox(slot.index, slot.lat); }
    if (this.line.open) {
      gantry(this.line.finish);
      [this.line.count - 1].forEach(i => {
        const e = this.line.points[i], yaw = this.yawAcross(e);
        this.common.endWall = this.common.endWall || new this.three.MeshStandardMaterial({ map: this.common.real.get("concrete_light"), normalMap: this.common.real.get("concrete_lightN"), roughness: 0.85 });
        const wall = new this.three.Mesh(this.shapes.scaleBoxUv(new this.three.BoxGeometry(this.line.width + 2 * TurboCourseLine.SHOULDER + 0.4, 1.05, 0.6), this.line.width + 2 * TurboCourseLine.SHOULDER + 0.4, 1.05, 0.6, 4, 1.05), this.common.endWall);
        wall.position.set(e.p.x, e.p.y + 0.525, e.p.z); wall.rotation.y = yaw; wall.castShadow = true; wall.receiveShadow = true; this.group.add(wall);
      });
    }
  }

  readonly water: TurboMaterial[] = [];

  readonly animations: Array<(seconds: number) => void> = [];

  protected mesh(parent: TurboObject, geo: TurboGeometry, mat: TurboMaterialSlot, x: number, y: number, z: number) {
    const m = new this.three.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }

  protected flatPlane(mat: TurboMaterialSlot, x0: number, x1: number, z0: number, z1: number, y: number) {
    const m = new this.three.Mesh(new this.three.PlaneGeometry(x1 - x0, z1 - z0), mat);
    m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; this.group.add(m); return m;
  }

  protected buildRiverRoadside(R: TurboWaterBand, noPiers?: boolean, wallDrop?: (index: number) => number) {
    const outer = this.line.width / 2 + TurboCourseLine.SHOULDER + 1.5, drop = wallDrop || ((i: number) => this.line.points[i].p.y), sideOff = this.line.unfoldedOffsets(outer);
    const wet = (i: number) => { const z = this.line.points[i].p.z; return z > R.z0 - 2 && z < R.z1 + 2; };
    const underCurb = this.line.width / 2 - 0.3;
    this.ribbon(this.group, i => [this.line.edgeAt(i, sideOff[1][i], -0.02), this.line.edgeAt(i, underCurb, -0.02)], 1, this.materials.sidewalk).receiveShadow = true;
    this.ribbon(this.group, i => [this.line.edgeAt(i, -underCurb, -0.02), this.line.edgeAt(i, -sideOff[-1][i], -0.02)], 1, this.materials.sidewalk).receiveShadow = true;
    this.line.ranges(i => this.line.points[i].p.y > 0.25 && !wet(i)).forEach(([a, b]) => [1, -1].forEach(sg => {
      this.ribbon(this.group, i => [this.line.edgeAt(i, sg * sideOff[sg][i], -0.02), this.line.edgeAt(i, sg * sideOff[sg][i], -drop(i) - 0.05)], 1, this.materials.concrete, a, b).receiveShadow = true;
    }));
    this.line.ranges(wet).forEach(([a, b]) => {
      [1, -1].forEach(sg => { this.ribbon(this.group, i => [this.line.edgeAt(i, sg * outer, -0.02), this.line.edgeAt(i, sg * outer, -2.6)], 1, this.materials.concrete, a, b).castShadow = true; });
      this.ribbon(this.group, this.line.band(outer, -outer, -2.6, -2.6), 1, this.materials.deck, a, b);
      if (!noPiers) for (let i = a + 6; i < b; i += 18) {
        const s = this.line.points[i], top = s.p.y - 2.6, h = top - R.water + 0.5;
        const pier = this.mesh(this.group, new this.three.BoxGeometry(outer * 1.5, h, 3.4), this.materials.concrete, s.p.x, R.water - 0.5 + h / 2, s.p.z);
        pier.rotation.y = Math.atan2(-s.n.z, s.n.x);
      }
    });
    const off = this.line.width / 2 + TurboCourseLine.SHOULDER;
    [1, -1].forEach(sg => { const rp = this.line.railPoints(off, sg, 3); this.buildGuard(rp.idx.map(i => this.line.edgeAt(i, off * sg, 0))); });
  }

  protected buildGuard(edge: TurboPoint[]): void { this.group.add(this.wallStrip(edge, 0, 1.05, this.materials.barrier)); }

  protected lampSpots(): Array<[TurboPoint, number, number, number]> {
    const off = this.line.width / 2 + TurboCourseLine.SHOULDER + 1.2, spots: Array<[TurboPoint, number, number, number]> = [];
    for (let i = 6; i < this.line.count; i += 16) [1, -1].forEach(sg => {
      const e = this.line.edgeAt(i, off * sg, 0);
      if (this.line.near(e.x, e.z, off - 1)) return;
      spots.push([e, Math.atan2(-sg * this.line.points[i].n.z, sg * this.line.points[i].n.x), i, sg]);
    });
    return spots;
  }

  protected buildStreetDetails(centerLine: boolean) {
    if (centerLine) [[0.12, 0.3], [-0.12, -0.3]].forEach(([a, b]) => { this.ribbon(this.group, this.line.band(a, b, 0.064, 0.064), 1, this.materials.yellow).receiveShadow = true; });
    const lampGeo = this.mergeGeometries([
      new this.three.CylinderGeometry(0.13, 0.18, 9, 8).translate(0, 4.5, 0),
      new this.three.BoxGeometry(2.6, 0.18, 0.18).translate(-1.3, 8.9, 0)
    ].concat(this.materials.lampHead ? [] : [new this.three.BoxGeometry(0.9, 0.22, 0.45).translate(-2.4, 8.8, 0)]));
    const off = this.line.width / 2 + TurboCourseLine.SHOULDER + 1.2, spots = this.lampSpots();
    const lamps = new this.three.InstancedMesh(lampGeo, this.materials.lamp, spots.length), mtx = new this.three.Matrix4(), q = new this.three.Quaternion(), one = new this.three.Vector3(1, 1, 1);
    spots.forEach(([e, a], k) => { q.setFromAxisAngle(this.up, a); lamps.setMatrixAt(k, mtx.compose(e, q, one)); });
    lamps.castShadow = true; lamps.frustumCulled = false; this.group.add(lamps);
    if (!this.materials.lampHead) return;
    const heads = new this.three.InstancedMesh(new this.three.BoxGeometry(1.1, 0.3, 0.55).translate(-2.4, 8.78, 0), this.materials.lampHead, spots.length);
    const light = new TurboLampLight(this.three, this.line), reach = TurboScenery.LAMP_LIGHT_M;
    spots.forEach(([e, a, i, side], k) => {
      q.setFromAxisAngle(this.up, a); heads.setMatrixAt(k, mtx.compose(e, q, one));
      light.shine({ index: i, side, center: off - 5, reach, along: reach });
    });
    const pools = new this.three.Mesh(light.geometry(), this.materials.lightPool);
    heads.frustumCulled = false; pools.frustumCulled = false; pools.renderOrder = 1; this.group.add(heads); this.group.add(pools);
  }

  protected streetTreeSpots(keepOut: TurboKeepOut) {
    const spots: TurboTreePlan[] = [], off = this.line.width / 2 + TurboCourseLine.SHOULDER + 3.4, step = Math.max(1, Math.round(18 / this.line.step)), tints = [0x86A83E, 0x98B346, 0x7C9F3A], lamps = this.lampSpots().map(([e]) => e);
    const besideLamp = (i: number, sg: number) => { const e = this.line.edgeAt(i, off * sg, 0); return lamps.some(lamp => Math.hypot(lamp.x - e.x, lamp.z - e.z) < TurboScenery.LAMP_CLEAR_M); };
    [1, -1].forEach(sg => {
      for (let mark = 3; mark < this.line.count; mark += step) {
        const i = [0, 1, -1, 2, -2, 3, -3].map(shift => this.line.wrap(mark + shift)).find(at => !besideLamp(at, sg)); if (i === undefined) continue;
        const s = this.line.points[i]; if (s.p.y > 0.3) continue;
        const x = s.p.x + s.n.x * off * sg, z = s.p.z + s.n.z * off * sg;
        if (this.line.near(x, z, off - 1) || keepOut(x, z, 0)) continue;
        spots.push({ x, z, sc: TurboRandom.between(0.5, 0.65), rot: TurboRandom.between(0, 6.28), kind: 1, tint: tints[i % 3] });
      }
    });
    return spots;
  }

  protected hillHeightAt(o: TurboHill, x: number, z: number) {
    const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), th = Math.atan2(dz, dx);
    if (d > o.r * 1.4) return 0;
    let f = Math.min(1, d / o.r);
    for (let k = 0; k < 8; k++) { const q = this.shapes.hillPoint(o, th, f), rr = Math.hypot(q[0], q[2]); if (rr < 1e-3) break; f = Math.min(1.3, f * d / rr); }
    return f >= 1 ? 0 : this.shapes.hillPoint(o, th, f)[1];
  }

  protected rods(parent: TurboObject, mat: TurboMaterialSlot, segs: TurboPoint[][], r: number, radial: number) {
    if (!segs.length) return null;
    const geo = new this.three.CylinderGeometry(r, r, 1, radial || 6).translate(0, 0.5, 0), mesh = new this.three.InstancedMesh(geo, mat, segs.length);
    const mtx = new this.three.Matrix4(), q = new this.three.Quaternion(), dir = new this.three.Vector3(), sc = new this.three.Vector3();
    segs.forEach(([a, b], k) => { dir.subVectors(b, a); const len = dir.length(); q.setFromUnitVectors(this.up, dir.normalize()); mesh.setMatrixAt(k, mtx.compose(a, q, sc.set(1, len, 1))); });
    mesh.castShadow = true; mesh.frustumCulled = false; parent.add(mesh);
    return mesh;
  }

  protected groupAt(x: number, z: number, rot?: number) { const g = new this.three.Group(); g.position.set(x, this.baseHeight(x, z), z); g.rotation.y = rot || 0; this.group.add(g); return g; }

  protected buildFerrisWheel(o: TurboWheelPlan, frame: TurboMaterial, cabin: TurboMaterial) {
    const g = this.groupAt(o.x, o.z, o.rot), rim = new this.three.Group(), R = o.r, rods: TurboPoint[][] = [], legs: TurboPoint[][] = [];
    rim.position.y = o.hub; g.add(rim);
    [-1, 1].forEach(sz => {
      this.mesh(rim, new this.three.TorusGeometry(R, o.tube, 8, 160), frame, 0, 0, sz * o.depth);
      this.mesh(rim, new this.three.TorusGeometry(R * 0.92, o.tube * 0.7, 6, 160), frame, 0, 0, sz * o.depth);
    });
    for (let k = 0; k < o.spokes; k++) {
      const a = k / o.spokes * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      [-1, 1].forEach(sz => rods.push([new this.three.Vector3(0, 0, sz * o.hubW), new this.three.Vector3(c * R * 0.92, s * R * 0.92, sz * o.depth)]));
      rods.push([new this.three.Vector3(c * R, s * R, -o.depth), new this.three.Vector3(c * R, s * R, o.depth)]);
      const a2 = (k + 1) / o.spokes * Math.PI * 2;
      rods.push([new this.three.Vector3(c * R * 0.92, s * R * 0.92, -o.depth), new this.three.Vector3(Math.cos(a2) * R, Math.sin(a2) * R, o.depth)]);
    }
    this.rods(rim, frame, rods, o.tube * 0.3, 4);
    this.mesh(rim, new this.three.CylinderGeometry(o.hubR, o.hubR, o.hubW * 2 + 1, 24).rotateX(Math.PI / 2), frame, 0, 0, 0);
    const cab = new this.three.CapsuleGeometry(o.cabR, o.cabL, 3, 8).rotateX(Math.PI / 2), cabs = new this.three.InstancedMesh(cab, cabin, o.cabins), mtx = new this.three.Matrix4();
    for (let k = 0; k < o.cabins; k++) { const a = k / o.cabins * Math.PI * 2, rr = R + o.cabR + o.tube; cabs.setMatrixAt(k, mtx.makeTranslation(Math.cos(a) * rr, Math.sin(a) * rr, 0)); }
    cabs.frustumCulled = false; rim.add(cabs);
    [-1, 1].forEach(sz => [-1, 1].forEach(sx => legs.push([new this.three.Vector3(sx * o.legX, 0, sz * (o.depth + o.legZ)), new this.three.Vector3(0, o.hub, sz * o.hubW)])));
    this.rods(g, frame, legs, o.legR, 10);
    if (o.terminal) this.mesh(g, new this.three.BoxGeometry(o.legX * 2.6, 9, 26).translate(0, 4.5, 0), this.materials.glass, 0, 0, 0);
    this.animations.push(t => { rim.rotation.z = t * o.speed; });
  }

  protected towerStack(g: TurboObject, mat: TurboMaterialSlot, secs: number[][]) { let y = 0; secs.forEach(([w, d, c, h]) => { this.mesh(g, this.shapes.prism(this.shapes.chamferShape(w, d, c), h), mat, 0, y, 0); y += h; }); return y; }

  protected footprintLookup(boxes: TurboBox[]) {
    const CELL = 40, grid = new Map<string, TurboBox[]>(), keyOf = (cx: number, cz: number) => cx + "," + cz;
    boxes.forEach(b => {
      const [x, , z, w, , d] = b, reach = Math.hypot(w, d) / 2;
      for (let cx = Math.floor((x - reach) / CELL); cx <= Math.floor((x + reach) / CELL); cx++)
        for (let cz = Math.floor((z - reach) / CELL); cz <= Math.floor((z + reach) / CELL); cz++) {
          const k = keyOf(cx, cz); if (!grid.has(k)) grid.set(k, []); grid.get(k)!.push(b);
        }
    });
    const hitsBox = ([bx, , bz, w, , d, rot]: TurboBox, x: number, z: number, r: number) => {
      const dx = x - bx, dz = z - bz, c = Math.cos(rot), sn = Math.sin(rot);
      return Math.abs(dx * c - dz * sn) < w / 2 + r && Math.abs(dx * sn + dz * c) < d / 2 + r;
    };
    return (x: number, z: number, r: number) => {
      for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
        for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) {
          const list = grid.get(keyOf(cx, cz));
          if (list && list.some(b => hitsBox(b, x, z, r))) return true;
        }
      return false;
    };
  }

  protected shadowPassSwitch() {
    const geo = new this.three.BufferGeometry(); geo.setAttribute("position", new this.three.Float32BufferAttribute([], 3));
    const sw = new this.three.Mesh(geo, new this.three.MeshBasicMaterial());
    sw.castShadow = true; sw.frustumCulled = false;
    sw.onBeforeShadow = () => this.shadowOnly.forEach(m => { m.visible = true; });
    return sw;
  }

  protected buildShadowCasterCells(boxes: TurboBox[], geo: TurboGeometry, mat: TurboMaterialSlot) {
    const cells = new Map<string, TurboBox[]>(), mtx = new this.three.Matrix4(), q = new this.three.Quaternion(), v = new this.three.Vector3(), sc = new this.three.Vector3();
    boxes.forEach(b => {
      const key = Math.floor(b[0] / TurboScenery.SHADOW_CELL) + "," + Math.floor(b[2] / TurboScenery.SHADOW_CELL);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push(b);
    });
    cells.forEach(list => {
      const mesh = new this.three.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, y, z, w, h, d, r], i) => { q.setFromAxisAngle(this.up, r); mesh.setMatrixAt(i, mtx.compose(v.set(x, y, z), q, sc.set(w, h, d))); });
      mesh.computeBoundingSphere(); mesh.castShadow = true; this.group.add(mesh); this.shadowOnly.push(mesh);
    });
  }
}
