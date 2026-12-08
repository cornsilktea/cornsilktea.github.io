type ChessMapSide = "front" | "back" | "left" | "right";

interface ChessMapCell {
  readonly col: number;
  readonly row: number;
  readonly x: number;
  readonly z: number;
  readonly d: number;
  readonly side: ChessMapSide;
}

interface ChessMapProp {
  readonly model: string;
  readonly scale?: number;
  readonly lift?: number;
  readonly turn?: number;
}

class ChessMapNoise {
  static at(col: number, row: number, salt: number): number {
    const v = Math.sin(col * 127.1 + row * 311.7 + salt * 74.7) * 43758.5453;
    return v - Math.floor(v);
  }

  static pick<T>(list: readonly T[], col: number, row: number, salt: number): T {
    return list[Math.floor(ChessMapNoise.at(col, row, salt) * list.length) % list.length];
  }
}

abstract class ChessMapRegion {
  readonly land: boolean = true;
  protected abstract readonly density: number;
  protected abstract readonly props: readonly string[];
  protected readonly scale: number = 1;

  decorate(cell: ChessMapCell, landmarks: ChessMapLandmarks): ChessMapProp | null {
    const special = this.landmark(cell, landmarks);
    if (special) return special;
    if (ChessMapNoise.at(cell.col, cell.row, 1) > this.density) return null;
    return { model: ChessMapNoise.pick(this.props, cell.col, cell.row, 2), scale: this.scale * (0.9 + ChessMapNoise.at(cell.col, cell.row, 3) * 0.2) };
  }

  protected landmark(_cell: ChessMapCell, _landmarks: ChessMapLandmarks): ChessMapProp | null {
    return null;
  }
}

class ChessWalkRegion extends ChessMapRegion {
  protected readonly density = 0;
  protected readonly props: readonly string[] = [];
}

class ChessGladeRegion extends ChessMapRegion {
  protected readonly density = 0.32;
  protected readonly props: readonly string[] = ["tree_single_A", "tree_single_B", "rock_single_A", "rock_single_C", "tree_single_A", "trees_A_medium"];
}

class ChessForestRegion extends ChessMapRegion {
  protected readonly density = 0.88;
  protected readonly props: readonly string[] = ["trees_A_large", "trees_B_large", "trees_A_medium", "trees_B_medium", "hills_A_trees", "hills_C_trees", "trees_A_large"];
}

class ChessHighlandRegion extends ChessMapRegion {
  protected readonly density = 0.92;
  protected readonly props: readonly string[] = ["mountain_A_grass_trees", "mountain_B_grass", "mountain_C_grass_trees", "hills_B", "mountain_A_grass_trees", "trees_A_large"];
  protected readonly scale = 1.15;
}

abstract class ChessCampRegion extends ChessMapRegion {
  protected readonly density = 0.36;
}

class ChessBlueCampRegion extends ChessCampRegion {
  protected readonly props: readonly string[] = ["tent", "haybale", "barrel", "crate_A_big", "weaponrack", "target", "sack", "flag_blue", "fence_wood_straight"];
}

class ChessRedCampRegion extends ChessCampRegion {
  protected readonly props: readonly string[] = ["tent", "barrel", "crate_A_big", "weaponrack", "sack", "flag_red", "flag_red", "fence_wood_straight"];
}

abstract class ChessTownRegion extends ChessMapRegion {
  protected readonly density = 0.72;
  protected abstract readonly castle: string;

  protected landmark(cell: ChessMapCell, landmarks: ChessMapLandmarks): ChessMapProp | null {
    if (!landmarks.claim(this.castle, cell)) return null;
    return { model: this.castle, scale: 1.25, turn: cell.side === "back" ? 0 : Math.PI };
  }
}

class ChessBlueTownRegion extends ChessTownRegion {
  protected readonly castle = "building_castle_blue";
  protected readonly props: readonly string[] = ["building_home_A_blue", "building_home_B_blue", "building_windmill_blue", "building_well_blue", "building_home_A_blue", "building_watchtower_blue", "building_church_blue", "trees_A_medium"];
}

class ChessRedTownRegion extends ChessTownRegion {
  protected readonly castle = "building_castle_red";
  protected readonly props: readonly string[] = ["building_home_A_red", "building_home_B_red", "building_windmill_red", "building_tower_A_red", "building_barracks_red", "building_watchtower_red", "trees_B_medium"];
}

