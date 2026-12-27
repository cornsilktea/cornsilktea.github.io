// 대회 관리·전광판: 규칙 엔진 단위 검사. 실행: npx tsc -p . 다음 node tools/contest-board-unit.js
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");
const names = ["ContestRulesConfig", "ContestGameKeys", "ContestSchedule", "ContestMatchRules", "ContestGameEdit", "ContestStandings", "ContestLeagueProgress", "ContestHeadToHead", "ContestRankDraw", "ContestPlayoff", "ContestNextMatch", "ContestStageGate", "ContestTournamentFactory"];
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
  check("몰수 경기: 몰수패 팀 0점·상대 10점", f.winner === "1반" && f.kills["2반"] === 0 && f.kills["1반"] === 10 && f.forfeit === "2반");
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
  check("순위: 승리 수 순 1반~5반", rows.map((r) => r.cls).join() === "1반,2반,3반,4반,5반", rows.map((r) => r.cls));
  check("1반 4승", rows[0].wins === 4 && rows[0].losses === 0);
  check("5반 4패", rows[4].wins === 0 && rows[4].losses === 4);
  check("세트 득실은 3-0 네 번이면 +12", rows[0].setDiff === 12 && rows[4].setDiff === -12);
  check("스코어 득실 = 얻은 스코어 − 내준 스코어", rows[0].scoreDiff === rows[0].scoreSum - rows[0].concededSum && rows[0].scoreDiff > 0);
  check("동률 없으면 tied 없음", rows.every((r) => !r.tied) && K.ContestStageGate.canClose(t));
  check("리그 마감 가능 조건", K.ContestLeagueProgress.allFinished(t));
  check("리그전이 다 끝나면 기록 입력창에 단계 버튼 칸이 나온다", K.ContestStageGate.isLeagueOver(t));
  const last = t.matches[ids[ids.length - 1]], lastGames = last.games;
  last.games = {};
  check("한 대전이라도 남으면 단계 버튼 칸이 없다", !K.ContestStageGate.isLeagueOver(t));
  last.games = lastGames;
}

function leagueOf(winnerOf) {
  const t = newTournament();
  for (const id of K.ContestSchedule.orderedIds(t)) {
    const m = t.matches[id];
    playMatch(t, id, winnerOf(m, [m.blue, m.red].sort().join()), 0, 10, 5);
  }
  return t;
}

{
  const rows = K.ContestStandings.compute(leagueOf((m, pair) => {
    if (pair === "3반,4반") return "4반";
    if (pair === "4반,5반") return "5반";
    if (pair === "3반,5반") return "3반";
    return [m.blue, m.red].sort()[0];
  }));
  const tied = rows.filter((r) => r.tied).map((r) => r.cls).sort().join();
  check("세 반이 서로 물고 물리면 그 세 반만 동률로 남음", tied === "3반,4반,5반" && rows[0].cls === "1반" && rows[1].cls === "2반", rows.map((r) => [r.cls, r.rank]));
  check("세 반 동률은 3등 자리에 함께", rows.slice(2).every((r) => r.rank === 3));
  check("추첨 대상은 그 세 반뿐", K.ContestRankDraw.tiedGroups(rows).length === 1 && K.ContestRankDraw.tiedGroups(rows)[0].length === 3);
  const lots = [0.5, 0.1, 0.9, 0.2, 0.4];
  const order = K.ContestRankDraw.order(rows, () => lots.shift());
  check("추첨은 동률끼리만 순서를 바꿈", order.slice(0, 2).join() === "1반,2반" && order.slice(2).sort().join() === "3반,4반,5반", order);
}

{
  const t = leagueOf((m, pair) => (pair === "1반,5반" ? "5반" : pair === "4반,5반" ? "4반" : [m.blue, m.red].sort()[0]));
  const rows = K.ContestStandings.compute(t);
  check("두 반이 모두 같으면 서로 이긴 반이 위(1반 > 2반)", rows[0].cls === "1반" && rows[1].cls === "2반" && rows[0].wins === rows[1].wins && rows[0].scoreSum === rows[1].scoreSum && !rows[0].tied && !rows[1].tied, rows.map((r) => [r.cls, r.wins, r.rank]));
}

{
  const t = leagueOf((m, pair) => (pair === "1반,2반" ? "2반" : pair === "2반,5반" ? "5반" : [m.blue, m.red].sort()[0]));
  const rows = K.ContestStandings.compute(t);
  check("반 번호가 뒤여도 상대 전적에서 이기면 위(2반 > 1반)", rows[0].cls === "2반" && rows[1].cls === "1반" && rows[0].wins === rows[1].wins && rows[0].rank === 1 && rows[1].rank === 2 && !rows[0].tied, rows.map((r) => [r.cls, r.wins, r.rank]));
}

{
  const t = leagueOf((m) => m.blue);
  t.meta.leagueClosed = true;
  const levels = K.ContestHeadToHead.levels(t, K.ContestRulesConfig.CLASSES);
  check("전원 2승 2패면 한 묶음으로 남고 추첨으로 플레이오프 시작", levels.length === 1 && K.ContestStageGate.canStartPlayoff(t) && new Set(K.ContestStageGate.seedsFrom(t)).size === 5);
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
  check("실격 반이 낀 안 한 대전은 상대 3-0 승", won === 4 && rows.find((r) => r.cls === "3반").losses === 4 && rows.find((r) => r.cls === "3반").setDiff === -12);
  check("실격 반 대전의 스코어는 0", rows.every((r) => r.scoreSum === 0 && r.concededSum === 0));
  check("실격 반 대전은 끝난 것으로 셈", K.ContestLeagueProgress.finishedCount(t) === 4);
}

{
  const t = newTournament();
  const id = "L1_1";
  playMatch(t, id, "1반", 1, 10, 5);
  const rows = K.ContestStandings.compute(t);
  const a = rows.find((r) => r.cls === "1반"), b = rows.find((r) => r.cls === "2반");
  check("3:1 이면 세트 득실 +2/-2", a.setDiff === 2 && b.setDiff === -2, [a.setDiff, b.setDiff]);
  check("스코어 합 40·내준 스코어 20", a.scoreSum === 40 && a.concededSum === 20 && b.scoreSum === 20 && b.concededSum === 40, [a.scoreSum, a.concededSum]);
}

if (failures.length) {
  console.log("실패 " + failures.length + "건 / 통과 " + passed + "건");
  failures.forEach((f) => console.log(" ✗ " + f));
  process.exit(1);
}
console.log("대회 관리 규칙 검사 통과 " + passed + "건");
