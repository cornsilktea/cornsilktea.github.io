const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");
const files = ["games/32.minigames/last-tile/10-foundation.js", "games/32.minigames/81-egg-rules.js", "games/32.minigames/82-egg-play.js"];
const names = ["MathUtil", "SeededRandom", "RandomRange", "MathRandomSource", "EggScrambleRules", "EggScrambleAiTuning", "EggScrambleHexGrid", "EggScrambleObstacles", "EggScrambleCollision", "EggScrambleNest", "EggScrambleEgg", "EggScrambleBoard", "EggScrambleStateCodec", "EggScrambleSpawnPlan", "EggScrambleSpawner", "EggScrambleBounce", "EggScrambleNestSites", "EggScrambleStandings", "EggScrambleRunner", "EggScrambleHexPath", "EggScrambleDriverFactory", "EggScrambleArena", "EggScrambleReferee", "EggScramblePositionCodec", "MkRoomSplit"];
module.exports = function load() {
  const matchKit = fs.readFileSync(path.join(root, "common/match-kit.js"), "utf8");
  const split = matchKit.slice(matchKit.indexOf("class MkRoomSplit"), matchKit.indexOf("class MkBalancedRoomMatcher"));
  const src = files.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n") + "\n" + split + "\n;({" + names.join(",") + "})";
  return vm.runInNewContext(src, { console, Math, Set, Map, Array, Object, Number, String, Infinity, JSON, isFinite, Error });
};
