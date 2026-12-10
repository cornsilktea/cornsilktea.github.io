interface ContestOutboxItem {
  path: string;
  value: unknown;
  at: number;
}

class ContestOutbox {
  private static readonly KEY = "contest_board_outbox_v1";

  load(): ContestOutboxItem[] {
    try {
      const raw = localStorage.getItem(ContestOutbox.KEY);
      return raw ? (JSON.parse(raw) as ContestOutboxItem[]) : [];
    } catch (error) {
      return [];
    }
  }

  save(items: ContestOutboxItem[]): void {
    try {
      localStorage.setItem(ContestOutbox.KEY, JSON.stringify(items));
    } catch (error) {
      return;
    }
  }

  push(item: ContestOutboxItem): void {
    const items = this.load().filter((existing) => existing.path !== item.path);
    items.push(item);
    this.save(items);
  }

  count(): number {
    return this.load().length;
  }
}

class ContestLiveFeed {
  private sources: EventSource[] = [];

  constructor(private readonly api: ContestBoardApi, private readonly onSignal: () => void) {}

  open(paths: string[]): void {
    this.close();
    for (const path of paths) {
      const source = new EventSource(this.api.streamAddress(path));
      source.addEventListener("put", () => this.onSignal());
      source.addEventListener("patch", () => this.onSignal());
      this.sources.push(source);
    }
  }

  close(): void {
    for (const source of this.sources) source.close();
    this.sources = [];
  }
}

class ContestBoardStore {
  private static readonly REFRESH_DELAY_MS = 250;
  private static readonly RETRY_MS = 5000;

  private readonly api = new ContestBoardApi((window.PORTAL_CONFIG as PortalConfig).DB_URL);
  private readonly outbox = new ContestOutbox();
  private readonly listeners: Array<() => void> = [];
  private readonly feed = new ContestLiveFeed(this.api, () => this.scheduleRefresh());
  private refreshTimer = 0;
  private retryTimer = 0;
  private currentId: string | null = null;
  private current: ContestTournament | null = null;
  private connected = true;

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  tournamentId(): string | null {
    return this.currentId;
  }

  tournament(): ContestTournament | null {
    return this.current;
  }

  isConnected(): boolean {
    return this.connected;
  }

  pendingCount(): number {
    return this.outbox.count();
  }

  start(): void {
    this.feed.open([ContestBoardPaths.CURRENT]);
    this.refresh();
    window.addEventListener("online", () => this.flushOutbox());
  }

  private scheduleRefresh(): void {
    window.clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(() => this.refresh(), ContestBoardStore.REFRESH_DELAY_MS);
  }

  async refresh(): Promise<void> {
    try {
      const id = await this.api.read<string>(ContestBoardPaths.CURRENT);
      if (id !== this.currentId) {
        this.currentId = id;
        this.feed.open(id ? [ContestBoardPaths.CURRENT, ContestBoardPaths.tournament(id)] : [ContestBoardPaths.CURRENT]);
      }
      this.current = id ? ContestTournamentCodec.normalize(await this.api.read<ContestTournament>(ContestBoardPaths.tournament(id))) : null;
      this.connected = true;
    } catch (error) {
      this.connected = false;
    }
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  private async token(): Promise<string> {
    const user = window.PORTAL_USER;
    if (!user) throw new ContestWriteError(401);
    return user.getToken();
  }

  async save(path: string, value: unknown): Promise<void> {
    try {
      await this.api.put(path, value, await this.token());
      this.connected = true;
    } catch (error) {
      const retryable = !(error instanceof ContestWriteError) || error.isNetworkProblem() || error.status === 0;
      if (!retryable) throw error;
      this.outbox.push({ path, value, at: Date.now() });
      this.connected = false;
      this.armRetry();
    }
    this.scheduleRefresh();
    this.notify();
  }

  private armRetry(): void {
    if (this.retryTimer) return;
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = 0;
      this.flushOutbox();
    }, ContestBoardStore.RETRY_MS);
  }

  async flushOutbox(): Promise<void> {
    const items = this.outbox.load();
    if (!items.length) return;
    const left: ContestOutboxItem[] = [];
    for (const item of items) {
      try {
        await this.api.put(item.path, item.value, await this.token());
      } catch (error) {
        left.push(item);
      }
    }
    this.outbox.save(left);
    if (left.length) this.armRetry();
    this.scheduleRefresh();
    this.notify();
  }

  async readRecorderFlag(email: string): Promise<boolean> {
    try {
      return (await this.api.read<boolean>(ContestBoardPaths.recorder(email), await this.token())) === true;
    } catch (error) {
      return false;
    }
  }

  async readRecorders(): Promise<string[]> {
    try {
      const map = await this.api.read<Record<string, boolean>>(ContestBoardPaths.recorders(), await this.token());
      return map ? Object.keys(map).map((key) => ContestRecorderKey.emailOf(key)) : [];
    } catch (error) {
      return [];
    }
  }
}

class ContestTournamentCodec {
  static normalize(raw: ContestTournament | null): ContestTournament | null {
    if (!raw || !raw.meta) return null;
    const classes = Array.isArray(raw.classes) ? raw.classes.filter((cls) => typeof cls === "string") : ContestRulesConfig.CLASSES.slice();
    const seeds = raw.meta.seeds ? Object.keys(raw.meta.seeds).map((key) => (raw.meta.seeds as unknown as Record<string, string>)[key]) : undefined;
    const matches: Record<string, ContestMatchData> = {};
    for (const id of Object.keys(raw.matches || {})) {
      const match = raw.matches[id];
      matches[id] = Object.assign({}, match, { games: match.games || {} });
    }
    return { meta: Object.assign({}, raw.meta, { seeds }), classes, matches };
  }
}
