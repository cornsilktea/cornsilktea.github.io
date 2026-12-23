type TurboSeenObject = Three<"Mesh">;

class TurboObjectSpotlight {
  private readonly undo: (() => void)[] = [];

  constructor(private readonly three: ThreeModule, private readonly everything: readonly TurboSeenObject[]) {}

  shine(chosen: readonly TurboSeenObject[], work: () => void): void {
    this.everything.filter(object => !Object.prototype.hasOwnProperty.call(object, "onBeforeShadow")).forEach(object => this.change(object.layers, "mask", 0));
    chosen.forEach(object => this.reveal(object));
    try { work(); } finally { while (this.undo.length) this.undo.pop()!(); }
  }

  private reveal(object: TurboSeenObject): void {
    this.change(object.layers, "mask", 1);
    this.change(object, "frustumCulled", false);
    const crowd = object as unknown as Three<"InstancedMesh">;
    if (crowd.isInstancedMesh && !crowd.count) this.change(crowd, "count", 1);
    const holder = object.parent;
    if (holder instanceof this.three.LOD) { this.change(holder, "autoUpdate", false); this.change(object, "visible", true); }
  }

  private change<Owner, Name extends keyof Owner>(owner: Owner, name: Name, value: Owner[Name]): void {
    const before = owner[name];
    this.undo.push(() => { owner[name] = before; }); owner[name] = value;
  }
}

class TurboFirstLook {
  static readonly CHUNK = 60;
  static readonly HIDDEN_WAIT_MS = 120;
  static readonly GUEST_DEPTH_M = -400;
  private readonly seen = new Map<string, WeakSet<TurboSeenObject>>();

  constructor(private readonly three: ThreeModule, private readonly scene: Three<"Scene">, private readonly world: TurboWorld, private readonly cars: TurboCarFactory) {}

  async tour(stillWanted: () => boolean): Promise<void> {
    const guests = this.cars.newcomers();
    guests.forEach(guest => { guest.position.y = TurboFirstLook.GUEST_DEPTH_M; this.scene.add(guest); });
    try { await this.walk(stillWanted); if (stillWanted()) this.cars.introduce(guests.keys()); } finally { guests.forEach(guest => this.scene.remove(guest)); }
  }

  private async walk(stillWanted: () => boolean): Promise<void> {
    for (const light of this.world.lightings()) {
      let waiting = this.unseen(light);
      while (waiting.length) {
        const chunk = waiting.splice(0, TurboFirstLook.CHUNK);
        await TurboFirstLook.nextFrame();
        if (!stillWanted()) return;
        light.under(() => new TurboObjectSpotlight(this.three, this.drawable()).shine(chunk, () => this.world.peek()));
        this.world.render(0);
        chunk.forEach(object => this.seenUnder(light.name).add(object));
      }
    }
  }

  private seenUnder(name: string): WeakSet<TurboSeenObject> {
    if (!this.seen.has(name)) this.seen.set(name, new WeakSet());
    return this.seen.get(name)!;
  }

  private unseen(light: TurboLighting): TurboSeenObject[] {
    const seen = this.seenUnder(light.name); let found: TurboSeenObject[] = [];
    light.under(() => { found = this.drawable().filter(object => !seen.has(object) && this.canShow(object)); });
    return light.onePerMaterial ? TurboFirstLook.onePerMaterial(found) : found;
  }

  private static onePerMaterial(objects: TurboSeenObject[]): TurboSeenObject[] {
    const kinds = new Map<unknown, TurboSeenObject>();
    objects.forEach(object => { const kind = Array.isArray(object.material) ? object.material[0] : object.material; if (!kinds.has(kind)) kinds.set(kind, object); });
    return [...kinds.values()];
  }

  private drawable(): TurboSeenObject[] {
    const found: TurboSeenObject[] = [];
    this.scene.traverse(object => { const mesh = object as TurboSeenObject; if (mesh.material && mesh.geometry) found.push(mesh); });
    return found;
  }

  private canShow(object: TurboSeenObject): boolean {
    if (!object.visible && !object.castShadow && !(object.parent instanceof this.three.LOD)) return false;
    for (let holder = object.parent; holder; holder = holder.parent) if (!holder.visible) return false;
    return true;
  }

  private static nextFrame(): Promise<void> { return new Promise(done => { requestAnimationFrame(() => done()); setTimeout(done, TurboFirstLook.HIDDEN_WAIT_MS); }); }
}
