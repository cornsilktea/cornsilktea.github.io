const { E, EggWorld } = require("./egg-world.js");
const R = E.EggScrambleRules;
const games = Number(process.argv[2] || 200);
const counts = [6, 4, 3];

function playOne(count, seed) {
  const w = new EggWorld(count, seed);
  const stats = { steals: 0, deposits: 0, goldDeposits: 0, drops: 0, pickups: 0, spawned: 0, maxField: 0, stuck: 0 };
  const board = w.board;
  const steal = board.steal.bind(board), deposit = board.deposit.bind(board), drop = board.drop.bind(board), pick = board.pickUp.bind(board);
  board.steal = (...a) => { const ok = steal(...a); if (ok) stats.steals++; return ok; };
  board.deposit = (id) => { const egg = board.carriedBy(id); const ok = deposit(id); if (ok) { stats.deposits++; if (egg && egg.isGold()) stats.goldDeposits++; } return ok; };
  board.drop = (...a) => { const ok = drop(...a); if (ok) stats.drops++; return ok; };
  board.pickUp = (...a) => { stats.pickups++; return pick(...a); };
  const lastMove = new Map(w.arena.all().map((c) => [c.runner.id, { x: c.runner.x, z: c.runner.z, t: w.now }]));
  const end = w.startAt + R.GAME_MS;
  while (w.now < end) {
    w.tick(16);
    stats.maxField = Math.max(stats.maxField, board.field().length);
    if (Math.round(w.now) % 2000 < 16) w.arena.all().forEach((c) => {
      const last = lastMove.get(c.runner.id);
      if (Math.hypot(c.runner.x - last.x, c.runner.z - last.z) < 0.3) stats.stuck++;
      lastMove.set(c.runner.id, { x: c.runner.x, z: c.runner.z, t: w.now });
    });
  }
  const ids = w.arena.ids();
  const scores = ids.map((id) => board.scoreOf(id));
  return { scores, stats, ranking: E.EggScrambleStandings.ranking(board, ids) };
}

for (const count of counts) {
  const results = [];
  for (let i = 0; i < games; i++) results.push(playOne(count, 1000 + i * 17));
  const avg = (f) => results.reduce((s, r) => s + f(r), 0) / results.length;
  const spread = avg((r) => Math.max(...r.scores) - Math.min(...r.scores));
  const top = avg((r) => Math.max(...r.scores));
  const total = avg((r) => r.scores.reduce((a, b) => a + b, 0));
  const second = avg((r) => r.scores.slice().sort((a, b) => b - a)[1]);
  const tieWin = results.filter((r) => r.ranking.filter((e) => e.rank === 1).length > 1).length / results.length;
  const zero = results.filter((r) => r.stats.deposits === 0).length / results.length;
  console.log(count + "명 × " + games + "판: 1등 평균 " + top.toFixed(1) + "점, 2등 평균 " + second.toFixed(1) + ", 평균 점수 합 " + total.toFixed(1) + ", 1등-꼴찌 평균 차 " + spread.toFixed(1) + ", 공동 1등 " + (tieWin * 100).toFixed(1) + "%");
  console.log("  판당 훔치기 " + avg((r) => r.stats.steals).toFixed(1) + ", 넣기 " + avg((r) => r.stats.deposits).toFixed(1) + " (금알 " + avg((r) => r.stats.goldDeposits).toFixed(1) + "), 떨어뜨림 " + avg((r) => r.stats.drops).toFixed(1) + ", 줍기 " + avg((r) => r.stats.pickups).toFixed(1) + ", 맵 위 최대 알 " + Math.max(...results.map((r) => r.stats.maxField)) + ", 가만히 있음 " + avg((r) => r.stats.stuck).toFixed(1) + "회, 아무도 못 넣은 판 " + (zero * 100).toFixed(1) + "%");
  const dominant = results.filter((r) => { const s = r.scores.slice().sort((a, b) => b - a); return s[0] >= s[1] * 2.2 && s[0] > 10; }).length / results.length;
  console.log("  한 명이 2등의 2.2배 넘게 독주한 판 " + (dominant * 100).toFixed(1) + "%");
}
