type ChessLabStep = "library" | "models" | "players" | "board" | "warm";
type ChessShotKind = "arrow" | "necro" | "frost" | "flask" | "fire" | "vine" | "blade" | "wrench" | "chain" | "snipe" | "none";

interface ChessUnitLook {
  readonly model: string;
  readonly attack: string;
  readonly cast: string;
  readonly shot: ChessShotKind;
  readonly large?: boolean;
}

interface ChessWorldSpot {
  readonly x: number;
  readonly z: number;
}

class ChessLabLoading {
  static readonly PHASES: Readonly<Record<ChessLabStep, LoadGaugePhase>> = {
    library: { at: 0.05, text: "그래픽 라이브러리 받는 중…" },
    models: { at: 0.1, span: 0.55, text: "말 받는 중…" },
    players: { at: 0.65, span: 0.2, text: "플레이어 만드는 중…" },
    board: { at: 0.88, text: "체스판 까는 중…" },
    warm: { at: 0.95, text: "첫 장면 그리는 중…" }
  };

  static gauge(): LoadGauge<ChessLabStep> {
    return new LoadGauge({ title: "아레나 체스 준비 중", phases: ChessLabLoading.PHASES });
  }
}

class ChessLabBoot {
  private readonly three: ThreeBoot<ChessLabStep, ChessLab>;

  constructor(importer: () => Promise<ThreeLibs>) {
    const gauge = ChessLabLoading.gauge();
    this.three = new ThreeBoot(gauge, "library", importer, (libs) => new ChessLab(libs, gauge));
  }

  get lab(): ChessLab | null { return this.three.started; }
}

class ChessModelMap {
  static readonly MINION = "minion";
  static readonly TURRET = "turret_base";
  static readonly IDLE = "Idle_A";
  static readonly RUN = "Running_A";
  static readonly HIT = "Hit_A";
  static readonly DEATH = "Death_A";
  static readonly RISE = "Skeletons_Awaken_Floor";

  static readonly UNITS: Readonly<Record<ChessUnitId, ChessUnitLook>> = {
    knight: { model: "knight", attack: "Melee_1H_Attack_Chop", cast: "Melee_Blocking", shot: "none" },
    cleric: { model: "cleric", attack: "Ranged_Magic_Shoot", cast: "Ranged_Magic_Spellcasting", shot: "frost" },
    berserker: { model: "warrior", attack: "Melee_1H_Attack_Slice_Horizontal", cast: "Melee_2H_Attack_Spinning", shot: "none" },
    archer: { model: "ranger", attack: "Ranged_Bow_Release", cast: "Ranged_Bow_Draw", shot: "arrow" },
    lurker: { model: "rogue", attack: "Melee_Dualwield_Attack_Stab", cast: "Melee_Dualwield_Attack_Slice", shot: "none" },
    thrower: { model: "thrower", attack: "Throw", cast: "Throw", shot: "flask" },
    duelist: { model: "duelist", attack: "Melee_1H_Attack_Stab", cast: "Melee_1H_Attack_Slice_Diagonal", shot: "none" },
    warden: { model: "guardian", attack: "Melee_2H_Attack_Slice", cast: "Melee_2H_Attack_Stab", shot: "none" },
    assassin: { model: "hitman", attack: "Melee_Dualwield_Attack_Slice", cast: "Melee_Dualwield_Attack_Chop", shot: "none" },
    druid: { model: "druid", attack: "Ranged_Magic_Shoot", cast: "Ranged_Magic_Summon", shot: "vine" },
    pyro: { model: "mage", attack: "Ranged_Magic_Shoot", cast: "Ranged_Magic_Raise", shot: "fire" },
    cryo: { model: "frost", attack: "Ranged_Magic_Shoot", cast: "Ranged_Magic_Spellcasting_Long", shot: "frost" },
    lancer: { model: "lancer", attack: "Melee_2H_Attack_Stab", cast: "Melee_2H_Attack_Slice", shot: "none" },
    engineer: { model: "engineer", attack: "Throw", cast: "Ranged_Magic_Summon", shot: "wrench" },
    sniper: { model: "sniper", attack: "Ranged_2H_Shoot", cast: "Ranged_2H_Aiming", shot: "arrow" },
    shaman: { model: "shaman", attack: "Ranged_Magic_Shoot", cast: "Ranged_Magic_Raise", shot: "necro" },
    smith: { model: "blacksmith", attack: "Melee_2H_Attack_Slice", cast: "Melee_1H_Attack_Jump_Chop", shot: "none" },
    chainwraith: { model: "wraith", attack: "Throw", cast: "Throw", shot: "chain" },
    victor: { model: "victor", attack: "Melee_1H_Attack_Jump_Chop", cast: "Ranged_Magic_Raise", shot: "none" },
    bladedancer: { model: "dancer", attack: "Throw", cast: "Melee_2H_Attack_Spinning", shot: "blade" },
    astrologer: { model: "astrologer", attack: "Ranged_Magic_Shoot", cast: "Ranged_Magic_Spellcasting_Long", shot: "necro" },
    colossus: { model: "giant", attack: "Melee_1H_Slash", cast: "Melee_2H_Slam", shot: "none", large: true },
    marina: { model: "marina", attack: "Ranged_Magic_Shoot", cast: "Ranged_Magic_Spellcasting", shot: "frost" },
    phantom: { model: "phantom", attack: "Melee_1H_Attack_Slice_Horizontal", cast: "Melee_1H_Attack_Stab", shot: "frost" }
  };

  static readonly MINION_LOOK: ChessUnitLook = { model: ChessModelMap.MINION, attack: "Melee_1H_Attack_Chop", cast: "Melee_1H_Attack_Chop", shot: "none" };
  static readonly TURRET_LOOK: ChessUnitLook = { model: ChessModelMap.TURRET, attack: "Melee_1H_Attack_Chop", cast: "Melee_1H_Attack_Chop", shot: "arrow" };

  static lookOf(id: string): ChessUnitLook {
    if (ChessUnitBook.isUnit(id)) return ChessModelMap.UNITS[id];
    return id === "turret" ? ChessModelMap.TURRET_LOOK : ChessModelMap.MINION_LOOK;
  }

  static specOf(model: string): ArenaModelSpec | undefined {
    return model === ChessModelMap.MINION ? ArenaModelBook.MINION : ArenaModelBook.CHARACTERS[model];
  }

  static readonly SIZES: Readonly<Partial<Record<string, number>>> = { skeletonCaptain: 1.25, golem: 1.55, brute: 1.9 };

  static sizeOf(id: string): number {
    return ChessModelMap.SIZES[id] ?? 1;
  }

  static modelsFor(units: readonly ChessUnitId[]): string[] {
    const out: string[] = [];
    for (const id of units) {
      const model = ChessModelMap.UNITS[id].model;
      if (out.indexOf(model) < 0) out.push(model);
    }
    out.push(ChessModelMap.MINION);
    return out;
  }
}

class ChessBoardGeometry {
  static readonly CELL = 110;
  static readonly MID_X = (ChessHex.COLS - 0.5) / 2;
  static readonly MID_Y = (ChessHex.ROWS - 1) * 0.8660254 / 2;

  static spot(cell: number): ChessWorldSpot {
    const p = ChessHex.center(cell), C = ChessBoardGeometry;
    return { x: (p.x - C.MID_X) * C.CELL, z: (C.MID_Y - p.y) * C.CELL };
  }

  static readonly BENCH_GAP = 92;
  static readonly BENCH_AHEAD = 1.18;

  static benchSpot(slot: number): ChessWorldSpot {
    const C = ChessBoardGeometry;
    return { x: (slot - (ChessBalance.BENCH_SLOTS - 1) / 2) * C.BENCH_GAP, z: (C.MID_Y + C.BENCH_AHEAD) * C.CELL };
  }

  static readonly FOE_BENCH_AHEAD = 0.9;

  static foeBenchSpot(slot: number): ChessWorldSpot {
    const C = ChessBoardGeometry;
    return { x: ((ChessBalance.BENCH_SLOTS - 1) / 2 - slot) * C.BENCH_GAP, z: -(C.MID_Y + C.FOE_BENCH_AHEAD) * C.CELL };
  }

  static zoneSpot(zone: ChessZoneName, spot: number): ChessWorldSpot {
    return zone === "board" ? ChessBoardGeometry.spot(spot) : ChessBoardGeometry.benchSpot(spot);
  }

  static angle(from: ChessWorldSpot, to: ChessWorldSpot): number {
    return Math.atan2(to.z - from.z, to.x - from.x);
  }
}

class ChessLineup {
  static readonly STAR: ChessStar = 2;
  static readonly BLUE: readonly ChessArmyPiece[] = [
    { unit: "knight", star: 2, items: [], cell: 22 },
    { unit: "chainwraith", star: 2, items: [], cell: 24 },
    { unit: "engineer", star: 2, items: [], cell: 16 },
    { unit: "thrower", star: 2, items: [], cell: 18 },
    { unit: "astrologer", star: 2, items: [], cell: 10 },
    { unit: "marina", star: 2, items: [], cell: 9 },
    { unit: "sniper", star: 2, items: [], cell: 3 }
  ];
  static readonly RED: readonly ChessArmyPiece[] = [
    { unit: "colossus", star: 2, items: [], cell: 23 },
    { unit: "victor", star: 2, items: [], cell: 25 },
    { unit: "bladedancer", star: 2, items: [], cell: 21 },
    { unit: "phantom", star: 2, items: [], cell: 15 },
    { unit: "pyro", star: 2, items: [], cell: 17 },
    { unit: "cryo", star: 2, items: [], cell: 12 },
    { unit: "archer", star: 2, items: [], cell: 4 }
  ];
  static readonly MINIONS = 6;
  static readonly TURRETS = 2;

  static units(): ChessUnitId[] {
    return ChessLineup.BLUE.concat(ChessLineup.RED).map((piece) => piece.unit);
  }

  static combat(seed: number): ChessCombat {
    return new ChessCombat([new ChessSquadSide(ChessLineup.BLUE, "파랑"), new ChessSquadSide(ChessLineup.RED, "빨강")], seed, true);
  }
}

class ChessPalette {
  static readonly TEAM: readonly [number, number] = [0x2F6FD6, 0xD6453D];
  static readonly SKY = 0x9FCBE8;
  static readonly GROUND = 0x5E8C4A;
  static readonly TILE_LIGHT = 0xF2F2EA;
  static readonly TILE_DARK = 0xC9D3B8;
  static readonly HALF_TINT: readonly [number, number] = [0xDDE7FF, 0xFFE3DD];
  static readonly MANA = 0x5FC8FF;
  static readonly BAR_BACK = 0x14181F;
  static readonly BENCH_TILE = 0xB98B5E;
  static readonly BENCH_TILE_LIGHT = 0xC99D70;
}

class ChessStarRank {
  static readonly SIZE: readonly number[] = [1, 1, 1.15, 1.3];
  static readonly RING: readonly number[] = [0xffffff, 0x7FA8E8, 0xDCE3EA, 0xFFC93C];
  static readonly COLOR: readonly number[] = [0xffffff, 0xCD8A4E, 0xD9E2EC, 0xFFC93C];

  static size(id: string, star: number): number {
    return ChessModelMap.sizeOf(id) * (ChessUnitBook.isUnit(id) ? ChessStarRank.SIZE[star] ?? 1 : 1);
  }

  static shown(id: string, star: number, summon: boolean): number {
    return ChessUnitBook.isUnit(id) && !summon ? star : 0;
  }
}

class ChessAssetShelf {
  readonly kit: ArenaFighterKit = { chars: {}, weapons: {}, clips: {}, largeClips: {} };
  readonly board: Record<string, Three<"Group">> = {};
  static readonly BOARD_DIR = "assets/kaykit/medieval-hexagon/";
  static readonly BOARD_FILES: readonly string[] = ["hex_grass", "cloud_big"].concat(ChessArenaMap.MODELS);

  constructor(private readonly libs: ThreeLibs, private readonly gauge: LoadGauge<ChessLabStep>) {}

  async load(units: readonly ChessUnitId[]): Promise<void> {
    const loader = new ArenaTexturePool().attach(new this.libs.GLTFLoader());
    const counter = new LoadCounter((c) => this.gauge.count("models", c));
    const load = (url: string): Promise<ArenaGltf> => counter.track(loader.loadAsync(url) as Promise<unknown> as Promise<ArenaGltf>, url);
    const style = new ArenaModelStyle(this.libs.THREE);
    const fighters = new ArenaFighterLoader(style, load).fill(this.kit, {
      ids: ChessModelMap.modelsFor(units),
      specOf: (id) => ChessModelMap.specOf(id),
      extraWeapons: [ChessModelMap.TURRET]
    });
    const boards = ChessAssetShelf.BOARD_FILES.map((name) => load(ChessAssetShelf.BOARD_DIR + name + ".gltf").then((g) => { this.board[name] = g.scene; }));
    await Promise.all([fighters, ...boards]);
  }
}

interface ChessGlowMaterial {
  readonly emissive: Three<"Color">;
  emissiveIntensity: number;
}

class ChessHitFlash {
  static readonly SECONDS = 0.08;
  private readonly materials: ChessGlowMaterial[] = [];
  private readonly baseColors: number[] = [];
  private readonly baseIntensity: number[] = [];
  private readonly white: Three<"Color">;
  private left = 0;

  constructor(THREE: ThreeModule) {
    this.white = new THREE.Color(0xffffff);
  }

  watch(model: Three<"Object3D">): void {
    model.traverse((node) => {
      const mesh = node as Three<"Mesh">;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      const copy = (mesh.material as Three<"Material">).clone();
      if (!(copy as unknown as Partial<ChessGlowMaterial>).emissive) return;
      mesh.material = copy;
      const material = copy as unknown as ChessGlowMaterial;
      this.materials.push(material);
      this.baseColors.push(material.emissive.getHex());
      this.baseIntensity.push(material.emissiveIntensity);
    });
  }

  trigger(): void {
    this.left = ChessHitFlash.SECONDS;
    this.paint(1);
  }

  clear(): void {
    if (this.left <= 0) return;
    this.left = 0;
    this.paint(0);
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    this.left = Math.max(0, this.left - dt);
    this.paint(Math.min(1, (this.left / ChessHitFlash.SECONDS) * 2));
  }

