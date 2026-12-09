type ChessHitKind = "attack" | "skill" | "dot";
type ChessFxLook =
  | "shot" | "twin" | "flask" | "blade" | "chain" | "snipe" | "star"
  | "slash" | "thrust" | "spin" | "pierce" | "lunge" | "wave"
  | "fog" | "splash" | "grove" | "meteor" | "blizzard" | "vortex" | "domain" | "shock" | "ring"
  | "guard" | "rage" | "storm" | "veil" | "golem" | "awaken";
type ChessTeam = 0 | 1;

type ChessCombatEvent =
  | { t: "attack"; time: number; uid: number; target: number; seconds: number; melee: boolean }
  | { t: "cast"; time: number; uid: number; skill: string }
  | { t: "fire"; time: number; uid: number; skill: string; cell: number }
  | { t: "damage"; time: number; uid: number; source: number; amount: number; kind: ChessHitKind }
  | { t: "heal"; time: number; uid: number; source: number; amount: number }
  | { t: "shield"; time: number; uid: number; amount: number }
  | { t: "move"; time: number; uid: number; from: number; to: number; seconds: number; leap?: boolean }
  | { t: "blink"; time: number; uid: number; from: number; to: number }
  | { t: "fx"; time: number; uid: number; look: ChessFxLook; from: number; to: number; radius: number; seconds: number }
  | { t: "death"; time: number; uid: number }
  | { t: "summon"; time: number; uid: number; kind: string; cell: number }
  | { t: "gear"; time: number; uid: number; gear: ChessGearId };

interface ChessMidGear { readonly team: ChessTeam; readonly key: number; readonly gear: ChessGearId; readonly at: number }

interface ChessFighterReport {
  readonly uid: number;
  readonly team: ChessTeam;
  readonly id: string;
  readonly star: ChessStar;
  readonly alive: boolean;
  readonly dealt: number;
  readonly taken: number;
  readonly healed: number;
  readonly casts: number;
  readonly summon: boolean;
}

interface ChessCombatResult {
  readonly winner: ChessTeam | -1;
  readonly time: number;
  readonly survivors: readonly [number, number];
  readonly fighters: readonly ChessFighterReport[];
}

class ChessStatSheet {
  hpPct = 0;
  atkPct = 0;
  dmgPct = 0;
  skillDmgPct = 0;
  lowHpDmgPct = 0;
  farDmgPct = 0;
  asPct = 0;
  takenMult = 1;
  flatBlock = 0;
  bonusMana = 0;
  manaOnAttack = 0;
  manaRegen = 0;
  healRecvPct = 0;
  healPowerPct = 0;
  lifesteal = 0;
  regenPct = 0;
}

class ChessTimedValue {
  private readonly entries: { value: number; until: number }[] = [];

  add(value: number, until: number): void {
    this.entries.push({ value, until });
  }

  sum(time: number): number {
    let total = 0;
    for (const e of this.entries) if (e.until > time) total += e.value;
    return total;
  }

  product(time: number): number {
    let total = 1;
    for (const e of this.entries) if (e.until > time) total *= e.value;
    return total;
  }

  strongest(time: number): number {
    let top = 0;
    for (const e of this.entries) if (e.until > time) top = Math.max(top, e.value);
    return top;
  }

  clear(): void {
    this.entries.length = 0;
  }
}

class ChessDamageOverTime {
  until = 0;
  source: ChessFighter | null = null;
  private clock = 0;

  apply(source: ChessFighter | null, until: number): void {
    if (until > this.until) this.until = until;
    this.source = source;
  }

  active(time: number): boolean {
    return this.until > time;
  }

  tick(c: ChessCombat, owner: ChessFighter, dt: number): void {
    if (!this.active(c.time)) { this.clock = 0; return; }
    this.clock += dt;
    while (this.clock >= 1) {
      this.clock -= 1;
      c.dealDamage(this.source, owner, owner.maxHp * 0.01, "dot");
    }
  }

  clear(): void {
    this.until = 0;
    this.clock = 0;
  }
}

class ChessStatus {
  stunUntil = 0;
  rootUntil = 0;
  hiddenUntil = 0;
  invulnUntil = 0;
  shield = 0;
  blockOnce = false;
  readonly slow = new ChessTimedValue();
  readonly taken = new ChessTimedValue();
  readonly atk = new ChessTimedValue();
  readonly haste = new ChessTimedValue();
  readonly burn = new ChessDamageOverTime();
  readonly poison = new ChessDamageOverTime();

  stunned(time: number): boolean { return this.stunUntil > time; }
  rooted(time: number): boolean { return this.rootUntil > time || this.stunned(time); }
  hidden(time: number): boolean { return this.hiddenUntil > time; }
  invulnerable(time: number): boolean { return this.invulnUntil > time; }
  wounded(time: number): boolean { return this.burn.active(time) || this.poison.active(time); }

