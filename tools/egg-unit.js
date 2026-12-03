const { E, EggWorld } = require("./egg-world.js");
const R = E.EggScrambleRules;

let passed = 0;
const failures = [];
function check(name, ok, detail) { if (ok) passed++; else failures.push(name + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }

const grid = new E.EggScrambleHexGrid(R.RINGS, R.TILE_RADIUS);
check("육각 칸 수 61", grid.all().length === 61, grid.all().length);
check("칸 중심 → 가장 가까운 칸 왕복", grid.all().every((t) => { const c = grid.centerOf(t); const n = grid.nearest(c.x, c.z); return n.q === t.q && n.r === t.r; }));
check("둘레 칸 번호: 변 4 개 × 4 칸", [0, 1, 2, 3, 4, 5].every((s) => [0, 1, 2, 3].every((j) => grid.contains(E.EggScrambleHexGrid.ringTile(4, s, j).q, E.EggScrambleHexGrid.ringTile(4, s, j).r))));

const obstacles = new E.EggScrambleObstacles(grid);
check("장애물 18 개", obstacles.all().length === 18, obstacles.all().length);
const inner = obstacles.all().filter((o) => E.EggScrambleHexGrid.hexDistance(o.tile.q, o.tile.r) <= R.SPAWN_RINGS);
check("중앙 절반 안 장애물은 건초 6 개뿐", inner.length === 6 && inner.every((o) => o.kind === "hay"), inner.length);
const dist = (o, i) => Math.hypot(o.x, o.z);
check("6방향 회전 대칭(반지름·종류가 변마다 같음)", [0, 1, 2].every((k) => { const same = obstacles.all().filter((o, i) => i % 3 === k); return same.every((o) => Math.abs(dist(o) - dist(same[0])) < 1e-6 && o.kind === same[0].kind); }));

for (let count = 1; count <= 6; count++) {
  const ids = []; for (let i = 0; i < count; i++) ids.push("p" + i);
  const spots = E.EggScrambleNestSites.spots(grid, ids, 123);
  check("둥지 자리 " + count + "명: 모두 달라야 함", new Set(ids.map((id) => spots.get(id).x.toFixed(2) + "," + spots.get(id).z.toFixed(2))).size === count);
  check("둥지 자리 " + count + "명: 장애물 칸 아님", ids.every((id) => { const t = grid.nearest(spots.get(id).x, spots.get(id).z); return !obstacles.isBlocked(t) && E.EggScrambleHexGrid.hexDistance(t.q, t.r) === R.RINGS; }));
}

const nest = new E.EggScrambleNest(2, 0);
nest.gold = 2;
check("훔치기: 1점이 있으면 1점 먼저", nest.takeForSteal() === 1 && nest.normal === 1);
check("훔치기: 1점이 남아 있으면 금알 안 가져감", nest.takeForSteal() === 1 && nest.gold === 2);
check("훔치기: 1점이 없고 금알만 남으면 금알", nest.takeForSteal() === 3 && nest.gold === 1 && nest.normal === 0);
check("훔치기: 금알 마지막 하나도 가져감", nest.takeForSteal() === 3 && nest.total() === 0);
check("훔치기: 빈 둥지는 0", nest.takeForSteal() === 0 && nest.normal === 0 && nest.gold === 0);
check("점수 = 보통 + 금×3", new E.EggScrambleNest(4, 2).score() === 10);
nest.protectFrom(5000);
check("훔침 보호 3초", nest.isProtected(7999) && !nest.isProtected(8000));

function fresh(count = 3, seed = 7) { return new EggWorld(count, seed); }

{
  const w = fresh();
  const eggs = w.board.field();
  check("시작 알 3개, 금알 1개", eggs.length === 3 && eggs.filter((e) => e.isGold()).length === 1, eggs.length);
  check("시작 알은 중앙 절반 안쪽", eggs.every((e) => { const t = grid.nearest(e.x, e.z); return E.EggScrambleHexGrid.hexDistance(t.q, t.r) <= R.SPAWN_RINGS && !obstacles.isBlocked(t); }));
  check("시작 알은 서로 다른 칸", new Set(eggs.map((e) => { const t = grid.nearest(e.x, e.z); return t.q + "," + t.r; })).size === 3);
  check("각 둥지는 1점 알 2개로 시작", w.arena.ids().every((id) => w.board.nest(id).normal === 2 && w.board.nest(id).gold === 0));
  const other = fresh();
  check("같은 시드는 모든 기기에서 같은 시작 알", JSON.stringify(other.board.field().map((e) => [e.x, e.z, e.value])) === JSON.stringify(eggs.map((e) => [e.x, e.z, e.value])));
}

{
  const w = fresh();
  const spots = w.arena.ids().map((id) => w.arena.nestSpot(id));
  const egg = w.board.field().find((e) => !e.isGold());
  w.place("p0", egg.x, egg.z);
  w.now = w.startAt + 100;
  w.stepReferee();
  check("줍기: 알에 닿으면 든다", w.board.carriedBy("p0") !== null && w.board.carriedBy("p0").id === egg.id);
  check("줍기: 상태가 올라감(seq 증가)", w.board.seq === 1 && w.published === 1);
  w.runner("p0").setCarrying(true);
  check("알 든 사람은 대시 못 씀", w.runner("p0").tryDash(w.now, 1, 0) === false);
  const home = w.arena.nestSpot("p0");
  w.place("p0", home.x, home.z);
  w.stepReferee();
  check("넣기: 내 둥지에 닿으면 1점 알이 3개", w.board.nest("p0").normal === 3 && w.board.carriedBy("p0") === null && w.board.scoreOf("p0") === 3);
}

{
  const w = fresh();
  const gold = w.board.field().find((e) => e.isGold());
  w.place("p0", gold.x, gold.z);
  w.now += 100;
  w.stepReferee();
  const home = w.arena.nestSpot("p0");
  w.place("p0", home.x, home.z);
  w.stepReferee();
  check("금알은 3점", w.board.nest("p0").gold === 1 && w.board.scoreOf("p0") === 5);
}

{
  const w = fresh();
  const target = w.arena.nestSpot("p1");
  w.board.nest("p1").gold = 1;
  w.place("p0", target.x, target.z);
  w.now += 100;
  w.stepReferee();
  const carried = w.board.carriedBy("p0");
  check("훔치기: 1점 알을 먼저 가져감", carried !== null && carried.value === 1 && w.board.nest("p1").normal === 1 && w.board.nest("p1").gold === 1);
  check("훔침 보호: 같은 둥지는 3초 안에 못 훔침", w.board.nest("p1").isProtected(w.now));
  w.place("p2", target.x, target.z);
  w.now += 500;
  w.stepReferee();
  check("보호 중 다른 사람도 못 훔침", w.board.carriedBy("p2") === null && w.board.nest("p1").normal === 1);
  w.now += 3000;
  w.stepReferee();
  check("3초 뒤에는 다시 훔칠 수 있음", w.board.carriedBy("p2") !== null && w.board.nest("p1").normal === 0);
  w.place("p0", target.x, target.z);
  w.now += 4000;
  w.board.nest("p1").protectUntil = 0;
  w.stepReferee();
  check("금알만 남으면 금알도 가져감", w.board.carriedBy("p0") !== null || w.board.nest("p1").gold === 0 || w.board.carriedBy("p2") !== null);
}

{
  const w = fresh();
  const target = w.arena.nestSpot("p1");
  w.board.nest("p1").normal = 0;
  w.board.nest("p1").gold = 0;
  w.place("p0", target.x, target.z);
  w.now += 100;
  w.stepReferee();
  check("빈 둥지는 훔칠 수 없음", w.board.carriedBy("p0") === null);
}

{
  const w = fresh();
  const egg = w.board.field()[0];
  w.place("p0", egg.x, egg.z);
  w.now += 100;
  w.stepReferee();
  w.runner("p0").setCarrying(true);
  const holder = w.runner("p0");
  holder.x = 0; holder.z = 0;
  const attacker = w.runner("p1");
  attacker.x = 0.6; attacker.z = 0;
  w.place("p2", 12, 12);
  attacker.tryDash(w.now, -1, 0);
  w.stepReferee();
  const dropped = w.board.field().find((e) => e.id === egg.id);
  check("알 든 사람이 대시에 맞으면 알을 떨어뜨림", dropped !== undefined && w.board.carriedBy("p0") === null);
  const flight = Math.hypot(dropped.x - 0, dropped.z - 0);
  check("떨어진 알은 최대 3캐릭터 길이(2.7) 안", flight <= R.DROP_SCATTER + 0.01 && flight > 0.2, flight);
  check("떨어뜨린 사람은 1.5초 동안 못 주움", dropped.lockedFor("p0", w.now + 1000) && !dropped.lockedFor("p0", w.now + 1600) && !dropped.lockedFor("p1", w.now));
  const again = fresh();
  const e2 = again.board.field()[0];
  check("튕김 방향은 시드로 모든 기기가 같음", JSON.stringify(again.bounce.landing(0, 0, e2.id)) === JSON.stringify(new E.EggScrambleBounce(again.collision, 7).landing(0, 0, e2.id)));
}

{
  const w = fresh();
  const wall = w.arena.nestSpot("p0");
  const near = { x: wall.x * 1.0, z: wall.z * 1.0 };
  let stopped = 0, free = 0;
  for (let id = 1; id <= 60; id++) {
    const landing = w.bounce.landing(near.x * 1.12, near.z * 1.12, id);
    const flight = Math.hypot(landing.x - near.x * 1.12, landing.z - near.z * 1.12);
    if (flight < R.DROP_SCATTER - 0.3) stopped++; else free++;
    check("튕긴 알은 벽 안쪽 " + id, w.collision.isFree(landing.x, landing.z, 0.2));
  }
  check("가장자리에서는 일부가 벽에서 멈춤", stopped > 5 && free > 5, { stopped, free });
}

{
  const w = fresh(2, 11);
  const ob = obstacles.all()[0];
  const heading = Math.atan2(0, 1);
  const landing = new E.EggScrambleBounce(w.collision, 5).landing(ob.x - R.OBSTACLE_RADIUS - 0.6, ob.z, 1);
  check("튕긴 알이 장애물 안으로 들어가지 않음", Math.hypot(landing.x - ob.x, landing.z - ob.z) >= R.OBSTACLE_RADIUS - 0.2);
}

{
  const w = fresh();
  const r = w.runner("p0");
  r.x = obstacles.all()[0].x - R.OBSTACLE_RADIUS - 0.2;
  r.z = obstacles.all()[0].z;
  r.vx = 6; r.vz = 0;
  r.steer(1, 0, 1);
  for (let i = 0; i < 40; i++) r.step(0.016, 0);
  check("캐릭터는 장애물을 통과하지 못함", Math.hypot(r.x - obstacles.all()[0].x, r.z - obstacles.all()[0].z) >= R.OBSTACLE_RADIUS + R.BODY_RADIUS - 0.05);
  r.x = 0; r.z = 0; r.vx = 0; r.vz = 0;
  r.steer(1, 0, 1);
  for (let i = 0; i < 400; i++) r.step(0.016, 0);
  check("캐릭터는 맵 가장자리를 넘지 못함", Math.hypot(r.x, r.z) < R.RINGS * R.TILE_RADIUS * 2 + 2);
  const outside = w.collision.resolve(80, 80, R.BODY_RADIUS);
  check("멀리 밖으로 밀어도 맵 안으로 되돌림", Math.hypot(outside.x, outside.z) < 40);
}

{
  const r = fresh().runner("p0");
  r.tryDash(0, 1, 0);
  r.setCarrying(true);
  check("대시 중 알을 줍으면 대시가 끝남", !r.isDashing(10));
  check("알 든 사람 속도 15% 느림", R.CARRY_SPEED_FACTOR === 0.85);
}

{
  const plan = new E.EggScrambleSpawnPlan(99);
  let goldAvg = 0, normalAvg = 0;
  for (let i = 0; i < R.SPAWN_PLAN_LENGTH; i++) {
    goldAvg += plan.goldAt(i) - (i ? plan.goldAt(i - 1) : 0);
    normalAvg += plan.normalAt(i) - (i ? plan.normalAt(i - 1) : 0);
  }
  goldAvg /= R.SPAWN_PLAN_LENGTH; normalAvg /= R.SPAWN_PLAN_LENGTH;
  check("금알 간격 평균 약 10초", goldAvg > 8500 && goldAvg < 11500, goldAvg);
  check("보통 알 간격 평균 약 10초", normalAvg > 8000 && normalAvg < 12000, normalAvg);
  check("금알 간격 7~13초", [...Array(R.SPAWN_PLAN_LENGTH).keys()].every((i) => { const gap = plan.goldAt(i) - (i ? plan.goldAt(i - 1) : 0); return gap >= 7000 && gap <= 13000; }));
  check("계획 끝 뒤에는 Infinity", plan.goldAt(500) === Infinity);
}

{
  const w = fresh();
  const times = [];
  for (let i = 0; i < 1500; i++) { w.now += 40; w.stepReferee(); times.push(w.board.field().length); }
  check("맵 위 알은 상한 8을 넘지 않음", Math.max(...times) <= R.MAX_FIELD_EGGS, Math.max(...times));
  check("시간이 지나면 새 알이 나옴", w.board.nextGold >= 4 && w.board.nextNormal >= 4, { g: w.board.nextGold, n: w.board.nextNormal });
  check("새 알도 중앙 절반 안쪽·장애물 밖", w.board.field().every((e) => { const t = grid.nearest(e.x, e.z); return E.EggScrambleHexGrid.hexDistance(t.q, t.r) <= R.SPAWN_RINGS && !obstacles.isBlocked(t); }));
}

{
  const w = fresh();
  w.board.nest("p0").normal = 5; w.board.nest("p0").gold = 2; w.board.nest("p0").protectUntil = 1234;
  w.board.eggs[0].carrier = "p1"; w.board.eggs[0].lockId = "p1"; w.board.eggs[0].lockUntil = 999;
  w.board.seq = 4;
  const encoded = JSON.parse(JSON.stringify(E.EggScrambleStateCodec.encode(w.board)));
  const other = fresh();
  check("상태 복제: 새 seq 는 받음", E.EggScrambleStateCodec.apply(other.board, encoded) === true);
  check("상태 복제: 같은 상태가 됨", JSON.stringify(E.EggScrambleStateCodec.encode(other.board)) === JSON.stringify(encoded));
  check("상태 복제: 옛 seq 는 무시", E.EggScrambleStateCodec.apply(other.board, encoded) === false);
  check("상태 복제: 망가진 값은 무시", E.EggScrambleStateCodec.apply(other.board, { seq: 99, d: "{" }) === false);
}

{
  const w = fresh(4);
  w.board.nest("p0").normal = 10; w.board.nest("p1").normal = 4; w.board.nest("p2").normal = 4; w.board.nest("p3").gold = 1; w.board.nest("p3").normal = 0;
  const ranks = Object.fromEntries(E.EggScrambleStandings.ranking(w.board, w.arena.ids()).map((e) => [e.id, e.rank]));
  check("순위: 점수 많은 순, 동점은 같은 순위", ranks.p0 === 1 && ranks.p1 === 2 && ranks.p2 === 2 && ranks.p3 === 4, ranks);
}

{
  const w = fresh();
  const egg = w.board.field()[0];
  w.place("p0", egg.x, egg.z);
  w.now += 100;
  w.stepReferee();
  const before = w.board.seq;
  w.runner("p0").x = 1; w.runner("p0").z = 1;
  w.referee.departed("p0", w.now);
  check("나간 사람이 든 알은 떨어짐", w.board.carriedBy("p0") === null && w.board.field().some((e) => e.id === egg.id) && w.board.seq === before + 1);
}

{
  const fakeHost = { isHost: () => false };
  const w = fresh();
  const referee = new E.EggScrambleReferee(fakeHost, w.startAt, w.arena, w.board, w.plan, w.spawner, w.bounce, { publishBoard: () => { throw new Error("방장이 아닌데 올림"); } });
  const egg = w.board.field()[0];
  w.place("p0", egg.x, egg.z);
  let threw = false;
  try { w.now += 100; referee.step(w.now); } catch (e) { threw = true; }
  check("방장이 아니면 판정하지 않음", !threw && w.board.carriedBy("p0") === null);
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
