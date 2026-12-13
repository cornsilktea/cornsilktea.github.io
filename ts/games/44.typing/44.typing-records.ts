interface TypingStoredAttempt {
  key: string;
  x: string;
  t: number;
  a: number;
  at: number;
  e: number;
  m: number;
  d: number;
  n: number;
  k: number;
  b: number;
}

interface TypingSuspicionRow {
  x: string;
  t: number;
  v: number;
  r: string;
  at: number;
}

interface TypingBoardRow {
  n: string;
  at: number;
  b?: Record<string, number>;
  ka?: number;
  ea?: number;
  s?: Record<string, TypingSuspicionRow>;
}

interface TypingClassBestRow {
  t: number;
  n: string;
  u: string;
}

interface TypingSaveOutcome {
  counted: boolean;
  newBest: boolean;
  previousBest: number | null;
  saved: boolean;
  classBest: TypingClassBestRow | null;
  failure: string;
}

class TypingAttemptCodec {
  static encode(attempt: TypingAttempt): TypingStoredAttempt {
    return { key: attempt.key, x: attempt.textId, t: attempt.kpm, a: attempt.accuracy, at: attempt.at, e: attempt.rhythm.events, m: attempt.rhythm.meanMs, d: attempt.rhythm.sdMs, n: attempt.rhythm.minMs, k: attempt.keystrokes, b: attempt.blurs };
  }

  static decode(row: TypingStoredAttempt): TypingAttempt {
    return { key: row.key, textId: row.x, kpm: row.t, accuracy: row.a, at: row.at, rhythm: { events: row.e ?? 0, meanMs: row.m ?? 0, sdMs: row.d ?? 0, minMs: row.n ?? 0 }, keystrokes: row.k ?? 0, blurs: row.b ?? 0 };
  }

  static list(raw: unknown): TypingAttempt[] {
    const values = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.values(raw as Record<string, unknown>) : [];
    return values.filter((row): row is TypingStoredAttempt => !!row && typeof row === "object" && typeof (row as TypingStoredAttempt).x === "string").map((row) => TypingAttemptCodec.decode(row)).sort((a, b) => b.at - a.at);
  }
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

abstract class TypingRecordKeeper {
  static readonly RECENT_SLOTS = 20;
  protected bestMap: Record<string, TypingBest> = {};
  protected recentMap: Record<TypingLanguage, TypingAttempt[]> = { ko: [], en: [] };

  abstract get signedIn(): boolean;
  abstract load(): Promise<void>;
  abstract save(attempt: TypingAttempt): Promise<TypingSaveOutcome>;

  bests(): Readonly<Record<string, TypingBest>> { return this.bestMap; }
  best(textId: string): TypingBest | undefined { return this.bestMap[textId]; }
  recent(language: TypingLanguage): readonly TypingAttempt[] { return this.recentMap[language]; }

  classBest(_textId: string): Promise<TypingClassBestRow | null> { return Promise.resolve(null); }

  protected absorb(attempt: TypingAttempt): { counted: boolean; newBest: boolean; previousBest: number | null } {
    const language = TypingAssessmentRules.languageOf(attempt.textId);
    this.recentMap[language] = [attempt, ...this.recentMap[language]].slice(0, TypingRecordKeeper.RECENT_SLOTS);
    const previous = this.bestMap[attempt.textId];
    const counted = TypingAssessmentRules.counts(attempt, language);
    const newBest = counted && (!previous || attempt.kpm > previous.kpm);
    if (newBest) this.bestMap[attempt.textId] = { key: attempt.key, kpm: attempt.kpm, accuracy: attempt.accuracy, at: attempt.at };
    return { counted, newBest, previousBest: previous ? previous.kpm : null };
  }
}

class DeviceTypingRecords extends TypingRecordKeeper {
  static readonly STORAGE_KEY = "typing_best_v1";

  get signedIn(): boolean { return false; }

  async load(): Promise<void> {
    try {
      const raw = JSON.parse(localStorage.getItem(DeviceTypingRecords.STORAGE_KEY) || "{}") as { best?: Record<string, TypingBest>; recent?: Record<TypingLanguage, TypingStoredAttempt[]> };
      this.bestMap = raw.best ?? {};
      this.recentMap = { ko: TypingAttemptCodec.list(raw.recent?.ko), en: TypingAttemptCodec.list(raw.recent?.en) };
    } catch { this.bestMap = {}; }
  }

  async save(attempt: TypingAttempt): Promise<TypingSaveOutcome> {
    const result = this.absorb(attempt);
    try {
      localStorage.setItem(DeviceTypingRecords.STORAGE_KEY, JSON.stringify({ best: this.bestMap, recent: { ko: this.recentMap.ko.map(TypingAttemptCodec.encode), en: this.recentMap.en.map(TypingAttemptCodec.encode) } }));
    } catch { }
    return { ...result, saved: false, classBest: null, failure: "" };
  }
}

class AccountTypingRecords extends TypingRecordKeeper {
  static readonly SUSPICION_KEEP = 10;
  private voided = new Set<string>();
  private suspicions: Record<string, TypingSuspicionRow> = {};

