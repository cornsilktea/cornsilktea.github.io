class EggScrambleRules {
  static readonly GAME_MS = 60000;
  static readonly END_GRACE_MS = 1500;
  static readonly RINGS = 4;
  static readonly TILE_RADIUS = 2.2;
  static readonly SPAWN_RINGS = 2;
  static readonly NORMAL_VALUE = 1;
  static readonly GOLD_VALUE = 3;
  static readonly NEST_START_EGGS = 2;
  static readonly START_NORMAL = 2;
  static readonly START_GOLD = 1;
  static readonly GOLD_GAP_MIN_MS = 7000;
  static readonly GOLD_GAP_MAX_MS = 13000;
  static readonly NORMAL_GAP_MIN_MS = 6000;
  static readonly NORMAL_GAP_MAX_MS = 14000;
  static readonly SPAWN_PLAN_LENGTH = 14;
  static readonly MAX_FIELD_EGGS = 8;
  static readonly SPAWN_JITTER = 1.1;
  static readonly BODY_RADIUS = 0.45;
  static readonly BODY_LENGTH = 0.9;
  static readonly MAX_SPEED = 6.2;
  static readonly CARRY_SPEED_FACTOR = 0.85;
  static readonly ACCEL = 34;
  static readonly FRICTION = 20;
  static readonly DASH_DISTANCE = 4;
  static readonly DASH_TIME_MS = 180;
  static readonly DASH_SPEED = EggScrambleRules.DASH_DISTANCE / (EggScrambleRules.DASH_TIME_MS / 1000);
  static readonly DASH_COOLDOWN_MS = 4000;
  static readonly DASH_EXIT_SPEED = 7;
  static readonly DASH_HIT_RANGE = 1.15;
  static readonly PICKUP_RANGE = 1.05;
  static readonly NEST_RANGE = 1.8;
  static readonly STEAL_PROTECT_MS = 3000;
  static readonly DROP_SCATTER = EggScrambleRules.BODY_LENGTH * 3;
  static readonly DROP_LOCK_MS = 1500;
  static readonly DROP_FLIGHT_MS = 380;
  static readonly OBSTACLE_RADIUS = 1.5;
  static readonly SWEEP_STEP = 0.15;
  static readonly OBSERVE_SMOOTHING = 14;
  static readonly OBSERVE_EXTRAPOLATE_S = 0.3;
  static readonly OBSERVE_SNAP_DISTANCE = 6;
}

class EggScrambleAiTuning {
  static readonly THINK_MIN_MS = 150;
  static readonly THINK_MAX_MS = 260;
  static readonly SPEED_FACTOR = 0.9;
  static readonly AIM_NOISE = 0.12;
  static readonly HUNT_RANGE = 7;
  static readonly HUNT_DASH_MIN = 1.8;
  static readonly HUNT_DASH_MAX = 4;
  static readonly HUNT_DASH_CHANCE = 0.45;
  static readonly HUNT_CHANCE = 0.5;
  static readonly GOLD_WEIGHT = 3;
  static readonly DISTANCE_WEIGHT = 0.22;
  static readonly STEAL_BONUS = 1.2;
  static readonly RIVAL_CLOSER_PENALTY = 1.5;
  static readonly ARRIVE_DISTANCE = 0.5;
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

class EggScrambleHexGrid {
  static readonly DIRECTIONS: readonly EggScrambleTile[] = [
    { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }
  ];

  private readonly list: EggScrambleTile[] = [];
  private readonly known = new Set<string>();

  constructor(readonly rings: number, readonly radius: number) {
    for (let q = -rings; q <= rings; q++) {
      for (let r = -rings; r <= rings; r++) {
        if (EggScrambleHexGrid.hexDistance(q, r) > rings) continue;
        this.list.push({ q, r });
        this.known.add(EggScrambleHexGrid.key(q, r));
      }
    }
  }

  static key(q: number, r: number): string {
    return q + "," + r;
  }

  static hexDistance(q: number, r: number): number {
    return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
  }

