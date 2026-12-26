/* 공용 화질 자동 조절 검사 — node tools/quality-governor-unit.js
   아이폰 저전력 모드(30프레임 묶임)에서는 화질을 내리지 않고, 정말 느린 기기는 전처럼 내리는지 본다. */
const fs = require("fs"), path = require("path"), vm = require("vm");

class GovernorBench {
  static CODE = fs.readFileSync(path.join(__dirname, "../common/quality-governor.js"), "utf8");
  static IPHONE = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X)", maxTouchPoints: 5 };
  static TABLET = { userAgent: "Mozilla/5.0 (Linux; Android 14; SM-T733)", maxTouchPoints: 5 };

  constructor(navigator, saved = {}) {
    this.saved = saved; this.playing = false; this.lowered = 0;
    const window = {}, localStorage = { getItem: key => this.saved[key] ?? null, setItem: (key, value) => { this.saved[key] = value; } };
    vm.runInNewContext(GovernorBench.CODE, { window, navigator, localStorage });
    this.governor = window.QualityGovernor({ steps: [() => { this.lowered++; return true; }], storageKey: "q", isPlaying: () => this.playing, slowSec: .022, slowLimit: 45, relaxOnRestore: 1 });
  }
  frames(count, sec, jitter = .001) { for (let i = 0; i < count; i++) this.governor.update(sec + (i % 3 - 1) * jitter); return this; }
  screen(count, { drawnSec, emptySec }) {
    let skipped = false; this.skips = 0;
    for (let i = 0; i < count; i++) { this.governor.update(skipped ? emptySec : drawnSec); skipped = this.governor.skipsDraw(); if (skipped) this.skips++; }
    return this;
  }
  play() { this.playing = true; return this; }
}

class GovernorCheck {
  constructor() { this.passed = 0; this.failed = []; }
  is(name, ok) { if (ok) this.passed++; else this.failed.push(name); }
  run() {
    const { IPHONE, TABLET } = GovernorBench;
    this.is("아이폰 30프레임 묶임: 그대로", new GovernorBench(IPHONE).frames(200, 1 / 30).play().frames(900, 1 / 30).lowered === 0);
    this.is("아이폰이 메뉴 60, 주행 30: 내림", new GovernorBench(IPHONE).frames(200, 1 / 60).play().frames(300, 1 / 30).lowered > 0);
    this.is("아이폰 주행 22프레임: 내림", new GovernorBench(IPHONE).frames(100, 1 / 30).play().frames(300, 1 / 22).lowered > 0);
    this.is("태블릿 30프레임: 전처럼 내림", new GovernorBench(TABLET).play().frames(46, 1 / 30).lowered === 1);
    this.is("태블릿 60프레임: 그대로", new GovernorBench(TABLET).play().frames(900, 1 / 60).lowered === 0);
    const capped = new GovernorBench(IPHONE).frames(200, 1 / 60).play().screen(1800, { drawnSec: 1 / 30, emptySec: 1 / 30 });
    this.is("달리는 중 30프레임으로 묶임: 그대로, 판정 묶임", capped.lowered === 0 && capped.governor.verdict === "묶임" && capped.skips <= 20);
    const heavy = new GovernorBench(IPHONE).frames(200, 1 / 60).play().screen(400, { drawnSec: 1 / 30, emptySec: 1 / 60 });
    this.is("정말 느려서 30프레임: 내림, 판정 느림", heavy.lowered > 0 && heavy.governor.verdict === "느림");
    this.is("아이폰 60프레임: 건너뛰지 않음", new GovernorBench(IPHONE).play().screen(900, { drawnSec: 1 / 60, emptySec: 1 / 60 }).skips === 0);
    const slowTablet = new GovernorBench(TABLET).play().screen(46, { drawnSec: 1 / 30, emptySec: 1 / 60 });
    this.is("태블릿은 건너뛰지 않고 전처럼 내림", slowTablet.skips === 0 && slowTablet.lowered === 1);
    const old = new GovernorBench(IPHONE, { q: "9" }); old.governor.restore();
    this.is("아이폰은 예전에 잘못 내린 값을 쓰지 않음", old.lowered === 0);
    const tablet = new GovernorBench(TABLET, { q: "3" }); tablet.governor.restore();
    this.is("태블릿은 저장된 값을 전처럼 씀", tablet.lowered === 2);
    console.log(`통과 ${this.passed} · 문제 ${this.failed.length}`, ...this.failed);
    process.exitCode = this.failed.length ? 1 : 0;
  }
}
new GovernorCheck().run();
