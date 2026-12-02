// 32번 무궁화꽃(freeze) 규칙 검사: 가림·밀기·걸림·순위·AI 한 판. 실행: node tools/freeze-check.js
const vm = require("vm"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const ctx = {};
vm.createContext(ctx);
["games/32.minigames/last-tile/10-foundation.js", "games/32.minigames/65-freeze-rules.js", "games/32.minigames/66-freeze-play.js"].forEach((file) => vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), ctx, { filename: file }));
const run = (code) => vm.runInContext(code, ctx);
let failed = 0;
const check = (label, ok, detail) => { if (!ok) failed++; console.log((ok ? "✓ " : "✗ ") + label + (ok || detail === undefined ? "" : " — " + JSON.stringify(detail))); };

run(`
globalThis.mk = (id, x, dist) => { const r = new FreezeRunnerState({ id, nick: id, ai: false, slot: 0 }, x); r.x = x; r.dist = dist; return r; };
globalThis.still = FreezeStillSteer.NONE;
globalThis.forward = { x: 0, d: 1 };
globalThis.cycleOf = (n, at) => new FreezeCycle({ n, at, safe: 3000, look: 2000, trend: 0, tail: 1 });
`);

check("눈에서 같은 방향, 더 가까운 선수가 정면에서 가린다", run(`FreezeCover.isCovered(mk("p", 0, 20), [mk("q", 0, 24)])`));
check("옆으로 한 몸 이상 비켜 있으면 가리지 못한다", !run(`FreezeCover.isCovered(mk("p", 0, 20), [mk("q", 2.5, 24)])`));
check("더 먼 선수는 가리지 못한다", !run(`FreezeCover.isCovered(mk("p", 0, 24), [mk("q", 0, 20)])`));
check("몸 절반쯤 겹치면 가림(경계 안쪽)", run(`FreezeCover.isCovered(mk("p", 0, 20), [mk("q", 0.55, 24)])`));
check("겹침이 절반에 못 미치면 안 가림(경계 바깥)", !run(`FreezeCover.isCovered(mk("p", 0, 20), [mk("q", 0.95, 24)])`));
check("두 명이 나눠서 가려도 합쳐서 절반이면 가림", run(`FreezeCover.isCovered(mk("p", 0, 20), [mk("a", -0.8, 24), mk("b", 0.8, 24)])`));
check("가림 비율은 자기 자신을 세지 않음", !run(`(() => { const p = mk("p", 0, 20); return FreezeCover.isCovered(p, [p]); })()`));

const stepFor = (code) => run(code);
check("돌아보는 중(유예 뒤) 움직이면 걸림", run(`(() => { const r = mk("a", 0, 10); return r.advance(0.016, 1000, forward, false, true, 99999).caught; })()`));
check("돌아보는 중이라도 가만히 있으면 안 걸림", !run(`(() => { const r = mk("a", 0, 10); return r.advance(0.016, 1000, still, false, true, 99999).caught; })()`));
check("가려진 선수는 돌아보는 중 움직여도 안 걸림", !run(`(() => { const r = mk("a", 0, 10); return r.advance(0.016, 1000, forward, true, true, 99999).caught; })()`));
check("안전 구간(등 돌림)에는 움직여도 안 걸림", !run(`(() => { const r = mk("a", 0, 10); return r.advance(0.016, 1000, forward, false, false, 99999).caught; })()`));
check("대각선 이동도 같은 속도", run(`(() => { const r = mk("a", 0, 10); for (let i = 0; i < 30; i++) r.advance(0.016, 1000 + i * 16, { x: 1, d: 1 }, false, false, 99999); return Math.abs(r.speed - FreezeRules.RUN_SPEED) < 0.01; })()`));
check("놓으면 바로 멈춤", run(`(() => { const r = mk("a", 0, 10); for (let i = 0; i < 30; i++) r.advance(0.016, 1000 + i * 16, forward, false, false, 99999); r.advance(0.016, 2000, still, false, false, 99999); return r.speed === 0 && !r.moving; })()`));
check("옆 벽에서 멈춤", run(`(() => { const r = mk("a", 7, 10); for (let i = 0; i < 60; i++) r.advance(0.016, 1000 + i * 16, { x: 1, d: 0 }, false, false, 99999); return r.x <= FreezeRules.FIELD_WIDTH / 2 - FreezeRules.BODY_RADIUS + 1e-9; })()`));

