type ChessUnitId =
  | "knight" | "cleric" | "berserker" | "archer" | "lurker" | "thrower" | "duelist"
  | "warden" | "assassin" | "druid" | "pyro" | "cryo" | "lancer" | "engineer"
  | "sniper" | "shaman" | "smith" | "chainwraith" | "victor" | "bladedancer"
  | "astrologer" | "colossus" | "marina" | "phantom";
type ChessMonsterId = "skeleton" | "skeletonCaptain" | "golem" | "brute" | "undeadMinion" | "turret";
type ChessOriginId = "kingdom" | "wild" | "elemental" | "undead" | "merc";
type ChessRoleId = "guardian" | "fighter" | "marksman" | "mage" | "assassin" | "healer";
type ChessTraitId = ChessOriginId | ChessRoleId;
type ChessMaterialId = "sword" | "gem" | "shield" | "belt";
type ChessGearId =
  | "greatsword" | "tome" | "bulwark" | "giantheart" | "stormblade"
  | "shadowmail" | "waraxe" | "crystal" | "flameorb" | "flameshield";
type ChessItemId = ChessMaterialId | ChessGearId;
type ChessStar = 1 | 2 | 3;
type ChessCost = 1 | 2 | 3 | 4;
type ChessTriple = readonly [number, number, number];
type ChessRoundKind = "monster" | "duel";

interface ChessFighterSpec {
  readonly id: string;
  readonly name: string;
  readonly hp: number;
  readonly atk: number;
  readonly aps: number;
  readonly range: number;
  readonly move: number;
  readonly armor: number;
  readonly mana0: number;
  readonly manaMax: number;
}

interface ChessUnitSpec extends ChessFighterSpec {
  readonly id: ChessUnitId;
  readonly cost: ChessCost;
  readonly origin: ChessOriginId;
  readonly role: ChessRoleId;
}

interface ChessMonsterSpec extends ChessFighterSpec {
  readonly id: ChessMonsterId;
}

interface ChessTraitSpec {
  readonly id: ChessTraitId;
  readonly name: string;
  readonly icon: string;
  readonly steps: readonly number[];
}

interface ChessItemSpec {
  readonly id: ChessItemId;
  readonly name: string;
  readonly icon: string;
}

interface ChessMonsterPlacement {
  readonly kind: ChessMonsterId;
  readonly cell: number;
  readonly hp: number;
  readonly atk: number;
}

class ChessBalance {
  static readonly TICK = 1 / 30;
  static readonly START_HP = 40;
  static readonly START_GOLD = 5;
  static readonly PREP_SECONDS = 20;
  static readonly PREP_MONSTER_SECONDS = 20;
  static readonly PREP_EARLY_MONSTER_SECONDS = 12;
  static readonly TRANSITION_SECONDS = 1.6;
  static readonly COMBAT_SECONDS = 30;
  static readonly GEAR_DELAY_SECONDS = 0.5;
  static readonly GEAR_MIN_LEAD = 0.25;
  static readonly MONSTER_SAFETY_SECONDS = 180;
  static readonly SETTLE_SECONDS = 3;
  static readonly OVERTIME_SOFT_START = 18;
  static readonly OVERTIME_SOFT_STEP = 0.15;
  static readonly OVERTIME_HARD_START = 25;
  static readonly OVERTIME_HARD_STEP = 0.6;
  static readonly WIN_BONUS = 2;
  static readonly LOSS_STREAK_BONUS = 2;
  static readonly LOSS_STREAK_NEED = 3;
  static readonly REROLL_COST = 1;
  static readonly XP_COST = 4;
  static readonly XP_BUY = 4;
  static readonly XP_PER_ROUND = 2;
  static readonly START_LEVEL = 2;
  static readonly MAX_LEVEL = 7;
  static readonly LEVEL_XP: readonly number[] = [0, 0, 4, 8, 14, 22, 32, 0];
  static readonly SHOP_ODDS: readonly (readonly number[])[] = [
    [1, 0, 0, 0], [1, 0, 0, 0], [1, 0, 0, 0],
    [0.75, 0.25, 0, 0], [0.55, 0.3, 0.15, 0], [0.4, 0.35, 0.25, 0],
    [0.28, 0.34, 0.3, 0.08], [0.18, 0.3, 0.34, 0.18]
  ];
  static readonly POOL_COPIES: readonly number[] = [0, 18, 15, 12, 10];
  static readonly SHOP_SLOTS = 5;
  static readonly BENCH_SLOTS = 8;
  static readonly SIDE_ROWS = 4;
  static readonly SIDE_COLS = 7;
  static readonly MAX_ITEMS = 3;
  static readonly MANA_PER_ATTACK = 10;
  static readonly MANA_PER_HURT = 2;
  static readonly CAST_SECONDS = 0.5;
  static readonly ATTACK_WINDUP = 0.22;
  static readonly WINDUP_SHARE = 0.4;
  static readonly SHOT_SECONDS_PER_CELL = 0.09;
  static readonly SHOT_MIN_SECONDS = 0.12;
  static readonly DASH_BASE = 0.1;
  static readonly DASH_PER_CELL = 0.07;
  static readonly LEAP_SECONDS = 0.35;
  static readonly FIRST_ATTACK_SHARE = 0.5;
  static readonly STAR_HP: readonly number[] = [0, 1, 1.8, 3.24];
  static readonly STAR_ATK: readonly number[] = [0, 1, 1.5, 2.25];
  static readonly JACKPOT_COST = 4;
  static readonly JACKPOT_SCALE = 5;
  static readonly STAR_COPIES: readonly number[] = [0, 1, 3, 9];
  static readonly MAX_ROUNDS = 60;
}

