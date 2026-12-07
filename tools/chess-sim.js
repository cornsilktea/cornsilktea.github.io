// 43번 아레나 체스: 봇 4명으로 판을 끝까지 돌려 경기 시간·전투 시간·3성 빈도·조합 승률을 숫자로 본다.
// 실행: node tools/chess-sim.js [--games 300] [--seed 1] [--duel 40] [--set 이름=값 ...]
//   --set 은 ChessBalance 수치를 이번 실행에서만 바꿔 비교한다(예: --set OVERTIME_SOFT_START=8).
const K = require("./chess-load.js")();
const { ChessGame, ChessBot, ChessRng, ChessUnitBook, ChessTraitBook, ChessItemBook, ChessCombat, ChessSquadSide, ChessRoundPlan } = K;

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf("--" + name); return i >= 0 ? Number(args[i + 1]) : fallback; };
const GAMES = opt("games", 300), SEED = opt("seed", 1), DUEL = opt("duel", 40);
const changed = [];
args.forEach((a, i) => {
  if (a !== "--set") return;
  const text = String(args[i + 1]), cut = text.indexOf("=");
  const key = text.slice(0, cut), value = text.slice(cut + 1);
  const [owner, field] = key.includes(".") ? key.split(".") : ["ChessBalance", key];
  if (!K[owner] || !(field in K[owner])) throw new Error("없는 이름: " + key);
  K[owner][field] = JSON.parse(value);
  changed.push(key + "=" + value);
});

const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + "%" : "-");
const avg = (list) => (list.length ? list.reduce((s, v) => s + v, 0) / list.length : 0);
const fixed = (v, n = 2) => v.toFixed(n);
const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);
const tally = () => new Map();
const bump = (map, key, rank) => { const e = map.get(key) ?? { n: 0, top: 0, ranks: [] }; e.n++; if (rank === 1) e.top++; e.ranks.push(rank); map.set(key, e); };

const gameRounds = [], gameMinutes = [], duelTimes = [], monsterRecord = new Map();
let duelDraws = 0, duels = 0, ghostFights = 0;
const starCount = { 2: 0, 3: 0 }, threeByCost = [0, 0, 0, 0, 0], gamesWithThree = { n: 0 };
const unitStat = tally(), traitStat = tally(), comboStat = tally(), styleStat = tally(), itemStat = tally();
const unitName = (id) => ChessUnitBook.get(id).name;
const traitName = (id) => ChessTraitBook.get(id).name;

for (let g = 0; g < GAMES; g++) {
  const seed = ChessRng.mix(SEED, g);
  const seats = [0, 1, 2, 3].map((i) => ({ id: "p" + i, name: "봇" + i, bot: true }));
  const game = new ChessGame(seed, seats);
  const rng = new ChessRng(ChessRng.mix(seed, 9));
  const bots = seats.map((s) => ChessBot.random(s.id, rng));
  let seconds = 0;
  while (!game.over) {
    bots.forEach((b) => b.act(game));
    const report = game.playRound();
    seconds += report.seconds;
    for (const f of report.fights) {
      if (f.kind === "duel") {
        duels++;
        if (f.ghost) ghostFights++;
        duelTimes.push(f.winner === -1 ? Infinity : f.time);
        if (f.winner === -1) duelDraws++;
      } else {
        const key = Math.min(report.round, 18);
        const e = monsterRecord.get(key) ?? { win: 0, n: 0 };
        e.n++;
        if (f.winner === 0) e.win++;
        monsterRecord.set(key, e);
      }
    }
  }
  gameRounds.push(game.round);
  gameMinutes.push(seconds / 60);
  let anyThree = false;
  game.players.forEach((p, i) => {
    for (const e of p.stats.starEvents) {
      starCount[e.star]++;
      if (e.star === 3) { threeByCost[ChessUnitBook.get(e.unit).cost]++; anyThree = true; }
    }
    const fin = p.stats.final;
    bump(styleStat, bots[i].style.name, p.rank);
    for (const id of new Set(fin.units.map((u) => u.unit))) bump(unitStat, id, p.rank);
    for (const u of fin.units) for (const item of u.items) bump(itemStat, item, p.rank);
    const active = fin.traits.filter(([, t]) => t > 0).sort((a, b) => b[1] - a[1] || ChessTraitBook.get(b[0]).steps[b[1] - 1] - ChessTraitBook.get(a[0]).steps[a[1] - 1]);
    for (const [id, tier] of active) bump(traitStat, traitName(id) + " " + ChessTraitBook.get(id).steps[tier - 1], p.rank);
    const head = active.slice(0, 2).map(([id, tier]) => traitName(id) + ChessTraitBook.get(id).steps[tier - 1]).sort().join(" + ");
    bump(comboStat, head || "(시너지 없음)", p.rank);
  });
  if (anyThree) gamesWithThree.n++;
}

