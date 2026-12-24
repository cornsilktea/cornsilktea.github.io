"use strict";
class TurboChinaPlan {
}
TurboChinaPlan.LAND = { x: -420, z: -420, width: 2700, depth: 2820, cell: 12 };
TurboChinaPlan.WALL = { from: -0.002, to: 0.2366 };
TurboChinaPlan.CITY = { from: 0.2366, to: 0.4335 };
TurboChinaPlan.TUNNEL = { from: 0.435, to: 0.5808 };
TurboChinaPlan.BRIDGE = { from: 0.662, to: 0.8 };
TurboChinaPlan.NORTH = 30;
TurboChinaPlan.SOUTH = 3.3;
TurboChinaPlan.SLOPE = { z0: 1135, z1: 1290, east: 1100, back: 210 };
TurboChinaPlan.DAY_PLAIN = { y: 29.2, z: 1135 };
TurboChinaPlan.NIGHT_PLAIN = 2.6;
TurboChinaPlan.WATER = 0.6;
TurboChinaPlan.RIVER = { x: 780, z: 1290, right: 2280, down: 2030, deep: 9, shore: 10 };
TurboChinaPlan.SHORE = [[880, 1300], [885, 1560], [830, 1680], [800, 1790], [825, 1895], [880, 1945], [950, 1935], [1090, 1885], [1160, 1878], [1210, 1884], [1245, 1860], [1290, 1850], [1335, 1878], [1362, 1925], [1383, 1957], [1414, 1964], [1437, 1945], [1441, 1900], [1456, 1850], [1500, 1806], [1530, 1775], [1572, 1716], [1602, 1660], [1655, 1628], [1706, 1665], [1660, 1766], [1614, 1845], [1578, 1930], [1600, 2010], [2400, 2010], [2400, 1520], [2050, 1490], [1820, 1470], [1600, 1440], [1380, 1415], [1200, 1430], [1080, 1465], [1010, 1400], [990, 1300]];
TurboChinaPlan.PEARL = { x: 1812, z: 1396 };
class TurboChinaLand extends TurboRoadLand {
    constructor(line, noise) {
        super(TurboChinaPlan.LAND, line, TurboChinaPlan.BRIDGE, TurboChinaPlan.TUNNEL);
        this.noise = noise;
        this.settle();
    }
    static intoRiver(x, z) {
        const shore = TurboChinaPlan.SHORE;
        let inside = false, closest = Infinity;
        shore.forEach(([x1, z1], k) => {
            const [x0, z0] = shore[(k + shore.length - 1) % shore.length], dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)));
            closest = Math.min(closest, Math.hypot(x - x0 - dx * t, z - z0 - dz * t));
            if (z0 > z !== z1 > z && x < x0 + dx * (z - z0) / dz)
                inside = !inside;
        });
        return inside ? closest : -closest;
    }
    sinkAt(road) { return TurboRoadLand.ROAD_SINK + (TurboChinaLand.WALL_TALL_M - TurboRoadLand.ROAD_SINK) * TurboIslandLand.smooth(road.y, TurboChinaPlan.NORTH + 1, TurboChinaPlan.NORTH + 13); }
    blendAt(road) { return road.y > TurboChinaPlan.NORTH + 1 ? TurboChinaLand.WALL_BLEND_M : road.z > TurboChinaPlan.RIVER.z ? TurboChinaLand.QUAY_BLEND_M : TurboRoadLand.BLEND_M; }
    widestBlend() { return TurboChinaLand.WALL_BLEND_M; }
    coverM() { return TurboChinaLand.COVER_M; }
    paintAt(x, z, height) {
        const { stone, street, earth, grass, litter } = TurboChinaLand.COLORS, leaf = TurboIslandLand.smooth(this.noise.at(x * 0.03, 8, z * 0.03), 0.35, 0.65), ground = earth.map((value, k) => value * 0.4 + 0.6 * (grass[k] + (litter[k] - grass[k]) * leaf)), grain = 0.84 + 0.32 * this.noise.at(x * 0.03, 4, z * 0.03), north = 1 - this.southAt(x, z), hill = north * TurboIslandLand.smooth(height, 30.6, 32.5);
        return stone.map((value, k) => ((street[k] * (1 - north) + value * north) * (1 - hill) + ground[k] * hill) * grain);
    }
    isWood(x, z) { return this.southAt(x, z) < 0.02 && this.heightAt(x, z) > TurboChinaLand.WOOD_FROM_Y && !this.grounded.anyWithin(x, z, TurboChinaLand.WOOD_CLEAR_M); }
    isStreet(x, z) { return z > TurboChinaLand.STREET.z && x > TurboChinaLand.STREET.x && TurboChinaLand.intoRiver(x, z) < 4 && this.grounded.anyWithin(x, z, TurboChinaLand.STREET.reach); }
    natural(x, z) {
        const smooth = TurboIslandLand.smooth, { NORTH, SOUTH, RIVER } = TurboChinaPlan, plain = NORTH + (SOUTH - NORTH) * this.southAt(x, z);
        return z > RIVER.z && x > RIVER.x ? plain - RIVER.deep * smooth(TurboChinaLand.intoRiver(x, z), 0, RIVER.shore) : plain + this.riseAt(x, z);
    }
    riseAt(x, z) { return (this.mountains || (this.mountains = new TurboYanMountains())).riseAt(x, z); }
    southAt(x, z) { const smooth = TurboIslandLand.smooth, { z0, z1, east, back } = TurboChinaPlan.SLOPE; return smooth(z + back * smooth(x, east, east + 250), z0, z1); }
}
TurboChinaLand.WALL_TALL_M = 8;
TurboChinaLand.WALL_BLEND_M = 80;
TurboChinaLand.QUAY_BLEND_M = 46;
TurboChinaLand.COVER_M = 20;
TurboChinaLand.COLORS = { stone: [0.33, 0.31, 0.27], street: [0.075, 0.078, 0.088], earth: [0.12, 0.095, 0.055], grass: [0.095, 0.11, 0.045], litter: [0.2, 0.105, 0.04] };
TurboChinaLand.STREET = { x: 560, z: 1300, reach: 130 };
TurboChinaLand.WOOD_FROM_Y = 32.5;
TurboChinaLand.WOOD_CLEAR_M = 20;
