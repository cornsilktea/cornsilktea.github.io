// 44번 낱말 영토전 규칙 엔진 단위 검사. 실행: node tools/territory-unit.js
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");
const files = ["44.typing-core.js", "44.typing-meteor-words.js", "44.typing-territory-rules.js"];
const context = vm.createContext({ Math, Set, Map, Array, Number, String, Object, JSON, Infinity, console });
vm.runInContext(files.map((f) => fs.readFileSync(path.join(root, "games/44.typing", f), "utf8")).join("\n") + "\n;this.T = { WordTerritoryRules, WordTerritoryMatch };", context);
const { WordTerritoryRules: Rules, WordTerritoryMatch: Match } = context.T;

let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) pass++; else { fail++; console.log("  실패: " + name + (detail === undefined ? "" : " — " + JSON.stringify(detail))); } };

class Board {
  static plain(match) { match.cells.forEach((cell) => { if (!cell.home) cell.kind = "plain"; }); match.refreshSight(); return match; }
  static claimCell(match, seat, index, now) { const text = match.display(seat, index); return text === null ? null : match.claim(seat, text, now); }
}

const m = Board.plain(new Match("ko", 7));
check("판 61칸", m.board.size === 61, m.board.size);
check("시작 칸 4개는 각자 본진", m.board.corners.every((c, seat) => m.cells[c].owner === seat && m.cells[c].home));
check("모서리 칸 이웃 3개", m.board.neighbors[m.board.corners[0]].length === 3);
const home0 = m.board.corners[0];
const near = m.board.neighbors[home0];
check("내 땅 옆 칸에만 낱말", near.every((n) => m.display(0, n) !== null) && m.display(0, home0) === null);
check("멀리 떨어진 칸은 안 보임", m.display(0, m.board.corners[2]) === null && m.display(0, m.board.at(0, 0)) === null);
const words = m.cells.filter((c) => !c.home).flatMap((c) => [c.word, c.easy]);
check("판 전체 낱말이 겹치지 않음", new Set(words).size === words.length);
check("빈 칸 낱말은 2~3글자", m.cells.filter((c) => !c.home && c.owner < 0).every((c) => [...c.word].length >= 2 && [...c.word].length <= 3));
check("틀린 낱말은 아무 일 없음", m.claim(0, "없는낱말", 1000) === null);
const target = near[0];
const event = Board.claimCell(m, 0, target, 1000);
check("낱말을 치면 그 칸 차지", event && event.kind === "claim" && m.cells[target].owner === 0);
check("남의 칸 낱말은 4~5글자", [...m.cells[target].word].length >= 4);
check("1번 자리에게는 안 보임(맞닿지 않음)", m.display(1, target) === null);
m.cells.forEach((c, i) => { if (!c.home && i !== target) { c.owner = -1; c.forgetShown(); } });
m.refreshSight();
const enemyView = m.board.neighbors[target].find((n) => !m.cells[n].home);
m.cells[enemyView].owner = 1; m.cells[enemyView].forgetShown();
m.refreshSight();
const before = m.display(1, target);
m.tick(1000 + Rules.WALL_MS);
check("10초 지키면 성벽(문장)", m.cells[target].wall && m.cells[target].word.includes(" "));
check("이미 보던 낱말은 성벽이 돼도 그대로", before !== null && m.display(1, target) === before, [before, m.display(1, target)]);
check("본진은 뺏을 수 없음", m.display(1, m.board.corners[0]) === null);

const s = Board.plain(new Match("ko", 11));
const a = s.board.at(3, -3);
s.cells[a].owner = 1; s.cells[a].heldAt = 0;
s.seats[1].shieldUntil = 5000;
const blocked = Board.claimCell(s, 0, a, 1000);
check("방패 중인 칸은 못 뺏음", blocked && blocked.kind === "blocked" && s.cells[a].owner === 1);
s.seats[1].shieldUntil = 0;
const stolen = Board.claimCell(s, 0, a, 6000);
check("방패가 끝나면 뺏음", stolen && stolen.kind === "steal" && stolen.from === 1);

const e = Board.plain(new Match("ko", 13));
const hole = e.board.at(0, 0);
const ring = e.board.neighbors[hole];
ring.slice(1).forEach((n) => { e.cells[n].owner = 0; });
const last = ring[0];
e.cells[e.board.neighbors[last].find((n) => n !== hole && e.cells[n].owner !== 0) ?? last].owner = 0;
e.refreshSight();
Board.claimCell(e, 0, last, 2000);
check("둘러싼 빈 칸은 저절로 내 것", e.cells[hole].owner === 0, e.cells[hole].owner);

