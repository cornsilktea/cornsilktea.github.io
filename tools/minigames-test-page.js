// 32번 미니게임 모음 시험용 사본 만들기: node tools/minigames-test-page.js
// 잠금·새로고침·진짜 Firebase 줄을 뺀 사본을 .claude/ 에 만든다(.claude 는 커밋되지 않음). 32.minigames.html 이 바뀌면 다시 만든다.
//   .claude/minigames-test.html   가짜 Firebase(tools/fbmock.js, 같은 브라우저 창끼리만 통함)
//   .claude/minigames-multi.html  위 화면 여러 칸(?count=3, 최대 7). 콘솔 도우미: await run(["mole"]) 로 방 만들기·입장·시작, room() 으로 방 자료 보기
// 미리보기 서버(저장소 루트)에서 /.claude/minigames-multi.html 로 연다.
const fs = require("node:fs");
const path = require("node:path");

class MiniGamesTestPage {
  static REMOVED = ["common/firebase-config.js", "common/access-guard.js", "common/build-gate.js", "common/auto-refresh.js", "firebasejs/"];
  static HEAD = `<head>
<base href="/">
<script>
window.PORTAL_CONFIG = { API_KEY: "test", AUTH_DOMAIN: "", DB_URL: "", isReady: () => true };
window.requestAnimationFrame = (callback) => setTimeout(() => callback(performance.now()), 16);
window.cancelAnimationFrame = (id) => clearTimeout(id);
</script>
<script src="/tools/fbmock.js"></script>
<script>firebase.apps = [];</script>`;
  static MULTI = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>body{margin:0;display:flex;flex-wrap:wrap;background:#000}iframe{width:33.33vw;height:50vh;border:0}</style></head><body><script>
class MultiScreen {
  constructor(count) {
    sessionStorage.clear();
    localStorage.removeItem("minigames_seat_v1");
    this.frames = Array.from({ length: count }, () => {
      const frame = document.createElement("iframe");
      frame.src = "/.claude/minigames-test.html";
      document.body.appendChild(frame);
      return frame;
    });
  }
  element(index, id) { return this.frames[index].contentDocument.getElementById(id); }
  async until(check) {
    for (let tries = 0; tries < 240; tries++) {
      if (check()) return;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error("60초 안에 끝나지 않음: " + check);
  }
  ready(index) { const button = this.element(index, "btnCreate"); return !!button && !button.disabled; }
  async run(plan) {
    await this.until(() => this.frames.every((frame, index) => this.ready(index)));
    if (plan) this.frames.forEach((frame) => frame.contentWindow.eval("PlanBuilder.draw = () => " + JSON.stringify(plan)));
    this.element(0, "btnCreate").click();
    await this.until(() => Object.keys(this.rooms()).length > 0);
    this.code = Object.keys(this.rooms())[0];
    for (let index = 1; index < this.frames.length; index++) {
      this.element(index, "joinCode").value = this.code;
      this.element(index, "btnJoin").click();
      await this.until(() => Object.keys(this.room().players).length === index + 1);
    }
    this.element(0, "btnStart").click();
    await this.until(() => this.room().status === "play");
    return this.room();
  }
  rooms() { return (this.frames[0].contentWindow.__fbTree().minigames || {}).rooms || {}; }
  room() { return this.rooms()[this.code]; }
}
window.multi = new MultiScreen(Number(new URLSearchParams(location.search).get("count")) || 3);
window.run = (plan) => multi.run(plan);
window.room = () => multi.room();
</script></body></html>
`;

  constructor() {
    this.root = path.join(__dirname, "..");
    this.out = path.join(this.root, ".claude");
  }

  page() {
    const lines = fs.readFileSync(path.join(this.root, "32.minigames.html"), "utf8").split(/\r?\n/);
    const missing = MiniGamesTestPage.REMOVED.filter((name) => !lines.some((line) => line.includes(name)));
    if (missing.length || !lines.includes("<head>")) throw new Error("32.minigames.html 의 머리 줄이 바뀌었습니다: " + (missing.join(", ") || "<head>"));
    return lines.filter((line) => !MiniGamesTestPage.REMOVED.some((name) => line.includes(name))).join("\n").replace("<head>", MiniGamesTestPage.HEAD);
  }

  save(name, text) {
    fs.writeFileSync(path.join(this.out, name), text);
    console.log("만듦: .claude/" + name);
  }

  write() {
    const page = this.page();
    fs.mkdirSync(this.out, { recursive: true });
    this.save("minigames-test.html", page);
    this.save("minigames-multi.html", MiniGamesTestPage.MULTI);
  }
}

new MiniGamesTestPage().write();
