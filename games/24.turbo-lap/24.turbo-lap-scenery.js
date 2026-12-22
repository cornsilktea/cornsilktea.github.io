"use strict";
class TurboTreeBatch {
    constructor(three, geometry, material, capacity, tinted) {
        this.tinted = tinted;
        this.filled = 0;
        this.mesh = new three.InstancedMesh(geometry, material, Math.max(1, capacity));
        this.mesh.frustumCulled = false;
        this.mesh.instanceMatrix.setUsage(three.DynamicDrawUsage);
        if (tinted) {
            this.mesh.setColorAt(0, new three.Color(1, 1, 1));
            this.mesh.instanceColor.setUsage(three.DynamicDrawUsage);
        }
        this.mesh.count = 0;
    }
    begin() { this.filled = 0; }
    add(tree) {
        tree.matrix.toArray(this.mesh.instanceMatrix.array, this.filled * 16);
        if (this.tinted)
            tree.tint.toArray(this.mesh.instanceColor.array, this.filled * 3);
        this.filled++;
    }
    finish() {
        this.mesh.count = this.filled;
        this.upload(this.mesh.instanceMatrix, this.filled * 16);
        if (this.tinted)
            this.upload(this.mesh.instanceColor, this.filled * 3);
    }
    upload(attribute, length) {
        if (!length)
            return;
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, length);
        attribute.needsUpdate = true;
    }
}
class TurboForest {
    constructor(three, group, kinds, trees) {
        this.kinds = kinds;
        this.trees = trees;
        this.shadowCasters = [];
        this.wait = 0;
        this.heading = new three.Vector3();
        this.batches = kinds.map((kind, index) => {
            const count = trees.filter(tree => tree.kind === index).length;
            const batch = {
                trunk: new TurboTreeBatch(three, kind.trunk, kind.barkMaterial, count, false),
                foliage: new TurboTreeBatch(three, kind.foliage, kind.leafMaterial, count, true),
                distant: new TurboTreeBatch(three, kind.distant, kind.distantMaterial, count, true),
                shadow: new TurboTreeBatch(three, kind.distant, kind.distantMaterial, count, false)
            };
            if (!count)
                return batch;
            batch.trunk.mesh.receiveShadow = true;
            batch.foliage.mesh.receiveShadow = !kind.ownShade;
            batch.shadow.mesh.castShadow = true;
            [batch.trunk, batch.foliage, batch.distant, batch.shadow].forEach(part => group.add(part.mesh));
            this.shadowCasters.push(batch.shadow.mesh);
            return batch;
        });
    }
    refreshSoon() { this.wait = 0; }
    update(camera, focusX, focusZ) {
        if (this.wait-- > 0)
            return;
        this.wait = TurboForest.REFRESH_FRAMES - 1;
        this.batches.forEach(batch => Object.values(batch).forEach(part => part.begin()));
        camera.getWorldDirection(this.heading);
        const facing = Math.atan2(this.heading.x, this.heading.z), eye = camera.position;
        const halfView = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + TurboForest.VIEW_MARGIN_RAD;
        this.trees.forEach(tree => {
            const batch = this.batches[tree.kind], dx = tree.x - eye.x, dz = tree.z - eye.z, distance = Math.hypot(dx, dz);
            if (Math.hypot(tree.x - focusX, tree.z - focusZ) < TurboForest.SHADOW_M)
                batch.shadow.add(tree);
            if (distance > TurboForest.FAR_M || !TurboForest.inView(dx, dz, distance, facing, halfView))
                return;
            if (distance > (this.kinds[tree.kind].nearM || TurboForest.NEAR_M)) {
                batch.distant.add(tree);
                return;
            }
            batch.trunk.add(tree);
            batch.foliage.add(tree);
        });
        this.batches.forEach(batch => Object.values(batch).forEach(part => part.finish()));
    }
    static inView(dx, dz, distance, facing, halfView) {
        if (distance < TurboForest.TREE_RADIUS_M * 2)
            return true;
        let turn = Math.atan2(dx, dz) - facing;
        if (turn > Math.PI)
            turn -= 2 * Math.PI;
        else if (turn < -Math.PI)
            turn += 2 * Math.PI;
        return Math.abs(turn) < halfView + Math.asin(TurboForest.TREE_RADIUS_M / distance);
    }
}
TurboForest.NEAR_M = 70;
TurboForest.FAR_M = 900;
TurboForest.SHADOW_M = 62;
TurboForest.TREE_RADIUS_M = 12;
TurboForest.REFRESH_FRAMES = 5;
TurboForest.VIEW_MARGIN_RAD = 0.22;
class TurboStaticMerger {
    constructor(three, mergeGeometries) {
        this.three = three;
        this.mergeGeometries = mergeGeometries;
    }
    merge(group, animations, keepApart) {
        const moving = this.movingObjects(group, animations), buckets = new Map();
        group.updateMatrixWorld(true);
        group.traverse(object => {
            if (!(object instanceof this.three.Mesh) || !this.mergeable(object, moving, keepApart))
                return;
            const key = this.bucketKey(object);
            if (!buckets.has(key))
                buckets.set(key, []);
            buckets.get(key).push(object);
        });
        buckets.forEach(meshes => { if (meshes.length > 1)
            this.join(group, meshes); });
    }
    movingObjects(group, animations) {
        const places = TurboStaticMerger.PROBE_SECONDS.map(seconds => {
            animations.forEach(animate => animate(seconds));
            group.updateMatrixWorld(true);
            const seen = new Map();
            group.traverse(object => seen.set(object, object.matrixWorld.elements.join()));
            return seen;
        });
        const moving = new Set();
        places[0].forEach((place, object) => { if (places[1].get(object) !== place)
            moving.add(object); });
        return moving;
    }
    mergeable(mesh, moving, keepApart) {
        if (mesh instanceof this.three.InstancedMesh || moving.has(mesh) || keepApart.has(mesh))
            return false;
        if (Array.isArray(mesh.material) || mesh.material.transparent || mesh.renderOrder || !mesh.visible || !mesh.frustumCulled || mesh.children.length)
            return false;
        if (mesh.matrixWorld.determinant() <= 0)
            return false;
        if (!mesh.geometry.boundingSphere)
            mesh.geometry.computeBoundingSphere();
        return mesh.geometry.boundingSphere.radius * mesh.matrixWorld.getMaxScaleOnAxis() < TurboStaticMerger.MAX_RADIUS_M;
    }
    bucketKey(mesh) {
        const center = mesh.geometry.boundingSphere.center.clone().applyMatrix4(mesh.matrixWorld), cell = [center.x, center.z].map(value => Math.floor(value / TurboStaticMerger.CELL_M));
        return [mesh.material.uuid, mesh.castShadow, mesh.receiveShadow, Object.keys(mesh.geometry.attributes).sort().join("+"), ...cell].join("|");
    }
    join(group, meshes) {
        const geometries = meshes.map(mesh => {
            const flat = mesh.geometry.index ? mesh.geometry.clone() : this.indexed(mesh.geometry.clone());
            flat.morphAttributes = {};
            return flat.applyMatrix4(mesh.matrixWorld);
        });
        const merged = this.mergeGeometries(geometries);
        if (!merged)
            return;
        const joined = new this.three.Mesh(merged, meshes[0].material);
        joined.castShadow = meshes[0].castShadow;
        joined.receiveShadow = meshes[0].receiveShadow;
        meshes.forEach(mesh => mesh.removeFromParent());
        group.add(joined);
    }
    indexed(geometry) {
        return geometry.setIndex(Array.from({ length: geometry.attributes.position.count }, (_, index) => index));
    }
}
TurboStaticMerger.CELL_M = 220;
TurboStaticMerger.MAX_RADIUS_M = 130;
TurboStaticMerger.PROBE_SECONDS = [1, 47];
class TurboMatte {
    constructor(three, keep = new Set()) {
        this.three = three;
        this.keep = keep;
        this.swapped = new Map();
    }
    apply(group) {
        group.traverse(object => {
            const mesh = object;
            if (mesh.isMesh)
                mesh.material = Array.isArray(mesh.material) ? mesh.material.map(material => this.matteOf(material)) : this.matteOf(mesh.material);
        });
    }
    matteOf(material) {
        const source = material;
        if (this.keep.has(material) || !source.isMeshStandardMaterial || source.metalness > TurboMatte.SHINY_FROM || source.roughness < TurboMatte.GLOSSY_BELOW)
            return material;
        let matte = this.swapped.get(material);
        if (!matte)
            this.swapped.set(material, matte = this.convert(source));
        return matte;
    }
    convert(source) {
        const matte = new this.three.MeshLambertMaterial({
            color: source.color, map: source.map,
            emissive: source.emissive, emissiveMap: source.emissiveMap, emissiveIntensity: source.emissiveIntensity,
            side: source.side, vertexColors: source.vertexColors, transparent: source.transparent, opacity: source.opacity, alphaTest: source.alphaTest, depthWrite: source.depthWrite
        });
        matte.alphaMap = source.alphaMap;
        matte.normalMap = source.normalMap;
        matte.normalScale.copy(source.normalScale);
        matte.normalMapType = source.normalMapType;
        matte.onBeforeCompile = (shader, renderer) => {
            source.onBeforeCompile(shader, renderer);
            this.light(shader);
        };
        matte.customProgramCacheKey = () => source.customProgramCacheKey() + this.name;
        return matte;
    }
}
TurboMatte.SHINY_FROM = 0.35;
TurboMatte.GLOSSY_BELOW = 0.2;
class TurboNightMatte extends TurboMatte {
    constructor() {
        super(...arguments);
        this.name = "night";
    }
    light(shader) {
        shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_begin>", "#include <lights_fragment_begin>\n\tirradiance += mix(vec3(" + TurboNightMatte.GROUND_LIGHT + "), vec3(" + TurboNightMatte.SKY_LIGHT + "), 0.5 + 0.5 * dot(normal, viewMatrix[1].xyz));\n\tfloat moonGrazing = 1.0 - abs(dot(normal, geometryViewDir));\n\ttotalEmissiveRadiance += vec3(" + TurboNightMatte.MOON_SHEEN + ") * moonGrazing * moonGrazing;");
    }
}
TurboNightMatte.SKY_LIGHT = [0.3, 0.33, 0.38];
TurboNightMatte.GROUND_LIGHT = [0.1, 0.1, 0.09];
TurboNightMatte.MOON_SHEEN = [0.013, 0.013, 0.018];
