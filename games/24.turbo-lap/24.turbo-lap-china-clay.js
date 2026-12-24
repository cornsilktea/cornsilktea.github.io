"use strict";
class TurboClayPictures {
    constructor(tex) {
        this.tex = tex;
    }
    rammed() {
        return this.tex.cityCanvas(1024, 1024, (c, w, h) => {
            const layers = 11, tall = h / layers;
            c.fillStyle = "#A8703F";
            c.fillRect(0, 0, w, h);
            for (let k = 0; k < layers; k++) {
                const y = k * tall, bed = c.createLinearGradient(0, y, 0, y + tall);
                bed.addColorStop(0, "rgba(58,38,22,0.34)");
                bed.addColorStop(0.12, "rgba(236,200,150,0.14)");
                bed.addColorStop(1, k % 2 ? "rgba(84,58,36,0.2)" : "rgba(210,170,118,0.12)");
                c.fillStyle = bed;
                c.fillRect(0, y, w, tall);
            }
            for (let k = 0; k < 900; k++) {
                const x = Math.random() * w, y = Math.random() * h, r = TurboRandom.between(6, 26);
                c.fillStyle = ["rgba(70,46,28,0.12)", "rgba(228,190,140,0.12)", "rgba(120,84,52,0.14)"][k % 3];
                c.beginPath();
                for (let n = 0; n < 7; n++) {
                    const turn = n * 0.9, far = r * TurboRandom.between(0.6, 1.1);
                    c.lineTo(x + Math.cos(turn) * far, y + Math.sin(turn) * far * 0.8);
                }
                c.fill();
            }
            this.stain(c, w, h, 60);
            this.grit(c, w, h, 9000);
            c.strokeStyle = "rgba(52,32,16,0.5)";
            for (let k = 0; k < 26; k++) {
                let x = Math.random() * w, y = Math.random() * h * 0.8;
                c.lineWidth = TurboRandom.between(1, 3.4);
                c.beginPath();
                c.moveTo(x, y);
                for (let n = 0; n < 9; n++) {
                    x += TurboRandom.between(-16, 16);
                    y += TurboRandom.between(10, 34);
                    c.lineTo(x, y);
                }
                c.stroke();
            }
            for (let k = 0; k < 40; k++) {
                const x = Math.random() * w, y = Math.round(Math.random() * layers) * tall, r = TurboRandom.between(4, 12);
                c.fillStyle = "rgba(52,32,16,0.55)";
                c.beginPath();
                c.arc(x, y, r, 0, 7);
                c.fill();
                c.fillStyle = "rgba(214,170,116,0.35)";
                c.beginPath();
                c.arc(x, y + r * 0.5, r * 0.7, 0, 3.14);
                c.fill();
            }
        });
    }
    ground() {
        return this.tex.cityCanvas(512, 512, (c, w, h) => {
            c.fillStyle = "#8A5F3A";
            c.fillRect(0, 0, w, h);
            this.stain(c, w, h, 50);
            this.grit(c, w, h, 5200);
            for (let k = 0; k < 90; k++) {
                const x = Math.random() * w, y = Math.random() * h, r = TurboRandom.between(2, 8);
                c.fillStyle = "rgba(48,30,16,0.45)";
                c.beginPath();
                c.ellipse(x + 2, y + 2, r, r * 0.7, k, 0, 7);
                c.fill();
                c.fillStyle = k % 3 ? "#B08B60" : "#9A6A48";
                c.beginPath();
                c.ellipse(x, y, r, r * 0.7, k, 0, 7);
                c.fill();
            }
        });
    }
    roof() {
        return this.tex.cityCanvas(512, 1024, (c, w, h) => {
            c.fillStyle = "#8A8780";
            c.fillRect(0, 0, w, h);
            for (let k = 0; k < 28; k++) {
                const x = k * w / 28, rib = c.createLinearGradient(x, 0, x + w / 28, 0);
                rib.addColorStop(0, "rgba(40,38,34,0.5)");
                rib.addColorStop(0.3, "rgba(236,232,220,0.24)");
                rib.addColorStop(1, "rgba(40,38,34,0.12)");
                c.fillStyle = rib;
                c.fillRect(x, 0, w / 28, h);
            }
            const dim = c.createLinearGradient(0, 0, 0, h);
            [[0, 0.34], [0.2, 0.12], [0.5, 0], [0.8, 0.12], [1, 0.34]].forEach(([at, dark]) => dim.addColorStop(at, "rgba(46,38,30," + dark + ")"));
            c.fillStyle = dim;
            c.fillRect(0, 0, w, h);
            [[0.21, 0.06], [0.455, 0.09], [0.73, 0.06]].forEach(([top, tall]) => this.skylight(c, w, top * h, tall * h));
            this.grit(c, w, h, 1500);
        });
    }
    gallery() {
        return this.tex.cityCanvas(512, 512, (c, w, h) => {
            const face = c.createLinearGradient(0, 0, 0, h);
            face.addColorStop(0, "#A79F90");
            face.addColorStop(0.6, "#9A9080");
            face.addColorStop(1, "#7D7060");
            c.fillStyle = face;
            c.fillRect(0, 0, w, h);
            this.stain(c, w, h, 26);
            this.skylight(c, w, h * 0.12, h * 0.24);
            c.fillStyle = "#6A6052";
            c.fillRect(0, h * 0.45, w, 7);
            c.fillStyle = "rgba(255,240,214,0.25)";
            c.fillRect(0, h * 0.45 + 7, w, 3);
            for (const x of [0, w / 2]) {
                c.fillStyle = "#8B8273";
                c.fillRect(x, 0, 34, h);
                c.fillStyle = "rgba(36,28,20,0.4)";
                c.fillRect(x + 34, 0, 7, h);
                c.fillStyle = "rgba(255,244,222,0.3)";
                c.fillRect(x, 0, 4, h);
            }
            this.grit(c, w, h, 2200);
        });
    }
    logBeds() {
        return this.tex.cityCanvas(1024, 512, (c, w, h) => {
            const logs = 15, wide = w / logs;
            c.fillStyle = "#AD7544";
            c.fillRect(0, 0, w, h);
            this.stain(c, w, h, 40);
            for (let k = 0; k < logs; k++) {
                const shift = TurboRandom.between(-6, 6), deep = TurboRandom.between(0.35, 0.75);
                for (let y = 0; y < h; y += 4) {
                    const x = k * wide + shift + Math.sin(y * 0.02 + k) * 5, bed = c.createLinearGradient(x, 0, x + wide, 0);
                    bed.addColorStop(0, "rgba(46,28,15," + deep + ")");
                    bed.addColorStop(0.3, "rgba(92,60,34,0.25)");
                    bed.addColorStop(0.62, "rgba(244,204,150,0.32)");
                    bed.addColorStop(1, "rgba(60,38,20,0.2)");
                    c.fillStyle = bed;
                    c.fillRect(x, y, wide, 4);
                }
            }
            c.strokeStyle = "rgba(44,26,12,0.5)";
            for (let k = 0; k < 34; k++) {
                let x = Math.random() * w, y = Math.random() * h;
                c.lineWidth = TurboRandom.between(1, 3);
                c.beginPath();
                c.moveTo(x, y);
                for (let n = 0; n < 6; n++) {
                    x += TurboRandom.between(-22, 22);
                    y += TurboRandom.between(-6, 26);
                    c.lineTo(x, y);
                }
                c.stroke();
            }
            this.grit(c, w, h, 6000);
        });
    }
    warrior() {
        return this.tex.cityCanvas(1024, 1024, (c, w, h) => {
            const half = w * TurboClayPictures.BODY_SHARE;
            c.fillStyle = "#B08A66";
            c.fillRect(0, 0, w, h);
            this.robe(c, half, h * 0.52, h);
            this.armour(c, half, h * 0.06, h * 0.66);
            c.save();
            c.translate(half, 0);
            this.head(c, half, h * 0.5);
            c.restore();
            this.stain(c, w, h, 46);
            this.grit(c, w, h, 9000);
        });
    }
    robe(c, w, top, bottom) {
        c.fillStyle = "#A37E5C";
        c.fillRect(0, top, w, bottom - top);
        for (let k = 0; k < 22; k++) {
            const x = k * w / 22, fold = c.createLinearGradient(x, 0, x + w / 22, 0);
            fold.addColorStop(0, "rgba(46,28,16,0.62)");
            fold.addColorStop(0.35, "rgba(240,206,160,0.36)");
            fold.addColorStop(1, "rgba(46,28,16,0.1)");
            c.fillStyle = fold;
            c.fillRect(x, top, w / 22, bottom - top);
        }
        c.fillStyle = "rgba(46,28,16,0.5)";
        c.fillRect(0, bottom - 34, w, 8);
    }
    armour(c, w, top, bottom) {
        const rows = 9, cols = 14, tall = (bottom - top) / rows, wide = w / cols;
        c.fillStyle = "#5C4330";
        c.fillRect(0, top, w, bottom - top);
        for (let row = 0; row < rows; row++)
            for (let k = 0; k < cols; k++) {
                const x = k * wide + 2, y = top + row * tall + 2, plate = c.createLinearGradient(0, y, 0, y + tall);
                plate.addColorStop(0, "#C39C74");
                plate.addColorStop(0.75, "#9D7855");
                plate.addColorStop(1, "#6E503A");
                c.fillStyle = plate;
                c.fillRect(x, y, wide - 4, tall - 5);
                [[0.25, 0.3], [0.75, 0.3], [0.5, 0.68]].forEach(([p, q]) => { c.fillStyle = "#5A412E"; c.beginPath(); c.arc(x + (wide - 4) * p, y + tall * q, 3.4, 0, 7); c.fill(); c.fillStyle = "#E2C096"; c.beginPath(); c.arc(x + (wide - 4) * p - 1, y + tall * q - 1.4, 1.8, 0, 7); c.fill(); });
            }
        c.fillStyle = "#4A3424";
        c.fillRect(0, bottom - 6, w, 8);
        c.fillStyle = "#8E6A49";
        c.fillRect(0, 0, w, top);
        c.fillStyle = "#4A3424";
        c.fillRect(0, top - 6, w, 6);
    }
    head(c, w, h) {
        c.fillStyle = "#B68F6A";
        c.fillRect(0, 0, w, h);
        c.fillStyle = "#6A4E39";
        c.fillRect(0, 0, w, h * 0.34);
        c.fillRect(0, 0, w * 0.27, h * 0.72);
        c.fillRect(w * 0.73, 0, w * 0.27, h * 0.72);
        c.strokeStyle = "rgba(38,24,14,0.5)";
        c.lineWidth = 3;
        for (let k = 0; k < 40; k++) {
            c.beginPath();
            c.moveTo(k * w / 40, 0);
            c.lineTo(k * w / 40 + 6, h * 0.32);
            c.stroke();
        }
        const x = w / 2, ink = "#3A2619";
        c.fillStyle = ink;
        [-1, 1].forEach(side => { c.beginPath(); c.ellipse(x + side * w * 0.085, h * 0.5, w * 0.042, h * 0.024, 0, 0, 7); c.fill(); c.fillRect(x + side * w * 0.085 - w * 0.055, h * 0.43, w * 0.11, h * 0.022); });
        c.fillStyle = "rgba(58,38,25,0.55)";
        c.fillRect(x - w * 0.03, h * 0.6, w * 0.06, h * 0.02);
        c.fillStyle = "#4E3423";
        c.fillRect(x - w * 0.075, h * 0.645, w * 0.15, h * 0.02);
        c.fillStyle = "#7C4F3A";
        c.fillRect(x - w * 0.045, h * 0.685, w * 0.09, h * 0.026);
        c.fillStyle = "rgba(255,226,184,0.35)";
        c.fillRect(x - w * 0.014, h * 0.46, w * 0.028, h * 0.14);
    }
    skylight(c, w, top, tall) {
        const panes = 8, sky = c.createLinearGradient(0, top, 0, top + tall);
        sky.addColorStop(0, "#F4DDBE");
        sky.addColorStop(0.5, "#FFF1D8");
        sky.addColorStop(1, "#EED3B4");
        c.fillStyle = "#4C473F";
        c.fillRect(0, top - 6, w, tall + 12);
        c.fillStyle = sky;
        c.fillRect(0, top, w, tall);
        c.fillStyle = "#6B655A";
        for (let k = 0; k < panes; k++)
            c.fillRect(k * w / panes, top, 5, tall);
        c.fillRect(0, top + tall / 2 - 2, w, 4);
    }
    stain(c, w, h, count) {
        for (let k = 0; k < count; k++) {
            const x = Math.random() * w, y = Math.random() * h, r = TurboRandom.between(w * 0.03, w * 0.13), rgb = k % 2 ? "58,36,20" : "232,192,140";
            [-w, 0, w].forEach(dx => [-h, 0, h].forEach(dy => { const soft = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); soft.addColorStop(0, "rgba(" + rgb + ",0.2)"); soft.addColorStop(1, "rgba(" + rgb + ",0)"); c.fillStyle = soft; c.fillRect(x + dx - r, y + dy - r, r * 2, r * 2); }));
        }
    }
    grit(c, w, h, count) { for (let k = 0; k < count; k++) {
        const r = TurboRandom.between(0.8, 2.6);
        c.fillStyle = k % 2 ? "rgba(48,30,16,0.26)" : "rgba(246,212,162,0.2)";
        c.fillRect(Math.random() * w, Math.random() * h, r, r);
    } }
}
TurboClayPictures.EARTH_M = 7;
TurboClayPictures.BODY_SHARE = 0.5;
class TurboClayFigure {
    constructor(three, mergeGeometries) {
        this.three = three;
        this.mergeGeometries = mergeGeometries;
        this.parts = [];
    }
    add(source, tone, place) {
        const geometry = source.index ? source.toNonIndexed() : source, { position, normal, uv } = geometry.attributes, { up, front, base, foot, footM } = TurboClayFigure.LIGHT, [pu, pv] = TurboClayFigure.PLAIN, colors = [];
        for (let k = 0; k < position.count; k++) {
            const y = position.getY(k), shade = tone * (base + up * Math.max(0, normal.getY(k) * 0.5 + 0.5) + front * normal.getZ(k)) * (foot + (1 - foot) * Math.min(1, y / footM));
            colors.push(shade, shade, shade);
            const [u, v] = place ? place(uv.getX(k), uv.getY(k), y) : [pu + uv.getX(k) * 0.12, pv + uv.getY(k) * 0.12];
            uv.setXY(k, u, v);
        }
        geometry.setAttribute("color", new this.three.Float32BufferAttribute(colors, 3));
        geometry.deleteAttribute("normal");
        this.parts.push(geometry);
    }
    limb(from, to, thick0, thick1, sides, tone) {
        const a = new this.three.Vector3(...from), b = new this.three.Vector3(...to), turn = new this.three.Quaternion().setFromUnitVectors(new this.three.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        this.add(new this.three.CylinderGeometry(thick1, thick0, a.distanceTo(b), sides, 1, true).applyQuaternion(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), tone);
    }
    take() { const merged = this.mergeGeometries(this.parts); this.parts.length = 0; return merged; }
}
TurboClayFigure.LIGHT = { up: 0.42, front: 0.2, base: 0.56, foot: 0.42, footM: 0.9 };
TurboClayFigure.PLAIN = [0.74, 0.2];
class TurboTerracottaWarrior extends TurboClayFigure {
    near() { return this.build(9, 5, 8, 6); }
    far() { return this.build(6, 3, 6, 4); }
    tiny() {
        const [low, high] = TurboTerracottaWarrior.SPAN, share = TurboClayPictures.BODY_SHARE;
        this.add(new this.three.LatheGeometry([[0.34, 0], [0.33, 0.9], [0.44, 1.36], [0.1, 1.66]].map(([r, y]) => new this.three.Vector2(r, y)), 4, Math.PI).scale(1.05, 1, 0.8), 1, (u, _, y) => [u * share, Math.max(0, (y - low) / (high - low))]);
        this.add(new this.three.SphereGeometry(0.17, 4, 3).rotateY(-Math.PI / 2).scale(0.92, 1.35, 1).translate(0, 1.85, 0.02), 1.02, (u, v) => [share + u * share, 0.5 + v * 0.5]);
        return this.take();
    }
    build(round, sides, across, down) {
        const [low, high] = TurboTerracottaWarrior.SPAN, share = TurboClayPictures.BODY_SHARE, body = round > 8 ? TurboTerracottaWarrior.BODY : TurboTerracottaWarrior.BODY.filter((_, k) => k !== 3);
        this.add(new this.three.LatheGeometry(body.map(([r, y]) => new this.three.Vector2(r, y)), round, Math.PI).scale(1.08, 1, 0.82), 1, (u, _, y) => [u * share, (y - low) / (high - low)]);
        this.add(new this.three.SphereGeometry(0.155, across, down).rotateY(-Math.PI / 2).scale(0.92, 1.25, 1).translate(0, 1.83, 0.03), 1.06, (u, v) => [share + u * share, 0.5 + v * 0.5]);
        this.add(new this.three.CylinderGeometry(0.05, 0.075, 0.13, sides).translate(0.05, 2.06, -0.05), 0.62);
        [1, -1].forEach(side => {
            this.limb([side * 0.16, 0.02, 0.02], [side * 0.15, 0.5, 0], 0.095, 0.13, sides, 0.8);
            this.limb([side * 0.33, 1.46, 0], [side * 0.43, 1.1, 0], 0.12, 0.1, sides, 0.98);
            this.limb([side * 0.43, 1.12, 0], [side * 0.38, 0.86, side > 0 ? 0.24 : 0.1], 0.1, 0.075, sides, 0.92);
            if (round > 8) {
                this.add(new this.three.BoxGeometry(0.17, 0.09, 0.32).translate(side * 0.16, 0.05, 0.08), 0.75);
            }
        });
        if (round > 8)
            this.add(new this.three.TorusGeometry(0.115, 0.045, 3, 6).rotateX(Math.PI / 2).translate(0, 1.6, 0.01), 0.86);
        return this.take();
    }
}
TurboTerracottaWarrior.BODY = [[0.36, 0.44], [0.29, 0.98], [0.32, 1.38], [0.2, 1.54], [0.1, 1.68]];
TurboTerracottaWarrior.SPAN = [0.44, 1.68];
class TurboTerracottaHorse extends TurboClayFigure {
    build() {
        const round = (x, y, z, sx, sy, sz, tone = 1) => this.add(new this.three.SphereGeometry(1, 8, 6).scale(sx, sy, sz).translate(x, y, z), tone);
        round(0, 1.18, 0, 0.33, 0.36, 0.82);
        round(0, 1.24, -0.52, 0.36, 0.38, 0.38);
        round(0, 1.22, 0.5, 0.34, 0.39, 0.36);
        this.limb([0, 1.3, 0.62], [0, 1.95, 1.02], 0.3, 0.17, 7, 1);
        round(0, 1.98, 1.2, 0.14, 0.17, 0.36, 1.04);
        this.add(new this.three.BoxGeometry(0.07, 0.62, 0.16).rotateX(0.55).translate(0, 1.78, 0.74), 0.7);
        this.limb([0, 1.42, -0.84], [0, 0.78, -1.02], 0.09, 0.05, 5, 0.7);
        [1, -1].forEach(side => { this.add(new this.three.ConeGeometry(0.045, 0.16, 4).translate(side * 0.08, 2.2, 1), 0.9); [[0.56, 0.02], [-0.62, -0.06]].forEach(([z, bend]) => { this.limb([side * 0.2, 1.05, z], [side * 0.19, 0.52, z + bend], 0.13, 0.075, 5, 0.92); this.limb([side * 0.19, 0.54, z + bend], [side * 0.19, 0, z], 0.075, 0.09, 5, 0.84); }); });
        return this.take();
    }
}
