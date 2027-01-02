// 48번 확인용 페이지를 .claude/ 에 만든다(.claude 는 커밋 안 됨).
//   prophide-test.html  : 잠금 줄을 뺀 사본. window.__boot.game 으로 게임 객체를, window.__errors 로 오류를 본다
//   prophide-mock.html  : 가짜 Firebase(tools/fbmock.js). 저장소는 ?w= 별로 나눔
//   prophide-multi.html : prophide-mock 네 칸. 도우미 click('a','btnCreate')·join('b', 코드)·drive('a')·snap()
//   prophide-lan-two.html : 교실 서버 두 칸. node tools/lan-play-lab.js 1-1 .claude/prophide-lan.html 을 켠 뒤 http://localhost:8790/.claude/prophide-lan-two.html
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), out = path.join(root, ".claude");
fs.mkdirSync(out, { recursive: true });
const watch = '<base href="/"><script>window.__errors = []; addEventListener("error", (e) => __errors.push(String(e.message || (e.target && (e.target.src || e.target.href))) + " " + (e.lineno || "")), true); addEventListener("unhandledrejection", (e) => __errors.push("P " + (e.reason && e.reason.stack || e.reason)));</script>';
const ownStorage = '<script>(() => { const own = "w" + (new URLSearchParams(location.search).get("w") || "") + ":", kept = Storage.prototype; ["getItem", "setItem", "removeItem"].forEach((name) => { const plain = kept[name]; kept[name] = function (key, value) { return plain.call(this, own + key, value); }; }); })();</script>';
const source = fs.readFileSync(path.join(root, "48.prop-hide.html"), "utf8").replace("new PhBoot(", "window.__boot = new PhBoot(").replace("</body>", '<script src="/tools/prophide-driver.js"></script></body>');
const open = source.replace(/<script charset="utf-8" src="common\/access-guard\.js"[^>]*><\/script>/, "");
fs.writeFileSync(path.join(out, "prophide-test.html"), open.replace("<head>", "<head>" + watch));
fs.writeFileSync(path.join(out, "prophide-mock.html"), open.replace("<head>", "<head>" + watch + ownStorage)
  .replace('<script src="https://www.gstatic.com/firebasejs/8.10.1/firebase-app.js"></script>', '<script src="/tools/fbmock.js"></script>')
  .replace('<script src="https://www.gstatic.com/firebasejs/8.10.1/firebase-database.js"></script>', ""));
fs.writeFileSync(path.join(out, "prophide-lan.html"), source.replace("<head>", "<head>" + watch + ownStorage));
const grid = (ids, src) => `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>body{margin:0;display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;height:100vh;background:#000}iframe{width:100%;height:100%;border:0}</style></head>
<body>${ids.map((id, i) => `<iframe id="${id}" src="${src(id, i)}"></iframe>`).join("")}
<script>
window.ids = ${JSON.stringify(ids)};
window.frameOf = (id) => document.getElementById(id).contentWindow;
window.game = (id) => frameOf(id).__boot.game;
window.sl = (ms) => new Promise((done) => setTimeout(done, ms));
window.ready = (id) => { try { return !!game(id).stage && !frameOf(id).document.getElementById("startScreen").hidden; } catch (error) { return false; } };
window.allReady = async (ms = 25000) => { const end = performance.now() + ms; while (!ids.every(ready) && performance.now() < end) await sl(200); return ids.map(ready); };
window.errsOf = () => Object.fromEntries(ids.map((id) => [id, [...new Set(frameOf(id).__errors || [])].slice(0, 3)]));
window.run = (id) => { try { return game(id).runner; } catch (error) { return null; } };
window.snap = () => ids.map((id) => { const r = run(id); if (!r) return id + "-"; const m = r.match; return [id, "t" + r.link.time().toFixed(1), "별" + m.score, "기록" + m.events.length, "자리" + r.mySeat, r.court.judging ? "심판" : "", "빈" + m.seats.map((s) => (s.away ? 1 : 0)).join(""), m.winner || ""].join(" "); });
window.click = (id, el) => frameOf(id).document.getElementById(el).click();
window.join = (id, code) => { frameOf(id).document.getElementById("joinCode").value = code; click(id, "btnJoin"); };
window.drive = (id) => { const w = frameOf(id); w.__driver = new w.PropDriver(w); };
window.spread = (from, to) => { const a = run(from).match, b = run(to).match; return Math.max(...a.seats.map((s) => { const p = a.poseOf(s), q = b.poseOf(b.seats[s.index]); return Math.hypot(p.x - q.x, p.z - q.z); })).toFixed(2); };
window.logOf = (id) => JSON.stringify(run(id).match.events.map((e) => [e.k, e.t]));
</script></body></html>`;
fs.writeFileSync(path.join(out, "prophide-multi.html"), grid(["a", "b", "c", "d"], (id) => "/.claude/prophide-mock.html?w=" + id));
fs.writeFileSync(path.join(out, "prophide-lan-two.html"), grid(["a", "b"], (id, i) => "/.claude/prophide-lan.html?c=1-1&w=" + id + "&u=" + (i + 1)));
console.log("made .claude/prophide-test.html, prophide-mock.html, prophide-multi.html, prophide-lan.html, prophide-lan-two.html");
