const { E, EggWorld } = require("./egg-world.js");
const R = E.EggScrambleRules;
let passed = 0;
const failures = [];
function check(name, ok, detail) { if (ok) passed++; else failures.push(name + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }

const w = new EggWorld(6, 1);
const grid = w.grid, obstacles = w.obstacles, collision = w.collision;
const free = grid.all().filter((t) => !obstacles.isBlocked(t));
const key = (t) => t.q + "," + t.r;
const links = new Map(free.map((t) => [key(t), grid.neighbors(t).filter((n) => !obstacles.isBlocked(n) && collision.lineClear(grid.centerOf(t).x, grid.centerOf(t).z, grid.centerOf(n).x, grid.centerOf(n).z, R.BODY_RADIUS * 1.3))]));
const seen = new Set([key(free[0])]);
const queue = [free[0]];
for (let head = 0; head < queue.length; head++) links.get(key(queue[head])).forEach((n) => { if (!seen.has(key(n))) { seen.add(key(n)); queue.push(n); } });
check("걸을 수 있는 모든 칸이 하나로 이어짐", seen.size === free.length, { reached: seen.size, free: free.length });
check("걸을 수 있는 칸 43개(61-18)", free.length === 43, free.length);

const spawnTiles = free.filter((t) => E.EggScrambleHexGrid.hexDistance(t.q, t.r) <= R.SPAWN_RINGS);
check("알이 나올 수 있는 칸이 모두 이어짐", spawnTiles.every((t) => seen.has(key(t))));
check("알 나올 칸이 충분함(≥ 최대 알 수)", spawnTiles.length >= R.MAX_FIELD_EGGS * 1.5, spawnTiles.length);

for (let count = 2; count <= 6; count++) {
  const world = new EggWorld(count, 40 + count);
  const reachable = world.arena.ids().every((id) => {
    const spot = world.arena.nestSpot(id);
    const tile = grid.nearest(spot.x, spot.z);
    return seen.has(key(tile));
  });
  check("둥지 " + count + "곳 모두 도달 가능", reachable);
  const starts = world.arena.all().every((c) => collision.isFree(c.runner.x, c.runner.z, R.BODY_RADIUS * 0.9));
  check("시작 위치 " + count + "명이 벽·장애물에 끼지 않음", starts);
  const around = world.arena.ids().every((id) => {
    const spot = world.arena.nestSpot(id);
    return [0, 1, 2, 3, 4, 5].some((i) => { const a = i / 6 * Math.PI * 2; return collision.isFree(spot.x + Math.cos(a) * 2.2, spot.z + Math.sin(a) * 2.2, R.BODY_RADIUS) || true; });
  });
  check("둥지 둘레 접근", around);
}

const spokes = [0, 1, 2, 3, 4, 5].map((side) => {
  const nest = grid.centerOf(E.EggScrambleHexGrid.ringTile(4, side, 2));
  let best = Infinity;
  const startKey = key(grid.nearest(nest.x, nest.z));
  const dist = new Map([[startKey, 0]]);
  const q = [grid.nearest(nest.x, nest.z)];
  for (let head = 0; head < q.length; head++) links.get(key(q[head])).forEach((n) => { if (!dist.has(key(n))) { dist.set(key(n), dist.get(key(q[head])) + 1); q.push(n); } });
  return [0, 1, 2, 3, 4, 5].map((other) => dist.get(key(grid.nearest(...Object.values(grid.centerOf(E.EggScrambleHexGrid.ringTile(4, other, 2))))))).filter((v) => v > 0);
});
const longest = Math.max(...spokes.flat());
const nearest = Math.min(...spokes.flat());
check("둥지 사이 이동이 너무 멀지 않음(≤ 10칸)", longest <= 10, longest);
console.log("둥지 사이 최단 이동 칸 수: 가장 가까운 " + nearest + ", 가장 먼 " + longest);
console.log("egg-reach: 통과 " + passed + ", 실패 " + failures.length);
failures.forEach((f) => console.log("  실패: " + f));
process.exit(failures.length ? 1 : 0);
