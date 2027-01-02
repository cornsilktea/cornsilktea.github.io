/* 48번 사물 숨바꼭질 단위 검사: 지도·시야·규칙·움직임. node tools/prophide-unit.js */
const fs = require("fs"), path = require("path");
const K = require("./prophide-load.js")(), { PhBalance: B, PhKinds, PhMansion, PhSpace } = K;

class PropHideUnit {
  constructor() { this.passed = 0; this.failed = []; }

  check(name, ok) { if (ok) this.passed++; else if (!this.failed.includes(name)) this.failed.push(name); }

  match(seed) {
    const poses = new Map(), events = [], all = [], record = { id: 1, seed, startAt: 0, seats: K.PhRoster.build([], []) };
    const match = new K.PhMatch(record, { seatPose: (seat) => poses.get(seat) || null }, new PhMansion());
    return { match, poses, events, all, referee: new K.PhReferee(match, (event) => { all.push(event); if (["catch", "miss", "morph"].includes(event.k)) events.push(event); }) };
  }

  beside(table, hunter, body) {
    const box = body.solid.box;
    for (const far of [0.6, 0.9, 1.2, 1.6]) for (const [x, z] of [[body.pose.x, box.z1 + far], [body.pose.x, box.z0 - far], [box.x1 + far, body.pose.z], [box.x0 - far, body.pose.z]]) {
      if (table.match.mansion.roomAt(x, z) !== table.match.mansion.roomAt(body.pose.x, body.pose.z) || table.match.ground.clearance(x, z, body.id) < 0.2) continue;
      table.poses.set(hunter, { x, z, yaw: Math.atan2(body.pose.x - x, body.pose.z - z), still: true });
      return;
    }
  }

  layouts() {
    for (let seed = 1; seed <= 60; seed++) {
      const { match } = this.match(seed * 31), { match: again } = this.match(seed * 31), { match: other } = this.match(seed * 31 + 1);
      const print = (one) => JSON.stringify(one.bodies.map((body) => [body.kind, body.pose, body.owner]));
      this.check("같은 시드는 같은 배치", print(match) === print(again));
      this.check("판마다 배치가 바뀜", print(match) !== print(other));
      const real = match.bodies.filter((body) => body.owner < 0);
      this.check("물건 115~165개", real.length >= 115 && real.length <= 165);
      this.check("종류마다 3개 이상", PhKinds.LIST.every((_, kind) => real.filter((body) => body.kind === kind).length >= 3));
      this.check("물건끼리 겹치지 않음", match.bodies.every((a, k) => match.bodies.slice(k + 1).every((b) => !PhSpace.overlap(a.solid.box, b.solid.box))));
      match.refresh(20);
      const navigator = new K.PhNavigator(match.ground), seen = navigator.reachable(PhMansion.HUNTER_SPAWNS[0]), open = [];
      seen.forEach((flag, cell) => { if (flag) open.push([K.PhNavigator.x(cell), K.PhNavigator.z(cell)]); });
      this.check("가운데 홀에서 모든 방에 갈 수 있음", match.mansion.rooms.every((room) => open.some(([x, z]) => PhSpace.holds(room.box, x, z))));
      this.check("모든 물건을 칠 수 있는 자리가 있음", match.bodies.every((body) => open.some(([x, z]) => PhSpace.gap(body.solid.box, x, z) <= B.HAMMER_REACH)));
      const starts = match.bodies.filter((body) => body.owner >= 0).map((body) => match.mansion.roomAt(body.pose.x, body.pose.z).index);
      this.check("숨는 사람은 서로 다른 방에서 시작", new Set(starts).size === B.HIDERS && !starts.includes(PhMansion.HALL));
      this.jam(match);
    }
    const mansion = new PhMansion();
    this.check("방마다 문 2개 이상", mansion.rooms.every((room) => mansion.doorsOf(room.index).length >= 2));
  }

  jam(match) {
    const people = match.bodies.filter((body) => body.owner >= 0), random = new K.PhRandom(match.record.seed), door = random.pick(match.mansion.doors);
    people.forEach((body, k) => {
      const fit = match.ground.settle(body.kind, door.x + random.between(-1, 1), door.z + random.between(-1, 1), k, body.id);
      this.check("문 앞에서도 멈출 자리를 찾음", !!fit);
      if (!fit) return;
      body.follow({ x: fit.x, z: fit.z, yaw: K.PhQuarter.yaw(fit.q), still: true });
      match.solids = match.bodies.map((one) => one.solid);
      this.check("문간에 멈추지 않음", !PhSpace.overlap(body.solid.box, match.mansion.doorway(door, 0.9)));
    });
    this.check("여섯 명이 문에 몰려도 길이 막히지 않음", this.roomsFrom(match, PhMansion.HUNTER_SPAWNS[0]).size === 9);
  }