class ChessStarScale {
  static hp(cost: number, star: ChessStar): number {
    return ChessStarScale.isJackpot(cost, star) ? ChessBalance.JACKPOT_SCALE : ChessBalance.STAR_HP[star];
  }

  static atk(cost: number, star: ChessStar): number {
    return ChessStarScale.isJackpot(cost, star) ? ChessBalance.JACKPOT_SCALE : ChessBalance.STAR_ATK[star];
  }

  static pick(values: ChessTriple, star: ChessStar): number {
    return values[star - 1];
  }

  static isJackpot(cost: number, star: ChessStar): boolean {
    return cost === ChessBalance.JACKPOT_COST && star === 3;
  }
}

class ChessRng {
  private state: number;

  constructor(seed: number) {
    this.state = (seed >>> 0) || 0x9e3779b9;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  pick<T>(list: readonly T[]): T {
    return list[this.int(list.length)];
  }

  shuffle<T>(list: T[]): T[] {
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const keep = list[i];
      list[i] = list[j];
      list[j] = keep;
    }
    return list;
  }

  static mix(...parts: number[]): number {
    let h = 0x811c9dc5;
    for (const part of parts) {
      h = Math.imul(h ^ (part >>> 0), 0x01000193) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
    }
    return h >>> 0;
  }
}

