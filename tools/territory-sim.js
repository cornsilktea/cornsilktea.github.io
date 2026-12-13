// 44번 낱말 영토전 시뮬레이션. AI 네 명(정해진 타수)이 규칙 엔진으로 겨뤄 우승 확률을 센다.
// 기준(12-14 선생님 결정, 행운 상자 최대 3칸 · 실력 약 60 : 운 40): 300·250·200·150타 → 150타 우승 8~16%, 300타 38~50%, 같은 실력이면 자리마다 25% ± 3%.
// 실행: node tools/territory-sim.js [--games 1000] [--lang ko|en] [--set LUCK_CATCHUP=1.2 --set LUCK_GROW_WEIGHTS=[4,3,2,1] ...] [--noluck]
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");
const files = ["44.typing-core.js", "44.typing-meteor-words.js", "44.typing-territory-rules.js"];
const context = vm.createContext({ Math, Set, Map, Array, Number, String, Object, JSON, Infinity, console });
vm.runInContext(files.map((f) => fs.readFileSync(path.join(root, "games/44.typing", f), "utf8")).join("\n") + "\n;this.T = { WordTerritoryRules, WordTerritoryMatch, WordTerritoryBot, WordTerritoryRandom };", context);
const { WordTerritoryRules, WordTerritoryMatch, WordTerritoryBot, WordTerritoryRandom } = context.T;

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : fallback; };
const games = Number(option("games", 1000));
const language = option("lang", "ko");
args.forEach((arg, i) => {
  if (arg !== "--set") return;
  const [name, value] = args[i + 1].split("=");
  if (!(name in WordTerritoryRules)) throw new Error("없는 수치: " + name);
  WordTerritoryRules[name] = value.startsWith("[") ? JSON.parse(value) : Number(value);
});
if (args.includes("--noluck")) {
  Object.assign(WordTerritoryRules, { LUCK_BOX_RATIO: 0, LUCK_GOLD: 0, LUCK_BOMB: 0, LUCK_METEOR_MIN: 0, LUCK_METEOR_MAX: 0, LUCK_CATCHUP: 0, LUCK_METEOR_CATCHUP: 0, COMEBACK_LEFT_MS: -1 });
}

class Simulator {
  static STEP = 50;

  static play(speeds, seed) {
    const match = new WordTerritoryMatch(language, seed);
    const rng = new WordTerritoryRandom(seed ^ 0x9e3779b9);
    const bots = speeds.map((kpm, seat) => new WordTerritoryBot(seat, kpm, rng));
    for (let now = 0; !match.ended; now += Simulator.STEP) {
      match.tick(now);
      rng.shuffle(bots.slice()).forEach((bot) => bot.step(match, now));
    }
    const standings = match.standings();
    const top = standings.filter((row) => row.rank === 1);
    return { winner: rng.pick(top).seat, scores: match.scores() };
  }

  static field(speeds, label) {
    const wins = speeds.map(() => 0);
    const seatWins = [0, 0, 0, 0];
    let cells = 0;
    const totals = speeds.map(() => 0);
    for (let g = 0; g < games; g++) {
      const shift = g % 4;
      const seated = speeds.map((_, seat) => speeds[(seat + shift) % 4]);
      const { winner, scores } = Simulator.play(seated, 1000 + g * 7919);
      wins[(winner + shift) % 4]++;
      seatWins[winner]++;
      cells += scores.reduce((a, b) => a + b, 0);
      scores.forEach((score, seat) => { totals[(seat + shift) % 4] += score; });
    }
    const pct = (n) => (n / games * 100).toFixed(1) + "%";
    console.log("\n[" + label + "] " + games + "판, 판당 칸 합계 평균 " + (cells / games).toFixed(1));
    speeds.forEach((kpm, i) => console.log("  " + kpm + "타 우승 " + pct(wins[i]) + "  평균 " + (totals[i] / games).toFixed(1) + "칸"));
    console.log("  자리별 우승 " + seatWins.map(pct).join(" / "));
    return { wins: wins.map((n) => n / games), seats: seatWins.map((n) => n / games) };
  }
}

const started = Date.now();
const mixed = Simulator.field([300, 250, 200, 150], "300·250·200·150타");
const equal = Simulator.field([220, 220, 220, 220], "같은 실력 220타 네 명");
const checks = [
  ["150타 우승 8~16%", mixed.wins[3] >= 0.08 && mixed.wins[3] <= 0.16],
  ["300타 우승 38~50%", mixed.wins[0] >= 0.38 && mixed.wins[0] <= 0.50],
  ["같은 실력 자리별 25% ± 3%", equal.seats.every((p) => Math.abs(p - 0.25) <= 0.03)]
];
console.log("");
checks.forEach(([name, ok]) => console.log((ok ? "통과 " : "실패 ") + name));
console.log("(" + ((Date.now() - started) / 1000).toFixed(1) + "초)");
process.exitCode = checks.every(([, ok]) => ok) ? 0 : 1;
