/* 24번 상대 차 움직임 검사: node tools/turbo-check/rivals-unit.js
   같은 속도로 달리는 차의 위치를 0.1초마다 늦고 들쭉날쭉하게 보내고, 화면에 그려진 차가 진짜 차보다 한 프레임에 몇 cm 더 움직였는지 잰다 */
const fs = require("fs"), path = require("path"), vm = require("vm");

class RivalsCheck {
  static FRAME_MS = 1000 / 60;
  static ROAD = { currentProgress: x => x, isOff: () => false, lateral: () => 0, nearest: () => 0, nearestAnywhere: () => 0, locate: () => 0, along: () => 0, heightAt: () => 0, onLedge: () => false, isPastLedge: () => false, keptInside: (i, x, z) => ({ x, z }) };
  constructor() {
    const read = name => fs.readFileSync(path.join(__dirname, "../../games/24.turbo-lap/24.turbo-lap-" + name + ".js"), "utf8");
    [this.RemoteCar, this.Clock] = vm.runInNewContext(["lan", "course-line", "drive", "rivals"].map(read).join("\n") + ";[TurboRemoteCar, TurboFrameClock]", { performance });
    this.failed = 0; this.passed = 0; this.seed = 7;
  }
  random() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647; }
  expect(name, ok, detail) { if (ok) this.passed++; else { this.failed++; console.log("실패:", name, detail); } }
  truth(sec, turning) { const v = 48, h = turning * sec; return turning ? { x: v / turning * (Math.cos(h) - 1), z: -v / turning * Math.sin(h), h, v } : { x: 0, z: -v * sec, h: 0, v }; }
  shake({ lag, jitter, turning = 0, watching = false }) {
    const car = new this.RemoteCar("a", { visible: true }, () => RivalsCheck.ROAD), mail = [], steps = []; let sent = -1e9, arrived = 0, before = null;
    for (let frame = 0; frame < 1800; frame++) {
      const now = 1e6 + frame * RivalsCheck.FRAME_MS, at = this.truth(frame / 60, turning);
      if (now - sent > 99.9) { sent = now; arrived = Math.max(arrived, now + lag + jitter * this.random()); mail.push([arrived, [at.x.toFixed(2), at.z.toFixed(2), at.h.toFixed(3), at.v, 0.5, 0, 0, Math.round(now), 0, 0].join(",")]); }
      while (mail.length && mail[0][0] <= now) car.receive(mail.shift()[1], now, watching);
      if (!car.seen) continue;
      car.update(1 / 60, now, watching);
      const moved = before && Math.hypot(car.x - before.x, car.z - before.z) * 100 - 80;
      if (before && frame > 120) steps.push(moved);
      before = { x: car.x, z: car.z };
    }
    return Math.sqrt(steps.reduce((sum, step) => sum + step * step, 0) / steps.length);
  }
  run() {
    [["지연이 일정할 때", { lag: 40, jitter: 0 }, 1.5], ["보통 인터넷", { lag: 60, jitter: 60 }, 2], ["느린 인터넷", { lag: 120, jitter: 200 }, 3], ["굽은 길", { lag: 60, jitter: 60, turning: 0.5 }, 4], ["관전", { lag: 60, jitter: 60, watching: true }, 8]]
      .forEach(([name, options, limit]) => { const cm = this.shake(options); this.expect(name + " 프레임마다 어긋남(cm)", cm < limit, cm.toFixed(2)); });
    const clock = new this.Clock(); let worst = 0, last = 0;
    for (let i = 0; i < 600; i++) { clock.startFrame(i * RivalsCheck.FRAME_MS, 5e5 + i * RivalsCheck.FRAME_MS + this.random() * 8); if (i > 200) worst = Math.max(worst, Math.abs(clock.wallNow() - last - RivalsCheck.FRAME_MS)); last = clock.wallNow(); }
    this.expect("화면 시계는 프레임마다 고르게(ms)", worst < 0.3, worst);
    clock.startFrame(1e4, 9e5); this.expect("기기 시각이 크게 바뀌면 바로 따라감", clock.wallNow() === 9e5, clock.wallNow());
    console.log("통과 " + this.passed + " · 문제 " + this.failed); process.exit(this.failed ? 1 : 0);
  }
}
new RivalsCheck().run();
