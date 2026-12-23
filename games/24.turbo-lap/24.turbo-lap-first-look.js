"use strict";
class TurboObjectSpotlight {
    constructor(three, everything) {
        this.three = three;
        this.everything = everything;
        this.undo = [];
    }
    shine(chosen, work) {
        this.everything.filter(object => !Object.prototype.hasOwnProperty.call(object, "onBeforeShadow")).forEach(object => this.change(object.layers, "mask", 0));
        chosen.forEach(object => this.reveal(object));
        try {
            work();
        }
        finally {
            while (this.undo.length)
                this.undo.pop()();
        }
    }
    reveal(object) {
        this.change(object.layers, "mask", 1);
        this.change(object, "frustumCulled", false);
        const crowd = object;
        if (crowd.isInstancedMesh && !crowd.count)
            this.change(crowd, "count", 1);
        const holder = object.parent;
        if (holder instanceof this.three.LOD) {
            this.change(holder, "autoUpdate", false);
            this.change(object, "visible", true);
        }
    }
    change(owner, name, value) {
        const before = owner[name];
        this.undo.push(() => { owner[name] = before; });
        owner[name] = value;
    }
}
class TurboFirstLook {
    constructor(three, scene, world, cars) {
        this.three = three;
        this.scene = scene;
        this.world = world;
        this.cars = cars;
        this.seen = new Map();
    }
    async tour(stillWanted) {
        const guests = this.cars.newcomers();
        guests.forEach(guest => { guest.position.y = TurboFirstLook.GUEST_DEPTH_M; this.scene.add(guest); });
        try {
            await this.walk(stillWanted);
            if (stillWanted())
                this.cars.introduce(guests.keys());
        }
        finally {
            guests.forEach(guest => this.scene.remove(guest));
        }
    }
    async walk(stillWanted) {
        for (const light of this.world.lightings()) {
            let waiting = this.unseen(light);
            while (waiting.length) {
                const chunk = waiting.splice(0, TurboFirstLook.CHUNK);
                await TurboFirstLook.nextFrame();
                if (!stillWanted())
                    return;
                light.under(() => new TurboObjectSpotlight(this.three, this.drawable()).shine(chunk, () => this.world.peek()));
                this.world.render(0);
                chunk.forEach(object => this.seenUnder(light.name).add(object));
            }
        }
    }
    seenUnder(name) {
        if (!this.seen.has(name))
            this.seen.set(name, new WeakSet());
        return this.seen.get(name);
    }
    unseen(light) {
        const seen = this.seenUnder(light.name);
        let found = [];
        light.under(() => { found = this.drawable().filter(object => !seen.has(object) && this.canShow(object)); });
        return light.onePerMaterial ? TurboFirstLook.onePerMaterial(found) : found;
    }
    static onePerMaterial(objects) {
        const kinds = new Map();
        objects.forEach(object => { const kind = Array.isArray(object.material) ? object.material[0] : object.material; if (!kinds.has(kind))
            kinds.set(kind, object); });
        return [...kinds.values()];
    }
    drawable() {
        const found = [];
        this.scene.traverse(object => { const mesh = object; if (mesh.material && mesh.geometry)
            found.push(mesh); });
        return found;
    }
    canShow(object) {
        if (!object.visible && !object.castShadow && !(object.parent instanceof this.three.LOD))
            return false;
        for (let holder = object.parent; holder; holder = holder.parent)
            if (!holder.visible)
                return false;
        return true;
    }
    static nextFrame() { return new Promise(done => { requestAnimationFrame(() => done()); setTimeout(done, TurboFirstLook.HIDDEN_WAIT_MS); }); }
}
TurboFirstLook.CHUNK = 60;
TurboFirstLook.HIDDEN_WAIT_MS = 120;
TurboFirstLook.GUEST_DEPTH_M = -400;
