class EggScrambleRules {
  static readonly GAME_MS = 60000;
  static readonly END_GRACE_MS = 1200;
  static readonly RINGS = 4;
  static readonly TILE_RADIUS = 2.2;
  static readonly SPAWN_RINGS = EggScrambleRules.RINGS / 2;
  static readonly NORMAL_VALUE = 1;
  static readonly GOLD_VALUE = 3;
  static readonly NEST_START_EGGS = 2;
  static readonly START_NORMAL = 2;
  static readonly START_GOLD = 1;
  static readonly GOLD_GAP_MIN_MS = 7000;
  static readonly GOLD_GAP_MAX_MS = 13000;
  static readonly NORMAL_GAP_MIN_MS = 4000;
  static readonly NORMAL_GAP_MAX_MS = 8000;
  static readonly SPAWN_PLAN_LENGTH = 16;
  static readonly MAX_FIELD_EGGS = 8;
  static readonly SPAWN_JITTER = 0.9;
  static readonly BODY_RADIUS = 0.45;
  static readonly BODY_LENGTH = 0.9;
  static readonly EGG_RADIUS = 0.3;
  static readonly HAY_RADIUS = 1;
  static readonly MAX_SPEED = 6.2;
  static readonly CARRY_SPEED_FACTOR = 0.85;
  static readonly ACCEL = 34;
  static readonly FRICTION = 20;
  static readonly DASH_DISTANCE = 4;
  static readonly DASH_TIME_MS = 180;
  static readonly DASH_SPEED = EggScrambleRules.DASH_DISTANCE / (EggScrambleRules.DASH_TIME_MS / 1000);
  static readonly DASH_COOLDOWN_MS = 4000;
  static readonly DASH_EXIT_SPEED = 7;
  static readonly DASH_HIT_RANGE = 1.2;
  static readonly PICKUP_RANGE = 1.0;
  static readonly NEST_RANGE = 1.9;
  static readonly STEAL_PROTECT_MS = 3000;
  static readonly DROP_SCATTER = EggScrambleRules.BODY_LENGTH * 3;
  static readonly DROP_LOCK_MS = 1500;
  static readonly DROP_FLIGHT_MS = 400;
  static readonly SWEEP_STEP = 0.1;
  static readonly SIGHT_STEP = 0.3;
  static readonly MOVE_SUBSTEP = 0.25;
  static readonly OBSERVE_SMOOTHING = 14;
  static readonly OBSERVE_EXTRAPOLATE_S = 0.3;
  static readonly OBSERVE_SNAP_DISTANCE = 6;
}

class EggScrambleAiTuning {
  static readonly THINK_MIN_MS = 150;
  static readonly THINK_MAX_MS = 260;
  static readonly SPEED_FACTOR = 0.92;
  static readonly AIM_NOISE = 0.1;
  static readonly COMMIT_MS = 1800;
  static readonly SWITCH_RATIO = 1.6;
  static readonly RETURN_DESIRE = 100;
  static readonly HUNT_DESIRE = 40;
  static readonly HUNT_RANGE = 4.5;
  static readonly HUNT_LEAD_S = 0.25;
  static readonly HUNT_DASH_MIN = 1.2;
  static readonly HUNT_DASH_MAX = 3.6;
  static readonly HUNT_DASH_CHANCE = 0.35;
  static readonly GATHER_WEIGHT = 10;
  static readonly GOLD_WEIGHT = 2.2;
  static readonly DISTANCE_WEIGHT = 0.18;
  static readonly RIVAL_CLOSER_PENALTY = 1.8;
  static readonly STEAL_WEIGHT = 3.2;
  static readonly STEAL_GUARD_DISTANCE = 3;
  static readonly WANDER_DESIRE = 0.5;
  static readonly WAYPOINT_REACHED = 0.6;
  static readonly MIN_LENGTH = 0.01;
}

interface EggScrambleTile {
  readonly q: number;
  readonly r: number;
}

interface EggScrambleSpot {
  readonly x: number;
  readonly z: number;
}

interface EggScramblePost {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

class EggScrambleHexGrid {
  static readonly DIRECTIONS: readonly EggScrambleTile[] = [
    { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }
  ];
  private static readonly CLAMP_PASSES = 3;
  private static readonly OPEN_TOLERANCE = 0.02;