class ChessUnitBook {
  static readonly LIST: readonly ChessUnitSpec[] = [
    { id: "knight", name: "기사", cost: 1, origin: "kingdom", role: "guardian", hp: 420, atk: 45, aps: 0.6, range: 1, move: 1.5, armor: 0.3, mana0: 30, manaMax: 80 },
    { id: "cleric", name: "클레릭", cost: 1, origin: "kingdom", role: "healer", hp: 380, atk: 52, aps: 0.65, range: 4, move: 2, armor: 0.1, mana0: 30, manaMax: 70 },
    { id: "berserker", name: "광전사", cost: 1, origin: "wild", role: "fighter", hp: 450, atk: 55, aps: 0.65, range: 1, move: 1.5, armor: 0.2, mana0: 0, manaMax: 60 },
    { id: "archer", name: "궁수", cost: 1, origin: "wild", role: "marksman", hp: 270, atk: 28, aps: 0.65, range: 4, move: 2, armor: 0.1, mana0: 0, manaMax: 60 },
    { id: "lurker", name: "은신자", cost: 1, origin: "wild", role: "assassin", hp: 340, atk: 60, aps: 0.75, range: 1, move: 2.5, armor: 0.15, mana0: 0, manaMax: 60 },
    { id: "thrower", name: "투척병", cost: 1, origin: "undead", role: "marksman", hp: 255, atk: 27, aps: 0.6, range: 4, move: 2, armor: 0.1, mana0: 10, manaMax: 80 },
    { id: "duelist", name: "결투가", cost: 1, origin: "merc", role: "fighter", hp: 460, atk: 46, aps: 0.7, range: 2, move: 1.5, armor: 0.2, mana0: 0, manaMax: 60 },
    { id: "warden", name: "수문장", cost: 2, origin: "kingdom", role: "guardian", hp: 510, atk: 50, aps: 0.6, range: 1, move: 1.5, armor: 0.3, mana0: 40, manaMax: 90 },
    { id: "assassin", name: "자객", cost: 2, origin: "kingdom", role: "assassin", hp: 360, atk: 70, aps: 0.75, range: 1, move: 2.5, armor: 0.15, mana0: 20, manaMax: 70 },
    { id: "druid", name: "드루이드", cost: 2, origin: "wild", role: "healer", hp: 450, atk: 55, aps: 0.65, range: 4, move: 2, armor: 0.1, mana0: 20, manaMax: 70 },
    { id: "pyro", name: "화염술사", cost: 2, origin: "elemental", role: "mage", hp: 348, atk: 40, aps: 0.65, range: 4, move: 2, armor: 0.1, mana0: 20, manaMax: 80 },
    { id: "cryo", name: "얼음술사", cost: 2, origin: "elemental", role: "mage", hp: 330, atk: 40, aps: 0.65, range: 4, move: 2, armor: 0.1, mana0: 20, manaMax: 90 },
    { id: "lancer", name: "창술사", cost: 2, origin: "merc", role: "fighter", hp: 520, atk: 72, aps: 0.65, range: 1, move: 1.5, armor: 0.2, mana0: 30, manaMax: 80 },
    { id: "engineer", name: "공학자", cost: 2, origin: "merc", role: "marksman", hp: 348, atk: 48, aps: 0.7, range: 3, move: 2, armor: 0.1, mana0: 60, manaMax: 60 },
    { id: "sniper", name: "저격수", cost: 3, origin: "kingdom", role: "marksman", hp: 390, atk: 80, aps: 0.6, range: 6, move: 2, armor: 0.1, mana0: 20, manaMax: 80 },
    { id: "shaman", name: "주술사", cost: 3, origin: "wild", role: "mage", hp: 420, atk: 50, aps: 0.65, range: 4, move: 2, armor: 0.1, mana0: 40, manaMax: 100 },
    { id: "smith", name: "대장장이", cost: 3, origin: "elemental", role: "fighter", hp: 540, atk: 65, aps: 0.55, range: 1, move: 1.5, armor: 0.2, mana0: 30, manaMax: 90 },
    { id: "chainwraith", name: "사슬 망령", cost: 3, origin: "undead", role: "guardian", hp: 620, atk: 60, aps: 0.6, range: 3, move: 1.5, armor: 0.3, mana0: 0, manaMax: 100 },
    { id: "victor", name: "빅터", cost: 3, origin: "undead", role: "fighter", hp: 600, atk: 60, aps: 0.55, range: 1, move: 1.5, armor: 0.2, mana0: 30, manaMax: 90 },
    { id: "bladedancer", name: "검무희", cost: 3, origin: "merc", role: "assassin", hp: 460, atk: 65, aps: 0.75, range: 3, move: 2.5, armor: 0.15, mana0: 20, manaMax: 80 },
    { id: "astrologer", name: "점성술사", cost: 4, origin: "kingdom", role: "mage", hp: 480, atk: 47, aps: 0.65, range: 4, move: 2, armor: 0.1, mana0: 40, manaMax: 130 },
    { id: "colossus", name: "거신", cost: 4, origin: "wild", role: "guardian", hp: 720, atk: 65, aps: 0.6, range: 1, move: 1.5, armor: 0.3, mana0: 60, manaMax: 120 },
    { id: "marina", name: "마리나", cost: 4, origin: "elemental", role: "healer", hp: 540, atk: 50, aps: 0.7, range: 4, move: 2, armor: 0.1, mana0: 30, manaMax: 80 },
    { id: "phantom", name: "팬텀", cost: 4, origin: "undead", role: "assassin", hp: 510, atk: 68, aps: 0.8, range: 3, move: 2.5, armor: 0.15, mana0: 40, manaMax: 100 }
  ];

