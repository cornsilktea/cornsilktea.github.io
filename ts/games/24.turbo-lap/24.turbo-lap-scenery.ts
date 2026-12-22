type TurboGeometry = import("three").BufferGeometry;

interface TurboTreeKind {
  trunk: TurboGeometry;
  foliage: TurboGeometry;
  distant: TurboGeometry;
  barkMaterial: Three<"Material">;
  leafMaterial: Three<"Material">;
  distantMaterial: Three<"Material">;
  nearM?: number;
  ownShade?: boolean;
}

interface TurboTreeSpot {
  kind: number;
  matrix: Three<"Matrix4">;
  tint: Three<"Color">;
  x: number;
  y: number;
  z: number;
}

class TurboTreeBatch {
  readonly mesh: Three<"InstancedMesh">;
  private filled = 0;

  constructor(three: ThreeModule, geometry: TurboGeometry, material: Three<"Material">, capacity: number, private readonly tinted: boolean) {
    this.mesh = new three.InstancedMesh(geometry, material, Math.max(1, capacity));
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(three.DynamicDrawUsage);
    if (tinted) {
      this.mesh.setColorAt(0, new three.Color(1, 1, 1));
      this.mesh.instanceColor!.setUsage(three.DynamicDrawUsage);
    }
    this.mesh.count = 0;
  }

  begin(): void { this.filled = 0; }

  add(tree: TurboTreeSpot): void {
    tree.matrix.toArray(this.mesh.instanceMatrix.array, this.filled * 16);
    if (this.tinted) tree.tint.toArray(this.mesh.instanceColor!.array, this.filled * 3);
    this.filled++;
  }

  finish(): void {
    this.mesh.count = this.filled;
    this.upload(this.mesh.instanceMatrix, this.filled * 16);
    if (this.tinted) this.upload(this.mesh.instanceColor!, this.filled * 3);
  }

  private upload(attribute: Three<"InstancedBufferAttribute">, length: number): void {
    if (!length) return;
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, length);
    attribute.needsUpdate = true;
  }
}

class TurboForest {
  static readonly NEAR_M = 70;
  static readonly FAR_M = 900;
  static readonly SHADOW_M = 62;
  static readonly TREE_RADIUS_M = 12;
  static readonly REFRESH_FRAMES = 5;
  static readonly VIEW_MARGIN_RAD = 0.22;

  readonly shadowCasters: Three<"InstancedMesh">[] = [];
  private readonly batches: Array<{ trunk: TurboTreeBatch; foliage: TurboTreeBatch; distant: TurboTreeBatch; shadow: TurboTreeBatch }>;
  private readonly heading: Three<"Vector3">;
  private wait = 0;

  constructor(three: ThreeModule, group: Three<"Object3D">, private readonly kinds: TurboTreeKind[], private readonly trees: TurboTreeSpot[]) {
    this.heading = new three.Vector3();
    this.batches = kinds.map((kind, index) => {
      const count = trees.filter(tree => tree.kind === index).length;
      const batch = {
        trunk: new TurboTreeBatch(three, kind.trunk, kind.barkMaterial, count, false),
        foliage: new TurboTreeBatch(three, kind.foliage, kind.leafMaterial, count, true),
        distant: new TurboTreeBatch(three, kind.distant, kind.distantMaterial, count, true),
        shadow: new TurboTreeBatch(three, kind.distant, kind.distantMaterial, count, false)
      };
      if (!count) return batch;
      batch.trunk.mesh.receiveShadow = true; batch.foliage.mesh.receiveShadow = !kind.ownShade;
      batch.shadow.mesh.castShadow = true;
      [batch.trunk, batch.foliage, batch.distant, batch.shadow].forEach(part => group.add(part.mesh));
      this.shadowCasters.push(batch.shadow.mesh);
      return batch;
    });
  }

  refreshSoon(): void { this.wait = 0; }

