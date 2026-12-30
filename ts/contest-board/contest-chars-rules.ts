interface ContestBanSource {
  bansOf(matchId: string): string[] | null;
}

class ContestBanList {
  static of(file: ReplayFile): string[] {
    const first = (file.init as unknown as { bans?: unknown }).bans;
    const later = file.ev.filter(([, path, value]) => path === "bans" && value !== null).map(([, , value]) => value as unknown);
    const bans = later.length ? later[later.length - 1] : first;
    return AccountShape.list(bans).map((id) => String(id || "")).filter((id) => TeamBattleRoleBook.ROLES.some((role) => role.id === id));
  }
}

class ContestAverage {
  private sum = 0;
  private count = 0;

  add(value: number | undefined): void {
    if (value === undefined || !Number.isFinite(value)) return;
    this.sum += value;
    this.count += 1;
  }

  value(): number | null {
    return this.count ? this.sum / this.count : null;
  }
}

class ContestCharRow {
  picks = 0;
  wins = 0;
  bans = 0;
  banKnownPicks = 0;
  kills = 0;
  deaths = 0;
  assists = 0;
  skill = 0;
  skillBase = 0;
  readonly dmg = new ContestAverage();
  readonly heal = new ContestAverage();
  readonly blocked = new ContestAverage();
  readonly taken = new ContestAverage();
  readonly stun = new ContestAverage();
  readonly slow = new ContestAverage();
  readonly mvp = new ContestAverage();

  constructor(readonly role: TeamBattleRole) {}

  add(line: AccountPlayerLine, won: boolean, bansKnown: boolean): void {
    this.picks += 1;
    if (won) this.wins += 1;
    if (bansKnown) this.banKnownPicks += 1;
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
  readonly games: number;
  readonly banGames: number;
  readonly blueWins: number;
  readonly redWins: number;
  outsidePicks = 0;
  outsideBans = 0;
  private readonly byRole = new Map<string, ContestCharRow>();

  constructor(matches: TeamBattleArchivedMatch[], bans: ContestBanSource, readonly patch: ContestPatch) {
    patch.roles().forEach((role) => this.byRole.set(role.id, new ContestCharRow(role)));
    this.games = matches.length;
    this.banGames = matches.filter((match) => bans.bansOf(match.id)).length;
    this.blueWins = matches.filter((match) => match.winner === 0).length;
    this.redWins = matches.filter((match) => match.winner === 1).length;
    matches.forEach((match) => this.addMatch(match, bans.bansOf(match.id)));
  }

  rows(): ContestCharRow[] {
    return Array.from(this.byRole.values());
  }

  private addMatch(match: TeamBattleArchivedMatch, bans: string[] | null): void {
    for (const line of match.players) {
      const row = this.byRole.get(line.char);
      if (row) row.add(line, line.team === match.winner, bans !== null);
      else this.outsidePicks += 1;
    }
    for (const id of bans || []) {
      const row = this.byRole.get(id);
      if (row) row.bans += 1;
      else this.outsideBans += 1;
    }
  }
}
