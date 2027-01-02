const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, ".."), files = ["48.prop-map.js", "48.prop-sight.js", "48.prop-rules.js", "48.prop-stars.js", "48.prop-minds.js", "48.prop-bots.js", "48.prop-track.js", "48.prop-net.js"].map((file) => "games/48.prop-hide/" + file);

/* 규칙 코드만 불러온다. document·window 가 없는 곳에서 돌려 화면 코드가 섞이면 바로 오류가 난다 */
module.exports = function load() {
  const source = files.map((file) => fs.readFileSync(path.join(root, file), "utf8")).join("\n"), names = Array.from(source.matchAll(/^(?:abstract )?class (Ph\w+)/gm)).map((found) => found[1]);
  /* 함수 안에 넣어야 클래스·Math 를 브라우저만큼 빨리 찾는다. 바깥에 두면 시간이 몇 배로 부풀어 잰 값이 맞지 않는다 */
  return vm.runInNewContext("((Math, console) => {" + source + "\n;return {" + names.join(",") + "};})(Math, console)", { console });
};
