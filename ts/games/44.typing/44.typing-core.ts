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

interface TypingResult extends TypingProgress {
  rhythm: TypingKeyRhythm;
  blurs: number;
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
  private startedAt = -1;
  private finishedAt = -1;
  private blurs = 0;

  constructor(readonly lines: readonly string[]) {
    this.typed = lines.map(() => "");
    this.committed = lines.map(() => false);
    this.totalChars = lines.reduce((sum, line) => sum + Array.from(line).length, 0);
  }

  get started(): boolean { return this.startedAt >= 0; }
  get finished(): boolean { return this.finishedAt >= 0; }

  pressKey(at: number): void {
    if (this.finished) return;
    if (!this.started) this.startedAt = at;
    this.rhythm.press(at);
  }

  begin(at: number): void { if (!this.started && !this.finished) this.startedAt = at; }

  noteBlur(): void { if (this.started && !this.finished) this.blurs++; }

  setLine(index: number, value: string): void {
    if (this.finished || index < 0 || index >= this.lines.length) return;
    this.typed[index] = value;
  }

  commitLine(index: number, at: number): boolean {
    if (index < 0 || index >= this.lines.length) return false;
    this.committed[index] = true;
    if (index === this.lines.length - 1) this.finishedAt = at;
    return this.finished;
  }

  typedLine(index: number): string { return this.typed[index] ?? ""; }

  progress(at: number, pendingChars = 0): TypingProgress {
    let correct = 0;
    let keystrokes = 0;
    let reached = 0;
    let judgedTotal = 0;
    this.lines.forEach((line, index) => {
      const target = Array.from(line);
      const typed = Array.from(this.typed[index]);
      const judged = Math.min(target.length, this.committed[index] ? typed.length : Math.max(0, typed.length - pendingChars));
      for (let i = 0; i < judged; i++) {
        if (typed[i] === target[i]) { correct++; keystrokes += KeystrokeCounter.ofChar(target[i]); }
      }
      judgedTotal += judged;
      reached += Math.min(typed.length, target.length);
      if (this.committed[index] && index < this.lines.length - 1) keystrokes++;
    });
    const end = this.finished ? this.finishedAt : at;
    const elapsedMs = this.started ? Math.max(0, end - this.startedAt) : 0;
    const kpm = elapsedMs >= 1000 ? Math.round(keystrokes / (elapsedMs / 60000)) : 0;
    const accuracy = this.totalChars ? Math.round((correct / this.totalChars) * 1000) / 10 : 0;
    const typedAccuracy = judgedTotal ? Math.round((correct / judgedTotal) * 1000) / 10 : 100;
    return { keystrokes, correctChars: correct, totalChars: this.totalChars, elapsedMs, kpm, accuracy: this.finished ? accuracy : typedAccuracy, progress: this.totalChars ? reached / this.totalChars : 0 };
  }

  result(): TypingResult {
    return { ...this.progress(this.finishedAt), rhythm: this.rhythm.summary(), blurs: this.blurs };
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