  readonly inradius: number;
  private readonly list: EggScrambleTile[] = [];
  private readonly known = new Set<string>();
  private readonly blocked = new Set<string>();
  private readonly reserved = new Set<string>();
  private readonly posts: EggScramblePost[] = [];

  constructor(readonly rings: number, readonly radius: number) {
    this.inradius = radius * Math.sqrt(3) / 2;
    for (let q = -rings; q <= rings; q++) {
      for (let r = -rings; r <= rings; r++) {
        if (EggScrambleHexGrid.ringOf({ q, r }) > rings) continue;
        this.list.push({ q, r });
        this.known.add(EggScrambleHexGrid.key({ q, r }));
      }
    }
  }

  static key(tile: EggScrambleTile): string {
    return tile.q + "," + tile.r;
  }

  static ringOf(tile: EggScrambleTile): number {
    return Math.max(Math.abs(tile.q), Math.abs(tile.r), Math.abs(tile.q + tile.r));
  }

  static distance(a: EggScrambleTile, b: EggScrambleTile): number {
    return EggScrambleHexGrid.ringOf({ q: a.q - b.q, r: a.r - b.r });
  }

  static ringTile(ring: number, side: number, step: number): EggScrambleTile {
    const corner = EggScrambleHexGrid.DIRECTIONS[((side % 6) + 6) % 6];
    const along = EggScrambleHexGrid.DIRECTIONS[(((side + 2) % 6) + 6) % 6];
    return { q: corner.q * ring + along.q * step, r: corner.r * ring + along.r * step };
  }

  static same(a: EggScrambleTile, b: EggScrambleTile): boolean {
    return a.q === b.q && a.r === b.r;
  }

  all(): readonly EggScrambleTile[] {
    return this.list;
  }

  contains(tile: EggScrambleTile): boolean {
    return this.known.has(EggScrambleHexGrid.key(tile));
  }

  block(tile: EggScrambleTile): void {
    if (this.contains(tile)) this.blocked.add(EggScrambleHexGrid.key(tile));
  }

  isBlocked(tile: EggScrambleTile): boolean {
    return this.blocked.has(EggScrambleHexGrid.key(tile));
  }

  walkable(tile: EggScrambleTile): boolean {
    return this.contains(tile) && !this.isBlocked(tile);
  }

  addPost(tile: EggScrambleTile, radius: number): void {
    if (!this.contains(tile)) return;
    const center = this.centerOf(tile);
    this.posts.push({ x: center.x, z: center.z, radius });
    this.reserved.add(EggScrambleHexGrid.key(tile));
  }

  isReserved(tile: EggScrambleTile): boolean {
    return this.reserved.has(EggScrambleHexGrid.key(tile));
  }

  routeNeighbors(tile: EggScrambleTile, goal: EggScrambleTile): EggScrambleTile[] {
    return this.walkableNeighbors(tile).filter((candidate) => !this.isReserved(candidate) || EggScrambleHexGrid.same(candidate, goal));
  }

  cornerTile(side: number): EggScrambleTile {
    return EggScrambleHexGrid.ringTile(this.rings, side, 0);
  }

  innerTiles(maxRing: number): EggScrambleTile[] {
    return this.list.filter((tile) => EggScrambleHexGrid.ringOf(tile) <= maxRing);
  }

  centerOf(tile: EggScrambleTile): EggScrambleSpot {
    return { x: Math.sqrt(3) * this.radius * (tile.q + tile.r / 2), z: 1.5 * this.radius * tile.r };
  }

  tileAt(x: number, z: number): EggScrambleTile {
    const fractionalQ = (Math.sqrt(3) / 3 * x - z / 3) / this.radius;
    const fractionalR = (2 / 3 * z) / this.radius;
    const fractionalS = -fractionalQ - fractionalR;
    let q = Math.round(fractionalQ);
    let r = Math.round(fractionalR);
    const s = Math.round(fractionalS);
    const dq = Math.abs(q - fractionalQ), dr = Math.abs(r - fractionalR), ds = Math.abs(s - fractionalS);
    if (dq > dr && dq > ds) q = -r - s;
    else if (dr > ds) r = -q - s;
    return { q: q + 0, r: r + 0 };
  }