  static ringTile(ring: number, side: number, step: number): EggScrambleTile {
    const corner = EggScrambleHexGrid.DIRECTIONS[side % 6];
    const along = EggScrambleHexGrid.DIRECTIONS[(side + 2) % 6];
    return { q: corner.q * ring + along.q * step, r: corner.r * ring + along.r * step };
  }

  all(): readonly EggScrambleTile[] {
    return this.list;
  }

  inradius(): number {
    return this.radius * Math.sqrt(3) / 2;
  }

  contains(q: number, r: number): boolean {
    return this.known.has(EggScrambleHexGrid.key(q, r));
  }

  centerOf(tile: EggScrambleTile): EggScrambleSpot {
    return { x: Math.sqrt(3) * this.radius * (tile.q + tile.r / 2), z: 1.5 * this.radius * tile.r };
  }

  nearest(x: number, z: number): EggScrambleTile {
    const fractionalQ = (Math.sqrt(3) / 3 * x - z / 3) / this.radius;
    const fractionalR = (2 / 3 * z) / this.radius;
    let q = Math.round(fractionalQ);
    let r = Math.round(fractionalR);
    const s = Math.round(-fractionalQ - fractionalR);
    const dq = Math.abs(q - fractionalQ), dr = Math.abs(r - fractionalR), ds = Math.abs(s + fractionalQ + fractionalR);
    if (dq > dr && dq > ds) q = -r - s;
    else if (dr > ds) r = -q - s;
    return { q, r };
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
      .filter((candidate) => this.contains(candidate.q, candidate.r));
  }
}

type EggScrambleObstacleKind = "hay" | "barn" | "windmill";

interface EggScrambleObstacle {
  readonly kind: EggScrambleObstacleKind;
  readonly tile: EggScrambleTile;
  readonly side: number;
  readonly x: number;
  readonly z: number;
}

class EggScrambleObstacles {
  private static readonly LAYOUT: ReadonlyArray<{ ring: number; step: number; kind: EggScrambleObstacleKind }> = [
    { ring: 2, step: 0, kind: "hay" },
    { ring: 3, step: 1, kind: "barn" },
    { ring: 4, step: 0, kind: "windmill" }
  ];

  private readonly list: EggScrambleObstacle[] = [];
  private readonly blockedKeys = new Set<string>();

  constructor(grid: EggScrambleHexGrid) {
    for (let side = 0; side < 6; side++) {
      EggScrambleObstacles.LAYOUT.forEach((entry) => {
        const tile = EggScrambleHexGrid.ringTile(entry.ring, side, entry.step);
        const center = grid.centerOf(tile);
        this.list.push({ kind: entry.kind, tile, side, x: center.x, z: center.z });
        this.blockedKeys.add(EggScrambleHexGrid.key(tile.q, tile.r));
      });
    }
  }

  all(): readonly EggScrambleObstacle[] {
    return this.list;
  }

  isBlocked(tile: EggScrambleTile): boolean {
    return this.blockedKeys.has(EggScrambleHexGrid.key(tile.q, tile.r));
  }
}

class EggScrambleCollision {
  private static readonly PASSES = 3;

  constructor(private readonly grid: EggScrambleHexGrid, private readonly obstacles: EggScrambleObstacles) {}

  resolve(x: number, z: number, radius: number): EggScrambleSpot {
    let point: EggScrambleSpot = { x, z };
    for (let pass = 0; pass < EggScrambleCollision.PASSES; pass++) {
      point = this.pushOutOfObstacles(point, radius);
      point = this.pushInsideEdge(point, radius);
    }
    return point;
  }

  isFree(x: number, z: number, radius: number): boolean {
    const point = this.resolve(x, z, radius);
    return Math.hypot(point.x - x, point.z - z) < 0.02;
  }

  sweep(fromX: number, fromZ: number, directionX: number, directionZ: number, distance: number, radius: number): EggScrambleSpot {
    let lastX = fromX, lastZ = fromZ;
    for (let travelled = EggScrambleRules.SWEEP_STEP; travelled <= distance + 1e-6; travelled += EggScrambleRules.SWEEP_STEP) {
      const x = fromX + directionX * travelled, z = fromZ + directionZ * travelled;
      if (!this.isFree(x, z, radius)) break;
      lastX = x;
      lastZ = z;
    }
    return { x: lastX, z: lastZ };
  }