  roomsFrom(match, from) {
    const rooms = new Set();
    new K.PhNavigator(match.ground).reachable(from).forEach((flag, cell) => { const room = flag && match.mansion.roomAt(K.PhNavigator.x(cell), K.PhNavigator.z(cell)); if (room) rooms.add(room.index); });
    return rooms;
  }

  sights() {
    const { match } = this.match(77), sight = match.sight, random = new K.PhRandom(5);
    match.refresh(20);
    let agree = 0, total = 0;
    for (let k = 0; k < 40; k++) {
      const eye = { x: random.between(-21, 21), z: random.between(-15, 15) };
      if (match.ground.clearance(eye.x, eye.z, -1) < 0.4) continue;
      const rim = sight.outline(eye, -1, 12);
      for (let j = 0; j < 60; j++) {
        const angle = random.between(-3.1, 3.1), far = random.between(0.5, 11.9), at = rim.findIndex((one) => one.angle >= angle);
        if (at < 1) continue;
        const low = Math.min(rim[at - 1].reach, rim[at].reach), high = Math.max(rim[at - 1].reach, rim[at].reach);
        if (far > low - 0.1 && far < high + 0.1) continue;
        total++;
        if (sight.seesPoint(eye, -1, 12, eye.x + Math.sin(angle) * far, eye.z + Math.cos(angle) * far) === (far < low)) agree++;
      }
    }
    this.check("밝은 바닥과 보임 판정이 같음", total > 500 && agree / total > 0.995);
    const thing = (x, z) => ({ id: 9999, box: { x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3 } });
    match.solids = [];
    match.screens = [];
    this.check("벽 너머는 안 보임", !sight.sees({ x: -14, z: -18 }, -1, 12, thing(-8, -18)));
    this.check("문을 통해서는 보임", sight.sees({ x: -14, z: -14.5 }, -1, 12, thing(-8, -14.5)));
    match.refresh(5);
    match.screens = [];
    this.check("숨는 시간에는 홀 문이 시야를 막음", !sight.sees({ x: 9, z: 0 }, -1, 12, thing(14, 0)));
    this.check("숨는 시간에도 홀을 뺀 방 8개는 서로 이어짐", this.roomsFrom(match, { x: -19.5, z: -14.5 }).size === 8);
    this.check("숨는 시간에 술래는 홀 안에서만 움직임", this.roomsFrom(match, PhMansion.HUNTER_SPAWNS[0]).size === 1);
    match.ground.gatesOpen = true;
    this.check("숨는 사람이 술래보다 멀리 봄", B.HIDER_SIGHT === 15 && B.HUNTER_SIGHT === 12);
    this.check("12m 밖은 안 보임", !sight.sees({ x: -7, z: 0 }, -1, 12, thing(5.5, 0)));
    match.screens = [{ id: 5, kind: 0, q: 0, box: { x0: -1, x1: 1, z0: -0.4, z1: 0.4 } }];
    this.check("키 큰 물건 뒤는 안 보임", !sight.sees({ x: 0, z: 3 }, -1, 12, thing(0, -2)));
    this.check("자기 몸은 자기 시야를 가리지 않음", sight.sees({ x: 0, z: 0 }, 5, 12, thing(0, -2)));
  }

  rules() {
    const table = this.match(99), { match, referee, events } = table, hunter = match.seats[0], real = match.bodies.find((body) => body.owner < 0), hider = match.seats[2], person = match.bodies[hider.body];
    this.beside(table, 0, real);
    referee.press(0, { k: "hit", b: real.id }, 9.9);
    this.check("10초 전에는 못 침", events.length === 0);
    referee.press(0, { k: "hit", b: real.id }, 12);
    this.check("진짜 물건을 치면 헛침", events[0] && events[0].k === "miss" && hunter.stunUntil === 14);
    this.beside(table, 0, person);
    referee.press(0, { k: "hit", b: person.id }, 13);
    this.check("멈춘 동안 못 침", events.length === 1);
    referee.press(0, { k: "hit", b: person.id }, 14.1);
    this.check("사람을 치면 적발", events[1] && events[1].k === "catch" && events[1].s === 2 && !hider.alive && person.gone);
    const second = match.bodies[match.seats[3].body];
    this.beside(table, 0, second);
    referee.press(0, { k: "hit", b: second.id }, 14.2);
    this.check("충전이 없으면 못 침", events.length === 2);
    referee.press(0, { k: "hit", b: second.id }, 17.1);
    this.check("5초 뒤 한 번 충전", events.length === 3);
    table.poses.set(1, { x: 0, z: 0, yaw: 0, still: true });
    referee.press(1, { k: "hit", b: match.bodies[match.seats[4].body].id }, 20);
    this.check("멀리서는 못 침", events.length === 3);
    referee.press(4, { k: "hit", b: real.id }, 20);
    this.check("숨는 사람은 못 침", events.length === 3);
    this.morphs();
    this.endings();
  }

