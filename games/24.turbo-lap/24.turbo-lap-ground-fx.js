"use strict";
class TurboGroundTrack {
    constructor() {
        this.fresh = true;
        this.h = 0;
        this.yaw = 0;
        this.wheels = [0, 1].map(() => ({ on: false, x: 0, y: 0, z: 0, alpha: 0, pending: 0 }));
    }
}
class TurboSkidMarks {
    constructor(three) {
        this.next = 0;
        const n = TurboSkidMarks.MAX, geometry = new three.BufferGeometry(), index = new Uint16Array(n * 6);
        for (let k = 0; k < n; k++)
            index.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 1, k * 4 + 3, k * 4 + 2], k * 6);
        this.position = TurboGroundFx.changing(three, n * 4, 3);
        this.color = TurboGroundFx.changing(three, n * 4, 4);
        geometry.setAttribute("position", this.position);
        geometry.setAttribute("color", this.color);
        geometry.setIndex(new three.BufferAttribute(index, 1));
        this.mesh = new three.Mesh(geometry, new three.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: three.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = -1;
    }
    add(from, x, y, z, alpha, tint) {
        const dx = x - from.x, dz = z - from.z, length = Math.hypot(dx, dz) || 1, half = TurboSkidMarks.WIDTH / 2, px = -dz / length * half, pz = dx / length * half, k = this.next;
        this.next = (k + 1) % TurboSkidMarks.MAX;
        this.position.array.set([from.x + px, from.y, from.z + pz, from.x - px, from.y, from.z - pz, x + px, y, z + pz, x - px, y, z - pz], k * 12);
        const { r, g, b } = tint;
        this.color.array.set([r, g, b, from.alpha, r, g, b, from.alpha, r, g, b, alpha, r, g, b, alpha], k * 16);
        this.position.addUpdateRange(k * 12, 12);
        this.color.addUpdateRange(k * 16, 16);
        this.position.needsUpdate = this.color.needsUpdate = true;
    }
    clear() { this.color.array.fill(0); this.color.clearUpdateRanges(); this.color.needsUpdate = true; this.next = 0; }
}
TurboSkidMarks.MAX = 1600;
TurboSkidMarks.WIDTH = 0.26;
class TurboPuffs {
    constructor(three) {
        this.velocity = new Float32Array(TurboPuffs.MAX * 3);
        this.age = new Float32Array(TurboPuffs.MAX);
        this.life = new Float32Array(TurboPuffs.MAX);
        this.from = new Float32Array(TurboPuffs.MAX);
        this.to = new Float32Array(TurboPuffs.MAX);
        this.startAlpha = new Float32Array(TurboPuffs.MAX);
        this.gravity = new Float32Array(TurboPuffs.MAX);
        this.drag = new Float32Array(TurboPuffs.MAX);
        this.next = 0;
        this.live = 0;
        const n = TurboPuffs.MAX, geometry = new three.BufferGeometry();
        this.position = TurboGroundFx.changing(three, n, 3);
        this.color = TurboGroundFx.changing(three, n, 3);
        this.size = TurboGroundFx.changing(three, n, 1);
        this.alpha = TurboGroundFx.changing(three, n, 1);
        geometry.setAttribute("position", this.position);
        geometry.setAttribute("aColor", this.color);
        geometry.setAttribute("aSize", this.size);
        geometry.setAttribute("aAlpha", this.alpha);
        this.material = new three.ShaderMaterial({ uniforms: { uScale: { value: 1 } }, transparent: true, depthWrite: false, vertexShader: TurboPuffs.VERTEX, fragmentShader: TurboPuffs.FRAGMENT });
        this.points = new three.Points(geometry, this.material);
        this.points.frustumCulled = false;
    }
    set pixelScale(value) { this.material.uniforms.uScale.value = value; }
    emit(puff) {
        const k = this.next;
        this.next = (k + 1) % TurboPuffs.MAX;
        this.position.array.set([puff.x, puff.y, puff.z], k * 3);
        this.velocity.set([puff.vx, puff.vy, puff.vz], k * 3);
        this.color.array.set([puff.tint.r, puff.tint.g, puff.tint.b], k * 3);
        this.age[k] = 0;
        this.life[k] = puff.life;
        this.from[k] = puff.from;
        this.to[k] = puff.to;
        this.startAlpha[k] = puff.alpha;
        this.gravity[k] = puff.gravity;
        this.drag[k] = puff.drag;
        this.color.needsUpdate = true;
        this.live = TurboPuffs.MAX;
    }
    step(dt) {
        if (!this.live)
            return;
        const position = this.position.array, size = this.size.array, alpha = this.alpha.array, velocity = this.velocity;
        let live = 0;
        for (let k = 0; k < TurboPuffs.MAX; k++) {
            if (this.age[k] >= this.life[k]) {
                alpha[k] = 0;
                continue;
            }
            live++;
            this.age[k] += dt;
            const t = Math.min(1, this.age[k] / this.life[k]), keep = Math.exp(-this.drag[k] * dt), j = k * 3;
            velocity[j] *= keep;
            velocity[j + 2] *= keep;
            velocity[j + 1] = velocity[j + 1] * keep + this.gravity[k] * dt;
            position[j] += velocity[j] * dt;
            position[j + 1] += velocity[j + 1] * dt;
            position[j + 2] += velocity[j + 2] * dt;
            size[k] = this.from[k] + (this.to[k] - this.from[k]) * Math.sqrt(t);
            alpha[k] = this.startAlpha[k] * (1 - t);
        }
        this.live = live;
        this.position.needsUpdate = this.size.needsUpdate = this.alpha.needsUpdate = true;
    }
    clear() { this.age.fill(0); this.life.fill(0); this.alpha.array.fill(0); this.alpha.needsUpdate = true; this.live = 0; }
}
TurboPuffs.MAX = 260;
TurboPuffs.VERTEX = `attribute vec3 aColor; attribute float aSize; attribute float aAlpha; uniform float uScale; varying vec3 vColor; varying float vAlpha;
void main() { vColor = aColor; vAlpha = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = aAlpha > 0.0 ? min(256.0, aSize * uScale / max(0.5, -mv.z)) : 0.0; }`;
TurboPuffs.FRAGMENT = `varying vec3 vColor; varying float vAlpha;
void main() { vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vColor, vAlpha * (1.0 - r) * (1.0 - r));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
class TurboGroundFx {
    constructor(three, scene, camera, rearWheels) {
        this.camera = camera;
        this.rearWheels = rearWheels;
        this.on = true;
        this.tracks = new Map();
        this.skids = new TurboSkidMarks(three);
        this.puffs = new TurboPuffs(three);
        this.tint = { rubber: new three.Color(0x141414), dirt: new three.Color(0x5A4630), smoke: new three.Color(0xD8D8D2), dust: new three.Color(0xB39A70), spark: new three.Color(0xFFC46A) };
        scene.add(this.skids.mesh);
        scene.add(this.puffs.points);
    }
    static changing(three, count, size) {
        const attribute = new three.BufferAttribute(new Float32Array(count * size), size);
        attribute.setUsage(three.DynamicDrawUsage);
        return attribute;
    }
    static between(from, to) { return from + Math.random() * (to - from); }
    turnOff() { this.on = false; this.skids.mesh.visible = this.puffs.points.visible = false; this.clear(); }
    clear() { this.skids.clear(); this.puffs.clear(); this.tracks.clear(); }
    restart(id) { this.tracks.delete(id); }
    step(dt, screenHeight) {
        if (!this.on)
            return;
        this.puffs.pixelScale = screenHeight / (2 * Math.tan(this.camera.fov * Math.PI / 360));
        this.puffs.step(dt);
    }
    sparks(x, y, z, nx, nz, count) {
        if (!this.on)
            return;
        for (let i = 0; i < count; i++) {
            const speed = TurboGroundFx.between(3, 9), angle = TurboGroundFx.between(-1.2, 1.2), c = Math.cos(angle), s = Math.sin(angle);
            this.puffs.emit({ x, y, z, vx: (nx * c - nz * s) * speed, vy: TurboGroundFx.between(1.5, 5), vz: (nz * c + nx * s) * speed, tint: this.tint.spark, from: 0.16, to: 0.1, alpha: 1, life: TurboGroundFx.between(0.2, 0.45), gravity: -12, drag: 0.6 });
        }
    }
    roll(id, car, dt) {
        if (!this.on || dt <= 0)
            return;
        const track = this.trackOf(id);
        if (track.fresh) {
            track.fresh = false;
            track.h = car.h;
            return;
        }
        const skid = this.skidAmount(track, car, dt), speed = Math.abs(car.v), dust = car.off && speed > 4 ? Math.min(1, speed / 20) : 0;
        const near = (this.camera.position.x - car.x) ** 2 + (this.camera.position.z - car.z) ** 2 < TurboGroundFx.NEAR_M ** 2, c = Math.cos(car.h), s = Math.sin(car.h);
        this.rearWheels().forEach(([lx, lz], i) => {
            const x = car.x + lx * c + lz * s, z = car.z - lx * s + lz * c, y = car.y - lz * Math.sin(car.pitch) + TurboGroundFx.LIFT;
            this.mark(track.wheels[i], x, y, z, Math.max(skid, dust * 0.7), dust);
            if (near)
                this.smoke(track.wheels[i], x, y, z, -s * car.v + car.kx, -c * car.v + car.kz, skid, dust, dt);
        });
    }
    trackOf(id) {
        let track = this.tracks.get(id);
        if (!track) {
            track = new TurboGroundTrack();
            this.tracks.set(id, track);
        }
        return track;
    }
    skidAmount(track, car, dt) {
        const yaw = Math.max(-4, Math.min(4, TurboDriveRules.wrapAngle(car.h - track.h) / dt)), speed = Math.abs(car.v);
        track.h = car.h;
        track.yaw += (yaw - track.yaw) * Math.min(1, dt * 10);
        const turning = Math.max(0, Math.min(1, (Math.abs(track.yaw) * speed - 28) / 25));
        return Math.max(turning, car.braking && speed > 14 ? 0.55 : 0, Math.min(1, (Math.hypot(car.kx, car.kz) - 1.5) / 4), Math.min(1, (Math.abs(car.spin) - 0.5) / 1.2));
    }
    mark(wheel, x, y, z, amount, dust) {
        if (amount <= 0.08) {
            wheel.on = false;
            return;
        }
        const moved = wheel.on ? Math.hypot(x - wheel.x, z - wheel.z) : 0, alpha = amount * (dust ? 0.35 : 0.5);
        if (!wheel.on || moved > 4) {
            Object.assign(wheel, { on: true, x, y, z, alpha: 0 });
            return;
        }
        if (moved < TurboGroundFx.SKID_STEP)
            return;
        this.skids.add(wheel, x, y, z, alpha, dust ? this.tint.dirt : this.tint.rubber);
        Object.assign(wheel, { x, y, z, alpha });
    }
    smoke(wheel, x, y, z, vx, vz, skid, dust, dt) {
        const rate = dust ? 22 * dust : skid > 0.25 ? 26 * skid : 0, r = TurboGroundFx.between;
        wheel.pending = rate ? wheel.pending + rate * dt : 0;
        while (wheel.pending >= 1) {
            wheel.pending--;
            if (dust)
                this.puffs.emit({ x: x + r(-0.2, 0.2), y: y + 0.1, z: z + r(-0.2, 0.2), vx: vx * 0.15 + r(-0.8, 0.8), vy: r(0.4, 1.2), vz: vz * 0.15 + r(-0.8, 0.8), tint: this.tint.dust, from: 0.5, to: 2.2, alpha: 0.35, life: r(0.8, 1.2), gravity: -0.5, drag: 1.8 });
            else
                this.puffs.emit({ x: x + r(-0.15, 0.15), y: y + 0.12, z: z + r(-0.15, 0.15), vx: vx * 0.15 + r(-0.6, 0.6), vy: r(0.5, 1.0), vz: vz * 0.15 + r(-0.6, 0.6), tint: this.tint.smoke, from: 0.6, to: 2.8 * (0.6 + 0.4 * skid), alpha: 0.1 + 0.3 * skid, life: r(1.0, 1.5), gravity: 0.2, drag: 1.8 });
        }
    }
}
TurboGroundFx.SKID_STEP = 0.3;
TurboGroundFx.LIFT = 0.08;
TurboGroundFx.NEAR_M = 160;
