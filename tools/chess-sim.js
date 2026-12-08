// 43번 아레나 체스: 봇 4명으로 판을 끝까지 돌려 경기 시간·전투 시간·3성 빈도·조합 승률을 숫자로 본다.
// 실행: node tools/chess-sim.js [--games 300] [--seed 1] [--duel 40] [--workers 1|auto|N] [--set 이름=값 ...]
//   --set 은 ChessBalance 수치를 이번 실행에서만 바꿔 비교한다(예: --set OVERTIME_SOFT_START=8).
//   다른 클래스는 클래스.이름(--set ChessFogSkill.DAMAGE=[20,30,45]), 기물 능력치는 unit.기물.칸(--set unit.phantom.atk=72).
//   --workers 는 판과 맞대결을 여러 일꾼(worker_threads)에게 나눠 돌린다. auto 는 (코어 수 - 2).
//   --json 파일.json 은 표에 쓰는 합계를 파일로도 남긴다(tools/chess-sim-report.js 가 HTML 보고서로 만든다).
//   판마다 씨앗이 정해져 있어 일꾼 수와 상관없이 결과가 똑같다(일꾼 1명과 여러 명의 출력이 글자까지 같음을 확인함).
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const os = require("os");

class SimOptions {
  constructor(args) {
    this.args = args;
    this.games = this.number("games", 300);
    this.seed = this.number("seed", 1);
    this.duel = this.number("duel", 40);
    const w = this.text("workers", "1");
    this.workers = w === "auto" ? Math.max(1, os.cpus().length - 2) : Math.max(1, Number(w) || 1);
    this.json = this.text("json", "");
    this.sets = [];
    args.forEach((a, i) => { if (a === "--set") this.sets.push(String(args[i + 1])); });
  }

  text(name, fallback) { const i = this.args.indexOf("--" + name); return i >= 0 ? String(this.args[i + 1]) : fallback; }
  number(name, fallback) { return Number(this.text(name, String(fallback))); }
}

class SimKit {
  static load(sets) {
    const K = require("./chess-load.js")();
    const changed = [];
    for (const text of sets) {
      const cut = text.indexOf("=");
      const key = text.slice(0, cut), value = text.slice(cut + 1);
      if (key.startsWith("unit.")) {
        const [, id, stat] = key.split(".");
        const spec = K.ChessUnitBook.LIST.find((s) => s.id === id);
        if (!spec || !(stat in spec)) throw new Error("없는 이름: " + key);
        spec[stat] = JSON.parse(value);
        changed.push(key + "=" + value);
        continue;
      }
      const [owner, field] = key.includes(".") ? key.split(".") : ["ChessBalance", key];
      if (!K[owner] || !(field in K[owner])) throw new Error("없는 이름: " + key);
      K[owner][field] = JSON.parse(value);
      changed.push(key + "=" + value);
    }
    return K;
  }
}

class SimSheet {
  static empty() {
    return {
      gameRounds: [], gameMinutes: [], duelTimes: [], monster: new Map(),
      duelDraws: 0, duels: 0, ghostFights: 0, star2: 0, star3: 0, threeByCost: [0, 0, 0, 0, 0], gamesWithThree: 0,
      unit: new Map(), trait: new Map(), combo: new Map(), style: new Map(), item: new Map(), duelRows: new Map(),
    };
  }

  static bump(map, key, rank, star = 0) {
    const e = map.get(key) ?? { n: 0, top: 0, sum: 0, top2: 0, stars: 0 };
    e.n++;
    if (rank === 1) e.top++;
    if (rank <= 2) e.top2++;
    e.sum += rank;
    e.stars += star;
    map.set(key, e);
  }

  static mergeTally(into, from) {
    for (const [k, e] of from) {
      const t = into.get(k) ?? { n: 0, top: 0, sum: 0, top2: 0, stars: 0 };
      t.n += e.n; t.top += e.top; t.sum += e.sum; t.top2 += e.top2; t.stars += e.stars;
      into.set(k, t);
    }
  }