  directionVector(index: number): EggScrambleSpot {
    const direction = EggScrambleHexGrid.DIRECTIONS[index];
    const x = Math.sqrt(3) * (direction.q + direction.r / 2), z = 1.5 * direction.r;
    const length = Math.hypot(x, z);
    return { x: x / length, z: z / length };
  }

  neighbors(tile: EggScrambleTile): EggScrambleTile[] {
    return EggScrambleHexGrid.DIRECTIONS
      .map((direction) => ({ q: tile.q + direction.q, r: tile.r + direction.r }))
      .filter((candidate) => this.contains(candidate));
  }

  walkableNeighbors(tile: EggScrambleTile): EggScrambleTile[] {
    return this.neighbors(tile).filter((candidate) => !this.isBlocked(candidate));
  }

  clampInside(x: number, z: number, radius: number): EggScrambleSpot {
    let px = x, pz = z;
    for (let pass = 0; pass < EggScrambleHexGrid.CLAMP_PASSES; pass++) {
      const tile = this.walkableTileNear(px, pz);
      const center = this.centerOf(tile);
      const limit = this.inradius - radius;
      for (let index = 0; index < 6; index++) {
        const direction = EggScrambleHexGrid.DIRECTIONS[index];
        if (this.walkable({ q: tile.q + direction.q, r: tile.r + direction.r })) continue;
        const normal = this.directionVector(index);
        const reach = (px - center.x) * normal.x + (pz - center.z) * normal.z;
        if (reach <= limit) continue;
        px -= normal.x * (reach - limit);
        pz -= normal.z * (reach - limit);
      }
      this.posts.forEach((post) => {
        const dx = px - post.x, dz = pz - post.z;
        const gap = Math.hypot(dx, dz);
        const least = post.radius + radius;
        if (gap >= least) return;
        if (gap < EggScrambleAiTuning.MIN_LENGTH) {
          px = post.x + least;
          return;
        }
        px = post.x + dx / gap * least;
        pz = post.z + dz / gap * least;
      });
    }
    return { x: px, z: pz };
  }

  isOpen(x: number, z: number, radius: number): boolean {
    const clamped = this.clampInside(x, z, radius);
    return Math.hypot(clamped.x - x, clamped.z - z) < EggScrambleHexGrid.OPEN_TOLERANCE;
  }

  sweep(fromX: number, fromZ: number, directionX: number, directionZ: number, distance: number, radius: number): EggScrambleSpot {
    let lastX = fromX, lastZ = fromZ;
    for (let travelled = EggScrambleRules.SWEEP_STEP; travelled <= distance + 1e-6; travelled += EggScrambleRules.SWEEP_STEP) {
      const x = fromX + directionX * travelled, z = fromZ + directionZ * travelled;
      if (!this.isOpen(x, z, radius)) break;
      lastX = x;
      lastZ = z;
    }
    return { x: lastX, z: lastZ };
  }

  lineClear(fromX: number, fromZ: number, toX: number, toZ: number, radius: number): boolean {
    const distance = Math.hypot(toX - fromX, toZ - fromZ);
    const steps = Math.ceil(distance / EggScrambleRules.SIGHT_STEP);
    for (let step = 1; step <= steps; step++) {
      const ratio = step / steps;
      if (!this.isOpen(fromX + (toX - fromX) * ratio, fromZ + (toZ - fromZ) * ratio, radius)) return false;
    }
    return true;
  }

  walkableTileNear(x: number, z: number): EggScrambleTile {
    const tile = this.tileAt(x, z);
    if (this.walkable(tile)) return tile;
    let best = this.list[0];
    let bestDistance = Infinity;
    this.list.forEach((candidate) => {
      if (this.isBlocked(candidate)) return;
      const center = this.centerOf(candidate);
      const distance = Math.hypot(center.x - x, center.z - z);
      if (distance < bestDistance) {
        best = candidate;
        bestDistance = distance;
      }
    });
    return best;
  }
}

type EggScrambleObstacleKind = "hay";

interface EggScrambleObstacle {
  readonly kind: EggScrambleObstacleKind;
  readonly tile: EggScrambleTile;
  readonly side: number;
  readonly x: number;
  readonly z: number;
}

interface EggScrambleObstaclePlacement {
  readonly ring: number;
  readonly step: number;
  readonly kind: EggScrambleObstacleKind;
}

class EggScrambleObstacles {
  static readonly LAYOUT: readonly EggScrambleObstaclePlacement[] = [
    { ring: 2, step: 1, kind: "hay" },
    { ring: 3, step: 1, kind: "hay" }
  ];

