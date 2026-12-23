"use strict";
class TurboShanghaiFacades {
    constructor(tex, size) {
        this.tex = tex;
        this.size = size;
    }
    picture() {
        const cell = TurboShanghaiFacades.CELL, size = this.size;
        return this.tex.cityCanvas(size, size, (c, w) => {
            const s = w / 4, at = (index, draw) => { c.save(); c.translate((index % 4) * s, Math.floor(index / 4) * s); c.beginPath(); c.rect(0, 0, s, s); c.clip(); c.scale(s / 512, s / 512); draw(); c.restore(); };
            at(cell.arcade, () => this.arcade(c));
            at(cell.windows, () => this.storeys(c, 4, (x, y) => this.sash(c, x + 30, y + 24, 68, 82, "#F6DDA8", true)));
            at(cell.giant, () => this.colonnade(c));
            at(cell.brick, () => this.brickwork(c));
            at(cell.deco, () => this.piers(c));
            at(cell.blue, () => this.glass(c, ["#0A1A30", "#173A62", "#07101E"], 0.42, "#2E6CA8"));
            at(cell.gold, () => this.glass(c, ["#3A2410", "#6A4418", "#241608"], 0.62, "#C98A34"));
            at(cell.dark, () => { this.glass(c, ["#0B1018", "#1A2432", "#070A10"], 0.26, "#28323E"); for (let x = 0; x < 512; x += 128)
                this.neon(c, x, 0, 7, 512, "#DCEBFF"); });
            at(cell.silver, () => { this.glass(c, ["#141C2A", "#2A3A50", "#0E141E"], 0.36, "#54687E"); for (let y = 0; y < 512; y += 128)
                this.neon(c, 0, y + 116, 512, 8, "#BFE0FF"); });
            at(cell.flats, () => this.flats(c));
            at(cell.side, () => this.storeys(c, 4, (x, y, column) => { if (column % 2)
                this.sash(c, x + 40, y + 34, 48, 62, "#B08A56", false); }, 0.62));
            at(cell.plain, () => { c.fillStyle = "#FFFFFF"; c.fillRect(0, 0, 512, 512); });
            at(cell.shops, () => this.shops(c));
            at(cell.screen, () => this.screen(c));
            at(cell.copper, () => this.copper(c));
            at(cell.rooftop, () => { c.fillStyle = "#23262E"; c.fillRect(0, 0, 512, 512); this.grime(c, 60, 0.25); c.strokeStyle = "#343842"; c.lineWidth = 5; for (let k = 0; k <= 512; k += 128) {
                c.strokeRect(k, -4, 128, 520);
                c.strokeRect(-4, k, 520, 128);
            } });
        });
    }
    grime(c, count, strength) { for (let k = 0; k < count; k++) {
        c.fillStyle = "rgba(30,20,12," + (Math.random() * strength).toFixed(3) + ")";
        c.fillRect(Math.random() * 512, Math.random() * 512, TurboRandom.between(3, 22), TurboRandom.between(20, 120));
    } }
    neon(c, x, y, w, h, color) { c.globalAlpha = 0.28; c.fillStyle = color; c.fillRect(x - 6, y - 6, w + 12, h + 12); c.globalAlpha = 1; c.fillRect(x, y, w, h); }
    uplit(c, y, h, power = 1) {
        const light = c.createLinearGradient(0, y + h, 0, y), rgb = (r, g, b) => `rgb(${r * power},${g * power},${b * power})`;
        light.addColorStop(0, rgb(250, 200, 122));
        light.addColorStop(0.35, rgb(214, 158, 86));
        light.addColorStop(1, rgb(128, 86, 46));
        c.fillStyle = light;
        c.fillRect(0, y, 512, h);
        for (let k = 0; k < 90; k++) {
            c.fillStyle = k % 2 ? "rgba(70,40,16,0.09)" : "rgba(255,236,196,0.08)";
            c.fillRect(Math.random() * 512, y + Math.random() * h, TurboRandom.between(14, 50), 9);
        }
    }
    storeys(c, rows, draw, power = 1) {
        const tall = 512 / rows;
        for (let row = 0; row < rows; row++) {
            this.uplit(c, row * tall, tall, power);
            c.fillStyle = "rgba(60,34,14,0.4)";
            for (let y = 12; y < tall; y += 12)
                c.fillRect(0, row * tall + y, 512, 1.4);
            c.fillStyle = "rgba(255,232,184,0.75)";
            c.fillRect(0, row * tall, 512, 6 * power);
            c.fillStyle = "rgba(44,24,10,0.55)";
            c.fillRect(0, row * tall + 6, 512, 6);
            for (let column = 0; column < 4; column++)
                draw(column * 128, row * tall, column, row);
        }
    }
    light(c, x, y, w, h, chance) {
        const { WARM } = TurboShanghaiFacades, on = Math.random() < chance, [top, low] = on ? WARM[Math.floor(Math.random() * 4)] : ["#2A2E3C", "#12131A"], glass = c.createLinearGradient(0, y, 0, y + h);
        glass.addColorStop(0, top);
        glass.addColorStop(1, low);
        c.fillStyle = glass;
        c.fillRect(x, y, w, h);
        if (on && Math.random() < 0.5) {
            c.fillStyle = "rgba(150,84,34,0.55)";
            const drape = w * TurboRandom.between(0.15, 0.3);
            c.fillRect(x, y, drape, h);
            c.fillRect(x + w - drape, y, drape, h);
        }
        if (!on) {
            c.fillStyle = "rgba(170,196,240,0.12)";
            c.beginPath();
            c.moveTo(x, y + h * 0.7);
            c.lineTo(x + w * 0.7, y);
            c.lineTo(x + w, y);
            c.lineTo(x, y + h);
            c.fill();
        }
    }
    sash(c, x, y, w, h, trim, hood) {
        c.fillStyle = "rgba(40,20,8,0.5)";
        c.fillRect(x - 5, y - 3, w + 14, h + 12);
        c.fillStyle = trim;
        c.fillRect(x - 8, y - 8, w + 16, h + 14);
        c.fillStyle = "#3A2210";
        c.fillRect(x - 1, y - 1, w + 2, h + 2);
        this.light(c, x, y, w, h, 0.6);
        c.fillStyle = "#4A2E18";
        c.fillRect(x + w / 2 - 2, y, 4, h);
        c.fillRect(x, y + h * 0.36, w, 4);
        c.fillStyle = trim;
        c.fillRect(x - 13, y + h + 4, w + 26, 7);
        c.fillStyle = "rgba(40,20,8,0.5)";
        c.fillRect(x - 13, y + h + 11, w + 26, 5);
        if (hood) {
            c.fillStyle = "#FFEBC0";
            c.beginPath();
            c.moveTo(x - 14, y - 8);
            c.lineTo(x + w / 2, y - 21);
            c.lineTo(x + w + 14, y - 8);
            c.fill();
        }
    }
    arch(c, x, y, w, h) { c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + w / 2); c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w, y + h); c.closePath(); }
    arcade(c) {
        this.uplit(c, 0, 512, 1.02);
        for (let y = 0, row = 0; y < 512; y += 42, row++) {
            c.fillStyle = "rgba(52,28,10,0.6)";
            c.fillRect(0, y, 512, 5);
            c.fillStyle = "rgba(255,240,206,0.35)";
            c.fillRect(0, y + 5, 512, 3);
            for (let x = (row % 2) * 32; x < 512; x += 64) {
                c.fillStyle = "rgba(52,28,10,0.45)";
                c.fillRect(x, y, 3, 42);
            }
        }
        for (let k = 0; k < 4; k++) {
            const x = k * 128 + 24;
            c.fillStyle = "#FFE2A8";
            this.arch(c, x - 12, 78, 104, 434);
            c.fill();
            c.fillStyle = "rgba(60,32,12,0.7)";
            this.arch(c, x - 2, 88, 84, 424);
            c.fill();
            c.save();
            this.arch(c, x, 92, 80, 420);
            c.clip();
            this.light(c, x, 92, 80, 420, 0.92);
            c.fillStyle = "#4A2C14";
            c.fillRect(x + 38, 92, 5, 420);
            [190, 300, 410].forEach(y => c.fillRect(x, y, 80, 5));
            if (k === 1) {
                c.fillStyle = "#3A2010";
                c.fillRect(x, 300, 80, 212);
                c.fillStyle = "#E8B45E";
                c.fillRect(x + 8, 314, 28, 190);
                c.fillRect(x + 45, 314, 28, 190);
            }
            c.restore();
            c.fillStyle = "#FFEFC8";
            c.beginPath();
            c.moveTo(x + 28, 66);
            c.lineTo(x + 52, 66);
            c.lineTo(x + 47, 98);
            c.lineTo(x + 33, 98);
            c.fill();
        }
        c.fillStyle = "#FFE9BC";
        c.fillRect(0, 0, 512, 22);
        c.fillStyle = "rgba(44,24,10,0.6)";
        c.fillRect(0, 22, 512, 12);
    }
    colonnade(c) {
        this.uplit(c, 0, 512, 0.62);
        for (let k = 0; k < 4; k++)
            for (let row = 0; row < 3; row++)
                this.sash(c, k * 128 + 40, row * 156 + 50, 58, 96, "#C89654", row === 1);
        for (let k = 0; k < 4; k++) {
            const x = k * 128 - 17, round = c.createLinearGradient(x, 0, x + 34, 0);
            [["#7A4E22", 0], ["#FFE2A6", 0.35], ["#F2BC70", 0.6], ["#6A421C", 1]].forEach(([tone, stop]) => round.addColorStop(stop, tone));
            [x, ...(k ? [] : [495])].forEach(left => { c.save(); c.translate(left - x, 0); c.fillStyle = "rgba(24,12,4,0.5)"; c.fillRect(x + 32, 40, 12, 460); c.fillStyle = round; c.fillRect(x, 40, 34, 460); c.fillStyle = "rgba(60,34,12,0.4)"; for (let flute = 6; flute < 34; flute += 7)
                c.fillRect(x + flute, 66, 1.6, 410); c.fillStyle = "#FFEDC4"; c.fillRect(x - 6, 26, 46, 18); c.fillRect(x - 3, 46, 40, 7); c.fillRect(x - 5, 484, 44, 28); c.restore(); });
        }
        c.fillStyle = "#FFE6B4";
        c.fillRect(0, 0, 512, 24);
        c.fillStyle = "rgba(44,24,10,0.65)";
        c.fillRect(0, 24, 512, 6);
    }
    brickwork(c) {
        for (let row = 0; row < 4; row++) {
            const y = row * 128, wash = c.createLinearGradient(0, y + 128, 0, y);
            wash.addColorStop(0, "#D0603C");
            wash.addColorStop(1, "#6E2A1C");
            c.fillStyle = wash;
            c.fillRect(0, y, 512, 128);
            for (let line = 0, odd = 0; line < 128; line += 8, odd++)
                for (let x = -(odd % 2) * 11; x < 512; x += 22) {
                    c.fillStyle = Math.random() < 0.5 ? "rgba(50,14,8,0.2)" : "rgba(255,190,140,0.12)";
                    c.fillRect(x + 1, y + line + 1, 20, 6);
                }
            c.fillStyle = "#FFEAC2";
            c.fillRect(0, y, 512, 11);
            c.fillStyle = "rgba(40,12,6,0.5)";
            c.fillRect(0, y + 11, 512, 5);
            for (let k = 0; k < 4; k++) {
                const x = k * 128 + 32;
                c.fillStyle = "#FFEDCA";
                this.arch(c, x - 10, y + 22, 84, 100);
                c.fill();
                c.fillStyle = "#3A1A10";
                this.arch(c, x, y + 32, 64, 86);
                c.fill();
                c.save();
                this.arch(c, x + 2, y + 34, 60, 84);
                c.clip();
                this.light(c, x, y + 32, 64, 86, 0.62);
                c.fillStyle = "#5A3018";
                c.fillRect(x + 30, y + 32, 4, 86);
                c.fillRect(x, y + 66, 64, 4);
                c.restore();
                c.fillStyle = "#FFEDCA";
                c.fillRect(x - 14, y + 116, 92, 8);
            }
        }
    }
    piers(c) {
        this.uplit(c, 0, 512, 0.9);
        for (let k = 0; k < 8; k++) {
            const x = k * 64 + 17;
            c.fillStyle = "#2E1C0E";
            c.fillRect(x, 0, 34, 512);
            for (let row = 0; row < 4; row++) {
                this.light(c, x + 3, row * 128 + 14, 28, 80, 0.58);
                c.fillStyle = "#3E2612";
                c.fillRect(x + 15, row * 128 + 14, 3, 80);
                c.fillStyle = "#C28A44";
                c.fillRect(x + 2, row * 128 + 100, 30, 24);
                c.fillStyle = "#F4CE8A";
                c.beginPath();
                c.moveTo(x + 17, row * 128 + 103);
                c.lineTo(x + 28, row * 128 + 112);
                c.lineTo(x + 17, row * 128 + 121);
                c.lineTo(x + 6, row * 128 + 112);
                c.fill();
            }
            c.fillStyle = "#FFE6B0";
            c.fillRect(x - 13, 0, 6, 512);
            c.fillStyle = "rgba(48,26,10,0.45)";
            c.fillRect(x - 7, 0, 5, 512);
        }
    }
    glass(c, tones, lit, bar) {
        const sky = c.createLinearGradient(0, 0, 512, 512);
        tones.forEach((tone, k) => sky.addColorStop(k / 2, tone));
        c.fillStyle = sky;
        c.fillRect(0, 0, 512, 512);
        for (let row = 0; row < 8; row++) {
            const busy = Math.random() < 0.3 ? lit * 2.1 : lit * 0.8;
            for (let k = 0; k < 8; k++)
                if (Math.random() < busy) {
                    c.globalAlpha = TurboRandom.between(0.25, 1);
                    c.fillStyle = TurboShanghaiFacades.COOL[Math.floor(Math.random() * 5)];
                    c.fillRect(k * 64 + 6, row * 64 + 14, 52, 38);
                    c.globalAlpha = 1;
                }
            c.fillStyle = bar;
            c.globalAlpha = 0.34;
            c.fillRect(0, row * 64 + 58, 512, 5);
            c.globalAlpha = 1;
        }
        c.fillStyle = bar;
        c.globalAlpha = 0.2;
        for (let x = 0; x < 512; x += 64)
            c.fillRect(x, 0, 4, 512);
        c.globalAlpha = 1;
    }
    flats(c) {
        c.fillStyle = "#4A4038";
        c.fillRect(0, 0, 512, 512);
        this.grime(c, 50, 0.2);
        for (let row = 0; row < 4; row++)
            for (let k = 0; k < 4; k++) {
                const x = k * 128, y = row * 128;
                this.light(c, x + 16, y + 20, 60, 74, 0.55);
                this.light(c, x + 88, y + 36, 26, 40, 0.4);
                c.fillStyle = "#6E6256";
                c.fillRect(x + 8, y + 94, 78, 12);
                c.fillStyle = "#1E1A18";
                c.fillRect(x + 8, y + 106, 78, 5);
                c.fillStyle = "#5C5248";
                c.fillRect(x + 44, y + 20, 4, 74);
            }
    }
    shops(c) {
        c.fillStyle = "#3A2A1E";
        c.fillRect(0, 0, 512, 512);
        for (let k = 0; k < 2; k++) {
            const x = k * 256, [color, word] = TurboShanghaiFacades.SHOPS[Math.floor(Math.random() * 4) * 2 + k];
            this.light(c, x + 12, 170, 232, 330, 1);
            c.fillStyle = "#3A2212";
            [12, 88, 166, 240].forEach(post => c.fillRect(x + post, 170, 6, 330));
            c.fillRect(x + 12, 280, 232, 6);
            c.fillStyle = "rgba(60,30,14,0.6)";
            for (let item = 0; item < 9; item++)
                c.fillRect(x + 22 + item * 24, 500 - TurboRandom.between(60, 150), 15, 150);
            c.fillStyle = color;
            c.fillRect(x + 6, 40, 244, 118);
            c.strokeStyle = "#FFD98A";
            c.lineWidth = 6;
            c.strokeRect(x + 12, 46, 232, 106);
            c.fillStyle = "#FFF3CC";
            c.font = "bold 84px " + TurboShanghaiFacades.FONT;
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.fillText(word, x + 128, 101);
        }
    }
    screen(c) {
        const wash = c.createLinearGradient(0, 512, 512, 0);
        [["#2B0A6E", 0], ["#C0186E", 0.4], ["#FF7A3A", 0.7], ["#FFD25A", 1]].forEach(([tone, stop]) => wash.addColorStop(stop, tone));
        c.fillStyle = wash;
        c.fillRect(0, 0, 512, 512);
        for (let k = 0; k < 6; k++) {
            c.strokeStyle = `hsla(${190 + k * 26},95%,70%,0.55)`;
            c.lineWidth = 12;
            c.beginPath();
            for (let x = 0; x <= 512; x += 16)
                c.lineTo(x, 330 + k * 24 + Math.sin(x * 0.014 + k * 0.7) * 44);
            c.stroke();
        }
        c.fillStyle = "#FFFFFF";
        c.font = "bold 190px " + TurboShanghaiFacades.FONT;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText("上海", 256, 190);
        c.fillStyle = "rgba(0,0,0,0.16)";
        for (let y = 0; y < 512; y += 8)
            c.fillRect(0, y, 512, 2);
    }
    copper(c) {
        const wash = c.createLinearGradient(0, 512, 0, 0);
        wash.addColorStop(0, "#8FE8C4");
        wash.addColorStop(1, "#2C7E66");
        c.fillStyle = wash;
        c.fillRect(0, 0, 512, 512);
        this.grime(c, 70, 0.2);
        for (let x = 0; x < 512; x += 64) {
            c.fillStyle = "rgba(8,40,32,0.55)";
            c.fillRect(x + 8, 0, 5, 512);
            c.fillStyle = "rgba(210,255,236,0.7)";
            c.fillRect(x, 0, 8, 512);
        }
        c.fillStyle = "rgba(8,40,32,0.4)";
        for (let y = 0; y < 512; y += 128)
            c.fillRect(0, y, 512, 5);
    }
}
TurboShanghaiFacades.CELL = { arcade: 0, windows: 1, giant: 2, brick: 3, deco: 4, blue: 5, gold: 6, dark: 7, silver: 8, flats: 9, side: 10, plain: 11, shops: 12, screen: 13, copper: 14, rooftop: 15 };
TurboShanghaiFacades.WARM = [["#FFF0C4", "#F0B45C"], ["#FFE2A6", "#D98B3A"], ["#FFF6DE", "#E8C68A"], ["#FFD890", "#B86A2A"]];
TurboShanghaiFacades.COOL = ["#F4F8FF", "#CFE6FF", "#FFE9BE", "#FFD48A", "#A8D4FF"];
TurboShanghaiFacades.SHOPS = [["#B3221E", "茶馆"], ["#1D5C4A", "书店"], ["#C46A1A", "面馆"], ["#23407E", "丝绸"], ["#7A1F4C", "餐厅"], ["#8A6A1E", "点心"], ["#A02A2A", "饺子"], ["#2F5D7A", "咖啡"]];
TurboShanghaiFacades.FONT = '"Nanum Gothic", "Malgun Gothic", "Microsoft YaHei", sans-serif';
class TurboShanghaiModel extends TurboFacadeModel {
    constructor() {
        super(...arguments);
        this.uplight = 0;
    }
    colorAt(height) { return super.colorAt(height).map(value => value * (this.uplight ? 0.62 + this.uplight * Math.exp(-Math.max(0, height) / 13) : 1)); }
    corner(cell, u, v) { const { INSET } = TurboFacadeModel; this.uvs.push((cell % 4 + INSET + u * (1 - INSET * 2)) / 4, 1 - (Math.floor(cell / 4) + 1 - INSET - v * (1 - INSET * 2)) / 4); }
    wrap(w, h, d, x, y, z, front, side, tint, tall, bay = 3.3) {
        const a = w / 2, b = d / 2, wide = (length) => length / Math.max(1, Math.round(length / bay)) * 4;
        this.face([x - a, y, z + b], [1, 0, 0], [0, 1, 0], w, h, front, tint, wide(w), tall);
        this.face([x + a, y, z - b], [-1, 0, 0], [0, 1, 0], w, h, side, tint, wide(w), tall);
        this.face([x + a, y, z + b], [0, 0, -1], [0, 1, 0], d, h, side, tint, wide(d), tall);
        this.face([x - a, y, z - b], [0, 0, 1], [0, 1, 0], d, h, side, tint, wide(d), tall);
    }
    lid(w, d, x, y, z) { this.face([x - w / 2, y, z + d / 2], [1, 0, 0], [0, 0, -1], w, d, TurboShanghaiFacades.CELL.rooftop, 0xFFFFFF, 30); }
    loft(rings, cell, tint, across = 1, along = 1) {
        const { three } = this, [a, b, d, normal] = [0, 1, 2, 3].map(() => new three.Vector3());
        for (let r = 0; r < rings.length - 1; r++)
            for (let k = 0, count = rings[r].length; k < count; k++) {
                const next = (k + 1) % count, spots = [rings[r][k], rings[r][next], rings[r + 1][next], rings[r + 1][k]], first = this.spots.length / 3, u = (k % across) / across, v = (r % along) / along;
                a.set(spots[0][0], spots[0][1], spots[0][2]);
                b.set(spots[1][0], spots[1][1], spots[1][2]).sub(a);
                d.set(spots[3][0], spots[3][1], spots[3][2]).sub(a);
                normal.crossVectors(b, d).normalize();
                this.color.setHex(tint);
                spots.forEach((spot, n) => { this.spots.push(...spot); this.normals.push(normal.x, normal.y, normal.z); this.colors.push(...this.colorAt(spot[1])); this.corner(cell, u + (n === 1 || n === 2 ? 1 / across : 0), v + (n > 1 ? 1 / along : 0)); });
                this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
            }
    }
    solid(geometry, tint, glow = 1, flat = false) {
        const { position, normal } = geometry.attributes, first = this.spots.length / 3;
        this.color.setHex(tint);
        for (let k = 0; k < position.count; k++) {
            const nx = normal.getX(k), ny = normal.getY(k), nz = normal.getZ(k), light = flat ? glow : glow * (0.5 + 0.34 * Math.max(0, nz) + 0.18 * Math.abs(nx) + 0.3 * Math.max(0, -ny) + 0.05 * Math.max(0, ny));
            this.spots.push(position.getX(k), position.getY(k), position.getZ(k));
            this.normals.push(nx, ny, nz);
            this.colors.push(this.color.r * light, this.color.g * light, this.color.b * light);
            this.corner(TurboShanghaiFacades.CELL.plain, 0.5, 0.5);
        }
        if (geometry.index)
            Array.from(geometry.index.array).forEach(k => this.index.push(first + k));
        else
            for (let k = 0; k < position.count; k++)
                this.index.push(first + k);
    }
    slab(w, h, d, x, y, z, tint, glow = 1, flat = false) { this.solid(new this.three.BoxGeometry(w, h, d).translate(x, y + h / 2, z), tint, glow, flat); }
    post(r0, r1, h, x, y, z, tint, sides = 8, glow = 1, flat = false) { this.solid(new this.three.CylinderGeometry(r1, r0, h, sides, 1, true).translate(x, y + h / 2, z), tint, glow, flat); }
    bar(from, to, thick, tint, glow = 1, sides = 4) {
        const a = new this.three.Vector3(...from), way = new this.three.Vector3(...to).sub(a), long = way.length(), turn = new this.three.Quaternion().setFromUnitVectors(new this.three.Vector3(0, 1, 0), way.clone().normalize());
        this.solid(new this.three.CylinderGeometry(thick, thick, long, sides, 1, true).applyQuaternion(turn).translate(a.x + way.x / 2, a.y + way.y / 2, a.z + way.z / 2), tint, glow, true);
    }
    dome(r, tall, x, y, z, tint, glow = 1) { this.solid(new this.three.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(r, tall, r).translate(x, y, z), tint, glow); }
    static ring(points, radius, y, x = 0, z = 0, turn = 0, wide = 1, deep = 1) { return Array.from({ length: points }, (_, k) => { const a = turn + k * Math.PI * 2 / points; return [x + Math.sin(a) * radius * wide, y, z + Math.cos(a) * radius * deep]; }); }
    static square(w, d, y, x = 0, z = 0) { return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => [x + a * w / 2, y, z + b * d / 2]); }
}
