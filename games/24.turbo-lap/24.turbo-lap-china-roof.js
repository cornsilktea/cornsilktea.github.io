"use strict";
class TurboChinaRoofPictures {
    constructor(tex) {
        this.tex = tex;
    }
    tiles() {
        return this.tex.cityCanvas(512, 512, (c, w, h) => {
            const wide = w / TurboChinaRoofPictures.RIBS, row = h / 8;
            for (let k = 0; k < TurboChinaRoofPictures.RIBS; k++)
                for (let y = 0; y < 8; y++) {
                    const x = k * wide, top = y * row, tone = TurboRandom.between(-14, 14), grey = (v) => "rgb(" + [v + tone, v + tone, v + tone].map(Math.round).join() + ")", wave = c.createLinearGradient(x, 0, x + wide, 0);
                    [[0, 74], [0.2, 104], [0.3, 176], [0.46, 240], [0.62, 206], [0.72, 120], [0.8, 78], [1, 70]].forEach(([at, v]) => wave.addColorStop(at, grey(v)));
                    c.fillStyle = wave;
                    c.fillRect(x, top, wide, row + 1);
                    c.fillStyle = "rgba(0,0,0,0.38)";
                    c.fillRect(x, top + row - 6, wide, 6);
                    c.fillStyle = "rgba(255,255,255,0.3)";
                    c.fillRect(x + wide * 0.32, top + row - 12, wide * 0.32, 5);
                }
            for (let k = 0; k < 30; k++) {
                c.fillStyle = k % 2 ? "rgba(40,44,24,0.12)" : "rgba(255,255,255,0.08)";
                c.beginPath();
                c.ellipse(Math.random() * w, Math.random() * h, 14 + Math.random() * 40, 10 + Math.random() * 60, 0, 0, 7);
                c.fill();
            }
        });
    }
    timber() {
        return this.tex.cityCanvas(1024, 512, (c, w, h) => { [0, 1].forEach(bay => { c.save(); c.translate(bay * w / 2, 0); this.bay(c, w / 2, h, bay === 0); c.restore(); }); });
    }
    bay(c, w, h, door) {
        c.fillStyle = "#7C1F16";
        c.fillRect(0, 0, w, h);
        const beam = h * 0.33;
        if (!door) {
            c.fillStyle = "#5B2018";
            c.fillRect(40, h * 0.72, w - 80, h * 0.28);
            c.strokeStyle = "#A8772E";
            c.lineWidth = 5;
            [0, 1].forEach(k => c.strokeRect(56 + k * (w - 96) / 2, h * 0.76, (w - 96) / 2 - 24, h * 0.18));
        }
        [0, 1, 2, 3].forEach(k => {
            const x = 38 + k * (w - 76) / 4, wide = (w - 76) / 4 - 6, tall = (door ? 0.72 : 0.69) * h - beam;
            c.fillStyle = "#8F2A1C";
            c.fillRect(x, beam + 8, wide, h);
            c.fillStyle = "#2A120C";
            c.fillRect(x + 10, beam + 20, wide - 20, tall - 40);
            c.strokeStyle = "#B4502E";
            c.lineWidth = 3.4;
            c.save();
            c.beginPath();
            c.rect(x + 10, beam + 20, wide - 20, tall - 40);
            c.clip();
            for (let a = -h; a < h; a += 17) {
                c.beginPath();
                c.moveTo(x + a, beam);
                c.lineTo(x + a + h, beam + h);
                c.moveTo(x + a + h, beam);
                c.lineTo(x + a, beam + h);
                c.stroke();
            }
            c.restore();
            c.strokeStyle = "#D2A146";
            c.lineWidth = 3;
            c.strokeRect(x + 7, beam + 17, wide - 14, tall - 34);
            if (door) {
                c.fillStyle = "#6E2015";
                c.fillRect(x + 10, h * 0.75, wide - 20, h * 0.21);
                c.strokeStyle = "#D2A146";
                c.strokeRect(x + 15, h * 0.77, wide - 30, h * 0.17);
            }
        });
        this.beams(c, w, beam);
        [0, w].forEach(x => { const round = c.createLinearGradient(x - 24, 0, x + 24, 0); round.addColorStop(0, "#5E140E"); round.addColorStop(0.45, "#C23A28"); round.addColorStop(1, "#56120C"); c.fillStyle = round; c.fillRect(x - 24, beam * 0.45, 48, h); });
        c.fillStyle = "rgba(10,4,4,0.42)";
        c.fillRect(0, 0, w, 10);
        const dim = c.createLinearGradient(0, 0, 0, h * 0.7);
        dim.addColorStop(0, "rgba(8,4,8,0.5)");
        dim.addColorStop(1, "rgba(8,4,8,0)");
        c.fillStyle = dim;
        c.fillRect(0, 0, w, h * 0.7);
    }
    beams(c, w, beam) {
        c.fillStyle = "#1C3E52";
        c.fillRect(0, 0, w, beam);
        for (let k = 0; k < 6; k++) {
            const x = (k + 0.5) * w / 6;
            [["#2E7A68", 34, 8], ["#2A5C8C", 26, 24], ["#3E927C", 16, 40]].forEach(([color, half, y]) => { c.fillStyle = color; c.fillRect(x - half, y, half * 2, 12); c.fillStyle = "#E3C67A"; c.fillRect(x - half, y + 10, half * 2, 2.4); });
            c.fillStyle = "#3E927C";
            c.fillRect(x - 6, 6, 12, beam * 0.4);
        }
        [["#27564C", 0.42], ["#1F4F86", 0.72]].forEach(([color, at]) => {
            const y = at * beam, tall = beam * 0.25;
            c.fillStyle = color;
            c.fillRect(0, y, w, tall);
            c.fillStyle = "#DDB04C";
            c.fillRect(0, y, w, 3);
            c.fillRect(0, y + tall - 3, w, 3);
            c.strokeStyle = "#E8C264";
            c.lineWidth = 2.6;
            for (let x = 34; x < w; x += 44) {
                c.beginPath();
                c.arc(x, y + tall / 2, tall * 0.28, 0, 7);
                c.stroke();
                c.beginPath();
                c.moveTo(x + 12, y + tall * 0.75);
                c.quadraticCurveTo(x + 22, y, x + 32, y + tall * 0.75);
                c.stroke();
            }
            c.fillStyle = "#B03A28";
            c.fillRect(w / 2 - 52, y + 4, 104, tall - 8);
            c.strokeStyle = "#F0CE72";
            c.strokeRect(w / 2 - 52, y + 4, 104, tall - 8);
            c.beginPath();
            for (let x = -44; x <= 44; x += 4)
                c.lineTo(w / 2 + x, y + tall / 2 + Math.sin(x / 6) * tall * 0.2);
            c.stroke();
        });
    }
}
TurboChinaRoofPictures.RIBS = 8;
class TurboChinaHallModel {
    constructor(three, model, mergeGeometries) {
        this.three = three;
        this.model = model;
        this.mergeGeometries = mergeGeometries;
        this.tiles = [];
        this.walls = [];
    }
    roof({ w, d, h, ridge, lift, x = 0, y, z = 0, tile, trim, fine = 8 }) {
        const a = w / 2, b = d / 2, r = ridge / 2, steps = Math.max(3, Math.round(fine * 0.6)), positions = [], uvs = [], index = [], under = [], M = TurboChinaHallModel.TILE_M;
        const bend = (t) => h * (0.62 * t + 0.38 * t * t), curl = (s, t) => lift * Math.pow(Math.abs(s), 5) * Math.pow(1 - t, 3);
        const long = (s, t, side) => [s * (a * (1 - t) + r * t) * side, y + bend(t) + curl(s, t), side * b * (1 - t)], wide = (s, t, side) => [side * (a * (1 - t) + r * t), y + bend(t) + curl(s, t), -s * b * (1 - t) * side];
        [long, wide].forEach((spot, kind) => [1, -1].forEach(side => {
            const first = positions.length / 3, slope = Math.hypot(h, kind ? a - r : b);
            for (let row = 0; row <= steps; row++)
                for (let k = 0; k <= fine; k++) {
                    const s = k / fine * 2 - 1, t = row / steps, p = spot(s, t, side);
                    positions.push(x + p[0], p[1], z + p[2]);
                    uvs.push((kind ? -p[2] : p[0]) * side / M, t * slope / M);
                }
            for (let row = 0; row < steps; row++)
                for (let k = 0; k < fine; k++) {
                    const at = first + row * (fine + 1) + k, up = at + fine + 1;
                    index.push(at, at + 1, up, up, at + 1, up + 1);
                }
            for (let k = 0; k < fine; k++) {
                const ends = [k, k + 1].map(at => at / fine * 2 - 1), [p, q] = ends.map(s => spot(s, 0, side)), [e, f] = ends.map(s => { const inner = spot(s * 0.99, 0.3, side); return [inner[0], y - 0.5, inner[2]]; }), low = (v) => [v[0], v[1] - 0.42, v[2]];
                [p, low(p), q, q, low(p), low(q), low(p), e, low(q), low(q), e, f].forEach(v => under.push(x + v[0], v[1], z + v[2]));
            }
        }));
        const surface = new this.three.BufferGeometry();
        surface.setAttribute("position", new this.three.Float32BufferAttribute(positions, 3));
        surface.setAttribute("uv", new this.three.Float32BufferAttribute(uvs, 2));
        surface.setIndex(index);
        surface.computeVertexNormals();
        this.tiles.push(this.tinted(surface.toNonIndexed(), tile));
        const eave = new this.three.BufferGeometry();
        eave.setAttribute("position", new this.three.Float32BufferAttribute(under, 3));
        eave.computeVertexNormals();
        this.model.add(eave, TurboChinaHallModel.SOFFIT);
        this.ridges(spotAt => long(1, spotAt, 1), { r, h, x, y, z, trim, thick: Math.max(0.16, h * 0.045) });
    }
    ridges(hip, { r, h, x, y, z, trim, thick }) {
        const m = this.model;
        [1, -1].forEach(p => [1, -1].forEach(q => { for (let k = 0; k < 4; k++) {
            const [a, b] = [hip(k / 4), hip((k + 1) / 4)];
            m.rod([x + a[0] * p, a[1] + thick * 0.5, z + a[2] * q], [x + b[0] * p, b[1] + thick * 0.5, z + b[2] * q], thick, trim, 4);
        } }));
        m.box(r * 2 + thick * 2, thick * 4.4, thick * 2.2, x, y + h - thick * 0.8, z, trim);
        [1, -1].forEach(p => { m.box(thick * 2.6, thick * 8, thick * 2.8, x + p * r, y + h - thick * 0.8, z, trim); m.box(thick * 2.6, thick * 2.2, thick * 2.2, x + p * (r - thick * 1.6), y + h + thick * 6, z, trim); });
    }
    wall(w, h, d, x, y, z, bay) {
        const box = new this.three.BoxGeometry(w, h, d).translate(x, y + h / 2, z), uv = box.attributes.uv, spans = [d, d, w, w, w, w];
        for (let k = 0; k < uv.count; k++)
            uv.setX(k, uv.getX(k) * Math.max(1, Math.round(spans[Math.floor(k / 4)] / bay)) / 2);
        this.walls.push(this.tinted(box.toNonIndexed(), 0xFFFFFF));
    }
    tinted(geometry, hex) {
        const color = new this.three.Color(hex), colors = new Float32Array(geometry.attributes.position.count * 3);
        for (let k = 0; k < colors.length; k += 3)
            color.toArray(colors, k);
        geometry.setAttribute("color", new this.three.BufferAttribute(colors, 3));
        return geometry;
    }
    take(matrix) {
        const painted = this.model.empty ? null : this.model.take(matrix), [tiles, walls] = [this.tiles, this.walls].map(list => { const merged = list.length ? this.mergeGeometries(list).applyMatrix4(matrix) : null; list.length = 0; return merged; });
        return { painted, tiles, walls };
    }
}
TurboChinaHallModel.TILE_M = 2.6;
TurboChinaHallModel.SOFFIT = 0x5A2A1C;
