/* 24번 하와이 섬 굽기: 산맥을 세우고 빗물 침식을 계산해 땅 높이(코드)·색 그림·빛 방향 그림을 만든다.
   쓰는 법: node tools/turbo-car-lab/server.js 를 켜고 /tools/turbo-island/index.html 을 연 뒤 콘솔에서 await islandBake.run() → 화면에서 보고 await islandBake.save()
   길 좌표(24.turbo-lap-courses.ts)나 24.turbo-lap-hawaii-plan.ts 를 바꾸면 다시 굽고, 그림 주소의 ?v= 를 올린다. */
class BakeMath {
  static smooth(v, a, b) { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); }
  static mix(a, b, k) { return a + (b - a) * k; }
  static speck(x, z) { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  static noise(x, z) {
    const cx = Math.floor(x), cz = Math.floor(z), u = x - cx, w = z - cz, a = u * u * (3 - 2 * u), b = w * w * (3 - 2 * w), s = BakeMath.speck;
    return BakeMath.mix(BakeMath.mix(s(cx, cz), s(cx + 1, cz), a), BakeMath.mix(s(cx, cz + 1), s(cx + 1, cz + 1), a), b);
  }
  static fbm(x, z, octaves) { let sum = 0, gain = 0.5, total = 0; for (let k = 0; k < octaves; k++) { sum += BakeMath.noise(x, z) * gain; total += gain; gain *= 0.5; const t = x * 1.6 - z * 1.2; z = x * 1.2 + z * 1.6 + 7.3; x = t + 3.1; } return sum / total; }
  static random(seed) { let s = seed; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  static toPath(points, x, z) {
    let best = { d: Infinity, h: 0 };
    for (let i = 1; i < points.length; i++) {
      const [ax, az, ah = 0] = points[i - 1], [bx, bz, bh = 0] = points[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < best.d) best = { d, h: ah + (bh - ah) * t };
    }
    return best;
  }
}

class BakeField {
  constructor(frame, cell) { this.frame = frame; this.cell = cell; this.w = Math.round(frame.width / cell) + 1; this.h = Math.round(frame.depth / cell) + 1; this.y = new Float32Array(this.w * this.h); }
  fill(heightAt) { for (let r = 0; r < this.h; r++) for (let c = 0; c < this.w; c++) this.y[r * this.w + c] = heightAt(this.frame.x + c * this.cell, this.frame.z + r * this.cell, r * this.w + c); return this; }
  read(data, x, z) {
    const u = Math.max(0, Math.min(this.w - 1.001, (x - this.frame.x) / this.cell)), v = Math.max(0, Math.min(this.h - 1.001, (z - this.frame.z) / this.cell)), c = u | 0, r = v | 0, a = u - c, b = v - r, i = r * this.w + c;
    return (data[i] * (1 - a) + data[i + 1] * a) * (1 - b) + (data[i + this.w] * (1 - a) + data[i + this.w + 1] * a) * b;
  }
  at(x, z) { return this.read(this.y, x, z); }
  blurred(radius, source = this.y) {
    let from = source; const n = Math.max(1, Math.round(radius / this.cell));
    for (let pass = 0; pass < 2; pass++) for (const across of [true, false]) {
      const to = new Float32Array(from.length), lines = across ? this.h : this.w, len = across ? this.w : this.h, step = across ? 1 : this.w, jump = across ? this.w : 1;
      for (let l = 0; l < lines; l++) { let sum = 0; const o = l * jump, get = k => from[o + Math.max(0, Math.min(len - 1, k)) * step]; for (let k = -n; k <= n; k++) sum += get(k); for (let k = 0; k < len; k++) { to[o + k * step] = sum / (2 * n + 1); sum += get(k + n + 1) - get(k - n); } }
      from = to;
    }
    return from;
  }
}

class RainErosion {
  constructor(field, seed) { this.f = field; this.random = BakeMath.random(seed); this.flow = new Float32Array(field.y.length); }
  run(drops, strength, allowed) {
    const { w, h, y, cell } = this.f, inertia = 0.06, capacity = 5 * strength, erode = 0.32 * strength, deposit = 0.28, evaporate = 0.012;
    for (let n = 0; n < drops; n++) {
      let x = this.random() * (w - 3) + 1, z = this.random() * (h - 3) + 1, dx = 0, dz = 0, speed = 1, water = 1, load = 0;
      if (y[(z | 0) * w + (x | 0)] < 1) continue;
      for (let life = 0; life < 90; life++) {
        const c = x | 0, r = z | 0, i = r * w + c, a = x - c, b = z - r, A = y[i], B = y[i + 1], C = y[i + w], D = y[i + w + 1];
        const gx = ((B - A) * (1 - b) + (D - C) * b) / cell, gz = ((C - A) * (1 - a) + (D - B) * a) / cell, here = (A * (1 - a) + B * a) * (1 - b) + (C * (1 - a) + D * a) * b;
        dx = dx * inertia - gx * (1 - inertia); dz = dz * inertia - gz * (1 - inertia); const len = Math.hypot(dx, dz); if (len < 1e-5) break; dx /= len; dz /= len; x += dx; z += dz;
        if (x < 1 || z < 1 || x > w - 3 || z > h - 3) break;
        const c2 = x | 0, r2 = z | 0, j = r2 * w + c2, a2 = x - c2, b2 = z - r2, next = (y[j] * (1 - a2) + y[j + 1] * a2) * (1 - b2) + (y[j + w] * (1 - a2) + y[j + w + 1] * a2) * b2, drop = next - here;
        this.flow[i] += water;
        const can = Math.max(-drop / cell, 0.02) * speed * water * capacity;
        const put = amount => { y[i] += amount * (1 - a) * (1 - b); y[i + 1] += amount * a * (1 - b); y[i + w] += amount * (1 - a) * b; y[i + w + 1] += amount * a * b; };
        if (load > can || drop > 0) { const give = drop > 0 ? Math.min(drop, load) : (load - can) * deposit; load -= give; put(give); }
        else { const take = Math.min((can - load) * erode, -drop) * allowed[i]; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) y[i + q * w + p] -= take * (p || q ? (p && q ? 0.06 : 0.1) : 0.36); load += take; }
        speed = Math.sqrt(Math.max(0.05, speed * speed - drop * 0.6)); water *= 1 - evaporate;
        if (next < 0.3) break;
      }
    }
  }
}

