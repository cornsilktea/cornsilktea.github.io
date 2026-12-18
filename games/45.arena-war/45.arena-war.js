"use strict";
class ArenaWarPaths {
    static archiveOf(key) {
        return ArenaWarPaths.ARCHIVE + "/" + key;
    }
}
ArenaWarPaths.GAME = "arenawar";
ArenaWarPaths.ARCHIVE = "matchArchive/arenawar";
ArenaWarPaths.LIST = "matches/arenawar";
ArenaWarPaths.LEGACY = "recent/arenawar";
ArenaWarPaths.STATS = "stats/arenawar";
ArenaWarPaths.REPLAYS = "replays/arenawar/";
ArenaWarPaths.REPLAY_PAGE = "45.arena-war.html?c=teacher&replay=";
ArenaWarPaths.NAMES_MAX = 240;
ArenaWarPaths.FULL_ROOM = 30;
ArenaWarPaths.MIN_HUMANS_PER_TEAM = 6;
ArenaWarPaths.VERSUS_PICKS = 10;
class ArenaWarSeats {
    static countsForStats(players) {
        if (players.filter((line) => line.ai).length > ArenaWarSeats.MAX_AI)
            return false;
        return [0, 1].every((team) => players.filter((line) => line.team === team && !line.ai).length >= ArenaWarPaths.MIN_HUMANS_PER_TEAM);
    }
    static split(count, random) {
        const order = [];
        for (let index = 0; index < count; index++)
            order.push(index);
        for (let index = order.length - 1; index > 0; index--) {
            const swap = Math.floor(random() * (index + 1));
            [order[index], order[swap]] = [order[swap], order[index]];
        }
        const firstSide = count % 2 && random() < 0.5 ? Math.ceil(count / 2) : Math.floor(count / 2);
        const sides = new Array(count).fill(1);
        order.slice(0, firstSide).forEach((index) => { sides[index] = 0; });
        return sides;
    }
}
ArenaWarSeats.TEAM_MAX = 15;
ArenaWarSeats.MAX_AI = 1;
ArenaWarSeats.STATS_TEAM_MIN = 8;
class ArenaWarMatchRules {
    static waits() {
        const waits = {};
        for (let count = ArenaWarMatchRules.MIN_PEOPLE; count < ArenaWarMatchRules.CAPACITY; count++)
            waits[count] = ArenaWarMatchRules.QUIET_MS;
        return waits;
    }
    static matcher(timing) {
        const RandomTeams = class extends MkFillRoomMatcher {
            sides(count, random = Math.random) {
                return ArenaWarSeats.split(count, random);
            }
        };
        return new RandomTeams(1, ArenaWarMatchRules.CAPACITY, ArenaWarMatchRules.MIN_PEOPLE, ArenaWarMatchRules.waits(), timing);
    }
}
ArenaWarMatchRules.CAPACITY = ArenaWarSeats.TEAM_MAX * 2;
ArenaWarMatchRules.MIN_PEOPLE = 2;
ArenaWarMatchRules.QUIET_MS = 15000;
class ArenaWarAccountSetup {
    static applyIfAsked() {
        const script = typeof document === "undefined" ? null : document.currentScript;
        if (script && script.hasAttribute(ArenaWarAccountSetup.SCRIPT_FLAG))
            ArenaWarAccountSetup.apply();
    }
    static apply() {
        Object.assign(TeamBattleArchive, { ROOT: ArenaWarPaths.ARCHIVE, LIST_PATH: ArenaWarPaths.LIST, LEGACY_PATH: ArenaWarPaths.LEGACY, NAMES_MAX: ArenaWarPaths.NAMES_MAX });
        Object.assign(TeamBattleFilterSummary, { STATS_PATH: ArenaWarPaths.STATS });
        Object.assign(ReplayStore, { FOLDER: ArenaWarPaths.REPLAYS });
        Object.assign(TeamBattleStatsEligibility, { FULL_ROOM: ArenaWarPaths.FULL_ROOM, MIN_HUMANS_PER_TEAM: ArenaWarPaths.MIN_HUMANS_PER_TEAM, counts: ArenaWarSeats.countsForStats });
        if (typeof TeamBattleVersusCards !== "undefined")
            Object.assign(TeamBattleVersusCards, { SHARED_TOP: ArenaWarPaths.VERSUS_PICKS });
    }
}
ArenaWarAccountSetup.SCRIPT_FLAG = "data-arena-war";
class ArenaWarProfile extends TeamBattleProfile {
    constructor() {
        super();
        Object.assign(this, { gameKey: ArenaWarPaths.GAME });
    }
    extraPatch(user, cls, node) {
        return AccountClassRank.patch(ArenaWarPaths.GAME, user, cls, { g: node.g, w: node.w, x: node.m });
    }
}
class ArenaWarStatsStore extends AccountMatchStore {
    constructor(database, user) {
        super(database, user, new ArenaWarProfile());
    }
    static open() {
        const user = window.PORTAL_USER;
        if (!user || typeof AccountDatabase !== "function")
            return null;
        return new ArenaWarStatsStore(new AccountDatabase(user), user);
    }
}
class ArenaWarVersusView {
    constructor(root, look) {
        this.root = root;
        this.look = look;
        this.shownKey = "";
    }
    reset() {
        this.shownKey = "";
        this.root.textContent = "";
    }
    render(mapName, blue, red, names = TeamNameSet.shared()) {
        const key = JSON.stringify([mapName, blue, red, names.of("blue"), names.of("red")]);
        if (key === this.shownKey)
            return;
        const animate = !this.shownKey;
        this.shownKey = key;
        this.root.classList.toggle("tbv-enter", animate);
        const rows = Math.max(ArenaWarVersusView.MIN_ROWS, this.usedRows(blue), this.usedRows(red));
        this.root.innerHTML = '<div class="tbv-map">🗺️ ' + AccountHtml.esc(mapName) + "</div>"
            + '<div class="tbv-arena arw-vs" style="--arw-n:' + rows + '">' + this.sideHtml("blue", blue, names, rows)
            + '<div class="tbv-vs"><span class="tbv-spark"></span><b>VS</b></div>'
            + this.sideHtml("red", red, names, rows) + "</div>";
        if (animate)
            window.setTimeout(() => this.root.classList.remove("tbv-enter"), ArenaWarVersusView.ENTER_MS);
    }
    usedRows(seats) {
        let used = 0;
        seats.slice(0, ArenaWarVersusView.SEATS).forEach((seat, index) => { if (seat !== "empty")
            used = index + 1; });
        return used;
    }
    sideHtml(team, seats, names, count) {
        const rows = [];
        for (let i = 0; i < count; i++)
            rows.push(this.rowHtml(seats[i] || null));
        return '<div class="tbv-side ' + team + '"><div class="tbv-team">' + AccountHtml.esc(names.of(team)) + '</div><div class="arw-rows">' + rows.join("") + "</div></div>";
    }
    rowHtml(seat) {
        if (seat === "empty")
            return '<div class="arw-row waiting"><b>빈 자리</b><span class="arw-picks">' + this.faceHtml("") + "</span></div>";
        if (!seat)
            return '<div class="arw-row waiting"><b>입장하는 중…</b><span class="arw-picks">' + this.faceHtml("") + "</span></div>";
        const picks = !seat.ai && seat.card ? seat.card.top.map((pick) => pick.c) : [];
        const label = seat.ai ? "🤖 " + seat.nick : seat.nick;
        const faces = picks.length ? picks.map((c) => this.faceHtml(c)).join("") : this.faceHtml("");
        return '<div class="arw-row' + (seat.me ? " me" : "") + '"><b>' + AccountHtml.esc(label) + '</b><span class="arw-picks">' + faces + "</span></div>";
    }
    faceHtml(charId) {
        if (!charId)
            return '<i class="arw-face empty"></i>';
        const name = this.look.nameOf(charId);
        return '<i class="arw-face" title="' + AccountHtml.esc(name) + '"><img src="' + AccountHtml.esc(this.look.faceOf(charId)) + '" alt="' + AccountHtml.esc(name) + '"></i>';
    }
}
ArenaWarVersusView.ENTER_MS = 1200;
ArenaWarVersusView.SEATS = ArenaWarSeats.TEAM_MAX;
ArenaWarVersusView.MIN_ROWS = 3;
ArenaWarAccountSetup.applyIfAsked();
