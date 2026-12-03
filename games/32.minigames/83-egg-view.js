"use strict";
class EggScrambleAssets {
    constructor(libs) {
        this.libs = libs;
        this.models = new Map();
        this.loading = null;
    }
    load() {
        if (!this.loading)
            this.loading = this.loadAll();
        return this.loading;
    }
    model(file) {
        return this.models.get(file) || null;
    }
    firstMesh(file) {
        const model = this.model(file);
        let found = null;
        if (model)
            model.traverse((node) => {
                const mesh = node;
                if (mesh.isMesh && !found)
                    found = mesh;
            });
        return found;
    }
    async loadAll() {
        const loader = new this.libs.GLTFLoader();
        await Promise.all(EggScrambleAssets.FILES.map((file) => loader.loadAsync(EggScrambleAssets.DIRECTORY + file).then((gltf) => { this.models.set(file, gltf.scene); }).catch(() => undefined)));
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
EggScrambleAssets.FILES = [
    EggScrambleAssets.TILE, EggScrambleAssets.DIRT, EggScrambleAssets.GRAIN, EggScrambleAssets.FENCE,
    EggScrambleAssets.HAY, EggScrambleAssets.HOUSE, EggScrambleAssets.WINDMILL
];
class EggScrambleLook {
}
EggScrambleLook.UNIT = EggScrambleRules.TILE_RADIUS / 1.1547;
EggScrambleLook.GRASS = 0x7DB04B;
EggScrambleLook.BACKGROUND = 0xCFE6D2;
EggScrambleLook.STRAW = 0xC99A4B;
EggScrambleLook.STRAW_DARK = 0x8A6A33;
EggScrambleLook.EGG = 0xFFF1D6;
EggScrambleLook.GOLD = 0xFFC933;
EggScrambleLook.GOLD_GLOW = 0x6A4A00;
EggScrambleLook.EGG_RADIUS = 0.36;
EggScrambleLook.EGG_STRETCH = 1.3;
EggScrambleLook.EGG_REST_Y = 0.46;
EggScrambleLook.NEST_RADIUS = 1.65;
EggScrambleLook.NEST_HEIGHT = 0.2;
EggScrambleLook.SLOT_SPACING = 0.68;
EggScrambleLook.SLOT_REACH = 1.4;
EggScrambleLook.SLOT_LAYERS = 4;
EggScrambleLook.LAYER_RISE = 0.4;
EggScrambleLook.CARRY_HEIGHT = 2.5;
EggScrambleLook.LABEL_HEIGHT = 3.6;
class EggScrambleMaterials {
    static lambertOf(libs, mesh) {
        const original = mesh.material;
        return new libs.THREE.MeshLambertMaterial(original && original.map ? { map: original.map } : { color: EggScrambleLook.GRASS });
    }
}
class EggScrambleScene {
    constructor(libs) {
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
    releaseMaterials() {
        this.scene.traverse((object) => {
            const material = object.material;
            if (Array.isArray(material))
                material.forEach((entry) => entry.dispose());
            else if (material)
                material.dispose();
        });
    }
}
class EggScrambleCamera {
    constructor(camera, env) {
        this.camera = camera;
        this.env = env;
        this.orbit = 0;
    }
    place() {
        const size = this.env.viewport();
        const aspect = size.height > 0 ? size.width / size.height : 1.6;
        const zoom = Math.pow(MathUtil.clamp(1.6 / aspect, 1, 2.1), 0.8);
        this.camera.position.set(0, EggScrambleCamera.HEIGHT * zoom, EggScrambleCamera.DEPTH * zoom);
        this.camera.lookAt(0, 0, 0);
    }
    showcase(dt) {
        this.orbit += dt * EggScrambleCamera.ORBIT_SPEED;
        this.camera.position.set(Math.sin(this.orbit) * EggScrambleCamera.ORBIT_RADIUS, EggScrambleCamera.ORBIT_HEIGHT, Math.cos(this.orbit) * EggScrambleCamera.ORBIT_RADIUS);
        this.camera.lookAt(0, 0, 0);
    }
}
EggScrambleCamera.HEIGHT = 36;
EggScrambleCamera.DEPTH = 20;
EggScrambleCamera.ORBIT_RADIUS = 30;
EggScrambleCamera.ORBIT_HEIGHT = 17;
EggScrambleCamera.ORBIT_SPEED = 0.12;
class EggScrambleInstances {
    constructor(libs, world) {
        this.libs = libs;
        this.world = world;
        this.meshes = [];
        this.placer = new libs.THREE.Object3D();
    }
    fromModel(assets, file, placements) {
        const source = assets.firstMesh(file);
        if (!source || placements.length === 0)
            return;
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
    dispose() {
        this.meshes.forEach((mesh) => {
            this.world.remove(mesh);
            mesh.material.dispose();
            mesh.dispose();
        });
        this.meshes.length = 0;
    }
}
class EggScrambleMapView {
    constructor(libs, assets, world, grid, obstacles, nests) {
        this.libs = libs;
        this.assets = assets;
        this.world = world;
        this.grid = grid;
        this.obstacles = obstacles;
        this.windmills = [];
        this.instances = new EggScrambleInstances(libs, world);
        this.buildGround(nests);
        this.buildObstacles();
        this.buildFences();
    }
    dispose() {
        this.instances.dispose();
        this.windmills.forEach((windmill) => this.world.remove(windmill));
        this.windmills.length = 0;
    }
    buildGround(nests) {
        const unit = EggScrambleLook.UNIT;
        const ground = this.grid.all().map((tile) => this.place(this.grid.centerOf(tile), 0, 0, unit));
        this.instances.fromModel(this.assets, EggScrambleAssets.TILE, ground);
        this.instances.fromModel(this.assets, EggScrambleAssets.DIRT, nests.map((spot) => this.place(spot, 0.02, 0, unit)));
        const grain = this.grid.all()
            .filter((tile) => this.isGrainTile(tile, nests))
            .map((tile) => this.place(this.grid.centerOf(tile), 0, 0, unit));
        this.instances.fromModel(this.assets, EggScrambleAssets.GRAIN, grain);
    }
    isGrainTile(tile, nests) {
        if (this.obstacles.isBlocked(tile))
            return false;
        const ring = EggScrambleHexGrid.hexDistance(tile.q, tile.r);
        if (ring < EggScrambleRules.RINGS - 1 || (tile.q + 2 * tile.r + 300) % 3 !== 0)
            return false;
        const center = this.grid.centerOf(tile);
        return nests.every((spot) => MathUtil.distance(spot.x, spot.z, center.x, center.z) > this.grid.radius * 3.2);
    }
    buildObstacles() {
        const unit = EggScrambleLook.UNIT;
        const hay = this.obstacles.all().filter((obstacle) => obstacle.kind === "hay").map((obstacle) => this.place(obstacle, 0, obstacle.side * 0.9, unit * 2.4));
        const houses = this.obstacles.all().filter((obstacle) => obstacle.kind === "barn").map((obstacle) => this.place(obstacle, 0, -obstacle.side * Math.PI / 3, unit * 1.7));
        this.instances.fromModel(this.assets, EggScrambleAssets.HAY, hay);
        this.instances.fromModel(this.assets, EggScrambleAssets.HOUSE, houses);
        const windmill = this.assets.model(EggScrambleAssets.WINDMILL);
        if (!windmill)
            return;
        this.obstacles.all().filter((obstacle) => obstacle.kind === "windmill").forEach((obstacle) => {
            const copy = this.libs.SkeletonUtils.clone(windmill);
            copy.position.set(obstacle.x, 0, obstacle.z);
            copy.rotation.y = Math.atan2(-obstacle.x, -obstacle.z);
            copy.scale.setScalar(unit * 1.5);
            this.world.add(copy);
            this.windmills.push(copy);
        });
    }
    buildFences() {
        const unit = EggScrambleLook.UNIT;
        const fences = [];
        this.grid.all().forEach((tile) => {
            const center = this.grid.centerOf(tile);
            EggScrambleHexGrid.DIRECTIONS.forEach((direction, index) => {
                if (this.grid.contains(tile.q + direction.q, tile.r + direction.r))
                    return;
                const normal = this.grid.directionVector(index);
                fences.push({ x: center.x, y: 0, z: center.z, yaw: Math.atan2(normal.z, -normal.x), scale: unit });
            });
        });
        this.instances.fromModel(this.assets, EggScrambleAssets.FENCE, fences);
    }
    place(spot, y, yaw, scale) {
        return { x: spot.x, y, z: spot.z, yaw, scale };
    }
}
class EggScrambleNestSlots {
    static all() {
        if (!EggScrambleNestSlots.cached)
            EggScrambleNestSlots.cached = EggScrambleNestSlots.build();
        return EggScrambleNestSlots.cached;
    }
    static build() {
        const spacing = EggScrambleLook.SLOT_SPACING;
        const slots = [];
        for (let layer = 0; layer < EggScrambleLook.SLOT_LAYERS; layer++) {
            const shift = layer % 2 === 0 ? 0 : spacing / 2;
            const layerSlots = [];
            for (let row = -4; row <= 4; row++) {
                for (let column = -4; column <= 4; column++) {
                    const x = column * spacing + row * spacing / 2 + shift;
                    const z = row * spacing * 0.866 + shift * 0.5;
                    const reach = EggScrambleLook.SLOT_REACH - layer * 0.2;
                    if (Math.hypot(x, z) <= reach)
                        layerSlots.push({ x, y: layer * EggScrambleLook.LAYER_RISE, z });
                }
            }
            layerSlots.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
            layerSlots.forEach((slot) => slots.push(slot));
        }
        return slots;
    }
}
EggScrambleNestSlots.cached = null;
class EggScrambleEggViews {
    constructor(libs, world) {
        this.world = world;
        this.normalCount = 0;
        this.goldCount = 0;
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
    update(board, arena, now) {
        this.normalCount = 0;
        this.goldCount = 0;
        board.eggs.forEach((egg) => this.placeEgg(egg, arena, now));
        arena.all().forEach((contestant) => this.placePile(board, contestant.runner.id, arena));
        this.normalMesh.count = this.normalCount;
        this.goldMesh.count = this.goldCount;
        this.normalMesh.instanceMatrix.needsUpdate = true;
        this.goldMesh.instanceMatrix.needsUpdate = true;
    }
    dispose() {
        this.world.remove(this.normalMesh, this.goldMesh);
        this.geometry.dispose();
        this.normalMaterial.dispose();
        this.goldMaterial.dispose();
        this.normalMesh.dispose();
        this.goldMesh.dispose();
    }
    placeEgg(egg, arena, now) {
        if (egg.isCarried()) {
            const holder = arena.get(egg.carrier);
            if (!holder)
                return;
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
    placePile(board, id, arena) {
        const nest = board.nest(id);
        const spot = arena.nestSpot(id);
        if (!nest || !spot)
            return;
        const slots = EggScrambleNestSlots.all();
        for (let index = 0; index < nest.total() && index < slots.length; index++) {
            const slot = slots[index];
            const gold = index >= nest.normal;
            this.put(gold, spot.x + slot.x, EggScrambleLook.NEST_HEIGHT + EggScrambleLook.EGG_REST_Y * 0.85 + slot.y, spot.z + slot.z, index * 1.7, gold ? 1.1 : 1);
        }
    }
    put(gold, x, y, z, yaw, scale) {
        const mesh = gold ? this.goldMesh : this.normalMesh;
        const index = gold ? this.goldCount++ : this.normalCount++;
        if (index >= EggScrambleEggViews.CAPACITY)
            return;
        this.placer.position.set(x, y, z);
        this.placer.rotation.set(0, yaw, 0);
        this.placer.scale.set(scale, scale * EggScrambleLook.EGG_STRETCH, scale);
        this.placer.updateMatrix();
        mesh.setMatrixAt(index, this.placer.matrix);
    }
}
EggScrambleEggViews.CAPACITY = 600;
class EggScrambleTextTags {
    constructor(libs, page) {
        this.libs = libs;
        this.page = page;
        this.textures = new Map();
    }
    sprite(text, color, width) {
        const THREE = this.libs.THREE;
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture(text, color), transparent: true, depthWrite: false }));
        sprite.scale.set(width, width / 4, 1);
        return sprite;
    }
    retext(sprite, text, color) {
        sprite.material.map = this.texture(text, color);
        sprite.material.needsUpdate = true;
    }
    dispose() {
        this.textures.forEach((texture) => texture.dispose());
        this.textures.clear();
    }
    texture(text, color) {
        const key = color + "|" + text;
        const cached = this.textures.get(key);
        if (cached)
            return cached;
        const canvas = this.page.createCanvas(EggScrambleTextTags.WIDTH, EggScrambleTextTags.HEIGHT);
        const context = canvas.getContext("2d");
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
EggScrambleTextTags.WIDTH = 256;
EggScrambleTextTags.HEIGHT = 64;
class EggScrambleNestView {
    constructor(libs, world, tags, participant, spot, mine) {
        this.libs = libs;
        this.world = world;
        this.tags = tags;
        this.mine = mine;
        this.disposables = [];
        this.shownScore = "";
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
        [straw, rim, ring, this.shield].forEach((mesh) => this.disposables.push(mesh.material));
        this.disposables.push(this.nameSprite.material, this.scoreSprite.material);
    }
    update(nest, now) {
        const text = nest.score() + "점" + (nest.gold > 0 ? " (금 " + nest.gold + ")" : "");
        if (text !== this.shownScore) {
            this.shownScore = text;
            this.tags.retext(this.scoreSprite, text, this.mine ? "#FFD54A" : "#FFFFFF");
        }
        const guarded = nest.isProtected(now);
        this.shield.visible = guarded;
        if (guarded)
            this.shield.scale.setScalar(1 + Math.sin(now / 90) * 0.03);
    }
    dispose() {
        this.world.remove(this.group);
        this.disposables.forEach((entry) => entry.dispose());
    }
}
class EggScrambleNestViews {
    constructor(libs, world, page) {
        this.libs = libs;
        this.world = world;
        this.views = new Map();
        this.tags = new EggScrambleTextTags(libs, page);
    }
    build(arena, localId) {
        this.clear();
        arena.all().forEach((contestant) => {
            const spot = arena.nestSpot(contestant.runner.id);
            if (spot)
                this.views.set(contestant.runner.id, new EggScrambleNestView(this.libs, this.world, this.tags, contestant.runner.participant, spot, contestant.runner.id === localId));
        });
    }
    update(board, now) {
        this.views.forEach((view, id) => {
            const nest = board.nest(id);
            if (nest)
                view.update(nest, now);
        });
    }
    clear() {
        this.views.forEach((view) => view.dispose());
        this.views.clear();
    }
    dispose() {
        this.clear();
        this.tags.dispose();
    }
}
class EggScrambleRunnerView {
    constructor(kit, factory, clips, world, participant, look, initialYaw) {
        this.kit = kit;
        this.factory = factory;
        this.world = world;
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
    constructor(kit, factory, assets, world) {
        this.kit = kit;
        this.factory = factory;
        this.assets = assets;
        this.world = world;
        this.views = new Map();
    }
    build(arena, looks) {
        this.clear();
        arena.all().forEach((contestant) => {
            const runner = contestant.runner;
            const look = looks.get(runner.id) || CharacterLooks.createDefault();
            this.views.set(runner.id, new EggScrambleRunnerView(this.kit, this.factory, this.assets.clips, this.world, runner.participant, look, runner.yaw));
        });
    }
    update(arena, t, dt) {
        arena.all().forEach((contestant) => {
            const view = this.views.get(contestant.runner.id);
            if (view)
                view.update(contestant.runner, t, dt);
        });
    }
    clear() {
        this.views.forEach((view) => view.dispose());
        this.views.clear();
    }
}
