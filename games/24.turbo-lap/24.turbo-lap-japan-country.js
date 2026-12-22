"use strict";
class TurboFujiLake {
    constructor(three, tex, sunset) {
        this.clock = { value: 0 };
        const { x, z, rx, rz, level } = TurboJapanPlan.LAKE, { FUJI } = TurboJapanPlan, { radius, height, rim, curve } = TurboFuji.SHAPE, end = Math.exp(-(radius - rim) / curve);
        this.mesh = new three.Mesh(new three.PlaneGeometry(rx * 2.5, rz * 2.6).rotateX(-Math.PI / 2).translate(x, level, z), new three.ShaderMaterial({
            toneMapped: false, uniforms: Object.assign({ clock: this.clock, ripples: { value: TurboIslandSea.choppyNormal(tex) } }, sunset.uniforms),
            vertexShader: `
        varying vec3 vSpot;
        void main() { vSpot = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
            fragmentShader: TurboSunset.SKY_GLSL + `
        uniform float clock;
        uniform sampler2D ripples;
        varying vec3 vSpot;
        float mountain(float away) { return ${height.toFixed(1)} * clamp((exp(-max(0.0, away - ${rim.toFixed(1)}) / ${curve.toFixed(1)}) - ${end.toFixed(5)}) / ${(1 - end).toFixed(5)}, 0.0, 1.0); }
        void main() {
          vec3 look = normalize(vSpot - cameraPosition);
          vec2 wide = texture2D(ripples, vSpot.xz * 0.011 + vec2(clock * 0.004, clock * 0.003)).xy, fine = texture2D(ripples, vSpot.xz * 0.043 - vec2(clock * 0.008, -clock * 0.006)).xy;
          vec2 tilt = (wide + fine - 1.0) * 0.085;
          vec3 mirrored = reflect(look, normalize(vec3(tilt.x, 1.0, tilt.y))); mirrored.y = abs(mirrored.y);
          vec3 color = mix(mix(dayHaze, vec3(0.16, 0.32, 0.66), smoothstep(0.0, 0.5, mirrored.y)), duskSky(mirrored) * 1.15, dusk);
          vec2 toPeak = vec2(${FUJI.x.toFixed(1)}, ${FUJI.z.toFixed(1)}) - vSpot.xz, flatWay = normalize(mirrored.xz);
          float along = dot(toPeak, flatWay), aside = abs(toPeak.x * flatWay.y - toPeak.y * flatWay.x), up = along * mirrored.y / length(mirrored.xz);
          float snow = smoothstep(0.44, 0.56, up / ${height.toFixed(1)} + sin(aside * 0.05) * 0.035);
          vec3 slope = mix(mix(vec3(0.20, 0.23, 0.15), vec3(0.30, 0.20, 0.19), dusk), mix(vec3(0.85, 0.90, 0.98), vec3(0.95, 0.72, 0.68), dusk), snow);
          color = mix(color, slope, step(0.0, along) * smoothstep(0.0, 14.0, mountain(aside) - up) * 0.88);
          color = mix(mix(vec3(0.03, 0.15, 0.19), vec3(0.05, 0.07, 0.13), dusk), color, 0.3 + 0.6 * pow(1.0 - max(-look.y, 0.0), 3.0));
          float glint = max(dot(mirrored, sunDirection), 0.0);
          color += mix(vec3(0.8), vec3(1.0, 0.55, 0.25), dusk) * pow(glint, 300.0) * 0.7;
          gl_FragColor = vec4(min(color, vec3(1.0)), 1.0);
          #include <colorspace_fragment>
        }`
        }));
    }
    flow(seconds) { this.clock.value = seconds % 3600; }
}
class TurboTeaFields {
    constructor(three, line, groundAt, sideOf) {
        this.three = three;
        this.line = line;
        this.groundAt = groundAt;
        this.sideOf = sideOf;
    }
    covers(x, z) { return x > -345 && x < -65 && this.line.near(x, z, 68) && this.groundAt(x, z) < 18; }
    rows() {
        const from = this.line.indexAt(TurboTeaFields.STRETCH.from), to = this.line.indexAt(TurboTeaFields.STRETCH.to), fields = [];
        for (let i = from; i < to; i += TurboTeaFields.PATH_EVERY)
            TurboTeaFields.SIDES.forEach(plan => { const field = this.field(i, Math.min(to, i + TurboTeaFields.PATH_EVERY - 2), plan); if (field)
                fields.push(field); });
        return fields;
    }
    field(from, to, plan) {
        const spots = [], uvs = [], colors = [], index = [], outline = TurboTeaFields.OUTLINE, across = outline.length;
        for (let off = plan.from; off < plan.to; off += TurboTeaFields.ROW_M) {
            let before = -1;
            for (let i = from; i <= to; i += 2) {
                const side = this.sideOf(plan.side < 0, i), center = this.line.edgeAt(i, side * off, 0), first = spots.length / 3;
                if (this.line.near(center.x, center.z, off - 1.5)) {
                    before = -1;
                    continue;
                }
                const lift = this.groundAt(center.x, center.z), bush = 0.93 + 0.14 * Math.random();
                outline.forEach(([aside, up, light], k) => { const e = this.line.edgeAt(i, side * (off + aside), 0); spots.push(e.x, lift + up * bush, e.z); uvs.push(k / 2, i * this.line.step / 2); const fresh = Math.max(0, light - 0.7); colors.push(light * 1.5 + fresh * 1.1, light * 1.9 + fresh * 0.9, light * 0.9); });
                if (before >= 0)
                    for (let k = 0; k < across - 1; k++) {
                        const a = before + k, b = first + k;
                        index.push(a, b, a + 1, a + 1, b, b + 1);
                    }
                before = first;
            }
        }
        if (!index.length)
            return null;
        const geometry = new this.three.BufferGeometry(), put = (name, from, size) => geometry.setAttribute(name, new this.three.Float32BufferAttribute(from, size));
        put("position", spots, 3);
        put("uv", uvs, 2);
        put("color", colors, 3);
        geometry.setIndex(index);
        geometry.computeVertexNormals();
        const normal = geometry.attributes.normal;
        for (let k = 0; k < normal.count; k++)
            if (normal.getY(k) < 0)
                normal.setXYZ(k, -normal.getX(k), -normal.getY(k), -normal.getZ(k));
        return geometry;
    }
}
TurboTeaFields.STRETCH = { from: 0.479, to: 0.556 };
TurboTeaFields.SIDES = [{ side: -1, from: 19, to: 64 }, { side: 1, from: 19, to: 44 }];
TurboTeaFields.ROW_M = 2.5;
TurboTeaFields.PATH_EVERY = 20;
TurboTeaFields.OUTLINE = [[-0.95, -0.2, 0.34], [-0.82, 0.62, 0.72], [0, 0.98, 1.12], [0.82, 0.62, 0.8], [0.95, -0.2, 0.34]];
class TurboFarmPictures {
    constructor(tex) {
        this.tex = tex;
    }
    picture() {
        const draws = [this.thatch, this.attic, this.shoji, this.tiles, this.store, this.stones, this.boards, this.plaster];
        return this.tex.scaledCanvas(1024, 512, 0.75, c => draws.forEach((draw, k) => { c.save(); c.translate(k % 4 * 256, Math.floor(k / 4) * 256); c.beginPath(); c.rect(0, 0, 256, 256); c.clip(); draw.call(this, c); c.restore(); }));
    }
    fill(c, color) { c.fillStyle = color; c.fillRect(0, 0, 256, 256); }
    thatch(c) {
        this.fill(c, "#7D6A4C");
        for (let k = 0; k < 2600; k++) {
            const light = TurboRandom.between(-34, 40);
            c.strokeStyle = `rgba(${125 + light},${106 + light},${76 + light * 0.8},0.7)`;
            c.lineWidth = TurboRandom.between(1, 2.4);
            const x = Math.random() * 256, y = Math.random() * 256;
            c.beginPath();
            c.moveTo(x, y);
            c.lineTo(x + TurboRandom.between(-3, 3), y + TurboRandom.between(12, 34));
            c.stroke();
        }
        c.fillStyle = "rgba(44,32,18,0.3)";
        for (let y = 52; y < 256; y += 64)
            c.fillRect(0, y, 256, 6);
        const moss = c.createLinearGradient(0, 0, 0, 90);
        moss.addColorStop(0, "rgba(88,104,52,0.5)");
        moss.addColorStop(1, "rgba(88,104,52,0)");
        c.fillStyle = moss;
        c.fillRect(0, 0, 256, 90);
    }
    attic(c) {
        this.fill(c, "#6A4C35");
        for (let x = 0; x < 256; x += 12) {
            c.fillStyle = "rgba(30,18,10," + TurboRandom.between(0.05, 0.35).toFixed(2) + ")";
            c.fillRect(x, 0, 11, 256);
        }
        c.fillStyle = "#3D2A1C";
        [84, 160, 236].forEach(y => c.fillRect(0, y, 256, 10));
        const window = (x, y, w, h) => { c.fillStyle = "#33231A"; c.fillRect(x - 5, y - 5, w + 10, h + 10); const light = c.createLinearGradient(0, y, 0, y + h); light.addColorStop(0, "#FFE9BC"); light.addColorStop(1, "#F2B565"); c.fillStyle = light; c.fillRect(x, y, w, h); c.fillStyle = "#5A3D28"; for (let bar = 1; bar < 4; bar++)
            c.fillRect(x + bar * w / 4 - 1.5, y, 3, h); c.fillRect(x, y + h / 2 - 1.5, w, 3); };
        window(112, 104, 32, 44);
        [72, 112, 152].forEach(x => window(x, 180, 32, 46));
    }
    shoji(c) {
        this.fill(c, "#EFE3C8");
        c.fillStyle = "#4A3222";
        [0, 122, 244].forEach(x => c.fillRect(x, 0, 12, 256));
        c.fillRect(0, 0, 256, 14);
        c.fillRect(0, 62, 256, 9);
        c.fillRect(0, 238, 256, 18);
        [16, 138].forEach((x, k) => { const light = c.createLinearGradient(0, 72, 0, 238); light.addColorStop(0, k ? "#FFE7B4" : "#FFDFA4"); light.addColorStop(1, "#F5BE72"); c.fillStyle = light; c.fillRect(x, 72, 102, 166); c.fillStyle = "#6B4A32"; for (let a = 0; a <= 6; a++)
            c.fillRect(x + a * 17 - 1, 72, a % 3 ? 2.5 : 6, 166); for (let b = 0; b < 5; b++)
            c.fillRect(x, 72 + b * 28, 102, 2.5); c.fillStyle = "#7A573B"; c.fillRect(x, 206, 102, 32); });
    }
    tiles(c) { this.fill(c, "#59616B"); for (let x = 0; x < 256; x += 25.6) {
        const rib = c.createLinearGradient(x, 0, x + 25.6, 0);
        rib.addColorStop(0, "#343B45");
        rib.addColorStop(0.35, "#8D97A3");
        rib.addColorStop(0.6, "#616A75");
        rib.addColorStop(1, "#303640");
        c.fillStyle = rib;
        c.fillRect(x, 0, 25.7, 256);
    } c.fillStyle = "rgba(20,24,32,0.5)"; for (let y = 22; y < 256; y += 25.6)
        c.fillRect(0, y, 256, 4); }
    store(c) {
        this.fill(c, "#F1ECDF");
        c.fillStyle = "#3A3F47";
        c.fillRect(0, 150, 256, 106);
        c.strokeStyle = "#E9E4D6";
        c.lineWidth = 6;
        for (let k = -256; k < 256; k += 36) {
            c.beginPath();
            c.moveTo(k, 256);
            c.lineTo(k + 106, 150);
            c.moveTo(k + 106, 256);
            c.lineTo(k, 150);
            c.stroke();
        }
        c.fillStyle = "#4B4A48";
        c.fillRect(92, 48, 72, 66);
        c.fillStyle = "#26282C";
        c.fillRect(102, 58, 52, 46);
        c.fillStyle = "#4B4A48";
        [118, 134].forEach(x => c.fillRect(x, 58, 4, 46));
    }
    stones(c) { this.fill(c, "#4A463E"); for (let y = 0; y < 256; y += 42)
        for (let x = (y / 42 % 2) * -24; x < 256;) {
            const wide = TurboRandom.between(34, 66), light = TurboRandom.between(120, 170);
            c.fillStyle = `rgb(${light},${light * 0.96},${light * 0.87})`;
            c.beginPath();
            c.ellipse(x + wide / 2, y + 21, wide / 2 - 2, 19, 0, 0, 7);
            c.fill();
            x += wide;
        } }
    boards(c) { this.fill(c, "#5A402C"); for (let y = 0; y < 256; y += 22) {
        c.fillStyle = "rgba(24,14,8," + TurboRandom.between(0.05, 0.32).toFixed(2) + ")";
        c.fillRect(0, y, 256, 20);
        c.fillStyle = "#2B1C12";
        c.fillRect(0, y + 20, 256, 2);
    } }
    plaster(c) { this.fill(c, "#EDE5D2"); }
}
TurboFarmPictures.CELL = { thatch: 0, attic: 1, shoji: 2, tiles: 3, store: 4, stones: 5, boards: 6, plaster: 7 };
class TurboFarmVillage {
    constructor(three, model, groundAt) {
        this.three = three;
        this.model = model;
        this.groundAt = groundAt;
        const { tiles, plaster, boards } = TurboFarmPictures.CELL;
        this.roofs = new TurboRoofModel(three, 4, 2, { roof: tiles, face: plaster, edge: tiles, under: boards, gold: tiles });
    }
    houses() {
        return TurboFarmVillage.HOUSES.map(([x, z, turn, size], k) => { if (k % 3 === 1)
            this.tiledHouse();
        else
            this.thatchedHouse(); this.storehouse(k % 2 ? 13.5 : -13.5, -4.5); this.yard(k % 2 ? -1 : 1); return this.roofs.take(new this.three.Matrix4().makeRotationY(turn).scale(new this.three.Vector3(size, size, size)).setPosition(x, Math.max(TurboJapanPlan.LAKE.level, this.groundAt(x, z)) - 0.1, z)); });
    }
    near(x, z) { return TurboFarmVillage.HOUSES.some(house => Math.hypot(house[0] - x, house[1] - z) < TurboFarmVillage.CLEAR_M); }
    thatchedHouse() {
        const m = this.roofs, { thatch, attic, shoji, stones, boards } = TurboFarmPictures.CELL, half = 7.6, deep = 4.9, wall = 3, ridge = 12.6, slope = [[6.7, 2.3], [5.1, 5.3], [3.3, 8.6], [1.5, 11.6], [0, ridge]], thick = 0.85;
        m.block(half * 2 + 1.4, 2.2, deep * 2 + 1.4, 0, -1.8, 0, stones, stones, 0.9, 5);
        m.walls(half, deep, 0.4, wall, shoji, 5, 1);
        m.block(half * 2 + 0.6, 0.3, 1.7, 0, 0.45, deep + 0.85, boards, boards, 1.1, 4);
        [-1, -0.34, 0.34, 1].forEach(at => m.beam([at * half, 0.5, deep + 1.5], [at * half, 3.6, deep + 1.2], 0.28, boards, 1.1));
        [-1, 1].forEach(side => {
            for (let k = 0; k < slope.length - 1; k++) {
                const [z0, y0] = slope[k], [z1, y1] = slope[k + 1], long = half + 1.5;
                [-1, 0].forEach(piece => m.quad([piece * long, y0, side * z0], [(piece + 1) * long, y0, side * z0], [(piece + 1) * long, y1, side * z1], [piece * long, y1, side * z1], thatch, 0.92 + k * 0.05, [0, k / 4], [1, (k + 1) / 4]));
                [-1, 1].forEach(end => {
                    const x = end * long, inner = end * (half + 0.1);
                    m.quad([x, y0 - thick, side * (z0 - 0.35)], [x, y1 - thick * 1.3, side * Math.max(0, z1 - 0.35)], [x, y1, side * z1], [x, y0, side * z0], thatch, 0.66, [0, 0], [1, 0.25]);
                    m.quad([inner, y0 - thick, side * (z0 - 0.35)], [inner, y1 - thick * 1.3, side * Math.max(0, z1 - 0.35)], [x, y1 - thick * 1.3, side * Math.max(0, z1 - 0.35)], [x, y0 - thick, side * (z0 - 0.35)], thatch, 0.45);
                    const u = (z) => 0.5 + side * z / 12, v = (y) => (y - 2.6) / 10;
                    [[z0, 2.6], [0, 2.6], [z1, y1], [z0, 2.6], [z1, y1], [z0, y0 + 0.3]].forEach(([z, y]) => m.corner(attic, 1, [end * half, y - 0.2, side * z], u(z), v(y)));
                });
            }
            m.quad([-half - 1.5, slope[0][1] - thick, side * 6.35], [half + 1.5, slope[0][1] - thick, side * 6.35], [half + 1.5, slope[0][1], side * 6.7], [-half - 1.5, slope[0][1], side * 6.7], thatch, 0.62);
            m.quad([-half - 1.5, 1.45, side * 6.35], [half + 1.5, 1.45, side * 6.35], [half + 1.5, 3.2, side * deep], [-half - 1.5, 3.2, side * deep], boards, 0.6);
        });
        m.block(half * 2 + 3.4, 0.7, 1.4, 0, ridge - 0.25, 0, boards, thatch, 0.85, 4);
        for (let k = -3; k <= 3; k++)
            [-1, 1].forEach(side => m.beam([k * 2.3, ridge + 1.1, -side * 0.5], [k * 2.3, ridge - 1.1, side * 1.5], 0.26, boards, 1.2));
    }
    tiledHouse() {
        const m = this.roofs, { shoji, stones, boards, plaster } = TurboFarmPictures.CELL;
        m.block(17, 2.2, 12, 0, -1.8, 0, stones, stones, 0.9, 5);
        m.walls(7.8, 5.2, 0.4, 3.2, shoji, 5, 1);
        m.block(16, 0.3, 1.7, 0, 0.45, 6, boards, boards, 1.1, 4);
        m.skirt(7.8, 5.2, 1.9, 3.7, 6.2, 3.4, 1.7, 0.45, 0.35);
        m.walls(6.2, 3.4, 5.2, 0.7, plaster, 12, 0.9);
        [1, 3].forEach(side => m.gable(side, 4.4, 3.6, 0, 5.6, 7.1, 0, 0.42));
    }
    storehouse(x, z) {
        const m = this.roofs, { store, stones, tiles } = TurboFarmPictures.CELL, a = 2.4, b = 3.2, high = 4.6;
        m.block(a * 2 + 0.6, 2, b * 2 + 0.6, x, -1.7, z, stones, stones, 0.9, 2);
        m.block(a * 2, high, b * 2, x, 0.3, z, store, tiles, 1, 1);
        [-1, 1].forEach(side => { m.quad([x + side * (a + 0.7), high - 0.1, z - b - 0.7], [x + side * (a + 0.7), high - 0.1, z + b + 0.7], [x, high + 2.4, z + b + 0.7], [x, high + 2.4, z - b - 0.7], tiles, side > 0 ? 1.05 : 0.9); [0, a].forEach((_, end) => { const front = z + (end ? 1 : -1) * b; [[x - a, high + 0.2], [x + a, high + 0.2], [x, high + 2.3]].forEach(([px, py], k) => m.corner(TurboFarmPictures.CELL.plaster, 0.95, [px, py, front], k / 2, 0.5)); }); });
        m.beam([x, high + 2.5, z - b - 0.8], [x, high + 2.5, z + b + 0.8], 0.5, tiles, 1.2);
    }
    yard(way) { const m = this.roofs, { stones, boards } = TurboFarmPictures.CELL; m.block(13, 2.4, 0.9, way * 6, -1.4, 13.5, stones, stones, 1, 5); m.block(6, 2.4, 0.9, -way * 9.5, -1.4, 13.5, stones, stones, 1, 2); for (let k = 0; k < 4; k++)
        m.block(3.4 - k * 0.5, 0.5, 1.2, -way * 9.6, 0.1 + k * 0.5, 4.4, boards, boards, 1.2); }
    torii() {
        const m = this.model, red = 0xD8432A, { x, z, size } = TurboFarmVillage.TORII;
        [-1, 1].forEach(side => { m.rod([side * 4.3, -3, 0], [side * 3.9, 8.2, 0], 0.42, red, 10); m.box(1.3, 0.8, 1.3, side * 4.2, 0, 0, 0x2B2726); [-1, 1].forEach(way => m.rod([side * 4.2, -3, way * 2.2], [side * 4.05, 3.9, way * 1.9], 0.22, red, 8)); m.box(0.4, 0.45, 4.4, side * 4.08, 2.9, 0, red); });
        m.box(10.4, 0.6, 0.5, 0, 6.3, 0, red);
        m.box(1, 1.3, 0.3, 0, 6.9, 0.1, 0x2B2726);
        for (let k = -6; k <= 6; k++) {
            const lift = Math.pow(Math.abs(k) / 6, 2.4) * 0.95;
            m.box(1.08, 0.55, 0.8, k, 8.1 + lift, 0, red);
            m.box(1.1, 0.42, 1.15, k, 8.65 + lift, 0, 0x2B2726);
        }
        return m.take(new this.three.Matrix4().makeRotationY(1.15).scale(new this.three.Vector3(size, size, size)).setPosition(x, TurboJapanPlan.LAKE.level, z));
    }
}
TurboFarmVillage.HOUSES = [[-352, -168, 0.9, 1.15], [-360, -235, 1.5, 1.05], [-305, -296, 2.2, 1.2], [-247, -316, 2.7, 1.1], [-178, -318, 3.1, 1.25], [-111, -316, 3.4, 1.1], [-51, -284, 3.8, 1.15], [-18, -232, 4.4, 1.1], [-8, -178, 4.9, 1.15]];
TurboFarmVillage.TORII = { x: -236, z: -172, size: 1.7 };
TurboFarmVillage.CLEAR_M = 19;
