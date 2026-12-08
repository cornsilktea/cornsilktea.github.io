"use strict";
class ChessMapNoise {
    static at(col, row, salt) {
        const v = Math.sin(col * 127.1 + row * 311.7 + salt * 74.7) * 43758.5453;
        return v - Math.floor(v);
    }
    static pick(list, col, row, salt) {
        return list[Math.floor(ChessMapNoise.at(col, row, salt) * list.length) % list.length];
    }
}
class ChessMapRegion {
    constructor() {
        this.land = true;
        this.scale = 1;
    }
    decorate(cell, landmarks) {
        const special = this.landmark(cell, landmarks);
        if (special)
            return special;
        if (ChessMapNoise.at(cell.col, cell.row, 1) > this.density)
            return null;
        return { model: ChessMapNoise.pick(this.props, cell.col, cell.row, 2), scale: this.scale * (0.9 + ChessMapNoise.at(cell.col, cell.row, 3) * 0.2) };
    }
    landmark(_cell, _landmarks) {
        return null;
    }
}
class ChessWalkRegion extends ChessMapRegion {
    constructor() {
        super(...arguments);
        this.density = 0;
        this.props = [];
    }
}
class ChessGladeRegion extends ChessMapRegion {
    constructor() {
        super(...arguments);
        this.density = 0.32;
        this.props = ["tree_single_A", "tree_single_B", "rock_single_A", "rock_single_C", "tree_single_A", "trees_A_medium"];
    }
}
class ChessForestRegion extends ChessMapRegion {
    constructor() {
        super(...arguments);
        this.density = 0.88;
        this.props = ["trees_A_large", "trees_B_large", "trees_A_medium", "trees_B_medium", "hills_A_trees", "hills_C_trees", "trees_A_large"];
    }
}
class ChessHighlandRegion extends ChessMapRegion {
    constructor() {
        super(...arguments);
        this.density = 0.92;
        this.props = ["mountain_A_grass_trees", "mountain_B_grass", "mountain_C_grass_trees", "hills_B", "mountain_A_grass_trees", "trees_A_large"];
        this.scale = 1.15;
    }
}
class ChessCampRegion extends ChessMapRegion {
    constructor() {
        super(...arguments);
        this.density = 0.36;
    }
}
class ChessBlueCampRegion extends ChessCampRegion {
    constructor() {
        super(...arguments);
        this.props = ["tent", "haybale", "barrel", "crate_A_big", "weaponrack", "target", "sack", "flag_blue", "fence_wood_straight"];
    }
}
class ChessRedCampRegion extends ChessCampRegion {
    constructor() {
        super(...arguments);
        this.props = ["tent", "barrel", "crate_A_big", "weaponrack", "sack", "flag_red", "flag_red", "fence_wood_straight"];
    }
}
class ChessTownRegion extends ChessMapRegion {
    constructor() {
        super(...arguments);
        this.density = 0.72;
    }
    landmark(cell, landmarks) {
        if (!landmarks.claim(this.castle, cell))
            return null;
        return { model: this.castle, scale: 1.25, turn: cell.side === "back" ? 0 : Math.PI };
    }
}
class ChessBlueTownRegion extends ChessTownRegion {
    constructor() {
        super(...arguments);
        this.castle = "building_castle_blue";
        this.props = ["building_home_A_blue", "building_home_B_blue", "building_windmill_blue", "building_well_blue", "building_home_A_blue", "building_watchtower_blue", "building_church_blue", "trees_A_medium"];
    }
}
class ChessRedTownRegion extends ChessTownRegion {
    constructor() {
        super(...arguments);
        this.castle = "building_castle_red";
        this.props = ["building_home_A_red", "building_home_B_red", "building_windmill_red", "building_tower_A_red", "building_barracks_red", "building_watchtower_red", "trees_B_medium"];
    }
}
class ChessLakeRegion extends ChessMapRegion {
    constructor() {
        super(...arguments);
        this.land = false;
        this.density = 0.14;
        this.props = ["waterlily_A", "waterplant_B", "waterlily_A"];
    }
    landmark(cell, landmarks) {
        if (!landmarks.claim("ship_blue_full", cell))
            return null;
        return { model: "ship_blue_full", turn: 0.7, lift: -0.1 };
    }
}
class ChessSeaRegion extends ChessLakeRegion {
    constructor() {
        super(...arguments);
        this.density = 0;
    }
}
class ChessMapLandmarks {
    constructor(cells, targets) {
        this.spots = {};
        for (const [model, target] of Object.entries(targets)) {
            let best = null, bestGap = Infinity;
            for (const cell of cells) {
                if (!target.within(cell))
                    continue;
                const gap = Math.hypot(cell.x - target.x, cell.z - target.z);
                if (gap < bestGap) {
                    bestGap = gap;
                    best = cell;
                }
            }
            if (best)
                this.spots[model] = { col: best.col, row: best.row };
        }
    }
    claim(model, cell) {
        const spot = this.spots[model];
        return !!spot && spot.col === cell.col && spot.row === cell.row;
    }
}
class ChessMapZoning {
    constructor() {
        this.walk = new ChessWalkRegion();
        this.glade = new ChessGladeRegion();
        this.forest = new ChessForestRegion();
        this.highland = new ChessHighlandRegion();
        this.blueCamp = new ChessBlueCampRegion();
        this.redCamp = new ChessRedCampRegion();
        this.blueTown = new ChessBlueTownRegion();
        this.redTown = new ChessRedTownRegion();
        this.lake = new ChessLakeRegion();
        this.sea = new ChessSeaRegion();
        this.bySide = {
            front: (d) => d < ChessMapZoning.CAMP ? this.blueCamp : d < ChessMapZoning.TOWN ? this.blueTown : this.forest,
            back: (d) => d < ChessMapZoning.CAMP ? this.redCamp : d < ChessMapZoning.TOWN ? this.redTown : this.highland,
            left: (d) => d < ChessMapZoning.GLADE ? this.glade : this.forest,
            right: (d) => d < ChessMapZoning.GLADE ? this.glade : d < ChessMapZoning.FOREST ? this.forest : this.highland
        };
    }
    region(cell) {
        const Z = ChessMapZoning, jitter = ChessMapNoise.at(cell.col, cell.row, 7) * Z.COAST_JITTER;
        if (cell.d < Z.WALK || (cell.side === "front" && cell.d < Z.BENCH_CLEAR))
            return this.walk;
        if (cell.d > Z.COAST + jitter)
            return this.sea;
        if (cell.side === "left" && cell.d > Z.LAKE + jitter * 0.6)
            return this.lake;
        return this.bySide[cell.side](cell.d);
    }
}
ChessMapZoning.WALK = 1.2;
ChessMapZoning.BENCH_CLEAR = 2;
ChessMapZoning.CAMP = 2.3;
ChessMapZoning.TOWN = 4.4;
ChessMapZoning.GLADE = 2.2;
ChessMapZoning.FOREST = 4.6;
ChessMapZoning.LAKE = 3.3;
ChessMapZoning.COAST = 7;
ChessMapZoning.COAST_JITTER = 1.4;
class ChessMeshMerger {
    constructor(THREE) {
        this.THREE = THREE;
        this.parts = [];
    }
    add(geometry, matrix) {
        this.parts.push({ geometry, matrix: matrix.clone() });
    }
    build() {
        const THREE = this.THREE, pieces = this.parts.map((part) => part.geometry.clone().applyMatrix4(part.matrix));
        const vertexTotal = pieces.reduce((sum, g) => sum + g.getAttribute("position").count, 0);
        const indexTotal = pieces.reduce((sum, g) => sum + (g.index ? g.index.count : g.getAttribute("position").count), 0);
        const position = new Float32Array(vertexTotal * 3), normal = new Float32Array(vertexTotal * 3), uv = new Float32Array(vertexTotal * 2), index = new Uint32Array(indexTotal);
        let vertexAt = 0, indexAt = 0;
        for (const g of pieces) {
            const pos = g.getAttribute("position"), nor = g.getAttribute("normal"), tex = g.getAttribute("uv");
            for (let i = 0; i < pos.count; i++) {
                const v = vertexAt + i;
                position.set([pos.getX(i), pos.getY(i), pos.getZ(i)], v * 3);
                if (nor)
                    normal.set([nor.getX(i), nor.getY(i), nor.getZ(i)], v * 3);
                if (tex)
                    uv.set([tex.getX(i), tex.getY(i)], v * 2);
            }
            if (g.index)
                for (let i = 0; i < g.index.count; i++)
                    index[indexAt + i] = g.index.getX(i) + vertexAt;
            else
                for (let i = 0; i < pos.count; i++)
                    index[indexAt + i] = i + vertexAt;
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
    constructor(THREE, models) {
        this.THREE = THREE;
        this.models = models;
        this.zoning = new ChessMapZoning();
    }
    build(scene) {
        const THREE = this.THREE, cells = this.cells();
        const landmarks = new ChessMapLandmarks(cells, this.landmarkTargets());
        const mergers = { front: new ChessMeshMerger(THREE), back: new ChessMeshMerger(THREE), left: new ChessMeshMerger(THREE), right: new ChessMeshMerger(THREE) }, C = ChessBoardGeometry.CELL, tileScale = C / 2, land = -ChessBoardView.TILE_SCALE;
        const grass = this.meshOf("hex_grass"), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
        const material = new THREE.MeshLambertMaterial({ map: grass.material.map, color: ChessArenaMap.LAND_TINT });
        for (const cell of cells) {
            const region = this.zoning.region(cell), merger = mergers[cell.side];
            if (region.land)
                merger.add(grass.geometry, matrix.compose(new THREE.Vector3(cell.x, land, cell.z), turn.identity(), new THREE.Vector3().setScalar(tileScale)));
            const prop = region.decorate(cell, landmarks);
            if (!prop)
                continue;
            const base = region.land ? land : land - tileScale * ChessArenaMap.WATER_DROP;
            const angle = prop.turn ?? Math.floor(ChessMapNoise.at(cell.col, cell.row, 5) * 6) * Math.PI / 3;
            const size = tileScale * (prop.scale ?? 1);
            this.addModel(merger, prop.model, matrix.compose(new THREE.Vector3(cell.x, base + (prop.lift ?? 0) * tileScale, cell.z), turn.setFromAxisAngle(up, angle), new THREE.Vector3().setScalar(size)));
        }
        for (let cell = 0; cell < ChessHex.CELLS; cell++) {
            const spot = ChessBoardGeometry.spot(cell);
            mergers.front.add(grass.geometry, matrix.compose(new THREE.Vector3(spot.x, land, spot.z), turn.identity(), new THREE.Vector3().setScalar(tileScale)));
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
    landmarkTargets() {
        const C = ChessBoardGeometry.CELL, Z = ChessMapZoning;
        const inTown = (side) => (cell) => cell.side === side && cell.d >= Z.CAMP && cell.d < Z.TOWN;
        return {
            building_castle_red: { x: 0, z: -7 * C, within: inTown("back") },
            building_castle_blue: { x: 0, z: 7 * C, within: inTown("front") },
            ship_blue_full: { x: -9 * C, z: 0.5 * C, within: (cell) => cell.side === "left" && !this.zoning.region(cell).land }
        };
    }
    cells() {
        const out = [], A = ChessArenaMap, G = ChessBoardGeometry, C = G.CELL;
        const spanX = G.MID_X * C, spanZ = G.MID_Y * C;
        for (let row = -A.REACH_ROWS; row < ChessHex.ROWS + A.REACH_ROWS; row++) {
            for (let col = -A.REACH_COLS; col < ChessHex.COLS + A.REACH_COLS; col++) {
                if (row >= 0 && row < ChessHex.ROWS && col >= 0 && col < ChessHex.COLS)
                    continue;
                const x = (col + 0.5 * (row & 1) - G.MID_X) * C, z = (G.MID_Y - row * 0.8660254) * C;
                const dx = Math.max(0, Math.abs(x) - spanX), dz = Math.max(0, Math.abs(z) - spanZ);
                const side = dz > dx ? (z > 0 ? "front" : "back") : (x < 0 ? "left" : "right");
                out.push({ col, row, x, z, d: Math.hypot(dx, dz) / C, side });
            }
        }
        return out;
    }
    addModel(merger, name, place) {
        const root = this.models[name];
        if (!root)
            throw new Error("지도 모델 없음: " + name);
        root.updateMatrixWorld(true);
        const local = new this.THREE.Matrix4();
        root.traverse((node) => {
            const mesh = node;
            if (mesh.isMesh)
                merger.add(mesh.geometry, local.multiplyMatrices(place, mesh.matrixWorld));
        });
    }
    meshOf(name) {
        const root = this.models[name];
        let found = null;
        root?.traverse((node) => {
            const mesh = node;
            if (!found && mesh.isMesh)
                found = mesh;
        });
        if (!found)
            throw new Error("지도 모델 없음: " + name);
        return found;
    }
}
ChessArenaMap.MODELS = [
    "tree_single_A", "tree_single_B", "rock_single_A", "rock_single_C", "trees_A_large", "trees_B_large", "trees_A_medium", "trees_B_medium",
    "hills_A_trees", "hills_C_trees", "hills_B", "mountain_A_grass_trees", "mountain_B_grass", "mountain_C_grass_trees",
    "tent", "haybale", "barrel", "crate_A_big", "weaponrack", "target", "sack", "flag_blue", "flag_red", "fence_wood_straight",
    "building_castle_blue", "building_home_A_blue", "building_home_B_blue", "building_windmill_blue", "building_well_blue", "building_watchtower_blue", "building_church_blue",
    "building_castle_red", "building_home_A_red", "building_home_B_red", "building_windmill_red", "building_tower_A_red", "building_barracks_red", "building_watchtower_red",
    "waterlily_A", "waterplant_B", "ship_blue_full"
];
ChessArenaMap.REACH_COLS = 10;
ChessArenaMap.REACH_ROWS = 9;
ChessArenaMap.SEA_COLOR = 0x5BB4D2;
ChessArenaMap.SEA_RADIUS = 3200;
ChessArenaMap.WATER_DROP = 0.32;
ChessArenaMap.LAND_TINT = 0xAFC6A2;
ChessArenaMap.CLOUDS = [
    { x: -2.5, z: -9.5, y: 4.2, k: 2.4 }, { x: 4.5, z: -10.5, y: 5, k: 1.8 }, { x: -9, z: -4, y: 4.6, k: 1.6 }, { x: 10, z: 1, y: 4.4, k: 2 }, { x: 0.5, z: -13, y: 6, k: 2.6 }
];
