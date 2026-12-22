"use strict";
class TurboCastlePictures {
    constructor(tex) {
        this.tex = tex;
    }
    picture() {
        const draws = [this.plaster, this.windows, this.roof, this.stone, this.gable, this.tigers, this.rail, this.hall, this.gold, this.rafters, this.offices, this.deck, this.opening, this.glassTube, this.trim];
        return this.tex.cityCanvas(1024, 1024, c => draws.forEach((draw, k) => { const size = TurboCastlePictures.CELL_PX; c.save(); c.translate(k % 4 * size, Math.floor(k / 4) * size); c.beginPath(); c.rect(0, 0, size, size); c.clip(); draw.call(this, c); c.restore(); }));
    }
    fill(c, color) { c.fillStyle = color; c.fillRect(0, 0, 256, 256); }
    plaster(c) { const wall = c.createLinearGradient(0, 0, 0, 256); wall.addColorStop(0, "#C9C1AE"); wall.addColorStop(0.35, "#E9E1CC"); wall.addColorStop(1, "#F6EEDA"); c.fillStyle = wall; c.fillRect(0, 0, 256, 256); }
    windows(c) {
        this.plaster(c);
        c.fillStyle = "#B7AF9C";
        c.fillRect(0, 60, 256, 5);
        c.fillRect(0, 206, 256, 6);
        [44, 142].forEach(x => { c.fillStyle = "#D8CFB9"; c.fillRect(x - 7, 82, 84, 108); [0, 38].forEach(step => { c.fillStyle = "#23282A"; c.fillRect(x + step, 88, 32, 96); c.fillStyle = "#FFC46A"; c.fillRect(x + step + 3, 92, 26, 88); c.fillStyle = "#3B3A34"; for (let bar = 0; bar < 4; bar++)
            c.fillRect(x + step + 5 + bar * 7, 90, 4, 92); c.fillRect(x + step, 134, 32, 4); }); });
    }
    roof(c) {
        this.fill(c, "#5E9C86");
        for (let x = 0; x < 256; x += 21.34) {
            const rib = c.createLinearGradient(x, 0, x + 21.34, 0);
            rib.addColorStop(0, "#2F6555");
            rib.addColorStop(0.28, "#6FB39B");
            rib.addColorStop(0.5, "#A6DCC6");
            rib.addColorStop(0.72, "#5D9D87");
            rib.addColorStop(1, "#2A5B4D");
            c.fillStyle = rib;
            c.fillRect(x, 0, 21.4, 256);
        }
        c.fillStyle = "rgba(20,56,46,0.42)";
        for (let y = 0; y < 256; y += 32)
            c.fillRect(0, y, 256, 4);
        c.fillStyle = "#E2B64E";
        for (let x = 10.7; x < 256; x += 21.34) {
            c.beginPath();
            c.arc(x, 249, 5.4, 0, 7);
            c.fill();
        }
    }
    stone(c) {
        this.fill(c, "#3A362F");
        for (let row = 0, y = 0; y < 256; row++) {
            const tall = [44, 36, 50, 40, 46, 40][row % 6];
            for (let x = row % 2 ? -26 : 0; x < 256;) {
                const wide = TurboRandom.between(38, 78), light = TurboRandom.between(112, 168);
                c.fillStyle = `rgb(${light},${light * 0.93},${light * 0.8})`;
                c.beginPath();
                c.moveTo(x + 4, y + 3);
                c.lineTo(x + wide - 5, y + TurboRandom.between(1, 5));
                c.lineTo(x + wide - 2, y + tall - 5);
                c.lineTo(x + 3, y + tall - 2);
                c.closePath();
                c.fill();
                c.fillStyle = "rgba(255,244,214,0.16)";
                c.fillRect(x + 6, y + 4, wide - 14, 6);
                c.fillStyle = "rgba(20,16,10,0.22)";
                c.fillRect(x + 6, y + tall - 14, wide - 12, 8);
                x += wide;
            }
            y += tall;
        }
    }
    gable(c) {
        this.fill(c, "#EFE7D3");
        c.strokeStyle = "#C2B9A4";
        c.lineWidth = 2;
        for (let k = 0; k < 256; k += 12) {
            c.beginPath();
            c.moveTo(k, 0);
            c.lineTo(k, 256);
            c.moveTo(0, k);
            c.lineTo(256, k);
            c.stroke();
        }
        c.fillStyle = "#2A2A26";
        c.fillRect(0, 238, 256, 18);
        c.fillStyle = "#E3B23C";
        for (let x = 8; x < 256; x += 24)
            c.fillRect(x, 243, 12, 7);
        [92, 118, 144].forEach(x => { c.fillStyle = "#2B2C28"; c.fillRect(x, 188, 20, 36); c.fillStyle = "#FFC76E"; c.fillRect(x + 3, 191, 14, 30); c.fillStyle = "#3B3A34"; c.fillRect(x + 8, 190, 4, 32); });
        c.fillStyle = "#E9B63E";
        c.beginPath();
        c.moveTo(128, 8);
        c.lineTo(180, 104);
        c.quadraticCurveTo(150, 84, 128, 122);
        c.quadraticCurveTo(106, 84, 76, 104);
        c.closePath();
        c.fill();
        c.fillStyle = "#FFF3D8";
        c.beginPath();
        c.arc(128, 78, 15, 0, 7);
        c.fill();
        c.fillStyle = "#C98F22";
        for (let k = 0; k < 6; k++) {
            c.beginPath();
            c.arc(128 + Math.cos(k * 1.047) * 8, 78 + Math.sin(k * 1.047) * 8, 4, 0, 7);
            c.fill();
        }
        [[34, 222], [222, 222]].forEach(([x, y]) => { c.fillStyle = "#E9B63E"; c.beginPath(); c.ellipse(x, y, 24, 9, x < 128 ? -0.5 : 0.5, 0, 7); c.fill(); });
    }
    tigers(c) {
        this.fill(c, "#15130F");
        c.fillStyle = "#D9A733";
        [0, 246].forEach(y => c.fillRect(0, y, 256, 10));
        [0, 122, 246].forEach(x => c.fillRect(x, 0, 10, 256));
        [[66, 1], [190, -1]].forEach(([x, way]) => {
            c.save();
            c.translate(x, 138);
            c.scale(way, 1);
            c.fillStyle = "#F4C64F";
            c.beginPath();
            c.ellipse(0, 0, 34, 19, -0.12, 0, 7);
            c.fill();
            c.beginPath();
            c.arc(33, -17, 15, 0, 7);
            c.fill();
            [[24, -30], [41, -30]].forEach(([a, b]) => { c.beginPath(); c.arc(a, b, 5, 0, 7); c.fill(); });
            c.strokeStyle = "#F4C64F";
            c.lineCap = "round";
            c.lineWidth = 9;
            [[-24, 10, -33, 38], [-10, 14, -6, 40], [14, 12, 10, 40], [26, 6, 38, 34]].forEach(([a, b, p, q]) => { c.beginPath(); c.moveTo(a, b); c.lineTo(p, q); c.stroke(); });
            c.lineWidth = 7;
            c.beginPath();
            c.moveTo(-32, -4);
            c.quadraticCurveTo(-52, -18, -38, -42);
            c.stroke();
            c.strokeStyle = "#5A3A0C";
            c.lineWidth = 4;
            [-20, -7, 6, 18].forEach(a => { c.beginPath(); c.moveTo(a, -15); c.lineTo(a + 4, 3); c.stroke(); });
            c.restore();
        });
    }
    rail(c) { this.fill(c, "#1B1510"); for (let x = 10; x < 256; x += 40) {
        c.fillStyle = "#4A2A1C";
        c.fillRect(x, 0, 12, 256);
        c.fillStyle = "#EDBB45";
        c.fillRect(x - 3, 0, 18, 34);
    } [26, 118, 214].forEach(y => { c.fillStyle = "#5B3020"; c.fillRect(0, y, 256, 26); c.fillStyle = "#EDBB45"; for (let x = 24; x < 256; x += 40)
        c.fillRect(x, y + 6, 12, 13); }); }
    hall(c) { this.fill(c, "#17130F"); for (let x = 8; x < 256; x += 62) {
        const light = c.createLinearGradient(0, 40, 0, 240);
        light.addColorStop(0, "#FFE2A0");
        light.addColorStop(1, "#D98A3A");
        c.fillStyle = light;
        c.fillRect(x, 50, 50, 190);
        c.fillStyle = "#241A12";
        [16, 33].forEach(step => c.fillRect(x + step, 50, 3, 190));
        c.fillRect(x, 140, 50, 4);
    } c.fillStyle = "#E2B040"; c.fillRect(0, 14, 256, 12); }
    trim(c) { this.fill(c, "#4C8A75"); c.fillStyle = "#9AD2BC"; c.fillRect(0, 0, 256, 60); c.fillStyle = "#2A5B4D"; c.fillRect(0, 200, 256, 56); c.fillStyle = "#EDBB45"; for (let x = 32; x < 256; x += 64) {
        c.beginPath();
        c.arc(x, 130, 26, 0, 7);
        c.fill();
    } }
    gold(c) { const light = c.createLinearGradient(0, 0, 256, 256); light.addColorStop(0, "#FFE58A"); light.addColorStop(0.5, "#E5AC35"); light.addColorStop(1, "#FFD768"); c.fillStyle = light; c.fillRect(0, 0, 256, 256); }
    rafters(c) { this.fill(c, "#D9CCB0"); c.fillStyle = "#8F8268"; for (let x = 0; x < 256; x += 21.34)
        c.fillRect(x, 0, 9, 256); }
    offices(c) {
        this.fill(c, "#101A2C");
        for (let row = 0; row < 6; row++) {
            const y = row * 42.67;
            c.fillStyle = "#26364F";
            c.fillRect(0, y, 256, 11);
            for (let column = 0; column < 8; column++) {
                const lit = (row * 5 + column * 3 + (row * column) % 4) % 7 < 3;
                c.fillStyle = lit ? ["#FFDDA0", "#E9C98C", "#BFD3F2"][(row + column) % 3] : "#1A2840";
                c.fillRect(column * 32 + 2, y + 13, 28, 27);
            }
        }
        c.fillStyle = "#33455F";
        [0, 128].forEach(x => c.fillRect(x, 0, 4, 256));
    }
    deck(c) { this.fill(c, "#5C7391"); c.fillStyle = "#3B4E68"; for (let x = 0; x < 256; x += 32)
        c.fillRect(x, 0, 3, 256); c.fillStyle = "#FFE0A0"; c.fillRect(0, 92, 256, 46); c.fillStyle = "#3B4E68"; for (let x = 0; x < 256; x += 32)
        c.fillRect(x, 92, 6, 46); c.fillStyle = "#7FC4F2"; c.fillRect(0, 236, 256, 12); }
    opening(c) { this.fill(c, "#40536E"); c.strokeStyle = "#2B3B52"; c.lineWidth = 3; for (let k = 0; k < 256; k += 32) {
        c.beginPath();
        c.moveTo(k, 0);
        c.lineTo(k, 256);
        c.moveTo(0, k);
        c.lineTo(256, k);
        c.stroke();
    } c.fillStyle = "#0A1024"; c.beginPath(); c.arc(128, 128, 92, 0, 7); c.fill(); c.strokeStyle = "#FFE4A8"; c.lineWidth = 11; c.stroke(); }
    glassTube(c) { this.fill(c, "#7F97B8"); c.fillStyle = "#D8E8FF"; c.fillRect(0, 86, 256, 84); c.fillStyle = "#42566F"; for (let x = 0; x < 256; x += 32)
        c.fillRect(x, 0, 6, 256); }
}
TurboCastlePictures.CELL = { plaster: 0, windows: 1, roof: 2, stone: 3, gable: 4, tigers: 5, rail: 6, hall: 7, gold: 8, rafters: 9, offices: 10, deck: 11, opening: 12, glassTube: 13, trim: 14 };
TurboCastlePictures.CELL_PX = 256;
class TurboOsakaCastle {
    constructor(model) {
        this.model = model;
    }
    raise(matrix) {
        const { STONE_TOP, STOREYS, HALL } = TurboOsakaCastle, m = this.model, { windows } = TurboCastlePictures.CELL;
        let y = STONE_TOP;
        this.rampart(18, 17, STONE_TOP, 0, 3.8);
        this.rampart(9, 5, 6, 20, 1.6);
        m.block(18, 1.5, 0.7, 0, 6, 24.6, TurboCastlePictures.CELL.plaster, TurboCastlePictures.CELL.trim, 0.75, 4);
        STOREYS.forEach((storey, k) => {
            const above = STOREYS[k + 1] || HALL;
            m.walls(storey.half, storey.deep, y - 0.3, storey.tall + 0.3, windows, 5.4, 0.86);
            y += storey.tall;
            m.skirt(storey.half, storey.deep, storey.out, y, above.half, above.deep, storey.rise, 1.1, 0.55);
            this.gables(k, y);
            y += storey.rise;
        });
        this.hall(y);
        return m.take(matrix);
    }
    gables(storey, y) {
        const m = this.model;
        if (storey === 0) {
            [0, 2].forEach(side => m.gable(side, 13.4, 8.4, 0, y + 0.4, 18.4, 11, 0.7));
            [1, 3].forEach(side => [-7.4, 7.4].forEach(at => m.gable(side, 5.6, 4.6, at, y + 0.5, 18.6, 12, 0.55)));
        }
        if (storey === 1)
            [1, 3].forEach(side => m.gable(side, 8.6, 6, 0, y + 0.4, 16.4, 9, 0.6));
        if (storey === 2) {
            [0, 2].forEach(side => m.gable(side, 13.8, 9, 0, y + 0.3, 14.2, 7, 0.75));
            [1, 3].forEach(side => m.gable(side, 5.4, 4.4, 0, y + 0.5, 14.6, 8, 0.55));
        }
    }
    hall(from) {
        const m = this.model, { half, deep } = TurboOsakaCastle.HALL, { tigers, rail, hall, gold, rafters } = TurboCastlePictures.CELL;
        let y = from;
        m.walls(half, deep, y - 0.3, 3.7, tigers, half * 2, 1);
        y += 3.4;
        m.block(half * 2 + 3, 0.5, deep * 2 + 3, 0, y, 0, gold, rafters, 0.8);
        y += 0.5;
        m.walls(half + 1.3, deep + 1.3, y, 1.25, rail, 5, 0.95);
        m.walls(half - 0.5, deep - 0.5, y, 3.8, hall, 7.4, 0.8);
        [-1, 1].forEach(a => [-1, 1].forEach(b => m.beam([a * (half + 1.1), y, b * (deep + 1.1)], [a * (half + 1.1), y + 3.9, b * (deep + 1.1)], 0.45, gold, 0.7)));
        y += 3.8;
        m.skirt(half, deep, 3.1, y, half * 0.82, deep * 0.98, 2.1, 1.4, 0.6);
        y += 1.3;
        [0, 2].forEach(side => m.gable(side, half + 0.9, 6.6, 0, y, deep + 0.9, 0, 0.7));
        [1, -1].forEach(way => this.goldenFish(y + 7.2, way * (deep + 0.2), way));
    }
    goldenFish(y, z, way) {
        const m = this.model, { gold } = TurboCastlePictures.CELL, body = [[0, 0, 1.3], [0.9, 0.5, 1.15], [1.8, 0.2, 0.9], [2.7, -0.5, 0.6]];
        body.slice(1).forEach(([up, out, thick], k) => m.beam([0, y + body[k][0], z + way * body[k][1]], [0, y + up, z + way * out], thick, gold, 1.1));
        [-0.7, 0.7].forEach(x => m.beam([0, y + 2.6, z - way * 0.5], [x, y + 3.7, z - way * 0.9], 0.4, gold, 1.1));
    }
    rampart(half, deep, tall, shift, flare) {
        const { stone } = TurboCastlePictures.CELL, steps = 4, m = this.model, wide = (t) => flare * Math.pow(1 - t, 1.9), at = (a, b, t) => [a * (half + wide(t)), tall * t, shift + b * (deep + wide(t))];
        for (let k = 0; k < steps; k++) {
            const t = k / steps, u = (k + 1) / steps;
            [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]].forEach(([a, b, p, q]) => m.wall(at(a, b, t), at(p, q, t), at(p, q, u), at(a, b, u), stone, Math.max(2, Math.round((a === p ? deep : half) / 3)), 1, 0.62 - k * 0.05));
        }
        m.quad(at(-1, 1, 1), at(1, 1, 1), at(1, -1, 1), at(-1, -1, 1), stone, 0.4);
    }
}
TurboOsakaCastle.STONE_TOP = 13;
TurboOsakaCastle.STOREYS = [{ half: 17, deep: 16, tall: 5.4, out: 3, rise: 3.2 }, { half: 14.6, deep: 13.8, tall: 5, out: 2.7, rise: 2.6 }, { half: 13, deep: 12.2, tall: 5, out: 2.8, rise: 3 }, { half: 9.8, deep: 9.2, tall: 4.6, out: 2.4, rise: 1.8 }];
TurboOsakaCastle.HALL = { half: 7.7, deep: 7.3 };
class TurboTwinTower {
    constructor(model) {
        this.model = model;
    }
    raise(matrix) {
        const m = this.model, { TALL, SPREAD } = TurboTwinTower, { offices, deck, opening, glassTube, plaster } = TurboCastlePictures.CELL;
        [-1, 1].forEach(side => { m.block(18, TALL, 22, side * SPREAD, 0, 0, offices, deck, 0.8, 1, 4); m.block(20, 7, 24, side * SPREAD, 0, 0, deck, deck, 0.6, 2); m.beam([side * 12.2, 7, 11.3], [side * 12.2, TALL, 11.3], 0.7, plaster, 0.45); m.beam([side * 29.8, 7, 11.3], [side * 29.8, TALL, 11.3], 0.7, plaster, 0.45); });
        m.block(61, 9, 25, 0, TALL, 0, deck, deck, 0.85, 5);
        m.quad([-12, TALL - 0.1, -12], [12, TALL - 0.1, -12], [12, TALL - 0.1, 12], [-12, TALL - 0.1, 12], opening, 1.1);
        m.block(56, 1.6, 20, 0, TALL + 9, 0, plaster, deck, 0.35);
        [46, 62].forEach(y => m.block(24.4, 3, 3.4, 0, y, 0, glassTube, glassTube, 0.8, 3));
        [-6.5, 6.5].forEach(z => m.beam([-12, TALL - 15, z], [10, TALL + 0.5, z], 2.2, glassTube, 0.85));
        return m.take(matrix);
    }
}
TurboTwinTower.TALL = 80;
TurboTwinTower.SPREAD = 21;