  constructor(private readonly user: PortalUser, private readonly database: AccountDatabase) { super(); }

  get signedIn(): boolean { return true; }

  get classId(): string {
    const number = StudentNumber.parse(this.user.name);
    const id = number ? number.classId : window.PORTAL_CLASS?.id ?? "";
    return /^[1-3]-[1-5]$/.test(id) ? id : "none";
  }

  async load(): Promise<void> {
    const [mine, review, board] = await Promise.all([
      this.database.read<{ best?: Record<string, TypingBest>; recent?: Record<string, unknown> }>("typing").catch(() => null),
      this.database.readRoot<Record<string, string>>("typingReview/" + this.user.uid).catch(() => null),
      this.database.readRoot<TypingBoardRow>("typingBoard/" + this.classId + "/" + this.user.uid).catch(() => null)
    ]);
    this.voided = new Set(Object.entries(review ?? {}).filter(([, value]) => value === "void").map(([key]) => key));
    this.recentMap = { ko: TypingAttemptCodec.list(mine?.recent?.ko), en: TypingAttemptCodec.list(mine?.recent?.en) };
    this.bestMap = {};
    Object.entries(mine?.best ?? {}).forEach(([textId, best]) => {
      if (!this.voided.has(best.key)) { this.bestMap[textId] = best; return; }
      const fallback = AssessmentAggregator.bestFrom(this.recentMap[TypingAssessmentRules.languageOf(textId)].filter((attempt) => attempt.textId === textId), this.voided);
      if (fallback) this.bestMap[textId] = fallback;
    });
    this.suspicions = board?.s ?? {};
  }

  async save(attempt: TypingAttempt): Promise<TypingSaveOutcome> {
    const language = TypingAssessmentRules.languageOf(attempt.textId);
    const history = this.recentMap[language].slice();
    const result = this.absorb(attempt);
    const reasons = CheatSuspicionAnalyzer.check(attempt, history);
    const average = CheatSuspicionAnalyzer.recentAverage(history);
    if (reasons.length) {
      this.suspicions[attempt.key] = { x: attempt.textId, t: attempt.kpm, v: average ?? 0, r: reasons.join(","), at: attempt.at };
      const keep = Object.entries(this.suspicions).sort((a, b) => b[1].at - a[1].at).slice(0, AccountTypingRecords.SUSPICION_KEEP);
      this.suspicions = Object.fromEntries(keep);
    }
    const uid = this.user.uid;
    const values: Record<string, unknown> = {
      ["users/" + uid + "/typing/recent/" + language]: this.recentMap[language].map(TypingAttemptCodec.encode),
      ["typingBoard/" + this.classId + "/" + uid]: this.boardRow()
    };
    if (result.newBest) values["users/" + uid + "/typing/best/" + attempt.textId] = this.bestMap[attempt.textId];
    let failure = "";
    try { await this.database.updateRoot(values); } catch (error) { failure = String(error instanceof Error ? error.message : error); }
    const classBest = result.counted && !failure ? await this.offerClassBest(attempt) : null;
    return { ...result, saved: !failure, classBest, failure };
  }

  async classBest(textId: string): Promise<TypingClassBestRow | null> {
    if (this.classId === "none") return null;
    return this.database.readRoot<TypingClassBestRow>("typingClassBest/" + this.classId + "/" + textId).catch(() => null);
  }

  private async offerClassBest(attempt: TypingAttempt): Promise<TypingClassBestRow | null> {
    const current = await this.classBest(attempt.textId);
    if (this.classId === "none" || (current && current.t >= attempt.kpm)) return current;
    const row: TypingClassBestRow = { t: attempt.kpm, n: this.user.nick || AccountName.person(this.user.name), u: this.user.uid };
    try { await this.database.updateRoot({ ["typingClassBest/" + this.classId + "/" + attempt.textId]: row }); return row; } catch { return current; }
  }

  private boardRow(): TypingBoardRow {
    const bests: Record<string, number> = {};
    Object.entries(this.bestMap).forEach(([textId, best]) => { bests[textId] = best.kpm; });
    const average = (list: readonly TypingAttempt[]): number => list.length ? Math.round(list.reduce((sum, attempt) => sum + attempt.kpm, 0) / list.length) : 0;
    return { n: this.user.name, at: Date.now(), b: bests, ka: average(this.recentMap.ko), ea: average(this.recentMap.en), s: this.suspicions };
  }
}

class AccountName {
  static person(name: string): string { return name.replace(/^\s*[0-9]{5}\s*/, "").trim().slice(0, 20) || "학생"; }
}

class TypingRecordFactory {
  static async create(): Promise<TypingRecordKeeper> {
    const user = window.PORTAL_USER;
    const keeper: TypingRecordKeeper = user && typeof AccountDatabase === "function" ? new AccountTypingRecords(user, new AccountDatabase(user)) : new DeviceTypingRecords();
    await keeper.load();
    return keeper;
  }
}
