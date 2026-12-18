"use strict";
class HordeHeadcount {
    static originCount(players) {
        if (players >= HordeHeadcount.FULL_ORIGIN_FROM)
            return HordeHeadcount.ORIGIN_FULL;
        return HordeHeadcount.clamp(Math.ceil(players / HordeHeadcount.PLAYERS_PER_ORIGIN), 1, HordeHeadcount.ORIGIN_FULL);
    }
    static roundSize(humans, fillWithBots) {
        const capped = Math.min(HordeHeadcount.MAX_PLAYERS, humans);
        return fillWithBots ? Math.max(capped, HordeHeadcount.BOT_FILL_TO) : capped;
    }
    static humanOrigins(count, humans, total) {
        if (humans <= 0)
            return 0;
        if (total <= humans)
            return Math.min(count, humans);
        return HordeHeadcount.clamp(Math.round(count * humans / total), 1, Math.min(count, humans));
    }
    static seatCount(people, expected, fillWithBots) {
        const known = Math.min(HordeHeadcount.MAX_PLAYERS, Math.max(people, expected));
        return fillWithBots ? Math.max(known, HordeHeadcount.BOT_FILL_TO) : Math.max(known, HordeHeadcount.MIN_PLAYERS);
    }
    static clamp(value, low, high) {
        return Math.max(low, Math.min(high, value));
    }
}
HordeHeadcount.MAX_PLAYERS = 30;
HordeHeadcount.MIN_PLAYERS = 2;
HordeHeadcount.MAX_SPECTATORS = 3;
HordeHeadcount.BOT_FILL_TO = 10;
HordeHeadcount.ORIGIN_FULL = 5;
HordeHeadcount.FULL_ORIGIN_FROM = 20;
HordeHeadcount.PLAYERS_PER_ORIGIN = 6;
