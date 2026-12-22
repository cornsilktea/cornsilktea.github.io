/* .claude/turbo-multi.html(시험 화면)과 .claude/turbo-multi-child.html(게임 한 칸)을 만든다. 설명은 multi.js 머리 주석 */
const fs = require("fs"), path = require("path");

class MultiPageMaker {
  static ROOT = path.join(__dirname, "../..");
  static CHILD = `<head><base href="/"><script>(() => {
  const who = new URLSearchParams(location.search).get("who"), top = window.parent, mine = key => /^portal_profile/.test(key) ? key + "@" + who : "multi@" + who + "@" + key, P = Storage.prototype, get = P.getItem, set = P.setItem, del = P.removeItem;
  P.getItem = function (key) { return get.call(this, mine(key)); }; P.setItem = function (key, value) { set.call(this, mine(key), value); }; P.removeItem = function (key) { del.call(this, mine(key)); };
  sessionStorage.removeItem("x"); Object.keys(sessionStorage).filter(key => key.startsWith("multi@" + who + "@")).forEach(key => del.call(sessionStorage, key));
  performance.now = () => top.multi.now(); Date.now = () => top.multi.epoch + top.multi.now(); window.requestAnimationFrame = () => 0; window.alert = window.confirm = () => true;
  const client = top.multiClients[who]; window.firebase = { apps: [1], initializeApp() {}, database: () => client.database() };
  window.addEventListener("error", e => top.multi.errors.push(who + ": " + e.message)); window.addEventListener("unhandledrejection", e => top.multi.errors.push(who + ": " + (e.reason && e.reason.message || e.reason)));
  window.__who = who;
})();</script>`;
  static HOOK = `window.__m={THREE,world,scene,camera,renderer,P,courseStage,courseWarmup,carFactory,garage,drivePad,keys:drivePad.keys,tick,BT,BOTS,racerIds,standings,standIns,leaveWatch,raceRoster,turboRandom,spectatorScreen,showCard,leaveRoom,get courseKey(){return course},get cardNow(){return cardNow},get state(){return state},get elapsed(){return elapsed},get S(){return courseStage.line.points},get N(){return courseStage.line.count},get SEG(){return courseStage.line.step},get OPEN(){return courseStage.line.open}};\n`;
  run() {
    let html = fs.readFileSync(path.join(MultiPageMaker.ROOT, "24.turbo-lap.html"), "utf8").replace(/\r\n/g, "\n");
    html = html.replace(/<script[^>]*access-guard\.js[^>]*><\/script>/, "").replace("<head>", MultiPageMaker.CHILD).replace("function refreshNick() { const nick = PlayerProfile.storedNick();", "PlayerProfile.storedNick = () => window.__who;\nfunction refreshNick() { const nick = PlayerProfile.storedNick();");
    const end = html.lastIndexOf("requestAnimationFrame(frame);\n})();");
    if (end < 0 || html.indexOf("window.__who;\nfunction") < 0) throw new Error("게임 파일 모양이 바뀌었습니다");
    this.save("turbo-multi-child.html", html.slice(0, end) + MultiPageMaker.HOOK + html.slice(end));
    this.save("turbo-multi.html", '<!doctype html><meta charset="utf-8"><title>터보 랩 여러 명 시험</title><style>body{margin:0;background:#111}iframe{border:0;width:100vw;height:100vh;display:block}</style><div id="box"></div><script src="/tools/turbo-check/multi.js"></script>');
  }
  save(name, text) { fs.writeFileSync(path.join(MultiPageMaker.ROOT, ".claude", name), text); }
}
new MultiPageMaker().run();