  private paint(k: number): void {
    this.materials.forEach((material, i) => {
      material.emissive.setHex(this.baseColors[i]).lerp(this.white, k);
      material.emissiveIntensity = this.baseIntensity[i] + (1 - this.baseIntensity[i]) * k;
    });
  }
}

class ChessStrikeTiming {
  static readonly CONTACT: Readonly<Partial<Record<string, number>>> = {
    Melee_1H_Attack_Chop: 0.667, Melee_1H_Attack_Jump_Chop: 0.744, Melee_1H_Attack_Slice_Horizontal: 0.251, Melee_1H_Attack_Stab: 0.48,
    Melee_2H_Attack_Slice: 0.44, Melee_2H_Attack_Stab: 0.76, Melee_Dualwield_Attack_Slice: 0.671, Melee_Dualwield_Attack_Stab: 0.76,
    Ranged_2H_Shoot: 0.258, Ranged_Bow_Release: 0, Ranged_Magic_Shoot: 0.296, Throw: 0.786
  };
  static readonly FALLBACK_SHARE = 0.45;
  static readonly MIN_CONTACT = 0.05;
  static readonly INSTANT_LEAD = 0.06;
  static readonly MIN_SPEED = 0.5;
  static readonly MAX_SPEED = 4;

  static contact(name: string, duration: number): number {
    const known = ChessStrikeTiming.CONTACT[name];
    return known === undefined ? duration * ChessStrikeTiming.FALLBACK_SHARE : Math.min(known, duration);
  }

  static speed(contact: number, seconds: number): number {
    return Math.max(ChessStrikeTiming.MIN_SPEED, Math.min(ChessStrikeTiming.MAX_SPEED, contact / seconds));
  }
}

class ChessLunge {
  static readonly MAX_REACH = 42;
  static readonly BODY_GAP = 68;
  static readonly MIN_OUT = 0.08;
  static readonly HOLD = 0.06;
  static readonly BACK = 0.18;
  private dx = 0;
  private dz = 0;
  private out = 0;
  private age = Infinity;

  start(from: ChessWorldSpot, to: ChessWorldSpot, seconds: number): void {
    const x = to.x - from.x, z = to.z - from.z, d = Math.hypot(x, z);
    const reach = Math.min(ChessLunge.MAX_REACH, Math.max(0, d - ChessLunge.BODY_GAP));
    if (d < 1 || reach <= 0) { this.stop(); return; }
    this.dx = (x / d) * reach;
    this.dz = (z / d) * reach;
    this.out = Math.max(ChessLunge.MIN_OUT, seconds);
    this.age = 0;
  }

  stop(): void { this.age = Infinity; }

  get active(): boolean { return this.age < this.out + ChessLunge.HOLD + ChessLunge.BACK; }

  step(dt: number): number {
    if (!this.active) return 0;
    this.age += dt;
    if (this.age < this.out) return Math.sin((this.age / this.out) * Math.PI / 2);
    const back = this.age - this.out - ChessLunge.HOLD;
    if (back <= 0) return 1;
    const k = Math.min(1, back / ChessLunge.BACK);
    return 1 - k * k * (3 - 2 * k);
  }

  get x(): number { return this.dx; }
  get z(): number { return this.dz; }
}

abstract class ChessPieceView {
  static readonly LEAP_HEIGHT = 90;
  static readonly QUICK_STEP = 0.15;
  readonly root: Three<"Group">;
  readonly ring: Three<"Mesh">;
  height = 90;
  uid = 0;
  barSlot = -1;
  from: ChessWorldSpot = { x: 0, z: 0 };
  to: ChessWorldSpot = { x: 0, z: 0 };
  moveLeft = 0;
  moveTotal = 0;
  hop = 0;
  hideAt = Infinity;
  alive = false;
  baseHeight = 90;
  protected readonly glow: ChessHitFlash;

  constructor(protected readonly THREE: ThreeModule, ringShape: ArenaFxShape) {
    this.root = new THREE.Group();
    this.glow = new ChessHitFlash(THREE);
    this.ring = new THREE.Mesh(ringShape, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 1.5;
    this.ring.renderOrder = 1;
    this.root.add(this.ring);
  }

  enter(uid: number, team: ChessTeam, spot: ChessWorldSpot, now: number): void {
    this.uid = uid;
    this.alive = true;
    this.hideAt = Infinity;
    this.moveLeft = 0;
    this.glow.clear();
    this.from = this.to = spot;
    this.root.position.set(spot.x, 0, spot.z);
    this.root.visible = true;
    this.tint(ChessPalette.TEAM[team]);
    this.resize(1);
    this.face(team === 0 ? -Math.PI / 2 : Math.PI / 2);
    this.rest(now);
  }

  tint(color: number): void {
    (this.ring.material as Three<"MeshBasicMaterial">).color.setHex(color);
  }

  resize(k: number): void {
    this.root.scale.setScalar(k);
    this.height = this.baseHeight * k;
  }

  lift(spot: ChessWorldSpot, y: number): void {
    this.moveLeft = 0;
    this.from = this.to = spot;
    this.root.position.set(spot.x, y, spot.z);
  }

  walk(to: ChessWorldSpot, seconds: number, leap: boolean = false): void {
    this.hop = leap ? ChessPieceView.LEAP_HEIGHT : 0;
    this.from = { x: this.root.position.x, z: this.root.position.z };
    this.to = to;
    this.moveTotal = this.moveLeft = Math.max(0.05, seconds);
    this.face(ChessBoardGeometry.angle(this.from, to));
    this.run();
  }

  jump(to: ChessWorldSpot): void {
    this.walk(to, ChessPieceView.QUICK_STEP);
  }

  settle(to: ChessWorldSpot): void {
    const sameTarget = Math.abs(this.to.x - to.x) < 0.01 && Math.abs(this.to.z - to.z) < 0.01;
    const grounded = this.moveLeft > 0 || this.root.position.y < 0.01;
    if (sameTarget && grounded) return;
    this.jump(to);
  }

  faceSpot(spot: ChessWorldSpot): void {
    this.face(ChessBoardGeometry.angle({ x: this.root.position.x, z: this.root.position.z }, spot));
  }

  fall(now: number): void {
    this.alive = false;
    this.hideAt = now + 1.6;
    this.die();
  }

  vanish(): void {
    this.alive = false;
    this.moveLeft = 0;
    this.hideAt = -Infinity;
    this.root.visible = false;
  }

  update(dt: number, now: number): void {
    if (this.moveLeft > 0) {
      this.moveLeft = Math.max(0, this.moveLeft - dt);
      const k = 1 - this.moveLeft / this.moveTotal;
      this.root.position.set(this.from.x + (this.to.x - this.from.x) * k, Math.sin(k * Math.PI) * this.hop, this.from.z + (this.to.z - this.from.z) * k);
      if (this.moveLeft === 0) this.rest(now);
    }
    if (now >= this.hideAt) this.root.visible = false;
    this.glow.update(dt);
    this.animate(dt);
  }

  flash(): void {
    if (this.alive) this.glow.trigger();
  }

  get spot(): ChessWorldSpot { return { x: this.root.position.x, z: this.root.position.z }; }

  abstract face(angle: number): void;
  abstract strike(clip: "attack" | "cast", contactIn?: number): void;
  lunge(_toward: ChessWorldSpot, _seconds: number): void {}
  abstract flinch(): void;
  protected abstract rest(now: number): void;
  protected abstract run(): void;
  protected abstract die(): void;
  protected abstract animate(dt: number): void;
}

class ChessActorView extends ChessPieceView {
  private readonly mixer: Three<"AnimationMixer">;
  private readonly actions = new Map<string, Three<"AnimationAction">>();
  private current: Three<"AnimationAction"> | null = null;
  private busyUntil = 0;
  private clock = 0;
  private normalSpeedAt = Infinity;
  private readonly step = new ChessLunge();
  private readonly home: Three<"Vector3">;

  constructor(THREE: ThreeModule, ringShape: ArenaFxShape, readonly model: Three<"Object3D">, private readonly look: ChessUnitLook, clips: Record<string, Three<"AnimationClip">>) {
    super(THREE, ringShape);
    this.root.add(model);
    this.glow.watch(model);
    this.home = model.position.clone();
    this.mixer = new THREE.AnimationMixer(model);
    const names = [ChessModelMap.IDLE, ChessModelMap.RUN, ChessModelMap.HIT, ChessModelMap.DEATH, ChessModelMap.RISE, look.attack, look.cast];
    for (const name of names) {
      const clip = clips[name];
      if (!clip || this.actions.has(name)) continue;
      const action = this.mixer.clipAction(clip);
      if (name !== ChessModelMap.IDLE && name !== ChessModelMap.RUN) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      this.actions.set(name, action);
    }
    const box = new THREE.Box3().setFromObject(model);
    this.height = this.baseHeight = Math.max(60, box.max.y - box.min.y);
  }

  face(angle: number): void {
    this.model.rotation.y = Math.PI / 2 - angle;
  }

  strike(clip: "attack" | "cast", contactIn: number = -1): void {
    if (clip === "cast" || contactIn < 0) { this.playOnce(clip === "attack" ? this.look.attack : this.look.cast); return; }
    this.playTimed(this.look.attack, contactIn);
  }

  lunge(toward: ChessWorldSpot, seconds: number): void {
    if (this.alive) this.step.start(this.spot, toward, seconds);
  }

  flinch(): void {
    if (this.clock < this.busyUntil || this.moveLeft > 0 || !this.alive) return;
    this.playOnce(ChessModelMap.HIT);
  }

  rise(): void {
    this.playOnce(ChessModelMap.RISE);
  }

  protected rest(now: number): void {
    this.loop(ChessModelMap.IDLE);
  }

  protected run(): void {
    this.step.stop();
    this.placeBody(0);
    this.loop(ChessModelMap.RUN);
  }

  protected die(): void {
    this.playOnce(ChessModelMap.DEATH, true);
  }

  protected animate(dt: number): void {
    this.clock += dt;
    if (this.clock >= this.normalSpeedAt) this.restoreSpeed();
    if (this.step.active) this.placeBody(this.step.step(dt));
    if (this.current && this.clock >= this.busyUntil && this.alive && this.moveLeft === 0 && !this.current.loop) this.loop(ChessModelMap.IDLE);
    if (this.root.visible) this.mixer.update(dt);
  }

  private placeBody(k: number): void {
    const scale = this.root.scale.x || 1;
    this.model.position.set(this.home.x + (this.step.x * k) / scale, this.home.y, this.home.z + (this.step.z * k) / scale);
  }

  private playTimed(name: string, contactIn: number): void {
    const action = this.actions.get(name);
    if (!action) return;
    const T = ChessStrikeTiming, duration = action.getClip().duration, contact = T.contact(name, duration);
    this.switchTo(action);
    if (contact < T.MIN_CONTACT) { this.busyUntil = this.clock + duration * 0.9; return; }
    if (contactIn < T.MIN_CONTACT) {
      action.time = Math.max(0, contact - T.INSTANT_LEAD);
      this.busyUntil = this.clock + (duration - action.time) * 0.9;
      return;
    }
    action.setEffectiveTimeScale(T.speed(contact, contactIn));
    this.normalSpeedAt = this.clock + contactIn;
    this.busyUntil = this.clock + contactIn + (duration - contact) * 0.9;
  }

  private restoreSpeed(): void {
    this.normalSpeedAt = Infinity;
    if (this.current) this.current.setEffectiveTimeScale(1);
  }

  private get loopNow(): boolean { return this.current !== null && this.current.loop !== this.THREE.LoopOnce; }

  private loop(name: string): void {
    const action = this.actions.get(name);
    if (!action || (this.current === action && this.loopNow)) return;
    this.switchTo(action);
  }

  private playOnce(name: string, final: boolean = false): void {
    const action = this.actions.get(name);
    if (!action) return;
    this.switchTo(action);
    this.busyUntil = final ? Infinity : this.clock + action.getClip().duration * 0.9;
  }

  private switchTo(action: Three<"AnimationAction">): void {
    const previous = this.current;
    this.normalSpeedAt = Infinity;
    if (previous) previous.setEffectiveTimeScale(1);
    action.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (previous && previous !== action) previous.crossFadeTo(action, 0.12, false);
    this.current = action;
  }
}

class ChessTurretView extends ChessPieceView {
  private wobble = 0;

  constructor(THREE: ThreeModule, ringShape: ArenaFxShape, private readonly model: Three<"Object3D">) {
    super(THREE, ringShape);
    this.root.add(model);
    this.glow.watch(model);
    this.height = this.baseHeight = 70;
  }

  face(angle: number): void {
    this.model.rotation.y = Math.PI / 2 - angle;
  }

  strike(): void {
    this.wobble = 0.15;
  }

  flinch(): void {}
  protected rest(): void {}
  protected run(): void {}

  protected die(): void {
    this.hideAt = 0;
  }

  protected animate(dt: number): void {
    this.wobble = Math.max(0, this.wobble - dt);
    this.model.scale.y = this.model.scale.x * (1 - this.wobble);
  }
}

class ChessPieceShelf {
  static readonly MODEL_SCALE = 38;
  static readonly TURRET_SCALE = 40;
  static readonly PARK = 4000;
  private readonly free = new Map<string, ChessPieceView[]>();
  private readonly used: ChessPieceView[] = [];
  private readonly ringShape: ArenaFxShape;
  private readonly merge: SkinnedBodyMerge;
  private readonly cull: OffscreenBodyCull;

  constructor(private readonly libs: ThreeLibs, private readonly kit: ArenaFighterKit, private readonly scene: Three<"Scene">) {
    this.ringShape = new libs.THREE.RingGeometry(34, 42, 32);
    this.merge = new SkinnedBodyMerge(libs.THREE, 0);
    this.cull = new OffscreenBodyCull(libs.THREE);
  }

  static kindOf(id: string): string {
    if (ChessUnitBook.isUnit(id)) return id;
    return id === "turret" ? "turret" : ChessModelMap.MINION;
  }

  stock(units: readonly ChessUnitId[], each: number, minions: number, turrets: number): void {
    for (const id of units) this.ensure(id, each);
    this.ensure(ChessModelMap.MINION, minions);
    this.ensure("turret", turrets);
  }

