type ContestStage = "league" | "playoff" | "done";
type ContestMatchStage = "league" | "playoff";

interface ContestGameRecord {
  winner: string;
  kills: Record<string, number>;
  forfeit?: string;
}

interface ContestMatchData {
  stage: ContestMatchStage;
  order: number;
  day?: number;
  blue?: string;
  red?: string;
  started?: boolean;
  games?: Record<string, ContestGameRecord>;
}

interface ContestTournamentMeta {
  title: string;
  stage: ContestStage;
  createdAt: number;
  leagueClosed?: boolean;
  seeds?: string[];
  disqualified?: Record<string, boolean>;
}

interface ContestTournament {
  meta: ContestTournamentMeta;
  classes: string[];
  matches: Record<string, ContestMatchData>;
  links?: Record<string, Record<string, string>>;
}

interface ContestMatchState {
  wins: Record<string, number>;
  winner: string | null;
  done: boolean;
  played: number;
  nextGame: number | null;
  extraGames: number[];
  countedGames: number[];
}

interface ContestStandingRow {
  cls: string;
  wins: number;
  losses: number;
  gameWins: number;
  gameLosses: number;
  setDiff: number;
  scoreSum: number;
  concededSum: number;
  scoreDiff: number;
  rank: number;
  tied: boolean;
  disqualified: boolean;
}

interface ContestTeams {
  blue: string | null;
  red: string | null;
}

class ContestRulesConfig {
  static readonly GAMES_TO_WIN = 3;
  static readonly MAX_GAMES = 5;
  static readonly FORFEIT_WINNER_KILLS = 10;
  static readonly MAX_KILLS = 999;
  static readonly CLASSES = ["1반", "2반", "3반", "4반", "5반"];
}

class ContestGameKeys {
  static keyOf(gameNumber: number): string {
    return "g" + gameNumber;
  }

  static numberOf(key: string): number {
    return Number(key.slice(1));
  }

  static listOf(match: ContestMatchData): number[] {
    const keys = match.games ? Object.keys(match.games) : [];
    return keys.map((key) => ContestGameKeys.numberOf(key)).filter((n) => n >= 1 && n <= ContestRulesConfig.MAX_GAMES).sort((a, b) => a - b);
  }
}

class ContestSchedule {
  private static readonly LEAGUE_ROWS: ReadonlyArray<readonly [number, number, string, string]> = [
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

  static leagueId(day: number, order: number): string {
    return "L" + day + "_" + order;
  }

  static leagueMatches(): Record<string, ContestMatchData> {
    const matches: Record<string, ContestMatchData> = {};
    for (const [day, order, blue, red] of ContestSchedule.LEAGUE_ROWS) {
      matches[ContestSchedule.leagueId(day, order)] = { stage: "league", day, order, blue, red };
    }
    return matches;
  }

  static sortKey(match: ContestMatchData): number {
    const stageRank = match.stage === "league" ? 0 : 1;
    return stageRank * 1000 + (match.day || 0) * 100 + match.order;
  }

  static orderedIds(tournament: ContestTournament): string[] {
    return Object.keys(tournament.matches).sort((a, b) => ContestSchedule.sortKey(tournament.matches[a]) - ContestSchedule.sortKey(tournament.matches[b]));
  }
}

class ContestMatchRules {
  static teamsOf(tournament: ContestTournament, matchId: string): ContestTeams {
    const match = tournament.matches[matchId];
    if (!match) return { blue: null, red: null };
    if (match.stage !== "playoff") return { blue: match.blue || null, red: match.red || null };
    return ContestPlayoff.resolve(tournament)[matchId] || { blue: null, red: null };
  }