  private readonly list: EggScrambleObstacle[] = [];

  constructor(grid: EggScrambleHexGrid, layout: readonly EggScrambleObstaclePlacement[] = EggScrambleObstacles.LAYOUT) {
    for (let side = 0; side < 6; side++) {
      layout.forEach((entry) => {
        const tile = EggScrambleHexGrid.ringTile(entry.ring, side, entry.step);
        const center = grid.centerOf(tile);
        this.list.push({ kind: entry.kind, tile, side, x: center.x, z: center.z });
        grid.addPost(tile, EggScrambleRules.HAY_RADIUS);
      });
    }
  }

  all(): readonly EggScrambleObstacle[] {
    return this.list;
  }

  ofKind(kind: EggScrambleObstacleKind): EggScrambleObstacle[] {
    return this.list.filter((obstacle) => obstacle.kind === kind);
  }
}

class EggScrambleNestSites {
  private static readonly SIDES_BY_COUNT: readonly (readonly number[])[] = [
    [0], [0], [0, 3], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]
  ];

  static sides(count: number, seed: number): number[] {
    const chosen = EggScrambleNestSites.SIDES_BY_COUNT[Math.max(1, Math.min(6, count))];
    const turn = Math.floor(new SeededRandom(seed ^ 0x3c6ef372).next() * 6);
    return chosen.map((side) => (side + turn) % 6);
  }

  static assign(grid: EggScrambleHexGrid, ids: readonly string[], seed: number): Map<string, EggScrambleTile> {
    const sides = EggScrambleNestSites.sides(ids.length, seed);
    const order = ids.slice().sort();
    const random = new SeededRandom(seed ^ 0x51ed270b);
    for (let last = order.length - 1; last > 0; last--) {
      const other = Math.floor(random.next() * (last + 1));
      const kept = order[last];
      order[last] = order[other];
      order[other] = kept;
    }
    const result = new Map<string, EggScrambleTile>();
    order.forEach((id, index) => result.set(id, grid.cornerTile(sides[index % sides.length])));
    return result;
  }
}

class EggScrambleNest {
  normal: number;
  gold: number;
  protectUntil = 0;

  constructor(normal: number, gold = 0) {
    this.normal = normal;
    this.gold = gold;
  }

  total(): number {
    return this.normal + this.gold;
  }

  score(): number {
    return this.normal * EggScrambleRules.NORMAL_VALUE + this.gold * EggScrambleRules.GOLD_VALUE;
  }

  isProtected(now: number): boolean {
    return now < this.protectUntil;
  }

  add(value: number): void {
    if (value === EggScrambleRules.GOLD_VALUE) this.gold++;
    else this.normal++;
  }

  stealableValue(now: number): number {
    if (this.isProtected(now)) return 0;
    if (this.normal > 0) return EggScrambleRules.NORMAL_VALUE;
    if (this.gold > 0) return EggScrambleRules.GOLD_VALUE;
    return 0;
  }

  takeForSteal(now: number): number {
    const value = this.stealableValue(now);
    if (value === EggScrambleRules.NORMAL_VALUE) this.normal--;
    if (value === EggScrambleRules.GOLD_VALUE) this.gold--;
    if (value > 0) this.protectUntil = now + EggScrambleRules.STEAL_PROTECT_MS;
    return value;
  }
}

class EggScrambleEgg {
  carrier = "";
  fromX: number;
  fromZ: number;
  dropAt = 0;
  drops = 0;
  lockId = "";
  lockUntil = 0;

  constructor(readonly id: number, readonly value: number, public x: number, public z: number) {
    this.fromX = x;
    this.fromZ = z;
  }

  isCarried(): boolean {
    return this.carrier !== "";
  }

  isGold(): boolean {
    return this.value === EggScrambleRules.GOLD_VALUE;
  }