  ensure(id: string, count: number): number {
    const kind = ChessPieceShelf.kindOf(id);
    let made = 0;
    while (this.owned(kind) < count) {
      this.shelve(kind, kind === "turret" ? this.buildTurret() : this.buildActor(ChessModelMap.lookOf(kind)));
      made++;
    }
    return made;
  }

  give(view: ChessPieceView): void {
    const at = this.used.indexOf(view);
    if (at < 0) return;
    this.used.splice(at, 1);
    this.park(view);
  }

  all(): ChessPieceView[] {
    const out: ChessPieceView[] = this.used.slice();
    this.free.forEach((list) => out.push(...list));
    return out;
  }

  take(id: string): ChessPieceView | null {
    const list = this.free.get(ChessPieceShelf.kindOf(id));
    const view = list && list.pop();
    if (!view) return null;
    this.used.push(view);
    this.scene.add(view.root);
    return view;
  }

  returnAll(): void {
    for (const view of this.used.splice(0)) this.park(view);
  }

  inUse(id: string): number {
    const kind = ChessPieceShelf.kindOf(id);
    return this.used.filter((view) => this.kindOf(view) === kind).length;
  }

  takeOrMake(id: string): ChessPieceView | null {
    const view = this.take(id);
    if (view) return view;
    this.ensure(id, this.owned(ChessPieceShelf.kindOf(id)) + 1);
    return this.take(id);
  }

  private readonly kinds = new Map<ChessPieceView, string>();

  private park(view: ChessPieceView): void {
    view.root.removeFromParent();
    view.root.visible = false;
    view.alive = false;
    view.barSlot = -1;
    view.resize(1);
    this.shelve(this.kindOf(view), view);
  }

  private owned(kind: string): number {
    let n = 0;
    this.kinds.forEach((k) => { if (k === kind) n++; });
    return n;
  }

  private kindOf(view: ChessPieceView): string {
    return this.kinds.get(view) || "";
  }

  private shelve(kind: string, view: ChessPieceView): void {
    this.kinds.set(view, kind);
    const list = this.free.get(kind) || [];
    list.push(view);
    this.free.set(kind, list);
  }

  private buildActor(look: ChessUnitLook): ChessActorView {
    const THREE = this.libs.THREE, spec = ChessModelMap.specOf(look.model);
    const model = this.libs.SkeletonUtils.clone(this.kit.chars[look.model]);
    SharedSkeleton.unify(model);
    model.scale.setScalar(ChessPieceShelf.MODEL_SCALE * ((spec && spec.scale) || 1));
    model.traverse((node) => {
      const mesh = node as Three<"Mesh">;
      if (mesh.isMesh) mesh.castShadow = true;
    });
    this.merge.apply(model);
    this.cull.prepare(model);
    const view = new ChessActorView(THREE, this.ringShape, model, look, look.large ? this.kit.largeClips : this.kit.clips);
    view.root.visible = false;
    return view;
  }

  private buildTurret(): ChessTurretView {
    const model = this.kit.weapons[ChessModelMap.TURRET].clone();
    model.scale.setScalar(ChessPieceShelf.TURRET_SCALE);
    model.traverse((node) => {
      const mesh = node as Three<"Mesh">;
      if (mesh.isMesh) mesh.castShadow = true;
    });
    const view = new ChessTurretView(this.libs.THREE, this.ringShape, model);
    view.root.visible = false;
    return view;
  }
}

interface ChessBarSource {
  readonly hp: number;
  readonly maxHp: number;
  readonly mana: number;
  readonly manaMax: number;
  readonly shield: number;
  readonly team: ChessTeam;
}

interface ChessBarRow {
  readonly view: ChessPieceView;
  readonly fighter: ChessBarSource;
  readonly stars: number;
  readonly items: readonly ChessGearId[];
}

abstract class ChessItemFrame {
  static readonly TINT: Readonly<Record<ChessMaterialId, readonly [string, string]>> = {
    sword: ["#c4432f", "#5e140c"],
    gem: ["#3f74d6", "#13265e"],
    shield: ["#3e9a5a", "#103a1f"],
    belt: ["#d0578f", "#5a1636"]
  };
  static readonly FONT_FAMILY = "\"Segoe UI Emoji\", \"Apple Color Emoji\", \"Noto Color Emoji\", sans-serif";

  abstract paint(ctx: CanvasRenderingContext2D, s: number, icon: string): void;

  protected static round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  protected static emoji(ctx: CanvasRenderingContext2D, s: number, icon: string, scale: number): void {
    ctx.save();
    ctx.font = Math.round(s * scale) + "px " + ChessItemFrame.FONT_FAMILY;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,.6)";
    ctx.shadowBlur = s * 0.06;
    ctx.shadowOffsetY = s * 0.03;
    ctx.fillText(icon, s / 2, s * 0.54);
    ctx.restore();
  }
}

class ChessMaterialFrame extends ChessItemFrame {
  constructor(private readonly tint: ChessMaterialId) { super(); }

  paint(ctx: CanvasRenderingContext2D, s: number, icon: string): void {
    const r = s * 0.16, [hi, lo] = ChessItemFrame.TINT[this.tint], b = s * 0.075;
    const rim = ctx.createLinearGradient(0, 0, 0, s);
    rim.addColorStop(0, "#eef2f6");
    rim.addColorStop(0.5, "#8d97a3");
    rim.addColorStop(1, "#d5dbe2");
    ctx.fillStyle = rim;
    ChessItemFrame.round(ctx, 0, 0, s, s, r);
    ctx.fill();
    const fill = ctx.createRadialGradient(s * 0.5, s * 0.4, s * 0.05, s * 0.5, s * 0.5, s * 0.7);
    fill.addColorStop(0, hi);
    fill.addColorStop(1, lo);
    ctx.fillStyle = fill;
    ChessItemFrame.round(ctx, b, b, s - 2 * b, s - 2 * b, r * 0.7);
    ctx.fill();
    ChessItemFrame.emoji(ctx, s, icon, 0.6);
  }
}

class ChessGearFrame extends ChessItemFrame {
  constructor(private readonly first: ChessMaterialId, private readonly second: ChessMaterialId) { super(); }

  paint(ctx: CanvasRenderingContext2D, s: number, icon: string): void {
    const r = s * 0.12, rimW = s * 0.06, lineW = s * 0.085, inner = s * 0.11;
    const rim = ctx.createLinearGradient(0, 0, s, s);
    rim.addColorStop(0, "#fff1b0");
    rim.addColorStop(0.35, "#d9a520");
    rim.addColorStop(0.65, "#8a5a0c");
    rim.addColorStop(1, "#f6d36a");
    ctx.fillStyle = rim;
    ChessItemFrame.round(ctx, 0, 0, s, s, r);
    ctx.fill();
    ctx.fillStyle = "#2a1a06";
    ChessItemFrame.round(ctx, rimW, rimW, s - 2 * rimW, s - 2 * rimW, r * 0.8);
    ctx.fill();
    ctx.fillStyle = "#f3c94a";
    ChessItemFrame.round(ctx, lineW, lineW, s - 2 * lineW, s - 2 * lineW, r * 0.7);
    ctx.fill();
    const [aHi, aLo] = ChessItemFrame.TINT[this.first], [bHi, bLo] = ChessItemFrame.TINT[this.second];
    const fill = ctx.createLinearGradient(inner, inner, s - inner, s - inner);
    fill.addColorStop(0, aHi);
    fill.addColorStop(0.48, aLo);
    fill.addColorStop(0.52, bLo);
    fill.addColorStop(1, bHi);
    ctx.fillStyle = fill;
    ChessItemFrame.round(ctx, inner, inner, s - 2 * inner, s - 2 * inner, r * 0.5);
    ctx.fill();
    ctx.save();
    ctx.clip();
    const glow = ctx.createRadialGradient(s / 2, s / 2, s * 0.15, s / 2, s / 2, s * 0.55);
    glow.addColorStop(0, "rgba(255,230,160,.35)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, s, s);
    const shine = ctx.createLinearGradient(0, inner, 0, s * 0.5);
    shine.addColorStop(0, "rgba(255,255,255,.35)");
    shine.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, s, s * 0.5);
    ctx.restore();
    ChessItemFrame.emoji(ctx, s, icon, 0.58);
    const d = s * 0.075;
    ctx.fillStyle = "#fff4c2";
    for (const [x, y] of [[lineW, lineW], [s - lineW, lineW], [lineW, s - lineW], [s - lineW, s - lineW]]) {
      ctx.beginPath();
      ctx.moveTo(x, y - d);
      ctx.lineTo(x + d, y);
      ctx.lineTo(x, y + d);
      ctx.lineTo(x - d, y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

class ChessItemArt {
  static readonly PX = 96;
  private static readonly urls = new Map<ChessItemId, string>();

  static frameOf(id: ChessItemId): ChessItemFrame {
    if (ChessItemBook.isMaterial(id)) return new ChessMaterialFrame(id);
    const recipe = ChessItemCodex.recipeOf(id);
    return recipe ? new ChessGearFrame(recipe[0], recipe[1]) : new ChessMaterialFrame("sword");
  }

  static paint(ctx: CanvasRenderingContext2D, id: ChessItemId, x: number, y: number, size: number): void {
    ctx.save();
    ctx.translate(x, y);
    ChessItemArt.frameOf(id).paint(ctx, size, ChessItemBook.icon(id));
    ctx.restore();
  }

  static url(id: ChessItemId): string {
    const known = ChessItemArt.urls.get(id);
    if (known) return known;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = ChessItemArt.PX;
    const ctx = canvas.getContext("2d");
    if (ctx) ChessItemArt.paint(ctx, id, 0, 0, ChessItemArt.PX);
    const url = canvas.toDataURL("image/png");
    ChessItemArt.urls.set(id, url);
    return url;
  }

  static chip(tag: string, cls: string, id: ChessItemId): HTMLElement {
    const chip = document.createElement(tag);
    chip.className = cls;
    chip.setAttribute("aria-label", ChessItemBook.label(id));
    chip.appendChild(ChessItemArt.image(id, "item-art"));
    return chip;
  }

  static image(id: ChessItemId, cls: string): HTMLImageElement {
    const img = document.createElement("img");
    img.className = cls;
    img.src = ChessItemArt.url(id);
    img.alt = ChessItemBook.label(id);
    img.draggable = false;
    return img;
  }
}

class ChessGearBadges {
  static readonly SIZE = 19.6;
  static readonly GAP = 2.1;
  static readonly DROP = 2;
  static readonly CELL_PX = 96;
  static readonly COLUMNS = 5;
  private readonly icons = new Map<ChessGearId, Three<"InstancedMesh">>();
  private readonly counts = new Map<ChessGearId, number>();
  private used = 0;
  private readonly slots: number;

  constructor(THREE: ThreeModule, scene: Three<"Scene">, slots: number, private readonly put: (mesh: Three<"InstancedMesh">, i: number, x: number, y: number, w: number, h: number) => void) {
    const B = ChessGearBadges;
    this.slots = slots;
    const texture = new THREE.CanvasTexture(ChessGearBadges.paintAtlas());
    texture.colorSpace = THREE.SRGBColorSpace;
    const look = new THREE.MeshBasicMaterial({ map: texture, depthTest: false, depthWrite: false, transparent: true, toneMapped: false });
    const rows = Math.ceil(ChessItemBook.GEARS.length / B.COLUMNS);
    ChessItemBook.GEARS.forEach((id, i) => {
      const shape = new THREE.PlaneGeometry(1, 1);
      shape.translate(0.5, 0.5, 0);
      const uv = shape.attributes.uv, col = i % B.COLUMNS, row = Math.floor(i / B.COLUMNS);
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) / B.COLUMNS, 1 - (row + 1 - uv.getY(k)) / rows);
      const mesh = new THREE.InstancedMesh(shape, look, slots);
      mesh.frustumCulled = false;
      mesh.renderOrder = 28;
      mesh.count = 0;
      scene.add(mesh);
      this.icons.set(id, mesh);
      this.counts.set(id, 0);
    });
  }

  static paintAtlas(): HTMLCanvasElement {
    const B = ChessGearBadges, rows = Math.ceil(ChessItemBook.GEARS.length / B.COLUMNS);
    const canvas = document.createElement("canvas");
    canvas.width = B.COLUMNS * B.CELL_PX;
    canvas.height = rows * B.CELL_PX;
    const ctx = canvas.getContext("2d");
    if (!ctx) return canvas;
    ChessItemBook.GEARS.forEach((id, i) => {
      const col = i % B.COLUMNS, row = Math.floor(i / B.COLUMNS);
      ChessItemArt.paint(ctx, id, col * B.CELL_PX, row * B.CELL_PX, B.CELL_PX);
    });
    return canvas;
  }

  begin(): void {
    this.used = 0;
    this.counts.forEach((_, id) => this.counts.set(id, 0));
  }

  add(items: readonly ChessGearId[], below: number): void {
    const B = ChessGearBadges, span = items.length * B.SIZE + (items.length - 1) * B.GAP;
    const y = below - B.DROP - B.SIZE;
    items.forEach((id, i) => {
      const mesh = this.icons.get(id);
      const n = this.counts.get(id) ?? 0;
      if (!mesh || this.used >= this.slots || n >= this.slots) return;
      const x = -span / 2 + i * (B.SIZE + B.GAP);
      this.put(mesh, n, x, y, B.SIZE, B.SIZE);
      this.counts.set(id, n + 1);
      this.used++;
    });
  }

  finish(): void {
    this.icons.forEach((mesh, id) => ChessGearBadges.close(mesh, this.counts.get(id) ?? 0));
  }

  private static close(mesh: Three<"InstancedMesh">, count: number): void {
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  }
}

class ChessStarShape {
  static make(THREE: ThreeModule, outer: number, inner: number): Three<"ShapeGeometry"> {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? inner : outer, a = Math.PI / 2 + i * Math.PI / 5;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  }
}

class ChessBarBatch {
  static readonly SLOTS = 40;
  static readonly WIDTH = 60;
  static readonly HP_H = 7;
  static readonly MANA_H = 3.5;
  static readonly GAP = 1;
  static readonly PAD = 1.5;
  static readonly LIFT = 26;
  static readonly STAR_R = 8.5;
  static readonly STAR_GAP = 14;
  static readonly STAR_BACK = 0x2A1E0C;
  static readonly STAR_LIFT = 2.5;
  static readonly SHIELD_OPACITY = 0.85;
  static readonly SMALL_TICK = 100;
  static readonly BIG_TICK = 1000;
  static readonly TICK_SLOTS = 2400;
  static readonly SMALL_TICK_W = 0.5;
  static readonly BIG_TICK_W = 1;
  static readonly SMALL_TICK_SHARE = 0.45;
  private readonly back: Three<"InstancedMesh">;
  private readonly hp: Three<"InstancedMesh">;
  private readonly shield: Three<"InstancedMesh">;
  private readonly mana: Three<"InstancedMesh">;
  private readonly smallTick: Three<"InstancedMesh">;
  private readonly bigTick: Three<"InstancedMesh">;
  private readonly starBack: Three<"InstancedMesh">;
  private readonly star: Three<"InstancedMesh">;
  private readonly matrix: Three<"Matrix4">;
  private readonly spot: Three<"Vector3">;
  private readonly size: Three<"Vector3">;
  private readonly right: Three<"Vector3">;
  private readonly up: Three<"Vector3">;
  private readonly anchor: Three<"Vector3">;
  private readonly color: Three<"Color">;
  private readonly badges: ChessGearBadges;
  private readonly badgeBase: Three<"Vector3">;
  private readonly badgeTurn: Three<"Quaternion">;

  constructor(private readonly THREE: ThreeModule, scene: Three<"Scene">, private readonly camera: Three<"Camera">) {
    const plane = new THREE.PlaneGeometry(1, 1);
    plane.translate(0.5, 0.5, 0);
    const make = (shape: Three<"PlaneGeometry"> | Three<"ShapeGeometry">, color: number, order: number, slots: number, opacity = 1): Three<"InstancedMesh"> => {
      const mesh = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true, opacity }), slots);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    const B = ChessBarBatch, starSlots = B.SLOTS * 3;
    this.back = make(plane, ChessPalette.BAR_BACK, 20, B.SLOTS);
    this.hp = make(plane, 0xffffff, 21, B.SLOTS);
    this.mana = make(plane, ChessPalette.MANA, 21, B.SLOTS);
    this.shield = make(plane, 0xffffff, 22, B.SLOTS, B.SHIELD_OPACITY);
    this.smallTick = make(plane, ChessPalette.BAR_BACK, 23, B.TICK_SLOTS, 0.75);
    this.bigTick = make(plane, ChessPalette.BAR_BACK, 23, B.SLOTS * 8);
    this.starBack = make(ChessStarShape.make(THREE, B.STAR_R + 2.2, (B.STAR_R + 2.2) * 0.5), B.STAR_BACK, 24, starSlots);
    this.star = make(ChessStarShape.make(THREE, B.STAR_R, B.STAR_R * 0.48), 0xffffff, 25, starSlots);
    this.matrix = new THREE.Matrix4();
    this.spot = new THREE.Vector3();
    this.size = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.up = new THREE.Vector3();
    this.anchor = new THREE.Vector3();
    this.color = new THREE.Color();
    this.badgeBase = new THREE.Vector3();
    this.badgeTurn = new THREE.Quaternion();
    this.badges = new ChessGearBadges(THREE, scene, B.SLOTS * 3, (mesh, i, x, y, w, h) => this.put(mesh, i, this.badgeBase, x, y, w, h, this.badgeTurn));
  }

