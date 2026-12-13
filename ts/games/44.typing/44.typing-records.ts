interface TypingSaveOutcome {
  counted: boolean;
  newBest: boolean;
  previousBest: number | null;
  saved: boolean;
  classBest: TypingClassBestRow | null;
  failure: string;
  attempt: TypingAttempt;
  worldBest?: TypingWorldBestRow | null;
}

interface TypingServerReply {
  attempt: TypingStoredAttempt;
  counted: boolean;
  newBest: boolean;
  previousBest: number | null;
  classBest: TypingClassBestRow | null;
  worldBest: TypingWorldBestRow | null;
}

class TypingPublicData {
  static async read<T>(path: string): Promise<T | null> {
    const config = window.PORTAL_CONFIG;
    if (!config || !config.isReady()) return null;
    try {
      const response = await fetch(config.DB_URL.replace(/\/+$/, "") + "/" + path + ".json", { cache: "no-store" });
      return response.ok ? (await response.json()) as T | null : null;
    } catch { return null; }
  }

  static async setup(): Promise<TypingAssessmentSetup> {
    return TypingAssessmentRules.setupFrom(await TypingPublicData.read<unknown>("portal/typing"));
  }
}

class TypingServerUnreachable extends Error {}

class TypingRecordServer {
  static readonly FUNCTION = "submitTypingRecord";

  constructor(private readonly user: PortalUser) {}

  private get url(): string {
    const base = window.PORTAL_CONFIG?.FUNCTIONS_URL ?? "";
    return base ? base.replace(/\/+$/, "") + "/" + TypingRecordServer.FUNCTION : "";
  }

  async submit(textId: string, log: readonly TypingLogEvent[], classHint: string): Promise<TypingServerReply> {
    if (!this.url) throw new TypingServerUnreachable("no server");
    let response: Response;
    try {
      response = await fetch(this.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + await this.user.getToken() },
        body: JSON.stringify({ data: { textId, log, classHint } })
      });
    } catch (error) {
      throw new TypingServerUnreachable(String(error instanceof Error ? error.message : error));
    }
    const body = await response.json().catch(() => null) as { result?: TypingServerReply; error?: { message?: string; status?: string } } | null;
    if (response.ok && body?.result) return body.result;
    if (response.status === 404 || !body?.error) throw new TypingServerUnreachable("HTTP " + response.status);
    throw new Error(body.error.message || body.error.status || "HTTP " + response.status);
  }
}

abstract class TypingRecordKeeper {
  protected ledger = new TypingLedger();

  abstract get signedIn(): boolean;
  abstract load(): Promise<void>;
  abstract save(attempt: TypingAttempt, log: readonly TypingLogEvent[]): Promise<TypingSaveOutcome>;

  bests(): Readonly<Record<string, TypingBest>> { return this.ledger.bests; }
  best(textId: string): TypingBest | undefined { return this.ledger.bests[textId]; }
  recent(language: TypingLanguage): readonly TypingAttempt[] { return this.ledger.recent[language]; }

  classBest(_textId: string): Promise<TypingClassBestRow | null> { return Promise.resolve(null); }
  worldBest(textId: string): Promise<TypingWorldBestRow | null> { return TypingPublicData.read<TypingWorldBestRow>("typingWorldBest/" + textId); }
}

class DeviceTypingRecords extends TypingRecordKeeper {
  static readonly STORAGE_KEY = "typing_best_v1";

  get signedIn(): boolean { return false; }

  async load(): Promise<void> {
    try {
      this.ledger = TypingLedger.from(JSON.parse(localStorage.getItem(DeviceTypingRecords.STORAGE_KEY) || "{}") as TypingStoredRecords, null, null);
    } catch { this.ledger = new TypingLedger(); }
  }

