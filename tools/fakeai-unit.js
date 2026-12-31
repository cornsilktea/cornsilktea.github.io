const K = require("./fakeai-load.js")();

class FakeAiUnit {
  constructor() { this.passed = 0; this.failed = 0; this.field = new K.FaField(); this.map = this.field.map; this.navigator = this.field.navigator; }

  check(name, ok, detail) {
    if (ok) this.passed++;
    else { this.failed++; console.log("실패: " + name + (detail === undefined ? "" : " → " + JSON.stringify(detail))); }
  }

  match(seed, seats, live) {
    return new K.FaMatch({ id: 1, seed, startAt: 0, seats: seats || K.FaRoster.build([], []) }, live || { pose: () => null }, this.field);
  }

  humans(count, detectives) { return K.FaRoster.build(Array.from({ length: count }, (_, k) => ({ id: "h" + k, nick: "학생" + k, bot: false })), detectives || ["h0", "h1"]); }

  mapPaths() {
    const { stations } = this.map, nav = this.navigator, cells = nav.openCells;
    const start = nav.cellOf(0, 0);
    const reach = cells.filter((c) => nav.route({ x: 0, z: 0 }, { x: nav.centerX(c), z: nav.centerZ(c) }, null) === null);
    this.check("모든 바닥 칸에 갈 수 있음", reach.length === 0, reach.length);
    let narrow = 0;
    const others = cells.filter((_, k) => k % 6 === 0);
    others.forEach((cell) => {
      const bx = nav.centerX(cell), bz = nav.centerZ(cell), blocked = (c) => Math.hypot(nav.centerX(c) - bx, nav.centerZ(c) - bz) < 1.3;
      stations.forEach((s, k) => {
        const next = stations[(k + 1) % stations.length], from = nav.cellOf(s.x, s.z + (s.upright ? 0 : 1.6)), to = nav.cellOf(next.x, next.z + 1.6);
        if (blocked(from) || blocked(to)) return;
        if (nav.route({ x: nav.centerX(from), z: nav.centerZ(from) }, { x: nav.centerX(to), z: nav.centerZ(to) }, null, blocked) === null) narrow++;
      });
    });
    this.check("작업대 사이 길목 하나로 막히지 않음", narrow === 0, narrow);
    this.check("작업대 8곳·구역 색 셋", stations.length === 8 && new Set(stations.map((s) => s.zone)).size === 3);
    this.check("시작 자리가 빈 바닥", start >= 0 && K.FaMap.DOCKS.concat(K.FaMap.DETECTIVE_SPAWNS).every((p) => this.map.free(p.x, p.z, K.FaMap.BODY)));
  }

  tiles() {
    const zones = new Set();
    for (let x = -K.FaMap.HALF_X; x < K.FaMap.HALF_X; x += K.FaMap.TILE) for (let z = -K.FaMap.HALF_Z; z < K.FaMap.HALF_Z; z += K.FaMap.TILE) {
      const inside = new Set([[0.1, 0.1], [1.9, 0.1], [0.1, 1.9], [1.9, 1.9]].map(([dx, dz]) => K.FaMap.zoneAt(x + dx, z + dz)));
      if (inside.size > 1) zones.add(x + "," + z);
    }
    this.check("타일 한 칸은 한 가지 색", zones.size === 0, Array.from(zones));
  }

