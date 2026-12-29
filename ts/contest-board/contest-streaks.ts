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

class ContestStreakShelf {
  private static readonly KEY = "contest_streaks_v1";
  private readonly saved: Record<string, number[]>;

  constructor() {
    this.saved = ContestStreakShelf.read();
  }

  get(matchId: string): number[] | null {
    return this.saved[matchId] || null;
  }

  put(matchId: string, streaks: number[]): void {
    this.saved[matchId] = streaks;
    try {
      localStorage.setItem(ContestStreakShelf.KEY, JSON.stringify(this.saved));
    } catch (error) {
      return;
    }
  }

  private static read(): Record<string, number[]> {
    try {
      const raw = JSON.parse(localStorage.getItem(ContestStreakShelf.KEY) || "{}") as Record<string, number[]> | null;
      return raw && typeof raw === "object" ? raw : {};
    } catch (error) {
      return {};
    }
  }
}

class ContestStreakLoader implements ContestStreakSource {
  private static readonly PARALLEL = 4;
  private readonly shelf = new ContestStreakShelf();
  private readonly failed = new Set<string>();
  private total = 0;
  private done = 0;
  private busy = false;

  constructor(private readonly replays: () => ReplayStore | null, private readonly changed: () => void) {}

  streaksOf(matchId: string): number[] | null {
    return this.shelf.get(matchId);
  }

  async load(matches: TeamBattleArchivedMatch[]): Promise<void> {
    if (this.busy) return;
    const waiting = this.waiting(matches);
    this.failed.clear();
    this.busy = true;
    this.total = waiting.length;
    this.done = 0;
    this.changed();
    const work = async (): Promise<void> => {
      for (let match = waiting.shift(); match; match = waiting.shift()) {
        await this.readOne(match);
        this.done += 1;
        this.changed();
      }
    };
    await Promise.all(Array.from({ length: ContestStreakLoader.PARALLEL }, () => work()));
    this.busy = false;
    this.changed();
  }

  private waiting(matches: TeamBattleArchivedMatch[]): TeamBattleArchivedMatch[] {
    return matches.filter((match) => match.replay && !this.shelf.get(match.id));
  }

  private async readOne(match: TeamBattleArchivedMatch): Promise<void> {
    try {
      const store = this.replays();
      const packed = store ? await store.download(match.id) : null;
      const decoded = packed ? await ReplayFormat.decode(packed) : null;
      const streaks = decoded && decoded.kind === "ok" ? ContestStreakCounter.of(decoded.file, match.players) : null;
      if (streaks) this.shelf.put(match.id, streaks);
      else this.failed.add(match.id);
    } catch (error) {
      this.failed.add(match.id);
    }
  }

  footHtml(matches: TeamBattleArchivedMatch[]): string {
    if (!matches.length) return "";
    if (this.busy) return '<p class="cb-hint" role="status">녹화 읽는 중… ' + this.done + " / " + this.total + "경기</p>";
    const waiting = this.waiting(matches).length;
    const missing = matches.filter((match) => !match.replay && !this.shelf.get(match.id)).length;
    const failed = matches.filter((match) => this.failed.has(match.id)).length;
    const counted = matches.length - waiting - missing;
    const parts = [matches.length + "경기 중 " + counted + "경기 계산"];
    if (missing) parts.push("녹화 없음 " + missing + "경기");
    if (failed) parts.push("읽지 못함 " + failed + "경기");
    const button = waiting ? '<button class="cb-btn cb-small" data-act="streaks">' + (failed ? "다시 읽기" : "녹화 읽고 계산하기") + " (" + waiting + "경기)</button>" : "";
    return '<div class="cb-titlefoot"><small>' + parts.join(" · ") + "</small>" + button + "</div>";
  }
}
