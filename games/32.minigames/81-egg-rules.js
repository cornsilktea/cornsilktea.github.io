"use strict";
class EggScrambleRules {
}
EggScrambleRules.GAME_MS = 60000;
EggScrambleRules.END_GRACE_MS = 1500;
EggScrambleRules.RINGS = 4;
EggScrambleRules.TILE_RADIUS = 2.2;
EggScrambleRules.SPAWN_RINGS = 2;
EggScrambleRules.NORMAL_VALUE = 1;
EggScrambleRules.GOLD_VALUE = 3;
EggScrambleRules.NEST_START_EGGS = 2;
EggScrambleRules.START_NORMAL = 2;
EggScrambleRules.START_GOLD = 1;
EggScrambleRules.GOLD_GAP_MIN_MS = 7000;
EggScrambleRules.GOLD_GAP_MAX_MS = 13000;
EggScrambleRules.NORMAL_GAP_MIN_MS = 6000;
EggScrambleRules.NORMAL_GAP_MAX_MS = 14000;
EggScrambleRules.SPAWN_PLAN_LENGTH = 14;
EggScrambleRules.MAX_FIELD_EGGS = 8;
EggScrambleRules.SPAWN_JITTER = 1.1;
EggScrambleRules.BODY_RADIUS = 0.45;
EggScrambleRules.BODY_LENGTH = 0.9;
EggScrambleRules.MAX_SPEED = 6.2;
EggScrambleRules.CARRY_SPEED_FACTOR = 0.85;
EggScrambleRules.ACCEL = 34;
EggScrambleRules.FRICTION = 20;
EggScrambleRules.DASH_DISTANCE = 4;
EggScrambleRules.DASH_TIME_MS = 180;
EggScrambleRules.DASH_SPEED = EggScrambleRules.DASH_DISTANCE / (EggScrambleRules.DASH_TIME_MS / 1000);
EggScrambleRules.DASH_COOLDOWN_MS = 4000;
EggScrambleRules.DASH_EXIT_SPEED = 7;
EggScrambleRules.DASH_HIT_RANGE = 1.15;
EggScrambleRules.PICKUP_RANGE = 1.05;
EggScrambleRules.NEST_RANGE = 1.8;
EggScrambleRules.STEAL_PROTECT_MS = 3000;
EggScrambleRules.DROP_SCATTER = EggScrambleRules.BODY_LENGTH * 3;
EggScrambleRules.DROP_LOCK_MS = 1500;
EggScrambleRules.DROP_FLIGHT_MS = 380;
EggScrambleRules.OBSTACLE_RADIUS = 1.5;
EggScrambleRules.SWEEP_STEP = 0.15;
EggScrambleRules.OBSERVE_SMOOTHING = 14;
EggScrambleRules.OBSERVE_EXTRAPOLATE_S = 0.3;
EggScrambleRules.OBSERVE_SNAP_DISTANCE = 6;
class EggScrambleAiTuning {
}
EggScrambleAiTuning.THINK_MIN_MS = 150;
EggScrambleAiTuning.THINK_MAX_MS = 260;
EggScrambleAiTuning.SPEED_FACTOR = 0.9;
EggScrambleAiTuning.AIM_NOISE = 0.12;
EggScrambleAiTuning.HUNT_RANGE = 7;
EggScrambleAiTuning.HUNT_DASH_MIN = 1.8;
EggScrambleAiTuning.HUNT_DASH_MAX = 4;
EggScrambleAiTuning.HUNT_DASH_CHANCE = 0.45;
EggScrambleAiTuning.HUNT_CHANCE = 0.5;
EggScrambleAiTuning.GOLD_WEIGHT = 3;
EggScrambleAiTuning.DISTANCE_WEIGHT = 0.22;
EggScrambleAiTuning.STEAL_BONUS = 1.2;
EggScrambleAiTuning.RIVAL_CLOSER_PENALTY = 1.5;
EggScrambleAiTuning.ARRIVE_DISTANCE = 0.5;
EggScrambleAiTuning.MIN_LENGTH = 0.01;
class EggScrambleHexGrid {
    constructor(rings, radius) {
        this.rings = rings;
        this.radius = radius;
        this.list = [];
        this.known = new Set();
        for (let q = -rings; q <= rings; q++) {
            for (let r = -rings; r <= rings; r++) {
                if (EggScrambleHexGrid.hexDistance(q, r) > rings)
                    continue;
                this.list.push({ q, r });
                this.known.add(EggScrambleHexGrid.key(q, r));
            }
        }
    }
    static key(q, r) {
        return q + "," + r;
    }
    static hexDistance(q, r) {
        return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    }
    static ringTile(ring, side, step) {
        const corner = EggScrambleHexGrid.DIRECTIONS[side % 6];
        const along = EggScrambleHexGrid.DIRECTIONS[(side + 2) % 6];
        return { q: corner.q * ring + along.q * step, r: corner.r * ring + along.r * step };
    }
    all() {
        return this.list;
    }
    inradius() {
        return this.radius * Math.sqrt(3) / 2;
    }
    contains(q, r) {
        return this.known.has(EggScrambleHexGrid.key(q, r));
    }
    centerOf(tile) {
        return { x: Math.sqrt(3) * this.radius * (tile.q + tile.r / 2), z: 1.5 * this.radius * tile.r };
    }
    nearest(x, z) {
        const fractionalQ = (Math.sqrt(3) / 3 * x - z / 3) / this.radius;
        const fractionalR = (2 / 3 * z) / this.radius;
        let q = Math.round(fractionalQ);
        let r = Math.round(fractionalR);
        const s = Math.round(-fractionalQ - fractionalR);
        const dq = Math.abs(q - fractionalQ), dr = Math.abs(r - fractionalR), ds = Math.abs(s + fractionalQ + fractionalR);
        if (dq > dr && dq > ds)
            q = -r - s;
        else if (dr > ds)
            r = -q - s;
        return { q, r };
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
            .filter((candidate) => this.contains(candidate.q, candidate.r));
    }
}
EggScrambleHexGrid.DIRECTIONS = [
    { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }
];
class EggScrambleObstacles {
    constructor(grid) {
        this.list = [];
        this.blockedKeys = new Set();
        for (let side = 0; side < 6; side++) {
            EggScrambleObstacles.LAYOUT.forEach((entry) => {
                const tile = EggScrambleHexGrid.ringTile(entry.ring, side, entry.step);
                const center = grid.centerOf(tile);
                this.list.push({ kind: entry.kind, tile, side, x: center.x, z: center.z });
                this.blockedKeys.add(EggScrambleHexGrid.key(tile.q, tile.r));
            });
        }
    }
    all() {
        return this.list;
    }
    isBlocked(tile) {
        return this.blockedKeys.has(EggScrambleHexGrid.key(tile.q, tile.r));
    }
}
EggScrambleObstacles.LAYOUT = [
    { ring: 2, step: 0, kind: "hay" },
    { ring: 3, step: 1, kind: "barn" },
    { ring: 4, step: 0, kind: "windmill" }
];
class EggScrambleCollision {
    constructor(grid, obstacles) {
        this.grid = grid;
        this.obstacles = obstacles;
    }
    resolve(x, z, radius) {
        let point = { x, z };
        for (let pass = 0; pass < EggScrambleCollision.PASSES; pass++) {
            point = this.pushOutOfObstacles(point, radius);
            point = this.pushInsideEdge(point, radius);
        }
        return point;
    }
    isFree(x, z, radius) {
        const point = this.resolve(x, z, radius);
        return Math.hypot(point.x - x, point.z - z) < 0.02;
    }
    sweep(fromX, fromZ, directionX, directionZ, distance, radius) {
        let lastX = fromX, lastZ = fromZ;
        for (let travelled = EggScrambleRules.SWEEP_STEP; travelled <= distance + 1e-6; travelled += EggScrambleRules.SWEEP_STEP) {
            const x = fromX + directionX * travelled, z = fromZ + directionZ * travelled;
            if (!this.isFree(x, z, radius))
                break;
            lastX = x;
            lastZ = z;
        }
        return { x: lastX, z: lastZ };
    }
    lineClear(fromX, fromZ, toX, toZ, radius) {
        const distance = Math.hypot(toX - fromX, toZ - fromZ);
        if (distance < 0.01)
            return true;
        const reached = this.sweep(fromX, fromZ, (toX - fromX) / distance, (toZ - fromZ) / distance, distance, radius);
        return Math.hypot(reached.x - toX, reached.z - toZ) < EggScrambleRules.SWEEP_STEP * 1.5;
    }
    pushOutOfObstacles(point, radius) {
        let x = point.x, z = point.z;
        const limit = EggScrambleRules.OBSTACLE_RADIUS + radius;
        this.obstacles.all().forEach((obstacle) => {
            const dx = x - obstacle.x, dz = z - obstacle.z;
            const distance = Math.hypot(dx, dz);
            if (distance >= limit)
                return;
            const nx = distance > 0.001 ? dx / distance : 1, nz = distance > 0.001 ? dz / distance : 0;
            x = obstacle.x + nx * limit;
            z = obstacle.z + nz * limit;
        });
        return { x, z };
    }
    pushInsideEdge(point, radius) {
        let x = point.x, z = point.z;
        let tile = this.grid.nearest(x, z);
        if (!this.grid.contains(tile.q, tile.r))
            tile = this.closestInside(tile);
        const center = this.grid.centerOf(tile);
        for (let index = 0; index < 6; index++) {
            const direction = EggScrambleHexGrid.DIRECTIONS[index];
            if (this.grid.contains(tile.q + direction.q, tile.r + direction.r))
                continue;
            const normal = this.grid.directionVector(index);
            const gap = this.grid.inradius() - ((x - center.x) * normal.x + (z - center.z) * normal.z);
            if (gap >= radius)
                continue;
            x -= normal.x * (radius - gap);
            z -= normal.z * (radius - gap);
        }
        return { x, z };
    }
    closestInside(tile) {
        let best = this.grid.all()[0];
        let bestDistance = Infinity;
        this.grid.all().forEach((candidate) => {
            const distance = Math.abs(candidate.q - tile.q) + Math.abs(candidate.r - tile.r) + Math.abs(candidate.q + candidate.r - tile.q - tile.r);
            if (distance < bestDistance) {
                best = candidate;
                bestDistance = distance;
            }
        });
        return best;
    }
}
EggScrambleCollision.PASSES = 3;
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
    protectFrom(now) {
        this.protectUntil = now + EggScrambleRules.STEAL_PROTECT_MS;
    }
    add(value) {
        if (value === EggScrambleRules.GOLD_VALUE)
            this.gold++;
        else
            this.normal++;
    }
    stealableValue() {
        if (this.normal > 0)
            return EggScrambleRules.NORMAL_VALUE;
        if (this.gold > 0)
            return EggScrambleRules.GOLD_VALUE;
        return EggScrambleNest.NO_EGG;
    }
    takeForSteal() {
        const value = this.stealableValue();
        if (value === EggScrambleRules.NORMAL_VALUE)
            this.normal--;
        else if (value === EggScrambleRules.GOLD_VALUE)
            this.gold--;
        return value;
    }
}
EggScrambleNest.NO_EGG = 0;
class EggScrambleEgg {
    constructor(id, value, x, z) {
        this.id = id;
        this.value = value;
        this.x = x;
        this.z = z;
        this.carrier = "";
        this.dropAt = 0;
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
    lockedFor(id, now) {
        return this.lockId === id && now < this.lockUntil;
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
    field() {
        return this.eggs.filter((egg) => !egg.isCarried());
    }
    carriedBy(id) {
        return this.eggs.find((egg) => egg.carrier === id) || null;
    }
    addField(value, x, z) {
        const egg = new EggScrambleEgg(this.nextEggId++, value, x, z);
        this.eggs.push(egg);
        return egg;
    }
    pickUp(egg, id) {
        egg.carrier = id;
        egg.lockId = "";
        egg.lockUntil = 0;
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
        if (!nest || ownerId === thiefId || this.carriedBy(thiefId) || nest.isProtected(now))
            return false;
        const value = nest.takeForSteal();
        if (value === 0)
            return false;
        nest.protectFrom(now);
        const egg = this.addField(value, 0, 0);
        egg.carrier = thiefId;
        return true;
    }
    drop(id, landing, fromX, fromZ, now) {
        const egg = this.carriedBy(id);
        if (!egg)
            return false;
        egg.carrier = "";
        egg.fromX = fromX;
        egg.fromZ = fromZ;
        egg.x = landing.x;
        egg.z = landing.z;
        egg.dropAt = now;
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
    goldOf(id) {
        const nest = this.nest(id);
        return nest ? nest.gold : 0;
    }
}
class EggScrambleStateCodec {
    static encode(board) {
        const eggs = board.eggs.map((egg) => [
            egg.id, egg.value, MathUtil.round2(egg.x), MathUtil.round2(egg.z), egg.carrier,
            MathUtil.round2(egg.fromX), MathUtil.round2(egg.fromZ), Math.round(egg.dropAt), egg.lockId, Math.round(egg.lockUntil)
        ]);
        const nests = {};
        board.nests.forEach((nest, id) => { nests[id] = [nest.normal, nest.gold, Math.round(nest.protectUntil)]; });
        return { seq: board.seq, d: JSON.stringify({ e: eggs, n: nests, k: [board.nextNormal, board.nextGold, board.nextEggId] }) };
    }
    static decode(value) {
        const raw = value;
        if (!raw || typeof raw !== "object" || typeof raw.seq !== "number" || typeof raw.d !== "string")
            return null;
        try {
            const body = JSON.parse(raw.d);
            const eggs = body.e.map((entry) => {
                const egg = new EggScrambleEgg(+entry[0], +entry[1], +entry[2], +entry[3]);
                egg.carrier = String(entry[4]);
                egg.fromX = +entry[5];
                egg.fromZ = +entry[6];
                egg.dropAt = +entry[7];
                egg.lockId = String(entry[8]);
                egg.lockUntil = +entry[9];
                return egg;
            });
            const nests = new Map();
            Object.keys(body.n).forEach((id) => {
                const nest = new EggScrambleNest(body.n[id][0], body.n[id][1]);
                nest.protectUntil = body.n[id][2];
                nests.set(id, nest);
            });
            return { seq: raw.seq, eggs, nests, counters: body.k };
        }
        catch (error) {
            return null;
        }
    }
    static apply(board, value) {
        const decoded = EggScrambleStateCodec.decode(value);
        if (!decoded || decoded.seq <= board.seq)
            return false;
        board.seq = decoded.seq;
        board.eggs = decoded.eggs;
        decoded.nests.forEach((nest, id) => board.nests.set(id, nest));
        board.nextNormal = decoded.counters[0];
        board.nextGold = decoded.counters[1];
        board.nextEggId = decoded.counters[2];
        return true;
    }
}
class EggScrambleSpawnPlan {
    constructor(seed) {
        this.normalTimes = [];
        this.goldTimes = [];
        EggScrambleSpawnPlan.fill(this.normalTimes, new SeededRandom(seed ^ 0x2f6b), EggScrambleRules.NORMAL_GAP_MIN_MS, EggScrambleRules.NORMAL_GAP_MAX_MS);
        EggScrambleSpawnPlan.fill(this.goldTimes, new SeededRandom(seed ^ 0x7a31), EggScrambleRules.GOLD_GAP_MIN_MS, EggScrambleRules.GOLD_GAP_MAX_MS);
    }
    normalAt(index) {
        return index < this.normalTimes.length ? this.normalTimes[index] : Infinity;
    }
    goldAt(index) {
        return index < this.goldTimes.length ? this.goldTimes[index] : Infinity;
    }
    static fill(times, random, low, high) {
        let at = 0;
        for (let index = 0; index < EggScrambleRules.SPAWN_PLAN_LENGTH; index++) {
            at += Math.round(low + random.next() * (high - low));
            times.push(at);
        }
    }
}
class EggScrambleSpawner {
    constructor(grid, obstacles, seed) {
        this.grid = grid;
        this.obstacles = obstacles;
        this.seed = seed;
    }
    placeStart(board) {
        const values = [];
        for (let index = 0; index < EggScrambleRules.START_GOLD; index++)
            values.push(EggScrambleRules.GOLD_VALUE);
        for (let index = 0; index < EggScrambleRules.START_NORMAL; index++)
            values.push(EggScrambleRules.NORMAL_VALUE);
        values.forEach((value) => this.spawn(board, value));
    }
    spawn(board, value) {
        const random = new SeededRandom(this.seed + board.nextEggId * 104729);
        const used = new Set(board.eggs.filter((egg) => !egg.isCarried()).map((egg) => {
            const tile = this.grid.nearest(egg.x, egg.z);
            return EggScrambleHexGrid.key(tile.q, tile.r);
        }));
        const candidates = this.grid.all().filter((tile) => EggScrambleHexGrid.hexDistance(tile.q, tile.r) <= EggScrambleRules.SPAWN_RINGS && !this.obstacles.isBlocked(tile) && !used.has(EggScrambleHexGrid.key(tile.q, tile.r)));
        if (candidates.length === 0)
            return null;
        const tile = candidates[Math.min(candidates.length - 1, Math.floor(random.next() * candidates.length))];
        const center = this.grid.centerOf(tile);
        const angle = random.next() * Math.PI * 2;
        const offset = Math.sqrt(random.next()) * EggScrambleRules.SPAWN_JITTER;
        return board.addField(value, center.x + Math.cos(angle) * offset, center.z + Math.sin(angle) * offset);
    }
}
class EggScrambleBounce {
    constructor(collision, seed) {
        this.collision = collision;
        this.seed = seed;
    }
    landing(fromX, fromZ, eggId) {
        const angle = new SeededRandom(this.seed + eggId * 7919 + 13).next() * Math.PI * 2;
        return this.collision.sweep(fromX, fromZ, Math.cos(angle), Math.sin(angle), EggScrambleRules.DROP_SCATTER, EggScrambleRules.BODY_RADIUS * 0.5);
    }
}
class EggScrambleNestSites {
    static spots(grid, ids, seed) {
        const sides = EggScrambleNestSites.SIDES_BY_COUNT[Math.max(1, Math.min(6, ids.length))];
        const order = ids.slice();
        const random = new SeededRandom(seed ^ 0x51ed);
        for (let last = order.length - 1; last > 0; last--) {
            const other = Math.floor(random.next() * (last + 1));
            const kept = order[last];
            order[last] = order[other];
            order[other] = kept;
        }
        const result = new Map();
        order.forEach((id, index) => {
            result.set(id, grid.centerOf(EggScrambleHexGrid.ringTile(EggScrambleNestSites.RING, sides[index % sides.length], EggScrambleNestSites.STEP)));
        });
        return result;
    }
}
EggScrambleNestSites.RING = EggScrambleRules.RINGS;
EggScrambleNestSites.STEP = EggScrambleRules.RINGS / 2;
EggScrambleNestSites.SIDES_BY_COUNT = {
    1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5]
};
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
