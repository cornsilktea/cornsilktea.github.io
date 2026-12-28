const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");
const files = ["47.fake-map.js", "47.fake-crowd.js", "47.fake-rules.js", "47.fake-track.js"].map((f) => "games/47.fake-ai/" + f);
module.exports = function load() {
  const present = files.filter((f) => fs.existsSync(path.join(root, f)));
  const src = present.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n");
  const names = Array.from(src.matchAll(/^class (Fa\w+)/gm)).map((m) => m[1]);
  return vm.runInNewContext(src + "\n;({" + names.join(",") + "})", { console });
};
