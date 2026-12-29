type ContestLinkStatus = "auto" | "guessed" | "picked" | "choose" | "missing" | "skipped" | "forfeit";

interface ContestPlayedGame {
  matchId: string;
  game: number;
  blue: string;
  red: string;
  record: ContestGameRecord;
}

interface ContestArchiveSides {
  classes: [string, string];
  named: boolean;
}

interface ContestLinkedGame {
  played: ContestPlayedGame;
  status: ContestLinkStatus;
  match: TeamBattleArchivedMatch | null;
  sides: [string, string] | null;
  candidates: TeamBattleArchivedMatch[];
}

interface ContestPlayerTotal {
  key: string;
  name: string;
  cls: string;
  games: number;
  kills: number;
  deaths: number;
  assists: number;
  dmg: number;
  heal: number;
  blocked: number;
  mvps: number;
  bestKills: number;
  bestKillsAt: ContestPlayedGame | null;
}

interface ContestTitleRow {
  rank: number;
  player: ContestPlayerTotal;
  value: string;
  note: string;
}

class ContestPlayedGames {
  static listOf(tournament: ContestTournament): ContestPlayedGame[] {
    const list: ContestPlayedGame[] = [];
    for (const matchId of ContestSchedule.orderedIds(tournament)) {
      const match = tournament.matches[matchId];
      const teams = ContestMatchRules.teamsOf(tournament, matchId);
      if (!teams.blue || !teams.red) continue;
      for (const game of ContestMatchRules.stateOf(match, teams).countedGames) {
        const record = (match.games as Record<string, ContestGameRecord>)[ContestGameKeys.keyOf(game)];
        const firstIsBlue = ContestMatchRules.sideOfTeam(game, teams, teams.blue) === "blue";
        list.push({ matchId, game, blue: firstIsBlue ? teams.blue : teams.red, red: firstIsBlue ? teams.red : teams.blue, record });
      }
    }
    return list;
  }
}

class ContestArchiveReader {
  static sidesOf(match: TeamBattleArchivedMatch): ContestArchiveSides | null {
    const names = match.teamNames;
    const named: [string, string] | null = names && names.blue !== "기본" && names.red !== "기본" ? [names.blue, names.red] : null;
    const blue = ContestArchiveReader.classOfTeam(match, 0);
    const red = ContestArchiveReader.classOfTeam(match, 1);
    if (!blue || !red || blue === red) return named ? { classes: named, named: true } : null;
    const agrees = named !== null && named[0] === blue && named[1] === red;
    return { classes: [blue, red], named: agrees };
  }

  private static classOfTeam(match: TeamBattleArchivedMatch, team: number): string | null {
    const humans = match.players.filter((line) => line.team === team && !line.ai);
    const known = humans.map((line) => String(line.cls || "")).filter((cls) => /^\d-\d+$/.test(cls));
    if (!known.length || known.length * 2 < humans.length || known.some((cls) => cls !== known[0])) return null;
    return known[0].split("-")[1] + "반";
  }

  static samePair(sides: ContestArchiveSides | null, played: ContestPlayedGame): boolean {
    return sides !== null && sides.classes.includes(played.blue) && sides.classes.includes(played.red);
  }

  static sameScore(match: TeamBattleArchivedMatch, classes: [string, string], played: ContestPlayedGame): boolean {
    return match.score[0] === played.record.kills[classes[0]] && match.score[1] === played.record.kills[classes[1]];
  }

  static orientation(match: TeamBattleArchivedMatch, played: ContestPlayedGame): [string, string] {
    const sides = ContestArchiveReader.sidesOf(match);
    if (sides && ContestArchiveReader.samePair(sides, played)) return sides.classes;
    const expected: [string, string] = [played.blue, played.red];
    const swapped: [string, string] = [played.red, played.blue];
    return !ContestArchiveReader.sameScore(match, expected, played) && ContestArchiveReader.sameScore(match, swapped, played) ? swapped : expected;
  }

