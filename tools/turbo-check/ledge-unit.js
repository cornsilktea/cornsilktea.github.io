/* 24번 떨어지는 구간 검사: node tools/turbo-check/ledge-unit.js
   난간 없는 구간이 있는 코스에서 차를 길 밖으로 몰아, 감속 없이 떨어지고 바닥에 닿은 뒤 1초쯤 지나 길 가운데로 돌아오는지,
   그 모습이 다른 학생 화면(늦게 도착하는 위치)과 관전 화면에도 똑같이 보이는지 잰다 */
const fs = require("fs"), path = require("path"), vm = require("vm");
const { CoursePoint, CourseCurve } = require("./course-math.js");

class LedgeCheck {
  static FRAME_SEC = 1 / 60;
  static SEND_MS = 100;
  static LAG_MS = 80;
  constructor() {
    const read = name => fs.readFileSync(path.join(__dirname, "../../games/24.turbo-lap/24.turbo-lap-" + name + ".js"), "utf8");
    [this.catalog, this.Line, this.Road, this.Driver, this.RemoteCar, this.StateLine, this.Fall] = vm.runInNewContext(["lan", "course-line", "courses", "drive", "rivals"].map(read).join("\n") + ";[TurboCourseCatalog, TurboCourseLine, TurboRoad, TurboDriver, TurboRemoteCar, TurboStateLine, TurboLedgeFall]", { performance, console });
    this.failed = 0; this.passed = 0;
  }
  expect(name, ok, detail) { if (ok) this.passed++; else { this.failed++; console.log("실패:", name, detail); } }
  drive(road, { at, turn, speed, sec = 6, watching = false }) {
    const events = new Proxy({}, { get: () => () => {} }), me = new this.Driver(() => road, events), seen = new this.RemoteCar("a", { visible: true }, () => road);
    me.placeAt(road.line.indexAt(at)); me.h += turn; me.v = speed;
    const result = { fellAt: -1, awaySec: 0, deepest: 0, slowed: false, falls: 0, seenFalls: 0, seenDeepest: 0, seenBack: false, apart: 0, backLat: 99, backSpeed: 99 }, mail = [];
    let before = false, seenBefore = false, sentAt = -1e9;
    for (let frame = 0; frame < sec * 60; frame++) {
      const now = 1e6 + frame * 1000 / 60;
      me.step(LedgeCheck.FRAME_SEC, { phase: before || !result.falls ? "race" : "done", pedals: { up: !result.falls, down: false, left: false, right: false }, gap: { behind: 0, side: 0 }, startLockSec: 0, collide: null });
      if (me.off) result.slowed = true;
      if (me.fall.active && !before) { result.falls++; result.fellAt = me.ci; }
      if (me.fall.active) { result.awaySec += LedgeCheck.FRAME_SEC; result.deepest = Math.max(result.deepest, me.fall.drop); }
      if (before && !me.fall.active) { result.backLat = Math.abs(road.lateral(me.ci, me.x, me.z)); result.backSpeed = me.v; }
      before = me.fall.active;
      if (now - sentAt > LedgeCheck.SEND_MS - 0.1) { sentAt = now; const line = this.StateLine.ofDriver(me); mail.push([now + LedgeCheck.LAG_MS, line.body + "," + Math.round(now) + "," + line.slide]); }
      while (mail.length && mail[0][0] <= now) seen.receive(mail.shift()[1], now, watching);
      if (!seen.seen) continue;
      seen.update(LedgeCheck.FRAME_SEC, now, watching);
      if (seen.fall.active && !seenBefore) result.seenFalls++;
      if (seen.fall.active) result.seenDeepest = Math.max(result.seenDeepest, seen.fall.drop);
      if (seenBefore && !seen.fall.active) result.seenBack = true;
      seenBefore = seen.fall.active;
    }
    result.apart = Math.hypot(seen.x - me.x, seen.z - me.z);
    return result;
  }
  check(key) {
    const line = new this.Line({ Vector3: CoursePoint, CatmullRomCurve3: CourseCurve }, this.catalog.ALL[key]), road = new this.Road(line), part = line.def.ledge, depth = this.Fall.DEPTH_M;
    const middle = part.from + (part.to - part.from) * 0.3;
    for (const [name, options] of [["왼쪽", { turn: 0.35, speed: 44 }], ["오른쪽", { turn: -0.35, speed: 44 }], ["느리게", { turn: 0.8, speed: 12 }], ["옆으로 곧장", { turn: 1.5, speed: 25 }], ["관전", { turn: 0.35, speed: 44, watching: true }]]) {
      const r = this.drive(road, { at: middle, ...options }), say = JSON.stringify(r);
      this.expect(name + ": 한 번 떨어진다", r.falls === 1, say);
      this.expect(name + ": 떨어지기 전에 감속 구간이 없다", !r.slowed, say);
      this.expect(name + ": 바닥까지 내려간다", Math.abs(r.deepest - depth) < 0.01, say);
      this.expect(name + ": 1초쯤 뒤 돌아온다", Math.abs(r.awaySec - this.Fall.BACK_SEC) < 0.1, say);
      this.expect(name + ": 길 가운데에 멈춰 선다", r.backLat < 0.01 && r.backSpeed === 0, say);
      this.expect(name + ": 다른 화면에서도 한 번 떨어진다", r.seenFalls === 1 && r.seenDeepest > depth * 0.9, say);
      this.expect(name + ": 다른 화면에서도 돌아온다", r.seenBack && r.apart < 0.5, say);
    }
    const outside = this.drive(road, { at: part.from - 0.03, turn: 0.5, speed: 30, sec: 1.5 });
    this.expect("구간 밖에서는 떨어지지 않고 감속한다", outside.falls === 0 && outside.slowed, JSON.stringify(outside));
  }
  run() {
    const keys = Object.keys(this.catalog.ALL).filter(key => this.catalog.ALL[key].ledge);
    this.expect("떨어지는 구간이 있는 코스가 있다", keys.length > 0, keys);
    keys.forEach(key => this.check(key));
    console.log("통과 " + this.passed + " · 문제 " + this.failed); process.exit(this.failed ? 1 : 0);
  }
}
new LedgeCheck().run();