  cleanse(): void {
    this.stunUntil = 0;
    this.rootUntil = 0;
    this.slow.clear();
    this.burn.clear();
    this.poison.clear();
  }
}

abstract class ChessPerk {
  shape(_sheet: ChessStatSheet, _me: ChessFighter): void {}
  begin(_c: ChessCombat, _me: ChessFighter): void {}
  tick(_c: ChessCombat, _me: ChessFighter, _dt: number): void {}
  attacked(_c: ChessCombat, _me: ChessFighter, _target: ChessFighter): void {}
  hit(_c: ChessCombat, _me: ChessFighter, _target: ChessFighter, _kind: ChessHitKind, _amount: number): void {}
  hurt(_c: ChessCombat, _me: ChessFighter, _source: ChessFighter | null): void {}
  slew(_c: ChessCombat, _me: ChessFighter, _victim: ChessFighter): void {}
}

abstract class ChessTeamPerk {
  begin(_c: ChessCombat, _team: ChessTeam): void {}
  tick(_c: ChessCombat, _team: ChessTeam, _dt: number): void {}
  allyCast(_c: ChessCombat, _caster: ChessFighter): void {}
  allyDied(_c: ChessCombat, _fallen: ChessFighter): void {}
}

abstract class ChessChannel {
  elapsed = 0;
  constructor(readonly duration: number, readonly blocksAttack: boolean, readonly interruptible: boolean) {}

  get done(): boolean { return this.elapsed >= this.duration; }

  advance(c: ChessCombat, me: ChessFighter, dt: number): void {
    this.elapsed += dt;
    this.step(c, me, dt);
    if (this.done) this.finish(c, me);
  }

  allowsMove(): boolean { return !this.blocksAttack; }
  step(_c: ChessCombat, _me: ChessFighter, _dt: number): void {}
  finish(_c: ChessCombat, _me: ChessFighter): void {}
  cancel(_c: ChessCombat, _me: ChessFighter): void {}
}

abstract class ChessZone {
  elapsed = 0;
  constructor(readonly team: ChessTeam, readonly cell: number, readonly duration: number) {}

  get done(): boolean { return this.elapsed >= this.duration; }

  advance(c: ChessCombat, dt: number): void {
    this.elapsed += dt;
    this.step(c, dt);
  }

  abstract step(c: ChessCombat, dt: number): void;
}

abstract class ChessBasicAttack {
  wantsAllies(_c: ChessCombat, _me: ChessFighter): boolean { return false; }
  reach(me: ChessFighter): number { return me.range; }

  pickTarget(c: ChessCombat, me: ChessFighter): ChessFighter | null {
    if (this.wantsAllies(c, me)) return c.mostHurtAlly(me) ?? me;
    const kept = me.target;
    if (kept && kept.alive && kept.team !== me.team && c.targetable(kept) && ChessHex.dist(me.cell, kept.cell) <= this.reach(me) + 1) return kept;
    return c.nearestEnemy(me);
  }

  windup(): number { return ChessBalance.ATTACK_WINDUP; }
  ranged(me: ChessFighter): boolean { return me.range > 1; }
  lead(_c: ChessCombat, _me: ChessFighter, _target: ChessFighter): number { return 0; }
  aim(_c: ChessCombat, _me: ChessFighter, target: ChessFighter): number { return target.cell; }
  travel(from: number, to: number): number { return Math.max(ChessBalance.SHOT_MIN_SECONDS, ChessHex.dist(from, to) * ChessBalance.SHOT_SECONDS_PER_CELL); }
  missileLook(): ChessFxLook { return "shot"; }
  meleeLook(_c: ChessCombat, _me: ChessFighter): ChessFxLook { return "slash"; }
  meleeRadius(_c: ChessCombat, _me: ChessFighter): number { return 0; }
  meleeEnd(_c: ChessCombat, _me: ChessFighter, target: ChessFighter): number { return target.cell; }
  meleeShowsArea(_c: ChessCombat, _me: ChessFighter): boolean { return false; }

  abstract strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void;
}

abstract class ChessSkill {
  constructor(readonly name: string, readonly castSeconds: number = ChessBalance.CAST_SECONDS) {}
  ready(c: ChessCombat, me: ChessFighter): boolean { return c.nearestEnemy(me) !== null; }
  fillsDuringChannel(): boolean { return false; }
  abstract fire(c: ChessCombat, me: ChessFighter): void;
}

interface ChessKit {
  readonly basic: ChessBasicAttack;
  readonly skill: ChessSkill | null;
  readonly perks: readonly ChessPerk[];
}

