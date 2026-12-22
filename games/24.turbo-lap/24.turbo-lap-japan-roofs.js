"use strict";
class TurboPictureModel {
    constructor(three, columns, rows) {
        this.three = three;
        this.columns = columns;
        this.rows = rows;
        this.spots = [];
        this.uvs = [];
        this.colors = [];
    }
    quad(a, b, c, d, cell, tint = 1, from = [0, 0], to = [1, 1]) {
        const corners = [[a, from[0], from[1]], [b, to[0], from[1]], [c, to[0], to[1]], [d, from[0], to[1]]];
        [0, 1, 2, 0, 2, 3].forEach(k => this.corner(cell, tint, ...corners[k]));
    }
    corner(cell, tint, spot, u, v) {
        const { INSET } = TurboPictureModel, fit = (value) => INSET + Math.max(0, Math.min(1, value)) * (1 - INSET * 2);
        this.spots.push(...spot);
        this.colors.push(tint, tint, tint);
        this.uvs.push((cell % this.columns + fit(u)) / this.columns, 1 - (Math.floor(cell / this.columns) + 1 - fit(v)) / this.rows);
    }
    wall(a, b, c, d, cell, across, up, tint = 1) {
        const at = (u, v) => { const mix = (k) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v; return [mix(0), mix(1), mix(2)]; };
        for (let x = 0; x < across; x++)
            for (let y = 0; y < up; y++)
                this.quad(at(x / across, y / up), at((x + 1) / across, y / up), at((x + 1) / across, (y + 1) / up), at(x / across, (y + 1) / up), cell, tint);
    }
    block(w, h, d, x, y, z, side, top = side, tint = 1, across = 1, up = 1) {
        const a = w / 2, b = d / 2, deep = Math.max(1, Math.round(across * d / w)), low = y, high = y + h;
        this.wall([x - a, low, z + b], [x + a, low, z + b], [x + a, high, z + b], [x - a, high, z + b], side, across, up, tint);
        this.wall([x + a, low, z - b], [x - a, low, z - b], [x - a, high, z - b], [x + a, high, z - b], side, across, up, tint * 0.9);
        this.wall([x + a, low, z + b], [x + a, low, z - b], [x + a, high, z - b], [x + a, high, z + b], side, deep, up, tint * 0.94);
        this.wall([x - a, low, z - b], [x - a, low, z + b], [x - a, high, z + b], [x - a, high, z - b], side, deep, up, tint * 0.94);
        this.quad([x - a, high, z + b], [x + a, high, z + b], [x + a, high, z - b], [x - a, high, z - b], top, tint);
        this.quad([x - a, low, z - b], [x + a, low, z - b], [x + a, low, z + b], [x - a, low, z + b], top, tint * 0.7);
    }
    beam(from, to, thick, cell, tint = 1) {
        const a = new this.three.Vector3(...from), b = new this.three.Vector3(...to), way = b.clone().sub(a).normalize(), aside = new this.three.Vector3(Math.abs(way.y) > 0.9 ? 1 : 0, Math.abs(way.y) > 0.9 ? 0 : 1, 0).cross(way).normalize(), up = way.clone().cross(aside).normalize();
        const at = (end, p, q) => { const v = end.clone().addScaledVector(aside, p * thick / 2).addScaledVector(up, q * thick / 2); return [v.x, v.y, v.z]; };
        [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]].forEach(([p, q, r, s]) => this.quad(at(a, p, q), at(b, p, q), at(b, r, s), at(a, r, s), cell, tint * (q + s > 0 ? 1 : 0.78)));
    }
    take(matrix) {
        const geometry = new this.three.BufferGeometry(), put = (name, list, size) => { geometry.setAttribute(name, new this.three.Float32BufferAttribute(list, size)); list.length = 0; };
        put("position", this.spots, 3);
        put("uv", this.uvs, 2);
        put("color", this.colors, 3);
        geometry.computeVertexNormals();
        return geometry.applyMatrix4(matrix);
    }
}
TurboPictureModel.INSET = 0.012;
class TurboRoofModel extends TurboPictureModel {
    constructor(three, columns, rows, cells) {
        super(three, columns, rows);
        this.cells = cells;
    }
    static sides(half, deep) {
        return [{ along: [1, 0, 0], out: [0, 0, 1], half, deep }, { along: [0, 0, -1], out: [1, 0, 0], half: deep, deep: half }, { along: [-1, 0, 0], out: [0, 0, -1], half, deep }, { along: [0, 0, 1], out: [-1, 0, 0], half: deep, deep: half }];
    }
    place(side, along, out, y) { return [side.along[0] * along + side.out[0] * out, y, side.along[2] * along + side.out[2] * out]; }
    walls(half, deep, y, tall, cell, bay, tint = 1) {
        TurboRoofModel.sides(half, deep).forEach(side => this.wall(this.place(side, -side.half, side.deep, y), this.place(side, side.half, side.deep, y), this.place(side, side.half, side.deep, y + tall), this.place(side, -side.half, side.deep, y + tall), cell, Math.max(1, Math.round(side.half * 2 / bay)), 1, tint));
    }
    skirt(half, deep, out, y, topHalf, topDeep, rise, curl, thick) {
        const { roof, edge, under } = this.cells, parts = TurboRoofModel.EAVE_PARTS, tops = TurboRoofModel.sides(topHalf, topDeep);
        TurboRoofModel.sides(half, deep).forEach((side, k) => {
            const row = (t, q, drop = 0) => { const top = tops[k], lift = curl * Math.pow(Math.abs(t), 3.4) * (1 - q) ** 2; return this.place(side, t * ((side.half + out) * (1 - q) + top.half * q), (side.deep + out) * (1 - q) + top.deep * q, y + rise * q - rise * 0.5 * q * (1 - q) + lift - drop); };
            for (let n = 0; n < parts; n++) {
                const a = n / parts * 2 - 1, b = (n + 1) / parts * 2 - 1;
                this.quad(row(a, 0), row(b, 0), row(b, 0.5), row(a, 0.5), roof, 0.92, [0, 0], [1, 0.5]);
                this.quad(row(a, 0.5), row(b, 0.5), row(b, 1), row(a, 1), roof, 1.05, [0, 0.5], [1, 1]);
                this.quad(row(a, 0, thick), row(b, 0, thick), row(b, 0), row(a, 0), edge, 1);
                this.quad(this.place(side, a * side.half, side.deep, y - thick * 0.6), this.place(side, b * side.half, side.deep, y - thick * 0.6), row(b, 0, thick), row(a, 0, thick), under, 0.95);
            }
            const corner = (t) => [row(t, 0), row(t, 0.5), row(t, 1)];
            corner(1).slice(1).forEach((spot, n) => this.beam(corner(1)[n], spot, thick * 0.8, roof, 1.15));
        });
    }
    gable(which, half, tall, middle, y, front, back, thick) {
        const { roof, face, edge, gold } = this.cells, side = TurboRoofModel.sides(1, 1)[which], parts = TurboRoofModel.SLOPE_PARTS, inner = front - thick * 1.3, height = (s) => tall * Math.pow(1 - s, 1.28) + thick * 0.7 * Math.pow(s, 5);
        [-1, 1].forEach(hand => {
            for (let k = 0; k < parts; k++) {
                const a = k / parts, b = (k + 1) / parts, at = (s, out, drop = 0) => this.place(side, middle + hand * half * s, out, y + height(s) - drop), low = (s) => this.place(side, middle + hand * half * s, inner, y - thick * 0.4), shade = hand > 0 ? 1.02 : 0.9;
                this.quad(at(b, front), at(b, back), at(a, back), at(a, front), roof, shade, [0, 1 - b], [1, 1 - a]);
                this.quad(at(b, front, thick), at(a, front, thick), at(a, front), at(b, front), edge, 1.05);
                this.quad(at(b, front, thick), at(a, front, thick), at(a, inner, thick), at(b, inner, thick), this.cells.under, 0.8);
                const u = (s) => 0.5 + hand * s * 0.5, v = (s) => Math.min(1, height(s) / tall);
                [[low(b), u(b), 0], [low(a), u(a), 0], [at(a, inner), u(a), v(a)], [low(b), u(b), 0], [at(a, inner), u(a), v(a)], [at(b, inner), u(b), v(b)]].forEach(([spot, s, t]) => this.corner(face, 1, spot, s, t));
            }
        });
        const ridge = (out) => this.place(side, middle, out, y + tall + thick * 0.35);
        this.beam(ridge(front + thick * 0.2), ridge(back), thick * 1.2, roof, 1.2);
        this.beam(this.place(side, middle, front + thick * 0.5, y + tall - thick), this.place(side, middle, front + thick * 0.5, y + tall + thick * 2.4), thick * 1.1, gold);
    }
}
TurboRoofModel.EAVE_PARTS = 6;
TurboRoofModel.SLOPE_PARTS = 6;
