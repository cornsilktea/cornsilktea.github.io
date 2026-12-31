class FaGltf {
  static readonly ROOT = "assets/kaykit/";
  static readonly FILES = {
    robot: "characters/Robot_One.glb",
    clips: "animations/fakeai_anims.glb",
    dock: "fakeai/robot/Robot_ChargingStation.gltf",
    hammer: "fakeai/clown/clown_hammer.gltf",
    bench: "fakeai/helpers/Toy_Workbench.gltf",
    belt: "fakeai/platformer/conveyor_2x8x1_yellow.gltf",
    barrelRed: "fakeai/prototype/Barrel_A.gltf",
    barrelYellow: "fakeai/prototype/Barrel_B.gltf",
    boxWhite: "fakeai/prototype/Box_A.gltf",
    boxBrown: "fakeai/prototype/Box_B.gltf",
    boxTaped: "fakeai/prototype/Box_C.gltf",
    pallet: "fakeai/prototype/Pallet_Small.gltf",
    drums: "fakeai/prototype/Pallet_Small_Decorated_A.gltf",
  } as const;
}

type FaModelName = keyof typeof FaGltf.FILES;

class FaModelLibrary {
  readonly clips = new Map<string, Three<"AnimationClip">>();
  private readonly scenes = new Map<FaModelName, Three<"Object3D">>();

  constructor(private readonly libs: ThreeLibs) {}

  async load(counter: LoadCounter): Promise<void> {
    const loader = new this.libs.GLTFLoader(), names = Object.keys(FaGltf.FILES) as FaModelName[];
    await Promise.all(names.map(async (name) => {
      const gltf = await counter.track(loader.loadAsync(FaGltf.ROOT + FaGltf.FILES[name]), name);
      this.scenes.set(name, gltf.scene);
      gltf.animations.forEach((clip) => this.clips.set(clip.name, clip));
    }));
  }

  scene(name: FaModelName): Three<"Object3D"> { return this.scenes.get(name) as Three<"Object3D">; }
}

class FaMeshJoiner {
  private readonly groups = new Map<string, { material: Three<"Material">; parts: Array<{ geometry: TileGeometry; matrix: Three<"Matrix4"> }> }>();

  constructor(private readonly libs: ThreeLibs) {}

  add(geometry: TileGeometry, material: Three<"Material">, matrix: Three<"Matrix4">): void {
    const key = material.name || material.uuid;
    let group = this.groups.get(key);
    if (!group) { group = { material, parts: [] }; this.groups.set(key, group); }
    group.parts.push({ geometry, matrix: matrix.clone() });
  }

  place(root: Three<"Object3D">, x: number, y: number, z: number, yaw: number, sx: number, sy: number = sx, sz: number = sx): void {
    const THREE = this.libs.THREE;
    const outer = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(sx, sy, sz));
    root.updateMatrixWorld(true);
    root.traverse((node) => {
      const mesh = node as Three<"Mesh">;
      if (mesh.isMesh) this.add(mesh.geometry as TileGeometry, mesh.material as Three<"Material">, outer.clone().multiply(mesh.matrixWorld));
    });
  }

  box(material: Three<"Material">, x: number, y: number, z: number, w: number, h: number, d: number): void {
    this.add(new this.libs.THREE.BoxGeometry(w, h, d) as TileGeometry, material, new this.libs.THREE.Matrix4().makeTranslation(x, y, z));
  }

  build(parent: Three<"Object3D">, castShadow: boolean): Array<Three<"Mesh">> {
    const THREE = this.libs.THREE, made: Array<Three<"Mesh">> = [];
    this.groups.forEach(({ material, parts }) => {
      const mesh = new THREE.Mesh(FaMeshJoiner.join(this.libs, parts), material);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      made.push(mesh);
    });
    return made;
  }

  static join(libs: ThreeLibs, parts: ReadonlyArray<{ geometry: TileGeometry; matrix: Three<"Matrix4"> | null }>, skinned: boolean = false): TileGeometry {
    const THREE = libs.THREE, total = parts.reduce((sum, p) => sum + p.geometry.attributes.position.count, 0);
    const position = new Float32Array(total * 3), normal = new Float32Array(total * 3), uv = new Float32Array(total * 2);
    const skinIndex = new Uint16Array(skinned ? total * 4 : 0), skinWeight = new Float32Array(skinned ? total * 4 : 0), index: number[] = [];
    const v = new THREE.Vector3(), turn = new THREE.Matrix3();
    let base = 0;
    parts.forEach(({ geometry, matrix }) => {
      const a = geometry.attributes, count = a.position.count;
      if (matrix) turn.getNormalMatrix(matrix);
      for (let k = 0; k < count; k++) {
        v.set(a.position.getX(k), a.position.getY(k), a.position.getZ(k));
        if (matrix) v.applyMatrix4(matrix);
        v.toArray(position, (base + k) * 3);
        v.set(a.normal.getX(k), a.normal.getY(k), a.normal.getZ(k));
        if (matrix) v.applyMatrix3(turn).normalize();
        v.toArray(normal, (base + k) * 3);
        if (a.uv) { uv[(base + k) * 2] = a.uv.getX(k); uv[(base + k) * 2 + 1] = a.uv.getY(k); }
        if (skinned) for (let j = 0; j < 4; j++) { skinIndex[(base + k) * 4 + j] = a.skinIndex.getComponent(k, j); skinWeight[(base + k) * 4 + j] = a.skinWeight.getComponent(k, j); }
      }
      if (geometry.index) for (let k = 0; k < geometry.index.count; k++) index.push(base + geometry.index.getX(k));
      else for (let k = 0; k < count; k++) index.push(base + k);
      base += count;
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.BufferAttribute(position, 3));
    out.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    if (skinned) {
      out.setAttribute("skinIndex", new THREE.BufferAttribute(skinIndex, 4));
      out.setAttribute("skinWeight", new THREE.BufferAttribute(skinWeight, 4));
    }
    out.setIndex(index);
    return out as TileGeometry;
  }
}

interface FaBakedClip { row: number; rows: number; seconds: number; loop: boolean }

class FaRobotBake {
  static readonly RATE = 30;
  static readonly CLIPS: ReadonlyArray<[string, boolean]> = [
    ["Idle_A", true], ["Running_A", true], ["Working_A", true], ["Hit_B", false],
  ];
  readonly texture: Three<"DataTexture">;
  readonly bodies: Array<{ geometry: TileGeometry; material: Three<"MeshLambertMaterial">; bind: Three<"Matrix4"> }> = [];
  private readonly clips = new Map<string, FaBakedClip>();

