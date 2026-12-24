"use strict";
class TurboPalacePictures {
    constructor(tex) {
        this.tex = tex;
    }
    plaster() {
        return this.tex.cityCanvas(512, 512, (c, w, h) => {
            c.fillStyle = "#B4513F";
            c.fillRect(0, 0, w, h);
            const any = (size) => Math.random() * size;
            for (let k = 0; k < 70; k++) {
                const x = any(w), y = any(h), r = TurboRandom.between(20, 90), soft = c.createRadialGradient(0, 0, 0, 0, 0, r);
                soft.addColorStop(0, ["rgba(90,26,20,0.16)", "rgba(226,140,110,0.14)", "rgba(120,40,30,0.14)"][k % 3]);
                soft.addColorStop(1, "rgba(120,40,30,0)");
                c.fillStyle = soft;
                [-w, 0, w].forEach(dx => [-h, 0, h].forEach(dy => { c.save(); c.translate(x + dx, y + dy); c.fillRect(-r, -r, r * 2, r * 2); c.restore(); }));
            }
            for (let k = 0; k < 60; k++) {
                const x = any(w), wide = TurboRandom.between(2, 9), y = any(h * 0.5), tall = TurboRandom.between(60, 230);
                c.fillStyle = k % 3 ? "rgba(70,22,18,0.09)" : "rgba(240,196,170,0.09)";
                c.fillRect(x, y, wide, tall);
            }
            for (let k = 0; k < 2600; k++) {
                c.fillStyle = k % 2 ? "rgba(50,14,10,0.13)" : "rgba(255,210,180,0.1)";
                c.fillRect(any(w), any(h), 2, 2);
            }
        });
    }
    terrace() {
        return this.tex.cityCanvas(512, 512, (c, w, h) => {
            c.fillStyle = "#CFCABD";
            c.fillRect(0, 0, w, h);
            const rail = h * 0.36;
            this.rail(c, w, rail, "#6E6A60");
            [[0, 16, "#EEEAE0"], [16, 10, "#A9A497"], [26, 26, "#DDD8CB"], [52, 8, "#8F8A7E"], [226, 10, "#8F8A7E"], [236, 30, "#DDD8CB"], [266, 12, "#A9A497"], [278, 50, "#C9C3B5"]].forEach(([y, tall, color]) => { c.fillStyle = color; c.fillRect(0, rail + y, w, tall); });
            for (let k = 0; k < 4; k++) {
                const x = k * w / 4;
                c.fillStyle = "#B7B1A3";
                c.fillRect(x + 10, rail + 68, w / 4 - 20, 150);
                c.fillStyle = "#D6D1C4";
                c.fillRect(x + 18, rail + 76, w / 4 - 36, 134);
                c.strokeStyle = "#A39D8F";
                c.lineWidth = 4;
                c.beginPath();
                c.arc(x + w / 8, rail + 143, 34, 0, 7);
                c.moveTo(x + w / 8 - 30, rail + 143);
                c.quadraticCurveTo(x + w / 8, rail + 100, x + w / 8 + 30, rail + 143);
                c.stroke();
            }
            this.age(c, w, h);
        });
    }
    railing() { return this.tex.cityCanvas(512, 256, (c, w, h) => { c.fillStyle = "#CFCABD"; c.fillRect(0, 0, w, h); this.rail(c, w, h, "#77736A"); this.age(c, w, h); }); }
    rail(c, w, h, gap) {
        [0, 1, 2, 3].forEach(k => {
            const x = k * w / 4, wide = w / 4;
            c.fillStyle = "#C7C2B4";
            c.fillRect(x, 0, wide, h);
            c.fillStyle = gap;
            c.fillRect(x + 20, h * 0.2, wide - 22, h * 0.2);
            c.fillStyle = "#E4DFD3";
            c.fillRect(x + 18, h * 0.1, wide - 18, h * 0.12);
            c.fillStyle = "#D8D3C6";
            [0.36, 0.66].forEach(at => { c.beginPath(); c.ellipse(x + 20 + (wide - 20) * at, h * 0.32, 9, h * 0.1, 0, 0, 7); c.fill(); });
            c.strokeStyle = "#A09A8C";
            c.lineWidth = 3;
            c.strokeRect(x + 28, h * 0.5, wide - 38, h * 0.34);
            c.fillStyle = "#B9B3A5";
            c.fillRect(x + 36, h * 0.56, wide - 54, h * 0.22);
            const post = c.createLinearGradient(x, 0, x + 18, 0);
            post.addColorStop(0, "#BBB5A7");
            post.addColorStop(0.4, "#F4F0E7");
            post.addColorStop(1, "#8D887C");
            c.fillStyle = post;
            c.fillRect(x, 0, 18, h);
        });
    }
    age(c, w, h) { for (let k = 0; k < 260; k++) {
        c.fillStyle = k % 2 ? "rgba(70,62,46,0.07)" : "rgba(255,255,250,0.09)";
        c.fillRect(Math.random() * w, Math.random() * h, TurboRandom.between(2, 12), TurboRandom.between(6, 60));
    } }
    plaque() {
        return this.tex.cityCanvas(512, 192, (c, w, h) => {
            c.fillStyle = "#8A2418";
            c.fillRect(0, 0, w, h);
            c.strokeStyle = "#E2B04A";
            c.lineWidth = 10;
            c.strokeRect(12, 12, w - 24, h - 24);
            c.fillStyle = "#17305E";
            c.fillRect(34, 34, w - 68, h - 68);
            c.fillStyle = "#F0C860";
            c.font = "bold 104px serif";
            c.textAlign = "center";
            c.textBaseline = "middle";
            [..."門武神"].forEach((letter, k) => c.fillText(letter, 122 + k * 134, h / 2 + 4));
        });
    }
}
TurboPalacePictures.PLASTER_M = 6;
TurboPalacePictures.RAIL_M = 3.2;
class TurboPalace {
    constructor(three, line, hall, shapes, mergeGeometries) {
        this.three = three;
        this.line = line;
        this.hall = hall;
        [this.plaster, this.terrace, this.brick, this.coping] = [TurboPalacePictures.PLASTER_M, TurboPalacePictures.RAIL_M, TurboGreatWallPictures.FACE_M, TurboChinaHallModel.TILE_M].map(tileM => new TurboMasonryModel(three, shapes, mergeGeometries, tileM));
    }
    courtWall(edge, outward) {
        const { PLINTH, PLASTER, OUTSIDE, COPING, COLORS } = TurboPalace, white = (list) => list.map(() => 0xFFFFFF);
        let run = [];
        const lay = () => {
            if (run.length > 1) {
                this.brick.run(run, outward, PLINTH, white(PLINTH));
                this.plaster.run(run, outward, PLASTER, white(PLASTER));
                this.plaster.run(run, outward, OUTSIDE, white(OUTSIDE));
                this.coping.run(run, outward, COPING, [COLORS.green, COLORS.gold, COLORS.gold, COLORS.ridge, COLORS.ridge, COLORS.ridge, COLORS.gold, COLORS.gold, COLORS.green]);
            }
            run = [];
        };
        edge.forEach((spot, k) => { if (k && spot.distanceTo(edge[k - 1]) > 14)
            lay(); run.push(spot); });
        lay();
        return { hall: { painted: null, tiles: this.coping.take(), walls: null }, plaster: this.plaster.take(), terrace: null, brick: this.brick.take() };
    }
    gate(i) {
        const { half, wing, deep, tall } = TurboPalace.GATE, side = wing - half, { red } = TurboPalace.COLORS, m = this.hall.model;
        [1, -1].forEach(sign => {
            const x = sign * (half + side / 2);
            this.plaster.box(side, tall + 2, deep, x, -2, 0, 0xFFFFFF);
            this.brick.box(side + 0.6, 3.4, deep + 0.6, x, -2.4, 0, 0xFFFFFF);
            this.terrace.box(side + 0.8, 1.15, deep + 0.8, x, tall, 0, 0xFFFFFF);
            m.box(0.9, tall - 2.2, 0.9, sign * (half + 0.2), 0, deep / 2 - 0.2, red);
            m.box(0.9, tall - 2.2, 0.9, sign * (half + 0.2), 0, 0.2 - deep / 2, red);
            this.pavilion(sign * (wing - 6.8), tall + 1.05, 10.5, 10.5, 4.6);
        });
        this.plaster.box(half * 2 + 0.4, 2.4, deep, 0, tall - 2.2, 0, 0xFFFFFF);
        this.terrace.box(half * 2 + 0.4, 1.15, deep + 0.8, 0, tall, 0, 0xFFFFFF);
        this.great(42, deep - 2.6, 5.4, tall + 1.05, 9);
        return this.taken(this.standing(i));
    }
    plaques(i) {
        const { deep, tall } = TurboPalace.GATE, s = this.line.points[i], yaw = Math.atan2(-s.n.z, s.n.x), up = new this.three.Vector3(0, 1, 0);
        return [1, -1].map(side => ({ spot: new this.three.Vector3(0, tall - 0.95, side * (deep / 2 + 0.14)).applyAxisAngle(up, yaw).add(s.p), yaw: yaw + (side > 0 ? 0 : Math.PI) }));
    }
    throneHall(x, y, z, yaw) {
        [[100, 64], [90, 55], [80, 46]].forEach(([w, d], k) => this.terrace.box(w, 3.2, d, 0, k * 2.1 - 0.4, 0, 0xFFFFFF));
        [-11, 0, 11].forEach(at => { for (let step = 0; step < 7; step++)
            this.hall.model.box(8, 0.95, 2.4, at, step * 0.95 - 0.2, 39.4 - step * 2.4, 0xD9D4C8); });
        this.great(66, 32, 9.4, 6.4, 11);
        return this.taken(new this.three.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
    }
    wallGate() {
        const { red, gold, ridge, green } = TurboPalace.COLORS, m = this.hall.model, studs = [0.35, 0.75, 1.15];
        [1, -1].forEach(side => { this.plaster.box(1.7, 6.2, 2.6, side * 2.95, -1.4, 0, 0xFFFFFF); this.terrace.box(2.1, 1.6, 3, side * 2.95, -1.4, 0, 0xFFFFFF); m.box(1.2, 1.2, 0.2, side * 2.95, 2, 1.32, green); m.box(0.7, 0.7, 0.26, side * 2.95, 2.25, 1.34, gold); });
        this.plaster.box(4.4, 1.5, 2.6, 0, 3.6, 0, 0xFFFFFF);
        m.box(7.8, 0.5, 2.9, 0, 4.9, 0, green);
        m.box(4.2, 0.3, 2.8, 0, 3.5, 0, gold);
        [1, -1].forEach(side => { m.box(2.06, 4.3, 0.3, side * 1.05, -0.8, 0.5, red); studs.forEach(x => studs.forEach(y => m.box(0.17, 0.17, 0.14, side * (x + 0.25), y * 2.2 - 0.3, 0.68, gold))); });
        this.hall.roof({ w: 10.6, d: 5.8, h: 2.3, ridge: 7.6, lift: 0.5, y: 5.4, tile: gold, trim: ridge, fine: 6 });
        return this.taken(new this.three.Matrix4());
    }
    sideHall(double) {
        if (double) {
            this.terrace.box(32, 1.5, 20, 0, -0.5, 0, 0xFFFFFF);
            this.great(26, 13, 5.2, 0.9, 7, 6);
        }
        else {
            this.terrace.box(27, 1.3, 15.5, 0, -0.5, 0, 0xFFFFFF);
            this.columns(22, 10.4, 4.6, 0.7, 5);
            this.hall.roof({ w: 26.5, d: 15, h: 5, ridge: 15, lift: 1.1, y: 5.3, tile: TurboPalace.COLORS.gold, trim: TurboPalace.COLORS.ridge, fine: 4 });
        }
        return this.taken(new this.three.Matrix4());
    }
    pavilion(x, y, w, d, tall) {
        const { gold, ridge } = TurboPalace.COLORS;
        this.hall.wall(w - 2.6, tall, d - 2.6, x, y, 0, 4);
        this.hall.roof({ w: w + 2.6, d: d + 2.6, h: 2.2, ridge: w * 0.62, lift: 0.8, x, y: y + tall, tile: gold, trim: ridge, fine: 6 });
        this.hall.wall(w - 5, 2, d - 5, x, y + tall + 1.2, 0, 4);
        this.hall.roof({ w: w - 0.4, d: d - 0.4, h: 4.2, ridge: 0.8, lift: 0.9, x, y: y + tall + 3.1, tile: gold, trim: ridge, fine: 6 });
    }
    great(w, d, tall, y, bays, fine = 12) {
        const { gold, ridge } = TurboPalace.COLORS;
        this.columns(w, d, tall, y, bays);
        this.hall.roof({ w: w + tall, d: d + tall, h: tall * 0.52, ridge: w * 0.84, lift: tall * 0.24, y: y + tall, tile: gold, trim: ridge, fine });
        this.hall.wall(w * 0.86, tall * 0.62, d * 0.62, 0, y + tall * 1.2, 0, w / bays);
        this.hall.roof({ w: w * 0.86 + tall * 0.9, d: d * 0.62 + tall * 0.95, h: tall * 0.95, ridge: w * 0.6, lift: tall * 0.26, y: y + tall * 1.78, tile: gold, trim: ridge, fine });
    }
    columns(w, d, tall, y, bays) {
        const { red } = TurboPalace.COLORS, thick = tall * 0.075;
        this.hall.wall(w * 0.94, tall, d * 0.8, 0, y, 0, w / bays);
        for (let k = 0; k <= bays; k++)
            [1, -1].forEach(side => { const x = -w / 2 + w * k / bays, z = side * d * 0.5; this.hall.model.rod([x, y, z], [x, y + tall, z], thick, red, 6); });
        [1, -1].forEach(side => this.hall.model.box(w + 0.4, tall * 0.13, 0.34, 0, y + tall * 0.84, side * d * 0.5, 0x2C6E72));
    }
    taken(matrix) { const { plaster, terrace, brick } = this, of = (model) => model.empty ? null : model.take().applyMatrix4(matrix); return { hall: this.hall.take(matrix), plaster: of(plaster), terrace: of(terrace), brick: of(brick) }; }
    standing(i) { const s = this.line.points[i]; return new this.three.Matrix4().makeRotationY(Math.atan2(-s.n.z, s.n.x)).setPosition(s.p.x, s.p.y, s.p.z); }
}
TurboPalace.WALL = { off: 17, step: 2, tall: 3.3 };
TurboPalace.PLINTH = [[-0.8, -2.4], [-0.8, 0.62], [-0.62, 0.72]];
TurboPalace.PLASTER = [[-0.62, 0.7], [-0.62, 3.3], [-0.8, 3.36], [-0.8, 3.52]];
TurboPalace.OUTSIDE = [[0.8, 3.52], [0.62, 3.3], [0.62, -2.4]];
TurboPalace.COPING = [[-0.8, 3.52], [-1.2, 3.56], [-1.2, 3.7], [-0.24, 4.36], [-0.24, 4.72], [0.24, 4.72], [0.24, 4.36], [1.2, 3.7], [1.2, 3.56], [0.8, 3.52]];
TurboPalace.COLORS = { red: 0xA63A28, gold: 0xFFBE3C, ridge: 0xF2B43A, green: 0x4E9A78, marble: 0xFFFFFF };
TurboPalace.GATE = { half: 13.6, wing: 40, deep: 14, tall: 9.6 };
