/* 24번 코스 모양 검사: node tools/turbo-check/course-unit.js [코스]
   길이, 가장 급한 굽이, 가장 가파른 곳, 길끼리 겹치는 곳의 높이 차이를 잰다 */
const fs = require("fs"), path = require("path"), vm = require("vm");
const { CoursePoint, CourseCurve } = require("./course-math.js");

class CourseCheck {
  static CLEARANCE_M = 7;
  static CURB_M = 1.6;
  static STEEPEST = 0.24;
  static OVERLAP_GAP_M = 90;
  constructor() {
    const read = name => fs.readFileSync(path.join(__dirname, "../../games/24.turbo-lap/24.turbo-lap-" + name + ".js"), "utf8");
    [this.catalog, this.Line] = vm.runInNewContext(read("course-line") + "\n" + read("courses") + ";[TurboCourseCatalog, TurboCourseLine]", { console });
    this.failed = 0;
  }
  measure(key) {
    const line = new this.Line({ Vector3: CoursePoint, CatmullRomCurve3: CourseCurve }, this.catalog.ALL[key]), pts = line.points, n = line.count, reach = line.width + 2 * this.Line.SHOULDER, apart = Math.round(CourseCheck.OVERLAP_GAP_M / line.step);
    let kink = 1e9, radius = 1e9, steep = 0, clear = Infinity, tight = 0, sharpAt = null;
    for (let i = 3; i < n - 3; i++) {
      const a = pts[i - 3].t, b = pts[i + 3].t, r = 6 * line.step / Math.max(1e-6, Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)));
      const c = pts[i - 1].t, d = pts[i + 1].t; kink = Math.min(kink, 2 * line.step / Math.max(1e-6, Math.abs(Math.atan2(c.x * d.z - c.z * d.x, c.x * d.x + c.z * d.z))));
      if (r < 30) tight++; if (r < radius) { radius = r; sharpAt = [pts[i].p.x, pts[i].p.z].map(Math.round); }
      steep = Math.max(steep, Math.abs(pts[i + 2].p.y - pts[i - 2].p.y) / (4 * line.step));
      for (let j = i + apart; j < n; j += 2) { if (!line.open && n - j + i < apart) continue; if (Math.hypot(pts[i].p.x - pts[j].p.x, pts[i].p.z - pts[j].p.z) < reach) clear = Math.min(clear, Math.abs(pts[i].p.y - pts[j].p.y)); }
    }
    const ok = clear > CourseCheck.CLEARANCE_M && steep < CourseCheck.STEEPEST; if (!ok) this.failed++;
    console.log((ok ? "통과 " : "문제 ") + line.def.name, "| 길이", Math.round(line.length), "간격", line.step.toFixed(2), "| 가장 급한 굽이", radius.toFixed(1) + "m", sharpAt.join(","), "| 한 점에서 꺾임", kink.toFixed(1) + "m" + (kink < line.width / 2 + CourseCheck.CURB_M ? "(연석이 접힘)" : ""), "| 30m 안 굽은 점", tight, "| 경사", (steep * 100).toFixed(1) + "%", "| 겹치는 곳 높이 차", clear === Infinity ? "없음" : clear.toFixed(1) + "m");
  }
  run() { const only = process.argv[2]; (only ? [only] : Object.keys(this.catalog.ALL)).forEach(key => this.measure(key)); process.exit(this.failed ? 1 : 0); }
}
new CourseCheck().run();
