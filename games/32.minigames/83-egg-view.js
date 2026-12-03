"use strict";
class EggScrambleAssets {
    constructor(libs) {
        this.libs = libs;
        this.parts = new Map();
        this.loading = null;
    }
    load() {
        if (!this.loading)
            this.loading = this.loadAll();
        return this.loading;
    }
    partsOf(file, exceptNode = "") {
        return (this.parts.get(file) || []).filter((part) => (part.geometry.userData.node || "") !== exceptNode);
    }
    partOfNode(file, node) {
        return (this.parts.get(file) || []).find((part) => part.geometry.userData.node === node) || null;
    }
    async loadAll() {
        const loader = new this.libs.GLTFLoader();
        await Promise.all(EggScrambleAssets.FILES.map((file) => loader.loadAsync(EggScrambleAssets.DIRECTORY + file)
            .then((gltf) => this.parts.set(file, this.extract(gltf.scene)))
            .catch(() => undefined)));
    }
    extract(root) {
        const THREE = this.libs.THREE;
        const found = [];
        root.updateMatrixWorld(true);
        root.traverse((node) => {
            const mesh = node;
            if (!mesh.isMesh)
                return;
            const original = mesh.material;
            const material = new THREE.MeshLambertMaterial(original && original.map ? { map: original.map } : { color: original ? original.color : 0xffffff });
            mesh.geometry.userData.node = mesh.name || (mesh.parent ? mesh.parent.name : "");
            found.push({ geometry: mesh.geometry, material, matrix: mesh.matrixWorld.clone() });
        });
        return found;
    }
}
EggScrambleAssets.DIRECTORY = "assets/kaykit/farm/";
EggScrambleAssets.TILE = "hex_grass.gltf";
EggScrambleAssets.DIRT = "building_dirt.gltf";
EggScrambleAssets.GRAIN = "building_grain.gltf";
EggScrambleAssets.FENCE = "fence_wood_straight.gltf";
EggScrambleAssets.HAY = "haybale.gltf";
EggScrambleAssets.HOUSE = "building_home_A_red.gltf";
EggScrambleAssets.WINDMILL = "building_windmill_red.gltf";
EggScrambleAssets.FAN_NODE = "building_windmill_top_fan_red";
EggScrambleAssets.FILES = [
    EggScrambleAssets.TILE, EggScrambleAssets.DIRT, EggScrambleAssets.GRAIN, EggScrambleAssets.FENCE, EggScrambleAssets.HAY,
    EggScrambleAssets.HOUSE, EggScrambleAssets.WINDMILL
];
class EggScrambleLook {
}
EggScrambleLook.TILE_SCALE = EggScrambleRules.TILE_RADIUS * Math.sqrt(3) / 2;
EggScrambleLook.BACKGROUND = 0xBFE3EE;
EggScrambleLook.CLIFF = 0x6B4A2E;
EggScrambleLook.CLIFF_DEPTH = 5;
EggScrambleLook.STRAW = 0xD8AE5A;
EggScrambleLook.STRAW_DARK = 0x9A7433;
EggScrambleLook.WHITE_EGG = 0xFFF6E6;
EggScrambleLook.BROWN_EGG = 0xD9A066;
EggScrambleLook.GOLD = 0xFFC529;
EggScrambleLook.GOLD_GLOW = 0x5A3C00;
EggScrambleLook.SHIELD = 0x66E0FF;
EggScrambleLook.MINE = "#FFD54A";
EggScrambleLook.EGG_SIZE = EggScrambleRules.EGG_RADIUS * 1.6;
EggScrambleLook.EGG_STRETCH = 1.3;
EggScrambleLook.EGG_REST_Y = EggScrambleLook.EGG_SIZE * 1.3;
EggScrambleLook.DROP_ARC = 1.4;
EggScrambleLook.CARRY_HEIGHT = 2.75;
EggScrambleLook.NEST_RADIUS = 1.55;
EggScrambleLook.NEST_HEIGHT = 0.22;
EggScrambleLook.PILE_SPACING = 0.82;
EggScrambleLook.PILE_LAYERS = [1.45, 1.0, 0.5, 0.1];
EggScrambleLook.PILE_RISE = 0.6;
EggScrambleLook.PILE_OUTER_START = 2.2;
EggScrambleLook.LABEL_HEIGHT = 5;
EggScrambleLook.RUNNER_LABEL_HEIGHT = 3.75;
EggScrambleLook.HAY_SCALE = 4;
EggScrambleLook.HOUSE_SCALE = 3.2;
EggScrambleLook.WINDMILL_SCALE = 2.8;
EggScrambleLook.FAN_SPEED = 0.9;
EggScrambleLook.DIRT_SQUASH = 0.25;
EggScrambleLook.GRAIN_SQUASH = 0.08;
EggScrambleLook.MARK_INNER = EggScrambleRules.TILE_RADIUS - 0.42;
EggScrambleLook.MARK_OUTER = EggScrambleRules.TILE_RADIUS - 0.08;
EggScrambleLook.EGG_CAPACITY = 160;
class EggScrambleScene {
    constructor(libs) {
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
    constructor(libs, camera, env) {
        this.camera = camera;
        this.env = env;
        this.orbit = 0;
        this.fittedAspect = 0;
        this.fittedDistance = 50;
        const THREE = libs.THREE;
        const grid = new EggScrambleHexGrid(EggScrambleRules.RINGS, EggScrambleRules.TILE_RADIUS);
        const reach = EggScrambleRules.TILE_RADIUS + EggScrambleCamera.EDGE_ALLOWANCE;
        this.corners = [];
        grid.all().filter((tile) => EggScrambleHexGrid.ringOf(tile) === EggScrambleRules.RINGS).forEach((tile) => {
            const center = grid.centerOf(tile);
            for (let index = 0; index < 6; index++) {
                const angle = Math.PI / 6 + index / 6 * Math.PI * 2;
                this.corners.push(new THREE.Vector3(center.x + Math.cos(angle) * reach, 0, center.z + Math.sin(angle) * reach));
            }
        });
        for (let side = 0; side < 6; side++) {
            const center = grid.centerOf(grid.cornerTile(side));
            this.corners.push(new THREE.Vector3(center.x, EggScrambleLook.LABEL_HEIGHT + EggScrambleCamera.BOARD_ALLOWANCE, center.z));
        }
        this.probe = new THREE.Vector3();
    }
    place() {
        const size = this.env.viewport();
        if (size.width <= 0 || size.height <= 0)
            return;
        const aspect = size.width / size.height;
        if (Math.abs(aspect - this.fittedAspect) > 0.001)
            this.fit(aspect);
        this.aim(this.fittedDistance);
    }
    showcase(dt) {
        this.orbit += dt * EggScrambleCamera.ORBIT_SPEED;
        this.camera.position.set(Math.sin(this.orbit) * EggScrambleCamera.ORBIT_RADIUS, EggScrambleCamera.ORBIT_HEIGHT, Math.cos(this.orbit) * EggScrambleCamera.ORBIT_RADIUS);
        this.camera.lookAt(0, 0, 0);
    }
    fit(aspect) {
        this.fittedAspect = aspect;
        this.camera.aspect = aspect;
        this.camera.updateProjectionMatrix();
        let near = 10, far = 140;
        for (let round = 0; round < 24; round++) {
            const middle = (near + far) / 2;
            if (this.fits(middle))
                far = middle;
            else
                near = middle;
        }
        this.fittedDistance = far;
    }
    fits(distance) {
        this.aim(distance);
        this.camera.updateMatrixWorld(true);
        return this.corners.every((corner) => {
            this.probe.copy(corner).project(this.camera);
            return Math.abs(this.probe.x) <= EggScrambleCamera.MARGIN && Math.abs(this.probe.y) <= EggScrambleCamera.MARGIN;
        });
    }
    aim(distance) {
        this.camera.position.set(0, Math.sin(EggScrambleCamera.TILT) * distance, Math.cos(EggScrambleCamera.TILT) * distance);
        this.camera.lookAt(0, 0, 0);
    }
}
EggScrambleCamera.TILT = 0.95;
EggScrambleCamera.MARGIN = 0.97;
EggScrambleCamera.EDGE_ALLOWANCE = 0.15;
EggScrambleCamera.BOARD_ALLOWANCE = 0.7;
EggScrambleCamera.ORBIT_RADIUS = 34;
EggScrambleCamera.ORBIT_HEIGHT = 22;
EggScrambleCamera.ORBIT_SPEED = 0.1;
class EggScrambleInstances {
    constructor(libs, world) {
        this.libs = libs;
        this.world = world;
        this.meshes = [];
        this.placer = new libs.THREE.Object3D();
    }
    add(parts, placements) {
        if (placements.length === 0)
            return [];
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
    matrixOf(placement, local) {
        this.placer.position.set(placement.x, placement.y, placement.z);
        this.placer.rotation.set(0, placement.yaw, 0);
        this.placer.scale.set(placement.scale, placement.scale * (placement.squash === undefined ? 1 : placement.squash), placement.scale);
        this.placer.updateMatrix();
        return this.placer.matrix.multiply(local);
    }
    dispose() {
        this.meshes.forEach((mesh) => {
            this.world.remove(mesh);
            mesh.dispose();
        });
        this.meshes.length = 0;
    }
}
class EggScrambleWindmillFans {
    constructor(libs, instances, part, placements) {
        this.instances = instances;
        this.part = part;
        this.placements = placements;
        this.angle = 0;
        this.meshes = part ? instances.add([part], placements) : [];
        this.meshes.forEach((mesh) => { mesh.frustumCulled = false; });
        this.spin = new libs.THREE.Matrix4();
        this.local = new libs.THREE.Matrix4();
    }
    update(dt) {
        const part = this.part;
        if (!part || this.meshes.length === 0)
            return;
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
    constructor(libs, assets, world, match) {
        this.libs = libs;
        this.assets = assets;
        this.match = match;
        this.instances = new EggScrambleInstances(libs, world);
        this.cliffGeometry = new libs.THREE.BoxGeometry(0.4, EggScrambleLook.CLIFF_DEPTH, EggScrambleRules.TILE_RADIUS + 0.05);
        this.cliffMaterial = new libs.THREE.MeshLambertMaterial({ color: EggScrambleLook.CLIFF });
        this.buildGround();
        this.buildEdges();
        this.buildObstacles();
        this.buildDecor();
        this.fans = new EggScrambleWindmillFans(libs, this.instances, assets.partOfNode(EggScrambleAssets.WINDMILL, EggScrambleAssets.FAN_NODE), this.decorPlacements("windmill", EggScrambleLook.WINDMILL_SCALE));
    }
    update(dt) {
        this.fans.update(dt);
    }
    dispose() {
        this.instances.dispose();
        this.cliffGeometry.dispose();
        this.cliffMaterial.dispose();
    }
    grid() {
        return this.match.grid;
    }
    tilePlacement(tile, y) {
        const center = this.grid().centerOf(tile);
        return { x: center.x, y, z: center.z, yaw: 0, scale: EggScrambleLook.TILE_SCALE };
    }
    isDirt(tile) {
        const ring = EggScrambleHexGrid.ringOf(tile);
        const onLane = [0, 1, 2, 3, 4, 5].some((side) => [1, 2, 3, 4].some((step) => EggScrambleHexGrid.same(tile, EggScrambleHexGrid.ringTile(step, side, 0))));
        return ring <= 1 || onLane;
    }
    isField(tile) {
        return EggScrambleHexGrid.ringOf(tile) === EggScrambleRules.RINGS - 1 && [0, 1, 2, 3, 4, 5].some((side) => EggScrambleHexGrid.same(tile, EggScrambleHexGrid.ringTile(EggScrambleRules.RINGS - 1, side, 2)));
    }
    buildGround() {
        const grid = this.grid();
        this.instances.add(this.assets.partsOf(EggScrambleAssets.TILE), grid.all().map((tile) => this.tilePlacement(tile, 0)).concat(this.decorTiles().map((tile) => this.tilePlacement(tile, 0))));
        const free = grid.all().filter((tile) => !grid.isBlocked(tile));
        this.instances.add(this.assets.partsOf(EggScrambleAssets.DIRT), free.filter((tile) => this.isDirt(tile)).map((tile) => ({ ...this.tilePlacement(tile, 0.005), squash: EggScrambleLook.DIRT_SQUASH })));
        this.instances.add(this.assets.partsOf(EggScrambleAssets.GRAIN), free.filter((tile) => this.isField(tile)).map((tile) => ({ ...this.tilePlacement(tile, 0), squash: EggScrambleLook.GRAIN_SQUASH })));
    }
    decorTiles() {
        return EggScrambleMapView.DECOR.map((entry) => EggScrambleHexGrid.ringTile(EggScrambleRules.RINGS + 1, entry.side, entry.step));
    }
    isDecor(tile) {
        return this.decorTiles().some((candidate) => EggScrambleHexGrid.same(candidate, tile));
    }
    buildEdges() {
        const grid = this.grid();
        const fences = [];
        const cliffs = [];
        grid.all().forEach((tile) => {
            const center = grid.centerOf(tile);
            EggScrambleHexGrid.DIRECTIONS.forEach((direction, index) => {
                const next = { q: tile.q + direction.q, r: tile.r + direction.r };
                if (grid.contains(next))
                    return;
                const normal = grid.directionVector(index);
                const yaw = Math.atan2(normal.z, -normal.x);
                fences.push({ x: center.x, y: 0, z: center.z, yaw, scale: EggScrambleLook.TILE_SCALE });
                cliffs.push(this.cliffAt(center, normal, yaw));
            });
        });
        this.decorTiles().forEach((tile) => {
            const center = grid.centerOf(tile);
            EggScrambleHexGrid.DIRECTIONS.forEach((direction, index) => {
                const next = { q: tile.q + direction.q, r: tile.r + direction.r };
                if (grid.contains(next) || this.isDecor(next))
                    return;
                const normal = grid.directionVector(index);
                cliffs.push(this.cliffAt(center, normal, Math.atan2(normal.z, -normal.x)));
            });
        });
        this.instances.add(this.assets.partsOf(EggScrambleAssets.FENCE), fences);
        const identity = new this.libs.THREE.Matrix4();
        this.instances.add([{ geometry: this.cliffGeometry, material: this.cliffMaterial, matrix: identity }], cliffs);
    }
    cliffAt(center, normal, yaw) {
        const edge = this.grid().inradius + 0.2;
        return { x: center.x + normal.x * edge, y: -EggScrambleLook.CLIFF_DEPTH / 2 - 0.1, z: center.z + normal.z * edge, yaw, scale: 1 };
    }
    decorPlacements(kind, scale) {
        return EggScrambleMapView.DECOR.filter((entry) => entry.kind === kind).map((entry) => {
            const center = this.grid().centerOf(EggScrambleHexGrid.ringTile(EggScrambleRules.RINGS + 1, entry.side, entry.step));
            return { x: center.x, y: 0, z: center.z, yaw: Math.atan2(-center.x, -center.z), scale };
        });
    }
    buildDecor() {
        this.instances.add(this.assets.partsOf(EggScrambleAssets.HOUSE), this.decorPlacements("house", EggScrambleLook.HOUSE_SCALE));
        this.instances.add(this.assets.partsOf(EggScrambleAssets.WINDMILL, EggScrambleAssets.FAN_NODE), this.decorPlacements("windmill", EggScrambleLook.WINDMILL_SCALE));
    }
    obstaclePlacements(kind, scale) {
        return this.match.obstacles.ofKind(kind).map((obstacle) => ({ x: obstacle.x, y: 0, z: obstacle.z, yaw: Math.atan2(-obstacle.x, -obstacle.z), scale }));
    }
    buildObstacles() {
        const hay = [];
        this.obstaclePlacements("hay", EggScrambleLook.HAY_SCALE).forEach((base) => {
            const cos = Math.cos(base.yaw), sin = Math.sin(base.yaw);
            EggScrambleMapView.HAY_STACK.forEach((offset) => hay.push({
                x: base.x + offset.x * cos + offset.z * sin, y: offset.y, z: base.z - offset.x * sin + offset.z * cos, yaw: base.yaw, scale: base.scale
            }));
        });
        this.instances.add(this.assets.partsOf(EggScrambleAssets.HAY), hay);
    }
}
EggScrambleMapView.HAY_STACK = [
    { x: 0, y: 0, z: -0.46 }, { x: 0, y: 0, z: 0.46 }, { x: 0, y: 0.7, z: 0 }
];
EggScrambleMapView.DECOR = [
    { side: 0, step: 2, kind: "windmill" }, { side: 0, step: 3, kind: "house" },
    { side: 2, step: 2, kind: "house" }, { side: 2, step: 3, kind: "windmill" },
    { side: 3, step: 2, kind: "house" }, { side: 5, step: 3, kind: "house" }
];
class EggScramblePileLayout {
    constructor(grid, nest) {
        this.grid = grid;
        this.nest = nest;
        this.slots = [];
        this.outerRing = 0;
        EggScrambleLook.PILE_LAYERS.forEach((reach, layer) => this.addLayer(reach, layer));
    }
    slot(index) {
        while (index >= this.slots.length)
            this.addOuterRing();
        return this.slots[index];
    }
    addLayer(reach, layer) {
        const spacing = EggScrambleLook.PILE_SPACING;
        const shift = layer % 2 === 0 ? 0 : spacing / 2;
        const found = [];
        for (let row = -4; row <= 4; row++) {
            for (let column = -4; column <= 4; column++) {
                const x = (column + row / 2) * spacing + shift, z = row * spacing * 0.866 + shift * 0.58;
                if (Math.hypot(x, z) <= reach)
                    found.push({ x: this.nest.x + x, y: layer * EggScrambleLook.PILE_RISE, z: this.nest.z + z });
            }
        }
        found.sort((a, b) => Math.hypot(a.x - this.nest.x, a.z - this.nest.z) - Math.hypot(b.x - this.nest.x, b.z - this.nest.z));
        found.forEach((slot) => this.slots.push(slot));
    }
    addOuterRing() {
        const radius = EggScrambleLook.PILE_OUTER_START + this.outerRing * EggScrambleLook.PILE_SPACING;
        const count = Math.max(6, Math.floor(Math.PI * 2 * radius / EggScrambleLook.PILE_SPACING));
        const inward = Math.atan2(-this.nest.z, -this.nest.x);
        const order = [];
        for (let index = 0; index < count; index++)
            order.push(index);
        order.sort((a, b) => Math.abs(MathUtil.angleDifference(a / count * Math.PI * 2, inward)) - Math.abs(MathUtil.angleDifference(b / count * Math.PI * 2, inward)));
        let added = 0;
        order.forEach((index) => {
            const angle = index / count * Math.PI * 2;
            const x = this.nest.x + Math.cos(angle) * radius, z = this.nest.z + Math.sin(angle) * radius;
            if (!this.grid.isOpen(x, z, EggScrambleRules.EGG_RADIUS))
                return;
            this.slots.push({ x, y: -EggScrambleLook.NEST_HEIGHT, z });
            added++;
        });
        this.outerRing++;
        if (added === 0)
            this.slots.push({ x: this.nest.x, y: this.outerRing * EggScrambleLook.PILE_RISE, z: this.nest.z });
    }
}
class EggScrambleEggViews {
    constructor(libs, world, match) {
        this.world = world;
        this.piles = new Map();
        this.normalCount = 0;
        this.goldCount = 0;
        const THREE = libs.THREE;
        this.geometry = new THREE.SphereGeometry(EggScrambleLook.EGG_SIZE, 14, 10);
        this.normalMaterial = new THREE.MeshLambertMaterial({ color: 0xFFFFFF });
        this.goldMaterial = new THREE.MeshPhongMaterial({ color: EggScrambleLook.GOLD, specular: 0xFFFFFF, shininess: 120, emissive: EggScrambleLook.GOLD_GLOW });
        this.normalMesh = new THREE.InstancedMesh(this.geometry, this.normalMaterial, EggScrambleLook.EGG_CAPACITY);
        this.goldMesh = new THREE.InstancedMesh(this.geometry, this.goldMaterial, EggScrambleLook.EGG_CAPACITY);
        this.white = new THREE.Color(EggScrambleLook.WHITE_EGG);
        this.brown = new THREE.Color(EggScrambleLook.BROWN_EGG);
        for (let index = 0; index < EggScrambleLook.EGG_CAPACITY; index++)
            this.normalMesh.setColorAt(index, this.white);
        this.normalMesh.frustumCulled = false;
        this.goldMesh.frustumCulled = false;
        this.placer = new THREE.Object3D();
        world.add(this.normalMesh, this.goldMesh);
        match.arena.all().forEach((contestant) => this.piles.set(contestant.runner.id, new EggScramblePileLayout(match.grid, contestant.nestSpot)));
    }
    update(match, now) {
        this.normalCount = 0;
        this.goldCount = 0;
        match.board.eggs.forEach((egg) => this.placeEgg(egg, match, now));
        match.arena.all().forEach((contestant) => this.placePile(match.board, contestant.runner.id));
        this.normalMesh.count = this.normalCount;
        this.goldMesh.count = this.goldCount;
        this.normalMesh.instanceMatrix.needsUpdate = true;
        this.goldMesh.instanceMatrix.needsUpdate = true;
        if (this.normalMesh.instanceColor)
            this.normalMesh.instanceColor.needsUpdate = true;
        this.goldMaterial.emissiveIntensity = 0.7 + Math.sin(now / 180) * 0.3;
    }
    showAllForWarmup() {
        this.normalMesh.count = 1;
        this.goldMesh.count = 1;
    }
    dispose() {
        this.world.remove(this.normalMesh, this.goldMesh);
        this.geometry.dispose();
        this.normalMaterial.dispose();
        this.goldMaterial.dispose();
        this.normalMesh.dispose();
        this.goldMesh.dispose();
    }
    placeEgg(egg, match, now) {
        if (egg.isCarried()) {
            const holder = match.arena.get(egg.carrier);
            if (holder)
                this.put(egg, holder.runner.x, EggScrambleLook.CARRY_HEIGHT + Math.sin(now / 200) * 0.06, holder.runner.z, now / 500, 1.2);
            return;
        }
        const flight = egg.dropAt > 0 ? MathUtil.clamp((now - egg.dropAt) / EggScrambleRules.DROP_FLIGHT_MS, 0, 1) : 1;
        const ease = 1 - (1 - flight) * (1 - flight);
        const x = MathUtil.lerp(egg.fromX, egg.x, ease), z = MathUtil.lerp(egg.fromZ, egg.z, ease);
        const arc = Math.sin(flight * Math.PI) * EggScrambleLook.DROP_ARC * (1 - flight * 0.5);
        const bob = flight >= 1 ? Math.abs(Math.sin(now / 350 + egg.id)) * 0.08 : 0;
        this.put(egg, x, EggScrambleLook.EGG_REST_Y + arc + bob, z, flight < 1 ? flight * 12 : egg.id, egg.isGold() ? 1.15 : 1);
    }
    placePile(board, id) {
        const nest = board.nest(id);
        const pile = this.piles.get(id);
        if (!nest || !pile)
            return;
        for (let index = 0; index < nest.total(); index++) {
            const slot = pile.slot(index);
            const gold = index >= nest.normal;
            this.putPlain(gold, index % 3 === 1, slot.x, EggScrambleLook.NEST_HEIGHT + EggScrambleLook.EGG_REST_Y * 0.9 + slot.y, slot.z, index * 1.7, gold ? 1.1 : 1);
        }
    }
    put(egg, x, y, z, yaw, scale) {
        this.putPlain(egg.isGold(), egg.id % 2 === 0, x, y, z, yaw, scale);
    }
    putPlain(gold, brown, x, y, z, yaw, scale) {
        const mesh = gold ? this.goldMesh : this.normalMesh;
        const index = gold ? this.goldCount : this.normalCount;
        if (index >= EggScrambleLook.EGG_CAPACITY)
            return;
        if (gold)
            this.goldCount++;
        else
            this.normalCount++;
        this.placer.position.set(x, y, z);
        this.placer.rotation.set(0, yaw, 0);
        this.placer.scale.set(scale, scale * EggScrambleLook.EGG_STRETCH, scale);
        this.placer.updateMatrix();
        mesh.setMatrixAt(index, this.placer.matrix);
        if (!gold)
            mesh.setColorAt(index, brown ? this.brown : this.white);
    }
}
class EggScrambleGlyphAtlas {
    constructor(page) {
        const characters = EggScrambleGlyphAtlas.CHARACTERS;
        this.canvas = page.createCanvas(characters.length * EggScrambleGlyphAtlas.CELL_WIDTH, EggScrambleGlyphAtlas.CELL_HEIGHT);
        const context = this.canvas.getContext("2d");
        context.font = EggScrambleGlyphAtlas.FONT;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillStyle = "#FFFFFF";
        for (let index = 0; index < characters.length; index++) {
            context.fillText(characters[index], (index + 0.5) * EggScrambleGlyphAtlas.CELL_WIDTH, EggScrambleGlyphAtlas.CELL_HEIGHT / 2 + 1, EggScrambleGlyphAtlas.CELL_WIDTH);
        }
    }
    advance(character) {
        if (character === " ")
            return EggScrambleGlyphAtlas.CELL_WIDTH * EggScrambleGlyphAtlas.SPACE_SHARE;
        return EggScrambleGlyphAtlas.NARROW.indexOf(character) >= 0 ? EggScrambleGlyphAtlas.CELL_WIDTH * EggScrambleGlyphAtlas.NARROW_SHARE : EggScrambleGlyphAtlas.CELL_WIDTH;
    }
    width(text) {
        let total = 0;
        for (const character of text)
            total += this.advance(character);
        return total;
    }
    draw(context, text, leftX, centerY) {
        let x = leftX;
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
EggScrambleGlyphAtlas.FONT = '800 52px "Nanum Gothic", "Malgun Gothic", sans-serif';
EggScrambleGlyphAtlas.CHARACTERS = "0123456789점 ";
EggScrambleGlyphAtlas.CELL_WIDTH = 54;
EggScrambleGlyphAtlas.CELL_HEIGHT = 76;
EggScrambleGlyphAtlas.NARROW = "0123456789";
EggScrambleGlyphAtlas.SPACE_SHARE = 0.36;
EggScrambleGlyphAtlas.NARROW_SHARE = 0.62;
class EggScrambleScoreBoard {
    constructor(libs, page, atlas, accent, name) {
        this.atlas = atlas;
        this.accent = accent;
        this.shown = "";
        const THREE = libs.THREE;
        this.nameCanvas = EggScrambleScoreBoard.drawName(page, name, accent);
        this.width = Math.ceil(EggScrambleScoreBoard.PADDING * 2 + this.nameCanvas.width + EggScrambleScoreBoard.GAP + atlas.width(EggScrambleScoreBoard.WIDEST_SCORE));
        this.canvas = page.createCanvas(this.width, EggScrambleScoreBoard.HEIGHT);
        this.context = this.canvas.getContext("2d");
        this.texture = new THREE.CanvasTexture(this.canvas);
        this.texture.colorSpace = THREE.SRGBColorSpace;
        this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, transparent: true, depthWrite: false }));
        const worldHeight = EggScrambleScoreBoard.WORLD_HEIGHT;
        this.sprite.scale.set(worldHeight * this.width / EggScrambleScoreBoard.HEIGHT, worldHeight, 1);
    }
    static drawName(page, name, color) {
        const probe = page.createCanvas(1, 1).getContext("2d");
        probe.font = EggScrambleGlyphAtlas.FONT;
        const width = Math.ceil(Math.min(EggScrambleScoreBoard.NAME_MAX_WIDTH, probe.measureText(name).width + 2));
        const canvas = page.createCanvas(width, EggScrambleScoreBoard.HEIGHT);
        const context = canvas.getContext("2d");
        context.font = EggScrambleGlyphAtlas.FONT;
        context.textBaseline = "middle";
        context.fillStyle = color;
        context.fillText(name, 0, EggScrambleScoreBoard.HEIGHT / 2 + 1, width);
        return canvas;
    }
    show(nest) {
        const text = nest.score() + "점";
        if (text === this.shown)
            return;
        this.shown = text;
        const context = this.context;
        const width = this.width, height = EggScrambleScoreBoard.HEIGHT;
        context.clearRect(0, 0, width, height);
        context.fillStyle = "rgba(12,16,26,.82)";
        context.fillRect(3, 4, width - 6, height - 8);
        context.lineWidth = 5;
        context.strokeStyle = this.accent;
        context.strokeRect(3, 4, width - 6, height - 8);
        const total = this.nameCanvas.width + EggScrambleScoreBoard.GAP + this.atlas.width(text);
        const left = (width - total) / 2;
        context.drawImage(this.nameCanvas, left, 0);
        this.atlas.draw(context, text, left + this.nameCanvas.width + EggScrambleScoreBoard.GAP, height / 2);
        this.texture.needsUpdate = true;
    }
    dispose() {
        this.texture.dispose();
        this.sprite.material.dispose();
    }
}
EggScrambleScoreBoard.HEIGHT = 88;
EggScrambleScoreBoard.PADDING = 22;
EggScrambleScoreBoard.GAP = 16;
EggScrambleScoreBoard.NAME_MAX_WIDTH = 420;
EggScrambleScoreBoard.WIDEST_SCORE = "99점";
EggScrambleScoreBoard.WORLD_HEIGHT = 1.3;
class EggScrambleNestParts {
    constructor(libs) {
        const THREE = libs.THREE;
        const radius = EggScrambleLook.NEST_RADIUS;
        this.strawGeometry = new THREE.CylinderGeometry(radius, radius + 0.15, EggScrambleLook.NEST_HEIGHT, 20);
        this.rimGeometry = new THREE.TorusGeometry(radius, 0.2, 8, 24);
        this.ringGeometry = new THREE.RingGeometry(EggScrambleLook.MARK_INNER, EggScrambleLook.MARK_OUTER, 6, 1, Math.PI / 6);
        this.shieldGeometry = new THREE.SphereGeometry(radius + 0.5, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
        this.strawMaterial = new THREE.MeshLambertMaterial({ color: EggScrambleLook.STRAW });
        this.rimMaterial = new THREE.MeshLambertMaterial({ color: EggScrambleLook.STRAW_DARK });
        this.shieldMaterial = new THREE.MeshBasicMaterial({ color: EggScrambleLook.SHIELD, transparent: true, opacity: 0.3, depthWrite: false });
    }
    dispose() {
        [this.strawGeometry, this.rimGeometry, this.ringGeometry, this.shieldGeometry, this.strawMaterial, this.rimMaterial, this.shieldMaterial].forEach((entry) => entry.dispose());
    }
}
class EggScrambleNestView {
    constructor(libs, page, world, parts, atlas, participant, spot, mine) {
        this.world = world;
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
        const name = participant.nick + (participant.ai ? "(AI)" : "") + (mine ? "(나)" : "");
        this.score = new EggScrambleScoreBoard(libs, page, atlas, color, name);
        this.score.sprite.position.y = EggScrambleLook.LABEL_HEIGHT;
        this.group.add(straw, rim, ring, this.shield, this.score.sprite);
        world.add(this.group);
    }
    update(nest, now) {
        this.score.show(nest);
        const guarded = nest.isProtected(now);
        this.shield.visible = guarded;
        if (guarded)
            this.shield.scale.setScalar(1 + Math.sin(now / 90) * 0.03);
    }
    revealShield(visible) {
        this.shield.visible = visible;
    }
    dispose() {
        this.world.remove(this.group);
        this.ringMaterial.dispose();
        this.score.dispose();
    }
}
class EggScrambleNestViews {
    constructor(libs, page, world, match, localId) {
        this.views = new Map();
        this.parts = new EggScrambleNestParts(libs);
        this.atlas = new EggScrambleGlyphAtlas(page);
        match.arena.all().forEach((contestant) => {
            const id = contestant.runner.id;
            this.views.set(id, new EggScrambleNestView(libs, page, world, this.parts, this.atlas, contestant.runner.participant, contestant.nestSpot, id === localId));
        });
    }
    update(board, now) {
        this.views.forEach((view, id) => {
            const nest = board.nest(id);
            if (nest)
                view.update(nest, now);
        });
    }
    revealShields(visible) {
        this.views.forEach((view) => view.revealShield(visible));
    }
    dispose() {
        this.views.forEach((view) => view.dispose());
        this.views.clear();
        this.parts.dispose();
    }
}
class EggScrambleMeOutline {
    static attach(libs, model) {
        const bodies = [];
        model.traverse((node) => {
            const skinned = node;
            if (skinned.isSkinnedMesh && EggScrambleMeOutline.shown(skinned))
                bodies.push(skinned);
        });
        bodies.forEach((body) => {
            const hull = new libs.THREE.SkinnedMesh(body.geometry, EggScrambleMeOutline.material(libs, body.geometry));
            hull.bind(body.skeleton, body.bindMatrix);
            hull.position.copy(body.position);
            hull.quaternion.copy(body.quaternion);
            hull.scale.copy(body.scale);
            hull.frustumCulled = body.frustumCulled;
            if (body.parent)
                body.parent.add(hull);
        });
    }
    static shown(node) {
        for (let current = node; current; current = current.parent)
            if (!current.visible)
                return false;
        return true;
    }
    static material(libs, geometry) {
        const THREE = libs.THREE;
        if (!geometry.boundingBox)
            geometry.computeBoundingBox();
        const box = geometry.boundingBox;
        const middle = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const grow = (Math.max(size.x, size.y, size.z) * EggScrambleMeOutline.GROW_SHARE).toFixed(4);
        const center = "vec3(" + [middle.x, middle.y, middle.z].map((value) => value.toFixed(4)).join(", ") + ")";
        const nudge = EggScrambleMeOutline.NUDGE.toFixed(4);
        const material = new THREE.MeshBasicMaterial({ color: EggScrambleMeOutline.COLOR, side: THREE.BackSide });
        material.onBeforeCompile = (shader) => {
            shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = vec3( position ) + normalize( position - " + center + " + vec3( " + nudge + " ) ) * " + grow + ";");
        };
        material.customProgramCacheKey = () => "eggMeHull" + center + grow;
        return material;
    }
}
EggScrambleMeOutline.COLOR = 0xFFD23F;
EggScrambleMeOutline.GROW_SHARE = 0.045;
EggScrambleMeOutline.NUDGE = 0.0001;
class EggScrambleNameTag {
    static create(libs, page, text, color) {
        const THREE = libs.THREE;
        const probe = page.createCanvas(1, 1).getContext("2d");
        probe.font = EggScrambleNameTag.FONT;
        const textWidth = Math.ceil(Math.min(EggScrambleNameTag.MAX_TEXT_WIDTH, probe.measureText(text).width));
        const width = textWidth + EggScrambleNameTag.PADDING * 2;
        const height = EggScrambleNameTag.HEIGHT;
        const canvas = page.createCanvas(width, height);
        const context = canvas.getContext("2d");
        context.beginPath();
        context.roundRect(3, 5, width - 6, height - 10, 16);
        context.fillStyle = Palette.LABEL_BACKGROUND;
        context.fill();
        context.lineWidth = 5;
        context.strokeStyle = color;
        context.stroke();
        context.font = EggScrambleNameTag.FONT;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillStyle = "#FFFFFF";
        context.fillText(text, width / 2, height / 2 + 1, textWidth);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
        sprite.scale.set(EggScrambleNameTag.WORLD_HEIGHT * width / height, EggScrambleNameTag.WORLD_HEIGHT, 1);
        return sprite;
    }
}
EggScrambleNameTag.HEIGHT = 72;
EggScrambleNameTag.PADDING = 18;
EggScrambleNameTag.MAX_TEXT_WIDTH = 360;
EggScrambleNameTag.WORLD_HEIGHT = 0.95;
EggScrambleNameTag.FONT = '800 44px "Nanum Gothic", "Malgun Gothic", sans-serif';
class EggScrambleRunnerView {
    constructor(kit, factory, clips, world, participant, look, initialYaw, mine, page) {
        this.factory = factory;
        this.world = world;
        const THREE = kit.libs.THREE;
        const color = Palette.slotColor(participant.slot);
        this.shownYaw = initialYaw;
        this.group = new THREE.Group();
        this.inner = new THREE.Group();
        this.model = factory.build(look);
        if (mine)
            EggScrambleMeOutline.attach(kit.libs, this.model);
        this.inner.add(this.model);
        this.ringMaterial = new THREE.MeshBasicMaterial({ color: mine ? EggScrambleLook.MINE : color, transparent: true, opacity: 0.95, depthWrite: false });
        this.ring = new THREE.Mesh(kit.ringGeometry, this.ringMaterial);
        this.ring.rotation.x = -Math.PI / 2;
        this.ring.position.y = 0.06;
        this.ring.scale.setScalar(mine ? 1.25 : 1);
        this.label = EggScrambleNameTag.create(kit.libs, page, participant.nick + (participant.ai ? " (AI)" : ""), mine ? EggScrambleLook.MINE : color);
        this.label.position.y = EggScrambleLook.RUNNER_LABEL_HEIGHT;
        this.blob = new THREE.Mesh(kit.blobGeometry, kit.blobMaterial);
        this.blob.rotation.x = -Math.PI / 2;
        this.group.add(this.inner, this.ring, this.label);
        world.add(this.group, this.blob);
        this.animator = new CharacterAnimator(kit.libs, this.model, clips);
        this.animator.play(FighterClips.IDLE);
    }
    update(runner, t, dt) {
        this.group.position.set(runner.x, 0, runner.z);
        this.blob.position.set(runner.x, 0.07, runner.z);
        this.shownYaw += MathUtil.angleDifference(runner.yaw, this.shownYaw) * Math.min(1, dt * 16);
        this.inner.rotation.y = this.shownYaw;
        this.inner.rotation.x = runner.isDashing(t) ? 0.35 : 0;
        if (runner.isDashing(t))
            this.animator.play(FighterClips.RUN, { speed: 2.4 });
        else if (runner.speed() > 0.6)
            this.animator.play(FighterClips.RUN, { speed: MathUtil.clamp(runner.speed() / 5, 0.7, 1.5) });
        else
            this.animator.play(FighterClips.IDLE, { speed: 1 });
        this.animator.update(dt);
    }
    dispose() {
        this.world.remove(this.group);
        this.world.remove(this.blob);
        this.factory.disposeModel(this.model);
        this.ringMaterial.dispose();
        const labelMaterial = this.label.material;
        if (labelMaterial.map)
            labelMaterial.map.dispose();
        labelMaterial.dispose();
    }
}
class EggScrambleRunnerViews {
    constructor(kit, page, characters, world, match, looks, localId) {
        this.views = new Map();
        match.arena.all().forEach((contestant) => {
            const runner = contestant.runner;
            const look = looks.get(runner.id) || CharacterLooks.createDefault();
            this.views.set(runner.id, new EggScrambleRunnerView(kit, characters.factory, characters.assets.clips, world, runner.participant, look, runner.yaw, runner.id === localId, page));
        });
    }
    update(match, t, dt) {
        match.arena.all().forEach((contestant) => {
            const view = this.views.get(contestant.runner.id);
            if (view)
                view.update(contestant.runner, t, dt);
        });
    }
    dispose() {
        this.views.forEach((view) => view.dispose());
        this.views.clear();
    }
}
class EggScrambleStage {
    constructor(libs, page, env, assets, characters, match, looks, localId) {
        this.match = match;
        this.warmed = false;
        this.scene = new EggScrambleScene(libs);
        this.cameraRig = new EggScrambleCamera(libs, this.scene.camera, env);
        this.labels = new NameTagFactory(libs, page);
        const kit = new FighterViewKit(libs, page, this.labels);
        this.mapView = new EggScrambleMapView(libs, assets, this.scene.world, match);
        this.nestViews = new EggScrambleNestViews(libs, page, this.scene.world, match, localId);
        this.runnerViews = new EggScrambleRunnerViews(kit, page, characters, this.scene.world, match, looks, localId);
        this.eggViews = new EggScrambleEggViews(libs, this.scene.world, match);
    }
    draw(render, now, dt) {
        if (!this.warmed)
            this.warm(render);
        this.mapView.update(dt);
        this.runnerViews.update(this.match, now, dt);
        this.nestViews.update(this.match.board, now);
        this.eggViews.update(this.match, now);
        render.render(this.scene.scene, this.scene.camera);
    }
    dispose() {
        this.mapView.dispose();
        this.eggViews.dispose();
        this.nestViews.dispose();
        this.runnerViews.dispose();
    }
    warm(render) {
        this.warmed = true;
        this.nestViews.revealShields(true);
        this.eggViews.showAllForWarmup();
        render.render(this.scene.scene, this.scene.camera);
        this.nestViews.revealShields(false);
    }
}