  static stateOf(match: ContestMatchData, teams: ContestTeams): ContestMatchState {
    const wins: Record<string, number> = {};
    if (teams.blue) wins[teams.blue] = 0;
    if (teams.red) wins[teams.red] = 0;
    const state: ContestMatchState = { wins, winner: null, done: false, played: 0, nextGame: 1, extraGames: [], countedGames: [] };
    const needed = ContestRulesConfig.GAMES_TO_WIN;
    const missing = ContestMatchRules.missingGameOf(match);
    for (const number of ContestGameKeys.listOf(match)) {
      const record = (match.games || {})[ContestGameKeys.keyOf(number)];
      if (state.done) {
        state.extraGames.push(number);
        continue;
      }
      if (!record || wins[record.winner] === undefined) continue;
      wins[record.winner] += 1;
      state.played = number;
      state.countedGames.push(number);
      if (!missing && wins[record.winner] >= needed) {
        state.done = true;
        state.winner = record.winner;
      }
    }
    state.nextGame = missing || ContestMatchRules.nextGameOf(state);
    return state;
  }

  private static missingGameOf(match: ContestMatchData): number | null {
    const numbers = ContestGameKeys.listOf(match);
    const last = numbers.length ? Math.max(...numbers) : 0;
    for (let number = 1; number < last; number++) if (numbers.indexOf(number) < 0) return number;
    return null;
  }

  private static nextGameOf(state: ContestMatchState): number | null {
    if (state.done) return null;
    const next = state.countedGames.length + 1;
    return next <= ContestRulesConfig.MAX_GAMES ? next : null;
  }

  static sideOfTeam(gameNumber: number, teams: ContestTeams, cls: string): "blue" | "red" {
    const firstSideTeam = cls === teams.blue;
    const oddGame = gameNumber % 2 === 1;
    return firstSideTeam === oddGame ? "blue" : "red";
  }

  static isReady(teams: ContestTeams): boolean {
    return Boolean(teams.blue && teams.red);
  }
}

class ContestGameEdit {
  static forfeitRecord(loser: string, winner: string): ContestGameRecord {
    const kills: Record<string, number> = {};
    kills[loser] = 0;
    kills[winner] = ContestRulesConfig.FORFEIT_WINNER_KILLS;
    return { winner, kills, forfeit: loser };
  }

  static recordFromScore(kills: Record<string, number>): ContestGameRecord | null {
    const [first, second] = Object.keys(kills);
    if (!first || !second || kills[first] === kills[second]) return null;
    return { winner: kills[first] > kills[second] ? first : second, kills };
  }

  static normalKills(value: number): number {
    if (!isFinite(value)) return 0;
    return Math.max(0, Math.min(ContestRulesConfig.MAX_KILLS, Math.floor(value)));
  }

  static canWrite(match: ContestMatchData, teams: ContestTeams, gameNumber: number): boolean {
    if (!ContestMatchRules.isReady(teams)) return false;
    if (gameNumber < 1 || gameNumber > ContestRulesConfig.MAX_GAMES) return false;
    const state = ContestMatchRules.stateOf(match, teams);
    const exists = Boolean(match.games && match.games[ContestGameKeys.keyOf(gameNumber)]);
    if (exists) return true;
    return state.nextGame === gameNumber;
  }

  static apply(match: ContestMatchData, teams: ContestTeams, gameNumber: number, record: ContestGameRecord): { games: Record<string, ContestGameRecord>; removed: number[] } {
    const games: Record<string, ContestGameRecord> = Object.assign({}, match.games || {});
    games[ContestGameKeys.keyOf(gameNumber)] = record;
    const state = ContestMatchRules.stateOf({ stage: match.stage, order: match.order, games }, teams);
    const removed = state.extraGames.slice();
    for (const number of removed) delete games[ContestGameKeys.keyOf(number)];
    return { games, removed };
  }

  static remove(match: ContestMatchData, gameNumber: number): Record<string, ContestGameRecord> {
    const games: Record<string, ContestGameRecord> = Object.assign({}, match.games || {});
    delete games[ContestGameKeys.keyOf(gameNumber)];
    return games;
  }
}

class ContestStandings {
  static compute(tournament: ContestTournament): ContestStandingRow[] {
    const rows: Record<string, ContestStandingRow> = {};
    for (const cls of tournament.classes) rows[cls] = ContestStandings.emptyRow(cls, tournament);
    for (const id of ContestSchedule.orderedIds(tournament)) {
      const match = tournament.matches[id];
      if (match.stage !== "league" || !match.blue || !match.red) continue;
      ContestStandings.addMatch(tournament, match, rows);
    }
    const sorted = Object.keys(rows).map((cls) => rows[cls]).sort((a, b) => ContestStandings.compareKey(a, b));
    return ContestStandings.rankWithHeadToHead(tournament, sorted);
  }

