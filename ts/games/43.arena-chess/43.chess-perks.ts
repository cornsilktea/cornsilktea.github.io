class ChessGreatswordPerk extends ChessPerk {
  shape(s: ChessStatSheet): void { s.atkPct += 0.6; s.dmgPct += 0.1; }
}

class ChessTomePerk extends ChessPerk {
  shape(s: ChessStatSheet): void { s.dmgPct += 0.3; }
}

class ChessBulwarkPerk extends ChessPerk {
  shape(s: ChessStatSheet): void { s.takenMult *= 0.6; }
}

class ChessGiantHeartPerk extends ChessPerk {
  shape(s: ChessStatSheet): void { s.hpPct += 0.5; s.regenPct += 0.02; }
}

class ChessStormbladePerk extends ChessPerk {
  static readonly STEP = 0.06;
  static readonly CAP = 0.6;
  private bonus = 0;
  shape(s: ChessStatSheet): void { s.atkPct += 0.1; s.dmgPct += 0.1; }
  attacked(_c: ChessCombat, me: ChessFighter): void {
    if (this.bonus >= ChessStormbladePerk.CAP - 1e-9) return;
    const add = Math.min(ChessStormbladePerk.STEP, ChessStormbladePerk.CAP - this.bonus);
    this.bonus += add;
    me.sheet.asPct += add;
  }
}

class ChessShadowmailPerk extends ChessPerk {
  static readonly GUARD_SECONDS = 2;
  private used = false;
  shape(s: ChessStatSheet): void { s.atkPct += 0.1; s.takenMult *= 0.9; }
  hurt(c: ChessCombat, me: ChessFighter): void {
    if (this.used || !me.alive || me.hpRatio() >= 0.5) return;
    this.used = true;
    me.status.cleanse();
    me.status.invulnUntil = c.time + ChessShadowmailPerk.GUARD_SECONDS;
    c.hide(me, ChessShadowmailPerk.GUARD_SECONDS);
  }
}

class ChessWaraxePerk extends ChessPerk {
  shape(s: ChessStatSheet): void { s.atkPct += 0.3; s.hpPct += 0.3; }
}

class ChessCrystalPerk extends ChessPerk {
  shape(s: ChessStatSheet, me: ChessFighter): void {
    s.dmgPct += 0.1;
    s.takenMult *= 0.9;
    s.manaOnAttack += 5;
    s.bonusMana += me.manaMax / 2;
  }
}

class ChessBurnRule {
  static readonly ITEM_SECONDS = 10;
  static apply(c: ChessCombat, source: ChessFighter | null, target: ChessFighter, seconds: number): void {
    if (target.alive) target.status.burn.apply(source, c.time + seconds);
  }
}

class ChessFlameOrbPerk extends ChessPerk {
  shape(s: ChessStatSheet): void { s.dmgPct += 0.1; s.hpPct += 0.1; }
  hit(c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    ChessBurnRule.apply(c, me, target, ChessBurnRule.ITEM_SECONDS);
  }
}

class ChessFlameShieldPerk extends ChessPerk {
  static readonly PERIOD = 2;
  private clock = 0;
  shape(s: ChessStatSheet): void { s.takenMult *= 0.9; s.hpPct += 0.1; }
  begin(c: ChessCombat, me: ChessFighter): void {
    const foe = c.nearestEnemy(me);
    if (foe) ChessBurnRule.apply(c, me, foe, ChessBurnRule.ITEM_SECONDS);
  }
  tick(c: ChessCombat, me: ChessFighter, dt: number): void {
    this.clock += dt;
    if (this.clock < ChessFlameShieldPerk.PERIOD) return;
    this.clock -= ChessFlameShieldPerk.PERIOD;
    for (const foe of c.around(me.cell, 1, me.team === 0 ? 1 : 0)) ChessBurnRule.apply(c, me, foe, ChessBurnRule.ITEM_SECONDS);
  }
}

class ChessGearBook {
  private static readonly MAKERS: Readonly<Record<ChessGearId, () => ChessPerk>> = {
    greatsword: () => new ChessGreatswordPerk(),
    tome: () => new ChessTomePerk(),
    bulwark: () => new ChessBulwarkPerk(),
    giantheart: () => new ChessGiantHeartPerk(),
    stormblade: () => new ChessStormbladePerk(),
    shadowmail: () => new ChessShadowmailPerk(),
    waraxe: () => new ChessWaraxePerk(),
    crystal: () => new ChessCrystalPerk(),
    flameorb: () => new ChessFlameOrbPerk(),
    flameshield: () => new ChessFlameShieldPerk()
  };

  static make(id: ChessGearId): ChessPerk {
    return ChessGearBook.MAKERS[id]();
  }
}

class ChessStatPerk extends ChessPerk {
  constructor(private readonly change: (s: ChessStatSheet) => void) { super(); }
  shape(s: ChessStatSheet): void { this.change(s); }
}

abstract class ChessTrait {
  constructor(readonly id: ChessTraitId) {}

