class ChessFoe {
  static of(f: ChessFighter): ChessTeam {
    return f.team === 0 ? 1 : 0;
  }
}

class ChessSingleStrike extends ChessBasicAttack {
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    c.dealDamage(me, target, me.attackPower(c), "attack");
  }
}

class ChessSlowingStrike extends ChessBasicAttack {
  static readonly SLOW = 0.2;
  static readonly SECONDS = 2;
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    c.dealDamage(me, target, me.attackPower(c), "attack");
    c.slow(target, ChessSlowingStrike.SLOW, ChessSlowingStrike.SECONDS);
  }
}

class ChessTwinArrow extends ChessBasicAttack {
  static readonly STEP = 0.04;
  static readonly CAP = 0.2;
  private bonus = 0;
  missileLook(): ChessFxLook { return "twin"; }
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    for (let i = 0; i < 2 && target.alive; i++) {
      if (c.dealDamage(me, target, me.attackPower(c), "attack") > 0 && this.bonus < ChessTwinArrow.CAP - 1e-9) {
        this.bonus += ChessTwinArrow.STEP;
        me.sheet.asPct += ChessTwinArrow.STEP;
      }
    }
  }
}

class ChessLurkerState {
  bonus = 0;
}

class ChessAmbushStrike extends ChessBasicAttack {
  constructor(private readonly state: ChessLurkerState) { super(); }
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    c.dealDamage(me, target, me.attackPower(c), "attack");
    if (this.state.bonus > 0 && target.alive) c.dealDamage(me, target, this.state.bonus, "skill");
    this.state.bonus = 0;
  }
}

class ChessDashStab extends ChessBasicAttack {
  static readonly HEAL: ChessTriple = [12, 18, 27];
  ranged(): boolean { return false; }
  meleeLook(): ChessFxLook { return "thrust"; }
  lead(c: ChessCombat, me: ChessFighter, target: ChessFighter): number {
    if (ChessHex.dist(me.cell, target.cell) <= 1) return 0;
    const spot = c.freeCellNear(target.cell, me.cell);
    return spot >= 0 && ChessHex.dist(spot, target.cell) === 1 ? c.dash(me, spot) : 0;
  }
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    if (c.dealDamage(me, target, me.attackPower(c), "attack") > 0) c.heal(me, me, ChessStarScale.pick(ChessDashStab.HEAL, me.star));
  }
}

class ChessPoisonFlask extends ChessBasicAttack {
  static readonly SECONDS = 3;
  private spot = -1;
  missileLook(): ChessFxLook { return "flask"; }
  aim(c: ChessCombat, me: ChessFighter, target: ChessFighter): number {
    const spot = c.bestSpot(me, me.range, 1, ChessFoe.of(me));
    this.spot = spot >= 0 ? spot : target.cell;
    return this.spot;
  }
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    const spot = this.spot >= 0 ? this.spot : target.cell;
    c.cue(me, "splash", spot, 1, 0.8);
    for (const foe of c.around(spot, 1, ChessFoe.of(me))) {
      c.dealDamage(me, foe, me.attackPower(c), "attack");
      foe.status.poison.apply(me, c.time + ChessPoisonFlask.SECONDS);
    }
  }
}

class ChessMendingTouch extends ChessBasicAttack {
  constructor(private readonly heal: ChessTriple) { super(); }
  wantsAllies(c: ChessCombat, me: ChessFighter): boolean {
    return c.alliesOf(me).some((f) => f !== me && !f.summon);
  }
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    if (target.team === me.team) c.heal(me, target, ChessStarScale.pick(this.heal, me.star));
    else c.dealDamage(me, target, me.attackPower(c), "attack");
  }
}

class ChessTideTouch extends ChessBasicAttack {
  static readonly HEAL: ChessTriple = [48, 72, 300];
  wantsAllies(c: ChessCombat, me: ChessFighter): boolean {
    return c.alliesOf(me).some((f) => !f.summon && f.hp < f.maxHp - 1e-6);
  }
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    if (target.team !== me.team) { c.dealDamage(me, target, me.attackPower(c), "attack"); return; }
    const amount = ChessStarScale.pick(ChessTideTouch.HEAL, me.star);
    c.heal(me, target, amount);
    const next = c.mostHurtAlly(me, target);
    if (next && next.hp < next.maxHp - 1e-6) c.heal(me, next, amount);
  }
}

class ChessVineThorn extends ChessBasicAttack {
  static readonly ROOT = 0.5;
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    c.dealDamage(me, target, me.attackPower(c), "attack");
    c.root(target, ChessVineThorn.ROOT);
  }
}

class ChessFireOrb extends ChessBasicAttack {
  static readonly BURN = 4;
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    c.dealDamage(me, target, me.attackPower(c), "attack");
    ChessBurnRule.apply(c, me, target, ChessFireOrb.BURN);
  }
}

class ChessIceOrb extends ChessBasicAttack {
  static readonly SLOW = 0.2;
  static readonly SLOW_SECONDS = 2;
  static readonly FREEZE_STACKS = 3;
  static readonly FREEZE = 1;
  private readonly chill = new Map<number, number>();
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    c.dealDamage(me, target, me.attackPower(c), "attack");
    c.slow(target, ChessIceOrb.SLOW, ChessIceOrb.SLOW_SECONDS);
    const stacks = (this.chill.get(target.uid) ?? 0) + 1;
    if (stacks >= ChessIceOrb.FREEZE_STACKS) { c.stun(target, ChessIceOrb.FREEZE); this.chill.set(target.uid, 0); }
    else this.chill.set(target.uid, stacks);
  }
}

class ChessTurretMark {
  target: ChessFighter | null = null;
}

class ChessWrenchThrow extends ChessBasicAttack {
  constructor(private readonly mark: ChessTurretMark) { super(); }
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    c.dealDamage(me, target, me.attackPower(c), "attack");
    this.mark.target = target;
  }
}

