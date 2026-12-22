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
        return tex.cityCanvas(512, 128, (c, w, h) => {
            c.fillStyle = "#F4F6F8";
            c.fillRect(0, 0, w, h);
            [0, 1].forEach(side => { const y = (at) => side ? h - at : at, band = (from, to, color) => { c.fillStyle = color; c.fillRect(0, Math.min(y(from), y(to)), w, Math.abs(to - from)); }; band(0, 6, "#5E676F"); band(18, 23, "#1D4FA3"); band(38, 40, "#1D4FA3"); for (let x = 26; x < w - 26; x += 23) {
                c.fillStyle = "#26313B";
                c.fillRect(x, Math.min(y(26), y(36)), 15, 10);
                c.fillStyle = "rgba(255,226,160,0.85)";
                c.fillRect(x + 1, Math.min(y(27), y(35)), 13, 8);
            } c.fillStyle = "#C7CED4"; [10, w - 20].forEach(x => c.fillRect(x, Math.min(y(8), y(40)), 2, 32)); });
            c.fillStyle = "#E3E7EA";
            c.fillRect(0, h / 2 - 14, w, 28);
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
        const { BODY, CAR_M } = TurboBulletTrain, half = CAR_M / 2 - 0.25, rings = [[-half, 1, 0]], spots = [], uvs = [], index = [], across = BODY.length;
        if (nose)
            for (let k = 0; k <= 9; k++) {
                const t = k / 9;
                rings.push([half - 11 + t * 11, Math.sqrt(Math.max(0.004, 1 - Math.pow(t, 2.1))), t]);
            }
        else
            rings.push([half, 1, 0]);
        rings.forEach(([z, size, t]) => BODY.forEach(([x, y], k) => { spots.push(x * (0.25 + 0.75 * size) * (t > 0.99 ? 0.6 : 1), 0.35 + (y - 0.35) * (t ? Math.pow(size, 1.5) * 0.86 + 0.14 * (1 - t) : 1), z); uvs.push(t > 0.35 ? 0.003 : (z + half) / (half * 2), k / (across - 1)); }));
        for (let r = 0; r < rings.length - 1; r++)
            for (let k = 0; k < across - 1; k++) {
                const a = r * across + k, b = a + across;
                index.push(a, a + 1, b, a + 1, b + 1, b);
            }
        const geometry = new this.three.BufferGeometry();
        geometry.setAttribute("position", new this.three.Float32BufferAttribute(spots, 3));
        geometry.setAttribute("uv", new this.three.Float32BufferAttribute(uvs, 2));
        geometry.setIndex(index);
        geometry.computeVertexNormals();
        return geometry;
    }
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
TurboBulletTrain.BODY = [[-1.6, 0.35], [-1.69, 1.3], [-1.66, 2.5], [-1.38, 3.3], [-0.7, 3.68], [0, 3.76], [0.7, 3.68], [1.38, 3.3], [1.66, 2.5], [1.69, 1.3], [1.6, 0.35]];
