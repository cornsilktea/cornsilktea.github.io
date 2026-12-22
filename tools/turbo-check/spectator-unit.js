/* 24번 관전 자동 시점 검사: node tools/turbo-check/spectator-unit.js */
const fs = require("fs"), path = require("path"), vm = require("vm");

class SpectatorCheck {
  constructor() {
    const file = path.join(__dirname, "../../games/24.turbo-lap/24.turbo-lap-spectator.js");
    this.Director = vm.runInNewContext(fs.readFileSync(file, "utf8") + ";TurboSpectatorDirector");
    this.failed = 0; this.passed = 0;
  }
  expect(name, ok, detail) { if (ok) this.passed++; else { this.failed++; console.log("실패:", name, detail === undefined ? "" : JSON.stringify(detail)); } }
  /* metresAt(초) → {선수: 거리}. 0.1초마다 물어 바뀐 시점을 모은다 */
  play(seconds, metresAt, { track = 5000, onTick } = {}) {
    const director = new this.Director(), cuts = []; let last = null;
    for (let i = 0; i <= seconds * 10; i++) {
      const sec = i / 10, at = metresAt(sec);
      const rows = Object.keys(at).map(id => ({ id, metres: Math.min(at[id], track), finished: at[id] >= track })).sort((a, b) => b.metres - a.metres || at[b.id] - at[a.id]);
      if (onTick) onTick(director, sec);
      const id = director.update(rows, "d", track, sec, sec * 1000);
      if (id !== last) { cuts.push([sec, id]); last = id; }
    }
    return { cuts, last, director };
  }
  run() {
    const go = s => s * 40;
    let r = this.play(20, s => ({ a: go(s) + 60, b: go(s) + 50, c: go(s) + 5, d: go(s) }));
    this.expect("출발 3초는 맨 뒷줄", r.cuts[0][1] === "d", r.cuts);
    this.expect("1·2등 접전이 3·4등 접전보다 우선", r.last === "b", r.cuts);
    r = this.play(20, s => ({ a: go(s) + 200, b: go(s) + 100, c: go(s) + 10, d: go(s) }));
    this.expect("1·2등이 멀면 다른 접전", r.last === "d", r.cuts);
    r = this.play(40, s => ({ a: go(s) + (s < 20 ? 200 : 110), b: go(s) + 100, c: go(s) + 10, d: go(s) }));
    this.expect("1·2등이 붙으면 옮김", r.last === "b" && r.cuts.at(-1)[0] >= 21 && r.cuts.at(-1)[0] < 22, r.cuts);
    r = this.play(60, s => ({ a: go(s) + 100 + 4 * Math.sin(s * 2), b: go(s) + 100 - 4 * Math.sin(s * 2), c: go(s), d: go(s) - 80 }));
    this.expect("엎치락뒤치락해도 화면이 넘어가지 않음", r.cuts.length <= 2, r.cuts);
    r = this.play(40, s => ({ a: go(s) + 100, b: go(s) + (s < 15 ? 90 : 112), c: go(s) - 50, d: go(s) - 150 }));
    this.expect("역전이 굳으면 새 뒤차로", r.last === "a" && r.cuts.at(-1)[0] >= 18, r.cuts);
    r = this.play(60, s => ({ a: s * 100, b: s * 98.5, c: s * 70, d: s * 69.8 }));
    this.expect("완주한 차를 계속 비추지 않음", r.last === "d" && r.cuts.at(-1)[0] < 54, r.cuts);
    r = this.play(99, s => ({ a: s * 50, b: s * 50 - 50, c: s * 40 + 4, d: s * 40 }));
    this.expect("결승선 앞은 1등 다툼 우선", r.last === "b" && r.cuts.at(-1)[0] > 97, r.cuts);
    r = this.play(40, s => ({ a: go(s) + 60, b: go(s) + 50, c: go(s) + 5, d: go(s) }), { onTick: (d, s) => { if (s === 10) d.pin("c"); if (s === 25) d.resumeAutomatic(); } });
    this.expect("선수 고정과 자동 복귀", r.cuts.some(c => c[0] === 10 && c[1] === "c") && r.cuts.at(-1)[0] === 25 && r.last === "b", r.cuts);
    r = this.play(30, s => s < 15 ? { a: go(s) + 60, b: go(s) + 50, c: go(s) } : { a: go(s) + 60, c: go(s) });
    this.expect("보던 차가 나가면 바로 옮김", r.last === "c" && Math.abs(r.cuts.at(-1)[0] - 15) < 0.01, r.cuts);
    let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let game = 0; game < 200; game++) {
      const wave = "abcd".split("").map(() => [random() * 6, 5 + random() * 30, 0.1 + random() * 0.5]);
      r = this.play(130, s => Object.fromEntries("abcd".split("").map((id, i) => [id, go(s) + wave[i][1] * Math.sin(s * wave[i][2] + wave[i][0])])));
      const early = r.cuts.slice(2).filter((cut, i) => cut[0] - r.cuts[i + 1][0] < 1.99);
      this.expect("무작위 경기: 2초 안에 다시 바뀌지 않음", !early.length, r.cuts);
      this.expect("무작위 경기: 전환 횟수", r.cuts.length <= 26, r.cuts.length);
    }
    console.log("통과 " + this.passed + " · 문제 " + this.failed);
    process.exit(this.failed ? 1 : 0);
  }
}
new SpectatorCheck().run();