class ChessTurretShot extends ChessBasicAttack {
  constructor(private readonly mark: ChessTurretMark, private readonly owner: ChessFighter) { super(); }
  pickTarget(c: ChessCombat, me: ChessFighter): ChessFighter | null {
    const marked = this.mark.target;
    if (marked && c.targetable(marked) && ChessHex.dist(me.cell, marked.cell) <= me.range) return marked;
    return c.nearestEnemy(me, me.range);
  }
  strike(c: ChessCombat, _me: ChessFighter, target: ChessFighter): void {
    c.dealDamage(this.owner.alive ? this.owner : null, target, ChessStarScale.pick(ChessTurretSkill.SHOT, this.owner.star), "skill");
  }
}

class ChessShamanState {
  domain: ChessDomainChannel | null = null;
  reachAll = false;
  readonly curses = new Map<number, number>();
}

class ChessCurseWave extends ChessBasicAttack {
  static readonly BURST: ChessTriple = [150, 225, 340];
  static readonly DOMAIN_SHARE: ChessTriple = [0.12, 0.15, 0.18];
  static readonly DOMAIN_STUN = 0.5;
  static readonly CURSE_STACKS = 3;
  static readonly BURST_SECONDS = 0.6;
  constructor(private readonly state: ChessShamanState) { super(); }

  pickTarget(c: ChessCombat, me: ChessFighter): ChessFighter | null {
    const domain = this.state.domain;
    this.state.reachAll = false;
    if (domain && domain.active(c)) {
      const inside = c.closest(me.cell, c.enemiesOf(me).filter((f) => c.targetable(f) && ChessHex.dist(domain.center, f.cell) <= domain.radius()));
      if (inside) { this.state.reachAll = true; return inside; }
    }
    return super.pickTarget(c, me);
  }

  reach(me: ChessFighter): number {
    return this.state.reachAll ? ChessHex.ROWS * 2 : me.range;
  }

  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    const domain = this.state.domain;
    if (domain && domain.active(c) && ChessHex.dist(domain.center, target.cell) <= domain.radius()) {
      c.cue(me, "shock", target.cell);
      c.dealDamage(me, target, target.maxHp * ChessStarScale.pick(ChessCurseWave.DOMAIN_SHARE, me.star), "attack");
      c.stun(target, ChessCurseWave.DOMAIN_STUN);
      return;
    }
    if (ChessHex.dist(me.cell, target.cell) > me.range) return;
    const dir = ChessHex.directionToward(me.cell, target.cell);
    const victims = c.onCells(ChessHex.line(me.cell, dir, me.range), ChessFoe.of(me));
    if (!victims.includes(target)) victims.push(target);
    for (const foe of victims) {
      c.dealDamage(me, foe, me.attackPower(c), "attack");
      const stacks = (this.state.curses.get(foe.uid) ?? 0) + 1;
      if (stacks >= ChessCurseWave.CURSE_STACKS && foe.alive) {
        this.state.curses.set(foe.uid, 0);
        c.cue(me, "splash", foe.cell, 0, ChessCurseWave.BURST_SECONDS);
        c.dealDamage(me, foe, ChessStarScale.pick(ChessCurseWave.BURST, me.star), "skill");
      } else this.state.curses.set(foe.uid, stacks);
    }
  }
}

class ChessDelayedSlam extends ChessBasicAttack {
  static readonly DELAY = 0.5;
  static readonly STUN = 0.5;
  windup(): number { return ChessDelayedSlam.DELAY; }
  meleeLook(): ChessFxLook { return "shock"; }
  meleeShowsArea(): boolean { return true; }
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    c.dealDamage(me, target, me.attackPower(c), "attack");
    c.stun(target, ChessDelayedSlam.STUN);
  }
}

class ChessMonsterSmash extends ChessBasicAttack {
  static readonly AWAKE_RADIUS = 2;
  meleeLook(c: ChessCombat, me: ChessFighter): ChessFxLook { return me.transformed(c) ? "shock" : "slash"; }
  meleeRadius(c: ChessCombat, me: ChessFighter): number { return me.transformed(c) ? ChessMonsterSmash.AWAKE_RADIUS : 0; }
  meleeEnd(c: ChessCombat, me: ChessFighter, target: ChessFighter): number { return me.transformed(c) ? me.cell : target.cell; }
  meleeShowsArea(c: ChessCombat, me: ChessFighter): boolean { return me.transformed(c); }
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    if (!me.transformed(c)) { c.dealDamage(me, target, me.attackPower(c), "attack"); return; }
    for (const foe of c.around(me.cell, ChessMonsterSmash.AWAKE_RADIUS, ChessFoe.of(me))) c.dealDamage(me, foe, me.attackPower(c), "attack");
  }
}

class ChessDaggerSpin extends ChessBasicAttack {
  static readonly SPLASH = 0.4;
  missileLook(): ChessFxLook { return "blade"; }
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    const spot = target.cell;
    c.dealDamage(me, target, me.attackPower(c), "attack");
    for (const foe of c.around(spot, 1, ChessFoe.of(me))) if (foe !== target) c.dealDamage(me, foe, me.attackPower(c) * ChessDaggerSpin.SPLASH, "attack");
  }
}

class ChessStarfall extends ChessBasicAttack {
  static readonly EVERY = 4;
  static readonly STUN = 1;
  static readonly FALL = 0.45;
  private count = 0;
  missileLook(): ChessFxLook { return "star"; }
  travel(): number { return ChessStarfall.FALL; }
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    this.count++;
    const stun = this.count % ChessStarfall.EVERY === 0;
    for (const foe of c.around(target.cell, 1, ChessFoe.of(me))) {
      c.dealDamage(me, foe, me.attackPower(c), "attack");
      if (stun) c.stun(foe, ChessStarfall.STUN);
    }
  }
}

