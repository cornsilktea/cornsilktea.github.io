"use strict";
class TurboPaintedModel {
    constructor(three, mergeGeometries) {
        this.three = three;
        this.mergeGeometries = mergeGeometries;
        this.parts = [];
        this.color = new three.Color();
    }
    get empty() { return !this.parts.length; }
    add(source, hex, uneven = 0) {
        const geometry = source.index ? source.toNonIndexed() : source, count = geometry.attributes.position.count, colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 3) {
            this.color.setHex(hex).multiplyScalar(1 - Math.random() * uneven);
            for (let k = 0; k < 3; k++)
                this.color.toArray(colors, (i + k) * 3);
        }
        geometry.setAttribute("color", new this.three.BufferAttribute(colors, 3));
        Object.keys(geometry.attributes).filter(name => !["position", "normal", "color"].includes(name)).forEach(name => geometry.deleteAttribute(name));
        this.parts.push(geometry);
        return geometry;
    }
    box(w, h, d, x, y, z, hex) { return this.add(new this.three.BoxGeometry(w, h, d).translate(x, y + h / 2, z), hex); }
    pillar(r0, r1, h, x, y, z, hex, sides = 10) { return this.add(new this.three.CylinderGeometry(r1, r0, h, sides).translate(x, y + h / 2, z), hex); }
    roof(w, d, h, ridge, x, y, z, hex) {
        const a = w / 2, b = d / 2, r = ridge / 2, p = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-r, h, 0], [r, h, 0]];
        const faces = [[3, 2, 5], [3, 5, 4], [1, 0, 4], [1, 4, 5], [0, 3, 4], [2, 1, 5], [0, 1, 2], [0, 2, 3]], geometry = new this.three.BufferGeometry();
        geometry.setAttribute("position", new this.three.Float32BufferAttribute(faces.flat().flatMap(i => p[i]), 3));
        geometry.computeVertexNormals();
        return this.add(geometry.translate(x, y, z), hex);
    }
    take(matrix) {
        const merged = this.mergeGeometries(this.parts);
        this.parts.length = 0;
        return matrix ? merged.applyMatrix4(matrix) : merged;
    }
}
class TurboIslandHome {
    constructor(model) {
        this.model = model;
    }
    build() {
        const pick = (items) => items[(Math.random() * items.length) | 0], wall = pick(TurboIslandHome.WALLS), roof = pick(TurboIslandHome.ROOFS), two = Math.random() < 0.3;
        const w = TurboRandom.between(10, 13.5), d = TurboRandom.between(6.8, 8.2), h = two ? 5.7 : 3.1, side = Math.random() < 0.5 ? 1 : -1, m = this.model;
        m.box(w + 0.5, 6, d + 0.5, 0, -5.5, 0, 0x8E877B);
        m.box(w, h, d, 0, 0.5, 0, wall);
        m.roof(w + 1.9, d + 1.9, 2.1, w * 0.52, 0, h + 0.45, 0, roof);
        const wingW = w * 0.42, wingX = side * (w / 2 - wingW / 2);
        m.box(wingW + 0.4, 6, 4, wingX, -5.5, d / 2 + 2, 0x8E877B);
        m.box(wingW, 2.9, 4, wingX, 0.5, d / 2 + 1.8, wall);
        m.roof(6.4, wingW + 1.4, 1.7, 5, 0, 0, 0, roof).rotateY(Math.PI / 2).translate(wingX, 3.35, d / 2 + 2.2);
        this.porch(-side * (w * 0.21), d / 2, w * 0.52, roof);
        this.windows(w, d, h, side, wingX, wingW);
        if (Math.random() < 0.6) {
            m.box(3.4, 5, 9, wingX, -4.98, d / 2 + 8.2, 0xB6B0A4);
            if (Math.random() < 0.6)
                this.parkedCar(wingX, d / 2 + 8);
        }
        if (Math.random() < 0.4)
            m.box(1.6, 0.2, 2.4, -side * w * 0.22, h + 1.9, -1.4, 0x23364A);
    }
    porch(x, z, w, roof) {
        const m = this.model;
        m.box(w - 0.3, 5.8, 2.3, x, -5.5, z + 1.3, 0x7D7669);
        m.box(w, 0.25, 2.6, x, 0.3, z + 1.3, TurboIslandHome.WOOD);
        m.box(w + 0.5, 0.18, 3, x, 3.05, z + 1.4, roof);
        [-1, 0, 1].forEach(k => m.box(0.17, 2.6, 0.17, x + k * (w / 2 - 0.2), 0.5, z + 2.5, TurboIslandHome.TRIM));
        m.box(w * 0.36, 0.1, 0.1, x - w * 0.3, 1.35, z + 2.5, TurboIslandHome.TRIM);
        m.box(1.05, 2.2, 0.12, x + w * 0.12, 0.55, z + 0.03, 0x7B4A33);
        m.box(2, 5.2, 1, x + w * 0.12, -4.98, z + 3, 0x9B948A);
    }
    windows(w, d, h, side, wingX, wingW) {
        const pane = (x, y, z, ww, hh, across) => {
            this.model.box(across ? ww + 0.3 : 0.12, hh + 0.3, across ? 0.12 : ww + 0.3, x, y - 0.15, z, TurboIslandHome.TRIM);
            this.model.box(across ? ww : 0.2, hh, across ? 0.2 : ww, x, y, z, TurboIslandHome.GLASS);
        };
        pane(-side * w * 0.36, 1.35, d / 2, 1.7, 1.25, true);
        pane(wingX, 1.35, d / 2 + 3.8, Math.min(2.6, wingW - 1), 1.3, true);
        [-1, 1].forEach(s => { pane(s * w / 2, 1.35, -d * 0.2, 1.5, 1.2, false); pane(s * w * 0.25, 1.35, -d / 2, 1.8, 1.2, true); });
        if (h > 4)
            [-0.32, 0, 0.32].forEach(k => pane(k * w, 4, d / 2, 1.5, 1.2, true));
    }
    parkedCar(x, z) {
        const paint = [0xB8BCC0, 0x3C4650, 0xA33A32, 0xE8E6E0, 0x3F6480][(Math.random() * 5) | 0], m = this.model;
        m.box(1.85, 0.62, 4.3, x, 0.35, z, paint);
        m.box(1.6, 0.55, 2.2, x, 0.95, z - 0.2, 0x26303A);
        m.box(1.5, 0.08, 1.9, x, 1.48, z - 0.2, paint);
        [-1, 1].forEach(a => [-1, 1].forEach(b => m.box(0.25, 0.6, 0.65, x + a * 0.85, 0.02, z + b * 1.35, 0x1A1B1D)));
    }
}
TurboIslandHome.WALLS = [0xEDE6D6, 0xC9D3C0, 0xD9C7A4, 0xB9C9CC, 0xE2D2C0, 0xF1EFE8, 0xC6B79C, 0xD7B7A0];
TurboIslandHome.ROOFS = [0x5D5148, 0x7A4B38, 0x4E5654, 0x8A8178, 0x6A3F33, 0x4A4640];
TurboIslandHome.TRIM = 0xF4F1EA;
TurboIslandHome.GLASS = 0x2F3E48;
TurboIslandHome.WOOD = 0x6E5238;
class TurboResortHotels {
    constructor(three, model, shapes) {
        this.three = three;
        this.model = model;
        this.shapes = shapes;
        this.rooms = [];
    }
    tower(plan) {
        const { w, d, floors, tint, rail } = plan, F = TurboResortHotels.FLOOR, m = this.model, bays = Math.round(w / TurboResortHotels.BAY), bay = w / bays, bow = plan.bow || 0, base = 7, H = floors * F;
        const curve = (x) => bow * (1 - (2 * x / w) ** 2), segments = bow ? bays : 1, segment = w / segments;
        for (let s = 0; s < segments; s++) {
            const x = -w / 2 + segment * (s + 0.5), z = curve(x), turn = bow ? Math.atan2(curve(x + 0.5) - curve(x - 0.5), 1) : 0;
            this.rooms.push(this.shapes.scaleBoxUv(new this.three.BoxGeometry(segment + (bow ? 0.35 : 0), H, d), segment, H, d, bay, F).translate(0, H / 2 + base, 0).rotateY(-turn).translate(x, 0, z));
            for (let k = 0; k <= floors; k++) {
                const slab = new this.three.BoxGeometry(segment + 0.4, 0.34, d + 3.3).translate(0, base + k * F, 0).rotateY(-turn).translate(x, 0, z);
                m.add(slab, tint);
                if (k < floors)
                    [1, -1].forEach(side => m.add(new this.three.BoxGeometry(segment + 0.2, 0.86, 0.09).translate(0, base + k * F + 0.62, side * (d / 2 + 1.6)).rotateY(-turn).translate(x, 0, z), rail));
            }
        }
        for (let k = 0; k <= bays; k++) {
            const x = -w / 2 + k * bay;
            [1, -1].forEach(side => m.box(0.3, H, 1.7, x, base, curve(x) + side * (d / 2 + 0.82), tint));
        }
        if (!bow)
            [-1, 1].forEach(side => m.box(0.8, H + 1, d + 0.4, side * (w / 2 + 0.2), base, 0, tint));
        m.box(w * 0.34, 4.2, d * 0.6, w * 0.12, base + H, bow, tint);
        m.box(w * 0.1, 2.2, d * 0.4, -w * 0.24, base + H, bow * 0.7, 0x9A9A96);
        this.podium(w, d, base, bow, tint);
    }
    podium(w, d, base, bow, tint) {
        const m = this.model;
        m.box(w + 5, base + 3, d + 8, 0, -3, bow * 0.5, tint);
        m.box(w + 6.2, 0.7, d + 9.4, 0, base - 0.3, bow * 0.5, 0xF2EEE4);
        const front = d / 2 + 4 + bow * 0.5;
        for (let k = 0, n = Math.round(w / 6); k < n; k++)
            m.box(w / n - 1.1, 4.2, 0.3, -w / 2 + (k + 0.5) * w / n, 0.7, front, 0x3A5360);
        m.box(13, 0.5, 6.5, 0, 4.6, front + 3, 0xF5F1E6);
        [-5.6, 5.6].forEach(x => m.pillar(0.32, 0.32, 4.8, x, 0, front + 5.6, 0xF5F1E6));
    }
    pinkPalace() {
        const m = this.model, pink = 0xE9A6A0, pale = 0xF4C6BE, roof = 0x9A5A46, w = 62, d = 15, h = 19;
        this.rooms.push(this.shapes.scaleBoxUv(new this.three.BoxGeometry(w - 1, h - 5, d - 0.6), w, h - 5, d, 4.4, 3.5).translate(0, 5 + (h - 5) / 2, 0));
        m.box(w, 5, d, 0, 0, 0, pink);
        m.box(w + 1, 0.8, d + 1, 0, h, 0, pale);
        for (let k = 0; k <= 14; k++)
            [1, -1].forEach(side => m.box(1.9, h - 5, 0.9, -w / 2 + k * w / 14, 5, side * (d / 2 - 0.2), pink));
        for (let floor = 0; floor < 5; floor++)
            [1, -1].forEach(side => m.box(w, 0.9, 0.7, 0, 5 + floor * 3.5, side * (d / 2 - 0.15), pink));
        [-1, 1].forEach(side => {
            m.box(12, h + 4, d + 6, side * (w / 2 - 2), 0, 1.5, pink);
            m.roof(13.6, d + 7.6, 2.6, 4, side * (w / 2 - 2), h + 4, 1.5, roof);
            for (let floor = 0; floor < 5; floor++)
                [-3, 0, 3].forEach(x => m.box(1.5, 2, 0.3, side * (w / 2 - 2) + x, 4.4 + floor * 3.5, d / 2 + 4.45, 0x4B4A50));
        });
        m.box(11, h + 7, d + 3, 0, 0, 0, pink);
        m.box(7, 6.5, 7, 0, h + 7, 0, pale);
        m.add(new this.three.SphereGeometry(3.7, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, h + 13.4, 0), roof);
        m.pillar(0.12, 0.06, 5, 0, h + 16.6, 0, 0xF4F0E6, 6);
        for (let k = 0; k < 9; k++) {
            const x = -24 + k * 6;
            m.box(4, 3, 0.4, x, 0.2, d / 2 + 0.1, 0x57424A);
            m.add(new this.three.CylinderGeometry(2, 2, 0.42, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(x, 3.2, d / 2 + 0.1), 0x57424A);
        }
    }
    colonial() {
        const m = this.model, white = 0xF4F1EA, roof = 0x6B7275, w = 58, d = 15, h = 17;
        this.rooms.push(this.shapes.scaleBoxUv(new this.three.BoxGeometry(w, h - 4.4, d), w, h - 4.4, d, 3.9, 4.2).translate(0, 4.4 + (h - 4.4) / 2, 0));
        m.box(w, 4.4, d, 0, 0, 0, 0xD9DAD4);
        m.roof(w + 3, d + 5, 4.6, w * 0.8, 0, h, 0, roof);
        for (let floor = 0; floor <= 3; floor++)
            m.box(w + 1.4, 0.45, d + 3, 0, 4.2 + floor * 4.2, 0, white);
        for (let k = 0; k <= 15; k++)
            [1, -1].forEach(side => m.pillar(0.24, 0.2, h, -w / 2 + k * w / 15, 0, side * (d / 2 + 1.2), white, 8));
        for (let floor = 0; floor < 3; floor++)
            [1, -1].forEach(side => m.box(w, 0.8, 0.1, 0, 5 + floor * 4.2, side * (d / 2 + 1.25), white));
        m.box(18, 0.7, 9, 0, 9.4, d / 2 + 5, white);
        [-7.6, -4, 4, 7.6].forEach(x => m.pillar(0.65, 0.52, 9.4, x, 0, d / 2 + 8.4, white, 14));
        m.roof(19.4, 10, 3.2, 0.1, 0, 10.1, d / 2 + 5, roof);
        [-1, 1].forEach(side => { m.box(11, h + 1, d + 7, side * (w / 2 + 1), 0, 0.6, white); m.roof(13, d + 9, 4.6, 3, side * (w / 2 + 1), h + 1, 0.6, roof); for (let f = 0; f < 4; f++)
            [-2.6, 0, 2.6].forEach(x => m.box(1.4, 2.2, 0.3, side * (w / 2 + 1) + x, 1.6 + f * 4.2, d / 2 + 4.1, 0x3E4C54)); });
    }
}
TurboResortHotels.FLOOR = 3.3;
TurboResortHotels.BAY = 4.4;
