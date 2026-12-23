"use strict";
class TurboRoadLand {
    constructor(frame, line, lifted, tunnel) {
        this.frame = frame;
        const at = (progress) => line.indexAt(progress), within = (i, part) => i >= at(part.from) && i <= at(part.to), spots = line.points.map(s => s.p);
        this.cell = frame.cell;
        this.columns = Math.ceil(frame.width / frame.cell) + 1;
        this.rows = Math.ceil(frame.depth / frame.cell) + 1;
        this.grounded = new TurboPointGrid(spots.filter((_, i) => !within(i, lifted) && !within(i, tunnel)), 30);
        this.bored = new TurboPointGrid(spots.filter((_, i) => within(i, tunnel)), 30);
        this.mouths = [at(tunnel.from), at(tunnel.to)].map(i => spots[i]);
        this.heights = new Float32Array(this.columns * this.rows);
    }
    forcedAt(_x, _z) { return null; }
    sinkAt(_road) { return TurboRoadLand.ROAD_SINK; }
    blendAt(_road) { return TurboRoadLand.BLEND_M; }
    widestBlend() { return TurboRoadLand.BLEND_M; }
    coverM() { return TurboRoadLand.OVER_TUNNEL_M; }
    settle() {
        for (let row = 0; row < this.rows; row++)
            for (let column = 0; column < this.columns; column++)
                this.heights[row * this.columns + column] = this.shaped(this.frame.x + column * this.cell, this.frame.z + row * this.cell);
    }
    valueAt(column, row) { return this.heights[Math.max(0, Math.min(this.rows - 1, row)) * this.columns + Math.max(0, Math.min(this.columns - 1, column))]; }
    heightAt(x, z) {
        const u = (x - this.frame.x) / this.cell, v = (z - this.frame.z) / this.cell, column = Math.floor(u), row = Math.floor(v), a = u - column, b = v - row;
        return (this.valueAt(column, row) * (1 - a) + this.valueAt(column + 1, row) * a) * (1 - b) + (this.valueAt(column, row + 1) * (1 - a) + this.valueAt(column + 1, row + 1) * a) * b;
    }
    openAt(x, z) { const { reach, aside } = TurboRoadLand.MOUTH_M; return this.mouths.some(mouth => Math.hypot(mouth.x - x, mouth.z - z) < reach) && this.bored.anyWithin(x, z, aside); }
    patchedCells() {
        const cells = [];
        for (let row = 0; row < this.rows - 1; row++)
            for (let column = 0; column < this.columns - 1; column++)
                if (this.openAt(this.frame.x + (column + 0.5) * this.cell, this.frame.z + (row + 0.5) * this.cell))
                    cells.push([column, row]);
        return cells;
    }
    hollowAt(x, z) {
        const { tube, clear } = TurboRoadLand.MOUTH_M, inner = this.bored.nearestWithin(x, z, tube), outer = this.grounded.nearestWithin(x, z, tube * 2);
        if (inner && (!outer || inner.d2 < outer.d2))
            return this.heightAt(x, z) < inner.p.y + clear;
        return !!outer && outer.d2 < tube * tube && this.heightAt(x, z) > outer.p.y - 0.4;
    }
    coversRoad(x, z) { return (this.bored.anyWithin(x, z, TurboRoadLand.ROAD_HALF_M) || this.grounded.anyWithin(x, z, TurboRoadLand.ROAD_HALF_M)) && this.hollowAt(x, z); }
    shaped(x, z) {
        const forced = this.forcedAt(x, z);
        if (forced !== null)
            return forced;
        const natural = this.natural(x, z), inner = this.bored.nearestWithin(x, z, TurboRoadLand.BLEND_M), outer = this.grounded.nearestWithin(x, z, this.widestBlend());
        const smooth = TurboIslandLand.smooth, over = inner ? Math.max(natural, inner.p.y + this.coverM() * (1 - smooth(Math.sqrt(inner.d2), 26, TurboRoadLand.BLEND_M))) : natural;
        const level = outer ? natural + (outer.p.y - this.sinkAt(outer.p) - natural) * (1 - smooth(Math.sqrt(outer.d2), TurboRoadLand.FLAT_M, this.blendAt(outer.p))) : natural;
        if (!inner || !outer)
            return inner ? over : level;
        return level + (over - level) * smooth(Math.sqrt(outer.d2) - Math.sqrt(inner.d2), 0, TurboRoadLand.MOUTH_M.climb);
    }
}
TurboRoadLand.ROAD_SINK = 0.8;
TurboRoadLand.FLAT_M = 17;
TurboRoadLand.BLEND_M = 80;
TurboRoadLand.OVER_TUNNEL_M = 13;
TurboRoadLand.ROAD_HALF_M = 12;
TurboRoadLand.MOUTH_M = { reach: 52, aside: 32, climb: 9, tube: 14.4, clear: 10.4 };