class ChessLakeRegion extends ChessMapRegion {
  readonly land = false;
  protected readonly density: number = 0.14;
  protected readonly props: readonly string[] = ["waterlily_A", "waterplant_B", "waterlily_A"];

  protected landmark(cell: ChessMapCell, landmarks: ChessMapLandmarks): ChessMapProp | null {
    if (!landmarks.claim("ship_blue_full", cell)) return null;
    return { model: "ship_blue_full", turn: 0.7, lift: -0.1 };
  }
}

class ChessSeaRegion extends ChessLakeRegion {
  protected readonly density = 0;
}

class ChessMapLandmarks {
  private readonly spots: Record<string, { col: number; row: number }> = {};

  constructor(cells: readonly ChessMapCell[], targets: Record<string, { x: number; z: number; within: (cell: ChessMapCell) => boolean }>) {
    for (const [model, target] of Object.entries(targets)) {
      let best: ChessMapCell | null = null, bestGap = Infinity;
      for (const cell of cells) {
        if (!target.within(cell)) continue;
        const gap = Math.hypot(cell.x - target.x, cell.z - target.z);
        if (gap < bestGap) { bestGap = gap; best = cell; }
      }
      if (best) this.spots[model] = { col: best.col, row: best.row };
    }
  }

  claim(model: string, cell: ChessMapCell): boolean {
    const spot = this.spots[model];
    return !!spot && spot.col === cell.col && spot.row === cell.row;
  }
}

class ChessMapZoning {
  static readonly WALK = 1.2;
  static readonly BENCH_CLEAR = 2;
  static readonly CAMP = 2.3;
  static readonly TOWN = 4.4;
  static readonly GLADE = 2.2;
  static readonly FOREST = 4.6;
  static readonly LAKE = 3.3;
  static readonly COAST = 7;
  static readonly COAST_JITTER = 1.4;

  private readonly walk = new ChessWalkRegion();
  private readonly glade = new ChessGladeRegion();
  private readonly forest = new ChessForestRegion();
  private readonly highland = new ChessHighlandRegion();
  private readonly blueCamp = new ChessBlueCampRegion();
  private readonly redCamp = new ChessRedCampRegion();
  private readonly blueTown = new ChessBlueTownRegion();
  private readonly redTown = new ChessRedTownRegion();
  private readonly lake = new ChessLakeRegion();
  private readonly sea = new ChessSeaRegion();
  private readonly bySide: Record<ChessMapSide, (d: number) => ChessMapRegion> = {
    front: (d) => d < ChessMapZoning.CAMP ? this.blueCamp : d < ChessMapZoning.TOWN ? this.blueTown : this.forest,
    back: (d) => d < ChessMapZoning.CAMP ? this.redCamp : d < ChessMapZoning.TOWN ? this.redTown : this.highland,
    left: (d) => d < ChessMapZoning.GLADE ? this.glade : this.forest,
    right: (d) => d < ChessMapZoning.GLADE ? this.glade : d < ChessMapZoning.FOREST ? this.forest : this.highland
  };

  region(cell: ChessMapCell): ChessMapRegion {
    const Z = ChessMapZoning, jitter = ChessMapNoise.at(cell.col, cell.row, 7) * Z.COAST_JITTER;
    if (cell.d < Z.WALK || (cell.side === "front" && cell.d < Z.BENCH_CLEAR)) return this.walk;
    if (cell.d > Z.COAST + jitter) return this.sea;
    if (cell.side === "left" && cell.d > Z.LAKE + jitter * 0.6) return this.lake;
    return this.bySide[cell.side](cell.d);
  }
}

class ChessMeshMerger {
  private readonly parts: { geometry: Three<"BufferGeometry">; matrix: Three<"Matrix4"> }[] = [];

  constructor(private readonly THREE: ThreeModule) {}

  add(geometry: Three<"BufferGeometry">, matrix: Three<"Matrix4">): void {
    this.parts.push({ geometry, matrix: matrix.clone() });
  }

