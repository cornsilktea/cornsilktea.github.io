"use strict";
class TurboTokyoFacades {
    constructor(tex, size = TurboTokyoFacades.SIZE) {
        this.tex = tex;
        this.size = size;
    }
    picture() {
        const cell = TurboTokyoFacades.CELL, size = this.size;
        return this.tex.cityCanvas(size, size, (c, w) => {
            const s = w / 4, at = (index, draw) => { c.save(); c.translate((index % 4) * s, Math.floor(index / 4) * s); c.beginPath(); c.rect(0, 0, s, s); c.clip(); c.scale(s / 512, s / 512); draw(); c.restore(); };
            at(cell.office, () => this.floors(c, "#D9D8D2", (x, y) => { this.pane(c, x, y + 30, 128, 74, 0.5); this.mullions(c, x, y + 30, 128, 74, 2, "#8E9296"); this.shade(c, x, y + 104, 128, 5); }));
            at(cell.stone, () => { this.tiles(c, "#D8CBB4", "#C9BAA0", 32, 16); this.floors(c, null, (x, y) => { this.pane(c, x + 24, y + 26, 80, 78, 0.45); this.frame(c, x + 24, y + 26, 80, 78, "#5E5A54"); this.mullions(c, x + 24, y + 26, 80, 78, 2, "#5E5A54"); c.fillStyle = "#EDE4D2"; c.fillRect(x + 18, y + 104, 92, 6); this.shade(c, x + 18, y + 110, 92, 5); }); });
            at(cell.blueGlass, () => this.curtainWall(c, ["#C3DDEE", "#6F9DBC", "#3D6684"], "#DCE6EC", "#58788E"));
            at(cell.darkGlass, () => this.curtainWall(c, ["#A9BAC4", "#566874", "#2B3942"], "#8B8D8E", "#33404A"));
            at(cell.mansion, () => this.floors(c, "#EEEAE0", (x, y) => this.balconyDoor(c, x, y, "#A9A498")));
            at(cell.tileMansion, () => { this.tiles(c, "#B79A7E", "#A6886C", 24, 12); this.floors(c, null, (x, y) => this.balconyDoor(c, x, y, "#6C5E50")); });
            at(cell.bars, () => this.floors(c, "#CFCBC2", (x, y, column, row) => this.barWindow(c, x, y, column, row, "#4B4F54")));
            at(cell.bricks, () => { this.tiles(c, "#8E5A46", "#7C4C3B", 26, 11); this.floors(c, null, (x, y, column, row) => this.barWindow(c, x, y, column, row, "#EFE9DC")); });
            at(cell.sideGray, () => this.blindWall(c, "#C2BFB7"));
            at(cell.sideTile, () => { this.tiles(c, "#C9BCA8", "#BDAF9A", 24, 12); this.blindWall(c, null); });
            at(cell.kawara, () => this.roofTiles(c));
            at(cell.lattice, () => this.woodWall(c));
            at(cell.plaster, () => { c.fillStyle = "#EFE8D8"; c.fillRect(0, 0, 512, 512); this.woodWindows(c); });
            at(cell.terracotta, () => { this.tiles(c, "#C4A088", "#B39078", 40, 14); this.floors(c, null, (x, y) => { this.pane(c, x + 14, y + 22, 44, 84, 0.4); this.pane(c, x + 70, y + 22, 44, 84, 0.4); this.frame(c, x + 14, y + 22, 44, 84, "#F0E6D6"); this.frame(c, x + 70, y + 22, 44, 84, "#F0E6D6"); }); });
            at(cell.fins, () => { this.floors(c, "#3B4045", (x, y) => this.pane(c, x, y + 14, 128, 104, 0.6)); for (let x = 0; x < 512; x += 21.33) {
                c.fillStyle = "#E8E2D4";
                c.fillRect(x, 0, 8, 512);
                c.fillStyle = "rgba(30,30,34,0.45)";
                c.fillRect(x + 8, 0, 4, 512);
            } for (let y = 0; y < 512; y += 128) {
                c.fillStyle = "#D8D1C2";
                c.fillRect(0, y + 118, 512, 10);
            } });
            at(cell.rooftop, () => { c.fillStyle = "#A4A69F"; c.fillRect(0, 0, 512, 512); this.stains(c, 90, 0.08); c.strokeStyle = "rgba(70,72,70,0.4)"; c.lineWidth = 3; for (let k = 0; k <= 512; k += 128) {
                c.strokeRect(k, -4, 128, 520);
                c.strokeRect(-4, k, 520, 128);
            } });
        });
    }
    floors(c, wall, draw) {
        if (wall) {
            c.fillStyle = wall;
            c.fillRect(0, 0, 512, 512);
            this.stains(c, 26, 0.05);
        }
        for (let row = 0; row < 4; row++)
            for (let column = 0; column < 4; column++)
                draw(column * 128, row * 128, column, row);
    }
    pane(c, x, y, w, h, blinds) {
        const glass = c.createLinearGradient(x, y, x + w * 0.35, y + h), tone = TurboRandom.between(-10, 14), rgb = (r, g, b) => `rgb(${r + tone},${g + tone},${b + tone})`;
        glass.addColorStop(0, rgb(150, 178, 196));
        glass.addColorStop(0.45, rgb(84, 106, 122));
        glass.addColorStop(1, rgb(44, 56, 66));
        c.fillStyle = glass;
        c.fillRect(x, y, w, h);
        if (Math.random() < 0.28) {
            c.fillStyle = "rgba(255,226,170,0.45)";
            c.fillRect(x, y + h * 0.12, w, h * 0.14);
        }
        if (Math.random() < blinds) {
            const drop = h * TurboRandom.between(0.2, 0.75);
            c.fillStyle = "rgba(232,230,220,0.82)";
            c.fillRect(x, y, w, drop);
            c.fillStyle = "rgba(110,110,104,0.3)";
            for (let line = 4; line < drop; line += 5)
                c.fillRect(x, y + line, w, 1);
        }
        c.fillStyle = "rgba(255,255,255,0.13)";
        c.beginPath();
        c.moveTo(x + w * 0.12, y);
        c.lineTo(x + w * 0.42, y);
        c.lineTo(x + w * 0.16, y + h);
        c.lineTo(x, y + h);
        c.lineTo(x, y + h * 0.4);
        c.fill();
        this.shade(c, x, y, w, 6);
        this.glazed(c, x, y, w, h);
    }
    glazed(_c, _x, _y, _w, _h) { }
    shade(c, x, y, w, h) { c.fillStyle = "rgba(24,26,30,0.38)"; c.fillRect(x, y, w, h); }
    frame(c, x, y, w, h, color) { c.strokeStyle = color; c.lineWidth = 4; c.strokeRect(x, y, w, h); }
    mullions(c, x, y, w, h, count, color) { c.fillStyle = color; for (let k = 0; k <= count; k++)
        c.fillRect(x + k * w / count - 2, y, 4, h); }
    tiles(c, light, dark, w, h) {
        c.fillStyle = light;
        c.fillRect(0, 0, 512, 512);
        for (let y = 0, row = 0; y < 512; y += h, row++)
            for (let x = -(row % 2) * w / 2; x < 512; x += w) {
                c.fillStyle = Math.random() < 0.4 ? dark : "rgba(255,255,255," + (Math.random() * 0.1).toFixed(3) + ")";
                c.globalAlpha = 0.6;
                c.fillRect(x + 0.7, y + 0.7, w - 1.4, h - 1.4);
                c.globalAlpha = 1;
            }
        c.fillStyle = "rgba(60,48,38,0.16)";
        for (let y = 0; y < 512; y += h)
            c.fillRect(0, y, 512, 1.2);
    }
    stains(c, count, strength) { for (let k = 0; k < count; k++) {
        c.fillStyle = "rgba(50,46,40," + (Math.random() * strength).toFixed(3) + ")";
        c.fillRect(Math.random() * 512, Math.random() * 512, TurboRandom.between(4, 26), TurboRandom.between(30, 150));
    } }
    curtainWall(c, sky, bar, spandrel) {
        this.floors(c, spandrel, (x, y) => [0, 64].forEach(half => {
            const glass = c.createLinearGradient(x + half, y, x + half + TurboRandom.between(10, 50), y + 100);
            glass.addColorStop(0, sky[0]);
            glass.addColorStop(TurboRandom.between(0.35, 0.6), sky[1]);
            glass.addColorStop(1, sky[2]);
            c.fillStyle = glass;
            c.fillRect(x + half, y, 64, 98);
            if (Math.random() < 0.22) {
                c.fillStyle = "rgba(240,240,232,0.42)";
                c.fillRect(x + half, y, 64, TurboRandom.between(18, 60));
            }
            c.fillStyle = bar;
            c.fillRect(x + half, y, 3, 128);
            c.fillRect(x + half, y + 96, 64, 3);
            this.glazed(c, x + half + 4, y + 2, 58, 92);
        }));
    }
    balconyDoor(c, x, y, frame) {
        this.pane(c, x + 14, y + 18, 100, 104, 0);
        const curtain = TurboTokyoFacades.CURTAINS[(Math.random() * 5) | 0], open = Math.random();
        c.globalAlpha = 0.86;
        c.fillStyle = curtain;
        if (open < 0.75)
            c.fillRect(x + 16, y + 20, open < 0.35 ? 96 : 34, 100);
        if (open > 0.55)
            c.fillRect(x + 84, y + 20, 28, 100);
        c.globalAlpha = 1;
        c.fillStyle = "rgba(90,84,74,0.2)";
        for (let fold = 20; fold < 112; fold += 9)
            c.fillRect(x + fold, y + 20, 2, 100);
        this.frame(c, x + 14, y + 18, 100, 106, frame);
        c.fillStyle = frame;
        c.fillRect(x + 62, y + 18, 5, 106);
        this.shade(c, x + 4, y, 120, 20);
        if (Math.random() < 0.4) {
            c.fillStyle = "#ECEBE6";
            c.fillRect(x + 92, y + 94, 34, 28);
            c.fillStyle = "#8A8C8C";
            c.beginPath();
            c.arc(x + 109, y + 108, 10, 0, 7);
            c.fill();
        }
    }
    barWindow(c, x, y, column, row, frame) {
        this.pane(c, x + 10, y + 24, 108, 72, 0.3);
        this.frame(c, x + 10, y + 24, 108, 72, frame);
        this.mullions(c, x + 10, y + 24, 108, 72, 2, frame);
        if ((column * 3 + row * 5) % 3)
            return;
        const word = TurboTokyoSigns.SHOPS[(column * 5 + row * 7) % 16];
        c.fillStyle = TurboTokyoSigns.COLORS[(column + row * 3) % 8];
        c.fillRect(x + 12, y + 72, 104, 23);
        c.fillStyle = "#FFFFFF";
        c.font = "bold 19px " + TurboTokyoSigns.FONT;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(word, x + 64, y + 84);
    }
    blindWall(c, wall) {
        this.floors(c, wall, (x, y, column) => { if (column === 1) {
            this.pane(c, x + 44, y + 34, 40, 50, 0.5);
            this.frame(c, x + 44, y + 34, 40, 50, "#777A7C");
        } });
        this.stains(c, 40, 0.09);
        c.fillStyle = "rgba(120,118,112,0.9)";
        c.fillRect(330, 0, 9, 512);
        c.fillRect(352, 0, 6, 512);
        c.fillStyle = "rgba(30,30,30,0.25)";
        c.fillRect(339, 0, 4, 512);
        c.fillStyle = "rgba(70,68,64,0.28)";
        for (let y = 124; y < 512; y += 128)
            c.fillRect(0, y, 512, 4);
    }
    roofTiles(c) {
        c.fillStyle = "#4B5159";
        c.fillRect(0, 0, 512, 512);
        for (let y = 0; y < 512; y += 32)
            for (let x = 0; x < 512; x += 32) {
                const lift = TurboRandom.between(-9, 11), wave = c.createLinearGradient(x, 0, x + 32, 0), rgb = (v) => `rgb(${v + lift},${v + 5 + lift},${v + 13 + lift})`;
                wave.addColorStop(0, rgb(48));
                wave.addColorStop(0.3, rgb(118));
                wave.addColorStop(0.55, rgb(84));
                wave.addColorStop(1, rgb(44));
                c.fillStyle = wave;
                c.fillRect(x, y, 32, 32);
                c.fillStyle = "rgba(16,18,24,0.6)";
                c.fillRect(x, y + 27, 32, 5);
                c.fillStyle = "rgba(220,228,238,0.22)";
                c.fillRect(x + 6, y + 22, 9, 4);
            }
    }
    woodWall(c) {
        c.fillStyle = "#6A4A32";
        c.fillRect(0, 0, 512, 512);
        for (let x = 0; x < 512; x += 16) {
            c.fillStyle = "rgba(30,16,8," + (Math.random() * 0.25).toFixed(3) + ")";
            c.fillRect(x, 0, 15, 512);
        }
        for (let row = 0; row < 2; row++)
            for (let column = 0; column < 2; column++) {
                const x = column * 256 + 26, y = row * 256 + 58;
                c.fillStyle = "#F0E2BD";
                c.fillRect(x, y, 204, 140);
                c.fillStyle = "#3C2718";
                for (let k = 0; k <= 17; k++)
                    c.fillRect(x + k * 11.7, y, 5, 140);
                [0, 46, 94, 136].forEach(bar => c.fillRect(x, y + bar, 204, 6));
                c.fillStyle = "#4A3020";
                c.fillRect(x - 12, y - 14, 228, 14);
                c.fillRect(x - 12, y + 140, 228, 13);
                this.shade(c, x, y, 204, 12);
            }
        c.fillStyle = "#3A2618";
        [0, 250].forEach(x => c.fillRect(x, 0, 14, 512));
        [0, 244].forEach(y => c.fillRect(0, y, 512, 15));
    }
    woodWindows(c) {
        this.stains(c, 24, 0.05);
        c.fillStyle = "#4B3322";
        [0, 122, 250, 378, 500].forEach(x => c.fillRect(x, 0, 12, 512));
        [0, 244, 500].forEach(y => c.fillRect(0, y, 512, 14));
        for (let row = 0; row < 2; row++)
            [0, 2].forEach(column => { const x = column * 128 + 18, y = row * 256 + 64; c.fillStyle = "#F7EFD9"; c.fillRect(x, y, 100, 120); c.strokeStyle = "#5A3D28"; c.lineWidth = 3; for (let a = 0; a <= 4; a++) {
                c.beginPath();
                c.moveTo(x + a * 25, y);
                c.lineTo(x + a * 25, y + 120);
                c.moveTo(x, y + a * 30);
                c.lineTo(x + 100, y + a * 30);
                c.stroke();
            } this.frame(c, x, y, 100, 120, "#3E2919"); });
    }
}
TurboTokyoFacades.CELL = { office: 0, stone: 1, blueGlass: 2, darkGlass: 3, mansion: 4, tileMansion: 5, bars: 6, bricks: 7, sideGray: 8, sideTile: 9, kawara: 10, lattice: 11, plaster: 12, terracotta: 13, fins: 14, rooftop: 15 };
TurboTokyoFacades.SIZE = 1536;
TurboTokyoFacades.CURTAINS = ["#F1EDE2", "#D9E0E4", "#E9D6BE", "#C9D3C4", "#E6C7C2"];
class TurboFacadeModel {
    constructor(three) {
        this.three = three;
        this.spots = [];
        this.normals = [];
        this.uvs = [];
        this.colors = [];
        this.index = [];
        this.color = new three.Color();
    }
    face(from, right, up, w, h, cell, tint, wide = TurboFacadeModel.MODULE_M, tall = wide) {
        const normal = [right[1] * up[2] - right[2] * up[1], right[2] * up[0] - right[0] * up[2], right[0] * up[1] - right[1] * up[0]], { INSET } = TurboFacadeModel, column = cell % 4, row = Math.floor(cell / 4);
        this.color.setHex(tint);
        for (let a = 0; a < w - 0.01; a += wide)
            for (let b = 0; b < h - 0.01; b += tall) {
                const pw = Math.min(wide, w - a), ph = Math.min(tall, h - b), first = this.spots.length / 3;
                [[0, 0], [pw, 0], [pw, ph], [0, ph]].forEach(([u, v]) => {
                    for (let k = 0; k < 3; k++)
                        this.spots.push(from[k] + right[k] * (a + u) + up[k] * (b + v));
                    this.normals.push(...normal);
                    this.colors.push(...this.colorAt(from[1] + right[1] * (a + u) + up[1] * (b + v)));
                    this.uvs.push((column + INSET + u / wide * (1 - INSET * 2)) / 4, 1 - (row + 1 - INSET - v / tall * (1 - INSET * 2)) / 4);
                });
                this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
            }
    }
    colorAt(_height) { return [this.color.r, this.color.g, this.color.b]; }
    block(w, h, d, x, y, z, front, side, tint) {
        const a = w / 2, b = d / 2, bays = (length) => { const count = Math.max(1, Math.round(length / 3.3)); return length / count * 4; }, tall = h / Math.max(1, Math.round(h / 3.3)) * 4;
        this.face([x - a, y, z + b], [1, 0, 0], [0, 1, 0], w, h, front, tint, bays(w), tall);
        this.face([x + a, y, z - b], [-1, 0, 0], [0, 1, 0], w, h, side, tint, bays(w), tall);
        this.face([x + a, y, z + b], [0, 0, -1], [0, 1, 0], d, h, side, tint, bays(d), tall);
        this.face([x - a, y, z - b], [0, 0, 1], [0, 1, 0], d, h, side, tint, bays(d), tall);
        this.face([x - a, y + h, z + b], [1, 0, 0], [0, 0, -1], w, d, TurboTokyoFacades.CELL.rooftop, 0xFFFFFF, 30);
    }
    slope(w, out, drop, x, y, z, side, tint) {
        const long = Math.hypot(out, drop);
        this.face([x - side * w / 2, y - drop, z + side * out], [side, 0, 0], [0, drop / long, -side * out / long], w, long, TurboTokyoFacades.CELL.kawara, tint, 4.4);
    }
    take(matrix) {
        const geometry = new this.three.BufferGeometry(), put = (name, from, size) => { geometry.setAttribute(name, new this.three.Float32BufferAttribute(from.slice(), size)); from.length = 0; };
        put("position", this.spots, 3);
        put("normal", this.normals, 3);
        put("uv", this.uvs, 2);
        put("color", this.colors, 3);
        geometry.setIndex(this.index.slice());
        this.index.length = 0;
        return geometry.applyMatrix4(matrix);
    }
}
TurboFacadeModel.MODULE_M = 13.2;
TurboFacadeModel.INSET = 0.004;
class TurboTokyoBuilding {
    constructor(kit) {
        this.kit = kit;
        this.depth = [13, 18];
        this.closer = 0;
    }
    raise(lot, stand, order) { this.shape(lot, stand, order); }
    pick(from) { return from[Math.floor(Math.random() * from.length)]; }
    base({ w, d }, color) {
        const m = this.kit.model;
        m.slab(w, TurboTokyoBuilding.GROUND_M, d, 0, 0, 0, color);
        m.box(w + 0.1, 0.35, 1.7, 0, 5, d / 2 + 0.6, 0x5F6469);
        m.slab(w * 0.5, 0.12, 1.75, 0, 4.86, d / 2 + 0.6, 0xF6E7C0);
    }
    floorCount(h) { return Math.max(1, Math.round((h - TurboTokyoBuilding.GROUND_M) / 3.3)); }
    roofTop(w, d, y, busy) {
        const m = this.kit.model, wall = 0xCFCCC4;
        [1, -1].forEach(side => { m.slab(w + 0.3, 1.1, 0.3, 0, y - 0.1, side * d / 2, wall); m.slab(0.3, 1.1, d, side * w / 2, y - 0.1, 0, wall); });
        m.slab(w * 0.32, 3, d * 0.34, w * 0.24, y, -d * 0.18, 0xB9B8B2);
        m.slab(1, 2, 0.1, w * 0.24, y, -d * 0.18 + d * 0.17 + 0.05, 0x5C6468);
        for (let k = 0; k < (busy ? 4 : 2); k++) {
            const x = -w * 0.36 + k * 1.7;
            m.slab(1.3, 1.4, 0.8, x, y + 0.15, d * 0.2, 0xDADCD8);
            m.pillar(0.42, 0.42, 0.06, x, y + 1.55, d * 0.2, 0x4C5256, 8);
        }
        if (!busy)
            return;
        const x = -w * 0.24, z = -d * 0.22;
        [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]].forEach(([a, b]) => m.rod([x + a, y, z + b], [x + a, y + 1.9, z + b], 0.09, 0x6A6F73));
        m.pillar(1.35, 1.35, 2.3, x, y + 1.9, z, 0xD7DEE2, 12);
        m.pillar(1.38, 0.2, 0.5, x, y + 4.2, z, 0xBFC8CE, 12);
        m.rod([w * 0.3, y + 3, -d * 0.18], [w * 0.3, y + 7, -d * 0.18], 0.06, 0x777C80, 3);
    }
    billboard(w, d, y, order, stand) {
        const { model: m, three, screens } = this.kit, wide = Math.min(w - 1, 11), tall = wide * 0.55;
        for (let k = 0; k <= 4; k++) {
            const x = -wide / 2 + k * wide / 4;
            m.rod([x, y, d / 2 - 0.7], [x, y + 1.6 + tall, d / 2 - 0.7], 0.09, 0x565B60, 3);
            m.rod([x, y, d / 2 - 3], [x, y + tall, d / 2 - 0.7], 0.07, 0x565B60, 3);
        }
        m.slab(wide + 0.4, tall + 0.4, 0.25, 0, y + 1.4, d / 2 - 0.5, 0x3E4347);
        screens.add(new three.PlaneGeometry(wide, tall).translate(0, y + 1.6 + tall / 2, d / 2 - 0.35), order % 4, 1, stand);
    }
    sign(x, y, z, wide, tall, cell, stand) {
        const { three, signs } = this.kit;
        signs.add(new three.BoxGeometry(0.28, tall, wide).translate(x, y + tall / 2, z + wide / 2 + 0.25), cell % 16, 1, stand);
    }
}
TurboTokyoBuilding.GROUND_M = 5.2;
TurboTokyoBuilding.PALE = [0xFFFFFF, 0xF4F0E8, 0xE9ECEE, 0xF3E8DA, 0xE4DED2, 0xDDE3E0];
class TurboBarBuilding extends TurboTokyoBuilding {
    constructor() {
        super(...arguments);
        this.widths = [8, 12];
        this.heights = [17, 33];
    }
    shape(lot, stand, order) {
        const { facade, model: m } = this.kit, { w, d } = lot, G = TurboTokyoBuilding.GROUND_M, floors = this.floorCount(lot.h), H = floors * 3.3, cell = TurboTokyoFacades.CELL, brick = order % 3 === 0, hand = order % 2 ? 1 : -1, tint = this.pick(TurboTokyoBuilding.PALE), front = d / 2;
        facade.block(w, H, d, 0, G, 0, brick ? cell.bricks : cell.bars, brick ? cell.sideTile : cell.sideGray, tint);
        this.base(lot, brick ? 0x5D4438 : 0x8C8D8B);
        const ledge = brick ? 0xE9E1D2 : 0xB4B2AB, stair = -hand * (w / 2 - 1.3), rail = this.pick([0x4C5358, 0xE4E6E4, 0x6E7F78]);
        for (let k = 0; k <= floors; k++) {
            const y = G + k * 3.3;
            m.slab(w + 0.24, 0.3, 0.55, 0, y - 0.15, front + 0.12, ledge);
            if (k === floors)
                break;
            m.box(2.3, 0.14, 1.5, stair, y, front + 0.85, 0x7A7F82);
            m.slab(2.3, 0.95, 0.07, stair, y + 0.14, front + 1.58, rail);
            const up = k % 2 ? 1 : -1;
            m.rod([stair - up, y + 0.1, front + 1.1], [stair + up, y + 3.3, front + 1.1], 0.16, 0x62686C);
            m.rod([stair - up, y + 1.1, front + 1.5], [stair + up, y + 4.3, front + 1.5], 0.045, rail, 3);
            if ((k * 7 + order) % 3) {
                m.slab(0.95, 0.7, 0.42, hand * (w * 0.08) + (k % 2) * 1.1, y + 0.2, front + 0.5, 0xE6E7E3);
                m.slab(0.5, 0.5, 0.05, hand * (w * 0.08) + (k % 2) * 1.1 - 0.1, y + 0.3, front + 0.73, 0x70767A);
            }
            this.sign(hand * (w / 2 - 0.2), y + 0.25, front, 1.15, 2.75, order * 5 + k * 3, stand);
        }
        [-1.15, 1.15].forEach(x => m.rod([stair + x, 4.9, front + 1.55], [stair + x, G + H, front + 1.55], 0.07, 0x5C6266, 4));
        m.rod([hand * (w / 2 - 0.2), G, front + 1.5], [hand * (w / 2 - 0.2), G + H - 0.3, front + 1.5], 0.06, 0x3C4145, 4);
        this.roofTop(w, d, G + H, true);
        if (order % 3 === 1)
            this.billboard(w, d, G + H, order, stand);
    }
}
class TurboMansionBuilding extends TurboTokyoBuilding {
    constructor() {
        super(...arguments);
        this.widths = [14, 20];
        this.heights = [22, 46];
    }
    shape(lot, stand, order) {
        const { facade, model: m } = this.kit, { w, d } = lot, G = TurboTokyoBuilding.GROUND_M, floors = this.floorCount(lot.h), cell = TurboTokyoFacades.CELL, tiled = order % 2 === 0, stepped = floors > 7 ? 2 : 0, wall = tiled ? 0xB2967B : 0xF1EEE6, rail = this.pick(tiled ? [0xE9DFCF, 0x8E6F56, 0xD6D0C4] : [0xDDE6EA, 0xF7F6F1, 0xB9A58C]), tint = 0xFFFFFF, front = d / 2 - 0.7;
        const low = floors - stepped, units = Math.max(2, Math.round(w / 6.6));
        facade.block(w, low * 3.3, d - 1.4, 0, G, 0, tiled ? cell.tileMansion : cell.mansion, tiled ? cell.sideTile : cell.sideGray, tint);
        this.base(lot, tiled ? 0x7D6552 : 0xBDB9AE);
        if (stepped) {
            facade.block(w * 0.66, stepped * 3.3, d - 3.4, -w * 0.12, G + low * 3.3, -1, tiled ? cell.tileMansion : cell.mansion, tiled ? cell.sideTile : cell.sideGray, tint);
            this.roofTop(w * 0.66, d - 3.4, G + floors * 3.3, true);
        }
        else
            this.roofTop(w, d - 1.4, G + low * 3.3, true);
        for (let k = 0; k < low; k++) {
            const y = G + k * 3.3;
            m.box(w - 0.1, 0.22, 1.7, 0, y - 0.05, front + 0.85, wall);
            m.slab(w - 0.5, 0.98, 0.08, 0, y + 0.2, front + 1.6, rail);
            m.slab(w - 0.4, 0.07, 0.16, 0, y + 1.18, front + 1.6, 0x8B8F92);
            for (let n = 1; n < units; n++)
                m.slab(0.12, 2.6, 1.5, -w / 2 + n * w / units, y + 0.17, front + 0.8, wall);
            if ((k + order) % 3 === 0) {
                const x = -w / 2 + w / units * ((k % units) + 0.5);
                m.slab(1.8, 0.9, 0.1, x, y + 0.75, front + 1.42, this.pick([0xF5F5F0, 0xBFD4E6, 0xEBC8C4, 0xF2DFA6]));
            }
        }
        [-1, 1].forEach(side => m.slab(0.35, low * 3.3 + 1, 1.8, side * (w / 2 - 0.1), G, front + 0.85, wall));
        m.slab(w, 0.3, 1.9, 0, G + low * 3.3 - 0.1, front + 0.85, wall);
        if (order % 2)
            this.sign(w / 2 - 0.4, 6.2, d / 2 + 0.3, 1.5, 4.6, order * 7, stand);
    }
}
class TurboOfficeBuilding extends TurboTokyoBuilding {
    constructor() {
        super(...arguments);
        this.widths = [15, 22];
        this.heights = [24, 52];
    }
    shape(lot, stand, order) {
        const { facade, model: m } = this.kit, { w, d } = lot, G = TurboTokyoBuilding.GROUND_M, floors = this.floorCount(lot.h), H = floors * 3.3, cell = TurboTokyoFacades.CELL, looks = [[cell.office, 0xE4E3DD], [cell.stone, 0xDCCFB8], [cell.terracotta, 0xC4A088], [cell.fins, 0xE8E2D4]], [skin, wall] = looks[order % 4], tint = this.pick(TurboTokyoBuilding.PALE), bays = Math.max(2, Math.round(w / 3.3)), front = d / 2;
        facade.block(w, H, d, 0, G, 0, skin, skin, tint);
        this.base(lot, 0x6E7072);
        if (skin !== cell.fins)
            for (let k = 0; k <= bays; k += skin === cell.office ? 1 : 2)
                m.slab(k % 2 ? 0.22 : 0.55, H, k % 2 ? 0.3 : 0.6, -w / 2 + k * w / bays, G, front + 0.15, wall);
        for (let k = 0; k <= floors; k += skin === cell.stone ? 3 : 1)
            if (k === 0 || k === floors || skin !== cell.fins)
                m.slab(w + 0.2, k === 0 || k === floors ? 0.7 : 0.24, k === floors ? 1 : 0.42, 0, G + k * 3.3 - 0.2, front + 0.1, wall);
        m.slab(w * 0.62, 4.4, d * 0.58, 0, G + H, -d * 0.1, 0xA9ABA8);
        for (let k = 0; k < 7; k++)
            m.slab(w * 0.63, 0.16, d * 0.59, 0, G + H + 0.5 + k * 0.55, -d * 0.1, 0x878B8C);
        this.roofTop(w, d, G + H, false);
        [-1, 1].forEach(side => m.slab(0.7, G, 0.7, side * (w / 2 - 0.2), 0, front + 0.2, wall));
        if (order % 2)
            this.sign((order % 4 === 1 ? 1 : -1) * (w / 2 - 0.4), 6.4, front + 0.2, 1.9, 6.4, order * 3, stand);
    }
}
class TurboGlassBuilding extends TurboTokyoBuilding {
    constructor() {
        super(...arguments);
        this.widths = [18, 25];
        this.heights = [42, 78];
    }
    shape(lot, _stand, order) {
        const { facade, model: m } = this.kit, { w, d } = lot, G = TurboTokyoBuilding.GROUND_M, floors = this.floorCount(lot.h), H = floors * 3.3, cell = TurboTokyoFacades.CELL, blue = order % 2 === 0, skin = blue ? cell.blueGlass : cell.darkGlass, other = blue ? cell.fins : cell.office, wing = Math.round(floors * 0.62) * 3.3, hand = order % 4 < 2 ? 1 : -1, bar = blue ? 0xE6EDF1 : 0x9A9D9E;
        facade.block(w * 0.66, H, d - 1.4, -hand * w * 0.17, G, 0, skin, skin, 0xFFFFFF);
        facade.block(w * 0.42, wing, d, hand * w * 0.29, G, 0, other, other, 0xF6F3EC);
        this.base(lot, 0x57606A);
        const left = -hand * w * 0.17, bays = Math.round(w * 0.66 / 3.3);
        for (let k = 0; k <= bays; k++)
            m.slab(0.14, H + 1.6, 0.5, left - w * 0.33 + k * w * 0.66 / bays, G, d / 2 - 0.6, bar);
        m.slab(w * 0.68, 0.5, d - 1, left, G + H - 0.2, 0, bar);
        m.slab(w * 0.4, 4, d * 0.5, left, G + H, 0, 0x8E979C);
        m.rod([left, G + H + 4, 0], [left, G + H + 15, 0], 0.16, 0xD9DDE0, 5);
        m.slab(w * 0.43, 0.8, d + 0.3, hand * w * 0.29, G + wing - 0.2, 0, 0xD8D4CA);
        m.box(w * 0.6, 0.35, 3.6, 0, 4.4, d / 2 + 1.6, 0xE9EDEF);
        [-1, 1].forEach(side => m.pillar(0.2, 0.2, 4.4, side * w * 0.26, 0, d / 2 + 3, 0xD5DADD, 8));
    }
}
class TurboWoodShop extends TurboTokyoBuilding {
    constructor() {
        super(...arguments);
        this.widths = [8.5, 13];
        this.heights = [7, 8.3];
        this.depth = [9, 9];
        this.closer = 3;
    }
    shape({ w, h, d }, _stand, order) {
        const { facade, model: m, three } = this.kit, cell = TurboTokyoFacades.CELL, wood = 0x4A3121, tile = this.pick(TurboWoodShop.ROOFS), a = w / 2 - 0.25, b = d / 2, rise = 2.7, eave = 1.25, skin = order % 3 ? cell.lattice : cell.plaster, up = 4.5;
        m.slab(w - 0.5, up, d, 0, 0, 0, this.pick([0x6E4C34, 0x5B4130, 0x80624A]));
        facade.face([-a, up, b], [1, 0, 0], [0, 1, 0], w - 0.5, h - up - 0.05, skin, 0xFFFFFF, 6.6, h - up > 3 ? 6.8 : 6);
        facade.face([a, up, b], [0, 0, -1], [0, 1, 0], d, h - up - 0.05, skin, 0xE8E2DA, 6.6, 6.8);
        facade.face([-a, up, -b], [0, 0, 1], [0, 1, 0], d, h - up - 0.05, skin, 0xE8E2DA, 6.6, 6.8);
        facade.slope(w, 2, 0.85, 0, 5.35, b, 1, tile);
        m.slab(w, 0.2, 0.2, 0, 4.36, b + 1.95, wood);
        for (let x = -w / 2 + 0.4; x < w / 2; x += 0.9)
            m.slab(0.14, 0.14, 1.9, x, 4.42, b + 0.95, wood);
        [1, -1].forEach(side => { facade.slope(w + 1, b + eave, rise * (1 + eave / b), 0, h + rise, 0, side, tile); m.slab(w + 1, 0.26, 0.24, 0, h - rise * eave / b - 0.22, side * (b + eave - 0.05), wood); });
        m.slab(w + 1.2, 0.5, 0.55, 0, h + rise - 0.08, 0, 0x3A3F46);
        [-1, 1].forEach(side => {
            m.slab(0.5, 0.95, 0.85, side * (w / 2 + 0.45), h + rise - 0.05, 0, 0x2E3238);
            const gable = new three.BufferGeometry(), x = side * a;
            gable.setAttribute("position", new three.Float32BufferAttribute(side > 0 ? [x, h - 0.12, b, x, h - 0.12, -b, x, h + rise - 0.15, 0] : [x, h - 0.12, -b, x, h - 0.12, b, x, h + rise - 0.15, 0], 3));
            gable.computeVertexNormals();
            m.add(gable, 0xEDE4D0);
            [1, -1].forEach(way => m.rod([side * (w / 2 + 0.42), h + rise - 0.1, 0], [side * (w / 2 + 0.42), h - rise * eave / b - 0.1, way * (b + eave)], 0.16, wood));
        });
        const count = Math.floor(w / 1.7), paper = order % 2 ? 0xD6362A : 0xF7EBD2;
        for (let k = 0; k < count; k++) {
            const x = (k - (count - 1) / 2) * 1.7;
            m.pillar(0.27, 0.27, 0.62, x, 3.55, b + 1.8, paper, 8);
            m.slab(0.3, 0.08, 0.3, x, 4.17, b + 1.8, 0x1E1A18);
            m.slab(0.3, 0.08, 0.3, x, 3.48, b + 1.8, 0x1E1A18);
        }
    }
}
TurboWoodShop.ROOFS = [0xFFFFFF, 0xDDE4E2, 0xF2E3D8, 0xC9D2DC];
class TurboBackBuilding extends TurboTokyoBuilding {
    constructor() {
        super(...arguments);
        this.widths = [18, 27];
        this.heights = [14, 74];
    }
    shape({ w, h, d }, _stand, order) {
        const { facade } = this.kit, skin = TurboBackBuilding.SKINS[order % 10], tint = this.pick(TurboTokyoBuilding.PALE), side = TurboTokyoFacades.CELL.sideGray, split = h > 34 ? TurboRandom.between(0.55, 0.85) : 1, body = Math.round(h * split / 3.3) * 3.3;
        facade.block(w, body, d, 0, 0, 0, skin, skin, tint);
        if (split < 1)
            facade.block(w * 0.7, h - body, d * 0.74, w * 0.08, body, 0, skin, skin, tint);
        const top = Math.max(h, body), wide = split < 1 ? 0.7 : 1;
        facade.block(w * 0.34 * wide, 3.3, d * 0.36, w * 0.08, top, 0, side, side, 0xE4E4DF);
        facade.block(w * 0.16 * wide, 2, d * 0.2, -w * 0.2 * wide, top, d * 0.16, side, side, 0xFFFFFF);
    }
}
TurboBackBuilding.SKINS = [0, 1, 2, 4, 3, 14, 0, 5, 4, 2];
class TurboTokyoBuilders {
    constructor(kit) {
        const bar = new TurboBarBuilding(kit), mansion = new TurboMansionBuilding(kit), office = new TurboOfficeBuilding(kit), glass = new TurboGlassBuilding(kit);
        this.shop = new TurboWoodShop(kit);
        this.back = new TurboBackBuilding(kit);
        this.street = [bar, office, bar, mansion, glass, bar, mansion, office, bar, glass, mansion];
    }
    onStreet(order) { return this.street[order % this.street.length]; }
}