  static isContestLike(match: TeamBattleArchivedMatch): boolean {
    return match.mode === "cup" && !match.withAi && match.winner >= 0;
  }
}

class ContestGameLinker {
  static readonly SKIP = "none";
  private static readonly CHOICES_MAX = 30;
  private readonly usable: TeamBattleArchivedMatch[];
  private readonly byId = new Map<string, TeamBattleArchivedMatch>();

  constructor(archive: TeamBattleArchivedMatch[]) {
    for (const match of archive) this.byId.set(match.id, match);
    this.usable = archive.filter((match) => ContestArchiveReader.isContestLike(match)).sort((a, b) => a.at - b.at);
  }

  link(tournament: ContestTournament): ContestLinkedGame[] {
    const played = ContestPlayedGames.listOf(tournament);
    const picks = tournament.links || {};
    const used = new Set<string>();
    const linked = new Map<ContestPlayedGame, ContestLinkedGame>();
    for (const game of played) {
      const pick = (picks[game.matchId] || {})[ContestGameKeys.keyOf(game.game)];
      const match = pick ? this.byId.get(pick) || null : null;
      if (game.record.forfeit) linked.set(game, this.unlinked(game, "forfeit"));
      else if (pick === ContestGameLinker.SKIP) linked.set(game, this.unlinked(game, "skipped"));
      else if (match && !used.has(match.id)) {
        used.add(match.id);
        linked.set(game, this.joined(game, "picked", match));
      }
    }
    for (const group of this.groupsOf(played.filter((game) => !linked.has(game)))) this.linkGroup(group, used, linked);
    return played.map((game) => this.withChoices(linked.get(game) as ContestLinkedGame, used));
  }

  private groupsOf(games: ContestPlayedGame[]): ContestPlayedGame[][] {
    const groups = new Map<string, ContestPlayedGame[]>();
    for (const game of games) {
      const key = [game.blue, game.red].sort().map((cls) => cls + ":" + game.record.kills[cls]).join("/");
      groups.set(key, (groups.get(key) || []).concat(game));
    }
    return Array.from(groups.values());
  }

  private linkGroup(group: ContestPlayedGame[], used: Set<string>, linked: Map<ContestPlayedGame, ContestLinkedGame>): void {
    const same = this.usable.filter((match) => !used.has(match.id) && this.isExact(match, group[0]));
    const named = same.filter((match) => (ContestArchiveReader.sidesOf(match) as ContestArchiveSides).named);
    const pool = named.length >= group.length ? named : same;
    group.forEach((game, index) => {
      const match = pool[index];
      if (pool.length > group.length) linked.set(game, this.unlinked(game, "choose"));
      else if (!match) linked.set(game, this.unlinked(game, "missing"));
      else {
        used.add(match.id);
        linked.set(game, this.joined(game, named.includes(match) ? "auto" : "guessed", match));
      }
    });
  }

  private isExact(match: TeamBattleArchivedMatch, game: ContestPlayedGame): boolean {
    const sides = ContestArchiveReader.sidesOf(match);
    return sides !== null && ContestArchiveReader.samePair(sides, game) && ContestArchiveReader.sameScore(match, sides.classes, game);
  }

  private withChoices(link: ContestLinkedGame, used: Set<string>): ContestLinkedGame {
    if (link.status === "forfeit") return link;
    const ranked = this.usable
      .filter((match) => !used.has(match.id) || match === link.match)
      .map((match) => ({ match, closeness: this.closeness(match, link.played) }))
      .filter((item) => item.closeness > 0)
      .sort((a, b) => b.closeness - a.closeness || b.match.at - a.match.at);
    return Object.assign({}, link, { candidates: ranked.slice(0, ContestGameLinker.CHOICES_MAX).map((item) => item.match) });
  }