  constructor(libs: ThreeLibs, library: FaModelLibrary) {
    const THREE = libs.THREE, root = libs.SkeletonUtils.clone(library.scene("robot")), stage = new THREE.Scene();
    stage.add(root);
    const parts = new Map<string, Array<Three<"SkinnedMesh">>>();
    let first: Three<"SkinnedMesh"> | null = null;
    root.traverse((node) => {
      const mesh = node as Three<"SkinnedMesh">;
      if (!mesh.isSkinnedMesh) return;
      if (!first) first = mesh;
      const key = (mesh.material as Three<"Material">).uuid, list = parts.get(key) || [];
      list.push(mesh);
      parts.set(key, list);
    });
    const lead = first as unknown as Three<"SkinnedMesh">, bones = lead.skeleton.bones.length, mixer = new THREE.AnimationMixer(root), rows: Float32Array[] = [];
    FaRobotBake.CLIPS.forEach(([name, loop]) => {
      const clip = library.clips.get(name) as Three<"AnimationClip">, count = Math.max(2, Math.round(clip.duration * FaRobotBake.RATE));
      mixer.stopAllAction();
      const action = mixer.clipAction(clip);
      if (!loop) { action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; }
      action.reset().play();
      this.clips.set(name, { row: rows.length, rows: count, seconds: clip.duration, loop });
      for (let k = 0; k < count; k++) {
        mixer.setTime(loop ? k / count * clip.duration : Math.min(clip.duration - 0.001, k / (count - 1) * clip.duration));
        stage.updateMatrixWorld(true);
        lead.skeleton.update();
        rows.push(Float32Array.from(lead.skeleton.boneMatrices.slice(0, bones * 16)));
      }
    });
    const data = new Float32Array(bones * 16 * rows.length);
    rows.forEach((row, k) => data.set(row, k * bones * 16));
    this.texture = new THREE.DataTexture(data, bones * 4, rows.length, THREE.RGBAFormat, THREE.FloatType);
    this.texture.needsUpdate = true;
    parts.forEach((list) => {
      const source = list[0].material as Three<"MeshStandardMaterial">;
      this.bodies.push({
        geometry: FaMeshJoiner.join(libs, list.map((m) => ({ geometry: m.geometry as TileGeometry, matrix: null })), true),
        material: new THREE.MeshLambertMaterial({ map: source.map, color: source.color, emissive: source.emissive, emissiveMap: source.emissiveMap }),
        bind: list[0].bindMatrix.clone(),
      });
    });
  }

  row(name: string, seconds: number): number {
    const clip = this.clips.get(name) as FaBakedClip, frame = Math.floor(seconds * FaRobotBake.RATE);
    return clip.row + (clip.loop ? ((frame % clip.rows) + clip.rows) % clip.rows : Math.max(0, Math.min(clip.rows - 1, frame)));
  }

  seconds(name: string): number { return (this.clips.get(name) as FaBakedClip).seconds; }
}

class FaRobotActor {
  static readonly BLEND = 0.14;
  static readonly TURN = 12;
  private motion = -1;
  private since = 0;
  private yaw = 0;
  row = 0;
  from = 0;
  mix = 0;
  private changedAt = -10;
  private squashedAt = -10;
  private bornAt = -10;
  private readonly offset: number;

  constructor(private readonly bake: FaRobotBake, slot: number) { this.offset = slot * 0.37; }

  squash(now: number): void { this.squashedAt = now; }
  born(now: number): void { this.bornAt = now; }
  squashing(now: number): boolean { return now - this.squashedAt < 0.32; }
  heading(): number { return this.yaw; }

  update(pose: FaPose, now: number, dt: number): void {
    if (pose.motion !== this.motion) {
      this.from = this.row;
      this.changedAt = now;
      this.motion = pose.motion;
      this.since = now;
    }
    const target = FaDir.yaw(pose.dir);
    let turn = (target - this.yaw) % (Math.PI * 2);
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    const limit = FaRobotActor.TURN * dt;
    this.yaw += Math.max(-limit, Math.min(limit, turn));
    this.row = this.rowFor(now - this.since, now);
    this.mix = Math.max(0, 1 - (now - this.changedAt) / FaRobotActor.BLEND);
  }

  private rowFor(age: number, now: number): number {
    const bake = this.bake;
    switch (this.motion) {
      case FaMotion.WALK: return bake.row("Running_A", now * 1.05 + this.offset);
      case FaMotion.WORK: return bake.row("Working_A", age * 1.15);
      case FaMotion.BROKEN: return age < bake.seconds("Hit_B") ? bake.row("Hit_B", age) : bake.row("Idle_A", now + this.offset);
      default: return bake.row("Idle_A", now + this.offset);
    }
  }

  spin(now: number): number {
    if (this.motion !== FaMotion.BROKEN) return 0;
    const k = Math.min(1, (now - this.since) / 0.7);
    return (1 - (1 - k) * (1 - k)) * Math.PI * 2;
  }

  stretch(now: number): number {
    const squash = now - this.squashedAt, birth = now - this.bornAt;
    if (squash < 0.32) return Math.max(0.12, 1 - squash / 0.09);
    if (birth < 0.45) { const k = Math.max(0, birth / 0.45); return k * (1 + 0.35 * Math.sin(k * Math.PI)); }
    return 1;
  }
}

class FaRobotCrowd {
  static readonly SCALE = 0.8;
  readonly group: Three<"Group">;
  readonly actors: readonly FaRobotActor[];
  private readonly meshes: Array<Three<"InstancedMesh">> = [];
  private readonly shadows: Three<"InstancedMesh">;
  private readonly rows: Three<"InstancedBufferAttribute">;
  private readonly matrix: Three<"Matrix4">;
  private readonly flat: Three<"Matrix4">;

