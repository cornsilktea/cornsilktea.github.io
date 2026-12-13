// 44번 타자 서버 검증(Cloud Functions submitTypingRecord) 검사 — 배포 없이 가짜 DB 로 함수를 돌린다.
// 먼저: cd functions; npm install; npm run compile   그다음: node tools/typing-server-unit.js
const fs = require("fs"), vm = require("vm"), path = require("path"), Module = require("module");
const root = path.join(__dirname, "..");
const fnRoot = path.join(root, "functions");

class FakeDatabase {
  constructor() { this.data = {}; }
  parts(at) { return String(at || "").split("/").filter(Boolean); }
  getAt(at) { return this.parts(at).reduce((node, key) => (node == null ? null : node[key] ?? null), this.data); }
  setAt(at, value) {
    const keys = this.parts(at);
    let node = this.data;
    keys.slice(0, -1).forEach((key) => { if (typeof node[key] !== "object" || node[key] === null) node[key] = {}; node = node[key]; });
    if (value === null || value === undefined) delete node[keys[keys.length - 1]]; else node[keys[keys.length - 1]] = JSON.parse(JSON.stringify(value));
  }
  ref(at = "") {
    const db = this;
    const snap = (value) => ({ exists: () => value !== null && value !== undefined, val: () => (value == null ? null : JSON.parse(JSON.stringify(value))) });
    return {
      get: async () => snap(db.getAt(at)),
      update: async (values) => { Object.entries(values).forEach(([key, value]) => db.setAt((at ? at + "/" : "") + key, value)); },
      transaction: async (fn) => {
        const next = fn(db.getAt(at));
        if (next !== undefined) db.setAt(at, next);
        return { committed: next !== undefined, snapshot: snap(db.getAt(at)) };
      }
    };
  }
}

const fakeDb = new FakeDatabase();
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "firebase-admin/app") return { initializeApp: () => ({}) };
  if (request === "firebase-admin/database") return { getDatabase: () => fakeDb };
  return originalLoad.call(this, request, parent, isMain);
};

const built = path.join(fnRoot, "lib", "functions", "src", "index.js");
if (!fs.existsSync(built)) { console.log("먼저 functions 폴더에서 npm install; npm run compile 를 실행하세요."); process.exit(1); }
const { submitTypingRecord } = require(built);

const names = ["TypingSession", "TypingReplay"];
const K = vm.runInNewContext(fs.readFileSync(path.join(root, "games/44.typing/44.typing-core.js"), "utf8") + "\n;({" + names.join(",") + "})", { Math, Set, Array, Number, String, Infinity, Object, JSON });
const texts = Object.fromEntries(["ko", "en"].flatMap((lang) => JSON.parse(fs.readFileSync(path.join(root, "games/44.typing/texts", lang + ".json"), "utf8")).map((t) => [t.id, t.lines])));