  morphs() {
    const table = this.match(123), { match, referee, events } = table, seat = match.seats[2], own = match.bodies[seat.body];
    const near = match.bodies.filter((body) => body.id !== own.id && body.kind !== own.kind).sort((a, b) => PhSpace.gap(a.solid.box, own.pose.x, own.pose.z) - PhSpace.gap(b.solid.box, own.pose.x, own.pose.z)), target = near[0];
    const side = { x: target.solid.box.x1 + 0.6, z: target.pose.z };
    table.poses.set(2, { x: side.x, z: side.z, yaw: 0, still: true });
    match.refresh(1);
    const kind = target.kind;
    referee.press(2, { k: "morph", b: target.id }, 1);
    this.check("2m 안 물건으로 변신", events.length === 1 && own.kind === kind);
    referee.press(2, { k: "morph", b: near.find((body) => body.kind !== kind).id }, 1.5);
    this.check("1초 안에 다시 변신 못 함", events.length === 1);
    referee.press(2, { k: "morph", b: near[near.length - 1].id }, 5);
    this.check("먼 물건으로 변신 못 함", events.length === 1);
    referee.press(0, { k: "morph", b: target.id }, 5);
    this.check("술래는 변신 못 함", events.length === 1);
  }

  endings() {
    const timeout = this.match(7);
    timeout.referee.tick(89.9);
    this.check("90초 전에는 안 끝남", timeout.match.winner === null);
    timeout.referee.tick(90);
    this.check("90초면 술래 승리", timeout.match.winner === "hunter");
    this.stars();
    this.returning();
    this.storms();
  }

  parkBy(table, seat, star) {
    const { match } = table, body = match.bodies[seat.body], fit = match.ground.settle(body.kind, star.x, star.z, 0, body.id);
    table.poses.set(seat.index, { x: fit.x, z: fit.z, yaw: K.PhQuarter.yaw(fit.q), still: true });
  }

  stars() {
    for (let seed = 1; seed <= 8; seed++) {
      const table = this.match(seed * 88), { match, referee, all } = table, seat = match.seats[3], body = match.bodies[seat.body];
      match.refresh(9.9);
      referee.tick(9.9);
      this.check("10초 전에는 별이 없음", match.stars.length === 0);
      let time = 10;
      const step = () => { time += 0.1; match.refresh(time); referee.tick(time); };
      match.refresh(time);
      referee.tick(time);
      this.check("별 4개가 서로 다른 방에 뜸", match.stars.length === 4 && new Set(match.stars.map((star) => star.room)).size === 4);
      this.check("별은 빈 바닥에 뜸", match.stars.every((star) => star.room >= 0 && match.ground.clearance(star.x, star.z, -1) >= 0.8));
      for (let round = 0; round < 15 && !match.winner; round++) {
        const star = match.stars[0], before = match.score;
        this.parkBy(table, seat, star);
        match.refresh(time);
        if (PhSpace.gap(body.solid.box, star.x, star.z) > B.STAR_REACH) { this.check("별 옆에 멈출 수 있음", false); return; }
        for (let k = 0; k < 20; k++) step();
        this.check("3초 전에는 담기지 않음", match.score === before);
        if (round === 0) {
          const kept = table.poses.get(3);
          table.poses.set(3, { ...kept, still: false });
          step();
          table.poses.set(3, kept);
          for (let k = 0; k < 25; k++) step();
          this.check("움직이면 처음부터 다시 셈", match.score === before);
        }
        for (let k = 0; k < 14 && match.score === before; k++) step();
        this.check("3초 멈추면 담김", match.score === before + 1 && seat.stars === before + 1);
        if (match.winner) break;
        this.check("담으면 바로 다른 방에 새로 뜸", match.stars.length === 4 && new Set(match.stars.map((one) => one.room)).size === 4 && match.stars[3].room !== star.room);
      }
      this.check("별 15개면 바로 숨는 팀 승리", match.score === 15 && match.winner === "hider" && all[all.length - 1].k === "end");
    }
  }