  draw(rows: readonly ChessBarRow[], flip: ChessTeam = 0): void {
    const B = ChessBarBatch, turn = this.camera.quaternion;
    this.right.set(1, 0, 0).applyQuaternion(turn);
    this.up.set(0, 1, 0).applyQuaternion(turn);
    const base = this.anchor;
    let n = 0, s = 0, small = 0, big = 0, guard = 0;
    this.badgeTurn.copy(turn);
    this.badges.begin();
    for (const { view, fighter, stars, items } of rows) {
      if (n >= B.SLOTS || !view.alive || !view.root.visible) continue;
      base.copy(view.root.position);
      base.y += view.height + B.LIFT;
      const bottom = 0, left = -B.WIDTH / 2;
      const hpY = bottom + B.MANA_H + B.GAP, topY = hpY + B.HP_H;
      this.put(this.back, n, base, left - B.PAD, bottom - B.PAD, B.WIDTH + B.PAD * 2, topY - bottom + B.PAD * 2, turn);
      this.put(this.hp, n, base, left, hpY, B.WIDTH * ChessBarBatch.share(fighter.hp, fighter.maxHp), B.HP_H, turn);
      this.hp.setColorAt(n, this.color.setHex(ChessPalette.TEAM[(fighter.team ^ flip) as ChessTeam]));
      this.put(this.mana, n, base, left, bottom, B.WIDTH * ChessBarBatch.share(fighter.mana, fighter.manaMax), B.MANA_H, turn);
      n++;
      if (items.length) {
        this.badgeBase.copy(base);
        this.badges.add(items, bottom - B.PAD);
      }
      if (fighter.shield > 0 && fighter.maxHp > 0) this.put(this.shield, guard++, base, left, hpY, B.WIDTH * ChessBarBatch.share(fighter.shield, fighter.maxHp), B.HP_H, turn);
      for (let mark = B.SMALL_TICK; fighter.maxHp > 0 && mark < fighter.maxHp; mark += B.SMALL_TICK) {
        const x = left + B.WIDTH * mark / fighter.maxHp;
        if (mark % B.BIG_TICK === 0) {
          if (big < this.bigTick.instanceMatrix.count) this.put(this.bigTick, big++, base, x - B.BIG_TICK_W / 2, hpY, B.BIG_TICK_W, B.HP_H, turn);
        } else if (small < B.TICK_SLOTS) {
          this.put(this.smallTick, small++, base, x - B.SMALL_TICK_W / 2, topY - B.HP_H * B.SMALL_TICK_SHARE, B.SMALL_TICK_W, B.HP_H * B.SMALL_TICK_SHARE, turn);
        }
      }
      const tint = ChessStarRank.COLOR[stars] ?? 0xffffff;
      for (let i = 0; i < stars; i++) {
        const x = left + B.STAR_R + i * B.STAR_GAP, y = topY + B.PAD + B.STAR_R + B.STAR_LIFT;
        this.put(this.starBack, s, base, x, y, 1, 1, turn);
        this.put(this.star, s, base, x, y, 1, 1, turn);
        this.star.setColorAt(s, this.color.setHex(tint));
        s++;
      }
    }
    this.finish(this.back, n);
    this.finish(this.hp, n);
    this.finish(this.mana, n);
    this.finish(this.shield, guard);
    this.finish(this.smallTick, small);
    this.finish(this.bigTick, big);
    this.finish(this.starBack, s);
    this.finish(this.star, s);
    this.badges.finish();
    if (this.hp.instanceColor) this.hp.instanceColor.needsUpdate = true;
    if (this.star.instanceColor) this.star.instanceColor.needsUpdate = true;
  }

  static share(value: number, max: number): number {
    return max > 0 ? Math.max(0.001, Math.min(1, value / max)) : 0.001;
  }

  private finish(mesh: Three<"InstancedMesh">, count: number): void {
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  }

  private put(mesh: Three<"InstancedMesh">, i: number, base: Three<"Vector3">, dx: number, y: number, w: number, h: number, turn: Three<"Quaternion">): void {
    this.spot.copy(base).addScaledVector(this.right, dx).addScaledVector(this.up, y);
    this.matrix.compose(this.spot, turn, this.size.set(w, h, 1));
    mesh.setMatrixAt(i, this.matrix);
  }
}

class ChessRankUpBurst {
  static readonly SECONDS = 1.1;
  readonly root: Three<"Group">;
  private readonly pillar: Three<"Mesh">;
  private readonly ring: Three<"Mesh">;
  private readonly glow: Three<"Mesh">;
  private age = Infinity;

  constructor(THREE: ThreeModule, column: Three<"CylinderGeometry">, band: Three<"RingGeometry">, disc: Three<"CircleGeometry">) {
    const additive = (): Three<"MeshBasicMaterial"> => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.root = new THREE.Group();
    this.pillar = new THREE.Mesh(column, additive());
    this.ring = new THREE.Mesh(band, additive());
    this.glow = new THREE.Mesh(disc, additive());
    this.ring.rotation.x = this.glow.rotation.x = -Math.PI / 2;
    this.ring.position.y = 3;
    this.glow.position.y = 2;
    this.root.add(this.pillar, this.ring, this.glow);
    this.root.visible = false;
  }

  get busy(): boolean { return this.age < ChessRankUpBurst.SECONDS; }

  start(spot: ChessWorldSpot, star: number): void {
    this.age = 0;
    const tint = ChessStarRank.COLOR[star] ?? 0xFFC93C;
    for (const mesh of [this.pillar, this.ring, this.glow]) (mesh.material as Three<"MeshBasicMaterial">).color.setHex(tint);
    this.root.position.set(spot.x, 0, spot.z);
    this.root.scale.setScalar(star >= 3 ? 1.35 : 1);
    this.root.visible = true;
  }

  step(dt: number): void {
    if (!this.busy) return;
    this.age += dt;
    const k = Math.min(1, this.age / ChessRankUpBurst.SECONDS), fade = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
    this.pillar.scale.set(1 - k * 0.6, 0.4 + k * 1.2, 1 - k * 0.6);
    this.pillar.position.y = this.pillar.scale.y * 90;
    (this.pillar.material as Three<"MeshBasicMaterial">).opacity = fade * 0.75;
    this.ring.scale.setScalar(0.4 + k * 1.6);
    (this.ring.material as Three<"MeshBasicMaterial">).opacity = fade;
    (this.glow.material as Three<"MeshBasicMaterial">).opacity = fade * 0.5;
    if (k >= 1) this.root.visible = false;
  }

  showForWarm(): void {
    this.root.visible = true;
    for (const mesh of [this.pillar, this.ring, this.glow]) (mesh.material as Three<"MeshBasicMaterial">).opacity = 0.01;
  }

  hide(): void {
    this.root.visible = false;
    this.age = Infinity;
  }
}

class ChessRankUpFx {
  static readonly COUNT = 3;
  private readonly bursts: ChessRankUpBurst[] = [];
  private next = 0;

  constructor(THREE: ThreeModule, scene: Three<"Scene">) {
    const column = new THREE.CylinderGeometry(34, 46, 180, 20, 1, true), band = new THREE.RingGeometry(40, 52, 40), disc = new THREE.CircleGeometry(60, 32);
    for (let i = 0; i < ChessRankUpFx.COUNT; i++) {
      const burst = new ChessRankUpBurst(THREE, column, band, disc);
      scene.add(burst.root);
      this.bursts.push(burst);
    }
  }

  play(spot: ChessWorldSpot, star: number): void {
    const burst = this.bursts.find((b) => !b.busy) || this.bursts[this.next++ % this.bursts.length];
    burst.start(spot, star);
  }

  update(dt: number): void {
    for (const burst of this.bursts) burst.step(dt);
  }

  warmRoots(): Three<"Group">[] {
    for (const burst of this.bursts) burst.showForWarm();
    return [this.bursts[0].root];
  }

  settle(): void {
    for (const burst of this.bursts) burst.hide();
  }
}

class ChessFinisherFx {
  static readonly SPARKS = 10;
  static readonly GATHER = 0.55;
  static readonly THROW = 0.45;
  static readonly FLASH = 0.35;
  static readonly CHEST = 70;
  static readonly SPARK_LIFT = 40;
  static readonly ARC = 120;
  static readonly COLOR = 0xFFD45C;
  private readonly sparks: Three<"Mesh">[] = [];
  private readonly origins: { x: number; z: number }[] = [];
  private readonly orb: Three<"Mesh">;
  private readonly flash: Three<"Mesh">;
  private readonly from: Three<"Vector3">;
  private readonly to: Three<"Vector3">;
  private count = 0;
  private power = 1;
  private age = Infinity;
  private landed = true;
  private onThrow: (() => void) | null = null;
  private onHit: (() => void) | null = null;