const short = Board.plain(new Match("en", 17));
check("영어 낱말은 영문만", short.cells.filter((c) => !c.home).every((c) => /^[A-Za-z ,.'?!]+$/.test(c.word)));

const t = new Match("ko", 19);
for (let now = 0; now <= Rules.MATCH_MS; now += 500) t.tick(now);
const kinds = t.events.map((ev) => ev.kind);
check("별똥별은 꺼져 있음", !kinds.includes("meteorWarn") && !kinds.includes("meteor"));
check("1분에 끝남", Rules.MATCH_MS === 60000 && t.ended && kinds[kinds.length - 1] === "end");
check("성벽 문장 끝에 온점이 없음", t.cells.every((c) => !/\.$/.test(c.word) && !/\.$/.test(c.easy)));
const g = Board.plain(new Match("ko", 23));
const box = g.board.neighbors[g.board.corners[0]].find((n) => !g.cells[n].home);
g.cells[box].kind = "lucky";
g.refreshSight();
Board.claimCell(g, 0, box, 1000);
const grow = g.events.find((ev) => ev.kind === "luck");
check("행운 상자는 그 칸 둘레를 내 땅으로", grow && grow.size >= 1 && grow.cells.length > 0 && grow.cells.every((i) => g.cells[i].owner === 0), grow);
const rankShift = Rules.growWeights(4).map(([, w]) => w), rankTop = Rules.growWeights(1).map(([, w]) => w);
const widest = (list) => list[list.length - 1] / list.reduce((a, b) => a + b);
check("순위가 낮으면 넓게 퍼질 확률이 큼", widest(rankShift) > widest(rankTop), [rankShift, rankTop]);
const fixed = Board.plain(new Match("ko", 29));
const fixCell = fixed.board.neighbors[fixed.board.corners[0]].find((n) => !fixed.cells[n].home);
const fixText = fixed.display(0, fixCell);
fixed.cells[fixed.board.corners[1]].owner = 1;
fixed.seats.forEach((_, seat) => { if (seat) fixed.cells.forEach((c, i) => { if (!c.home && fixed.board.neighbors[i].includes(fixed.board.corners[seat])) c.owner = seat; }); });
fixed.refreshSight();
check("순위가 바뀌어도 보던 낱말은 그대로", fixed.display(0, fixCell) === fixText, [fixText, fixed.display(0, fixCell)]);
Rules.METEOR_ENABLED = true;
const sky = new Match("ko", 19);
for (let now = 0; now <= Rules.MATCH_MS; now += 500) sky.tick(now);
const skyKinds = sky.events.map((ev) => ev.kind);
check("별똥별을 켜면 예고 뒤 떨어짐", skyKinds.filter((k) => k === "meteorWarn").length === skyKinds.filter((k) => k === "meteor").length && skyKinds.includes("meteor"));
check("별똥별을 켜면 20초부터 20초마다", sky.events.filter((ev) => ev.kind === "meteor").map((ev) => ev.at).join(",") === "20000,40000");
Rules.METEOR_ENABLED = false;
const replay = new Match("ko", 19);
for (let now = 0; now <= Rules.MATCH_MS; now += 500) replay.tick(now);
check("같은 시드면 같은 판", JSON.stringify(replay.cells) === JSON.stringify(t.cells));

class LockstepCheck {
  static run(language, seed) {
    vm.runInContext("this.Bot = WordTerritoryBot; this.Rng = WordTerritoryRandom;", context);
    const host = new Match(language, seed), log = [];
    const bots = [0, 1, 2, 3].map((s) => new context.Bot(s, [300, 250, 200, 150][s], new context.Rng(seed + 7919 * (s + 1))));
    for (let now = 0; now <= Rules.MATCH_MS + 16 && !host.ended; now += 16) {
      const at = Math.min(now, Rules.MATCH_MS);
      const before = host.progressMark();
      host.tick(at);
      if (host.progressMark() !== before) log.push({ k: "t", at });
      if (host.ended) break;
      bots.forEach((bot) => {
        const plan = bot.plan;
        if (bot.step(host, at) && plan) log.push({ k: "c", p: bot.seat, w: plan.text, at });
      });
    }
    const copy = new Match(language, seed);
    log.forEach((entry) => { if (entry.k === "t") copy.tick(entry.at); else copy.claim(entry.p, entry.w, entry.at); });
    return { same: JSON.stringify(copy.cells) === JSON.stringify(host.cells) && JSON.stringify(copy.seats) === JSON.stringify(host.seats) && copy.events.length === host.events.length && copy.ended, log: log.length };
  }
}
[["ko", 3], ["ko", 41], ["en", 5], ["en", 77]].forEach(([language, seed]) => {
  const result = LockstepCheck.run(language, seed);
  check("기록만 다시 하면 방장과 같은 판(" + language + " " + seed + ")", result.same, result.log);
});

console.log("통과 " + pass + "개, 실패 " + fail + "개");
process.exitCode = fail ? 1 : 0;
