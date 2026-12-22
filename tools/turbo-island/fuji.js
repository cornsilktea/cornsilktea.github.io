/* 24번 후지산 굽기: 실제 후지산의 비탈 곡선을 세우고 빗물 침식을 계산해 높이(코드)·색 그림·빛 방향 그림을 만든다.
   쓰는 법: node tools/turbo-car-lab/server.js 를 켜고 /tools/turbo-island/fuji.html 을 연 뒤 콘솔에서 await fujiBake.run() → 화면에서 보고 await fujiBake.save()
   실제의 1/4 크기로 계산한다(침식 계산이 하와이 섬 크기에 맞춰져 있다). 다시 구우면 TurboFuji.BAKE 를 올린다. */
class FujiBake {
  static SCALE = 0.25;
  static CELL = 2;
  static COLORS = { snow: 0xF6F9FD, oldSnow: 0xD5DEEA, scree: 0x6B5B58, lava: 0x4A4145, rust: 0x7E5A4C, bush: 0x5D6240, forest: 0x2F4A2C, deep: 0x223822, broad: 0x4C6B38, meadow: 0x7C9150 };

  constructor() {
    const S = FujiBake.SCALE, P = this.plan = TurboFuji.SHAPE, reach = P.radius * S;
    this.radius = reach; this.height = P.height * S; this.rim = P.rim * S; this.curve = P.curve * S;
    this.frame = { x: -reach, z: -reach, width: reach * 2, depth: reach * 2 }; this.made = {};
  }

  slope(out) { const e = Math.exp(-Math.max(0, out) / this.curve), end = Math.exp(-(this.radius - this.rim) / this.curve); return Math.max(0, (e - end) / (1 - end)); }

  shape() {
    const f = new BakeField(this.frame, FujiBake.CELL), { smooth, mix } = BakeMath, H = this.height, hoei = this.plan.sideCrater, ha = hoei.angle, hx = Math.cos(ha) * hoei.at * this.radius, hz = Math.sin(ha) * hoei.at * this.radius, hr = hoei.size * FujiBake.SCALE;
    this.allowed = new Float32Array(f.y.length);
    return f.fill((x, z, i) => {
      const out = Math.hypot(x, z), a = Math.atan2(z, x), c = Math.cos(a), s = Math.sin(a), wob = 1 + (BakeMath.fbm(c * 2.2 + 9, s * 2.2 + 4, 3) - 0.5) * 0.12, r = out * wob;
      const rimHeight = 1 + (BakeMath.fbm(c * 3 + 20, s * 3 + 31, 3) - 0.5) * 0.045, middle = smooth(r, this.rim, this.radius * 0.45) * (1 - smooth(r, this.radius * 0.6, this.radius));
      const gullies = (BakeMath.fbm(c * 13 + 40, s * 13 + 40 + out * 0.006, 4) - 0.5) * 15 * middle, ribs = (BakeMath.fbm(c * 34 + 80, s * 34 + 80 + out * 0.01, 3) - 0.5) * 5 * middle, rough = (BakeMath.fbm(x / 34, z / 34, 5) - 0.5) * (3 + 7 * smooth(r, this.radius * 0.5, this.radius * 0.8));
      let y = H * (r > this.rim ? this.slope(r - this.rim) * mix(rimHeight, 1, smooth(r, this.rim, this.rim * 4)) : rimHeight) + gullies + ribs + rough;
      if (r < this.rim) y -= 15 * (1 - Math.pow(r / this.rim, 2.6)) * (0.8 + 0.4 * BakeMath.fbm(x / 7, z / 7, 3));
      const hd = Math.hypot(x - hx, z - hz) / hr, lipX = hx + Math.cos(ha + 0.95) * hr * 1.05, lipZ = hz + Math.sin(ha + 0.95) * hr * 1.05;
      y += 11 * Math.exp(-((x - lipX) ** 2 + (z - lipZ) ** 2) / (hr * hr * 0.42)); if (hd < 1.15) y -= 17 * Math.pow(Math.max(0, 1 - hd / 1.15), 0.8);
      const fade = 1 - smooth(out, this.radius * 0.9, this.radius * 0.995);
      this.allowed[i] = smooth(r, this.rim * 0.9, this.rim * 1.6) * fade * (0.55 + 0.45 * smooth(r, this.rim, this.radius * 0.3));
      return mix(-2, y, fade);
    });
  }

