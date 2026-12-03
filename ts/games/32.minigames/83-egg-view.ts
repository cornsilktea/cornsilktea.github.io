interface EggScrambleModelPart {
  readonly geometry: Three<"Mesh">["geometry"];
  readonly material: Three<"Material">;
  readonly matrix: Three<"Matrix4">;
}

class EggScrambleAssets {
  static readonly DIRECTORY = "assets/kaykit/farm/";
  static readonly TILE = "hex_grass.gltf";
  static readonly DIRT = "building_dirt.gltf";
  static readonly GRAIN = "building_grain.gltf";
  static readonly FENCE = "fence_wood_straight.gltf";
  static readonly HAY = "haybale.gltf";
  static readonly HOUSE = "building_home_A_red.gltf";
  static readonly WINDMILL = "building_windmill_red.gltf";
  static readonly FAN_NODE = "building_windmill_top_fan_red";
  static readonly FILES: readonly string[] = [
    EggScrambleAssets.TILE, EggScrambleAssets.DIRT, EggScrambleAssets.GRAIN, EggScrambleAssets.FENCE,
    EggScrambleAssets.HAY, EggScrambleAssets.HOUSE, EggScrambleAssets.WINDMILL
  ];

  private readonly parts = new Map<string, EggScrambleModelPart[]>();
  private loading: Promise<void> | null = null;

  constructor(private readonly libs: ThreeLibs) {}

  load(): Promise<void> {
    if (!this.loading) this.loading = this.loadAll();
    return this.loading;
  }

  partsOf(file: string, exceptNode = ""): EggScrambleModelPart[] {
    return (this.parts.get(file) || []).filter((part) => (part.geometry.userData.node || "") !== exceptNode);
  }

  partOfNode(file: string, node: string): EggScrambleModelPart | null {
    return (this.parts.get(file) || []).find((part) => part.geometry.userData.node === node) || null;
  }

  private async loadAll(): Promise<void> {
    const loader = new this.libs.GLTFLoader();
    await Promise.all(EggScrambleAssets.FILES.map((file) => loader.loadAsync(EggScrambleAssets.DIRECTORY + file)
      .then((gltf) => this.parts.set(file, this.extract(gltf.scene)))
      .catch(() => undefined)));
  }

  private extract(root: Three<"Object3D">): EggScrambleModelPart[] {
    const THREE = this.libs.THREE;
    const found: EggScrambleModelPart[] = [];
    root.updateMatrixWorld(true);
    root.traverse((node) => {
      const mesh = node as Three<"Mesh">;
      if (!mesh.isMesh) return;
      const original = mesh.material as Three<"MeshStandardMaterial">;
      const material = new THREE.MeshLambertMaterial(original && original.map ? { map: original.map } : { color: original ? original.color : 0xffffff });
      mesh.geometry.userData.node = mesh.name || (mesh.parent ? mesh.parent.name : "");
      found.push({ geometry: mesh.geometry, material, matrix: mesh.matrixWorld.clone() });
    });
    return found;
  }
}

interface EggScramblePlacement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
}

class EggScrambleLook {
  static readonly TILE_SCALE = EggScrambleRules.TILE_RADIUS * Math.sqrt(3) / 2;
  static readonly BACKGROUND = 0xBFE3EE;
  static readonly CLIFF = 0x6B4A2E;
  static readonly CLIFF_DEPTH = 5;
  static readonly STRAW = 0xD8AE5A;
  static readonly STRAW_DARK = 0x9A7433;
  static readonly WHITE_EGG = 0xFFF6E6;
  static readonly BROWN_EGG = 0xD9A066;
  static readonly GOLD = 0xFFC529;
  static readonly GOLD_GLOW = 0x5A3C00;
  static readonly SHIELD = 0x66E0FF;
  static readonly MINE = "#FFD54A";
  static readonly EGG_STRETCH = 1.3;
  static readonly EGG_REST_Y = EggScrambleRules.EGG_RADIUS * 1.3;
  static readonly DROP_ARC = 1.4;
  static readonly CARRY_HEIGHT = 2.45;
  static readonly NEST_RADIUS = 1.55;
  static readonly NEST_HEIGHT = 0.22;
  static readonly PILE_SPACING = 0.6;
  static readonly PILE_LAYERS: readonly number[] = [1.2, 0.85, 0.5, 0.1];
  static readonly PILE_RISE = 0.4;
  static readonly PILE_OUTER_START = 2.05;
  static readonly LABEL_HEIGHT = 3.3;
  static readonly HAY_SCALE = 4;
  static readonly HOUSE_SCALE = 3.2;
  static readonly WINDMILL_SCALE = 2.8;
  static readonly FAN_SPEED = 0.9;
  static readonly EGG_CAPACITY = 160;
}

class EggScrambleScene {
  readonly scene: Three<"Scene">;
  readonly camera: Three<"PerspectiveCamera">;
  readonly world: Three<"Group">;

  constructor(libs: ThreeLibs) {
    const THREE = libs.THREE;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(EggScrambleLook.BACKGROUND);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 300);
    this.scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xA7B98A, 1.3));
    const sun = new THREE.DirectionalLight(0xFFF1D0, 1.4);
    sun.position.set(12, 30, 16);
    this.scene.add(sun);
    this.world = new THREE.Group();
    this.scene.add(this.world);
  }
}