  private closeness(match: TeamBattleArchivedMatch, game: ContestPlayedGame): number {
    if (this.isExact(match, game)) return 3;
    const sameNumbers = ContestArchiveReader.sameScore(match, [game.blue, game.red], game) || ContestArchiveReader.sameScore(match, [game.red, game.blue], game);
    if (sameNumbers) return 2;
    return ContestArchiveReader.samePair(ContestArchiveReader.sidesOf(match), game) ? 1 : 0;
  }

  private unlinked(played: ContestPlayedGame, status: ContestLinkStatus): ContestLinkedGame {
    return { played, status, match: null, sides: null, candidates: [] };
  }

  private joined(played: ContestPlayedGame, status: ContestLinkStatus, match: TeamBattleArchivedMatch): ContestLinkedGame {
    return { played, status, match, sides: ContestArchiveReader.orientation(match, played), candidates: [] };
  }
}

class ContestPlayerTally {
  private readonly totals = new Map<string, ContestPlayerTotal>();
  private readonly uidOfName = new Map<string, string>();

  constructor(links: ContestLinkedGame[]) {
    this.eachLine(links, (line, cls) => { if (line.uid) this.uidOfName.set(ContestPlayerTally.nameKey(line, cls), line.uid); });
    this.eachLine(links, (line, cls, link, mvp) => this.add(line, cls, link.played, mvp));
  }

  list(): ContestPlayerTotal[] {
    return Array.from(this.totals.values());
  }

  private static nameKey(line: AccountPlayerLine, cls: string): string {
    return cls + "|" + line.name.trim();
  }

  private eachLine(links: ContestLinkedGame[], visit: (line: AccountPlayerLine, cls: string, link: ContestLinkedGame, mvp: boolean) => void): void {
    for (const link of links) {
      if (!link.match || !link.sides) continue;
      const mvps = TeamBattleScore.shownMvp(link.match.players, link.match.winner);
      link.match.players.forEach((line, index) => {
        if (!line.ai) visit(line, (link.sides as [string, string])[line.team], link, mvps.includes(index));
      });
    }
  }

  private add(line: AccountPlayerLine, cls: string, played: ContestPlayedGame, mvp: boolean): void {
    const nameKey = ContestPlayerTally.nameKey(line, cls);
    const key = line.uid || this.uidOfName.get(nameKey) || nameKey;
    const total = this.totals.get(key) || { key, name: line.name, cls, games: 0, kills: 0, deaths: 0, assists: 0, dmg: 0, heal: 0, blocked: 0, mvps: 0, bestKills: 0, bestKillsAt: null };
    total.games += 1;
    total.kills += line.kills;
    total.deaths += line.deaths;
    total.assists += line.assists;
    total.dmg += line.dmg;
    total.heal += line.heal;
    total.blocked += line.blocked;
    if (mvp) total.mvps += 1;
    if (line.kills > total.bestKills) {
      total.bestKills = line.kills;
      total.bestKillsAt = played;
    }
    this.totals.set(key, total);
  }
}

abstract class ContestTitle {
  private static readonly SHOWN = 5;

  constructor(readonly name: string) {}

  protected abstract valueOf(player: ContestPlayerTotal): number;
  protected abstract valueText(player: ContestPlayerTotal): string;
  protected abstract noteText(player: ContestPlayerTotal, tournament: ContestTournament): string;

  protected eligible(players: ContestPlayerTotal[]): ContestPlayerTotal[] {
    return players;
  }

  ruleText(): string {
    return "";
  }

  rows(players: ContestPlayerTotal[], tournament: ContestTournament): ContestTitleRow[] {
    const sorted = this.eligible(players).filter((player) => this.valueOf(player) > 0)
      .sort((a, b) => this.valueOf(b) - this.valueOf(a) || a.cls.localeCompare(b.cls) || a.name.localeCompare(b.name, "ko"));
    const ranked = sorted.map((player) => ({
      rank: 1 + sorted.filter((other) => this.valueOf(other) > this.valueOf(player)).length,
      player,
      value: this.valueText(player),
      note: this.noteText(player, tournament)
    }));
    return ranked.filter((row, index) => index < ContestTitle.SHOWN || row.rank === 1);
  }
}

