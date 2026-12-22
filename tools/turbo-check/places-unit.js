/* 24번 등수 창 순위 고정 검사: node tools/turbo-check/places-unit.js */
const fs = require("fs"), path = require("path"), vm = require("vm");

class PlacesCheck {
  constructor() {
    const file = path.join(__dirname, "../../games/24.turbo-lap/24.turbo-lap-race-view.js");
    this.Places = vm.runInNewContext(fs.readFileSync(file, "utf8") + ";TurboSettledPlaces");
    this.failed = 0; this.passed = 0;
  }
  is(name, got, want) { const ok = JSON.stringify(got) === JSON.stringify(want); if (ok) this.passed++; else { this.failed++; console.log("실패:", name, "→", JSON.stringify(got), "기대", JSON.stringify(want)); } }
  static ranked(at, finished = {}) {
    return Object.keys(at).map(id => ({ id, metres: at[id], finished: id in finished })).sort((a, b) => (finished[a.id] || 1e9) - (finished[b.id] || 1e9) || b.metres - a.metres);
  }
  play(seconds, metresAt, finishedAt = () => ({})) {
    const places = new this.Places(), changes = []; let last = "", raw = 0, lastRaw = "";
    for (let frame = 0; frame <= seconds * 60; frame++) {
      const sec = frame / 60, rows = PlacesCheck.ranked(metresAt(sec), finishedAt(sec)), now = places.update(rows, sec * 1000).join(""), real = rows.map(r => r.id).join("");
      if (now !== last) changes.push([+sec.toFixed(2), now]);
      if (real !== lastRaw) raw++;
      last = now; lastRaw = real;
    }
    return { changes, last, raw, places };
  }
  run() {
    let r = this.play(20, s => ({ a: s * 40 + 100, b: s * 40 + 100 + Math.sin(s * 4) * 3, c: s * 40 }));
    this.is("엎치락뒤치락해도 그대로", [r.changes.length, r.raw > 20], [1, true]);
    r = this.play(10, s => ({ a: 100 + s * 40, b: 95 + s * 41 }));
    this.is("조금 앞서면 1.2초 뒤에 바뀜", r.changes.map(c => c[1]), ["ab", "ba"]);
    this.is("바뀐 때", r.changes[1][0] >= 6.1 && r.changes[1][0] <= 6.3, true);
    r = this.play(3, s => ({ a: 100, b: s < 1 ? 90 : 120 }));
    this.is("크게 앞서면 바로", r.changes[1], [1, "ba"]);
    r = this.play(3, s => ({ a: 100, b: s < 1 ? 99 : 101 }), s => s < 1 ? {} : { b: 1 });
    this.is("먼저 완주하면 바로", r.changes[1], [1, "ba"]);
    r = this.play(6, s => s < 2 ? { a: 90, b: 80, c: 70, d: 60 } : { a: 90, b: 95, c: 99, d: 103 });
    this.is("모두 뒤집혀도 끝내 실제 순위", r.last, "dcba");
    r = this.play(4, s => s < 2 ? { a: 90, b: 80, c: 70 } : { a: 90, c: 70, x: 81 });
    this.is("나간 자리에 들어온 선수", r.last, "axc");
    this.is("거리는 맨 앞 기준", ["a", "x", "c"].map(id => r.places.gapOf(id)), [0, 9, 20]);
    r = this.play(4, s => ({ a: 100 + s * 40, b: 90 }));
    const before = r.places.gapOf("b"); r.places.update(PlacesCheck.ranked({ a: 400, b: 90 }), 4100);
    this.is("거리는 0.5초에 한 번만", r.places.gapOf("b"), before);
    console.log("통과 " + this.passed + " · 문제 " + this.failed); process.exit(this.failed ? 1 : 0);
  }
}
new PlacesCheck().run();
