"use strict";
class TurboShapes {
    constructor(three, mergeGeometries) {
        this.three = three;
        this.mergeGeometries = mergeGeometries;
    }
    hash3(x, y, z) { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); }
    lumpy(geo, amount, radialNormals) {
        const p = geo.attributes.position, nrm = geo.attributes.normal, v = new this.three.Vector3();
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
            const k = 1 + (this.hash3(+x.toFixed(3), +y.toFixed(3), +z.toFixed(3)) - 0.5) * amount;
            p.setXYZ(i, x * k, y + (this.hash3(+z.toFixed(3), +x.toFixed(3), +y.toFixed(3)) - 0.5) * amount * 0.6, z * k);
            if (radialNormals) {
                v.set(x, y, z).normalize();
                nrm.setXYZ(i, v.x, v.y, v.z);
            }
        }
        if (!radialNormals)
            geo.computeVertexNormals();
        return geo.index ? geo.toNonIndexed() : geo;
    }
    branchyCone(r, h, teeth, rows) {
        const g = new this.three.ConeGeometry(r, h, teeth * 2, rows), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rad = Math.hypot(x, z);
            if (rad < 1e-4)
                continue;
            const w = Math.max(0, 1 - (y + h / 2) / (h * 0.45)), tooth = 0.5 + 0.5 * Math.cos(Math.atan2(z, x) * teeth);
            const k = 1 + w * (tooth * 0.34 - 0.12);
            p.setXYZ(i, x * k, y - w * tooth * h * 0.14, z * k);
        }
        return g;
    }
    palmGeometries(steps) {
        const bend = [[0, 0, 0], [0.25, 3, 0], [0.8, 6, 0], [1.5, 8.6, 0]].map(p => new this.three.Vector3(p[0], p[1], p[2]));
        const top = bend[3], fronds = [];
        for (let k = 0; k < 13; k++) {
            const ang = k / 13 * Math.PI * 2 + (k % 2) * 0.2, dx = Math.cos(ang), dz = Math.sin(ang), len = 4.3 + (k % 3) * 0.45, lift = 0.7 + (k % 4) * 0.25, pos = [], uv = [], idx = [];
            for (let s = 0; s <= steps; s++) {
                const u = s / steps, w = (steps > 4 ? (s % 2 ? 1.05 : 0.42) : 0.7) * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.05)), 0.7) + 0.04;
                const cx = top.x + dx * len * u, cy = top.y + 0.3 + lift * u - 3.1 * u * u, cz = top.z + dz * len * u;
                pos.push(cx - dz * w, cy - 0.25 * w, cz + dx * w, cx, cy + 0.12, cz, cx + dz * w, cy - 0.25 * w, cz - dx * w);
                uv.push(0, u, 0.5, u, 1, u);
                if (s < steps) {
                    const a = s * 3;
                    idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
                }
            }
            const g = new this.three.BufferGeometry();
            g.setAttribute("position", new this.three.Float32BufferAttribute(pos, 3));
            g.setAttribute("uv", new this.three.Float32BufferAttribute(uv, 2));
            g.setIndex(idx);
            g.computeVertexNormals();
            fronds.push(g);
        }
        return { trunk: new this.three.TubeGeometry(new this.three.CatmullRomCurve3(bend), steps + 2, 0.24, steps > 4 ? 8 : 4), foliage: this.mergeGeometries(fronds) };
    }
    scaleBoxUv(geo, w, h, d, cellU, cellV) {
        const uv = geo.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
        for (let f = 0; f < 6; f++)
            for (let k = 0; k < 4; k++) {
                const i = f * 4 + k;
                uv.setXY(i, uv.getX(i) * dims[f][0] / cellU, uv.getY(i) * dims[f][1] / cellV);
            }
        return geo;
    }
    loftGeometry(H, rings, around, sizeAt, uTiles, vTile) {
        const pos = [], uv = [], idx = [], row = around + 1;
        for (let r = 0; r <= rings; r++) {
            const t = r / rings, s = sizeAt(t), y = t * H, e = 2 / s.n;
            for (let k = 0; k <= around; k++) {
                const th = k / around * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
                pos.push(s.a * Math.sign(c) * Math.pow(Math.abs(c), e), y, s.b * Math.sign(sn) * Math.pow(Math.abs(sn), e));
                uv.push(k / around * uTiles, y / vTile);
            }
        }
        for (let r = 0; r < rings; r++)
            for (let k = 0; k < around; k++) {
                const a = r * row + k, b = a + 1, c = a + row, d = c + 1;
                idx.push(a, c, b, b, c, d);
            }
        const top = pos.length / 3;
        pos.push(0, H, 0);
        uv.push(0, 0);
        for (let k = 0; k < around; k++)
            idx.push(rings * row + k, top, rings * row + k + 1);
        const g = new this.three.BufferGeometry();
        g.setAttribute("position", new this.three.Float32BufferAttribute(pos, 3));
        g.setAttribute("uv", new this.three.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
    }
    hillPoint(o, th, f) {
        const k = 1 + (0.2 * Math.sin(3 * th + o.seed) + 0.11 * Math.sin(7 * th + 2 * o.seed) + 0.05 * Math.sin(17 * th + 3 * o.seed)) * f;
        return [Math.cos(th) * o.r * f * k, o.h * Math.pow(1 - f, o.pow) * (1 + 0.1 * Math.sin(5 * th + o.seed) * f), Math.sin(th) * o.r * f * k];
    }
    hillGeometry(o, rocky) {
        const g = new this.three.SphereGeometry(1, 96, 32, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position, col = [];
        const green = new this.three.Color(rocky ? 0x3E5A38 : 0x2C5230), rock = new this.three.Color(0x9C9A93), tmp = new this.three.Color();
        for (let i = 0; i < p.count; i++) {
            const y = p.getY(i), f = Math.acos(Math.min(1, Math.max(-1, y))) / (Math.PI / 2), th = Math.atan2(p.getZ(i), p.getX(i)), q = this.hillPoint(o, th, f);
            p.setXYZ(i, q[0], q[1], q[2]);
            tmp.copy(green).lerp(rock, rocky ? this.three.MathUtils.smoothstep(q[1] / o.h, 0.55, 0.85) : 0).offsetHSL(0, 0, (this.hash3(i, o.seed, 1) - 0.5) * 0.05);
            col.push(tmp.r, tmp.g, tmp.b);
        }
        g.setAttribute("color", new this.three.Float32BufferAttribute(col, 3));
        g.computeVertexNormals();
        return g;
    }
    meshBuilder() {
        const pos = [], uv = [], idx = [], e1 = new this.three.Vector3(), e2 = new this.three.Vector3();
        const vert = (p, t) => { pos.push(p.x, p.y, p.z); uv.push(t[0], t[1]); return pos.length / 3 - 1; };
        const B = {
            tri: (a, b, c, ta, tb, tc, out) => {
                const n = e1.subVectors(b, a).cross(e2.subVectors(c, a));
                const i = vert(a, ta), j = vert(b, tb), k = vert(c, tc);
                if (n.dot(out) >= 0)
                    idx.push(i, j, k);
                else
                    idx.push(i, k, j);
            },
            quad: (a, b, c, d, ta, tb, tc, td, out) => { B.tri(a, b, c, ta, tb, tc, out); B.tri(a, c, d, ta, tc, td, out); },
            geometry: () => {
                const g = new this.three.BufferGeometry();
                g.setAttribute("position", new this.three.Float32BufferAttribute(pos, 3));
                g.setAttribute("uv", new this.three.Float32BufferAttribute(uv, 2));
                g.setIndex(idx);
                g.computeVertexNormals();
                return g;
            }
        };
        return B;
    }
    sweptBox(w, d, H, rings, offAt, tile, tileV) {
        const B = this.meshBuilder(), V = (x, y, z) => new this.three.Vector3(x, y, z), cs = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], tv = tileV || tile;
        for (let f = 0; f < 4; f++) {
            const c0 = cs[f], c1 = cs[(f + 1) % 4], len = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]), out = V((c0[0] + c1[0]) / 2, 0, (c0[1] + c1[1]) / 2);
            for (let r = 0; r < rings; r++) {
                const t0 = r / rings, t1 = (r + 1) / rings, o0 = offAt(t0), o1 = offAt(t1), y0 = t0 * H, y1 = t1 * H;
                B.quad(V(c0[0] + o0[0], y0, c0[1] + o0[1]), V(c1[0] + o0[0], y0, c1[1] + o0[1]), V(c1[0] + o1[0], y1, c1[1] + o1[1]), V(c0[0] + o1[0], y1, c0[1] + o1[1]), [0, y0 / tv], [len / tile, y0 / tv], [len / tile, y1 / tv], [0, y1 / tv], out);
            }
        }
        const o = offAt(1), top = cs.map(c => V(c[0] + o[0], H, c[1] + o[1]));
        B.quad(top[0], top[1], top[2], top[3], [0, 0], [1, 0], [1, 1], [0, 1], V(0, 1, 0));
        const g = B.geometry();
        for (let f = 0; f < 5; f++)
            g.addGroup(f * rings * 6, f < 4 ? rings * 6 : 6, f);
        return g;
    }
    taperTube(pts, radiusAt, segs, radial) {
        const curve = new this.three.CatmullRomCurve3(pts), fr = curve.computeFrenetFrames(segs, false), pos = [], uv = [], idx = [];
        for (let i = 0; i <= segs; i++) {
            const t = i / segs, p = curve.getPointAt(t), r = radiusAt(t), n = fr.normals[i], b = fr.binormals[i];
            for (let k = 0; k <= radial; k++) {
                const a = k / radial * Math.PI * 2, cs = Math.cos(a) * r, sn = Math.sin(a) * r;
                pos.push(p.x + n.x * cs + b.x * sn, p.y + n.y * cs + b.y * sn, p.z + n.z * cs + b.z * sn);
                uv.push(k / radial, t * 3);
            }
        }
        for (let i = 0; i < segs; i++)
            for (let k = 0; k < radial; k++) {
                const a = i * (radial + 1) + k, c = a + radial + 1;
                idx.push(a, a + 1, c, c, a + 1, c + 1);
            }
        const g = new this.three.BufferGeometry();
        g.setAttribute("position", new this.three.Float32BufferAttribute(pos, 3));
        g.setAttribute("uv", new this.three.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
    }
    sweepPlanar(path, widthAt, thickAt, segs, radial) {
        const pos = [], uv = [], idx = [];
        for (let i = 0; i <= segs; i++) {
            const t = i / segs, p = path(t), q1 = path(Math.min(1, t + 1e-3)), q0 = path(Math.max(0, t - 1e-3));
            let tx = q1[0] - q0[0], ty = q1[1] - q0[1];
            const l = Math.hypot(tx, ty) || 1;
            tx /= l;
            ty /= l;
            const w = widthAt(t), th = thickAt(t);
            for (let k = 0; k <= radial; k++) {
                const a = k / radial * Math.PI * 2, sn = Math.sin(a) * th;
                pos.push(p[0] - ty * sn, p[1] + tx * sn, Math.cos(a) * w);
                uv.push(k / radial, t * 4);
            }
        }
        for (let i = 0; i < segs; i++)
            for (let k = 0; k < radial; k++) {
                const a = i * (radial + 1) + k, c = a + radial + 1;
                idx.push(a, c, a + 1, c, c + 1, a + 1);
            }
        const g = new this.three.BufferGeometry();
        g.setAttribute("position", new this.three.Float32BufferAttribute(pos, 3));
        g.setAttribute("uv", new this.three.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
    }
    chamferShape(w, d, c) {
        const s = new this.three.Shape(), hw = w / 2, hd = d / 2;
        s.moveTo(-hw + c, -hd);
        s.lineTo(hw - c, -hd);
        s.lineTo(hw, -hd + c);
        s.lineTo(hw, hd - c);
        s.lineTo(hw - c, hd);
        s.lineTo(-hw + c, hd);
        s.lineTo(-hw, hd - c);
        s.lineTo(-hw, -hd + c);
        s.closePath();
        return s;
    }
    prism(shape, h) { return new this.three.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2); }
    bocGeometry(s, heights, drop, tile) {
        const B = this.meshBuilder(), V = (x, y, z) => new this.three.Vector3(x, y, z), cs = [[-s, -s], [s, -s], [s, s], [-s, s]];
        heights.forEach((h, k) => {
            const [ax, az] = cs[k], [bx, bz] = cs[(k + 1) % 4], yA = h - drop, cx = (ax + bx) / 3, cz = (az + bz) / 3;
            const wall = (px, pz, py, qx, qz, qy, vt) => B.quad(V(px, 0, pz), V(qx, 0, qz), V(qx, qy, qz), V(px, py, pz), [0, 0], [1, 0], [1, qy / vt], [0, py / vt], V((px + qx) / 2 - cx, 0, (pz + qz) / 2 - cz));
            wall(ax, az, yA, bx, bz, yA, tile);
            wall(0, 0, h, ax, az, yA, tile * 0.707);
            wall(bx, bz, yA, 0, 0, h, tile * 0.707);
            B.tri(V(0, h, 0), V(ax, yA, az), V(bx, yA, bz), [0.5, 1], [0, 0], [1, 0], V(0, 1, 0));
        });
        return B.geometry();
    }
}