class EggScrambleCamera {
  private static readonly TILT = 0.95;
  private static readonly MARGIN = 0.9;
  private static readonly ORBIT_RADIUS = 34;
  private static readonly ORBIT_HEIGHT = 22;
  private static readonly ORBIT_SPEED = 0.1;

  private orbit = 0;
  private fittedAspect = 0;
  private fittedDistance = 50;
  private readonly corners: Three<"Vector3">[];
  private readonly probe: Three<"Vector3">;

  constructor(libs: ThreeLibs, private readonly camera: Three<"PerspectiveCamera">, private readonly env: BrowserEnv) {
    const THREE = libs.THREE;
    const reach = EggScrambleRules.TILE_RADIUS * (EggScrambleRules.RINGS * Math.sqrt(3) + 1.2);
    this.corners = [];
    for (let index = 0; index < 12; index++) {
      const angle = index / 12 * Math.PI * 2;
      [0, 3].forEach((y) => this.corners.push(new THREE.Vector3(Math.cos(angle) * reach, y, Math.sin(angle) * reach)));
    }
    this.probe = new THREE.Vector3();
  }

  place(): void {
    const size = this.env.viewport();
    if (size.width <= 0 || size.height <= 0) return;
    const aspect = size.width / size.height;
    if (Math.abs(aspect - this.fittedAspect) > 0.001) this.fit(aspect);
    this.aim(this.fittedDistance);
  }

  showcase(dt: number): void {
    this.orbit += dt * EggScrambleCamera.ORBIT_SPEED;
    this.camera.position.set(Math.sin(this.orbit) * EggScrambleCamera.ORBIT_RADIUS, EggScrambleCamera.ORBIT_HEIGHT, Math.cos(this.orbit) * EggScrambleCamera.ORBIT_RADIUS);
    this.camera.lookAt(0, 0, 0);
  }

  private fit(aspect: number): void {
    this.fittedAspect = aspect;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    let near = 10, far = 140;
    for (let round = 0; round < 24; round++) {
      const middle = (near + far) / 2;
      if (this.fits(middle)) far = middle;
      else near = middle;
    }
    this.fittedDistance = far;
  }

  private fits(distance: number): boolean {
    this.aim(distance);
    this.camera.updateMatrixWorld(true);
    return this.corners.every((corner) => {
      this.probe.copy(corner).project(this.camera);
      return Math.abs(this.probe.x) <= EggScrambleCamera.MARGIN && Math.abs(this.probe.y) <= EggScrambleCamera.MARGIN;
    });
  }

  private aim(distance: number): void {
    this.camera.position.set(0, Math.sin(EggScrambleCamera.TILT) * distance, Math.cos(EggScrambleCamera.TILT) * distance);
    this.camera.lookAt(0, 0, 0);
  }
}

class EggScrambleInstances {
  private readonly placer: Three<"Object3D">;
  private readonly meshes: Array<Three<"InstancedMesh">> = [];

  constructor(private readonly libs: ThreeLibs, private readonly world: Three<"Group">) {
    this.placer = new libs.THREE.Object3D();
  }