  build() {
    const THREE = this.THREE, pieces = this.parts.map((part) => part.geometry.clone().applyMatrix4(part.matrix));
    const vertexTotal = pieces.reduce((sum, g) => sum + g.getAttribute("position").count, 0);
    const indexTotal = pieces.reduce((sum, g) => sum + (g.index ? g.index.count : g.getAttribute("position").count), 0);
    const position = new Float32Array(vertexTotal * 3), normal = new Float32Array(vertexTotal * 3), uv = new Float32Array(vertexTotal * 2), index = new Uint32Array(indexTotal);
    let vertexAt = 0, indexAt = 0;
    for (const g of pieces) {
      const pos = g.getAttribute("position") as Three<"BufferAttribute">, nor = g.getAttribute("normal") as Three<"BufferAttribute"> | undefined, tex = g.getAttribute("uv") as Three<"BufferAttribute"> | undefined;
      for (let i = 0; i < pos.count; i++) {
        const v = vertexAt + i;
        position.set([pos.getX(i), pos.getY(i), pos.getZ(i)], v * 3);
        if (nor) normal.set([nor.getX(i), nor.getY(i), nor.getZ(i)], v * 3);
        if (tex) uv.set([tex.getX(i), tex.getY(i)], v * 2);
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) index[indexAt + i] = g.index.getX(i) + vertexAt;
      else for (let i = 0; i < pos.count; i++) index[indexAt + i] = i + vertexAt;
      indexAt += g.index ? g.index.count : pos.count;
      vertexAt += pos.count;
      g.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.BufferAttribute(position, 3));
    merged.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    merged.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    merged.setIndex(new THREE.BufferAttribute(index, 1));
    merged.computeBoundingSphere();
    return merged;
  }
}

class ChessArenaMap {
  static readonly MODELS: readonly string[] = [
    "tree_single_A", "tree_single_B", "rock_single_A", "rock_single_C", "trees_A_large", "trees_B_large", "trees_A_medium", "trees_B_medium",
    "hills_A_trees", "hills_C_trees", "hills_B", "mountain_A_grass_trees", "mountain_B_grass", "mountain_C_grass_trees",
    "tent", "haybale", "barrel", "crate_A_big", "weaponrack", "target", "sack", "flag_blue", "flag_red", "fence_wood_straight",
    "building_castle_blue", "building_home_A_blue", "building_home_B_blue", "building_windmill_blue", "building_well_blue", "building_watchtower_blue", "building_church_blue",
    "building_castle_red", "building_home_A_red", "building_home_B_red", "building_windmill_red", "building_tower_A_red", "building_barracks_red", "building_watchtower_red",
    "waterlily_A", "waterplant_B", "ship_blue_full"
  ];
  static readonly REACH_COLS = 10;
  static readonly REACH_ROWS = 9;
  static readonly SEA_COLOR = 0x5BB4D2;
  static readonly SEA_RADIUS = 3200;
  static readonly WATER_DROP = 0.32;
  static readonly LAND_TINT = 0xAFC6A2;
  static readonly CLOUDS: readonly { x: number; z: number; y: number; k: number }[] = [
    { x: -2.5, z: -9.5, y: 4.2, k: 2.4 }, { x: 4.5, z: -10.5, y: 5, k: 1.8 }, { x: -9, z: -4, y: 4.6, k: 1.6 }, { x: 10, z: 1, y: 4.4, k: 2 }, { x: 0.5, z: -13, y: 6, k: 2.6 }
  ];

  private readonly zoning = new ChessMapZoning();

  constructor(private readonly THREE: ThreeModule, private readonly models: Record<string, Three<"Group">>) {}

