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
        this.log = [];
        this.origin = -1;
        this.lastStamp = 0;
        this.startedAt = -1;
        this.finishedAt = -1;
        this.blurs = 0;
        this.typed = lines.map(() => "");
        this.committed = lines.map(() => false);
        this.lineStart = lines.map(() => -1);
        this.lineEnd = lines.map(() => -1);
        this.totalChars = lines.reduce((sum, line) => sum + Array.from(line).length, 0);
    }
    get started() { return this.startedAt >= 0; }
    get finished() { return this.finishedAt >= 0; }
    stamp(at) {
        const rounded = Math.round(at);
        if (this.origin < 0)
            this.origin = rounded;
        this.lastStamp = Math.max(this.lastStamp, rounded - this.origin);
        return this.lastStamp;
    }
    pressKey(at) {
        if (this.finished)
            return;
        const time = this.stamp(at);
        this.log.push([0, time]);
        if (!this.started)
            this.startedAt = time;
        this.rhythm.press(time);
    }
    begin(at) {
        if (this.started || this.finished)
            return;
        const time = this.stamp(at);
        this.log.push([1, time]);
        this.startedAt = time;
    }
    noteBlur() {
        if (!this.started || this.finished)
            return;
        this.log.push([4]);
        this.blurs++;
    }
    setLine(index, value) {
        if (this.finished || index < 0 || index >= this.lines.length || this.typed[index] === value)
            return;
        this.log.push([2, index, value]);
        this.typed[index] = value;
        if (value && this.lineStart[index] < 0)
            this.lineStart[index] = this.lastStamp;
    }
    commitLine(index, at) {
        if (index < 0 || index >= this.lines.length || this.finished)
            return this.finished;
        const time = this.stamp(at);
        this.log.push([3, index, time]);
        this.committed[index] = true;
        this.lineEnd[index] = time;
        if (index === this.lines.length - 1)
            this.finishedAt = time;
        return this.finished;
    }
    typedLine(index) { return this.typed[index] ?? ""; }
    progress(at, pendingChars = 0) {
        let correct = 0;
        let keystrokes = 0;
        let reached = 0;
        let judgedTotal = 0;
        const now = this.finished ? this.finishedAt : this.origin < 0 ? 0 : Math.round(at) - this.origin;
        const lineSpeeds = [];
        this.lines.forEach((line, index) => {
            const target = Array.from(line);
            const typed = Array.from(this.typed[index]);
            const judged = Math.min(target.length, this.committed[index] ? typed.length : Math.max(0, typed.length - pendingChars));
            let lineKeys = 0;
            for (let i = 0; i < judged; i++) {
                if (typed[i] === target[i]) {
                    correct++;
                    lineKeys += KeystrokeCounter.ofChar(target[i]);
                }
            }
            keystrokes += lineKeys;
            judgedTotal += judged;
            reached += Math.min(typed.length, target.length);
            const start = this.lineStart[index];
            if (start < 0)
                return;
            const end = this.committed[index] ? this.lineEnd[index] : now;
            const span = end - start;
            if (this.committed[index])
                lineSpeeds.push(lineKeys / (Math.max(TypingSession.MIN_LINE_MS, span) / 60000));
            else if (span >= TypingSession.MIN_LINE_MS)
                lineSpeeds.push(lineKeys / (span / 60000));
        });
        const elapsedMs = this.started ? Math.max(0, now - this.startedAt) : 0;
        const kpm = lineSpeeds.length ? Math.round(lineSpeeds.reduce((a, b) => a + b, 0) / lineSpeeds.length) : 0;
        const accuracy = this.totalChars ? Math.round((correct / this.totalChars) * 1000) / 10 : 0;
        const typedAccuracy = judgedTotal ? Math.round((correct / judgedTotal) * 1000) / 10 : 100;
        return { keystrokes, correctChars: correct, totalChars: this.totalChars, elapsedMs, kpm, accuracy: this.finished ? accuracy : typedAccuracy, progress: this.totalChars ? reached / this.totalChars : 0 };
    }
    result() {
        return { ...this.progress(0), rhythm: this.rhythm.summary(), blurs: this.blurs, log: this.log.slice() };
    }
}
TypingSession.MIN_LINE_MS = 1000;
class TypingReplay {
    static run(lines, log) {
        if (!Array.isArray(log) || !log.length || log.length > TypingReplay.MAX_EVENTS)
            return "기록 길이가 맞지 않아요";
        const session = new TypingSession(lines);
        const limits = lines.map((line) => Array.from(line).length + TypingReplay.LINE_SLACK);
        let last = 0;
        for (const event of log) {
            if (!Array.isArray(event))
                return "기록 모양이 맞지 않아요";
            const time = (value) => typeof value === "number" && Number.isInteger(value) && value >= last && value <= TypingReplay.MAX_MS ? value : null;
            const line = (value) => typeof value === "number" && Number.isInteger(value) && value >= 0 && value < lines.length ? value : null;
            switch (event[0]) {
                case 0:
                case 1: {
                    const at = time(event[1]);
                    if (at === null)
                        return "시간 순서가 맞지 않아요";
                    last = at;
                    if (event[0] === 0)
                        session.pressKey(at);
                    else
                        session.begin(at);
                    break;
                }
                case 2: {
                    const index = line(event[1]);
                    if (index === null || typeof event[2] !== "string" || Array.from(event[2]).length > limits[index])
                        return "입력한 줄이 맞지 않아요";
                    session.setLine(index, event[2]);
                    break;
                }
                case 3: {
                    const index = line(event[1]);
                    const at = time(event[2]);
                    if (index === null || at === null)
                        return "줄 넘김이 맞지 않아요";
                    last = at;
                    session.commitLine(index, at);
                    break;
                }
                case 4:
                    session.noteBlur();
                    break;
                default: return "알 수 없는 기록이 있어요";
            }
        }
        if (!session.finished)
            return "글을 끝까지 치지 않았어요";
        return session.result();
    }
}
TypingReplay.MAX_EVENTS = 40000;
TypingReplay.MAX_MS = 30 * 60 * 1000;
TypingReplay.LINE_SLACK = 2;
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
class TypingClassLabel {
    static of(accountName, classId) {
        const number = StudentNumber.parse(accountName);
        if (number)
            return number.grade + "학년 " + number.cls + "반";
        const match = /^([1-3])-([1-5])$/.exec(classId);
        return match ? match[1] + "학년 " + match[2] + "반" : "";
    }
    static who(row) { return row.c ? row.c + " " + row.n : row.n; }
}
class TypingAttemptCodec {
    static encode(attempt) {
        return { key: attempt.key, x: attempt.textId, t: attempt.kpm, a: attempt.accuracy, at: attempt.at, e: attempt.rhythm.events, m: attempt.rhythm.meanMs, d: attempt.rhythm.sdMs, n: attempt.rhythm.minMs, k: attempt.keystrokes, b: attempt.blurs };
    }
    static decode(row) {
        return { key: row.key, textId: row.x, kpm: row.t, accuracy: row.a, at: row.at, rhythm: { events: row.e ?? 0, meanMs: row.m ?? 0, sdMs: row.d ?? 0, minMs: row.n ?? 0 }, keystrokes: row.k ?? 0, blurs: row.b ?? 0 };
    }
    static list(raw) {
        const values = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.values(raw) : [];
        return values.filter((row) => !!row && typeof row === "object" && typeof row.x === "string").map((row) => TypingAttemptCodec.decode(row)).sort((a, b) => b.at - a.at);
    }
}
class AccountName {
    static person(name) { return name.replace(/^\s*[0-9]{5}\s*/, "").trim().slice(0, 20) || "학생"; }
}
class TypingClassId {
    static of(accountName, hint) {
        const number = StudentNumber.parse(accountName);
        const id = number ? number.classId : hint ?? "";
        return /^[1-3]-[1-5]$/.test(id) ? id : TypingClassId.NONE;
    }
}
TypingClassId.NONE = "none";
class TypingLedger {
    constructor() {
        this.bests = {};
        this.recent = { ko: [], en: [] };
        this.suspicions = {};
        this.voided = new Set();
    }
    static from(mine, review, board) {
        const ledger = new TypingLedger();
        ledger.voided = new Set(Object.entries(review ?? {}).filter(([, value]) => value === "void").map(([key]) => key));
        ledger.recent = { ko: TypingAttemptCodec.list(mine?.recent?.ko), en: TypingAttemptCodec.list(mine?.recent?.en) };
        Object.entries(mine?.best ?? {}).forEach(([textId, best]) => {
            if (!best || typeof best.kpm !== "number")
                return;
            if (!ledger.voided.has(best.key)) {
                ledger.bests[textId] = best;
                return;
            }
            const fallback = AssessmentAggregator.bestFrom(ledger.recent[TypingAssessmentRules.languageOf(textId)].filter((attempt) => attempt.textId === textId), ledger.voided);
            if (fallback)
                ledger.bests[textId] = fallback;
        });
        ledger.suspicions = board?.s ?? {};
        return ledger;
    }
    absorb(attempt) {
        const language = TypingAssessmentRules.languageOf(attempt.textId);
        this.recent[language] = [attempt, ...this.recent[language]].slice(0, TypingLedger.RECENT_SLOTS);
        const previous = this.bests[attempt.textId];
        const counted = TypingAssessmentRules.counts(attempt, language);
        const newBest = counted && (!previous || attempt.kpm > previous.kpm);
        if (newBest)
            this.bests[attempt.textId] = { key: attempt.key, kpm: attempt.kpm, accuracy: attempt.accuracy, at: attempt.at };
        return { counted, newBest, previousBest: previous ? previous.kpm : null };
    }
    absorbWatched(attempt) {
        const history = this.recent[TypingAssessmentRules.languageOf(attempt.textId)].slice();
        const result = this.absorb(attempt);
        const reasons = CheatSuspicionAnalyzer.check(attempt, history);
        if (reasons.length) {
            this.suspicions[attempt.key] = { x: attempt.textId, t: attempt.kpm, v: CheatSuspicionAnalyzer.recentAverage(history) ?? 0, r: reasons.join(","), at: attempt.at };
            this.suspicions = Object.fromEntries(Object.entries(this.suspicions).sort((a, b) => b[1].at - a[1].at).slice(0, TypingLedger.SUSPICION_KEEP));
        }
        return result;
    }
    boardRow(accountName, now) {
        const bests = {};
        Object.entries(this.bests).forEach(([textId, best]) => { bests[textId] = best.kpm; });
        const average = (list) => list.length ? Math.round(list.reduce((sum, attempt) => sum + attempt.kpm, 0) / list.length) : 0;
        return { n: accountName, at: now, b: bests, ka: average(this.recent.ko), ea: average(this.recent.en), s: this.suspicions };
    }
    writes(uid, classId, accountName, attempt, result, now) {
        const language = TypingAssessmentRules.languageOf(attempt.textId);
        const values = {
            ["users/" + uid + "/typing/recent/" + language]: this.recent[language].map(TypingAttemptCodec.encode),
            ["typingBoard/" + classId + "/" + uid]: this.boardRow(accountName, now)
        };
        if (result.newBest)
            values["users/" + uid + "/typing/best/" + attempt.textId] = this.bests[attempt.textId];
        return values;
    }
}
TypingLedger.RECENT_SLOTS = 20;
TypingLedger.SUSPICION_KEEP = 10;
