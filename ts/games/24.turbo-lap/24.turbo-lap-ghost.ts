interface TurboGhostRun { ms: number; data: string; car?: string }

interface TurboWorldGhostRun { score: number; name: string; data: string; car?: string }

type TurboGhostPick = "none" | "mine" | "world";

class TurboCourseRecords {
  static readonly GAME = "turbolap";
  private readonly best = new Map<string, number>();

  constructor(private readonly keys: string[], changed: () => void) {
    keys.forEach(key => this.read(key));
    const shared = window.WorldRecord;
    if (!shared || !shared.syncBest || !shared.betterOf) return;
    const merge = shared.betterOf(raw => TurboCourseRecords.positive(raw) || null, true);
    for (const key of keys) shared.syncBest(TurboCourseRecords.GAME, { storageKey: TurboCourseRecords.bestKey(key), companions: [TurboCourseRecords.ghostKey(key)], merge, onApply: () => { this.read(key); changed(); } });
  }

  static recordKey(key: string): string { return TurboCourseCatalog.ALL[key].recKey || key; }
  static ghostKey(key: string): string { return "turbolap_ghost_" + TurboCourseRecords.recordKey(key) + "_v1"; }
  private static bestKey(key: string): string { return "turbolap_best_" + TurboCourseRecords.recordKey(key) + "_v1"; }
  private static positive(raw: string | null): number { const value = parseInt(raw || "", 10); return value > 0 ? value : 0; }

  bestOf(key: string): number { return this.best.get(key) || 0; }

  beat(key: string, ms: number): boolean {
    if (this.bestOf(key) && ms >= this.bestOf(key)) return false;
    this.best.set(key, ms);
    TurboDeviceStore.write(TurboCourseRecords.bestKey(key), String(ms));
    if (window.WorldRecord && window.WorldRecord.pushBest) window.WorldRecord.pushBest(TurboCourseRecords.GAME);
    return true;
  }

  wipe(): void {
    this.keys.forEach(key => { TurboDeviceStore.remove(TurboCourseRecords.bestKey(key)); TurboDeviceStore.remove(TurboCourseRecords.ghostKey(key)); this.best.set(key, 0); });
  }

  private read(key: string): void { this.best.set(key, TurboCourseRecords.positive(TurboDeviceStore.read(TurboCourseRecords.bestKey(key)))); }
}

class TurboDeviceStore {
  static read(key: string): string | null { try { return localStorage.getItem(key); } catch (error) { return null; } }
  static write(key: string, value: string): boolean { try { localStorage.setItem(key, value); return true; } catch (error) { return false; } }
  static remove(key: string): boolean { try { localStorage.removeItem(key); return true; } catch (error) { return false; } }
}

class TurboGhostShelf {
  static readonly PICK_KEY = "turbolap_ghostpick_v1";
  private readonly world = new Map<string, TurboWorldGhostRun | null>();
  private picked: TurboGhostPick;

  constructor(private readonly worldScore: (course: string) => number | null, private readonly changed: () => void) {
    const saved = TurboDeviceStore.read(TurboGhostShelf.PICK_KEY);
    this.picked = saved === "mine" || saved === "world" ? saved : "none";
  }

  tried(course: string): boolean { return this.world.has(course); }
  needsFetch(course: string): boolean { return !this.tried(course) || !this.worldRun(course); }

  mine(course: string): TurboGhostRun | null {
    try { const run = JSON.parse(TurboDeviceStore.read(TurboCourseRecords.ghostKey(course)) || "null") as TurboGhostRun | null; return run && run.ms > 0 && typeof run.data === "string" ? run : null; }
    catch (error) { return null; }
  }

  saveMine(course: string, ms: number, data: string, car: string): void { TurboDeviceStore.write(TurboCourseRecords.ghostKey(course), JSON.stringify({ ms, data, car })); }

  worldRun(course: string): TurboWorldGhostRun | null { const run = this.world.get(course); return run && run.score === this.worldScore(course) ? run : null; }

  choose(pick: TurboGhostPick): void { this.picked = pick; TurboDeviceStore.write(TurboGhostShelf.PICK_KEY, pick); this.changed(); }

  pickFor(course: string): TurboGhostPick {
    if ((this.picked === "mine" && !this.mine(course)) || (this.picked === "world" && !this.worldRun(course))) this.picked = "none";
    return this.picked;
  }

  async fetchWorld(course: string): Promise<void> {
    const url = TurboGhostShelf.url(course);
    if (!url) return;
    let run: TurboWorldGhostRun | null = null;
    try {
      const response = await fetch(url, { cache: "no-store" }), found = response.ok ? await response.json() as TurboWorldGhostRun | null : null;
      if (found && typeof found.score === "number" && typeof found.data === "string") run = found;
    } catch (error) { console.warn("[turbolap] 세계신기록 고스트를 못 불러옴:", error); }
    this.world.set(course, run);
    this.changed();
  }