let passed = 0;
const failures = [];
function check(name, ok, detail) { if (ok) passed++; else failures.push(name + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }

class FakeTypist {
  static type(lines, gapMs, options = {}) {
    const s = new K.TypingSession(lines);
    let t = 1000.4;
    lines.forEach((line, index) => {
      const chars = Array.from(line);
      let typed = "";
      chars.forEach((char, i) => {
        s.pressKey(t);
        const wrong = options.typoEvery && (i + index) % options.typoEvery === 0;
        typed += wrong ? "#" : char;
        s.setLine(index, typed);
        t += gapMs + ((i * 37) % 23);
      });
      if (options.stopAt === index) return;
      s.pressKey(t);
      s.commitLine(index, t);
      t += gapMs;
    });
    return s;
  }
}

const student = (uid, name, email = uid + "@dongma.sen.ms.kr") => ({ uid, token: { email, email_verified: true, name } });
async function call(auth, data) {
  try { return { ok: true, value: await submitTypingRecord.run({ auth, data, rawRequest: {}, acceptsStreaming: false }) }; } catch (error) { return { ok: false, code: error.code, message: error.message }; }
}

(async () => {
  {
    const lines = texts["en-lastleaf"];
    const s = FakeTypist.type(lines, 180);
    const local = s.result();
    const replay = K.TypingReplay.run(lines, JSON.parse(JSON.stringify(local.log)));
    check("다시 계산한 타수가 화면과 같음", typeof replay === "object" && replay.kpm === local.kpm && replay.accuracy === local.accuracy, { local: local.kpm, replay: replay.kpm });
    check("키 간격 요약도 같음", JSON.stringify(replay.rhythm) === JSON.stringify(local.rhythm));

    const reply = await call(student("s1", "10313 홍길동"), { textId: "en-lastleaf", log: local.log, classHint: "" });
    check("정상 제출 성공", reply.ok, reply);
    if (reply.ok) {
      check("서버 타수 = 화면 타수", reply.value.attempt.t === local.kpm, [reply.value.attempt.t, local.kpm]);
      check("처음이라 새 최고", reply.value.newBest === true && reply.value.counted === true);
      check("우리 반 최고도 등록", reply.value.classBest && reply.value.classBest.t === local.kpm && reply.value.classBest.n === "홍길동", reply.value.classBest);
    }
    check("세계 신기록 등록(1학년 3반 홍길동)", fakeDb.getAt("typingWorldBest/en-lastleaf/c") === "1학년 3반" && fakeDb.getAt("typingWorldBest/en-lastleaf/n") === "홍길동", fakeDb.getAt("typingWorldBest/en-lastleaf"));
    check("세계 신기록을 답에 담아 돌려줌", reply.ok && reply.value.worldBest && reply.value.worldBest.t === local.kpm);
    check("계정 최고 저장",fakeDb.getAt("users/s1/typing/best/en-lastleaf/kpm") === local.kpm);
    check("최근 기록 저장", Array.isArray(fakeDb.getAt("users/s1/typing/recent/en")) && fakeDb.getAt("users/s1/typing/recent/en").length === 1);
    check("반 요약은 학번의 반(1-3)", fakeDb.getAt("typingBoard/1-3/s1/b/en-lastleaf") === local.kpm);
    check("마지막 제출 시각 기록", typeof fakeDb.getAt("users/s1/typing/last") === "number");

    const again = await call(student("s1", "10313 홍길동"), { textId: "en-lastleaf", log: local.log });
    check("곧바로 같은 기록을 또 내면 시간이 겹쳐 거절", !again.ok && again.code === "failed-precondition", again);
  }
  {
    fakeDb.setAt("users/s1/typing/last", Date.now() - 10 * 60 * 1000);
    const slow = FakeTypist.type(texts["en-lastleaf"], 300).result();
    const reply = await call(student("s1", "10313 홍길동"), { textId: "en-lastleaf", log: slow.log });
    check("느린 기록은 저장되지만 최고는 그대로", reply.ok && reply.value.newBest === false && reply.value.previousBest > slow.kpm, reply);
    check("느린 기록은 세계 신기록을 바꾸지 않음", fakeDb.getAt("typingWorldBest/en-lastleaf/t") === reply.value?.previousBest);
    check("최근 기록 2개",(fakeDb.getAt("users/s1/typing/recent/en") || []).length === 2);
  }
  {
    const lines = texts["ko-aegukga"];
    const half = FakeTypist.type(lines, 150, { stopAt: lines.length - 1 }).result();
    const reply = await call(student("s2", "10302 이서연"), { textId: "ko-aegukga", log: half.log });
    check("끝까지 안 친 기록은 거절", !reply.ok && reply.code === "invalid-argument", reply);
  }
  {
    const r = FakeTypist.type(texts["ko-aegukga"], 150).result();
    check("없는 글은 거절", !(await call(student("s2", "10302 이서연"), { textId: "ko-nothing", log: r.log })).ok);
    const outsider = await call(student("x1", "외부인", "x1@gmail.com"), { textId: "ko-aegukga", log: r.log });
    check("학교 계정이 아니면 거절", !outsider.ok && outsider.code === "permission-denied", outsider);
    const anonymous = await call(undefined, { textId: "ko-aegukga", log: r.log });
    check("로그인 안 하면 거절", !anonymous.ok && anonymous.code === "unauthenticated");
    const longLine = r.log.map((e) => (e[0] === 2 && e[1] === 0 ? [2, 0, e[2] + "가나다라마바"] : e));
    check("줄보다 훨씬 긴 입력은 거절", !(await call(student("s2", "10302 이서연"), { textId: "ko-aegukga", log: longLine })).ok);
    const lateKey = r.log.findIndex((e, i) => i > 10 && e[0] === 0);
    const backwards = r.log.map((e, i) => (i === lateKey ? [0, 0] : e));
    const tooLong = r.log.map((e, i) => (i === lateKey ? [0, 999999999] : e));
    check("30분 넘는 시간은 거절", !(await call(student("s2", "10302 이서연"), { textId: "ko-aegukga", log: tooLong })).ok);
    check("시간이 거꾸로 가면 거절", !(await call(student("s2", "10302 이서연"), { textId: "ko-aegukga", log: backwards })).ok);
    check("기록이 비면 거절", !(await call(student("s2", "10302 이서연"), { textId: "ko-aegukga", log: [] })).ok);
    check("모양이 틀리면 거절", !(await call(student("s2", "10302 이서연"), { textId: "ko-aegukga", log: "abc" })).ok);
  }
  {
    const r = FakeTypist.type(texts["ko-aegukga"], 120, { typoEvery: 6 }).result();
    const reply = await call(student("s3", "10305 박지후"), { textId: "ko-aegukga", log: r.log });
    check("정확도 92% 미만은 저장되지만 반영 안 됨", reply.ok && reply.value.counted === false && reply.value.attempt.a < 92, reply.ok ? reply.value.attempt.a : reply);
    check("반영 안 된 기록은 최고에 없음", fakeDb.getAt("users/s3/typing/best") === null);
    check("반영 안 된 기록은 반 최고에도 없음", fakeDb.getAt("typingClassBest/1-3/ko-aegukga") === null);
  }
  {
    const fast = FakeTypist.type(texts["ko-aegukga"], 100).result();
    const first = await call(student("s4", "10320 최유나"), { textId: "ko-aegukga", log: fast.log });
    const key = first.ok ? first.value.attempt.key : "";
    fakeDb.setAt("typingReview/s4/" + key, "void");
    fakeDb.setAt("users/s4/typing/last", Date.now() - 10 * 60 * 1000);
    const slower = FakeTypist.type(texts["ko-aegukga"], 200).result();
    const second = await call(student("s4", "10320 최유나"), { textId: "ko-aegukga", log: slower.log });
    check("무효 처리된 최고 뒤에는 낮은 기록이 새 최고", second.ok && second.value.newBest === true && fakeDb.getAt("users/s4/typing/best/ko-aegukga/kpm") === slower.kpm, second);
  }
  {
    const r = FakeTypist.type(texts["ko-aegukga"], 150).result();
    const reply = await call(student("s5", "김선생", "t@dongma.sen.ms.kr"), { textId: "ko-aegukga", log: r.log, classHint: "2-4" });
    check("학번이 없으면 반 링크의 반을 씀", reply.ok && fakeDb.getAt("typingBoard/2-4/s5/n") === "김선생", reply);
  }
  {
    const lines = texts["ko-aegukga"];
    const s = new K.TypingSession(lines);
    let t = 0;
    lines.forEach((line, index) => { s.pressKey(t); s.setLine(index, line); t += 50; s.commitLine(index, t); t += 50; });
    const reply = await call(student("s6", "10311 장도윤"), { textId: "ko-aegukga", log: s.result().log });
    check("한 줄을 통째로 넣은 기록은 사람이 못 내는 속도라 반영 안 됨", reply.ok && reply.value.counted === false, reply.ok ? reply.value.attempt : reply);
    check("통째로 넣은 기록은 확인 필요(키 수 부족)에 뜸", JSON.stringify(fakeDb.getAt("typingBoard/1-3/s6/s") || {}).includes("fewkeys"));
  }

  console.log("통과 " + passed + "개, 실패 " + failures.length + "개");
  failures.forEach((f) => console.log("  ✗ " + f));
  process.exit(failures.length ? 1 : 0);
})();
