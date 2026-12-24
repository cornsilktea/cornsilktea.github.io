"use strict";
class TurboSeoulFacades extends TurboTokyoFacades {
    cells(c) {
        const skin = TurboSeoulFacades.SKIN, cells = super.cells(c);
        cells[skin.apartment] = () => this.apartment(c, "#ECEDEA", "#C9D3DA");
        cells[skin.beigeApartment] = () => this.apartment(c, "#E6DCCB", "#B98F6B");
        cells[skin.shopTile] = () => { this.tiles(c, "#D5D2C8", "#C6C2B6", 32, 16); this.floors(c, null, (x, y, column, row) => this.shopWindow(c, x, y, column, row, "#5A6066")); };
        cells[skin.shopMetal] = () => { c.fillStyle = "#6E767D"; c.fillRect(0, 0, 512, 512); c.fillStyle = "rgba(20,24,28,0.4)"; for (let x = 0; x < 512; x += 64)
            c.fillRect(x, 0, 2, 512); this.stains(c, 24, 0.07); this.floors(c, null, (x, y, column, row) => this.shopWindow(c, x, y, column, row, "#D9DDDF")); };
        cells[skin.villa] = () => { this.tiles(c, "#A5563F", "#8F4634", 26, 11); this.floors(c, null, (x, y, column) => this.villaWindow(c, x, y, column)); };
        cells[skin.apartmentSide] = () => this.apartmentSide(c);
        cells[skin.granite] = () => { this.tiles(c, "#CFC9BD", "#BDB6A8", 64, 32); this.floors(c, null, (x, y, column, row) => { this.pane(c, x + 12, y + 24, 104, 74, 0.45); this.frame(c, x + 12, y + 24, 104, 74, "#474C50"); this.mullions(c, x + 12, y + 24, 104, 74, 3, "#474C50"); this.sheet(c, x + 12, y + 24, 104, column, row); this.shade(c, x + 8, y + 100, 112, 5); }); };
        return cells;
    }
    apartment(c, wall, accent) {
        this.floors(c, wall, (x, y, column) => {
            const living = column % 2 === 0, left = x + (living ? 4 : 18), wide = living ? 116 : 84, top = y + (living ? 22 : 34), tall = living ? 78 : 62;
            this.pane(c, left, top, wide, tall, 0);
            const drawn = Math.random();
            if (drawn < 0.6) {
                c.globalAlpha = 0.55;
                c.fillStyle = TurboTokyoFacades.CURTAINS[(Math.random() * 5) | 0];
                c.fillRect(left + (drawn < 0.3 ? 0 : wide * 0.6), top, wide * 0.4, tall);
                c.globalAlpha = 1;
            }
            this.frame(c, left, top, wide, tall, "#F8F9F8");
            this.mullions(c, left, top, wide, tall, living ? 4 : 2, "#F2F4F4");
            c.fillStyle = "#F2F4F4";
            c.fillRect(left, top + tall * 0.68, wide, 4);
            if (living) {
                c.fillStyle = accent;
                c.globalAlpha = 0.55;
                c.fillRect(x + 2, y + 104, 120, 16);
                c.globalAlpha = 1;
            }
            this.shade(c, left - 4, top + tall + 2, wide + 8, 4);
        });
        c.fillStyle = "rgba(60,64,70,0.22)";
        for (let y = 124; y < 512; y += 128)
            c.fillRect(0, y, 512, 4);
        [126, 254, 382, 510].forEach(x => c.fillRect(x, 0, 3, 512));
    }
    shopWindow(c, x, y, column, row, frame) {
        this.pane(c, x + 5, y + 16, 118, 80, 0.4);
        this.frame(c, x + 5, y + 16, 118, 80, frame);
        this.mullions(c, x + 5, y + 16, 118, 80, 2, frame);
        c.fillStyle = frame;
        c.fillRect(x + 5, y + 40, 118, 4);
        this.sheet(c, x + 5, y + 16, 118, column, row);
    }
    sheet(c, x, y, wide, column, row) {
        if ((column + row * 3) % 4 === 3)
            return;
        const color = TurboSeoulFacades.SHEETS[(column * 2 + row * 5) % 6];
        c.globalAlpha = 0.85;
        c.fillStyle = color;
        c.fillRect(x + 3, y + 46, wide - 6, 24);
        c.fillStyle = "#FFFFFF";
        c.font = "bold 20px " + TurboSeoulSigns.FONT;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(TurboSeoulSigns.WINDOWS[(column + row * 4) % 16], x + wide / 2, y + 59);
        c.globalAlpha = 1;
    }
    villaWindow(c, x, y, column) {
        const wide = column % 3 === 1 ? 54 : 92, left = x + (128 - wide) / 2;
        this.pane(c, left, y + 26, wide, 70, 0.35);
        this.frame(c, left, y + 26, wide, 70, "#F0EEE8");
        this.mullions(c, left, y + 26, wide, 70, 2, "#F0EEE8");
        c.fillStyle = "#D8D0C2";
        c.fillRect(left - 6, y + 98, wide + 12, 7);
        this.shade(c, left - 6, y + 105, wide + 12, 4);
        if (column % 2) {
            c.fillStyle = "rgba(225,228,228,0.85)";
            for (let bar = 6; bar < wide; bar += 9)
                c.fillRect(left + bar, y + 60, 2, 36);
            c.fillRect(left, y + 60, wide, 3);
        }
    }
    apartmentSide(c) {
        c.fillStyle = "#E7E7E2";
        c.fillRect(0, 0, 512, 512);
        this.stains(c, 34, 0.05);
        c.fillStyle = "rgba(170,184,194,0.6)";
        c.fillRect(196, 0, 120, 512);
        c.fillStyle = "rgba(70,74,78,0.22)";
        for (let y = 124; y < 512; y += 128)
            c.fillRect(0, y, 512, 4);
        for (let row = 0; row < 4; row++) {
            this.pane(c, 236, row * 128 + 40, 40, 48, 0);
            this.frame(c, 236, row * 128 + 40, 40, 48, "#F4F4F2");
        }
    }
}
TurboSeoulFacades.SKIN = { apartment: 4, beigeApartment: 5, shopTile: 6, villa: 7, shopMetal: 10, apartmentSide: 11, granite: 12 };
TurboSeoulFacades.SHEETS = ["#D8453B", "#2C6FB5", "#F0B429", "#3A9A5B", "#E87BA4", "#6A4BA3"];
class TurboSeoulSigns extends TurboCitySigns {
    shops() { return this.atlas(2048, 512, 0.75, 8, TurboSeoulSigns.SHOPS, (c, name, k) => this.shopFront(c, name, k)); }
    shopFront(c, name, k) {
        const color = TurboSeoulSigns.COLORS[(k * 5 + 1) % 8], yellow = color === "#F2B01E", inside = c.createLinearGradient(0, 70, 0, 250);
        c.fillStyle = "#3A3E42";
        c.fillRect(0, 0, 256, 256);
        inside.addColorStop(0, "#FFF6DE");
        inside.addColorStop(0.5, "#E3C79A");
        inside.addColorStop(1, "#7F6448");
        c.fillStyle = inside;
        c.fillRect(8, 74, 240, 174);
        for (let shelf = 0; shelf < 3; shelf++) {
            const y = 126 + shelf * 38;
            c.fillStyle = "#6F5B48";
            c.fillRect(10, y, 150, 4);
            for (let x = 14; x < 152; x += TurboRandom.between(10, 18)) {
                c.fillStyle = TurboTokyoSigns.GOODS[(Math.random() * 7) | 0];
                const tall = TurboRandom.between(10, 26);
                c.fillRect(x, y - tall, 9, tall);
            }
        }
        c.fillStyle = "rgba(170,205,220,0.5)";
        c.fillRect(172, 84, 68, 164);
        c.fillStyle = "#C9CED2";
        [168, 204, 238].forEach(x => c.fillRect(x, 74, 5, 176));
        c.fillStyle = color;
        c.fillRect(176, 146, 26, 14);
        c.fillRect(212, 146, 24, 14);
        c.fillStyle = "rgba(255,255,255,0.2)";
        c.beginPath();
        c.moveTo(34, 74);
        c.lineTo(104, 74);
        c.lineTo(46, 248);
        c.lineTo(8, 248);
        c.lineTo(8, 140);
        c.fill();
        c.fillStyle = "#C9CED2";
        [6, 86].forEach(x => c.fillRect(x, 72, 5, 178));
        c.fillRect(6, 244, 244, 8);
        c.fillStyle = color;
        c.fillRect(0, 6, 256, 60);
        c.fillStyle = "rgba(255,255,255,0.18)";
        c.fillRect(0, 6, 256, 8);
        c.fillStyle = yellow ? "#2A2320" : "#FFFFFF";
        c.font = "bold " + (name.length > 2 ? 42 : 48) + "px " + TurboSeoulSigns.FONT;
        c.fillText(name, 142, 38);
        c.beginPath();
        c.arc(42, 37, 17, 0, 7);
        c.fill();
        c.fillStyle = color;
        c.beginPath();
        c.arc(42, 37, 9, 0, 7);
        c.fill();
        if (k % 3 === 0)
            for (let stripe = 0; stripe < 12; stripe++) {
                c.fillStyle = stripe % 2 ? "#FFFFFF" : color;
                c.fillRect(stripe * 21.4, 68, 21.4, 24);
            }
        c.fillStyle = "rgba(20,20,22,0.35)";
        c.fillRect(0, k % 3 === 0 ? 92 : 66, 256, 9);
    }
    boards() {
        return this.atlas(1536, 768, 0.6, 8, TurboSeoulSigns.BOARDS, (c, name, k, w, h) => {
            const pale = k % 3 === 1, color = TurboSeoulSigns.COLORS[(k * 3) % 8], letters = [...name], gap = Math.min(120, (h - 90) / letters.length);
            c.fillStyle = pale ? "#F9F7F0" : color;
            c.fillRect(0, 0, w, h);
            c.fillStyle = pale ? color : "rgba(255,255,255,0.9)";
            c.fillRect(0, 0, w, 46);
            c.fillRect(0, h - 16, w, 16);
            c.fillStyle = pale ? color : color === "#F2B01E" ? "#2A2320" : "#FFFFFF";
            c.font = "bold " + Math.round(gap * 0.9) + "px " + TurboSeoulSigns.FONT;
            letters.forEach((letter, i) => c.fillText(letter, w / 2, (h + 30) / 2 + (i - (letters.length - 1) / 2) * gap));
        });
    }
    banners() {
        return this.atlas(1792, 384, 0.75, 4, TurboSeoulSigns.BANNERS, (c, name, k, w, h) => {
            const home = k > 12, pale = home || k % 3 === 2, color = TurboSeoulSigns.COLORS[(k * 3 + 1) % 8];
            c.fillStyle = home ? "#EDEDE8" : pale ? "#FBFAF5" : color;
            c.fillRect(0, 0, w, h);
            if (!home) {
                c.fillStyle = pale ? color : "rgba(255,255,255,0.9)";
                c.fillRect(0, 0, 58, h);
                c.fillStyle = pale ? "#FFFFFF" : color;
                c.beginPath();
                c.arc(29, h / 2, 16, 0, 7);
                c.fill();
            }
            c.fillStyle = home ? "#2B4C7E" : pale ? color : color === "#F2B01E" ? "#2A2320" : "#FFFFFF";
            c.font = "bold " + Math.min(74, (w - 90) / name.length * 1.08) + "px " + TurboSeoulSigns.FONT;
            c.fillText(name, home ? w / 2 : w / 2 + 28, h / 2 + 3);
        });
    }
    screens() {
        return this.atlas(1024, 512, 0.75, 2, ["서울의 봄", "한강 불꽃축제", "TURBO LAP", "맛있는 우유"], (c, name, k, w, h) => {
            const [from, to] = [["#F48FB1", "#FFE3EC"], ["#14245C", "#5A3A96"], ["#0C1B3E", "#D97B4F"], ["#5FB6E8", "#EAF7FF"]][k], sky = c.createLinearGradient(0, 0, w, h);
            sky.addColorStop(0, from);
            sky.addColorStop(1, to);
            c.fillStyle = sky;
            c.fillRect(0, 0, w, h);
            for (let n = 0; n < 16; n++) {
                c.fillStyle = k === 1 ? TurboSeoulSigns.COLORS[n % 8] : "rgba(255,255,255,0.35)";
                c.beginPath();
                c.arc(Math.random() * w, Math.random() * h, TurboRandom.between(6, 30), 0, 7);
                c.fill();
            }
            c.lineWidth = 12;
            c.strokeStyle = "rgba(20,24,44,0.55)";
            c.fillStyle = "#FFFFFF";
            c.font = "bold " + Math.min(110, w * 0.86 / name.length * 1.15) + "px " + TurboSeoulSigns.FONT;
            c.strokeText(name, w / 2, h / 2);
            c.fillText(name, w / 2, h / 2);
        });
    }
}
TurboSeoulSigns.FONT = "\"Nanum Gothic\", \"Malgun Gothic\", sans-serif";
TurboSeoulSigns.WINDOWS = ["치과", "미용실", "영어학원", "요가", "부동산", "커피", "안과", "수학학원", "한의원", "필라테스", "세무사", "미술학원", "내과", "피아노", "법무사", "태권도"];
TurboSeoulSigns.SHOPS = ["분식", "편의점", "약국", "빵집", "꽃집", "커피", "김밥", "치킨", "서점", "안경", "문구점", "과일", "미용실", "국수", "핸드폰", "떡볶이"];
TurboSeoulSigns.BOARDS = ["노래방", "치과", "PC방", "약국", "한의원", "미용실", "커피", "학원", "당구장", "안경", "부동산", "태권도", "서점", "국밥", "병원", "사진관"];
TurboSeoulSigns.BANNERS = ["튼튼정형외과", "한빛수학학원", "행복부동산", "우리동네헬스", "바른치과의원", "별빛스터디카페", "맛나분식", "코인노래연습장", "서울안과", "푸른태권도", "하늘미용실", "으뜸영어학원", "새봄한의원", "101동", "105동", "203동"];
TurboSeoulSigns.COLORS = ["#D23A2E", "#1F5FA8", "#F2B01E", "#1E7A4A", "#22262C", "#E2622B", "#6B3A8C", "#0F7F8C"];
class TurboSeoulBuilding extends TurboCityBuilding {
    greenRoof(w, d, y) {
        const m = this.kit.model;
        this.roofTop(w, d, y, false);
        m.slab(w - 0.3, 0.06, d - 0.3, 0, y + 0.02, 0, this.pick(TurboSeoulBuilding.WATERPROOF));
        m.pillar(1.05, 1.15, 1.9, -w * 0.24, y + 0.1, -d * 0.2, this.pick([0xF2C230, 0x2F6FB0, 0xD9DEE0]), 10);
    }
}
TurboSeoulBuilding.WATERPROOF = [0x4E9A6A, 0x3F8A5C, 0x6BA77F, 0x9A9C96];
class TurboSeoulShopBuilding extends TurboSeoulBuilding {
    constructor() {
        super(...arguments);
        this.widths = [9, 15];
        this.heights = [15, 32];
    }
    shape(lot, stand, order) {
        const { facade, model: m } = this.kit, { w, d } = lot, G = TurboTokyoBuilding.GROUND_M, floors = this.floorCount(lot.h), H = floors * 3.3, SKIN = TurboSeoulFacades.SKIN, cell = TurboTokyoFacades.CELL, looks = [[SKIN.shopTile, cell.sideTile, 0xC9C5BA], [SKIN.shopMetal, cell.sideGray, 0x5B6268], [SKIN.granite, cell.sideTile, 0xC3BCAE], [cell.bricks, cell.sideTile, 0x7C4C3B]], [skin, side, trim] = looks[order % 3], front = d / 2, hand = order % 2 ? 1 : -1;
        facade.block(w, H, d, 0, G, 0, skin, side, this.pick(TurboTokyoBuilding.PALE));
        this.base(lot, trim);
        for (let k = 0; k < floors; k++) {
            const y = G + k * 3.3, wide = w - 1.5;
            m.slab(w + 0.16, 0.2, 0.34, 0, y - 0.3, front + 0.08, trim);
            if ((k * 3 + order) % 7 === 6)
                continue;
            if (w > 11.5 && (k + order) % 2)
                [-1, 1].forEach(half => this.banner(half * wide / 4 - hand * 0.4, y - 0.15, front, wide / 2 - 0.25, 0.88, (order * 5 + k * 3 + (half > 0 ? 7 : 0)) % 13, stand));
            else
                this.banner(-hand * 0.4, y - 0.15, front, Math.min(wide, 7.4), 0.94, (order * 5 + k * 3) % 13, stand);
            if ((k + order) % 5 !== 4)
                this.sign(hand * (w / 2 - 0.2), y + 0.2, front, 1.05, 2.6, order * 5 + k * 3, stand);
            if ((k * 5 + order) % 3 === 0)
                this.coolers(-hand * (w / 2 - 0.9), y + 0.95, front, true);
        }
        m.rod([hand * (w / 2 - 0.2), G, front + 1.4], [hand * (w / 2 - 0.2), G + H - 0.4, front + 1.4], 0.05, 0x3C4145, 4);
        [-1, 1].forEach(edge => m.slab(0.4, H, 0.3, edge * (w / 2 - 0.2), G, front + 0.1, trim));
        m.slab(w + 0.3, 0.7, 0.5, 0, G + H - 0.35, front + 0.1, trim);
        this.greenRoof(w, d, G + H);
        if (order % 5 === 2)
            this.billboard(w, d, G + H, order, stand);
    }
}
class TurboSeoulApartment extends TurboSeoulBuilding {
    constructor() {
        super(...arguments);
        this.widths = [24, 34];
        this.heights = [44, 66];
        this.depth = [12, 14];
    }
    shape(lot, stand, order) {
        const { facade, model: m } = this.kit, { w, d } = lot, G = TurboTokyoBuilding.GROUND_M, floors = this.floorCount(lot.h), H = floors * 3.3, SKIN = TurboSeoulFacades.SKIN, warm = order % 2 === 0, skin = warm ? SKIN.beigeApartment : SKIN.apartment, wall = warm ? 0xDCCFBA : 0xE9EAE7, accent = this.pick(warm ? [0xA8683F, 0x8B6B4E] : [0x4A7BA8, 0x5E9A84, 0x7C8DA0]), front = d / 2, homes = Math.max(2, Math.round(w / 9));
        facade.block(w, H, d, 0, G, 0, skin, SKIN.apartmentSide, 0xFFFFFF);
        this.base(lot, wall);
        for (let k = 0; k <= floors; k++)
            m.box(w - 0.4, 0.2, 0.75, 0, G + k * 3.3 - 0.12, front + 0.32, wall);
        for (let n = 0; n <= homes; n++)
            m.slab(n % homes ? 0.55 : 0.9, H + 0.8, 0.95, -w / 2 + 0.3 + n * (w - 0.6) / homes, G, front + 0.36, n % 2 ? accent : wall);
        m.slab(w + 0.5, 1, d + 0.8, 0, G + H, 0, accent);
        m.slab(w * 0.2, 4.2, d * 0.6, -w * 0.25, G + H + 1, 0, wall);
        m.slab(w * 0.2, 4.2, d * 0.6, w * 0.25, G + H + 1, 0, wall);
        [-1, 1].forEach(half => m.slab(w * 0.22, 0.5, d * 0.7, half * w * 0.25, G + H + 5.2, 0, accent));
        const name = 13 + order % 3;
        [-1, 1].forEach(half => this.kit.banners.add(new this.kit.three.PlaneGeometry(d * 0.7, d * 0.15).rotateY(half * Math.PI / 2).translate(half * (w / 2 + 0.06), G + H - 4, 0), name, 1, stand));
        for (let k = 0; k < floors; k++)
            if ((k * 5 + order) % 3 === 0)
                this.coolers(-w / 2 + (((k * 7 + order) % homes) + 0.5) * w / homes, G + k * 3.3 + 0.12, front + 0.35, false);
    }
}
class TurboSeoulVilla extends TurboSeoulBuilding {
    constructor() {
        super(...arguments);
        this.widths = [10, 15];
        this.heights = [14, 21];
        this.depth = [11, 14];
        this.arcade = 2.6;
    }
    shape(lot, _stand, order) {
        const { facade, model: m } = this.kit, { w, d } = lot, G = TurboTokyoBuilding.GROUND_M, floors = this.floorCount(lot.h), H = floors * 3.3, stair = (order % 2 ? 1 : -1) * w * 0.3, front = d / 2, cream = 0xE6DDCB, SKIN = TurboSeoulFacades.SKIN;
        facade.block(w, H, d, 0, G, 0, SKIN.villa, TurboTokyoFacades.CELL.bricks, this.pick([0xFFFFFF, 0xF0E0D4, 0xE8D8C8]));
        this.base(lot, 0xB9AD9B);
        for (let k = 0; k <= floors; k++) {
            const y = G + k * 3.3;
            m.slab(w + 0.2, 0.26, 0.4, 0, y - 0.13, front + 0.08, cream);
            if (k === floors)
                break;
            m.box(w * 0.42, 0.16, 1.2, -stair * 0.75, y, front + 0.6, cream);
            m.slab(w * 0.42, 0.18, 0.08, -stair * 0.75, y + 1.05, front + 1.16, 0xD9DDDD);
            for (let n = 0; n <= 8; n++)
                m.slab(0.06, 0.95, 0.06, -stair * 0.75 - w * 0.21 + n * w * 0.0525, y + 0.12, front + 1.16, 0xD9DDDD);
            if (k % 2)
                this.coolers(-stair * 0.75, y + 0.18, front + 0.4, false);
        }
        m.slab(2.1, H, 0.35, stair, G, front + 0.1, 0x7D4030);
        for (let k = 0; k < floors; k++)
            m.slab(1.3, 1.3, 0.06, stair, G + k * 3.3 + 1.9, front + 0.3, 0x8FA9B8);
        m.slab(w + 0.6, 0.5, d + 0.6, 0, G + H - 0.15, 0, cream);
        this.greenRoof(w, d, G + H + 0.35);
    }
}
class TurboSeoulTown extends TurboCityTown {
    constructor(kit, line, shelf, group) {
        super(kit, line, shelf, group, new TurboFacadeModel(kit.three), new TurboRodModel(kit.three, kit.mergeGeometries), true);
        this.area = [-1500, 1500, -1400, 1500];
        this.behindStep = 27;
    }
    builders() {
        const kit = this.made, shop = new TurboSeoulShopBuilding(kit), apartment = new TurboSeoulApartment(kit), villa = new TurboSeoulVilla(kit), office = new TurboOfficeBuilding(kit), glass = new TurboGlassBuilding(kit), S = TurboSeoulFacades.SKIN, C = TurboTokyoFacades.CELL;
        const mixed = new TurboCityBackBuilding(kit, [[S.shopTile, C.sideTile], [C.office, C.office], [S.granite, S.granite], [C.blueGlass, C.blueGlass], [S.shopMetal, C.sideGray], [C.terracotta, C.terracotta], [C.darkGlass, C.darkGlass]], [17, 25], [18, 74], 0xBFD8C6), homes = new TurboCityBackBuilding(kit, [[S.villa, C.bricks], [S.apartment, S.apartmentSide], [S.villa, C.sideTile], [S.beigeApartment, S.apartmentSide]], [16, 24], [14, 40], 0xBFD8C6), tall = new TurboSeoulApartment(kit);
        return { street: [[shop, office, shop, glass, shop, shop, office, villa, shop, glass], [shop, apartment, shop, villa, shop, apartment, office, shop, glass, shop, villa]], behind: [[mixed, homes, mixed], [homes, tall, mixed]] };
    }
}
class TurboSeoulTownMaterials {
    constructor(three, tex) {
        this.three = three;
        this.tex = tex;
    }
    make() {
        const std = (params) => new this.three.MeshStandardMaterial(params), once = (make) => this.tex.uploadedOnce(make), signs = new TurboSeoulSigns(this.tex), facades = () => new TurboSeoulFacades(this.tex), S = TurboSeoulFacades.SKIN, C = TurboTokyoFacades.CELL;
        const far = (cell, roof, more = {}) => this.tex.facadeMaterial(Object.assign({ map: once(() => facades().tile(cell)), roughness: 0.8 }, more), TurboFacadeModel.MODULE_M, roof);
        return {
            walls: std({ map: once(() => facades().picture()), vertexColors: true, roughness: 0.8 }), details: std({ vertexColors: true, roughness: 0.92 }), shops: std({ map: once(() => signs.shops()), roughness: 0.7 }), boards: std({ map: once(() => signs.boards()), roughness: 0.65 }), banners: std({ map: once(() => signs.banners()), roughness: 0.65 }), screens: std({ map: once(() => signs.screens()), roughness: 0.6 }),
            farGlass: far(C.blueGlass, 0x7E8588, { roughness: 0.3, metalness: 0.15 }), farOffice: far(C.office, 0x8D8F8A), farGranite: far(S.granite, 0x6E9A7C), farVilla: far(S.villa, 0x5E9A74), farApartment: far(S.apartment, 0x9B9C96)
        };
    }
}
