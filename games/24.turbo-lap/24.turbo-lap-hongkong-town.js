"use strict";
class TurboHongKongFacades extends TurboNightFacades {
    cells(c) {
        const skin = TurboHongKongFacades.SKIN, cells = super.cells(c);
        cells[skin.pinkTower] = () => this.tower(c, ["#E3B9AE", "#CFA197"], "#F3E9DF");
        cells[skin.creamTower] = () => this.tower(c, ["#D9D6BE", "#BFC4AE"], "#8FB0A2");
        cells[skin.bayTower] = () => this.bays(c);
        cells[skin.tenement] = () => { c.fillStyle = "#B9B09E"; c.fillRect(0, 0, 512, 512); this.stains(c, 60, 0.1); this.floors(c, null, (x, y, column, row) => this.tenementWindow(c, x, y, column + row)); };
        cells[skin.monster] = () => { c.fillStyle = "#A9A48F"; c.fillRect(0, 0, 512, 512); [0, 1, 2, 3].forEach(k => { c.fillStyle = ["#C98B6B", "#8FA99A", "#C7B06C", "#9DA7B5"][k]; c.fillRect(k * 128, 0, 128, 512); }); this.stains(c, 70, 0.12); this.floors(c, null, (x, y, column, row) => this.cage(c, x, y, column + row * 3)); };
        cells[skin.towerSide] = () => { this.tiles(c, "#CFC6B8", "#BBB2A4", 32, 16); this.stains(c, 40, 0.08); c.strokeStyle = "#8E8A80"; c.lineWidth = 6; [150, 168, 360].forEach(x => { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 512); c.stroke(); }); for (let row = 0; row < 4; row++)
            [70, 250, 430].forEach(x => { this.pane(c, x - 22, row * 128 + 44, 44, 46, 0); this.frame(c, x - 22, row * 128 + 44, 44, 46, "#D9D9D2"); }); };
        cells[skin.concrete] = () => { c.fillStyle = "#A7A39A"; c.fillRect(0, 0, 512, 512); this.stains(c, 60, 0.1); this.floors(c, null, (x, y) => { this.pane(c, x + 6, y + 30, 116, 60, 0.4); this.mullions(c, x + 6, y + 30, 116, 60, 4, "#6A6E70"); }); };
        return cells;
    }
    cooler(c, x, y) { c.fillStyle = "#DADBD4"; c.fillRect(x, y, 26, 18); c.fillStyle = "#7C8184"; c.beginPath(); c.arc(x + 10, y + 9, 7, 0, 7); c.fill(); c.fillStyle = "rgba(40,36,30,0.3)"; c.fillRect(x + 4, y + 18, 3, 20); }
    tower(c, [light, dark], trim) {
        this.tiles(c, light, dark, 16, 16);
        this.stains(c, 34, 0.06);
        this.floors(c, null, (x, y, column) => {
            const wide = column % 2 ? 52 : 82, left = x + (column % 2 ? 14 : 22);
            this.pane(c, left, y + 34, wide, 62, 0.25);
            this.frame(c, left, y + 34, wide, 62, "#E9ECEA");
            this.mullions(c, left, y + 34, wide, 62, column % 2 ? 2 : 3, "#DDE1DF");
            if (column % 2)
                this.cooler(c, x + 82, y + 72);
            this.shade(c, left, y + 98, wide, 5);
        });
        c.fillStyle = trim;
        [0, 252].forEach(x => c.fillRect(x, 0, 8, 512));
        c.fillStyle = "rgba(60,50,44,0.25)";
        for (let y = 124; y < 512; y += 128)
            c.fillRect(0, y, 512, 4);
    }
    bays(c) {
        this.floors(c, "#DAD7CF", (x, y, column) => { this.pane(c, x + 12, y + 26, 96, 72, 0.2); this.frame(c, x + 12, y + 26, 96, 72, "#4F5C5E"); this.mullions(c, x + 12, y + 26, 96, 72, 3, "#4F5C5E"); c.fillStyle = "#EFEDE6"; c.fillRect(x + 6, y + 98, 108, 10); this.shade(c, x + 6, y + 108, 108, 6); if (column % 2)
            this.cooler(c, x + 92, y + 104); });
    }
    tenementWindow(c, x, y, order) {
        this.pane(c, x + 8, y + 24, 112, 72, 0.35);
        this.frame(c, x + 8, y + 24, 112, 72, ["#5E7F72", "#7E6A52", "#6C7680"][order % 3]);
        this.mullions(c, x + 8, y + 24, 112, 72, 4, "#6D7A74");
        c.fillStyle = "#8E8778";
        c.fillRect(x, y + 102, 128, 8);
        this.shade(c, x, y + 110, 128, 6);
        if (order % 2)
            this.cooler(c, x + 12, y + 80);
    }
    cage(c, x, y, order) {
        this.pane(c, x + 8, y + 22, 74, 68, 0.3);
        this.frame(c, x + 8, y + 22, 74, 68, "#7D8583");
        this.mullions(c, x + 8, y + 22, 74, 68, 3, "#7D8583");
        this.pane(c, x + 92, y + 34, 28, 40, 0);
        this.cooler(c, x + 92, y + 84);
        if (order % 3 === 0)
            for (let k = 0; k < 5; k++) {
                c.fillStyle = TurboHongKongFacades.LAUNDRY[(order + k) % 6];
                c.fillRect(x + 10 + k * 14, y + 84, 11, 24);
            }
        c.fillStyle = "#77725F";
        c.fillRect(x, y + 116, 128, 7);
    }
}
TurboHongKongFacades.SKIN = { pinkTower: 4, creamTower: 5, tenement: 6, monster: 7, bayTower: 10, towerSide: 11, concrete: 12 };
TurboHongKongFacades.LAUNDRY = ["#D98C8C", "#8CB0D9", "#E8E4D8", "#D9C27A", "#8FC2A2", "#B79AD0"];
class TurboHongKongSigns extends TurboCitySigns {
    shops() {
        return this.atlas(2048, 512, 0.75, 8, TurboHongKongSigns.SHOPS, (c, name, k) => {
            const color = TurboHongKongSigns.COLORS[(k * 3) % 8], inside = c.createLinearGradient(0, 70, 0, 250);
            c.fillStyle = "#17171E";
            c.fillRect(0, 0, 256, 256);
            inside.addColorStop(0, "#FFF8DC");
            inside.addColorStop(0.45, k % 3 ? "#F0C682" : "#D5EAF2");
            inside.addColorStop(1, "#6E4A30");
            c.fillStyle = inside;
            c.fillRect(8, 74, 240, 174);
            for (let shelf = 0; shelf < 3; shelf++) {
                const y = 124 + shelf * 38;
                c.fillStyle = "#5C4433";
                c.fillRect(10, y, 156, 4);
                for (let x = 14; x < 156; x += TurboRandom.between(9, 17)) {
                    c.fillStyle = TurboTokyoSigns.GOODS[(Math.random() * 7) | 0];
                    const tall = TurboRandom.between(10, 26);
                    c.fillRect(x, y - tall, 8, tall);
                }
            }
            if (k % 8 === 5)
                for (let x = 20; x < 160; x += 22) {
                    c.fillStyle = "#A8431F";
                    c.beginPath();
                    c.ellipse(x, 106, 8, 18, 0, 0, 7);
                    c.fill();
                }
            c.fillStyle = "#4A4038";
            c.fillRect(170, 70, 5, 180);
            c.fillRect(240, 70, 8, 180);
            c.fillStyle = "rgba(60,38,28,0.75)";
            c.beginPath();
            c.arc(206, 158, 11, 0, 7);
            c.fill();
            c.fillRect(192, 170, 28, 78);
            c.fillStyle = k % 2 ? color : "#F9F1DA";
            c.fillRect(0, 4, 256, 64);
            c.strokeStyle = k % 2 ? "#FFFFFF" : color;
            c.lineWidth = 5;
            c.strokeRect(5, 9, 246, 54);
            c.fillStyle = k % 2 ? "#1C1220" : "#C22A2A";
            c.font = "bold 46px " + TurboHongKongSigns.FONT;
            c.fillText(name, 128, 39);
            c.fillStyle = "rgba(10,8,14,0.5)";
            c.fillRect(0, 68, 256, 7);
        });
    }
    boards() {
        return this.atlas(1536, 768, 0.67, 8, TurboHongKongSigns.BOARDS, (c, name, k, w, h) => {
            const color = TurboHongKongSigns.COLORS[k % 8], other = TurboHongKongSigns.COLORS[(k + 3) % 8], letters = [...name], gap = Math.min(116, (h - 60) / letters.length), glow = (paint, width, draw) => { c.save(); c.lineJoin = "round"; c.strokeStyle = paint; c.shadowColor = paint; c.shadowBlur = 22; c.lineWidth = width; draw(); draw(); c.restore(); };
            c.fillStyle = k % 3 === 0 ? "#5A0E18" : k % 3 === 1 ? "#0C2430" : "#1A1028";
            c.fillRect(0, 0, w, h);
            glow(other, 6, () => c.strokeRect(12, 12, w - 24, h - 24));
            c.font = "bold " + Math.round(gap * 0.88) + "px " + TurboHongKongSigns.FONT;
            letters.forEach((letter, i) => { const y = h / 2 + (i - (letters.length - 1) / 2) * gap; glow(color, 9, () => c.strokeText(letter, w / 2, y)); c.fillStyle = "#FFFFFF"; c.fillText(letter, w / 2, y); });
        });
    }
    screens() {
        return this.atlas(1024, 512, 0.75, 2, ["香港", "TURBO LAP", "維多利亞港", "點心"], (c, name, k, w, h) => {
            const [from, to] = [["#FF4F6E", "#5A1E8C"], ["#0A2A6E", "#19C7D8"], ["#101A4C", "#FF8A4C"], ["#FFC23A", "#E2452E"]][k], sky = c.createLinearGradient(0, 0, w, h);
            sky.addColorStop(0, from);
            sky.addColorStop(1, to);
            c.fillStyle = sky;
            c.fillRect(0, 0, w, h);
            c.fillStyle = "rgba(255,255,255,0.25)";
            for (let x = 0; x < w; x += 26)
                c.fillRect(x, h - TurboRandom.between(20, 110), 20, 120);
            c.fillStyle = "#FFFFFF";
            c.font = "bold " + Math.min(120, w * 0.8 / name.length * 1.1) + "px " + TurboHongKongSigns.FONT;
            c.fillText(name, w / 2, h * 0.45);
        });
    }
}
TurboHongKongSigns.FONT = "\"Microsoft JhengHei\", \"Noto Sans TC\", \"Noto Sans CJK TC\", \"Malgun Gothic\", sans-serif";
TurboHongKongSigns.SHOPS = ["茶餐廳", "藥房", "麵包", "粥麵", "涼茶", "燒臘", "海味", "書局", "眼鏡", "花店", "糖水", "便利店", "鐘錶", "冰室", "文具", "水果"];
TurboHongKongSigns.BOARDS = ["茶餐廳", "大藥房", "海鮮酒家", "麵家", "涼茶舖", "燒臘飯店", "珠寶金行", "中醫診所", "眼鏡公司", "鐘錶行", "糖水甜品", "書局", "相機電器", "冰室", "洋服", "點心"];
TurboHongKongSigns.COLORS = ["#FF3B4E", "#FFC23A", "#2FD6C8", "#FF6BC1", "#4F9BFF", "#7BEA5A", "#FF8A2C", "#C58BFF"];
class TurboHongKongNeon extends TurboNeonPictures {
    constructor() {
        super(...arguments);
        this.boards = TurboHongKongNeon.STREET;
    }
}
TurboHongKongNeon.STREET = [
    ["海鮮酒家", "SEAFOOD", "#FF3B4E", "#FFD84A"], ["茶餐廳", "CAFE", "#24E0C8", "#FF6BC1"], ["大藥房", "PHARMACY", "#54E86A", "#FFFFFF"], ["珠寶金行", "JEWELLERY", "#FFC23A", "#FF4C4C"],
    ["點心皇", "DIM SUM", "#FF8A2C", "#FFF1C2"], ["旺角", "MONG KOK", "#4F9BFF", "#FF5FB2"], ["香港", "HONG KONG", "#FF3B7C", "#FFE45E"], ["麵家", "NOODLES", "#FF4A2A", "#FFFFFF"],
    ["戲院", "CINEMA", "#C58BFF", "#FFD1F2"], ["電器廣場", "ELECTRONICS", "#3CC8FF", "#7CFF9A"], ["大酒樓", "RESTAURANT", "#FF5C3C", "#FFD84A"], ["TURBO LAP", "HONG KONG NIGHT", "#2F9BFF", "#FFFFFF"],
    ["甜品", "DESSERT", "#FF7FC8", "#FFF3D6"], ["鐘錶", "WATCHES", "#FFE07A", "#5AC8FF"], ["金龍", "GOLDEN DRAGON", "#FFB52C", "#FF3B3B"], ["書城", "BOOKS", "#8CFF6A", "#6FD6FF"]
];
class TurboNightRodModel extends TurboRodModel {
    take(matrix) {
        const geometry = super.take(), { position, normal, color } = geometry.attributes, { AMBIENT, GLOWS } = TurboNightRodModel, glow = GLOWS[Math.floor(Math.random() * 4)];
        for (let k = 0; k < normal.count; k++) {
            const face = 0.62 + 0.3 * Math.max(0, normal.getZ(k)) + 0.14 * Math.abs(normal.getX(k)) + 0.1 * Math.max(0, normal.getY(k)), near = Math.exp(-Math.max(0, position.getY(k)) / 9) * (0.55 + 0.45 * Math.max(0, normal.getZ(k)));
            const [r, g, b] = AMBIENT.map((value, n) => face * value + glow[n] * near * 0.72);
            color.setXYZ(k, color.getX(k) * r, color.getY(k) * g, color.getZ(k) * b);
        }
        return matrix ? geometry.applyMatrix4(matrix) : geometry;
    }
}
TurboNightRodModel.AMBIENT = [0.17, 0.17, 0.25];
TurboNightRodModel.GLOWS = [[1.0, 0.5, 0.5], [0.95, 0.66, 0.36], [0.45, 0.66, 0.95], [0.9, 0.42, 0.8]];
class TurboHongKongTenement extends TurboCityBuilding {
    constructor() {
        super(...arguments);
        this.widths = [9, 14];
        this.heights = [20, 34];
        this.depth = [14, 18];
        this.arcade = 2.8;
    }
    shape(lot, stand, order) {
        const { facade, model: m } = this.kit, { w, d } = lot, G = TurboTokyoBuilding.GROUND_M, floors = this.floorCount(lot.h), H = floors * 3.3, front = d / 2, S = TurboHongKongFacades.SKIN, wall = this.pick([0xB9C4B4, 0xD2B99A, 0xC4B7B0, 0xA9BBC4, 0xD8CBA6]), hand = order % 2 ? 1 : -1;
        facade.block(w, H, d, 0, G, 0, order % 3 ? S.tenement : S.monster, S.towerSide, this.pick([0xFFFFFF, 0xFFE9D6, 0xE0F0EA, 0xFFF4D0]));
        this.base(lot, wall);
        for (let k = 0; k <= floors; k++) {
            const y = G + k * 3.3;
            m.slab(w + 0.12, 0.28, 0.7, 0, y - 0.14, front + 0.3, wall);
            if (k === floors)
                break;
            if ((k + order) % 3) {
                m.box(w * 0.46, 0.14, 1.1, -hand * w * 0.24, y + 0.02, front + 0.55, wall);
                m.slab(w * 0.46, 0.85, 0.09, -hand * w * 0.24, y + 0.1, front + 1.06, this.pick([0x6F8F84, 0x9A8468, 0x7F8C99]));
            }
            for (let n = 0; n < 2; n++)
                if ((k * 3 + n + order) % 4)
                    this.coolers(hand * w * (0.12 + n * 0.2), y + 0.12, front + 0.1, true);
            if ((k + order) % 2)
                this.sign(hand * (w / 2 - 0.35), y + 0.2, front + 0.35, 1.25, 3, order * 5 + k * 3, stand);
        }
        m.box(w, 0.14, 2.1, 0, G - 0.55, front + 1, this.pick([0x3E7A68, 0xA8453A, 0x3F6A9A]));
        this.banner(0, G + 0.35, front + 0.75, Math.min(w - 1, 6.4), Math.min(w - 1, 6.4) / 2, order * 7, stand);
        this.roofTop(w, d, G + H, false);
        m.slab(w * 0.4, 2.6, d * 0.3, -w * 0.2, G + H, d * 0.12, 0x7F8C8A);
        m.slab(w * 0.44, 0.14, d * 0.34, -w * 0.2, G + H + 2.6, d * 0.12, 0x4F6F78);
        m.rod([w * 0.1, G + H, 0], [w * 0.1, G + H + 5, 0], 0.06, 0x9A9FA2, 3);
    }
}
class TurboHongKongTower extends TurboCityBuilding {
    constructor() {
        super(...arguments);
        this.widths = [12, 18];
        this.heights = [48, 105];
    }
    shape(lot, stand, order) {
        const { facade, model: m } = this.kit, { w, d } = lot, G = TurboTokyoBuilding.GROUND_M, floors = this.floorCount(lot.h), H = floors * 3.3, S = TurboHongKongFacades.SKIN, podium = 6.6, front = d / 2 - 1.2, skins = [S.pinkTower, S.bayTower, S.creamTower], wall = [0xD9AFA4, 0xDAD7CF, 0xC9CCB4][order % 3], low = Math.min(floors, TurboHongKongTower.DETAIL_FLOORS), wing = w * 0.31;
        facade.block(w, podium, d, 0, G, 0, S.concrete, S.towerSide, 0xFFFFFF);
        this.base(lot, 0x7A7672);
        facade.block(w * 0.94, H - podium, d - 3.4, 0, G + podium, -0.5, skins[order % 3], S.towerSide, 0xFFFFFF);
        [-1, 1].forEach(side => { facade.block(wing, H - podium, 1.6, side * wing, G + podium, front - 0.6, skins[order % 3], S.towerSide, 0xFFFFFF); m.slab(0.35, H - podium, 0.35, side * (wing * 1.5), G + podium, front + 0.2, wall); m.slab(0.35, H - podium, 0.35, side * wing * 0.5, G + podium, front + 0.2, wall); });
        for (let k = 2; k < low; k++)
            [-1, 1].forEach(side => { m.slab(wing + 0.3, 0.2, 0.7, side * wing, G + k * 3.3 - 0.1, front + 0.4, wall); if ((k * 3 + order + side) % 3)
                this.coolers(side * wing + ((k + order) % 2 ? 0.9 : -0.9), G + k * 3.3 + 0.12, front + 0.24, false); });
        m.slab(w + 0.5, 0.9, d + 0.5, 0, G + podium - 0.3, 0, 0x9B958C);
        this.banner(0, G + 1, d / 2, Math.min(w - 2, 9), Math.min(w - 2, 9) / 2, order * 5 + 2, stand);
        this.sign((order % 2 ? 1 : -1) * (w / 2 - 0.5), G + 0.6, d / 2, 1.7, 5.4, order * 3 + 1, stand);
        m.slab(w * 0.96, 1.2, d - 3, 0, G + H - 0.2, -0.5, wall);
        m.slab(w * 0.4, 5, d * 0.4, 0, G + H, -0.5, 0x8F8B84);
        m.slab(w * 0.2, 2, d * 0.2, 0, G + H + 5, -0.5, 0x8F8B84);
    }
}
TurboHongKongTower.DETAIL_FLOORS = 9;
class TurboHongKongMonster extends TurboCityBuilding {
    constructor() {
        super(...arguments);
        this.widths = [20, 28];
        this.heights = [42, 60];
        this.arcade = 2.4;
    }
    shape(lot, stand, order) {
        const { facade, model: m } = this.kit, { w, d } = lot, G = TurboTokyoBuilding.GROUND_M, floors = this.floorCount(lot.h), H = floors * 3.3, front = d / 2, S = TurboHongKongFacades.SKIN, bays = Math.round(w / 4), trims = [0xC98B6B, 0x8FA99A, 0xC7B06C, 0x9DA7B5];
        facade.block(w, H, d, 0, G, 0, S.monster, S.towerSide, 0xFFFFFF);
        this.base(lot, 0x8F8878);
        for (let n = 0; n <= bays; n++)
            m.slab(0.4, H, 0.6, -w / 2 + 0.2 + n * (w - 0.4) / bays, G, front + 0.25, trims[n % 4]);
        for (let k = 0; k < floors; k++) {
            m.slab(w, 0.22, 0.55, 0, G + k * 3.3 - 0.1, front + 0.22, 0xA39D8A);
            if (k < 11)
                for (let n = 0; n < bays; n++)
                    if ((k * 5 + n * 3 + order) % 4 === 0)
                        this.coolers(-w / 2 + (n + 0.5) * w / bays, G + k * 3.3 + 0.15, front + 0.1, true);
        }
        [-1, 1].forEach((side, n) => { this.banner(side * w * 0.26, G + 0.7, front + 0.3, 7.6, 3.8, order * 5 + n * 9, stand); this.sign(side * (w / 2 - 0.6), G + 4.4, front + 0.3, 1.8, 6, order * 3 + n * 7, stand); });
        m.box(w, 0.15, 2.3, 0, G - 0.5, front + 1.1, 0x4E6E74);
        this.roofTop(w, d, G + H, true);
        if (order % 2)
            this.billboard(w, d, G + H, order, stand);
    }
}
class TurboHongKongTown extends TurboCityTown {
    constructor(kit, line, shelf, group) {
        super(kit, line, shelf, group, new TurboNightFacadeModel(kit.three), new TurboNightRodModel(kit.three, kit.mergeGeometries), false);
        this.area = [-1650, 1650, -1400, 1500];
        this.behindStep = 26;
    }
    builders() {
        const kit = this.made, old = new TurboHongKongTenement(kit), tower = new TurboHongKongTower(kit), monster = new TurboHongKongMonster(kit), office = new TurboOfficeBuilding(kit), glass = new TurboGlassBuilding(kit), S = TurboHongKongFacades.SKIN, C = TurboTokyoFacades.CELL;
        const homes = new TurboCityBackBuilding(kit, [[S.pinkTower, S.towerSide], [S.monster, S.towerSide], [S.bayTower, S.towerSide], [S.creamTower, S.towerSide], [S.tenement, S.towerSide], [C.office, C.office]], [14, 22], [32, 95]), core = new TurboCityBackBuilding(kit, [[C.blueGlass, C.blueGlass], [S.bayTower, S.towerSide], [C.darkGlass, C.darkGlass], [C.office, C.office], [S.creamTower, S.towerSide]], [16, 24], [55, 165]), hill = new TurboCityBackBuilding(kit, [[S.pinkTower, S.towerSide], [S.creamTower, S.towerSide], [S.bayTower, S.towerSide]], [13, 19], [30, 85]);
        return { street: [[old, monster, old, tower, old, old, office, monster, old, tower], [old, tower, old, old, tower], [glass, office, glass, tower, office, glass], [old, tower, old, office]], behind: [[homes], [hill], [core], [hill]] };
    }
    adorn(lot, stand, order) {
        if (!lot.front || lot.district === TurboHongKongTown.DISTRICT.slope || lot.district === TurboHongKongTown.DISTRICT.central && order % 2)
            return;
        const { out, low, high } = TurboHongKongTown.HANG, x = (order % 2 ? 1 : -1) * lot.w * 0.24, wide = TurboRandom.between(4.2, out), y = order % 3 === 2 ? high : low + (order % 3) * 3.4;
        this.blade(x, y, lot.d / 2 + wide / 2 + 0.5, wide, wide / 2, order * 5, stand);
        if (lot.h > 30 && order % 2)
            this.blade(-x, y + 4.6, lot.d / 2 + 2.4, 3.6, 1.8, order * 7 + 3, stand);
    }
    blade(x, y, z, wide, tall, cell, stand) {
        const { three, banners, model } = this.made;
        [-1, 1].forEach(side => banners.add(new three.PlaneGeometry(wide, tall).rotateY(side * Math.PI / 2).translate(x + side * 0.2, y + tall / 2, z), cell % 16, 1, stand));
        model.box(0.34, tall + 0.2, wide + 0.2, x, y - 0.1, z, 0x33343E);
        model.rod([x, y + tall + 0.9, z - wide / 2 - 0.4], [x, y + tall, z + wide * 0.35], 0.05, 0x9A9FA6, 3);
        model.box(0.12, 0.12, wide, x, y + tall + 0.1, z, 0x9A9FA6);
    }
}
TurboHongKongTown.DISTRICT = { kowloon: 0, escalator: 1, central: 2, slope: 3 };
TurboHongKongTown.HANG = { out: 5.4, low: 7.6, high: 15 };
class TurboHongKongTownMaterials {
    constructor(three, tex) {
        this.three = three;
        this.tex = tex;
    }
    make() {
        const lit = (params) => new this.three.MeshBasicMaterial(params), once = (make) => this.tex.uploadedOnce(make), signs = new TurboHongKongSigns(this.tex), S = TurboHongKongFacades.SKIN, C = TurboTokyoFacades.CELL;
        const far = (cell, roof) => { const picture = once(() => new TurboHongKongFacades(this.tex).tile(cell)); return this.tex.unlitWhenFar(this.tex.facadeMaterial({ map: picture, emissiveMap: picture, emissive: 0xFFFFFF, emissiveIntensity: 0.9, roughness: 0.8 }, TurboFacadeModel.MODULE_M, roof)); };
        return {
            walls: lit({ map: once(() => new TurboHongKongFacades(this.tex, TurboHongKongTownMaterials.WALL_PX).picture()), vertexColors: true }), details: lit({ vertexColors: true }), shops: lit({ map: once(() => signs.shops()) }), boards: lit({ map: once(() => signs.boards()) }), banners: lit({ map: once(() => new TurboHongKongNeon(this.tex).picture()) }), screens: lit({ map: once(() => signs.screens()) }),
            farHomes: far(S.pinkTower, 0x2C2B30), farMonster: far(S.monster, 0x2A2A2C), farGlass: far(C.blueGlass, 0x20262E), farOffice: far(C.office, 0x26282E)
        };
    }
}
TurboHongKongTownMaterials.WALL_PX = 1280;