  constructor(libs: ThreeLibs, bake: FaRobotBake) {
    const THREE = libs.THREE, count = FaBalance.BODIES;
    this.group = new THREE.Group();
    this.matrix = new THREE.Matrix4();
    this.flat = new THREE.Matrix4();
    this.actors = Array.from({ length: count }, (_, k) => new FaRobotActor(bake, k));
    this.rows = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.rows.setUsage(THREE.DynamicDrawUsage);
    bake.bodies.forEach((body) => {
      const geometry = body.geometry.clone();
      geometry.setAttribute("aRow", this.rows);
      const mesh = new THREE.InstancedMesh(geometry, FaRobotCrowd.patch(body.material, bake.texture, body.bind), count);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.meshes.push(mesh);
      this.group.add(mesh);
    });
    const disc = new THREE.CircleGeometry(0.62, 18);
    disc.rotateX(-Math.PI / 2);
    this.shadows = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: "#101820", transparent: true, opacity: 0.32, depthWrite: false }), count);
    this.shadows.frustumCulled = false;
    this.shadows.renderOrder = 1;
    this.group.add(this.shadows);
  }

  private static patch(material: Three<"MeshLambertMaterial">, texture: Three<"DataTexture">, bind: Three<"Matrix4">): Three<"MeshLambertMaterial"> {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uBones = { value: texture };
      shader.uniforms.uBind = { value: bind };
      const head = [
        "uniform highp sampler2D uBones;", "uniform mat4 uBind;", "attribute vec3 aRow;", "attribute vec4 skinIndex;", "attribute vec4 skinWeight;",
        "mat4 faBone(float bone, float row) { int x = int(bone) * 4, y = int(row + 0.5); return mat4(texelFetch(uBones, ivec2(x, y), 0), texelFetch(uBones, ivec2(x + 1, y), 0), texelFetch(uBones, ivec2(x + 2, y), 0), texelFetch(uBones, ivec2(x + 3, y), 0)); }",
        "mat4 faSkin(float row) { return faBone(skinIndex.x, row) * skinWeight.x + faBone(skinIndex.y, row) * skinWeight.y + faBone(skinIndex.z, row) * skinWeight.z + faBone(skinIndex.w, row) * skinWeight.w; }",
      ].join("\n");
      shader.vertexShader = head + "\n" + shader.vertexShader
        .replace("#include <beginnormal_vertex>", "mat4 faPose = faSkin(aRow.x);\nif (aRow.z > 0.0) faPose = faPose * (1.0 - aRow.z) + faSkin(aRow.y) * aRow.z;\nfaPose = faPose * uBind;\nvec3 objectNormal = mat3(faPose) * normal;")
        .replace("#include <begin_vertex>", "vec3 transformed = (faPose * vec4(position, 1.0)).xyz;");
    };
    material.customProgramCacheKey = () => "fakeai-robot";
    return material;
  }

  place(slot: number, pose: FaPose, visible: boolean, now: number, dt: number): void {
    const actor = this.actors[slot];
    actor.update(pose, now, dt);
    const shown = visible || actor.squashing(now), tall = shown ? FaRobotCrowd.SCALE * actor.stretch(now) : 0;
    const wide = shown ? FaRobotCrowd.SCALE * (tall < FaRobotCrowd.SCALE * 0.9 ? 1.25 : 1) : 0, yaw = actor.heading() + actor.spin(now), c = Math.cos(yaw), s = Math.sin(yaw);
    this.matrix.set(c * wide, 0, s * wide, pose.x, 0, tall, 0, 0, -s * wide, 0, c * wide, pose.z, 0, 0, 0, 1);
    this.meshes.forEach((mesh) => mesh.setMatrixAt(slot, this.matrix));
    const size = shown ? 1 : 0;
    this.flat.set(size, 0, 0, pose.x, 0, size, 0, 0.03, 0, 0, size, pose.z, 0, 0, 0, 1);
    this.shadows.setMatrixAt(slot, this.flat);
    this.rows.setXYZ(slot, actor.row, actor.from, actor.mix);
  }

  flush(): void {
    this.rows.needsUpdate = true;
    this.shadows.instanceMatrix.needsUpdate = true;
    this.meshes.forEach((mesh) => { mesh.instanceMatrix.needsUpdate = true; });
  }
}

class FaFloorPainter {
  static readonly PIXELS = 34;
  static readonly COLORS: Readonly<Record<FaZoneName, string>> = { red: "#B9574F", blue: "#4C7FB8", green: "#5B9A6B", yellow: "#E0B23F", gray: "#7C8794" };

  static paint(): HTMLCanvasElement {
    const canvas = document.createElement("canvas"), k = FaFloorPainter.PIXELS;
    canvas.width = FaMap.HALF_X * 2 * k;
    canvas.height = FaMap.HALF_Z * 2 * k;
    const c = canvas.getContext("2d") as CanvasRenderingContext2D;
    for (let z = -FaMap.HALF_Z; z < FaMap.HALF_Z; z += 1) {
      for (let x = -FaMap.HALF_X; x < FaMap.HALF_X; x += 1) {
        c.fillStyle = FaFloorPainter.COLORS[FaMap.zoneAt(x + 0.5, z + 0.5)];
        c.fillRect((x + FaMap.HALF_X) * k, (z + FaMap.HALF_Z) * k, k, k);
      }
    }
    FaFloorPainter.tiles(c, canvas, k);
    const px = (x: number): number => (x + FaMap.HALF_X) * k, pz = (z: number): number => (z + FaMap.HALF_Z) * k;
    c.lineWidth = k * 0.16;
    c.strokeStyle = "rgba(255,255,255,.75)";
    c.strokeRect(px(-FaMap.PLAZA.x), pz(-FaMap.PLAZA.z), FaMap.PLAZA.x * 2 * k, FaMap.PLAZA.z * 2 * k);
    c.beginPath();
    c.arc(px(0), pz(0), k * 2.4, 0, Math.PI * 2);
    c.stroke();
    return canvas;
  }

  private static tiles(c: CanvasRenderingContext2D, canvas: HTMLCanvasElement, k: number): void {
    c.lineWidth = 2;
    c.strokeStyle = "rgba(20,28,40,.16)";
    c.beginPath();
    for (let x = 0; x <= canvas.width; x += k * FaMap.TILE) { c.moveTo(x, 0); c.lineTo(x, canvas.height); }
    for (let z = 0; z <= canvas.height; z += k * FaMap.TILE) { c.moveTo(0, z); c.lineTo(canvas.width, z); }
    c.stroke();
    const random = new FaRandom(47);
    for (let n = 0; n < 260; n++) {
      c.fillStyle = random.chance(0.5) ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.05)";
      c.fillRect(random.index(FaMap.HALF_X) * 2 * k, random.index(FaMap.HALF_Z) * 2 * k, k * 2, k * 2);
    }
  }

  static stripes(): HTMLCanvasElement {
    const canvas = document.createElement("canvas"), c = canvas.getContext("2d") as CanvasRenderingContext2D;
    canvas.width = canvas.height = 64;
    c.fillStyle = "#F2C230";
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = "#20262E";
    [-64, 0, 64].forEach((x) => { c.beginPath(); c.moveTo(x, 64); c.lineTo(x + 32, 64); c.lineTo(x + 96, 0); c.lineTo(x + 64, 0); c.fill(); });
    return canvas;
  }
}

class FaFactoryView {
  static readonly PEN_HEIGHT = 1.1;
  readonly group: Three<"Group">;
  private readonly beacons: Array<Three<"MeshBasicMaterial">> = [];
  private readonly beams: Array<Three<"Mesh">> = [];
  private readonly pen: Three<"Mesh">;
  private belt: Three<"Texture"> | null = null;