class ChessPiercingSlash extends ChessBasicAttack {
  static readonly MAX_STACKS = 10;
  ranged(): boolean { return false; }
  meleeLook(): ChessFxLook { return "pierce"; }
  meleeShowsArea(): boolean { return true; }
  meleeEnd(_c: ChessCombat, me: ChessFighter, target: ChessFighter): number {
    const line = ChessHex.line(me.cell, ChessHex.directionToward(me.cell, target.cell), me.range);
    return line.length ? line[line.length - 1] : target.cell;
  }
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    const dir = ChessHex.directionToward(me.cell, target.cell);
    const victims = c.onCells(ChessHex.line(me.cell, dir, me.range), ChessFoe.of(me));
    if (!victims.includes(target)) victims.push(target);
    let landed = false;
    for (const foe of victims) if (c.dealDamage(me, foe, me.attackPower(c), "attack") > 0) landed = true;
    if (landed) me.hasteStacks = Math.min(ChessPiercingSlash.MAX_STACKS, me.hasteStacks + 1);
  }
}

class ChessGolemStrike extends ChessBasicAttack {
  static readonly EVERY = 4;
  static readonly STUN = 1;
  private count = 0;
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    c.dealDamage(me, target, me.attackPower(c), "attack");
    this.count++;
    if (this.count % ChessGolemStrike.EVERY === 0) for (const foe of c.around(me.cell, 1, ChessFoe.of(me))) c.stun(foe, ChessGolemStrike.STUN);
  }
}

class ChessBruteSweep extends ChessBasicAttack {
  meleeLook(): ChessFxLook { return "spin"; }
  meleeShowsArea(): boolean { return true; }
  meleeRadius(): number { return 1; }
  meleeEnd(_c: ChessCombat, me: ChessFighter): number { return me.cell; }
  strike(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    const victims = c.around(me.cell, 1, ChessFoe.of(me));
    if (!victims.includes(target)) victims.push(target);
    for (const foe of victims) c.dealDamage(me, foe, me.attackPower(c), "attack");
  }
}

class ChessPulseChannel extends ChessChannel {
  private clock = 0;
  constructor(duration: number, blocksAttack: boolean, interruptible: boolean, private readonly period: number, private readonly pulse: () => void, private readonly moves: boolean = false) {
    super(duration, blocksAttack, interruptible);
  }
  allowsMove(): boolean { return this.moves || !this.blocksAttack; }
  step(_c: ChessCombat, _me: ChessFighter, dt: number): void {
    this.clock += dt;
    while (this.clock >= this.period - 1e-9 && this.elapsed <= this.duration + 1e-9) {
      this.clock -= this.period;
      this.pulse();
    }
  }
}

class ChessTimedChannel extends ChessChannel {
  constructor(duration: number, private readonly onFinish: () => void = () => undefined) {
    super(duration, false, false);
  }
  finish(): void { this.onFinish(); }
}

class ChessGuardSkill extends ChessSkill {
  static readonly SECONDS = 4;
  static readonly STUN: ChessTriple = [1, 1.25, 1.5];
  constructor() { super("방어태세", 0); }
  fire(c: ChessCombat, me: ChessFighter): void {
    me.status.taken.add(0.5, c.time + ChessGuardSkill.SECONDS);
    c.cue(me, "guard", me.cell, 0, ChessGuardSkill.SECONDS);
    me.channel = new ChessTimedChannel(ChessGuardSkill.SECONDS, () => {
      if (!me.alive) return;
      c.cue(me, "shock", me.cell, 1);
      for (const foe of c.around(me.cell, 1, ChessFoe.of(me))) c.stun(foe, ChessStarScale.pick(ChessGuardSkill.STUN, me.star));
    });
  }
}

