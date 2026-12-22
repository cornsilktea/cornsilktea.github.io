"use strict";
class TurboSeoulScenery extends TurboScenery {
    constructor(kit, line, materialShelf) {
        super(kit, line);
        this.materials = materialShelf.get();
    }
    keepOut(x, z, pad) {
        const R = TurboSeoulScenery.PLAN.river;
        if (z > R.z0 - 25 - pad && z < R.z1 + 23 + pad)
            return true;
        const n = TurboSeoulScenery.PLAN.namsan;
        if (Math.hypot(x - n.x, z - n.z) < n.r * 1.4 + pad)
            return true;
        if (x > n.x - 110 - pad && x < n.x + 110 + pad && z < -50 + pad && z > n.z - pad)
            return true;
        if (x > -310 - pad && x < -205 + pad && z < -38 + pad && z > -130 - pad)
            return true;
        const L = TurboSeoulScenery.PLAN.lotte;
        if (Math.hypot(x - L.x, z - L.z) < 48 + pad)
            return true;
        if (Math.abs(x - L.x - 30) < 85 + pad && z > L.z + 30 - pad && z < L.z + 150 + pad)
            return true;
        const s = TurboSeoulScenery.PLAN.sixtythree;
        if (Math.hypot(x - s.x, z - s.z) < 44 + pad)
            return true;
        const g = TurboSeoulScenery.PLAN.gate;
        if (Math.abs(x - g.x) < 44 + pad && Math.abs(z - g.z) < 16 + pad)
            return true;
        const gw = TurboSeoulScenery.PLAN.gwanghwamun;
        if (Math.hypot(x - gw.x, z - gw.z) < 34 + pad)
            return true;
        return TurboSeoulScenery.PLAN.decoBridges.some(bx => Math.abs(x - bx) < 16 + pad && z > R.z0 - 90 && z < R.z1 + 90);
    }
    hanokRoofHeight(o, x, z) {
        const hw = o.w / 2, hd = o.d / 2, xg = hw - hd * 0.45;
        const fz = (hd - Math.abs(z)) / hd, fx = (hw - Math.abs(x)) / hd;
        const f = Math.max(0, Math.abs(x) <= xg ? Math.min(fz, 1) : Math.min(fz, fx));
        const nx = Math.min(1, Math.abs(x) / hw), nz = Math.min(1, Math.abs(z) / hd);
        return o.h * Math.pow(f, 1.5) + o.curl * (Math.pow(1 - f, 3) * 0.5 + Math.pow(nx * nz, 3) * 1.8);
    }
    roofFlare(o, x, z) { const nx = Math.abs(x) / (o.w / 2), nz = Math.abs(z) / (o.d / 2); return 1 + o.flare * Math.pow(nx * nz, 2); }
    hanokRoofGeometry(o, lift) {
        const g = new this.three.PlaneGeometry(o.w, o.d, 120, 56).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv;
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), z = p.getZ(i), fl = this.roofFlare(o, x, z);
            p.setXYZ(i, x * fl, this.hanokRoofHeight(o, x, z) + lift, z * fl);
            uv.setXY(i, uv.getX(i) * o.w / 2.4, uv.getY(i) * o.d / 1.6);
        }
        g.computeVertexNormals();
        return g;
    }
    hanokRoof(g, o, y) {
        this.mesh(g, this.hanokRoofGeometry(o, 0), this.materials.roof, 0, y, 0);
        this.mesh(g, this.hanokRoofGeometry(o, -0.45), this.materials.rafters, 0, y, 0);
        const hw = o.w / 2, hd = o.d / 2, xg = hw - hd * 0.45, gableTop = (z) => o.h * Math.pow((hd - Math.abs(z)) / hd, 1.5);
        this.mesh(g, new this.three.BoxGeometry(2 * xg + 0.8, 0.9, 0.85), this.materials.ridge, 0, y + o.h + 0.35, 0);
        [1, -1].forEach(sx => {
            this.mesh(g, new this.three.BoxGeometry(0.8, 1.8, 0.95), this.materials.ridge, sx * (xg + 0.35), y + o.h + 1.0, 0).rotation.z = -sx * 0.28;
            [1, -1].forEach(sz => {
                const hip = [], edge = [];
                for (let k = 0; k <= 12; k++) {
                    const t = k / 12, x = sx * (xg + (hw - xg) * t), z = sz * (hd * 0.55 + hd * 0.45 * t), fl = this.roofFlare(o, x, z);
                    hip.push(new this.three.Vector3(x * fl, y + this.hanokRoofHeight(o, x, z) + 0.3, z * fl));
                    const ze = sz * hd * 0.55 * t;
                    edge.push(new this.three.Vector3(sx * xg, y + gableTop(ze) + 0.25, ze));
                }
                this.mesh(g, new this.three.TubeGeometry(new this.three.CatmullRomCurve3(hip), 24, 0.3, 8), this.materials.ridge, 0, 0, 0);
                this.mesh(g, new this.three.TubeGeometry(new this.three.CatmullRomCurve3(edge), 16, 0.24, 8), this.materials.ridge, 0, 0, 0);
                for (let k = 0; k < 4; k++) {
                    const t = 0.2 + k * 0.14, x = sx * (xg + (hw - xg) * t), z = sz * (hd * 0.55 + hd * 0.45 * t);
                    this.mesh(g, new this.three.BoxGeometry(0.34, 0.55, 0.34), this.materials.ridge, x, y + this.hanokRoofHeight(o, x, z) + 0.7, z);
                }
            });
            const low = (z) => this.hanokRoofHeight(o, xg + 0.35, z);
            let zc = 0;
            while (zc < hd && gableTop(zc) - low(zc) > 0.05)
                zc += 0.1;
            const sh = new this.three.Shape();
            sh.moveTo(-zc, low(-zc));
            for (let z = -zc; z <= zc + 1e-6; z += zc / 20)
                sh.lineTo(z, gableTop(z));
            for (let z = zc; z >= -zc - 1e-6; z -= zc / 20)
                sh.lineTo(z, low(z));
            const geo = new this.three.ShapeGeometry(sh).rotateY(sx > 0 ? Math.PI / 2 : -Math.PI / 2);
            const uv = geo.attributes.uv;
            for (let i = 0; i < uv.count; i++)
                uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3);
            this.mesh(g, geo, this.materials.gable, sx * (xg + 0.2), y, 0);
        });
    }
    hanokFloor(g, o) {
        const cols = [];
        for (let k = 0; k <= o.bays; k++) {
            const x = -o.w / 2 + o.w * k / o.bays;
            cols.push([x, -o.d / 2], [x, o.d / 2]);
        }
        for (let k = 1; k < o.sideBays; k++) {
            const z = -o.d / 2 + o.d * k / o.sideBays;
            cols.push([-o.w / 2, z], [o.w / 2, z]);
        }
        const colGeo = new this.three.CylinderGeometry(0.34, 0.4, o.h, 16);
        cols.forEach(([x, z]) => this.mesh(g, colGeo, this.materials.redWood, x, o.y + o.h / 2, z));
        this.mesh(g, this.shapes.scaleBoxUv(new this.three.BoxGeometry(o.w - 0.9, o.h - 0.4, o.d - 0.9), o.w - 0.9, o.h - 0.4, o.d - 0.9, 2.6, o.h - 0.4), [this.materials.lattice, this.materials.lattice, this.materials.redWood, this.materials.redWood, this.materials.lattice, this.materials.lattice], 0, o.y + (o.h - 0.4) / 2, 0);
        this.mesh(g, this.shapes.scaleBoxUv(new this.three.BoxGeometry(o.w + 0.5, 0.7, o.d + 0.5), o.w + 0.5, 0.7, o.d + 0.5, 3, 0.7), [this.materials.dancheong, this.materials.dancheong, this.materials.redWood, this.materials.redWood, this.materials.dancheong, this.materials.dancheong], 0, o.y + o.h + 0.35, 0);
        this.mesh(g, this.shapes.scaleBoxUv(new this.three.BoxGeometry(o.w + 1.3, 0.9, o.d + 1.3), o.w + 1.3, 0.9, o.d + 1.3, 3, 0.9), [this.materials.bracket, this.materials.bracket, this.materials.bracketBlock, this.materials.bracketBlock, this.materials.bracket, this.materials.bracket], 0, o.y + o.h + 1.15, 0);
        const spots = [], hx = o.w / 2 + 0.75, hz = o.d / 2 + 0.75;
        for (let x = -hx; x <= hx + 1e-6; x += (2 * hx) / Math.round(2 * hx / 0.8))
            spots.push([x, -hz], [x, hz]);
        for (let z = -hz + 0.8; z < hz - 0.4; z += 0.8)
            spots.push([-hx, z], [hx, z]);
        const blocks = new this.three.InstancedMesh(new this.three.BoxGeometry(0.42, 0.34, 0.42), this.materials.dancheong, spots.length), mtx = new this.three.Matrix4();
        spots.forEach(([x, z], k) => blocks.setMatrixAt(k, mtx.makeTranslation(x, o.y + o.h + 1.2, z)));
        blocks.castShadow = true;
        g.add(blocks);
        return o.y + o.h + 1.6;
    }
    hanokBase(g, o) {
        const hw = o.w / 2, sh = new this.three.Shape(), door = [];
        sh.moveTo(-hw, 0);
        o.arches.forEach(a => {
            const l = a.x - a.w / 2, r = a.x + a.w / 2;
            sh.lineTo(l, 0);
            sh.lineTo(l, a.spring);
            sh.absarc(a.x, a.spring, a.w / 2, Math.PI, 0, true);
            sh.lineTo(r, 0);
            const ds = new this.three.Shape();
            ds.moveTo(l, 0);
            ds.lineTo(l, a.spring);
            ds.absarc(a.x, a.spring, a.w / 2, Math.PI, 0, true);
            ds.lineTo(r, 0);
            ds.closePath();
            door.push(ds);
        });
        sh.lineTo(hw, 0);
        sh.lineTo(hw, o.h);
        sh.lineTo(-hw, o.h);
        sh.closePath();
        const geo = new this.three.ExtrudeGeometry(sh, { depth: o.d, bevelEnabled: false, curveSegments: 28 }).translate(0, 0, -o.d / 2), p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const s = 1 - o.taper * p.getY(i) / o.h;
            p.setX(i, p.getX(i) * s);
            p.setZ(i, p.getZ(i) * s);
        }
        geo.computeVertexNormals();
        this.mesh(g, geo, this.materials.stone, 0, 0, 0);
        o.arches.forEach(a => [1, -1].forEach(sg => {
            const z = sg * (o.d / 2) * (1 - o.taper * a.spring / o.h) + sg * 0.12;
            this.mesh(g, new this.three.TorusGeometry(a.w / 2 + 0.35, 0.3, 8, 36, Math.PI), this.materials.stoneLight, a.x * (1 - o.taper * a.spring / o.h), a.spring, z);
        }));
        door.forEach(ds => { const dg = new this.three.ShapeGeometry(ds, 24), uv = dg.attributes.uv; for (let i = 0; i < uv.count; i++)
            uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2); this.mesh(g, dg, this.materials.door, 0, 0, 0); });
        const tw = o.w * (1 - o.taper), td = o.d * (1 - o.taper);
        this.mesh(g, new this.three.BoxGeometry(tw + 0.5, 0.5, td + 0.5), this.materials.stoneLight, 0, o.h + 0.25, 0);
        [1, -1].forEach(sg => this.mesh(g, new this.three.BoxGeometry(tw, 1.1, 0.55), this.materials.stone, 0, o.h + 1.05, sg * (td / 2 - 0.3)));
    }
    buildHanokGate(spec, at) {
        const g = new this.three.Group();
        this.hanokBase(g, spec.base);
        const top1 = this.hanokFloor(g, Object.assign({ y: spec.base.h + 0.5 }, spec.floor1));
        this.hanokRoof(g, spec.roof1, top1);
        const y2 = top1 + spec.roof1.h * 0.45, top2 = this.hanokFloor(g, Object.assign({ y: y2 }, spec.floor2));
        this.hanokRoof(g, spec.roof2, top2);
        this.mesh(g, new this.three.PlaneGeometry(1.5, 3.4), this.materials[spec.plaque], 0, y2 + spec.floor2.h * 0.5, spec.floor2.d / 2 + 0.5);
        if (spec.walls)
            [1, -1].forEach(sg => {
                const cx = sg * (spec.base.w / 2 + spec.walls / 2 - 0.8);
                this.mesh(g, new this.three.BoxGeometry(spec.walls, 6.5, 6), this.materials.stone, cx, 3.25, 0);
                for (let x = -spec.walls / 2 + 0.6; x < spec.walls / 2; x += 1.7)
                    this.mesh(g, new this.three.BoxGeometry(1.1, 0.9, 6.2), this.materials.stone, cx + x, 6.95, 0);
            });
        g.scale.setScalar(spec.scale);
        g.position.set(at.x, 0, at.z);
        g.rotation.y = at.rot || 0;
        this.group.add(g);
    }
    buildNSeoulTower() {
        const n = TurboSeoulScenery.PLAN.namsan, g = new this.three.Group();
        this.mesh(this.group, this.shapes.hillGeometry(n, false), this.materials.hill, n.x, 0, n.z);
        const lathe = (pts, mat, seg) => this.mesh(g, new this.three.LatheGeometry(pts.map(([r, y]) => new this.three.Vector2(r, y)), seg || 64), mat, 0, 0, 0);
        this.mesh(g, new this.three.CylinderGeometry(16, 17, 8, 64), this.materials.darkGlass, 0, 4, 0);
        this.mesh(g, new this.three.CylinderGeometry(17.6, 17.6, 0.9, 64), this.materials.towerWhite, 0, 8.45, 0);
        lathe([[4.8, 8], [4.3, 40], [3.8, 90], [3.5, 121]], this.materials.towerWhite);
        lathe([[3.4, 120], [6, 123.4], [9.5, 127.4], [11.2, 130.6]], this.materials.towerWhite);
        this.mesh(g, new this.three.CylinderGeometry(11.6, 11.2, 7, 64, 1, true), this.materials.towerGlass, 0, 134.1, 0);
        this.mesh(g, new this.three.CylinderGeometry(11.1, 11.7, 1.3, 64), this.materials.towerWhite, 0, 138.2, 0);
        this.mesh(g, new this.three.CylinderGeometry(10.4, 11.0, 4.4, 64, 1, true), this.materials.towerGlass, 0, 141.1, 0);
        lathe([[10.8, 143.2], [9.2, 145], [5, 146.9], [2.6, 147.7], [0.1, 147.8]], this.materials.towerWhite);
        this.mesh(g, new this.three.CylinderGeometry(2.2, 2.8, 16, 24), this.materials.towerWhite, 0, 155.5, 0);
        this.mesh(g, new this.three.CylinderGeometry(0.55, 1.6, 86, 20), this.materials.mast, 0, 206.5, 0);
        [170, 188, 210].forEach((y, k) => this.mesh(g, new this.three.CylinderGeometry(2.8 - k * 0.5, 2.8 - k * 0.5, 0.35, 24), this.materials.towerWhite, 0, y, 0));
        this.mesh(g, new this.three.SphereGeometry(0.7, 12, 8), this.materials.beacon, 0, 250, 0);
        g.position.set(n.x, n.h - 3, n.z);
        this.group.add(g);
    }
    namsanTreeSpots() {
        const n = TurboSeoulScenery.PLAN.namsan, spots = [];
        for (let k = 0; k < 190; k++) {
            const th = TurboRandom.between(0, Math.PI * 2), f = TurboRandom.between(0.16, 0.92), q = this.shapes.hillPoint(n, th, f);
            spots.push({ x: n.x + q[0], y: q[1] - 0.4, z: n.z + q[2], sc: TurboRandom.between(1.0, 1.6), rot: TurboRandom.between(0, 6.28) });
        }
        for (let k = 0; k < 40; k++) {
            const x = TurboRandom.between(n.x - 105, n.x + 105), z = TurboRandom.between(n.z + n.r * 0.9, -58);
            if (!this.line.near(x, z, 20))
                spots.push({ x, z, sc: TurboRandom.between(0.8, 1.2), rot: TurboRandom.between(0, 6.28) });
        }
        return spots;
    }
    buildLotteTower() {
        const L = TurboSeoulScenery.PLAN.lotte, H = 470;
        const size = (t) => { const a = 34 * (1 - 0.72 * Math.pow(t, 1.35)); return { a, b: a, n: 7 - 3.5 * t }; };
        this.mesh(this.group, this.shapes.loftGeometry(H, 80, 96, size, 4, 8), this.materials.lotte, L.x, 0, L.z);
        const top = size(1).a;
        this.mesh(this.group, this.shapes.loftGeometry(78, 24, 96, t => { const a = top * (1 - t) + 0.8 * t; return { a, b: a, n: 3.5 }; }, 8, 12), this.materials.lotteCrown, L.x, H, L.z);
        this.mesh(this.group, new this.three.BoxGeometry(170, 30, 110), this.materials.glass, L.x + 30, 15, L.z + 95);
        this.mesh(this.group, new this.three.BoxGeometry(96, 1.2, 96), this.materials.stoneLight, L.x, 0.6, L.z);
    }
    buildSixtyThree() {
        const s = TurboSeoulScenery.PLAN.sixtythree;
        const t = this.mesh(this.group, this.shapes.loftGeometry(250, 30, 64, k => ({ a: 23 - 7 * k, b: 13 - 4.5 * k, n: 16 }), 6, 8), this.materials.gold, s.x, 0, s.z);
        t.rotation.y = s.rot;
        const crown = this.mesh(this.group, new this.three.BoxGeometry(14, 9, 7), this.materials.gold, s.x, 254, s.z);
        crown.rotation.y = s.rot;
        const pod = this.mesh(this.group, new this.three.BoxGeometry(80, 14, 46), this.materials.glass, s.x + 12, 7, s.z + 52);
        pod.rotation.y = s.rot;
    }
    buildGround() {
        const R = TurboSeoulScenery.PLAN.river, X = 4500;
        this.flatPlane(this.materials.pavement, -X, X, -3600, R.z0 - 25, -0.05);
        this.flatPlane(this.common.grass, -X, X, R.z0 - 25, R.z0, -0.05);
        this.flatPlane(this.common.grass, -X, X, R.z1, R.z1 + 23, -0.05);
        this.flatPlane(this.materials.pavement, -X, X, R.z1 + 23, 3600, -0.05);
        this.flatPlane(this.materials.water, -X, X, R.z0, R.z1, R.water);
        const n = TurboSeoulScenery.PLAN.namsan;
        this.flatPlane(this.common.grass, n.x - 110, n.x + 110, n.z, -54, -0.035);
        this.flatPlane(this.materials.sidewalk, -310, -205, -130, -42, -0.035);
        this.water.push(this.materials.water);
        [R.z0, R.z1].forEach(z => this.mesh(this.group, new this.three.BoxGeometry(2 * X, 3.4, 1.2), this.materials.concrete, 0, -1.0, z));
        [[-900, -2700, 800, 650, 0.9], [-150, -2900, 900, 720, 1.0], [700, -2700, 800, 600, 0.85], [1500, -2500, 700, 520, 0.9], [-1800, -2400, 700, 480, 0.8],
            [-800, 2800, 800, 440, 0.8], [500, 2900, 900, 540, 0.85]].forEach(([x, z, r, h, pw], k) => this.mesh(this.group, this.shapes.hillGeometry({ r, h, pow: pw, seed: k * 1.7 }, true), this.materials.hill, x, 0, z));
    }
    buildTrackArch() {
        const R = TurboSeoulScenery.PLAN.river, wet = (i) => { const z = this.line.points[i].p.z; return z > R.z0 && z < R.z1; };
        const span = this.line.ranges(wet).find(([a, b]) => this.line.points[Math.round((a + b) / 2)].p.x > 0);
        if (!span)
            return;
        const [a, b] = span, A = this.line.points[a].p, B = this.line.points[b].p, n = this.line.points[Math.round((a + b) / 2)].n, off = this.line.width / 2 + TurboCourseLine.SHOULDER + 2.4, rise = 38;
        const at = (t, sg, lift) => new this.three.Vector3(A.x + (B.x - A.x) * t + n.x * off * sg, A.y + (B.y - A.y) * t + lift, A.z + (B.z - A.z) * t + n.z * off * sg);
        [1, -1].forEach(sg => {
            const pts = [];
            for (let k = 0; k <= 48; k++) {
                const t = k / 48;
                pts.push(at(t, sg, rise * 4 * t * (1 - t)));
            }
            this.mesh(this.group, new this.three.TubeGeometry(new this.three.CatmullRomCurve3(pts), 96, 1.25, 12), this.materials.arch, 0, 0, 0);
            for (let k = 1; k < 16; k++) {
                const t = k / 16, lo = at(t, sg, 0.8), hi = at(t, sg, rise * 4 * t * (1 - t));
                this.mesh(this.group, new this.three.CylinderGeometry(0.16, 0.16, hi.y - lo.y, 6), this.materials.steel, lo.x, (lo.y + hi.y) / 2, lo.z);
            }
        });
        [0.28, 0.4, 0.5, 0.6, 0.72].forEach(t => {
            const p = at(t, 0, rise * 4 * t * (1 - t)), brace = this.mesh(this.group, new this.three.BoxGeometry(off * 2, 0.9, 0.9), this.materials.arch, p.x, p.y, p.z);
            brace.rotation.y = Math.atan2(-n.z, n.x);
        });
    }
    buildDecoBridges() {
        const R = TurboSeoulScenery.PLAN.river, z0 = R.z0 - 60, z1 = R.z1 + 60, len = z1 - z0, zm = (z0 + z1) / 2, y = 10;
        TurboSeoulScenery.PLAN.decoBridges.forEach(x => {
            this.mesh(this.group, new this.three.BoxGeometry(22, 1.6, len), this.materials.concrete, x, y, zm);
            this.mesh(this.group, new this.three.BoxGeometry(20, 0.2, len), this.common.asphalt, x, y + 0.9, zm);
            [-1, 1].forEach(sg => this.mesh(this.group, new this.three.BoxGeometry(0.5, 1.2, len), this.materials.steel, x + sg * 10.8, y + 1.4, zm));
            this.mesh(this.group, new this.three.BoxGeometry(12, 3, len), this.materials.concrete, x, y - 2.3, zm);
            for (let z = z0 + 20; z < z1; z += 45)
                this.mesh(this.group, new this.three.BoxGeometry(14, y - 3.8 - R.water, 4), this.materials.concrete, x, R.water + (y - 3.8 - R.water) / 2, z);
        });
    }
    parkTreeSpots() {
        const R = TurboSeoulScenery.PLAN.river, spots = [];
        for (let k = 0; k < 160; k++) {
            const north = k % 2 === 0, x = TurboRandom.between(-1400, 1400), z = north ? TurboRandom.between(R.z0 - 22, R.z0 - 5) : TurboRandom.between(R.z1 + 5, R.z1 + 20);
            if (this.line.near(x, z, 22) || TurboSeoulScenery.PLAN.decoBridges.some(bx => Math.abs(x - bx) < 16))
                continue;
            spots.push({ x, z, sc: TurboRandom.between(0.7, 1.1), rot: TurboRandom.between(0, 6.28) });
        }
        return spots;
    }
    buildCity() {
        const sets = { glass: [], office: [], concreteFacade: [], brickFacade: [], apartment: [], shop0: [], shop1: [], shop2: [], shop3: [], roof: [] }, placed = [];
        const facadeKind = (glassShare) => Math.random() < glassShare ? "glass" : ["office", "concreteFacade", "brickFacade"][(Math.random() * 3) | 0];
        const addBuilding = (kind, x, z, w, h, d, r) => {
            if (h > 55 && Math.random() < 0.55) {
                const baseH = h * TurboRandom.between(0.3, 0.55), k2 = Math.random() < 0.5 ? kind : facadeKind(0.5), s = TurboRandom.between(0.62, 0.82);
                sets[kind].push([x, z, w, baseH, d, r, 0]);
                sets[k2].push([x, z, w * s, h - baseH, d * s, r, baseH]);
                if (Math.random() < 0.5)
                    sets.roof.push([x, z, w * s * 0.4, TurboRandom.between(3, 7), d * s * 0.4, r, h]);
            }
            else {
                sets[kind].push([x, z, w, h, d, r, 0]);
                if (Math.random() < 0.6)
                    sets.roof.push([x + TurboRandom.between(-w, w) * 0.2, z + TurboRandom.between(-d, d) * 0.2, w * TurboRandom.between(0.2, 0.4), TurboRandom.between(2.5, 5), d * TurboRandom.between(0.2, 0.4), r, h]);
            }
        };
        const offBase = this.line.width / 2 + TurboCourseLine.SHOULDER + 6;
        [1, -1].forEach(sg => {
            let i = 0;
            while (i < this.line.count) {
                const len = TurboRandom.between(16, 34), gap = TurboRandom.between(3, 9), steps = Math.max(1, Math.round(len / this.line.step)), s = this.line.points[(i + Math.round(steps / 2)) % this.line.count];
                i += steps + Math.max(1, Math.round(gap / this.line.step));
                if (s.p.y > 0.4)
                    continue;
                const depth = TurboRandom.between(16, 30), off = offBase + depth / 2, rot = Math.atan2(-s.t.z, s.t.x), c = Math.cos(rot), sn = Math.sin(rot);
                const x = s.p.x + s.n.x * off * sg, z = s.p.z + s.n.z * off * sg, hw = len / 2, hd = depth / 2;
                const corners = [[hw, hd], [hw, -hd], [-hw, hd], [-hw, -hd]].map(([a, b]) => [x + a * c + b * sn, z - a * sn + b * c]);
                if (corners.some(([cx, cz]) => this.line.near(cx, cz, offBase - 1.5) || this.keepOut(cx, cz, 0)))
                    continue;
                const rad = Math.hypot(hw, hd) * 0.8;
                if (placed.some(p => Math.hypot(p[0] - x, p[1] - z) < p[2] + rad))
                    continue;
                placed.push([x, z, rad]);
                const h = Math.random() < 0.18 ? TurboRandom.between(90, 170) : TurboRandom.between(22, 70);
                addBuilding(facadeKind(z > TurboSeoulScenery.PLAN.river.z1 ? 0.5 : 0.35), x, z, len, h, depth, rot);
                sets["shop" + ((Math.random() * 4) | 0)].push([x, z, len + 0.3, TurboRandom.between(4.6, 5.4), depth + 0.3, rot, 0]);
            }
        });
        for (let x = -1500; x <= 1500; x += 46)
            for (let z = -1400; z <= 1500; z += 46) {
                if (Math.random() < 0.18)
                    continue;
                const bx = x + TurboRandom.between(-9, 9), bz = z + TurboRandom.between(-9, 9), apt = bz > 560 && Math.abs(bx) < 1200 && Math.random() < 0.55;
                const w = apt ? 58 : TurboRandom.between(18, 34), d = apt ? 14 : TurboRandom.between(18, 34), rad = Math.hypot(w, d) / 2;
                if (this.keepOut(bx, bz, rad) || this.line.near(bx, bz, 58 + rad))
                    continue;
                if (placed.some(p => Math.hypot(p[0] - bx, p[1] - bz) < p[2] + rad))
                    continue;
                placed.push([bx, bz, rad]);
                if (apt)
                    sets.apartment.push([bx, bz, w, TurboRandom.between(40, 75), d, 0, 0]);
                else
                    addBuilding(facadeKind(0.45), bx, bz, w, Math.random() < 0.14 ? TurboRandom.between(110, 210) : TurboRandom.between(25, 95), d, TurboRandom.between(-0.1, 0.1));
            }
        const box = new this.three.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mtx = new this.three.Matrix4(), q = new this.three.Quaternion(), tint = new this.three.Color();
        const M = this.materials, mats = { glass: M.glass, office: M.office, concreteFacade: M.concreteFacade, brickFacade: M.brickFacade, apartment: M.apartment, shop0: M.shops[0], shop1: M.shops[1], shop2: M.shops[2], shop3: M.shops[3], roof: M.concrete };
        Object.keys(sets).forEach(k => {
            const list = sets[k];
            if (!list.length)
                return;
            const mesh = new this.three.InstancedMesh(box, mats[k], list.length);
            list.forEach(([x, z, w, h, d, r, y], i) => {
                q.setFromAxisAngle(this.up, r);
                mtx.compose(new this.three.Vector3(x, y || 0, z), q, new this.three.Vector3(w, h, d));
                mesh.setMatrixAt(i, mtx);
                mesh.setColorAt(i, k.startsWith("shop") ? tint.setRGB(1, 1, 1) : tint.setRGB(TurboRandom.between(0.84, 1), TurboRandom.between(0.86, 1), TurboRandom.between(0.88, 1)));
            });
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            this.group.add(mesh);
        });
    }
    coveredMaterials() { return super.coveredMaterials().concat(this.materials.hill, this.materials.pavement, this.materials.water); }
    build() {
        this.buildRoadSurface();
        this.buildRiverRoadside(TurboSeoulScenery.PLAN.river);
        this.buildStreetDetails(true);
        this.buildGround();
        this.buildTrackArch();
        this.buildDecoBridges();
        this.buildNSeoulTower();
        this.buildLotteTower();
        this.buildSixtyThree();
        this.buildHanokGate(TurboSeoulScenery.SUNGNYEMUN, TurboSeoulScenery.PLAN.gate);
        this.buildHanokGate(TurboSeoulScenery.GWANGHWAMUN, TurboSeoulScenery.PLAN.gwanghwamun);
        this.buildCity();
        this.plantTrees(this.streetTreeSpots((x, z, pad) => this.keepOut(x, z, pad)).concat(this.parkTreeSpots(), this.namsanTreeSpots()));
    }
}
TurboSeoulScenery.PLAN = {
    river: { z0: 110, z1: 245, water: -2.2 },
    gate: { x: 40, z: -42, rot: 0 },
    gwanghwamun: { x: -262, z: -84, rot: 0 },
    namsan: { x: 250, z: -215, r: 104, h: 110, pow: 0.55, seed: 1.3 },
    lotte: { x: 235, z: 482 },
    sixtythree: { x: -210, z: 352, rot: 0.15 },
    decoBridges: [-900, 950]
};
TurboSeoulScenery.SUNGNYEMUN = {
    base: { w: 30, d: 14, h: 9, taper: 0.05, arches: [{ x: 0, w: 5.6, spring: 4.6 }] },
    floor1: { w: 19, d: 8, h: 4.4, bays: 5, sideBays: 2 }, roof1: { w: 29, d: 16.5, h: 4.4, curl: 1.0, flare: 0.07 },
    floor2: { w: 16.5, d: 6.8, h: 3.4, bays: 5, sideBays: 2 }, roof2: { w: 27, d: 15, h: 5.4, curl: 1.2, flare: 0.08 },
    plaque: "plaqueS", walls: 16, scale: 1.2
};
TurboSeoulScenery.GWANGHWAMUN = {
    base: { w: 36, d: 14, h: 9, taper: 0.04, arches: [{ x: -9.5, w: 4.6, spring: 3.8 }, { x: 0, w: 5.8, spring: 4.6 }, { x: 9.5, w: 4.6, spring: 3.8 }] },
    floor1: { w: 22, d: 8.5, h: 4.4, bays: 5, sideBays: 2 }, roof1: { w: 32, d: 17, h: 4.4, curl: 1.0, flare: 0.07 },
    floor2: { w: 19, d: 7.2, h: 3.4, bays: 5, sideBays: 2 }, roof2: { w: 30, d: 15.5, h: 5.4, curl: 1.2, flare: 0.08 },
    plaque: "plaqueG", walls: 0, scale: 1.15
};
