/* 24번 PC 화질 자동 조절 검사: node tools/turbo-check/quality-unit.js */
const fs = require("fs"), path = require("path"), vm = require("vm");

class QualityCheck {
  constructor() {
    const read = name => fs.readFileSync(path.join(__dirname, "../../games/24.turbo-lap/24.turbo-lap-" + name + ".js"), "utf8");
    this.window = { devicePixelRatio: 1, innerWidth: 1920, innerHeight: 1080 };
    [this.Quality, this.Stage] = vm.runInNewContext(read("daylight") + "\n" + read("world") + ";[TurboDesktopQuality, TurboStage]", { window: this.window });
    this.failed = 0; this.passed = 0;
  }
  expect(name, ok, detail) { if (ok) this.passed++; else { this.failed++; console.log("실패:", name, detail); } }
  drive(secondsPerFrame) {
    const seen = { sharpness: 1, effectsOff: 0 };
    const quality = new this.Quality({ sharpen: value => { seen.sharpness = value; } }, () => {}, () => true, [1, 2, 3].map(() => { let on = true; return () => { const had = on; on = false; if (had) seen.effectsOff++; return had; }; }));
    for (let i = 0; i < 6000; i++) quality.update(secondsPerFrame(seen, i));
    return seen;
  }
  pixels(ratio, width, height, modest) {
    this.window.devicePixelRatio = ratio;
    const stage = Object.create(this.Stage.prototype); let picked = 0;
    Object.assign(stage, { touch: false, modest, sharpness: 1, renderer: { setPixelRatio: value => { picked = value; } } });
    stage.fitPixels(width, height);
    return Math.round(picked * picked * width * height);
  }
  run() {
    const smooth = this.drive((_, i) => i % 40 ? 1 / 60 : 1 / 30);
    this.expect("60프레임이면 화질 그대로", smooth.sharpness === 1 && !smooth.effectsOff, smooth);
    const capped = this.drive(() => 1 / 30);
    this.expect("브라우저가 30으로 묶으면 화질을 되돌림", capped.sharpness === 1 && !capped.effectsOff, capped);
    const busy = this.drive(seen => Math.ceil(24 * seen.sharpness ** 2 / 16.7) / 60);
    this.expect("화소가 많아 느리면 선명도만 낮추고 효과는 유지", busy.sharpness < 1 && busy.sharpness >= 0.7 && !busy.effectsOff, busy);
    const weak = this.drive((_, i) => 0.026 + (i % 5) * 0.006);
    this.expect("그래도 느리면 효과를 끔", weak.effectsOff === 3 && weak.sharpness > 0.69, weak);
    [[1, 1280, 720], [1.333, 1920, 1080], [2, 1920, 1080], [1, 3840, 2160]].forEach(([ratio, width, height]) => {
      const modest = this.pixels(ratio, width, height, true), other = this.pixels(ratio, width, height, false);
      this.expect("화소 상한 " + [ratio, width, height], modest <= 2100001 && other <= 3700001, [modest, other]);
    });
    console.log("통과 " + this.passed + " · 문제 " + this.failed); process.exit(this.failed ? 1 : 0);
  }
}
new QualityCheck().run();
