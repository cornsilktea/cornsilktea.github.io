// 44번 운석 게임 버티는 시간 시뮬레이션. 게임 코드의 떨어지는 시간·간격·최대 개수 함수를 그대로 쓰고,
// 사람은 "가장 급한 운석부터, 낱말 보고 반응 시간 + 타수만큼 치기, 가끔 틀려서 다시 치기"로 흉내 낸다.
// 실행: node tools/meteor-sim.js [--kind word|sentence] [--lang ko|en] [--games 300] [--kpm 300,500,800] [--miss 0.06] [--react 0.35]
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");
const files = ["44.typing-core.js", "44.typing-meteor-words.js", "44.typing-meteor.js"];
const context = vm.createContext({ Math, Set, Map, Array, Number, String, Object, JSON, console });
vm.runInContext(files.map((f) => fs.readFileSync(path.join(root, "games/44.typing", f), "utf8")).join("\n") + "\n;this.T = { WordMeteorMode, SentenceMeteorMode, MeteorTypingGame, KeystrokeCounter, MeteorWordBank };", context);
const { WordMeteorMode, SentenceMeteorMode, MeteorTypingGame, KeystrokeCounter, MeteorWordBank } = context.T;

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : fallback; };
const kind = option("kind", "word");
const language = option("lang", "ko");
const games = Number(option("games", 300));
const speeds = option("kpm", "300,500,800").split(",").map(Number);
const missRate = Number(option("miss", 0.06));
const react = Number(option("react", 0.35));
const modeClass = kind === "word" ? WordMeteorMode : SentenceMeteorMode;
const mode = modeClass.prototype;
const pool = kind === "word" ? (language === "ko" ? MeteorWordBank.KO_WORDS : MeteorWordBank.EN_WORDS) : (language === "ko" ? MeteorWordBank.KO_LINES : MeteorWordBank.EN_LINES);
const keysOf = pool.map((text) => KeystrokeCounter.ofText(text));

class Player {
  static survive(kpm) {
    const step = 1 / 60;
    let time = 0, shields = MeteorTypingGame.SHIELDS, spawnTimer = 0.4, busyUntil = 0, target = null;
    const meteors = [];
    while (shields > 0 && time < 1200) {
      time += step;
      const level = 1 + Math.floor(time / modeClass.LEVEL_SECONDS);
      spawnTimer -= step;
      if (spawnTimer <= 0) {
        if (meteors.length < mode.maxOnScreen(level)) {
          meteors.push({ keys: keysOf[Math.floor(Math.random() * keysOf.length)], landAt: time + mode.fallSeconds(level) * (0.9 + Math.random() * 0.2) });
          spawnTimer = mode.spawnGap(level) * (0.8 + Math.random() * 0.4);
        } else spawnTimer = 0.3;
      }
      for (let i = meteors.length - 1; i >= 0; i--) {
        if (meteors[i].landAt > time) continue;
        if (meteors[i] === target) target = null;
        meteors.splice(i, 1);
        shields--;
      }
      if (target && time >= busyUntil) { meteors.splice(meteors.indexOf(target), 1); target = null; }
      if (!target && meteors.length && time >= busyUntil) {
        const cost = (m) => react + m.keys * 60 / kpm * (Math.random() < missRate ? 2 : 1);
        const order = meteors.slice().sort((a, b) => a.landAt - b.landAt);
        target = order.find((m) => m.landAt - time > react + m.keys * 60 / kpm) || order[0];
        busyUntil = time + cost(target);
      }
    }
    return time;
  }
}

const clock = (s) => Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
console.log(kind + " · " + language + " · " + games + "판 · 틀림 " + missRate * 100 + "% · 반응 " + react + "초");
speeds.forEach((kpm) => {
  const times = Array.from({ length: games }, () => Player.survive(kpm)).sort((a, b) => a - b);
  const mean = times.reduce((a, b) => a + b, 0) / games;
  console.log("  " + kpm + "타: 평균 " + clock(mean) + " (가운데 " + clock(times[Math.floor(games / 2)]) + ", 하위 10% " + clock(times[Math.floor(games * 0.1)]) + ", 상위 10% " + clock(times[Math.floor(games * 0.9)]) + ")");
});
