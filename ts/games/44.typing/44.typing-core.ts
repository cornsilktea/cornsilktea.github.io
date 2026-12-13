type TypingLanguage = "ko" | "en";

interface TypingProgress {
  keystrokes: number;
  correctChars: number;
  totalChars: number;
  elapsedMs: number;
  kpm: number;
  accuracy: number;
  progress: number;
}

interface TypingKeyRhythm {
  events: number;
  meanMs: number;
  sdMs: number;
  minMs: number;
}

type TypingLogEvent = [0, number] | [1, number] | [2, number, string] | [3, number, number] | [4];

interface TypingResult extends TypingProgress {
  rhythm: TypingKeyRhythm;
  blurs: number;
  log: TypingLogEvent[];
}

interface TypingAttempt {
  key: string;
  textId: string;
  kpm: number;
  accuracy: number;
  at: number;
  rhythm: TypingKeyRhythm;
  keystrokes: number;
  blurs: number;
}

interface TypingBest {
  key: string;
  kpm: number;
  accuracy: number;
  at: number;
}

interface TypingScaleRule {
  max: number;
  top: number;
  step: number;
  min: number;
}

interface TypingAssessmentSetup {
  ko: string[];
  en: string[];
  scale: Record<TypingLanguage, TypingScaleRule>;
  reveal: boolean;
}

interface TypingAverage {
  average: number | null;
  used: number;
  total: number;
}

class KeystrokeCounter {
  private static readonly HANGUL_FIRST = 0xac00;
  private static readonly HANGUL_LAST = 0xd7a3;
  private static readonly DOUBLE_VOWELS: ReadonlySet<number> = new Set([9, 10, 11, 14, 15, 16, 19]);
  private static readonly DOUBLE_FINALS: ReadonlySet<number> = new Set([3, 5, 6, 9, 10, 11, 12, 13, 14, 15, 18]);
  private static readonly DOUBLE_JAMO = "ㄳㄵㄶㄺㄻㄼㄽㄾㄿㅀㅄㅘㅙㅚㅝㅞㅟㅢ";

  static ofChar(char: string): number {
    const code = char.codePointAt(0) ?? 0;
    if (code >= KeystrokeCounter.HANGUL_FIRST && code <= KeystrokeCounter.HANGUL_LAST) {
      const offset = code - KeystrokeCounter.HANGUL_FIRST;
      const vowel = Math.floor((offset % 588) / 28);
      const final = offset % 28;
      const vowelKeys = KeystrokeCounter.DOUBLE_VOWELS.has(vowel) ? 2 : 1;
      const finalKeys = final === 0 ? 0 : KeystrokeCounter.DOUBLE_FINALS.has(final) ? 2 : 1;
      return 1 + vowelKeys + finalKeys;
    }
    return KeystrokeCounter.DOUBLE_JAMO.includes(char) ? 2 : 1;
  }

  static ofText(text: string): number {
    let total = 0;
    for (const char of text) total += KeystrokeCounter.ofChar(char);
    return total;
  }

  static ofLines(lines: readonly string[]): number {
    return lines.reduce((sum, line) => sum + KeystrokeCounter.ofText(line), 0) + Math.max(0, lines.length - 1);
  }
}

class KeyRhythmMeter {
  private static readonly PAUSE_MS = 2000;
  private last = -1;
  private count = 0;
  private sum = 0;
  private squares = 0;
  private min = Infinity;
  private events = 0;

  press(at: number): void {
    this.events++;
    if (this.last >= 0) {
      const gap = at - this.last;
      if (gap >= 0 && gap < KeyRhythmMeter.PAUSE_MS) {
        this.count++;
        this.sum += gap;
        this.squares += gap * gap;
        this.min = Math.min(this.min, gap);
      }
    }
    this.last = at;
  }

  summary(): TypingKeyRhythm {
    const mean = this.count ? this.sum / this.count : 0;
    const variance = this.count ? Math.max(0, this.squares / this.count - mean * mean) : 0;
    return { events: this.events, meanMs: Math.round(mean), sdMs: Math.round(Math.sqrt(variance)), minMs: this.count ? Math.round(this.min) : 0 };
  }
}

class TypingSession {
  private readonly typed: string[];
  private readonly committed: boolean[];
  private readonly rhythm = new KeyRhythmMeter();
  private readonly totalChars: number;
  private readonly log: TypingLogEvent[] = [];
  private readonly lineStart: number[];
  private readonly lineEnd: number[];
  private origin = -1;
  private lastStamp = 0;
  private startedAt = -1;
  private finishedAt = -1;
  private blurs = 0;

