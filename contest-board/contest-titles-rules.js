"use strict";
class ContestPlayedGames {
    static listOf(tournament) {
        const list = [];
        for (const matchId of ContestSchedule.orderedIds(tournament)) {
            const match = tournament.matches[matchId];
            const teams = ContestMatchRules.teamsOf(tournament, matchId);
            if (!teams.blue || !teams.red)
                continue;
            for (const game of ContestMatchRules.stateOf(match, teams).countedGames) {
                const record = match.games[ContestGameKeys.keyOf(game)];
                const firstIsBlue = ContestMatchRules.sideOfTeam(game, teams, teams.blue) === "blue";
                list.push({ matchId, game, blue: firstIsBlue ? teams.blue : teams.red, red: firstIsBlue ? teams.red : teams.blue, record });
            }
        }
        return list;
    }
}
class ContestArchiveReader {
    static sidesOf(match) {
        const names = match.teamNames;
        const named = names && names.blue !== "기본" && names.red !== "기본" ? [names.blue, names.red] : null;
        const blue = ContestArchiveReader.classOfTeam(match, 0);
        const red = ContestArchiveReader.classOfTeam(match, 1);
        if (!blue || !red || blue === red)
            return named ? { classes: named, named: true } : null;
        const agrees = named !== null && named[0] === blue && named[1] === red;
        return { classes: [blue, red], named: agrees };
    }
    static classOfTeam(match, team) {
        const humans = match.players.filter((line) => line.team === team && !line.ai);
        const known = humans.map((line) => String(line.cls || "")).filter((cls) => /^\d-\d+$/.test(cls));
        if (!known.length || known.length * 2 < humans.length || known.some((cls) => cls !== known[0]))
            return null;
        return known[0].split("-")[1] + "반";
    }
    static samePair(sides, played) {
        return sides !== null && sides.classes.includes(played.blue) && sides.classes.includes(played.red);
    }
    static sameScore(match, classes, played) {
        return match.score[0] === played.record.kills[classes[0]] && match.score[1] === played.record.kills[classes[1]];
    }
    static orientation(match, played) {
        const sides = ContestArchiveReader.sidesOf(match);
        if (sides && ContestArchiveReader.samePair(sides, played))
            return sides.classes;
        const expected = [played.blue, played.red];
        const swapped = [played.red, played.blue];
        return !ContestArchiveReader.sameScore(match, expected, played) && ContestArchiveReader.sameScore(match, swapped, played) ? swapped : expected;
    }
    static isContestLike(match) {
        return match.mode === "cup" && !match.withAi && match.winner >= 0;
    }
}
class ContestGameLinker {
    constructor(archive) {
        this.byId = new Map();
        for (const match of archive)
            this.byId.set(match.id, match);
        this.usable = archive.filter((match) => ContestArchiveReader.isContestLike(match)).sort((a, b) => a.at - b.at);
    }
    link(tournament) {
        const played = ContestPlayedGames.listOf(tournament);
        const picks = tournament.links || {};
        const used = new Set();
        const linked = new Map();
        for (const game of played) {
            const pick = (picks[game.matchId] || {})[ContestGameKeys.keyOf(game.game)];
            const match = pick ? this.byId.get(pick) || null : null;
            if (game.record.forfeit)
                linked.set(game, this.unlinked(game, "forfeit"));
            else if (pick === ContestGameLinker.SKIP)
                linked.set(game, this.unlinked(game, "skipped"));
            else if (match && !used.has(match.id)) {
                used.add(match.id);
                linked.set(game, this.joined(game, "picked", match));
            }
        }
        for (const group of this.groupsOf(played.filter((game) => !linked.has(game))))
            this.linkGroup(group, used, linked);
        return played.map((game) => this.withChoices(linked.get(game), used));
    }
    groupsOf(games) {
        const groups = new Map();
        for (const game of games) {
            const key = [game.blue, game.red].sort().map((cls) => cls + ":" + game.record.kills[cls]).join("/");
            groups.set(key, (groups.get(key) || []).concat(game));
        }
        return Array.from(groups.values());
    }
    linkGroup(group, used, linked) {
        const same = this.usable.filter((match) => !used.has(match.id) && this.isExact(match, group[0]));
        const named = same.filter((match) => ContestArchiveReader.sidesOf(match).named);
        const pool = named.length >= group.length ? named : same;
        group.forEach((game, index) => {
            const match = pool[index];
            if (pool.length > group.length)
                linked.set(game, this.unlinked(game, "choose"));
            else if (!match)
                linked.set(game, this.unlinked(game, "missing"));
            else {
                used.add(match.id);
                linked.set(game, this.joined(game, named.includes(match) ? "auto" : "guessed", match));
            }
        });
    }
    isExact(match, game) {
        const sides = ContestArchiveReader.sidesOf(match);
        return sides !== null && ContestArchiveReader.samePair(sides, game) && ContestArchiveReader.sameScore(match, sides.classes, game);
    }
    withChoices(link, used) {
        if (link.status === "forfeit")
            return link;
        const ranked = this.usable
            .filter((match) => !used.has(match.id) || match === link.match)
            .map((match) => ({ match, closeness: this.closeness(match, link.played) }))
            .filter((item) => item.closeness > 0)
            .sort((a, b) => b.closeness - a.closeness || b.match.at - a.match.at);
        return Object.assign({}, link, { candidates: ranked.slice(0, ContestGameLinker.CHOICES_MAX).map((item) => item.match) });
    }
    closeness(match, game) {
        if (this.isExact(match, game))
            return 3;
        const sameNumbers = ContestArchiveReader.sameScore(match, [game.blue, game.red], game) || ContestArchiveReader.sameScore(match, [game.red, game.blue], game);
        if (sameNumbers)
            return 2;
        return ContestArchiveReader.samePair(ContestArchiveReader.sidesOf(match), game) ? 1 : 0;
    }
    unlinked(played, status) {
        return { played, status, match: null, sides: null, candidates: [] };
    }
    joined(played, status, match) {
        return { played, status, match, sides: ContestArchiveReader.orientation(match, played), candidates: [] };
    }
}
ContestGameLinker.SKIP = "none";
ContestGameLinker.CHOICES_MAX = 30;
class ContestPlayerTally {
    constructor(links, streaks) {
        this.totals = new Map();
        this.uidOfName = new Map();
        this.eachLine(links, (line, cls) => { if (line.uid)
            this.uidOfName.set(ContestPlayerTally.nameKey(line, cls), line.uid); });
        this.eachLine(links, (line, cls, link, mvp, index) => {
            const found = streaks.streaksOf(link.match.id);
            this.add(line, cls, link, mvp, found ? found[index] || 0 : 0);
        });
    }
    list() {
        return Array.from(this.totals.values());
    }
    static nameKey(line, cls) {
        return cls + "|" + line.name.trim();
    }
    eachLine(links, visit) {
        for (const link of links) {
            if (!link.match || !link.sides)
                continue;
            const mvps = TeamBattleScore.shownMvp(link.match.players, link.match.winner);
            link.match.players.forEach((line, index) => {
                if (!line.ai)
                    visit(line, link.sides[line.team], link, mvps.includes(index), index);
            });
        }
    }
    add(line, cls, link, mvp, streak) {
        const { played, match } = link;
        const nameKey = ContestPlayerTally.nameKey(line, cls);
        const key = line.uid || this.uidOfName.get(nameKey) || nameKey;
        const total = this.totals.get(key) || ContestPlayerTally.blank(key, line.name, cls, played);
        total.games += 1;
        if (match && match.winner === line.team)
            total.wins += 1;
        total.kills += line.kills;
        total.deaths += line.deaths;
        total.assists += line.assists;
        total.dmg += line.dmg;
        total.heal += line.heal;
        total.blocked += line.blocked;
        if (line.taken !== undefined) {
            total.taken += line.taken;
            total.takenGames += 1;
        }
        if (mvp)
            total.mvps += 1;
        if (line.char)
            total.chars.add(line.char);
        total.bestKills = ContestPlayerTally.better(total.bestKills, line.kills, played);
        total.bestDmg = ContestPlayerTally.better(total.bestDmg, line.dmg, played);
        total.bestStreak = ContestPlayerTally.better(total.bestStreak, streak, played);
        this.totals.set(key, total);
    }
    static blank(key, name, cls, at) {
        const none = { value: 0, at };
        return { key, name, cls, games: 0, wins: 0, kills: 0, deaths: 0, assists: 0, dmg: 0, heal: 0, blocked: 0, taken: 0, takenGames: 0, mvps: 0, chars: new Set(), bestKills: none, bestDmg: none, bestStreak: none };
    }
    static better(best, value, at) {
        return value > best.value ? { value, at } : best;
    }
}
class ContestTitle {
    constructor(name) {
        this.name = name;
    }
    eligible(players) {
        return players.filter((player) => this.valueOf(player) > 0);
    }
    rankKeys(player, _tournament) {
        return [this.valueOf(player)];
    }
    static compareKeys(a, b) {
        const index = a.findIndex((key, at) => key !== b[at]);
        return index < 0 ? 0 : b[index] - a[index];
    }
    ruleText() {
        return "";
    }
    rows(players, tournament) {
        const sorted = this.eligible(players)
            .map((player) => ({ player, keys: this.rankKeys(player, tournament) }))
            .sort((a, b) => ContestTitle.compareKeys(a.keys, b.keys) || a.player.cls.localeCompare(b.player.cls) || a.player.name.localeCompare(b.player.name, "ko"));
        const ranked = sorted.map(({ player, keys }) => {
            const rank = 1 + sorted.filter((other) => ContestTitle.compareKeys(other.keys, keys) < 0).length;
            return { rank, mark: rank + "위", top: rank === 1, player, value: this.valueText(player), note: this.noteText(player, tournament) };
        });
        return ranked.filter((row, index) => index < ContestTitle.SHOWN || row.rank === 1);
    }
}
ContestTitle.SHOWN = 5;
class ContestSumTitle extends ContestTitle {
    constructor(name, pick, unit) {
        super(name);
        this.pick = pick;
        this.unit = unit;
    }
    valueOf(player) {
        return this.pick(player);
    }
    valueText(player) {
        return Math.round(this.pick(player)).toLocaleString("ko-KR") + this.unit;
    }
    noteText(player, _tournament) {
        const average = (this.pick(player) / player.games).toLocaleString("ko-KR", { maximumFractionDigits: 1 });
        return player.games + "경기 · 경기당 " + average;
    }
}
class ContestTeamRank {
    static of(player, tournament) {
        const row = ContestStandings.compute(tournament).find((candidate) => candidate.cls === player.cls);
        return row ? row.rank : tournament.classes.length + 1;
    }
}
class ContestMvpTitle extends ContestSumTitle {
    constructor() {
        super("MVP 최다", (player) => player.mvps, "회");
    }
    ruleText() {
        return "횟수가 같으면 경기 수가 적은 선수 → 승률 → 팀 순위";
    }
    rankKeys(player, tournament) {
        return [player.mvps, -player.games, player.wins / player.games, -ContestTeamRank.of(player, tournament)];
    }
    noteText(player, tournament) {
        return player.games + "경기 · 승률 " + Math.round(player.wins * 100 / player.games) + "% · 팀 " + ContestTeamRank.of(player, tournament) + "위";
    }
}
class ContestKda {
    static of(player) {
        return (player.kills + player.assists) / Math.max(1, player.deaths);
    }
}
class ContestClassMvpTitle extends ContestSumTitle {
    constructor() {
        super("반별 최다 MVP", (player) => player.mvps, "회");
    }
    ruleText() {
        return "반마다 한 명 · 횟수가 같으면 KDA가 높은 선수";
    }
    rows(players, tournament) {
        const found = this.eligible(players);
        const classes = Array.from(new Set(found.map((player) => player.cls))).sort((a, b) => a.localeCompare(b, "ko"));
        return classes.flatMap((cls) => super.rows(found.filter((player) => player.cls === cls), tournament)
            .filter((row) => row.top).map((row) => Object.assign(row, { mark: cls, top: false })));
    }
    rankKeys(player) {
        return [player.mvps, ContestKda.of(player)];
    }
    noteText(player) {
        return player.games + "경기 중 · KDA " + ContestKda.of(player).toFixed(2);
    }
}
class ContestRegularTitle extends ContestTitle {
    ruleText() {
        return "가장 많이 뛴 선수의 절반 이상 경기를 뛴 선수만";
    }
    eligible(players) {
        const most = Math.max(0, ...players.map((player) => player.games));
        return players.filter((player) => player.games * 2 >= most && this.measured(player));
    }
    measured(player) {
        return this.valueOf(player) > 0;
    }
}
class ContestAverageTitle extends ContestRegularTitle {
    constructor(name, pick, gamesOf = (player) => player.games) {
        super(name);
        this.pick = pick;
        this.gamesOf = gamesOf;
    }
    valueOf(player) {
        return Math.round(this.pick(player) / Math.max(1, this.gamesOf(player)));
    }
    valueText(player) {
        return this.valueOf(player).toLocaleString("ko-KR");
    }
    noteText(player) {
        return this.gamesOf(player) + "경기 · 합계 " + Math.round(this.pick(player)).toLocaleString("ko-KR");
    }
}
class ContestFewestDeathsTitle extends ContestRegularTitle {
    constructor() {
        super("경기당 최소 데스");
    }
    valueOf(player) {
        return player.deaths / player.games;
    }
    rankKeys(player) {
        return [-this.valueOf(player)];
    }
    measured() {
        return true;
    }
    valueText(player) {
        return this.valueOf(player).toFixed(2) + "데스";
    }
    noteText(player) {
        return player.games + "경기 · 합계 " + player.deaths + "데스";
    }
}
class ContestKdaTitle extends ContestRegularTitle {
    constructor() {
        super("최고 KDA");
    }
    valueOf(player) {
        return ContestKda.of(player);
    }
    valueText(player) {
        return this.valueOf(player).toFixed(2);
    }
    noteText(player) {
        return player.games + "경기 · " + player.kills + "/" + player.deaths + "/" + player.assists;
    }
}
class ContestBestGameTitle extends ContestTitle {
    constructor(name, pick, unit) {
        super(name);
        this.pick = pick;
        this.unit = unit;
    }
    valueOf(player) {
        return this.pick(player).value;
    }
    valueText(player) {
        return Math.round(this.valueOf(player)).toLocaleString("ko-KR") + this.unit;
    }
    noteText(player, tournament) {
        const { at } = this.pick(player);
        return ContestMatchName.of(tournament, at.matchId) + " " + at.game + "경기";
    }
}
class ContestStreakTitle extends ContestBestGameTitle {
    constructor() {
        super("한 경기 최다 연속 킬", (player) => player.bestStreak, "연속");
    }
    ruleText() {
        return "쓰러지지 않고 이어 간 킬 · 다시보기 녹화로 계산";
    }
}
class ContestVersatileTitle extends ContestTitle {
    constructor() {
        super("만능 플레이어");
    }
    ruleText() {
        return "한 판 이상 플레이한 캐릭터 종류";
    }
    valueOf(player) {
        return player.chars.size;
    }
    valueText(player) {
        return player.chars.size + "종";
    }
    noteText(player) {
        return player.games + "경기";
    }
}
class ContestMatchName {
    static of(tournament, id) {
        const match = tournament.matches[id];
        if (match.stage === "league")
            return match.day + "일차 " + match.order + "대전";
        return id === ContestPlayoff.FINAL_ID ? "결승" : "플레이오프 " + match.order + "대전";
    }
}
class ContestTitleBook {
}
ContestTitleBook.TITLES = [
    new ContestSumTitle("최다 킬", (player) => player.kills, "킬"),
    new ContestSumTitle("최다 어시스트", (player) => player.assists, "회"),
    new ContestAverageTitle("경기당 피해량", (player) => player.dmg),
    new ContestMvpTitle(),
    new ContestAverageTitle("경기당 회복량", (player) => player.heal),
    new ContestAverageTitle("경기당 막은 피해", (player) => player.blocked),
    new ContestKdaTitle(),
    new ContestBestGameTitle("한 경기 최다 킬", (player) => player.bestKills, "킬"),
    new ContestClassMvpTitle(),
    new ContestFewestDeathsTitle(),
    new ContestAverageTitle("경기당 받은 피해", (player) => player.taken, (player) => player.takenGames),
    new ContestBestGameTitle("한 경기 최다 피해량", (player) => player.bestDmg, ""),
    new ContestStreakTitle(),
    new ContestVersatileTitle()
];