check("밀기 범위(중심 간 1.4) 안의 앞 선수만 대상", run(`(() => { const a = mk("a", 0, 10), b = mk("b", 0, 11.3), c = mk("c", 0, 12.5); return FreezePushRules.find(a, [a, b, c], 0) === b; })()`));
check("밀기 범위 밖이면 대상 없음", run(`(() => { const a = mk("a", 0, 10), b = mk("b", 0, 11.6); return FreezePushRules.find(a, [a, b], 0) === null; })()`));
check("부채꼴(±45°) 밖 옆·뒤는 대상 아님", run(`(() => { const a = mk("a", 0, 10), side = mk("s", 1.2, 10), back = mk("k", 0, 8.8); return FreezePushRules.find(a, [a, side, back], 0) === null; })()`));
check("가장 가까운 한 명만", run(`(() => { const a = mk("a", 0, 10), near = mk("n", 0.3, 11), far = mk("f", 0, 11.3); return FreezePushRules.find(a, [a, far, near], 0) === near; })()`));
check("끌려가는 중인 선수는 못 밂 대상", run(`(() => { const a = mk("a", 0, 10), b = mk("b", 0, 11); b.applyCatch(1, 500, 11); return FreezePushRules.find(a, [a, b], 600) === null; })()`));
check("밀림 크기는 0.6 고정(보낸 값이 커도)", run(`(() => { const s = FreezePushRules.shove(0, 50); return Math.abs(s.dd - 0.6) < 1e-9 && s.dx === 0; })()`));
check("쿨타임 1.2초 안에는 못 밂", run(`(() => { const a = mk("a", 0, 10); a.markPushed(1000); return !a.canPush(2000) && a.canPush(2300); })()`));
check("돌아보는 중 밀려나면 걸림(가려져 있어도)", run(`(() => { const r = mk("a", 0, 10); r.applyPush(0, 0.6, 1000); return r.advance(0.016, 1016, still, true, true, 99999).caught; })()`));
check("민 직후 0.5초는 움직이려 해도 제자리(같이 걸리지 않음)", run(`(() => { const r = mk("a", 0, 10); r.markPushed(1000); const caught = r.advance(0.016, 1100, forward, false, true, 99999).caught; for (let t = 1100; t < 1400; t += 16) r.advance(0.016, t, forward, false, false, 99999); const stayed = r.dist === 10; for (let t = 1500; t < 1800; t += 16) r.advance(0.016, t, forward, false, false, 99999); return !caught && stayed && r.dist > 10; })()`));
check("안전 구간에 밀려도 무사하고 0.6칸 밀려남", run(`(() => { const r = mk("a", 0, 10); r.applyPush(0, 0.6, 1000); for (let t = 1000; t <= 1200; t += 16) r.advance(0.016, t, still, false, false, 99999); return Math.abs(r.dist - 10.6) < 0.001; })()`));
check("유예(0.25초) 안에 밀린 변위는 걸리지 않음(상태 판정은 호출자 위험 값)", !run(`(() => { const r = mk("a", 0, 10); r.applyPush(0, 0.6, 1000); return r.advance(0.016, 1016, still, false, false, 99999).caught; })()`));
check("밀기 장부: 같은 기록 두 번·쿨타임 안 연속·너무 오래된 기록 거절", run(`(() => { const l = new FreezePushLedger(); const rec = (n, at) => ({ by: "a", to: "b", n, at, dx: 0, dd: 1 }); return l.accept(rec(1, 1000), 1000) && !l.accept(rec(1, 1000), 1000) && !l.accept(rec(2, 1500), 1500) && l.accept(rec(3, 2300), 2300) && !l.accept(rec(4, 99999), 1000); })()`));
check("겹침 풀기: 두 선수가 한 점에 겹쳐도 몸 크기만큼 떨어짐", run(`(() => { const a = mk("a", 0, 10), b = mk("b", 0, 10); for (let i = 0; i < 20; i++) { FreezeSeparation.resolve(a, [a, b], 0); FreezeSeparation.resolve(b, [a, b], 0); } return Math.hypot(a.x - b.x, a.dist - b.dist) >= 1.19; })()`));
check("순위: 완주자 먼저·미완주는 거리 순·0.1 이내 동점", run(`(() => { const a = mk("a", 0, 30), b = mk("b", 0, 30.02), c = mk("c", 0, 50), d = mk("d", 0, 0); d.confirmFinish(5000); const r = new FreezeStandings([a, b, c, d]); const m = new Map(r.ranking().map((e) => [e.id, e.rank])); return m.get("d") === 1 && m.get("c") === 2 && m.get("a") === 3 && m.get("b") === 3; })()`));
check("출발 자리: 시드 재현·서로 겹치지 않음", run(`(() => { const ids = ["a", "b", "c", "d", "e", "f"]; const one = FreezeStartSpots.assign(ids, 7), two = FreezeStartSpots.assign(ids, 7); const xs = ids.map((id) => one.get(id)).sort((x, y) => x - y); return ids.every((id) => one.get(id) === two.get(id)) && xs.every((x, i) => i === 0 || x - xs[i - 1] >= 1.2); })()`));
check("위치 문자열 왕복(x·거리·속도)", run(`(() => { const r = mk("a", 3.21, 12.34); r.vx = 1; r.vd = 2; const s = FreezePositionCodec.decode(FreezePositionCodec.encode(r, 777)); return s.x === 3.21 && s.d === 12.34 && s.vx === 1 && s.vd === 2 && s.sentAt === 777; })()`));