  update(camera: Three<"PerspectiveCamera">, focusX: number, focusZ: number): void {
    if (this.wait-- > 0) return;
    this.wait = TurboForest.REFRESH_FRAMES - 1;
    this.batches.forEach(batch => Object.values(batch).forEach(part => part.begin()));
    camera.getWorldDirection(this.heading);
    const facing = Math.atan2(this.heading.x, this.heading.z), eye = camera.position;
    const halfView = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + TurboForest.VIEW_MARGIN_RAD;
    this.trees.forEach(tree => {
      const batch = this.batches[tree.kind], dx = tree.x - eye.x, dz = tree.z - eye.z, distance = Math.hypot(dx, dz);
      if (Math.hypot(tree.x - focusX, tree.z - focusZ) < TurboForest.SHADOW_M) batch.shadow.add(tree);
      if (distance > TurboForest.FAR_M || !TurboForest.inView(dx, dz, distance, facing, halfView)) return;
      if (distance > (this.kinds[tree.kind].nearM || TurboForest.NEAR_M)) { batch.distant.add(tree); return; }
      batch.trunk.add(tree); batch.foliage.add(tree);
    });
    this.batches.forEach(batch => Object.values(batch).forEach(part => part.finish()));
  }

  private static inView(dx: number, dz: number, distance: number, facing: number, halfView: number): boolean {
    if (distance < TurboForest.TREE_RADIUS_M * 2) return true;
    let turn = Math.atan2(dx, dz) - facing;
    if (turn > Math.PI) turn -= 2 * Math.PI; else if (turn < -Math.PI) turn += 2 * Math.PI;
    return Math.abs(turn) < halfView + Math.asin(TurboForest.TREE_RADIUS_M / distance);
  }
}

class TurboStaticMerger {
  static readonly CELL_M = 220;
  static readonly MAX_RADIUS_M = 130;
  static readonly PROBE_SECONDS = [1, 47];

  constructor(private readonly three: ThreeModule, private readonly mergeGeometries: (geometries: TurboGeometry[]) => TurboGeometry | null) {}

  merge(group: Three<"Object3D">, animations: Array<(seconds: number) => void>, keepApart: ReadonlySet<Three<"Object3D">>): void {
    const moving = this.movingObjects(group, animations), buckets = new Map<string, Three<"Mesh">[]>();
    group.updateMatrixWorld(true);
    group.traverse(object => {
      if (!(object instanceof this.three.Mesh) || !this.mergeable(object, moving, keepApart)) return;
      const key = this.bucketKey(object);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key)!.push(object);
    });
    buckets.forEach(meshes => { if (meshes.length > 1) this.join(group, meshes); });
  }

  private movingObjects(group: Three<"Object3D">, animations: Array<(seconds: number) => void>): Set<Three<"Object3D">> {
    const places = TurboStaticMerger.PROBE_SECONDS.map(seconds => {
      animations.forEach(animate => animate(seconds));
      group.updateMatrixWorld(true);
      const seen = new Map<Three<"Object3D">, string>();
      group.traverse(object => seen.set(object, object.matrixWorld.elements.join()));
      return seen;
    });
    const moving = new Set<Three<"Object3D">>();
    places[0].forEach((place, object) => { if (places[1].get(object) !== place) moving.add(object); });
    return moving;
  }

  private mergeable(mesh: Three<"Mesh">, moving: Set<Three<"Object3D">>, keepApart: ReadonlySet<Three<"Object3D">>): boolean {
    if (mesh instanceof this.three.InstancedMesh || moving.has(mesh) || keepApart.has(mesh)) return false;
    if (Array.isArray(mesh.material) || mesh.material.transparent || mesh.renderOrder || !mesh.visible || !mesh.frustumCulled || mesh.children.length) return false;
    if (mesh.matrixWorld.determinant() <= 0) return false;
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    return mesh.geometry.boundingSphere!.radius * mesh.matrixWorld.getMaxScaleOnAxis() < TurboStaticMerger.MAX_RADIUS_M;
  }

  private bucketKey(mesh: Three<"Mesh">): string {
    const center = mesh.geometry.boundingSphere!.center.clone().applyMatrix4(mesh.matrixWorld), cell = [center.x, center.z].map(value => Math.floor(value / TurboStaticMerger.CELL_M));
    return [(mesh.material as Three<"Material">).uuid, mesh.castShadow, mesh.receiveShadow, Object.keys(mesh.geometry.attributes).sort().join("+"), ...cell].join("|");
  }

  private join(group: Three<"Object3D">, meshes: Three<"Mesh">[]): void {
    const geometries = meshes.map(mesh => {
      const flat = mesh.geometry.index ? mesh.geometry.clone() : this.indexed(mesh.geometry.clone());
      flat.morphAttributes = {};
      return flat.applyMatrix4(mesh.matrixWorld);
    });
    const merged = this.mergeGeometries(geometries);
    if (!merged) return;
    const joined = new this.three.Mesh(merged, meshes[0].material);
    joined.castShadow = meshes[0].castShadow; joined.receiveShadow = meshes[0].receiveShadow;
    meshes.forEach(mesh => mesh.removeFromParent());
    group.add(joined);
  }

  private indexed(geometry: TurboGeometry): TurboGeometry {
    return geometry.setIndex(Array.from({ length: geometry.attributes.position.count }, (_, index) => index));
  }
}

