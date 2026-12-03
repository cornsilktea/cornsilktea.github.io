class EggScrambleAssets {
  static readonly DIRECTORY = "assets/kaykit/farm/";
  static readonly TILE = "hex_grass.gltf";
  static readonly DIRT = "building_dirt.gltf";
  static readonly GRAIN = "building_grain.gltf";
  static readonly FENCE = "fence_wood_straight.gltf";
  static readonly HAY = "haybale.gltf";
  static readonly HOUSE = "building_home_A_red.gltf";
  static readonly WINDMILL = "building_windmill_red.gltf";
  static readonly FILES: readonly string[] = [
    EggScrambleAssets.TILE, EggScrambleAssets.DIRT, EggScrambleAssets.GRAIN, EggScrambleAssets.FENCE,
    EggScrambleAssets.HAY, EggScrambleAssets.HOUSE, EggScrambleAssets.WINDMILL
  ];

  private readonly models = new Map<string, Three<"Object3D">>();
  private loading: Promise<void> | null = null;

  constructor(private readonly libs: ThreeLibs) {}

  load(): Promise<void> {
    if (!this.loading) this.loading = this.loadAll();
    return this.loading;
  }

  model(file: string): Three<"Object3D"> | null {
    return this.models.get(file) || null;
  }

  firstMesh(file: string): Three<"Mesh"> | null {
    const model = this.model(file);
    let found: Three<"Mesh"> | null = null;
    if (model) model.traverse((node) => {
      const mesh = node as Three<"Mesh">;
      if (mesh.isMesh && !found) found = mesh;
    });
    return found;
  }

  private async loadAll(): Promise<void> {
    const loader = new this.libs.GLTFLoader();
    await Promise.all(EggScrambleAssets.FILES.map((file) => loader.loadAsync(EggScrambleAssets.DIRECTORY + file).then((gltf) => { this.models.set(file, gltf.scene); }).catch(() => undefined)));
  }
}

class EggScrambleLook {
  static readonly UNIT = EggScrambleRules.TILE_RADIUS / 1.1547;
  static readonly GRASS = 0x7DB04B;
  static readonly BACKGROUND = 0xCFE6D2;
  static readonly STRAW = 0xC99A4B;
  static readonly STRAW_DARK = 0x8A6A33;
  static readonly EGG = 0xFFF1D6;
  static readonly GOLD = 0xFFC933;
  static readonly GOLD_GLOW = 0x6A4A00;
  static readonly EGG_RADIUS = 0.36;
  static readonly EGG_STRETCH = 1.3;
  static readonly EGG_REST_Y = 0.46;
  static readonly NEST_RADIUS = 1.65;
  static readonly NEST_HEIGHT = 0.2;
  static readonly SLOT_SPACING = 0.68;
  static readonly SLOT_REACH = 1.4;
  static readonly SLOT_LAYERS = 4;
  static readonly LAYER_RISE = 0.4;
  static readonly CARRY_HEIGHT = 2.5;
  static readonly LABEL_HEIGHT = 3.6;
}

class EggScrambleMaterials {
  static lambertOf(libs: ThreeLibs, mesh: Three<"Mesh">): Three<"MeshLambertMaterial"> {
    const original = mesh.material as Three<"MeshStandardMaterial">;
    return new libs.THREE.MeshLambertMaterial(original && original.map ? { map: original.map } : { color: EggScrambleLook.GRASS });
  }
}

class EggScrambleScene {
  readonly scene: Three<"Scene">;
  readonly camera: Three<"PerspectiveCamera">;
  readonly world: Three<"Group">;

  constructor(libs: ThreeLibs) {
    const THREE = libs.THREE;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(EggScrambleLook.BACKGROUND);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 300);
    this.scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xB9C9A0, 1.25));
    const sun = new THREE.DirectionalLight(0xFFF3D6, 1.35);
    sun.position.set(10, 26, 12);
    this.scene.add(sun);
    this.world = new THREE.Group();
    this.scene.add(this.world);
  }

  releaseMaterials(): void {
    this.scene.traverse((object) => {
      const material = (object as { material?: Three<"Material"> | Three<"Material">[] }).material;
      if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
      else if (material) material.dispose();
    });
  }
}