  async uploadWorld(course: string, record: { score: number; name: string }, data: string, car: string, say: (text: string) => void): Promise<void> {
    const url = TurboGhostShelf.url(course), run = { score: record.score, name: record.name, data };
    if (!url) return;
    say("세계신기록 고스트 저장 중…");
    let trouble = "";
    for (const body of [{ ...run, car }, run]) {
      trouble = await TurboGhostShelf.put(url, body);
      if (!trouble) { this.world.set(course, { ...run, car }); this.changed(); say("세계신기록 고스트 저장 완료 · 스페이스바: 다시 하기"); return; }
      console.warn("[turbolap] 세계신기록 고스트 저장 실패:", trouble);
    }
    say("세계신기록 고스트 저장 실패 (" + trouble.slice(0, 60) + ")");
  }

  private static async put(url: string, body: object): Promise<string> {
    try { const response = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return response.ok ? "" : response.status + " " + await response.text(); }
    catch (error) { return error instanceof Error ? error.message : String(error); }
  }

  private static url(course: string): string | null {
    const config = window.PORTAL_CONFIG;
    return config && config.isReady && config.isReady() ? config.DB_URL.replace(/\/+$/, "") + "/ghosts/turbolap/" + TurboCourseRecords.recordKey(course) + ".json" : null;
  }
}

class TurboGhostRecorder {
  static readonly STEP_MS = 100;
  private samples: number[][] = [];
  private last = -Infinity;

  start(): void { this.samples = []; this.last = -Infinity; }

  note(ms: number, car: { x: number; y: number; z: number; h: number }, pitch: number, force = false): void {
    if (!force && ms - this.last < TurboGhostRecorder.STEP_MS) return;
    this.last = ms;
    this.samples.push([Math.round(ms), +car.x.toFixed(2), +car.y.toFixed(2), +car.z.toFixed(2), +car.h.toFixed(3), +pitch.toFixed(3)]);
  }

  get data(): string { return JSON.stringify(this.samples); }
}

class TurboGhostRunner {
  static readonly OPACITY = 0.4;
  label = "";
  short = "";
  private samples: number[][] | null = null;
  private body: Three<"Group"> | null = null;
  private carKey = "";
  private at = 0;

  constructor(private readonly scene: Three<"Scene">, private readonly camera: Three<"Camera">, private readonly cars: TurboCarFactory) {}

  get spot(): Three<"Vector3"> | null { return this.body && this.samples ? this.body.position : null; }
  get finishMs(): number { return this.samples ? this.samples[this.samples.length - 1][0] : 0; }

  load(data: string, carKey: string, short: string, time: string): void {
    this.clear();
    try { const samples = JSON.parse(data) as number[][]; if (Array.isArray(samples) && samples.length > 1) this.samples = samples; } catch (error) { console.warn("[turbolap] 고스트 자료를 읽지 못함:", error); }
    if (!this.samples) return;
    this.short = short; this.label = short + " " + time; this.carKey = carKey;
    this.body = this.fadedCar(); this.scene.add(this.body);
    this.show(0);
  }

  refreshModel(): void {
    if (!this.body || !this.body.userData.waitingModel) return;
    const old = this.body, next = this.fadedCar();
    next.position.copy(old.position); next.rotation.copy(old.rotation);
    this.dropBody(); this.body = next; this.scene.add(next);
  }

  show(ms: number): void {
    const samples = this.samples, body = this.body;
    if (!samples || !body) return;
    while (this.at < samples.length - 2 && samples[this.at + 1][0] <= ms) this.at++;
    while (this.at > 0 && samples[this.at][0] > ms) this.at--;
    const p = samples[this.at], q = samples[Math.min(samples.length - 1, this.at + 1)], f = q[0] > p[0] ? Math.max(0, Math.min(1, (ms - p[0]) / (q[0] - p[0]))) : 0;
    body.position.set(p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f, p[3] + (q[3] - p[3]) * f);
    body.rotation.y = p[4] + TurboDriveRules.wrapAngle(q[4] - p[4]) * f; body.rotation.x = p[5] + (q[5] - p[5]) * f;
    this.cars.showRival(body, this.camera);
  }

  clear(): void { this.dropBody(); this.samples = null; this.label = this.short = ""; this.at = 0; }

  private fadedCar(): Three<"Group"> {
    const group = this.cars.make(this.carKey);
    group.traverse(object => {
      const mesh = object as Three<"Mesh">;
      if (!mesh.isMesh) return;
      const material = (mesh.material as Three<"Material">).clone();
      mesh.castShadow = false;
      material.transparent = true; material.opacity = Math.min(material.opacity, TurboGhostRunner.OPACITY); material.depthWrite = false;
      mesh.material = material;
    });
    return group;
  }

  private dropBody(): void {
    if (!this.body) return;
    this.scene.remove(this.body);
    this.body.traverse(object => { const mesh = object as Three<"Mesh">; if (mesh.isMesh) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(material => material.dispose()); });
    this.body = null;
  }
}
