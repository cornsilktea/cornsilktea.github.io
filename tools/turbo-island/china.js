/* 24번 베이징–상하이 옌산(만리장성 산) 굽기: 산줄기를 세우고 빗물 침식을 계산해 평지 위 산 높이(코드)·단풍 숲 색 그림·빛 방향 그림을 만든다.
   쓰는 법: tools/turbo-car-lab/server.js 를 켜고 /tools/turbo-island/china.html 을 연 뒤 콘솔에서 await yanBake.run() → 화면에서 보고 await yanBake.save()
   길 좌표나 TurboChinaLand 를 바꾸면 다시 굽고 TurboYanMountains.BAKE 를 올린다. */
class YanBake {
  static CELL = 3;
  static WIDTH_M = 250;
  static SPINES = [
    [[-380, 200, 60], [-250, -60, 110], [-60, -200, 165], [150, -230, 190], [330, -190, 170], [520, -150, 215], [700, -60, 190], [860, 80, 160], [1000, 200, 150]],
    [[1000, 200, 150], [1250, 100, 190], [1500, 0, 170], [1800, 60, 180], [2050, 180, 120]],
    [[700, -60, 190], [760, 150, 100], [830, 340, 60]],
    [[-350, 250, 120], [-150, 330, 130], [50, 380, 90], [200, 430, 50]],
    [[150, -230, 185], [210, -330, 120], [240, -420, 70]], [[520, -150, 200], [600, -270, 130], [640, -400, 80]],
    [[1250, 100, 185], [1300, 260, 120], [1290, 420, 70]], [[1500, 0, 165], [1420, -160, 115], [1450, -330, 80]], [[1800, 60, 175], [1720, 230, 110], [1760, 400, 60]]
  ];
  static COLORS = { pine: 0x2F3D22, olive: 0x58592F, moss: 0x6E6438, tan: 0x94743C, gold: 0xB58A35, orange: 0xB0622A, red: 0x8E3524, rock: 0x8F8066, cliff: 0x675C4B, soil: 0x7F6A4B, meadow: 0x77703E };

  constructor() {
    this.line = new TurboCourseLine(THREE, TurboCourseCatalog.ALL.china);
    this.frame = TurboYanMountains.FRAME; this.made = {}; this.roads = new TurboPointGrid(this.line.points.map(s => s.p), 30);
    this.wall = this.line.points.filter((s, i) => i % 6 === 0 && s.p.y > 36 && s.p.z < 800).map(s => [s.p.x, s.p.z, s.p.y - 38]);
  }

  away(x, z) { const near = this.roads.nearestWithin(x, z, 320); return near ? Math.sqrt(near.d2) : 320; }

  limit(x, z) {
    const smooth = BakeMath.smooth, { x: left, z: top, width } = this.frame, wave = (BakeMath.fbm(x / 160 + 4, z / 160, 3) - 0.5) * 160;
    return (1 - smooth(z - 0.2 * Math.max(0, x - 700) + wave, 330, 600)) * smooth(x - left, 0, 170) * smooth(left + width - x, 0, 200) * smooth(z - top, 0, 130);
  }

  shape() {
    const f = new BakeField(this.frame, YanBake.CELL), { smooth, fbm, toPath } = BakeMath, S = YanBake; this.allowed = new Float32Array(f.y.length); this.awayOf = new Float32Array(f.y.length); this.hold = new Float32Array(f.y.length);
    return f.fill((x, z, i) => {
      const away = this.awayOf[i] = this.away(x, z), wx = x + (fbm(x / 95 + 5, z / 95, 4) - 0.5) * 110, wz = z + (fbm(x / 95, z / 95 + 9, 4) - 0.5) * 110; let top = 0;
      for (const path of S.SPINES) { const { d, h } = toPath(path, wx, wz); top = Math.max(top, h * Math.pow(Math.max(0, 1 - d / S.WIDTH_M), 1.2)); }
      const ridged = (a, b, o) => { let sum = 0, gain = 0.5; for (let k = 0; k < o; k++) { sum += gain * (1 - Math.abs(BakeMath.noise(a, b) * 2 - 1)); gain *= 0.5; const t = a * 1.7 - b * 1.1; b = a * 1.1 + b * 1.7 + 5.1; a = t; } return sum; };
      const keep = this.hold[i] = this.limit(x, z), clear = smooth(away, 40, 200), own = toPath(this.wall, x, z), spur = own.h * Math.pow(Math.max(0, 1 - own.d / 210), 1.15);
      const hill = (top * (0.62 + 0.6 * ridged(x / 150, z / 150, 4)) + 26 * ridged(x / 85 + 3, z / 85, 4)) * clear * keep;
      this.allowed[i] = smooth(away, 24, 70) * keep;
      return Math.max(hill, spur * Math.min(1, keep * 1.6)) + 15 * ridged(x / 46, z / 46, 4) * smooth(away, 20, 75) * keep;
    });
  }

