// 43번 아레나 체스: 규칙 엔진 단위 검사. 실행: node tools/chess-unit.js
const K = require("./chess-load.js")();
const { ChessBalance: B, ChessRng, ChessHex, ChessUnitBook, ChessTraitBook, ChessItemBook, ChessOvertime, ChessCombat, ChessSquadSide, ChessMonsterSide, ChessRoundPlan, ChessGame, ChessBot, ChessPairing, ChessPool, ChessStarScale } = K;

let passed = 0;
const failures = [];
function check(name, ok, detail) { if (ok) passed++; else failures.push(name + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const seats = (n) => Array.from({ length: n }, (_, i) => ({ id: "p" + i, name: "봇" + i, bot: true }));
const piece = (unit, cell, star = 1, items = []) => ({ unit, star, items, cell });
const duel = (a, b, seed = 1, record = false) => new ChessCombat([new ChessSquadSide(a, "a"), new ChessSquadSide(b, "b")], seed, record);
const local = (row, col) => ChessHex.index(row, col);

{
  check("기물 24종", ChessUnitBook.LIST.length === 24);
  const byCost = [1, 2, 3, 4].map((c) => ChessUnitBook.ofCost(c).length);
  check("코스트별 7·7·6·4종", byCost.join() === "7,7,6,4", byCost);
  for (const t of ChessTraitBook.LIST) {
    const n = ChessUnitBook.LIST.filter((u) => u.origin === t.id || u.role === t.id).length;
    check("시너지 " + t.id + " 최고 단계를 켤 수 있음", n >= t.steps[t.steps.length - 1], n);
  }
  for (const id of ["kingdom", "wild"]) check(id + " 6단계에 4코스트 필요", ChessUnitBook.LIST.filter((u) => u.origin === id && u.cost < 4).length === 5);
  for (const o of ["kingdom", "wild", "elemental", "undead", "merc"]) check(o + " 에 수호자·투사가 있음", ChessUnitBook.LIST.some((u) => u.origin === o && (u.role === "guardian" || u.role === "fighter")));
  const odds = B.SHOP_ODDS.map((row) => row.reduce((a, b) => a + b, 0));
  check("상점 확률 합 100%", odds.every((v) => near(v, 1)), odds);
  check("조합 10종", ChessItemBook.GEARS.length === 10 && new Set(ChessItemBook.GEARS).size === 10);
  check("검+방패 = 그림자 갑옷(순서 무관)", ChessItemBook.combine("shield", "sword") === "shadowmail");
}

{
  check("육각 거리 이웃 1", ChessHex.neighbors(local(3, 3)).every((n) => ChessHex.dist(n, local(3, 3)) === 1));
  check("가운데 칸 이웃 6", ChessHex.neighbors(local(3, 3)).length === 6);
  let symmetric = true;
  for (let a = 0; a < ChessHex.SIDE_CELLS; a++) for (let b = 0; b < ChessHex.SIDE_CELLS; b++) {
    if (ChessHex.dist(a, b) !== ChessHex.dist(ChessHex.sideToCombat(a, 1), ChessHex.sideToCombat(b, 1))) symmetric = false;
  }
  check("상대 진영 뒤집기는 거리를 지킴", symmetric);
  check("양쪽 앞줄 사이 거리 1칸부터", ChessHex.dist(local(3, 3), ChessHex.sideToCombat(local(3, 3), 1)) === 1);
  check("양쪽 뒷줄 사이 거리 7칸", ChessHex.dist(local(0, 3), ChessHex.sideToCombat(local(0, 3), 1)) === 7);
  check("직선 4칸", ChessHex.line(local(1, 3), 5, 4).length === 4 && ChessHex.line(local(1, 3), 2, 4).length === 1);
}

{
  const S = B.OVERTIME_SOFT_START, H = B.OVERTIME_HARD_START;
  check("연장 효과 시작 전 1배", near(ChessOvertime.damage(S - 0.1), 1));
  check("연장 시작 +15%", near(ChessOvertime.damage(S), 1.15));
  check("연장 5초째 +75% 상한", near(ChessOvertime.damage(S + 4.5), 1.75) && near(ChessOvertime.damage(H - 0.1), 1.75));
  check("강한 연장 +60% 더", near(ChessOvertime.damage(H), 2.35));
  check("회복: 연장 절반, 강한 연장 없음", ChessOvertime.heal(S - 1) === 1 && ChessOvertime.heal(S + 1) === 0.5 && ChessOvertime.heal(H + 1) === 0);
}

{
  check("2성 체력 1.8배·공격 1.5배", ChessStarScale.hp(1, 2) === 1.8 && ChessStarScale.atk(1, 2) === 1.5);
  check("4코스트 3성은 5배", ChessStarScale.hp(4, 3) === 5 && ChessStarScale.atk(4, 3) === 5);
  const c = duel([piece("colossus", local(0, 0), 3)], [piece("knight", local(0, 0))]);
  check("거신 3성 체력 3600", near(c.fighters[0].maxHp, 3600), c.fighters[0].maxHp);
}

{
  const a = [piece("knight", local(3, 3), 2), piece("archer", local(0, 2), 2), piece("pyro", local(0, 4), 1, ["tome"])];
  const b = [piece("berserker", local(3, 3), 2), piece("thrower", local(0, 3), 2), piece("cleric", local(0, 1))];
  const r1 = duel(a, b, 42).run(), r2 = duel(a, b, 42).run();
  check("같은 배치·씨앗이면 같은 결과", JSON.stringify(r1) === JSON.stringify(r2));
  check("전투는 제한 시간 안에 끝남", r1.time <= B.COMBAT_SECONDS + 1e-6, r1.time);
}

{
  const c = duel([piece("knight", local(3, 3))], [piece("archer", local(0, 3))]);
  const [knight, archer] = c.fighters;
  const raw = 100;
  const dealt = c.dealDamage(archer, knight, raw, "skill");
  check("방어 30%·기사 피해 10 감소", near(dealt, raw * 0.7 - 10), dealt);
  knight.status.shield = 50;
  const before = knight.hp;
  c.dealDamage(archer, knight, 200, "skill");
  check("보호막이 먼저 깎임", near(before - knight.hp, 200 * 0.7 - 10 - 50), before - knight.hp);
  knight.status.taken.add(0.5, c.time + 5);
  const reduced = c.dealDamage(archer, knight, 100, "skill");
  check("받는 피해 감소는 곱함", near(reduced, 100 * 0.7 * 0.5 - 10), reduced);
}

{
  const c = duel([piece("knight", local(3, 3), 1, ["bulwark"]), piece("warden", local(3, 2))], [piece("archer", local(0, 3))]);
  const [knight, warden, archer] = c.fighters;
  check("수호자 2: 받는 피해 0.85배", near(warden.sheet.takenMult, 0.85), warden.sheet.takenMult);
  check("철벽 방패 × 수호자", near(knight.sheet.takenMult, 0.6 * 0.85), knight.sheet.takenMult);
  check("왕국 2: 보호막 10%", near(warden.status.shield, warden.maxHp * 0.1), warden.status.shield);
  check("상대에게는 보호막 없음", archer.status.shield === 0);
}

{
  const c = duel([piece("knight", local(3, 3))], [piece("archer", local(0, 3))]);
  for (let i = 0; i < 60 * 3 && !c.ended; i++) c.tick(B.TICK, 2);
  check("20초 제한 대신 넘긴 시간에 무승부", c.ended && c.winner === -1, { ended: c.ended, w: c.winner });
}

{
  const army = [piece("knight", local(3, 3), 2), piece("berserker", local(3, 2), 2), piece("archer", local(0, 3), 2)];
  const r = new ChessCombat([new ChessSquadSide(army, "a"), new ChessMonsterSide(ChessRoundPlan.wave(1))], 3).run();
  check("1라운드 몬스터는 2성 셋이면 이김", r.winner === 0, r);
}

{
  const rounds = Array.from({ length: 18 }, (_, i) => ChessRoundPlan.kind(i + 1)[0]).join("");
  check("라운드 순서 몬스터2 → (대결3·몬스터1)", rounds === "mmdddmdddmdddmdddm", rounds);
  const orbsBy = (last) => Array.from({ length: last }, (_, i) => ChessRoundPlan.rewards(i + 1)).reduce((s, n) => s + n, 0);
  check("9라운드까지 재료 10개(완성 5개)", orbsBy(9) === 10);
  check("보급은 대전 블록 둘째 판", ChessRoundPlan.rewards(4) === 1 && ChessRoundPlan.rewards(3) === 0 && ChessRoundPlan.rewards(5) === 0);
  check("단계 피해 2·4·7·10", [3, 7, 11, 15].map((r) => ChessRoundPlan.stageDamage(r)).join() === "2,4,7,10");
}

{
  let worst = 0, firstFour = true;
  for (let seed = 1; seed <= 300; seed++) {
    const supply = new K.ChessMaterialSupply(), rng = new ChessRng(seed), got = [];
    for (let n = 1; n <= 20; n++) {
      got.push(supply.draw(rng));
      if (n >= 5) for (const id of ChessItemBook.MATERIALS) worst = Math.max(worst, supply.count(id) / n);
    }
    if (new Set(got.slice(0, 4)).size !== 4) firstFour = false;
  }
  check("재료는 처음 4개가 모두 다른 종류", firstFour);
  check("같은 재료는 받은 재료의 40%를 넘지 않음(5개부터)", worst <= 0.4 + 1e-9, worst);
}

{
  const pairing = new ChessPairing(new ChessRng(5));
  const ids = ["p0", "p1", "p2", "p3"];
  let fair = true, repeat = false, last = null;
  for (let block = 0; block < 6; block++) {
    const met = new Map(ids.map((id) => [id, new Set()]));
    for (let r = 0; r < 3; r++) {
      const plan = pairing.next(ids);
      if (r === 0 && last && plan.pairs.some((p) => p.slice().sort().join() === last)) repeat = true;
      for (const [a, b] of plan.pairs) { met.get(a).add(b); met.get(b).add(a); }
      if (r === 2) last = plan.pairs[plan.pairs.length - 1].slice().sort().join();
    }
    if (![...met.values()].every((s) => s.size === 3)) fair = false;
  }
  check("4명: 묶음 3판에 세 상대를 한 번씩", fair);
  check("묶음이 바뀔 때 바로 같은 상대 없음", !repeat);
  const solo = new Set();
  for (let r = 0; r < 3; r++) {
    const plan = pairing.next(["p0", "p1", "p2"]);
    check("3명: 짝 1 + 복사본 1", plan.pairs.length === 1 && plan.ghosts.length === 1);
    solo.add(plan.ghosts[0].player);
  }
  check("3명: 혼자 남는 차례를 돌아가며", solo.size === 3);
  check("2명: 서로 만남", pairing.next(["p0", "p3"]).pairs[0].join() === "p0,p3");
}

{
  const game = new ChessGame(7, seats(4));
  const starters = game.players.map((p) => p.pieces[0].unit);
  check("시작 기물 4명 모두 다름", new Set(starters).size === 4 && starters.every((u) => ChessUnitBook.get(u).cost === 1));
  check("시작 골드 5", game.players.every((p) => p.gold === 5));
  const p = game.players[0];
  const poolBefore = game.pool.left("knight");
  p.gold = 100;
  p.shop.slots = ["knight", "knight", "knight", "knight", "archer"];
  game.apply(p.id, { t: "buy", slot: 0 });
  game.apply(p.id, { t: "buy", slot: 1 });
  game.apply(p.id, { t: "buy", slot: 2 });
  const knights = p.pieces.filter((x) => x.unit === "knight");
  check("1성 셋 → 2성", knights.length === 1 && knights[0].star === 2, knights.map((x) => x.star));
  game.apply(p.id, { t: "sell", key: knights[0].key });
  check("2성 판매는 코스트×3", p.gold === 100 - 3 + 3);
  check("판 기물은 더미로 3장 돌아감", game.pool.left("knight") === poolBefore + 3, game.pool.left("knight"));
}

{
  const game = new ChessGame(8, seats(2));
  const p = game.players[0];
  p.pieces.length = 0;
  p.gold = 200;
  p.level = 7;
  const put = (zone, spot, star = 1, items = []) => {
    const x = new K.ChessPiece(900 + p.pieces.length, "warden", star, zone, spot, items);
    p.pieces.push(x);
    return x;
  };
  put("bench", 3, 1, ["tome"]);
  const onBoard = put("board", local(3, 3), 1, ["bulwark", "greatsword"]);
  put("bench", 1, 1, ["crystal", "waraxe"]);
  p.shop.slots = [null, null, null, null, null];
  game.apply(p.id, { t: "move", key: onBoard.key, zone: "board", spot: local(3, 3) });
  K.ChessMerge.combine(p, K.ChessMerge.findGroup(p, false), new ChessRng(1));
  const merged = p.pieces.find((x) => x.unit === "warden");
  check("합성은 판에 있던 자리", merged.zone === "board" && merged.spot === local(3, 3), merged);
  check("판 기물 아이템 먼저, 3개까지", merged.items.length === 3 && merged.items[0] === "bulwark" && merged.items[1] === "greatsword", merged.items);
  check("넘친 아이템은 인벤토리로", p.gears.length === 2, p.gears);
}

{
  const game = new ChessGame(9, seats(2));
  const p = game.players[0];
  p.gold = 100;
  for (let i = 0; i < 8; i++) p.pieces.push(new K.ChessPiece(500 + i, "cleric", 2, "bench", i));
  p.pieces.push(new K.ChessPiece(600, "archer", 2, "board", local(0, 1)), new K.ChessPiece(601, "druid", 2, "board", local(0, 2)));
  p.pieces.splice(0, 1);
  p.pieces[0].spot = 0;
  p.shop.slots = ["knight", null, null, null, null];
  const r = game.apply(p.id, { t: "buy", slot: 0 });
  check("대기석·판이 다 차면 못 삼", !r.ok && r.reason === "full", r);
  p.pieces.push(new K.ChessPiece(700, "knight", 1, "board", local(3, 1)), new K.ChessPiece(701, "knight", 1, "board", local(3, 2)));
  p.level = 4;
  const r2 = game.apply(p.id, { t: "buy", slot: 0 });
  check("바로 합성되면 살 수 있음", r2.ok && p.pieces.filter((x) => x.unit === "knight").length === 1, r2);
}

{
  const game = new ChessGame(10, seats(2));
  const p = game.players[0];
  p.pieces.length = 0;
  p.pieces.push(new K.ChessPiece(800, "berserker", 1, "bench", 0), new K.ChessPiece(801, "knight", 2, "bench", 1), new K.ChessPiece(802, "archer", 1, "bench", 2));
  game.lockIn();
  const board = p.board();
  check("자동 배치: 레벨 수만큼", board.length === 2, board.length);
  check("자동 배치: 별 높은 것 먼저", board.some((x) => x.unit === "knight"));
  check("자동 배치: 수호자는 앞줄", ChessHex.isFrontRow(board.find((x) => x.unit === "knight").spot));
  const moved = game.apply(p.id, { t: "move", key: 800, zone: "board", spot: local(3, 6) });
  check("전투 중에는 판으로 못 옮김", !moved.ok);
}

{
  const p = new K.ChessPlayer({ id: "x", name: "x", bot: true });
  p.gainXp(4);
  check("경험치 4 → 레벨 3", p.level === 3 && p.xp === 0);
  p.gainXp(8 + 14 + 22 + 32 + 50);
  check("최대 레벨 7", p.level === 7);
}

{
  const game = new ChessGame(11, seats(4));
  const rng = new ChessRng(3);
  const bots = game.players.map((p) => ChessBot.random(p.id, rng));
  let rounds = 0;
  const totalCopies = () => {
    let n = game.pool.total();
    for (const p of game.players) { for (const x of p.pieces) n += x.copies; for (const id of p.shop.slots) if (id) n++; }
    return n;
  };
  const expected = ChessUnitBook.LIST.reduce((s, u) => s + B.POOL_COPIES[u.cost], 0);
  let conserved = true;
  while (!game.over && rounds < 60) {
    bots.forEach((b) => b.act(game));
    game.playRound();
    rounds++;
    if (totalCopies() !== expected) conserved = false;
  }
  check("봇 4명 판이 끝남", game.over, rounds);
  check("기물 장 수가 늘거나 줄지 않음", conserved);
  const ranks = game.players.map((p) => p.rank).sort().join();
  check("등수 1~4", ranks === "1,2,3,4", ranks);
}

{
  const ok = [];
  for (const spec of ChessUnitBook.LIST) {
    const c = duel([piece(spec.id, ChessUnitBook.isFrontline(spec.id) ? local(3, 3) : local(0, 3), 2)], [piece("knight", local(3, 3), 3), piece("warden", local(3, 2), 3), piece("archer", local(0, 3), 1)], 5, true);
    c.fighters[0].mana = c.fighters[0].manaMax;
    c.run();
    if (c.events.some((e) => e.t === "fire" && e.uid === c.fighters[0].uid)) ok.push(spec.id);
  }
  const missing = ChessUnitBook.IDS.filter((id) => !ok.includes(id));
  check("기물 24종 모두 스킬 발동", missing.length === 0, missing);
}

{
  const game = new ChessGame(31, seats(4));
  const bots = game.players.map((p, i) => ChessBot.random(p.id, new ChessRng(900 + i)));
  let same = true, checked = 0;
  while (!game.over && game.round < 14) {
    bots.forEach((b) => b.act(game));
    const report = game.resolve();
    for (const fight of report.fights) {
      const again = fight.recipe.combat(true);
      while (!again.ended) again.tick(B.TICK);
      checked++;
      if (again.winner !== fight.winner || !near(again.time, fight.time, 1e-6)) same = false;
    }
    game.settle(report);
  }
  check("전투 다시 보기(기록 켬)가 결과와 같음", same && checked > 10, checked);
}

{
  const game = new ChessGame(11, seats(4));
  check("시작 기물은 판 위에", game.players.every((p) => p.pieces.length === 1 && p.pieces[0].zone === "board" && p.pieces[0].spot >= 0));
  const p = game.players[0];
  p.gold = 100;
  const buyId = ChessUnitBook.ofCost(2)[0].id;
  for (let i = 1; i < B.BENCH_SLOTS; i++) p.pieces.push(new K.ChessPiece(900 + i, ChessUnitBook.ofCost(3)[i % 6].id, 1 + (i % 2), "bench", i));
  p.shop.slots[0] = buyId;
  const gold = p.gold;
  const reply = game.apply(p.id, { t: "buy", slot: 0 });
  const bought = p.pieces.find((x) => x.unit === buyId);
  check("대기석 0번 칸 하나만 비었을 때 산 말이 0번 칸에", reply.ok && !!bought && bought.zone === "bench" && bought.spot === 0 && p.gold === gold - 2, bought && bought.zone + bought.spot);
}

{
  const game = new ChessGame(5, seats(4));
  const p = game.players[0];
  p.pieces.push(new K.ChessPiece(950, "knight", 3, "bench", 3));
  let seen = 0;
  for (let i = 0; i < 300; i++) {
    p.shop.refill(game.pool, game.rng, 1, p.maxedUnits());
    seen += p.shop.slots.filter((id) => id === "knight").length;
  }
  check("3성 찍은 말은 그 사람 상점에 안 나옴", seen === 0, seen);
  let other = 0;
  for (let i = 0; i < 300; i++) {
    game.players[1].shop.refill(game.pool, game.rng, 1, game.players[1].maxedUnits());
    other += game.players[1].shop.slots.filter((id) => id === "knight").length;
  }
  check("다른 사람 상점에는 나옴", other > 0, other);
}

{
  const game = new ChessGame(12, seats(4));
  const p = game.players[0], starter = p.pieces[0];
  p.gears.push(ChessItemBook.combine(ChessItemBook.MATERIALS[0], ChessItemBook.MATERIALS[1]));
  game.resolve();
  const equip = game.apply(p.id, { t: "equip", gear: 0, key: starter.key });
  const sell = game.apply(p.id, { t: "sell", key: starter.key });
  check("전투 중에도 판 위 말에 아이템 장착", game.phase === "combat" && equip.ok && starter.items.length === 1, equip.reason);
  check("전투 중 판 위 말은 못 팜", !sell.ok && sell.reason === "fighting", sell.reason);
}

{
  const game = new ChessGame(13, seats(2));
  const p = game.players[0];
  p.level = 3; p.xp = 3; p.gold = 50;
  const left = p.xpToNext() - p.xp, cost = p.levelCost();
  check("레벨업 비용 = 남은 경험치 골드", cost === Math.ceil(left * B.XP_COST / B.XP_BUY), { left, cost });
  const r = game.apply(p.id, { t: "level" });
  check("레벨업 한 번에 다음 레벨", r.ok && p.level === 4 && p.xp === 0 && p.gold === 50 - cost, { level: p.level, xp: p.xp, gold: p.gold });
  p.gold = 0;
  check("돈이 모자라면 레벨업 못 함", !game.apply(p.id, { t: "level" }).ok && p.level === 4);
}

{
  const game = new ChessGame(14, seats(2));
  const p = game.players[0];
  p.pieces.length = 0;
  p.level = 1;
  for (let i = 0; i < B.BENCH_SLOTS; i++) p.pieces.push(new K.ChessPiece(900 + i, i === 0 ? "knight" : "cleric", i === 0 ? 1 : 2, "bench", i));
  p.pieces.push(new K.ChessPiece(950, "archer", 2, "board", local(0, 1)));
  p.shop.slots = ["knight", null, "knight", null, null];
  p.gold = 1;
  check("두 장 살 돈이 없으면 못 삼", !game.apply(p.id, { t: "buy", slot: 2 }).ok && p.shop.slots[0] === "knight");
  p.gold = 10;
  const r = game.apply(p.id, { t: "buy", slot: 2 });
  const knights = p.pieces.filter((x) => x.unit === "knight");
  check("빈칸 없을 때 같은 말 두 장 자동 구매·합성", r.ok && knights.length === 1 && knights[0].star === 2 && p.gold === 8 && p.shop.slots[0] === null && p.shop.slots[2] === null, { r, knights: knights.length, gold: p.gold });
}

{
  const game = new ChessGame(15, seats(4));
  const [a, b, c, d] = game.players;
  check("기권하면 남은 등수 중 꼴찌", game.forfeit(b.id) && b.rank === 4 && b.hp === 0 && b.pieces.length === 0 && !game.over, { rank: b.rank });
  check("탈락한 사람은 다시 기권 못 함", !game.forfeit(b.id));
  check("탈락한 사람은 조작 못 함", !game.apply(b.id, { t: "reroll" }).ok);
  game.forfeit(a.id);
  check("둘째 기권은 3등", a.rank === 3 && !game.over, { rank: a.rank });
  game.forfeit(d.id);
  check("한 명 남으면 끝나고 1등", game.over && c.rank === 1 && d.rank === 2, { c: c.rank, d: d.rank });
}

{
  const mid = (seed) => {
    const game = new ChessGame(seed, seats(2));
    const p = game.players[0];
    p.gears.push("giantheart");
    const report = game.resolve();
    return { game, p, report, fight: report.fights[0], seat: K.ChessMidFight.seat(report, p.id) };
  };
  {
    const { game, p, report, seat } = mid(21);
    const piece = p.pieces.find((x) => x.zone === "board");
    const r = game.apply(p.id, { t: "equip", gear: 0, key: piece.key, at: 1 });
    const live = game.fightReport, recipe = live.fights[seat.index].recipe;
    check("중간 장착: 받아들이고 기록에 남음", r.ok && recipe.gears.length === 1 && recipe.gears[0].at === 1 && recipe.gears[0].key === piece.key, r.reason);
    check("중간 장착: 보고서가 새로 만들어짐", live !== report && game.gearStamp === 1);
    const settled = game.settle(report);
    check("정산은 바뀐 보고서를 씀", settled.fights[seat.index].recipe.gears.length === 1 && game.fightReport === null);
  }
  {
    const { game, p, report, seat } = mid(22);
    const piece = p.pieces.find((x) => x.zone === "board");
    const fresh = report.fights[seat.index].recipe.combat(false);
    const f = fresh.pieceFighter(seat.team, piece.key);
    while (!fresh.ended && fresh.time < 2) fresh.tick(B.TICK);
    const hp = f.hp, max = f.maxHp;
    f.wearMidFight("giantheart");
    check("체력 아이템: 최대·현재 체력 같은 비율로 늘어남", near(f.maxHp / max, 1.5) && near(f.hp / hp, 1.5), { max: f.maxHp / max, hp: f.hp / hp });
  }
  {
    let tried = 0, ok = true;
    for (let seed = 50; seed < 80 && tried < 3; seed++) {
      const game = new ChessGame(seed, seats(2));
      game.round = K.ChessRoundPlan.FIRST_DUEL;
      game.players.forEach((p, i) => { p.gears.push("giantheart"); p.level = 5; p.pieces.push(new K.ChessPiece(990 + i, "colossus", i + 1, "board", local(0, 6))); });
      const report = game.resolve();
      if (report.kind !== "duel") continue;
      for (const p of game.players) {
        const seat = K.ChessMidFight.seat(report, p.id), recipe = report.fights[seat.index].recipe, probe = recipe.combat(false);
        const piece = p.pieces.find((x) => x.zone === "board" && x.unit !== "colossus");
        let deadAt = -1;
        while (!probe.ended && deadAt < 0) { probe.tick(B.TICK); const f = probe.pieceFighter(seat.team, piece.key); if (f && !f.alive) deadAt = probe.time; }
        if (deadAt < 0 || probe.ended) continue;
        tried++;
        const r = game.apply(p.id, { t: "equip", gear: 0, key: piece.key, at: deadAt + 0.01 });
        if (r.ok || r.reason !== "fallen" || piece.items.length !== 0 || p.gears.length !== 1) ok = false;
        break;
      }
    }
    check("쓰러진 말에는 이번 전투 동안 장착 불가", tried > 0 && ok, tried);
  }
  {
    const { game, p, seat } = mid(24);
    const piece = p.pieces.find((x) => x.zone === "board");
    game.apply(p.id, { t: "equip", gear: 0, key: piece.key });
    check("at 없는 장착은 전처럼 다음 전투부터", piece.items.length === 1 && game.fightReport.fights[seat.index].recipe.gears.length === 0 && game.gearStamp === 0);
  }
  {
    let same = true, changed = 0;
    for (let seed = 30; seed < 46; seed++) {
      const { game, p, report, seat } = mid(seed);
      const piece = p.pieces.find((x) => x.zone === "board");
      const before = report.fights[seat.index].result;
      const live = report.fights[seat.index].recipe.combat(true);
      while (!live.ended && live.time < 1.5) live.tick(B.TICK);
      const at = K.ChessMidFight.moment(live.time + B.GEAR_DELAY_SECONDS);
      const r = game.apply(p.id, { t: "equip", gear: 0, key: piece.key, at });
      if (!r.ok) continue;
      const order = game.fightReport.fights[seat.index].recipe.gears[0];
      live.midGear(order, 0);
      while (!live.ended) live.tick(B.TICK);
      const after = game.fightReport.fights[seat.index].result;
      if (live.winner !== after.winner || !near(live.time, after.time) || live.result().survivors.join() !== after.survivors.join()) same = false;
      if (JSON.stringify(before) !== JSON.stringify(after)) changed++;
      if (!live.events.some((e) => e.t === "gear")) same = false;
    }
    check("재생 중 끼워 넣은 장착 = 새로 돌린 결과", same);
    check("중간 장착이 전투 결과를 바꿈", changed > 0, changed);
  }
  {
    const { game, p, report, seat } = mid(25);
    const fresh = report.fights[seat.index].recipe.combat(false);
    const before = fresh.fighters.map((f) => f.hp).join();
    const piece = p.pieces.find((x) => x.zone === "board");
    game.apply(p.id, { t: "equip", gear: 0, key: piece.key, at: 0.5 });
    const again = game.fightReport.fights[seat.index].recipe.combat(false);
    check("시작 순간 효과는 중간 장착에 없음(시작 체력 같음)", again.fighters.map((f) => f.hp).join() === before);
  }
  check("적용 시각은 0.001초로 맞춤", K.ChessMidFight.moment(1.23456) === 1.235 && K.ChessMidFight.moment(-1) === 0);
}

console.log("통과 " + passed + " / " + (passed + failures.length));
for (const f of failures) console.log("  실패: " + f);
process.exit(failures.length ? 1 : 0);