  hasLanded(now: number): boolean {
    return now >= this.dropAt + EggScrambleRules.DROP_FLIGHT_MS;
  }

  lockedFor(id: string, now: number): boolean {
    return this.lockId === id && now < this.lockUntil;
  }

  canBePickedBy(id: string, now: number): boolean {
    return !this.isCarried() && this.hasLanded(now) && !this.lockedFor(id, now);
  }
}

class EggScrambleBoard {
  seq = 0;
  nextNormal = 0;
  nextGold = 0;
  nextEggId = 1;
  eggs: EggScrambleEgg[] = [];
  readonly nests = new Map<string, EggScrambleNest>();

  constructor(ids: readonly string[]) {
    ids.forEach((id) => this.nests.set(id, new EggScrambleNest(EggScrambleRules.NEST_START_EGGS)));
  }

  nest(id: string): EggScrambleNest | null {
    return this.nests.get(id) || null;
  }

  fieldEggs(): EggScrambleEgg[] {
    return this.eggs.filter((egg) => !egg.isCarried());
  }

  carriedBy(id: string): EggScrambleEgg | null {
    return this.eggs.find((egg) => egg.carrier === id) || null;
  }

  isCarrying(id: string): boolean {
    return this.carriedBy(id) !== null;
  }

  onMapCount(): number {
    return this.eggs.length;
  }

  addEgg(value: number, x: number, z: number): EggScrambleEgg {
    const egg = new EggScrambleEgg(this.nextEggId++, value, x, z);
    this.eggs.push(egg);
    return egg;
  }

  pickUp(egg: EggScrambleEgg, id: string): boolean {
    if (egg.isCarried() || this.isCarrying(id)) return false;
    egg.carrier = id;
    egg.lockId = "";
    egg.lockUntil = 0;
    return true;
  }

  deposit(id: string): boolean {
    const egg = this.carriedBy(id);
    const nest = this.nest(id);
    if (!egg || !nest) return false;
    nest.add(egg.value);
    this.eggs = this.eggs.filter((entry) => entry !== egg);
    return true;
  }

  steal(thiefId: string, ownerId: string, now: number): boolean {
    const nest = this.nest(ownerId);
    if (!nest || ownerId === thiefId || this.isCarrying(thiefId)) return false;
    const value = nest.takeForSteal(now);
    if (value === 0) return false;
    const egg = this.addEgg(value, 0, 0);
    egg.carrier = thiefId;
    return true;
  }

  drop(id: string, fromX: number, fromZ: number, landing: EggScrambleSpot, now: number): boolean {
    const egg = this.carriedBy(id);
    if (!egg) return false;
    egg.carrier = "";
    egg.fromX = fromX;
    egg.fromZ = fromZ;
    egg.x = landing.x;
    egg.z = landing.z;
    egg.dropAt = now;
    egg.drops++;
    egg.lockId = id;
    egg.lockUntil = now + EggScrambleRules.DROP_LOCK_MS;
    return true;
  }

  scoreOf(id: string): number {
    const nest = this.nest(id);
    return nest ? nest.score() : 0;
  }

  eggCountOf(id: string): number {
    const nest = this.nest(id);
    return nest ? nest.total() : 0;
  }
}

interface EggScrambleStateRecord {
  readonly seq: number;
  readonly d: string;
}

interface EggScrambleStateBody {
  readonly e: Array<Array<number | string>>;
  readonly n: Record<string, number[]>;
  readonly k: number[];
}

class EggScrambleStateCodec {
  static encode(board: EggScrambleBoard): EggScrambleStateRecord {
    const eggs = board.eggs.map((egg) => [
      egg.id, egg.value, MathUtil.round2(egg.x), MathUtil.round2(egg.z), egg.carrier,
      MathUtil.round2(egg.fromX), MathUtil.round2(egg.fromZ), Math.round(egg.dropAt), egg.drops, egg.lockId, Math.round(egg.lockUntil)
    ]);
    const nests: Record<string, number[]> = {};
    board.nests.forEach((nest, id) => { nests[id] = [nest.normal, nest.gold, Math.round(nest.protectUntil)]; });
    const body: EggScrambleStateBody = { e: eggs, n: nests, k: [board.nextNormal, board.nextGold, board.nextEggId] };
    return { seq: board.seq, d: JSON.stringify(body) };
  }