  constructor(THREE: ThreeModule, scene: Three<"Scene">) {
    const additive = (): Three<"MeshBasicMaterial"> => new THREE.MeshBasicMaterial({ color: ChessFinisherFx.COLOR, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    const ball = new THREE.SphereGeometry(1, 12, 8);
    const sparkLook = additive();
    for (let i = 0; i < ChessFinisherFx.SPARKS; i++) {
      const spark = new THREE.Mesh(ball, sparkLook);
      spark.scale.setScalar(9);
      spark.visible = false;
      scene.add(spark);
      this.sparks.push(spark);
      this.origins.push({ x: 0, z: 0 });
    }
    this.orb = new THREE.Mesh(ball, additive());
    this.flash = new THREE.Mesh(ball, additive());
    this.orb.visible = this.flash.visible = false;
    scene.add(this.orb, this.flash);
    this.from = new THREE.Vector3();
    this.to = new THREE.Vector3();
  }

  get busy(): boolean { return this.age < ChessFinisherFx.GATHER + ChessFinisherFx.THROW + ChessFinisherFx.FLASH; }
  get spots(): { x: number; z: number }[] { return this.origins; }

  start(count: number, from: Three<"Vector3">, to: Three<"Vector3">, damage: number, onThrow: () => void, onHit: () => void): void {
    this.count = Math.min(count, ChessFinisherFx.SPARKS);
    this.from.copy(from).setY(from.y + ChessFinisherFx.CHEST);
    this.to.copy(to).setY(to.y + ChessFinisherFx.CHEST);
    this.power = Math.min(2.2, 0.8 + damage * 0.08);
    this.onThrow = onThrow;
    this.onHit = onHit;
    this.landed = false;
    this.age = 0;
  }

  update(dt: number): void {
    if (!this.busy) return;
    const F = ChessFinisherFx;
    const before = this.age;
    this.age += dt;
    const gather = Math.min(1, this.age / F.GATHER);
    for (let i = 0; i < this.sparks.length; i++) {
      const spark = this.sparks[i];
      spark.visible = i < this.count && gather < 1;
      if (!spark.visible) continue;
      const o = this.origins[i], k = gather * gather;
      spark.position.set(o.x + (this.from.x - o.x) * k, F.SPARK_LIFT + (this.from.y - F.SPARK_LIFT) * k + Math.sin(gather * Math.PI) * F.ARC * 0.5, o.z + (this.from.z - o.z) * k);
    }
    const held = this.age < F.GATHER ? gather : 1;
    const flight = Math.max(0, Math.min(1, (this.age - F.GATHER) / F.THROW));
    if (before < F.GATHER && this.age >= F.GATHER && this.onThrow) this.onThrow();
    this.orb.visible = flight < 1 && this.count > 0;
    this.orb.scale.setScalar((6 + 12 * held) * this.power);
    if (flight <= 0) this.orb.position.copy(this.from);
    else this.orb.position.set(this.from.x + (this.to.x - this.from.x) * flight, this.from.y + (this.to.y - this.from.y) * flight + Math.sin(flight * Math.PI) * F.ARC, this.from.z + (this.to.z - this.from.z) * flight);
    const flashAge = this.age - F.GATHER - F.THROW;
    if (flashAge >= 0 && !this.landed) {
      this.landed = true;
      if (this.onHit) this.onHit();
    }
    this.flash.visible = flashAge >= 0 && flashAge < F.FLASH;
    if (this.flash.visible) {
      const k = flashAge / F.FLASH;
      this.flash.position.copy(this.to);
      this.flash.scale.setScalar((20 + 50 * k) * this.power);
      (this.flash.material as Three<"MeshBasicMaterial">).opacity = 1 - k;
    }
  }

  showForWarm(): void {
    this.orb.visible = this.flash.visible = this.sparks[0].visible = true;
  }

  settle(): void {
    this.age = Infinity;
    this.orb.visible = this.flash.visible = false;
    for (const spark of this.sparks) spark.visible = false;
  }
}

class ChessBoardView {
  static readonly TILE_SCALE = ChessBoardGeometry.CELL / 2 * 0.97;
  static readonly BENCH_WIDE = 0.8;
  readonly tiles: Three<"InstancedMesh">;

  constructor(private readonly libs: ThreeLibs, private readonly shelf: ChessAssetShelf, scene: Three<"Scene">) {
    const THREE = libs.THREE;
    this.tiles = this.buildTiles();
    scene.add(this.tiles, this.buildBench());
    new ChessArenaMap(THREE, shelf.board).build(scene);
  }

  private firstMesh(root: Three<"Object3D">): Three<"Mesh"> {
    let found: Three<"Mesh"> | null = null;
    root.traverse((node) => {
      const mesh = node as Three<"Mesh">;
      if (!found && mesh.isMesh) found = mesh;
    });
    if (!found) throw new Error("타일 모델이 비어 있음");
    return found;
  }

  private buildTiles(): Three<"InstancedMesh"> {
    const THREE = this.libs.THREE, source = this.firstMesh(this.shelf.board.hex_grass);
    const old = source.material as Three<"MeshStandardMaterial">;
    const material = new THREE.MeshLambertMaterial({ map: old.map });
    const tiles = new THREE.InstancedMesh(source.geometry, material, ChessHex.CELLS);
    const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), size = new THREE.Vector3().setScalar(ChessBoardView.TILE_SCALE), color = new THREE.Color(), tint = new THREE.Color();
    for (let cell = 0; cell < ChessHex.CELLS; cell++) {
      const spot = ChessBoardGeometry.spot(cell), row = ChessHex.row(cell), team = row < ChessHex.ROWS / 2 ? 0 : 1;
      matrix.compose(new THREE.Vector3(spot.x, 0, spot.z), turn, size);
      tiles.setMatrixAt(cell, matrix);
      color.setHex((row + ChessHex.col(cell)) % 2 ? ChessPalette.TILE_DARK : ChessPalette.TILE_LIGHT).multiply(tint.setHex(ChessPalette.HALF_TINT[team]));
      tiles.setColorAt(cell, color);
    }
    tiles.receiveShadow = true;
    return tiles;
  }

  private buildBench(): Three<"InstancedMesh"> {
    const THREE = this.libs.THREE, source = this.firstMesh(this.shelf.board.hex_grass), slots = ChessBalance.BENCH_SLOTS;
    const old = source.material as Three<"MeshStandardMaterial">;
    const bench = new THREE.InstancedMesh(source.geometry, new THREE.MeshLambertMaterial({ map: old.map }), slots);
    const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), s = ChessBoardView.TILE_SCALE, size = new THREE.Vector3(s * ChessBoardView.BENCH_WIDE, s, s * ChessBoardView.BENCH_WIDE), color = new THREE.Color();
    for (let slot = 0; slot < slots; slot++) {
      const spot = ChessBoardGeometry.benchSpot(slot);
      matrix.compose(new THREE.Vector3(spot.x, 0, spot.z), turn, size);
      bench.setMatrixAt(slot, matrix);
      bench.setColorAt(slot, color.setHex(slot % 2 ? ChessPalette.BENCH_TILE : ChessPalette.BENCH_TILE_LIGHT));
    }
    bench.receiveShadow = true;
    return bench;
  }
}

class ChessFxHost implements ArenaFxHost {
  static readonly METEOR_TOP = 460;
  readonly bladeStormRadius = 150;
  private readonly dir: Three<"Vector3">;

  constructor(readonly THREE: ThreeModule, private readonly stage: Three<"Scene">, private readonly renderer: Three<"WebGLRenderer">, private readonly lite: () => boolean) {
    this.dir = new THREE.Vector3(0.35, 1, -0.15).normalize();
  }

  noise(): Three<"Texture"> { return ArenaNoiseTexture.texture(this.THREE); }
  scene(): Three<"Scene"> { return this.stage; }
  pixelScale(): number { return this.renderer.domElement.height * 0.5; }
  isLite(): boolean { return this.lite(); }
  meteorPath(): { dir: Three<"Vector3">; top: number } { return { dir: this.dir, top: ChessFxHost.METEOR_TOP }; }
}

abstract class ChessFxCue {
  protected age = 0;

  constructor(protected readonly seconds: number) {}

  step(dt: number, nowMs: number): boolean {
    this.age += dt;
    const k = Math.min(1, this.age / this.seconds);
    this.paint(k, nowMs);
    if (k < 1) return false;
    this.finish();
    return true;
  }

  protected abstract paint(k: number, nowMs: number): void;
  abstract finish(): void;
}

class ChessSwingCue extends ChessFxCue {
  constructor(private readonly pool: ArcBladePool | ThrustBladePool, private readonly vis: BladeTrailVis, seconds: number) {
    super(seconds);
  }
  protected paint(k: number): void { this.pool.paint(this.vis, k * 0.9); }
  finish(): void { this.pool.give(this.vis); }
}

class ChessPoolCue extends ChessFxCue {
  static readonly GROW = 0.3;
  static readonly FADE = 0.45;
  constructor(private readonly pool: ToxicPoolPool, private readonly vis: ToxicPoolVis, seconds: number) {
    super(seconds);
  }
  protected paint(k: number, nowMs: number): void {
    const left = (1 - k) * this.seconds;
    this.pool.paint(this.vis, Math.min(1, this.age / ChessPoolCue.GROW), Math.min(1, left / ChessPoolCue.FADE), nowMs);
  }
  finish(): void { this.pool.give(this.vis); }
}

class ChessStarCue extends ChessFxCue {
  static readonly LINGER = 0.4;
  constructor(private readonly pool: StarfallPool, private readonly vis: StarfallVis, private readonly fall: number) {
    super(fall + ChessStarCue.LINGER);
  }
  protected paint(k: number, nowMs: number): void { this.pool.paint(this.vis, Math.min(1, this.age / this.fall), nowMs); }
  finish(): void { this.pool.give(this.vis); }
}

class ChessDomainCue extends ChessFxCue {
  static readonly GROW = 0.25;
  static readonly FADE = 0.4;
  constructor(private readonly pool: DomainPool, private readonly vis: DomainVis, private readonly spot: ChessWorldSpot, private readonly radius: number, seconds: number) {
    super(seconds);
  }
  protected paint(k: number, nowMs: number): void {
    const left = (1 - k) * this.seconds, fade = Math.min(1, this.age / ChessDomainCue.GROW, left / ChessDomainCue.FADE);
    this.pool.paint(this.vis, this.spot.x, this.spot.z, this.radius, fade, nowMs);
  }
  finish(): void { this.pool.give(this.vis); }
}

class ChessLungeCue extends ChessFxCue {
  constructor(private readonly pool: LungeBandPool, private readonly vis: LungeBandVis) {
    super(0.55);
  }
  protected paint(k: number, nowMs: number): void { this.pool.paint(this.vis, k, nowMs); }
  finish(): void { this.pool.give(this.vis); }
}

class ChessAuraCue extends ChessFxCue {
  static readonly FADE = 0.25;
  private lastMs = 0;
  constructor(private readonly handle: SkillAuraHandle, seconds: number) {
    super(seconds);
  }
  protected paint(k: number, nowMs: number): void {
    this.lastMs = nowMs;
    this.handle.update(this.age < this.seconds - ChessAuraCue.FADE, nowMs);
  }
  finish(): void {
    this.handle.update(false, this.lastMs);
    this.handle.release();
  }
}

class ChessShotCue extends ChessFxCue {
  static readonly HEIGHT = 55;
  static readonly SPIN = 18;
  constructor(private readonly shot: Three<"Group">, private readonly shelf: Three<"Group">[], private readonly from: ChessWorldSpot, private readonly to: ChessWorldSpot, scene: Three<"Scene">, seconds: number, private readonly arc: number, private readonly spins: boolean) {
    super(Math.max(0.05, seconds));
    shot.rotation.y = -ChessBoardGeometry.angle(from, to);
    shot.visible = true;
    scene.add(shot);
    this.paint(0);
  }
  protected paint(k: number): void {
    this.shot.position.set(this.from.x + (this.to.x - this.from.x) * k, ChessShotCue.HEIGHT + Math.sin(k * Math.PI) * this.arc, this.from.z + (this.to.z - this.from.z) * k);
    if (this.spins && this.shot.children[0]) this.shot.children[0].rotation.y = this.age * ChessShotCue.SPIN;
  }
  finish(): void {
    this.shot.removeFromParent();
    this.shelf.push(this.shot);
  }
}

class ChessShotModels {
  static readonly SPINNING: readonly ChessShotKind[] = ["blade", "wrench", "flask"];

  constructor(private readonly THREE: ThreeModule, private readonly orbs: OrbShotMaker) {}

  private solid(shape: ArenaFxShape, color: number): Three<"Mesh"> {
    return new this.THREE.Mesh(shape, new this.THREE.MeshBasicMaterial({ color }));
  }

  private glow(shape: ArenaFxShape, color: number, opacity: number): Three<"Mesh"> {
    return new this.THREE.Mesh(shape, new this.THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  }

  build(kind: ChessShotKind): Three<"Group"> {
    const T = this.THREE, group = new T.Group(), body = new T.Group();
    group.add(body);
    switch (kind) {
      case "arrow": body.add(this.solid(new T.BoxGeometry(46, 2.4, 2.4), 0xFFF2C8)); break;
      case "snipe":
        body.add(this.solid(new T.BoxGeometry(70, 3, 3), 0xFFFFFF));
        body.add(this.glow(new T.BoxGeometry(140, 9, 9), 0xFFE7A0, 0.35));
        break;
      case "flask":
        body.add(this.solid(new T.SphereGeometry(9, 10, 8), 0x7CD957));
        body.add(this.solid(new T.CylinderGeometry(3, 3, 8, 6), 0xC9B48A).translateY(10));
        break;
      case "fire":
        body.add(this.solid(new T.SphereGeometry(10, 10, 8), 0xFFD36B));
        body.add(this.glow(new T.SphereGeometry(20, 10, 8), 0xFF6A2B, 0.55));
        break;
      case "vine":
        body.add(this.solid(new T.BoxGeometry(34, 4, 4), 0x4E9E3A));
        body.add(this.solid(new T.SphereGeometry(7, 8, 6), 0x8FE36A).translateX(16));
        break;
      case "blade": body.add(this.solid(new T.BoxGeometry(30, 2, 9), 0xDDE6F0)); break;
      case "wrench":
        body.add(this.solid(new T.BoxGeometry(30, 5, 5), 0xB0B6BC));
        body.add(this.solid(new T.BoxGeometry(8, 5, 14), 0xB0B6BC).translateX(14));
        break;
      case "chain":
        body.add(this.solid(new T.BoxGeometry(60, 3, 3), 0x8A8F99));
        body.add(this.solid(new T.BoxGeometry(10, 4, 12), 0x5D626B).translateX(30));
        break;
      case "necro": case "frost": this.orbs.attachTo(body, kind); break;
      default: break;
    }
    return group;
  }
}

class ChessShotShelf {
  static readonly EACH = 10;
  static readonly KINDS: readonly ChessShotKind[] = ["arrow", "necro", "frost", "flask", "fire", "vine", "blade", "wrench", "chain", "snipe"];
  private readonly free: Record<ChessShotKind, Three<"Group">[]> = { arrow: [], necro: [], frost: [], flask: [], fire: [], vine: [], blade: [], wrench: [], chain: [], snipe: [], none: [] };

  constructor(THREE: ThreeModule, orbs: OrbShotMaker) {
    const models = new ChessShotModels(THREE, orbs);
    for (const kind of ChessShotShelf.KINDS) for (let i = 0; i < ChessShotShelf.EACH; i++) this.free[kind].push(models.build(kind));
  }

  take(kind: ChessShotKind): { shot: Three<"Group">; shelf: Three<"Group">[] } | null {
    const shelf = this.free[kind], shot = shelf.pop();
    return shot ? { shot, shelf } : null;
  }

  samples(): Three<"Group">[] {
    return ChessShotShelf.KINDS.map((kind) => this.free[kind][0]);
  }
}

class ChessFxDirector {
  static readonly PREFILL = { arcBlades: 16, thrustBlades: 10, auras: 4 };
  enabled = true;
  readonly views: ArenaFxViews;
  private readonly shots: ChessShotShelf;
  private readonly cues: ChessFxCue[] = [];
  private seed = 0;

