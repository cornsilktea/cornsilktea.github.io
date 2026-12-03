// 32번 알 모으기 도달 검사: 장애물을 옮기면 먼저 이 검사를 통과시킨다.
// 칸 연결(BFS)과, 실제 몸 크기로 걸어서 둥지 ↔ 가운데 ↔ 알 칸 사이를 오가는지(연속 이동) 둘 다 본다.
const { E } = require("./egg-load.js");
const R = E.EggScrambleRules;
const H = E.EggScrambleHexGrid;

let passed = 0;
const failures = [];
function check(name, ok, detail) { if (ok) passed++; else failures.push(name + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }

const grid = new H(R.RINGS, R.TILE_RADIUS);
const obstacles = new E.EggScrambleObstacles(grid);
const path = new E.EggScrambleHexPath(grid);
const corners = [0, 1, 2, 3, 4, 5].map((side) => grid.cornerTile(side));
const center = { q: 0, r: 0 };
const spawn = grid.innerTiles(R.SPAWN_RINGS).filter((t) => !grid.isBlocked(t) && !grid.isReserved(t));
const taken = (t) => grid.isBlocked(t) || grid.isReserved(t);

check("칸 수 " + grid.all().length + " (고리 " + R.RINGS + ")", grid.all().length === 3 * R.RINGS * (R.RINGS + 1) + 1);
check("칸 전체를 막는 장애물 없음(볏짚만 그 모양만큼 막음)", grid.all().every((t) => !grid.isBlocked(t)));
check("볏짚이 칸 안에 들어감(옆 칸까지 안 막음)", R.HAY_RADIUS + R.BODY_RADIUS < grid.inradius);
check("꼭짓점(둥지) 칸에 장애물 없음", corners.every((t) => !taken(t)));
check("꼭짓점 바로 옆 칸에 장애물 없음", corners.every((t) => grid.neighbors(t).every((n) => !taken(n))));
check("가운데 마당(고리 1 이하) 비어 있음", grid.innerTiles(1).every((t) => !taken(t)));
const innerBlocked = grid.innerTiles(R.SPAWN_RINGS).filter(taken).length;
check("알이 나오는 중앙 절반의 장애물은 적게(6개 이하)", innerBlocked <= 6, innerBlocked);
check("알이 나올 칸이 10칸 이상", spawn.length >= 10, spawn.length);

const rotate = (t) => ({ q: -t.r, r: t.q + t.r });
check("장애물 6방향 회전 대칭", obstacles.all().every((o) => { const turned = rotate(o.tile); const twin = obstacles.all().find((p) => H.same(p.tile, turned)); return twin && twin.kind === o.kind; }));

const walkable = grid.all().filter((t) => grid.walkable(t));
const fromCenter = path.reachable(center);
check("걸을 수 있는 모든 칸이 하나로 이어짐", walkable.every((t) => fromCenter.has(H.key(t))), walkable.filter((t) => !fromCenter.has(H.key(t))));
check("모든 둥지 칸이 가운데와 이어짐", corners.every((t) => fromCenter.has(H.key(t))));
check("모든 알 칸이 가운데와 이어짐", spawn.every((t) => fromCenter.has(H.key(t))));
corners.forEach((t, i) => check("둥지 " + i + " 칸 길이(가운데까지) " + (path.tiles(t, center).length - 1), path.tiles(t, center).length - 1 === R.RINGS));

function walk(from, to, limitS) {
  const runner = new E.EggScrambleRunner({ id: "w", nick: "w", ai: true, slot: 0 }, from.x, from.z);
  const movement = new E.EggScrambleMovement(grid);
  movement.place(runner);
  const dt = 1 / 60;
  for (let t = 0; t < limitS; t += dt) {
    if (Math.hypot(runner.x - to.x, runner.z - to.z) < 0.6) return t;
    const waypoint = path.waypoint(runner.x, runner.z, to.x, to.z, R.BODY_RADIUS);
    const dx = waypoint.x - runner.x, dz = waypoint.z - runner.z, length = Math.hypot(dx, dz) || 1;
    runner.steer(dx / length, dz / length, 1);
    movement.advance(runner, dt, t * 1000, false);
  }
  return -1;
}

const besideHay = obstacles.all().map((o) => {
  const away = Math.hypot(o.x, o.z) || 1, gap = R.HAY_RADIUS + R.BODY_RADIUS + 0.25;
  return { x: o.x - o.x / away * gap, z: o.z - o.z / away * gap };
});
const targets = [center].concat(spawn).concat(corners).map((t) => grid.centerOf(t)).concat(besideHay);
let longest = 0, stuck = 0;
corners.forEach((nest, i) => {
  targets.forEach((goal) => {
    const time = walk(grid.centerOf(nest), goal, 12);
    if (time < 0) { stuck++; failures.push("걸어서 못 감: 둥지 " + i + " → " + JSON.stringify({ x: +goal.x.toFixed(1), z: +goal.z.toFixed(1) })); }
    else longest = Math.max(longest, time);
  });
});
check("둥지에서 가운데·알 칸·다른 둥지까지 몸 크기로 걸어서 도달", stuck === 0, stuck);
console.log("가장 먼 길(둥지 → 다른 곳): " + longest.toFixed(2) + "초");

console.log("egg-reach: 통과 " + passed + ", 실패 " + failures.length);
failures.forEach((f) => console.log("  실패: " + f));
process.exit(failures.length ? 1 : 0);