class ChessFighter {
  readonly sheet = new ChessStatSheet();
  readonly status = new ChessStatus();
  readonly perks: ChessPerk[] = [];
  readonly items: ChessGearId[] = [];
  maxHp = 0;
  hp = 0;
  mana = 0;
  manaMax: number;
  range: number;
  move: number;
  aps: number;
  armor: number;
  baseAtk = 0;
  alive = true;
  untouchable = false;
  expiresAt = Infinity;
  target: ChessFighter | null = null;
  attackClock: number = ChessBalance.FIRST_ATTACK_SHARE;
  stepLeft = 0;
  stepFrom = -1;
  windLeft = 0;
  castLeft = -1;
  private swing = 0;
  channel: ChessChannel | null = null;
  basic: ChessBasicAttack;
  skill: ChessSkill | null;
  dealt = 0;
  taken = 0;
  healed = 0;
  casts = 0;
  attacks = 0;
  hasteStacks = 0;
  transformedUntil = 0;
  pieceKey = -1;
  private seenAt = 0;

  constructor(
    readonly uid: number,
    readonly team: ChessTeam,
    readonly spec: ChessFighterSpec,
    readonly cost: number,
    readonly star: ChessStar,
    public cell: number,
    readonly summon: boolean,
    kit: ChessKit
  ) {
    this.manaMax = spec.manaMax;
    this.range = spec.range;
    this.move = spec.move;
    this.aps = spec.aps;
    this.armor = spec.armor;
    this.basic = kit.basic;
    this.skill = kit.skill;
    this.perks.push(...kit.perks);
  }

  get shield(): number {
    return this.status.shield;
  }

  get unitId(): ChessUnitId | null {
    return ChessUnitBook.isUnit(this.spec.id) ? this.spec.id : null;
  }

  finalize(): void {
    for (const perk of this.perks) perk.shape(this.sheet, this);
    this.maxHp = this.spec.hp * ChessStarScale.hp(this.cost, this.star) * (1 + this.sheet.hpPct);
    this.hp = this.maxHp;
    this.baseAtk = this.spec.atk * ChessStarScale.atk(this.cost, this.star);
    this.mana = Math.min(this.manaMax, this.spec.mana0 + this.sheet.bonusMana);
  }

  wearMidFight(gear: ChessGearId): void {
    const perk = ChessGearBook.make(gear), before = 1 + this.sheet.hpPct;
    this.items.push(gear);
    this.perks.push(perk);
    perk.shape(this.sheet, this);
    const grow = (1 + this.sheet.hpPct) / before;
    this.maxHp *= grow;
    this.hp *= grow;
  }

  attackPower(c: ChessCombat): number {
    return this.powerAt(c.time);
  }

  attackRate(c: ChessCombat): number {
    return this.rateAt(c.time);
  }

  private powerAt(time: number): number {
    return this.baseAtk * (1 + this.sheet.atkPct + this.status.atk.sum(time));
  }

  private rateAt(time: number): number {
    const haste = this.sheet.asPct + this.status.haste.sum(time);
    return this.aps * (1 + haste) * (1 - this.status.slow.strongest(time));
  }

  get liveAttack(): number { return this.powerAt(this.seenAt); }
  get liveRate(): number { return this.rateAt(this.seenAt); }
  get liveGuard(): number { return 1 - (1 - this.armor) * this.sheet.takenMult * this.status.taken.product(this.seenAt); }

  moveRate(c: ChessCombat): number {
    return this.move * (1 - this.status.slow.strongest(c.time)) * (1 + 0.05 * this.hasteStacks);
  }

  gainMana(amount: number): void {
    if (!this.skill || this.manaMax <= 0) return;
    if (this.castLeft >= 0) return;
    if (this.channel && !this.skill.fillsDuringChannel()) return;
    this.mana = Math.min(this.manaMax, this.mana + amount);
  }

  hpRatio(): number {
    return this.maxHp > 0 ? this.hp / this.maxHp : 0;
  }

  transformed(c: ChessCombat): boolean {
    return this.transformedUntil > c.time;
  }

  report(): ChessFighterReport {
    return { uid: this.uid, team: this.team, id: this.spec.id, star: this.star, alive: this.alive, dealt: Math.round(this.dealt), taken: Math.round(this.taken), healed: Math.round(this.healed), casts: this.casts, summon: this.summon };
  }

