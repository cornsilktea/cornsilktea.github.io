"use strict";
class TurboHawaiiMaterials {
    constructor(three, tex, common) {
        this.three = three;
        this.tex = tex;
        this.common = common;
        this.made = null;
    }
    get() { return this.made || (this.made = this.make()); }
    rooms() {
        const map = this.tex.cityCanvas(512, 512, (c, w, h) => {
            const cw = w / 4, ch = h / 4;
            for (let row = 0; row < 4; row++)
                for (let column = 0; column < 4; column++) {
                    const x = column * cw, y = row * ch, glass = c.createLinearGradient(x, y, x + cw, y + ch);
                    glass.addColorStop(0, "#2B3C48");
                    glass.addColorStop(0.5, "#50707E");
                    glass.addColorStop(1, "#24323C");
                    c.fillStyle = "#B9B2A4";
                    c.fillRect(x, y, cw, ch);
                    c.fillStyle = glass;
                    c.fillRect(x + 9, y + 20, cw - 18, ch - 24);
                    const drawn = Math.random();
                    c.fillStyle = Math.random() < 0.5 ? "#D9D2C2" : "#C3B59B";
                    if (drawn < 0.75) {
                        c.fillRect(x + 9, y + 20, (cw - 18) * TurboRandom.between(0.1, 0.42), ch - 24);
                        if (drawn < 0.4)
                            c.fillRect(x + cw - 9 - 24, y + 20, 24, ch - 24);
                    }
                    c.fillStyle = "#E7E3DA";
                    [x + 7, x + cw / 2 - 2, x + cw - 11].forEach(px => c.fillRect(px, y + 18, 4, ch - 20));
                    c.fillRect(x + 7, y + 17, cw - 14, 4);
                    const shade = c.createLinearGradient(0, y, 0, y + ch);
                    shade.addColorStop(0, "rgba(12,16,22,0.72)");
                    shade.addColorStop(0.5, "rgba(12,16,22,0.2)");
                    shade.addColorStop(1, "rgba(12,16,22,0)");
                    c.fillStyle = shade;
                    c.fillRect(x, y, cw, ch);
                    c.fillStyle = "#EDE9DF";
                    c.fillRect(x + cw * 0.62, y + ch - 26, 15, 14);
                    c.fillRect(x + cw * 0.62, y + ch - 40, 4, 26);
                }
        });
        map.wrapS = map.wrapT = this.three.RepeatWrapping;
        map.repeat.set(0.25, 0.25);
        return map;
    }
    rainbow() {
        return this.tex.cityCanvas(256, 1024, (c, w, h) => {
            c.fillStyle = "#EFE7D6";
            c.fillRect(0, 0, w, h);
            ["#C8433B", "#E07B39", "#EDC04B", "#6FA85A", "#3F8FB5", "#56519A"].forEach((color, k) => { c.strokeStyle = color; c.lineWidth = 23; c.beginPath(); c.moveTo(24 + k * 23, h); c.lineTo(24 + k * 23, 210 + k * 5); c.arc(w + 10, 210 + k * 5, w - 14 - k * 23, Math.PI, Math.PI * 1.5); c.stroke(); });
            c.fillStyle = "#3F8FB5";
            for (let k = 0; k < 5; k++) {
                c.beginPath();
                c.arc(190, 960 - k * 44, 34, Math.PI, 0);
                c.fill();
            }
        });
    }
    arrows() {
        return this.tex.cityCanvas(128, 128, (c, w, h) => { c.fillStyle = "#F6F2E6"; c.fillRect(0, 0, w, h); c.strokeStyle = "#D3402E"; c.lineWidth = 24; c.beginPath(); c.moveTo(44, 12); c.lineTo(88, 64); c.lineTo(44, 116); c.stroke(); });
    }
    make() {
        const std = (params) => new this.three.MeshStandardMaterial(params), both = this.three.DoubleSide;
        const grain = TurboBakedLand.grain(this.tex), baked = new TurboBakedLand(this.three, this.tex, TurboHawaiiMaterials.DIRECTORY, TurboHawaiiMaterials.BAKE, "#5E7C40");
        return {
            land: baked.material("land", grain),
            farLand: baked.material("far", null),
            painted: std({ vertexColors: true, roughness: 0.9 }),
            rooms: std({ map: this.rooms(), roughness: 0.7 }),
            rainbow: std({ map: this.rainbow(), roughness: 0.8 }),
            arrow: std({ map: this.arrows(), roughness: 0.8, side: both }),
            gloom: new this.three.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
            lava: new this.three.MeshBasicMaterial({ color: 0xFF7A2A }),
            sidewalk: this.tex.worldUvMaterial({ map: grain, color: 0xD9C196, roughness: 0.96 }, 5, false),
            concrete: std({ color: 0x5A5048, roughness: 0.95, side: both }),
            deck: std({ color: 0x5A5048, roughness: 0.95, side: both }),
            barrier: std({ map: this.common.real.get("stone_block"), normalMap: this.common.real.get("stone_blockN"), color: 0xD8CFC4, roughness: 0.9, side: both }),
            rail: std({ color: 0xE9E4D8, roughness: 0.7, side: both }),
            railPost: std({ color: 0x6B5644, roughness: 0.9 }),
            yellow: std({ color: 0xE8B21E, roughness: 0.7 }),
            lamp: this.common.pole,
            glass: this.common.pole
        };
    }
}
TurboHawaiiMaterials.DIRECTORY = "img/turbo/hawaii/";
TurboHawaiiMaterials.BAKE = 1;
class TurboHawaiiScenery extends TurboScenery {
    constructor(kit, line, shelf, sunset) {
        super(kit, line);
        this.homes = [];
        this.curbs = [];
        this.materials = shelf.get();
        this.land = new TurboIslandLand();
        this.sunset = sunset;
        this.sea = new TurboIslandSea(this.three, this.tex, this.land, sunset);
    }
    baseHeight(x, z) { return this.land.heightAt(x, z); }
    coveredMaterials() { return [this.materials.land]; }
    finishLook() { new TurboSunsetMatte(this.three, this.sunset, new Set([this.common.asphalt])).apply(this.group); }
    curbAt(index) {
        if (!this.curbs.length)
            this.curbs.push(...this.layCurbs());
        return this.curbs[index];
    }
    layCurbs() {
        const { probeM, bridgeM, shortM } = TurboHawaiiScenery.COAST, [from, to] = this.caveSpan(), stones = this.common.curbStones, cells = (metres) => Math.round(metres / this.line.step);
        const wet = this.line.points.map((_, i) => [1, -1].some(side => { const e = this.line.edgeAt(i, side * probeM, 0); return this.land.heightAt(e.x, e.z) < 0.3; }));
        const settle = (value, longest) => this.line.ranges(i => wet[i] === value).forEach(([a, b]) => { if (b - a < longest)
            for (let i = a + 1; i < b; i++)
                wet[i] = !value; });
        settle(false, cells(bridgeM));
        settle(true, cells(shortM));
        return wet.map((coast, i) => i >= from && i < to ? stones.get(TurboCurbStones.BASALT) : coast ? stones.get(TurboCurbStones.CORAL) : this.common.curb);
    }
    caveSpan() { return [TurboHawaiiPlan.CAVE.from, TurboHawaiiPlan.CAVE.to].map(([x, z]) => this.indexNear(x, z)); }
    buildVerge() {
        const outer = this.line.width / 2 + TurboCourseLine.SHOULDER + 1.5, { reach, deepest } = TurboHawaiiScenery.VERGE, offs = this.line.unfoldedOffsets(outer + reach);
        [1, -1].forEach(side => this.ribbon(this.group, i => {
            const inner = Math.min(outer, offs[side][i]) - 0.05, foot = this.line.edgeAt(i, side * offs[side][i], 0), fall = foot.y - this.land.heightAt(foot.x, foot.z) + 0.25, slopes = fall > 0 && fall < deepest;
            const rim = this.line.edgeAt(i, side * inner, -0.03), low = slopes ? this.line.edgeAt(i, side * offs[side][i], -fall) : this.line.edgeAt(i, side * inner, -0.05);
            return side > 0 ? [low, rim] : [rim, low];
        }, 1, this.materials.sidewalk).receiveShadow = true);
    }
    build() {
        this.buildRoadSurface();
        this.buildVerge();
        this.buildRiverRoadside({ z0: Infinity, z1: -Infinity, water: 0 }, true, () => 2.4);
        [[0.12, 0.3], [-0.12, -0.3]].forEach(([a, b]) => { this.ribbon(this.group, this.line.band(a, b, 0.064, 0.064), 1, this.materials.yellow).receiveShadow = true; });
        new TurboLandMesh(this.three, this.land.field, this.materials.land).build(this.group, true);
        new TurboLandMesh(this.three, this.land.far, this.materials.farLand).build(this.group, false);
        this.buildVillage();
        this.buildHotels();
        this.buildBeach();
        this.buildFalls();
        this.buildVaults();
        this.buildLighthouse();
        this.buildTurtleBeach();
        this.buildBendBoards();
        this.group.add(this.sea.mesh);
        this.animations.push(seconds => this.sea.flow(seconds));
        this.plantTrees(this.roadsidePalms().concat(this.scatteredTrees(), this.drySlopeBushes()));
    }
    buildGuard(edge) {
        this.group.add(this.wallStrip(edge, 0.62, 0.98, this.materials.rail));
        const posts = new this.three.InstancedMesh(new this.three.BoxGeometry(0.22, 1.2, 0.22).translate(0, 0.4, 0), this.materials.railPost, edge.length), matrix = new this.three.Matrix4();
        edge.forEach((at, k) => posts.setMatrixAt(k, matrix.makeTranslation(at.x, at.y, at.z)));
        posts.frustumCulled = false;
        this.group.add(posts);
    }
    paintedModel() { return new TurboPaintedModel(this.three, this.mergeGeometries); }
    standing(x, y, z, turn, size = 1) { return new this.three.Matrix4().compose(new this.three.Vector3(x, y, z), new this.three.Quaternion().setFromAxisAngle(this.up, turn), new this.three.Vector3(size, size, size)); }
    show(geometries, material = this.materials.painted) { if (geometries.length)
        this.mesh(this.group, this.mergeGeometries(geometries), material, 0, 0, 0); }
    buildVillage() {
        const model = this.paintedModel(), home = new TurboIslandHome(model), built = this.homes, homes = [];
        TurboHawaiiPlan.STREETS.forEach(street => street.slice(1).forEach(([bx, bz], i) => {
            const [ax, az] = street[i], length = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / length, tz = (bz - az) / length;
            for (let at = 9; at < length; at += TurboRandom.between(19, 23))
                [1, -1].forEach(side => {
                    const back = TurboRandom.between(14.5, 17), x = ax + tx * at - tz * side * back, z = az + tz * at + tx * side * back;
                    if (this.line.near(x, z, 30) || this.land.onTerrace(x, z, 12) || this.land.nearStreet(x, z, 11.5) || built.some(([hx, hz]) => Math.hypot(hx - x, hz - z) < 17))
                        return;
                    built.push([x, z]);
                    home.build();
                    const y = Math.max(...[[0, 0], [5, 4], [-5, 4], [5, -4], [-5, -4]].map(([p, q]) => this.land.heightAt(x + p, z + q)));
                    homes.push(model.take(this.standing(x, y - 0.3, z, Math.atan2(tz * side, -tx * side) + Math.PI / 2 + TurboRandom.between(-0.07, 0.07))));
                });
        }));
        for (let k = 0; k < homes.length; k += 14)
            this.show(homes.slice(k, k + 14));
    }
    buildHotels() {
        const ground = TurboHawaiiPlan.HOTEL_TERRACE.height;
        const place = (x, z, turn, build) => {
            const model = this.paintedModel(), hotels = new TurboResortHotels(this.three, model, this.shapes), at = this.standing(x, ground, z, turn);
            build(hotels);
            this.show([model.take(at)]);
            this.show(hotels.rooms.map(room => room.applyMatrix4(at)), this.materials.rooms);
        };
        TurboHawaiiScenery.HOTELS.forEach(plan => {
            place(plan.x, plan.z, plan.rot || 0, hotels => hotels.tower(plan));
            if (!plan.mural)
                return;
            const high = plan.floors * TurboResortHotels.FLOOR;
            [1, -1].forEach(side => this.mesh(this.group, new this.three.BoxGeometry(plan.d + 0.8, high + 1, 0.5), this.materials.rainbow, plan.x, ground + 7 + high / 2, plan.z + side * (plan.w / 2 + 0.7)));
        });
        place(-300, 543, 0, hotels => hotels.pinkPalace());
        place(-172, 545, 0, hotels => hotels.colonial());
    }
    scatterProps(count, spot, draw) {
        const model = this.paintedModel(), props = new TurboIslandProps(this.three, model, this.shapes), made = [];
        for (let k = 0; k < count; k++) {
            const at = spot(k);
            if (!at || this.line.near(at.x, at.z, TurboHawaiiScenery.PROP_CLEAR))
                continue;
            draw(props, k);
            made.push(model.take(this.standing(at.x, Math.max(0, this.land.heightAt(at.x, at.z)), at.z, at.turn, at.size)));
        }
        this.show(made);
    }
    buildBeach() {
        const colors = [0xE4572E, 0xF2C94C, 0x2A9D8F, 0x3C6FB0, 0xEB6F92], between = TurboRandom.between;
        this.scatterProps(46, k => ({ x: -455 + k * 7.7 + between(-1.6, 1.6), z: 617 + (k % 3) * 4.2 + between(-0.8, 0.8), turn: between(-0.35, 0.35) }), (props, k) => props.umbrella(colors[k % 5], 0xF7F3EA));
        this.scatterProps(7, k => ({ x: -430 + k * 54, z: 611, turn: Math.PI + between(-0.1, 0.1) }), props => props.surfRack());
        this.scatterProps(3, k => ({ x: -400 + k * 125, z: 627, turn: 0 }), props => props.lifeguard());
        this.scatterProps(34, k => ({ x: -462 + Math.floor(k / 2) * 22, z: k % 2 ? 580 : 608.4, turn: 0 }), props => props.torch());
        this.scatterProps(5, k => ({ x: -420 + k * 105, z: 690 + (k * 53) % 90, turn: between(0.8, 2.2) }), (props, k) => props.catamaran(colors[k]));
        this.scatterProps(6, k => ({ x: -390 + k * 58, z: 662 + (k * 31) % 34, turn: between(0, 3) }), (props, k) => props.outrigger(colors[(k + 2) % 5]));
    }
    buildFalls() {
        const falls = new TurboFallingWater(this.three, this.tex, this.land, this.shapes, this.materials.painted), F = TurboHawaiiPlan.FALLS;
        this.group.add(falls.group);
        this.animations.push(seconds => falls.pour(seconds));
        this.scatterProps(26, k => { const angle = k / 26 * Math.PI * 2, out = F.poolRadius + TurboRandom.between(0, 3), x = F.poolX + Math.cos(angle) * out, z = F.poolZ + Math.sin(angle) * out; return this.land.heightAt(x, z) < TurboFallsCliff.POOL.level + 2.5 ? { x, z, turn: angle } : null; }, props => props.boulder(TurboRandom.between(0.9, 2.7), [0x4B4742, 0x5B554D, 0x3D3A37, 0x4D5A3C][(Math.random() * 4) | 0]));
    }
    indexNear(x, z) { let found = 0, best = Infinity; this.line.points.forEach((s, i) => { const d = Math.hypot(s.p.x - x, s.p.z - z); if (d < best) {
        best = d;
        found = i;
    } }); return found; }
    buildVaults() {
        const vault = new TurboRockVault(this.three, this.line, this.shapes), [from, to] = this.caveSpan(), high = TurboHawaiiScenery.VAULT_HEIGHT, arch = this.indexNear(TurboHawaiiPlan.ARCH[0], TurboHawaiiPlan.ARCH[1]);
        this.show(vault.build(from, to, 7.5, high, 2.4));
        this.show(vault.build(arch - 4, arch + 4, 6, 12, 2.6));
        const gloom = this.mesh(this.group, vault.gloom(from, to, 5), this.materials.gloom, 0, 0, 0);
        gloom.castShadow = gloom.receiveShadow = false;
        gloom.renderOrder = TurboScenery.DRAW_LAST + 1;
        this.mesh(this.group, vault.lava(from, to, high), this.materials.lava, 0, 0, 0).castShadow = false;
    }
    buildLighthouse() { const at = TurboHawaiiPlan.LIGHTHOUSE; this.scatterProps(1, () => ({ x: at.x, z: at.z, turn: 0.4, size: 1.25 }), props => props.lighthouse()); }
    buildTurtleBeach() {
        this.scatterProps(16, k => ({ x: -405 + k * 19 + TurboRandom.between(-5, 5), z: -288.5 - TurboRandom.between(0, 15), turn: TurboRandom.between(0, 6.28), size: TurboRandom.between(1, 1.75) }), props => props.turtle());
        this.scatterProps(22, k => ({ x: -430 + k * 16 + TurboRandom.between(-6, 6), z: -309 - TurboRandom.between(0, 9), turn: k }), props => props.boulder(TurboRandom.between(0.6, 1.9), 0x2F2D2C));
    }
    buildBendBoards() {
        const boards = [], posts = this.paintedModel(), off = this.line.width / 2 + TurboCourseLine.SHOULDER + 0.7, made = [];
        for (let i = 12; i < this.line.count - 12; i += 5) {
            const a = this.line.points[i - 5].t, b = this.line.points[i + 5].t, bend = Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z) / (10 * this.line.step);
            if (Math.abs(bend) < 1 / 34)
                continue;
            const s = this.line.points[i], right = -s.t.z * s.n.x + s.t.x * s.n.z > 0 ? 1 : -1, outer = bend > 0 ? -right : right, e = this.line.edgeAt(i, outer * off, 0);
            if (this.line.near(e.x, e.z, off - 1.2))
                continue;
            const turn = Math.atan2(-s.t.x, -s.t.z), plate = new this.three.PlaneGeometry(1.7, 1.7);
            if (bend < 0) {
                const uv = plate.attributes.uv;
                for (let k = 0; k < 4; k++)
                    uv.setX(k, 1 - uv.getX(k));
            }
            boards.push(plate.translate(0, 1.95, 0).applyMatrix4(this.standing(e.x, e.y, e.z, turn)));
            posts.box(0.12, 2.6, 0.12, 0, 0, -0.1, 0x77736B);
            made.push(posts.take(this.standing(e.x, e.y, e.z, turn)));
        }
        this.show(boards, this.materials.arrow);
        this.show(made);
    }
    onStraight(x, z) {
        return [TurboHawaiiScenery.WAIKIKI, TurboHawaiiScenery.TURTLE_BEACH].some(beach => x > beach.x0 && x < beach.x1 && Math.abs(z - beach.z) < 30);
    }
    roadsidePalms() {
        const spots = [], off = this.line.width / 2 + TurboCourseLine.SHOULDER + 4;
        for (let i = 4; i < this.line.count; i += 7)
            [1, -1].forEach(side => {
                if (this.line.points[i].p.y > 22 && this.line.points[i].p.x < -300)
                    return;
                const beach = this.onStraight(this.line.points[i].p.x, this.line.points[i].p.z);
                if (!beach && TurboRandom.between(0, 1) < 0.62)
                    return;
                this.addTree(spots, this.line.edgeAt(i, side * (off + TurboRandom.between(0, beach ? 1.5 : 9)), 0), off - 1.5, 3, TurboRandom.between(0.95, 1.35));
            });
        return spots;
    }
    scatteredTrees() {
        const spots = [], { x, z, width, depth } = TurboHawaiiPlan.ISLAND, { palms, trees, attempts } = TurboHawaiiScenery.SCATTER;
        for (let n = 0; n < attempts && spots.length < palms + trees; n++) {
            const at = new this.three.Vector3(x + Math.random() * width, 0, z + Math.random() * depth);
            if (!this.line.near(at.x, at.z, 95) && Math.random() < 0.6)
                continue;
            if (this.land.onDrySlope(at.x, at.z))
                continue;
            const low = this.land.heightAt(at.x, at.z) < 9;
            this.addTree(spots, at, 17, low ? 3 : Math.random() < 0.3 ? 2 : 1, low ? TurboRandom.between(0.8, 1.25) : TurboRandom.between(0.9, 1.6));
        }
        return spots;
    }
    drySlopeBushes() {
        const spots = [], { x0, x1, z0, z1, count } = TurboHawaiiScenery.BUSHES;
        for (let n = 0; n < count; n++) {
            const at = new this.three.Vector3(TurboRandom.between(x0, x1), 0, TurboRandom.between(z0, z1));
            if (this.land.onDrySlope(at.x, at.z))
                this.addTree(spots, at, 17, 2, TurboRandom.between(0.22, 0.5));
        }
        return spots;
    }
    addTree(spots, at, clear, kind, scale) {
        const y = this.land.heightAt(at.x, at.z), view = TurboHawaiiScenery.SUNSET_VIEW;
        if (at.x < view.x && Math.abs(at.z - view.z) < view.half)
            return;
        if (this.land.onTerrace(at.x, at.z, 0) && at.z < 566 || this.land.nearStreet(at.x, at.z, kind === 3 ? 7 : 9) || Math.hypot(at.x - TurboHawaiiPlan.FALLS.poolX, at.z - TurboHawaiiPlan.FALLS.poolZ) < 42 || Math.hypot(at.x - TurboHawaiiPlan.LIGHTHOUSE.x, at.z - TurboHawaiiPlan.LIGHTHOUSE.z) < 56)
            return;
        if (Math.hypot(at.x - TurboHawaiiPlan.ARCH[0], at.z - TurboHawaiiPlan.ARCH[1]) < TurboHawaiiScenery.ARCH_CLEAR_M)
            return;
        if (this.homes.some(([hx, hz]) => Math.hypot(hx - at.x, hz - at.z) < TurboHawaiiScenery.HOME_REACH + TurboHawaiiScenery.CROWN_REACH[kind] * scale))
            return;
        if (y < 1.6 || this.line.near(at.x, at.z, clear) || this.land.slopeAt(at.x, at.z) > 0.75)
            return;
        spots.push({ x: at.x, y: y - 0.25, z: at.z, sc: scale, rot: TurboRandom.between(0, 6.28), kind, tall: kind === 3 ? TurboRandom.between(1.15, 1.6) : 1, tint: kind === 3 ? TurboHawaiiScenery.PALM_GREEN[(Math.random() * 4) | 0] : undefined });
    }
}
TurboHawaiiScenery.WAIKIKI = { x0: -480, x1: -80, z: 594 };
TurboHawaiiScenery.TURTLE_BEACH = { x0: -520, x1: -90, z: -270 };
TurboHawaiiScenery.SUNSET_VIEW = { x: -425, z: -270, half: 34 };
TurboHawaiiScenery.SCATTER = { palms: 260, trees: 640, attempts: 9000 };
TurboHawaiiScenery.PALM_GREEN = [0x6E9B3E, 0x7FA848, 0x5F8A38, 0x8AA552];
TurboHawaiiScenery.HOTELS = [
    { x: -428, z: 538, w: 34, d: 13, floors: 17, tint: 0xEDE6D8, rail: 0xCBD6D6 },
    { x: -372, z: 536, w: 38, d: 15, floors: 25, tint: 0xF1ECE0, rail: 0xE2DACA, rot: Math.PI / 2, mural: true },
    { x: -226, z: 536, w: 44, d: 13, floors: 21, tint: 0xF0EBE0, rail: 0xA9C4C8, bow: 7 },
    { x: -128, z: 537, w: 32, d: 13, floors: 15, tint: 0xE3D3B8, rail: 0xF0EBE0 },
    { x: -330, z: 497, w: 30, d: 14, floors: 27, tint: 0xDCD8CE, rail: 0xB9C6CA, rot: 0.12 },
    { x: -270, z: 495, w: 26, d: 14, floors: 23, tint: 0xEFE5D2, rail: 0xD8CDB8, rot: -0.08 },
    { x: -180, z: 494, w: 36, d: 13, floors: 26, tint: 0xF3F0EA, rail: 0x9FB9C0, rot: 0.05, bow: -5 }
];
TurboHawaiiScenery.PROP_CLEAR = 13;
TurboHawaiiScenery.COAST = { probeM: 55, bridgeM: 90, shortM: 90 };
TurboHawaiiScenery.VERGE = { reach: 2.6, deepest: 2.3 };
TurboHawaiiScenery.HOME_REACH = 6.5;
TurboHawaiiScenery.ARCH_CLEAR_M = 26;
TurboHawaiiScenery.CROWN_REACH = [3, 3.5, 7, 3.2];
TurboHawaiiScenery.VAULT_HEIGHT = 9.4;
TurboHawaiiScenery.BUSHES = { x0: -700, x1: -190, z0: 120, z1: 500, count: 330 };
