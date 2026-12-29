"use strict";
class FaRandom {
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
class FaDir {
    static wrap(dir) { return ((dir % FaDir.COUNT) + FaDir.COUNT) % FaDir.COUNT; }
    static nearest(x, z) {
        let best = 0, score = -Infinity;
        for (let k = 0; k < FaDir.COUNT; k++) {
            const dot = FaDir.X[k] * x + FaDir.Z[k] * z;
            if (dot > score) {
                score = dot;
                best = k;
            }
        }
        return best;
    }
    static yaw(dir) { return dir * FaDir.STEP; }
}
FaDir.COUNT = 16;
FaDir.STEP = Math.PI / 8;
FaDir.X = [0, 0.3826834323650898, 0.7071067811865476, 0.9238795325112867, 1, 0.9238795325112867, 0.7071067811865476, 0.3826834323650898, 0, -0.3826834323650898, -0.7071067811865476, -0.9238795325112867, -1, -0.9238795325112867, -0.7071067811865476, -0.3826834323650898];
FaDir.Z = [1, 0.9238795325112867, 0.7071067811865476, 0.3826834323650898, 0, -0.3826834323650898, -0.7071067811865476, -0.9238795325112867, -1, -0.9238795325112867, -0.7071067811865476, -0.3826834323650898, 0, 0.3826834323650898, 0.7071067811865476, 0.9238795325112867];
class FaMap {
    constructor(penned = false) {
        this.penned = penned;
        this.stations = FaMap.STATION_SPOTS.map(([x, z, upright], index) => {
            const w = (upright ? FaMap.BENCH.deep : FaMap.BENCH.long) / 2, d = (upright ? FaMap.BENCH.long : FaMap.BENCH.deep) / 2;
            return { index, x, z, upright, zone: FaMap.zoneAt(x, z), box: { x0: x - w, x1: x + w, z0: z - d, z1: z + d, kind: "bench" } };
        });
        const docks = FaMap.DOCKS.map((dock, k) => {
            const back = k === 0 ? -1.5 : 1.5;
            return { x0: dock.x + back - 0.8, x1: dock.x + back + 0.8, z0: dock.z - 0.9, z1: dock.z + 0.9, kind: "dock" };
        });
        this.solids = FaMap.SOLIDS.concat(this.stations.map((s) => s.box), docks);
        this.nearby = Array.from({ length: FaMap.HALF_X * FaMap.HALF_Z * 4 }, (_, cell) => {
            const x = cell % (FaMap.HALF_X * 2) - FaMap.HALF_X, z = Math.floor(cell / (FaMap.HALF_X * 2)) - FaMap.HALF_Z;
            return this.solids.filter((box) => box.x0 - 1 <= x + 1 && box.x1 + 1 >= x && box.z0 - 1 <= z + 1 && box.z1 + 1 >= z);
        });
    }
    static zoneAt(x, z) {
        if (Math.abs(x) <= FaMap.PLAZA.x && Math.abs(z) <= FaMap.PLAZA.z)
            return "yellow";
        if (x < -FaMap.SIDE_X)
            return "red";
        if (x > FaMap.SIDE_X)
            return "blue";
        return z < 0 ? "green" : "gray";
    }
    free(x, z, radius) {
        if (Math.abs(x) > FaMap.HALF_X - radius || Math.abs(z) > FaMap.HALF_Z - radius)
            return false;
        if (this.penned && x * x + z * z < (FaMap.PEN + radius) * (FaMap.PEN + radius))
            return false;
        for (const box of this.nearby[Math.floor(z + FaMap.HALF_Z) * FaMap.HALF_X * 2 + Math.floor(x + FaMap.HALF_X)]) {
            const dx = x < box.x0 ? box.x0 - x : x > box.x1 ? x - box.x1 : 0;
            const dz = z < box.z0 ? box.z0 - z : z > box.z1 ? z - box.z1 : 0;
            if (dx * dx + dz * dz < radius * radius)
                return false;
        }
        return true;
    }
    clearLine(ax, az, bx, bz, radius) {
        const dx = bx - ax, dz = bz - az, length = Math.sqrt(dx * dx + dz * dz), steps = Math.max(1, Math.ceil(length / 0.25));
        for (let k = 0; k <= steps; k++)
            if (!this.free(ax + dx * k / steps, az + dz * k / steps, radius))
                return false;
        return true;
    }
    slide(from, dx, dz) {
        const spot = { x: from.x, z: from.z };
        if (this.free(spot.x + dx, spot.z + dz, FaMap.BODY))
            return { x: spot.x + dx, z: spot.z + dz };
        if (this.free(spot.x + dx, spot.z, FaMap.BODY))
            spot.x += dx;
        if (this.free(spot.x, spot.z + dz, FaMap.BODY))
            spot.z += dz;
        return spot;
    }
    nudgeFree(x, z, radius) {
        if (this.free(x, z, radius))
            return { x, z };
        for (let ring = 1; ring <= 12; ring++) {
            for (let k = 0; k < FaDir.COUNT; k++) {
                const nx = x + FaDir.X[k] * ring * 0.25, nz = z + FaDir.Z[k] * ring * 0.25;
                if (this.free(nx, nz, radius))
                    return { x: nx, z: nz };
            }
        }
        return { x: 0, z: 0 };
    }
    static gapTo(box, x, z) {
        const dx = x < box.x0 ? box.x0 - x : x > box.x1 ? x - box.x1 : 0;
        const dz = z < box.z0 ? box.z0 - z : z > box.z1 ? z - box.z1 : 0;
        return Math.sqrt(dx * dx + dz * dz);
    }
    stationNear(x, z) {
        let best = null, bestGap = FaMap.WORK_REACH;
        for (const station of this.stations) {
            const gap = FaMap.gapTo(station.box, x, z);
            if (gap <= bestGap) {
                best = station;
                bestGap = gap;
            }
        }
        return best;
    }
    static facing(station, x, z) {
        const tx = Math.max(station.box.x0, Math.min(station.box.x1, x)), tz = Math.max(station.box.z0, Math.min(station.box.z1, z));
        const dx = tx - x, dz = tz - z;
        return dx * dx + dz * dz < 0.0001 ? FaDir.nearest(station.x - x, station.z - z) : FaDir.nearest(dx, dz);
    }
    workSpot(station, random) {
        const along = random.between(-1.25, 1.25), out = random.between(0.62, 0.95) * (random.chance(0.5) ? 1 : -1);
        const reach = FaMap.BENCH.deep / 2;
        const side = out > 0 ? reach + out : -reach + out;
        const spot = station.upright ? { x: station.x + side, z: station.z + along } : { x: station.x + along, z: station.z + side };
        return this.nudgeFree(spot.x, spot.z, 0.55);
    }
    plazaSpot(random) {
        let spot = { x: 0, z: 0 };
        do
            spot = { x: random.between(-FaMap.PLAZA.x + 0.7, FaMap.PLAZA.x - 0.7), z: random.between(-FaMap.PLAZA.z + 0.7, FaMap.PLAZA.z - 0.7) };
        while (!this.free(spot.x, spot.z, FaMap.BODY));
        return spot;
    }
    openSpot(random) {
        for (let k = 0; k < 60; k++) {
            const x = random.between(-23.5, 23.5), z = random.between(-16, 16);
            if (this.free(x, z, 0.6))
                return { x, z };
        }
        return this.plazaSpot(random);
    }
}
FaMap.HALF_X = 26;
FaMap.HALF_Z = 18;
FaMap.BODY = 0.45;
FaMap.PLAZA = { x: 6, z: 4 };
FaMap.SIDE_X = 10;
FaMap.TILE = 2;
FaMap.PEN = 2.5;
FaMap.WORK_REACH = 1.35;
FaMap.BENCH = { long: 3, deep: 1.5 };
FaMap.DOCKS = [{ x: -23.6, z: 6.5 }, { x: 23.6, z: -6.5 }];
FaMap.DOCK_DIRS = [4, 12];
FaMap.DETECTIVE_SPAWNS = [{ x: -1.1, z: 0 }, { x: 1.1, z: 0 }];
FaMap.STATION_SPOTS = [
    [-19, -12, false], [-21.5, 0, true], [-18, 12.5, false], [-6, -13.2, false],
    [6, -13.2, false], [19, -12, false], [21.5, 0, true], [18, 12.5, false],
];
FaMap.SOLIDS = [
    { x0: -14, x1: -12.8, z0: -11, z1: -4, kind: "shelf" },
    { x0: -14, x1: -12.8, z0: 3, z1: 9, kind: "shelf" },
    { x0: 12.8, x1: 14, z0: -9, z1: -3, kind: "shelf" },
    { x0: 12.8, x1: 14, z0: 4, z1: 11, kind: "shelf" },
    { x0: -9.5, x1: -1.5, z0: -8.8, z1: -6.8, kind: "belt" },
    { x0: 1.5, x1: 9.5, z0: 6.9, z1: 8.9, kind: "belt" },
    { x0: -8.4, x1: -5.4, z0: 7.6, z1: 10.6, kind: "crates" },
    { x0: 5.4, x1: 8.4, z0: -9.4, z1: -6.4, kind: "crates" },
    { x0: -20, x1: -17.5, z0: 5, z1: 7.5, kind: "pallet" },
    { x0: 17.5, x1: 20, z0: -7.5, z1: -5, kind: "pallet" },
    { x0: -19.5, x1: -17, z0: -7, z1: -4.5, kind: "barrels" },
    { x0: 17, x1: 19.5, z0: 4.5, z1: 7, kind: "barrels" },
];
class FaNavigator {
    constructor(map) {
        this.map = map;
        this.columns = FaMap.HALF_X * 2;
        this.rows = FaMap.HALF_Z * 2;
        this.noise = new Float64Array(FaNavigator.PATCHES * FaNavigator.PATCHES);
        const size = this.columns * this.rows;
        this.open = new Uint8Array(size);
        this.cost = new Float64Array(size);
        this.parent = new Int32Array(size);
        this.closed = new Uint8Array(size);
        this.patch = new Int32Array(size);
        this.middleX = new Float64Array(size);
        this.middleZ = new Float64Array(size);
        for (let k = 0; k < size; k++) {
            this.middleX[k] = k % this.columns - FaMap.HALF_X + 0.5;
            this.middleZ[k] = Math.floor(k / this.columns) - FaMap.HALF_Z + 0.5;
            this.patch[k] = Math.floor((k % this.columns) * FaNavigator.PATCHES / this.columns) + Math.floor(Math.floor(k / this.columns) * FaNavigator.PATCHES / this.rows) * FaNavigator.PATCHES;
        }
        for (let k = 0; k < size; k++)
            this.open[k] = map.free(this.centerX(k), this.centerZ(k), FaNavigator.RADIUS) ? 1 : 0;
    }
    get openCells() {
        const cells = [];
        this.open.forEach((value, k) => { if (value)
            cells.push(k); });
        return cells;
    }
    centerX(cell) { return this.middleX[cell]; }
    centerZ(cell) { return this.middleZ[cell]; }
    scatter(random) {
        for (let k = 0; k < this.noise.length; k++)
            this.noise[k] = random ? random.next() * 0.9 : 0;
    }
    cellOf(x, z) {
        const cx = Math.max(0, Math.min(this.columns - 1, Math.floor(x + FaMap.HALF_X)));
        const cz = Math.max(0, Math.min(this.rows - 1, Math.floor(z + FaMap.HALF_Z)));
        const cell = cz * this.columns + cx;
        if (this.open[cell])
            return cell;
        let best = cell, bestGap = Infinity;
        for (let dz = -3; dz <= 3; dz++) {
            for (let dx = -3; dx <= 3; dx++) {
                const nx = cx + dx, nz = cz + dz;
                if (nx < 0 || nz < 0 || nx >= this.columns || nz >= this.rows)
                    continue;
                const near = nz * this.columns + nx;
                if (!this.open[near])
                    continue;
                const gx = this.centerX(near) - x, gz = this.centerZ(near) - z, gap = gx * gx + gz * gz;
                if (gap < bestGap) {
                    bestGap = gap;
                    best = near;
                }
            }
        }
        return best;
    }
    route(from, to, random, blocked = null) {
        if (!blocked && this.map.clearLine(from.x, from.z, to.x, to.z, FaMap.BODY + 0.1))
            return [to];
        const start = this.cellOf(from.x, from.z), goal = this.cellOf(to.x, to.z);
        this.cost.fill(Infinity);
        this.closed.fill(0);
        this.scatter(random);
        const heap = new FaHeap();
        this.cost[start] = 0;
        this.parent[start] = -1;
        heap.push(start, 0);
        while (heap.size) {
            const cell = heap.pop();
            if (this.closed[cell])
                continue;
            this.closed[cell] = 1;
            if (cell === goal)
                break;
            this.expand(cell, goal, heap, blocked);
        }
        if (!this.closed[goal])
            return null;
        const cells = [];
        for (let cell = goal; cell >= 0; cell = this.parent[cell])
            cells.push(cell);
        cells.reverse();
        return this.straighten(from, cells.map((cell) => ({ x: this.centerX(cell), z: this.centerZ(cell) })).concat([to]));
    }
    expand(cell, goal, heap, blocked) {
        const cx = cell % this.columns, cz = Math.floor(cell / this.columns);
        for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (!dx && !dz)
                    continue;
                const nx = cx + dx, nz = cz + dz;
                if (nx < 0 || nz < 0 || nx >= this.columns || nz >= this.rows)
                    continue;
                const near = nz * this.columns + nx;
                if (!this.open[near] || this.closed[near] || (blocked && blocked(near)))
                    continue;
                if (dx && dz && (!this.open[cz * this.columns + nx] || !this.open[nz * this.columns + cx]))
                    continue;
                const next = this.cost[cell] + (dx && dz ? 1.4142135623730951 : 1) + this.noise[this.patch[near]];
                if (next >= this.cost[near])
                    continue;
                this.cost[near] = next;
                this.parent[near] = cell;
                const gx = this.centerX(goal) - this.centerX(near), gz = this.centerZ(goal) - this.centerZ(near);
                heap.push(near, next + Math.sqrt(gx * gx + gz * gz));
            }
        }
    }
    straighten(from, points) {
        const out = [];
        let at = from, k = 0;
        while (k < points.length) {
            let far = k;
            for (let j = Math.min(points.length - 1, k + 14); j > k; j--) {
                if (this.map.clearLine(at.x, at.z, points[j].x, points[j].z, FaMap.BODY + 0.1)) {
                    far = j;
                    break;
                }
            }
            out.push(points[far]);
            at = points[far];
            k = far + 1;
        }
        return out;
    }
}
FaNavigator.RADIUS = 0.6;
FaNavigator.PATCHES = 10;
class FaField {
    constructor() {
        this.map = new FaMap();
        this.navigator = new FaNavigator(this.map);
        const map = new FaMap(true);
        this.closed = { map, navigator: new FaNavigator(map) };
    }
    groundAt(time) { return time < FaBalance.GATE_SECONDS ? this.closed : this; }
}
class FaHeap {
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
