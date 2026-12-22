/* 24번 코스 모양 검사: node tools/turbo-check/course-unit.js [코스]
   길이, 가장 급한 굽이, 가장 가파른 곳, 길끼리 겹치는 곳의 높이 차이를 잰다 */
const fs = require("fs"), path = require("path"), vm = require("vm");

class CoursePoint {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
}

class CourseCurve {
  static DIVISIONS = 40;
  constructor(points, closed) {
    this.points = points; this.closed = closed; this.spans = closed ? points.length : points.length - 1;
    const total = this.spans * CourseCurve.DIVISIONS; this.lengths = [0];
    let before = this.at(0);
    for (let k = 1; k <= total; k++) { const now = this.at(k / total); this.lengths.push(this.lengths[k - 1] + Math.hypot(now.x - before.x, now.y - before.y, now.z - before.z)); before = now; }
  }
  getLength() { return this.lengths[this.lengths.length - 1]; }
  point(i) { const n = this.points.length; if (this.closed) return this.points[((i % n) + n) % n]; if (i < 0) { const [a, b] = this.points; return new CoursePoint(2 * a.x - b.x, 2 * a.y - b.y, 2 * a.z - b.z); } if (i >= n) { const a = this.points[n - 1], b = this.points[n - 2]; return new CoursePoint(2 * a.x - b.x, 2 * a.y - b.y, 2 * a.z - b.z); } return this.points[i]; }
  at(t) {
    const s = Math.min(t * this.spans, this.spans - 1e-9), i = Math.floor(s), k = s - i, p = [-1, 0, 1, 2].map(d => this.point(i + d));
    const mix = axis => { const [a, b, c, d] = p.map(q => q[axis]), u = (c - a) / 2, v = (d - b) / 2; return b + u * k + (-3 * b + 3 * c - 2 * u - v) * k * k + (2 * b - 2 * c + u + v) * k * k * k; };
    return new CoursePoint(mix("x"), mix("y"), mix("z"));
  }
  timeAt(u) { const want = u * this.getLength(), n = this.lengths.length - 1; let low = 0, high = n; while (high - low > 1) { const m = (low + high) >> 1; if (this.lengths[m] <= want) low = m; else high = m; } return (low + (want - this.lengths[low]) / ((this.lengths[high] - this.lengths[low]) || 1)) / n; }
  getPointAt(u) { return this.at(this.timeAt(u)); }
  getTangentAt(u) { const t = this.timeAt(u), a = this.at(Math.max(0, t - 1e-4)), b = this.at(Math.min(1, t + 1e-4)); return new CoursePoint(b.x - a.x, b.y - a.y, b.z - a.z).normalize(); }
}

class CourseCheck {
  static CLEARANCE_M = 7;
  static STEEPEST = 0.24;
  static OVERLAP_GAP_M = 90;
  constructor() {
    const read = name => fs.readFileSync(path.join(__dirname, "../../games/24.turbo-lap/24.turbo-lap-" + name + ".js"), "utf8");
    [this.catalog, this.Line] = vm.runInNewContext(read("course-line") + "\n" + read("courses") + ";[TurboCourseCatalog, TurboCourseLine]", { console });
    this.failed = 0;
  }
  measure(key) {
    const line = new this.Line({ Vector3: CoursePoint, CatmullRomCurve3: CourseCurve }, this.catalog.ALL[key]), pts = line.points, n = line.count, reach = line.width + 2 * this.Line.SHOULDER, apart = Math.round(CourseCheck.OVERLAP_GAP_M / line.step);
    let radius = 1e9, steep = 0, clear = Infinity, tight = 0, sharpAt = null;
    for (let i = 3; i < n - 3; i++) {
      const a = pts[i - 3].t, b = pts[i + 3].t, r = 6 * line.step / Math.max(1e-6, Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)));
      if (r < 30) tight++; if (r < radius) { radius = r; sharpAt = [pts[i].p.x, pts[i].p.z].map(Math.round); }
      steep = Math.max(steep, Math.abs(pts[i + 2].p.y - pts[i - 2].p.y) / (4 * line.step));
      for (let j = i + apart; j < n; j += 2) { if (!line.open && n - j + i < apart) continue; if (Math.hypot(pts[i].p.x - pts[j].p.x, pts[i].p.z - pts[j].p.z) < reach) clear = Math.min(clear, Math.abs(pts[i].p.y - pts[j].p.y)); }
    }
    const ok = clear > CourseCheck.CLEARANCE_M && steep < CourseCheck.STEEPEST; if (!ok) this.failed++;
    console.log((ok ? "통과 " : "문제 ") + line.def.name, "| 길이", Math.round(line.length), "간격", line.step.toFixed(2), "| 가장 급한 굽이", radius.toFixed(1) + "m", sharpAt.join(","), "| 30m 안 굽은 점", tight, "| 경사", (steep * 100).toFixed(1) + "%", "| 겹치는 곳 높이 차", clear === Infinity ? "없음" : clear.toFixed(1) + "m");
  }
  run() { const only = process.argv[2]; (only ? [only] : Object.keys(this.catalog.ALL)).forEach(key => this.measure(key)); process.exit(this.failed ? 1 : 0); }
}
new CourseCheck().run();
