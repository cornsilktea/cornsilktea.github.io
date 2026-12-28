// 47번 확인용 페이지를 .claude/ 에 만든다(.claude 는 커밋 안 됨 — 다른 컴퓨터에서는 이 스크립트를 한 번 돌린다).
//   fakeai-test.html  : 잠금 줄을 뺀 사본. window.__game 으로 게임 객체를 본다
//   fakeai-mock.html  : 가짜 Firebase(tools/fbmock.js, 같은 브라우저 창끼리 BroadcastChannel 로 공유)
//   fakeai-multi.html : fakeai-mock 네 칸(a 는 크게). 콘솔 도우미 click('a','btnCreate')·join('b', 코드)·game('a')
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const out = path.join(root, ".claude");
fs.mkdirSync(out, { recursive: true });
const page = fs.readFileSync(path.join(root, "47.fake-ai.html"), "utf8")
  .replace(/<script charset="utf-8" src="common\/access-guard\.js"[^>]*><\/script>/, "")
  .replace("<head>", '<head><base href="/"><script>window.__errors = []; addEventListener("error", (e) => __errors.push(String(e.message || (e.target && (e.target.src || e.target.href))) + " " + (e.lineno || ""))); addEventListener("unhandledrejection", (e) => __errors.push("P " + (e.reason && e.reason.stack || e.reason)));</script>')
  .replace("new FaBoot(", "window.__boot = new FaBoot(");
fs.writeFileSync(path.join(out, "fakeai-test.html"), page);
fs.writeFileSync(path.join(out, "fakeai-mock.html"), page
  .replace('<script src="https://www.gstatic.com/firebasejs/8.10.1/firebase-app.js"></script>', '<script src="/tools/fbmock.js"></script>')
  .replace('<script src="https://www.gstatic.com/firebasejs/8.10.1/firebase-database.js"></script>', ""));
fs.writeFileSync(path.join(out, "fakeai-multi.html"), `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>body{margin:0;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;height:100vh;background:#000}iframe{width:100%;height:100%;border:0}</style></head>
<body>${["a", "b", "c", "d"].map((id) => `<iframe id="${id}" src="/.claude/fakeai-mock.html?w=${id}"></iframe>`).join("")}
<script>
window.frameOf = (id) => document.getElementById(id).contentWindow;
window.game = (id) => frameOf(id).__boot.game;
window.click = (id, el) => frameOf(id).document.getElementById(el).click();
window.join = (id, code) => { frameOf(id).document.getElementById("joinCode").value = code; click(id, "btnJoin"); };
</script></body></html>`);
console.log("made .claude/fakeai-test.html, fakeai-mock.html, fakeai-multi.html");
