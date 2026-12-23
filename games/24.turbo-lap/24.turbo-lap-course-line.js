"use strict";
class TurboPointGrid {
    constructor(points, cell) {
        this.cell = cell;
        this.cells = new Map();
        this.count = points.length;
        points.forEach(p => {
            const k = this.keyOf(Math.floor(p.x / cell), Math.floor(p.z / cell));
            if (!this.cells.has(k))
                this.cells.set(k, []);
            this.cells.get(k).push(p);
        });
    }
    keyOf(cx, cz) { return cx * 100003 + cz; }
    someNear(x, z, r, test) {
        const c = this.cell, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
        if ((x1 - x0 + 1) * (z1 - z0 + 1) > this.count) {
            for (const list of this.cells.values())
                if (list.some(test))
                    return true;
            return false;
        }
        for (let cx = x0; cx <= x1; cx++)
            for (let cz = z0; cz <= z1; cz++) {
                const list = this.cells.get(this.keyOf(cx, cz));
                if (list && list.some(test))
                    return true;
            }
        return false;
    }
    anyWithin(x, z, dist) { const d2 = dist * dist; return this.someNear(x, z, dist, p => (p.x - x) ** 2 + (p.z - z) ** 2 < d2); }
    nearestWithin(x, z, r) {
        const c = this.cell, cx = Math.floor(x / c), cz = Math.floor(z / c), rings = Math.ceil(r / c) + 1;
        let best = r * r, hit = null;
        const scan = (gx, gz) => {
            const list = this.cells.get(this.keyOf(gx, gz));
            if (!list)
                return;
            for (const p of list) {
                const d = (p.x - x) ** 2 + (p.z - z) ** 2;
                if (d < best) {
                    best = d;
                    hit = p;
                }
            }
        };
        for (let k = 0; k <= rings; k++) {
            const closest = Math.max(0, k - 1) * c;
            if (closest * closest >= best)
                break;
            if (k === 0) {
                scan(cx, cz);
                continue;
            }
            for (let a = -k; a <= k; a++) {
                scan(cx + a, cz - k);
                scan(cx + a, cz + k);
            }
            for (let a = -k + 1; a < k; a++) {
                scan(cx - k, cz + a);
                scan(cx + k, cz + a);
            }
        }
        return hit ? { d2: best, p: hit } : null;
    }
    sumWithin(x, z, r, add) {
        const r2 = r * r;
        this.someNear(x, z, r, p => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < r2)
            add(p, d); return false; });
    }
}
class TurboRoundedPath {
    constructor(three, curve, reachM) {
        this.three = three;
        this.reached = [0];
        const count = Math.ceil(curve.getLength() / TurboRoundedPath.FINE_M), reach = Math.round(reachM / TurboRoundedPath.FINE_M);
        this.spots = Array.from({ length: count + 1 }, (_, i) => curve.getPointAt(i / count));
        for (let pass = 0; pass < TurboRoundedPath.PASSES; pass++)
            this.spots = this.rounded(this.spots, reach);
        for (let i = 1; i < this.spots.length; i++)
            this.reached.push(this.reached[i - 1] + this.spots[i].distanceTo(this.spots[i - 1]));
        this.length = this.reached[this.reached.length - 1];
    }
    getLength() { return this.length; }
    getPointAt(u) {
        const want = u * this.length, last = this.spots.length - 1;
        let low = 0, high = last;
        while (high - low > 1) {
            const middle = (low + high) >> 1;
            if (this.reached[middle] <= want)
                low = middle;
            else
                high = middle;
        }
        return this.spots[low].clone().lerp(this.spots[high], (want - this.reached[low]) / Math.max(1e-6, this.reached[high] - this.reached[low]));
    }
    getTangentAt(u) {
        const reach = 1 / this.length;
        return this.getPointAt(Math.min(1, u + reach)).sub(this.getPointAt(Math.max(0, u - reach))).normalize();
    }
    rounded(spots, reach) {
        const sums = [new this.three.Vector3()];
        spots.forEach((spot, i) => sums.push(sums[i].clone().add(spot)));
        return spots.map((_, i) => { const span = Math.min(reach, i, spots.length - 1 - i); return sums[i + span + 1].clone().sub(sums[i - span]).multiplyScalar(1 / (span * 2 + 1)); });
    }
}
TurboRoundedPath.FINE_M = 0.5;
TurboRoundedPath.PASSES = 3;
class TurboCourseLine {
    constructor(three, def) {
        this.three = three;
        this.def = def;
        this.points = [];
        this.width = def.width;
        this.open = !!def.open;
        this.count = def.samples;
        const drawn = new three.CatmullRomCurve3(def.points.map(p => new three.Vector3(p[0], p[1], p[2])), !this.open, "catmullrom", 0.5), curve = def.roundM ? new TurboRoundedPath(three, drawn, def.roundM) : drawn;
        this.length = curve.getLength();
        this.step = this.length / (this.open ? this.count - 1 : this.count);
        for (let i = 0; i < this.count; i++) {
            const u = this.open ? i / (this.count - 1) : i / this.count, p = curve.getPointAt(u), tg = curve.getTangentAt(u);
            p.y = Math.max(0, p.y);
            const t = new three.Vector3(tg.x, 0, tg.z).normalize();
            this.points.push({ p, t, n: new three.Vector3(t.z, 0, -t.x) });
        }
        this.grid = new TurboPointGrid(this.points.filter((_, i) => i % 2 === 0).map(s => s.p), TurboCourseLine.GRID_CELL_M);
        this.start = this.open ? 7 : this.count - 14;
        this.finish = def.finish ? this.closestTo(def.finish[0], def.finish[1]) : 0;
        if (def.narrow)
            this.narrowDown(def.narrow);
        if (def.ledge)
            for (let i = this.indexAt(def.ledge.from); i <= this.indexAt(def.ledge.to); i++)
                this.points[i].ledge = true;
    }
    narrowDown({ from, to, half, widenM, keep }) {
        const last = this.indexAt(to), wide = this.width / 2 + TurboCourseLine.SHOULDER - 1;
        for (let i = this.indexAt(from); i <= last; i++) {
            const left = Math.min(1, (last - i) * this.step / widenM), point = this.points[i];
            point.lim = wide + (half - wide) * left * left * (3 - 2 * left);
            point.keep = keep;
        }
    }
    closestTo(x, z) {
        let best = Infinity, found = 0;
        this.points.forEach((s, i) => { const d = Math.hypot(s.p.x - x, s.p.z - z); if (d < best) {
            best = d;
            found = i;
        } });
        return found;
    }
    wrap(i) { return this.open ? Math.max(0, Math.min(this.count - 1, i)) : ((i % this.count) + this.count) % this.count; }
    edgeAt(i, off, yAdd) { const s = this.points[this.wrap(i)]; return new this.three.Vector3(s.p.x + s.n.x * off, s.p.y + (yAdd || 0), s.p.z + s.n.z * off); }
    railPoints(off, sg, step) {
        let folded = 0;
        const ok = (i) => {
            const e = this.edgeAt(i, off * sg, 0);
            for (let j = 0; j < this.count; j += 2) {
                const dx = this.points[j].p.x - e.x, dz = this.points[j].p.z - e.z;
                if (dx * dx + dz * dz < (off - 0.3) * (off - 0.3) && Math.abs(this.points[j].p.y - e.y) < TurboCourseLine.STACKED_M) {
                    folded++;
                    return false;
                }
            }
            return true;
        };
        const idx = [];
        for (let i = 0; i < this.count; i += step)
            if (ok(i))
                idx.push(i);
        return { idx, ok, folded: () => folded };
    }
    band(a, b, ya, yb) {
        return (i) => a >= b ? [this.edgeAt(i, a, ya), this.edgeAt(i, b, yb)] : [this.edgeAt(i, b, yb), this.edgeAt(i, a, ya)];
    }
    roadRow(i, lift) {
        const edge = this.width / 2, side = edge - TurboCourseLine.SIDE_LANE_M, center = TurboCourseLine.CENTER_LANE_M;
        return [edge, side, center, -center, -side, -edge].map(off => this.edgeAt(i, off, lift));
    }
    gridSlot(order) {
        const stepsBack = Math.floor(order / 2) * Math.round(TurboCourseLine.GRID_ROW_M / this.step);
        return { index: this.wrap(this.start - stepsBack), lat: (order % 2 ? -1 : 1) * this.width / 4, stepsBack };
    }
    indexAt(progress) { return this.wrap(Math.round(this.start + progress * (this.finish - this.start))); }
    near(x, z, dist) { return this.grid.anyWithin(x, z, dist); }
    nearestDistance(x, z, within) { const hit = this.grid.nearestWithin(x, z, within); return hit ? Math.sqrt(hit.d2) : within; }
    ranges(pred) {
        const out = [];
        let start = -1;
        for (let i = 0; i <= this.count; i++) {
            const ok = i < this.count && pred(i);
            if (ok && start < 0)
                start = i;
            if (!ok && start >= 0) {
                out.push([Math.max(0, start - 1), Math.min(this.count, i)]);
                start = -1;
            }
        }
        return out;
    }
    unfoldedOffsets(off) {
        const h = 3, reach = 6, raw = { 1: [], "-1": [] };
        for (let i = 0; i < this.count; i++) {
            const t0 = this.points[this.wrap(i - h)].t, t1 = this.points[this.wrap(i + h)].t, span = this.step * (this.wrap(i + h) - this.wrap(i - h) || 1);
            const bend = ((t1.x - t0.x) * this.points[i].n.x + (t1.z - t0.z) * this.points[i].n.z) / span, inner = bend > 0 ? 1 : -1;
            raw[inner][i] = Math.min(off, 0.9 / Math.max(Math.abs(bend), 1e-6));
            raw[-inner][i] = off;
        }
        const res = {};
        [1, -1].forEach(sg => {
            res[sg] = raw[sg].map((_, i) => { let m = off; for (let d = -reach; d <= reach; d++)
                m = Math.min(m, raw[sg][this.wrap(i + d)]); return m; });
        });
        return res;
    }
    nearestInRange(a, b, z) {
        let bi = a % this.count, bd = Infinity;
        for (let i = a; i <= b; i++) {
            const d = Math.abs(this.points[i % this.count].p.z - z);
            if (d < bd) {
                bd = d;
                bi = i % this.count;
            }
        }
        return bi;
    }
}
TurboCourseLine.GRID_SLOTS = 4;
TurboCourseLine.GRID_ROW_M = 9;
TurboCourseLine.SHOULDER = 4.5;
TurboCourseLine.WALL_GAP_M = 1.3;
TurboCourseLine.GRID_CELL_M = 40;
TurboCourseLine.STACKED_M = 5;
TurboCourseLine.CENTER_LANE_M = 0.42;
TurboCourseLine.SIDE_LANE_M = 0.75;
