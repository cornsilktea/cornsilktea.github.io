/* 코스 검사 도구가 함께 쓰는 점·곡선 계산(three 없이 node 에서 돌린다) */
class CoursePoint {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  clone() { return new CoursePoint(this.x, this.y, this.z); }
  add(p) { this.x += p.x; this.y += p.y; this.z += p.z; return this; }
  sub(p) { this.x -= p.x; this.y -= p.y; this.z -= p.z; return this; }
  multiplyScalar(k) { this.x *= k; this.y *= k; this.z *= k; return this; }
  lerp(p, k) { this.x += (p.x - this.x) * k; this.y += (p.y - this.y) * k; this.z += (p.z - this.z) * k; return this; }
  distanceTo(p) { return Math.hypot(this.x - p.x, this.y - p.y, this.z - p.z); }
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

module.exports = { CoursePoint, CourseCurve };
