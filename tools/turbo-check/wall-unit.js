/* 24번 벽 뚫기 검사: node tools/turbo-check/wall-unit.js [코스]
   bodyClear 코스의 모든 구간에서 차를 여러 각도·속도로 벽에 들이박고, 차 네 모서리가 벽 안쪽 면을 넘는지 잰다. 상대 화면에 보이는 차도 같이 잰다 */
const fs = require("fs"), path = require("path"), vm = require("vm");
const { CoursePoint, CourseCurve } = require("./course-math.js");

class WallCheck {
  static FRAME_SEC = 1 / 60;
  static SPACING = 12;
  static ALLOWED_M = 0.12;
  constructor() {
    const read = name => fs.readFileSync(path.join(__dirname, "../../games/24.turbo-lap/24.turbo-lap-" + name + ".js"), "utf8");
    [this.catalog, this.Line, this.Road, this.Driver, this.RemoteCar, this.StateLine] = vm.runInNewContext(["lan", "course-line", "courses", "drive", "rivals"].map(read).join("\n") + ";[TurboCourseCatalog, TurboCourseLine, TurboRoad, TurboDriver, TurboRemoteCar, TurboStateLine]", { performance, console });
    this.failed = 0; this.passed = 0;
  }
  expect(name, ok, detail) { if (ok) this.passed++; else { this.failed++; console.log("실패:", name, detail); } }
  sticksOut(road, car, h) {
    const { long, wide } = this.Road.CAR_HALF, fx = -Math.sin(h), fz = -Math.cos(h); let worst = -Infinity;
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const x = car.x + fx * long * a - fz * wide * b, z = car.z + fz * long * a + fx * wide * b, at = road.nearest(x, z, car.ci), { lim } = road.line.points[at];
      if (road.onLedge(at)) continue;
      const face = lim ? lim + this.Road.NARROW_FACE_M : road.line.width / 2 + this.Line.SHOULDER - this.Road.RAIL_ROOM_M; worst = Math.max(worst, Math.abs(road.lateral(at, x, z)) - face);
    }
    return worst;
  }
  crash(road, at, turn, speed) {
    const events = new Proxy({}, { get: () => () => {} }), me = new this.Driver(() => road, events), seen = new this.RemoteCar("a", { visible: true }, () => road), mail = []; let mine = -Infinity, theirs = -Infinity, sentAt = -1e9;
    me.placeAt(at); me.h += turn; me.v = speed;
    for (let frame = 0; frame < 75; frame++) {
      const now = 1e6 + frame * 1000 / 60;
      me.step(WallCheck.FRAME_SEC, { phase: "race", pedals: { up: true, down: false, left: turn > 0, right: turn < 0 }, gap: { behind: 0, side: 0 }, startLockSec: 0, collide: null });
      if (!me.fall.active) mine = Math.max(mine, this.sticksOut(road, me, me.h));
      if (now - sentAt > 99.9) { sentAt = now; const line = this.StateLine.ofDriver(me); mail.push([now + 80, line.body + "," + Math.round(now) + "," + line.slide]); }
      while (mail.length && mail[0][0] <= now) seen.receive(mail.shift()[1], now, false);
      if (!seen.seen) continue;
      seen.update(WallCheck.FRAME_SEC, now, false);
      if (!seen.fall.active) theirs = Math.max(theirs, this.sticksOut(road, seen, seen.h));
    }
    return { mine, theirs };
  }
  check(key) {
    const line = new this.Line({ Vector3: CoursePoint, CatmullRomCurve3: CourseCurve }, this.catalog.ALL[key]), road = new this.Road(line), worst = { mine: { over: -Infinity }, theirs: { over: -Infinity } };
    for (let at = 20; at < line.count - 120; at += WallCheck.SPACING) for (const turn of [-1.4, -0.6, -0.2, 0.2, 0.6, 1.4]) for (const speed of [15, 48]) {
      const out = this.crash(road, at, turn, speed);
      for (const who of ["mine", "theirs"]) if (out[who] > worst[who].over) worst[who] = { over: out[who], at, turn, speed };
    }
    this.expect("내 차가 벽 안에 있다", worst.mine.over < WallCheck.ALLOWED_M, JSON.stringify(worst.mine));
    this.expect("상대 차가 벽 안에 있다", worst.theirs.over < WallCheck.ALLOWED_M, JSON.stringify(worst.theirs));
    console.log(key + " 벽 면을 넘은 최대 거리(m): 내 차 " + worst.mine.over.toFixed(2) + " · 상대 차 " + worst.theirs.over.toFixed(2));
  }
  run() {
    const wanted = process.argv[2]; Object.keys(this.catalog.ALL).filter(key => wanted ? key === wanted : this.catalog.ALL[key].bodyClear).forEach(key => this.check(key));
    console.log("통과 " + this.passed + " · 문제 " + this.failed); process.exit(this.failed ? 1 : 0);
  }
}
new WallCheck().run();
