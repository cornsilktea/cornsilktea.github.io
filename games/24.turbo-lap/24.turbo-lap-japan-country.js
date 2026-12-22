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
class TurboFarmVillage {
    constructor(three, model, groundAt) {
        this.three = three;
        this.model = model;
        this.groundAt = groundAt;
    }
    houses() {
        return TurboFarmVillage.HOUSES.map(([x, z, turn, size]) => { this.farmhouse(); return this.model.take(new this.three.Matrix4().makeRotationY(turn).scale(new this.three.Vector3(size, size, size)).setPosition(x, Math.max(TurboJapanPlan.LAKE.level, this.groundAt(x, z)) - 0.2, z)); });
    }
    near(x, z) { return TurboFarmVillage.HOUSES.some(house => Math.hypot(house[0] - x, house[1] - z) < 14); }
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
    farmhouse() {
        const m = this.model, thatch = 0x8A7350, wood = 0x4E3626;
        m.box(13, 3, 8.6, 0, 0, 0, 0x6B4C35);
        m.roof(15.4, 12, 8.6, 14.6, 0, 2.7, 0, thatch);
        m.box(15.6, 0.7, 1.3, 0, 10.9, 0, 0x5F4E37);
        for (let k = -3; k <= 3; k++)
            m.rod([k * 2.1, 11.7, -0.75], [k * 2.1, 11.7, 0.75], 0.16, wood);
        [-1, 1].forEach(side => { m.box(0.12, 2.2, 4.6, side * 6.56, 3.4, 0, 0xEADFC4); m.box(0.16, 1.5, 1.1, side * 6.62, 3.7, -1.1, 0xFFC873); m.box(0.16, 1.5, 1.1, side * 6.62, 3.7, 1.1, 0xFFC873); m.box(0.14, 1.2, 1, side * 6.62, 6.3, 0, 0xFFC873); });
        [-1, 1].forEach(side => { for (let k = 0; k < 4; k++)
            m.box(2.3, 1.7, 0.14, -4.6 + k * 3.05, 0.6, side * 4.35, k % 2 ? 0xFFCF80 : 0xE8D9B4); m.box(13.6, 0.25, 1.6, 0, 0.35, side * 4.9, wood); });
    }
}
TurboFarmVillage.HOUSES = [[-352, -168, 0.9, 1.1], [-338, -232, 1.5, 1], [-300, -292, 2.2, 1.15], [-245, -312, 2.7, 1], [-178, -316, 3.1, 1.2], [-118, -306, 3.4, 1], [-55, -282, 3.8, 1.1], [-20, -232, 4.4, 1], [-8, -178, 4.9, 1.1]];
TurboFarmVillage.TORII = { x: -236, z: -172, size: 1.7 };
