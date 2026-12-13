"use strict";
class KeystrokeCounter {
    static ofChar(char) {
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
    static ofText(text) {
        let total = 0;
        for (const char of text)
            total += KeystrokeCounter.ofChar(char);
        return total;
    }
    static ofLines(lines) {
        return lines.reduce((sum, line) => sum + KeystrokeCounter.ofText(line), 0) + Math.max(0, lines.length - 1);
    }
}
KeystrokeCounter.HANGUL_FIRST = 0xac00;
KeystrokeCounter.HANGUL_LAST = 0xd7a3;
KeystrokeCounter.DOUBLE_VOWELS = new Set([9, 10, 11, 14, 15, 16, 19]);
KeystrokeCounter.DOUBLE_FINALS = new Set([3, 5, 6, 9, 10, 11, 12, 13, 14, 15, 18]);
KeystrokeCounter.DOUBLE_JAMO = "ㄳㄵㄶㄺㄻㄼㄽㄾㄿㅀㅄㅘㅙㅚㅝㅞㅟㅢ";
class KeyRhythmMeter {
    constructor() {
        this.last = -1;
        this.count = 0;
        this.sum = 0;
        this.squares = 0;
        this.min = Infinity;
        this.events = 0;
    }
    press(at) {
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
    summary() {
        const mean = this.count ? this.sum / this.count : 0;
        const variance = this.count ? Math.max(0, this.squares / this.count - mean * mean) : 0;
        return { events: this.events, meanMs: Math.round(mean), sdMs: Math.round(Math.sqrt(variance)), minMs: this.count ? Math.round(this.min) : 0 };
    }
}
KeyRhythmMeter.PAUSE_MS = 2000;
class TypingSession {
    constructor(lines) {
        this.lines = lines;
        this.rhythm = new KeyRhythmMeter();
        this.startedAt = -1;
        this.finishedAt = -1;
        this.blurs = 0;
        this.typed = lines.map(() => "");
        this.committed = lines.map(() => false);
        this.totalChars = lines.reduce((sum, line) => sum + Array.from(line).length, 0);
    }
    get started() { return this.startedAt >= 0; }
    get finished() { return this.finishedAt >= 0; }
    pressKey(at) {
        if (this.finished)
            return;
        if (!this.started)
            this.startedAt = at;
        this.rhythm.press(at);
    }
    begin(at) { if (!this.started && !this.finished)
        this.startedAt = at; }
    noteBlur() { if (this.started && !this.finished)
        this.blurs++; }
    setLine(index, value) {
        if (this.finished || index < 0 || index >= this.lines.length)
            return;
        this.typed[index] = value;
    }
    commitLine(index, at) {
        if (index < 0 || index >= this.lines.length)
            return false;
        this.committed[index] = true;
        if (index === this.lines.length - 1)
            this.finishedAt = at;
        return this.finished;
    }
    typedLine(index) { return this.typed[index] ?? ""; }
    progress(at, pendingChars = 0) {
        let correct = 0;
        let keystrokes = 0;
        let reached = 0;
        let judgedTotal = 0;
        this.lines.forEach((line, index) => {
            const target = Array.from(line);
            const typed = Array.from(this.typed[index]);
            const judged = Math.min(target.length, this.committed[index] ? typed.length : Math.max(0, typed.length - pendingChars));
            for (let i = 0; i < judged; i++) {
                if (typed[i] === target[i]) {
                    correct++;
                    keystrokes += KeystrokeCounter.ofChar(target[i]);
                }
            }
            judgedTotal += judged;
            reached += Math.min(typed.length, target.length);
            if (this.committed[index] && index < this.lines.length - 1)
                keystrokes++;
        });
        const end = this.finished ? this.finishedAt : at;
        const elapsedMs = this.started ? Math.max(0, end - this.startedAt) : 0;
        const kpm = elapsedMs >= 1000 ? Math.round(keystrokes / (elapsedMs / 60000)) : 0;
        const accuracy = this.totalChars ? Math.round((correct / this.totalChars) * 1000) / 10 : 0;
        const typedAccuracy = judgedTotal ? Math.round((correct / judgedTotal) * 1000) / 10 : 100;
        return { keystrokes, correctChars: correct, totalChars: this.totalChars, elapsedMs, kpm, accuracy: this.finished ? accuracy : typedAccuracy, progress: this.totalChars ? reached / this.totalChars : 0 };
    }
    result() {
        return { ...this.progress(this.finishedAt), rhythm: this.rhythm.summary(), blurs: this.blurs };
    }
}
class TypingAssessmentRules {
    static languageOf(textId) { return textId.startsWith("en") ? "en" : "ko"; }
    static counts(result, language) {
        return result.accuracy >= TypingAssessmentRules.MIN_ACCURACY && result.blurs <= TypingAssessmentRules.MAX_BLURS && result.kpm > 0 && result.kpm <= TypingAssessmentRules.MAX_KPM[language];
    }
    static emptySetup() {
        return { ko: [], en: [], scale: { ko: { ...TypingAssessmentRules.DEFAULT_SCALE.ko }, en: { ...TypingAssessmentRules.DEFAULT_SCALE.en } }, reveal: false };
    }
    static setupFrom(raw) {
        const setup = TypingAssessmentRules.emptySetup();
        if (!raw || typeof raw !== "object")
            return setup;
        const data = raw;
        const ids = (value) => Array.isArray(value) ? value.filter((id) => typeof id === "string").slice(0, 5) : [];
        setup.ko = ids(data.ko);
        setup.en = ids(data.en);
        setup.reveal = data.reveal === true;
        const scale = data.scale;
        ["ko", "en"].forEach((language) => {
            const rule = scale?.[language];
            if (!rule)
                return;
            const base = setup.scale[language];
            ["max", "top", "step", "min"].forEach((field) => {
                const value = Number(rule[field]);
                if (Number.isFinite(value) && value > 0)
                    base[field] = value;
            });
        });
        return setup;
    }
}
TypingAssessmentRules.MIN_ACCURACY = 92;
TypingAssessmentRules.MAX_BLURS = 3;
TypingAssessmentRules.MAX_KPM = { ko: 1200, en: 800 };
TypingAssessmentRules.DEFAULT_SCALE = {
    ko: { max: 20, top: 300, step: 10, min: 10 },
    en: { max: 10, top: 150, step: 10, min: 4 }
};
class AssessmentScale {
    static score(average, rule) {
        if (average === null)
            return null;
        if (average >= rule.top)
            return rule.max;
        const drop = Math.ceil((rule.top - average) / rule.step - 1e-9);
        return Math.max(rule.min, rule.max - drop);
    }
}
class AssessmentAggregator {
    static average(designated, bests) {
        const values = designated.map((id) => bests[id]).filter((best) => !!best && best.accuracy >= TypingAssessmentRules.MIN_ACCURACY && best.kpm > 0).map((best) => best.kpm);
        const average = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
        return { average, used: values.length, total: designated.length };
    }
    static bestFrom(candidates, voided) {
        let best;
        for (const attempt of candidates) {
            if (voided.has(attempt.key) || !TypingAssessmentRules.counts(attempt, TypingAssessmentRules.languageOf(attempt.textId)))
                continue;
            if (!best || attempt.kpm > best.kpm)
                best = { key: attempt.key, kpm: attempt.kpm, accuracy: attempt.accuracy, at: attempt.at };
        }
        return best;
    }
}
class CheatSuspicionAnalyzer {
    static recentAverage(history) {
        if (history.length < CheatSuspicionAnalyzer.MIN_HISTORY)
            return null;
        return Math.round(history.reduce((sum, attempt) => sum + attempt.kpm, 0) / history.length);
    }
    static check(attempt, history) {
        const reasons = [];
        const average = CheatSuspicionAnalyzer.recentAverage(history);
        if (average !== null && attempt.kpm >= average * CheatSuspicionAnalyzer.SPIKE_RATIO && attempt.kpm - average >= CheatSuspicionAnalyzer.SPIKE_GAIN)
            reasons.push("spike");
        const rhythm = attempt.rhythm;
        if (rhythm.events >= CheatSuspicionAnalyzer.STEADY_MIN_EVENTS && rhythm.meanMs > 0 && rhythm.sdMs / rhythm.meanMs < CheatSuspicionAnalyzer.STEADY_CV)
            reasons.push("steady");
        if (rhythm.events >= CheatSuspicionAnalyzer.STEADY_MIN_EVENTS && rhythm.meanMs > 0 && rhythm.meanMs < CheatSuspicionAnalyzer.INHUMAN_MEAN_MS)
            reasons.push("inhuman");
        if (attempt.keystrokes > 0 && rhythm.events < attempt.keystrokes * CheatSuspicionAnalyzer.FEW_KEYS_RATIO)
            reasons.push("fewkeys");
        return reasons;
    }
    static bestVersusAverage(best, average) {
        return average !== null && average > 0 && best >= average * CheatSuspicionAnalyzer.DOUBLE_RATIO;
    }
}
CheatSuspicionAnalyzer.SPIKE_RATIO = 1.5;
CheatSuspicionAnalyzer.SPIKE_GAIN = 60;
CheatSuspicionAnalyzer.DOUBLE_RATIO = 2;
CheatSuspicionAnalyzer.MIN_HISTORY = 3;
CheatSuspicionAnalyzer.STEADY_CV = 0.2;
CheatSuspicionAnalyzer.STEADY_MIN_EVENTS = 60;
CheatSuspicionAnalyzer.INHUMAN_MEAN_MS = 35;
CheatSuspicionAnalyzer.FEW_KEYS_RATIO = 0.8;
CheatSuspicionAnalyzer.LABELS = {
    spike: "평소 기록보다 갑자기 높음",
    double: "최고 기록이 평균의 2배 이상",
    steady: "키 간격이 지나치게 고름",
    inhuman: "키 간격이 사람이 내기 어려울 만큼 짧음",
    fewkeys: "실제로 누른 키가 글자 수보다 적음"
};
class StudentNumber {
    constructor(grade, cls, number) {
        this.grade = grade;
        this.cls = cls;
        this.number = number;
    }
    static parse(accountName) {
        const match = /^\s*([1-3])([0-9]{2})([0-9]{2})\b/.exec(accountName);
        if (!match)
            return null;
        return new StudentNumber(Number(match[1]), Number(match[2]), Number(match[3]));
    }
    get classId() { return this.grade + "-" + this.cls; }
    get label() { return this.grade + "학년 " + this.cls + "반 " + this.number + "번"; }
}
class TypingLanguageLabel {
}
TypingLanguageLabel.NAMES = { ko: "한글", en: "영어" };
class AttemptKey {
    static make(at) { return at.toString(36) + Math.floor(Math.random() * 1296).toString(36).padStart(2, "0"); }
}