  async save(attempt: TypingAttempt): Promise<TypingSaveOutcome> {
    const result = this.ledger.absorb(attempt);
    try {
      localStorage.setItem(DeviceTypingRecords.STORAGE_KEY, JSON.stringify({ best: this.ledger.bests, recent: { ko: this.ledger.recent.ko.map(TypingAttemptCodec.encode), en: this.ledger.recent.en.map(TypingAttemptCodec.encode) } }));
    } catch { }
    return { ...result, saved: false, classBest: null, failure: "", attempt };
  }
}

class AccountTypingRecords extends TypingRecordKeeper {
  private readonly server: TypingRecordServer;

  constructor(private readonly user: PortalUser, private readonly database: AccountDatabase) {
    super();
    this.server = new TypingRecordServer(user);
  }

  get signedIn(): boolean { return true; }

  private get classHint(): string { return window.PORTAL_CLASS?.id ?? ""; }
  get classId(): string { return TypingClassId.of(this.user.name, this.classHint); }

  async load(): Promise<void> {
    const [mine, review, board] = await Promise.all([
      this.database.read<TypingStoredRecords>("typing").catch(() => null),
      this.database.readRoot<Record<string, string>>("typingReview/" + this.user.uid).catch(() => null),
      this.database.readRoot<TypingBoardRow>("typingBoard/" + this.classId + "/" + this.user.uid).catch(() => null)
    ]);
    this.ledger = TypingLedger.from(mine, review, board);
  }

  async save(attempt: TypingAttempt, log: readonly TypingLogEvent[]): Promise<TypingSaveOutcome> {
    try {
      const reply = await this.server.submit(attempt.textId, log, this.classHint);
      const confirmed = TypingAttemptCodec.decode(reply.attempt);
      this.ledger.absorbWatched(confirmed);
      return { counted: reply.counted, newBest: reply.newBest, previousBest: reply.previousBest, saved: true, classBest: reply.classBest, failure: "", attempt: confirmed, worldBest: reply.worldBest };
    } catch (error) {
      if (!(error instanceof TypingServerUnreachable)) {
        return { counted: false, newBest: false, previousBest: this.best(attempt.textId)?.kpm ?? null, saved: false, classBest: null, failure: error instanceof Error ? error.message : String(error), attempt };
      }
    }
    return this.saveDirect(attempt);
  }

  private async saveDirect(attempt: TypingAttempt): Promise<TypingSaveOutcome> {
    const now = Date.now();
    const result = this.ledger.absorbWatched(attempt);
    let failure = "";
    try { await this.database.updateRoot(this.ledger.writes(this.user.uid, this.classId, this.user.name, attempt, result, now)); } catch (error) { failure = String(error instanceof Error ? error.message : error); }
    const classBest = result.counted && !failure ? await this.offerClassBest(attempt) : null;
    return { ...result, saved: !failure, classBest, failure, attempt };
  }

  async classBest(textId: string): Promise<TypingClassBestRow | null> {
    if (this.classId === TypingClassId.NONE) return null;
    return this.database.readRoot<TypingClassBestRow>("typingClassBest/" + this.classId + "/" + textId).catch(() => null);
  }

  private async offerClassBest(attempt: TypingAttempt): Promise<TypingClassBestRow | null> {
    const current = await this.classBest(attempt.textId);
    if (this.classId === TypingClassId.NONE || (current && current.t >= attempt.kpm)) return current;
    const row: TypingClassBestRow = { t: attempt.kpm, n: this.user.nick || AccountName.person(this.user.name), u: this.user.uid };
    try { await this.database.updateRoot({ ["typingClassBest/" + this.classId + "/" + attempt.textId]: row }); return row; } catch { return current; }
  }
}

class TypingRecordFactory {
  static async create(): Promise<TypingRecordKeeper> {
    const user = window.PORTAL_USER;
    const keeper: TypingRecordKeeper = user && typeof AccountDatabase === "function" ? new AccountTypingRecords(user, new AccountDatabase(user)) : new DeviceTypingRecords();
    await keeper.load();
    return keeper;
  }
}