  update(c: ChessCombat, dt: number): void {
    this.seenAt = c.time;
    if (!this.alive) return;
    if (c.time >= this.expiresAt) { c.kill(this, null); return; }
    this.status.burn.tick(c, this, dt);
    this.status.poison.tick(c, this, dt);
    if (!this.alive) return;
    if (this.sheet.regenPct > 0) c.heal(this, this, this.maxHp * this.sheet.regenPct * dt);
    for (const perk of this.perks) perk.tick(c, this, dt);
    if (!this.alive) return;
    if (this.channel) {
      this.channel.advance(c, this, dt);
      if (this.channel && this.channel.done) this.channel = null;
    }
    if (this.status.stunned(c.time)) { this.interrupt(c); return; }
    if (this.sheet.manaRegen > 0) this.gainMana(this.sheet.manaRegen * dt);
    if (this.stepLeft > 0) { this.stepLeft -= dt; return; }
    if (this.windLeft > 0) {
      this.windLeft -= dt;
      this.attackClock = Math.min(1, this.attackClock + dt * this.attackRate(c));
      return;
    }
    if (this.castLeft >= 0) {
      this.castLeft -= dt;
      if (this.castLeft <= 0) { this.castLeft = -1; this.release(c); }
      return;
    }
    if (this.skill && this.manaMax > 0 && this.mana >= this.manaMax && !this.channel && this.skill.ready(c, this)) {
      this.mana = 0;
      this.casts++;
      c.emit({ t: "cast", time: c.time, uid: this.uid, skill: this.skill.name });
      if (this.skill.castSeconds <= 0) this.release(c);
      else this.castLeft = this.skill.castSeconds;
      return;
    }
    if (this.channel && this.channel.blocksAttack) {
      if (this.channel.allowsMove()) this.approach(c, c.nearestEnemy(this), 1);
      return;
    }
    const target = this.basic.pickTarget(c, this);
    this.target = target;
    if (!target) return;
    const reach = this.basic.reach(this);
    if (target === this || ChessHex.dist(this.cell, target.cell) <= reach) {
      if (!target.arrivedWithin(this.cell, reach)) { this.attackClock = Math.min(this.attackClock + dt * this.attackRate(c), 1); return; }
      this.attackClock += dt * this.attackRate(c);
      if (this.attackClock >= 1) {
        this.attackClock -= 1;
        this.attacks++;
        this.beginAttack(c, target);
      }
    } else {
      this.attackClock = Math.min(this.attackClock, 1);
      this.approach(c, target, reach);
    }
  }

  arrivedWithin(cell: number, reach: number): boolean {
    return this.stepLeft <= 0 || this.stepFrom < 0 || ChessHex.dist(cell, this.stepFrom) <= reach;
  }

  approach(c: ChessCombat, target: ChessFighter | null, reach: number): void {
    if (!target || this.move <= 0 || this.status.rooted(c.time)) return;
    const next = c.nextStep(this, target.cell, reach);
    if (next < 0) return;
    const from = this.cell;
    c.place(this, next);
    this.stepFrom = from;
    this.stepLeft = 1 / Math.max(0.1, this.moveRate(c));
    c.emit({ t: "move", time: c.time, uid: this.uid, from, to: next, seconds: this.stepLeft });
  }

  private beginAttack(c: ChessCombat, target: ChessFighter): void {
    const swing = ++this.swing;
    const windup = Math.min(this.basic.windup(), ChessBalance.WINDUP_SHARE / Math.max(0.1, this.attackRate(c)));
    const lead = this.basic.lead(c, this, target);
    const pose = () => c.emit({ t: "attack", time: c.time, uid: this.uid, target: target.uid, seconds: windup, melee: !this.basic.ranged(this) });
    this.windLeft = windup;
    if (lead > 0) c.later(lead, () => { if (swing === this.swing && this.alive) pose(); });
    else pose();
    c.later(lead + windup, () => { if (swing === this.swing && this.alive) this.releaseAttack(c, target); });
  }

  private releaseAttack(c: ChessCombat, target: ChessFighter): void {
    if (!target.alive) return;
    const basic = this.basic;
    if (basic.ranged(this)) {
      const aim = basic.aim(c, this, target), seconds = basic.travel(this.cell, aim);
      c.emit({ t: "fx", time: c.time, uid: this.uid, look: basic.missileLook(), from: this.cell, to: aim, radius: 0, seconds });
      c.later(seconds, () => this.land(c, target));
      return;
    }
    if (ChessHex.dist(this.cell, target.cell) > basic.reach(this) + 1) return;
    if (basic.meleeShowsArea(c, this)) c.emit({ t: "fx", time: c.time, uid: this.uid, look: basic.meleeLook(c, this), from: this.cell, to: basic.meleeEnd(c, this, target), radius: basic.meleeRadius(c, this), seconds: 0 });
    this.land(c, target);
  }

  private land(c: ChessCombat, target: ChessFighter): void {
    if (!target.alive || c.ended) return;
    this.basic.strike(c, this, target);
    if (!this.alive) return;
    this.gainMana(ChessBalance.MANA_PER_ATTACK + this.sheet.manaOnAttack);
    for (const perk of this.perks) perk.attacked(c, this, target);
  }