  lineClear(fromX: number, fromZ: number, toX: number, toZ: number, radius: number): boolean {
    const distance = Math.hypot(toX - fromX, toZ - fromZ);
    if (distance < 0.01) return true;
    const reached = this.sweep(fromX, fromZ, (toX - fromX) / distance, (toZ - fromZ) / distance, distance, radius);
    return Math.hypot(reached.x - toX, reached.z - toZ) < EggScrambleRules.SWEEP_STEP * 1.5;
  }

  private pushOutOfObstacles(point: EggScrambleSpot, radius: number): EggScrambleSpot {
    let x = point.x, z = point.z;
    const limit = EggScrambleRules.OBSTACLE_RADIUS + radius;
    this.obstacles.all().forEach((obstacle) => {
      const dx = x - obstacle.x, dz = z - obstacle.z;
      const distance = Math.hypot(dx, dz);
      if (distance >= limit) return;
      const nx = distance > 0.001 ? dx / distance : 1, nz = distance > 0.001 ? dz / distance : 0;
      x = obstacle.x + nx * limit;
      z = obstacle.z + nz * limit;
    });
    return { x, z };
  }

  private pushInsideEdge(point: EggScrambleSpot, radius: number): EggScrambleSpot {
    let x = point.x, z = point.z;
    let tile = this.grid.nearest(x, z);
    if (!this.grid.contains(tile.q, tile.r)) tile = this.closestInside(tile);
    const center = this.grid.centerOf(tile);
    for (let index = 0; index < 6; index++) {
      const direction = EggScrambleHexGrid.DIRECTIONS[index];
      if (this.grid.contains(tile.q + direction.q, tile.r + direction.r)) continue;
      const normal = this.grid.directionVector(index);
      const gap = this.grid.inradius() - ((x - center.x) * normal.x + (z - center.z) * normal.z);
      if (gap >= radius) continue;
      x -= normal.x * (radius - gap);
      z -= normal.z * (radius - gap);
    }
    return { x, z };
  }

  private closestInside(tile: EggScrambleTile): EggScrambleTile {
    let best = this.grid.all()[0];
    let bestDistance = Infinity;
    this.grid.all().forEach((candidate) => {
      const distance = Math.abs(candidate.q - tile.q) + Math.abs(candidate.r - tile.r) + Math.abs(candidate.q + candidate.r - tile.q - tile.r);
      if (distance < bestDistance) {
        best = candidate;
        bestDistance = distance;
      }
    });
    return best;
  }
}

class EggScrambleNest {
  private static readonly NO_EGG = 0;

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

  protectFrom(now: number): void {
    this.protectUntil = now + EggScrambleRules.STEAL_PROTECT_MS;
  }

  add(value: number): void {
    if (value === EggScrambleRules.GOLD_VALUE) this.gold++;
    else this.normal++;
  }

  stealableValue(): number {
    if (this.normal > 0) return EggScrambleRules.NORMAL_VALUE;
    if (this.gold > 0) return EggScrambleRules.GOLD_VALUE;
    return EggScrambleNest.NO_EGG;
  }

  takeForSteal(): number {
    const value = this.stealableValue();
    if (value === EggScrambleRules.NORMAL_VALUE) this.normal--;
    else if (value === EggScrambleRules.GOLD_VALUE) this.gold--;
    return value;
  }
}

class EggScrambleEgg {
  carrier = "";
  fromX: number;
  fromZ: number;
  dropAt = 0;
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