  constructor(private readonly libs: ThreeLibs, private readonly library: FaModelLibrary, private readonly map: FaMap) {
    const THREE = libs.THREE;
    this.group = new THREE.Group();
    const texture = new THREE.CanvasTexture(FaFloorPainter.paint());
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(FaMap.HALF_X * 2, FaMap.HALF_Z * 2), new THREE.MeshLambertMaterial({ map: texture }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);
    const joiner = new FaMeshJoiner(libs);
    this.walls(joiner);
    this.map.solids.forEach((box) => this.solid(joiner, box));
    joiner.build(this.group, true);
    this.map.stations.forEach((station) => this.beacon(station));
    this.pen = this.fence();
    this.group.add(this.pen);
  }

  private paint(color: string): Three<"MeshLambertMaterial"> { return new this.libs.THREE.MeshLambertMaterial({ color }); }

  private walls(joiner: FaMeshJoiner): void {
    const body = this.paint("#5C6877"), trim = this.paint("#D97B4F"), glass = this.paint("#A9D3E6"), dark = this.paint("#2E3742"), x = FaMap.HALF_X, z = FaMap.HALF_Z;
    joiner.box(body, 0, 1.7, -z - 0.4, x * 2 + 1.6, 3.4, 0.8);
    joiner.box(trim, 0, 3.5, -z - 0.35, x * 2 + 1.8, 0.24, 1);
    joiner.box(body, -x - 0.4, 0.75, 0, 0.8, 1.5, z * 2 + 0.8);
    joiner.box(body, x + 0.4, 0.75, 0, 0.8, 1.5, z * 2 + 0.8);
    joiner.box(trim, -x - 0.4, 1.6, 0, 0.95, 0.2, z * 2 + 1);
    joiner.box(trim, x + 0.4, 1.6, 0, 0.95, 0.2, z * 2 + 1);
    joiner.box(body, 0, 0.35, z + 0.4, x * 2 + 1.6, 0.7, 0.8);
    joiner.box(trim, 0, 0.78, z + 0.4, x * 2 + 1.8, 0.16, 0.95);
    for (let k = -4; k <= 4; k++) {
      joiner.box(dark, k * 5.6, 2, -z + 0.03, 3.5, 1.7, 0.08);
      joiner.box(glass, k * 5.6, 2, -z + 0.08, 3.2, 1.4, 0.06);
      joiner.box(dark, k * 5.6, 2, -z + 0.12, 0.12, 1.4, 0.06);
    }
    joiner.box(this.paint("#39434F"), 0, -0.3, 0, 120, 0.5, 90);
  }

  private solid(joiner: FaMeshJoiner, box: FaBox): void {
    const x = (box.x0 + box.x1) / 2, z = (box.z0 + box.z1) / 2, w = box.x1 - box.x0, d = box.z1 - box.z0, lib = this.library;
    switch (box.kind) {
      case "bench": {
        const upright = d > w;
        joiner.place(lib.scene("bench"), x, 0, z, upright ? Math.PI / 2 : 0, 1, 0.86, 0.73);
        break;
      }
      case "belt": this.beltAt(joiner, x, z); break;
      case "dock": joiner.place(lib.scene("dock"), x, 0, z, x < 0 ? Math.PI / 2 : -Math.PI / 2, 1.15); break;
      case "shelf": this.rack(joiner, x, z, w, d); break;
      case "crates": this.crates(joiner, x, z); break;
      case "pallet": joiner.place(lib.scene("drums"), x, 0, z, 0, 1.24, 1.1, 1.24); break;
      case "barrels": this.barrels(joiner, x, z); break;
    }
  }

  private beltAt(joiner: FaMeshJoiner, x: number, z: number): void {
    const model = this.library.scene("belt");
    if (!this.belt) {
      model.traverse((node) => {
        const mesh = node as Three<"Mesh">, material = mesh.isMesh ? mesh.material as Three<"MeshStandardMaterial"> : null;
        if (material && material.map && /thread/i.test(material.name + material.map.name)) this.belt = material.map;
      });
    }
    joiner.place(model, x, 0, z, Math.PI / 2, 0.9, 0.9, 1);
    const goods: readonly FaModelName[] = ["boxTaped", "boxWhite", "boxBrown"];
    [-2.9, -0.4, 2.3].forEach((dx, k) => this.standing(joiner, goods[k], x + dx, 0.9, z, k * 0.5, 0.85));
  }

  private standing(joiner: FaMeshJoiner, name: FaModelName, x: number, y: number, z: number, yaw: number, size: number): void {
    const model = this.library.scene(name), THREE = this.libs.THREE, bounds = new THREE.Box3().setFromObject(model), span = bounds.getSize(new THREE.Vector3());
    const scale = size / Math.max(span.x, span.y, span.z);
    joiner.place(model, x, y - bounds.min.y * scale, z, yaw, scale);
  }

  private rack(joiner: FaMeshJoiner, x: number, z: number, w: number, d: number): void {
    const post = this.steel, board = this.board, random = new FaRandom(Math.round(x * 31 + z * 7) >>> 0), bays = Math.round(d / 2.4);
    for (let k = 0; k <= bays; k++) {
      const pz = z - d / 2 + 0.08 + (d - 0.16) * k / bays;
      joiner.box(post, x - w / 2 + 0.08, 1, pz, 0.12, 2, 0.12);
      joiner.box(post, x + w / 2 - 0.08, 1, pz, 0.12, 2, 0.12);
    }
    [0.25, 1.15, 1.95].forEach((y) => joiner.box(board, x, y, z, w, 0.09, d));
    const goods: readonly FaModelName[] = ["boxTaped", "boxWhite", "boxBrown", "barrelYellow", "barrelRed"];
    [0.3, 1.2].forEach((y) => {
      for (let pz = z - d / 2 + 0.7; pz < z + d / 2 - 0.4; pz += random.between(0.95, 1.5)) this.standing(joiner, goods[random.index(goods.length)], x, y, pz, random.between(-0.2, 0.2), 0.78);
    });
  }

  private steelMade: Three<"MeshLambertMaterial"> | null = null;
  private boardMade: Three<"MeshLambertMaterial"> | null = null;
  private get steel(): Three<"MeshLambertMaterial"> { return this.steelMade || (this.steelMade = this.paint("#3D6FA5")); }
  private get board(): Three<"MeshLambertMaterial"> { return this.boardMade || (this.boardMade = this.paint("#C9793F")); }