  tint(f) {
    const C = FujiBake.COLORS, smooth = BakeMath.smooth, toward = LandPainter.toward, near = f.blurred(6), wide = f.blurred(22), flow = f.blurred(2, this.flow), H = this.height;
    return (x, z, painter) => {
      const y = f.at(x, z), e = y / H, hollow = (f.read(near, x, z) - y) * 0.5 + (f.read(wide, x, z) - y) * 0.16, wet = Math.min(1, f.read(flow, x, z) / 22), a = Math.atan2(z, x), streak = BakeMath.fbm(Math.cos(a) * 17 + 7, Math.sin(a) * 17 + 7 + Math.hypot(x, z) * 0.01, 5), fine = BakeMath.fbm(x / 6, z / 6, 4), broad = BakeMath.fbm(x / 60, z / 60, 4), grain = BakeMath.fbm(x / 1.6, z / 1.6, 2);
      const c = LandPainter.hex(C.scree); toward(c, C.lava, smooth(streak, 0.42, 0.62) * 0.8); toward(c, C.rust, smooth(broad, 0.48, 0.66) * 0.6);
      const line = e + (broad - 0.5) * 0.12 + (streak - 0.5) * 0.1 - wet * 0.02, bush = 1 - smooth(line, 0.33, 0.41), wood = 1 - smooth(line, 0.27, 0.335); toward(c, C.bush, bush * 0.8);
      if (wood > 0) { const tree = painter.canopy(x, z, 3.4), shade = 0.66 + 0.5 * tree.dome; toward(c, tree.tone > 0.55 ? C.forest : tree.tone > 0.25 ? C.deep : C.broad, wood); for (let k = 0; k < 3; k++) c[k] *= 1 + (shade - 1) * wood; toward(c, C.meadow, smooth(BakeMath.fbm(x / 30 + 60, z / 30, 4), 0.55, 0.63) * (1 - smooth(e, 0.07, 0.15)) * 0.9); }
      const cover = e + hollow * 0.04 + wet * 0.06 + (streak - 0.5) * 0.42 + (broad - 0.5) * 0.2 + (fine - 0.5) * 0.1, snow = smooth(cover, 0.47, 0.55) * smooth(e, 0.26, 0.36), bare = smooth(-hollow + (fine - 0.5) * 1.5, 0.55, 1.05) * (1 - smooth(e, 0.66, 0.92)) * 0.7;
      const white = LandPainter.hex(C.snow); toward(white, C.oldSnow, Math.max(0, Math.min(1, hollow * 0.5 + (0.6 - fine)))); const k = snow * (1 - bare); for (let q = 0; q < 3; q++) c[q] += (white[q] - c[q]) * k;
      const lum = (0.9 + 0.2 * grain) * (1 - Math.max(-0.1, Math.min(0.4, hollow * 0.2)) * (1 - k * 0.6)); return c.map(v => v * lum);
    };
  }

  async run() {
    const at = performance.now(), view = document.getElementById("view"), breathe = () => new Promise(r => setTimeout(r, 0)); view.textContent = "";
    const f = this.field = this.shape(), before = f.y.slice(); await breathe();
    const rain = new RainErosion(f, 31); rain.run(420000, 0.5, this.allowed); this.fillGorges(f, before); this.flow = rain.flow; await breathe();
    /* 1536 으로 구운 뒤 색 그림만 1024 로 줄여 올렸다(그림 메모리 12.6 → 5.6MB). 다시 구울 때도 색 그림은 1024 로 줄인다. */
    const size = 1536, bump = (x, z, p) => { const e = f.at(x, z) / this.height; return (1 - BakeMath.smooth(e, 0.25, 0.33)) * p.canopy(x, z, 3.4).dome * 1.3 + BakeMath.fbm(x / 3, z / 3, 3) * 1.1; };
    this.made = new LandPainter(f).paint(size, size, { bump }, this.tint(f)); view.append(this.made.color, this.made.light);
    return Math.round(performance.now() - at);
  }

  /* 물이 한곳에 몰리면 침식 계산이 절벽 같은 구덩이를 판다. 원래 비탈에서 너무 멀어지지 않게 눌러 준다. */
  fillGorges(f, before) { for (let i = 0; i < f.y.length; i++) { const gone = f.y[i] - before[i]; f.y[i] = before[i] + 7 * Math.tanh(gone / 7); } }

  encode() {
    const { RINGS, SIDES } = TurboFuji, data = new Int16Array((RINGS + 1) * SIDES);
    for (let ring = 0; ring <= RINGS; ring++) for (let side = 0; side < SIDES; side++) { const out = TurboFuji.ringAt(ring) * this.radius, a = side / SIDES * Math.PI * 2; data[ring * SIDES + side] = Math.round(this.field.at(Math.cos(a) * out, Math.sin(a) * out) / FujiBake.SCALE * TurboFuji.HEIGHT_SCALE); }
    const bytes = new Uint8Array(data.buffer); let text = ""; for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]); return btoa(text);
  }

  async save() {
    const post = async (name, body) => { const r = await fetch("/__save-car?name=" + name, { method: "POST", body }); if (!r.ok) throw new Error(name); return name + " " + await r.text(); };
    const jpg = (cv, q, w) => { let from = cv; if (w) { from = document.createElement("canvas"); from.width = from.height = w; const g = from.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(cv, 0, 0, w, w); } return new Promise(r => from.toBlob(r, "image/jpeg", q)); };
    return [await post("fuji_color.jpg", await jpg(this.made.color, 0.86)), await post("fuji_light.jpg", await jpg(this.made.light, 0.88, 1024)), await post("fuji-heights.ts", "class TurboFujiHeights {\n  static readonly RINGS_AND_SIDES = \"" + this.encode() + "\";\n}\n")];
  }
}
window.addEventListener("load", () => { window.fujiBake = new FujiBake(); });
