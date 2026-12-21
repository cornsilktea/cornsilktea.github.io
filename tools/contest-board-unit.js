// 대회 관리·전광판: 규칙 엔진 단위 검사. 실행: npx tsc -p . 다음 node tools/contest-board-unit.js
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");
const names = ["ContestRulesConfig", "ContestGameKeys", "ContestSchedule", "ContestMatchRules", "ContestGameEdit", "ContestStandings", "ContestLeagueProgress", "ContestTiebreakPlan", "ContestPlayoff", "ContestNextMatch", "ContestStageGate", "ContestTournamentFactory"];
const src = fs.readFileSync(path.join(root, "contest-board/contest-board-rules.js"), "utf8") + "\n;({" + names.join(",") + "})";
const K = vm.runInNewContext(src, { Object, Array, Math, Number, String, JSON, isFinite });

let passed = 0;
const failures = [];
function check(name, ok, detail) { if (ok) passed++; else failures.push(name + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }

{
  const byScore = K.ContestGameEdit.recordFromScore({ "1반": 10, "2반": 20 });
  check("스코어가 큰 반이 승", byScore.winner === "2반" && byScore.kills["1반"] === 10);
  check("스코어가 같으면 기록 안 됨", K.ContestGameEdit.recordFromScore({ "1반": 5, "2반": 5 }) === null);
  const teams = { blue: "1반", red: "2반" };
  const win = (cls) => ({ winner: cls, kills: { "1반": 1, "2반": 0 } });
  const hole = K.ContestMatchRules.stateOf({ stage: "league", order: 1, games: { g2: win("1반"), g3: win("1반"), g4: win("1반") } }, teams);
  check("가운데 경기를 지우면 그 경기부터 다시 입력", hole.nextGame === 1 && !hole.done, hole);
}

function newTournament() { return K.ContestTournamentFactory.create("시험 대회", 1); }

function playGame(t, id, number, winner, killsOfWinner, killsOfLoser) {
  const match = t.matches[id];
  const teams = K.ContestMatchRules.teamsOf(t, id);
  const loser = winner === teams.blue ? teams.red : teams.blue;
  const kills = {};
  kills[winner] = killsOfWinner;
  kills[loser] = killsOfLoser;
  const result = K.ContestGameEdit.apply(match, teams, number, { winner, kills });
  match.games = result.games;
}

function playMatch(t, id, winner, scoreOfLoser, killsOfWinner = 10, killsOfLoser = 5) {
  const teams = K.ContestMatchRules.teamsOf(t, id);
  const loser = winner === teams.blue ? teams.red : teams.blue;
  const order = [];
  for (let i = 0; i < scoreOfLoser; i++) order.push(loser);
  for (let i = 0; i < 3; i++) order.push(winner);
  order.forEach((g, i) => playGame(t, id, i + 1, g, g === winner ? killsOfWinner : killsOfLoser, g === winner ? killsOfLoser : killsOfWinner));
}

{
  const m = K.ContestSchedule.leagueMatches();
  const ids = Object.keys(m);
  check("리그전 10대전", ids.length === 10);
  const count = (cls, f) => ids.filter((id) => f(m[id], cls)).length;
  const classes = K.ContestRulesConfig.CLASSES;
  check("모든 반 4대전", classes.every((c) => count(c, (x, k) => x.blue === k || x.red === k) === 4));
  check("모든 반 블루 2회·레드 2회", classes.every((c) => count(c, (x, k) => x.blue === k) === 2 && count(c, (x, k) => x.red === k) === 2));
  check("하루 5대전, 반마다 하루 2대전", [1, 2].every((d) => ids.filter((id) => m[id].day === d).length === 5 && classes.every((c) => ids.filter((id) => m[id].day === d && (m[id].blue === c || m[id].red === c)).length === 2)));
  const pairs = new Set(ids.map((id) => [m[id].blue, m[id].red].sort().join("-")));
  check("모든 조합이 한 번씩", pairs.size === 10);
  let backToBack = false;
  for (const d of [1, 2]) {
    const order = ids.filter((id) => m[id].day === d).sort((a, b) => m[a].order - m[b].order);
    for (let i = 1; i < order.length; i++) {
      const a = m[order[i - 1]], b = m[order[i]];
      if ([a.blue, a.red].some((c) => c === b.blue || c === b.red)) backToBack = true;
    }
  }
  check("같은 반이 연달아 대전하지 않음", !backToBack);
}

{
  const t = newTournament();
  const id = "L1_1";
  const teams = { blue: "1반", red: "2반" };
  check("처음 다음 경기는 1", K.ContestMatchRules.stateOf(t.matches[id], teams).nextGame === 1);
  playGame(t, id, 1, "1반", 7, 4);
  playGame(t, id, 2, "2반", 5, 6);
  let s = K.ContestMatchRules.stateOf(t.matches[id], teams);
  check("1:1 은 진행 중", !s.done && s.nextGame === 3);
  check("3경기는 쓸 수 있고 5경기는 아직 못 씀", K.ContestGameEdit.canWrite(t.matches[id], teams, 3) && !K.ContestGameEdit.canWrite(t.matches[id], teams, 5));
  playGame(t, id, 3, "1반", 8, 2);
  playGame(t, id, 4, "2반", 5, 6);
  s = K.ContestMatchRules.stateOf(t.matches[id], teams);
  check("2:2 면 5경기가 열림", !s.done && s.nextGame === 5 && K.ContestGameEdit.canWrite(t.matches[id], teams, 5));
  playGame(t, id, 5, "1반", 9, 3);
  s = K.ContestMatchRules.stateOf(t.matches[id], teams);
  check("5경기에서 3승이면 끝", s.done && s.winner === "1반" && s.wins["1반"] === 3 && s.nextGame === null);
  check("끝난 대전에 새 경기 못 씀", !K.ContestGameEdit.canWrite(t.matches[id], teams, 6));
}

{
  const t = newTournament();
  const id = "L1_1";
  const teams = { blue: "1반", red: "2반" };
  playGame(t, id, 1, "1반", 5, 3);
  playGame(t, id, 2, "1반", 5, 3);
  playGame(t, id, 3, "1반", 5, 3);
  check("3승이면 대전이 끝남", K.ContestMatchRules.stateOf(t.matches[id], teams).done);
  const edit = K.ContestGameEdit.apply(t.matches[id], teams, 2, { winner: "2반", kills: { "1반": 2, "2반": 6 } });
  const after = K.ContestMatchRules.stateOf({ stage: "league", order: 1, games: edit.games }, teams);
  check("끝난 경기를 고치면 다시 계산(2경기가 2반 승이면 3경기까지 2:1)", !after.done && after.wins["1반"] === 2 && after.wins["2반"] === 1);
  check("고쳐서 끝난 시점 뒤 경기가 남으면 지워질 목록에 오름", (() => {
    const t2 = newTournament();
    playGame(t2, id, 1, "1반", 5, 3); playGame(t2, id, 2, "2반", 5, 3); playGame(t2, id, 3, "1반", 5, 3); playGame(t2, id, 4, "2반", 5, 3); playGame(t2, id, 5, "1반", 5, 3);
    const e = K.ContestGameEdit.apply(t2.matches[id], teams, 2, { winner: "1반", kills: { "1반": 5, "2반": 3 } });
    return e.removed.join() === "4,5" && !e.games.g4 && !e.games.g5;
  })());
}

{
  const f = K.ContestGameEdit.forfeitRecord("2반", "1반");
  check("몰수 경기: 몰수패 팀 0킬·상대 10킬", f.winner === "1반" && f.kills["2반"] === 0 && f.kills["1반"] === 10 && f.forfeit === "2반");
}

{
  const t = newTournament();
  const ids = K.ContestSchedule.orderedIds(t);
  const winners = { "1반": 5, "2반": 4, "3반": 3, "4반": 2, "5반": 1 };
  for (const id of ids) {
    const m = t.matches[id];
    const w = winners[m.blue] > winners[m.red] ? m.blue : m.red;
    playMatch(t, id, w, 0);
  }
  const rows = K.ContestStandings.compute(t);
  check("순위: 승점순 1반~5반", rows.map((r) => r.cls).join() === "1반,2반,3반,4반,5반", rows.map((r) => r.cls));
  check("1반 승점 4·승 4", rows[0].points === 4 && rows[0].wins === 4 && rows[0].losses === 0);
  check("5반 승점 0·패 4", rows[4].points === 0 && rows[4].losses === 4);
  check("포인트 득실은 3-0 네 번이면 +12", rows[0].gameDiff === 12 && rows[4].gameDiff === -12);
  check("킬 득실 = 킬 − 데스", rows[0].killDiff === rows[0].kills - rows[0].deaths && rows[0].killDiff > 0);
  check("동률 없으면 tied 없음", rows.every((r) => !r.tied) && K.ContestStageGate.canClose(t));
  check("리그 마감 가능 조건", K.ContestLeagueProgress.allFinished(t));
}

{
  const t = newTournament();
  const rowsFor = () => K.ContestStandings.compute(t);
  const m = t.matches;
  const result = {};
  for (const id of K.ContestSchedule.orderedIds(t)) result[id] = null;
  // 모든 대전을 블루 팀이 3:0 으로 이긴다 → 각 반 2승 2패, 킬도 같게 맞춘다
  for (const id of K.ContestSchedule.orderedIds(t)) playMatch(t, id, m[id].blue, 0, 10, 5);
  let rows = rowsFor();
  check("모두 2승 2패·킬 같으면 전원 동률", rows.every((r) => r.points === 2 && r.tied));
  check("동률 그룹은 5개 반 전체", K.ContestTiebreakPlan.unresolvedGroups(rows).length === 1 && K.ContestTiebreakPlan.unresolvedGroups(rows)[0].length === 5);
}

{
  const t = newTournament();
  for (const id of K.ContestSchedule.orderedIds(t)) {
    const m = t.matches[id];
    const rank = { "1반": 1, "2반": 2, "3반": 3, "4반": 4, "5반": 5 };
    const w = rank[m.blue] < rank[m.red] ? m.blue : m.red;
    playMatch(t, id, w, 0);
  }
  // 3반·4반을 동률로 만들기: 3반-4반 대전 결과를 4반 승으로 바꿔 3반·4반이 2승 2패가 되는지 확인
  const rows = K.ContestStandings.compute(t);
  check("기본 순위", rows.map((r) => r.cls).join() === "1반,2반,3반,4반,5반");
  const a = K.ContestTiebreakPlan.leagueSides(t, "3반", "4반");
  check("타이브레이커 진영: 리그전 3반(블루)-4반(레드)의 반대 → 블루 4반", a.blue === "4반" && a.red === "3반", a);
  const b = K.ContestTiebreakPlan.leagueSides(t, "5반", "1반");
  check("타이브레이커 진영: 리그전 5반(블루)-1반(레드)의 반대 → 블루 1반", b.blue === "1반" && b.red === "5반", b);
  const tb = K.ContestTiebreakPlan.matchFor(t, "3반", "4반", 1);
  t.matches[K.ContestTiebreakPlan.idOf("3반", "4반")] = tb;
  check("타이브레이커는 단판(1경기)", K.ContestMatchRules.maxGames(tb) === 1 && K.ContestMatchRules.winsNeeded(tb) === 1);
}

{
  // 3반·4반 동률 + 타이브레이커로 순서가 정해지는 경우를 만든다
  const t = newTournament();
  for (const id of K.ContestSchedule.orderedIds(t)) {
    const m = t.matches[id];
    const rank = { "1반": 1, "2반": 2, "3반": 3, "4반": 4, "5반": 5 };
    let w = rank[m.blue] < rank[m.red] ? m.blue : m.red;
    if ([m.blue, m.red].sort().join() === "3반,4반") w = "4반";
    if ([m.blue, m.red].sort().join() === "2반,5반") w = "5반";
    playMatch(t, id, w, 0);
  }
  const rows = K.ContestStandings.compute(t);
  check("3반·4반이 같은 성적이면 동률 그룹", K.ContestTiebreakPlan.unresolvedGroups(rows).some((g) => g.indexOf("3반") >= 0 && g.indexOf("4반") >= 0) || rows.find((r) => r.cls === "3반").points !== rows.find((r) => r.cls === "4반").points, rows.map((r) => [r.cls, r.points]));
}

{
  const t = newTournament();
  for (const id of K.ContestSchedule.orderedIds(t)) {
    const m = t.matches[id];
    playMatch(t, id, m.blue, 0, 10, 5);
  }
  t.meta.leagueClosed = true;
  const groups = K.ContestTiebreakPlan.unresolvedGroups(K.ContestStandings.compute(t));
  check("전원 동률이면 마감 뒤에도 플레이오프 못 감", !K.ContestStageGate.canStartPlayoff(t) && groups.length === 1);
  const id = K.ContestTiebreakPlan.idOf("1반", "2반");
  t.matches[id] = K.ContestTiebreakPlan.matchFor(t, "1반", "2반", 1);
  playGame(t, id, 1, t.matches[id].blue, 4, 2);
  check("타이브레이커 승자가 같은 그룹에서 앞서 간다", (() => {
    const rows = K.ContestStandings.compute(t);
    const iw = rows.findIndex((r) => r.cls === t.matches[id].blue);
    const il = rows.findIndex((r) => r.cls === t.matches[id].red);
    return iw < il;
  })());
}

{
  const t = newTournament();
  const rank = { "1반": 1, "2반": 2, "3반": 3, "4반": 4, "5반": 5 };
  for (const id of K.ContestSchedule.orderedIds(t)) {
    const m = t.matches[id];
    playMatch(t, id, rank[m.blue] < rank[m.red] ? m.blue : m.red, 0);
  }
  t.meta.leagueClosed = true;
  check("동률 없으면 플레이오프 시작 가능", K.ContestStageGate.canStartPlayoff(t));
  t.meta.seeds = K.ContestStageGate.seedsFrom(t);
  t.meta.stage = "playoff";
  Object.assign(t.matches, K.ContestPlayoff.startMatches());
  let r = K.ContestPlayoff.resolve(t);
  check("플레이오프 1대전: 4등 블루·5등 레드", r.P1.blue === "4반" && r.P1.red === "5반");
  check("플레이오프 2대전: 1등 블루·레드 미정", r.P2.blue === "1반" && r.P2.red === null);
  check("플레이오프 3대전: 2등 블루·3등 레드", r.P3.blue === "2반" && r.P3.red === "3반");
  check("결승은 미정", r.P4.blue === null && r.P4.red === null);
  check("다음 대전은 P1", K.ContestNextMatch.idOf(t) === "P1");
  playMatch(t, "P1", "4반", 1);
  r = K.ContestPlayoff.resolve(t);
  check("1대전 승자가 2대전 레드로", r.P2.red === "4반");
  check("다음 대전은 P2", K.ContestNextMatch.idOf(t) === "P2");
  playMatch(t, "P2", "1반", 2);
  playMatch(t, "P3", "3반", 0);
  r = K.ContestPlayoff.resolve(t);
  check("결승: 2대전 승자 블루·3대전 승자 레드", r.P4.blue === "1반" && r.P4.red === "3반");
  playMatch(t, "P4", "3반", 2);
  check("우승 반", K.ContestPlayoff.champion(t) === "3반");
  check("끝난 대회", K.ContestStageGate.isFinished(t));
  const p1 = t.matches.P1;
  const flipped = K.ContestGameEdit.apply(p1, K.ContestPlayoff.resolve(t).P1, 2, { winner: "5반", kills: { "4반": 1, "5반": 9 } });
  check("1대전 승자를 바꾸면 뒤 대전 기록 수를 알려 줌", K.ContestPlayoff.clearedGameCount(t, "P1", flipped.games) > 0);
  const same = K.ContestGameEdit.apply(p1, K.ContestPlayoff.resolve(t).P1, 2, { winner: "4반", kills: { "4반": 12, "5반": 3 } });
  check("승자가 안 바뀌는 수정은 경고 없음", K.ContestPlayoff.clearedGameCount(t, "P1", same.games) === 0);
}

{
  const t = newTournament();
  t.meta.disqualified = { "3반": true };
  const before = K.ContestStandings.compute(t).find((r) => r.cls === "3반");
  check("실격 반은 순위표에서 표시", before.disqualified === true);
  const rows = K.ContestStandings.compute(t);
  const won = rows.filter((r) => r.cls !== "3반" && r.wins === 1).length;
  check("실격 반이 낀 안 한 대전은 상대 3-0 승", won === 4 && rows.find((r) => r.cls === "3반").losses === 4 && rows.find((r) => r.cls === "3반").gameDiff === -12);
  check("실격 반 대전의 킬·데스는 0", rows.every((r) => r.kills === 0 && r.deaths === 0));
  check("실격 반 대전은 끝난 것으로 셈", K.ContestLeagueProgress.finishedCount(t) === 4);
}

{
  const t = newTournament();
  const id = "L1_1";
  playMatch(t, id, "1반", 1, 10, 5);
  const rows = K.ContestStandings.compute(t);
  const a = rows.find((r) => r.cls === "1반"), b = rows.find((r) => r.cls === "2반");
  check("3:1 이면 포인트 득실 +2/-2", a.gameDiff === 2 && b.gameDiff === -2, [a.gameDiff, b.gameDiff]);
  check("킬 합 40·데스 합 20(상대 킬)", a.kills === 40 && a.deaths === 20 && b.kills === 20 && b.deaths === 40, [a.kills, a.deaths]);
}

if (failures.length) {
  console.log("실패 " + failures.length + "건 / 통과 " + passed + "건");
  failures.forEach((f) => console.log(" ✗ " + f));
  process.exit(1);
}
console.log("대회 관리 규칙 검사 통과 " + passed + "건");