  static readonly MIN_LINE_MS = 1000;

  constructor(readonly lines: readonly string[]) {
    this.typed = lines.map(() => "");
    this.committed = lines.map(() => false);
    this.lineStart = lines.map(() => -1);
    this.lineEnd = lines.map(() => -1);
    this.totalChars = lines.reduce((sum, line) => sum + Array.from(line).length, 0);
  }

  get started(): boolean { return this.startedAt >= 0; }
  get finished(): boolean { return this.finishedAt >= 0; }

  private stamp(at: number): number {
    const rounded = Math.round(at);
    if (this.origin < 0) this.origin = rounded;
    this.lastStamp = Math.max(this.lastStamp, rounded - this.origin);
    return this.lastStamp;
  }

  pressKey(at: number): void {
    if (this.finished) return;
    const time = this.stamp(at);
    this.log.push([0, time]);
    if (!this.started) this.startedAt = time;
    this.rhythm.press(time);
  }

  begin(at: number): void {
    if (this.started || this.finished) return;
    const time = this.stamp(at);
    this.log.push([1, time]);
    this.startedAt = time;
  }

  noteBlur(): void {
    if (!this.started || this.finished) return;
    this.log.push([4]);
    this.blurs++;
  }

  setLine(index: number, value: string): void {
    if (this.finished || index < 0 || index >= this.lines.length || this.typed[index] === value) return;
    this.log.push([2, index, value]);
    this.typed[index] = value;
    if (value && this.lineStart[index] < 0) this.lineStart[index] = this.lastStamp;
  }

  commitLine(index: number, at: number): boolean {
    if (index < 0 || index >= this.lines.length || this.finished) return this.finished;
    const time = this.stamp(at);
    this.log.push([3, index, time]);
    this.committed[index] = true;
    this.lineEnd[index] = time;
    if (index === this.lines.length - 1) this.finishedAt = time;
    return this.finished;
  }

  typedLine(index: number): string { return this.typed[index] ?? ""; }

  progress(at: number, pendingChars = 0): TypingProgress {
    let correct = 0;
    let keystrokes = 0;
    let reached = 0;
    let judgedTotal = 0;
    const now = this.finished ? this.finishedAt : this.origin < 0 ? 0 : Math.round(at) - this.origin;
    const lineSpeeds: number[] = [];
    this.lines.forEach((line, index) => {
      const target = Array.from(line);
      const typed = Array.from(this.typed[index]);
      const judged = Math.min(target.length, this.committed[index] ? typed.length : Math.max(0, typed.length - pendingChars));
      let lineKeys = 0;
      for (let i = 0; i < judged; i++) {
        if (typed[i] === target[i]) { correct++; lineKeys += KeystrokeCounter.ofChar(target[i]); }
      }
      keystrokes += lineKeys;
      judgedTotal += judged;
      reached += Math.min(typed.length, target.length);
      const start = this.lineStart[index];
      if (start < 0) return;
      const end = this.committed[index] ? this.lineEnd[index] : now;
      const span = end - start;
      if (this.committed[index]) lineSpeeds.push(lineKeys / (Math.max(TypingSession.MIN_LINE_MS, span) / 60000));
      else if (span >= TypingSession.MIN_LINE_MS) lineSpeeds.push(lineKeys / (span / 60000));
    });
    const elapsedMs = this.started ? Math.max(0, now - this.startedAt) : 0;
    const kpm = lineSpeeds.length ? Math.round(lineSpeeds.reduce((a, b) => a + b, 0) / lineSpeeds.length) : 0;
    const accuracy = this.totalChars ? Math.round((correct / this.totalChars) * 1000) / 10 : 0;
    const typedAccuracy = judgedTotal ? Math.round((correct / judgedTotal) * 1000) / 10 : 100;
    return { keystrokes, correctChars: correct, totalChars: this.totalChars, elapsedMs, kpm, accuracy: this.finished ? accuracy : typedAccuracy, progress: this.totalChars ? reached / this.totalChars : 0 };
  }

  result(): TypingResult {
    return { ...this.progress(0), rhythm: this.rhythm.summary(), blurs: this.blurs, log: this.log.slice() };
  }
}

class TypingReplay {
  static readonly MAX_EVENTS = 40000;
  static readonly MAX_MS = 30 * 60 * 1000;
  static readonly LINE_SLACK = 2;

