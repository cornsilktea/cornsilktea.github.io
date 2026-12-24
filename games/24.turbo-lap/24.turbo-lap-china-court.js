"use strict";
class TurboCourtOrnaments {
    constructor(three, model) {
        this.three = three;
        this.model = model;
    }
    lantern() {
        const m = this.model, { GOLD, MARBLE, RED, GREEN } = TurboCourtOrnaments;
        m.box(0.95, 0.35, 0.95, 0, -0.9, 0, MARBLE);
        m.pillar(0.42, 0.34, 1.35, 0, -0.55, 0, MARBLE, 6);
        m.pillar(0.11, 0.1, 2.3, 0, 0.8, 0, RED, 6);
        m.pillar(0.5, 0.62, 0.16, 0, 3.05, 0, GOLD, 6);
        for (let k = 0; k < 6; k++) {
            const a = Math.PI * k / 3, x = Math.sin(a), z = Math.cos(a);
            m.rod([x * 0.5, 3.2, z * 0.5], [x * 0.6, 4.2, z * 0.6], 0.045, RED);
            m.rod([x * 0.62, 4.24, z * 0.62], [x * 0.9, 4.36, z * 0.9], 0.05, GOLD);
        }
        m.pillar(0.72, 0.16, 0.46, 0, 4.2, 0, GREEN, 6);
        m.pillar(0.1, 0.05, 0.36, 0, 4.64, 0, GOLD, 5);
        return m.take();
    }
    flame() { return new this.three.CylinderGeometry(0.55, 0.45, 0.98, 6, 1, true).translate(0, 3.71, 0); }
    lion() {
        const m = this.model, { GOLD, MARBLE } = TurboCourtOrnaments, dark = 0xA87722, ball = (x, y, z, sx, sy, sz, hex = GOLD) => m.add(new this.three.SphereGeometry(1, 9, 7).scale(sx, sy, sz).translate(x, y, z), hex, 0.1);
        m.box(2.5, 0.4, 3.3, 0, -0.9, 0, MARBLE);
        m.box(2.1, 1.1, 2.9, 0, -0.5, 0, 0xC9C3B4);
        m.box(2.4, 0.3, 3.2, 0, 0.6, 0, MARBLE);
        ball(0, 1.75, -0.65, 0.72, 0.85, 0.8);
        ball(0, 2.3, 0.1, 0.66, 1.05, 0.62);
        ball(0, 3.3, 0.35, 0.82, 0.8, 0.72, dark);
        ball(0, 3.32, 0.72, 0.56, 0.54, 0.5);
        ball(0, 3.12, 1.08, 0.36, 0.26, 0.28);
        [1, -1].forEach(side => {
            m.pillar(0.24, 0.27, 1.35, side * 0.42, 0.95, 0.62, GOLD, 7);
            ball(side * 0.42, 1.05, 0.82, 0.3, 0.2, 0.36);
            ball(side * 0.62, 1.25, -0.5, 0.34, 0.42, 0.62);
            ball(side * 0.24, 3.48, 1.12, 0.09, 0.1, 0.07, 0x2A1C0C);
            ball(side * 0.58, 3.72, 0.35, 0.18, 0.24, 0.14);
            for (let k = 0; k < 5; k++) {
                const a = 0.5 + k * 0.5;
                ball(side * Math.sin(a) * 0.78, 3.3 + Math.cos(a) * 0.72, 0.42, 0.2, 0.2, 0.2, k % 2 ? GOLD : dark);
            }
        });
        ball(0.42, 1.12, 1.05, 0.34, 0.34, 0.34, dark);
        m.rod([0, 2, -1.3], [0, 3, -1.25], 0.22, dark, 6);
        return m.take();
    }
    vat() {
        const m = this.model, { GOLD, MARBLE } = TurboCourtOrnaments, profile = [[0.55, 0.1], [0.95, 0.5], [1.1, 1], [1.02, 1.4], [1.16, 1.5], [1, 1.52], [0.9, 1.2]].map(([r, y]) => new this.three.Vector2(r, y));
        m.box(1.9, 0.5, 1.9, 0, -0.4, 0, MARBLE);
        m.add(new this.three.LatheGeometry(profile, 14), GOLD, 0.12);
        [1, -1].forEach(side => m.add(new this.three.TorusGeometry(0.22, 0.05, 5, 10).translate(0, 0.9, side * 1.12), 0x8A6424));
        return m.take();
    }
    burner() {
        const m = this.model, { BRONZE, MARBLE } = TurboCourtOrnaments, profile = [[0.3, 1], [0.95, 1.3], [1.1, 1.9], [0.86, 2.3], [1.05, 2.45]].map(([r, y]) => new this.three.Vector2(r, y));
        m.box(2.6, 0.9, 2.6, 0, -0.4, 0, MARBLE);
        m.add(new this.three.LatheGeometry(profile, 12), BRONZE, 0.12);
        [0, 1, 2].forEach(k => { const a = k * Math.PI * 2 / 3; m.rod([Math.sin(a) * 0.9, 0.5, Math.cos(a) * 0.9], [Math.sin(a) * 0.7, 1.5, Math.cos(a) * 0.7], 0.15, BRONZE, 6); });
        [0, 1].forEach(k => { m.pillar(0.72 - k * 0.2, 0.72 - k * 0.2, 0.55, 0, 2.45 + k * 0.95, 0, 0x54452A, 6); m.pillar(1.05 - k * 0.25, 0.4 - k * 0.3, 0.42, 0, 3 + k * 0.95, 0, BRONZE, 6); });
        return m.take();
    }
    cloudPillar() {
        const m = this.model, { MARBLE } = TurboCourtOrnaments, ring = Array.from({ length: 34 }, (_, k) => { const a = k * 0.62; return [Math.sin(a) * 0.58, 1.6 + k * 0.21, Math.cos(a) * 0.58]; });
        m.pillar(1.7, 1.7, 0.6, 0, -0.5, 0, MARBLE, 8);
        m.pillar(1.2, 1, 1, 0, 0.1, 0, 0xCFC9BB, 8);
        m.pillar(0.56, 0.48, 8.4, 0, 1, 0, 0xEAE6DB, 12);
        m.cable(ring, 0.13, 0xC2BBAA);
        m.box(4, 0.62, 0.3, 0, 7.9, 0, MARBLE);
        [1, -1].forEach(side => m.add(new this.three.SphereGeometry(0.46, 8, 6).scale(1, 1, 0.45).translate(side * 1.9, 8.4, 0), MARBLE));
        m.pillar(0.95, 1.05, 0.36, 0, 9.4, 0, MARBLE, 12);
        m.add(new this.three.SphereGeometry(0.42, 8, 7).scale(0.8, 1.4, 1).translate(0, 10.2, 0), 0xD4CEC0);
        return m.take();
    }
}
TurboCourtOrnaments.GOLD = 0xD9A23A;
TurboCourtOrnaments.BRONZE = 0x6E5A34;
TurboCourtOrnaments.MARBLE = 0xDCD7CA;
TurboCourtOrnaments.RED = 0x9A2A1C;
TurboCourtOrnaments.GREEN = 0x2E7A60;
class TurboCourtPaving {
    constructor(three, land, line) {
        this.three = three;
        this.land = land;
        this.line = line;
    }
    build() {
        const { AREA, CELL_M, PICTURE_M, ROAD_CLEAR_M, LEVEL_M } = TurboCourtPaving, spots = [], uvs = [], index = [], columns = Math.round((AREA.x1 - AREA.x0) / CELL_M), rows = Math.round((AREA.z1 - AREA.z0) / CELL_M), flat = [];
        for (let row = 0; row <= rows; row++)
            for (let column = 0; column <= columns; column++) {
                const x = AREA.x0 + column * CELL_M, z = AREA.z0 + row * CELL_M, y = this.land.heightAt(x, z);
                spots.push(x, y + 0.1, z);
                uvs.push(x / PICTURE_M, z / PICTURE_M);
                flat.push(Math.abs(y - TurboChinaPlan.NORTH) < LEVEL_M && !this.line.near(x, z, ROAD_CLEAR_M));
            }
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++) {
                const a = row * (columns + 1) + column, b = a + columns + 1;
                if ([a, b, a + 1, b + 1].every(k => flat[k]))
                    index.push(a, b, a + 1, a + 1, b, b + 1);
            }
        const paving = new this.three.BufferGeometry();
        paving.setAttribute("position", new this.three.Float32BufferAttribute(spots, 3));
        paving.setAttribute("uv", new this.three.Float32BufferAttribute(uvs, 2));
        paving.setIndex(index);
        paving.computeVertexNormals();
        return paving;
    }
}
TurboCourtPaving.AREA = { x0: 516, x1: 804, z0: 480, z1: 996 };
TurboCourtPaving.CELL_M = 6;
TurboCourtPaving.PICTURE_M = 5.2;
TurboCourtPaving.ROAD_CLEAR_M = 12;
TurboCourtPaving.LEVEL_M = 1.6;
class TurboPitMuseum extends TurboRoadTunnel {
    static sign(tex) {
        return tex.cityCanvas(1024, 160, (c, w, h) => {
            c.fillStyle = "#6E5236";
            c.fillRect(0, 0, w, h);
            c.strokeStyle = "#E8CF92";
            c.lineWidth = 7;
            c.strokeRect(10, 10, w - 20, h - 20);
            c.fillStyle = "#F6DFA0";
            c.font = "bold 108px serif";
            c.textAlign = "center";
            c.textBaseline = "middle";
            [..."秦始皇兵马俑"].forEach((letter, k) => c.fillText(letter, 122 + k * 156, h / 2 + 5));
        });
    }
    front(m, i, facing) {
        const { half, low, inner, peak, thick } = TurboPitMuseum.FRONT, { wall, trim, base } = TurboPitMuseum.COLORS, shape = new this.three.Shape(), hole = new this.three.Path(), arch = Array.from({ length: 21 }, (_, k) => { const a = Math.PI * k / 20; return [Math.cos(a) * inner, low + Math.sin(a) * (peak - low)]; });
        shape.moveTo(-half, -3);
        shape.lineTo(half, -3);
        shape.lineTo(half, low);
        arch.forEach(([x, y]) => shape.lineTo(x, y));
        shape.lineTo(-half, low);
        shape.closePath();
        this.outline(-0.05).forEach(([x, y], k) => { if (k)
            hole.lineTo(x, y);
        else
            hole.moveTo(x, y); });
        hole.closePath();
        shape.holes.push(hole);
        m.add(new this.three.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick), wall);
        arch.slice(1).forEach(([x, y], k) => m.rod([arch[k][0], arch[k][1], 0], [x, y, 0], 0.62, trim, 6));
        this.mouthTrim(m);
        this.fan(m);
        [1, -1].forEach(side => this.wing(m, side));
        m.box(half * 2 + 0.6, 0.7, thick + 1, 0, low - 0.7, -thick / 2, trim);
        [1, -1].forEach(side => m.box(half - 14, 1.5, 0.5, side * (half + 14) / 2, -1, 0.2, base));
        return m.take(this.standing(i, facing));
    }
    signAt(i, facing) { const { wide, tall, y } = TurboPitMuseum.SIGN; return new this.three.PlaneGeometry(wide, tall).translate(0, y, 0.75).applyMatrix4(this.standing(i, facing)); }
    guards(i, facing) {
        const { GUARDS, ROW } = TurboPitMuseum, spots = [{ off: GUARDS.off, out: GUARDS.out, tall: GUARDS.tall, base: GUARDS.base }, ...Array.from({ length: ROW.count }, (_, k) => ({ off: ROW.off, out: ROW.from + k * ROW.every, tall: ROW.tall, base: ROW.base }))];
        return spots.flatMap(({ off, out, tall, base }) => [1, -1].map(side => {
            const at = this.line.points[this.line.wrap(i + Math.round(out / this.line.step) * facing)], spot = new this.three.Vector3(at.n.x * off * side, 0, at.n.z * off * side).add(at.p), inward = Math.atan2(-at.n.x * side, -at.n.z * side), ahead = Math.atan2(at.t.x * facing, at.t.z * facing);
            return { place: new this.three.Matrix4().makeRotationY(tall === GUARDS.tall ? ahead : inward).setPosition(spot), tall, base };
        }));
    }
    pedestals(m, i, facing) {
        const { trim, base: dark, wall } = TurboPitMuseum.COLORS;
        return this.guards(i, facing).map(({ place, tall, base }) => { const wide = tall * 0.95; m.box(wide * 1.25, 1.5, wide * 1.25, 0, -1.1, 0, dark); m.box(wide, base - 0.5, wide, 0, 0.2, 0, wall); m.box(wide * 1.14, 0.3, wide * 1.14, 0, base - 0.3, 0, trim); return m.take(place); });
    }
    mouthTrim(m) {
        const { HALF, WALL, RISE } = TurboRoadTunnel, { trim } = TurboPitMuseum.COLORS;
        for (let k = 0; k <= 22; k++) {
            const a = Math.PI * k / 22, x = Math.cos(a), y = Math.sin(a);
            m.add(new this.three.BoxGeometry(1.5, 1.42, 0.8).rotateZ(Math.atan2(y * HALF, x * RISE)).translate(x * (HALF + 0.7), WALL + y * (RISE + 0.7), 0.3), k % 2 ? trim : 0xDCCBA8);
        }
        [1, -1].forEach(side => m.box(1.5, WALL + 1, 0.8, side * (HALF + 0.75), -1, 0.3, trim));
    }
    fan(m) {
        const { half, base, tall, panes } = TurboPitMuseum.FAN, { glass, trim, frame } = TurboPitMuseum.COLORS, arch = Array.from({ length: 19 }, (_, k) => { const a = Math.PI * k / 18; return [Math.cos(a) * half, base + Math.sin(a) * tall]; }), pane = new this.three.Shape();
        arch.forEach(([x, y], k) => { if (k)
            pane.lineTo(x, y);
        else
            pane.moveTo(x, y); });
        pane.closePath();
        m.add(new this.three.ShapeGeometry(pane).translate(0, 0, 0.12), glass);
        arch.slice(1).forEach(([x, y], k) => m.rod([arch[k][0], arch[k][1], 0.2], [x, y, 0.2], 0.26, trim, 5));
        m.rod([-half, base, 0.2], [half, base, 0.2], 0.26, trim, 5);
        for (let k = 1; k < panes; k++) {
            const x = -half + k * half * 2 / panes;
            m.rod([x, base, 0.16], [x, base + tall * Math.sqrt(1 - (x / half) ** 2), 0.16], 0.11, frame);
        }
        m.rod([-half * 0.86, base + tall / 2, 0.16], [half * 0.86, base + tall / 2, 0.16], 0.1, frame);
    }
    wing(m, side) {
        const { half, low } = TurboPitMuseum.FRONT, { trim, glass, frame } = TurboPitMuseum.COLORS, from = 17.4, bays = 4, wide = (half - from) / bays;
        for (let k = 0; k <= bays; k++)
            m.box(1.1, low + 0.6, 0.9, side * (from + k * wide), -1, 0.35, trim);
        for (let k = 0; k < bays; k++) {
            const x = side * (from + (k + 0.5) * wide);
            m.box(wide - 2, 5.6, 0.12, x, 2.4, 0.08, glass);
            [-0.25, 0.25].forEach(share => m.box(0.14, 5.6, 0.2, x + share * (wide - 2), 2.4, 0.12, frame));
            [4.2, 6.2].forEach(y => m.box(wide - 2, 0.14, 0.2, x, y, 0.12, frame));
        }
    }
}
TurboPitMuseum.FRONT = { half: 38, low: 10.6, inner: 23, peak: 20.5, thick: 3 };
TurboPitMuseum.FAN = { half: 17.5, base: 13.6, tall: 5.4, panes: 10 };
TurboPitMuseum.SIGN = { wide: 19, tall: 2.9, y: 11.8 };
TurboPitMuseum.COLORS = { wall: 0xD9C6A2, trim: 0xF0E4CB, base: 0x9C8A6C, glass: 0x86A6B0, frame: 0x5A4A34 };
TurboPitMuseum.GUARDS = { off: 19.5, out: 9, tall: 4.4, base: 2.6 };
TurboPitMuseum.ROW = { off: 16.6, every: 13, count: 3, from: 24, tall: 2.1, base: 1.5 };
