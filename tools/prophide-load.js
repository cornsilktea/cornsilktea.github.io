const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, ".."), files = ["48.prop-map.js", "48.prop-sight.js", "48.prop-rules.js", "48.prop-stars.js", "48.prop-bots.js", "48.prop-track.js", "48.prop-net.js"].map((file) => "games/48.prop-hide/" + file);

/* 규칙 코드만 불러온다. document·window 가 없는 곳에서 돌려 화면 코드가 섞이면 바로 오류가 난다 */
module.exports = function load() {
  const source = files.map((file) => fs.readFileSync(path.join(root, file), "utf8")).join("\n"), names = Array.from(source.matchAll(/^(?:abstract )?class (Ph\w+)/gm)).map((found) => found[1]);
  return vm.runInNewContext(source + "\n;({" + names.join(",") + "})", { console });
};
