/* 24번 주행 기록 비교: 시계·난수를 고정하고 나 + AI 3대로 한 판을 끝까지 돌려 위치를 해시로 남긴다.
   코드를 옮기기 전후의 해시가 같으면 주행·AI·충돌·부스트·위치 보정이 그대로라는 뜻이다. 시험 화면(window.__m)에서 부른다 */
class TurboRaceTrace {
  constructor() { this.m = window.__m; this.clock = 1e6; this.seed = 1; }
  random() { this.seed = this.seed * 16807 % 2147483647; return (this.seed - 1) / 2147483646; }
  static hash(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(16); }
  fakeRoom() {
    const m = this.m, node = path => ({
      child: next => node(path ? path + "/" + next : next), update: () => Promise.resolve(), remove: () => Promise.resolve(), on() {}, off() {}, once: () => new Promise(() => {}),
      onDisconnect: () => ({ remove() {}, cancel() {} }), transaction: () => new Promise(() => {}),
      set: value => { const parts = path.split("/"); if (parts[0] === "st") m.onRemoteState(parts[1], value); else if (parts[0] === "hit" && parts[1] !== m.BT.myId) m.onBotHit(parts[1], value); return Promise.resolve(); }
    });
    return node("");
  }
  steer() {
    const m = this.m, P = m.P, S = m.S, keys = m.keys, ahead = d => { const j = P.ci + Math.round(d / m.SEG); return m.OPEN ? Math.min(m.N - 1, j) : (j + m.N) % m.N; };
    const a = S[ahead(10 + Math.abs(P.v) * 0.45)].p; let e = Math.atan2(-(a.x - P.x), -(a.z - P.z)) - P.h; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI;
    keys.left = e > 0.03; keys.right = e < -0.03; keys.up = true; keys.down = Math.abs(e) > 0.35 && P.v > 24;
  }
  run(course, { spectate = false, maxSec = 200 } = {}) {
    const m = this.m, BT = m.BT, real = { now: performance.now, date: Date.now, random: Math.random, render: m.renderer.render, frame: window.requestAnimationFrame };
    this.seed = 12345; const base = this.clock = 1e6, lines = [];
    performance.now = () => this.clock; Date.now = () => 1.7e12 + this.clock - base; Math.random = () => this.random(); m.renderer.render = () => {}; BT.serverOffset = 0;
    window.requestAnimationFrame = () => 0;
    const composer = window.__night && window.__night.composer, composerRender = composer && composer.render; if (composer) composer.render = () => {};
    try {
      const ids = ["b", "me", "c", "d"], cars = ["chironred", "valkyrieblue", "porschewhite", "chironyellow"]; window.__four = ids;
      m.resetMatchLocal(); m.setMode("battle");
      Object.assign(BT, { ref: this.fakeRoom(), myId: spectate ? "w" : "me", host: spectate ? "w" : "me", course, status: "countdown", raw: {}, players: {}, startAt: Date.now() + 3600 });
      ids.forEach((id, i) => { BT.players[id] = { nickname: id, team: i % 2 ? "right" : "left", seat: i, car: cars[i], joinedAt: i + 1, bot: spectate || id !== "me" }; });
      if (spectate) BT.players.w = { nickname: "w", team: "spec", car: cars[0], joinedAt: 9 };
      m.tick(this.clock); m.startMatchLocal(); this.seed = 777;
      for (let i = 0; i < maxSec * 60; i++) {
        this.clock += 1000 / 60;
        if (!spectate) this.steer();
        if (BT.status === "countdown" && m.state === "race") BT.status = "playing";
        m.tick(this.clock);
        if (i % 6 === 0) lines.push([i, m.state, spectate ? "" : [m.P.x, m.P.y, m.P.z, m.P.h, m.P.v, m.P.fin, m.P.lap, m.P.chase, m.P.boostT, m.P.kx, m.P.spin].map(v => v.toFixed(4)), Object.keys(BT.ents).map(id => { const e = BT.ents[id]; return [id, e.x, e.y, e.z, e.h, e.v, e.prog, e.fin, e.car.rotation.x].map(v => v.toFixed ? v.toFixed(4) : v).join(","); }).join(";"), [m.camera.position.x, m.camera.position.z, m.camera.fov].map(v => v.toFixed(3))].join("|"));
        if (Object.keys(BT.ents).length >= 3 && Object.values(BT.ents).every(e => e.fin) && (spectate || m.P.fin)) break;
      }
    } finally {
      performance.now = real.now; Date.now = real.date; Math.random = real.random; m.renderer.render = real.render; window.requestAnimationFrame = real.frame; if (composer) composer.render = composerRender;
      Object.assign(m.keys, { up: false, down: false, left: false, right: false });
    }
    this.lines = lines;
    const fins = Object.fromEntries(Object.keys(BT.ents).map(id => [id, BT.ents[id].fin])); if (!spectate) fins.me = m.P.fin;
    return { course, 해시: TurboRaceTrace.hash(lines.join("\n")), 줄: lines.length, 완주: fins };
  }
}
window.raceTrace = new TurboRaceTrace();