class EggScrambleCamera {
  private static readonly HEIGHT = 36;
  private static readonly DEPTH = 20;
  private static readonly ORBIT_RADIUS = 30;
  private static readonly ORBIT_HEIGHT = 17;
  private static readonly ORBIT_SPEED = 0.12;

  private orbit = 0;

  constructor(private readonly camera: Three<"PerspectiveCamera">, private readonly env: BrowserEnv) {}

  place(): void {
    const size = this.env.viewport();
    const aspect = size.height > 0 ? size.width / size.height : 1.6;
    const zoom = Math.pow(MathUtil.clamp(1.6 / aspect, 1, 2.1), 0.8);
    this.camera.position.set(0, EggScrambleCamera.HEIGHT * zoom, EggScrambleCamera.DEPTH * zoom);
    this.camera.lookAt(0, 0, 0);
  }

  showcase(dt: number): void {
    this.orbit += dt * EggScrambleCamera.ORBIT_SPEED;
    this.camera.position.set(Math.sin(this.orbit) * EggScrambleCamera.ORBIT_RADIUS, EggScrambleCamera.ORBIT_HEIGHT, Math.cos(this.orbit) * EggScrambleCamera.ORBIT_RADIUS);
    this.camera.lookAt(0, 0, 0);
  }
}

class EggScrambleInstances {
  private readonly placer: Three<"Object3D">;
  private readonly meshes: Array<Three<"InstancedMesh">> = [];

  constructor(private readonly libs: ThreeLibs, private readonly world: Three<"Group">) {
    this.placer = new libs.THREE.Object3D();
  }

  fromModel(assets: EggScrambleAssets, file: string, placements: ReadonlyArray<{ x: number; y: number; z: number; yaw: number; scale: number }>): void {
    const source = assets.firstMesh(file);
    if (!source || placements.length === 0) return;
    const mesh = new this.libs.THREE.InstancedMesh(source.geometry, EggScrambleMaterials.lambertOf(this.libs, source), placements.length);
    placements.forEach((placement, index) => {
      this.placer.position.set(placement.x, placement.y, placement.z);
      this.placer.rotation.set(0, placement.yaw, 0);
      this.placer.scale.setScalar(placement.scale);
      this.placer.updateMatrix();
      mesh.setMatrixAt(index, this.placer.matrix);
    });
    mesh.frustumCulled = false;
    this.world.add(mesh);
    this.meshes.push(mesh);
  }

  dispose(): void {
    this.meshes.forEach((mesh) => {
      this.world.remove(mesh);
      (mesh.material as Three<"Material">).dispose();
      mesh.dispose();
    });
    this.meshes.length = 0;
  }
}

class EggScrambleMapView {
  private readonly instances: EggScrambleInstances;
  private readonly windmills: Array<Three<"Object3D">> = [];

  constructor(private readonly libs: ThreeLibs, private readonly assets: EggScrambleAssets, private readonly world: Three<"Group">, private readonly grid: EggScrambleHexGrid, private readonly obstacles: EggScrambleObstacles, nests: ReadonlyArray<EggScrambleSpot>) {
    this.instances = new EggScrambleInstances(libs, world);
    this.buildGround(nests);
    this.buildObstacles();
    this.buildFences();
  }

  dispose(): void {
    this.instances.dispose();
    this.windmills.forEach((windmill) => this.world.remove(windmill));
    this.windmills.length = 0;
  }

  private buildGround(nests: ReadonlyArray<EggScrambleSpot>): void {
    const unit = EggScrambleLook.UNIT;
    const ground = this.grid.all().map((tile) => this.place(this.grid.centerOf(tile), 0, 0, unit));
    this.instances.fromModel(this.assets, EggScrambleAssets.TILE, ground);
    this.instances.fromModel(this.assets, EggScrambleAssets.DIRT, nests.map((spot) => this.place(spot, 0.02, 0, unit)));
    const grain = this.grid.all()
      .filter((tile) => this.isGrainTile(tile, nests))
      .map((tile) => this.place(this.grid.centerOf(tile), 0, 0, unit));
    this.instances.fromModel(this.assets, EggScrambleAssets.GRAIN, grain);
  }

