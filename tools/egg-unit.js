// 32번 알 모으기 규칙 엔진 검사(node tools/egg-unit.js). 끝부분은 랜덤 매칭 방 편성 표(공용 MkRoomSplit).
const { E, EggWorld } = require("./egg-load.js");
const R = E.EggScrambleRules;
const H = E.EggScrambleHexGrid;

let passed = 0;
const failures = [];
function check(name, ok, detail) { if (ok) passed++; else failures.push(name + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

{
  const grid = new H(R.RINGS, R.TILE_RADIUS);
  check("육각 칸 수 61", grid.all().length === 61, grid.all().length);
  check("칸 중심 → 칸 왕복", grid.all().every((t) => { const c = grid.centerOf(t); return H.same(grid.tileAt(c.x, c.z), t); }));
  check("이웃 칸 중심 거리 = 2×안반지름", grid.neighbors({ q: 0, r: 0 }).every((t) => { const c = grid.centerOf(t); return near(Math.hypot(c.x, c.z), grid.inradius * 2, 1e-9); }));
  check("안쪽 영역(고리 2)은 19칸", grid.innerTiles(R.SPAWN_RINGS).length === 19);
}

{
  const grid = new H(R.RINGS, R.TILE_RADIUS);
  new E.EggScrambleObstacles(grid);
  const sideOf = (tile) => [0, 1, 2, 3, 4, 5].find((s) => H.same(grid.cornerTile(s), tile));
  const expectGaps = { 2: [3], 3: [2, 2], 4: [1, 2, 1], 5: [1, 1, 1, 1], 6: [1, 1, 1, 1, 1] };
  for (let count = 2; count <= 6; count++) {
    const ids = []; for (let i = 0; i < count; i++) ids.push("p" + i);
    const tiles = E.EggScrambleNestSites.assign(grid, ids, 123);
    const sides = ids.map((id) => sideOf(tiles.get(id)));
    check("둥지 " + count + "명: 모두 꼭짓점", sides.every((s) => s !== undefined), sides);
    check("둥지 " + count + "명: 모두 다른 꼭짓점", new Set(sides).size === count);
    const sorted = sides.slice().sort((a, b) => a - b);
    const gaps = sorted.map((s, i) => (sorted[(i + 1) % count] - s + 6) % 6);
    const minGap = Math.min(...gaps);
    check("둥지 " + count + "명: 서로 가장 멀리(최소 간격 " + minGap + ")", minGap === Math.min(...expectGaps[count]) && (count !== 4 || gaps.filter((g) => g === 2).length === 2), gaps);
  }
  const ids = ["a", "b", "c", "d", "e", "f"];
  const layouts = new Set();
  for (let seed = 1; seed <= 40; seed++) { const t = E.EggScrambleNestSites.assign(grid, ids, seed); layouts.add(ids.map((id) => sideOf(t.get(id))).join("")); }
  check("어느 꼭짓점이 누구 자리인지는 시드로 섞임", layouts.size > 10, layouts.size);
  const twice = [E.EggScrambleNestSites.assign(grid, ["b", "a", "c"], 77), E.EggScrambleNestSites.assign(grid, ["a", "b", "c"], 77)];
  check("같은 시드면 참가자 순서와 상관없이 같은 자리", ["a", "b", "c"].every((id) => H.same(twice[0].get(id), twice[1].get(id))));
}

{
  const nest = new E.EggScrambleNest(2, 0);
  nest.gold = 2;
  check("훔치기: 1점이 있으면 1점 먼저", nest.takeForSteal(0) === 1 && nest.normal === 1 && nest.gold === 2);
  check("훔침 보호 3초 안에는 못 훔침", nest.takeForSteal(2999) === 0 && nest.normal === 1);
  check("3초 뒤에도 1점이 남아 있으면 금알이 아니라 1점", nest.takeForSteal(3000) === 1 && nest.gold === 2 && nest.normal === 0);
  check("1점이 없고 금알만 남으면 금알", nest.takeForSteal(6000) === 3 && nest.gold === 1);
  check("금알 마지막 하나도 가져감", nest.takeForSteal(9000) === 3 && nest.total() === 0);
  check("빈 둥지는 0", nest.takeForSteal(12000) === 0 && nest.total() === 0);
  check("점수 = 보통 + 금×3", new E.EggScrambleNest(4, 2).score() === 10);
}

{
  const w = new EggWorld(3, 7);
  const eggs = w.board.fieldEggs();
  check("시작 알 3개, 금알 1개", eggs.length === 3 && eggs.filter((e) => e.isGold()).length === 1, eggs.length);
  check("시작 알은 중앙 절반 안쪽·장애물 밖", eggs.every((e) => { const t = w.grid.tileAt(e.x, e.z); return H.ringOf(t) <= R.SPAWN_RINGS && !w.grid.isBlocked(t) && !w.grid.isReserved(t); }));
  check("시작 알은 서로 다른 칸", new Set(eggs.map((e) => H.key(w.grid.tileAt(e.x, e.z)))).size === 3);
  check("각 둥지는 1점 알 2개로 시작", w.arena.ids().every((id) => w.board.nest(id).normal === 2 && w.board.nest(id).gold === 0));
  const other = new EggWorld(3, 7);
  check("같은 시드는 모든 기기에서 같은 시작 알", JSON.stringify(other.board.fieldEggs().map((e) => [e.x, e.z, e.value])) === JSON.stringify(eggs.map((e) => [e.x, e.z, e.value])));
  let alwaysInside = true;
  for (let seed = 1; seed <= 300; seed++) {
    const s = new EggWorld(6, seed);
    s.board.fieldEggs().forEach((e) => { const t = s.grid.tileAt(e.x, e.z); if (H.ringOf(t) > R.SPAWN_RINGS || s.grid.isBlocked(t) || s.grid.isReserved(t) || !s.grid.isOpen(e.x, e.z, R.EGG_RADIUS)) alwaysInside = false; });
  }
  check("시드 300개: 시작 알 모두 안쪽·열린 자리", alwaysInside);
}

function pickFirst(w, id, gold) {
  const egg = w.board.fieldEggs().find((e) => e.isGold() === gold);
  w.place(id, egg.x, egg.z);
  w.now += 50;
  w.stepReferee();
  return egg;
}

{
  const w = new EggWorld(3, 7);
  w.parkAll();
  const egg = pickFirst(w, "p0", false);
  check("줍기: 알에 닿으면 든다", w.board.carriedBy("p0") === egg);
  check("줍기: 상태가 올라감(seq 증가)", w.board.seq === 1 && w.published === 1);
  const runner = w.runner("p0");
  check("알 든 사람은 대시 못 씀", runner.tryDash(w.now, 1, 0, true) === false);
  const home = w.arena.nestSpot("p0");
  w.place("p0", home.x, home.z);
  w.stepReferee();
  check("넣기: 내 둥지에 닿으면 1점 알 3개", w.board.nest("p0").normal === 3 && !w.board.isCarrying("p0") && w.board.scoreOf("p0") === 3);
  const gold = pickFirst(w, "p0", true);
  w.place("p0", home.x, home.z);
  w.stepReferee();
  check("금알은 3점(넣으면 금알 칸에 따로)", w.board.nest("p0").gold === 1 && w.board.scoreOf("p0") === 6 && gold.value === 3);
}

{
  const w = new EggWorld(3, 7);
  w.parkAll();
  const egg = w.board.fieldEggs()[0];
  w.place("p0", egg.x + 0.2, egg.z);
  w.place("p1", egg.x + 0.6, egg.z);
  w.now += 50;
  w.stepReferee();
  check("두 사람이 동시에 닿으면 가까운 사람이 줍기", w.board.carriedBy("p0") === egg && !w.board.isCarrying("p1"));
  const before = w.board.fieldEggs().length;
  w.place("p0", w.board.fieldEggs()[0].x, w.board.fieldEggs()[0].z);
  w.stepReferee();
  check("알은 한 번에 하나만", w.board.fieldEggs().length === before && w.board.carriedBy("p0") === egg);
}

{
  const w = new EggWorld(3, 7);
  w.parkAll();
  w.board.nest("p1").gold = 1;
  const target = w.arena.nestSpot("p1");
  w.place("p0", target.x, target.z);
  w.now += 50;
  w.stepReferee();
  const carried = w.board.carriedBy("p0");
  check("훔치기: 1점 알을 먼저 가져감", carried && carried.value === 1 && w.board.nest("p1").normal === 1 && w.board.nest("p1").gold === 1);
  check("훔치면 그 둥지 점수가 그 값만큼 줄어듦", w.board.scoreOf("p1") === 4);
  check("훔침 보호 표시 3초", w.board.nest("p1").isProtected(w.now + 2999) && !w.board.nest("p1").isProtected(w.now + 3000));
  w.place("p2", target.x, target.z);
  w.now += 1000;
  w.stepReferee();
  check("보호 중에는 다른 사람도 못 훔침", !w.board.isCarrying("p2") && w.board.nest("p1").normal === 1);
  w.now += 2100;
  w.stepReferee();
  check("3초 뒤에는 다시 훔칠 수 있음(1점 먼저)", w.board.carriedBy("p2") && w.board.carriedBy("p2").value === 1 && w.board.nest("p1").normal === 0 && w.board.nest("p1").gold === 1);
  w.park("p2");
  w.place("p0", target.x, target.z);
  w.now += 3100;
  w.stepReferee();
  check("알을 든 사람은 훔치지 못함", w.board.nest("p1").gold === 1);
  const thief = w.arena.nestSpot("p0");
  w.place("p0", thief.x, thief.z);
  w.stepReferee();
  w.place("p0", target.x, target.z);
  w.stepReferee();
  check("금알만 남았을 때만 금알을 가져감(값 그대로 3)", w.board.carriedBy("p0") && w.board.carriedBy("p0").value === 3 && w.board.nest("p1").total() === 0);
  w.place("p0", thief.x, thief.z);
  w.stepReferee();
  check("훔친 금알을 넣으면 +3", w.board.nest("p0").gold === 1);
  w.now += 3100;
  w.place("p0", target.x, target.z);
  w.stepReferee();
  check("빈 둥지는 훔칠 수 없음", !w.board.isCarrying("p0") && w.board.nest("p1").total() === 0);
  w.place("p0", thief.x, thief.z);
  w.stepReferee();
  check("내 둥지에서는 훔치기 없음", !w.board.isCarrying("p0"));
}

{
  const w = new EggWorld(3, 7);
  w.parkAll();
  const egg = pickFirst(w, "p0", false);
  const holder = w.runner("p0");
  w.place("p0", 0, 0);
  const attacker = w.runner("p1");
  w.place("p1", 0.8, 0);
  attacker.tryDash(w.now, -1, 0, false);
  w.stepReferee();
  check("알을 안 든 사람이 대시로 부딪히면 알 든 사람이 떨어뜨림", !w.board.isCarrying("p0") && !egg.isCarried());
  const flight = Math.hypot(egg.x - 0, egg.z - 0);
  check("떨어진 알은 캐릭터 3개 길이(" + R.DROP_SCATTER.toFixed(2) + ")만큼 굴러감(열린 곳)", Math.abs(flight - R.DROP_SCATTER) < R.SWEEP_STEP + 1e-6, flight);
  check("떨어뜨린 사람은 1.5초 동안 그 알을 못 주움", !egg.canBePickedBy("p0", w.now + 1000) && egg.canBePickedBy("p0", w.now + 1600) && egg.canBePickedBy("p1", w.now + R.DROP_FLIGHT_MS));
  check("떨어지는 중(굴러가는 중)에는 아무도 못 주움", !egg.canBePickedBy("p1", w.now + 100));
  check("알을 떨어뜨리면 seq 증가", w.board.seq === 2);
  const again = new EggWorld(3, 7);
  check("튕김 자리는 시드·알 번호로 모든 기기가 같음", JSON.stringify(again.plan.landing(0, 0, egg)) === JSON.stringify(w.plan.landing(0, 0, egg)));
  const angles = new Set(); for (let drops = 0; drops < 6; drops++) angles.add(w.plan.bounceAngle(egg.id, drops).toFixed(3));
  check("같은 알도 떨어질 때마다 다른 방향", angles.size === 6);
  holder.x = 5; holder.z = 5;
  attacker.tryDash(w.now + 5000, 1, 0, false);
  w.now += 5000;
  w.stepReferee();
  check("알 든 사람이 없으면 대시는 아무 일 없음", w.board.seq === 2);
}

{
  const w = new EggWorld(3, 7);
  w.parkAll();
  pickFirst(w, "p0", false);
  pickFirst(w, "p1", false);
  w.place("p0", 0, 0);
  w.place("p1", 0.6, 0);
  w.runner("p1").dashUntil = w.now + 100;
  w.stepReferee();
  check("알을 든 사람이 대시해도 상대 알을 떨어뜨리지 못함", w.board.isCarrying("p0") && w.board.isCarrying("p1"));
  w.place("p2", 0.6, 0.3);
  w.runner("p2").dashUntil = w.now + 100;
  w.board.drop("p0", 0, 0, { x: 3, z: 0 }, w.now);
  const seq = w.board.seq;
  w.place("p0", 0, 0.1);
  w.place("p1", 9, 9);
  w.stepReferee();
  check("알을 안 든 사람끼리 부딪히면 아무 일 없음", w.board.seq === seq);
}

{
  const w = new EggWorld(2, 11);
  const grid = w.grid;
  let wallStops = 0, wallInside = true, obstacleInside = true;
  const corner = grid.centerOf(grid.cornerTile(0));
  for (let id = 1; id <= 80; id++) {
    const egg = new E.EggScrambleEgg(id, 1, 0, 0);
    const landing = w.plan.landing(corner.x, corner.z, egg);
    if (Math.hypot(landing.x - corner.x, landing.z - corner.z) < R.DROP_SCATTER - 0.2) wallStops++;
    if (!grid.isOpen(landing.x, landing.z, R.EGG_RADIUS)) wallInside = false;
  }
  check("가장자리(꼭짓점)에서 튕긴 알은 일부가 벽에서 멈춤", wallStops > 20, wallStops);
  check("튕긴 알은 항상 맵 안", wallInside);
  const hay = w.match.obstacles.ofKind("hay")[0];
  const free = grid.walkableNeighbors(hay.tile).filter((t) => !grid.isReserved(t)).map((t) => grid.centerOf(t))[0];
  for (let id = 1; id <= 80; id++) {
    const egg = new E.EggScrambleEgg(id, 1, 0, 0);
    const landing = w.plan.landing(free.x, free.z, egg);
    if (Math.hypot(landing.x - hay.x, landing.z - hay.z) < R.HAY_RADIUS + R.EGG_RADIUS - 0.02) obstacleInside = false;
  }
  check("튕긴 알은 볏짚 안으로 들어가지 않음", obstacleInside);
}

{
  const w = new EggWorld(3, 7);
  const runner = w.runner("p0");
  const movement = new E.EggScrambleMovement(w.grid);
  const hay = w.match.obstacles.ofKind("hay")[0];
  const side = w.grid.walkableNeighbors(hay.tile).filter((t) => !w.grid.isReserved(t))[0];
  const start = w.grid.centerOf(side);
  w.place("p0", start.x, start.z);
  const dx = hay.x - start.x, dz = hay.z - start.z, length = Math.hypot(dx, dz);
  runner.steer(dx / length, dz / length, 1);
  for (let i = 0; i < 120; i++) movement.advance(runner, 1 / 60, i * 16, false);
  const clear = () => Math.hypot(runner.x - hay.x, runner.z - hay.z) >= R.HAY_RADIUS + R.BODY_RADIUS - 0.02;
  check("캐릭터는 볏짚을 통과하지 못함", clear());
  check("볏짚 칸이라도 볏짚 밖 자리는 걸어 들어감", H.same(w.grid.tileAt(runner.x, runner.z), hay.tile));
  runner.tryDash(5000, dx / length, dz / length, false);
  for (let i = 0; i < 30; i++) movement.advance(runner, 1 / 60, 5000 + i * 16, false);
  check("대시로도 볏짚을 통과하지 못함", clear());
  w.place("p0", 0, 0);
  runner.steer(1, 0.1, 1);
  for (let i = 0; i < 600; i++) movement.advance(runner, 1 / 60, i * 16, false);
  check("캐릭터는 맵 가장자리를 넘지 못함", w.grid.walkable(w.grid.tileAt(runner.x, runner.z)) && w.grid.isOpen(runner.x, runner.z, R.BODY_RADIUS - 0.01));
  w.place("p0", 0, 0);
  runner.steer(1, 0, 1);
  for (let i = 0; i < 90; i++) movement.advance(runner, 1 / 60, 20000 + i * 16, false);
  const free = runner.speed();
  w.place("p0", 0, 0);
  for (let i = 0; i < 90; i++) movement.advance(runner, 1 / 60, 30000 + i * 16, true);
  check("알 든 사람 속도 15% 느림", Math.abs(runner.speed() / free - 0.85) < 0.01, runner.speed() / free);
  w.place("p0", 0, 0);
  runner.dashReadyAt = 0;
  runner.tryDash(40000, 1, 0, false);
  movement.advance(runner, 1 / 60, 40010, true);
  check("대시 도중 알을 들면 대시가 그 자리에서 끝남", !runner.isDashing(40010) && runner.speed() <= R.MAX_SPEED + 0.01);
  check("대시 쿨타임 4초", !runner.canDash(43999, false) && runner.canDash(44000, false));
}

{
  const plan = new E.EggScrambleSpawnPlan(99, new H(R.RINGS, R.TILE_RADIUS));
  const gaps = (at) => [...Array(R.SPAWN_PLAN_LENGTH).keys()].map((i) => at(i) - (i ? at(i - 1) : 0));
  const avg = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  let goldAll = [], normalAll = [];
  for (let seed = 1; seed <= 200; seed++) {
    const p = new E.EggScrambleSpawnPlan(seed, new H(R.RINGS, R.TILE_RADIUS));
    goldAll = goldAll.concat(gaps((i) => p.goldAt(i)));
    normalAll = normalAll.concat(gaps((i) => p.normalAt(i)));
  }
  check("금알 간격 7~13초", goldAll.every((g) => g >= 7000 && g <= 13000));
  check("보통 알 간격 4~8초", normalAll.every((g) => g >= 4000 && g <= 8000));
  check("금알 평균 약 10초에 1개", Math.abs(avg(goldAll) - 10000) < 300, avg(goldAll));
  check("보통 알 평균 약 6초에 1개", Math.abs(avg(normalAll) - 6000) < 200, avg(normalAll));
  check("계획이 60초를 넘겨 이어짐", plan.goldAt(R.SPAWN_PLAN_LENGTH - 1) > R.GAME_MS && plan.normalAt(R.SPAWN_PLAN_LENGTH - 1) > R.GAME_MS);
  check("계획 끝 뒤에는 Infinity", plan.goldAt(500) === Infinity);
}

{
  const w = new EggWorld(3, 7);
  w.parkAll();
  let most = 0, allInside = true;
  for (let i = 0; i < 1500; i++) {
    w.now += 40;
    w.stepReferee();
    most = Math.max(most, w.board.onMapCount());
    w.board.fieldEggs().forEach((e) => { const t = w.grid.tileAt(e.x, e.z); if (H.ringOf(t) > R.SPAWN_RINGS || w.grid.isBlocked(t) || w.grid.isReserved(t)) allInside = false; });
  }
  check("맵 위 알은 상한 " + R.MAX_FIELD_EGGS + "을 넘지 않음", most <= R.MAX_FIELD_EGGS && most === R.MAX_FIELD_EGGS, most);
  check("시간이 지나면 새 알이 나옴(금·보통 각 5번 이상 시도)", w.board.nextGold >= 5 && w.board.nextNormal >= 5, { g: w.board.nextGold, n: w.board.nextNormal });
  check("새 알도 중앙 절반 안쪽·장애물 밖", allInside);
  check("60초가 지나면 더 판정하지 않음", (() => { const seq = w.board.seq; w.now = w.startAt + R.GAME_MS + 10; w.stepReferee(); return w.board.seq === seq; })());
  const twin = new EggWorld(3, 7);
  twin.parkAll();
  for (let i = 0; i < 1500; i++) { twin.now += 40; twin.stepReferee(); }
  check("새 알 위치·시각은 시드로 모든 기기가 같음", JSON.stringify(twin.board.eggs.map((e) => [e.id, e.value, e.x, e.z])) === JSON.stringify(w.board.eggs.map((e) => [e.id, e.value, e.x, e.z])));
}

{
  const w = new EggWorld(3, 7);
  w.board.nest("p0").normal = 5; w.board.nest("p0").gold = 2; w.board.nest("p0").protectUntil = 1234;
  w.board.eggs[0].carrier = "p1"; w.board.eggs[0].lockId = "p1"; w.board.eggs[0].lockUntil = 999; w.board.eggs[0].drops = 2;
  w.board.seq = 4;
  const encoded = JSON.parse(JSON.stringify(E.EggScrambleStateCodec.encode(w.board)));
  const other = new EggWorld(3, 7);
  check("상태 복제: 새 seq 는 받음", E.EggScrambleStateCodec.apply(other.board, encoded) === true);
  check("상태 복제: 같은 상태가 됨", JSON.stringify(E.EggScrambleStateCodec.encode(other.board)) === JSON.stringify(encoded));
  check("상태 복제: 같은·옛 seq 는 무시", E.EggScrambleStateCodec.apply(other.board, encoded) === false);
  check("상태 복제: 망가진 값은 무시", E.EggScrambleStateCodec.apply(other.board, { seq: 99, d: "{" }) === false && E.EggScrambleStateCodec.apply(other.board, { seq: 99, d: "{\"e\":[[1]],\"n\":{},\"k\":[]}" }) === false && other.board.seq === 4);
}

{
  const w = new EggWorld(4, 7);
  w.board.nest("p0").normal = 10; w.board.nest("p1").normal = 4; w.board.nest("p2").normal = 1; w.board.nest("p2").gold = 1; w.board.nest("p3").normal = 0; w.board.nest("p3").gold = 1;
  const ranks = Object.fromEntries(w.match.ranking().map((e) => [e.id, e.rank]));
  check("순위: 점수 많은 순, 동점은 같은 순위", ranks.p0 === 1 && ranks.p1 === 2 && ranks.p2 === 2 && ranks.p3 === 4, ranks);
  check("끝: 60초 + 마무리 시간 뒤", !w.match.isOver(w.startAt + R.GAME_MS) && w.match.isOver(w.startAt + R.GAME_MS + R.END_GRACE_MS));
}

{
  const w = new EggWorld(3, 7);
  w.parkAll();
  const egg = pickFirst(w, "p0", false);
  w.place("p0", 1, 1);
  const before = w.board.seq;
  w.referee.departed("p0", w.now);
  check("나간 사람이 든 알은 떨어짐", !w.board.isCarrying("p0") && !egg.isCarried() && w.board.seq === before + 1);
  check("나간 사람은 방장 기기 AI 가 이어받음", w.arena.markDeparted("p0") && w.arena.get("p0").driver.simulatesHere());
}

{
  const fakeHost = { isHost: () => false };
  const w = new EggWorld(3, 7, { host: false });
  w.parkAll();
  const egg = w.board.fieldEggs()[0];
  w.place("p0", egg.x, egg.z);
  w.now += 50;
  w.stepReferee();
  check("방장이 아니면 판정하지 않음", !w.board.isCarrying("p0") && w.published === 0);
}

{
  let hostIsA = true;
  const a = new EggWorld(3, 7, { host: true });
  const b = new EggWorld(3, 7, { host: true });
  a.host.isHost = () => hostIsA;
  b.host.isHost = () => !hostIsA;
  let wire = null;
  a.referee.outlet = { publishBoard: (board) => { wire = E.EggScrambleStateCodec.encode(board); } };
  [a, b].forEach((w) => w.parkAll());
  for (let i = 0; i < 400; i++) {
    a.now += 50; b.now += 50;
    if (i === 30) { const e = a.board.fieldEggs()[0]; a.place("p1", e.x, e.z); b.place("p1", e.x, e.z); }
    a.stepReferee(); b.stepReferee();
    if (wire) { E.EggScrambleStateCodec.apply(b.board, wire); wire = null; }
  }
  hostIsA = false;
  b.referee.outlet = { publishBoard: (board) => { wire = E.EggScrambleStateCodec.encode(board); } };
  const before = b.board.eggs.length;
  for (let i = 0; i < 400; i++) { b.now += 50; b.stepReferee(); if (wire) { E.EggScrambleStateCodec.apply(a.board, wire); wire = null; } }
  check("방장 교체: 새 방장이 같은 판에서 이어서 판정", b.board.isCarrying("p1") && JSON.stringify(E.EggScrambleStateCodec.encode(a.board)) === JSON.stringify(E.EggScrambleStateCodec.encode(b.board)));
  const solo = new EggWorld(3, 7);
  solo.parkAll();
  for (let i = 0; i < 800; i++) { solo.now += 50; if (i === 30) { const e = solo.board.fieldEggs()[0]; solo.place("p1", e.x, e.z); } solo.stepReferee(); }
  check("방장 교체: 새 알 순서가 한 방장일 때와 같음(중복·빠짐 없음)", solo.board.eggs.length === b.board.eggs.length && solo.board.eggs.every((e, i) => { const o = b.board.eggs[i]; return o.id === e.id && o.value === e.value && o.carrier === e.carrier && Math.abs(o.x - e.x) < 0.01 && Math.abs(o.z - e.z) < 0.01; }) && b.board.eggs.length >= before, { solo: solo.board.eggs.length, b: b.board.eggs.length });
}

{
  const runner = new E.EggScrambleRunner({ id: "x", nick: "x", ai: false, slot: 0 }, 1.234, -5.678);
  runner.vx = 3.21; runner.vz = -1.5; runner.dashUntil = 12345;
  const decoded = E.EggScramblePositionCodec.decode(E.EggScramblePositionCodec.encode(runner, 999));
  check("위치 문자열 왕복", decoded && decoded.x === 1.23 && decoded.z === -5.68 && decoded.dashUntil === 12345 && decoded.sentAt === 999);
  check("망가진 위치 문자열 무시", E.EggScramblePositionCodec.decode("1,2,x") === null);
}

{
  const sizes = (total) => E.MkRoomSplit.sizes(total, 6, 4).join("+");
  const expected = { 18: "6+6+6", 19: "5+5+5+4", 20: "5+5+5+5", 21: "6+5+5+5", 22: "6+6+5+5", 23: "6+6+6+5", 24: "6+6+6+6", 25: "5+5+5+5+5", 4: "4", 5: "5", 6: "6", 7: "", 8: "4+4", 13: "5+4+4" };
  Object.keys(expected).forEach((total) => check("방 편성 " + total + "명", sizes(+total) === expected[total], sizes(+total)));
  check("방 편성 3명 이하는 못 나눔", sizes(3) === "" && sizes(1) === "");
}

console.log("egg-unit: 통과 " + passed + ", 실패 " + failures.length);
failures.forEach((f) => console.log("  실패: " + f));
process.exit(failures.length ? 1 : 0);
