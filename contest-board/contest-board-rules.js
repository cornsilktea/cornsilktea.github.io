"use strict";
class ContestRulesConfig {
}
ContestRulesConfig.GAMES_TO_WIN = 3;
ContestRulesConfig.MAX_GAMES = 5;
ContestRulesConfig.TIEBREAK_GAMES = 1;
ContestRulesConfig.FORFEIT_WINNER_KILLS = 10;
ContestRulesConfig.MAX_KILLS = 999;
ContestRulesConfig.CLASSES = ["1반", "2반", "3반", "4반", "5반"];
class ContestGameKeys {
    static keyOf(gameNumber) {
        return "g" + gameNumber;
    }
    static numberOf(key) {
        return Number(key.slice(1));
    }
    static listOf(match) {
        const keys = match.games ? Object.keys(match.games) : [];
        return keys.map((key) => ContestGameKeys.numberOf(key)).filter((n) => n >= 1 && n <= ContestRulesConfig.MAX_GAMES).sort((a, b) => a - b);
    }
}
class ContestSchedule {
    static leagueId(day, order) {
        return "L" + day + "_" + order;
    }
    static leagueMatches() {
        const matches = {};
        for (const [day, order, blue, red] of ContestSchedule.LEAGUE_ROWS) {
            matches[ContestSchedule.leagueId(day, order)] = { stage: "league", day, order, blue, red };
        }
        return matches;
    }
    static sortKey(match) {
        const stageRank = match.stage === "league" ? 0 : match.stage === "tiebreak" ? 1 : 2;
        return stageRank * 1000 + (match.day || 0) * 100 + match.order;
    }
    static orderedIds(tournament) {
        return Object.keys(tournament.matches).sort((a, b) => ContestSchedule.sortKey(tournament.matches[a]) - ContestSchedule.sortKey(tournament.matches[b]));
    }
}
ContestSchedule.LEAGUE_ROWS = [
    [1, 1, "1반", "2반"],
    [1, 2, "3반", "4반"],
    [1, 3, "5반", "1반"],
    [1, 4, "2반", "3반"],
    [1, 5, "4반", "5반"],
    [2, 1, "1반", "3반"],
    [2, 2, "5반", "2반"],
    [2, 3, "4반", "1반"],
    [2, 4, "3반", "5반"],
    [2, 5, "2반", "4반"]
];
class ContestMatchRules {
    static teamsOf(tournament, matchId) {
        const match = tournament.matches[matchId];
        if (!match)
            return { blue: null, red: null };
        if (match.stage !== "playoff")
            return { blue: match.blue || null, red: match.red || null };
        return ContestPlayoff.resolve(tournament)[matchId] || { blue: null, red: null };
    }
    static winsNeeded(match) {
        return match.stage === "tiebreak" ? ContestRulesConfig.TIEBREAK_GAMES : ContestRulesConfig.GAMES_TO_WIN;
    }
    static maxGames(match) {
        return match.stage === "tiebreak" ? ContestRulesConfig.TIEBREAK_GAMES : ContestRulesConfig.MAX_GAMES;
    }
    static stateOf(match, teams) {
        const wins = {};
        if (teams.blue)
            wins[teams.blue] = 0;
        if (teams.red)
            wins[teams.red] = 0;
        const state = { wins, winner: null, done: false, played: 0, nextGame: 1, extraGames: [], countedGames: [] };
        const needed = ContestMatchRules.winsNeeded(match);
        const missing = ContestMatchRules.missingGameOf(match);
        for (const number of ContestGameKeys.listOf(match)) {
            const record = (match.games || {})[ContestGameKeys.keyOf(number)];
            if (state.done) {
                state.extraGames.push(number);
                continue;
            }
            if (!record || wins[record.winner] === undefined)
                continue;
            wins[record.winner] += 1;
            state.played = number;
            state.countedGames.push(number);
            if (!missing && wins[record.winner] >= needed) {
                state.done = true;
                state.winner = record.winner;
            }
        }
        state.nextGame = missing || ContestMatchRules.nextGameOf(match, state);
        return state;
    }
    static missingGameOf(match) {
        const numbers = ContestGameKeys.listOf(match);
        const last = numbers.length ? Math.max(...numbers) : 0;
        for (let number = 1; number < last; number++)
            if (numbers.indexOf(number) < 0)
                return number;
        return null;
    }
    static nextGameOf(match, state) {
        if (state.done)
            return null;
        const next = state.countedGames.length + 1;
        return next <= ContestMatchRules.maxGames(match) ? next : null;
    }
    static sideOfTeam(gameNumber, teams, cls) {
        const firstSideTeam = cls === teams.blue;
        const oddGame = gameNumber % 2 === 1;
        return firstSideTeam === oddGame ? "blue" : "red";
    }
    static isReady(teams) {
        return Boolean(teams.blue && teams.red);
    }
}
class ContestGameEdit {
    static forfeitRecord(loser, winner) {
        const kills = {};
        kills[loser] = 0;
        kills[winner] = ContestRulesConfig.FORFEIT_WINNER_KILLS;
        return { winner, kills, forfeit: loser };
    }
    static recordFromScore(kills) {
        const [first, second] = Object.keys(kills);
        if (!first || !second || kills[first] === kills[second])
            return null;
        return { winner: kills[first] > kills[second] ? first : second, kills };
    }
    static normalKills(value) {
        if (!isFinite(value))
            return 0;
        return Math.max(0, Math.min(ContestRulesConfig.MAX_KILLS, Math.floor(value)));
    }
    static canWrite(match, teams, gameNumber) {
        if (!ContestMatchRules.isReady(teams))
            return false;
        if (gameNumber < 1 || gameNumber > ContestMatchRules.maxGames(match))
            return false;
        const state = ContestMatchRules.stateOf(match, teams);
        const exists = Boolean(match.games && match.games[ContestGameKeys.keyOf(gameNumber)]);
        if (exists)
            return true;
        return state.nextGame === gameNumber;
    }
    static apply(match, teams, gameNumber, record) {
        const games = Object.assign({}, match.games || {});
        games[ContestGameKeys.keyOf(gameNumber)] = record;
        const state = ContestMatchRules.stateOf({ stage: match.stage, order: match.order, games }, teams);
        const removed = state.extraGames.slice();
        for (const number of removed)
            delete games[ContestGameKeys.keyOf(number)];
        return { games, removed };
    }
    static remove(match, gameNumber) {
        const games = Object.assign({}, match.games || {});
        delete games[ContestGameKeys.keyOf(gameNumber)];
        return games;
    }
}
class ContestStandings {
    static compute(tournament) {
        const rows = {};
        for (const cls of tournament.classes)
            rows[cls] = ContestStandings.emptyRow(cls, tournament);
        for (const id of ContestSchedule.orderedIds(tournament)) {
            const match = tournament.matches[id];
            if (match.stage !== "league" || !match.blue || !match.red)
                continue;
            ContestStandings.addMatch(tournament, match, rows);
        }
        const sorted = Object.keys(rows).map((cls) => rows[cls]).sort((a, b) => ContestStandings.compareKey(a, b));
        return ContestStandings.rankWithTiebreaks(tournament, sorted);
    }
    static emptyRow(cls, tournament) {
        return {
            cls, points: 0, wins: 0, losses: 0, gameWins: 0, gameLosses: 0, gameDiff: 0, kills: 0, deaths: 0, killDiff: 0, rank: 0, tied: false,
            disqualified: Boolean(tournament.meta.disqualified && tournament.meta.disqualified[cls])
        };
    }
    static virtualWinner(tournament, match) {
        const out = tournament.meta.disqualified || {};
        const blueOut = Boolean(match.blue && out[match.blue]);
        const redOut = Boolean(match.red && out[match.red]);
        if (blueOut === redOut)
            return null;
        return blueOut ? match.red || null : match.blue || null;
    }
    static addMatch(tournament, match, rows) {
        const blue = match.blue;
        const red = match.red;
        const state = ContestMatchRules.stateOf(match, { blue, red });
        const virtual = state.done ? null : ContestStandings.virtualWinner(tournament, match);
        if (virtual) {
            const loser = virtual === blue ? red : blue;
            ContestStandings.addResult(rows, virtual, loser, ContestRulesConfig.GAMES_TO_WIN, 0, 0, 0);
            return;
        }
        let blueKills = 0;
        let redKills = 0;
        for (const number of state.countedGames) {
            const record = (match.games || {})[ContestGameKeys.keyOf(number)];
            blueKills += ContestGameEdit.normalKills(record.kills[blue] || 0);
            redKills += ContestGameEdit.normalKills(record.kills[red] || 0);
        }
        ContestStandings.addGames(rows, blue, red, state.wins[blue], state.wins[red], blueKills, redKills);
        if (state.done)
            ContestStandings.addMatchResult(rows, state.winner, state.winner === blue ? red : blue);
    }
    static addResult(rows, winner, loser, winnerGames, loserGames, winnerKills, loserKills) {
        ContestStandings.addGames(rows, winner, loser, winnerGames, loserGames, winnerKills, loserKills);
        ContestStandings.addMatchResult(rows, winner, loser);
    }
    static addMatchResult(rows, winner, loser) {
        rows[winner].wins += 1;
        rows[winner].points += 1;
        rows[loser].losses += 1;
    }
    static addGames(rows, a, b, aGames, bGames, aKills, bKills) {
        rows[a].gameWins += aGames;
        rows[a].gameLosses += bGames;
        rows[b].gameWins += bGames;
        rows[b].gameLosses += aGames;
        rows[a].kills += aKills;
        rows[a].deaths += bKills;
        rows[b].kills += bKills;
        rows[b].deaths += aKills;
        for (const cls of [a, b]) {
            rows[cls].gameDiff = rows[cls].gameWins - rows[cls].gameLosses;
            rows[cls].killDiff = rows[cls].kills - rows[cls].deaths;
        }
    }
    static compareKey(a, b) {
        return b.points - a.points || b.gameDiff - a.gameDiff || b.killDiff - a.killDiff || b.kills - a.kills || a.cls.localeCompare(b.cls);
    }
    static sameKey(a, b) {
        return a.points === b.points && a.gameDiff === b.gameDiff && a.killDiff === b.killDiff && a.kills === b.kills;
    }
    static rankWithTiebreaks(tournament, sorted) {
        const result = [];
        let index = 0;
        while (index < sorted.length) {
            let end = index + 1;
            while (end < sorted.length && ContestStandings.sameKey(sorted[index], sorted[end]))
                end += 1;
            result.push(...ContestStandings.orderGroup(tournament, sorted.slice(index, end), index));
            index = end;
        }
        return result;
    }
    static orderGroup(tournament, group, startIndex) {
        if (group.length === 1) {
            group[0].rank = startIndex + 1;
            return group;
        }
        const tiebreakWins = ContestTiebreakPlan.winsAmong(tournament, group.map((row) => row.cls));
        const ordered = group.slice().sort((a, b) => tiebreakWins[b.cls] - tiebreakWins[a.cls] || a.cls.localeCompare(b.cls));
        ordered.forEach((row, offset) => {
            const prev = ordered[offset - 1];
            const sameAsPrev = prev && tiebreakWins[prev.cls] === tiebreakWins[row.cls];
            row.rank = sameAsPrev ? prev.rank : startIndex + offset + 1;
            row.tied = ordered.filter((other) => tiebreakWins[other.cls] === tiebreakWins[row.cls]).length > 1;
        });
        return ordered;
    }
}
class ContestLeagueProgress {
    static total(tournament) {
        return Object.keys(tournament.matches).filter((id) => tournament.matches[id].stage === "league").length;
    }
    static isFinished(tournament, matchId) {
        const match = tournament.matches[matchId];
        const state = ContestMatchRules.stateOf(match, { blue: match.blue || null, red: match.red || null });
        return state.done || Boolean(ContestStandings.virtualWinner(tournament, match));
    }
    static finishedCount(tournament) {
        return Object.keys(tournament.matches).filter((id) => tournament.matches[id].stage === "league" && ContestLeagueProgress.isFinished(tournament, id)).length;
    }
    static allFinished(tournament) {
        return ContestLeagueProgress.finishedCount(tournament) === ContestLeagueProgress.total(tournament);
    }
}
class ContestTiebreakPlan {
    static idOf(a, b) {
        return "T_" + [a, b].sort().join("_");
    }
    static leagueSides(tournament, a, b) {
        for (const id of ContestSchedule.orderedIds(tournament)) {
            const match = tournament.matches[id];
            if (match.stage !== "league" || !match.blue || !match.red)
                continue;
            const pair = [match.blue, match.red];
            if (pair.indexOf(a) >= 0 && pair.indexOf(b) >= 0)
                return { blue: match.red, red: match.blue };
        }
        return { blue: a, red: b };
    }
    static matchFor(tournament, a, b, order) {
        const sides = ContestTiebreakPlan.leagueSides(tournament, a, b);
        return { stage: "tiebreak", order, blue: sides.blue, red: sides.red };
    }
    static unresolvedGroups(rows) {
        const groups = {};
        for (const row of rows) {
            if (!row.tied)
                continue;
            const key = row.rank;
            groups[key] = (groups[key] || []).concat(row.cls);
        }
        return Object.keys(groups).map((key) => groups[Number(key)]).filter((group) => group.length > 1);
    }
    static winsAmong(tournament, classes) {
        const wins = {};
        for (const cls of classes)
            wins[cls] = 0;
        for (const id of Object.keys(tournament.matches)) {
            const match = tournament.matches[id];
            if (match.stage !== "tiebreak" || !match.blue || !match.red)
                continue;
            if (wins[match.blue] === undefined || wins[match.red] === undefined)
                continue;
            const state = ContestMatchRules.stateOf(match, { blue: match.blue, red: match.red });
            if (state.winner)
                wins[state.winner] += 1;
        }
        return wins;
    }
}
class ContestPlayoff {
    static startMatches() {
        const matches = {};
        ContestPlayoff.IDS.forEach((id, index) => {
            matches[id] = { stage: "playoff", order: index + 1 };
        });
        return matches;
    }
    static resolve(tournament) {
        const seeds = tournament.meta.seeds || [];
        const seed = (rank) => seeds[rank - 1] || null;
        const resolved = {};
        resolved.P1 = { blue: seed(4), red: seed(5) };
        resolved.P3 = { blue: seed(2), red: seed(3) };
        resolved.P2 = { blue: seed(1), red: ContestPlayoff.winnerOf(tournament, "P1", resolved.P1) };
        resolved.P4 = { blue: ContestPlayoff.winnerOf(tournament, "P2", resolved.P2), red: ContestPlayoff.winnerOf(tournament, "P3", resolved.P3) };
        return resolved;
    }
    static winnerOf(tournament, id, teams) {
        const match = tournament.matches[id];
        if (!match || !ContestMatchRules.isReady(teams))
            return null;
        return ContestMatchRules.stateOf(match, teams).winner;
    }
    static dependentsOf(id) {
        const table = { P1: ["P2", "P4"], P2: ["P4"], P3: ["P4"], P4: [] };
        return table[id] || [];
    }
    static champion(tournament) {
        const teams = ContestPlayoff.resolve(tournament)[ContestPlayoff.FINAL_ID];
        return ContestPlayoff.winnerOf(tournament, ContestPlayoff.FINAL_ID, teams);
    }
    static clearedGameCount(tournament, changedId, nextGames) {
        const before = ContestPlayoff.resolve(tournament);
        const match = tournament.matches[changedId];
        if (!match)
            return 0;
        const after = Object.assign({}, tournament, {
            matches: Object.assign({}, tournament.matches, { [changedId]: Object.assign({}, match, { games: nextGames }) })
        });
        const winnerBefore = ContestMatchRules.stateOf(match, before[changedId]).winner;
        const winnerAfter = ContestMatchRules.stateOf(after.matches[changedId], ContestPlayoff.resolve(after)[changedId]).winner;
        if (winnerBefore === winnerAfter)
            return 0;
        let count = 0;
        for (const dependent of ContestPlayoff.dependentsOf(changedId)) {
            const target = tournament.matches[dependent];
            if (target && target.games)
                count += Object.keys(target.games).length;
        }
        return count;
    }
}
ContestPlayoff.IDS = ["P1", "P2", "P3", "P4"];
ContestPlayoff.FINAL_ID = "P4";
class ContestNextMatch {
    static idOf(tournament) {
        for (const id of ContestSchedule.orderedIds(tournament)) {
            const match = tournament.matches[id];
            if (match.stage === "league" && ContestLeagueProgress.isFinished(tournament, id))
                continue;
            if (ContestNextMatch.isOpen(tournament, id))
                return id;
        }
        return null;
    }
    static isOpen(tournament, id) {
        const teams = ContestMatchRules.teamsOf(tournament, id);
        if (!ContestMatchRules.isReady(teams))
            return false;
        return !ContestMatchRules.stateOf(tournament.matches[id], teams).done;
    }
}
class ContestStageGate {
    static canClose(tournament) {
        return tournament.meta.stage === "league" && !tournament.meta.leagueClosed && ContestLeagueProgress.allFinished(tournament);
    }
    static tiebreakDone(tournament) {
        return ContestTiebreakPlan.unresolvedGroups(ContestStandings.compute(tournament)).length === 0;
    }
    static canStartPlayoff(tournament) {
        if (tournament.meta.stage !== "league" || !tournament.meta.leagueClosed)
            return false;
        const tiebreaksOpen = Object.keys(tournament.matches).some((id) => tournament.matches[id].stage === "tiebreak" && ContestNextMatch.isOpen(tournament, id));
        return !tiebreaksOpen && ContestStageGate.tiebreakDone(tournament);
    }
    static seedsFrom(tournament) {
        return ContestStandings.compute(tournament).map((row) => row.cls);
    }
    static isFinished(tournament) {
        return tournament.meta.stage === "done" || ContestPlayoff.champion(tournament) !== null;
    }
}
class ContestTournamentFactory {
    static create(title, now) {
        return {
            meta: { title, stage: "league", createdAt: now },
            classes: ContestRulesConfig.CLASSES.slice(),
            matches: ContestSchedule.leagueMatches()
        };
    }
}
