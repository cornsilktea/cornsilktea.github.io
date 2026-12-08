"use strict";
class ChessGreatswordPerk extends ChessPerk {
    shape(s) { s.atkPct += 0.6; s.dmgPct += 0.1; }
}
class ChessTomePerk extends ChessPerk {
    shape(s) { s.dmgPct += 0.3; }
}
class ChessBulwarkPerk extends ChessPerk {
    shape(s) { s.takenMult *= 0.6; }
}
class ChessGiantHeartPerk extends ChessPerk {
    shape(s) { s.hpPct += 0.5; s.regenPct += 0.02; }
}
class ChessStormbladePerk extends ChessPerk {
    constructor() {
        super(...arguments);
        this.bonus = 0;
    }
    shape(s) { s.atkPct += 0.1; s.dmgPct += 0.1; }
    attacked(_c, me) {
        if (this.bonus >= ChessStormbladePerk.CAP - 1e-9)
            return;
        const add = Math.min(ChessStormbladePerk.STEP, ChessStormbladePerk.CAP - this.bonus);
        this.bonus += add;
        me.sheet.asPct += add;
    }
}
ChessStormbladePerk.STEP = 0.06;
ChessStormbladePerk.CAP = 0.6;
class ChessShadowmailPerk extends ChessPerk {
    constructor() {
        super(...arguments);
        this.used = false;
    }
    shape(s) { s.atkPct += 0.1; s.takenMult *= 0.9; }
    hurt(c, me) {
        if (this.used || !me.alive || me.hpRatio() >= 0.5)
            return;
        this.used = true;
        me.status.cleanse();
        me.status.invulnUntil = c.time + ChessShadowmailPerk.GUARD_SECONDS;
        c.hide(me, ChessShadowmailPerk.GUARD_SECONDS);
    }
}
ChessShadowmailPerk.GUARD_SECONDS = 2;
class ChessWaraxePerk extends ChessPerk {
    shape(s) { s.atkPct += 0.3; s.hpPct += 0.3; }
}
class ChessCrystalPerk extends ChessPerk {
    shape(s, me) {
        s.dmgPct += 0.1;
        s.takenMult *= 0.9;
        s.manaOnAttack += 5;
        s.bonusMana += me.manaMax / 2;
    }
}
class ChessBurnRule {
    static apply(c, source, target, seconds) {
        if (target.alive)
            target.status.burn.apply(source, c.time + seconds);
    }
}
ChessBurnRule.ITEM_SECONDS = 10;
class ChessFlameOrbPerk extends ChessPerk {
    shape(s) { s.dmgPct += 0.1; s.hpPct += 0.1; }
    hit(c, me, target) {
        ChessBurnRule.apply(c, me, target, ChessBurnRule.ITEM_SECONDS);
    }
}
class ChessFlameShieldPerk extends ChessPerk {
    constructor() {
        super(...arguments);
        this.clock = 0;
    }
    shape(s) { s.takenMult *= 0.9; s.hpPct += 0.1; }
    begin(c, me) {
        const foe = c.nearestEnemy(me);
        if (foe)
            ChessBurnRule.apply(c, me, foe, ChessBurnRule.ITEM_SECONDS);
    }
    tick(c, me, dt) {
        this.clock += dt;
        if (this.clock < ChessFlameShieldPerk.PERIOD)
            return;
        this.clock -= ChessFlameShieldPerk.PERIOD;
        for (const foe of c.around(me.cell, 1, me.team === 0 ? 1 : 0))
            ChessBurnRule.apply(c, me, foe, ChessBurnRule.ITEM_SECONDS);
    }
}
ChessFlameShieldPerk.PERIOD = 2;
class ChessGearBook {
    static make(id) {
        return ChessGearBook.MAKERS[id]();
    }
}
ChessGearBook.MAKERS = {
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
class ChessStatPerk extends ChessPerk {
    constructor(change) {
        super();
        this.change = change;
    }
    shape(s) { this.change(s); }
}
class ChessTrait {
    constructor(id) {
        this.id = id;
    }
    isMember(f) {
        const id = f.unitId;
        if (!id)
            return false;
        const spec = ChessUnitBook.get(id);
        return spec.origin === this.id || spec.role === this.id;
    }
    grant(_tier, _f) { return null; }
    teamPerk(_tier) { return null; }
}
class ChessKingdomShield extends ChessTeamPerk {
    constructor(tier) {
        super();
        this.tier = tier;
    }
    begin(c, team) {
        for (const f of c.fighters)
            if (f.team === team && !f.summon)
                c.shield(f, f.maxHp * ChessKingdomShield.SHARE[this.tier]);
    }
}
ChessKingdomShield.SHARE = [0, 0.1, 0.2, 0.35];
class ChessKingdomTrait extends ChessTrait {
    constructor() { super("kingdom"); }
    grant(tier, f) {
        const bonus = ChessKingdomTrait.DAMAGE[tier];
        return bonus > 0 && !f.summon ? new ChessStatPerk((s) => { s.dmgPct += bonus; }) : null;
    }
    teamPerk(tier) { return new ChessKingdomShield(tier); }
}
ChessKingdomTrait.DAMAGE = [0, 0, 0.1, 0.25];
class ChessWildTrait extends ChessTrait {
    constructor() { super("wild"); }
    grant(tier, f) {
        return this.isMember(f) ? new ChessStatPerk((s) => { s.hpPct += ChessWildTrait.HP[tier]; s.asPct += ChessWildTrait.HASTE[tier]; }) : null;
    }
}
ChessWildTrait.HP = [0, 0.15, 0.3, 0.5];
ChessWildTrait.HASTE = [0, 0.1, 0.2, 0.35];
class ChessElementalBrand extends ChessPerk {
    constructor(seconds, power) {
        super();
        this.seconds = seconds;
        this.power = power;
    }
    shape(s) { s.skillDmgPct += this.power; }
    hit(c, me, target, kind) {
        if (kind === "skill")
            ChessBurnRule.apply(c, me, target, this.seconds);
    }
}
class ChessElementalTrait extends ChessTrait {
    constructor() { super("elemental"); }
    grant(tier, f) {
        return this.isMember(f) ? new ChessElementalBrand(ChessElementalTrait.BURN_SECONDS[tier], ChessElementalTrait.SKILL[tier]) : null;
    }
}
ChessElementalTrait.BURN_SECONDS = [0, 5, 10];
ChessElementalTrait.SKILL = [0, 0, 0.15];
class ChessUndeadRise extends ChessTeamPerk {
    allyDied(c, fallen) {
        const id = fallen.unitId;
        if (!id || ChessUnitBook.get(id).origin !== "undead")
            return;
        c.summon(fallen.team, ChessMonsterBook.get("undeadMinion"), fallen.cell, ChessKitBook.monster("undeadMinion"));
    }
}
class ChessUndeadGolem extends ChessTeamPerk {
    begin(c, team) {
        let hp = 0;
        let cell = -1;
        for (const f of c.fighters) {
            if (f.team !== team || !f.unitId || ChessUnitBook.get(f.unitId).origin !== "undead")
                continue;
            hp += f.maxHp;
            if (cell < 0)
                cell = f.cell;
        }
        if (cell < 0)
            return;
        const spec = ChessMonsterBook.scaled("golem", Math.max(ChessUndeadGolem.MIN_HP, hp * ChessUndeadGolem.HP_SHARE), ChessUndeadGolem.ATK);
        c.summon(team, spec, cell, ChessKitBook.monster("golem"));
    }
}
ChessUndeadGolem.HP_SHARE = 0.22;
ChessUndeadGolem.MIN_HP = 700;
ChessUndeadGolem.ATK = 60;
class ChessUndeadTrait extends ChessTrait {
    constructor() { super("undead"); }
    teamPerk(tier) { return tier >= 2 ? new ChessTeamPerkPair(new ChessUndeadRise(), new ChessUndeadGolem()) : new ChessUndeadRise(); }
}
class ChessTeamPerkPair extends ChessTeamPerk {
    constructor(first, second) {
        super();
        this.first = first;
        this.second = second;
    }
    begin(c, team) { this.first.begin(c, team); this.second.begin(c, team); }
    tick(c, team, dt) { this.first.tick(c, team, dt); this.second.tick(c, team, dt); }
    allyCast(c, caster) { this.first.allyCast(c, caster); this.second.allyCast(c, caster); }
    allyDied(c, fallen) { this.first.allyDied(c, fallen); this.second.allyDied(c, fallen); }
}
class ChessMercTrait extends ChessTrait {
    constructor() { super("merc"); }
    static winGold(tier) {
        return ChessMercTrait.WIN_GOLD[Math.min(tier, ChessMercTrait.WIN_GOLD.length - 1)];
    }
}
ChessMercTrait.WIN_GOLD = [0, 5, 10];
class ChessGuardianTrait extends ChessTrait {
    constructor() { super("guardian"); }
    grant(tier, f) {
        return this.isMember(f) ? new ChessStatPerk((s) => { s.takenMult *= ChessGuardianTrait.TAKEN[tier]; }) : null;
    }
    teamPerk(tier) { return tier >= 2 ? new ChessGuardAura() : null; }
}
ChessGuardianTrait.TAKEN = [1, 0.85, 0.7];
ChessGuardianTrait.AURA = 0.9;
class ChessGuardAura extends ChessTeamPerk {
    begin(c, team) { c.guardAura[team] = ChessGuardianTrait.AURA; }
}
class ChessTrophyPerk extends ChessPerk {
    constructor(step) {
        super();
        this.step = step;
    }
    slew(_c, me) { me.sheet.atkPct += this.step; }
}
class ChessFighterTrait extends ChessTrait {
    constructor() { super("fighter"); }
    grant(tier, f) {
        return this.isMember(f) ? new ChessTrophyPerk(ChessFighterTrait.KILL_ATK[tier]) : null;
    }
}
ChessFighterTrait.KILL_ATK = [0, 0.3, 0.7];
class ChessFocusPerk extends ChessPerk {
    constructor(step) {
        super();
        this.step = step;
        this.last = null;
        this.stacks = 0;
    }
    attacked(_c, me, target) {
        const next = target === this.last ? Math.min(ChessFocusPerk.MAX_STACKS, this.stacks + 1) : 0;
        me.sheet.asPct += (next - this.stacks) * this.step;
        this.stacks = next;
        this.last = target;
    }
}
ChessFocusPerk.MAX_STACKS = 5;
class ChessMarksmanTrait extends ChessTrait {
    constructor() { super("marksman"); }
    grant(tier, f) {
        return this.isMember(f) ? new ChessFocusPerk(ChessMarksmanTrait.STEP[tier]) : null;
    }
}
ChessMarksmanTrait.STEP = [0, 0.06, 0.1];
class ChessMageTrait extends ChessTrait {
    constructor() { super("mage"); }
    grant(tier, f) {
        return this.isMember(f) ? new ChessStatPerk((s) => { s.skillDmgPct += ChessMageTrait.SKILL[tier]; }) : null;
    }
}
ChessMageTrait.SKILL = [0, 0.2, 0.35];
class ChessAssassinTrait extends ChessTrait {
    constructor() { super("assassin"); }
    grant(tier, f) {
        return this.isMember(f) ? new ChessStatPerk((s) => { s.lowHpDmgPct += ChessAssassinTrait.EXECUTE[tier]; }) : null;
    }
}
ChessAssassinTrait.EXECUTE = [0, 0.2, 0.45];
class ChessHealerTrait extends ChessTrait {
    constructor() { super("healer"); }
    grant(tier, f) {
        return this.isMember(f) ? new ChessStatPerk((s) => { s.healPowerPct += ChessHealerTrait.POWER[tier]; }) : null;
    }
}
ChessHealerTrait.POWER = [0, 0.35, 0.7];
class ChessTraitRules {
    static apply(c, team, tiers, fighters) {
        for (const trait of ChessTraitRules.TRAITS) {
            const tier = tiers.get(trait.id) ?? 0;
            if (tier <= 0)
                continue;
            const shared = trait.teamPerk(tier);
            if (shared)
                c.teamPerks[team].push(shared);
            for (const f of fighters) {
                const perk = trait.grant(tier, f);
                if (perk)
                    f.perks.push(perk);
            }
        }
    }
}
ChessTraitRules.TRAITS = [
    new ChessKingdomTrait(), new ChessWildTrait(), new ChessElementalTrait(), new ChessUndeadTrait(),
    new ChessMercTrait(), new ChessGuardianTrait(), new ChessFighterTrait(), new ChessMarksmanTrait(),
    new ChessMageTrait(), new ChessAssassinTrait(), new ChessHealerTrait()
];