  private isGrainTile(tile: EggScrambleTile, nests: ReadonlyArray<EggScrambleSpot>): boolean {
    if (this.obstacles.isBlocked(tile)) return false;
    const ring = EggScrambleHexGrid.hexDistance(tile.q, tile.r);
    if (ring < EggScrambleRules.RINGS - 1 || (tile.q + 2 * tile.r + 300) % 3 !== 0) return false;
    const center = this.grid.centerOf(tile);
    return nests.every((spot) => MathUtil.distance(spot.x, spot.z, center.x, center.z) > this.grid.radius * 3.2);
  }

  private buildObstacles(): void {
    const unit = EggScrambleLook.UNIT;
    const hay = this.obstacles.all().filter((obstacle) => obstacle.kind === "hay").map((obstacle) => this.place(obstacle, 0, obstacle.side * 0.9, unit * 2.4));
    const houses = this.obstacles.all().filter((obstacle) => obstacle.kind === "barn").map((obstacle) => this.place(obstacle, 0, -obstacle.side * Math.PI / 3, unit * 1.7));
    this.instances.fromModel(this.assets, EggScrambleAssets.HAY, hay);
    this.instances.fromModel(this.assets, EggScrambleAssets.HOUSE, houses);
    const windmill = this.assets.model(EggScrambleAssets.WINDMILL);
    if (!windmill) return;
    this.obstacles.all().filter((obstacle) => obstacle.kind === "windmill").forEach((obstacle) => {
      const copy = this.libs.SkeletonUtils.clone(windmill) as Three<"Object3D">;
      copy.position.set(obstacle.x, 0, obstacle.z);
      copy.rotation.y = Math.atan2(-obstacle.x, -obstacle.z);
      copy.scale.setScalar(unit * 1.5);
      this.world.add(copy);
      this.windmills.push(copy);
    });
  }

  private buildFences(): void {
    const unit = EggScrambleLook.UNIT;
    const fences: Array<{ x: number; y: number; z: number; yaw: number; scale: number }> = [];
    this.grid.all().forEach((tile) => {
      const center = this.grid.centerOf(tile);
      EggScrambleHexGrid.DIRECTIONS.forEach((direction, index) => {
        if (this.grid.contains(tile.q + direction.q, tile.r + direction.r)) return;
        const normal = this.grid.directionVector(index);
        fences.push({ x: center.x, y: 0, z: center.z, yaw: Math.atan2(normal.z, -normal.x), scale: unit });
      });
    });
    this.instances.fromModel(this.assets, EggScrambleAssets.FENCE, fences);
  }

  private place(spot: EggScrambleSpot, y: number, yaw: number, scale: number): { x: number; y: number; z: number; yaw: number; scale: number } {
    return { x: spot.x, y, z: spot.z, yaw, scale };
  }
}

class EggScrambleNestSlots {
  private static cached: EggScrambleSpot3[] | null = null;

  static all(): readonly EggScrambleSpot3[] {
    if (!EggScrambleNestSlots.cached) EggScrambleNestSlots.cached = EggScrambleNestSlots.build();
    return EggScrambleNestSlots.cached;
  }

  private static build(): EggScrambleSpot3[] {
    const spacing = EggScrambleLook.SLOT_SPACING;
    const slots: EggScrambleSpot3[] = [];
    for (let layer = 0; layer < EggScrambleLook.SLOT_LAYERS; layer++) {
      const shift = layer % 2 === 0 ? 0 : spacing / 2;
      const layerSlots: EggScrambleSpot3[] = [];
      for (let row = -4; row <= 4; row++) {
        for (let column = -4; column <= 4; column++) {
          const x = column * spacing + row * spacing / 2 + shift;
          const z = row * spacing * 0.866 + shift * 0.5;
          const reach = EggScrambleLook.SLOT_REACH - layer * 0.2;
          if (Math.hypot(x, z) <= reach) layerSlots.push({ x, y: layer * EggScrambleLook.LAYER_RISE, z });
        }
      }
      layerSlots.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
      layerSlots.forEach((slot) => slots.push(slot));
    }
    return slots;
  }
}

interface EggScrambleSpot3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

