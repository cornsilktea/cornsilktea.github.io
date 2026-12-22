"use strict";
class TurboNightFacades extends TurboTokyoFacades {
    constructor() {
        super(...arguments);
        this.glass = [];
    }
    picture() {
        const day = super.picture(), canvas = day.image, c = canvas.getContext("2d");
        c.globalCompositeOperation = "multiply";
        c.fillStyle = "#2A2C44";
        c.fillRect(0, 0, canvas.width, canvas.height);
        c.globalCompositeOperation = "source-over";
        this.glass.forEach(({ x, y, w, h }) => {
            if (Math.random() > TurboNightFacades.LIT)
                return;
            const [top, low] = TurboNightFacades.WARM[(Math.random() * 5) | 0], light = c.createLinearGradient(0, y, 0, y + h);
            light.addColorStop(0, top);
            light.addColorStop(1, low);
            c.globalAlpha = TurboRandom.between(0.55, 1);
            c.fillStyle = light;
            c.fillRect(x, y, w, h);
            c.globalAlpha = 1;
            c.fillStyle = "rgba(18,16,26,0.8)";
            c.fillRect(x + w / 2 - 1, y, 2, h);
            if (Math.random() < 0.4)
                c.fillRect(x + w * TurboRandom.between(0.1, 0.7), y + h * 0.45, w * 0.14, h * 0.55);
            if (Math.random() < 0.35) {
                c.fillStyle = "rgba(255,240,214,0.55)";
                c.fillRect(x, y, w, h * TurboRandom.between(0.2, 0.6));
            }
        });
        day.needsUpdate = true;
        return day;
    }
    glazed(c, x, y, w, h) { const m = c.getTransform(); this.glass.push({ x: x * m.a + m.e, y: y * m.d + m.f, w: w * m.a, h: h * m.d }); }
}
TurboNightFacades.LIT = 0.5;
TurboNightFacades.WARM = [["#FFE7B0", "#E8A24E"], ["#FFD694", "#C9762E"], ["#F2F4FF", "#9FB4E0"], ["#FFEFD0", "#D9A868"], ["#FFC890", "#B8562E"]];
class TurboNightFacadeModel extends TurboFacadeModel {
    constructor() {
        super(...arguments);
        this.mood = 0;
    }
    colorAt(height) { const glow = TurboNightFacadeModel.STREET_GLOW[this.mood], near = Math.exp(-Math.max(0, height) / 9); return super.colorAt(height).map((value, k) => value * (0.8 + glow[k] * near)); }
    take(matrix) { this.mood = Math.floor(Math.random() * 4); return super.take(matrix); }
}
TurboNightFacadeModel.STREET_GLOW = [[1.9, 1.15, 1.25], [1.7, 1.25, 0.8], [1.15, 1.35, 1.9], [1.8, 1.0, 1.7]];
class TurboGlowModel extends TurboRodModel {
    shine(matrix, floor = 0.42, up = 0.18) {
        const geometry = this.take(), normal = geometry.attributes.normal, color = geometry.attributes.color;
        for (let k = 0; k < normal.count; k++) {
            const light = floor + 0.4 * Math.max(0, normal.getZ(k)) + 0.24 * Math.abs(normal.getX(k)) + up * Math.max(0, -normal.getY(k)) + 0.1 * Math.max(0, normal.getY(k));
            color.setXYZ(k, color.getX(k) * light, color.getY(k) * light, color.getZ(k) * light);
        }
        return geometry.applyMatrix4(matrix);
    }
    ball(rx, ry, rz, x, y, z, hex, detail = 14) { this.add(new this.three.SphereGeometry(1, detail, Math.ceil(detail * 0.7)).scale(rx, ry, rz).translate(x, y, z), hex); }
}
class TurboNeonPictures {
    constructor(tex) {
        this.tex = tex;
    }
    picture() {
        return this.tex.cityCanvas(2048, 1024, (c, w, h) => TurboNeonPictures.BOARDS.forEach((board, k) => {
            c.save();
            c.translate((k % 4) * w / 4, Math.floor(k / 4) * h / 4);
            c.beginPath();
            c.rect(0, 0, w / 4, h / 4);
            c.clip();
            this.board(c, board, k);
            c.restore();
        }));
    }
    board(c, [word, small, main, accent], k) {
        const back = c.createLinearGradient(0, 0, 512, 256);
        back.addColorStop(0, "#0A0A18");
        back.addColorStop(1, k % 2 ? "#1C0C24" : "#0B1830");
        c.fillStyle = back;
        c.fillRect(0, 0, 512, 256);
        if (k % 3 === 0) {
            c.save();
            c.translate(256, 128);
            for (let ray = 0; ray < 24; ray++) {
                c.rotate(Math.PI / 12);
                c.fillStyle = ray % 2 ? main : "#1A1024";
                c.globalAlpha = 0.5;
                c.beginPath();
                c.moveTo(0, 0);
                c.lineTo(420, -55);
                c.lineTo(420, 55);
                c.fill();
            }
            c.restore();
            c.globalAlpha = 1;
            c.fillStyle = "rgba(8,6,20,0.72)";
            c.fillRect(38, 44, 436, 172);
        }
        if (k % 3 === 1)
            for (let y = 150; y < 250; y += 14) {
                c.strokeStyle = main;
                c.globalAlpha = 0.55;
                c.lineWidth = 4;
                c.beginPath();
                for (let x = 0; x <= 512; x += 16)
                    c.lineTo(x, y + Math.sin(x / 32 + y) * 6);
                c.stroke();
                c.globalAlpha = 1;
            }
        this.tube(c, accent, 6, () => { c.strokeRect(16, 16, 480, 224); });
        this.tube(c, main, 4, () => { c.strokeRect(28, 28, 456, 200); });
        for (let x = 34; x < 490; x += 19)
            [16, 240].forEach(y => { c.fillStyle = "#FFF7D8"; c.beginPath(); c.arc(x, y, 4.2, 0, 7); c.fill(); });
        const letters = [...word].length, size = Math.min(130, 420 / (letters * (/[A-Z]/.test(word) ? 0.66 : 1)));
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = "bold " + size + "px " + TurboTokyoSigns.FONT;
        this.tube(c, main, 12, () => c.strokeText(word, 256, 112));
        c.fillStyle = "#FFFFFF";
        c.fillText(word, 256, 112);
        c.font = "bold 34px " + TurboTokyoSigns.FONT;
        this.tube(c, accent, 5, () => c.strokeText(small, 256, 200));
        c.fillStyle = "#FFFFFF";
        c.fillText(small, 256, 200);
    }
    tube(c, color, width, draw) { c.save(); c.lineJoin = "round"; c.strokeStyle = color; c.shadowColor = color; c.shadowBlur = 26; c.lineWidth = width; draw(); draw(); c.restore(); }
}
TurboNeonPictures.COLUMNS = 4;
TurboNeonPictures.ROWS = 4;
TurboNeonPictures.BOARDS = [
    ["大阪", "OSAKA", "#FF3B5C", "#FFE45E"], ["道頓堀", "DOTONBORI", "#24D6FF", "#FF5FB2"], ["たこ焼き", "TAKOYAKI", "#FF8A1F", "#FFF1C2"], ["かに料理", "CRAB HOUSE", "#FF2F2F", "#FFD84A"],
    ["新世界", "SHINSEKAI", "#FFC928", "#FF4C4C"], ["串カツ", "KUSHIKATSU", "#7CFF5A", "#FFF7A8"], ["ふぐ", "FUGU", "#5AA8FF", "#FFFFFF"], ["お好み焼き", "OKONOMIYAKI", "#FF4FA0", "#FFE86B"],
    ["ラーメン", "RAMEN", "#FF3A2A", "#FFFFFF"], ["劇場", "THEATER", "#B66BFF", "#FFD1F2"], ["ゲーム", "GAME CENTER", "#3CFFC8", "#FF6BD6"], ["TURBO LAP", "OSAKA GRAND PRIX", "#2F8BFF", "#FFFFFF"],
    ["酒場", "SAKABA", "#FFB13C", "#FFEFD2"], ["喫茶", "COFFEE", "#FF9F6B", "#FFF3D6"], ["カラオケ", "KARAOKE", "#FF54D0", "#8FF6FF"], ["満開", "SAKURA NIGHT", "#FF7FB5", "#FFE3EF"]
];
class TurboOsakaLandmarks {
    constructor(three, model) {
        this.three = three;
        this.model = model;
    }
    castle() {
        const m = this.model, { STONE, COPPER, GOLD } = TurboOsakaLandmarks, white = 0xFFF6E2;
        this.rampart(46, 40, 6.5, 0, STONE);
        this.rampart(25, 22, 13, 6, 0x7E786C);
        let y = 19, wide = 34, deep = 30;
        for (let floor = 0; floor < 5; floor++) {
            const tall = floor === 4 ? 7 : 7.6;
            m.box(wide, tall, deep, 0, y, 0, floor === 4 ? 0x2D2A2C : white);
            m.box(wide + 0.3, 0.5, deep + 0.3, 0, y + tall * 0.18, 0, floor === 4 ? GOLD : 0x4B4642);
            const count = Math.round(wide / 3.6);
            for (let k = 0; k < count; k++) {
                const x = (k - (count - 1) / 2) * 3.4;
                [1, -1].forEach(side => { m.box(1.3, 1.7, 0.2, x, y + tall * 0.42, side * deep / 2, 0xFFD071); if (Math.abs(x) < deep / 2 - 1)
                    m.box(0.2, 1.7, 1.3, side * wide / 2, y + tall * 0.42, x, 0xFFD071); });
            }
            if (floor === 4)
                [-1, 1].forEach(side => { m.box(5.4, 1.8, 0.3, side * 4.4, y + 0.9, deep / 2 + 0.1, GOLD); m.box(5.4, 1.8, 0.3, side * 4.4, y + 0.9, -deep / 2 - 0.1, GOLD); });
            y += tall;
            this.eaves(wide, deep, floor === 4 ? 6 : 2.7, y, floor === 4 ? 0.52 : 0.8, COPPER);
            if (floor < 4) {
                [1, -1].forEach(side => { if (floor % 2 === 0)
                    this.gable(wide * 0.36, 4.6, 0, y + 0.4, side * (deep / 2 + 0.6), side, COPPER, GOLD);
                else
                    [-1, 1].forEach(hand => this.gable(wide * 0.26, 3.4, hand * wide * 0.24, y + 0.4, side * (deep / 2 + 0.6), side, COPPER, GOLD)); });
            }
            y += floor === 4 ? 0 : 1.9;
            wide *= 0.83;
            deep *= 0.83;
        }
        [-1, 1].forEach(side => { m.box(1.1, 2, 0.9, side * 5, y + 6.4, 0, GOLD); m.rod([side * 5.3, y + 8, 0], [side * 6.4, y + 9.8, 0], 0.35, GOLD, 6); });
    }
    rampart(wide, deep, tall, y, hex) {
        const m = this.model, steps = 6;
        for (let k = 0; k < steps; k++) {
            const t = k / steps, grow = 1 + 0.26 * Math.pow(1 - t, 1.8);
            m.add(new this.three.BoxGeometry(wide * 2 * grow * 0.72, tall / steps + 0.02, deep * 2 * grow * 0.72, 9, 1, 8).translate(0, y + tall * (t + 0.5 / steps), 0), hex, 0.34);
        }
    }
    eaves(wide, deep, rise, y, inner, hex) {
        const m = this.model, out = 1.9, a = wide / 2 + out, b = deep / 2 + out, c = inner === 0.52 ? wide * 0.32 : wide * inner / 2, d = inner === 0.52 ? 0.2 : deep * inner / 2, corners = (p, q, h, curl) => [[-p, h + curl, q], [0, h, q], [p, h + curl, q], [p, h, 0], [p, h + curl, -q], [0, h, -q], [-p, h + curl, -q], [-p, h, 0]];
        const low = corners(a, b, y - 0.5, 0.9), high = corners(c, d, y + rise, 0), spots = [];
        for (let k = 0; k < 8; k++) {
            const n = (k + 1) % 8;
            spots.push(...low[k], ...low[n], ...high[n], ...low[k], ...high[n], ...high[k]);
        }
        const roof = new this.three.BufferGeometry();
        roof.setAttribute("position", new this.three.Float32BufferAttribute(spots, 3));
        roof.computeVertexNormals();
        m.add(roof, hex, 0.16);
        m.box(wide + 2.4, 0.5, deep + 2.4, 0, y - 0.9, 0, 0xFFE9C2);
    }
    gable(wide, tall, x, y, z, side, roof, gold) {
        const m = this.model, a = wide / 2, front = z + side * 1.7, spots = side > 0 ? [x - a, y, front, x + a, y, front, x, y + tall, front] : [x + a, y, front, x - a, y, front, x, y + tall, front], face = new this.three.BufferGeometry();
        face.setAttribute("position", new this.three.Float32BufferAttribute(spots, 3));
        face.computeVertexNormals();
        m.add(face, 0xFFF3DA);
        [-1, 1].forEach(hand => m.rod([x + hand * (a + 0.6), y - 0.3, front], [x, y + tall + 0.4, front], 0.42, roof, 5));
        m.box(0.9, 0.9, 0.3, x, y + tall * 0.45, front + side * 0.1, gold);
    }
    newWorldTower() {
        const m = this.model, frame = 0x9BB6D8, neon = [0x38C8FF, 0xFF4C8A, 0xFFE14D];
        [-1, 1].forEach(a => [-1, 1].forEach(b => { m.rod([a * 11, 0, b * 11], [a * 5, 26, b * 5], 1.3, frame, 6); m.rod([a * 5, 26, b * 5], [a * 3.4, 66, b * 3.4], 0.8, frame, 6); }));
        m.box(26, 7, 26, 0, 7, 0, 0x394A66);
        m.box(26.6, 1, 26.6, 0, 13.4, 0, neon[2]);
        m.box(26.6, 0.7, 26.6, 0, 6.8, 0, neon[1]);
        for (let k = 0; k < 10; k++) {
            const y = 26 + k * 4, r = 5 - k * 0.16;
            [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]].forEach(([a, b, c, d]) => { m.rod([a * r, y, b * r], [c * r, y + 4, d * r], 0.26, frame); m.rod([c * r, y, d * r], [a * r, y + 4, b * r], 0.26, frame); });
        }
        [1, -1].forEach(side => { m.box(5.4, 36, 0.4, 0, 28, side * 5.1, 0x101A30); m.box(0.4, 36, 5.4, side * 5.1, 28, 0, 0x101A30); for (let k = 0; k < 9; k++) {
            m.box(4.4, 1.3, 0.3, 0, 30 + k * 3.8, side * 5.4, neon[k % 3]);
            m.box(0.3, 1.3, 4.4, side * 5.4, 30 + k * 3.8, 0, neon[(k + 1) % 3]);
        } });
        m.pillar(8, 9.6, 4, 0, 66, 0, 0x6C7E9E, 16);
        m.pillar(9.7, 9.7, 2.6, 0, 70, 0, 0xFFE7A8, 16);
        m.pillar(9.8, 7, 3, 0, 72.6, 0, 0x6C7E9E, 16);
        m.pillar(5, 4.4, 5, 0, 75.6, 0, 0xFFD27A, 12);
        m.pillar(0.8, 0.4, 16, 0, 80, 0, 0xE6EEF8, 8);
        [82, 86, 90].forEach((y, k) => m.pillar(1.7 - k * 0.3, 1.7 - k * 0.3, 0.9, 0, y, 0, neon[k], 12));
    }
    crab() {
        const m = this.model, red = 0xFF3A20, dark = 0xC21A12;
        m.ball(4.6, 2.7, 1.5, 0, 0, 0, red, 20);
        m.ball(3.6, 1.2, 1.3, 0, 1.5, 0.5, 0xFF6A3C);
        [-1, 1].forEach(side => {
            m.rod([side * 1.3, 2, 0.8], [side * 1.7, 3.6, 1.2], 0.16, dark, 6);
            m.ball(0.5, 0.5, 0.5, side * 1.7, 3.8, 1.2, 0xFFFFFF, 10);
            m.ball(0.25, 0.25, 0.25, side * 1.7, 3.85, 1.65, 0x101010, 8);
            m.rod([side * 3.8, 1, 0.3], [side * 6.6, 3.2, 0.8], 0.6, red, 8);
            m.rod([side * 6.6, 3.2, 0.8], [side * 6, 6, 1], 0.55, dark, 8);
            m.ball(1.5, 2.1, 0.9, side * 5.6, 7.2, 1, red, 12);
            m.rod([side * 4.9, 7.8, 1], [side * 4.7, 10.2, 1], 0.5, red, 6);
            m.rod([side * 6.4, 7.8, 1], [side * 6.2, 9.8, 1], 0.42, dark, 6);
            for (let k = 0; k < 4; k++) {
                const spread = -0.2 - k * 1.05;
                m.rod([side * 3.7, -0.3 - k * 0.45, 0], [side * (7.2 - k * 0.45), 0.6 + spread, 0.6], 0.38, red, 6);
                m.rod([side * (7.2 - k * 0.45), 0.6 + spread, 0.6], [side * (8.3 - k * 0.7), -2.6 + spread, 0.5], 0.27, dark, 6);
            }
        });
        m.box(2, 0.25, 0.2, 0, -0.8, 1.5, 0x7A0E0A);
    }
    octopus() {
        const m = this.model, red = 0xFF5A36;
        m.ball(3.2, 3.5, 2.8, 0, 3.6, 0, red, 18);
        [-1, 1].forEach(side => { m.ball(0.85, 1, 0.5, side * 1.2, 3.6, 2.5, 0xFFFFFF, 12); m.ball(0.42, 0.5, 0.3, side * 1.15, 3.55, 2.95, 0x111111, 8); });
        m.pillar(0.7, 0.95, 1.2, 0, 1.3, 2.9, 0xFFB08A, 10);
        m.box(6, 0.8, 0.5, 0, 5.8, 1.7, 0xFFFFFF);
        m.ball(0.7, 0.5, 0.4, 0, 6.2, 2.1, 0xE02222, 8);
        for (let k = 0; k < 8; k++) {
            const a = k / 8 * 6.283;
            let r = 2, y = 0.9;
            for (let n = 0; n < 4; n++) {
                const r2 = r + 1.35, y2 = y + [-0.9, -0.1, 0.8, 1.1][n];
                m.rod([Math.cos(a + n * 0.12) * r, y, Math.sin(a + n * 0.12) * r], [Math.cos(a + (n + 1) * 0.12) * r2, y2, Math.sin(a + (n + 1) * 0.12) * r2], 0.66 - n * 0.14, n % 2 ? 0xFF7A52 : red, 6);
                r = r2;
                y = y2;
            }
        }
    }
    puffer() {
        const m = this.model;
        m.ball(3.4, 3.1, 2.9, 0, 0, 0, 0xFFF4DC, 18);
        m.ball(3.3, 2.2, 2.95, 0, 1.1, -0.1, 0x5A6D8C, 16);
        [-1, 1].forEach(side => { m.ball(0.7, 0.7, 0.4, side * 1.5, 1.1, 2.6, 0xFFFFFF, 10); m.ball(0.35, 0.35, 0.3, side * 1.5, 1.1, 2.95, 0x111111, 8); m.ball(0.4, 1.2, 1, side * 3.6, 0, 0.2, 0xFFC45A, 8); });
        m.ball(0.9, 0.5, 0.5, 0, -0.2, 2.9, 0xFF8C7A, 10);
        for (let k = 0; k < 26; k++) {
            const a = k * 2.4, h = -0.9 + k / 26 * 1.5, r = Math.sqrt(1 - h * h);
            m.rod([Math.cos(a) * r * 3.2, h * 2.9, Math.sin(a) * r * 2.7], [Math.cos(a) * r * 4, h * 3.6, Math.sin(a) * r * 3.4], 0.12, 0xFFE9C0, 4);
        }
    }
    skyGarden() {
        const m = this.model, glass = 0x18263F, pale = 0xBFD6F2;
        [-1, 1].forEach(side => { m.box(18, 118, 22, side * 21, 0, 0, glass); for (let y = 6; y < 116; y += 4) {
            m.box(18.3, 0.35, 22.3, side * 21, y, 0, 0x2E4568);
        } for (let k = 0; k < 70; k++)
            m.box(2.2, 1.7, 0.4, side * 21 + (Math.floor(Math.random() * 7) - 3) * 2.5, 6 + Math.floor(Math.random() * 27) * 4 + 1, (k % 2 ? 1 : -1) * 11.2, k % 3 ? 0xFFDFA0 : 0xCFE4FF); });
        m.box(62, 9, 24, 0, 118, 0, 0x7E9CC4);
        m.box(62.6, 1.4, 24.6, 0, 121, 0, 0xFFE3A0);
        m.pillar(11.4, 11.4, 1.2, 0, 127, 0, pale, 28);
        m.pillar(8.6, 8.6, 1.4, 0, 127.2, 0, 0x101A2C, 28);
        m.box(62.6, 0.6, 24.6, 0, 118, 0, 0x57C8FF);
        [[-10, 1], [10, -1]].forEach(([x, way]) => m.rod([x, 92, way * 7], [-x, 119, way * 7], 1.2, 0xDDEBFF, 8));
        m.box(24, 2, 3, 0, 84, 0, pale);
    }
}
TurboOsakaLandmarks.STONE = 0x6E6A62;
TurboOsakaLandmarks.COPPER = 0x2C7F69;
TurboOsakaLandmarks.GOLD = 0xFFC94A;
class TurboOsakaTown extends TurboJapaneseTown {
    constructor(kit, line, shelf, group, groundAt) {
        super(kit, line, { walls: shelf.nightFacades, details: shelf.nightDetails, shops: shelf.nightShops, boards: shelf.nightBoards, screens: shelf.neonScreens }, group, groundAt, TurboOsakaTown.kept(), new TurboNightFacadeModel(kit.three));
        this.shelf = shelf;
        this.glows = new Map();
        this.turn = 0;
        this.glow = new TurboGlowModel(kit.three, kit.mergeGeometries);
        this.neon = new TurboAtlasBoards(kit.three, kit.mergeGeometries, TurboNeonPictures.COLUMNS, TurboNeonPictures.ROWS);
        this.marks = new TurboOsakaLandmarks(kit.three, this.glow);
    }
    static kept() { const { x0, x1, z0, z1 } = TurboJapanPlan.CANAL, canal = []; for (let x = x0; x <= x1; x += 13)
        canal.push({ x, z: (z0 + z1) / 2 + 2, radius: 19 }); return Object.values(TurboOsakaTown.PLACES).concat(canal); }
    build() {
        this.neonQuarter();
        this.front.lineStreet(this.line.indexAt(TurboOsakaTown.STREET.from), Math.min(this.line.count - 2, this.line.indexAt(TurboOsakaTown.STREET.to)));
        this.front.fill(-1580, -590, 40, 660);
        this.raiseBuildings();
        this.openShops();
        this.hangNeon();
        this.placeMarks();
        this.lightStreet();
        this.lineCanal();
        this.glows.forEach(parts => this.show(this.kit.mergeGeometries(parts), this.shelf.glow, false));
    }
    neonQuarter() {
        for (let x = -1424; x < -1160;) {
            const w = TurboRandom.between(12, 20);
            this.front.stand(x + w / 2, TurboOsakaTown.NEON_ROW + 8, w, TurboRandom.between(20, 38), 15, Math.PI);
            x += w + 0.6;
        }
        for (let z = 336; z < 470;) {
            const w = TurboRandom.between(16, 24);
            this.front.stand(-1452, z + w / 2, w, TurboRandom.between(26, 44), 16, Math.PI / 2);
            z += w + 0.6;
        }
    }
    hang(stand, x, y, z, wide, cell) {
        const { three } = this.kit;
        this.neon.add(new three.PlaneGeometry(wide, wide / 2).translate(x, y + wide / 4, z), cell % 16, 1, stand);
        this.glow.box(wide + 0.5, wide / 2 + 0.5, 0.5, x, y - 0.25, z - 0.35, 0x1B1E2C);
        this.keepGlow(stand);
    }
    keepGlow(stand) { const at = new this.kit.three.Vector3().setFromMatrixPosition(stand), key = Math.floor(at.x / TurboJapaneseTown.CELL_M) + "," + Math.floor(at.z / TurboJapaneseTown.CELL_M); this.glows.set(key, (this.glows.get(key) || []).concat([this.glow.shine(stand)])); }
    hangNeon() {
        this.front.lots.filter(lot => lot.front).forEach((lot, k) => {
            const busy = lot.x < -1040 || lot.x > -1010 && lot.x < -880;
            if (!busy && k % 3)
                return;
            const stand = this.standing(lot.x, lot.y, lot.z, lot.turn), wide = Math.min(lot.w - 1.2, 15), z = lot.d / 2 + 1.75;
            this.hang(stand, 0, 7.2, z, wide, this.turn++ * 5);
            if (lot.h > 26 && busy)
                this.hang(stand, 0, 8.6 + wide / 2, z, wide * 0.9, this.turn++ * 5 + 3);
        });
    }
    placeMarks() {
        const { castle, tower, sky } = TurboOsakaTown.PLACES, set = (draw, x, y, z, turn, size = 1) => { draw(); this.keepGlow(this.standing(x, y, z, turn).scale(new this.kit.three.Vector3(size, size, size))); };
        set(() => this.marks.castle(), castle.x, 3, castle.z, 0.5, 1.12);
        set(() => this.marks.newWorldTower(), tower.x, 3, tower.z, 0.6, 1.3);
        set(() => this.marks.skyGarden(), sky.x, 3, sky.z, 0);
        set(() => this.marks.crab(), -1441.5, 24, 401, Math.PI / 2, 1.5);
        set(() => this.marks.octopus(), -1300, 17, 452, Math.PI, 1.25);
        set(() => this.marks.puffer(), -1216, 19, 451, Math.PI, 1.3);
        set(() => this.marks.crab(), -1380, 19, 452.5, Math.PI, 0.95);
        this.neon.add(new this.kit.three.PlaneGeometry(34, 17).translate(0, 8.5, 0), 0, 1, this.standing(-1441, 6, 401, Math.PI / 2));
        this.show(this.neon.take(), this.shelf.neon, false);
    }
    lightStreet() {
        const { three } = this.kit, pools = [], out = this.line.width / 2 + TurboCourseLine.SHOULDER + 0.4, from = this.line.indexAt(0.642), to = Math.min(this.line.count - 4, this.line.indexAt(1.02)), lamps = [];
        for (let i = from, k = 0; i < to; i += TurboOsakaTown.LAMP_EVERY, k++) {
            const side = k % 2 ? 1 : -1, foot = this.line.edgeAt(i, side * out, 0), s = this.line.points[i];
            if (this.line.near(foot.x, foot.z, out - 0.5))
                continue;
            const m = this.glow;
            m.pillar(0.17, 0.11, 8, 0, 0, 0, 0x5B6272, 7);
            m.rod([0, 8, 0], [0, 8.7, 3.4], 0.09, 0x5B6272, 5);
            m.box(0.5, 0.2, 1.7, 0, 8.6, 3.6, 0xFFF3D2);
            m.box(0.44, 0.12, 1.6, 0, 8.5, 3.6, 0xFFFFFF);
            lamps.push(m.shine(this.standing(foot.x, foot.y, foot.z, Math.atan2(-side * s.n.x, -side * s.n.z)), 1.2, 1));
            const spots = [], uvs = [], index = [], reach = 5;
            for (let row = 0; row <= 4; row++)
                for (let column = 0; column <= 2; column++) {
                    const e = this.line.edgeAt(Math.max(0, Math.min(this.line.count - 1, i - reach + Math.round(row * reach / 2))), side * (this.line.width / 2 + 1 - column * 6.5), 0.085);
                    spots.push(e.x, e.y, e.z);
                    uvs.push(column / 2, row / 4);
                    if (row < 4 && column < 2) {
                        const a = row * 3 + column;
                        index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
                    }
                }
            const pool = new three.BufferGeometry();
            pool.setAttribute("position", new three.Float32BufferAttribute(spots, 3));
            pool.setAttribute("uv", new three.Float32BufferAttribute(uvs, 2));
            pool.setIndex(index);
            pools.push(pool);
        }
        this.show(this.kit.mergeGeometries(lamps), this.shelf.glow, false);
        const light = this.show(this.kit.mergeGeometries(pools), this.shelf.lampPool, false);
        light.renderOrder = 3;
        light.receiveShadow = false;
    }
    lineCanal() {
        const m = this.glow, { x0, x1, z0, z1 } = TurboJapanPlan.CANAL, long = x1 - x0, middle = (x0 + x1) / 2;
        m.box(long + 12, 5.4, 1, middle, -2, 414.9, 0x6B6A72);
        m.box(long + 12, 5.2, 12, middle, -2, z1 + 5, 0x8C7F78);
        m.box(12, 6.2, z1 - z0 + 6, x1 + 4, -2, (z0 + z1) / 2, 0x6B6A72);
        m.box(12, 6.2, z1 - z0 + 6, x0 - 4, -2, (z0 + z1) / 2, 0x6B6A72);
        m.box(long, 0.16, 0.16, middle, 4.2, z1 - 0.6, 0xA8B4C8);
        for (let x = x0 + 2; x < x1; x += 3)
            m.box(0.12, 1.1, 0.12, x, 3.2, z1 - 0.6, 0xA8B4C8);
        for (let x = x0 + 3; x < x1; x += 2.6) {
            const y = 5.5 - 0.35 * Math.sin((x - x0) / 10.4 * Math.PI) ** 2, red = Math.round(x / 2.6) % 2 === 0;
            m.pillar(0.34, 0.34, 0.8, x, y, z1 - 0.6, red ? 0xFF3B26 : 0xFFE7B8, 8);
            m.box(0.4, 0.12, 0.4, x, y + 0.8, z1 - 0.6, 0x201818);
        }
        this.show(m.shine(new this.kit.three.Matrix4(), 0.6, 0.3), this.shelf.glow, false);
    }
}
TurboOsakaTown.STREET = { from: 0.648, to: 1.012 };
TurboOsakaTown.PLACES = { castle: { x: -741, z: 246, radius: 66 }, viewA: { x: -688, z: 118, radius: 30 }, viewB: { x: -712, z: 170, radius: 34 }, tower: { x: -962, z: 158, radius: 24 }, viewC: { x: -674, z: 74, radius: 36 }, viewD: { x: -666, z: 212, radius: 34 }, viewE: { x: -938, z: 204, radius: 22 }, viewF: { x: -790, z: 180, radius: 26 }, sky: { x: -836, z: 34, radius: 36 } };
TurboOsakaTown.NEON_ROW = 456;
TurboOsakaTown.LAMP_EVERY = 12;