  interrupt(c: ChessCombat): void {
    this.swing++;
    this.windLeft = 0;
    this.castLeft = -1;
    if (this.channel && this.channel.interruptible) {
      this.channel.cancel(c, this);
      this.channel = null;
    }
  }

  private release(c: ChessCombat): void {
    if (!this.skill) return;
    this.skill.fire(c, this);
    c.emit({ t: "fire", time: c.time, uid: this.uid, skill: this.skill.name, cell: this.cell });
    c.announceCast(this);
  }
}

class ChessOvertime {
  static damage(time: number): number {
    const soft = Math.min(5, Math.max(0, Math.floor(time) - ChessBalance.OVERTIME_SOFT_START + 1));
    const hard = Math.max(0, Math.floor(time) - ChessBalance.OVERTIME_HARD_START + 1);
    return 1 + soft * ChessBalance.OVERTIME_SOFT_STEP + hard * ChessBalance.OVERTIME_HARD_STEP;
  }

  static heal(time: number): number {
    if (time >= ChessBalance.OVERTIME_HARD_START) return 0;
    if (time >= ChessBalance.OVERTIME_SOFT_START) return 0.5;
    return 1;
  }
}

interface ChessScheduled { readonly at: number; readonly seq: number; readonly run: () => void }

abstract class ChessSide {
  abstract deploy(c: ChessCombat, team: ChessTeam): void;
  abstract label(): string;
  get timeLimit(): number { return ChessBalance.COMBAT_SECONDS; }
}

class ChessCombat {
  time = 0;
  ended = false;
  winner: ChessTeam | -1 = -1;
  readonly fighters: ChessFighter[] = [];
  readonly zones: ChessZone[] = [];
  readonly events: ChessCombatEvent[] = [];
  readonly teamPerks: [ChessTeamPerk[], ChessTeamPerk[]] = [[], []];
  readonly guardAura: [number, number] = [1, 1];
  readonly rng: ChessRng;
  private readonly grid: (ChessFighter | null)[] = new Array(ChessHex.CELLS).fill(null);
  private readonly schedule: ChessScheduled[] = [];
  private nextUid = 1;
  private nextSeq = 0;

  readonly limit: number;
  static readonly MID_GEAR_FIRST = 1e9;

  constructor(readonly sides: readonly [ChessSide, ChessSide], seed: number, readonly record: boolean = false) {
    this.rng = new ChessRng(seed);
    this.limit = Math.max(sides[0].timeLimit, sides[1].timeLimit);
    sides[0].deploy(this, 0);
    sides[1].deploy(this, 1);
    for (const f of this.fighters) f.finalize();
    for (const team of [0, 1] as const) for (const perk of this.teamPerks[team]) perk.begin(this, team);
    for (const f of [...this.fighters]) for (const perk of f.perks) perk.begin(this, f);
  }

  spawn(team: ChessTeam, spec: ChessFighterSpec, cost: number, star: ChessStar, cell: number, summon: boolean, kit: ChessKit): ChessFighter | null {
    const spot = this.grid[cell] ? this.freeCellNear(cell, cell) : cell;
    if (spot < 0) return null;
    const f = new ChessFighter(this.nextUid++, team, spec, cost, star, spot, summon, kit);
    this.fighters.push(f);
    this.grid[spot] = f;
    return f;
  }

  summon(team: ChessTeam, spec: ChessFighterSpec, cell: number, kit: ChessKit): ChessFighter | null {
    const f = this.spawn(team, spec, 0, 1, cell, true, kit);
    if (!f) return null;
    f.finalize();
    for (const perk of f.perks) perk.begin(this, f);
    this.emit({ t: "summon", time: this.time, uid: f.uid, kind: spec.id, cell: f.cell });
    return f;
  }

  pieceFighter(team: ChessTeam, key: number): ChessFighter | null {
    return this.fighters.find((f) => f.team === team && f.pieceKey === key && !f.summon) || null;
  }

  midGear(order: ChessMidGear, rank: number): void {
    this.book(Math.max(this.time, order.at), rank - ChessCombat.MID_GEAR_FIRST, () => {
      const f = this.pieceFighter(order.team, order.key);
      if (!f || !f.alive || this.ended) return;
      f.wearMidFight(order.gear);
      this.emit({ t: "gear", time: this.time, uid: f.uid, gear: order.gear });
    });
  }

  emit(event: ChessCombatEvent): void {
    if (this.record) this.events.push(event);
  }

  later(delay: number, run: () => void): void {
    this.book(this.time + delay, this.nextSeq++, run);
  }