  isMember(f: ChessFighter): boolean {
    const id = f.unitId;
    if (!id) return false;
    const spec = ChessUnitBook.get(id);
    return spec.origin === this.id || spec.role === this.id;
  }

  grant(_tier: number, _f: ChessFighter): ChessPerk | null { return null; }
  teamPerk(_tier: number): ChessTeamPerk | null { return null; }
}

class ChessKingdomShield extends ChessTeamPerk {
  static readonly SHARE: readonly number[] = [0, 0.1, 0.2, 0.35];
  constructor(private readonly tier: number) { super(); }
  begin(c: ChessCombat, team: ChessTeam): void {
    for (const f of c.fighters) if (f.team === team && !f.summon) c.shield(f, f.maxHp * ChessKingdomShield.SHARE[this.tier]);
  }
}

class ChessKingdomTrait extends ChessTrait {
  static readonly DAMAGE: readonly number[] = [0, 0, 0.1, 0.25];
  constructor() { super("kingdom"); }
  grant(tier: number, f: ChessFighter): ChessPerk | null {
    const bonus = ChessKingdomTrait.DAMAGE[tier];
    return bonus > 0 && !f.summon ? new ChessStatPerk((s) => { s.dmgPct += bonus; }) : null;
  }
  teamPerk(tier: number): ChessTeamPerk { return new ChessKingdomShield(tier); }
}

class ChessWildTrait extends ChessTrait {
  static readonly HP: readonly number[] = [0, 0.15, 0.3, 0.5];
  static readonly HASTE: readonly number[] = [0, 0.1, 0.2, 0.35];
  constructor() { super("wild"); }
  grant(tier: number, f: ChessFighter): ChessPerk | null {
    return this.isMember(f) ? new ChessStatPerk((s) => { s.hpPct += ChessWildTrait.HP[tier]; s.asPct += ChessWildTrait.HASTE[tier]; }) : null;
  }
}

class ChessElementalBrand extends ChessPerk {
  constructor(private readonly seconds: number, private readonly power: number) { super(); }
  shape(s: ChessStatSheet): void { s.skillDmgPct += this.power; }
  hit(c: ChessCombat, me: ChessFighter, target: ChessFighter, kind: ChessHitKind): void {
    if (kind === "skill") ChessBurnRule.apply(c, me, target, this.seconds);
  }
}

class ChessElementalTrait extends ChessTrait {
  static readonly BURN_SECONDS: readonly number[] = [0, 5, 10];
  static readonly SKILL: readonly number[] = [0, 0, 0.15];
  constructor() { super("elemental"); }
  grant(tier: number, f: ChessFighter): ChessPerk | null {
    return this.isMember(f) ? new ChessElementalBrand(ChessElementalTrait.BURN_SECONDS[tier], ChessElementalTrait.SKILL[tier]) : null;
  }
}

class ChessUndeadRise extends ChessTeamPerk {
  allyDied(c: ChessCombat, fallen: ChessFighter): void {
    const id = fallen.unitId;
    if (!id || ChessUnitBook.get(id).origin !== "undead") return;
    c.summon(fallen.team, ChessMonsterBook.get("undeadMinion"), fallen.cell, ChessKitBook.monster("undeadMinion"));
  }
}

class ChessUndeadGolem extends ChessTeamPerk {
  static readonly HP_SHARE = 0.22;
  static readonly MIN_HP = 550;
  static readonly ATK = 50;
  begin(c: ChessCombat, team: ChessTeam): void {
    let hp = 0;
    let cell = -1;
    for (const f of c.fighters) {
      if (f.team !== team || !f.unitId || ChessUnitBook.get(f.unitId).origin !== "undead") continue;
      hp += f.maxHp;
      if (cell < 0) cell = f.cell;
    }
    if (cell < 0) return;
    const spec = ChessMonsterBook.scaled("golem", Math.max(ChessUndeadGolem.MIN_HP, hp * ChessUndeadGolem.HP_SHARE), ChessUndeadGolem.ATK);
    c.summon(team, spec, cell, ChessKitBook.monster("golem"));
  }
}

class ChessUndeadTrait extends ChessTrait {
  constructor() { super("undead"); }
  teamPerk(tier: number): ChessTeamPerk { return tier >= 2 ? new ChessTeamPerkPair(new ChessUndeadRise(), new ChessUndeadGolem()) : new ChessUndeadRise(); }
}

class ChessTeamPerkPair extends ChessTeamPerk {
  constructor(private readonly first: ChessTeamPerk, private readonly second: ChessTeamPerk) { super(); }
  begin(c: ChessCombat, team: ChessTeam): void { this.first.begin(c, team); this.second.begin(c, team); }
  tick(c: ChessCombat, team: ChessTeam, dt: number): void { this.first.tick(c, team, dt); this.second.tick(c, team, dt); }
  allyCast(c: ChessCombat, caster: ChessFighter): void { this.first.allyCast(c, caster); this.second.allyCast(c, caster); }
  allyDied(c: ChessCombat, fallen: ChessFighter): void { this.first.allyDied(c, fallen); this.second.allyDied(c, fallen); }
}