  static merge(into, from) {
    into.gameRounds.push(...from.gameRounds);
    into.gameMinutes.push(...from.gameMinutes);
    for (const t of from.duelTimes) into.duelTimes.push(t);
    for (const [k, e] of from.monster) {
      const t = into.monster.get(k) ?? { win: 0, n: 0 };
      t.win += e.win; t.n += e.n;
      into.monster.set(k, t);
    }
    for (const key of ["duelDraws", "duels", "ghostFights", "star2", "star3", "gamesWithThree"]) into[key] += from[key];
    from.threeByCost.forEach((v, i) => { into.threeByCost[i] += v; });
    for (const key of ["unit", "trait", "combo", "style", "item"]) SimSheet.mergeTally(into[key], from[key]);
    for (const [k, v] of from.duelRows) into.duelRows.set(k, v);
  }
}

class SimPlayer {
  constructor(K, opt) {
    this.K = K;
    this.opt = opt;
  }

  playGames(from, to, sheet) {
    const { ChessGame, ChessBot, ChessRng, ChessUnitBook, ChessTraitBook } = this.K;
    const traitName = (id) => ChessTraitBook.get(id).name;
    for (let g = from; g < to; g++) {
      const seed = ChessRng.mix(this.opt.seed, g);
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
            sheet.duels++;
            if (f.ghost) sheet.ghostFights++;
            sheet.duelTimes.push(f.winner === -1 ? Infinity : f.time);
            if (f.winner === -1) sheet.duelDraws++;
          } else {
            const key = Math.min(report.round, 18);
            const e = sheet.monster.get(key) ?? { win: 0, n: 0 };
            e.n++;
            if (f.winner === 0) e.win++;
            sheet.monster.set(key, e);
          }
        }
      }
      sheet.gameRounds.push(game.round);
      sheet.gameMinutes.push(seconds / 60);
      let anyThree = false;
      game.players.forEach((p, i) => {
        for (const e of p.stats.starEvents) {
          if (e.star === 2) sheet.star2++;
          if (e.star === 3) { sheet.star3++; sheet.threeByCost[ChessUnitBook.get(e.unit).cost]++; anyThree = true; }
        }
        const fin = p.stats.final;
        SimSheet.bump(sheet.style, bots[i].style.name, p.rank);
        const bestStar = new Map();
        for (const u of fin.units) bestStar.set(u.unit, Math.max(bestStar.get(u.unit) ?? 0, u.star));
        for (const [id, star] of bestStar) SimSheet.bump(sheet.unit, id, p.rank, star);
        for (const u of fin.units) for (const item of u.items) SimSheet.bump(sheet.item, item, p.rank);
        const active = fin.traits.filter(([, t]) => t > 0).sort((a, b) => b[1] - a[1] || ChessTraitBook.get(b[0]).steps[b[1] - 1] - ChessTraitBook.get(a[0]).steps[a[1] - 1]);
        for (const [id, tier] of active) SimSheet.bump(sheet.trait, traitName(id) + " " + ChessTraitBook.get(id).steps[tier - 1], p.rank);
        const head = active.slice(0, 2).map(([id, tier]) => traitName(id) + ChessTraitBook.get(id).steps[tier - 1]).sort().join(" + ");
        SimSheet.bump(sheet.combo, head || "(시너지 없음)", p.rank);
      });
      if (anyThree) sheet.gamesWithThree++;
    }
  }

  static duelJobs(K) {
    const jobs = [];
    for (const cost of [1, 2, 3, 4]) for (const u of K.ChessUnitBook.ofCost(cost)) jobs.push({ cost, a: u.id });
    return jobs;
  }

  playDuels(jobs, sheet) {
    const { ChessUnitBook, ChessCombat, ChessSquadSide, ChessRng } = this.K;
    const army = (id, salt) => {
      const front = ChessUnitBook.isFrontline(id);
      return [2, 3, 4, 1].map((col) => ({ unit: id, star: 2, items: [], cell: (front ? 3 : 0) * 7 + ((col + salt) % 7) }));
    };
    for (const { cost, a } of jobs) {
      const units = ChessUnitBook.ofCost(cost).map((u) => u.id);
      let score = 0, n = 0, time = 0;
      for (const b of units) {
        if (a === b) continue;
        for (let k = 0; k < this.opt.duel; k++) {
          const flip = k % 2 === 1;
          const sides = flip ? [new ChessSquadSide(army(b, k % 3), "b"), new ChessSquadSide(army(a, k % 3), "a")] : [new ChessSquadSide(army(a, k % 3), "a"), new ChessSquadSide(army(b, k % 3), "b")];
          const r = new ChessCombat(sides, ChessRng.mix(this.opt.seed, cost, k, a.length, b.length)).run();
          const mine = flip ? 1 : 0;
          score += r.winner === -1 ? 0.5 : r.winner === mine ? 1 : 0;
          n++;
          time += r.time;
        }
      }
      sheet.duelRows.set(cost + ":" + a, { score, n, time });
    }
  }
}