class EggScrambleEggViews {
  private static readonly CAPACITY = 600;

  private readonly normalMesh: Three<"InstancedMesh">;
  private readonly goldMesh: Three<"InstancedMesh">;
  private readonly geometry: Three<"SphereGeometry">;
  private readonly normalMaterial: Three<"MeshLambertMaterial">;
  private readonly goldMaterial: Three<"MeshPhongMaterial">;
  private readonly placer: Three<"Object3D">;
  private normalCount = 0;
  private goldCount = 0;

  constructor(libs: ThreeLibs, private readonly world: Three<"Group">) {
    const THREE = libs.THREE;
    this.geometry = new THREE.SphereGeometry(EggScrambleLook.EGG_RADIUS, 12, 10);
    this.normalMaterial = new THREE.MeshLambertMaterial({ color: EggScrambleLook.EGG });
    this.goldMaterial = new THREE.MeshPhongMaterial({ color: EggScrambleLook.GOLD, specular: 0xFFFFFF, shininess: 90, emissive: EggScrambleLook.GOLD_GLOW });
    this.normalMesh = new THREE.InstancedMesh(this.geometry, this.normalMaterial, EggScrambleEggViews.CAPACITY);
    this.goldMesh = new THREE.InstancedMesh(this.geometry, this.goldMaterial, EggScrambleEggViews.CAPACITY);
    this.normalMesh.frustumCulled = false;
    this.goldMesh.frustumCulled = false;
    this.placer = new THREE.Object3D();
    world.add(this.normalMesh, this.goldMesh);
  }

  update(board: EggScrambleBoard, arena: EggScrambleArena, now: number): void {
    this.normalCount = 0;
    this.goldCount = 0;
    board.eggs.forEach((egg) => this.placeEgg(egg, arena, now));
    arena.all().forEach((contestant) => this.placePile(board, contestant.runner.id, arena));
    this.normalMesh.count = this.normalCount;
    this.goldMesh.count = this.goldCount;
    this.normalMesh.instanceMatrix.needsUpdate = true;
    this.goldMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.world.remove(this.normalMesh, this.goldMesh);
    this.geometry.dispose();
    this.normalMaterial.dispose();
    this.goldMaterial.dispose();
    this.normalMesh.dispose();
    this.goldMesh.dispose();
  }

  private placeEgg(egg: EggScrambleEgg, arena: EggScrambleArena, now: number): void {
    if (egg.isCarried()) {
      const holder = arena.get(egg.carrier);
      if (!holder) return;
      this.put(egg.isGold(), holder.runner.x, EggScrambleLook.CARRY_HEIGHT + Math.sin(now / 220) * 0.08, holder.runner.z, now / 600, 1.15);
      return;
    }
    const flight = egg.dropAt > 0 ? MathUtil.clamp((now - egg.dropAt) / EggScrambleRules.DROP_FLIGHT_MS, 0, 1) : 1;
    const x = MathUtil.lerp(egg.fromX, egg.x, flight);
    const z = MathUtil.lerp(egg.fromZ, egg.z, flight);
    const arc = Math.sin(flight * Math.PI) * 1.3;
    const bob = flight >= 1 ? Math.sin(now / 400 + egg.id) * 0.05 : 0;
    this.put(egg.isGold(), x, EggScrambleLook.EGG_REST_Y + arc + bob, z, flight < 1 ? flight * 9 : egg.id, egg.isGold() ? 1.15 : 1);
  }

  private placePile(board: EggScrambleBoard, id: string, arena: EggScrambleArena): void {
    const nest = board.nest(id);
    const spot = arena.nestSpot(id);
    if (!nest || !spot) return;
    const slots = EggScrambleNestSlots.all();
    for (let index = 0; index < nest.total() && index < slots.length; index++) {
      const slot = slots[index];
      const gold = index >= nest.normal;
      this.put(gold, spot.x + slot.x, EggScrambleLook.NEST_HEIGHT + EggScrambleLook.EGG_REST_Y * 0.85 + slot.y, spot.z + slot.z, index * 1.7, gold ? 1.1 : 1);
    }
  }

