type PhDecorName = "window" | "gate" | "bannerRed" | "bannerBlue" | "rugOval" | "rugStripe" | "gravestone" | "gravemarker" | "treeLarge" | "treeMedium" | "fence";
type PhGeometry = TileGeometry;

class PhAssets {
  static readonly ROOT = "assets/kaykit/prophide/";
  static readonly CLIPS = "assets/kaykit/animations/fakeai_anims.glb";
  static readonly HAMMER = "assets/kaykit/fakeai/clown/clown_hammer.gltf";
  static readonly KINDS: Readonly<Record<PhKindName, string>> = {
    bookcase: "dungeon/bookcase_single_decoratedA", desk: "furniture/desk", books: "furniture/book_set", mimic: "bag2/book_mimic", couch: "furniture/couch_pillows", armchair: "furniture/armchair",
    lowtable: "furniture/table_low", mirror: "bag2/ornate_mirror", bed: "furniture/bed_single_A", dresser: "furniture/cabinet_medium", lamp: "furniture/lamp_standing", table: "furniture/table_medium_long",
    chair: "furniture/chair_A_wood", fridge: "kitchen/fridge_A", oven: "kitchen/oven", jar: "kitchen/jar_A_large", chest: "dungeon/chest_gold", trunk: "dungeon/trunk_large_A", barrel: "dungeon/barrel_small",
    throne: "vampire/Vampire_Throne", cactus: "furniture/cactus_medium_A", bonsai: "bag2/bonsai_A", pumpkin: "halloween/pumpkin_orange", jack: "halloween/pumpkin_orange_jackolantern", candle: "halloween/candle_triple",
    lantern: "halloween/lantern_standing", pillar: "dungeon/pillar",
  };
  static readonly DECOR: Readonly<Record<PhDecorName, string>> = {
    window: "dungeon/wall_archedwindow_gated", gate: "dungeon/wall_window_closed", bannerRed: "dungeon/banner_patternA_red", bannerBlue: "dungeon/banner_patternB_blue", rugOval: "furniture/rug_oval_A", rugStripe: "furniture/rug_rectangle_stripes_A",
    gravestone: "halloween/gravestone", gravemarker: "halloween/gravemarker_B", treeLarge: "halloween/tree_dead_large", treeMedium: "halloween/tree_dead_medium", fence: "halloween/fence_seperate",
  };
}

interface PhPart { geometry: PhGeometry; look: string }

class PhModelLibrary {
  readonly clips = new Map<string, Three<"AnimationClip">>();
  readonly looks = new Map<string, Three<"MeshStandardMaterial">>();
  hammer: Three<"Object3D"> | null = null;
  private readonly models = new Map<string, PhPart[]>();

  constructor(private readonly libs: ThreeLibs) {}

  async load(counter: LoadCounter): Promise<void> {
    const loader = new this.libs.GLTFLoader(), names = Object.values(PhAssets.KINDS).concat(Object.values(PhAssets.DECOR));
    await Promise.all(names.map(async (name) => {
      const gltf = await counter.track(loader.loadAsync(PhAssets.ROOT + name + ".gltf"), name);
      this.models.set(name, this.flatten(name.split("/")[0], gltf.scene));
    }).concat([
      counter.track(loader.loadAsync(PhAssets.CLIPS), "clips").then((gltf) => { gltf.animations.forEach((clip) => this.clips.set(clip.name, clip)); }),
      counter.track(loader.loadAsync(PhAssets.HAMMER), "hammer").then((gltf) => { this.hammer = gltf.scene; }),
    ]));
  }

  private flatten(pack: string, scene: Three<"Object3D">): PhPart[] {
    const THREE = this.libs.THREE, groups = new Map<string, Array<{ geometry: PhGeometry; matrix: Three<"Matrix4"> }>>();
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene), rest = new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    scene.traverse((node) => {
      const mesh = node as Three<"Mesh">;
      if (!mesh.isMesh) return;
      const material = mesh.material as Three<"MeshStandardMaterial">, look = pack + ":" + material.name;
      if (!this.looks.has(look)) this.looks.set(look, material);
      const list = groups.get(look) || [];
      list.push({ geometry: mesh.geometry as PhGeometry, matrix: rest.clone().multiply(mesh.matrixWorld) });
      groups.set(look, list);
    });
    return Array.from(groups, ([look, parts]) => ({ look, geometry: PhMeshJoiner.join(this.libs, parts) }));
  }

  kind(name: PhKindName): PhPart[] { return this.models.get(PhAssets.KINDS[name]) as PhPart[]; }
  decor(name: PhDecorName): PhPart[] { return this.models.get(PhAssets.DECOR[name]) as PhPart[]; }
}

class PhMeshJoiner {
  private readonly groups = new Map<string, Array<{ geometry: PhGeometry; matrix: Three<"Matrix4"> }>>();

  constructor(private readonly libs: ThreeLibs) {}

  place(parts: readonly PhPart[], x: number, y: number, z: number, yaw: number, sx: number, sy: number = sx, sz: number = sx): void {
    const THREE = this.libs.THREE, matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(sx, sy, sz));
    parts.forEach((part) => {
      const list = this.groups.get(part.look) || [];
      list.push({ geometry: part.geometry, matrix });
      this.groups.set(part.look, list);
    });
  }

  build(parent: Three<"Object3D">, materialOf: (look: string) => Three<"Material">): void {
    this.groups.forEach((parts, look) => {
      const mesh = new this.libs.THREE.Mesh(PhMeshJoiner.join(this.libs, parts), materialOf(look));
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
    });
  }

  static join(libs: ThreeLibs, parts: ReadonlyArray<{ geometry: PhGeometry; matrix: Three<"Matrix4"> }>): PhGeometry {
    const THREE = libs.THREE, total = parts.reduce((sum, part) => sum + part.geometry.attributes.position.count, 0);
    const position = new Float32Array(total * 3), normal = new Float32Array(total * 3), uv = new Float32Array(total * 2), index: number[] = [], v = new THREE.Vector3(), turn = new THREE.Matrix3();
    let base = 0;
    parts.forEach(({ geometry, matrix }) => {
      const a = geometry.attributes, count = a.position.count;
      turn.getNormalMatrix(matrix);
      for (let k = 0; k < count; k++) {
        v.set(a.position.getX(k), a.position.getY(k), a.position.getZ(k)).applyMatrix4(matrix).toArray(position, (base + k) * 3);
        v.set(a.normal.getX(k), a.normal.getY(k), a.normal.getZ(k)).applyMatrix3(turn).normalize().toArray(normal, (base + k) * 3);
        if (a.uv) { uv[(base + k) * 2] = a.uv.getX(k); uv[(base + k) * 2 + 1] = a.uv.getY(k); }
      }
      if (geometry.index) for (let k = 0; k < geometry.index.count; k++) index.push(base + geometry.index.getX(k));
      else for (let k = 0; k < count; k++) index.push(base + k);
      base += count;
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.BufferAttribute(position, 3));
    out.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    out.setIndex(index);
    return out as PhGeometry;
  }
}

interface PhEye { x: number; z: number; self: number; radius: number; glow: number }

