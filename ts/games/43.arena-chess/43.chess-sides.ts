interface ChessArmyPiece {
  readonly unit: ChessUnitId;
  readonly star: ChessStar;
  readonly items: readonly ChessGearId[];
  readonly cell: number;
  readonly key?: number;
}

class ChessSquadSide extends ChessSide {
  constructor(readonly pieces: readonly ChessArmyPiece[], private readonly name: string) {
    super();
  }

  label(): string {
    return this.name;
  }

  deploy(c: ChessCombat, team: ChessTeam): void {
    ChessTraitRules.apply(c, team, ChessTraitBook.tiers(this.pieces.map((p) => p.unit)), this.spawnAll(c, team));
  }

  protected spawnAll(c: ChessCombat, team: ChessTeam): ChessFighter[] {
    const fighters: ChessFighter[] = [];
    for (const piece of this.pieces) {
      const spec = ChessUnitBook.get(piece.unit);
      const f = c.spawn(team, spec, spec.cost, piece.star, ChessHex.sideToCombat(piece.cell, team), false, ChessKitBook.unit(piece.unit));
      if (!f) continue;
      if (piece.key !== undefined) f.pieceKey = piece.key;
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
  deploy(c: ChessCombat, team: ChessTeam): void {
    this.spawnAll(c, team);
  }
}

class ChessMonsterSide extends ChessSide {
  constructor(readonly wave: readonly ChessMonsterPlacement[]) {
    super();
  }

  get timeLimit(): number { return ChessBalance.MONSTER_SAFETY_SECONDS; }

  label(): string {
    return "몬스터";
  }

  deploy(c: ChessCombat, team: ChessTeam): void {
    for (const spot of this.wave) {
      if (spot.kind === "turret") continue;
      const spec = ChessMonsterBook.scaled(spot.kind, spot.hp, spot.atk);
      c.spawn(team, spec, 0, 1, ChessHex.sideToCombat(spot.cell, team), false, ChessKitBook.monster(spot.kind));
    }
  }
}

class ChessRoundPlan {
  static readonly DUEL_BLOCK = 3;
  static readonly FIRST_DUEL = 3;
  static readonly MONSTER_GROWTH = 1.4;
  static readonly CAPTAIN_HP = 3400;
  static readonly SKELETON_HP = 900;
  static readonly GOLEM_HP = 8000;
  static readonly BRUTE_HP = 13000;

  static kind(round: number): ChessRoundKind {
    if (round < ChessRoundPlan.FIRST_DUEL) return "monster";
    return (round - ChessRoundPlan.FIRST_DUEL) % (ChessRoundPlan.DUEL_BLOCK + 1) === ChessRoundPlan.DUEL_BLOCK ? "monster" : "duel";
  }

  static stageDamage(round: number): number {
    if (round <= 5) return 2;
    if (round <= 9) return 4;
    if (round <= 13) return 7;
    return 10;
  }

  static income(round: number): number {
    if (round <= 2) return 6;
    if (round <= 9) return 10;
    return 12;
  }

  static readonly EARLY_MONSTER_ORBS = 2;
  static readonly MONSTER_ORBS = 4;
  static readonly SUPPLY_ORBS = 1;
  static readonly SUPPLY_TURN = 1;

  static rewards(round: number): number {
    const P = ChessRoundPlan;
    if (P.kind(round) === "monster") return round < P.FIRST_DUEL ? P.EARLY_MONSTER_ORBS : P.MONSTER_ORBS;
    return (round - P.FIRST_DUEL) % (P.DUEL_BLOCK + 1) === P.SUPPLY_TURN ? P.SUPPLY_ORBS : 0;
  }

  static prepSeconds(round: number): number {
    if (ChessRoundPlan.kind(round) === "duel") return ChessBalance.PREP_SECONDS;
    return round < ChessRoundPlan.FIRST_DUEL ? ChessBalance.PREP_EARLY_MONSTER_SECONDS : ChessBalance.PREP_MONSTER_SECONDS;
  }

  static wave(round: number): ChessMonsterPlacement[] {
    const at = (kind: ChessMonsterId, row: number, col: number, hp: number, atk: number): ChessMonsterPlacement => ({ kind, cell: ChessHex.index(row, col), hp, atk });
    if (round === 1) return [at("skeleton", 3, 2, 150, 20), at("skeleton", 3, 4, 150, 20)];
    if (round === 2) return [1, 2, 4, 5].map((col) => at("skeleton", 3, col, 180, 22));
    if (round <= 6) return [at("skeletonCaptain", 3, 3, ChessRoundPlan.CAPTAIN_HP, 60), at("skeleton", 3, 1, ChessRoundPlan.SKELETON_HP, 30), at("skeleton", 3, 5, ChessRoundPlan.SKELETON_HP, 30), at("skeleton", 2, 3, ChessRoundPlan.SKELETON_HP, 30)];
    if (round <= 10) return [at("golem", 3, 3, ChessRoundPlan.GOLEM_HP, 110)];
    const growth = Math.pow(ChessRoundPlan.MONSTER_GROWTH, Math.max(0, Math.floor((round - 14) / 4)));
    return [at("brute", 3, 3, ChessRoundPlan.BRUTE_HP * growth, 160 * growth)];
  }
}