  private put(gold: boolean, x: number, y: number, z: number, yaw: number, scale: number): void {
    const mesh = gold ? this.goldMesh : this.normalMesh;
    const index = gold ? this.goldCount++ : this.normalCount++;
    if (index >= EggScrambleEggViews.CAPACITY) return;
    this.placer.position.set(x, y, z);
    this.placer.rotation.set(0, yaw, 0);
    this.placer.scale.set(scale, scale * EggScrambleLook.EGG_STRETCH, scale);
    this.placer.updateMatrix();
    mesh.setMatrixAt(index, this.placer.matrix);
  }
}

class EggScrambleTextTags {
  private static readonly WIDTH = 256;
  private static readonly HEIGHT = 64;

  private readonly textures = new Map<string, Three<"CanvasTexture">>();

  constructor(private readonly libs: ThreeLibs, private readonly page: Page) {}

  sprite(text: string, color: string, width: number): Three<"Sprite"> {
    const THREE = this.libs.THREE;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture(text, color), transparent: true, depthWrite: false }));
    sprite.scale.set(width, width / 4, 1);
    return sprite;
  }

  retext(sprite: Three<"Sprite">, text: string, color: string): void {
    sprite.material.map = this.texture(text, color);
    sprite.material.needsUpdate = true;
  }

  dispose(): void {
    this.textures.forEach((texture) => texture.dispose());
    this.textures.clear();
  }

  private texture(text: string, color: string): Three<"CanvasTexture"> {
    const key = color + "|" + text;
    const cached = this.textures.get(key);
    if (cached) return cached;
    const canvas = this.page.createCanvas(EggScrambleTextTags.WIDTH, EggScrambleTextTags.HEIGHT);
    const context = canvas.getContext("2d") as CanvasRenderingContext2D;
    context.fillStyle = "rgba(20, 28, 40, 0.78)";
    context.fillRect(4, 6, 248, 52);
    context.lineWidth = 5;
    context.strokeStyle = color;
    context.strokeRect(4, 6, 248, 52);
    context.font = '800 30px "Nanum Gothic", "Malgun Gothic", sans-serif';
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#FFFFFF";
    context.fillText(text, 128, 34, 232);
    const texture = new this.libs.THREE.CanvasTexture(canvas);
    texture.colorSpace = this.libs.THREE.SRGBColorSpace;
    this.textures.set(key, texture);
    return texture;
  }
}

class EggScrambleNestView {
  private readonly group: Three<"Group">;
  private readonly shield: Three<"Mesh">;
  private readonly scoreSprite: Three<"Sprite">;
  private readonly nameSprite: Three<"Sprite">;
  private readonly disposables: Array<{ dispose(): void }> = [];
  private shownScore = "";

  constructor(private readonly libs: ThreeLibs, private readonly world: Three<"Group">, private readonly tags: EggScrambleTextTags, participant: MatchParticipant, spot: EggScrambleSpot, private readonly mine: boolean) {
    const THREE = libs.THREE;
    const color = Palette.slotColor(participant.slot);
    this.group = new THREE.Group();
    this.group.position.set(spot.x, 0, spot.z);
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(EggScrambleLook.NEST_RADIUS, EggScrambleLook.NEST_RADIUS + 0.12, EggScrambleLook.NEST_HEIGHT, 22), new THREE.MeshLambertMaterial({ color: EggScrambleLook.STRAW }));
    straw.position.y = EggScrambleLook.NEST_HEIGHT / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(EggScrambleLook.NEST_RADIUS, 0.16, 8, 26), new THREE.MeshLambertMaterial({ color: EggScrambleLook.STRAW_DARK }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = EggScrambleLook.NEST_HEIGHT;
    const ring = new THREE.Mesh(new THREE.RingGeometry(EggScrambleLook.NEST_RADIUS + 0.25, EggScrambleLook.NEST_RADIUS + 0.55, 30), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(EggScrambleLook.NEST_RADIUS + 0.4, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x66E0FF, transparent: true, opacity: 0.32, depthWrite: false }));
    this.shield.visible = false;
    this.nameSprite = tags.sprite(participant.nick + (participant.ai ? " (AI)" : ""), mine ? "#FFD54A" : color, 4.6);
    this.nameSprite.position.y = EggScrambleLook.LABEL_HEIGHT + 1.2;
    this.scoreSprite = tags.sprite("0점", mine ? "#FFD54A" : color, 4.6);
    this.scoreSprite.position.y = EggScrambleLook.LABEL_HEIGHT;
    this.group.add(straw, rim, ring, this.shield, this.nameSprite, this.scoreSprite);
    world.add(this.group);
    this.disposables.push(straw.geometry, rim.geometry, ring.geometry, this.shield.geometry);
    [straw, rim, ring, this.shield].forEach((mesh) => this.disposables.push(mesh.material as Three<"Material">));
    this.disposables.push(this.nameSprite.material, this.scoreSprite.material);
  }

  update(nest: EggScrambleNest, now: number): void {
    const text = nest.score() + "점" + (nest.gold > 0 ? " (금 " + nest.gold + ")" : "");
    if (text !== this.shownScore) {
      this.shownScore = text;
      this.tags.retext(this.scoreSprite, text, this.mine ? "#FFD54A" : "#FFFFFF");
    }
    const guarded = nest.isProtected(now);
    this.shield.visible = guarded;
    if (guarded) this.shield.scale.setScalar(1 + Math.sin(now / 90) * 0.03);
  }

  dispose(): void {
    this.world.remove(this.group);
    this.disposables.forEach((entry) => entry.dispose());
  }
}