  static apply(board: EggScrambleBoard, value: unknown): boolean {
    const raw = value as Partial<EggScrambleStateRecord> | null;
    if (!raw || typeof raw !== "object" || typeof raw.seq !== "number" || typeof raw.d !== "string" || raw.seq <= board.seq) return false;
    const body = EggScrambleStateCodec.parse(raw.d);
    if (!body) return false;
    board.seq = raw.seq;
    board.eggs = body.e.map((entry) => EggScrambleStateCodec.eggOf(entry));
    Object.keys(body.n).forEach((id) => {
      const entry = body.n[id];
      const nest = new EggScrambleNest(+entry[0] || 0, +entry[1] || 0);
      nest.protectUntil = +entry[2] || 0;
      board.nests.set(id, nest);
    });
    board.nextNormal = +body.k[0] || 0;
    board.nextGold = +body.k[1] || 0;
    board.nextEggId = +body.k[2] || 1;
    return true;
  }

  private static parse(text: string): EggScrambleStateBody | null {
    try {
      const body = JSON.parse(text) as Partial<EggScrambleStateBody>;
      if (!body || !Array.isArray(body.e) || !body.n || typeof body.n !== "object" || !Array.isArray(body.k)) return null;
      if (body.e.some((entry) => !Array.isArray(entry) || entry.length < 11)) return null;
      return body as EggScrambleStateBody;
    } catch (error) {
      return null;
    }
  }

  private static eggOf(entry: Array<number | string>): EggScrambleEgg {
    const egg = new EggScrambleEgg(+entry[0], +entry[1], +entry[2], +entry[3]);
    egg.carrier = String(entry[4]);
    egg.fromX = +entry[5];
    egg.fromZ = +entry[6];
    egg.dropAt = +entry[7];
    egg.drops = +entry[8];
    egg.lockId = String(entry[9]);
    egg.lockUntil = +entry[10];
    return egg;
  }
}

class EggScrambleSpawnPlan {
  private readonly normalTimes: number[] = [];
  private readonly goldTimes: number[] = [];

  constructor(private readonly seed: number, private readonly grid: EggScrambleHexGrid) {
    EggScrambleSpawnPlan.fill(this.normalTimes, new SeededRandom(seed ^ 0x2f6b4a1d), EggScrambleRules.NORMAL_GAP_MIN_MS, EggScrambleRules.NORMAL_GAP_MAX_MS);
    EggScrambleSpawnPlan.fill(this.goldTimes, new SeededRandom(seed ^ 0x7a31c5e9), EggScrambleRules.GOLD_GAP_MIN_MS, EggScrambleRules.GOLD_GAP_MAX_MS);
  }

  normalAt(index: number): number {
    return index < this.normalTimes.length ? this.normalTimes[index] : Infinity;
  }

  goldAt(index: number): number {
    return index < this.goldTimes.length ? this.goldTimes[index] : Infinity;
  }

  startValues(): number[] {
    const values: number[] = [];
    for (let index = 0; index < EggScrambleRules.START_GOLD; index++) values.push(EggScrambleRules.GOLD_VALUE);
    for (let index = 0; index < EggScrambleRules.START_NORMAL; index++) values.push(EggScrambleRules.NORMAL_VALUE);
    return values;
  }

  spawnTiles(): EggScrambleTile[] {
    return this.grid.innerTiles(EggScrambleRules.SPAWN_RINGS).filter((tile) => !this.grid.isBlocked(tile) && !this.grid.isReserved(tile));
  }

  placeStart(board: EggScrambleBoard): void {
    this.startValues().forEach((value) => this.spawn(board, value));
  }

  spawn(board: EggScrambleBoard, value: number): EggScrambleEgg | null {
    const random = new SeededRandom(this.seed + board.nextEggId * 104729);
    const used = new Set(board.fieldEggs().map((egg) => EggScrambleHexGrid.key(this.grid.tileAt(egg.x, egg.z))));
    const candidates = this.spawnTiles().filter((tile) => !used.has(EggScrambleHexGrid.key(tile)));
    if (candidates.length === 0) return null;
    const tile = candidates[Math.min(candidates.length - 1, Math.floor(random.next() * candidates.length))];
    const center = this.grid.centerOf(tile);
    const angle = random.next() * Math.PI * 2;
    const offset = Math.sqrt(random.next()) * EggScrambleRules.SPAWN_JITTER;
    return board.addEgg(value, center.x + Math.cos(angle) * offset, center.z + Math.sin(angle) * offset);
  }