  plans() {
    let pen = 0, early = 0, bump = 0, jump = 0, reverse = 0, offset = 0, walk = 0, total = 0, late = 0, works = [];
    for (let k = 0; k < 60; k++) {
      const commands = K.FaCommandPlan.forSeed(k), start = { at: 0, x: 4, z: 3, dir: 0, seed: k * 97 + 5, goal: -1, bot: false, broken: 0 };
      const plan = new K.FaPlan(this.field, commands, start), again = new K.FaPlan(this.field, commands, start);
      let before = plan.at(0);
      const seen = new Map();
      for (let t = 0; t <= 90; t += 0.05) {
        const pose = plan.at(t);
        seen.set(t, pose);
        if (!this.map.free(pose.x, pose.z, K.FaMap.BODY - 0.05)) bump++;
        if (t < K.FaBalance.GATE_SECONDS - 1e-6 && Math.hypot(pose.x, pose.z) < K.FaMap.PEN + K.FaMap.BODY - 0.05) pen++;
        if (t < K.FaBalance.GATE_SECONDS - 1e-6 && pose.motion === K.FaMotion.WORK) early++;
        const step = Math.hypot(pose.x - before.x, pose.z - before.z);
        if (step > K.FaPace.ROBOT * 0.05 + 1e-6) jump++;
        if (pose.motion === K.FaMotion.WALK) walk++;
        total++;
        before = pose;
      }
      Array.from(seen.keys()).reverse().filter((_, j) => j % 7 === 0).forEach((t) => { if (JSON.stringify(again.at(t)) !== JSON.stringify(seen.get(t))) reverse++; });
      commands.forEach((c) => {
        if (plan.legs.some((l) => l.motion === K.FaMotion.WORK && l.t0 < c.at + K.FaCommandPlan.WINDOW && l.t1 > c.at + 0.51)) offset++;
        const there = plan.at(c.at + K.FaCommandPlan.WINDOW - 0.1);
        if (K.FaMap.zoneAt(there.x, there.z) !== "yellow") late++;
      });
      plan.legs.filter((l) => l.motion === K.FaMotion.WORK && l.finished).forEach((l) => works.push(l.t1 - l.t0));
    }
    this.check("AI 가 벽을 뚫지 않음", bump === 0, bump);
    this.check("벽이 사라지기 전에 가운데 원에 들어가지 않음", pen === 0, pen);
    this.check("감별사 출동 전에는 AI 도 작업하지 않음", early === 0, early);
    this.check("AI 가 순간 이동하지 않음", jump === 0, jump);
    this.check("시각을 거꾸로 물어도 같은 위치", reverse === 0, reverse);
    this.check("명령이 나오면 0.5초 안에 일을 멈춤", offset === 0, offset);
    this.check("명령이 끝날 때 노란 바닥에 모여 있음(95% 이상)", late <= 180 * 0.05, late);
    this.check("작업 시간 2.5~6초", works.every((w) => w >= 2.499 && w <= 6.001) && works.length > 220, works.length);
    this.check("걷는 시간 비율 30~65%", walk / total > 0.3 && walk / total < 0.65, walk / total);
  }

  commands() {
    let bad = 0;
    for (let k = 0; k < 500; k++) {
      const list = K.FaCommandPlan.forSeed(k);
      if (list.length !== 3 || list.some((c, j) => Math.abs(c.at - K.FaCommandPlan.TIMES[j]) > 4.05)) bad++;
    }
    this.check("모이기 명령 3번, ±4초 안", bad === 0, bad);
  }

  turns() {
    const gaps = new Map(Array.from({ length: 8 }, (_, k) => ["h" + k, 0])), counts = new Map();
    let longest = 0;
    for (let g = 0; g < 400; g++) {
      const picked = K.FaDetectiveTurn.pick(Array.from(gaps, ([id, gap]) => ({ id, gap })), g);
      this.check("감별사 2명", picked.length === 2 && picked[0] !== picked[1]);
      gaps.forEach((gap, id) => { const next = K.FaDetectiveTurn.next(gap, picked.indexOf(id) >= 0 ? "detective" : "agent"); gaps.set(id, next); longest = Math.max(longest, next); });
      picked.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
    }
    this.check("8명 고정이면 정확히 4판에 한 번", Array.from(counts.values()).every((c) => c === 100) && longest === 3, [Array.from(counts.values()), longest]);
    this.check("오래 못 한 두 명", K.FaDetectiveTurn.pick([{ id: "a", gap: 5 }, { id: "b", gap: 1 }, { id: "c", gap: 9 }, { id: "d", gap: 4 }], 3).slice().sort().join() === "a,c");
    this.check("혼자면 요원부터, 3판 뒤 감별사", K.FaDetectiveTurn.pick([{ id: "a", gap: 0 }], 1).length === 0 && K.FaDetectiveTurn.pick([{ id: "a", gap: 3 }], 1)[0] === "a");
    const two = K.FaRoster.build([{ id: "a", nick: "가", bot: false }, { id: "b", nick: "나", bot: false }], K.FaDetectiveTurn.pick([{ id: "a", gap: 0 }, { id: "b", gap: 0 }], 2));
    this.check("사람이 둘이면 감별사는 모두 사람", !two[0].bot && !two[1].bot && two.length === 8);
  }

