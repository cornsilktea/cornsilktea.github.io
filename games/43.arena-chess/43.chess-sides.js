"use strict";
class ChessSquadSide extends ChessSide {
    constructor(pieces, name) {
        super();
        this.pieces = pieces;
        this.name = name;
    }
    label() {
        return this.name;
    }
    deploy(c, team) {
        ChessTraitRules.apply(c, team, ChessTraitBook.tiers(this.pieces.map((p) => p.unit)), this.spawnAll(c, team));
    }
    spawnAll(c, team) {
        const fighters = [];
        for (const piece of this.pieces) {
            const spec = ChessUnitBook.get(piece.unit);
            const f = c.spawn(team, spec, spec.cost, piece.star, ChessHex.sideToCombat(piece.cell, team), false, ChessKitBook.unit(piece.unit));
            if (!f)
                continue;
            if (piece.key !== undefined)
                f.pieceKey = piece.key;
            for (const gear of piece.items) {
                f.items.push(gear);
                f.perks.push(ChessGearBook.make(gear));
            }
            fighters.push(f);
        }
        return fighters;
    }
}
class ChessBenchSide extends ChessSquadSide {
    deploy(c, team) {
        this.spawnAll(c, team);
    }
}
class ChessMonsterSide extends ChessSide {
    constructor(wave) {
        super();
        this.wave = wave;
    }
    get timeLimit() { return ChessBalance.MONSTER_SAFETY_SECONDS; }
    label() {
        return "몬스터";
    }
    deploy(c, team) {
        for (const spot of this.wave) {
            if (spot.kind === "turret")
                continue;
            const spec = ChessMonsterBook.scaled(spot.kind, spot.hp, spot.atk);
            c.spawn(team, spec, 0, 1, ChessHex.sideToCombat(spot.cell, team), false, ChessKitBook.monster(spot.kind));
        }
    }
}
class ChessRoundPlan {
    static kind(round) {
        if (round < ChessRoundPlan.FIRST_DUEL)
            return "monster";
        return (round - ChessRoundPlan.FIRST_DUEL) % (ChessRoundPlan.DUEL_BLOCK + 1) === ChessRoundPlan.DUEL_BLOCK ? "monster" : "duel";
    }
    static stageDamage(round) {
        if (round <= 5)
            return 2;
        if (round <= 9)
            return 4;
        if (round <= 13)
            return 7;
        return 10;
    }
    static income(round) {
        if (round <= 2)
            return 6;
        if (round <= 9)
            return 10;
        return 12;
    }
    static rewards(round) {
        const P = ChessRoundPlan;
        if (P.kind(round) === "monster")
            return round < P.FIRST_DUEL ? P.EARLY_MONSTER_ORBS : P.MONSTER_ORBS;
        return (round - P.FIRST_DUEL) % (P.DUEL_BLOCK + 1) === P.SUPPLY_TURN ? P.SUPPLY_ORBS : 0;
    }
    static prepSeconds(round) {
        if (ChessRoundPlan.kind(round) === "duel")
            return ChessBalance.PREP_SECONDS;
        return round < ChessRoundPlan.FIRST_DUEL ? ChessBalance.PREP_EARLY_MONSTER_SECONDS : ChessBalance.PREP_MONSTER_SECONDS;
    }
    static wave(round) {
        const at = (kind, row, col, hp, atk) => ({ kind, cell: ChessHex.index(row, col), hp, atk });
        if (round === 1)
            return [at("skeleton", 3, 2, 150, 20), at("skeleton", 3, 4, 150, 20)];
        if (round === 2)
            return [1, 2, 4, 5].map((col) => at("skeleton", 3, col, 180, 22));
        if (round <= 6)
            return [at("skeletonCaptain", 3, 3, ChessRoundPlan.CAPTAIN_HP, 60), at("skeleton", 3, 1, ChessRoundPlan.SKELETON_HP, 30), at("skeleton", 3, 5, ChessRoundPlan.SKELETON_HP, 30), at("skeleton", 2, 3, ChessRoundPlan.SKELETON_HP, 30)];
        if (round <= 10)
            return [at("golem", 3, 3, ChessRoundPlan.GOLEM_HP, 110)];
        const growth = Math.pow(ChessRoundPlan.MONSTER_GROWTH, Math.max(0, Math.floor((round - 14) / 4)));
        return [at("brute", 3, 3, ChessRoundPlan.BRUTE_HP * growth, 160 * growth)];
    }
}
ChessRoundPlan.DUEL_BLOCK = 3;
ChessRoundPlan.FIRST_DUEL = 3;
ChessRoundPlan.MONSTER_GROWTH = 1.4;
ChessRoundPlan.CAPTAIN_HP = 3400;
ChessRoundPlan.SKELETON_HP = 900;
ChessRoundPlan.GOLEM_HP = 8000;
ChessRoundPlan.BRUTE_HP = 13000;
ChessRoundPlan.EARLY_MONSTER_ORBS = 2;
ChessRoundPlan.MONSTER_ORBS = 4;
ChessRoundPlan.SUPPLY_ORBS = 1;
ChessRoundPlan.SUPPLY_TURN = 1;