  returning() {
    for (let seed = 1; seed <= 20; seed++) {
      const table = this.match(seed * 61), { match, referee, all } = table, seat = match.seats[2], body = match.bodies[seat.body];
      match.score = seed % 2;
      match.refresh(20);
      this.beside(table, 0, body);
      referee.press(0, { k: "hit", b: body.id }, 20);
      this.check("적발되면 별 -1, 0 아래로는 안 내려감", match.score === 0 && seat.caught === 1 && body.gone);
      match.refresh(24.9);
      referee.tick(24.9);
      this.check("5초 전에는 안 돌아옴", !seat.alive);
      match.refresh(25.1);
      referee.tick(25.1);
      const back = all.find((event) => event.k === "back"), room = match.mansion.roomAt(body.pose.x, body.pose.z), hunter = match.hunterPose(0);
      this.check("5초 뒤 물건으로 돌아옴", !!back && seat.alive && !body.gone && !!room);
      this.check("돌아온 자리는 술래에게 안 보임", !match.sees(match.seats[0], body) && !match.sees(match.seats[1], body));
      this.check("술래에게서 먼 방", Math.hypot(hunter.x - body.pose.x, hunter.z - body.pose.z) > 12);
      this.check("그 방에 있는 물건 모양", match.bodies.some((one) => one.owner < 0 && one.kind === body.kind && match.mansion.roomAt(one.pose.x, one.pose.z) === room));
      this.check("돌아온 자리도 겹치지 않음", match.bodies.every((other) => other === body || !PhSpace.overlap(body.solid.box, other.solid.box)));
    }
  }

  storms() {
    const S = K.PhStorm;
    this.check("번개는 30·50·70초에 1초", [30, 50.5, 70.9].every((t) => S.on(t)) && [29.9, 31, 49.9, 71, 80].every((t) => !S.on(t)));
    this.check("번개는 부드럽게 밝아지고 어두워짐", S.glow(30) === 0 && S.glow(30.4) === 1 && S.glow(30.99) < 0.01 && S.glow(40) === 0);
    this.check("게이지는 10초부터 차고 번개 뒤 비워짐", S.charge(10) === 0 && S.charge(20) === 0.5 && S.charge(29.99) > 0.99 && S.charge(30) === 0 && S.charge(75) === 0);
  }

  gliding() {
    for (let seed = 1; seed <= 12; seed++) {
      const table = this.match(seed * 501), { match } = table, seat = match.seats[2], glider = new K.PhGlider(match, seat), random = new K.PhRandom(seed);
      const walker = new K.PhWalker(match, match.seats[0]);
      match.refresh(20);
      let dx = 1, dz = 0;
      for (let frame = 0; frame < 900; frame++) {
        if (frame % 40 === 0) { const turn = random.between(0, 6.28); dx = Math.sin(turn); dz = Math.cos(turn); }
        const stop = frame % 200 > 150;
        glider.step(stop ? 0 : dx, stop ? 0 : dz, 1 / 30);
        walker.step(frame < 60 ? 0 : dx, frame < 60 ? -1 : dz, 1 / 30);
        table.poses.set(2, glider.pose);
        table.poses.set(0, walker.pose);
        match.refresh(20);
        const body = match.bodies[seat.body];
        if (glider.pose.still && !["chair", "table"].includes(PhKinds.LIST[body.kind].name)) this.check("사람 물건도 진짜와 같은 간격으로 섬", match.bodies.every((other) => other === body || !PhSpace.overlap(body.solid.box, other.solid.box, 0.29)));
        if (glider.pose.still) this.check("멈춘 몸은 반듯하고 겹치지 않음", match.bodies.every((other) => other === body || !PhSpace.overlap(body.solid.box, other.solid.box)) && Math.abs(glider.pose.yaw / (Math.PI / 2) - Math.round(glider.pose.yaw / (Math.PI / 2))) < 1e-9);
        this.check("벽을 뚫지 않음", !match.mansion.walls.some((wall) => PhSpace.holds(wall, glider.pose.x, glider.pose.z) || PhSpace.holds(wall, walker.pose.x, walker.pose.z)));
      }
    }
  }

  routes() {
    const routes = JSON.parse(fs.readFileSync(path.join(__dirname, "..", K.PhRoomPaths.ROUTES), "utf8"));
    this.check("방 자료 경로와 교실 서버 표가 같음", [K.PhRoomPaths.ROOMS, K.PhRoomPaths.PARTIES, K.PhRoomPaths.QUEUE].every((root) => routes.localRoots.includes(root)));
  }

  run() {
    this.layouts();
    this.sights();
    this.rules();
    this.gliding();
    this.routes();
    this.failed.forEach((name) => console.log("실패: " + name));
    console.log("통과 " + this.passed + " · 실패 " + this.failed.length);
    process.exitCode = this.failed.length ? 1 : 0;
  }
}

new PropHideUnit().run();
