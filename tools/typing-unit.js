// 44번 타자 연습: 타수·점수·이상 판정 엔진 단위 검사. 실행: node tools/typing-unit.js
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");
const names = ["KeystrokeCounter", "KeyRhythmMeter", "TypingSession", "TypingAssessmentRules", "AssessmentScale", "AssessmentAggregator", "CheatSuspicionAnalyzer", "StudentNumber", "AttemptKey"];
const src = fs.readFileSync(path.join(root, "games/44.typing/44.typing-core.js"), "utf8") + "\n;({" + names.join(",") + "})";
const K = vm.runInNewContext(src, { Math, Set, Array, Number, String, Infinity, Object, JSON });
const { KeystrokeCounter, TypingSession, TypingAssessmentRules, AssessmentScale, AssessmentAggregator, CheatSuspicionAnalyzer, StudentNumber } = K;

let passed = 0;
const failures = [];
function check(name, ok, detail) { if (ok) passed++; else failures.push(name + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }

check("가 = 2타", KeystrokeCounter.ofChar("가") === 2);
check("각 = 3타", KeystrokeCounter.ofChar("각") === 3);
check("까 = 2타(Shift 안 셈)", KeystrokeCounter.ofChar("까") === 2);
check("과 = 3타(겹모음 2)", KeystrokeCounter.ofChar("과") === 3);
check("닭 = 4타(겹받침 2)", KeystrokeCounter.ofChar("닭") === 4);
check("있 = 3타(ㅆ 받침 1)", KeystrokeCounter.ofChar("있") === 3);
check("얘 = 2타", KeystrokeCounter.ofChar("얘") === 2);
check("ㄳ = 2타", KeystrokeCounter.ofChar("ㄳ") === 2);
check("영문·띄어쓰기·문장부호 1타", KeystrokeCounter.ofText("Hi, A!") === 6);
check("동해 물과 = 2+3+1+3+3", KeystrokeCounter.ofText("동해 물과") === 12, KeystrokeCounter.ofText("동해 물과"));
check("줄바꿈 1타", KeystrokeCounter.ofLines(["가", "나"]) === 5);

{
  const s = new TypingSession(["가나", "다"]);
  s.pressKey(0); s.setLine(0, "가나"); s.commitLine(0, 30000);
  s.setLine(1, "다"); s.pressKey(30000);
  const done = s.commitLine(1, 60000);
  const r = s.result();
  check("끝까지 치면 끝남", done && s.finished);
  check("정타 키 = 2+2+2(줄바꿈은 안 셈)", r.keystrokes === 6, r);
  check("줄마다 타수 평균: 첫 줄 30초 4타=8, 둘째 줄 30초 2타=4 → 6", r.kpm === 6, r);
  check("정확도 100", r.accuracy === 100, r);
}
{
  const s = new TypingSession(["가나다라"]);
  s.pressKey(0); s.setLine(0, "가너다");
  s.commitLine(0, 60000);
  const r = s.result();
  check("남은 오타는 타수에 안 넣음", r.keystrokes === 4, r);
  check("정확도 = 맞은 글자 / 원문 글자(끝까지 안 친 글자 포함)", r.accuracy === 50, r);
}
{
  const s = new TypingSession(["가나"]);
  s.pressKey(0); s.setLine(0, "가너"); s.setLine(0, "가"); s.setLine(0, "가나");
  s.commitLine(0, 60000);
  check("백스페이스로 고친 글자는 맞은 것", s.result().accuracy === 100 && s.result().keystrokes === 4, s.result());
}
{
  const s = new TypingSession(["가나다"]);
  s.pressKey(0); s.setLine(0, "가나닥");
  const p = s.progress(30000, 1);
  check("조합 중인 마지막 글자는 판정하지 않음", p.keystrokes === 4 && p.accuracy === 100, p);
}

const ko = TypingAssessmentRules.DEFAULT_SCALE.ko, en = TypingAssessmentRules.DEFAULT_SCALE.en;
[[310, 20], [300, 20], [299, 19], [290, 19], [289, 18], [220, 12], [219, 11], [210, 11], [209, 10], [100, 10], [0, 10]].forEach(([v, s]) => check("한글 " + v + "타 → " + s + "점", AssessmentScale.score(v, ko) === s, AssessmentScale.score(v, ko)));
[[150, 10], [149, 9], [140, 9], [139, 8], [109, 5], [100, 5], [99, 4], [10, 4]].forEach(([v, s]) => check("영어 " + v + "타 → " + s + "점", AssessmentScale.score(v, en) === s, AssessmentScale.score(v, en)));
check("기록 없음 → 점수 없음", AssessmentScale.score(null, ko) === null);

{
  const best = (kpm, accuracy) => ({ key: "k" + kpm, kpm, accuracy, at: 1 });
  const bests = { a: best(300, 95), b: best(200, 99), c: best(500, 91), e: undefined };
  const avg = AssessmentAggregator.average(["a", "b", "c", "d", "e"], bests);
  check("유효 기록 있는 글만 평균(92% 미만·없는 글 제외)", avg.average === 250 && avg.used === 2 && avg.total === 5, avg);
  check("한 편도 없으면 평균 없음", AssessmentAggregator.average(["x"], {}).average === null);
  const attempt = (key, kpm, accuracy, blurs = 0) => ({ key, textId: "ko-x", kpm, accuracy, at: 1, rhythm: { events: 0, meanMs: 0, sdMs: 0, minMs: 0 }, keystrokes: 0, blurs });
  const pool = [attempt("a1", 400, 95), attempt("a2", 350, 93), attempt("a3", 500, 80), attempt("a4", 600, 99, 5)];
  check("무효 처리된 기록을 빼면 다음 최고 기록", AssessmentAggregator.bestFrom(pool, new Set(["a1"])).kpm === 350);
  check("정확도·화면 이탈 기준 미달은 최고 기록 아님", AssessmentAggregator.bestFrom(pool, new Set()).kpm === 400);
}

{
  const rhythm = (events, meanMs, sdMs) => ({ events, meanMs, sdMs, minMs: 40 });
  const attempt = (kpm, r, keystrokes) => ({ key: "x", textId: "ko-x", kpm, accuracy: 98, at: 1, rhythm: r, keystrokes, blurs: 0 });
  const history = [120, 130, 140].map((k) => attempt(k, rhythm(500, 200, 120), 500));
  check("평소 130타인데 270타 → 의심", CheatSuspicionAnalyzer.check(attempt(270, rhythm(600, 200, 120), 600), history).includes("spike"));
  check("평소 130타인데 180타 → 정상", CheatSuspicionAnalyzer.check(attempt(180, rhythm(600, 200, 120), 600), history).length === 0);
  check("기록이 3개 미만이면 급상승 판정 안 함", !CheatSuspicionAnalyzer.check(attempt(400, rhythm(600, 200, 120), 600), history.slice(0, 2)).includes("spike"));
  check("키 간격이 너무 고르면 의심", CheatSuspicionAnalyzer.check(attempt(150, rhythm(600, 150, 10), 600), []).includes("steady"));
  check("키 입력이 글자보다 적으면 의심", CheatSuspicionAnalyzer.check(attempt(150, rhythm(100, 150, 90), 600), []).includes("fewkeys"));
  check("최고가 평균의 2배", CheatSuspicionAnalyzer.bestVersusAverage(270, 130) && !CheatSuspicionAnalyzer.bestVersusAverage(250, 130));
}

{
  const n = StudentNumber.parse("10313 홍길동");
  check("학번 10313 → 1학년 3반 13번", n && n.label === "1학년 3반 13번" && n.classId === "1-3", n && n.label);
  check("학번 없는 이름은 null", StudentNumber.parse("홍길동") === null);
}

{
  for (const lang of ["ko", "en"]) {
    const list = JSON.parse(fs.readFileSync(path.join(root, "games/44.typing/texts/" + lang + ".json"), "utf8"));
    check(lang + " 글 수", list.length === (lang === "ko" ? 13 : 10), list.length);
    list.forEach((t) => {
      check(t.id + " 아이디 모양", new RegExp("^" + lang + "-[a-z0-9]+$").test(t.id));
      check(t.id + " 타수 기록 일치", KeystrokeCounter.ofLines(t.lines) === t.keystrokes);
      check(t.id + " 출처 있음", typeof t.source === "string" && t.source.startsWith("https://"));
      if (lang === "en") check(t.id + " 영문은 ASCII 만", t.lines.every((l) => /^[\x20-\x7e]*$/.test(l)), t.lines.find((l) => !/^[\x20-\x7e]*$/.test(l)));
      else check(t.id + " 한자·옛한글 없음", t.lines.every((l) => !/[㐀-鿿ᄀ-ᇿ]/.test(l)), t.lines.find((l) => /[㐀-鿿ᄀ-ᇿ]/.test(l)));
    });
  }
}

console.log("통과 " + passed + "개, 실패 " + failures.length + "개");
failures.forEach((f) => console.log("  실패: " + f));
process.exit(failures.length ? 1 : 0);
