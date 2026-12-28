// 47번 확인용 페이지를 .claude/ 에 만든다(.claude 는 커밋 안 됨 — 다른 컴퓨터에서는 이 스크립트를 한 번 돌린다).
//   fakeai-test.html  : 잠금 줄을 뺀 사본. window.__game 으로 게임 객체를 본다
//   fakeai-mock.html  : 가짜 Firebase(tools/fbmock.js, 같은 브라우저 창끼리 BroadcastChannel 로 공유, 저장소는 ?w= 별로 나눔)
//   fakeai-lan-two.html : 교실 서버 두 칸. node tools/lan-play-lab.js 1-1 .claude/fakeai-lan.html 을 켠 뒤 http://localhost:8790/.claude/fakeai-lan-two.html
//   fakeai-multi.html : fakeai-mock 네 칸(a 는 크게). 콘솔 도우미 click('a','btnCreate')·join('b', 코드)·game('a')
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const out = path.join(root, ".claude");
fs.mkdirSync(out, { recursive: true });
const page = fs.readFileSync(path.join(root, "47.fake-ai.html"), "utf8")
  .replace(/<script charset="utf-8" src="common\/access-guard\.js"[^>]*><\/script>/, "")
  .replace("<head>", '<head><base href="/"><script>window.__errors = []; addEventListener("error", (e) => __errors.push(String(e.message || (e.target && (e.target.src || e.target.href))) + " " + (e.lineno || ""))); addEventListener("unhandledrejection", (e) => __errors.push("P " + (e.reason && e.reason.stack || e.reason)));</script>')
  .replace("new FaBoot(", "window.__boot = new FaBoot(");
const ownStorage = '<script>(() => { const own = "w" + (new URLSearchParams(location.search).get("w") || "") + ":", kept = Storage.prototype; ["getItem", "setItem", "removeItem"].forEach((name) => { const plain = kept[name]; kept[name] = function (key, value) { return plain.call(this, own + key, value); }; }); })();</script>';
const driven = (html) => html.replace("</body>", '<script src="/tools/fakeai-driver.js"></script></body>');
fs.writeFileSync(path.join(out, "fakeai-test.html"), driven(page));
fs.writeFileSync(path.join(out, "fakeai-mock.html"), driven(page)
  .replace('<head><base href="/">', '<head><base href="/">' + ownStorage)
  .replace('<script src="https://www.gstatic.com/firebasejs/8.10.1/firebase-app.js"></script>', '<script src="/tools/fbmock.js"></script>')
  .replace('<script src="https://www.gstatic.com/firebasejs/8.10.1/firebase-database.js"></script>', ""));
const grid = (ids, src) => `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>body{margin:0;display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;height:100vh;background:#000}iframe{width:100%;height:100%;border:0}</style></head>
<body>${ids.map((id, i) => `<iframe id="${id}" src="${src(id, i)}"></iframe>`).join("")}
<script>
window.frameOf = (id) => document.getElementById(id).contentWindow;
window.game = (id) => frameOf(id).__boot.game;
window.sl = (ms) => new Promise((done) => setTimeout(done, ms));
window.ready = (id) => { try { return !!game(id).stage; } catch (error) { return false; } };
window.allReady = async () => { while (!${JSON.stringify(ids)}.every(ready)) await sl(200); await sl(1500); };
window.errsOf = () => Object.fromEntries(${JSON.stringify(ids)}.map((id) => [id, [...new Set(frameOf(id).__errors || [])].slice(0, 3)]));
window.run = (id) => (ready(id) ? game(id).runner : null);
window.snap = () => JSON.stringify(${JSON.stringify(ids)}.map((id) => { const r = run(id); if (!r) return id + "-"; const m = r.match; return [id, +r.link.time().toFixed(1), m.gauge, m.events.length, r.mySeat, r.referee ? 1 : 0, m.seats.map((s) => (s.away ? 1 : 0)).join("")]; }));
window.click = (id, el) => frameOf(id).document.getElementById(el).click();
window.join = (id, code) => { frameOf(id).document.getElementById("joinCode").value = code; click(id, "btnJoin"); };
</script></body></html>`;
fs.writeFileSync(path.join(out, "fakeai-multi.html"), grid(["a", "b", "c", "d"], (id) => "/.claude/fakeai-mock.html?w=" + id));
fs.writeFileSync(path.join(out, "fakeai-lan.html"), driven(fs.readFileSync(path.join(root, "47.fake-ai.html"), "utf8")
  .replace("<head>", '<head><base href="/"><script>window.__errors = []; addEventListener("error", (e) => __errors.push(String(e.message || ""))); addEventListener("unhandledrejection", (e) => __errors.push("P " + e.reason));</script>' + ownStorage)
  .replace("new FaBoot(", "window.__boot = new FaBoot(")));
fs.writeFileSync(path.join(out, "fakeai-lan-two.html"), grid(["a", "b"], (id, i) => "/.claude/fakeai-lan.html?c=1-1&w=" + id + "&u=" + (i + 1)));
console.log("made .claude/fakeai-test.html, fakeai-mock.html, fakeai-multi.html, fakeai-lan.html, fakeai-lan-two.html");
