// 32번 알 모으기 규칙 엔진(화면·three 없음)을 node 에서 불러온다. egg-unit·egg-reach·egg-sim 이 같이 쓴다.
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");
const files = ["games/32.minigames/last-tile/10-foundation.js", "games/32.minigames/81-egg-rules.js", "games/32.minigames/82-egg-play.js"];
const names = ["MathUtil", "SeededRandom", "RandomRange", "MathRandomSource", "EggScrambleRules", "EggScrambleAiTuning", "EggScrambleHexGrid", "EggScrambleObstacles",
  "EggScrambleNestSites", "EggScrambleNest", "EggScrambleEgg", "EggScrambleBoard", "EggScrambleStateCodec", "EggScrambleSpawnPlan", "EggScrambleStandings",
  "EggScrambleHexPath", "EggScrambleRunner", "EggScrambleMovement", "EggScramblePositionCodec", "EggScrambleArena", "EggScrambleReferee",
  "EggScrambleDriverFactory", "EggScrambleMatch", "EggScrambleSilentOutlet", "MkRoomSplit"];

function load() {
  const matchKit = fs.readFileSync(path.join(root, "common/match-kit.js"), "utf8");
  const split = matchKit.slice(matchKit.indexOf("class MkRoomSplit"), matchKit.indexOf("class MkBalancedRoomMatcher"));
  const src = files.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") + "\n" + split + "\n;({" + names.join(",") + "})";
  return vm.runInNewContext(src, { console, Math, Set, Map, Array, Object, Number, String, Infinity, JSON, isFinite, Error });
}

const E = load();

// 시험용 한 판: 사람 없이 방장 기기 하나, 선수 위치를 직접 옮겨 가며 판정을 본다.
class EggWorld {
  constructor(count = 3, seed = 7, options = {}) {
    this.seed = seed;
    this.startAt = 1000;
    this.now = this.startAt;
    this.published = 0;
    this.host = { isHost: () => options.host !== false };
    const participants = [];
    for (let i = 0; i < count; i++) participants.push({ id: "p" + i, nick: "p" + i, ai: !!options.ai, slot: i });
    const outlet = { publishBoard: () => { this.published++; } };
    const still = { axis: () => ({ x: 0, z: 0 }) };
    this.match = new E.EggScrambleMatch(seed, this.startAt, participants, options.localId || "nobody", still, this.host, options.random || new E.SeededRandom(seed * 31 + 5), outlet);
    this.board = this.match.board;
    this.arena = this.match.arena;
    this.grid = this.match.grid;
    this.plan = this.match.plan;
    this.referee = this.match.referee;
  }
  runner(id) { return this.arena.get(id).runner; }
  place(id, x, z) { const r = this.runner(id); r.x = x; r.z = z; r.vx = 0; r.vz = 0; }
  park(id) { const spot = this.arena.nestSpot(id); this.place(id, spot.x * 0.62, spot.z * 0.62); }
  parkAll() { this.arena.ids().forEach((id) => this.park(id)); }
  stepReferee() { this.referee.step(this.now); }
}

module.exports = { E, EggWorld };