  private crates(joiner: FaMeshJoiner, x: number, z: number): void {
    joiner.place(this.library.scene("pallet"), x, 0, z, 0, 1.45, 0.7, 1.45);
    ([["boxBrown", -0.7, -0.7, 0], ["boxTaped", 0.7, -0.65, 0.1], ["boxWhite", -0.65, 0.7, -0.1], ["boxBrown", 0.7, 0.7, 0.05]] as ReadonlyArray<[FaModelName, number, number, number]>)
      .forEach(([name, dx, dz, yaw]) => this.standing(joiner, name, x + dx, 0.35, z + dz, yaw, 1.3));
    this.standing(joiner, "boxTaped", x, 1.42, z, 0.4, 1.15);
  }

  private barrels(joiner: FaMeshJoiner, x: number, z: number): void {
    ([["barrelRed", -0.62, -0.62], ["barrelYellow", 0.62, -0.6], ["barrelYellow", -0.6, 0.62], ["barrelRed", 0.62, 0.62]] as ReadonlyArray<[FaModelName, number, number]>)
      .forEach(([name, dx, dz]) => this.standing(joiner, name, x + dx, 0, z + dz, dx, 1.2));
    this.standing(joiner, "barrelYellow", x, 1.18, z, 0.2, 1.05);
  }

  private glowMade: Three<"CanvasTexture"> | null = null;

  private glow(): Three<"CanvasTexture"> {
    if (this.glowMade) return this.glowMade;
    const canvas = document.createElement("canvas");
    canvas.width = 4;
    canvas.height = 64;
    const c = canvas.getContext("2d") as CanvasRenderingContext2D, fade = c.createLinearGradient(0, 0, 0, 64);
    fade.addColorStop(0, "#000000");
    fade.addColorStop(1, "#FFFFFF");
    c.fillStyle = fade;
    c.fillRect(0, 0, 4, 64);
    this.glowMade = new this.libs.THREE.CanvasTexture(canvas);
    return this.glowMade;
  }