  settled(f) {
    const made = new (class extends TurboChinaLand { riseAt(x, z) { return f.at(x, z); } })(this.line, { at: () => 0.5 });
    this.land = made; return new BakeField(this.frame, YanBake.CELL).fill((x, z) => made.shaped(x, z));
  }

  tint(f) {
    const C = YanBake.COLORS, { smooth, fbm } = BakeMath, toward = LandPainter.toward, near = f.blurred(9), wide = f.blurred(34), flow = f.blurred(3, this.flow);
    return (x, z, painter) => {
      const y = f.at(x, z), slope = Math.hypot(f.at(x + 3, z) - f.at(x - 3, z), f.at(x, z + 3) - f.at(x, z - 3)) / 6, hollow = (f.read(near, x, z) - y) * 0.35 + (f.read(wide, x, z) - y) * 0.09, wet = Math.min(1, f.read(flow, x, z) / 30), rise = y - 30;
      const patch = fbm(x / 70, z / 70, 4), mottle = fbm(x / 22 + 30, z / 22, 4), fine = fbm(x / 5, z / 5, 3), tree = painter.canopy(x, z, 5.4), pick = tree.tone * 0.55 + mottle * 0.75 + (patch - 0.5) * 0.7;
      const c = LandPainter.hex(pick < 0.4 ? C.pine : pick < 0.54 ? C.olive : pick < 0.64 ? C.moss : pick < 0.76 ? C.tan : pick < 0.84 ? C.gold : pick < 0.93 ? C.orange : C.red);
      toward(c, C.moss, 0.2); for (let k = 0; k < 3; k++) c[k] *= 0.8 + 0.28 * tree.dome;
      const thin = smooth(-hollow + (mottle - 0.5) * 3, 0.5, 2.6) * smooth(rise, 25, 80), bare = Math.max(thin * 0.75, smooth(slope + (fine - 0.5) * 0.5, 0.95, 1.35)), stone = LandPainter.hex(fine > 0.52 ? C.rock : C.cliff); toward(stone, C.soil, smooth(mottle, 0.45, 0.62) * 0.7);
      for (let k = 0; k < 3; k++) c[k] += (stone[k] * (0.82 + 0.36 * fine) - c[k]) * bare * 0.62;
      toward(c, C.meadow, (1 - smooth(rise, 2, 9)) * 0.75 * smooth(fbm(x / 34 + 9, z / 34, 3), 0.35, 0.6)); toward(c, C.pine, wet * 0.45);
      const lum = 1 - Math.max(-0.16, Math.min(0.42, hollow * 0.075)); return c.map(v => v * lum);
    };
  }

  async run() {
    const at = performance.now(), view = document.getElementById("view"), breathe = () => new Promise(r => setTimeout(r, 0)); view.textContent = "";
    const f = this.field = this.shape(), before = f.y.slice(); await breathe();
    const rain = new RainErosion(f, 41); rain.run(420000, 0.8, this.allowed); this.flow = rain.flow;
    for (let i = 0; i < f.y.length; i++) f.y[i] = Math.max(0, before[i] + 20 * Math.tanh((f.y[i] - before[i]) / 20));
    await breathe(); const ground = this.ground = this.settled(f); await breathe();
    const bump = (x, z, p) => p.canopy(x, z, 5.4).dome * 1.5 + BakeMath.fbm(x / 4, z / 4, 3) * 1.4;
    this.made = new LandPainter(ground).paint(2048, 864, { bump }, this.tint(ground)); view.append(this.made.color, this.made.light);
    return [Math.round(performance.now() - at), Math.round(Math.max(...Array.from({ length: 900 }, (_, i) => f.y[i * 379 % f.y.length])))];
  }

  async save() {
    const post = async (name, body) => { const r = await fetch("/__save-car?name=" + name, { method: "POST", body }); if (!r.ok) throw new Error(name); return name + " " + await r.text(); };
    const jpg = (cv, q, w) => { const to = document.createElement("canvas"); to.width = w; to.height = Math.round(cv.height * w / cv.width); const g = to.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(cv, 0, 0, to.width, to.height); return new Promise(r => to.toBlob(r, "image/jpeg", q)); };
    return [await post("yan_color.jpg", await jpg(this.made.color, 0.84, 2048)), await post("yan_light.jpg", await jpg(this.made.light, 0.88, 1536)), await post("yan-heights.ts", "class TurboYanHeights {\n  static readonly GRID = \"" + IslandBake.encode(this.field, this.frame) + "\";\n}\n")];
  }
}
window.addEventListener("load", () => { window.yanBake = new YanBake(); });