  build(scene: Three<"Scene">): void {
    const THREE = this.THREE, cells = this.cells();
    const landmarks = new ChessMapLandmarks(cells, this.landmarkTargets());
    const mergers: Record<ChessMapSide, ChessMeshMerger> = { front: new ChessMeshMerger(THREE), back: new ChessMeshMerger(THREE), left: new ChessMeshMerger(THREE), right: new ChessMeshMerger(THREE) }, C = ChessBoardGeometry.CELL, tileScale = C / 2, land = -ChessBoardView.TILE_SCALE;
    const grass = this.meshOf("hex_grass"), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const material = new THREE.MeshLambertMaterial({ map: (grass.material as Three<"MeshStandardMaterial">).map, color: ChessArenaMap.LAND_TINT });
    for (const cell of cells) {
      const region = this.zoning.region(cell), merger = mergers[cell.side];
      if (region.land) merger.add(grass.geometry as Three<"BufferGeometry">, matrix.compose(new THREE.Vector3(cell.x, land, cell.z), turn.identity(), new THREE.Vector3().setScalar(tileScale)));
      const prop = region.decorate(cell, landmarks);
      if (!prop) continue;
      const base = region.land ? land : land - tileScale * ChessArenaMap.WATER_DROP;
      const angle = prop.turn ?? Math.floor(ChessMapNoise.at(cell.col, cell.row, 5) * 6) * Math.PI / 3;
      const size = tileScale * (prop.scale ?? 1);
      this.addModel(merger, prop.model, matrix.compose(new THREE.Vector3(cell.x, base + (prop.lift ?? 0) * tileScale, cell.z), turn.setFromAxisAngle(up, angle), new THREE.Vector3().setScalar(size)));
    }
    for (let cell = 0; cell < ChessHex.CELLS; cell++) {
      const spot = ChessBoardGeometry.spot(cell);
      mergers.front.add(grass.geometry as Three<"BufferGeometry">, matrix.compose(new THREE.Vector3(spot.x, land, spot.z), turn.identity(), new THREE.Vector3().setScalar(tileScale)));
    }
    for (const cloud of ChessArenaMap.CLOUDS) {
      this.addModel(mergers.back, "cloud_big", matrix.compose(new THREE.Vector3(cloud.x * C, cloud.y * C, cloud.z * C), turn.identity(), new THREE.Vector3().setScalar(tileScale * cloud.k)));
    }
    for (const merger of Object.values(mergers)) {
      const terrain = new THREE.Mesh(merger.build(), material);
      terrain.receiveShadow = true;
      terrain.matrixAutoUpdate = false;
      scene.add(terrain);
    }
    const sea = new THREE.Mesh(new THREE.CircleGeometry(ChessArenaMap.SEA_RADIUS, 48), new THREE.MeshLambertMaterial({ color: ChessArenaMap.SEA_COLOR }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = land - tileScale * ChessArenaMap.WATER_DROP;
    sea.updateMatrix();
    sea.matrixAutoUpdate = false;
    sea.receiveShadow = true;
    scene.add(sea);
  }

  private landmarkTargets(): Record<string, { x: number; z: number; within: (cell: ChessMapCell) => boolean }> {
    const C = ChessBoardGeometry.CELL, Z = ChessMapZoning;
    const inTown = (side: ChessMapSide) => (cell: ChessMapCell): boolean => cell.side === side && cell.d >= Z.CAMP && cell.d < Z.TOWN;
    return {
      building_castle_red: { x: 0, z: -7 * C, within: inTown("back") },
      building_castle_blue: { x: 0, z: 7 * C, within: inTown("front") },
      ship_blue_full: { x: -9 * C, z: 0.5 * C, within: (cell) => cell.side === "left" && !this.zoning.region(cell).land }
    };
  }

  private cells(): ChessMapCell[] {
    const out: ChessMapCell[] = [], A = ChessArenaMap, G = ChessBoardGeometry, C = G.CELL;
    const spanX = G.MID_X * C, spanZ = G.MID_Y * C;
    for (let row = -A.REACH_ROWS; row < ChessHex.ROWS + A.REACH_ROWS; row++) {
      for (let col = -A.REACH_COLS; col < ChessHex.COLS + A.REACH_COLS; col++) {
        if (row >= 0 && row < ChessHex.ROWS && col >= 0 && col < ChessHex.COLS) continue;
        const x = (col + 0.5 * (row & 1) - G.MID_X) * C, z = (G.MID_Y - row * 0.8660254) * C;
        const dx = Math.max(0, Math.abs(x) - spanX), dz = Math.max(0, Math.abs(z) - spanZ);
        const side: ChessMapSide = dz > dx ? (z > 0 ? "front" : "back") : (x < 0 ? "left" : "right");
        out.push({ col, row, x, z, d: Math.hypot(dx, dz) / C, side });
      }
    }
    return out;
  }

  private addModel(merger: ChessMeshMerger, name: string, place: Three<"Matrix4">): void {
    const root = this.models[name];
    if (!root) throw new Error("지도 모델 없음: " + name);
    root.updateMatrixWorld(true);
    const local = new this.THREE.Matrix4();
    root.traverse((node) => {
      const mesh = node as Three<"Mesh">;
      if (mesh.isMesh) merger.add(mesh.geometry as Three<"BufferGeometry">, local.multiplyMatrices(place, mesh.matrixWorld));
    });
  }

  private meshOf(name: string): Three<"Mesh"> {
    const root = this.models[name];
    let found: Three<"Mesh"> | null = null;
    root?.traverse((node) => {
      const mesh = node as Three<"Mesh">;
      if (!found && mesh.isMesh) found = mesh;
    });
    if (!found) throw new Error("지도 모델 없음: " + name);
    return found;
  }
}
