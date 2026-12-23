"use strict";
class TurboPudongSkyline {
    constructor(three, model) {
        this.three = three;
        this.model = model;
        this.lights = [];
    }
    raise(kind, x, z, y) {
        const make = { spiral: () => this.spiral(x), opener: () => this.opener(x), pagoda: () => this.pagoda(x), orbs: () => this.orbs() };
        make[kind]();
        return this.model.take(new this.three.Matrix4().makeTranslation(x, y, z));
    }
    tower(x, z, y, w, d, tall, yaw) {
        const { CELL } = TurboShanghaiFacades, { NEON, MODULE_M } = TurboPudongSkyline, m = this.model, cell = [CELL.blue, CELL.gold, CELL.dark, CELL.silver, CELL.blue][Math.floor(Math.random() * 5)], tint = [0xFFFFFF, 0xDCE8FF, 0xFFE8CC, 0xC8D4E8][Math.floor(Math.random() * 4)], neon = NEON[Math.floor(Math.random() * 6)], kind = Math.floor(Math.random() * 6), bay = MODULE_M / 4;
        if (kind === 0) {
            const cut = tall * 0.62;
            m.wrap(w, cut, d, 0, 0, 0, cell, cell, tint, MODULE_M, bay);
            m.lid(w, d, 0, cut, 0);
            m.wrap(w * 0.72, tall - cut, d * 0.72, 0, cut, 0, cell, cell, tint, MODULE_M, bay);
            this.crown(w * 0.72, d * 0.72, tall, neon);
        }
        else if (kind === 1) {
            const rings = [[1, 0], [1, 0.7], [0.86, 0.88], [0.6, 1]].map(([size, up]) => TurboShanghaiModel.square(w * size, d * size, tall * up));
            this.climb(rings, cell, tint);
            m.post(1, 0.1, tall * 0.16, 0, tall, 0, neon, 5, 1.2, true);
        }
        else if (kind === 2) {
            const steps = Math.max(2, Math.round(tall / MODULE_M));
            m.loft(Array.from({ length: steps + 1 }, (_, k) => TurboShanghaiModel.ring(12, w * 0.56, tall * k / steps)), cell, tint, 3);
            m.post(w * 0.57, w * 0.57, 1.6, 0, tall - 1, 0, neon, 12, 1.2, true);
            m.dome(w * 0.5, w * 0.22, 0, tall, 0, 0x5A6A8A);
        }
        else if (kind === 3) {
            const top = TurboShanghaiModel.square(w, d, tall);
            [0, 1].forEach(k => { top[k][1] = tall * 0.9; });
            this.climb([TurboShanghaiModel.square(w, d, 0), top], cell, tint);
            m.bar(top[0], top[1], 0.7, neon, 1.3);
            m.bar(top[3], top[2], 0.7, neon, 1.3);
            m.bar(top[0], top[3], 0.7, neon, 1.3);
            m.bar(top[1], top[2], 0.7, neon, 1.3);
        }
        else {
            m.wrap(w, tall, d, 0, 0, 0, cell, cell, tint, MODULE_M, bay);
            this.crown(w, d, tall, neon);
            if (kind === 4)
                [-1, 1].forEach(side => m.slab(0.9, tall, 0.9, side * w / 2, 0, d / 2, neon, 0.9, true));
        }
        if (tall > 70 && Math.random() < 0.3)
            m.face([-w * 0.32, tall * 0.52, d / 2 + 0.6], [1, 0, 0], [0, 1, 0], w * 0.64, w * 0.64, CELL.screen, 0xFFFFFF, w * 0.64);
        this.lights.push({ x, wide: w, tall, hex: neon });
        return m.take(new this.three.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
    }
    climb(rings, cell, tint) {
        const { MODULE_M } = TurboPudongSkyline;
        for (let r = 0; r < rings.length - 1; r++) {
            const low = rings[r], high = rings[r + 1], steps = Math.max(1, Math.round((high[2][1] - low[2][1]) / MODULE_M));
            this.model.loft(Array.from({ length: steps + 1 }, (_, k) => low.map((spot, n) => spot.map((value, axis) => value + (high[n][axis] - value) * k / steps))), cell, tint);
        }
    }
    crown(w, d, y, neon) { this.model.lid(w, d, 0, y, 0); this.model.slab(w + 0.8, 1.3, d + 0.8, 0, y - 1, 0, neon, 1.15, true); this.model.slab(w * 0.5, 7, d * 0.5, 0, y, 0, 0x4A566E, 0.8); }
    spiral(x) {
        const { CELL } = TurboShanghaiFacades, m = this.model, tall = 292, steps = 18, ring = (k, grow = 0) => { const t = k / steps, size = (25 + grow) * (1 - 0.46 * t), turn = t * 2.1; return Array.from({ length: 12 }, (_, n) => { const a = n * Math.PI / 6 + turn, r = size * (n % 4 === 0 ? 1.12 : n % 4 === 2 ? 0.84 : 0.95) * (n === 0 ? 0.82 : 1); return [Math.sin(a) * r, tall * t, Math.cos(a) * r]; }); };
        m.loft(Array.from({ length: steps + 1 }, (_, k) => ring(k)), CELL.silver, 0xD8ECFF, 2, 1);
        for (let k = 0; k < steps; k++) {
            m.bar(ring(k, 0.6)[0], ring(k + 1, 0.6)[0], 0.8, 0xBFE8FF, 1.35);
            m.bar(ring(k, 0.4)[4], ring(k + 1, 0.4)[4], 0.5, 0x8FC8FF, 1.1);
        }
        m.loft([ring(steps, 0.4), ring(steps, 0.4).map((spot, n) => [spot[0] * 0.94, spot[1] + 6 + n * 0.9, spot[2] * 0.94])], CELL.plain, 0xDFF4FF);
        this.lights.push({ x, wide: 44, tall, hex: 0x9FDCFF });
    }
    opener(x) {
        const { CELL } = TurboShanghaiFacades, m = this.model, tall = 236, neck = 0.86, at = (t) => TurboShanghaiModel.square(41 - 3 * t, 41 - 30 * t, tall * t);
        this.climb([at(0), at(neck)], CELL.blue, 0xC4DCFF);
        [-1, 1].forEach(side => { const leg = (t, wide) => { const deep = 41 - 30 * t; return TurboShanghaiModel.square(wide, deep, tall * t, side * (19 - wide / 2)); }; m.loft([leg(neck, 11), leg(0.96, 6)], CELL.silver, 0xDCE8FF); });
        m.loft([at(0.96), at(1)], CELL.silver, 0xDCE8FF);
        m.lid(38, 11, 0, tall, 0);
        m.slab(38.6, 1.2, 12, 0, tall, 0, 0xFFFFFF, 1.3, true);
        [-1, 1].forEach(side => { m.bar([side * 20.6, 0, 20.6], [side * 19.1, tall, 5.6], 0.7, 0xCFE4FF, 1.25); m.bar([side * 8, tall * neck, 7.8], [side * 13, tall * 0.96, 6.3], 0.6, 0xFFFFFF, 1.3); });
        m.bar([-8, tall * neck, 7.8], [8, tall * neck, 7.8], 0.6, 0xFFFFFF, 1.3);
        m.bar([-13, tall * 0.96, 6.3], [13, tall * 0.96, 6.3], 0.6, 0xFFFFFF, 1.3);
        this.lights.push({ x, wide: 40, tall, hex: 0xA8D0FF });
    }
    pagoda(x) {
        const { CELL } = TurboShanghaiFacades, m = this.model, ring = (size, y) => [[-1, 0.6], [-0.6, 1], [0.6, 1], [1, 0.6], [1, -0.6], [0.6, -1], [-0.6, -1], [-1, -0.6]].map(([a, b]) => [a * size, y, b * size]);
        let y = 0, size = 19.5, tall = 38;
        for (let tier = 0; tier < 11; tier++) {
            const parts = Math.max(1, Math.round(tall / 13));
            m.loft(Array.from({ length: parts + 1 }, (_, k) => ring(size * (1 + 0.05 * k / parts), y + tall * k / parts)), CELL.gold, 0xFFF0CC, 1, 2);
            m.loft([ring(size * 1.05, y + tall), ring(size * 1.12, y + tall + 0.9), ring(size * 0.9, y + tall + 2.4)], CELL.plain, 0xFFD88E);
            y += tall + 1.4;
            tall = Math.max(5, tall * 0.76);
            size *= tier < 6 ? 0.965 : 0.84;
        }
        m.post(size * 0.7, 0.5, 11, 0, y, 0, 0xFFE8B4, 8, 1.2, true);
        m.post(0.6, 0.1, 17, 0, y + 9, 0, 0xFFF4D8, 5, 1.3, true);
        this.lights.push({ x, wide: 36, tall: y, hex: 0xFFCF7A });
    }
    orbs() {
        const { CELL } = TurboShanghaiFacades, m = this.model, { three } = this, globe = (x, r, hex) => { m.solid(new three.SphereGeometry(r, 18, 12).translate(x, r * 0.86, 0), hex, 0.75); for (let k = 0; k < 5; k++) {
            const a = k * Math.PI / 5;
            m.solid(new three.TorusGeometry(r + 0.12, 0.22, 4, 26).rotateY(a).translate(x, r * 0.86, 0), 0xE4F4FF, 0.95, true);
        } };
        m.wrap(56, 13.2, 20, 0, 0, 0, CELL.giant, CELL.windows, 0xFFF2DC, 13.2);
        m.lid(56, 20, 0, 13.2, 0);
        m.slab(57, 0.9, 21, 0, 13, 0, 0xFFE2AC, 1.2, true);
        globe(-31, 13, 0x4A78E0);
        globe(31, 9.5, 0x8A5AE0);
    }
}
TurboPudongSkyline.STARS = [["spiral", 1575, 1215], ["opener", 1486, 1238], ["pagoda", 1654, 1262], ["orbs", 1716, 1420], ["spiral", 2080, 1300], ["pagoda", 1965, 1330]];
TurboPudongSkyline.NEON = [0x7FD0FF, 0xFF8AD0, 0xFFD27A, 0x9CFFE0, 0xC4A6FF, 0xFFFFFF];
TurboPudongSkyline.MODULE_M = 26;
class TurboPearlTower {
    constructor(three, model) {
        this.three = three;
        this.model = model;
    }
    body() {
        const { LEGS: { apart, thick }, PURPLE } = TurboPearlTower, m = this.model, { CELL } = TurboShanghaiFacades;
        m.post(34, 33, 4, 0, -2, 0, 0x8A7AB8, 32);
        m.loft([TurboShanghaiModel.ring(24, 26, 2), TurboShanghaiModel.ring(24, 24, 9)], CELL.shops, 0xFFE8F4);
        m.dome(24, 5, 0, 9, 0, 0x5A4A9A, 1.1);
        m.post(34.4, 34.4, 0.7, 0, 1.8, 0, 0xFF9CDC, 32, 1.2, true);
        for (let k = 0; k < 3; k++) {
            const a = k * Math.PI * 2 / 3 + 0.5, x = Math.sin(a), z = Math.cos(a);
            for (let part = 0; part < 6; part++)
                m.post(thick, thick, 28, x * apart, part * 28 + 2, z * apart, [0xFFA8E0, 0xE49CFF, PURPLE, 0xA894FF, 0xC49CFF, 0xFFA8E0][part], 12, 1.05);
            m.bar([Math.sin(a + 1.05) * 38, 0, Math.cos(a + 1.05) * 38], [Math.sin(a + 1.05) * 9, 50, Math.cos(a + 1.05) * 9], 2.2, 0xD8A8FF, 0.85, 10);
            [0, 1].forEach(line => m.bar([x * (apart + thick + 0.1), 8 + line * 72, z * (apart + thick + 0.1)], [x * (apart + thick + 0.1), 40 + line * 118, z * (apart + thick + 0.1)], 0.32, 0xFFFFFF, 1.2));
        }
        [86, 101, 116, 131, 146].forEach(y => m.solid(new this.three.SphereGeometry(4.6, 14, 10).translate(0, y, 0), 0xFF8AD0, 1.3));
        [79, 93, 108, 123, 138, 153].forEach(y => m.post(13, 13, 1.5, 0, y, 0, 0xFFC4EC, 24, 1.15, true));
        m.post(4.6, 3.4, 32, 0, 184, 0, 0xE0B4FF, 12, 1.05);
        [[56, 18.6, 1.9], [59.5, 18.4, 0.7], [169, 16, 1.7], [172.4, 15.8, 0.6]].forEach(([y, r, tall]) => m.post(r, r, tall, 0, y, 0, 0xFFF0C8, 32, 1.3, true));
        [[221, 1.9, 1.5, 24], [245, 1.1, 0.8, 26], [271, 0.6, 0.1, 30]].forEach(([y, r0, r1, tall], k) => m.post(r0, r1, tall, 0, y, 0, [0xFFB4E4, 0xFFFFFF, 0xFF7AC0][k], 7, 1.2, true));
        return m.take(new this.three.Matrix4());
    }
    balls() { return TurboPearlTower.BALLS.map(([r, y]) => new this.three.SphereGeometry(r, 32, 20).translate(0, y, 0)); }
}
TurboPearlTower.LEGS = { apart: 9.4, thick: 3.1 };
TurboPearlTower.BALLS = [[17, 58], [14.5, 172], [5.2, 216]];
TurboPearlTower.PURPLE = 0xB48CFF;
class TurboShanghaiPictures {
    constructor(tex) {
        this.tex = tex;
    }
    ball() {
        return this.tex.cityCanvas(1024, 512, (c, w, h) => {
            const glow = c.createLinearGradient(0, 0, 0, h);
            [["#4A1890", 0], ["#C42A9C", 0.34], ["#FF5AA8", 0.5], ["#A828B4", 0.68], ["#3A1688", 1]].forEach(([tone, stop]) => glow.addColorStop(stop, tone));
            c.fillStyle = glow;
            c.fillRect(0, 0, w, h);
            const cell = 32;
            for (let y = 0, row = 0; y < h; y += cell, row++)
                for (let x = -(row % 2) * cell / 2; x < w; x += cell) {
                    c.fillStyle = `rgba(${Math.random() < 0.5 ? "255,190,240" : "90,20,140"},${(Math.random() * 0.34).toFixed(2)})`;
                    c.beginPath();
                    c.moveTo(x, y + cell);
                    c.lineTo(x + cell / 2, y);
                    c.lineTo(x + cell, y + cell);
                    c.fill();
                    c.strokeStyle = "rgba(255,226,250,0.5)";
                    c.lineWidth = 1.6;
                    c.stroke();
                    c.fillStyle = "#FFFFFF";
                    c.beginPath();
                    c.arc(x + cell / 2, y, 2.6, 0, 7);
                    c.fill();
                }
            c.fillStyle = "#2A1040";
            c.fillRect(0, h / 2 - 26, w, 44);
            for (let x = 0; x < w; x += 16) {
                c.fillStyle = Math.random() < 0.8 ? "#FFE9A8" : "#B87ACC";
                c.fillRect(x + 2, h / 2 - 20, 12, 32);
            }
        });
    }
    reflection(lights) {
        const { x: left, wide, tall } = TurboShanghaiPictures.REFLECTION;
        return this.tex.cityCanvas(1024, 256, (c, w, h) => {
            c.fillStyle = "#05070E";
            c.fillRect(0, 0, w, h);
            const shore = c.createLinearGradient(0, h, 0, h - 46);
            shore.addColorStop(0, "#C98A4A");
            shore.addColorStop(1, "rgba(60,30,40,0)");
            c.fillStyle = shore;
            c.fillRect(0, h - 46, w, 46);
            lights.forEach(light => {
                const x = (light.x - left) / wide * w, half = light.wide / wide * w / 2, up = light.tall / tall * h, tone = "#" + light.hex.toString(16).padStart(6, "0"), body = c.createLinearGradient(0, h, 0, h - up);
                body.addColorStop(0, tone);
                body.addColorStop(0.7, tone);
                body.addColorStop(1, "#FFFFFF");
                c.globalAlpha = 0.34;
                c.fillStyle = body;
                c.fillRect(x - half, h - up, half * 2, up);
                c.globalAlpha = 0.9;
                c.fillStyle = tone;
                c.fillRect(x - half, h - up, half * 2, 5);
                for (let k = 0; k < up * half / 26; k++) {
                    c.globalAlpha = TurboRandom.between(0.3, 0.9);
                    c.fillStyle = k % 3 ? "#FFE2A8" : "#CFE6FF";
                    c.fillRect(x + TurboRandom.between(-half, half), h - Math.random() * up, 3, 2.4);
                }
            });
            c.globalAlpha = 1;
        });
    }
}
TurboShanghaiPictures.REFLECTION = { x: 1000, wide: 1300, tall: 330 };
class TurboHuangpuWater {
    constructor(three) {
        this.three = three;
    }
    material(reflection) {
        const material = new this.three.MeshBasicMaterial({ map: reflection }), { x, wide, tall } = TurboShanghaiPictures.REFLECTION, { NORTH_BANK_Z } = TurboHuangpuWater;
        reflection.wrapS = reflection.wrapT = this.three.ClampToEdgeWrapping;
        material.onBeforeCompile = shader => {
            shader.vertexShader = "varying vec3 vWaterAt;\n" + shader.vertexShader.replace("#include <fog_vertex>", "#include <fog_vertex>\n\tvWaterAt = (modelMatrix * vec4(position, 1.0)).xyz;");
            shader.fragmentShader = "varying vec3 vWaterAt;\n" + shader.fragmentShader.replace("#include <map_fragment>", `
        vec3 waterLook = vWaterAt - cameraPosition; float waterFar = length(waterLook); waterLook /= waterFar;
        vec2 waterSpot = vWaterAt.xz; float waterCalm = 1.0 / (1.0 + waterFar * 0.006);
        vec2 waterTilt = vec2(sin(waterSpot.x * 0.9 + sin(waterSpot.y * 0.37) * 2.0) + sin(waterSpot.x * 0.31 - waterSpot.y * 0.53), sin(waterSpot.y * 1.1 + sin(waterSpot.x * 0.29) * 2.2) + 0.8 * sin(waterSpot.y * 0.43 + waterSpot.x * 0.17)) * vec2(0.02, 0.045) * waterCalm;
        vec3 waterWay = reflect(waterLook, normalize(vec3(waterTilt.x, 1.0, waterTilt.y))); waterWay.y = abs(waterWay.y);
        float waterReach = (vWaterAt.z - ${NORTH_BANK_Z.toFixed(1)}) / max(0.02, -waterWay.z);
        vec2 waterHit = vec2((vWaterAt.x + waterWay.x * waterReach - ${x.toFixed(1)}) / ${wide.toFixed(1)}, waterWay.y * waterReach / ${tall.toFixed(1)} + (1.0 - waterCalm) * (0.09 + 0.08 * sin(waterSpot.y * 0.7 + sin(waterSpot.x * 0.23) * 2.0)));
        vec3 waterCity = texture2D(map, waterHit, 1.5).rgb * step(waterHit.y, 0.98) * smoothstep(0.02, 0.16, -waterWay.z) * step(0.0, vWaterAt.z - ${NORTH_BANK_Z.toFixed(1)});
        vec3 waterBund = vec3(1.0, 0.56, 0.2) * 0.42 * smoothstep(0.24, 0.0, waterWay.y) * smoothstep(-0.1, 0.35, waterWay.z) * (0.55 + 0.45 * sin(vWaterAt.x * 0.21 + waterWay.x * 34.0));
        float waterSheen = 0.24 + 0.42 * pow(1.0 - abs(waterLook.y), 4.0);
        diffuseColor.rgb = vec3(0.008, 0.017, 0.032) + (waterCity + waterBund) * waterSheen;`);
        };
        material.customProgramCacheKey = () => "huangpu";
        return material;
    }
}
TurboHuangpuWater.NORTH_BANK_Z = 1430;
class TurboRiverBoat {
    constructor(model, three) {
        this.model = model;
        this.three = three;
    }
    body() {
        const m = this.model, { CELL } = TurboShanghaiFacades, hull = (y, w, long) => [[-w, y, -long], [-w, y, long * 0.6], [0, y, long], [w, y, long * 0.6], [w, y, -long]];
        m.loft([hull(-0.4, 3, 15), hull(2, 3.8, 17)].map(ring => ring.map(([x, y, z]) => [-x, y, -z])), CELL.plain, 0x8A2A22);
        m.slab(7.2, 0.3, 30, 0, 2, 1, 0x6A4A30);
        m.wrap(6.4, 3, 22, 0, 2.3, 1, CELL.arcade, CELL.arcade, 0xFFF0D0, 3, 2);
        m.slab(7.4, 0.35, 24, 0, 5.3, 1, 0xFFD27A, 1.3, true);
        m.wrap(5.2, 2.6, 15, 0, 5.6, 2, CELL.arcade, CELL.arcade, 0xFFF0D0, 2.6, 2);
        m.slab(6.6, 0.35, 17, 0, 8.2, 2, 0xFF7A6A, 1.2, true);
        m.loft([TurboShanghaiModel.square(7, 9, 8.5, 0, 4), TurboShanghaiModel.square(3.4, 6, 10.2, 0, 4), TurboShanghaiModel.square(0.4, 5, 11, 0, 4)], CELL.copper, 0xFFE8A0);
        return m.take(new this.three.Matrix4());
    }
}
