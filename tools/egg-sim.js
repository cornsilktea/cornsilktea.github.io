// 32번 알 모으기 균형 시뮬레이션: AI 만으로 여러 판을 돌려 점수·훔치기·금알 쏠림·알 간격을 본다.
// node tools/egg-sim.js [판 수=300] [인원=6] [이름=값 …]  예: NORMAL_GAP_MIN_MS=4000 HUNT_RANGE=5 (EggScrambleRules·EggScrambleAiTuning 값 바꿔 보기)
const { E, EggWorld } = require("./egg-load.js");
const R = E.EggScrambleRules;

const games = +(process.argv[2] || 300);
const count = +(process.argv[3] || 6);
const dt = 1 / 30;
process.argv.slice(4).forEach((pair) => { const [name, value] = pair.split("="); const owner = name in E.EggScrambleRules ? E.EggScrambleRules : E.EggScrambleAiTuning; owner[name] = +value; });

function instrument(board, plan, stats) {
  const spawn = plan.spawn.bind(plan);
  plan.spawn = (...args) => { const egg = spawn(...args); if (egg) stats.spawned++; return egg; };
  const steal = board.steal.bind(board), deposit = board.deposit.bind(board), drop = board.drop.bind(board);
  board.steal = (thief, owner, now) => { const ok = steal(thief, owner, now); if (ok) { stats.steals++; const key = thief + ">" + owner; stats.pairs[key] = (stats.pairs[key] || 0) + 1; if (board.carriedBy(thief).value === R.GOLD_VALUE) stats.goldSteals++; } return ok; };
  board.deposit = (id) => { const egg = board.carriedBy(id); const ok = deposit(id); if (ok) { stats.deposits++; if (egg.value === R.GOLD_VALUE) stats.goldDeposits[id] = (stats.goldDeposits[id] || 0) + 1; } return ok; };
  board.drop = (...args) => { const ok = drop(...args); if (ok) stats.drops++; return ok; };
}

const totals = { first: 0, second: 0, last: 0, spread: 0, steals: 0, goldSteals: 0, deposits: 0, drops: 0, spawned: 0, skipped: 0, field: 0, fieldSamples: 0, ties: 0, maxPair: 0, goldTop: 0, goldGames: 0, topShare: 0, zeroScore: 0 };
const firstScores = [];
for (let game = 0; game < games; game++) {
  const w = new EggWorld(count, 1000 + game * 7, { ai: true, random: new E.SeededRandom(game * 977 + 3) });
  const stats = { steals: 0, goldSteals: 0, deposits: 0, drops: 0, spawned: 0, pairs: {}, goldDeposits: {} };
  instrument(w.board, w.plan, stats);
  for (let t = w.startAt; !w.match.isOver(t); t += dt * 1000) {
    w.match.advance(dt, t);
    if (Math.round((t - w.startAt) / (dt * 1000)) % 30 === 0) { totals.field += w.board.fieldEggs().length; totals.fieldSamples++; }
  }
  const scores = w.arena.ids().map((id) => w.board.scoreOf(id)).sort((a, b) => b - a);
  const sum = scores.reduce((a, b) => a + b, 0);
  totals.first += scores[0]; totals.second += scores[1]; totals.last += scores[scores.length - 1];
  totals.spread += scores[0] - scores[scores.length - 1];
  totals.topShare += sum ? scores[0] / sum : 0;
  if (scores[0] === scores[1]) totals.ties++;
  totals.zeroScore += scores.filter((s) => s === 0).length;
  totals.steals += stats.steals; totals.goldSteals += stats.goldSteals; totals.deposits += stats.deposits; totals.drops += stats.drops; totals.spawned += stats.spawned;
  totals.skipped += (w.board.nextGold + w.board.nextNormal) - stats.spawned;
  totals.maxPair = Math.max(totals.maxPair, ...Object.values(stats.pairs).concat([0]));
  const golds = Object.values(stats.goldDeposits);
  const goldSum = golds.reduce((a, b) => a + b, 0);
  if (goldSum > 0) { totals.goldTop += Math.max(...golds) / goldSum; totals.goldGames++; }
  firstScores.push(scores[0]);
}

const avg = (v) => (v / games).toFixed(2);
console.log("알 모으기 시뮬레이션: AI " + count + "명 × " + games + "판 (금알 " + R.GOLD_GAP_MIN_MS / 1000 + "~" + R.GOLD_GAP_MAX_MS / 1000 + "초, 보통 알 " + R.NORMAL_GAP_MIN_MS / 1000 + "~" + R.NORMAL_GAP_MAX_MS / 1000 + "초, 상한 " + R.MAX_FIELD_EGGS + ")");
console.log("  1등 평균 " + avg(totals.first) + "점 · 2등 " + avg(totals.second) + "점 · 꼴찌 " + avg(totals.last) + "점 · 1등-꼴찌 차 " + avg(totals.spread));
console.log("  1등이 가진 점수 몫 평균 " + (totals.topShare / games * 100).toFixed(1) + "% (한 둥지 몰빵 확인) · 1등 최고 " + Math.max(...firstScores) + "점 · 1등 동점 판 " + totals.ties);
console.log("  판당 넣기 " + avg(totals.deposits) + " · 훔치기 " + avg(totals.steals) + " (그중 금알 " + avg(totals.goldSteals) + ") · 대시로 떨어뜨리기 " + avg(totals.drops));
console.log("  한 판에서 같은 사람이 같은 둥지를 턴 최대 횟수 " + totals.maxPair + " (무한 훔치기 확인)");
console.log("  금알을 가장 많이 넣은 한 명의 몫 평균 " + (totals.goldGames ? (totals.goldTop / totals.goldGames * 100).toFixed(1) : "-") + "% (금알 독점 확인)");
console.log("  판당 새로 나온 알 " + avg(totals.spawned) + "개 (시작 3개 제외) · 상한으로 건너뛴 알 " + avg(totals.skipped) + "개 · 맵 위 알 평균 " + (totals.field / totals.fieldSamples).toFixed(2) + "개");
console.log("  0점으로 끝난 선수 판당 " + avg(totals.zeroScore));