class SimReport {
  constructor(K, opt, sheet) {
    this.K = K;
    this.opt = opt;
    this.s = sheet;
  }

  static pct(a, b) { return b ? (100 * a / b).toFixed(1) + "%" : "-"; }
  static avg(list) { return list.length ? list.reduce((s, v) => s + v, 0) / list.length : 0; }
  static quant(list, q) { const s = [...list].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }

  print() {
    const { pct, avg, quant } = SimReport;
    const s = this.s, GAMES = this.opt.games;
    const sorted = [...s.duelTimes].sort((a, b) => a - b);
    const within = (sec) => sorted.filter((t) => t <= sec).length;
    console.log("== 43번 아레나 체스 시뮬레이션 (" + GAMES + "판, 씨앗 " + this.opt.seed + ") ==\n");
    console.log("[판 길이]");
    console.log("  라운드 평균 " + avg(s.gameRounds).toFixed(1) + " (최소 " + Math.min(...s.gameRounds) + ", 최대 " + Math.max(...s.gameRounds) + ")");
    console.log("  시간 평균 " + avg(s.gameMinutes).toFixed(1) + "분 (10% " + quant(s.gameMinutes, 0.1).toFixed(1) + " · 90% " + quant(s.gameMinutes, 0.9).toFixed(1) + ")");
    console.log("\n[대결 전투 시간] " + s.duels + "번 (복사본 " + s.ghostFights + ")");
    console.log("  10초 안 " + pct(within(10), s.duels) + " · 15초 안 " + pct(within(15), s.duels) + " · 20초 안 " + pct(within(20), s.duels) + " · 무승부 " + pct(s.duelDraws, s.duels));
    console.log("  끝난 전투 중앙값 " + quant(s.duelTimes.filter(Number.isFinite), 0.5).toFixed(1) + "초");
    console.log("\n[몬스터 라운드 승률]");
    for (const [round, e] of [...s.monster].sort((a, b) => a[0] - b[0])) console.log("  " + (round >= 18 ? "18~" : round) + "라운드 " + pct(e.win, e.n) + " (" + e.n + ")");
    console.log("\n[별]");
    console.log("  2성 판당 " + (s.star2 / GAMES).toFixed(1) + " · 3성 판당 " + (s.star3 / GAMES).toFixed(2) + " · 3성이 나온 판 " + pct(s.gamesWithThree, GAMES));
    const t = s.threeByCost;
    console.log("  3성 코스트별(판당): 1코 " + (t[1] / GAMES).toFixed(2) + " · 2코 " + (t[2] / GAMES).toFixed(2) + " · 3코 " + (t[3] / GAMES).toFixed(3) + " · 4코 " + (t[4] / GAMES).toFixed(3));
    const { ChessUnitBook, ChessItemBook } = this.K;
    this.table("봇 성향", s.style, (k) => k);
    this.table("기물(최종 판)", s.unit, (k) => ChessUnitBook.get(k).name);
    this.table("시너지 단계(최종 판)", s.trait, (k) => k, 10);
    this.table("주 조합(상위 시너지 2개)", s.combo, (k) => k, Math.max(10, Math.round(GAMES * 0.03)));
    this.table("아이템(최종 판)", s.item, (k) => ChessItemBook.label(k), 10);
    if (this.opt.duel > 0) this.duelTable();
  }

