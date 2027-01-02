// 48번 확인용 페이지 .claude/prophide-test.html 을 만든다(.claude 는 커밋 안 됨).
// 잠금 줄을 뺀 사본이고 window.__boot.game 으로 게임 객체를, window.__errors 로 오류를 본다.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), out = path.join(root, ".claude");
fs.mkdirSync(out, { recursive: true });
const watch = '<base href="/"><script>window.__errors = []; addEventListener("error", (e) => __errors.push(String(e.message || (e.target && (e.target.src || e.target.href))) + " " + (e.lineno || "")), true); addEventListener("unhandledrejection", (e) => __errors.push("P " + (e.reason && e.reason.stack || e.reason)));</script>';
fs.writeFileSync(path.join(out, "prophide-test.html"), fs.readFileSync(path.join(root, "48.prop-hide.html"), "utf8")
  .replace(/<script charset="utf-8" src="common\/access-guard\.js"[^>]*><\/script>/, "")
  .replace("<head>", "<head>" + watch)
  .replace("new PhBoot(", "window.__boot = new PhBoot("));
console.log("made .claude/prophide-test.html");