class EggScrambleNestViews {
  private readonly views = new Map<string, EggScrambleNestView>();
  private readonly tags: EggScrambleTextTags;

  constructor(private readonly libs: ThreeLibs, private readonly world: Three<"Group">, page: Page) {
    this.tags = new EggScrambleTextTags(libs, page);
  }

  build(arena: EggScrambleArena, localId: string): void {
    this.clear();
    arena.all().forEach((contestant) => {
      const spot = arena.nestSpot(contestant.runner.id);
      if (spot) this.views.set(contestant.runner.id, new EggScrambleNestView(this.libs, this.world, this.tags, contestant.runner.participant, spot, contestant.runner.id === localId));
    });
  }

  update(board: EggScrambleBoard, now: number): void {
    this.views.forEach((view, id) => {
      const nest = board.nest(id);
      if (nest) view.update(nest, now);
    });
  }

  clear(): void {
    this.views.forEach((view) => view.dispose());
    this.views.clear();
  }

  dispose(): void {
    this.clear();
    this.tags.dispose();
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
    private readonly kit: FighterViewKit,
    private readonly factory: CharacterModelFactory,
    clips: Map<string, Three<"AnimationClip">>,
    private readonly world: Three<"Group">,
    participant: MatchParticipant,
    look: CharacterLook,
    initialYaw: number
  ) {
    const THREE = kit.libs.THREE;
    const color = Palette.slotColor(participant.slot);
    this.shownYaw = initialYaw;
    this.group = new THREE.Group();
    this.inner = new THREE.Group();
    this.model = factory.build(look);
    this.inner.add(this.model);
    this.ringMaterial = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false });
    this.ring = new THREE.Mesh(kit.ringGeometry, this.ringMaterial);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.06;
    this.label = kit.labels.create(participant.nick + (participant.ai ? " (AI)" : ""), color);
    this.label.position.y = 2.75;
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

  constructor(
    private readonly kit: FighterViewKit,
    private readonly factory: CharacterModelFactory,
    private readonly assets: CharacterAssets,
    private readonly world: Three<"Group">
  ) {}

  build(arena: EggScrambleArena, looks: ReadonlyMap<string, CharacterLook>): void {
    this.clear();
    arena.all().forEach((contestant) => {
      const runner = contestant.runner;
      const look = looks.get(runner.id) || CharacterLooks.createDefault();
      this.views.set(runner.id, new EggScrambleRunnerView(this.kit, this.factory, this.assets.clips, this.world, runner.participant, look, runner.yaw));
    });
  }

  update(arena: EggScrambleArena, t: number, dt: number): void {
    arena.all().forEach((contestant) => {
      const view = this.views.get(contestant.runner.id);
      if (view) view.update(contestant.runner, t, dt);
    });
  }

  clear(): void {
    this.views.forEach((view) => view.dispose());
    this.views.clear();
  }
}