class LandPainter {
  constructor(field, normalMix) { this.f = field; this.normalMix = normalMix; }
  static hex(h) { return [h >> 16 & 255, h >> 8 & 255, h & 255]; }
  static toward(c, h, k) { if (k <= 0) return; k = Math.min(1, k); const t = LandPainter.hex(h); for (let i = 0; i < 3; i++) c[i] += (t[i] - c[i]) * k; }
  canopy(x, z, size) {
    const u = x / size, v = z / size, cx = Math.floor(u), cz = Math.floor(v); let best = 9, tone = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const a = cx + p, b = cz + q, d = Math.hypot(a + BakeMath.speck(a, b) - u, b + BakeMath.speck(b + 91, a - 37) - v); if (d < best) { best = d; tone = BakeMath.speck(a + 13, b + 57); } }
    return { dome: Math.sqrt(Math.max(0, 1 - best * best * 1.3)), tone };
  }
  paint(width, height, surface, tint) {
    const f = this.f, color = new ImageData(width, height), light = new ImageData(width, height), bump = new Float32Array(width * height), sx = f.frame.width / width, sz = f.frame.depth / height;
    for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) { const x = f.frame.x + (c + 0.5) * sx, z = f.frame.z + (r + 0.5) * sz; bump[r * width + c] = f.at(x, z) + surface.bump(x, z, this); }
    for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
      const x = f.frame.x + (c + 0.5) * sx, z = f.frame.z + (r + 0.5) * sz, at = (q, p) => bump[Math.max(0, Math.min(height - 1, r + q)) * width + Math.max(0, Math.min(width - 1, c + p))];
      const nx = (at(0, -1) - at(0, 1)) / (2 * sx), nz = (at(-1, 0) - at(1, 0)) / (2 * sz), l = Math.hypot(nx, 1, nz), o = (r * width + c) * 4;
      light.data[o] = (nx / l * 0.5 + 0.5) * 255; light.data[o + 1] = (1 / l * 0.5 + 0.5) * 255; light.data[o + 2] = (nz / l * 0.5 + 0.5) * 255; light.data[o + 3] = 255;
      const rgb = tint(x, z, this); for (let k = 0; k < 3; k++) color.data[o + k] = Math.max(0, Math.min(255, rgb[k])); color.data[o + 3] = 255;
    }
    const show = data => { const cv = document.createElement("canvas"); cv.width = width; cv.height = height; cv.getContext("2d").putImageData(data, 0, 0); return cv; };
    return { color: show(color), light: show(light) };
  }
}