  static readonly IDS: readonly ChessUnitId[] = ChessUnitBook.LIST.map((spec) => spec.id);
  private static readonly BY_ID: ReadonlyMap<ChessUnitId, ChessUnitSpec> = new Map(ChessUnitBook.LIST.map((spec) => [spec.id, spec]));

  static get(id: ChessUnitId): ChessUnitSpec {
    const spec = ChessUnitBook.BY_ID.get(id);
    if (!spec) throw new Error("unknown unit " + id);
    return spec;
  }

  static ofCost(cost: number): readonly ChessUnitSpec[] {
    return ChessUnitBook.LIST.filter((spec) => spec.cost === cost);
  }

  static isUnit(id: string): id is ChessUnitId {
    return ChessUnitBook.BY_ID.has(id as ChessUnitId);
  }

  static isFrontline(id: ChessUnitId): boolean {
    const role = ChessUnitBook.get(id).role;
    return role === "guardian" || role === "fighter";
  }
}

class ChessMonsterBook {
  static readonly LIST: readonly ChessMonsterSpec[] = [
    { id: "skeleton", name: "해골 병사", hp: 150, atk: 20, aps: 0.6, range: 1, move: 1.5, armor: 0, mana0: 0, manaMax: 0 },
    { id: "skeletonCaptain", name: "해골 대장", hp: 900, atk: 60, aps: 0.6, range: 1, move: 1.5, armor: 0.2, mana0: 0, manaMax: 0 },
    { id: "golem", name: "골렘", hp: 2600, atk: 110, aps: 0.5, range: 1, move: 1.5, armor: 0.3, mana0: 0, manaMax: 0 },
    { id: "brute", name: "거대 괴물", hp: 5000, atk: 160, aps: 0.55, range: 1, move: 1.5, armor: 0.3, mana0: 0, manaMax: 0 },
    { id: "undeadMinion", name: "해골 병사", hp: 350, atk: 30, aps: 0.7, range: 1, move: 1.5, armor: 0, mana0: 0, manaMax: 0 },
    { id: "turret", name: "포탑", hp: 1, atk: 0, aps: 1 / 1.2, range: 4, move: 0, armor: 0, mana0: 0, manaMax: 0 }
  ];

  private static readonly BY_ID: ReadonlyMap<ChessMonsterId, ChessMonsterSpec> = new Map(ChessMonsterBook.LIST.map((spec) => [spec.id, spec]));

  static get(id: ChessMonsterId): ChessMonsterSpec {
    const spec = ChessMonsterBook.BY_ID.get(id);
    if (!spec) throw new Error("unknown monster " + id);
    return spec;
  }

  static scaled(id: ChessMonsterId, hp: number, atk: number): ChessMonsterSpec {
    return { ...ChessMonsterBook.get(id), hp, atk };
  }
}

class ChessTraitBook {
  static readonly LIST: readonly ChessTraitSpec[] = [
    { id: "kingdom", name: "왕국 기사단", icon: "🏰", steps: [2, 4, 6] },
    { id: "wild", name: "야생 부족", icon: "🌿", steps: [2, 4, 6] },
    { id: "elemental", name: "원소 학회", icon: "🔮", steps: [2, 4] },
    { id: "undead", name: "망령 군단", icon: "💀", steps: [2, 4] },
    { id: "merc", name: "용병단", icon: "💰", steps: [2, 4] },
    { id: "guardian", name: "수호자", icon: "🛡️", steps: [2, 4] },
    { id: "fighter", name: "투사", icon: "⚔️", steps: [2, 4] },
    { id: "marksman", name: "사수", icon: "🏹", steps: [2, 4] },
    { id: "mage", name: "마법사", icon: "✨", steps: [2, 4] },
    { id: "assassin", name: "암살자", icon: "🗡️", steps: [2, 4] },
    { id: "healer", name: "치유사", icon: "💚", steps: [2, 3] }
  ];