class PhSightMap {
  static readonly AREA = { x: -30, z: -23, w: 60, d: 46 };
  static readonly SCALE = 16;
  static readonly LIMIT = 1100;
  static readonly SPILL = 0.35;
  static readonly SOFT = 0.7;
  private readonly target: Parameters<Three<"WebGLRenderer">["setRenderTarget"]>[0];
  private readonly scene: Three<"Scene">;
  private readonly camera: Three<"Camera">;
  private readonly points: Three<"BufferAttribute">;
  private readonly geometry: PhGeometry;
  private readonly fan: { uEye: { value: Three<"Vector2"> }; uRadius: { value: number } };
  private readonly uniforms: { uSight: { value: Three<"Texture"> }; uArea: { value: Three<"Vector4"> }; uLit: { value: number }; uNight: { value: Three<"Color"> } };

  constructor(private readonly libs: ThreeLibs) {
    const THREE = libs.THREE, area = PhSightMap.AREA;
    const surface = new THREE.WebGLRenderTarget(area.w * PhSightMap.SCALE, area.d * PhSightMap.SCALE, { depthBuffer: false, samples: 4 });
    this.target = surface;
    this.scene = new THREE.Scene();
    this.camera = new THREE.Camera();
    this.geometry = new THREE.BufferGeometry() as PhGeometry;
    this.points = new THREE.BufferAttribute(new Float32Array((PhSightMap.LIMIT + 1) * 3), 3);
    this.points.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute("position", this.points);
    const index: number[] = [];
    for (let k = 1; k < PhSightMap.LIMIT; k++) index.push(0, k, k + 1);
    this.geometry.setIndex(index);
    this.fan = { uEye: { value: new THREE.Vector2() }, uRadius: { value: 12 } };
    const material = new THREE.ShaderMaterial({
      uniforms: this.fan, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 vAt; void main() { vAt = position.xz; gl_Position = vec4((position.x - (${area.x.toFixed(1)})) / ${area.w.toFixed(1)} * 2.0 - 1.0, (position.z - (${area.z.toFixed(1)})) / ${area.d.toFixed(1)} * 2.0 - 1.0, 0.0, 1.0); }`,
      fragmentShader: `uniform vec2 uEye; uniform float uRadius; varying vec2 vAt; void main() { gl_FragColor = vec4(vec3(1.0 - smoothstep(uRadius - ${PhSightMap.SOFT.toFixed(2)}, uRadius, distance(vAt, uEye))), 1.0); }`,
    });
    const mesh = new THREE.Mesh(this.geometry, material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.uniforms = { uSight: { value: surface.texture }, uArea: { value: new THREE.Vector4(area.x, area.z, area.w, area.d) }, uLit: { value: 1 }, uNight: { value: new THREE.Color("#3D4B96") } };
  }

  lit(level: number): void { this.uniforms.uLit.value = level; }

  trace(sight: PhSight, eye: PhEye): void {
    const rim = sight.outline(eye, eye.self, eye.radius), data = this.points.array as Float32Array, count = Math.min(rim.length, PhSightMap.LIMIT - 1);
    data[0] = eye.x;
    data[2] = eye.z;
    for (let k = 0; k <= count; k++) {
      const one = rim[k % count], reach = one.reach + (one.hit ? PhSightMap.SPILL : 0);
      data[(k + 1) * 3] = eye.x + Math.sin(one.angle) * reach;
      data[(k + 1) * 3 + 2] = eye.z + Math.cos(one.angle) * reach;
    }
    this.points.needsUpdate = true;
    this.geometry.setDrawRange(0, count * 3);
    this.fan.uEye.value.set(eye.x, eye.z);
    this.fan.uRadius.value = eye.radius;
  }

  render(renderer: Three<"WebGLRenderer">): void {
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null);
  }

  dress<M extends Three<"Material">>(material: M): M {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vGround;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uSight; uniform vec4 uArea; uniform float uLit; uniform vec3 uNight; varying vec2 vGround;")
        .replace("#include <opaque_fragment>", "float seen = max(uLit, texture2D(uSight, (vGround - uArea.xy) / uArea.zw).r);\nfloat grey = dot(outgoingLight, vec3(0.3, 0.59, 0.11));\noutgoingLight = mix(uNight * (0.16 + grey * 0.75), outgoingLight, seen);\n#include <opaque_fragment>");
    };
    material.customProgramCacheKey = () => "phGround";
    return material;
  }

  plate<M extends Three<"Material">>(material: M): M {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float aShow; varying float vShow; varying vec2 vGround;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvShow = aShow;\nvGround = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xz;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uSight; uniform vec4 uArea; uniform float uLit; varying float vShow; varying vec2 vGround;")
        .replace("#include <opaque_fragment>", "diffuseColor.a *= vShow * max(uLit, texture2D(uSight, (vGround - uArea.xy) / uArea.zw).r);\n#include <opaque_fragment>");
    };
    material.customProgramCacheKey = () => "phPlate";
    return material;
  }

  static fading<M extends Three<"Material">>(material: M): M {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float aShow; varying float vShow;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvShow = aShow;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vShow;")
        .replace("#include <opaque_fragment>", "if (vShow < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= vShow) discard;\n#include <opaque_fragment>");
    };
    material.customProgramCacheKey = () => "phProp";
    return material;
  }
}

class PhPaintBoxes {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly index: number[] = [];

  constructor(private readonly libs: ThreeLibs) {}

  add(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, paint: string): void {
    const box = new this.libs.THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), a = box.attributes, tint = new this.libs.THREE.Color(paint), base = this.position.length / 3, order = box.index as Three<"BufferAttribute">;
    for (let k = 0; k < a.position.count; k++) {
      this.position.push(a.position.getX(k) + (x0 + x1) / 2, a.position.getY(k) + (y0 + y1) / 2, a.position.getZ(k) + (z0 + z1) / 2);
      this.normal.push(a.normal.getX(k), a.normal.getY(k), a.normal.getZ(k));
      this.color.push(tint.r, tint.g, tint.b);
    }
    for (let k = 0; k < order.count; k++) this.index.push(base + order.getX(k));
  }

  mesh(material: Three<"Material">): Three<"Mesh"> {
    const THREE = this.libs.THREE, geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    geometry.setIndex(this.index);
    return new THREE.Mesh(geometry, material);
  }
}

interface PhFloorTone { style: "plank" | "parquet" | "check" | "stone" | "carpet"; base: readonly [number, number, number]; line: string; trim: string }

class PhFloorPainter {
  static readonly WIDTH = 2048;
  static readonly SEAM = 0.03;
  private static readonly TONES: Readonly<Record<PhRoomName, PhFloorTone>> = {
    study: { style: "parquet", base: [22, 42, 34], line: "#4A2C1E", trim: "#3E2418" },
    parlor: { style: "plank", base: [12, 44, 36], line: "#4B281E", trim: "#5A2A2E" },
    bedroom: { style: "carpet", base: [258, 26, 48], line: "#463F76", trim: "#C9A26B" },
    dining: { style: "parquet", base: [28, 46, 42], line: "#5F3D22", trim: "#4F3019" },
    hall: { style: "parquet", base: [20, 48, 38], line: "#4C2A1A", trim: "#C9A26B" },
    treasure: { style: "stone", base: [248, 12, 48], line: "#46425C", trim: "#57526F" },
    kitchen: { style: "check", base: [192, 16, 56], line: "#506A73", trim: "#506A73" },
    foyer: { style: "plank", base: [24, 44, 39], line: "#543220", trim: "#C9A26B" },
    greenhouse: { style: "stone", base: [140, 16, 42], line: "#35503F", trim: "#3E604A" },
  };
  private readonly canvas = document.createElement("canvas");
  private readonly context: CanvasRenderingContext2D;
  private readonly random = new PhRandom(48);
  private readonly scale = PhFloorPainter.WIDTH / (PhMansion.HALF_X * 2);

  constructor(private readonly libs: ThreeLibs, private readonly mansion: PhMansion) {
    this.canvas.width = PhFloorPainter.WIDTH;
    this.canvas.height = Math.round(PhMansion.HALF_Z * 2 * this.scale);
    this.context = this.canvas.getContext("2d") as CanvasRenderingContext2D;
  }

  texture(): Three<"CanvasTexture"> {
    this.context.setTransform(this.scale, 0, 0, this.scale, this.canvas.width / 2, this.canvas.height / 2);
    this.context.fillStyle = "#4A3350";
    this.context.fillRect(-PhMansion.HALF_X, -PhMansion.HALF_Z, PhMansion.HALF_X * 2, PhMansion.HALF_Z * 2);
    this.mansion.rooms.forEach((room) => this.room(room));
    this.mansion.doors.forEach((door) => this.fill(this.mansion.doorway(door, PhMansion.WALL / 2), "#A9744A"));
    const texture = new this.libs.THREE.CanvasTexture(this.canvas);
    texture.colorSpace = this.libs.THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  private fill(box: PhBox, paint: string): void { this.context.fillStyle = paint; this.context.fillRect(box.x0, box.z0, box.x1 - box.x0, box.z1 - box.z0); }

  private shade(tone: PhFloorTone, spread: number): string { return "hsl(" + tone.base[0] + ", " + tone.base[1] + "%, " + (tone.base[2] + this.random.between(-spread, spread)).toFixed(1) + "%)"; }

  private slab(x: number, z: number, w: number, d: number, paint: string): void {
    const seam = PhFloorPainter.SEAM;
    this.fill({ x0: x + seam, x1: x + w - seam, z0: z + seam, z1: z + d - seam }, paint);
  }

  private room(room: PhRoom): void {
    const c = this.context, tone = PhFloorPainter.TONES[room.name], box = room.box;
    c.save();
    c.beginPath();
    c.rect(box.x0, box.z0, box.x1 - box.x0, box.z1 - box.z0);
    c.clip();
    this.fill(box, tone.line);
    switch (tone.style) {
      case "plank": this.planks(box, tone); break;
      case "parquet": this.parquet(box, tone); break;
      case "check": this.checks(box, tone); break;
      case "stone": this.stones(box, tone); break;
      case "carpet": this.carpet(box, tone); break;
    }
    if (tone.style !== "check" && tone.style !== "stone") this.trim(box, tone);
    this.edges(box);
    c.restore();
  }

  private planks(box: PhBox, tone: PhFloorTone): void {
    for (let z = box.z0; z < box.z1; z += 0.55) for (let x = box.x0 - this.random.between(0, 3); x < box.x1;) { const long = this.random.between(2.2, 4); this.slab(x, z, long, 0.55, this.shade(tone, 3)); x += long; }
  }

  private parquet(box: PhBox, tone: PhFloorTone): void {
    const c = this.context, wide = 0.42, count = 4, long = wide * count, reach = Math.ceil((box.x1 - box.x0 + box.z1 - box.z0) / wide / 1.4);
    c.save();
    c.translate((box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2);
    c.rotate(Math.PI / 4);
    for (let row = -reach; row <= reach; row++) for (let m = Math.floor((-reach - row) / (count * 2)) - 1; m * count * 2 + row <= reach; m++) {
      const x = (row + m * count * 2) * wide, z = row * wide;
      this.slab(x, z, long, wide, this.shade(tone, 2.5));
      this.slab(x + long, z - long + wide, wide, long, this.shade({ ...tone, base: [tone.base[0], tone.base[1], tone.base[2] - 3] }, 2.5));
    }
    c.restore();
  }

  private checks(box: PhBox, tone: PhFloorTone): void {
    for (let row = 0; box.z0 + row < box.z1; row++) for (let column = 0; box.x0 + column < box.x1; column++) this.slab(box.x0 + column, box.z0 + row, 1, 1, this.shade({ ...tone, base: [tone.base[0], tone.base[1], tone.base[2] + ((row + column) % 2 ? 8 : -8)] }, 0.6));
  }

  private stones(box: PhBox, tone: PhFloorTone): void {
    for (let z = box.z0; z < box.z1;) {
      const deep = this.random.between(0.9, 1.4);
      for (let x = box.x0 - this.random.between(0, 1.4); x < box.x1;) { const long = this.random.between(1.1, 2.3); this.slab(x, z, long, deep, this.shade(tone, 3)); x += long; }
      z += deep;
    }
  }

  private carpet(box: PhBox, tone: PhFloorTone): void {
    this.fill(box, this.shade(tone, 0));
    const c = this.context;
    c.fillStyle = "rgba(214, 198, 255, .14)";
    for (let row = 0; box.z0 + row * 1.1 < box.z1 + 1; row++) for (let column = 0; box.x0 + column * 1.5 < box.x1 + 1; column++) {
      const x = box.x0 + column * 1.5 + (row % 2) * 0.75, z = box.z0 + row * 1.1;
      c.beginPath();
      c.moveTo(x, z - 0.24); c.lineTo(x + 0.17, z); c.lineTo(x, z + 0.24); c.lineTo(x - 0.17, z);
      c.fill();
    }
  }

  private trim(box: PhBox, tone: PhFloorTone): void {
    const c = this.context, w = box.x1 - box.x0, d = box.z1 - box.z0;
    c.strokeStyle = tone.trim;
    c.lineWidth = 0.14;
    c.strokeRect(box.x0 + 0.75, box.z0 + 0.75, w - 1.5, d - 1.5);
    c.lineWidth = 0.05;
    c.strokeRect(box.x0 + 1, box.z0 + 1, w - 2, d - 2);
  }

  private edges(box: PhBox): void {
    const c = this.context, deep = 0.5, w = box.x1 - box.x0, d = box.z1 - box.z0;
    [[box.x0, box.z0, 0, deep, w, deep], [box.x0, box.z0, deep, 0, deep, d], [box.x1, box.z0, -deep, 0, -deep, d]].forEach(([x, z, gx, gz, wide, high]) => {
      const fade = c.createLinearGradient(x, z, x + gx, z + gz);
      fade.addColorStop(0, "rgba(20, 8, 40, .42)");
      fade.addColorStop(1, "rgba(20, 8, 40, 0)");
      c.fillStyle = fade;
      c.fillRect(x, z, wide, high);
    });
  }
}

class PhMansionView {
  static readonly WALL_HEIGHT = 1.35;
  static readonly FRONT_HEIGHT = 1;
  static readonly SIDE_HEIGHT = 2;
  static readonly CAP = 0.14;
  static readonly DOOR_OPEN_SECONDS = 0.5;
  readonly group: Three<"Group">;
  private readonly leaves: Array<{ mesh: Three<"Mesh">; x: number; z: number; slideX: number; slideZ: number }> = [];

  constructor(private readonly libs: ThreeLibs, library: PhModelLibrary, sight: PhSightMap, private readonly mansion: PhMansion) {
    const THREE = libs.THREE, looks = new Map<string, Three<"Material">>();
    this.group = new THREE.Group();
    const paint = sight.dress(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const materialOf = (look: string): Three<"Material"> => {
      const kept = looks.get(look);
      if (kept) return kept;
      const from = library.looks.get(look) as Three<"MeshStandardMaterial">, made = sight.dress(new THREE.MeshLambertMaterial({ map: from.map, color: from.color, side: from.side }));
      looks.set(look, made);
      return made;
    };
    this.ground(sight);
    this.group.add(this.walls(paint));
    this.hangDoors(paint);
    this.decorate(library, materialOf);
  }

  private ground(sight: PhSightMap): void {
    const THREE = this.libs.THREE, yard = new THREE.Mesh(new THREE.PlaneGeometry(180, 150), sight.dress(new THREE.MeshLambertMaterial({ color: "#34486B" })));
    yard.rotation.x = -Math.PI / 2;
    yard.position.y = -0.06;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(PhMansion.HALF_X * 2, PhMansion.HALF_Z * 2), sight.dress(new THREE.MeshLambertMaterial({ map: new PhFloorPainter(this.libs, this.mansion).texture() })));
    floor.rotation.x = -Math.PI / 2;
    this.group.add(yard, floor);
  }

  private walls(paint: Three<"Material">): Three<"Mesh"> {
    const boxes = new PhPaintBoxes(this.libs), cap = PhMansionView.CAP, t = PhMansion.WALL;
    this.mansion.walls.forEach((wall) => {
      const south = wall.z0 >= PhMansion.HALF_Z, side = wall.x1 <= -PhMansion.HALF_X || wall.x0 >= PhMansion.HALF_X, north = wall.z1 <= -PhMansion.HALF_Z;
      if (north) return;
      const height = south ? PhMansionView.FRONT_HEIGHT : side ? PhMansionView.SIDE_HEIGHT : PhMansionView.WALL_HEIGHT;
      boxes.add(wall.x0, wall.x1, 0, height, wall.z0, wall.z1, "#7A5C9E");
      boxes.add(wall.x0 - 0.05, wall.x1 + 0.05, 0, 0.4, wall.z0 - 0.05, wall.z1 + 0.05, "#5B3A63");
      boxes.add(wall.x0 - 0.06, wall.x1 + 0.06, height, height + cap, wall.z0 - 0.06, wall.z1 + 0.06, "#C9A26B");
    });
    this.mansion.doors.forEach((door) => this.posts(boxes, door));
    const south = PhMansion.HALF_Z;
    [-1, 1].forEach((side) => boxes.add(side * 2 - 0.3, side * 2 + 0.3, 0, 1.7, south - 0.1, south + t + 0.1, "#C9A26B"));
    boxes.add(-1.7, 1.7, 0, 1.45, south - 0.08, south + t + 0.08, "#9C4F33");
    boxes.add(-4.3, 4.3, -0.05, 0, south, south + 4.3, "#8B7FA6");
    boxes.add(-1.6, 1.6, -0.05, -0.02, south + 4.3, south + 18, "#85799C");
    const mesh = boxes.mesh(paint);
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  private posts(boxes: PhPaintBoxes, door: PhDoor): void {
    const t = PhMansion.WALL / 2 + 0.1, d = PhMansion.DOOR / 2, height = PhMansionView.WALL_HEIGHT + 0.3;
    [-1, 1].forEach((side) => {
      const at = side * (d + 0.12);
      if (door.upright) boxes.add(door.x - t, door.x + t, 0, height, door.z + at - 0.14, door.z + at + 0.14, "#D9B27A");
      else boxes.add(door.x + at - 0.14, door.x + at + 0.14, 0, height, door.z - t, door.z + t, "#D9B27A");
    });
  }

  private hangDoors(paint: Three<"Material">): void {
    this.mansion.doorsOf(PhMansion.HALL).forEach((door) => [-1, 1].forEach((side) => {
      const boxes = new PhPaintBoxes(this.libs), half = PhMansion.DOOR / 4, high = PhMansionView.WALL_HEIGHT - 0.05;
      boxes.add(-half, half, 0, high, -0.1, 0.1, "#9C4F33");
      boxes.add(-half + 0.2, half - 0.2, 0.25, high - 0.2, -0.13, 0.13, "#B9663F");
      boxes.add(-side * (half - 0.2) - 0.07, -side * (half - 0.2) + 0.07, 0.62, 0.78, -0.18, 0.18, "#FFD27A");
      const mesh = boxes.mesh(paint), shift = side * half;
      mesh.rotation.y = door.upright ? -Math.PI / 2 : 0;
      this.leaves.push({ mesh, x: door.x + (door.upright ? 0 : shift), z: door.z + (door.upright ? shift : 0), slideX: door.upright ? 0 : side * half * 2, slideZ: door.upright ? side * half * 2 : 0 });
      this.group.add(mesh);
    }));
  }

  private decorate(library: PhModelLibrary, materialOf: (look: string) => Three<"Material">): void {
    const joiner = new PhMeshJoiner(this.libs), random = new PhRandom(4848), north = -PhMansion.HALF_Z;
    for (let k = 0; k < 14; k++) joiner.place(library.decor(k % 2 ? "window" : "gate"), -26 + k * 4, 0, north - 0.5, 0, 1, 0.9, 1);
    [[-24, "bannerRed"], [-16, "bannerBlue"], [-8, "bannerRed"], [0, "bannerBlue"], [8, "bannerRed"], [16, "bannerBlue"], [24, "bannerRed"]].forEach(([x, name]) => joiner.place(library.decor(name as PhDecorName), x as number, 0.75, north + 0.16, 0, 0.72));
    [[-19.5, -14.5, "rugStripe", 1.8], [0, -14.5, "rugOval", 2], [19.5, -14.5, "rugStripe", 1.8], [0, 0, "rugOval", 2.6], [0, 15.5, "rugStripe", 1.6], [19.5, 0, "rugOval", 1.7]].forEach(([x, z, name, size]) => joiner.place(library.decor(name as PhDecorName), x as number, 0.005, z as number, 0, (size as number) || 1.5, 0.12, (size as number) || 1.5));
    this.graveyard(library, joiner, random);
    joiner.build(this.group, materialOf);
  }

  private graveyard(library: PhModelLibrary, joiner: PhMeshJoiner, random: PhRandom): void {
    for (let k = 0; k < 26; k++) {
      const side = k % 2 ? 1 : -1, x = side * random.between(31, 44), z = random.between(-21, 32);
      joiner.place(library.decor(random.chance(0.5) ? "gravestone" : "gravemarker"), x, -0.06, z, random.between(-0.25, 0.25), random.between(0.9, 1.2));
    }
    for (let k = 0; k < 12; k++) joiner.place(library.decor(k % 2 ? "gravestone" : "gravemarker"), (k % 2 ? 1 : -1) * random.between(6, 27), -0.06, random.between(25, 32), random.between(-0.25, 0.25), 1);
    [[-32, -16], [33, -8], [-33, 8], [34, 15], [-38, -3], [40, 4], [-31, 26], [31, 27], [-41, 18], [43, -18], [-14, 32], [15, 33]].forEach(([x, z], k) => joiner.place(library.decor(k % 3 ? "treeMedium" : "treeLarge"), x, -0.06, z, k * 1.7, 1));
    for (let k = 0; k < 11; k++) [-1, 1].forEach((side) => joiner.place(library.decor("fence"), side * (4.3 + k * 4), -0.06, 35, 0, 1, 0.7, 1));
  }

  update(time: number): void {
    const k = Math.max(0, Math.min(1, (time - PhBalance.HIDE_SECONDS) / PhMansionView.DOOR_OPEN_SECONDS)), slide = k * (2 - k);
    this.leaves.forEach((leaf) => {
      leaf.mesh.visible = k < 1;
      leaf.mesh.position.set(leaf.x + leaf.slideX * slide, 0, leaf.z + leaf.slideZ * slide);
    });
  }
}

class PhPropFleet {
  static readonly CAPACITY = 30;
  static readonly PLATES = 190;
  readonly group: Three<"Group">;
  private readonly rows: Array<Array<{ mesh: Three<"InstancedMesh">; show: Three<"InstancedBufferAttribute"> }>> = [];
  private readonly shadows: { mesh: Three<"InstancedMesh">; show: Three<"InstancedBufferAttribute"> };
  private readonly glows: { mesh: Three<"InstancedMesh">; show: Three<"InstancedBufferAttribute"> };
  private readonly used: number[] = [];
  private shadowCount = 0;
  private glowCount = 0;
  private readonly matrix: Three<"Matrix4">;
  private readonly at: Three<"Vector3">;
  private readonly size: Three<"Vector3">;
  private readonly turn: Three<"Quaternion">;
  private readonly lean: Three<"Euler">;

  constructor(private readonly libs: ThreeLibs, library: PhModelLibrary, sight: PhSightMap) {
    const THREE = libs.THREE, looks = new Map<string, Three<"Material">>();
    this.group = new THREE.Group();
    this.matrix = new THREE.Matrix4();
    this.at = new THREE.Vector3();
    this.size = new THREE.Vector3();
    this.turn = new THREE.Quaternion();
    this.lean = new THREE.Euler(0, 0, 0, "YXZ");
    PhKinds.LIST.forEach((kind) => {
      this.used.push(0);
      this.rows.push(library.kind(kind.name).map((part) => {
        let material = looks.get(part.look);
        if (!material) {
          const from = library.looks.get(part.look) as Three<"MeshStandardMaterial">;
          material = PhSightMap.fading(new THREE.MeshLambertMaterial({ map: from.map, color: from.color, side: from.side, emissive: from.emissive, emissiveMap: from.emissiveMap, emissiveIntensity: from.emissiveIntensity }));
          looks.set(part.look, material);
        }
        return this.batch(part.geometry, material, PhPropFleet.CAPACITY);
      }));
    });
    const plate = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) as PhGeometry;
    this.shadows = this.batch(plate, sight.plate(new THREE.MeshBasicMaterial({ map: this.blot("20, 8, 36", 0.62, 0.55), transparent: true, depthWrite: false })), PhPropFleet.PLATES);
    this.glows = this.batch(plate.clone() as PhGeometry, sight.plate(new THREE.MeshBasicMaterial({ map: this.blot("255, 150, 62", 0.38, 0), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), PhPropFleet.PLATES);
    this.shadows.mesh.renderOrder = 1;
    this.glows.mesh.renderOrder = 2;
  }

  private batch(geometry: PhGeometry, material: Three<"Material">, capacity: number): { mesh: Three<"InstancedMesh">; show: Three<"InstancedBufferAttribute"> } {
    const THREE = this.libs.THREE, mesh = new THREE.InstancedMesh(geometry, material, capacity), show = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
    show.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("aShow", show);
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.group.add(mesh);
    return { mesh, show };
  }

  private blot(rgb: string, strength: number, core: number): Three<"CanvasTexture"> {
    const canvas = document.createElement("canvas"), c = canvas.getContext("2d") as CanvasRenderingContext2D;
    canvas.width = canvas.height = 128;
    const fade = c.createRadialGradient(64, 64, 64 * core, 64, 64, 63);
    fade.addColorStop(0, "rgba(" + rgb + ", " + strength + ")");
    fade.addColorStop(0.5, "rgba(" + rgb + ", " + strength * 0.42 + ")");
    fade.addColorStop(1, "rgba(" + rgb + ", 0)");
    c.fillStyle = fade;
    c.fillRect(0, 0, 128, 128);
    const texture = new this.libs.THREE.CanvasTexture(canvas);
    texture.colorSpace = this.libs.THREE.SRGBColorSpace;
    return texture;
  }

  begin(): void { this.used.fill(0); this.shadowCount = this.glowCount = 0; }

  put(kind: number, pose: PhPose, show: number, hop: number, sway: number): void {
    const one = PhKinds.LIST[kind], slot = this.used[kind];
    if (slot >= PhPropFleet.CAPACITY) return;
    this.used[kind]++;
    this.matrix.compose(this.at.set(pose.x, hop, pose.z), this.turn.setFromEuler(this.lean.set(0, pose.yaw, sway)), this.size.setScalar(one.scale));
    this.rows[kind].forEach((row) => { row.mesh.setMatrixAt(slot, this.matrix); row.show.array[slot] = show; });
    this.matrix.compose(this.at.set(pose.x, 0.03, pose.z), this.turn, this.size.set(one.w * 1.4 + 0.3, 1, one.d * 1.4 + 0.3));
    this.shadows.mesh.setMatrixAt(this.shadowCount, this.matrix);
    this.shadows.show.array[this.shadowCount++] = show;
    if (!one.glow) return;
    this.matrix.compose(this.at.set(pose.x, 0.04, pose.z), this.turn, this.size.setScalar(6.4 * one.glow));
    this.glows.mesh.setMatrixAt(this.glowCount, this.matrix);
    this.glows.show.array[this.glowCount++] = show;
  }

  flush(): void {
    this.rows.forEach((rows, kind) => rows.forEach((row) => PhPropFleet.seal(row, this.used[kind])));
    PhPropFleet.seal(this.shadows, this.shadowCount);
    PhPropFleet.seal(this.glows, this.glowCount);
  }

  private static seal(row: { mesh: Three<"InstancedMesh">; show: Three<"InstancedBufferAttribute"> }, count: number): void {
    row.mesh.count = count;
    row.mesh.visible = count > 0;
    if (!count) return;
    row.mesh.instanceMatrix.needsUpdate = true;
    row.show.needsUpdate = true;
  }
}

class PhParticles {
  static readonly COUNT = 160;
  readonly mesh: Three<"InstancedMesh">;
  private readonly items = Array.from({ length: PhParticles.COUNT }, () => ({ x: 0, y: -5, z: 0, vx: 0, vy: 0, vz: 0, life: 0, full: 1, size: 0, spin: 0, heavy: true }));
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
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.7, 0.45), new THREE.MeshBasicMaterial({ color: "#FFFFFF" }), PhParticles.COUNT);
    this.mesh.frustumCulled = false;
    this.matrix = new THREE.Matrix4();
    this.turn = new THREE.Quaternion();
    this.axis = new THREE.Vector3(0.5, 0.7, 0.5).normalize();
    this.at = new THREE.Vector3();
    this.scale = new THREE.Vector3();
    this.tint = new THREE.Color();
    for (let k = 0; k < PhParticles.COUNT; k++) this.mesh.setColorAt(k, this.tint);
    this.flush();
  }

  burst(x: number, y: number, z: number, count: number, colors: readonly string[], speed: number, size: number, life: number, heavy: boolean): void {
    for (let k = 0; k < count; k++) {
      const p = this.items[this.next], angle = Math.random() * Math.PI * 2, push = speed * (0.45 + Math.random() * 0.75);
      Object.assign(p, { x, y: y + Math.random() * 0.6, z, vx: Math.sin(angle) * push, vz: Math.cos(angle) * push, vy: speed * (heavy ? 0.9 + Math.random() * 0.8 : 0.3 + Math.random() * 0.5), life, full: life, size: size * (0.6 + Math.random() * 0.8), spin: Math.random() * 6, heavy });
      this.mesh.setColorAt(this.next, this.tint.set(colors[k % colors.length]));
      this.next = (this.next + 1) % PhParticles.COUNT;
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
      p.vy -= (p.heavy ? 16 : 2) * dt;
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

class PhFigure {
  static readonly SWING = 0.42;
  readonly root: Three<"Group">;
  private readonly body: Three<"Object3D">;
  private readonly animator: CharacterAnimator;
  private readonly shade: Three<"Mesh">;
  private readonly label: ReturnType<RkLabelFactory["create"]>;
  private readonly stars: Three<"Group">;
  private swingUntil = 0;

  constructor(libs: ThreeLibs, factory: CharacterModelFactory, library: PhModelLibrary, clips: Map<string, Three<"AnimationClip">>, labels: RkLabelFactory, look: CharacterLook, nick: string, color: string, armed: boolean) {
    const THREE = libs.THREE;
    this.root = new THREE.Group();
    this.body = factory.build(look);
    this.animator = new CharacterAnimator(libs, this.body, clips);
    this.animator.play("Idle_A");
    this.root.add(this.body);
    if (armed && library.hammer) {
      const hand = this.body.getObjectByName("handslot.r") || this.body.getObjectByName("handslotr"), hammer = library.hammer.clone(true);
      hammer.scale.setScalar(1.05);
      if (hand) hand.add(hammer);
    }
    this.shade = new THREE.Mesh(new THREE.CircleGeometry(0.6, 18), new THREE.MeshBasicMaterial({ color: "#160A28", transparent: true, opacity: 0.42, depthWrite: false }));
    this.shade.rotation.x = -Math.PI / 2;
    this.shade.position.y = 0.035;
    this.root.add(this.shade);
    this.label = labels.create(nick, color);
    this.label.position.y = 2.6;
    this.label.scale.multiplyScalar(1.15);
    this.label.material.depthTest = false;
    this.label.renderOrder = 8;
    this.root.add(this.label);
    this.stars = new THREE.Group();
    const gold = new THREE.MeshBasicMaterial({ color: "#FFD84A" }), star = PhFigure.star(libs);
    for (let k = 0; k < 4; k++) {
      const one = new THREE.Mesh(star, gold);
      one.position.set(Math.cos(k * Math.PI / 2) * 0.55, 0, Math.sin(k * Math.PI / 2) * 0.55);
      this.stars.add(one);
    }
    this.stars.position.y = 2.05;
    this.stars.visible = false;
    this.root.add(this.stars);
  }

  private static star(libs: ThreeLibs): Three<"ShapeGeometry"> {
    const shape = new libs.THREE.Shape();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 0.07 : 0.17, a = k * Math.PI / 5;
      if (k) shape.lineTo(Math.sin(a) * r, Math.cos(a) * r); else shape.moveTo(Math.sin(a) * r, Math.cos(a) * r);
    }
    return new libs.THREE.ShapeGeometry(shape).rotateX(-0.7);
  }

  swing(now: number): void {
    this.swingUntil = now + PhFigure.SWING;
    this.animator.play("Idle_A");
    this.animator.play("Melee_2H_Attack_Chop", { once: true, speed: 2.3 });
  }

  ground(on: boolean): void { this.shade.visible = on; }

  update(pose: PhPose, now: number, dt: number, stunned: boolean): void {
    this.root.position.set(pose.x, 0, pose.z);
    this.body.rotation.y = pose.yaw;
    if (now >= this.swingUntil) this.animator.play(stunned ? "Hit_B" : pose.still ? "Idle_A" : "Running_A", { speed: stunned ? 0.6 : 1.15 });
    this.animator.update(dt);
    this.stars.visible = stunned;
    this.stars.rotation.y = now * 4;
  }
}

class PhPopUp {
  static readonly SECONDS = 2.6;
  static readonly SIZE = 1.35;
  static readonly HEIGHT = 2;
  static readonly DELAY = 0.16;
  private at = -10;
  private x = 0;
  private z = 0;

  constructor(private readonly figure: PhFigure) { figure.root.visible = false; }

  start(x: number, z: number, now: number): void { this.at = now; this.x = x; this.z = z; }

  update(now: number, dt: number): void {
    const age = now - this.at, shown = age >= PhPopUp.DELAY && age < PhPopUp.SECONDS;
    this.figure.root.visible = shown;
    if (!shown) return;
    const k = age - PhPopUp.DELAY, rise = Math.min(1, k / 0.35), fade = Math.max(0, Math.min(1, (PhPopUp.SECONDS - age) / 0.25));
    this.figure.ground(false);
    this.figure.update({ x: this.x, z: this.z, yaw: 0, still: true }, now, dt, false);
    this.figure.root.position.y = PhPopUp.HEIGHT * rise * (2 - rise) + Math.sin(k * 5) * 0.08;
    this.figure.root.scale.setScalar(Math.max(0.01, fade * PhPopUp.SIZE));
  }
}

class PhStarLights {
  static readonly POOL = 5;
  static readonly HEIGHT = 1.15;
  static readonly SPARKS = 4;
  readonly group: Three<"Group">;
  shown = false;
  private readonly stars: Three<"Mesh">[] = [];
  private readonly halos: Three<"Mesh">[] = [];
  private readonly sparks: Three<"Sprite">[] = [];

  constructor(private readonly libs: ThreeLibs) {
    const THREE = libs.THREE, gold = new THREE.MeshLambertMaterial({ color: "#FFD23A", emissive: "#C98A00" }), body = this.solid();
    const halo = new THREE.MeshBasicMaterial({ map: this.burst(false), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#FFC84A" }), plate = new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2);
    const flare = new THREE.SpriteMaterial({ map: this.burst(true), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    this.group = new THREE.Group();
    for (let k = 0; k < PhStarLights.POOL; k++) {
      this.stars.push(new THREE.Mesh(body, gold));
      this.halos.push(new THREE.Mesh(plate, halo));
      this.halos[k].renderOrder = 2;
    }
    for (let k = 0; k < PhStarLights.SPARKS; k++) { this.sparks.push(new THREE.Sprite(flare)); this.sparks[k].renderOrder = 7; }
    this.group.add(...this.stars, ...this.halos, ...this.sparks);
    this.clear();
  }

  private solid(): Three<"ExtrudeGeometry"> {
    const THREE = this.libs.THREE, shape = new THREE.Shape();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 0.25 : 0.55, a = k * Math.PI / 5;
      if (k) shape.lineTo(Math.sin(a) * r, Math.cos(a) * r); else shape.moveTo(Math.sin(a) * r, Math.cos(a) * r);
    }
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 1, curveSegments: 1 });
    geometry.translate(0, 0, -0.08);
    return geometry;
  }

  private burst(rays: boolean): Three<"CanvasTexture"> {
    const canvas = document.createElement("canvas"), c = canvas.getContext("2d") as CanvasRenderingContext2D;
    canvas.width = canvas.height = 128;
    const fade = c.createRadialGradient(64, 64, 2, 64, 64, rays ? 34 : 62);
    fade.addColorStop(0, "rgba(255, 244, 196, " + (rays ? 1 : 0.7) + ")");
    fade.addColorStop(0.4, "rgba(255, 214, 90, .36)");
    fade.addColorStop(1, "rgba(255, 190, 40, 0)");
    c.fillStyle = fade;
    c.fillRect(0, 0, 128, 128);
    if (rays) {
      c.fillStyle = "#FFF6D0";
      c.beginPath();
      for (let k = 0; k < 8; k++) { const r = k % 2 ? 7 : 62, a = k * Math.PI / 4; c.lineTo(64 + Math.sin(a) * r, 64 + Math.cos(a) * r); }
      c.fill();
    }
    const texture = new this.libs.THREE.CanvasTexture(canvas);
    texture.colorSpace = this.libs.THREE.SRGBColorSpace;
    return texture;
  }

  clear(): void { [...this.stars, ...this.halos, ...this.sparks].forEach((one) => { one.visible = false; }); }

  update(match: PhMatch, time: number, now: number): void {
    this.stars.forEach((mesh, k) => {
      const star = this.shown ? match.stars[k] : undefined;
      mesh.visible = this.halos[k].visible = !!star;
      if (!star) return;
      mesh.position.set(star.x, PhStarLights.HEIGHT + Math.sin(now * 2.4 + star.n) * 0.12, star.z);
      mesh.rotation.set(-0.35, Math.sin(now * 1.6 + star.n) * 0.7, 0);
      this.halos[k].position.set(star.x, 0.07, star.z);
    });
    const fresh = match.sparks.slice(-PhStarLights.SPARKS);
    this.sparks.forEach((sprite, k) => {
      const spark = fresh[k], age = spark ? time - spark.t : -1;
      sprite.visible = age >= 0 && age < PhBalance.SPARK_SECONDS;
      if (!sprite.visible) return;
      const size = 3.2 * (0.72 + Math.sin(age * 7) * 0.28) * Math.min(1, age * 6 + 0.2, (PhBalance.SPARK_SECONDS - age) * 3);
      sprite.position.set(spark.x, 1.1, spark.z);
      sprite.scale.setScalar(Math.max(0.01, size));
    });
  }
}

class PhMarkers {
  static readonly HOLD_PARTS = 48;
  readonly group: Three<"Group">;
  private readonly ring: Three<"Mesh">;
  private readonly self: Three<"Mesh">;
  private readonly track: Three<"Mesh">;
  private readonly filled: Three<"Mesh">;

  constructor(libs: ThreeLibs) {
    const THREE = libs.THREE;
    this.group = new THREE.Group();
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#FF8A2B", transparent: true, opacity: 0.95, depthWrite: false }));
    this.ring.renderOrder = 3;
    this.self = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.44, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: "#7CFFB2", depthTest: false, transparent: true }));
    this.self.renderOrder = 9;
    const circle = new THREE.RingGeometry(0.78, 1.02, PhMarkers.HOLD_PARTS, 1, Math.PI / 2, -Math.PI * 2).rotateX(-Math.PI / 2);
    this.track = new THREE.Mesh(circle, new THREE.MeshBasicMaterial({ color: "#1D1233", transparent: true, opacity: 0.6, depthTest: false, side: THREE.DoubleSide }));
    this.filled = new THREE.Mesh(circle.clone(), new THREE.MeshBasicMaterial({ color: "#FFE14A", transparent: true, depthTest: false, side: THREE.DoubleSide }));
    this.track.renderOrder = 5;
    this.filled.renderOrder = 6;
    this.group.add(this.ring, this.self, this.track, this.filled);
    this.clear();
  }

  target(body: PhBody | null, now: number): void {
    this.ring.visible = !!body;
    if (!body) return;
    const box = body.solid.box, pulse = 1 + Math.sin(now * 9) * 0.04;
    this.ring.position.set(body.pose.x, 0.06, body.pose.z);
    this.ring.scale.set(((box.x1 - box.x0) * 0.66 + 0.25) * pulse, 1, ((box.z1 - box.z0) * 0.66 + 0.25) * pulse);
  }

  mine(pose: PhPose | null, height: number, now: number): void {
    this.self.visible = !!pose;
    if (pose) this.self.position.set(pose.x, height + 0.45 + Math.sin(now * 4) * 0.06, pose.z);
  }

  hold(hold: PhHold | null): void {
    this.track.visible = this.filled.visible = !!hold;
    if (!hold) return;
    this.track.position.set(hold.star.x, 0.08, hold.star.z);
    this.filled.position.copy(this.track.position);
    this.filled.geometry.setDrawRange(0, Math.round(hold.progress * PhMarkers.HOLD_PARTS) * 6);
  }

  clear(): void { this.ring.visible = this.self.visible = this.track.visible = this.filled.visible = false; }
}

class PhCameraRig {
  static readonly FOV = 40;
  static readonly PITCH = 1.05;
  static readonly DISTANCE: Readonly<Record<PhRole, number>> = { hunter: 26, hider: 31 };
  readonly camera: Three<"PerspectiveCamera">;
  private x = 0;
  private z = 0;
  private shakeLeft = 0;
  private role: PhRole = "hunter";
  private stretch = 1;

  constructor(libs: ThreeLibs) { this.camera = new libs.THREE.PerspectiveCamera(PhCameraRig.FOV, 1, 1, 160); }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.stretch = Math.max(1, Math.min(1.5, 1.45 / aspect));
    this.camera.updateProjectionMatrix();
  }

  private get distance(): number { return PhCameraRig.DISTANCE[this.role] * this.stretch; }
  watch(role: PhRole): void { this.role = role; }

  shake(seconds: number): void { this.shakeLeft = Math.max(this.shakeLeft, seconds); }
  snap(x: number, z: number): void { this.x = x; this.z = z; }

  follow(x: number, z: number, dt: number): void {
    const k = Math.min(1, dt * 9);
    this.x += (x - this.x) * k;
    this.z += (z - this.z) * k;
    this.shakeLeft = Math.max(0, this.shakeLeft - dt);
    const wobble = this.shakeLeft * 0.9, cx = Math.max(-PhMansion.HALF_X + 7, Math.min(PhMansion.HALF_X - 7, this.x)), cz = Math.max(-PhMansion.HALF_Z + 6, Math.min(PhMansion.HALF_Z, this.z));
    this.camera.position.set(cx + Math.sin(this.shakeLeft * 90) * wobble, Math.sin(PhCameraRig.PITCH) * this.distance, cz + Math.cos(PhCameraRig.PITCH) * this.distance + Math.cos(this.shakeLeft * 76) * wobble);
    this.camera.lookAt(cx, 0.4, cz);
  }

  overview(dt: number): void {
    const wide = Math.max(PhMansion.HALF_X / this.camera.aspect, PhMansion.HALF_Z) / Math.tan(PhCameraRig.FOV * Math.PI / 360) + 5, k = Math.min(1, dt * 4), at = this.camera.position;
    at.set(at.x - at.x * k, at.y + (wide * 0.95 - at.y) * k, at.z + (wide * 0.36 - at.z) * k);
    this.camera.lookAt(at.x, 0, at.z - wide * 0.36);
  }

  orbit(seconds: number): void {
    const a = Math.sin(seconds * 0.06) * 0.9, r = 30;
    this.camera.position.set(Math.sin(a) * r, 20, Math.cos(a) * r);
    this.camera.lookAt(0, 0, -1);
  }
}

interface PhWorldAssets { library: PhModelLibrary; factory: CharacterModelFactory; clips: Map<string, Three<"AnimationClip">> }

class PhWorldView {
  static readonly HUNTER_COLORS: readonly string[] = ["#FFD27A", "#8FE3FF"];
  static readonly SPLINTER: readonly string[] = ["#C98B55", "#8B5A3A", "#F2C48A", "#7A5C9E"];
  static readonly SPARK: readonly string[] = ["#FFE27A", "#FFB33A", "#FFFFFF"];
  static readonly SMOKE: readonly string[] = ["#E8DCFF", "#C3A8F2", "#FFFFFF"];
  static readonly HOP = 0.13;
  readonly rig: PhCameraRig;
  readonly particles: PhParticles;
  readonly markers: PhMarkers;
  readonly stars: PhStarLights;
  playing = false;
  private readonly scene: Three<"Scene">;
  private readonly mansionView: PhMansionView;
  private readonly fleet: PhPropFleet;
  private readonly sightMap: PhSightMap;
  private readonly renderer: Three<"WebGLRenderer">;
  private readonly labels: RkLabelFactory;
  private readonly governor: QualityGovernorHandle | null;
  private pixelRatio: number;
  private hunters: PhFigure[] = [];
  private readonly popUps = new Map<number, PhPopUp>();
  private actors: Three<"Group">;
  private shown = new Float32Array(0);

  constructor(private readonly libs: ThreeLibs, canvas: HTMLCanvasElement, touch: boolean, private readonly assets: PhWorldAssets, mansion: PhMansion) {
    const THREE = libs.THREE;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !touch, powerPreference: "high-performance" });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.info.autoReset = false;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#17153A");
    const moon = new THREE.DirectionalLight("#FFE2C4", 1.9);
    moon.position.set(-14, 30, 16);
    this.scene.add(new THREE.HemisphereLight("#CFC4FF", "#5C4784", 2), moon, moon.target);
    this.rig = new PhCameraRig(libs);
    this.labels = new RkLabelFactory(libs);
    this.sightMap = new PhSightMap(libs);
    this.mansionView = new PhMansionView(libs, assets.library, this.sightMap, mansion);
    this.fleet = new PhPropFleet(libs, assets.library, this.sightMap);
    this.particles = new PhParticles(libs);
    this.markers = new PhMarkers(libs);
    this.stars = new PhStarLights(libs);
    this.actors = new THREE.Group();
    this.scene.add(this.mansionView.group, this.fleet.group, this.particles.mesh, this.markers.group, this.stars.group, this.actors);
    const steps = [() => this.lowerPixelRatio(), () => this.lowerPixelRatio()];
    this.governor = window.QualityGovernor ? window.QualityGovernor({ steps, storageKey: "prophide_quality_v1", isPlaying: () => this.playing, slowSec: 0.022, slowLimit: 90 }) : null;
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

  private resize(): void {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    this.renderer.setSize(w, h, false);
    this.rig.resize(w / h);
  }

  clear(): void {
    this.scene.remove(this.actors);
    this.actors = new this.libs.THREE.Group();
    this.scene.add(this.actors);
    this.hunters = [];
    this.popUps.clear();
    this.markers.clear();
    this.stars.clear();
    this.shown = new Float32Array(0);
  }

  cast(match: PhMatch, looks: readonly CharacterLook[]): void {
    this.clear();
    match.seats.forEach((seat) => {
      const armed = seat.role === "hunter", figure = new PhFigure(this.libs, this.assets.factory, this.assets.library, this.assets.clips, this.labels, looks[seat.index], seat.record.nick, armed ? PhWorldView.HUNTER_COLORS[seat.index] : "#FFFFFF", armed);
      this.actors.add(figure.root);
      if (armed) this.hunters[seat.index] = figure;
      else this.popUps.set(seat.index, new PhPopUp(figure));
    });
    if (this.governor) this.governor.restore();
  }

  warm(): void {
    const hidden: Three<"Object3D">[] = [];
    this.fleet.begin();
    PhKinds.LIST.forEach((_, kind) => this.fleet.put(kind, { x: kind - 13, z: 0, yaw: 0, still: true }, 1, 0, 0));
    this.fleet.flush();
    this.scene.traverse((node) => { if (!node.visible) { hidden.push(node); node.visible = true; } });
    this.sightMap.render(this.renderer);
    this.renderer.render(this.scene, this.rig.camera);
    hidden.forEach((node) => { node.visible = false; });
  }

  hunter(index: number): PhFigure | null { return this.hunters[index] || null; }

  reveal(match: PhMatch, mySeat: number): void {
    match.seats.forEach((seat) => {
      if (seat.role !== "hider" || !seat.alive) return;
      const body = match.bodies[seat.body], label = this.labels.create(seat.record.nick, seat.index === mySeat ? "#7CFFB2" : "#FFD84A");
      label.material.depthTest = false;
      label.renderOrder = 8;
      label.scale.multiplyScalar(2.3);
      label.position.set(body.pose.x, PhKinds.LIST[body.kind].h + 1.2, body.pose.z);
      this.actors.add(label);
      this.particles.burst(body.pose.x, 1, body.pose.z, 10, PhWorldView.SPARK, 4, 0.18, 0.8, true);
    });
  }

  burst(seat: number, x: number, z: number, now: number): void {
    this.particles.burst(x, 0.3, z, 28, PhWorldView.SPLINTER, 4.6, 0.32, 1.1, true);
    this.particles.burst(x, 0.8, z, 8, PhWorldView.SPARK, 5, 0.14, 0.5, true);
    const pop = this.popUps.get(seat);
    if (pop) pop.start(x, z, now);
  }

  clang(x: number, z: number): void { this.particles.burst(x, 1, z, 14, PhWorldView.SPARK, 4, 0.13, 0.5, true); }
  puff(x: number, z: number): void { this.particles.burst(x, 0.2, z, 16, PhWorldView.SMOKE, 2.2, 0.4, 0.45, false); }

  draw(match: PhMatch, eye: PhEye | null, time: number, now: number, dt: number): void {
    this.sightMap.lit(eye ? eye.glow : 1);
    if (eye) this.sightMap.trace(match.sight, eye);
    this.mansionView.update(time);
    this.props(match, eye, time, now, dt);
    this.hunters.forEach((figure, index) => {
      const pose = match.hunterPose(index);
      figure.root.visible = !eye || eye.glow > 0 || (Math.abs(pose.x - eye.x) + Math.abs(pose.z - eye.z) < 0.01) || match.sight.seesPoint(eye, eye.self, eye.radius, pose.x, pose.z);
      figure.update(pose, now, dt, time < match.seats[index].stunUntil);
    });
    this.popUps.forEach((pop) => pop.update(now, dt));
    this.stars.update(match, time, now);
    this.particles.update(dt);
    this.renderer.info.reset();
    if (eye) this.sightMap.render(this.renderer);
    this.renderer.render(this.scene, this.rig.camera);
    if (this.governor) this.governor.update(dt);
  }

  private props(match: PhMatch, eye: PhEye | null, time: number, now: number, dt: number): void {
    if (this.shown.length !== match.bodies.length) this.shown = new Float32Array(match.bodies.length);
    this.fleet.begin();
    for (const body of match.bodies) {
      const seen = !body.gone && (!eye || eye.glow > 0 || body.id === eye.self || match.sight.sees(eye, eye.self, eye.radius, { id: body.id, box: body.solid.box })), step = dt / PhBalance.SIGHT_FADE;
      const show = body.gone ? 0 : Math.max(0, Math.min(1, this.shown[body.id] + (seen ? step : -step)));
      this.shown[body.id] = show;
      if (show <= 0) continue;
      const shaken = (time - body.shakenAt) / PhBalance.SHAKE_SECONDS, rattle = shaken >= 0 && shaken < 1 ? Math.sin(shaken * 40) * 0.14 * (1 - shaken) : 0;
      if (body.pose.still) this.fleet.put(body.kind, body.pose, show, 0, rattle);
      else this.fleet.put(body.kind, body.pose, show, Math.abs(Math.sin(now * 11)) * PhWorldView.HOP, Math.sin(now * 11) * 0.06);
    }
    this.fleet.flush();
  }
}
