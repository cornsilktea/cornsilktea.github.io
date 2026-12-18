class HordeHeadcount {
  static readonly MAX_PLAYERS = 30;
  static readonly MIN_PLAYERS = 2;
  static readonly MAX_SPECTATORS = 3;
  static readonly BOT_FILL_TO = 10;
  static readonly ORIGIN_FULL = 5;
  static readonly FULL_ORIGIN_FROM = 20;
  static readonly PLAYERS_PER_ORIGIN = 6;

  static originCount(players: number): number {
    if (players >= HordeHeadcount.FULL_ORIGIN_FROM) return HordeHeadcount.ORIGIN_FULL;
    return HordeHeadcount.clamp(Math.ceil(players / HordeHeadcount.PLAYERS_PER_ORIGIN), 1, HordeHeadcount.ORIGIN_FULL);
  }

  static roundSize(humans: number, fillWithBots: boolean): number {
    const capped = Math.min(HordeHeadcount.MAX_PLAYERS, humans);
    return fillWithBots ? Math.max(capped, HordeHeadcount.BOT_FILL_TO) : capped;
  }

  static humanOrigins(count: number, humans: number, total: number): number {
    if (humans <= 0) return 0;
    if (total <= humans) return Math.min(count, humans);
    return HordeHeadcount.clamp(Math.round(count * humans / total), 1, Math.min(count, humans));
  }

  static seatCount(people: number, expected: number, fillWithBots: boolean): number {
    const known = Math.min(HordeHeadcount.MAX_PLAYERS, Math.max(people, expected));
    return fillWithBots ? Math.max(known, HordeHeadcount.BOT_FILL_TO) : Math.max(known, HordeHeadcount.MIN_PLAYERS);
  }

  private static clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
  }
}