  add(parts: readonly EggScrambleModelPart[], placements: readonly EggScramblePlacement[]): Array<Three<"InstancedMesh">> {
    if (placements.length === 0) return [];
    return parts.map((part) => {
      const mesh = new this.libs.THREE.InstancedMesh(part.geometry, part.material, placements.length);
      placements.forEach((placement, index) => mesh.setMatrixAt(index, this.matrixOf(placement, part.matrix)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.world.add(mesh);
      this.meshes.push(mesh);
      return mesh;
    });
  }

  matrixOf(placement: EggScramblePlacement, local: Three<"Matrix4">): Three<"Matrix4"> {
    this.placer.position.set(placement.x, placement.y, placement.z);
    this.placer.rotation.set(0, placement.yaw, 0);
    this.placer.scale.setScalar(placement.scale);
    this.placer.updateMatrix();
    return this.placer.matrix.multiply(local);
  }

  dispose(): void {
    this.meshes.forEach((mesh) => {
      this.world.remove(mesh);
      mesh.dispose();
    });
    this.meshes.length = 0;
  }
}

class EggScrambleWindmillFans {
  private readonly meshes: Array<Three<"InstancedMesh">>;
  private readonly spin: Three<"Matrix4">;
  private readonly local: Three<"Matrix4">;
  private angle = 0;

  constructor(libs: ThreeLibs, private readonly instances: EggScrambleInstances, private readonly part: EggScrambleModelPart | null, private readonly placements: readonly EggScramblePlacement[]) {
    this.meshes = part ? instances.add([part], placements) : [];
    this.meshes.forEach((mesh) => { mesh.frustumCulled = false; });
    this.spin = new libs.THREE.Matrix4();
    this.local = new libs.THREE.Matrix4();
  }

  update(dt: number): void {
    if (!this.part || this.meshes.length === 0) return;
    const part = this.part;
    this.angle += dt * EggScrambleLook.FAN_SPEED;
    this.spin.makeRotationZ(this.angle);
    this.meshes.forEach((mesh) => {
      this.placements.forEach((placement, index) => {
        this.local.copy(part.matrix).multiply(this.spin);
        mesh.setMatrixAt(index, this.instances.matrixOf(placement, this.local));
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
}

class EggScrambleMapView {
  private static readonly HAY_STACK: ReadonlyArray<{ x: number; y: number; z: number }> = [
    { x: 0, y: 0, z: -0.46 }, { x: 0, y: 0, z: 0.46 }, { x: 0, y: 0.7, z: 0 }
  ];

  private readonly instances: EggScrambleInstances;
  private readonly fans: EggScrambleWindmillFans;
  private readonly cliffGeometry: Three<"BoxGeometry">;
  private readonly cliffMaterial: Three<"MeshLambertMaterial">;

  constructor(private readonly libs: ThreeLibs, private readonly assets: EggScrambleAssets, world: Three<"Group">, private readonly match: EggScrambleMatch) {
    this.instances = new EggScrambleInstances(libs, world);
    this.cliffGeometry = new libs.THREE.BoxGeometry(0.4, EggScrambleLook.CLIFF_DEPTH, EggScrambleRules.TILE_RADIUS + 0.05);
    this.cliffMaterial = new libs.THREE.MeshLambertMaterial({ color: EggScrambleLook.CLIFF });
    this.buildGround();
    this.buildEdges();
    this.buildObstacles();
    const windmills = this.obstaclePlacements("windmill", EggScrambleLook.WINDMILL_SCALE);
    this.fans = new EggScrambleWindmillFans(libs, this.instances, assets.partOfNode(EggScrambleAssets.WINDMILL, EggScrambleAssets.FAN_NODE), windmills);
  }

  update(dt: number): void {
    this.fans.update(dt);
  }

  dispose(): void {
    this.instances.dispose();
    this.cliffGeometry.dispose();
    this.cliffMaterial.dispose();
  }

  private grid(): EggScrambleHexGrid {
    return this.match.grid;
  }

  private tilePlacement(tile: EggScrambleTile, y: number): EggScramblePlacement {
    const center = this.grid().centerOf(tile);
    return { x: center.x, y, z: center.z, yaw: 0, scale: EggScrambleLook.TILE_SCALE };
  }

  private isDirt(tile: EggScrambleTile): boolean {
    const ring = EggScrambleHexGrid.ringOf(tile);
    const onLane = [0, 1, 2, 3, 4, 5].some((side) => [1, 2, 3, 4].some((step) => EggScrambleHexGrid.same(tile, EggScrambleHexGrid.ringTile(step, side, 0))));
    return ring <= 1 || onLane;
  }

  private isField(tile: EggScrambleTile): boolean {
    return EggScrambleHexGrid.ringOf(tile) === EggScrambleRules.RINGS - 1 && [0, 1, 2, 3, 4, 5].some((side) => EggScrambleHexGrid.same(tile, EggScrambleHexGrid.ringTile(EggScrambleRules.RINGS - 1, side, 2)));
  }

  private buildGround(): void {
    const grid = this.grid();
    this.instances.add(this.assets.partsOf(EggScrambleAssets.TILE), grid.all().map((tile) => this.tilePlacement(tile, 0)));
    const free = grid.all().filter((tile) => !grid.isBlocked(tile));
    this.instances.add(this.assets.partsOf(EggScrambleAssets.DIRT), free.filter((tile) => this.isDirt(tile)).map((tile) => this.tilePlacement(tile, 0.01)));
    this.instances.add(this.assets.partsOf(EggScrambleAssets.GRAIN), free.filter((tile) => this.isField(tile)).map((tile) => this.tilePlacement(tile, 0)));
  }

  private buildEdges(): void {
    const grid = this.grid();
    const fences: EggScramblePlacement[] = [];
    const cliffs: EggScramblePlacement[] = [];
    grid.all().forEach((tile) => {
      const center = grid.centerOf(tile);
      EggScrambleHexGrid.DIRECTIONS.forEach((direction, index) => {
        if (grid.contains({ q: tile.q + direction.q, r: tile.r + direction.r })) return;
        const normal = grid.directionVector(index);
        const yaw = Math.atan2(normal.z, -normal.x);
        fences.push({ x: center.x, y: 0, z: center.z, yaw, scale: EggScrambleLook.TILE_SCALE });
        const edge = grid.inradius + 0.2;
        cliffs.push({ x: center.x + normal.x * edge, y: -EggScrambleLook.CLIFF_DEPTH / 2 - 0.1, z: center.z + normal.z * edge, yaw, scale: 1 });
      });
    });
    this.instances.add(this.assets.partsOf(EggScrambleAssets.FENCE), fences);
    const identity = new this.libs.THREE.Matrix4();
    this.instances.add([{ geometry: this.cliffGeometry, material: this.cliffMaterial, matrix: identity }], cliffs);
  }

  private obstaclePlacements(kind: EggScrambleObstacleKind, scale: number): EggScramblePlacement[] {
    return this.match.obstacles.ofKind(kind).map((obstacle) => ({ x: obstacle.x, y: 0, z: obstacle.z, yaw: Math.atan2(-obstacle.x, -obstacle.z), scale }));
  }

  private buildObstacles(): void {
    const hay: EggScramblePlacement[] = [];
    this.obstaclePlacements("hay", EggScrambleLook.HAY_SCALE).forEach((base) => {
      const cos = Math.cos(base.yaw), sin = Math.sin(base.yaw);
      EggScrambleMapView.HAY_STACK.forEach((offset) => hay.push({
        x: base.x + offset.x * cos + offset.z * sin, y: offset.y, z: base.z - offset.x * sin + offset.z * cos, yaw: base.yaw, scale: base.scale
      }));
    });
    this.instances.add(this.assets.partsOf(EggScrambleAssets.HAY), hay);
    this.instances.add(this.assets.partsOf(EggScrambleAssets.HOUSE), this.obstaclePlacements("house", EggScrambleLook.HOUSE_SCALE));
    this.instances.add(this.assets.partsOf(EggScrambleAssets.WINDMILL, EggScrambleAssets.FAN_NODE), this.obstaclePlacements("windmill", EggScrambleLook.WINDMILL_SCALE));
  }
}

interface EggScrambleSlot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

class EggScramblePileLayout {
  private readonly slots: EggScrambleSlot[] = [];
  private outerRing = 0;

  constructor(private readonly grid: EggScrambleHexGrid, private readonly nest: EggScrambleSpot) {
    EggScrambleLook.PILE_LAYERS.forEach((reach, layer) => this.addLayer(reach, layer));
  }

  slot(index: number): EggScrambleSlot {
    while (index >= this.slots.length) this.addOuterRing();
    return this.slots[index];
  }

  private addLayer(reach: number, layer: number): void {
    const spacing = EggScrambleLook.PILE_SPACING;
    const shift = layer % 2 === 0 ? 0 : spacing / 2;
    const found: EggScrambleSlot[] = [];
    for (let row = -4; row <= 4; row++) {
      for (let column = -4; column <= 4; column++) {
        const x = (column + row / 2) * spacing + shift, z = row * spacing * 0.866 + shift * 0.58;
        if (Math.hypot(x, z) <= reach) found.push({ x: this.nest.x + x, y: layer * EggScrambleLook.PILE_RISE, z: this.nest.z + z });
      }
    }
    found.sort((a, b) => Math.hypot(a.x - this.nest.x, a.z - this.nest.z) - Math.hypot(b.x - this.nest.x, b.z - this.nest.z));
    found.forEach((slot) => this.slots.push(slot));
  }

  private addOuterRing(): void {
    const radius = EggScrambleLook.PILE_OUTER_START + this.outerRing * EggScrambleLook.PILE_SPACING;
    const count = Math.max(6, Math.floor(Math.PI * 2 * radius / EggScrambleLook.PILE_SPACING));
    const inward = Math.atan2(-this.nest.z, -this.nest.x);
    const order: number[] = [];
    for (let index = 0; index < count; index++) order.push(index);
    order.sort((a, b) => Math.abs(MathUtil.angleDifference(a / count * Math.PI * 2, inward)) - Math.abs(MathUtil.angleDifference(b / count * Math.PI * 2, inward)));
    let added = 0;
    order.forEach((index) => {
      const angle = index / count * Math.PI * 2;
      const x = this.nest.x + Math.cos(angle) * radius, z = this.nest.z + Math.sin(angle) * radius;
      if (!this.grid.isOpen(x, z, EggScrambleRules.EGG_RADIUS)) return;
      this.slots.push({ x, y: -EggScrambleLook.NEST_HEIGHT, z });
      added++;
    });
    this.outerRing++;
    if (added === 0) this.slots.push({ x: this.nest.x, y: this.outerRing * EggScrambleLook.PILE_RISE, z: this.nest.z });
  }
}

class EggScrambleEggViews {
  private readonly geometry: Three<"SphereGeometry">;
  private readonly normalMaterial: Three<"MeshLambertMaterial">;
  private readonly goldMaterial: Three<"MeshPhongMaterial">;
  private readonly normalMesh: Three<"InstancedMesh">;
  private readonly goldMesh: Three<"InstancedMesh">;
  private readonly placer: Three<"Object3D">;
  private readonly white: Three<"Color">;
  private readonly brown: Three<"Color">;
  private readonly piles = new Map<string, EggScramblePileLayout>();
  private normalCount = 0;
  private goldCount = 0;

  constructor(libs: ThreeLibs, private readonly world: Three<"Group">, match: EggScrambleMatch) {
    const THREE = libs.THREE;
    this.geometry = new THREE.SphereGeometry(EggScrambleRules.EGG_RADIUS, 14, 10);
    this.normalMaterial = new THREE.MeshLambertMaterial({ color: 0xFFFFFF });
    this.goldMaterial = new THREE.MeshPhongMaterial({ color: EggScrambleLook.GOLD, specular: 0xFFFFFF, shininess: 120, emissive: EggScrambleLook.GOLD_GLOW });
    this.normalMesh = new THREE.InstancedMesh(this.geometry, this.normalMaterial, EggScrambleLook.EGG_CAPACITY);
    this.goldMesh = new THREE.InstancedMesh(this.geometry, this.goldMaterial, EggScrambleLook.EGG_CAPACITY);
    this.white = new THREE.Color(EggScrambleLook.WHITE_EGG);
    this.brown = new THREE.Color(EggScrambleLook.BROWN_EGG);
    for (let index = 0; index < EggScrambleLook.EGG_CAPACITY; index++) this.normalMesh.setColorAt(index, this.white);
    this.normalMesh.frustumCulled = false;
    this.goldMesh.frustumCulled = false;
    this.placer = new THREE.Object3D();
    world.add(this.normalMesh, this.goldMesh);
    match.arena.all().forEach((contestant) => this.piles.set(contestant.runner.id, new EggScramblePileLayout(match.grid, contestant.nestSpot)));
  }

  update(match: EggScrambleMatch, now: number): void {
    this.normalCount = 0;
    this.goldCount = 0;
    match.board.eggs.forEach((egg) => this.placeEgg(egg, match, now));
    match.arena.all().forEach((contestant) => this.placePile(match.board, contestant.runner.id));
    this.normalMesh.count = this.normalCount;
    this.goldMesh.count = this.goldCount;
    this.normalMesh.instanceMatrix.needsUpdate = true;
    this.goldMesh.instanceMatrix.needsUpdate = true;
    if (this.normalMesh.instanceColor) this.normalMesh.instanceColor.needsUpdate = true;
    this.goldMaterial.emissiveIntensity = 0.7 + Math.sin(now / 180) * 0.3;
  }

  showAllForWarmup(): void {
    this.normalMesh.count = 1;
    this.goldMesh.count = 1;
  }

  dispose(): void {
    this.world.remove(this.normalMesh, this.goldMesh);
    this.geometry.dispose();
    this.normalMaterial.dispose();
    this.goldMaterial.dispose();
    this.normalMesh.dispose();
    this.goldMesh.dispose();
  }

  private placeEgg(egg: EggScrambleEgg, match: EggScrambleMatch, now: number): void {
    if (egg.isCarried()) {
      const holder = match.arena.get(egg.carrier);
      if (holder) this.put(egg, holder.runner.x, EggScrambleLook.CARRY_HEIGHT + Math.sin(now / 200) * 0.06, holder.runner.z, now / 500, 1.2);
      return;
    }
    const flight = egg.dropAt > 0 ? MathUtil.clamp((now - egg.dropAt) / EggScrambleRules.DROP_FLIGHT_MS, 0, 1) : 1;
    const ease = 1 - (1 - flight) * (1 - flight);
    const x = MathUtil.lerp(egg.fromX, egg.x, ease), z = MathUtil.lerp(egg.fromZ, egg.z, ease);
    const arc = Math.sin(flight * Math.PI) * EggScrambleLook.DROP_ARC * (1 - flight * 0.5);
    const bob = flight >= 1 ? Math.abs(Math.sin(now / 350 + egg.id)) * 0.08 : 0;
    this.put(egg, x, EggScrambleLook.EGG_REST_Y + arc + bob, z, flight < 1 ? flight * 12 : egg.id, egg.isGold() ? 1.15 : 1);
  }

  private placePile(board: EggScrambleBoard, id: string): void {
    const nest = board.nest(id);
    const pile = this.piles.get(id);
    if (!nest || !pile) return;
    for (let index = 0; index < nest.total(); index++) {
      const slot = pile.slot(index);
      const gold = index >= nest.normal;
      this.putPlain(gold, index % 3 === 1, slot.x, EggScrambleLook.NEST_HEIGHT + EggScrambleLook.EGG_REST_Y * 0.9 + slot.y, slot.z, index * 1.7, gold ? 1.1 : 1);
    }
  }

  private put(egg: EggScrambleEgg, x: number, y: number, z: number, yaw: number, scale: number): void {
    this.putPlain(egg.isGold(), egg.id % 2 === 0, x, y, z, yaw, scale);
  }

  private putPlain(gold: boolean, brown: boolean, x: number, y: number, z: number, yaw: number, scale: number): void {
    const mesh = gold ? this.goldMesh : this.normalMesh;
    const index = gold ? this.goldCount : this.normalCount;
    if (index >= EggScrambleLook.EGG_CAPACITY) return;
    if (gold) this.goldCount++;
    else this.normalCount++;
    this.placer.position.set(x, y, z);
    this.placer.rotation.set(0, yaw, 0);
    this.placer.scale.set(scale, scale * EggScrambleLook.EGG_STRETCH, scale);
    this.placer.updateMatrix();
    mesh.setMatrixAt(index, this.placer.matrix);
    if (!gold) mesh.setColorAt(index, brown ? this.brown : this.white);
  }
}

class EggScrambleGlyphAtlas {
  private static readonly CHARACTERS = "0123456789+=금보통점 ";
  private static readonly CELL_WIDTH = 30;
  private static readonly CELL_HEIGHT = 44;
  private static readonly NARROW = "0123456789+=";
  private static readonly SPACE_SHARE = 0.36;
  private static readonly NARROW_SHARE = 0.62;

  readonly canvas: HTMLCanvasElement;

  constructor(page: Page) {
    const characters = EggScrambleGlyphAtlas.CHARACTERS;
    this.canvas = page.createCanvas(characters.length * EggScrambleGlyphAtlas.CELL_WIDTH, EggScrambleGlyphAtlas.CELL_HEIGHT);
    const context = this.canvas.getContext("2d") as CanvasRenderingContext2D;
    context.font = '800 30px "Nanum Gothic", "Malgun Gothic", sans-serif';
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#FFFFFF";
    for (let index = 0; index < characters.length; index++) {
      context.fillText(characters[index], (index + 0.5) * EggScrambleGlyphAtlas.CELL_WIDTH, EggScrambleGlyphAtlas.CELL_HEIGHT / 2 + 1, EggScrambleGlyphAtlas.CELL_WIDTH);
    }
  }

  advance(character: string): number {
    if (character === " ") return EggScrambleGlyphAtlas.CELL_WIDTH * EggScrambleGlyphAtlas.SPACE_SHARE;
    return EggScrambleGlyphAtlas.NARROW.indexOf(character) >= 0 ? EggScrambleGlyphAtlas.CELL_WIDTH * EggScrambleGlyphAtlas.NARROW_SHARE : EggScrambleGlyphAtlas.CELL_WIDTH;
  }

  width(text: string): number {
    let total = 0;
    for (const character of text) total += this.advance(character);
    return total;
  }

  draw(context: CanvasRenderingContext2D, text: string, centerX: number, centerY: number): void {
    let x = centerX - this.width(text) / 2;
    for (const character of text) {
      const index = EggScrambleGlyphAtlas.CHARACTERS.indexOf(character);
      const advance = this.advance(character);
      if (index >= 0) {
        const sourceX = index * EggScrambleGlyphAtlas.CELL_WIDTH + (EggScrambleGlyphAtlas.CELL_WIDTH - advance) / 2;
        context.drawImage(this.canvas, sourceX, 0, advance, EggScrambleGlyphAtlas.CELL_HEIGHT, x, centerY - EggScrambleGlyphAtlas.CELL_HEIGHT / 2, advance, EggScrambleGlyphAtlas.CELL_HEIGHT);
      }
      x += advance;
    }
  }
}

class EggScrambleScoreBoard {
  private static readonly WIDTH = 384;
  private static readonly HEIGHT = 56;
  private static readonly WORLD_WIDTH = 6.4;

  readonly sprite: Three<"Sprite">;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly texture: Three<"CanvasTexture">;
  private shown = "";

  constructor(libs: ThreeLibs, page: Page, private readonly atlas: EggScrambleGlyphAtlas, private readonly accent: string) {
    const THREE = libs.THREE;
    this.canvas = page.createCanvas(EggScrambleScoreBoard.WIDTH, EggScrambleScoreBoard.HEIGHT);
    this.context = this.canvas.getContext("2d") as CanvasRenderingContext2D;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, transparent: true, depthWrite: false }));
    const worldWidth = EggScrambleScoreBoard.WORLD_WIDTH;
    this.sprite.scale.set(worldWidth, worldWidth * EggScrambleScoreBoard.HEIGHT / EggScrambleScoreBoard.WIDTH, 1);
  }

  show(nest: EggScrambleNest): void {
    const text = "보통 " + nest.normal + " + 금 " + nest.gold + " = " + nest.score() + "점";
    if (text === this.shown) return;
    this.shown = text;
    const context = this.context;
    context.clearRect(0, 0, EggScrambleScoreBoard.WIDTH, EggScrambleScoreBoard.HEIGHT);
    context.fillStyle = "rgba(12,16,26,.8)";
    context.fillRect(3, 4, EggScrambleScoreBoard.WIDTH - 6, EggScrambleScoreBoard.HEIGHT - 8);
    context.lineWidth = 4;
    context.strokeStyle = this.accent;
    context.strokeRect(3, 4, EggScrambleScoreBoard.WIDTH - 6, EggScrambleScoreBoard.HEIGHT - 8);
    this.atlas.draw(context, text, EggScrambleScoreBoard.WIDTH / 2, EggScrambleScoreBoard.HEIGHT / 2);
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
    this.sprite.material.dispose();
  }
}

class EggScrambleNestParts {
  readonly strawGeometry: Three<"CylinderGeometry">;
  readonly rimGeometry: Three<"TorusGeometry">;
  readonly ringGeometry: Three<"RingGeometry">;
  readonly shieldGeometry: Three<"SphereGeometry">;
  readonly strawMaterial: Three<"MeshLambertMaterial">;
  readonly rimMaterial: Three<"MeshLambertMaterial">;
  readonly shieldMaterial: Three<"MeshBasicMaterial">;

  constructor(libs: ThreeLibs) {
    const THREE = libs.THREE;
    const radius = EggScrambleLook.NEST_RADIUS;
    this.strawGeometry = new THREE.CylinderGeometry(radius, radius + 0.15, EggScrambleLook.NEST_HEIGHT, 20);
    this.rimGeometry = new THREE.TorusGeometry(radius, 0.2, 8, 24);
    this.ringGeometry = new THREE.RingGeometry(radius + 0.3, radius + 0.55, 28);
    this.shieldGeometry = new THREE.SphereGeometry(radius + 0.5, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    this.strawMaterial = new THREE.MeshLambertMaterial({ color: EggScrambleLook.STRAW });
    this.rimMaterial = new THREE.MeshLambertMaterial({ color: EggScrambleLook.STRAW_DARK });
    this.shieldMaterial = new THREE.MeshBasicMaterial({ color: EggScrambleLook.SHIELD, transparent: true, opacity: 0.3, depthWrite: false });
  }

  dispose(): void {
    [this.strawGeometry, this.rimGeometry, this.ringGeometry, this.shieldGeometry, this.strawMaterial, this.rimMaterial, this.shieldMaterial].forEach((entry) => entry.dispose());
  }
}

class EggScrambleNestView {
  private readonly group: Three<"Group">;
  private readonly shield: Three<"Mesh">;
  private readonly ringMaterial: Three<"MeshBasicMaterial">;
  private readonly nameTag: Three<"Sprite">;
  private readonly score: EggScrambleScoreBoard;

  constructor(libs: ThreeLibs, page: Page, private readonly world: Three<"Group">, parts: EggScrambleNestParts, labels: NameTagFactory, atlas: EggScrambleGlyphAtlas, participant: MatchParticipant, spot: EggScrambleSpot, mine: boolean) {
    const THREE = libs.THREE;
    const color = mine ? EggScrambleLook.MINE : Palette.slotColor(participant.slot);
    this.group = new THREE.Group();
    this.group.position.set(spot.x, 0, spot.z);
    const straw = new THREE.Mesh(parts.strawGeometry, parts.strawMaterial);
    straw.position.y = EggScrambleLook.NEST_HEIGHT / 2;
    const rim = new THREE.Mesh(parts.rimGeometry, parts.rimMaterial);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = EggScrambleLook.NEST_HEIGHT;
    this.ringMaterial = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false });
    const ring = new THREE.Mesh(parts.ringGeometry, this.ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    this.shield = new THREE.Mesh(parts.shieldGeometry, parts.shieldMaterial);
    this.shield.visible = false;
    this.nameTag = labels.create(participant.nick + (participant.ai ? " (AI)" : "") + (mine ? " (나)" : ""), color);
    this.nameTag.position.y = EggScrambleLook.LABEL_HEIGHT + 1.05;
    this.score = new EggScrambleScoreBoard(libs, page, atlas, color);
    this.score.sprite.position.y = EggScrambleLook.LABEL_HEIGHT;
    this.group.add(straw, rim, ring, this.shield, this.nameTag, this.score.sprite);
    world.add(this.group);
  }

  update(nest: EggScrambleNest, now: number): void {
    this.score.show(nest);
    const guarded = nest.isProtected(now);
    this.shield.visible = guarded;
    if (guarded) this.shield.scale.setScalar(1 + Math.sin(now / 90) * 0.03);
  }

  revealShield(visible: boolean): void {
    this.shield.visible = visible;
  }

  dispose(): void {
    this.world.remove(this.group);
    this.ringMaterial.dispose();
    const material = this.nameTag.material;
    if (material.map) material.map.dispose();
    material.dispose();
    this.score.dispose();
  }
}

class EggScrambleNestViews {
  private readonly views = new Map<string, EggScrambleNestView>();
  private readonly parts: EggScrambleNestParts;
  private readonly atlas: EggScrambleGlyphAtlas;

  constructor(libs: ThreeLibs, page: Page, world: Three<"Group">, labels: NameTagFactory, match: EggScrambleMatch, localId: string) {
    this.parts = new EggScrambleNestParts(libs);
    this.atlas = new EggScrambleGlyphAtlas(page);
    match.arena.all().forEach((contestant) => {
      const id = contestant.runner.id;
      this.views.set(id, new EggScrambleNestView(libs, page, world, this.parts, labels, this.atlas, contestant.runner.participant, contestant.nestSpot, id === localId));
    });
  }

  update(board: EggScrambleBoard, now: number): void {
    this.views.forEach((view, id) => {
      const nest = board.nest(id);
      if (nest) view.update(nest, now);
    });
  }

  revealShields(visible: boolean): void {
    this.views.forEach((view) => view.revealShield(visible));
  }

  dispose(): void {
    this.views.forEach((view) => view.dispose());
    this.views.clear();
    this.parts.dispose();
  }
}

class EggScrambleRunnerView {
  private readonly group: Three<"Group">;
  private readonly inner: Three<"Group">;
  private readonly blob: Three<"Mesh">;
  private readonly ring: Three<"Mesh">;
  private readonly ringMaterial: Three<"MeshBasicMaterial">;
  private readonly label: Three<"Sprite">;
  private readonly model: Three<"Object3D">;
  private readonly animator: CharacterAnimator;
  private shownYaw: number;

  constructor(
    kit: FighterViewKit,
    private readonly factory: CharacterModelFactory,
    clips: Map<string, Three<"AnimationClip">>,
    private readonly world: Three<"Group">,
    participant: MatchParticipant,
    look: CharacterLook,
    initialYaw: number,
    mine: boolean
  ) {
    const THREE = kit.libs.THREE;
    const color = Palette.slotColor(participant.slot);
    this.shownYaw = initialYaw;
    this.group = new THREE.Group();
    this.inner = new THREE.Group();
    this.model = factory.build(look);
    this.inner.add(this.model);
    this.ringMaterial = new THREE.MeshBasicMaterial({ color: mine ? EggScrambleLook.MINE : color, transparent: true, opacity: 0.95, depthWrite: false });
    this.ring = new THREE.Mesh(kit.ringGeometry, this.ringMaterial);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.06;
    this.ring.scale.setScalar(mine ? 1.25 : 1);
    this.label = kit.labels.create(participant.nick + (participant.ai ? " (AI)" : ""), color);
    this.label.position.y = 3.05;
    this.blob = new THREE.Mesh(kit.blobGeometry, kit.blobMaterial);
    this.blob.rotation.x = -Math.PI / 2;
    this.group.add(this.inner, this.ring, this.label);
    world.add(this.group, this.blob);
    this.animator = new CharacterAnimator(kit.libs, this.model, clips);
    this.animator.play(FighterClips.IDLE);
  }

  update(runner: EggScrambleRunner, t: number, dt: number): void {
    this.group.position.set(runner.x, 0, runner.z);
    this.blob.position.set(runner.x, 0.07, runner.z);
    this.shownYaw += MathUtil.angleDifference(runner.yaw, this.shownYaw) * Math.min(1, dt * 16);
    this.inner.rotation.y = this.shownYaw;
    this.inner.rotation.x = runner.isDashing(t) ? 0.35 : 0;
    if (runner.isDashing(t)) this.animator.play(FighterClips.RUN, { speed: 2.4 });
    else if (runner.speed() > 0.6) this.animator.play(FighterClips.RUN, { speed: MathUtil.clamp(runner.speed() / 5, 0.7, 1.5) });
    else this.animator.play(FighterClips.IDLE, { speed: 1 });
    this.animator.update(dt);
  }

  dispose(): void {
    this.world.remove(this.group);
    this.world.remove(this.blob);
    this.factory.disposeModel(this.model);
    this.ringMaterial.dispose();
    const labelMaterial = this.label.material;
    if (labelMaterial.map) labelMaterial.map.dispose();
    labelMaterial.dispose();
  }
}

class EggScrambleRunnerViews {
  private readonly views = new Map<string, EggScrambleRunnerView>();

  constructor(kit: FighterViewKit, characters: CharacterSet, world: Three<"Group">, match: EggScrambleMatch, looks: ReadonlyMap<string, CharacterLook>, localId: string) {
    match.arena.all().forEach((contestant) => {
      const runner = contestant.runner;
      const look = looks.get(runner.id) || CharacterLooks.createDefault();
      this.views.set(runner.id, new EggScrambleRunnerView(kit, characters.factory, characters.assets.clips, world, runner.participant, look, runner.yaw, runner.id === localId));
    });
  }

  update(match: EggScrambleMatch, t: number, dt: number): void {
    match.arena.all().forEach((contestant) => {
      const view = this.views.get(contestant.runner.id);
      if (view) view.update(contestant.runner, t, dt);
    });
  }

  dispose(): void {
    this.views.forEach((view) => view.dispose());
    this.views.clear();
  }
}

class EggScrambleStage {
  readonly scene: EggScrambleScene;
  readonly cameraRig: EggScrambleCamera;
  private readonly mapView: EggScrambleMapView;
  private readonly eggViews: EggScrambleEggViews;
  private readonly nestViews: EggScrambleNestViews;
  private readonly runnerViews: EggScrambleRunnerViews;
  private readonly labels: NameTagFactory;
  private warmed = false;

  constructor(libs: ThreeLibs, page: Page, env: BrowserEnv, assets: EggScrambleAssets, characters: CharacterSet, private readonly match: EggScrambleMatch, looks: ReadonlyMap<string, CharacterLook>, localId: string) {
    this.scene = new EggScrambleScene(libs);
    this.cameraRig = new EggScrambleCamera(libs, this.scene.camera, env);
    this.labels = new NameTagFactory(libs, page);
    const kit = new FighterViewKit(libs, page, this.labels);
    this.mapView = new EggScrambleMapView(libs, assets, this.scene.world, match);
    this.nestViews = new EggScrambleNestViews(libs, page, this.scene.world, this.labels, match, localId);
    this.runnerViews = new EggScrambleRunnerViews(kit, characters, this.scene.world, match, looks, localId);
    this.eggViews = new EggScrambleEggViews(libs, this.scene.world, match);
  }

  draw(render: RenderHost, now: number, dt: number): void {
    if (!this.warmed) this.warm(render);
    this.mapView.update(dt);
    this.runnerViews.update(this.match, now, dt);
    this.nestViews.update(this.match.board, now);
    this.eggViews.update(this.match, now);
    render.render(this.scene.scene, this.scene.camera);
  }

  dispose(): void {
    this.mapView.dispose();
    this.eggViews.dispose();
    this.nestViews.dispose();
    this.runnerViews.dispose();
  }

  private warm(render: RenderHost): void {
    this.warmed = true;
    this.nestViews.revealShields(true);
    this.eggViews.showAllForWarmup();
    render.render(this.scene.scene, this.scene.camera);
    this.nestViews.revealShields(false);
  }
}