  private book(at: number, seq: number, run: () => void): void {
    this.schedule.push({ at, seq, run });
    this.schedule.sort((a, b) => a.at - b.at || a.seq - b.seq);
  }

  get timed(): boolean { return this.limit <= ChessBalance.COMBAT_SECONDS; }

  run(limit: number = this.limit): ChessCombatResult {
    while (!this.ended) this.tick(ChessBalance.TICK, limit);
    return this.result();
  }

  tick(dt: number, limit: number = this.limit): void {
    if (this.ended) return;
    this.time += dt;
    while (this.schedule.length && this.schedule[0].at <= this.time + 1e-9) this.schedule.shift()!.run();
    for (const zone of this.zones) zone.advance(this, dt);
    for (let i = this.zones.length - 1; i >= 0; i--) if (this.zones[i].done) this.zones.splice(i, 1);
    for (const team of [0, 1] as const) for (const perk of this.teamPerks[team]) perk.tick(this, team, dt);
    for (const f of [...this.fighters]) f.update(this, dt);
    const left0 = this.standing(0), left1 = this.standing(1);
    if (left0 === 0 || left1 === 0) {
      this.ended = true;
      this.winner = left0 === 0 && left1 === 0 ? -1 : left0 === 0 ? 1 : 0;
    } else if (this.time >= limit - 1e-9) {
      this.ended = true;
      this.winner = -1;
    }
  }

  result(): ChessCombatResult {
    return { winner: this.winner, time: this.time, survivors: [this.standing(0), this.standing(1)], fighters: this.fighters.map((f) => f.report()) };
  }

  standing(team: ChessTeam): number {
    let n = 0;
    for (const f of this.fighters) if (f.alive && f.team === team && !f.summon) n++;
    return n;
  }

  occupant(cell: number): ChessFighter | null {
    return this.grid[cell];
  }

  place(f: ChessFighter, cell: number): void {
    if (this.grid[f.cell] === f) this.grid[f.cell] = null;
    f.cell = cell;
    this.grid[cell] = f;
  }

  blink(f: ChessFighter, cell: number): void {
    if (cell < 0 || cell === f.cell) return;
    const from = f.cell;
    this.place(f, cell);
    f.stepLeft = 0;
    this.emit({ t: "blink", time: this.time, uid: f.uid, from, to: cell });
  }

  dash(f: ChessFighter, cell: number, leap: boolean = false): number {
    if (cell < 0 || cell === f.cell) return 0;
    const from = f.cell, seconds = (leap ? ChessBalance.LEAP_SECONDS : ChessBalance.DASH_BASE) + ChessBalance.DASH_PER_CELL * ChessHex.dist(from, cell);
    this.place(f, cell);
    f.stepFrom = from;
    f.stepLeft = Math.max(f.stepLeft, seconds);
    this.emit({ t: "move", time: this.time, uid: f.uid, from, to: cell, seconds, leap });
    return seconds;
  }

  cue(me: ChessFighter, look: ChessFxLook, to: number, radius: number = 0, seconds: number = 0): void {
    this.emit({ t: "fx", time: this.time, uid: me.uid, look, from: me.cell, to, radius, seconds });
  }

  targetable(f: ChessFighter): boolean {
    return f.alive && !f.untouchable && !f.status.hidden(this.time);
  }

  enemiesOf(me: ChessFighter): ChessFighter[] {
    return this.fighters.filter((f) => f.alive && f.team !== me.team && !f.untouchable);
  }

  alliesOf(me: ChessFighter): ChessFighter[] {
    return this.fighters.filter((f) => f.alive && f.team === me.team && !f.untouchable);
  }

  nearestEnemy(me: ChessFighter, within: number = Infinity): ChessFighter | null {
    return this.closest(me.cell, this.enemiesOf(me).filter((f) => this.targetable(f) && ChessHex.dist(me.cell, f.cell) <= within));
  }

  farthestEnemy(me: ChessFighter, within: number): ChessFighter | null {
    let best: ChessFighter | null = null, bestD = -1;
    for (const f of this.enemiesOf(me)) {
      if (!this.targetable(f)) continue;
      const d = ChessHex.dist(me.cell, f.cell);
      if (d > within) continue;
      if (d > bestD || (d === bestD && best && (f.hp < best.hp || (f.hp === best.hp && f.cell < best.cell)))) { best = f; bestD = d; }
    }
    return best;
  }

  mostHurtAlly(me: ChessFighter, exclude: ChessFighter | null = null): ChessFighter | null {
    let best: ChessFighter | null = null;
    for (const f of this.alliesOf(me)) {
      if (f === exclude || f.summon) continue;
      if (!best || f.hpRatio() < best.hpRatio() - 1e-9 || (Math.abs(f.hpRatio() - best.hpRatio()) <= 1e-9 && ChessHex.dist(me.cell, f.cell) < ChessHex.dist(me.cell, best.cell))) best = f;
    }
    return best;
  }

