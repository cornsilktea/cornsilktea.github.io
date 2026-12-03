"use strict";
class EggScrambleRules {
}
EggScrambleRules.GAME_MS = 60000;
EggScrambleRules.END_GRACE_MS = 1200;
EggScrambleRules.RINGS = 4;
EggScrambleRules.TILE_RADIUS = 2.2;
EggScrambleRules.SPAWN_RINGS = EggScrambleRules.RINGS / 2;
EggScrambleRules.NORMAL_VALUE = 1;
EggScrambleRules.GOLD_VALUE = 3;
EggScrambleRules.NEST_START_EGGS = 2;
EggScrambleRules.START_NORMAL = 2;
EggScrambleRules.START_GOLD = 1;
EggScrambleRules.GOLD_GAP_MIN_MS = 7000;
EggScrambleRules.GOLD_GAP_MAX_MS = 13000;
EggScrambleRules.NORMAL_GAP_MIN_MS = 4000;
EggScrambleRules.NORMAL_GAP_MAX_MS = 8000;
EggScrambleRules.SPAWN_PLAN_LENGTH = 16;
EggScrambleRules.MAX_FIELD_EGGS = 8;
EggScrambleRules.SPAWN_JITTER = 0.9;
EggScrambleRules.BODY_RADIUS = 0.45;
EggScrambleRules.BODY_LENGTH = 0.9;
EggScrambleRules.EGG_RADIUS = 0.3;
EggScrambleRules.HAY_RADIUS = 1;
EggScrambleRules.MAX_SPEED = 6.2;
EggScrambleRules.CARRY_SPEED_FACTOR = 0.85;
EggScrambleRules.ACCEL = 34;
EggScrambleRules.FRICTION = 20;
EggScrambleRules.DASH_DISTANCE = 4;
EggScrambleRules.DASH_TIME_MS = 180;
EggScrambleRules.DASH_SPEED = EggScrambleRules.DASH_DISTANCE / (EggScrambleRules.DASH_TIME_MS / 1000);
EggScrambleRules.DASH_COOLDOWN_MS = 4000;
EggScrambleRules.DASH_EXIT_SPEED = 7;
EggScrambleRules.DASH_HIT_RANGE = 1.2;
EggScrambleRules.PICKUP_RANGE = 1.0;
EggScrambleRules.NEST_RANGE = 1.9;
EggScrambleRules.STEAL_PROTECT_MS = 3000;
EggScrambleRules.DROP_SCATTER = EggScrambleRules.BODY_LENGTH * 3;
EggScrambleRules.DROP_LOCK_MS = 1500;
EggScrambleRules.DROP_FLIGHT_MS = 400;
EggScrambleRules.SWEEP_STEP = 0.1;
EggScrambleRules.SIGHT_STEP = 0.3;
EggScrambleRules.MOVE_SUBSTEP = 0.25;
EggScrambleRules.OBSERVE_SMOOTHING = 14;
EggScrambleRules.OBSERVE_EXTRAPOLATE_S = 0.3;
EggScrambleRules.OBSERVE_SNAP_DISTANCE = 6;
class EggScrambleAiTuning {
}
EggScrambleAiTuning.THINK_MIN_MS = 150;
EggScrambleAiTuning.THINK_MAX_MS = 260;
EggScrambleAiTuning.SPEED_FACTOR = 0.92;
EggScrambleAiTuning.AIM_NOISE = 0.1;
EggScrambleAiTuning.COMMIT_MS = 1800;
EggScrambleAiTuning.SWITCH_RATIO = 1.6;
EggScrambleAiTuning.RETURN_DESIRE = 100;
EggScrambleAiTuning.HUNT_DESIRE = 40;
EggScrambleAiTuning.HUNT_RANGE = 4.5;
EggScrambleAiTuning.HUNT_LEAD_S = 0.25;
EggScrambleAiTuning.HUNT_DASH_MIN = 1.2;
EggScrambleAiTuning.HUNT_DASH_MAX = 3.6;
EggScrambleAiTuning.HUNT_DASH_CHANCE = 0.35;
EggScrambleAiTuning.GATHER_WEIGHT = 10;
EggScrambleAiTuning.GOLD_WEIGHT = 2.2;
EggScrambleAiTuning.DISTANCE_WEIGHT = 0.18;
EggScrambleAiTuning.RIVAL_CLOSER_PENALTY = 1.8;
EggScrambleAiTuning.STEAL_WEIGHT = 3.2;
EggScrambleAiTuning.STEAL_GUARD_DISTANCE = 3;
EggScrambleAiTuning.WANDER_DESIRE = 0.5;
EggScrambleAiTuning.WAYPOINT_REACHED = 0.6;
EggScrambleAiTuning.MIN_LENGTH = 0.01;
class EggScrambleHexGrid {
    constructor(rings, radius) {
        this.rings = rings;
        this.radius = radius;
        this.list = [];
        this.known = new Set();
        this.blocked = new Set();
        this.reserved = new Set();
        this.posts = [];
        this.inradius = radius * Math.sqrt(3) / 2;
        for (let q = -rings; q <= rings; q++) {
            for (let r = -rings; r <= rings; r++) {
                if (EggScrambleHexGrid.ringOf({ q, r }) > rings)
                    continue;
                this.list.push({ q, r });
                this.known.add(EggScrambleHexGrid.key({ q, r }));
            }
        }
    }
    static key(tile) {
        return tile.q + "," + tile.r;
    }
    static ringOf(tile) {
        return Math.max(Math.abs(tile.q), Math.abs(tile.r), Math.abs(tile.q + tile.r));
    }
    static distance(a, b) {
        return EggScrambleHexGrid.ringOf({ q: a.q - b.q, r: a.r - b.r });
    }
    static ringTile(ring, side, step) {
        const corner = EggScrambleHexGrid.DIRECTIONS[((side % 6) + 6) % 6];
        const along = EggScrambleHexGrid.DIRECTIONS[(((side + 2) % 6) + 6) % 6];
        return { q: corner.q * ring + along.q * step, r: corner.r * ring + along.r * step };
    }
    static same(a, b) {
        return a.q === b.q && a.r === b.r;
    }
    all() {
        return this.list;
    }
    contains(tile) {
        return this.known.has(EggScrambleHexGrid.key(tile));
    }
    block(tile) {
        if (this.contains(tile))
            this.blocked.add(EggScrambleHexGrid.key(tile));
    }
    isBlocked(tile) {
        return this.blocked.has(EggScrambleHexGrid.key(tile));
    }
    walkable(tile) {
        return this.contains(tile) && !this.isBlocked(tile);
    }
    addPost(tile, radius) {
        if (!this.contains(tile))
            return;
        const center = this.centerOf(tile);
        this.posts.push({ x: center.x, z: center.z, radius });
        this.reserved.add(EggScrambleHexGrid.key(tile));
    }
    isReserved(tile) {
        return this.reserved.has(EggScrambleHexGrid.key(tile));
    }
    routeNeighbors(tile, goal) {
        return this.walkableNeighbors(tile).filter((candidate) => !this.isReserved(candidate) || EggScrambleHexGrid.same(candidate, goal));
    }
    cornerTile(side) {
        return EggScrambleHexGrid.ringTile(this.rings, side, 0);
    }
    innerTiles(maxRing) {
        return this.list.filter((tile) => EggScrambleHexGrid.ringOf(tile) <= maxRing);
    }
    centerOf(tile) {
        return { x: Math.sqrt(3) * this.radius * (tile.q + tile.r / 2), z: 1.5 * this.radius * tile.r };
    }
    tileAt(x, z) {
        const fractionalQ = (Math.sqrt(3) / 3 * x - z / 3) / this.radius;
        const fractionalR = (2 / 3 * z) / this.radius;
        const fractionalS = -fractionalQ - fractionalR;
        let q = Math.round(fractionalQ);
        let r = Math.round(fractionalR);
        const s = Math.round(fractionalS);
        const dq = Math.abs(q - fractionalQ), dr = Math.abs(r - fractionalR), ds = Math.abs(s - fractionalS);
        if (dq > dr && dq > ds)
            q = -r - s;
        else if (dr > ds)
            r = -q - s;
        return { q: q + 0, r: r + 0 };
    }
    directionVector(index) {
        const direction = EggScrambleHexGrid.DIRECTIONS[index];
        const x = Math.sqrt(3) * (direction.q + direction.r / 2), z = 1.5 * direction.r;
        const length = Math.hypot(x, z);
        return { x: x / length, z: z / length };
    }
    neighbors(tile) {
        return EggScrambleHexGrid.DIRECTIONS
            .map((direction) => ({ q: tile.q + direction.q, r: tile.r + direction.r }))
            .filter((candidate) => this.contains(candidate));
    }
    walkableNeighbors(tile) {
        return this.neighbors(tile).filter((candidate) => !this.isBlocked(candidate));
    }
    clampInside(x, z, radius) {
        let px = x, pz = z;
        for (let pass = 0; pass < EggScrambleHexGrid.CLAMP_PASSES; pass++) {
            const tile = this.walkableTileNear(px, pz);
            const center = this.centerOf(tile);
            const limit = this.inradius - radius;
            for (let index = 0; index < 6; index++) {
                const direction = EggScrambleHexGrid.DIRECTIONS[index];
                if (this.walkable({ q: tile.q + direction.q, r: tile.r + direction.r }))
                    continue;
                const normal = this.directionVector(index);
                const reach = (px - center.x) * normal.x + (pz - center.z) * normal.z;
                if (reach <= limit)
                    continue;
                px -= normal.x * (reach - limit);
                pz -= normal.z * (reach - limit);
            }
            this.posts.forEach((post) => {
                const dx = px - post.x, dz = pz - post.z;
                const gap = Math.hypot(dx, dz);
                const least = post.radius + radius;
                if (gap >= least)
                    return;
                if (gap < EggScrambleAiTuning.MIN_LENGTH) {
                    px = post.x + least;
                    return;
                }
                px = post.x + dx / gap * least;
                pz = post.z + dz / gap * least;
            });
        }
        return { x: px, z: pz };
    }
    isOpen(x, z, radius) {
        const clamped = this.clampInside(x, z, radius);
        return Math.hypot(clamped.x - x, clamped.z - z) < EggScrambleHexGrid.OPEN_TOLERANCE;
    }
    sweep(fromX, fromZ, directionX, directionZ, distance, radius) {
        let lastX = fromX, lastZ = fromZ;
        for (let travelled = EggScrambleRules.SWEEP_STEP; travelled <= distance + 1e-6; travelled += EggScrambleRules.SWEEP_STEP) {
            const x = fromX + directionX * travelled, z = fromZ + directionZ * travelled;
            if (!this.isOpen(x, z, radius))
                break;
            lastX = x;
            lastZ = z;
        }
        return { x: lastX, z: lastZ };
    }
    lineClear(fromX, fromZ, toX, toZ, radius) {
        const distance = Math.hypot(toX - fromX, toZ - fromZ);
        const steps = Math.ceil(distance / EggScrambleRules.SIGHT_STEP);
        for (let step = 1; step <= steps; step++) {
            const ratio = step / steps;
            if (!this.isOpen(fromX + (toX - fromX) * ratio, fromZ + (toZ - fromZ) * ratio, radius))
                return false;
        }
        return true;
    }
    walkableTileNear(x, z) {
        const tile = this.tileAt(x, z);
        if (this.walkable(tile))
            return tile;
        let best = this.list[0];
        let bestDistance = Infinity;
        this.list.forEach((candidate) => {
            if (this.isBlocked(candidate))
                return;
            const center = this.centerOf(candidate);
            const distance = Math.hypot(center.x - x, center.z - z);
            if (distance < bestDistance) {
                best = candidate;
                bestDistance = distance;
            }
        });
        return best;
    }
}
EggScrambleHexGrid.DIRECTIONS = [
    { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }
];
EggScrambleHexGrid.CLAMP_PASSES = 3;
EggScrambleHexGrid.OPEN_TOLERANCE = 0.02;
class EggScrambleObstacles {
    constructor(grid, layout = EggScrambleObstacles.LAYOUT) {
        this.list = [];
        for (let side = 0; side < 6; side++) {
            layout.forEach((entry) => {
                const tile = EggScrambleHexGrid.ringTile(entry.ring, side, entry.step);
                const center = grid.centerOf(tile);
                this.list.push({ kind: entry.kind, tile, side, x: center.x, z: center.z });
                grid.addPost(tile, EggScrambleRules.HAY_RADIUS);
            });
        }
    }
    all() {
        return this.list;
    }
    ofKind(kind) {
        return this.list.filter((obstacle) => obstacle.kind === kind);
    }
}
EggScrambleObstacles.LAYOUT = [
    { ring: 2, step: 1, kind: "hay" },
    { ring: 3, step: 1, kind: "hay" }
];
class EggScrambleNestSites {
    static sides(count, seed) {
        const chosen = EggScrambleNestSites.SIDES_BY_COUNT[Math.max(1, Math.min(6, count))];
        const turn = Math.floor(new SeededRandom(seed ^ 0x3c6ef372).next() * 6);
        return chosen.map((side) => (side + turn) % 6);
    }
    static assign(grid, ids, seed) {
        const sides = EggScrambleNestSites.sides(ids.length, seed);
        const order = ids.slice().sort();
        const random = new SeededRandom(seed ^ 0x51ed270b);
        for (let last = order.length - 1; last > 0; last--) {
            const other = Math.floor(random.next() * (last + 1));
            const kept = order[last];
            order[last] = order[other];
            order[other] = kept;
        }
        const result = new Map();
        order.forEach((id, index) => result.set(id, grid.cornerTile(sides[index % sides.length])));
        return result;
    }
}
EggScrambleNestSites.SIDES_BY_COUNT = [
    [0], [0], [0, 3], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]
];
class EggScrambleNest {
    constructor(normal, gold = 0) {
        this.protectUntil = 0;
        this.normal = normal;
        this.gold = gold;
    }
    total() {
        return this.normal + this.gold;
    }
    score() {
        return this.normal * EggScrambleRules.NORMAL_VALUE + this.gold * EggScrambleRules.GOLD_VALUE;
    }
    isProtected(now) {
        return now < this.protectUntil;
    }
    add(value) {
        if (value === EggScrambleRules.GOLD_VALUE)
            this.gold++;
        else
            this.normal++;
    }
    stealableValue(now) {
        if (this.isProtected(now))
            return 0;
        if (this.normal > 0)
            return EggScrambleRules.NORMAL_VALUE;
        if (this.gold > 0)
            return EggScrambleRules.GOLD_VALUE;
        return 0;
    }
    takeForSteal(now) {
        const value = this.stealableValue(now);
        if (value === EggScrambleRules.NORMAL_VALUE)
            this.normal--;
        if (value === EggScrambleRules.GOLD_VALUE)
            this.gold--;
        if (value > 0)
            this.protectUntil = now + EggScrambleRules.STEAL_PROTECT_MS;
        return value;
    }
}
class EggScrambleEgg {
    constructor(id, value, x, z) {
        this.id = id;
        this.value = value;
        this.x = x;
        this.z = z;
        this.carrier = "";
        this.dropAt = 0;
        this.drops = 0;
        this.lockId = "";
        this.lockUntil = 0;
        this.fromX = x;
        this.fromZ = z;
    }
    isCarried() {
        return this.carrier !== "";
    }
    isGold() {
        return this.value === EggScrambleRules.GOLD_VALUE;
    }
    hasLanded(now) {
        return now >= this.dropAt + EggScrambleRules.DROP_FLIGHT_MS;
    }
    lockedFor(id, now) {
        return this.lockId === id && now < this.lockUntil;
    }
    canBePickedBy(id, now) {
        return !this.isCarried() && this.hasLanded(now) && !this.lockedFor(id, now);
    }
}
class EggScrambleBoard {
    constructor(ids) {
        this.seq = 0;
        this.nextNormal = 0;
        this.nextGold = 0;
        this.nextEggId = 1;
        this.eggs = [];
        this.nests = new Map();
        ids.forEach((id) => this.nests.set(id, new EggScrambleNest(EggScrambleRules.NEST_START_EGGS)));
    }
    nest(id) {
        return this.nests.get(id) || null;
    }
    fieldEggs() {
        return this.eggs.filter((egg) => !egg.isCarried());
    }
    carriedBy(id) {
        return this.eggs.find((egg) => egg.carrier === id) || null;
    }
    isCarrying(id) {
        return this.carriedBy(id) !== null;
    }
    onMapCount() {
        return this.eggs.length;
    }
    addEgg(value, x, z) {
        const egg = new EggScrambleEgg(this.nextEggId++, value, x, z);
        this.eggs.push(egg);
        return egg;
    }
    pickUp(egg, id) {
        if (egg.isCarried() || this.isCarrying(id))
            return false;
        egg.carrier = id;
        egg.lockId = "";
        egg.lockUntil = 0;
        return true;
    }
    deposit(id) {
        const egg = this.carriedBy(id);
        const nest = this.nest(id);
        if (!egg || !nest)
            return false;
        nest.add(egg.value);
        this.eggs = this.eggs.filter((entry) => entry !== egg);
        return true;
    }
    steal(thiefId, ownerId, now) {
        const nest = this.nest(ownerId);
        if (!nest || ownerId === thiefId || this.isCarrying(thiefId))
            return false;
        const value = nest.takeForSteal(now);
        if (value === 0)
            return false;
        const egg = this.addEgg(value, 0, 0);
        egg.carrier = thiefId;
        return true;
    }
    drop(id, fromX, fromZ, landing, now) {
        const egg = this.carriedBy(id);
        if (!egg)
            return false;
        egg.carrier = "";
        egg.fromX = fromX;
        egg.fromZ = fromZ;
        egg.x = landing.x;
        egg.z = landing.z;
        egg.dropAt = now;
        egg.drops++;
        egg.lockId = id;
        egg.lockUntil = now + EggScrambleRules.DROP_LOCK_MS;
        return true;
    }
    scoreOf(id) {
        const nest = this.nest(id);
        return nest ? nest.score() : 0;
    }
    eggCountOf(id) {
        const nest = this.nest(id);
        return nest ? nest.total() : 0;
    }
}
class EggScrambleStateCodec {
    static encode(board) {
        const eggs = board.eggs.map((egg) => [
            egg.id, egg.value, MathUtil.round2(egg.x), MathUtil.round2(egg.z), egg.carrier,
            MathUtil.round2(egg.fromX), MathUtil.round2(egg.fromZ), Math.round(egg.dropAt), egg.drops, egg.lockId, Math.round(egg.lockUntil)
        ]);
        const nests = {};
        board.nests.forEach((nest, id) => { nests[id] = [nest.normal, nest.gold, Math.round(nest.protectUntil)]; });
        const body = { e: eggs, n: nests, k: [board.nextNormal, board.nextGold, board.nextEggId] };
        return { seq: board.seq, d: JSON.stringify(body) };
    }
    static apply(board, value) {
        const raw = value;
        if (!raw || typeof raw !== "object" || typeof raw.seq !== "number" || typeof raw.d !== "string" || raw.seq <= board.seq)
            return false;
        const body = EggScrambleStateCodec.parse(raw.d);
        if (!body)
            return false;
        board.seq = raw.seq;
        board.eggs = body.e.map((entry) => EggScrambleStateCodec.eggOf(entry));
        Object.keys(body.n).forEach((id) => {
            const entry = body.n[id];
            const nest = new EggScrambleNest(+entry[0] || 0, +entry[1] || 0);
            nest.protectUntil = +entry[2] || 0;
            board.nests.set(id, nest);
        });
        board.nextNormal = +body.k[0] || 0;
        board.nextGold = +body.k[1] || 0;
        board.nextEggId = +body.k[2] || 1;
        return true;
    }
    static parse(text) {
        try {
            const body = JSON.parse(text);
            if (!body || !Array.isArray(body.e) || !body.n || typeof body.n !== "object" || !Array.isArray(body.k))
                return null;
            if (body.e.some((entry) => !Array.isArray(entry) || entry.length < 11))
                return null;
            return body;
        }
        catch (error) {
            return null;
        }
    }
    static eggOf(entry) {
        const egg = new EggScrambleEgg(+entry[0], +entry[1], +entry[2], +entry[3]);
        egg.carrier = String(entry[4]);
        egg.fromX = +entry[5];
        egg.fromZ = +entry[6];
        egg.dropAt = +entry[7];
        egg.drops = +entry[8];
        egg.lockId = String(entry[9]);
        egg.lockUntil = +entry[10];
        return egg;
    }
}
class EggScrambleSpawnPlan {
    constructor(seed, grid) {
        this.seed = seed;
        this.grid = grid;
        this.normalTimes = [];
        this.goldTimes = [];
        EggScrambleSpawnPlan.fill(this.normalTimes, new SeededRandom(seed ^ 0x2f6b4a1d), EggScrambleRules.NORMAL_GAP_MIN_MS, EggScrambleRules.NORMAL_GAP_MAX_MS);
        EggScrambleSpawnPlan.fill(this.goldTimes, new SeededRandom(seed ^ 0x7a31c5e9), EggScrambleRules.GOLD_GAP_MIN_MS, EggScrambleRules.GOLD_GAP_MAX_MS);
    }
    normalAt(index) {
        return index < this.normalTimes.length ? this.normalTimes[index] : Infinity;
    }
    goldAt(index) {
        return index < this.goldTimes.length ? this.goldTimes[index] : Infinity;
    }
    startValues() {
        const values = [];
        for (let index = 0; index < EggScrambleRules.START_GOLD; index++)
            values.push(EggScrambleRules.GOLD_VALUE);
        for (let index = 0; index < EggScrambleRules.START_NORMAL; index++)
            values.push(EggScrambleRules.NORMAL_VALUE);
        return values;
    }
    spawnTiles() {
        return this.grid.innerTiles(EggScrambleRules.SPAWN_RINGS).filter((tile) => !this.grid.isBlocked(tile) && !this.grid.isReserved(tile));
    }
    placeStart(board) {
        this.startValues().forEach((value) => this.spawn(board, value));
    }
    spawn(board, value) {
        const random = new SeededRandom(this.seed + board.nextEggId * 104729);
        const used = new Set(board.fieldEggs().map((egg) => EggScrambleHexGrid.key(this.grid.tileAt(egg.x, egg.z))));
        const candidates = this.spawnTiles().filter((tile) => !used.has(EggScrambleHexGrid.key(tile)));
        if (candidates.length === 0)
            return null;
        const tile = candidates[Math.min(candidates.length - 1, Math.floor(random.next() * candidates.length))];
        const center = this.grid.centerOf(tile);
        const angle = random.next() * Math.PI * 2;
        const offset = Math.sqrt(random.next()) * EggScrambleRules.SPAWN_JITTER;
        return board.addEgg(value, center.x + Math.cos(angle) * offset, center.z + Math.sin(angle) * offset);
    }
    bounceAngle(eggId, drops) {
        return new SeededRandom(this.seed + eggId * 7919 + drops * 131 + 13).next() * Math.PI * 2;
    }
    landing(fromX, fromZ, egg) {
        const angle = this.bounceAngle(egg.id, egg.drops);
        const start = this.grid.clampInside(fromX, fromZ, EggScrambleRules.EGG_RADIUS);
        return this.grid.sweep(start.x, start.z, Math.cos(angle), Math.sin(angle), EggScrambleRules.DROP_SCATTER, EggScrambleRules.EGG_RADIUS);
    }
    static fill(times, random, low, high) {
        let at = 0;
        for (let index = 0; index < EggScrambleRules.SPAWN_PLAN_LENGTH; index++) {
            at += Math.round(low + random.next() * (high - low));
            times.push(at);
        }
    }
}
class EggScrambleStandings {
    static ranking(board, ids) {
        const scores = ids.map((id) => ({ id, score: board.scoreOf(id) }));
        return scores.map((entry) => ({ id: entry.id, rank: 1 + scores.filter((other) => other.score > entry.score).length }));
    }
    static rankOf(board, ids, id) {
        const found = EggScrambleStandings.ranking(board, ids).find((entry) => entry.id === id);
        return found ? found.rank : ids.length;
    }
}
class EggScrambleHexPath {
    constructor(grid) {
        this.grid = grid;
    }
    tiles(from, to) {
        const goal = EggScrambleHexGrid.key(to);
        const cameFrom = new Map();
        cameFrom.set(EggScrambleHexGrid.key(from), null);
        const queue = [from];
        for (let head = 0; head < queue.length; head++) {
            const current = queue[head];
            if (EggScrambleHexGrid.key(current) === goal)
                return this.unwind(cameFrom, current);
            this.grid.routeNeighbors(current, to).forEach((next) => {
                const key = EggScrambleHexGrid.key(next);
                if (cameFrom.has(key))
                    return;
                cameFrom.set(key, current);
                queue.push(next);
            });
        }
        return [];
    }
    reachable(from) {
        const seen = new Set([EggScrambleHexGrid.key(from)]);
        const queue = [from];
        for (let head = 0; head < queue.length; head++) {
            this.grid.walkableNeighbors(queue[head]).forEach((next) => {
                const key = EggScrambleHexGrid.key(next);
                if (seen.has(key))
                    return;
                seen.add(key);
                queue.push(next);
            });
        }
        return seen;
    }
    waypoint(fromX, fromZ, toX, toZ, radius) {
        if (this.grid.lineClear(fromX, fromZ, toX, toZ, radius))
            return { x: toX, z: toZ };
        const route = this.tiles(this.grid.walkableTileNear(fromX, fromZ), this.grid.walkableTileNear(toX, toZ));
        if (route.length < 2)
            return { x: toX, z: toZ };
        for (let index = route.length - 1; index >= 1; index--) {
            const center = this.grid.centerOf(route[index]);
            if (this.grid.lineClear(fromX, fromZ, center.x, center.z, radius))
                return center;
        }
        return this.grid.centerOf(route[1]);
    }
    unwind(cameFrom, end) {
        const path = [];
        let current = end;
        while (current) {
            path.push(current);
            current = cameFrom.get(EggScrambleHexGrid.key(current)) || null;
        }
        return path.reverse();
    }
}