  charges() {
    const c = new K.FaCharges();
    this.check("시작 2번", c.at(8) === 2);
    c.spend(8); c.spend(9);
    this.check("2번 쓰면 0", c.at(10) === 0);
    this.check("5초 뒤 1번, 10초 뒤 2번", c.at(12.9) === 0 && c.at(13) === 1 && c.at(18) === 2 && c.at(80) === 2);
  }

  radar() {
    const poses = new Map(), match = this.match(77, this.humans(8), { pose: (seat) => poses.get(seat) || null }), radar = new K.FaRadar(K.FaBalance.SCAN_RADIUS);
    for (let seat = 2; seat < 8; seat++) poses.set(seat, { x: seat < 4 ? 3 : 24, z: 0, dir: 0, motion: 0 });
    const from = { x: 0, z: 0, dir: 0, motion: 0 }, first = K.FaRadar.startOf(1), show = first + K.FaBalance.SCAN_SWEEP;
    this.check("다음 탐지까지 남은 시간", K.FaRadar.nextAt(0) === first && K.FaRadar.nextAt(first - 0.01) === first && K.FaRadar.nextAt(first) === K.FaRadar.startOf(2) && K.FaRadar.nextAt(K.FaBalance.MATCH_SECONDS - 1) === null);
    this.check("출동 직후에는 알림 없음", radar.watch(match, 0, from, 9) === null && radar.unmasked(match, 9).length === 0);
    this.check("원이 퍼지는 동안은 아직", radar.watch(match, 0, from, first + 0.1) === null && radar.unmasked(match, first + 0.1).length === 0);
    poses.set(4, { x: 2, z: 0, dir: 0, motion: 0 });
    this.check("알림 수와 드러난 요원이 같음", radar.watch(match, 0, from, show + 0.01) === 2 && radar.unmasked(match, show + 0.01).slice().sort().join() === [match.seats[2].body, match.seats[3].body].sort().join());
    const slot = match.seats[2].body;
    match.apply({ k: "hit", t: show + 0.5, d: 0, b: slot, a: 2, x: 3, z: 0, r: 0, c: 1 });
    this.check("검거된 몸은 더 드러나지 않음", radar.unmasked(match, show + 0.95).indexOf(slot) < 0 && radar.unmasked(match, show + 0.95).length === 1);
    this.check("1초 뒤 다시 로봇, 알림 글자는 남음", radar.unmasked(match, show + 1.01).length === 0 && radar.watch(match, 0, from, show + 2.95) === 2);
    this.check("3초 뒤 알림도 사라짐", radar.watch(match, 0, from, show + 3.01) === null);
  }

