"use strict";
class TurboRockSurface {
    constructor(three, shapes) {
        this.three = three;
        this.shapes = shapes;
        this.tone = new three.Color();
        this.moss = new three.Color(TurboRockSurface.MOSS);
    }
    rough(x, y, z) { return this.soft(x, y, z) * 0.6 + this.soft(x * 2.3 + 5, y * 2.3, z * 2.3) * 0.28 + this.soft(x * 5.1, y * 5.1 + 3, z * 5.1) * 0.12; }
    sheet(rows, columns, spot, bright, mossy, flip) {
        const positions = [], colors = [], index = [], across = columns + 1;
        for (let r = 0; r <= rows; r++)
            for (let c = 0; c <= columns; c++)
                positions.push(...spot(r, c));
        for (let r = 0; r < rows; r++)
            for (let c = 0; c < columns; c++) {
                const a = r * across + c, b = a + 1, d = a + across, e = d + 1;
                if (flip)
                    index.push(a, d, b, b, d, e);
                else
                    index.push(a, b, d, b, e, d);
            }
        const geometry = new this.three.BufferGeometry();
        geometry.setAttribute("position", new this.three.Float32BufferAttribute(positions, 3));
        geometry.setIndex(index);
        geometry.computeVertexNormals();
        const normals = geometry.attributes.normal;
        for (let i = 0; i < normals.count; i++) {
            const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2], band = this.rough(x * 0.16, y * 0.55, z * 0.16), stones = TurboRockSurface.STONE;
            this.tone.setHex(stones[Math.min(stones.length - 1, Math.floor(band * 1.15 * stones.length))]).multiplyScalar(bright * (0.55 + 0.9 * this.rough(x * 0.7, y * 0.7, z * 0.7)));
            this.tone.lerp(this.moss, mossy * TurboIslandLand.smooth(normals.getY(i) + (this.rough(x * 0.3, 1, z * 0.3) - 0.5) * 0.8, 0.28, 0.62));
            colors.push(this.tone.r, this.tone.g, this.tone.b);
        }
        geometry.setAttribute("color", new this.three.Float32BufferAttribute(colors, 3));
        return geometry;
    }
    soft(x, y, z) {
        const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z), a = TurboIslandLand.smooth(x - cx, 0, 1), b = TurboIslandLand.smooth(y - cy, 0, 1), c = TurboIslandLand.smooth(z - cz, 0, 1), h = (p, q, r) => this.shapes.hash3(cx + p, cy + q, cz + r);
        const layer = (r) => (h(0, 0, r) * (1 - a) + h(1, 0, r) * a) * (1 - b) + (h(0, 1, r) * (1 - a) + h(1, 1, r) * a) * b;
        return layer(0) * (1 - c) + layer(1) * c;
    }
}
TurboRockSurface.STONE = [0x5A5049, 0x6B5C50, 0x453E3A, 0x77604E];
TurboRockSurface.MOSS = 0x47703A;
class TurboRockVault {
    constructor(three, line, shapes) {
        this.three = three;
        this.line = line;
        this.shapes = shapes;
        this.surface = new TurboRockSurface(three, shapes);
    }
    wallSpot(i, k, height) {
        const angle = -0.1 + (Math.PI + 0.2) * k / TurboRockVault.RING, s = this.line.points[i], lump = this.surface.rough(i * 0.2, k * 0.34, 0) - 0.5, out = Math.cos(angle) * (TurboRockVault.HALF + lump * 1.6 + 0.5);
        return [s.p.x + s.n.x * out, s.p.y - 0.6 + Math.max(-0.4, Math.sin(angle)) * (height + lump * 1.9), s.p.z + s.n.z * out];
    }
    onWall(i, side, up, height) {
        const { RING, PROUD_M } = TurboRockVault, s = this.line.points[i], column = (n) => this.wallSpot(i, side > 0 ? n : RING - n, height), wanted = s.p.y + up;
        let n = 1;
        while (n < RING / 2 && column(n)[1] < wanted)
            n++;
        const a = column(n - 1), b = column(n), t = Math.max(0, Math.min(1, (wanted - a[1]) / (b[1] - a[1] || 1)));
        return [0, 1, 2].map(axis => a[axis] + (b[axis] - a[axis]) * t - side * PROUD_M * [s.n.x, 0, s.n.z][axis]);
    }
    build(from, to, thickness, height, rough) {
        const ring = TurboRockVault.RING, half = TurboRockVault.HALF;
        const place = (i, k, layer) => {
            const angle = -0.1 + (Math.PI + 0.2) * k / ring, s = this.line.points[i], c = Math.cos(angle), up = Math.max(-0.4, Math.sin(angle)), swell = Math.min(1, 0.55 + Math.min(i - from, to - i) / 9);
            const lump = this.surface.rough(i * 0.2 + layer * 9, k * 0.34, layer * 3) - 0.5, thick = layer * thickness * swell, wide = half + thick + lump * (layer ? rough * 2.6 : 1.6) + (layer ? 0 : 0.5), tall = height + thick + lump * (layer ? rough * 2.6 : 1.9);
            const along = i === from || i === to ? (this.surface.rough(k * 0.5, layer * 2, i) - 0.5) * rough * 2 : 0;
            return [s.p.x + s.n.x * c * wide + s.t.x * along, s.p.y - (layer ? 2.8 : 0.6) + up * tall, s.p.z + s.n.z * c * wide + s.t.z * along];
        };
        return [
            this.surface.sheet(to - from, ring, (r, k) => place(from + r, k, 1), 1, 1, false), this.surface.sheet(to - from, ring, (r, k) => place(from + r, k, 0), 1.15, 0, true),
            this.surface.sheet(3, ring, (r, k) => place(from, k, r / 3), 0.9, 0.4, false), this.surface.sheet(3, ring, (r, k) => place(to, k, r / 3), 0.9, 0.4, true)
        ];
    }
    gloom(from, to, fade) {
        const positions = [], colors = [], index = [];
        for (let i = from - fade; i <= to + fade; i++) {
            const dark = TurboIslandLand.smooth(Math.min(i - from + fade, to + fade - i), 0, fade * 2) * 0.72;
            [1, -1].forEach(side => { const e = this.line.edgeAt(i, side * 13.2, 0.17); positions.push(e.x, e.y, e.z); colors.push(0.03, 0.014, 0.008, dark); });
            if (i > from - fade) {
                const a = (i - from + fade) * 2;
                index.push(a - 2, a - 1, a, a - 1, a + 1, a);
            }
        }
        const geometry = new this.three.BufferGeometry();
        geometry.setAttribute("position", new this.three.Float32BufferAttribute(positions, 3));
        geometry.setAttribute("color", new this.three.Float32BufferAttribute(colors, 4));
        return geometry.setIndex(index);
    }
    lava(from, to, height) {
        const positions = [];
        [1, -1].forEach(side => {
            for (let lane = 0; lane < 2; lane++)
                for (let i = from + 3; i < to - 3; i++) {
                    if (this.shapes.hash3(Math.floor(i / 5), lane, side) < 0.3)
                        continue;
                    const spot = (n, up) => this.onWall(n, side, 0.9 + lane * 2.1 + Math.sin(n * 0.9 + lane * 2 + side) * 0.6 + up, height);
                    const thin = 0.1 + 0.16 * this.shapes.hash3(i, lane, side), next = 0.1 + 0.16 * this.shapes.hash3(i + 1, lane, side), a = spot(i, -thin), b = spot(i + 1, -next), c = spot(i + 1, next), d = spot(i, thin);
                    (side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).forEach(p => positions.push(...p));
                }
        });
        const geometry = new this.three.BufferGeometry();
        geometry.setAttribute("position", new this.three.Float32BufferAttribute(positions, 3));
        geometry.computeVertexNormals();
        return geometry;
    }
}
TurboRockVault.RING = 30;
TurboRockVault.HALF = 13.4;
TurboRockVault.PROUD_M = 0.12;
class TurboIslandProps {
    constructor(three, model, shapes) {
        this.three = three;
        this.model = model;
        this.shapes = shapes;
    }
    umbrella(first, second) {
        const m = this.model, slices = 10, tilt = TurboRandom.between(-0.16, 0.16);
        m.pillar(0.045, 0.045, 2.5, 0, 0, 0, 0xE8E2D2, 5);
        for (let k = 0; k < slices; k++)
            m.add(new this.three.CylinderGeometry(0.05, 1.75, 0.62, 1, 1, true, k / slices * Math.PI * 2, Math.PI * 2 / slices).rotateZ(tilt).translate(0, 2.35, 0), k % 2 ? first : second);
        [-1, 1].forEach(side => { m.box(0.7, 0.14, 1.9, side * 1.15, 0.28, 0.4, 0xF3EFE6); m.add(new this.three.BoxGeometry(0.7, 0.12, 0.85).rotateX(-0.7).translate(side * 1.15, 0.62, -0.75), 0xF3EFE6); m.box(0.78, 0.04, 1.5, side * 1.15, 0.43, 0.5, side > 0 ? first : 0x4FA6B8); });
    }
    surfRack() {
        const m = this.model, boards = [0xF2C94C, 0xE4572E, 0x2A9D8F, 0xF7F4EC, 0x3C6FB0, 0xEB8FB0, 0xF7F4EC, 0x57B894];
        [-3, 3].forEach(x => m.box(0.14, 1.7, 0.14, x, 0, 0, 0x7A5A3E));
        m.box(6.4, 0.12, 0.12, 0, 1.2, 0, 0x7A5A3E);
        boards.forEach((hex, k) => m.add(new this.three.SphereGeometry(1, 8, 8).scale(0.29, 1.42, 0.05).rotateX(-0.2).translate(-2.7 + k * 0.77, 1.36, 0.24), hex));
    }
    lifeguard() {
        const m = this.model;
        [-1, 1].forEach(a => [-1, 1].forEach(b => m.add(new this.three.BoxGeometry(0.18, 2.7, 0.18).translate(a * 1.15, 1.3, b * 1.05), 0xDAD4C4)));
        m.box(3.4, 0.18, 3.2, 0, 2.55, 0, 0xCFC7B4);
        m.box(2.3, 2, 2, 0, 2.7, -0.4, 0xF0C22F);
        m.box(1.7, 0.9, 0.1, 0, 3.4, 0.62, 0x2C3E48);
        m.roof(3.4, 3.4, 0.8, 1, 0, 4.7, 0, 0xD8472B);
        m.add(new this.three.BoxGeometry(0.9, 0.1, 4).rotateX(0.72).translate(0, 1.3, 2.9), 0xBFB59E);
    }
    turtle() {
        const m = this.model, skin = 0x6D7A4C, shell = [0x5B4A2C, 0x6F5A33, 0x4C4027];
        const dome = new this.three.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.78, 0.44, 1).translate(0, 0.16, 0).toNonIndexed(), faces = dome.attributes.position.count / 6;
        m.add(dome, 0xFFFFFF);
        const colors = dome.attributes.color, c = new this.three.Color();
        for (let f = 0; f < faces; f++) {
            c.setHex(shell[f * 7 % 3]);
            for (let k = 0; k < 6; k++)
                c.toArray(colors.array, (f * 6 + k) * 3);
        }
        m.add(new this.three.CylinderGeometry(0.86, 0.8, 0.12, 12).scale(1, 1, 1.24).translate(0, 0.15, 0), 0x8C7A48);
        m.add(new this.three.SphereGeometry(0.23, 8, 6).scale(0.9, 0.8, 1.35).translate(0, 0.28, 1.35), skin);
        m.add(new this.three.CylinderGeometry(0.13, 0.17, 0.5, 7).rotateX(1.35).translate(0, 0.22, 1.05), skin);
        [-1, 1].forEach(side => { m.add(new this.three.SphereGeometry(1, 7, 4).scale(0.68, 0.06, 0.25).rotateY(side * 0.6).translate(side * 1.15, 0.12, 0.6), skin); m.add(new this.three.SphereGeometry(1, 6, 4).scale(0.36, 0.05, 0.18).rotateY(side * -0.7).translate(side * 0.72, 0.1, -0.95), skin); });
    }
    catamaran(sail) {
        const m = this.model;
        [-1.7, 1.7].forEach(x => m.add(new this.three.SphereGeometry(1, 8, 6).scale(0.55, 0.62, 5.6).translate(x, 0.3, 0), 0xF4F1EA));
        m.box(3.6, 0.16, 5, 0, 0.75, 0, 0xCDBB95);
        m.pillar(0.11, 0.07, 11.5, 0, 0.8, 0.8, 0xD9D6CE, 6);
        const triangle = (points, hex) => { const g = new this.three.BufferGeometry(); g.setAttribute("position", new this.three.Float32BufferAttribute(points.concat(points.slice(6, 9), points.slice(3, 6), points.slice(0, 3)), 3)); g.computeVertexNormals(); m.add(g, hex); };
        triangle([0, 1.6, 0.6, 0, 11.8, 0.7, 0.9, 1.9, -4.8], sail);
        triangle([0, 1.5, 5, 0, 10.4, 1, -0.7, 1.6, 1.2], 0xF7F3EA);
    }
    outrigger(hull) { const m = this.model; m.add(new this.three.SphereGeometry(1, 8, 6).scale(0.42, 0.4, 5).translate(0, 0.25, 0), hull); m.add(new this.three.SphereGeometry(1, 6, 5).scale(0.17, 0.17, 2.4).translate(2.3, 0.12, 0.3), 0xF0E7D2); [-1.2, 1.7].forEach(z => m.box(2.5, 0.09, 0.1, 1.15, 0.6, z, 0x8A6A46)); }
    lighthouse() {
        const m = this.model, white = 0xF3F0E8, red = 0xB5382E;
        m.pillar(3.9, 3.9, 8.2, 0, -7, 0, 0xB9B2A4, 20);
        m.box(7.6, 7.4, 5.6, -8.2, -7, 1, 0xB9B2A4);
        m.pillar(3, 2.2, 13, 0, 1.2, 0, white, 24);
        m.pillar(3.1, 3.1, 0.4, 0, 14.2, 0, 0x4A4C50, 20);
        m.pillar(1.75, 1.75, 2.5, 0, 14.6, 0, 0x9CC1CE, 12);
        m.pillar(2.2, 0.3, 1.8, 0, 17.1, 0, red, 20);
        m.add(new this.three.SphereGeometry(0.34, 8, 6).translate(0, 19.1, 0), red);
        for (let k = 0; k < 14; k++) {
            const a = k / 14 * Math.PI * 2;
            m.box(0.07, 1, 0.07, Math.cos(a) * 2.95, 14.6, Math.sin(a) * 2.95, 0x4A4C50);
        }
        m.add(new this.three.TorusGeometry(2.95, 0.05, 4, 24).rotateX(Math.PI / 2).translate(0, 15.6, 0), 0x4A4C50);
        [[0, 4], [0.5, 8.5]].forEach(([a, y]) => m.add(new this.three.BoxGeometry(0.9, 1.5, 0.4).translate(0, y, 2.55 - y * 0.03).rotateY(a), 0x33424C));
        m.box(7, 3.1, 5, -8.2, 0.2, 1, white);
        m.roof(8.4, 6.4, 1.9, 4, -8.2, 3.3, 1, red);
        m.box(1, 2.1, 0.12, -7.4, 0.3, 3.5, 0x40525C);
        m.box(1.3, 1.1, 0.12, -9.8, 1.4, 3.5, 0x40525C);
    }
    boulder(size, hex) { this.model.add(this.shapes.lumpy(new this.three.IcosahedronGeometry(size, 1).scale(1, 0.72, 0.9), 0.36), hex, 0.22); }
    torch() { const m = this.model; m.pillar(0.09, 0.07, 2.7, 0, 0, 0, 0x6B4A30, 6); m.pillar(0.12, 0.24, 0.42, 0, 2.6, 0, 0x3D2D22, 8); m.add(new this.three.ConeGeometry(0.17, 0.55, 7).translate(0, 3.28, 0), 0xFFB347); }
}
class TurboFallsCliff {
    constructor(land, surface) {
        this.land = land;
        this.surface = surface;
        this.sideX = -TurboHawaiiPlan.FALLS.faceZ;
        this.sideZ = TurboHawaiiPlan.FALLS.faceX;
    }
    spot(shift, out, y) { const F = TurboHawaiiPlan.FALLS; return [F.x + F.faceX * out + this.sideX * shift, y, F.z + F.faceZ * out + this.sideZ * shift]; }
    groundAt(shift, out) { const [x, , z] = this.spot(shift, out, 0); return this.land.heightAt(x, z); }
    rim(shift) { return this.groundAt(shift, TurboFallsCliff.RIM_M); }
    wallAt(shift, y) {
        let out = TurboFallsCliff.RIM_M;
        while (out < TurboFallsCliff.SEARCH_M && this.groundAt(shift, out) > y)
            out += 0.25;
        return out;
    }
    bulge(shift, y) {
        const edge = 1 - Math.pow(Math.min(1, Math.abs(shift) / TurboFallsCliff.HALF_M), 3);
        return (0.5 + 3.4 * this.surface.rough(shift * 0.21, y * 0.09, 4)) * edge - 1.6 * (1 - edge);
    }
    rock() {
        const rows = 26, columns = 34, { HALF_M, POOL } = TurboFallsCliff;
        return this.surface.sheet(rows, columns, (r, k) => {
            const t = r / rows, shift = (k / columns * 2 - 1) * HALF_M, y = this.rim(shift) - 0.6 + (POOL.level - 2 - this.rim(shift)) * t;
            return this.spot(shift, this.wallAt(shift, y) + (r ? this.bulge(shift, y) : -2.5), y);
        }, 0.95, 1, true);
    }
    stream(shift) {
        const steps = 22, top = this.rim(shift) - 0.4, path = [-7, -3.5].map(back => this.spot(shift, TurboFallsCliff.RIM_M + back, this.groundAt(shift, TurboFallsCliff.RIM_M + back) + 0.2));
        let out = TurboFallsCliff.RIM_M;
        for (let k = 0; k <= steps; k++) {
            const y = top + (TurboFallsCliff.POOL.level - top) * k / steps;
            out = Math.max(out, ...[-1.5, 0, 1.5].map(near => this.wallAt(shift + near, y) + Math.max(0, this.bulge(shift + near, y))));
            path.push(this.spot(shift, out + 0.5, y));
        }
        return path;
    }
}
TurboFallsCliff.RIM_M = 24;
TurboFallsCliff.SEARCH_M = 58;
TurboFallsCliff.HALF_M = 21;
TurboFallsCliff.POOL = { level: 17.7, radius: 11.5, bank: 15, deep: 3.4 };
class TurboFallingWater {
    constructor(three, tex, land, shapes, painted) {
        const F = TurboHawaiiPlan.FALLS, sideX = -F.faceZ, sideZ = F.faceX;
        this.group = new three.Group();
        this.flow = tex.cityCanvas(128, 512, (c, w, h) => {
            c.clearRect(0, 0, w, h);
            for (let i = 0; i < 420; i++) {
                const x = TurboRandom.between(6, w - 6), y = TurboRandom.between(-60, h), long = TurboRandom.between(40, 190);
                c.fillStyle = "rgba(" + (Math.random() < 0.75 ? "255,255,255" : "176,208,222") + "," + TurboRandom.between(0.1, 0.42).toFixed(2) + ")";
                [0, -h, h].forEach(o => c.fillRect(x, y + o, TurboRandom.between(1, 4), long));
            }
            const edge = c.createLinearGradient(0, 0, w, 0);
            edge.addColorStop(0, "rgba(0,0,0,1)");
            edge.addColorStop(0.16, "rgba(0,0,0,0)");
            edge.addColorStop(0.84, "rgba(0,0,0,0)");
            edge.addColorStop(1, "rgba(0,0,0,1)");
            c.globalCompositeOperation = "destination-out";
            c.fillStyle = edge;
            c.fillRect(0, 0, w, h);
        });
        this.flow.wrapS = this.flow.wrapT = three.RepeatWrapping;
        const sheet = new three.MeshLambertMaterial({ map: this.flow, transparent: true, depthWrite: false, side: three.DoubleSide, emissive: 0x6E7E86, emissiveMap: this.flow });
        sheet.forceSinglePass = true;
        const cliff = new TurboFallsCliff(land, new TurboRockSurface(three, shapes)), { level, radius, bank, deep } = TurboFallsCliff.POOL;
        const face = new three.Mesh(cliff.rock(), painted);
        face.receiveShadow = true;
        this.group.add(face);
        [[0, 9.5], [-9, 3], [7.6, 2.2]].forEach(([shift, width]) => {
            const positions = [], uvs = [], index = [], path = cliff.stream(shift), last = path.length - 1;
            let run = 0;
            path.forEach(([x, y, z], k) => {
                const spread = width * (0.9 + 0.35 * k / last) / 2;
                if (k)
                    run += Math.hypot(x - path[k - 1][0], y - path[k - 1][1], z - path[k - 1][2]);
                [-1, 1].forEach(side => { positions.push(x + sideX * side * spread, y, z + sideZ * side * spread); uvs.push(side < 0 ? 0 : 1, -run / 26); });
                if (k < last) {
                    const c = k * 2;
                    index.push(c, c + 2, c + 1, c + 1, c + 2, c + 3);
                }
            });
            const g = new three.BufferGeometry();
            g.setAttribute("position", new three.Float32BufferAttribute(positions, 3));
            g.setAttribute("uv", new three.Float32BufferAttribute(uvs, 2));
            g.setIndex(index);
            g.computeVertexNormals();
            const mesh = new three.Mesh(g, sheet);
            mesh.renderOrder = TurboScenery.DRAW_LAST + 2;
            this.group.add(mesh);
        });
        const pool = new three.Mesh(new three.CircleGeometry(radius, 30).rotateX(-Math.PI / 2), new three.MeshStandardMaterial({ color: 0x3E8F88, roughness: 0.12, metalness: 0.1 }));
        pool.position.set(F.poolX, level, F.poolZ);
        this.group.add(pool);
        const shore = new three.Mesh(new three.CylinderGeometry(radius, bank, deep, 30, 1, true), new three.MeshStandardMaterial({ color: 0x5B554D, roughness: 0.95 }));
        shore.position.set(F.poolX, level - deep / 2 + 0.04, F.poolZ);
        shore.receiveShadow = true;
        this.group.add(shore);
        const puff = tex.cityCanvas(64, 64, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2); g.addColorStop(0, "rgba(255,255,255,0.6)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, w, w); });
        [-4, 0.5, 5].forEach((shift, k) => { const mist = new three.Sprite(new three.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, opacity: 0.55 })); mist.scale.set(13, 7 + k, 1); const [x, y, z] = cliff.spot(shift, F.radius + 9, level + 2.2); mist.position.set(x, y, z); this.group.add(mist); });
    }
    pour(seconds) { this.flow.offset.y = (seconds * 0.55) % 1; }
}
