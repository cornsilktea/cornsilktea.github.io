"use strict";
class TurboHongKongScenery extends TurboScenery {
    constructor(kit, line, materialShelf) {
        super(kit, line);
        this.materialShelf = materialShelf;
        this.hills = [];
        this.terrain = null;
        this.materials = materialShelf.get();
    }
    keepOut(x, z, pad) {
        const R = TurboHongKongScenery.PLAN.harbour;
        if (z > R.z0 - 22 - pad && z < R.z1 + 22 + pad)
            return true;
        return TurboHongKongScenery.PLAN.reserve.some(([rx, rz, rr]) => Math.hypot(x - rx, z - rz) < rr + pad);
    }
    islandSlope(x, z) {
        const o = TurboHongKongScenery.PLAN.slope, s = this.three.MathUtils.smoothstep;
        return o.h * s(-z, -o.z0, -o.z1) * s(x, o.x0, o.x1) * (1 - s(x, o.x2, o.x3));
    }
    groundAt(x, z) { let y = this.terrain ? this.terrain(x, z) : this.islandSlope(x, z); this.hills.forEach(o => { y = Math.max(y, this.hillHeightAt(o, x, z)); }); return y; }
    baseHeight(x, z) { return Math.min(...[[0, 0], [22, 22], [-22, 22], [22, -22], [-22, -22]].map(([a, b]) => this.groundAt(x + a, z + b))); }
    fitHillsToTrack(hills) {
        const side = this.line.width / 2 + TurboCourseLine.SHOULDER + 8;
        return hills.map(src => {
            const o = Object.assign({}, src);
            for (let k = 0; k < 50; k++) {
                let hit = false;
                for (let i = 0; i < this.line.count && !hit; i += 3) {
                    const s = this.line.points[i];
                    for (const off of [0, side, -side])
                        if (this.hillHeightAt(o, s.p.x + s.n.x * off, s.p.z + s.n.z * off) > s.p.y - 0.5) {
                            hit = true;
                            break;
                        }
                }
                if (!hit)
                    break;
                o.r *= 0.94;
            }
            return o;
        });
    }
    buildTerrain() {
        const o = TurboHongKongScenery.PLAN.slope, x0 = o.x0, x1 = o.x3, z0 = o.zEnd, z1 = -270, step = 6, isl = this.line.points.filter(s => s.p.z < -262), few = isl.filter((s, i) => i % 4 === 0);
        const edge = this.line.width / 2 + TurboCourseLine.SHOULDER + 2, s = this.three.MathUtils.smoothstep, lerp = this.three.MathUtils.lerp, slopeFromM = 45, slopeOnlyM = 230, idwReachM = 220;
        const islGrid = new TurboPointGrid(isl.map(q => q.p), 40), fewGrid = new TurboPointGrid(few.map(q => q.p), 60);
        const terrainAt = (x, z) => {
            if (z > z1)
                return 0;
            const nearest = islGrid.nearestWithin(x, z, slopeOnlyM);
            if (!nearest)
                return this.islandSlope(x, z);
            const bd = Math.sqrt(nearest.d2), ty = nearest.p.y;
            if (bd < edge)
                return ty - 0.3;
            let sw = 0, sy = 0;
            fewGrid.sumWithin(x, z, idwReachM, (p, d) => { const w = 1 / (d + 100); sw += w; sy += w * p.y; });
            const idw = sw > 0 ? sy / sw : ty, near = lerp(ty - 0.3, idw, s(bd, edge, edge + 22));
            return lerp(near, this.islandSlope(x, z), s(bd, slopeFromM, slopeOnlyM));
        };
        const g = new this.three.PlaneGeometry(x1 - x0, z1 - z0, Math.round((x1 - x0) / step), Math.round((z1 - z0) / step)).rotateX(-Math.PI / 2);
        const p = g.attributes.position, col = [], green = new this.three.Color(0x2E5231), tmp = new this.three.Color(), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        for (let i = 0; i < p.count; i++) {
            const h = terrainAt(p.getX(i) + cx, p.getZ(i) + cz);
            p.setY(i, h > 0.4 ? h - 0.06 : -0.3);
            tmp.copy(green).offsetHSL(0, 0, (this.shapes.hash3(i, 1, 2) - 0.5) * 0.06);
            col.push(tmp.r, tmp.g, tmp.b);
        }
        g.setAttribute("color", new this.three.Float32BufferAttribute(col, 3));
        g.computeVertexNormals();
        const mesh = new this.three.Mesh(g, this.materials.hill);
        mesh.position.set(cx, 0, cz);
        mesh.receiveShadow = true;
        this.group.add(mesh);
        return terrainAt;
    }
    buildGround() {
        const R = TurboHongKongScenery.PLAN.harbour, X = 4500;
        this.flatPlane(this.materials.pavement, -X, X, -3600, R.z0 - 20, -0.05);
        this.flatPlane(this.materials.plaza, -X, X, R.z0 - 20, R.z0, -0.04);
        this.flatPlane(this.materials.plaza, -X, X, R.z1, R.z1 + 20, -0.04);
        this.flatPlane(this.materials.pavement, -X, X, R.z1 + 20, 3600, -0.05);
        this.flatPlane(this.materials.water, -X, X, R.z0, R.z1, R.water);
        this.water.push(this.materials.water);
        [R.z0, R.z1].forEach((z, k) => {
            this.mesh(this.group, new this.three.BoxGeometry(2 * X, 3.4, 1.2), this.materials.concrete, 0, -1.0, z);
            const sg = k ? 1 : -1;
            [0.55, 1.05].forEach(y => this.mesh(this.group, new this.three.BoxGeometry(2 * X, 0.1, 0.1), this.materials.steel, 0, y, z + sg * 0.8));
        });
        this.hills.forEach(o => this.mesh(this.group, this.shapes.hillGeometry(o, !!o.rocky), this.materials.hill, o.x, 0, o.z));
    }
    suspensionBridge(a, b, off) {
        const R = TurboHongKongScenery.PLAN.harbour, gIn = off, gOut = off + 4.5, legLat = gOut + 2.6, gTop = 0.35, gBot = -4.6, panels = Math.round((b - a) * this.line.step / 8);
        const iT = [R.z0 + 14, R.z1 - 14].map(z => this.line.nearestInRange(a, b, z)), topY = this.line.points[iT[0]].p.y + 66, hangers = [], lights = [];
        [1, -1].forEach(sg => {
            const at = (i, d, y) => this.line.edgeAt(i, sg * d, y);
            [gOut, gIn + 0.2].forEach(d => this.ribbon(this.group, i => [at(i, d, gTop), at(i, d, gBot)], panels, this.materials.bridgeTruss, a, b));
            this.ribbon(this.group, i => [at(i, gIn, gTop), at(i, gOut, gTop)], 1, this.materials.steelDeck, a, b);
            this.ribbon(this.group, i => [at(i, gIn, gBot + 0.3), at(i, gOut, gBot + 0.3)], 1, this.materials.steelDeck, a, b);
            this.ribbon(this.group, i => [at(i, gOut + 0.06, gTop), at(i, gOut + 0.06, gTop - 0.3)], 1, this.materials.bridgeLight, a, b);
        });
        this.ribbon(this.group, this.line.band(gOut, -gOut, gBot, gBot), 1, this.materials.steelDeck, a, b);
        iT.forEach(i => {
            const s = this.line.points[i], yaw = Math.atan2(s.t.x, s.t.z), baseY = R.water - 1, hLeg = topY - baseY;
            [1, -1].forEach(sg => {
                const e = this.line.edgeAt(i, sg * legLat, 0), c = this.line.edgeAt(i, sg * (gOut + legLat) / 2, 0);
                this.mesh(this.group, new this.three.CylinderGeometry(1.7, 2.7, hLeg, 4).rotateY(Math.PI / 4), this.materials.bridgeLit, e.x, baseY + hLeg / 2, e.z).rotation.y = yaw;
                this.mesh(this.group, new this.three.CylinderGeometry(7, 8, 7, 28), this.materials.concrete, e.x, R.water + 1.5, e.z);
                this.mesh(this.group, new this.three.BoxGeometry(legLat - gOut + 3.2, 2.6, 5), this.materials.bridgeLit, c.x, topY + 0.6, c.z).rotation.y = yaw + Math.PI / 2;
                lights.push([e.x, topY + 2.4, e.z]);
            });
            [s.p.y + gBot - 1.4, s.p.y + 20, s.p.y + 40, topY - 2].forEach(y => { this.mesh(this.group, new this.three.BoxGeometry(2 * legLat + 4, 3, 3.4), this.materials.bridgeLit, s.p.x, y, s.p.z).rotation.y = yaw; });
        });
        const zc = (this.line.points[iT[0]].p.z + this.line.points[iT[1]].p.z) / 2, half = Math.abs(this.line.points[iT[1]].p.z - this.line.points[iT[0]].p.z) / 2, anchorD = 58, deckMid = this.line.points[this.line.nearestInRange(a, b, zc)].p.y;
        const cableY = (i) => { const s = this.line.points[i], dz = Math.abs(s.p.z - zc); if (dz <= half)
            return deckMid + gTop + 3 + (topY + 1.9 - deckMid - gTop - 3) * (dz / half) ** 2; return topY + 1.9 + (s.p.y + 1 - topY - 1.9) * Math.min(1, (dz - half) / anchorD); };
        const inCable = (i) => Math.abs(this.line.points[i].p.z - zc) <= half + anchorD, every = Math.max(1, Math.round(6 / this.line.step));
        [1, -1].forEach(sg => {
            const pts = [];
            for (let i = a; i <= b; i++) {
                const k = i % this.line.count;
                if (!inCable(k))
                    continue;
                const e = this.line.edgeAt(k, sg * gOut, 0), cy = cableY(k), bottom = this.line.points[k].p.y + gTop;
                pts.push(new this.three.Vector3(e.x, cy, e.z));
                if ((i - a) % every === 0 && cy - bottom > 1)
                    [-0.35, 0.35].forEach(d => hangers.push([new this.three.Vector3(e.x + this.line.points[k].t.x * d, bottom, e.z + this.line.points[k].t.z * d), new this.three.Vector3(e.x + this.line.points[k].t.x * d, cy, e.z + this.line.points[k].t.z * d)]));
            }
            if (pts.length < 4)
                return;
            this.mesh(this.group, new this.three.TubeGeometry(new this.three.CatmullRomCurve3(pts), pts.length * 2, 0.8, 10), this.materials.cable, 0, 0, 0);
            [pts[0], pts[pts.length - 1]].forEach(p => this.mesh(this.group, new this.three.BoxGeometry(11, 9, 15), this.materials.concrete, p.x, p.y - 3, p.z));
        });
        this.rods(this.group, this.materials.cable, hangers, 0.08, 4);
        const reds = new this.three.InstancedMesh(new this.three.IcosahedronGeometry(0.8, 0), this.materials.redLight, lights.length), mtx = new this.three.Matrix4();
        lights.forEach(([x, y, z], k) => reds.setMatrixAt(k, mtx.makeTranslation(x, y, z)));
        reds.frustumCulled = false;
        this.group.add(reds);
    }
    buildBridges() {
        const R = TurboHongKongScenery.PLAN.harbour, off = this.line.width / 2 + TurboCourseLine.SHOULDER + 1.5;
        this.line.ranges(i => { const z = this.line.points[i].p.z; return z > R.z0 - 60 && z < R.z1 + 60 && this.line.points[i].p.y > 2; }).forEach(([a, b]) => this.suspensionBridge(a, b, off));
    }
    buildIFC(o) {
        const g = this.groupAt(o.x, o.z), a = o.a * 2, H = o.H, k = a / 56;
        const top = this.towerStack(g, this.materials.ifc, [[a, a, 6 * k, H * 0.6], [a * 0.95, a * 0.95, 10 * k, H * 0.12], [a * 0.88, a * 0.88, 14 * k, H * 0.08], [a * 0.8, a * 0.8, 16 * k, H * 0.06]]);
        const cw = a * 0.8, core = this.shapes.prism(this.shapes.chamferShape(cw * 0.55, cw * 0.55, 3 * k), H * 0.07);
        this.mesh(g, core, this.materials.crownLit, 0, top, 0);
        [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz], n) => {
            const fh = H * (0.13 + (n % 2) * 0.02), off = cw / 2 - 8 * k;
            this.mesh(g, new this.three.CylinderGeometry(1.2 * k, 6 * k, fh, 4, 1).rotateY(Math.PI / 4), this.materials.crownLit, sx * off, top + fh / 2 - 2, sz * off);
        });
    }
    buildJardine(o) {
        const g = this.groupAt(o.x, o.z);
        this.mesh(g, new this.three.BoxGeometry(40, 165, 40).translate(0, 82.5, 0), this.materials.jardine, 0, 0, 0);
        this.mesh(g, new this.three.BoxGeometry(34, 8, 34).translate(0, 4, 0), this.materials.jardine, 0, 165, 0);
        this.mesh(g, new this.three.BoxGeometry(44, 6, 44).translate(0, 3, 0), this.materials.stoneLight, 0, 0, 0);
    }
    buildBOC(o) {
        const g = this.groupAt(o.x, o.z), s = 26, hts = [175, 215, 255, 300];
        this.mesh(g, new this.three.BoxGeometry(72, 12, 72).translate(0, 6, 0), this.materials.stone, 0, 0, 0);
        this.mesh(g, this.shapes.bocGeometry(s, hts, s, 2 * s), this.materials.boc, 0, 12, 0);
        [-1, 1].forEach(k => this.mesh(g, new this.three.CylinderGeometry(0.35, 0.8, 52, 8), this.materials.steel, -3.5, 12 + 296 + 26, k * 1.6));
    }
    buildHSBC(o) {
        const g = this.groupAt(o.x, o.z), slabs = [[-17, 112], [0, 150], [17, 132]], rods = [];
        slabs.forEach(([x, h]) => {
            this.mesh(g, new this.three.BoxGeometry(16, h, 34).translate(0, h / 2, 0), this.materials.hsbc, x, 0, 0);
            [24, 52, 80, 108, 136].forEach(y => { if (y < h - 5)
                this.mesh(g, this.shapes.scaleBoxUv(new this.three.BoxGeometry(16.8, 4.4, 35.2), 16.8, 4.4, 35.2, 8.4, 4.4), this.materials.truss, x, y, 0); });
        });
        [-25, -8.5, 8.5, 25].forEach((x, k) => {
            const h = Math.max(slabs[Math.min(2, k)][1], slabs[Math.max(0, k - 1)][1]) + 6;
            [-1, 1].forEach(sz => rods.push([new this.three.Vector3(x, 0, sz * 18), new this.three.Vector3(x, h, sz * 18)]));
        });
        this.rods(g, this.materials.steel, rods, 1.2, 8);
    }
    buildCentralPlaza(o) {
        const g = this.groupAt(o.x, o.z), s = 34, cut = 0.2, H = 270, P = [0, 1, 2].map(k => { const a = k / 3 * Math.PI * 2 + Math.PI / 2; return [Math.cos(a) * s, Math.sin(a) * s]; });
        const sh = new this.three.Shape(), outline = [];
        P.forEach((p, k) => {
            const nx = P[(k + 1) % 3], pv = P[(k + 2) % 3], a = [p[0] + (pv[0] - p[0]) * cut, p[1] + (pv[1] - p[1]) * cut], b = [p[0] + (nx[0] - p[0]) * cut, p[1] + (nx[1] - p[1]) * cut];
            if (k === 0)
                sh.moveTo(a[0], a[1]);
            else
                sh.lineTo(a[0], a[1]);
            sh.lineTo(b[0], b[1]);
            outline.push(a, b);
        });
        sh.closePath();
        this.mesh(g, this.shapes.prism(sh, H), this.materials.cpFacade, 0, 0, 0);
        const at = (p, y, k) => new this.three.Vector3(p[0] * k, y, -p[1] * k);
        this.materials.cpBands.forEach((m, j) => { const y = H - 32 + j * 8, segs = outline.map((p, k) => [at(p, y, 1.012), at(outline[(k + 1) % outline.length], y, 1.012)]); this.rods(g, m, segs, 0.35, 6); });
        this.rods(g, this.materials.goldLine, outline.map((p, k) => [at(p, H, 1.01), at(outline[(k + 1) % outline.length], H, 1.01)]), 0.45, 6);
        const apex = new this.three.Vector3(0, H + 34, 0);
        this.rods(g, this.materials.goldLine, P.map(p => [at(p, H, 0.62), apex]), 0.4, 6);
        this.mesh(g, new this.three.ConeGeometry(s * 0.62, 34, 3), this.materials.cpCrown, 0, H + 17, 0).rotation.y = Math.PI;
        this.mesh(g, new this.three.CylinderGeometry(0.4, 1.1, 58, 8), this.materials.steel, 0, H + 34 + 29, 0);
        [0, 1, 2].forEach(k => this.mesh(g, new this.three.CylinderGeometry(1.3, 1.3, 2.2, 12), this.materials.mastRing, 0, H + 40 + k * 5, 0));
        this.animations.push(t => this.materials.cpBands.forEach((m, j) => m.color.setHSL(((t * 0.03 + j * 0.08) % 1), 0.9, 0.6)));
    }
    buildTheCenter(o) {
        const g = this.groupAt(o.x, o.z), H = 240, tiers = [[34, 3, 10], [28, 3, 10], [22, 2.5, 10], [15, 2, 10], [9, 1.5, 12]];
        this.mesh(g, this.shapes.prism(this.shapes.chamferShape(40, 40, 4), H), this.materials.centerFacade, 0, 0, 0);
        const rings = [];
        for (let y = 12; y <= H; y += 7.5)
            rings.push([40.4, y]);
        let y = H;
        tiers.forEach(([w, c, h]) => { this.mesh(g, this.shapes.prism(this.shapes.chamferShape(w, w, c), h), this.materials.centerFacade, 0, y, 0); rings.push([w + 0.4, y + h]); y += h; });
        const ringGeo = (s) => { const hw = s / 2; return this.mergeGeometries([[hw, 0], [-hw, 0], [0, hw], [0, -hw]].map(([x, z]) => new this.three.BoxGeometry(x ? 0.35 : s, 0.35, z ? 0.35 : s).translate(x, 0, z))); };
        const mtx = new this.three.Matrix4(), col = new this.three.Color(), sizes = [...new Set(rings.map(r => r[0]))];
        const meshes = sizes.map(s => {
            const ys = rings.filter(r => r[0] === s).map(r => r[1]), m = new this.three.InstancedMesh(ringGeo(s), this.materials.centerNeon, ys.length);
            ys.forEach((yy, k) => { m.setMatrixAt(k, mtx.makeTranslation(0, yy, 0)); m.setColorAt(k, col.setRGB(1, 1, 1)); });
            m.frustumCulled = false;
            g.add(m);
            return { m, ys };
        });
        this.mesh(g, new this.three.CylinderGeometry(0.3, 0.8, 34, 8), this.materials.crownLit, 0, y + 17, 0);
        this.animations.push(t => meshes.forEach(({ m, ys }) => { ys.forEach((yy, k) => m.setColorAt(k, col.setHSL(((t * 0.06 + yy * 0.0035) % 1 + 1) % 1, 1, 0.55))); m.instanceColor.needsUpdate = true; }));
    }
    buildCheungKong(o) {
        const g = this.groupAt(o.x, o.z);
        this.mesh(g, new this.three.BoxGeometry(44, 250, 44).translate(0, 125, 0), this.materials.ckcPhoto, 0, 0, 0);
        this.mesh(g, new this.three.BoxGeometry(46, 10, 46).translate(0, 5, 0), this.materials.stoneLight, 0, 250, 0);
    }
    buildHopewell(o) {
        const g = this.groupAt(o.x, o.z);
        this.mesh(g, new this.three.CylinderGeometry(15, 15, 200, 48).translate(0, 100, 0), this.materials.office, 0, 0, 0);
        this.mesh(g, new this.three.CylinderGeometry(17.5, 17.5, 7, 48).translate(0, 3.5, 0), this.materials.darkGlass, 0, 200, 0);
        this.mesh(g, new this.three.CylinderGeometry(9, 12, 8, 32).translate(0, 4, 0), this.materials.towerWhite, 0, 207, 0);
    }
    buildHKCEC(o) {
        const g = this.groupAt(o.x, o.z);
        this.mesh(g, new this.three.CylinderGeometry(1, 1, 12, 64).translate(0, 6, 0), this.materials.darkGlass, 0, 0, 0).scale.set(46, 1, 28);
        [[0, 0, 50, 15, 32, 12], [-40, 10, 32, 10, 22, 10], [40, 10, 32, 10, 22, 10]].forEach(([x, z, ax, h, az, y]) => {
            this.mesh(g, new this.three.SphereGeometry(1, 64, 16, 0, Math.PI * 2, 0, Math.PI / 2), this.materials.roofMetal, x, y, z).scale.set(ax, h, az);
        });
    }
    buildClockTower(o) {
        const g = this.groupAt(o.x, o.z);
        this.mesh(g, new this.three.BoxGeometry(9, 30, 9).translate(0, 15, 0), this.materials.brick, 0, 0, 0);
        [0.6, 10, 20, 30].forEach(y => this.mesh(g, new this.three.BoxGeometry(9.8, 1.1, 9.8), this.materials.stoneLight, 0, y, 0));
        this.mesh(g, new this.three.BoxGeometry(8, 7, 8).translate(0, 3.5, 0), this.materials.brick, 0, 30.5, 0);
        for (let k = 0; k < 4; k++) {
            const a = k * Math.PI / 2;
            this.mesh(g, new this.three.PlaneGeometry(5, 5), this.materials.clock, Math.sin(a) * 4.05, 34, Math.cos(a) * 4.05).rotation.y = a;
        }
        this.mesh(g, new this.three.BoxGeometry(8.8, 0.9, 8.8), this.materials.stoneLight, 0, 37.9, 0);
        this.mesh(g, new this.three.CylinderGeometry(2.6, 3, 4.5, 8), this.materials.stoneLight, 0, 40.6, 0);
        this.mesh(g, new this.three.SphereGeometry(2.8, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.materials.copper, 0, 42.8, 0);
        this.mesh(g, new this.three.CylinderGeometry(0.08, 0.15, 7, 6), this.materials.steel, 0, 48.5, 0);
    }
    buildCulturalCentre(o) {
        const g = this.groupAt(o.x, o.z);
        const prof = (L, H) => { const s = new this.three.Shape(); s.moveTo(0, 0); s.lineTo(0, 9); s.quadraticCurveTo(L * 0.62, 10, L * 0.86, H); s.lineTo(L * 0.93, H - 1); s.quadraticCurveTo(L, H * 0.7, L, 0); s.closePath(); return s; };
        const wing = (L, H, D, x, z) => this.mesh(g, new this.three.ExtrudeGeometry(prof(L, H), { depth: D, bevelEnabled: false, curveSegments: 24 }).translate(-L / 2, 0, -D / 2), this.materials.pinkTile, x, 0, z).rotation.y = Math.PI / 2;
        wing(50, 40, 90, 0, 0);
        wing(36, 28, 45, -75, 5);
        this.mesh(g, new this.three.BoxGeometry(26, 9, 30).translate(0, 4.5, 0), this.materials.darkGlass, -45, 0, 0);
    }
    buildSpaceMuseum(o) {
        const g = this.groupAt(o.x, o.z);
        this.mesh(g, new this.three.CylinderGeometry(24, 24, 5, 48), this.materials.stoneLight, 0, 2.5, 0);
        this.mesh(g, new this.three.SphereGeometry(20, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), this.materials.domeTile, 0, 5, 0).scale.y = 1.15;
        this.mesh(g, new this.three.BoxGeometry(30, 10, 18).translate(0, 5, 0), this.materials.pinkTile, 26, 0, 4);
    }
    buildPeninsula(o) {
        const g = this.groupAt(o.x, o.z), block = (w, h, d, x, z) => { this.mesh(g, new this.three.BoxGeometry(w, h, d).translate(0, h / 2, 0), this.materials.colonial, x, 0, z); this.mesh(g, new this.three.BoxGeometry(w + 1, 1.2, d + 1), this.materials.stoneLight, x, h + 0.6, z); };
        block(44, 24, 20, 0, 8);
        block(12, 24, 26, -16, -14);
        block(12, 24, 26, 16, -14);
        block(34, 96, 18, 0, 22);
        this.mesh(g, new this.three.CylinderGeometry(8, 8, 0.8, 32), this.materials.concrete, 0, 97.6, 22);
    }
    buildICC(o) {
        const g = this.groupAt(o.x, o.z), H = 390;
        const top = this.towerStack(g, this.materials.icc, [[72, 72, 12, 14], [66, 66, 10, 16], [62, 62, 9, H - 30], [56, 56, 8, 12], [46, 50, 7, 10]]);
        this.mesh(g, this.shapes.prism(this.shapes.chamferShape(30, 38, 5), 5), this.materials.crownLit, 0, top, 0);
        const e = 31 - 4.5, e2 = 28 - 4;
        this.rods(g, this.materials.iccEdge, [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]) => [new this.three.Vector3(sx * e, 30, sz * e), new this.three.Vector3(sx * e, H, sz * e)]).concat([[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]) => [new this.three.Vector3(sx * e2, H, sz * e2), new this.three.Vector3(sx * e2, H + 12, sz * e2)])), 0.4, 6);
        this.mesh(this.group, new this.three.BoxGeometry(120, 24, 80).translate(0, 12, 0), this.materials.glass, -350, 0, 295);
        [[-450, 330], [-470, 250]].forEach(([x, z]) => this.mesh(this.group, new this.three.BoxGeometry(30, 262, 54).translate(0, 131, 0), this.materials.glass, x, 0, z));
    }
    buildOneIslandEast(o) {
        const g = this.groupAt(o.x, o.z, 0.3), H = 300;
        const top = this.towerStack(g, this.materials.oieFacade, [[50, 40, 5, H * 0.7], [47, 37, 8, H * 0.06], [43, 33, 10, H * 0.06], [37, 28, 11, H * 0.06], [30, 22, 10, H * 0.05], [22, 15, 7, H * 0.04]]);
        this.mesh(g, this.shapes.prism(this.shapes.chamferShape(14, 9, 4), 6), this.materials.crownLit, 0, top, 0);
        this.mesh(g, new this.three.BoxGeometry(64, 18, 58).translate(0, 9, 0), this.materials.glass, 0, 0, 0);
    }
    buildVictoriaDockside(o) {
        const g = this.groupAt(o.x, o.z), fins = [];
        this.mesh(g, new this.three.BoxGeometry(92, 26, 52).translate(0, 13, 0), this.materials.glass, -8, 0, -6);
        [6, 12, 18, 24].forEach(y => this.mesh(g, new this.three.BoxGeometry(92.6, 0.7, 52.6), this.materials.goldLine, -8, y, -6));
        [[44, 150, 30, 26], [38, 42, 26, 176], [30, 38, 22, 218]].forEach(([w, h, d, y]) => {
            this.mesh(g, new this.three.BoxGeometry(w, h, d).translate(0, h / 2, 0), this.materials.vdPhoto, 12, y, 8);
            this.mesh(g, new this.three.BoxGeometry(w + 1.2, 1.4, d + 1.2), this.materials.goldLine, 12, y + h, 8);
            [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => fins.push([new this.three.Vector3(12 + a * (w / 2 + 0.3), y, 8 + b * (d / 2 + 0.3)), new this.three.Vector3(12 + a * (w / 2 + 0.3), y + h, 8 + b * (d / 2 + 0.3))]));
        });
        this.rods(g, this.materials.goldLine, fins, 0.35, 6);
    }
    buildNinaTower(o) {
        const g = this.groupAt(o.x, o.z, -0.4), H = 318;
        this.towerStack(g, this.materials.ninaPhoto, [[50, 46, 7, H * 0.55], [47, 43, 7, H * 0.3], [44, 40, 7, H * 0.15]]);
        const crown = this.mesh(g, new this.three.BoxGeometry(34, 30, 30), this.materials.escGlass, 0, H + 8, 0);
        crown.rotation.z = 0.28;
        crown.castShadow = false;
        [[-1, 170], [1, 150]].forEach(([s, h]) => this.mesh(g, new this.three.CylinderGeometry(34, 34, h, 40, 1, false, 0, Math.PI * 0.75).translate(0, h / 2, 0), this.materials.ninaPhoto, s * 62, 0, 40).rotation.y = s > 0 ? Math.PI * 0.9 : Math.PI * 0.35);
    }
    buildPeakTower() {
        const o = TurboHongKongScenery.PLAN.peakTower, g = this.groupAt(o.x, o.z, 0.2);
        const pts = [[5, 0], [5, 12], [9, 13], [18, 16], [27, 21], [29, 24], [26, 24.6], [14, 20.5], [0.1, 20]].map(([r, y]) => new this.three.Vector2(r, y));
        this.mesh(g, new this.three.LatheGeometry(pts, 64), this.materials.peakLit, 0, 0, 0).scale.set(1, 1, 0.62);
        this.mesh(g, new this.three.CylinderGeometry(15, 13, 7, 48, 1, true).translate(0, 16.5, 0), this.materials.glass, 0, 0, 0).scale.set(1, 1, 0.62);
        this.mesh(g, new this.three.TorusGeometry(28.6, 0.22, 6, 96).rotateX(Math.PI / 2), this.materials.peakRim, 0, 24.2, 0).scale.set(1, 1, 0.62);
        this.mesh(g, new this.three.BoxGeometry(12, 12, 8).translate(0, 6, 0), this.materials.glass, 0, 0, 0);
        this.mesh(g, new this.three.BoxGeometry(40, 14, 26).translate(0, 7, 0), this.materials.glass, 48, -2, 18);
    }
    inEscalator(z) { const e = TurboHongKongScenery.PLAN.escalator; return z > e.z0 && z < e.z1; }
    setupEscalatorLanes() {
        const zone = this.line.ranges(i => this.inEscalator(this.line.points[i].p.z) && Math.abs(this.line.points[i].t.z) > 0.7)[0];
        if (!zone)
            return null;
        const [a, b] = zone, ramp = Math.round(26 / this.line.step), wide = this.line.width / 2 + TurboCourseLine.SHOULDER - 1, narrow = 6;
        for (let i = a; i <= b; i++)
            this.line.points[i].lim = this.three.MathUtils.lerp(wide, narrow, this.three.MathUtils.smoothstep(Math.min(i - a, b - i) / ramp, 0, 1));
        return [a, b, ramp];
    }
    buildMidLevelsEscalator(zone) {
        if (!zone)
            return;
        const [a, b, ramp] = zone, lim = (i) => this.line.points[i].lim, roofY = 6.4, step = Math.max(1, Math.round(3.2 / this.line.step)), rods = [], posts = [], sign = new this.three.MeshBasicMaterial({ map: this.materialShelf.escalatorSignTexture() });
        const landing = Math.max(2, Math.round(3 / this.line.step)), treadY = (i) => 0.05 + 0.06 * this.three.MathUtils.smoothstep(Math.min(i - a, b - i) / landing, 0, 1);
        const deck = (mat, vRepeat, from, to) => { this.ribbon(this.group, i => [this.line.edgeAt(i, lim(i) + 0.2, treadY(i)), this.line.edgeAt(i, -lim(i) - 0.2, treadY(i))], vRepeat, mat, from, to).receiveShadow = true; };
        deck(this.materials.escTread, Math.round((b - a - 2 * landing) * this.line.step / 0.42), a + landing, b - landing);
        deck(this.materials.escLanding[0], 1, a, a + landing);
        deck(this.materials.escLanding[1], 1, b - landing, b);
        [1, -1].forEach(sg => {
            const at = (i, d, y) => this.line.edgeAt(i, sg * (lim(i) + d), y);
            this.ribbon(this.group, i => [at(i, 0.2, 0.12), at(i, 1.45, 0.12)], 1, this.materials.escFloor, a, b);
            this.ribbon(this.group, i => [at(i, 0.22, 1.13), at(i, 0.48, 1.13)], 1, this.materials.handrail, a, b);
            this.ribbon(this.group, i => [at(i, 0.48, 1.13), at(i, 0.48, 0.97)], 1, this.materials.handrail, a, b);
            this.ribbon(this.group, i => [at(i, 1.4, 0.95), at(i, 1.4, 0.12)], 1, this.materials.escRoof, a, b);
            for (let i = a; i <= b; i += step) {
                const e = at(i, 1.46, 0);
                rods.push([e.clone(), new this.three.Vector3(e.x, e.y + roofY, e.z)]);
                const h = at(i, 0.35, 0.12);
                posts.push([h.clone(), new this.three.Vector3(h.x, h.y + 0.98, h.z)]);
            }
        });
        this.ribbon(this.group, i => [this.line.edgeAt(i, lim(i) + 1.7, roofY), this.line.edgeAt(i, -lim(i) - 1.7, roofY)], 1, this.materials.escRoof, a, b);
        [1, -1].forEach(d => this.ribbon(this.group, i => [this.line.edgeAt(i, d * 1.1 + 0.25, roofY - 0.08), this.line.edgeAt(i, d * 1.1 - 0.25, roofY - 0.08)], 1, this.materials.escLight, a, b));
        for (let i = a; i <= b; i += step)
            rods.push([this.line.edgeAt(i, lim(i) + 1.46, roofY - 0.1), this.line.edgeAt(i, -lim(i) - 1.46, roofY - 0.1)]);
        this.rods(this.group, this.materials.escRoof, rods, 0.12, 6);
        this.rods(this.group, this.materials.handrail, posts, 0.05, 6);
        [a + Math.round(ramp * 0.6), b - Math.round(ramp * 0.6)].forEach((i, k) => {
            const s = this.line.points[i], w2 = lim(i) + 1.7, yaw = Math.atan2(s.t.x, s.t.z);
            this.mesh(this.group, new this.three.BoxGeometry(2 * w2 + 0.6, 2, 0.7), this.materials.escRoof, s.p.x, s.p.y + roofY + 0.3, s.p.z).rotation.y = yaw;
            if (k)
                return;
            const pl = new this.three.Mesh(new this.three.PlaneGeometry(Math.min(15, 2 * w2 - 1), 1.7), sign);
            pl.position.set(s.p.x - s.t.x * 0.4, s.p.y + roofY + 0.3, s.p.z - s.t.z * 0.4);
            pl.rotation.y = Math.atan2(-s.t.x, -s.t.z);
            this.group.add(pl);
        });
        this.animations.push(t => { this.materials.escTread.map.offset.y = -((t * 0.6) % 1); });
    }
    buildPhotoAccents() {
        const ck = TurboHongKongScenery.PLAN.cheungKong, cy = this.baseHeight(ck.x, ck.z), rods = [];
        [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => rods.push([new this.three.Vector3(ck.x + a * 22.2, cy, ck.z + b * 22.2), new this.three.Vector3(ck.x + a * 22.2, cy + 260, ck.z + b * 22.2)]));
        this.rods(this.group, this.materials.greenLine, rods, 0.45, 6);
    }
    buildFerryPiers() {
        const R = TurboHongKongScenery.PLAN.harbour;
        [[R.z0, -1], [R.z1, 1]].forEach(([zb, sg]) => {
            const z = zb - sg * 9;
            this.mesh(this.group, new this.three.BoxGeometry(30, 1.2, 18), this.materials.concrete, 8, 0, z);
            this.mesh(this.group, new this.three.BoxGeometry(24, 7, 12).translate(0, 3.5, 0), this.materials.white, 8, 0.6, z + sg);
            this.mesh(this.group, new this.three.BoxGeometry(25.5, 1, 13.5), this.materials.ferryGreen, 8, 8.1, z + sg);
            if (sg < 0) {
                this.mesh(this.group, new this.three.BoxGeometry(3.2, 16, 3.2).translate(0, 8, 0), this.materials.white, 20, 0.6, z + sg);
                this.mesh(this.group, new this.three.ConeGeometry(2.6, 3, 4), this.materials.ferryGreen, 20, 18.1, z + sg).rotation.y = Math.PI / 4;
            }
        });
    }
    makeStarFerry() {
        const g = new this.three.Group(), L = 34, Bw = 9;
        const plan = (l, b, r) => { const s = new this.three.Shape(); s.moveTo(-l / 2 + r, -b / 2); s.lineTo(l / 2 - r, -b / 2); s.quadraticCurveTo(l / 2, -b / 2, l / 2, 0); s.quadraticCurveTo(l / 2, b / 2, l / 2 - r, b / 2); s.lineTo(-l / 2 + r, b / 2); s.quadraticCurveTo(-l / 2, b / 2, -l / 2, 0); s.quadraticCurveTo(-l / 2, -b / 2, -l / 2 + r, -b / 2); return s; };
        const slab = (l, b, r, d, mat, y) => this.mesh(g, new this.three.ExtrudeGeometry(plan(l, b, r), { depth: d, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2), mat, 0, y, 0);
        const cabin = (l, h, b, y) => this.mesh(g, this.shapes.scaleBoxUv(new this.three.BoxGeometry(l, h, b), l, h, b, 4, h), this.materials.ferryWin, 0, y, 0);
        slab(L, Bw, 4, 2.4, this.materials.ferryGreen, -0.6);
        slab(L + 0.4, Bw + 0.4, 4.2, 0.35, this.materials.white, 1.8);
        cabin(L - 6, 2.4, Bw - 1.2, 3.35);
        slab(L - 3, Bw - 0.2, 3.5, 0.3, this.materials.ferryGreen, 4.55);
        cabin(L - 12, 2.2, Bw - 2, 5.95);
        slab(L - 10, Bw - 1.2, 3, 0.3, this.materials.ferryGreen, 7.05);
        [-1, 1].forEach(sx => this.mesh(g, new this.three.BoxGeometry(2.6, 1.8, 3.4), this.materials.white, sx * (L / 2 - 8), 8.25, 0));
        this.mesh(g, new this.three.CylinderGeometry(0.12, 0.12, 4, 6), this.materials.steel, 0, 9.3, 0);
        const holder = new this.three.Group();
        g.rotation.y = Math.PI / 2;
        holder.add(g);
        return holder;
    }
    makeJunk() {
        const g = new this.three.Group(), sh = new this.three.Shape();
        sh.moveTo(-12, 3.8);
        sh.quadraticCurveTo(-12.4, 1.2, -10, 0);
        sh.lineTo(8, 0);
        sh.quadraticCurveTo(12, 0.4, 13, 2.6);
        sh.quadraticCurveTo(0, 2.2, -12, 3.8);
        this.mesh(g, new this.three.ExtrudeGeometry(sh, { depth: 5.6, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -2.8), this.materials.wood, 0, 0, 0);
        this.mesh(g, new this.three.BoxGeometry(6, 2.2, 4.6), this.materials.wood, -7, 4.4, 0);
        [[7, 11], [0, 14], [-7, 9]].forEach(([x, hgt]) => {
            this.mesh(g, new this.three.CylinderGeometry(0.14, 0.2, hgt + 3, 6), this.materials.wood, x, 2.5 + (hgt + 3) / 2, 0);
            const s = new this.three.Shape(), wd = hgt * 0.62;
            s.moveTo(0.3, 1.5);
            s.lineTo(0.3, hgt);
            s.quadraticCurveTo(-wd * 0.5, hgt + 1.8, -wd, hgt - 1.2);
            s.quadraticCurveTo(-wd * 1.05, hgt * 0.5, -wd * 0.85, 1.5);
            s.closePath();
            this.mesh(g, new this.three.ShapeGeometry(s, 12), this.materials.sail, x, 2.6, 0.3);
        });
        return g;
    }
    buildHarbourBoats() {
        const R = TurboHongKongScenery.PLAN.harbour;
        [[-2, 0], [18, 0.5]].forEach(([x, phase]) => {
            const f = this.makeStarFerry();
            this.group.add(f);
            this.animations.push(t => {
                const u = (t / 80 + phase) % 1, leg = (u < 0.5 ? u : u - 0.5) * 2, s = this.three.MathUtils.smoothstep(leg, 0.12, 0.88), zA = R.z0 + 20, zB = R.z1 - 20;
                f.position.set(x, R.water + 0.1 + Math.sin(t * 1.3 + x) * 0.08, u < 0.5 ? zA + (zB - zA) * s : zB + (zA - zB) * s);
            });
        });
        const junk = this.makeJunk();
        this.group.add(junk);
        this.animations.push(t => { const a = t * 0.018; junk.position.set(-10 + 180 * Math.cos(a), R.water - 0.6 + Math.sin(t * 1.1) * 0.1, 42 * Math.sin(a)); junk.rotation.y = Math.atan2(-42 * Math.cos(a), -180 * Math.sin(a)); });
        [[-38, 7, 0], [12, -5, 0.3], [48, 9, 0.6]].forEach(([z, v, ph]) => {
            const b = new this.three.Group();
            this.mesh(b, new this.three.BoxGeometry(9, 1.6, 3.2), this.materials.white, 0, 0.4, 0);
            this.mesh(b, new this.three.BoxGeometry(3.4, 1.6, 2.4), this.materials.darkGlass, -0.8, 1.9, 0);
            this.group.add(b);
            this.animations.push(t => { const x = ((t * v + ph * 1800) % 1800 + 1800) % 1800 - 900; b.position.set(x, R.water, z); b.rotation.y = v > 0 ? 0 : Math.PI; });
        });
    }
    neonGeometries() {
        return [0, 1, 2, 3, 4, 5, 6, 7].map(k => {
            const vertical = k < 4, u0 = vertical ? k * 0.125 : 0.5, u1 = vertical ? u0 + 0.125 : 1, v1 = vertical ? 1 : 1 - (k - 4) * 0.25, v0 = vertical ? 0 : v1 - 0.25;
            const front = new this.three.PlaneGeometry(1, 1), uv = front.attributes.uv;
            for (let i = 0; i < uv.count; i++)
                uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
            const back = front.clone().rotateY(Math.PI).translate(0, 0, -0.05);
            return this.mergeGeometries([front.translate(0, 0, 0.05), back]);
        });
    }
    buildCity() {
        const sets = { resi: [], monster: [], glass: [], office: [], shop: [], roof: [] }, signs = [0, 1, 2, 3, 4, 5, 6, 7].map(() => []), placed = [], redLights = [];
        const offBase = this.line.width / 2 + TurboCourseLine.SHOULDER + 6, pastel = [0xF4E9DC, 0xF2D9D2, 0xDCE7F0, 0xDDEBDD, 0xF3EDC9, 0xFFFFFF, 0xE9E2F0];
        const pick = (kinds) => { let r = Math.random(); for (const [k, p] of kinds) {
            r -= p;
            if (r < 0)
                return k;
        } return kinds[0][0]; };
        const push = (k, x, y, z, w, h, d, rot) => sets[k].push([x, y, z, w, h, d, rot, k === "resi" ? pastel[(Math.random() * pastel.length) | 0] : -1]);
        [1, -1].forEach(sg => {
            let i = 0;
            while (i < this.line.count) {
                const len = TurboRandom.between(12, 22), gap = TurboRandom.between(1.5, 4), steps = Math.max(1, Math.round(len / this.line.step)), s = this.line.points[(i + Math.round(steps / 2)) % this.line.count];
                i += steps + Math.max(1, Math.round(gap / this.line.step));
                const hill = s.p.z < -300;
                if (s.p.y > 0.4 && !hill)
                    continue;
                if (hill && Math.abs(s.t.z) < 0.7 && s.n.z * sg > 0)
                    continue;
                const kowloon = s.p.z > 0, depth = TurboRandom.between(14, 22), off = offBase + depth / 2, rot = Math.atan2(-s.t.z, s.t.x), c = Math.cos(rot), sn = Math.sin(rot);
                const x = s.p.x + s.n.x * off * sg, z = s.p.z + s.n.z * off * sg, hw = len / 2, hd = depth / 2;
                const corners = [[hw, hd], [hw, -hd], [-hw, hd], [-hw, -hd]].map(([a, b]) => [x + a * c + b * sn, z - a * sn + b * c]);
                const vc = TurboHongKongScenery.PLAN.viewCorridor;
                if (corners.some(([cx, cz]) => this.line.near(cx, cz, offBase - 1.5) || this.keepOut(cx, cz, 0) || (cx > vc.x0 && cx < vc.x1 && cz > vc.z0 && cz < vc.z1)))
                    continue;
                const rad = Math.hypot(hw, hd) * 0.8;
                if (placed.some(p => Math.hypot(p[0] - x, p[1] - z) < p[2] + rad))
                    continue;
                placed.push([x, z, rad]);
                const esc = this.inEscalator(s.p.z), y0 = hill ? s.p.y - 3 : 0;
                const h = kowloon ? (Math.random() < 0.3 ? TurboRandom.between(80, 140) : TurboRandom.between(34, 80)) : hill ? (esc ? TurboRandom.between(45, 100) : TurboRandom.between(22, 60)) : (Math.random() < 0.45 ? TurboRandom.between(120, 210) : TurboRandom.between(55, 120));
                push(pick(kowloon ? [["resi", 0.5], ["monster", 0.22], ["office", 0.28]] : hill ? [["resi", 0.7], ["office", 0.3]] : [["glass", 0.5], ["office", 0.3], ["resi", 0.2]]), x, y0, z, len, h + 3, depth, rot);
                sets.shop.push([x, y0, z, len + 0.3, 8, depth + 0.3, rot, -1]);
                if (!kowloon && !(esc && Math.random() < 0.6) && (hill || Math.random() > 0.35))
                    continue;
                for (let a = -hw + 2; a < hw - 1; a += TurboRandom.between(3.5, 6)) {
                    const type = Math.random() < 0.5 ? (Math.random() * 4) | 0 : 4 + ((Math.random() * 4) | 0), vertical = type < 4;
                    const out = vertical ? 2.3 : TurboRandom.between(4.2, 5.6), hgt = vertical ? TurboRandom.between(6, 10) : out * TurboRandom.between(0.34, 0.42), bottom = TurboRandom.between(5.5, vertical ? 12 : 17);
                    if (bottom + hgt > h - 2)
                        continue;
                    const lat = offBase - out / 2 - 0.3;
                    signs[type].push([s.p.x + s.n.x * lat * sg + s.t.x * a, y0 + (hill ? 3 : 0) + bottom + hgt / 2, s.p.z + s.n.z * lat * sg + s.t.z * a, out, hgt, rot + Math.PI / 2]);
                }
            }
        });
        for (let gx = -1650; gx <= 1650; gx += 34)
            for (let gz = -1400; gz <= 1500; gz += 34) {
                if (Math.random() < 0.1)
                    continue;
                const x = gx + TurboRandom.between(-7, 7), z = gz + TurboRandom.between(-7, 7), kowloon = z > 0, w = TurboRandom.between(12, 23), d = TurboRandom.between(12, 23), rad = Math.hypot(w, d) / 2;
                if (this.keepOut(x, z, rad) || this.line.near(x, z, 36 + rad))
                    continue;
                if (placed.some(p => Math.hypot(p[0] - x, p[1] - z) < p[2] + rad))
                    continue;
                const base = this.groundAt(x, z);
                if (base > (kowloon ? 45 : 170))
                    continue;
                const slope = base > 4, core = !kowloon && z > -520 && Math.abs(x) < 700;
                const vc = TurboHongKongScenery.PLAN.viewCorridor, inView = x > vc.x0 && x < vc.x1 && z > vc.z0 && z < vc.z1;
                const h = inView ? TurboRandom.between(14, 30) : kowloon ? (Math.random() < 0.16 ? TurboRandom.between(95, 170) : TurboRandom.between(32, 90)) : slope ? (z < -600 ? TurboRandom.between(14, 40) : TurboRandom.between(40, 100)) : core ? (Math.random() < 0.3 ? TurboRandom.between(120, 185) : TurboRandom.between(55, 125)) : TurboRandom.between(50, 130);
                const kind = pick(kowloon ? [["resi", 0.58], ["monster", 0.14], ["office", 0.18], ["glass", 0.1]] : slope ? [["resi", 0.8], ["glass", 0.2]] : core ? [["glass", 0.5], ["office", 0.3], ["resi", 0.2]] : [["resi", 0.55], ["office", 0.25], ["glass", 0.2]]);
                const y0 = slope ? base - 4 : 0, hh = h + (slope ? 4 : 0), rot = TurboRandom.between(-0.08, 0.08);
                push(kind, x, y0, z, w, hh, d, rot);
                if (Math.random() < 0.5)
                    sets.roof.push([x, y0 + hh, z, w * TurboRandom.between(0.25, 0.45), TurboRandom.between(2.5, 5), d * TurboRandom.between(0.25, 0.45), rot, -1]);
                if (h > 110)
                    redLights.push([x, y0 + hh + 1.2, z]);
            }
        const box = new this.three.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mtx = new this.three.Matrix4(), q = new this.three.Quaternion(), tint = new this.three.Color(), v = new this.three.Vector3(), sc = new this.three.Vector3();
        const mats = { resi: this.materials.resi, monster: this.materials.monster, glass: this.materials.glass, office: this.materials.office, shop: this.materials.hkShop, roof: this.materials.concrete };
        Object.keys(sets).forEach(k => {
            const list = sets[k];
            if (!list.length)
                return;
            const mesh = new this.three.InstancedMesh(box, mats[k], list.length);
            list.forEach(([x, y, z, w, h, d, r, col], i) => {
                q.setFromAxisAngle(this.up, r);
                mesh.setMatrixAt(i, mtx.compose(v.set(x, y, z), q, sc.set(w, h, d)));
                mesh.setColorAt(i, col >= 0 ? tint.setHex(col) : k === "shop" ? tint.setRGB(1, 1, 1) : tint.setRGB(TurboRandom.between(0.86, 1), TurboRandom.between(0.88, 1), TurboRandom.between(0.9, 1)));
            });
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            this.group.add(mesh);
        });
        this.buildShadowCasterCells(Object.values(sets).flat(), box, this.materials.concrete);
        if (redLights.length) {
            const reds = new this.three.InstancedMesh(new this.three.IcosahedronGeometry(0.9, 0), this.materials.redLight, redLights.length);
            redLights.forEach(([x, y, z], i) => reds.setMatrixAt(i, mtx.makeTranslation(x, y, z)));
            reds.frustumCulled = false;
            this.group.add(reds);
            this.animations.push(t => { this.materials.redLight.color.setRGB(Math.sin(t * 2.2) > 0 ? 1.6 : 0.35, 0.08, 0.06); });
        }
        const neonGeos = this.neonGeometries();
        signs.forEach((list, k) => {
            if (!list.length)
                return;
            const mesh = new this.three.InstancedMesh(neonGeos[k], this.materials.neon, list.length);
            list.forEach(([x, y, z, w, h, r], i) => { q.setFromAxisAngle(this.up, r); mesh.setMatrixAt(i, mtx.compose(v.set(x, y, z), q, sc.set(w, h, 1))); });
            mesh.frustumCulled = false;
            this.group.add(mesh);
        });
        return Object.values(sets).flat();
    }
    harbourTreeSpots() {
        const R = TurboHongKongScenery.PLAN.harbour, spots = [], green = [0x4F9238, 0x5A9C40, 0x468632];
        [R.z0 - 11, R.z1 + 11].forEach(z => {
            for (let x = -1500; x <= 1500; x += TurboRandom.between(12, 20)) {
                if (this.line.near(x, z, 22) || !this.line.near(x, z, TurboForest.FAR_M) || TurboHongKongScenery.PLAN.reserve.some(([rx, rz, rr]) => Math.hypot(x - rx, z - rz) < rr + 4))
                    continue;
                spots.push({ x, z, sc: TurboRandom.between(0.6, 0.85), rot: TurboRandom.between(0, 6.28), kind: 1, tint: green[spots.length % 3] });
            }
        });
        return spots;
    }
    hillsideTreeSpots(terrainAt) {
        const spots = [], green = [0x3F7A2E, 0x4A8634, 0x376C29], side = this.line.width / 2 + TurboCourseLine.SHOULDER + 3;
        for (let i = 0; i < this.line.count; i += 4) {
            const s = this.line.points[i];
            if (s.p.y < 3 || s.p.z > -200)
                continue;
            [1, -1].forEach(sg => {
                if (Math.random() < 0.3)
                    return;
                const off = side + TurboRandom.between(0, 12), x = s.p.x + s.n.x * off * sg, z = s.p.z + s.n.z * off * sg;
                if (this.line.near(x, z, side - 1) || this.keepOut(x, z, 2))
                    return;
                spots.push({ x, y: terrainAt(x, z) - 0.4, z, sc: TurboRandom.between(0.8, 1.2), rot: TurboRandom.between(0, 6.28), kind: 1, tint: green[i % 3] });
            });
        }
        return spots;
    }
    buildSkyBeams() {
        const geo = new this.three.CylinderGeometry(0.3, 3.6, 520, 16, 8, true).translate(0, 260, 0), col = [], p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const k = Math.pow(1 - p.getY(i) / 520, 1.8);
            col.push(k, k, k);
        }
        geo.setAttribute("color", new this.three.Float32BufferAttribute(col, 3));
        const at = (o, dy) => [o.x, this.baseHeight(o.x, o.z) + dy, o.z];
        [at(TurboHongKongScenery.PLAN.ifc2, 352), at(TurboHongKongScenery.PLAN.boc, 318), at(TurboHongKongScenery.PLAN.centralPlaza, 330), at(TurboHongKongScenery.PLAN.center, 282), [TurboHongKongScenery.PLAN.icc.x, 412, TurboHongKongScenery.PLAN.icc.z], at(TurboHongKongScenery.PLAN.cheungKong, 262)].forEach(([x, y, z], k) => {
            const yaw = new this.three.Group();
            yaw.position.set(x, y, z);
            this.group.add(yaw);
            [0, Math.PI].forEach((ph, j) => {
                const beam = new this.three.Mesh(geo, this.materials.beam[(k + j) % this.materials.beam.length]);
                beam.renderOrder = 3;
                yaw.add(beam);
                this.animations.push(t => { beam.rotation.set(0, ph, 0.42 + 0.22 * Math.sin(t * 0.45 + k * 1.7 + ph)); });
            });
            this.animations.push(t => { yaw.rotation.y = t * (0.18 + k * 0.03) + k; });
        });
    }
    buildHarbourGlow() {
        const R = TurboHongKongScenery.PLAN.harbour, lists = this.materials.streak.map(() => []), weights = [0.46, 0.38, 0.06, 0.05, 0.05];
        const pick = () => { let r = Math.random(); for (let k = 0; k < weights.length; k++) {
            r -= weights[k];
            if (r < 0)
                return k;
        } return 0; };
        [[R.z0, 0], [R.z1, Math.PI]].forEach(([shore, rot]) => {
            for (let x = -1300; x <= 1300; x += TurboRandom.between(6, 18)) {
                const len = TurboRandom.between(20, 62) * (Math.abs(x) < 400 ? 1.2 : 0.8), wid = TurboRandom.between(1.2, 3.2), dir = rot ? -1 : 1;
                lists[pick()].push([x, shore + dir * len / 2, len, wid, rot]);
            }
        });
        [[TurboHongKongScenery.PLAN.ifc2.x, R.z0, 0, 1], [TurboHongKongScenery.PLAN.boc.x, R.z0, 0, 1], [TurboHongKongScenery.PLAN.centralPlaza.x, R.z0, 0, 3], [TurboHongKongScenery.PLAN.wheel.x, R.z0, 0, 3], [TurboHongKongScenery.PLAN.icc.x, R.z1, Math.PI, 2], [TurboHongKongScenery.PLAN.cultural.x, R.z1, Math.PI, 0]].forEach(([x, shore, rot, k]) => {
            const len = 95, dir = rot ? -1 : 1;
            lists[k].push([x, shore + dir * len / 2, len, 12, rot]);
        });
        const geo = new this.three.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mtx = new this.three.Matrix4(), q = new this.three.Quaternion(), v = new this.three.Vector3(), sc = new this.three.Vector3();
        lists.forEach((list, k) => {
            if (!list.length)
                return;
            const mesh = new this.three.InstancedMesh(geo, this.materials.streak[k], list.length);
            list.forEach(([x, z, len, wid, rot], i) => { q.setFromAxisAngle(this.up, rot); mesh.setMatrixAt(i, mtx.compose(v.set(x, R.water + 0.06, z), q, sc.set(wid, 1, len))); });
            mesh.frustumCulled = false;
            mesh.renderOrder = 2;
            this.group.add(mesh);
            this.animations.push(t => { this.materials.streak[k].opacity = 0.32 + 0.1 * Math.sin(t * 1.9 + k * 2.1); });
        });
    }
    coveringMaterials() { return super.coveringMaterials().concat(this.materials.escTread, this.materials.escRoof, this.materials.escFloor, this.materials.handrail, this.materials.escLanding); }
    coveredMaterials() { return super.coveredMaterials().concat(this.materials.hill, this.materials.pavement, this.materials.plaza, this.materials.water); }
    finishLook() { new TurboNightMatte(this.three).apply(this.group); }
    build() {
        this.hills = this.fitHillsToTrack(TurboHongKongScenery.PLAN.hills);
        const escalatorZone = this.setupEscalatorLanes();
        this.buildRoadSurface(escalatorZone ? [escalatorZone] : []);
        const o = TurboHongKongScenery.PLAN.slope, onHillTerrain = (p) => p.x > o.x0 && p.x < o.x3 && p.z > o.zEnd && p.z < -270;
        this.buildRiverRoadside(TurboHongKongScenery.PLAN.harbour, true, i => onHillTerrain(this.line.points[i].p) ? Math.min(this.line.points[i].p.y, 3) : this.line.points[i].p.y);
        this.buildStreetDetails(false);
        this.buildGround();
        const terrainAt = this.terrain = this.buildTerrain();
        this.buildBridges();
        this.buildIFC(TurboHongKongScenery.PLAN.ifc2);
        this.buildIFC(TurboHongKongScenery.PLAN.ifc1);
        this.mesh(this.group, new this.three.BoxGeometry(80, 16, 24).translate(0, 8, 0), this.materials.glass, -120, 0, -258);
        this.buildJardine(TurboHongKongScenery.PLAN.jardine);
        this.buildBOC(TurboHongKongScenery.PLAN.boc);
        this.buildHSBC(TurboHongKongScenery.PLAN.hsbc);
        this.buildCentralPlaza(TurboHongKongScenery.PLAN.centralPlaza);
        this.buildTheCenter(TurboHongKongScenery.PLAN.center);
        this.buildCheungKong(TurboHongKongScenery.PLAN.cheungKong);
        this.buildHopewell(TurboHongKongScenery.PLAN.hopewell);
        this.buildHKCEC(TurboHongKongScenery.PLAN.hkcec);
        this.buildFerrisWheel(TurboHongKongScenery.PLAN.wheel, this.materials.wheel, this.materials.capsule);
        this.buildFerryPiers();
        this.buildClockTower(TurboHongKongScenery.PLAN.clock);
        this.buildCulturalCentre(TurboHongKongScenery.PLAN.cultural);
        this.buildSpaceMuseum(TurboHongKongScenery.PLAN.space);
        this.buildPeninsula(TurboHongKongScenery.PLAN.peninsula);
        this.buildICC(TurboHongKongScenery.PLAN.icc);
        this.buildOneIslandEast(TurboHongKongScenery.PLAN.oie);
        this.buildVictoriaDockside(TurboHongKongScenery.PLAN.vd);
        this.buildNinaTower(TurboHongKongScenery.PLAN.nina);
        this.buildPeakTower();
        this.buildHarbourBoats();
        this.buildMidLevelsEscalator(escalatorZone);
        const hitsBuilding = this.footprintLookup(this.buildCity()), canopy = (s) => 3.5 * s.sc;
        const clearOfBuildings = (s) => !hitsBuilding(s.x, s.z, canopy(s)) && !TurboHongKongScenery.PLAN.reserve.some(([rx, rz, rr]) => Math.hypot(s.x - rx, s.z - rz) < rr + canopy(s));
        this.buildPhotoAccents();
        this.buildSkyBeams();
        this.buildHarbourGlow();
        this.plantTrees(this.harbourTreeSpots().concat(this.hillsideTreeSpots(terrainAt)).filter(clearOfBuildings));
    }
}
TurboHongKongScenery.PLAN = {
    harbour: { z0: -160, z1: 160, water: -2.2 },
    hills: [
        { x: 0, z: -1230, r: 380, h: 340, pow: 1.3, seed: 2.2 },
        { x: -760, z: -1120, r: 540, h: 360, pow: 1.3, seed: 4.1 },
        { x: 820, z: -1140, r: 560, h: 380, pow: 1.35, seed: 5.3 },
        { x: -1500, z: -900, r: 480, h: 220, pow: 1.0, seed: 6.7 },
        { x: 1550, z: -920, r: 480, h: 240, pow: 1.0, seed: 7.9 },
        { x: -700, z: 1430, r: 520, h: 250, pow: 1.0, seed: 1.1, rocky: true },
        { x: 120, z: 1500, r: 520, h: 330, pow: 0.9, seed: 3.3, rocky: true },
        { x: 900, z: 1380, r: 520, h: 260, pow: 1.0, seed: 8.4 },
        { x: 1700, z: 1180, r: 460, h: 220, pow: 1.0, seed: 9.2 },
        { x: -1600, z: 1230, r: 460, h: 230, pow: 1.0, seed: 2.9 },
        { x: -2500, z: 0, r: 650, h: 260, pow: 0.9, seed: 3.7, rocky: true },
        { x: 2500, z: 0, r: 650, h: 230, pow: 0.9, seed: 5.9 }
    ],
    slope: { z0: -400, z1: -1000, h: 245, x0: -580, x1: -490, x2: 330, x3: 420, zEnd: -1080 },
    viewCorridor: { x0: 20, x1: 170, z0: -500, z1: -170 },
    escalator: { z0: -650, z1: -505 },
    peakTower: { x: -110, z: -952 },
    ifc2: { x: -150, z: -218, a: 28, H: 350 },
    ifc1: { x: -90, z: -230, a: 17, H: 175 },
    jardine: { x: -30, z: -220 },
    wheel: { x: 40, z: -205, rot: 0, r: 28, hub: 33, depth: 1.3, hubW: 2.6, hubR: 1.4, tube: 0.45, spokes: 36, cabins: 42, cabR: 1.1, cabL: 1.8, legX: 12, legZ: 6, legR: 0.55, speed: 0.025 },
    hkcec: { x: 125, z: -205 },
    boc: { x: -40, z: -370 },
    hsbc: { x: -130, z: -365 },
    cheungKong: { x: -120, z: -440 },
    center: { x: -300, z: -345 },
    centralPlaza: { x: 165, z: -370 },
    hopewell: { x: 260, z: -430 },
    clock: { x: 30, z: 185 },
    cultural: { x: 150, z: 200 },
    space: { x: -40, z: 208 },
    peninsula: { x: 15, z: 325 },
    icc: { x: -340, z: 230 },
    oie: { x: 560, z: -390 },
    vd: { x: 300, z: 240 },
    nina: { x: -760, z: 620 },
    reserve: [[-150, -218, 44], [-90, -230, 26], [-120, -258, 42], [-30, -220, 32], [8, -158, 22], [40, -205, 34], [125, -205, 72], [-40, -370, 48], [-130, -365, 40],
        [-120, -440, 36], [-300, -345, 34], [165, -370, 44], [260, -430, 24], [-110, -952, 40], [30, 185, 12], [150, 200, 60], [75, 205, 32], [-40, 208, 28], [15, 325, 40], [8, 158, 22],
        [-340, 230, 46], [-350, 295, 72], [-450, 330, 36], [-470, 250, 36], [560, -390, 40], [300, 240, 55], [-760, 620, 90]]
};