class ContestSumTitle extends ContestTitle {
  constructor(name: string, private readonly pick: (player: ContestPlayerTotal) => number, private readonly unit: string) {
    super(name);
  }

  protected valueOf(player: ContestPlayerTotal): number {
    return this.pick(player);
  }

  protected valueText(player: ContestPlayerTotal): string {
    return Math.round(this.pick(player)).toLocaleString("ko-KR") + this.unit;
  }

  protected noteText(player: ContestPlayerTotal): string {
    const average = (this.pick(player) / player.games).toLocaleString("ko-KR", { maximumFractionDigits: 1 });
    return player.games + "경기 · 경기당 " + average;
  }
}

class ContestMvpTitle extends ContestSumTitle {
  constructor() {
    super("MVP 최다", (player) => player.mvps, "회");
  }

  protected noteText(player: ContestPlayerTotal): string {
    return player.games + "경기 중";
  }
}

abstract class ContestRegularTitle extends ContestTitle {
  ruleText(): string {
    return "가장 많이 뛴 선수의 절반 이상 경기를 뛴 선수만";
  }

  protected eligible(players: ContestPlayerTotal[]): ContestPlayerTotal[] {
    const most = Math.max(0, ...players.map((player) => player.games));
    return players.filter((player) => player.games * 2 >= most);
  }
}

class ContestAverageTitle extends ContestRegularTitle {
  constructor(name: string, private readonly pick: (player: ContestPlayerTotal) => number) {
    super(name);
  }

  protected valueOf(player: ContestPlayerTotal): number {
    return Math.round(this.pick(player) / player.games);
  }

  protected valueText(player: ContestPlayerTotal): string {
    return this.valueOf(player).toLocaleString("ko-KR");
  }

  protected noteText(player: ContestPlayerTotal): string {
    return player.games + "경기 · 합계 " + Math.round(this.pick(player)).toLocaleString("ko-KR");
  }
}

class ContestKdaTitle extends ContestRegularTitle {
  constructor() {
    super("최고 KDA");
  }

  protected valueOf(player: ContestPlayerTotal): number {
    return (player.kills + player.assists) / Math.max(1, player.deaths);
  }

  protected valueText(player: ContestPlayerTotal): string {
    return this.valueOf(player).toFixed(2);
  }

  protected noteText(player: ContestPlayerTotal): string {
    return player.games + "경기 · " + player.kills + "/" + player.deaths + "/" + player.assists;
  }
}

class ContestBestGameTitle extends ContestTitle {
  constructor() {
    super("한 경기 최다 킬");
  }

  protected valueOf(player: ContestPlayerTotal): number {
    return player.bestKills;
  }

  protected valueText(player: ContestPlayerTotal): string {
    return player.bestKills + "킬";
  }

  protected noteText(player: ContestPlayerTotal, tournament: ContestTournament): string {
    const at = player.bestKillsAt as ContestPlayedGame;
    return ContestMatchName.of(tournament, at.matchId) + " " + at.game + "경기";
  }
}

class ContestMatchName {
  static of(tournament: ContestTournament, id: string): string {
    const match = tournament.matches[id];
    if (match.stage === "league") return match.day + "일차 " + match.order + "대전";
    return id === ContestPlayoff.FINAL_ID ? "결승" : "플레이오프 " + match.order + "대전";
  }
}

class ContestTitleBook {
  static readonly TITLES: readonly ContestTitle[] = [
    new ContestSumTitle("최다 킬", (player) => player.kills, "킬"),
    new ContestSumTitle("최다 어시스트", (player) => player.assists, "회"),
    new ContestAverageTitle("경기당 피해량", (player) => player.dmg),
    new ContestMvpTitle(),
    new ContestAverageTitle("경기당 회복량", (player) => player.heal),
    new ContestAverageTitle("경기당 막은 피해", (player) => player.blocked),
    new ContestKdaTitle(),
    new ContestBestGameTitle()
  ];
}
