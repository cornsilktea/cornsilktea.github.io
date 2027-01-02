"use strict";
class PhRandom {
    constructor(seed) { this.state = seed >>> 0; }
    static mix(a, b) {
        let h = Math.imul((a >>> 0) ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul((b >>> 0) + 0x7F4A7C15, 0xC2B2AE35);
        h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D);
        return (h ^ (h >>> 13)) >>> 0;
    }
    next() {
        this.state = (this.state + 0x6D2B79F5) >>> 0;
        let t = this.state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    between(low, high) { return low + (high - low) * this.next(); }
    index(count) { return Math.min(count - 1, Math.floor(this.next() * count)); }
    chance(probability) { return this.next() < probability; }
    pick(list) { return list[this.index(list.length)]; }
    shuffle(list) {
        const out = list.slice();
        for (let k = out.length - 1; k > 0; k--) {
            const j = this.index(k + 1), keep = out[k];
            out[k] = out[j];
            out[j] = keep;
        }
        return out;
    }
}
class PhQuarter {
    static wrap(q) { return ((q % 4) + 4) % 4; }
    static yaw(q) { return q * Math.PI / 2; }
    static nearest(yaw) { return PhQuarter.wrap(Math.round(yaw / (Math.PI / 2))); }
    static turn(x, z, q) {
        switch (PhQuarter.wrap(q)) {
            case 1: return { x: z, z: -x };
            case 2: return { x: -x, z: -z };
            case 3: return { x: -z, z: x };
            default: return { x, z };
        }
    }
}
PhQuarter.X = [0, 1, 0, -1];
PhQuarter.Z = [1, 0, -1, 0];
PhQuarter.SOUTH = 0;
PhQuarter.EAST = 1;
PhQuarter.NORTH = 2;
PhQuarter.WEST = 3;
class PhKinds {
    static make(name, scale, w, h, d, habit = "free", tall = false, glow = 0) {
        return { name, scale, w: w * scale, h: h * scale, d: d * scale, tall, habit, glow };
    }
    static indexOf(name) { return PhKinds.INDEX.get(name); }
    static box(kind, x, z, q) {
        const one = PhKinds.LIST[kind], sideways = PhQuarter.wrap(q) % 2 === 1, w = (sideways ? one.d : one.w) / 2, d = (sideways ? one.w : one.d) / 2;
        return { x0: x - w, x1: x + w, z0: z - d, z1: z + d };
    }
}
PhKinds.LIST = [
    PhKinds.make("bookcase", 0.8, 2, 3, 0.55, "wall", true),
    PhKinds.make("desk", 0.75, 3, 1, 1.5),
    PhKinds.make("books", 1.5, 0.78, 0.5, 0.36),
    PhKinds.make("mimic", 1.4, 0.79, 0.44, 0.76),
    PhKinds.make("couch", 0.8, 3, 1.22, 1.6, "wall"),
    PhKinds.make("armchair", 0.8, 1.8, 1.22, 1.6),
    PhKinds.make("lowtable", 0.85, 2.4, 0.5, 1.5),
    PhKinds.make("mirror", 0.6, 2.3, 3.98, 0.46, "wall", true),
    PhKinds.make("bed", 0.8, 1.6, 1, 3, "wall"),
    PhKinds.make("dresser", 0.85, 2, 1, 1, "wall"),
    PhKinds.make("lamp", 0.8, 1, 2.52, 1, "free", false, 1),
    PhKinds.make("table", 0.8, 3, 1, 2),
    PhKinds.make("chair", 0.95, 0.75, 1.26, 0.85, "table"),
    PhKinds.make("fridge", 0.8, 2, 2.5, 2.24, "wall", true),
    PhKinds.make("oven", 0.65, 2, 2.02, 2.35, "wall"),
    PhKinds.make("jar", 1.4, 0.5, 0.75, 0.5),
    PhKinds.make("chest", 0.75, 1.7, 1.3, 1.45),
    PhKinds.make("trunk", 0.8, 1.5, 1, 1.3),
    PhKinds.make("barrel", 0.95, 1, 1.02, 1),
    PhKinds.make("throne", 0.7, 2.33, 2.23, 1.2, "wall"),
    PhKinds.make("cactus", 1.25, 0.88, 0.83, 0.84),
    PhKinds.make("bonsai", 1.1, 1.07, 1.05, 0.68),
    PhKinds.make("pumpkin", 1.05, 1, 0.7, 1),
    PhKinds.make("jack", 0.7, 1.5, 1.3, 1.4, "free", false, 1.1),
    PhKinds.make("candle", 1.5, 0.45, 0.79, 0.35, "free", false, 0.9),
    PhKinds.make("lantern", 1.15, 0.64, 0.93, 0.64, "free", false, 0.9),
    PhKinds.make("pillar", 0.6, 1.5, 4, 1.5, "free", true),
];
PhKinds.INDEX = new Map(PhKinds.LIST.map((kind, k) => [kind.name, k]));
class PhSpace {
    static gap(box, x, z) {
        const dx = x < box.x0 ? box.x0 - x : x > box.x1 ? x - box.x1 : 0, dz = z < box.z0 ? box.z0 - z : z > box.z1 ? z - box.z1 : 0;
        return Math.sqrt(dx * dx + dz * dz);
    }
    static near(box, x, z, reach) { return x > box.x0 - reach && x < box.x1 + reach && z > box.z0 - reach && z < box.z1 + reach; }
    static overlap(a, b, margin = 0) { return a.x0 < b.x1 + margin && a.x1 > b.x0 - margin && a.z0 < b.z1 + margin && a.z1 > b.z0 - margin; }
    static inside(inner, outer) { return inner.x0 >= outer.x0 && inner.x1 <= outer.x1 && inner.z0 >= outer.z0 && inner.z1 <= outer.z1; }
    static holds(box, x, z) { return x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1; }
    static crosses(box, ax, az, bx, bz) {
        const dx = bx - ax, dz = bz - az;
        let from = 0, to = 1;
        if (Math.abs(dx) < 1e-9) {
            if (ax <= box.x0 || ax >= box.x1)
                return false;
        }
        else {
            const a = (box.x0 - ax) / dx, b = (box.x1 - ax) / dx;
            from = Math.max(from, Math.min(a, b));
            to = Math.min(to, Math.max(a, b));
        }
        if (Math.abs(dz) < 1e-9) {
            if (az <= box.z0 || az >= box.z1)
                return false;
        }
        else {
            const a = (box.z0 - az) / dz, b = (box.z1 - az) / dz;
            from = Math.max(from, Math.min(a, b));
            to = Math.min(to, Math.max(a, b));
        }
        return from < to;
    }
}
class PhMansion {
    constructor() {
        const half = PhMansion.WALL / 2, xs = [-PhMansion.HALF_X - half, ...PhMansion.LINES_X, PhMansion.HALF_X + half], zs = [-PhMansion.HALF_Z - half, ...PhMansion.LINES_Z, PhMansion.HALF_Z + half];
        this.rooms = PhMansion.NAMES.map((name, index) => {
            const column = index % 3, row = Math.floor(index / 3);
            return { index, name, column, row, box: { x0: xs[column] + half, x1: xs[column + 1] - half, z0: zs[row] + half, z1: zs[row + 1] - half } };
        });
        this.doors = PhMansion.connect();
        this.walls = this.build();
        this.gates = this.doorsOf(PhMansion.HALL).map((door) => this.doorway(door, PhMansion.WALL / 2));
    }
    static connect() {
        const doors = [], across = [-19.5, 0, 19.5], along = [-14.5, 0, 14.5];
        for (let row = 0; row < 3; row++)
            for (let line = 0; line < 2; line++)
                doors.push({ x: PhMansion.LINES_X[line], z: along[row], upright: true, rooms: [row * 3 + line, row * 3 + line + 1] });
        for (let line = 0; line < 2; line++)
            for (let column = 0; column < 3; column++)
                doors.push({ x: across[column], z: PhMansion.LINES_Z[line], upright: false, rooms: [line * 3 + column, line * 3 + column + 3] });
        return doors;
    }
    build() {
        const t = PhMansion.WALL / 2, x = PhMansion.HALF_X, z = PhMansion.HALF_Z, out = [
            { x0: -x - t * 2, x1: x + t * 2, z0: -z - t * 2, z1: -z },
            { x0: -x - t * 2, x1: -x, z0: -z, z1: z },
            { x0: x, x1: x + t * 2, z0: -z, z1: z },
            { x0: -x - t * 2, x1: x + t * 2, z0: z, z1: z + t * 2 },
        ];
        PhMansion.LINES_X.forEach((line) => PhMansion.pieces(this.doors.filter((one) => one.upright && one.x === line).map((one) => one.z), -z, z).forEach(([a, b]) => out.push({ x0: line - t, x1: line + t, z0: a, z1: b })));
        PhMansion.LINES_Z.forEach((line) => PhMansion.pieces(this.doors.filter((one) => !one.upright && one.z === line).map((one) => one.x), -x, x).forEach(([a, b]) => out.push({ x0: a, x1: b, z0: line - t, z1: line + t })));
        return out;
    }
    static pieces(doors, from, to) {
        const out = [];
        let at = from;
        doors.slice().sort((a, b) => a - b).forEach((door) => { out.push([at, door - PhMansion.DOOR / 2]); at = door + PhMansion.DOOR / 2; });
        out.push([at, to]);
        return out;
    }
    doorway(door, depth) {
        const d = PhMansion.DOOR / 2;
        return door.upright ? { x0: door.x - depth, x1: door.x + depth, z0: door.z - d, z1: door.z + d } : { x0: door.x - d, x1: door.x + d, z0: door.z - depth, z1: door.z + depth };
    }
    roomAt(x, z) { return this.rooms.find((room) => PhSpace.holds(room.box, x, z)) || null; }
    doorsOf(room) { return this.doors.filter((door) => door.rooms.indexOf(room) >= 0); }
}
PhMansion.HALF_X = 28;
PhMansion.HALF_Z = 21;
PhMansion.WALL = 0.4;
PhMansion.DOOR = 3.5;
PhMansion.LINES_X = [-11, 11];
PhMansion.LINES_Z = [-8, 8];
PhMansion.HALL = 4;
PhMansion.HUNTER_SPAWNS = [{ x: -1.1, z: 0 }, { x: 1.1, z: 0 }];
PhMansion.SPAWN_CLEAR = { x0: -2.6, x1: 2.6, z0: -1.5, z1: 1.5 };
PhMansion.NAMES = ["study", "parlor", "bedroom", "dining", "hall", "treasure", "kitchen", "foyer", "greenhouse"];
class PhLayout {
    static belongs(room, kind) {
        const name = PhKinds.LIST[kind].name;
        return PhLayout.RECIPES[room].some((recipe) => recipe.kind === name || (recipe.with || []).some((one) => one.kind === name));
    }
    static build(mansion, seed) { return mansion.rooms.reduce((all, room) => all.concat(PhLayout.furnish(mansion, room, seed)), []); }
    static furnish(mansion, room, seed) {
        for (let attempt = 0; attempt < PhLayout.ROOM_TRIES; attempt++) {
            const spots = new PhRoomFiller(mansion, room, new PhRandom(PhRandom.mix(seed, room.index * 1000 + attempt))).fill(PhLayout.RECIPES[room.name]);
            if (spots)
                return spots;
        }
        throw new Error("방을 꾸미지 못했습니다: " + room.name + " " + seed);
    }
}
PhLayout.CELL = 0.5;
PhLayout.PERSON = 0.5;
PhLayout.DOOR_CLEAR = 1.7;
PhLayout.TOUCH = 1.5;
PhLayout.ROOM_TRIES = 80;
PhLayout.SEATS = [
    { kind: "chair", side: -0.6, front: 1.3, turn: 2, chance: 1 }, { kind: "chair", side: 0.6, front: 1.3, turn: 2, chance: 0.75 },
    { kind: "chair", side: -0.6, front: -1.3, turn: 0, chance: 0.75 }, { kind: "chair", side: 0.6, front: -1.3, turn: 0, chance: 1 },
];
PhLayout.RECIPES = {
    study: [{ kind: "bookcase", count: 5, at: "wall" }, { kind: "desk", count: 3, at: "floor" }, { kind: "books", count: 3, at: "floor" }, { kind: "mimic", count: 4, at: "floor" }],
    parlor: [
        { kind: "couch", count: 4, at: "floor", with: [{ kind: "lowtable", side: 0, front: 2, turn: 0, chance: 1 }] },
        { kind: "mirror", count: 3, at: "wall" }, { kind: "armchair", count: 4, at: "floor" },
    ],
    bedroom: [{ kind: "bed", count: 4, at: "wall" }, { kind: "dresser", count: 4, at: "wall" }, { kind: "mirror", count: 1, at: "wall" }, { kind: "lamp", count: 4, at: "floor" }, { kind: "desk", count: 2, at: "floor" }, { kind: "books", count: 2, at: "floor" }],
    dining: [{ kind: "table", count: 3, at: "floor", with: PhLayout.SEATS }, { kind: "candle", count: 3, at: "floor" }, { kind: "jar", count: 2, at: "floor" }],
    hall: [
        { kind: "pillar", count: 4, at: "post", posts: [[-6.5, -4.4], [6.5, -4.4], [-6.5, 4.4], [6.5, 4.4]] }, { kind: "candle", count: 4, at: "floor" }, { kind: "lantern", count: 2, at: "floor" }, { kind: "jack", count: 3, at: "floor" },
        { kind: "armchair", count: 2, at: "floor" }, { kind: "dresser", count: 2, at: "wall" },
    ],
    treasure: [{ kind: "throne", count: 4, at: "wall" }, { kind: "chest", count: 5, at: "floor" }, { kind: "trunk", count: 4, at: "floor" }, { kind: "barrel", count: 3, at: "floor" }],
    kitchen: [{ kind: "fridge", count: 3, at: "wall" }, { kind: "oven", count: 4, at: "wall" }, { kind: "table", count: 1, at: "floor", with: PhLayout.SEATS }, { kind: "jar", count: 4, at: "floor" }, { kind: "barrel", count: 2, at: "floor" }],
    foyer: [{ kind: "pillar", count: 2, at: "post", posts: [[-5.5, 14.5], [5.5, 14.5]] }, { kind: "lantern", count: 3, at: "floor" }, { kind: "jack", count: 3, at: "floor" }, { kind: "trunk", count: 2, at: "floor" }, { kind: "armchair", count: 2, at: "floor" }, { kind: "lamp", count: 1, at: "floor" }],
    greenhouse: [{ kind: "cactus", count: 5, at: "floor" }, { kind: "bonsai", count: 5, at: "floor" }, { kind: "pumpkin", count: 6, at: "floor" }],
};
class PhRoomFiller {
    constructor(mansion, room, random) {
        this.mansion = mansion;
        this.room = room;
        this.random = random;
        this.spots = [];
        this.boxes = [];
        this.keepOut = mansion.doorsOf(room.index).map((door) => mansion.doorway(door, PhLayout.DOOR_CLEAR)).concat(room.index === PhMansion.HALL ? [PhMansion.SPAWN_CLEAR] : []);
    }
    fill(recipes) {
        for (const recipe of recipes)
            for (let k = 0; k < recipe.count; k++)
                if (!this.place(recipe, k))
                    return null;
        return this.walkable() ? this.spots : null;
    }
    place(recipe, order) {
        for (let k = 0; k < PhRoomFiller.TRIES; k++) {
            const lead = this.propose(recipe, order), group = this.company(recipe, lead);
            const boxes = group.map((spot) => PhKinds.box(spot.kind, spot.x, spot.z, spot.q));
            if (!boxes.every((box) => this.fits(box)))
                continue;
            this.spots.push(...group);
            this.boxes.push(...boxes);
            return true;
        }
        return false;
    }
    propose(recipe, order) {
        const kind = PhKinds.indexOf(recipe.kind), box = this.room.box;
        if (recipe.at === "post" && recipe.posts)
            return { kind, x: recipe.posts[order][0], z: recipe.posts[order][1], q: 0, room: this.room.index };
        if (recipe.at === "wall")
            return this.alongWall(kind);
        const q = this.random.index(4), size = PhKinds.box(kind, 0, 0, q), edge = PhRoomFiller.SPACING;
        return { kind, q, room: this.room.index, x: PhRoomFiller.neat(this.random.between(box.x0 + size.x1 + edge, box.x1 - size.x1 - edge)), z: PhRoomFiller.neat(this.random.between(box.z0 + size.z1 + edge, box.z1 - size.z1 - edge)) };
    }
    alongWall(kind) {
        const one = PhKinds.LIST[kind], box = this.room.box, sides = one.tall && this.room.row > 0 ? [PhQuarter.EAST, PhQuarter.WEST] : [PhQuarter.SOUTH, PhQuarter.EAST, PhQuarter.WEST, PhQuarter.SOUTH];
        const q = this.random.pick(sides), deep = one.d / 2 + PhRoomFiller.WALL_GAP, half = one.w / 2 + 0.1;
        const x = q === PhQuarter.EAST ? box.x0 + deep : q === PhQuarter.WEST ? box.x1 - deep : this.random.between(box.x0 + half, box.x1 - half);
        const z = q === PhQuarter.SOUTH ? box.z0 + deep : this.random.between(box.z0 + half, box.z1 - half);
        return { kind, q, room: this.room.index, x: PhRoomFiller.neat(x), z: PhRoomFiller.neat(z) };
    }
    company(recipe, lead) {
        const friends = (recipe.with || []).filter((one) => this.random.chance(one.chance)).map((one) => {
            const at = PhQuarter.turn(one.side, one.front, lead.q);
            return { kind: PhKinds.indexOf(one.kind), x: PhRoomFiller.neat(lead.x + at.x), z: PhRoomFiller.neat(lead.z + at.z), q: PhQuarter.wrap(lead.q + one.turn), room: lead.room };
        });
        return [lead].concat(friends);
    }
    static neat(value) { return Math.round(value * 100) / 100; }
    fits(box) {
        return PhSpace.inside(box, this.room.box) && !this.boxes.some((other) => PhSpace.overlap(box, other, PhRoomFiller.SPACING)) && !this.keepOut.some((other) => PhSpace.overlap(box, other));
    }
    walkable() {
        const box = this.room.box, cell = PhLayout.CELL, columns = Math.floor((box.x1 - box.x0) / cell), rows = Math.floor((box.z1 - box.z0) / cell), person = PhLayout.PERSON;
        const open = new Uint8Array(columns * rows), seen = new Uint8Array(columns * rows), xs = Float64Array.from(open, (_, k) => box.x0 + (k % columns + 0.5) * cell), zs = Float64Array.from(open, (_, k) => box.z0 + (Math.floor(k / columns) + 0.5) * cell);
        for (let k = 0; k < open.length; k++)
            open[k] = this.boxes.some((one) => PhSpace.near(one, xs[k], zs[k], person) && PhSpace.gap(one, xs[k], zs[k]) < person) ? 0 : 1;
        const gates = this.mansion.doorsOf(this.room.index).map((door) => {
            let best = 0, score = Infinity;
            for (let k = 0; k < open.length; k++) {
                const d = Math.abs(xs[k] - door.x) + Math.abs(zs[k] - door.z);
                if (open[k] && d < score) {
                    score = d;
                    best = k;
                }
            }
            return best;
        });
        const queue = [gates[0]];
        seen[gates[0]] = 1;
        while (queue.length) {
            const at = queue.pop(), cx = at % columns;
            [cx > 0 ? at - 1 : -1, cx < columns - 1 ? at + 1 : -1, at - columns, at + columns].forEach((next) => { if (next >= 0 && next < open.length && open[next] && !seen[next]) {
                seen[next] = 1;
                queue.push(next);
            } });
        }
        if (!gates.every((gate) => seen[gate]))
            return false;
        return this.boxes.every((one) => { for (let k = 0; k < seen.length; k++)
            if (seen[k] && PhSpace.near(one, xs[k], zs[k], PhLayout.TOUCH) && PhSpace.gap(one, xs[k], zs[k]) < PhLayout.TOUCH)
                return true; return false; });
    }
}
PhRoomFiller.TRIES = 90;
PhRoomFiller.WALL_GAP = 0.06;
PhRoomFiller.SPACING = 0.3;
class PhGround {
    constructor(mansion) {
        this.mansion = mansion;
        this.gatesOpen = false;
        this.solids = () => [];
        this.doorways = mansion.doors.map((door) => mansion.doorway(door, PhGround.DOOR_KEEP));
    }
    static offsets() {
        const step = PhGround.SETTLE_STEP, count = Math.round(PhGround.SETTLE_REACH / step), out = [];
        for (let a = -count; a <= count; a++)
            for (let b = -count; b <= count; b++)
                out.push({ x: a * step, z: b * step });
        return out.filter((p) => p.x * p.x + p.z * p.z <= PhGround.SETTLE_REACH * PhGround.SETTLE_REACH).sort((p, q) => (p.x * p.x + p.z * p.z) - (q.x * q.x + q.z * q.z) || p.x - q.x || p.z - q.z);
    }
    clearance(x, z, self) {
        if (Math.abs(x) > PhMansion.HALF_X || Math.abs(z) > PhMansion.HALF_Z)
            return 0;
        let best = PhGround.NEAR;
        for (const wall of this.mansion.walls)
            if (PhSpace.near(wall, x, z, best))
                best = Math.min(best, PhSpace.gap(wall, x, z));
        if (!this.gatesOpen)
            for (const gate of this.mansion.gates)
                best = Math.min(best, PhSpace.gap(gate, x, z));
        for (const solid of this.solids())
            if (solid.id !== self && PhSpace.near(solid.box, x, z, best))
                best = Math.min(best, PhSpace.gap(solid.box, x, z));
        return best;
    }
    slide(from, dx, dz, self, hunter) {
        const radius = hunter ? PhGround.HUNTER_RADIUS : PhGround.PROP_RADIUS, now = this.clearance(from.x, from.z, self);
        const may = (x, z) => { const gap = this.clearance(x, z, self); return gap >= radius || (now < radius && gap >= now - 1e-7); };
        if (may(from.x + dx, from.z + dz))
            return { x: from.x + dx, z: from.z + dz };
        const wide = Math.abs(dx) > 0.25 * Math.abs(dz), deep = Math.abs(dz) > 0.25 * Math.abs(dx);
        if (wide && deep) {
            if (may(from.x + dx, from.z))
                return { x: from.x + dx, z: from.z };
            if (may(from.x, from.z + dz))
                return { x: from.x, z: from.z + dz };
        }
        for (const veer of PhGround.VEERS) {
            const c = Math.cos(veer), s = Math.sin(veer), x = from.x + (dx * c - dz * s) * c, z = from.z + (dx * s + dz * c) * c;
            if (may(x, z))
                return { x, z };
        }
        return from;
    }
    fits(kind, x, z, q, self) {
        const box = PhKinds.box(kind, x, z, q), halfX = PhMansion.HALF_X, halfZ = PhMansion.HALF_Z;
        const habit = PhKinds.LIST[kind].habit, table = PhKinds.indexOf("table"), chair = PhKinds.indexOf("chair"), off = habit === "wall" ? 0 : PhRoomFiller.SPACING;
        const apart = (other) => ((kind === chair && other === table) || (kind === table && other === chair) ? PhGround.TABLE_GAP : PhRoomFiller.SPACING);
        if (box.x0 < off - halfX || box.x1 > halfX - off || box.z0 < off - halfZ || box.z1 > halfZ - off)
            return false;
        return !this.mansion.walls.some((wall) => PhSpace.overlap(box, wall, off)) && !this.doorways.some((door) => PhSpace.overlap(box, door)) && !this.solids().some((solid) => solid.id !== self && PhSpace.overlap(box, solid.box, apart(solid.kind)));
    }
    settle(kind, x, z, yaw, self) {
        const habit = PhKinds.LIST[kind].habit, home = this.mansion.roomAt(x, z);
        const snug = habit === "wall" && home ? this.againstWall(kind, x, z, self, home) : null;
        if (snug)
            return snug;
        const q = habit === "table" ? this.towardTable(x, z, yaw, self) : PhQuarter.nearest(yaw);
        return this.search(kind, x, z, q, self, home) || this.search(kind, x, z, q + 1, self, home) || this.search(kind, x, z, q, self, null);
    }
    search(kind, x, z, q, self, home) {
        const turn = PhQuarter.wrap(q);
        for (const offset of PhGround.OFFSETS) {
            const px = PhRoomFiller.neat(x + offset.x), pz = PhRoomFiller.neat(z + offset.z);
            if (home && !PhSpace.holds(home.box, px, pz))
                continue;
            if (this.fits(kind, px, pz, turn, self))
                return { x: px, z: pz, q: turn };
        }
        return null;
    }
    againstWall(kind, x, z, self, room) {
        const box = room.box, deep = PhKinds.LIST[kind].d / 2 + PhRoomFiller.WALL_GAP;
        const sides = [{ q: PhQuarter.SOUTH, gap: z - box.z0 }, { q: PhQuarter.EAST, gap: x - box.x0 }, { q: PhQuarter.WEST, gap: box.x1 - x }].filter((one) => one.gap <= deep + PhGround.WALL_REACH).sort((a, b) => a.gap - b.gap);
        for (const side of sides) {
            const sideways = side.q !== PhQuarter.SOUTH, wallX = side.q === PhQuarter.EAST ? box.x0 + deep : box.x1 - deep;
            for (let k = 0; k <= 16; k++) {
                const along = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * PhGround.SETTLE_STEP;
                const px = PhRoomFiller.neat(sideways ? wallX : x + along), pz = PhRoomFiller.neat(sideways ? z + along : box.z0 + deep);
                if (this.fits(kind, px, pz, side.q, self))
                    return { x: px, z: pz, q: side.q };
            }
        }
        return null;
    }
    towardTable(x, z, yaw, self) {
        const table = PhKinds.indexOf("table");
        let best = null, reach = PhGround.TABLE_REACH;
        this.solids().forEach((solid) => { const gap = PhSpace.gap(solid.box, x, z); if (solid.kind === table && solid.id !== self && gap < reach) {
            best = solid;
            reach = gap;
        } });
        if (!best)
            return PhQuarter.nearest(yaw);
        const box = best.box, dx = Math.max(box.x0, Math.min(box.x1, x)) - x, dz = Math.max(box.z0, Math.min(box.z1, z)) - z;
        if (Math.abs(dx) > Math.abs(dz))
            return dx > 0 ? PhQuarter.EAST : PhQuarter.WEST;
        return dz > 0 ? PhQuarter.SOUTH : PhQuarter.NORTH;
    }
}
PhGround.NEAR = 1;
PhGround.PROP_RADIUS = 0.5;
PhGround.HUNTER_RADIUS = 0.45;
PhGround.SETTLE_STEP = 0.2;
PhGround.SETTLE_REACH = 4.4;
PhGround.WALL_REACH = 1.5;
PhGround.TABLE_REACH = 2.2;
PhGround.TABLE_GAP = 0.08;
PhGround.DOOR_KEEP = 1;
PhGround.VEERS = [0.5, -0.5, 1.05, -1.05];
PhGround.OFFSETS = PhGround.offsets();
class PhNavigator {
    constructor(ground) {
        this.ground = ground;
        this.open = new Uint8Array(PhNavigator.COLUMNS * PhNavigator.ROWS);
        this.cost = new Float64Array(this.open.length);
        this.parent = new Int32Array(this.open.length);
        this.closed = new Uint8Array(this.open.length);
        this.nearby = new Int32Array(8);
        this.slanted = new Uint8Array(8);
    }
    static centers(at) {
        const out = new Float64Array(PhNavigator.COLUMNS * PhNavigator.ROWS);
        for (let cell = 0; cell < out.length; cell++)
            out[cell] = at(cell);
        return out;
    }
    static x(cell) { return (cell % PhNavigator.COLUMNS + 0.5) * PhNavigator.CELL - PhMansion.HALF_X; }
    static z(cell) { return (Math.floor(cell / PhNavigator.COLUMNS) + 0.5) * PhNavigator.CELL - PhMansion.HALF_Z; }
    static cellAt(x, z) { return Math.floor((z + PhMansion.HALF_Z) / PhNavigator.CELL) * PhNavigator.COLUMNS + Math.floor((x + PhMansion.HALF_X) / PhNavigator.CELL); }
    survey(self) {
        this.open.fill(1);
        for (const wall of this.ground.mansion.walls)
            this.block(wall);
        for (const solid of this.ground.solids())
            if (solid.id !== self)
                this.block(solid.box);
        if (!this.ground.gatesOpen)
            for (const gate of this.ground.mansion.gates)
                this.block(gate);
    }
    block(box) {
        const { open } = this, { x0, x1, z0, z1 } = box, centerX = PhNavigator.CENTER_X, centerZ = PhNavigator.CENTER_Z, columns = PhNavigator.COLUMNS, radius = PhNavigator.RADIUS, size = PhNavigator.CELL, halfX = PhMansion.HALF_X, halfZ = PhMansion.HALF_Z;
        const c0 = Math.max(0, Math.floor((x0 - radius + halfX) / size)), c1 = Math.min(columns - 1, Math.floor((x1 + radius + halfX) / size));
        const r0 = Math.max(0, Math.floor((z0 - radius + halfZ) / size)), r1 = Math.min(PhNavigator.ROWS - 1, Math.floor((z1 + radius + halfZ) / size));
        for (let r = r0; r <= r1; r++)
            for (let cell = r * columns + c0, last = r * columns + c1; cell <= last; cell++) {
                if (!open[cell])
                    continue;
                const x = centerX[cell], z = centerZ[cell], dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0, dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0;
                if (Math.sqrt(dx * dx + dz * dz) < radius)
                    open[cell] = 0;
            }
    }
    walkable() { return this.reachable(this.ground.mansion.doorsOf(PhMansion.HALL)[0]); }
    reachable(from) {
        this.survey(-1);
        const { nearby } = this, seen = new Uint8Array(this.open.length), queue = new Int32Array(this.open.length);
        let waiting = 1;
        queue[0] = this.cellOf(from.x, from.z);
        seen[queue[0]] = 1;
        while (waiting)
            for (let k = 0, count = this.around(queue[--waiting]); k < count; k++)
                if (!seen[nearby[k]]) {
                    seen[nearby[k]] = 1;
                    queue[waiting++] = nearby[k];
                }
        return seen;
    }
    cellOf(x, z) {
        const columns = PhNavigator.COLUMNS, cx = Math.max(0, Math.min(columns - 1, Math.floor((x + PhMansion.HALF_X) / PhNavigator.CELL))), cz = Math.max(0, Math.min(PhNavigator.ROWS - 1, Math.floor((z + PhMansion.HALF_Z) / PhNavigator.CELL)));
        let best = cz * columns + cx, gap = Infinity;
        if (this.open[best])
            return best;
        for (let dz = -5; dz <= 5; dz++)
            for (let dx = -5; dx <= 5; dx++) {
                const nx = cx + dx, nz = cz + dz, near = nz * columns + nx;
                if (nx < 0 || nz < 0 || nx >= columns || nz >= PhNavigator.ROWS || !this.open[near] || dx * dx + dz * dz >= gap)
                    continue;
                gap = dx * dx + dz * dz;
                best = near;
            }
        return best;
    }
    around(cell) {
        const { open, nearby, slanted } = this, columns = PhNavigator.COLUMNS, rows = PhNavigator.ROWS, cx = cell % columns, cz = (cell - cx) / columns;
        let count = 0;
        for (let dz = -1; dz <= 1; dz++)
            for (let dx = -1; dx <= 1; dx++) {
                const nx = cx + dx, nz = cz + dz, near = nz * columns + nx;
                if ((!dx && !dz) || nx < 0 || nz < 0 || nx >= columns || nz >= rows || !open[near])
                    continue;
                if (dx && dz && (!open[cz * columns + nx] || !open[nz * columns + cx]))
                    continue;
                nearby[count] = near;
                slanted[count++] = dx && dz ? 1 : 0;
            }
        return count;
    }
    route(from, to, self) {
        this.survey(self);
        const { cost, parent, closed, nearby, slanted } = this, centerX = PhNavigator.CENTER_X, centerZ = PhNavigator.CENTER_Z, size = PhNavigator.CELL, start = this.cellOf(from.x, from.z), goal = this.cellOf(to.x, to.z), heap = new PhHeap(), gx = centerX[goal], gz = centerZ[goal];
        cost.fill(Infinity);
        closed.fill(0);
        cost[start] = 0;
        parent[start] = -1;
        heap.push(start, 0);
        while (heap.size) {
            const cell = heap.pop();
            if (closed[cell])
                continue;
            closed[cell] = 1;
            if (cell === goal)
                break;
            for (let k = 0, count = this.around(cell); k < count; k++) {
                const near = nearby[k], next = cost[cell] + (slanted[k] ? Math.SQRT2 : 1);
                if (closed[near] || next >= cost[near])
                    continue;
                cost[near] = next;
                parent[near] = cell;
                heap.push(near, next + Math.hypot(gx - centerX[near], gz - centerZ[near]) / size);
            }
        }
        if (!this.closed[goal])
            return null;
        const path = [];
        for (let cell = goal; cell >= 0; cell = this.parent[cell])
            path.push({ x: PhNavigator.x(cell), z: PhNavigator.z(cell) });
        return this.straighten(from, path.reverse());
    }
    straighten(from, points) {
        const out = [];
        let at = from, k = 0;
        while (k < points.length) {
            let far = k;
            for (let j = Math.min(points.length - 1, k + 20); j > k; j--)
                if (this.clearLine(at, points[j])) {
                    far = j;
                    break;
                }
            out.push(points[far]);
            at = points[far];
            k = far + 1;
        }
        return out;
    }
    clearLine(a, b) {
        const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2));
        for (let k = 0; k <= steps; k++) {
            const x = a.x + (b.x - a.x) * k / steps, z = a.z + (b.z - a.z) * k / steps;
            const cx = Math.floor((x + PhMansion.HALF_X) / PhNavigator.CELL), cz = Math.floor((z + PhMansion.HALF_Z) / PhNavigator.CELL);
            if (cx < 0 || cz < 0 || cx >= PhNavigator.COLUMNS || cz >= PhNavigator.ROWS || !this.open[cz * PhNavigator.COLUMNS + cx])
                return false;
        }
        return true;
    }
}
PhNavigator.CELL = 0.5;
PhNavigator.RADIUS = 0.5;
PhNavigator.COLUMNS = PhMansion.HALF_X * 4;
PhNavigator.ROWS = PhMansion.HALF_Z * 4;
PhNavigator.CENTER_X = PhNavigator.centers((cell) => PhNavigator.x(cell));
PhNavigator.CENTER_Z = PhNavigator.centers((cell) => PhNavigator.z(cell));
class PhHeap {
    constructor() {
        this.items = [];
        this.keys = [];
    }
    get size() { return this.items.length; }
    push(item, key) {
        let at = this.items.length;
        this.items.push(item);
        this.keys.push(key);
        while (at > 0) {
            const up = (at - 1) >> 1;
            if (this.keys[up] <= key)
                break;
            this.items[at] = this.items[up];
            this.keys[at] = this.keys[up];
            at = up;
        }
        this.items[at] = item;
        this.keys[at] = key;
    }
    pop() {
        const top = this.items[0], item = this.items.pop(), key = this.keys.pop(), count = this.items.length;
        if (!count)
            return top;
        let at = 0;
        for (;;) {
            let child = at * 2 + 1;
            if (child >= count)
                break;
            if (child + 1 < count && this.keys[child + 1] < this.keys[child])
                child++;
            if (this.keys[child] >= key)
                break;
            this.items[at] = this.items[child];
            this.keys[at] = this.keys[child];
            at = child;
        }
        this.items[at] = item;
        this.keys[at] = key;
        return top;
    }
}