class IslandBake {
  static COAST = [
    [-730, 210], [-745, 400], [-660, 545], [-575, 590], [-510, 632], [-300, 640], [-105, 636], [-20, 606], [60, 612], [135, 628], [225, 566], [330, 580], [430, 522], [545, 478],
    [598, 425], [628, 350], [586, 262], [592, 178], [558, 118], [540, 30], [532, -66], [450, -112], [352, -88], [262, -48], [150, -62], [60, -104], [-20, -140], [-52, -196],
    [-46, -286], [-120, -314], [-300, -318], [-480, -314], [-556, -290], [-552, -236], [-505, -130], [-610, 10], [-700, 100]
  ];
  static SPINES = [
    { width: 175, path: [[-330, 70, 60], [-240, 84, 105], [-150, 50, 160], [-60, 84, 205], [30, 52, 232], [110, 78, 214], [190, 44, 236], [262, 74, 168], [320, 120, 90]] },
    { width: 120, path: [[-60, 84, 200], [-90, 170, 120], [-60, 250, 66]] },
    { width: 115, path: [[110, 78, 205], [140, 170, 130], [170, 250, 92], [250, 330, 88]] },
    { width: 110, path: [[-150, 50, 150], [-200, -40, 88], [-300, -120, 52], [-400, -160, 30]] },
    { width: 95, path: [[190, 44, 215], [230, 120, 150], [300, 200, 104]] }
  ];
  static ISLETS = [[212, -345, 46, 46], [92, -345, 24, 26], [262, -225, 26, 24], [292, -248, 16, 16], [10, -372, 15, 18], [-12, -352, 9, 11]];
  static COUNTRY = { grass: 0x6E8B45, deep: 0x2C4B23, jungle: 0x416B2D, fresh: 0x7FA04C, basalt: 0x4B443C, redRock: 0x7A5540, gold: 0xB79C62, straw: 0xA2834E, brush: 0x5E6238, dirt: 0x946C48, sand: 0xDCC79C, wet: 0xA98F66, street: 0x77756F, lawn: 0x6F8F45 };

  constructor() { this.line = new TurboCourseLine(THREE, TurboCourseCatalog.ALL.hawaii); this.made = {}; }