  static run(lines: readonly string[], log: unknown): TypingResult | string {
    if (!Array.isArray(log) || !log.length || log.length > TypingReplay.MAX_EVENTS) return "기록 길이가 맞지 않아요";
    const session = new TypingSession(lines);
    const limits = lines.map((line) => Array.from(line).length + TypingReplay.LINE_SLACK);
    let last = 0;
    for (const event of log) {
      if (!Array.isArray(event)) return "기록 모양이 맞지 않아요";
      const time = (value: unknown): number | null => typeof value === "number" && Number.isInteger(value) && value >= last && value <= TypingReplay.MAX_MS ? value : null;
      const line = (value: unknown): number | null => typeof value === "number" && Number.isInteger(value) && value >= 0 && value < lines.length ? value : null;
      switch (event[0]) {
        case 0: case 1: {
          const at = time(event[1]);
          if (at === null) return "시간 순서가 맞지 않아요";
          last = at;
          if (event[0] === 0) session.pressKey(at); else session.begin(at);
          break;
        }
        case 2: {
          const index = line(event[1]);
          if (index === null || typeof event[2] !== "string" || Array.from(event[2]).length > limits[index]) return "입력한 줄이 맞지 않아요";
          session.setLine(index, event[2]);
          break;
        }
        case 3: {
          const index = line(event[1]);
          const at = time(event[2]);
          if (index === null || at === null) return "줄 넘김이 맞지 않아요";
          last = at;
          session.commitLine(index, at);
          break;
        }
        case 4: session.noteBlur(); break;
        default: return "알 수 없는 기록이 있어요";
      }
    }
    if (!session.finished) return "글을 끝까지 치지 않았어요";
    return session.result();
  }
}

class TypingAssessmentRules {
  static readonly MIN_ACCURACY = 92;
  static readonly MAX_BLURS = 3;
  static readonly MAX_KPM: Record<TypingLanguage, number> = { ko: 1200, en: 800 };
  static readonly DEFAULT_SCALE: Record<TypingLanguage, TypingScaleRule> = {
    ko: { max: 20, top: 300, step: 10, min: 10 },
    en: { max: 10, top: 150, step: 10, min: 4 }
  };

  static languageOf(textId: string): TypingLanguage { return textId.startsWith("en") ? "en" : "ko"; }

  static counts(result: { accuracy: number; blurs: number; kpm: number }, language: TypingLanguage): boolean {
    return result.accuracy >= TypingAssessmentRules.MIN_ACCURACY && result.blurs <= TypingAssessmentRules.MAX_BLURS && result.kpm > 0 && result.kpm <= TypingAssessmentRules.MAX_KPM[language];
  }

  static emptySetup(): TypingAssessmentSetup {
    return { ko: [], en: [], scale: { ko: { ...TypingAssessmentRules.DEFAULT_SCALE.ko }, en: { ...TypingAssessmentRules.DEFAULT_SCALE.en } }, reveal: false };
  }

  static setupFrom(raw: unknown): TypingAssessmentSetup {
    const setup = TypingAssessmentRules.emptySetup();
    if (!raw || typeof raw !== "object") return setup;
    const data = raw as Record<string, unknown>;
    const ids = (value: unknown): string[] => Array.isArray(value) ? value.filter((id): id is string => typeof id === "string").slice(0, 5) : [];
    setup.ko = ids(data.ko);
    setup.en = ids(data.en);
    setup.reveal = data.reveal === true;
    const scale = data.scale as Record<string, Partial<TypingScaleRule>> | undefined;
    (["ko", "en"] as TypingLanguage[]).forEach((language) => {
      const rule = scale?.[language];
      if (!rule) return;
      const base = setup.scale[language];
      (["max", "top", "step", "min"] as (keyof TypingScaleRule)[]).forEach((field) => {
        const value = Number(rule[field]);
        if (Number.isFinite(value) && value > 0) base[field] = value;
      });
    });
    return setup;
  }
}

class AssessmentScale {
  static score(average: number | null, rule: TypingScaleRule): number | null {
    if (average === null) return null;
    if (average >= rule.top) return rule.max;
    const drop = Math.ceil((rule.top - average) / rule.step - 1e-9);
    return Math.max(rule.min, rule.max - drop);
  }
}

class AssessmentAggregator {
  static average(designated: readonly string[], bests: Readonly<Record<string, TypingBest | undefined>>): TypingAverage {
    const values = designated.map((id) => bests[id]).filter((best): best is TypingBest => !!best && best.accuracy >= TypingAssessmentRules.MIN_ACCURACY && best.kpm > 0).map((best) => best.kpm);
    const average = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
    return { average, used: values.length, total: designated.length };
  }