// AI 여섯이 한 판(60초)을 돌려 완주 시간과 걸림 횟수를 본다.
const sim = run(`(() => {
  const host = { isHost: () => true };
  const factory = new FreezeDriverFactory("", { axis: () => ({ x: 0, z: 0 }) }, new FreezePushInput(), host, new MathRandomSource());
  const people = [0, 1, 2, 3, 4, 5].map((slot) => ({ id: "ai" + slot, nick: "ai" + slot, ai: true, slot }));
  const arena = new FreezeArena(people, 11, factory);
  const log = new FreezeCycleLog();
  const random = new RandomRange(new MathRandomSource());
  let pushes = 0, caught = 0, coveredCaught = 0;
  const start = 100000, end = start + FreezeRules.GAME_MS;
  for (let now = start; now <= end + 1000; now += 16) {
    const latest = log.latest();
    if (!latest) log.add(FreezeCycleDraft.draw(0, start, random));
    else if (latest.end() - now <= FreezeRules.CYCLE_LEAD_MS) log.add(FreezeCycleDraft.draw(latest.n + 1, Math.max(latest.end(), now), random));
    const situation = { now, log };
    arena.all().forEach((c) => {
      const result = c.driver.advance(c.runner, 0.016, situation, end, arena.isCovered(c.runner));
      if (result.caught) caught++;
      if (result.finished) c.runner.confirmFinish(c.runner.finishedAt);
      arena.separate(c.runner, now);
      if (c.driver.pushRequested(c.runner, situation) && c.runner.canPush(now)) {
        const target = FreezePushRules.find(c.runner, arena.runners(), now);
        if (target) { pushes++; c.runner.markPushed(now); const s = FreezePushRules.shove(c.runner.facingX, c.runner.facingD); target.applyPush(s.dx, s.dd, now); }
      }
    });
  }
  const finishes = arena.runners().filter((r) => r.isFinished()).map((r) => (r.finishedAt - start) / 1000);
  const overlap = arena.runners().some((a) => arena.runners().some((b) => a !== b && !a.isFinished() && !b.isFinished() && Math.hypot(a.x - b.x, a.dist - b.dist) < 0.6));
  return { finishes, caught, pushes, overlap, progress: arena.runners().map((r) => Math.round(r.progress() * 100)) };
})()`);
console.log("   AI 한 판:", JSON.stringify(sim));
check("AI 한 판: 아무도 겹쳐 서지 않는다", !sim.overlap);
check("AI 한 판: 60초 안에 일부가 앞으로 나아간다", sim.progress.some((p) => p > 40), sim);

console.log(failed ? "실패 " + failed + "개" : "모두 통과");
process.exit(failed ? 1 : 0);
