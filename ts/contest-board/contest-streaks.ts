class ContestStreakCounter {
  static of(file: ReplayFile, players: AccountPlayerLine[]): number[] | null {
    const marks = ReplayTimeline.marks(file);
    const seats = ContestStreakCounter.seatsOf(file);
    const seatIds = players.map((line) => ContestStreakCounter.seatOf(seats, line));
    const kills = players.reduce((sum, line) => sum + line.kills, 0);
    if ((!marks.length && kills > 0) || players.some((line, index) => line.kills > 0 && !seatIds[index])) return null;
    const running = new Map<string, number>();
    const best = new Map<string, number>();
    for (const mark of marks) {
      running.set(mark.victim, 0);
      const killer = seats.get(mark.killer), victim = seats.get(mark.victim);
      if (!killer || !victim || killer.team === victim.team) continue;
      const streak = (running.get(mark.killer) || 0) + 1;
      running.set(mark.killer, streak);
      best.set(mark.killer, Math.max(streak, best.get(mark.killer) || 0));
    }
    return seatIds.map((id) => best.get(id) || 0);
  }

  private static seatsOf(file: ReplayFile): Map<string, ReplaySeat> {
    const seats = new Map<string, ReplaySeat>();
    const first = ((file.init as unknown as { players?: Record<string, ReplaySeat> }).players) || {};
    Object.keys(first).forEach((id) => seats.set(id, first[id]));
    for (const [, path, value] of file.ev) {
      const parts = path.split("/");
      if (parts[0] === "players" && parts.length === 2 && value && typeof value === "object") seats.set(parts[1], value as unknown as ReplaySeat);
    }
    return seats;
  }

  private static seatOf(seats: Map<string, ReplaySeat>, line: AccountPlayerLine): string {
    const mates = Array.from(seats.keys()).filter((id) => (seats.get(id) as ReplaySeat).team === ReplayUploaderChoice.TEAMS[line.team]);
    const sameAccount = mates.find((id) => !!line.uid && ((seats.get(id) as ReplaySeat).acct || {}).u === line.uid);
    return sameAccount || mates.find((id) => String((seats.get(id) as ReplaySeat).nickname || "").trim() === line.name.trim()) || "";
  }
}

class ContestStreakLoader extends ContestReplayReader<number[]> implements ContestStreakSource {
  constructor(replays: () => ReplayStore | null, changed: () => void) {
    super("contest_streaks_v1", "streaks", "녹화 읽고 계산하기", replays, changed);
  }

  streaksOf(matchId: string): number[] | null {
    return this.savedOf(matchId);
  }

  protected measure(file: ReplayFile, match: TeamBattleArchivedMatch): number[] | null {
    return ContestStreakCounter.of(file, match.players);
  }
}