  closest(cell: number, list: readonly ChessFighter[]): ChessFighter | null {
    let best: ChessFighter | null = null, bestD = Infinity;
    for (const f of list) {
      const d = ChessHex.dist(cell, f.cell);
      if (d < bestD || (d === bestD && best && (f.hp < best.hp - 1e-9 || (Math.abs(f.hp - best.hp) <= 1e-9 && f.cell < best.cell)))) { best = f; bestD = d; }
    }
    return best;
  }

  around(cell: number, radius: number, team: ChessTeam): ChessFighter[] {
    return this.fighters.filter((f) => f.alive && f.team === team && !f.untouchable && ChessHex.dist(cell, f.cell) <= radius);
  }

  onCells(cells: readonly number[], team: ChessTeam): ChessFighter[] {
    const set = new Set(cells);
    return this.fighters.filter((f) => f.alive && f.team === team && !f.untouchable && set.has(f.cell));
  }

  bestSpot(me: ChessFighter, castRange: number, radius: number, team: ChessTeam): number {
    let best = -1, bestCount = 0, bestD = Infinity;
    for (let cell = 0; cell < ChessHex.CELLS; cell++) {
      const d = ChessHex.dist(me.cell, cell);
      if (d > castRange) continue;
      const count = this.around(cell, radius, team).length;
      if (count > bestCount || (count === bestCount && count > 0 && d < bestD)) { best = cell; bestCount = count; bestD = d; }
    }
    return best;
  }

  bestLine(me: ChessFighter, length: number, wide: boolean): { dir: number; cells: number[]; count: number } {
    let best = { dir: 0, cells: [] as number[], count: -1 };
    const foe: ChessTeam = me.team === 0 ? 1 : 0;
    for (let dir = 0; dir < 6; dir++) {
      const cells = wide ? ChessHex.wideLine(me.cell, dir, length) : ChessHex.line(me.cell, dir, length);
      const count = this.onCells(cells, foe).length;
      if (count > best.count) best = { dir, cells, count };
    }
    return best;
  }