  constructor(private readonly THREE: ThreeModule, private readonly scene: Three<"Scene">, host: ChessFxHost) {
    const views = this.views = new ArenaFxViews(host), P = ChessFxDirector.PREFILL;
    views.prefillForMatch({ toxicPools: 10, domains: 2, starfalls: 8, stealthBursts: 2 });
    views.arcBlades.prefill(P.arcBlades);
    views.thrustBlades.prefill(P.thrustBlades);
    for (const pool of [views.guardAuras, views.berserkAuras, views.bladeStormAuras, views.stealthVeils]) pool.prefill(P.auras);
    this.shots = new ChessShotShelf(THREE, views.orbs);
  }

  get active(): number { return this.cues.length; }

  warmRoots(): Three<"Group">[] {
    return this.views.warmSamples().concat(this.shots.samples());
  }

  private nextSeed(): number { return (this.seed++ % 17) / 17; }

  swing(at: ChessWorldSpot, toward: ChessWorldSpot, team: ChessTeam, radius: number, arc: number): void {
    if (!this.enabled) return;
    const pool = this.views.arcBlades;
    const vis = pool.swing(at.x, at.z, ChessBoardGeometry.angle(at, toward), radius, arc, { blade: ChessPalette.TEAM[team], trail: 34 }, this.nextSeed());
    this.cues.push(new ChessSwingCue(pool, vis, 0.45));
  }

  thrust(at: ChessWorldSpot, toward: ChessWorldSpot, blade: number, length: number, width: number): void {
    if (!this.enabled) return;
    const pool = this.views.thrustBlades;
    const vis = pool.thrust(at.x, at.z, ChessBoardGeometry.angle(at, toward), length, width, { blade, trail: 26 }, this.nextSeed());
    this.cues.push(new ChessSwingCue(pool, vis, 0.4));
  }

  shoot(kind: ChessShotKind, from: ChessWorldSpot, to: ChessWorldSpot, seconds: number, arc: number): void {
    if (!this.enabled || kind === "none") return;
    const got = this.shots.take(kind);
    if (got) this.cues.push(new ChessShotCue(got.shot, got.shelf, from, to, this.scene, seconds, arc, ChessShotModels.SPINNING.indexOf(kind) >= 0));
  }

  pool(at: ChessWorldSpot, radius: number, fog: boolean, hex: number, seconds: number): void {
    if (!this.enabled) return;
    const pool = this.views.toxicPools;
    this.cues.push(new ChessPoolCue(pool, pool.spawn(at.x, at.z, radius, fog, hex), seconds));
  }

  star(at: ChessWorldSpot, team: ChessTeam, stuns: boolean, radius: number, fall: number): void {
    if (!this.enabled) return;
    const pool = this.views.starfalls;
    this.cues.push(new ChessStarCue(pool, pool.spawn(at.x, at.z, radius, stuns, ChessPalette.TEAM[team]), Math.max(0.2, fall)));
  }

  domain(at: ChessWorldSpot, radius: number, seconds: number): void {
    if (!this.enabled) return;
    const pool = this.views.domains;
    this.cues.push(new ChessDomainCue(pool, pool.spawn(), at, radius, Math.max(0.6, seconds)));
  }

  lunge(at: ChessWorldSpot, toward: ChessWorldSpot): void {
    if (!this.enabled) return;
    const pool = this.views.lungeBands, length = Math.hypot(toward.x - at.x, toward.z - at.z) + ChessBoardGeometry.CELL * 0.5;
    this.cues.push(new ChessLungeCue(pool, pool.spawn(at.x, at.z, ChessBoardGeometry.angle(at, toward), length, 70)));
  }

  aura(pool: SkillAuraPool, root: Three<"Object3D">, seconds: number): void {
    if (!this.enabled) return;
    this.cues.push(new ChessAuraCue(pool.attachTo(root), Math.max(0.5, seconds)));
  }

  burst(at: ChessWorldSpot): void {
    if (this.enabled) this.views.stealthBursts.burst(at.x, at.z);
  }

  update(dt: number, nowMs: number): void {
    this.views.tick(nowMs);
    for (let i = this.cues.length - 1; i >= 0; i--) if (this.cues[i].step(dt, nowMs)) this.cues.splice(i, 1);
  }

  clear(): void {
    for (const cue of this.cues.splice(0)) cue.finish();
  }
}

interface ChessCueStage {
  readonly fx: ChessFxDirector;
  readonly from: ChessWorldSpot;
  readonly to: ChessWorldSpot;
  readonly radius: number;
  readonly seconds: number;
  readonly team: ChessTeam;
  readonly shot: ChessShotKind;
  readonly root: Three<"Object3D">;
}

abstract class ChessCueLook {
  static readonly SMALL_RING = 75;
  abstract show(s: ChessCueStage): void;
  protected reach(s: ChessCueStage): number { return Math.hypot(s.to.x - s.from.x, s.to.z - s.from.z); }
}

class ChessMissileLook extends ChessCueLook {
  constructor(private readonly kind: ChessShotKind | null, private readonly arc: number) { super(); }
  show(s: ChessCueStage): void { s.fx.shoot(this.kind ?? s.shot, s.from, s.to, s.seconds, this.arc); }
}

class ChessTwinLook extends ChessCueLook {
  static readonly GAP = 12;
  show(s: ChessCueStage): void {
    const angle = ChessBoardGeometry.angle(s.from, s.to), ox = -Math.sin(angle) * ChessTwinLook.GAP, oz = Math.cos(angle) * ChessTwinLook.GAP;
    for (const side of [1, -1]) s.fx.shoot("arrow", { x: s.from.x + ox * side, z: s.from.z + oz * side }, { x: s.to.x + ox * side, z: s.to.z + oz * side }, s.seconds, 10);
  }
}

class ChessFallLook extends ChessCueLook {
  constructor(private readonly stuns: boolean, private readonly smallest: number) { super(); }
  show(s: ChessCueStage): void { s.fx.star(s.to, s.team, this.stuns, Math.max(this.smallest, s.radius), s.seconds); }
}

class ChessSlashLook extends ChessCueLook {
  show(s: ChessCueStage): void { s.fx.swing(s.from, s.to, s.team, 95, 1.7); }
}

class ChessRingLook extends ChessCueLook {
  show(s: ChessCueStage): void { s.fx.swing(s.to, s.from, s.team, Math.max(ChessCueLook.SMALL_RING, s.radius), Math.PI * 2); }
}

class ChessThrustLook extends ChessCueLook {
  constructor(private readonly blade: number | null, private readonly width: number) { super(); }
  show(s: ChessCueStage): void {
    s.fx.thrust(s.from, s.to, this.blade ?? ChessPalette.TEAM[s.team], this.reach(s) + ChessBoardGeometry.CELL * 0.5, Math.max(this.width, s.radius > 0 ? ChessBoardGeometry.CELL : 0));
  }
}

class ChessLungeLook extends ChessCueLook {
  show(s: ChessCueStage): void { s.fx.lunge(s.from, s.to); }
}

class ChessGroundLook extends ChessCueLook {
  constructor(private readonly fog: boolean, private readonly hex: number | null, private readonly shortest: number) { super(); }
  show(s: ChessCueStage): void {
    s.fx.pool(s.to, Math.max(ChessCueLook.SMALL_RING, s.radius), this.fog, this.hex ?? ChessPalette.TEAM[s.team], Math.max(this.shortest, s.seconds));
  }
}

class ChessBlizzardLook extends ChessCueLook {
  static readonly ICE = 0x9FE3FF;
  show(s: ChessCueStage): void {
    s.fx.pool(s.to, s.radius, true, ChessBlizzardLook.ICE, s.seconds + 1);
    s.fx.star(s.to, s.team, true, s.radius, s.seconds);
  }
}

class ChessDomainLook extends ChessCueLook {
  show(s: ChessCueStage): void { s.fx.domain(s.to, s.radius, s.seconds); }
}

class ChessAuraLook extends ChessCueLook {
  constructor(private readonly pick: (views: ArenaFxViews) => SkillAuraPool, private readonly bursts: boolean) { super(); }
  show(s: ChessCueStage): void {
    s.fx.aura(this.pick(s.fx.views), s.root, s.seconds);
    if (this.bursts) s.fx.burst(s.from);
  }
}

class ChessCueLooks {
  static readonly WATER = 0x4FB8E8;
  static readonly LEAF = 0x6FD15A;
  static readonly BY_LOOK: Readonly<Record<ChessFxLook, ChessCueLook>> = {
    shot: new ChessMissileLook(null, 22),
    twin: new ChessTwinLook(),
    flask: new ChessMissileLook("flask", 70),
    blade: new ChessMissileLook("blade", 8),
    chain: new ChessMissileLook("chain", 4),
    snipe: new ChessMissileLook("snipe", 0),
    star: new ChessFallLook(false, 70),
    slash: new ChessSlashLook(),
    thrust: new ChessThrustLook(null, 40),
    spin: new ChessRingLook(),
    pierce: new ChessThrustLook(null, 60),
    lunge: new ChessLungeLook(),
    wave: new ChessThrustLook(ChessCueLooks.WATER, 120),
    fog: new ChessGroundLook(true, null, 1),
    splash: new ChessGroundLook(true, null, 0.8),
    grove: new ChessGroundLook(false, ChessCueLooks.LEAF, 1),
    meteor: new ChessFallLook(true, 120),
    blizzard: new ChessBlizzardLook(),
    vortex: new ChessDomainLook(),
    domain: new ChessDomainLook(),
    shock: new ChessRingLook(),
    ring: new ChessRingLook(),
    guard: new ChessAuraLook((v) => v.guardAuras, false),
    rage: new ChessAuraLook((v) => v.berserkAuras, false),
    storm: new ChessAuraLook((v) => v.bladeStormAuras, false),
    veil: new ChessAuraLook((v) => v.stealthVeils, true),
    golem: new ChessAuraLook((v) => v.guardAuras, false),
    awaken: new ChessAuraLook((v) => v.berserkAuras, false)
  };

  static of(look: ChessFxLook): ChessCueLook { return ChessCueLooks.BY_LOOK[look]; }

  static radius(cells: number): number {
    return cells > 0 ? cells * ChessBoardGeometry.CELL + ChessBoardGeometry.CELL * 0.5 : 0;
  }
}

type ChessHitTone = "damage" | "skill" | "heal" | "shield";

class ChessHitLabel {
  readonly el: HTMLDivElement;
  readonly at = { x: 0, y: 0, z: 0 };
  age = Infinity;
  drift = 0;
  scale = 1;

  constructor(layer: HTMLElement) {
    this.el = document.createElement("div");
    this.el.className = "hit-num";
    this.el.style.opacity = "0";
    layer.appendChild(this.el);
  }

  get busy(): boolean { return this.age < ChessHitNumbers.LIFE; }

  start(view: ChessPieceView, text: string, tone: ChessHitTone, drift: number): void {
    const p = view.root.position;
    this.at.x = p.x;
    this.at.y = p.y + view.height + ChessHitNumbers.LIFT;
    this.at.z = p.z;
    this.age = 0;
    this.drift = drift;
    this.scale = tone === "skill" ? ChessHitNumbers.SKILL_SCALE : 1;
    this.el.textContent = text;
    this.el.dataset.tone = tone;
  }

  hide(): void {
    this.age = Infinity;
    this.el.style.opacity = "0";
  }
}

class ChessHitBucket {
  dot = 0;
  heal = 0;
  shield = 0;
  wait = 0;

  constructor(readonly view: ChessPieceView) {}
}

class ChessHitNumbers {
  static readonly SLOTS = 48;
  static readonly LIFE = 0.85;
  static readonly RISE_PX = 30;
  static readonly POP = 0.12;
  static readonly LIFT = 34;
  static readonly SKILL_SCALE = 1.2;
  static readonly GATHER = 0.45;
  static readonly MIN = 1;
  static readonly SPREAD_PX = 14;
  private readonly layer: HTMLDivElement;
  private readonly labels: ChessHitLabel[] = [];
  private readonly buckets = new Map<number, ChessHitBucket>();
  private readonly point: Three<"Vector3">;
  private next = 0;
  private turn = 0;

  constructor(THREE: ThreeModule, private readonly camera: Three<"Camera">, canvas: HTMLCanvasElement) {
    this.point = new THREE.Vector3();
    this.layer = document.createElement("div");
    this.layer.className = "hit-layer";
    canvas.insertAdjacentElement("afterend", this.layer);
    for (let i = 0; i < ChessHitNumbers.SLOTS; i++) this.labels.push(new ChessHitLabel(this.layer));
  }

  damage(uid: number, view: ChessPieceView, amount: number, kind: ChessHitKind): void {
    if (kind === "dot") this.bucket(uid, view).dot += amount;
    else this.pop(view, amount, kind === "skill" ? "skill" : "damage");
  }

  heal(uid: number, view: ChessPieceView, amount: number): void {
    this.bucket(uid, view).heal += amount;
  }

  shield(uid: number, view: ChessPieceView, amount: number): void {
    this.bucket(uid, view).shield += amount;
  }

  clear(): void {
    this.buckets.clear();
    for (const label of this.labels) label.hide();
  }

  update(dt: number): void {
    this.buckets.forEach((b) => this.flushIfDue(b, dt));
    const w = window.innerWidth, h = window.innerHeight;
    for (const label of this.labels) {
      if (!label.busy) continue;
      label.age += dt;
      if (!label.busy) { label.hide(); continue; }
      this.point.set(label.at.x, label.at.y, label.at.z).project(this.camera);
      const k = label.age / ChessHitNumbers.LIFE;
      const x = (this.point.x + 1) / 2 * w + label.drift, y = (1 - this.point.y) / 2 * h - ChessHitNumbers.RISE_PX * Math.sqrt(k);
      const pop = label.age < ChessHitNumbers.POP ? 1.35 - 0.35 * label.age / ChessHitNumbers.POP : 1;
      label.el.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0) translate(-50%,-50%) scale(" + (pop * label.scale).toFixed(2) + ")";
      label.el.style.opacity = (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4).toFixed(2);
    }
  }

