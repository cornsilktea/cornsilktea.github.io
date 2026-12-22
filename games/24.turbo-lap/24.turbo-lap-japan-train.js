"use strict";
class TurboBulletTrain {
    constructor(three, model, paint, groundAt) {
        this.three = three;
        this.model = model;
        this.groundAt = groundAt;
        const curve = new three.CatmullRomCurve3(TurboBulletTrain.ROUTE.map(([x, z]) => new three.Vector3(x, TurboBulletTrain.RAIL_Y, z)));
        this.spots = curve.getSpacedPoints(TurboBulletTrain.SMOOTH);
        this.long = curve.getLength();
        this.seat = new three.Object3D();
        this.noses = new three.InstancedMesh(this.car(true), paint, TurboBulletTrain.TRAINS * 2);
        this.middles = new three.InstancedMesh(this.car(false), paint, TurboBulletTrain.TRAINS * (TurboBulletTrain.CARS - 2));
        [this.noses, this.middles].forEach(mesh => { mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(three.DynamicDrawUsage); });
        this.run(0);
    }
    static picture(tex) {
        return tex.scaledCanvas(1024, 512, 0.75, (c, w, h) => {
            const half = h / 2, shell = (top) => { const body = c.createLinearGradient(0, top, 0, top + half); [[0, "#30363C"], [0.055, "#30363C"], [0.06, "#C8CED4"], [0.3, "#F7F9FB"], [0.5, "#D5DADF"], [0.7, "#F7F9FB"], [0.94, "#C8CED4"], [0.945, "#30363C"], [1, "#30363C"]].forEach(([at, color]) => body.addColorStop(at, color)); c.fillStyle = body; c.fillRect(0, top, w, half); };
            const mirrored = (top, draw) => [0, 1].forEach(side => { c.save(); c.translate(0, side ? top + half : top); c.scale(1, side ? -1 : 1); draw(); c.restore(); });
            shell(0);
            shell(half);
            mirrored(0, () => {
                c.fillStyle = "#1B4FA8";
                c.fillRect(0, 27, w, 8);
                c.fillRect(0, 38, w, 2);
                c.fillStyle = "#1A222B";
                c.fillRect(62, 44, w - 124, 20);
                for (let x = 74; x < w - 90; x += 44) {
                    const light = c.createLinearGradient(0, 44, 0, 64);
                    light.addColorStop(0, "#FFE3A6");
                    light.addColorStop(1, "#FFC97A");
                    c.fillStyle = light;
                    c.fillRect(x, 47, 32, 14);
                }
                [24, w - 52].forEach(x => { c.fillStyle = "#9AA4AD"; c.fillRect(x, 15, 28, 53); c.fillStyle = "#E9EDF0"; c.fillRect(x + 2, 17, 24, 49); c.fillStyle = "#1A222B"; c.fillRect(x + 7, 45, 14, 16); });
                c.fillStyle = "rgba(60,70,80,0.35)";
                for (let x = 128; x < w; x += 128)
                    c.fillRect(x, 16, 1.5, 240);
            });
            mirrored(half, () => { c.fillStyle = "#1B4FA8"; c.beginPath(); c.moveTo(0, 27); c.lineTo(620, 27); c.quadraticCurveTo(860, 27, 980, 20); c.lineTo(980, 23); c.quadraticCurveTo(820, 34, 620, 35); c.lineTo(0, 35); c.fill(); c.fillStyle = "#10161D"; c.beginPath(); c.moveTo(60, 46); c.lineTo(190, 46); c.lineTo(210, 60); c.lineTo(60, 63); c.fill(); c.fillStyle = "#FFF4CC"; c.beginPath(); c.ellipse(760, 60, 44, 7, -0.08, 0, 7); c.fill(); c.strokeStyle = "#4B565F"; c.lineWidth = 3; c.stroke(); });
            c.fillStyle = "#0E141B";
            c.beginPath();
            c.moveTo(300, half + 100);
            c.lineTo(430, half + 108);
            c.quadraticCurveTo(470, half * 1.5, 430, h - 108);
            c.lineTo(300, h - 100);
            c.quadraticCurveTo(272, half * 1.5, 300, half + 100);
            c.fill();
            c.fillStyle = "rgba(170,205,235,0.4)";
            c.fillRect(330, half + 112, 40, 14);
        });
    }
    addTo(group, painted) {
        group.add(this.noses, this.middles);
        this.viaduct().forEach(geometry => { const mesh = new this.three.Mesh(geometry, painted); mesh.receiveShadow = true; group.add(mesh); });
    }
    run(seconds) {
        const { TRAINS, CARS, CAR_M, SPEED } = TurboBulletTrain, lap = this.long + CARS * CAR_M;
        for (let train = 0; train < TRAINS; train++) {
            const head = (seconds * SPEED + train * lap / TRAINS) % lap;
            for (let car = 0; car < CARS; car++) {
                const mesh = car === 0 || car === CARS - 1 ? this.noses : this.middles, slot = car === 0 ? train * 2 : car === CARS - 1 ? train * 2 + 1 : train * (CARS - 2) + car - 1, center = head - car * CAR_M - CAR_M / 2;
                this.place(center, car === CARS - 1);
                mesh.setMatrixAt(slot, this.seat.matrix);
            }
        }
        this.noses.instanceMatrix.needsUpdate = true;
        this.middles.instanceMatrix.needsUpdate = true;
    }
    place(at, backwards) {
        const inside = at > 4 && at < this.long - 4, here = this.at(at), ahead = this.at(at + 3);
        this.seat.position.copy(here);
        this.seat.position.y += 0.5;
        this.seat.scale.setScalar(inside ? 1 : 0.001);
        this.seat.rotation.y = Math.atan2(ahead.x - here.x, ahead.z - here.z) + (backwards ? Math.PI : 0);
        this.seat.updateMatrix();
    }
    at(distance) {
        const u = Math.max(0, Math.min(TurboBulletTrain.SMOOTH - 0.001, distance / this.long * TurboBulletTrain.SMOOTH)), k = Math.floor(u);
        return this.spots[k].clone().lerp(this.spots[k + 1], u - k);
    }
    car(nose) {
        const { BODY, CAR_M, GROW, NOSE_M } = TurboBulletTrain, half = CAR_M / 2 - 0.3, spots = [], uvs = [], index = [], across = BODY.length, front = nose ? half - NOSE_M : half;
        const reach = [0];
        BODY.slice(1).forEach(([x, y], k) => reach.push(reach[k] + Math.hypot(x - BODY[k][0], y - BODY[k][1])));
        const around = reach.map(length => length / reach[across - 1]);
        const ring = (z, wide, tall, u, lane) => BODY.forEach(([x, y], k) => { spots.push(x * wide * GROW, 0.35 + (y - 0.35) * tall * GROW, z); uvs.push(u, lane + (1 - around[k]) * 0.5); });
        const skin = (first, rows) => { for (let r = 0; r < rows - 1; r++)
            for (let k = 0; k < across - 1; k++) {
                const a = first + r * across + k, b = a + across;
                index.push(a, b, a + 1, a + 1, b, b + 1);
            } };
        ring(-half, 1, 1, 0, 0.5);
        ring(front, 1, 1, 1, 0.5);
        skin(0, 2);
        if (nose) {
            const first = spots.length / 3, rows = 13;
            for (let k = 0; k < rows; k++) {
                const t = k / (rows - 1), dip = Math.max(0, (t - 0.12) / 0.88);
                ring(front + t * NOSE_M, Math.max(0.05, 1 - 0.42 * t ** 2.4 - 0.5 * t ** 14), Math.max(0.05, 1 - 0.74 * Math.pow(dip, 1.15) - 0.1 * t ** 14), t, 0);
            }
            skin(first, rows);
        }
        this.crate(spots, uvs, index, [3.1 * GROW, 0.5, half + front - 1], [0, 0.05, (front - half) / 2]);
        [-half + 4.2, front - 3.4].forEach(z => this.crate(spots, uvs, index, [2.7, 0.75, 3.4], [0, -0.35, z]));
        this.crate(spots, uvs, index, [2.7 * GROW, 2.7 * GROW, 0.7], [0, 0.6, -half - 0.2]);
        if (!nose)
            this.crate(spots, uvs, index, [2.7 * GROW, 2.7 * GROW, 0.7], [0, 0.6, half + 0.2]);
        if (!nose) {
            this.crate(spots, uvs, index, [1.7, 0.45, 4], [0, 4.2, -5]);
            this.crate(spots, uvs, index, [1.5, 0.1, 0.12], [0, 5.35, -5]);
            this.crate(spots, uvs, index, [0.1, 0.9, 0.1], [0, 4.5, -5]);
        }
        const geometry = new this.three.BufferGeometry();
        geometry.setAttribute("position", new this.three.Float32BufferAttribute(spots, 3));
        geometry.setAttribute("uv", new this.three.Float32BufferAttribute(uvs, 2));
        geometry.setIndex(index);
        geometry.computeVertexNormals();
        return geometry;
    }
    crate(spots, uvs, index, [w, h, d], [x, y, z]) { const box = new this.three.BoxGeometry(w, h, d).translate(x, y + h / 2, z), first = spots.length / 3; spots.push(...box.attributes.position.array); for (let k = 0; k < box.attributes.position.count; k++)
        uvs.push(0.5, 0.995); index.push(...Array.from(box.index.array, k => k + first)); }
    viaduct() {
        const m = this.model, y = TurboBulletTrain.RAIL_Y, parts = [], spans = Math.floor(this.long / TurboBulletTrain.PIER_M), concrete = 0xB9B6AE;
        for (let k = 0; k < spans; k++) {
            const a = this.at(k * TurboBulletTrain.PIER_M), b = this.at((k + 1) * TurboBulletTrain.PIER_M), long = a.distanceTo(b), floor = Math.max(-6, this.groundAt(a.x, a.z) - 1);
            m.box(5.6, 1, long + 0.2, 0, -1.1, 0, concrete);
            m.box(3, 1.2, long, 0, -2.2, 0, 0xA3A098);
            [-1, 1].forEach(side => m.box(0.25, 1.1, long + 0.2, side * 2.75, -0.2, 0, 0xCFCCC4));
            [-0.72, 0.72].forEach(x => m.box(0.12, 0.16, long, x, -0.05, 0, 0x5B5D60));
            if (floor < y - 3) {
                m.box(2.2, y - floor - 2, 1.9, 0, floor - y, -long / 2, concrete);
                m.box(5, 1, 2.4, 0, -3, -long / 2, concrete);
            }
            if (k % 2 === 0) {
                m.box(0.2, 7, 0.2, 2.6, 0, -long / 2, 0x8F959A);
                m.box(3, 0.14, 0.14, 1.2, 6.2, -long / 2, 0x8F959A);
            }
            m.box(0.05, 0.05, long, 0, 5.6, 0, 0x33373B);
            m.box(0.05, 0.05, long, 0, 6.3, 0, 0x33373B);
            parts.push(m.take(new this.three.Matrix4().makeRotationY(Math.atan2(b.x - a.x, b.z - a.z)).setPosition((a.x + b.x) / 2, y, (a.z + b.z) / 2)));
        }
        return parts;
    }
    portal() {
        const m = this.model, end = this.at(this.long - 62), next = this.at(this.long - 58);
        m.box(17, 14, 2, 0, -5, 0, 0x9A978F);
        m.box(9, 8.6, 2.3, 0, -1, 0, 0x0B0C0F);
        m.box(18, 1, 2.6, 0, 9, 0, 0xB5B2A9);
        return m.take(new this.three.Matrix4().makeRotationY(Math.atan2(next.x - end.x, next.z - end.z)).setPosition(end.x, TurboBulletTrain.RAIL_Y, end.z));
    }
}
TurboBulletTrain.ROUTE = [[1420, 262], [1100, 236], [800, 208], [500, 172], [250, 137], [60, 108], [-60, 80], [-200, 69], [-330, 71], [-440, 88], [-520, 108]];
TurboBulletTrain.RAIL_Y = 13;
TurboBulletTrain.CARS = 8;
TurboBulletTrain.CAR_M = 25;
TurboBulletTrain.TRAINS = 3;
TurboBulletTrain.SPEED = 68;
TurboBulletTrain.PIER_M = 26;
TurboBulletTrain.SMOOTH = 260;
TurboBulletTrain.GROW = 1.16;
TurboBulletTrain.NOSE_M = 12;
TurboBulletTrain.BODY = [[-1.6, 0.35], [-1.69, 1.3], [-1.66, 2.5], [-1.38, 3.3], [-0.7, 3.68], [0, 3.76], [0.7, 3.68], [1.38, 3.3], [1.66, 2.5], [1.69, 1.3], [1.6, 0.35]];