  private beacon(station: FaStation): void {
    const THREE = this.libs.THREE, material = new THREE.MeshBasicMaterial({ color: "#5B6570" }), corner = station.upright ? { x: 0, z: -1.2 } : { x: 1.2, z: -0.45 };
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6), this.steel);
    pole.position.set(station.x + corner.x, 1.6, station.z + corner.z);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8), material);
    lamp.position.set(station.x + corner.x, 2.45, station.z + corner.z);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.1, 6, 20, 1, true), new THREE.MeshBasicMaterial({ color: "#FFF1A8", map: this.glow(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(station.x, 3, station.z);
    beam.visible = false;
    this.beacons.push(material);
    this.beams.push(beam);
    this.group.add(pole, lamp, beam);
  }

  private fence(): Three<"Mesh"> {
    const THREE = this.libs.THREE, outer = FaMap.PEN, inner = outer - 0.2, top = FaFactoryView.PEN_HEIGHT, stripes = new THREE.CanvasTexture(FaFloorPainter.stripes());
    stripes.colorSpace = THREE.SRGBColorSpace;
    stripes.wrapS = THREE.RepeatWrapping;
    stripes.repeat.x = 16;
    const outline = [[inner, 0], [inner, top], [outer, top], [outer, 0]].map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.Mesh(new THREE.LatheGeometry(outline, 48), new THREE.MeshLambertMaterial({ map: stripes, side: THREE.DoubleSide }));
  }

  update(time: number, dt: number, flashes: readonly FaFlash[]): void {
    if (this.belt) this.belt.offset.y = (this.belt.offset.y + dt * 0.35) % 1;
    const open = Math.max(0, Math.min(1, (time - FaBalance.GATE_SECONDS) / 0.6));
    this.pen.position.y = -open * (FaFactoryView.PEN_HEIGHT + 0.1);
    this.pen.visible = open < 1;
    this.beams.forEach((beam, k) => {
      const flash = flashes.find((f) => f.station === k), material = beam.material as Three<"MeshBasicMaterial">;
      const age = flash ? time - flash.at : -1, glow = flash ? Math.max(0, 1 - age / FaBalance.FLASH_SECONDS) * (0.65 + 0.35 * Math.cos(age * 22)) : 0;
      beam.visible = glow > 0.01;
      material.opacity = glow * 0.75;
      this.beacons[k].color.setRGB(0.36 + glow * 0.64, 0.4 + glow * 0.55, 0.44 + glow * 0.1);
    });
  }
}

class FaParticles {
  static readonly COUNT = 140;
  readonly mesh: Three<"InstancedMesh">;
  private readonly items = Array.from({ length: FaParticles.COUNT }, () => ({ x: 0, y: -5, z: 0, vx: 0, vy: 0, vz: 0, life: 0, full: 1, size: 0, spin: 0, heavy: true }));
  private readonly matrix: Three<"Matrix4">;
  private readonly turn: Three<"Quaternion">;
  private readonly axis: Three<"Vector3">;
  private readonly at: Three<"Vector3">;
  private readonly scale: Three<"Vector3">;
  private readonly tint: Three<"Color">;
  private next = 0;
  private busy = false;

  constructor(libs: ThreeLibs) {
    const THREE = libs.THREE;
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.6, 0.35), new THREE.MeshBasicMaterial({ color: "#FFFFFF" }), FaParticles.COUNT);
    this.mesh.frustumCulled = false;
    this.matrix = new THREE.Matrix4();
    this.turn = new THREE.Quaternion();
    this.axis = new THREE.Vector3(0.5, 0.7, 0.5).normalize();
    this.at = new THREE.Vector3();
    this.scale = new THREE.Vector3();
    this.tint = new THREE.Color();
    for (let k = 0; k < FaParticles.COUNT; k++) this.mesh.setColorAt(k, this.tint);
    this.flush();
  }

  burst(x: number, y: number, z: number, count: number, colors: readonly string[], speed: number, size: number, life: number, heavy: boolean): void {
    for (let k = 0; k < count; k++) {
      const p = this.items[this.next], angle = Math.random() * Math.PI * 2, push = speed * (0.45 + Math.random() * 0.75);
      Object.assign(p, { x, y: y + Math.random() * 0.8, z, vx: Math.sin(angle) * push, vz: Math.cos(angle) * push, vy: speed * (0.7 + Math.random() * 0.8), life, full: life, size: size * (0.6 + Math.random() * 0.8), spin: Math.random() * 6, heavy });
      this.mesh.setColorAt(this.next, this.tint.set(colors[k % colors.length]));
      this.next = (this.next + 1) % FaParticles.COUNT;
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.busy = true;
  }

  update(dt: number): void {
    if (!this.busy) return;
    this.busy = this.items.some((p) => p.life > 0);
    this.items.forEach((p) => {
      if (p.life <= 0) return;
      p.life -= dt;
      p.vy -= (p.heavy ? 16 : 5) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.1 && p.vy < 0) { p.y = 0.1; p.vy *= -0.38; p.vx *= 0.6; p.vz *= 0.6; }
    });
    this.flush();
  }

  private flush(): void {
    this.items.forEach((p, k) => {
      const size = p.life > 0 ? p.size * Math.min(1, p.life / p.full * 2.5) : 0;
      this.turn.setFromAxisAngle(this.axis, p.spin + p.life * 9);
      this.matrix.compose(this.at.set(p.x, p.y, p.z), this.turn, this.scale.setScalar(size));
      this.mesh.setMatrixAt(k, this.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

class FaFigure {
  static readonly SWING = 0.42;
  readonly root: Three<"Group">;
  private readonly body: Three<"Object3D">;
  private readonly animator: CharacterAnimator;
  private readonly shade: Three<"Mesh">;
  private readonly label: ReturnType<RkLabelFactory["create"]>;
  private readonly stars: Three<"Group">;
  private readonly hammer: Three<"Object3D"> | null = null;
  private yaw = Math.PI;
  private swingUntil = 0;
  private bounceAt = -10;

  constructor(private readonly libs: ThreeLibs, factory: CharacterModelFactory, library: FaModelLibrary, clips: Map<string, Three<"AnimationClip">>, labels: RkLabelFactory, look: CharacterLook, nick: string, color: string, armed: boolean) {
    const THREE = libs.THREE;
    this.root = new THREE.Group();
    this.body = factory.build(look);
    this.animator = new CharacterAnimator(libs, this.body, clips);
    this.animator.play("Idle_A");
    this.root.add(this.body);
    if (armed) {
      const hand = this.body.getObjectByName("handslot.r") || this.body.getObjectByName("handslotr");
      this.hammer = library.scene("hammer").clone(true);
      this.hammer.scale.setScalar(1.05);
      if (hand) hand.add(this.hammer);
    }
    this.shade = new THREE.Mesh(new THREE.CircleGeometry(0.62, 18), new THREE.MeshBasicMaterial({ color: "#101820", transparent: true, opacity: 0.35, depthWrite: false }));
    this.shade.rotation.x = -Math.PI / 2;
    this.shade.position.y = 0.03;
    this.root.add(this.shade);
    this.label = labels.create(nick, color);
    this.label.position.y = 2.55;
    this.label.scale.multiplyScalar(1.15);
    this.root.add(this.label);
    this.stars = new THREE.Group();
    const gold = new THREE.MeshBasicMaterial({ color: "#FFD84A" }), star = FaFigure.starShape(libs);
    for (let k = 0; k < 4; k++) {
      const one = new THREE.Mesh(star, gold);
      one.position.set(Math.cos(k * Math.PI / 2) * 0.55, 0, Math.sin(k * Math.PI / 2) * 0.55);
      this.stars.add(one);
    }
    this.stars.position.y = 2.05;
    this.stars.visible = false;
    this.root.add(this.stars);
  }

  private static starShape(libs: ThreeLibs): Three<"ShapeGeometry"> {
    const shape = new libs.THREE.Shape();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 0.07 : 0.17, a = k * Math.PI / 5;
      if (k) shape.lineTo(Math.sin(a) * r, Math.cos(a) * r); else shape.moveTo(Math.sin(a) * r, Math.cos(a) * r);
    }
    const geometry = new libs.THREE.ShapeGeometry(shape);
    geometry.rotateX(-0.7);
    return geometry;
  }

  swing(now: number): void {
    this.swingUntil = now + FaFigure.SWING;
    this.animator.play("Idle_A");
    this.animator.play("Melee_2H_Attack_Chop", { once: true, speed: 2.3 });
  }

  bounce(now: number): void { this.bounceAt = now; }

  standOut(): void {
    this.label.material.depthTest = false;
    this.label.renderOrder = 8;
    this.label.scale.multiplyScalar(1.1);
    this.label.position.y = 2.75;
  }

  ground(on: boolean): void { this.shade.visible = on; }

  update(pose: FaPose, now: number, dt: number, stunned: boolean): void {
    this.root.position.set(pose.x, 0, pose.z);
    let turn = (FaDir.yaw(pose.dir) - this.yaw) % (Math.PI * 2);
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    this.yaw += turn * Math.min(1, dt * 14);
    this.body.rotation.y = this.yaw;
    const kick = Math.max(0, 1 - (now - this.bounceAt) / 0.35);
    this.body.rotation.x = -kick * 0.5;
    if (now >= this.swingUntil) this.animator.play(stunned ? "Hit_B" : pose.motion === FaMotion.WALK ? "Running_A" : pose.motion === FaMotion.WORK ? "Working_A" : "Idle_A", { speed: stunned ? 0.6 : 1.15 });
    this.animator.update(dt);
    this.stars.visible = stunned;
    this.stars.rotation.y = now * 4;
  }

  cheer(dt: number): void { this.animator.play("Cheering"); this.animator.update(dt); }
}

class FaPopUp {
  static readonly SECONDS = 2.8;
  static readonly SIZE = 1.5;
  static readonly HEIGHT = 2.2;
  static readonly RISE_SECONDS = 0.35;
  private at = -10;
  private x = 0;
  private z = 0;
  private walking: FaPose | null = null;

  constructor(private readonly figure: FaFigure) { figure.root.visible = false; figure.standOut(); }

  start(x: number, z: number, now: number): void { this.at = now; this.x = x; this.z = z; }

  walk(pose: FaPose | null): void { this.walking = pose; }

  private stroll(pose: FaPose, now: number, dt: number): void {
    this.figure.root.visible = true;
    this.figure.root.scale.setScalar(1);
    this.figure.ground(true);
    this.figure.update(pose, now, dt, false);
  }

  update(now: number, dt: number): void {
    if (this.walking && now - this.at >= FaPopUp.SECONDS) { this.stroll(this.walking, now, dt); return; }
    const age = now - this.at, shown = age >= 0.18 && age < FaPopUp.SECONDS;
    this.figure.root.visible = shown;
    if (!shown) return;
    this.figure.ground(false);
    const k = age - 0.18, rise = Math.min(1, k / FaPopUp.RISE_SECONDS), height = FaPopUp.HEIGHT * rise * (2 - rise) + Math.sin(k * 5) * 0.08, fade = Math.max(0, Math.min(1, (FaPopUp.SECONDS - age) / 0.25));
    this.figure.update({ x: this.x, z: this.z, dir: 0, motion: FaMotion.IDLE }, now, dt, false);
    this.figure.root.position.y = height;
    this.figure.root.scale.setScalar(Math.max(0.01, fade * FaPopUp.SIZE));
  }
}

class FaMarkers {
  readonly group: Three<"Group">;
  private readonly ring: Three<"Mesh">;
  private readonly self: Three<"Mesh">;
  private readonly errand: Three<"Group">;
  private readonly pointer: Three<"Mesh">;
  private readonly scan: Three<"Mesh">;
  private scanAt = -10;

  constructor(libs: ThreeLibs) {
    const THREE = libs.THREE;
    this.group = new THREE.Group();
    const flat = (inner: number, outer: number, color: string, opacity: number): Three<"Mesh"> => {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.06;
      mesh.renderOrder = 3;
      mesh.visible = false;
      this.group.add(mesh);
      return mesh;
    };
    this.ring = flat(0.66, 0.9, "#FF8A2B", 0.95);
    this.scan = flat(0.94, 1, "#7FE3FF", 0.8);
    const cone = new THREE.ConeGeometry(0.17, 0.3, 4);
    cone.rotateX(Math.PI);
    this.self = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: "#7CFFB2", depthTest: false, transparent: true }));
    this.self.renderOrder = 6;
    this.self.visible = false;
    this.group.add(this.self);
    this.errand = new THREE.Group();
    const big = new THREE.ConeGeometry(0.5, 0.85, 4);
    big.rotateX(Math.PI);
    const arrow = new THREE.Mesh(big, new THREE.MeshBasicMaterial({ color: "#7CFFB2", depthTest: false, transparent: true }));
    arrow.renderOrder = 6;
    this.errand.add(arrow);
    this.errand.visible = false;
    this.group.add(this.errand);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.55); shape.lineTo(0.34, -0.2); shape.lineTo(0, -0.02); shape.lineTo(-0.34, -0.2);
    const tip = new THREE.ShapeGeometry(shape);
    tip.rotateX(Math.PI / 2);
    this.pointer = new THREE.Mesh(tip, new THREE.MeshBasicMaterial({ color: "#7CFFB2", transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    this.pointer.renderOrder = 4;
    this.pointer.visible = false;
    this.group.add(this.pointer);
  }

  target(pose: FaPose | null, now: number): void {
    this.ring.visible = !!pose;
    if (pose) { this.ring.position.set(pose.x, 0.06, pose.z); this.ring.scale.setScalar(1 + Math.sin(now * 9) * 0.05); }
  }

  mine(pose: FaPose | null, now: number): void {
    this.self.visible = !!pose;
    if (pose) this.self.position.set(pose.x, 2.35 + Math.sin(now * 4) * 0.06, pose.z);
  }

  goal(station: FaStation | null, from: FaPose | null, now: number): void {
    this.errand.visible = !!station;
    const far = !!station && !!from && Math.hypot(station.x - from.x, station.z - from.z) > 4;
    this.pointer.visible = far;
    if (!station) return;
    this.errand.position.set(station.x, 3.3 + Math.sin(now * 5) * 0.18, station.z);
    this.errand.rotation.y = now * 1.6;
    if (!far || !from) return;
    const dx = station.x - from.x, dz = station.z - from.z, d = Math.hypot(dx, dz);
    this.pointer.position.set(from.x + dx / d * 1.5, 0.07, from.z + dz / d * 1.5);
    this.pointer.rotation.y = Math.atan2(dx, dz);
  }

  sweep(x: number, z: number, now: number): void { this.scanAt = now; this.scan.position.set(x, 0.07, z); }

  update(now: number): void {
    const k = (now - this.scanAt) / 0.7;
    this.scan.visible = k < 1.6;
    this.scan.scale.setScalar(Math.max(0.01, Math.min(1, k)) * FaBalance.SCAN_RADIUS);
    (this.scan.material as Three<"MeshBasicMaterial">).opacity = Math.max(0, 0.9 - Math.max(0, k - 0.6));
  }

  clear(): void { this.ring.visible = this.self.visible = this.errand.visible = this.pointer.visible = this.scan.visible = false; this.scanAt = -10; }
}

class FaCameraRig {
  static readonly FOV = 40;
  static readonly PITCH = 0.98;
  static readonly DISTANCE = 24;
  readonly camera: Three<"PerspectiveCamera">;
  private x = 0;
  private z = 0;
  private shakeLeft = 0;
  private distance = FaCameraRig.DISTANCE;

  constructor(libs: ThreeLibs) { this.camera = new libs.THREE.PerspectiveCamera(FaCameraRig.FOV, 1, 1, 160); }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.distance = FaCameraRig.DISTANCE * Math.max(1, Math.min(1.5, 1.45 / aspect));
    this.camera.updateProjectionMatrix();
  }

  shake(seconds: number): void { this.shakeLeft = Math.max(this.shakeLeft, seconds); }
  snap(x: number, z: number): void { this.x = x; this.z = z; }

  follow(x: number, z: number, dt: number): void {
    const k = Math.min(1, dt * 9);
    this.x += (x - this.x) * k;
    this.z += (z - this.z) * k;
    this.shakeLeft = Math.max(0, this.shakeLeft - dt);
    const wobble = this.shakeLeft * 0.9, cx = Math.max(-FaMap.HALF_X + 7, Math.min(FaMap.HALF_X - 7, this.x)), cz = Math.max(-FaMap.HALF_Z + 5, Math.min(FaMap.HALF_Z - 4, this.z)) - 0.6;
    this.camera.position.set(cx + Math.sin(this.shakeLeft * 90) * wobble, Math.sin(FaCameraRig.PITCH) * this.distance, cz + Math.cos(FaCameraRig.PITCH) * this.distance + Math.cos(this.shakeLeft * 76) * wobble);
    this.camera.lookAt(cx, 0.6, cz);
  }

  overview(dt: number): void {
    const wide = Math.max(FaMap.HALF_X / this.camera.aspect, FaMap.HALF_Z * 0.95) / Math.tan(FaCameraRig.FOV * Math.PI / 360) + 3, k = Math.min(1, dt * 4);
    this.camera.position.x += (0 - this.camera.position.x) * k;
    this.camera.position.y += (wide * 0.97 - this.camera.position.y) * k;
    this.camera.position.z += (wide * 0.34 - this.camera.position.z) * k;
    this.camera.lookAt(this.camera.position.x, 0, this.camera.position.z - wide * 0.34);
  }

  orbit(seconds: number): void {
    const a = seconds * 0.07, r = 24;
    this.camera.position.set(Math.sin(a) * r, 13, Math.cos(a) * r);
    this.camera.lookAt(0, 0.5, 0);
  }
}

interface FaWorldAssets { library: FaModelLibrary; bake: FaRobotBake; factory: CharacterModelFactory; clips: Map<string, Three<"AnimationClip">> }

class FaWorldView {
  static readonly DETECTIVE_COLORS: readonly string[] = ["#FFD27A", "#8FE3FF"];
  static readonly SHELL: readonly string[] = ["#E8EEF4", "#9FB0C2", "#F2A33A", "#5A6675"];
  static readonly SPARK: readonly string[] = ["#FFE27A", "#FFB33A", "#FFFFFF"];
  readonly scene: Three<"Scene">;
  readonly rig: FaCameraRig;
  readonly crowd: FaRobotCrowd;
  readonly particles: FaParticles;
  readonly markers: FaMarkers;
  readonly factoryView: FaFactoryView;
  playing = false;
  private readonly renderer: Three<"WebGLRenderer">;
  private readonly labels: RkLabelFactory;
  private readonly governor: QualityGovernorHandle | null;
  private pixelRatio: number;
  private detectives: FaFigure[] = [];
  private popUps = new Map<number, FaPopUp>();
  private actors: Three<"Group">;
  private readonly timers: Array<{ at: number; run: () => void }> = [];

  constructor(private readonly libs: ThreeLibs, readonly canvas: HTMLCanvasElement, touch: boolean, private readonly assets: FaWorldAssets, map: FaMap) {
    const THREE = libs.THREE;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !touch, powerPreference: "high-performance" });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#2A333E");
    const sun = new THREE.DirectionalLight("#FFF1DC", 2.1);
    sun.position.set(-16, 34, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 26, bottom: -26, near: 5, far: 90 });
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.05;
    this.scene.add(new THREE.HemisphereLight("#FFFFFF", "#8A8F9C", 1.75), sun, sun.target);
    this.rig = new FaCameraRig(libs);
    this.labels = new RkLabelFactory(libs);
    this.factoryView = new FaFactoryView(libs, assets.library, map);
    this.crowd = new FaRobotCrowd(libs, assets.bake);
    this.particles = new FaParticles(libs);
    this.markers = new FaMarkers(libs);
    this.actors = new THREE.Group();
    this.scene.add(this.factoryView.group, this.crowd.group, this.particles.mesh, this.markers.group, this.actors);
    this.renderer.shadowMap.needsUpdate = true;
    const steps = [() => this.lowerPixelRatio(), () => this.lowerPixelRatio()];
    this.governor = window.QualityGovernor ? window.QualityGovernor({ steps, storageKey: "fakeai_quality_v1", isPlaying: () => this.playing, slowSec: 0.022, slowLimit: 90 }) : null;
    window.addEventListener("resize", () => this.resize());
    this.resize();
  }

  get stats(): { calls: number; triangles: number } { return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles }; }

  private lowerPixelRatio(): boolean {
    if (this.pixelRatio <= 1) return false;
    this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.resize();
    return true;
  }

  resize(): void {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    this.renderer.setSize(w, h, false);
    this.rig.resize(w / h);
  }

  clear(): void {
    this.scene.remove(this.actors);
    this.actors = new this.libs.THREE.Group();
    this.scene.add(this.actors);
    this.detectives = [];
    this.popUps.clear();
    this.timers.length = 0;
    this.markers.clear();
  }

  cast(match: FaMatch, looks: readonly CharacterLook[], withPeople: boolean): void {
    this.clear();
    if (!withPeople) return;
    match.seats.forEach((seat) => {
      const armed = seat.role === "detective", color = armed ? FaWorldView.DETECTIVE_COLORS[seat.index] : "#FFFFFF";
      const figure = new FaFigure(this.libs, this.assets.factory, this.assets.library, this.assets.clips, this.labels, looks[seat.index], seat.record.nick, color, armed);
      this.actors.add(figure.root);
      if (armed) this.detectives[seat.index] = figure;
      else this.popUps.set(seat.index, new FaPopUp(figure));
    });
    if (this.governor) this.governor.restore();
  }

  warm(): void {
    const hidden: Three<"Object3D">[] = [];
    this.scene.traverse((node) => { if (!node.visible) { hidden.push(node); node.visible = true; } });
    this.renderer.compile(this.scene, this.rig.camera);
    this.renderer.render(this.scene, this.rig.camera);
    hidden.forEach((node) => { node.visible = false; });
  }

  reveal(match: FaMatch, poseOf: (slot: number) => FaPose, mySeat: number): void {
    match.seats.forEach((seat) => {
      if (seat.role !== "agent" || seat.body < 0) return;
      const pose = poseOf(seat.body), label = this.labels.create(seat.record.nick, seat.index === mySeat ? "#7CFFB2" : "#FFD84A");
      label.material.depthTest = false;
      label.renderOrder = 8;
      label.scale.multiplyScalar(2.3);
      label.position.set(pose.x, 3.6, pose.z);
      this.actors.add(label);
      this.particles.burst(pose.x, 1.4, pose.z, 8, FaWorldView.SPARK, 4, 0.16, 0.8, false);
    });
  }

  unmask(seat: number, pose: FaPose | null): void {
    const pop = this.popUps.get(seat);
    if (pop) pop.walk(pose);
  }

  sparkle(pose: FaPose): void { this.particles.burst(pose.x, 1, pose.z, 10, FaWorldView.SPARK, 3.6, 0.13, 0.5, false); }

  detective(index: number): FaFigure | null { return this.detectives[index] || null; }

  later(at: number, run: () => void): void { this.timers.push({ at, run }); }

  caught(seat: number, slot: number, x: number, z: number, now: number): void {
    this.crowd.actors[slot].squash(now);
    this.later(now + 0.16, () => {
      this.particles.burst(x, 0.4, z, 26, FaWorldView.SHELL, 4.6, 0.3, 1.1, true);
      this.particles.burst(x, 0.8, z, 8, FaWorldView.SPARK, 5, 0.12, 0.5, false);
    });
    const pop = this.popUps.get(seat);
    if (pop) pop.start(x, z, now);
  }

  clang(slot: number, x: number, z: number, now: number): void {
    this.particles.burst(x, 1.2, z, 14, FaWorldView.SPARK, 4.2, 0.11, 0.55, false);
    this.later(now + 0.35, () => this.particles.burst(x, 1.4, z, 8, FaWorldView.SPARK, 3, 0.09, 0.5, false));
  }

  draw(now: number, dt: number): void {
    for (let k = this.timers.length - 1; k >= 0; k--) if (this.timers[k].at <= now) this.timers.splice(k, 1)[0].run();
    this.popUps.forEach((pop) => pop.update(now, dt));
    this.particles.update(dt);
    this.markers.update(now);
    this.crowd.flush();
    this.renderer.render(this.scene, this.rig.camera);
    if (this.governor) this.governor.update(dt);
  }
}