  inland(x, z) {
    const coast = IslandBake.COAST; let nearest = Infinity, inside = false;
    for (let i = 0, j = coast.length - 1; i < coast.length; j = i++) {
      const [ax, az] = coast[j], [bx, bz] = coast[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      nearest = Math.min(nearest, Math.hypot(x - ax - dx * t, z - az - dz * t));
      if ((bz > z) !== (az > z) && x < (ax - bx) * (z - bz) / (az - bz) + bx) inside = !inside;
    }
    return (inside ? nearest : -nearest) + (BakeMath.fbm(x / 70, z / 70, 4) - 0.5) * 26;
  }
  away(x, z) { const near = this.line.grid.nearestWithin(x, z, 230); return near ? Math.sqrt(near.d2) : 230; }
  roadHeight(x, z) { let sum = 0, total = 0; this.line.grid.sumWithin(x, z, 90, (p, d2) => { const w = 1 / Math.pow(d2 + 4, 3); sum += p.y * w; total += w; }); return total ? sum / total : 0; }
  spacious() { return new BakeField(TurboHawaiiPlan.ISLAND, 40).fill((x, z) => { let sum = 0, total = 0; this.line.points.forEach((s, i) => { if (i % 8) return; const w = 1 / ((s.p.x - x) ** 2 + (s.p.z - z) ** 2 + 3000); sum += s.p.y * w; total += w; }); return sum / total; }); }
  dryness(x, z) { const s = TurboHawaiiPlan.DRY_SLOPE; return 1 - BakeMath.smooth(Math.hypot(x - s.x, z - s.z) + (BakeMath.fbm(x / 60, z / 60, 3) - 0.5) * 90, s.from, s.to); }
  static reef(out) { return out < 18 ? -1.6 * out / 18 : -1.6 - 7.4 * Math.min(1, (out - 18) / 137); }
  static spine(spines, x, z) {
    const warp = 34, wx = x + (BakeMath.fbm(x / 85 + 5, z / 85, 3) - 0.5) * warp * 2, wz = z + (BakeMath.fbm(x / 85, z / 85 + 9, 3) - 0.5) * warp * 2; let top = 0;
    for (const s of spines) { const { d, h } = BakeMath.toPath(s.path, wx, wz), k = Math.max(0, 1 - d / s.width); top = Math.max(top, h * Math.pow(k, 1.45)); }
    return top;
  }

  shapeIsland() {
    const P = TurboHawaiiPlan, smooth = BakeMath.smooth, wide = this.spacious(), f = new BakeField(P.ISLAND, 2), n = f.y.length;
    this.inlandOf = new Float32Array(n); this.awayOf = new Float32Array(n); this.allowed = new Float32Array(n);
    f.fill((x, z, i) => {
      const inland = this.inlandOf[i] = this.inland(x, z), away = this.awayOf[i] = this.away(x, z), beach = inland > 0 ? Math.min(4.2, inland * 0.12) : IslandBake.reef(-inland);
      const clear = smooth(away, 26, 120), hill = IslandBake.spine(IslandBake.SPINES, x, z) * clear * (1 - this.dryness(x, z) * 0.8);
      const roll = (BakeMath.fbm(x / 120 + 2, z / 120, 5) - 0.42) * 34 * smooth(away, 20, 90);
      const upland = Math.max(3.8, wide.at(x, z) * 0.86 + roll) + hill;
      let y = beach + (upland - beach) * smooth(inland, 12, 64);
      for (const [ix, iz, h, r] of IslandBake.ISLETS) { const d = Math.hypot(x - ix, z - iz) / r * (0.8 + 0.4 * BakeMath.fbm(x / 14, z / 14, 3)); if (d < 1.15) y = Math.max(y, h * Math.pow(Math.max(0, 1 - d), 0.8) + (d < 1 ? 0.4 : (1 - d) * 12)); }
      this.allowed[i] = smooth(away, 22, 60) * smooth(inland, 4, 30);
      return y;
    });
    return f;
  }

  settle(f) {
    const P = TurboHawaiiPlan, smooth = BakeMath.smooth, mix = BakeMath.mix, F = P.FALLS, T = P.HOTEL_TERRACE, L = P.LIGHTHOUSE;
    f.y = f.y.map((y, i) => {
      const x = f.frame.x + (i % f.w) * f.cell, z = f.frame.z + Math.floor(i / f.w) * f.cell, away = this.awayOf[i], inland = this.inlandOf[i];
      const street = Math.min(...P.STREETS.map(s => BakeMath.toPath(s, x, z).d));
      if (street < 34) y = mix(y, this.calm.at(x, z), 1 - smooth(street, 14, 34));
      const behind = Math.max(0, -((x - F.x) * F.faceX + (z - F.z) * F.faceZ)), mesa = Math.hypot(x - F.x, z - F.z) - behind * 0.35 + (BakeMath.fbm(x / 26, z / 26, 4) - 0.5) * 34 * Math.min(1, behind / 14 + 0.12); y = Math.max(y, mix(F.top + (BakeMath.fbm(x / 20, z / 20, 3) - 0.5) * 8, y, smooth(mesa, F.radius - 4, F.radius + 7 + behind * 0.6)));
      const pool = Math.hypot(x - F.poolX, z - F.poolZ); y = mix(F.poolHeight - 1.6, y, smooth(pool, F.poolRadius - 2, F.poolRadius + 9));
      const tx = Math.max(T.x0 - x, x - T.x1, 0), tz = Math.max(T.z0 - z, z - T.z1, 0); y = mix(T.height, y, smooth(Math.hypot(tx, tz), 2, 26));
      y = mix(L.height, y, smooth(Math.hypot(x - L.x, z - L.z), L.radius, L.radius + 22));
      const reach = inland < 0 || this.dryness(x, z) > 0.5 ? 38 : 58, on = 1 - smooth(away, 16, reach);
      return on > 0 ? mix(y, this.roadHeight(x, z) - P.ROAD_SINK, on) : y;
    });
  }

  islandTint(f) {
    const C = IslandBake.COUNTRY, smooth = BakeMath.smooth, near = f.blurred(10), wide = f.blurred(36), flow = f.blurred(3, this.flow), toward = LandPainter.toward;
    return (x, z, painter) => {
      const y = f.at(x, z), step = 2.4, slope = Math.hypot(f.at(x + step, z) - f.at(x - step, z), f.at(x, z + step) - f.at(x, z - step)) / (2 * step), dry = this.dryness(x, z), inland = f.read(this.inlandOf, x, z), away = f.read(this.awayOf, x, z);
      const hollow = (f.read(near, x, z) - y) * 0.16 + (f.read(wide, x, z) - y) * 0.045, wetness = Math.min(1, f.read(flow, x, z) / 26), broad = BakeMath.fbm(x / 90, z / 90, 4), fine = BakeMath.fbm(x / 9, z / 9, 4), grain = BakeMath.fbm(x / 2.2, z / 2.2, 2);
      const c = LandPainter.hex(C.grass); toward(c, C.fresh, smooth(broad, 0.45, 0.7) * 0.7); toward(c, C.jungle, smooth(fine, 0.42, 0.62) * 0.55);
      const wood = this.woods(x, z, y, slope, dry, away); if (wood > 0) { const tree = painter.canopy(x, z, 6.5); toward(c, tree.tone > 0.6 ? C.jungle : tree.tone > 0.25 ? 0x35592A : 0x567A36, wood); const shade = 0.62 + 0.52 * tree.dome; for (let k = 0; k < 3; k++) c[k] *= 1 + (shade - 1) * wood; }
      toward(c, C.deep, Math.max(0, hollow) * 0.5 * (1 - dry) + wetness * 0.35 * (1 - dry));
      if (dry > 0) { const d = LandPainter.hex(C.gold); toward(d, C.straw, smooth(fine, 0.35, 0.65)); toward(d, C.dirt, smooth(broad + fine * 0.4, 0.68, 0.86) * 0.8 + smooth(slope, 0.45, 0.9) * 0.7); toward(d, C.brush, smooth(BakeMath.fbm(x / 26, z / 26, 4) + wetness * 0.3, 0.52, 0.66) * 0.8); const k = smooth(dry, 0.15, 0.75); for (let q = 0; q < 3; q++) c[q] += (d[q] - c[q]) * k; }
      const strata = BakeMath.fbm(x / 40, y / 2.6 + z / 90, 3), rock = LandPainter.hex(C.basalt); toward(rock, C.redRock, smooth(strata, 0.4, 0.7) * (0.35 + dry * 0.5)); toward(rock, 0x2E2B28, smooth(strata, 0.6, 0.35) * 0.4);
      const bare = smooth(slope + (fine - 0.5) * 0.7, 1.4, 2.15); for (let k = 0; k < 3; k++) c[k] += (rock[k] - c[k]) * bare;
      toward(c, C.sand, 1 - smooth(y + (fine - 0.5) * 1.6 + smooth(inland, 24, 46) * 4, 4.3, 5.4)); toward(c, C.wet, 1 - smooth(y, 0.15, 1));
      const streets = Math.min(...TurboHawaiiPlan.STREETS.map(s => BakeMath.toPath(s, x, z).d)); if (streets < 24 && y > 5) { toward(c, C.lawn, (1 - smooth(streets, 15, 24)) * 0.75); toward(c, 0xB8B0A0, 1 - smooth(streets, 4.1, 4.7)); toward(c, C.street, 1 - smooth(streets, 3, 3.5)); }
      const lum = (0.86 + 0.28 * grain) * (1 - Math.max(-0.12, Math.min(0.42, hollow * 0.32))); return c.map(v => v * lum);
    };
  }
  woods(x, z, y, slope, dry, away) { return BakeMath.smooth(BakeMath.fbm(x / 75 + 40, z / 75, 4) + BakeMath.smooth(y, 30, 110) * 0.22, 0.44, 0.56) * (1 - BakeMath.smooth(dry, 0.1, 0.4)) * BakeMath.smooth(away, 30, 48) * BakeMath.smooth(y, 7, 14) * (1 - BakeMath.smooth(slope, 1.3, 1.9)); }

  shapeFar() {
    const cone = [{ width: 330, path: [[1762, 118, 285], [1800, 150, 262]] }], ranges = [{ width: 420, path: [[1700, -1420, 300], [1780, -1050, 340], [1900, -700, 260], [1980, -380, 170], [1960, -150, 90]] }, { width: 260, path: [[1780, -1050, 330], [1580, -880, 150]] }, { width: 240, path: [[1900, -700, 240], [1700, -560, 120]] }];
    const f = new BakeField(TurboHawaiiPlan.FAR, 5), smooth = BakeMath.smooth; this.farAllowed = new Float32Array(f.y.length);
    return f.fill((x, z, i) => {
      const wob = (BakeMath.fbm(x / 160, z / 160, 4) - 0.5) * 150, edge = 1470 - 90 * Math.sin(z / 260) + wob, shore = Math.min(x - edge, 2430 - x, 900 - z + wob * 0.5, z + 1495), land = Math.max(-6, Math.min(8, shore * 0.06));
      const d = Math.hypot((x - 1930) * 0.8, z - 620) + wob * 0.35, head = 138 * smooth(330 - d, 0, 190) * (0.86 + 0.3 * BakeMath.fbm(x / 120, z / 120, 4)) * (1 - 0.45 * smooth(170 - d, 0, 150));
      this.farAllowed[i] = smooth(shore, 5, 50); return Math.max(land, land + (Math.max(IslandBake.spine(cone, x, z) * 1.1, IslandBake.spine(ranges, x, z), head)) * smooth(shore, 0, 70));
    });
  }
  farTint(f) {
    const near = f.blurred(20), wide = f.blurred(80), toward = LandPainter.toward, smooth = BakeMath.smooth;
    return (x, z) => {
      const y = f.at(x, z), hollow = (f.read(near, x, z) - y) * 0.05 + (f.read(wide, x, z) - y) * 0.014, broad = BakeMath.fbm(x / 170, z / 170, 5), fine = BakeMath.fbm(x / 22, z / 22, 4), slope = Math.hypot(f.at(x + 6, z) - f.at(x - 6, z), f.at(x, z + 6) - f.at(x, z - 6)) / 12;
      const c = LandPainter.hex(0x6B6A42); toward(c, 0x8A7449, smooth(broad, 0.42, 0.62)); toward(c, 0x44512F, smooth(fine, 0.4, 0.62) * 0.8 + Math.max(0, hollow)); toward(c, 0x5A4A3C, smooth(slope, 0.9, 1.5));
      if (y < 22 && y > 1.5 && slope < 0.25) { toward(c, 0x4C6A36, 0.6); if (BakeMath.speck(x / 9 | 0, z / 9 | 0) > 0.8 && broad > 0.44) toward(c, 0xE6E0D2, 0.85); }
      toward(c, 0xD8C6A0, 1 - smooth(y, 1.2, 2.6)); const lum = (0.85 + 0.3 * fine) * (1 - Math.max(-0.12, Math.min(0.45, hollow * 0.6))); return c.map(v => v * lum);
    };
  }

  async run() {
    const at = performance.now(), view = document.getElementById("view"), breathe = () => new Promise(r => setTimeout(r, 0)); view.textContent = "";
    const f = this.island = this.shapeIsland(); await breathe(); const rain = new RainErosion(f, 7); rain.run(340000, 1, this.allowed); this.flow = rain.flow; await breathe();
    this.calm = new BakeField(f.frame, 2); this.calm.y = f.blurred(26); this.settle(f); await breathe();
    const painter = new LandPainter(f), bump = (x, z, p) => { const y = f.at(x, z), dry = this.dryness(x, z), away = f.read(this.awayOf, x, z), slope = Math.hypot(f.at(x + 3, z) - f.at(x - 3, z), f.at(x, z + 3) - f.at(x, z - 3)) / 6, wood = this.woods(x, z, y, slope, dry, away); return (wood > 0 ? p.canopy(x, z, 6.5).dome * 2.6 * wood : 0) + BakeMath.fbm(x / 5, z / 5, 3) * (0.5 + BakeMath.smooth(slope, 0.7, 1.4) * 2.4) * BakeMath.smooth(away, 14, 24); };
    this.made.land = painter.paint(2048, 1590, { bump }, this.islandTint(f)); view.append(this.made.land.color, this.made.land.light); await breathe();
    const far = this.far = this.shapeFar(); new RainErosion(far, 11).run(90000, 1, this.farAllowed);
    this.made.far = new LandPainter(far).paint(512, 1136, { bump: (x, z) => BakeMath.fbm(x / 16, z / 16, 3) * 5 }, this.farTint(far)); view.append(this.made.far.color, this.made.far.light);
    return Math.round(performance.now() - at);
  }
  static encode(field, frame) {
    const w = Math.ceil(frame.width / frame.cell) + 1, h = Math.ceil(frame.depth / frame.cell) + 1, data = new Int16Array(w * h);
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) data[r * w + c] = Math.round(field.at(frame.x + c * frame.cell, frame.z + r * frame.cell) * 50);
    const bytes = new Uint8Array(data.buffer); let text = ""; for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]); return btoa(text);
  }
  async save() {
    const post = async (name, body) => { const r = await fetch("/__save-car?name=" + name, { method: "POST", body }); if (!r.ok) throw new Error(name); return name + " " + await r.text(); };
    const jpg = (cv, q, w) => { let from = cv; if (w) { from = document.createElement("canvas"); from.width = w; from.height = Math.round(cv.height * w / cv.width); const g = from.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(cv, 0, 0, from.width, from.height); } return new Promise(r => from.toBlob(r, "image/jpeg", q)); };
    const code = "class TurboHawaiiHeights {\n  static readonly SCALE = 50;\n  static readonly ISLAND = \"" + IslandBake.encode(this.island, TurboHawaiiPlan.ISLAND) + "\";\n  static readonly FAR = \"" + IslandBake.encode(this.far, TurboHawaiiPlan.FAR) + "\";\n}\n";
    return [await post("land_color.jpg", await jpg(this.made.land.color, 0.84)), await post("land_light.jpg", await jpg(this.made.land.light, 0.88, 1536)), await post("far_color.jpg", await jpg(this.made.far.color, 0.84)), await post("far_light.jpg", await jpg(this.made.far.light, 0.86)), await post("hawaii-heights.ts", code)];
  }
}
window.addEventListener("load", () => { window.islandBake = new IslandBake(); });