class ChessPrayerSkill extends ChessSkill {
  static readonly SECONDS = 4;
  static readonly HEAL: ChessTriple = [40, 60, 90];
  constructor() { super("성역의 기도"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    me.channel = new ChessPulseChannel(ChessPrayerSkill.SECONDS, true, true, 1, () => {
      c.cue(me, "ring", me.cell, 3);
      for (const ally of c.alliesOf(me)) if (!ally.summon) c.heal(me, ally, ChessStarScale.pick(ChessPrayerSkill.HEAL, me.star));
    });
  }
}

class ChessRageChannel extends ChessTimedChannel {}

class ChessRageSkill extends ChessSkill {
  static readonly SECONDS = 5;
  static readonly ATK: ChessTriple = [0.4, 0.6, 0.9];
  static readonly HASTE = 0.4;
  constructor() { super("광폭화"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    me.status.atk.add(ChessStarScale.pick(ChessRageSkill.ATK, me.star), c.time + ChessRageSkill.SECONDS);
    me.status.haste.add(ChessRageSkill.HASTE, c.time + ChessRageSkill.SECONDS);
    me.channel = new ChessRageChannel(ChessRageSkill.SECONDS);
    c.cue(me, "rage", me.cell, 0, ChessRageSkill.SECONDS);
  }
}

class ChessBerserkerPerk extends ChessPerk {
  static readonly RAGE_HEAL: ChessTriple = [18, 27, 41];
  static readonly LOW = 0.4;
  static readonly REGEN = 0.05;
  static readonly REGEN_SECONDS = 4;
  private regenUntil = -1;
  hit(c: ChessCombat, me: ChessFighter, _t: ChessFighter, kind: ChessHitKind): void {
    if (kind === "attack" && me.channel instanceof ChessRageChannel) c.heal(me, me, ChessStarScale.pick(ChessBerserkerPerk.RAGE_HEAL, me.star));
  }
  hurt(c: ChessCombat, me: ChessFighter): void {
    if (this.regenUntil < 0 && me.alive && me.hpRatio() < ChessBerserkerPerk.LOW) this.regenUntil = c.time + ChessBerserkerPerk.REGEN_SECONDS;
  }
  tick(c: ChessCombat, me: ChessFighter, dt: number): void {
    if (this.regenUntil > c.time) c.heal(me, me, me.maxHp * ChessBerserkerPerk.REGEN * dt);
  }
}

class ChessVolleySkill extends ChessSkill {
  static readonly ARROWS = 6;
  static readonly GAP = 0.2;
  static readonly ARROW: ChessTriple = [30, 45, 68];
  constructor() { super("난사"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    let left = ChessVolleySkill.ARROWS;
    me.channel = new ChessPulseChannel(ChessVolleySkill.ARROWS * ChessVolleySkill.GAP, true, true, ChessVolleySkill.GAP, () => {
      if (left <= 0) return;
      left--;
      const kept = me.target && c.targetable(me.target) && me.target.team !== me.team ? me.target : null;
      const target = kept ?? c.nearestEnemy(me, me.range + 1);
      if (!target) return;
      me.target = target;
      const seconds = me.basic.travel(me.cell, target.cell);
      c.emit({ t: "attack", time: c.time, uid: me.uid, target: target.uid, seconds: 0, melee: false });
      c.cue(me, "shot", target.cell, 0, seconds);
      c.later(seconds, () => { c.dealDamage(me, target, ChessStarScale.pick(ChessVolleySkill.ARROW, me.star), "skill"); });
    });
  }
}

class ChessVanishSkill extends ChessSkill {
  static readonly SECONDS = 2;
  static readonly BONUS: ChessTriple = [120, 180, 270];
  constructor(private readonly state: ChessLurkerState) { super("은신"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    c.hide(me, ChessVanishSkill.SECONDS);
    c.cue(me, "veil", me.cell, 0, ChessVanishSkill.SECONDS);
    this.state.bonus = ChessStarScale.pick(ChessVanishSkill.BONUS, me.star);
  }
}

class ChessFogZone extends ChessZone {
  static readonly RADIUS = 2;
  static readonly SLOW = 0.3;
  static readonly SECONDS = 5;
  private clock = 0;
  constructor(private readonly owner: ChessFighter, cell: number, private readonly damage: number, private readonly mend: number) {
    super(owner.team, cell, ChessFogZone.SECONDS);
  }
  step(c: ChessCombat, dt: number): void {
    this.clock += dt;
    if (this.clock < 1 - 1e-9) return;
    this.clock -= 1;
    for (const foe of c.around(this.cell, ChessFogZone.RADIUS, this.team === 0 ? 1 : 0)) {
      c.dealDamage(this.owner.alive ? this.owner : null, foe, this.damage, "skill");
      c.slow(foe, ChessFogZone.SLOW, 1.1);
    }
    for (const ally of c.around(this.cell, ChessFogZone.RADIUS, this.team)) if (!ally.summon) c.heal(this.owner, ally, this.mend);
  }
}

class ChessFogSkill extends ChessSkill {
  static readonly DAMAGE: ChessTriple = [19, 28, 43];
  static readonly MEND: ChessTriple = [9, 14, 20];
  static readonly FLIGHT = 0.45;
  constructor() { super("독안개"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    const spot = c.bestSpot(me, me.range, ChessFogZone.RADIUS, ChessFoe.of(me));
    if (spot < 0) return;
    const seconds = ChessFogSkill.FLIGHT;
    c.cue(me, "flask", spot, 0, seconds);
    c.later(seconds, () => {
      c.cue(me, "fog", spot, ChessFogZone.RADIUS, ChessFogZone.SECONDS);
      c.zones.push(new ChessFogZone(me, spot, ChessStarScale.pick(ChessFogSkill.DAMAGE, me.star), ChessStarScale.pick(ChessFogSkill.MEND, me.star)));
    });
  }
}

class ChessFlurrySkill extends ChessSkill {
  static readonly STABS = 5;
  static readonly GAP = 0.25;
  static readonly STAB: ChessTriple = [48, 72, 108];
  constructor() { super("연속 찌르기"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    let left = ChessFlurrySkill.STABS;
    me.channel = new ChessPulseChannel(ChessFlurrySkill.STABS * ChessFlurrySkill.GAP, true, true, ChessFlurrySkill.GAP, () => {
      if (left <= 0) return;
      left--;
      const target = c.nearestEnemy(me, me.range);
      if (!target) return;
      let dash = 0;
      if (ChessHex.dist(me.cell, target.cell) > 1) {
        const spot = c.freeCellNear(target.cell, me.cell);
        if (spot >= 0 && ChessHex.dist(spot, target.cell) === 1) dash = c.dash(me, spot);
      }
      c.later(dash, () => {
        if (!me.alive || !target.alive) return;
        c.emit({ t: "attack", time: c.time, uid: me.uid, target: target.uid, seconds: 0, melee: true });
        c.cue(me, "thrust", target.cell);
        c.dealDamage(me, target, ChessStarScale.pick(ChessFlurrySkill.STAB, me.star), "skill");
      });
    });
  }
}

class ChessPushSkill extends ChessSkill {
  static readonly DAMAGE: ChessTriple = [100, 150, 225];
  static readonly DISTANCE: ChessTriple = [1, 1, 2];
  static readonly SLOW = 0.2;
  static readonly SLOW_SECONDS = 1.5;
  constructor() { super("밀어내기"); }
  ready(c: ChessCombat, me: ChessFighter): boolean { return c.around(me.cell, 1, ChessFoe.of(me)).length > 0; }
  fire(c: ChessCombat, me: ChessFighter): void {
    c.cue(me, "shock", me.cell, 1);
    for (const foe of c.around(me.cell, 1, ChessFoe.of(me))) {
      c.dealDamage(me, foe, ChessStarScale.pick(ChessPushSkill.DAMAGE, me.star), "skill");
      if (!foe.alive) continue;
      c.push(me.cell, foe, ChessStarScale.pick(ChessPushSkill.DISTANCE, me.star));
      c.slow(foe, ChessPushSkill.SLOW, ChessPushSkill.SLOW_SECONDS);
    }
  }
}

class ChessExecuteSkill extends ChessSkill {
  static readonly RANGE = 4;
  static readonly DAMAGE: ChessTriple = [170, 255, 385];
  static readonly STUN = 1.5;
  constructor() { super("처형 칼날"); }
  ready(c: ChessCombat, me: ChessFighter): boolean { return c.farthestEnemy(me, ChessExecuteSkill.RANGE) !== null; }
  fire(c: ChessCombat, me: ChessFighter): void {
    const target = c.farthestEnemy(me, ChessExecuteSkill.RANGE);
    if (!target) return;
    const spot = c.freeCellNear(target.cell, me.cell);
    const dash = spot >= 0 && ChessHex.dist(spot, target.cell) <= 1 ? c.dash(me, spot) : 0;
    me.target = target;
    c.later(dash, () => {
      if (!me.alive || !target.alive) return;
      c.emit({ t: "attack", time: c.time, uid: me.uid, target: target.uid, seconds: 0, melee: true });
      c.cue(me, "spin", target.cell);
      c.dealDamage(me, target, ChessStarScale.pick(ChessExecuteSkill.DAMAGE, me.star), "skill");
      c.stun(target, ChessExecuteSkill.STUN);
    });
  }
}

class ChessGroveZone extends ChessZone {
  static readonly SECONDS = 6;
  private clock = 0;
  constructor(private readonly owner: ChessFighter, cell: number, private readonly mend: number) {
    super(owner.team, cell, ChessGroveZone.SECONDS);
  }
  step(c: ChessCombat, dt: number): void {
    this.clock += dt;
    if (this.clock < 1 - 1e-9) return;
    this.clock -= 1;
    for (const ally of c.around(this.cell, 1, this.team)) if (!ally.summon) c.heal(this.owner, ally, this.mend);
  }
}

class ChessGroveSkill extends ChessSkill {
  static readonly MEND: ChessTriple = [36, 54, 81];
  constructor() { super("생명의 숲"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    const spot = c.bestSpot(me, me.range, 1, me.team), cell = spot >= 0 ? spot : me.cell;
    c.cue(me, "grove", cell, 1, ChessGroveZone.SECONDS);
    c.zones.push(new ChessGroveZone(me, cell, ChessStarScale.pick(ChessGroveSkill.MEND, me.star)));
  }
}

class ChessMeteorSkill extends ChessSkill {
  static readonly CORE: ChessTriple = [270, 405, 610];
  static readonly EDGE: ChessTriple = [200, 300, 450];
  static readonly STUN = 1.5;
  static readonly FALL = 0.6;
  constructor() { super("메테오"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    const spot = c.bestSpot(me, me.range, 1, ChessFoe.of(me));
    if (spot < 0) return;
    c.cue(me, "meteor", spot, 1, ChessMeteorSkill.FALL);
    c.later(ChessMeteorSkill.FALL, () => this.impact(c, me, spot));
  }
  private impact(c: ChessCombat, me: ChessFighter, spot: number): void {
    for (const foe of c.around(spot, 1, ChessFoe.of(me))) {
      const table = foe.cell === spot ? ChessMeteorSkill.CORE : ChessMeteorSkill.EDGE;
      c.dealDamage(me, foe, ChessStarScale.pick(table, me.star), "skill");
      c.stun(foe, ChessMeteorSkill.STUN);
    }
  }
}

class ChessBlizzardSkill extends ChessSkill {
  static readonly DAMAGE: ChessTriple = [120, 180, 270];
  static readonly STUN: ChessTriple = [1.5, 1.75, 2];
  static readonly FALL = 0.5;
  constructor() { super("얼음 폭풍"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    const spot = c.bestSpot(me, me.range, 2, ChessFoe.of(me));
    if (spot < 0) return;
    c.cue(me, "blizzard", spot, 2, ChessBlizzardSkill.FALL);
    c.later(ChessBlizzardSkill.FALL, () => this.impact(c, me, spot));
  }
  private impact(c: ChessCombat, me: ChessFighter, spot: number): void {
    for (const foe of c.around(spot, 2, ChessFoe.of(me))) {
      c.dealDamage(me, foe, ChessStarScale.pick(ChessBlizzardSkill.DAMAGE, me.star), "skill");
      c.stun(foe, ChessStarScale.pick(ChessBlizzardSkill.STUN, me.star));
    }
  }
}

class ChessLancerPerk extends ChessPerk {
  begin(_c: ChessCombat, me: ChessFighter): void { me.status.blockOnce = true; }
}

class ChessPierceSkill extends ChessSkill {
  static readonly LENGTH = 4;
  static readonly DAMAGE: ChessTriple = [220, 330, 495];
  static readonly STUN = 1.5;
  constructor() { super("꿰뚫기"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    const target = me.target && c.targetable(me.target) && me.target.team !== me.team ? me.target : c.nearestEnemy(me);
    let cells: number[] = [];
    let bestCount = -1;
    for (let dir = 0; dir < 6; dir++) {
      const line = ChessHex.line(me.cell, dir, ChessPierceSkill.LENGTH);
      if (target && !line.includes(target.cell)) continue;
      const count = c.onCells(line, ChessFoe.of(me)).length;
      if (count > bestCount) { bestCount = count; cells = line; }
    }
    if (bestCount < 0) cells = c.bestLine(me, ChessPierceSkill.LENGTH, false).cells;
    if (cells.length) c.cue(me, "pierce", cells[cells.length - 1]);
    for (const foe of c.onCells(cells, ChessFoe.of(me))) {
      c.dealDamage(me, foe, ChessStarScale.pick(ChessPierceSkill.DAMAGE, me.star), "skill");
      c.stun(foe, ChessPierceSkill.STUN);
    }
  }
}

class ChessTurretSkill extends ChessSkill {
  static readonly SHOT: ChessTriple = [32, 48, 72];
  static readonly SECONDS = 8;
  static readonly MAX = 2;
  private readonly turrets: ChessFighter[] = [];
  constructor(private readonly mark: ChessTurretMark) { super("포탑 설치"); }
  fillsDuringChannel(): boolean { return true; }
  ready(): boolean { return true; }
  fire(c: ChessCombat, me: ChessFighter): void {
    for (let i = this.turrets.length - 1; i >= 0; i--) if (!this.turrets[i].alive) this.turrets.splice(i, 1);
    if (this.turrets.length >= ChessTurretSkill.MAX) c.kill(this.turrets.shift()!, null);
    const back = ChessHex.sideToCombat(ChessHex.index(0, ChessHex.col(me.cell)), me.team);
    const spot = c.freeCellNear(me.cell, back);
    if (spot < 0) return;
    const turret = c.summon(me.team, ChessMonsterBook.get("turret"), spot, ChessKitBook.turret(this.mark, me));
    if (!turret) return;
    turret.untouchable = true;
    c.cue(me, "ring", spot, 0);
    turret.expiresAt = c.time + ChessTurretSkill.SECONDS;
    this.turrets.push(turret);
  }
}

class ChessSnipeSkill extends ChessSkill {
  static readonly DAMAGE: ChessTriple = [400, 600, 900];
  static readonly SECONDS_PER_CELL = 0.04;
  constructor() { super("강궁"); }
  ready(c: ChessCombat, me: ChessFighter): boolean { return c.farthestEnemy(me, me.range) !== null; }
  fire(c: ChessCombat, me: ChessFighter): void {
    const target = c.farthestEnemy(me, me.range);
    if (!target) return;
    const seconds = Math.max(ChessBalance.SHOT_MIN_SECONDS, ChessHex.dist(me.cell, target.cell) * ChessSnipeSkill.SECONDS_PER_CELL);
    c.cue(me, "snipe", target.cell, 0, seconds);
    c.later(seconds, () => { c.dealDamage(me, target, ChessStarScale.pick(ChessSnipeSkill.DAMAGE, me.star), "skill"); });
  }
}

class ChessDomainChannel extends ChessChannel {
  static readonly GROW = 0.5;
  static readonly MAX_RADIUS = 3;
  static readonly TOUCH_STUN = 1;
  private readonly touched = new Set<number>();
  constructor(readonly center: number, private readonly owner: ChessFighter, private readonly burst: number) {
    super(6, false, false);
  }
  radius(): number {
    return Math.min(ChessDomainChannel.MAX_RADIUS, 1 + Math.floor(this.elapsed / ChessDomainChannel.GROW));
  }
  active(_c: ChessCombat): boolean { return !this.done; }
  step(c: ChessCombat): void {
    for (const foe of c.around(this.center, this.radius(), ChessFoe.of(this.owner))) {
      if (this.touched.has(foe.uid)) continue;
      this.touched.add(foe.uid);
      c.stun(foe, ChessDomainChannel.TOUCH_STUN);
      c.cue(this.owner, "shock", foe.cell);
      c.later(ChessDomainChannel.TOUCH_STUN, () => {
        if (!this.owner.alive) return;
        c.cue(this.owner, "splash", foe.cell, 0, ChessCurseWave.BURST_SECONDS);
        c.dealDamage(this.owner, foe, this.burst, "skill");
      });
    }
  }
}

class ChessDomainSkill extends ChessSkill {
  static readonly BURST: ChessTriple = [150, 225, 340];
  constructor(private readonly state: ChessShamanState) { super("영역전개"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    const domain = new ChessDomainChannel(me.cell, me, ChessStarScale.pick(ChessDomainSkill.BURST, me.star));
    this.state.domain = domain;
    me.channel = domain;
    c.cue(me, "domain", me.cell, ChessDomainChannel.MAX_RADIUS, domain.duration);
    domain.step(c);
  }
}

class ChessLeapSkill extends ChessSkill {
  constructor(name: string, private readonly leapRange: number) { super(name); }
  landing(c: ChessCombat, me: ChessFighter): number {
    return c.bestSpot(me, this.leapRange, 1, ChessFoe.of(me));
  }
  ready(c: ChessCombat, me: ChessFighter): boolean { return this.landing(c, me) >= 0; }
  fire(c: ChessCombat, me: ChessFighter): void {
    const spot = this.landing(c, me);
    if (spot < 0) return;
    const flight = c.dash(me, c.freeCellNear(spot, me.cell), true);
    c.later(flight, () => {
      if (!me.alive) return;
      c.cue(me, "shock", spot, 1);
      this.land(c, me, spot);
    });
  }
  land(_c: ChessCombat, _me: ChessFighter, _spot: number): void {}
}

class ChessSlamSkill extends ChessLeapSkill {
  static readonly DAMAGE: ChessTriple = [200, 300, 450];
  static readonly STUN = 1;
  constructor() { super("내려찍기", 4); }
  land(c: ChessCombat, me: ChessFighter, spot: number): void {
    for (const foe of c.around(spot, 1, ChessFoe.of(me))) {
      c.dealDamage(me, foe, ChessStarScale.pick(ChessSlamSkill.DAMAGE, me.star), "skill");
      c.stun(foe, ChessSlamSkill.STUN);
    }
  }
}

class ChessGolemFormSkill extends ChessLeapSkill {
  static readonly SECONDS = 6;
  static readonly HEAL: ChessTriple = [240, 360, 1200];
  static readonly PULSE: ChessTriple = [80, 120, 600];
  static readonly GUARD = 0.7;
  constructor() { super("골렘 강림", 3); }
  land(c: ChessCombat, me: ChessFighter): void {
    me.transformedUntil = c.time + ChessGolemFormSkill.SECONDS;
    c.cue(me, "golem", me.cell, 0, ChessGolemFormSkill.SECONDS);
    me.status.taken.add(ChessGolemFormSkill.GUARD, c.time + ChessGolemFormSkill.SECONDS);
    c.heal(me, me, ChessStarScale.pick(ChessGolemFormSkill.HEAL, me.star));
    me.channel = new ChessPulseChannel(ChessGolemFormSkill.SECONDS, false, false, 1, () => {
      for (const foe of c.around(me.cell, 1, ChessFoe.of(me))) c.dealDamage(me, foe, ChessStarScale.pick(ChessGolemFormSkill.PULSE, me.star), "skill");
    });
  }
}

class ChessHookSkill extends ChessSkill {
  static readonly RANGE = 5;
  static readonly DAMAGE: ChessTriple = [150, 225, 340];
  static readonly STUN = 1.5;
  constructor() { super("사슬 갈고리"); }
  ready(c: ChessCombat, me: ChessFighter): boolean { return c.farthestEnemy(me, ChessHookSkill.RANGE) !== null; }
  fire(c: ChessCombat, me: ChessFighter): void {
    const target = c.farthestEnemy(me, ChessHookSkill.RANGE);
    if (!target) return;
    const seconds = Math.max(ChessBalance.SHOT_MIN_SECONDS, ChessHex.dist(me.cell, target.cell) * ChessBalance.SHOT_SECONDS_PER_CELL);
    c.cue(me, "chain", target.cell, 0, seconds);
    c.later(seconds, () => {
      if (!me.alive || !target.alive) return;
      const spot = c.freeCellNear(me.cell, target.cell);
      if (spot >= 0 && ChessHex.dist(spot, me.cell) < ChessHex.dist(target.cell, me.cell)) c.dash(target, spot);
      c.dealDamage(me, target, ChessStarScale.pick(ChessHookSkill.DAMAGE, me.star), "skill");
      c.stun(target, ChessHookSkill.STUN);
    });
  }
}

class ChessAwakenSkill extends ChessSkill {
  static readonly SECONDS = 8;
  static readonly RADIUS = 2;
  static readonly DAMAGE: ChessTriple = [200, 300, 450];
  static readonly MEND: ChessTriple = [0.5, 0.6, 0.7];
  constructor() { super("각성"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    c.cue(me, "shock", me.cell, ChessAwakenSkill.RADIUS);
    c.cue(me, "awaken", me.cell, 0, ChessAwakenSkill.SECONDS);
    for (const foe of c.around(me.cell, ChessAwakenSkill.RADIUS, ChessFoe.of(me))) c.dealDamage(me, foe, ChessStarScale.pick(ChessAwakenSkill.DAMAGE, me.star), "skill");
    me.transformedUntil = c.time + ChessAwakenSkill.SECONDS;
    const perSecond = (me.maxHp - me.hp) * ChessStarScale.pick(ChessAwakenSkill.MEND, me.star) / ChessAwakenSkill.SECONDS;
    me.channel = new ChessPulseChannel(ChessAwakenSkill.SECONDS, false, false, 0.5, () => { c.heal(me, me, perSecond * 0.5); });
  }
}

class ChessBladeStormSkill extends ChessSkill {
  static readonly SECONDS = 4;
  static readonly SLICE: ChessTriple = [70, 105, 160];
  constructor() { super("칼날 폭풍"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    c.cue(me, "storm", me.cell, 1, ChessBladeStormSkill.SECONDS);
    me.channel = new ChessPulseChannel(ChessBladeStormSkill.SECONDS, true, true, 0.5, () => {
      for (const foe of c.around(me.cell, 1, ChessFoe.of(me))) c.dealDamage(me, foe, ChessStarScale.pick(ChessBladeStormSkill.SLICE, me.star), "skill");
    }, true);
  }
}

class ChessGargantuaZone extends ChessZone {
  static readonly RADIUS = 2;
  private clock = 0;
  constructor(private readonly owner: ChessFighter, cell: number, private readonly captured: readonly ChessFighter[], private readonly damage: number, private readonly stunSeconds: number) {
    super(owner.team, cell, 2.5);
  }
  step(c: ChessCombat, dt: number): void {
    this.clock += dt;
    while (this.clock >= 0.5 - 1e-9) {
      this.clock -= 0.5;
      for (const foe of this.captured) if (foe.alive && ChessHex.dist(foe.cell, this.cell) > 0) c.pullToward(this.cell, foe);
    }
    if (!this.done) return;
    const victims = new Set<ChessFighter>(c.around(this.cell, ChessGargantuaZone.RADIUS, this.team === 0 ? 1 : 0));
    for (const foe of this.captured) if (foe.alive) victims.add(foe);
    c.cue(this.owner, "shock", this.cell, ChessGargantuaZone.RADIUS);
    for (const foe of victims) {
      c.dealDamage(this.owner.alive ? this.owner : null, foe, this.damage, "skill");
      c.stun(foe, this.stunSeconds);
    }
  }
}

class ChessGargantuaSkill extends ChessSkill {
  static readonly DAMAGE: ChessTriple = [135, 205, 1000];
  static readonly STUN: ChessTriple = [1.5, 2, 4];
  constructor() { super("가르강튀아"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    const spot = c.bestSpot(me, me.range, ChessGargantuaZone.RADIUS, ChessFoe.of(me));
    if (spot < 0) return;
    const captured = c.around(spot, ChessGargantuaZone.RADIUS, ChessFoe.of(me));
    for (const foe of captured) c.root(foe, 2.5);
    c.cue(me, "vortex", spot, ChessGargantuaZone.RADIUS, 2.5);
    c.zones.push(new ChessGargantuaZone(me, spot, captured, ChessStarScale.pick(ChessGargantuaSkill.DAMAGE, me.star), ChessStarScale.pick(ChessGargantuaSkill.STUN, me.star)));
  }
}

class ChessWaveSkill extends ChessSkill {
  static readonly LENGTH = 4;
  static readonly DAMAGE: ChessTriple = [340, 510, 1500];
  static readonly STUN: ChessTriple = [1, 1, 2.5];
  static readonly MEND: ChessTriple = [60, 90, 300];
  constructor() { super("해일"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    const line = c.bestLine(me, ChessWaveSkill.LENGTH, true);
    if (line.cells.length) c.cue(me, "wave", line.cells[line.cells.length - 1], 1);
    for (const foe of c.onCells(line.cells, ChessFoe.of(me))) {
      c.dealDamage(me, foe, ChessStarScale.pick(ChessWaveSkill.DAMAGE, me.star), "skill");
      if (!foe.alive) continue;
      c.push(me.cell, foe, 1);
      c.stun(foe, ChessStarScale.pick(ChessWaveSkill.STUN, me.star));
    }
    for (const ally of c.onCells(line.cells, me.team)) if (!ally.summon) c.heal(me, ally, ChessStarScale.pick(ChessWaveSkill.MEND, me.star));
  }
}

class ChessPhantomDashSkill extends ChessSkill {
  static readonly LENGTH = 4;
  static readonly RETURN = 3;
  static readonly DAMAGE: ChessTriple = [350, 525, 1750];
  static readonly STUN: ChessTriple = [1.5, 1.5, 3];
  constructor() { super("유령 돌진"); }
  fire(c: ChessCombat, me: ChessFighter): void {
    const origin = me.cell;
    const line = c.bestLine(me, ChessPhantomDashSkill.LENGTH, false);
    if (line.cells.length) c.cue(me, "lunge", line.cells[line.cells.length - 1]);
    const victims = c.onCells(line.cells, ChessFoe.of(me));
    let end = -1;
    for (const cell of line.cells) if (!c.occupant(cell)) end = cell;
    const dash = end >= 0 ? c.dash(me, end) : 0;
    c.later(dash * 0.5, () => {
      for (const foe of victims) {
        if (!foe.alive) continue;
        c.dealDamage(me, foe, ChessStarScale.pick(ChessPhantomDashSkill.DAMAGE, me.star), "skill");
        if (!foe.alive) continue;
        c.push(origin, foe, 1);
        c.stun(foe, ChessStarScale.pick(ChessPhantomDashSkill.STUN, me.star));
      }
    });
    c.later(ChessPhantomDashSkill.RETURN, () => {
      if (!me.alive) return;
      const home = c.occupant(origin) ? c.freeCellNear(origin, me.cell) : origin;
      if (home >= 0) c.dash(me, home);
    });
  }
}

class ChessKitBook {
  private static readonly UNIT_KITS: Readonly<Record<ChessUnitId, () => ChessKit>> = {
    knight: () => ({ basic: new ChessSingleStrike(), skill: new ChessGuardSkill(), perks: [new ChessStatPerk((s) => { s.flatBlock += 10; })] }),
    cleric: () => ({ basic: new ChessMendingTouch([36, 54, 81]), skill: new ChessPrayerSkill(), perks: [] }),
    berserker: () => ({ basic: new ChessSingleStrike(), skill: new ChessRageSkill(), perks: [new ChessBerserkerPerk()] }),
    archer: () => ({ basic: new ChessTwinArrow(), skill: new ChessVolleySkill(), perks: [] }),
    lurker: () => { const state = new ChessLurkerState(); return { basic: new ChessAmbushStrike(state), skill: new ChessVanishSkill(state), perks: [] }; },
    thrower: () => ({ basic: new ChessPoisonFlask(), skill: new ChessFogSkill(), perks: [] }),
    duelist: () => ({ basic: new ChessDashStab(), skill: new ChessFlurrySkill(), perks: [] }),
    warden: () => ({ basic: new ChessSlowingStrike(), skill: new ChessPushSkill(), perks: [] }),
    assassin: () => ({ basic: new ChessSingleStrike(), skill: new ChessExecuteSkill(), perks: [] }),
    druid: () => ({ basic: new ChessVineThorn(), skill: new ChessGroveSkill(), perks: [new ChessStatPerk((s) => { s.manaRegen += 3; })] }),
    pyro: () => ({ basic: new ChessFireOrb(), skill: new ChessMeteorSkill(), perks: [] }),
    cryo: () => ({ basic: new ChessIceOrb(), skill: new ChessBlizzardSkill(), perks: [] }),
    lancer: () => ({ basic: new ChessSingleStrike(), skill: new ChessPierceSkill(), perks: [new ChessLancerPerk()] }),
    engineer: () => { const mark = new ChessTurretMark(); return { basic: new ChessWrenchThrow(mark), skill: new ChessTurretSkill(mark), perks: [] }; },
    sniper: () => ({ basic: new ChessSingleStrike(), skill: new ChessSnipeSkill(), perks: [new ChessStatPerk((s) => { s.farDmgPct += 0.3; })] }),
    shaman: () => { const state = new ChessShamanState(); return { basic: new ChessCurseWave(state), skill: new ChessDomainSkill(state), perks: [] }; },
    smith: () => ({ basic: new ChessDelayedSlam(), skill: new ChessSlamSkill(), perks: [] }),
    chainwraith: () => ({ basic: new ChessSingleStrike(), skill: new ChessHookSkill(), perks: [new ChessStatPerk((s) => { s.manaRegen += 5; })] }),
    victor: () => ({ basic: new ChessMonsterSmash(), skill: new ChessAwakenSkill(), perks: [new ChessStatPerk((s) => { s.regenPct += 0.01; })] }),
    bladedancer: () => ({ basic: new ChessDaggerSpin(), skill: new ChessBladeStormSkill(), perks: [] }),
    astrologer: () => ({ basic: new ChessStarfall(), skill: new ChessGargantuaSkill(), perks: [] }),
    colossus: () => ({ basic: new ChessSingleStrike(), skill: new ChessGolemFormSkill(), perks: [] }),
    marina: () => ({ basic: new ChessTideTouch(), skill: new ChessWaveSkill(), perks: [] }),
    phantom: () => ({ basic: new ChessPiercingSlash(), skill: new ChessPhantomDashSkill(), perks: [] })
  };

  private static readonly MONSTER_KITS: Readonly<Record<Exclude<ChessMonsterId, "turret">, () => ChessKit>> = {
    skeleton: () => ({ basic: new ChessSingleStrike(), skill: null, perks: [] }),
    skeletonCaptain: () => ({ basic: new ChessSingleStrike(), skill: null, perks: [] }),
    golem: () => ({ basic: new ChessGolemStrike(), skill: null, perks: [] }),
    brute: () => ({ basic: new ChessBruteSweep(), skill: null, perks: [] }),
    undeadMinion: () => ({ basic: new ChessSingleStrike(), skill: null, perks: [] })
  };

  static unit(id: ChessUnitId): ChessKit {
    return ChessKitBook.UNIT_KITS[id]();
  }

  static monster(id: Exclude<ChessMonsterId, "turret">): ChessKit {
    return ChessKitBook.MONSTER_KITS[id]();
  }

  static turret(mark: ChessTurretMark, owner: ChessFighter): ChessKit {
    return { basic: new ChessTurretShot(mark, owner), skill: null, perks: [] };
  }
}