  hits() {
    const poses = new Map(), log = [], live = { pose: (seat) => poses.get(seat) || null };
    const match = this.match(77, this.humans(8), live), ref = new K.FaReferee(match, (e) => log.push(e), new K.FaRandom(4));
    const agentSlot = match.seats[3].body, spot = match.pose(agentSlot, 10), ai = match.bodies.find((b) => b.owner < 0);
    poses.set(3, spot);
    poses.set(0, { x: spot.x + 1, z: spot.z, dir: 0, motion: 0 });
    poses.set(1, { x: spot.x - 1, z: spot.z, dir: 0, motion: 0 });
    match.gauge = 5;
    ref.resumeAt(3);
    ref.press(0, { k: "hit", b: agentSlot, n: 1 }, 5);
    this.check("문이 열리기 전에는 못 때림", log.length === 0);
    ref.press(0, { k: "hit", b: agentSlot, n: 1 }, 10);
    ref.press(1, { k: "hit", b: agentSlot, n: 1 }, 10.05);
    this.check("적발 -2, 동시 타격은 하나만", match.gauge === 3 && log.length === 1 && match.seats[0].catches === 1, log);
    this.check("늦은 감별사 횟수 그대로", match.seats[1].charges.at(10.1) === 2 && match.seats[0].charges.at(10.1) === 1);
    this.check("들킨 요원은 몸이 없음, 새 AI 는 충전대", match.seats[3].body === -1 && match.bodies[agentSlot].owner === -1 && !match.visible(agentSlot, 11) && match.visible(agentSlot, 12.6));
    const at = match.pose(ai.slot, 20);
    poses.set(1, { x: at.x, z: at.z + 1, dir: 0, motion: 0 });
    ref.resumeAt(20);
    const before = match.gauge;
    ref.press(1, { k: "hit", b: ai.slot, n: 2 }, 20);
    this.check("오판 +1, 감별사 멈춤", match.gauge === before + 1 && match.seats[1].misses === 1 && match.seats[1].stunUntil === 22);
    this.check("오판한 로봇 3초 멈춤 뒤 다시 움직임", match.pose(ai.slot, 22.9).motion === K.FaMotion.BROKEN && match.pose(ai.slot, 22.9).x === K.FaReferee.round(at.x) && match.pose(ai.slot, 23.2).motion !== K.FaMotion.BROKEN);
    ref.press(1, { k: "hit", b: agentSlot, n: 3 }, 21);
    this.check("멈춘 동안 못 때림", match.seats[1].misses === 1);
    poses.set(1, { x: 25, z: 17, dir: 0, motion: 0 });
    ref.press(1, { k: "hit", b: ai.slot, n: 4 }, 30);
    this.check("멀면 못 때림", match.seats[1].misses === 1);
    ref.tick(20.1);
    const enter = log.find((e) => e.k === "enter");
    this.check("5초 뒤 AI 몸으로 들어감", !!enter && match.seats[3].body === enter.b && match.bodies[enter.b].owner === 3 && match.bodies[enter.b].live);
    this.check("요원 몸 6개·전체 30개 유지", match.bodies.length === 30 && match.bodies.filter((b) => b.owner >= 0).length === 6);
    match.gauge = 1;
    const slot = match.seats[4].body, p4 = match.pose(slot, 40);
    poses.set(0, { x: p4.x, z: p4.z + 1, dir: 0, motion: 0 });
    ref.resumeAt(40);
    ref.press(0, { k: "hit", b: slot, n: 5 }, 40);
    this.check("게이지는 0 아래로 안 내려감", match.gauge === 0);
  }

  tasks() {
    const poses = new Map(), log = [], match = this.match(5, this.humans(8), { pose: (seat) => poses.get(seat) || null }), ref = new K.FaReferee(match, (e) => log.push(e), new K.FaRandom(4));
    const s = this.map.stations[2];
    poses.set(4, { x: s.x, z: s.z + 1.6, dir: 0, motion: 2 });
    ref.press(4, { k: "task", s: 2, w: 3, n: 0 }, 7.5);
    this.check("감별사 출동 전 임무는 거부", match.gauge === 0);
    ref.press(4, { k: "task", s: 2, w: 3, n: 1 }, 10);
    this.check("임무 +1, 끝낸 순간 번쩍", match.gauge === 1 && match.flashingAt(9.9).length === 0 && match.flashingAt(10)[0].station === 2 && match.flashingAt(10 + K.FaBalance.FLASH_SECONDS).length === 0);
    ref.press(4, { k: "task", s: 2, w: 3, n: 2 }, 10.5);
    ref.press(4, { k: "task", s: 7, w: 3, n: 3 }, 20);
    ref.press(0, { k: "task", s: 2, w: 3, n: 1 }, 20);
    this.check("연달아·먼 작업대·감별사 임무는 거부", match.gauge === 1, log);
    match.gauge = K.FaBalance.GAUGE - 1;
    ref.press(4, { k: "task", s: 2, w: 3, n: 4 }, 30);
    this.check("게이지가 차면 바로 요원 승", match.winner === "a" && match.endedAt === 30);
    const late = this.match(5, this.humans(8)), ref2 = new K.FaReferee(late, () => {}, new K.FaRandom(4));
    ref2.resumeAt(89.9);
    ref2.tick(90.1);
    this.check("0초가 보이는 동안은 아직 안 끝남", late.winner === null);
    ref2.tick(90.7);
    this.check("0초가 보인 뒤 감별사 승", late.winner === "d" && late.endedAt === 90);
  }