  private bucket(uid: number, view: ChessPieceView): ChessHitBucket {
    let b = this.buckets.get(uid);
    if (!b || b.view !== view) {
      b = new ChessHitBucket(view);
      this.buckets.set(uid, b);
    }
    return b;
  }

  private flushIfDue(b: ChessHitBucket, dt: number): void {
    if (b.dot + b.heal + b.shield <= 0) return;
    b.wait += dt;
    if (b.wait < ChessHitNumbers.GATHER) return;
    b.wait = 0;
    if (b.view.alive && b.view.root.visible) {
      this.pop(b.view, b.dot, "damage");
      this.pop(b.view, b.shield, "shield");
      this.pop(b.view, b.heal, "heal");
    }
    b.dot = b.heal = b.shield = 0;
  }

  private pop(view: ChessPieceView, amount: number, tone: ChessHitTone): void {
    const n = Math.round(amount);
    if (n < ChessHitNumbers.MIN) return;
    const label = this.labels[this.next];
    this.next = (this.next + 1) % this.labels.length;
    this.turn = (this.turn + 1) % 5;
    label.start(view, (tone === "heal" ? "+" : "") + n, tone, (this.turn - 2) * ChessHitNumbers.SPREAD_PX * 0.5);
  }
}

class ChessReplay {
  static readonly RESERVE: Readonly<Record<string, number>> = { minion: 4, turret: 2 };
  combat: ChessCombat | null = null;
  flip: ChessTeam = 0;
  private carry = 0;
  private read = 0;
  private hold = 0;
  protected now = 0;
  private readonly views = new Map<number, ChessPieceView>();
  private readonly starts = new Map<number, number>();
  private readonly rows: { view: ChessPieceView; fighter: ChessFighter; stars: number; items: readonly ChessGearId[] }[] = [];

  constructor(protected readonly shelf: ChessPieceShelf, protected readonly fx: ChessFxDirector, private readonly bars: ChessBarBatch, private readonly numbers: ChessHitNumbers | null = null) {}

  get playing(): boolean { return this.combat !== null && !this.combat.ended; }
  get ended(): boolean { return this.combat !== null && this.combat.ended; }
  get waiting(): boolean { return this.hold > 0; }
  get pieces(): number { return this.rows.filter((row) => row.view.alive).length; }

  survivors(team: ChessTeam, out: { x: number; z: number }[]): number {
    let n = 0;
    for (const row of this.rows) {
      if (n >= out.length) break;
      if (!row.view.alive || !row.fighter.alive || row.fighter.team !== team) continue;
      out[n].x = row.view.spot.x;
      out[n].z = row.view.spot.z;
      n++;
    }
    return n;
  }

  alive(team: ChessTeam): number {
    return this.combat ? this.combat.fighters.filter((f) => f.alive && f.team === team).length : 0;
  }

  play(combat: ChessCombat, flip: ChessTeam, hold: number): void {
    this.combat = combat;
    this.flip = flip;
    this.hold = hold;
    this.fx.clear();
    if (this.numbers) this.numbers.clear();
    this.giveBack();
    this.starts.clear();
    this.stockFor(combat);
    this.rows.length = 0;
    this.carry = 0;
    this.read = 0;
    for (const f of combat.fighters) this.place(f);
  }

  seek(seconds: number): void {
    const combat = this.combat;
    if (!combat || seconds <= 0) return;
    if (seconds <= this.hold) {
      this.hold -= seconds;
      return;
    }
    let left = seconds - this.hold;
    this.hold = 0;
    while (left >= ChessBalance.TICK && !combat.ended) {
      left -= ChessBalance.TICK;
      combat.tick(ChessBalance.TICK);
    }
    this.carry = combat.ended ? 0 : left;
    this.skipEvents();
    this.fx.clear();
    if (this.numbers) this.numbers.clear();
    for (const row of this.rows) {
      if (row.fighter.alive) row.view.lift(this.spotOf(row.fighter.cell), 0);
      else row.view.vanish();
    }
    this.bars.draw(this.rows, this.flip);
  }

  addGear(order: ChessMidGear, rank: number): boolean {
    const combat = this.combat;
    if (!combat || combat.ended || combat.time >= order.at - 1e-9) return false;
    combat.midGear(order, rank);
    return true;
  }

  resync(fresh: ChessCombat): void {
    const old = this.combat;
    if (!old) return;
    while (!fresh.ended && fresh.time < old.time - 1e-9) fresh.tick(ChessBalance.TICK);
    this.combat = fresh;
    this.read = fresh.events.length;
    for (let i = this.rows.length - 1; i >= 0; i--) {
      const row = this.rows[i], f = fresh.fighters.find((x) => x.uid === row.fighter.uid);
      if (!f) {
        this.views.delete(row.fighter.uid);
        this.shelf.give(row.view);
        this.rows.splice(i, 1);
        continue;
      }
      row.fighter = f;
      row.items = f.items;
      if (!f.alive) {
        if (row.view.alive) row.view.fall(this.now);
      } else if (!row.view.alive) {
        this.views.delete(f.uid);
        this.shelf.give(row.view);
        this.rows.splice(i, 1);
        const view = this.place(f);
        if (view) view.lift(this.spotOf(f.cell), 0);
      } else row.view.settle(this.spotOf(f.cell));
    }
    for (const f of fresh.fighters) if (!this.views.has(f.uid) && f.alive) this.place(f);
    this.bars.draw(this.rows, this.flip);
  }

  stop(): void {
    this.combat = null;
    this.fx.clear();
    if (this.numbers) this.numbers.clear();
    this.giveBack();
    this.bars.draw(this.rows);
  }

  pickAt(at: ChessWorldSpot): ChessFighter | null {
    let best: ChessFighter | null = null, bestDistance = ChessBoardGeometry.CELL * 0.7;
    for (const row of this.rows) {
      if (!row.view.alive || !row.fighter.alive) continue;
      const d = Math.hypot(row.view.spot.x - at.x, row.view.spot.z - at.z);
      if (d < bestDistance) { bestDistance = d; best = row.fighter; }
    }
    return best;
  }

  startOf(uid: number): number {
    return this.starts.get(uid) ?? -1;
  }

  private giveBack(): void {
    for (const row of this.rows) this.shelf.give(row.view);
    this.views.clear();
    this.rows.length = 0;
  }

  update(dt: number): void {
    this.now += dt;
    const combat = this.combat;
    if (!combat) return;
    if (this.hold > 0) this.hold = Math.max(0, this.hold - dt);
    else if (!combat.ended) {
      this.carry += dt;
      while (this.carry >= ChessBalance.TICK && !combat.ended) {
        this.carry -= ChessBalance.TICK;
        combat.tick(ChessBalance.TICK);
      }
      this.readEvents();
    }
    for (const row of this.rows) row.view.update(dt, this.now);
    this.bars.draw(this.rows, this.flip);
    if (this.numbers) this.numbers.update(dt);
  }

  private stockFor(combat: ChessCombat): void {
    const need = new Map<string, number>();
    for (const f of combat.fighters) {
      const kind = ChessPieceShelf.kindOf(f.spec.id);
      need.set(kind, (need.get(kind) ?? 0) + 1);
    }
    for (const kind of Object.keys(ChessReplay.RESERVE)) need.set(kind, (need.get(kind) ?? 0) + ChessReplay.RESERVE[kind]);
    need.forEach((count, kind) => this.shelf.ensure(kind, count + this.shelf.inUse(kind)));
  }

  private spotOf(cell: number): ChessWorldSpot {
    const spot = ChessBoardGeometry.spot(cell);
    return this.flip ? { x: -spot.x, z: -spot.z } : spot;
  }

  private teamColor(team: ChessTeam): ChessTeam {
    return (team ^ this.flip) as ChessTeam;
  }

  private place(f: ChessFighter): ChessPieceView | null {
    const view = this.shelf.take(f.spec.id);
    if (!view) return null;
    view.enter(f.uid, this.teamColor(f.team), this.spotOf(f.cell), this.now);
    view.resize(ChessStarRank.size(f.spec.id, f.star));
    this.views.set(f.uid, view);
    if (!this.starts.has(f.uid)) this.starts.set(f.uid, f.cell);
    this.rows.push({ view, fighter: f, stars: ChessStarRank.shown(f.spec.id, f.star, f.summon), items: f.items });
    return view;
  }

  private fighter(uid: number): ChessFighter | undefined {
    return this.combat ? this.combat.fighters.find((f) => f.uid === uid) : undefined;
  }

  private skipEvents(): void {
    if (!this.combat) return;
    const events = this.combat.events;
    for (; this.read < events.length; this.read++) {
      const e = events[this.read];
      if (e.t !== "summon") continue;
      const f = this.fighter(e.uid);
      if (f) this.place(f);
    }
  }

  private readEvents(): void {
    if (!this.combat) return;
    const events = this.combat.events;
    for (; this.read < events.length; this.read++) this.show(events[this.read]);
  }

  private show(e: ChessCombatEvent): void {
    const view = this.views.get(e.uid);
    switch (e.t) {
      case "move": if (view) view.walk(this.spotOf(e.to), e.seconds, e.leap === true); break;
      case "blink": if (view) view.jump(this.spotOf(e.to)); break;
      case "attack": this.attack(e.uid, e.target, e.seconds, e.melee); break;
      case "cast": if (view) view.strike("cast"); break;
      case "fx": if (view) this.cue(view, e); break;
      case "damage": if (view) { view.flinch(); if (e.kind !== "dot" && e.amount > 0) view.flash(); if (this.numbers) this.numbers.damage(e.uid, view, e.amount, e.kind); } break;
      case "heal": if (view && this.numbers) this.numbers.heal(e.uid, view, e.amount); break;
      case "shield": if (view && this.numbers) this.numbers.shield(e.uid, view, e.amount); break;
      case "death": if (view) view.fall(this.now); break;
      case "summon": this.summoned(e.uid); break;
      case "gear": if (view) view.flash(); break;
      default: break;
    }
  }

  private attack(uid: number, targetUid: number, seconds: number, melee: boolean): void {
    const view = this.views.get(uid), target = this.views.get(targetUid), f = this.fighter(uid);
    if (!view || !target || !f) return;
    view.faceSpot(target.spot);
    view.strike("attack", seconds);
    if (melee) view.lunge(target.spot, seconds);
  }

  private cue(view: ChessPieceView, e: Extract<ChessCombatEvent, { t: "fx" }>): void {
    const f = this.fighter(e.uid);
    if (!f) return;
    const to = this.spotOf(e.to);
    if (e.to !== e.from) view.faceSpot(to);
    ChessCueLooks.of(e.look).show({
      fx: this.fx, from: view.spot, to, radius: ChessCueLooks.radius(e.radius), seconds: e.seconds,
      team: this.teamColor(f.team), shot: ChessModelMap.lookOf(f.spec.id).shot, root: view.root
    });
  }

  private summoned(uid: number): void {
    const f = this.fighter(uid);
    if (!f) return;
    const view = this.place(f);
    if (view instanceof ChessActorView) view.rise();
  }
}

class ChessLoopReplay extends ChessReplay {
  static readonly REST_SECONDS = 2.5;
  private seed = 1;
  private restLeft = 0;

  constructor(shelf: ChessPieceShelf, fx: ChessFxDirector, bars: ChessBarBatch) {
    super(shelf, fx, bars);
    this.next();
  }

  next(): void {
    this.seed++;
    this.restLeft = ChessLoopReplay.REST_SECONDS;
    this.play(ChessLineup.combat(this.seed), 0, 0);
  }

  update(dt: number): void {
    if (this.ended) {
      this.restLeft -= dt;
      if (this.restLeft <= 0) this.next();
    }
    super.update(dt);
  }
}

class ChessAvatarStroll {
  static readonly REACH = 0.6;
  static readonly SPEED = 60;
  static readonly PAUSE_MIN = 1.6;
  static readonly PAUSE_MAX = 4.2;
  private homeX = 0;
  private homeZ = 0;
  private target: ChessWorldSpot | null = null;
  private wait = 1;
  private still = false;

  constructor(private readonly holder: Three<"Group">, private readonly animator: CharacterAnimator, private readonly walkClip: string) {}

  home(x: number, z: number, turn: number): void {
    this.homeX = x;
    this.homeZ = z;
    this.holder.position.set(x, this.holder.position.y, z);
    this.holder.rotation.y = turn;
    this.target = null;
    this.wait = ChessAvatarStroll.pause();
  }

  hold(on: boolean): void {
    this.still = on;
    if (on) this.target = null;
  }

  update(dt: number): void {
    if (this.still || !this.holder.visible) return;
    const at = this.holder.position;
    if (!this.target) {
      this.wait -= dt;
      if (this.wait > 0) return;
      this.target = this.pick();
      this.animator.play(this.walkClip);
    }
    const dx = this.target.x - at.x, dz = this.target.z - at.z, d = Math.hypot(dx, dz), step = ChessAvatarStroll.SPEED * dt;
    this.holder.rotation.y = Math.atan2(dx, dz);
    if (d <= step) {
      at.set(this.target.x, at.y, this.target.z);
      this.target = null;
      this.wait = ChessAvatarStroll.pause();
      this.animator.play(ChessModelMap.IDLE);
      return;
    }
    at.set(at.x + dx / d * step, at.y, at.z + dz / d * step);
  }

  private pick(): ChessWorldSpot {
    const R = ChessAvatarStroll.REACH * ChessBoardGeometry.CELL, outward = Math.sign(this.homeX) || 1;
    return { x: this.homeX + outward * Math.random() * R, z: this.homeZ + (Math.random() * 2 - 1) * R };
  }

  private static pause(): number {
    const S = ChessAvatarStroll;
    return S.PAUSE_MIN + Math.random() * (S.PAUSE_MAX - S.PAUSE_MIN);
  }
}

class ChessLabPlayers {
  static readonly WALK: readonly string[] = ["Walking_A", "Walking_B", "Running_A"];
  static readonly SCALE = 62;
  static readonly SPOTS: readonly { x: number; z: number; turn: number }[] = [
    { x: -4.4, z: 2.4, turn: 0.9 },
    { x: 4.4, z: -2.2, turn: -2.2 }
  ];
  static readonly CHEER: readonly string[] = ["Cheering", "Cheer", "Interact"];
  readonly faces: string[] = [];
  private readonly animators: CharacterAnimator[] = [];
  private readonly holders: Three<"Group">[] = [];
  private readonly strolls: ChessAvatarStroll[] = [];
  private readonly actLeft: number[] = [];
  private readonly worn: string[] = [];
  private readonly spots: number[] = [];
  private readonly factory: CharacterModelFactory;

