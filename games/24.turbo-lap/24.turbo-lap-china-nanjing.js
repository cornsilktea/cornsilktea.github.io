"use strict";
class TurboNanjingPictures {
    constructor(tex) {
        this.tex = tex;
    }
    signs() {
        return this.tex.scaledCanvas(1024, 512, 1, (c, w, h) => TurboNanjingPictures.SIGNS.forEach((sign, k) => {
            c.save();
            c.translate(k * w / 8, 0);
            c.beginPath();
            c.rect(0, 0, w / 8, h);
            c.clip();
            this.sign(c, sign);
            c.restore();
        }));
    }
    pool() {
        return this.tex.scaledCanvas(128, 128, 1, c => {
            const light = c.createRadialGradient(64, 64, 2, 64, 64, 62);
            light.addColorStop(0, "#8A6236");
            light.addColorStop(0.45, "#3C2914");
            light.addColorStop(1, "#000000");
            c.fillStyle = light;
            c.fillRect(0, 0, 128, 128);
        });
    }
    sign(c, [word, main, accent]) {
        const back = c.createLinearGradient(0, 0, 0, 512), letters = [...word], step = 400 / letters.length, size = Math.min(96, step * 0.86);
        back.addColorStop(0, "#1C0A18");
        back.addColorStop(1, "#0A0E22");
        c.fillStyle = back;
        c.fillRect(0, 0, 128, 512);
        this.tube(c, accent, 5, () => c.strokeRect(9, 9, 110, 494));
        this.tube(c, main, 3, () => c.strokeRect(17, 17, 94, 478));
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = "bold " + size + "px " + TurboNanjingPictures.FONT;
        letters.forEach((letter, k) => { const y = 58 + step * (k + 0.5); this.tube(c, main, 9, () => c.strokeText(letter, 64, y)); c.fillStyle = "#FFFFFF"; c.fillText(letter, 64, y); });
        for (let y = 30; y < 490; y += 23)
            [13, 115].forEach(x => { c.fillStyle = "#FFF7D8"; c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fill(); });
    }
    tube(c, color, width, draw) { c.save(); c.lineJoin = "round"; c.strokeStyle = color; c.shadowColor = color; c.shadowBlur = 16; c.lineWidth = width; draw(); draw(); c.restore(); }
}
TurboNanjingPictures.SIGNS = [["南京路", "#FF3A3A", "#FFE27A"], ["茶馆", "#3CFFB4", "#FFF1B8"], ["大世界", "#FF4FA8", "#7CE8FF"], ["丝绸", "#5AA8FF", "#FFD0F0"], ["点心", "#FF9A2E", "#FFF3C8"], ["书店", "#FFD33C", "#FF6A4A"], ["珠宝", "#B87BFF", "#FFE9A8"], ["小笼包", "#FF5A2E", "#FFF7D8"]];
TurboNanjingPictures.FONT = '"Nanum Gothic", "Microsoft YaHei", "Malgun Gothic", sans-serif';
class TurboNanjingRoad {
    constructor(three, line, merge, city) {
        this.three = three;
        this.line = line;
        this.merge = merge;
        this.city = city;
        this.from = line.indexAt(TurboChinaPlan.TUNNEL.to) + 16;
        this.to = line.count - 6;
    }
    signs() {
        const { every, off, wide, tall, low } = TurboNanjingRoad.SIGN, boards = new TurboAtlasBoards(this.three, parts => this.merge(parts), 8, 1);
        let turn = 0;
        for (let i = this.from; i < this.to; i += every)
            [1, -1].forEach(side => {
                const spot = this.line.edgeAt(i + (side > 0 ? 0 : 3), side * off, 0);
                if (!this.wallNear(spot.x, spot.z))
                    return;
                const { t } = this.line.points[i], yaw = Math.atan2(-t.x, -t.z), stand = new this.three.Matrix4().makeRotationY(yaw).setPosition(spot.x, spot.y + low + (turn % 3) * 1.3, spot.z), cell = turn++ * 3 % 8;
                [0, Math.PI].forEach(back => boards.add(new this.three.PlaneGeometry(wide, tall).translate(0, tall / 2, 0.16).rotateY(back), cell, 1, stand));
            });
        return boards.take();
    }
    lanterns(model) {
        const { every, reach, high, sag, count } = TurboNanjingRoad.LANTERNS;
        for (let i = this.from + 10; i < this.to; i += every) {
            const left = this.line.edgeAt(i, -reach, 0), right = this.line.edgeAt(i, reach, 0);
            if (!this.wallNear(left.x, left.z) || !this.wallNear(right.x, right.z))
                continue;
            const at = (n) => { const f = n / (count + 1); return [left.x + (right.x - left.x) * f, left.y + (right.y - left.y) * f + high - sag * 4 * f * (1 - f), left.z + (right.z - left.z) * f]; };
            for (let n = 0; n <= count; n++)
                model.rod(at(n), at(n + 1), 0.05, 0x3A2018, 3);
            for (let n = 1; n <= count; n++) {
                const [x, y, z] = at(n);
                model.add(new this.three.SphereGeometry(0.72, 8, 5).scale(1, 0.8, 1).translate(x, y - 0.8, z), n % 2 ? 0xFF3A20 : 0xFF6A22);
                model.pillar(0.3, 0.3, 0.14, x, y - 0.26, z, 0xFFD66A, 6);
                model.pillar(0.3, 0.3, 0.14, x, y - 1.46, z, 0xFFD66A, 6);
                model.pillar(0.06, 0.12, 0.7, x, y - 2.1, z, 0xFFB840, 4);
            }
        }
        return model.take();
    }
    pools(lampEvery) {
        const { wide, long, lift } = TurboNanjingRoad.POOL, spots = [], uvs = [], index = [], outer = this.line.width / 2 + TurboCourseLine.SHOULDER;
        for (let i = this.from - 10; i < this.to; i += lampEvery)
            [1, -1].forEach(side => {
                const first = spots.length / 3;
                for (let row = 0; row <= 4; row++)
                    for (let column = 0; column <= 2; column++) {
                        const e = this.line.edgeAt(Math.max(0, Math.min(this.line.count - 1, i - long + Math.round(row * long / 2))), side * (outer - column * wide / 2), lift);
                        spots.push(e.x, e.y, e.z);
                        uvs.push(column / 2, row / 4);
                        if (row < 4 && column < 2) {
                            const a = first + row * 3 + column;
                            index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
                        }
                    }
            });
        const sheet = new this.three.BufferGeometry();
        sheet.setAttribute("position", new this.three.Float32BufferAttribute(spots, 3));
        sheet.setAttribute("uv", new this.three.Float32BufferAttribute(uvs, 2));
        sheet.setIndex(index);
        return sheet;
    }
    treeLights(trees) {
        const spots = trees.flatMap(({ x, y, z, sc }) => Array.from({ length: TurboNanjingRoad.TREE_LIGHTS }, (_, k) => {
            const high = 1 - 2 * (k + 0.5) / TurboNanjingRoad.TREE_LIGHTS, round = Math.sqrt(1 - high * high) * 3.4, angle = k * 2.4;
            return [x + Math.cos(angle) * round * sc, (y || 0) + (5.4 + high * 2.5) * sc, z + Math.sin(angle) * round * sc];
        }).flat()), cloud = new this.three.BufferGeometry();
        cloud.setAttribute("position", new this.three.Float32BufferAttribute(spots, 3));
        return cloud;
    }
    beams() {
        const { low, long, foot, head } = TurboNanjingRoad.BEAM, parts = TurboNanjingRoad.BEAMS.map(([x, z, lean, tip]) => {
            const beam = new this.three.CylinderGeometry(head, foot, long, 12, 1, true).translate(0, long / 2, 0), y = beam.attributes.position, tint = new Float32Array(y.count * 3);
            for (let k = 0; k < y.count; k++) {
                const near = y.getY(k) < 1 ? 0.075 : 0;
                tint.set([near * 0.6, near * 0.75, near], k * 3);
            }
            beam.setAttribute("color", new this.three.BufferAttribute(tint, 3));
            return beam.rotateZ(lean).rotateX(tip).translate(x, low, z);
        });
        return this.merge(parts);
    }
    wallNear(x, z) { return this.city.facadeAway(x, z) < 6 && !this.line.near(x, z, 16); }
}
TurboNanjingRoad.SIGN = { every: 7, off: 19.6, wide: 2.6, tall: 10.4, low: 7.4 };
TurboNanjingRoad.LANTERNS = { every: 17, reach: 19.4, high: 14, sag: 3, count: 11 };
TurboNanjingRoad.POOL = { wide: 13, long: 5, lift: 0.09 };
TurboNanjingRoad.TREE_LIGHTS = 46;
TurboNanjingRoad.BEAMS = [[1575, 1215, 0.16, 0.1], [1486, 1238, -0.2, 0.05], [1716, 1420, 0.3, -0.1], [1965, 1330, -0.24, 0.12], [2080, 1300, 0.18, -0.08]];
TurboNanjingRoad.BEAM = { low: 120, long: 330, foot: 2, head: 20 };
