"use strict";
class TurboSingaporeScenery extends TurboScenery {
    constructor(kit, line, materialShelf) {
        super(kit, line);
        this.materials = materialShelf.get();
    }
    inCity(x, z, pad = 0) { const c = TurboSingaporeScenery.PLAN.cbd; return (x > c.x0 - pad && x < c.x1 + pad && z > c.z0 - pad && z < c.z1 + pad) || z > 380 || x > 560 || x < -600; }
    keepOut(x, z, pad) {
        const b = TurboSingaporeScenery.PLAN.bay;
        if (Math.hypot(x - b.x, z - b.z) < b.r + 12 + pad)
            return true;
        if (z < TurboSingaporeScenery.PLAN.sea + 20 + pad)
            return true;
        return TurboSingaporeScenery.PLAN.reserve.some(([rx, rz, rr]) => Math.hypot(x - rx, z - rz) < rr + pad);
    }
    buildWater() {
        const b = TurboSingaporeScenery.PLAN.bay, flat = (geo, mat, y) => { const m = new this.three.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(b.x, y, b.z); m.receiveShadow = true; this.group.add(m); return m; };
        flat(new this.three.CircleGeometry(b.r, 128), this.materials.bay, 0.03);
        flat(new this.three.RingGeometry(b.r, b.r + 10, 128, 1), this.materials.sidewalk, 0.05);
        this.mesh(this.group, new this.three.CylinderGeometry(b.r + 0.3, b.r + 0.3, 0.5, 128, 1, true), this.materials.stoneLight, b.x, 0.1, b.z);
        [0.55, 1.05].forEach(y => this.mesh(this.group, new this.three.TorusGeometry(b.r + 0.6, 0.05, 4, 256).rotateX(Math.PI / 2), this.materials.steel, b.x, y, b.z));
        this.flatPlane(this.materials.sea, -5000, 5000, -5000, TurboSingaporeScenery.PLAN.sea, 0.03);
        this.mesh(this.group, new this.three.BoxGeometry(10000, 0.6, 1.5), this.materials.stoneLight, 0, 0.1, TurboSingaporeScenery.PLAN.sea);
        this.water.push(this.materials.bay, this.materials.sea);
        [[-600, -1500, 0.1], [900, -1900, -0.2], [-1500, -2300, 0.3]].forEach(([x, z, r]) => {
            const g = this.groupAt(x, z, r), boxes = [], cols = [0xC0392B, 0x2471A3, 0x1E8449, 0xE67E22, 0x7F8C8D, 0xF4D03F];
            this.mesh(g, new this.three.BoxGeometry(200, 14, 32), this.materials.hull, 0, 1, 0);
            this.mesh(g, new this.three.BoxGeometry(14, 22, 30).translate(0, 11, 0), this.materials.towerWhite, -88, 8, 0);
            for (let cx = -76; cx < 80; cx += 13)
                for (let cz = -13.5; cz <= 13.5; cz += 3) {
                    const hgt = 1 + ((Math.random() * 4) | 0);
                    for (let k = 0; k < hgt; k++)
                        boxes.push([cx, 9.3 + k * 2.6, cz]);
                }
            const inst = new this.three.InstancedMesh(new this.three.BoxGeometry(12.2, 2.5, 2.5), this.materials.container, boxes.length), mtx = new this.three.Matrix4(), col = new this.three.Color();
            boxes.forEach(([bx, by, bz], k) => { inst.setMatrixAt(k, mtx.makeTranslation(bx, by, bz)); inst.setColorAt(k, col.setHex(cols[(Math.random() * cols.length) | 0])); });
            inst.frustumCulled = false;
            g.add(inst);
        });
    }
    buildMarinaBaySands() {
        const o = TurboSingaporeScenery.PLAN.mbs, g = this.groupAt(o.x, o.z), H = 190;
        const front = [this.materials.mbsRear, this.materials.mbsSide, this.materials.mbsGlass, this.materials.mbsSide, this.materials.skypark], back = [this.materials.mbsRear, this.materials.mbsSide, this.materials.mbsRear, this.materials.mbsSide, this.materials.skypark];
        [-64, 0, 64].forEach(tx => {
            this.mesh(g, this.shapes.sweptBox(34, 16, H, 1, () => [0, 0], 34, 70), front, tx, 0, 12);
            this.mesh(g, this.shapes.sweptBox(34, 16, H, 18, t => [0, -30 * Math.pow(Math.max(0, 1 - t / 0.45), 1.6)], 34, 48), back, tx, 0, -4);
            this.mesh(g, new this.three.BoxGeometry(35, 6, 34).translate(0, 3, 0), this.materials.skypark, tx, H - 6, 4);
        });
        const sh = new this.three.Shape();
        sh.moveTo(100, -10);
        sh.lineTo(92, -19);
        sh.lineTo(-96, -19);
        sh.quadraticCurveTo(-150, -16, -168, -2);
        sh.lineTo(-168, 2);
        sh.quadraticCurveTo(-150, 16, -96, 19);
        sh.lineTo(92, 19);
        sh.lineTo(100, 10);
        sh.closePath();
        this.mesh(g, new this.three.ExtrudeGeometry(sh, { depth: 5, bevelEnabled: true, bevelSize: 1.2, bevelThickness: 1.6, bevelSegments: 3, curveSegments: 16 }).rotateX(-Math.PI / 2), this.materials.skypark, 0, H + 1.6, 4);
        this.mesh(g, new this.three.BoxGeometry(150, 0.5, 6.5), this.materials.pool, -70, H + 8.4, 17);
        this.mesh(g, new this.three.BoxGeometry(150, 1.1, 0.3), this.materials.glass, -70, H + 9, 20.4);
        const bush = new this.three.InstancedMesh(new this.three.SphereGeometry(1.5, 10, 8), this.common.leaves, 44), mtx = new this.three.Matrix4();
        for (let k = 0; k < 44; k++)
            bush.setMatrixAt(k, mtx.makeTranslation(-150 + k * 5.6, H + 9.4, (k % 3 - 1) * 5));
        bush.castShadow = true;
        g.add(bush);
        this.mesh(g, new this.three.BoxGeometry(220, 14, 36).translate(0, 7, 0), this.materials.glass, 0, 0, 58);
        [-70, 0, 70].forEach(x => this.mesh(g, new this.three.SphereGeometry(1, 48, 12, 0, Math.PI * 2, 0, Math.PI / 2), this.materials.skypark, x, 14, 58).scale.set(36, 7, 18));
    }
    buildArtScience() {
        const o = TurboSingaporeScenery.PLAN.artscience, g = this.groupAt(o.x, o.z, 0.4);
        this.mesh(g, new this.three.LatheGeometry([[0.1, 7], [12, 7], [15, 3], [13, 0]].map(([r, y]) => new this.three.Vector2(r, y)), 48), this.materials.petal, 0, 0, 0);
        [44, 36, 30, 27, 29, 33, 40, 37, 31, 41].forEach((L, k) => {
            const geo = this.shapes.sweepPlanar(t => [6 + L * 0.7 * Math.sin(t * Math.PI / 2), 3 + L * 0.72 * (1 - Math.cos(t * Math.PI / 2))], t => 5.2 * Math.pow(1 - t * t, 0.6) + 0.25, t => (5.2 * Math.pow(1 - t * t, 0.6) + 0.25) * 0.5, 28, 14);
            this.mesh(g, geo, this.materials.petal, 0, 0, 0).rotation.y = k / 10 * Math.PI * 2;
        });
        const pond = new this.three.Mesh(new this.three.RingGeometry(16, 44, 64, 1), this.materials.bay);
        pond.rotation.x = -Math.PI / 2;
        pond.position.y = 0.08;
        g.add(pond);
    }
    buildHelixBridge() {
        const b = TurboSingaporeScenery.PLAN.bay, x = TurboSingaporeScenery.PLAN.helixX, dz = Math.sqrt(b.r * b.r - (x - b.x) ** 2), z0 = b.z + dz + 12, z1 = b.z - dz - 12, len = z0 - z1, y = 5.5, rings = [];
        this.mesh(this.group, new this.three.BoxGeometry(6, 0.6, len), this.materials.skypark, x, y, (z0 + z1) / 2);
        [[5.4, 0.4, 0], [5.4, 0.4, Math.PI], [3.8, 0.22, Math.PI / 2], [3.8, 0.22, Math.PI * 1.5]].forEach(([R, r, ph]) => {
            const pts = [];
            for (let k = 0; k <= 160; k++) {
                const s = k / 160, a = ph + s * len / 18 * Math.PI * 2;
                pts.push(new this.three.Vector3(x + R * Math.cos(a), y + 2.4 + R * Math.sin(a), z0 - len * s));
            }
            this.mesh(this.group, new this.three.TubeGeometry(new this.three.CatmullRomCurve3(pts), 480, r, 8), this.materials.helix, 0, 0, 0);
        });
        for (let z = z1 + 4; z < z0; z += 9)
            rings.push(z);
        const ringGeo = new this.three.TorusGeometry(5.4, 0.12, 4, 20), inst = new this.three.InstancedMesh(ringGeo, this.materials.helix, rings.length), mtx = new this.three.Matrix4();
        rings.forEach((z, k) => inst.setMatrixAt(k, mtx.makeTranslation(x, y + 2.4, z)));
        inst.frustumCulled = false;
        this.group.add(inst);
        for (let k = 1; k < 4; k++)
            this.mesh(this.group, new this.three.CylinderGeometry(0.9, 0.9, y, 12), this.materials.concrete, x, y / 2, z1 + len * k / 4);
    }
    buildMerlion() {
        const b = TurboSingaporeScenery.PLAN.bay, a = TurboSingaporeScenery.PLAN.merlionAngle, x = b.x + Math.cos(a) * (b.r + 5), z = b.z + Math.sin(a) * (b.r + 5), g = this.groupAt(x, z, Math.atan2(b.x - x, b.z - z));
        this.mesh(g, this.shapes.lumpy(new this.three.DodecahedronGeometry(3.2, 1), 0.25).scale(1.3, 0.55, 1.1), this.materials.rock, 0, 0.9, -0.6);
        this.mesh(g, new this.three.CylinderGeometry(1.25, 1.9, 4.6, 24), this.materials.merlionScale, 0, 3.4, 0);
        this.mesh(g, this.shapes.taperTube([[0, 1.8, -1.1], [0.5, 1.2, -2.6], [0.2, 1.9, -3.8], [-0.3, 3.2, -3.9], [-0.2, 4.3, -3.2]].map(p => new this.three.Vector3(p[0], p[1], p[2])), t => 0.95 - 0.7 * t, 40, 12), this.materials.merlionScale, 0, 0, 0);
        const fin = new this.three.Shape();
        fin.moveTo(0, 0);
        fin.lineTo(-1.1, 1.3);
        fin.lineTo(0, 0.6);
        fin.lineTo(1.1, 1.3);
        fin.closePath();
        this.mesh(g, new this.three.ShapeGeometry(fin), this.materials.merlion, -0.2, 4.3, -3.2).rotation.x = -0.6;
        this.mesh(g, new this.three.SphereGeometry(1.55, 24, 16), this.materials.merlion, 0, 6.3, 0.25).scale.set(1, 1.05, 1.1);
        for (let k = 0; k < 30; k++) {
            const lon = Math.PI * 0.55 + (k % 10) / 9 * Math.PI * 0.9 + Math.PI * 0.5, lat = -0.6 + Math.floor(k / 10) * 0.6;
            this.mesh(g, new this.three.SphereGeometry(0.48, 10, 8), this.materials.merlion, Math.cos(lat) * Math.sin(lon) * 1.6, 6.3 + Math.sin(lat) * 1.6, 0.25 + Math.cos(lat) * Math.cos(lon) * 1.6);
        }
        this.mesh(g, new this.three.SphereGeometry(0.8, 16, 12), this.materials.merlion, 0, 5.9, 1.5).scale.set(1, 0.8, 1.1);
        this.mesh(g, new this.three.SphereGeometry(0.42, 12, 8), this.materials.dark, 0, 5.55, 2.2);
        [-1, 1].forEach(s => { this.mesh(g, new this.three.SphereGeometry(0.16, 8, 6), this.materials.dark, s * 0.55, 6.65, 1.45); this.mesh(g, new this.three.ConeGeometry(0.35, 0.8, 8), this.materials.merlion, s * 0.9, 7.6, 0); });
        const jet = [];
        for (let k = 0; k <= 12; k++) {
            const s = k / 12;
            jet.push(new this.three.Vector3(0, 5.55 + 2 * s - 7.5 * s * s, 2.3 + 13 * s));
        }
        const water = this.mesh(g, this.shapes.taperTube(jet, t => 0.2 + 0.2 * t, 40, 8), this.materials.jet, 0, 0, 0);
        water.castShadow = false;
        for (let k = 0; k < 8; k++) {
            const a2 = k / 8 * Math.PI * 2;
            this.mesh(g, new this.three.SphereGeometry(0.35, 8, 6), this.materials.jet, Math.cos(a2) * 0.7, 0.2, 15.3 + Math.sin(a2) * 0.7).castShadow = false;
        }
        g.scale.setScalar(1.7);
    }
    buildEsplanade() {
        const spikes = [];
        TurboSingaporeScenery.PLAN.esplanade.forEach(([x, z, ax, hgt, az]) => {
            this.mesh(this.group, new this.three.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), this.materials.esplanade, x, 3, z).scale.set(ax, hgt, az);
            this.mesh(this.group, new this.three.CylinderGeometry(1, 1, 3, 64, 1, true).translate(0, 1.5, 0), this.materials.darkGlass, x, 0, z).scale.set(ax, 1, az);
            for (let r = 1; r <= 22; r++) {
                const phi = r / 22 * Math.PI / 2 * 0.97, cnt = Math.max(5, Math.round(Math.PI * 2 * Math.sin(phi) * (ax + az) / 2 / 3.2));
                for (let j = 0; j < cnt; j++) {
                    const th = j / cnt * Math.PI * 2 + (r % 2) * Math.PI / cnt, p = new this.three.Vector3(ax * Math.sin(phi) * Math.cos(th), hgt * Math.cos(phi), az * Math.sin(phi) * Math.sin(th));
                    spikes.push([p.clone().add(new this.three.Vector3(x, 3, z)), new this.three.Vector3(p.x / (ax * ax), p.y / (hgt * hgt), p.z / (az * az)).normalize()]);
                }
            }
        });
        const inst = new this.three.InstancedMesh(new this.three.ConeGeometry(0.95, 1.9, 3).translate(0, 0.95, 0), this.materials.spike, spikes.length), mtx = new this.three.Matrix4(), q = new this.three.Quaternion(), one = new this.three.Vector3(1, 1, 1);
        spikes.forEach(([p, n], k) => { q.setFromUnitVectors(this.up, n); inst.setMatrixAt(k, mtx.compose(p, q, one)); });
        inst.castShadow = true;
        inst.frustumCulled = false;
        this.group.add(inst);
    }
    buildSupertree(x, z, H) {
        const g = this.groupAt(x, z, TurboRandom.between(0, 6.28)), cr = 7.5 + H * 0.1;
        const prof = [[2.2, 0], [1.8, 0.35], [2.4, 0.62], [cr * 0.38, 0.8], [cr * 0.74, 0.94], [cr, 1]].map(([r, t]) => new this.three.Vector2(r, t * H));
        this.mesh(g, new this.three.CylinderGeometry(1.2, 1.9, H * 0.3, 16).translate(0, H * 0.15, 0), this.materials.concrete, 0, 0, 0);
        this.mesh(g, new this.three.LatheGeometry(prof, 28), this.materials.supertree, 0, 0, 0);
        const curve = new this.three.CatmullRomCurve3(prof.map(p => new this.three.Vector3(p.x + 0.35, p.y, 0))), ribs = [];
        for (let k = 0; k < 12; k++)
            ribs.push(new this.three.TubeGeometry(curve, 20, 0.2, 5).rotateY(k / 12 * Math.PI * 2));
        this.mesh(g, this.mergeGeometries(ribs), this.materials.treeSteel, 0, 0, 0);
        this.mesh(g, new this.three.TorusGeometry(cr, 0.32, 6, 48).rotateX(Math.PI / 2), this.materials.treeSteel, 0, H, 0);
        const net = new this.three.Mesh(new this.three.RingGeometry(cr * 0.3, cr, 48, 1).rotateX(-Math.PI / 2), this.materials.canopy);
        net.position.y = H - 0.3;
        g.add(net);
        const spokes = [];
        for (let k = 0; k < 16; k++) {
            const a = k / 16 * Math.PI * 2;
            spokes.push([new this.three.Vector3(Math.cos(a) * cr * 0.3, H - 1.2, Math.sin(a) * cr * 0.3), new this.three.Vector3(Math.cos(a) * cr, H, Math.sin(a) * cr)]);
        }
        this.rods(g, this.materials.treeSteel, spokes, 0.14, 4);
        return g;
    }
    buildConservatory(o) {
        const g = this.groupAt(o.x, o.z, o.rot);
        const shell = new this.three.Mesh(new this.three.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), this.materials.domeGlass);
        shell.scale.set(o.ax, o.h, o.az);
        shell.position.y = 1.2;
        shell.renderOrder = 2;
        g.add(shell);
        for (let k = -4; k <= 4; k++) {
            const xk = k / 5 * o.ax, f = Math.sqrt(1 - (xk / o.ax) ** 2), pts = [];
            for (let j = 0; j <= 16; j++) {
                const a = j / 16 * Math.PI;
                pts.push(new this.three.Vector3(xk, 1.2 + o.h * f * Math.sin(a), o.az * f * Math.cos(a)));
            }
            this.mesh(g, new this.three.TubeGeometry(new this.three.CatmullRomCurve3(pts), 32, 0.45, 6), this.materials.domeRib, 0, 0, 0);
        }
        this.mesh(g, new this.three.CylinderGeometry(1, 1, 1.2, 64).translate(0, 0.6, 0), this.materials.stoneLight, 0, 0, 0).scale.set(o.ax + 1, 1, o.az + 1);
        if (o.mountain) {
            const prof = [[o.az * 0.55, 0], [o.az * 0.45, o.h * 0.3], [o.az * 0.3, o.h * 0.72], [o.az * 0.12, o.h * 0.9], [0.1, o.h * 0.93]].map(([r, y]) => new this.three.Vector2(r, y));
            this.mesh(g, new this.three.LatheGeometry(prof, 24), this.materials.green, 0, 0, 0);
            this.mesh(g, new this.three.PlaneGeometry(3.4, o.h * 0.7), this.materials.fall, 0, o.h * 0.36, o.az * 0.44).rotation.x = -0.25;
        }
        else
            for (let k = 0; k < 7; k++)
                this.mesh(g, new this.three.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), k % 2 ? this.materials.flower : this.materials.green, TurboRandom.between(-o.ax * 0.5, o.ax * 0.5), 1.2, TurboRandom.between(-o.az * 0.4, o.az * 0.4)).scale.set(TurboRandom.between(5, 9), TurboRandom.between(2, 4), TurboRandom.between(4, 7));
    }
    buildGardens() {
        const c = TurboSingaporeScenery.PLAN.supertrees, tall = [[c.x - 20, c.z + 4, 50], [c.x + 22, c.z - 12, 48]];
        tall.forEach(([x, z, h]) => this.buildSupertree(x, z, h));
        for (let k = 0; k < 10; k++) {
            const a = k / 10 * Math.PI * 2 + 0.3, r = 42 + (k % 3) * 11;
            this.buildSupertree(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, 25 + (k * 7) % 12);
        }
        const [A, B] = tall, pts = [new this.three.Vector3(A[0] + 2.4, 22, A[1]), new this.three.Vector3((A[0] + B[0]) / 2, 22, (A[1] + B[1]) / 2 + 22), new this.three.Vector3(B[0] - 2.4, 22, B[1])];
        this.mesh(this.group, new this.three.TubeGeometry(new this.three.CatmullRomCurve3(pts), 40, 0.9, 8), this.materials.treeSteel, 0, 0, 0);
        TurboSingaporeScenery.PLAN.domes.forEach(o => this.buildConservatory(o));
    }
    buildCity() {
        const sets = { sgGlass: [], office: [], glass: [], hdb: [], roof: [] }, c = TurboSingaporeScenery.PLAN.cbd;
        for (let x = c.x0 + 20; x <= c.x1 - 10; x += 50)
            for (let z = c.z0 + 20; z <= c.z1 - 10; z += 50) {
                if (Math.random() < 0.15)
                    continue;
                const bx = x + TurboRandom.between(-8, 8), bz = z + TurboRandom.between(-8, 8), w = TurboRandom.between(22, 36), d = TurboRandom.between(22, 36);
                if (TurboSingaporeScenery.PLAN.reserve.some(([rx, rz, rr]) => Math.hypot(bx - rx, bz - rz) < rr + 20) || Math.hypot(bx + 400, bz + 400) < 60)
                    continue;
                const front = Math.max(0, 1 - Math.hypot(bx + 380, bz + 420) / 520), h = TurboRandom.between(60, 120) + front * TurboRandom.between(60, 150), r = TurboRandom.between(-0.15, 0.15);
                sets[Math.random() < 0.45 ? "sgGlass" : Math.random() < 0.5 ? "glass" : "office"].push([bx, 0, bz, w, h, d, r]);
            }
        const hdbZone = (x0, x1, z0, z1) => {
            for (let x = x0; x <= x1; x += 78)
                for (let z = z0; z <= z1; z += 62) {
                    if (Math.random() < 0.2)
                        continue;
                    const bx = x + TurboRandom.between(-10, 10), bz = z + TurboRandom.between(-10, 10), turn = Math.random() < 0.5, h = TurboRandom.between(36, 78), r = (turn ? Math.PI / 2 : 0) + TurboRandom.between(-0.05, 0.05);
                    if (this.keepOut(bx, bz, 40) || this.line.near(bx, bz, 80))
                        continue;
                    sets.hdb.push([bx, 0, bz, 56, h, 13, r]);
                    sets.roof.push([bx, h, bz, 12, 4, 8, r]);
                }
        };
        hdbZone(-1500, 1500, 420, 1500);
        hdbZone(600, 1500, -300, 400);
        hdbZone(-1500, -640, -200, 400);
        const box = new this.three.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mtx = new this.three.Matrix4(), q = new this.three.Quaternion(), tint = new this.three.Color(), v = new this.three.Vector3(), sc = new this.three.Vector3();
        const pastel = [0xFFF4D6, 0xFFE1D0, 0xDFF0E0, 0xDDE9F6, 0xF6E3F0, 0xFFFFFF];
        const mats = { sgGlass: this.materials.sgGlass, office: this.materials.office, glass: this.materials.glass, hdb: this.materials.hdb, roof: this.materials.concrete };
        Object.keys(sets).forEach(k => {
            const list = sets[k];
            if (!list.length)
                return;
            const mesh = new this.three.InstancedMesh(box, mats[k], list.length);
            list.forEach(([x, y, z, w, h, d, r], i) => {
                q.setFromAxisAngle(this.up, r);
                mesh.setMatrixAt(i, mtx.compose(v.set(x, y, z), q, sc.set(w, h, d)));
                mesh.setColorAt(i, k === "hdb" ? tint.setHex(pastel[i % pastel.length]) : tint.setRGB(TurboRandom.between(0.86, 1), TurboRandom.between(0.88, 1), TurboRandom.between(0.9, 1)));
            });
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            this.group.add(mesh);
        });
        this.flatPlane(this.materials.pavement, c.x0 - 20, c.x1 + 10, c.z0 - 20, c.z1 + 10, -0.03);
        const loft = (x, z, H, a, b, n, mat, rot) => { this.mesh(this.group, this.shapes.loftGeometry(H, 16, 48, t => ({ a: a * (1 - 0.1 * t), b: b * (1 - 0.1 * t), n }), 10, 12), mat, x, 0, z).rotation.y = rot || 0; };
        loft(-400, -400, 290, 24, 24, 5, this.materials.sgGlass);
        loft(-470, -330, 250, 30, 18, 3, this.materials.glass, 0.5);
        loft(-380, -520, 230, 22, 22, 12, this.materials.office, 0.2);
        [[-560, -300, 280], [-600, -360, 240]].forEach(([x, z, h]) => { this.mesh(this.group, new this.three.CylinderGeometry(20, 20, h, 8).translate(0, h / 2, 0), this.materials.sgGlass, x, 0, z); this.mesh(this.group, new this.three.CylinderGeometry(15, 20, 30, 8).translate(0, 15, 0), this.materials.sgGlass, x, h, z).rotation.y = Math.PI / 8; });
        [[245, 0], [205, 1], [185, 2]].forEach(([h, k]) => this.mesh(this.group, this.shapes.sweptBox(36, 30, h, 1, () => [0, 0], 12), this.materials.mbs, -470 + k * 60, 0, -620 + k * 25));
    }
    buildFlowerBeds() {
        for (let n = 0, tries = 0; n < 40 && tries < 800; tries++) {
            const x = TurboRandom.between(-160, 150), z = TurboRandom.between(-170, 130), rx = TurboRandom.between(4, 9), rz = TurboRandom.between(3, 6);
            if (this.line.near(x, z, this.line.width / 2 + TurboCourseLine.SHOULDER + 5 + Math.max(rx, rz)) || this.keepOut(x, z, rx))
                continue;
            this.mesh(this.group, new this.three.CylinderGeometry(1, 1, 0.35, 32), [this.materials.bedEdge, this.materials.flower, this.materials.flower], x, 0.12, z).scale.set(rx, 1, rz);
            n++;
        }
    }
    treeSpots() {
        const spots = [], b = TurboSingaporeScenery.PLAN.bay, tints = { 1: [0x4F9238, 0x5A9C40, 0x468632], 2: [0x5E8F3A, 0x6C9E42, 0x557F32], 3: [0x5E9A3A, 0x6BA843, 0x528A33] };
        const add = (x, z, kind) => spots.push({ x, z, kind, sc: kind === 3 ? TurboRandom.between(0.95, 1.3) : TurboRandom.between(0.85, 1.3), rot: TurboRandom.between(0, 6.28), tint: tints[kind][spots.length % 3] });
        const { mbs } = TurboSingaporeScenery.PLAN, mall = TurboSingaporeScenery.MALL_REACH, inMall = (x, z) => Math.abs(x - mbs.x) < mall.x && Math.abs(z - mbs.z) < mall.z;
        for (let a = 0; a < Math.PI * 2; a += 14 / (b.r + 6)) {
            const x = b.x + Math.cos(a) * (b.r + 6), z = b.z + Math.sin(a) * (b.r + 6);
            if (!this.line.near(x, z, 16) && !inMall(x, z) && !TurboSingaporeScenery.PLAN.reserve.some(([rx, rz, rr]) => Math.hypot(x - rx, z - rz) < rr))
                add(x, z, 3);
        }
        for (let tries = 0; spots.length < 760 && tries < 9000; tries++) {
            const x = TurboRandom.between(-650, 700), z = TurboRandom.between(-740, 470);
            if (this.line.near(x, z, 18) || this.keepOut(x, z, 4) || this.inCity(x, z, TurboSingaporeScenery.TREE_CLEAR.city) || spots.some(tree => Math.hypot(tree.x - x, tree.z - z) < TurboSingaporeScenery.TREE_CLEAR.trunk))
                continue;
            const r = Math.random();
            add(x, z, r < 0.38 ? 2 : r < 0.66 ? 3 : 1);
        }
        return spots;
    }
    buildLandmarks() {
        this.buildWater();
        this.buildMarinaBaySands();
        this.buildArtScience();
        this.buildHelixBridge();
        this.buildMerlion();
        this.buildEsplanade();
        this.buildGardens();
        this.buildFerrisWheel(TurboSingaporeScenery.PLAN.flyer, this.materials.wheel, this.materials.capsule);
        this.buildCity();
        this.buildFlowerBeds();
        this.plantTrees(this.treeSpots());
    }
    coveredMaterials() { return super.coveredMaterials().concat(this.materials.pavement, this.materials.sea, this.materials.bay); }
    build() {
        this.buildParkRoad();
        this.buildLandmarks();
    }
    buildParkRoad() {
        const ground = (m) => { m.receiveShadow = true; return m; };
        ground(this.ribbon(this.group, this.line.band(this.line.width / 2 + TurboCourseLine.SHOULDER + 1, -(this.line.width / 2 + TurboCourseLine.SHOULDER + 1), -0.02, -0.02), 1, this.common.grass));
        ground(this.ribbon(this.group, i => { const h = this.line.points[i].p.y, k = this.line.width / 2 + TurboCourseLine.SHOULDER + 1; return [this.line.edgeAt(i, k + 3 + h * 2.2, -h - 0.04), this.line.edgeAt(i, k, -0.03)]; }, 1, this.common.grass));
        ground(this.ribbon(this.group, i => { const h = this.line.points[i].p.y, k = this.line.width / 2 + TurboCourseLine.SHOULDER + 1; return [this.line.edgeAt(i, -k, -0.03), this.line.edgeAt(i, -(k + 3 + h * 2.2), -h - 0.04)]; }, 1, this.common.grass));
        this.buildRoadSurface();
        {
            const off = this.line.width / 2 + TurboCourseLine.SHOULDER;
            let folded = 0;
            const postGeo = new this.three.BoxGeometry(0.16, 1.0, 0.16).translate(0, 0.5, 0), mtx = new this.three.Matrix4();
            [1, -1].forEach(sg => {
                const rp = this.line.railPoints(off, sg, 4), pts = rp.idx.map(i => this.line.edgeAt(i, off * sg, 0));
                this.group.add(this.wallStrip(pts, 0.56, 0.7, this.common.armco));
                this.group.add(this.wallStrip(pts, 0.74, 0.88, this.common.armco));
                const postIdx = [];
                for (let i = 0; i < this.line.count; i += TurboSingaporeScenery.POST_EVERY)
                    if (rp.ok(i))
                        postIdx.push(i);
                const posts = new this.three.InstancedMesh(postGeo, this.common.post, postIdx.length);
                postIdx.forEach((i, k) => { const e = this.line.edgeAt(i, (off + 0.12) * sg, 0); posts.setMatrixAt(k, mtx.makeTranslation(e.x, e.y, e.z)); });
                posts.castShadow = true;
                posts.frustumCulled = false;
                this.group.add(posts);
                folded += rp.folded();
            });
            if (folded)
                console.warn("[turbolap] " + this.line.def.key + ": 난간이 꼬이는 코너가 있습니다(" + folded + "점 제외). 제어점을 완만하게 고치세요.");
            const poleGeo = new this.three.CylinderGeometry(0.07, 0.09, 7, 10);
            const flagGeo = new this.three.PlaneGeometry(2.2, 1.2, 8, 4).translate(1.1, -0.6, 0);
            for (let i = 18, k = 0; i < this.line.count; i += TurboSingaporeScenery.FLAG_EVERY, k++) {
                const sg = k % 2 ? 1 : -1, base = this.line.edgeAt(i, (off + 1.4) * sg, 0);
                const pole = new this.three.Mesh(poleGeo, this.common.pole);
                pole.position.set(base.x, base.y + 3.5, base.z);
                pole.castShadow = true;
                this.group.add(pole);
                const flag = new this.three.Mesh(flagGeo, this.materials.flag);
                flag.position.set(base.x, base.y + 6.9, base.z);
                flag.rotation.y = Math.atan2(this.line.points[i].t.x, this.line.points[i].t.z) - Math.PI / 2;
                flag.castShadow = true;
                this.group.add(flag);
            }
        }
    }
}
TurboSingaporeScenery.POST_EVERY = 3;
TurboSingaporeScenery.FLAG_EVERY = 36;
TurboSingaporeScenery.PLAN = {
    bay: { x: -40, z: -345, r: 175 },
    sea: -760,
    mbs: { x: 110, z: -600 },
    artscience: { x: -45, z: -600 },
    helixX: 60,
    merlionAngle: Math.PI * 0.5,
    esplanade: [[-240, -200, 44, 26, 34], [-292, -158, 36, 21, 29]],
    supertrees: { x: 280, z: -390 },
    domes: [{ x: 340, z: -610, rot: 0.35, ax: 58, h: 32, az: 40 }, { x: 440, z: -500, rot: -0.2, ax: 40, h: 46, az: 32, mountain: true }],
    flyer: { x: 330, z: -120, rot: Math.PI / 2, r: 75, hub: 88, depth: 3.2, hubW: 6, hubR: 3, tube: 0.9, spokes: 48, cabins: 28, cabR: 2.3, cabL: 5.5, legX: 30, legZ: 14, legR: 1.2, speed: 0.012, terminal: true },
    cbd: { x0: -950, x1: -330, z0: -780, z1: -230 },
    reserve: [[110, -595, 115], [-45, -600, 45], [60, -189, 14], [60, -501, 14], [-40, -165, 18], [-240, -200, 52], [-292, -158, 44], [280, -390, 85], [340, -610, 72], [440, -500, 52], [330, -120, 95]]
};
TurboSingaporeScenery.TREE_CLEAR = { city: 22, trunk: 6 };
TurboSingaporeScenery.MALL_REACH = { x: 114, z: 80 };