abstract class TurboMatte {
  static readonly SHINY_FROM = 0.35;
  static readonly GLOSSY_BELOW = 0.2;
  private readonly swapped = new Map<Three<"Material">, Three<"Material">>();

  constructor(private readonly three: ThreeModule, private readonly keep: ReadonlySet<Three<"Material">> = new Set()) {}

  protected abstract readonly name: string;

  protected abstract light(shader: { fragmentShader: string; uniforms: Record<string, unknown> }): void;

  apply(group: Three<"Object3D">): void {
    group.traverse(object => {
      const mesh = object as Three<"Mesh">;
      if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(material => this.matteOf(material)) : this.matteOf(mesh.material);
    });
  }

  private matteOf(material: Three<"Material">): Three<"Material"> {
    const source = material as Three<"MeshStandardMaterial">;
    if (this.keep.has(material) || !source.isMeshStandardMaterial || source.metalness > TurboMatte.SHINY_FROM || source.roughness < TurboMatte.GLOSSY_BELOW) return material;
    let matte = this.swapped.get(material);
    if (!matte) this.swapped.set(material, matte = this.convert(source));
    return matte;
  }

  private convert(source: Three<"MeshStandardMaterial">): Three<"MeshLambertMaterial"> {
    const matte = new this.three.MeshLambertMaterial({
      color: source.color, map: source.map,
      emissive: source.emissive, emissiveMap: source.emissiveMap, emissiveIntensity: source.emissiveIntensity,
      side: source.side, vertexColors: source.vertexColors, transparent: source.transparent, opacity: source.opacity, alphaTest: source.alphaTest, depthWrite: source.depthWrite
    });
    matte.alphaMap = source.alphaMap; matte.normalMap = source.normalMap; matte.normalScale.copy(source.normalScale); matte.normalMapType = source.normalMapType;
    matte.onBeforeCompile = (shader, renderer) => {
      source.onBeforeCompile(shader, renderer);
      this.light(shader);
    };
    matte.customProgramCacheKey = () => source.customProgramCacheKey() + this.name;
    return matte;
  }
}

class TurboNightMatte extends TurboMatte {
  static readonly SKY_LIGHT = [0.3, 0.33, 0.38];
  static readonly GROUND_LIGHT = [0.1, 0.1, 0.09];
  static readonly MOON_SHEEN = [0.013, 0.013, 0.018];
  protected readonly name = "night";

  protected light(shader: { fragmentShader: string }): void {
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_begin>",
      "#include <lights_fragment_begin>\n\tirradiance += mix(vec3(" + TurboNightMatte.GROUND_LIGHT + "), vec3(" + TurboNightMatte.SKY_LIGHT + "), 0.5 + 0.5 * dot(normal, viewMatrix[1].xyz));\n\tfloat moonGrazing = 1.0 - abs(dot(normal, geometryViewDir));\n\ttotalEmissiveRadiance += vec3(" + TurboNightMatte.MOON_SHEEN + ") * moonGrazing * moonGrazing;");
  }
}