  constructor(private readonly libs: ThreeLibs, private readonly assets: CharacterAssets, scene: Three<"Scene">, private readonly portraits: CharacterPortraitStudio, looks: readonly CharacterLook[]) {
    this.factory = new CharacterModelFactory(libs, assets);
    looks.forEach((look, i) => {
      const holder = new libs.THREE.Group();
      holder.scale.setScalar(ChessLabPlayers.SCALE);
      scene.add(holder);
      this.holders.push(holder);
      this.actLeft.push(0);
      this.dress(i, look);
      this.stand(i, i < ChessLabPlayers.SPOTS.length ? i : -1);
    });
  }

  dress(index: number, look: CharacterLook): void {
    const holder = this.holders[index], key = JSON.stringify(look);
    if (!holder || this.worn[index] === key) return;
    this.worn[index] = key;
    holder.clear();
    const model = this.factory.build(look);
    holder.add(model);
    model.traverse((node) => {
      const mesh = node as Three<"Mesh">;
      if (mesh.isMesh) mesh.castShadow = true;
    });
    const animator = new CharacterAnimator(this.libs, model, this.assets.clips);
    animator.play(ChessModelMap.IDLE);
    this.animators[index] = animator;
    this.strolls[index] = new ChessAvatarStroll(holder, animator, ChessLabPlayers.WALK.find((name) => this.assets.clips.has(name)) || ChessModelMap.IDLE);
    this.faces[index] = this.portraits.shoot("player" + index + key, () => this.factory.build(look)) || "";
    if (this.spots[index] !== undefined) this.stand(index, this.spots[index]);
  }

  stand(index: number, spotIndex: number): void {
    const holder = this.holders[index], spot = ChessLabPlayers.SPOTS[spotIndex];
    if (!holder) return;
    this.spots[index] = spotIndex;
    holder.visible = !!spot;
    if (!spot) return;
    holder.position.y = -ChessBoardView.TILE_SCALE;
    this.strolls[index].home(spot.x * ChessBoardGeometry.CELL, spot.z * ChessBoardGeometry.CELL, spot.turn);
  }

  cheer(index: number, on: boolean): void {
    const cheer = ChessLabPlayers.CHEER.find((name) => this.assets.clips.has(name)) || ChessModelMap.IDLE;
    const animator = this.animators[index];
    if (!animator) return;
    this.strolls[index].hold(on);
    animator.play(on ? cheer : ChessModelMap.IDLE);
  }

  spotOf(index: number): Three<"Vector3"> | null {
    const holder = this.holders[index];
    return holder && holder.visible ? holder.position : null;
  }

  act(index: number, clip: string, seconds: number, toward: Three<"Vector3"> | null): void {
    const animator = this.animators[index], holder = this.holders[index];
    if (!animator || !holder) return;
    this.strolls[index].hold(true);
    if (toward) holder.rotation.y = Math.atan2(toward.x - holder.position.x, toward.z - holder.position.z);
    animator.play(this.assets.clips.has(clip) ? clip : ChessModelMap.IDLE, { once: true });
    this.actLeft[index] = seconds;
  }

  celebrate(winner: ChessTeam | -1): void {
    this.animators.forEach((_, i) => this.cheer(i, i === winner));
  }

  update(dt: number): void {
    this.animators.forEach((animator, i) => {
      if (!this.holders[i].visible) return;
      if (this.actLeft[i] > 0) {
        this.actLeft[i] -= dt;
        if (this.actLeft[i] <= 0) this.cheer(i, false);
      }
      this.strolls[i].update(dt);
      animator.update(dt);
    });
  }
}

class ChessLabQuality {
  static readonly STORAGE_KEY = "arenachess_quality_v1";
  static readonly TOUCH_RATIO = 1.5;
  static readonly DESKTOP_RATIO = 2;
  static readonly RATIO_STEP = 0.25;
  private ratio: number;
  private readonly governor: QualityGovernorHandle | null;

  constructor(private readonly renderer: Three<"WebGLRenderer">, private readonly sun: Three<"DirectionalLight">, readonly touch: boolean, isPlaying: () => boolean) {
    const Q = ChessLabQuality;
    this.ratio = Math.min(window.devicePixelRatio || 1, touch ? Q.TOUCH_RATIO : Q.DESKTOP_RATIO);
    renderer.setPixelRatio(this.ratio);
    const steps = [() => this.lowerRatio(), () => this.dropShadows()];
    this.governor = window.QualityGovernor ? window.QualityGovernor({ steps, storageKey: Q.STORAGE_KEY, isPlaying, slowSec: 0.022, slowLimit: 90 }) : null;
  }

  get pixelRatio(): number { return this.ratio; }
  get shadows(): boolean { return this.sun.castShadow; }

  restore(): void { if (this.governor) this.governor.restore(); }
  update(frameSeconds: number): void { if (this.governor) this.governor.update(frameSeconds); }

  toggleShadows(): void {
    this.sun.castShadow = !this.sun.castShadow;
    this.renderer.shadowMap.needsUpdate = true;
  }

  private lowerRatio(): boolean {
    if (this.ratio <= 1) return false;
    this.ratio = Math.max(1, this.ratio - ChessLabQuality.RATIO_STEP);
    this.renderer.setPixelRatio(this.ratio);
    return true;
  }

  private dropShadows(): boolean {
    if (!this.sun.castShadow) return false;
    this.toggleShadows();
    return true;
  }
}

class ChessLabHud {
  private readonly el: Record<string, HTMLElement> = {};
  private shown = 0;

  constructor() {
    for (const id of ["hudBlue", "hudRed", "hudTime", "hudStats", "faceBlue", "faceRed", "btnNext", "btnFx", "btnShadow"]) {
      const node = document.getElementById(id);
      if (!node) throw new Error("화면 요소 없음: " + id);
      this.el[id] = node;
    }
  }

  onClick(id: "btnNext" | "btnFx" | "btnShadow", run: () => void): void {
    this.el[id].addEventListener("click", run);
  }

  faces(urls: readonly string[]): void {
    ["faceBlue", "faceRed"].forEach((id, i) => { if (urls[i]) (this.el[id] as HTMLImageElement).src = urls[i]; });
  }

  label(id: "btnFx" | "btnShadow", on: boolean, name: string): void {
    this.el[id].textContent = name + (on ? " 켬" : " 끔");
  }

  draw(now: number, replay: ChessReplay, info: Three<"WebGLRenderer">["info"], codeMs: number, fx: number, ratio: number): void {
    if (now - this.shown < 0.25) return;
    this.shown = now;
    this.el.hudBlue.textContent = String(replay.alive(0));
    this.el.hudRed.textContent = String(replay.alive(1));
    const c = replay.combat;
    if (!c) return;
    this.el.hudTime.textContent = c.ended ? (c.winner === 0 ? "파랑 승리" : c.winner === 1 ? "빨강 승리" : "무승부") : Math.floor(c.time) + "초";
    this.el.hudStats.textContent = "그리기 " + info.render.calls + " · 삼각형 " + Math.round(info.render.triangles / 1000) + "k\n말 " + replay.pieces + " · 효과 " + fx + "\n코드 " + codeMs.toFixed(1) + "ms · 배율 " + ratio.toFixed(2);
  }
}

class ChessLabStage {
  readonly renderer: Three<"WebGLRenderer">;
  readonly scene: Three<"Scene">;
  readonly camera: Three<"PerspectiveCamera">;
  readonly sun: Three<"DirectionalLight">;
  static readonly SHADOW_BOX = 620;

  constructor(THREE: ThreeModule, canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(ChessPalette.SKY);
    this.scene.fog = new THREE.Fog(ChessPalette.SKY, 2200, 4200);
    this.camera = new THREE.PerspectiveCamera(38, 1, 20, 6000);
    this.scene.add(new THREE.HemisphereLight(0xFFF6E4, 0x5A6A50, 1.6));
    this.sun = new THREE.DirectionalLight(0xFFEFD2, 1.6);
    const box = ChessLabStage.SHADOW_BOX, cam = this.sun.shadow.camera;
    this.sun.position.set(300, 900, 450);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    cam.left = cam.bottom = -box;
    cam.right = cam.top = box;
    cam.near = 100;
    cam.far = 2200;
    this.scene.add(this.sun, this.sun.target);
    this.fit();
    window.addEventListener("resize", () => this.fit());
  }

  private turn = 0;
  private zoom = 1;
  private lower = 0;

  aim(turn: number, zoom: number, lowerPx: number): void {
    this.turn = turn;
    this.zoom = zoom;
    this.lower = lowerPx;
    this.place();
  }

  fit(): void {
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.place();
  }

  private place(): void {
    const w = window.innerWidth, h = window.innerHeight, wide = w / h;
    this.camera.aspect = wide;
    const reach = (wide < 1 ? 1700 / wide : 1500) * this.zoom, flat = reach * 0.66;
    this.camera.position.set(Math.sin(this.turn) * flat, reach * 0.78, Math.cos(this.turn) * flat);
    this.camera.lookAt(Math.sin(this.turn) * 40, 0, Math.cos(this.turn) * 40);
    if (this.lower > 0) this.camera.setViewOffset(w, h, 0, this.lower, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  draw(): void {
    this.renderer.render(this.scene, this.camera);
  }
}

class ChessLab {
  private stage!: ChessLabStage;
  private shelf!: ChessPieceShelf;
  private fx!: ChessFxDirector;
  private replay!: ChessLoopReplay;
  private players!: ChessLabPlayers;
  private quality!: ChessLabQuality;
  private hud!: ChessLabHud;
  private last = 0;
  private clock = 0;
  private codeMs = 0;
  private celebrated = false;

  constructor(private readonly libs: ThreeLibs, private readonly gauge: LoadGauge<ChessLabStep>) {
    void this.start().catch((error: unknown) => gauge.fail("화면을 준비하지 못했어요: " + LoadGauge.describe(error)));
  }

  get stats(): { calls: number; triangles: number; codeMs: number; pieces: number; fx: number } {
    const info = this.stage.renderer.info.render;
    return { calls: info.calls, triangles: info.triangles, codeMs: this.codeMs, pieces: this.replay.pieces, fx: this.fx.active };
  }

  private async start(): Promise<void> {
    const THREE = this.libs.THREE, canvas = document.getElementById("view") as HTMLCanvasElement;
    SinglePassMaterials.enable(THREE);
    this.stage = new ChessLabStage(THREE, canvas);
    const touch = matchMedia("(pointer: coarse)").matches;
    this.quality = new ChessLabQuality(this.stage.renderer, this.stage.sun, touch, () => this.replay && this.replay.playing);
    void this.gauge.phase("models");
    const assets = new ChessAssetShelf(this.libs, this.gauge);
    await assets.load(ChessLineup.units());
    void this.gauge.phase("players");
    const characters = new CharacterAssets(this.libs);
    characters.onProgress = (p) => this.gauge.count("players", p);
    await characters.load();
    void this.gauge.phase("board");
    new ChessBoardView(this.libs, assets, this.stage.scene);
    this.shelf = new ChessPieceShelf(this.libs, assets.kit, this.stage.scene);
    this.shelf.stock(ChessLineup.units(), 1, ChessLineup.MINIONS, ChessLineup.TURRETS);
    const host = new ChessFxHost(THREE, this.stage.scene, this.stage.renderer, () => this.quality.pixelRatio <= 1 && this.quality.touch);
    this.fx = new ChessFxDirector(THREE, this.stage.scene, host);
    const bars = new ChessBarBatch(THREE, this.stage.scene, this.stage.camera);
    this.players = new ChessLabPlayers(this.libs, characters, this.stage.scene, new CharacterPortraitStudio(THREE, this.stage.renderer), [new PlayerProfile().look, CharacterLooks.random()]);
    this.hud = new ChessLabHud();
    this.hud.faces(this.players.faces);
    void this.gauge.phase("warm");
    this.warm();
    this.replay = new ChessLoopReplay(this.shelf, this.fx, bars);
    this.wireButtons();
    this.quality.restore();
    this.gauge.finish();
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  private warm(): void {
    const scene = this.stage.scene, roots = this.fx.warmRoots(), views = this.shelf.all();
    roots.forEach((root, i) => { root.position.set((i % 6 - 2.5) * 120, 0, Math.floor(i / 6) * 120); scene.add(root); });
    views.forEach((view, i) => { view.root.visible = true; view.root.position.set((i % 8 - 3.5) * 100, 0, (Math.floor(i / 8) - 1.5) * 100); scene.add(view.root); });
    this.stage.draw();
    for (const root of roots) root.removeFromParent();
    for (const view of views) { view.root.visible = false; view.root.removeFromParent(); }
  }

  private wireButtons(): void {
    this.hud.onClick("btnNext", () => this.replay.next());
    this.hud.onClick("btnFx", () => {
      this.fx.enabled = !this.fx.enabled;
      if (!this.fx.enabled) this.fx.clear();
      this.hud.label("btnFx", this.fx.enabled, "효과");
    });
    this.hud.onClick("btnShadow", () => {
      this.quality.toggleShadows();
      this.hud.label("btnShadow", this.quality.shadows, "그림자");
    });
  }

  private frame(t: number): void {
    requestAnimationFrame((next) => this.frame(next));
    const dt = Math.min(0.1, (t - this.last) / 1000), began = performance.now();
    this.last = t;
    this.clock += dt;
    this.replay.update(dt);
    this.fx.update(dt, t);
    this.players.update(dt);
    if (this.replay.ended !== this.celebrated && this.replay.combat) {
      this.celebrated = this.replay.ended;
      this.players.celebrate(this.celebrated ? this.replay.combat.winner : -1);
    }
    this.stage.draw();
    this.codeMs = this.codeMs * 0.9 + (performance.now() - began) * 0.1;
    this.quality.update(dt);
    this.hud.draw(this.clock, this.replay, this.stage.renderer.info, this.codeMs, this.fx.active, this.quality.pixelRatio);
  }
}
