"use strict";
class TurboGreatWallPictures {
    constructor(tex) {
        this.tex = tex;
    }
    paving() { return new TurboMasonryPicture(this.tex, { size: 1024, rows: 9, wide: [88, 190], joint: "#4B463D", gap: 9, colors: ["#8F897D", "#A09889", "#847D72", "#ABA292", "#79736A", "#978D7C", "#8B8478"], moss: 26, streaks: 5, chips: 0.2 }); }
    face() { return new TurboMasonryPicture(this.tex, { size: 1024, rows: 16, wide: [118, 196], joint: "#C3B9A5", gap: 8, colors: ["#8E877B", "#9C9484", "#7F786D", "#A79E8C", "#746E66", "#94897A", "#898A84"], moss: 12, streaks: 22, chips: 0.16 }); }
    inscription() {
        return this.tex.cityCanvas(512, 160, (c, w, h) => {
            c.fillStyle = "#8D8574";
            c.fillRect(0, 0, w, h);
            c.fillStyle = "#D8CFBA";
            c.fillRect(14, 14, w - 28, h - 28);
            c.strokeStyle = "#5C5548";
            c.lineWidth = 4;
            c.strokeRect(24, 24, w - 48, h - 48);
            c.fillStyle = "#38302A";
            c.font = "bold 82px serif";
            c.textAlign = "center";
            c.textBaseline = "middle";
            [..."鑰鎖門北"].forEach((letter, k) => c.fillText(letter, 82 + k * 116, h / 2 + 4));
        });
    }
    verge() {
        return this.tex.cityCanvas(128, 512, (c, w, h) => {
            const soft = c.createLinearGradient(0, 0, w, 0);
            soft.addColorStop(0, "rgba(38,34,26,0.85)");
            soft.addColorStop(0.35, "rgba(46,42,30,0.4)");
            soft.addColorStop(1, "rgba(46,42,30,0)");
            c.fillStyle = soft;
            c.fillRect(0, 0, w, h);
            for (let k = 0; k < 260; k++) {
                const x = Math.pow(Math.random(), 2.4) * w * 0.85, r = TurboRandom.between(1.5, 6);
                c.fillStyle = ["rgba(86,92,44,0.8)", "rgba(120,112,52,0.75)", "rgba(158,82,30,0.85)", "rgba(178,112,40,0.8)", "rgba(64,56,40,0.7)"][k % 5];
                c.beginPath();
                c.ellipse(x, Math.random() * h, r, r * 0.6, Math.random() * 3, 0, 7);
                c.fill();
            }
        });
    }
}
TurboGreatWallPictures.FACE_M = 3.2;
class TurboGreatWall {
    constructor(three, shapes, mergeGeometries) {
        this.three = three;
        this.model = new TurboMasonryModel(three, shapes, mergeGeometries, TurboGreatWallPictures.FACE_M);
        this.merlon = this.merlonShape();
    }
    merlonShape() {
        const { wide, tall, thick } = TurboGreatWall.MERLON, { plain, pale, stone, hole } = TurboGreatWall.TINT, m = this.model, cap = new this.three.Shape();
        m.box(thick, tall + 0.3, wide, 0, -0.3, 0, plain);
        m.box(thick + 0.2, 0.1, wide + 0.16, 0, tall, 0, stone);
        cap.moveTo(-thick / 2 - 0.06, 0);
        cap.lineTo(thick / 2 + 0.06, 0);
        cap.lineTo(0, 0.26);
        cap.closePath();
        m.plate(cap, wide + 0.08, 0, tall + 0.1, -wide / 2 - 0.04, 0, pale);
        [1, -1].forEach(side => { m.plate(this.arch(0.34, 0.42), 0, side * (thick / 2 + 0.012), 0.2, 0, side * Math.PI / 2, hole); m.box(0.05, 0.09, 0.56, side * (thick / 2 + 0.01), 0.12, 0, pale); });
        return m.take();
    }
    arch(w, h) { const shape = new this.three.Shape(), r = w / 2; shape.moveTo(-r, 0); shape.lineTo(r, 0); shape.lineTo(r, h - r); shape.absarc(0, h - r, r, 0, Math.PI, false); shape.closePath(); return shape; }
    standMerlon(x, y, z, yaw, tilt = 0) {
        const copy = this.merlon.clone(), colors = copy.attributes.color, uv = copy.attributes.uv, shade = TurboRandom.between(0.8, 1.06), shift = Math.random(), spots = copy.attributes.position;
        for (let k = 0; k < colors.count; k++) {
            colors.setXYZ(k, colors.getX(k) * shade, colors.getY(k) * shade, colors.getZ(k) * shade);
            uv.setXY(k, uv.getX(k) + shift, uv.getY(k) + Math.floor(shift * 16) / 16);
            spots.setY(k, spots.getY(k) + spots.getZ(k) * tilt);
        }
        this.model.put(copy.rotateY(yaw).translate(x, y, z));
    }
    battlement(edge, outward) {
        const { MERLON, PARAPET, PARAPET_TINTS, SPOUT_EVERY, TINT } = TurboGreatWall;
        let walked = 0, next = MERLON.every / 2, stood = 0;
        this.model.run(edge, outward, PARAPET, PARAPET_TINTS);
        for (let k = 1; k < edge.length; k++) {
            const a = edge[k - 1], b = edge[k], long = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(b.x - a.x, b.z - a.z), slope = (b.y - a.y) / (long || 1);
            for (; next < walked + long; next += MERLON.every) {
                const t = (next - walked) / long, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
                this.standMerlon(x, y + MERLON.foot, z, yaw, slope * 0.6);
                if (stood++ % SPOUT_EVERY)
                    continue;
                const ox = Math.cos(yaw) * outward, oz = -Math.sin(yaw) * outward;
                this.model.box(0.95, 0.16, 0.3, 0, 0, 0, TINT.stone).rotateY(yaw).translate(x + ox * 0.75, y - 0.12, z + oz * 0.75);
                this.model.box(0.03, 0.26, 0.34, 0, 0, 0, TINT.hole).rotateY(yaw).translate(x - ox * 0.31, y + 0.14, z - oz * 0.31);
            }
            walked += long;
        }
        return this.model.take();
    }
    gateOf(point) { return point.lim + TurboCourseLine.WALL_GAP_M + 0.3; }
    tower(point, riseAt) {
        const { side: jamb, deep, tall, spring, rise } = TurboGreatWall.TOWER, { plain, pale, stone } = TurboGreatWall.TINT, m = this.model, gate = this.gateOf(point), half = gate + jamb, shape = new this.three.Shape(), hole = new this.three.Path(), sides = 20;
        shape.moveTo(-half, -9);
        shape.lineTo(half, -9);
        shape.lineTo(half, tall);
        shape.lineTo(-half, tall);
        shape.closePath();
        hole.moveTo(gate, -0.4);
        for (let k = 0; k <= sides; k++) {
            const angle = Math.PI * k / sides;
            hole.lineTo(Math.cos(angle) * gate, spring + Math.sin(angle) * rise);
        }
        hole.lineTo(-gate, -0.4);
        hole.closePath();
        shape.holes.push(hole);
        this.layOnSlope(m.plate(shape, deep, 0, 0, -deep / 2, 0, plain), riseAt);
        [1, -1].forEach(side => {
            this.layOnSlope(m.box(jamb + 0.45, 10.5, deep + 0.9, side * (gate + jamb / 2 + 0.24), -9, 0, stone), riseAt);
            m.plate(this.ring(gate, spring, rise, 0.95), 0.32, 0, 0, side > 0 ? deep / 2 : -deep / 2 - 0.32, 0, pale);
            m.plate(this.ring(gate + 1.02, spring, rise + 1.02, 0.3), 0.2, 0, 0, side > 0 ? deep / 2 : -deep / 2 - 0.2, 0, stone);
            this.windows(half, side);
            m.box(half * 2 + 0.9, 0.6, 0.36, 0, tall + 0.4, side * (deep / 2 + 0.05), pale);
            m.box(0.36, 0.6, deep, side * (half + 0.05), tall + 0.4, 0, pale);
            for (let x = -half + 1.2; x <= half - 1; x += (half * 2 - 2.4) / Math.round((half * 2 - 2.4) / 2.9))
                this.standMerlon(x, tall + 1, side * (deep / 2 + 0.05), Math.PI / 2);
            for (let k = -1; k <= 1; k++)
                this.standMerlon(side * (half + 0.05), tall + 1, k * 3.3, 0);
        });
        [[11.62, 0.34, 0.3], [11.94, 0.2, 0.5], [tall - 0.35, 0.35, 0.4], [tall, 0.42, 0.75]].forEach(([y, h, out], k) => m.box(half * 2 + out * 2, h, deep + out * 2, 0, y, 0, k % 2 ? pale : stone));
        return m.take().rotateY(this.yawOf(point)).translate(point.p.x, point.p.y, point.p.z);
    }
    ring(gate, spring, rise, thick) {
        const shape = new this.three.Shape(), sides = 22;
        shape.moveTo(gate + thick, spring - 0.4);
        for (let k = 0; k <= sides; k++) {
            const angle = Math.PI * k / sides;
            shape.lineTo(Math.cos(angle) * (gate + thick), spring + Math.sin(angle) * (rise + thick));
        }
        shape.lineTo(-gate - thick, spring - 0.4);
        shape.lineTo(-gate, spring - 0.4);
        for (let k = sides; k >= 0; k--) {
            const angle = Math.PI * k / sides;
            shape.lineTo(Math.cos(angle) * gate, spring + Math.sin(angle) * rise);
        }
        shape.lineTo(gate, spring - 0.4);
        shape.closePath();
        return shape;
    }
    windows(half, side) {
        const { deep, windows } = TurboGreatWall.TOWER, { hole, pale, stone } = TurboGreatWall.TINT, m = this.model, put = (x, z, yaw, ox, oz) => {
            m.plate(this.arch(2.1, 3.2), 0.16, x, windows - 0.25, z, yaw, pale);
            m.plate(this.arch(1.35, 2.7), 0, x + ox * 0.18, windows, z + oz * 0.18, yaw, hole);
            m.plate(this.arch(0.12, 2.6), 0.04, x + ox * 0.18, windows, z + oz * 0.18, yaw, 0x4A3426);
            m.box(ox ? 0.5 : 2.4, 0.2, ox ? 2.4 : 0.5, x + ox * 0.12, windows - 0.3, z + oz * 0.12, stone);
        }, front = side > 0 ? 0 : Math.PI;
        for (const k of [-2, -1, 1, 2])
            put(k * half * 0.36, side * deep / 2, front, 0, side);
        for (let k = -1; k <= 1; k++)
            put(side * half, k * 3.9, side * Math.PI / 2, side, 0);
    }
    watchHouse(point, hall) {
        const { deep, tall } = TurboGreatWall.TOWER, w = this.gateOf(point) * 2 + 3, d = deep * 0.5, y = tall + 0.4;
        hall.wall(w, 3.6, d, 0, y, 0, 3.2);
        hall.model.box(w + 1.4, 0.3, d + 1.4, 0, y, 0, 0x8E887C);
        const bays = Math.round(w / 3.2);
        for (let k = 0; k <= bays; k++)
            [1, -1].forEach(side => hall.model.pillar(0.2, 0.2, 3.6, -w / 2 + w * k / bays, y, side * (d / 2 + 0.5), 0x8E2A1C, 7));
        hall.roof({ w: w + 4.2, d: d + 4.4, h: 3.4, ridge: w * 0.62, lift: 1.1, y: y + 3.75, tile: 0x7E858C, trim: 0x565C62, fine: 10 });
        return hall.take(new this.three.Matrix4().makeRotationY(this.yawOf(point)).setPosition(point.p.x, point.p.y, point.p.z));
    }
    plaqueSpots(point) {
        const { deep } = TurboGreatWall.TOWER, yaw = this.yawOf(point);
        return [1, -1].map(side => ({ spot: new this.three.Vector3(0, 13.6, side * (deep / 2 + 0.12)).applyAxisAngle(new this.three.Vector3(0, 1, 0), yaw).add(point.p), yaw: yaw + (side > 0 ? 0 : Math.PI) }));
    }
    yawOf(point) { return Math.atan2(-point.n.z, point.n.x); }
    layOnSlope(body, riseAt) {
        const spots = body.attributes.position;
        for (let k = 0; k < spots.count; k++)
            if (spots.getY(k) < 0)
                spots.setY(k, spots.getY(k) + riseAt(spots.getZ(k)));
    }
}
TurboGreatWall.TINT = { plain: 0xFFFFFF, pale: 0xF4ECDC, stone: 0xE8E2D4, dark: 0x9A948A, hole: 0x0E0D0C };
TurboGreatWall.PARAPET = [[-0.52, 0], [-0.52, 0.16], [-0.3, 0.2], [-0.3, 0.98], [-0.37, 1.02], [-0.37, 1.14], [0.37, 1.14], [0.37, 1.02], [0.3, 0.98], [0.3, 0.1], [0.52, 0.02], [0.52, -0.24], [0.34, -0.36]];
TurboGreatWall.PARAPET_TINTS = [0x9A948A, 0x8A8478, 0xF4F0E8, 0xD8D0C0, 0xF4ECDC, 0xF4ECDC, 0xF4ECDC, 0xD8D0C0, 0xFFFFFF, 0xE8E2D4, 0xE8E2D4, 0xB8B0A2];
TurboGreatWall.MERLON = { every: 2.9, wide: 1.95, tall: 0.98, thick: 0.54, foot: 1.1 };
TurboGreatWall.SPOUT_EVERY = 3;
TurboGreatWall.TOWER = { side: 5.9, deep: 13, tall: 16.4, spring: 5, rise: 5.4, windows: 12.3 };