  table(title, map, label, min = 1) {
    const { pct } = SimReport;
    const mean = (e) => e.sum / e.n;
    console.log("\n[" + title + "] 이름 · 수 · 1등 · 평균 순위");
    [...map].filter(([, e]) => e.n >= min).sort((a, b) => mean(a[1]) - mean(b[1])).forEach(([k, e]) => {
      console.log("  " + String(label(k)).padEnd(18) + String(e.n).padStart(5) + pct(e.top, e.n).padStart(8) + mean(e).toFixed(2).padStart(6));
    });
  }

  duelTable() {
    const { ChessUnitBook } = this.K;
    console.log("\n[같은 코스트 맞대결] 2성 4명끼리, 행 기물이 이긴 비율(무승부 0.5) · 평균 전투 초");
    for (const cost of [1, 2, 3, 4]) {
      console.log("  " + cost + "코스트");
      for (const u of ChessUnitBook.ofCost(cost)) {
        const r = this.s.duelRows.get(cost + ":" + u.id);
        console.log("    " + u.name.padEnd(8) + SimReport.pct(r.score, r.n).padStart(8) + (r.time / r.n).toFixed(1).padStart(7) + "초");
      }
    }
  }
}

class SimCrew {
  constructor(opt) {
    this.opt = opt;
  }

  async run() {
    const K = SimKit.load(this.opt.sets);
    const jobs = this.opt.duel > 0 ? SimPlayer.duelJobs(K) : [];
    const n = Math.min(this.opt.workers, Math.max(1, this.opt.games));
    const started = Date.now();
    const sheet = SimSheet.empty();
    if (n <= 1) {
      const player = new SimPlayer(K, this.opt);
      player.playGames(0, this.opt.games, sheet);
      player.playDuels(jobs, sheet);
    } else {
      const parts = await Promise.all(Array.from({ length: n }, (_, i) => this.spawn(i, n, jobs)));
      parts.forEach((part) => SimSheet.merge(sheet, part));
    }
    new SimReport(K, this.opt, sheet).print();
    if (this.opt.json) SimJson.save(this.opt, sheet);
    console.error("(일꾼 " + n + "명, " + ((Date.now() - started) / 1000).toFixed(1) + "초)");
  }

  spawn(i, n, jobs) {
    const games = this.opt.games;
    const from = Math.floor(games * i / n), to = Math.floor(games * (i + 1) / n);
    const mine = jobs.filter((_, j) => j % n === i);
    return new Promise((resolve, reject) => {
      const worker = new Worker(__filename, { workerData: { args: this.opt.args, from, to, jobs: mine } });
      worker.once("message", resolve);
      worker.once("error", reject);
      worker.once("exit", (code) => { if (code !== 0) reject(new Error("일꾼 " + i + " 종료 코드 " + code)); });
    });
  }
}

class SimJson {
  static save(opt, sheet) {
    const plain = {};
    for (const [k, v] of Object.entries(sheet)) plain[k] = v instanceof Map ? [...v] : v;
    plain.duelTimes = sheet.duelTimes.map((t) => (Number.isFinite(t) ? Math.round(t * 10) / 10 : -1));
    const meta = { games: opt.games, seed: opt.seed, duel: opt.duel, sets: opt.sets, at: new Date().toISOString() };
    require("fs").writeFileSync(opt.json, JSON.stringify({ meta, sheet: plain }));
    console.error("(합계 저장: " + opt.json + ")");
  }
}

class SimWorkerJob {
  static run() {
    const opt = new SimOptions(workerData.args);
    const K = SimKit.load(opt.sets);
    const player = new SimPlayer(K, opt);
    const sheet = SimSheet.empty();
    player.playGames(workerData.from, workerData.to, sheet);
    player.playDuels(workerData.jobs, sheet);
    parentPort.postMessage(sheet);
  }
}

if (isMainThread) new SimCrew(new SimOptions(process.argv.slice(2))).run().catch((e) => { console.error(e); process.exit(1); });
else SimWorkerJob.run();