  static bestFrom(candidates: readonly TypingAttempt[], voided: ReadonlySet<string>): TypingBest | undefined {
    let best: TypingBest | undefined;
    for (const attempt of candidates) {
      if (voided.has(attempt.key) || !TypingAssessmentRules.counts(attempt, TypingAssessmentRules.languageOf(attempt.textId))) continue;
      if (!best || attempt.kpm > best.kpm) best = { key: attempt.key, kpm: attempt.kpm, accuracy: attempt.accuracy, at: attempt.at };
    }
    return best;
  }
}

type TypingSuspicion = "spike" | "double" | "steady" | "inhuman" | "fewkeys";

class CheatSuspicionAnalyzer {
  static readonly SPIKE_RATIO = 1.5;
  static readonly SPIKE_GAIN = 60;
  static readonly DOUBLE_RATIO = 2;
  static readonly MIN_HISTORY = 3;
  static readonly STEADY_CV = 0.2;
  static readonly STEADY_MIN_EVENTS = 60;
  static readonly INHUMAN_MEAN_MS = 35;
  static readonly FEW_KEYS_RATIO = 0.8;
  static readonly LABELS: Record<TypingSuspicion, string> = {
    spike: "평소 기록보다 갑자기 높음",
    double: "최고 기록이 평균의 2배 이상",
    steady: "키 간격이 지나치게 고름",
    inhuman: "키 간격이 사람이 내기 어려울 만큼 짧음",
    fewkeys: "실제로 누른 키가 글자 수보다 적음"
  };

  static recentAverage(history: readonly TypingAttempt[]): number | null {
    if (history.length < CheatSuspicionAnalyzer.MIN_HISTORY) return null;
    return Math.round(history.reduce((sum, attempt) => sum + attempt.kpm, 0) / history.length);
  }

  static check(attempt: TypingAttempt, history: readonly TypingAttempt[]): TypingSuspicion[] {
    const reasons: TypingSuspicion[] = [];
    const average = CheatSuspicionAnalyzer.recentAverage(history);
    if (average !== null && attempt.kpm >= average * CheatSuspicionAnalyzer.SPIKE_RATIO && attempt.kpm - average >= CheatSuspicionAnalyzer.SPIKE_GAIN) reasons.push("spike");
    const rhythm = attempt.rhythm;
    if (rhythm.events >= CheatSuspicionAnalyzer.STEADY_MIN_EVENTS && rhythm.meanMs > 0 && rhythm.sdMs / rhythm.meanMs < CheatSuspicionAnalyzer.STEADY_CV) reasons.push("steady");
    if (rhythm.events >= CheatSuspicionAnalyzer.STEADY_MIN_EVENTS && rhythm.meanMs > 0 && rhythm.meanMs < CheatSuspicionAnalyzer.INHUMAN_MEAN_MS) reasons.push("inhuman");
    if (attempt.keystrokes > 0 && rhythm.events < attempt.keystrokes * CheatSuspicionAnalyzer.FEW_KEYS_RATIO) reasons.push("fewkeys");
    return reasons;
  }

  static bestVersusAverage(best: number, average: number | null): boolean {
    return average !== null && average > 0 && best >= average * CheatSuspicionAnalyzer.DOUBLE_RATIO;
  }
}

class StudentNumber {
  constructor(readonly grade: number, readonly cls: number, readonly number: number) {}

