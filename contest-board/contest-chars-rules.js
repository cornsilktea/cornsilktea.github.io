"use strict";
class ContestBanList {
    static of(file) {
        const first = file.init.bans;
        const later = file.ev.filter(([, path, value]) => path === "bans" && value !== null).map(([, , value]) => value);
        const bans = later.length ? later[later.length - 1] : first;
        return AccountShape.list(bans).map((id) => String(id || "")).filter((id) => TeamBattleRoleBook.ROLES.some((role) => role.id === id));
    }
}
class ContestAverage {
    constructor() {
        this.sum = 0;
        this.count = 0;
    }
    add(value) {
        if (value === undefined || !Number.isFinite(value))
            return;
        this.sum += value;
        this.count += 1;
    }
    value() {
        return this.count ? this.sum / this.count : null;
    }
}
class ContestCharRow {
    constructor(role) {
        this.role = role;
        this.picks = 0;
        this.wins = 0;
        this.bans = 0;
        this.banKnownPicks = 0;
        this.kills = 0;
        this.deaths = 0;
        this.assists = 0;
        this.skill = 0;
        this.skillBase = 0;
        this.dmg = new ContestAverage();
        this.heal = new ContestAverage();
        this.blocked = new ContestAverage();
        this.taken = new ContestAverage();
        this.stun = new ContestAverage();
        this.slow = new ContestAverage();
        this.mvp = new ContestAverage();
    }
    add(line, won, bansKnown) {
        this.picks += 1;
        if (won)
            this.wins += 1;
        if (bansKnown)
            this.banKnownPicks += 1;
        this.kills += line.kills;
        this.deaths += line.deaths;
        this.assists += line.assists;
        if (line.skillDmg !== undefined) {
            this.skill += line.skillDmg;
            this.skillBase += line.dmg;
        }
        this.dmg.add(line.dmg);
        this.heal.add(line.heal);
        this.blocked.add(line.blocked);
        this.taken.add(line.taken);
        this.stun.add(line.stun);
        this.slow.add(line.slowWeight);
        this.mvp.add(TeamBattleScore.of(line));
    }
}
class ContestCharTally {
    constructor(matches, bans, patch) {
        this.patch = patch;
        this.outsidePicks = 0;
        this.outsideBans = 0;
        this.byRole = new Map();
        patch.roles().forEach((role) => this.byRole.set(role.id, new ContestCharRow(role)));
        this.games = matches.length;
        this.banGames = matches.filter((match) => bans.bansOf(match.id)).length;
        this.blueWins = matches.filter((match) => match.winner === 0).length;
        this.redWins = matches.filter((match) => match.winner === 1).length;
        matches.forEach((match) => this.addMatch(match, bans.bansOf(match.id)));
    }
    rows() {
        return Array.from(this.byRole.values());
    }
    addMatch(match, bans) {
        for (const line of match.players) {
            const row = this.byRole.get(line.char);
            if (row)
                row.add(line, line.team === match.winner, bans !== null);
            else
                this.outsidePicks += 1;
        }
        for (const id of bans || []) {
            const row = this.byRole.get(id);
            if (row)
                row.bans += 1;
            else
                this.outsideBans += 1;
        }
    }
}
