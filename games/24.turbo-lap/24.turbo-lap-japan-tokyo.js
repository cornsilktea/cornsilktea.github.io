"use strict";
class TurboTokyoSigns {
    constructor(tex) {
        this.tex = tex;
    }
    shops() {
        return this.tex.scaledCanvas(2048, 512, 0.75, (c, w, h) => TurboTokyoSigns.SHOPS.forEach((name, k) => {
            c.save();
            c.translate((k % 8) * w / 8, Math.floor(k / 8) * h / 2);
            this.shopFront(c, name, k);
            c.restore();
        }));
    }
    shopFront(c, name, k) {
        const color = TurboTokyoSigns.COLORS[(k * 5) % 8], wood = ["#5A4030", "#E4DAC6", "#3B3632", "#7A5B40"][k % 4], glow = c.createLinearGradient(0, 74, 0, 256);
        c.fillStyle = wood;
        c.fillRect(0, 0, 256, 256);
        glow.addColorStop(0, "#FFE9B8");
        glow.addColorStop(0.55, "#D9A868");
        glow.addColorStop(1, "#6B4A30");
        c.fillStyle = glow;
        c.fillRect(12, 74, 232, 174);
        for (let shelf = 0; shelf < 3; shelf++) {
            const y = 122 + shelf * 38;
            c.fillStyle = "#5B3E28";
            c.fillRect(14, y, 150, 5);
            for (let x = 18; x < 158; x += TurboRandom.between(9, 17)) {
                c.fillStyle = TurboTokyoSigns.GOODS[(Math.random() * 7) | 0];
                const tall = TurboRandom.between(10, 25);
                c.fillRect(x, y - tall, 8, tall);
            }
        }
        c.fillStyle = "rgba(48,32,22,0.8)";
        c.fillRect(172, 112, 66, 136);
        c.fillStyle = "rgba(255,236,196,0.85)";
        c.fillRect(178, 118, 54, 88);
        c.fillStyle = "rgba(255,255,255,0.16)";
        c.beginPath();
        c.moveTo(30, 74);
        c.lineTo(96, 74);
        c.lineTo(40, 248);
        c.lineTo(12, 248);
        c.lineTo(12, 130);
        c.fill();
        c.fillStyle = "#33241A";
        [10, 88, 166, 242].forEach(x => c.fillRect(x, 74, 5, 176));
        c.fillRect(10, 72, 236, 5);
        c.fillRect(10, 246, 236, 10);
        c.fillStyle = color;
        c.fillRect(4, 8, 248, 56);
        c.strokeStyle = "rgba(255,246,220,0.85)";
        c.lineWidth = 3;
        c.strokeRect(10, 13, 236, 46);
        c.fillStyle = "#FFF8E8";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = "bold " + (name.length > 3 ? 36 : 42) + "px " + TurboTokyoSigns.FONT;
        c.fillText(name, 128, 37);
        if (k % 3 === 2) {
            for (let stripe = 0; stripe < 12; stripe++) {
                c.fillStyle = stripe % 2 ? "#FFF6E4" : color;
                c.fillRect(stripe * 21.4, 66, 21.4, 26);
            }
            return;
        }
        for (let flap = 0; flap < 5; flap++) {
            c.fillStyle = color;
            c.fillRect(16 + flap * 45, 74, 41, 46);
            c.strokeStyle = "#FFFFFF";
            c.lineWidth = 3;
            c.beginPath();
            c.arc(36 + flap * 45, 97, 11, 0, 7);
            c.stroke();
        }
    }
    boards() {
        return this.tex.scaledCanvas(1536, 768, 0.67, (c, w, h) => TurboTokyoSigns.BOARDS.forEach((name, k) => {
            const cw = w / 8, ch = h / 2, x = (k % 8) * cw, y = Math.floor(k / 8) * ch, dark = k % 3 !== 1, letters = [...name], gap = Math.min(99, (ch - 36) / letters.length);
            c.fillStyle = dark ? TurboTokyoSigns.COLORS[(k * 3 + 1) % 8] : "#F7F3E8";
            c.fillRect(x, y, cw, ch);
            c.strokeStyle = dark ? "#FFF3D0" : "#C8372D";
            c.lineWidth = 6;
            c.strokeRect(x + 7, y + 7, cw - 14, ch - 14);
            c.fillStyle = dark ? "#FFFFFF" : "#B3261E";
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.font = "bold " + Math.round(gap * 0.92) + "px " + TurboTokyoSigns.FONT;
            letters.forEach((letter, i) => c.fillText(letter === "ー" ? "｜" : letter, x + cw / 2, y + ch / 2 + (i - (letters.length - 1) / 2) * gap));
        }));
    }
    screens() {
        return this.tex.scaledCanvas(1024, 1024, 0.75, (c, w, h) => {
            const cell = (column, row, from, to, draw) => { const x = column * w / 2, y = row * h / 2, sky = c.createLinearGradient(x, y, x, y + h / 2); sky.addColorStop(0, from); sky.addColorStop(1, to); c.fillStyle = sky; c.fillRect(x, y, w / 2, h / 2); c.save(); c.beginPath(); c.rect(x, y, w / 2, h / 2); c.clip(); draw(x, y); c.restore(); };
            const text = (words, x, y, size, color) => { c.fillStyle = color; c.font = "bold " + size + "px " + TurboTokyoSigns.FONT; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(words, x, y); };
            const blossom = (x, y, r) => { c.fillStyle = "#FFD3E2"; for (let k = 0; k < 5; k++) {
                const a = k * Math.PI * 0.4 - Math.PI / 2;
                c.beginPath();
                c.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.46, 0, 7);
                c.fill();
            } c.fillStyle = "#E8618C"; c.beginPath(); c.arc(x, y, r * 0.22, 0, 7); c.fill(); };
            cell(0, 0, "#1A2E6B", "#E0457B", (x, y) => { text("渋谷", x + 256, y + 210, 190, "#FFFFFF"); text("SHIBUYA", x + 256, y + 390, 76, "#FFE27A"); });
            cell(1, 0, "#F48FB1", "#FCE4EC", (x, y) => { [[80, 90, 60], [430, 120, 76], [110, 410, 80], [400, 420, 56]].forEach(([dx, dy, r]) => blossom(x + dx, y + dy, r)); text("桜まつり", x + 256, y + 256, 104, "#A8275A"); });
            cell(0, 1, "#FF8A3D", "#FFD36E", (x, y) => { c.fillStyle = "#D8342B"; c.beginPath(); c.arc(x + 256, y + 290, 130, 0, 7); c.fill(); c.fillStyle = "#1E3C78"; for (let k = 0; k < 7; k++) {
                c.beginPath();
                c.arc(x + k * 86, y + 520, 90, Math.PI, 0);
                c.fill();
            } text("日の出", x + 256, y + 110, 96, "#FFFFFF"); });
            cell(1, 1, "#0B1026", "#20307A", (x, y) => { c.strokeStyle = "#34E0FF"; c.lineWidth = 8; for (let k = 0; k < 6; k++) {
                c.beginPath();
                c.moveTo(x + k * 40 - 40, y + 512);
                c.lineTo(x + 256 + k * 60, y + 250);
                c.stroke();
            } text("TURBO LAP", x + 256, y + 130, 80, "#FFFFFF"); text("TOKYO", x + 256, y + 230, 96, "#FF7AB8"); });
        });
    }
    lantern() {
        return this.tex.scaledCanvas(1024, 512, 0.5, (c, w, h) => {
            c.fillStyle = "#C4261C";
            c.fillRect(0, 0, w, h);
            for (let y = 40; y < h - 40; y += 14) {
                c.fillStyle = "rgba(70,5,5,0.35)";
                c.fillRect(0, y, w, 3);
            }
            c.fillStyle = "#16110E";
            c.fillRect(0, 0, w, 40);
            c.fillRect(0, h - 40, w, 40);
            c.fillStyle = "#D9A441";
            c.fillRect(0, 40, w, 6);
            c.fillRect(0, h - 46, w, 6);
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.font = "bold 190px " + TurboTokyoSigns.FONT;
            [w * 0.25, w * 0.75].forEach(x => ["雷", "門"].forEach((letter, k) => { c.lineWidth = 16; c.strokeStyle = "#F7EBD5"; c.strokeText(letter, x, h * (0.31 + k * 0.38)); c.fillStyle = "#17120F"; c.fillText(letter, x, h * (0.31 + k * 0.38)); }));
        });
    }
}
TurboTokyoSigns.SHOPS = ["ラーメン", "寿司", "うどん", "喫茶", "書店", "薬局", "花屋", "居酒屋", "天ぷら", "抹茶", "団子", "人形焼", "せんべい", "和菓子", "着物", "雑貨"];
TurboTokyoSigns.BOARDS = ["カラオケ", "ホテル", "居酒屋", "電器", "歯科", "書店", "ラーメン", "寿司", "喫茶室", "映画館", "時計店", "眼鏡", "ゲーム", "酒場", "焼肉", "銭湯"];
TurboTokyoSigns.COLORS = ["#C8372D", "#1F5FA8", "#1E7A4A", "#E08A1E", "#6B3A8C", "#22262C", "#C2185B", "#0F7F8C"];
TurboTokyoSigns.GOODS = ["#D84B3A", "#F2C14E", "#4F8A5B", "#F4EFE2", "#3C6FA8", "#E98FA8", "#8C5A3C"];
TurboTokyoSigns.FONT = "\"Yu Gothic\", \"Noto Sans JP\", \"Malgun Gothic\", \"Nanum Gothic\", sans-serif";
class TurboRodModel extends TurboPaintedModel {
    slab(w, h, d, x, y, z, hex) {
        const box = new this.three.BoxGeometry(w, h, d).translate(x, y + h / 2, z), index = Array.from(box.index.array);
        box.setIndex(index.filter((_, k) => !TurboRodModel.UNSEEN_FACES.includes(Math.floor(k / 6))));
        this.add(box, hex);
    }
    rod(from, to, thick, hex, sides = 4) {
        const a = new this.three.Vector3(...from), b = new this.three.Vector3(...to), length = a.distanceTo(b), way = b.clone().sub(a).normalize();
        const turn = new this.three.Quaternion().setFromUnitVectors(new this.three.Vector3(0, 1, 0), way);
        this.add(new this.three.CylinderGeometry(thick, thick, length, sides, 1, true).applyQuaternion(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), hex);
    }
    cable(spots, thick, hex) { this.add(new this.three.TubeGeometry(new this.three.CatmullRomCurve3(spots.map(([x, y, z]) => new this.three.Vector3(x, y, z))), spots.length * 2, thick, 7), hex); }
}
TurboRodModel.UNSEEN_FACES = [3, 5];
class TurboTokyoLandmarks {
    constructor(three, model) {
        this.three = three;
        this.model = model;
    }
    gate(half) {
        const m = this.model, { RED, TILE } = TurboTokyoLandmarks;
        [1, -1].forEach(side => {
            [0, 4.6].forEach(out => [-2.6, 2.6].forEach(z => { m.pillar(0.62, 0.55, 11, side * (half + out), 0, z, RED, 14); m.box(1.9, 0.7, 1.9, side * (half + out), 0, z, 0x8E8A82); }));
            m.box(4.2, 8.4, 4.4, side * (half + 2.3), 0.3, 0, 0x7E2A1C);
            m.box(3.1, 5.2, 4.7, side * (half + 2.3), 1.4, 0, 0x2A2320);
            m.box(3.1, 0.5, 5, side * (half + 2.3), 6.7, 0, 0xD9A441);
        });
        const span = half * 2 + 13;
        m.box(span, 1.1, 1, 0, 9.3, -2.6, RED);
        m.box(span, 1.1, 1, 0, 9.3, 2.6, RED);
        m.box(span + 1.4, 1.2, 7.4, 0, 10.8, 0, 0x8E2A1C);
        for (let x = -span / 2 + 1; x <= span / 2; x += 1.9)
            [-3.9, 3.9].forEach(z => m.box(0.7, 0.7, 0.9, x, 11.2, z, 0xE7D9BC));
        m.roof(span + 7, 14.5, 5.4, span - 4, 0, 12, 0, TILE);
        m.box(span - 3, 0.9, 1, 0, 17, 0, 0x33373D);
        [1, -1].forEach(side => m.box(1, 1.9, 1.3, side * (span / 2 - 1.8), 16.9, 0, 0xD9A441));
        m.rod([0, 10.8, 0], [0, 12.4, 0], 0.18, 0x222222);
        return m.take();
    }
    lantern() {
        const outline = [[1.5, 0], [2.0, 0.1], [2.35, 0.7], [2.6, 1.8], [2.62, 2.6], [2.5, 3.6], [2.15, 4.5], [1.6, 5], [1.5, 5.1]].map(([r, y]) => new this.three.Vector2(r, y));
        return new this.three.LatheGeometry(outline, 28).rotateY(Math.PI / 2);
    }
    pagoda() {
        const m = this.model, { RED, TILE } = TurboTokyoLandmarks;
        m.box(17, 1.6, 17, 0, 0, 0, 0xA9A294);
        for (let k = 0; k < 5; k++) {
            const wide = 10.4 - k * 1.15, y = 1.6 + k * 6.1;
            m.box(wide, 4, wide, 0, y, 0, RED);
            m.box(wide * 0.62, 2.8, wide + 0.12, 0, y + 0.3, 0, 0xEDE3CF);
            m.box(wide + 0.12, 2.8, wide * 0.62, 0, y + 0.3, 0, 0xEDE3CF);
            m.box(wide + 1.7, 0.35, wide + 1.7, 0, y + 0.1, 0, 0x7A2417);
            m.box(wide + 2.2, 0.7, wide + 2.2, 0, y + 4, 0, 0xE0D2B4);
            m.roof(wide + 7, wide + 7, 2.5, 0.8, 0, y + 4.6, 0, TILE);
        }
        m.pillar(0.35, 0.12, 11, 0, 33, 0, 0xC79A3C, 8);
        for (let k = 0; k < 7; k++)
            m.pillar(0.95 - k * 0.07, 0.95 - k * 0.07, 0.22, 0, 35 + k * 0.95, 0, 0xC79A3C, 10);
        return m.take();
    }
    redTower() {
        const m = this.model, { height, levels, half } = TurboTokyoLandmarks.TOWER, reach = (y) => 1.3 + half * Math.pow(1 - y / height, 2.3), up = (k) => height * 0.86 * Math.pow(k / levels, 0.92);
        const corners = (y) => { const r = reach(y); return [[r, y, r], [-r, y, r], [-r, y, -r], [r, y, -r]]; };
        for (let k = 0; k < levels; k++) {
            const low = corners(up(k)), high = corners(up(k + 1)), color = [0, 1, 2, 5, 6, 7, 10, 11, 14].includes(k) ? 0xD2401E : TurboTokyoLandmarks.WHITE, thick = 0.75 - k * 0.035;
            for (let c = 0; c < 4; c++) {
                const n = (c + 1) % 4;
                m.rod(low[c], high[c], thick, color);
                m.rod(high[c], high[n], thick * 0.6, color);
                m.rod(low[c], high[n], thick * 0.45, color);
                m.rod(low[n], high[c], thick * 0.45, color);
            }
        }
        const deck = (y, wide, tall) => { m.box(wide, tall, wide, 0, y, 0, TurboTokyoLandmarks.WHITE); m.box(wide + 0.2, tall * 0.4, wide + 0.2, 0, y + tall * 0.3, 0, 0x35506A); };
        deck(height * 0.4, 19, 7.5);
        deck(height * 0.68, 8.5, 4.6);
        for (let k = 0; k < 5; k++)
            m.pillar(0.9 - k * 0.14, 0.78 - k * 0.14, 6, 0, height * 0.86 + k * 6, 0, k % 2 ? TurboTokyoLandmarks.WHITE : 0xD2401E, 8);
        return m.take();
    }
    skyTower() {
        const m = this.model, { height, radius } = TurboTokyoLandmarks.TREE_TOWER, reach = (y) => 3.4 + (radius - 3.4) * Math.pow(1 - y / (height * 0.78), 1.35), rings = 17, posts = 9, color = 0xDCE6EE;
        m.pillar(5.6, 3.2, height * 0.77, 0, 0, 0, 0xB9C6D2, 12);
        for (let k = 0; k < rings; k++)
            for (let p = 0; p < posts; p++) {
                const y0 = height * 0.77 * k / rings, y1 = height * 0.77 * (k + 1) / rings, spot = (y, step) => { const a = (p + step) / posts * Math.PI * 2; return [Math.cos(a) * reach(y), y, Math.sin(a) * reach(y)]; };
                m.rod(spot(y0, 0), spot(y1, 0), 0.55, color);
                m.rod(spot(y0, k % 2), spot(y1, 1 - k % 2), 0.34, color);
            }
        [[0.54, 12, 15], [0.7, 8.5, 9]].forEach(([at, wide, tall]) => { m.pillar(wide * 0.6, wide, tall * 0.6, 0, height * at, 0, 0xEEF3F6, 20); m.pillar(wide * 1.01, wide * 0.92, tall * 0.4, 0, height * at + tall * 0.6, 0, 0x4C6A84, 20); });
        m.pillar(1.9, 0.7, height * 0.23, 0, height * 0.77, 0, 0xEEF3F6, 10);
        return m.take();
    }
}
TurboTokyoLandmarks.RED = 0xB5301F;
TurboTokyoLandmarks.WHITE = 0xF2EFE8;
TurboTokyoLandmarks.TILE = 0x4A4E55;
TurboTokyoLandmarks.TOWER = { height: 158, levels: 15, half: 21 };
TurboTokyoLandmarks.TREE_TOWER = { height: 330, radius: 17 };
class TurboHarborBridge {
    constructor(three, line, model) {
        this.three = three;
        this.line = line;
        this.model = model;
    }
    build(ends, towers, out) {
        const m = this.model, white = 0xEDF0F2;
        towers.forEach(i => {
            const legs = [1, -1].map(side => this.line.edgeAt(i, side * out, 0)), top = legs[0].y + TurboHarborBridge.TOP_M;
            legs.forEach(leg => { m.rod([leg.x, -9, leg.z], [leg.x, top, leg.z], 1.9, white, 8); m.rod([leg.x, -9, leg.z], [leg.x, 2.4, leg.z], 5, 0xB9B6AE, 8); });
            [-3.4, 15, 30, 41].forEach(up => m.rod([legs[0].x, legs[0].y + up, legs[0].z], [legs[1].x, legs[1].y + up, legs[1].z], up < 0 ? 1.6 : 1.1, white, 6));
        });
        [1, -1].forEach(side => { this.mainCable(towers[0], towers[1], side * out); this.backstay(towers[0], ends[0], side * out); this.backstay(towers[1], ends[1], side * out); });
        return m.take();
    }
    mainCable(from, to, out) {
        const { TOP_M, SAG_M, HANGERS } = TurboHarborBridge, a = this.line.edgeAt(from, out, 0), b = this.line.edgeAt(to, out, 0), at = (t, up) => { const p = a.clone().lerp(b, t); return [p.x, p.y + up, p.z]; }, lift = (t) => SAG_M + (TOP_M - SAG_M) * Math.pow(2 * t - 1, 2);
        this.model.cable(Array.from({ length: HANGERS + 1 }, (_, k) => at(k / HANGERS, lift(k / HANGERS))), 0.36, 0xF4F6F8);
        for (let k = 1; k < HANGERS; k++)
            this.model.rod(at(k / HANGERS, lift(k / HANGERS)), at(k / HANGERS, -1.2), 0.09, 0xDDE3E8, 4);
        this.model.rod(at(0, -1.2), at(1, -1.2), 0.5, 0xD3D8DC, 6);
    }
    backstay(tower, end, out) {
        const top = this.line.edgeAt(tower, out, TurboHarborBridge.TOP_M), foot = this.line.edgeAt(end, out + Math.sign(out) * TurboHarborBridge.ANCHOR_OUT_M, 0), way = Math.atan2(top.x - foot.x, top.z - foot.z), block = new this.three.BoxGeometry(3, 5.4, 6).rotateY(way).translate(foot.x, foot.y - 1.1, foot.z);
        this.model.rod([top.x, top.y, top.z], [foot.x, foot.y + 1.2, foot.z], 0.4, 0xF4F6F8, 8);
        this.model.add(block, 0xB9B6AE);
        this.model.rod([foot.x, foot.y - 3.4, foot.z], [foot.x, -4, foot.z], 1.5, 0xB9B6AE, 8);
    }
}
TurboHarborBridge.TOP_M = 44;
TurboHarborBridge.SAG_M = 5;
TurboHarborBridge.HANGERS = 28;
TurboHarborBridge.ANCHOR_OUT_M = 1.6;
class TurboPetals {
    constructor(three, fromX, sunset) {
        this.clock = { value: 0 };
        const { x, y, z } = TurboPetals.BOX, geometry = new three.BufferGeometry(), spots = new Float32Array(TurboPetals.COUNT * 3), seeds = new Float32Array(TurboPetals.COUNT);
        for (let k = 0; k < TurboPetals.COUNT; k++) {
            spots.set([Math.random() * x, Math.random() * y, Math.random() * z], k * 3);
            seeds[k] = Math.random() * 6.28;
        }
        geometry.setAttribute("position", new three.BufferAttribute(spots, 3));
        geometry.setAttribute("seed", new three.BufferAttribute(seeds, 1));
        this.points = new three.Points(geometry, new three.ShaderMaterial({
            transparent: true, depthWrite: false, toneMapped: false, uniforms: { clock: this.clock, dusk: sunset.uniforms.dusk },
            vertexShader: `
        attribute float seed;
        uniform float clock;
        varying float vTurn;
        varying float vShow;
        void main() {
          vec3 box = vec3(${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)});
          vec3 blown = position + vec3(clock * 1.7 + sin(clock * 0.9 + seed) * 1.4, -clock * 1.25, clock * 0.8 + cos(clock * 0.7 + seed) * 1.4);
          vec3 center = cameraPosition - box * 0.5;
          vec3 spot = center + mod(blown - center, box);
          vec4 seen = viewMatrix * vec4(spot, 1.0);
          vTurn = seed + clock * 2.4;
          vShow = smoothstep(${fromX.toFixed(1)}, ${(fromX + 60).toFixed(1)}, cameraPosition.x) * smoothstep(1.5, 5.0, -seen.z) * smoothstep(42.0, 26.0, -seen.z);
          gl_PointSize = projectionMatrix[1][1] * 95.0 / max(1.0, -seen.z);
          gl_Position = projectionMatrix * seen;
        }`,
            fragmentShader: `
        uniform float dusk;
        varying float vTurn;
        varying float vShow;
        void main() {
          vec2 at = gl_PointCoord - 0.5;
          float c = cos(vTurn), s = sin(vTurn);
          at = vec2(at.x * c - at.y * s, (at.x * s + at.y * c) * (1.6 + 1.1 * sin(vTurn * 1.3)));
          if (dot(at, at) > 0.12 || vShow < 0.02) discard;
          gl_FragColor = vec4(mix(vec3(1.0, 0.80, 0.87), vec3(0.95, 0.62, 0.62), dusk), vShow * 0.92);
        }`
        }));
        this.points.frustumCulled = false;
        this.points.renderOrder = TurboScenery.DRAW_LAST + 2;
    }
    blow(seconds) { this.clock.value = seconds % 3600; }
}
TurboPetals.COUNT = 420;
TurboPetals.BOX = { x: 70, y: 22, z: 70 };