  static parse(accountName: string): StudentNumber | null {
    const match = /^\s*([1-3])([0-9]{2})([0-9]{2})\b/.exec(accountName);
    if (!match) return null;
    return new StudentNumber(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  get classId(): string { return this.grade + "-" + this.cls; }
  get label(): string { return this.grade + "학년 " + this.cls + "반 " + this.number + "번"; }
}

class TypingLanguageLabel {
  static readonly NAMES: Record<TypingLanguage, string> = { ko: "한글", en: "영어" };
}

class AttemptKey {
  static make(at: number): string { return at.toString(36) + Math.floor(Math.random() * 1296).toString(36).padStart(2, "0"); }
}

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

interface TypingWorldBestRow {
  t: number;
  n: string;
  c: string;
  u: string;
}

class TypingClassLabel {
  static of(accountName: string, classId: string): string {
    const number = StudentNumber.parse(accountName);
    if (number) return number.grade + "학년 " + number.cls + "반";
    const match = /^([1-3])-([1-5])$/.exec(classId);
    return match ? match[1] + "학년 " + match[2] + "반" : "";
  }

  static who(row: { n: string; c?: string }): string { return row.c ? row.c + " " + row.n : row.n; }
}

interface TypingStoredRecords {
  best?: Record<string, TypingBest>;
  recent?: Record<string, unknown>;
}

interface TypingAbsorbResult {
  counted: boolean;
  newBest: boolean;
  previousBest: number | null;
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

class AccountName {
  static person(name: string): string { return name.replace(/^\s*[0-9]{5}\s*/, "").trim().slice(0, 20) || "학생"; }
}

class TypingClassId {
  static readonly NONE = "none";

  static of(accountName: string, hint: string | undefined): string {
    const number = StudentNumber.parse(accountName);
    const id = number ? number.classId : hint ?? "";
    return /^[1-3]-[1-5]$/.test(id) ? id : TypingClassId.NONE;
  }
}

class TypingLedger {
  static readonly RECENT_SLOTS = 20;
  static readonly SUSPICION_KEEP = 10;
  bests: Record<string, TypingBest> = {};
  recent: Record<TypingLanguage, TypingAttempt[]> = { ko: [], en: [] };
  suspicions: Record<string, TypingSuspicionRow> = {};
  private voided = new Set<string>();

  static from(mine: TypingStoredRecords | null, review: Record<string, string> | null, board: TypingBoardRow | null): TypingLedger {
    const ledger = new TypingLedger();
    ledger.voided = new Set(Object.entries(review ?? {}).filter(([, value]) => value === "void").map(([key]) => key));
    ledger.recent = { ko: TypingAttemptCodec.list(mine?.recent?.ko), en: TypingAttemptCodec.list(mine?.recent?.en) };
    Object.entries(mine?.best ?? {}).forEach(([textId, best]) => {
      if (!best || typeof best.kpm !== "number") return;
      if (!ledger.voided.has(best.key)) { ledger.bests[textId] = best; return; }
      const fallback = AssessmentAggregator.bestFrom(ledger.recent[TypingAssessmentRules.languageOf(textId)].filter((attempt) => attempt.textId === textId), ledger.voided);
      if (fallback) ledger.bests[textId] = fallback;
    });
    ledger.suspicions = board?.s ?? {};
    return ledger;
  }

  absorb(attempt: TypingAttempt): TypingAbsorbResult {
    const language = TypingAssessmentRules.languageOf(attempt.textId);
    this.recent[language] = [attempt, ...this.recent[language]].slice(0, TypingLedger.RECENT_SLOTS);
    const previous = this.bests[attempt.textId];
    const counted = TypingAssessmentRules.counts(attempt, language);
    const newBest = counted && (!previous || attempt.kpm > previous.kpm);
    if (newBest) this.bests[attempt.textId] = { key: attempt.key, kpm: attempt.kpm, accuracy: attempt.accuracy, at: attempt.at };
    return { counted, newBest, previousBest: previous ? previous.kpm : null };
  }

  absorbWatched(attempt: TypingAttempt): TypingAbsorbResult {
    const history = this.recent[TypingAssessmentRules.languageOf(attempt.textId)].slice();
    const result = this.absorb(attempt);
    const reasons = CheatSuspicionAnalyzer.check(attempt, history);
    if (reasons.length) {
      this.suspicions[attempt.key] = { x: attempt.textId, t: attempt.kpm, v: CheatSuspicionAnalyzer.recentAverage(history) ?? 0, r: reasons.join(","), at: attempt.at };
      this.suspicions = Object.fromEntries(Object.entries(this.suspicions).sort((a, b) => b[1].at - a[1].at).slice(0, TypingLedger.SUSPICION_KEEP));
    }
    return result;
  }

  boardRow(accountName: string, now: number): TypingBoardRow {
    const bests: Record<string, number> = {};
    Object.entries(this.bests).forEach(([textId, best]) => { bests[textId] = best.kpm; });
    const average = (list: readonly TypingAttempt[]): number => list.length ? Math.round(list.reduce((sum, attempt) => sum + attempt.kpm, 0) / list.length) : 0;
    return { n: accountName, at: now, b: bests, ka: average(this.recent.ko), ea: average(this.recent.en), s: this.suspicions };
  }

  writes(uid: string, classId: string, accountName: string, attempt: TypingAttempt, result: TypingAbsorbResult, now: number): Record<string, unknown> {
    const language = TypingAssessmentRules.languageOf(attempt.textId);
    const values: Record<string, unknown> = {
      ["users/" + uid + "/typing/recent/" + language]: this.recent[language].map(TypingAttemptCodec.encode),
      ["typingBoard/" + classId + "/" + uid]: this.boardRow(accountName, now)
    };
    if (result.newBest) values["users/" + uid + "/typing/best/" + attempt.textId] = this.bests[attempt.textId];
    return values;
  }
}
