// 44번 타자 연습 시험용 사본 만들기(.claude 는 커밋되지 않음). 미리보기 서버로 연다.
//   .claude/typing-test.html   잠금 줄을 뺀 사본(실제 Firebase)
//   .claude/typing-mock.html   가짜 Firebase(tools/fbmock.js, 같은 브라우저 창끼리만 통함)
//   .claude/typing-multi.html  가짜 Firebase 화면 4개(a 방장 · b·c·d 손님)를 한 장에
// 미리보기 창은 requestAnimationFrame 을 느리게 돌려서 사본은 setTimeout 으로 바꿔 둔다.
// 사용: node tools/typing-test-page.js
const fs = require("fs"), path = require("path");

class TypingTestPage {
  static GUARD = ["common/access-guard.js"];
  static SERVER = ["firebasejs/"];
  static NEWLINE = String.fromCharCode(10);
  static FAST_FRAMES = '<script>window.requestAnimationFrame = (run) => setTimeout(() => run(performance.now()), 16);</script>';
  static OWN_STORAGE = '<script>(() => { const tag = new URLSearchParams(location.search).get("as"); if (!tag) return; ["sessionStorage", "localStorage"].forEach((name) => { const s = window[name]; const wrap = { getItem: (k) => s.getItem(tag + "_" + k), setItem: (k, v) => s.setItem(tag + "_" + k, v), removeItem: (k) => s.removeItem(tag + "_" + k) }; Object.defineProperty(window, name, { value: wrap }); }); })();</script>';

  constructor() {
    this.root = path.join(__dirname, "..");
    this.lines = fs.readFileSync(path.join(this.root, "44.typing.html"), "utf8").split(String.fromCharCode(13)).join("").split(TypingTestPage.NEWLINE);
    fs.mkdirSync(path.join(this.root, ".claude"), { recursive: true });
  }

  page(skipped, extraHead) {
    const kept = this.lines.filter((line) => !skipped.some((name) => line.includes(name)));
    const stamp = "?v=" + Date.now();
    return kept.join(TypingTestPage.NEWLINE).replace("<head>", "<head>" + TypingTestPage.NEWLINE + '<base href="../">' + TypingTestPage.FAST_FRAMES + extraHead).replace(/[?]v=[0-9a-z]+/g, stamp);
  }

  save(name, text) {
    fs.writeFileSync(path.join(this.root, ".claude", name), text);
    console.log("만듦: .claude/" + name);
  }

  write() {
    this.save("typing-test.html", this.page(TypingTestPage.GUARD, ""));
    this.save("typing-mock.html", this.page(TypingTestPage.GUARD.concat(TypingTestPage.SERVER), TypingTestPage.OWN_STORAGE + TypingTestPage.NEWLINE + '<script src="/tools/fbmock.js"></script>'));
    const frames = ["a", "b", "c", "d"].map((id) => '<iframe id="' + id + '" src="/.claude/typing-mock.html?as=' + id + '"></iframe>').join("");
    this.save("typing-multi.html", '<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;display:flex;flex-wrap:wrap;background:#000}iframe{width:50vw;height:50vh;border:0}</style></head><body>' + frames + "</body></html>");
  }
}

new TypingTestPage().write();
