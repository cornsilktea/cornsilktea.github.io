"use strict";
class TurboBlossomPictures {
    constructor(tex) {
        this.tex = tex;
    }
    haze() { return "rgba(246,190,212,0.02)"; }
    clusters() {
        return this.tex.scaledCanvas(1024, 1024, 0.75, (c, w) => {
            c.fillStyle = this.haze();
            c.fillRect(0, 0, w, w);
            for (let k = 0; k < 4; k++) {
                c.save();
                c.translate((k % 2) * 512 + 256, Math.floor(k / 2) * 512 + 256);
                this.cluster(c, 236);
                c.restore();
            }
            c.fillStyle = "#FFFFFF";
            c.fillRect(0, 0, 26, 26);
        });
    }
    cluster(c, reach) {
        c.strokeStyle = "#5B4038";
        c.lineCap = "round";
        for (let k = 0; k < 7; k++) {
            const a = TurboRandom.between(0, 6.28), far = reach * TurboRandom.between(0.55, 0.9);
            c.lineWidth = TurboRandom.between(3, 7);
            c.beginPath();
            c.moveTo(0, 0);
            c.quadraticCurveTo(Math.cos(a + 0.4) * far * 0.5, Math.sin(a + 0.4) * far * 0.5, Math.cos(a) * far, Math.sin(a) * far);
            c.stroke();
        }
        const lobes = Array.from({ length: 9 }, (_, k) => { const a = k / 9 * 6.28 + TurboRandom.between(-0.3, 0.3), out = k < 3 ? reach * 0.22 : reach * TurboRandom.between(0.45, 0.66); return [Math.cos(a) * out, Math.sin(a) * out, reach * TurboRandom.between(0.24, 0.36)]; });
        [["#D98FAE", 1], ["#EDB0C8", 1.35], ["#FFFFFF", 1.7]].forEach(([, count], layer) => lobes.forEach(([x, y, r]) => {
            for (let n = 0; n < 24 * Number(count); n++) {
                const a = TurboRandom.between(0, 6.28), out = r * Math.sqrt(Math.random()) * (1.08 - layer * 0.08);
                this.flower(c, x + Math.cos(a) * out, y + Math.sin(a) * out - layer * 5, TurboRandom.between(11, 17), layer);
            }
        }));
    }
    flower(c, x, y, r, layer) {
        const colors = [["#CC86A6", "#D795B2"], ["#EFB2CA", "#F3C0D4"], ["#FFE3EC", "#FFF3F7", "#FBD3E0"]][layer], turn = Math.random() * 6.28;
        c.fillStyle = colors[(Math.random() * colors.length) | 0];
        for (let k = 0; k < 5; k++) {
            const a = turn + k * 1.2566;
            c.beginPath();
            c.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, r * 0.38, a, 0, 6.28);
            c.fill();
        }
        if (layer) {
            c.fillStyle = layer === 2 ? "#E27C9F" : "#C96A8E";
            c.beginPath();
            c.arc(x, y, r * 0.17, 0, 6.28);
            c.fill();
        }
    }
    fallen() {
        return this.tex.cityCanvas(512, 512, (c, w, h) => {
            c.fillStyle = "#000000";
            c.fillRect(0, 0, w, h);
            for (let k = 0; k < 3000; k++) {
                const level = 40 + Math.floor(Math.random() * 215), tone = 120 + Math.floor(Math.random() * 135), x = Math.random() * w, y = Math.random() * h, long = TurboRandom.between(3.4, 5.6), thin = long * TurboRandom.between(0.5, 0.8), turn = Math.random() * 3.14;
                c.fillStyle = "rgb(" + tone + "," + level + ",255)";
                [0, -w, w].forEach(dx => [0, -h, h].forEach(dy => { c.beginPath(); c.ellipse(x + dx, y + dy, long, thin, turn, 0, 6.28); c.fill(); }));
            }
        }, true);
    }
    hedge(flowers = true) {
        return this.tex.cityCanvas(256, 256, (c, w, h) => {
            c.fillStyle = "#33502A";
            c.fillRect(0, 0, w, h);
            for (let k = 0; k < 2600; k++) {
                c.fillStyle = ["#3F6431", "#557F3C", "#6E9A4A", "#294222"][k % 4];
                c.beginPath();
                c.ellipse(Math.random() * w, Math.random() * h, 5, 2.6, Math.random() * 3.14, 0, 6.28);
                c.fill();
            }
            for (let k = 0; k < (flowers ? 90 : 0); k++) {
                c.fillStyle = k % 3 ? "#E5588E" : "#FFD9E6";
                c.beginPath();
                c.arc(Math.random() * w, Math.random() * h, TurboRandom.between(2.5, 5), 0, 6.28);
                c.fill();
            }
        });
    }
}
TurboBlossomPictures.SOLID = 0.012;
class TurboBlossomTree {
    constructor(three, mergeGeometries, coreTint = null) {
        this.three = three;
        this.mergeGeometries = mergeGeometries;
        this.coreTint = coreTint;
        this.spots = [];
        this.normals = [];
        this.uvs = [];
        this.colors = [];
        this.tips = [];
    }
    static evenlyLit(material) {
        material.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 flatNormal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));\n\tif (abs(dot(flatNormal, normalize(vViewPosition))) < 0.24) discard;\n\tvec3 normal = normalize(vNormal);\n\tvec3 nonPerturbedNormal = normal;"); };
        material.customProgramCacheKey = () => "evenlyLit";
        return material;
    }
    kind(blossom, bark, tints) {
        const trunk = this.wood();
        this.tips.forEach(([x, y, z, r]) => { for (let k = 0; k < TurboBlossomTree.CARDS; k++)
            this.card(x + TurboRandom.between(-0.5, 0.5) * r, y + TurboRandom.between(-0.4, 0.4) * r, z + TurboRandom.between(-0.5, 0.5) * r, r * TurboRandom.between(2.1, 2.7)); });
        if (this.coreTint === null)
            this.heart(TurboBlossomTree.HEART.length);
        const cards = this.take(), foliage = this.mergeGeometries([...this.core(1), cards]);
        this.tips.filter((_, k) => k % 2 === 0).forEach(([x, y, z, r]) => this.card(x, y, z, r * 3.5));
        if (this.coreTint === null)
            this.heart(3);
        const distant = this.mergeGeometries([...this.core(0), this.take(), this.solid(new this.three.CylinderGeometry(0.22, 0.42, 4.6, 5, 1, true).translate(0, 2.3, 0), TurboBlossomTree.BARK)]);
        return { trunk, foliage, distant, barkMaterial: bark, leafMaterial: blossom, distantMaterial: blossom, tints, nearM: TurboBlossomTree.NEAR_M, ownShade: true };
    }
    wood() {
        const parts = [], limb = (points, thick, thin, sides) => { for (let k = 1; k < points.length; k++)
            parts.push(this.limb(points[k - 1], points[k], thick + (thin - thick) * (k - 1) / (points.length - 1), thick + (thin - thick) * k / (points.length - 1), sides)); };
        limb([[0, -0.4, 0], [0.12, 1.1, 0.06], [0.42, 2.5, -0.05]], 0.44, 0.3, 7);
        const count = TurboBlossomTree.BOUGHS;
        for (let k = 0; k < count; k++) {
            const a = k / count * Math.PI * 2 + TurboRandom.between(-0.25, 0.25), long = TurboRandom.between(3.1, 4.4), top = TurboRandom.between(5.9, 7.4), at = (t) => [0.42 + (Math.cos(a) * long + 2) * t, 2.4 + (top - 2.4) * Math.pow(t, 0.62), Math.sin(a) * long * t];
            limb([at(0), at(0.35), at(0.7), at(1)], 0.2, 0.05, 5);
            const side = a + (k % 2 ? 0.55 : -0.55), fork = at(0.5), end = [fork[0] + Math.cos(side) * 1.8, fork[1] + 1.1, fork[2] + Math.sin(side) * 1.8];
            limb([fork, end], 0.1, 0.04, 4);
            this.tips.push([...at(0.62), 1.15], [...at(0.86), 1.2], [...at(1.08).map((v, axis) => axis === 1 ? v - 0.55 : v), 1.15], [...end, 1.1]);
        }
        for (let k = 0; k < 5; k++) {
            const a = k * 1.2566;
            this.tips.push([2.4 + Math.cos(a) * 1.7, TurboRandom.between(7.7, 8.3), Math.sin(a) * 1.7, 1.35]);
        }
        return this.mergeGeometries(parts);
    }
    limb(from, to, r0, r1, sides) {
        const a = new this.three.Vector3(...from), b = new this.three.Vector3(...to), way = b.clone().sub(a), long = way.length(), turn = new this.three.Quaternion().setFromUnitVectors(new this.three.Vector3(0, 1, 0), way.normalize());
        return new this.three.CylinderGeometry(r1, r0, long * 1.04, sides, 1, true).applyQuaternion(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    }
    card(x, y, z, size, shine = 0) {
        const [cx, cy, cz] = TurboBlossomTree.CROWN, out = new this.three.Vector3((x - cx) / 4.4, (y - cy + 1.3) / 2.6, (z - cz) / 4.4), depth = Math.max(shine, Math.min(1, out.length())), normal = out.clone().normalize();
        const face = normal.clone().add(new this.three.Vector3(TurboRandom.between(-0.8, 0.8), TurboRandom.between(-0.5, 0.5), TurboRandom.between(-0.8, 0.8))).normalize(), right = new this.three.Vector3(0, 1, 0).cross(face).normalize(), up = face.clone().cross(right), turn = TurboRandom.between(-0.6, 0.6), c = Math.cos(turn) * size / 2, s = Math.sin(turn) * size / 2;
        const cell = (Math.random() * 4) | 0, u0 = (cell % 2) / 2, v0 = Math.floor(cell / 2) / 2, high = Math.max(0, Math.min(1, (y - 4) / 4)), light = (0.62 + 0.38 * depth) * (0.8 + 0.24 * high), corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const a = p * c - q * s, b = p * s + q * c; return [x + right.x * a + up.x * b, y + right.y * a + up.y * b, z + right.z * a + up.z * b, u0 + (p + 1) / 4, v0 + (q + 1) / 4]; });
        [0, 1, 2, 0, 2, 3].forEach(k => { const [px, py, pz, u, v] = corner[k]; this.spots.push(px, py, pz); this.uvs.push(u, v); this.normals.push(normal.x, normal.y + 0.25, normal.z); this.colors.push(light, light * (0.95 + 0.05 * high), light); });
    }
    take() {
        const geometry = new this.three.BufferGeometry(), put = (name, from, size) => { geometry.setAttribute(name, new this.three.Float32BufferAttribute(from.slice(), size)); from.length = 0; };
        put("position", this.spots, 3);
        put("normal", this.normals, 3);
        put("uv", this.uvs, 2);
        put("color", this.colors, 3);
        return geometry;
    }
    heart(count) { const [cx, cy, cz] = TurboBlossomTree.CROWN; TurboBlossomTree.HEART.slice(0, count).forEach(([x, y, z]) => this.card(cx + x, cy + 0.4 + y, cz + z, 3.4, 0.85)); }
    core(detail) { return this.coreTint === null ? [] : [this.solid(new this.three.IcosahedronGeometry(1, detail).scale(2.3, 0.85, 2.2).translate(TurboBlossomTree.CROWN[0], 6.7, 0), this.coreTint)]; }
    solid(source, hex) {
        const geometry = source.index ? source.toNonIndexed() : source, count = geometry.attributes.position.count, color = new this.three.Color(hex), colors = [], uvs = [];
        for (let k = 0; k < count; k++) {
            colors.push(color.r, color.g, color.b);
            uvs.push(TurboBlossomPictures.SOLID, 1 - TurboBlossomPictures.SOLID);
        }
        geometry.setAttribute("color", new this.three.Float32BufferAttribute(colors, 3));
        geometry.setAttribute("uv", new this.three.Float32BufferAttribute(uvs, 2));
        return geometry;
    }
}
TurboBlossomTree.CROWN = [2.4, 6.7, 0];
TurboBlossomTree.BOUGHS = 7;
TurboBlossomTree.CARDS = 3;
TurboBlossomTree.NEAR_M = 55;
TurboBlossomTree.BARK = 0x4B3A36;
TurboBlossomTree.LEAN_M = 2.4;
TurboBlossomTree.SPREAD_M = 4.6;
TurboBlossomTree.HEART = [[0, 0.3, 0], [1.3, 0, 0.7], [-1.2, 0.1, 0.8], [0.2, -0.1, -1.4], [-0.9, 0.7, -0.8], [1, 0.8, -0.7], [0.1, 0.9, 1.2], [0, 0.5, 0]];
class TurboFallenPetals {
    constructor(three, line, noise) {
        this.three = three;
        this.line = line;
        this.noise = noise;
    }
    static scattered(material) {
        material.onBeforeCompile = shader => {
            shader.vertexShader = "attribute float fall;\nvarying float vFall;\n" + shader.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\n\tvFall = fall;");
            shader.fragmentShader = "varying float vFall;\n" + shader.fragmentShader.replace("#include <map_fragment>", "vec3 petal = texture2D(map, vMapUv).rgb;\n\tfloat rank = petal.g / max(petal.b, 0.01), shown = petal.b * smoothstep(1.0 - vFall - 0.05, 1.04 - vFall, rank) * smoothstep(0.0, 0.08, vFall);\n\tdiffuseColor = vec4(diffuse * mix(vec3(0.42, 0.10, 0.18), vec3(0.70, 0.31, 0.42), petal.r / max(petal.b, 0.01)), min(1.0, shown + vFall * vFall * 0.16));\n\tif (diffuseColor.a < 0.01) discard;");
        };
        material.customProgramCacheKey = () => "fallenPetals";
        return material;
    }
    build(until, trees) {
        const edge = this.line.width / 2, wall = edge + TurboCourseLine.SHOULDER - 0.12, columns = [[wall, -0.02], [wall - 1.05, -0.02], [wall - 2.1, -0.02], [edge + 1.31, -0.02], [edge + 1.29, 0.15], [edge, 0.07], [edge - 0.05, 0.06], [edge - 1.4, 0.06], [edge - 2.9, 0.06], [edge - 4.6, 0.06], [0, 0.06]], parts = [];
        const cells = new Map(), key = (x, z) => Math.floor(x / 16) + "," + Math.floor(z / 16);
        trees.forEach(tree => { const x = tree.x + Math.cos(tree.rot) * TurboFallenPetals.LEAN_M * tree.sc, z = tree.z - Math.sin(tree.rot) * TurboFallenPetals.LEAN_M * tree.sc, at = key(x, z), spot = { ...tree, x, z }; cells.set(at, (cells.get(at) || []).concat([spot])); });
        const fallAt = (x, z) => {
            let sum = 0;
            for (let a = -1; a <= 1; a++)
                for (let b = -1; b <= 1; b++)
                    (cells.get(key(x + a * 16, z + b * 16)) || []).forEach(tree => { sum += Math.exp(-((tree.x - x) ** 2 + (tree.z - z) ** 2) / (TurboFallenPetals.REACH_M * tree.sc) ** 2); });
            return Math.min(0.94, sum * 0.95 * (0.55 + 0.9 * this.noise.at(x * 0.19, 6, z * 0.19)));
        };
        for (let from = 0; from < until; from += 60)
            [1, -1].forEach(side => {
                const to = Math.min(until, from + 60), spots = [], uvs = [], falls = [], normals = [], index = [], across = columns.length;
                for (let i = from; i <= to; i++)
                    columns.forEach(([off, up]) => { const e = this.line.edgeAt(i, side * off, up + TurboFallenPetals.LIFT); spots.push(e.x, e.y, e.z); uvs.push(e.x / TurboFallenPetals.TILE_M, e.z / TurboFallenPetals.TILE_M); falls.push(fallAt(e.x, e.z)); normals.push(0, 1, 0); });
                for (let row = 0; row < to - from; row++)
                    for (let k = 0; k < across - 1; k++) {
                        const a = row * across + k, b = a + across;
                        if (falls[a] + falls[a + 1] + falls[b] + falls[b + 1] < 0.12)
                            continue;
                        index.push(a, b, a + 1, a + 1, b, b + 1);
                    }
                if (!index.length)
                    return;
                const geometry = new this.three.BufferGeometry();
                geometry.setAttribute("position", new this.three.Float32BufferAttribute(spots, 3));
                geometry.setAttribute("normal", new this.three.Float32BufferAttribute(normals, 3));
                geometry.setAttribute("uv", new this.three.Float32BufferAttribute(uvs, 2));
                geometry.setAttribute("fall", new this.three.Float32BufferAttribute(falls, 1));
                parts.push(geometry.setIndex(index));
            });
        return parts;
    }
}
TurboFallenPetals.REACH_M = 4.3;
TurboFallenPetals.TILE_M = 3.4;
TurboFallenPetals.LEAN_M = 2.6;
TurboFallenPetals.LIFT = 0.028;
class TurboBlossomAvenue {
    constructor(line, model) {
        this.line = line;
        this.model = model;
    }
    get out() { return this.line.width / 2 + TurboCourseLine.SHOULDER + TurboBlossomAvenue.TREE_OUT; }
    stretches() { const until = this.line.indexAt(TurboBlossomAvenue.UNTIL), crossing = TurboTokyoTown.CROSSING; return this.line.ranges(i => i > 1 && i < until && Math.hypot(this.line.points[i].p.x - crossing.x, this.line.points[i].p.z - crossing.z) > 44); }
    spots() {
        const gate = this.line.indexAt(TurboTokyoTown.GATE_AT), found = [];
        this.stretches().forEach(([from, to]) => [1, -1].forEach(side => {
            for (let i = from + (side > 0 ? 0 : 2); i < to; i += TurboBlossomAvenue.TREE_EVERY) {
                if (Math.abs(i - gate) < 6)
                    continue;
                const s = this.line.points[i], e = this.line.edgeAt(i, side * this.out, 0);
                found.push({ x: e.x, z: e.z, turn: Math.atan2(side * s.n.z, -side * s.n.x) + TurboRandom.between(-0.45, 0.45), clear: this.out - 0.6 });
            }
        }));
        return found;
    }
    lanterns() {
        const m = this.model, off = this.line.width / 2 + TurboCourseLine.SHOULDER + 0.35, step = Math.max(1, Math.round(TurboBlossomAvenue.LANTERN_M / this.line.step)), gate = this.line.indexAt(TurboTokyoTown.GATE_AT), end = this.line.indexAt(TurboStreetFront.OLD_TOWN_UNTIL + 0.012);
        [1, -1].forEach(side => {
            let before = null;
            for (let i = 3, k = 0; i < end; i += step, k++) {
                const e = this.line.edgeAt(i, side * off, 0), sag = [0, 0.32, 0.42, 0.32][k % 4], at = [e.x, e.y + 3.7 - sag, e.z];
                if (Math.abs(i - gate) < 6 || this.line.near(e.x, e.z, off - 0.4)) {
                    before = null;
                    continue;
                }
                if (before)
                    m.rod(before, at, 0.025, 0x3A2F2C, 3);
                if (k % 4 === 0) {
                    m.pillar(0.09, 0.07, 3.8, e.x, e.y, e.z, 0x5B3A2C, 6);
                    m.box(0.24, 0.1, 0.24, e.x, e.y + 3.75, e.z, 0x2E211C);
                }
                else {
                    m.pillar(0.2, 0.27, 0.3, e.x, at[1] - 0.62, e.z, k % 2 ? 0xF58FB2 : 0xFFF1E0, 8);
                    m.pillar(0.27, 0.2, 0.3, e.x, at[1] - 0.32, e.z, k % 2 ? 0xF9A6C2 : 0xFFF8EC, 8);
                    m.box(0.24, 0.06, 0.24, e.x, at[1] - 0.03, e.z, 0x2E211C);
                    m.box(0.2, 0.06, 0.2, e.x, at[1] - 0.67, e.z, 0x2E211C);
                }
                before = at;
            }
        });
        return m.take();
    }
}
TurboBlossomAvenue.TREE_EVERY = 5;
TurboBlossomAvenue.TREE_OUT = 2.5;
TurboBlossomAvenue.LANTERN_M = 2.7;
TurboBlossomAvenue.TOWN_Z = -440;
TurboBlossomAvenue.UNTIL = 0.2;
