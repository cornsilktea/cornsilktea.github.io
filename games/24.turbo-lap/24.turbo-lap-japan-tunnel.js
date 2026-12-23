"use strict";
class TurboTunnelMouths {
    constructor(three, land) {
        this.three = three;
        this.land = land;
    }
    blocksWay(x, z, size) {
        if (this.land.hollowAt(x + size / 2, z + size / 2))
            return true;
        return [[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => this.land.coversRoad(x + a * size, z + b * size));
    }
    ground() {
        const { land } = this, { FINE, SLOPE_M } = TurboTunnelMouths, { x, z } = land.frame, size = land.cell / FINE, spots = [], normals = [], uvs = [], colors = [], index = [], normal = new this.three.Vector3();
        land.patchedCells().forEach(([column, row]) => {
            const first = spots.length / 3, x0 = x + column * land.cell, z0 = z + row * land.cell;
            for (let b = 0; b <= FINE; b++)
                for (let a = 0; a <= FINE; a++) {
                    const px = x0 + a * size, pz = z0 + b * size, y = land.heightAt(px, pz);
                    normal.set(land.heightAt(px - SLOPE_M, pz) - land.heightAt(px + SLOPE_M, pz), SLOPE_M * 2, land.heightAt(px, pz - SLOPE_M) - land.heightAt(px, pz + SLOPE_M)).normalize();
                    spots.push(px, y, pz);
                    normals.push(normal.x, normal.y, normal.z);
                    uvs.push((px - x) / land.frame.width, 1 - (pz - z) / land.frame.depth);
                    colors.push(...land.paintAt(px, pz, y));
                }
            for (let b = 0; b < FINE; b++)
                for (let a = 0; a < FINE; a++) {
                    if (this.blocksWay(x0 + a * size, z0 + b * size, size))
                        continue;
                    const k = first + b * (FINE + 1) + a, down = k + FINE + 1;
                    index.push(k, down, k + 1, k + 1, down, down + 1);
                }
        });
        const geometry = new this.three.BufferGeometry(), put = (name, list, items) => geometry.setAttribute(name, new this.three.Float32BufferAttribute(list, items));
        put("position", spots, 3);
        put("normal", normals, 3);
        put("uv", uvs, 2);
        put("color", colors, 3);
        return geometry.setIndex(index);
    }
}
TurboTunnelMouths.FINE = 8;
TurboTunnelMouths.SLOPE_M = 6;
class TurboTunnelPictures {
    constructor(tex) {
        this.tex = tex;
    }
    lining() {
        return this.tex.cityCanvas(1024, 512, (c, w, h) => {
            const vault = c.createLinearGradient(0, 0, 0, h);
            vault.addColorStop(0, "#6E6A68");
            vault.addColorStop(0.3, "#4C4A50");
            vault.addColorStop(0.5, "#34343C");
            vault.addColorStop(0.7, "#4C4A50");
            vault.addColorStop(1, "#6E6A68");
            c.fillStyle = vault;
            c.fillRect(0, 0, w, h);
            for (let x = 0; x < w; x += 128) {
                c.fillStyle = "rgba(16,16,22,0.55)";
                c.fillRect(x, 0, 5, h);
                c.fillStyle = "rgba(255,255,255,0.09)";
                c.fillRect(x + 5, 0, 5, h);
            }
            [0.33, 0.67].forEach(at => { const light = c.createLinearGradient(0, h * at - 52, 0, h * at + 52); light.addColorStop(0, "rgba(255,226,180,0)"); light.addColorStop(0.5, "rgba(255,232,196,0.62)"); light.addColorStop(1, "rgba(255,226,180,0)"); c.fillStyle = light; c.fillRect(0, h * at - 52, w, 104); });
            [0, 1].forEach(side => { c.save(); if (side) {
                c.translate(0, h);
                c.scale(1, -1);
            } this.tiles(c, w, h * TurboTunnelPictures.WALL_SHARE); c.restore(); });
        });
    }
    tiles(c, w, tall) {
        const wall = c.createLinearGradient(0, 0, 0, tall);
        wall.addColorStop(0, "#A9A7A4");
        wall.addColorStop(0.35, "#E4E0D8");
        wall.addColorStop(1, "#F2EDE2");
        c.fillStyle = wall;
        c.fillRect(0, 0, w, tall);
        c.fillStyle = "rgba(96,96,104,0.5)";
        for (let x = 0; x < w; x += 32)
            c.fillRect(x, 0, 2, tall);
        for (let y = 0; y < tall; y += 14)
            c.fillRect(0, y, w, 1.5);
        c.fillStyle = "#23262E";
        c.fillRect(0, 0, w, 7);
        c.fillStyle = "#2D4F86";
        c.fillRect(0, tall * 0.8, w, 9);
        c.fillStyle = "#D8688C";
        c.fillRect(0, tall * 0.8 + 12, w, 4);
        c.fillStyle = "#8D8B8C";
        c.fillRect(0, tall - 3, w, 5);
        for (let k = 0; k < 26; k++)
            this.blossom(c, (k * 0.382 % 1) * (w - 60) + 30, tall * (0.3 + 0.36 * (k * 0.618 % 1)), 5 + k % 3 * 2, k % 3 ? "#EE9DB6" : "#D9708F");
    }
    blossom(c, x, y, size, color) { c.fillStyle = color; for (let k = 0; k < 5; k++) {
        const a = k * 1.2566 + size;
        c.beginPath();
        c.ellipse(x + Math.cos(a) * size * 0.9, y + Math.sin(a) * size * 0.75, size * 0.8, size * 0.55, a, 0, 7);
        c.fill();
    } c.fillStyle = "#FFF2D8"; c.beginPath(); c.arc(x, y, size * 0.35, 0, 7); c.fill(); }
    plaque() { return this.tex.cityCanvas(512, 128, (c, w, h) => { c.fillStyle = "#23302F"; c.fillRect(0, 0, w, h); c.strokeStyle = "#D8C48A"; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = "#F0E2B4"; c.font = "bold 66px " + TurboTokyoSigns.FONT; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("富士見トンネル", w / 2, h / 2 + 3); }); }
}
TurboTunnelPictures.WALL_SHARE = 0.165;
class TurboRoadTunnel {
    constructor(three, line, from, to) {
        this.three = three;
        this.line = line;
        this.from = from;
        this.to = to;
    }
    lining() {
        const outline = this.outline(0), along = this.reached(outline), positions = [], uvs = [], colors = [];
        for (let i = this.from; i <= this.to; i++) {
            const glow = this.glowAt(i);
            outline.forEach(([side, up], k) => { const e = this.line.edgeAt(i, side, up); positions.push(e.x, e.y, e.z); uvs.push((i - this.from) * this.line.step / TurboRoadTunnel.PICTURE_M, along[k]); colors.push(...glow); });
        }
        return this.strips(positions, outline.length, { uv: uvs, color: colors });
    }
    rings() {
        const outline = this.outline(0.14), color = new this.three.Color(), rings = [];
        for (let i = this.from + 3; i < this.to - 1; i += TurboRoadTunnel.RING_EVERY) {
            const positions = [], colors = [];
            this.ringColor(i, color);
            [0, 0.32].forEach(step => outline.forEach(([side, up]) => { const a = this.line.edgeAt(i, side, up), b = this.line.edgeAt(i + 1, side, up).lerp(a, 1 - step); positions.push(b.x, b.y, b.z); colors.push(color.r, color.g, color.b); }));
            rings.push(this.strips(positions, outline.length, { color: colors }));
        }
        return rings;
    }
    lamps() {
        const { every, long, off, wide } = TurboRoadTunnel.LAMP, positions = [], index = [], height = (x) => TurboRoadTunnel.WALL + TurboRoadTunnel.RISE * Math.sqrt(1 - (x / TurboRoadTunnel.HALF) ** 2) - 0.12;
        for (let i = this.from + 1; i < this.to - long; i += every)
            [1, -1].forEach(side => { const first = positions.length / 3; for (let k = 0; k <= long; k++)
                [off - wide / 2, off + wide / 2].forEach(x => { const e = this.line.edgeAt(i + k, side * x, height(x)); positions.push(e.x, e.y, e.z); }); for (let k = 0; k < long; k++) {
                const a = first + k * 2;
                index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
            } });
        const geometry = new this.three.BufferGeometry();
        geometry.setAttribute("position", new this.three.Float32BufferAttribute(positions, 3));
        return geometry.setIndex(index);
    }
    roadShine() {
        const offsets = [-12, -8, -4, 0, 4, 8, 12], positions = [], colors = [];
        for (let i = this.from; i <= this.to; i++) {
            const glow = this.glowAt(i), ends = Math.min(1, (i - this.from) / 6, (this.to - i) / 6);
            offsets.forEach(off => { const e = this.line.edgeAt(i, off, 0.09), light = ends * (0.05 + 0.055 * Math.exp(-((Math.abs(off) - 5.6) ** 2) / 14)); positions.push(e.x, e.y, e.z); colors.push(...glow.map(value => value * light)); });
        }
        return this.strips(positions, offsets.length, { color: colors });
    }
    fittings(model) {
        const parts = [];
        for (let i = this.from + 8; i < this.to - 5; i += TurboRoadTunnel.FAN_EVERY) {
            [-2.6, 2.6].forEach(x => { model.rod([x, 8.35, -2.2], [x, 8.35, 2.2], 0.72, 0x8C94A0, 14); [-2.2, 2.2].forEach(z => { model.rod([x, 8.35, z - 0.12], [x, 8.35, z + 0.12], 0.8, 0xC9D0D8, 14); model.add(new this.three.CircleGeometry(0.62, 14).rotateY(z < 0 ? Math.PI : 0).translate(x, 8.35, z * 0.98), 0x15181E); }); });
            [-1, 1].forEach(side => { model.box(0.2, 1.1, 2.2, side * 12.3, 2.6, 0, 0x1FA65A); model.box(0.24, 0.7, 0.5, side * 12.28, 2.8, 0, 0xF4FFF6); });
            parts.push(model.shine(this.standing(i, 1), 0.5, 0.35));
        }
        return parts;
    }
    headwall(model, i, facing) {
        const { thick, half, top } = TurboRoadTunnel.HEAD, { HALF, WALL, RISE } = TurboRoadTunnel, shape = new this.three.Shape(), hole = new this.three.Path(), edge = Array.from({ length: 13 }, (_, k) => -half + k * half / 6);
        shape.moveTo(-half, -3);
        shape.lineTo(half, -3);
        edge.slice().reverse().forEach(x => shape.lineTo(x, this.crest(x)));
        shape.closePath();
        this.outline(-0.05).forEach(([side, up], k) => { if (k)
            hole.lineTo(side, up);
        else
            hole.moveTo(side, up); });
        hole.closePath();
        shape.holes.push(hole);
        model.add(new this.three.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick), 0x6E6860);
        const { wide, tall } = TurboRoadTunnel.STONE, shades = [0xA39B8D, 0x968E81, 0xB0A899, 0x8C857A];
        for (let row = 0, y = -0.8; y < top; row++, y += tall)
            for (let x = -half + (row % 2) * wide / 2; x < half - 0.5; x += wide) {
                const middle = x + wide / 2, high = y + tall, inside = Math.abs(middle) < HALF + 1.6 + wide / 2 && y < WALL + RISE * Math.sqrt(Math.max(0, 1 - (Math.max(0, Math.abs(middle) - wide / 2) / (HALF + 1.6)) ** 2)) + 1.5;
                if (!inside && high < Math.min(this.crest(x), this.crest(x + wide)) && Math.abs(middle) < half - 0.6)
                    model.box(wide - 0.09, tall - 0.08, 0.34, middle, y, 0.1, shades[(row * 7 + Math.round(x * 3)) % 4 & 3]);
            }
        for (let k = 0; k <= 20; k++) {
            const a = Math.PI * k / 20, x = Math.cos(a), y = Math.sin(a), big = k === 10 ? 1.35 : 1;
            model.add(new this.three.BoxGeometry(1.75 * big, 1.5, 0.9 * big).rotateZ(Math.atan2(y * HALF, x * RISE)).translate(x * (HALF + 0.8), WALL + y * (RISE + 0.8), 0.35), k % 2 ? 0xCFC6B4 : 0xBDB4A3);
        }
        [-1, 1].forEach(side => { for (let y = -0.8; y < WALL; y += 1.25)
            model.box(1.75, 1.2, 0.9, side * (HALF + 0.85), y, 0.35, Math.round(y * 4) % 2 ? 0xCFC6B4 : 0xBDB4A3); model.box(2.4, top + 1.6, 1.5, side * 17.4, -0.8, 0.3, 0xB7AE9D); model.box(3.1, 0.7, 2.1, side * 17.4, top + 0.8, 0.3, 0xD6CDBB); });
        edge.slice(1).forEach((x, k) => model.rod([edge[k], this.crest(edge[k]), -0.6], [x, this.crest(x), -0.6], 0.75, 0xD6CDBB, 6));
        return model.take(this.standing(i, facing));
    }
    plaque(i, facing) { return new this.three.PlaneGeometry(8.4, 2.1).translate(0, 12.6, 0.55).applyMatrix4(this.standing(i, facing)); }
    crest(x) { const { inner, half, top, wing } = TurboRoadTunnel.HEAD, t = Math.max(0, Math.min(1, (Math.abs(x) - inner - 3.5) / (half - inner - 3.5))); return top + (wing - top) * t; }
    standing(i, facing) { const s = this.line.points[i]; return new this.three.Matrix4().makeRotationY(Math.atan2(s.t.x * facing, s.t.z * facing)).setPosition(s.p.x, s.p.y, s.p.z); }
    ringColor(i, color) { const { RING_COLORS } = TurboRoadTunnel, at = Math.max(0, Math.min(0.999, (i - this.from) / (this.to - this.from))) * (RING_COLORS.length - 1), k = Math.floor(at); color.setHex(RING_COLORS[k]).lerp(new this.three.Color(RING_COLORS[k + 1]), at - k); }
    glowAt(i) { const { RING_EVERY } = TurboRoadTunnel, color = new this.three.Color(), away = Math.abs((i - this.from - 3 + RING_EVERY * 1.5) % RING_EVERY - RING_EVERY / 2), near = Math.exp(-away * away / 5); this.ringColor(i, color); return [color.r, color.g, color.b].map(value => 0.62 + value * 0.18 + value * near * 0.75); }
    outline(inset) {
        const { HALF, WALL, RISE, ARCH } = TurboRoadTunnel, half = HALF - inset, points = [[half, -0.4], [half, WALL]];
        for (let k = 1; k < ARCH; k++) {
            const angle = Math.PI * k / ARCH;
            points.push([Math.cos(angle) * half, WALL + Math.sin(angle) * (RISE - inset)]);
        }
        return points.concat([[-half, WALL], [-half, -0.4]]);
    }
    reached(outline) { const sums = [0]; outline.slice(1).forEach(([x, y], k) => sums.push(sums[k] + Math.hypot(x - outline[k][0], y - outline[k][1]))); return sums.map(sum => 1 - sum / sums[sums.length - 1]); }
    strips(positions, across, extra) {
        const geometry = new this.three.BufferGeometry(), index = [], rows = positions.length / 3 / across;
        for (let row = 0; row < rows - 1; row++)
            for (let k = 0; k < across - 1; k++) {
                const a = row * across + k, b = a + across;
                index.push(a, b, a + 1, a + 1, b, b + 1);
            }
        geometry.setAttribute("position", new this.three.Float32BufferAttribute(positions, 3));
        Object.entries(extra).forEach(([name, list]) => geometry.setAttribute(name, new this.three.Float32BufferAttribute(list, name === "uv" ? 2 : 3)));
        return geometry.setIndex(index);
    }
}
TurboRoadTunnel.HALF = 12.6;
TurboRoadTunnel.WALL = 4.2;
TurboRoadTunnel.RISE = 5.2;
TurboRoadTunnel.ARCH = 18;
TurboRoadTunnel.PICTURE_M = 24;
TurboRoadTunnel.RING_EVERY = 11;
TurboRoadTunnel.RING_COLORS = [0xFF8FB4, 0xFFA45C, 0xFFD27A, 0xB48CFF, 0x5EC8FF];
TurboRoadTunnel.LAMP = { every: 5, long: 3, off: 5.6, wide: 0.55 };
TurboRoadTunnel.FAN_EVERY = 26;
TurboRoadTunnel.HEAD = { inner: 14.5, half: 27, top: 14.6, wing: 6.8, thick: 2.2 };
TurboRoadTunnel.STONE = { wide: 2.6, tall: 1.3 };
