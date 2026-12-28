const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const load = require("./fakeai-load.js");

class FakeAiSim {
  constructor(options) {
    this.K = load();
    this.options = options;
    Object.keys(options.set).forEach((name) => { this.owner(name)[name] = options.set[name]; });
    this.map = new this.K.FaMap();
    this.navigator = new this.K.FaNavigator(this.map);
  }

  owner(name) {
    const found = ["FaBalance", "FaBotSleuth", "FaPace", "FaReferee"].map((c) => this.K[c]).find((c) => name in c);
    if (!found) throw new Error("없는 수치: " + name);
    return found;
  }

  play(seed) {
    const K = this.K;
    let referee = null;
    const record = { id: 1, seed, startAt: 0, seats: K.FaRoster.build([], []) };
    const match = new K.FaMatch(record, { pose: (seat) => (referee ? referee.sleuthPose(seat) : null) }, { map: this.map, navigator: this.navigator });
    referee = new K.FaReferee(match, () => {}, new K.FaRandom(K.FaRandom.mix(seed, 99)));
    for (let t = 0; t < 91 && !match.winner; t += 0.1) referee.tick(t);
    return match;
  }

  run() {
    const total = { games: 0, wins: 0, tasks: 0, catches: 0, misses: 0, gauge: 0, longest: 0 };
    for (let k = 0; k < this.options.games; k++) {
      const match = this.play(this.options.seed + k * 7919);
      total.games++;
      if (match.winner === "a") total.wins++;
      total.gauge += match.gauge;
      match.seats.forEach((seat) => { total.tasks += seat.tasks; total.catches += seat.catches; total.misses += seat.misses; total.longest += seat.longest; });
    }
    return total;
  }

  static async main() {
    const args = process.argv.slice(2), games = Number(args.find((a) => /^\d+$/.test(a))) || 400, set = {};
    args.forEach((a, k) => { if (a === "--set") { const [name, value] = args[k + 1].split("="); set[name] = Number(value); } });
    const threads = 5, each = Math.ceil(games / threads);
    const parts = await Promise.all(Array.from({ length: threads }, (_, k) => new Promise((done, fail) => {
      const worker = new Worker(__filename, { workerData: { games: each, seed: 11 + k * 1000003, set } });
      worker.on("message", done);
      worker.on("error", fail);
    })));
    const sum = parts.reduce((a, b) => { Object.keys(b).forEach((key) => { a[key] = (a[key] || 0) + b[key]; }); return a; }, {});
    const n = sum.games, percent = (v) => (v * 100).toFixed(1) + "%";
    console.log("판 " + n + (Object.keys(set).length ? " " + JSON.stringify(set) : ""));
    console.log("요원 승률 " + percent(sum.wins / n) + " · 끝 게이지 " + (sum.gauge / n).toFixed(1));
    console.log("요원 한 명 임무 " + (sum.tasks / n / 6).toFixed(2) + " · 최장 생존 평균 " + (sum.longest / n / 6).toFixed(1) + "초");
    console.log("한 판 적발 " + (sum.catches / n).toFixed(2) + " · 오판 " + (sum.misses / n).toFixed(2) + " · 적중률 " + percent(sum.catches / (sum.catches + sum.misses)));
  }
}

if (isMainThread) FakeAiSim.main();
else parentPort.postMessage(new FakeAiSim(workerData).run());
