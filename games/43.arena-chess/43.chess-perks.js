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
    teamPerk(tier) { return new ChessKingdomShield(tier); }
}
class ChessWildTrait extends ChessTrait {
    constructor() { super("wild"); }
    grant(tier, f) {
        return this.isMember(f) ? new ChessStatPerk((s) => { s.hpPct += ChessWildTrait.HP[tier]; }) : null;
    }
}
ChessWildTrait.HP = [0, 0.15, 0.3, 0.5];
class ChessElementalSurge extends ChessTeamPerk {
    allyCast(c, caster) {
        for (const f of c.fighters) {
            if (!f.alive || f.team !== caster.team || !f.unitId)
                continue;
            if (ChessUnitBook.get(f.unitId).origin === "elemental")
                f.gainMana(ChessElementalSurge.MANA);
        }
    }
}
ChessElementalSurge.MANA = 10;
class ChessElementalTrait extends ChessTrait {
    constructor() { super("elemental"); }
    grant(_tier, f) {
        return this.isMember(f) ? new ChessStatPerk((s) => { s.bonusMana += ChessElementalTrait.START_MANA; }) : null;
    }
    teamPerk(tier) { return tier >= 2 ? new ChessElementalSurge() : null; }
}
ChessElementalTrait.START_MANA = 30;
class ChessUndeadRise extends ChessTeamPerk {
    constructor(tier) {
        super();
        this.tier = tier;
    }
    allyDied(c, fallen) {
        const id = fallen.unitId;
        if (!id || ChessUnitBook.get(id).origin !== "undead")
            return;
        for (const foe of c.around(fallen.cell, 1, fallen.team === 0 ? 1 : 0))
            c.stun(foe, ChessUndeadRise.STUN);
        if (this.tier >= 2)
            c.summon(fallen.team, ChessMonsterBook.get("undeadMinion"), fallen.cell, ChessKitBook.monster("undeadMinion"));
    }
}
ChessUndeadRise.STUN = 1;
class ChessUndeadTrait extends ChessTrait {
    constructor() { super("undead"); }
    teamPerk(tier) { return new ChessUndeadRise(tier); }
}
class ChessMercTrait extends ChessTrait {
    constructor() { super("merc"); }
    grant(tier, f) {
        return tier >= 1 && this.isMember(f) ? new ChessStatPerk((s) => { s.atkPct += ChessMercTrait.ATK[tier]; }) : null;
    }
}
ChessMercTrait.ATK = [0, 0.15, 0.45];
ChessMercTrait.WIN_GOLD = 2;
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
class ChessFighterTrait extends ChessTrait {
    constructor() { super("fighter"); }
    grant(tier, f) {
        return this.isMember(f) ? new ChessStatPerk((s) => { s.lifesteal += ChessFighterTrait.STEAL[tier]; }) : null;
    }
}
ChessFighterTrait.STEAL = [0, 0.2, 0.4];
class ChessMarksmanTrait extends ChessTrait {
    constructor() { super("marksman"); }
    grant(tier, f) {
        return this.isMember(f) ? new ChessStatPerk((s) => { s.asPct += ChessMarksmanTrait.HASTE[tier]; }) : null;
    }
}
ChessMarksmanTrait.HASTE = [0, 0.2, 0.45];
class ChessMageTrait extends ChessTrait {
    constructor() { super("mage"); }
    grant(tier, f) {
        return this.isMember(f) ? new ChessStatPerk((s) => { s.skillDmgPct += ChessMageTrait.SKILL[tier]; }) : null;
    }
}
ChessMageTrait.SKILL = [0, 0.2, 0.5];
class ChessAssassinTrait extends ChessTrait {
    constructor() { super("assassin"); }
    grant(tier, f) {
        return this.isMember(f) ? new ChessStatPerk((s) => { s.lowHpDmgPct += ChessAssassinTrait.EXECUTE[tier]; }) : null;
    }
}
ChessAssassinTrait.EXECUTE = [0, 0.2, 0.45];
class ChessHealerPulse extends ChessTeamPerk {
    constructor() {
        super(...arguments);
        this.clock = 0;
    }
    tick(c, team, dt) {
        this.clock += dt;
        if (this.clock < ChessHealerPulse.PERIOD)
            return;
        this.clock -= ChessHealerPulse.PERIOD;
        for (const f of c.fighters)
            if (f.alive && f.team === team && !f.summon)
                c.heal(f, f, f.maxHp * ChessHealerPulse.SHARE);
    }
}
ChessHealerPulse.PERIOD = 5;
ChessHealerPulse.SHARE = 0.05;
class ChessHealerTrait extends ChessTrait {
    constructor() { super("healer"); }
    grant(_tier, f) {
        return f.summon ? null : new ChessStatPerk((s) => { s.healRecvPct += ChessHealerTrait.RECEIVED; });
    }
    teamPerk(tier) { return tier >= 2 ? new ChessHealerPulse() : null; }
}
ChessHealerTrait.RECEIVED = 0.3;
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