  replay() {
    const log = [], seats = K.FaRoster.build([], []);
    let ref = null;
    const match = this.match(321, seats, { pose: (s) => (ref ? ref.sleuthPose(s) : null) });
    ref = new K.FaReferee(match, (e) => log.push(JSON.parse(JSON.stringify(e))), new K.FaRandom(8));
    for (let t = 0; t < 60; t += 0.1) ref.tick(t);
    const late = this.match(321, seats);
    log.forEach((e) => late.apply(e));
    this.check("기록만 받아도 게이지·자리 같음", late.gauge === match.gauge && late.seats.every((s, k) => s.body === match.seats[k].body && s.tasks === match.seats[k].tasks && s.catches === match.seats[k].catches), log.length);
    this.check("늦게 들어와도 30대 위치 같음", match.bodies.every((b) => JSON.stringify(match.pose(b.slot, 63)) === JSON.stringify(late.pose(b.slot, 63))));
  }

  away() {
    const poses = new Map(), match = this.match(9, this.humans(8), { pose: (s) => poses.get(s) || null }), ref = new K.FaReferee(match, () => {}, new K.FaRandom(4)), slot = match.seats[5].body;
    poses.set(5, { x: 3, z: 2, dir: 4, motion: 1 });
    ref.markAway(5, 15, poses.get(5));
    this.check("끊긴 요원 몸은 AI 움직임으로 이어짐", !!match.bodies[slot].plan && match.bodies[slot].owner === 5 && Math.hypot(match.pose(slot, 15).x - 3, match.pose(slot, 15).z - 2) < 0.01);
    ref.markBack(5, 25);
    this.check("돌아오면 그 자리에서 이어받음", match.bodies[slot].live && match.seats[5].away === false);
    ref.markAway(0, 30, null);
    ref.tick(31); ref.tick(31.1);
    this.check("감별사가 나가면 봇이 이어받음", !!ref.sleuthPose(0));
  }

  awards() {
    const match = this.match(3, this.humans(8));
    this.check("시작 전 안내 때 감별사가 멈춤(별)으로 보이지 않음", match.seats.every((s) => !(-K.FaBalance.INTRO_SECONDS < s.stunUntil)));
    match.seats[2].longest = 30; match.seats[3].longest = 80; match.seats[0].catches = 2; match.seats[0].misses = 3; match.seats[1].catches = 2; match.seats[1].misses = 1; match.seats[6].tasks = 5; match.seats[3].tasks = 1; match.seats[4].longest = 90;
    const a = K.FaAwardJudge.of(match);
    this.check("상 세 가지(임무를 안 한 요원은 로봇 상에서 빠짐)", a.robot === 3 && a.sleuth === 1 && a.worker === 6, a);
  }

  codec() {
    const got = K.FaStateCodec.decode(K.FaStateCodec.encode({ t: 12.345, x: -3.21, z: 7.89, dir: 9, motion: 1 }, { ring: 5, swings: 2 }));
    this.check("위치 글자 왕복", got.sample.t === 12.345 && got.sample.x === -3.21 && got.sample.dir === 9 && got.extra.ring === 5 && got.extra.swings === 2);
    this.check("깨진 글자 거부", K.FaStateCodec.decode("a,b") === null && K.FaStateCodec.decode("1,2,x,3,4") === null);
  }

  run() {
    ["mapPaths", "tiles", "plans", "commands", "turns", "charges", "radar", "hits", "tasks", "replay", "away", "awards", "codec"].forEach((name) => this[name]());
    console.log("47번 규칙 검사: 통과 " + this.passed + " · 실패 " + this.failed);
    process.exit(this.failed ? 1 : 0);
  }
}

new FakeAiUnit().run();
