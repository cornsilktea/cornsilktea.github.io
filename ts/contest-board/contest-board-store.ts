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
  private static readonly SHARED_NAME = "contest-board-feed";

  private readonly channel = "BroadcastChannel" in window ? new BroadcastChannel(ContestLiveFeed.SHARED_NAME) : null;
  private sources: EventSource[] = [];
  private paths: string[] = [];
  private leading = false;

  constructor(private readonly api: ContestBoardApi, private readonly onSignal: () => void) {}

  start(): void {
    if (!this.channel || !navigator.locks) {
      this.lead();
      return;
    }
    this.channel.addEventListener("message", () => this.onSignal());
    navigator.locks.request(ContestLiveFeed.SHARED_NAME, () => {
      this.lead();
      return new Promise<void>(() => undefined);
    }).catch(() => this.lead());
  }

  watch(paths: string[]): void {
    this.paths = paths;
    if (this.leading) this.connect();
  }

  private lead(): void {
    this.leading = true;
    this.connect();
  }

  private connect(): void {
    for (const source of this.sources) source.close();
    this.sources = this.paths.map((path) => {
      const source = new EventSource(this.api.streamAddress(path));
      source.addEventListener("put", () => this.announce());
      source.addEventListener("patch", () => this.announce());
      return source;
    });
  }

  private announce(): void {
    this.onSignal();
    this.channel?.postMessage("changed");
  }
}

type ContestLoadState = "loading" | "ready" | "failed";

class ContestLoadNotice {
  static text(state: ContestLoadState, whenEmpty: string): string {
    if (state === "loading") return "대회 자료를 불러오는 중입니다…";
    if (state === "failed") return "대회 자료를 읽지 못했습니다. 인터넷 연결을 확인하세요. 저절로 다시 시도합니다.";
    return whenEmpty;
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
  private loaded = false;
  private refreshOrder = 0;
  private rereadTimer = 0;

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

  loadState(): ContestLoadState {
    if (this.loaded) return "ready";
    return this.connected ? "loading" : "failed";
  }

  pendingCount(): number {
    return this.outbox.count();
  }

  start(): void {
    this.feed.watch([ContestBoardPaths.CURRENT]);
    this.feed.start();
    this.refresh();
    window.addEventListener("online", () => this.flushOutbox());
  }

  private scheduleRefresh(): void {
    window.clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(() => this.refresh(), ContestBoardStore.REFRESH_DELAY_MS);
  }

  async refresh(): Promise<void> {
    const order = ++this.refreshOrder;
    window.clearTimeout(this.rereadTimer);
    try {
      const id = await this.api.read<string>(ContestBoardPaths.CURRENT);
      const tournament = id ? ContestTournamentCodec.normalize(await this.api.read<ContestTournament>(ContestBoardPaths.tournament(id))) : null;
      if (order !== this.refreshOrder) return;
      const moved = id !== this.currentId;
      this.currentId = id;
      this.current = tournament;
      this.connected = true;
      this.loaded = true;
      if (moved) this.feed.watch(id ? [ContestBoardPaths.CURRENT, ContestBoardPaths.tournament(id)] : [ContestBoardPaths.CURRENT]);
    } catch (error) {
      if (order !== this.refreshOrder) return;
      this.connected = false;
      this.rereadTimer = window.setTimeout(() => this.refresh(), ContestBoardStore.RETRY_MS);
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