  bounceAngle(eggId: number, drops: number): number {
    return new SeededRandom(this.seed + eggId * 7919 + drops * 131 + 13).next() * Math.PI * 2;
  }

  landing(fromX: number, fromZ: number, egg: EggScrambleEgg): EggScrambleSpot {
    const angle = this.bounceAngle(egg.id, egg.drops);
    const start = this.grid.clampInside(fromX, fromZ, EggScrambleRules.EGG_RADIUS);
    return this.grid.sweep(start.x, start.z, Math.cos(angle), Math.sin(angle), EggScrambleRules.DROP_SCATTER, EggScrambleRules.EGG_RADIUS);
  }

  private static fill(times: number[], random: SeededRandom, low: number, high: number): void {
    let at = 0;
    for (let index = 0; index < EggScrambleRules.SPAWN_PLAN_LENGTH; index++) {
      at += Math.round(low + random.next() * (high - low));
      times.push(at);
    }
  }
}

class EggScrambleStandings {
  static ranking(board: EggScrambleBoard, ids: readonly string[]): RankEntry[] {
    const scores = ids.map((id) => ({ id, score: board.scoreOf(id) }));
    return scores.map((entry) => ({ id: entry.id, rank: 1 + scores.filter((other) => other.score > entry.score).length }));
  }

  static rankOf(board: EggScrambleBoard, ids: readonly string[], id: string): number {
    const found = EggScrambleStandings.ranking(board, ids).find((entry) => entry.id === id);
    return found ? found.rank : ids.length;
  }
}

class EggScrambleHexPath {
  constructor(private readonly grid: EggScrambleHexGrid) {}

  tiles(from: EggScrambleTile, to: EggScrambleTile): EggScrambleTile[] {
    const goal = EggScrambleHexGrid.key(to);
    const cameFrom = new Map<string, EggScrambleTile | null>();
    cameFrom.set(EggScrambleHexGrid.key(from), null);
    const queue: EggScrambleTile[] = [from];
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      if (EggScrambleHexGrid.key(current) === goal) return this.unwind(cameFrom, current);
      this.grid.routeNeighbors(current, to).forEach((next) => {
        const key = EggScrambleHexGrid.key(next);
        if (cameFrom.has(key)) return;
        cameFrom.set(key, current);
        queue.push(next);
      });
    }
    return [];
  }

  reachable(from: EggScrambleTile): Set<string> {
    const seen = new Set<string>([EggScrambleHexGrid.key(from)]);
    const queue: EggScrambleTile[] = [from];
    for (let head = 0; head < queue.length; head++) {
      this.grid.walkableNeighbors(queue[head]).forEach((next) => {
        const key = EggScrambleHexGrid.key(next);
        if (seen.has(key)) return;
        seen.add(key);
        queue.push(next);
      });
    }
    return seen;
  }

  waypoint(fromX: number, fromZ: number, toX: number, toZ: number, radius: number): EggScrambleSpot {
    if (this.grid.lineClear(fromX, fromZ, toX, toZ, radius)) return { x: toX, z: toZ };
    const route = this.tiles(this.grid.walkableTileNear(fromX, fromZ), this.grid.walkableTileNear(toX, toZ));
    if (route.length < 2) return { x: toX, z: toZ };
    for (let index = route.length - 1; index >= 1; index--) {
      const center = this.grid.centerOf(route[index]);
      if (this.grid.lineClear(fromX, fromZ, center.x, center.z, radius)) return center;
    }
    return this.grid.centerOf(route[1]);
  }

  private unwind(cameFrom: Map<string, EggScrambleTile | null>, end: EggScrambleTile): EggScrambleTile[] {
    const path: EggScrambleTile[] = [];
    let current: EggScrambleTile | null = end;
    while (current) {
      path.push(current);
      current = cameFrom.get(EggScrambleHexGrid.key(current)) || null;
    }
    return path.reverse();
  }
}