class ChessMercTrait extends ChessTrait {
  static readonly WIN_GOLD: readonly number[] = [0, 7, 16];
  constructor() { super("merc"); }
  static winGold(tier: number): number {
    return ChessMercTrait.WIN_GOLD[Math.min(tier, ChessMercTrait.WIN_GOLD.length - 1)];
  }
}

class ChessGuardianTrait extends ChessTrait {
  static readonly TAKEN: readonly number[] = [1, 0.85, 0.7];
  static readonly AURA = 0.9;
  constructor() { super("guardian"); }
  grant(tier: number, f: ChessFighter): ChessPerk | null {
    return this.isMember(f) ? new ChessStatPerk((s) => { s.takenMult *= ChessGuardianTrait.TAKEN[tier]; }) : null;
  }
  teamPerk(tier: number): ChessTeamPerk | null { return tier >= 2 ? new ChessGuardAura() : null; }
}

class ChessGuardAura extends ChessTeamPerk {
  begin(c: ChessCombat, team: ChessTeam): void { c.guardAura[team] = ChessGuardianTrait.AURA; }
}

class ChessTrophyPerk extends ChessPerk {
  constructor(private readonly step: number) { super(); }
  slew(_c: ChessCombat, me: ChessFighter): void { me.sheet.atkPct += this.step; }
}

class ChessFighterTrait extends ChessTrait {
  static readonly KILL_ATK: readonly number[] = [0, 0.5, 1.1];
  constructor() { super("fighter"); }
  grant(tier: number, f: ChessFighter): ChessPerk | null {
    return this.isMember(f) ? new ChessTrophyPerk(ChessFighterTrait.KILL_ATK[tier]) : null;
  }
}

class ChessFocusPerk extends ChessPerk {
  static readonly MAX_STACKS = 5;
  private last: ChessFighter | null = null;
  private stacks = 0;
  constructor(private readonly step: number) { super(); }
  attacked(_c: ChessCombat, me: ChessFighter, target: ChessFighter): void {
    const next = target === this.last ? Math.min(ChessFocusPerk.MAX_STACKS, this.stacks + 1) : 0;
    me.sheet.asPct += (next - this.stacks) * this.step;
    this.stacks = next;
    this.last = target;
  }
}

class ChessMarksmanTrait extends ChessTrait {
  static readonly STEP: readonly number[] = [0, 0.06, 0.1];
  constructor() { super("marksman"); }
  grant(tier: number, f: ChessFighter): ChessPerk | null {
    return this.isMember(f) ? new ChessFocusPerk(ChessMarksmanTrait.STEP[tier]) : null;
  }
}

class ChessMageTrait extends ChessTrait {
  static readonly SKILL: readonly number[] = [0, 0.15, 0.3];
  constructor() { super("mage"); }
  grant(tier: number, f: ChessFighter): ChessPerk | null {
    return this.isMember(f) ? new ChessStatPerk((s) => { s.skillDmgPct += ChessMageTrait.SKILL[tier]; }) : null;
  }
}

class ChessAssassinTrait extends ChessTrait {
  static readonly EXECUTE: readonly number[] = [0, 0.2, 0.45];
  constructor() { super("assassin"); }
  grant(tier: number, f: ChessFighter): ChessPerk | null {
    return this.isMember(f) ? new ChessStatPerk((s) => { s.lowHpDmgPct += ChessAssassinTrait.EXECUTE[tier]; }) : null;
  }
}

class ChessHealerTrait extends ChessTrait {
  static readonly POWER: readonly number[] = [0, 0.35, 0.7];
  constructor() { super("healer"); }
  grant(tier: number, f: ChessFighter): ChessPerk | null {
    return this.isMember(f) ? new ChessStatPerk((s) => { s.healPowerPct += ChessHealerTrait.POWER[tier]; }) : null;
  }
}

class ChessTraitRules {
  private static readonly TRAITS: readonly ChessTrait[] = [
    new ChessKingdomTrait(), new ChessWildTrait(), new ChessElementalTrait(), new ChessUndeadTrait(),
    new ChessMercTrait(), new ChessGuardianTrait(), new ChessFighterTrait(), new ChessMarksmanTrait(),
    new ChessMageTrait(), new ChessAssassinTrait(), new ChessHealerTrait()
  ];

  static apply(c: ChessCombat, team: ChessTeam, tiers: ReadonlyMap<ChessTraitId, number>, fighters: readonly ChessFighter[]): void {
    for (const trait of ChessTraitRules.TRAITS) {
      const tier = tiers.get(trait.id) ?? 0;
      if (tier <= 0) continue;
      const shared = trait.teamPerk(tier);
      if (shared) c.teamPerks[team].push(shared);
      for (const f of fighters) {
        const perk = trait.grant(tier, f);
        if (perk) f.perks.push(perk);
      }
    }
  }
}