  lockedFor(id: string, now: number): boolean {
    return this.lockId === id && now < this.lockUntil;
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

  field(): EggScrambleEgg[] {
    return this.eggs.filter((egg) => !egg.isCarried());
  }

  carriedBy(id: string): EggScrambleEgg | null {
    return this.eggs.find((egg) => egg.carrier === id) || null;
  }

  addField(value: number, x: number, z: number): EggScrambleEgg {
    const egg = new EggScrambleEgg(this.nextEggId++, value, x, z);
    this.eggs.push(egg);
    return egg;
  }

  pickUp(egg: EggScrambleEgg, id: string): void {
    egg.carrier = id;
    egg.lockId = "";
    egg.lockUntil = 0;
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
    if (!nest || ownerId === thiefId || this.carriedBy(thiefId) || nest.isProtected(now)) return false;
    const value = nest.takeForSteal();
    if (value === 0) return false;
    nest.protectFrom(now);
    const egg = this.addField(value, 0, 0);
    egg.carrier = thiefId;
    return true;
  }

  drop(id: string, landing: EggScrambleSpot, fromX: number, fromZ: number, now: number): boolean {
    const egg = this.carriedBy(id);
    if (!egg) return false;
    egg.carrier = "";
    egg.fromX = fromX;
    egg.fromZ = fromZ;
    egg.x = landing.x;
    egg.z = landing.z;
    egg.dropAt = now;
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

  goldOf(id: string): number {
    const nest = this.nest(id);
    return nest ? nest.gold : 0;
  }
}

class EggScrambleStateCodec {
  static encode(board: EggScrambleBoard): { seq: number; d: string } {
    const eggs = board.eggs.map((egg) => [
      egg.id, egg.value, MathUtil.round2(egg.x), MathUtil.round2(egg.z), egg.carrier,
      MathUtil.round2(egg.fromX), MathUtil.round2(egg.fromZ), Math.round(egg.dropAt), egg.lockId, Math.round(egg.lockUntil)
    ]);
    const nests: Record<string, number[]> = {};
    board.nests.forEach((nest, id) => { nests[id] = [nest.normal, nest.gold, Math.round(nest.protectUntil)]; });
    return { seq: board.seq, d: JSON.stringify({ e: eggs, n: nests, k: [board.nextNormal, board.nextGold, board.nextEggId] }) };
  }

  static decode(value: unknown): { seq: number; eggs: EggScrambleEgg[]; nests: Map<string, EggScrambleNest>; counters: number[] } | null {
    const raw = value as { seq?: unknown; d?: unknown } | null;
    if (!raw || typeof raw !== "object" || typeof raw.seq !== "number" || typeof raw.d !== "string") return null;
    try {
      const body = JSON.parse(raw.d) as { e: Array<Array<number | string>>; n: Record<string, number[]>; k: number[] };
      const eggs = body.e.map((entry) => {
        const egg = new EggScrambleEgg(+entry[0], +entry[1], +entry[2], +entry[3]);
        egg.carrier = String(entry[4]);
        egg.fromX = +entry[5];
        egg.fromZ = +entry[6];
        egg.dropAt = +entry[7];
        egg.lockId = String(entry[8]);
        egg.lockUntil = +entry[9];
        return egg;
      });
      const nests = new Map<string, EggScrambleNest>();
      Object.keys(body.n).forEach((id) => {
        const nest = new EggScrambleNest(body.n[id][0], body.n[id][1]);
        nest.protectUntil = body.n[id][2];
        nests.set(id, nest);
      });
      return { seq: raw.seq, eggs, nests, counters: body.k };
    } catch (error) {
      return null;
    }
  }

  static apply(board: EggScrambleBoard, value: unknown): boolean {
    const decoded = EggScrambleStateCodec.decode(value);
    if (!decoded || decoded.seq <= board.seq) return false;
    board.seq = decoded.seq;
    board.eggs = decoded.eggs;
    decoded.nests.forEach((nest, id) => board.nests.set(id, nest));
    board.nextNormal = decoded.counters[0];
    board.nextGold = decoded.counters[1];
    board.nextEggId = decoded.counters[2];
    return true;
  }
}

class EggScrambleSpawnPlan {
  private readonly normalTimes: number[] = [];
  private readonly goldTimes: number[] = [];

  constructor(seed: number) {
    EggScrambleSpawnPlan.fill(this.normalTimes, new SeededRandom(seed ^ 0x2f6b), EggScrambleRules.NORMAL_GAP_MIN_MS, EggScrambleRules.NORMAL_GAP_MAX_MS);
    EggScrambleSpawnPlan.fill(this.goldTimes, new SeededRandom(seed ^ 0x7a31), EggScrambleRules.GOLD_GAP_MIN_MS, EggScrambleRules.GOLD_GAP_MAX_MS);
  }

  normalAt(index: number): number {
    return index < this.normalTimes.length ? this.normalTimes[index] : Infinity;
  }

  goldAt(index: number): number {
    return index < this.goldTimes.length ? this.goldTimes[index] : Infinity;
  }

  private static fill(times: number[], random: SeededRandom, low: number, high: number): void {
    let at = 0;
    for (let index = 0; index < EggScrambleRules.SPAWN_PLAN_LENGTH; index++) {
      at += Math.round(low + random.next() * (high - low));
      times.push(at);
    }
  }
}

class EggScrambleSpawner {
  constructor(private readonly grid: EggScrambleHexGrid, private readonly obstacles: EggScrambleObstacles, private readonly seed: number) {}

  placeStart(board: EggScrambleBoard): void {
    const values: number[] = [];
    for (let index = 0; index < EggScrambleRules.START_GOLD; index++) values.push(EggScrambleRules.GOLD_VALUE);
    for (let index = 0; index < EggScrambleRules.START_NORMAL; index++) values.push(EggScrambleRules.NORMAL_VALUE);
    values.forEach((value) => this.spawn(board, value));
  }

  spawn(board: EggScrambleBoard, value: number): EggScrambleEgg | null {
    const random = new SeededRandom(this.seed + board.nextEggId * 104729);
    const used = new Set(board.eggs.filter((egg) => !egg.isCarried()).map((egg) => {
      const tile = this.grid.nearest(egg.x, egg.z);
      return EggScrambleHexGrid.key(tile.q, tile.r);
    }));
    const candidates = this.grid.all().filter((tile) => EggScrambleHexGrid.hexDistance(tile.q, tile.r) <= EggScrambleRules.SPAWN_RINGS && !this.obstacles.isBlocked(tile) && !used.has(EggScrambleHexGrid.key(tile.q, tile.r)));
    if (candidates.length === 0) return null;
    const tile = candidates[Math.min(candidates.length - 1, Math.floor(random.next() * candidates.length))];
    const center = this.grid.centerOf(tile);
    const angle = random.next() * Math.PI * 2;
    const offset = Math.sqrt(random.next()) * EggScrambleRules.SPAWN_JITTER;
    return board.addField(value, center.x + Math.cos(angle) * offset, center.z + Math.sin(angle) * offset);
  }
}

class EggScrambleBounce {
  constructor(private readonly collision: EggScrambleCollision, private readonly seed: number) {}

  landing(fromX: number, fromZ: number, eggId: number): EggScrambleSpot {
    const angle = new SeededRandom(this.seed + eggId * 7919 + 13).next() * Math.PI * 2;
    return this.collision.sweep(fromX, fromZ, Math.cos(angle), Math.sin(angle), EggScrambleRules.DROP_SCATTER, EggScrambleRules.BODY_RADIUS * 0.5);
  }
}

class EggScrambleNestSites {
  private static readonly RING = EggScrambleRules.RINGS;
  private static readonly STEP = EggScrambleRules.RINGS / 2;
  private static readonly SIDES_BY_COUNT: Readonly<Record<number, readonly number[]>> = {
    1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5]
  };

  static spots(grid: EggScrambleHexGrid, ids: readonly string[], seed: number): Map<string, EggScrambleSpot> {
    const sides = EggScrambleNestSites.SIDES_BY_COUNT[Math.max(1, Math.min(6, ids.length))];
    const order = ids.slice();
    const random = new SeededRandom(seed ^ 0x51ed);
    for (let last = order.length - 1; last > 0; last--) {
      const other = Math.floor(random.next() * (last + 1));
      const kept = order[last];
      order[last] = order[other];
      order[other] = kept;
    }
    const result = new Map<string, EggScrambleSpot>();
    order.forEach((id, index) => {
      result.set(id, grid.centerOf(EggScrambleHexGrid.ringTile(EggScrambleNestSites.RING, sides[index % sides.length], EggScrambleNestSites.STEP)));
    });
    return result;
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
