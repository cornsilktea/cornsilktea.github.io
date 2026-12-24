"use strict";
class TurboMasonryPicture {
    constructor(tex, plan) {
        this.tex = tex;
        this.plan = plan;
        this.stones = [];
        this.lay();
    }
    lay() {
        const { size, rows, wide, colors } = this.plan, h = size / rows;
        for (let row = 0; row < rows; row++) {
            const widths = [];
            let sum = 0;
            while (sum < size - wide[0] * 0.6) {
                const w = TurboRandom.between(wide[0], wide[1]);
                widths.push(w);
                sum += w;
            }
            let x = -TurboRandom.between(0, wide[1]);
            widths.forEach(w => { const fitted = w * size / sum; this.stones.push({ x, y: row * h, w: fitted, h, color: colors[Math.floor(Math.random() * colors.length)], height: TurboRandom.between(0.55, 1), worn: Math.random() }); x += fitted; });
        }
    }
    eachWrapped(draw) {
        const { size } = this.plan;
        this.stones.forEach(stone => { draw(stone); if (stone.x < 0)
            draw({ ...stone, x: stone.x + size }); });
    }
    outline(c, { x, y, w, h, worn }, inset) {
        const { gap, chips } = this.plan, a = gap / 2 + inset, skew = (k) => Math.sin(worn * 97 + k * 2.3) * gap * 0.35, cut = worn < chips ? h * (0.16 + worn / chips * 0.2) : 0;
        c.beginPath();
        c.moveTo(x + a + cut, y + a + skew(0));
        c.lineTo(x + w - a, y + a + skew(1));
        c.lineTo(x + w - a + skew(2) * 0.4, y + h - a);
        c.lineTo(x + a, y + h - a + skew(3));
        c.lineTo(x + a, y + a + cut);
        c.closePath();
    }
    patch(c, x, y, rx, ry, rgb, strength) {
        const { size } = this.plan;
        [-size, 0, size].forEach(dx => [-size, 0, size].forEach(dy => {
            if (x + dx + rx < 0 || x + dx - rx > size || y + dy + ry < 0 || y + dy - ry > size)
                return;
            c.save();
            c.translate(x + dx, y + dy);
            c.scale(1, ry / rx);
            const soft = c.createRadialGradient(0, 0, 0, 0, 0, rx);
            soft.addColorStop(0, "rgba(" + rgb + "," + strength + ")");
            soft.addColorStop(1, "rgba(" + rgb + ",0)");
            c.fillStyle = soft;
            c.fillRect(-rx, -rx, rx * 2, rx * 2);
            c.restore();
        }));
    }
    map() {
        const { size, joint, gap, moss, streaks } = this.plan, any = () => Math.random() * size;
        return this.tex.cityCanvas(size, size, c => {
            c.fillStyle = joint;
            c.fillRect(0, 0, size, size);
            this.eachWrapped(stone => {
                const { x, y, w, h, color, height, worn } = stone;
                this.outline(c, stone, 0);
                c.fillStyle = color;
                c.fill();
                c.save();
                c.clip();
                c.fillStyle = height > 0.78 ? "rgba(255,246,226," + (height - 0.78) * 0.7 + ")" : "rgba(24,20,16," + (0.78 - height) * 0.75 + ")";
                c.fillRect(x, y, w, h);
                c.fillStyle = "rgba(255,248,232,0.20)";
                c.fillRect(x, y + gap / 2, w, gap * 0.8);
                c.fillStyle = "rgba(20,16,12,0.30)";
                c.fillRect(x, y + h - gap * 1.5, w, gap);
                c.fillStyle = "rgba(20,16,12,0.16)";
                c.fillRect(x + w - gap * 1.4, y, gap, h);
                if (worn > 0.8)
                    this.crack(c, stone);
                c.restore();
            });
            for (let k = 0; k < size * 5; k++) {
                c.fillStyle = k % 3 ? "rgba(28,24,18,0.17)" : "rgba(255,248,230,0.15)";
                const r = Math.random() * size / 480 + 0.5;
                c.fillRect(any(), any(), r, r);
            }
            for (let k = 0; k < 14; k++)
                this.patch(c, any(), any(), size * TurboRandom.between(0.08, 0.24), size * TurboRandom.between(0.05, 0.16), k % 2 ? "250,240,216" : "34,30,26", 0.16);
            for (let k = 0; k < streaks; k++)
                this.patch(c, any(), any(), size * TurboRandom.between(0.012, 0.035), size * TurboRandom.between(0.12, 0.3), k % 3 ? "30,28,24" : "236,230,214", 0.28);
            for (let k = 0; k < moss; k++)
                this.patch(c, any(), any(), size * TurboRandom.between(0.02, 0.07), size * TurboRandom.between(0.015, 0.05), k % 3 ? "78,86,44" : "128,122,62", 0.42);
        });
    }
    crack(c, { x, y, w, h, worn }) {
        c.strokeStyle = "rgba(24,20,16,0.55)";
        c.lineWidth = this.plan.gap * 0.32;
        c.beginPath();
        let at = x + w * (worn - 0.8) * 4 + w * 0.1;
        c.moveTo(at, y);
        for (let k = 1; k <= 4; k++) {
            at += Math.sin(worn * 400 + k * 5) * h * 0.14;
            c.lineTo(at, y + h * k / 4);
        }
        c.stroke();
    }
    normal(strength) {
        const { size, gap } = this.plan, small = TurboMasonryPicture.NORMAL_SIZE, canvas = document.createElement("canvas");
        canvas.width = canvas.height = small;
        const c = canvas.getContext("2d");
        c.fillStyle = "#101010";
        c.fillRect(0, 0, small, small);
        c.scale(small / size, small / size);
        this.eachWrapped(stone => [0, gap * 0.5, gap].forEach((inset, k) => { const tone = Math.round((0.42 + 0.2 * k) * 255 * (0.72 + 0.28 * stone.height)); this.outline(c, stone, inset); c.fillStyle = "rgb(" + tone + "," + tone + "," + tone + ")"; c.fill(); }));
        for (let k = 0; k < size * 3; k++) {
            c.fillStyle = k % 2 ? "rgba(0,0,0,0.16)" : "rgba(255,255,255,0.10)";
            const r = TurboRandom.between(1, size / 170);
            c.fillRect(Math.random() * size, Math.random() * size, r, r);
        }
        const pixels = c.getImageData(0, 0, small, small).data;
        return this.tex.heightNormal(small, small, (x, y) => pixels[(y * small + x) * 4] / 255, strength);
    }
}
TurboMasonryPicture.NORMAL_SIZE = 512;
class TurboMasonryModel {
    constructor(three, shapes, mergeGeometries, tileM) {
        this.three = three;
        this.shapes = shapes;
        this.mergeGeometries = mergeGeometries;
        this.tileM = tileM;
        this.parts = [];
    }
    add(source, tint, foot = 1, height = 1) {
        const geometry = source.index ? source.toNonIndexed() : source, spots = geometry.attributes.position, colors = new Float32Array(spots.count * 3), color = new this.three.Color(tint);
        geometry.computeBoundingBox();
        const low = geometry.boundingBox.min.y;
        for (let k = 0; k < spots.count; k++) {
            const shade = foot + (1 - foot) * Math.min(1, (spots.getY(k) - low) / height);
            colors[k * 3] = color.r * shade;
            colors[k * 3 + 1] = color.g * shade;
            colors[k * 3 + 2] = color.b * shade;
        }
        geometry.setAttribute("color", new this.three.BufferAttribute(colors, 3));
        this.parts.push(geometry);
        return geometry;
    }
    box(w, h, d, x, y, z, tint, foot = 1) {
        return this.add(this.shapes.scaleBoxUv(new this.three.BoxGeometry(w, h, d), w, h, d, this.tileM, this.tileM).translate(x, y + h / 2, z), tint, foot, Math.min(h, 1.6));
    }
    plate(shape, depth, x, y, z, yaw, tint) {
        const geometry = depth ? new this.three.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 7 }) : new this.three.ShapeGeometry(shape, 7), uv = geometry.attributes.uv;
        for (let k = 0; k < uv.count; k++)
            uv.setXY(k, uv.getX(k) / this.tileM, uv.getY(k) / this.tileM);
        return this.add(geometry.rotateY(yaw).translate(x, y, z), tint);
    }
    run(edge, outward, profile, tints, footing) {
        const spots = [], uvs = [], colors = [], index = [], color = new this.three.Color(), count = edge.length;
        let up = 0;
        for (let face = 0; face < profile.length - 1; face++) {
            const [x0, y0] = profile[face], [x1, y1] = profile[face + 1], long = Math.hypot(x1 - x0, y1 - y0), first = spots.length / 3;
            let walked = 0;
            color.setHex(tints[face]);
            edge.forEach((spot, k) => {
                const back = edge[Math.max(0, k - 1)], ahead = edge[Math.min(count - 1, k + 1)], dx = ahead.x - back.x, dz = ahead.z - back.z, size = (Math.hypot(dx, dz) || 1) * outward, ox = dz / size, oz = -dx / size;
                if (k)
                    walked += Math.hypot(spot.x - back.x, spot.z - back.z);
                const sunk = (y) => footing && y < 0 ? footing[k] : 0, sinkStart = sunk(y0), sinkEnd = sunk(y1);
                [[x0, y0 - sinkStart, up - sinkStart], [x1, y1 - sinkEnd, up + long + sinkEnd]].forEach(([out, y, v]) => { spots.push(spot.x + ox * out, spot.y + y, spot.z + oz * out); uvs.push(walked / this.tileM, v / this.tileM); colors.push(color.r, color.g, color.b); });
                if (k < count - 1) {
                    const a = first + k * 2;
                    if (outward > 0)
                        index.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
                    else
                        index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
                }
            });
            up += long;
        }
        const geometry = new this.three.BufferGeometry(), put = (name, list, items) => geometry.setAttribute(name, new this.three.Float32BufferAttribute(list, items));
        put("position", spots, 3);
        put("uv", uvs, 2);
        put("color", colors, 3);
        geometry.setIndex(index);
        geometry.computeVertexNormals();
        this.parts.push(geometry.toNonIndexed());
    }
    get empty() { return !this.parts.length; }
    put(ready) { this.parts.push(ready); }
    take() { const merged = this.mergeGeometries(this.parts); this.parts.length = 0; return merged; }
}