  private static emptyRow(cls: string, tournament: ContestTournament): ContestStandingRow {
    return {
      cls, wins: 0, losses: 0, gameWins: 0, gameLosses: 0, setDiff: 0, scoreSum: 0, concededSum: 0, scoreDiff: 0, rank: 0, tied: false,
      disqualified: Boolean(tournament.meta.disqualified && tournament.meta.disqualified[cls])
    };
  }

  static virtualWinner(tournament: ContestTournament, match: ContestMatchData): string | null {
    const out = tournament.meta.disqualified || {};
    const blueOut = Boolean(match.blue && out[match.blue]);
    const redOut = Boolean(match.red && out[match.red]);
    if (blueOut === redOut) return null;
    return blueOut ? match.red || null : match.blue || null;
  }

  private static addMatch(tournament: ContestTournament, match: ContestMatchData, rows: Record<string, ContestStandingRow>): void {
    const blue = match.blue as string;
    const red = match.red as string;
    const state = ContestMatchRules.stateOf(match, { blue, red });
    const virtual = state.done ? null : ContestStandings.virtualWinner(tournament, match);
    if (virtual) {
      const loser = virtual === blue ? red : blue;
      ContestStandings.addResult(rows, virtual, loser, ContestRulesConfig.GAMES_TO_WIN, 0, 0, 0);
      return;
    }
    let blueScore = 0;
    let redScore = 0;
    for (const number of state.countedGames) {
      const record = (match.games || {})[ContestGameKeys.keyOf(number)];
      blueScore += ContestGameEdit.normalKills(record.kills[blue] || 0);
      redScore += ContestGameEdit.normalKills(record.kills[red] || 0);
    }
    ContestStandings.addGames(rows, blue, red, state.wins[blue], state.wins[red], blueScore, redScore);
    if (state.done) ContestStandings.addMatchResult(rows, state.winner as string, state.winner === blue ? red : blue);
  }

  private static addResult(rows: Record<string, ContestStandingRow>, winner: string, loser: string, winnerGames: number, loserGames: number, winnerScore: number, loserScore: number): void {
    ContestStandings.addGames(rows, winner, loser, winnerGames, loserGames, winnerScore, loserScore);
    ContestStandings.addMatchResult(rows, winner, loser);
  }

  private static addMatchResult(rows: Record<string, ContestStandingRow>, winner: string, loser: string): void {
    rows[winner].wins += 1;
    rows[loser].losses += 1;
  }

  private static addGames(rows: Record<string, ContestStandingRow>, a: string, b: string, aGames: number, bGames: number, aScore: number, bScore: number): void {
    rows[a].gameWins += aGames;
    rows[a].gameLosses += bGames;
    rows[b].gameWins += bGames;
    rows[b].gameLosses += aGames;
    rows[a].scoreSum += aScore;
    rows[a].concededSum += bScore;
    rows[b].scoreSum += bScore;
    rows[b].concededSum += aScore;
    for (const cls of [a, b]) {
      rows[cls].setDiff = rows[cls].gameWins - rows[cls].gameLosses;
      rows[cls].scoreDiff = rows[cls].scoreSum - rows[cls].concededSum;
    }
  }

  private static compareKey(a: ContestStandingRow, b: ContestStandingRow): number {
    return b.wins - a.wins || b.setDiff - a.setDiff || b.scoreDiff - a.scoreDiff || b.scoreSum - a.scoreSum || a.cls.localeCompare(b.cls);
  }

  private static sameKey(a: ContestStandingRow, b: ContestStandingRow): boolean {
    return a.wins === b.wins && a.setDiff === b.setDiff && a.scoreDiff === b.scoreDiff && a.scoreSum === b.scoreSum;
  }