  freeCellNear(center: number, from: number): number {
    let best = -1, bestKey = Infinity;
    for (let radius = 0; radius <= ChessHex.ROWS; radius++) {
      for (const cell of ChessHex.within(center, radius)) {
        if (ChessHex.dist(center, cell) !== radius || this.grid[cell]) continue;
        const key = ChessHex.dist(from, cell) * 100 + cell;
        if (key < bestKey) { best = cell; bestKey = key; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  nextStep(me: ChessFighter, goal: number, reach: number): number {
    const prev = new Int32Array(ChessHex.CELLS).fill(-2);
    const queue = [me.cell];
    prev[me.cell] = -1;
    let found = -1;
    for (let head = 0; head < queue.length && found < 0; head++) {
      const cell = queue[head];
      for (const n of ChessHex.neighbors(cell)) {
        if (prev[n] !== -2 || this.grid[n]) continue;
        prev[n] = cell;
        if (ChessHex.dist(n, goal) <= reach) { found = n; break; }
        queue.push(n);
      }
    }
    if (found >= 0) {
      let cell = found;
      while (prev[cell] !== me.cell) cell = prev[cell];
      return cell;
    }
    const here = ChessHex.dist(me.cell, goal);
    let best = -1, bestD = here;
    for (const n of ChessHex.neighbors(me.cell)) {
      if (this.grid[n]) continue;
      const d = ChessHex.dist(n, goal);
      if (d < bestD) { best = n; bestD = d; }
    }
    return best;
  }

  push(source: number, target: ChessFighter, cells: number): void {
    for (let i = 0; i < cells; i++) {
      let best = -1, bestD = ChessHex.dist(source, target.cell);
      for (const n of ChessHex.neighbors(target.cell)) {
        if (this.grid[n]) continue;
        const d = ChessHex.dist(source, n);
        if (d > bestD) { best = n; bestD = d; }
      }
      if (best < 0) return;
      this.dash(target, best);
    }
  }

  pullToward(center: number, target: ChessFighter): void {
    let best = -1, bestD = ChessHex.dist(center, target.cell);
    for (const n of ChessHex.neighbors(target.cell)) {
      if (this.grid[n]) continue;
      const d = ChessHex.dist(center, n);
      if (d < bestD) { best = n; bestD = d; }
    }
    if (best >= 0) this.dash(target, best);
  }

  stun(target: ChessFighter, seconds: number): void {
    if (!target.alive || target.status.invulnerable(this.time)) return;
    target.status.stunUntil = Math.max(target.status.stunUntil, this.time + seconds);
    target.interrupt(this);
  }

  root(target: ChessFighter, seconds: number): void {
    target.status.rootUntil = Math.max(target.status.rootUntil, this.time + seconds);
  }

  slow(target: ChessFighter, pct: number, seconds: number): void {
    target.status.slow.add(pct, this.time + seconds);
  }

  hide(target: ChessFighter, seconds: number): void {
    target.status.hiddenUntil = Math.max(target.status.hiddenUntil, this.time + seconds);
    for (const f of this.fighters) if (f.target === target) f.target = null;
  }

  outgoing(src: ChessFighter, target: ChessFighter, kind: ChessHitKind): number {
    let pct = src.sheet.dmgPct;
    if (kind === "skill") pct += src.sheet.skillDmgPct;
    if (target.hpRatio() < 0.5) pct += src.sheet.lowHpDmgPct;
    if (ChessHex.dist(src.cell, target.cell) >= 4) pct += src.sheet.farDmgPct;
    return 1 + pct;
  }

  incoming(target: ChessFighter): number {
    let mult = (1 - target.armor) * target.sheet.takenMult * target.status.taken.product(this.time);
    const aura = this.guardAura[target.team];
    if (aura < 1 && target.unitId && ChessUnitBook.get(target.unitId).role !== "guardian") {
      for (const n of ChessHex.neighbors(target.cell)) {
        const ally = this.grid[n];
        if (ally && ally.team === target.team && ally.unitId && ChessUnitBook.get(ally.unitId).role === "guardian") { mult *= aura; break; }
      }
    }
    return mult;
  }

  dealDamage(src: ChessFighter | null, target: ChessFighter, raw: number, kind: ChessHitKind): number {
    if (!target.alive || this.ended) return 0;
    let amount = raw;
    if (src && kind !== "dot") amount *= this.outgoing(src, target, kind);
    amount *= ChessOvertime.damage(this.time) * this.incoming(target);
    if (kind !== "dot") amount = Math.max(0, amount - target.sheet.flatBlock);
    if (target.status.invulnerable(this.time)) amount = 0;
    if (amount > 0 && kind !== "dot" && target.status.blockOnce) { target.status.blockOnce = false; amount = 0; }
    if (amount <= 0) return 0;
    const absorbed = Math.min(target.status.shield, amount);
    target.status.shield -= absorbed;
    const lost = amount - absorbed;
    target.hp -= lost;
    target.taken += amount;
    if (src) src.dealt += amount;
    this.emit({ t: "damage", time: this.time, uid: target.uid, source: src ? src.uid : 0, amount, kind });
    if (kind !== "dot") target.gainMana(ChessBalance.MANA_PER_HURT);
    if (src && kind !== "dot") {
      if (src.sheet.lifesteal > 0) this.heal(src, src, amount * src.sheet.lifesteal);
      for (const perk of src.perks) perk.hit(this, src, target, kind, amount);
    }
    for (const perk of target.perks) perk.hurt(this, target, src);
    if (target.hp <= 0 && target.alive) this.kill(target, src);
    return amount;
  }

  heal(src: ChessFighter, target: ChessFighter, raw: number): number {
    if (!target.alive || this.ended) return 0;
    let amount = raw * (1 + src.sheet.healPowerPct) * (1 + target.sheet.healRecvPct) * ChessOvertime.heal(this.time);
    if (target.status.wounded(this.time)) amount *= 0.5;
    amount = Math.min(amount, target.maxHp - target.hp);
    if (amount <= 0) return 0;
    target.hp += amount;
    src.healed += amount;
    this.emit({ t: "heal", time: this.time, uid: target.uid, source: src.uid, amount });
    return amount;
  }

  shield(target: ChessFighter, amount: number): void {
    if (!target.alive || amount <= 0) return;
    target.status.shield += amount;
    this.emit({ t: "shield", time: this.time, uid: target.uid, amount });
  }

  kill(target: ChessFighter, src: ChessFighter | null): void {
    if (!target.alive) return;
    target.alive = false;
    target.hp = 0;
    target.castLeft = -1;
    target.channel = null;
    if (this.grid[target.cell] === target) this.grid[target.cell] = null;
    for (const f of this.fighters) if (f.target === target) f.target = null;
    this.emit({ t: "death", time: this.time, uid: target.uid });
    for (const perk of this.teamPerks[target.team]) perk.allyDied(this, target);
    if (src && src.alive && src.team !== target.team) for (const perk of src.perks) perk.slew(this, src, target);
  }

  announceCast(caster: ChessFighter): void {
    for (const perk of this.teamPerks[caster.team]) perk.allyCast(this, caster);
  }
}
