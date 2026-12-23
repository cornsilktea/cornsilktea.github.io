"use strict";
class TurboUnderLight {
    constructor(three) {
        this.three = three;
        this.materials = new Map();
        this.night = false;
        this.geometry = new three.PlaneGeometry(TurboUnderLight.WIDTH_M, TurboUnderLight.LENGTH_M);
        this.texture = this.paintSpread();
    }
    setNight(on) {
        this.night = on;
        this.materials.forEach(material => { material.visible = on; });
    }
    make() {
        const mesh = new this.three.Mesh(this.geometry, this.colored(TurboUnderLight.PLAIN));
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = TurboUnderLight.HEIGHT_M;
        mesh.visible = false;
        return mesh;
    }
    turnOn(mesh, color) {
        mesh.visible = true;
        mesh.material = this.colored(color);
    }
    colored(color) {
        let material = this.materials.get(color);
        if (!material) {
            material = new this.three.MeshBasicMaterial({ map: this.texture, color, transparent: true, opacity: TurboUnderLight.OPACITY, depthWrite: false, fog: false, toneMapped: false, blending: this.three.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
            material.visible = this.night;
            this.materials.set(color, material);
        }
        return material;
    }
    paintSpread() {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 128;
        const context = canvas.getContext("2d"), spread = context.createRadialGradient(64, 64, 10, 64, 64, 64);
        [[0, 0.9], [0.6, 0.45], [1, 0]].forEach(([at, alpha]) => spread.addColorStop(at, "rgba(255,255,255," + alpha + ")"));
        context.fillStyle = spread;
        context.fillRect(0, 0, 128, 128);
        return new this.three.CanvasTexture(canvas);
    }
}
TurboUnderLight.WIDTH_M = 4.6;
TurboUnderLight.LENGTH_M = 8;
TurboUnderLight.HEIGHT_M = 0.17;
TurboUnderLight.OPACITY = 0.6;
TurboUnderLight.PLAIN = "#7391BC";
class TurboCarLight {
    constructor() {
        this.night = false;
        this.paints = [];
        this.lamps = [];
    }
    addPaint(material, color) {
        const { below, glowColor, glow } = TurboCarLight.DARK_PAINT, dark = Math.max(color >> 16 & 255, color >> 8 & 255, color & 255) / 255 < below;
        this.paints.push(dark ? { material, color: glowColor, glow } : { material, color, glow: TurboCarLight.NIGHT.paintGlow });
        this.apply();
    }
    addDarkPart(material) {
        if (this.paints.some(paint => paint.material === material))
            return;
        this.paints.push({ material, color: TurboCarLight.DARK_PAINT.glowColor, glow: TurboCarLight.DARK_PARTS.glow });
        this.apply();
    }
    addLamp(material, night) {
        if (this.lamps.some(lamp => lamp.material === material))
            return;
        this.lamps.push({ material, day: material.emissiveIntensity, night });
        this.apply();
    }
    setNight(on) {
        this.night = on;
        this.apply();
    }
    apply() {
        this.paints.forEach(({ material, color, glow }) => {
            material.emissive.setHex(color);
            material.emissiveIntensity = this.night ? glow : 0;
        });
        this.lamps.forEach(lamp => { lamp.material.emissiveIntensity = this.night ? lamp.night : lamp.day; });
    }
}
TurboCarLight.NIGHT = { paintGlow: 0.16, brake: 9, head: 2 };
TurboCarLight.DARK_PAINT = { below: 0.25, glowColor: 0x7C8AA0, glow: 0.13 };
TurboCarLight.DARK_PARTS = { names: /^(Detail|Carbon|material$|body2$)|Carbon1|Coloured/, glow: 0.07 };
class TurboCarModel {
    constructor(three, key, file, light, groundShade) {
        this.three = three;
        this.key = key;
        this.file = file;
        this.light = light;
        this.groundShade = groundShade;
        this.state = "idle";
        this.wheelRadius = 0.4;
        this.template = null;
        this.painted = new Map();
    }
    get ready() { return this.template !== null; }
    get settled() { return this.ready || this.state === "failed"; }
    adopt(root) {
        const near = root.getObjectByName("near");
        if (!near || !near.parent)
            throw new Error("자동차 단계 모델 없음: " + this.file);
        const template = near.parent;
        this.wheelRadius = Number(template.userData.wheelRadius) || this.wheelRadius;
        template.traverse(object => { if (object instanceof this.three.Mesh)
            this.prepare(object); });
        const shadow = template.getObjectByName("shadow");
        if (shadow)
            shadow.traverse(object => { if (object instanceof this.three.Mesh)
                this.prepareShadow(object); });
        template.add(this.groundShade.clone());
        this.template = template;
        this.state = "ready";
    }
    rearWheelSpots(scale) {
        if (!this.template)
            return null;
        const spots = ["RearL", "RearR"].map(wheel => this.template.getObjectByName("near_pivot" + wheel));
        return spots.every(Boolean) ? spots.map(spot => [spot.position.x * scale, spot.position.z * scale]) : null;
    }
    copy(color) {
        const copy = this.template.clone(true);
        copy.traverse(object => {
            if (object instanceof this.three.Mesh && object.material.name === "Body Paint")
                object.material = this.paint(object.material, color);
        });
        return copy;
    }
    wheelsOf(copy) {
        const wheels = [];
        TurboCarModel.SPINNING.forEach(detail => TurboCarModel.WHEELS.forEach(wheel => {
            const pivot = copy.getObjectByName(detail + "_pivot" + wheel), spin = copy.getObjectByName(detail + "_spin" + wheel);
            if (pivot && spin)
                wheels.push({ g: pivot, spin, front: wheel.startsWith("Front") });
        }));
        return wheels;
    }
    paint(source, color) {
        const key = source.uuid + ":" + color;
        let material = this.painted.get(key);
        if (!material) {
            const copy = source.clone();
            copy.color.setHex(color);
            this.light.addPaint(copy, color);
            this.painted.set(key, material = copy);
        }
        return material;
    }
    prepare(mesh) {
        const material = mesh.material;
        mesh.castShadow = false;
        if (material.transmission > 0) {
            const glass = material.clone();
            Object.assign(glass, { transmission: 0, transparent: true, opacity: TurboCarModel.GLASS_OPACITY, depthWrite: false, roughness: 0.05, forceSinglePass: true });
            glass.color.setRGB(0.05, 0.07, 0.09);
            mesh.material = glass;
        }
        else if (material.transparent)
            material.forceSinglePass = true;
        if (TurboCarLight.DARK_PARTS.names.test(material.name))
            this.light.addDarkPart(material);
        if (material.name === "Brakelight")
            this.light.addLamp(material, TurboCarLight.NIGHT.brake);
        if (material.name === "Headlight")
            this.light.addLamp(material, TurboCarLight.NIGHT.head);
    }
    prepareShadow(mesh) {
        mesh.material = new this.three.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: this.three.DoubleSide });
        mesh.castShadow = true;
    }
}
TurboCarModel.WHEELS = ["FrontL", "FrontR", "RearL", "RearR"];
TurboCarModel.DETAILS = ["near", "mid", "far"];
TurboCarModel.SPINNING = ["near", "mid"];
TurboCarModel.GLASS_OPACITY = 0.45;
class TurboCarView {
    constructor(object, underLight) {
        this.object = object;
        this.underLight = underLight;
        this.levels = new Map();
        this.shown = null;
        TurboCarModel.DETAILS.forEach(detail => { const level = object.getObjectByName(detail); if (level)
            this.levels.set(detail, level); });
        this.show("near");
    }
    show(detail) {
        if (this.shown === detail)
            return;
        this.shown = detail;
        this.levels.forEach((level, name) => { level.visible = name === detail; });
    }
    showByDistance(meters) {
        const farFrom = this.shown === "far" ? TurboCarView.MID_FROM_M : TurboCarView.FAR_FROM_M;
        this.show(meters > farFrom ? "far" : "mid");
    }
}
TurboCarView.FAR_FROM_M = 48;
TurboCarView.MID_FROM_M = 42;
class TurboCarPose {
    static apply(car, at, pitch, roll, steer, dt) {
        car.position.set(at.x, at.y, at.z);
        car.rotation.set(pitch, at.h, roll);
        car.userData.wheels.forEach(wheel => {
            wheel.spin.rotation.x -= at.v * dt / car.userData.wheelR;
            if (wheel.front)
                wheel.g.rotation.y = steer;
        });
    }
}
class TurboCarFactory {
    constructor(three, loaderFor, hooks) {
        this.three = three;
        this.loaderFor = loaderFor;
        this.hooks = hooks;
        this.light = new TurboCarLight();
        this.models = new Map();
        this.introduced = new Set();
        this.views = new WeakMap();
        const shade = this.groundShade();
        this.underLight = new TurboUnderLight(three);
        Object.keys(TurboCarFactory.FILES).forEach(key => this.models.set(key, new TurboCarModel(three, key, TurboCarFactory.FILES[key], this.light, shade)));
    }
    newcomers() {
        const fresh = [...this.models.values()].filter(model => model.ready && !this.introduced.has(model.key));
        return new Map(fresh.map(model => { const group = this.make(model.key); group.traverse(part => { part.visible = true; }); return [model.key, group]; }));
    }
    introduce(keys) { for (const key of keys)
        this.introduced.add(key); }
    model(id) { return this.models.get(TurboLapCarNames.parse(id).model); }
    make(id) {
        const model = this.model(id), group = new this.three.Group();
        group.rotation.order = "YXZ";
        if (!model.ready) {
            this.load(id);
            Object.assign(group.userData, { wheels: [], wheelR: 1, waitingModel: true });
            return group;
        }
        const copy = model.copy(TurboCarFactory.COLORS[TurboLapCarNames.parse(id).color]);
        const underLight = this.underLight.make();
        group.add(copy, underLight);
        group.scale.setScalar(TurboCarFactory.SCALE);
        Object.assign(group.userData, { wheels: model.wheelsOf(copy), wheelR: model.wheelRadius });
        this.views.set(group, new TurboCarView(copy, underLight));
        return group;
    }
    setNight(on) { this.light.setNight(on); this.underLight.setNight(on); }
    lightUnder(group, color = TurboUnderLight.PLAIN) {
        const view = this.views.get(group);
        if (view)
            this.underLight.turnOn(view.underLight, color);
    }
    showOwn(group) { this.views.get(group)?.show("near"); }
    showRival(group, camera) { this.views.get(group)?.showByDistance(group.position.distanceTo(camera.position)); }
    load(id, manager) {
        const model = this.model(id);
        if (model.state !== "idle")
            return;
        model.state = "loading";
        this.hooks.retry(model.file, fail => {
            model.state = "loading";
            this.loaderFor(manager).load(TurboCarFactory.DIRECTORY + model.file + "?v=" + TurboCarFactory.VERSION, gltf => {
                try {
                    model.adopt(gltf.scene);
                }
                catch (error) {
                    model.state = "failed";
                    console.warn("[turbolap] 자동차 모델 준비 실패:", model.key, error);
                }
                this.hooks.changed(model.ready);
            }, undefined, error => { console.warn("[turbolap] 자동차 모델을 못 불러옴:", model.key, error); fail(); });
        }, () => { model.state = "failed"; this.hooks.changed(false); });
    }
    groundShade() {
        const canvas = document.createElement("canvas");
        canvas.width = 128;
        canvas.height = 256;
        const context = canvas.getContext("2d");
        context.scale(1, 2);
        const shade = context.createRadialGradient(64, 64, 0, 64, 64, 64);
        [[0, 0.78], [0.45, 0.55], [0.75, 0.22], [1, 0]].forEach(([at, alpha]) => shade.addColorStop(at, "rgba(8,10,8," + alpha + ")"));
        context.fillStyle = shade;
        context.fillRect(0, 0, 128, 128);
        const mesh = new this.three.Mesh(new this.three.PlaneGeometry(2.7, 5.6), new this.three.MeshBasicMaterial({ map: new this.three.CanvasTexture(canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = 0.14;
        mesh.renderOrder = -1;
        return mesh;
    }
}
TurboCarFactory.DIRECTORY = "img/turbo/";
TurboCarFactory.VERSION = "20261222";
TurboCarFactory.SCALE = 0.8;
TurboCarFactory.FILES = { porsche: "porsche-lite.glb", valkyrie: "valkyrie-lite.glb", chiron: "chiron-lite.glb" };
TurboCarFactory.COLORS = { black: 0x2A2E35, white: 0xE6E9EC, yellow: 0xFFC23D, green: 0x2E9B63, blue: 0x3D8BFF, red: 0xFF5A4E };
