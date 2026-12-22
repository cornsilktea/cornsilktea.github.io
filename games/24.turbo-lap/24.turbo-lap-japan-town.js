"use strict";
class TurboStreetFront {
    constructor(line, groundAt, kept) {
        this.line = line;
        this.groundAt = groundAt;
        this.kept = kept;
        this.lots = [];
    }
    lineStreet(from, to) {
        const edge = this.line.width / 2 + TurboCourseLine.SHOULDER + TurboStreetFront.SETBACK_M;
        [1, -1].forEach(side => {
            for (let at = from; at < to;) {
                const progress = (at - this.line.start) / (this.line.finish - this.line.start), low = progress < TurboStreetFront.OLD_TOWN_UNTIL, w = low ? TurboRandom.between(9, 14) : TurboRandom.between(12, 21), d = low ? 9 : TurboRandom.between(13, 18);
                const s = this.line.points[at], spot = this.line.edgeAt(at, side * (edge + d / 2 + (low ? -3 : 0)), 0), h = low ? TurboRandom.between(4.8, 7.4) : 13 + 38 * Math.pow(Math.random(), 1.7);
                const placed = this.place({ x: spot.x, y: 0, z: spot.z, w, h, d, turn: Math.atan2(-side * s.n.x, -side * s.n.z), low, front: true });
                at += placed ? Math.max(3, Math.round((w + 0.6) / this.line.step)) : 2;
            }
        });
    }
    fill(x0, x1, z0, z1) {
        const size = TurboStreetFront.BLOCK_M;
        for (let x = x0; x < x1; x += size)
            for (let z = z0; z < z1; z += size)
                this.place({ x: x + TurboRandom.between(-3, 3), y: 0, z: z + TurboRandom.between(-3, 3), w: TurboRandom.between(18, 27), h: 12 + 62 * Math.pow(Math.random(), 2.1), d: TurboRandom.between(18, 27), turn: 0, low: false, front: false });
    }
    place(lot) {
        const ground = this.groundAt(lot.x, lot.z), c = Math.cos(lot.turn), s = Math.sin(lot.turn), clear = this.line.width / 2 + TurboCourseLine.SHOULDER + (lot.low ? 3 : 5);
        if (ground < 2.4 || ground > 9 || this.kept.some(place => Math.hypot(place.x - lot.x, place.z - lot.z) < place.radius + lot.w / 2))
            return false;
        for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [0, 0], [-1, 0], [1, 0]]) {
            const a = u * lot.w / 2, b = v * lot.d / 2;
            if (this.line.near(lot.x + a * c + b * s, lot.z - a * s + b * c, clear))
                return false;
        }
        if (this.lots.some(other => this.touching(lot, other)))
            return false;
        lot.y = ground - 0.6;
        this.lots.push(lot);
        return true;
    }
    touching(a, b) {
        const dx = b.x - a.x, dz = b.z - a.z;
        if (Math.hypot(dx, dz) > (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2)
            return false;
        return ![a.turn, a.turn + Math.PI / 2, b.turn, b.turn + Math.PI / 2].some(axis => {
            const ax = Math.cos(axis), az = -Math.sin(axis), reach = (lot) => Math.abs(Math.cos(lot.turn) * ax - Math.sin(lot.turn) * az) * lot.w / 2 + Math.abs(Math.sin(lot.turn) * ax + Math.cos(lot.turn) * az) * lot.d / 2;
            return Math.abs(dx * ax + dz * az) > reach(a) + reach(b) - 0.3;
        });
    }
}
TurboStreetFront.SETBACK_M = 7.6;
TurboStreetFront.OLD_TOWN_UNTIL = 0.056;
TurboStreetFront.BLOCK_M = 34;
class TurboAtlasBoards {
    constructor(three, mergeGeometries, columns, rows) {
        this.three = three;
        this.mergeGeometries = mergeGeometries;
        this.columns = columns;
        this.rows = rows;
        this.parts = [];
    }
    add(geometry, cell, cells, matrix) {
        const uv = geometry.attributes.uv, column = cell % this.columns, row = Math.floor(cell / this.columns);
        for (let i = 0; i < uv.count; i++)
            uv.setXY(i, (column + uv.getX(i) * cells) / this.columns, 1 - (row + 1 - uv.getY(i)) / this.rows);
        this.parts.push(geometry.applyMatrix4(matrix));
    }
    take() { return this.mergeGeometries(this.parts); }
}
class TurboTokyoTown {
    constructor(kit, line, materials, group, groundAt) {
        this.kit = kit;
        this.line = line;
        this.materials = materials;
        this.group = group;
        this.groundAt = groundAt;
        this.model = new TurboRodModel(kit.three, kit.mergeGeometries);
        this.marks = new TurboTokyoLandmarks(kit.three, this.model);
        this.front = new TurboStreetFront(line, groundAt, Object.values(TurboTokyoTown.PLACES));
    }
    build() {
        this.front.lineStreet(4, this.line.indexAt(TurboTokyoTown.STREET_TO));
        this.front.fill(430, 1230, -820, 190);
        this.raiseBuildings();
        this.openShops();
        this.paveCrossing();
        this.placeLandmarks();
        this.stringWires();
    }
    blocks(x, z, pad) { return this.front.lots.some(lot => Math.hypot(lot.x - x, lot.z - z) < Math.max(lot.w, lot.d) / 2 + pad) || Object.values(TurboTokyoTown.PLACES).some(place => Math.hypot(place.x - x, place.z - z) < place.radius); }
    standing(x, y, z, turn) { return new this.kit.three.Matrix4().makeRotationY(turn).setPosition(x, y, z); }
    show(geometry, material, shaded = true) {
        const mesh = new this.kit.three.Mesh(geometry, material);
        mesh.castShadow = shaded;
        mesh.receiveShadow = true;
        this.group.add(mesh);
        return mesh;
    }
    raiseBuildings() {
        const three = this.kit.three, tall = this.front.lots.filter(lot => !lot.low), faces = this.materials.towers, matrix = new three.Matrix4(), size = new three.Vector3(), tint = new three.Color(), box = new three.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
        faces.forEach((material, kind) => {
            const mine = tall.filter((_, k) => k % faces.length === kind), blocks = new three.InstancedMesh(box, material, Math.max(1, mine.length));
            mine.forEach((lot, k) => { blocks.setMatrixAt(k, matrix.copy(this.standing(lot.x, lot.y, lot.z, lot.turn)).scale(size.set(lot.w, lot.h, lot.d))); blocks.setColorAt(k, tint.setHSL(TurboRandom.between(0.04, 0.14), TurboRandom.between(0, 0.2), TurboRandom.between(0.78, 0.98))); });
            blocks.count = mine.length;
            blocks.frustumCulled = false;
            this.group.add(blocks);
        });
        const near = [];
        this.front.lots.filter(lot => lot.front).forEach(lot => {
            const m = this.model;
            if (lot.low) {
                m.box(lot.w - 0.5, lot.h, lot.d, 0, 0, 0, TurboTokyoTown.WALLS[(Math.random() * 4) | 0]);
                m.box(lot.w, 0.4, 2.6, 0, 4.4, lot.d / 2 + 0.6, 0x5B4632);
                m.roof(lot.w + 1.2, lot.d + 2.4, TurboRandom.between(2, 3), lot.w - 1.5, 0, lot.h, 0, TurboTokyoTown.HOUSE_ROOFS[(Math.random() * 4) | 0]);
            }
            else {
                m.box(lot.w * 0.32, 2.6, lot.d * 0.36, lot.w * 0.2, lot.h, -lot.d * 0.1, 0x9FA3A6);
                m.box(lot.w + 0.3, 0.8, lot.d + 0.3, 0, lot.h - 0.3, 0, 0xC9C6BE);
                if (Math.random() < 0.5)
                    m.pillar(1.5, 1.5, 2.4, -lot.w * 0.25, lot.h, 0, 0xBFC7CC, 10);
                m.box(lot.w, 0.35, 1.7, 0, 5, lot.d / 2 + 0.6, 0x6A6E73);
            }
            near.push(m.take(this.standing(lot.x, lot.y, lot.z, lot.turn)));
        });
        this.showSorted(near, this.front.lots.filter(lot => lot.front));
    }
    showSorted(geometries, lots) {
        const cells = new Map();
        geometries.forEach((geometry, k) => { const key = Math.floor(lots[k].x / 160) + "," + Math.floor(lots[k].z / 160); cells.set(key, (cells.get(key) || []).concat([geometry])); });
        cells.forEach(list => this.show(this.kit.mergeGeometries(list), this.materials.painted));
    }
    openShops() {
        const three = this.kit.three, shops = new TurboAtlasBoards(three, this.kit.mergeGeometries, 8, 2), boards = new TurboAtlasBoards(three, this.kit.mergeGeometries, 8, 2);
        this.front.lots.filter(lot => lot.front).forEach((lot, k) => {
            const count = Math.max(1, Math.min(4, Math.floor(lot.w / TurboTokyoTown.SHOP_M))), wide = (lot.w - 0.8) / count, stand = this.standing(lot.x, lot.y, lot.z, lot.turn);
            for (let n = 0; n < count; n++)
                shops.add(new three.PlaneGeometry(wide - 0.15, 4).translate((n - (count - 1) / 2) * wide, 2.7, lot.d / 2 + 0.12), (k * 3 + n * 5) % 16, 1, stand);
            if (lot.low)
                return;
            const signs = 1 + (k % 2);
            for (let n = 0; n < signs; n++) {
                const tall = TurboRandom.between(4.2, 6.4);
                boards.add(new three.BoxGeometry(0.3, tall, tall * 0.42), (k * 7 + n * 3) % 16, 1, stand.clone().multiply(new three.Matrix4().makeTranslation((n ? -1 : 1) * (lot.w / 2 - 1), Math.min(lot.h - 1, 9.2 + n * 1.5), lot.d / 2 + 0.3 + tall * 0.21)));
            }
        });
        this.show(shops.take(), this.materials.shops, false);
        this.show(boards.take(), this.materials.boards, false);
    }
    paveCrossing() {
        const three = this.kit.three, stripes = [], { x, z, long } = TurboTokyoTown.CROSSING, half = this.line.width / 2 - 0.7;
        const stripe = (sx, sz, w, d, turn) => stripes.push(new three.PlaneGeometry(w, d).rotateX(-Math.PI / 2).rotateY(turn).translate(sx, 4.066, sz));
        [-long / 2, long / 2].forEach(at => { for (let across = -half + 0.4; across <= half; across += 1.15)
            stripe(x + at, z + across, 3.8, 0.55, 0); });
        const slant = Math.atan2(half * 2, long - 8), length = Math.hypot(half * 2, long - 8);
        [1, -1].forEach(way => { for (let at = -length / 2 + 1; at <= length / 2 - 1; at += 1.25)
            stripe(x + Math.cos(slant) * at, z + way * Math.sin(slant) * at, 2.6, 0.5, Math.PI / 2 - way * slant); });
        const mesh = this.show(this.kit.mergeGeometries(stripes), this.kit.common.line, false);
        mesh.renderOrder = 1;
    }
    placeLandmarks() {
        const { pagoda, sky, redTower, screens } = TurboTokyoTown.PLACES, painted = this.materials.painted, three = this.kit.three, i = this.line.indexAt(TurboTokyoTown.GATE_AT), s = this.line.points[i];
        const gate = this.standing(s.p.x, s.p.y - 0.2, s.p.z, Math.atan2(-s.n.z, s.n.x));
        this.show(this.marks.gate(this.line.width / 2 + TurboCourseLine.SHOULDER + 1.4).scale(1, 1.2, 1.4).applyMatrix4(gate), painted);
        this.show(this.marks.lantern().scale(1.4, 1.35, 1.4).translate(0, 5.4, 0).applyMatrix4(gate), this.materials.lantern);
        this.show(this.marks.pagoda().translate(pagoda.x, this.groundAt(pagoda.x, pagoda.z), pagoda.z), painted);
        this.show(this.marks.skyTower().translate(sky.x, 2, sky.z), painted, false);
        this.show(this.marks.redTower().translate(redTower.x, 2.6, redTower.z), painted, false);
        const wall = new TurboAtlasBoards(three, this.kit.mergeGeometries, 2, 2), stand = this.standing(screens.x, 3, screens.z, Math.PI / 2);
        this.model.pillar(7.5, 7.5, 44, 0, 0, 1.5, 0xD9DEE2, 28);
        this.model.box(19, 31, 12, 13.5, 0, -2, 0xB9C2CA);
        this.model.box(19, 26, 12, -13.5, 0, -2, 0xA6B0BA);
        this.show(this.model.take(stand), painted);
        wall.add(new three.CylinderGeometry(7.75, 7.75, 15, 24, 1, true, -1.15, 2.3).translate(0, 32, 1.5), 0, 1, stand);
        wall.add(new three.PlaneGeometry(15, 12).translate(13.5, 21, 4.2), 1, 1, stand);
        wall.add(new three.PlaneGeometry(15, 12).translate(-13.5, 17, 4.2), 3, 1, stand);
        wall.add(new three.PlaneGeometry(15, 8).translate(13.5, 9.5, 4.2), 2, 1, stand);
        this.show(wall.take(), this.materials.screens, false);
    }
    stringWires() {
        const three = this.kit.three, wires = [], poles = [], out = this.line.width / 2 + TurboCourseLine.SHOULDER + 1.6;
        let before = null;
        for (let i = this.line.indexAt(0.064); i < this.line.indexAt(0.17); i += 13) {
            const at = this.line.edgeAt(i, out, 0), s = this.line.points[i];
            if (this.line.near(at.x, at.z, out - 0.8)) {
                before = null;
                continue;
            }
            this.model.pillar(0.2, 0.14, 10.5, 0, 0, 0, 0x8D8A84, 8);
            this.model.box(2.2, 0.16, 0.16, 0, 9.6, 0, 0x5C6066);
            this.model.box(1.7, 0.16, 0.16, 0, 8.7, 0, 0x5C6066);
            this.model.pillar(0.34, 0.34, 1, 0.55, 7.2, 0, 0xA9B0B6, 8);
            poles.push(this.model.take(this.standing(at.x, at.y - 0.1, at.z, Math.atan2(-s.n.z, s.n.x))));
            if (before)
                [[-1, 9.75], [0, 9.75], [1, 9.75], [-0.8, 8.85], [0.8, 8.85]].forEach(([, up], k) => {
                    const drop = 0.5 + k * 0.12, spot = (t) => [before.x + (at.x - before.x) * t + (k - 2) * 0.35, before.y + up - drop * 4 * t * (1 - t), before.z + (at.z - before.z) * t];
                    for (let n = 0; n < 5; n++)
                        wires.push(...spot(n / 5), ...spot((n + 1) / 5));
                });
            before = at;
        }
        if (poles.length)
            this.show(this.kit.mergeGeometries(poles), this.materials.painted);
        const strings = new three.BufferGeometry();
        strings.setAttribute("position", new three.Float32BufferAttribute(wires, 3));
        this.group.add(new three.LineSegments(strings, this.materials.wire));
    }
}
TurboTokyoTown.GATE_AT = 0.028;
TurboTokyoTown.CROSSING = { x: 806, z: -391, long: 34 };
TurboTokyoTown.PLACES = { pagoda: { x: 1006, z: -500, radius: 15 }, sky: { x: 1130, z: -150, radius: 24 }, redTower: { x: 398, z: -112, radius: 30 }, towerView: { x: 500, z: -128, radius: 30 }, screens: { x: 721, z: -366, radius: 17 } };
TurboTokyoTown.STREET_TO = 0.4;
TurboTokyoTown.SHOP_M = 4.6;
TurboTokyoTown.WALLS = [0xC9B79A, 0xE2D6BF, 0x8A6A4C, 0xB59A78];
TurboTokyoTown.HOUSE_ROOFS = [0x41464E, 0x4C5560, 0x5B3A34, 0x39424A];
