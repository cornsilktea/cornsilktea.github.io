// 대회 관리·전광판 시험 화면 만들기. 실행: node tools/contest-board-lab.js → .claude/contest-board-lab.html
// 실제 Firebase 대신 메모리 DB(fetch·EventSource 흉내)를 쓴다. 주소 끝 &role=teacher|recorder|none 으로 계정을 고른다. &view=titles&seed=titles 는 타이틀 시험 자료로 시작한다.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const vm = require("vm");
const { ContestTitlesSeed } = require("./contest-titles-seed.js");
const seedRules = vm.runInNewContext(fs.readFileSync(path.join(root, "contest-board/contest-board-rules.js"), "utf8") + ";({ContestTournamentFactory})");
const titlesSeed = ContestTitlesSeed.fill(seedRules);
titlesSeed.archive.practice = ContestTitlesSeed.match(ContestTitlesSeed.CREATED, "1반", "2반", 12, 4);
delete titlesSeed.archive.m53;
delete titlesSeed.archive.m52.rp;
titlesSeed.replays = Object.fromEntries(Object.entries(titlesSeed.archive).filter(([, match]) => match.rp).map(([key, match]) => [key, ContestTitlesSeed.replay(match)]));
const page = fs.readFileSync(path.join(root, "contest-board.html"), "utf8");

const mock = `<script>
(function () {
  var params = new URLSearchParams(location.search);
  var role = params.get("role") || "teacher";
  var db = {}; try { db = JSON.parse(localStorage.getItem("lab_db") || "{}"); } catch (e) { db = {}; }
  if (params.get("seed") === "titles") { var seed = ${JSON.stringify(titlesSeed)}; db = { contestBoard: { current: "t1700000000000", tournaments: { t1700000000000: seed.tournament } }, matchArchive: { teambattle: seed.archive } }; }
  var replays = ${JSON.stringify(titlesSeed.replays)};
  var sources = [];
  function split(path) { return path.split("/").filter(Boolean); }
  function getAt(path) { var node = db; var parts = split(path); for (var i = 0; i < parts.length; i++) { if (node === null || typeof node !== "object") return null; node = node[parts[i]]; if (node === undefined) return null; } return node; }
  function setAt(path, value) {
    var parts = split(path);
    if (!parts.length) { db = value || {}; return; }
    var node = db;
    for (var i = 0; i < parts.length - 1; i++) { if (typeof node[parts[i]] !== "object" || node[parts[i]] === null) node[parts[i]] = {}; node = node[parts[i]]; }
    if (value === null) delete node[parts[parts.length - 1]]; else node[parts[parts.length - 1]] = JSON.parse(JSON.stringify(value));
    localStorage.setItem("lab_db", JSON.stringify(db));
  }
  window.__lab = { db: function () { return db; }, writes: [], role: role };
  window.PORTAL_CONFIG = { DB_URL: "https://mock.example/", STORAGE_BUCKET: "mock", isReady: function () { return true; } };
  window.PORTAL_USER = { uid: "u-" + role, email: role === "teacher" ? "teacher@dongma.sen.ms.kr" : "rec1@dongma.sen.ms.kr", name: role, getToken: function () { return Promise.resolve("token"); } };
  if (role === "teacher") localStorage.setItem("portal_teacher", "1"); else localStorage.removeItem("portal_teacher");
  if (role === "recorder") { db.contestBoard = db.contestBoard || {}; db.contestBoard.recorders = { "rec1@dongma,sen,ms,kr": true }; }
  window.fetch = function (url, options) {
    var replay = decodeURIComponent(String(url)).match(/replays\\/teambattle\\/(.*?)\\.gz/);
    if (replay) return new Promise(function (resolve) { setTimeout(resolve, 150); }).then(function () { return new Response(new Blob([JSON.stringify(replays[replay[1]])]).stream().pipeThrough(new CompressionStream("gzip"))); });
    var match = String(url).match(/^https:\\/\\/mock\\.example\\/(.*?)\\.json/);
    var p = match ? match[1] : "";
    var method = (options && options.method) || "GET";
    if (method === "GET") { var v = getAt(p); return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(v === undefined ? null : JSON.parse(JSON.stringify(v))); } }); }
    if (role === "none" || (role === "recorder" && !/\\/matches\\/[^/]+\\/(games|started)/.test(p))) return Promise.resolve({ ok: false, status: 401, json: function () { return Promise.resolve(null); } });
    window.__lab.writes.push([method, p]);
    setAt(p, JSON.parse(options.body));
    setTimeout(function () { sources.forEach(function (s) { (s.handlers.put || []).forEach(function (h) { h({}); }); }); }, 5);
    return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(null); } });
  };
  window.EventSource = function (url) { var self = this; this.handlers = {}; this.addEventListener = function (name, handler) { (self.handlers[name] = self.handlers[name] || []).push(handler); }; this.close = function () { sources = sources.filter(function (s) { return s !== self; }); }; sources.push(this); };
})();
</script>`;

const lab = page
  .replace('<script charset="utf-8" src="common/firebase-config.js"></script>', mock)
  .replace('<script charset="utf-8" src="common/account-login.js"></script>', "")
  .replace(/href="common\/theme.css"/, 'href="../common/theme.css"')
  .replace(/href="contest-board\/contest-board.css/, 'href="../contest-board/contest-board.css')
  .replace(/src="common\/(team-battle-role-book|account-match-kit|account-stats|fullscreen-keeper)/g, 'src="../common/$1')
  .replace(/src="games\//g, 'src="../games/')
  .replace(/src="contest-board\//g, 'src="../contest-board/');
fs.writeFileSync(path.join(root, ".claude", "contest-board-lab.html"), lab);
console.log("만듦: .claude/contest-board-lab.html (주소: /.claude/contest-board-lab.html?c=contest&view=admin&role=teacher)");
