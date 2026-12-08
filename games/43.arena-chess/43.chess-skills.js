"use strict";
class ChessFoe {
    static of(f) {
        return f.team === 0 ? 1 : 0;
    }
}
class ChessSingleStrike extends ChessBasicAttack {
    strike(c, me, target) {
        c.dealDamage(me, target, me.attackPower(c), "attack");
    }
}
class ChessSlowingStrike extends ChessBasicAttack {
    strike(c, me, target) {
        c.dealDamage(me, target, me.attackPower(c), "attack");
        c.slow(target, ChessSlowingStrike.SLOW, ChessSlowingStrike.SECONDS);
    }
}
ChessSlowingStrike.SLOW = 0.2;
ChessSlowingStrike.SECONDS = 2;
class ChessTwinArrow extends ChessBasicAttack {
    constructor() {
        super(...arguments);
        this.bonus = 0;
    }
    missileLook() { return "twin"; }
    strike(c, me, target) {
        for (let i = 0; i < 2 && target.alive; i++) {
            if (c.dealDamage(me, target, me.attackPower(c), "attack") > 0 && this.bonus < ChessTwinArrow.CAP - 1e-9) {
                this.bonus += ChessTwinArrow.STEP;
                me.sheet.asPct += ChessTwinArrow.STEP;
            }
        }
    }
}
ChessTwinArrow.STEP = 0.04;
ChessTwinArrow.CAP = 0.2;
class ChessLurkerState {
    constructor() {
        this.bonus = 0;
    }
}
class ChessAmbushStrike extends ChessBasicAttack {
    constructor(state) {
        super();
        this.state = state;
    }
    strike(c, me, target) {
        c.dealDamage(me, target, me.attackPower(c), "attack");
        if (this.state.bonus > 0 && target.alive)
            c.dealDamage(me, target, this.state.bonus, "skill");
        this.state.bonus = 0;
    }
}
class ChessDashStab extends ChessBasicAttack {
    ranged() { return false; }
    meleeLook() { return "thrust"; }
    lead(c, me, target) {
        if (ChessHex.dist(me.cell, target.cell) <= 1)
            return 0;
        const spot = c.freeCellNear(target.cell, me.cell);
        return spot >= 0 && ChessHex.dist(spot, target.cell) === 1 ? c.dash(me, spot) : 0;
    }
    strike(c, me, target) {
        if (c.dealDamage(me, target, me.attackPower(c), "attack") > 0)
            c.heal(me, me, ChessStarScale.pick(ChessDashStab.HEAL, me.star));
    }
}
ChessDashStab.HEAL = [12, 18, 27];
class ChessPoisonFlask extends ChessBasicAttack {
    constructor() {
        super(...arguments);
        this.spot = -1;
    }
    missileLook() { return "flask"; }
    aim(c, me, target) {
        const spot = c.bestSpot(me, me.range, 1, ChessFoe.of(me));
        this.spot = spot >= 0 ? spot : target.cell;
        return this.spot;
    }
    strike(c, me, target) {
        const spot = this.spot >= 0 ? this.spot : target.cell;
        c.cue(me, "splash", spot, 1, 0.8);
        for (const foe of c.around(spot, 1, ChessFoe.of(me))) {
            c.dealDamage(me, foe, me.attackPower(c), "attack");
            foe.status.poison.apply(me, c.time + ChessPoisonFlask.SECONDS);
        }
    }
}
ChessPoisonFlask.SECONDS = 3;
class ChessMendingTouch extends ChessBasicAttack {
    constructor(heal) {
        super();
        this.heal = heal;
    }
    wantsAllies(c, me) {
        return c.alliesOf(me).some((f) => f !== me && !f.summon);
    }
    strike(c, me, target) {
        if (target.team === me.team)
            c.heal(me, target, ChessStarScale.pick(this.heal, me.star));
        else
            c.dealDamage(me, target, me.attackPower(c), "attack");
    }
}
class ChessTideTouch extends ChessBasicAttack {
    wantsAllies(c, me) {
        return c.alliesOf(me).some((f) => !f.summon && f.hp < f.maxHp - 1e-6);
    }
    strike(c, me, target) {
        if (target.team !== me.team) {
            c.dealDamage(me, target, me.attackPower(c), "attack");
            return;
        }
        const amount = ChessStarScale.pick(ChessTideTouch.HEAL, me.star);
        c.heal(me, target, amount);
        const next = c.mostHurtAlly(me, target);
        if (next && next.hp < next.maxHp - 1e-6)
            c.heal(me, next, amount);
    }
}
ChessTideTouch.HEAL = [48, 72, 300];
class ChessVineThorn extends ChessBasicAttack {
    strike(c, me, target) {
        c.dealDamage(me, target, me.attackPower(c), "attack");
        c.root(target, ChessVineThorn.ROOT);
    }
}
ChessVineThorn.ROOT = 0.5;
class ChessFireOrb extends ChessBasicAttack {
    strike(c, me, target) {
        c.dealDamage(me, target, me.attackPower(c), "attack");
        ChessBurnRule.apply(c, me, target, ChessFireOrb.BURN);
    }
}
ChessFireOrb.BURN = 4;
class ChessIceOrb extends ChessBasicAttack {
    constructor() {
        super(...arguments);
        this.chill = new Map();
    }
    strike(c, me, target) {
        c.dealDamage(me, target, me.attackPower(c), "attack");
        c.slow(target, ChessIceOrb.SLOW, ChessIceOrb.SLOW_SECONDS);
        const stacks = (this.chill.get(target.uid) ?? 0) + 1;
        if (stacks >= ChessIceOrb.FREEZE_STACKS) {
            c.stun(target, ChessIceOrb.FREEZE);
            this.chill.set(target.uid, 0);
        }
        else
            this.chill.set(target.uid, stacks);
    }
}
ChessIceOrb.SLOW = 0.2;
ChessIceOrb.SLOW_SECONDS = 2;
ChessIceOrb.FREEZE_STACKS = 3;
ChessIceOrb.FREEZE = 1;
class ChessTurretMark {
    constructor() {
        this.target = null;
    }
}
class ChessWrenchThrow extends ChessBasicAttack {
    constructor(mark) {
        super();
        this.mark = mark;
    }
    strike(c, me, target) {
        c.dealDamage(me, target, me.attackPower(c), "attack");
        this.mark.target = target;
    }
}
class ChessTurretShot extends ChessBasicAttack {
    constructor(mark, owner) {
        super();
        this.mark = mark;
        this.owner = owner;
    }
    pickTarget(c, me) {
        const marked = this.mark.target;
        if (marked && c.targetable(marked) && ChessHex.dist(me.cell, marked.cell) <= me.range)
            return marked;
        return c.nearestEnemy(me, me.range);
    }
    strike(c, _me, target) {
        c.dealDamage(this.owner.alive ? this.owner : null, target, ChessStarScale.pick(ChessTurretSkill.SHOT, this.owner.star), "skill");
    }
}
class ChessShamanState {
    constructor() {
        this.domain = null;
        this.reachAll = false;
        this.curses = new Map();
    }
}
class ChessCurseWave extends ChessBasicAttack {
    constructor(state) {
        super();
        this.state = state;
    }
    pickTarget(c, me) {
        const domain = this.state.domain;
        this.state.reachAll = false;
        if (domain && domain.active(c)) {
            const inside = c.closest(me.cell, c.enemiesOf(me).filter((f) => c.targetable(f) && ChessHex.dist(domain.center, f.cell) <= domain.radius()));
            if (inside) {
                this.state.reachAll = true;
                return inside;
            }
        }
        return super.pickTarget(c, me);
    }
    reach(me) {
        return this.state.reachAll ? ChessHex.ROWS * 2 : me.range;
    }
    strike(c, me, target) {
        const domain = this.state.domain;
        if (domain && domain.active(c) && ChessHex.dist(domain.center, target.cell) <= domain.radius()) {
            c.cue(me, "shock", target.cell);
            c.dealDamage(me, target, target.maxHp * ChessStarScale.pick(ChessCurseWave.DOMAIN_SHARE, me.star), "attack");
            c.stun(target, ChessCurseWave.DOMAIN_STUN);
            return;
        }
        if (ChessHex.dist(me.cell, target.cell) > me.range)
            return;
        const dir = ChessHex.directionToward(me.cell, target.cell);
        const victims = c.onCells(ChessHex.line(me.cell, dir, me.range), ChessFoe.of(me));
        if (!victims.includes(target))
            victims.push(target);
        for (const foe of victims) {
            c.dealDamage(me, foe, me.attackPower(c), "attack");
            const stacks = (this.state.curses.get(foe.uid) ?? 0) + 1;
            if (stacks >= ChessCurseWave.CURSE_STACKS && foe.alive) {
                this.state.curses.set(foe.uid, 0);
                c.cue(me, "splash", foe.cell, 0, ChessCurseWave.BURST_SECONDS);
                c.dealDamage(me, foe, ChessStarScale.pick(ChessCurseWave.BURST, me.star), "skill");
            }
            else
                this.state.curses.set(foe.uid, stacks);
        }
    }
}
ChessCurseWave.BURST = [150, 225, 340];
ChessCurseWave.DOMAIN_SHARE = [0.12, 0.15, 0.18];
ChessCurseWave.DOMAIN_STUN = 0.5;
ChessCurseWave.CURSE_STACKS = 3;
ChessCurseWave.BURST_SECONDS = 0.6;
class ChessDelayedSlam extends ChessBasicAttack {
    windup() { return ChessDelayedSlam.DELAY; }
    meleeLook() { return "shock"; }
    meleeShowsArea() { return true; }
    strike(c, me, target) {
        c.dealDamage(me, target, me.attackPower(c), "attack");
        c.stun(target, ChessDelayedSlam.STUN);
    }
}
ChessDelayedSlam.DELAY = 0.5;
ChessDelayedSlam.STUN = 0.5;
class ChessMonsterSmash extends ChessBasicAttack {
    meleeLook(c, me) { return me.transformed(c) ? "shock" : "slash"; }
    meleeRadius(c, me) { return me.transformed(c) ? ChessMonsterSmash.AWAKE_RADIUS : 0; }
    meleeEnd(c, me, target) { return me.transformed(c) ? me.cell : target.cell; }
    meleeShowsArea(c, me) { return me.transformed(c); }
    strike(c, me, target) {
        if (!me.transformed(c)) {
            c.dealDamage(me, target, me.attackPower(c), "attack");
            return;
        }
        for (const foe of c.around(me.cell, ChessMonsterSmash.AWAKE_RADIUS, ChessFoe.of(me)))
            c.dealDamage(me, foe, me.attackPower(c), "attack");
    }
}
ChessMonsterSmash.AWAKE_RADIUS = 2;
class ChessDaggerSpin extends ChessBasicAttack {
    missileLook() { return "blade"; }
    strike(c, me, target) {
        const spot = target.cell;
        c.dealDamage(me, target, me.attackPower(c), "attack");
        for (const foe of c.around(spot, 1, ChessFoe.of(me)))
            if (foe !== target)
                c.dealDamage(me, foe, me.attackPower(c) * ChessDaggerSpin.SPLASH, "attack");
    }
}
ChessDaggerSpin.SPLASH = 0.4;
class ChessStarfall extends ChessBasicAttack {
    constructor() {
        super(...arguments);
        this.count = 0;
    }
    missileLook() { return "star"; }
    travel() { return ChessStarfall.FALL; }
    strike(c, me, target) {
        this.count++;
        const stun = this.count % ChessStarfall.EVERY === 0;
        for (const foe of c.around(target.cell, 1, ChessFoe.of(me))) {
            c.dealDamage(me, foe, me.attackPower(c), "attack");
            if (stun)
                c.stun(foe, ChessStarfall.STUN);
        }
    }
}
ChessStarfall.EVERY = 4;
ChessStarfall.STUN = 1;
ChessStarfall.FALL = 0.45;
class ChessPiercingSlash extends ChessBasicAttack {
    ranged() { return false; }
    meleeLook() { return "pierce"; }
    meleeShowsArea() { return true; }
    meleeEnd(_c, me, target) {
        const line = ChessHex.line(me.cell, ChessHex.directionToward(me.cell, target.cell), me.range);
        return line.length ? line[line.length - 1] : target.cell;
    }
    strike(c, me, target) {
        const dir = ChessHex.directionToward(me.cell, target.cell);
        const victims = c.onCells(ChessHex.line(me.cell, dir, me.range), ChessFoe.of(me));
        if (!victims.includes(target))
            victims.push(target);
        let landed = false;
        for (const foe of victims)
            if (c.dealDamage(me, foe, me.attackPower(c), "attack") > 0)
                landed = true;
        if (landed)
            me.hasteStacks = Math.min(ChessPiercingSlash.MAX_STACKS, me.hasteStacks + 1);
    }
}
ChessPiercingSlash.MAX_STACKS = 10;
class ChessGolemStrike extends ChessBasicAttack {
    constructor() {
        super(...arguments);
        this.count = 0;
    }
    strike(c, me, target) {
        c.dealDamage(me, target, me.attackPower(c), "attack");
        this.count++;
        if (this.count % ChessGolemStrike.EVERY === 0)
            for (const foe of c.around(me.cell, 1, ChessFoe.of(me)))
                c.stun(foe, ChessGolemStrike.STUN);
    }
}
ChessGolemStrike.EVERY = 4;
ChessGolemStrike.STUN = 1;
class ChessBruteSweep extends ChessBasicAttack {
    meleeLook() { return "spin"; }
    meleeShowsArea() { return true; }
    meleeRadius() { return 1; }
    meleeEnd(_c, me) { return me.cell; }
    strike(c, me, target) {
        const victims = c.around(me.cell, 1, ChessFoe.of(me));
        if (!victims.includes(target))
            victims.push(target);
        for (const foe of victims)
            c.dealDamage(me, foe, me.attackPower(c), "attack");
    }
}
class ChessPulseChannel extends ChessChannel {
    constructor(duration, blocksAttack, interruptible, period, pulse, moves = false) {
        super(duration, blocksAttack, interruptible);
        this.period = period;
        this.pulse = pulse;
        this.moves = moves;
        this.clock = 0;
    }
    allowsMove() { return this.moves || !this.blocksAttack; }
    step(_c, _me, dt) {
        this.clock += dt;
        while (this.clock >= this.period - 1e-9 && this.elapsed <= this.duration + 1e-9) {
            this.clock -= this.period;
            this.pulse();
        }
    }
}
class ChessTimedChannel extends ChessChannel {
    constructor(duration, onFinish = () => undefined) {
        super(duration, false, false);
        this.onFinish = onFinish;
    }
    finish() { this.onFinish(); }
}
class ChessGuardSkill extends ChessSkill {
    constructor() { super("방어태세", 0); }
    fire(c, me) {
        me.status.taken.add(0.5, c.time + ChessGuardSkill.SECONDS);
        c.cue(me, "guard", me.cell, 0, ChessGuardSkill.SECONDS);
        me.channel = new ChessTimedChannel(ChessGuardSkill.SECONDS, () => {
            if (!me.alive)
                return;
            c.cue(me, "shock", me.cell, 1);
            for (const foe of c.around(me.cell, 1, ChessFoe.of(me)))
                c.stun(foe, ChessStarScale.pick(ChessGuardSkill.STUN, me.star));
        });
    }
}
ChessGuardSkill.SECONDS = 4;
ChessGuardSkill.STUN = [1, 1.25, 1.5];
class ChessPrayerSkill extends ChessSkill {
    constructor() { super("성역의 기도"); }
    fire(c, me) {
        me.channel = new ChessPulseChannel(ChessPrayerSkill.SECONDS, true, true, 1, () => {
            c.cue(me, "ring", me.cell, 3);
            for (const ally of c.alliesOf(me))
                if (!ally.summon)
                    c.heal(me, ally, ChessStarScale.pick(ChessPrayerSkill.HEAL, me.star));
        });
    }
}
ChessPrayerSkill.SECONDS = 4;
ChessPrayerSkill.HEAL = [40, 60, 90];
class ChessRageChannel extends ChessTimedChannel {
}
class ChessRageSkill extends ChessSkill {
    constructor() { super("광폭화"); }
    fire(c, me) {
        me.status.atk.add(ChessStarScale.pick(ChessRageSkill.ATK, me.star), c.time + ChessRageSkill.SECONDS);
        me.status.haste.add(ChessRageSkill.HASTE, c.time + ChessRageSkill.SECONDS);
        me.channel = new ChessRageChannel(ChessRageSkill.SECONDS);
        c.cue(me, "rage", me.cell, 0, ChessRageSkill.SECONDS);
    }
}
ChessRageSkill.SECONDS = 5;
ChessRageSkill.ATK = [0.4, 0.6, 0.9];
ChessRageSkill.HASTE = 0.4;
class ChessBerserkerPerk extends ChessPerk {
    constructor() {
        super(...arguments);
        this.regenUntil = -1;
    }
    hit(c, me, _t, kind) {
        if (kind === "attack" && me.channel instanceof ChessRageChannel)
            c.heal(me, me, ChessStarScale.pick(ChessBerserkerPerk.RAGE_HEAL, me.star));
    }
    hurt(c, me) {
        if (this.regenUntil < 0 && me.alive && me.hpRatio() < ChessBerserkerPerk.LOW)
            this.regenUntil = c.time + ChessBerserkerPerk.REGEN_SECONDS;
    }
    tick(c, me, dt) {
        if (this.regenUntil > c.time)
            c.heal(me, me, me.maxHp * ChessBerserkerPerk.REGEN * dt);
    }
}
ChessBerserkerPerk.RAGE_HEAL = [18, 27, 41];
ChessBerserkerPerk.LOW = 0.4;
ChessBerserkerPerk.REGEN = 0.05;
ChessBerserkerPerk.REGEN_SECONDS = 4;
class ChessVolleySkill extends ChessSkill {
    constructor() { super("난사"); }
    fire(c, me) {
        let left = ChessVolleySkill.ARROWS;
        me.channel = new ChessPulseChannel(ChessVolleySkill.ARROWS * ChessVolleySkill.GAP, true, true, ChessVolleySkill.GAP, () => {
            if (left <= 0)
                return;
            left--;
            const kept = me.target && c.targetable(me.target) && me.target.team !== me.team ? me.target : null;
            const target = kept ?? c.nearestEnemy(me, me.range + 1);
            if (!target)
                return;
            me.target = target;
            const seconds = me.basic.travel(me.cell, target.cell);
            c.emit({ t: "attack", time: c.time, uid: me.uid, target: target.uid, seconds: 0, melee: false });
            c.cue(me, "shot", target.cell, 0, seconds);
            c.later(seconds, () => { c.dealDamage(me, target, ChessStarScale.pick(ChessVolleySkill.ARROW, me.star), "skill"); });
        });
    }
}
ChessVolleySkill.ARROWS = 6;
ChessVolleySkill.GAP = 0.2;
ChessVolleySkill.ARROW = [30, 45, 68];
class ChessVanishSkill extends ChessSkill {
    constructor(state) {
        super("은신");
        this.state = state;
    }
    fire(c, me) {
        c.hide(me, ChessVanishSkill.SECONDS);
        c.cue(me, "veil", me.cell, 0, ChessVanishSkill.SECONDS);
        this.state.bonus = ChessStarScale.pick(ChessVanishSkill.BONUS, me.star);
    }
}
ChessVanishSkill.SECONDS = 2;
ChessVanishSkill.BONUS = [120, 180, 270];
class ChessFogZone extends ChessZone {
    constructor(owner, cell, damage, mend) {
        super(owner.team, cell, ChessFogZone.SECONDS);
        this.owner = owner;
        this.damage = damage;
        this.mend = mend;
        this.clock = 0;
    }
    step(c, dt) {
        this.clock += dt;
        if (this.clock < 1 - 1e-9)
            return;
        this.clock -= 1;
        for (const foe of c.around(this.cell, ChessFogZone.RADIUS, this.team === 0 ? 1 : 0)) {
            c.dealDamage(this.owner.alive ? this.owner : null, foe, this.damage, "skill");
            c.slow(foe, ChessFogZone.SLOW, 1.1);
        }
        for (const ally of c.around(this.cell, ChessFogZone.RADIUS, this.team))
            if (!ally.summon)
                c.heal(this.owner, ally, this.mend);
    }
}
ChessFogZone.RADIUS = 2;
ChessFogZone.SLOW = 0.3;
ChessFogZone.SECONDS = 5;
class ChessFogSkill extends ChessSkill {
    constructor() { super("독안개"); }
    fire(c, me) {
        const spot = c.bestSpot(me, me.range, ChessFogZone.RADIUS, ChessFoe.of(me));
        if (spot < 0)
            return;
        const seconds = ChessFogSkill.FLIGHT;
        c.cue(me, "flask", spot, 0, seconds);
        c.later(seconds, () => {
            c.cue(me, "fog", spot, ChessFogZone.RADIUS, ChessFogZone.SECONDS);
            c.zones.push(new ChessFogZone(me, spot, ChessStarScale.pick(ChessFogSkill.DAMAGE, me.star), ChessStarScale.pick(ChessFogSkill.MEND, me.star)));
        });
    }
}
ChessFogSkill.DAMAGE = [19, 28, 43];
ChessFogSkill.MEND = [9, 14, 20];
ChessFogSkill.FLIGHT = 0.45;
class ChessFlurrySkill extends ChessSkill {
    constructor() { super("연속 찌르기"); }
    fire(c, me) {
        let left = ChessFlurrySkill.STABS;
        me.channel = new ChessPulseChannel(ChessFlurrySkill.STABS * ChessFlurrySkill.GAP, true, true, ChessFlurrySkill.GAP, () => {
            if (left <= 0)
                return;
            left--;
            const target = c.nearestEnemy(me, me.range);
            if (!target)
                return;
            let dash = 0;
            if (ChessHex.dist(me.cell, target.cell) > 1) {
                const spot = c.freeCellNear(target.cell, me.cell);
                if (spot >= 0 && ChessHex.dist(spot, target.cell) === 1)
                    dash = c.dash(me, spot);
            }
            c.later(dash, () => {
                if (!me.alive || !target.alive)
                    return;
                c.emit({ t: "attack", time: c.time, uid: me.uid, target: target.uid, seconds: 0, melee: true });
                c.cue(me, "thrust", target.cell);
                c.dealDamage(me, target, ChessStarScale.pick(ChessFlurrySkill.STAB, me.star), "skill");
            });
        });
    }
}
ChessFlurrySkill.STABS = 5;
ChessFlurrySkill.GAP = 0.25;
ChessFlurrySkill.STAB = [48, 72, 108];
class ChessPushSkill extends ChessSkill {
    constructor() { super("밀어내기"); }
    ready(c, me) { return c.around(me.cell, 1, ChessFoe.of(me)).length > 0; }
    fire(c, me) {
        c.cue(me, "shock", me.cell, 1);
        for (const foe of c.around(me.cell, 1, ChessFoe.of(me))) {
            c.dealDamage(me, foe, ChessStarScale.pick(ChessPushSkill.DAMAGE, me.star), "skill");
            if (!foe.alive)
                continue;
            c.push(me.cell, foe, ChessStarScale.pick(ChessPushSkill.DISTANCE, me.star));
            c.slow(foe, ChessPushSkill.SLOW, ChessPushSkill.SLOW_SECONDS);
        }
    }
}
ChessPushSkill.DAMAGE = [100, 150, 225];
ChessPushSkill.DISTANCE = [1, 1, 2];
ChessPushSkill.SLOW = 0.2;
ChessPushSkill.SLOW_SECONDS = 1.5;
class ChessExecuteSkill extends ChessSkill {
    constructor() { super("처형 칼날"); }
    ready(c, me) { return c.farthestEnemy(me, ChessExecuteSkill.RANGE) !== null; }
    fire(c, me) {
        const target = c.farthestEnemy(me, ChessExecuteSkill.RANGE);
        if (!target)
            return;
        const spot = c.freeCellNear(target.cell, me.cell);
        const dash = spot >= 0 && ChessHex.dist(spot, target.cell) <= 1 ? c.dash(me, spot) : 0;
        me.target = target;
        c.later(dash, () => {
            if (!me.alive || !target.alive)
                return;
            c.emit({ t: "attack", time: c.time, uid: me.uid, target: target.uid, seconds: 0, melee: true });
            c.cue(me, "spin", target.cell);
            c.dealDamage(me, target, ChessStarScale.pick(ChessExecuteSkill.DAMAGE, me.star), "skill");
            c.stun(target, ChessExecuteSkill.STUN);
        });
    }
}
ChessExecuteSkill.RANGE = 4;
ChessExecuteSkill.DAMAGE = [170, 255, 385];
ChessExecuteSkill.STUN = 1.5;
class ChessGroveZone extends ChessZone {
    constructor(owner, cell, mend) {
        super(owner.team, cell, ChessGroveZone.SECONDS);
        this.owner = owner;
        this.mend = mend;
        this.clock = 0;
    }
    step(c, dt) {
        this.clock += dt;
        if (this.clock < 1 - 1e-9)
            return;
        this.clock -= 1;
        for (const ally of c.around(this.cell, 1, this.team))
            if (!ally.summon)
                c.heal(this.owner, ally, this.mend);
    }
}
ChessGroveZone.SECONDS = 6;
class ChessGroveSkill extends ChessSkill {
    constructor() { super("생명의 숲"); }
    fire(c, me) {
        const spot = c.bestSpot(me, me.range, 1, me.team), cell = spot >= 0 ? spot : me.cell;
        c.cue(me, "grove", cell, 1, ChessGroveZone.SECONDS);
        c.zones.push(new ChessGroveZone(me, cell, ChessStarScale.pick(ChessGroveSkill.MEND, me.star)));
    }
}
ChessGroveSkill.MEND = [36, 54, 81];
class ChessMeteorSkill extends ChessSkill {
    constructor() { super("메테오"); }
    fire(c, me) {
        const spot = c.bestSpot(me, me.range, 1, ChessFoe.of(me));
        if (spot < 0)
            return;
        c.cue(me, "meteor", spot, 1, ChessMeteorSkill.FALL);
        c.later(ChessMeteorSkill.FALL, () => this.impact(c, me, spot));
    }
    impact(c, me, spot) {
        for (const foe of c.around(spot, 1, ChessFoe.of(me))) {
            const table = foe.cell === spot ? ChessMeteorSkill.CORE : ChessMeteorSkill.EDGE;
            c.dealDamage(me, foe, ChessStarScale.pick(table, me.star), "skill");
            c.stun(foe, ChessMeteorSkill.STUN);
        }
    }
}
ChessMeteorSkill.CORE = [270, 405, 610];
ChessMeteorSkill.EDGE = [200, 300, 450];
ChessMeteorSkill.STUN = 1.5;
ChessMeteorSkill.FALL = 0.6;
class ChessBlizzardSkill extends ChessSkill {
    constructor() { super("얼음 폭풍"); }
    fire(c, me) {
        const spot = c.bestSpot(me, me.range, 2, ChessFoe.of(me));
        if (spot < 0)
            return;
        c.cue(me, "blizzard", spot, 2, ChessBlizzardSkill.FALL);
        c.later(ChessBlizzardSkill.FALL, () => this.impact(c, me, spot));
    }
    impact(c, me, spot) {
        for (const foe of c.around(spot, 2, ChessFoe.of(me))) {
            c.dealDamage(me, foe, ChessStarScale.pick(ChessBlizzardSkill.DAMAGE, me.star), "skill");
            c.stun(foe, ChessStarScale.pick(ChessBlizzardSkill.STUN, me.star));
        }
    }
}
ChessBlizzardSkill.DAMAGE = [120, 180, 270];
ChessBlizzardSkill.STUN = [1.5, 1.75, 2];
ChessBlizzardSkill.FALL = 0.5;
class ChessLancerPerk extends ChessPerk {
    begin(_c, me) { me.status.blockOnce = true; }
}
class ChessPierceSkill extends ChessSkill {
    constructor() { super("꿰뚫기"); }
    fire(c, me) {
        const target = me.target && c.targetable(me.target) && me.target.team !== me.team ? me.target : c.nearestEnemy(me);
        let cells = [];
        let bestCount = -1;
        for (let dir = 0; dir < 6; dir++) {
            const line = ChessHex.line(me.cell, dir, ChessPierceSkill.LENGTH);
            if (target && !line.includes(target.cell))
                continue;
            const count = c.onCells(line, ChessFoe.of(me)).length;
            if (count > bestCount) {
                bestCount = count;
                cells = line;
            }
        }
        if (bestCount < 0)
            cells = c.bestLine(me, ChessPierceSkill.LENGTH, false).cells;
        if (cells.length)
            c.cue(me, "pierce", cells[cells.length - 1]);
        for (const foe of c.onCells(cells, ChessFoe.of(me))) {
            c.dealDamage(me, foe, ChessStarScale.pick(ChessPierceSkill.DAMAGE, me.star), "skill");
            c.stun(foe, ChessPierceSkill.STUN);
        }
    }
}
ChessPierceSkill.LENGTH = 4;
ChessPierceSkill.DAMAGE = [220, 330, 495];
ChessPierceSkill.STUN = 1.5;
class ChessTurretSkill extends ChessSkill {
    constructor(mark) {
        super("포탑 설치");
        this.mark = mark;
        this.turrets = [];
    }
    fillsDuringChannel() { return true; }
    ready() { return true; }
    fire(c, me) {
        for (let i = this.turrets.length - 1; i >= 0; i--)
            if (!this.turrets[i].alive)
                this.turrets.splice(i, 1);
        if (this.turrets.length >= ChessTurretSkill.MAX)
            c.kill(this.turrets.shift(), null);
        const back = ChessHex.sideToCombat(ChessHex.index(0, ChessHex.col(me.cell)), me.team);
        const spot = c.freeCellNear(me.cell, back);
        if (spot < 0)
            return;
        const turret = c.summon(me.team, ChessMonsterBook.get("turret"), spot, ChessKitBook.turret(this.mark, me));
        if (!turret)
            return;
        turret.untouchable = true;
        c.cue(me, "ring", spot, 0);
        turret.expiresAt = c.time + ChessTurretSkill.SECONDS;
        this.turrets.push(turret);
    }
}
ChessTurretSkill.SHOT = [32, 48, 72];
ChessTurretSkill.SECONDS = 8;
ChessTurretSkill.MAX = 2;
class ChessSnipeSkill extends ChessSkill {
    constructor() { super("강궁"); }
    ready(c, me) { return c.farthestEnemy(me, me.range) !== null; }
    fire(c, me) {
        const target = c.farthestEnemy(me, me.range);
        if (!target)
            return;
        const seconds = Math.max(ChessBalance.SHOT_MIN_SECONDS, ChessHex.dist(me.cell, target.cell) * ChessSnipeSkill.SECONDS_PER_CELL);
        c.cue(me, "snipe", target.cell, 0, seconds);
        c.later(seconds, () => { c.dealDamage(me, target, ChessStarScale.pick(ChessSnipeSkill.DAMAGE, me.star), "skill"); });
    }
}
ChessSnipeSkill.DAMAGE = [400, 600, 900];
ChessSnipeSkill.SECONDS_PER_CELL = 0.04;
class ChessDomainChannel extends ChessChannel {
    constructor(center, owner, burst) {
        super(6, false, false);
        this.center = center;
        this.owner = owner;
        this.burst = burst;
        this.touched = new Set();
    }
    radius() {
        return Math.min(ChessDomainChannel.MAX_RADIUS, 1 + Math.floor(this.elapsed / ChessDomainChannel.GROW));
    }
    active(_c) { return !this.done; }
    step(c) {
        for (const foe of c.around(this.center, this.radius(), ChessFoe.of(this.owner))) {
            if (this.touched.has(foe.uid))
                continue;
            this.touched.add(foe.uid);
            c.stun(foe, ChessDomainChannel.TOUCH_STUN);
            c.cue(this.owner, "shock", foe.cell);
            c.later(ChessDomainChannel.TOUCH_STUN, () => {
                if (!this.owner.alive)
                    return;
                c.cue(this.owner, "splash", foe.cell, 0, ChessCurseWave.BURST_SECONDS);
                c.dealDamage(this.owner, foe, this.burst, "skill");
            });
        }
    }
}
ChessDomainChannel.GROW = 0.5;
ChessDomainChannel.MAX_RADIUS = 3;
ChessDomainChannel.TOUCH_STUN = 1;
class ChessDomainSkill extends ChessSkill {
    constructor(state) {
        super("영역전개");
        this.state = state;
    }
    fire(c, me) {
        const domain = new ChessDomainChannel(me.cell, me, ChessStarScale.pick(ChessDomainSkill.BURST, me.star));
        this.state.domain = domain;
        me.channel = domain;
        c.cue(me, "domain", me.cell, ChessDomainChannel.MAX_RADIUS, domain.duration);
        domain.step(c);
    }
}
ChessDomainSkill.BURST = [150, 225, 340];
class ChessLeapSkill extends ChessSkill {
    constructor(name, leapRange) {
        super(name);
        this.leapRange = leapRange;
    }
    landing(c, me) {
        return c.bestSpot(me, this.leapRange, 1, ChessFoe.of(me));
    }
    ready(c, me) { return this.landing(c, me) >= 0; }
    fire(c, me) {
        const spot = this.landing(c, me);
        if (spot < 0)
            return;
        const flight = c.dash(me, c.freeCellNear(spot, me.cell), true);
        c.later(flight, () => {
            if (!me.alive)
                return;
            c.cue(me, "shock", spot, 1);
            this.land(c, me, spot);
        });
    }
    land(_c, _me, _spot) { }
}
class ChessSlamSkill extends ChessLeapSkill {
    constructor() { super("내려찍기", 4); }
    land(c, me, spot) {
        for (const foe of c.around(spot, 1, ChessFoe.of(me))) {
            c.dealDamage(me, foe, ChessStarScale.pick(ChessSlamSkill.DAMAGE, me.star), "skill");
            c.stun(foe, ChessSlamSkill.STUN);
        }
    }
}
ChessSlamSkill.DAMAGE = [200, 300, 450];
ChessSlamSkill.STUN = 1;
class ChessGolemFormSkill extends ChessLeapSkill {
    constructor() { super("골렘 강림", 3); }
    land(c, me) {
        me.transformedUntil = c.time + ChessGolemFormSkill.SECONDS;
        c.cue(me, "golem", me.cell, 0, ChessGolemFormSkill.SECONDS);
        me.status.taken.add(ChessGolemFormSkill.GUARD, c.time + ChessGolemFormSkill.SECONDS);
        c.heal(me, me, ChessStarScale.pick(ChessGolemFormSkill.HEAL, me.star));
        me.channel = new ChessPulseChannel(ChessGolemFormSkill.SECONDS, false, false, 1, () => {
            for (const foe of c.around(me.cell, 1, ChessFoe.of(me)))
                c.dealDamage(me, foe, ChessStarScale.pick(ChessGolemFormSkill.PULSE, me.star), "skill");
        });
    }
}
ChessGolemFormSkill.SECONDS = 6;
ChessGolemFormSkill.HEAL = [240, 360, 1200];
ChessGolemFormSkill.PULSE = [80, 120, 600];
ChessGolemFormSkill.GUARD = 0.7;
class ChessHookSkill extends ChessSkill {
    constructor() { super("사슬 갈고리"); }
    ready(c, me) { return c.farthestEnemy(me, ChessHookSkill.RANGE) !== null; }
    fire(c, me) {
        const target = c.farthestEnemy(me, ChessHookSkill.RANGE);
        if (!target)
            return;
        const seconds = Math.max(ChessBalance.SHOT_MIN_SECONDS, ChessHex.dist(me.cell, target.cell) * ChessBalance.SHOT_SECONDS_PER_CELL);
        c.cue(me, "chain", target.cell, 0, seconds);
        c.later(seconds, () => {
            if (!me.alive || !target.alive)
                return;
            const spot = c.freeCellNear(me.cell, target.cell);
            if (spot >= 0 && ChessHex.dist(spot, me.cell) < ChessHex.dist(target.cell, me.cell))
                c.dash(target, spot);
            c.dealDamage(me, target, ChessStarScale.pick(ChessHookSkill.DAMAGE, me.star), "skill");
            c.stun(target, ChessHookSkill.STUN);
        });
    }
}
ChessHookSkill.RANGE = 5;
ChessHookSkill.DAMAGE = [150, 225, 340];
ChessHookSkill.STUN = 1.5;
class ChessAwakenSkill extends ChessSkill {
    constructor() { super("각성"); }
    fire(c, me) {
        c.cue(me, "shock", me.cell, ChessAwakenSkill.RADIUS);
        c.cue(me, "awaken", me.cell, 0, ChessAwakenSkill.SECONDS);
        for (const foe of c.around(me.cell, ChessAwakenSkill.RADIUS, ChessFoe.of(me)))
            c.dealDamage(me, foe, ChessStarScale.pick(ChessAwakenSkill.DAMAGE, me.star), "skill");
        me.transformedUntil = c.time + ChessAwakenSkill.SECONDS;
        const perSecond = (me.maxHp - me.hp) * ChessStarScale.pick(ChessAwakenSkill.MEND, me.star) / ChessAwakenSkill.SECONDS;
        me.channel = new ChessPulseChannel(ChessAwakenSkill.SECONDS, false, false, 0.5, () => { c.heal(me, me, perSecond * 0.5); });
    }
}
ChessAwakenSkill.SECONDS = 8;
ChessAwakenSkill.RADIUS = 2;
ChessAwakenSkill.DAMAGE = [200, 300, 450];
ChessAwakenSkill.MEND = [0.5, 0.6, 0.7];
class ChessBladeStormSkill extends ChessSkill {
    constructor() { super("칼날 폭풍"); }
    fire(c, me) {
        c.cue(me, "storm", me.cell, 1, ChessBladeStormSkill.SECONDS);
        me.channel = new ChessPulseChannel(ChessBladeStormSkill.SECONDS, true, true, 0.5, () => {
            for (const foe of c.around(me.cell, 1, ChessFoe.of(me)))
                c.dealDamage(me, foe, ChessStarScale.pick(ChessBladeStormSkill.SLICE, me.star), "skill");
        }, true);
    }
}
ChessBladeStormSkill.SECONDS = 4;
ChessBladeStormSkill.SLICE = [70, 105, 160];
class ChessGargantuaZone extends ChessZone {
    constructor(owner, cell, captured, damage, stunSeconds) {
        super(owner.team, cell, 2.5);
        this.owner = owner;
        this.captured = captured;
        this.damage = damage;
        this.stunSeconds = stunSeconds;
        this.clock = 0;
    }
    step(c, dt) {
        this.clock += dt;
        while (this.clock >= 0.5 - 1e-9) {
            this.clock -= 0.5;
            for (const foe of this.captured)
                if (foe.alive && ChessHex.dist(foe.cell, this.cell) > 0)
                    c.pullToward(this.cell, foe);
        }
        if (!this.done)
            return;
        const victims = new Set(c.around(this.cell, ChessGargantuaZone.RADIUS, this.team === 0 ? 1 : 0));
        for (const foe of this.captured)
            if (foe.alive)
                victims.add(foe);
        c.cue(this.owner, "shock", this.cell, ChessGargantuaZone.RADIUS);
        for (const foe of victims) {
            c.dealDamage(this.owner.alive ? this.owner : null, foe, this.damage, "skill");
            c.stun(foe, this.stunSeconds);
        }
    }
}
ChessGargantuaZone.RADIUS = 2;
class ChessGargantuaSkill extends ChessSkill {
    constructor() { super("가르강튀아"); }
    fire(c, me) {
        const spot = c.bestSpot(me, me.range, ChessGargantuaZone.RADIUS, ChessFoe.of(me));
        if (spot < 0)
            return;
        const captured = c.around(spot, ChessGargantuaZone.RADIUS, ChessFoe.of(me));
        for (const foe of captured)
            c.root(foe, 2.5);
        c.cue(me, "vortex", spot, ChessGargantuaZone.RADIUS, 2.5);
        c.zones.push(new ChessGargantuaZone(me, spot, captured, ChessStarScale.pick(ChessGargantuaSkill.DAMAGE, me.star), ChessStarScale.pick(ChessGargantuaSkill.STUN, me.star)));
    }
}
ChessGargantuaSkill.DAMAGE = [135, 205, 1000];
ChessGargantuaSkill.STUN = [1.5, 2, 4];
class ChessWaveSkill extends ChessSkill {
    constructor() { super("해일"); }
    fire(c, me) {
        const line = c.bestLine(me, ChessWaveSkill.LENGTH, true);
        if (line.cells.length)
            c.cue(me, "wave", line.cells[line.cells.length - 1], 1);
        for (const foe of c.onCells(line.cells, ChessFoe.of(me))) {
            c.dealDamage(me, foe, ChessStarScale.pick(ChessWaveSkill.DAMAGE, me.star), "skill");
            if (!foe.alive)
                continue;
            c.push(me.cell, foe, 1);
            c.stun(foe, ChessStarScale.pick(ChessWaveSkill.STUN, me.star));
        }
        for (const ally of c.onCells(line.cells, me.team))
            if (!ally.summon)
                c.heal(me, ally, ChessStarScale.pick(ChessWaveSkill.MEND, me.star));
    }
}
ChessWaveSkill.LENGTH = 4;
ChessWaveSkill.DAMAGE = [340, 510, 1500];
ChessWaveSkill.STUN = [1, 1, 2.5];
ChessWaveSkill.MEND = [60, 90, 300];
class ChessPhantomDashSkill extends ChessSkill {
    constructor() { super("유령 돌진"); }
    fire(c, me) {
        const origin = me.cell;
        const line = c.bestLine(me, ChessPhantomDashSkill.LENGTH, false);
        if (line.cells.length)
            c.cue(me, "lunge", line.cells[line.cells.length - 1]);
        const victims = c.onCells(line.cells, ChessFoe.of(me));
        let end = -1;
        for (const cell of line.cells)
            if (!c.occupant(cell))
                end = cell;
        const dash = end >= 0 ? c.dash(me, end) : 0;
        c.later(dash * 0.5, () => {
            for (const foe of victims) {
                if (!foe.alive)
                    continue;
                c.dealDamage(me, foe, ChessStarScale.pick(ChessPhantomDashSkill.DAMAGE, me.star), "skill");
                if (!foe.alive)
                    continue;
                c.push(origin, foe, 1);
                c.stun(foe, ChessStarScale.pick(ChessPhantomDashSkill.STUN, me.star));
            }
        });
        c.later(ChessPhantomDashSkill.RETURN, () => {
            if (!me.alive)
                return;
            const home = c.occupant(origin) ? c.freeCellNear(origin, me.cell) : origin;
            if (home >= 0)
                c.dash(me, home);
        });
    }
}
ChessPhantomDashSkill.LENGTH = 4;
ChessPhantomDashSkill.RETURN = 3;
ChessPhantomDashSkill.DAMAGE = [350, 525, 1750];
ChessPhantomDashSkill.STUN = [1.5, 1.5, 3];
class ChessKitBook {
    static unit(id) {
        return ChessKitBook.UNIT_KITS[id]();
    }
    static monster(id) {
        return ChessKitBook.MONSTER_KITS[id]();
    }
    static turret(mark, owner) {
        return { basic: new ChessTurretShot(mark, owner), skill: null, perks: [] };
    }
}
ChessKitBook.UNIT_KITS = {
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
ChessKitBook.MONSTER_KITS = {
    skeleton: () => ({ basic: new ChessSingleStrike(), skill: null, perks: [] }),
    skeletonCaptain: () => ({ basic: new ChessSingleStrike(), skill: null, perks: [] }),
    golem: () => ({ basic: new ChessGolemStrike(), skill: null, perks: [] }),
    brute: () => ({ basic: new ChessBruteSweep(), skill: null, perks: [] }),
    undeadMinion: () => ({ basic: new ChessSingleStrike(), skill: null, perks: [] })
};