  static get(id: ChessTraitId): ChessTraitSpec {
    const spec = ChessTraitBook.LIST.find((t) => t.id === id);
    if (!spec) throw new Error("unknown trait " + id);
    return spec;
  }

  static tier(id: ChessTraitId, count: number): number {
    return ChessTraitBook.get(id).steps.filter((step) => count >= step).length;
  }

  static count(units: readonly ChessUnitId[]): Map<ChessTraitId, number> {
    const counts = new Map<ChessTraitId, number>();
    for (const id of new Set(units)) {
      const spec = ChessUnitBook.get(id);
      counts.set(spec.origin, (counts.get(spec.origin) ?? 0) + 1);
      counts.set(spec.role, (counts.get(spec.role) ?? 0) + 1);
    }
    return counts;
  }

  static tiers(units: readonly ChessUnitId[]): Map<ChessTraitId, number> {
    const tiers = new Map<ChessTraitId, number>();
    for (const [id, count] of ChessTraitBook.count(units)) {
      const tier = ChessTraitBook.tier(id, count);
      if (tier > 0) tiers.set(id, tier);
    }
    return tiers;
  }
}

class ChessItemBook {
  static readonly MATERIALS: readonly ChessMaterialId[] = ["sword", "gem", "shield", "belt"];
  static readonly LIST: readonly ChessItemSpec[] = [
    { id: "sword", name: "검", icon: "🗡️" },
    { id: "gem", name: "보석", icon: "💎" },
    { id: "shield", name: "방패", icon: "🛡️" },
    { id: "belt", name: "벨트", icon: "🎗️" },
    { id: "greatsword", name: "대검", icon: "⚔️" },
    { id: "tome", name: "대마법서", icon: "📕" },
    { id: "bulwark", name: "철벽 방패", icon: "🧱" },
    { id: "giantheart", name: "거인의 심장", icon: "❤️" },
    { id: "stormblade", name: "폭풍 칼날", icon: "🌪️" },
    { id: "shadowmail", name: "그림자 갑옷", icon: "🌑" },
    { id: "waraxe", name: "전투 도끼", icon: "🪓" },
    { id: "crystal", name: "푸른 수정", icon: "🔷" },
    { id: "flameorb", name: "화염 보주", icon: "🔥" },
    { id: "flameshield", name: "불꽃 방패", icon: "♨️" }
  ];
  private static readonly RECIPES: readonly (readonly [ChessMaterialId, ChessMaterialId, ChessGearId])[] = [
    ["sword", "sword", "greatsword"], ["gem", "gem", "tome"], ["shield", "shield", "bulwark"],
    ["belt", "belt", "giantheart"], ["sword", "gem", "stormblade"], ["sword", "shield", "shadowmail"],
    ["sword", "belt", "waraxe"], ["gem", "shield", "crystal"], ["gem", "belt", "flameorb"],
    ["shield", "belt", "flameshield"]
  ];
  static readonly GEARS: readonly ChessGearId[] = ChessItemBook.RECIPES.map((recipe) => recipe[2]);
  static readonly DEFENSIVE: ReadonlySet<ChessGearId> = new Set<ChessGearId>(["bulwark", "giantheart", "shadowmail", "waraxe", "flameshield"]);

  static isMaterial(id: ChessItemId): id is ChessMaterialId {
    return (ChessItemBook.MATERIALS as readonly string[]).includes(id);
  }

  static isGear(id: ChessItemId): id is ChessGearId {
    return (ChessItemBook.GEARS as readonly string[]).includes(id);
  }

  static combine(a: ChessMaterialId, b: ChessMaterialId): ChessGearId {
    const recipe = ChessItemBook.RECIPES.find((r) => (r[0] === a && r[1] === b) || (r[0] === b && r[1] === a));
    if (!recipe) throw new Error("no recipe " + a + "+" + b);
    return recipe[2];
  }

  static label(id: ChessItemId): string {
    return ChessItemBook.LIST.find((spec) => spec.id === id)?.name ?? id;
  }

  static icon(id: ChessItemId): string {
    return ChessItemBook.LIST.find((spec) => spec.id === id)?.icon ?? "?";
  }
}