  private static rankWithHeadToHead(tournament: ContestTournament, sorted: ContestStandingRow[]): ContestStandingRow[] {
    const result: ContestStandingRow[] = [];
    let index = 0;
    while (index < sorted.length) {
      let end = index + 1;
      while (end < sorted.length && ContestStandings.sameKey(sorted[index], sorted[end])) end += 1;
      result.push(...ContestStandings.orderGroup(tournament, sorted.slice(index, end), index));
      index = end;
    }
    return result;
  }

  private static orderGroup(tournament: ContestTournament, group: ContestStandingRow[], startIndex: number): ContestStandingRow[] {
    const ordered: ContestStandingRow[] = [];
    for (const level of ContestHeadToHead.levels(tournament, group.map((row) => row.cls))) {
      const rank = startIndex + ordered.length + 1;
      for (const row of group.filter((candidate) => level.indexOf(candidate.cls) >= 0)) {
        row.rank = rank;
        row.tied = level.length > 1;
        ordered.push(row);
      }
    }
    return ordered;
  }
}

class ContestLeagueProgress {
  static total(tournament: ContestTournament): number {
    return Object.keys(tournament.matches).filter((id) => tournament.matches[id].stage === "league").length;
  }

  static isFinished(tournament: ContestTournament, matchId: string): boolean {
    const match = tournament.matches[matchId];
    const state = ContestMatchRules.stateOf(match, { blue: match.blue || null, red: match.red || null });
    return state.done || Boolean(ContestStandings.virtualWinner(tournament, match));
  }

  static finishedCount(tournament: ContestTournament): number {
    return Object.keys(tournament.matches).filter((id) => tournament.matches[id].stage === "league" && ContestLeagueProgress.isFinished(tournament, id)).length;
  }

  static allFinished(tournament: ContestTournament): boolean {
    return ContestLeagueProgress.finishedCount(tournament) === ContestLeagueProgress.total(tournament);
  }
}

class ContestHeadToHead {
  static levels(tournament: ContestTournament, classes: string[]): string[][] {
    const wins = ContestHeadToHead.winsAmong(tournament, classes);
    const counts = Array.from(new Set(classes.map((cls) => wins[cls]))).sort((a, b) => b - a);
    if (counts.length <= 1) return [classes];
    return counts.reduce<string[][]>((levels, count) => levels.concat(ContestHeadToHead.levels(tournament, classes.filter((cls) => wins[cls] === count))), []);
  }

  private static winsAmong(tournament: ContestTournament, classes: string[]): Record<string, number> {
    const wins: Record<string, number> = {};
    for (const cls of classes) wins[cls] = 0;
    for (const match of Object.keys(tournament.matches).map((id) => tournament.matches[id])) {
      if (match.stage !== "league" || !match.blue || !match.red) continue;
      if (wins[match.blue] === undefined || wins[match.red] === undefined) continue;
      const winner = ContestMatchRules.stateOf(match, { blue: match.blue, red: match.red }).winner || ContestStandings.virtualWinner(tournament, match);
      if (winner) wins[winner] += 1;
    }
    return wins;
  }
}

class ContestRankDraw {
  static tiedGroups(rows: ContestStandingRow[]): string[][] {
    const groups: Record<number, string[]> = {};
    for (const row of rows) if (row.tied) groups[row.rank] = (groups[row.rank] || []).concat(row.cls);
    return Object.keys(groups).map((rank) => groups[Number(rank)]);
  }

  static order(rows: ContestStandingRow[], random: () => number): string[] {
    const lots: Record<string, number> = {};
    for (const row of rows) lots[row.cls] = random();
    return rows.slice().sort((a, b) => a.rank - b.rank || lots[a.cls] - lots[b.cls]).map((row) => row.cls);
  }
}

class ContestPlayoff {
  static readonly IDS = ["P1", "P2", "P3", "P4"];
  static readonly FINAL_ID = "P4";

  static startMatches(): Record<string, ContestMatchData> {
    const matches: Record<string, ContestMatchData> = {};
    ContestPlayoff.IDS.forEach((id, index) => {
      matches[id] = { stage: "playoff", order: index + 1 };
    });
    return matches;
  }

