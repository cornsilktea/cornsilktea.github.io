const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");
const files = ["common/match-kit.js", "common/account-match-kit.js", "common/account-stats.js", "common/lan-tree.js", "games/30.team-battle/30.team-battle-match-store.js", "games/30.team-battle/30.team-battle-replay.js", "games/30.team-battle/30.team-battle-replay-library.js"];
const names = ["TeamBattleArchive", "ReplayLibraryLoader", "ReplayLibraryFilter", "ReplayLibraryRow", "ReplayLibraryPager", "ReplayKeepRule", "ReplayAudience", "ReplayCleaner", "ReplayCleanerPanel"];
const src = files.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") + "\n;({" + names.join(",") + "})";
const fakeStorage = { data: {}, getItem(k) { return this.data[k] === undefined ? null : this.data[k]; }, setItem(k, v) { this.data[k] = String(v); } };
const K = vm.runInNewContext(src, { Event, CustomEvent, localStorage: fakeStorage, console, Math, Set, Map, Array, Object, Number, String, JSON, isFinite, Date, Promise, window: { dispatchEvent: () => true, addEventListener: () => {}, localStorage: fakeStorage, setTimeout: (fn) => { fn(); return 0; } } });

let passed = 0;
const failures = [];
function check(name, ok, detail) { if (ok) passed++; else failures.push(name + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }

const CHARS = ["warrior", "knight", "ranger", "mage", "rogue", "necro"];
const CLASSES = ["1-1", "1-2", "2-3", "3-5"];
function lineOf(i, n) {
  const ai = n % 7 === 0 && i === 5;
  return { uid: ai ? "" : "u" + i, cls: ai ? "" : CLASSES[(n + i) % CLASSES.length], name: ai ? "AI_" + i : "학생" + ((n * 6 + i) % 97), team: i < 3 ? 0 : 1, char: CHARS[(n + i * 2) % CHARS.length],
    kills: i, deaths: 1, assists: 0, dmg: 100, heal: 0, blocked: 0, stun: 0, slow: 0, slowWeight: 0, left: false, ai };
}
const TOTAL = 3500;
const START = K.ReplayLibraryLoader.FIRST_REPLAY_AT;
const BEFORE_REPLAY = 200;
const archive = {};
for (let n = 0; n < TOTAL; n++) {
  const players = [0, 1, 2, 3, 4, 5].map((i) => lineOf(i, n));
  const stored = K.TeamBattleArchive.encode({ mode: "cup", winnerTeam: n % 5 === 0 ? -1 : n % 2, players, score: [n % 9, (n + 3) % 9], teamNames: n % 3 === 0 ? { blue: "1반", red: "2반" } : null, build: 20261212 }, START + n * 10);
  if (n % 4 === 0) stored.rp = 1;
  archive["k" + n] = stored;
}
for (let n = 0; n < BEFORE_REPLAY; n++) archive["old" + n] = Object.assign({}, archive.k1, { at: START - 1 - n });
archive.broken = { v: 99, at: START + 5 };

const calls = [];
const io = {
  query(p, params) {
    calls.push(params);
    const limit = Number((/limitToLast=(\d+)/.exec(params) || [])[1] || 0);
    const endAt = /endAt=(-?\d+)/.exec(params);
    const startAt = Number((/startAt=(\d+)/.exec(params) || [])[1] || 0);
    const rows = Object.keys(archive).filter((key) => archive[key].at >= startAt).filter((key) => !endAt || archive[key].at <= Number(endAt[1])).sort((a, b) => archive[a].at - archive[b].at);
    const out = {};
    rows.slice(Math.max(0, rows.length - limit)).forEach((key) => { out[key] = archive[key]; });
    return Promise.resolve(p === K.TeamBattleArchive.ROOT ? JSON.parse(JSON.stringify(out)) : null);
  }
};

(async () => {
  const loader = new K.ReplayLibraryLoader(io);
  const sizes = [];
  while (loader.hasOlder && sizes.length < 10) { await loader.loadMore(); sizes.push(loader.matches.length); }
  check("1000경기씩 불러오기: 1000 → 2000 → 3000 → 3500", JSON.stringify(sizes) === JSON.stringify([1000, 2000, 3000, 3500]), sizes);
  check("첫 요청에는 endAt 이 없다", calls[0] === 'orderBy="at"&startAt=' + START + '&limitToLast=1000', calls[0]);
  check("다음 요청은 가장 오래된 경기 at-1 까지", calls[1] === 'orderBy="at"&startAt=' + START + '&limitToLast=1000&endAt=' + (START + 2500 * 10 - 1), calls[1]);
  check("마지막에 더 오래된 경기가 없다", loader.hasOlder === false);
  check("최신순 정렬", loader.matches.every((m, i, all) => !i || all[i - 1].at >= m.at));
  check("겹친 경기·모르는 판 없음", new Set(loader.matches.map((m) => m.id)).size === 3500 && !loader.matches.some((m) => m.id === "broken"));
  check("녹화 시작 전 경기는 받지 않는다", !loader.matches.some((m) => m.at < START));
  check("목록에는 녹화(rp)가 있는 경기만", loader.replayable.length === 875 && loader.replayable.every((m) => m.replay));

  const total = (filter) => loader.matches.filter((m) => filter.matches(m)).length;
  const brute = (cls, ch, text) => loader.matches.filter((m) =>
    (!cls || m.players.some((l) => !l.ai && l.cls === cls)) && (!ch || m.players.some((l) => l.char === ch)) && (!text || m.players.some((l) => !l.ai && l.name.indexOf(text) >= 0))).length;
  const filter = new K.ReplayLibraryFilter();
  check("필터 없음 = 전체", total(filter) === 3500 && !filter.active());
  filter.cls = "2-3";
  check("반 필터", total(filter) === brute("2-3", "", "") && total(filter) > 0, total(filter));
  filter.char = "mage";
  check("반 + 캐릭터", total(filter) === brute("2-3", "mage", ""), total(filter));
  filter.text = "학생1";
  check("반 + 캐릭터 + 이름", total(filter) === brute("2-3", "mage", "학생1") && filter.active(), total(filter));
  const aiOnly = new K.ReplayLibraryFilter();
  aiOnly.text = "AI_5";
  check("이름 검색은 AI 를 찾지 않는다", total(aiOnly) === 0);
  const nobody = new K.ReplayLibraryFilter();
  nobody.text = "없는이름";
  check("조건에 맞는 경기 0개", total(nobody) === 0);

  check("한 쪽 50경기", K.ReplayLibraryPager.slice(loader.matches, 0).length === 50 && K.ReplayLibraryPager.slice(loader.matches, 69).length === 50 && K.ReplayLibraryPager.slice(loader.matches, 70).length === 0);
  check("쪽 수", K.ReplayLibraryPager.pageCount(3500) === 70 && K.ReplayLibraryPager.pageCount(0) === 1 && K.ReplayLibraryPager.pageCount(51) === 2);
  check("1쪽뿐이면 쪽 단추 없음", K.ReplayLibraryPager.html(0, 30) === "");
  const pager = K.ReplayLibraryPager.html(10, 3500);
  check("쪽 단추: 이전·처음·끝·다음", pager.indexOf('data-page="9"') >= 0 && pager.indexOf('data-page="0"') >= 0 && pager.indexOf('data-page="69"') >= 0 && pager.indexOf('data-page="11"') >= 0 && pager.indexOf('class="on">11<') >= 0);

  const named = loader.matches.find((m) => m.teamNames && m.winner === 0);
  const draw = loader.matches.find((m) => m.winner === -1);
  check("이긴 팀 이름은 반 이름", K.ReplayLibraryRow.outcomeText(named) === "1반 승", K.ReplayLibraryRow.outcomeText(named));
  check("무승부", K.ReplayLibraryRow.outcomeText(draw) === "무승부");
  const plain = loader.matches.find((m) => !m.teamNames && m.winner === 1);
  check("반 이름이 없으면 레드팀", K.ReplayLibraryRow.outcomeText(plain) === "레드팀 승");
  const withReplay = K.ReplayLibraryRow.html(loader.matches.find((m) => m.replay), 3, (id) => id);
  check("▶ 다시보기 단추", withReplay.indexOf('data-replay="3"') >= 0 && withReplay.indexOf("▶ 다시보기") >= 0);
  const escaped = K.ReplayLibraryRow.html(Object.assign({}, named, { players: named.players.map((l, i) => (i ? l : Object.assign({}, l, { name: "<b>x" }))) }), 0, (id) => id);
  check("이름은 HTML 로 해석하지 않는다", escaped.indexOf("<b>x") < 0 && escaped.indexOf("&lt;b&gt;x") >= 0);

  const empty = new K.ReplayLibraryLoader({ query: () => Promise.resolve(null) });
  await empty.loadMore();
  check("빈 보관소", empty.matches.length === 0 && empty.hasOlder === false);

  const seat = (team, isAI) => ({ team, isAI: !!isAI });
  const recorded = (players, ev) => ({ init: { players }, ev: ev || [] });
  check("AI·관전자는 사람 수에서 뺀다", K.ReplayAudience.humanCount(recorded({ a: seat("blue"), b: seat("red"), c: seat("red", true), d: seat("spec") })) === 2);
  check("중간에 나간 사람도 센다", K.ReplayAudience.humanCount(recorded({ a: seat("blue"), b: seat("red"), c: seat("red") }, [[10, "players/c", null]])) === 3);
  check("같은 사람을 두 번 세지 않는다", K.ReplayAudience.humanCount(recorded({ a: seat("blue") }, [[10, "players/a", seat("blue")]])) === 1);
  check("3명부터 저장한다", !K.ReplayKeepRule.keeps(1) && !K.ReplayKeepRule.keeps(2) && K.ReplayKeepRule.keeps(3));

  const small = {}, dropped = [];
  [1, 2, 3, 6].forEach((humans) => {
    const players = [0, 1, 2, 3, 4, 5].map((i) => Object.assign(lineOf(i, 1), i < humans ? { ai: false } : { ai: true, uid: "", cls: "" }));
    small["h" + humans] = Object.assign(K.TeamBattleArchive.encode({ mode: "cup", winnerTeam: 0, players, score: [1, 0], build: 1 }, START + humans), { rp: 1 });
  });
  small.noReplay = Object.assign({}, small.h1);
  delete small.noReplay.rp;
  let broken = true;
  const cleanIo = {
    query: () => Promise.resolve(JSON.parse(JSON.stringify(small))),
    dropReplay: (key) => key === "h2" && broken ? Promise.reject(new Error("500")) : (dropped.push(key), Promise.resolve()),
    patch: (values) => { Object.keys(values).forEach((p) => { const [key, field] = p.split("/").slice(-2); if (field === "rp" && values[p] === null) delete small[key].rp; }); return Promise.resolve(); }
  };
  const button = {}, msg = {};
  let answer = false, asked = "", reloaded = 0;
  const panel = new K.ReplayCleanerPanel(cleanIo, { button, msg }, (text) => { asked = text; return answer; }, () => { reloaded++; return Promise.resolve(); });
  await panel.run();
  check("취소하면 아무것도 지우지 않는다", asked.indexOf("다시보기 2개") >= 0 && !dropped.length && small.h1.rp === 1 && !button.disabled, asked);
  answer = true;
  await panel.run();
  check("파일을 못 지운 판은 표시를 남긴다", small.h2.rp === 1 && small.h1.rp === undefined && msg.textContent.indexOf("1개는 지우지 못했어요") >= 0, msg.textContent);
  broken = false;
  await panel.run();
  check("다시 누르면 남은 것만 지운다", small.h2.rp === undefined && JSON.stringify(dropped) === '["h1","h2"]' && reloaded === 2, dropped);
  check("3명 이상 판과 경기 결과는 남는다", small.h3.rp === 1 && small.h6.rp === 1 && Object.keys(small).length === 5);
  await panel.run();
  check("지울 것이 없으면 안내만 한다", msg.textContent === K.ReplayCleanerPanel.NOTHING);

  console.log("통과 " + passed + " / " + (passed + failures.length));
  failures.forEach((f) => console.log("실패: " + f));
  process.exit(failures.length ? 1 : 0);
})();
