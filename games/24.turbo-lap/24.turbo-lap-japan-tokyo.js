"use strict";
class TurboTokyoSigns {
    constructor(tex) {
        this.tex = tex;
    }
    shops() {
        return this.tex.cityCanvas(1024, 512, (c, w, h) => TurboTokyoSigns.SHOPS.forEach((name, k) => {
            const cw = w / 8, ch = h / 2, x = (k % 8) * cw, y = Math.floor(k / 8) * ch, color = TurboTokyoSigns.COLORS[(k * 5) % 8];
            c.fillStyle = ["#5A4634", "#E9E2D2", "#3B3632", "#7A5B40"][k % 4];
            c.fillRect(x, y, cw, ch);
            const glass = c.createLinearGradient(0, y + 96, 0, y + ch);
            glass.addColorStop(0, "#F6DFA8");
            glass.addColorStop(1, "#8F7450");
            c.fillStyle = glass;
            c.fillRect(x + 8, y + 96, cw - 16, ch - 104);
            c.fillStyle = "#3A2C20";
            [0, 1, 2, 3].forEach(bar => c.fillRect(x + 8 + bar * (cw - 20) / 3, y + 96, 4, ch - 104));
            c.fillRect(x + 8, y + 196, cw - 16, 4);
            c.fillStyle = color;
            c.fillRect(x + 4, y + 10, cw - 8, 62);
            c.fillStyle = "#FFF8E8";
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.font = "bold " + (name.length > 3 ? 27 : 36) + "px " + TurboTokyoSigns.FONT;
            c.fillText(name, x + cw / 2, y + 43);
            if (k % 3 === 2)
                return;
            for (let flap = 0; flap < 4; flap++) {
                c.fillStyle = color;
                c.fillRect(x + 14 + flap * 26, y + 84, 23, 44);
                c.fillStyle = "rgba(255,255,255,0.75)";
                c.beginPath();
                c.arc(x + 25 + flap * 26, y + 106, 6, 0, 7);
                c.fill();
            }
        }));
    }
    boards() {
        return this.tex.cityCanvas(1024, 512, (c, w, h) => TurboTokyoSigns.BOARDS.forEach((name, k) => {
            const cw = w / 8, ch = h / 2, x = (k % 8) * cw, y = Math.floor(k / 8) * ch, dark = k % 3 !== 1, letters = [...name], gap = Math.min(66, (ch - 24) / letters.length);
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
        return this.tex.cityCanvas(1024, 1024, (c, w, h) => {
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
        return this.tex.cityCanvas(1024, 512, (c, w, h) => {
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
    balconies(wall, rail) {
        return this.tex.cityCanvas(512, 512, (c, w, h) => {
            c.fillStyle = wall;
            c.fillRect(0, 0, w, h);
            for (let row = 0; row < 5; row++)
                for (let column = 0; column < 4; column++) {
                    const x = column * w / 4, y = row * h / 5, glass = c.createLinearGradient(x, y, x + 90, y + 90);
                    glass.addColorStop(0, "#40535F");
                    glass.addColorStop(0.55, "#7E96A2");
                    glass.addColorStop(1, "#3A4A55");
                    c.fillStyle = "#8E877B";
                    c.fillRect(x + 9, y + 10, 110, 82);
                    c.fillStyle = glass;
                    c.fillRect(x + 16, y + 16, 96, 62);
                    c.fillStyle = "#E8E4DA";
                    c.fillRect(x + 62, y + 16, 4, 62);
                    if ((row * 3 + column * 5) % 4 === 0) {
                        c.fillStyle = ["#F2F2EE", "#C9D8E6", "#E8C9C4"][(row + column) % 3];
                        c.fillRect(x + 22, y + 34, 30, 32);
                    }
                    c.fillStyle = rail;
                    c.fillRect(x + 5, y + 60, 118, 34);
                    c.fillStyle = "rgba(60,55,48,0.35)";
                    c.fillRect(x + 5, y + 94, 118, 5);
                    for (let bar = 0; bar < 14; bar++)
                        c.fillRect(x + 9 + bar * 8.4, y + 65, 1.6, 27);
                }
        });
    }
    blossoms() {
        return this.tex.srgbCanvas(256, 256, (c, w, h) => {
            c.fillStyle = "#F6C3D4";
            c.fillRect(0, 0, w, h);
            for (let k = 0; k < 2600; k++) {
                c.fillStyle = ["rgba(255,236,243,0.8)", "rgba(255,214,228,0.75)", "rgba(232,150,180,0.5)", "rgba(205,118,150,0.32)"][k % 4];
                c.beginPath();
                c.arc(TurboRandom.between(0, w), TurboRandom.between(0, h), TurboRandom.between(1.5, 5), 0, 7);
                c.fill();
            }
        }, [3, 3]);
    }
}
TurboTokyoSigns.SHOPS = ["ラーメン", "寿司", "うどん", "喫茶", "書店", "薬局", "花屋", "居酒屋", "天ぷら", "抹茶", "団子", "人形焼", "せんべい", "和菓子", "着物", "雑貨"];
TurboTokyoSigns.BOARDS = ["カラオケ", "ホテル", "居酒屋", "電器", "歯科", "書店", "ラーメン", "寿司", "喫茶室", "映画館", "時計店", "眼鏡", "ゲーム", "酒場", "焼肉", "銭湯"];
TurboTokyoSigns.COLORS = ["#C8372D", "#1F5FA8", "#1E7A4A", "#E08A1E", "#6B3A8C", "#22262C", "#C2185B", "#0F7F8C"];
TurboTokyoSigns.FONT = "\"Yu Gothic\", \"Noto Sans JP\", \"Malgun Gothic\", \"Nanum Gothic\", sans-serif";
class TurboRodModel extends TurboPaintedModel {
    rod(from, to, thick, hex, sides = 4) {
        const a = new this.three.Vector3(...from), b = new this.three.Vector3(...to), length = a.distanceTo(b), way = b.clone().sub(a).normalize();
        const turn = new this.three.Quaternion().setFromUnitVectors(new this.three.Vector3(0, 1, 0), way);
        this.add(new this.three.CylinderGeometry(thick, thick, length, sides, 1, true).applyQuaternion(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), hex);
    }
}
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
    constructor(line, model) {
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
        [1, -1].forEach(side => { this.cable(towers[0], towers[1], side * out, true); this.cable(towers[0], ends[0], side * out, false); this.cable(towers[1], ends[1], side * out, false); });
        return m.take();
    }
    cable(from, to, out, sagging) {
        const count = Math.max(4, Math.round(Math.abs(to - from) / TurboHarborBridge.HANGER_EVERY)), { TOP_M, SAG_M } = TurboHarborBridge;
        let before = null;
        for (let k = 0; k <= count; k++) {
            const t = k / count, edge = this.line.edgeAt(Math.round(from + (to - from) * t), out, 0), lift = sagging ? SAG_M + (TOP_M - SAG_M) * Math.pow(2 * t - 1, 2) : 1 + (TOP_M - 1) * Math.pow(1 - t, 1.5), at = [edge.x, edge.y + lift, edge.z];
            if (before)
                this.model.rod(before, at, 0.34, 0xF4F6F8, 5);
            if (k && k < count)
                this.model.rod(at, [edge.x, edge.y - 0.6, edge.z], 0.09, 0xDDE3E8, 3);
            before = at;
        }
    }
}
TurboHarborBridge.TOP_M = 44;
TurboHarborBridge.SAG_M = 5;
TurboHarborBridge.HANGER_EVERY = 5;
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
