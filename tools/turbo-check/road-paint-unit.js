/* 24번 노면 선 검사: node tools/turbo-check/road-paint-unit.js
   굽은 비탈에서 노면 삼각형이 중앙선 위로 솟아 선이 끊겨 보이지 않는지 모든 코스에서 잰다.
   가장자리 흰 선은 참고로만 보여 준다(도쿄–오사카 급한 굽이 안쪽은 길 가장자리가 접혀 몇 칸 묻힌다).
   끝에 옛 방식(좌우 두 점짜리 노면)의 값도 함께 보여 준다 */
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

class RoadPaintCheck {
  static ROAD_LIFT = 0.05;
  static PAINTS = [
    { name: "중앙선", strict: true, lift: 0.064, offsets: () => [0.12, 0.21, 0.3, -0.12, -0.21, -0.3] },
    { name: "흰 선", strict: false, lift: 0.062, offsets: half => [0.35, 0.475, 0.6].flatMap(inset => [half - inset, inset - half]) }
  ];
  static SAFE_M = 0.004;
  static STEPS = 8;
  constructor() {
    const read = name => fs.readFileSync(path.join(__dirname, "../../games/24.turbo-lap/24.turbo-lap-" + name + ".js"), "utf8");
    [this.catalog, this.Line] = vm.runInNewContext(read("course-line") + "\n" + read("courses") + ";[TurboCourseCatalog, TurboCourseLine]", { console });
    this.failed = 0;
  }
  heightIn([a, b, c], x, z) {
    const area = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(area) < 1e-9) return -Infinity;
    const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / area, v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / area, w = 1 - u - v;
    return Math.min(u, v, w) < -1e-6 ? -Infinity : u * a.y + v * b.y + w * c.y;
  }
  roadNear(row, i, last) {
    const out = [];
    for (let k = Math.max(0, i - 3); k <= Math.min(last - 1, i + 3); k++) {
      const near = row(k), far = row(k + 1);
      for (let c = 0; c < near.length - 1; c++) out.push([near[c], near[c + 1], far[c]], [near[c + 1], far[c + 1], far[c]]);
    }
    return out;
  }
  lowest(line, row, offsets, lift) {
    const last = line.count - 1; let gap = Infinity, hidden = 0;
    for (let i = 0; i < last; i++) {
      const triangles = this.roadNear(row, i, last); let covered = false;
      offsets.forEach(off => {
        const from = line.edgeAt(i, off, lift), to = line.edgeAt(i + 1, off, lift);
        for (let s = 0; s <= RoadPaintCheck.STEPS; s++) {
          const k = s / RoadPaintCheck.STEPS, x = from.x + (to.x - from.x) * k, z = from.z + (to.z - from.z) * k, y = from.y + (to.y - from.y) * k;
          const over = y - Math.max(...triangles.map(t => this.heightIn(t, x, z)));
          gap = Math.min(gap, over); covered = covered || over < 0;
        }
      });
      if (covered) hidden++;
    }
    return { gap, hidden };
  }
  measure(key) {
    const line = new this.Line({ Vector3: CoursePoint, CatmullRomCurve3: CourseCurve }, this.catalog.ALL[key]), base = RoadPaintCheck.ROAD_LIFT, half = line.width / 2;
    RoadPaintCheck.PAINTS.forEach(({ name, strict, lift, offsets }) => {
      const now = this.lowest(line, i => line.roadRow(i, base), offsets(half), lift), old = this.lowest(line, line.band(half, -half, base, base), offsets(half), lift), ok = !strict || now.gap > RoadPaintCheck.SAFE_M;
      if (!ok) this.failed++;
      console.log((!strict ? "참고 " : ok ? "통과 " : "문제 ") + line.def.name, name, "| 노면 위 가장 낮은 높이", (now.gap * 1000).toFixed(1) + "mm", "묻힌 칸", now.hidden, "| 옛 방식", (old.gap * 1000).toFixed(1) + "mm", "묻힌 칸", old.hidden);
    });
  }
  run() { Object.keys(this.catalog.ALL).forEach(key => this.measure(key)); process.exit(this.failed ? 1 : 0); }
}
new RoadPaintCheck().run();
