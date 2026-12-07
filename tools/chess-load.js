// 43번 아레나 체스: 컴파일된 규칙 엔진을 node 에서 불러온다. 화면 코드는 넣지 않는다.
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");
const files = ["data", "hex", "combat", "perks", "skills", "sides", "economy", "bot"].map((f) => "games/43.arena-chess/43.chess-" + f + ".js");
const names = ["ChessMerge", "ChessBalance", "ChessStarScale", "ChessRng", "ChessUnitBook", "ChessMonsterBook", "ChessTraitBook", "ChessItemBook", "ChessHex", "ChessOvertime", "ChessCombat", "ChessFighter", "ChessKitBook", "ChessGearBook", "ChessTraitRules", "ChessSquadSide", "ChessMonsterSide", "ChessRoundPlan", "ChessPool", "ChessShop", "ChessPlayer", "ChessPiece", "ChessPairing", "ChessGame", "ChessFormation", "ChessBot"];
module.exports = function load() {
  const body = files.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n");
  const every = [...new Set([...names, ...[...body.matchAll(/^(?:abstract )?class (\w+)/gm)].map((m) => m[1])])];
  const src = body + "\n;({" + every.join(",") + "})";
  return vm.runInNewContext(src, { console, Math, Set, Map, Array, Object, Number, String, Int32Array, Infinity, JSON, isFinite, Error });
};
