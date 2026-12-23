"use strict";
class TurboGreatWallPictures {
    constructor(tex) {
        this.tex = tex;
    }
    paving() { return this.bricks(8, 16, ["#8F887C", "#9A9285", "#857E73", "#A39B8C", "#7E786E", "#948B7A"], "#5F5A51"); }
    face() { return this.bricks(5, 14, ["#938A7B", "#9F9584", "#877E70", "#A89D8A", "#7D756A"], "#BDB3A0"); }
    bricks(columns, rows, colors, joint) {
        return this.tex.cityCanvas(512, 512, (c, w, h) => {
            const wide = w / columns, tall = h / rows;
            c.fillStyle = joint;
            c.fillRect(0, 0, w, h);
            for (let row = 0; row < rows; row++)
                for (let column = -1; column < columns; column++) {
                    const x = (column + row % 2 / 2) * wide, shade = colors[(row * 7 + ((column + columns) % columns) * 5 + (row * column) % 3 + colors.length) % colors.length];
                    c.fillStyle = shade;
                    c.fillRect(x + 1.5, row * tall + 1.5, wide - 3, tall - 3);
                    c.fillStyle = "rgba(255,246,226,0.13)";
                    c.fillRect(x + 1.5, row * tall + 1.5, wide - 3, 2);
                    c.fillStyle = "rgba(30,24,18,0.16)";
                    c.fillRect(x + 1.5, (row + 1) * tall - 4, wide - 3, 2.5);
                }
            for (let k = 0; k < 420; k++) {
                c.fillStyle = k % 2 ? "rgba(40,34,26,0.10)" : "rgba(255,250,236,0.09)";
                c.beginPath();
                c.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 7, 0, 7);
                c.fill();
            }
        });
    }
}
class TurboGreatWall {
    constructor(three, shapes, mergeGeometries) {
        this.three = three;
        this.shapes = shapes;
        this.mergeGeometries = mergeGeometries;
    }
    battlement(edge) {
        const { PARAPET, MERLON } = TurboGreatWall, parts = [];
        let walked = 0, next = MERLON.every / 2;
        for (let k = 1; k < edge.length; k++) {
            const a = edge[k - 1], b = edge[k], long = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(b.x - a.x, b.z - a.z);
            if (long < 0.05 || long > 30)
                continue;
            parts.push(this.sheared(PARAPET.thick, PARAPET.tall, long + 0.25, a, b));
            for (; next < walked + long; next += MERLON.every) {
                const t = (next - walked) / long;
                parts.push(this.block(PARAPET.thick, MERLON.tall, MERLON.wide).translate(0, MERLON.tall / 2, 0).rotateY(yaw).translate(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + PARAPET.tall, a.z + (b.z - a.z) * t));
            }
            walked += long;
        }
        return parts;
    }
    tower(point, riseAt) {
        const { side: jamb, deep, tall, spring, rise } = TurboGreatWall.TOWER, gate = point.lim + TurboCourseLine.WALL_GAP_M + 0.3, half = gate + jamb, shape = new this.three.Shape(), hole = new this.three.Path(), parts = [], sides = 16;
        shape.moveTo(-half, -9);
        shape.lineTo(half, -9);
        shape.lineTo(half, tall);
        shape.lineTo(-half, tall);
        shape.closePath();
        hole.moveTo(gate, -0.4);
        for (let k = 0; k <= sides; k++) {
            const angle = Math.PI * k / sides;
            hole.lineTo(Math.cos(angle) * gate, spring + Math.sin(angle) * rise);
        }
        hole.lineTo(-gate, -0.4);
        hole.closePath();
        shape.holes.push(hole);
        const body = new this.three.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false }).translate(0, 0, -deep / 2), uv = body.attributes.uv;
        for (let k = 0; k < uv.count; k++)
            uv.setXY(k, uv.getX(k) / TurboGreatWall.BRICK_M, uv.getY(k) / TurboGreatWall.BRICK_M);
        this.layOnSlope(body, riseAt);
        parts.push(body);
        [1, -1].forEach(side => {
            for (let x = -half + 1; x <= half - 0.9; x += 2.92)
                parts.push(this.block(1.8, 2, 0.6).translate(x, tall + 1, side * (deep / 2 - 0.3)));
            for (let z = -deep / 2 + 2; z < deep / 2 - 1; z += 3)
                parts.push(this.block(0.6, 2, 1.8).translate(side * (half - 0.3), tall + 1, z));
        });
        parts.push(this.block(half * 1.15, 5, deep * 0.62).translate(0, tall + 2.5, 0));
        const whole = this.mergeGeometries(parts.map(part => part.index ? part.toNonIndexed() : part));
        return whole.rotateY(Math.atan2(-point.n.z, point.n.x)).translate(point.p.x, point.p.y, point.p.z);
    }
    layOnSlope(body, riseAt) {
        const spots = body.attributes.position;
        for (let k = 0; k < spots.count; k++)
            if (spots.getY(k) < 0)
                spots.setY(k, spots.getY(k) + riseAt(spots.getZ(k)));
    }
    block(w, h, d) { return this.shapes.scaleBoxUv(new this.three.BoxGeometry(w, h, d), w, h, d, TurboGreatWall.BRICK_M, TurboGreatWall.BRICK_M); }
    sheared(w, h, long, a, b) {
        const box = this.block(w, h, long), spots = box.attributes.position, slope = (b.y - a.y) / long;
        for (let k = 0; k < spots.count; k++)
            spots.setY(k, spots.getY(k) + spots.getZ(k) * slope);
        return box.translate(0, h / 2, 0).rotateY(Math.atan2(b.x - a.x, b.z - a.z)).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    }
}
TurboGreatWall.PARAPET = { tall: 1.15, thick: 0.55 };
TurboGreatWall.MERLON = { every: 2.7, wide: 1.75, tall: 0.95 };
TurboGreatWall.BRICK_M = 2.6;
TurboGreatWall.TOWER = { side: 5.9, deep: 13, tall: 14.5, spring: 5, rise: 5.4 };
