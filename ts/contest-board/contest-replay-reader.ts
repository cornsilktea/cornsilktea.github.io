class ContestReplayShelf<T> {
  private readonly saved: Record<string, T>;

  constructor(private readonly key: string) {
    this.saved = this.read();
  }

  get(matchId: string): T | null {
    return this.saved[matchId] || null;
  }

  put(matchId: string, value: T): void {
    this.saved[matchId] = value;
    try {
      localStorage.setItem(this.key, JSON.stringify(this.saved));
    } catch (error) {
      return;
    }
  }

  private read(): Record<string, T> {
    try {
      const raw = JSON.parse(localStorage.getItem(this.key) || "{}") as Record<string, T> | null;
      return raw && typeof raw === "object" ? raw : {};
    } catch (error) {
      return {};
    }
  }
}

abstract class ContestReplayReader<T> {
  private static readonly PARALLEL = 4;
  private readonly shelf: ContestReplayShelf<T>;
  private readonly failed = new Set<string>();
  private total = 0;
  private done = 0;
  private busy = false;

  constructor(shelfKey: string, private readonly act: string, private readonly buttonText: string, private readonly replays: () => ReplayStore | null, private readonly changed: () => void) {
    this.shelf = new ContestReplayShelf<T>(shelfKey);
  }

  protected abstract measure(file: ReplayFile, match: TeamBattleArchivedMatch): T | null;

  protected savedOf(matchId: string): T | null {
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
    await Promise.all(Array.from({ length: ContestReplayReader.PARALLEL }, () => work()));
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
      const value = decoded && decoded.kind === "ok" ? this.measure(decoded.file, match) : null;
      if (value) this.shelf.put(match.id, value);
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
    const button = waiting ? '<button class="cb-btn cb-small" data-act="' + this.act + '">' + (failed ? "다시 읽기" : this.buttonText) + " (" + waiting + "경기)</button>" : "";
    return '<div class="cb-titlefoot"><small>' + parts.join(" · ") + "</small>" + button + "</div>";
  }
}