const sorted = [...duelTimes].sort((a, b) => a - b);
const within = (s) => sorted.filter((t) => t <= s).length;
const quant = (list, q) => { const s = [...list].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

console.log("== 43번 아레나 체스 시뮬레이션 (" + GAMES + "판, 씨앗 " + SEED + ") ==\n");
console.log("[판 길이]");
console.log("  라운드 평균 " + fixed(avg(gameRounds), 1) + " (최소 " + Math.min(...gameRounds) + ", 최대 " + Math.max(...gameRounds) + ")");
console.log("  시간 평균 " + fixed(avg(gameMinutes), 1) + "분 (10% " + fixed(quant(gameMinutes, 0.1), 1) + " · 90% " + fixed(quant(gameMinutes, 0.9), 1) + ")");
console.log("\n[대결 전투 시간] " + duels + "번 (복사본 " + ghostFights + ")");
console.log("  10초 안 " + pct(within(10), duels) + " · 15초 안 " + pct(within(15), duels) + " · 20초 안 " + pct(within(20), duels) + " · 무승부 " + pct(duelDraws, duels));
console.log("  끝난 전투 중앙값 " + fixed(quant(duelTimes.filter(Number.isFinite), 0.5), 1) + "초");
console.log("\n[몬스터 라운드 승률]");
for (const [round, e] of [...monsterRecord].sort((a, b) => a[0] - b[0])) console.log("  " + (round >= 18 ? "18~" : round) + "라운드 " + pct(e.win, e.n) + " (" + e.n + ")");
console.log("\n[별]");
console.log("  2성 판당 " + fixed(starCount[2] / GAMES, 1) + " · 3성 판당 " + fixed(starCount[3] / GAMES, 2) + " · 3성이 나온 판 " + pct(gamesWithThree.n, GAMES));
console.log("  3성 코스트별(판당): 1코 " + fixed(threeByCost[1] / GAMES, 2) + " · 2코 " + fixed(threeByCost[2] / GAMES, 2) + " · 3코 " + fixed(threeByCost[3] / GAMES, 3) + " · 4코 " + fixed(threeByCost[4] / GAMES, 3));

const table = (title, map, label, min = 1) => {
  console.log("\n[" + title + "] 이름 · 수 · 1등 · 평균 순위");
  [...map].filter(([, e]) => e.n >= min).sort((a, b) => avg(a[1].ranks) - avg(b[1].ranks)).forEach(([k, e]) => {
    console.log("  " + pad(label(k), 18) + lpad(e.n, 5) + lpad(pct(e.top, e.n), 8) + lpad(fixed(avg(e.ranks)), 6));
  });
};
table("봇 성향", styleStat, (k) => k);
table("기물(최종 판)", unitStat, unitName);
table("시너지 단계(최종 판)", traitStat, (k) => k, 10);
table("주 조합(상위 시너지 2개)", comboStat, (k) => k, Math.max(10, Math.round(GAMES * 0.03)));
table("아이템(최종 판)", itemStat, (k) => ChessItemBook.label(k), 10);

if (DUEL > 0) {
  console.log("\n[같은 코스트 맞대결] 2성 4명끼리, 행 기물이 이긴 비율(무승부 0.5) · 평균 전투 초");
  for (const cost of [1, 2, 3, 4]) {
    const units = ChessUnitBook.ofCost(cost).map((u) => u.id);
    const army = (id, salt) => {
      const front = ChessUnitBook.isFrontline(id);
      const cols = [2, 3, 4, 1];
      return cols.map((col, i) => ({ unit: id, star: 2, items: [], cell: (front ? 3 : 0) * 7 + ((col + salt) % 7) }));
    };
    console.log("  " + cost + "코스트");
    for (const a of units) {
      let score = 0, n = 0, time = 0;
      for (const b of units) {
        if (a === b) continue;
        for (let k = 0; k < DUEL; k++) {
          const flip = k % 2 === 1;
          const sides = flip ? [new ChessSquadSide(army(b, k % 3), "b"), new ChessSquadSide(army(a, k % 3), "a")] : [new ChessSquadSide(army(a, k % 3), "a"), new ChessSquadSide(army(b, k % 3), "b")];
          const r = new ChessCombat(sides, ChessRng.mix(SEED, cost, k, a.length, b.length)).run();
          const mine = flip ? 1 : 0;
          score += r.winner === -1 ? 0.5 : r.winner === mine ? 1 : 0;
          n++;
          time += r.time;
        }
      }
      console.log("    " + pad(unitName(a), 8) + lpad(pct(score, n), 8) + lpad(fixed(time / n, 1), 7) + "초");
    }
  }
}