  static resolve(tournament: ContestTournament): Record<string, ContestTeams> {
    const seeds = tournament.meta.seeds || [];
    const seed = (rank: number): string | null => seeds[rank - 1] || null;
    const resolved: Record<string, ContestTeams> = {};
    resolved.P1 = { blue: seed(4), red: seed(5) };
    resolved.P3 = { blue: seed(2), red: seed(3) };
    resolved.P2 = { blue: seed(1), red: ContestPlayoff.winnerOf(tournament, "P1", resolved.P1) };
    resolved.P4 = { blue: ContestPlayoff.winnerOf(tournament, "P2", resolved.P2), red: ContestPlayoff.winnerOf(tournament, "P3", resolved.P3) };
    return resolved;
  }

  private static winnerOf(tournament: ContestTournament, id: string, teams: ContestTeams): string | null {
    const match = tournament.matches[id];
    if (!match || !ContestMatchRules.isReady(teams)) return null;
    return ContestMatchRules.stateOf(match, teams).winner;
  }

  static dependentsOf(id: string): string[] {
    const table: Record<string, string[]> = { P1: ["P2", "P4"], P2: ["P4"], P3: ["P4"], P4: [] };
    return table[id] || [];
  }

  static champion(tournament: ContestTournament): string | null {
    const teams = ContestPlayoff.resolve(tournament)[ContestPlayoff.FINAL_ID];
    return ContestPlayoff.winnerOf(tournament, ContestPlayoff.FINAL_ID, teams);
  }

  static clearedGameCount(tournament: ContestTournament, changedId: string, nextGames: Record<string, ContestGameRecord>): number {
    const before = ContestPlayoff.resolve(tournament);
    const match = tournament.matches[changedId];
    if (!match) return 0;
    const after = Object.assign({}, tournament, {
      matches: Object.assign({}, tournament.matches, { [changedId]: Object.assign({}, match, { games: nextGames }) })
    });
    const winnerBefore = ContestMatchRules.stateOf(match, before[changedId]).winner;
    const winnerAfter = ContestMatchRules.stateOf(after.matches[changedId], ContestPlayoff.resolve(after)[changedId]).winner;
    if (winnerBefore === winnerAfter) return 0;
    let count = 0;
    for (const dependent of ContestPlayoff.dependentsOf(changedId)) {
      const target = tournament.matches[dependent];
      if (target && target.games) count += Object.keys(target.games).length;
    }
    return count;
  }
}

class ContestNextMatch {
  static idOf(tournament: ContestTournament): string | null {
    for (const id of ContestSchedule.orderedIds(tournament)) {
      const match = tournament.matches[id];
      if (match.stage === "league" && ContestLeagueProgress.isFinished(tournament, id)) continue;
      if (ContestNextMatch.isOpen(tournament, id)) return id;
    }
    return null;
  }

  static isOpen(tournament: ContestTournament, id: string): boolean {
    const teams = ContestMatchRules.teamsOf(tournament, id);
    if (!ContestMatchRules.isReady(teams)) return false;
    return !ContestMatchRules.stateOf(tournament.matches[id], teams).done;
  }
}

class ContestStageGate {
  static canClose(tournament: ContestTournament): boolean {
    return tournament.meta.stage === "league" && !tournament.meta.leagueClosed && ContestLeagueProgress.allFinished(tournament);
  }

  static isLeagueOver(tournament: ContestTournament): boolean {
    return ContestStageGate.canClose(tournament) || ContestStageGate.canStartPlayoff(tournament);
  }

  static canStartPlayoff(tournament: ContestTournament): boolean {
    return tournament.meta.stage === "league" && Boolean(tournament.meta.leagueClosed);
  }

  static seedsFrom(tournament: ContestTournament, random: () => number = Math.random): string[] {
    return ContestRankDraw.order(ContestStandings.compute(tournament), random);
  }

  static isFinished(tournament: ContestTournament): boolean {
    return tournament.meta.stage === "done" || ContestPlayoff.champion(tournament) !== null;
  }
}

class ContestTournamentFactory {
  static create(title: string, now: number): ContestTournament {
    return {
      meta: { title, stage: "league", createdAt: now },
      classes: ContestRulesConfig.CLASSES.slice(),
      matches: ContestSchedule.leagueMatches()
    };
  }
}
