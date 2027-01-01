class TestField {
  static ID = "testfield";
  static HOST = "river";
  static BLUE_HALF = [
    "................",
    "................",
    "................",
    "..##........##..",
    "................",
    '""....#..#....""',
    '""............""',
    "......####......",
    ".....#....#.....",
    '....""....""....',
    "................",
    "~==~~~~==~~~~==~",
    "~==~~~~==~~~~==~"
  ];
  static install(api) {
    var load = api.loadMapData;
    api.loadMapData = function (id) {
      if (id !== TestField.ID) return load(id);
      var host = api.MAPS[TestField.HOST], real = host.blueHalf;
      host.blueHalf = TestField.BLUE_HALF;
      try { return load(TestField.HOST); } finally { host.blueHalf = real; }
    };
  }
}

class ResultCollector {
  constructor(api) { this.api = api; }

  static useTwoRoundBanDraft(api) {
    var names = { draft: "DRAFT", draftView: "DRAFT_VIEW", mockDraft: "MOCK_DRAFT", mockDraftView: "MOCK_DRAFT_VIEW" };
    Object.keys(names).forEach(function (name) { api.TRIAL.use(name, api[names[name]] = api.TRIAL.make(api.TRIAL.twoRound[name])); });
    api.DRAFT_STEPS = api.DRAFT.steps();
    api.TRIAL.server.fitsHere = function () { return true; };
    document.getElementById("scrDraft").classList.remove("sharedBan");
    document.getElementById("scrMockDraft").classList.remove("sharedBan");
  }
  collect() {
  var api = this.api;
  var serverFits = api.TRIAL.server.fitsHere;
  ResultCollector.useTwoRoundBanDraft(api);
  var T0 = 1700000000000;
  var FRAME = 1000 / 60;
  var OPEN_Y = { testfield: 575, river: 575, dungeon: 525, windhill: 575 };

  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function seededRandom(seed) {
    var s = seed >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var q = Math.imul(s ^ (s >>> 15), 1 | s); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
  }

  function blockedAt(x, y) {
    if (!isFinite(x) || !isFinite(y)) return "숫자 아님(NaN)";
    var R = api.BODY_R - 1.5, B = api.BOUND, o = api.obstacles();
    if (x < B.l + R || x > B.r - R || y < B.t + R || y > B.b - R) return "맵 밖";
    function touching(list) {
      return list.some(function (q) {
        var cx = clamp(x, q.x - q.w / 2, q.x + q.w / 2), cy = clamp(y, q.y - q.h / 2, q.y + q.h / 2);
        return hyp(x - cx, y - cy) < R;
      });
    }
    if (touching(o.walls)) return "벽 안";
    if (touching(o.water)) return "물 안";
    return null;
  }
  function segmentCrossesWall(ax, ay, bx, by) {
    return api.obstacles().walls.some(function (q) {
      var x0 = q.x - q.w / 2 + 1, x1 = q.x + q.w / 2 - 1, y0 = q.y - q.h / 2 + 1, y1 = q.y + q.h / 2 - 1;
      var tmin = 0, tmax = 1, dx = bx - ax, dy = by - ay;
      function slab(p, d, lo, hi) {
        if (Math.abs(d) < 1e-9) return p > lo && p < hi;
        var t1 = (lo - p) / d, t2 = (hi - p) / d;
        tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
        return tmin < tmax;
      }
      return slab(ax, dx, x0, x1) && slab(ay, dy, y0, y1);
    });
  }
  function singleRowWall() {
    return api.obstacles().walls.filter(function (q) {
      var below = q.y + q.h / 2 + api.BODY_R + 2;
      return q.h === 50 && !blockedAt(q.x, below) && !blockedAt(q.x, below + 100) && !blockedAt(q.x, q.y - q.h / 2 - api.BODY_R - 2);
    })[0];
  }

  function fakeRoom(mapId, log) {
    var n = 0, kept = {};
    function snap(path, key, val) {
      var parts = path.split("/");
      return { key: key, val: function () { return val; }, ref: { parent: { key: parts[parts.length - 1] }, remove: function () {} } };
    }
    function dispatch(path, key, v) {
      v = JSON.parse(JSON.stringify(v));
      log.push({ path: path, v: v });
      if (path === "shots") api.onShot(snap(path, key, v));
      else if (path === "meleeHits") api.onMelee(key, v);
      else if (path === "effects") api.onEffect(snap(path, key, v));
      else if (path.indexOf("hits/") === 0) api.onHit(snap(path, key, v));
      else if (path === "kills") api.onKill(v);
    }
    function node(path) {
      return {
        child: function (p) { return node(path ? path + "/" + p : p); },
        push: function (v) { rejectUndefined(v, path); var key = "k" + (++n); dispatch(path, key, v); return { key: key }; },
        transaction: function (update) {
          var before = path in kept ? kept[path] : null, next = update(before), committed = next !== undefined;
          if (committed) kept[path] = next;
          return { then: function (ok) { ok({ committed: committed, snapshot: { val: function () { return committed ? next : before; } } }); } };
        },
        set: function () {}, update: function () {}, remove: function () {}, on: function () {}, off: function () {},
        once: function () { return Promise.resolve({ val: function () { return null; } }); }
      };
    }
    return { code: "TEST", ref: node(""), mode: "3v3", map: mapId, status: "playing", host: api.myId, startAt: T0 - 1000,
             winner: null, endedAt: 0, final: null, roster: null, draft: null };
  }

  function world(mapId, list) {
    api.loadMapData(mapId);
    var log = [], players = {}, bots = {}, t = T0;
    list.forEach(function (e, i) {
      players[e.id] = { nickname: e.id, isAI: true, team: e.team, characterType: e.char, slot: e.slot || (i % 3) + 1, joinedAt: i };
    });
    var room = fakeRoom(mapId, log);
    api.begin(room, players, bots, t);
    list.forEach(function (e) {
      var E = api.makeEnt(e.id, players[e.id]);
      if (e.x != null) { E.x = e.x; E.y = e.y; }
      E.angle = e.angle || 0;
      if (e.gauge != null) E.gauge = e.gauge;
      E.bot = { seed: Math.random() * 10, seenAt: 0, target: null, stuck: 0, detour: 0, detourDir: 1 };
      bots[e.id] = E;
    });
    var w = {
      log: log, room: room,
      ent: function (id) { return bots[id]; },
      t: function () { return t; },
      frame: function (ms, driveBots) { t += ms; api.setClock(t); api.stepWorld(t, Math.min(0.05, ms / 1000), !!driveBots); },
      step: function (ms, frameMs, each) {
        var end = t + ms;
        while (t < end - 1e-6) { w.frame(Math.min(frameMs || FRAME, end - t)); if (each) each(t); }
      },
      pushesFrom: function (id, path) { return log.filter(function (p) { return p.path === path && p.v.owner === id; }); }
    };
    return w;
  }
  function angleTo(A, B) { return Math.atan2(B.y - A.y, B.x - A.x); }
  function fullGauge(E) { E.gauge = api.GAUGE_MAX; }

  var results = [];
  function rejectUndefined(v, path) {
    if (v && typeof v === "object") Object.keys(v).forEach(function (k) { if (v[k] === undefined) throw new Error("Firebase 는 undefined 를 받지 않음: " + path + "." + k); else rejectUndefined(v[k], path + "." + k); });
  }
  function report(group, name, status, detail) { results.push({ group: group, name: name, status: status, detail: detail }); }
  function run(group, name, fn) {
    try { fn(function (status, detail) { report(group, name, status, detail); }); }
    catch (err) { report(group, name, "fail", "시험 코드 오류: " + (err && err.message)); }
  }

  var WALL = "벽·물 끼임", STUN = "기절·행동 불가", MOVE = "이동기·넉백", GAUGE = "궁극기 게이지", MISC = "죽음·부활", AUTO = "자동 난전";

  run(WALL, "무작위 위치 5,000곳 × 지도 " + api.MAP_IDS.length + "개를 밀어내기 처리하면 벽·물 밖으로 나오는가", function (done) {
    var rnd = seededRandom(7), bad = [];
    api.MAP_IDS.forEach(function (m) {
      api.loadMapData(m);
      for (var i = 0; i < 5000; i++) {
        var p = { x: api.BOUND.l + rnd() * (api.BOUND.r - api.BOUND.l), y: api.BOUND.t + rnd() * (api.BOUND.b - api.BOUND.t) };
        api.resolve(p);
        var why = blockedAt(p.x, p.y);
        if (why) bad.push(m + " (" + Math.round(p.x) + ", " + Math.round(p.y) + ") " + why);
      }
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.length + "곳 실패. 예: " + bad.slice(0, 3).join(" / ") : (5000 * api.MAP_IDS.length).toLocaleString() + "곳 모두 벽·물 밖으로 나옴");
  });

  run(WALL, "연습장 포함 모든 맵: 어느 곳에 착지해도(점프 끝 밀어내기) 벽 속이나 벽 뒤 빈 곳에 남지 않는가", function (done) {
    var bad = [], maps = api.MAP_IDS.concat(["practice"]);
    maps.forEach(function (m) {
      api.loadMapData(m);
      for (var x = api.BOUND.l; x <= api.BOUND.r; x += 25) for (var y = api.BOUND.t; y <= api.BOUND.b; y += 25) {
        var p = { x: x, y: y };
        api.resolve(p);
        var why = blockedAt(p.x, p.y);
        if (why) bad.push(m + " (" + x + ", " + y + ") → (" + Math.round(p.x) + ", " + Math.round(p.y) + ") " + why);
      }
    });
    api.loadMapData("testfield");
    done(bad.length ? "fail" : "pass", bad.length ? bad.length + "곳 실패. 예: " + bad.slice(0, 3).join(" / ") : maps.length + "개 맵 모든 착지 지점이 빈 곳으로 나옴");
  });

  function guardianIntoWall(hitchMs) {
    var W = world("testfield", []), q = singleRowWall();
    var ty = q.y + q.h / 2 + api.BODY_R + 2;
    W = world("testfield", [
      { id: "gd", team: "blue", char: "guardian", x: q.x, y: ty + 80, angle: -Math.PI / 2, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "knight", x: q.x, y: ty }
    ]);
    api.useUlt(W.ent("gd"), -Math.PI / 2);
    var worst = null;
    function check() { var why = blockedAt(W.ent("foe").x, W.ent("foe").y); if (why && !worst) worst = why; }
    W.frame(FRAME); check();
    if (hitchMs) { W.frame(hitchMs); check(); }
    W.step(700, FRAME, check);
    var foe = W.ent("foe"), wallBottom = q.y + q.h / 2;
    return { crossed: foe.y < q.y, stuck: worst, y: Math.round(foe.y), wallTop: q.y - q.h / 2, wallBottom: wallBottom };
  }
  run(MOVE, "수문장 창벽: 벽 앞의 적을 벽 쪽으로 밀면 벽 앞에서 멈추는가 (보통 속도 60fps)", function (done) {
    var r = guardianIntoWall(0);
    done(r.crossed || r.stuck ? "fail" : "pass", r.crossed ? "벽(" + r.wallTop + "~" + r.wallBottom + ")을 뚫고 y=" + r.y + "로 넘어감" : r.stuck ? r.stuck : "벽 아래 y=" + r.y + "에서 멈춤");
  });
  [120, 250].forEach(function (hitch) {
    run(MOVE, "수문장 창벽: 기기가 " + hitch + "ms 멈칫한 순간 밀리면 벽을 뚫는가 (느린 태블릿 상황)", function (done) {
      var r = guardianIntoWall(hitch);
      done(r.crossed || r.stuck ? "fail" : "pass", r.crossed ? "한 프레임에 크게 밀려 벽(" + r.wallTop + "~" + r.wallBottom + ")을 뚫고 반대편 y=" + r.y + "로 넘어감" : r.stuck ? r.stuck : "벽 아래 y=" + r.y + "에서 멈춤");
    });
  });

  run(MOVE, "자객 돌진: 벽을 향해 돌진하면 벽 앞에서 멈추는가", function (done) {
    var q = singleRowWall(), x0 = q.x - 25, y0 = q.y + q.h / 2 + 130;
    var W = world("testfield", [{ id: "hm", team: "blue", char: "hitman", x: x0, y: y0, angle: -Math.PI / 2 }]);
    if (blockedAt(x0, y0)) { done("fail", "시험 준비 실패: 출발 위치가 막혀 있음"); return; }
    api.fireBasic(W.ent("hm"), -Math.PI / 2);
    var worst = null;
    W.step(600, FRAME, function () { var why = blockedAt(W.ent("hm").x, W.ent("hm").y); if (why && !worst) worst = why; });
    var E = W.ent("hm");
    done(worst || E.y < q.y ? "fail" : "pass", worst ? worst : "벽 아래 y=" + Math.round(E.y) + "에서 멈춤 (벽 아래면 " + (q.y + q.h / 2) + ")");
  });

  run(MOVE, "자객 처형: 벽에 붙어 있는 적을 맞히고 순간이동하면 벽에 끼지 않는가", function (done) {
    var q = singleRowWall(), ty = q.y + q.h / 2 + api.BODY_R + 2, x = q.x - 25;
    var W = world("testfield", [
      { id: "hm", team: "blue", char: "hitman", x: x, y: ty + 280, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "knight", x: x, y: ty }
    ]);
    var hm = W.ent("hm"), foe = W.ent("foe");
    api.useUlt(hm, angleTo(hm, foe));
    W.step(800);
    if (foe.hp === foe.maxHp) { done("fail", "시험 준비 실패: 처형이 적에게 맞지 않음"); return; }
    var why = blockedAt(hm.x, hm.y);
    done(why ? "fail" : "pass", why ? "순간이동 후 " + why : "적 위치(" + Math.round(hm.x) + ", " + Math.round(hm.y) + ")로 이동, 벽 밖");
  });

  run(MOVE, "결투가 돌진: 벽을 향해 돌진하면 벽 앞에서 바로 멈추고 찌르기로 넘어가는가", function (done) {
    var q = singleRowWall(), x0 = q.x - 25, y0 = q.y + q.h / 2 + 130, c = api.CHARS.duelist;
    var W = world("testfield", [{ id: "du", team: "blue", char: "duelist", x: x0, y: y0, angle: -Math.PI / 2 }]);
    if (blockedAt(x0, y0)) { done("fail", "시험 준비 실패: 출발 위치가 막혀 있음"); return; }
    var E = W.ent("du"), start = W.t(), endedAt = 0, worst = null;
    api.fireBasic(E, -Math.PI / 2);
    W.step(900, FRAME, function (t) { var why = blockedAt(E.x, E.y); if (why && !worst) worst = why; if (!E.dash && !endedAt) endedAt = t; });
    var moved = y0 - E.y, fullMs = c.dashMs * moved / c.dashRange, took = endedAt - start, bad = [];
    if (worst) bad.push(worst);
    if (E.y < q.y) bad.push("벽을 뚫음");
    if (took > fullMs + 60) bad.push(Math.round(moved) + " 움직이는 데 " + Math.round(took) + "ms (벽 앞에서 느리게 미끄러짐)");
    if (!E.stabAt) bad.push("찌르기가 안 나감");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "벽 아래 y=" + Math.round(E.y) + "까지 " + Math.round(moved) + " 돌진, " + Math.round(took) + "ms 만에 끝나고 찌름");
  });

  run(MOVE, "결투가 찌르기: 찌를 적이 없어도 찌르기 범위가 표시되는가 (피해 없음)", function (done) {
    var W = world("testfield", [{ id: "du", team: "blue", char: "duelist", x: 200, y: OPEN_Y.testfield }]);
    api.fireBasic(W.ent("du"), 0);
    W.step(api.CHARS.duelist.dashMs + 100);
    var hits = W.pushesFrom("du", "meleeHits");
    var ok = hits.length === 1 && hits[0].v.stab && hits[0].v.radius === api.CHARS.duelist.range && !hits[0].v.tgt;
    done(ok ? "pass" : "fail", ok ? "반경 " + hits[0].v.radius + " 범위 표시, 대상 없음" : "찌르기 기록 " + JSON.stringify(hits.map(function (h) { return h.v; })));
  });

  run(MOVE, "결투가 찌르기: 돌진이 끝난 뒤 반경 안의 가장 가까운 적 1명만 찌르고 체력을 회복하는가", function (done) {
    var y = OPEN_Y.testfield, c = api.CHARS.duelist;
    var W = world("testfield", [
      { id: "du", team: "blue", char: "duelist", x: 200, y: y },
      { id: "near", team: "red", char: "guardian", x: 200 + c.dashRange + 60, y: y },
      { id: "far", team: "red", char: "guardian", x: 200 + c.dashRange + 120, y: y }
    ]);
    var du = W.ent("du"), near = W.ent("near"), far = W.ent("far");
    var hpBefore = du.maxHp - 50;
    du.hp = hpBefore;
    api.fireBasic(du, 0);
    W.step(c.dashMs - 50);
    var early = near.hp < near.maxHp || far.hp < far.maxHp;
    W.step(150);
    var bad = [];
    if (early) bad.push("도착 전에 찌름");
    if (near.hp !== near.maxHp - c.dmg) bad.push("가까운 적 피해 " + (near.maxHp - near.hp));
    if (far.hp !== far.maxHp) bad.push("먼 적도 맞음");
    if (du.hp !== hpBefore + c.selfHeal) bad.push("회복 후 체력 " + du.hp);
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "가까운 적만 " + c.dmg + " 피해, 체력 " + c.selfHeal + " 회복");
  });

  run(MOVE, "결투가 르미즈: 기본 공격 대기시간이 초기화되고 3초간 초당 3회·0.3초 돌진이 되는가", function (done) {
    var y = OPEN_Y.testfield, c = api.CHARS.duelist;
    var W = world("testfield", [{ id: "du", team: "blue", char: "duelist", x: 150, y: y, gauge: api.GAUGE_MAX }]);
    var du = W.ent("du"), bad = [];
    api.fireBasic(du, 0);
    W.step(c.dashMs + 50);
    api.useUlt(du, 0);
    if (du.cdUntil > W.t()) bad.push("대기시간이 남음");
    var start = W.t();
    api.fireBasic(du, Math.PI);
    if (Math.round(du.cdUntil - start) !== Math.round(1000 / api.ULT.rmRate)) bad.push("공격 간격 " + Math.round(du.cdUntil - start) + "ms");
    var sx = du.x;
    W.step(api.ULT.rmDashMs + 20);
    if (du.dash) bad.push("돌진이 0.3초에 안 끝남");
    if (Math.abs(Math.abs(du.x - sx) - api.ULT.rmDashRange) > 2) bad.push("스킬 중 돌진 거리 " + Math.round(Math.abs(du.x - sx)));
    W.step(api.ULT.rmDur);
    api.fireBasic(du, 0);
    if (Math.round(du.cdUntil - W.t()) !== c.cd) bad.push("스킬 끝난 뒤 공격 간격 " + Math.round(du.cdUntil - W.t()) + "ms");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "초기화 → " + Math.round(1000 / api.ULT.rmRate) + "ms 간격·" + api.ULT.rmDashRange + " 거리 " + api.ULT.rmDashMs + "ms 돌진 → 끝난 뒤 " + c.cd + "ms 간격");
  });

  run(MOVE, "블랙홀 중심을 벽 안에 찍어도 끌려간 적이 벽에 끼지 않는가", function (done) {
    var q = singleRowWall(), ty = q.y + q.h / 2 + api.BODY_R + 40;
    var W = world("testfield", [
      { id: "pr", team: "blue", char: "astrologer", x: q.x, y: ty + 150, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "knight", x: q.x + 30, y: ty }
    ]);
    var pr = W.ent("pr"), aim = Math.atan2(q.y - pr.y, q.x - pr.x);
    api.useUlt(pr, aim, hyp(q.x - pr.x, q.y - pr.y));
    var worst = null, moved = 0, sx = W.ent("foe").x, sy = W.ent("foe").y;
    W.step(3800, FRAME, function () { var f = W.ent("foe"), why = blockedAt(f.x, f.y); if (why && !worst) worst = why; });
    moved = hyp(W.ent("foe").x - sx, W.ent("foe").y - sy);
    done(worst ? "fail" : (moved < 5 ? "fail" : "pass"), worst ? worst : (moved < 5 ? "시험 준비 실패: 적이 끌려가지 않음" : Math.round(moved) + "만큼 끌려가 벽 앞에 붙음, 끼지 않음"));
  });

  run(MOVE, "블랙홀에 끌려가는 중에 창벽 넉백을 같이 받으면 벽·물에 끼지 않는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "pr", team: "blue", char: "astrologer", x: 250, y: y, gauge: api.GAUGE_MAX },
      { id: "gd", team: "blue", char: "guardian", x: 500, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "knight", x: 440, y: y }
    ]);
    api.useUlt(W.ent("pr"), 0, 200);
    W.step(700);
    api.useUlt(W.ent("gd"), Math.PI);
    var worst = null;
    W.step(3000, FRAME, function () { var f = W.ent("foe"), why = blockedAt(f.x, f.y); if (why && !worst) worst = why; });
    done(worst ? "fail" : "pass", worst ? worst : "최종 위치 (" + Math.round(W.ent("foe").x) + ", " + Math.round(W.ent("foe").y) + "), 끼지 않음");
  });

  function lancerDisplaced(push) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "ln", team: "blue", char: "lancer", x: 250, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "knight", x: 480, y: y },
      { id: "gd", team: "red", char: "guardian", x: 190, y: y, gauge: api.GAUGE_MAX },
      { id: "pr", team: "red", char: "astrologer", x: 250, y: y - 250, gauge: api.GAUGE_MAX }
    ]);
    if (push === "hole") { api.useUlt(W.ent("pr"), Math.PI / 2, 120); W.step(100); }
    var castX = W.ent("ln").x, castY = W.ent("ln").y;
    api.useUlt(W.ent("ln"), 0);
    W.step(50);
    if (push === "guardian") api.useUlt(W.ent("gd"), 0);
    W.step(api.ULT.lnWind + 100);
    var moved = Math.round(hyp(W.ent("ln").x - castX, W.ent("ln").y - castY));
    W.step(500);
    var struck = W.pushesFrom("ln", "meleeHits").filter(function (p) { return !p.v.wind && p.v.dmg; }).length;
    return { struck: struck, hurt: W.ent("foe").hp < W.ent("foe").maxHp, moved: moved, free: api.speedOf(W.ent("ln")) > 0 };
  }
  run(MOVE, "창술사 꿰뚫기: 준비 동작 없이 두면 찌르기가 나가는가 (기준 확인)", function (done) {
    var r = lancerDisplaced(null);
    done(r.struck && r.hurt ? "pass" : "fail", r.struck && r.hurt ? "찌르기가 나가 적이 맞음" : "찌르기가 나가지 않음");
  });
  run(MOVE, "창술사 꿰뚫기: 준비 중 창벽에 밀려나면 취소되는가", function (done) {
    var r = lancerDisplaced("guardian");
    done(!r.struck && !r.hurt && r.free ? "pass" : "fail", r.struck || r.hurt ? r.moved + "만큼 밀렸는데 찌르기가 나감" : !r.free ? "취소됐지만 창술사가 계속 묶여 있음" : r.moved + "만큼 밀려 취소됨, 바로 움직일 수 있음");
  });
  run(MOVE, "창술사 꿰뚫기: 준비 중 블랙홀에 끌려가면 취소되는가", function (done) {
    var r = lancerDisplaced("hole");
    if (!r.moved) { done("fail", "시험 준비 실패: 블랙홀이 창술사를 끌지 못함"); return; }
    done(!r.struck && !r.hurt ? "pass" : "fail", r.struck || r.hurt ? "끌려갔는데 찌르기가 나감" : r.moved + "만큼 끌려 취소됨");
  });

  function lancerStunnedBy(stunMs) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "ln", team: "blue", char: "lancer", x: 250, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "knight", x: 450, y: y }
    ]);
    api.useUlt(W.ent("ln"), 0);
    W.step(100);
    api.afflict(W.ent("ln"), { stunMs: stunMs });
    W.step(500);
    return W.ent("foe").hp < W.ent("foe").maxHp;
  }
  run(STUN, "창술사 꿰뚫기 준비 중에 기절하면 찌르기가 취소되는가 (기절 시간별)", function (done) {
    var sources = [["자객 처형·주술사 메테오·기사 방어태세", api.ULT.mbStunMs], ["대장장이 내려찍기", api.ULT.bsStunMs], ["창술사 꿰뚫기", api.ULT.lnStunMs]];
    var fired = sources.filter(function (s) { return lancerStunnedBy(s[1]); });
    done(fired.length ? "fail" : "pass", fired.length
      ? "기절했는데도 찌르기가 나감: " + fired.map(function (s) { return s[0] + "(" + s[1] / 1000 + "초 기절)"; }).join(", ")
      : "모든 기절에서 취소됨");
  });

  run(MISC, "부활 보호(" + api.RESPAWN_PROTECT_MS / 1000 + "초) 중에는 모든 공격·기절·둔화·넉백·끌어당김에 면역인가", function (done) {
    var y = OPEN_Y.testfield, casters = [
      { id: "mg", team: "blue", char: "mage", x: 300, y: y - 220, gauge: api.GAUGE_MAX },
      { id: "gd", team: "blue", char: "guardian", x: 520, y: y, gauge: api.GAUGE_MAX },
      { id: "bs", team: "blue", char: "blacksmith", x: 420, y: y + 250, gauge: api.GAUGE_MAX },
      { id: "th", team: "blue", char: "thrower", x: 250, y: y + 200, gauge: api.GAUGE_MAX },
      { id: "pr", team: "blue", char: "astrologer", x: 250, y: y - 150, gauge: api.GAUGE_MAX },
      { id: "hm", team: "blue", char: "hitman", x: 150, y: y, gauge: api.GAUGE_MAX },
      { id: "gb", team: "blue", char: "guardian", x: 360, y: y, slot: 3 }
    ];
    var W = world("testfield", casters.concat([{ id: "foe", team: "red", char: "warrior", x: 420, y: y }]));
    var foe = W.ent("foe"), bad = [], sx = foe.x, sy = foe.y, hm = W.ent("hm"), hmX = hm.x;
    foe.protectUntil = W.t() + 3000;
    api.useUlt(W.ent("bs"), -Math.PI / 2, 250);
    api.useUlt(W.ent("mg"), angleTo(W.ent("mg"), foe), hyp(foe.x - W.ent("mg").x, foe.y - W.ent("mg").y));
    api.useUlt(W.ent("gd"), Math.PI);
    api.useUlt(W.ent("th"), angleTo(W.ent("th"), foe), hyp(foe.x - W.ent("th").x, foe.y - W.ent("th").y));
    api.useUlt(W.ent("pr"), angleTo(W.ent("pr"), foe), hyp(foe.x - W.ent("pr").x, foe.y - W.ent("pr").y));
    api.useUlt(hm, 0);
    api.fireBasic(W.ent("gb"), 0);
    W.step(2500, FRAME, function (t) {
      if (api.stunned(foe, t) && bad.indexOf("기절") < 0) bad.push("기절");
      if (api.speedOf(foe) < api.CHARS.warrior.speed && !api.stunned(foe, t) && bad.indexOf("둔화") < 0) bad.push("둔화");
    });
    if (foe.hp < foe.maxHp) bad.push("피해 " + (foe.maxHp - foe.hp));
    if (hyp(foe.x - sx, foe.y - sy) > 1) bad.push("위치가 " + Math.round(hyp(foe.x - sx, foe.y - sy)) + " 움직임(넉백·블랙홀)");
    if (Math.abs(hm.x - hmX) > 100) bad.push("자객이 보호 중인 적에게 순간이동");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "메테오·창벽·내려찍기·독안개·블랙홀·처형·수문장 둔화 모두 면역");
  });

  run(STUN, "둔화가 겹치면 더 강한 둔화만 적용되는가 (20% 4초 + 40% 2초 동시)", function (done) {
    var W = world("testfield", [{ id: "kn", team: "red", char: "knight", x: 450, y: OPEN_Y.testfield }]);
    var E = W.ent("kn"), base = api.CHARS.knight.speed, seen = [];
    api.afflict(E, { slowMs: 4000, slowMul: 0.8 }); api.afflict(E, { slowMs: 2000, slowMul: 0.6 });
    [1000, 3000, 4200].forEach(function (at, i) {
      W.step(at - (i ? [1000, 3000][i - 1] : 0));
      seen.push(Math.round(api.speedOf(E) / base * 100));
    });
    var ok = seen[0] === 60 && seen[1] === 80 && seen[2] === 100;
    done(ok ? "pass" : "fail", "1초: " + seen[0] + "%, 3초: " + seen[1] + "%, 4.2초: " + seen[2] + "% 속도 (기대 60% → 80% → 100%)");
  });

  run(STUN, "MVP 기절·둔화 기여는 이미 걸린 효과와 겹친 만큼 빼고 쌓이는가", function (done) {
    var W = world("testfield", [{ id: "kn", team: "red", char: "knight", x: 450, y: OPEN_Y.testfield }]);
    var E = W.ent("kn"), pend = api.ccPending();
    api.afflict(E, { stunMs: 1200 }, "a"); api.afflict(E, { stunMs: 800 }, "b");
    api.afflict(E, { slowMs: 4000, slowMul: 0.8 }, "c"); api.afflict(E, { slowMs: 2000, slowMul: 0.6 }, "d");
    var a = pend.a || {}, c = pend.c || {}, d = pend.d || {}, bad = [];
    if (Math.round(a.stun) !== 1200) bad.push("첫 기절 " + a.stun + "ms (기대 1200)");
    if (pend.b) bad.push("겹친 기절에 기여가 생김 " + pend.b.stun + "ms");
    if (Math.round(c.slow) !== 4000 || Math.round(c.weight) !== 800) bad.push("20% 4초 둔화 " + c.slow + "ms·가중 " + c.weight + " (기대 4000·800)");
    if (Math.round(d.slow || 0) !== 0 || Math.round(d.weight) !== 400) bad.push("겹친 40% 2초 둔화 " + d.slow + "ms·가중 " + d.weight + " (기대 0·400)");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "기절 1.2초만, 둔화는 늘어난 강도만(가중 0.8초 + 0.4초) 기여로 셈");
  });
  run(STUN, "블랙홀에 끌려간 시간은 기절이 아니라 " + Math.round(api.ULT.agCcRate * 100) + "% 둔화로 MVP 기여에 쌓이는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "pr", team: "blue", char: "astrologer", x: 250, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "knight", x: 560, y: y }
    ]);
    var foe = W.ent("foe");
    api.useUlt(W.ent("pr"), 0, 200);
    W.step(1000 + 20);
    var left = api.ccPending().pr || {}, pulled = { stun: left.stun || 0, slow: left.slow || 0, weight: left.weight || 0 }, bad = [];
    W.log.filter(function (p) { return p.path === "hits/pr"; }).forEach(function (p) {
      pulled.stun += p.v.cs || 0; pulled.slow += p.v.ss || 0; pulled.weight += p.v.sw || 0;
    });
    if (pulled.stun) bad.push("기절 기여 " + Math.round(pulled.stun) + "ms");
    if (api.stunned(foe, W.t())) bad.push("끌려가는 적이 기절 상태");
    if (pulled.slow < 500) bad.push("둔화 " + Math.round(pulled.slow) + "ms (끌림 기여가 거의 없음)");
    if (Math.abs(pulled.weight - pulled.slow * api.ULT.agCcRate) > 5) bad.push("가중 " + Math.round(pulled.weight) + " (둔화 × " + api.ULT.agCcRate + " 기대)");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "끌린 " + Math.round(pulled.slow) + "ms → 가중 " + Math.round(pulled.weight) + ", 기절 0");
  });

  run(STUN, "기절 중에는 이동·기본 공격·궁극기를 못 쓰는가", function (done) {
    var W = world("testfield", [{ id: "kn", team: "red", char: "knight", x: 450, y: OPEN_Y.testfield, gauge: api.GAUGE_MAX }]);
    var E = W.ent("kn");
    api.afflict(E, { stunMs: 1000 });
    var speed = api.speedOf(E), cdBefore = E.cdUntil;
    api.fireBasic(E, 0); api.useUlt(E, 0);
    var bad = [];
    if (speed !== 0) bad.push("이동속도 " + speed);
    if (E.cdUntil !== cdBefore) bad.push("기본 공격이 나감");
    if (E.gauge !== api.GAUGE_MAX) bad.push("궁극기가 나감");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "이동 0, 공격·궁극기 모두 막힘");
  });

  run(STUN, "기절이 겹치면 더 긴 기절이 유지되는가 (1.2초 뒤에 0.8초)", function (done) {
    var W = world("testfield", [{ id: "kn", team: "red", char: "knight", x: 450, y: OPEN_Y.testfield }]);
    var E = W.ent("kn"), t = W.t();
    api.afflict(E, { stunMs: 1200 }); api.afflict(E, { stunMs: 800 });
    done(E.stunUntil === t + 1200 ? "pass" : "fail", "기절 끝나는 시각: +" + (E.stunUntil - t) + "ms");
  });

  run(STUN, "자객 돌진 중에 기절하면 마무리 공격이 취소되고 벽에 끼지 않는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "hm", team: "blue", char: "hitman", x: 250, y: y },
      { id: "foe", team: "red", char: "knight", x: 600, y: y }
    ]);
    api.fireBasic(W.ent("hm"), 0);
    W.step(100);
    api.afflict(W.ent("hm"), { stunMs: 1000 });
    W.step(700);
    var finish = W.pushesFrom("hm", "meleeHits").filter(function (p) { return p.v.arc; }).length, E = W.ent("hm"), why = blockedAt(E.x, E.y);
    done(finish || why || E.dash ? "fail" : "pass", finish ? "기절했는데 마무리 공격이 나감" : why ? why : E.dash ? "돌진 상태가 안 풀림" : "돌진은 끝까지 미끄러진 뒤 마무리 공격 취소");
  });

  run(STUN, "결투가 돌진 중에 기절하면 찌르기가 취소되는가", function (done) {
    var y = OPEN_Y.testfield, c = api.CHARS.duelist;
    var W = world("testfield", [
      { id: "du", team: "blue", char: "duelist", x: 200, y: y },
      { id: "foe", team: "red", char: "knight", x: 200 + c.dashRange + 60, y: y }
    ]);
    api.fireBasic(W.ent("du"), 0);
    W.step(200);
    api.afflict(W.ent("du"), { stunMs: 1000 });
    W.step(900);
    var foe = W.ent("foe"), E = W.ent("du"), why = blockedAt(E.x, E.y);
    done(foe.hp < foe.maxHp || why || E.dash ? "fail" : "pass", foe.hp < foe.maxHp ? "기절했는데 찌르기가 나감" : why ? why : E.dash ? "돌진 상태가 안 풀림" : "돌진은 끝까지 미끄러진 뒤 찌르기 취소");
  });

  run(STUN, "대장장이 내려찍기: 도약 중에 기절해도 끝까지 진행되는가 (시전 동작 없음 → 기절 무시)", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "bs", team: "blue", char: "blacksmith", x: 250, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "knight", x: 500, y: y }
    ]);
    api.useUlt(W.ent("bs"), 0, 250);
    W.step(200);
    api.afflict(W.ent("bs"), { stunMs: 1000 });
    W.step(800);
    var foe = W.ent("foe"), landed = foe.hp < foe.maxHp;
    done(landed ? "pass" : "fail", landed ? "기절해도 착지 피해·기절이 들어감" : "기절하면 착지 공격이 취소됨");
  });
  run(MOVE, "대장장이 내려찍기: 최소 거리는 " + api.ULT.bsLeapMinMs / 1000 + "초, 최대 거리는 " + api.ULT.bsLeapMaxMs / 1000 + "초 뒤에 착지하는가", function (done) {
    var y = OPEN_Y.testfield, landedAfter = [];
    [api.ULT.bsMin, api.ULT.bsCast].forEach(function (reach) {
      var W = world("testfield", [{ id: "bs", team: "blue", char: "blacksmith", x: 250, y: y, gauge: api.GAUGE_MAX }]);
      var bs = W.ent("bs"), t0 = W.t(), landAt = null;
      api.useUlt(bs, 0, reach);
      W.step(api.ULT.bsLeapMaxMs + 300, FRAME, function (t) { if (landAt == null && !bs.leap) landAt = t; });
      landedAfter.push(landAt == null ? null : landAt - t0);
    });
    var ok = landedAfter.every(function (ms, i) { var want = i ? api.ULT.bsLeapMaxMs : api.ULT.bsLeapMinMs; return ms != null && Math.abs(ms - want) <= FRAME * 2; });
    done(ok ? "pass" : "fail", "최소 거리 " + landedAfter[0] + "ms, 최대 거리 " + landedAfter[1] + "ms 뒤 착지");
  });

  run(STUN, "대장장이 기본 공격: 멈춰 서서 " + api.CHARS.blacksmith.windup + "ms 뒤 타격해 " + api.CHARS.blacksmith.fx.stunMs + "ms 기절시키고, 그 전에 기절하면 취소되는가", function (done) {
    var y = OPEN_Y.testfield, c = api.CHARS.blacksmith, bad = [];
    function duel() {
      return world("testfield", [
        { id: "bs", team: "blue", char: "blacksmith", x: 250, y: y },
        { id: "foe", team: "red", char: "guardian", x: 250 + c.range - 10, y: y + c.width / 2 - 10 }
      ]);
    }
    var W = duel(), bs = W.ent("bs"), foe = W.ent("foe");
    api.fireBasic(bs, 0);
    if (api.speedOf(bs) !== 0) bad.push("준비 중에 움직일 수 있음");
    W.step(c.windup - 50);
    if (foe.hp < foe.maxHp) bad.push("준비 시간 전에 피해가 들어감");
    W.step(100);
    if (foe.maxHp - foe.hp !== c.dmg) bad.push("타격 피해 " + (foe.maxHp - foe.hp) + " (기대 " + c.dmg + ")");
    if (!api.stunned(foe, W.t())) bad.push("맞은 적이 기절하지 않음");
    W.step(c.fx.stunMs);
    if (api.stunned(foe, W.t())) bad.push("기절이 " + c.fx.stunMs + "ms 넘게 이어짐");
    if (api.speedOf(bs) === 0) bad.push("타격 뒤에도 멈춰 있음");
    W = duel(); bs = W.ent("bs"); foe = W.ent("foe");
    api.fireBasic(bs, 0);
    W.step(100);
    api.afflict(bs, { stunMs: 500 });
    W.step(400);
    if (foe.hp < foe.maxHp) bad.push("기절했는데 타격이 나감");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "준비 중 정지, 범위 끝(" + (c.range - 10) + ", 옆 " + (c.width / 2 - 10) + ")의 적에게 " + c.windup + "ms 뒤 " + c.dmg + " 피해·기절, 준비 중 기절 시 취소");
  });
  run(MOVE, "위치 지정 공격·스킬: 끌어서 바로 앞(거리 10)을 조준하면 그 자리에 떨어지고, 조준 화면 최소 거리도 0인가", function (done) {
    var y = OPEN_Y.testfield, NEAR = 10, bad = [], seen = [];
    [["mage", "ult", function (T, E) { return T.skillSpot(E, 0, NEAR); }],
     ["thrower", "basic", function (T, E) { return T.potionSpot(E, 0, NEAR, false); }],
     ["thrower", "ult", function (T, E) { return T.potionSpot(E, 0, NEAR, true); }],
     ["blacksmith", "ult", function (T, E) { return T.skillSpot(E, 0, NEAR); }],
     ["engineer", "ult", function (T, E) { return T.skillSpot(E, 0, NEAR); }],
     ["druid", "ult", null],
     ["astrologer", "ult", function (T, E) { return T.skillSpot(E, 0, NEAR); }],
     ["astrologer", "basic", function (T, E) { return T.starSpot(E, 0, NEAR); }],
     ["giant", "ult", function (T, E) { return T.skillSpot(E, 0, NEAR); }],
     ["arca", "ult", function (T, E) { return T.skillSpot(E, 0, NEAR); }]].forEach(function (row) {
      var W = world("testfield", [{ id: "a", team: "blue", char: row[0], x: 250, y: y, gauge: api.GAUGE_MAX }]), E = W.ent("a"), T = E.type;
      var low = T.aimRange(row[1])[0];
      if (low !== 0) bad.push(row[0] + " " + row[1] + " 조준 화면 최소 " + low);
      if (!row[2]) { seen.push(row[0]); return; }
      var spot = row[2](T, E), gap = Math.hypot(spot.x - E.x, spot.y - E.y);
      if (Math.abs(gap - NEAR) > 0.5) bad.push(row[0] + " " + row[1] + " → " + Math.round(gap));
      else seen.push(row[0] + "(" + row[1] + ")");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "거리 " + NEAR + " 조준 그대로: " + seen.join(" · "));
  });
  run(MOVE, "위치 지정 공격·스킬 눌러 쓰기: 사거리 안 적이 없으면 바라보는 방향 사거리 끝에 떨어지고, 사거리 안 적이 있으면 그 적 자리(뛰어드는 스킬은 몸에 밀려 몸 반지름 안)에 떨어지는가", function (done) {
    var bad = [], seen = [], FX = 450, FY = 300;
    [["mage", "ult", function (T, E, a) { return T.skillSpot(E, a); }],
     ["thrower", "basic", function (T, E, a) { return T.potionSpot(E, a, undefined, false); }],
     ["thrower", "ult", function (T, E, a) { return T.potionSpot(E, a, undefined, true); }],
     ["blacksmith", "ult", function (T, E, a) { return T.skillSpot(E, a); }],
     ["astrologer", "ult", function (T, E, a) { return T.skillSpot(E, a); }],
     ["astrologer", "basic", function (T, E, a) { return T.starSpot(E, a); }],
     ["giant", "ult", function (T, E, a) { return T.skillSpot(E, a); }],
     ["arca", "ult", function (T, E, a) { return T.skillSpot(E, a); }]].forEach(function (row) {
      var W = world("testfield", [{ id: "a", team: "blue", char: row[0], x: FX, y: FY, gauge: api.GAUGE_MAX }, { id: "far", team: "red", char: "warrior", x: 840, y: 1290 }]), E = W.ent("a"), T = E.type, maxR = T.aimRange(row[1])[1];
      var spot = row[2](T, E, Math.PI / 2), gap = Math.hypot(spot.x - E.x, spot.y - E.y);
      if (Math.abs(gap - maxR) > 1 || Math.abs(spot.x - E.x) > 1) { bad.push(row[0] + " " + row[1] + " 적 없음 → " + Math.round(gap) + " (사거리 " + maxR + ")"); return; }
      var W2 = world("testfield", [{ id: "a", team: "blue", char: row[0], x: FX, y: FY, gauge: api.GAUGE_MAX }, { id: "near", team: "red", char: "warrior", x: FX + 120, y: FY + 60 }]), E2 = W2.ent("a"), N = W2.ent("near");
      var hit = row[2](E2.type, E2, 0);
      if (Math.hypot(hit.x - N.x, hit.y - N.y) > api.BODY_R) { bad.push(row[0] + " " + row[1] + " 사거리 안 적에서 " + Math.round(Math.hypot(hit.x - N.x, hit.y - N.y)) + " 벗어남"); return; }
      seen.push(row[0] + "(" + row[1] + ") " + maxR);
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "적 없음 → 사거리 끝, 적 있음 → 그 자리: " + seen.join(" · "));
  });
  run(MOVE, "투척병 물약: 가까이 던질수록 빨리 떨어지는가 (최소 사거리 " + api.ULT.plFlightMin + "ms ~ 최대 사거리 " + api.ULT.plFlight + "ms)", function (done) {
    var c = api.CHARS.thrower, near = api.potionFlightMs(c.minRange), mid = api.potionFlightMs((c.minRange + c.range) / 2), far = api.potionFlightMs(c.range);
    var ok = near === api.ULT.plFlightMin && far === api.ULT.plFlight && mid > near && mid < far;
    done(ok ? "pass" : "fail", "거리 " + c.minRange + " → " + near + "ms, 중간 → " + mid + "ms, 거리 " + c.range + " → " + far + "ms");
  });

  run(STUN, "주술사 메테오: 가운데 " + api.ULT.mbDmg + "·" + api.ULT.mbStunMs / 1000 + "초 ~ 끝 " + api.ULT.mbDmgMin + "·" + api.ULT.mbStunMin / 1000 + "초로 " + api.ULT.mbSteps + "단계로 줄고, 시전 뒤 기절해도 " + api.ULT.mbDelay / 1000 + "초 뒤 떨어지는가", function (done) {
    var y = OPEN_Y.testfield, U = api.ULT, reach = U.mbR + api.BODY_R, bad = [], tiers = [];
    for (var i = 0; i < U.mbSteps; i++) { var h = api.meteorHitAt(reach * (i + 0.5) / U.mbSteps, U.mbR); tiers.push(h.dmg + "/" + h.stunMs / 1000); }
    var want = [];
    for (var j = 0; j < U.mbSteps; j++) want.push(Math.round(U.mbDmg - (U.mbDmg - U.mbDmgMin) * j / (U.mbSteps - 1)) + "/" + Math.round(U.mbStunMs - (U.mbStunMs - U.mbStunMin) * j / (U.mbSteps - 1)) / 1000);
    if (tiers.join() !== want.join()) bad.push("단계 " + tiers.join(" · ") + " (기대 " + want.join(" · ") + ")");
    var W = world("testfield", [
      { id: "mg", team: "blue", char: "mage", x: 250, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "guardian", x: 450, y: y }
    ]);
    var foe = W.ent("foe");
    api.useUlt(W.ent("mg"), 0, 200);
    W.step(100);
    api.afflict(W.ent("mg"), { stunMs: 2000 });
    W.step(U.mbDelay - 200);
    if (foe.hp < foe.maxHp) bad.push(U.mbDelay + "ms 전에 떨어짐");
    W.step(200);
    if (foe.maxHp - foe.hp !== U.mbDmg) bad.push("가운데 피해 " + (foe.maxHp - foe.hp) + " (시전자 기절 뒤 취소됐거나 단계 오류)");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "단계 " + tiers.join(" · ") + ", 시전자가 기절해도 " + U.mbDelay + "ms 뒤 가운데 " + U.mbDmg + " 피해");
  });

  run(STUN, "기사 방어태세: 기절해 있어도 끝날 때 주변 기절이 발동하는가 (시전 동작 없음)", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "kn", team: "blue", char: "knight", x: 250, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "warrior", x: 320, y: y }
    ]);
    api.useUlt(W.ent("kn"), 0);
    W.step(api.ULT.tkDur - 300);
    api.afflict(W.ent("kn"), { stunMs: 1000 });
    var foeStunned = false;
    W.step(600, FRAME, function (t) { if (api.stunned(W.ent("foe"), t)) foeStunned = true; });
    done(foeStunned ? "pass" : "fail", foeStunned ? "기사가 기절한 상태에서도 마무리 기절이 발동함" : "기사가 기절해 있으면 마무리 기절이 취소됨");
  });

  run(STUN, "궁수 난사: 연사 중에는 기본 공격이 안 나가고, 연사가 끝나면 다시 쏘는가", function (done) {
    var y = OPEN_Y.testfield, bad = [];
    var W = world("testfield", [
      { id: "rg", team: "blue", char: "ranger", x: 250, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "knight", x: 450, y: y }
    ]);
    var rg = W.ent("rg");
    api.useUlt(rg, 0);
    W.step(api.ULT.mkGap);
    var cdBefore = rg.cdUntil;
    api.fireBasic(rg, 0);
    if (rg.cdUntil !== cdBefore || rg.volley) bad.push("연사 중 기본 공격이 나감");
    W.step(api.ULT.mkCount * api.ULT.mkGap + 300);
    if (rg.burst) bad.push("연사가 끝나지 않음");
    api.fireBasic(rg, 0);
    if (rg.cdUntil <= W.t()) bad.push("연사 뒤 기본 공격이 안 나감");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "연사 중 막힘, 끝난 뒤 발사");
  });
  run(STUN, "궁수 난사: 기절하는 순간 남은 화살이 멈추는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "rg", team: "blue", char: "ranger", x: 250, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "knight", x: 450, y: y }
    ]);
    var stunAt = 120, firedBefore = Math.floor(stunAt / api.ULT.mkGap) + 1;
    api.useUlt(W.ent("rg"), 0);
    W.step(stunAt);
    api.afflict(W.ent("rg"), { stunMs: 1000 });
    W.step(1000);
    var hits = Math.round((W.ent("foe").maxHp - W.ent("foe").hp) / (api.ULT.mkDmg - api.CHARS.knight.armor));
    done(hits <= firedBefore ? "pass" : "fail", "기절 전에 쏜 " + firedBefore + "발 중 " + hits + "발 적중" + (hits > firedBefore ? " — 기절 뒤에도 " + (hits - firedBefore) + "발 더 나감" : ", 기절 뒤로는 안 나감"));
  });

  run(GAUGE, "광전사 광폭화 중에는 공격해도 게이지가 오르지 않는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "wr", team: "blue", char: "warrior", x: 250, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "knight", x: 330, y: y }
    ]);
    var wr = W.ent("wr");
    api.useUlt(wr, 0);
    api.fireBasic(wr, 0);
    W.step(300);
    if (W.ent("foe").hp === W.ent("foe").maxHp) { done("fail", "시험 준비 실패: 공격이 맞지 않음"); return; }
    done(wr.gauge === 0 ? "pass" : "fail", "광폭화 중 적중 후 게이지 " + wr.gauge);
  });

  run(GAUGE, "궁수 난사 10발을 모두 맞히면 게이지가 가득 돌아오는가 (의도된 규칙)", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "rg", team: "blue", char: "ranger", x: 250, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "knight", x: 450, y: y }
    ]);
    W.ent("foe").maxHp = W.ent("foe").hp = 1000;
    api.useUlt(W.ent("rg"), 0);
    W.step(api.ULT.mkCount * api.ULT.mkGap + 500);
    var g = W.ent("rg").gauge, hits = Math.round((W.ent("foe").maxHp - W.ent("foe").hp) / (api.ULT.mkDmg - api.CHARS.knight.armor));
    done(g === api.GAUGE_MAX && hits === api.ULT.mkCount ? "pass" : "fail", hits + "발 적중 → 게이지 " + g + "/" + api.GAUGE_MAX);
  });

  run(GAUGE, "투척병 독병: 1틱 적중마다 게이지 +1인가 (적 3명, 3틱)", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "th", team: "blue", char: "thrower", x: 250, y: y },
      { id: "a", team: "red", char: "knight", x: 450, y: y },
      { id: "b", team: "red", char: "knight", x: 450, y: y - 35 },
      { id: "c", team: "red", char: "knight", x: 450, y: y + 35 }
    ]);
    api.fireBasic(W.ent("th"), 0, 200);
    W.step(4000);
    var g = W.ent("th").gauge, ticks = Math.round((W.ent("a").maxHp - W.ent("a").hp) / api.CHARS.thrower.dmg);
    done(g === ticks ? "pass" : "fail", ticks + "틱 적중 → 게이지 +" + g + " (여러 명이 같은 틱에 맞아도 +1)");
  });

  run(GAUGE, "빙결 피해가 붙은 공격에 맞아도 전사의 피격 게이지는 +1 만 오르는가", function (done) {
    var W = world("testfield", [
      { id: "fr", team: "red", char: "frost", x: 450, y: OPEN_Y.testfield },
      { id: "kn", team: "blue", char: "knight", x: 250, y: OPEN_Y.testfield }
    ]);
    var kn = W.ent("kn");
    kn.hp = kn.maxHp = 1e9;
    kn.gauge = 0;
    api.damage(kn, 10, "fr", true, null, { extraHit: api.fixedHit(60) });
    var plain = W.ent("kn").gauge;
    kn.gauge = 0;
    api.damage(kn, 10, "fr", true, null, null);
    var base = kn.gauge;
    done(plain === base && base === 1 ? "pass" : "fail", "빙결 피해 포함 +" + plain + " · 일반 피격 +" + base);
  });

  run(GAUGE, "피해가 0 으로 깎인 맞음(기사 방어력·보호막)에는 피격 게이지가 오르지 않고, 피해가 들어간 맞음은 +1 인가", function (done) {
    var W = world("testfield", [
      { id: "fr", team: "red", char: "frost", x: 450, y: OPEN_Y.testfield },
      { id: "kn", team: "blue", char: "knight", x: 250, y: OPEN_Y.testfield }
    ]);
    var kn = W.ent("kn"), bad = [];
    kn.hp = kn.maxHp = 1e9;
    kn.gauge = 0;
    api.damage(kn, api.CHARS.knight.armor, "fr", true, null, null);
    if (kn.gauge !== 0) bad.push("방어력에 다 깎인 맞음에 +" + kn.gauge);
    api.damage(kn, api.CHARS.knight.armor + 5, "fr", true, null, null);
    if (kn.gauge !== 1) bad.push("피해가 들어간 맞음 +" + kn.gauge + " (기대 1)");
    kn.gauge = 0; kn.shield = true;
    api.damage(kn, 30, "fr", true, null, null);
    if (kn.gauge !== 0 || kn.shield) bad.push("보호막에 막힌 맞음 게이지 " + kn.gauge + "·보호막 " + kn.shield);
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "방어력·보호막으로 피해 0 → 게이지 그대로, 피해가 들어가면 +1");
  });

  run(GAUGE, "1초마다 들어가는 지속 피해(화상·중독·독병·독안개·눈보라·요한계시록·골렘 폭풍)로는 전사의 피격 게이지가 오르지 않고, 직접 맞으면 +1 인가", function (done) {
    var y = OPEN_Y.testfield, bad = [], seen = [];
    function sustained(name, attacker, distance, start) {
      var W = world("testfield", [
        { id: "at", team: "red", char: attacker, x: 250, y: y, gauge: api.GAUGE_MAX },
        { id: "wa", team: "blue", char: "warrior", x: 250 + distance, y: y }
      ]), wa = W.ent("wa");
      wa.hp = wa.maxHp = 5000; wa.gauge = 0;
      start(W, W.ent("at"), wa);
      W.step(4500);
      var lost = wa.maxHp - wa.hp;
      if (!lost) bad.push(name + " 피해가 안 들어감");
      if (wa.gauge !== 0) bad.push(name + " 게이지 +" + wa.gauge);
      seen.push(name + " " + lost);
      api.damage(wa, 10, "at", true, null, null);
      if (wa.gauge !== 1) bad.push(name + " 뒤 직접 피격 게이지 " + wa.gauge);
    }
    sustained("화상", "mage", 600, function (W, at, wa) { wa.burnUntil = W.t() + 4000; wa.burnNext = W.t() + 1; wa.burnOwner = "at"; });
    sustained("중독", "thrower", 600, function (W, at, wa) { wa.poisonUntil = W.t() + 4000; wa.poisonNext = W.t() + 1; wa.poisonOwner = "at"; });
    sustained("독병", "thrower", 200, function (W, at) { api.fireBasic(at, 0, 200); });
    sustained("독안개", "thrower", 200, function (W, at) { api.useUlt(at, 0, 200); });
    sustained("눈보라", "frost", 60, function (W, at) { api.useUlt(at, 0); });
    sustained("요한계시록", "cleric", 60, function (W, at) { api.useUlt(at, 0); });
    sustained("골렘 폭풍", "giant", 60, function (W, at) { api.useUlt(at, 0); });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "피해 " + seen.join("·") + " → 게이지 0, 직접 맞으면 +1");
  });

  run(GAUGE, "게이지가 0~" + api.GAUGE_MAX + " 범위를 벗어나지 않는가 (피격 200번)", function (done) {
    var W = world("testfield", [
      { id: "kn", team: "red", char: "knight", x: 450, y: OPEN_Y.testfield },
      { id: "wr", team: "blue", char: "warrior", x: 250, y: OPEN_Y.testfield }
    ]);
    var kn = W.ent("kn"), wr = W.ent("wr"), bad = 0;
    kn.hp = kn.maxHp = 1e9;
    for (var i = 0; i < 200; i++) {
      api.damage(kn, 1, "wr", 1000 + i, null, null);
      if (kn.gauge < 0 || kn.gauge > api.GAUGE_MAX || wr.gauge < 0 || wr.gauge > api.GAUGE_MAX) bad++;
    }
    done(bad ? "fail" : "pass", "맞은 쪽 게이지 " + kn.gauge + ", 때린 쪽 게이지 " + wr.gauge + (bad ? ", 범위 이탈 " + bad + "번" : ""));
  });

  run(MISC, "기절 중에 죽으면 기절이 풀리고, 부활하면 이동기·넉백 상태가 모두 초기화되는가", function (done) {
    var W = world("testfield", [
      { id: "kn", team: "red", char: "knight", x: 450, y: OPEN_Y.testfield },
      { id: "mg", team: "blue", char: "mage", x: 250, y: OPEN_Y.testfield }
    ]);
    var E = W.ent("kn"), bad = [];
    api.afflict(E, { stunMs: 1000, slowMs: 1000, slowMul: 0.6 });
    E.shove = { ux: 1, uy: 0, dist: 150, at: W.t(), done: 0 };
    api.damage(E, 9999, "mg", false, null, null);
    if (E.alive) bad.push("죽지 않음");
    if (E.stunUntil) bad.push("죽은 뒤에도 기절 남음");
    E.leap = { sx: 0, sy: 0, tx: 0, ty: 0, at: W.t() };
    W.step(api.RESPAWN_MS + 100);
    if (!E.alive) bad.push("부활하지 않음");
    if (E.shove || E.leap || E.dash) bad.push("부활 후 이동 상태 남음");
    if (E.hp !== E.maxHp) bad.push("부활 체력 " + E.hp);
    if (!(E.protectUntil > W.t())) bad.push("부활 보호 없음");
    W.step(api.RESPAWN_PROTECT_MS);
    if (E.protectUntil > W.t()) bad.push("부활 보호가 " + api.RESPAWN_PROTECT_MS + "ms 넘게 이어짐");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "기절·둔화 해제, 부활 시 체력·상태 초기화, 보호 " + api.RESPAWN_PROTECT_MS / 1000 + "초");
  });

  var PASSIVE = "궁수·저격수·네크로 패시브";
  run(PASSIVE, "궁수: 기본 공격 적중마다 이동속도 +" + api.shownSpeed(api.CHARS.ranger.haste.add) + ", 최대 +" + api.shownSpeed(api.CHARS.ranger.haste.max) + "(표시 속도), " + api.CHARS.ranger.haste.ms + "ms 뒤 사라지는가", function (done) {
    var y = OPEN_Y.testfield, h = api.CHARS.ranger.haste, base = api.CHARS.ranger.speed;
    var W = world("testfield", [
      { id: "rg", team: "blue", char: "ranger", x: 250, y: y },
      { id: "foe", team: "red", char: "knight", x: 450, y: y }
    ]);
    var rg = W.ent("rg"), foe = W.ent("foe"), got = [];
    function volley() { rg.cdUntil = 0; api.fireBasic(rg, angleTo(rg, foe)); W.step(450); got.push(api.speedOf(rg) - base); }
    volley();
    if (foe.hp === foe.maxHp) { done("fail", "시험 준비 실패: 화살이 맞지 않음"); return; }
    volley(); volley();
    W.step(h.ms - 1000);
    volley();
    W.step(h.ms - 1000);
    got.push(api.speedOf(rg) - base);
    W.step(1200);
    got.push(api.speedOf(rg) - base);
    function near(a, b) { return Math.abs(a - b) < 1e-6; }
    var ok = near(got[0], 2 * h.add) && near(got[1], Math.min(h.max, 4 * h.add)) && near(got[2], h.max) && near(got[3], h.max) && near(got[4], h.max) && near(got[5], 0);
    done(ok ? "pass" : "fail", "이동속도 증가(표시) " + got.map(function (v) { return "+" + api.shownSpeed(v); }).join(" → ") + " (기대: +" + api.shownSpeed(2 * h.add) + " → +" + api.shownSpeed(h.max) + " ×4 → +0, 적중마다 지속시간 초기화)");
  });
  run(PASSIVE, "저격수: 내 화면 발밑 반투명 원 반지름이 추가 피해 거리 " + api.CHARS.sniper.farDist + " 와 같은가", function (done) {
    var W = world("testfield", [{ id: "sn", team: "blue", char: "sniper", x: 100, y: OPEN_Y.testfield }]), sn = W.ent("sn");
    var r = api.CHAR_TYPES.of("sniper").rangeRingOf(sn, W.t());
    done(r === api.CHARS.sniper.farDist ? "pass" : "fail", "원 반지름 " + r + " (기대 " + api.CHARS.sniper.farDist + ")");
  });
  run(PASSIVE, "저격수: " + api.CHARS.sniper.farDist + "보다 먼 적에게만 피해 +" + Math.round(api.CHARS.sniper.farBonus * 100) + "%인가", function (done) {
    var y = OPEN_Y.testfield, c = api.CHARS.sniper;
    function shotAt(dist) {
      var W = world("testfield", [
        { id: "sn", team: "blue", char: "sniper", x: 100, y: y },
        { id: "foe", team: "red", char: "guardian", x: 100 + dist, y: y }
      ]);
      var sn = W.ent("sn"), foe = W.ent("foe");
      api.fireBasic(sn, 0);
      W.step(700);
      return foe.maxHp - foe.hp;
    }
    var near = shotAt(300), far = shotAt(600);
    if (!near || !far) { done("fail", "시험 준비 실패: 화살이 맞지 않음 (가까이 " + near + ", 멀리 " + far + ")"); return; }
    var ok = near === c.dmg && far === Math.round(c.dmg * (1 + c.farBonus));
    done(ok ? "pass" : "fail", "거리 300 → " + near + ", 거리 600 → " + far + " (기대: " + c.dmg + " / " + Math.round(c.dmg * (1 + c.farBonus)) + ")");
  });
  run(PASSIVE, "네크로: 체력이 낮아져도 은신하거나 체력이 멈추지 않는가", function (done) {
    var y = OPEN_Y.testfield, bad = [];
    var W = world("testfield", [
      { id: "nc", team: "blue", char: "necro", x: 250, y: y },
      { id: "foe", team: "red", char: "knight", x: 700, y: y }
    ]);
    var nc = W.ent("nc"), foe = W.ent("foe");
    api.damage(nc, 90, "foe", true, null, null);
    if (nc.hp !== api.CHARS.necro.hp - 90) bad.push(api.CHARS.necro.hp + "에서 90 피해 → 체력 " + nc.hp);
    if (api.hiddenFrom(nc, W.t()) || !api.visibleTo(nc, foe, W.t())) bad.push("은신함");
    api.damage(nc, 40, "foe", true, null, null);
    if (nc.alive) bad.push("치명타에도 살아남음");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "90 피해 → 체력 " + (api.CHARS.necro.hp - 90) + "·은신 없음, 다음 치명타에 쓰러짐");
  });
  run(PASSIVE, "네크로 해골: 해골이 받은 피해의 3분의 1만 네크로의 막은 피해에 쌓이는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [{ id: "nc", team: "blue", char: "necro", x: 250, y: y }, { id: "foe", team: "red", char: "knight", x: 900, y: y }]), nc = W.ent("nc");
    W.step(api.ULT.smRiseMs + 100);
    var m = (nc.minions || []).filter(function (s) { return s.alive; })[0];
    if (!m) { done("fail", "시험 준비 실패: 해골 없음"); return; }
    var before = nc.blocked || 0, hp = m.hp;
    api.damage(m, 30, "foe", true, null, null);
    var lost = hp - m.hp, got = (nc.blocked || 0) - before;
    done(lost === 30 && Math.abs(got - 10) < 1e-6 ? "pass" : "fail", "해골 체력 " + lost + " 줄고 막은 피해 +" + got + " (기대 10)");
  });
  run(PASSIVE, "네크로 해골: 기본 공격이 붙어 선 두 적 중 노린 한 명에게만 들어가고 호 표시가 없는가", function (done) {
    var y = OPEN_Y.testfield, bad = [];
    var W = world("testfield", [
      { id: "nc", team: "blue", char: "necro", x: 100, y: y },
      { id: "fa", team: "red", char: "knight", x: 330, y: y },
      { id: "fb", team: "red", char: "knight", x: 330, y: y + 34 }
    ]);
    var nc = W.ent("nc"), foes = [W.ent("fa"), W.ent("fb")];
    W.step(api.ULT.smRiseMs + 100);
    foes.forEach(function (f) { f.maxHp = 100000; f.hp = 100000; f.cdUntil = Infinity; f.speed = function () { return 0; }; });
    nc.cdUntil = Infinity;
    var from = W.t();
    W.step(3000);
    var swings = W.log.filter(function (p) { return p.path === "meleeHits" && p.v.m && p.v.owner === "nc" && p.v.createdAt >= from; });
    if (!swings.length) { done("fail", "시험 준비 실패: 해골이 공격하지 않음"); return; }
    if (swings.some(function (p) { return p.v.arc || !p.v.tgt; })) bad.push("호 범위로 공격함");
    if (swings.some(function (p) { return !api.hasOwnBlast(p.v); })) bad.push("호 표시가 그려짐");
    foes.forEach(function (f) {
      var aimed = swings.filter(function (p) { return p.v.tgt === f.id; }).length, lost = 100000 - f.hp;
      if (lost > aimed * api.ULT.smDmg) bad.push(f.id + " 노린 " + aimed + "번·잃은 체력 " + lost);
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "공격 " + swings.length + "번, 모두 노린 적에게만 " + api.ULT.smDmg + "씩");
  });
  run(PASSIVE, "네크로 해골: 공격할 대상이 없으면 네크로에게 다가오는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [{ id: "nc", team: "blue", char: "necro", x: 250, y: y, gauge: api.GAUGE_MAX }]);
    var nc = W.ent("nc");
    api.useUlt(nc, 0);
    W.step(api.ULT.smRiseMs + 100);
    if (!nc.minions || !nc.minions.length) { done("fail", "시험 준비 실패: 해골이 소환되지 않음"); return; }
    nc.x = 600;
    function far() { return Math.max.apply(null, nc.minions.map(function (m) { return hyp(m.x - nc.x, m.y - nc.y); })); }
    var before = far();
    W.step(2500);
    var after = far();
    done(after < before - 100 && after < api.ULT.smFollow + 40 ? "pass" : "fail", "가장 먼 해골과의 거리 " + Math.round(before) + " → " + Math.round(after));
  });

  run(PASSIVE, "네크로 해골: 경기 시작부터 " + api.ULT.smCount + "마리(체력 " + api.ULT.smHp + ")가 있고, 유지 시간 없이 계속 남는가", function (done) {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "nc", team: "blue", char: "necro", x: 250, y: y }]), nc = W.ent("nc"), bad = [];
    W.step(api.ULT.smRiseMs + 100);
    var list = nc.minions || [];
    if (list.length !== api.ULT.smCount) bad.push("시작 해골 " + list.length + "마리");
    if (list.some(function (m) { return m.hp !== api.ULT.smHp || m.maxHp !== api.ULT.smHp; })) bad.push("해골 체력 " + list.map(function (m) { return m.hp; }).join());
    if (nc.gauge !== 0) bad.push("시작 해골이 게이지를 씀 " + nc.gauge);
    W.step(20000);
    if ((nc.minions || []).filter(function (m) { return m.alive; }).length !== api.ULT.smCount) bad.push("20초 뒤 해골 " + (nc.minions || []).length + "마리");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "시작 " + api.ULT.smCount + "마리, 20초 뒤에도 그대로");
  });

  run(PASSIVE, "네크로 스킬: 쓰러진 해골을 채워 " + api.ULT.smCount + "마리로 만들고 살아 있는 해골 체력을 채우며, " + api.secs(api.ULT.smFrenzyMs) + "간 해골 공격 간격이 빨라지는가", function (done) {
    var y = OPEN_Y.testfield, bad = [];
    var W = world("testfield", [{ id: "nc", team: "blue", char: "necro", x: 250, y: y }, { id: "wr", team: "red", char: "guardian", x: 420, y: y }]), nc = W.ent("nc"), wr = W.ent("wr");
    W.step(api.ULT.smRiseMs + 100);
    var list = nc.minions;
    list[0].alive = false; list[0].hp = 0; list[0].diedAt = W.t(); list[1].hp = 10;
    W.step(api.ULT.smCorpseMs + 100);
    nc.gauge = api.GAUGE_MAX; api.useUlt(nc, 0);
    var alive = nc.minions.filter(function (m) { return m.alive; });
    if (alive.length !== api.ULT.smCount) bad.push("스킬 뒤 해골 " + alive.length + "마리");
    if (alive.some(function (m) { return m.hp !== m.maxHp; })) bad.push("체력이 차지 않음 " + alive.map(function (m) { return m.hp; }).join());
    wr.hp = 100000; wr.maxHp = 100000; wr.cdUntil = Infinity;
    nc.minions.forEach(function (m) { m.x = 380; m.y = y; m.cdUntil = 0; });
    var from = W.t();
    W.step(api.ULT.smFrenzyMs - 100);
    if (nc.gauge !== 0) bad.push("스킬 중 게이지가 참 " + nc.gauge);
    W.step(2600);
    if (!(nc.gauge > 0)) bad.push("스킬이 끝난 뒤 게이지가 안 참");
    var swings = W.log.filter(function (p) { return p.path === "meleeHits" && p.v.m && p.v.owner === "nc" && p.v.createdAt >= from; });
    function gapsOf(lo, hi) {
      var byMi = {}, gaps = [];
      swings.forEach(function (p) { if (p.v.createdAt >= lo && p.v.createdAt < hi) (byMi[p.v.mi] = byMi[p.v.mi] || []).push(p.v.createdAt); });
      Object.keys(byMi).forEach(function (k) { for (var i = 1; i < byMi[k].length; i++) gaps.push(byMi[k][i] - byMi[k][i - 1]); });
      return gaps.length ? Math.min.apply(null, gaps) : 0;
    }
    var fast = gapsOf(from, from + api.ULT.smFrenzyMs), slow = gapsOf(from + api.ULT.smFrenzyMs + 200, Infinity), want = api.ULT.smCd / (1 + api.ULT.smFrenzyRate);
    if (!fast || Math.abs(fast - want) > 40) bad.push("스킬 중 공격 간격 " + Math.round(fast) + " (기대 " + Math.round(want) + ")");
    if (!slow || Math.abs(slow - api.ULT.smCd) > 40) bad.push("끝난 뒤 공격 간격 " + Math.round(slow) + " (기대 " + api.ULT.smCd + ")");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "해골 " + api.ULT.smCount + "마리·체력 가득, 공격 간격 " + Math.round(fast) + " → " + Math.round(slow));
  });

  run(PASSIVE, "네크로 해골: 한 자리에 몰려도 서로 겹치지 않게 벌어지고, 공격 대상을 둘러싸는가", function (done) {
    var y = OPEN_Y.testfield, bad = [];
    var W = world("testfield", [{ id: "nc", team: "blue", char: "necro", x: 100, y: y }, { id: "foe", team: "red", char: "guardian", x: 320, y: y }]), nc = W.ent("nc"), foe = W.ent("foe");
    W.step(api.ULT.smRiseMs + 100);
    foe.maxHp = 100000; foe.hp = 100000; foe.cdUntil = Infinity;
    nc.minions.forEach(function (m) { m.x = 220; m.y = y; m.cdUntil = Infinity; });
    W.step(2500);
    var list = nc.minions, gap = Infinity, angles = [];
    for (var i = 0; i < list.length; i++) {
      angles.push(Math.atan2(list[i].y - foe.y, list[i].x - foe.x));
      for (var j = i + 1; j < list.length; j++) gap = Math.min(gap, hyp(list[i].x - list[j].x, list[i].y - list[j].y));
    }
    if (gap < 30) bad.push("해골끼리 가장 가까운 거리 " + Math.round(gap));
    angles.sort(function (a, b) { return a - b; });
    var widest = 0;
    angles.forEach(function (a, i) { var next = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2; widest = Math.max(widest, next - a); });
    if (widest > Math.PI * 1.1) bad.push("한쪽에 몰림(가장 큰 빈 각 " + Math.round(widest * 180 / Math.PI) + "°)");
    if (list.some(function (m) { return hyp(m.x - foe.x, m.y - foe.y) > api.ULT.smRange + 30; })) bad.push("대상에서 먼 해골이 있음");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "해골 간격 " + Math.round(gap) + " 이상, 빈 각 " + Math.round(widest * 180 / Math.PI) + "°");
  });

  run(PASSIVE, "네크로 표식: 기본 공격에 맞은 적에게 해골이 뛰어들고, 네크로에서 " + api.ULT.smLeash + " 밖의 적은 쫓지 않는가", function (done) {
    var y = OPEN_Y.testfield, bad = [];
    var W = world("testfield", [{ id: "nc", team: "blue", char: "necro", x: 200, y: y }, { id: "near", team: "red", char: "guardian", x: 260, y: y + 130 }, { id: "mk", team: "red", char: "guardian", x: 520, y: y }]), nc = W.ent("nc"), mk = W.ent("mk"), near = W.ent("near");
    W.step(api.ULT.smRiseMs + 100);
    near.cdUntil = Infinity; mk.cdUntil = Infinity;
    nc.minions.forEach(function (m, i) { m.x = 230; m.y = y + 90 + i * 20; m.cdUntil = Infinity; });
    nc.cdUntil = 0; api.fireBasic(nc, 0);
    for (var ms = 0; ms < 1500 && !(nc.markUntil > W.t()); ms += FRAME) W.frame(FRAME);
    if (nc.markId !== "mk") bad.push("표식 대상 " + nc.markId);
    W.step(api.ULT.smLeapMs + 200);
    var leapt = nc.minions.filter(function (m) { return m.leapAt > 0; }).length, close = nc.minions.filter(function (m) { return hyp(m.x - mk.x, m.y - mk.y) < api.ULT.smRange + 40; }).length;
    if (leapt !== api.ULT.smCount) bad.push("뛰어든 해골 " + leapt + "마리");
    if (close !== api.ULT.smCount) bad.push("표식 적 곁에 간 해골 " + close + "마리");
    nc.markUntil = 0; near.alive = false; nc.x = 100; mk.x = 100 + api.ULT.smLeash + 120; mk.y = y;
    nc.minions.forEach(function (m) { m.x = 100 + api.ULT.smLeash - 60; m.y = y; });
    W.step(2500);
    var outside = nc.minions.filter(function (m) { return hyp(m.x - nc.x, m.y - nc.y) > api.ULT.smLeash + 1; }).length;
    if (outside) bad.push("반경 밖으로 나간 해골 " + outside + "마리");
    if (nc.minions.some(function (m) { return hyp(m.x - mk.x, m.y - mk.y) < api.ULT.smRange + 40; })) bad.push("반경 밖 적을 쫓아감");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "표식 적에게 " + leapt + "마리 도약, 반경 밖 적은 무시");
  });

  run(PASSIVE, "네크로 해골: 해골의 공격은 적의 게이지를 채우지 않고 네크로 게이지만 공격마다 " + api.ULT.smGauge + " 채우며, 해골에게 입힌 피해는 피해량에 안 들어가며 기본 공격 게이지는 오르는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "nc", team: "blue", char: "necro", x: 250, y: y, gauge: api.GAUGE_MAX },
      { id: "wr", team: "red", char: "warrior", x: 330, y: y, angle: Math.PI }
    ]);
    var nc = W.ent("nc"), wr = W.ent("wr"), bad = [];
    nc.gauge = 0;
    nc.x = 150;
    W.step(api.ULT.smRiseMs + 100);
    if (!nc.minions || !nc.minions.length) { done("fail", "시험 준비 실패: 해골이 소환되지 않음"); return; }
    function skeletonSwings() { return W.log.filter(function (p) { return p.path === "meleeHits" && p.v.m && p.v.owner === "nc"; }).length; }
    var ncGauge = nc.gauge, wrHp = wr.hp, swingsBefore = skeletonSwings();
    wr.gauge = 0; wr.cdUntil = Infinity;
    W.step(1500);
    if (wr.hp >= wrHp) bad.push("해골이 광전사를 못 때림");
    if (wr.gauge !== 0) bad.push("해골에게 맞은 광전사 게이지 " + wr.gauge);
    var swings = skeletonSwings() - swingsBefore;
    var wantGauge = Math.min(api.GAUGE_MAX, ncGauge + swings * api.ULT.smGauge);
    if (!swings || nc.gauge !== wantGauge) bad.push("해골 공격 " + swings + "번에 네크로 게이지 " + ncGauge + " → " + nc.gauge + " (기대 " + wantGauge + ")");
    var M = nc.minions.filter(function (m) { return m.alive; })[0];
    if (!M) { done("fail", "시험 준비 실패: 살아 있는 해골 없음"); return; }
    var mHp = M.hp;
    wr.hp = wr.maxHp; wr.gauge = 0; wr.dmg = 0;
    api.damage(M, 5, "wr", W.t(), null, null);
    W.step(50);
    if (M.hp !== mHp - 5) bad.push("해골 체력 " + mHp + " → " + M.hp);
    if (wr.dmg !== 0) bad.push("해골에게 준 피해가 피해량에 " + wr.dmg + " 들어감");
    if (wr.gauge !== api.roleGauge("warrior")) bad.push("해골을 친 광전사 게이지 " + wr.gauge + " (기대 " + api.roleGauge("warrior") + ")");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "해골 공격: 광전사 게이지 그대로·네크로 공격마다 +" + api.ULT.smGauge + " / 해골 타격: 피해량 0, 게이지 +" + api.roleGauge("warrior"));
  });

  var FROST = "얼음술사·은신";
  function frostDuel() {
    var y = OPEN_Y.testfield;
    return world("testfield", [
      { id: "fr", team: "blue", char: "frost", x: 250, y: y, angle: 0 },
      { id: "foe", team: "red", char: "knight", x: 450, y: y }
    ]);
  }
  function frostShot(W) { var fr = W.ent("fr"); fr.cdUntil = 0; api.fireBasic(fr, angleTo(fr, W.ent("foe"))); W.step(450); }
  run(FROST, "냉기 화살: 1타·2타는 점점 강한 둔화, 3타째에 " + api.ULT.frFreezeMs + "ms 빙결 후 스택이 처음부터 다시 쌓이는가", function (done) {
    var W = frostDuel(), foe = W.ent("foe"), base = api.CHARS.knight.speed, got = [];
    var hpBefore = [];
    for (var i = 0; i < 3; i++) { hpBefore.push(foe.hp); frostShot(W); got.push(api.stunned(foe, W.t()) ? "빙결" : Math.round(api.speedOf(foe) / base * 100) + "%"); }
    var freezeLeft = foe.stunUntil - W.t();
    var armor = api.CHARS.knight.armor, hit1 = hpBefore[0] - hpBefore[1], hit3 = hpBefore[2] - foe.hp;
    var wantFreezeHit = hit1 + Math.max(0, api.freezeHitOn(foe) - armor);
    W.step(api.ULT.frFreezeMs);
    frostShot(W);
    got.push("다시 " + foe.frostStacks + "스택");
    var want1 = Math.round(api.ULT.frSlowMul * 100) + "%", want2 = Math.round((api.ULT.frSlowMul - api.ULT.frSlowStep) * 100) + "%";
    var ok = got[0] === want1 && got[1] === want2 && got[2] === "빙결" && freezeLeft <= api.ULT.frFreezeMs && foe.frostStacks === 1 && hit3 === wantFreezeHit;
    done(ok ? "pass" : "fail", "이동속도 " + got.join(" → ") + " (기대: " + want1 + " → " + want2 + " → 빙결 → 다시 1스택), 3타 피해 " + hit3 + " (기대 " + wantFreezeHit + ")");
  });
  run(FROST, "냉기 화살: 마지막 적중 후 " + api.ULT.frSlowMs + "ms가 지나면 스택이 초기화되는가", function (done) {
    var W = frostDuel(), foe = W.ent("foe");
    frostShot(W); frostShot(W);
    W.step(api.ULT.frSlowMs + 200);
    frostShot(W);
    done(foe.frostStacks === 1 && !api.stunned(foe, W.t()) ? "pass" : "fail", "2스택 뒤 쉬었다 맞힘 → " + foe.frostStacks + "스택" + (api.stunned(foe, W.t()) ? ", 빙결됨" : ""));
  });
  run(FROST, "눈보라: 시전자를 따라다니고, 범위 안 적은 1초에 " + api.ULT.frBzDmg + " 피해, 아군은 먼 적에게 숨겨지는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "fr", team: "blue", char: "frost", x: 300, y: y, gauge: api.GAUGE_MAX },
      { id: "al", team: "blue", char: "knight", x: 420, y: y },
      { id: "foe", team: "red", char: "guardian", x: 300, y: y + 250 },
      { id: "far", team: "red", char: "ranger", x: 300, y: y + 700 }
    ]);
    var fr = W.ent("fr"), al = W.ent("al"), foe = W.ent("foe"), far = W.ent("far"), bad = [];
    api.useUlt(fr, 0);
    W.step(api.ULT.frBzDelay + 50);
    if (!api.hiddenFrom(al, W.t()) || api.visibleTo(al, far, W.t())) bad.push("범위 안 아군이 먼 적에게 보임");
    var hp0 = foe.hp;
    W.step(3000);
    var lost = hp0 - foe.hp;
    var freezeHit = api.freezeHitOn(foe);
    if (lost < api.ULT.frBzDmg * 3 || lost > api.ULT.frBzDmg * 4 + freezeHit) bad.push("3초간 피해 " + lost);
    fr.x += 150;
    W.frame(FRAME);
    var c = api.stormCenter(api.storms()[0]);
    if (Math.abs(c.x - fr.x) > 1) bad.push("눈보라가 시전자를 따라가지 않음");
    W.step(api.ULT.frBzDur);
    var hp1 = foe.hp; W.step(2000);
    if (foe.hp !== hp1) bad.push("끝난 뒤에도 피해");
    if (api.hiddenFrom(al, W.t())) bad.push("끝난 뒤에도 숨겨짐");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "3초간 " + lost + " 피해, 따라다님, 끝나면 은신·피해 모두 멈춤");
  });
  run(FROST, "눈보라: 1초마다 냉기 화살 1중첩, 3중첩이면 빙결, 빙결이 끝난 뒤 다음 틱부터 다시 1중첩이 쌓이는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "fr", team: "blue", char: "frost", x: 300, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "guardian", x: 300, y: y + 250 }
    ]);
    var fr = W.ent("fr"), foe = W.ent("foe"), bad = [], seen = [];
    api.useUlt(fr, 0);
    W.step(api.ULT.frBzDelay + 50);
    seen.push(foe.frostStacks);
    W.step(api.ULT.frBzTick);
    seen.push(foe.frostStacks);
    W.step(api.ULT.frBzTick);
    var frozen = api.stunned(foe, W.t());
    seen.push(frozen ? "빙결" : foe.frostStacks);
    W.step(api.ULT.frFreezeMs + 50);
    seen.push(api.stunned(foe, W.t()) ? "빙결 지속" : foe.frostStacks);
    W.step(api.ULT.frBzTick - api.ULT.frFreezeMs);
    seen.push(foe.frostStacks);
    var want = [1, 2, "빙결", api.ULT.frFreezeMs < api.ULT.frBzTick ? 0 : 1, 1];
    if (seen.join() !== want.join()) bad.push("중첩 " + seen.join(" → ") + " (기대 " + want.join(" → ") + ")");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "중첩 " + seen.join(" → "));
  });
  run(FROST, "눈보라: 시전자가 지속 중 죽으면 눈보라가 바로 사라지고 피해·아군 은신도 멈추는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "fr", team: "blue", char: "frost", x: 300, y: y, gauge: api.GAUGE_MAX },
      { id: "al", team: "blue", char: "knight", x: 420, y: y },
      { id: "foe", team: "red", char: "knight", x: 300, y: y + 200 },
      { id: "far", team: "red", char: "ranger", x: 300, y: y + 700 }
    ]);
    var fr = W.ent("fr"), al = W.ent("al"), foe = W.ent("foe"), bad = [];
    api.useUlt(fr, 0);
    W.step(api.ULT.frBzDelay + 100);
    api.damage(fr, 9999, "foe", false, null, null);
    W.frame(FRAME);
    if (api.storms().length) bad.push("죽은 뒤에도 눈보라가 남음");
    if (api.hiddenFrom(al, W.t())) bad.push("아군이 계속 숨겨짐");
    var hp0 = foe.hp; W.step(2000);
    if (foe.hp !== hp0) bad.push("죽은 뒤에도 피해 " + (hp0 - foe.hp));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "죽는 순간 눈보라·피해·아군 은신 모두 사라짐");
  });
  run(FROST, "눈보라 안에서 공격하면 0.5초간 드러났다가 다시 숨고, 장판 도트 피해로는 다시 드러나지 않는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "fr", team: "blue", char: "frost", x: 300, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "ranger", x: 300, y: y + 300 }
    ]);
    var fr = W.ent("fr"), foe = W.ent("foe"), seen = [];
    foe.hp = foe.maxHp = 1e6;
    api.useUlt(fr, 0);
    W.step(api.ULT.frBzDelay + 50);
    seen.push(api.visibleTo(fr, foe, W.t()));
    fr.cdUntil = 0; api.fireBasic(fr, angleTo(fr, foe));
    seen.push(api.visibleTo(fr, foe, W.t()));
    W.step(600);
    seen.push(api.visibleTo(fr, foe, W.t()));
    var revealedByTick = false;
    W.step(2500, FRAME, function (t) { if (api.visibleTo(fr, foe, t)) revealedByTick = true; });
    var ok = !seen[0] && seen[1] && !seen[2] && !revealedByTick;
    done(ok ? "pass" : "fail", "공격 전 " + (seen[0] ? "보임" : "숨음") + " → 공격 순간 " + (seen[1] ? "보임" : "숨음") + " → 0.6초 뒤 " + (seen[2] ? "보임" : "숨음") + (revealedByTick ? ", 도트 피해로 다시 드러남" : ", 도트 피해 중 계속 숨음"));
  });
  run(FROST, "부쉬 안 저격수가 쏘면 0.5초간 거리와 상관없이 보였다가 다시 숨는가", function (done) {
    world("testfield", []);
    var tiles = [].concat.apply([], api.bushTiles()), spot = null;
    tiles.forEach(function (b) { if (!spot && !blockedAt(b.x, b.y)) spot = b; });
    if (!spot) { done("fail", "시험 준비 실패: 부쉬를 찾지 못함"); return; }
    var W = world("testfield", [
      { id: "sn", team: "blue", char: "sniper", x: spot.x, y: spot.y },
      { id: "foe", team: "red", char: "knight", x: 450, y: OPEN_Y.testfield + 400 }
    ]);
    var sn = W.ent("sn"), foe = W.ent("foe"), seen = [];
    seen.push(api.visibleTo(sn, foe, W.t()));
    api.fireBasic(sn, angleTo(sn, foe));
    seen.push(api.visibleTo(sn, foe, W.t()));
    W.step(600);
    seen.push(api.visibleTo(sn, foe, W.t()));
    done(!seen[0] && seen[1] && !seen[2] ? "pass" : "fail", "쏘기 전 " + (seen[0] ? "보임" : "숨음") + " → 쏜 순간 " + (seen[1] ? "보임" : "숨음") + " → 0.6초 뒤 " + (seen[2] ? "보임" : "숨음"));
  });

  var DANCER = "검무희";
  function dancerDuel(foes) {
    return world("testfield", [{ id: "dn", team: "blue", char: "dancer", x: 250, y: OPEN_Y.testfield, angle: 0 }].concat(foes));
  }
  run(DANCER, "단검 투척: 적에게 맞으면 직격 " + api.CHARS.dancer.dmg + " + 회전 " + api.ULT.bdDmg + " 피해가 한 번씩만 들어가고 게이지는 한 번만 오르는가", function (done) {
    var W = dancerDuel([{ id: "foe", team: "red", char: "guardian", x: 450, y: OPEN_Y.testfield }]);
    var dn = W.ent("dn"), foe = W.ent("foe");
    api.fireBasic(dn, 0);
    W.step(800);
    var lost = foe.maxHp - foe.hp, want = api.CHARS.dancer.dmg + api.ULT.bdDmg, gain = api.roleGauge("dancer");
    done(lost === want && dn.gauge === gain ? "pass" : "fail", "피해 " + lost + " (기대 " + want + "), 게이지 +" + dn.gauge + " (기대 +" + gain + ")");
  });
  run(DANCER, "단검 투척: 아무도 못 맞히면 사거리 끝에서 회전해 반경 " + api.ULT.bdR + " 안의 적만 맞히는가", function (done) {
    var y = OPEN_Y.testfield, endX = 250 + 20 + api.CHARS.dancer.range;
    var W = dancerDuel([
      { id: "near", team: "red", char: "guardian", x: endX, y: y + 50 },
      { id: "far", team: "red", char: "ranger", x: endX, y: y + 120 }
    ]);
    api.fireBasic(W.ent("dn"), 0);
    W.step(800);
    var near = W.ent("near"), far = W.ent("far"), nearLost = near.maxHp - near.hp, farLost = far.maxHp - far.hp;
    if (!nearLost && !farLost) { done("fail", "회전 피해가 없음 (사거리 끝이 벽에 막혔을 수 있음)"); return; }
    done(nearLost === api.ULT.bdDmg && !farLost ? "pass" : "fail", "끝점 50 옆 적 " + nearLost + " 피해, 120 옆 적 " + farLost + " 피해");
  });
  run(DANCER, "단검 투척: 회전 피해는 적중 " + api.ULT.bdDelay / 1000 + "초 뒤에 들어가는가", function (done) {
    var W = dancerDuel([{ id: "foe", team: "red", char: "guardian", x: 450, y: OPEN_Y.testfield }]);
    var dn = W.ent("dn"), foe = W.ent("foe"), hitAt = null, lostAtHit = 0, lostBefore = 0;
    api.fireBasic(dn, 0);
    W.step(800, FRAME, function (t) {
      var lost = foe.maxHp - foe.hp;
      if (hitAt === null && lost > 0) { hitAt = t; lostAtHit = lost; }
      if (hitAt !== null && t < hitAt + api.ULT.bdDelay - FRAME) lostBefore = lost;
    });
    var lost = foe.maxHp - foe.hp, dmg = api.CHARS.dancer.dmg;
    done(lostAtHit === dmg && lostBefore === dmg && lost === dmg + api.ULT.bdDmg ? "pass" : "fail", "적중 순간 " + lostAtHit + ", " + api.ULT.bdDelay / 1000 + "초 전 " + lostBefore + ", 끝 " + lost + " 피해");
  });
  function dancerStormBroken(breaker) {
    var y = OPEN_Y.testfield;
    var W = dancerDuel([
      { id: "foe", team: "red", char: "knight", x: 350, y: y },
      { id: "gd", team: "red", char: "guardian", x: 400, y: y, gauge: api.GAUGE_MAX }
    ]);
    var dn = W.ent("dn"), foe = W.ent("foe");
    foe.hp = foe.maxHp = 1e6;
    dn.gauge = api.GAUGE_MAX;
    api.useUlt(dn, 0);
    W.step(500);
    if (breaker === "stun") api.afflict(dn, { stunMs: 1000 });
    else api.useUlt(W.ent("gd"), Math.PI);
    W.step(100);
    var lostAtBreak = foe.maxHp - foe.hp;
    W.step(1500);
    return { storming: dn.buffUntil > W.t(), extra: foe.maxHp - foe.hp - lostAtBreak, gaugeLocked: dn.skillUntil > W.t() };
  }
  [["stun", "기절"], ["knock", "창벽 넉백"]].forEach(function (c) {
    run(DANCER, "칼날 폭풍: " + c[1] + "을 맞으면 그 순간 끊기는가", function (done) {
      var r = dancerStormBroken(c[0]);
      done(!r.storming && !r.extra && !r.gaugeLocked ? "pass" : "fail", (r.storming ? "폭풍 계속됨" : "폭풍 끊김") + ", 끊긴 뒤 피해 " + r.extra + (r.gaugeLocked ? ", 게이지 잠김 남음" : ""));
    });
  });
  run(DANCER, "칼날 폭풍: 회전 중에는 기본 공격이 안 나가고, 끝나면 다시 쓸 수 있는가", function (done) {
    var y = OPEN_Y.testfield, bad = [];
    var W = world("testfield", [
      { id: "dc", team: "blue", char: "dancer", x: 250, y: y, gauge: api.GAUGE_MAX },
      { id: "foe", team: "red", char: "knight", x: 700, y: y }
    ]);
    var dc = W.ent("dc");
    api.useUlt(dc, 0);
    dc.cdUntil = 0;
    api.fireBasic(dc, 0);
    if (dc.cdUntil !== 0) bad.push("회전 중 기본 공격이 나감");
    W.step(api.ULT.bwDur + 100);
    api.fireBasic(dc, 0);
    if (dc.cdUntil <= W.t()) bad.push("회전이 끝난 뒤 기본 공격이 안 나감");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "회전 중 막힘, 끝난 뒤 사용");
  });
  run(DANCER, "칼날 폭풍: " + api.secs(api.ULT.bwDur) + "간 이동속도 " + api.shownSpeed(api.CHARS.dancer.ultSpeed) + ", 반경 " + api.ULT.bwR + " 안 적에게 " + api.secs(api.ULT.bwTick) + "마다 " + api.ULT.bwDmg + " 피해, 따라다니고 끝나면 멈추는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = dancerDuel([
      { id: "foe", team: "red", char: "guardian", x: 350, y: y },
      { id: "out", team: "red", char: "guardian", x: 250, y: y + 260 }
    ]);
    var dn = W.ent("dn"), foe = W.ent("foe"), out = W.ent("out"), bad = [];
    foe.hp = foe.maxHp = 1e6;
    dn.gauge = api.GAUGE_MAX;
    api.useUlt(dn, 0);
    if (api.speedOf(dn) !== api.CHARS.dancer.ultSpeed) bad.push("폭풍 중 이동속도 " + api.speedOf(dn));
    W.step(1000);
    dn.x += 80; foe.x += 80;
    W.step(api.ULT.bwDur - 1000 + 50);
    var lost = foe.maxHp - foe.hp, ticks = Math.ceil(api.ULT.bwDur / api.ULT.bwTick);
    if (lost !== ticks * api.ULT.bwDmg) bad.push("피해 " + lost + " (기대 " + ticks * api.ULT.bwDmg + ")");
    if (out.hp !== out.maxHp) bad.push("범위 밖 적이 " + (out.maxHp - out.hp) + " 피해");
    var after = foe.hp; W.step(1000);
    if (foe.hp !== after) bad.push("끝난 뒤에도 피해");
    if (api.speedOf(dn) !== api.CHARS.dancer.speed) bad.push("끝난 뒤 이동속도 " + api.speedOf(dn));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : ticks + "틱 " + lost + " 피해, 이동해도 따라다님, 끝나면 속도·피해 원래대로");
  });
  run(DANCER, "검무희 패시브: 적을 처치하면 게이지 " + api.ULT.bwKillGauge + " 회복 (기본 공격 적중 게이지와 따로 쌓임)", function (done) {
    var W = dancerDuel([{ id: "foe", team: "red", char: "ranger", x: 450, y: OPEN_Y.testfield }]);
    var dn = W.ent("dn"), foe = W.ent("foe");
    foe.hp = 10;
    api.fireBasic(dn, 0);
    W.step(800);
    var want = api.ULT.bwKillGauge + api.roleGauge("dancer");
    done(!foe.alive && dn.gauge === want ? "pass" : "fail", (foe.alive ? "처치 실패, " : "처치 후 ") + "게이지 " + dn.gauge + " (기대 " + want + ")");
  });
  run(DANCER, "검무희 패시브: 칼날 폭풍 중 처치는 폭풍이 끝난 뒤 처치당 게이지 " + api.ULT.bwKillGauge + " 회복", function (done) {
    var y = OPEN_Y.testfield;
    var W = dancerDuel([
      { id: "a", team: "red", char: "ranger", x: 320, y: y },
      { id: "b", team: "red", char: "ranger", x: 250, y: y + 70 }
    ]);
    var dn = W.ent("dn"), a = W.ent("a"), b = W.ent("b");
    a.hp = b.hp = 10;
    dn.gauge = api.GAUGE_MAX;
    api.useUlt(dn, 0);
    W.step(600);
    var during = dn.gauge, killed = (a.alive ? 0 : 1) + (b.alive ? 0 : 1);
    W.step(api.ULT.bwDur);
    var want = killed * api.ULT.bwKillGauge;
    done(killed === 2 && during === 0 && dn.gauge === want ? "pass" : "fail", killed + "명 처치, 폭풍 중 게이지 " + during + " → 끝난 뒤 " + dn.gauge + " (기대 " + want + ")");
  });

  function autoMelee(mapId, seconds, seed, forcedChar) {
    var rnd = seededRandom(seed), realRandom = Math.random;
    Math.random = rnd;
    try {
      var chars = api.CHAR_LIST.slice(), list = [];
      function pickFree(team) {
        var used = list.filter(function (e) { return e.team === team; }).map(function (e) { return e.char; });
        var free = chars.filter(function (c) { return used.indexOf(c) < 0; });
        return free[Math.floor(rnd() * free.length)];
      }
      ["blue", "red"].forEach(function (team) {
        for (var s = 1; s <= 3; s++) list.push({ id: team + s, team: team, char: pickFree(team), slot: s });
      });
      if (forcedChar) { list[0].char = forcedChar; list[3].char = forcedChar; }
      var W = world(mapId, list);
      list.forEach(function (e) {
        var E = W.ent(e.id), sp = api.spawnOf(e.team, e.slot);
        E.x = sp.x; E.y = sp.y; E.angle = sp.angle;
      });
      var issues = {}, prev = {}, maxStun = Math.max(api.ULT.lnStunMs, api.ULT.mbStunMs, api.ULT.tkStunMs, api.ULT.bsStunMs, api.ULT.exStunMs);
      function flag(kind, E, t, extra) {
        var k = kind + " · " + api.CHARS[E.char].name;
        if (!issues[k]) issues[k] = { n: 0, first: "" };
        if (!issues[k].n) issues[k].first = Math.round((t - T0) / 100) / 10 + "초, (" + Math.round(E.x) + ", " + Math.round(E.y) + ")" + (extra ? " " + extra : "");
        issues[k].n++;
      }
      function holeActive(t) {
        return W.log.some(function (p) { return p.path === "effects" && p.v.type === "hole" && t >= p.v.createdAt + p.v.delay && t <= p.v.createdAt + p.v.delay + p.v.dur + 50; });
      }
      var logSeen = 0, end = T0 + seconds * 1000;
      while (W.t() < end) {
        var ms = rnd() < 0.02 ? 150 : 33;
        var logStart = W.log.length;
        W.frame(ms, true);
        var t = W.t(), teleported = {};
        for (var i = logStart; i < W.log.length; i++) { var p = W.log[i]; if (p.v.tp) teleported[p.path.split("/")[1]] = 1; }
        list.forEach(function (e) {
          var E = W.ent(e.id), P0 = prev[e.id];
          prev[e.id] = { x: E.x, y: E.y, alive: E.alive, fly: !!(E.type && E.type.ignoresTerrain && E.type.ignoresTerrain(E, t)), leap: !!E.leap, dash: !!E.dash, shove: !!E.shove, hook: !!E.hookPull, back: !!(E.phantom && E.phantom.stage === "back"), sweep: !!E.phSweep || !!(E.phantom && (E.phantom.stage === "dash" || E.phantom.stage === "back")), bpull: api.BARRIERS.pulling(E, t), stunned: api.stunned(E, t - ms), stunUntil: E.stunUntil };
          if (!isFinite(E.x) || !isFinite(E.y) || !isFinite(E.hp) || !isFinite(E.gauge)) { flag("숫자 아님(NaN)", E, t); return; }
          if (E.hp < 0 || E.hp > E.maxHp) flag("체력 범위 이탈", E, t, "hp " + E.hp);
          if (E.gauge < 0 || E.gauge > api.GAUGE_MAX) flag("게이지 범위 이탈", E, t, "gauge " + E.gauge);
          if (!E.alive) return;
          if (E.stunUntil - t > maxStun + 20) flag("기절이 너무 김", E, t, Math.round(E.stunUntil - t) + "ms");
          var ghostBack = !!(E.phantom && (E.phantom.stage === "back" || E.phantom.stage === "dash"));
          var passesTerrain = !!(E.type && E.type.ignoresTerrain && E.type.ignoresTerrain(E, t));
          if (!E.leap && !ghostBack && !passesTerrain) { var why = blockedAt(E.x, E.y); if (why) flag(why, E, t); }
          if (E.dash && t - E.dash.at > (E.dash.ms || api.CHARS[E.char].dashMs) + (api.CHARS[E.char].finishDelay || 0) + 200) flag("돌진이 안 끝남", E, t);
          if (E.leap && t - E.leap.at > api.ULT.bsLeapMaxMs + 200) flag("도약이 안 끝남", E, t);
          if (E.shove && t - E.shove.at > api.ULT.gdKbMs + 200) flag("넉백이 안 끝남", E, t);
          var trap = E.barrierTrap;
          if (trap && api.BARRIERS.holds(E, t) && hyp(E.x - trap.x, E.y - trap.y) > trap.lim + 1) flag("결계 밖 탈출", E, t, Math.round(hyp(E.x - trap.x, E.y - trap.y)) + " > " + Math.round(trap.lim));
          if (!P0 || !P0.alive) return;
          var jump = hyp(E.x - P0.x, E.y - P0.y);
          if (!E.leap && !P0.leap && !ghostBack && !P0.back && !passesTerrain && !P0.fly && !teleported[e.id] && jump > 0.5 && segmentCrossesWall(P0.x, P0.y, E.x, E.y)) flag("벽 통과", E, t, Math.round(jump) + "만큼 이동");
          if (P0.stunned && P0.stunUntil >= t && api.stunned(E, t) && jump > 0.5 && !E.shove && !P0.shove && !E.dash && !P0.dash && !E.leap && !P0.leap && !E.hookPull && !P0.hook && !E.phSweep && !P0.sweep && !api.BARRIERS.pulling(E, t) && !P0.bpull && !teleported[e.id] && !holeActive(t)) flag("기절 중 이동", E, t, Math.round(jump) + "만큼");
        });
      }
      var ults = W.log.filter(function (p) { return (p.path === "meleeHits" && p.v.u) || (p.path === "effects" && p.v.u !== 0 && p.v.type !== "pool" && p.v.type !== "grace") || (p.path === "shots" && p.v.s); }).length;
      var kills = W.log.filter(function (p) { return p.path === "kills"; }).length;
      return { list: list, issues: issues, kills: kills, ults: ults };
    } finally { Math.random = realRandom; }
  }
  var PASSIVE2 = "주술사·투척병·기사·창술사·광전사 패시브";
  run(PASSIVE2, "주술사: 적중한 적이 " + api.secs(api.CHARS.mage.burn.ms) + "간 불타며 1초당 " + api.hitTextOverTime(api.CHARS.mage.burn) + "의 피해를 입고, 그동안 회복이 절반인가", function (done) {
    var y = OPEN_Y.testfield, burn = api.CHARS.mage.burn;
    var W = world("testfield", [
      { id: "mg", team: "blue", char: "mage", x: 250, y: y },
      { id: "foe", team: "red", char: "warrior", x: 450, y: y }
    ]);
    var foe = W.ent("foe"), bad = [];
    api.damage(foe, api.CHARS.mage.dmg, "mg", 1, null);
    if (!api.healCut(foe, W.t())) bad.push("불타는 중 회복 감소 없음");
    if (api.healAmount(foe, 10, W.t()) !== 5) bad.push("회복 10 → " + api.healAmount(foe, 10, W.t()));
    W.step(burn.ms + 500);
    var want = api.CHARS.mage.dmg + api.hitOverTime(burn, foe) * Math.round(burn.ms / api.TIMESCALE.burnTickMs), lost = foe.maxHp - foe.hp;
    if (lost !== want) bad.push("받은 피해 " + lost + " (기대 " + want + ")");
    if (api.healCut(foe, W.t())) bad.push("화상이 끝나도 회복 감소 남음");
    var mageDmg = W.log.filter(function (p) { return p.path === "hits/mg"; }).reduce(function (a, p) { return a + (p.v.d || 0); }, 0);
    if (mageDmg !== want) bad.push("주술사 피해 기록 " + mageDmg);
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "기본 공격 " + api.CHARS.mage.dmg + " + 화상 " + (want - api.CHARS.mage.dmg) + " = " + want + ", 화상 중에만 회복 절반");
  });

  run(PASSIVE2, "투척병: 적중한 적이 " + api.secs(api.CHARS.thrower.poison.ms) + "간 중독되어 1초당 " + api.hitTextOverTime(api.CHARS.thrower.poison) + "의 피해를 입고, 그동안 회복이 절반이며 화상과 겹쳐도 절반 1회만 적용되는가", function (done) {
    var y = OPEN_Y.testfield, poison = api.CHARS.thrower.poison;
    var W = world("testfield", [
      { id: "th", team: "blue", char: "thrower", x: 250, y: y },
      { id: "mg", team: "blue", char: "mage", x: 250, y: y - 200 },
      { id: "foe", team: "red", char: "warrior", x: 450, y: y }
    ]);
    var foe = W.ent("foe"), bad = [];
    api.damage(foe, api.CHARS.thrower.dmg, "th", 1, null);
    if (!api.healCut(foe, W.t())) bad.push("중독 중 회복 감소 없음");
    if (api.healAmount(foe, 10, W.t()) !== 5) bad.push("회복 10 → " + api.healAmount(foe, 10, W.t()));
    api.damage(foe, api.CHARS.mage.dmg, "mg", 2, null);
    if (api.healAmount(foe, 20, W.t()) !== 10) bad.push("중독+화상 회복 20 → " + api.healAmount(foe, 20, W.t()));
    W.step(Math.max(poison.ms, api.CHARS.mage.burn.ms) + 500);
    var poisonLost = api.hitOverTime(poison, foe) * Math.round(poison.ms / api.TIMESCALE.burnTickMs);
    var burnLost = api.hitOverTime(api.CHARS.mage.burn, foe) * Math.round(api.CHARS.mage.burn.ms / api.TIMESCALE.burnTickMs);
    var want = api.CHARS.thrower.dmg + api.CHARS.mage.dmg + poisonLost + burnLost, lost = foe.maxHp - foe.hp;
    if (lost !== want) bad.push("받은 피해 " + lost + " (기대 " + want + ")");
    if (api.healCut(foe, W.t())) bad.push("중독·화상이 끝나도 회복 감소 남음");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "중독 피해 " + poisonLost + ", 중독 중에만 회복 절반, 화상과 겹쳐도 절반");
  });

  run(PASSIVE2, "기사: 모든 피해가 1회마다 " + api.CHARS.knight.armor + " 줄고(방어태세는 배율 먼저), 줄어든 만큼 막은 피해에 쌓이는가", function (done) {
    var y = OPEN_Y.testfield, armor = api.CHARS.knight.armor;
    var W = world("testfield", [
      { id: "rg", team: "blue", char: "ranger", x: 250, y: y - 200 },
      { id: "th", team: "blue", char: "thrower", x: 250, y: y },
      { id: "kn", team: "red", char: "knight", x: 450, y: y - 200 },
      { id: "k2", team: "red", char: "knight", x: 450, y: y }
    ]);
    var kn = W.ent("kn"), k2 = W.ent("k2"), bad = [];
    api.damage(kn, 15, "rg", 1, null); api.damage(kn, 15, "rg", 2, null);
    if (kn.maxHp - kn.hp !== 2 * (15 - armor)) bad.push("화살 15×2 → " + (kn.maxHp - kn.hp));
    if (kn.blocked !== 2 * armor) bad.push("막은 피해 " + kn.blocked);
    var hp0 = kn.hp, blocked0 = kn.blocked;
    kn.buffUntil = W.t() + 1000;
    api.damage(kn, 30, "rg", 3, null);
    var guarded = Math.round(30 * api.ULT.tkDef) - armor;
    if (hp0 - kn.hp !== guarded) bad.push("방어태세 중 30 → " + (hp0 - kn.hp) + " (기대 " + guarded + ")");
    if (kn.blocked - blocked0 !== 30 - guarded) bad.push("방어태세 막은 피해 " + (kn.blocked - blocked0));
    kn.buffUntil = 0;
    api.fireBasic(W.ent("th"), 0, 200);
    for (var i = 0; i < 40; i++) { W.step(100); k2.poisonUntil = 0; k2.poisonNext = 0; }
    var tick = api.CHARS.thrower.dmg - armor;
    if (k2.maxHp - k2.hp !== tick * api.CHARS.thrower.ticks) bad.push("독병 → " + (k2.maxHp - k2.hp) + " (기대 " + tick * api.CHARS.thrower.ticks + ")");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "화살 " + (15 - armor) + "×2, 독병 " + tick + "×" + api.CHARS.thrower.ticks + ", 방어태세 중 30 → " + (Math.round(30 * api.ULT.tkDef) - armor) + ", 막은 피해 기록");
  });

  run(PASSIVE2, "창술사: 게임 시작·부활할 때 보호막이 생겨 다음 피해 1회만 막고, 함께 온 기절은 그대로 받는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "gd", team: "blue", char: "guardian", x: 250, y: y },
      { id: "ln", team: "red", char: "lancer", x: 450, y: y }
    ]);
    var ln = W.ent("ln"), bad = [];
    if (!ln.shield) bad.push("게임 시작 때 보호막 없음");
    api.damage(ln, 1, "gd", false, null);
    if (ln.shield || ln.hp !== ln.maxHp) bad.push("시작 보호막이 피해를 못 막음");
    api.damage(ln, 9999, "gd", false, null);
    W.step(api.RESPAWN_MS + 100);
    if (!ln.alive || !ln.shield) bad.push("부활 후 보호막 없음");
    W.step(api.RESPAWN_PROTECT_MS);
    api.afflict(ln, { slowMs: 500, slowMul: 0.7 });
    if (!ln.shield) bad.push("피해 없는 둔화에 보호막이 사라짐");
    api.damage(ln, 30, "gd", false, null, { stunMs: 800 });
    if (ln.hp !== ln.maxHp) bad.push("보호막이 피해를 못 막음 (" + (ln.maxHp - ln.hp) + ")");
    if (!api.stunned(ln, W.t())) bad.push("함께 온 기절이 안 걸림");
    if (ln.shield) bad.push("보호막이 남아 있음");
    api.damage(ln, 30, "gd", false, null);
    if (ln.maxHp - ln.hp !== 30) bad.push("두 번째 피해 " + (ln.maxHp - ln.hp));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "시작·부활 시 보호막, 피해 30 막고 기절은 적용, 다음 피해는 그대로");
  });

  run(PASSIVE2, "막은 피해: 창술사 보호막과 방패병 패시브로 줄인 양이 쌓이고, 보호막이 깨지면 \"막음\" 숫자가 뜨는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "gd", team: "blue", char: "guardian", x: 250, y: y },
      { id: "ln", team: "red", char: "lancer", x: 450, y: y },
      { id: "sd", team: "red", char: "shielder", x: 700, y: y }
    ]);
    var ln = W.ent("ln"), sd = W.ent("sd"), bad = [], popped = 0;
    api.MATCH.fx.length = 0;
    api.watchShieldBreak(ln);
    api.damage(ln, 30, "gd", false, null);
    api.watchShieldBreak(ln);
    api.MATCH.fx.forEach(function (f) { var m = f.k === "txt" && /^막음 (\d+)$/.exec(f.s); if (m) popped += +m[1]; });
    if (ln.blocked !== 30) bad.push("창술사 막은 피해 " + ln.blocked);
    if (popped !== 30) bad.push("막음 글자 " + popped);
    api.damage(ln, 30, "gd", false, null);
    if (ln.blocked !== 30) bad.push("보호막 없이 맞은 피해가 쌓임 " + ln.blocked);
    api.damage(sd, 100, "gd", false, null);
    if (sd.blocked !== 10 || sd.maxHp - sd.hp !== 90) bad.push("방패병 막은 피해 " + sd.blocked + " (받은 피해 " + (sd.maxHp - sd.hp) + ", 기대 10 / 90)");
    if (sd.taken !== 90 || ln.taken !== 30) bad.push("받은 피해 방패병 " + sd.taken + " (기대 90) · 창술사 " + ln.taken + " (기대 30)");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "창술사 30·글자 30, 방패병 패시브 " + sd.blocked);
  });

  run(PASSIVE2, "광전사: 체력 " + api.CHARS.warrior.rally.hpRate * 100 + "% 미만이 되면 " + api.secs(api.CHARS.warrior.rally.ms) + "간 1초당 " + api.CHARS.warrior.rally.perSec + " 회복하고, 죽기 전까지 다시 발동하지 않는가", function (done) {
    var y = OPEN_Y.testfield, R = api.CHARS.warrior.rally;
    var W = world("testfield", [
      { id: "kn", team: "blue", char: "knight", x: 250, y: y },
      { id: "wr", team: "red", char: "warrior", x: 450, y: y }
    ]);
    var wr = W.ent("wr"), bad = [], full = R.perSec * Math.round(R.ms / api.TIMESCALE.regenTickMs);
    api.damage(wr, wr.maxHp - (wr.maxHp * R.hpRate - 5), "kn", false, null);
    var h0 = wr.hp, heal0 = wr.heal || 0;
    W.step(R.ms + 500);
    if (wr.hp - h0 !== full) bad.push("회복 " + (wr.hp - h0) + " (기대 " + full + ")");
    if ((wr.heal || 0) - heal0 !== full) bad.push("회복 통계 " + ((wr.heal || 0) - heal0));
    api.damage(wr, 80, "kn", false, null);
    var h1 = wr.hp;
    W.step(R.ms + 500);
    if (wr.hp !== h1) bad.push("같은 목숨에서 다시 발동");
    api.damage(wr, 9999, "kn", false, null);
    W.step(api.RESPAWN_MS + api.RESPAWN_PROTECT_MS + 200);
    api.damage(wr, wr.maxHp - (wr.maxHp * R.hpRate - 5), "kn", false, null);
    var h2 = wr.hp;
    W.step(1500);
    if (wr.hp <= h2) bad.push("부활 뒤 재충전 안 됨");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : api.secs(R.ms) + "간 " + full + " 회복, 한 목숨에 한 번, 부활 시 재충전");
  });

  run(MISC, "연속 킬: 마지막 킬부터 3초 안이면 더블→트리플→쿼드라→펜타, 한 번에 2킬도 이어서 셈", function (done) {
    var W3 = api.MULTI_KILL_MS, chains = {}, got = [];
    [0, W3 - 100, 2 * W3 - 200, 2 * W3 - 200, 3 * W3 - 300].forEach(function (t) { got.push(api.multiKillCount(chains, { k: "a", t: T0 + t })); });
    got.push(api.multiKillCount(chains, { k: "a", t: T0 + 4 * W3 }));
    got.push(api.multiKillCount(chains, { k: "b", t: T0 + 4 * W3 }));
    var want = [1, 2, 3, 4, 5, 1, 1];
    done(got.join() === want.join() ? "pass" : "fail", "나온 순서 " + got.join(",") + " / 기대 " + want.join(","));
  });

  var STORM = "뇌전사수", SB = api.CHARS.stormbow, CH = SB.chain;
  function zapsOf(W, id) { return W.log.filter(function (p) { return p.path === "effects" && p.v.type === "zap" && p.v.owner === id; }); }
  function lostHp(W, id) { var E = W.ent(id); return E.maxHp - E.hp; }
  function inBush(W, ids) { return ids.filter(function (id) { return api.hiddenFrom(W.ent(id), W.t()); }); }
  function shootTimes(W, sb, n, ang) { for (var i = 0; i < n; i++) { api.fireBasic(sb, ang || 0); W.step(SB.cd + 100); } }
  run(STORM, "뇌전사수 기본 공격: 관통하지 않고 첫 적에서 멈추며, 게이지는 기본 적중만큼 오르는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "sb", team: "blue", char: "stormbow", x: 150, y: y },
      { id: "f1", team: "red", char: "ranger", x: 350, y: y },
      { id: "f2", team: "red", char: "sniper", x: 450, y: y }
    ]);
    shootTimes(W, W.ent("sb"), 1);
    var a = lostHp(W, "f1"), b = lostHp(W, "f2"), gauge = W.ent("sb").gauge, want = api.roleGauge("stormbow");
    var ok = a === SB.dmg && b === 0 && gauge === want;
    done(ok ? "pass" : "fail", "첫 적 " + a + " (기대 " + SB.dmg + "), 뒤의 적 " + b + " (기대 0), 게이지 " + gauge + " (기대 " + want + ")");
  });
  run(STORM, "뇌전사수 패시브: " + CH.every + "번째 적중마다 맞은 적과 그 주변 반경 " + CH.r + "의 가까운 적 " + CH.count + "명에게만 " + CH.dmg + "의 번개 피해가 들어가는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "sb", team: "blue", char: "stormbow", x: 150, y: y },
      { id: "tg", team: "red", char: "knight", x: 450, y: y },
      { id: "n1", team: "red", char: "ranger", x: 450, y: y + 110 },
      { id: "n2", team: "red", char: "mage", x: 450, y: y - 160 },
      { id: "n3", team: "red", char: "frost", x: 450, y: y + 220 },
      { id: "out", team: "red", char: "sniper", x: 450 + CH.r + 60, y: y + 60 }
    ]);
    var sb = W.ent("sb"), bad = [], hidden = inBush(W, ["tg", "n1", "n2", "n3", "out"]);
    if (hidden.length) { done("fail", "시험 준비 실패: 부쉬 안 " + hidden.join()); return; }
    shootTimes(W, sb, CH.every - 1);
    if (zapsOf(W, "sb").length) bad.push(CH.every - 1 + "번 적중에 번개가 나감");
    if (lostHp(W, "n1") || lostHp(W, "n2")) bad.push(CH.every + "번 전에 주변 적이 맞음");
    shootTimes(W, sb, 1);
    var zaps = zapsOf(W, "sb");
    if (zaps.length !== 1) bad.push("번개 효과 " + zaps.length + "번 (기대 1)");
    else if (zaps[0].v.pts.length !== CH.count + 1) bad.push("번개 선 꼭짓점 " + zaps[0].v.pts.length + " (기대 " + (CH.count + 1) + ")");
    else if (zaps[0].v.tgt.join() !== "tg,n1,n2") bad.push("번개 대상 " + zaps[0].v.tgt.join() + " (기대 tg,n1,n2 — 맞은 적 다음 가까운 순)");
    if (lostHp(W, "n1") !== CH.dmg || lostHp(W, "n2") !== CH.dmg) bad.push("가까운 두 적 " + lostHp(W, "n1") + "·" + lostHp(W, "n2") + " (기대 " + CH.dmg + "씩)");
    if (lostHp(W, "n3")) bad.push("세 번째로 가까운 적도 맞음 " + lostHp(W, "n3"));
    if (lostHp(W, "out")) bad.push("반경 밖 적이 맞음 " + lostHp(W, "out"));
    var armor = api.CHARS.knight.armor, tgLost = lostHp(W, "tg"), tgWant = CH.every * Math.max(0, SB.dmg - armor) + CH.dmg - armor;
    if (tgLost !== tgWant) bad.push("맞은 적 본인 " + tgLost + " (기대 " + tgWant + ", 기본 " + CH.every + "발 + 번개 1번, 기사 패시브 적용)");
    if (sb.zapHits) bad.push("발동 뒤 적중 수가 0 으로 돌아가지 않음: " + sb.zapHits);
    var dealt = sb.dmg, dealtWant = tgWant + CH.dmg * CH.count;
    if (lostHp(W, "n1") && zaps.length === 1 && zaps[0].v.tgt.indexOf("n3") >= 0) bad.push("세 번째 적이 대상에 들어감");
    if (dealt !== dealtWant) bad.push("딜 기록 " + dealt + " (기대 " + dealtWant + ")");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : CH.every + "번째 적중에 맞은 적과 가까운 두 적 " + CH.dmg + "씩, 세 번째·반경 밖은 제외, 딜 " + dealt);
  });
  run(STORM, "뇌전사수 패시브: 번개는 해골 병사에게도 튕기지만 해골로는 게이지가 오르지 않고, 적 캐릭터로는 오르는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "sb", team: "blue", char: "stormbow", x: 150, y: y },
      { id: "tg", team: "red", char: "knight", x: 450, y: y },
      { id: "n1", team: "red", char: "ranger", x: 450, y: y - 180 },
      { id: "nc", team: "red", char: "necro", x: 750, y: y + 600, gauge: api.GAUGE_MAX }
    ]);
    var sb = W.ent("sb"), nc = W.ent("nc");
    shootTimes(W, sb, CH.every - 1);
    api.useUlt(nc, Math.PI / 2);
    W.step(api.ULT.smRiseMs + 100);
    var minion = (nc.minions || [])[0];
    if (!minion) { done("fail", "시험 준비 실패: 해골이 없음"); return; }
    nc.minions.forEach(function (m, i) { m.x = i ? 800 : 480; m.y = i ? y + 700 : y + 120; });
    var m0 = minion.hp;
    sb.gauge = 0;
    api.fireBasic(sb, 0);
    W.step(500);
    var gauge = sb.gauge, want = api.roleGauge("stormbow") * 3, bad = [];
    if (minion.hp !== Math.max(0, m0 - CH.dmg)) bad.push("해골 체력 " + m0 + " → " + minion.hp + " (기대 " + CH.dmg + " 감소)");
    if (lostHp(W, "n1") !== CH.dmg) bad.push("적 캐릭터 번개 피해 " + lostHp(W, "n1"));
    if (gauge !== want) bad.push("게이지 " + gauge + " (기대 " + want + ": 기본 적중 + 맞은 적·적 캐릭터 번개, 해골 0)");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "해골·적 캐릭터 모두 " + CH.dmg + " 피해, 게이지 " + gauge + "(해골 몫 0)");
  });
  run(STORM, "뇌전사수 패시브: 은신 중인 적·부활 보호 중인 적·아군에게는 튕기지 않는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "sb", team: "blue", char: "stormbow", x: 150, y: y },
      { id: "ally", team: "blue", char: "knight", x: 460, y: y + 60 },
      { id: "tg", team: "red", char: "knight", x: 450, y: y },
      { id: "hid", team: "red", char: "rogue", x: 450, y: y + 90 },
      { id: "safe", team: "red", char: "ranger", x: 450, y: y + 110 },
      { id: "seen", team: "red", char: "mage", x: 450, y: y - 160 }
    ]);
    var sb = W.ent("sb"), hid = W.ent("hid"), safe = W.ent("safe"), bad = [], hidden = inBush(W, ["tg", "hid", "safe", "seen"]);
    if (hidden.length) { done("fail", "시험 준비 실패: 부쉬 안 " + hidden.join()); return; }
    shootTimes(W, sb, CH.every - 1);
    hid.stealthUntil = W.t() + 3000;
    safe.protectUntil = W.t() + 3000;
    if (!api.hiddenFrom(hid, W.t())) { done("fail", "시험 준비 실패: 은신 상태가 아님"); return; }
    shootTimes(W, sb, 1);
    var zaps = zapsOf(W, "sb");
    if (zaps.length !== 1 || zaps[0].v.tgt.join() !== "tg,seen") bad.push("번개 대상 " + (zaps[0] ? zaps[0].v.tgt.join() : "없음") + " (기대 tg,seen)");
    if (lostHp(W, "hid")) bad.push("은신한 적이 맞음 " + lostHp(W, "hid"));
    if (lostHp(W, "safe")) bad.push("부활 보호 중인 적이 맞음 " + lostHp(W, "safe"));
    if (lostHp(W, "ally")) bad.push("아군이 맞음 " + lostHp(W, "ally"));
    if (lostHp(W, "seen") !== CH.dmg) bad.push("보이는 적 " + lostHp(W, "seen") + " (기대 " + CH.dmg + ")");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "가까운 은신·보호·아군은 건너뛰고 더 먼 보이는 적에게만 " + CH.dmg);
  });
  run(STORM, "뇌전사수 스킬 과충전: " + api.ULT.ocDur / 1000 + "초간 매 적중마다 번개, 공격 간격 " + api.ULT.ocRate + "배 빠르게, 적중 수는 그대로 두는가", function (done) {
    var y = OPEN_Y.testfield, U = api.ULT;
    var W = world("testfield", [
      { id: "sb", team: "blue", char: "stormbow", x: 150, y: y, gauge: api.GAUGE_MAX },
      { id: "tg", team: "red", char: "knight", x: 450, y: y },
      { id: "n1", team: "red", char: "ranger", x: 450, y: y - 160 }
    ]);
    var sb = W.ent("sb"), bad = [], hidden = inBush(W, ["tg", "n1"]);
    if (hidden.length) { done("fail", "시험 준비 실패: 부쉬 안 " + hidden.join()); return; }
    W.ent("tg").hp = W.ent("tg").maxHp = 5000;
    W.ent("n1").hp = W.ent("n1").maxHp = 5000;
    shootTimes(W, sb, CH.every - 2);
    var before = sb.zapHits;
    sb.cdUntil = W.t() + SB.cd;
    api.useUlt(sb, 0);
    if (sb.gauge !== 0) bad.push("스킬 뒤 게이지 " + sb.gauge);
    if (sb.cdUntil > W.t()) bad.push("스킬 쓰는 순간 남은 기본 공격 대기 " + Math.round(sb.cdUntil - W.t()) + " (기대 0)");
    var start = W.t();
    api.fireBasic(sb, 0);
    var cd = sb.cdDur, wantCd = SB.cd / U.ocRate;
    if (Math.abs(cd - wantCd) > 0.01) bad.push("과충전 공격 대기시간 " + cd + " (기대 " + wantCd + ")");
    W.step(wantCd);
    for (var i = 0; i < 2; i++) { api.fireBasic(sb, 0); W.step(wantCd); }
    W.step(300);
    var during = zapsOf(W, "sb").length;
    if (during !== 3) bad.push("과충전 중 3번 적중에 번개 " + during + "번 (기대 3)");
    if (sb.zapHits !== before) bad.push("과충전 중 적중 수가 바뀜 " + before + " → " + sb.zapHits);
    if (sb.gauge !== 0) bad.push("과충전 중 게이지가 오름 " + sb.gauge);
    if (lostHp(W, "n1") !== CH.dmg * 3) bad.push("주변 적 " + lostHp(W, "n1") + " (기대 " + CH.dmg * 3 + ")");
    W.step(start + U.ocDur + 100 - W.t());
    api.fireBasic(sb, 0);
    if (sb.cdDur !== SB.cd) bad.push("과충전이 끝난 뒤 대기시간 " + sb.cdDur + " (기대 " + SB.cd + ")");
    W.step(SB.cd + 100);
    var after = zapsOf(W, "sb").length;
    if (after !== 3 || sb.zapHits !== before + 1) bad.push("끝난 뒤 첫 적중: 번개 " + (after - 3) + "번·적중 수 " + sb.zapHits + " (기대 0번·" + (before + 1) + ")");
    shootTimes(W, sb, 1);
    if (zapsOf(W, "sb").length !== 4) bad.push("끝난 뒤 " + CH.every + "번째 적중에 번개가 안 나감");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "과충전 중 매 적중 번개·대기시간 " + wantCd + "ms, 스킬 전 적중 수 " + before + " 그대로 이어서 " + CH.every + "번째에 발동");
  });

  run(STORM, "뇌전사수 스킬 번개 막: 쓰는 순간 반경 " + api.ULT.ocR + " 안의 적만 " + api.ULT.ocDmg + "의 피해와 " + api.ULT.ocStunMs / 1000 + "초 기절", function (done) {
    var y = OPEN_Y.testfield, U = api.ULT;
    var W = world("testfield", [
      { id: "sb", team: "blue", char: "stormbow", x: 300, y: y, gauge: api.GAUGE_MAX },
      { id: "near", team: "red", char: "ranger", x: 300 + U.ocR - 20, y: y },
      { id: "far", team: "red", char: "mage", x: 300, y: y + U.ocR + api.BODY_R + 60 },
      { id: "ally", team: "blue", char: "sniper", x: 300, y: y - 120 }
    ]);
    var bad = [], near = W.ent("near"), t0 = W.t();
    api.useUlt(W.ent("sb"), 0);
    W.step(100);
    if (lostHp(W, "near") !== U.ocDmg) bad.push("범위 안 적 " + lostHp(W, "near") + " (기대 " + U.ocDmg + ")");
    if (!api.stunned(near, W.t()) || Math.abs(near.stunUntil - t0 - U.ocStunMs) > 40) bad.push("범위 안 적 기절 끝 " + Math.round(near.stunUntil - t0) + "ms (기대 " + U.ocStunMs + ")");
    if (lostHp(W, "far") || api.stunned(W.ent("far"), W.t())) bad.push("범위 밖 적이 맞음");
    if (lostHp(W, "ally") || api.stunned(W.ent("ally"), W.t())) bad.push("아군이 맞음");
    if (W.ent("sb").gauge !== 0) bad.push("번개 막으로 게이지가 오름 " + W.ent("sb").gauge);
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "범위 안 적 " + U.ocDmg + " 피해·" + U.ocStunMs + "ms 기절, 범위 밖·아군은 그대로");
  });
  var ASSIST = "어시스트", AMS = api.ASSIST_MS;
  run(ASSIST, "피해 어시스트: 쓰러지기 " + AMS / 1000 + "초 안에 피해를 준 사람만 어시스트, 처치한 사람은 처치만 오르는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "old", team: "blue", char: "guardian", x: 200, y: y },
      { id: "helper", team: "blue", char: "knight", x: 300, y: y },
      { id: "killer", team: "blue", char: "sniper", x: 400, y: y },
      { id: "foe", team: "red", char: "ranger", x: 650, y: y }
    ]);
    var foe = W.ent("foe"), bad = [];
    api.damage(foe, 10, "old", false, null);
    W.step(1500);
    api.damage(foe, 10, "helper", false, null);
    api.damage(foe, 10, "killer", false, null);
    W.step(AMS - 1000);
    api.damage(foe, 9999, "killer", false, null);
    W.step(100);
    var kill = W.log.filter(function (p) { return p.path === "kills"; })[0];
    if (!kill) bad.push("처치 기록 없음");
    else if (JSON.stringify(kill.v.a || []) !== JSON.stringify(["helper"])) bad.push("처치 기록의 어시스트 " + JSON.stringify(kill.v.a || []));
    if (W.ent("helper").assists !== 1) bad.push("도운 사람 어시스트 " + W.ent("helper").assists);
    if (W.ent("old").assists) bad.push(AMS / 1000 + "초 넘은 피해가 어시스트 " + W.ent("old").assists);
    if (W.ent("killer").kills !== 1 || W.ent("killer").assists) bad.push("처치한 사람 처치 " + W.ent("killer").kills + " · 어시스트 " + W.ent("killer").assists);
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "5.5초 전 피해는 제외, 4초 전 피해만 어시스트, 처치한 사람은 처치 1");
  });

  function clericHealsThenKill(waitMs) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "pr", team: "blue", char: "cleric", x: 250, y: y },
      { id: "ally", team: "blue", char: "sniper", x: 450, y: y },
      { id: "foe", team: "red", char: "ranger", x: 450, y: y + 400 }
    ]);
    var pr = W.ent("pr"), ally = W.ent("ally"), foe = W.ent("foe");
    ally.hp = 50;
    api.damage(foe, 5, "pr", false, null);
    api.fireBasic(pr, 0);
    W.step(800);
    var healed = ally.hp > 50;
    W.step(waitMs);
    api.damage(foe, 9999, "ally", false, null);
    W.step(100);
    return { healed: healed, assists: pr.assists || 0, kills: ally.kills };
  }
  run(ASSIST, "회복 어시스트: 클레릭이 회복시킨 아군이 " + AMS / 1000 + "초 안에 처치하면 어시스트 1번(클레릭이 피해도 줬어도 1번만)", function (done) {
    var r = clericHealsThenKill(1000);
    if (!r.healed) { done("fail", "시험 준비 실패: 클레릭 기본 공격으로 아군이 회복되지 않음"); return; }
    done(r.assists === 1 && r.kills === 1 ? "pass" : "fail", "클레릭 어시스트 " + r.assists + " (기대 1), 아군 처치 " + r.kills);
  });
  run(ASSIST, "회복 어시스트: 회복 뒤 " + AMS / 1000 + "초가 지나 처치하면 어시스트가 없는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "pr", team: "blue", char: "cleric", x: 250, y: y },
      { id: "ally", team: "blue", char: "sniper", x: 450, y: y },
      { id: "foe", team: "red", char: "ranger", x: 450, y: y + 400 }
    ]);
    var ally = W.ent("ally");
    ally.hp = 50;
    api.fireBasic(W.ent("pr"), 0);
    W.step(800);
    if (ally.hp <= 50) { done("fail", "시험 준비 실패: 회복되지 않음"); return; }
    W.step(AMS);
    api.damage(W.ent("foe"), 9999, "ally", false, null);
    W.step(100);
    var n = W.ent("pr").assists || 0;
    done(n === 0 ? "pass" : "fail", "클레릭 어시스트 " + n + " (기대 0)");
  });
  run(ASSIST, "이로운 효과 어시스트: 얼음술사 눈보라로 은신한 아군이 처치하면 얼음술사가 어시스트를 받는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "fr", team: "blue", char: "frost", x: 300, y: y, gauge: api.GAUGE_MAX },
      { id: "ally", team: "blue", char: "sniper", x: 400, y: y },
      { id: "foe", team: "red", char: "ranger", x: 450, y: y + 500 }
    ]);
    api.useUlt(W.ent("fr"), 0);
    W.step(api.ULT.frBzDelay + 300);
    if (!api.hiddenFrom(W.ent("ally"), W.t())) { done("fail", "시험 준비 실패: 아군이 눈보라 안에서 은신하지 않음"); return; }
    api.damage(W.ent("foe"), 9999, "ally", false, null);
    W.step(100);
    var n = W.ent("fr").assists || 0;
    done(n === 1 ? "pass" : "fail", "얼음술사 어시스트 " + n + " (기대 1)");
  });

  run(ASSIST, "해로운 효과 어시스트: 기절이나 둔화만 건 사람도 " + AMS / 1000 + "초 안에 적이 쓰러지면 어시스트를 받는가", function (done) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "stunner", team: "blue", char: "knight", x: 200, y: y },
      { id: "slower", team: "blue", char: "guardian", x: 300, y: y },
      { id: "late", team: "blue", char: "cleric", x: 400, y: y },
      { id: "killer", team: "blue", char: "sniper", x: 500, y: y },
      { id: "foe", team: "red", char: "ranger", x: 650, y: y + 400 }
    ]);
    var foe = W.ent("foe");
    api.afflict(foe, { slowMs: 1000, slowMul: 0.7 }, "late");
    W.step(AMS + 500);
    api.afflict(foe, { stunMs: 500 }, "stunner");
    api.afflict(foe, { slowMs: 1000, slowMul: 0.7 }, "slower");
    W.step(1000);
    api.damage(foe, 9999, "killer", false, null);
    W.step(100);
    var got = ["stunner", "slower", "late"].map(function (id) { return W.ent(id).assists || 0; });
    done(got.join() === "1,1,0" ? "pass" : "fail", "기절 " + got[0] + " · 둔화 " + got[1] + " · " + AMS / 1000 + "초 넘은 둔화 " + got[2] + " (기대 1·1·0)");
  });

  var CLERIC = "클레릭";
  function clericTeam(extra) {
    var y = OPEN_Y.testfield;
    return world("testfield", [
      { id: "cl", team: "blue", char: "cleric", x: 300, y: y },
      { id: "kn", team: "blue", char: "knight", x: 450, y: y },
      { id: "rg", team: "blue", char: "ranger", x: 300, y: y + 120 },
      { id: "foe", team: "red", char: "guardian", x: 300, y: y + 330 },
      { id: "foe2", team: "red", char: "ranger", x: 600, y: y + 330 }
    ].concat(extra || []));
  }
  function clericSwing(W) { var cl = W.ent("cl"); cl.cdUntil = 0; api.fireBasic(cl, 0); W.frame(FRAME); }
  run(CLERIC, "요한계시록: 기도 중에는 기본 공격이 안 나가고, 끝나면 다시 쓸 수 있는가", function (done) {
    var W = clericTeam(), cl = W.ent("cl"), bad = [];
    W.ent("kn").hp = 100;
    cl.gauge = api.GAUGE_MAX;
    api.useUlt(cl, 0);
    var cdBefore = cl.cdUntil = 0;
    api.fireBasic(cl, 0);
    if (cl.cdUntil !== cdBefore) bad.push("기도 중 기본 공격이 나감");
    W.step(api.ULT.rvDur + 100);
    api.fireBasic(cl, 0);
    if (cl.cdUntil <= W.t()) bad.push("기도가 끝난 뒤 기본 공격이 안 나감");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "기도 중 막힘, 끝난 뒤 사용");
  });
  run(CLERIC, "기본 공격: 반경 " + api.CHARS.cleric.range + " 안에서 체력 비율이 가장 낮은 아군 1명만 " + api.CHARS.cleric.graceHeal + " 회복하고, 자신·먼 아군·부활 보호 중 아군은 고르지 않는가", function (done) {
    var W = clericTeam([{ id: "far", team: "blue", char: "ranger", x: 300, y: OPEN_Y.testfield - 480 }]);
    var cl = W.ent("cl"), kn = W.ent("kn"), rg = W.ent("rg"), far = W.ent("far"), bad = [];
    cl.hp = 10; kn.hp = 200; rg.hp = 40; far.hp = 5;
    clericSwing(W);
    if (rg.hp !== 40 + api.CHARS.cleric.graceHeal) bad.push("궁수(가장 낮음) " + rg.hp);
    if (kn.hp !== 200 || cl.hp !== 10 || far.hp !== 5) bad.push("다른 대상도 회복됨(기사 " + kn.hp + "·자신 " + cl.hp + "·먼 아군 " + far.hp + ")");
    rg.hp = rg.maxHp;
    clericSwing(W);
    if (kn.hp !== 200 + api.CHARS.cleric.graceHeal) bad.push("체력이 가득 찬 궁수 대신 깎인 기사를 고르지 않음(기사 " + kn.hp + ")");
    kn.hp = 150; rg.hp = 60;
    clericSwing(W);
    if (kn.hp !== 150 + api.CHARS.cleric.graceHeal || rg.hp !== 60) bad.push("체력 수치(궁수 60)가 아니라 비율(기사 150/400)로 고르지 않음(기사 " + kn.hp + "·궁수 " + rg.hp + ")");
    kn.hp = 20; kn.protectUntil = W.t() + 2000; rg.hp = 30;
    clericSwing(W);
    if (kn.hp !== 20) bad.push("부활 보호 중 아군이 회복됨");
    if (rg.hp !== 30 + api.CHARS.cleric.graceHeal) bad.push("보호 중 아군을 빼고 다음 대상을 고르지 않음(궁수 " + rg.hp + ")");
    var enemyDmg = W.log.filter(function (p) { return p.path === "hits/cl" && p.v.d > 0; }).length;
    if (enemyDmg) bad.push("기본 공격이 적에게 피해를 줌");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "체력 비율이 가장 낮은 아군만 " + api.CHARS.cleric.graceHeal + " 회복, 자신·먼 아군·보호 중 아군 제외");
  });
  run(CLERIC, "기본 공격: 반경 안 아군이 모두 가득 차거나 없으면 자신을 회복하고, 게이지는 채우지 않으며 회복량에는 넣는가", function (done) {
    var W = clericTeam([{ id: "far", team: "blue", char: "ranger", x: 300, y: OPEN_Y.testfield - 480 }]);
    var cl = W.ent("cl"), kn = W.ent("kn"), rg = W.ent("rg"), far = W.ent("far"), heal = api.CHARS.cleric.graceHeal, bad = [];
    far.hp = 5; cl.hp = 10; cl.heal = 0; cl.gauge = 0;
    var angleBefore = cl.angle;
    clericSwing(W);
    if (cl.hp !== 10 + heal) bad.push("아군이 모두 가득 찼는데 자신이 회복되지 않음(자신 " + cl.hp + ")");
    if (far.hp !== 5) bad.push("반경 밖 아군이 회복됨(" + far.hp + ")");
    if (cl.gauge !== 0) bad.push("자가 회복이 게이지를 채움(" + cl.gauge + ")");
    if (cl.heal !== heal) bad.push("자가 회복이 회복량에 안 들어감(" + cl.heal + ")");
    if (cl.angle !== angleBefore) bad.push("자가 회복 때 방향이 바뀜");
    if (W.log.some(function (p) { return p.path === "hits/cl" && p.v.hl; })) bad.push("자가 회복이 적중 기록을 올림");
    cl.hp = cl.maxHp - 5; cl.heal = 0;
    clericSwing(W);
    if (cl.hp !== cl.maxHp || cl.heal !== 5) bad.push("최대 체력을 넘겨 회복(자신 " + cl.hp + "·회복량 " + cl.heal + ")");
    cl.hp = 10; kn.hp = kn.maxHp - 1;
    clericSwing(W);
    if (kn.hp !== kn.maxHp || cl.hp !== 10) bad.push("체력이 조금이라도 깎인 아군보다 자신을 먼저 회복(기사 " + kn.hp + "·자신 " + cl.hp + ")");
    kn.x = rg.x = 300; kn.y = rg.y = OPEN_Y.testfield + 450;
    clericSwing(W);
    if (cl.hp !== 10 + heal) bad.push("반경 안에 아군이 없을 때 자신을 회복하지 않음(자신 " + cl.hp + ")");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "아군이 모두 가득 찼거나 없을 때 자신을 " + heal + " 회복, 게이지 그대로");
  });
  run(CLERIC, "AI: 아군이 모두 가득 차고 자신만 다쳤으면 기본 공격으로 자신을 회복하는가", function (done) {
    var W = clericTeam(), cl = W.ent("cl"), waited = 0;
    cl.hp = 60; cl.heal = 0; cl.cdUntil = 0; cl.gauge = 0;
    while (!cl.heal && waited < 3000) { W.frame(FRAME, true); waited += FRAME; }
    done(cl.heal === api.CHARS.cleric.graceHeal ? "pass" : "fail", "자가 회복량 " + cl.heal + " (" + Math.round(waited) + "ms 안에)");
  });
  run(CLERIC, "게이지: 아군을 " + api.CHARS.cleric.healGauge + " 회복시켜야 가득 차고, 넘친 회복(체력이 가득 찬 부분)은 세지 않는가", function (done) {
    var W = clericTeam(), cl = W.ent("cl"), kn = W.ent("kn"), heal = api.CHARS.cleric.graceHeal, need = api.CHARS.cleric.healGauge, got = [];
    var n = Math.ceil(need / heal) - 1;
    kn.hp = 10; kn.maxHp = 1e6;
    for (var i = 0; i < n; i++) clericSwing(W);
    got.push(Math.round(cl.gauge * 100) / 100);
    clericSwing(W); got.push(Math.round(cl.gauge * 100) / 100);
    cl.gauge = 0; kn.maxHp = api.CHARS.knight.hp; kn.hp = kn.maxHp - 6; W.ent("rg").hp = W.ent("rg").maxHp;
    clericSwing(W); got.push(Math.round(cl.gauge * 100) / 100);
    var want0 = Math.round(n * heal * api.GAUGE_MAX / need * 100) / 100, want2 = Math.round(6 * api.GAUGE_MAX / need * 100) / 100;
    var ok = got[0] === want0 && got[1] === api.GAUGE_MAX && got[2] === want2;
    done(ok ? "pass" : "fail", n + "번 회복(" + n * heal + ") → " + got[0] + ", " + (n + 1) + "번째 → " + got[1] + ", 6만 회복 → " + got[2] + " (기대 " + want0 + "·" + api.GAUGE_MAX + "·" + want2 + ")");
  });
  var RV_TICKS = api.ULT.rvDur / api.ULT.rvTick + 1;
  run(CLERIC, "요한계시록: " + api.secs(api.ULT.rvDur) + "간 아군은 1초당 " + api.ULT.rvHeal + " 회복, 적은 1초당 " + api.ULT.rvDmg + " 피해를 사용 순간부터 1초마다 " + RV_TICKS + "번 받고 거리와 상관없으며, 클레릭은 사용 순간 체력이 모두 차는가", function (done) {
    var W = clericTeam(), cl = W.ent("cl"), kn = W.ent("kn"), foe = W.ent("foe"), foe2 = W.ent("foe2"), bad = [], times = [];
    kn.hp = 100; cl.hp = 50; foe.hp = foe.maxHp = 1000; foe2.x = 750; foe2.y = 1250; foe2.hp = foe2.maxHp = 1000;
    cl.gauge = api.GAUGE_MAX;
    var t0 = W.t(), last = foe.hp;
    function mark(t) { if (foe.hp < last) { times.push(Math.round((t - t0) / 100) / 10); last = foe.hp; } }
    api.useUlt(cl, 0);
    W.frame(1); mark(W.t());
    W.step(api.ULT.rvDur + 500, FRAME, mark);
    if (1000 - foe.hp !== api.ULT.rvDmg * RV_TICKS) bad.push("가까운 적 피해 " + (1000 - foe.hp));
    if (1000 - foe2.hp !== api.ULT.rvDmg * RV_TICKS) bad.push("먼 적 피해 " + (1000 - foe2.hp));
    if (kn.hp !== 100 + api.ULT.rvHeal * RV_TICKS) bad.push("아군 회복 " + (kn.hp - 100));
    if (cl.hp !== cl.maxHp) bad.push("사용 시 자신의 체력이 모두 회복되지 않음(" + cl.hp + ")");
    if (times[0] !== 0) bad.push("사용 순간 피해 없음");
    if (cl.gauge !== 0) bad.push("스킬 중 회복으로 게이지가 참(" + cl.gauge + ")");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "적 " + api.ULT.rvDmg * RV_TICKS + " 피해·아군 " + api.ULT.rvHeal * RV_TICKS + " 회복(" + times.join("초·") + "초), 먼 적도 같음, 자신은 사용 순간 체력 모두 회복");
  });
  run(CLERIC, "요한계시록: 쓰러진 적·아군과 부활 보호 중인 적·아군에게는 피해·회복이 들어가지 않는가", function (done) {
    var W = clericTeam(), cl = W.ent("cl"), kn = W.ent("kn"), rg = W.ent("rg"), foe = W.ent("foe"), foe2 = W.ent("foe2"), bad = [];
    kn.hp = 100; rg.hp = 50; rg.maxHp = 1000; foe.hp = foe.maxHp = 1000;
    kn.protectUntil = W.t() + 5000; foe.protectUntil = W.t() + 5000;
    api.damage(foe2, 9999, "cl", false, null);
    cl.gauge = api.GAUGE_MAX;
    api.useUlt(cl, 0);
    W.step(api.ULT.rvDur + 200);
    var hitDead = W.log.filter(function (p) { return p.path === "hits/cl" && p.v.u === "revelation"; }).length;
    if (kn.hp !== 100) bad.push("보호 중 아군 회복 " + (kn.hp - 100));
    if (foe.hp !== 1000) bad.push("보호 중 적 피해 " + (1000 - foe.hp));
    if (hitDead) bad.push("쓰러진 적(또는 보호 중 적)에게 스킬 피해 " + hitDead + "번");
    if (rg.hp !== 50 + api.ULT.rvHeal * RV_TICKS) bad.push("보통 아군 회복 " + (rg.hp - 50));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "보호 중·쓰러진 대상은 그대로, 보통 아군은 " + api.ULT.rvHeal * RV_TICKS + " 회복");
  });

  run(CLERIC, "요한계시록: 사용 중에는 움직일 수 없고, 끝나면 다시 움직이는가", function (done) {
    var W = clericTeam(), cl = W.ent("cl"), bad = [];
    cl.gauge = api.GAUGE_MAX;
    api.useUlt(cl, 0);
    W.frame(FRAME);
    if (api.speedOf(cl) !== 0) bad.push("사용 중 이동속도 " + api.speedOf(cl));
    W.step(api.ULT.rvDur + 100);
    if (api.speedOf(cl) !== api.CHARS.cleric.speed) bad.push("끝난 뒤 이동속도 " + api.speedOf(cl));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "사용 중 이동속도 0, 끝나면 " + api.CHARS.cleric.speed);
  });
  function clericCutBy(label, hurt) {
    run(CLERIC, "요한계시록: " + label + " 그 순간 취소되어 남은 피해·회복이 들어가지 않고 다시 움직이는가", function (done) {
      var W = clericTeam(), cl = W.ent("cl"), foe = W.ent("foe"), bad = [];
      foe.hp = foe.maxHp = 1000;
      cl.gauge = api.GAUGE_MAX;
      api.useUlt(cl, 0);
      W.step(300);
      var afterFirst = foe.hp;
      hurt(W, cl);
      W.step(api.ULT.rvDur);
      if (afterFirst !== 1000 - api.ULT.rvDmg) bad.push("첫 틱 피해 " + (1000 - afterFirst));
      if (foe.hp !== afterFirst) bad.push("취소 뒤에도 피해 " + (afterFirst - foe.hp));
      if (api.revs().length) bad.push("스킬 효과가 남음");
      if (cl.alive && api.speedOf(cl) === 0) bad.push("취소 뒤에도 못 움직임");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "첫 틱 " + api.ULT.rvDmg + " 뒤 취소, 이후 피해 없음");
    });
  }
  clericCutBy("기절하면", function (W, cl) { api.afflict(cl, { stunMs: 300 }, "foe"); });
  clericCutBy("밀려나면(수문장 창벽)", function (W, cl) {
    var gd = W.ent("foe2"); gd.char = "guardian"; gd.x = cl.x + 60; gd.y = cl.y;
    api.onMelee("kbtest", { team: "red", owner: "foe2", x: gd.x, y: gd.y, angle: Math.PI, radius: api.ULT.gdR, arc: Math.PI * 2, dmg: 0, u: 1, slam: 1, kb: api.ULT.gdKb, createdAt: W.t() });
    W.step(api.ULT.gdKbMs + 50);
  });
  clericCutBy("쓰러지면", function (W, cl) { api.damage(cl, 9999, "foe", false, null); });

  var SHAMAN = "주술사";
  function shamanTeam(extra) {
    var y = OPEN_Y.testfield;
    var W = world("testfield", [
      { id: "sh", team: "blue", char: "shaman", x: 300, y: y, gauge: api.GAUGE_MAX },
      { id: "al", team: "blue", char: "knight", x: 420, y: y + 20 },
      { id: "near", team: "red", char: "guardian", x: 420, y: y },
      { id: "far", team: "red", char: "guardian", x: 800, y: y }
    ].concat(extra || []));
    W.list = ["near", "far"].concat((extra || []).filter(function (e) { return e.team === "red"; }).map(function (e) { return e.id; }));
    W.list.forEach(function (id) { var E = W.ent(id); E.hp = E.maxHp = 1000; });
    return W;
  }
  run(SHAMAN, "기본 공격: 폭 " + api.CHARS.shaman.width + " 안의 적은 위치와 상관없이 " + api.CHARS.shaman.dmg + "의 피해, 사거리 " + api.CHARS.shaman.range + ", 아군 회복 없음", function (done) {
    var y = OPEN_Y.testfield, W = shamanTeam([{ id: "edge", team: "red", char: "guardian", x: 460, y: y + api.CHARS.shaman.width / 2 - 5 }, { id: "wide", team: "red", char: "guardian", x: 460, y: y + api.CHARS.shaman.width / 2 + api.BODY_R + 30 }, { id: "beyond", team: "red", char: "guardian", x: 300 + api.CHARS.shaman.range + api.BODY_R + 30, y: y }]);
    var sh = W.ent("sh"), al = W.ent("al"), near = W.ent("near"), edge = W.ent("edge"), wide = W.ent("wide"), beyond = W.ent("beyond"), bad = [];
    al.hp = 100;
    sh.cdUntil = 0; api.fireBasic(sh, 0);
    W.step(900);
    if (1000 - near.hp !== api.CHARS.shaman.dmg) bad.push("가운데 적 피해 " + (1000 - near.hp));
    if (1000 - edge.hp !== api.CHARS.shaman.dmg) bad.push("가장자리 적 피해 " + (1000 - edge.hp));
    if (wide.hp !== 1000) bad.push("폭 밖 적이 맞음");
    if (beyond.hp !== 1000) bad.push("사거리 밖 적이 맞음");
    if (al.hp !== 100) bad.push("아군 체력이 " + (al.hp - 100) + " 바뀜");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "가운데·가장자리 모두 " + api.CHARS.shaman.dmg + " 피해, 폭·사거리 밖·아군은 그대로");
  });
  run(SHAMAN, "패시브: 적중마다 저주 1회, " + api.ULT.cuStacks + "회 중첩되면 " + api.ULT.cuBoomMs / 1000 + "초 뒤 폭발해 " + api.ULT.cuBoomDmg + " 피해 후 초기화", function (done) {
    var W = shamanTeam(), sh = W.ent("sh"), near = W.ent("near"), far = W.ent("far"), bad = [], stacks = [];
    for (var i = 0; i < api.ULT.cuStacks; i++) {
      sh.cdUntil = 0; api.fireBasic(sh, 0);
      W.step(i < api.ULT.cuStacks - 1 ? 900 : 400);
      stacks.push(near.curse || 0);
    }
    var perHit = api.CHARS.shaman.dmg, before = 1000 - near.hp;
    if (stacks.join() !== "1,2,3") bad.push("저주 쌓임 " + stacks.join());
    if (before !== perHit * api.ULT.cuStacks) bad.push("폭발 전 피해 " + before);
    W.step(api.ULT.cuBoomMs);
    if (1000 - near.hp !== perHit * api.ULT.cuStacks + api.ULT.cuBoomDmg) bad.push("폭발 뒤 피해 " + (1000 - near.hp));
    if (near.curse) bad.push("폭발 뒤 저주가 남음 " + near.curse);
    if (far.curse) bad.push("맞지 않은 적에게 저주 " + far.curse);
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "저주 1·2·3회 쌓임, 3회째 0.5초 뒤 " + api.ULT.cuBoomDmg + " 폭발 피해, 저주 초기화");
  });
  run(SHAMAN, "패시브: 저주가 " + api.ULT.cuExpireMs / 1000 + "초 갱신되지 않으면 사라지고, 그 안에 다시 맞으면 유지되는가", function (done) {
    var W = shamanTeam(), sh = W.ent("sh"), near = W.ent("near"), far = W.ent("far"), bad = [];
    far.x = 800;
    sh.cdUntil = 0; api.fireBasic(sh, 0);
    W.step(600);
    if (near.curse !== 1) bad.push("첫 저주 " + near.curse);
    W.step(api.ULT.cuExpireMs - 900);
    sh.cdUntil = 0; api.fireBasic(sh, 0);
    W.step(600);
    if (near.curse !== 2) bad.push("갱신하면 유지되어야 함 " + near.curse);
    W.step(api.ULT.cuExpireMs - 900);
    if (near.curse !== 2) bad.push("갱신 뒤 3초 안인데 사라짐 " + near.curse);
    W.step(1200);
    if (near.curse) bad.push("3초 넘게 갱신 안 됐는데 남음 " + near.curse);
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "3초 안에 다시 맞으면 유지, 갱신 없이 3초가 지나면 0으로 초기화");
  });
  run(SHAMAN, "영역전개: " + api.ULT.dmGrowMs / 1000 + "초간 반경 " + api.ULT.dmR + "까지 커지며 닿은 적은 " + api.ULT.dmStunMs / 1000 + "초 기절하고, 기절이 풀릴 때 " + api.ULT.dmBoltDmg + " 피해를 한 번 받는가", function (done) {
    var W = shamanTeam(), sh = W.ent("sh"), near = W.ent("near"), far = W.ent("far"), bad = [], at = { nearStun: null, farStun: null, nearBolt: null, nearCurse: 0, farCurse: 0 }, t0;
    far.x = 300 + (api.ULT.dmR - 20);
    api.useUlt(sh, 0); t0 = W.t();
    W.step(api.ULT.dmDur + 300, FRAME, function (t) {
      if (at.nearStun === null && api.stunned(near, t)) at.nearStun = t - t0;
      if (at.farStun === null && api.stunned(far, t)) at.farStun = t - t0;
      if (at.nearBolt === null && near.hp < 1000) at.nearBolt = t - t0;
      at.nearCurse = Math.max(at.nearCurse, near.curse || 0); at.farCurse = Math.max(at.farCurse, far.curse || 0);
    });
    var growth = function (d) { return (d - api.BODY_R * 0.5) / api.ULT.dmR * api.ULT.dmGrowMs; };
    if (at.nearStun === null || Math.abs(at.nearStun - growth(120)) > 50) bad.push("가까운 적(120) 기절 시점 " + at.nearStun);
    if (at.farStun === null || Math.abs(at.farStun - growth(api.ULT.dmR - 20)) > 50) bad.push("먼 적(반경-20) 기절 시점 " + at.farStun);
    if (1000 - near.hp !== api.ULT.dmBoltDmg) bad.push("가까운 적 피해 " + (1000 - near.hp));
    if (1000 - far.hp !== api.ULT.dmBoltDmg) bad.push("먼 적 피해 " + (1000 - far.hp));
    if (at.nearCurse !== 1 || at.farCurse !== 1) bad.push("기절 뒤 번개로 저주 1회씩이어야 함: " + at.nearCurse + "·" + at.farCurse);
    if (at.nearBolt === null || Math.abs(at.nearBolt - at.nearStun - api.ULT.dmStunMs) > 40) bad.push("번개가 기절 " + at.nearStun + "ms 뒤 " + at.nearBolt + "ms");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "가까운 적 " + Math.round(at.nearStun) + "ms·먼 적 " + Math.round(at.farStun) + "ms에 기절, 기절이 풀린 " + Math.round(at.nearBolt) + "ms에 " + api.ULT.dmBoltDmg + " 피해 한 번");
  });
  run(SHAMAN, "영역전개: 주술사를 따라다니고, 다 커진 뒤 들어온 적은 기절하지 않지만 번개(" + api.strikeHitText() + ") 대상이 되는가", function (done) {
    var y = OPEN_Y.testfield, W = shamanTeam(), sh = W.ent("sh"), near = W.ent("near"), far = W.ent("far"), bad = [];
    near.x = 300; near.y = y - 480; far.x = 300; far.y = y - 700;
    api.useUlt(sh, 0);
    W.step(api.ULT.dmGrowMs + 200);
    sh.y = y - 300;
    var stunnedLate = false;
    W.step(300, FRAME, function (t) { if (api.stunned(near, t)) stunnedLate = true; });
    if (stunnedLate) bad.push("다 커진 뒤 들어온 적이 기절함");
    var n0 = near.hp, f0 = far.hp;
    sh.cdUntil = 0; api.fireBasic(sh, Math.PI);
    W.step(100);
    if (n0 - near.hp !== api.strikeHitOn(near)) bad.push("따라온 영역 안 적 번개 피해 " + (n0 - near.hp));
    if (far.hp !== f0) bad.push("영역 밖 적이 맞음");
    if (near.curse !== 1) bad.push("영역 안 번개로 저주 1회여야 함: " + near.curse);
    var strikeStunLeft = near.stunUntil - W.t();
    if (!api.stunned(near, W.t()) || Math.abs(strikeStunLeft - (api.ULT.dmStrikeStunMs - 100)) > 40) bad.push("번개 기절 남은 시간 " + Math.round(strikeStunLeft) + "ms");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "주술사가 움직이면 영역도 따라감, 늦게 들어온 적은 커질 때 기절 없이 번개(" + api.strikeHitText() + ") 피해와 " + api.ULT.dmStrikeStunMs + "ms 기절");
  });
  run(SHAMAN, "영역전개: 영역 안의 네크로 해골도 번개 대상(가장 가까운 적)이 되는가", function (done) {
    var y = OPEN_Y.testfield, W = shamanTeam([{ id: "nc", team: "red", char: "necro", x: 300, y: y + 340, gauge: api.GAUGE_MAX }]), sh = W.ent("sh"), nc = W.ent("nc"), near = W.ent("near");
    near.x = 300; near.y = y + 300; W.ent("far").y = y + 900;
    api.useUlt(nc, -Math.PI / 2);
    W.step(api.ULT.smRiseMs + 100);
    var minion = (nc.minions || [])[0];
    if (!minion) { done("fail", "시험 준비 실패: 해골이 없음"); return; }
    nc.minions.forEach(function (o, i) { if (i) o.alive = false; });
    minion.x = 300; minion.y = y + 120;
    api.useUlt(sh, 0);
    W.step(api.ULT.dmGrowMs + api.ULT.dmStunMs + 200);
    var m0 = minion.hp, n0 = near.hp;
    sh.cdUntil = 0; api.fireBasic(sh, 0);
    W.step(100);
    var ok = minion.hp < m0 && near.hp === n0;
    done(ok ? "pass" : "fail", "해골 체력 " + m0 + " → " + minion.hp + ", 더 먼 적 " + (n0 - near.hp) + " 피해");
  });
  run(SHAMAN, "영역전개: 은신한 적은 번개 대상에서 빠지고, 보이는 적 중 가장 가까운 적이 맞는가", function (done) {
    var y = OPEN_Y.testfield, W = shamanTeam([{ id: "rg", team: "red", char: "rogue", x: 360, y: y, gauge: api.GAUGE_MAX }]), sh = W.ent("sh"), rg = W.ent("rg"), near = W.ent("near");
    api.useUlt(sh, 0);
    W.step(api.ULT.dmGrowMs + api.ULT.dmStunMs + 200);
    api.useUlt(rg, 0);
    W.step(api.ULT.asSmokeMs + 100);
    rg.x = 330; rg.y = y + 150; W.frame(FRAME);
    if (api.visibleTo(rg, sh, W.t())) { done("fail", "시험 준비 실패: 은신자가 보임"); return; }
    var r0 = rg.hp, n0 = near.hp;
    sh.cdUntil = 0; api.fireBasic(sh, 0);
    W.step(100);
    var want = api.strikeHitOn(near);
    var ok = rg.hp === r0 && n0 - near.hp === want;
    done(ok ? "pass" : "fail", "은신자 피해 " + (r0 - rg.hp) + ", 보이는 적 피해 " + (n0 - near.hp) + " (기대 0·" + want + ")");
  });
  run(SHAMAN, "영역전개: 주술사가 쓰러지면 반구가 바로 사라지고, 부활 보호 중인 적은 기절·번개를 받지 않는가", function (done) {
    var W = shamanTeam(), sh = W.ent("sh"), near = W.ent("near"), far = W.ent("far"), bad = [];
    far.protectUntil = W.t() + api.ULT.dmDur + 500; far.x = 500;
    api.useUlt(sh, 0);
    var stunnedEver = false;
    W.step(api.ULT.dmGrowMs + 100, FRAME, function (t) { if (api.stunned(far, t)) stunnedEver = true; });
    if (stunnedEver || far.hp !== 1000) bad.push("보호 중인 적이 기절하거나 맞음");
    api.damage(sh, 9999, "near", false, null);
    W.frame(FRAME);
    if (api.domains().length) bad.push("쓰러진 뒤에도 반구가 남음");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(", ") : "보호 중인 적은 그대로, 주술사가 쓰러지자 반구가 사라짐");
  });

  api.MAP_IDS.forEach(function (m, i) {
    var seed = 1000 + i * 17;
    run(AUTO, "AI 6명 60초 난전 — " + m + " (가끔 150ms 멈칫, 시드 " + seed + ")", function (done) {
      var r = autoMelee(m, 60, seed), kinds = Object.keys(r.issues);
      var roster = r.list.map(function (e) { return api.CHARS[e.char].name; }).join("·");
      done(kinds.length ? "fail" : "pass", "출전: " + roster + " / 킬 " + r.kills + ", 궁극기 " + r.ults + "번" +
        (kinds.length ? " / 규칙 위반: " + kinds.map(function (k) { return k + " " + r.issues[k].n + "번 (처음: " + r.issues[k].first + ")"; }).join("; ") : " / 규칙 위반 없음"));
    });
  });

  var DRAFTG = "드래프트", STATSG = "경기 통계 저장", CLOCKG = "시계 맞추기", FLOWG = "방 상태 전이";

  function pathParts(path) { return path ? path.split("/") : []; }
  function getPath(obj, path) {
    var cur = obj;
    pathParts(path).forEach(function (k) { cur = cur == null ? cur : cur[k]; });
    return cur;
  }
  function setPath(obj, path, value) {
    var parts = pathParts(path), cur = obj;
    parts.slice(0, -1).forEach(function (k) { if (cur[k] == null || typeof cur[k] !== "object") cur[k] = {}; cur = cur[k]; });
    var last = parts[parts.length - 1];
    if (value === null || value === undefined) delete cur[last]; else cur[last] = JSON.parse(JSON.stringify(value));
  }
  function recordingRoom(over) {
    var room = { code: "TEST", mode: "cup", map: "snow", status: "lobby", host: "pb1", startAt: null, winner: null, endedAt: null,
                 roster: null, draft: null, arena: null, bans: null, statsNote: null, updates: [], sets: [], listeners: {} };
    Object.keys(over || {}).forEach(function (k) { room[k] = over[k]; });
    function node(path) {
      return {
        child: function (p) { return node(path ? path + "/" + p : p); },
        update: function (u) {
          room.updates.push({ path: path, u: JSON.parse(JSON.stringify(u)) });
          Object.keys(u).forEach(function (k) { setPath(room, path ? path + "/" + k : k, u[k]); });
          return Promise.resolve();
        },
        set: function (v) { room.sets.push({ path: path, v: v }); setPath(room, path, v); return Promise.resolve(); },
        transaction: function (fn) {
          var cur = getPath(room, path), out = fn(cur == null ? cur : JSON.parse(JSON.stringify(cur)));
          if (out === undefined) return Promise.resolve({ committed: false });
          setPath(room, path, out);
          return Promise.resolve({ committed: true });
        },
        on: function (ev, fn) { room.listeners[path] = fn; }, off: function () { delete room.listeners[path]; },
        once: function () { return Promise.resolve({ val: function () { return null; } }); }, remove: function () {}
      };
    }
    room.ref = node("");
    return room;
  }
  function withSeed(seed, fn) {
    var real = Math.random, rnd = seededRandom(seed);
    Math.random = rnd;
    try { return fn(); } finally { Math.random = real; }
  }

  var DR = api.DRAFT, STEPS = api.DRAFT_STEPS, POSITIONS = ["b1", "b2", "b3", "r1", "r2", "r3"], DRAFT_BANS_AND_PICKS = 6;
  function withDraft(aiPositions, fn) {
    var players = {};
    POSITIONS.forEach(function (k, i) {
      players["p" + k] = { nickname: "선수" + k, isAI: (aiPositions || []).indexOf(k) >= 0, team: k.charAt(0) === "b" ? "blue" : "red", joinedAt: i + 1 };
    });
    var room = recordingRoom({ mode: "cup", status: "lobby" }), previousId = api.myId;
    var S = { room: room, players: players, as: function (k) { api.setMyId("p" + k); } };
    api.bindRoom(room, players); api.setClock(T0); S.as("b1");
    try { return fn(S); }
    finally { api.unbindRoom(); api.setMyId(previousId); DR.busy = false; DR.launched = 0; DR.view = null; }
  }
  function startDraft(S) { S.as("b1"); DR.startDraft(); S.room.status = "draft"; return S.room.draft; }
  function tick() { DR.hostDraftTick(); DR.busy = false; }
  function finish(S, draft) { DR.hostDraftFinish(draft || S.room.draft, api.CLOCK.now()); DR.busy = false; }
  function playOut(S) {
    var guard = 0, order = [];
    while (!DR.draftDone(S.room.draft) && guard++ < 20) {
      var d = S.room.draft, waiting = DR.draftWaiting(d, d.step);
      order.push(d.step + ":" + waiting.join("+"));
      waiting.forEach(function (id) { S.as(id.slice(1)); DR.draftPick(DR.draftLeft(S.room.draft)[0]); });
    }
    return order;
  }
  function launchUpdate(S) { return S.room.updates.filter(function (x) { return x.u.status === "countdown"; })[0]; }
  function updatedCount(S) { return S.room.updates.length; }

  run(DRAFTG, "매칭 화면: 맵이 랜덤인 방에서도 선수 승률·많이 고른 캐릭터를 그리는가", function (done) {
    var V = api.VERSUS, bad = [], name = "";
    if (V.mapName({ map: "snow" }) !== api.MAPS.snow.name) bad.push("정해진 맵 이름 " + V.mapName({ map: "snow" }));
    try { name = V.mapName({ map: "random" }); } catch (e) { bad.push("랜덤 맵에서 오류: " + e.message); }
    if (!name) bad.push("랜덤 맵 이름이 비어 있음");
    var person = { nick: "가", ai: false, me: true, card: { g: 10, w: 5, top: [{ c: "knight", n: 4, w: 2 }] } };
    V.view.reset();
    V.view.render(name, [person, "empty", null], [{ nick: "AI_1", ai: true, me: false, card: null }, "empty", "empty"]);
    var text = V.view.root.textContent;
    ["총 승률 50%", "5승 5패", api.CHARS.knight.name, "4회 / 50%", "컴퓨터", "빈 자리", "입장하는 중"].forEach(function (want) { if (text.indexOf(want) < 0) bad.push("화면에 없음: " + want); });
    V.view.reset();
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "랜덤 방 맵 이름 '" + name + "', 승률·캐릭터 표시");
  });
  var TRIALG = "동시 밴·한 명만 맞는 판정";
  function withTrialDraft(aiPositions, fn) {
    var TR = api.TRIAL, services = DR.services, liveDraft = DR, liveView = services.draftView, draftScreen = document.getElementById("scrDraft"), nowBefore = services.screens.now;
    DR = TR.make(TR.Draft);
    TR.use("draft", DR);
    var view = TR.make(TR.View);
    TR.use("draftView", view);
    try { return withDraft(aiPositions, function (S) { S.view = view; S.services = services; return fn(S); }); }
    finally {
      DR = liveDraft; TR.use("draft", liveDraft); TR.use("draftView", liveView); services.screens.now = nowBefore;
      draftScreen.classList.remove("sharedBan"); draftScreen.classList.remove("specDraft"); view.banReveal.root.remove(); view.banList.root.remove();
      document.getElementById("specDraftBody").hidden = true;
    }
  }
  function banAs(S, seat, c) { S.as(seat); DR.draftPick(c); return S.room.draft.bans && S.room.draft.bans[seat]; }
  run(TRIALG, "수치: v8 패치 값이 능력치 표에 그대로 들어 있는가", function (done) {
    var C = api.CHARS, U = api.ULT, now = [C.ranger.hp, C.ranger.dmg, C.knight.hp, C.rogue.hp, U.lnDmg, U.cuBoomDmg, C.mage.burn.tickDmg, U.frFreezeDmg, U.dmStrikeDmg, U.mkDmg, C.sniper.dmg, C.engineer.dmg, U.trGauge, U.trSelfGauge, U.dmStrikeFighterDmg, U.smHp].join(), want = "150,18,430,170,60,55,3,40,35,36,35,10,0.5,1,80,100";
    done(now === want ? "pass" : "fail", now === want ? now : now + " (기대 " + want + ")");
  });
  run(TRIALG, "방 섞임 막기: 서로 다른 서버의 방에는 못 들어가고, 이어하기 기록도 따로 두는가", function (done) {
    var bad = [], server = api.TRIAL.server, on = api.TRIAL.active, room = server.markRoom({});
    if (serverFits.call(server, null) === on || serverFits.call(server, true) !== on) bad.push("방 표시 판정이 틀림");
    if (!!room.trial !== on) bad.push("새 방 표시 " + room.trial);
    if (/_trial$/.test(api.RESUME_KEY) !== on || /_trial$/.test(api.SEAT_KEY) !== on) bad.push("이어하기 이름 " + api.RESUME_KEY + "·" + api.SEAT_KEY);
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "표시 " + room.trial + ", " + api.SEAT_KEY);
  });
  class ShotClaimCheck {
    static ULTS = [["wraith", "hook"], ["hitman", "execute"], ["sniper", "giant"]];
    during(fn) {
      try { return fn(); } finally { api.TRIAL.claims.service.forget(); }
    }
    cast(char, foes) {
      var y = OPEN_Y.testfield, list = [{ id: "sh", team: "blue", char: char, x: 300, y: y, gauge: api.GAUGE_MAX }].concat(foes.map(function (f) { return { id: f.id, team: "red", char: f.char || "warrior", x: 300 + f.dx, y: y + (f.dy || 0), angle: Math.PI }; }));
      var W = world("testfield", list), hp0 = {};
      foes.forEach(function (f) { hp0[f.id] = W.ent(f.id).hp; });
      api.useUlt(W.ent("sh"), 0);
      W.shotId = function () { return Object.keys(api.MATCH.remoteShots).filter(function (id) { return api.MATCH.remoteShots[id].d.isSkill; })[0]; };
      W.untilShot = function () { for (var i = 0; i < 80 && !W.shotId(); i++) W.step(16); return W.shotId(); };
      W.hurt = function () { return foes.filter(function (f) { return W.ent(f.id).hp < hp0[f.id]; }).map(function (f) { return f.id; }).join(); };
      return W;
    }
    each(fn) { var bad = [], self = this;
      ShotClaimCheck.ULTS.forEach(function (u) { self.during(function () { var why = fn(u[0], u[1]); if (why) bad.push(u[1] + ": " + why); }); });
      return bad;
    }
    holdAnswers(W) { var answers = [], plain = W.room.ref.child;
      W.room.ref.child = function (p) { var node = plain(p);
        if (p.indexOf("shotClaims/") === 0) node.transaction = function () { return { then: function (ok, fail) { answers.push({ ok: ok, fail: fail }); } }; };
        return node;
      };
      return answers;
    }
  }
  function claimCase(name, fn) {
    run(TRIALG, "한 명만 맞는 판정(사슬 갈고리·처형·거대 탄환): " + name, function (done) {
      var check = new ShotClaimCheck(), bad = check.each(function (char, key) { return fn(check, char, key); });
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "세 스킬 모두 맞음");
    });
  }
  claimCase("겹쳐 선 두 명 중 먼저 닿은 한 명만 맞는가", function (C, char) {
    var W = C.cast(char, [{ id: "back", dx: 210 }, { id: "front", dx: 190 }]); W.untilShot(); W.step(900);
    return W.hurt() === "front" ? "" : "맞은 사람 [" + W.hurt() + "]";
  });
  claimCase("다른 기기가 먼저 맞았다고 등록했으면 이 기기에서는 아무도 안 맞는가", function (C, char) {
    var W = C.cast(char, [{ id: "foe", dx: 260 }]), id = W.untilShot();
    if (!id) return "투사체 없음";
    api.TRIAL.claims.service.onTaken(id, { v: "someone", t: W.t() }); W.step(900);
    return W.hurt() === "" ? "" : "맞은 사람 " + W.hurt();
  });
  claimCase("화면에서만 앞사람에게 닿아 사라졌어도 실제로 닿은 사람은 맞는가", function (C, char) {
    var W = C.cast(char, [{ id: "foe", dx: 260 }]), id = W.untilShot();
    if (!id) return "투사체 없음";
    api.MATCH.remoteShots[id].gone = true; W.step(900);
    return W.hurt() === "foe" ? "" : "안 맞음";
  });
  claimCase("화면에서 엉뚱한 사람에게 터졌으면 실제로 맞은 사람에게 한 번 더 터지고, 맞게 터졌으면 다시 터지지 않는가", function (C, char) {
    var bad = [];
    [["other", "foe"], ["foe", ""]].forEach(function (row) {
      var W = C.cast(char, [{ id: "foe", dx: 260 }, { id: "other", dx: 200, dy: 200 }]), id = W.untilShot(), system = api.TRIAL.claims.projectiles, shown = [];
      if (!id) { bad.push("투사체 없음"); return; }
      system.showImpact = function (p, T) { shown.push(T.id); };
      try {
        system.showStop(api.MATCH.remoteShots[id], W.ent(row[0]), W.t());
        api.TRIAL.claims.service.onTaken(id, { v: "foe", t: W.t() }); W.step(300);
      } finally { delete system.showImpact; }
      var want = [row[0]].concat(row[1] || []).join();
      if (shown.join() !== want) bad.push("터진 곳 [" + shown + "], 기대 [" + want + "]");
    });
    return bad.join(", ");
  });
  claimCase("등록 답을 기다리는 동안에는 피해가 없고, 이겼을 때만 피해가 들어가는가(진 경우·답이 없는 경우·새 경기는 없음)", function (C, char) {
    var bad = [], endings = { "이김": function (a) { a.ok({ committed: true }); }, "짐": function (a) { a.ok({ committed: false }); }, "실패": function (a) { a.fail(new Error("x")); }, "답 없음": function () {},
      "너무 늦음": function (a, W) { W.step(1500); a.ok({ committed: true }); }, "새 경기": function (a) { api.TRIAL.claims.service.forget(); a.ok({ committed: true }); } };
    Object.keys(endings).forEach(function (name) {
      var W = C.cast(char, [{ id: "foe", dx: 220 }]), answers = C.holdAnswers(W);
      W.untilShot(); W.step(500);
      if (answers.length !== 1) { bad.push(name + " 등록 " + answers.length + "번"); return; }
      if (W.hurt()) bad.push(name + " 답 전에 피해");
      endings[name](answers[0], W); W.step(300);
      if ((W.hurt() === "foe") !== (name === "이김")) bad.push(name + " 결과 [" + W.hurt() + "]");
    });
    return bad.join(", ");
  });
  claimCase("방패가 막으면 뒤에 선 사람이 안 맞고, 화면에서 사라진 투사체도 막는가", function (C, char) {
    var bad = [];
    [false, true].forEach(function (gone) {
      var W = C.cast(char, [{ id: "foe", dx: 330 }, { id: "sd", char: "shielder", dx: 240 }]), sd = W.ent("sd");
      sd.guardAng = Math.PI; sd.guarding = true;
      var id = W.untilShot(); if (id && gone) api.MATCH.remoteShots[id].gone = true;
      W.step(900);
      if (W.hurt().indexOf("foe") >= 0) bad.push((gone ? "사라진 뒤 " : "") + "뒤 사람이 맞음");
    });
    return bad.join(", ");
  });
  function rogueSlashWorld() {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "rg", team: "blue", char: "rogue", x: 300, y: y, gauge: 0 }, { id: "foe", team: "red", char: "warrior", x: 370, y: y }]);
    var rg = W.ent("rg"), foe = W.ent("foe"), c = api.CHARS.rogue;
    return { rg: rg, slashTwice: function () {
      var hp0 = foe.hp, gauge0 = rg.gauge;
      rg.cdUntil = 0; api.fireBasic(rg, angleTo(rg, foe));
      W.step(c.hitGap * c.hits + 400);
      return { lost: hp0 - foe.hp, gained: rg.gauge - gauge0 };
    } };
  }
  run(GAUGE, "은신자 근접 2연 베기: 두 번 다 맞아도 게이지는 한 번(+4)만 차고, 새로 시작한 다음 2연 베기에서 다시 한 번 차는가", function (done) {
    var S = rogueSlashWorld(), c = api.CHARS.rogue, first = S.slashTwice(), second = S.slashTwice(), once = api.roleGauge("rogue");
    var ok = once === 4 && [first, second].every(function (r) { return r.lost === c.dmg * c.hits && r.gained === once; });
    done(ok ? "pass" : "fail", "첫 2연 베기 피해 " + first.lost + "·게이지 +" + first.gained + ", 다음 2연 베기 피해 " + second.lost + "·게이지 +" + second.gained);
  });
  run(GAUGE, "은신자 근접 2연 베기: 베는 순간 시계가 1ms 넘어가도 두 베기를 같은 공격으로 세는가", function (done) {
    var S = rogueSlashWorld(), clock = api.CLOCK, ticks = 0;
    clock.now = function () { return Object.getPrototypeOf(clock).now.call(clock) + (ticks++) * 0.01; };
    var result;
    try { result = S.slashTwice(); } finally { delete clock.now; }
    done(result.gained === api.roleGauge("rogue") ? "pass" : "fail", "게이지 +" + result.gained);
  });
  run(TRIALG, "동시 밴: 6명이 순서 없이 밴하고, 같은 팀끼리는 겹칠 수 없지만 상대 팀과는 겹칠 수 있으며, 모두 끝나면 4초 공개 뒤 블루 1 픽으로 가는가", function (done) {
    withTrialDraft([], function (S) {
      var L = api.CHAR_LIST, bad = [], d = startDraft(S);
      if (DR.draftWaiting(d, 0).length !== 6) bad.push("동시에 밴하는 사람 수 " + DR.draftWaiting(d, 0).length);
      if (banAs(S, "r3", L[0]) !== L[0]) bad.push("레드 3이 먼저 밴 못 함");
      if (banAs(S, "r1", L[0])) bad.push("같은 팀이 겹쳐 밴함");
      if (banAs(S, "b2", L[0]) !== L[0]) bad.push("상대 팀과 겹치는 밴을 못 함");
      banAs(S, "r3", L[9]);
      if (S.room.draft.bans.r3 !== L[0]) bad.push("밴한 뒤 또 바꿈");
      banAs(S, "b1", L[1]); banAs(S, "b3", L[2]); banAs(S, "r1", L[3]);
      if (S.room.draft.step !== 0) bad.push("한 명 남았는데 넘어감");
      banAs(S, "r2", L[1]);
      if (S.room.draft.step !== 1) bad.push("모두 끝났는데 공개로 안 감 " + S.room.draft.step);
      api.setClock(T0 + api.TRIAL.REVEAL_MS - 1); tick();
      if (S.room.draft.step !== 1) bad.push("공개가 일찍 끝남");
      S.as("b1"); DR.draftPick(L[5]);
      if (S.room.draft.picks) bad.push("공개 중에 픽이 들어감");
      api.setClock(T0 + api.TRIAL.REVEAL_MS); tick();
      if (S.room.draft.step !== 2 || S.room.draft.stepAt !== T0 + api.TRIAL.REVEAL_MS) bad.push("공개 뒤 단계 " + S.room.draft.step);
      if (DR.draftBanned(S.room.draft).join() !== [L[1], L[0], L[2], L[3]].join()) bad.push("합친 밴 목록 " + DR.draftBanned(S.room.draft));
      DR.draftPick(L[0]); DR.draftPick(L[3]);
      if (S.room.draft.picks) bad.push("밴된 캐릭터를 고름");
      var order = playOut(S).join(" "), picks = POSITIONS.map(function (k) { return S.room.draft.picks["p" + k]; });
      if (order !== "2:pb1 3:pr1+pr2 4:pb2+pb3 5:pr3") bad.push("픽 순서 " + order);
      if (picks.concat(DR.draftBanned(S.room.draft)).some(function (c, i, all) { return !c || all.indexOf(c) !== i; })) bad.push("밴·픽이 겹침");
      POSITIONS.forEach(function (k) { S.as(k); DR.draftReady(); }); S.as("b1"); finish(S);
      var launched = launchUpdate(S);
      if (!launched || launched.u.bans.length !== 4) bad.push("경기 시작 밴 목록 " + (launched && launched.u.bans));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "2개 겹쳐 4개, 공개 4초, 픽 순서 " + order);
    });
  });
  run(TRIALG, "동시 밴 시간 초과: 고민 중이던 캐릭터가 밴되고, 팀원과 겹치거나 고르지 않았으면 밴 없음이며, 나간 선수는 기다리지 않고 AI 는 2.5초 뒤 밴하는가", function (done) {
    withTrialDraft(["b3"], function (S) {
      var L = api.CHAR_LIST, bad = []; startDraft(S);
      delete S.players.pr3; S.room.draft.gone = { pr3: true };
      delete S.players.pr2;
      S.as("b1"); DR.draftHover(L[4]); S.as("b2"); DR.draftHover(L[4]); S.as("r1"); DR.draftHover(L[4]);
      S.as("b1"); api.setClock(T0 + api.DRAFT_AI_MS); withSeed(3, tick);
      var bans = S.room.draft.bans || {};
      if (!bans.b3 || Object.keys(bans).length !== 1) bad.push("AI 만 먼저 밴해야 함 " + JSON.stringify(bans));
      api.setClock(T0 + api.DRAFT_STEP_MS); withSeed(4, tick);
      bans = S.room.draft.bans;
      if (bans.b1 !== L[4] && bans.b3 !== L[4]) bad.push("고민 중이던 밴 " + bans.b1);
      if (bans.b2 !== api.NO_BAN) bad.push("팀원과 겹친 고민 " + bans.b2);
      if (bans.r1 !== L[4]) bad.push("상대 팀 고민 " + bans.r1);
      if (bans.r2 !== api.NO_BAN) bad.push("끊긴 선수 " + bans.r2);
      if (bans.r3) bad.push("나간 선수의 밴 " + bans.r3);
      if (S.room.draft.step !== 1) bad.push("공개로 안 넘어감 " + S.room.draft.step);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : JSON.stringify(bans));
    });
  });
  run(TRIALG, "동시 밴 비밀: 밴하는 동안 상대 팀 밴은 화면 어디에도 없고 팀원 밴은 보이며, 관전자에게는 끝난 수만 보이다가 공개 때 모두 보이는가", function (done) {
    withTrialDraft([], function (S) {
      var L = api.CHAR_LIST, bad = [], root = document.getElementById("scrDraft"); startDraft(S);
      function name(c) { return api.CHARS[c].name; }
      function draw(seat) { S.as(seat); S.services.screens.now = "draft"; S.view.renderDraft(); }
      function seen(c) { var card = root.querySelector('#dfChars .dfCard[data-c="' + c + '"]'); return !!card && card.classList.contains("banned"); }
      function seatText(id) { return document.getElementById(id).textContent; }
      banAs(S, "b1", L[0]); banAs(S, "r1", L[1]);
      S.as("r2"); DR.draftHover(L[2]);
      draw("b2");
      if (!seen(L[0]) || seatText("dfBlue").indexOf(name(L[0]) + " 밴") < 0) bad.push("팀원 밴이 안 보임");
      if (seen(L[1]) || seatText("dfRed").indexOf(name(L[1])) >= 0 || seatText("dfRed").indexOf(name(L[2])) >= 0) bad.push("상대 밴이 보임");
      if (seatText("dfRed").indexOf("밴 완료") < 0) bad.push("상대가 끝났는지 안 보임");
      if (S.view.banList.root.textContent.indexOf("2 / 6") < 0) bad.push("끝난 수 " + S.view.banList.root.textContent);
      draw("spectator");
      var spec = seatText("specDraftBody") + S.view.banList.root.textContent;
      if ([L[0], L[1], L[2]].some(function (c) { return spec.indexOf(name(c)) >= 0; }) || spec.indexOf("밴 완료") < 0) bad.push("관전 화면에 밴이 새거나 완료 표시가 없음");
      if (!S.view.banReveal.root.hidden) bad.push("공개 화면이 미리 뜸");
      banAs(S, "b2", L[3]); banAs(S, "b3", L[4]); banAs(S, "r2", L[0]); banAs(S, "r3", L[5]);
      draw("spectator");
      var reveal = S.view.banReveal.root;
      if (reveal.hidden || reveal.querySelectorAll(".brCard").length !== 6 || reveal.textContent.indexOf("선수r1") < 0) bad.push("관전 공개 화면");
      draw("b1");
      if (reveal.hidden || reveal.textContent.indexOf(name(L[1])) < 0 || reveal.querySelector(".brNick")) bad.push("선수 공개 화면");
      api.setClock(T0 + api.TRIAL.REVEAL_MS); tick(); draw("b1");
      if (!reveal.hidden || S.view.banList.root.querySelectorAll(".banChip").length !== 5) bad.push("밴 목록 " + S.view.banList.root.textContent);
      if (!seen(L[1]) || !seen(L[5])) bad.push("공개 뒤 캐릭터 칸 밴 표시");
      if (root.querySelectorAll("#dfSteps span").length !== 5) bad.push("단계 표시 수");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "상대 밴 숨김, 공개 6장, 겹침 1개를 합쳐 목록 5개");
    });
  });
  run(TRIALG, "AI 만 있는 동시 밴 50판: 끝까지 진행되고 밴 3~6개와 픽 6개가 겹치지 않으며 같은 팀 밴도 겹치지 않는가", function (done) {
    var bad = [];
    for (var seed = 1; seed <= 50 && bad.length < 3; seed++) withTrialDraft(POSITIONS, function (S) { withSeed(seed, function () {
      startDraft(S);
      var clock = T0, guard = 0;
      while (!DR.draftDone(S.room.draft) && guard++ < 40) { clock += api.DRAFT_AI_MS; api.setClock(clock); tick(); }
      var d = S.room.draft, banned = DR.draftBanned(d), all = POSITIONS.map(function (k) { return (d.picks || {})["p" + k]; }).concat(banned);
      if (!DR.draftDone(d) || banned.length < 3 || banned.length > 6 || DR.teamBanned(d, "b").length !== 3 || DR.teamBanned(d, "r").length !== 3 || all.some(function (c, i) { return !c || all.indexOf(c) !== i; })) bad.push("시드 " + seed + ": " + all);
    }); });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "50판 모두 정상");
  });
  run(TRIALG, "모의밴픽: 밴 6번(팀 안 겹침 금지, 상대 팀과 겹침 허용) 뒤 픽 6번으로 끝나고 되돌리기가 되는가", function (done) {
    withTrialDraft([], function () {
      var M = api.TRIAL.make(api.TRIAL.MockDraft), L = M.left(), bad = [];
      M.choose(L[0]);
      if (M.choose(L[0])) bad.push("같은 팀 겹침");
      M.choose(L[1]); M.choose(L[2]);
      if (M.waiting().join() !== "r1" || !M.choose(L[0])) bad.push("상대 팀 겹침 " + M.waiting());
      M.choose(L[3]); M.choose(L[4]);
      if (M.isBanStep() || M.waiting().join() !== "b1" || M.banned().length !== 5) bad.push("밴 뒤 " + M.waiting() + " " + M.banned().length);
      M.undo();
      if (M.waiting().join() !== "r3") bad.push("되돌리기 " + M.waiting());
      M.choose(L[4]);
      for (var i = 0; i < 6; i++) if (!M.choose(M.left()[0])) bad.push("픽 " + i);
      if (!M.done()) bad.push("안 끝남");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "밴 6번(5종)·픽 6번");
    });
  });

  run(DRAFTG, "진행 순서: 밴 2단계 뒤 픽 4단계(블루 1 → 레드 1·2 → 블루 2·3 → 레드 3), 단계 이름이 맞는가", function (done) {
    var kinds = STEPS.map(function (s) { return s.ban ? "밴" : "픽"; }).join(","), sides = STEPS.map(function (s, i) { return DR.stepSide(i); }).join("");
    var labels = STEPS.map(function (s, i) { return api.DRAFT_VIEW.draftStepLabel(i); }).join(" / ");
    var ok = kinds === "밴,밴,픽,픽,픽,픽" && sides === "brbrbr" && labels === "블루 밴 / 레드 밴 / 블루 1 / 레드 1·2 / 블루 2·3 / 레드 3";
    done(ok ? "pass" : "fail", kinds + " · 진영 " + sides + " · " + labels);
  });

  run(DRAFTG, "드래프트 시작: 팀마다 먼저 들어온 3명이 1·2·3번이 되고 0단계에서 시작하는가", function (done) {
    withDraft([], function (S) {
      S.players.pr1.joinedAt = 9; S.players.pr2.joinedAt = 3; S.players.pr3.joinedAt = 5;
      var extra = { nickname: "넷째", isAI: false, team: "red", joinedAt: 99 };
      S.players.pr4 = extra;
      var d = startDraft(S), u = S.room.updates[0].u;
      var seq = ["b1", "b2", "b3", "r1", "r2", "r3"].map(function (k) { return d.seq[k]; }).join(",");
      var ok = seq === "pb1,pb2,pb3,pr2,pr3,pr1" && d.step === 0 && u.status === "draft" && u.roster === null && !!u.arena;
      done(ok ? "pass" : "fail", "자리 순서 " + seq + ", 단계 " + d.step + ", 방 상태 " + u.status);
    });
  });

  run(DRAFTG, "한 판 끝까지: 차례가 아닌 선수·이미 밴·고른 캐릭터·없는 캐릭터는 거부되고 결과 6픽 2밴이 겹치지 않는가", function (done) {
    withDraft([], function (S) {
      var L = api.CHAR_LIST, bad = [];
      startDraft(S);
      S.as("r2"); DR.draftPick(L[0]);
      if (S.room.draft.bans) bad.push("차례가 아닌 선수의 밴이 들어감");
      S.as("b1"); DR.draftPick("없는캐릭터");
      if (S.room.draft.bans) bad.push("없는 캐릭터가 들어감");
      DR.draftPick(L[0]);
      if (S.room.draft.step !== 1 || S.room.draft.bans.b !== L[0]) bad.push("블루 밴이 안 들어감");
      S.as("r1"); DR.draftPick(L[0]);
      if (S.room.draft.bans.r) bad.push("이미 밴한 캐릭터를 또 밴함");
      DR.draftPick(L[1]);
      S.as("b1"); DR.draftPick(L[0]); DR.draftPick(L[1]);
      if (S.room.draft.picks) bad.push("밴된 캐릭터를 고름");
      DR.draftPick(L[2]);
      S.as("r1"); DR.draftPick(L[2]);
      if (S.room.draft.picks.pr1) bad.push("이미 고른 캐릭터를 또 고름");
      DR.draftPick(L[3]);
      S.as("r2"); DR.draftPick(L[3]);
      if (S.room.draft.picks.pr2) bad.push("같은 단계 동료가 고른 캐릭터를 또 고름");
      DR.draftPick(L[4]);
      if (S.room.draft.step !== 4) bad.push("레드 1·2 가 끝났는데 다음 단계로 안 넘어감(" + S.room.draft.step + ")");
      var order = playOut(S), d = S.room.draft, picked = POSITIONS.map(function (k) { return d.picks["p" + k]; });
      var all = picked.concat([d.bans.b, d.bans.r]);
      if (!DR.draftDone(d)) bad.push("끝나지 않음");
      if (all.filter(function (c, i) { return all.indexOf(c) !== i; }).length) bad.push("겹치는 캐릭터 있음: " + all.join(","));
      if (all.some(function (c) { return L.indexOf(c) < 0; })) bad.push("고를 수 없는 캐릭터가 들어감");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "밴 " + d.bans.b + "·" + d.bans.r + ", 픽 " + picked.join(",") + ", 남은 단계 " + order.join(" ") + " 까지 거부 규칙 모두 지킴");
    });
  });

  run(DRAFTG, "차례 순서: 한 단계의 선수가 모두 골라야 다음 단계 대기자가 바뀌는가", function (done) {
    withDraft([], function (S) {
      startDraft(S);
      var order = playOut(S).join(" ");
      done(order === "0:pb1 1:pr1 2:pb1 3:pr1+pr2 4:pb2+pb3 5:pr3" ? "pass" : "fail", order);
    });
  });

  run(DRAFTG, "직접 나간(방 나가기) 선수의 차례(혼자 맡은 단계, 둘 다 나간 단계)는 건너뛰는가", function (done) {
    withDraft([], function (S) {
      startDraft(S);
      delete S.players.pr1; S.room.draft.gone = { pr1: true };
      S.as("b1"); DR.draftPick(api.CHAR_LIST[0]);
      var afterBan = S.room.draft.step, skippedBan = !S.room.draft.bans.r;
      S.as("b1"); DR.draftPick(api.CHAR_LIST[1]);
      var afterBluePick = S.room.draft.step;
      delete S.players.pr2; S.room.draft.gone.pr2 = true;
      DR.draftSettle(S.room.draft, T0 + 1);
      var ok = afterBan === 2 && skippedBan && afterBluePick === 3 && S.room.draft.step === 4;
      done(ok ? "pass" : "fail", "레드 1이 나간 뒤 블루 밴 끝나고 단계 " + afterBan + "(기대 2), 블루 픽 뒤 " + afterBluePick + "(기대 3), 레드 2도 나가면 " + S.room.draft.step + "(기대 4)");
    });
  });

  run(DRAFTG, "시간 초과: 고민 중이던(hover) 캐릭터가 밴·픽되고, 아무것도 안 골랐으면 밴 없음·무작위 픽인가", function (done) {
    withDraft([], function (S) {
      var L = api.CHAR_LIST, bad = [], d = startDraft(S);
      S.as("b1"); DR.draftHover(L[5]);
      api.setClock(T0 + api.DRAFT_STEP_MS - 1); tick();
      if (S.room.draft.step !== 0) bad.push("시간이 남았는데 자동으로 골라짐");
      api.setClock(T0 + api.DRAFT_STEP_MS); tick();
      if (S.room.draft.bans.b !== L[5]) bad.push("시간 초과 밴이 hover 가 아님: " + S.room.draft.bans.b);
      if (S.room.draft.step !== 1) bad.push("다음 단계로 안 넘어감");
      api.setClock(T0 + 2 * api.DRAFT_STEP_MS); tick();
      if (S.room.draft.bans.r !== api.NO_BAN) bad.push("고민한 캐릭터 없이 시간 초과면 '밴 없음' 이어야 함: " + S.room.draft.bans.r);
      if (DR.draftBanned(S.room.draft).length !== 1) bad.push("밴 없음이 밴 목록에 들어감");
      api.setClock(T0 + 3 * api.DRAFT_STEP_MS); withSeed(11, tick);
      var pick1 = S.room.draft.picks && S.room.draft.picks.pb1;
      if (!pick1 || L.indexOf(pick1) < 0 || pick1 === L[5]) bad.push("무작위 픽이 올바르지 않음: " + pick1);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "밴 " + L[5] + " → 밴 없음 → 무작위 픽 " + pick1);
    });
  });

  run(DRAFTG, "AI 밴: 20판을 채운 캐릭터의 승률 상위 5명 중에서만 무작위로 밴하는가", function (done) {
    var B = api.DRAFT_BAN, saved = B.rates, bad = [], seen = {};
    var left = api.CHAR_LIST.filter(function (c) { return api.DRAFT.services.draftAi.roleOf(c) !== "fighter"; });
    try {
      B.rates = {};
      left.forEach(function (c, i) { B.rates[c] = { rate: 0.9 - i * 0.02, games: i === 0 ? 19 : 20 }; });
      var allowed = left.slice(1, 6);
      withSeed(7, function () { for (var i = 0; i < 200; i++) seen[B.choose(left)] = 1; });
      Object.keys(seen).forEach(function (c) { if (allowed.indexOf(c) < 0) bad.push("순위 밖 밴: " + c); });
      if (Object.keys(seen).length !== 5) bad.push("나온 캐릭터 수 " + Object.keys(seen).length);
    } finally { B.rates = saved; }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "19판은 제외, 상위 5명이 모두 나옴");
  });

  run(DRAFTG, "AI 자동 선택:2.5초가 지나야 움직이고, AI 는 밴 없음 없이 남은 캐릭터 중에서 고르는가", function (done) {
    withDraft(["b1", "r1"], function (S) {
      var bad = [];
      startDraft(S);
      api.setClock(T0 + api.DRAFT_AI_MS - 1); tick();
      if (S.room.draft.bans) bad.push("AI 가 너무 일찍 고름");
      api.setClock(T0 + api.DRAFT_AI_MS); withSeed(5, tick);
      var banB = S.room.draft.bans && S.room.draft.bans.b;
      if (!banB || banB === api.NO_BAN || api.CHAR_LIST.indexOf(banB) < 0) bad.push("AI 밴이 올바르지 않음: " + banB);
      api.setClock(T0 + 2 * api.DRAFT_AI_MS); withSeed(6, tick);
      var banR = S.room.draft.bans.r;
      if (!banR || banR === api.NO_BAN || banR === banB) bad.push("레드 AI 밴이 올바르지 않음: " + banR);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "AI 밴 " + banB + "·" + banR);
    });
  });

  run(DRAFTG, "AI 만 있는 드래프트 50판: 6픽 2밴이 항상 서로 다르고 고를 수 있는 캐릭터뿐인가", function (done) {
    var bad = [];
    for (var seed = 1; seed <= 50 && bad.length < 3; seed++) {
      withDraft(POSITIONS, function (S) {
        withSeed(seed, function () {
          startDraft(S);
          var clock = T0, guard = 0;
          while (!DR.draftDone(S.room.draft) && guard++ < 30) { clock += api.DRAFT_AI_MS; api.setClock(clock); tick(); }
          var d = S.room.draft, all = POSITIONS.map(function (k) { return d.picks["p" + k]; }).concat([d.bans.b, d.bans.r]);
          if (!DR.draftDone(d)) bad.push("시드 " + seed + ": 끝나지 않음");
          else if (all.filter(function (c, i) { return all.indexOf(c) !== i; }).length || all.some(function (c) { return api.CHAR_LIST.indexOf(c) < 0; })) bad.push("시드 " + seed + ": " + all.join(","));
        });
      });
    }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "50판 모두 겹침·잘못된 캐릭터 없음");
  });

  function tradeScenario(aiPositions, fn) {
    withDraft(aiPositions, function (S) { startDraft(S); playOut(S); fn(S); });
  }
  run(DRAFTG, "교환 자격: 같은 팀·둘 다 고른 뒤·둘 다 준비 전·진행 중인 교환 없을 때만 신청되는가", function (done) {
    tradeScenario([], function (S) {
      var bad = [], d = S.room.draft;
      S.as("b2");
      if (!DR.canTradeWith(d, "pb3")) bad.push("같은 팀 동료인데 안 됨");
      if (DR.canTradeWith(d, "pr1")) bad.push("상대 팀과 교환됨");
      if (DR.canTradeWith(d, "pb2")) bad.push("자기 자신과 교환됨");
      S.as("b3"); DR.draftReady(); S.as("b2");
      if (DR.canTradeWith(S.room.draft, "pb3")) bad.push("준비 완료한 동료와 교환됨");
      S.as("b3"); DR.draftReady(); S.as("b2");
      if (!DR.canTradeWith(S.room.draft, "pb3")) bad.push("준비를 취소했는데 교환이 안 됨");
      DR.draftTradeAsk("pb3");
      if (!S.room.draft.trade || S.room.draft.trade.from !== "pb2" || S.room.draft.trade.to !== "pb3") bad.push("교환 신청이 안 들어감");
      S.as("b1");
      if (DR.canTradeWith(S.room.draft, "pb2")) bad.push("이미 교환 중인 선수와 또 신청됨");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "동료만, 준비 전에만, 한 번에 하나만 신청됨");
    });
  });
  run(DRAFTG, "교환 수락·거절·취소: 받은 사람만 답하고 신청한 사람만 취소하며, 수락하면 두 선수의 캐릭터가 서로 바뀌는가", function (done) {
    tradeScenario([], function (S) {
      var bad = [], before = JSON.parse(JSON.stringify(S.room.draft.picks));
      S.as("b2"); DR.draftTradeAsk("pb3");
      S.as("b1"); DR.draftTradeAnswer(true);
      if (!S.room.draft.trade) bad.push("제3자의 수락이 먹힘");
      S.as("b3"); DR.draftTradeCancel();
      if (!S.room.draft.trade) bad.push("받은 사람이 취소가 됨");
      S.as("b2"); DR.draftTradeCancel();
      if (S.room.draft.trade) bad.push("신청한 사람이 취소 못 함");
      DR.draftTradeAsk("pb3");
      S.as("b3"); DR.draftTradeAnswer(false);
      var d = S.room.draft;
      if (d.trade || !d.denied || d.denied.to !== "pb2") bad.push("거절 기록이 없음");
      if (JSON.stringify(d.picks) !== JSON.stringify(before)) bad.push("거절했는데 캐릭터가 바뀜");
      S.as("b2");
      if (api.DRAFT_VIEW.draftTradeBoxHtml(d).indexOf("거절") < 0) bad.push("거절 안내가 안 보임");
      api.setClock(T0 + api.DRAFT_STEP_MS * 3);
      if (api.DRAFT_VIEW.draftTradeBoxHtml(d) !== "") bad.push("거절 안내가 안 사라짐");
      api.setClock(T0);
      DR.draftTradeAsk("pb3");
      S.as("b3"); DR.draftTradeAnswer(true);
      d = S.room.draft;
      if (d.trade || d.picks.pb2 !== before.pb3 || d.picks.pb3 !== before.pb2) bad.push("수락했는데 캐릭터가 안 바뀜");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : before.pb2 + " ↔ " + before.pb3 + " 교환 완료, 거절·취소·제3자 규칙 지킴");
    });
  });
  run(DRAFTG, "준비 완료: 시작 전·팀 밖·교환 중인 선수는 못 누르고, 누르면 켜졌다 꺼지며 준비 수가 맞는가", function (done) {
    withDraft([], function (S) {
      var bad = [];
      startDraft(S);
      S.as("b1"); DR.draftReady();
      if (S.room.draft.ready) bad.push("드래프트 중에 준비가 됨");
      playOut(S);
      S.players.pspec = { nickname: "구경꾼", isAI: false, team: "spec", joinedAt: 50 };
      S.as("spec"); DR.draftReady();
      if (S.room.draft.ready) bad.push("선수가 아닌 사람이 준비함");
      S.as("b1"); DR.draftReady(); S.as("r2"); DR.draftReady();
      if (DR.draftReadyCount(S.room.draft) !== 2) bad.push("준비 수 " + DR.draftReadyCount(S.room.draft));
      DR.draftReady();
      if (DR.draftReadyCount(S.room.draft) !== 1) bad.push("다시 눌러도 안 꺼짐");
      S.as("b2"); DR.draftTradeAsk("pb3"); DR.draftReady();
      if (S.room.draft.ready.pb2) bad.push("교환 중인데 준비됨");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "준비 켜기·끄기·제한 모두 맞음, 사람 수 " + DR.draftHumans(S.room.draft).length);
    });
  });
  run(DRAFTG, "AI 와 교환: 신청 후 1.2초가 지나야 AI 가 수락하고, 신청 중 선수가 나가면 교환이 사라지는가", function (done) {
    tradeScenario(["b3"], function (S) {
      var bad = [], before = JSON.parse(JSON.stringify(S.room.draft.picks)), t = T0;
      S.as("b2"); api.setClock(t); DR.draftTradeAsk("pb3");
      api.setClock(t + api.DRAFT_AI_TRADE_MS - 1); finish(S);
      if (!S.room.draft.trade) bad.push("AI 가 너무 일찍 수락함");
      api.setClock(t + api.DRAFT_AI_TRADE_MS); finish(S);
      var d = S.room.draft;
      if (d.trade || d.picks.pb2 !== before.pb3 || d.picks.pb3 !== before.pb2) bad.push("AI 가 수락해서 캐릭터가 안 바뀜");
      S.as("b1"); DR.draftTradeAsk("pb2");
      if (!S.room.draft.trade) bad.push("두 번째 교환 신청이 안 됨");
      delete S.players.pb2;
      finish(S);
      if (S.room.draft.trade) bad.push("선수가 나갔는데 교환이 남음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "AI 수락 1.2초 뒤, 이탈 시 교환 취소");
    });
  });
  run(DRAFTG, "게임 시작: 사람이 모두 준비해야 한 번만 시작하고 로스터·밴이 맞게 들어가는가", function (done) {
    tradeScenario(["b3", "r3"], function (S) {
      var bad = [], humans = DR.draftHumans(S.room.draft), picks = JSON.parse(JSON.stringify(S.room.draft.picks)), banned = DR.draftBanned(S.room.draft);
      finish(S);
      if (launchUpdate(S)) bad.push("아무도 준비 안 했는데 시작함");
      humans.slice(0, humans.length - 1).forEach(function (id) { S.as(id.slice(1)); DR.draftReady(); });
      finish(S);
      if (launchUpdate(S)) bad.push("한 명이 준비 안 했는데 시작함");
      S.as(humans[humans.length - 1].slice(1)); DR.draftReady();
      var lastDraft = JSON.parse(JSON.stringify(S.room.draft));
      finish(S);
      var launched = launchUpdate(S), count = updatedCount(S);
      if (!launched) { done("fail", "모두 준비했는데 시작 안 함 / " + bad.join(" / ")); return; }
      finish(S, lastDraft);
      if (updatedCount(S) !== count) bad.push("시작을 두 번 보냄");
      var u = launched.u;
      if (u.draft !== null && u.draft !== undefined) bad.push("시작할 때 드래프트가 지워지지 않음");
      POSITIONS.forEach(function (k) { var r = u.roster["p" + k]; if (!r || r.c !== picks["p" + k] || r.team !== (k.charAt(0) === "b" ? "blue" : "red")) bad.push(k + " 로스터가 픽과 다름"); });
      if (JSON.stringify(u.bans) !== JSON.stringify(banned)) bad.push("밴 목록이 다름");
      if (!(u.startAt > 0)) bad.push("시작 시각이 없음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "사람 " + humans.length + "명 모두 준비 후 한 번만 시작, 로스터 6명·밴 " + banned.length + "개, 상태 " + u.status);
    });
  });

  run(DRAFTG, "연결이 끊긴 선수: 차례를 바로 건너뛰지 않고 제한 시간까지 기다렸다 고민 중이던 캐릭터·밴 없음으로 정하고, 돌아오면 직접 고를 수 있는가", function (done) {
    withDraft([], function (S) {
      var bad = [], L = api.CHAR_LIST;
      startDraft(S);
      if (!S.room.draft.names || S.room.draft.names.pr1 !== "선수r1") bad.push("드래프트에 이름이 안 적힘");
      var saved = S.players.pr1;
      delete S.players.pr1;
      S.as("b1"); DR.draftPick(L[0]);
      if (S.room.draft.step !== 1) bad.push("끊긴 레드 1의 밴 차례를 바로 건너뜀(단계 " + S.room.draft.step + ")");
      api.setClock(T0 + api.DRAFT_STEP_MS - 1); tick();
      if (S.room.draft.step !== 1) bad.push("시간이 남았는데 넘어감");
      api.setClock(T0 + api.DRAFT_STEP_MS + 1); tick();
      if (S.room.draft.step !== 2 || S.room.draft.bans.r !== api.NO_BAN) bad.push("시간 초과 뒤 밴 없음으로 안 넘어감");
      S.as("b1"); DR.draftPick(L[1]);
      S.players.pr1 = saved;
      S.as("r1"); DR.draftPick(L[2]);
      if (!S.room.draft.picks || S.room.draft.picks.pr1 !== L[2]) bad.push("돌아온 선수가 직접 못 고름");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "끊긴 동안 16초 기다림 → 밴 없음, 돌아온 뒤 직접 픽");
    });
  });

  run(DRAFTG, "준비 완료 단계에서 끊긴 선수: 20초 기다리고, 그래도 없으면 그 선수도 명단(roster)·시작 상태에 넣어 시작하며 자리 정보(players)는 만들지 않는가", function (done) {
    tradeScenario([], function (S) {
      var bad = [], picks = JSON.parse(JSON.stringify(S.room.draft.picks)), t = api.CLOCK.now();
      delete S.players.pb2;
      POSITIONS.filter(function (k) { return k !== "b2"; }).forEach(function (k) { S.as(k); DR.draftReady(); });
      S.as("b1");
      finish(S);
      if (S.room.draft.waitFrom !== t) bad.push("기다리기 시작 시각이 안 적힘");
      finish(S);
      if (launchUpdate(S)) bad.push("20초 전에 시작함");
      api.setClock(t + api.DRAFT_ABSENT_WAIT_MS - 1); finish(S);
      if (launchUpdate(S)) bad.push("20초가 안 됐는데 시작함");
      api.setClock(t + api.DRAFT_ABSENT_WAIT_MS); finish(S);
      var launched = launchUpdate(S);
      if (!launched) { done("fail", "20초 뒤에도 시작 안 함 / " + bad.join(" / ")); return; }
      var u = launched.u, r = u.roster.pb2;
      if (!r || r.team !== "blue" || r.c !== picks.pb2 || r.ai || !r.s || r.n !== "선수b2") bad.push("끊긴 선수 로스터가 틀림: " + JSON.stringify(r));
      if (Object.keys(u).some(function (k) { return k.indexOf("players/pb2") === 0; })) bad.push("끊긴 선수의 players 를 만듦");
      var slots = ["pb1", "pb2", "pb3"].map(function (id) { return u.roster[id] && u.roster[id].s; }).sort().join(",");
      if (slots !== "1,2,3") bad.push("블루 자리 번호 " + slots);
      if (Object.keys(u.st).length !== 6) bad.push("시작 상태 " + Object.keys(u.st).length + "개");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "20초 기다린 뒤 시작, 끊긴 선수 로스터 자리 " + r.s + "·캐릭터 " + r.c + "(players 없음)");
    });
  });

  run(DRAFTG, "준비 완료 단계에서 끊겼다 돌아오면 기다림이 풀리고, 돌아온 선수까지 준비해야 시작하는가", function (done) {
    tradeScenario([], function (S) {
      var bad = [], saved = S.players.pr3;
      delete S.players.pr3;
      POSITIONS.filter(function (k) { return k !== "r3"; }).forEach(function (k) { S.as(k); DR.draftReady(); });
      S.as("b1"); finish(S);
      if (!S.room.draft.waitFrom) bad.push("기다리기가 시작 안 됨");
      S.players.pr3 = saved;
      finish(S);
      if (S.room.draft.waitFrom) bad.push("돌아왔는데 기다리기가 안 풀림");
      api.setClock(api.CLOCK.now() + api.DRAFT_ABSENT_WAIT_MS + 1); finish(S);
      if (launchUpdate(S)) bad.push("돌아온 선수가 준비 안 했는데 시작함");
      S.as("r3"); DR.draftReady(); S.as("b1"); finish(S);
      if (!launchUpdate(S)) bad.push("모두 준비했는데 시작 안 함");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "기다림 풀림 → 돌아온 선수 준비 후 시작");
    });
  });

  run(DRAFTG, "다시 들어오기: 경기 중이면 로스터 자리·캐릭터로, 로스터에 없으면 관전자로, 밴픽 중 방 코드로 들어오면 닉네임으로 밴픽 자리를 되찾는가", function (done) {
    var SE = api.SEATS, bad = [];
    var last = { nickname: "가", team: "blue", slot: 3, characterType: "mage", isAI: false };
    var live = { status: "playing", mode: "cup", roster: { me: { team: "red", c: "knight", s: 2, ai: false, n: "가" } } };
    var a = SE.returnRecord(live, "me", last);
    if (a.team !== "red" || a.slot !== 2 || a.characterType !== "knight") bad.push("경기 중 로스터 자리로 안 돌아감: " + JSON.stringify(a));
    var b = SE.returnRecord({ status: "countdown", mode: "cup", roster: {} }, "me", last);
    if (b.team !== "spec" || b.slot) bad.push("로스터에 없는데 관전자가 아님: " + JSON.stringify(b));
    var c = SE.returnRecord({ status: "draft", mode: "cup", roster: null }, "me", last);
    if (c !== last) bad.push("밴픽 중인데 기록을 바꿈");
    var draftInfo = { status: "draft", mode: "cup", players: { other: {} }, roster: null, draft: { seq: { b1: "other", b2: "old" }, names: { other: "나", old: "가" } } };
    if (!SE.isLive(draftInfo) || !SE.isOpen(draftInfo, "old") || SE.isOpen(draftInfo, "other")) bad.push("밴픽 자리 열림 판정이 틀림");
    if (SE.nickOf(draftInfo, "old") !== "가") bad.push("밴픽 자리 닉네임을 못 읽음");
    var rec = SE.draftRecord(draftInfo, "old", "가");
    if (rec.team !== "blue" || rec.isAI || rec.nickname !== "가") bad.push("밴픽 자리 기록이 틀림: " + JSON.stringify(rec));
    if (SE.isLive({ status: "draft", mode: "pvp", draft: null })) bad.push("드래프트 없는 방을 되찾기 대상으로 봄");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "경기 중 → 로스터 자리, 없으면 관전, 밴픽 중 코드 입장 → 닉네임으로 자리");
  });

  run(DRAFTG, "튕긴 뒤 다시 들어오기: 끊긴 내 선수 정보가 방에 남아 있어도 방 코드로 들어오면 관전이 아니라 내 밴픽·경기 자리를 되찾는가(로그인한 같은 이름만)", function (done) {
    var SE = api.SEATS, bad = [], user = window.PORTAL_USER;
    var ghost = { nickname: "가", isAI: false, team: "blue" };
    var draftInfo = { status: "draft", mode: "cup", players: { old: ghost, other: { nickname: "나", isAI: false, team: "red" } }, roster: null, draft: { seq: { b1: "old", r1: "other" }, names: { old: "가", other: "나" } } };
    var liveInfo = { status: "playing", mode: "cup", players: { old: ghost }, roster: { old: { team: "blue", c: "mage", s: 1, ai: false, n: "가" } } };
    try {
      window.PORTAL_USER = null;
      if (SE.seatFor("12345", draftInfo, "가")) bad.push("로그인 전인데 남은 자리를 가져감");
      window.PORTAL_USER = { uid: "u1", name: "가" };
      if (SE.seatFor("12345", draftInfo, "가") !== "old") bad.push("밴픽 중 남은 내 자리를 못 되찾음");
      if (SE.seatFor("12345", liveInfo, "가") !== "old") bad.push("경기 중 남은 내 자리를 못 되찾음");
      if (SE.seatFor("12345", draftInfo, "다")) bad.push("이름이 다른데 남의 자리를 가져감");
      if (!SE.isOpen(draftInfo, "old", true) || SE.isOpen(draftInfo, "old", false)) bad.push("내 자리 열림 판정이 틀림");
    } finally {
      window.PORTAL_USER = user;
    }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "로그인한 같은 이름이면 남은 밴픽·경기 자리로, 로그인 전·다른 이름은 그대로 관전");
  });

  run(DRAFTG, "밴픽 시작 직전에 끊겨 명단에 없던 선수가 돌아오면 원래 팀의 빈 밴픽 자리로 들어가고, 자리가 없거나 관전자였거나 이미 있으면 들어가지 않는가", function (done) {
    var SE = api.SEATS, bad = [];
    var info = { status: "draft", mode: "cup", players: { a: { nickname: "가" } }, roster: null, draft: { seq: { b1: "a", r1: "x", r2: "y", r3: "z" }, names: { a: "가", x: "나", y: "다", z: "라" } } };
    var late = SE.lateDraftSeat(info, { code: "12345", id: "me", team: "blue", at: 1 });
    if (!late || late.id !== "me" || late.team !== "blue") bad.push("원래 팀(블루) 빈 자리로 못 들어감: " + JSON.stringify(late));
    var full = { status: "draft", mode: "cup", players: {}, roster: null, draft: { seq: { b1: "a", b2: "b", b3: "c" }, names: {} } };
    if (SE.lateDraftSeat(full, { code: "12345", id: "me", team: "blue", at: 1 })) bad.push("3명 다 찬 팀에 들어감");
    if (SE.lateDraftSeat(info, { code: "12345", id: "me", at: 1 })) bad.push("팀 기록이 없는데(관전자였던 사람) 들어감");
    if (SE.lateDraftSeat(info, { code: "12345", id: "a", team: "blue", at: 1 })) bad.push("이미 명단에 있는 사람이 또 들어감");
    if (SE.lateDraftSeat({ status: "playing", mode: "cup", players: {}, draft: info.draft }, { code: "12345", id: "me", team: "blue", at: 1 })) bad.push("밴픽이 아닌데 들어감");
    var key = api.DRAFT.lateSeatKey(info.draft, "blue"), keyRed = api.DRAFT.lateSeatKey(full.draft, "red");
    if (key !== "b2" || keyRed !== "r1") bad.push("빈 자리 키 " + key + "·" + keyRed + " (기대 b2·r1)");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "블루 b2 빈 자리로 입장, 3명 찬 팀·관전자였던 사람·이미 있는 사람·밴픽 아님은 거절");
  });

  run(DRAFTG, "시작을 누른 뒤 끊긴 팀원: 밴픽 명단과 바로 시작하는 방의 로스터에 남고, 직접 나간 사람·다른 이름표로 이미 돌아온 사람은 빠지는가", function (done) {
    var bad = [];
    withDraft([], function (S) {
      delete S.players.pb3; delete S.players.pr2; delete S.players.pr3;
      S.players.back = { nickname: "선수r3", isAI: false, team: "red", joinedAt: 9 };
      S.room.lineup = { pb1: { t: "blue", n: "선수b1" }, pb3: { t: "blue", n: "선수b3", c: "mage" }, pr2: { t: "red", n: "선수r2", x: true }, pr3: { t: "red", n: "선수r3" } };
      var d = startDraft(S);
      if (d.seq.b3 !== "pb3" || d.names.pb3 !== "선수b3") bad.push("끊긴 블루 선수가 밴픽 명단에 없음: " + JSON.stringify(d.seq));
      var red = ["r1", "r2", "r3"].map(function (k) { return d.seq[k]; }).filter(Boolean).sort().join();
      if (red !== "back,pr1") bad.push("레드 명단 " + red + " (기대 back,pr1)");
    });
    withDraft([], function (S) {
      S.room.mode = "pvp";
      POSITIONS.forEach(function (k, i) { S.players["p" + k].characterType = api.CHAR_LIST[i]; S.players["p" + k].slot = (i % 3) + 1; });
      delete S.players.pr3;
      S.room.lineup = { pr3: { t: "red", n: "선수r3", c: "mage" } };
      api.startGame();
      var launch = launchUpdate(S), seat = launch && launch.u.roster && launch.u.roster.pr3;
      if (!seat || seat.team !== "red" || seat.c !== "mage" || seat.ai) bad.push("바로 시작하는 방의 로스터에 끊긴 선수가 없음: " + JSON.stringify(seat));
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "끊긴 선수는 명단에 남고, 직접 나간 사람·이미 돌아온 사람은 제외");
  });

  var STATS = api.STATS;
  function statsFixture() {
    var roster = {}, players = {};
    POSITIONS.forEach(function (k, i) {
      var team = k.charAt(0) === "b" ? "blue" : "red", id = "p" + k;
      players[id] = { nickname: "선수" + k, isAI: false, team: team, slot: (i % 3) + 1, characterType: api.CHAR_LIST[i], joinedAt: i + 1 };
      roster[id] = { team: team, c: api.CHAR_LIST[i], ai: false };
    });
    return { roster: roster, players: players };
  }
  function withStatsEnv(fn) {
    var link = api.setTestLink(false), db = api.setDb(null), previousId = api.myId;
    api.MATCH.bots = {}; api.MATCH.remotes = {}; api.MATCH.me = null; api.MATCH.stateByKey = {};
    try { return fn(); }
    finally {
      api.setTestLink(link); api.setDb(db); api.setMyId(previousId); api.unbindRoom();
      api.MATCH.remotes = {}; api.MATCH.me = null; api.MATCH.stateByKey = {};
    }
  }
  async function withStatsEnvAsync(fn) {
    var link = api.setTestLink(false), db = api.setDb(null), previousId = api.myId;
    api.MATCH.bots = {}; api.MATCH.remotes = {}; api.MATCH.me = null; api.MATCH.stateByKey = {};
    try { return await fn(); }
    finally {
      api.setTestLink(link); api.setDb(db); api.setMyId(previousId); api.unbindRoom();
      api.MATCH.remotes = {}; api.MATCH.me = null; api.MATCH.stateByKey = {};
    }
  }
  function fakeDb(initial) {
    var db = { store: initial || {}, paths: [] };
    db.ref = function (path) {
      return { transaction: function (fn) {
        db.paths.push(path);
        var cur = db.store[path] === undefined ? null : JSON.parse(JSON.stringify(db.store[path])), out = fn(cur);
        if (out === undefined) return Promise.resolve({ committed: false });
        if (db.rejectTaken && Object.keys(out).some(function (k) { return out[k] && out[k].tkPicks !== undefined; })) return Promise.reject(new Error("PERMISSION_DENIED"));
        if (db.rejectSlowScore && Object.keys(out).some(function (k) { return out[k] && out[k].swPicks !== undefined; })) return Promise.reject(new Error("PERMISSION_DENIED"));
        if (db.rejectSkill && Object.keys(out).some(function (k) { return out[k] && out[k].skPicks !== undefined; })) return Promise.reject(new Error("PERMISSION_DENIED"));
        if (db.rejectDraws && Object.keys(out).some(function (k) { return out[k] && out[k].draws !== undefined; })) return Promise.reject(new Error("PERMISSION_DENIED"));
        db.store[path] = out;
        return Promise.resolve({ committed: true });
      } };
    };
    return db;
  }
  function round1(v) { return Math.round(v * 10) / 10; }

  var SKIP_CASES = [
    ["일반 3대3 방(pvp·cup 아님)", "이 모드는", function (F, a) { a.mode = "3v3"; }],
    ["연습 모드", "이 모드는", function (F, a) { a.mode = "practice"; }],
    ["참가자 정보(roster) 없음", "참가자 정보를 못 받아서", function (F, a) { a.roster = null; }],
    ["배포용(테스트) 링크", "배포용(테스트) 링크", function (F, a, env) { env.testLink = true; }],
    ["로스터에 AI 표시", "AI가 함께해서", function (F) { F.roster.pr2.ai = true; }],
    ["참가자 목록에 AI", "AI가 함께해서", function (F) { F.players.pb3.isAI = true; }],
    ["로스터 선수가 참가자 목록에 없음(나감)", "참가자 정보가 맞지", function (F) { delete F.players.pr1; }],
    ["팀이 다름", "참가자 정보가 맞지", function (F) { F.players.pb1.team = "red"; }],
    ["캐릭터가 다름", "참가자 정보가 맞지", function (F) { F.players.pb2.characterType = "zzz"; }],
    ["존재하지 않는 캐릭터", "참가자 정보가 맞지", function (F) { F.roster.pb2.c = "zzz"; F.players.pb2.characterType = "zzz"; }],
    ["슬롯이 없음", "참가자 정보가 맞지", function (F) { delete F.players.pr3.slot; }],
    ["관전 팀이 섞임", "참가자 정보가 맞지", function (F) { F.roster.pr3.team = "spec"; F.players.pr3.team = "spec"; }],
    ["블루 2명·레드 3명", "3명씩", function (F) { delete F.roster.pb3; }],
    ["4대3", "3명씩", function (F) { F.roster.pb4 = { team: "blue", c: api.CHAR_LIST[7], ai: false }; F.players.pb4 = { team: "blue", slot: 1, characterType: api.CHAR_LIST[7], isAI: false }; }]
  ];
  run(STATSG, "저장 제외 판정: 모드·참가자·AI·인원·테스트 링크 " + SKIP_CASES.length + "가지가 정확한 사유로 걸러지는가", function (done) {
    withStatsEnv(function () {
      var bad = [], base = STATS.skipReason("cup", statsFixture().roster, statsFixture().players);
      if (base !== "") bad.push("정상 6명 경기(cup)가 제외됨: " + base);
      if (STATS.skipReason("pvp", statsFixture().roster, statsFixture().players).indexOf("이 모드는") !== 0) bad.push("일반모드(pvp) 경기는 통계에서 빠져야 함");
      if (!STATS.isFullStudentMatch("cup", statsFixture().roster, statsFixture().players)) bad.push("isFullStudentMatch 가 정상 경기를 거름");
      SKIP_CASES.forEach(function (c) {
        var F = statsFixture(), arg = { mode: "cup", roster: F.roster }, env = { testLink: false };
        c[2](F, arg, env);
        api.setTestLink(env.testLink);
        var why = STATS.skipReason(arg.mode, arg.roster, F.players);
        if (why.indexOf(c[1]) < 0) bad.push(c[0] + ": '" + why + "' (기대 '" + c[1] + "')");
        if (STATS.isFullStudentMatch(arg.mode, arg.roster, F.players)) bad.push(c[0] + ": isFullStudentMatch 가 통과시킴");
        api.setTestLink(false);
      });
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "정상 경기만 통과하고 " + SKIP_CASES.length + "가지 사유가 모두 제외됨");
    });
  });

  function endedRoom(F, over) {
    var room = recordingRoom({ mode: "cup", status: "ended", winner: "blue", endedAt: T0 + 5000, roster: F.roster });
    Object.keys(over || {}).forEach(function (k) { room[k] = over[k]; });
    return room;
  }
  function battleStats(n) { return { dmg: 100 * n + 3.3, heal: 10 * n, blocked: 5 * n + 0.04, stunDealt: 2 * n, slowDealt: n, slowWeight: 0.3 * n, assists: n, kills: n + 1, deaths: n }; }
  run(STATSG, "저장 시도 조건: 방이 바뀌었거나 끝나지 않았거나 승패가 없거나 남지 않은 사람이 있으면 저장 안 하고 사유를 남기는가", function (done) {
    withStatsEnv(function () {
      var bad = [], F = statsFixture(), db = fakeDb();
      api.setDb(db);
      var room = endedRoom(F); api.bindRoom(room, F.players);
      STATS.record(recordingRoom({ mode: "cup", status: "ended", winner: "blue", endedAt: T0 + 5000, roster: F.roster }), T0 + 5000, true);
      if (db.paths.length) bad.push("다른 방 결과가 저장됨");
      room.status = "playing"; STATS.record(room, T0 + 5000, true);
      room.status = "ended"; STATS.record(room, T0 + 1, true);
      room.winner = null; STATS.record(room, T0 + 5000, true);
      room.winner = "blue";
      if (db.paths.length) bad.push("끝나지 않았거나 시각·승패가 안 맞는데 저장됨");
      STATS.record(room, T0 + 5000, false);
      var note = room.updates.filter(function (x) { return x.u.statsNote; }).pop();
      if (db.paths.length || !note || note.u.statsNote.indexOf("결과 창까지 남지 않은") < 0) bad.push("남지 않은 사람이 있는데 사유가 안 남음: " + (note && note.u.statsNote));
      F.players.pb1.isAI = true;
      STATS.record(room, T0 + 5000, true);
      note = room.updates.filter(function (x) { return x.u.statsNote; }).pop();
      if (db.paths.length || note.u.statsNote.indexOf("참가자 정보가 맞지") < 0) bad.push("AI 가 있는데 저장되거나 사유가 안 남음");
      F.players.pb1.isAI = false;
      STATS.record(room, T0 + 5000, true);
      if (db.paths.join() !== api.STATS_PATH || api.STATS_PATH !== api.STATS_PATCHES.current.path) bad.push("정상 경기가 현재 패치 저장 경로 " + api.STATS_PATH + " 에 안 들어감: " + db.paths.join());
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "조건이 어긋나면 저장하지 않고, 정상 경기만 " + db.paths[0] + " 에 저장함");
    });
  });
  run(STATSG, "통계 행 만들기와 평균 갱신: 두 경기를 저장하면 픽·승·피해·회복·막은 피해·기절·둔화·둔화 점수·어시스트·킬·죽음이 평균으로 쌓이는가", function (done) {
    withStatsEnv(function () {
      var bad = [], F = statsFixture(), L = api.CHAR_LIST, db = fakeDb(), key = api.STATS_PATH;
      api.setDb(db);
      var room = endedRoom(F, { bans: [L[8], "없는캐릭터"] }); api.bindRoom(room, F.players);
      POSITIONS.forEach(function (k, i) { if (k !== "r3") api.MATCH.remotes["p" + k] = battleStats(i + 1); });
      STATS.save(room, F.players);
      var first = db.store[key];
      room.winner = "red"; room.bans = [L[8]];
      POSITIONS.forEach(function (k, i) { if (k !== "r3") api.MATCH.remotes["p" + k] = battleStats(i + 3); });
      STATS.save(room, F.players);
      var s = db.store[key], c0 = s[L[0]], c5 = s[L[5]];
      if (first.matches !== 1 || s.matches !== 2) bad.push("경기 수 " + first.matches + "→" + s.matches);
      if (s.blue !== 1 || s.red !== 1) bad.push("승패 블루 " + s.blue + "·레드 " + s.red);
      if (c0.picks !== 2 || c0.wins !== 1) bad.push("블루 선수 픽·승 " + c0.picks + "·" + c0.wins);
      if (s[L[3]].picks !== 2 || s[L[3]].wins !== 1) bad.push("레드 선수 픽·승 " + s[L[3]].picks + "·" + s[L[3]].wins);
      var a = battleStats(1), b = battleStats(3);
      var want = { dmg: round1((a.dmg + b.dmg) / 2), heal: round1((a.heal + b.heal) / 2), block: round1((a.blocked + b.blocked) / 2), stun: round1((a.stunDealt + b.stunDealt) / 2),
                   slow: round1((a.slowDealt + b.slowDealt) / 2), assist: round1((a.assists + b.assists) / 2), kills: round1((a.kills + b.kills) / 2), deaths: round1((a.deaths + b.deaths) / 2) };
      Object.keys(want).forEach(function (k) { if (c0[k] !== want[k]) bad.push(L[0] + " " + k + " " + c0[k] + " (기대 " + want[k] + ")"); });
      var wantScore = Math.round((a.slowWeight + b.slowWeight) / 2 * 100) / 100;
      if (c0.slowScore !== wantScore || c0.swPicks !== 2) bad.push("둔화 점수 " + c0.slowScore + "·" + c0.swPicks + " (기대 " + wantScore + "·2)");
      if (c0.ccPicks !== 2 || c0.asPicks !== 2 || c0.kdPicks !== 2) bad.push("평균 분모 ccPicks·asPicks·kdPicks " + c0.ccPicks + "·" + c0.asPicks + "·" + c0.kdPicks);
      if (c5.picks !== 2 || c5.dmg !== 0 || c5.kills !== 0) bad.push("전투 기록이 없는 선수(레드 3)는 0 으로 쌓여야 함: " + JSON.stringify(c5));
      if (s[L[8]].bans !== 2 || s[L[8]].picks !== 0) bad.push("밴 횟수 " + s[L[8]].bans + " (기대 2, 없는 캐릭터 밴은 무시)");
      if (s["없는캐릭터"]) bad.push("없는 캐릭터가 통계에 들어감");
      var gamesBad = L.filter(function (k) { return s[k].games !== 2; });
      if (gamesBad.length) bad.push("선택 가능 판수(games) 가 2가 아닌 캐릭터 " + gamesBad.length + "명");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "2경기 평균·승수·밴·판수가 모두 계산과 같음 (" + L[0] + " 피해 " + c0.dmg + ")");
    });
  });
  run(STATSG, "옛 통계(games 칸 없음)는 지금까지 판수 + 1 로 이어 세고, 새 캐릭터는 1판째로 시작하는가", function (done) {
    withStatsEnv(function () {
      var bad = [], F = statsFixture(), L = api.CHAR_LIST, key = api.STATS_PATH;
      var old = {}; old.matches = 4; old[L[0]] = { picks: 4, wins: 2, dmg: 50, heal: 0 };
      var db = fakeDb(); db.store[key] = old;
      api.setDb(db);
      var room = endedRoom(F); api.bindRoom(room, F.players);
      STATS.save(room, F.players);
      var s = db.store[key];
      if (s[L[0]].games !== 5) bad.push("옛 칸의 판수 " + s[L[0]].games + " (기대 5)");
      if (s[L[1]].games !== 1) bad.push("새 캐릭터 판수 " + s[L[1]].games + " (기대 1)");
      if (s[L[0]].picks !== 5) bad.push("픽 " + s[L[0]].picks);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "옛 4경기 뒤 5판째, 새 캐릭터는 1판째");
    });
  });
  run(STATSG, "무승부 경기는 고른 6명 모두 draws 가 1 오르고, 승패가 난 경기는 draws 칸을 만들지 않는가", function (done) {
    withStatsEnv(function () {
      var bad = [], F = statsFixture(), L = api.CHAR_LIST, key = api.STATS_PATH, db = fakeDb();
      api.setDb(db);
      var room = endedRoom(F); api.bindRoom(room, F.players);
      room.winner = "draw"; STATS.save(room, F.players);
      room.winner = "blue"; STATS.save(room, F.players);
      var s = db.store[key], c0 = s[L[0]], c3 = s[L[3]];
      if (s.matches !== 2 || s.blue !== 1 || s.red !== 0) bad.push("경기 수·승패 " + s.matches + "·" + s.blue + "·" + s.red);
      if (c0.picks !== 2 || c0.wins !== 1 || c0.draws !== 1) bad.push("블루 선수 픽·승·무 " + c0.picks + "·" + c0.wins + "·" + c0.draws);
      if (c3.picks !== 2 || c3.wins !== 0 || c3.draws !== 1) bad.push("레드 선수 픽·승·무 " + c3.picks + "·" + c3.wins + "·" + c3.draws);
      var decided = L.filter(function (k) { return s[k] && s[k].picks && s[k].draws > s[k].picks; });
      if (decided.length) bad.push("draws 가 picks 보다 큼 " + decided.length + "명");
      var winOnly = c0.picks - c0.draws;
      if (winOnly !== 1) bad.push("승패가 난 판 수 " + winOnly + " (기대 1)");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "무승부 판 draws +1·승패 판은 그대로 (" + L[0] + " 승 " + c0.wins + "·무 " + c0.draws + ")");
    });
  });
  run(STATSG, "결과 창 도착 확인(watchDone): 사람이 모두 같은 종료 시각을 쓸 때만 저장하고 구독을 끊는가", function (done) {
    withStatsEnv(function () {
      var bad = [], F = statsFixture(), db = fakeDb();
      var room = endedRoom(F); api.bindRoom(room, F.players);
      api.setDb(null); STATS.watchDone(T0 + 5000);
      if (room.listeners.done) bad.push("db 가 없는데 구독함");
      api.setDb(db); STATS.watchDone(T0 + 5000);
      if (!room.listeners.done) { done("fail", "구독이 안 걸림"); return; }
      var doneMap = {};
      POSITIONS.slice(0, 5).forEach(function (k) { doneMap["p" + k] = T0 + 5000; });
      doneMap.pr3 = T0 + 4000;
      room.listeners.done({ val: function () { return doneMap; } });
      if (db.paths.length) bad.push("한 명이 다른 시각인데 저장됨");
      doneMap.pr3 = T0 + 5000;
      room.listeners.done({ val: function () { return doneMap; } });
      if (db.paths.length !== 1) bad.push("모두 도착했는데 저장 횟수 " + db.paths.length);
      if (room.listeners.done) bad.push("저장 뒤 구독을 안 끊음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "5명 도착·1명 지연 → 대기, 6명 도착 → 저장 1번 후 구독 해제");
    });
  });
  run(STATSG, "저장 중 잠금(holdActive)·결과 창 도착 기록(markStayed)이 조건대로 동작하는가", function (done) {
    withStatsEnv(function () {
      var bad = [], F = statsFixture();
      var room = endedRoom(F, { statsNote: api.STATS_PENDING }); api.bindRoom(room, F.players); api.setMyId("pb2");
      api.setClock(T0 + 5000 + api.STATS_HOLD_MAX_MS - 1);
      if (!STATS.holdActive()) bad.push("저장 중인데 잠기지 않음");
      api.setClock(T0 + 5000 + api.STATS_HOLD_MAX_MS);
      if (STATS.holdActive()) bad.push("최대 시간이 지났는데 계속 잠김");
      api.setClock(T0 + 5001); room.statsNote = "이 경기는 통계에 반영됐어요";
      if (STATS.holdActive()) bad.push("저장이 끝났는데 잠김");
      room.statsNote = api.STATS_PENDING; room.status = "playing";
      if (STATS.holdActive()) bad.push("끝나지 않은 방이 잠김");
      api.unbindRoom();
      if (STATS.holdActive()) bad.push("방이 없는데 잠김");
      api.bindRoom(room, F.players); room.status = "ended";
      STATS.markStayed();
      var mine = room.sets.filter(function (x) { return x.path === "done/pb2"; })[0];
      if (!mine || mine.v !== T0 + 5000) bad.push("결과 창 도착 기록이 안 남음");
      var count = room.sets.length;
      api.setMyId("pspec"); F.players.pspec = { team: "spec", isAI: false, joinedAt: 80 };
      STATS.markStayed();
      delete F.roster.pb3; api.setMyId("pb3"); STATS.markStayed();
      if (room.sets.length !== count) bad.push("선수가 아닌 사람이 도착 기록을 남김");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "잠금 " + api.STATS_HOLD_MAX_MS + "ms, 선수만 도착 기록");
    });
  });

  function clockLink(isHostNow, roomObj) {
    var link = { hostFlag: isHostNow, roomObj: roomObj || null, id: "me" };
    link.isHost = function () { return link.hostFlag; }; link.room = function () { return link.roomObj; }; link.myId = function () { return link.id; };
    return link;
  }
  function withDateNow(clockMs, fn) {
    var real = Date.now, box = { t: clockMs };
    Date.now = function () { return box.t; };
    try { return fn(box); } finally { Date.now = real; }
  }
  function pong(room, a, t, host) { return { key: "me", val: function () { return { a: a, t: t, h: host || room.host }; } }; }

  run(CLOCKG, "서버 시각: 호스트는 서버 오프셋, 참가자는 호스트와 맞춘 값(없으면 서버 오프셋)을 쓰는가", function (done) {
    withDateNow(1e12, function () {
      var bad = [], room = recordingRoom({ host: "H" }), guest = new api.GameClock(clockLink(false, room)), host = new api.GameClock(clockLink(true, room));
      guest.serverOffset = 40; host.serverOffset = 40;
      if (guest.real() !== 1e12 + 40) bad.push("맞추기 전 참가자 " + (guest.real() - 1e12));
      guest.off = 250;
      if (guest.real() !== 1e12 + 250) bad.push("맞춘 뒤 참가자 " + (guest.real() - 1e12));
      host.off = 250;
      if (host.real() !== 1e12 + 40) bad.push("호스트는 맞춘 값을 무시해야 함 " + (host.real() - 1e12));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "참가자 40 → 250, 호스트 40 그대로");
    });
  });
  run(CLOCKG, "왕복이 가장 짧은 표본으로 맞추는가 (onPong: 오프셋 = 호스트 시각 − (보낸 시각+받은 시각)/2)", function (done) {
    withDateNow(0, function (box) {
      var bad = [], room = recordingRoom({ host: "H" }), c = new api.GameClock(clockLink(false, room));
      function receive(a, got, t) { box.t = got; c.onPong(pong(room, a, t)); }
      receive(1000, 1300, 2000);
      if (c.off !== 850) bad.push("첫 표본 " + c.off + " (기대 850)");
      receive(5000, 5100, 5500);
      if (c.off !== 450) bad.push("더 빠른 표본 " + c.off + " (기대 450)");
      receive(9000, 9200, 9900);
      if (c.off !== 450) bad.push("더 느린 표본이 덮어씀 " + c.off);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "왕복 300→100→200ms 중 100ms 표본(450)을 유지");
    });
  });
  run(CLOCKG, "잘못된 응답은 무시하는가 (방 없음·다른 호스트·내가 호스트·왕복 5초 초과·음수)", function (done) {
    withDateNow(0, function (box) {
      var bad = [], room = recordingRoom({ host: "H" }), c = new api.GameClock(clockLink(false, room));
      box.t = 1000; c.onPong(pong(room, 900, 5000, "다른사람"));
      box.t = 7000; c.onPong(pong(room, 1000, 5000));
      box.t = 500; c.onPong(pong(room, 1000, 5000));
      var asHost = new api.GameClock(clockLink(true, room)); box.t = 1100; asHost.onPong(pong(room, 1000, 5000));
      var noRoom = new api.GameClock(clockLink(false, null)); noRoom.onPong(pong(room, 1000, 5000));
      var empty = new api.GameClock(clockLink(false, room)); empty.onPong({ key: "me", val: function () { return null; } });
      [["다른 호스트·5초 초과·음수", c], ["내가 호스트", asHost], ["방 없음", noRoom], ["빈 응답", empty]].forEach(function (x) { if (x[1].samples.length || x[1].off !== null) bad.push(x[0] + " 표본이 들어감"); });
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "6가지 잘못된 응답 모두 표본에 안 들어감");
    });
  });
  run(CLOCKG, "표본은 최근 " + api.CLOCK_KEEP + "개만 보관해서, 가장 빨랐던 옛 표본이 밀려나면 다음 표본으로 바뀌는가", function (done) {
    withDateNow(0, function (box) {
      var bad = [], room = recordingRoom({ host: "H" }), c = new api.GameClock(clockLink(false, room));
      box.t = 150; c.onPong(pong(room, 50, 1100));
      var fastOff = c.off;
      for (var i = 0; i < api.CLOCK_KEEP - 1; i++) { box.t = 1000 + i; c.onPong(pong(room, 600 + i, 5000)); }
      if (c.samples.length !== api.CLOCK_KEEP || c.off !== fastOff) bad.push("꽉 찼는데 빠른 표본이 사라짐 (" + c.samples.length + "개, " + c.off + ")");
      box.t = 2000; c.onPong(pong(room, 1500, 5000));
      var best = c.samples.reduce(function (m, s) { return s.rtt < m.rtt ? s : m; });
      if (c.samples.length !== api.CLOCK_KEEP || c.off !== best.off || c.off === fastOff) bad.push("옛 표본이 안 밀려남 (" + c.samples.length + "개, " + c.off + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "빠른 표본 " + fastOff + " → 밀려난 뒤 " + c.off);
    });
  });
  run(CLOCKG, "ping 응답: 호스트만 pong 에 자기 시각(real)과 호스트 아이디를 적고, 참가자·빈 ping 은 무시하는가", function (done) {
    withDateNow(5000, function () {
      var bad = [], room = recordingRoom({ host: "H" }), host = new api.GameClock(clockLink(true, room)), guest = new api.GameClock(clockLink(false, room));
      host.serverOffset = 30; host.link.id = "H";
      host.onPing({ key: "pX", val: function () { return { a: 4000 }; } });
      var w = room.sets[0];
      if (!w || w.path !== "pong/pX" || w.v.a !== 4000 || w.v.t !== 5030 || w.v.h !== "H") bad.push("pong 내용 " + JSON.stringify(w));
      var n = room.sets.length;
      host.onPing({ key: "pY", val: function () { return {}; } });
      guest.onPing({ key: "pZ", val: function () { return { a: 1 }; } });
      if (room.sets.length !== n) bad.push("무시해야 할 ping 에 답함");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "pong " + JSON.stringify(w.v));
    });
  });
  run(CLOCKG, "방장이 바뀌면 표본을 지우고 새 호스트와 다시 맞추기 시작하는가 (같은 호스트면 유지, 내가 호스트면 ping 안 보냄)", function (done) {
    withDateNow(0, function (box) {
      var bad = [], room = recordingRoom({ host: "A" }), c = new api.GameClock(clockLink(false, room));
      try {
        c.resetSync("A"); box.t = 150; c.onPong(pong(room, 50, 1100, "A"));
        c.hostChanged("A");
        if (c.samples.length !== 1 || c.off === null) bad.push("같은 호스트인데 표본이 지워짐");
        if (room.sets.length) bad.push("같은 호스트인데 ping 보냄");
        c.hostChanged("B");
        if (c.samples.length || c.off !== null || c.host !== "B") bad.push("호스트가 바뀌었는데 표본이 남음");
        var pings = room.sets.filter(function (x) { return x.path === "ping/me"; });
        if (pings.length !== 1) bad.push("새 호스트에게 첫 ping " + pings.length + "번");
        c.stopBurst();
        c.hostChanged(null);
        if (room.sets.length !== 1) bad.push("호스트가 없는데 ping 보냄");
        var self = new api.GameClock(clockLink(true, room)); self.hostChanged("me"); self.stopBurst();
        if (room.sets.length !== 1) bad.push("내가 호스트인데 ping 보냄");
      } finally { c.stopBurst(); }
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "A 유지 → B 로 바뀌면 초기화하고 ping 1번 → 없음·내가 호스트는 ping 없음");
    });
  });
  run(CLOCKG, "경기 중 시계 다시 맞추기: 참가자만 10초마다 ping 1번, 그 표본은 1초에 20ms 씩만 따라가고(첫 표본은 바로), 방장·대기실에서는 보내지 않는가", function (done) {
    withDateNow(0, function (box) {
      var bad = [], room = recordingRoom({ host: "H" }), c = new api.GameClock(clockLink(false, room)), wasOn = api.GameClock.KEEP_SYNC_ON;
      api.GameClock.KEEP_SYNC_ON = true;
      try {
        room.status = "playing"; c.resetSync("H");
        var pings = function () { return room.sets.filter(function (x) { return x.path === "ping/me"; }).length; };
        box.t = 5000; c.keepInSync();
        if (pings() !== 0) bad.push("10초 전에 ping");
        box.t = 10000; c.keepInSync();
        if (pings() !== 1) bad.push("10초에 ping " + pings() + "번");
        box.t = 10100; c.onPong(pong(room, 10000, 10550));
        if (c.off !== 500) bad.push("첫 표본은 바로 " + c.off);
        box.t = 20000; c.keepInSync(); box.t = 20020; c.onPong(pong(room, 20000, 20310));
        if (c.target !== 300 || c.real() !== 20020 + 500) bad.push("더 좋은 표본이 바로 적용됨 off " + c.off + " target " + c.target);
        box.t = 21020; var oneSec = c.real() - 21020;
        if (oneSec !== 480) bad.push("1초 뒤 " + oneSec + " (기대 480)");
        box.t = 40000; c.real();
        if (c.off !== 300) bad.push("다 따라가지 못함 " + c.off);
        var host = new api.GameClock(clockLink(true, room)); host.resetSync("H"); box.t = 60000; host.keepInSync();
        room.status = "lobby"; c.keepInSync();
        if (pings() !== 2) bad.push("방장·대기실에서 ping " + (pings() - 2) + "번");
      } finally { api.GameClock.KEEP_SYNC_ON = wasOn; }
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "10초마다 ping, 500 → 1초 뒤 480 → 300, 방장·대기실 ping 없음");
    });
  });
  run(CLOCKG, "느린 모드(배율 0.7): 경기 시작 전엔 실제 시각 그대로, 시작 뒤에만 0.7배로 흐르고 검사용 시계가 우선하는가", function (done) {
    withDateNow(0, function (box) {
      var bad = [], S = 1e12, room = recordingRoom({ host: "H", startAt: S }), c = new api.GameClock(clockLink(false, room));
      c.scale = 0.7;
      box.t = S - 500; if (c.now() !== S - 500) bad.push("시작 전 " + (c.now() - S));
      box.t = S + 1000; var a = c.now();
      box.t = S + 3000; var b = c.now();
      if (a !== S + 700 || Math.round(b - a) !== 1400) bad.push("시작 뒤 0.7배 아님: " + (a - S) + ", 2초 동안 " + Math.round(b - a));
      c.scale = 1;
      if (c.now() !== S + 3000) bad.push("배율 1 인데 시각이 달라짐");
      c.scale = 0.7; room.startAt = null;
      if (c.now() !== S + 3000) bad.push("시작 시각이 없는데 배율 적용");
      c.testTime = 77;
      if (c.now() !== 77) bad.push("검사용 시계가 우선하지 않음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "시작 전 그대로 · 시작 뒤 1초→0.7초 · 배율 1/시작 없음/검사 시계 처리 맞음");
    });
  });

  function filledMatch() {
    var m = api.MATCH, f = api.FIELD, mark = { marker: true };
    m.game = { mark: 1 }; m.me = mark; m.bots = { a: mark }; m.remotes = { b: mark }; m.remoteShots = { c: 1 }; m.shots = [mark]; m.melee = { d: 1 }; m.fx = [mark];
    m.handled = { e: 1 }; m.ccPending = { f: 1 }; m.stateByKey = { g: "s" }; m.hitSubs = { h: 1 }; m.lastHp = { i: 5 };
    f.storms.push(mark); f.pools.push(mark); f.holes.push(mark); f.revs.push(mark); f.graces.push(mark); f.domains.push(mark); f.bursts.push(mark); f.lunges.push(mark); f.waves.push(mark); f.bladeSpins.push(mark);
    f.curses.x = mark; f.poolHit.y = 1;
  }
  function fieldEmpty() {
    var f = api.FIELD;
    return ["storms", "pools", "holes", "revs", "graces", "domains", "bursts", "lunges", "waves", "bladeSpins"].every(function (k) { return f[k].length === 0; }) && !Object.keys(f.curses).length && !Object.keys(f.poolHit).length;
  }
  function isEmpty(v) { return Array.isArray(v) ? v.length === 0 : !Object.keys(v).length; }
  run(FLOWG, "방을 나갈 때(MATCH.leave): 경기 중 목록·내 캐릭터·지속 효과는 비우고 처치 크레딧·HUD 기록은 남기는가", function (done) {
    var bad = [];
    try {
      filledMatch(); api.MATCH.leave();
      var m = api.MATCH;
      if (m.game !== null || m.me !== null) bad.push("game·me 가 안 비워짐");
      ["bots", "remotes", "remoteShots", "shots", "melee", "fx", "stateByKey", "hitSubs"].forEach(function (k) { if (!isEmpty(m[k])) bad.push(k + " 가 안 비워짐"); });
      if (!fieldEmpty()) bad.push("지속 효과(FIELD)가 안 비워짐");
      ["handled", "ccPending", "lastHp"].forEach(function (k) { if (isEmpty(m[k])) bad.push(k + " 는 남아 있어야 하는데 비워짐(현재 동작)"); });
    } finally { api.MATCH.reset(); api.FIELD.reset(); }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "8개 목록 비움, game·me null, FIELD 비움, handled·ccPending·lastHp 유지");
  });
  run(FLOWG, "라운드를 시작할 때(MATCH.startRound): 봇·원격·연출·처리 기록·지속 효과·HUD 기록을 비우고 game·me·투사체는 유지하는가", function (done) {
    var bad = [];
    try {
      filledMatch(); api.MATCH.startRound();
      var m = api.MATCH;
      ["bots", "remotes", "fx", "ccPending", "handled"].forEach(function (k) { if (!isEmpty(m[k])) bad.push(k + " 가 안 비워짐"); });
      if (!fieldEmpty()) bad.push("지속 효과(FIELD)가 안 비워짐");
      if (!m.game || !m.me) bad.push("game·me 가 지워짐");
      ["shots", "remoteShots", "melee", "stateByKey", "hitSubs", "lastHp"].forEach(function (k) { if (isEmpty(m[k])) bad.push(k + " 는 유지돼야 하는데 비워짐(현재 동작)"); });
    } finally { api.MATCH.reset(); api.FIELD.reset(); }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "5개 목록·FIELD 비움, game·me·shots·melee·stateByKey·hitSubs·lastHp 유지");
  });
  run(FLOWG, "MATCH.reset(): 모든 칸이 처음 상태로 돌아오고 처치 크레딧도 초기값인가", function (done) {
    var bad = [];
    try {
      filledMatch(); api.MATCH.reset();
      var m = api.MATCH;
      if (m.game !== null || m.me !== null) bad.push("game·me");
      ["bots", "remotes", "remoteShots", "shots", "melee", "fx", "handled", "ccPending", "stateByKey", "hitSubs", "lastHp"].forEach(function (k) { if (!isEmpty(m[k])) bad.push(k); });
    } finally { api.FIELD.reset(); }
    done(bad.length ? "fail" : "pass", bad.length ? "안 비워진 칸: " + bad.join(", ") : "13개 칸이 모두 초기값");
  });
  run(FLOWG, "실시간 표(좌측 상단): 두 팀 6명의 처치·쓰러짐·어시스트·입힌 피해를 그리고, 숨길 때는 숨기며, 값이 같으면 다시 그리지 않는가", function (done) {
    var bad = [], roster = api.RESULT_BOARD.roster, realRows = roster.rows, board = api.LIVE_BOARD, box = document.getElementById("liveBoard"), body = document.getElementById("liveBoardBody");
    function row(id, team, nick, char, kills, deaths, assists, dmg) { return { id: id, left: false, player: { team: team, nickname: nick }, ent: { char: char, kills: kills, deaths: deaths, assists: assists, dmg: dmg } }; }
    var rows = [row("a", "blue", "가", "mage", 3, 0, 6, 999.4), row("b", "blue", "나", "knight", 1, 4, 8, 1007), row("c", "blue", "다", "marina", 0, 0, 0, 0), row("d", "red", "라", "giant", 3, 4, 2, 1144), row("e", "red", "마", "frost", 1, 3, 4, 513), row("f", "red", "바", "wraith", 2, 4, 3, 769)];
    try {
      roster.rows = function () { return rows; };
      board.update(true);
      if (box.hidden) bad.push("표가 숨겨져 있음");
      if (body.rows.length !== 6) bad.push("행 수 " + body.rows.length);
      if (body.rows[0].cells.length !== 7) bad.push("열 수 " + body.rows[0].cells.length);
      var first = Array.prototype.map.call(body.rows[0].cells, function (c) { return c.textContent; }).join("|");
      if (first.indexOf("|가|") !== 0 || first.indexOf("|3|0|6|999") < 0) bad.push("첫 행 " + first);
      if (body.querySelectorAll("tr.teamSplit").length !== 1 || !body.rows[3].classList.contains("teamSplit")) bad.push("팀 구분선 위치");
      var node = body.rows[0];
      board.lastAt = 0; board.update(true);
      if (body.rows[0] !== node) bad.push("값이 같은데 다시 그림");
      rows[0].ent.kills = 4; board.lastAt = 0; board.update(true);
      if (body.rows[0].cells[3].textContent !== "4") bad.push("바뀐 처치 수가 반영 안 됨");
      board.update(false);
      if (!box.hidden) bad.push("숨기지 않음");
    } finally { roster.rows = realRows; board.update(false); }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "6행·7열·팀 구분선·변경 때만 다시 그림·숨김");
  });
  run(FLOWG, "킬 로그(우측 상단): 줄마다 오른쪽 끝이 맞고, 최대 줄 수와 화면 높이(관전은 오른쪽 카드 위)를 넘지 않는가", function (done) {
    var bad = [], scr = document.getElementById("scrGame"), feed = document.getElementById("killFeed"), specR = document.getElementById("specR"), K = api.KILL_FEED;
    var saved = { hidden: scr.hidden, cls: scr.className, feed: feed.innerHTML, specHidden: specR.hidden };
    function fill(n) {
      var html = "";
      for (var i = 0; i < n; i++) html += '<div class="kf"><b class="b">가나다 <small>투척병</small></b><span class="kfArrow">▶</span><b class="r">' + (i % 2 ? "라마바사" : "라") + ' <small>화염술사</small></b>' + (i % 3 === 0 ? '<span class="kfStreak">더블 킬</span>' : "") + "</div>";
      feed.innerHTML = html;
    }
    try {
      scr.hidden = false; scr.className = ""; specR.hidden = true;
      fill(6);
      var rows = feed.querySelectorAll(".kf");
      var rights = Array.prototype.map.call(rows, function (e) { return Math.round(e.getBoundingClientRect().right); });
      if (rights.some(function (v) { return v !== rights[0]; })) bad.push("오른쪽 끝이 안 맞음 " + rights);
      if (feed.getBoundingClientRect().right > window.innerWidth + 1) bad.push("오른쪽으로 넘침");
      K.fitToScreen(feed);
      if (feed.children.length > 4) bad.push("선수 화면 최대 줄 수 초과 " + feed.children.length);
      if (feed.children.length > 1 && feed.getBoundingClientRect().bottom > window.innerHeight * 0.5) bad.push("선수 화면 높이 초과");
      scr.className = "spec"; specR.hidden = false; fill(6); K.fitToScreen(feed);
      var limit = specR.getBoundingClientRect().top - 8;
      if (feed.children.length > 1 && feed.getBoundingClientRect().bottom > limit) bad.push("관전 화면에서 오른쪽 카드를 가림 " + feed.getBoundingClientRect().bottom + " / " + limit);
      if (rows.length !== 6) bad.push("만든 줄 수 " + rows.length);
    } finally { scr.hidden = saved.hidden; scr.className = saved.cls; feed.innerHTML = saved.feed; specR.hidden = saved.specHidden; }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "오른쪽 끝 정렬, 선수 4줄·높이 절반 이하, 관전은 카드 위까지");
  });
  run(FLOWG, "닉네임 창: 이름이 없으면 켤 때 뜨지만, 로그인 없는 다시보기 공유 주소에서는 뜨지 않는가", function (done) {
    var asked = function (name, search) { var opened = 0; Object.getPrototypeOf(api.NICK).askAtLaunch.call({ name: name, openNick: function () { opened++; } }, search); return opened; };
    var got = [asked("", "?c=1-1"), asked("", "?c=watch&share=a_1"), asked("가나", "?c=1-1")].join();
    done(got === "1,0,0" ? "pass" : "fail", got);
  });
  run(FLOWG, "큰 글자 경기 화면: 관전·선수가 같은 크기를 쓰고, 화면 크기에 비례하며, 빔프로젝터 버튼이 없는가", function (done) {
    var bad = [], S = api.HUD_SCALE, scaleOf = S.constructor.of, bars = api.HUD_BARS, savedMe = api.MATCH.me;
    if (document.getElementById("btnProjector")) bad.push("빔프로젝터 버튼이 남아 있음");
    if (scaleOf(1920, 1080) !== 1 || scaleOf(1280, 800) !== 0.8 || !(scaleOf(852, 393) < 0.5) || scaleOf(3840, 2160) !== 2) bad.push("배율 " + [scaleOf(1920, 1080), scaleOf(1280, 800), scaleOf(852, 393), scaleOf(3840, 2160)]);
    S.sync();
    var small = api.MATCH_RULES ? api.MATCH_RULES.TEAM_MAX <= 3 : S.active;
    if (S.active !== small) bad.push("켜짐 " + S.active);
    if (S.active) {
      if (!document.documentElement.classList.contains("arenaHud")) bad.push("화면 표시 없음");
      if (S.noticeMs(2200) !== 3000) bad.push("알림 시간 " + S.noticeMs(2200));
      try {
        api.MATCH.me = null; var watching = bars.look(); api.MATCH.me = { id: "x" }; var playing = bars.look();
        ["tagFont", "barWidth", "barHeight", "floatFont"].forEach(function (name) { if (watching[name] !== playing[name]) bad.push(name + " 관전 " + watching[name] + " 선수 " + playing[name]); });
      } finally { api.MATCH.me = savedMe; }
    }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "관전·선수 같은 크기, 화면 비례, 버튼 없음");
  });
  run(FLOWG, "관전 자동 추적: 버튼이 관전 때만 보이고 '자동 추적'↔'전체 화면'으로 바뀌며, 살아 있는 선수 범위만큼 가까워지되 전체 화면보다 멀어지지 않는가", function (done) {
    var bad = [], F = api.SPEC_FOLLOW, R = api.CAMERA_RIG, btn = document.getElementById("btnSpecFollow"), view = R.view;
    var saved = { full: view.fullDist, xMax: view.specXMax, on: F.on, bounds: F.aliveBounds, hidden: btn.hidden };
    try {
      view.specXMax = 0.6;
      view.fullDist = R.fitDist([[0, 0, 1350], [900, 0, 1350], [0, 110, 0], [900, 110, 0]], 450, 675, view.pitchSpec, 0.6);
      if (!new F.constructor(null).on) bad.push("처음 상태가 자동 추적이 아님");
      F.on = false; F.paint();
      if (btn.textContent !== "자동 추적") bad.push("처음 글자 " + btn.textContent);
      F.sync(true); if (btn.hidden) bad.push("관전인데 버튼이 숨겨짐");
      F.toggle(); if (!F.on || btn.textContent !== "전체 화면") bad.push("켠 뒤 글자 " + btn.textContent);
      F.aliveBounds = function () { return { x0: 300, x1: 420, z0: 600, z1: 760 }; };
      var near = F.frame();
      F.aliveBounds = function () { return { x0: 0, x1: 900, z0: 0, z1: 1350 }; };
      var wide = F.frame();
      F.aliveBounds = function () { return null; };
      var none = F.frame();
      if (!(near.dist < wide.dist)) bad.push("가까이 모인 쪽이 더 가깝지 않음 " + near.dist + " / " + wide.dist);
      if (near.dist < view.fullDist * F.constructor.MIN_DIST_RATIO - 0.01) bad.push("최소 거리보다 가까움");
      if (wide.dist > view.fullDist + 0.01) bad.push("전체 화면보다 멀어짐");
      if (Math.abs(near.lx - 360) > 1 || near.lz < 600 || near.lz > 760) bad.push("중심이 선수 범위 밖 " + near.lx + "," + near.lz);
      if (none.dist !== view.fullDist) bad.push("살아 있는 선수가 없으면 전체 화면이어야 함");
      F.toggle(); F.aliveBounds = function () { return { x0: 300, x1: 420, z0: 600, z1: 760 }; };
      if (F.frame().dist !== view.fullDist) bad.push("전체 화면 상태인데 추적함");
      F.sync(false);
      if (!F.on || !btn.hidden) bad.push("선수 화면으로 가면 기본(자동 추적)으로 돌아가고 숨겨져야 함");
    } finally { view.fullDist = saved.full; view.specXMax = saved.xMax; F.on = saved.on; F.aliveBounds = saved.bounds; F.paint(); btn.hidden = saved.hidden; }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "버튼 글자·표시, 범위에 맞춘 거리, 최소·최대 한계, 선수 없을 때 전체 화면");
  });
  run(FLOWG, "관전 자동 추적 중 화면이 다시 맞춰져도(경기 종료 때 showScreen) 카메라 거리가 전체 화면으로 튀지 않는가", function (done) {
    var bad = [], F = api.SPEC_FOLLOW, R = api.CAMERA_RIG, view = R.view, saved = { me: api.MATCH.me, on: F.on, dist: view.dist, snap: view.snap };
    try {
      api.MATCH.me = null; R.resize(); R.updateCamera(0.016);
      var full = view.fullDist, followed = full * 0.7;
      F.on = true; view.dist = followed;
      R.resize(); R.updateCamera(0.016);
      if (view.dist > followed * 1.05) bad.push("거리가 튐 " + view.dist + " / 원래 " + followed + " / 전체 " + full);
      F.on = false; view.dist = followed;
      R.resize(); R.updateCamera(0.016);
      if (Math.abs(view.dist - full) > 1) bad.push("전체 화면 모드는 전체 거리로 맞춰져야 함 " + view.dist);
    } finally { api.MATCH.me = saved.me; F.on = saved.on; view.dist = saved.dist; view.snap = saved.snap; R.resize(); }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "추적 중에는 다시 맞춰도 거리 유지, 전체 화면 모드는 전체 거리");
  });
  run(FLOWG, "경기 종료 2초 배너: 선수는 승리(파랑)·패배(빨강), 관전자는 'OO팀 승리!'(흰 글자·팀색 테두리), 무승부, 2초가 지나면 꺼지는가", function (done) {
    var bad = [], B = api.END_BANNER;
    var win = B.wordsFor("blue", "blue"), lose = B.wordsFor("blue", "red"), blueSpec = B.wordsFor("blue", null), redSpec = B.wordsFor("red", null), draw = B.wordsFor("draw", "blue");
    if (win.text !== "승리!" || win.color !== "#5B9BFF") bad.push("승리 " + JSON.stringify(win));
    if (lose.text !== "패배!" || lose.color !== "#FF4D45") bad.push("패배 " + JSON.stringify(lose));
    if (blueSpec.text !== "블루팀 승리!" || blueSpec.color !== "#FFFFFF" || !blueSpec.edge) bad.push("관전 블루 " + JSON.stringify(blueSpec));
    if (redSpec.text !== "레드팀 승리!" || redSpec.edge === blueSpec.edge) bad.push("관전 레드 " + JSON.stringify(redSpec));
    if (draw.text !== "무승부!") bad.push("무승부 " + JSON.stringify(draw));
    var now = api.CLOCK.now(), fake = function (status, endedAt) { return { status: status, endedAt: endedAt }; };
    if (!B.isOn(fake("ended", now - 500))) bad.push("0.5초 뒤 꺼짐");
    if (B.isOn(fake("ended", now - 2500))) bad.push("2.5초 뒤에도 켜짐");
    if (B.isOn(fake("playing", now - 500))) bad.push("진행 중인데 켜짐");
    if (B.isOn(fake("ended", 0))) bad.push("종료 시각이 없는데 켜짐");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "승·패·관전·무승부 글자와 2초 판정 확인");
  });
  run(FLOWG, "로비 → 드래프트: 지난 판 결과(로스터·승패·통계 메모·투사체)를 지우고 방 상태가 draft 로 바뀌는가", function (done) {
    withDraft([], function (S) {
      var bad = [];
      S.room.roster = { x: 1 }; S.room.winner = "red"; S.room.final = { blue: 1 }; S.room.statsNote = "지난 판"; S.room.endedAt = 5; S.room.startAt = 9; S.room.shots = { z: 1 };
      startDraft(S);
      var u = S.room.updates[0].u;
      if (u.status !== "draft" || S.room.status !== "draft") bad.push("상태 " + u.status);
      ["roster", "st", "winner", "final", "statsNote", "endedAt", "startAt", "shots", "meleeHits", "hits", "effects", "kills", "projectiles"].forEach(function (k) {
        if (!(k in u) || u[k] !== null) bad.push(k + " 가 안 지워짐");
        if (S.room[k] != null) bad.push("방의 " + k + " 가 남음");
      });
      if (!u.draft || u.draft.step !== 0) bad.push("드래프트 초기값");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "13칸을 지우고 draft 상태, 단계 0");
    });
  });
  run(FLOWG, "드래프트 → 카운트다운: 방 상태가 countdown 이 되고 6명의 시작 상태(st)·로스터가 만들어지며 드래프트·지난 결과는 지워지는가", function (done) {
    tradeScenario(["b3"], function (S) {
      var bad = [], before = api.CLOCK.real();
      POSITIONS.forEach(function (k) { if (k !== "b3") { S.as(k); DR.draftReady(); } });
      finish(S);
      var u = (launchUpdate(S) || {}).u;
      if (!u) { done("fail", "시작하지 않음"); return; }
      if (u.status !== "countdown" || S.room.status !== "countdown") bad.push("상태 " + u.status);
      if (Object.keys(u.st).sort().join() !== "b1,b2,b3,r1,r2,r3") bad.push("시작 상태 칸 " + Object.keys(u.st).join());
      if (u.draft !== null) bad.push("드래프트가 남음");
      if (!(u.startAt >= before + 2900 && u.startAt <= api.CLOCK.real() + 3100)) bad.push("카운트다운 3초가 아님: " + (u.startAt - before));
      ["winner", "final", "statsNote", "endedAt", "shots", "meleeHits", "hits", "effects", "kills", "projectiles"].forEach(function (k) { if (u[k] !== null) bad.push(k + " 가 안 지워짐"); });
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "countdown, 시작 상태 6칸, 약 3초 뒤 시작");
    });
  });
  run(FLOWG, "결과 → 로비(backToLobby): 방이 lobby 로 돌아가고 판 기록·연습 AI 가 지워지는가", function (done) {
    withDraft([], function (S) {
      var bad = [];
      S.room.status = "ended";
      S.players.aiPracticeBot = { team: "red", isAI: true, practiceBot: true, joinedAt: 90 };
      api.backToLobby();
      var u = S.room.updates[0].u;
      if (u.status !== "lobby" || S.room.status !== "lobby") bad.push("상태 " + u.status);
      ["winner", "final", "statsNote", "startAt", "endedAt", "roster", "draft", "bans", "st", "done", "shots", "meleeHits", "hits", "effects", "kills", "projectiles"].forEach(function (k) { if (!(k in u) || u[k] !== null) bad.push(k + " 가 안 지워짐"); });
      if (!("players/aiPracticeBot" in u) || u["players/aiPracticeBot"] !== null) bad.push("연습 AI 가 안 지워짐");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "lobby, 16칸 + 연습 AI 삭제");
    });
  });


  var INPUTG = "내 캐릭터 조작", VISG = "표적·시야·광선", KILLG = "킬 피드";

  function releaseInput() {
    Object.keys(api.KEY_ON).forEach(function (k) { api.KEY_ON[k] = false; });
    api.joy.id = null; api.aim.id = null;
  }
  function withMe(list, fn) {
    var W = world("testfield", list), me = W.ent(api.myId);
    delete me.bot; delete api.MATCH.bots[api.myId]; api.MATCH.me = me;
    releaseInput();
    try { return fn(W, me); }
    finally { releaseInput(); api.MATCH.me = null; }
  }
  function meEntry(char, team, x, y, extra) {
    var e = { id: api.myId, team: team, char: char, x: x, y: y };
    Object.keys(extra || {}).forEach(function (k) { e[k] = extra[k]; });
    return e;
  }
  function moveOf(W, me, ms) {
    var x0 = me.x, y0 = me.y;
    W.step(ms);
    return { dx: me.x - x0, dy: me.y - y0, dist: hyp(me.x - x0, me.y - y0) };
  }
  function pointer(target, type, id, x, y) {
    target.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  }
  function shotsBy(W, id) { return W.log.filter(function (p) { return p.path === "shots" && p.v.o === id; }); }

  run(INPUTG, "방향키·WASD 이동: 빨강은 키 방향 그대로, 파랑은 화면이 뒤집혀 반대로, 대각선도 같은 속도인가", function (done) {
    var bad = [], speed = api.CHARS.ranger.speed, want = speed * 0.2, y = OPEN_Y.testfield;
    [["right", "red", 1, 0], ["left", "red", -1, 0], ["down", "red", 0, 1], ["up", "red", 0, -1], ["right", "blue", -1, 0], ["up", "blue", 0, 1]].forEach(function (c) {
      withMe([meEntry("ranger", c[1], 450, y)], function (W, me) {
        api.KEY_ON[c[0]] = true;
        var m = moveOf(W, me, 200);
        if (Math.abs(m.dx - c[2] * want) > 3 || Math.abs(m.dy - c[3] * want) > 3 || !me.mv) bad.push(c[1] + " " + c[0] + " → 이동 (" + Math.round(m.dx) + ", " + Math.round(m.dy) + "), 기대 (" + c[2] * want + ", " + c[3] * want + "), mv " + me.mv);
      });
    });
    withMe([meEntry("ranger", "red", 450, y)], function (W, me) {
      api.KEY_ON.right = true; api.KEY_ON.down = true;
      var m = moveOf(W, me, 200);
      if (Math.abs(m.dist - want) > 3) bad.push("대각선 이동 거리 " + Math.round(m.dist) + " (기대 " + want + ")");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "6방향과 대각선이 0.2초에 " + want + " 만큼(속도 " + speed + ")");
  });

  run(INPUTG, "키를 떼면 멈추고, 반대 키를 함께 누르면 제자리인가", function (done) {
    withMe([meEntry("ranger", "red", 600, OPEN_Y.testfield)], function (W, me) {
      var bad = [];
      api.KEY_ON.left = true; api.KEY_ON.right = true;
      var both = moveOf(W, me, 300);
      if (both.dist > 0.5 || me.mv) bad.push("반대 키 동시 입력에 움직임 " + Math.round(both.dist));
      api.KEY_ON.left = false;
      moveOf(W, me, 100);
      api.KEY_ON.right = false;
      var after = moveOf(W, me, 200);
      if (after.dist > 0.5 || me.mv) bad.push("키를 뗐는데 계속 움직임 " + Math.round(after.dist));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "반대 키 동시 입력은 제자리, 키를 떼면 바로 멈춤");
    });
  });

  run(INPUTG, "조이스틱 이동: 가운데 8px 미만은 무시, 조금만 밀어도 그 방향 최고 속도, 파랑은 뒤집히는가", function (done) {
    var bad = [], speed = api.CHARS.ranger.speed, y = OPEN_Y.testfield, R = api.joyRadius();
    [["빨강 가운데", "red", 5, 0, 0], ["빨강 살짝", "red", 10, 0, 1], ["빨강 반", "red", R / 2, 0, 1], ["빨강 최대", "red", R * 2, 0, 1], ["파랑 최대", "blue", R * 2, 0, -1], ["빨강 아래", "red", 0, R, 1]].forEach(function (c) {
      withMe([meEntry("ranger", c[1], 450, y)], function (W, me) {
        var joy = api.joy;
        joy.id = 1; joy.ox = 100; joy.oy = 100; joy.x = 100 + c[2]; joy.y = 100 + c[3];
        var m = moveOf(W, me, 500), along = c[3] ? m.dy : m.dx, want = c[4] * speed * 0.5;
        if (Math.abs(along - want) > 3 || (c[4] === 0 && me.mv)) bad.push(c[0] + ": " + Math.round(along) + " (기대 " + want + ")");
      });
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "조금만 밀어도 최고 속도, 가운데 무시, 파랑 반전");
  });

  run(INPUTG, "벽을 향해 계속 걸어도 벽을 뚫지 않고, 기절 중에는 키를 눌러도 못 움직이는가", function (done) {
    world("testfield", []);
    var q = singleRowWall(), bad = [], y = OPEN_Y.testfield;
    withMe([meEntry("ranger", "red", q.x - 25, q.y + q.h / 2 + 130)], function (W, me) {
      api.KEY_ON.up = true;
      var worst = null;
      W.step(1500, FRAME, function () { var why = blockedAt(me.x, me.y); if (why && !worst) worst = why; });
      if (worst || me.y < q.y) bad.push("벽을 뚫거나 끼임: " + (worst || "y=" + Math.round(me.y)));
    });
    withMe([meEntry("ranger", "red", 600, y), { id: "foe", team: "blue", char: "knight", x: 900, y: y }], function (W, me) {
      W.frame(FRAME);
      api.afflict(me, { stunMs: 400 }, "foe");
      api.KEY_ON.right = true;
      var stunned = moveOf(W, me, 300);
      if (stunned.dist > 0.5 || me.mv) bad.push("기절 중 이동 " + Math.round(stunned.dist));
      var later = moveOf(W, me, 500);
      if (later.dist < 20) bad.push("기절이 끝나도 못 움직임");
    });
    withMe([meEntry("ranger", "red", 600, y)], function (W, me) {
      api.KEY_ON.right = true; me.alive = false; me.diedAt = W.t();
      var dead = moveOf(W, me, 300);
      if (dead.dist > 0.5 || me.mv) bad.push("쓰러졌는데 이동");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "벽 앞에서 멈춤, 기절·쓰러짐 중 이동 불가");
  });

  run(INPUTG, "벽에 비스듬히 밀면 벽을 따라 충분히 빠르게 미끄러지고(멈춘 것처럼 보이지 않고), 정면으로 밀면 멈추는가", function (done) {
    var q = singleRowWall(), bad = [], speed = api.CHARS.ranger.speed, R = api.joyRadius(), ms = 200, notes = [];
    var x0 = q.x - q.w / 2 + api.BODY_R, y0 = q.y + q.h / 2 + api.BODY_R + 0.5;
    [["정면", 0, 0, 0.02], ["20도", 20, 0.6, 0.75], ["45도", 45, 0.95, 1.02]].forEach(function (c) {
      withMe([meEntry("ranger", "red", x0, y0)], function (W, me) {
        var joy = api.joy, a = c[1] * Math.PI / 180;
        joy.id = 1; joy.ox = 100; joy.oy = 100; joy.x = 100 + Math.sin(a) * R * 2; joy.y = 100 - Math.cos(a) * R * 2;
        var m = moveOf(W, me, ms), share = m.dx / (speed * ms / 1000), why = blockedAt(me.x, me.y);
        notes.push(c[0] + " " + share.toFixed(2));
        if (why || me.y < y0 - 1) bad.push(c[0] + ": 벽을 파고듦 " + (why || "y=" + Math.round(me.y)));
        if (share < c[2] || share > c[3]) bad.push(c[0] + ": 미끄러진 비율 " + share.toFixed(2) + " (기대 " + c[2] + "~" + c[3] + ")");
        if (c[2] > 0 && !me.mv) bad.push(c[0] + ": 움직이는데 멈춘 상태로 표시");
      });
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "최고 속도 대비 " + notes.join(", "));
  });

  run(INPUTG, "공격 키(K): 가장 가까운 적을 자동 조준해 쿨타임마다 한 번씩만 쏘는가", function (done) {
    withMe([meEntry("ranger", "red", 200, OPEN_Y.testfield), { id: "foe", team: "blue", char: "knight", x: 500, y: OPEN_Y.testfield }, { id: "far", team: "blue", char: "knight", x: 900, y: OPEN_Y.testfield }], function (W, me) {
      var bad = [], cd = api.CHARS.ranger.cd;
      api.KEY_ON.atk = true;
      W.frame(FRAME);
      var first = shotsBy(W, api.myId);
      if (first.length !== 1 || Math.abs(first[0].v.a) > api.AUTO_AIM_ERR + 0.01) bad.push("첫 프레임 발사 " + first.length + "번, 각도 " + (first[0] && first[0].v.a));
      W.step(cd - 150);
      if (shotsBy(W, api.myId).length !== 1) bad.push("쿨타임 중에 또 쏨 (" + shotsBy(W, api.myId).length + "번)");
      W.step(300);
      if (shotsBy(W, api.myId).length !== 2) bad.push("쿨타임이 지났는데 안 쏨 (" + shotsBy(W, api.myId).length + "번)");
      api.KEY_ON.atk = false;
      W.step(cd * 2);
      if (shotsBy(W, api.myId).length !== 2) bad.push("키를 뗐는데 계속 쏨");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "쿨타임 " + cd + "ms 마다 1번, 가까운 적 방향(0 라디안), 키 떼면 중단");
    });
  });

  run(INPUTG, "키 이름 변환: WASD·방향키·K 는 동작으로, 한글 자판이어도 물리 키(code)로 알아보는가", function (done) {
    var bad = [], table = [[{ code: "KeyW" }, "up"], [{ code: "KeyS" }, "down"], [{ code: "KeyA" }, "left"], [{ code: "KeyD" }, "right"], [{ code: "KeyK" }, "atk"],
      [{ key: "ArrowUp" }, "up"], [{ key: "ArrowDown" }, "down"], [{ code: "ArrowLeft", key: "ArrowLeft" }, "left"], [{ key: "ArrowRight" }, "right"],
      [{ code: "KeyA", key: "ㅁ" }, "left"], [{ code: "KeyQ", key: "q" }, null], [{ code: "Space", key: " " }, null]];
    table.forEach(function (c) { var got = api.keyName(c[0]); if (got !== c[1]) bad.push(JSON.stringify(c[0]) + " → " + got + " (기대 " + c[1] + ")"); });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : table.length + "가지 입력이 모두 맞게 변환됨");
  });

  run(INPUTG, "화면 조이스틱(포인터): 조이스틱 근처에서만 시작하고, 다른 손가락·멀리 누르기·기절 중에는 무시하며 떼면 끝나는가", function (done) {
    var cv = document.getElementById("cv"), y = OPEN_Y.testfield;
    withMe([meEntry("ranger", "red", 600, y), { id: "foe", team: "blue", char: "knight", x: 900, y: y }], function (W, me) {
      var bad = [], jb = api.joyBase(), R = api.joyRadius();
      pointer(cv, "pointerdown", 7, jb.x + R * 3, jb.y);
      if (api.joy.id !== null) bad.push("조이스틱에서 먼 곳을 눌렀는데 시작됨");
      pointer(cv, "pointerdown", 7, jb.x, jb.y);
      if (api.joy.id !== 7) bad.push("조이스틱 위치를 눌렀는데 시작 안 됨");
      pointer(cv, "pointerdown", 8, jb.x, jb.y);
      if (api.joy.id !== 7) bad.push("두 번째 손가락이 조이스틱을 가로챔");
      pointer(cv, "pointermove", 8, jb.x + 500, jb.y);
      if (api.joy.x !== jb.x) bad.push("다른 손가락의 움직임이 반영됨");
      pointer(cv, "pointermove", 7, jb.x + R, jb.y);
      var m = moveOf(W, me, 500);
      if (Math.abs(m.dx - api.CHARS.ranger.speed * 0.5) > 3) bad.push("조이스틱 이동 " + Math.round(m.dx));
      pointer(cv, "pointerup", 7, jb.x, jb.y);
      if (api.joy.id !== null) bad.push("손을 뗐는데 조이스틱이 남음");
      api.afflict(me, { stunMs: 800 }, "foe");
      pointer(cv, "pointerdown", 9, jb.x, jb.y);
      if (api.joy.id !== null) bad.push("기절 중인데 조이스틱 시작됨");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "시작·다른 손가락·떼기·기절 규칙 모두 맞음");
    });
  });

  run(INPUTG, "공격 버튼: 짧게 누르면 가장 가까운 적을 자동 조준하고, 끌어서 뗀 방향으로 쏘며 파랑은 방향이 뒤집히는가", function (done) {
    var btn = document.getElementById("btnAtk"), y = OPEN_Y.testfield, bad = [];
    withMe([meEntry("ranger", "red", 600, y), { id: "foe", team: "blue", char: "knight", x: 600, y: y - 300 }], function (W, me) {
      pointer(btn, "pointerdown", 3, 100, 100);
      if (api.aim.id !== 3 || api.aim.btn !== "atk") bad.push("공격 버튼이 눌리지 않음");
      pointer(btn, "pointerup", 3, 100, 100);
      var tap = shotsBy(W, api.myId);
      if (tap.length !== 1 || Math.abs(tap[0].v.a - (-Math.PI / 2)) > api.AUTO_AIM_ERR + 0.01 || api.aim.id !== null) bad.push("짧게 누르면 위쪽 적을 향해 쏴야 함: " + JSON.stringify(tap.map(function (p) { return p.v.a; })));
      me.cdUntil = 0;
      pointer(btn, "pointerdown", 4, 100, 100);
      pointer(btn, "pointermove", 4, 100 + api.DRAG_MIN + 40, 100);
      if (!api.aim.drag || Math.abs(me.angle) > 0.02) bad.push("끌었는데 조준 각도가 안 바뀜: " + me.angle);
      pointer(btn, "pointerup", 4, 100 + api.DRAG_MIN + 40, 100);
      var drag = shotsBy(W, api.myId);
      if (drag.length !== 2 || Math.abs(drag[1].v.a) > 0.02) bad.push("끌어서 떼면 오른쪽(0)으로 쏴야 함: " + JSON.stringify(drag.map(function (p) { return p.v.a; })));
    });
    withMe([meEntry("ranger", "blue", 600, y), { id: "foe", team: "red", char: "knight", x: 600, y: y + 300 }], function (W, me) {
      pointer(btn, "pointerdown", 5, 100, 100);
      pointer(btn, "pointermove", 5, 100 + api.DRAG_MIN + 40, 100);
      pointer(btn, "pointerup", 5, 100 + api.DRAG_MIN + 40, 100);
      var shots = shotsBy(W, api.myId);
      if (shots.length !== 1 || Math.abs(Math.abs(shots[0].v.a) - Math.PI) > 0.03) bad.push("파랑은 화면 오른쪽 끌기가 월드 왼쪽(π)이어야 함: " + JSON.stringify(shots.map(function (p) { return p.v.a; })));
    });
    withMe([meEntry("ranger", "red", 600, y), { id: "foe", team: "blue", char: "knight", x: 600, y: y - 300 }], function (W, me) {
      pointer(btn, "pointerdown", 6, 100, 100);
      pointer(btn, "pointermove", 6, 100 + api.DRAG_MIN + 40, 100);
      pointer(btn, "pointercancel", 6, 100, 100);
      if (shotsBy(W, api.myId).length) bad.push("취소(pointercancel)인데 쏨");
      if (api.aim.id !== null) bad.push("취소 뒤에도 조준이 남음");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "자동 조준·끌어서 조준·파랑 반전·취소 모두 맞음");
  });

  run(INPUTG, "스킬 버튼: 조준이 필요 없는 스킬은 누르는 즉시, 조준 스킬은 손을 뗄 때 쓰고 게이지가 비는가 (게이지 부족·기절이면 안 씀)", function (done) {
    var btn = document.getElementById("btnUlt"), y = OPEN_Y.testfield, bad = [], C = api.CHARS;
    var instant = api.CHAR_LIST.filter(function (c) { return !C[c].ultAim && !C[c].noAim; })[0], aimed = api.CHAR_LIST.filter(function (c) { return C[c].ultAim; })[0];
    function foe() { return { id: "foe", team: "blue", char: "knight", x: 900, y: y }; }
    withMe([meEntry(instant, "red", 600, y, { gauge: api.GAUGE_MAX }), foe()], function (W, me) {
      pointer(btn, "pointerdown", 2, 100, 100);
      if (me.gauge !== 0 || api.aim.id !== null) bad.push(instant + ": 누르는 즉시 써야 함 (게이지 " + me.gauge + ")");
    });
    withMe([meEntry(aimed, "red", 600, y, { gauge: api.GAUGE_MAX }), foe()], function (W, me) {
      pointer(btn, "pointerdown", 2, 100, 100);
      if (me.gauge !== api.GAUGE_MAX || api.aim.id !== 2) bad.push(aimed + ": 누르는 동안은 조준만 해야 함");
      pointer(btn, "pointerup", 2, 100, 100);
      if (me.gauge !== 0) bad.push(aimed + ": 손을 뗐는데 안 씀 (게이지 " + me.gauge + ")");
    });
    withMe([meEntry(instant, "red", 600, y, { gauge: api.GAUGE_MAX - 1 }), foe()], function (W, me) {
      pointer(btn, "pointerdown", 2, 100, 100);
      if (me.gauge !== api.GAUGE_MAX - 1) bad.push("게이지가 모자란데 씀");
    });
    withMe([meEntry(instant, "red", 600, y, { gauge: api.GAUGE_MAX }), foe()], function (W, me) {
      W.frame(FRAME); api.afflict(me, { stunMs: 800 }, "foe");
      pointer(btn, "pointerdown", 2, 100, 100);
      if (me.gauge !== api.GAUGE_MAX) bad.push("기절 중인데 스킬을 씀");
    });
    var quiet = api.CHAR_LIST.filter(function (c) { return C[c].noAim; })[0];
    if (quiet) withMe([meEntry(quiet, "red", 600, y), foe()], function (W, me) {
      pointer(document.getElementById("btnAtk"), "pointerdown", 2, 100, 100);
      if (me.cdUntil <= W.t() || api.aim.id !== null) bad.push(quiet + ": 조준이 필요 없는 공격은 누르는 즉시 나가야 함");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "즉시형(" + instant + ")·조준형(" + aimed + ")·게이지 부족·기절 규칙 맞음");
  });

  run(VISG, "시야: 은신은 100 안에서만 보이고, 은신이 끝나거나 드러난 동안(revealUntil)에는 멀어도 보이는가", function (done) {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "h", team: "blue", char: "rogue", x: 300, y: y }, { id: "v", team: "red", char: "knight", x: 300, y: y }]);
    var h = W.ent("h"), v = W.ent("v"), t = W.t(), bad = [], near = api.STEALTH_REVEAL_DIST;
    h.stealthUntil = t + api.ULT.asDur;
    v.x = 300 + near - 1; if (!api.visibleTo(h, v, t)) bad.push("가까이(" + (near - 1) + ") 있는데 안 보임");
    v.x = 300 + near + 1; if (api.visibleTo(h, v, t) || !api.hiddenFrom(h, t)) bad.push("멀리(" + (near + 1) + ") 있는데 보임");
    h.revealUntil = t + 500; if (!api.visibleTo(h, v, t)) bad.push("드러난 동안인데 안 보임");
    if (api.visibleTo(h, v, t + 501)) bad.push("드러남이 끝났는데 보임");
    h.revealUntil = 0;
    if (api.revealedTo(h, null, t)) bad.push("보는 사람이 없으면 드러나지 않아야 함");
    if (api.hiddenFrom(h, t + api.ULT.asDur + 1)) bad.push("은신이 끝났는데 숨겨짐");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "은신 거리 " + near + " 경계, 드러남 시간, 은신 종료 모두 맞음");
  });
  run(VISG, "덤불: 덤불 안의 캐릭터는 같은 덤불 안의 상대에게만 보이고 다른 덤불·바깥에서는 안 보이는가", function (done) {
    var y = OPEN_Y.testfield, bushes;
    world("testfield", []);
    bushes = api.bushTiles();
    if (bushes.length < 2) { done("fail", "시험 준비 실패: 덤불이 2개 미만"); return; }
    var a = bushes[0][0], b = bushes[1][0], bad = [];
    var W = world("testfield", [{ id: "h", team: "blue", char: "knight", x: a.x, y: a.y }, { id: "same", team: "red", char: "knight", x: bushes[0][bushes[0].length - 1].x, y: bushes[0][bushes[0].length - 1].y }, { id: "other", team: "red", char: "knight", x: b.x, y: b.y }, { id: "out", team: "red", char: "knight", x: 200, y: y }]);
    var h = W.ent("h"), t = W.t();
    if (!api.inBush(h.x, h.y) || !api.hiddenFrom(h, t)) bad.push("덤불 안인데 숨겨지지 않음");
    if (!api.visibleTo(h, W.ent("same"), t)) bad.push("같은 덤불 안 상대에게 안 보임");
    if (api.visibleTo(h, W.ent("other"), t)) bad.push("다른 덤불 안 상대에게 보임");
    W.ent("out").x = 200; W.ent("out").y = y;
    if (api.inBush(200, y)) { done("fail", "시험 준비 실패: 바깥 위치가 덤불임"); return; }
    if (api.visibleTo(h, W.ent("out"), t)) bad.push("덤불 바깥 상대에게 보임");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "덤불 " + bushes.length + "곳 중 같은 덤불만 서로 보임");
  });

  run(VISG, "표적 목록(localTargets): 살아 있는 내 캐릭터·호스트의 AI 와 준비된 해골만 들어가고, 호스트가 아니면 AI 는 빠지는가", function (done) {
    var y = OPEN_Y.testfield;
    withMe([meEntry("ranger", "red", 300, y), { id: "ally", team: "red", char: "knight", x: 400, y: y }, { id: "nc", team: "blue", char: "necro", x: 600, y: y, gauge: api.GAUGE_MAX }, { id: "dead", team: "blue", char: "knight", x: 700, y: y }], function (W, me) {
      var bad = [], ids = function () { return api.localTargets().map(function (T) { return T.id; }).sort().join(","); };
      W.ent("dead").alive = false;
      if (ids() !== ["ally", "nc", api.myId].sort().join(",")) bad.push("기본 목록 " + ids());
      api.useUlt(W.ent("nc"), Math.PI);
      W.step(api.ULT.smRiseMs - 150);
      var minions = api.localTargets().filter(function (T) { return T.minion; }).length;
      if (minions) bad.push("올라오는 중인 해골이 표적에 들어감 " + minions);
      W.step(300);
      var ready = api.localTargets().filter(function (T) { return T.minion; }).length;
      if (ready !== api.ULT.smCount) bad.push("준비된 해골 " + ready + "개 (기대 " + api.ULT.smCount + ")");
      me.alive = false;
      if (api.localTargets().some(function (T) { return T.id === api.myId; })) bad.push("쓰러진 내 캐릭터가 들어감");
      me.alive = true;
      W.room.host = "다른호스트";
      var guest = ids();
      if (guest !== api.myId) bad.push("호스트가 아니면 내 캐릭터만 남아야 함: " + guest);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "내 캐릭터·AI(호스트)·준비된 해골 " + ready + "개, 쓰러짐 제외, 비호스트는 나만");
    });
  });
  run(VISG, "소리 범위(hear)는 700 미만만 들리고, 지난 투사체·근접 기록(pruneLocal)은 시간이 지나면 지워지는가", function (done) {
    var y = OPEN_Y.testfield;
    withMe([meEntry("ranger", "red", 300, y)], function (W, me) {
      var bad = [], t = W.t();
      if (!api.hear({ x: me.x + 699, y: me.y }) || api.hear({ x: me.x + 700, y: me.y }) || !api.hear({ x: me.x, y: me.y + 100 })) bad.push("소리 범위 경계");
      api.MATCH.me = null;
      if (api.hear({ x: me.x, y: me.y })) bad.push("내 캐릭터가 없는데 들림");
      api.MATCH.me = me;
      api.MATCH.remoteShots = { old: { d: { createdAt: t - 5000 }, life: 100 }, fresh: { d: { createdAt: t }, life: 100 }, edge: { d: { createdAt: t - 1100 }, life: 100 } };
      api.MATCH.melee = { stale: { d: {}, at: Date.now() - 2000 }, now: { d: {}, at: Date.now() } };
      api.pruneLocal(t);
      var shots = Object.keys(api.MATCH.remoteShots).sort().join(","), melee = Object.keys(api.MATCH.melee).join(",");
      if (shots !== "edge,fresh") bad.push("투사체 남은 것 " + shots + " (기대 edge,fresh)");
      if (melee !== "now") bad.push("근접 기록 남은 것 " + melee + " (기대 now)");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "700 경계, 오래된 투사체(수명+1초 초과)·근접(1초 초과)만 삭제");
    });
  });
  run(VISG, "광선·시선: 벽 앞에서 멈추고 맵 가장자리에서 끊기며, 벽을 사이에 둔 두 점은 시선이 막히고 선분-원 충돌이 맞는가", function (done) {
    var bad = [], y = OPEN_Y.testfield, q;
    world("testfield", []);
    q = singleRowWall();
    var wallBottom = q.y + q.h / 2, startY = wallBottom + api.BODY_R + 52, gap = startY - wallBottom;
    var hit = api.rayCast(q.x, startY, 0, -1, 1000, 0);
    if (Math.abs(hit - gap) > 0.5) bad.push("벽까지 거리 " + hit + " (기대 " + gap + ")");
    if (api.rayCast(q.x, startY, 0, -1, 50, 0) !== 50) bad.push("최대 거리 제한이 안 먹음");
    if (Math.abs(api.rayCast(q.x, startY, 0, -1, 1000, 10) - (gap - 10)) > 0.5) bad.push("여유(pad) 10 이면 " + (gap - 10) + " 이어야 함");
    var edge = api.rayCast(api.BOUND.r - 100, y, 1, 0, 1e6, 10);
    if (Math.abs(edge - 90) > 0.01) bad.push("맵 가장자리까지 " + edge + " (기대 90)");
    if (api.losClear(q.x, startY, q.x, q.y - q.h / 2 - 100)) bad.push("벽 너머가 보임");
    if (!api.losClear(q.x, startY, q.x, startY + 40)) bad.push("벽 반대쪽(열린 곳)이 안 보임");
    if (!api.losClear(300, y, 300.5, y)) bad.push("거의 같은 점은 항상 보여야 함");
    if (api.rayRect(0, 0, 1, 0, { x: 100, y: 0, w: 20, h: 20 }, 0) !== 90) bad.push("사각형 광선 거리");
    if (api.rayRect(0, 100, 1, 0, { x: 100, y: 0, w: 20, h: 20 }, 0) !== Infinity) bad.push("빗나간 광선은 Infinity");
    if (api.rayRect(100, 0, 1, 0, { x: 100, y: 0, w: 20, h: 20 }, 0) !== 0) bad.push("안에서 쏘면 0");
    if (!api.segHit(0, 0, 10, 0, 5, 3, 3) || api.segHit(0, 0, 10, 0, 5, 3, 2.9) || !api.segHit(0, 0, 10, 0, 13, 0, 3) || api.segHit(0, 0, 10, 0, 13.1, 0, 3)) bad.push("선분-원 충돌 경계");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "벽·가장자리·시선·사각형·선분-원 12가지 확인");
  });

  function killRow(W, k, killer, victim, t) { return { key: k, val: function () { return { k: killer, v: victim, t: t }; } }; }
  function clearKillFeed() {
    var feed = document.getElementById("killFeed"), banner = document.getElementById("killBanner"), mine = document.getElementById("myKillBanner");
    feed.innerHTML = ""; banner.className = ""; banner.innerHTML = "";
    mine.hidden = true; mine.className = ""; mine.innerHTML = "";
  }
  run(KILLG, "킬 피드: 처치마다 한 줄이 생기고 같은 기록은 한 번만, 너무 오래된 기록은 안 보이며 최대 줄 수를 넘기지 않는가", function (done) {
    var y = OPEN_Y.testfield, list = [];
    ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot"].forEach(function (id, i) { list.push({ id: id, team: i % 2 ? "red" : "blue", char: "knight", x: 300 + i * 50, y: y }); });
    var W = world("testfield", list), t = W.t(), bad = [], feed = document.getElementById("killFeed");
    clearKillFeed();
    try {
      api.onKillFeed(killRow(W, "k1", "alpha", "bravo", t));
      if (feed.children.length !== 1 || feed.textContent.indexOf("alpha") < 0 || feed.textContent.indexOf("bravo") < 0) bad.push("한 줄이 안 생김: " + feed.textContent);
      api.onKillFeed(killRow(W, "k1", "alpha", "bravo", t));
      if (feed.children.length !== 1) bad.push("같은 기록이 두 번 들어감");
      api.onKillFeed(killRow(W, "k2", "charlie", "delta", t - api.KILL_FEED_MS - 1));
      if (feed.children.length !== 1) bad.push("너무 오래된 기록이 보임");
      for (var i = 0; i < 4 + 2; i++) api.onKillFeed(killRow(W, "x" + i, ["charlie", "echo"][i % 2], ["bravo", "delta"][i % 2], t));
      if (feed.children.length !== 4) bad.push("최대 줄 수 " + feed.children.length + " (기대 " + 4 + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "한 줄·중복 무시·오래된 기록 무시·최대 " + 4 + "줄");
    } finally { clearKillFeed(); }
  });
  run(KILLG, "연속 처치 표시: 3초 안의 두 번째 처치에 '더블 킬', 단계가 오르면 이름이 바뀌고 5번째부터는 '펜타 킬'인가", function (done) {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "knight", x: 400, y: y }]), t = W.t(), bad = [], feed = document.getElementById("killFeed");
    clearKillFeed();
    try {
      for (var i = 0; i < 6; i++) api.onKillFeed(killRow(W, "m" + i, "a", "b", t + i * 500));
      var tags = ["", "더블 킬", "트리플 킬", "쿼드라 킬", "펜타 킬", "펜타 킬"];
      var all = [];
      for (var s = 1; s <= 6; s++) all.push(api.multiKillTag(s));
      tags.forEach(function (tag, i) { if (tag === "" ? all[i] !== "" : all[i].indexOf(tag) < 0) bad.push((i + 1) + "연속 표시 '" + all[i] + "' (기대 '" + tag + "')"); });
      var last = feed.children[feed.children.length - 1].textContent;
      if (last.indexOf("펜타 킬") < 0) bad.push("여섯 번 연속 처치의 마지막 줄에 펜타 킬이 없음: " + last);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "1연속 표시 없음 → 더블 → 트리플 → 쿼드라 → 펜타(5·6연속)");
    } finally { clearKillFeed(); }
  });
  run(KILLG, "다중 킬 알림: 관전자와 선수에게 두 번째 연속 처치부터 가운데 알림이 뜨고, 나를 잡은 알림엔 노란 테두리(mine), 내 연속 처치는 내 처치 알림에 등급이 붙는가", function (done) {
    var y = OPEN_Y.testfield, list = [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "knight", x: 400, y: y }];
    var W = world("testfield", list), t = W.t(), bad = [], streak = document.getElementById("streakBanner"), feed = document.getElementById("killFeed");
    clearKillFeed(); streak.hidden = true;
    try {
      api.onKillFeed(killRow(W, "s1", "a", "b", t));
      if (!streak.hidden) bad.push("첫 처치에 알림이 뜸");
      if (feed.children[0].className.indexOf("byBlue") < 0) bad.push("처치한 팀 색 표시 없음");
      api.onKillFeed(killRow(W, "s2", "a", "b", t + 500));
      if (streak.hidden || streak.textContent.indexOf("더블 킬") < 0 || streak.className.indexOf("byBlue") < 0) bad.push("더블 킬 알림 없음: " + streak.className + " " + streak.textContent);
    } finally { clearKillFeed(); streak.hidden = true; streak.innerHTML = ""; }
    withMe([meEntry("ranger", "red", 300, y), { id: "foe", team: "blue", char: "knight", x: 500, y: y }], function (V) {
      try {
        api.onKillFeed(killRow(V, "p1", "foe", api.myId, V.t()));
        api.onKillFeed(killRow(V, "p2", "foe", api.myId, V.t() + 1));
        if (streak.hidden) bad.push("선수 화면에 남의 연속 킬 알림이 없음");
        if (streak.className.indexOf("mine") < 0) bad.push("나를 두 번 잡은 알림에 mine 없음");
        streak.hidden = true;
        var myBanner = document.getElementById("myKillBanner");
        api.onKillFeed(killRow(V, "q1", api.myId, "foe", V.t() + 2));
        api.onKillFeed(killRow(V, "q2", api.myId, "foe", V.t() + 3));
        if (myBanner.hidden || myBanner.textContent.indexOf("더블 킬") < 0) bad.push("내 연속 처치가 내 처치 알림에 안 붙음: " + myBanner.textContent);
        if (!streak.hidden) bad.push("내 처치 알림과 다중 킬 알림이 겹쳐 뜸");
        done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "더블 킬부터 알림, 나를 잡으면 mine, 내 연속 처치는 내 처치 알림에");
      } finally { clearKillFeed(); }
    });
  });
  run(KILLG, "알림 다시 띄우기: 똑같은 알림이 지워진 뒤 연달아 나와도 글자가 비지 않는가(내 처치·연속 처치 모두)", function (done) {
    var y = OPEN_Y.testfield, bad = [], streak = document.getElementById("streakBanner"), mine = document.getElementById("myKillBanner");
    withMe([meEntry("ranger", "red", 300, y), { id: "foe", team: "blue", char: "knight", x: 500, y: y }], function (W) {
      try {
        [0, 60000].forEach(function (later, n) {
          api.KILL_FEED.clear();
          api.onKillFeed(killRow(W, "again" + n, api.myId, "foe", W.t() + later));
          if (mine.hidden || mine.textContent.indexOf("처치!") < 0) bad.push("내 처치 알림 " + (n + 1) + "번째 글자 없음");
        });
      } finally { api.KILL_FEED.clear(); }
    });
    var V = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "knight", x: 400, y: y }]);
    try {
      [0, 60000].forEach(function (later, n) {
        api.KILL_FEED.clear();
        api.onKillFeed(killRow(V, "pair" + n, "a", "b", V.t() + later));
        api.onKillFeed(killRow(V, "pairb" + n, "a", "b", V.t() + later + 500));
        if (streak.hidden || streak.textContent.indexOf("더블 킬") < 0) bad.push("연속 처치 알림 " + (n + 1) + "번째 글자 없음");
      });
    } finally { api.KILL_FEED.clear(); }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "두 번째에도 글자가 그대로 나옴");
  });
  run(KILLG, "내 처치: 내가 처치하면 위쪽 가운데에 킬 로그와 같은 줄의 처치 알림이 뜨고, 내가 쓰러지면 뜨지 않는가", function (done) {
    var y = OPEN_Y.testfield;
    withMe([meEntry("ranger", "red", 300, y), { id: "foe", team: "blue", char: "knight", x: 500, y: y }], function (W, me) {
      var bad = [], banner = document.getElementById("killBanner"), feed = document.getElementById("killFeed"), streak = document.getElementById("streakBanner"), t = W.t();
      clearKillFeed(); streak.hidden = true;
      try {
        var myBanner = document.getElementById("myKillBanner");
        api.onKillFeed(killRow(W, "o1", "foe", api.myId, t));
        if (feed.children[0].className.indexOf("mine") < 0) bad.push("내가 관련된 줄이 강조되지 않음");
        if (!myBanner.hidden) bad.push("내가 쓰러졌는데 처치 알림이 뜸");
        api.onKillFeed(killRow(W, "o2", api.myId, "foe", t + 1));
        if (myBanner.hidden) bad.push("내 처치 알림이 안 뜸");
        else {
          if (myBanner.textContent.indexOf("처치!") < 0 || myBanner.textContent.indexOf("foe") < 0) bad.push("처치 알림 글자: " + myBanner.textContent);
          if (myBanner.textContent.indexOf(feed.children[1].textContent) < 0) bad.push("킬 로그 줄과 내용이 다름");
          if (myBanner.className.indexOf("byRed") < 0) bad.push("내 팀 색이 아님: " + myBanner.className);
        }
        if (banner.className.indexOf("show") >= 0) bad.push("옛 처치 배너가 뜸: " + banner.textContent);
        if (!streak.hidden) bad.push("한 번 처치에 다중 킬 알림이 뜸");
        done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "내 처치만 위쪽 가운데 알림(킬 로그와 같은 줄·내 팀 색), 쓰러짐엔 없음");
      } finally { clearKillFeed(); }
    });
  });


  var AIMG = "자동 조준·AI 역할·드래프트 전사", AIM_N = 400;
  function aimSamples(char, foeChar, moving) {
    var out = [];
    withMe([meEntry(char, "red", 200, OPEN_Y.testfield), { id: "foe", team: "blue", char: foeChar, x: 500, y: OPEN_Y.testfield }], function (W, me) {
      var foe = W.ent("foe");
      if (moving) { foe.mv = true; foe.moveAng = -Math.PI / 2; foe.moveAt = api.CLOCK.now(); }
      withSeed(3, function () { for (var i = 0; i < AIM_N; i++) out.push(api.AUTO_AIM.angle(me)); });
    });
    return out;
  }
  function meanOf(list) { return list.reduce(function (a, b) { return a + b; }, 0) / list.length; }

  run(AIMG, "자동 조준: 서 있는 적은 오차 범위 안에서 맞히고, 매번 조금씩 다르게 겨냥하는가", function (done) {
    var angles = aimSamples("ranger", "knight", false), bad = [], err = api.AUTO_AIM_ERR;
    if (angles.some(function (a) { return Math.abs(a) > err + 1e-6; })) bad.push("오차 범위 " + err + " 를 넘는 각도가 있음");
    if (Math.max.apply(null, angles) - Math.min.apply(null, angles) < err) bad.push("각도가 거의 안 퍼짐");
    if (Math.abs(meanOf(angles)) > err / 4) bad.push("한쪽으로 치우침 " + meanOf(angles).toFixed(3));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "400번 모두 ±" + err + " 라디안 안, 평균 " + meanOf(angles).toFixed(3));
  });

  run(AIMG, "자동 조준: 움직이는 적은 가는 쪽을 어느 정도 앞서 겨냥하되, 완벽한 선행 조준보다는 부족한가", function (done) {
    var angles = aimSamples("ranger", "knight", true), bad = [], c = api.CHARS, d = 300;
    var perfect = Math.atan2(-c.knight.speed * d / c.ranger.pSpeed, d), partial = Math.atan2(-c.knight.speed * d / c.ranger.pSpeed * api.AUTO_AIM_LEAD, d), mean = meanOf(angles);
    if (Math.abs(mean - partial) > 0.01) bad.push("평균 " + mean.toFixed(3) + " (기대 " + partial.toFixed(3) + ")");
    if (!(mean < 0 && mean > perfect + 0.05)) bad.push("완벽 조준(" + perfect.toFixed(3) + ")과 정지 조준(0) 사이가 아님: " + mean.toFixed(3));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "평균 " + mean.toFixed(3) + " — 정지 0, 완벽 " + perfect.toFixed(3));
  });

  run(AIMG, "자동 조준: 근접 캐릭터는 적이 움직여도 앞서 겨냥하지 않는가", function (done) {
    var angles = aimSamples("knight", "knight", true), mean = meanOf(angles);
    done(Math.abs(mean) > 0.01 ? "fail" : "pass", "평균 각도 " + mean.toFixed(3));
  });

  run(AIMG, "자동 조준: 움직이는 적에게 맞는 비율이 앞서 겨냥 없는 것보다 높고 완벽 조준(100%)보다 낮은가", function (done) {
    var c = api.CHARS, hitR = api.BODY_R + c.ranger.pr, d = 300, vy = c.knight.speed, flight = d / c.ranger.pSpeed;
    function hitRate(angles, leadFactor) {
      var y = vy * flight * -1, hits = angles.filter(function (a) { return Math.abs(Math.sin(a - Math.atan2(y, d)) * hyp(d, y)) <= hitR; }).length;
      return hits / angles.length;
    }
    var auto = hitRate(aimSamples("ranger", "knight", true)), still = hitRate(aimSamples("ranger", "knight", false));
        done(auto > still && auto < 0.7 && auto > 0.15 ? "pass" : "fail", "움직이는 적 자동 조준 적중 " + Math.round(auto * 100) + "% / 앞서 겨냥 없음 " + Math.round(still * 100) + "% / 수동 완벽 조준 100%");
  });

  run(AIMG, "AI 역할: 기사·창술사·대장장이는 앞, 화염술사·주술사·궁수·뇌전사수·저격수는 뒤, 은신자·자객·결투가는 틈새를 노리는 역할인가", function (done) {
    var want = { knight: "front", lancer: "front", blacksmith: "front", guardian: "front", warrior: "front", mage: "back", shaman: "back", ranger: "back", stormbow: "back", sniper: "back", frost: "back", cleric: "back", necro: "back", thrower: "back",
                 rogue: "flank", hitman: "flank", duelist: "flank", dancer: "back", engineer: "back", druid: "back", giant: "front", astrologer: "back", wraith: "front", bearer: "front", marina: "back", phantom: "flank", shielder: "front", arca: "back", hunter: "back" }, bad = [];
    if (api.CHARS.gerrard) want.gerrard = "back";
    if (api.CHARS.victor) want.victor = "front";
    if (api.CHARS.jupiter) want.jupiter = "back";
    if (api.CHARS.ares) want.ares = "front";
    if (api.CHARS.vega) want.vega = "back";
    Object.keys(want).forEach(function (c) { var got = api.CHAR_TYPES.of(c).botRole; if (got !== want[c]) bad.push(c + " " + got + " (기대 " + want[c] + ")"); });
    api.CHAR_LIST.forEach(function (c) { if (!want[c]) bad.push(c + " 역할이 정해지지 않음"); });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : Object.keys(want).length + "명 역할이 맞음");
  });

  function driveBots(W, ms, each) { for (var left = ms; left > 0; left -= 33) { W.frame(33, true); each(); } }
  function forwardAxis(blueX, blueY, redX, redY) { var d = hyp(redX - blueX, redY - blueY); return { x: (redX - blueX) / d, y: (redY - blueY) / d }; }

  run(AIMG, "AI 후방: 앞 라인 아군이 살아 있으면 마법사·궁수가 그 아군보다 앞으로 나가지 않는가", function (done) {
    var y = OPEN_Y.testfield, bad = [], rows = [];
    ["mage", "ranger", "stormbow", "sniper"].forEach(function (back) {
      withSeed(21, function () {
        withMe([meEntry("knight", "red", 700, y + 520), { id: "k", team: "blue", char: "knight", x: 700, y: y - 40 }, { id: "bk", team: "blue", char: back, x: 700, y: y - 140 }], function (W, me) {
          var k = W.ent("k"), b = W.ent("bk"), ahead = 0, n = 0, axis = forwardAxis(k.x, k.y, me.x, me.y);
          driveBots(W, 9000, function () { 
            me.hp = me.maxHp;
           
            if (!k.alive || !b.alive) return;
            n++;
            if ((b.x - k.x) * axis.x + (b.y - k.y) * axis.y > 40) ahead++;
          });
          rows.push(back + " " + ahead + "/" + n);
          if (n < 100 || ahead > n * 0.1) bad.push(back + " 앞으로 나간 프레임 " + ahead + "/" + n);
        });
      });
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "모두 앞 라인 뒤 유지 (" + rows.join(", ") + ")");
  });

  run(AIMG, "AI 후방: 앞 라인 아군이 모두 쓰러지면 제 거리까지 나와서 싸우는가", function (done) {
    var y = OPEN_Y.testfield;
    withSeed(21, function () {
      withMe([meEntry("knight", "red", 700, y + 440), { id: "k", team: "blue", char: "knight", x: 700, y: y - 40 }, { id: "bk", team: "blue", char: "mage", x: 700, y: y - 140 }], function (W, me) {
        var k = W.ent("k"), b = W.ent("bk"), nearest = Infinity;
        k.alive = false; k.hp = 0;
        driveBots(W, 7000, function () { me.hp = me.maxHp; nearest = Math.min(nearest, hyp(b.x - me.x, b.y - me.y)); });
        done(nearest < api.CHARS.mage.range ? "pass" : "fail", "가장 가까웠던 거리 " + Math.round(nearest) + " (사거리 " + api.CHARS.mage.range + ")");
      });
    });
  });

  run(AIMG, "AI 틈새: 호위가 붙은 적은 기다리고, 쓰러지기 직전이거나 호위 없는 후방 적이 보이면 달려드는가", function (done) {
    var y = OPEN_Y.testfield, bad = [], info = [];
    function trial(label, redChar, tweak) {
      var closest = Infinity;
      withSeed(5, function () {
        withMe([meEntry(redChar, "red", 700, y + 560), { id: "k", team: "blue", char: "knight", x: 640, y: y }, { id: "rg", team: "blue", char: "rogue", x: 700, y: y }], function (W, me) {
          var rg = W.ent("rg");
          if (tweak) tweak(me);
          driveBots(W, 2500, function () { closest = Math.min(closest, hyp(rg.x - me.x, rg.y - me.y)); });
        });
      });
      info.push(label + " " + Math.round(closest));
      return closest;
    }
    var wait = trial("기사", "knight", null), weak = trial("약한 기사", "knight", function (me) { me.hp = Math.round(me.maxHp * 0.3); });
    var squish = trial("무방비 마법사", "mage", null);
    if (wait < 230) bad.push("호위 있는 건강한 적에게 너무 일찍 달려듦 " + Math.round(wait));
    if (weak > 180) bad.push("쓰러지기 직전인 적을 못 노림 " + Math.round(weak));
    if (squish > 180) bad.push("무방비 후방 적을 못 노림 " + Math.round(squish));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "가장 가까웠던 거리: " + info.join(", "));
  });

  run(AIMG, "AI 틈새: 오래 기다리면 기회가 없어도 공격에 나서는가", function (done) {
    var y = OPEN_Y.testfield, closest = Infinity;
    withSeed(5, function () {
      withMe([meEntry("knight", "red", 700, y + 450), { id: "k", team: "blue", char: "knight", x: 640, y: y }, { id: "rg", team: "blue", char: "rogue", x: 700, y: y }], function (W, me) {
        var rg = W.ent("rg");
        driveBots(W, 14000, function () { me.hp = me.maxHp; closest = Math.min(closest, hyp(rg.x - me.x, rg.y - me.y)); });
      });
    });
    done(closest < 200 ? "pass" : "fail", "14초 동안 가장 가까웠던 거리 " + Math.round(closest));
  });

  function draftTeamFighters(d, side) {
    return POSITIONS.filter(function (k) { return k.charAt(0) === side; }).filter(function (k) { return api.CHARS[d.picks["p" + k]].role === "fighter"; }).length;
  }
  function autoPlay(S) {
    var clock = T0, guard = 0;
    while (!DR.draftDone(S.room.draft) && guard++ < 40) { clock += api.DRAFT_AI_MS; api.setClock(clock); tick(); }
  }

  run(AIMG, "AI 드래프트: AI 만 있는 100판에서 양 팀 모두 전사가 1명 이상인가", function (done) {
    var bad = [], none = 0;
    for (var seed = 1; seed <= 100 && bad.length < 3; seed++) {
      withDraft(POSITIONS, function (S) {
        withSeed(seed, function () {
          startDraft(S); autoPlay(S);
          var d = S.room.draft;
          if (!DR.draftDone(d)) { bad.push("시드 " + seed + ": 끝나지 않음"); return; }
          ["b", "r"].forEach(function (side) { if (!draftTeamFighters(d, side)) { none++; bad.push("시드 " + seed + ": " + side + " 팀에 전사 없음"); } });
        });
      });
    }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "100판 × 양 팀 모두 전사 1명 이상");
  });

  run(AIMG, "AI 드래프트: 사람 1명 + AI 2명 팀에서 사람이 전사가 아닌 캐릭터를 고르면 AI 중 한 명이 전사를 고르는가", function (done) {
    var bad = [];
    for (var seed = 1; seed <= 60 && bad.length < 3; seed++) {
      withDraft(["b2", "b3", "r1", "r2", "r3"], function (S) {
        withSeed(seed, function () {
          startDraft(S);
          S.as("b1"); DR.draftPick(DR.draftLeft(S.room.draft)[DR.draftLeft(S.room.draft).length - 1]);
          var clock = T0, guard = 0;
          while (S.room.draft.step < 2 && guard++ < 8) { clock += api.DRAFT_AI_MS; api.setClock(clock); tick(); }
          var mine = DR.draftLeft(S.room.draft).filter(function (c) { return api.CHARS[c].role === "caster"; })[0];
          S.as("b1"); DR.draftPick(mine);
          while (!DR.draftDone(S.room.draft) && guard++ < 40) { clock += api.DRAFT_AI_MS; api.setClock(clock); tick(); }
          var d = S.room.draft;
          if (!DR.draftDone(d)) bad.push("시드 " + seed + ": 끝나지 않음");
          else if (d.picks.pb1 !== mine) bad.push("시드 " + seed + ": 사람 선택이 바뀜");
          else if (!draftTeamFighters(d, "b")) bad.push("시드 " + seed + ": 아군에 전사 없음");
          else if (!draftTeamFighters(d, "r")) bad.push("시드 " + seed + ": 적 팀에 전사 없음");
        });
      });
    }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "60판 모두 아군·적 팀에 전사 있음, 사람의 선택은 그대로");
  });

  run(AIMG, "AI 드래프트: 이미 전사가 있는 팀의 AI 는 마음대로(전사 아님도) 고를 수 있는가", function (done) {
    var seen = {}, bad = [];
    for (var seed = 1; seed <= 40; seed++) {
      withDraft(POSITIONS, function (S) {
        withSeed(seed, function () {
          startDraft(S); autoPlay(S);
          POSITIONS.forEach(function (k) { seen[api.CHARS[S.room.draft.picks["p" + k]].role] = true; });
        });
      });
    }
    ["fighter", "caster", "shooter", "assassin"].forEach(function (r) { if (!seen[r]) bad.push(r + " 직업군이 한 번도 안 뽑힘"); });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "네 직업군 모두 뽑힘");
  });

  run(AIMG, "AI 드래프트: 앞의 사람 2명이 모두 전사가 아닌 캐릭터를 고르면 3번 AI 가 전사를 고르는가", function (done) {
    var bad = [];
    for (var seed = 1; seed <= 40 && bad.length < 3; seed++) {
      withDraft(["b3", "r1", "r2", "r3"], function (S) {
        withSeed(seed, function () {
          startDraft(S);
          S.as("b1"); DR.draftPick(DR.draftLeft(S.room.draft)[0]);
          var clock = T0, guard = 0;
          while (S.room.draft.step < 2 && guard++ < 8) { clock += api.DRAFT_AI_MS; api.setClock(clock); tick(); }
          var first = DR.draftLeft(S.room.draft).filter(function (c) { return api.CHARS[c].role === "caster"; })[0];
          S.as("b1"); DR.draftPick(first);
          while (S.room.draft.step < 4 && guard++ < 16) { clock += api.DRAFT_AI_MS; api.setClock(clock); tick(); }
          var second = DR.draftLeft(S.room.draft).filter(function (c) { return api.CHARS[c].role === "assassin"; })[0];
          S.as("b2"); DR.draftPick(second);
          while (!DR.draftDone(S.room.draft) && guard++ < 40) { clock += api.DRAFT_AI_MS; api.setClock(clock); tick(); }
          var d = S.room.draft;
          if (!DR.draftDone(d)) bad.push("시드 " + seed + ": 끝나지 않음");
          else if (d.picks.pb1 !== first || d.picks.pb2 !== second) bad.push("시드 " + seed + ": 사람 선택이 바뀜");
          else if (api.CHARS[d.picks.pb3].role !== "fighter") bad.push("시드 " + seed + ": 3번 AI 가 " + api.CHARS[d.picks.pb3].role);
        });
      });
    }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "40판 모두 3번 AI 가 전사, 사람 선택은 그대로");
  });

  run(AIMG, "AI 드래프트: 남은 전사가 없으면 1번·3번 AI 도 남은 캐릭터 중 무작위로 고르는가", function (done) {
    var bad = [], seen = {};
    withDraft(POSITIONS, function (S) {
      var d = startDraft(S);
      var noFighters = DR.draftLeft(d).filter(function (c) { return api.CHARS[c].role !== "fighter"; });
      for (var seed = 1; seed <= 40; seed++) withSeed(seed, function () {
        ["b1", "b3"].forEach(function (k) {
          var c = api.DRAFT_AI.choose(d, "p" + k, noFighters);
          if (noFighters.indexOf(c) < 0) bad.push(k + " 가 남은 목록 밖의 " + c + " 를 고름");
          seen[api.CHARS[c] && api.CHARS[c].role] = true;
        });
      });
    });
    if (Object.keys(seen).length < 3) bad.push("고른 직업군이 " + Object.keys(seen).join(","));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "전사 없는 목록에서 " + Object.keys(seen).length + "개 직업군을 무작위로 고름");
  });

  run(AIMG, "AI 드래프트 순서: 1번 픽은 전사, 2번 픽은 무작위, 3번 픽은 앞이 전사 2명이면 원거리 딜러·전사 1명이면 무작위인가", function (done) {
    var bad = [], second = {}, thirdMixed = {}, twoFighters = 0;
    function roleAt(d, k) { return api.CHARS[d.picks["p" + k]].role; }
    for (var seed = 1; seed <= 150 && bad.length < 3; seed++) {
      withDraft(POSITIONS, function (S) {
        withSeed(seed, function () {
          startDraft(S); autoPlay(S);
          var d = S.room.draft;
          if (!DR.draftDone(d)) { bad.push("시드 " + seed + ": 끝나지 않음"); return; }
          ["b", "r"].forEach(function (side) {
            var r1 = roleAt(d, side + "1"), r2 = roleAt(d, side + "2"), r3 = roleAt(d, side + "3");
            if (r1 !== "fighter") bad.push("시드 " + seed + ": " + side + "1 이 " + r1);
            second[r2] = true;
            if (r2 === "fighter") { twoFighters++; if (r3 !== "shooter") bad.push("시드 " + seed + ": " + side + " 앞 전사 2명인데 3번 픽 " + r3); }
            else thirdMixed[r3] = true;
          });
        });
      });
    }
    if (Object.keys(second).length < 3) bad.push("2번 픽 직업군이 " + Object.keys(second).join(","));
    if (Object.keys(thirdMixed).length < 3) bad.push("전사+다른 직업 뒤 3번 픽 직업군이 " + Object.keys(thirdMixed).join(","));
    if (!twoFighters) bad.push("앞 전사 2명 경우가 한 번도 안 나옴");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "1번 픽 모두 전사, 2번 픽 " + Object.keys(second).length + "개 직업군, 앞 전사 2명 " + twoFighters + "번 모두 원거리 딜러, 그 밖의 3번 픽 " + Object.keys(thirdMixed).length + "개 직업군");
  });

  run(AIMG, "전체화면: 터치로 손을 뗄 때만 전체화면을 요청하고, 거듭 실패하면 쉬었다가 다시 요청하는가", function (done) {
    var asked = 0, onFlag = false, bad = [], touch = { pointerType: "touch", target: null };
    var doc = { documentElement: { requestFullscreen: function () { asked++; return Promise.resolve(); } }, get fullscreenElement() { return onFlag ? {} : null; } };
    var keeper = new api.FullscreenKeeper(doc);
    keeper.onRelease({ pointerType: "mouse", target: null });
    if (asked) bad.push("마우스인데 요청함");
    keeper.onRelease(touch);
    if (asked !== 1) bad.push("터치인데 요청 안 함");
    onFlag = true; keeper.onRelease(touch);
    if (asked !== 1) bad.push("이미 전체화면인데 또 요청함");
    if (new api.FullscreenKeeper({ documentElement: {}, fullscreenElement: null }).supported()) bad.push("전체화면을 모르는 기기인데 된다고 함");
    var refused = 0, failing = new api.FullscreenKeeper({ documentElement: { requestFullscreen: function () { refused++; throw new Error("no"); } }, fullscreenElement: null });
    var release = function (left) {
      if (left) { failing.onRelease(touch); setTimeout(function () { release(left - 1); }, 0); return; }
      if (refused !== 3) bad.push("3번 실패한 뒤 쉬지 않음: " + refused);
      failing.restUntil = 0; failing.onRelease(touch);
      if (refused !== 4) bad.push("쉰 뒤 다시 요청하지 않음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "터치만 요청·이미 켜졌으면 안 함·3번 실패하면 쉬었다가 다시 요청");
    };
    release(6);
  });

  var CONNG = "방 연결", ROSTERG = "로비 규칙", LOBBYG = "로비 화면", MAPG = "맵 데이터";
  var ROOMS = "teambattle/rooms";

  var asyncQueue = [];
  function runAsync(group, name, fn) { asyncQueue.push({ group: group, name: name, fn: fn }); }
  function drainAsync() {
    return asyncQueue.reduce(function (chain, t) {
      return chain.then(function () {
        return new Promise(function (resolve) {
          var finished = false, timer = setTimeout(function () { finish("fail", "5초 안에 끝나지 않음"); }, 5000);
          function finish(status, detail) { if (finished) return; finished = true; clearTimeout(timer); report(t.group, t.name, status, detail); resolve(); }
          try {
            var ret = t.fn(finish);
            if (ret && ret.then) ret.then(function () { if (!finished) finish("fail", "검사가 결과를 내지 않고 끝남"); }, function (err) { finish("fail", "시험 코드 오류: " + (err && err.message)); });
          } catch (err) { finish("fail", "시험 코드 오류: " + (err && err.message)); }
        });
      });
    }, Promise.resolve());
  }
  function sleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
  function waitFor(cond, ms) {
    var end = Date.now() + (ms || 1500);
    return new Promise(function (resolve) { (function poll() { if (cond()) { resolve(true); return; } if (Date.now() > end) { resolve(false); return; } setTimeout(poll, 4); })(); });
  }

  function fakeFirebase(initial) {
    var store = initial ? JSON.parse(JSON.stringify(initial)) : {}, listeners = [], counter = 0;
    var fb = { disconnects: [], cancelled: [], writes: [], failTransactions: false, failSets: null, failOnce: false, delays: {} };
    function clone(v) { return v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)); }
    function lastSeg(path) { var p = path.split("/"); return p[p.length - 1]; }
    function getAt(path) {
      var cur = store;
      if (path) path.split("/").forEach(function (k) { cur = cur !== null && typeof cur === "object" ? cur[k] : null; if (cur === undefined) cur = null; });
      return cur === undefined ? null : cur;
    }
    function setAt(path, value) {
      var parts = path.split("/"), chain = [store], cur = store;
      for (var i = 0; i < parts.length - 1; i++) {
        if (cur[parts[i]] === undefined || cur[parts[i]] === null || typeof cur[parts[i]] !== "object") { if (value === null) return; cur[parts[i]] = {}; }
        cur = cur[parts[i]]; chain.push(cur);
      }
      var last = parts[parts.length - 1];
      if (value === null) delete cur[last]; else cur[last] = clone(value);
      for (var j = chain.length - 1; j > 0; j--) if (!Object.keys(chain[j]).length) delete chain[j - 1][parts[j - 1]];
    }
    function snapOf(path, key, value) {
      var v = value === undefined ? getAt(path) : value;
      return { key: key === undefined ? lastSeg(path) : key, val: function () { return clone(v); }, exists: function () { return v !== null; }, ref: refAt(path) };
    }
    function fire() {
      listeners.slice().forEach(function (l) {
        var now = getAt(l.path), nowJson = JSON.stringify(now === undefined ? null : now);
        if (nowJson === l.lastJson && l.started) return;
        var started = l.started; l.started = true;
        var before = l.lastObj, after = now !== null && typeof now === "object" ? now : {};
        l.lastJson = nowJson; l.lastObj = clone(after) || {};
        if (l.ev === "value") { l.fn(snapOf(l.path, undefined, now)); return; }
        var childPath = function (k) { return l.path ? l.path + "/" + k : k; };
        if (l.ev === "child_added") Object.keys(after).forEach(function (k) { if (!started || !(k in before)) l.fn(snapOf(childPath(k), k, after[k])); });
        if (!started) return;
        if (l.ev === "child_changed") Object.keys(after).forEach(function (k) { if (k in before && JSON.stringify(before[k]) !== JSON.stringify(after[k])) l.fn(snapOf(childPath(k), k, after[k])); });
        if (l.ev === "child_removed") Object.keys(before).forEach(function (k) { if (!(k in after)) l.fn(snapOf(childPath(k), k, before[k])); });
      });
    }
    function write(path, value) {
      if (fb.failSets && fb.failSets.test(path) && value !== null) return false;
      fb.writes.push(path); setAt(path, value === undefined ? null : value); return true;
    }
    function refAt(path) {
      var seg = path.split("/");
      return {
        key: lastSeg(path), path: path, parent: { key: seg.length > 1 ? seg[seg.length - 2] : null },
        child: function (p) { return refAt(path ? path + "/" + p : p); },
        once: function () {
          if (fb.failOnce) { fb.failOnce = false; return Promise.reject({ code: "NETWORK" }); }
          if (fb.delays[path]) return new Promise(function (resolve) { setTimeout(function () { resolve(snapOf(path)); }, fb.delays[path]); });
          return Promise.resolve(snapOf(path));
        },
        on: function (ev, fn) { listeners.push({ path: path, ev: ev, fn: fn, started: false, lastJson: null, lastObj: {} }); fire(); },
        off: function (ev, fn) { listeners = listeners.filter(function (l) { return !(l.path === path && l.ev === ev && (!fn || l.fn === fn)); }); },
        set: function (v) { if (!write(path, v)) return Promise.reject({ code: "PERMISSION_DENIED" }); fire(); return Promise.resolve(); },
        update: function (u) {
          var ok = true;
          Object.keys(u).forEach(function (k) { if (!write(path ? path + "/" + k : k, u[k])) ok = false; });
          fire();
          return ok ? Promise.resolve() : Promise.reject({ code: "PERMISSION_DENIED" });
        },
        remove: function () { write(path, null); fire(); return Promise.resolve(); },
        push: function (v) { var key = "pk" + (++counter); write(path + "/" + key, v); fire(); return { key: key }; },
        transaction: function (fn) {
          if (fb.failTransactions) return Promise.reject({ code: "PERMISSION_DENIED" });
          var out = fn(clone(getAt(path)));
          if (out === undefined) return Promise.resolve({ committed: false, snapshot: snapOf(path) });
          write(path, out); fire();
          return Promise.resolve({ committed: true, snapshot: snapOf(path) });
        },
        onDisconnect: function () {
          return {
            remove: function () { fb.disconnects.push(path); },
            cancel: function () { fb.cancelled.push(path); fb.disconnects = fb.disconnects.filter(function (p) { return p !== path; }); },
            set: function () {}
          };
        }
      };
    }
    fb.ref = refAt;
    fb.get = function (path) { return clone(getAt(path)); };
    fb.put = function (path, value) { write(path, value); fire(); };
    fb.drop = function () { fb.disconnects.slice().forEach(function (p) { write(p, null); }); fb.disconnects = []; fire(); };
    fb.listenerCount = function () { return listeners.length; };
    setAt(".info/connected", true);
    return fb;
  }

  var HUMAN_CHARS = api.CHAR_LIST;
  function person(nickname, team, joinedAt, charIndex, isAI) { return { nickname: nickname, isAI: !!isAI, team: team, characterType: HUMAN_CHARS[charIndex], joinedAt: joinedAt }; }
  function roomTree(code, players, over) {
    var first = Object.keys(players).filter(function (id) { return !players[id].isAI; })[0];
    var node = { mode: "pvp", map: "snow", arena: "snow", status: "lobby", hostPlayerId: first || null, createdAt: Date.now(), players: players };
    Object.keys(over || {}).forEach(function (k) { node[k] = over[k]; });
    var tree = { teambattle: { rooms: {} } };
    tree.teambattle.rooms[code] = node;
    return tree;
  }
  function startMessage() { return document.getElementById("startMsg").textContent; }
  function el(id) { return document.getElementById(id); }

  async function withNet(tree, fn) {
    var fake = fakeFirebase(tree), dbBefore = api.setDb(fake), confBefore = api.setConf({}), nickBefore = api.setNick("나"), idBefore = api.myId, timeBefore = api.CLOCK.testTime;
    api.CLOCK.testTime = null; api.clearHint();
    try { sessionStorage.removeItem(api.RESUME_KEY); } catch (e) {}
    try { return await fn(fake); }
    finally {
      if (api.room()) api.leaveRoom();
      api.setDb(dbBefore); api.setConf(confBefore); api.setNick(nickBefore); api.setMyId(idBefore); api.CLOCK.testTime = timeBefore;
      try { sessionStorage.removeItem(api.RESUME_KEY); } catch (e) {}
      el("joinCode").value = ""; el("btnCreate").disabled = false; el("btnJoin").disabled = false;
    }
  }
  function me() { return api.myId; }
  function playersIn(fake, code) { return fake.get(ROOMS + "/" + code + "/players") || {}; }

  runAsync(CONNG, "방 만들기: 5자리 코드로 방이 만들어지고 나는 방장·블루팀이며 접속이 끊기면 지워지도록 등록되는가", async function (done) {
    await withNet({}, async function (fake) {
      var bad = [];
      el("btnCreate").disabled = false;
      api.createRoom();
      if (!await waitFor(function () { return !!api.room(); })) { done("fail", "방이 안 만들어짐: " + startMessage()); return; }
      var room = api.room(), node = fake.get(ROOMS + "/" + room.code) || {}, mine = (node.players || {})[me()] || {};
      if (!/^\d{5}$/.test(room.code)) bad.push("코드 모양 " + room.code);
      if (node.mode !== "cup" || node.map !== "random" || node.arena !== "snow" || node.status !== "lobby") bad.push("기본 설정 " + JSON.stringify([node.mode, node.map, node.arena, node.status]));
      if (node.hostPlayerId !== me() || typeof node.createdAt !== "number" || node.timeScale !== undefined) bad.push("방장·시각 기록(시간 배율은 더 이상 방에 저장하지 않음)");
      if (mine.team !== "blue" || mine.isAI !== false || mine.nickname !== "나" || mine.characterType !== api.FALLBACK_CHAR || typeof mine.joinedAt !== "number") bad.push("내 기록 " + JSON.stringify(mine));
      ["players/", "ping/", "pong/"].forEach(function (k) { if (fake.disconnects.indexOf(ROOMS + "/" + room.code + "/" + k + me()) < 0) bad.push(k + " 끊김 정리가 등록 안 됨"); });
      if (api.screen() !== "lobby" || el("lobbyCode").textContent !== room.code) bad.push("화면 " + api.screen() + " / 코드 표시 " + el("lobbyCode").textContent);
      if (el("btnCreate").disabled) bad.push("방을 만든 뒤에도 버튼이 잠겨 있음");
      if (room.host !== me() || room.status !== "lobby" || room.mode !== "cup" || !api.players()[me()]) bad.push("방 상태가 구독으로 채워지지 않음: " + JSON.stringify([room.host, room.status, room.mode]));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "5자리 코드, 대회모드·랜덤 맵, 방장 나, 끊김 정리 3종 등록");
    });
  });
  runAsync(CONNG, "방 만들기: 이미 있는 코드와 겹치면 다른 코드로 다시 시도하고 기존 방은 건드리지 않는가", async function (done) {
    var taken = "23456", fresh = "34567", seq = [(23456 - 10000) / 90000 + 1e-9, (34567 - 10000) / 90000 + 1e-9], realRandom = Math.random;
    await withNet(roomTree(taken, { other: person("남", "blue", 1, 0) }), async function (fake) {
      Math.random = function () { return seq.length ? seq.shift() : realRandom(); };
      try { api.createRoom(); if (!await waitFor(function () { return !!api.room(); })) { done("fail", "방이 안 만들어짐: " + startMessage()); return; } }
      finally { Math.random = realRandom; }
      var bad = [];
      if (api.room().code !== fresh) bad.push("새 코드 " + api.room().code + " (기대 " + fresh + ")");
      if (fake.get(ROOMS + "/" + taken + "/hostPlayerId") !== "other" || Object.keys(playersIn(fake, taken)).join() !== "other") bad.push("기존 방이 바뀜");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "겹친 " + taken + " 을 건너뛰고 " + fresh + " 로 만듦");
    });
  });
  runAsync(CONNG, "방 만들기 실패: 연결이 없으면 안내, 데이터베이스가 거절하면 안내하고 버튼을 다시 풀어 주는가", async function (done) {
    var bad = [];
    await withNet({}, async function (fake) {
      api.setDb(null);
      api.createRoom();
      if (startMessage().indexOf("온라인 연결을 할 수 없어요") < 0 || api.room()) bad.push("연결 없음 안내: '" + startMessage() + "'");
      api.setDb(fake); fake.failTransactions = true;
      api.createRoom();
      await waitFor(function () { return startMessage().indexOf("방을 만들지 못했어요") >= 0; });
      if (startMessage().indexOf("데이터베이스 규칙") < 0 || api.room() || el("btnCreate").disabled) bad.push("거절 안내: '" + startMessage() + "', 버튼 잠김 " + el("btnCreate").disabled);
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "연결 없음·데이터베이스 거절 안내, 버튼 복구");
  });

  var JOIN_CASES = [
    ["블루 1명 → 인원이 적은 레드", { b1: person("가", "blue", 1, 0) }, {}, "red"],
    ["블루 1·레드 1 → 같으면 블루", { b1: person("가", "blue", 1, 0), r1: person("나", "red", 2, 1) }, {}, "blue"],
    ["3대3 가득, 관전 비어 있음 → 관전", { b1: person("a", "blue", 1, 0), b2: person("b", "blue", 2, 1), b3: person("c", "blue", 3, 2), r1: person("d", "red", 4, 3), r2: person("e", "red", 5, 4), r3: person("f", "red", 6, 5) }, {}, "spec"],
    ["3대3 가득·관전도 참 → 가득 찼어요", { b1: person("a", "blue", 1, 0), b2: person("b", "blue", 2, 1), b3: person("c", "blue", 3, 2), r1: person("d", "red", 4, 3), r2: person("e", "red", 5, 4), r3: person("f", "red", 6, 5), s1: person("g", "spec", 7, 6), s2: person("h", "spec", 8, 7), s3: person("i", "spec", 9, 8) }, {}, "방이 가득 찼어요."],
    ["게임 중 → 관전", { b1: person("가", "blue", 1, 0), r1: person("나", "red", 2, 1) }, { status: "playing" }, "spec"],
    ["게임 중·관전 2명 → 셋째 관전", { b1: person("가", "blue", 1, 0), s1: person("관", "spec", 2, 1), s2: person("관2", "spec", 3, 2) }, { status: "playing" }, "spec"],
    ["게임 중·관전도 참", { b1: person("가", "blue", 1, 0), s1: person("관", "spec", 2, 1), s2: person("관2", "spec", 3, 2), s3: person("관3", "spec", 4, 3) }, { status: "playing" }, "게임 중이고 관전자 자리(3명)도 찼어요."],
    ["연습모드 방", { b1: person("가", "blue", 1, 0) }, { mode: "practice" }, "혼자 연습 중인 방이라 들어갈 수 없어요."],
    ["AI 만 있는 방", { ai1: person("AI1", "blue", 1, 0, true) }, {}, "그런 방이 없어요. 코드를 확인해 주세요."]
  ];
  runAsync(CONNG, "방 입장: 인원이 적은 팀 → 같으면 블루 → 가득 차면 관전 순으로 배정하고, 연습방·없는 방·가득 찬 방은 이유를 안내하는가", async function (done) {
    var bad = [], code = "45678";
    for (var i = 0; i < JOIN_CASES.length; i++) {
      var c = JOIN_CASES[i];
      await withNet(roomTree(code, c[1], c[2]), async function (fake) {
        el("joinCode").value = "45-678 ";
        api.joinRoom();
        await waitFor(function () { return api.room() || startMessage(); }, 400);
        await sleep(10);
        var want = c[3], joined = !!api.room();
        if (want.length <= 5 && /^(red|blue|spec)$/.test(want)) {
          var rec = playersIn(fake, code)[me()];
          if (!joined || !rec || rec.team !== want) bad.push(c[0] + ": 배정 " + (rec && rec.team) + " (기대 " + want + ") " + startMessage());
          else if (rec.nickname !== "나" || rec.isAI !== false || (want !== "spec" && api.takenInMatch(playersIn(fake, code), want, rec.characterType, me()))) bad.push(c[0] + ": 기록 " + JSON.stringify(rec));
        } else if (joined || startMessage().indexOf(want) < 0) bad.push(c[0] + ": 안내 '" + startMessage() + "' (기대 '" + want + "')");
      });
    }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : JOIN_CASES.length + "가지 입장 규칙이 모두 맞음");
  });

  runAsync(CONNG, "방 입장 입력 검사: 5자리가 아니거나 연결이 없으면 입장하지 않고 안내하는가", async function (done) {
    var bad = [];
    await withNet(roomTree("56789", { b1: person("가", "blue", 1, 0) }), async function (fake) {
      el("joinCode").value = "1234"; api.joinRoom();
      if (startMessage().indexOf("방 코드 5자리") < 0 || api.room()) bad.push("4자리 안내 '" + startMessage() + "'");
      el("joinCode").value = "abcde"; api.joinRoom();
      if (startMessage().indexOf("방 코드 5자리") < 0) bad.push("숫자가 아닌 코드 안내 '" + startMessage() + "'");
      el("joinCode").value = "56789"; api.setDb(null); api.joinRoom();
      if (startMessage().indexOf("온라인 연결을 할 수 없어요") < 0 || api.room()) bad.push("연결 없음 안내 '" + startMessage() + "'");
      api.setDb(fake);
      el("joinCode").value = "99999"; api.joinRoom();
      await waitFor(function () { return startMessage().indexOf("그런 방이 없어요") >= 0; }, 400);
      if (startMessage().indexOf("그런 방이 없어요") < 0 || el("btnJoin").disabled) bad.push("없는 방 안내 '" + startMessage() + "' 버튼 잠김 " + el("btnJoin").disabled);
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "자리수·숫자·연결·없는 방 안내와 버튼 복구");
  });

  runAsync(CONNG, "방장 순서(nextHost): 사람만, 블루 → 레드 → 관전 순으로, 같은 팀이면 먼저 들어온 사람인가", async function (done) {
    var bad = [], ps = { a: person("a", "blue", 5, 0), b: person("b", "blue", 2, 1), c: person("c", "red", 1, 2), d: person("d", "spec", 0, 3), e: person("e", "blue", 0, 4, true) };
    if (api.nextHost(ps) !== "b") bad.push("블루 먼저 " + api.nextHost(ps));
    delete ps.a; delete ps.b;
    if (api.nextHost(ps) !== "c") bad.push("블루가 없으면 레드 " + api.nextHost(ps));
    delete ps.c;
    if (api.nextHost(ps) !== "d") bad.push("관전뿐이면 관전 " + api.nextHost(ps));
    delete ps.d;
    if (api.nextHost(ps) !== undefined) bad.push("AI 만 있으면 없음 " + api.nextHost(ps));
    if (api.nextHost({ x: { nickname: "x", isAI: false, team: "zzz", joinedAt: 1 }, y: person("y", "spec", 9, 0) }) !== "y") bad.push("알 수 없는 팀은 맨 뒤");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "블루 > 레드 > 관전 > 기타, 같은 팀은 입장 순, AI 제외");
  });
  runAsync(CONNG, "방장 이어받기: 방장이 나가도 더 우선인 사람이 있으면 그대로 두고, 내가 다음 차례일 때만 방장을 이어받는가", async function (done) {
    var code = "11111", players = { H: person("방장", "blue", 1, 0), O: person("다른블루", "blue", 3, 1) };
    await withNet(roomTree(code, players), async function (fake) {
      var bad = [], mineRec = person("나", "red", 5, 2);
      fake.put(ROOMS + "/" + code + "/players/" + me(), mineRec);
      api.enterRoom(code);
      await waitFor(function () { return api.players()[me()] && api.room().hostLoaded; });
      if (api.room().host !== "H") bad.push("처음 방장 " + api.room().host);
      fake.put(ROOMS + "/" + code + "/players/H", null);
      await sleep(10);
      if (fake.get(ROOMS + "/" + code + "/hostPlayerId") !== "H") bad.push("블루 O 가 먼저인데 내가 방장을 가져감");
      fake.put(ROOMS + "/" + code + "/players/O", null);
      await waitFor(function () { return fake.get(ROOMS + "/" + code + "/hostPlayerId") === me(); }, 400);
      if (fake.get(ROOMS + "/" + code + "/hostPlayerId") !== me() || api.room().host !== me()) bad.push("마지막 사람인 내가 방장이 안 됨");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "H 이탈 → O 가 다음(변화 없음) → O 이탈 → 내가 방장");
    });
  });
  runAsync(CONNG, "방장이 AI 로 남은 방에 들어가면 사람인 내가 방장을 이어받는가", async function (done) {
    var code = "22222";
    await withNet(roomTree(code, { ai1: person("AI1", "blue", 1, 0, true) }, { hostPlayerId: "ai1" }), async function (fake) {
      fake.put(ROOMS + "/" + code + "/players/" + me(), person("나", "red", 5, 1));
      api.enterRoom(code);
      await waitFor(function () { return fake.get(ROOMS + "/" + code + "/hostPlayerId") === me(); }, 400);
      var mineIsHost = fake.get(ROOMS + "/" + code + "/hostPlayerId") === me();
      done(mineIsHost ? "pass" : "fail", mineIsHost ? "AI 방장 → 내가 방장" : "방장이 내가 아님: " + fake.get(ROOMS + "/" + code + "/hostPlayerId"));
    });
  });

  function currentId() { var id = api.setMyId(null); api.setMyId(id); return id; }
  function draftRoom(code, players, seq, lineup) {
    var names = {}; Object.keys(seq).forEach(function (k) { names[seq[k]] = seq[k]; });
    return roomTree(code, players, { mode: "cup", status: "draft", lineup: lineup || null, draft: { seq: seq, names: names, step: 0, stepAt: Date.now() } });
  }
  function seatsOf(fake, code) { return fake.get(ROOMS + "/" + code + "/draft/seq") || {}; }

  runAsync(CONNG, "밴픽 자리 찾기: 저장된 기록이 없어도 시작 명단으로 빈자리를 찾고, 자동 재접속도 빈자리로 들어가며, 자리가 다 찼으면 관전으로 들어가는가", async function (done) {
    var bad = [], lineup = { O: { t: "red", n: "상대" }, mine: { t: "blue", n: "나" } };
    async function byCode(seq, players, wantTeam, label) {
      api.SEATS.forget();
      await withNet(draftRoom("51111", players, seq, lineup), async function (fake) {
        el("joinCode").value = "51111"; api.joinRoom();
        await waitFor(function () { return api.room() && playersIn(fake, "51111")[currentId()]; });
        var mine = playersIn(fake, "51111")[currentId()] || {}, order = seatsOf(fake, "51111");
        var seated = Object.keys(order).filter(function (k) { return order[k] === currentId(); }).length;
        if (mine.team !== wantTeam || seated !== (wantTeam === "blue" ? 1 : 0)) bad.push(label + ": 팀 " + mine.team + ", 자리 " + seated);
      });
    }
    await byCode({ r1: "O" }, { O: person("상대", "red", 1, 0) }, "blue", "빈자리가 있을 때 코드 입장");
    await byCode({ b1: "A", b2: "B", b3: "C", r1: "O" }, { O: person("상대", "red", 1, 0) }, "spec", "자리가 다 찼을 때 코드 입장");
    await withNet(draftRoom("52222", { O: person("상대", "red", 1, 0) }, { r1: "O" }), async function (fake) {
      fake.put(ROOMS + "/52222/players/" + currentId(), person("나", "blue", 3, 1));
      api.enterRoom("52222"); await waitFor(function () { return api.players()[currentId()]; });
      fake.put(ROOMS + "/52222/players/" + currentId(), null);
      await waitFor(function () { return playersIn(fake, "52222")[currentId()]; }, 3000);
      var order = seatsOf(fake, "52222"), mine = playersIn(fake, "52222")[currentId()] || {};
      if (mine.team !== "blue" || order.b1 !== currentId()) bad.push("자동 재접속 뒤 자리 없음: " + mine.team + " " + JSON.stringify(order));
    });
    api.SEATS.forget();
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "명단으로 빈자리 복귀, 자동 재접속도 빈자리, 다 차면 관전");
  });

  runAsync(CONNG, "진행 중인 방 보호: 밴픽 중 모두 끊긴 방은 5분 동안 코드로 들어갈 수 있고, 지난 방과 대기실은 그대로 닫히며, 끊긴 사람이 있으면 마지막 사람이 나가도 방이 남는가", async function (done) {
    var bad = [], MIN = 60000;
    async function emptyRoom(status, minutesAgo, wantEnter) {
      api.SEATS.forget();
      var tree = draftRoom("53333", {}, { b1: "mine", r1: "O" }, null), node = tree.teambattle.rooms["53333"];
      node.status = status; node.draft.names.mine = "나"; node.draft.stepAt = Date.now() - minutesAgo * MIN; node.createdAt = Date.now() - 30 * MIN;
      await withNet(tree, async function (fake) {
        el("joinCode").value = "53333"; api.joinRoom();
        await waitFor(function () { return !!api.room(); }, 400);
        if (!!api.room() !== wantEnter) bad.push(status + " " + minutesAgo + "분 지난 빈 방: " + (api.room() ? "들어감" : "못 들어감"));
        if (wantEnter && api.room()) {
          await waitFor(function () { return fake.get(ROOMS + "/53333/hostPlayerId") === currentId(); }, 1500);
          if (currentId() !== "mine") bad.push("빈 방에서 내 자리를 못 찾음");
          if (fake.get(ROOMS + "/53333/hostPlayerId") !== currentId()) bad.push("빈 방으로 돌아왔는데 방장이 없음");
        }
      });
    }
    await emptyRoom("draft", 2, true);
    await emptyRoom("draft", 7, false);
    await emptyRoom("lobby", 2, false);
    async function lastLeaves(othersGone, wantRoom) {
      await withNet(draftRoom("54444", {}, { r1: "O" }), async function (fake) {
        fake.put(ROOMS + "/54444/draft/seq/b1", currentId());
        if (othersGone) fake.put(ROOMS + "/54444/draft/gone/O", true);
        fake.put(ROOMS + "/54444/players/" + currentId(), person("나", "blue", 3, 1));
        api.enterRoom("54444"); await waitFor(function () { return api.players()[currentId()] && api.room().draft; });
        api.leaveRoom(); await sleep(60);
        if (!!fake.get(ROOMS + "/54444/status") !== wantRoom) bad.push(othersGone ? "모두 직접 나갔는데 방이 남음" : "끊긴 상대가 있는데 방이 지워짐");
      });
    }
    await lastLeaves(false, true);
    await lastLeaves(true, false);
    api.SEATS.forget();
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "2분 지난 밴픽 방 입장·방장 복구, 7분·대기실은 닫힘, 끊긴 사람이 있을 때만 방 유지");
  });

  runAsync(CONNG, "방 나가기: 마지막 사람이면 방을 지우고, 아니면 방장이 나갈 때 다음 사람에게 넘기며, 화면·상태를 처음으로 되돌리는가", async function (done) {
    var bad = [];
    await withNet({}, async function (fake) {
      api.createRoom(); await waitFor(function () { return !!api.room(); });
      var code = api.room().code;
      api.leaveRoom();
      await waitFor(function () { return !fake.get(ROOMS + "/" + code); }, 400);
      if (fake.get(ROOMS + "/" + code)) bad.push("마지막 사람이 나갔는데 방이 남음");
      if (api.room() || api.screen() !== "start" || Object.keys(api.players()).length) bad.push("나간 뒤 상태 " + api.screen());
      if (fake.cancelled.map(String).filter(function (p) { return p.indexOf("players/" + me()) >= 0; }).length !== 1) bad.push("끊김 정리 취소가 안 됨");
      if (sessionStorage.getItem(api.RESUME_KEY)) bad.push("이어하기 기록이 남음");
    });
    await withNet(roomTree("33333", { H: person("방장", "blue", 1, 0), O: person("다음", "red", 2, 1) }), async function (fake) {
      fake.put(ROOMS + "/33333/players/" + me(), person("나", "blue", 3, 2));
      fake.put(ROOMS + "/33333/hostPlayerId", me());
      api.enterRoom("33333"); await waitFor(function () { return api.players()[me()]; });
      api.leaveRoom();
      await waitFor(function () { return fake.get(ROOMS + "/33333/hostPlayerId") === "H"; }, 400);
      if (fake.get(ROOMS + "/33333/hostPlayerId") !== "H" || playersIn(fake, "33333")[me()]) bad.push("방장이 나갔는데 다음 사람(블루 H)에게 안 넘어감: " + fake.get(ROOMS + "/33333/hostPlayerId"));
    });
    await withNet(roomTree("44444", { H: person("방장", "blue", 1, 0) }), async function (fake) {
      fake.put(ROOMS + "/44444/players/" + me(), person("나", "red", 3, 1));
      api.enterRoom("44444"); await waitFor(function () { return api.players()[me()]; });
      api.leaveRoom(); await sleep(20);
      if (fake.get(ROOMS + "/44444/hostPlayerId") !== "H" || playersIn(fake, "44444")[me()]) bad.push("방장이 아닌 내가 나갔는데 방장이 바뀜");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "마지막 사람 → 방 삭제, 방장 이탈 → 다음 사람, 일반 이탈 → 방장 유지");
  });
  runAsync(CONNG, "방이 사라지면(방장이 지움) '방이 종료되었어요' 안내와 함께 첫 화면으로 돌아오는가", async function (done) {
    await withNet(roomTree("55555", { H: person("방장", "blue", 1, 0) }), async function (fake) {
      fake.put(ROOMS + "/55555/players/" + me(), person("나", "red", 3, 1));
      api.enterRoom("55555"); await waitFor(function () { return api.players()[me()]; });
      fake.put(ROOMS + "/55555", null);
      await waitFor(function () { return !api.room(); }, 400);
      var bad = [];
      if (api.room() || api.screen() !== "start" || startMessage().indexOf("방이 종료되었어요") < 0) bad.push("화면 " + api.screen() + " 안내 '" + startMessage() + "'");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "종료 안내 + 첫 화면");
    });
  });
  runAsync(CONNG, "연결이 잠깐 끊겨 내 기록이 지워지면 같은 기록으로 다시 들어가고 끊김 정리를 다시 등록하는가", async function (done) {
    await withNet(roomTree("66666", { H: person("방장", "blue", 1, 0) }), async function (fake) {
      var mine = person("나", "red", 3, 1), bad = [];
      fake.put(ROOMS + "/66666/players/" + me(), mine);
      api.enterRoom("66666"); await waitFor(function () { return api.players()[me()]; });
      var armed = fake.disconnects.length;
      fake.put(ROOMS + "/66666/players/" + me(), null);
      await waitFor(function () { return playersIn(fake, "66666")[me()]; }, 600);
      var back = playersIn(fake, "66666")[me()];
      if (!back || JSON.stringify(back) !== JSON.stringify(mine)) bad.push("다시 들어가지 못함: " + JSON.stringify(back));
      if (!api.room() || api.screen() !== "lobby") bad.push("방에서 쫓겨남 " + api.screen());
      await sleep(10);
      if (fake.disconnects.length <= armed) bad.push("끊김 정리가 다시 등록되지 않음 (" + fake.disconnects.length + " < " + armed + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "같은 기록으로 복귀, 방 유지");
    });
  });

  runAsync(CONNG, "방 상태 구독: 방 설정·방장·참가자 변화가 반영되고 상태에 따라 화면(로비·드래프트·게임)이 바뀌는가", async function (done) {
    var code = "77777";
    await withNet(roomTree(code, { H: person("방장", "blue", 1, 0) }), async function (fake) {
      var bad = [], base = ROOMS + "/" + code + "/";
      fake.put(base + "players/" + me(), person("나", "red", 3, 1));
      api.enterRoom(code); await waitFor(function () { return api.players()[me()]; });
      var room = api.room();
      fake.put(base + "mode", "cup"); if (room.mode !== "cup") bad.push("모드 반영 " + room.mode);
      fake.put(base + "map", "river"); if (room.map !== "river") bad.push("맵 반영 " + room.map);
      fake.put(base + "hostPlayerId", me()); if (room.host !== me()) bad.push("방장 반영 " + room.host);
      fake.put(base + "players/X", person("새", "blue", 9, 3)); if (!api.players().X) bad.push("참가자 추가 반영");
      fake.put(base + "players/X/team", "red"); if (api.players().X.team !== "red") bad.push("참가자 변경 반영");
      fake.put(base + "players/X", null); if (api.players().X) bad.push("참가자 삭제 반영");
      var seen = [];
      ["draft", "lobby", "countdown", "playing", "ended"].forEach(function (st) { fake.put(base + "status", st); seen.push(st + ":" + api.screen()); });
      var want = "draft:draft lobby:lobby countdown:game playing:game ended:game";
      if (seen.join(" ") !== want) bad.push("화면 전이 " + seen.join(" ") + " (기대 " + want + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "모드·맵·방장·참가자 반영, 상태별 화면 " + seen.join(" "));
    });
  });

  runAsync(CONNG, "이어하기 저장: 방에 있을 때만 코드·내 아이디·내 기록을 저장하고, 3분이 지나거나 깨진 기록은 읽지 않는가", async function (done) {
    await withNet(roomTree("88888", { H: person("방장", "blue", 1, 0) }), async function (fake) {
      var bad = [];
      api.saveResume();
      if (sessionStorage.getItem(api.RESUME_KEY)) bad.push("방 밖에서 저장됨");
      fake.put(ROOMS + "/88888/players/" + me(), person("나", "red", 3, 1));
      api.enterRoom("88888"); await waitFor(function () { return api.players()[me()]; });
      api.saveResume();
      var saved = api.readResume();
      if (!saved || saved.code !== "88888" || saved.id !== me() || saved.me.team !== "red" || Math.abs(saved.at - Date.now()) > 2000) bad.push("저장 내용 " + JSON.stringify(saved));
      var raw = JSON.parse(sessionStorage.getItem(api.RESUME_KEY));
      raw.at = Date.now() - api.RESUME_MS - 1; sessionStorage.setItem(api.RESUME_KEY, JSON.stringify(raw));
      if (api.readResume()) bad.push("오래된 기록을 읽음");
      sessionStorage.setItem(api.RESUME_KEY, "{깨짐"); if (api.readResume()) bad.push("깨진 기록을 읽음");
      sessionStorage.setItem(api.RESUME_KEY, JSON.stringify({ code: "1", at: Date.now() })); if (api.readResume()) bad.push("필드가 빠진 기록을 읽음");
      api.clearResume(); if (sessionStorage.getItem(api.RESUME_KEY)) bad.push("지우기");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "방 안에서만 저장, 만료·깨짐·누락 거부, 지우기");
    });
  });
  runAsync(CONNG, "이어하기 팀 정하기(resumeTeam): 로비가 아니면 그대로, 팀이 안 찼으면 그대로, 찼으면 관전, 관전도 차면 못 들어가는가", async function (done) {
    var bad = [], mineRed = person("나", "red", 5, 0), ps = {};
    ps[me()] = mineRed;
    var teamFull = function (team, n) { for (var i = 0; i < n; i++) ps[team + i] = person(team + i, team, i, i + 1); };
    if (api.resumeTeam(mineRed, ps, "playing") !== "red") bad.push("게임 중에는 그대로");
    if (api.resumeTeam(person("관", "spec", 1, 0), ps, "lobby") !== "spec") bad.push("관전은 그대로");
    teamFull("red", 2);
    if (api.resumeTeam(mineRed, ps, "lobby") !== "red") bad.push("레드 2명 + 나 → 그대로");
    teamFull("red", 3);
    if (api.resumeTeam(mineRed, ps, "lobby") !== "spec") bad.push("레드가 찼으면 관전으로");
    ps.spec0 = person("관", "spec", 9, 9); ps.spec1 = person("관2", "spec", 10, 10);
    if (api.resumeTeam(mineRed, ps, "lobby") !== "spec") bad.push("관전 2명이면 셋째 관전으로");
    ps.spec2 = person("관3", "spec", 11, 11);
    if (api.resumeTeam(mineRed, ps, "lobby") !== null) bad.push("관전도 차면 null");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "6가지 경우가 모두 맞음");
  });
  runAsync(CONNG, "이어하기 입장(tryResume): 저장된 방이 있으면 같은 아이디·팀으로 다시 들어가고, 방이 없거나 가득 차면 기록을 지우고 안내하는가", async function (done) {
    var bad = [], mine = person("나", "red", 5, 1);
    function save(code) { sessionStorage.setItem(api.RESUME_KEY, JSON.stringify({ code: code, id: "resumeMe", me: mine, at: Date.now() })); }
    await withNet(roomTree("90001", { H: person("방장", "blue", 1, 0) }), async function (fake) {
      save("90001"); api.tryResume();
      await waitFor(function () { return api.room(); }, 500);
      var rec = playersIn(fake, "90001").resumeMe;
      if (!api.room() || api.room().code !== "90001" || !rec || rec.team !== "red" || !api.players().resumeMe) bad.push("다시 들어가지 못함 " + JSON.stringify(rec));
      api.leaveRoom();
    });
    await withNet({}, async function () {
      save("90002"); api.tryResume();
      await waitFor(function () { return !sessionStorage.getItem(api.RESUME_KEY); }, 500);
      if (api.room() || sessionStorage.getItem(api.RESUME_KEY)) bad.push("없는 방인데 기록이 남음");
    });
    var full = { b0: person("a", "blue", 1, 0), b1: person("b", "blue", 2, 1), b2: person("c", "blue", 3, 2), r0: person("d", "red", 4, 3), r1: person("e", "red", 5, 4), r2: person("f", "red", 6, 5), s0: person("g", "spec", 7, 6), s1: person("h", "spec", 8, 7), s2: person("i", "spec", 9, 8) };
    await withNet(roomTree("90003", full), async function () {
      save("90003"); api.tryResume();
      await waitFor(function () { return startMessage().indexOf("가득 차서") >= 0; }, 500);
      if (api.room() || startMessage().indexOf("이전 방이 가득 차서") < 0 || sessionStorage.getItem(api.RESUME_KEY)) bad.push("가득 찬 방 안내 '" + startMessage() + "'");
    });
    await withNet({}, async function () {
      api.setDb(null); save("90004"); api.tryResume();
      if (sessionStorage.getItem(api.RESUME_KEY)) bad.push("연결이 없는데 기록이 남음");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "복귀·없는 방·가득 참·연결 없음 4가지 처리");
  });
  runAsync(CONNG, "오래 지나 이어하기: 남은 사람이 있으면 돌아가고, 빈 방이거나 다른 학생의 기록이면 들어가지 않는가", async function (done) {
    var bad = [], mine = person("나", "red", 5, 1), past = Date.now() - 1800000;
    function save(storage, code, extra) { storage.setItem(api.RESUME_KEY, JSON.stringify(Object.assign({ code: code, id: "resumeOld", me: mine, at: past }, extra))); }
    function mineMark() { return window.PORTAL_USER && window.PORTAL_USER.uid ? "u:" + window.PORTAL_USER.uid : "n:" + api.nickName(); }
    function clean() { [sessionStorage, localStorage].forEach(function (storage) { storage.removeItem(api.RESUME_KEY); }); }
    try {
      await withNet(roomTree("90021", { H: person("방장", "blue", 1, 0) }), async function (fake) {
        save(sessionStorage, "90021"); api.tryResume();
        await waitFor(function () { return api.room(); }, 500);
        if (!api.room() || !playersIn(fake, "90021").resumeOld) bad.push("30분 뒤 돌아가지 못함");
        api.leaveRoom();
      });
      clean();
      await withNet(roomTree("90022", {}), async function () {
        save(sessionStorage, "90022"); api.tryResume();
        await waitFor(function () { return !sessionStorage.getItem(api.RESUME_KEY); }, 500);
        if (api.room()) { bad.push("30분 지난 빈 방에 들어감"); api.leaveRoom(); }
      });
      clean();
      await withNet(roomTree("90023", { H: person("방장", "blue", 1, 0) }), async function () {
        save(localStorage, "90023", { who: "u:someoneElse" }); api.tryResume();
        await waitFor(function () { return api.room(); }, 300);
        if (api.room()) { bad.push("다른 학생의 기록으로 들어감"); api.leaveRoom(); }
      });
      clean();
      await withNet(roomTree("90024", { H: person("방장", "blue", 1, 0) }), async function (fake) {
        save(localStorage, "90024", { who: mineMark() }); api.tryResume();
        await waitFor(function () { return api.room(); }, 500);
        if (!api.room() || !playersIn(fake, "90024").resumeOld) bad.push("크롬을 다시 연 뒤 대기실로 못 돌아감");
        api.leaveRoom();
        if (localStorage.getItem(api.RESUME_KEY)) bad.push("방 나가기 뒤 기기 기록이 남음");
      });
    } finally { clean(); }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "남은 방 복귀·빈 방 거절·다른 학생 거절·기기 기록 복귀");
  });
  runAsync(CONNG, "경기 자리 되찾기(SeatReclaim): 경기 중 나간 학생이 코드로 들어오거나 새 탭을 열면 관전이 아니라 원래 팀·자리·캐릭터로 돌아가는가", async function (done) {
    var bad = [], seatBefore = localStorage.getItem(api.SEAT_KEY);
    function seat(team, c, slot, nick) { return { team: team, c: HUMAN_CHARS[c], ai: false, s: slot, n: nick }; }
    function liveId() { var cur = api.setMyId(""); api.setMyId(cur); return cur; }
    function playing(players, roster) { return roomTree("90011", players, { status: "playing", startAt: Date.now(), roster: roster }); }
    var host = { H: person("방장", "blue", 1, 0) };
    try {
      localStorage.removeItem(api.SEAT_KEY);
      await withNet(playing(host, { H: seat("blue", 0, 1, "방장"), gone: seat("red", 2, 2, "나") }), async function (fake) {
        var firstId = liveId();
        el("joinCode").value = "90011"; api.joinRoom();
        await waitFor(function () { return api.room(); }, 500);
        var rec = playersIn(fake, "90011").gone;
        if (liveId() !== "gone" || !rec || rec.team !== "red" || rec.slot !== 2 || rec.characterType !== HUMAN_CHARS[2] || rec.isAI !== false || rec.nickname !== "나") bad.push("닉네임으로 되찾기 " + liveId() + " " + JSON.stringify(rec));
        if (playersIn(fake, "90011")[firstId]) bad.push("새 아이디로도 들어감");
        api.leaveRoom();
      });
      await withNet(playing(Object.assign({ gone: person("나", "red", 2, 2) }, host), { H: seat("blue", 0, 1, "방장"), gone: seat("red", 2, 2, "나") }), async function (fake) {
        el("joinCode").value = "90011"; api.joinRoom();
        await waitFor(function () { return api.room(); }, 500);
        var rec = playersIn(fake, "90011")[liveId()];
        if (liveId() === "gone" || !rec || rec.team !== "spec") bad.push("이미 있는 자리를 가져감 " + liveId());
        api.leaveRoom();
      });
      await withNet(playing(host, { H: seat("blue", 0, 1, "방장"), oldMe: seat("blue", 1, 2, "옛이름") }), async function (fake) {
        sessionStorage.removeItem(api.RESUME_KEY);
        localStorage.setItem(api.SEAT_KEY, JSON.stringify({ code: "90011", id: "oldMe", at: Date.now() }));
        api.tryResume();
        await waitFor(function () { return api.room(); }, 500);
        var rec = playersIn(fake, "90011").oldMe;
        if (liveId() !== "oldMe" || !rec || rec.team !== "blue" || rec.slot !== 2 || rec.characterType !== HUMAN_CHARS[1]) bad.push("새 탭 되찾기 " + liveId() + " " + JSON.stringify(rec));
        api.leaveRoom();
        if (localStorage.getItem(api.SEAT_KEY)) bad.push("방 나가기 뒤 자리 기록이 남음");
      });
      await withNet(roomTree("90011", host, { status: "lobby", roster: { gone: seat("red", 2, 2, "나") } }), async function (fake) {
        localStorage.setItem(api.SEAT_KEY, JSON.stringify({ code: "90011", id: "gone", at: Date.now() }));
        api.tryResume();
        await waitFor(function () { return !localStorage.getItem(api.SEAT_KEY); }, 500);
        if (api.room() || localStorage.getItem(api.SEAT_KEY)) bad.push("경기 중이 아닌 방으로 되찾기");
      });
    } finally {
      if (seatBefore === null) localStorage.removeItem(api.SEAT_KEY); else localStorage.setItem(api.SEAT_KEY, seatBefore);
    }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "닉네임·저장된 아이디로 되찾기, 남아 있는 자리·경기 밖 방은 거절");
  });

  async function lobbyOf(fake, code, others, me0, over) {
    var players = Object.assign({}, others), mineKey = api.myId;
    players[mineKey] = me0;
    fake.put(ROOMS + "/" + code, roomTree(code, players, Object.assign({ hostPlayerId: me() }, over || {})).teambattle.rooms[code]);
    api.enterRoom(code);
    await waitFor(function () { return api.players()[mineKey] && api.room().hostLoaded && api.screen() === "lobby"; });
    await sleep(5);
    return ROOMS + "/" + code + "/";
  }

  runAsync(ROSTERG, "자리 규칙 함수: 정원·인원 세기·같은 캐릭터 금지(관전 제외)·비어 있는 캐릭터 고르기·이동 가능 판정이 맞는가", async function (done) {
    var bad = [], L = HUMAN_CHARS, ps = { a: person("a", "blue", 1, 0), b: person("b", "red", 2, 1), s: person("s", "spec", 3, 2) };
    if (api.capOf("blue") !== api.TEAM_MAX || api.capOf("red") !== 3 || api.capOf("spec") !== api.SPEC_MAX) bad.push("정원");
    if (api.countIn(ps, "blue") !== 1 || api.countIn(ps, "blue", "a") !== 0 || api.countIn(ps, "none") !== 0) bad.push("인원 세기");
    if (!api.isPlayingTeam("blue") || !api.isPlayingTeam("red") || api.isPlayingTeam("spec") || api.isPlayingTeam(undefined)) bad.push("경기 팀 판정");
    if (!api.takenInMatch(ps, "blue", L[1], "a")) bad.push("레드가 고른 캐릭터는 블루도 못 고름");
    if (api.takenInMatch(ps, "blue", L[1], "b")) bad.push("본인 제외");
    if (api.takenInMatch(ps, "blue", L[2], "a")) bad.push("관전이 고른 캐릭터는 막지 않음");
    if (api.takenInMatch(ps, "spec", L[0], "x")) bad.push("관전 팀은 아무 캐릭터나");
    if (api.freeCharOn({}, "blue", "x") !== api.FALLBACK_CHAR) bad.push("비었으면 기본 캐릭터");
    var taken = {}; taken.t1 = { team: "blue", characterType: api.FALLBACK_CHAR };
    var next = api.freeCharOn(taken, "red", "x");
    if (next === api.FALLBACK_CHAR || next !== L.filter(function (c) { return c !== api.FALLBACK_CHAR; })[0]) bad.push("기본 캐릭터가 있으면 목록 순서 첫 번째 " + next);
    var all = {}; L.forEach(function (c, i) { all["z" + i] = { team: i % 2 ? "red" : "blue", characterType: c }; });
    if (api.freeCharOn(all, "blue", "x") !== api.FALLBACK_CHAR) bad.push("모두 찼으면 기본 캐릭터");
    if (api.onlyOneMsg(L[0]).indexOf(api.CHARS[L[0]].name) < 0) bad.push("안내문에 캐릭터 이름");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "정원·세기·경기 팀·중복 금지·빈 캐릭터 11가지 확인");
  });
  runAsync(ROSTERG, "팀 이동(pickTeam): 자리가 있고 로비일 때만 옮기고, 이미 다른 팀이 고른 캐릭터면 비어 있는 캐릭터로 바꾸며 안내하는가", async function (done) {
    var bad = [], code = "10101";
    await withNet({}, async function (fake) {
      var others = { r1: person("레드", "red", 1, 0), r2: person("레드2", "red", 2, 3) };
      var base = await lobbyOf(fake, code, others, person("나", "blue", 3, 0));
      if (api.canMoveTo("blue")) bad.push("같은 팀으로는 이동 불가");
      api.pickTeam("red"); await sleep(20);
      var rec = playersIn(fake, code)[me()];
      if (rec.team !== "red") bad.push("레드로 안 옮겨짐");
      if (rec.characterType === HUMAN_CHARS[0] || api.takenInMatch(playersIn(fake, code), "red", rec.characterType, me())) bad.push("겹친 캐릭터를 안 바꿈: " + rec.characterType);
      if (el("startHint").textContent.indexOf("바꿨어요") < 0) bad.push("바꿈 안내 '" + el("startHint").textContent + "'");
      fake.put(base + "players/b1", person("블1", "blue", 5, 6)); fake.put(base + "players/b2", person("블2", "blue", 6, 7)); fake.put(base + "players/b3", person("블3", "blue", 7, 8));
      await sleep(5);
      if (api.canMoveTo("blue")) bad.push("블루가 가득인데 이동 가능");
      api.pickTeam("blue"); await sleep(10);
      if (playersIn(fake, code)[me()].team !== "red") bad.push("가득 찬 팀으로 옮겨짐");
      fake.put(base + "players/s1", person("관", "spec", 8, 9)); fake.put(base + "players/s2", person("관2", "spec", 9, 10));
      await sleep(5);
      if (!api.canMoveTo("spec")) bad.push("관전 2명인데 이동 불가");
      fake.put(base + "players/s3", person("관3", "spec", 10, 11));
      await sleep(5);
      if (api.canMoveTo("spec")) bad.push("관전이 찼는데 이동 가능");
      fake.put(base + "status", "playing"); await sleep(5);
      fake.put(base + "players/b3", null); await sleep(5);
      if (api.canMoveTo("blue")) bad.push("게임 중에는 이동 불가");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "이동·캐릭터 교체 안내·가득 참·관전 정원·게임 중 잠금");
  });
  runAsync(ROSTERG, "캐릭터 고르기(pickChar): 이미 다른 사람이 고른 캐릭터는 못 고르고 안내하며, 빈 캐릭터와 관전 중에는 고를 수 있는가", async function (done) {
    var bad = [], code = "20202";
    await withNet({}, async function (fake) {
      var L = HUMAN_CHARS, base = await lobbyOf(fake, code, { r1: person("레드", "red", 1, 1) }, person("나", "blue", 3, 0));
      api.pickChar(L[1]); await sleep(10);
      if (playersIn(fake, code)[me()].characterType !== L[0]) bad.push("남이 고른 캐릭터로 바뀜");
      if (el("startHint").textContent.indexOf("이미 다른 사람이 고른 캐릭터") < 0) bad.push("안내 '" + el("startHint").textContent + "'");
      api.pickChar(L[2]); await sleep(10);
      if (playersIn(fake, code)[me()].characterType !== L[2]) bad.push("빈 캐릭터를 못 고름");
      fake.put(base + "players/" + me() + "/team", "spec"); await sleep(5);
      api.pickChar(L[1]); await sleep(10);
      if (playersIn(fake, code)[me()].characterType !== L[1]) bad.push("관전은 겹쳐도 고를 수 있어야 함");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "겹침 거부+안내, 빈 캐릭터 선택, 관전 예외");
  });
  runAsync(ROSTERG, "게임 방식·맵 고르기: 방장·로비에서만 바뀌고, 연습모드는 혼자일 때만 되며 AI 를 치우고 맵을 연습장으로 바꾸는가", async function (done) {
    var bad = [], code = "30303";
    await withNet({}, async function (fake) {
      var base = await lobbyOf(fake, code, { r1: person("레드", "red", 1, 1) }, person("나", "blue", 3, 0));
      var mode = function () { return fake.get(base + "mode"); }, map = function () { return fake.get(base + "map"); };
      api.setMode("cup"); await sleep(5);
      if (mode() !== "cup") bad.push("대회모드로 안 바뀜");
      var writes = fake.writes.length; api.setMode("cup"); if (fake.writes.length !== writes) bad.push("같은 모드를 또 씀");
      api.setMapChoice("river"); await sleep(5); if (map() !== "river") bad.push("맵 안 바뀜");
      writes = fake.writes.length; api.setMapChoice("river"); if (fake.writes.length !== writes) bad.push("같은 맵을 또 씀");
      api.setMode("practice"); await sleep(5);
      if (mode() === "practice" || el("startHint").textContent.indexOf("혼자 있을 때만") < 0) bad.push("둘이 있는데 연습모드가 됨 / 안내 '" + el("startHint").textContent + "'");
      fake.put(base + "players/r1", null); fake.put(base + "players/ai1", person("AI1", "red", 4, 2, true)); fake.put(base + "players/" + me() + "/team", "spec"); await sleep(5);
      api.setMode("practice"); await sleep(10);
      var ps = playersIn(fake, code);
      if (mode() !== "practice" || map() !== "practice" || ps.ai1 || ps[me()].team !== "blue") bad.push("연습모드 전환 결과 " + JSON.stringify([mode(), map(), !!ps.ai1, ps[me()].team]));
      api.setMode("pvp"); await sleep(5);
      if (mode() !== "pvp" || map() !== "random") bad.push("연습모드를 나오면 맵이 랜덤으로 돌아와야 함 " + map());
      fake.put(base + "players/h2", person("방장2", "red", 9, 3)); fake.put(base + "hostPlayerId", "h2"); await sleep(5);
      api.setMode("cup"); api.setMapChoice("dungeon"); await sleep(5);
      if (mode() !== "pvp" || map() !== "random") bad.push("방장이 아닌데 바뀜");
      fake.put(base + "hostPlayerId", me()); fake.put(base + "status", "playing"); await sleep(5);
      api.setMode("cup"); api.setMapChoice("dungeon"); await sleep(5);
      if (mode() !== "pvp" || map() !== "random") bad.push("게임 중에 바뀜");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "모드·맵 변경, 연습모드 조건·정리, 방장·로비 제한");
  });
  runAsync(ROSTERG, "AI 추가·삭제: 방장이 팀 정원까지만 추가하고, 이름은 비어 있는 AI번호를, 캐릭터는 겹치지 않게 고르며, 사람은 삭제되지 않는가", async function (done) {
    var bad = [], code = "40404";
    await withNet({}, async function (fake) {
      var base = await lobbyOf(fake, code, { r1: person("레드", "red", 1, 0) }, person("나", "blue", 3, 1));
      for (var i = 0; i < 4; i++) { api.addAi("red"); await sleep(3); }
      var ai = function () { var ps = playersIn(fake, code); return Object.keys(ps).filter(function (id) { return ps[id].isAI; }); };
      if (ai().length !== 2) bad.push("레드 정원(사람 1 + AI " + ai().length + ")을 못 지킴");
      var ps = playersIn(fake, code), names = ai().map(function (id) { return ps[id].nickname; }).sort().join();
      if (names !== "AI_1,AI_2") bad.push("이름 " + names);
      var dup = ai().some(function (id) { return api.takenInMatch(ps, "red", ps[id].characterType, id); });
      if (dup) bad.push("AI 캐릭터가 겹침");
      var first = ai().filter(function (id) { return ps[id].nickname === "AI_1"; })[0];
      api.removeAi(first); await sleep(5);
      api.addAi("red"); await sleep(5);
      ps = playersIn(fake, code);
      if (ai().map(function (id) { return ps[id].nickname; }).sort().join() !== "AI_1,AI_2") bad.push("지운 번호 AI_1 을 다시 쓰지 않음");
      api.removeAi("r1"); await sleep(5);
      if (!playersIn(fake, code).r1) bad.push("사람이 삭제됨");
      fake.put(base + "hostPlayerId", "r1"); await sleep(5);
      var count = ai().length; api.addAi("blue"); await sleep(5);
      if (ai().length !== count) bad.push("방장이 아닌데 AI 추가");
      api.removeAi(ai()[0]); await sleep(5);
      if (ai().length !== count) bad.push("방장이 아닌데 AI 삭제");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "정원·이름·중복 없음·번호 재사용·사람 보호·방장 제한");
  });
  runAsync(ROSTERG, "팀 바꾸기 버튼: 방장이 누르면 블루·레드 전원이 서로 바뀌고 관전은 그대로이며 안내가 뜨는가", async function (done) {
    var bad = [], code = "50505";
    await withNet({}, async function (fake) {
      var base = await lobbyOf(fake, code, { r1: person("레드", "red", 1, 1), s1: person("관", "spec", 2, 2) }, person("나", "blue", 3, 0));
      el("btnSwapTeams").click(); await sleep(15);
      var ps = playersIn(fake, code);
      if (ps[me()].team !== "red" || ps.r1.team !== "blue" || ps.s1.team !== "spec") bad.push("바꾼 결과 " + [ps[me()].team, ps.r1.team, ps.s1.team].join());
      if (el("startHint").textContent.indexOf("두 팀의 자리를 바꿨어요") < 0) bad.push("안내 '" + el("startHint").textContent + "'");
      fake.put(base + "hostPlayerId", "r1"); await sleep(5);
      el("btnSwapTeams").click(); await sleep(10);
      if (playersIn(fake, code)[me()].team !== "red") bad.push("방장이 아닌데 바뀜");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "전원 교체·관전 유지·안내·방장 제한");
  });
  runAsync(ROSTERG, "맵 고르기 목록(mapChoices)·무작위 맵(resolveArena)·모드 이름이 맞는가", async function (done) {
    var bad = [], ids = function (l) { return l.map(function (m) { return m.id; }).join(); }, real = Math.random;
    if (ids(api.mapChoices("pvp")) !== ["random"].concat(api.MAP_IDS).join()) bad.push("일반모드 목록 " + ids(api.mapChoices("pvp")));
    if (ids(api.mapChoices("practice")) !== ["practice"].concat(api.MAP_IDS).join()) bad.push("연습모드 목록");
    if (api.resolveArena("river") !== "river" || api.resolveArena("practice") !== "practice") bad.push("정해진 맵은 그대로");
    try {
      Math.random = function () { return 0.99; }; if (api.resolveArena("random") !== api.MAP_IDS[api.MAP_IDS.length - 1]) bad.push("무작위 끝");
      Math.random = function () { return 0; }; if (api.resolveArena("random") !== api.MAP_IDS[0] || api.resolveArena(undefined) !== api.MAP_IDS[0]) bad.push("무작위 처음");
    } finally { Math.random = real; }
    if (api.modeName("pvp") !== "일반모드" || api.modeName("practice") !== "연습모드" || api.modeName("cup") !== "대회모드" || api.modeName(null) !== "모드 선택 중") bad.push("모드 이름");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "목록·무작위·모드 이름 확인");
  });

  runAsync(LOBBYG, "로비 화면(방장): 시작 버튼은 양 팀에 사람이 있어야 켜지고, 인원 안내·자리 버튼·모드 버튼이 방장 기준으로 보이는가", async function (done) {
    var bad = [], code = "60606";
    await withNet({}, async function (fake) {
      var base = await lobbyOf(fake, code, {}, person("나", "blue", 3, 0));
      api.renderLobby();
      if (el("btnStart").hidden || !el("btnStart").disabled || el("startHint").textContent.indexOf("양 팀에 1명 이상") < 0) bad.push("혼자일 때 시작 버튼 " + el("btnStart").hidden + el("btnStart").disabled + " '" + el("startHint").textContent + "'");
      if (el("listBlue").textContent.indexOf("나") < 0 || el("listBlue").innerHTML.indexOf("👑") < 0) bad.push("블루 목록에 내 이름·방장 표시");
      if (el("listRed").querySelectorAll("[data-ai-add=red]").length !== 3) bad.push("레드 빈 자리 AI 추가 버튼 " + el("listRed").querySelectorAll("[data-ai-add=red]").length);
      if (!el("btnJoinBlue").hidden || el("btnJoinRed").hidden || el("btnJoinRed").disabled || el("btnSpec").hidden) bad.push("팀 이동 버튼 표시");
      var modeOn = el("modeBtns").querySelector(".on");
      if (!modeOn || modeOn.getAttribute("data-id") !== "pvp" || el("modeBtns").querySelector("[disabled]")) bad.push("모드 버튼 표시");
      api.addAi("red"); await sleep(10); api.renderLobby();
      if (el("btnStart").disabled || el("startHint").textContent !== "") bad.push("양 팀 1명씩 '" + el("startHint").textContent + "' 잠김 " + el("btnStart").disabled);
      api.addAi("red"); await sleep(10); api.renderLobby();
      if (el("btnStart").disabled || el("startHint").textContent !== "") bad.push("인원이 달라도 안내가 없어야 함 '" + el("startHint").textContent + "'");
      if (el("listRed").innerHTML.indexOf("data-ai-del") < 0) bad.push("AI 빼기 버튼");
      fake.put(base + "players/" + me() + "/team", "spec"); await sleep(10); api.renderLobby();
      if (el("btnJoinBlue").hidden || el("btnJoinRed").hidden || !el("btnSpec").hidden) bad.push("관전일 때 버튼");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "시작 조건·인원 안내·AI 버튼·이동 버튼·모드 버튼");
  });
  runAsync(LOBBYG, "버전 검사: 옛 빌드인 선수가 있으면 시작을 막고 이름을 알리며, 모두 같으면 풀리는가", async function (done) {
    var bad = [], code = "61616", build = api.buildNumber;
    await withNet({}, async function (fake) {
      var base = await lobbyOf(fake, code, { r1: person("레드", "red", 2, 1) }, person("나", "blue", 3, 0));
      api.builds.enforce = true;
      api.builds.gate.caughtUp = Infinity;
      try {
        api.builds.sync(); await sleep(10); api.renderLobby();
        if (playersIn(fake, code)[me()].ver !== build) bad.push("내 빌드 번호를 적지 않음");
        if (!el("btnStart").disabled || el("startHint").textContent.indexOf("레드 학생의 버전이 낮아요") !== 0) bad.push("옛 선수인데 안내 '" + el("startHint").textContent + "'");
        api.startGame(); await sleep(10);
        if (fake.get(base + "status") !== "lobby") bad.push("막혀야 하는데 시작됨");
        fake.put(base + "players/r1/ver", build); await sleep(10); api.renderLobby();
        if (el("btnStart").disabled || el("startHint").textContent !== "") bad.push("같은 빌드인데 안내 '" + el("startHint").textContent + "'");
        fake.put(base + "players/r1/ver", build + 1); await sleep(10); api.renderLobby();
        if (el("startHint").textContent.indexOf("나 학생의 버전이 낮아요") !== 0) bad.push("내가 옛 빌드인데 안내 '" + el("startHint").textContent + "'");
      } finally {
        api.builds.enforce = false;
        api.builds.gate.caughtUp = 0;
      }
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "옛 선수·옛 방장 모두 막고, 같으면 시작 가능");
  });
  runAsync(LOBBYG, "로비 화면(방장이 아닐 때): 시작 버튼 숨김, 모드·AI 버튼 잠김, 시작을 기다린다는 안내가 붙는가", async function (done) {
    var bad = [], code = "70707";
    await withNet({}, async function (fake) {
      await lobbyOf(fake, code, { H: person("방장", "blue", 1, 1), r1: person("레드", "red", 2, 2) }, person("나", "blue", 3, 0), { hostPlayerId: "H" });
      api.renderLobby();
      if (!el("btnStart").hidden) bad.push("방장이 아닌데 시작 버튼 보임");
      if (el("startHint").textContent.indexOf("방장이 시작하기를 기다리는 중… ") !== 0) bad.push("안내 '" + el("startHint").textContent + "'");
      if (el("modeBtns").querySelectorAll(".modeBtn:not([disabled])").length) bad.push("모드 버튼이 안 잠김");
      if (el("listBlue").querySelector("[data-ai-add]") || el("listRed").querySelector("[data-ai-add]")) bad.push("AI 추가 버튼이 보임");
      if (!el("btnSwapTeams").hidden) bad.push("팀 바꾸기 버튼이 보임");
      if (el("listBlue").innerHTML.indexOf("👑") < 0 || el("listBlue").innerHTML.indexOf("방장") < 0) bad.push("방장 표시");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "시작·AI·팀 바꾸기 버튼 숨김/잠김, 안내, 방장 표시");
  });
  runAsync(LOBBYG, "로비 화면: 같은 캐릭터를 사람이 겹쳐 고르면(AI 끼리는 제외) 시작을 막고 안내, 연습·대회모드는 모드에 맞게 표시하는가", async function (done) {
    var bad = [], code = "80808";
    await withNet({}, async function (fake) {
      var base = await lobbyOf(fake, code, { r1: person("레드", "red", 2, 0) }, person("나", "blue", 3, 0));
      api.renderLobby();
      if (!el("btnStart").disabled || el("startHint").textContent.indexOf("같은 캐릭터(") < 0) bad.push("겹침 안내 '" + el("startHint").textContent + "'");
      fake.put(base + "players/r1", person("AI", "red", 2, 0, true)); await sleep(10); api.renderLobby();
      if (!el("btnStart").disabled) bad.push("사람과 AI 가 겹치면 사람 쪽이 막혀야 함");
      fake.put(base + "players/" + me() + "/characterType", HUMAN_CHARS[5]); fake.put(base + "players/ai2", person("AI2", "red", 3, 0, true)); await sleep(10); api.renderLobby();
      if (el("btnStart").disabled) bad.push("AI 끼리 겹치는 건 막으면 안 됨: '" + el("startHint").textContent + "'");
      fake.put(base + "mode", "cup"); fake.put(base + "players/r1/isAI", false); await sleep(10); api.renderLobby();
      if (el("btnStart").disabled || el("listBlue").innerHTML.indexOf('class="ch"') >= 0) bad.push("대회모드 표시(캐릭터 이름 숨김) 시작 잠김 " + el("btnStart").disabled);
      fake.put(base + "mode", "practice"); fake.put(base + "map", "practice"); await sleep(10); api.renderLobby();
      if (el("btnStart").disabled || el("startHint").textContent.indexOf("연습 봇을 상대로") < 0 || el("listSpec").textContent !== "없음" || !el("btnSpec").disabled) bad.push("연습모드 표시 '" + el("startHint").textContent + "' " + el("listSpec").textContent);
      fake.put(base + "players/" + me() + "/team", "spec"); await sleep(10); api.renderLobby();
      if (!el("btnStart").disabled || el("startHint").textContent.indexOf("연습할 팀을 골라") < 0) bad.push("연습모드에서 관전이면 안내 '" + el("startHint").textContent + "'");
      fake.put(base + "mode", null); await sleep(10); api.renderLobby();
      if (!el("btnStart").disabled || el("startHint").textContent.indexOf("게임 방식을 먼저") < 0) bad.push("모드 없음 안내 '" + el("startHint").textContent + "'");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "겹침·AI 예외·대회·연습·모드 없음 표시");
  });
  runAsync(LOBBYG, "로비 화면: 팀·관전 정원이 차면 이동 버튼이 잠기고, 관전자 목록과 일시 안내(flashHint)가 표시되는가", async function (done) {
    var bad = [], code = "91919";
    await withNet({}, async function (fake) {
      var others = { b1: person("블1", "blue", 1, 1), b2: person("블2", "blue", 2, 2), b3: person("블3", "blue", 3, 3), s1: person("관전러", "spec", 4, 4), s2: person("관전2", "spec", 6, 6), s3: person("관전3", "spec", 7, 7) };
      await lobbyOf(fake, code, others, person("나", "red", 5, 0), { hostPlayerId: "b1" });
      api.renderLobby();
      if (!el("btnJoinBlue").disabled || el("btnJoinRed").hidden === false || !el("btnSpec").disabled) bad.push("가득 찬 팀·관전 버튼 잠금 " + el("btnJoinBlue").disabled + el("btnSpec").disabled);
      var specNames = Array.prototype.map.call(el("listSpec").querySelectorAll(".specName"), function (n) { return n.textContent; }).join("|");
      if (specNames !== "관전러|관전2|관전3") bad.push("관전자 목록 '" + el("listSpec").textContent + "'");
      api.flashHint("임시 안내입니다");
      if (el("startHint").textContent !== "임시 안내입니다") bad.push("일시 안내 '" + el("startHint").textContent + "'");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "정원 잠금·관전자 목록·일시 안내");
  });

  runAsync(LOBBYG, "캐릭터 카드: 내 카드는 누르면 뒤집히고 다른 카드는 골라지며(남이 고른 카드는 잠김), 대회모드는 보기 전용이고, 모두 뒤집기·확대·Esc 가 동작하는가", async function (done) {
    var bad = [], code = "12121", lockedByGuard = !!document.querySelector("[data-guard]");
    await withNet({}, async function (fake) {
      var L = HUMAN_CHARS, base = await lobbyOf(fake, code, { r1: person("레드", "red", 1, 1) }, person("나", "blue", 3, 0));
      await sleep(10);
      var cards = function () { return [].slice.call(el("chars").querySelectorAll(".charCard")); };
      var card = function (c) { return cards().filter(function (b) { return b.getAttribute("data-c") === c; })[0]; };
      var flippedCount = function () { return cards().filter(function (b) { return b.classList.contains("flip"); }).length; };
      var myChar = function () { return playersIn(fake, code)[me()].characterType; };
      if (cards().length !== L.length) bad.push("카드 수 " + cards().length + " (기대 " + L.length + ")");
      if (!card(L[0]) || card(L[0]).className.indexOf(" on") < 0) bad.push("내 카드 표시");
      card(L[0]).click();
      if (!card(L[0]).classList.contains("flip") || myChar() !== L[0]) bad.push("내 카드를 누르면 뒤집히기만 해야 함");
      card(L[0]).click();
      if (card(L[0]).classList.contains("flip")) bad.push("다시 누르면 앞면");
      card(L[2]).click(); await sleep(15);
      if (myChar() !== L[2]) bad.push("다른 카드를 눌러도 캐릭터가 안 바뀜");
      card(L[1]).click(); await sleep(10);
      if (myChar() !== L[2] || !card(L[1]).disabled) bad.push("남이 고른 카드는 잠겨 있어 눌러도 안 바뀌어야 함: 캐릭터 " + myChar() + ", 잠김 " + card(L[1]).disabled);
      el("btnFlipAll").click();
      if (flippedCount() !== cards().length) bad.push("모두 뒤집기 " + flippedCount());
      el("btnFlipAll").click();
      if (flippedCount() !== 0) bad.push("다시 누르면 모두 앞면 " + flippedCount());
      var box = el("charCardBox");
      el("btnZoomChars").click();
      if (!box.classList.contains("zoomed")) bad.push("확대가 안 됨");
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
      if (box.classList.contains("zoomed") && !lockedByGuard) bad.push("Esc 로 확대가 안 풀림");
      if (lockedByGuard && box.classList.contains("zoomed")) el("btnZoomChars").click();
      fake.put(base + "mode", "cup"); await sleep(10); api.renderLobby();
      card(L[3]).click(); await sleep(10);
      if (myChar() !== L[2] || !card(L[3]).classList.contains("flip")) bad.push("대회모드는 캐릭터를 고르지 않고 뒤집기만 해야 함");
      card(L[3]).click();
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "내 카드 뒤집기·선택·남이 고른 카드 잠김·모두 뒤집기·확대·Esc·대회모드 보기 전용");
  });

  var MAP_CASES = api.MAP_IDS.concat(["practice"]);
  MAP_CASES.forEach(function (id) {
    run(MAPG, "맵 데이터 '" + id + "': 가로 16×세로 25 대칭, 장애물·물·다리·덤불 목록이 맵 글자와 맞고 출발 자리가 비어 있는가", function (done) {
      api.loadMapData(id);
      var bad = [], rows = api.mapRows(), cols = rows[0].length, half = api.MAPS[id].blueHalf;
      if (cols !== 16 || rows.length !== half.length * 2 - 1) bad.push("크기 " + cols + "×" + rows.length);
      rows.forEach(function (row, r) {
        if (row.length !== cols) bad.push((r + 1) + "행 길이 " + row.length);
        if (row !== rows[rows.length - 1 - r].split("").reverse().join("")) bad.push((r + 1) + "행이 점대칭이 아님");
      });
      var o = api.obstacles();
      var blocking = 0; rows.forEach(function (row) { for (var c = 0; c < row.length; c++) if ("#xot".indexOf(row.charAt(c)) >= 0) blocking++; });
      var areaOf = function (list) { return list.reduce(function (s, q) { return s + q.w * q.h; }, 0); };
      if (areaOf(o.walls) !== blocking * api.TILE * api.TILE) bad.push("벽 면적이 글자 수와 다름 " + areaOf(o.walls) + " vs " + blocking * api.TILE * api.TILE);
      var water = 0; rows.forEach(function (row) { for (var c = 0; c < row.length; c++) if (row.charAt(c) === "~") water++; });
      if (areaOf(o.water) !== water * api.TILE * api.TILE) bad.push("물 면적");
      var bridge = 0; rows.forEach(function (row) { for (var c = 0; c < row.length; c++) if (row.charAt(c) === "=") bridge++; });
      if (areaOf(api.bridges()) !== bridge * api.TILE * api.TILE) bad.push("다리 면적");
      var bush = 0; rows.forEach(function (row) { for (var c = 0; c < row.length; c++) if (row.charAt(c) === '"') bush++; });
      var ids = api.bushIds(), tagged = 0; for (var i = 0; i < ids.length; i++) if (ids[i] !== undefined) tagged++;
      var tiles = [].concat.apply([], api.bushTiles()).length;
      if (tagged !== bush || tiles !== bush) bad.push("덤불 칸 수 글자 " + bush + " / 표시 " + tagged + " / 묶음 " + tiles);
      var team;
      ["blue", "red"].forEach(function (t) {
        [1, 2, 3].forEach(function (slot) {
          var sp = api.spawnOf(t, slot, id), why = blockedAt(sp.x, sp.y);
          if (why) bad.push(t + " " + slot + "번 출발 자리가 " + why);
        });
      });
      if (api.tileX(0) !== api.BOUND.l + api.TILE / 2 || api.tileY(2) !== api.BOUND.t + 2.5 * api.TILE) bad.push("칸 좌표 공식");
      var again = JSON.stringify(api.obstacles()); api.loadMapData(id);
      if (JSON.stringify(api.obstacles()) !== again) bad.push("같은 맵을 다시 읽으면 결과가 달라짐");
      done(bad.length ? "fail" : "pass", bad.length ? bad.slice(0, 4).join(" / ") : "벽 " + o.walls.length + "·물 " + o.water.length + "·덤불 " + bush + "칸, 출발 자리 6곳 비어 있음");
    });
  });
  run(MAPG, "맵 데이터: 없는 맵 이름은 눈 마을 광장로 읽고, 반쪽 지도 합치기(fullMap)는 가운데 줄을 한 번만 쓰는가", function (done) {
    api.loadMapData("없는맵");
    var bad = [];
    if (api.currentMap() !== "snow") bad.push("없는 맵 → " + api.currentMap());
    var full = api.fullMap(["aa", "bc", "de"]);
    if (full.join("|") !== "aa|bc|de|cb|aa") bad.push("합친 결과 " + full.join("|"));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "눈 마을 광장로 대체, 합치기 aa|bc|de|cb|aa");
  });

  var NETG = "상태 주고받기", JUDGEG = "경기 진행·판정", CATG = "캐릭터 정보·설명", TIMEG = "시간 배율", SCRG = "화면 전환", STATSVG = "통계 창", SOUNDG = "소리", NICKG = "닉네임";

  function recordRef(W) {
    var cap = { updates: [], sets: [], removes: [], pushes: [] };
    function node(path) {
      return {
        child: function (p) { return node(path ? path + "/" + p : p); },
        update: function (u) { cap.updates.push({ path: path, u: JSON.parse(JSON.stringify(u)) }); return Promise.resolve(); },
        set: function (v) { cap.sets.push({ path: path, v: v }); return Promise.resolve(); },
        remove: function () { cap.removes.push(path); return Promise.resolve(); },
        push: function (v) { cap.pushes.push({ path: path, v: v }); return { key: "k" + cap.pushes.length }; },
        on: function () {}, off: function () {},
        once: function () { return Promise.resolve({ val: function () { return null; } }); },
        transaction: function () { return Promise.resolve({ committed: false }); }
      };
    }
    W.room.ref = node("");
    return cap;
  }
  function updateWith(cap, key) { return cap.updates.filter(function (x) { return key in x.u; }); }

  run(NETG, "상태 문자열: packState → stateOf 로 위치·체력·게이지·시간값·해골·보호막까지 같은 값으로 풀리는가", function (done) {
    var y = OPEN_Y.testfield; api.MATCH.stateByKey = {};
    var W = world("testfield", [{ id: "a", team: "blue", char: "necro", x: 333.4, y: y + 10.6, angle: 1.1 }, { id: "b", team: "red", char: "knight", x: 700, y: y }]);
    var a = W.ent("a"), start = W.room.startAt, bad = [];
    Object.assign(a, { mv: true, hp: 77.2, alive: true, gauge: 6.37, dmg: 123.46, deaths: 2, kills: 3, heal: 17.4, skillDur: 3000, stunDealt: 2.34, slowDealt: 1.25, slowWeight: 0.456, skillDmg: 77.77, blocked: 44.6, frostStacks: 2, shield: true, assists: 4 });
    api.STATE_TIMES.forEach(function (k, i) { a[k] = start + 1000.4 + i * 100; });
    a.slowUntil = start + 5000; a.slows = [{ mul: 0.6, until: start + 5000 }];
    a.minions = [{ x: 10.2, y: 20.7, angle: 0.5, hp: 41.2, atkAt: start + 500, born: start + 100, n: 1 }, { x: 99.5, y: 5, angle: 3, hp: 0, atkAt: 0, born: start + 200, n: 2 }];
    api.MATCH.stateByKey[api.stKey("blue", api.players().a.slot)] = api.packState(a);
    var o = api.stateOf(api.players().a);
    var check = function (name, got, want) { if (got !== want) bad.push(name + " " + got + " (기대 " + want + ")"); };
    check("x", o.x, Math.round(a.x)); check("y", o.y, Math.round(a.y)); check("mv", o.mv, true); check("full", o.full, true);
    if (Math.abs(o.angle - a.angle) > 0.03) bad.push("angle " + o.angle);
    check("hp", o.hp, Math.ceil(a.hp)); check("alive", o.alive, true); check("gauge", o.gauge, 6.4); check("dmg", o.dmg, 123.5); check("deaths", o.deaths, 2); check("kills", o.kills, 3);
    check("heal", o.heal, 17); check("skillDur", o.skillDur, 3000);
    api.STATE_TIMES.forEach(function (k) { check(k, o[k], Math.round(a[k] - start) + start); });
    check("slowMul", o.slowMul, 0.6); check("stunDealt", o.stunDealt, 2.3); check("slowDealt", o.slowDealt, 1.3); check("slowWeight", o.slowWeight, 0.46);
    check("blocked", o.blocked, 45); check("frostStacks", o.frostStacks, 2); check("shield", o.shield, true); check("assists", o.assists, 4); check("skillDmg", o.skillDmg, 77.8);
    check("해골 수", o.minions.length, 2);
    var m = o.minions[0];
    if (m.x !== 10 || m.y !== 21 || m.hp !== 42 || m.n !== 1 || m.atkAt !== start + 500 || m.born !== start + 100 || Math.abs(m.angle - 0.5) > 0.03) bad.push("해골 0 " + JSON.stringify(m));
    if (o.minions[1].hp !== 0 || o.minions[1].atkAt !== 0) bad.push("해골 1 " + JSON.stringify(o.minions[1]));
    done(bad.length ? "fail" : "pass", bad.length ? bad.slice(0, 5).join(" / ") : "위치·체력·게이지·시간 " + api.STATE_TIMES.length + "개·해골 2마리·보호막·통계값 모두 일치");
  });
  run(STATSG, "스킬 비율: 평범한 기본 공격만 빼고 스킬·강화 기본 공격·패시브·추가 피해를 모두 스킬 피해로 세는가", function (done) {
    var y = OPEN_Y.testfield, bad = [];
    var W = world("testfield", [{ id: "a", team: "blue", char: "stormbow", x: 150, y: y }, { id: "b", team: "red", char: "ranger", x: 350, y: y }]);
    var A = W.ent("a"), T = W.ent("b");
    T.hp = T.maxHp = 100000;
    var seen = function (name, wantDmg, wantSkill, act) {
      var dmg0 = A.dmg || 0, skill0 = A.skillDmg || 0;
      act(); W.frame(FRAME);
      var dmg = Math.round((A.dmg || 0) - dmg0), skill = Math.round((A.skillDmg || 0) - skill0);
      if (dmg !== wantDmg || skill !== wantSkill) bad.push(name + " 피해 " + dmg + " 스킬 " + skill + " (기대 " + wantDmg + "/" + wantSkill + ")");
    };
    seen("기본 공격", 10, 0, function () { api.damage(T, 10, "a", true, null, null); });
    seen("강화 기본 공격", 10, 10, function () { api.damage(T, 10, "a", true, "skill", null); });
    seen("스킬", 10, 10, function () { api.damage(T, 10, "a", false, "blizzard", null); });
    seen("3중첩 빙결 피해", 70, 60, function () { api.damage(T, 10, "a", true, null, { extraHit: api.fixedHit(60) }); });
    seen("평상시 튕기는 번개", 10, 10, function () { api.onZap({ pts: [[T.x, T.y]], tgt: ["b"], team: "blue", owner: "a", dmg: 10, over: 0, createdAt: api.now ? api.now() : Date.now() }); });
    seen("선봉장 추가 피해(bd)", 7, 7, function () { W.room.ref.child("hits/a").push({ d: 0, b: 0, t: W.room.startAt + 1000, bd: 7 }); });
    var shotDamage = function (buffed) {
      A.buffUntil = buffed ? W.t() + 5000 : 0; A.zapHits = 0; A.cdUntil = 0; A.stunUntil = 0;
      var dmg0 = A.dmg || 0, skill0 = A.skillDmg || 0;
      api.fireBasic(A, 0); W.step(SB.cd + 100);
      return { dmg: (A.dmg || 0) - dmg0, skill: (A.skillDmg || 0) - skill0 };
    };
    var plain = shotDamage(false), over = shotDamage(true);
    if (!(plain.dmg > 0) || plain.skill !== 0) bad.push("평상시 화살 " + JSON.stringify(plain));
    if (!(over.dmg > 0) || over.skill !== over.dmg) bad.push("과충전 화살 " + JSON.stringify(over));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "평범한 기본 공격만 스킬 0, 강화 기본 공격·과충전 화살·스킬·패시브·bd 는 스킬로 셈");
  });
  run(NETG, "상태 문자열: 막 만든 캐릭터는 체력 가득·시간값 0·해골 없음으로, 상태가 없거나 짧으면 출발 자리·위치만으로 풀리는가", function (done) {
    var y = OPEN_Y.testfield; api.MATCH.stateByKey = {};
    var W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "necro", x: 500, y: y }]), bad = [];
    var a = W.ent("a");
    api.MATCH.stateByKey[api.stKey("blue", api.players().a.slot)] = api.packState(a);
    var o = api.stateOf(api.players().a);
    if (!o.full || o.hp !== api.CHARS.knight.hp || !o.alive || o.minions.length || o.shield || api.STATE_TIMES.some(function (k) { return o[k] !== 0; }) || o.slowMul !== 1) bad.push("새 캐릭터 " + JSON.stringify(o).slice(0, 120));
    var sp = api.spawnOf("red", api.players().b.slot), none = api.stateOf(api.players().b);
    if (none.full || none.x !== sp.x || none.y !== sp.y || none.mv !== false) bad.push("상태 없음 → 출발 자리 " + JSON.stringify(none));
    api.MATCH.stateByKey[api.stKey("red", api.players().b.slot)] = "10,20,90,1";
    var shortOne = api.stateOf(api.players().b);
    if (shortOne.full || shortOne.x !== 10 || shortOne.y !== 20 || shortOne.mv !== true || Math.abs(shortOne.angle - Math.PI / 2) > 1e-9) bad.push("짧은 상태 " + JSON.stringify(shortOne));
    var nobody = api.stateOf(undefined), spec = api.stateOf({ team: "spec", slot: 1 });
    if (nobody.x !== 0 || nobody.full || spec.x !== 0 || spec.y !== 0) bad.push("참가자 아님 → 0");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "새 캐릭터·상태 없음·짧은 상태·참가자 아님 4가지 처리");
  });
  run(NETG, "각도(angDeg)·시간(relTime/absTime)·해골 문자열(packMinions/unpackMinions) 변환이 맞는가", function (done) {
    var W = world("testfield", []), start = W.room.startAt, bad = [], D = 180 / Math.PI;
    [[0, 0], [Math.PI / 2, 90], [-Math.PI / 2, 270], [Math.PI, 180], [2 * Math.PI, 0], [1.4 / D, 0], [1.6 / D, 3], [-1.6 / D, 357], [10 / D, 9]].forEach(function (c) { if (api.angDeg(c[0]) !== c[1]) bad.push("angDeg(" + Math.round(c[0] * D * 10) / 10 + "°) = " + api.angDeg(c[0]) + " (기대 " + c[1] + ")"); });
    if (api.relTime(0) !== "" || api.relTime(undefined) !== "" || api.relTime(start + 1234.6) !== 1235 || api.relTime(start - 50) !== -50) bad.push("relTime");
    if (api.absTime("") !== 0 || api.absTime(null) !== 0 || api.absTime(undefined) !== 0 || api.absTime(1235) !== start + 1235 || api.absTime("-50") !== start - 50 || api.absTime("zzz") !== start) bad.push("absTime");
    if (api.packMinions({}) !== "" || api.packMinions({ minions: [] }) !== "" || api.unpackMinions("").length || api.unpackMinions(null).length) bad.push("해골 없음");
    var mini = { minions: [{ x: 1.4, y: 2.6, angle: Math.PI, hp: 0.2, atkAt: start + 10, born: 0, n: 3, leapAt: start + 20 }] }, text = api.packMinions(mini), back = api.unpackMinions(text)[0];
    if (text !== "1:3:180:1:10::3:20" || back.x !== 1 || back.y !== 3 || back.hp !== 1 || back.n !== 3 || back.born !== 0 || back.atkAt !== start + 10 || back.leapAt !== start + 20) bad.push("해골 문자열 '" + text + "' " + JSON.stringify(back));
    if (api.unpackMinions("1:3:180:1:10::3")[0].leapAt !== 0) bad.push("도약 칸이 없는 옛 해골 문자열");
    var garbage = api.unpackMinions("a:b;::");
    if (garbage.length !== 2 || garbage[0].x !== 0 || garbage[0].hp !== 0 || garbage[0].atkAt !== 0) bad.push("깨진 해골 문자열 " + JSON.stringify(garbage));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "각도 9가지·시간·해골 문자열 확인");
  });
  run(NETG, "네트워크 쓰기(netWrite): 내 캐릭터·호스트의 AI 상태를 바뀐 것만 보내고, 짧은 간격엔 건너뛰며 강제로 보내도 같은 값은 다시 안 보내는가", function (done) {
    var y = OPEN_Y.testfield; api.MATCH.stateByKey = {};
    var W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "knight", x: 700, y: y }]), cap = recordRef(W), bad = [];
    api.MATCH.game.lastNet = 0;
    api.netWrite(false);
    var first = cap.updates.length ? cap.updates[0].u : {}, keys1 = Object.keys(first).sort().join();
    if (keys1 !== "st/b1,st/r2") bad.push("처음 쓰기 경로 " + keys1);
    api.netWrite(false);
    if (cap.updates.length !== 1) bad.push("간격(" + api.NET_MS + "ms) 안에 또 씀 " + cap.updates.length);
    api.netWrite(true);
    if (cap.updates.length !== 1) bad.push("같은 값을 강제로 또 보냄 " + cap.updates.length);
    W.ent("a").hp -= 10;
    api.netWrite(true);
    var third = cap.updates[1] && cap.updates[1].u;
    if (cap.updates.length !== 2 || Object.keys(third).join() !== "st/b1") bad.push("바뀐 것만 보내야 함: " + JSON.stringify(Object.keys(third || {})));
    api.MATCH.game.forceNet = true; W.ent("b").gauge = 5;
    api.netWrite(false);
    if (cap.updates.length !== 3 || api.MATCH.game.forceNet) bad.push("forceNet 는 간격을 무시하고 한 번 쓴 뒤 꺼져야 함");
    W.room.host = "다른호스트"; W.ent("a").hp -= 5;
    api.netWrite(true);
    if (cap.updates.length !== 3) bad.push("호스트가 아닌데 AI 상태를 씀");
    var s = first["st/b1"].split(",");
    if (+s[4] !== api.CHARS.knight.hp || s[5] !== "1") bad.push("보낸 값 체력 " + s[4]);
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "첫 쓰기·간격 건너뜀·같은 값 생략·바뀐 것만·forceNet·비호스트 확인");
  });

  run(JUDGEG, "팀 합계(teamTotals): 팀별 피해·인원·생존·킬(상대 팀 죽음 수)을 세는가", function (done) {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "blue", char: "knight", x: 350, y: y }, { id: "c", team: "red", char: "knight", x: 700, y: y }, { id: "d", team: "red", char: "knight", x: 750, y: y }]);
    var a = W.ent("a"), b = W.ent("b"), c = W.ent("c"), d = W.ent("d");
    a.dmg = 100; b.dmg = 50.5; c.dmg = 30; d.dmg = 0; a.deaths = 2; b.deaths = 1; c.deaths = 4; d.deaths = 0; b.alive = false; d.alive = false;
    var s = api.teamTotals(), bad = [];
    if (s.blue !== 150.5 || s.red !== 30 || s.blueN !== 2 || s.redN !== 2) bad.push("피해·인원 " + JSON.stringify(s));
    if (s.blueAlive !== 1 || s.redAlive !== 1) bad.push("생존 " + s.blueAlive + "·" + s.redAlive);
    if (s.blueKills !== 4 || s.redKills !== 3) bad.push("킬 " + s.blueKills + "·" + s.redKills + " (기대 4·3)");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "피해 150.5/30, 생존 1/1, 킬 4/3");
  });
  run(JUDGEG, "나간 선수의 쓰러짐: 나가도 상대 팀 킬이 줄지 않고, 돌아오면 두 번 세지 않으며, 동점이면 연장이 그대로인가", function (done) {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "c", team: "red", char: "knight", x: 700, y: y }, { id: "d", team: "red", char: "knight", x: 750, y: y }]), bad = [];
    var P = api.players(), c = W.ent("c");
    c.deaths = 4; W.ent("d").deaths = 1; W.ent("a").deaths = 5;
    var seatOf = function (id) { return { team: P[id].team, c: "knight", ai: false, s: P[id].slot, n: id }; };
    W.room.roster = { a: seatOf("a"), c: seatOf("c"), d: seatOf("d") };
    var key = "r" + P.c.slot, packed = new Array(14).fill("0"), before = api.teamTotals(), saved = P.c, stateBefore = api.MATCH.stateByKey[key];
    packed[8] = "4";
    api.MATCH.stateByKey[key] = packed.join(",");
    if (before.blueKills !== 5 || before.redKills !== 5) bad.push("나가기 전 " + before.blueKills + "·" + before.redKills);
    delete P.c;
    var gone = api.teamTotals();
    if (gone.blueKills !== 5 || gone.redKills !== 5) bad.push("나간 뒤 " + gone.blueKills + "·" + gone.redKills + " (기대 5·5)");
    if (gone.redN !== 1) bad.push("남은 인원은 1명이어야 함 " + gone.redN);
    P.c = saved;
    var back = api.teamTotals();
    if (back.blueKills !== 5 || back.redKills !== 5) bad.push("돌아온 뒤 " + back.blueKills + "·" + back.redKills);
    W.room.roster.old = { team: "red", c: "knight", ai: true };
    if (api.teamTotals().blueKills !== 5) bad.push("자리 번호 없는 명단(연습 봇)을 셈");
    if (stateBefore === undefined) delete api.MATCH.stateByKey[key]; else api.MATCH.stateByKey[key] = stateBefore;
    var roster = api.RESULT_ROSTER, statusBefore = W.room.status, dSeat = P.d;
    W.room.status = "playing"; roster.remember(); delete P.c;
    if (!roster.hasLeft("c")) bad.push("경기 중 나간 선수를 나감으로 못 봄");
    W.room.status = "ended"; roster.remember(); delete P.d;
    if (roster.hasLeft("d")) bad.push("끝난 뒤 결과 창에서 나간 선수까지 나감으로 봄");
    if (!roster.hasLeft("c")) bad.push("끝나기 전에 나간 선수 표시가 사라짐");
    P.c = saved; P.d = dSeat; W.room.status = statusBefore; roster.clear();
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "나간 뒤에도 5:5 유지, 돌아와도 5:5, 연습 봇 명단 제외, 끝난 뒤 나간 선수는 나감 아님");
  });
  run(JUDGEG, "현상금: 죽지 않고 3연속 처치한 선수를 잡으면 2점, 5연속은 3점(상한), 쓰러지면 연속이 처음부터이고 팀 킬 스코어·상태 전송에 들어가는가", function (done) {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "c", team: "red", char: "knight", x: 700, y: y }, { id: "d", team: "red", char: "knight", x: 750, y: y }]), bad = [];
    var a = W.ent("a"), kill = function (k, v) { api.onKill({ k: k, v: v, t: W.t() }); };
    var lastKill = function () { var ks = W.log.filter(function (p) { return p.path === "kills"; }); return ks.length ? ks[ks.length - 1].v : null; };
    var slay = function (T, by) { T.alive = true; T.hp = T.maxHp; T.protectUntil = 0; api.damage(T, T.maxHp * 10, by, true, null, null); return lastKill(); };
    kill("a", "c"); kill("a", "d");
    var k1 = slay(a, "c");
    if (!k1 || k1.p) bad.push("2연속은 현상금 없음이어야 함 " + JSON.stringify(k1));
    if ((a.bountyOut || 0) !== 0) bad.push("2연속에서 추가 점수 " + a.bountyOut);
    kill("a", "c"); kill("a", "d"); kill("c", "d"); kill("a", "c");
    var k2 = slay(a, "d");
    if (!k2 || k2.p !== 2) bad.push("3연속은 2점이어야 함 " + JSON.stringify(k2));
    if (a.bountyOut !== 1) bad.push("3연속 추가 점수 1 기대, " + a.bountyOut);
    for (var i = 0; i < 7; i++) kill("a", i % 2 ? "c" : "d");
    var k3 = slay(a, "c");
    if (!k3 || k3.p !== 3) bad.push("7연속은 상한 3점이어야 함 " + JSON.stringify(k3));
    if (a.bountyOut !== 3) bad.push("누적 추가 점수 3 기대, " + a.bountyOut);
    var k4 = slay(a, "c");
    if (!k4 || k4.p) bad.push("쓰러진 뒤 연속이 처음부터가 아님 " + JSON.stringify(k4));
    var s = api.teamTotals(), deaths = a.deaths;
    if (s.redKills !== deaths + 3) bad.push("레드 킬 스코어 " + s.redKills + " (기대 " + (deaths + 3) + ")");
    api.MATCH.stateByKey[api.stKey("blue", api.players().a.slot)] = api.packState(a);
    var back = api.stateOf(api.players().a);
    delete api.MATCH.stateByKey[api.stKey("blue", api.players().a.slot)];
    if (back.bountyOut !== 3) bad.push("상태 전송에서 추가 점수가 빠짐 " + back.bountyOut);
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "2연속 1점, 3연속 2점, 7연속 3점, 쓰러진 뒤 1점, 팀 점수 = 죽음 + 추가 3, 상태 전송 유지");
  });
  run(JUDGEG, "한 팀이 모두 나갔는지(teamAllQuit): 시작할 때 양 팀에 사람이 있었고 지금 한 팀에만 남았을 때만 알려 주는가", function (done) {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "knight", x: 700, y: y }]), bad = [];
    var P = api.players(); P.a.isAI = false; P.b.isAI = false;
    W.room.roster = { a: { team: "blue", c: "knight", ai: false }, b: { team: "red", c: "knight", ai: false } };
    if (api.teamAllQuit() !== null) bad.push("둘 다 남았는데 " + api.teamAllQuit());
    delete P.b;
    if (api.teamAllQuit() !== "red") bad.push("레드가 나갔는데 " + api.teamAllQuit());
    P.b = { nickname: "b", isAI: false, team: "red", slot: 1, characterType: "knight", joinedAt: 2 }; delete P.a;
    if (api.teamAllQuit() !== "blue") bad.push("블루가 나갔는데 " + api.teamAllQuit());
    delete P.b;
    if (api.teamAllQuit() !== null) bad.push("둘 다 나갔으면 null");
    P.a = { nickname: "a", isAI: false, team: "blue", slot: 1, characterType: "knight", joinedAt: 1 };
    W.room.roster = { a: { team: "blue", c: "knight", ai: false }, b: { team: "red", c: "knight", ai: true } };
    if (api.teamAllQuit() !== null) bad.push("레드가 처음부터 AI 뿐이면 null");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "5가지 경우가 모두 맞음");
  });
  run(JUDGEG, "호스트 판정(hostJudge): 카운트다운이 끝나면 playing 으로 한 번만 바꾸고, 시간이 다 되면 킬 수로 승패(무승부 포함)를 한 번만 적으며 연습모드는 끝내지 않는가", function (done) {
    var y = OPEN_Y.testfield, bad = [];
    function setup(mode) {
      var W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "knight", x: 700, y: y }]);
      W.room.mode = mode || "pvp"; return { W: W, cap: recordRef(W), start: W.room.startAt };
    }
    var s = setup();
    s.W.room.status = "countdown"; api.setClock(s.start + 100);
    api.hostJudge(); api.hostJudge();
    if (updateWith(s.cap, "status").length !== 1 || s.cap.updates[0].u.status !== "playing") bad.push("playing 전환 " + JSON.stringify(s.cap.updates));
    s.W.room.status = "playing"; s.cap.updates.length = 0;
    api.setClock(s.start + api.matchMs() - 1); api.hostJudge();
    if (s.cap.updates.length) bad.push("시간이 남았는데 끝남");
    s.W.ent("b").deaths = 2; s.W.ent("a").deaths = 1;
    api.setClock(s.start + api.matchMs()); api.hostJudge(); api.hostJudge();
    var ended = updateWith(s.cap, "winner");
    if (ended.length !== 1 || ended[0].u.status !== "ended" || ended[0].u.winner !== "blue" || ended[0].u.final.blue !== 2 || ended[0].u.final.red !== 1 || ended[0].u.final.reason.indexOf("시간 종료") < 0 || ended[0].u.endedAt !== s.start + api.matchMs()) bad.push("시간 종료 판정 " + JSON.stringify(ended));
    if (!ended[0] || ended[0].u.statsNote !== undefined) bad.push("일반모드는 통계를 모으지 않아 통계 안내가 없어야 함");
    var cup = setup("cup"); cup.W.room.status = "playing"; cup.W.ent("b").deaths = 1;
    api.setClock(cup.start + api.matchMs()); api.hostJudge();
    if (!updateWith(cup.cap, "winner")[0] || !updateWith(cup.cap, "winner")[0].u.statsNote) bad.push("대회모드는 통계 안내가 있어야 함");
    var d = setup(); d.W.room.status = "playing"; d.W.ent("a").deaths = 1; d.W.ent("b").deaths = 1;
    api.setClock(d.start + api.matchMs()); api.hostJudge();
    var draw = updateWith(d.cap, "winner")[0];
    if (!draw || draw.u.winner !== "draw") bad.push("무승부");
    var red = setup(); red.W.room.status = "playing"; red.W.ent("a").deaths = 3;
    api.setClock(red.start + api.matchMs()); api.hostJudge();
    if (updateWith(red.cap, "winner")[0].u.winner !== "red") bad.push("레드 승리");
    var pr = setup("practice"); pr.W.room.status = "playing";
    api.setClock(pr.start + api.matchMs() * 3); api.hostJudge();
    if (updateWith(pr.cap, "winner").length) bad.push("연습모드가 끝남");
    var normal = setup("3v3"); normal.W.room.status = "playing";
    api.setClock(normal.start + api.matchMs()); api.hostJudge();
    if (updateWith(normal.cap, "winner")[0].u.statsNote !== undefined) bad.push("통계 안 모으는 모드에 통계 안내가 붙음");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "playing 전환 1번·시간 종료 판정 1번·무승부·레드 승·연습 제외·통계 안내");
  });
  run(JUDGEG, "대회모드 연장전: 시간이 끝났을 때 킬이 같으면 끝내지 않고 연장전을 한 번 열고, 연장 중 먼저 처치한 팀이 이기며, 일반모드는 그대로 무승부인가", function (done) {
    var y = OPEN_Y.testfield, bad = [];
    function setup(mode) {
      var W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "knight", x: 700, y: y }]);
      W.room.mode = mode; W.room.status = "playing"; W.room.overtimeAt = null; return { W: W, cap: recordRef(W), start: W.room.startAt };
    }
    var cup = setup("cup"); cup.W.ent("a").deaths = 1; cup.W.ent("b").deaths = 1;
    var end = cup.start + api.matchMs();
    api.setClock(end); api.hostJudge(); api.setClock(end + 500); api.hostJudge();
    var ot = updateWith(cup.cap, "overtimeAt");
    if (ot.length !== 1 || ot[0].u.overtimeAt !== end || cup.W.room.overtimeAt !== end) bad.push("연장 시작 " + JSON.stringify(ot));
    if (updateWith(cup.cap, "winner").length) bad.push("동점인데 끝남");
    api.setClock(end + 20000); api.hostJudge();
    if (updateWith(cup.cap, "winner").length) bad.push("연장 중 킬이 없는데 끝남");
    cup.W.ent("a").deaths = 2;
    api.setClock(end + 21000); api.hostJudge(); api.hostJudge();
    var won = updateWith(cup.cap, "winner");
    if (won.length !== 1 || won[0].u.winner !== "red" || won[0].u.final.red !== 2 || won[0].u.final.blue !== 1 || won[0].u.final.reason.indexOf("연장전") < 0 || won[0].u.final.reason.indexOf("나가서") >= 0) bad.push("연장 중 레드 처치 → 레드 승 " + JSON.stringify(won));
    var clear = setup("cup"); clear.W.ent("b").deaths = 1;
    api.setClock(clear.start + api.matchMs()); api.hostJudge();
    var cw = updateWith(clear.cap, "winner")[0];
    if (!cw || cw.u.winner !== "blue" || updateWith(clear.cap, "overtimeAt").length || cw.u.final.reason.indexOf("시간 종료") < 0) bad.push("킬 차이가 있으면 연장 없이 끝 " + JSON.stringify(cw));
    var pvp = setup("pvp"); pvp.W.ent("a").deaths = 1; pvp.W.ent("b").deaths = 1;
    api.setClock(pvp.start + api.matchMs()); api.hostJudge();
    var pw = updateWith(pvp.cap, "winner")[0];
    if (!pw || pw.u.winner !== "draw" || updateWith(pvp.cap, "overtimeAt").length) bad.push("일반모드 무승부 " + JSON.stringify(pw));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "동점 → 연장 1번·킬 없으면 계속·연장 중 처치 팀 승·킬 차이면 바로 끝·일반모드 무승부");
  });
  run(JUDGEG, "경기 종료 뒤 킬 고정: 끝난 뒤에는 피해가 들어가지 않고, 쓰러짐이 늘어도 킬 점수는 확정 점수(room.final) 그대로인가", function (done) {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "knight", x: 700, y: y }]), bad = [];
    var a = W.ent("a"), b = W.ent("b");
    W.room.mode = "cup"; W.room.status = "ended"; W.room.final = { blue: 8, red: 7 };
    a.deaths = 7; b.deaths = 8;
    var hp = b.hp, before = b.deaths;
    api.DAMAGE.damage(b, 99999, "a");
    if (b.hp !== hp || !b.alive || b.deaths !== before) bad.push("끝난 뒤 피해가 들어감 hp " + b.hp + " 쓰러짐 " + b.deaths);
    b.deaths = 9; a.deaths = 9;
    var s = api.teamTotals();
    if (s.blueKills !== 8 || s.redKills !== 7) bad.push("쓰러짐이 늘자 점수가 바뀜 " + s.blueKills + "·" + s.redKills + " (기대 8·7)");
    W.room.status = "playing"; W.room.final = null;
    s = api.teamTotals();
    if (s.blueKills !== 9 || s.redKills !== 9) bad.push("경기 중에는 실제 쓰러짐을 세야 함 " + s.blueKills + "·" + s.redKills);
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "종료 후 피해 무시·점수 8:7 고정·경기 중에는 실제 값");
  });
  run(JUDGEG, "퍼즈: 퍼즈 중에는 게임 시계가 멈추고 재개하면 멈춘 만큼 늦춰 이어지며, 퍼즈 중에는 호스트가 경기를 끝내지 않는가", function (done) {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "knight", x: 700, y: y }]), bad = [];
    var C = api.CLOCK, room = { pauseAt: null, resumeAt: null, pausedMs: 0 };
    if (C.withoutPause(5000, room) !== 5000) bad.push("퍼즈 없을 때 시간이 바뀜");
    room = { pauseAt: 1000, resumeAt: null, pausedMs: 0 };
    if (C.withoutPause(1000, room) !== 1000 || C.withoutPause(9000, room) !== 1000) bad.push("퍼즈 중 시계가 흐름 " + C.withoutPause(9000, room));
    room = { pauseAt: null, resumeAt: 7000, pausedMs: 6000 };
    var frozen = C.withoutPause(5000, room), atResume = C.withoutPause(7000, room), later = C.withoutPause(8000, room);
    if (frozen !== 1000 || atResume !== 1000 || later !== 2000) bad.push("재개 카운트다운·재개 뒤 시계 " + frozen + "/" + atResume + "/" + later + " (기대 1000/1000/2000)");
    room = { pauseAt: 8000, resumeAt: 7000, pausedMs: 6000 };
    if (C.withoutPause(20000, room) !== 2000) bad.push("두 번째 퍼즈에서 이전 퍼즈 시간을 잃음 " + C.withoutPause(20000, room));
    W.room.mode = "cup"; W.room.status = "playing";
    var cap = recordRef(W), end = W.room.startAt + api.matchMs();
    W.room.pauseAt = 1; W.room.resumeAt = null;
    if (!C.held()) bad.push("퍼즈인데 held 가 거짓");
    api.setClock(end + 1000); api.hostJudge();
    if (updateWith(cap, "winner").length || updateWith(cap, "overtimeAt").length) bad.push("퍼즈 중에 판정함");
    W.room.pauseAt = null; W.room.resumeAt = null;
    if (C.held()) bad.push("해제했는데 held 가 참");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "퍼즈 중 정지·재개 뒤 늦춰 이어짐·퍼즈 중 판정 없음");
  });
  run(JUDGEG, "퍼즈 버튼: 교사 계정일 때만, 연습모드가 아닌 경기 중에만 나타나고, 퍼즈하면 재개 글자로 바뀌며 빠진 선수가 있으면 재개가 꺼지는가", function (done) {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "knight", x: 700, y: y }]), bad = [];
    var button = document.getElementById("btnPause"), savedUser = window.PORTAL_USER, P = api.PAUSE;
    function shown() { P.paint(); return !button.hidden; }
    try {
      W.room.mode = "cup"; W.room.status = "playing"; W.room.pauseAt = null; W.room.resumeAt = null;
      window.PORTAL_USER = null;
      if (shown()) bad.push("로그인 안 했는데 나타남");
      window.PORTAL_USER = { uid: "student-uid" };
      if (shown()) bad.push("학생 계정인데 나타남");
      P.adminUids = function () { return ["teacher-uid"]; };
      window.PORTAL_USER = { uid: "teacher-uid" };
      if (!shown()) bad.push("교사 계정 대회모드 경기 중인데 안 나타남");
      if (button.textContent !== "퍼즈") bad.push("글자 " + button.textContent);
      W.room.mode = "pvp";
      if (!shown()) bad.push("교사 계정 일반모드 경기 중인데 안 나타남");
      W.room.mode = "practice";
      if (shown()) bad.push("연습모드인데 나타남");
      W.room.mode = "cup"; W.room.status = "lobby";
      if (shown()) bad.push("경기 중이 아닌데 나타남");
      W.room.status = "playing"; W.room.pauseAt = 1000;
      W.room.roster = { a: { team: "blue", c: "knight", ai: false, s: 1, n: "가" }, b: { team: "red", c: "knight", ai: false, s: 1, n: "나" }, z: { team: "red", c: "knight", ai: false, s: 2, n: "빠진선수" } };
      if (!shown() || button.textContent !== "재개" || !button.disabled) bad.push("빠진 선수가 있는데 재개가 켜짐 " + button.textContent + "/" + button.disabled);
      if (document.getElementById("pauseSub").textContent.indexOf("빠진선수") < 0) bad.push("접속 대기 이름 없음 " + document.getElementById("pauseSub").textContent);
      delete W.room.roster.z;
      P.paint();
      if (button.disabled) bad.push("전원 접속인데 재개가 꺼짐");
    } finally {
      delete P.adminUids; window.PORTAL_USER = savedUser; W.room.pauseAt = null; W.room.resumeAt = null; P.paint();
    }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "교사만·연습 제외·경기 중만·재개 글자·빠진 선수 대기·전원 접속 시 재개 가능");
  });
  run(JUDGEG, "모의밴픽: 전체 통계와 확대 사이 버튼이 창을 열고, 대회모드 순서(밴 2·픽 6)대로 진행되며 시간 표시가 없고 되돌리기·같은 팀 교환이 되는가", function (done) {
    var M = api.MOCK_DRAFT, V = api.MOCK_DRAFT_VIEW, bad = [], root = document.getElementById("scrMockDraft"), stats = document.getElementById("btnStats");
    try {
      if (!stats.nextElementSibling || stats.nextElementSibling.id !== "btnMockDraft" || stats.nextElementSibling.nextElementSibling.id !== "btnZoomChars") bad.push("버튼이 전체 통계와 확대 사이에 없음");
      document.getElementById("btnMockDraft").click();
      if (root.hidden) bad.push("버튼을 눌러도 창이 안 뜸");
      if (root.querySelectorAll("#mdSteps span").length !== api.DRAFT_STEPS.length) bad.push("단계 표시 수 " + root.querySelectorAll("#mdSteps span").length);
      if (root.querySelector(".dfBar") || root.querySelector("#dfTimer")) bad.push("시간 표시줄이 있음");
      if (!M.isBanStep() || M.waiting().join() !== "b1") bad.push("처음이 블루 밴이 아님 " + M.waiting());
      var mapBtn = document.getElementById("mdMap");
      if (api.MAP_IDS.indexOf(M.mapId) < 0) bad.push("맵 아이디 " + M.mapId);
      mapBtn.click();
      var mapModal = document.getElementById("mapViewModal"), mapTitle = document.getElementById("mapViewTitle").textContent;
      if (mapModal.hidden || mapModal.querySelectorAll("figure").length !== 1) bad.push("맵 버튼이 맵 창을 안 띄움");
      if (!mapTitle || mapBtn.textContent.indexOf(mapTitle) < 0) bad.push("맵 이름 표시 " + mapBtn.textContent + " / " + mapTitle);
      mapModal.hidden = true;
      var seenMaps = {};
      for (var mi = 0; mi < 60; mi++) { M.reset(); seenMaps[M.mapId] = true; }
      if (Object.keys(seenMaps).length < 2) bad.push("맵이 랜덤이 아님");
      M.reset(); V.render();
      var L = M.left().slice(0, 9), seen = [];
      function step(c, expectStep, expectWaiting, label) {
        if (!M.choose(c)) { bad.push(label + " 선택 거부"); return; }
        seen.push(label);
        if (M.step !== expectStep || M.waiting().join() !== expectWaiting) bad.push(label + " 뒤 단계/차례 " + M.step + "/" + M.waiting() + " (기대 " + expectStep + "/" + expectWaiting + ")");
      }
      step(L[0], 1, "r1", "블루 밴");
      step(L[1], 2, "b1", "레드 밴");
      step(L[2], 3, "r1,r2", "블루 1번");
      step(L[3], 3, "r2", "레드 1번");
      step(L[4], 4, "b2,b3", "레드 2번");
      step(L[5], 4, "b3", "블루 2번");
      step(L[6], 5, "r3", "블루 3번");
      step(L[7], 6, "", "레드 3번");
      if (!M.done()) bad.push("끝났는데 done 이 거짓");
      if (M.choose(L[8])) bad.push("끝난 뒤에도 선택됨");
      if (M.banned().length !== 2 || M.taken().length !== 6) bad.push("밴·픽 수 " + M.banned().length + "/" + M.taken().length);
      if (M.left().indexOf(L[0]) >= 0 || M.left().indexOf(L[2]) >= 0) bad.push("밴·픽된 캐릭터가 남아 있음");
      V.render();
      if (root.querySelectorAll(".dfSlots .canTrade").length !== 6) bad.push("교환 가능 초상화 수 " + root.querySelectorAll(".dfSlots .canTrade").length);
      if (!M.canSwap("b1", "b2") || M.canSwap("b1", "r1")) bad.push("교환은 같은 팀끼리만");
      var b1 = M.picks.b1, b2 = M.picks.b2;
      V.touchSwap("b1"); V.touchSwap("b2");
      if (M.picks.b1 !== b2 || M.picks.b2 !== b1) bad.push("교환이 안 됨");
      if (!M.undo() || M.picks.b1 !== b1) bad.push("교환 되돌리기 실패");
      if (!M.undo() || M.done() || M.picks.r3) bad.push("마지막 픽 되돌리기 실패");
      M.reset(); V.render();
      if (M.step !== 0 || M.taken().length || M.banned().length) bad.push("처음부터가 안 됨");
    } finally {
      V.close(); M.reset();
    }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "버튼 위치·창 열림·밴 2+픽 6 순서·시간 표시 없음·되돌리기·같은 팀 교환·처음부터");
  });
  run(JUDGEG, "밴픽 스페이스바: 모의밴픽에서 캐릭터를 본 채 스페이스를 누르면 밴·픽 버튼이 눌리고, 입력칸에 쓰는 중이거나 누르고 있는 반복 입력이거나 버튼이 없으면 아무 일도 없는가", function (done) {
    var M = api.MOCK_DRAFT, V = api.MOCK_DRAFT_VIEW, K = api.DRAFT_SPACE_KEY, bad = [];
    function space(opts) {
      var e = { code: "Space", key: " ", repeat: !!(opts && opts.repeat), target: (opts && opts.target) || document.body, prevented: false, stopped: false };
      e.preventDefault = function () { e.prevented = true; }; e.stopImmediatePropagation = function () { e.stopped = true; };
      K.onKeyDown(e); return e;
    }
    try {
      document.getElementById("btnMockDraft").click();
      M.reset(); V.render();
      var first = space();
      if (!first.prevented || !first.stopped) bad.push("밴픽 창에서 스페이스가 뒤 화면으로 내려감");
      if (M.step !== 0) bad.push("본 캐릭터 없이 단계가 넘어감");
      var L = M.left();
      V.viewCharacter(L[0]);
      if (!document.querySelector("#mdPickBar:not([hidden]) [data-md-pick]")) bad.push("밴 버튼이 안 보임");
      var typed = space({ target: document.createElement("input") });
      if (M.step !== 0 || typed.prevented) bad.push("입력칸에서 스페이스가 밴을 누름");
      space();
      if (M.step !== 1 || M.banned().indexOf(L[0]) < 0) bad.push("스페이스로 밴이 안 됨 " + M.step);
      V.viewCharacter(L[1]);
      space({ repeat: true });
      if (M.step !== 1) bad.push("누르고 있는 반복 입력이 밴을 또 누름");
      space();
      if (M.step !== 2) bad.push("스페이스로 레드 밴이 안 됨 " + M.step);
      V.viewCharacter(L[2]); space();
      if (M.picks.b1 !== L[2]) bad.push("스페이스로 픽이 안 됨 " + JSON.stringify(M.picks));
      V.close();
      var closed = space({ target: document.createElement("button") });
      if (closed.prevented) bad.push("밴픽 화면이 아닌데 스페이스를 가로챔");
    } finally {
      V.close(); M.reset();
    }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "본 캐릭터 없을 때 무시·뒤 화면 차단·입력칸 무시·밴 2번·픽·반복 입력 무시·다른 화면 무시");
  });
  runAsync(JUDGEG, "퍼즈 누르기: 교사 로그인 토큰으로 방 값을 PATCH 로 쓰며 바로 멈추고, 저장이 거부되면 되돌리고, 재개는 3초 뒤 시각과 멈춘 시간을 쓰는가", function (done) {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "knight", x: 700, y: y }]), bad = [];
    var P = api.PAUSE, calls = [], accept = true, savedFetch = window.fetch, savedUser = window.PORTAL_USER;
    function later(fn) { setTimeout(fn, 60); }
    function restore() { window.fetch = savedFetch; window.PORTAL_USER = savedUser; delete P.adminUids; P.busy = false; P.failedUntil = 0; W.room.pauseAt = null; W.room.resumeAt = null; W.room.pausedMs = 0; P.paint(); }
    W.room.code = "12345"; W.room.mode = "cup"; W.room.status = "playing"; W.room.pauseAt = null; W.room.resumeAt = null; W.room.pausedMs = 0;
    W.room.roster = { a: { team: "blue", c: "knight", ai: false, s: 1, n: "가" }, b: { team: "red", c: "knight", ai: false, s: 1, n: "나" } };
    window.fetch = function (url, options) { calls.push({ url: url, options: options }); return Promise.resolve({ ok: accept, status: accept ? 200 : 401 }); };
    window.PORTAL_USER = { uid: "teacher-uid", getToken: function () { return Promise.resolve("tok"); } };
    P.adminUids = function () { return ["teacher-uid"]; };
    P.press();
    if (!W.room.pauseAt) bad.push("누르자마자 멈추지 않음");
    later(function () {
      var first = calls[0], sent = first ? JSON.parse(first.options.body) : {};
      if (!first || first.options.method !== "PATCH" || first.url.indexOf("/teambattle/rooms/12345.json?auth=tok") < 0) bad.push("요청 " + (first && first.url));
      if (typeof sent.pauseAt !== "number" || sent.resumeAt !== null) bad.push("퍼즈 내용 " + (first && first.options.body));
      var pausedAt = W.room.pauseAt;
      P.press();
      if (W.room.pauseAt !== null || !(W.room.resumeAt > pausedAt) || !(W.room.pausedMs > 0)) bad.push("재개 값 " + W.room.pauseAt + "/" + W.room.resumeAt + "/" + W.room.pausedMs);
      later(function () {
        var second = calls[1], resumed = second ? JSON.parse(second.options.body) : {};
        if (!second || resumed.pauseAt !== null || resumed.pausedMs !== W.room.pausedMs || resumed.resumeAt !== W.room.resumeAt) bad.push("재개 내용 " + (second && second.options.body));
        W.room.resumeAt = null; W.room.pausedMs = 0; accept = false;
        P.press();
        later(function () {
          if (W.room.pauseAt !== null) bad.push("거부됐는데 멈춘 채로 남음");
          if (!(P.failedUntil > Date.now())) bad.push("실패 안내 없음");
          restore();
          done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "누르면 바로 정지·PATCH 요청(토큰 포함)·재개는 resumeAt+pausedMs·거부되면 되돌림과 실패 안내");
        });
      });
    });
  });
  run(JUDGEG, "호스트 판정: 한 팀이 모두 나가면 시간이 남아도 상대 팀 승리로 끝내고 통계에서 제외하는가", function (done) {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "knight", x: 700, y: y }]), bad = [];
    var cap = recordRef(W), P = api.players();
    P.a.isAI = false; P.b.isAI = false; W.room.mode = "cup"; W.room.status = "playing";
    W.room.roster = { a: { team: "blue", c: "knight", ai: false }, b: { team: "red", c: "knight", ai: false } };
    delete P.b;
    api.setClock(W.room.startAt + 5000); api.hostJudge();
    var ended = updateWith(cap, "winner")[0];
    if (!ended || ended.u.winner !== "blue" || ended.u.final.reason.indexOf("상대팀이 모두 나가서") < 0 || ended.u.statsNote.indexOf("상대팀이 모두 나가서 통계에서 제외") < 0) bad.push("나간 팀 처리 " + JSON.stringify(ended));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "레드가 모두 나가 블루 승리·통계 제외 안내");
  });
  run(JUDGEG, "끝난 방 정리(hostCleanup)·결과 뒤 처리(onEnded)·다시하기(restart)가 조건대로 동작하는가", function (done) {
    var y = OPEN_Y.testfield, bad = [];
    var W = world("testfield", [{ id: api.myId, team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "knight", x: 700, y: y }]), cap = recordRef(W), start = W.room.startAt;
    delete api.MATCH.bots[api.myId];
    W.room.status = "ended"; W.room.endedAt = start;
    api.setClock(start + 300000); api.hostCleanup(); if (cap.removes.length) bad.push("5분이 안 됐는데 방을 지움");
    api.setClock(start + 300001); api.hostCleanup(); if (cap.removes.length !== 1) bad.push("5분 지난 방을 안 지움");
    W.room.status = "playing"; cap.removes.length = 0; api.hostCleanup(); if (cap.removes.length) bad.push("진행 중인 방을 지움");
    W.room.status = "ended"; W.room.endedAt = start; W.room.roster = {}; W.room.roster[api.myId] = { team: "blue", c: "knight", ai: false };
    api.MATCH.game.forceNet = false;
    api.onEnded();
    if (!cap.updates.length) bad.push("끝났을 때 상태를 강제로 쓰지 않음");
    var done1 = cap.sets.filter(function (x) { return x.path === "done/" + api.myId; })[0];
    if (!done1 || done1.v !== start) bad.push("결과 창 도착 기록 " + JSON.stringify(cap.sets));
    var saved = api.MATCH.game; api.MATCH.game = null; cap.sets.length = 0; api.onEnded(); if (cap.sets.length) bad.push("경기 정보가 없는데 기록함"); api.MATCH.game = saved;
    cap.updates.length = 0;
    api.setClock(start + 1499); api.restart(); if (cap.updates.length) bad.push("1.5초 안에 다시하기가 됨");
    W.room.statsNote = "통계를 저장하는 중이에요"; api.setClock(start + 1600); api.restart(); if (cap.updates.length) bad.push("통계 저장 중에 다시하기가 됨");
    W.room.statsNote = "끝"; api.restart();
    if (cap.updates.length !== 1 || cap.updates[0].u.status !== "lobby") bad.push("다시하기 결과 " + JSON.stringify(cap.updates));
    cap.updates.length = 0; W.room.status = "playing"; api.restart(); if (cap.updates.length) bad.push("끝나지 않았는데 다시하기");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "5분 정리·결과 도착 기록·1.5초/통계 저장 중 잠금·다시하기");
  });
  run(JUDGEG, "랜덤 매칭 방: 끝난 뒤 스페이스바나 다시하기로 방이 대기 상태(매칭 화면)로 돌아가지 않는가", function (done) {
    if (!GuardGate.keysReachGame()) { done("info", "잠긴 주소라 키 입력이 게임에 닿지 않음. 열린 주소에서 다시 검사"); return; }
    var W = world("testfield", [{ id: api.myId, team: "blue", char: "knight", x: 300, y: 600 }]), bad = [], cap = recordRef(W);
    var pressSpace = function () { window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true })); };
    api.showScreen("game"); W.room.status = "ended"; W.room.endedAt = 0; api.setClock(W.room.startAt + 99999);
    W.room.matchId = "12345-test"; pressSpace(); api.restart();
    if (cap.updates.length) bad.push("매칭 방인데 다시하기가 됨 " + JSON.stringify(cap.updates[0].u.status));
    W.room.matchId = null; pressSpace();
    if (cap.updates.length !== 1 || cap.updates[0].u.status !== "lobby") bad.push("일반 방 스페이스바 다시하기 " + cap.updates.length);
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "매칭 방은 막고 일반 방은 그대로");
  });
  run(JUDGEG, "관전자 결과 유지: 결과 창을 붙잡고 있으면 버튼이 '대기실로'가 되고, 놓으면 원래대로 돌아오며 대기실 화면으로 가는가", function (done) {
    var W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: 600 }]), bad = [], btn = document.getElementById("btnAgain");
    W.room.status = "lobby"; var cap = recordRef(W);
    api.holdSpecResult();
    if (!api.specResultHeld() || btn.textContent !== "대기실로") bad.push("붙잡기 " + btn.textContent);
    api.againOrBackToLobby();
    if (api.specResultHeld() || btn.textContent !== "다시하기" || cap.updates.length) bad.push("대기실로 버튼 동작 " + btn.textContent + " " + cap.updates.length);
    if (api.screen() !== "lobby") bad.push("대기실 화면으로 안 감: " + api.screen());
    api.releaseSpecResult(); if (btn.textContent !== "다시하기") bad.push("붙잡지 않았는데 놓기가 바꿈");
    W.room.status = "ended"; W.room.endedAt = 0;
    api.setClock(W.room.startAt + 99999); api.againOrBackToLobby();
    if (cap.updates.length !== 1 || cap.updates[0].u.status !== "lobby") bad.push("붙잡지 않았으면 다시하기 " + JSON.stringify(cap.updates));
    W = world("testfield", [{ id: api.myId, team: "spec", char: "knight", x: 300, y: 600 }]); cap = recordRef(W); api.showScreen("game");
    api.keepsSpecResult("lobby", "ended");
    if (!api.keepsSpecResult("lobby", "ended")) bad.push("선수가 다시하기를 누른 관전자는 결과 창을 붙잡아야 함");
    W.room.status = "ended"; W.room.endedAt = 0; api.restart();
    if (api.keepsSpecResult("lobby", "ended")) bad.push("관전자가 직접 누른 다시하기인데 결과 창을 붙잡음");
    if (!api.keepsSpecResult("lobby", "ended")) bad.push("직접 누른 표시가 다음 판까지 남음");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "붙잡기·놓기·대기실 화면·일반 다시하기·관전자가 직접 누르면 바로 대기실");
  });
  run(JUDGEG, "경기 준비: makeEnt 는 체력 가득·보호막(해당 캐릭터)·없는 캐릭터는 기본 캐릭터로, initGame 은 내 캐릭터(관전은 없음)와 경기 정보를 새로 만드는가", function (done) {
    var y = OPEN_Y.testfield, bad = []; api.MATCH.stateByKey = {};
    var W = world("testfield", [{ id: api.myId, team: "red", char: "ranger", x: 300, y: y }, { id: "s", team: "blue", char: "knight", x: 300, y: y }]);
    var shielded = api.CHAR_LIST.filter(function (c) { return api.CHARS[c].respawnShield; })[0], plain = api.CHAR_LIST.filter(function (c) { return !api.CHARS[c].respawnShield; })[0];
    var P = api.players(), E1 = api.makeEnt("x1", { team: "blue", characterType: plain, nickname: "엑스", slot: 1 }), E2 = api.makeEnt("x2", { team: "blue", characterType: shielded, nickname: "방패", slot: 2 }), E3 = api.makeEnt("x3", { team: "red", characterType: "없는캐릭터", nickname: "?", slot: 3 });
    if (E1.hp !== api.CHARS[plain].hp || E1.maxHp !== E1.hp || !E1.alive || E1.shield || E1.gauge !== 0 || E1.nickname !== "엑스" || E1.isAI) bad.push("기본값 " + JSON.stringify([E1.hp, E1.maxHp, E1.alive, E1.shield]));
    if (shielded && !E2.shield) bad.push("보호막 캐릭터");
    if (E3.char !== api.FALLBACK_CHAR) bad.push("없는 캐릭터 → " + E3.char);
    api.MATCH.me = null; api.MATCH.bots = {};
    api.initGame();
    if (!api.MATCH.me || api.MATCH.me.id !== api.myId || api.MATCH.game.startAt !== W.room.startAt || api.MATCH.game.endSent !== false || Object.keys(api.MATCH.bots).length) bad.push("initGame 결과");
    P[api.myId].team = "spec";
    if (!api.isSpec()) bad.push("관전 판정");
    api.initGame(); if (api.MATCH.me !== null) bad.push("관전은 내 캐릭터가 없어야 함");
    P[api.myId].team = "red"; if (api.isSpec()) bad.push("선수가 관전으로 판정됨");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "기본값·보호막·없는 캐릭터·initGame·관전 판정");
  });
  run(JUDGEG, "다른 기기 캐릭터 동기화(syncRemote): 상태 문자열을 받으면 체력·게이지·피해·기절 등이 따라오고, 위치는 부드럽게 다가가다 250 넘게 떨어지면 바로 이동하는가", function (done) {
    var y = OPEN_Y.testfield, W = world("testfield", [{ id: "a", team: "blue", char: "knight", x: 300, y: y }, { id: "b", team: "red", char: "necro", x: 700, y: y }]), bad = [];
    var a = W.ent("a"), start = W.room.startAt, P = api.players();
    function publish() { ["a", "b"].forEach(function (id) { api.MATCH.stateByKey[api.stKey(P[id].team, P[id].slot)] = api.packState(W.ent(id)); }); }
    Object.assign(a, { hp: 211, gauge: 4.5, dmg: 60, kills: 2, deaths: 1, assists: 1, stunUntil: start + 9000, protectUntil: start + 8000, slowMul: 1 });
    publish();
    W.room.host = "다른호스트"; api.MATCH.bots = {}; api.MATCH.remotes = {};
    api.syncRemote(0.1);
    var ra = api.MATCH.remotes.a, rb = api.MATCH.remotes.b;
    if (!ra || !rb) { done("fail", "원격 캐릭터가 안 만들어짐"); return; }
    if (ra.x !== 300 || ra.y !== y || ra.team !== "blue" || ra.char !== "knight") bad.push("처음 위치·팀·캐릭터 " + JSON.stringify([ra.x, ra.y, ra.team, ra.char]));
    if (ra.hp !== 211 || ra.gauge !== 4.5 || ra.dmg !== 60 || ra.kills !== 2 || ra.deaths !== 1 || ra.assists !== 1 || ra.stunUntil !== start + 9000 || ra.protectUntil !== start + 8000) bad.push("값 동기화 " + JSON.stringify([ra.hp, ra.gauge, ra.dmg, ra.kills, ra.stunUntil]));
    a.x = 300 + 120; publish(); api.syncRemote(0.05);
    if (!(ra.x > 300 && ra.x < 420)) bad.push("가까운 이동은 부드럽게 따라가야 함 " + ra.x);
    var mid = ra.x; api.syncRemote(0.05);
    if (!(ra.x > mid && ra.x <= 420)) bad.push("계속 다가가야 함");
    a.x = 300 + 600; publish(); api.syncRemote(0.01);
    if (ra.x !== 900) bad.push("250 넘게 떨어지면 바로 이동 " + ra.x);
    a.alive = false; a.hp = 0; a.diedAt = start + 100; publish(); api.syncRemote(0.1);
    if (ra.alive || ra.hp !== 0 || ra.diedAt !== start + 100) bad.push("쓰러짐 동기화");
    api.MATCH.remotes = {}; W.room.host = api.myId; api.MATCH.bots = {};
    api.syncRemote(0.1);
    if (Object.keys(api.MATCH.bots).length !== 2 || Object.keys(api.MATCH.remotes).length) bad.push("호스트는 AI 를 직접 돌리는 캐릭터로 만들어야 함 " + Object.keys(api.MATCH.bots));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "값 동기화·부드러운 이동·순간이동·쓰러짐·호스트 AI 생성");
  });

  run(CATG, "캐릭터 조회: 은퇴·연습 봇은 고를 수 없고, 직업군별 목록 합이 전체이며 근접 판정·조사(을/를·로/으로)가 맞는가", function (done) {
    var bad = [], C = api.CHARS;
    if (!api.playable("ranger") || api.playable("zzz") || api.pickable("zzz") || !api.pickable("ranger")) bad.push("playable/pickable 기본");
    var bot = Object.keys(C).filter(function (c) { return C[c].practiceBot; })[0];
    if (bot && (!api.playable(bot) || api.pickable(bot))) bad.push("연습 봇은 playable 이지만 pickable 아님");
    var total = 0; api.ROLE_LIST.forEach(function (r) { var list = api.charsInRole(r); total += list.length; list.forEach(function (c) { if (api.roleOf(c) !== api.ROLES[r]) bad.push(c + " 직업군"); }); });
    if (total !== api.CHAR_LIST.length) bad.push("직업군 합 " + total + " / " + api.CHAR_LIST.length);
    if (api.CHAR_LIST.some(function (c, i, a) { return i && api.ROLE_LIST.indexOf(C[a[i - 1]].role) > api.ROLE_LIST.indexOf(C[c].role); })) bad.push("목록이 직업군 순서가 아님");
    if (!api.isMelee("warrior") || !api.isMelee("duelist") || !api.isMelee("lancer") || api.isMelee("ranger") || api.isMelee("mage")) bad.push("근접 판정");
    if (api.josa("검", "를", "을") !== "을" || api.josa("마", "를", "을") !== "를" || api.josa("A", "를", "을") !== "를(을)") bad.push("조사 josa");
    if (api.roParticle("검") !== "으로" || api.roParticle("마") !== "로" || api.roParticle("물") !== "로" || api.roParticle("A") !== "(으)로") bad.push("조사 roParticle");
    if (api.teamHitColor("blue") !== "#5FA2FF" || api.teamHitColor("red") !== "#FF6A5F") bad.push("팀 색");
    api.CHAR_LIST.forEach(function (c) { var src = api.charImgSrc(c); if (src.indexOf("data:image/svg+xml") !== 0 || decodeURIComponent(src).indexOf(C[c].icon) < 0) bad.push(c + " 그림"); });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : api.CHAR_LIST.length + "명 목록·직업군·근접·조사·팀 색·그림 확인");
  });
  run(CATG, "설명 글: 모든 캐릭터의 기본 공격·패시브·스킬·능력치 표가 비어 있지 않고 undefined·NaN 이 안 섞이며 숫자 표기 도구가 맞는가", function (done) {
    var bad = [], C = api.CHARS, scale = api.CLOCK.scale;
    api.CHAR_LIST.forEach(function (c) {
      var parts = { 기본: api.basicDesc(c), 패시브: api.passiveDesc(c), 스킬: api.ultDesc(c), 표: api.statTable(c), 블록: api.skillBlocks(c) };
      Object.keys(parts).forEach(function (k) {
        var t = String(parts[k]);
        if (k === "패시브" && t === "" && String(parts.블록).indexOf("없음") >= 0) return;
        if (!t || t === "undefined") bad.push(C[c].name + " " + k + " 비어 있음");
        else if (/undefined|NaN|\[object|null/.test(t)) bad.push(C[c].name + " " + k + " 에 이상한 글자: " + (t.match(/.{0,12}(undefined|NaN|\[object|null).{0,8}/) || [""])[0]);
      });
      if (api.statTable(c).indexOf(String(C[c].hp)) < 0) bad.push(C[c].name + " 표에 체력");
      if (api.statTable(c).indexOf(C[c].ultName) < 0) bad.push(C[c].name + " 표에 스킬 이름");
    });
    if (api.num(1.26) !== "1.3" || api.num(5) !== "5" || api.pctOf(0.456) !== 45.6 || api.pctOf(0.025) !== 2.5 || api.pctOf(0.2) !== 20 || api.slowPct(0.6) !== "40% 둔화" || api.healCutPct() !== "50%") bad.push("숫자 도구");
    if (api.secs(700) !== "1초" || api.secs(175) !== "0.25초" || api.shownSpeed(200) !== 200 * scale || api.roleGaugeText(api.ROLES.fighter).indexOf("+2") < 0) bad.push("초·속도·게이지 문구");
    if (api.ultSpeedUpText({ ultSpeed: 300, speed: 200 }).indexOf(String(api.shownSpeed(100))) < 0) bad.push("스킬 이동속도 문구");
    var attackWant = "공격 간격 1초";
    if (api.attackText(700, 2) !== attackWant) bad.push("공격 간격 문구 '" + api.attackText(700, 2) + "' (기대 '" + attackWant + "')");
    done(bad.length ? "fail" : "pass", bad.length ? bad.slice(0, 5).join(" / ") : api.CHAR_LIST.length + "명 × 5가지 글과 숫자 도구 확인");
  });
  run(TIMEG, "게임 속도(0.7배 고정): 시계 배율·경기 시간·부활·화상 간격이 0.7배로 정해져 있고 수치에 이미 반영돼 있는가", function (done) {
    var bad = [], T = api.TIMESCALE, K = api.CHARS.knight;
    if (api.CLOCK.scale !== 0.7) bad.push("시계 배율 " + api.CLOCK.scale);
    if (api.matchMs() !== 90000 * 0.7) bad.push("경기 시간 " + api.matchMs());
    if (T.matchMs !== 90000 * 0.7 || T.respawnMs !== 3000 * 0.7 || T.respawnProtectMs !== 2500 * 0.7 || T.burnTickMs !== 700 || T.regenTickMs !== 700) bad.push("시간 필드 " + JSON.stringify([T.matchMs, T.respawnMs, T.respawnProtectMs, T.burnTickMs, T.regenTickMs]));
    if (K.cd !== Math.round(1.5 * 1000 * 0.7) || K.speed !== Math.round(150 / 0.7) || K.hp !== 430) bad.push("기사 수치 " + JSON.stringify([K.cd, K.speed, K.hp]));
    if (api.ULT.rmDur !== Math.round(4 * 1000 * 0.7)) bad.push("스킬 수치 rmDur " + api.ULT.rmDur);
    if (api.secs(K.cd) !== "1.5초" || api.shownSpeed(K.speed) !== 150) bad.push("카드 표기 " + api.secs(K.cd) + " " + api.shownSpeed(K.speed));
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "배율 0.7·경기 63초·기사 공격 간격 1.5초 이동속도 150 표기");
  });
  run(CONNG, "연결 설정(BACKEND): 설정이 준비되면 주소 끝 슬래시를 뗀 채 연결하고, 준비 안 됐으면 건드리지 않으며, 연결이 던지면 db 를 비우는가", function (done) {
    var B = api.BACKEND, bad = [], saved = { conf: B.conf, db: B.db }, firebaseBefore = window.firebase, calls = [], fakeDb = { name: "가짜" };
    try {
      window.firebase = { initializeApp: function (o) { calls.push(o); }, database: function () { return fakeDb; } };
      B.conf = { isReady: function () { return false; } }; B.db = null; B.connect();
      if (B.db !== null || calls.length) bad.push("준비 안 됐는데 연결함");
      B.conf = { isReady: function () { return true; }, API_KEY: "k", AUTH_DOMAIN: "a.test", DB_URL: "https://x.test///" }; B.connect();
      if (B.db !== fakeDb || calls.length !== 1 || calls[0].databaseURL !== "https://x.test" || calls[0].apiKey !== "k" || calls[0].authDomain !== "a.test") bad.push("연결 인자 " + JSON.stringify(calls));
      window.firebase = { initializeApp: function () { throw new Error("실패"); }, database: function () { return fakeDb; } };
      B.connect();
      if (B.db !== null) bad.push("연결이 던졌는데 db 가 남음");
      var before = api.setDb(fakeDb), conf = api.setConf({ x: 1 }), link = api.setTestLink(true);
      if (B.db !== fakeDb || B.conf.x !== 1 || B.isTestLink !== true) bad.push("검사용 setDb·setConf·setTestLink 가 BACKEND 필드를 못 바꿈");
      api.setDb(before); api.setConf(conf); api.setTestLink(link);
    } finally { B.conf = saved.conf; B.db = saved.db; window.firebase = firebaseBefore; }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "준비 안 됨 건드리지 않음, 슬래시 제거 연결, 던지면 db 비움, 검사용 교체");
  });
  run(SOUNDG, "소리(마지막 10초): 초가 바뀔 때마다 한 번만 소리를 내고, 끝나거나 10초 밖이면 초기화하는가", function (done) {
    var el = { className: "", offsetWidth: 0 }, bad = [], played = 0, sfxBefore = api.SOUND.sfx, H = api.HUD;
    api.SOUND.sfx = function (k) { if (k === "count") played++; };
    try {
      H.lastCountSec = 0;
      H.finalCountdown(el, 12000);
      if (played !== 0 || el.className !== "") bad.push("10초 밖인데 소리 " + played + " " + el.className);
      H.finalCountdown(el, 10000); H.finalCountdown(el, 9500);
      if (played !== 1 || H.lastCountSec !== 10 || el.className !== "low tick") bad.push("10초 첫 소리 " + played + " " + H.lastCountSec + " " + el.className);
      H.finalCountdown(el, 9000);
      if (played !== 2 || H.lastCountSec !== 9) bad.push("9초 소리 " + played + " " + H.lastCountSec);
      H.finalCountdown(el, 0);
      if (H.lastCountSec !== 0 || el.className !== "") bad.push("끝나면 초기화 " + H.lastCountSec + " " + el.className);
      H.finalCountdown(el, 9000);
      if (played !== 3 || H.lastCountSec !== 9) bad.push("다시 시작하면 소리 " + played);
    } finally { api.SOUND.sfx = sfxBefore; H.lastCountSec = 0; }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "초마다 한 번, 밖·끝에서 초기화");
  });
  var RENDERG = "화면 크기·화질·장면 상태";
  run(RENDERG, "화면 크기(CameraRig.resize): 창 크기·화면 배율대로 가로·세로·배율·그림판 크기·카메라 비율·그리기 장치 크기를 정하는가", function (done) {
    var R = api.CAMERA_RIG, bad = [], saved = { w: R.w, h: R.h, dpr: R.dpr, pix: R.pix }, descs = {};
    ["innerWidth", "innerHeight", "devicePixelRatio"].forEach(function (k) { descs[k] = Object.getOwnPropertyDescriptor(window, k); });
    function setWindow(w, h, ratio) {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: w });
      Object.defineProperty(window, "innerHeight", { configurable: true, value: h });
      Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: ratio });
    }
    try {
      R.pix = 1.25;
      [[800, 600, 1, 1], [1280, 720, 3, 2], [375, 0, 1.5, 1.5], [1920, 1080, 0, 1]].forEach(function (c) {
        setWindow(c[0], c[1], c[2]); R.resize();
        var tag = c.join("x");
        if (R.w !== c[0] || R.h !== c[1] || R.dpr !== c[3]) bad.push(tag + " 값 " + [R.w, R.h, R.dpr]);
        if (api.overlay.width !== Math.round(c[0] * c[3]) || api.overlay.height !== Math.round(c[1] * c[3])) bad.push(tag + " 그림판 " + [api.overlay.width, api.overlay.height]);
        if (Math.abs(api.camera.aspect - c[0] / Math.max(1, c[1])) > 1e-9) bad.push(tag + " 비율 " + api.camera.aspect);
        if (R.renderer) {
          var size = R.renderer.getSize(new api.THREE.Vector2());
          if (size.x !== c[0] || size.y !== c[1] || R.renderer.getPixelRatio() !== 1.25) bad.push(tag + " 장치 " + [size.x, size.y, R.renderer.getPixelRatio()]);
        }
      });
    } finally {
      Object.keys(descs).forEach(function (k) { if (descs[k]) Object.defineProperty(window, k, descs[k]); else delete window[k]; });
      R.pix = saved.pix; R.resize(); R.pix = saved.pix;
    }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "창 4가지 크기(세로 0·배율 3·배율 0 포함)에서 값·그림판·카메라·장치 크기 일치");
  });
  run(RENDERG, "화질 자동 조절(ArenaQuality·QualityGovernor): 느린 프레임이 쌓이면 3D 배율을 0.25씩 0.75 까지, 그다음 2D 배율을 1 까지 내리고, 빠른 프레임은 느림 수를 줄이며 멈춘 프레임은 세지 않는가", function (done) {
    var R = api.CAMERA_RIG, Q = api.QA, bad = [], limit = Q.constructor.SLOW_LIMIT, saved = { pix: R.pix, cap: R.overlayCap };
    function frames(ms, count) { for (var i = 0; i < count; i++) Q.count(ms); }
    try {
      R.pix = 1.5; R.overlayCap = 2; R.resize(); Q.reset();
      var dpr0 = R.dpr;
      frames(100, limit);
      if (R.pix !== 1.5) bad.push("한도 전 pix " + R.pix);
      frames(16, limit); frames(100, 1);
      if (R.pix !== 1.5) bad.push("빠른 프레임이 느림 수를 줄이지 않음 pix " + R.pix);
      Q.reset(); frames(300, limit * 2);
      if (R.pix !== 1.5) bad.push("멈춘 프레임(250ms 초과)은 무시 pix " + R.pix);
      frames(100, limit + 1);
      if (R.pix !== 1.25) bad.push("느림 쌓임 → 1.25 pix " + R.pix);
      if (R.renderer && R.renderer.getPixelRatio() !== 1.25) bad.push("장치 배율 " + R.renderer.getPixelRatio());
      frames(100, (limit + 1) * 2);
      if (R.pix !== api.PIX_MIN) bad.push("최저 배율 " + R.pix);
      frames(100, (limit + 1) * 8);
      if (R.pix !== api.PIX_MIN) bad.push("최저 아래로 내려감 " + R.pix);
      if (R.dpr !== Math.min(dpr0, 1)) bad.push("2D 배율 " + dpr0 + " → " + R.dpr);
    } finally { R.pix = saved.pix; R.overlayCap = saved.cap; R.resize(); Q.reset(); if (R.renderer) R.renderer.setPixelRatio(R.pix); }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "느림 쌓이면 0.25씩 하향, 3D 0.75·2D 1 에서 멈춤, 빠른 프레임은 느림 수 감소, 멈춘 프레임 무시");
  });
  run(RENDERG, "장면 상태(ARENA_VIEW·PROPS): 소품 난수가 씨앗대로 같은 수열을 내고, 바닥 판이 장면에 있는가", function (done) {
    var P = api.PROPS, A = api.ARENA_VIEW, bad = [], savedSeed = P.seed;
    try {
      function expected(seed, n) { var out = []; for (var i = 0; i < n; i++) { seed = (seed * 1664525 + 1013904223) % 4294967296; out.push(seed / 4294967296); } return out; }
      P.seed = 20260926;
      var got = [P.seeded(), P.seeded(), P.seeded()], want = expected(20260926, 3);
      if (JSON.stringify(got) !== JSON.stringify(want)) bad.push("난수 수열 " + JSON.stringify(got));
      P.seed = 20260926; var again = [P.seeded(), P.seeded(), P.seeded()];
      if (JSON.stringify(again) !== JSON.stringify(got)) bad.push("같은 씨앗인데 다른 수열");
      if (!A.ground || A.ground.position.x !== 450 || A.ground.position.z !== 675 || !Array.isArray(A.bushVis) || typeof A.builtArena !== "string") bad.push("바닥·풀 상태 " + (A.ground ? A.ground.position.x + "," + A.ground.position.z : "없음"));
    } finally { P.seed = savedSeed; }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "씨앗 수열 재현, 바닥 위치·풀 목록 확인");
  });
  run(SOUNDG, "소리: 모든 효과음 이름과 연속 처치음을 불러도 오류가 없고, 검사·시뮬레이션 주소에서는 소리 엔진을 만들지 않는가", function (done) {
    var bad = [];
    try {
      ["shoot", "orb", "hit", "confirm", "boom", "heal", "ult", "swing", "splash", "star", "zap", "beep", "go", "count", "down", "win", "lose", "없는소리"].forEach(function (k) { api.sfx(k); });
      [1, 2, 3, 5, 9].forEach(function (n) { api.killSound(n); });
    } catch (e) { bad.push("오류 " + e.message); }
    if (api.audio() !== null) bad.push("검사 주소인데 소리 엔진이 만들어짐");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "효과음 17종+알 수 없는 이름·연속 처치음 5단계 오류 없음");
  });

  run(SCRG, "화면 전환(showScreen): 해당 화면만 보이고, 경기·드래프트 화면에서는 목록 버튼을 숨기며, 창은 화면에 맞게 닫히는가", function (done) {
    var bad = [], realGuard = document.querySelector("[data-guard-home]"), guard = realGuard || document.createElement("a");
    if (!realGuard) { guard.setAttribute("data-guard-home", ""); document.body.appendChild(guard); }
    var guardDisplayBefore = guard.style.display;
    var vis = function () { return ["scrStart", "scrLobby", "scrDraft", "scrGame"].filter(function (id) { return !document.getElementById(id).hidden; }).join(); };
    var before = api.screen();
    try {
      [["start", "scrStart"], ["lobby", "scrLobby"], ["draft", "scrDraft"], ["game", "scrGame"]].forEach(function (c) {
        api.showScreen(c[0]);
        if (vis() !== c[1] || api.screen() !== c[0]) bad.push(c[0] + " 화면 " + vis());
        var hiddenGuard = guard.style.display === "none";
        if (hiddenGuard !== (c[0] === "game" || c[0] === "draft")) bad.push(c[0] + " 에서 목록 버튼 " + guard.style.display);
      });
      ["statsModal", "mapViewModal", "pcModal"].forEach(function (id) { document.getElementById(id).hidden = false; });
      api.showScreen("game");
      if (!document.getElementById("statsModal").hidden || !document.getElementById("mapViewModal").hidden || document.getElementById("pcModal").hidden) bad.push("게임 화면에서 창 상태");
      api.showScreen("lobby");
      if (!document.getElementById("pcModal").hidden) bad.push("로비에서 연습 창이 안 닫힘");
      document.getElementById("statsModal").hidden = false; document.getElementById("mapViewModal").hidden = false;
      api.showScreen("lobby");
      if (document.getElementById("statsModal").hidden || document.getElementById("mapViewModal").hidden) bad.push("로비에서는 통계·맵 창이 유지돼야 함");
      api.showScreen("draft");
      if (!document.getElementById("statsModal").hidden || !document.getElementById("mapViewModal").hidden) bad.push("드래프트에서 통계·맵 창이 안 닫힘");
    } finally { if (realGuard) guard.style.display = guardDisplayBefore; else guard.remove(); ["statsModal", "mapViewModal", "pcModal"].forEach(function (id) { document.getElementById(id).hidden = true; }); api.showScreen(before); }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "4개 화면·목록 버튼 숨김·창 닫힘 규칙");
  });

  run(STATSVG, "통계 표 만들기: 비율·밴/픽·K/D/A 문구와 캐릭터별 한 줄이 직업군 제목과 함께 맞게 나오는가", function (done) {
    var bad = [], C = api.CHARS, L = api.CHAR_LIST;
    if (api.statsPct(1, 4) !== "25.0%" || api.statsPct(0, 0) !== "-" || api.statsPct(1, 3) !== "33.3%") bad.push("비율");
    if (api.statsRateCell(3, 12).indexOf("25.0%") < 0 || api.statsRateCell(3, 12).indexOf("(3 / 12)") < 0) bad.push("승률 칸");
    if (api.banPickCell(1, 2, 10).indexOf("30.0%") < 0 || api.banPickCell(1, 2, 10).indexOf("밴 1 + 픽 2 / 10") < 0) bad.push("밴픽 칸");
    if (api.kdaCell({}, 0, 0) !== "<td>-</td>" || api.kdaCell({ kills: 3.25, deaths: 1, assist: 2 }, 4, 4).indexOf("<b>5.25</b>") < 0 || api.kdaCell({ kills: 3.25, deaths: 1, assist: 2 }, 4, 4).indexOf("(3.3 / 1.0 / 2.0)") < 0 || api.kdaCell({ kills: 1, deaths: 2 }, 3, 0).indexOf("(1.0 / 2.0 / -)") < 0 || api.kdaCell({ kills: 2, deaths: 0 }, 3, 0).indexOf("Perfect") < 0) bad.push("K/D/A");
    var empty = api.statsRowsHtml({}), rows = (empty.match(/<tr><td class="nm">/g) || []).length, groups = (empty.match(/class="grp"/g) || []).length;
    if (rows !== L.length || groups !== api.ROLE_LIST.length) bad.push("빈 통계 " + rows + "줄 " + groups + "제목");
    var s = { matches: 10 }; s[L[0]] = { picks: 4, wins: 3, games: 8, bans: 1, dmg: 123.6, heal: 5, block: 7, stun: 1.25, slow: 0.5, ccPicks: 4, asPicks: 4, kdPicks: 4, kills: 2, deaths: 1, assist: 3 };
    var one = api.statsRowsHtml(s);
    var shared = { matches: 10 }; shared[L[0]] = { picks: 4, wins: 3, games: 8, dmg: 800.4, skill: 300, skillBase: 800, skPicks: 4 };
    if (api.statsRowsHtml(shared).indexOf("<td><b>800</b><small>(38%)</small></td>") < 0) bad.push("스킬 비율 칸");
    if (one.indexOf("<td>124</td>") < 0) bad.push("옛 패치 피해 칸");
    if (document.querySelector(".statsTable thead").textContent.indexOf("(스킬 비율)") < 0) bad.push("스킬 비율 머리글");
    if (one.indexOf("75.0%") < 0 || one.indexOf("124") < 0 || one.indexOf("1.3초") < 0 || one.indexOf("(2.0 / 1.0 / 3.0)") < 0 || one.indexOf("<b>5.00</b>") < 0 || one.indexOf("(밴 1 + 픽 4 / 8)") < 0) bad.push("한 캐릭터 줄");
    if (api.mapShotSrc("river") !== "img/teambattle/maps/river.webp" || api.mapShotSrc("river", true) !== "img/teambattle/maps/river-wide.webp") bad.push("맵 그림 주소");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "비율·밴픽·K/D/A·" + L.length + "줄+직업군 제목·맵 그림 주소");
  });

  run(NICKG, "닉네임 창: 닉네임 설정 버튼이 공용 창(닉네임만, 캐릭터 꾸미기 없음)을 열고, 입력이 공용 프로필에 저장되어 화면에 반영되는가", function (done) {
    var bad = [], modal = document.querySelector(".maker-modal");
    var oldNick = api.setNick(""), oldGuard = null;
    try {
      document.getElementById("btnNickEdit") && bad.push("옛 닉네임 버튼이 남음");
      if (!modal) { done("fail", "공용 닉네임 창이 없음"); return; }
      modal.hidden = true;
      document.querySelector("#cardLobby [data-maker-open], [data-maker-open]").click();
      var input = modal.querySelector(".ce-nick");
      if (modal.hidden || !input) bad.push("버튼으로 창이 안 열림");
      else {
        if (modal.querySelector(".ce-types, canvas")) bad.push("캐릭터 꾸미기가 나옴");
        if (modal.textContent.indexOf("본명") < 0) bad.push("본명 안내 없음");
        input.value = "가나다라마바사아자차"; input.dispatchEvent(new Event("input", { bubbles: true })); input.dispatchEvent(new Event("change", { bubbles: true }));
        var expected = "가나다라마바사아자차".slice(0, api.NICK_MAX);
        if (api.nickNow() !== expected || document.getElementById("helloNick").textContent !== expected || document.getElementById("lobbyNick").textContent !== expected) bad.push("저장 결과 '" + api.nickNow() + "'");
        if (JSON.parse(localStorage.getItem("portal_profile_v1")).nick !== expected) bad.push("공용 프로필에 저장 안 됨");
      }
    } finally {
      api.setNick(oldNick); if (modal) modal.hidden = true; document.body.style.overflow = "";
      api.refreshNick();
    }
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "공용 창 열림·닉네임만·본명 안내·글자 수·공용 프로필 저장");
  });

  var LAUNCHG = "경기 시작", PRACG = "연습모드";
  var BASE = ROOMS + "/";

  runAsync(LAUNCHG, "경기 시작(startGame): 방장이 로비에서 누르면 카운트다운 3초·출발 자리·로스터·시작 상태가 만들어지고, 방장이 아니거나 로비가 아니면 무시하는가", async function (done) {
    var code = "13131", bad = [];
    await withNet({}, async function (fake) {
      var others = { b2: person("블2", "blue", 1, 1), r1: person("레드1", "red", 2, 2), r2: person("레드2", "red", 4, 3), b4: person("블넷", "blue", 6, 4), b5: person("블다섯", "blue", 7, 5) };
      var base = await lobbyOf(fake, code, others, person("나", "blue", 3, 0));
      fake.put(base + "players/r1/characterType", "nobody-없음");
      var before = api.CLOCK.real();
      api.startGame(); await sleep(10);
      var node = fake.get(ROOMS + "/" + code), ps = node.players, roster = node.roster || {};
      if (node.status !== "countdown" || !(node.startAt >= before + 2900 && node.startAt <= api.CLOCK.real() + 3100)) bad.push("상태·시작 시각 " + node.status + " " + (node.startAt - before));
      if (Object.keys(roster).sort().join() !== ["b2", me(), "b4", "r1", "r2"].sort().join()) bad.push("로스터 " + Object.keys(roster).join());
      if (ps.b2.slot !== 1 || ps[me()].slot !== 2 || ps.b4.slot !== 3 || ps.b5.slot !== undefined) bad.push("블루 자리 순서 " + [ps.b2.slot, ps[me()].slot, ps.b4.slot, ps.b5.slot]);
      if (roster.b5) bad.push("블루 4번째가 로스터에 들어감");
      if (roster.r1.c !== api.FALLBACK_CHAR || ps.r1.characterType !== api.FALLBACK_CHAR) bad.push("고를 수 없는 캐릭터는 기본 캐릭터로: " + roster.r1.c);
      if (roster[me()].team !== "blue" || roster[me()].c !== HUMAN_CHARS[0] || roster[me()].ai !== false) bad.push("내 로스터 " + JSON.stringify(roster[me()]));
      var st = node.st || {}, sp = api.spawnOf("blue", 2, node.arena), mine = (st.b2 || "").split(",");
      if (Object.keys(st).sort().join() !== "b1,b2,b3,r1,r2") bad.push("시작 상태 칸 " + Object.keys(st).join());
      if (+mine[0] !== Math.round(sp.x) || +mine[1] !== Math.round(sp.y) || +mine[4] !== api.CHARS[HUMAN_CHARS[0]].hp) bad.push("내 시작 상태 " + st.b2);
      if (node.draft !== undefined || node.winner !== undefined || node.statsNote !== undefined) bad.push("지난 판 정보가 남음");
      if (api.MAP_IDS.indexOf(node.arena) < 0) bad.push("경기장 " + node.arena);
      fake.put(base + "status", "lobby"); fake.put(base + "hostPlayerId", "b2"); fake.put(base + "roster", null); await sleep(5);
      api.startGame(); await sleep(5);
      if (fake.get(base + "status") !== "lobby") bad.push("방장이 아닌데 시작됨");
      fake.put(base + "hostPlayerId", me()); fake.put(base + "status", "playing"); await sleep(5);
      api.startGame(); await sleep(5);
      if (fake.get(base + "status") !== "playing" || fake.get(base + "roster")) bad.push("로비가 아닌데 시작됨");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "카운트다운·자리 순서·로스터(3명 제한)·시작 상태·기본 캐릭터 대체·권한 확인");
  });
  runAsync(LAUNCHG, "경기 시작: 맵 선택(고른 맵·무작위)이 경기장으로 정해지고, 대회모드는 경기 대신 드래프트로 가는가", async function (done) {
    var bad = [], realRandom = Math.random;
    await withNet({}, async function (fake) {
      var base = await lobbyOf(fake, "14141", { r1: person("레드", "red", 2, 1) }, person("나", "blue", 3, 0), { map: "river", arena: "river" });
      api.startGame(); await sleep(5);
      if (fake.get(base + "arena") !== "river") bad.push("고른 맵 " + fake.get(base + "arena"));
      fake.put(base + "status", "lobby"); fake.put(base + "map", "random"); await sleep(5);
      Math.random = function () { return 0; };
      try { api.startGame(); } finally { Math.random = realRandom; }
      await sleep(5);
      if (fake.get(base + "arena") !== api.MAP_IDS[0]) bad.push("무작위 맵 " + fake.get(base + "arena"));
      fake.put(base + "status", "lobby"); fake.put(base + "roster", null); fake.put(base + "mode", "cup"); await sleep(5);
      api.startGame(); await sleep(5);
      var d = fake.get(base + "draft");
      if (fake.get(base + "status") !== "draft" || !d || d.step !== 0 || fake.get(base + "roster")) bad.push("대회모드 → 드래프트 " + fake.get(base + "status"));
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "고른 맵·무작위·대회모드 드래프트");
  });
  runAsync(LAUNCHG, "연습장 봇 자리(practiceSpots): 봇 3자리가 맵 안·벽 밖이고 서로 떨어져 있으며 연습장은 정해진 자리를 쓰는가", async function (done) {
    var bad = [];
    ["snow", "river", "dungeon", "windhill", "oasis"].forEach(function (id) {
      api.loadMapData(id);
      var spots = api.practiceSpots(id, "blue");
      if (spots.length !== api.PRACTICE_BOTS.length) bad.push(id + " 자리 수 " + spots.length);
      spots.forEach(function (p, i) { var why = blockedAt(p.x, p.y); if (why) bad.push(id + " 봇 " + i + " 자리가 " + why); });
      for (var i = 0; i < spots.length; i++) for (var j = i + 1; j < spots.length; j++) if (hyp(spots[i].x - spots[j].x, spots[i].y - spots[j].y) < 220) bad.push(id + " 봇끼리 너무 가까움");
    });
    api.loadMapData("practice");
    var fixed = api.practiceSpots("practice", "red");
    if (fixed.some(function (p) { return p.x < api.BOUND.l || p.x > api.BOUND.r; }) || fixed.length !== 3) bad.push("연습장 자리");
    done(bad.length ? "fail" : "pass", bad.length ? bad.slice(0, 4).join(" / ") : "일반 맵 5개 × 3자리 + 연습장");
  });
  runAsync(LAUNCHG, "연습모드 시작: 연습 봇 3기(상대 2·아군 1)가 방에 들어오고 시작 상태에 체력·자리가 맞게 적히며, 로비로 돌아오면 봇이 사라지는가", async function (done) {
    var bad = [];
    await withNet({}, async function (fake) {
      var base = await lobbyOf(fake, "15151", {}, person("나", "blue", 3, 0), { mode: "practice", map: "practice", arena: "practice" });
      api.startGame(); await sleep(10);
      var node = fake.get(ROOMS + "/15151"), ps = node.players, bots = api.PRACTICE_BOTS;
      if (node.status !== "countdown" || node.arena !== "practice") bad.push("상태·경기장 " + node.status + " " + node.arena);
      bots.forEach(function (b) {
        var p = ps[b.id], C = api.CHARS[b.c];
        if (!p || !p.isAI || !p.practiceBot || p.team !== (b.foe ? "red" : "blue") || p.characterType !== b.c || p.slot !== b.slot || !Number.isInteger(p.homeX) || !Number.isInteger(p.homeY)) { bad.push(b.id + " 기록 " + JSON.stringify(p)); return; }
        var roster = node.roster[b.id], st = (node.st[(p.team === "blue" ? "b" : "r") + b.slot] || "").split(",");
        if (!roster || roster.ai !== true || roster.c !== b.c) bad.push(b.id + " 로스터");
        var hp = b.foe ? C.hp : Math.round(C.hp * 0.3);
        if (+st[4] !== hp) bad.push(b.id + " 체력 " + st[4] + " (기대 " + hp + ")");
      });
      if (!node.roster[me()] || node.roster[me()].ai !== false || Object.keys(node.roster).length !== 4) bad.push("로스터 구성 " + Object.keys(node.roster).join());
      var again = ["blue", "red"].map(function (t) { return Object.keys(ps).filter(function (id) { return ps[id].team === t; }).length; });
      if (again.join() !== "2,2") bad.push("팀별 인원(나·아군 / 봇 2) " + again.join());
      api.backToLobby(); await sleep(10);
      var after = fake.get(ROOMS + "/15151/players") || {};
      if (bots.some(function (b) { return after[b.id]; }) || fake.get(ROOMS + "/15151/status") !== "lobby" || fake.get(ROOMS + "/15151/roster")) bad.push("로비로 돌아왔는데 봇·로스터가 남음");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "봇 3기 기록·로스터·체력(아군 30%)·로비 복귀 시 정리");
  });

  var WATCHG = "관전 중간 입장";
  function liveMatchRoom(code, over) {
    var startAt = api.CLOCK.real() - 60000, players = {}, roster = {}, node = {};
    [["b1", "blue", 1], ["b2", "blue", 2], ["r1", "red", 1], ["r2", "red", 2]].forEach(function (seat, i) {
      players[seat[0]] = person(seat[0], seat[1], i + 1, i); players[seat[0]].slot = seat[2];
      roster[seat[0]] = { team: seat[1], c: HUMAN_CHARS[i], ai: false, s: seat[2], n: seat[0] };
    });
    roster.gone = { team: "red", c: HUMAN_CHARS[4], ai: false, s: 3, n: "나간 사람" };
    players[me()] = person("나", "spec", 9, 0);
    node = { hostPlayerId: "b1", mode: "cup", status: "playing", startAt: startAt, roster: roster };
    Object.keys(over || {}).forEach(function (k) { node[k] = typeof over[k] === "function" ? over[k](startAt) : over[k]; });
    return roomTree(code, players, node).teambattle.rooms[code];
  }
  async function watchFrom(fake, code, over) {
    fake.put(ROOMS + "/" + code, liveMatchRoom(code, over));
    api.enterRoom(code);
    await waitFor(function () { return api.players()[me()] && api.room().status === "playing"; });
    if (!api.MATCH.game) api.initGame();
  }
  function killsAt(offsets) {
    return function (startAt) { var kills = {}; offsets.forEach(function (row, i) { kills["k" + i] = { k: row[0], v: row[1], t: startAt + row[2] }; }); return kills; };
  }
  runAsync(WATCHG, "경기 중간에 들어온 관전자도 앞서 일어난 처치로 현상금을 똑같이 세고, 지난 처치는 알림으로 띄우지 않는가", async function (done) {
    var bad = [];
    await withNet({}, async function (fake) {
      clearKillFeed();
      await watchFrom(fake, "17171", { kills: killsAt([["r1", "b1", -9000], ["r1", "b1", -8000], ["r1", "b1", -7000], ["b1", "r1", 1000], ["b1", "r2", 2000], ["b1", "gone", 3000], ["b2", "r1", 4000], ["b2", "r2", 5000], ["b2", "r1", 6000], ["r2", "b2", 7000]]) });
      if (api.BOUNTY.badgeOf("b1") !== 2) bad.push("3연속(나간 상대 포함) 현상금 " + api.BOUNTY.badgeOf("b1"));
      if (api.BOUNTY.badgeOf("b2") !== 0) bad.push("쓰러진 선수의 현상금이 남음 " + api.BOUNTY.badgeOf("b2"));
      if (api.BOUNTY.badgeOf("r1") !== 0) bad.push("앞 경기 처치가 섞임 " + api.BOUNTY.badgeOf("r1"));
      if (document.getElementById("killFeed").children.length) bad.push("지난 처치가 알림으로 뜸");
      fake.put(ROOMS + "/17171/kills/k99", { k: "r2", v: "b1", t: api.CLOCK.now() }); await sleep(5);
      if (api.BOUNTY.badgeOf("b1") !== 0) bad.push("입장 뒤 처치로 현상금이 안 사라짐");
      if (document.getElementById("killFeed").children.length !== 1) bad.push("입장 뒤 처치가 알림에 안 뜸");
      api.leaveRoom(); await sleep(5);
      await watchFrom(fake, "18181", {});
      if (["b1", "b2", "r1", "r2"].some(function (id) { return api.BOUNTY.badgeOf(id); })) bad.push("다른 방의 현상금이 따라옴");
      clearKillFeed();
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "3연속 2점, 쓰러지면 0점, 앞 경기·다른 방 처치 제외, 지난 알림 없음");
  });
  runAsync(WATCHG, "경기 중간에 들어온 관전자에게도 이미 깔린 포탑·수풀·결계는 보이고, 끝난 것과 지나간 한 번짜리 효과는 나오지 않는가", async function (done) {
    var bad = [];
    await withNet({}, async function (fake) {
      await watchFrom(fake, "19191", { effects: function (startAt) {
        var scale = api.CLOCK.scale, now = startAt + (api.CLOCK.real() - startAt) * scale;
        return {
          e1: { type: "turret", team: "blue", owner: "b1", x: 500, y: 500, r: 300, dur: 20000, createdAt: now - 4000 },
          e2: { type: "turret", team: "red", owner: "r1", x: 900, y: 500, r: 300, dur: 2000, createdAt: now - 4000 },
          e3: { type: "grove", team: "blue", owner: "b2", x: 600, y: 600, r: 100, heal: 1, dur: 20000, createdAt: now - 4000 },
          e4: { type: "barrier", team: "red", owner: "r2", x: 700, y: 700, r: 200, delay: 500, dur: 20000, createdAt: now - 4000 },
          e5: { type: "barrierBind", owner: "r2", bid: now - 4000, tgt: "b1", createdAt: now - 3500 },
          e6: { type: "star", team: "blue", owner: "b1", x: 500, y: 500, r: 90, dmg: 1, delay: 300, createdAt: now - 800 },
          e7: { type: "turret", team: "red", owner: "r1", x: 900, y: 500, r: 300, dur: 90000, createdAt: startAt - 5000 }
        };
      } });
      var F = api.FIELD;
      if (F.turrets.length !== 1 || F.turrets[0].e.owner !== "b1") bad.push("포탑 " + F.turrets.map(function (s) { return s.e.owner; }).join());
      if (F.groves.length !== 1) bad.push("수풀 " + F.groves.length);
      if (F.barriers.length !== 1 || !F.barriers[0].deployed || !F.barriers[0].bound.b1) bad.push("결계 " + JSON.stringify(F.barriers.map(function (b) { return [b.deployed, b.bound]; })));
      if (F.stars.length) bad.push("지나간 별이 다시 떨어짐");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "포탑 1·수풀 1·결계 1, 끝난 포탑·앞 경기 포탑·지나간 별 없음");
  });
  runAsync(WATCHG, "연장전 안내는 막 시작했을 때만 뜨고, 연장전 중간에 들어온 관전자에게는 뒤늦게 뜨지 않는가", async function (done) {
    var bad = [], banner = document.getElementById("killBanner");
    await withNet({}, async function (fake) {
      clearKillFeed();
      await watchFrom(fake, "20202", { overtimeAt: function (startAt) { return startAt + 10000; } });
      api.OVERTIME.paintHud("playing");
      if (banner.textContent.indexOf("연장전") >= 0) bad.push("중간 입장인데 안내가 뜸");
      if (document.getElementById("hudTimer").textContent !== "연장전") bad.push("시계 자리에 연장전 표시가 없음");
      fake.put(ROOMS + "/20202/overtimeAt", api.CLOCK.now()); await sleep(5);
      api.OVERTIME.paintHud("playing");
      if (banner.textContent.indexOf("연장전") < 0) bad.push("막 시작했는데 안내가 안 뜸");
      clearKillFeed();
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "중간 입장은 시계 표시만, 막 시작하면 안내");
  });

  async function practiceRoom(fake, code) {
    var players = {}; players[me()] = person("나", "blue", 3, 0);
    fake.put(ROOMS + "/" + code, roomTree(code, players, { hostPlayerId: me(), mode: "practice", map: "practice", arena: "practice", status: "playing", startAt: Date.now() - 5000 }).teambattle.rooms[code]);
    api.enterRoom(code);
    await waitFor(function () { return api.players()[me()] && api.room().hostLoaded && api.room().status === "playing"; });
    var base = ROOMS + "/" + code + "/";
    api.MATCH.game = { startAt: api.room().startAt, endSent: false, playingSent: false, lastNet: 0, sent: {}, finalSent: false, beeped: -1 };
    api.MATCH.me = api.makeEnt(me(), api.players()[me()]);
    return base;
  }
  runAsync(PRACG, "연습모드 도구: 스킬 게이지 채우기는 연습·생존·스킬 사용 중이 아닐 때만, 나가기는 방장이 경기 중일 때만 되고 로비로 돌아가는가", async function (done) {
    var bad = [];
    await withNet({}, async function (fake) {
      var base = await practiceRoom(fake, "16161"), E = api.MATCH.me, now0 = Date.now();
      E.gauge = 0; api.fillPracticeGauge();
      if (E.gauge !== api.GAUGE_MAX || !api.MATCH.game.forceNet) bad.push("게이지 채우기");
      api.showScreen("game");
      E.gauge = 0; window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyH" }));
      api.showScreen("lobby");
      if (E.gauge !== api.GAUGE_MAX) bad.push("H 키로 안 채워짐");
      E.gauge = 0; E.skillUntil = Date.now() + 5000; api.fillPracticeGauge();
      if (E.gauge !== 0) bad.push("스킬 사용 중에 채워짐");
      E.skillUntil = 0; E.alive = false; api.fillPracticeGauge();
      if (E.gauge !== 0) bad.push("쓰러졌는데 채워짐");
      E.alive = true; fake.put(base + "mode", "pvp"); await sleep(5); api.fillPracticeGauge();
      if (E.gauge !== 0) bad.push("연습모드가 아닌데 채워짐");
      fake.put(base + "mode", "practice"); await sleep(5);
      document.getElementById("pcModal").hidden = false;
      api.leavePractice(); await sleep(10);
      if (!document.getElementById("pcModal").hidden || fake.get(base + "status") !== "lobby") bad.push("나가기 결과 " + fake.get(base + "status"));
      fake.put(base + "status", "playing"); fake.put(base + "players/h2", person("방장2", "red", 9, 3)); fake.put(base + "hostPlayerId", "h2"); await sleep(5);
      api.leavePractice(); await sleep(5);
      if (fake.get(base + "status") !== "playing") bad.push("방장이 아닌데 나감");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "게이지 채우기 조건 4가지·나가기 조건");
  });
  runAsync(PRACG, "연습모드 캐릭터 창·바꾸기: 창에 모든 캐릭터 카드가 뜨고, 고르면 위치는 이어 가고 킬·데스·어시스트·피해량은 0 으로 초기화된 체력 가득·게이지 0 의 새 캐릭터가 되고 방 기록도 바뀌는가", async function (done) {
    var bad = [], L = HUMAN_CHARS;
    await withNet({}, async function (fake) {
      var base = await practiceRoom(fake, "17171"), old = api.MATCH.me;
      fake.put(base + "roster/" + me(), { team: "blue", c: L[0], ai: false }); await sleep(5);
      api.openPracticeChars();
      var modal = document.getElementById("pcModal"), cards = document.querySelectorAll("#pcChars .dfCard");
      if (modal.hidden || cards.length !== L.length || document.querySelector("#pcChars .dfCard.on").getAttribute("data-c") !== L[0]) bad.push("창 열기 카드 " + cards.length);
      Object.assign(old, { x: 321, y: 654, angle: 1.2, dmg: 77, kills: 2, deaths: 1, assists: 3, heal: 9, gauge: 5, hp: 1 });
      document.querySelector('#pcChars .dfCard[data-c="' + L[3] + '"]').click(); await sleep(10);
      var E = api.MATCH.me;
      if (E === old || E.char !== L[3] || E.hp !== api.CHARS[L[3]].hp || E.maxHp !== E.hp || E.gauge !== 0 || E.x !== 321 || E.y !== 654 || E.dmg !== 0 || E.kills !== 0 || E.deaths !== 0 || E.assists !== 0 || E.heal !== 0 || !E.alive) bad.push("새 캐릭터 " + JSON.stringify([E.char, E.hp, E.gauge, E.x, E.dmg]));
      if (fake.get(base + "players/" + me() + "/characterType") !== L[3] || fake.get(base + "roster/" + me() + "/c") !== L[3]) bad.push("방 기록");
      if (api.players()[me()].characterType !== L[3]) bad.push("내 참가자 기록");
      if (document.querySelector("#pcChars .dfCard.on").getAttribute("data-c") !== L[3]) bad.push("창이 새 캐릭터로 갱신 안 됨");
      var same = api.MATCH.me; api.changePracticeChar(L[3]); if (api.MATCH.me !== same) bad.push("같은 캐릭터를 또 바꿈");
      api.changePracticeChar("없는캐릭터"); if (api.MATCH.me !== same) bad.push("없는 캐릭터로 바뀜");
      fake.put(base + "mode", "pvp"); await sleep(5); api.changePracticeChar(L[4]); if (api.MATCH.me !== same) bad.push("연습모드가 아닌데 바뀜");
      document.getElementById("btnPcClose").click(); if (!modal.hidden) bad.push("닫기 버튼");
      modal.hidden = false; modal.dispatchEvent(new MouseEvent("click", { bubbles: true })); if (!modal.hidden) bad.push("바깥을 누르면 닫혀야 함");
    });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "카드 " + L.length + "장·캐릭터 교체(위치 유지·통계 초기화)·방 기록·잘못된 요청 무시·닫기");
  });

  runAsync(STATSG, "저장 규칙에 draws 칸이 아직 없어 거부되면 draws 없이 다시 저장하는가", async function (done) {
    var bad = [], F, L = api.CHAR_LIST, key = api.STATS_PATH, strict = fakeDb();
    strict.rejectDraws = true;
    await withStatsEnvAsync(async function () {
      F = statsFixture(); api.setDb(strict);
      var room = endedRoom(F); api.bindRoom(room, F.players);
      room.winner = "draw"; STATS.save(room, F.players);
      await sleep(20);
    });
    var t = strict.store[key];
    if (!t || t.matches !== 1 || (t[L[0]] && t[L[0]].draws !== undefined)) bad.push("draws 없이 저장돼야 함: " + JSON.stringify(t && t[L[0]]));
    if (strict.paths.length !== 5) bad.push("저장 시도 " + strict.paths.length + "번 (기대 5: 받은 피해·둔화 점수·스킬·draws 포함 → 받은 피해 없이 → 둔화 점수 없이 → 스킬 없이 → draws 없이)");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "draws 거부 → draws 없이 다섯 번째 시도로 저장");
  });
  runAsync(STATSG, "저장 규칙에 스킬 비율 칸이 아직 없어 거부되면 스킬 값 없이 다시 저장하는가", async function (done) {
    var bad = [], F, L = api.CHAR_LIST, key = api.STATS_PATH, strict = fakeDb();
    strict.rejectSkill = true;
    await withStatsEnvAsync(async function () {
      F = statsFixture(); api.setDb(strict);
      var room = endedRoom(F); api.bindRoom(room, F.players);
      STATS.save(room, F.players);
      await sleep(20);
    });
    var t = strict.store[key], withSkill = t ? L.filter(function (k) { return t[k] && t[k].skPicks !== undefined; }) : [];
    if (!t || t.matches !== 1 || withSkill.length) bad.push("스킬 없이 저장돼야 함: " + JSON.stringify(withSkill));
    if (strict.paths.length !== 4) bad.push("저장 시도 " + strict.paths.length + "번 (기대 4)");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "스킬 거부 → 스킬 없이 네 번째 시도로 저장");
  });
  runAsync(STATSG, "저장 규칙에 둔화 점수 칸이 아직 없어 거부되면 둔화 점수 없이 다시 저장하는가", async function (done) {
    var bad = [], F, L = api.CHAR_LIST, key = api.STATS_PATH, strict = fakeDb();
    strict.rejectSlowScore = true;
    await withStatsEnvAsync(async function () {
      F = statsFixture(); api.setDb(strict);
      var room = endedRoom(F); api.bindRoom(room, F.players);
      STATS.save(room, F.players);
      await sleep(20);
    });
    var t = strict.store[key], withScore = t ? L.filter(function (k) { return t[k] && t[k].swPicks !== undefined; }) : [], withSkill = t ? L.filter(function (k) { return t[k] && t[k].skPicks !== undefined; }) : [];
    if (!t || t.matches !== 1 || withScore.length || !withSkill.length) bad.push("둔화 점수만 빼고 저장돼야 함: 점수 " + withScore.length + "·스킬 " + withSkill.length);
    if (strict.paths.length !== 3) bad.push("저장 시도 " + strict.paths.length + "번 (기대 3)");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "둔화 점수 거부 → 둔화 점수만 빼고 세 번째 시도로 저장");
  });
  runAsync(STATSG, "저장 규칙에 받은 피해 칸이 아직 없어 거부되면 받은 피해 없이 다시 저장하는가", async function (done) {
    var bad = [], F, L = api.CHAR_LIST, key = api.STATS_PATH, strict = fakeDb();
    strict.rejectTaken = true;
    await withStatsEnvAsync(async function () {
      F = statsFixture(); api.setDb(strict);
      var room = endedRoom(F); api.bindRoom(room, F.players);
      STATS.save(room, F.players);
      await sleep(20);
    });
    var t = strict.store[key], withTaken = t ? L.filter(function (k) { return t[k] && t[k].tkPicks !== undefined; }) : [], withScore = t ? L.filter(function (k) { return t[k] && t[k].swPicks !== undefined; }) : [];
    if (!t || t.matches !== 1 || withTaken.length || !withScore.length) bad.push("받은 피해만 빼고 저장돼야 함: 받은 피해 " + withTaken.length + "·둔화 점수 " + withScore.length);
    if (strict.paths.length !== 2) bad.push("저장 시도 " + strict.paths.length + "번 (기대 2)");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "받은 피해 거부 → 받은 피해만 빼고 두 번째 시도로 저장");
  });
  runAsync(STATSG, "받은 피해가 전체 통계에 판마다 평균으로 쌓이고 표에 나오는가", async function (done) {
    var bad = [], F, L = api.CHAR_LIST, key = api.STATS_PATH, ok = fakeDb();
    await withStatsEnvAsync(async function () {
      F = statsFixture(); api.setDb(ok);
      var room = endedRoom(F); api.bindRoom(room, F.players);
      STATS.save(room, F.players);
      await sleep(20);
    });
    var t = ok.store[key], withTaken = t ? L.filter(function (k) { return t[k] && t[k].tkPicks === 1 && t[k].taken !== undefined; }) : [];
    if (!t || !withTaken.length) bad.push("받은 피해·판 수가 저장돼야 함");
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "받은 피해 칸이 있는 캐릭터 " + withTaken.length + "명");
  });
  runAsync(STATSVG, "통계 창 불러오기: 열면 현재 패치 통계를 보여 주고, 오른쪽 위 패치 버튼으로 이전 패치를 고르며, 연결이 없거나 실패하면 안내하는가", async function (done) {
    var bad = [], L = HUMAN_CHARS, P = api.STATS_PATCHES, now = P.current.id, old = P.LIST[0].id, tree = {};
    function put(path, v) { var o = tree, parts = path.split("/"); parts.slice(0, -1).forEach(function (k) { o = o[k] = o[k] || {}; }); o[parts[parts.length - 1]] = v; }
    put(P.current.path, { matches: 10, blue: 6, red: 3 });
    put(P.of(old).path, { matches: 4, blue: 1, red: 3 });
    put(P.current.path + "/" + L[0], { picks: 4, wins: 3, games: 8, bans: 1, dmg: 100 });
    await withNet(tree, async function (fake) {
      var modal = document.getElementById("statsModal"), msg = document.getElementById("statsMsg"), body = document.getElementById("statsBody"), btn = document.getElementById("btnStatsPatch"), menu = document.getElementById("statsPatchMenu");
      if (document.getElementById("statsModes")) bad.push("모드 버튼 칸이 남아 있음");
      document.getElementById("btnStats").click();
      if (modal.hidden) bad.push("창이 안 열림");
      await waitFor(function () { return msg.textContent.indexOf("집계된 경기") >= 0; }, 400);
      if (api.statsPatchNow() !== now || msg.textContent.indexOf("패치 " + now + " (현재)") !== 0 || msg.textContent.indexOf("집계된 경기 10판") < 0 || msg.textContent.indexOf("블루 66.7%") < 0 || msg.textContent.indexOf("레드 33.3%") < 0 || msg.textContent.indexOf("무승부") >= 0) bad.push("현재 패치 집계 문구 '" + msg.textContent + "'");
      if (body.querySelectorAll("tr").length < L.length || body.innerHTML.indexOf("75.0%") < 0) bad.push("표 " + body.querySelectorAll("tr").length);
      if (btn.textContent.indexOf(now) < 0 || !menu.hidden) bad.push("패치 버튼 '" + btn.textContent + "'·메뉴 처음엔 닫힘");
      btn.click();
      if (menu.hidden || menu.querySelectorAll("[data-patch]").length !== P.LIST.length || menu.querySelector(".on").getAttribute("data-patch") !== now) bad.push("패치 메뉴 열기");
      menu.querySelector('[data-patch="' + old + '"]').click();
      await waitFor(function () { return msg.textContent.indexOf("집계된 경기 4판") >= 0; }, 400);
      if (api.statsPatchNow() !== old || msg.textContent.indexOf("패치 " + old + " ·") !== 0 || !menu.hidden || btn.textContent.indexOf(old) < 0) bad.push("이전 패치 전환 '" + msg.textContent + "'");
      fake.failOnce = true;
      btn.click(); menu.querySelector('[data-patch="' + now + '"]').click();
      await waitFor(function () { return msg.textContent.indexOf("불러오지 못했어요") >= 0; }, 400);
      if (msg.textContent.indexOf("통계를 불러오지 못했어요") < 0) bad.push("실패 안내 '" + msg.textContent + "'");
      fake.delays[P.of(old).path] = 60;
      btn.click(); menu.querySelector('[data-patch="' + old + '"]').click();
      btn.click(); menu.querySelector('[data-patch="' + now + '"]').click();
      await sleep(140);
      if (api.statsPatchNow() !== now || msg.textContent.indexOf("집계된 경기 10판") < 0) bad.push("늦게 도착한 옛 요청이 화면을 덮어씀 '" + msg.textContent + "'");
      fake.delays = {};
      btn.click(); modal.querySelector("h3").click();
      if (!menu.hidden) bad.push("메뉴 바깥을 누르면 메뉴가 닫혀야 함");
      btn.click(); menu.querySelector('[data-patch="' + old + '"]').click();
      document.getElementById("btnStatsClose").click();
      document.getElementById("btnStats").click();
      if (api.statsPatchNow() !== now) bad.push("다시 열면 현재 패치로 돌아와야 함");
      await waitFor(function () { return msg.textContent.indexOf("집계된 경기 10판") >= 0; }, 400);
      api.setDb(null); api.loadStats();
      if (msg.textContent.indexOf("온라인 연결을 준비하지 못해") < 0 || body.innerHTML !== "") bad.push("연결 없음 안내 '" + msg.textContent + "'");
      api.setDb(fake);
      document.getElementById("btnStatsClose").click(); if (!modal.hidden) bad.push("닫기 버튼");
      modal.hidden = false; modal.dispatchEvent(new MouseEvent("click", { bubbles: true })); if (!modal.hidden) bad.push("바깥을 누르면 닫혀야 함");
      document.getElementById("btnMapView").click();
      var grid = document.getElementById("mapViewGrid");
      if (document.getElementById("mapViewModal").hidden || grid.querySelectorAll("figure").length !== api.MAP_IDS.length || grid.innerHTML.indexOf("img/teambattle/maps/snow.webp") < 0) bad.push("맵 보기 창");
      document.getElementById("btnMapViewClose").click();
    });
    ["statsModal", "mapViewModal"].forEach(function (id) { document.getElementById(id).hidden = true; });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "현재 패치 기본·패치 메뉴 전환·실패·늦은 요청 무시·연결 없음·닫기·맵 보기");
  });
  new HookPathTests(api, { run: run }).register();
  new WraithTests(api, { world: world, run: run, FRAME: FRAME, withMe: withMe, meEntry: meEntry, moveKeys: function (on) { api.KEY_ON.right = on; api.KEY_ON.d = on; } }).register();
  new DraggedChainTests(api, { run: run }).register();
  new BannerBearerTests(api, { world: world, run: run, recordRef: recordRef }).register();
  new MarinaTests(api, { world: world, run: run }).register();
  run(MOVE, "벽 너머: 대장장이 착지·기사 방어태세 기절·뇌전사수 과충전은 벽 너머 반경 안 적도 맞히고, 수문장 창벽·자객 회전베기·해골 공격은 벽에 막히는가", function (done) {
    var bad = [], shown = [], q = null, map = null;
    api.MAP_IDS.some(function (m) { api.loadMapData(m); q = singleRowWall(); map = m; return !!q; });
    if (!q) { done("fail", "한 줄짜리 벽을 찾지 못함"); return; }
    var R = api.BODY_R, below = q.y + q.h / 2 + R + 2, above = q.y - q.h / 2 - R - 2;
    function grab(char, prep) {
      var W = world("practice", [{ id: "me", team: "blue", char: char, x: 450, y: 340, gauge: api.GAUGE_MAX }, { id: "dummy", team: "red", char: "guardian", x: 1400, y: 340 }]), E = W.ent("me"), n = W.log.length;
      prep(W, E);
      var hit = W.log.slice(n).filter(function (p) { return p.path === "meleeHits" && p.v.owner === "me" && p.v.arc && p.v.radius && p.v.u; })[0];
      return hit && hit.v;
    }
    var thru = {
      "대장장이 착지": grab("blacksmith", function (W, E) { api.useUlt(E, 0, 200); W.step(api.ULT.bsLeapMaxMs + 200); }),
      "기사 방어태세 기절": grab("knight", function (W, E) { api.useUlt(E, 0); W.step(api.ULT.tkDur + 200); }),
      "뇌전사수 과충전": grab("stormbow", function (W, E) { api.useUlt(E, 0); W.step(100); })
    };
    var walled = {
      "수문장 창벽": grab("guardian", function (W, E) { api.useUlt(E, 0); W.step(100); }),
      "자객 회전베기": { team: "blue", owner: "me", x: 0, y: 0, angle: 0, radius: 120, arc: Math.PI * 2, dmg: 30 },
      "해골 공격": { team: "blue", owner: "me", m: 1, mi: 0, x: 0, y: 0, angle: -Math.PI / 2, radius: 120, arc: Math.PI * 2, dmg: 20 }
    };
    function tryHit(name, d, wantHit) {
      if (!d) { bad.push(name + " 판정 자료를 못 받음"); return; }
      var W = world(map, [{ id: "me", team: "blue", char: "guardian", x: q.x, y: below }, { id: "foe", team: "red", char: "guardian", x: q.x, y: above }]), T = W.ent("foe");
      var dd = Object.assign({}, d, { team: "blue", owner: "me", x: q.x, y: below, createdAt: W.t() });
      if (hyp(T.x - dd.x, T.y - dd.y) > dd.radius) { bad.push(name + " 반경 " + dd.radius + " 이 벽 두께보다 작음"); return; }
      api.onMelee("wall-" + name, dd); W.step(300);
      var hit = T.hp < T.maxHp || T.stunUntil > W.t();
      if (hit !== wantHit) bad.push(name + (wantHit ? " 이 벽 너머 적을 못 맞힘" : " 이 벽 너머 적을 맞힘"));
      if (wantHit && !d.thruWall) bad.push(name + " 에 thruWall 표시 없음");
      shown.push(name + (hit ? " 맞음" : " 막힘"));
    }
    Object.keys(thru).forEach(function (k) { tryHit(k, thru[k], true); });
    Object.keys(walled).forEach(function (k) { tryHit(k, walled[k], false); });
    done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : map + " 맵 한 줄 벽: " + shown.join(" · "));
  });
  new PhantomTests(api, { world: world, run: run, FRAME: FRAME }).register();
  new ShielderTests(api, { world: world, run: run, runAsync: runAsync, FRAME: FRAME }).register();
  new ShieldSweepTests(api, { world: world, run: run }).register();
  new ArcaTests(api, { world: world, run: run, runAsync: runAsync, FRAME: FRAME, OPEN_Y: OPEN_Y, blockedAt: blockedAt, singleRowWall: singleRowWall }).register();
  new HunterTests(api, { world: world, run: run, runAsync: runAsync, FRAME: FRAME, OPEN_Y: OPEN_Y, blockedAt: blockedAt, singleRowWall: singleRowWall }).register();
  new ArrowLookTests(api, { run: run, runAsync: runAsync }).register();
  new GerrardTests(api, { world: world, run: run, FRAME: FRAME, OPEN_Y: OPEN_Y, autoMelee: autoMelee }).register();
  new VictorTests(api, { world: world, run: run, runAsync: runAsync, FRAME: FRAME, OPEN_Y: OPEN_Y, autoMelee: autoMelee, singleRowWall: singleRowWall }).register();
  new JupiterTests(api, { world: world, run: run, runAsync: runAsync, FRAME: FRAME, OPEN_Y: OPEN_Y, autoMelee: autoMelee, singleRowWall: singleRowWall }).register();
  new AresTests(api, { world: world, run: run, runAsync: runAsync, FRAME: FRAME, OPEN_Y: OPEN_Y, autoMelee: autoMelee, singleRowWall: singleRowWall }).register();
  new VegaTests(api, { world: world, run: run, runAsync: runAsync, FRAME: FRAME, OPEN_Y: OPEN_Y, autoMelee: autoMelee, singleRowWall: singleRowWall }).register();
  run(AUTO, "AI 6명 60초 난전 — 강 맵 + 헌터 고정 (시드 2047)", function (done) {
    var r = autoMelee("river", 60, 2047, "hunter"), kinds = Object.keys(r.issues);
    var roster = r.list.map(function (e) { return api.CHARS[e.char].name; }).join("·");
    done(kinds.length ? "fail" : "pass", "출전: " + roster + " / 킬 " + r.kills + ", 궁극기 " + r.ults + "번" +
      (kinds.length ? " / 규칙 위반: " + kinds.map(function (k) { return k + " " + r.issues[k].n + "번 (처음: " + r.issues[k].first + ")"; }).join("; ") : " / 규칙 위반 없음(벽 안·결계 밖 탈출 포함)"));
  });
  run(AUTO, "AI 6명 60초 난전 — 던전 맵 + 아르카 고정 (시드 2046)", function (done) {
    var r = autoMelee("dungeon", 60, 2046, "arca"), kinds = Object.keys(r.issues);
    var roster = r.list.map(function (e) { return api.CHARS[e.char].name; }).join("·");
    done(kinds.length ? "fail" : "pass", "출전: " + roster + " / 킬 " + r.kills + ", 궁극기 " + r.ults + "번" +
      (kinds.length ? " / 규칙 위반: " + kinds.map(function (k) { return k + " " + r.issues[k].n + "번 (처음: " + r.issues[k].first + ")"; }).join("; ") : " / 규칙 위반 없음(벽 안·결계 밖 탈출 포함)"));
  });
  run(AUTO, "AI 6명 60초 난전 — 시험장 맵 + 방패병 고정 (시드 2045)", function (done) {
    var r = autoMelee("testfield", 60, 2045, "shielder"), kinds = Object.keys(r.issues);
    var roster = r.list.map(function (e) { return api.CHARS[e.char].name; }).join("·");
    done(kinds.length ? "fail" : "pass", "출전: " + roster + " / 킬 " + r.kills + ", 궁극기 " + r.ults + "번" +
      (kinds.length ? " / 규칙 위반: " + kinds.map(function (k) { return k + " " + r.issues[k].n + "번 (처음: " + r.issues[k].first + ")"; }).join("; ") : " / 규칙 위반 없음"));
  });
  run(AUTO, "AI 6명 60초 난전 — 강 맵 + 팬텀 고정 (시드 2044)", function (done) {
    var r = autoMelee("river", 60, 2044, "phantom"), kinds = Object.keys(r.issues);
    var roster = r.list.map(function (e) { return api.CHARS[e.char].name; }).join("·");
    done(kinds.length ? "fail" : "pass", "출전: " + roster + " / 킬 " + r.kills + ", 궁극기 " + r.ults + "번" +
      (kinds.length ? " / 규칙 위반: " + kinds.map(function (k) { return k + " " + r.issues[k].n + "번 (처음: " + r.issues[k].first + ")"; }).join("; ") : " / 규칙 위반 없음"));
  });
  run(AUTO, "AI 6명 60초 난전 — 던전 맵 + 마리나 고정 (시드 2043)", function (done) {
    var r = autoMelee("dungeon", 60, 2043, "marina"), kinds = Object.keys(r.issues);
    done(kinds.length ? "fail" : "pass", kinds.length ? kinds.map(function (k) { return k + " " + r.issues[k].n + "번 (처음: " + r.issues[k].first + ")"; }).join(" / ") : "문제 없음");
  });
  run(AUTO, "AI 6명 60초 난전 — 시험장 맵 + 선봉장 고정 (시드 2042)", function (done) {
    var r = autoMelee("testfield", 60, 2042, "bearer"), kinds = Object.keys(r.issues);
    done(kinds.length ? "fail" : "pass", kinds.length ? kinds.join(" / ") : "문제 없음");
  });
  run(AUTO, "AI 6명 60초 난전 — 강 맵 + 사슬 망령 고정 (시드 2041)", function (done) {
    var r = autoMelee("river", 60, 2041, "wraith"), kinds = Object.keys(r.issues);
    var roster = r.list.map(function (e) { return api.CHARS[e.char].name; }).join("·");
    done(kinds.length ? "fail" : "pass", "출전: " + roster + " / 킬 " + r.kills + ", 궁극기 " + r.ults + "번" +
      (kinds.length ? " / 규칙 위반: " + kinds.map(function (k) { return k + " " + r.issues[k].n + "번 (처음: " + r.issues[k].first + ")"; }).join("; ") : " / 규칙 위반 없음"));
  });
  new EngineerDruidTests(api, { world: world, run: run, OPEN_Y: OPEN_Y, FRAME: FRAME }).register();
  new GiantTests(api, { world: world, run: run, OPEN_Y: OPEN_Y, FRAME: FRAME }).register();
  new SkillResetTests(api, { world: world, run: run, OPEN_Y: OPEN_Y, FRAME: FRAME }).register();
  new AstrologerTests(api, { world: world, run: run, OPEN_Y: OPEN_Y, FRAME: FRAME }).register();
  new MinionSkillTests(api, { world: world, run: run, OPEN_Y: OPEN_Y, FRAME: FRAME }).register();
  new RangerGaugeTests(api, { world: world, run: run, OPEN_Y: OPEN_Y }).register();
  new AimGuideReachTests(api, { world: world, run: run, OPEN_Y: OPEN_Y, FRAME: FRAME }).register();
  new AccountStatsTests(api, { run: run, runAsync: runAsync }).register();
  results.pending = Promise.resolve().then(function () { api.finish(api.currentMap()); }).then(drainAsync);
  return results;
  }
}

class ShieldSweepTests {
  static GROUP = "방패병 전체 공격";
  static X = 450;
  static Y = 600;
  static BEHIND = 80;
  static RENEW_MS = 100;
  static MODES = { basic: "기본 공격", skill: "스킬", both: "스킬 + 기본 공격" };
  static REACH = { engineer: 0 };
  static OPEN = {
    "giant:skill": "도약 착지가 방패병 발밑", "giant:both": "도약 착지가 방패병 발밑",
    "blacksmith:skill": "도약 착지가 방패병 발밑", "blacksmith:both": "도약 착지가 방패병 발밑",
    "necro:basic": "해골이 옆·뒤로 돌아감", "necro:skill": "해골이 옆·뒤로 돌아감", "necro:both": "해골이 옆·뒤로 돌아감",
    "arca:skill": "결계 중심이 방패병 발밑", "arca:both": "결계 중심이 방패병 발밑",
    "astrologer:basic": "별이 방패병 발밑에 떨어짐", "astrologer:skill": "블랙홀 중심이 방패병 발밑", "astrologer:both": "별·블랙홀이 방패병 발밑",
    "mage:skill": "메테오가 방패병 발밑", "mage:both": "메테오가 방패병 발밑",
    "shaman:both": "저주 폭발·영역 번개가 대상 자리",
    "duelist:basic": "돌진 찌르기가 방패를 지나 뒤에서 찌름", "duelist:both": "돌진 찌르기가 방패를 지나 뒤에서 찌름",
    "hitman:basic": "돌진이 방패를 지나 뒤에서 벰", "hitman:both": "돌진이 방패를 지나 뒤에서 벰",
    "phantom:both": "잔영섬으로 방패 뒤로 넘어감",
    "jupiter:basic": "번개가 방패 위에서 떨어짐", "jupiter:skill": "번개가 방패 위에서 떨어짐", "jupiter:both": "번개가 방패 위에서 떨어짐"
  };
  static ALLY_ONLY = { "cleric:skill": "요한계시록은 방패병 본인만 막고 아군은 맞음", "cleric:both": "요한계시록은 방패병 본인만 막고 아군은 맞음", "thrower:basic": "독병 웅덩이는 땅에 깔려 뒤 아군만 맞음", "thrower:skill": "독안개는 땅에 깔려 뒤 아군만 맞음", "thrower:both": "독병·독안개는 땅에 깔려 뒤 아군만 맞음", "gerrard:skill": "연막탄은 땅에 떨어져 퍼져 뒤 아군만 맞음", "gerrard:both": "연막탄은 땅에 떨어져 퍼져 뒤 아군만 맞음", "victor:skill": "번개 피해막은 방패병 본인만 막고 뒤 아군은 맞음", "victor:both": "내려찍기·번개는 방패병 본인만 막고 뒤 아군은 맞음", "ares:basic": "3단 공격은 방패병 본인만 막고 뒤 아군은 맞음", "ares:both": "3단 공격은 방패병 본인만 막고 뒤 아군은 맞음" };
  constructor(api, kit) { this.api = api; this.kit = kit; }

  attackers() { var api = this.api; return api.CHAR_LIST.filter(function (c) { return c !== "shielder"; }); }
  gapOf(c) { var range = (this.api.CHARS[c] || {}).range || 150; return Math.max(130, Math.min(300, range * 0.8)); }
  verdict(done, bad, okText) { done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : okText); }
  reachOf(c, gap) { var r = ShieldSweepTests.REACH[c]; return r != null ? r : gap; }

  trial(c, mode, shield, fromBack) {
    var api = this.api, X = ShieldSweepTests.X, Y = ShieldSweepTests.Y, B = ShieldSweepTests.BEHIND, gap = this.gapOf(c), side = fromBack ? -1 : 1;
    var down = Math.PI / 2, sum = { sh: 0, al: 0 };
    api.MATCH.stateByKey = {};
    var W = this.kit.world("practice", [
      { id: "sh", team: "blue", char: "shielder", slot: 1, x: X, y: Y },
      { id: "al", team: "blue", char: "guardian", slot: 2, x: X, y: Y - B },
      { id: "at", team: "red", char: c, slot: 1, x: fromBack ? X + 60 : X, y: Y + gap * side, gauge: api.GAUGE_MAX }
    ]);
    var S = W.ent("sh"), A = W.ent("al"), K = W.ent("at");
    function guard() { S.gauge = api.GAUGE_MAX; api.useUlt(S, down); S.gauge = 0; }
    function hold() {
      sum.sh += S.maxHp - S.hp; sum.al += A.maxHp - A.hp; S.hp = S.maxHp; A.hp = A.maxHp;
      S.x = X; S.y = Y; S.shove = null; A.x = X; A.y = Y - B; A.shove = null;
      if (shield && !S.type.isGuarding(S, W.t() + ShieldSweepTests.RENEW_MS)) guard();
    }
    if (shield) guard();
    S.cdUntil = Infinity;
    if (mode !== "basic") { K.gauge = api.GAUGE_MAX; api.useUlt(K, Math.atan2(S.y - K.y, S.x - K.x), this.reachOf(c, gap)); }
    W.step(mode === "basic" ? 2500 : 4000, null, function (t) {
      hold();
      if (mode !== "skill" && t >= K.cdUntil && K.alive) api.fireBasic(K, Math.atan2(S.y - K.y, S.x - K.x), gap);
      if (mode !== "basic") K.gauge = 0;
    });
    hold();
    return { sh: Math.round(sum.sh), al: Math.round(sum.al), blocked: Math.round(S.blocked || 0) };
  }

  register() {
    var self = this, run = this.kit.run, G = ShieldSweepTests.GROUP;
    run(G, "뒤에서 쓴 요한계시록·해일·독병·독안개는 방패병도 맞는가(앞에서만 막음)", function (done) {
      var bad = [], shown = [];
      [["cleric", "skill"], ["marina", "skill"], ["thrower", "basic"], ["thrower", "skill"]].forEach(function (k) {
        var on = self.trial(k[0], k[1], true, true), name = self.api.CHARS[k[0]].name + " " + ShieldSweepTests.MODES[k[1]];
        if (!on.sh) bad.push(name + " 이 뒤에서 썼는데 방패병이 안 맞음");
        shown.push(name + " " + on.sh);
      });
      self.verdict(done, bad, "방패병 피해 " + shown.join(" · "));
    });
    run(G, "모든 캐릭터의 기본 공격·스킬을 방패 앞에서 써도 방패병과 방패 뒤 아군이 안 맞는가(정해 둔 예외 말고)", function (done) {
      var bad = [], open = [], quiet = [], held = 0;
      self.attackers().forEach(function (c) {
        Object.keys(ShieldSweepTests.MODES).forEach(function (mode) {
          var off = self.trial(c, mode, false), on = self.trial(c, mode, true), name = self.api.CHARS[c].name + " " + ShieldSweepTests.MODES[mode], why = ShieldSweepTests.OPEN[c + ":" + mode];
          if (!off.sh && !off.al) { quiet.push(name); return; }
          if (!on.sh && !on.al) { held++; if (why) bad.push(name + ": 예외 표(" + why + ")에 있는데 이제 막힘"); return; }
          if (why) { open.push(name + " " + on.sh + "/" + on.al); return; }
          var allyOnly = ShieldSweepTests.ALLY_ONLY[c + ":" + mode];
          if (allyOnly && !on.sh) { open.push(name + " 뒤 아군만 " + on.al); return; }
          bad.push(name + ": 방패병 " + on.sh + "·뒤 아군 " + on.al + " 피해(방패 없을 때 " + off.sh + "·" + off.al + ")");
        });
      });
      done(bad.length ? "fail" : "pass", bad.length ? bad.slice(0, 8).join(" / ") : "막음 " + held + "가지, 예외 " + open.length + "가지(" + open.join(", ") + "), 피해 없는 것 " + quiet.length + "가지");
    });
  }
}

class ShielderTests {
  static GROUP = "방패병";
  static X = 450;
  static Y = 600;
  static DOWN = Math.PI / 2;
  constructor(api, kit) { this.api = api; this.kit = kit; }

  scene(list, map) {
    this.api.MATCH.stateByKey = {};
    return this.kit.world(map || "practice", list.map(function (e, i) { return Object.assign({ team: "red", char: "guardian", slot: (i % 3) + 1 }, e); }));
  }
  at(id, dx, dy, more) { return Object.assign({ id: id, x: ShielderTests.X + dx, y: ShielderTests.Y + dy }, more); }
  ally(id, dx, dy, more) { return this.at(id, dx, dy, Object.assign({ team: "blue" }, more)); }
  foe(id, dx, dy, more) { return this.at(id, dx, dy, Object.assign({ team: "red" }, more)); }
  withShield(list, map) { return this.scene([this.ally("sh", 0, 0, { char: "shielder", slot: 1 })].concat(list || []), map); }
  raise(W, ang) { var S = W.ent("sh"); S.gauge = this.api.GAUGE_MAX; this.api.useUlt(S, ang == null ? ShielderTests.DOWN : ang); return S; }
  lost(E) { return E.maxHp - E.hp; }
  angGap(a, b) { var d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return Math.abs(d); }
  toward(A, B) { return Math.atan2(B.y - A.y, B.x - A.x); }
  strike(W, key, d) { this.api.onMelee(key, Object.assign({ createdAt: W.t() }, d)); W.step(200); }
  verdict(done, bad, okText) { done(bad.length ? "fail" : "pass", bad.length ? bad.slice(0, 6).join(" / ") : okText); }
  putBack(E, dx, dy) { E.x = ShielderTests.X + dx; E.y = ShielderTests.Y + dy; E.shove = null; }
  jumpMs() { var u = this.api.ULT; return u.sgJumpMaxMs + 60; }

  register() {
    this.registerShots();
    this.registerMelee();
    this.registerArea();
    this.registerCast();
    this.registerPush();
    this.registerPassive();
    this.registerJump();
    this.registerLook();
    this.registerCard();
  }

  registerShots() {
    var self = this, api = this.api, run = this.kit.run, G = ShielderTests.GROUP;
    run(G, "투사체: 앞에서 오는 화살·관통 검기가 방패에서 사라져 방패병과 방패 뒤 아군이 안 맞고, 막은 피해가 쌓이고 \"막음\" 숫자가 뜨는가", function (done) {
      var bad = [], W = self.withShield([self.ally("al", 0, -80), self.foe("rg", 0, 350, { char: "ranger" })]), S = self.raise(W), A = W.ent("al");
      api.fireBasic(W.ent("rg"), -Math.PI / 2); self.cutCount = 0;
      var popSum = 0;
      W.step(1500, null, function () {
        self.cutCount = Math.max(self.cutCount, Object.keys(api.MATCH.remoteShots).filter(function (k) { return api.MATCH.remoteShots[k].shieldCut; }).length);
        var seen = 0; (api.MATCH.fx || []).forEach(function (f) { var m = f.k === "txt" && /^막음 (\d+)$/.exec(f.s); if (m) seen += +m[1]; }); popSum = Math.max(popSum, seen);
      });
      var cut = self.cutCount;
      if (popSum !== api.CHARS.ranger.dmg * api.CHARS.ranger.shots) bad.push("막음 글자 합 " + popSum);
      if (cut !== api.CHARS.ranger.shots) bad.push("멈춘 화살 " + cut);
      if (self.lost(A) || self.lost(S)) bad.push("화살이 맞음 아군 " + self.lost(A) + "·방패병 " + self.lost(S));
      if (S.blocked !== api.CHARS.ranger.dmg * api.CHARS.ranger.shots) bad.push("막은 피해 " + S.blocked);
      var W2 = self.withShield([self.ally("al", 0, -80), self.foe("ph", 0, 300, { char: "phantom" })]), S2 = self.raise(W2), A2 = W2.ent("al");
      api.fireBasic(W2.ent("ph"), -Math.PI / 2); W2.step(1500);
      if (self.lost(A2) || self.lost(S2)) bad.push("관통 검기가 맞음 아군 " + self.lost(A2) + "·방패병 " + self.lost(S2));
      self.verdict(done, bad, "화살 " + cut + "발 멈춤, 막은 피해 " + S.blocked + "·글자 \"막음\" 합 " + popSum + ", 관통 검기도 멈춤");
    });
    run(G, "투사체: 옆·뒤에서 오면 맞고, 방패 폭 안인 앞 50° 는 막고 방패 끝 밖인 70° 는 맞는가", function (done) {
      var bad = [], shown = [];
      var deg = Math.PI / 180, D = ShielderTests.DOWN;
      [[0, "오른쪽", true], [-D, "뒤", true], [D + 50 * deg, "앞 50°", false], [D + 70 * deg, "앞 70°", true], [D - 50 * deg, "앞 -50°", false]].forEach(function (c) {
        var ang = c[0];
        var x = Math.cos(ang) * 250, y = Math.sin(ang) * 250;
        var W = self.withShield([self.foe("rg", x, y, { char: "ranger" })]), S = self.raise(W), R = W.ent("rg");
        api.fireBasic(R, self.toward(R, S)); W.step(1500);
        var hit = self.lost(S) > 0;
        if (hit !== c[2]) bad.push(c[1] + (c[2] ? " 이 안 맞음" : " 이 맞음"));
        shown.push(c[1] + (hit ? " 맞음" : " 막음"));
      });
      self.verdict(done, bad, shown.join(" · "));
    });
    run(G, "방패와 몸 사이까지 들어온 적의 투사체: 방패 뒤 아군으로 쏘면 바로 사라지고, 방패 바깥 앞쪽 아군으로 쏘면 맞는가", function (done) {
      var bad = [], W = self.withShield([self.ally("al", 0, -80), self.foe("rg", 40, 55, { char: "ranger" })]), S = self.raise(W), R = W.ent("rg"), A = W.ent("al");
      self.putBack(R, 40, 55);
      api.fireBasic(R, self.toward(R, A)); W.step(1500);
      if (self.lost(A) || self.lost(S)) bad.push("방패 안쪽에서 쏜 화살이 맞음 " + self.lost(A) + "·" + self.lost(S));
      var W2 = self.withShield([self.ally("fr", 0, 320), self.foe("rg", 0, 55, { char: "ranger" })]), S2 = self.raise(W2), R2 = W2.ent("rg"), F = W2.ent("fr");
      self.putBack(R2, 0, 55);
      api.fireBasic(R2, self.toward(R2, F)); W2.step(1500);
      if (!self.lost(F)) bad.push("방패 바깥 앞쪽 아군이 안 맞음");
      self.verdict(done, bad, "뒤 아군 보호, 바깥 앞쪽 아군 " + self.lost(F) + " 피해");
    });
    run(G, "아군 공격은 방패를 통과: 방패 뒤 아군 화살이 앞의 적을 맞히는가", function (done) {
      var bad = [], W = self.withShield([self.ally("ar", 0, -150, { char: "ranger" }), self.foe("fo", 0, 250)]), S = self.raise(W);
      api.fireBasic(W.ent("ar"), Math.PI / 2); W.step(1500);
      if (!self.lost(W.ent("fo"))) bad.push("아군 화살이 막힘 (화살 " + W.log.filter(function (p) { return p.path === "shots"; }).length + "번, 적 위치 " + Math.round(W.ent("fo").x) + "," + Math.round(W.ent("fo").y) + ")");
      if (S.blocked) bad.push("아군 공격이 막은 피해에 쌓임");
      self.verdict(done, bad, "적 피해 " + self.lost(W.ent("fo")));
    });
  }

  registerMelee() {
    var self = this, api = this.api, run = this.kit.run, G = ShielderTests.GROUP, X = ShielderTests.X, Y = ShielderTests.Y;
    run(G, "근접: 앞에서 친 띠·부채꼴·찌르기는 방패병과 방패 뒤 아군 모두 막고, 막은 피해·불꽃이 생기는가", function (done) {
      var bad = [], W = self.withShield([self.ally("al", 0, -80), self.foe("fo", 0, 180)]), S = self.raise(W), A = W.ent("al"), fx0 = api.MATCH.fx.length;
      self.strike(W, "sh-line", { team: "red", owner: "fo", x: X, y: Y + 180, angle: -Math.PI / 2, len: 320, width: 100, radius: 320, dmg: 30 });
      if (self.lost(S) || self.lost(A)) bad.push("띠가 맞음 " + self.lost(S) + "·" + self.lost(A));
      if (S.blocked !== 60) bad.push("띠 막은 피해 " + S.blocked);
      if (!api.MATCH.fx.slice(fx0).some(function (f) { return f.k === "spark" && f.c === "#CFEBFF"; })) bad.push("막을 때 불꽃 없음");
      self.strike(W, "sh-arc", { team: "red", owner: "fo", x: X, y: Y + 130, angle: -Math.PI / 2, radius: 160, arc: 1.2, dmg: 30 });
      if (self.lost(S)) bad.push("부채꼴이 방패병을 맞힘");
      self.strike(W, "sh-stab", { team: "red", owner: "fo", x: X, y: Y + 150, angle: -Math.PI / 2, radius: 300, stab: 1, tgt: "al", dmg: 30 });
      if (self.lost(A)) bad.push("찌르기가 뒤 아군을 맞힘");
      self.verdict(done, bad, "띠·부채꼴·찌르기 막음, 막은 피해 " + S.blocked);
    });
    run(G, "방패와 몸 사이까지 들어온 적의 근접: 방패병·뒤 아군은 막고, 같은 적이 방패 바깥 앞쪽 아군을 치면 맞는가", function (done) {
      var bad = [], W = self.withShield([self.ally("al", 0, -80), self.ally("fr", 0, 260), self.foe("fo", 0, 55)]), S = self.raise(W);
      self.strike(W, "in-back", { team: "red", owner: "fo", x: X, y: Y + 55, angle: -Math.PI / 2, len: 220, width: 90, radius: 220, dmg: 30 });
      self.strike(W, "in-arc", { team: "red", owner: "fo", x: X, y: Y + 55, angle: -Math.PI / 2, radius: 120, arc: 1.5, dmg: 30 });
      if (self.lost(S) || self.lost(W.ent("al"))) bad.push("안쪽 적에게 맞음 방패병 " + self.lost(S) + "·뒤 아군 " + self.lost(W.ent("al")));
      self.strike(W, "in-front", { team: "red", owner: "fo", x: X, y: Y + 55, angle: Math.PI / 2, len: 220, width: 90, radius: 220, dmg: 30 });
      if (self.lost(W.ent("fr")) !== 30) bad.push("바깥 앞쪽 아군 피해 " + self.lost(W.ent("fr")));
      self.verdict(done, bad, "방패병·뒤 아군 막음, 바깥 앞쪽 아군 30");
    });
    run(G, "막힌 공격은 기절·둔화·넉백이 없고, 방패가 없을 때는 그대로 걸리는가", function (done) {
      var bad = [], hit = { team: "red", owner: "fo", x: ShielderTests.X, y: ShielderTests.Y + 100, angle: -Math.PI / 2, radius: 160, arc: Math.PI * 2, dmg: 20, u: 1, slam: 1, kb: api.ULT.gdKb, fx: { slowMs: 600, slowMul: 0.7 } };
      var W = self.withShield([self.foe("fo", 0, 100)]), S = self.raise(W);
      self.strike(W, "cc-on", hit);
      if (S.shove || S.slowUntil > W.t() || self.lost(S)) bad.push("방패 중 넉백·둔화·피해가 걸림");
      self.strike(W, "cc-stun", { team: "red", owner: "fo", x: ShielderTests.X, y: ShielderTests.Y + 100, angle: 0, radius: 140, arc: Math.PI * 2, dmg: 0, u: 1, slam: 1, thruWall: 1, fx: { stunMs: 900 } });
      if (S.stunUntil > W.t()) bad.push("방패 중 앞쪽 기절이 걸림");
      var W2 = self.withShield([self.foe("fo", 0, 100)]), S2 = W2.ent("sh");
      self.strike(W2, "cc-off", hit);
      if (!S2.shove || !(S2.slowUntil > W2.t()) || !self.lost(S2)) bad.push("방패 없을 때 넉백·둔화·피해가 안 걸림");
      var W3 = self.withShield([self.foe("fo", 0, -100)]), S3 = self.raise(W3);
      self.strike(W3, "cc-back", { team: "red", owner: "fo", x: ShielderTests.X, y: ShielderTests.Y - 100, angle: 0, radius: 140, arc: Math.PI * 2, dmg: 0, u: 1, slam: 1, thruWall: 1, fx: { stunMs: 900 } });
      if (!(S3.stunUntil > W3.t())) bad.push("뒤에서 온 기절이 안 걸림");
      self.verdict(done, bad, "앞쪽 넉백·둔화·기절 막음, 뒤·방패 없음은 걸림");
    });
    run(G, "해골 병사 공격도 막고 막은 피해에 쌓이며, 마리나 물줄기처럼 대상을 고르는 공격도 막고, 공학자 곡사 포탄은 메테오처럼 뒤 아군을 맞히는가", function (done) {
      var bad = [], W = self.withShield([self.ally("al", 0, -80), self.foe("nc", 300, 400, { char: "necro", gauge: api.GAUGE_MAX })]), S = self.raise(W), N = W.ent("nc");
      api.useUlt(N, -Math.PI / 2); W.step(api.ULT.smRiseMs + 100);
      N.minions.forEach(function (m, i) { m.x = ShielderTests.X - 20 + i * 20; m.y = ShielderTests.Y + 70; m.cdUntil = 0; });
      var before = S.blocked || 0;
      W.step(1500, null, function () { N.minions.forEach(function (m, i) { m.x = ShielderTests.X - 20 + i * 20; m.y = ShielderTests.Y + 70; }); });
      if (self.lost(S)) bad.push("해골 공격이 맞음 " + self.lost(S));
      if (!(S.blocked > before)) bad.push("해골 공격이 막은 피해에 안 쌓임");
      var W2 = self.withShield([self.ally("al", 0, -80), self.foe("mr", 60, 300, { char: "marina" })]), S2 = self.raise(W2), A2 = W2.ent("al");
      W2.room.ref.child("effects").push({ type: "marina", step: 1, team: "red", owner: "mr", tgt: "al", kind: "hit", createdAt: W2.t() });
      W2.step(1200);
      if (self.lost(A2)) bad.push("물줄기가 뒤 아군을 맞힘 " + self.lost(A2));
      var W3 = self.withShield([self.ally("al", 0, -80), self.foe("en", 0, 380, { char: "engineer" })]), S3 = self.raise(W3), A3 = W3.ent("al");
      W3.room.ref.child("effects").push({ type: "tshot", team: "red", owner: "en", x: ShielderTests.X, y: ShielderTests.Y + 380, mx: ShielderTests.X, my: ShielderTests.Y + 360, tx: A3.x, ty: A3.y, fly: api.ULT.trFlyMs, tgt: "al", r: api.ULT.trBlastR, dmg: api.ULT.trDmg, createdAt: W3.t() });
      W3.step(api.ULT.trFlyMs + 200);
      if (self.lost(A3) !== api.ULT.trDmg) bad.push("곡사 포탄이 뒤 아군에게 " + self.lost(A3) + " (기대 " + api.ULT.trDmg + ")");
      self.verdict(done, bad, "해골 공격 막은 피해 " + (S.blocked - before) + ", 물줄기 막음, 곡사 포탄은 뒤 아군 " + self.lost(A3));
    });
  }

  registerArea() {
    var self = this, api = this.api, run = this.kit.run, G = ShielderTests.GROUP;
    run(G, "광역: 앞쪽 메테오는 방패병 본인만 막고(뒤 아군은 맞음), 발밑에 떨어진 메테오는 못 막는가", function (done) {
      var bad = [], W = self.withShield([self.ally("al", 0, -80), self.foe("mg", 0, 400, { char: "mage", gauge: api.GAUGE_MAX })]), S = self.raise(W), A = W.ent("al");
      api.useUlt(W.ent("mg"), -Math.PI / 2, 280); W.step(api.ULT.mbDelay + 300);
      if (self.lost(S) || S.stunUntil > W.t() - 200) bad.push("앞쪽 메테오가 방패병을 맞힘 " + self.lost(S));
      if (!self.lost(A)) bad.push("뒤 아군은 메테오를 맞아야 함");
      if (!(S.blocked > 0)) bad.push("메테오 막은 피해 없음");
      var W2 = self.withShield([self.foe("mg", 0, 400, { char: "mage", gauge: api.GAUGE_MAX })]), S2 = self.raise(W2);
      api.useUlt(W2.ent("mg"), -Math.PI / 2, 400); W2.step(api.ULT.mbDelay + 300);
      if (!self.lost(S2)) bad.push("발밑 메테오를 막음");
      self.verdict(done, bad, "앞쪽 막음(뒤 아군 " + self.lost(A) + "), 발밑 " + self.lost(S2) + " 피해");
    });
    run(G, "해일 그림: 적 방패 폭 안의 칸은 방패 앞에서 멈추고, 방패 밖 칸과 같은 팀 방패 앞 칸은 끝까지 가는가", function (done) {
      var bad = [], shown = [], stop = api.TSUNAMI_SHIELD_STOP, wallAt = api.ULT.sgAhead, half = api.ULT.sgWidth / 2, up = -Math.PI / 2, dist = 400;
      function sweep(waveTeam) {
        var W = self.withShield([]), S = self.raise(W), x = ShielderTests.X, y = ShielderTests.Y + dist;
        var item = { d: { team: waveTeam, x: x, y: y, angle: up, lanes: api.TSUNAMI_LANES.plan(x, y, up), createdAt: W.t() } }, lanes = null;
        W.step(api.CHAR_TYPES.of("marina").constructor.WAVE.travel + 100, null, function () { lanes = stop.lanesOf(item, W.t()); });
        return { planned: item.d.lanes, lanes: lanes || stop.lanesOf(item, W.t()), guarding: api.CHAR_TYPES.of("shielder").isGuarding(S, W.t()) };
      }
      var foe = sweep("red"), want = dist - wallAt;
      foe.planned.forEach(function (len, i) {
        var off = Math.abs(api.TSUNAMI_LANES.constructor.laneOffset(i)), got = foe.lanes[i];
        if (len < want + 20) { bad.push(i + "번 칸이 벽에 막혀 검사 불가(" + len + ")"); return; }
        if (off <= half && Math.abs(got - want) > 25) bad.push(i + "번 칸(옆 " + off + ") 멈춘 길이 " + got + " / 방패까지 " + want);
        if (off > half && got !== len) bad.push(i + "번 칸(방패 밖) 이 잘림 " + got);
        shown.push(got);
      });
      var mine = sweep("blue");
      if (JSON.stringify(mine.lanes) !== JSON.stringify(mine.planned)) bad.push("같은 팀 방패에 잘림 " + mine.lanes.join(","));
      self.verdict(done, bad, "적 방패 앞 칸 길이 " + shown.join(",") + "(방패까지 " + want + "), 같은 팀 방패는 그대로");
    });
  }

  registerCast() {
    var self = this, api = this.api, run = this.kit.run, G = ShielderTests.GROUP, U = api.ULT;
    run(G, "시전: 자동 조준은 가장 가까운 적 방향, 방패 중에도 이동 속도 그대로, " + api.secs(U.sgDur) + " 뒤 사라지고 게이지는 그동안 안 차는가", function (done) {
      var bad = [], W = self.withShield([self.foe("near", 200, 120), self.foe("far", -300, 300)]), S = W.ent("sh"), base = api.speedOf(S);
      S.gauge = api.GAUGE_MAX;
      var aim = api.AUTO_AIM.angle(S), want = self.toward(S, W.ent("near"));
      api.useUlt(S, aim);
      if (self.angGap(S.guardAng, want) > api.AUTO_AIM_ERR + 0.03) bad.push("방패 방향 " + S.guardAng.toFixed(2) + " / 가까운 적 " + want.toFixed(2));
      if (Math.abs(api.speedOf(S) - base) > 0.01) bad.push("방패 중 속도 " + api.speedOf(S) + " / " + base);
      S.angle = 0; W.step(100);
      if (self.angGap(S.angle, S.guardAng) > 1e-6) bad.push("방패 중 몸 방향이 고정되지 않음");
      W.step(U.sgDur / 2);
      var mid = S.gauge;
      api.damage(W.ent("near"), 30, "sh", true, null);
      if (S.gauge > mid) bad.push("방패 중 게이지가 참");
      W.step(U.sgDur / 2 + 50);
      if (api.CHAR_TYPES.of("shielder").isGuarding(S, W.t())) bad.push(api.secs(U.sgDur) + " 뒤에도 방패가 남음");
      if (Math.abs(api.speedOf(S) - base) > 0.01) bad.push("끝난 뒤 속도 " + api.speedOf(S));
      self.verdict(done, bad, "방향 차 " + self.angGap(S.guardAng, want).toFixed(3) + ", 이동 속도 그대로, " + api.secs(U.sgDur) + " 뒤 꺼짐");
    });
  }

  registerPush() {
    var self = this, api = this.api, run = this.kit.run, G = ShielderTests.GROUP, U = api.ULT;
    run(G, "세울 때 밀어내기: 앞쪽 길이 " + U.sgPushLen + " 안의 적만 시전 방향으로 " + U.sgPush + " 밀리고, 그 밖·옆·뒤의 적과 아군은 그대로인가", function (done) {
      var bad = [], W = self.withShield([self.foe("in", 0, 120), self.foe("near", 30, 60), self.foe("far", 0, 260), self.foe("side", 200, 80), self.foe("back", 0, -100), self.ally("al", -60, 120)]), start = {};
      ["in", "near", "far", "side", "back", "al"].forEach(function (id) { var E = W.ent(id); start[id] = { x: E.x, y: E.y }; });
      var S = self.raise(W), n = W.log.length;
      W.step(api.ULT.gdKbMs + 200);
      var moved = function (id) { var E = W.ent(id); return { dx: E.x - start[id].x, dy: E.y - start[id].y }; };
      ["in", "near"].forEach(function (id) { var m = moved(id); if (Math.abs(m.dy - U.sgPush) > 6 || Math.abs(m.dx) > 6) bad.push(id + " 밀린 거리 " + m.dx.toFixed(0) + "," + m.dy.toFixed(0)); });
      ["far", "side", "back", "al"].forEach(function (id) { var m = moved(id); if (Math.hypot(m.dx, m.dy) > 1) bad.push(id + " 가 움직임 " + m.dx.toFixed(0) + "," + m.dy.toFixed(0)); });
      ["in", "near"].forEach(function (id) { if (self.lost(W.ent(id)) !== U.sgPushDmg) bad.push(id + " 피해 " + self.lost(W.ent(id))); });
      ["far", "side", "back", "al"].forEach(function (id) { if (self.lost(W.ent(id))) bad.push(id + " 가 피해를 입음"); });
      var push = W.log.filter(function (p) { return p.path === "meleeHits" && p.v.owner === "sh" && p.v.guardPush; });
      if (push.length !== 1) bad.push("밀어내기 신호 " + push.length + "번");
      self.verdict(done, bad, "앞 120·60 의 적 " + U.sgPush + " 밀림·" + U.sgPushDmg + " 피해, 밖·옆·뒤·아군 그대로");
    });
  }

  registerPassive() {
    var self = this, api = this.api, run = this.kit.run, G = ShielderTests.GROUP, C = api.CHARS.shielder;
    run(G, "패시브: 받는 피해가 " + Math.round(C.takenCut * 100) + "% 줄어드는가(방패 밖에서 맞은 공격)", function (done) {
      var bad = [], W = self.withShield([]), S = W.ent("sh");
      api.damage(S, 40, "x", true, null);
      var lost = self.lost(S), want = Math.round(40 * (1 - C.takenCut));
      if (lost !== want) bad.push("40 피해에 " + lost + " 깎임(기대 " + want + ")");
      self.verdict(done, bad, "40 피해 → " + lost);
    });
  }

  registerJump() {
    var self = this, api = this.api, run = this.kit.run, G = ShielderTests.GROUP, U = api.ULT, C = api.CHARS.shielder;
    run(G, "점프: 기본 공격 버튼이 " + U.sgJumpR + " 안 가장 가까운 아군에게 점프하고, 대기 " + api.secs(C.guardJumpCd) + "로 여러 번, 점프 중에도 방패가 유지되는가", function (done) {
      var bad = [], W = self.withShield([self.ally("a1", 200, 0), self.ally("a2", -300, 0), self.foe("fo", 0, 450)]), S = self.raise(W), A1 = W.ent("a1"), n = W.log.length;
      api.fireBasic(S, 0);
      if (!S.leap || Math.hypot(S.leap.tx - A1.x, S.leap.ty - A1.y) > api.BODY_R * 2 + U.sgLandGap + 1) bad.push("가까운 아군 쪽으로 안 뜀");
      if (W.log.slice(n).some(function (p) { return p.path === "meleeHits"; })) bad.push("점프 대신 밀치기가 나감");
      var cd = S.cdUntil - W.t();
      if (Math.abs(cd - C.guardJumpCd) > 1) bad.push("대기 " + cd);
      W.step(U.sgJumpMinMs);
      if (!api.CHAR_TYPES.of("shielder").isGuarding(S, W.t())) bad.push("점프 중 방패가 꺼짐");
      W.step(self.jumpMs());
      var gap = Math.hypot(S.x - A1.x, S.y - A1.y);
      if (gap > api.BODY_R * 2 + U.sgLandGap + 2 || gap < api.BODY_R * 2 - 1) bad.push("착지 거리 " + gap.toFixed(1));
      A1.y = S.y + 450; api.resolve(A1); W.ent("a2").x = S.x - 100; W.ent("a2").y = S.y + 250; api.resolve(W.ent("a2"));
      api.fireBasic(S, 0);
      if (S.leap) bad.push("대기 중에도 뜀");
      W.step(C.guardJumpCd - self.jumpMs() + 20);
      api.fireBasic(S, 0);
      if (!S.leap) bad.push("대기가 끝난 뒤 두 번째 점프가 안 됨");
      W.step(self.jumpMs());
      if (Math.hypot(S.x - W.ent("a2").x, S.y - W.ent("a2").y) > api.BODY_R * 2 + U.sgLandGap + 2) bad.push("두 번째 점프가 a2 옆이 아님");
      self.verdict(done, bad, "대기 " + api.secs(cd) + ", 두 번 점프, 착지 간격 " + gap.toFixed(1));
    });
    run(G, "점프: " + U.sgJumpR + " 밖 아군·해골 병사는 대상이 아니고, 아군이 없으면 대기 시간을 쓰지 않으며, 방패가 없으면 밀치기", function (done) {
      var bad = [], W = self.withShield([self.ally("far", 300, 300), self.ally("nc", -300, 300, { char: "necro", gauge: api.GAUGE_MAX }), self.foe("fo", 0, 450)]), S = self.raise(W), N = W.ent("nc");
      api.useUlt(N, 0); W.step(api.ULT.smRiseMs + 100);
      N.minions.forEach(function (m, i) { m.x = ShielderTests.X + 60 + i * 30; m.y = ShielderTests.Y - 60; m.cdUntil = Infinity; });
      var cd0 = S.cdUntil, n = W.log.length;
      api.fireBasic(S, 0);
      if (S.leap) bad.push("400 밖 아군이나 해골에게 뜀");
      if (S.cdUntil !== cd0) bad.push("아군이 없는데 대기 시간을 씀");
      if (W.log.slice(n).some(function (p) { return p.path === "meleeHits"; })) bad.push("방패 중 밀치기가 나감");
      var W2 = self.withShield([self.foe("fo", 0, 150)]), S2 = W2.ent("sh"), n2 = W2.log.length;
      api.fireBasic(S2, ShielderTests.DOWN); W2.step(200);
      var bash = W2.log.slice(n2).filter(function (p) { return p.path === "meleeHits" && p.v.owner === "sh"; })[0];
      if (!bash || bash.v.width !== C.width || bash.v.len !== C.range) bad.push("밀치기 띠 " + (bash && bash.v.len + "·" + bash.v.width));
      if (self.lost(W2.ent("fo")) !== C.dmg) bad.push("밀치기 피해 " + self.lost(W2.ent("fo")));
      self.verdict(done, bad, "대상 없음 → 점프·대기 없음, 밀치기 " + C.range + "·" + C.width + " 띠 " + C.dmg);
    });
  }

  registerLook() {
    var self = this, api = this.api, runAsync = this.kit.runAsync, G = ShielderTests.GROUP;
    runAsync(G, "모습: 양손에 방패, 방패 중에는 팔은 방패 자세·다리는 걸으면 걷기 / 서면 방패 자세, 방패가 끝나면 다리 겹침이 사라지는가", async function (done) {
      var probe = self.withShield([]).ent("sh");
      for (var wait = 0; wait < 40 && !api.FIGHTER_VIEW.makeVis(probe, new api.THREE.Group()).kit; wait++) await new Promise(function (r) { setTimeout(r, 100); });
      var bad = [], M = api.CHAR_TYPES.of("shielder").constructor.MODEL, W = self.withShield([self.foe("fo", 0, 400)]), S = W.ent("sh");
      if (M.right !== M.left || !/shield/.test(M.right)) bad.push("양손 방패가 아님 " + M.right + "·" + M.left);
      var v = api.FIGHTER_VIEW.makeVis(S, new api.THREE.Group());
      if (!v.kit) { done("info", "모델을 4초 안에 못 읽어 모션 확인을 건너뜀"); return; }
      var clips = v.clips, upper = clips.Shield_GuardUpper, legs = clips.Shield_WalkLegs;
      var legBone = function (tr) { return /^(root|hips|upperleg|lowerleg|foot|toes)/.test(tr.name); };
      if (!upper || upper.tracks.some(legBone) || !legs || !legs.tracks.every(legBone)) bad.push("팔·다리 나눈 클립이 이상함");
      var frame = function (n, move) { for (var i = 0; i < n; i++) { if (move) { S.x += 1; S.mv = true; } else S.mv = false; W.frame(16); api.FIGHTER_MOTION.animate(v, S, W.t(), 0.016, false); } };
      self.raise(W);
      frame(30, true);
      if (v.curName !== "Shield_GuardUpper" || v.legsKind !== "walk") bad.push("이동 중 " + v.curName + "·" + v.legsKind);
      frame(30, false);
      if (v.curName !== "Shield_GuardUpper" || v.legsKind !== "stand") bad.push("멈춤 " + v.curName + "·" + v.legsKind);
      W.step(api.ULT.sgDur); frame(10, true);
      if (v.legsKind !== null || v.curName === "Shield_GuardUpper") bad.push("방패 끝난 뒤 " + v.curName + "·" + v.legsKind);
      self.verdict(done, bad, "양손 " + M.right + ", 이동 걷기·멈춤 방패 자세, 끝나면 원래대로");
    });
  }

  registerCard() {
    var self = this, api = this.api, run = this.kit.run, G = ShielderTests.GROUP, U = api.ULT, C = api.CHARS.shielder;
    run(G, "카드: 능력치와 스킬 설명 숫자가 수치 표에서 나오는가", function (done) {
      var bad = [], text = api.ultDesc("shielder"), basic = api.basicDesc("shielder");
      [api.secs(U.sgDur) + "간", String(U.sgPush) + " 밀어", U.sgPushDmg + "의 피해", "가장 가까운 아군"].forEach(function (k) { if (text.indexOf(k) < 0) bad.push("스킬 설명에 " + k + " 없음"); });
      [String(C.range), String(C.width), String(C.dmg)].forEach(function (k) { if (basic.indexOf(k) < 0) bad.push("기본 공격 설명에 " + k + " 없음"); });
      if (C.hp !== 460 || C.dmg !== 24 || C.range !== 150 || C.width !== 200 || Math.abs(api.secs(C.cd).replace("초", "") - 1.6) > 1e-9) bad.push("능력치 " + C.hp + "·" + C.dmg + "·" + C.range + "·" + api.secs(C.cd));
      var pas = api.passiveDesc("shielder");
      if (pas.indexOf(Math.round(C.takenCut * 100) + "% 감소") < 0) bad.push("패시브 설명 " + pas);
      if (/\.$/.test(text)) bad.push("설명 끝에 마침표");
      self.verdict(done, bad, text + " / " + pas);
    });
  }
}

class PhantomTests {
  static GROUP = "팬텀";
  static X = 450;
  static Y = 340;
  constructor(api, kit) { this.api = api; this.kit = kit; }

  scene(list, map) {
    this.api.MATCH.stateByKey = {};
    return this.kit.world(map || "practice", list.map(function (e, i) { return Object.assign({ team: "red", char: "guardian", slot: (i % 3) + 1 }, e); }));
  }
  solo(foes, map) {
    var X = PhantomTests.X, Y = PhantomTests.Y;
    return this.scene([{ id: "ph", team: "blue", char: "phantom", x: X, y: Y, slot: 1 }].concat(foes || []), map);
  }
  lost(E) { return E.maxHp - E.hp; }
  pushes(W, path, from) { return W.log.slice(from || 0).filter(function (p) { return p.path === path; }); }
  sweeps(W, from) { return this.pushes(W, "meleeHits", from).filter(function (p) { return p.v.ph; }); }
  castAt(W, P, ang) { P.gauge = this.api.GAUGE_MAX; this.api.useUlt(P, ang); }
  untilArrived(W, P) { for (var ms = 0; ms < 3000 && P.phantom && P.phantom.stage !== "free"; ms += this.kit.FRAME) W.frame(this.kit.FRAME); }
  canStand(x, y) {
    var R = this.api.BODY_R - 0.01, B = this.api.BOUND, o = this.api.obstacles();
    if (!isFinite(x) || !isFinite(y) || x < B.l + R || x > B.r - R || y < B.t + R || y > B.b - R) return false;
    return o.walls.concat(o.water).every(function (q) {
      return Math.hypot(x - Math.max(q.x - q.w / 2, Math.min(x, q.x + q.w / 2)), y - Math.max(q.y - q.h / 2, Math.min(y, q.y + q.h / 2))) >= R;
    });
  }
  verdict(done, bad, okText) { done(bad.length ? "fail" : "pass", bad.length ? bad.slice(0, 6).join(" / ") : okText); }
  waveDamageAt(gap) { var C = this.api.CHARS.phantom, bands = (C.dmg - C.farDmg) / C.dmgStep;
    if (gap <= C.fullDmgReach) return C.dmg;
    return C.dmg - C.dmgStep * Math.min(bands, 1 + Math.floor(Math.min(1, (gap - C.fullDmgReach) / (C.range - C.fullDmgReach)) * bands));
  }
  waveDamage(P, T) { return this.waveDamageAt(Math.max(0, Math.hypot(T.x - Math.round(P.x), T.y - Math.round(P.y)) - T.hitR)); }
  wallHugSpot() {
    var api = this.api, C = api.CHARS.phantom, B = api.BOUND, R = api.BODY_R, dirs = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    for (var y = B.t + R + 2; y < B.b - R; y += 10) for (var x = B.l + R + 2; x < B.r - R; x += 10) {
      if (!this.canStand(x, y)) continue;
      for (var i = 0; i < dirs.length; i++) {
        var dx = Math.round(Math.cos(dirs[i])), dy = Math.round(Math.sin(dirs[i])), sx = x + dx * 20, sy = y + dy * 20;
        if (api.rayCast(sx, sy, dx, dy, C.range, C.pr) > 60 || api.rayCast(sx, sy, dx, dy, C.range, C.wallR) < C.range) continue;
        var side = Math.min(api.rayCast(x, y, -dy, dx, 200, 0), api.rayCast(x, y, dy, -dx, 200, 0));
        return { x: x, y: y, ang: dirs[i], side: side };
      }
    }
    return null;
  }

  register() {
    this.registerBasic();
    this.registerPassive();
    this.registerSweep();
    this.registerReturn();
    this.registerCard();
  }

  registerBasic() {
    var self = this, api = this.api, run = this.kit.run, G = PhantomTests.GROUP, C = api.CHARS.phantom, X = PhantomTests.X, Y = PhantomTests.Y;
    run(G, "기본 공격: 근접 없이 항상 검기이고, 피해는 거리에 따라 " + C.dmg + "에서 " + C.farDmg + "까지 " + C.dmgStep + " 단위로 줄며, 은신 적·해골 병사도 맞는가", function (done) {
      var bad = [], shown = [];
      [60, 120, 160, 230, 290, 360, 440].forEach(function (d) {
        var W = self.solo([{ id: "foe", x: X, y: Y + d }]), P = W.ent("ph"), T = W.ent("foe"), n = W.log.length, want = self.waveDamage(P, T);
        api.fireBasic(P, Math.PI / 2);
        if (self.pushes(W, "meleeHits", n).length || self.pushes(W, "shots", n).length !== 1) bad.push(d + " 에서 검기가 아님");
        W.step(2000);
        if (self.lost(T) !== want) bad.push(d + " 피해 " + self.lost(T) + " (기대 " + want + ")");
        shown.push(d + "→" + self.lost(T));
      });
      var seen = {}; for (var g = 0; g <= C.range; g += 5) seen[self.waveDamageAt(g)] = 1;
      var levels = Object.keys(seen).map(Number).sort(function (a, b) { return b - a; }), wantLevels = [];
      for (var v = C.dmg; v >= C.farDmg; v -= C.dmgStep) wantLevels.push(v);
      if (levels.join(",") !== wantLevels.join(",")) bad.push("피해 단계 " + levels.join(","));
      var W = self.solo([{ id: "hid", char: "rogue", x: X, y: Y + 140 }]), P = W.ent("ph"), T = W.ent("hid");
      T.stealthUntil = W.t() + api.ULT.asDur;
      api.fireBasic(P, Math.PI / 2); W.step(1500);
      if (!self.lost(T)) bad.push("은신한 적이 검기에 안 맞음");
      W = self.scene([{ id: "ph", team: "blue", char: "phantom", x: X, y: Y, slot: 1 }, { id: "nc", char: "necro", x: X + 300, y: Y + 600, slot: 1, gauge: api.GAUGE_MAX }]); P = W.ent("ph");
      var nc = W.ent("nc");
      api.useUlt(nc, Math.PI / 2); W.step(api.ULT.smRiseMs + 50);
      nc.minions.forEach(function (m, i) { m.x = X - 30 + i * 30; m.y = Y + 110; m.cdUntil = Infinity; });
      api.fireBasic(P, Math.PI / 2); W.step(1000);
      if (!nc.minions.some(function (m) { return m.hp < api.ULT.smHp; })) bad.push("검기가 해골 병사를 못 맞힘");
      shown.push("단계 " + levels.join("·"));
      self.verdict(done, bad, shown.join(" / "));
    });
    run(G, "공격 간격: 검기 " + api.secs(C.cd) + " 이고, 첫 공격은 대기 없이 나가는가", function (done) {
      var bad = [], W = self.solo([{ id: "near", x: X, y: Y + 120 }]), P = W.ent("ph"), T = W.ent("near");
      if (P.cdUntil > W.t()) bad.push("시작 대기 " + (P.cdUntil - W.t()));
      api.fireBasic(P, Math.PI / 2);
      if (P.cdUntil - W.t() !== C.cd) bad.push("첫 검기 뒤 " + (P.cdUntil - W.t()));
      T.x = X; T.y = Y + 320;
      W.step(C.cd);
      api.fireBasic(P, Math.PI / 2);
      if (P.cdUntil - W.t() !== C.cd) bad.push("검기 뒤 " + (P.cdUntil - W.t()));
      self.verdict(done, bad, "검기 " + api.secs(C.cd));
    });
    run(G, "검기: 한 줄로 선 적 셋을 모두 꿰뚫어 거리별 피해를 주고, 질풍·게이지는 한 번만 오르며, 사거리 밖 적은 맞지 않는가", function (done) {
      var bad = [], W = self.solo([{ id: "a", x: X, y: Y + 200 }, { id: "b", x: X, y: Y + 290 }, { id: "c", x: X, y: Y + 380 }, { id: "far", x: X, y: Y + C.range + 120 }]), P = W.ent("ph"), want = {};
      ["a", "b", "c"].forEach(function (id) { want[id] = self.waveDamage(P, W.ent(id)); });
      api.fireBasic(P, Math.PI / 2);
      W.step(2000);
      ["a", "b", "c"].forEach(function (id) { if (self.lost(W.ent(id)) !== want[id]) bad.push(id + " 피해 " + self.lost(W.ent(id)) + " (기대 " + want[id] + ")"); });
      if (self.lost(W.ent("far"))) bad.push("사거리 밖 적이 맞음");
      if (P.gustStacks !== 1) bad.push("질풍 " + P.gustStacks + "회");
      if (P.gauge !== api.roleGauge("phantom")) bad.push("게이지 " + P.gauge + " (기대 " + api.roleGauge("phantom") + ")");
      self.verdict(done, bad, "a·b·c " + want.a + "·" + want.b + "·" + want.c + ", 질풍 1회, 게이지 " + P.gauge);
    });
    run(G, "검기: 초승달 앞 끝이 적에게 닿을 때 맞고(그 전엔 안 맞음), 옆으로 " + C.pr + " 안의 적은 초승달 끝이 지나갈 때 맞는가", function (done) {
      var bad = [], shown = [], W = self.solo([{ id: "ahead", x: X, y: Y + 300 }, { id: "wing", x: X + C.pr - 10, y: Y + 300 }]), P = W.ent("ph"), A = W.ent("ahead"), S = W.ent("wing");
      api.fireBasic(P, Math.PI / 2);
      var shot = null, shots = api.MATCH.remoteShots || {}, t0 = W.t();
      W.step(16);
      Object.keys(shots).forEach(function (k) { if (shots[k].d.owner === "ph") shot = shots[k]; });
      if (!shot) { self.verdict(done, ["검기가 나가지 않음"], ""); return; }
      var lead = 10, R = 87, perMs = shot.sp / 1000, startY = shot.d.y;
      var touchAhead = (A.y - A.hitR - startY - lead) / perMs, wingReach = Math.max(0, C.pr - 10 - S.hitR), wingFront = lead - R + Math.sqrt(R * R - wingReach * wingReach), touchWing = (S.y - S.hitR - startY - wingFront) / perMs;
      while (W.t() - t0 < touchAhead - 40) W.step(8);
      if (self.lost(A)) bad.push("앞 끝이 닿기 " + Math.round(touchAhead - (W.t() - t0)) + "ms 전에 맞음");
      while (W.t() - t0 < touchAhead + 40) W.step(8);
      if (!self.lost(A)) bad.push("앞 끝이 닿은 뒤에도 안 맞음");
      shown.push("정면: 닿는 순간 " + Math.round(touchAhead) + "ms");
      while (W.t() - t0 < touchWing - 40) W.step(8);
      if (touchWing - 40 > touchAhead + 40 && self.lost(S)) bad.push("옆 적이 초승달 끝보다 먼저 맞음");
      while (W.t() - t0 < touchWing + 60) W.step(8);
      if (!self.lost(S)) bad.push("옆 " + (C.pr - 10) + " 적이 안 맞음");
      shown.push("옆 " + (C.pr - 10) + ": " + Math.round(touchWing) + "ms");
      self.verdict(done, bad, shown.join(" / "));
    });
    run(G, "검기: 벽에 붙어 벽을 따라 쏴도(판정 폭 " + C.pr + ") 막히지 않고 사거리 " + C.range + " 까지 날아가는가", function (done) {
      var spot = self.wallHugSpot();
      if (!spot) { self.verdict(done, ["벽 옆 자리를 못 찾음"], ""); return; }
      var W = self.scene([{ id: "ph", team: "blue", char: "phantom", x: spot.x, y: spot.y, slot: 1 }]), P = W.ent("ph"), n = W.log.length;
      api.fireBasic(P, spot.ang);
      W.step(50);
      var dist = null, shots = api.MATCH.remoteShots || {};
      Object.keys(shots).forEach(function (k) { if (shots[k].d.owner === "ph") dist = shots[k].dist; });
      var bad = [];
      if (!self.pushes(W, "shots", n).length) bad.push("검기가 나가지 않음");
      else if (dist == null || dist < C.range - 1) bad.push("벽 옆에서 " + (dist == null ? "?" : Math.round(dist)) + " 만 날아감");
      self.verdict(done, bad, "(" + Math.round(spot.x) + "," + Math.round(spot.y) + ") 벽까지 옆으로 " + Math.round(spot.side) + ", 날아간 거리 " + Math.round(dist));
    });
  }

  registerPassive() {
    var self = this, api = this.api, run = this.kit.run, G = PhantomTests.GROUP, C = api.CHARS.phantom, U = api.ULT, X = PhantomTests.X, Y = PhantomTests.Y;
    run(G, "질풍: 검기가 여러 명을 맞혀도 1회, 스킬은 맞힌 수만큼(최대 " + C.gust.max + "), 쌓일 때마다 지속시간이 처음부터인가", function (done) {
      var bad = [], shown = [], base = api.CHARS.phantom.speed;
      var W = self.solo([{ id: "a", x: X - 40, y: Y + 110 }, { id: "b", x: X + 40, y: Y + 110 }, { id: "c", x: X, y: Y + 300 }]), P = W.ent("ph");
      api.fireBasic(P, Math.PI / 2); W.step(900);
      if (P.gustStacks !== 1) bad.push("검기 3명 적중 뒤 " + P.gustStacks + "회");
      if (Math.abs(api.speedOf(P) - (base + C.gust.add)) > 0.01) bad.push("이동속도 " + api.speedOf(P).toFixed(1));
      shown.push("검기 3명 → 1회");
      W.step(C.gust.ms - 1600);
      var until0 = P.gustUntil;
      W.ent("a").x = X - 400; W.ent("b").x = X + 400;
      P.cdUntil = 0; api.fireBasic(P, Math.PI / 2); W.step(700);
      if (P.gustStacks !== 2) bad.push("검기 적중 뒤 " + P.gustStacks + "회");
      if (!(P.gustUntil > until0) || Math.abs(P.gustUntil - (W.t() - 700 + C.gust.ms)) > 700) bad.push("지속시간이 다시 시작되지 않음");
      shown.push("검기 → 2회, 지속 갱신");
      W = self.solo([{ id: "a", x: X - 50, y: Y + 150 }, { id: "b", x: X + 50, y: Y + 250 }, { id: "c", x: X, y: Y + 350 }]); P = W.ent("ph");
      self.castAt(W, P, Math.PI / 2); self.untilArrived(W, P); W.step(50);
      if (P.gustStacks !== 3) bad.push("스킬 3명 적중 뒤 " + P.gustStacks + "회");
      shown.push("스킬 3명 → 3회");
      W = self.solo([{ id: "a", x: X - 50, y: Y + 150 }, { id: "b", x: X + 50, y: Y + 250 }, { id: "c", x: X, y: Y + 350 }]); P = W.ent("ph");
      P.gustStacks = 2; P.gustUntil = W.t() + C.gust.ms;
      self.castAt(W, P, Math.PI / 2); self.untilArrived(W, P); W.step(50);
      if (P.gustStacks !== C.gust.max) bad.push("2회 + 스킬 3명 = " + P.gustStacks + "회 (최대 " + C.gust.max + ")");
      if (Math.abs(api.speedOf(P) - (base + C.gust.max * C.gust.add)) > 0.01) bad.push("최대 중첩 이동속도 " + api.speedOf(P).toFixed(1));
      shown.push("2+3 → " + P.gustStacks + "회");
      self.verdict(done, bad, shown.join(" / "));
    });
  }

  registerSweep() {
    var self = this, api = this.api, run = this.kit.run, G = PhantomTests.GROUP, U = api.ULT, X = PhantomTests.X, Y = PhantomTests.Y, R = api.BODY_R;
    run(G, "잔영섬: 준비 " + api.secs(U.phWind) + " 동안 멈춰 있고, 닿은 적은 " + U.phDmg + "의 피해·기절을 받고 도착 지점 둘레에 겹치지 않게 모이며, 기절은 도착 + " + api.secs(U.phAfterStunMs) + " 에 풀리는가", function (done) {
      var bad = [], W = self.solo([{ id: "a", x: X - 50, y: Y + 150 }, { id: "b", x: X + 50, y: Y + 250 }, { id: "c", x: X, y: Y + 350 }, { id: "off", x: X + 200, y: Y + 250 }]), P = W.ent("ph"), n = W.log.length;
      var foes = ["a", "b", "c"].map(function (id) { return W.ent(id); });
      self.castAt(W, P, Math.PI / 2);
      if (api.speedOf(P) !== 0) bad.push("준비 중 움직일 수 있음");
      W.step(U.phWind - 20);
      if (self.sweeps(W, n).length) bad.push("준비가 끝나기 전에 돌진");
      self.untilArrived(W, P);
      var hit = self.sweeps(W, n)[0];
      if (!hit) { self.verdict(done, ["돌진하지 않음"], ""); return; }
      var arriveAt = hit.v.createdAt + hit.v.ph.ms;
      if (Math.abs(P.x - X) > 1 || Math.abs(P.y - (Y + U.phLen)) > 1) bad.push("도착 (" + P.x.toFixed(1) + "," + P.y.toFixed(1) + ")");
      foes.forEach(function (T) { if (self.lost(T) !== U.phDmg) bad.push(T.id + " 피해 " + self.lost(T)); });
      if (self.lost(W.ent("off"))) bad.push("띠 밖 적이 맞음");
      W.step(80);
      foes.forEach(function (T) {
        if (!self.canStand(T.x, T.y)) bad.push(T.id + " 설 수 없는 곳");
        if (Math.hypot(T.x - P.x, T.y - P.y) > 4 * (2 * R + 6)) bad.push(T.id + " 도착 지점에서 멂 " + Math.round(Math.hypot(T.x - P.x, T.y - P.y)));
        if (Math.abs(T.stunUntil - (arriveAt + U.phAfterStunMs)) > 2) bad.push(T.id + " 기절 끝 어긋남 " + Math.round(T.stunUntil - arriveAt));
      });
      for (var i = 0; i < foes.length; i++) for (var j = i + 1; j < foes.length; j++) if (Math.hypot(foes[i].x - foes[j].x, foes[i].y - foes[j].y) < 2 * R - 0.5) bad.push(foes[i].id + "·" + foes[j].id + " 겹침");
      if (self.pushes(W, "effects", n).filter(function (p) { return p.v.type === "phantom"; }).length !== 1) bad.push("잔상 신호가 한 번이 아님");
      var told = self.pushes(W, "hits/ph", n).filter(function (p) { return p.v.ps; }).length;
      if (told !== 3) bad.push("적중 알림 " + told + "번");
      self.verdict(done, bad, foes.map(function (T) { return T.id + " (" + Math.round(T.x) + "," + Math.round(T.y) + ")"; }).join(" · ") + ", 팬텀 (" + Math.round(P.x) + "," + Math.round(P.y) + ")");
    });
    run(G, "잔영섬: 해골 병사도 피해·기절을 받고 함께 딸려 가며, 부활 보호 중인 적은 아무 효과가 없는가", function (done) {
      var bad = [], W = self.scene([{ id: "ph", team: "blue", char: "phantom", x: X, y: Y, slot: 1 }, { id: "nc", char: "necro", x: X + 350, y: Y + 300, slot: 1, gauge: api.GAUGE_MAX }, { id: "safe", x: X, y: Y + 200, slot: 2 }]), P = W.ent("ph"), nc = W.ent("nc"), safe = W.ent("safe");
      api.useUlt(nc, Math.PI / 2); W.step(U.smRiseMs + 50);
      var m = nc.minions[0];
      nc.minions.forEach(function (o, i) { o.x = X + 400 + i * 50; o.y = Y + 700; o.cdUntil = Infinity; if (i) o.alive = false; });
      m.x = X; m.y = Y + 300;
      safe.protectUntil = W.t() + 5000;
      self.castAt(W, P, Math.PI / 2); self.untilArrived(W, P);
      var stunned = m.stunUntil > W.t();
      W.step(80);
      if (m.hp !== U.smHp - U.phDmg) bad.push("해골 체력 " + m.hp);
      if (!stunned) bad.push("해골 기절 아님");
      if (Math.hypot(m.x - P.x, m.y - P.y) > 2 * (2 * R + 6) + 1) bad.push("해골이 딸려 오지 않음 " + Math.round(Math.hypot(m.x - P.x, m.y - P.y)));
      var before = { x: m.x, y: m.y };
      W.step(U.phAfterStunMs - 100);
      if (Math.hypot(m.x - before.x, m.y - before.y) > 0.5) bad.push("기절한 해골이 움직임");
      if (self.lost(safe) || safe.stunUntil > W.t() || Math.abs(safe.y - (Y + 200)) > 0.5) bad.push("보호 중인 적이 효과를 받음");
      self.verdict(done, bad, "해골 체력 " + m.hp + ", 도착 지점까지 " + Math.round(Math.hypot(m.x - P.x, m.y - P.y)) + ", 보호 중 무효");
    });
    run(G, "잔영섬: 4맵 여러 곳·방향에서 써도 팬텀·모인 적이 벽·물 밖이고 서로 겹치지 않는가", function (done) {
      var bad = [], tried = 0, rnd = 1;
      function next() { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; }
      api.MAP_IDS.forEach(function (map) {
        api.loadMapData(map);
        for (var k = 0; k < 30; k++) {
          var x = api.BOUND.l + 60 + next() * (api.BOUND.r - api.BOUND.l - 120), y = api.BOUND.t + 60 + next() * (api.BOUND.b - api.BOUND.t - 120), ang = next() * Math.PI * 2;
          if (!self.canStand(x, y)) continue;
          var foes = [];
          for (var f = 1; f <= 3; f++) {
            var fx = x + Math.cos(ang) * 110 * f + Math.cos(ang + Math.PI / 2) * (f - 2) * 40, fy = y + Math.sin(ang) * 110 * f + Math.sin(ang + Math.PI / 2) * (f - 2) * 40;
            if (self.canStand(fx, fy)) foes.push({ id: "f" + f, x: fx, y: fy, slot: f });
          }
          if (!foes.length) continue;
          tried++;
          var W = self.scene([{ id: "ph", team: "blue", char: "phantom", x: x, y: y, slot: 1 }].concat(foes), map), P = W.ent("ph");
          self.castAt(W, P, ang); self.untilArrived(W, P); W.step(300);
          var all = [P].concat(foes.map(function (e) { return W.ent(e.id); }).filter(function (E) { return self.lost(E) > 0; }));
          all.forEach(function (E) { if (!self.canStand(E.x, E.y)) bad.push(map + " (" + Math.round(x) + "," + Math.round(y) + ") " + E.id + " 설 수 없음"); });
          for (var i = 1; i < all.length; i++) for (var j = i + 1; j < all.length; j++) if (Math.hypot(all[i].x - all[j].x, all[i].y - all[j].y) < 2 * R - 1) bad.push(map + " " + all[i].id + "·" + all[j].id + " 겹침");
        }
      });
      self.verdict(done, bad, tried + "번 모두 벽·물 밖, 겹침 없음");
    });
    run(G, "잔영섬: 준비 중 기절하면 돌진이 취소되고 게이지는 돌아오지 않는가", function (done) {
      var bad = [], W = self.solo([{ id: "a", x: X, y: Y + 200 }]), P = W.ent("ph"), n = W.log.length;
      self.castAt(W, P, Math.PI / 2);
      W.step(U.phWind / 2);
      api.afflict(P, { stunMs: 300 }, "a");
      W.step(U.phWind + 400);
      if (self.sweeps(W, n).length) bad.push("기절했는데 돌진함");
      if (P.phantom) bad.push("스킬 상태가 남음");
      if (P.gauge !== 0) bad.push("게이지 " + P.gauge);
      if (self.lost(W.ent("a"))) bad.push("적이 맞음");
      P.cdUntil = 0; var atk = P.atkAt; api.fireBasic(P, Math.PI / 2);
      if (P.atkAt === atk) bad.push("취소 뒤 공격 못 함");
      self.verdict(done, bad, "취소, 게이지 " + P.gauge);
    });
  }

  registerReturn() {
    var self = this, api = this.api, run = this.kit.run, G = PhantomTests.GROUP, U = api.ULT, X = PhantomTests.X, Y = PhantomTests.Y;
    run(G, "잔영섬: 도착 " + api.secs(U.phStay) + " 뒤 잔상 자리로 돌아가고, 돌아가는 동안 공격·스킬·이동이 안 되며 기절·넉백에 끊기지 않고 피해는 받는가", function (done) {
      var bad = [], W = self.solo([{ id: "a", x: X + 300, y: Y + 500 }]), P = W.ent("ph"), A = W.ent("a");
      self.castAt(W, P, Math.PI / 2); self.untilArrived(W, P);
      if (!P.phantom || P.phantom.stage !== "free") bad.push("도착 뒤 대기 상태 아님");
      if (api.speedOf(P) <= 0) bad.push("대기 중 움직일 수 없음");
      W.step(U.phStay - 60);
      if (P.phantom.stage !== "free") bad.push(api.secs(U.phStay) + " 전에 돌아감");
      W.step(100);
      if (!P.phantom || P.phantom.stage !== "back") { self.verdict(done, ["돌아가기 시작 안 함"], ""); return; }
      var atk = P.atkAt, hp = P.hp;
      P.cdUntil = 0; api.fireBasic(P, 0);
      P.gauge = api.GAUGE_MAX; var gaugeBefore = P.gauge; api.useUlt(P, 0);
      if (P.atkAt !== atk) bad.push("돌아가는 중 공격됨");
      if (P.gauge !== gaugeBefore || P.phantom.stage !== "back") bad.push("돌아가는 중 스킬이 나감");
      if (api.speedOf(P) !== 0) bad.push("돌아가는 중 이동속도 " + api.speedOf(P));
      api.afflict(P, { stunMs: 2000 }, "a");
      api.damage(P, 10, "a", false, null);
      if (P.hp !== hp - 10) bad.push("돌아가는 중 피해 안 받음");
      W.step(800);
      if (P.phantom) bad.push("돌아가기가 안 끝남");
      if (Math.abs(P.x - X) > 1 || Math.abs(P.y - Y) > 1) bad.push("잔상 자리 아님 (" + P.x.toFixed(1) + "," + P.y.toFixed(1) + ")");
      self.verdict(done, bad, "잔상 자리 (" + Math.round(P.x) + "," + Math.round(P.y) + ") 로 돌아옴");
    });
    run(G, "잔영섬: 돌아오기 전에 쓰러지면 잔상이 바로 사라지고 돌아가기도 없으며, 돌아온 뒤에야 게이지가 오르는가", function (done) {
      var bad = [], W = self.solo([{ id: "a", x: X + 300, y: Y + 500 }]), P = W.ent("ph");
      self.castAt(W, P, Math.PI / 2); self.untilArrived(W, P);
      api.damage(P, 10, "a", false, null);
      if (P.gauge !== 0) bad.push("대기 중 게이지가 오름 " + P.gauge);
      api.damage(P, P.hp + 50, "a", false, null);
      W.step(50);
      if (P.phantom) bad.push("쓰러졌는데 스킬 상태가 남음");
      var rec = api.FIELD.phantomCasts.filter(function (r) { return r.e.owner === "ph"; })[0];
      if (rec && !rec.endAt) bad.push("잔상이 남음");
      W = self.solo([{ id: "a", x: X + 300, y: Y + 500 }]); P = W.ent("ph");
      self.castAt(W, P, Math.PI / 2); self.untilArrived(W, P); W.step(U.phStay + 800);
      var A2 = W.ent("a"); A2.x = P.x; A2.y = P.y + 110; P.cdUntil = 0;
      api.fireBasic(P, Math.PI / 2); W.step(600);
      if (!(P.gauge > 0)) bad.push("돌아온 뒤에도 게이지가 안 오름");
      self.verdict(done, bad, "쓰러지면 잔상 제거, 돌아온 뒤 게이지 " + P.gauge);
    });
  }

  registerCard() {
    var api = this.api, run = this.kit.run, G = PhantomTests.GROUP;
    run(G, "카드: 공격 15~40·공격 간격 1.1·사거리 450 이고 설명 숫자가 수치에서 나오는가", function (done) {
      var html = api.statTable("phantom"), bad = [], C = api.CHARS.phantom, U = api.ULT;
      [C.farDmg + "~" + C.dmg, api.num(C.cd / api.timeScale() / 1000) + "초", "<td>" + C.range + "</td>"].forEach(function (want) { if (html.indexOf(want) < 0) bad.push("표에 " + want + " 없음"); });
      var ult = api.ultDesc("phantom");
      [api.secs(U.phWind), String(U.phLen), String(U.phDmg), api.secs(U.phAfterStunMs), api.secs(U.phStay)].forEach(function (want) { if (ult.indexOf(want) < 0) bad.push("스킬 설명에 " + want + " 없음"); });
      if (/\.$/.test(ult) || /\.$/.test(api.passiveDesc("phantom"))) bad.push("설명 끝에 마침표");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : ult);
    });
  }
}

class HookPathTests {
  static GROUP = "사슬 경로";
  static CASES = [
    ["A1 같은 강변", 200, 300, 200, 560, "full", 200, 504, 204, 24],
    ["A2 다리 정면", 450, 800, 450, 560, "full", 450, 616, 184, 24],
    ["A3 강 건너 정면", 250, 840, 250, 560, "partial", 250, 774, 66, 24],
    ["A4 강가에 붙은 적", 300, 774, 300, 576, "none", 300, 774, 0, 24],
    ["A5 다리 경계 바로 안", 424, 790, 424, 560, "full", 424, 616, 174, 24],
    ["A6 다리 경계 1 바깥(모서리)", 423, 790, 423, 560, "partial", 423, 756.9, 33.1, 24],
    ["A7 비스듬히 다리 통과", 470, 790, 430, 540, "full", 438.8, 595.3, 197.2, 24],
    ["A8 비스듬히 건너다 다리 위 정지", 476, 790, 380, 560, "partial", 424, 665.4, 135, 24],
    ["A9 비스듬히 끌다 강가 정지", 300, 790, 200, 560, "partial", 293, 774, 17.4, 24],
    ["A10 다리 위에서 옆으로", 450, 675, 300, 560, "partial", 424, 655.1, 32.8, 24],
    ["A11 다리 위 정면", 450, 675, 450, 560, "full", 450, 616, 59, 24],
    ["A12 시전자가 다리 위, 대상 정면", 450, 860, 450, 675, "full", 450, 731, 129, 24],
    ["A13 시전자가 다리 위, 대상은 옆 강변", 300, 790, 450, 675, "partial", 320.9, 774, 26.3, 24],
    ["A14 벽 모서리에 몸만 걸림", 130, 100, 130, 350, "partial", 130, 186.7, 86.7, 24],
    ["A15 이미 가까움", 450, 600, 450, 560, "full", 450, 600, 0, 24],
    ["A16 거신이 강 건너", 250, 840, 250, 560, "partial", 250, 774, 66, 36]
  ];
  static PAIRS_PER_MAP = 20000;
  constructor(api, kit) { this.api = api; this.kit = kit; }

  random(seed) {
    var s = seed >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var q = Math.imul(s ^ (s >>> 15), 1 | s); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
  }
  canStand(x, y, slack) {
    var R = this.api.BODY_R, B = this.api.BOUND, o = this.api.obstacles();
    slack = slack == null ? 1e-3 : slack;
    if (!isFinite(x) || !isFinite(y) || x < B.l + R - slack || x > B.r - R + slack || y < B.t + R - slack || y > B.b - R + slack) return false;
    function clear(list) {
      return list.every(function (q) {
        var dx = x - Math.max(q.x - q.w / 2, Math.min(x, q.x + q.w / 2)), dy = y - Math.max(q.y - q.h / 2, Math.min(y, q.y + q.h / 2));
        return dx * dx + dy * dy >= (R - slack) * (R - slack);
      });
    }
    return clear(o.walls) && clear(o.water);
  }
  standingSpot(rnd) {
    var B = this.api.BOUND;
    for (var i = 0; i < 200; i++) {
      var x = B.l + rnd() * (B.r - B.l), y = B.t + rnd() * (B.b - B.t);
      if (this.canStand(x, y)) return { x: x, y: y };
    }
    return null;
  }
  acrossRiver(T, C) { return (T.y >= 774 && C.y <= 576) || (C.y >= 774 && T.y <= 576); }
  lineInsideBridge(T, C) {
    var lanes = [[124, 176], [424, 476], [724, 776]];
    function xAt(y) { return T.x + (C.x - T.x) * (y - T.y) / (C.y - T.y); }
    var a = xAt(600), b = xAt(750);
    return lanes.some(function (l) { return Math.min(a, b) >= l[0] - 1e-6 && Math.max(a, b) <= l[1] + 1e-6; });
  }
  checkPair(T, C, hitR, map, bad) {
    var path = this.api.HOOK_PATH, p = path.plan(T.x, T.y, C.x, C.y, hitR), self = this;
    function fail(text) { if (bad.length < 8) bad.push(map + " (" + T.x.toFixed(1) + "," + T.y.toFixed(1) + ")→(" + C.x.toFixed(1) + "," + C.y.toFixed(1) + "): " + text); }
    [p.ex, p.ey, p.dist, p.want, p.reach, p.ux, p.uy].forEach(function (v) { if (!isFinite(v)) fail("숫자가 아님"); });
    if (!self.canStand(p.ex, p.ey)) fail("끝 위치에 설 수 없음");
    for (var s = 1; s < p.dist; s += 1) if (!self.canStand(T.x + p.ux * s, T.y + p.uy * s)) { fail("거리 " + s + " 에서 벽·물 통과"); break; }
    var apart = Math.hypot(C.x - T.x, C.y - T.y);
    if (apart > 1e-6 && Math.abs((p.ex - T.x) * (C.y - T.y) - (p.ey - T.y) * (C.x - T.x)) / apart > 0.01) fail("끝 위치가 직선을 벗어남");
    if (p.dist < 0 || p.dist > p.want + 1e-6) fail("이동 거리 " + p.dist + " / 원하는 거리 " + p.want);
    if (Math.hypot(C.x - p.ex, C.y - p.ey) > apart + 1e-6) fail("대상이 멀어짐");
    var again = path.plan(T.x, T.y, C.x, C.y, hitR);
    if (again.ex !== p.ex || again.ey !== p.ey || again.kind !== p.kind) fail("같은 입력에 다른 결과");
    if (p.kind !== "full") {
      var blocked = false;
      for (var more = 0.005; more <= 1 && !blocked; more += 0.005) blocked = !self.canStand(T.x + p.ux * (p.reach + more), T.y + p.uy * (p.reach + more), 1e-9);
      if (!blocked) fail(p.kind + " 인데 막힌 곳에서 1 더 갈 수 있음");
    }
    if (p.kind === "full" && Math.abs(p.dist - p.want) > 1e-6) fail("full 인데 목표까지 못 감");
    if (p.kind === "partial" && (p.dist < 4 || p.dist >= p.want)) fail("partial 조건 어긋남: " + p.dist);
    if (p.kind === "none" && (p.dist !== 0 || p.reach >= 4)) fail("none 조건 어긋남: " + p.reach);
    if (map === "river" && self.acrossRiver(T, C)) {
      var bankY = C.y <= 576 ? 576 : 774, reachedBank = C.y <= 576 ? p.ey <= bankY + 1e-6 : p.ey >= bankY - 1e-6;
      if (reachedBank && !self.lineInsideBridge(T, C)) fail("다리 폭 밖의 직선인데 건너편 둑까지 옴");
    }
  }
  register() {
    var self = this, api = this.api, run = this.kit.run, G = HookPathTests.GROUP;
    HookPathTests.CASES.forEach(function (c) {
      run(G, c[0] + ": " + c[5] + ", 끝 (" + c[6] + "," + c[7] + "), 이동 " + c[8], function (done) {
        api.loadMapData("testfield");
        var p = api.HOOK_PATH.plan(c[1], c[2], c[3], c[4], c[9]), ok = p.kind === c[5] && Math.abs(p.ex - c[6]) <= 1 && Math.abs(p.ey - c[7]) <= 1 && Math.abs(p.dist - c[8]) <= 1;
        done(ok ? "pass" : "fail", p.kind + ", 끝 (" + p.ex.toFixed(1) + "," + p.ey.toFixed(1) + "), 이동 " + p.dist.toFixed(1));
      });
    });
    ["snow", "river", "dungeon", "windhill", "oasis", "practice"].forEach(function (map, i) {
      run(G, "무작위 경로 불변식 — " + map + " " + HookPathTests.PAIRS_PER_MAP + "쌍: 설 수 있음·벽 통과 없음·직선 위·길이·재현·막힘·이름·숫자·강 건너기", function (done) {
        api.loadMapData(map);
        var rnd = self.random(7300 + i * 31), bad = [], made = 0, kinds = { full: 0, partial: 0, none: 0 };
        for (var n = 0; n < HookPathTests.PAIRS_PER_MAP; n++) {
          var T = self.standingSpot(rnd), C = self.standingSpot(rnd);
          if (!T || !C) continue;
          made++;
          kinds[api.HOOK_PATH.plan(T.x, T.y, C.x, C.y, 24).kind]++;
          self.checkPair(T, C, n % 7 === 0 ? 36 : 24, map, bad);
        }
        done(bad.length || !made ? "fail" : "pass", bad.length ? bad.join(" / ") : made + "쌍 위반 없음 (끝까지 " + kinds.full + ", 중간 멈춤 " + kinds.partial + ", 못 끌림 " + kinds.none + ")");
      });
    });
  }
}

class WraithTests {
  static GROUP = "사슬 망령";
  static OPEN_Y = 700;
  constructor(api, kit) { this.api = api; this.kit = kit; }

  scene(map, list) {
    this.api.MATCH.stateByKey = {};
    return this.kit.world(map, list.map(function (e, i) {
      return Object.assign({ team: "red", char: "guardian", slot: (i % 3) + 1 }, e);
    }));
  }
  duel(map, cx, cy, tx, ty, targetChar) {
    return this.scene(map, [{ id: "wr", team: "blue", char: "wraith", x: cx, y: cy, slot: 1 }, { id: "foe", char: targetChar || "guardian", x: tx, y: ty, slot: 1 }]);
  }
  angleTo(A, x, y) { return Math.atan2(y - A.y, x - A.x); }
  throwChain(W, A, x, y) { A.gauge = this.api.GAUGE_MAX; this.api.useUlt(A, this.angleTo(A, x, y)); }
  hookEffects(W) { return W.log.filter(function (p) { return p.path === "effects" && p.v.type === "hook"; }).map(function (p) { return p.v; }); }
  hookShots(W) { return W.log.filter(function (p) { return p.path === "shots" && p.v.s; }); }
  untilCaught(W, frameMs, each) {
    var n = this.hookEffects(W).length;
    for (var ms = 0; ms < 2000 && this.hookEffects(W).length === n; ms += frameMs) { W.frame(frameMs); if (each) each(); }
    return this.hookEffects(W).length > n;
  }
  untilArrived(W, T, frameMs, each) {
    for (var ms = 0; ms < 3000 && T.hookPull; ms += frameMs) { W.frame(frameMs); if (each) each(); }
  }
  lost(E) { return E.maxHp - E.hp; }
  canStand(x, y) {
    var R = this.api.BODY_R - 0.01, B = this.api.BOUND, o = this.api.obstacles();
    if (!isFinite(x) || !isFinite(y) || x < B.l + R || x > B.r - R || y < B.t + R || y > B.b - R) return false;
    return o.walls.concat(o.water).every(function (q) {
      return Math.hypot(x - Math.max(q.x - q.w / 2, Math.min(x, q.x + q.w / 2)), y - Math.max(q.y - q.h / 2, Math.min(y, q.y + q.h / 2))) >= R;
    });
  }
  verdict(done, bad, okText) { done(bad.length ? "fail" : "pass", bad.length ? bad.slice(0, 6).join(" / ") : okText); }

  register() {
    this.registerPull();
    this.registerHits();
    this.registerInteractions();
    this.registerBasic();
    this.registerPassiveAndCard();
    this.registerAi();
    this.registerNetwork();
  }

  registerPull() {
    var self = this, api = this.api, run = this.kit.run, G = WraithTests.GROUP, FRAME = this.kit.FRAME, ULT = api.ULT;
    [["A2", 450, 800, 450, 560, 450, 616], ["A3", 250, 840, 250, 560, 250, 774], ["A4", 300, 774, 300, 576, 300, 774], ["A8", 476, 790, 380, 560, 424, 665.4]].forEach(function (c) {
      run(G, "실제 끌기 " + c[0] + ": 끝 위치가 경로 표와 같고, 프레임마다 벽·물 밖이며, 끝난 뒤 위치가 밀리지 않는가", function (done) {
        var bad = [], W = self.duel("testfield", c[3], c[4], c[0 + 1], c[2]), A = W.ent("wr"), T = W.ent("foe");
        function each() { if (!self.canStand(T.x, T.y)) bad.push("(" + T.x.toFixed(1) + "," + T.y.toFixed(1) + ") 에 설 수 없음"); }
        self.throwChain(W, A, T.x, T.y);
        if (!self.untilCaught(W, FRAME, each)) bad.push("맞지 않음");
        self.untilArrived(W, T, FRAME, each);
        if (Math.abs(T.x - c[5]) > 1 || Math.abs(T.y - c[6]) > 1) bad.push("끝 (" + T.x.toFixed(1) + "," + T.y.toFixed(1) + ")");
        var copy = { x: T.x, y: T.y };
        api.resolve(copy);
        if (Math.hypot(copy.x - T.x, copy.y - T.y) > 0.01) bad.push("끝난 뒤 밀림 " + Math.hypot(copy.x - T.x, copy.y - T.y).toFixed(3));
        self.verdict(done, bad, "끝 (" + T.x.toFixed(1) + "," + T.y.toFixed(1) + ")");
      });
    });
    run(G, "프레임 간격 8·16·33·100·250ms 에서 끌기 끝 위치가 같은가(터널링 없음)", function (done) {
      var bad = [], ends = [];
      [8, 16, 33, 100, 250].forEach(function (frame) {
        var W = self.duel("testfield", 380, 560, 476, 790), A = W.ent("wr"), T = W.ent("foe");
        self.throwChain(W, A, T.x, T.y);
        self.untilCaught(W, frame);
        self.untilArrived(W, T, frame, function () { if (!self.canStand(T.x, T.y)) bad.push(frame + "ms 프레임에서 물 안"); });
        ends.push([frame, T.x, T.y]);
        if (Math.abs(T.x - 424) > 1 || Math.abs(T.y - 665.4) > 1) bad.push(frame + "ms: (" + T.x.toFixed(1) + "," + T.y.toFixed(1) + ")");
      });
      self.verdict(done, bad, ends.map(function (e) { return e[0] + "ms (" + e[1].toFixed(1) + "," + e[2].toFixed(1) + ")"; }).join(" "));
    });
    run(G, "최대 사거리 끌기: 실제 300ms 동안 250 미만을 움직여 원격 화면에서 순간이동으로 처리되지 않는가", function (done) {
      var bad = [], W = self.duel("practice", 450, 340, 450, 340 + 670), A = W.ent("wr"), T = W.ent("foe");
      self.throwChain(W, A, T.x, T.y);
      if (!self.untilCaught(W, 4)) bad.push("맞지 않음");
      var y0 = T.y, gameMs = 300 * api.timeScale();
      W.step(gameMs, 4);
      var moved = Math.abs(T.y - y0);
      if (moved >= 250) bad.push("300ms 에 " + moved.toFixed(1));
      self.verdict(done, bad, "실제 300ms 에 " + moved.toFixed(1) + " 이동");
    });
    run(G, "끌리는 동안 매 프레임 기절·속도 0·공격 불가이고, 도착 뒤 정확히 0.5초 뒤 기절이 풀리는가(짧은 거리·최대 거리)", function (done) {
      var bad = [], shown = [];
      [["짧은 거리", "testfield", 200, 560, 200, 300], ["최대 거리", "practice", 450, 340, 450, 1010]].forEach(function (c) {
        var W = self.duel(c[1], c[2], c[3], c[4], c[5]), A = W.ent("wr"), T = W.ent("foe"), hitAt = 0, atk = T.atkAt;
        self.throwChain(W, A, T.x, T.y);
        self.untilCaught(W, 4);
        hitAt = W.t();
        var planned = T.hookPull ? T.hookPull.dist : 0, arriveAt = T.hookPull.at + planned / ULT.hkPullSpeed * 1000, freeAt = arriveAt + ULT.hkAfterStunMs;
        if (Math.abs(T.stunUntil - freeAt) > 0.001) bad.push(c[0] + " 기절 끝 " + (T.stunUntil - T.hookPull.at).toFixed(1));
        self.untilArrived(W, T, 4, function () {
          if (T.hookPull) {
            if (!api.stunned(T, W.t()) || api.speedOf(T) !== 0) bad.push(c[0] + " 끌리는 중 기절·속도 어긋남");
            api.fireBasic(T, 0);
            T.gauge = api.GAUGE_MAX; api.useUlt(T, 0);
            if (T.atkAt !== atk) bad.push(c[0] + " 끌리는 중 공격됨");
          }
        });
        if (!api.stunned(T, freeAt - 1)) bad.push(c[0] + " 풀리기 직전 기절 아님");
        if (api.stunned(T, freeAt + 1)) bad.push(c[0] + " 풀린 뒤에도 기절");
        shown.push(c[0] + " " + planned.toFixed(0) + " 이동, 기절 실제 " + ((freeAt - hitAt) / api.timeScale() / 1000).toFixed(2) + "초");
      });
      [["강가 none", "testfield", 300, 576, 300, 774]].forEach(function (c) {
        var W = self.duel(c[1], c[2], c[3], c[4], c[5]), A = W.ent("wr"), T = W.ent("foe");
        self.throwChain(W, A, T.x, T.y);
        self.untilCaught(W, 4);
        var left = T.stunUntil - W.t();
        if (T.hookPull) bad.push("none 인데 끌림");
        if (Math.abs(left - ULT.hkAfterStunMs) > 8) bad.push("none 기절 " + left.toFixed(1));
        shown.push("none 기절 게임 " + left.toFixed(0) + "ms");
      });
      self.verdict(done, bad, shown.join(" / "));
    });
    run(G, "끌리는 중 상태가 신호 간격으로 나가고 도착한 뒤에는 멈추는가", function (done) {
      var bad = [], realNow = Date.now, fake = 1000000, writes = [];
      Date.now = function () { return fake; };
      try {
        var W = self.duel("practice", 450, 340, 450, 1000), A = W.ent("wr"), T = W.ent("foe"), key = "st/" + api.stKey("red", 1);
        W.room.ref.update = function (u) { if (u[key]) writes.push(fake); };
        self.throwChain(W, A, T.x, T.y);
        var realStep = 16, gameStep = realStep * api.timeScale();
        function tick() { fake += realStep; W.frame(gameStep); api.netWrite(false); }
        for (var i = 0; i < 200 && !T.hookPull; i++) tick();
        writes.length = 0;
        var from = fake;
        for (var j = 0; j < 400 && T.hookPull; j++) tick();
        var pullReal = fake - from, during = writes.length;
        writes.length = 0;
        for (var k = 0; k < 40; k++) tick();
        if (during < Math.floor(pullReal / api.NET_MS) - 1) bad.push("끌리는 " + pullReal + "ms 동안 쓰기 " + during + "번");
        if (during > Math.ceil(pullReal / api.NET_MS) + 2) bad.push("끌리는 " + pullReal + "ms 동안 쓰기가 너무 많음 " + during + "번");
        if (writes.length) bad.push("도착 뒤에도 " + writes.length + "번 씀");
      } finally { Date.now = realNow; }
      self.verdict(done, bad, "실제 " + pullReal + "ms 에 " + during + "번, 도착 뒤 0번");
    });
  }

  registerHits() {
    var self = this, api = this.api, run = this.kit.run, G = WraithTests.GROUP, FRAME = this.kit.FRAME, ULT = api.ULT;
    run(G, "물 건너 거리 280 의 적이 맞아 피해 35·기절을 받는가", function (done) {
      var bad = [], W = self.duel("testfield", 250, 560, 250, 840), A = W.ent("wr"), T = W.ent("foe");
      self.throwChain(W, A, T.x, T.y);
      if (!self.untilCaught(W, FRAME)) bad.push("맞지 않음");
      if (self.lost(T) !== ULT.hkDmg) bad.push("피해 " + self.lost(T));
      if (!api.stunned(T, W.t())) bad.push("기절 아님");
      self.verdict(done, bad, "피해 " + self.lost(T) + "·기절");
    });
    run(G, "벽 뒤의 적은 맞지 않고 게이지를 돌려받지 않으며, 비행 시간이 끝나면 묶임이 풀리는가", function (done) {
      var bad = [], W = self.duel("testfield", 200, 350, 200, 100), A = W.ent("wr"), T = W.ent("foe");
      self.throwChain(W, A, T.x, T.y);
      var rootEnd = A.hookRootUntil;
      if (api.speedOf(A) !== 0) bad.push("준비 중 움직일 수 있음");
      W.step(rootEnd - W.t() - 5);
      if (api.speedOf(A) !== 0) bad.push("비행 중 움직일 수 있음");
      W.step(20);
      if (api.speedOf(A) === 0) bad.push("비행이 끝나도 묶여 있음");
      if (self.lost(T) || self.hookEffects(W).length) bad.push("벽 뒤 적이 맞음");
      if (A.gauge > 1) bad.push("게이지 " + A.gauge);
      self.verdict(done, bad, "빗나감, 게이지 " + A.gauge + ", 묶임 풀림");
    });
    run(G, "앞뒤 두 명이면 앞 사람만 맞고, 아군은 지나 뒤의 적을 맞히는가", function (done) {
      var bad = [], W = self.scene("practice", [{ id: "wr", team: "blue", char: "wraith", x: 450, y: 340, slot: 1 }, { id: "front", x: 450, y: 540, slot: 1 }, { id: "back", x: 450, y: 700, slot: 2 }]), A = W.ent("wr");
      self.throwChain(W, A, 450, 700);
      self.untilCaught(W, FRAME); W.step(500);
      if (self.lost(W.ent("front")) !== ULT.hkDmg) bad.push("앞 사람 피해 " + self.lost(W.ent("front")));
      if (self.lost(W.ent("back"))) bad.push("뒤 사람이 맞음");
      var W2 = self.scene("practice", [{ id: "wr", team: "blue", char: "wraith", x: 450, y: 340, slot: 1 }, { id: "ally", team: "blue", x: 450, y: 540, slot: 2 }, { id: "back", x: 450, y: 700, slot: 2 }]), A2 = W2.ent("wr");
      self.throwChain(W2, A2, 450, 700);
      self.untilCaught(W2, FRAME);
      if (self.lost(W2.ent("ally"))) bad.push("아군이 맞음");
      if (self.lost(W2.ent("back")) !== ULT.hkDmg) bad.push("아군 뒤 적 피해 " + self.lost(W2.ent("back")));
      self.verdict(done, bad, "앞 사람만·아군 통과");
    });
    run(G, "사거리 경계: 650 에 몸과 판정을 더한 거리 안쪽은 맞아 끌리고, 바깥은 맞지 않는가", function (done) {
      var bad = [], reach = ULT.hkRange + ULT.hkPr + api.BODY_R;
      var W = self.duel("practice", 450, 340, 450, 340 + reach - 3), A = W.ent("wr"), T = W.ent("foe");
      self.throwChain(W, A, T.x, T.y);
      if (!self.untilCaught(W, 4)) bad.push("안쪽 적이 안 맞음");
      if (!T.hookPull || !api.stunned(T, W.t())) bad.push("안쪽 적이 안 끌림");
      var W2 = self.duel("practice", 450, 340, 450, 340 + reach + 4), A2 = W2.ent("wr"), T2 = W2.ent("foe");
      self.throwChain(W2, A2, T2.x, T2.y);
      W2.step(1500, 4);
      if (self.lost(T2)) bad.push("바깥 적이 맞음");
      self.verdict(done, bad, "경계 " + reach + " 안쪽 맞음·바깥 빗나감");
    });
    run(G, "풀숲 안·은신 중인 적은 끌리는 동안 드러나고, 끝나면 원래 규칙으로 돌아가는가", function (done) {
      var bad = [], W = self.duel("testfield", 100, 600, 100, 350), A = W.ent("wr"), T = W.ent("foe");
      self.throwChain(W, A, T.x, T.y);
      if (!api.inBush(T.x, T.y)) bad.push("풀숲 자리 아님");
      if (api.revealedTo(T, A, W.t())) bad.push("맞기 전에 드러남");
      self.untilCaught(W, FRAME);
      if (!api.revealedTo(T, A, W.t())) bad.push("풀숲 적이 끌리는 동안 안 드러남");
      var W2 = self.duel("practice", 450, 340, 450, 800, "rogue"), A2 = W2.ent("wr"), R = W2.ent("foe");
      R.stealthUntil = W2.t() + ULT.asDur;
      self.throwChain(W2, A2, R.x, R.y);
      self.untilCaught(W2, FRAME);
      if (!api.revealedTo(R, A2, W2.t())) bad.push("은신 적이 끌리는 동안 안 드러남");
      self.untilArrived(W2, R, FRAME);
      W2.frame(FRAME);
      if (R.revealUntil > W2.t()) bad.push("끝난 뒤에도 드러남");
      self.verdict(done, bad, "끌리는 동안만 드러남");
    });
    run(G, "해골 병사는 피해만 받고 움직이지 않으며 사슬이 끝나는가", function (done) {
      var bad = [], W = self.scene("practice", [{ id: "wr", team: "blue", char: "wraith", x: 450, y: 340, slot: 1 }, { id: "ne", char: "necro", x: 450, y: 900, gauge: api.GAUGE_MAX, slot: 1 }, { id: "back", x: 450, y: 900, slot: 2 }]), A = W.ent("wr"), N = W.ent("ne");
      api.useUlt(N, -Math.PI / 2);
      W.step(ULT.smRiseMs + 100);
      N.minions.forEach(function (m) { m.cdUntil = Infinity; m.x = 450; m.y = 600; });
      var M = N.minions[0];
      N.minions.slice(1).forEach(function (m) { m.x = 700; m.y = 600; });
      var hp = M.hp;
      self.throwChain(W, A, M.x, M.y);
      for (var ms = 0; ms < 600 && M.hp === hp; ms += FRAME) { M.x = 450; M.y = 600; W.frame(FRAME); }
      if (M.hp !== hp - ULT.hkDmg) bad.push("해골 피해 " + (hp - M.hp));
      if (M.hookPull) bad.push("해골이 끌림");
      W.step(300);
      if (self.lost(N) || self.lost(W.ent("back"))) bad.push("뒤의 적이 맞음");
      if (self.hookEffects(W).length) bad.push("사슬 효과가 나감");
      if (api.speedOf(A) === 0) bad.push("해골을 맞힌 뒤 묶임이 안 풀림");
      self.verdict(done, bad, "해골 피해 " + ULT.hkDmg + ", 끌림 없음");
    });
    run(G, "부활 보호 중인 적은 아무 효과가 없고 사슬이 끝나는가", function (done) {
      var bad = [], W = self.scene("practice", [{ id: "wr", team: "blue", char: "wraith", x: 450, y: 340, slot: 1 }, { id: "safe", x: 450, y: 600, slot: 1 }, { id: "back", x: 450, y: 800, slot: 2 }]), A = W.ent("wr"), T = W.ent("safe");
      T.protectUntil = W.t() + 5000;
      self.throwChain(W, A, 450, 800);
      W.step(900);
      if (self.lost(T) || api.stunned(T, W.t()) || T.hookPull) bad.push("보호 중인 적에게 효과");
      if (self.lost(W.ent("back"))) bad.push("뒤의 적이 맞음");
      self.verdict(done, bad, "효과 없음·사슬 끝");
    });
    run(G, "빗나가면 돌려받는 게이지가 0 이고 비행 시간 뒤 게이지는 패시브로 오른 만큼만 있는가", function (done) {
      var bad = [], W = self.duel("practice", 450, 340, 850, 900), A = W.ent("wr");
      A.gauge = api.GAUGE_MAX; api.useUlt(A, Math.PI / 2);
      if (A.gauge !== 0) bad.push("쓰는 순간 게이지 " + A.gauge);
      var flight = A.hookRootUntil - W.t();
      W.step(flight + 5);
      var want = Math.floor((flight + 5) / api.TIMESCALE.regenTickMs);
      if (A.gauge !== want) bad.push("게이지 " + A.gauge + " (기대 " + want + ")");
      self.verdict(done, bad, "비행 게임 " + Math.round(flight) + "ms, 게이지 " + A.gauge);
    });
  }

  registerInteractions() {
    var self = this, api = this.api, run = this.kit.run, G = WraithTests.GROUP, FRAME = this.kit.FRAME, ULT = api.ULT;
    function pulled(map, cx, cy, tx, ty, targetChar, extra) {
      var list = [{ id: "wr", team: "blue", char: "wraith", x: cx, y: cy, slot: 1 }, { id: "foe", char: targetChar || "guardian", x: tx, y: ty, slot: 1 }].concat(extra || []);
      var W = self.scene(map, list), A = W.ent("wr"), T = W.ent("foe");
      self.throwChain(W, A, T.x, T.y);
      self.untilCaught(W, FRAME);
      return { W: W, A: A, T: T };
    }
    run(G, "사슬 피해로 쓰러진 적은 끌리지 않고, 끌리는 중 쓰러졌다 부활하면 출발 자리에 서는가", function (done) {
      var bad = [], W = self.duel("practice", 450, 340, 450, 800), A = W.ent("wr"), T = W.ent("foe");
      T.hp = 10;
      self.throwChain(W, A, T.x, T.y);
      W.step(900);
      if (T.alive || T.hookPull || Math.abs(T.y - 800) > 1) bad.push("쓰러진 적 상태 어긋남");
      var s = pulled("practice", 450, 340, 450, 900), sp = api.spawnOf("red", 1);
      api.damage(s.T, 99999, "wr", false, null);
      s.W.frame(FRAME);
      if (s.T.hookPull) bad.push("쓰러진 뒤 끌기가 남음");
      s.W.step(api.RESPAWN_MS + 100);
      if (!s.T.alive || s.T.hookPull || Math.abs(s.T.x - sp.x) > 1 || Math.abs(s.T.y - sp.y) > 1) bad.push("부활 위치 (" + s.T.x + "," + s.T.y + ")");
      self.verdict(done, bad, "끌기 없음·출발 자리 부활");
    });
    run(G, "도약 중인 대장장이·거신은 끌리지 않고 원래 곳에 착지하며 기절은 0.5초인가", function (done) {
      var bad = [];
      ["blacksmith", "giant"].forEach(function (c) {
        var W = self.duel("practice", 200, 700, 400, 700, c), A = W.ent("wr"), T = W.ent("foe");
        T.gauge = api.GAUGE_MAX; api.useUlt(T, 0, 250);
        var landX = T.leap.tx;
        self.throwChain(W, A, 500, 700);
        var caught = self.untilCaught(W, 4);
        if (!caught) { bad.push(c + " 맞지 않음"); return; }
        var left = T.stunUntil - W.t();
        if (T.hookPull) bad.push(c + " 끌림");
        if (Math.abs(left - ULT.hkAfterStunMs) > 8) bad.push(c + " 기절 " + left.toFixed(1));
        for (var ms = 0; ms < 2000 && T.leap; ms += FRAME) W.frame(FRAME);
        if (Math.abs(T.x - landX) > 2) bad.push(c + " 착지 " + T.x.toFixed(1) + " (기대 " + landX + ")");
      });
      self.verdict(done, bad, "둘 다 도약을 마치고 착지");
    });
    run(G, "돌진 중인 결투가·자객은 돌진이 끊기고 끌려오는가", function (done) {
      var bad = [];
      ["duelist", "hitman"].forEach(function (c) {
        var W = self.duel("practice", 300, 700, 700, 700, c), A = W.ent("wr"), T = W.ent("foe");
        T.dash = { sx: T.x, sy: T.y, tx: T.x + 40, ty: T.y, at: W.t(), ang: 0, swingId: W.t(), ms: 3000 };
        self.throwChain(W, A, 700, 700);
        self.untilCaught(W, 4);
        if (T.dash) bad.push(c + " 돌진이 남음");
        if (!T.hookPull) bad.push(c + " 안 끌림");
        var end = 300 + (24 + T.hitR + 8);
        self.untilArrived(W, T, FRAME);
        if (Math.abs(T.x - end) > 2) bad.push(c + " 끝 " + T.x.toFixed(1));
      });
      self.verdict(done, bad, "돌진 끊김·끌림");
    });
    run(G, "끌리는 중 수문장 밀치기: 끌기가 끝나고 넉백되며 벽·물을 넘지 않는가", function (done) {
      var bad = [], s = pulled("testfield", 450, 560, 450, 800), T = s.T, W = s.W;
      W.room.ref.child("meleeHits").push({ team: "blue", owner: "wr", x: T.x + 30, y: T.y, angle: Math.PI, radius: 100, arc: 6.28, dmg: 1, kb: 200, createdAt: W.t() });
      if (!T.shove) bad.push("넉백이 안 걸림");
      W.frame(FRAME);
      if (T.hookPull) bad.push("끌기가 남음");
      W.step(ULT.gdKbMs + 50, FRAME, function () { if (!self.canStand(T.x, T.y)) bad.push("물 안 (" + T.x.toFixed(1) + "," + T.y.toFixed(1) + ")"); });
      if (T.shove) bad.push("넉백이 안 끝남");
      self.verdict(done, bad, "끌기 끝, 넉백 후 (" + T.x.toFixed(1) + "," + T.y.toFixed(1) + ")");
    });
    run(G, "끌리는 중 블랙홀: 경로를 벗어나지 않고, 끝나면 블랙홀로 끌려가는가", function (done) {
      var bad = [], s = pulled("practice", 450, 340, 450, 900), T = s.T, W = s.W;
      W.room.ref.child("effects").push({ type: "hole", team: "blue", owner: "wr", x: 700, y: 700, r: 900, dur: 6000, delay: 0, gap: api.ULT.agGap, pull: api.ULT.agPull, boom: api.ULT.agBoomDmg, createdAt: W.t() });
      self.untilArrived(W, T, FRAME, function () { if (T.hookPull && Math.abs(T.x - 450) > 0.01) bad.push("경로 이탈 " + T.x.toFixed(2)); });
      var x0 = T.x;
      W.step(300);
      if (!(T.x > x0 + 1)) bad.push("끝난 뒤 블랙홀로 안 끌림 " + T.x.toFixed(1));
      self.verdict(done, bad, "경로 유지, 이후 x " + x0.toFixed(0) + " → " + T.x.toFixed(0));
    });
    run(G, "끌리는 중 시전자 사망·기절·넉백: 대상이 멈추고 기절이 지금 + 0.5초로 줄며, 더 긴 기절은 줄지 않는가", function (done) {
      var bad = [];
      [["사망", function (s) { api.damage(s.A, 99999, "foe", false, null); }], ["기절", function (s) { api.afflict(s.A, { stunMs: 2000 }, "foe"); }], ["밀림", function (s) { s.A.y -= 60; }]].forEach(function (c) {
        var s = pulled("practice", 450, 340, 450, 900);
        s.W.step(100);
        var y0 = s.T.y;
        c[1](s);
        s.W.frame(FRAME);
        var y1 = s.T.y, left = s.T.stunUntil - s.W.t();
        if (s.T.hookPull) bad.push(c[0] + " 끌기가 남음");
        s.W.step(100);
        if (Math.abs(s.T.y - y1) > 0.01) bad.push(c[0] + " 멈추지 않음");
        if (Math.abs(left - ULT.hkAfterStunMs) > FRAME + 1) bad.push(c[0] + " 기절 " + left.toFixed(1));
        if (y1 > y0) bad.push(c[0] + " 위치 역행");
      });
      var s = pulled("practice", 450, 340, 450, 900);
      api.afflict(s.T, { stunMs: 8000 }, "wr");
      var longUntil = s.T.stunUntil;
      s.W.step(50);
      api.damage(s.A, 99999, "foe", false, null);
      s.W.frame(FRAME);
      if (s.T.stunUntil !== longUntil) bad.push("더 긴 기절이 줄어듦");
      self.verdict(done, bad, "세 경우 모두 끊김, 더 긴 기절 유지");
    });
    run(G, "준비 중 시전자가 기절하거나 밀리면 사슬이 나가지 않고 게이지는 돌아오지 않는가", function (done) {
      var bad = [];
      [["기절", function (W, A) { api.afflict(A, { stunMs: 500 }, "foe"); }], ["밀림", function (W, A) { A.x += 10; }]].forEach(function (c) {
        var W = self.duel("practice", 450, 340, 450, 800), A = W.ent("wr");
        self.throwChain(W, A, 450, 800);
        W.frame(FRAME);
        c[1](W, A);
        W.step(ULT.hkWind + 200);
        if (self.hookShots(W).length) bad.push(c[0] + " 사슬이 나감");
        if (A.hookCast || A.hookRootUntil) bad.push(c[0] + " 묶임이 남음");
        if (A.gauge > 1) bad.push(c[0] + " 게이지 " + A.gauge);
      });
      self.verdict(done, bad, "취소, 게이지 그대로");
    });
    run(G, "끌리는 중 다시 사슬에 맞으면 새 계획으로 바뀌고 그림이 하나인가", function (done) {
      var bad = [], s = pulled("practice", 450, 340, 450, 1000, null, [{ id: "wr2", team: "blue", char: "wraith", x: 480, y: 340, slot: 2 }]), W = s.W, T = s.T, B = W.ent("wr2");
      W.step(60);
      var firstOwner = T.hookPull && T.hookPull.owner;
      self.throwChain(W, B, T.x, T.y);
      for (var ms = 0; ms < 800 && T.hookPull && T.hookPull.owner === firstOwner; ms += 4) W.frame(4);
      if (!T.hookPull || T.hookPull.owner !== "wr2") bad.push("새 계획으로 안 바뀜");
      if (api.FIELD.hooks.filter(function (h) { return h.e.tgt === "foe"; }).length !== 1) bad.push("그림이 하나가 아님");
      self.verdict(done, bad, "두 번째 사슬로 바뀜");
    });
    run(G, "창술사 보호막: 피해 0, 기절·끌기 적용 / 기사 방어태세·거신 변신: 피해가 줄고 끌리는가", function (done) {
      var bad = [], L = pulled("practice", 450, 340, 450, 800, "lancer");
      if (self.lost(L.T) || !L.T.hookPull || !api.stunned(L.T, L.W.t()) || L.T.shield) bad.push("보호막 처리 어긋남");
      var W = self.duel("practice", 450, 340, 450, 800, "knight"), A = W.ent("wr"), K = W.ent("foe");
      K.gauge = api.GAUGE_MAX; api.useUlt(K, 0);
      self.throwChain(W, A, K.x, K.y);
      self.untilCaught(W, 4);
      if (!(self.lost(K) < ULT.hkDmg) || !K.hookPull) bad.push("기사 피해 " + self.lost(K));
      var W2 = self.duel("practice", 450, 340, 450, 800, "giant"), A2 = W2.ent("wr"), Gi = W2.ent("foe");
      Gi.buffUntil = W2.t() + ULT.gjDur - 1;
      self.throwChain(W2, A2, Gi.x, Gi.y);
      self.untilCaught(W2, 4);
      if (!(self.lost(Gi) < ULT.hkDmg) || !Gi.hookPull) bad.push("거신 피해 " + self.lost(Gi));
      self.verdict(done, bad, "기사 " + self.lost(K) + "·거신 " + self.lost(Gi) + " 피해, 모두 끌림");
    });
    run(G, "클레릭 요한계시록·검무희 칼날 폭풍·창술사 꿰뚫기 준비·궁수 난사가 끊기는가", function (done) {
      var bad = [];
      [["cleric", function (T, t) { return T.isRevealing(t); }], ["dancer", function (T, t) { return T.isBladeStorming(t); }], ["lancer", function (T) { return !!T.lance; }], ["ranger", function (T) { return !!T.volley; }]].forEach(function (c) {
        var W = self.duel("practice", 450, 340, 450, 800, c[0]), A = W.ent("wr"), T = W.ent("foe");
        self.throwChain(W, A, T.x, T.y);
        W.step(ULT.hkWind - 8);
        T.gauge = api.GAUGE_MAX; api.useUlt(T, 0);
        T.shield = false;
        if (!c[1](T, W.t())) { if (c[0] !== "ranger") bad.push(c[0] + " 스킬이 시작되지 않음"); T.volley = { until: W.t() + 3000 }; }
        self.untilCaught(W, 4);
        W.frame(4);
        if (c[1](T, W.t())) bad.push(c[0] + " 끊기지 않음");
      });
      self.verdict(done, bad, "넷 다 끊김");
    });
    run(G, "연습 봇: 끌린 뒤 제자리 복귀가 끌기 중에 끼어들지 않는가", function (done) {
      var bad = [], W = self.duel("practice", 450, 340, 450, 800, "dummy"), A = W.ent("wr"), T = W.ent("foe");
      W.frame(FRAME, true);
      self.throwChain(W, A, T.x, T.y);
      for (var ms = 0; ms < 1000 && !T.hookPull; ms += 4) W.frame(4, true);
      if (!T.hookPull) bad.push("안 끌림");
      var last = T.y;
      for (var m2 = 0; m2 < 1500 && T.hookPull; m2 += FRAME) { W.frame(FRAME, true); if (T.y > last + 0.01) bad.push("끌리는 중 되돌아감"); last = T.y; }
      var end = T.y;
      W.step(ULT.hkAfterStunMs - 20);
      if (Math.abs(T.y - end) > 0.01) bad.push("기절 중 복귀");
      self.verdict(done, bad, "끌리는 중·기절 중 복귀 없음");
    });
    run(G, "경기가 끝나면 끌기·묶임·사슬 그림이 남지 않는가", function (done) {
      var bad = [], s = pulled("practice", 450, 340, 450, 900), W = s.W;
      W.room.status = "ended";
      W.frame(FRAME);
      if (s.T.hookPull) bad.push("끌기가 남음");
      if (s.A.hookRootUntil) bad.push("묶임이 남음");
      W.step(1500);
      if (api.FIELD.hooks.length) bad.push("사슬 그림 " + api.FIELD.hooks.length + "개가 남음");
      self.verdict(done, bad, "모두 정리됨");
    });
    run(G, "시전자 묶임은 적중 신호가 오지 않아도 풀리는가", function (done) {
      var bad = [], realOnHit = api.onHit;
      api.onHit = function (snap) { if (snap.val().hk == null) realOnHit(snap); };
      try {
        var W = self.duel("practice", 450, 340, 450, 800), A = W.ent("wr"), T = W.ent("foe");
        self.throwChain(W, A, T.x, T.y);
        var until = A.hookRootUntil;
        W.step(until - W.t() + 10);
        if (api.speedOf(A) === 0) bad.push("묶임이 안 풀림");
      } finally { api.onHit = realOnHit; }
      self.verdict(done, bad, "비행 시간 뒤 풀림");
    });
  }

  registerBasic() {
    var self = this, api = this.api, run = this.kit.run, G = WraithTests.GROUP, FRAME = this.kit.FRAME, C = api.CHARS.wraith, y = WraithTests.OPEN_Y;
    function strike(W) { W.step(C.windup + 8, 4); }
    run(G, "기본 공격: 거리 " + C.range + " 의 적이 " + C.dmg + " 을 받고, 닿지 않는 거리의 적은 맞지 않으며, 여럿이 맞아도 게이지는 한 번만 오르는가", function (done) {
      var bad = [], W = self.scene("practice", [{ id: "wr", team: "blue", char: "wraith", x: 150, y: y, slot: 1 }, { id: "n", x: 300, y: y, slot: 1 }, { id: "f", x: 450, y: y, slot: 2 }, { id: "o", x: 150 + C.range + api.BODY_R + 6, y: y + 120, slot: 3 }]), A = W.ent("wr");
      A.gauge = 0; api.fireBasic(A, 0);
      strike(W);
      if (self.lost(W.ent("n")) !== C.dmg || self.lost(W.ent("f")) !== C.dmg) bad.push("피해 " + self.lost(W.ent("n")) + "·" + self.lost(W.ent("f")));
      if (self.lost(W.ent("o"))) bad.push("바깥 적이 맞음");
      if (A.gauge !== api.roleGauge("wraith")) bad.push("게이지 " + A.gauge);
      var W2 = self.duel("practice", 150, y, 150 + C.range + api.BODY_R + 4, y), A2 = W2.ent("wr");
      api.fireBasic(A2, 0); strike(W2);
      if (self.lost(W2.ent("foe"))) bad.push("거리 밖 적이 맞음");
      self.verdict(done, bad, "둘 다 " + C.dmg + ", 게이지 +" + A.gauge);
    });
    run(G, "기본 공격 폭 " + C.width + " 경계: 옆으로 닿는 적은 맞고 벗어난 적은 맞지 않는가", function (done) {
      var bad = [], reach = C.width / 2 + api.BODY_R;
      var W = self.duel("practice", 150, y, 300, y + reach - 2), A = W.ent("wr");
      api.fireBasic(A, 0); strike(W);
      if (!self.lost(W.ent("foe"))) bad.push("안쪽 적이 안 맞음");
      var W2 = self.duel("practice", 150, y, 300, y + reach + 2), A2 = W2.ent("wr");
      api.fireBasic(A2, 0); strike(W2);
      if (self.lost(W2.ent("foe"))) bad.push("바깥 적이 맞음");
      self.verdict(done, bad, "경계 ±" + reach);
    });
    run(G, "공격 간격이 실제 1.5초이고, 대기 중 두 번째 공격이 나가지 않는가", function (done) {
      var bad = [], W = self.duel("practice", 150, y, 300, y), A = W.ent("wr");
      api.fireBasic(A, 0);
      var gap = (A.cdUntil - W.t()) / api.timeScale() / 1000;
      if (Math.abs(gap - 1.5) > 0.001) bad.push("간격 " + gap);
      if (A.cdUntil <= A.windUntil) bad.push("대기보다 간격이 짧음");
      W.step(C.cd + 50);
      var hits = W.log.filter(function (p) { return p.path === "meleeHits" && !p.v.zone && p.v.owner === "wr"; }).length;
      if (hits !== 1) bad.push("타격 " + hits + "번");
      self.verdict(done, bad, "간격 " + gap.toFixed(2) + "초, 타격 1번");
    });
    run(G, "기본 공격: 벽 뒤는 맞지 않고 강 건너는 맞으며, 아군·보호 중인 적은 영향이 없고, 그림 길이가 벽에서 줄어든 길이와 같은가", function (done) {
      var bad = [], W = self.duel("testfield", 200, 350, 200, 100), A = W.ent("wr"), up = -Math.PI / 2;
      api.fireBasic(A, up); strike(W);
      if (self.lost(W.ent("foe"))) bad.push("벽 뒤 적이 맞음");
      var hit = W.log.filter(function (p) { return p.path === "meleeHits" && !p.v.zone && p.v.owner === "wr"; })[0].v;
      if (!(hit.len < C.range)) bad.push("길이가 줄지 않음 " + hit.len);
      var slam = api.FIELD.slams[0];
      if (!slam || slam.d.len !== hit.len) bad.push("그림 길이 " + (slam && slam.d.len) + " / 판정 " + hit.len);
      var W2 = self.duel("testfield", 250, 576, 250, 790), A2 = W2.ent("wr");
      api.fireBasic(A2, Math.PI / 2); strike(W2);
      if (self.lost(W2.ent("foe")) !== C.dmg) bad.push("강 건너 피해 " + self.lost(W2.ent("foe")));
      var W3 = self.scene("practice", [{ id: "wr", team: "blue", char: "wraith", x: 150, y: y, slot: 1 }, { id: "al", team: "blue", x: 250, y: y, slot: 2 }, { id: "sf", x: 350, y: y, slot: 1 }]), A3 = W3.ent("wr"), S = W3.ent("sf");
      S.protectUntil = W3.t() + 5000;
      api.fireBasic(A3, 0); strike(W3);
      if (self.lost(W3.ent("al")) || self.lost(S)) bad.push("아군·보호 중인 적이 맞음");
      self.verdict(done, bad, "벽에서 길이 " + hit.len + "·강 건너 맞음");
    });
    run(G, "대기 0.25초: 누른 직후에는 피해가 없고 대기 중 멈춰 있으며, 판정은 누른 순간의 자리·방향이고, 기절이 없는가", function (done) {
      var bad = [], W = self.duel("practice", 150, y, 300, y), A = W.ent("wr"), T = W.ent("foe");
      api.fireBasic(A, 0);
      W.step(C.windup - 8, 4);
      if (self.lost(T)) bad.push("대기 중 피해");
      if (api.speedOf(A) !== 0) bad.push("대기 중 움직임");
      W.step(16, 4);
      if (self.lost(T) !== C.dmg) bad.push("대기 뒤 피해 " + self.lost(T));
      if (api.stunned(T, W.t())) bad.push("기절이 붙음");
      var W2 = self.scene("practice", [{ id: "wr", team: "blue", char: "wraith", x: 150, y: y, slot: 1 }, { id: "out", x: 300, y: y, slot: 1 }, { id: "in", x: 300, y: y + 300, slot: 2 }]), A2 = W2.ent("wr");
      api.fireBasic(A2, 0);
      W2.frame(4);
      W2.ent("out").y = y + 300; W2.ent("in").y = y;
      A2.angle = Math.PI;
      strike(W2);
      if (self.lost(W2.ent("out"))) bad.push("벗어난 적이 맞음");
      if (self.lost(W2.ent("in")) !== C.dmg) bad.push("들어온 적이 안 맞음");
      self.verdict(done, bad, "대기 뒤 " + C.dmg + ", 자리·방향 고정, 기절 없음");
    });
    run(G, "대기 중 기절·밀림·쓰러짐이면 취소되어 피해가 없고, 대기 중 스킬을 쓰면 두 공격이 겹치지 않는가", function (done) {
      var bad = [];
      [["기절", function (A) { api.afflict(A, { stunMs: 500 }, "foe"); }], ["밀림", function (A) { A.x += 10; }], ["쓰러짐", function (A) { api.damage(A, 99999, "foe", false, null); }]].forEach(function (c) {
        var W = self.duel("practice", 150, y, 300, y), A = W.ent("wr"), T = W.ent("foe");
        api.fireBasic(A, 0);
        W.frame(4);
        c[1](A);
        W.step(C.windup + 50, 4);
        if (self.lost(T)) bad.push(c[0] + " 피해가 들어감");
        if (A.lance || A.windUntil) bad.push(c[0] + " 대기 상태가 남음");
      });
      var W = self.duel("practice", 150, y, 300, y), A = W.ent("wr"), T = W.ent("foe");
      api.fireBasic(A, 0);
      W.frame(4);
      self.throwChain(W, A, 300, y);
      if (A.lance || A.windUntil) bad.push("스킬을 썼는데 대기가 남음");
      self.untilCaught(W, 4);
      if (self.lost(T) !== api.ULT.hkDmg) bad.push("겹침: 피해 " + self.lost(T));
      self.verdict(done, bad, "모두 취소, 스킬 피해만 " + self.lost(T));
    });
    [["wraith", "사슬 망령"], ["blacksmith", "대장장이"]].forEach(function (c) {
      [16, 33, 50].forEach(function (frame) {
        run(G, c[1] + " 기본 공격 뒤 이동 키를 계속 눌러도 타격까지 움직이지 않고 피해가 들어가는가(" + frame + "ms 프레임)", function (done) {
          var bad = [], stats = api.CHARS[c[0]];
          api.MATCH.stateByKey = {};
          self.kit.withMe([self.kit.meEntry(c[0], "blue", 300, 575), { id: "foe", team: "red", char: "guardian", x: 400, y: 575, slot: 1 }], function (W, me) {
            var T = W.ent("foe"), x0 = me.x, y0 = me.y;
            api.fireBasic(me, 0);
            self.kit.moveKeys(true);
            for (var ms = 0; ms < stats.windup + frame * 2; ms += frame) {
              W.frame(frame);
              if (self.lost(T)) break;
              if (Math.hypot(me.x - x0, me.y - y0) > 0.01) bad.push("타격 전에 움직임 " + Math.round(ms) + "ms");
            }
            self.kit.moveKeys(false);
            if (!self.lost(T)) bad.push("피해가 들어가지 않음");
            if (bad.length > 3) bad.length = 3;
          });
          self.verdict(done, bad, "타격까지 제자리, 피해 들어감");
        });
      });
    });
    run(G, "창술사 꿰뚫기도 준비 뒤 이동 키를 눌러도 취소되지 않는가(33ms 프레임)", function (done) {
      var bad = [];
      api.MATCH.stateByKey = {};
      self.kit.withMe([self.kit.meEntry("lancer", "blue", 300, 575, { gauge: api.GAUGE_MAX }), { id: "foe", team: "red", char: "guardian", x: 450, y: 575, slot: 1 }], function (W, me) {
        var T = W.ent("foe");
        api.useUlt(me, 0);
        self.kit.moveKeys(true);
        for (var ms = 0; ms < api.ULT.lnWind + 100; ms += 33) W.frame(33);
        self.kit.moveKeys(false);
        if (!self.lost(T)) bad.push("꿰뚫기가 취소됨");
      });
      self.verdict(done, bad, "준비 뒤 타격");
    });
    run(G, "내려치기 이펙트: 사슬이 땅에 닿으면 균열·먼지·파편·불티가 생기고, 물 위에는 균열이 없으며, 끝나면 남지 않는가", function (done) {
      var bad = [], W = self.duel("testfield", 250, 560, 250, 900), A = W.ent("wr"), view = api.HOOK_VIEW, B = api.ChainSlamBurst;
      api.fireBasic(A, Math.PI / 2); strike(W);
      var s = api.FIELD.slams[0];
      view.render(W.t(), Date.now());
      if (s.burst) bad.push("땅에 닿기 전에 터짐");
      W.step(api.ULT.hkWind * 0.4, 4);
      view.render(W.t(), Date.now());
      var burst = s.burst;
      if (!burst || !burst.group.parent) bad.push("이펙트가 안 생김");
      else {
        if (burst.dust.length !== B.DUST_COUNT || burst.bits.length !== B.BITS_COUNT || burst.embers.length !== B.EMBER_COUNT) bad.push("입자 수 어긋남");
        var m = new api.THREE.Matrix4(), wetCrack = 0, dryCrack = 0;
        for (var i = 0; i < burst.crackMesh.count; i++) {
          burst.crackMesh.getMatrixAt(i, m);
          var empty = Math.abs(m.elements[0]) + Math.abs(m.elements[1]) + Math.abs(m.elements[2]) < 1e-6, y = m.elements[14];
          if (y > 600 && y < 750 && !empty) wetCrack++;
          if (!empty) dryCrack++;
        }
        if (wetCrack) bad.push("물 위 균열 " + wetCrack + "개");
        if (!dryCrack) bad.push("땅 균열이 없음");
        burst.crackMesh.getMatrixAt(burst.crackMesh.count - 1, m);
        var along = (m.elements[0] * Math.cos(burst.d.angle) + m.elements[2] * Math.sin(burst.d.angle)) / (Math.hypot(m.elements[0], m.elements[1], m.elements[2]) || 1);
        if (Math.abs(along) < 0.9) bad.push("균열이 공격 방향과 어긋남 " + along.toFixed(2));
        if (burst.crackMesh.count > 5) bad.push("균열이 너무 많음 " + burst.crackMesh.count);
      }
      W.step(api.ULT.hkWind * 4, 16);
      view.render(W.t(), Date.now());
      if (api.FIELD.slams.length) bad.push("목록이 남음");
      if (burst && burst.group.parent) bad.push("그림이 남음");
      self.verdict(done, bad, "균열·먼지·파편·불티 후 정리");
    });
    run(G, "대장장이 타격 이펙트: 기본 공격 타격 때만 재사용 폭발 그림이 생기고, 옛 입자 그림은 안 만들며, 끝나면 남지 않는가", function (done) {
      var bad = [], W = self.scene("testfield", [{ id: "bs", team: "blue", char: "blacksmith", x: 450, y: 675, slot: 1 }, { id: "foe", char: "dummy", x: 450, y: 1000, slot: 1 }]), A = W.ent("bs"), B = api.HammerBasicBlast;
      var isHammerHit = function (blast) { return blast instanceof B; };
      api.fireBasic(A, Math.PI / 2);
      if (api.FIELD.impactBlasts.some(isHammerHit)) bad.push("대기 표시 때 터짐");
      W.step(api.CHARS.blacksmith.windup + 100, 16);
      if (!api.FIELD.impactBlasts.some(isHammerHit)) bad.push("타격 때 이펙트가 안 생김");
      if (api.FIELD.hammerStrikes.length) bad.push("옛 입자 그림이 생김");
      W.step(B.LIFE_SEC * 1000 + 100, 16);
      if (api.FIELD.impactBlasts.some(isHammerHit)) bad.push("목록이 남음");
      self.verdict(done, bad, "타격 때 재사용 폭발, 끝나면 정리");
    });
  }

  registerPassiveAndCard() {
    var self = this, api = this.api, run = this.kit.run, G = WraithTests.GROUP, FRAME = this.kit.FRAME, ULT = api.ULT, TICK = api.TIMESCALE.regenTickMs;
    run(G, "패시브: 실제 3초에 3, 10초에 10, 그 뒤 10 을 넘지 않고, 프레임 간격이 달라도 같은가", function (done) {
      var bad = [], W = self.duel("practice", 100, 700, 800, 1000), A = W.ent("wr");
      A.gauge = 0;
      W.step(TICK * 3 + FRAME * 2);
      if (A.gauge !== 3) bad.push("3초 " + A.gauge);
      W.step(TICK * 7);
      if (A.gauge !== 10) bad.push("10초 " + A.gauge);
      W.step(TICK * 5);
      if (A.gauge !== api.GAUGE_MAX) bad.push("상한 " + A.gauge);
      [8, 33, 100].forEach(function (frame) {
        var W2 = self.duel("practice", 100, 700, 800, 1000), A2 = W2.ent("wr");
        A2.gauge = 0;
        W2.step(TICK * 4 + frame * 2, frame);
        if (A2.gauge !== 4) bad.push(frame + "ms 프레임 " + A2.gauge);
      });
      self.verdict(done, bad, "3·10·상한 10, 프레임 무관");
    });
    run(G, "패시브: 기절·묶임 중에도 오르고, 스킬을 쓰면 0 이 되어 1초 뒤부터 오르며, 쓰러진 동안 멈췄다 부활 1초 뒤 다시 오르는가", function (done) {
      var bad = [], W = self.duel("practice", 100, 700, 800, 1000), A = W.ent("wr");
      A.gauge = 0;
      api.afflict(A, { stunMs: TICK * 3 }, "foe");
      W.step(TICK * 2 + FRAME * 2);
      if (A.gauge !== 2) bad.push("기절 중 " + A.gauge);
      W.step(TICK * 2);
      self.throwChain(W, A, 800, 1000);
      if (A.gauge !== 0) bad.push("쓰는 순간 " + A.gauge);
      W.step(TICK - 10);
      if (A.gauge !== 0) bad.push("1초 전 " + A.gauge);
      W.step(20);
      if (A.gauge !== 1) bad.push("1초 뒤 " + A.gauge);
      api.damage(A, 99999, "foe", false, null);
      var g = A.gauge;
      W.step(TICK * 2);
      if (A.gauge !== g) bad.push("쓰러진 동안 오름 " + A.gauge);
      W.step(api.RESPAWN_MS - TICK * 2 + FRAME * 2);
      var revived = A.gauge;
      if (!A.alive) bad.push("부활 안 됨");
      W.step(TICK - FRAME * 3);
      if (A.gauge !== revived) bad.push("부활 1초 전 오름");
      W.step(FRAME * 4);
      if (A.gauge !== revived + 1) bad.push("부활 1초 뒤 " + A.gauge);
      self.verdict(done, bad, "기절 중 상승·0 뒤 1초·부활 뒤 1초");
    });
    run(G, "패시브: 맡은 기기에서만 오르고 다른 캐릭터의 게이지를 바꾸지 않는가", function (done) {
      var bad = [], W = self.duel("practice", 100, 700, 800, 1000), A = W.ent("wr"), T = W.ent("foe");
      A.gauge = 0; T.gauge = 0;
      W.room.host = "다른기기";
      W.step(TICK * 3);
      if (A.gauge !== 0) bad.push("맡지 않은 기기에서 오름 " + A.gauge);
      W.room.host = api.myId;
      W.step(TICK * 3);
      if (T.gauge !== 0) bad.push("다른 캐릭터 게이지 " + T.gauge);
      if (!(A.gauge >= 2)) bad.push("맡은 기기에서 안 오름 " + A.gauge);
      self.verdict(done, bad, "맡은 기기만, 다른 캐릭터 그대로");
    });
    run(G, "카드 설명: undefined·NaN 없이 숫자가 STATS·ULT 와 같은가", function (done) {
      var bad = [], C = api.CHARS.wraith, text = api.basicDesc("wraith") + " / " + api.passiveDesc("wraith") + " / " + api.ultDesc("wraith") + " / " + api.statTable("wraith");
      if (/undefined|NaN/.test(text)) bad.push("undefined·NaN");
      [String(C.range), String(C.width), "0.25초", String(C.dmg), String(ULT.hkRange), String(ULT.hkDmg), "0.5초", "1초마다 스킬 게이지 " + ULT.hkPassiveGauge + " 회복"].forEach(function (want) { if (text.indexOf(want) < 0) bad.push("없음: " + want); });
      self.verdict(done, bad, api.ultDesc("wraith"));
    });
    run(G, "통계: 사슬 피해는 스킬 피해로, 끌린 시간 전체가 기절 시간으로 들어가는가", function (done) {
      var bad = [], W = self.duel("practice", 450, 340, 450, 900), A = W.ent("wr"), T = W.ent("foe");
      self.throwChain(W, A, T.x, T.y);
      self.untilCaught(W, 4);
      var hit = W.log.filter(function (p) { return p.path === "hits/wr" && p.v.d; })[0], total = T.stunUntil - W.t();
      if (!hit || hit.v.u !== "hook" || hit.v.b) bad.push("스킬 피해 표시 어긋남 " + JSON.stringify(hit && hit.v));
      var dealt = A.stunDealt * 1000;
      if (Math.abs(dealt - total) > 40) bad.push("기절 기록 " + dealt.toFixed(0) + " / 기절 " + total.toFixed(0));
      if (A.dmg !== ULT.hkDmg) bad.push("피해 기록 " + A.dmg);
      self.verdict(done, bad, "스킬 피해 " + A.dmg + ", 기절 기록 게임 " + dealt.toFixed(0) + "ms");
    });
  }

  registerAi() {
    var self = this, api = this.api, run = this.kit.run, G = WraithTests.GROUP, ULT = api.ULT;
    run(G, "AI: 사거리 안의 적에게 스킬을 쓰는가", function (done) {
      var bad = [], W = self.duel("practice", 450, 340, 450, 800, "dummy"), A = W.ent("wr");
      A.gauge = api.GAUGE_MAX;
      for (var ms = 0; ms < 2500 && !self.hookShots(W).length; ms += 33) W.frame(33, true);
      if (!self.hookShots(W).length) bad.push("스킬을 안 씀");
      self.verdict(done, bad, "거리 안에서 사용");
    });
    run(G, "AI: 끌리는 거리가 " + ULT.hkBotMinPull + " 미만인 적(강 건너)에게는 스킬을 쓰지 않는가", function (done) {
      var bad = [], W = self.duel("testfield", 300, 576, 300, 800, "dummy"), A = W.ent("wr"), T = W.ent("foe"), type = api.CHAR_TYPES.of("wraith");
      if (type.botUltAllowed(A, T)) bad.push("강 건너 적을 허용");
      A.gauge = api.GAUGE_MAX;
      for (var ms = 0; ms < 1000; ms += 33) { A.x = 300; A.y = 576; W.frame(33, true); }
      if (self.hookShots(W).length) bad.push("강 건너 적에게 사용");
      A.x = 200; A.y = 350; T.x = 200; T.y = 560;
      T.home = { x: 200, y: 560 };
      if (!type.botUltAllowed(A, T)) bad.push("같은 쪽 적을 막음");
      self.verdict(done, bad, "강 건너 사용 안 함");
    });
    run(G, "AI: 기본 공격 사거리 " + api.CHARS.wraith.range + " 을 쓰도록 붙는 거리가 맞는가", function (done) {
      var bad = [], W = self.duel("practice", 300, 700, 700, 700, "dummy"), A = W.ent("wr");
      var first = null;
      for (var ms = 0; ms < 6000 && first === null; ms += 33) {
        A.gauge = 0;
        W.frame(33, true);
        if (W.log.some(function (p) { return p.path === "meleeHits" && p.v.zone && p.v.owner === "wr"; })) first = Math.abs(W.ent("foe").x - A.x);
      }
      if (first === null || first < 150 || first > api.CHARS.wraith.range + api.BODY_R) bad.push("처음 공격 거리 " + first);
      self.verdict(done, bad, "처음 공격 거리 " + Math.round(first));
    });
  }

  registerNetwork() {
    var self = this, api = this.api, run = this.kit.run, G = WraithTests.GROUP, FRAME = this.kit.FRAME, ULT = api.ULT;
    function effectSnap(key, v) { return { key: key, val: function () { return JSON.parse(JSON.stringify(v)); }, ref: { parent: { key: "effects" } } }; }
    run(G, "맞는 쪽 기기만 위치를 움직이고, 다른 기기는 상태를 받아 같은 곳으로 오는가", function (done) {
      var bad = [], before = api.setMyId("wr");
      try {
        var W = self.duel("practice", 450, 340, 450, 800), A = W.ent("wr"), T = W.ent("foe"), far = self.duel("practice", 450, 340, 450, 800);
        var mirror = far.ent("foe"), mirrorA = far.ent("wr");
        self.throwChain(far, mirrorA, mirror.x, mirror.y);
        self.untilCaught(far, 4);
        self.untilArrived(far, mirror, FRAME);
        var wanted = { x: mirror.x, y: mirror.y }, packed = api.packState(mirror).split(",");
        if (+packed[0] !== Math.round(wanted.x) || +packed[1] !== Math.round(wanted.y)) bad.push("상태 문자열 위치 " + packed[0] + "," + packed[1]);
        var W2 = self.duel("practice", 450, 340, 450, 800), A2 = W2.ent("wr"), T2 = W2.ent("foe");
        delete api.MATCH.bots.foe; delete T2.bot; api.MATCH.remotes.foe = T2; api.MATCH.bots.wr.bot = null; delete api.MATCH.bots.wr; api.MATCH.me = A2;
        W2.room.host = "다른기기";
        api.MATCH.stateByKey[api.stKey("red", 1)] = api.packState(T2);
        self.throwChain(W2, A2, 450, 800);
        var y0 = T2.y;
        for (var ms = 0; ms < 700; ms += FRAME) { api.MATCH.stateByKey[api.stKey("blue", 1)] = api.packState(A2); W2.frame(FRAME); }
        if (T2.hookPull) bad.push("다른 기기의 대상이 직접 끌림");
        if (Math.abs(T2.y - y0) > 0.5) bad.push("다른 기기의 대상이 움직임 " + T2.y);
        api.MATCH.stateByKey[api.stKey("red", 1)] = packed.join(",");
        for (var m2 = 0; m2 < 800; m2 += FRAME) W2.frame(FRAME);
        if (Math.abs(T2.y - Math.round(wanted.y)) > 2) bad.push("상태를 받은 뒤 위치 " + T2.y.toFixed(1));
      } finally { api.MATCH.me = null; api.setMyId(before); }
      self.verdict(done, bad, "받은 상태로만 움직임");
    });
    run(G, "대상이 방장 기기의 AI 여도, 내 캐릭터여도 같은 결과가 나오는가", function (done) {
      var bad = [], before = api.setMyId("foe");
      try {
        var W = self.duel("testfield", 380, 560, 476, 790), A = W.ent("wr"), T = W.ent("foe");
        delete T.bot; delete api.MATCH.bots.foe; api.MATCH.me = T;
        W.room.host = "foe";
        self.throwChain(W, A, T.x, T.y);
        self.untilCaught(W, 4);
        self.untilArrived(W, T, FRAME);
        if (Math.abs(T.x - 424) > 1 || Math.abs(T.y - 665.4) > 1) bad.push("내 캐릭터 끝 (" + T.x.toFixed(1) + "," + T.y.toFixed(1) + ")");
      } finally { api.MATCH.me = null; api.setMyId(before); }
      self.verdict(done, bad, "경로 표와 같음");
    });
    run(G, "사슬 효과가 늦게 오거나 두 번 와도 그림이 하나이고 오류가 없는가", function (done) {
      var bad = [], W = self.duel("practice", 450, 340, 450, 700), t = W.t();
      api.onEffect(effectSnap("h1", { type: "hook", owner: "wr", tgt: "foe", createdAt: t, pullMs: 300, kind: "full" }));
      api.onEffect(effectSnap("h1", { type: "hook", owner: "wr", tgt: "foe", createdAt: t, pullMs: 300, kind: "full" }));
      api.onEffect(effectSnap("h2", { type: "hook", owner: "wr", tgt: "foe", createdAt: t, pullMs: 300, kind: "full" }));
      if (api.FIELD.hooks.length !== 1) bad.push("그림 " + api.FIELD.hooks.length + "개");
      W.step(400);
      if (api.FIELD.hooks.length) bad.push("끝난 뒤에도 남음");
      api.onEffect(effectSnap("h3", { type: "hook", owner: "wr", tgt: "foe", createdAt: W.t() - 5000, pullMs: 300, kind: "full" }));
      if (api.FIELD.hooks.length) bad.push("늦은 효과가 그려짐");
      self.verdict(done, bad, "하나만, 늦은 것은 무시");
    });
    run(G, "시전자가 방을 나가면 대상은 멈추고 사슬 그림이 사라지는가", function (done) {
      var bad = [], W = self.duel("practice", 450, 340, 450, 900), A = W.ent("wr"), T = W.ent("foe");
      self.throwChain(W, A, T.x, T.y);
      self.untilCaught(W, 4);
      W.step(80);
      delete api.MATCH.bots.wr; delete api.players().wr;
      W.frame(FRAME);
      var y = T.y;
      if (T.hookPull) bad.push("끌기가 남음");
      W.step(100);
      if (Math.abs(T.y - y) > 0.01) bad.push("멈추지 않음");
      if (api.FIELD.hooks.length) bad.push("그림이 남음");
      self.verdict(done, bad, "멈춤·그림 없음");
    });
    run(G, "사슬 효과를 받으면 사슬·고리 그림을 만들고, 끝나거나 대상이 쓰러지면 남기지 않는가", function (done) {
      var bad = [], view = api.HOOK_VIEW;
      [["끝남", function () {}], ["대상 쓰러짐", function (W, T) { api.damage(T, 99999, "wr", false, null); }]].forEach(function (c) {
        var W = self.duel("practice", 450, 340, 450, 900), A = W.ent("wr"), T = W.ent("foe");
        self.throwChain(W, A, T.x, T.y);
        self.untilCaught(W, 4);
        view.render(W.t(), Date.now());
        var h = api.FIELD.hooks[0], vis = h && h.vis, group = vis && vis.group;
        if (!vis || !group.parent || !vis.wrap || !vis.links.mesh.count) bad.push(c[0] + " 그림이 안 생김");
        c[1](W, T);
        W.step(1200);
        view.render(W.t(), Date.now());
        if (group && group.parent) bad.push(c[0] + " 그림이 남음");
        if (api.FIELD.hooks.length) bad.push(c[0] + " 목록이 남음");
      });
      self.verdict(done, bad, "만들고 지움");
    });
  }
}

class BannerBearerTests {
  static GROUP = "선봉장";
  static Y = 700;
  constructor(api, kit) { this.api = api; this.kit = kit; }
  scene(list) {
    this.api.MATCH.stateByKey = {};
    return this.kit.world("practice", list.map(function (e, i) { return Object.assign({ team: "red", char: "guardian", slot: (i % 3) + 1, y: BannerBearerTests.Y }, e); }));
  }
  squad(extra) {
    return this.scene([{ id: "bn", team: "blue", char: "bearer", x: 300, slot: 1 }].concat(extra || []));
  }
  stance(W) { var B = W.ent("bn"); B.gauge = this.api.GAUGE_MAX; this.api.useUlt(B, 0); return B; }
  lost(E) { return E.maxHp - E.hp; }
  creditHits(W) { return W.log.filter(function (p) { return p.path === "hits/bn" && (p.v.bk || p.v.bd); }); }
  verdict(done, bad, okText) { done(bad.length ? "fail" : "pass", bad.length ? bad.slice(0, 6).join(" / ") : okText); }
  register() {
    this.registerPassive();
    this.registerStance();
    this.registerDamage();
    this.registerStats();
    this.registerLedger();
    this.registerAssistCardAi();
  }
  registerPassive() {
    var self = this, api = this.api, run = this.kit.run, G = BannerBearerTests.GROUP, ULT = api.ULT;
    run(G, "패시브: 반경 " + ULT.bnMarchR + " 안의 아군·본인은 빨라지고 밖은 그대로이며, 쓰러지면 사라지고 둔화는 곱해지는가", function (done) {
      var bad = [], W = self.squad([{ id: "near", team: "blue", char: "knight", x: 300 + ULT.bnMarchR - 5, slot: 2 }, { id: "far", team: "blue", char: "guardian", x: 300 + ULT.bnMarchR + 5, slot: 3 }, { id: "foe", char: "knight", x: 320, slot: 1 }]);
      var B = W.ent("bn"), near = W.ent("near"), far = W.ent("far"), foe = W.ent("foe"), plus = ULT.bnMarchSpeed;
      if (Math.abs(api.speedOf(B) - (api.CHARS.bearer.speed + plus)) > 1e-6) bad.push("본인 " + api.speedOf(B));
      if (Math.abs(api.speedOf(near) - (api.CHARS.knight.speed + plus)) > 1e-6) bad.push("안쪽 아군 " + api.speedOf(near));
      if (Math.abs(api.speedOf(far) - api.CHARS.guardian.speed) > 1e-6) bad.push("바깥 아군 " + api.speedOf(far));
      if (Math.abs(api.speedOf(foe) - api.CHARS.knight.speed) > 1e-6) bad.push("상대 " + api.speedOf(foe));
      if (Math.abs(api.BANNER_AURA.speedBonusFor({ minion: true, team: "blue", x: 300, y: BannerBearerTests.Y }, W.t()) - plus) > 1e-6) bad.push("해골 병사에게 안 됨");
      api.afflict(near, { slowMs: 5000, slowMul: 0.5 }, "foe");
      if (Math.abs(api.speedOf(near) - (api.CHARS.knight.speed + plus) * 0.5) > 1e-6) bad.push("둔화 " + api.speedOf(near));
      B.alive = false;
      if (Math.abs(api.speedOf(far) - api.CHARS.guardian.speed) > 1e-6 || api.BANNER_AURA.speedBonusFor(near, W.t())) bad.push("쓰러진 뒤에도 남음");
      self.verdict(done, bad, "실제 이동속도 +" + Math.round(plus * api.timeScale()));
    });
    run(G, "해골 병사: 반경 안이면 진군으로 빨라지고, 전투태세의 받는 피해 감소와 주는 피해 증가를 해골 위치로 받는가", function (done) {
      var bad = [], W = self.squad([{ id: "nc", team: "blue", char: "necro", x: 320, slot: 2 }, { id: "foe", team: "red", char: "knight", x: 700 }]), N = W.ent("nc"), foe = W.ent("foe"), far = ULT.bnR + 100;
      N.gauge = api.GAUGE_MAX; api.useUlt(N, 0);
      W.step(api.ULT.smRiseMs + 100);
      var m = N.minions[0]; m.x = 340; m.y = BannerBearerTests.Y; m.cdUntil = Infinity;
      N.minions.forEach(function (o, i) { if (i) o.alive = false; });
      var plus = api.BANNER_AURA.speedBonusFor(m, W.t());
      if (Math.abs(plus - ULT.bnMarchSpeed) > 1e-6) bad.push("진군 " + plus);
      if (api.BANNER_AURA.speedBonusFor({ minion: true, team: "blue", x: 300 + far, y: BannerBearerTests.Y }, W.t())) bad.push("반경 밖 해골이 빨라짐");
      self.stance(W);
      var hp = m.hp;
      api.damage(m, 50, "foe", false, "skill");
      if (hp - m.hp !== Math.round(50 * ULT.bnDef)) bad.push("받는 피해 " + (hp - m.hp));
      var near = api.BANNER_AURA.dealtBoost(foe, 10, "nc", null, W.t(), { x: m.x, y: m.y });
      if (!near || near.amount !== Math.round(10 * ULT.bnAtk)) bad.push("주는 피해 " + (near && near.amount));
      N.x = 300 + far;
      if (!api.BANNER_AURA.dealtBoost(foe, 10, "nc", null, W.t(), { x: m.x, y: m.y })) bad.push("네크로가 멀면 해골도 안 오름");
      if (api.BANNER_AURA.dealtBoost(foe, 10, "nc", null, W.t(), { x: 300 + far, y: BannerBearerTests.Y })) bad.push("반경 밖 해골이 오름");
      self.verdict(done, bad, "진군·받는 피해·주는 피해 모두 해골 위치로 적용");
    });
    run(G, "패시브: 연습에서 캐릭터를 바꾸거나 선봉장이 나가면 선봉장을 다시 찾는가", function (done) {
      var bad = [], W = self.squad([{ id: "al", team: "blue", char: "knight", x: 320, slot: 2 }]), al = W.ent("al"), players = api.MATCH.bots;
      if (!api.BANNER_AURA.speedBonusFor(al, W.t())) bad.push("처음에 못 찾음");
      var seats = api.playersNow ? api.playersNow() : null;
      if (seats) { seats.bn.characterType = "knight"; if (api.BANNER_AURA.speedBonusFor(al, W.t())) bad.push("캐릭터가 바뀌었는데 남음"); seats.bn.characterType = "bearer"; api.BANNER_AURA.forget(); if (!api.BANNER_AURA.speedBonusFor(al, W.t())) bad.push("다시 못 찾음"); delete seats.bn; if (api.BANNER_AURA.speedBonusFor(al, W.t())) bad.push("나갔는데 남음"); }
      self.verdict(done, bad, "다시 찾음");
    });
  }
  registerStance() {
    var self = this, api = this.api, run = this.kit.run, G = BannerBearerTests.GROUP, ULT = api.ULT;
    run(G, "전투태세: 실제 8초 뒤 꺼지고, 쓰러지면 꺼지며, 기절해도 유지되고, 그동안 게이지가 안 오르는가", function (done) {
      var bad = [], W = self.squad([{ id: "foe", x: 340, slot: 1 }]), B = self.stance(W), A = api.BANNER_AURA;
      if (Math.abs(ULT.bnDur / api.timeScale() / 1000 - 8) > 1e-6) bad.push("지속 " + ULT.bnDur);
      if (!(B.skillUntil > W.t()) || B.skillDur !== ULT.bnDur) bad.push("스킬 타이머");
      if (!A.stanceOn(B, W.t())) bad.push("켜지지 않음");
      api.afflict(B, { stunMs: 500 }, "foe");
      if (!A.stanceOn(B, W.t())) bad.push("기절로 끊김");
      var g = B.gauge; api.damage(B, 10, "foe", false, "x"); if (B.gauge !== g) bad.push("게이지 오름");
      W.step(ULT.bnDur - 100);
      if (!A.stanceOn(B, W.t())) bad.push("일찍 꺼짐");
      W.step(200);
      if (A.stanceOn(B, W.t())) bad.push("안 꺼짐");
      var W2 = self.squad([{ id: "al", team: "blue", char: "guardian", x: 320, slot: 2 }, { id: "foe", x: 340, slot: 1 }]), B2 = self.stance(W2), left = B2.buffUntil;
      B2.alive = false;
      if (B2.buffUntil !== left) bad.push("검사 전제");
      if (A.stanceOn(B2, W2.t())) bad.push("쓰러졌는데 켜짐");
      var al = W2.ent("al"); api.damage(al, 100, "foe", false, "x");
      if (self.lost(al) !== 100) bad.push("쓰러진 뒤 피해 감소 " + self.lost(al));
      self.verdict(done, bad, "8초·사망·기절·게이지");
    });
    run(G, "전투태세 그림: 깃발·파도 오라가 스킬 중에만 보이고 쓰러지면 사라지며, 바닥 테두리는 없는가", function (done) {
      var bad = [], W = self.squad([]), B = W.ent("bn"), v = api.FIGHTER_VIEW.makeVis(B, new api.THREE.Group()), rig = v.bannerRig;
      rig.update(B, W.t(), 0);
      if (rig.aura.visible) bad.push("켜기 전에 보임");
      if (rig.stanceEdge) bad.push("하늘색 테두리가 남음");
      self.stance(W); rig.update(B, W.t(), 0);
      if (!rig.aura.visible) bad.push("켜졌는데 안 보임");
      if (rig.flag && !rig.flag.visible) bad.push("깃발 안 보임");
      if (rig.aura.parent !== v.root) bad.push("오라가 몸과 함께 숨지 않음");
      B.alive = false; rig.update(B, W.t(), 0);
      if (rig.aura.visible || (rig.flag && rig.flag.visible)) bad.push("쓰러졌는데 보임");
      B.alive = true; W.step(ULT.bnDur + 10); rig.update(B, W.t(), 0);
      if (rig.aura.visible) bad.push("끝났는데 보임");
      self.verdict(done, bad, "스킬 중에만");
    });
    run(G, "전투태세 범위 원: 다른 사람 화면에서 스킬 중에 가로·세로 모두 반경의 두 배 크기로 보이는가", function (done) {
      var bad = [], W = self.squad([]), B = W.ent("bn"), v = api.FIGHTER_VIEW.makeVis(B, new api.THREE.Group()), rig = v.bannerRig;
      self.stance(W); rig.update(B, W.t(), 0);
      if (!rig.stanceRange || !rig.stanceRange.visible) bad.push("원이 안 보임");
      else {
        v.root.updateMatrixWorld(true);
        var size = new api.THREE.Box3().setFromObject(rig.stanceRange).getSize(new api.THREE.Vector3());
        if (Math.abs(size.x - ULT.bnR * 2) > 2 || Math.abs(size.z - ULT.bnR * 2) > 2) bad.push("크기 " + Math.round(size.x) + "×" + Math.round(size.z));
      }
      self.verdict(done, bad, "가로·세로 " + ULT.bnR * 2);
    });
    run(G, "클레릭 기도: 스킬 방향으로 돌아선 뒤 지속시간이 끝날 때까지 시선이 고정되는가", function (done) {
      var bad = [], W = self.squad([{ id: "cl", team: "blue", char: "cleric", x: 500, slot: 2, gauge: api.GAUGE_MAX }]), E = W.ent("cl"), type = api.CHAR_TYPES.of("cleric");
      E.gauge = api.GAUGE_MAX; E.angle = 1; api.useUlt(E, 1);
      if (!type.locksFacing(E, W.t()) || !type.holdsAim(E, W.t())) bad.push("기도 중 고정 안 됨");
      W.step(900);
      if (!type.locksFacing(E, W.t())) bad.push("시전 동작 뒤 풀림");
      W.step(3000);
      if (type.locksFacing(E, W.t()) || type.holdsAim(E, W.t())) bad.push("끝난 뒤에도 고정");
      self.verdict(done, bad, "지속시간 동안만");
    });
    run(G, "몸 오라: 반경 안의 모든 아군과 선봉장에게 나오고, 반경 밖 아군·상대에게는 안 나오며 끝나면 사라지는가", function (done) {
      var bad = [], W = self.squad([{ id: "al", team: "blue", char: "guardian", x: 300 + ULT.bnR - 5, slot: 2 }, { id: "far", team: "blue", char: "knight", x: 300 + ULT.bnR + 5, slot: 3 }, { id: "foe", x: 340, slot: 1 }]);
      self.stance(W);
      var shown = function (id) { var E = W.ent(id), v = api.FIGHTER_VIEW.makeVis(E, new api.THREE.Group()); api.BANNER_AURA.renderFollower(v, E, W.t(), 0); return { v: v, E: E, on: !!v.stanceMark && v.stanceMark.visible, glow: api.BANNER_AURA.stanceGlow(E, W.t()) }; };
      ["bn", "al"].forEach(function (id) { var s = shown(id); if (!s.on || !s.glow) bad.push(id + " 안 나옴"); });
      ["far", "foe"].forEach(function (id) { var s = shown(id); if (s.on || s.glow) bad.push(id + " 나옴"); });
      var al = shown("al"); W.step(ULT.bnDur + 10); api.BANNER_AURA.renderFollower(al.v, al.E, W.t(), 0);
      if (al.v.stanceMark.visible) bad.push("끝났는데 남음");
      self.verdict(done, bad, "반경 안 아군 모두");
    });
    run(G, "파도 오라: 고리가 중심에서 반경까지 퍼져 나가며 양 끝에서 사라지는가", function (done) {
      var bad = [], W = self.squad([]), B = W.ent("bn"), v = api.FIGHTER_VIEW.makeVis(B, new api.THREE.Group()), rig = v.bannerRig, P = api.BannerBearerRig.WAVE_PERIOD_MS, wave = rig.waves[0];
      rig.spreadWaves(P * 10);
      var small = wave.scale.x, faintStart = wave.material.opacity;
      rig.spreadWaves(P * 10 + P * 0.5);
      var middle = wave.scale.x, brightMiddle = wave.material.opacity;
      rig.spreadWaves(P * 10 + P * 0.999);
      if (!(small < middle && middle < wave.scale.x)) bad.push("퍼지지 않음 " + small + "·" + middle + "·" + wave.scale.x);
      if (wave.scale.x > ULT.bnR + 1) bad.push("반경 밖까지 나감");
      if (!(faintStart < 0.01 && wave.material.opacity < 0.01 && brightMiddle > 0.15)) bad.push("밝기 " + faintStart + "·" + brightMiddle + "·" + wave.material.opacity);
      self.verdict(done, bad, "반경 " + ULT.bnR + " 까지");
    });
    run(G, "깃발: 보는 방향을 천천히 따라가고, 스킬을 처음 켜면 바로 그 방향인가", function (done) {
      var bad = [], W = self.squad([]), B = W.ent("bn"), v = api.FIGHTER_VIEW.makeVis(B, new api.THREE.Group()), rig = v.bannerRig;
      self.stance(W); v.yaw = 1; rig.update(B, W.t(), 1000);
      if (Math.abs(rig.flagYaw - 1) > 1e-6) bad.push("처음 방향 " + rig.flagYaw);
      v.yaw = 2; rig.update(B, W.t(), 1050);
      if (!(rig.flagYaw > 1 && rig.flagYaw < 1.5)) bad.push("바로 돌아감 " + rig.flagYaw);
      for (var ms = 1100; ms < 4000; ms += 50) rig.update(B, W.t(), ms);
      if (Math.abs(rig.flagYaw - 2) > 0.01) bad.push("따라가지 못함 " + rig.flagYaw);
      self.verdict(done, bad, "따라감");
    });
    run(G, "타격 효과: 땅 갈라짐·돌·먼지 없이 황금빛 하나만 나오고 사라지는가", function (done) {
      var bad = [], glow = api.makeBannerGlow({ x: 0, y: 0, angle: 0, len: 120, width: 60, createdAt: 0 }), meshes = 0, many = 0;
      glow.group.traverse(function (o) { if (o.isMesh) meshes++; if (o.isInstancedMesh) many++; });
      if (meshes !== 1 || many) bad.push("그림 " + meshes + "·" + many);
      if (glow.mat.color.getHex() !== api.BannerBearerRig.GOLD) bad.push("색");
      glow.update(0.5);
      if (glow.mat.opacity !== 0) bad.push("안 사라짐");
      glow.dispose();
      self.verdict(done, bad, "빛 1개");
    });
  }
  registerDamage() {
    var self = this, api = this.api, run = this.kit.run, G = BannerBearerTests.GROUP, ULT = api.ULT, Y = BannerBearerTests.Y;
    run(G, "받는 피해: 100 → 80, 반경 밖·상대 팀은 100, 곱연산(기사 방어태세·거신 골렘), 기사 패시브·창술사 보호막 순서", function (done) {
      var bad = [], W = self.squad([{ id: "in", team: "blue", char: "guardian", x: 300 + ULT.bnR - 5, slot: 2 }, { id: "out", team: "blue", char: "wraith", x: 300 + ULT.bnR + 5, slot: 3 }, { id: "foe", x: 340, slot: 1 }]);
      self.stance(W);
      api.damage(W.ent("in"), 100, "zz", false, "x"); api.damage(W.ent("out"), 100, "zz", false, "x"); api.damage(W.ent("foe"), 100, "zz", false, "x");
      if (self.lost(W.ent("in")) !== 80) bad.push("안쪽 " + self.lost(W.ent("in")));
      if (self.lost(W.ent("out")) !== 100) bad.push("바깥 " + self.lost(W.ent("out")));
      if (self.lost(W.ent("foe")) !== 100) bad.push("상대 " + self.lost(W.ent("foe")));
      var W2 = self.squad([{ id: "kn", team: "blue", char: "knight", x: 320, slot: 2 }, { id: "ln", team: "blue", char: "lancer", x: 340, slot: 3 }]), kn = W2.ent("kn"), ln = W2.ent("ln");
      self.stance(W2);
      api.damage(kn, 100, "zz", false, "x");
      if (self.lost(kn) !== 78) bad.push("기사 패시브 " + self.lost(kn));
      kn.hp = kn.maxHp; kn.buffUntil = W2.t() + 1000;
      api.damage(kn, 100, "zz", false, "x");
      if (self.lost(kn) !== 26) bad.push("기사 방어태세 곱연산 " + self.lost(kn));
      ln.shield = true; api.damage(ln, 100, "zz", false, "x");
      if (self.lost(ln) || ln.shield) bad.push("창술사 보호막");
      api.damage(ln, 100, "zz", false, "x");
      if (self.lost(ln) !== 80) bad.push("보호막 뒤 " + self.lost(ln));
      var W3 = self.squad([{ id: "gi", team: "blue", char: "giant", x: 320, slot: 2 }]), gi = W3.ent("gi");
      self.stance(W3); gi.buffUntil = W3.t() + ULT.gjDur;
      api.damage(gi, 100, "zz", false, "x");
      if (self.lost(gi) !== 52) bad.push("거신 곱연산 " + self.lost(gi));
      self.verdict(done, bad, "80·78·26·52");
    });
    run(G, "주는 피해: 100 → 120, 공격자가 반경 밖이면 100, 해골 병사는 그대로, 틱 피해 적용", function (done) {
      var bad = [], W = self.squad([{ id: "al", team: "blue", char: "knight", x: 320, slot: 2 }, { id: "far", team: "blue", char: "guardian", x: 300 + ULT.bnR + 5, slot: 3 }, { id: "foe", x: 500, slot: 1 }, { id: "ne", char: "necro", x: 560, slot: 2 }]), foe = W.ent("foe"), ne = W.ent("ne");
      self.stance(W);
      api.damage(foe, 100, "al", false, "x");
      if (self.lost(foe) !== 120) bad.push("안쪽 " + self.lost(foe));
      foe.hp = foe.maxHp; api.damage(foe, 100, "far", false, "x");
      if (self.lost(foe) !== 100) bad.push("바깥 " + self.lost(foe));
      foe.hp = foe.maxHp; foe.burnUntil = W.t() + 2000; foe.burnNext = W.t() + 1; foe.burnOwner = "al"; W.frame(5);
      var tick = api.hitOverTime(api.CHARS.mage.burn, foe);
      if (self.lost(foe) !== Math.round(tick * 1.2)) bad.push("화상 틱 " + self.lost(foe) + " 기대 " + Math.round(tick * 1.2));
      foe.burnUntil = 0;
      ne.gauge = api.GAUGE_MAX; api.useUlt(ne, 0); W.step(ULT.smRiseMs + 50);
      var m = ne.minions[0];
      if (!m) bad.push("해골 병사 없음");
      else { var hp = m.hp; api.damage(m, 10, "al", false, "x"); if (hp - m.hp !== 10) bad.push("해골 병사 " + (hp - m.hp)); }
      self.verdict(done, bad, "120·100·틱·해골 병사");
    });
    run(G, "주는 피해 합연산: 광전사 광폭화 1.6 + 0.2 = 1.8배, 저격수 먼 거리 1.5 + 0.2 = 1.7배이고 자기 몫은 공격자 기록에 남는가", function (done) {
      var bad = [], W = self.squad([{ id: "wa", team: "blue", char: "warrior", x: 320, slot: 2 }, { id: "foe", x: 380, slot: 1 }]), wa = W.ent("wa"), foe = W.ent("foe");
      self.stance(W);
      wa.buffUntil = W.t() + 1000; api.fireBasic(wa, 0);
      var want = Math.round(api.CHARS.warrior.dmg * 1.8);
      if (self.lost(foe) !== want) bad.push("광전사 " + self.lost(foe) + " 기대 " + want);
      if (wa.dmg !== want - (want - Math.round(want * 1.6 / 1.8))) bad.push("광전사 기록 " + wa.dmg);
      var W2 = self.squad([{ id: "sn", team: "blue", char: "sniper", x: 100, slot: 2 }, { id: "foe", x: 100 + api.CHARS.sniper.farDist + 40, slot: 1 }]), sn = W2.ent("sn"), foe2 = W2.ent("foe");
      self.stance(W2);
      W2.ent("bn").x = 150;
      api.fireBasic(sn, 0); W2.step(1200);
      var want2 = Math.round(api.CHARS.sniper.dmg * 1.7);
      if (self.lost(foe2) !== want2) bad.push("저격수 " + self.lost(foe2) + " 기대 " + want2);
      self.verdict(done, bad, "광전사 " + want + " · 저격수 " + want2);
    });
  }
  registerStats() {
    var self = this, api = this.api, run = this.kit.run, G = BannerBearerTests.GROUP, ULT = api.ULT;
    run(G, "통계: 공격자 기록에는 올리기 전 값, 선봉장에게 추가 피해와 막은 피해, 넘친 피해는 빼고 합산", function (done) {
      var bad = [], W = self.squad([{ id: "al", team: "blue", char: "knight", x: 320, slot: 2 }, { id: "foe", x: 500, slot: 1 }, { id: "low", x: 520, slot: 2 }]), B = W.ent("bn"), al = W.ent("al"), foe = W.ent("foe"), low = W.ent("low");
      self.stance(W);
      api.damage(foe, 100, "al", false, "x");
      if (al.dmg !== 100) bad.push("공격자 " + al.dmg);
      low.hp = 50; api.damage(low, 100, "al", false, "x");
      if (al.dmg !== 142) bad.push("넘친 피해 공격자 " + al.dmg);
      api.damage(al, 100, "foe", false, "x");
      if (al.blocked !== 2) bad.push("기사 막은 피해 " + al.blocked);
      al.hp = 10; var blockedBefore = al.blocked;
      api.damage(al, 5, "foe", false, "x");
      al.hp = al.maxHp;
      W.step(ULT.bnDur + 50);
      if (B.dmg !== 28) bad.push("선봉장 추가 피해 " + B.dmg);
      if (B.blocked !== 21) bad.push("선봉장 막은 피해 " + B.blocked);
      self.verdict(done, bad, "공격자 142 · 선봉장 피해 +28 · 막은 피해 +21");
    });
  }
  registerLedger() {
    var self = this, api = this.api, run = this.kit.run, G = BannerBearerTests.GROUP, ULT = api.ULT, kit = this.kit;
    run(G, "합친 통계: 스킬 중에는 쓰지 않고, 8초 지남·선봉장 사망·경기 종료 때 한 번만 쓰며, 0 이면 안 쓰는가", function (done) {
      var bad = [], W = self.squad([{ id: "al", team: "blue", char: "guardian", x: 320, slot: 2 }, { id: "foe", x: 500, slot: 1 }]);
      self.stance(W);
      for (var i = 0; i < 5; i++) { api.damage(W.ent("foe"), 10, "al", false, "x"); api.damage(W.ent("al"), 10, "foe", false, "x"); }
      W.step(1000);
      if (self.creditHits(W).length) bad.push("스킬 중에 씀");
      W.step(ULT.bnDur);
      if (self.creditHits(W).length !== 1) bad.push("8초 뒤 " + self.creditHits(W).length + "번");
      W.step(1000);
      if (self.creditHits(W).length !== 1) bad.push("또 씀");
      var W2 = self.squad([{ id: "al", team: "blue", char: "guardian", x: 320, slot: 2 }, { id: "foe", x: 500, slot: 1 }]);
      self.stance(W2); api.damage(W2.ent("foe"), 100, "al", false, "x");
      W2.ent("bn").alive = false; W2.frame(20);
      if (self.creditHits(W2).length !== 1) bad.push("사망 때 " + self.creditHits(W2).length + "번");
      var W3 = self.squad([{ id: "foe", x: 500, slot: 1 }]);
      self.stance(W3); W3.step(ULT.bnDur + 100);
      if (self.creditHits(W3).length) bad.push("0 인데 씀");
      var W4 = self.squad([{ id: "al", team: "blue", char: "guardian", x: 320, slot: 2 }, { id: "foe", x: 500, slot: 1 }]);
      self.stance(W4); api.damage(W4.ent("foe"), 100, "al", false, "x");
      api.BANNER_LEDGER.bearerId = "gone"; W4.frame(5);
      if (api.BANNER_LEDGER.bearerId || self.creditHits(W4).length) bad.push("나간 선봉장 값을 버리지 않음");
      self.verdict(done, bad, "1번씩");
    });
    run(G, "경기 종료: 합친 값이 기록·전송 상태·MVP 에 들어가고, 켜진 판만 도착 기록이 미뤄지며, 오래전에 끝난 판은 바로 쓰는가", function (done) {
      var bad = [], me = api.myId, W = self.scene([{ id: me, team: "blue", char: "bearer", x: 300, slot: 1 }, { id: "al", team: "blue", char: "guardian", x: 320, slot: 2 }, { id: "foe", x: 500, slot: 1 }]);
      var cap = kit.recordRef(W), B = W.ent(me), al = W.ent("al"), foe = W.ent("foe");
      api.MATCH.me = B; delete api.MATCH.bots[me];
      W.room.roster = {}; W.room.roster[me] = { team: "blue", c: "bearer", ai: false };
      B.gauge = api.GAUGE_MAX; api.useUlt(B, 0); W.frame(5);
      api.damage(foe, 100, "al", false, "x"); api.damage(al, 100, "foe", false, "x");
      var scoreBefore = api.mvpScore(B);
      W.room.status = "ended"; W.room.endedAt = W.t(); cap.updates.length = 0; cap.sets.length = 0;
      api.onEnded();
      cap.updates.length = 0;
      cap.pushes.filter(function (p) { return p.path === "hits/" + me; }).forEach(function (p, i) { api.onHit({ key: "end" + i, val: function () { return p.v; }, ref: { parent: { key: me }, remove: function () {} } }); });
      if (B.dmg !== 20 || B.blocked !== 20) bad.push("선봉장 기록 " + B.dmg + "·" + B.blocked);
      if (Math.abs(api.mvpScore(B) - scoreBefore - 20) > 1e-6) bad.push("MVP 점수 차이 " + (api.mvpScore(B) - scoreBefore));
      if (!cap.updates.length) bad.push("상태를 보내지 않음");
      if (cap.sets.some(function (x) { return x.path === "done/" + me; })) bad.push("켜진 판인데 도착 기록을 바로 씀");
      var W2 = self.scene([{ id: me, team: "blue", char: "bearer", x: 300, slot: 1 }, { id: "foe", x: 500, slot: 1 }]), cap2 = kit.recordRef(W2), B2 = W2.ent(me);
      api.MATCH.me = B2; delete api.MATCH.bots[me];
      W2.room.roster = {}; W2.room.roster[me] = { team: "blue", c: "bearer", ai: false };
      B2.gauge = api.GAUGE_MAX; api.useUlt(B2, 0); W2.step(ULT.bnDur + api.BannerCreditLedger.END_SETTLE_MS * api.timeScale() + 200);
      W2.room.status = "ended"; W2.room.endedAt = W2.t();
      api.onEnded();
      if (!cap2.sets.some(function (x) { return x.path === "done/" + me; })) bad.push("오래전에 끝났는데 도착 기록이 미뤄짐");
      var ended = W2.room;
      B2.buffUntil = W2.t() - 10; api.BANNER_LEDGER.lastStanceAt = W2.t() - 10;
      if (!api.BANNER_LEDGER.creditsMayArrive(W2.t())) bad.push("막 꺼진 판을 미루지 않음");
      if (api.BannerCreditLedger.END_SETTLE_MS >= 2500) bad.push("계정 통계 대기보다 김");
      cap2.updates.length = 0;
      W2.ent("foe");
      B2.blocked = 0;
      api.onHit({ key: "lateBk", val: function () { return { d: 0, b: 0, t: W2.t(), bk: 7 }; }, ref: { parent: { key: me }, remove: function () {} } });
      if (B2.blocked !== 7) bad.push("늦은 값 " + B2.blocked);
      if (!cap2.updates.length) bad.push("종료 뒤 받은 값을 보내지 않음");
      api.MATCH.me = null;
      self.verdict(done, bad, "순서 맞음");
    });
  }
  registerAssistCardAi() {
    var self = this, api = this.api, run = this.kit.run, G = BannerBearerTests.GROUP, ULT = api.ULT;
    run(G, "어시스트: 전투태세 중에는 helpedBy 에 선봉장이 들어가고, 패시브만으로는 안 들어가는가", function (done) {
      var bad = [], W = self.squad([{ id: "al", team: "blue", char: "guardian", x: 320, slot: 2 }, { id: "foe", x: 340, slot: 1 }]), al = W.ent("al");
      W.step(1500);
      if (al.helpedBy.bn) bad.push("패시브만으로 들어감");
      self.stance(W); W.step(50);
      if (!al.helpedBy.bn) bad.push("안 들어감");
      if (W.ent("foe").helpedBy.bn) bad.push("상대에게 들어감");
      var first = al.helpedBy.bn; W.step(100);
      if (al.helpedBy.bn !== first) bad.push("1초보다 자주 갱신");
      W.step(api.TIMESCALE.regenTickMs);
      if (al.helpedBy.bn === first) bad.push("1초 뒤 갱신 안 됨");
      self.verdict(done, bad, "1초마다");
    });
    run(G, "카드: 설명 숫자가 값과 맞고 표에 undefined·NaN 이 없는가", function (done) {
      var bad = [], u = api.ultDesc("bearer"), p = api.passiveDesc("bearer"), b = api.basicDesc("bearer"), C = api.CHARS.bearer;
      if (u !== "8초간 반경 " + ULT.bnR + " 안의 아군과 자신은 받는 피해 20% 감소, 주는 피해 20% 증가") bad.push(u);
      if (p !== "반경 " + ULT.bnMarchR + " 안의 아군과 자신은 이동속도 40 증가") bad.push(p);
      if (b.indexOf(String(C.range)) < 0 || b.indexOf(String(C.width)) < 0 || b.indexOf(String(C.dmg)) < 0) bad.push(b);
      if (/undefined|NaN/.test(u + p + b)) bad.push("글자 오류");
      if (C.hp !== 430 || C.blocks !== true || C.windup) bad.push("능력치");
      if (Math.round(C.speed * api.timeScale()) !== 140 || C.range !== 160) bad.push("이동·사거리");
      self.verdict(done, bad, u);
    });
    run(G, "AI: 반경 안에 아군이 있거나 적이 사거리 안일 때만 스킬을 쓰는가", function (done) {
      var bad = [], type = api.CHAR_TYPES.of("bearer");
      var W = self.squad([{ id: "al", team: "blue", char: "guardian", x: 300 + ULT.bnR - 10, slot: 2 }, { id: "foe", x: 750, slot: 1 }]), B = W.ent("bn");
      if (type.botUltRange() !== ULT.bnBotFoeR) bad.push("적 거리");
      if (!type.botUltAllowed(B, W.ent("foe"))) bad.push("아군 있는데 안 씀");
      var W2 = self.squad([{ id: "al", team: "blue", char: "guardian", x: 300 + ULT.bnR + 10, slot: 2 }, { id: "foe", x: 750, slot: 1 }]);
      if (type.botUltAllowed(W2.ent("bn"), W2.ent("foe"))) bad.push("혼자에 적이 먼데 씀");
      W2.ent("foe").x = 300 + api.CHARS.bearer.range;
      if (!type.botUltAllowed(W2.ent("bn"), W2.ent("foe"))) bad.push("혼자에 적이 사거리 안인데 안 씀");
      var W3 = self.scene([{ id: "bn", team: "blue", char: "bearer", x: 300, slot: 1, gauge: api.GAUGE_MAX }, { id: "al", team: "blue", char: "guardian", x: 320, slot: 2 }, { id: "foe", x: 650, slot: 1 }]);
      for (var i = 0; i < 80; i++) W3.frame(50, true);
      if (W3.ent("bn").skillUntil <= 0) bad.push("AI 가 스킬을 안 씀");
      self.verdict(done, bad, "조건 맞음");
    });
  }
}
class MarinaTests {
  static GROUP = "마리나";
  static X = 450;
  static Y = 400;
  static NECRO_SIDE = 260;
  constructor(api, kit) { this.api = api; this.kit = kit; }
  scene(map, list) {
    this.api.MATCH.stateByKey = {};
    return this.kit.world(map, list.map(function (e, i) { return Object.assign({ team: "red", char: "guardian", slot: (i % 3) + 1 }, e); }));
  }
  squad(extra) {
    return this.scene("practice", [{ id: "mr", team: "blue", char: "marina", x: MarinaTests.X, y: MarinaTests.Y, slot: 1 }].concat(extra || []));
  }
  at(dx, dy, more) { return Object.assign({ x: MarinaTests.X + dx, y: MarinaTests.Y + dy }, more); }
  ally(id, dx, dy, more) { return this.at(dx, dy, Object.assign({ id: id, team: "blue", char: "guardian" }, more)); }
  foe(id, dx, dy, more) { return this.at(dx, dy, Object.assign({ id: id, team: "red", char: "guardian" }, more)); }
  hurt(E, rate) { E.hp = E.maxHp * rate; return E; }
  lost(E) { return E.maxHp - E.hp; }
  streams(W, step) { return W.log.filter(function (p) { return p.path === "effects" && p.v.type === "marina" && (!step || p.v.step === step); }).map(function (p) { return p.v; }); }
  waveTime(along) { return this.api.ULT.mrWindMs + along / (this.api.ULT.mrLen + this.api.BODY_R) * this.api.CHAR_TYPES.of("marina").constructor.WAVE.travel; }
  castDown(W) { var M = W.ent("mr"); M.gauge = this.api.GAUGE_MAX; this.api.useUlt(M, Math.PI / 2); return M; }
  castRight(W) { var M = W.ent("mr"); M.gauge = this.api.GAUGE_MAX; this.api.useUlt(M, 0); return M; }
  finishWave(W) { W.step(this.api.ULT.mrWindMs + this.api.CHAR_TYPES.of("marina").constructor.WAVE.travel + 100); }
  minionsOf(W, necroId, spots) { var api = this.api, N = W.ent(necroId);
    N.gauge = api.GAUGE_MAX; api.useUlt(N, Math.PI / 2);
    W.step(api.ULT.smRiseMs + 100);
    N.minions.forEach(function (m, i) { var s = spots[Math.min(i, spots.length - 1)]; m.x = s[0]; m.y = s[1]; m.cdUntil = Infinity; });
    N.x = spots[0][0] + MarinaTests.NECRO_SIDE; N.y = spots[0][1];
    return N.minions;
  }
  verdict(done, bad, okText) { done(bad.length ? "fail" : "pass", bad.length ? bad.slice(0, 6).join(" / ") : okText); }
  tileIsBlock(x, y) { return this.api.TSUNAMI_LANES.blockAt(Math.floor((x - this.api.MAP_X0) / this.api.TILE), Math.floor((y - this.api.MAP_Y0) / this.api.TILE)); }
  matchesSamples(sx, sy, ca, sa, len) { var max = this.api.ULT.mrLen;
    for (var d = 0; d < len; d += 2) if (this.tileIsBlock(sx + ca * d, sy + sa * d)) return "더 앞에 벽 " + d;
    if (len >= max) return "";
    for (var near = len; near <= len + 1.01; near += 0.002) if (this.tileIsBlock(sx + ca * near, sy + sa * near)) return "";
    return "멈춘 자리에 벽이 없음";
  }
  spotWhere(map, test) { var api = this.api;
    api.loadMapData(map);
    var rows = api.mapRows();
    for (var r = 1; r < rows.length - 1; r++) for (var c = 1; c < rows[r].length - 1; c++) {
      var x = api.tileX(c), y = api.tileY(r);
      if ("#xo~".indexOf(rows[r].charAt(c)) >= 0) continue;
      var angles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
      for (var a = 0; a < angles.length; a++) {
        var angle = api.TsunamiLanes.exactAngle(angles[a]), lens = api.TSUNAMI_LANES.plan(x, y, angle);
        if (test(lens, x, y, angle)) return { x: x, y: y, angle: angle, lens: lens, map: map };
      }
    }
    return null;
  }
  register() {
    this.registerFirstStream();
    this.registerSecondStream();
    this.registerGaugeHeal();
    this.registerLanes();
    this.registerWave();
    this.registerWaveAllies();
    this.registerCardBot();
    this.registerNetwork();
  }
  registerFirstStream() {
    var self = this, api = this.api, run = this.kit.run, G = MarinaTests.GROUP, ULT = api.ULT, C = api.CHARS.marina, S = api.MARINA_STREAMS;
    run(G, "첫 줄기: 사거리 " + C.range + " 안에서 체력이 깎인 아군(자신 포함) 중 비율이 가장 낮은 사람을 고르고, 같으면 다른 아군·가까운 쪽 순인가", function (done) {
      var bad = [], W = self.squad([self.ally("a", 100, 0), self.ally("b", 200, 0), self.ally("far", C.range + 20, 0, { char: "knight" }), self.foe("foe", 50, 50)]), M = W.ent("mr"), t = W.t();
      if (S.firstTarget(M, t).kind !== "hit") bad.push("모두 가득인데 적이 아님");
      self.hurt(W.ent("far"), 0.1); self.hurt(W.ent("a"), 0.6); self.hurt(M, 0.5);
      var pick = S.firstTarget(M, t);
      if (pick.unit !== M || pick.kind !== "heal") bad.push("가장 낮은 자신을 못 고름");
      self.hurt(W.ent("a"), 0.5);
      if (S.firstTarget(M, t).unit !== W.ent("a")) bad.push("비율이 같으면 다른 아군 먼저");
      self.hurt(W.ent("b"), 0.5);
      if (S.firstTarget(M, t).unit !== W.ent("a")) bad.push("같으면 가까운 아군");
      self.verdict(done, bad, "낮은 비율 → 다른 아군 → 가까운 쪽, 사거리 밖 제외");
    });
    run(G, "첫 줄기: 아군이 모두 100% 이면 가장 가까운 적을 고르고, 보이지 않는 적·보호 중·벽 뒤는 건너뛰고 해골 병사만 있어도 나가는가", function (done) {
      var bad = [], W = self.squad([self.ally("a", 100, 0), self.foe("near", 200, 0), self.foe("mid", 250, 0), self.foe("far", C.range + 30, 0)]), M = W.ent("mr"), t = W.t();
      if (S.firstTarget(M, t).unit !== W.ent("near")) bad.push("가까운 적이 아님");
      W.ent("near").protectUntil = t + 1000;
      if (S.firstTarget(M, t).unit !== W.ent("mid")) bad.push("보호 중을 건너뛰지 않음");
      W.ent("mid").stealthUntil = t + 1000;
      if (S.firstTarget(M, t)) bad.push("은신한 적·사거리 밖을 고름");
      var spot = self.spotWhere("testfield", function (lens, x, y, ang) {
        if (ang !== api.TsunamiLanes.exactAngle(Math.PI / 2)) return false;
        return self.tileIsBlock(x, y + api.TILE) && !self.tileIsBlock(x, y + api.TILE * 2) && !api.losClear(x, y, x, y + api.TILE * 2);
      });
      if (!spot) bad.push("벽 자리를 못 찾음");
      else {
        var W2 = self.scene("testfield", [{ id: "mr", team: "blue", char: "marina", x: spot.x, y: spot.y, slot: 1 }, { id: "behind", x: spot.x, y: spot.y + api.TILE * 2 }]);
        if (S.firstTarget(W2.ent("mr"), W2.t())) bad.push("벽 뒤 적을 고름");
        var W2b = self.scene("testfield", [{ id: "mr", team: "blue", char: "marina", x: spot.x, y: spot.y, slot: 1 }, { id: "ally", team: "blue", char: "knight", x: spot.x, y: spot.y + api.TILE * 2 }]);
        self.hurt(W2b.ent("ally"), 0.5);
        if (!S.firstTarget(W2b.ent("mr"), W2b.t())) bad.push("벽 뒤 아군 회복은 막지 않아야 함");
      }
      var W3 = self.squad([self.foe("nc", 0, 2000, { char: "necro" })]), minions = self.minionsOf(W3, "nc", [[MarinaTests.X + 100, MarinaTests.Y]]);
      minions.forEach(function (m, i) { if (i) m.alive = false; });
      var picked = S.firstTarget(W3.ent("mr"), W3.t());
      if (!picked || picked.unit !== minions[0] || picked.kind !== "hit") bad.push("해골 병사만 있을 때 안 나감");
      self.verdict(done, bad, "적 후보 규칙이 맞음");
    });
    run(G, "첫 대상이 없으면 기본 공격이 나가지 않고 대기시간·효과·소리를 쓰지 않는가", function (done) {
      var bad = [], W = self.squad([self.ally("a", 100, 0)]), M = W.ent("mr"), cd = M.cdUntil, at = M.atkAt;
      api.fireBasic(M, 1);
      if (M.cdUntil !== cd) bad.push("대기시간을 씀");
      if (M.atkAt !== at) bad.push("모션이 나감");
      if (M.angle === 1) bad.push("방향이 바뀜");
      if (self.streams(W).length) bad.push("효과가 올라감");
      if (W.log.filter(function (p) { return p.path === "shots"; }).length) bad.push("기본 구슬이 나감");
      self.verdict(done, bad, "대기시간·효과 모두 없음");
    });
    run(G, "첫 줄기: " + ULT.mrFlyMs / api.timeScale() / 1000 + "초 날아가는 동안에는 적용되지 않고 닿는 순간 회복·피해가 들어가며, 대기시간은 쏠 때 쓰는가", function (done) {
      var bad = [], W = self.squad([self.ally("a", 100, 0)]), M = W.ent("mr"), a = self.hurt(W.ent("a"), 0.5), hp = a.hp;
      api.fireBasic(M, 0);
      if (!(M.cdUntil > W.t())) bad.push("대기시간을 안 씀");
      if (M.atkAt !== W.t()) bad.push("공격 모션 시각");
      W.step(ULT.mrFlyMs - 40);
      if (a.hp !== hp) bad.push("날아가는 중에 회복됨");
      W.step(80);
      if (a.hp !== hp + ULT.mrHeal) bad.push("회복량 " + (a.hp - hp));
      var W2 = self.squad([self.foe("f", 100, 0)]), f = W2.ent("f");
      api.fireBasic(W2.ent("mr"), 0);
      W2.step(ULT.mrFlyMs - 40);
      if (self.lost(f)) bad.push("날아가는 중에 피해");
      W2.step(80);
      if (self.lost(f) !== C.dmg) bad.push("피해 " + self.lost(f));
      self.verdict(done, bad, "닿는 순간에만 " + ULT.mrHeal + " 회복 / " + C.dmg + " 피해");
    });
    run(G, "닿기 전에 대상이 쓰러지면 효과·둘째 줄기·게이지가 없고, 마리나가 쓰러져도 첫 줄기는 닿지만 둘째는 안 나가는가", function (done) {
      var bad = [], W = self.squad([self.ally("a", 100, 0), self.foe("f", 150, 0)]), M = W.ent("mr"), a = self.hurt(W.ent("a"), 0.5);
      api.fireBasic(M, 0);
      a.alive = false;
      W.step(ULT.mrFlyMs + 50);
      if (self.lost(W.ent("f"))) bad.push("쓰러진 대상에서 둘째가 나감");
      if (self.streams(W, 2).length) bad.push("둘째 효과가 올라감");
      if (M.gauge) bad.push("게이지 " + M.gauge);
      var W2 = self.squad([self.ally("a", 100, 0), self.foe("f", 150, 0)]), M2 = W2.ent("mr"), a2 = self.hurt(W2.ent("a"), 0.5), hp = a2.hp;
      api.fireBasic(M2, 0);
      M2.alive = false;
      W2.step(ULT.mrFlyMs + 50);
      if (a2.hp !== hp + ULT.mrHeal) bad.push("마리나가 쓰러지면 이미 날아간 줄기가 사라짐");
      if (self.streams(W2, 2).length) bad.push("쓰러진 뒤 둘째가 나감");
      var W3 = self.squad([self.ally("a", 100, 0)]), M3 = W3.ent("mr"), a3 = self.hurt(W3.ent("a"), 0.5), hp3 = a3.hp;
      api.fireBasic(M3, 0);
      a3.protectUntil = W3.t() + 5000;
      W3.step(ULT.mrFlyMs + 50);
      if (a3.hp !== hp3) bad.push("보호 중이 된 대상에 적용됨");
      self.verdict(done, bad, "닿는 순간의 상태로 판단");
    });
  }
  registerSecondStream() {
    var self = this, api = this.api, run = this.kit.run, G = MarinaTests.GROUP, ULT = api.ULT, C = api.CHARS.marina, S = api.MARINA_STREAMS;
    run(G, "둘째 줄기: 첫 대상을 빼고 반경 " + ULT.mrChainR + " 안에서 가까운 순으로 보며 100% 아군은 건너뛰고 적이면 피해, 다친 아군이면 회복하는가", function (done) {
      var bad = [], W = self.squad([self.ally("first", 100, 0), self.ally("full", 150, 0), self.foe("f", 250, 0), self.ally("hurt", 300, 0, { char: "knight" })]), M = W.ent("mr"), first = self.hurt(W.ent("first"), 0.5), hurt = self.hurt(W.ent("hurt"), 0.5), hp = hurt.hp;
      var next = S.secondTarget(M, first, W.t());
      if (next.unit !== W.ent("f") || next.kind !== "hit") bad.push("100% 아군을 건너뛰고 적을 못 고름");
      api.fireBasic(M, 0);
      W.step(ULT.mrFlyMs + 10);
      var second = self.streams(W, 2);
      if (second.length !== 1 || second[0].tgt !== "f" || second[0].from !== "first" || second[0].kind !== "hit") bad.push("둘째 효과 " + JSON.stringify(second));
      if (self.lost(W.ent("f"))) bad.push("둘째가 바로 적용됨");
      W.step(ULT.mrFlyMs + 50);
      if (self.lost(W.ent("f")) !== C.dmg) bad.push("둘째 피해 " + self.lost(W.ent("f")));
      if (hurt.hp !== hp) bad.push("먼 아군까지 회복됨");
      if (first.hp !== first.maxHp * 0.5 + ULT.mrHeal) bad.push("첫 대상이 다시 맞음 " + first.hp);
      var W2 = self.squad([self.ally("first", 100, 0), self.ally("hurt", 200, 0)]), first2 = self.hurt(W2.ent("first"), 0.5), hurt2 = self.hurt(W2.ent("hurt"), 0.8), hp2 = hurt2.hp;
      self.hurt(W2.ent("first"), 0.5);
      api.fireBasic(W2.ent("mr"), 0);
      W2.step(ULT.mrFlyMs * 2 + 60);
      if (hurt2.hp !== hp2 + ULT.mrHeal) bad.push("둘째 회복 " + (hurt2.hp - hp2));
      if (first2.hp !== first2.maxHp * 0.5 + ULT.mrHeal) bad.push("첫 회복 " + first2.hp);
      self.verdict(done, bad, "순서·피해·회복이 맞음");
    });
    run(G, "둘째 줄기: 첫 대상이 적이어도 같은 규칙이고, 자신 회복·반경 밖·해골 병사·보호 중 제외, 후보가 없으면 효과가 올라가지 않는가", function (done) {
      var bad = [], W = self.squad([self.foe("f1", 100, 0), self.foe("f2", 300, 0), self.foe("out", 100 + ULT.mrChainR + 10, 0)]), M = W.ent("mr");
      api.fireBasic(M, 0);
      W.step(ULT.mrFlyMs * 2 + 60);
      if (self.lost(W.ent("f1")) !== C.dmg) bad.push("첫 적 " + self.lost(W.ent("f1")));
      if (self.lost(W.ent("f2")) !== C.dmg) bad.push("둘째 적 " + self.lost(W.ent("f2")));
      if (self.lost(W.ent("out"))) bad.push("반경 밖 적이 맞음");
      var W1 = self.squad([self.ally("a", 100, 0)]), M1 = W1.ent("mr"); self.hurt(W1.ent("a"), 0.3); self.hurt(M1, 0.5);
      var hp = M1.hp;
      api.fireBasic(M1, 0);
      W1.step(ULT.mrFlyMs * 2 + 60);
      if (M1.hp !== hp + ULT.mrHeal) bad.push("자신 회복 " + (M1.hp - hp));
      if (M1.heal !== ULT.mrHeal * 2) bad.push("회복량 합 " + M1.heal);
      var W2 = self.squad([self.foe("f1", 100, 0), self.foe("nc", 0, 2000, { char: "necro" })]);
      self.minionsOf(W2, "nc", [[MarinaTests.X + 200, MarinaTests.Y]]);
      api.fireBasic(W2.ent("mr"), 0);
      W2.step(ULT.mrFlyMs + 20);
      if (self.streams(W2, 2).length) bad.push("해골 병사에게 둘째가 나감");
      var W3 = self.squad([self.foe("f1", 100, 0), self.foe("f2", 200, 0, { protectUntil: 0 })]);
      W3.ent("f2").protectUntil = W3.t() + 5000;
      api.fireBasic(W3.ent("mr"), 0);
      W3.step(ULT.mrFlyMs + 20);
      if (self.streams(W3, 2).length) bad.push("보호 중에게 둘째가 나감");
      var W4 = self.squad([self.foe("f1", 100, 0), self.foe("f2", 200, 0)]);
      W4.ent("f2").stealthUntil = W4.t() + 1000;
      api.fireBasic(W4.ent("mr"), 0);
      W4.step(ULT.mrFlyMs + 20);
      if (self.streams(W4, 2).length) bad.push("보이지 않는 적에게 둘째가 나감");
      self.verdict(done, bad, "제외 조건이 모두 맞고 후보가 없으면 발사 안 됨");
    });
    run(G, "둘째 줄기: 맞은 적에게 기절·상처 같은 추가 효과가 없고 딜에는 들어가는가", function (done) {
      var bad = [], W = self.squad([self.foe("f1", 100, 0), self.foe("f2", 200, 0)]), M = W.ent("mr");
      api.fireBasic(M, 0);
      W.step(ULT.mrFlyMs * 2 + 60);
      if (W.ent("f2").isStunned(W.t()) || W.ent("f2").shove) bad.push("추가 효과가 있음");
      if (M.dmg !== C.dmg * 2) bad.push("딜 " + M.dmg);
      if (M.skillDmg) bad.push("스킬 피해로 집계 " + M.skillDmg);
      self.verdict(done, bad, "딜 " + M.dmg + ", 기본 공격 피해");
    });
  }
  registerGaugeHeal() {
    var self = this, api = this.api, run = this.kit.run, G = MarinaTests.GROUP, ULT = api.ULT, plus = api.roleGauge("marina");
    run(G, "게이지: 첫 줄기에서만 +" + plus + "(회복이든 피해든 한 번), 둘째 줄기는 적이든 아군이든 0 인가", function (done) {
      var bad = [], W = self.squad([self.foe("f1", 100, 0), self.foe("f2", 200, 0)]), M = W.ent("mr");
      api.fireBasic(M, 0);
      W.step(ULT.mrFlyMs - 30);
      if (M.gauge) bad.push("닿기 전에 게이지 " + M.gauge);
      W.step(50);
      if (M.gauge !== plus) bad.push("적 첫 줄기 " + M.gauge);
      W.step(ULT.mrFlyMs + 30);
      if (M.gauge !== plus) bad.push("적 둘째 줄기 뒤 " + M.gauge);
      var W2 = self.squad([self.ally("a", 100, 0), self.ally("b", 200, 0)]), M2 = W2.ent("mr");
      self.hurt(W2.ent("a"), 0.5); self.hurt(W2.ent("b"), 0.8);
      api.fireBasic(M2, 0);
      W2.step(ULT.mrFlyMs * 2 + 50);
      if (M2.gauge !== plus) bad.push("회복 두 줄기 뒤 " + M2.gauge);
      if (W2.log.filter(function (p) { return p.path === "hits/mr" && p.v.d; }).some(function (p) { return p.v.g !== 0; })) bad.push("피해 기록 게이지가 0 이 아님");
      self.verdict(done, bad, "닿는 순간 +" + plus + " 한 번");
    });
    run(G, "회복: 회복 감소 적용, 넘친 체력 제외, 회복량 합산, 어시스트(helpedBy) 기록이 맞는가", function (done) {
      var bad = [], W = self.squad([self.ally("a", 100, 0)]), M = W.ent("mr"), a = self.hurt(W.ent("a"), 0.5), hp = a.hp;
      a.burnUntil = W.t() + 5000;
      api.fireBasic(M, 0);
      W.step(ULT.mrFlyMs + 20);
      if (a.hp !== hp + Math.round(ULT.mrHeal * 0.5)) bad.push("회복 감소 " + (a.hp - hp));
      if (M.heal !== Math.round(ULT.mrHeal * 0.5)) bad.push("회복량 " + M.heal);
      if (!a.helpedBy || !a.helpedBy.mr) bad.push("어시스트 기록 없음");
      var W2 = self.squad([self.ally("a", 100, 0)]), a2 = W2.ent("a");
      a2.hp = a2.maxHp - 3;
      api.fireBasic(W2.ent("mr"), 0);
      W2.step(ULT.mrFlyMs + 20);
      if (a2.hp !== a2.maxHp || W2.ent("mr").heal !== 3) bad.push("넘친 회복 " + W2.ent("mr").heal);
      self.verdict(done, bad, "회복 감소·합산·어시스트 확인");
    });
  }
  registerLanes() {
    var self = this, api = this.api, run = this.kit.run, G = MarinaTests.GROUP, ULT = api.ULT, L = api.TSUNAMI_LANES, E = api.TsunamiLanes;
    function allFull(lens) { return lens.every(function (n) { return n === ULT.mrLen; }); }
    run(G, "칸 계산: 벽이 없으면 " + ULT.mrLanes + "칸 모두 " + ULT.mrLen + ", 오른쪽 2칸만 막히면 그 2칸만 짧고 나머지 " + (ULT.mrLanes - 2) + "칸은 " + ULT.mrLen + " 인가", function (done) {
      var bad = [];
      api.loadMapData("practice");
      if (!allFull(L.plan(MarinaTests.X, MarinaTests.Y, Math.PI / 2))) bad.push("연습장 " + L.plan(MarinaTests.X, MarinaTests.Y, Math.PI / 2));
      var maps = ["snow", "river", "dungeon", "windhill", "oasis"], found = null;
      for (var i = 0; i < maps.length && !found; i++) found = self.spotWhere(maps[i], function (lens) { return lens.slice(0, ULT.mrLanes - 2).every(function (n) { return n === ULT.mrLen; }) && lens.slice(ULT.mrLanes - 2).every(function (n) { return n > 0 && n < ULT.mrLen; }); });
      if (!found) bad.push("오른쪽 2칸만 막히는 자리를 못 찾음");
      self.verdict(done, bad, found ? "일부 칸만 막힘 예 " + found.map + " " + found.lens.join(",") : "");
    });
    run(G, "칸 계산: 출발점이 벽 안인 칸은 0, 얇은 벽 너머 칸은 마리나 앞 길이를 못 넘고, 맵 밖은 벽이며, 물·다리는 막지 않는가", function (done) {
      var bad = [];
      var inWall = self.spotWhere("testfield", function (lens, x, y, ang) {
        var ca = Math.cos(ang), sa = Math.sin(ang), off = E.laneOffset(0);
        return self.tileIsBlock(x - sa * off, y + ca * off) && lens[0] !== 0;
      });
      if (inWall) bad.push("벽 안 출발 칸이 0 이 아님 " + inWall.lens);
      var thin = self.spotWhere("testfield", function (lens, x, y, ang) {
        var ca = Math.cos(ang), sa = Math.sin(ang), off = E.laneOffset(ULT.mrLanes - 1);
        return !self.tileIsBlock(x - sa * off, y + ca * off) && !api.losClear(x, y, x - sa * off, y + ca * off);
      });
      if (!thin) bad.push("얇은 벽 자리를 못 찾음");
      else {
        var thinCa = Math.cos(thin.angle), thinSa = Math.sin(thin.angle), casterReach = L.walk(thin.x, thin.y, thinCa, thinSa);
        if (thin.lens[ULT.mrLanes - 1] > casterReach) bad.push("얇은 벽 너머 칸이 마리나 앞 길이보다 김 " + thin.lens + " / " + casterReach);
      }
      api.loadMapData("testfield");
      if (!L.blockAt(-1, 3) || !L.blockAt(3, -1) || !L.blockAt(9999, 3)) bad.push("맵 밖이 벽이 아님");
      var water = self.spotWhere("river", function (lens, x, y, ang) {
        var ca = Math.cos(ang), sa = Math.sin(ang), off = E.laneOffset(2), rows = api.mapRows(), crossed = false;
        if (lens[2] !== ULT.mrLen) return false;
        for (var d = 0; d < ULT.mrLen; d += 10) {
          var c = Math.floor((x - sa * off + ca * d - api.MAP_X0) / api.TILE), r = Math.floor((y + ca * off + sa * d - api.MAP_Y0) / api.TILE);
          if (rows[r] && rows[r].charAt(c) === "~") crossed = true;
        }
        return crossed;
      });
      if (!water) bad.push("물을 지나 끝까지 가는 칸이 없음");
      var bridge = self.spotWhere("river", function (lens, x, y, ang) {
        var ca = Math.cos(ang), sa = Math.sin(ang), rows = api.mapRows(), crossed = false;
        if (lens[2] !== ULT.mrLen) return false;
        for (var d = 0; d < ULT.mrLen; d += 10) {
          var c = Math.floor((x + ca * d - api.MAP_X0) / api.TILE), r = Math.floor((y + sa * d - api.MAP_Y0) / api.TILE);
          if (rows[r] && rows[r].charAt(c) === "=") crossed = true;
        }
        return crossed;
      });
      if (!bridge) bad.push("다리를 지나 끝까지 가는 칸이 없음");
      self.verdict(done, bad, "벽 안·얇은 벽·맵 밖·물·다리 규칙 확인");
    });
    run(G, "칸 계산: 5맵 무작위 위치·각도(비스듬한 각도 포함)에서 표본과 어긋나지 않고 lens 는 항상 0~" + ULT.mrLen + " 의 정수 " + ULT.mrLanes + "개인가", function (done) {
      var bad = [], seed = 20261104, checked = 0;
      function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
      api.MAP_IDS.forEach(function (map) {
        api.loadMapData(map);
        for (var i = 0; i < 1500; i++) {
          var x = api.BOUND.l + rnd() * (api.BOUND.r - api.BOUND.l), y = api.BOUND.t + rnd() * (api.BOUND.b - api.BOUND.t), ang = E.exactAngle(rnd() * Math.PI * 2 - Math.PI);
          if (self.tileIsBlock(x, y)) continue;
          var lens = L.plan(x, y, ang), ca = Math.cos(ang), sa = Math.sin(ang);
          if (lens.length !== ULT.mrLanes) bad.push(map + " 길이");
          lens.forEach(function (len, n) {
            checked++;
            if (!Number.isInteger(len) || len < 0 || len > ULT.mrLen) bad.push(map + " 값 " + len);
            if (len === 0) return;
            var off = E.laneOffset(n), wrong = "";
            if (!api.losClear(x, y, x - sa * off, y + ca * off)) return;
            wrong = [-E.EDGE_PROBE, 0, E.EDGE_PROBE].map(function (probe) { return self.matchesSamples(x - sa * (off - probe), y + ca * (off - probe), ca, sa, len); }).filter(function (w) { return w; });
            if (wrong.length === 3) bad.push(map + " " + wrong[1] + " / 계산 " + len + " 각도 " + ang);
          });
        }
      });
      self.verdict(done, bad, checked.toLocaleString() + "칸이 표본과 같음");
    });
  }
  registerWave() {
    var self = this, api = this.api, run = this.kit.run, G = MarinaTests.GROUP, ULT = api.ULT;
    run(G, "해일 판정: 앞쪽 선이 지나갈 때 맞고 " + ULT.mrDmg + " 피해·진행 방향 " + ULT.mrKb + " 밀림·기절이 들어가며 스킬 피해로 집계되는가", function (done) {
      var bad = [], W = self.squad([self.foe("f", 50, 300)]), M = self.castDown(W), f = W.ent("f"), x0 = f.x, y0 = f.y;
      if (M.gauge !== 0) bad.push("게이지 소모 " + M.gauge);
      if (M.skillUntil > W.t()) bad.push("스킬 타이머가 켜짐");
      W.step(self.waveTime(300 - 40));
      if (self.lost(f)) bad.push("선이 닿기 전에 피해");
      W.step(self.waveTime(40) - ULT.mrWindMs + 30);
      if (self.lost(f) !== ULT.mrDmg) bad.push("피해 " + self.lost(f));
      var stunLeft = f.stunUntil - W.t();
      if (!(stunLeft > 0 && stunLeft <= ULT.mrStunMs)) bad.push("기절 " + stunLeft);
      W.step(self.api.ULT.gdKbMs + 50);
      if (Math.abs(f.x - x0) > 0.5) bad.push("옆으로 밀림 " + (f.x - x0));
      if (Math.abs(f.y - y0 - ULT.mrKb) > 1) bad.push("밀린 거리 " + (f.y - y0));
      self.finishWave(W);
      if (self.lost(f) !== ULT.mrDmg) bad.push("두 번 맞음 " + self.lost(f));
      if (M.skillDmg !== ULT.mrDmg || M.dmg !== ULT.mrDmg) bad.push("스킬 피해 " + M.skillDmg + " / " + M.dmg);
      if (M.gauge !== 0) bad.push("스킬 적중으로 게이지가 오름 " + M.gauge);
      self.verdict(done, bad, ULT.mrDmg + " 피해, 진행 방향 " + ULT.mrKb + " 밀림");
    });
    run(G, "해일 출발: 시전 뒤 " + ULT.mrWindMs + "ms 동안 멈춰 서고 앞의 적도 안 맞으며, 준비 중 앞으로 들어온 적은 맞는가", function (done) {
      var bad = [], W = self.squad([self.foe("near", 0, 40), self.foe("behind", 0, -200)]), M = self.castDown(W), x = M.x, y = M.y;
      if (api.speedOf(M) !== 0) bad.push("시전 중 이동 속도 " + api.speedOf(M));
      if (M.angle !== Math.PI / 2) bad.push("시전 방향을 보지 않음 " + M.angle);
      M.cdUntil = 0; var shots = self.streams(W).length; api.fireBasic(M, 0);
      if (self.streams(W).length !== shots) bad.push("시전 중 기본 공격이 나감");
      W.step(ULT.mrWindMs - 50);
      if (self.lost(W.ent("near"))) bad.push("출발 전에 맞음");
      if (M.x !== x || M.y !== y) bad.push("시전 중 움직임");
      W.ent("behind").y = MarinaTests.Y + 400;
      W.step(100);
      if (api.speedOf(M) === 0) bad.push("출발 뒤에도 묶임");
      self.finishWave(W);
      if (self.lost(W.ent("near")) !== ULT.mrDmg) bad.push("앞의 적 피해 " + self.lost(W.ent("near")));
      if (self.lost(W.ent("behind")) !== ULT.mrDmg) bad.push("준비 중 앞으로 들어온 적 피해 " + self.lost(W.ent("behind")));
      self.verdict(done, bad, "0.5초 뒤 출발");
    });
    run(G, "해일 판정: 맞아도 칸이 멈추지 않아 뒤의 적·해골 병사도 맞고, 해골은 피해와 밀림만 받으며, 칸 둘에 걸쳐도 한 번만 맞는가", function (done) {
      var bad = [], W = self.squad([self.foe("front", 0, 150), self.foe("back", 0, 400), self.foe("edge", 25, 200), self.foe("nc", 0, 2000, { char: "necro" })]);
      var minions = self.minionsOf(W, "nc", [[MarinaTests.X, MarinaTests.Y + 300]]), m = minions[0];
      minions.forEach(function (o, i) { if (i) o.alive = false; });
      var minionY = m.y;
      self.castDown(W);
      self.finishWave(W);
      ["front", "back", "edge"].forEach(function (id) { if (self.lost(W.ent(id)) !== ULT.mrDmg) bad.push(id + " " + self.lost(W.ent(id))); });
      if (m.maxHp - m.hp !== Math.min(m.maxHp, ULT.mrDmg)) bad.push("해골 피해 " + (m.maxHp - m.hp));
      if (Math.abs(m.y - minionY) < ULT.mrKb * 0.5) bad.push("해골이 안 밀림 " + (m.y - minionY));
      if (m.isStunned(W.t())) bad.push("해골이 기절");
      self.verdict(done, bad, "칸이 멈추지 않고 한 번씩만 맞음");
    });
    run(G, "해일 회복: 지나가는 아군 해골 병사는 회복하고, 올라오는 중인 해골은 회복하지 않는가", function (done) {
      var bad = [], W = self.squad([self.foe("nc", 0, 250, { char: "necro", team: "blue" })]);
      var minions = self.minionsOf(W, "nc", [[MarinaTests.X, MarinaTests.Y + 200], [MarinaTests.X, MarinaTests.Y + 300]]), m = minions[0], rising = minions[1];
      m.hp = m.maxHp - 50; rising.hp = rising.maxHp - 50; rising.rise = W.t() + 100000;
      self.castDown(W);
      self.finishWave(W);
      if (m.maxHp - m.hp !== 50 - ULT.mrWaveHeal) bad.push("해골 회복 " + (50 - (m.maxHp - m.hp)));
      if (m.isStunned(W.t())) bad.push("아군 해골이 기절");
      if (rising.maxHp - rising.hp !== 50) bad.push("올라오는 해골이 회복");
      self.verdict(done, bad, "아군 해골 체력 " + ULT.mrWaveHeal + " 회복");
    });
    run(G, "해일 판정: 선이 오기 전에 옆으로 피하면 안 맞고, 지나간 뒤 들어와도 안 맞고, 보호 중이면 면역이고, 칼날 폭풍·요한계시록이 끊기고, 기절해도 진행되는가", function (done) {
      var bad = [], W = self.squad([self.foe("dodge", 0, 400), self.foe("late", 200, 100), self.foe("safe", 0, 100)]), late = W.ent("late"), dodge = W.ent("dodge");
      W.ent("safe").protectUntil = W.t() + 5000;
      self.castDown(W);
      W.step(self.waveTime(150));
      dodge.x += 200; late.x = MarinaTests.X;
      W.step(self.waveTime(50));
      self.finishWave(W);
      if (self.lost(dodge)) bad.push("피한 적이 맞음");
      if (self.lost(late)) bad.push("지나간 뒤 들어온 적이 맞음");
      if (self.lost(W.ent("safe")) || W.ent("safe").isStunned(W.t())) bad.push("보호 중이 맞음");
      var W2 = self.squad([self.foe("dc", 0, 150, { char: "dancer" }), self.foe("cl", 40, 150, { char: "cleric" })]), M2 = W2.ent("mr"), dc = W2.ent("dc"), cl = W2.ent("cl");
      dc.gauge = api.GAUGE_MAX; api.useUlt(dc, 0); cl.gauge = api.GAUGE_MAX; api.useUlt(cl, 0);
      if (!dc.isBladeStorming(W2.t()) || !cl.isRevealing(W2.t())) bad.push("스킬이 안 켜짐");
      self.castDown(W2);
      api.afflict(M2, { stunMs: 5000 }, "cl");
      self.finishWave(W2);
      if (!self.lost(dc) || !self.lost(cl)) bad.push("시전자 기절로 해일이 멈춤");
      if (dc.isBladeStorming(W2.t())) bad.push("칼날 폭풍이 안 끊김");
      if (cl.isRevealing(W2.t())) bad.push("요한계시록이 안 끊김");
      self.verdict(done, bad, "피하기·면역·끊기·기절 중 진행 확인");
    });
    run(G, "해일 판정: 벽에 막힌 칸 너머 적은 안 맞고 뚫린 칸의 적은 맞는가", function (done) {
      var bad = [], spot = self.spotWhere("testfield", function (lens) { return lens[0] === ULT.mrLen && lens[ULT.mrLanes - 1] > 100 && lens[ULT.mrLanes - 1] < 300; }) || self.spotWhere("river", function (lens) { return lens[0] === ULT.mrLen && lens[ULT.mrLanes - 1] > 100 && lens[ULT.mrLanes - 1] < 300; });
      if (!spot) { self.verdict(done, ["자리를 못 찾음"], ""); return; }
      var ca = Math.cos(spot.angle), sa = Math.sin(spot.angle);
      function laneSpot(i, along) { var off = api.TsunamiLanes.laneOffset(i); return { x: spot.x - sa * off + ca * along, y: spot.y + ca * off + sa * along }; }
      var beyond = laneSpot(ULT.mrLanes - 1, spot.lens[ULT.mrLanes - 1] + 120), open = laneSpot(0, spot.lens[ULT.mrLanes - 1] + 120), before = laneSpot(ULT.mrLanes - 1, spot.lens[ULT.mrLanes - 1] - 40);
      var W = self.scene(spot.map, [{ id: "mr", team: "blue", char: "marina", x: spot.x, y: spot.y, slot: 1 }, { id: "beyond", x: beyond.x, y: beyond.y }, { id: "open", x: open.x, y: open.y }, { id: "before", x: before.x, y: before.y }]), M = W.ent("mr");
      M.gauge = api.GAUGE_MAX; api.useUlt(M, spot.angle);
      var sent = W.log.filter(function (p) { return p.path === "meleeHits"; })[0].v;
      if (JSON.stringify(sent.lanes) !== JSON.stringify(spot.lens)) bad.push("보낸 칸 " + sent.lanes + " / " + spot.lens);
      self.finishWave(W);
      if (self.lost(W.ent("beyond"))) bad.push("막힌 칸 너머 적이 맞음");
      if (self.lost(W.ent("open")) !== ULT.mrDmg) bad.push("뚫린 칸의 적 " + self.lost(W.ent("open")));
      if (self.lost(W.ent("before")) !== ULT.mrDmg) bad.push("막히기 전 칸의 적 " + self.lost(W.ent("before")));
      self.verdict(done, bad, spot.map + " " + spot.lens.join(",") + " 막힌 칸만 멈춤");
    });
  }
  registerWaveAllies() {
    var self = this, api = this.api, run = this.kit.run, G = MarinaTests.GROUP, ULT = api.ULT;
    run(G, "해일: 맞은 아군은 " + ULT.mrWaveHeal + " 회복(회복 감소 적용, 한 해일에 한 번, 어시스트·회복량 통계)하고 피해·밀림·기절이 없으며 마리나 자신은 회복하지 않는가", function (done) {
      var bad = [], W = self.squad([self.ally("a", 25, 200), self.ally("full", -50, 200), self.ally("cut", 50, 300), self.foe("f", 0, 1200)]), M = self.hurt(W.ent("mr"), 0.5), a = self.hurt(W.ent("a"), 0.5), cut = self.hurt(W.ent("cut"), 0.5), full = W.ent("full");
      var selfHp = M.hp, hp = a.hp, cutHp = cut.hp, ax = a.x, ay = a.y;
      cut.burnUntil = W.t() + 5000;
      self.castDown(W);
      self.finishWave(W);
      if (a.hp !== hp + ULT.mrWaveHeal) bad.push("아군 회복 " + (a.hp - hp));
      if (cut.hp !== cutHp + Math.round(ULT.mrWaveHeal * 0.5)) bad.push("회복 감소 " + (cut.hp - cutHp));
      if (full.hp !== full.maxHp) bad.push("가득 찬 아군 " + full.hp);
      if (M.hp !== selfHp) bad.push("자신이 회복됨");
      if (a.x !== ax || a.y !== ay || a.shove) bad.push("아군이 밀림");
      if (a.isStunned(W.t())) bad.push("아군이 기절");
      if (!a.helpedBy || !a.helpedBy.mr) bad.push("어시스트 없음");
      if (M.heal !== ULT.mrWaveHeal + Math.round(ULT.mrWaveHeal * 0.5)) bad.push("회복량 " + M.heal);
      if (M.dmg) bad.push("아군 회복이 딜에 들어감 " + M.dmg);
      self.verdict(done, bad, "회복 " + ULT.mrWaveHeal + " 한 번, 자신 제외");
    });
    run(G, "해일: 칸 판정이 아군에게도 똑같이 적용되어 막힌 칸 너머 아군은 회복하지 않는가", function (done) {
      var bad = [], spot = self.spotWhere("testfield", function (lens) { return lens[0] === ULT.mrLen && lens[ULT.mrLanes - 1] > 100 && lens[ULT.mrLanes - 1] < 300; }) || self.spotWhere("river", function (lens) { return lens[0] === ULT.mrLen && lens[ULT.mrLanes - 1] > 100 && lens[ULT.mrLanes - 1] < 300; });
      if (!spot) { self.verdict(done, ["자리를 못 찾음"], ""); return; }
      var ca = Math.cos(spot.angle), sa = Math.sin(spot.angle), off = api.TsunamiLanes.laneOffset(ULT.mrLanes - 1), along = spot.lens[ULT.mrLanes - 1] + 120;
      var W = self.scene(spot.map, [{ id: "mr", team: "blue", char: "marina", x: spot.x, y: spot.y, slot: 1 }, { id: "a", team: "blue", char: "guardian", x: spot.x - sa * off + ca * along, y: spot.y + ca * off + sa * along, slot: 2 }]), M = W.ent("mr"), a = self.hurt(W.ent("a"), 0.5), hp = a.hp;
      M.gauge = api.GAUGE_MAX; api.useUlt(M, spot.angle);
      self.finishWave(W);
      if (a.hp !== hp) bad.push("막힌 칸 너머 아군이 회복됨");
      self.verdict(done, bad, "벽 너머 아군 회복 없음");
    });
  }
  registerCardBot() {
    var self = this, api = this.api, run = this.kit.run, G = MarinaTests.GROUP, ULT = api.ULT, C = api.CHARS.marina, Mind = api.MARINA_BOT;
    run(G, "카드: 설명 숫자가 값과 맞고, 스킬 이름·통계표 평균 피해·직업군·통계 표시가 맞는가", function (done) {
      var bad = [], ult = api.ultDesc("marina"), pas = api.passiveDesc("marina"), basic = api.basicDesc("marina"), table = api.statTable("marina");
      [api.secs(ULT.mrWindMs) + " 뒤", ULT.mrDmg + "의 피해", "밀려나며", api.secs(ULT.mrStunMs) + "간 기절", "체력 " + ULT.mrWaveHeal + " 회복", "폭 " + ULT.mrLanes + "칸"].forEach(function (w) { if (ult.indexOf(w) < 0) bad.push("스킬 설명에 없음: " + w); });
      [ULT.mrHeal + " 회복", C.dmg + "의 피해", "한 번 더"].forEach(function (w) { if (pas.indexOf(w) < 0) bad.push("패시브 설명에 없음: " + w); });
      if (/\.$/.test(ult) || /\.$/.test(pas)) bad.push("마침표로 끝남");
      if ((ult + pas + basic).indexOf("undefined") >= 0 || (ult + pas + basic).indexOf("NaN") >= 0) bad.push("값이 비어 있음");
      if (table.indexOf(C.dmg + " / " + ULT.mrHeal) < 0) bad.push("통계표 평균 피해");
      if (C.role !== "caster" || !C.heals || !C.noAim || !C.ultAim) bad.push("표시값");
      if (C.width || C.arc) bad.push("근접으로 분류됨");
      self.verdict(done, bad, "설명 숫자 확인");
    });
    run(G, "AI: 해일 안에 적 2명, 적 1명이 " + ULT.mrBotPushR + " 안, 적 1명과 체력 " + ULT.mrBotAllyHp * 100 + "% 미만 아군일 때 쓰고 그 밖에는 아끼는가", function (done) {
      var bad = [];
      function decide(extra, prep) {
        var W = self.squad(extra), M = W.ent("mr");
        M.gauge = api.GAUGE_MAX; M.bot.seenAt = 0;
        if (prep) prep(W);
        var foes = extra.filter(function (e) { return e.team === "red"; }).map(function (e) { return W.ent(e.id); });
        Mind.act(M, foes[0] || null, foes, W.t());
        return M.gauge === 0;
      }
      if (!decide([self.foe("a", 300, 0), self.foe("b", 350, 30)])) bad.push("적 2명에 안 씀");
      if (decide([self.foe("a", 350, 0)])) bad.push("먼 적 1명에 씀");
      if (!decide([self.foe("a", 120, 0)])) bad.push("붙은 적 1명에 안 씀");
      if (!decide([self.foe("a", 300, 0), self.ally("hurt", 200, 0)], function (W) { self.hurt(W.ent("hurt"), 0.3); })) bad.push("다친 아군과 적에 안 씀");
      if (decide([self.foe("a", 300, 0), self.ally("hurt", -200, 0)], function (W) { self.hurt(W.ent("hurt"), 0.3); })) bad.push("해일 밖 아군만 다쳤는데 씀");
      if (decide([self.foe("a", 300, 0), self.foe("b", -300, 0)])) bad.push("서로 반대쪽 적 2명에 씀");
      self.verdict(done, bad, "조건대로 사용");
    });
    run(G, "AI: 첫 대상이 있을 때만 기본 공격을 쓰고 대기시간을 지키며 스킬은 가장 많은 적이 들어오는 쪽으로 쏘는가", function (done) {
      var bad = [], W = self.squad([self.ally("a", 100, 0)]), M = W.ent("mr"), cd = M.cdUntil;
      Mind.act(M, null, [], W.t());
      if (M.cdUntil !== cd || self.streams(W).length) bad.push("대상 없이 공격");
      self.hurt(W.ent("a"), 0.5);
      Mind.act(M, null, [], W.t());
      if (self.streams(W).length !== 1) bad.push("다친 아군에 안 씀");
      Mind.act(M, null, [], W.t());
      if (self.streams(W).length !== 1) bad.push("대기시간 무시");
      var W2 = self.squad([self.foe("a", 300, 0), self.foe("b", -300, 0), self.foe("c", -350, 30)]), M2 = W2.ent("mr");
      M2.gauge = api.GAUGE_MAX; M2.bot.seenAt = 0;
      Mind.act(M2, W2.ent("a"), [W2.ent("a"), W2.ent("b"), W2.ent("c")], W2.t());
      var sent = W2.log.filter(function (p) { return p.path === "meleeHits"; })[0];
      if (!sent || Math.abs(Math.abs(sent.v.angle) - Math.PI) > 0.2) bad.push("많은 쪽으로 안 쏨 " + (sent && sent.v.angle));
      if (api.CHAR_TYPES.of("marina").botUltRange() !== ULT.mrLen) bad.push("botUltRange");
      self.verdict(done, bad, "기본 공격·스킬 방향 확인");
    });
  }
  registerNetwork() {
    var self = this, api = this.api, run = this.kit.run, G = MarinaTests.GROUP, ULT = api.ULT, C = api.CHARS.marina;
    function effectSnap(key, v) { return { key: key, val: function () { return JSON.parse(JSON.stringify(v)); }, ref: { parent: { key: "effects" } } }; }
    function onOtherDevice(W, meId, run2) {
      var before = api.setMyId(meId);
      try {
        var me = W.ent(meId);
        Object.keys(api.MATCH.bots).forEach(function (id) { api.MATCH.remotes[id] = api.MATCH.bots[id]; delete api.MATCH.bots[id]; });
        delete api.MATCH.remotes[meId];
        api.MATCH.me = me; W.room.host = "다른기기";
        run2(me);
      } finally { api.MATCH.me = null; api.MATCH.remotes = {}; api.setMyId(before); }
    }
    run(G, "네트워크: 모든 기기는 보낸 lanes 값만 쓰고 맵을 다시 계산하지 않으며, 값은 JSON 왕복 뒤에도 같은가", function (done) {
      var bad = [], W = self.squad([self.foe("f", 0, 300), self.foe("g", 100, 300)]);
      self.castDown(W);
      var sent = W.log.filter(function (p) { return p.path === "meleeHits"; })[0].v;
      if (JSON.stringify(JSON.parse(JSON.stringify(sent.lanes))) !== JSON.stringify(sent.lanes) || sent.lanes.length !== ULT.mrLanes) bad.push("lanes 왕복");
      if (sent.angle !== api.TsunamiLanes.exactAngle(sent.angle)) bad.push("각도 자릿수");
      ["dmg", "heal", "kb", "kbAlong", "wave", "width", "len", "u"].forEach(function (k) { if (sent[k] === undefined) bad.push("빠진 값 " + k); });
      var W2 = self.squad([self.foe("f", 0, 300), self.foe("g", 100, 300)]), M2 = W2.ent("mr"), custom = JSON.parse(JSON.stringify(sent));
      custom.createdAt = W2.t(); custom.lanes = [ULT.mrLen, ULT.mrLen, 100, 100, ULT.mrLen, ULT.mrLen];
      onOtherDevice(W2, "f", function (me) {
        api.onMelee("wave-a", custom);
        self.finishWave(W2);
        if (self.lost(me)) bad.push("보낸 칸(가운데 100)을 쓰지 않고 다시 계산함 " + self.lost(me));
      });
      var W3 = self.squad([self.foe("f", 0, 300)]), other = JSON.parse(JSON.stringify(sent));
      other.createdAt = W3.t();
      onOtherDevice(W3, "f", function (me) {
        api.onMelee("wave-b", other);
        api.onMelee("wave-b", other);
        self.finishWave(W3);
        if (self.lost(me) !== ULT.mrDmg) bad.push("맞는 기기 피해 " + self.lost(me));
      });
      self.verdict(done, bad, "lanes " + sent.lanes.join(",") + " 그대로 사용, 같은 효과 두 번은 한 번만");
    });
    run(G, "네트워크: 첫 줄기는 대상 기기만 적용하고 둘째 줄기·게이지는 마리나 기기만 올리며, 늦은 효과는 버리는가", function (done) {
      var bad = [], W = self.squad([self.foe("f", 100, 0), self.foe("g", 200, 0)]), M = W.ent("mr"), g = W.ent("g");
      onOtherDevice(W, "f", function (me) {
        api.onEffect(effectSnap("s1", { type: "marina", step: 1, team: "blue", owner: "mr", tgt: "f", kind: "hit", createdAt: W.t() }));
        W.step(ULT.mrFlyMs - 30);
        if (self.lost(me)) bad.push("닿기 전 피해");
        W.step(60);
        if (self.lost(me) !== C.dmg) bad.push("대상 기기 피해 " + self.lost(me));
        if (M.gauge) bad.push("다른 기기에서 게이지가 오름");
        if (self.streams(W, 2).length) bad.push("다른 기기가 둘째를 올림");
        if (self.lost(g)) bad.push("남의 몸에 적용");
      });
      var W2 = self.squad([self.foe("f", 100, 0), self.foe("g", 200, 0)]), M2 = W2.ent("mr"), f2 = W2.ent("f"), g2 = W2.ent("g");
      onOtherDevice(W2, "mr", function () {
        api.fireBasic(M2, 0);
        W2.step(ULT.mrFlyMs + 20);
        if (self.lost(f2)) bad.push("마리나 기기가 원격 대상을 깎음");
        if (M2.gauge !== api.roleGauge("marina")) bad.push("마리나 기기 게이지 " + M2.gauge);
        if (self.streams(W2, 2).length !== 1) bad.push("마리나 기기가 둘째를 안 올림");
        W2.step(ULT.mrFlyMs + 20);
        if (self.lost(g2)) bad.push("마리나 기기가 원격 둘째 대상을 깎음");
      });
      var W3 = self.squad([self.foe("f", 100, 0)]);
      api.onEffect(effectSnap("late", { type: "marina", step: 1, team: "blue", owner: "mr", tgt: "f", kind: "hit", createdAt: W3.t() - 5000 }));
      W3.step(ULT.mrFlyMs + 20);
      if (self.lost(W3.ent("f")) || api.FIELD.streams.length) bad.push("늦은 효과가 적용됨");
      self.verdict(done, bad, "두 단계 네트워크 순서 확인");
    });
    run(G, "방 정리: 경기 시작·방 나감·연습 초기화에서 물줄기·해일 목록이 비고, 삼지창이 파일 없이 만들어지며 삼각형이 400 이내인가", function (done) {
      var bad = [], W = self.squad([self.foe("f", 100, 0)]), M = W.ent("mr");
      api.fireBasic(M, 0); M.gauge = api.GAUGE_MAX; api.useUlt(M, 0);
      if (!api.FIELD.streams.length || !api.FIELD.tsunamis.length || !api.FIELD.waves.length) bad.push("목록이 안 쌓임");
      api.FIELD.dropOwnedBy("mr");
      if (api.FIELD.streams.length || api.FIELD.tsunamis.length || api.FIELD.waves.length) bad.push("나간 사람 효과가 남음");
      api.fireBasic(M, 0);
      api.FIELD.reset();
      if (api.FIELD.streams.length || api.FIELD.tsunamis.length) bad.push("초기화");
      var trident = api.TridentProp.build(), tris = 0;
      trident.traverse(function (o) { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
      if (tris > 400) bad.push("삼지창 삼각형 " + tris);
      self.verdict(done, bad, "삼지창 삼각형 " + tris + "개");
    });
  }
}
class DraggedChainTests {
  static GROUP = "끌리는 쇠사슬";
  constructor(api, kit) { this.api = api; this.kit = kit; }
  verdict(done, bad, okText) { done(bad.length ? "fail" : "pass", bad.length ? bad.slice(0, 6).join(" / ") : okText); }
  run(chain, leg, dt) {
    var hand = leg.hand;
    for (var e = 0; e < leg.seconds - 1e-9; e += dt) {
      var heading = leg.heading + (leg.turn || 0) * e;
      hand.x += Math.cos(heading) * leg.speed * dt; hand.z += Math.sin(heading) * leg.speed * dt;
      chain.step(hand.x, hand.y, hand.z, dt);
      if (leg.each) leg.each(hand);
    }
  }
  register() {
    var self = this, api = this.api, run = this.kit.run, G = DraggedChainTests.GROUP, D = api.DraggedChain;
    run(G, "어떤 움직임에도 간격·바닥·숫자가 맞고 첫 점이 손에 붙어 있는가", function (done) {
      var bad = [], c = new D(D.RIGHT_LINKS), hand = { x: 300, y: 28, z: 300 };
      c.reset(hand.x, hand.y, hand.z);
      function each(h) {
        var p = c.points;
        if (p[0].x !== h.x || p[0].y !== h.y || p[0].z !== h.z) bad.push("첫 점이 손에서 떨어짐");
        for (var i = 1; i < p.length; i++) {
          var gap = Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y, p[i].z - p[i - 1].z);
          if (!isFinite(gap)) bad.push("숫자 아님");
          if (gap > D.PITCH + 1e-6) bad.push("간격 " + gap.toFixed(3));
          if (p[i].y < D.GROUND_Y - 1e-9) bad.push("바닥 아래 " + p[i].y);
        }
      }
      [{ speed: 150, heading: 0, seconds: 1.4 }, { speed: 150, heading: 0, turn: 3, seconds: 1 }, { speed: 90, heading: 2, seconds: 0.8 }, { speed: 0, heading: 0, seconds: 1.5 }].forEach(function (leg) {
        [1 / 60, 1 / 20, 1 / 8].forEach(function (dt) { self.run(c, Object.assign({ hand: hand, each: each }, leg), dt); });
      });
      self.verdict(done, bad, "간격 " + D.PITCH.toFixed(2) + " 이내, 바닥 위");
    });
    run(G, "멈추면 바닥까지 내려와 더 움직이지 않고, 달리면 뒤쪽 점이 이동 반대편에 있는가", function (done) {
      var bad = [], c = new D(D.RIGHT_LINKS), hand = { x: 300, y: 28, z: 300 };
      c.reset(hand.x, hand.y, hand.z);
      self.run(c, { hand: hand, speed: 0, heading: 0, seconds: 3 }, 1 / 60);
      var end = c.points[c.points.length - 1];
      if (Math.abs(end.y - D.GROUND_Y) > 1e-6) bad.push("끝 점 높이 " + end.y);
      var before = JSON.stringify(c.points);
      self.run(c, { hand: hand, speed: 0, heading: 0, seconds: 0.5 }, 1 / 60);
      if (JSON.stringify(c.points) !== before) bad.push("멈췄는데 움직임");
      self.run(c, { hand: hand, speed: 150, heading: 0, seconds: 1.5 }, 1 / 60);
      if (!(c.points[c.points.length - 1].x < hand.x - 20)) bad.push("끝 점이 뒤에 없음 " + (hand.x - c.points[c.points.length - 1].x).toFixed(1));
      self.verdict(done, bad, "내려앉음·뒤로 끌림");
    });
    run(G, "프레임 간격 8·16·33ms 에서 다 내려온 뒤 높이가 같고 끝 점 차이가 작은가", function (done) {
      var bad = [], ends = [];
      [8, 16, 33].forEach(function (ms) {
        var c = new D(D.RIGHT_LINKS), hand = { x: 300, y: 28, z: 300 };
        c.reset(hand.x, hand.y, hand.z);
        self.run(c, { hand: hand, speed: 150, heading: 0, seconds: 2 }, ms / 1000);
        hand.x = 600;
        c.reset(hand.x, hand.y, hand.z);
        self.run(c, { hand: hand, speed: 0, heading: 0, seconds: 3 }, ms / 1000);
        ends.push(c.points[c.points.length - 1]);
      });
      if (Math.hypot(ends[0].x - ends[2].x, ends[0].y - ends[2].y, ends[0].z - ends[2].z) > 0.5) bad.push("끝 점 차이 " + Math.hypot(ends[0].x - ends[2].x, ends[0].y - ends[2].y, ends[0].z - ends[2].z).toFixed(3));
      if (ends.some(function (e) { return Math.abs(e.y - D.GROUND_Y) > 1e-6; })) bad.push("높이가 다름");
      self.verdict(done, bad, "높이 같음, 끝 점 차이 작음");
    });
    run(G, "순간이동·부활에서 초기화하면 모든 점이 손 위치로 돌아가는가", function (done) {
      var bad = [], c = new D(D.LEFT_LINKS), hand = { x: 300, y: 28, z: 300 };
      c.reset(hand.x, hand.y, hand.z);
      self.run(c, { hand: hand, speed: 150, heading: 0, seconds: 1 }, 1 / 60);
      c.reset(900, 28, 1100);
      if (c.points.some(function (p) { return p.x !== 900 || p.y !== 28 || p.z !== 1100; })) bad.push("손 위치로 안 돌아감");
      self.verdict(done, bad, "긴 줄 없음");
    });
    run(G, "삼각형 수가 1,280 을 넘지 않고 사슬당 화면 호출이 1번인가", function (done) {
      var bad = [], geo = api.GEO.chainLink, tri = (geo.index ? geo.index.count : geo.attributes.position.count) / 3, total = tri * (D.RIGHT_LINKS + D.LEFT_LINKS);
      if (total > 1280) bad.push("삼각형 " + total);
      var mesh = new api.THREE.InstancedMesh(geo, new api.THREE.MeshBasicMaterial(), D.RIGHT_LINKS);
      if (!mesh.isInstancedMesh) bad.push("사슬이 한 번에 그려지지 않음");
      mesh.dispose();
      self.verdict(done, bad, "삼각형 " + total + ", 사슬마다 InstancedMesh 1개");
    });
    run(G, "갈고리날이 끌릴 때와 동서남북으로 뻗을 때 모두 시전자 반대쪽을 보고 바닥을 뚫지 않는가", function (done) {
      var bad = [], up = new api.THREE.Vector3(0, 1, 0), view = api.HOOK_VIEW;
      [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0.6, -0.5, 0.6]].forEach(function (d) {
        var from = { x: 300, y: 10, z: 300 }, end = { x: 300 + d[0] * 8, y: Math.max(D.GROUND_Y, 10 + d[1] * 8), z: 300 + d[2] * 8 }, frame = D.bladeFrame(from, end, { x: 1, y: 0, z: 0 });
        var dot = frame.dx * (end.x - from.x) + frame.dz * (end.z - from.z);
        if (dot <= 0) bad.push("끌릴 때 날 방향 " + d.join(","));
        if (frame.dy < 0) bad.push("끌릴 때 날이 아래로 " + d.join(","));
        if (frame.y - D.BLADE_FLOOR < -1e-9) bad.push("날이 바닥 아래");
      });
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var blade = new api.THREE.Object3D(), vis = { blade: blade };
        view.from.set(300, 28, 300);
        view.placeBlade(vis, 300 + d[0] * 200, 42, 300 + d[1] * 200);
        var tipDir = up.clone().applyQuaternion(blade.quaternion);
        if (tipDir.x * d[0] + tipDir.z * d[1] <= 0.9) bad.push("뻗을 때 날 방향 " + d.join(","));
        var handToBlade = blade.position.clone().sub(view.from);
        if (handToBlade.x * tipDir.x + handToBlade.y * tipDir.y + handToBlade.z * tipDir.z <= 0) bad.push("날이 시전자를 향함 " + d.join(","));
      });
      self.verdict(done, bad, "모든 방향에서 날이 바깥쪽");
    });
  }
}

class EngineerDruidTests {
  static ENGINEER_GROUP = "공학자·포탑";
  static DRUID_GROUP = "드루이드·부쉬";
  constructor(api, kit) { this.api = api; this.kit = kit; }

  lost(W, id) { var E = W.ent(id); return E.maxHp - E.hp; }
  turretsAlive() { return this.api.FIELD.turrets.filter(function (s) { return !s.cut; }); }
  shotsOf(W) { return W.log.filter(function (p) { return p.path === "effects" && p.v.type === "tshot"; }); }

  freshWorld(list) {
    this.api.MATCH.stateByKey = {};
    return this.kit.world("testfield", list);
  }

  engineerWorld(foes) {
    var y = this.kit.OPEN_Y.testfield;
    return this.freshWorld([{ id: "eg", team: "blue", char: "engineer", x: 150, y: y, gauge: this.api.GAUGE_MAX }].concat(foes.map(function (f, i) {
      return { id: f.id, team: "red", char: "guardian", x: f.x, y: y + (f.dy || 0), slot: i + 1 };
    })));
  }

  register() {
    var self = this, api = this.api, run = this.kit.run, FRAME = this.kit.FRAME, ULT = api.ULT, G = EngineerDruidTests.ENGINEER_GROUP, C = api.CHARS.engineer;
    run(G, "공학자 기본 공격: 사거리 " + C.range + " 안의 적에게 렌치 " + C.dmg + "의 피해와 기본 게이지, 사거리 밖은 맞지 않는가", function (done) {
      var bad = [], W = self.engineerWorld([{ id: "far", x: 150 + C.range + 80 }]), eg = W.ent("eg");
      api.fireBasic(eg, 0); W.step(2500);
      if (self.lost(W, "far") || eg.gauge !== api.GAUGE_MAX) bad.push("사거리 밖 적이 맞음 " + self.lost(W, "far"));
      W = self.engineerWorld([{ id: "near", x: 150 + C.range - 60 }]); eg = W.ent("eg"); eg.gauge = 0;
      api.fireBasic(eg, 0); W.step(2500);
      if (self.lost(W, "near") !== C.dmg) bad.push("사거리 안 피해 " + self.lost(W, "near") + " (기대 " + C.dmg + ")");
      var hitGauge = eg.gauge - Math.floor(2500 / api.TIMESCALE.regenTickMs) * ULT.trSelfGauge;
      if (hitGauge !== api.roleGauge("engineer")) bad.push("패시브를 뺀 게이지 " + hitGauge + " (기대 " + api.roleGauge("engineer") + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "사거리 안 " + C.dmg + "의 피해·게이지 " + api.roleGauge("engineer") + ", 사거리 밖은 맞지 않음");
    });
    run(G, "공학자 스킬: 자신의 자리에 포탑이 생기고 게이지가 0이 되며, 포탑은 최대 " + ULT.trMax + "개라 더 설치하면 가장 오래된 포탑이 사라지는가", function (done) {
      var bad = [], W = self.engineerWorld([]), eg = W.ent("eg"), spots = [];
      for (var i = 0; i < ULT.trMax + 1; i++) {
        eg.gauge = api.GAUGE_MAX; eg.x = 150 + i * 120; eg.ultUntil = 0; spots.push(eg.x);
        api.useUlt(eg, 0); W.frame(FRAME);
        var live = self.turretsAlive();
        if (i === 0 && (live.length !== 1 || live[0].e.x !== 150 || live[0].e.y !== eg.y)) bad.push("첫 포탑이 자신의 자리가 아님");
        if (eg.gauge !== 0) bad.push("설치 뒤 게이지 " + eg.gauge);
      }
      var left = self.turretsAlive().map(function (s) { return s.e.x; }).sort();
      if (left.length !== ULT.trMax) bad.push("포탑 " + left.length + "개 (기대 " + ULT.trMax + ")");
      if (left.indexOf(spots[0]) >= 0) bad.push("가장 오래된 포탑이 남음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "자신의 자리 설치·게이지 0·최대 " + ULT.trMax + "개(가장 오래된 것 제거)");
    });
    run(G, "공학자: 게이지가 가득 찬 채로 시작하고, 조준하면 거리 " + ULT.trCast + " 안 지정한 곳(더 멀면 " + ULT.trCast + ")에 포탑을 놓는가", function (done) {
      var y = self.kit.OPEN_Y.testfield, bad = [], W = self.freshWorld([{ id: "eg", team: "blue", char: "engineer", x: 150, y: y }]), eg = W.ent("eg");
      if (eg.gauge !== api.GAUGE_MAX) bad.push("시작 게이지 " + eg.gauge);
      api.useUlt(eg, 0, 200); W.frame(FRAME);
      var first = self.turretsAlive()[0];
      if (!first || Math.abs(first.e.x - 350) > 1 || Math.abs(first.e.y - y) > 1) bad.push("200 앞 설치 위치 " + (first && first.e.x));
      eg.gauge = api.GAUGE_MAX; eg.ultUntil = 0; api.useUlt(eg, 0, 900); W.frame(FRAME);
      var far = self.turretsAlive().filter(function (s) { return s !== first; })[0];
      if (!far || Math.abs(far.e.x - (150 + ULT.trCast)) > 1) bad.push("먼 조준 설치 위치 " + (far && far.e.x) + " (기대 " + (150 + ULT.trCast) + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "시작 게이지 " + api.GAUGE_MAX + ", 200 앞·최대 " + ULT.trCast + " 앞 설치");
    });
    run(G, "포탑 곡사 포격: 가장 가까운 적의 자리로 " + api.secs(ULT.trCd) + "마다 쏘아 " + api.secs(ULT.trFlyMs) + " 뒤 반경 " + ULT.trBlastR + " 안의 적 모두에게 " + ULT.trDmg + "의 피해, 맞은 적마다 게이지 " + ULT.trGauge + ", 기절은 없는가", function (done) {
      var bad = [], W = self.engineerWorld([{ id: "n1", x: 150 + 240 }, { id: "n2", x: 150 + 240, dy: 40 }, { id: "n3", x: 150 + 420 }]), eg = W.ent("eg");
      api.useUlt(eg, 0); W.frame(FRAME);
      W.step(ULT.trWarmMs + 30);
      var shots = self.shotsOf(W);
      if (shots.length !== 1 || shots[0].v.tgt !== "n1" || shots[0].v.fly !== ULT.trFlyMs) bad.push("첫 사격 " + shots.length + "번 " + (shots[0] && shots[0].v.tgt) + " 비행 " + (shots[0] && shots[0].v.fly));
      if (self.lost(W, "n1")) bad.push("쏜 직후에 이미 맞음");
      W.step(ULT.trFlyMs + 40);
      if (self.lost(W, "n1") !== ULT.trDmg || self.lost(W, "n2") !== ULT.trDmg) bad.push("범위 피해 n1 " + self.lost(W, "n1") + "·n2 " + self.lost(W, "n2") + " (기대 " + ULT.trDmg + ")");
      if (self.lost(W, "n3")) bad.push("범위 밖 적이 맞음 " + self.lost(W, "n3"));
      if (eg.gauge !== ULT.trGauge * 2) bad.push("게이지 " + eg.gauge + " (기대 " + ULT.trGauge * 2 + ")");
      if (api.stunned(W.ent("n1"), W.t())) bad.push("기절이 걸림");
      var count = self.shotsOf(W).length;
      W.step(ULT.trCd);
      if (self.shotsOf(W).length !== count + 1) bad.push(api.secs(ULT.trCd) + " 동안 사격 " + (self.shotsOf(W).length - count) + "번");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "반경 안 두 적 " + ULT.trDmg + "씩, 게이지 +" + ULT.trGauge * 2 + ", 기절 없음");
    });
    run(G, "공학자 패시브: 1초마다 스킬 게이지가 " + ULT.trSelfGauge + " 차오르고, 포탑이 있어도 멈추지 않는가", function (done) {
      var bad = [], tick = api.TIMESCALE.regenTickMs, W = self.engineerWorld([]), eg = W.ent("eg");
      eg.gauge = 0; W.step(tick * 3 + 100);
      if (eg.gauge !== 3 * ULT.trSelfGauge) bad.push("3초 게이지 " + eg.gauge + " (기대 " + 3 * ULT.trSelfGauge + ")");
      eg.gauge = api.GAUGE_MAX; api.useUlt(eg, 0); W.step(tick * 3);
      if (eg.gauge !== 3 * ULT.trSelfGauge) bad.push("포탑 설치 뒤 3초 게이지 " + eg.gauge);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "3초에 +" + 3 * ULT.trSelfGauge + ", 포탑 설치 뒤에도 같음");
    });
    run(G, "포탑 곡사 포격: 비행 시간이 " + ULT.trFlyNear + " 안은 " + api.secs(ULT.trFlyMs) + ", 사거리 끝은 " + api.secs(ULT.trFlyFarMs) + "이고 그 사이는 거리에 비례하는가", function (done) {
      var bad = [], sys = api.TURRETS;
      [[100, ULT.trFlyMs], [ULT.trFlyNear, ULT.trFlyMs], [ULT.trR, ULT.trFlyFarMs], [(ULT.trFlyNear + ULT.trR) / 2, Math.round((ULT.trFlyMs + ULT.trFlyFarMs) / 2)]].forEach(function (c) {
        if (sys.flyMsFor(c[0]) !== c[1]) bad.push("거리 " + c[0] + " → " + sys.flyMsFor(c[0]) + " (기대 " + c[1] + ")");
      });
      var W = self.engineerWorld([{ id: "far", x: 150 + ULT.trR - 10 }]), eg = W.ent("eg");
      api.useUlt(eg, 0); W.frame(FRAME); W.step(ULT.trWarmMs + 30);
      var shot = self.shotsOf(W)[0];
      if (!shot || shot.v.fly < ULT.trFlyFarMs - 30) bad.push("먼 적 비행 " + (shot && shot.v.fly));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "가까이 " + ULT.trFlyMs + "·멀리 " + ULT.trFlyFarMs + "ms, 중간 비례");
    });
    run(G, "공학자 표식: 렌치에 맞은 적을 포탑이 더 가까운 적보다 먼저 쏘고, 표식이 끝나면 다시 가장 가까운 적을 쏘는가", function (done) {
      var bad = [], W = self.engineerWorld([{ id: "near", x: 150 + 120, dy: 120 }, { id: "mk", x: 150 + 300 }]), eg = W.ent("eg");
      ["near", "mk"].forEach(function (id) { var E = W.ent(id); E.maxHp = 100000; E.hp = 100000; E.cdUntil = Infinity; });
      api.useUlt(eg, 0); W.frame(FRAME);
      eg.cdUntil = 0; api.fireBasic(eg, 0);
      for (var ms = 0; ms < 1500 && !(eg.markUntil > W.t()); ms += FRAME) W.frame(FRAME);
      if (eg.markId !== "mk") bad.push("표식 대상 " + eg.markId);
      var from = self.shotsOf(W).length;
      W.step(ULT.trCd * 2 + 50);
      var shots = self.shotsOf(W).slice(from);
      if (!shots.length || shots.some(function (p) { return p.v.tgt !== "mk"; })) bad.push("표식 중 대상 " + shots.map(function (p) { return p.v.tgt; }).join());
      W.step(ULT.trMarkMs);
      var after = self.shotsOf(W).slice(-1)[0];
      if (!after || after.v.tgt !== "near") bad.push("표식 뒤 대상 " + (after && after.v.tgt));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "표식 적 먼저, 끝나면 가까운 적");
    });
    run(G, "포탑 곡사 포격: 벽 너머 적도 쏘고 맞히는가", function (done) {
      var bad = [], W = self.freshWorld([{ id: "eg", team: "blue", char: "engineer", x: 425, y: 525 }, { id: "hid", team: "red", char: "guardian", x: 425, y: 325 }]), eg = W.ent("eg");
      if (api.losClear(425, 525, 425, 325)) bad.push("시험 준비 실패: 벽이 없음");
      api.useUlt(eg, 0); W.frame(FRAME);
      W.step(ULT.trWarmMs + ULT.trFlyMs + 80);
      if (!self.shotsOf(W).length) bad.push("벽 너머 적을 쏘지 않음");
      if (self.lost(W, "hid") !== ULT.trDmg) bad.push("벽 너머 피해 " + self.lost(W, "hid"));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "벽 너머 적 " + ULT.trDmg + " 피해");
    });
    run(G, "포탑 사거리·수명: 사거리 " + ULT.trR + " 밖 적은 쏘지 않고, 지속시간이 지나면 사라져 더 쏘지 않는가", function (done) {
      var bad = [], W = self.engineerWorld([{ id: "out", x: 150 + ULT.trR + 120 }]), eg = W.ent("eg");
      api.useUlt(eg, 0); W.step(ULT.trCd * 6);
      if (self.shotsOf(W).length || self.lost(W, "out")) bad.push("사거리 밖 적을 쏨");
      W.ent("out").x = 150 + 200; W.step(ULT.trDur + 600);
      var shot = self.shotsOf(W).length;
      if (!shot) bad.push("사거리 안으로 들어와도 쏘지 않음");
      if (self.turretsAlive().length) bad.push("지속시간이 끝났는데 포탑이 남음");
      W.step(ULT.trCd * 6);
      if (self.shotsOf(W).length !== shot) bad.push("사라진 뒤에도 사격");
      var expected = Math.floor((ULT.trDur - ULT.trCd * 6) / ULT.trCd), tolerance = 2;
      if (Math.abs(shot - expected) > tolerance) bad.push("사격 수 " + shot + " (기대 약 " + expected + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "사거리 밖 무사격, 지속시간 뒤 사라짐, 사격 " + shot + "번");
    });
    run(G, "포탑 포탄: 즉발이 아니라 날아가는 동안 시간이 걸리고, 그 사이 대상이 피하면 맞지 않는가", function (done) {
      var bad = [], W = self.engineerWorld([{ id: "n1", x: 150 + 300 }]), eg = W.ent("eg"), n1 = W.ent("n1");
      api.useUlt(eg, 0); W.frame(FRAME);
      W.step(ULT.trWarmMs + 30);
      var first = self.shotsOf(W)[0];
      if (!first || !first.v.fly || first.v.fly < 100) bad.push("비행 시간 없음 " + (first && first.v.fly));
      if (self.lost(W, "n1")) bad.push("쏜 직후에 이미 맞음 " + self.lost(W, "n1"));
      n1.x += 150; n1.y += 150;
      W.step(first ? first.v.fly + 100 : 500);
      if (self.lost(W, "n1")) bad.push("대상이 피했는데 맞음 " + self.lost(W, "n1"));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "비행 " + (first && first.v.fly) + "ms, 피하면 빗나감");
    });
    run(G, "포탑 포탄: 포탑 중심이 아니라 대상 쪽 총구에서 출발하고, 대상이 총구보다 가까우면 대상 위치를 넘지 않는가", function (done) {
      var bad = [], forward = api.TURRET_MUZZLE_FORWARD, y = self.kit.OPEN_Y.testfield;
      var W = self.engineerWorld([{ id: "n1", x: 150 + 300 }]);
      api.useUlt(W.ent("eg"), 0); W.frame(FRAME);
      W.step(ULT.trWarmMs + 30);
      var shot = self.shotsOf(W)[0];
      if (!shot) bad.push("먼 대상에게 쏘지 않음");
      else {
        if (shot.v.x !== 150 || shot.v.mx !== 150 + forward || shot.v.my !== y) bad.push("총구 위치 " + shot.v.mx + "," + shot.v.my + " (포탑 " + shot.v.x + ")");
        if (shot.v.fly !== ULT.trFlyMs) bad.push("비행 시간 " + shot.v.fly + " (기대 " + ULT.trFlyMs + ")");
      }
      var near = api.turretMuzzle({ x: 150, y: y }, { x: 150 + 10, y: y });
      if (near.x !== 160 || near.y !== y) bad.push("가까운 대상을 지나침 " + near.x);
      var same = api.turretMuzzle({ x: 150, y: y }, { x: 150, y: y });
      if (same.x !== 150 || same.y !== y) bad.push("같은 자리 대상 계산 오류");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "총구 " + forward + " 앞에서 출발, 대상을 넘지 않음");
    });
    run(G, "공학자: 포탑 범위 안에서도 이동속도가 그대로인가(이동속도 패시브 없음)", function (done) {
      var bad = [], W = self.engineerWorld([]), eg = W.ent("eg"), base = C.speed;
      api.useUlt(eg, 0); W.frame(FRAME);
      eg.gauge = api.GAUGE_MAX; eg.ultUntil = 0; api.useUlt(eg, 0); W.frame(FRAME);
      if (api.speedOf(eg) !== base) bad.push("포탑 두 개 안 이동속도 " + api.speedOf(eg) + " (기대 " + base + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "이동속도 " + base + " 그대로");
    });
    this.registerDruid();
  }

  druidWorld(extra) {
    var y = this.kit.OPEN_Y.testfield;
    return this.freshWorld([{ id: "dr", team: "blue", char: "druid", x: 200, y: y }].concat(extra));
  }

  registerDruid() {
    var self = this, api = this.api, run = this.kit.run, FRAME = this.kit.FRAME, ULT = api.ULT, G = EngineerDruidTests.DRUID_GROUP, C = api.CHARS.druid, y = this.kit.OPEN_Y.testfield;
    run(G, "드루이드 기본 공격: 덩굴 가시가 " + C.dmg + "의 피해와 " + api.secs(ULT.drSnareMs) + " 속박(이동 0)을 주고, 풀리면 이동속도가 돌아오며 둔화는 없는가", function (done) {
      var bad = [], W = self.druidWorld([{ id: "foe", team: "red", char: "guardian", x: 200 + 280, y: y }]), dr = W.ent("dr"), foe = W.ent("foe");
      var before = api.speedOf(foe);
      api.fireBasic(dr, 0);
      for (var ms = 0; ms < 2500 && !self.lost(W, "foe"); ms += FRAME) W.frame(FRAME);
      if (self.lost(W, "foe") !== C.dmg) bad.push("피해 " + self.lost(W, "foe") + " (기대 " + C.dmg + ")");
      if (!(foe.snareUntil > W.t()) || foe.snareUntil - W.t() > ULT.drSnareMs) bad.push("속박 남은 시간 " + Math.round((foe.snareUntil || 0) - W.t()));
      if (api.speedOf(foe) !== 0) bad.push("속박 중 이동속도 " + api.speedOf(foe));
      W.step(ULT.drSnareMs + 20);
      if ((foe.slowUntil || 0) > W.t() || api.speedOf(foe) !== before) bad.push("풀린 뒤 이동속도 " + api.speedOf(foe) + " (기대 " + before + ")");
      if (dr.gauge !== api.roleGauge("druid")) bad.push("게이지 " + dr.gauge + " (기대 " + api.roleGauge("druid") + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "피해 " + C.dmg + "·속박 " + api.secs(ULT.drSnareMs) + "·둔화 없음·게이지 " + dr.gauge);
    });
    run(G, "속박: 걸린 동안 이동 기술(결투가 돌진·헌터 구르기·대장장이 도약·팬텀 잔영섬)을 못 쓰고, 이동 없는 공격·스킬은 쓰며, 이미 시작한 도약은 끝까지 가는가", function (done) {
      var bad = [], W = self.freshWorld([
        { id: "du", team: "red", char: "duelist", x: 300, y: y }, { id: "hn", team: "red", char: "hunter", x: 300, y: y + 120 },
        { id: "bs", team: "red", char: "blacksmith", x: 520, y: y, gauge: api.GAUGE_MAX }, { id: "ph", team: "red", char: "phantom", x: 520, y: y + 120, gauge: api.GAUGE_MAX },
        { id: "kn", team: "red", char: "knight", x: 700, y: y + 120, gauge: api.GAUGE_MAX }, { id: "dr", team: "blue", char: "druid", x: 100, y: y - 150 }
      ]), du = W.ent("du"), hn = W.ent("hn"), bs = W.ent("bs"), ph = W.ent("ph"), kn = W.ent("kn");
      W.frame(FRAME);
      [du, hn, bs, ph, kn].forEach(function (E) { E.snareUntil = W.t() + ULT.drSnareMs; E.cdUntil = 0; });
      api.fireBasic(du, Math.PI); api.fireBasic(hn, Math.PI);
      if (du.dash || du.cdUntil) bad.push("속박 중 결투가 돌진");
      if (hn.roll || hn.cdUntil) bad.push("속박 중 헌터 구르기");
      api.useUlt(bs, 0, 200); api.useUlt(ph, Math.PI / 2);
      if (bs.leap || bs.gauge !== api.GAUGE_MAX) bad.push("속박 중 대장장이 도약");
      if (ph.phantom || ph.gauge !== api.GAUGE_MAX) bad.push("속박 중 잔영섬");
      api.useUlt(kn, 0);
      if (kn.gauge === api.GAUGE_MAX) bad.push("속박 중 이동 없는 스킬(기사 방어태세)을 못 씀");
      W.step(ULT.drSnareMs + 20);
      api.fireBasic(du, Math.PI);
      if (!du.dash) bad.push("풀린 뒤 결투가 돌진이 안 됨");
      api.useUlt(bs, 0, 200);
      if (!bs.leap) bad.push("풀린 뒤 대장장이 도약이 안 됨");
      var target = { x: bs.leap ? bs.leap.tx : 0, y: bs.leap ? bs.leap.ty : 0 };
      bs.snareUntil = W.t() + 2000;
      W.step(1200);
      if (Math.hypot(bs.x - target.x, bs.y - target.y) > 2) bad.push("도약 중 속박되자 착지점까지 못 감 " + Math.round(Math.hypot(bs.x - target.x, bs.y - target.y)));
      if (api.speedOf(bs) !== 0) bad.push("착지 뒤 남은 속박에도 이동속도 " + api.speedOf(bs));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "이동 기술 4가지 막힘, 기사 방어태세는 됨, 풀리면 다시 됨, 도약은 끝까지 가고 착지 뒤 속박");
    });
    run(G, "드루이드 스킬: 벽·물·풀숲 칸에는 부쉬가 생기지 않고 그 칸은 부쉬로 치지 않는가", function (done) {
      var bad = [], W = self.freshWorld([{ id: "dr", team: "blue", char: "druid", x: 425, y: 525, gauge: api.GAUGE_MAX }]), dr = W.ent("dr");
      api.useUlt(dr, 0); W.frame(FRAME);
      var g = api.FIELD.groves[0];
      if (!g) { done("fail", "시험 준비 실패: 부쉬 없음"); return; }
      if (api.inBush(425, 425)) bad.push("벽 칸이 부쉬로 침");
      if (api.inBush(325, 625)) bad.push("물 칸이 부쉬로 침");
      if (!api.inBush(425, 475)) bad.push("열린 칸이 부쉬가 아님");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "벽·물 칸 제외, 열린 칸 포함");
    });
    run(G, "드루이드 기본 공격: 덩굴이 " + C.lanes + "줄 나란히 나가 맞는 폭이 넓어지고, 한 적에게 두 줄이 맞아도 피해는 한 번뿐인가", function (done) {
      var bad = [], reach = api.BODY_R + C.pr;
      function lostWith(dy) {
        var W = self.druidWorld([{ id: "foe", team: "red", char: "guardian", x: 200 + 280, y: y + dy }]);
        api.fireBasic(W.ent("dr"), 0);
        for (var ms = 0; ms < 2500 && !self.lost(W, "foe"); ms += FRAME) W.frame(FRAME);
        return self.lost(W, "foe");
      }
      if (lostWith(0) !== C.dmg) bad.push("정면 피해 " + lostWith(0) + " (기대 " + C.dmg + ", 두 줄 피해가 겹치면 안 됨)");
      var wide = Math.round(reach * 1.6);
      if (lostWith(-wide) !== C.dmg) bad.push("옆으로 " + wide + " 벗어난 적이 안 맞음 (한 줄이었다면 " + reach + " 까지만 맞음)");
      if (lostWith(-Math.round(reach * 2.3))) bad.push("너무 멀리 벗어난 적이 맞음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "정면 " + C.dmg + " 한 번, 옆 " + wide + " 까지 명중, " + Math.round(reach * 2.3) + " 밖은 빗나감");
    });
    run(G, "드루이드 스킬: 지정한 곳에 부쉬가 생겨 안의 아군만 1초당 " + ULT.drHeal + " 회복하고, " + api.secs(ULT.drDur) + " 뒤 사라지는가", function (done) {
      var bad = [], W = self.druidWorld([
        { id: "in", team: "blue", char: "guardian", x: 200 + 200 + 40, y: y },
        { id: "out", team: "blue", char: "guardian", x: 200 + 200 + ULT.drR + 90, y: y },
        { id: "foe", team: "red", char: "guardian", x: 200 + 200, y: y + 60 }
      ]), dr = W.ent("dr"), a = W.ent("in"), b = W.ent("out"), foe = W.ent("foe");
      dr.gauge = api.GAUGE_MAX; a.hp = 300; b.hp = 300; foe.hp = foe.maxHp - 200;
      api.useUlt(dr, 0, 200); W.frame(FRAME);
      var groves = api.FIELD.groves;
      if (groves.length !== 1 || Math.abs(groves[0].e.x - 400) > api.TILE / 2) bad.push("부쉬가 지정한 곳에 생기지 않음");
      if (dr.gauge !== 0) bad.push("스킬 뒤 게이지 " + dr.gauge);
      if (a.hp !== 300 + ULT.drHeal) bad.push("첫 회복 " + a.hp + " (기대 " + (300 + ULT.drHeal) + ")");
      W.step(ULT.drTick + 60);
      if (a.hp !== 300 + ULT.drHeal * 2) bad.push("두 번째 회복 " + a.hp + " (기대 " + (300 + ULT.drHeal * 2) + ")");
      if (b.hp !== 300) bad.push("부쉬 밖 아군이 회복됨 " + b.hp);
      if (foe.hp !== foe.maxHp - 200) bad.push("적이 회복됨");
      W.step(ULT.drDur - ULT.drTick - 400);
      if (api.FIELD.groves.length !== 1) bad.push("지속시간 전에 부쉬가 사라짐");
      W.step(800);
      if (api.FIELD.groves.length !== 0) bad.push(api.secs(ULT.drDur) + "이 지났는데 부쉬가 남음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "안의 아군만 " + ULT.drHeal + "씩 회복, 적·밖 아군 제외, " + api.secs(ULT.drDur) + " 뒤 사라짐");
    });
    run(G, "드루이드 스킬: 부쉬 안의 유닛은 풀숲처럼 밖의 적 눈에 안 보이고, 같은 부쉬 안의 적에게는 보이는가", function (done) {
      var bad = [], W = self.druidWorld([
        { id: "in", team: "blue", char: "guardian", x: 200 + 200 + 40, y: y },
        { id: "foe", team: "red", char: "guardian", x: 200 + 200 + ULT.drR + 150, y: y },
        { id: "foeIn", team: "red", char: "guardian", x: 200 + 200 - 40, y: y }
      ]), dr = W.ent("dr"), a = W.ent("in"), foe = W.ent("foe"), foeIn = W.ent("foeIn");
      dr.gauge = api.GAUGE_MAX; api.useUlt(dr, 0, 200); W.frame(FRAME);
      if (!api.inBush(a.x, a.y)) bad.push("부쉬 안이 풀숲으로 인정되지 않음");
      if (api.revealedTo(a, foe, W.t())) bad.push("부쉬 밖 적에게 보임");
      if (!api.revealedTo(a, foeIn, W.t())) bad.push("같은 부쉬 안 적에게 안 보임");
      if (!api.revealedTo(foe, a, W.t())) bad.push("밖에 선 적이 숨겨짐");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "밖에서는 숨고 안에서는 보임");
    });
    run(G, "드루이드 스킬: 부쉬가 정사각형(" + ULT.drR * 2 + "×" + ULT.drR * 2 + ")이라 모서리 안쪽은 포함하고 바깥은 포함하지 않는가", function (done) {
      var bad = [], W = self.freshWorld([{ id: "dr", team: "blue", char: "druid", x: 275, y: 375 }]), dr = W.ent("dr");
      dr.gauge = api.GAUGE_MAX; api.useUlt(dr, 0); W.frame(FRAME);
      var g = api.FIELD.groves[0].e, h = ULT.drR;
      if (!api.inBush(g.x + h - 2, g.y + h - 2)) bad.push("모서리 안쪽이 부쉬가 아님");
      if (api.inBush(g.x + h + 4, g.y)) bad.push("가장자리 바깥이 부쉬임");
      if (g.dur !== ULT.drDur) bad.push("지속시간 " + g.dur + " (기대 " + ULT.drDur + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "정사각형 한 변 " + h * 2);
    });
    run(G, "드루이드 패시브: 부쉬와 상관없이 1초마다 스킬 게이지가 " + ULT.drSelfGauge + " 차오르고 체력은 회복하지 않는가", function (done) {
      var bad = [], W = self.druidWorld([]), dr = W.ent("dr"), tick = api.TIMESCALE.regenTickMs;
      dr.hp = dr.maxHp - 40; var h0 = dr.hp;
      W.step(tick * 3 + 100);
      if (dr.gauge !== 3 * ULT.drSelfGauge) bad.push("게이지 " + dr.gauge + " (기대 " + 3 * ULT.drSelfGauge + ")");
      if (dr.hp !== h0) bad.push("체력이 회복됨 " + (dr.hp - h0));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "3초에 게이지 +" + 3 * ULT.drSelfGauge + ", 체력 그대로");
    });
    run(G, "드루이드 스킬: 자신도 부쉬 안에서 1초당 " + ULT.drHeal + " 회복하고, 부쉬가 있는 동안 게이지가 차지 않는가", function (done) {
      var bad = [], W = self.druidWorld([]), dr = W.ent("dr"), tick = api.TIMESCALE.regenTickMs;
      dr.gauge = api.GAUGE_MAX; dr.hp = dr.maxHp - 100; var h0 = dr.hp;
      api.useUlt(dr, 0); W.frame(self.kit.FRAME);
      W.step(tick * 3 + 100);
      if (dr.hp - h0 !== 4 * ULT.drHeal) bad.push("회복 " + (dr.hp - h0) + " (기대 " + 4 * ULT.drHeal + ")");
      if (dr.gauge !== 0) bad.push("부쉬가 있는 동안 게이지 " + dr.gauge);
      W.step(ULT.drDur + tick * 2);
      if (api.FIELD.groves.length) bad.push("부쉬가 남음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "자신 " + 4 * ULT.drHeal + " 회복, 부쉬 중 게이지 0");
    });
  }
}

class GiantTests {
  static GROUP = "거신·골렘";
  constructor(api, kit) { this.api = api; this.kit = kit; }

  lost(W, id) { var E = W.ent(id); return E.maxHp - E.hp; }

  giantWorld(foes, startX) {
    var y = this.kit.OPEN_Y.testfield;
    this.api.MATCH.stateByKey = {};
    return this.kit.world("testfield", [{ id: "gi", team: "blue", char: "giant", x: startX || 200, y: y, gauge: this.api.GAUGE_MAX }].concat(foes.map(function (f) {
      return { id: f.id, team: "red", char: "guardian", x: f.x, y: y + (f.dy || 0) };
    })));
  }

  jump(W, angle, reach) {
    var gi = W.ent("gi"), type = this.api.CHAR_TYPES.of("giant");
    this.api.useUlt(gi, angle, reach);
    for (var ms = 0; ms < 3000 && !type.isGolem(gi, W.t()); ms += this.kit.FRAME) W.frame(this.kit.FRAME);
  }

  register() {
    var self = this, api = this.api, run = this.kit.run, FRAME = this.kit.FRAME, ULT = api.ULT, G = GiantTests.GROUP, C = api.CHARS.giant, type = api.CHAR_TYPES.of("giant");
    run(G, "거신 골렘 강림: 착지 때 체력 " + ULT.gjHeal + " 회복이 회복량(E.heal)에 쌓이고, 체력이 가득이면 쌓이지 않으며, 통계표에 회복 칸이 보이는가", function (done) {
      var bad = [], W = self.giantWorld([{ id: "foe", x: 200 + 400 }]), gi = W.ent("gi");
      gi.hp = gi.maxHp - 300; gi.heal = 0;
      self.jump(W, 0, 100);
      if (gi.hp !== gi.maxHp - 300 + ULT.gjHeal) bad.push("체력 " + gi.hp + " (기대 " + (gi.maxHp - 300 + ULT.gjHeal) + ")");
      if (gi.heal !== ULT.gjHeal) bad.push("회복량 통계 " + gi.heal + " (기대 " + ULT.gjHeal + ")");
      if (!C.heals) bad.push("통계표 회복 칸 표시(heals)가 꺼져 있음");
      var W2 = self.giantWorld([{ id: "foe", x: 200 + 400 }]), full = W2.ent("gi");
      full.heal = 0; self.jump(W2, 0, 100);
      if (full.heal !== 0) bad.push("체력이 가득인데 회복량 " + full.heal);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "착지 회복 " + ULT.gjHeal + "이 회복량에 쌓이고 가득이면 0, 통계표 회복 칸 표시");
    });
    run(G, "거신 기본 공격: 앞쪽 반경 " + C.range + " 부채꼴 안의 적에게 " + C.dmg + "의 피해와 기본 게이지를 주고, 휘두르는 순간 바로 맞는가", function (done) {
      var bad = [], W = self.giantWorld([{ id: "near", x: 200 + 100 }, { id: "far", x: 200 + C.range + 120 }]), gi = W.ent("gi");
      gi.gauge = 0;
      api.fireBasic(gi, 0); W.frame(FRAME);
      if (self.lost(W, "near") !== C.dmg) bad.push("휘두른 직후 피해 " + self.lost(W, "near") + " (기대 " + C.dmg + ")");
      W.step(1500);
      if (self.lost(W, "far")) bad.push("멀리 있는 적이 맞음");
      if (gi.gauge !== api.roleGauge("giant")) bad.push("게이지 " + gi.gauge + " (기대 " + api.roleGauge("giant") + ")");
      if (gi.maxHp !== 500) bad.push("체력 " + gi.maxHp);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "체력 500·피해 " + C.dmg + "(즉시)·게이지 +" + gi.gauge);
    });
    run(G, "거신 피격 범위: 몸집(반경 " + C.bodyR + ")에 맞춰 보통 캐릭터(" + api.BODY_R + ")는 빗나가는 거리에서도 맞는가", function (done) {
      var bad = [], gap = api.CHARS.guardian.range + (C.bodyR + api.BODY_R) / 2;
      function lostAt(char) {
        var y = self.kit.OPEN_Y.testfield;
        api.MATCH.stateByKey = {};
        var W = self.kit.world("testfield", [{ id: "tg", team: "blue", char: char, x: 500, y: y }, { id: "atk", team: "red", char: "guardian", x: 500 + gap, y: y }]);
        api.fireBasic(W.ent("atk"), Math.PI); W.frame(FRAME);
        return self.lost(W, "tg");
      }
      var big = lostAt("giant"), small = lostAt("guardian");
      if (!big) bad.push("거신이 맞지 않음(거리 " + gap + ")");
      if (small) bad.push("보통 캐릭터가 맞음 " + small);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "거리 " + gap + ": 거신 " + big + " 피해, 보통 캐릭터 0");
    });
    run(G, "거신 스킬: 지정한 곳으로 점프해 골렘으로 변신하고 게이지가 0이 되며, 끝나면 원래대로 돌아오는가", function (done) {
      var bad = [], W = self.giantWorld([]), gi = W.ent("gi");
      api.useUlt(gi, 0, 250);
      if (!gi.leap || !type.isHammerLeaping(gi, W.t())) bad.push("점프가 시작되지 않음");
      W.step(ULT.bsLeapMaxMs + 100);
      if (Math.abs(gi.x - 450) > 3) bad.push("착지 위치 " + Math.round(gi.x) + " (기대 450)");
      if (!type.isGolem(gi, W.t()) || !type.usesAltModel(gi, W.t())) bad.push("골렘으로 변신하지 않음");
      if (gi.gauge !== 0) bad.push("게이지 " + gi.gauge);
      if (api.FIELD.gales.length !== 1 || !api.FIELD.gales[0].e.follow) bad.push("하늘빛 폭풍 " + api.FIELD.gales.length + "개");
      W.step(ULT.gjDur + 200);
      if (type.isGolem(gi, W.t())) bad.push("변신이 끝나지 않음");
      if (api.FIELD.gales.length) bad.push("폭풍이 남음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "점프 250 → 변신 " + (ULT.gjDur / 700) + "초 → 복귀, 폭풍 같이 사라짐");
    });
    run(G, "거신 스킬: 점프 사거리는 최대 " + ULT.gjCast + "이고 대장장이(" + ULT.bsCast + ")보다 짧은가", function (done) {
      var bad = [], W = self.giantWorld([]), gi = W.ent("gi");
      if (ULT.gjCast >= ULT.bsCast) bad.push("대장장이보다 짧지 않음");
      api.useUlt(gi, 0, 900);
      W.step(ULT.bsLeapMaxMs + 100);
      var jumped = gi.x - 200;
      if (Math.abs(jumped - ULT.gjCast) > 3) bad.push("멀리 겨냥했을 때 점프 거리 " + Math.round(jumped) + " (기대 " + ULT.gjCast + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "900 을 겨냥해도 " + Math.round(jumped) + " 까지만 점프");
    });
    run(G, "거신 스킬: 점프 중에는 움직이거나 기본 공격을 할 수 없고, 착지해 변신한 뒤에는 둘 다 되는가", function (done) {
      var bad = [], W = self.giantWorld([{ id: "near", x: 200 + 250 + 100 }]), gi = W.ent("gi"), near = W.ent("near");
      api.useUlt(gi, 0, 250); W.frame(FRAME);
      if (api.speedOf(gi) !== 0) bad.push("점프 중 이동속도 " + api.speedOf(gi));
      gi.cdUntil = 0; var shots = W.log.length; api.fireBasic(gi, 0); W.frame(FRAME);
      if (W.log.length !== shots) bad.push("점프 중 기본 공격이 나감");
      for (var ms = 0; ms < 3000 && !type.isGolem(gi, W.t()); ms += FRAME) W.frame(FRAME);
      if (api.speedOf(gi) !== C.speed) bad.push("변신 중 이동속도 " + api.speedOf(gi) + " (기대 " + C.speed + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "점프 중 이동 0·공격 불가, 변신하면 이동 " + C.speed);
    });
    run(G, "거신 하늘빛 폭풍: 반경 " + ULT.gjR + " 안의 적에게 1초마다 " + ULT.gjTickDmg + "의 피해를 주고, 밖의 적은 맞지 않으며, 거신을 따라다니는가", function (done) {
      var bad = [], W = self.giantWorld([{ id: "in", x: 450 + 100, dy: 30 }, { id: "out", x: 450 + ULT.gjR + 120 }]), gi = W.ent("gi"), tick = ULT.gjTick;
      api.useUlt(gi, 0, 250);
      for (var ms = 0; ms < 3000 && !type.isGolem(gi, W.t()); ms += FRAME) W.frame(FRAME);
      W.frame(FRAME);
      if (self.lost(W, "in") !== ULT.gjTickDmg) bad.push("첫 피해 " + self.lost(W, "in") + " (기대 " + ULT.gjTickDmg + ")");
      W.step(tick);
      if (self.lost(W, "in") !== ULT.gjTickDmg * 2) bad.push("1초 뒤 피해 " + self.lost(W, "in") + " (기대 " + ULT.gjTickDmg * 2 + ")");
      if (self.lost(W, "out")) bad.push("반경 밖 적이 맞음");
      gi.x += 190; W.step(tick * 2 + 40);
      if (!self.lost(W, "out")) bad.push("거신이 움직였는데 폭풍이 따라오지 않음");
      W.step(ULT.gjDur);
      if (self.lost(W, "in") > ULT.gjTickDmg * Math.ceil(ULT.gjDur / tick)) bad.push("폭풍 틱이 너무 많음 " + self.lost(W, "in"));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "틱마다 " + ULT.gjTickDmg + ", 밖 0, 따라다님");
    });
    run(G, "거신 철퇴 그림: 넓은 원 대신 맞은 적 자리에만 작은 충격 그림이 나오고, 끝나면 그림을 재사용하는가", function (done) {
      var bad = [], W = self.giantWorld([{ id: "n1", x: 700 }]), gi = W.ent("gi"), n1 = W.ent("n1");
      self.jump(W, 0, 250);
      W.step(ULT.gjTransformMs);
      api.FIELD.gales.length = 0; api.FIELD.impactBlasts.length = 0;
      n1.x = gi.x + 120; n1.y = gi.y; gi.cdUntil = 0; api.MATCH.melee = {};
      api.fireBasic(gi, 0); W.frame(FRAME);
      var blast = api.FIELD.impactBlasts[0];
      if (api.FIELD.impactBlasts.length !== 1) bad.push("충격 그림 " + api.FIELD.impactBlasts.length + "개");
      else if (Math.hypot(blast.x - n1.x, blast.y - n1.y) > 3) bad.push("맞은 적 자리가 아님");
      else if (blast.r >= ULT.gjMaceRange / 2) bad.push("그림이 넓음 " + blast.r);
      if (Object.keys(api.MATCH.melee).length) bad.push("예전 원 그림이 남음");
      W.step(1500);
      if (api.FIELD.impactBlasts.length) bad.push("그림이 끝나지 않음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "철퇴 그림 반경 " + (blast && blast.r) + ", 맞은 적 자리");
    });
    run(G, "대장장이 내려찍기 그림: 착지점에 번개와 폭발 하나가 공격 범위만큼 나오고 판정은 그대로인가", function (done) {
      var bad = [], y = self.kit.OPEN_Y.testfield, W, bs, foe;
      api.MATCH.stateByKey = {};
      W = self.kit.world("testfield", [{ id: "bs", team: "blue", char: "blacksmith", x: 200, y: y, gauge: api.GAUGE_MAX }, { id: "foe", team: "red", char: "guardian", x: 400 + ULT.bsR - 40, y: y }]);
      bs = W.ent("bs"); foe = W.ent("foe");
      api.FIELD.impactBlasts.length = 0; api.MATCH.melee = {};
      api.useUlt(bs, 0, 200);
      for (var ms = 0; ms < 3000 && !api.FIELD.impactBlasts.length; ms += FRAME) W.frame(FRAME);
      var blast = api.FIELD.impactBlasts[0];
      if (!blast) bad.push("폭발이 안 생김");
      else {
        if (Math.hypot(blast.x - bs.x, blast.y - bs.y) > 3) bad.push("착지점이 아님");
        if (blast.r !== ULT.bsR + api.BODY_R) bad.push("반경 " + blast.r);
        if (blast.constructor.name !== "ThunderBlast") bad.push("종류 " + blast.constructor.name);
      }
      if (Object.keys(api.MATCH.melee).length) bad.push("예전 원 그림이 남음");
      if (foe.hp !== foe.maxHp - ULT.bsDmg) bad.push("범위 안 적 피해 " + (foe.maxHp - foe.hp));
      W.step(1500);
      if (api.FIELD.impactBlasts.length) bad.push("그림이 끝나지 않음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "반경 " + (blast && blast.r) + ", 피해 " + ULT.bsDmg);
    });
    run(G, "자객 그림: 돌진은 길이만큼, 회전베기는 반경만큼 칼날 선으로 나오고 예전 띠·원은 안 그리며 판정은 그대로인가", function (done) {
      var bad = [], y = self.kit.OPEN_Y.testfield, W, hm, foe, H = api.CHARS.hitman;
      api.MATCH.stateByKey = {};
      W = self.kit.world("testfield", [{ id: "hm", team: "blue", char: "hitman", x: 200, y: y }, { id: "foe", team: "red", char: "guardian", x: 300, y: y }]);
      hm = W.ent("hm"); foe = W.ent("foe");
      api.FIELD.hitmanSlashes.length = 0; api.MATCH.melee = {};
      api.fireBasic(hm, 0); W.frame(FRAME);
      if (api.FIELD.hitmanSlashes.length !== 1 || !api.FIELD.hitmanSlashes[0].d.len) bad.push("돌진 칼날 선 " + api.FIELD.hitmanSlashes.length);
      W.step(H.dashMs + H.finishDelay + 80);
      var spin = api.FIELD.hitmanSlashes.filter(function (s) { return s.d && s.d.radius; })[0];
      if (!spin) bad.push("회전베기 그림이 안 생김");
      if (Object.keys(api.MATCH.melee).length) bad.push("예전 띠·원 그림이 남음");
      if (foe.hp !== foe.maxHp - H.dashDmg - H.dmg) bad.push("피해 " + (foe.maxHp - foe.hp) + " (기대 " + (H.dashDmg + H.dmg) + ")");
      W.step(1200);
      if (api.FIELD.hitmanSlashes.length) bad.push("그림이 끝나지 않음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "돌진·회전베기 그림과 피해 " + (H.dashDmg + H.dmg));
    });
    run(G, "수문장 창벽 그림: 판정 반경으로 창을 휘두르는 그림이 나오고, 기본 공격은 예전 부채꼴을 유지하며 피해가 그대로인가", function (done) {
      var bad = [], y = self.kit.OPEN_Y.testfield, W, gd, foe;
      api.MATCH.stateByKey = {};
      W = self.kit.world("testfield", [{ id: "gd", team: "blue", char: "guardian", x: 300, y: y, gauge: api.GAUGE_MAX }, { id: "foe", team: "red", char: "guardian", x: 400, y: y }]);
      gd = W.ent("gd"); foe = W.ent("foe");
      api.FIELD.impactBlasts.length = 0; api.MATCH.melee = {};
      api.useUlt(gd, 0); W.frame(FRAME);
      var wall = api.FIELD.impactBlasts[0];
      if (!wall || wall.constructor.name !== "GuardianWallBlast" || wall.r <= ULT.gdR) bad.push("창벽 폭발 " + (wall && wall.r));
      if (Object.keys(api.MATCH.melee).length) bad.push("예전 원 그림이 남음");
      if (foe.hp !== foe.maxHp - ULT.gdDmg) bad.push("피해 " + (foe.maxHp - foe.hp));
      W.step(1500);
      if (api.FIELD.impactBlasts.length) bad.push("창벽 그림이 끝나지 않음");
      api.fireBasic(gd, 0); W.frame(FRAME);
      if (!Object.keys(api.MATCH.melee).length) bad.push("기본 공격 부채꼴이 사라짐");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "창벽 반경 " + (wall && wall.r) + ", 피해 " + ULT.gdDmg);
    });
    run(G, "저격수 그림: 기본 공격은 총구 빛과 적중 표시, 스킬은 궤적과 적중 폭발이 나오고 피해가 그대로인가", function (done) {
      var bad = [], y = self.kit.OPEN_Y.testfield, W, sn, foe, C = api.CHARS.sniper;
      api.MATCH.stateByKey = {};
      W = self.kit.world("testfield", [{ id: "sn", team: "blue", char: "sniper", x: 200, y: y, gauge: api.GAUGE_MAX }, { id: "foe", team: "red", char: "guardian", x: 420, y: y }]);
      sn = W.ent("sn"); foe = W.ent("foe");
      api.FIELD.sniperMarks.length = 0; api.FIELD.impactBlasts.length = 0;
      api.fireBasic(sn, 0); W.frame(FRAME);
      if (api.FIELD.sniperMarks.length !== 1) bad.push("기본 공격 총구 빛만 나와야 함 " + api.FIELD.sniperMarks.length);
      W.step(450);
      if (foe.hp !== foe.maxHp - C.dmg) bad.push("기본 공격 피해 " + (foe.maxHp - foe.hp));
      W.step(1500);
      if (api.FIELD.sniperMarks.length) bad.push("기본 공격 그림이 끝나지 않음");
      var before = foe.hp;
      api.useUlt(sn, 0); W.frame(FRAME);
      var lane = api.FIELD.sniperMarks.filter(function (m) { return m.p && m.p.d.isSkill; })[0];
      if (!lane) bad.push("스킬 궤적이 안 생김");
      W.step(500);
      if (before - foe.hp !== ULT.pnDmg) bad.push("스킬 피해 " + (before - foe.hp));
      if (!api.FIELD.impactBlasts.length) bad.push("스킬 적중 폭발이 안 생김");
      W.step(2000);
      if (api.FIELD.sniperMarks.length || api.FIELD.impactBlasts.length) bad.push("스킬 그림이 끝나지 않음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "기본 " + C.dmg + ", 스킬 " + ULT.pnDmg);
    });
    run(G, "프레임 제한: 화면이 60·90·120·144Hz 여도 초당 60장 안팎만 그리고, 취소·오류가 다른 콜백을 막지 않는가", function (done) {
      var bad = [], shown = [], Limiter = window.PortalFrameRateLimiter, realTimeout = window.setTimeout;
      [60, 90, 120, 144].forEach(function (hz) {
        var waiting = [], limiter = new Limiter(function (fn) { waiting.push(fn); }), drawn = 0, next = function () { drawn++; limiter.request(next); };
        limiter.request(next);
        for (var i = 0; i <= hz * 10; i++) { var batch = waiting; waiting = []; batch.forEach(function (fn) { fn(1000 + i * 1000 / hz); }); }
        var fps = drawn / 10;
        shown.push(hz + "Hz→" + fps);
        if (fps < 59 || fps > 61) bad.push(hz + "Hz 에서 " + fps + "장");
      });
      var waiting = [], limiter = new Limiter(function (fn) { waiting.push(fn); }), calls = [], thrown = [];
      window.setTimeout = function (fn) { thrown.push(fn); };
      limiter.request(function () { calls.push("a"); throw new Error("x"); });
      var gone = limiter.request(function () { calls.push("gone"); });
      limiter.request(function () { calls.push("c"); });
      limiter.cancel(gone);
      waiting.pop()(1000);
      window.setTimeout = realTimeout;
      if (calls.join() !== "a,c") bad.push("콜백 실행 " + calls.join());
      if (thrown.length !== 1) bad.push("오류 전달 " + thrown.length);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : shown.join(", "));
    });
    run(G, "공격·스킬 버튼: 둥근 자르기·배경 흐림이 없고, 준비 빛은 미리 만든 층의 애니메이션이며 값은 transform 으로만 바뀌는가", function (done) {
      var bad = [], ult = document.getElementById("btnUlt"), atk = document.getElementById("btnAtk"), top = document.getElementById("hudTop");
      if (document.querySelector(".meterClip")) bad.push("둥근 자르기 층이 남음");
      [ult, atk].forEach(function (b) { if (getComputedStyle(b).boxShadow !== "none") bad.push(b.id + " 그림자"); });
      if (getComputedStyle(ult, "::after").content === "none") bad.push("준비 빛 층이 없음");
      if ((getComputedStyle(top).backdropFilter || "none") !== "none") bad.push("위쪽 HUD 배경 흐림");
      if (ult.firstChild.className !== "fill" || atk.firstChild.className !== "cd") bad.push("게이지 칸 위치");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "버튼·위쪽 HUD 모두 가벼운 층만 사용");
    });
    run(G, "화염술사 메테오 그림: " + ULT.mbDelay + "ms 뒤 떨어지는 순간 범위 폭발로 바뀌는가", function (done) {
      var bad = [], y = self.kit.OPEN_Y.testfield, W, mage;
      api.MATCH.stateByKey = {};
      W = self.kit.world("testfield", [{ id: "mg", team: "blue", char: "mage", x: 200, y: y, gauge: api.GAUGE_MAX }, { id: "foe", team: "red", char: "guardian", x: 500, y: y }]);
      mage = W.ent("mg");
      api.FIELD.impactBlasts.length = 0;
      api.useUlt(mage, 0, 300); W.frame(FRAME);
      if (api.FIELD.bursts.length !== 1) bad.push("떨어지는 메테오 " + api.FIELD.bursts.length + "개");
      if (api.FIELD.impactBlasts.length) bad.push("땅에 닿기 전에 폭발");
      W.step(ULT.mbDelay + 100);
      var blast = api.FIELD.impactBlasts[0];
      if (api.FIELD.bursts.length) bad.push("메테오가 남음");
      if (!blast || blast.r !== ULT.mbR) bad.push("폭발 반경 " + (blast && blast.r));
      W.step(2000);
      if (api.FIELD.impactBlasts.length) bad.push("폭발 그림이 끝나지 않음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "낙하 뒤 반경 " + ULT.mbR + " 폭발");
    });
    run(G, "거신 철퇴: 변신 중 기본 공격이 반경 " + ULT.gjMaceRange + " 안의 가장 가까운 적 1명에게만 " + ULT.gjMaceDmg + "의 피해를 주고 기절은 없는가", function (done) {
      var bad = [], W = self.giantWorld([{ id: "n1", x: 700 }, { id: "n2", x: 740, dy: 20 }, { id: "far", x: 760, dy: 60 }]), gi = W.ent("gi"), n1 = W.ent("n1"), n2 = W.ent("n2"), far = W.ent("far");
      self.jump(W, 0, 250);
      W.step(ULT.gjTransformMs);
      api.FIELD.gales.length = 0;
      n1.x = gi.x + 80; n1.y = gi.y; n2.x = gi.x + 130; n2.y = gi.y + 10; far.x = gi.x + ULT.gjMaceRange + 40; far.y = gi.y + 5;
      gi.cdUntil = 0; api.fireBasic(gi, 0); W.frame(FRAME);
      if (self.lost(W, "n1") !== ULT.gjMaceDmg) bad.push("가장 가까운 적 피해 " + self.lost(W, "n1") + " (기대 " + ULT.gjMaceDmg + ")");
      if (api.stunned(n1, W.t())) bad.push("철퇴에 기절이 걸림");
      if (self.lost(W, "n2") || self.lost(W, "far")) bad.push("다른 적이 같이 맞음");
      gi.cdUntil = 0; api.fireBasic(gi, 0); W.frame(FRAME);
      if (self.lost(W, "n1") !== ULT.gjMaceDmg * 2) bad.push("두 번째 휘두름도 가장 가까운 적 " + self.lost(W, "n1") + " (기대 " + ULT.gjMaceDmg * 2 + ")");
      n1.x = gi.x + 400;
      gi.cdUntil = 0; api.fireBasic(gi, 0); W.frame(FRAME);
      if (self.lost(W, "n2") !== ULT.gjMaceDmg) bad.push("가까운 적이 바뀌면 그 적: " + self.lost(W, "n2") + " (기대 " + ULT.gjMaceDmg + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "가장 가까운 1명만 " + ULT.gjMaceDmg + "·기절 없음, 대상이 바뀌면 다음 적");
    });
    run(G, "거신 패시브: 변신 중에만 받는 피해가 " + Math.round((1 - ULT.gjDef) * 100) + "% 줄고 막은 피해로 쌓이는가", function (done) {
      var bad = [], W = self.giantWorld([{ id: "foe", x: 200 + 600 }]), gi = W.ent("gi");
      api.damage(gi, 100, "foe", false, null);
      if (self.lost(W, "gi") !== 100) bad.push("변신 전 피해 " + self.lost(W, "gi"));
      gi.hp = gi.maxHp; gi.blocked = 0;
      self.jump(W, 0, 250);
      api.damage(gi, 100, "foe", false, null);
      var want = Math.round(100 * ULT.gjDef);
      if (self.lost(W, "gi") !== want) bad.push("변신 중 피해 " + self.lost(W, "gi") + " (기대 " + want + ")");
      if (Math.round(gi.blocked) !== 100 - want) bad.push("막은 피해 " + Math.round(gi.blocked) + " (기대 " + (100 - want) + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "변신 전 100 → 변신 중 " + want + ", 막은 피해 " + (100 - want));
    });
  }
}

class SkillResetTests {
  static GROUP = "광전사·투척병 확인";
  constructor(api, kit) { this.api = api; this.kit = kit; }

  register() {
    var api = this.api, kit = this.kit, run = kit.run, ULT = api.ULT, G = SkillResetTests.GROUP, y = kit.OPEN_Y.testfield;
    run(G, "광전사 스킬: 쓰는 순간 기본 공격 대기시간이 초기화되는가", function (done) {
      api.MATCH.stateByKey = {};
      var W = kit.world("testfield", [{ id: "wr", team: "blue", char: "warrior", x: 200, y: y, gauge: api.GAUGE_MAX }]), wr = W.ent("wr"), bad = [];
      api.fireBasic(wr, 0); W.frame(kit.FRAME);
      if (wr.cdUntil <= W.t()) bad.push("시험 준비 실패: 기본 공격 대기 중이 아님");
      api.useUlt(wr, 0);
      if (wr.cdUntil > W.t()) bad.push("스킬을 써도 대기시간이 남음 " + Math.round(wr.cdUntil - W.t()) + "ms");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "스킬 사용 즉시 기본 공격 가능");
    });
    run(G, "투척병 독병(기본 공격)과 독안개(스킬)는 겹치면 둘 다 들어가고, 독병끼리는 한 번만 들어가는가(2026-11-06 선생님 요청)", function (done) {
      function measure(basics, fog) {
        api.MATCH.stateByKey = {};
        var W = kit.world("testfield", [{ id: "th", team: "blue", char: "thrower", x: 200, y: y, gauge: api.GAUGE_MAX }, { id: "foe", team: "red", char: "guardian", x: 500, y: y }]), th = W.ent("th"), foe = W.ent("foe");
        for (var i = 0; i < basics; i++) api.fireBasic(th, 0, 300);
        if (fog) api.useUlt(th, 0, 300);
        for (var i = 0; i < (ULT.fgDur + 2000) / 100; i++) { W.step(100); foe.poisonUntil = 0; foe.poisonNext = 0; }
        return foe.maxHp - foe.hp;
      }
      var one = measure(1, false), fog = measure(0, true), both = measure(1, true), two = measure(2, false);
      var stacks = both >= one + fog - 1, stacks2 = two >= one * 2 - 1;
      done(stacks && !stacks2 ? "pass" : "fail", "독병 1개 " + one + " · 독안개 " + fog + " · 둘이 겹침 " + both + " (합 " + (one + fog) + "이면 겹쳐 쌓임, 아니면 한 번만) · 독병 2개 겹침 " + two + " (두 배 " + one * 2 + "면 쌓임). 겹침 판정: 독안개+독병 " + (stacks ? "쌓임" : "한 번만") + ", 독병끼리 " + (stacks2 ? "쌓임" : "한 번만"));
    });
  }
}

class AstrologerTests {
  static GROUP = "점성술사";
  constructor(api, kit) { this.api = api; this.kit = kit; }

  lost(W, id) { var E = W.ent(id); return E.maxHp - E.hp; }

  astroWorld(foes, allies) {
    var y = this.kit.OPEN_Y.testfield;
    this.api.MATCH.stateByKey = {};
    var list = [{ id: "as", team: "blue", char: "astrologer", x: 200, y: y, gauge: this.api.GAUGE_MAX }]
      .concat((allies || []).map(function (a) { return { id: a.id, team: "blue", char: "knight", x: a.x, y: y + (a.dy || 0) }; }))
      .concat(foes.map(function (f) { return { id: f.id, team: "red", char: "guardian", x: f.x, y: y + (f.dy || 0) }; }));
    return this.kit.world("testfield", list);
  }

  register() {
    var self = this, api = this.api, run = this.kit.run, FRAME = this.kit.FRAME, ULT = api.ULT, G = AstrologerTests.GROUP, C = api.CHARS.astrologer, type = api.CHAR_TYPES.of("astrologer");
    run(G, "점성술사 기본 공격: 지정한 곳에 별똥별이 떨어져 " + ULT.sfDelay / 1000 + "초 뒤 반경 " + ULT.sfR + " 안의 적에게만 " + C.dmg + "의 피해를 주는가", function (done) {
      var bad = [], W = self.astroWorld([{ id: "mid", x: 500 }, { id: "edge", x: 500 + ULT.sfR - 4 }, { id: "out", x: 500 + ULT.sfR + api.BODY_R + 30 }], [{ id: "ally", x: 500, dy: 10 }]), as = W.ent("as");
      as.gauge = 0;
      api.fireBasic(as, 0, 300);
      W.step(ULT.sfDelay - 150);
      if (self.lost(W, "mid")) bad.push("떨어지기 전에 이미 피해 " + self.lost(W, "mid"));
      if (!api.FIELD.stars.length) bad.push("별똥별 효과가 없음");
      W.step(300);
      if (self.lost(W, "mid") !== C.dmg) bad.push("가운데 적 피해 " + self.lost(W, "mid") + " (기대 " + C.dmg + ")");
      if (self.lost(W, "edge") !== C.dmg) bad.push("가장자리 적 피해 " + self.lost(W, "edge"));
      if (self.lost(W, "out")) bad.push("반경 밖 적이 맞음");
      if (self.lost(W, "ally")) bad.push("아군이 맞음");
      if (api.FIELD.stars.length) bad.push("떨어진 뒤에도 효과가 남음");
      W.step(1500);
      if (self.lost(W, "mid") !== C.dmg) bad.push("한 번이 아님 " + self.lost(W, "mid"));
      if (as.gauge !== api.roleGauge("astrologer")) bad.push("여럿이 맞아도 게이지는 한 번만 +" + api.roleGauge("astrologer") + " (지금 " + as.gauge + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : ULT.sfDelay / 1000 + "초 뒤 반경 " + ULT.sfR + " 안에 " + C.dmg + " 한 번, 밖·아군 0, 게이지 +" + as.gauge);
    });
    run(G, "점성술사 기본 공격: 사거리 " + C.range + " 밖을 겨냥해도 " + C.range + " 까지만 떨어지는가", function (done) {
      var bad = [], W = self.astroWorld([{ id: "reach", x: 200 + C.range }, { id: "beyond", x: 200 + C.range + 200 }]), as = W.ent("as");
      api.fireBasic(as, 0, 900);
      W.step(ULT.sfDelay + 300);
      if (self.lost(W, "reach") !== C.dmg) bad.push("사거리 끝 적 피해 " + self.lost(W, "reach"));
      if (self.lost(W, "beyond")) bad.push("사거리 밖 적이 맞음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "900 을 겨냥해도 " + C.range + " 에 떨어짐");
    });
    run(G, "점성술사 기본 공격: 조준 없이 쓰면 가장 가까운 적 위치에 떨어지는가", function (done) {
      var bad = [], W = self.astroWorld([{ id: "near", x: 200 + 250 }, { id: "far", x: 200 + 250 + ULT.sfR + 80 }]), as = W.ent("as");
      api.fireBasic(as, 0);
      W.step(ULT.sfDelay + 300);
      if (self.lost(W, "near") !== C.dmg) bad.push("가까운 적 피해 " + self.lost(W, "near"));
      if (self.lost(W, "far")) bad.push("먼 적이 맞음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "가장 가까운 적 위치에 떨어짐");
    });
    run(G, "점성술사 스킬: 지정한 곳(최대 " + ULT.agCast + ")에 " + ULT.agDur / 700 + "초짜리 블랙홀이 생기고 게이지가 0이 되며, 시전자는 움직이고 공격할 수 있는가", function (done) {
      var bad = [], W = self.astroWorld([{ id: "near", x: 200 + 600 }]), as = W.ent("as");
      api.useUlt(as, 0, 300);
      var holes = api.FIELD.holes.slice();
      if (holes.length !== 1) bad.push("블랙홀 " + holes.length + "개");
      else {
        var e = holes[0].e;
        if (Math.abs(e.x - 500) > 2) bad.push("놓인 위치 " + e.x + " (기대 500)");
        if (e.follow) bad.push("시전자를 따라다님");
        if (e.dur !== ULT.agDur || e.r !== ULT.agR || e.boom !== ULT.agBoomDmg) bad.push("수치 " + e.dur + "·" + e.r + "·" + e.boom);
      }
      if (as.gauge !== 0) bad.push("게이지 " + as.gauge);
      W.frame(FRAME);
      if (api.speedOf(as) !== C.speed) bad.push("시전 뒤 이동속도 " + api.speedOf(as) + " (기대 " + C.speed + ")");
      if (type.isRooted(as, W.t()) || type.cannotAttack(as, W.t())) bad.push("움직임·공격이 막힘");
      as.cdUntil = 0; api.fireBasic(as, 0, 300);
      if (!api.FIELD.stars.length) bad.push("블랙홀 중에 기본 공격이 안 나감");
      W.step(ULT.agDur + 400);
      if (api.FIELD.holes.length > 0) bad.push("끝난 뒤에도 블랙홀이 남음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "300 앞에 설치·게이지 0·이동 " + api.speedOf(as) + "·기본 공격 가능·끝나면 사라짐");
    });
    run(G, "점성술사 스킬: 사거리는 최대 " + ULT.agCast + "이고, 자동 조준이면 가장 가까운 적 위치에 생기는가", function (done) {
      var bad = [], W = self.astroWorld([{ id: "near", x: 200 + 250, dy: 120 }]), as = W.ent("as"), near = W.ent("near");
      api.useUlt(as, 0, 900);
      var far = api.FIELD.holes.slice()[0];
      if (!far || Math.abs(far.e.x - (200 + ULT.agCast)) > 2) bad.push("멀리 겨냥했을 때 위치 " + (far && far.e.x) + " (기대 " + (200 + ULT.agCast) + ")");
      api.FIELD.holes.length = 0;
      as.gauge = api.GAUGE_MAX; as.skillUntil = 0;
      api.useUlt(as, 0);
      var auto = api.FIELD.holes.slice()[0];
      if (!auto || Math.hypot(auto.e.x - near.x, auto.e.y - near.y) > 2) bad.push("자동 조준 위치 " + (auto && auto.e.x + "," + auto.e.y) + " (적 " + Math.round(near.x) + "," + Math.round(near.y) + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "900 을 겨냥해도 " + ULT.agCast + " 까지만, 자동 조준은 가장 가까운 적 위치");
    });
    run(G, "점성술사 블랙홀: 반경 " + ULT.agR + " 안의 적만 중심(" + ULT.agGap + ")까지 끌려오고, 시전자가 움직여도 제자리에 있는가", function (done) {
      var bad = [], W = self.astroWorld([{ id: "in", x: 300 + 250, dy: 30 }, { id: "out", x: 300 + ULT.agR + 120 }], [{ id: "ally", x: 300 + 200 }]), as = W.ent("as"), inn = W.ent("in"), out = W.ent("out"), ally = W.ent("ally");
      var outX = out.x, allyX = ally.x;
      api.useUlt(as, 0, 100);
      var hole = api.FIELD.holes.slice()[0];
      as.x -= 120;
      W.step(ULT.agDur - 600);
      var d = Math.hypot(inn.x - hole.e.x, inn.y - hole.e.y);
      if (Math.abs(d - ULT.agGap) > 8) bad.push("끌려온 적과 중심의 거리 " + Math.round(d) + " (기대 " + ULT.agGap + ")");
      if (Math.abs(out.x - outX) > 1) bad.push("반경 밖 적이 끌려옴");
      if (Math.abs(ally.x - allyX) > 1) bad.push("아군이 끌려감");
      if (hole.e.x !== 300) bad.push("블랙홀이 움직임 " + hole.e.x);
      if (self.lost(W, "in")) bad.push("끌려오는 동안 피해 " + self.lost(W, "in"));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "반경 안 거리 " + Math.round(d) + ", 밖·아군 제자리, 블랙홀 고정");
    });
    run(G, "점성술사 폭발: 블랙홀이 끝나는 순간 반경 안의 적에게만 " + ULT.agBoomDmg + "의 피해를 주고, 시전자가 쓰러져도 폭발하는가", function (done) {
      var bad = [], W = self.astroWorld([{ id: "in", x: 300 + 250, dy: 30 }, { id: "out", x: 300 + ULT.agR + 120 }]), as = W.ent("as");
      api.useUlt(as, 0, 100);
      W.step(1000);
      api.damage(as, 9999, "in", false, null);
      W.step(ULT.agDur - 1400);
      if (self.lost(W, "in")) bad.push("끝나기 전에 이미 피해 " + self.lost(W, "in"));
      W.step(700);
      if (self.lost(W, "in") !== ULT.agBoomDmg) bad.push("폭발 피해 " + self.lost(W, "in") + " (기대 " + ULT.agBoomDmg + ")");
      if (self.lost(W, "out")) bad.push("반경 밖 적이 맞음");
      W.step(1500);
      if (self.lost(W, "in") !== ULT.agBoomDmg) bad.push("폭발이 한 번이 아님 " + self.lost(W, "in"));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "끝나기 전 0, 시전자가 쓰러져도 끝나는 순간 " + ULT.agBoomDmg + " 한 번, 밖 0");
    });
    run(G, "점성술사: 마법사 직업군이고 체력·패시브 설정이 맞는가", function (done) {
      var bad = [];
      if (C.role !== "caster") bad.push("직업군 " + C.role);
      if (!/기절/.test(type.passiveDesc())) bad.push("패시브 설명: " + type.passiveDesc());
      if (!/별똥별/.test(type.basicDesc()) || !/블랙홀/.test(type.ultDesc())) bad.push("설명 문장");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "마법사·체력 " + C.hp + "·" + type.passiveDesc());
    });
    run(G, "점성술사 패시브: " + ULT.sfStunEvery + "번째 기본 공격(적중이 아니라 사용 횟수)마다 별똥별에 맞은 모든 적이 " + ULT.sfStunMs / 700 + "초 기절하는가", function (done) {
      var bad = [], W = self.astroWorld([{ id: "a", x: 500 }, { id: "b", x: 500 + 40 }]), as = W.ent("as"), a = W.ent("a"), b = W.ent("b"), stunned = [];
      function shoot(reach) {
        as.cdUntil = 0; api.fireBasic(as, 0, reach);
        W.step(ULT.sfDelay + 100);
        var hit = api.stunned(a, W.t()) && api.stunned(b, W.t());
        var left = a.stunUntil - W.t();
        W.step(ULT.sfStunMs + 200);
        return { stun: hit, left: left };
      }
      var every = ULT.sfStunEvery, shots = [], wanted = "";
      for (var shotNo = 1; shotNo <= every * 2; shotNo++) {
        shots.push(shoot(shotNo < every ? 100 : 300));
        wanted += shotNo % every === 0 ? "O" : "-";
      }
      shots.forEach(function (s, i) { stunned.push(s.stun ? "O" : "-"); });
      if (stunned.join("") !== wanted) bad.push("기절 순서 " + stunned.join("") + " (기대 " + wanted + ": 처음 몇 번은 빈 곳을 쏴서 적중 0이어도 사용 횟수로 셈)");
      var firstStunLeft = shots[every - 1].left;
      if (Math.abs(firstStunLeft - ULT.sfStunMs) > 120) bad.push("기절 길이 " + Math.round(firstStunLeft) + "ms (기대 " + ULT.sfStunMs + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "사용 " + every + "·" + every * 2 + "번째에만 기절 " + Math.round(firstStunLeft) + "ms, 두 적 모두");
    });
  }
}


class TestPanel {
  static STATUS_LABEL = { pass: "통과", fail: "문제", info: "확인 필요" };
  static PANEL_CSS =
  "#tbTest{position:fixed;inset:0;z-index:2147482000;overflow-y:auto;background:rgba(8,14,11,.96);color:#EEF2EE;font-family:var(--sg-font);padding:54px 16px 32px}" +
  "#tbTest .box{max-width:1000px;margin:0 auto}" +
  "#tbTest h2{font-size:24px;font-weight:800;margin-bottom:6px}" +
  "#tbTest .sum{font-size:15px;color:#A3B0A6;margin-bottom:14px}" +
  "#tbTest .btns{display:flex;gap:8px;margin-bottom:16px}" +
  "#tbTest button{height:36px;padding:0 14px;border-radius:6px;border:1px solid rgba(255,255,255,.32);background:rgba(255,255,255,.07);color:#EEF2EE;font:inherit;font-size:14px;font-weight:700;cursor:pointer}" +
  "#tbTest h3{font-size:17px;font-weight:800;margin:18px 0 8px;padding-left:8px;border-left:3px solid #D97B4F}" +
  "#tbTest .row{display:grid;grid-template-columns:86px 1fr;gap:4px 12px;padding:10px 12px;border:1px solid rgba(255,255,255,.12);border-radius:8px;background:rgba(16,24,19,.82);margin-bottom:6px}" +
  "#tbTest .tag{align-self:start;text-align:center;font-size:13px;font-weight:800;border-radius:4px;padding:3px 0}" +
  "#tbTest .pass .tag{background:rgba(62,142,94,.35);color:#9BE3B5}" +
  "#tbTest .fail .tag{background:rgba(224,71,76,.35);color:#FFB3B3}" +
  "#tbTest .info .tag{background:rgba(242,194,48,.28);color:#FFE08A}" +
  "#tbTest .nm{font-size:15px;font-weight:800;line-height:1.4}" +
  "#tbTest .dt{grid-column:2;font-size:14px;line-height:1.5;color:#CFD8D0;word-break:keep-all}" +
  "@media (max-width:560px){#tbTest .row{grid-template-columns:1fr}#tbTest .dt{grid-column:1}}";

  static escape(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  static render(results, ms, rerun) {
  var el = document.getElementById("tbTest");
  if (!el) {
    var st = document.createElement("style"); st.textContent = TestPanel.PANEL_CSS; document.head.appendChild(st);
    el = document.createElement("div"); el.id = "tbTest"; document.body.appendChild(el);
  }
  var count = { pass: 0, fail: 0, info: 0 }, groups = [];
  results.forEach(function (r) { count[r.status]++; if (groups.indexOf(r.group) < 0) groups.push(r.group); });
  el.innerHTML = '<div class="box"><h2>팀 배틀 상호작용 검사</h2>' +
    '<div class="sum">통과 ' + count.pass + " · 문제 " + count.fail + " · 확인 필요 " + count.info + " — " + (ms / 1000).toFixed(1) + "초 걸림</div>" +
    '<div class="btns"><button type="button" data-act="rerun">다시 검사</button><button type="button" data-act="close">닫기</button></div>' +
    groups.map(function (g) {
      return "<h3>" + TestPanel.escape(g) + "</h3>" + results.filter(function (r) { return r.group === g; }).map(function (r) {
        return '<div class="row ' + r.status + '"><span class="tag">' + TestPanel.STATUS_LABEL[r.status] + '</span><div class="nm">' + TestPanel.escape(r.name) + '</div><div class="dt">' + TestPanel.escape(r.detail) + "</div></div>";
      }).join("");
    }).join("") + "</div>";
  el.onclick = function (e) {
    var act = e.target.getAttribute && e.target.getAttribute("data-act");
    if (act === "close") el.remove();
    if (act === "rerun") rerun();
  };
  window.TB_TEST_RESULTS = results;
  }
}

export function runTeamBattleTests(api) {
  TestField.install(api);
  function once() {
    if (!api.isIdle()) { alert("방에 들어가 있지 않은 첫 화면에서만 검사할 수 있어요."); return; }
    var mapBefore = api.currentMap(), started = performance.now(), results, offsetBefore = api.CLOCK.serverOffset;
    api.CLOCK.serverOffset = 0;
    function restore() { api.CLOCK.serverOffset = offsetBefore; api.finish(mapBefore); }
    try { results = new ResultCollector(api).collect(); }
    catch (err) { restore(); throw err; }
    results.pending.then(function () { restore(); TestPanel.render(results, performance.now() - started, once); }, function (err) { restore(); throw err; });
  }
  new GuardGate().whenOpen().then(once);
}

class GuardGate {
  static WAIT_MS = 8000;
  static CHECK_EVERY_MS = 50;
  static keysReachGame() {
    var reached = false, listener = function () { reached = true; };
    window.addEventListener("keydown", listener);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "F24", key: "F24" }));
    window.removeEventListener("keydown", listener);
    return reached;
  }
  whenOpen() {
    var giveUpAt = performance.now() + GuardGate.WAIT_MS;
    return new Promise(function (resolve) {
      (function check() {
        if (GuardGate.keysReachGame() || performance.now() > giveUpAt) resolve();
        else setTimeout(check, GuardGate.CHECK_EVERY_MS);
      })();
    });
  }
}

class MinionSkillTests {
  static OPEN_PRACTICE_Y = 675;
  static GROUP = "해골 병사와 스킬";
  constructor(api, kit) { this.api = api; this.kit = kit; }

  holeWorld(withHole) {
    var api = this.api, y = MinionSkillTests.OPEN_PRACTICE_Y;
    api.MATCH.stateByKey = {};
    var W = this.kit.world("practice", [
      { id: "as", team: "blue", char: "astrologer", x: 200, y: y, gauge: api.GAUGE_MAX },
      { id: "nc", team: "red", char: "necro", x: 750, y: y + 300, gauge: api.GAUGE_MAX }
    ]);
    var nc = W.ent("nc"), as = W.ent("as");
    api.useUlt(nc, Math.PI / 2);
    W.step(api.ULT.smRiseMs + 100);
    nc.minions.forEach(function (m, i) { m.x = 330; m.y = y + i * 40; m.cdUntil = Infinity; });
    if (withHole) api.useUlt(as, 0, 300);
    return W;
  }

  register() {
    var self = this, api = this.api, run = this.kit.run, ULT = api.ULT, G = MinionSkillTests.GROUP, y = this.kit.OPEN_Y.testfield;
    run(G, "점성술사 블랙홀: 해골 병사도 중심으로 끌려오고, 끝나는 순간 폭발 피해 " + ULT.agBoomDmg + "을 받는가", function (done) {
      var bad = [], control = self.holeWorld(false);
      control.step(700);
      var dc = Math.min.apply(null, control.ent("nc").minions.map(function (m) { return Math.hypot(m.x - 500, m.y - MinionSkillTests.OPEN_PRACTICE_Y); }));
      var pulled = self.holeWorld(true);
      pulled.step(700);
      var dp = Math.min.apply(null, pulled.ent("nc").minions.map(function (m) { return Math.hypot(m.x - 500, m.y - MinionSkillTests.OPEN_PRACTICE_Y); }));
      if (!(dp < dc - 20)) bad.push("끌려오지 않음: 블랙홀 있음 " + Math.round(dp) + " / 없음 " + Math.round(dc));
      pulled.step(ULT.agDur + 400);
      var hp = pulled.ent("nc").minions.map(function (m) { return m.hp; });
      if (!hp.every(function (h) { return h === ULT.smHp - ULT.agBoomDmg; })) bad.push("폭발 피해 " + hp.join("·") + " (기대 " + (ULT.smHp - ULT.agBoomDmg) + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "끌려옴(중심까지 " + Math.round(dp) + " < " + Math.round(dc) + "), 폭발로 체력 " + ULT.smHp + " → " + (ULT.smHp - ULT.agBoomDmg));
    });
    run(G, "클레릭 요한계시록: 적 해골 병사는 피해를 받지 않고, 아군 해골 병사도 회복되지 않는가", function (done) {
      api.MATCH.stateByKey = {};
      var W = self.kit.world("testfield", [
        { id: "cl", team: "blue", char: "cleric", x: 200, y: y, gauge: api.GAUGE_MAX },
        { id: "ea", team: "red", char: "necro", x: 750, y: y + 600, gauge: api.GAUGE_MAX },
        { id: "al", team: "blue", char: "necro", x: 150, y: y + 600, gauge: api.GAUGE_MAX }
      ]);
      var cl = W.ent("cl"), ea = W.ent("ea"), al = W.ent("al"), bad = [];
      api.useUlt(ea, Math.PI / 2); api.useUlt(al, Math.PI / 2);
      W.step(ULT.smRiseMs + 100);
      ea.minions.forEach(function (m) { m.cdUntil = Infinity; });
      var enemy = ea.minions[0], ally = al.minions[0];
      ally.hp = ULT.smHp - 30;
      var enemyBefore = enemy.hp, allyBefore = ally.hp;
      cl.gauge = api.GAUGE_MAX;
      api.useUlt(cl, 0);
      W.frame(1);
      if (enemy.hp !== enemyBefore) bad.push("적 해골 체력이 바뀜 " + enemyBefore + " → " + enemy.hp);
      W.step(ULT.rvDur + 500);
      if (ally.hp !== allyBefore) bad.push("아군 해골 체력이 바뀜 " + allyBefore + " → " + ally.hp);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "적 해골 피해 없음, 아군 해골 회복 없음");
    });
    run(G, "결투가 능력치 표: 사거리에 돌진 거리 " + api.CHARS.duelist.dashRange + " 가 적히는가", function (done) {
      var html = api.statTable("duelist"), want = "<th>사거리</th><td>" + api.CHARS.duelist.dashRange + "</td>";
      done(html.indexOf(want) < 0 ? "fail" : "pass", html.indexOf(want) < 0 ? "표에 " + want + " 없음" : "사거리 " + api.CHARS.duelist.dashRange);
    });
  }
}

class AimGuideReachTests {
  static GROUP = "스킬 조준 범위";
  static EDGE = 4;
  constructor(api, kit) { this.api = api; this.kit = kit; }
  hurtOrMoved(E, x, y) { return E.hp < E.maxHp || Math.hypot(E.x - x, E.y - y) > 2; }
  trial(c, d) {
    var api = this.api, y = c.y || this.kit.OPEN_Y.testfield, foe = c.place(d, y), team = c.ally ? "blue" : "red";
    var W = this.kit.world(c.map || "testfield", [{ id: "me", team: "blue", char: c.char, x: 200, y: y, gauge: api.GAUGE_MAX }, { id: "t", team: team, char: "guardian", x: foe.x, y: foe.y }]), T = W.ent("t");
    if (c.ally) T.hp = T.maxHp - 200;
    var hp0 = T.hp;
    api.useUlt(W.ent("me"), 0, c.reach); W.step(c.ms);
    return c.ally ? T.hp > hp0 : this.hurtOrMoved(T, foe.x, foe.y);
  }
  cases() {
    var api = this.api, U = api.ULT, R = api.BODY_R, half = R / 2, round = function (r) { return function (d, y) { return { x: 400, y: y + d }; }; };
    return [
      { name: "화염술사 메테오", char: "mage", reach: 200, ms: 3000, edge: U.mbR + R, place: round() },
      { name: "대장장이 내려찍기", char: "blacksmith", reach: 200, ms: 3000, edge: U.bsR + R, place: round() },
      { name: "투척병 독안개", char: "thrower", reach: 200, ms: 3000, edge: U.fgR + half, place: round() },
      { name: "점성술사 블랙홀", char: "astrologer", reach: 200, ms: 2000, edge: U.agR + half, place: round() },
      { name: "창술사 창 찌르기(옆)", char: "lancer", reach: 200, ms: U.lnWind + 600, edge: U.lnW / 2 + R, place: function (d, y) { return { x: 380, y: y + d }; } },
      { name: "방패병 밀어내기(옆)", char: "shielder", reach: 200, ms: 1200, edge: U.sgWidth / 2 + R, place: function (d, y) { return { x: 300, y: y + d }; } },
      { name: "방패병 밀어내기(앞)", char: "shielder", reach: 200, ms: 1200, edge: U.sgPushLen + R, place: function (d, y) { return { x: 200 + d, y: y }; } },
      { name: "저격수 거대 탄환(옆)", char: "sniper", reach: 200, ms: 1500, edge: U.pnPr + R, place: function (d, y) { return { x: 600, y: y + d }; } },
      { name: "아르카 결계", char: "arca", reach: 200, ms: U.akDelay + 300, edge: U.akR, place: round() }
    ];
  }
  register() {
    var self = this, api = this.api, run = this.kit.run, G = AimGuideReachTests.GROUP, E = AimGuideReachTests.EDGE;
    this.cases().forEach(function (c) {
      run(G, c.name + ": 빨간 조준 범위 가장자리(" + c.edge + ") 바로 안쪽은 맞고 바로 바깥은 안 맞는가", function (done) {
        var bad = [];
        if (!self.trial(c, c.edge - E)) bad.push("안쪽 " + (c.edge - E) + " 이 안 맞음");
        if (self.trial(c, c.edge + E)) bad.push("바깥 " + (c.edge + E) + " 이 맞음");
        done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "경계 " + c.edge + " ±" + E);
      });
    });
    run(G, "드루이드 부쉬: 빨간 정사각형 안 모서리의 아군은 회복하고 바로 바깥은 회복하지 않는가", function (done) {
      var bad = [], h = api.ULT.drR, y = MinionSkillTests.OPEN_PRACTICE_Y;
      var probe = api.useUlt && self.kit.world("practice", [{ id: "me", team: "blue", char: "druid", x: 200, y: y, gauge: api.GAUGE_MAX }]);
      api.useUlt(probe.ent("me"), 0, 200); probe.frame(self.kit.FRAME);
      var g = api.FIELD.groves[0].e, cx = g.x, cy = g.y;
      var at = function (dx, dy) { return { name: "", char: "druid", reach: 200, ms: 1500, ally: true, map: "practice", y: y, place: function () { return { x: cx + dx, y: cy + dy }; } }; };
      if (!self.trial(at(h - E, h - E), 0)) bad.push("안 모서리 아군이 회복 안 됨");
      if (self.trial(at(h + E, 0), 0)) bad.push("오른쪽 바깥 아군이 회복됨");
      if (self.trial(at(0, -h - E), 0)) bad.push("위쪽 바깥 아군이 회복됨");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "부쉬 중심 (" + cx + ", " + cy + ") 한 변 " + h * 2);
    });
  }
}

class RangerGaugeTests {
  static GROUP = "궁수 게이지";
  constructor(api, kit) { this.api = api; this.kit = kit; }

  register() {
    var api = this.api, run = this.kit.run, y = this.kit.OPEN_Y.testfield, C = api.CHARS.ranger, want = api.ROLES.shooter.gaugeOnHit;
    run(RangerGaugeTests.GROUP, "궁수 기본 공격: 화살이 1발만 맞아도 게이지 +" + want + ", 2발이 다 맞아도 +" + want + "(한 번에 한 번만)이고 카드에도 적히는가", function (done) {
      api.MATCH.stateByKey = {};
      var W = this.kit.world("testfield", [
        { id: "rg", team: "blue", char: "ranger", x: 150, y: y },
        { id: "foe", team: "red", char: "knight", x: 350, y: y }
      ]);
      var rg = W.ent("rg"), foe = W.ent("foe"), bad = [];
      api.fireBasic(rg, 0);
      W.step(C.cd + 300);
      if (rg.gauge !== want) bad.push("2발 적중 게이지 " + rg.gauge + " (기대 " + want + ")");
      var W2 = this.kit.world("testfield", [
        { id: "rg", team: "blue", char: "ranger", x: 150, y: y },
        { id: "foe", team: "red", char: "knight", x: 350, y: y }
      ]);
      var rg2 = W2.ent("rg"), foe2 = W2.ent("foe");
      api.fireBasic(rg2, 0);
      for (var i = 0; i < 60 && foe2.hp === foe2.maxHp; i++) W2.step(10);
      var hitOnce = foe2.hp < foe2.maxHp;
      foe2.y += 400;
      W2.step(C.cd + 300);
      if (!hitOnce) bad.push("시험 준비 실패: 첫 화살이 맞지 않음");
      else if (rg2.gauge !== want) bad.push("1발 적중 게이지 " + rg2.gauge + " (기대 " + want + ")");
      if (api.roleGauge("ranger") !== want) bad.push("1회당 게이지 " + api.roleGauge("ranger") + " (기대 " + want + ")");
      if (api.gaugeTextOf("ranger").indexOf("+" + want) < 0) bad.push("카드 문구 " + api.gaugeTextOf("ranger"));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "1발 적중 +" + rg2.gauge + ", 2발 적중 +" + rg.gauge + ", 카드 '" + api.gaugeTextOf("ranger") + "'");
    }.bind(this));  }
}

class AccountStatsTests {
  static GROUP = "계정 통계·최근 매치";
  constructor(api, kit) { this.api = api; this.kit = kit; this.A = api.ACCOUNT; }

  line(name, team, char, extra) {
    return Object.assign({ name: name, team: team, char: char, kills: 0, deaths: 0, assists: 0, dmg: 0, heal: 0, blocked: 0, stun: 0, slow: 0, slowWeight: 0, left: false, ai: false }, extra || {});
  }

  players(extra) {
    var L = this.api.CHAR_LIST, self = this, names = ["가", "나", "다", "라", "마", "바"];
    return names.map(function (n, i) { return self.line(n, i < 3 ? 0 : 1, L[i], (extra || {})[i]); });
  }

  report(extra) {
    return Object.assign({ matchId: "room1_1000", mode: "cup", winnerTeam: 0, myIndex: 0, players: this.players({ 0: { kills: 3, dmg: 900 }, 1: { kills: 1, dmg: 300 } }), score: [4, 1], progress: 1, iLeft: false }, extra || {});
  }

  judge() { return this.A.report.judge(); }

  plan(report) { return new this.A.Plan(report, this.judge()); }

  fakeSource(matches, rows, legacy, writes) {
    return { uid: "u1",
      readList: function () { return Promise.resolve(JSON.parse(JSON.stringify(rows))); },
      readLegacy: function () { return Promise.resolve(legacy ? JSON.parse(JSON.stringify(legacy)) : null); },
      readMatch: function (key) { return Promise.resolve(matches[key] ? JSON.parse(JSON.stringify(matches[key])) : null); },
      writeRoot: writes ? function (values) { writes.push(values); return Promise.resolve(); } : null };
  }

  fakeStore(data) {
    var writes = [];
    var database = { read: function (path) { return Promise.resolve(data[path] === undefined ? null : JSON.parse(JSON.stringify(data[path]))); }, updateRoot: function (values) { writes.push(values); return Promise.resolve(); } };
    var store = new this.A.Store(database, { uid: "u1", name: "홍길동", email: "a@b", getToken: function () { return Promise.resolve(""); } });
    return { store: store, writes: writes };
  }

  liveEntries() {
    var L = this.api.CHAR_LIST, entries = {};
    var specs = [
      ["me", "blue", 1, "나", L[0], { kills: 3, deaths: 1, assists: 2, dmg: 1234.6, heal: 45.4, blocked: 210.5, stunDealt: 1.26, slowDealt: 0.84, slowWeight: 0.4567, taken: 612.4 }],
      ["b2", "blue", 2, "둘", L[1], { kills: 1, deaths: 2, assists: 4, dmg: 640.2, heal: 300.7, blocked: 0, stunDealt: 0, slowDealt: 3.33, slowWeight: 1.111, taken: 305.2 }],
      ["b3", "blue", 3, "셋", L[2], { kills: 0, deaths: 3, assists: 1, dmg: 410, heal: 0, blocked: 12.2, stunDealt: 2.05, slowDealt: 0, slowWeight: 0, taken: 880 }],
      ["r1", "red", 1, "AI 봇", L[3], { kills: 2, deaths: 2, assists: 0, dmg: 980.5, heal: 0, blocked: 0, stunDealt: 0, slowDealt: 0, slowWeight: 0, taken: 455.5 }, true],
      ["r2", "red", 2, "넷", L[4], { kills: 2, deaths: 1, assists: 1, dmg: 777.7, heal: 10.1, blocked: 0, stunDealt: 0.5, slowDealt: 1.5, slowWeight: 0.75, taken: 120.6 }],
      ["r3", "red", 3, "다섯", L[5], { kills: 0, deaths: 0, assists: 0, dmg: 5.5, heal: 0, blocked: 0, stunDealt: 0, slowDealt: 0, slowWeight: 0, taken: 0 }]
    ];
    specs.forEach(function (s) {
      entries[s[0]] = { player: { team: s[1], slot: s[2], nickname: s[3], isAI: !!s[6] }, ent: Object.assign({ char: s[4], team: s[1], nickname: s[3] }, s[5]) };
    });
    return entries;
  }

  register() {
    var self = this, api = this.api, A = this.A, run = this.kit.run, runAsync = this.kit.runAsync, G = AccountStatsTests.GROUP;

    run(G, "MVP: 한 명만 뽑고 동점이면 이긴 팀 → 처치 → 피해 → 어시스트 → 가나다순, 나간 사람과 처치·어시스트가 없는 사람은 후보에서 빠지는가", function (done) {
      var bad = [], judge = self.judge();
      var tie = self.players({ 0: { kills: 2, dmg: 100 }, 3: { kills: 2, dmg: 100 }, 1: { kills: 1 } });
      if (JSON.stringify(judge.winners(tie, -1)) !== "[0]") bad.push("완전 동점은 가나다순 " + JSON.stringify(judge.winners(tie, -1)));
      if (JSON.stringify(judge.winners(tie, 1)) !== "[3]") bad.push("동점이면 이긴 팀 " + JSON.stringify(judge.winners(tie, 1)));
      var sameScore = self.players({ 0: { kills: 2, dmg: 100 }, 3: { kills: 1, dmg: 300 } });
      if (JSON.stringify(judge.winners(sameScore, -1)) !== "[0]") bad.push("동점이면 처치 많은 쪽 " + JSON.stringify(judge.winners(sameScore, -1)));
      if (JSON.stringify(judge.winners(sameScore, 1)) !== "[3]") bad.push("이긴 팀이 처치보다 먼저 " + JSON.stringify(judge.winners(sameScore, 1)));
      var byDamage = self.players({ 0: { kills: 1, assists: 1, dmg: 100 }, 3: { kills: 1, assists: 0, dmg: 260 } });
      if (judge.winners(byDamage, -1).length !== 1) bad.push("피해·어시스트 동점도 한 명");
      var left = self.players({ 0: { kills: 9, dmg: 2000, left: true }, 2: { kills: 1, dmg: 50 } });
      if (JSON.stringify(judge.winners(left)) !== "[2]") bad.push("나간 사람 제외 " + JSON.stringify(judge.winners(left)));
      var idle = self.players({ 0: { dmg: 3000 }, 4: { assists: 1 } });
      if (JSON.stringify(judge.winners(idle)) !== "[4]") bad.push("처치·어시스트 없음 제외 " + JSON.stringify(judge.winners(idle)));
      var win0 = self.report({ players: tie, myIndex: 0, winnerTeam: 0 }), win3 = self.report({ players: tie, myIndex: 3, winnerTeam: 0 });
      if (!self.plan(win0).mvp || self.plan(win3).mvp) bad.push("이긴 팀 쪽만 MVP 인정");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "MVP 한 명, 동점 순서·나간 사람·기여 없는 사람 제외");
    });

    run(G, "집계 대상: AI 포함 6명 경기는 양 팀 사람이 2명 이상일 때만 누적 통계에 넣고 아니면 최근 매치에만, 일반·연습모드는 둘 다 기록하지 않는가", function (done) {
      var bad = [];
      var withAi = self.report({ players: self.players({ 4: { ai: true } }) });
      var p = self.plan(withAi);
      if (!p.recordsRecent || !p.countsStats || !p.withAi) bad.push("AI 1명(양 팀 사람 2명 이상) " + JSON.stringify(p));
      var lopsided = self.plan(self.report({ players: self.players({ 4: { ai: true }, 5: { ai: true } }) }));
      if (!lopsided.recordsRecent || lopsided.countsStats || !lopsided.withAi) bad.push("레드 사람 1명 " + JSON.stringify(lopsided));
      var pure = self.plan(self.report());
      if (!pure.recordsRecent || !pure.countsStats || !pure.win) bad.push("AI 없음 " + JSON.stringify(pure));
      ["pvp", "practice"].forEach(function (mode) { if (self.plan(self.report({ mode: mode })).recordsRecent) bad.push(mode + " 기록됨"); });
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "AI 포함 양 팀 사람 2명 이상 → 둘 다, 한 팀 사람 1명 → 최근 매치만, AI 없음 → 둘 다, 일반·연습 → 없음");
    });

    run(G, "나가기: 경기 절반 뒤에 나가면 패배로 세고, 절반 전에 나가면 아무 기록도 남지 않는가", function (done) {
      var bad = [], half = A.Plan.FORFEIT_AT;
      var late = self.plan(self.report({ iLeft: true, progress: half, winnerTeam: -1, players: self.players({ 0: { left: true, kills: 9, dmg: 3000 } }) }));
      if (!late.recordsRecent || !late.countsStats || late.win || late.mvp) bad.push("절반 뒤 " + JSON.stringify(late));
      var lateWinning = self.plan(self.report({ iLeft: true, progress: 0.9, winnerTeam: 0 }));
      if (lateWinning.win) bad.push("이기던 팀이어도 나가면 패배");
      var early = self.plan(self.report({ iLeft: true, progress: half - 0.01 }));
      if (early.recordsRecent || early.countsStats) bad.push("절반 전 " + JSON.stringify(early));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "진행 " + half * 100 + "% 이상 → 패배 기록, 미만 → 기록 없음");
    });

    run(G, "받은 피해: 계정 통계는 받은 피해를 센 판만 따로 평균 내고, 받은 피해가 없던 옛 판에는 칸을 쓰지 않으며, 내 통계 표에 나오는가", function (done) {
      var bad = [], M = A.Math, ch = api.CHAR_LIST[0], none = { key: "t0", win: true, side: 0, mvp: false, at: 1 };
      var without = self.line("나", 0, ch, { kills: 1, deaths: 1, assists: 0, dmg: 100, heal: 0, blocked: 0, stun: 0, slow: 0 });
      var first = M.apply(null, without, none).node;
      if (first.c[ch].tkn !== undefined || first.c[ch].tk !== undefined) bad.push("받은 피해 없는 판에 칸이 생김 " + JSON.stringify(first.c[ch]));
      var l1 = Object.assign({}, without, { taken: 400 }), l2 = Object.assign({}, without, { taken: 201 });
      var second = M.apply(JSON.parse(JSON.stringify(first)), l1, { key: "t1", win: true, side: 0, mvp: false, at: 2 }).node;
      var third = M.apply(JSON.parse(JSON.stringify(second)), l2, { key: "t2", win: false, side: 0, mvp: false, at: 3 }).node.c[ch];
      if (third.n !== 3 || third.tkn !== 2 || third.tk !== 300.5) bad.push("받은 피해 판 수·평균 " + JSON.stringify([third.n, third.tkn, third.tk]));
      var fourth = M.apply(JSON.parse(JSON.stringify(second)), without, { key: "t3", win: true, side: 0, mvp: false, at: 4 }).node.c[ch];
      if (fourth.tkn !== 1 || fourth.tk !== 400) bad.push("받은 피해 없는 판이 평균을 바꿈 " + JSON.stringify([fourth.tkn, fourth.tk]));
      var rows = A.Table.legacyRows(M.apply(JSON.parse(JSON.stringify(second)), l2, { key: "t4", win: true, side: 0, mvp: false, at: 5 }).node);
      var html = A.myRowsHtml(rows);
      if (html.indexOf("<td>301</td>") < 0) bad.push("내 통계 표에 평균 받은 피해 301 이 없음");
      if (A.myRowsHtml(A.Table.legacyRows(first)).indexOf("<td>301</td>") >= 0) bad.push("옛 판만 있는데 받은 피해가 나옴");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "받은 피해 판 수 2·평균 300.5, 옛 판은 칸 없음·표는 '-', 새 판 평균 301");
    });

    run(G, "누적 통계: 판·승·진영·MVP 합산과 캐릭터 평균(통계 표와 같은 방식), 같은 경기 열쇠는 두 번 올라가지 않는가", function (done) {
      var bad = [], M = A.Math, ch = api.CHAR_LIST[0];
      var l1 = self.line("나", 0, ch, { kills: 3, deaths: 1, assists: 2, dmg: 1000, heal: 0, blocked: 10, stun: 1.2, slow: 0.4 });
      var l2 = self.line("나", 1, ch, { kills: 1, deaths: 3, assists: 0, dmg: 501, heal: 0, blocked: 0, stun: 0, slow: 1 });
      var c1 = M.apply(null, l1, { key: "k1", win: true, side: 0, mvp: true, at: 1 });
      var c2 = M.apply(JSON.parse(JSON.stringify(c1.node)), l2, { key: "k2", win: false, side: 1, mvp: false, at: 2 });
      var n = c2.node, c = n.c[ch];
      if (n.g !== 2 || n.w !== 1 || n.l !== 1 || n.bg !== 1 || n.bw !== 1 || n.rg !== 1 || n.rw !== 0 || n.m !== 1) bad.push("요약 " + JSON.stringify(n));
      if (c.n !== 2 || c.kn !== 2 || c.k !== 2 || c.d !== 2 || c.a !== 1 || c.dmg !== 750.5 || c.bl !== 5 || c.st !== 0.6 || c.sl !== 0.7 || c.m !== 1 || c.w !== 1) bad.push("캐릭터 " + JSON.stringify(c));
      var wantSc = Math.round((TeamBattleScore.of(l1) + TeamBattleScore.of(l2)) / 2 * 10) / 10;
      if (c.scn !== 2 || c.sc !== wantSc) bad.push("평균 환산점수 " + c.scn + "판 " + c.sc + " (기대 " + wantSc + ")");
      var old = JSON.parse(JSON.stringify(c2.node)); delete old.c[ch].scn; delete old.c[ch].sc;
      var c4 = M.apply(old, l1, { key: "k4", win: true, side: 0, mvp: false, at: 4 }).node.c[ch];
      if (c4.n !== 3 || c4.scn !== 1 || c4.sc !== TeamBattleScore.of(l1)) bad.push("옛 기록에 이어 쓰기 " + JSON.stringify([c4.n, c4.scn, c4.sc]));
      if (M.apply(n, l2, { key: "k1", win: true, side: 0, mvp: true, at: 3 }) !== null) bad.push("같은 열쇠 다시 반영됨");
      var big = { g: 0, w: 0, l: 0, bg: 0, bw: 0, rg: 0, rw: 0, m: 0, ids: {} };
      for (var i = 0; i < M.IDS_KEEP; i++) big.ids["old" + i] = 100 + i;
      var c3 = M.apply(big, l1, { key: "new", win: true, side: 0, mvp: false, at: 999 });
      if (c3.evictedKeys.join() !== "old0" || Object.keys(c3.node.ids).length !== M.IDS_KEEP || c3.node.ids.new !== 999) bad.push("열쇠 보관 " + c3.evictedKeys.join());
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "2판 합산·평균(피해 750.5·기절 0.6초·환산점수 " + c.sc + ")·옛 기록은 환산점수만 새로 셈·중복 무시·열쇠 " + M.IDS_KEEP + "개 보관");
    });

    run(G, "MVP율·승률: 분모가 유효한 판 수이고, 내 통계 표는 밴픽률 대신 MVP 횟수 칸을 쓰는가", function (done) {
      var bad = [], R = A.Rates, ch = api.CHAR_LIST[0];
      var node = { g: 8, w: 5, l: 3, bg: 4, bw: 3, rg: 4, rw: 2, m: 2, c: {} };
      node.c[ch] = { n: 8, w: 5, bg: 4, bw: 3, rg: 4, rw: 2, m: 2, kn: 8, k: 2, d: 1, a: 3, dmg: 500, hl: 0, bl: 0, st: 1, sl: 0, scn: 3, sc: 1234.4 };
      if (R.mvpRate(node) !== 0.25 || R.winRate(node) !== 0.625 || R.mvpRate({ g: 0, m: 0 }) !== null) bad.push("비율 " + R.mvpRate(node) + "·" + R.winRate(node));
      var html = A.myRowsHtml(A.Table.legacyRows(node));
      var rows = (html.match(/<tr><td class="nm">/g) || []).length, groups = (html.match(/<tr class="grp">/g) || []).length;
      if (rows !== 1 || groups !== 1) bad.push("플레이한 캐릭터·직업군만 나와야 함 " + rows + "줄·직업군 " + groups);
      var unplayed = {}; unplayed[ch] = Object.assign({}, A.Table.legacyRows(node)[ch], { picks: 0 });
      var emptyHtml = A.myRowsHtml(unplayed);
      if (emptyHtml.indexOf('class="nm"') >= 0 || emptyHtml.indexOf('class="grp"') >= 0 || emptyHtml.indexOf("아직 집계된 경기가 없어요") < 0) bad.push("판 수 0 캐릭터 숨김");
      if (html.indexOf("62.5%") < 0 || html.indexOf("(2 / 8판)") < 0 || html.indexOf("(5 / 8)") < 0 || html.indexOf("밴") >= 0) bad.push("표 내용");
      if (html.indexOf('colspan="11"') < 0) bad.push("직업군 제목 칸 수");
      if (html.indexOf("<td>1234</td>") < 0) bad.push("평균 MVP 점수 칸");
      var text = A.myStats.summaryText(node);
      if (text.indexOf("유효한 경기 8판") < 0 || text.indexOf("MVP율 25.0%") < 0 || text.indexOf("블루 75.0%") < 0 || text.indexOf("레드 50.0%") < 0) bad.push("요약 '" + text + "'");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "MVP율 2/8=25%, 승률 5/8, 플레이한 캐릭터 " + rows + "줄·직업군 " + groups + "줄만·MVP 횟수 칸");
    });

    run(G, "최근 매치 " + A.Ring.SLOTS + "칸: 빈 칸부터 쓰고, " + (A.Ring.SLOTS + 1) + "번째 판은 가장 오래된 판 자리에 들어가며, 같은 경기는 무시하는가", function (done) {
      var bad = [], Ring = A.Ring, Codec = A.Codec, stored = {};
      for (var i = 0; i < Ring.SLOTS; i++) {
        var slot = Ring.chooseSlot(stored, "m" + i);
        if (slot !== i) bad.push(i + "번째 → " + slot);
        var e = Codec.encode(self.report(), "m" + i, true); e.at = 1000 + (i === 4 ? -500 : i);
        stored[slot] = e;
      }
      var eleventh = Ring.chooseSlot(stored, "m" + Ring.SLOTS);
      if (eleventh !== 4) bad.push((Ring.SLOTS + 1) + "번째 판 자리 " + eleventh + " (기대 4: 가장 오래된 판)");
      if (Ring.chooseSlot(stored, "m7") !== -1) bad.push("같은 경기 다시 들어감");
      var list = Ring.entries(Object.assign({}, stored, { 9: { v: 99, id: "x", at: 5 } }));
      if (list.length !== Ring.SLOTS - 1 || list[0].at !== 1000 + Ring.SLOTS - 1) bad.push("모르는 버전 건너뛰기·최신순 " + list.length);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : Ring.SLOTS + "칸 채움 → " + (Ring.SLOTS + 1) + "번째는 가장 오래된 칸, 중복 무시, 모르는 버전 건너뜀");
    });

    run(G, "값 배열 왕복: 결과표를 값 배열로 저장했다가 되살리면 결과표·MVP 표시가 원래와 똑같은가", function (done) {
      var bad = [], entries = self.liveEntries(), present = {};
      Object.keys(entries).forEach(function (id) { present[id] = entries[id].player; });
      var snap = { entries: entries, present: present, roster: { r1: { ai: true } }, myId: "me", mode: "cup", winner: "blue", final: { blue: 4, red: 6 }, matchId: "12345_99" };
      var report = A.report.build(snap, false, 1);
      var liveRows = api.RESULT_ROSTER.rows(entries);
      var stored = JSON.parse(JSON.stringify(A.Codec.encode(report, A.Key.of(report.matchId), true)));
      stored.at = 1700000000000;
      var size = JSON.stringify(stored).length;
      var back = A.Codec.decode(stored), rows = A.report.rowsOf(back.players);
      var before = api.boardRows(liveRows, "me"), after = api.boardRows(rows, "p" + back.myIndex);
      if (before !== after) bad.push("결과표가 다름");
      if (api.mvpHtml(liveRows) !== api.mvpHtml(rows)) bad.push("MVP 표시가 다름");
      if (back.score.join() !== "4,6" || !back.win || !back.withAi || back.myIndex !== 0 || back.players[3].ai !== true) bad.push("점수·승패·AI " + JSON.stringify([back.score, back.win, back.withAi, back.myIndex]));
      if (size > 400) bad.push("한 판 " + size + "바이트");
      if (A.Codec.decode(Object.assign({}, stored, { v: 2 })) !== null) bad.push("모르는 버전도 읽음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "6명 결과표·MVP 같음, 한 판 " + size + "바이트");
    });

    runAsync(G, "저장: 한 번의 PATCH 에 최근 매치·누적 통계·반 요약이 함께 들어가고, AI 경기·중복·절반 전 나감은 알맞게 거르는가", function (done) {
      var bad = [], judge = self.judge();
      var first = self.fakeStore({ "profile/cls": "2-5" });
      return first.store.record(self.report(), judge).then(function (status) {
        var w = first.writes[0] || {};
        if (status !== "stats" || first.writes.length !== 3) bad.push("상태 " + status + " 쓰기 " + first.writes.length);
        var row = (first.writes[1] || {})["users/u1/matches/teambattle/room1_1000"], kept = (first.writes[2] || {})["matchArchive/teambattle/room1_1000"];
        if (!row || row.r !== 1 || row.i !== 0 || row.n !== "나,다,라,마,바" || !row.at || row.at[".sv"] !== "timestamp") bad.push("목록 줄 " + JSON.stringify(row));
        if (!kept || kept.v !== 2 || kept.w !== 0 || kept.p.length !== 6 || kept.p[0][0] !== "u1" || kept.p[1][0] !== "") bad.push("보관소 " + JSON.stringify(kept && kept.p[0]));
        if (!w["users/u1/recent/teambattle/0"] || w["users/u1/recent/teambattle/0"].r !== 1) bad.push("최근 매치 칸");
        if (w["users/u1/stats/teambattle/g"] !== 1 || w["users/u1/stats/teambattle/w"] !== 1 || w["users/u1/stats/teambattle/m"] !== 1) bad.push("요약 g·w·m");
        if (!w["users/u1/stats/teambattle/ids/room1_1000"]) bad.push("경기 열쇠");
        var cs = w["classStats/2-5/u1"];
        if (!cs || cs.n !== "홍길동" || cs.g !== 1 || cs.w !== 1 || cs.m !== 1 || w["classStats/none/u1"] !== null) bad.push("반 요약 " + JSON.stringify(cs));
        var ai = self.fakeStore({});
        return ai.store.record(self.report({ players: self.players({ 0: { kills: 3 }, 4: { ai: true }, 5: { ai: true } }) }), judge).then(function (s2) {
          var keys = Object.keys(ai.writes[0] || {});
          if (s2 !== "recent" || keys.length !== 1 || keys[0] !== "users/u1/recent/teambattle/0") bad.push("AI 경기(레드 사람 1명) " + s2 + " " + keys.join());
          var none = self.fakeStore({});
          return none.store.record(self.report(), judge);
        }).then(function (s3) {
          var dup = self.fakeStore({ "recent/teambattle": { 0: first.writes[0]["users/u1/recent/teambattle/0"] } });
          return dup.store.record(self.report(), judge).then(function (s4) {
            if (s4 !== "duplicate" || dup.writes.length) bad.push("중복 " + s4);
            var early = self.fakeStore({});
            return early.store.record(self.report({ iLeft: true, progress: 0.3 }), judge).then(function (s5) {
              if (s5 !== "skip" || early.writes.length) bad.push("절반 전 나감 " + s5);
              done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "쓰기 1번(최근 매치+통계+반 요약) 뒤 목록 줄·보관소 따로 1번씩, 한 팀 사람 1명 AI 경기 → 최근 매치만, 중복·절반 전 → 쓰기 없음 (반 없음 → " + s3 + ")");
            });
          });
        });
      });
    });

    run(G, "최근 매치·교사 화면의 환산점수(TeamBattleScore)가 저장했다 되살린 줄로도 결과 창 환산점수·MVP 표시와 같고, 블록에 점수·순위·요약이 나오는가", function (done) {
      var bad = [], live = self.liveEntries(), lines = [];
      Object.keys(live).forEach(function (id) {
        var line = A.Codec.decodeLine(JSON.parse(JSON.stringify(A.Codec.encodeLine(A.report.lineOf(live[id], false, live[id].player.isAI)))));
        lines.push(line);
        var want = api.mvpScore(live[id].ent), got = TeamBattleScore.of(line);
        if (want !== got) bad.push(id + " 결과 창 " + want + " / 다시 계산 " + got);
      });
      var tie = self.players({ 0: { kills: 2, dmg: 300 }, 3: { kills: 2, dmg: 300 }, 4: { kills: 1, assists: 2, dmg: 900 } });
      [lines, tie, self.players({ 1: { kills: 2, deaths: 2 } }), self.players()].forEach(function (players, n) {
        var html = api.mvpHtml(A.report.rowsOf(players)), shown = TeamBattleScore.shownMvp(players);
        var names = shown.map(function (i) { return players[i].name; });
        var ok = shown.length ? shown.length === 1 && names.every(function (nm) { return html.indexOf(">" + nm + "<") >= 0; }) && html.indexOf("(공동)") < 0 : html.indexOf("MVP 없음") >= 0;
        if (!ok) bad.push("MVP 표시 " + n + ": " + names.join() + " / " + html.replace(/<[^>]+>/g, " "));
      });
      var gonePlayers = self.players({ 0: { kills: 9, dmg: 5000, left: true }, 3: { kills: 1, dmg: 100 } }), goneRows = A.report.rowsOf(gonePlayers);
      var goneHtml = api.mvpHtml(goneRows), goneShown = TeamBattleScore.shownMvp(gonePlayers);
      if (goneShown.indexOf(0) >= 0 || goneShown.indexOf(3) < 0 || goneHtml.indexOf(">" + gonePlayers[0].name + "<") >= 0 || goneHtml.indexOf(">" + gonePlayers[3].name + "<") < 0) bad.push("나간 선수가 MVP 후보에 남음");
      if (api.boardRows(goneRows, "p3").indexOf(gonePlayers[0].name + " (나감)") < 0) bad.push("결과표에 (나감) 표시 없음");
      var entry = A.Codec.decode(Object.assign(JSON.parse(JSON.stringify(A.Codec.encode(self.report(), "k", true))), { at: 1700000000000 }));
      var summary = new TeamBattleMatchSummary(entry);
      if (summary.score !== TeamBattleScore.of(entry.players[0]) || summary.rank !== 1 || !summary.mvp || summary.ours !== 4 || summary.theirs !== 1) bad.push("요약 " + JSON.stringify({ s: summary.score, r: summary.rank, m: summary.mvp, o: summary.ours, t: summary.theirs }));
      if (TeamBattleRecentDigest.text([entry]) !== "1승 0패 · MVP 1번 · 평균 환산점수 " + summary.score) bad.push("요약 줄 " + TeamBattleRecentDigest.text([entry]));
      var html = TeamBattleRecentBlock.listHtml([entry], function (id) { return { name: "직업" + id, heals: false, blocks: false }; });
      if (html.indexOf("tbr-item") < 0 || html.indexOf("🏆 MVP") < 0 || html.indexOf("6명 중 1위") < 0 || html.indexOf(">" + summary.score + "<") < 0) bad.push("블록 내용");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "6명 환산점수 일치, MVP 표시 4가지(공동·피해량 가르기·없음) 일치, 블록에 점수·순위·MVP·요약 줄");
    });

    runAsync(G, "학생 화면: 캐릭터 칸 버튼이 패치노트·전체 통계·모의밴픽·확대·모든 카드 뒤집기 순이고, 시작 화면 방 코드 아래 내 통계 · 최근 매치 버튼 창에서 서로 오가며, 로그인 전에는 안내만 뜨는가", async function (done) {
      var bad = [], userBefore = window.PORTAL_USER;
      var ids = Array.prototype.map.call(document.querySelectorAll(".charBtns button"), function (b) { return b.id + ":" + b.textContent; });
      if (ids.join() !== "btnPatchNote:패치노트,btnStats:전체 통계,btnMockDraft:모의밴픽,btnZoomChars:확대,btnFlipAll:모든 카드 뒤집기") bad.push("버튼 " + ids.join());
      if (!document.querySelector("#joinBox + #btnMyStats")) bad.push("내 통계 버튼 위치");
      try {
        window.PORTAL_USER = null;
        document.getElementById("btnMyStats").click();
        if (document.getElementById("myStatsModal").hidden || document.getElementById("myStatsMsg").textContent !== "로그인하면 내 통계를 볼 수 있어요." || document.getElementById("myStatsBody").innerHTML !== "") bad.push("내 통계 안내");
        document.getElementById("btnMyStatsRecent").click();
        if (!document.getElementById("myStatsModal").hidden || document.getElementById("recentModal").hidden || document.getElementById("rmMsg").textContent !== "로그인하면 최근 매치를 볼 수 있어요.") bad.push("최근 매치 안내");
        document.getElementById("btnRecentStats").click();
        if (document.getElementById("myStatsModal").hidden || !document.getElementById("recentModal").hidden) bad.push("내 통계로 돌아가기");
        document.getElementById("btnMyStatsRecent").click();
        var lost = self.report({ matchId: "k", winnerTeam: 1, players: self.players({ 0: { kills: 2 }, 4: { ai: true } }) });
        A.recent.view().open(self.fakeSource({ k: TeamBattleArchive.encode(lost, 1700000000000) }, { k: TeamBattleArchive.rowOf(lost.players, 0, false, 1700000000000) }, null), "");
        for (var wait = 0; wait < 40 && !document.querySelector("#rmList .rmItem"); wait++) await new Promise(function (ok) { setTimeout(ok, 50); });
        var item = document.querySelector("#rmList .rmItem");
        if (document.getElementById("btnMyStats").textContent.indexOf("최근 매치") < 0 || document.getElementById("btnMyStats").textContent.indexOf("20") >= 0) bad.push("시작 버튼 글자");
        if (!document.querySelector("#rmFilter .tbm-chip.on") || !document.querySelector("#rmFilter .tbm-search")) bad.push("필터 칸");
        if (!item || !item.classList.contains("lose") || item.textContent.indexOf("마") < 0 || item.textContent.indexOf("패배") < 0) bad.push("최근 매치 블록");
        item && item.click();
        if (document.getElementById("recentResultModal").hidden || document.querySelectorAll("#rmBoardBody tr").length !== 6 || document.getElementById("rmTitle").textContent !== "패배") bad.push("결과 창");
      } finally {
        window.PORTAL_USER = userBefore;
        ["myStatsModal", "recentModal", "recentResultModal"].forEach(function (id) { document.getElementById(id).hidden = true; });
      }
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "캐릭터 칸 버튼 3개 순서·방 코드 아래 내 통계 버튼·통계↔최근 매치 전환·로그인 안내 2곳·최근 매치 블록(패배 빨강)·결과 창 6줄");
    });

    runAsync(G, "경기 보관소: 한 판이 uid·반·반 이름과 함께 한 번만 남고, 목록 줄로 캐릭터 필터·이름 검색을 하며, 옛 최근 20매치 칸은 화면에 보이지 않고 보관소로만 옮겨지는가", async function (done) {
      var bad = [], L = api.CHAR_LIST;
      var won = self.report({ matchId: "m1", teamNames: { blue: "3반", red: "기본" }, build: 77, players: self.players({ 0: { kills: 3, uid: "u1", cls: "2-5" }, 1: { uid: "u9", cls: "1-1" } }) });
      var left = self.report({ matchId: "m2", iLeft: true, players: self.players({ 0: { left: true } }) });
      var writes = TeamBattleArchive.sideWrites({ uid: "u1" }, won, "m1", true), leftWrites = TeamBattleArchive.sideWrites({ uid: "u1" }, left, "m2", false);
      if (writes.length !== 2 || leftWrites.length !== 1 || !leftWrites[0]["users/u1/matches/teambattle/m2"]) bad.push("쓰기 수 " + writes.length + "·나간 판 " + leftWrites.length);
      var stored = JSON.parse(JSON.stringify(TeamBattleArchive.encode(won, 1700000000000)));
      if (stored.tn.blue !== "3반" || stored.tn.red !== "기본" || stored.build !== 77 || stored.p[0][1] !== "2-5" || stored.p[1][1] !== "1-1") bad.push("보관 칸 " + JSON.stringify([stored.tn, stored.build, stored.p[0].slice(0, 2)]));
      var match = TeamBattleArchive.decode(stored, "m1"), asU9 = TeamBattleArchive.entryOf(match, null, "u9");
      if (!asU9 || asU9.myIndex !== 1 || !asU9.win || TeamBattleRecentBlock.teamName(asU9, 0) !== "3반" || TeamBattleRecentBlock.teamName(asU9, 1) !== "레드팀") bad.push("다른 학생 시점 " + JSON.stringify(asU9 && [asU9.myIndex, asU9.win]));
      if (TeamBattleArchive.decode(Object.assign({}, stored, { v: 9 }), "m1") !== null) bad.push("모르는 버전도 읽음");
      var rows = { m1: TeamBattleArchive.rowOf(won.players, 0, true, 3000), m3: { at: 2000, c: L[1], n: "철수,영희", i: 0, r: 0 } };
      var legacy = { 0: JSON.parse(JSON.stringify(A.Codec.encode(self.report({ matchId: "old" }), "old", true))) };
      legacy[0].at = 1000;
      var moved = [], lib = new TeamBattleMatchLibrary(self.fakeSource({ m1: stored }, rows, legacy, moved));
      var list = await lib.load();
      if (list.map(function (r) { return r.key; }).join() !== "m1,m3") bad.push("목록 순서 " + list.map(function (r) { return r.key; }).join());
      var entries = await lib.entries(list);
      if (entries.length !== 1 || entries[0].id !== "m1") bad.push("보관소만 " + entries.map(function (e) { return e.id; }).join());
      var movedKeys = moved.map(function (w) { return Object.keys(w).join("+"); }).join(" | ");
      if (movedKeys !== "matchArchive/teambattle/old | users/u1/matches/teambattle/old" || moved[0]["matchArchive/teambattle/old"].p[0][0] !== "u1") bad.push("옮기기 " + movedKeys);
      var filter = new TeamBattleMatchFilter();
      var counts = TeamBattleMatchFilter.charCounts(list).map(function (c) { return c.char + ":" + c.count; }).join();
      if (counts !== [L[0], L[1]].sort().map(function (c) { return c + ":1"; }).join()) bad.push("캐릭터 개수 " + counts);
      filter.char = L[1];
      if (list.filter(function (r) { return filter.matches(r); }).length !== 1) bad.push("캐릭터 필터");
      filter.char = ""; filter.text = "영";
      if (list.filter(function (r) { return filter.matches(r); }).map(function (r) { return r.key; }).join() !== "m3") bad.push("이름 검색");
      filter.text = "라";
      if (list.filter(function (r) { return filter.matches(r); }).map(function (r) { return r.key; }).join() !== "m1") bad.push("이름 검색 2");
      var names = TeamBattleArchive.namesOf([{ name: "나" }, { name: "김민수" }, { name: "AI_3", ai: true }, { name: "Lee, Jun" }], 0);
      if (names !== "김민수,LeeJu") bad.push("같이 뛴 이름 " + names);
      var friendRows = [];
      for (var fi = 0; fi < 45; fi++) friendRows.push({ key: "f" + fi, at: fi, c: L[fi % 3], n: fi % 5 === 0 ? "김민수,박지우" : "최하늘,오세영", i: 0, r: 1 });
      var friend = new TeamBattleMatchFilter(), hits = function () { return friendRows.filter(function (r) { return friend.matches(r); }).length; };
      friend.text = "김 민수"; var spaced = hits();
      friend.text = "  민수 "; var trimmed = hits();
      friend.text = "lee"; var nobody = hits();
      var longRow = { key: "long", at: 0, c: L[0], n: TeamBattleArchive.namesOf([{ name: "나" }, { name: "남궁 민수정" }], 0), i: 0, r: 1 };
      friend.text = "남궁민수정호"; if (!friend.matches(longRow) || longRow.n !== "남궁민수정") bad.push("긴 이름 " + longRow.n);
      friend.text = "나"; var self0 = hits();
      friend.text = "민수"; friend.char = L[0]; var both = hits();
      friend.char = ""; friend.text = "AI";
      var aiHits = hits();
      var sumFilter = new TeamBattleMatchFilter(), summary = TeamBattleFilterSummary.from({ g: 12, w: 8, l: 4, m: 2, c: { a: { n: 5, w: 3, m: 1 } } });
      var sumAll = summary.text(sumFilter); sumFilter.char = "a"; var sumChar = summary.text(sumFilter); sumFilter.char = "zz"; var sumNone = summary.text(sumFilter);
      sumFilter.char = ""; sumFilter.text = "민수"; var sumSearch = summary.text(sumFilter), sumEmpty = TeamBattleFilterSummary.from(null).text(new TeamBattleMatchFilter());
      if (sumAll !== "8승 4패 · MVP 2회(16.7%)" || sumChar !== "3승 2패 · MVP 1회(20%)" || sumNone !== "" || sumSearch !== "" || sumEmpty !== "") bad.push("필터 요약 " + [sumAll, sumChar, sumNone, sumSearch, sumEmpty].join("|"));
      if (spaced !== 9 || trimmed !== 9 || nobody !== 0 || self0 !== 0 || both !== 3 || aiHits !== 0) bad.push("친구 검색 " + [spaced, trimmed, nobody, self0, both, aiHits].join());
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "보관 칸 uid·반·반 이름·빌드, 다른 학생 시점 승패, 나간 판은 목록 줄만, 옛 칸은 목록에서 숨김, 옛 칸 옮기기 2번, 캐릭터 " + counts + "·이름 검색, 친구 검색(띄어쓰기 무시·앞뒤 공백·이름은 5글자까지·긴 검색어도 앞 5글자로, 45판 전체에서 9판·캐릭터와 함께 3판·내 이름과 AI 는 안 걸림), 필터 옆 요약(전체·캐릭터 승패·MVP율, 이름 검색 중엔 숨김)");
    });

    run(G, "다시보기 투사체: 화면에서 닿은 사람은 안 다치고 뒤 사람이 다쳤으면 뒤 사람을, 닿은 사람이 다쳤거나 근거가 없으면 원래대로, 맞은 사람 기록이 있으면 그 기록을 따르는가", function (done) {
      var bad = [], pack = function (x, dealt, taken) { return [x, 0, 1, dealt, taken].join(); };
      var read = function (text) { var f = text.split(",").map(Number); return { x: f[0], y: f[1], alive: f[2] === 1, dealt: f[3], taken: f[4], blocked: 0, shield: false }; };
      var seats = { sh: { team: "blue", slot: 1 }, front: { team: "red", slot: 1 }, back: { team: "red", slot: 2 } };
      var flight = { id: "s1_0", owner: "sh", team: "blue", elapsed: 100, life: 600, pace: 1, at: function (e) { return { x: e, y: 0 }; }, touches: function (a, b, id, spot) { return spot.x >= a.x - 20 && spot.x <= b.x + 20; } };
      var pick = function (hurt, claim, credited) {
        var ev = [[0, "st/b1", pack(0, 0, 0)], [0, "st/r1", pack(120, 0, 0)], [0, "st/r2", pack(300, 0, 0)]];
        if (claim) ev.push([1290, "shotClaims/s1_0", { v: claim, t: 0 }]);
        if (hurt) ev.push([1370, "st/" + hurt, pack(hurt === "r1" ? 120 : 300, 0, 40)]);
        if (credited) ev.push([1400, "st/b1", pack(0, 40, 0)]);
        return new ReplayHitRecord({ init: { players: seats }, ev: ev }, read).victimInsteadOf("front", flight, 1100);
      };
      [["뒤 사람 피해", pick("r2", "", true), "back"], ["닿은 사람 피해", pick("r1", "", true), ""], ["피해 없음", pick("", "", true), ""], ["다른 사람이 준 피해", pick("r2", "", false), ""], ["뒤 사람 기록", pick("", "back", false), "back"], ["닿은 사람 기록", pick("r2", "front", true), ""]].forEach(function (row) {
        if (row[1] !== row[2]) bad.push(row[0] + " → [" + row[1] + "]");
      });
      var shared = new ReplayHitRecord({ init: { players: seats }, ev: [[0, "st/b1", pack(0, 0, 0)], [0, "st/r1", pack(120, 0, 0)], [0, "st/r2", pack(300, 0, 0)], [1370, "st/r2", pack(300, 0, 40)], [1400, "st/b1", pack(0, 40, 0)]] }, read);
      var picks = ["s1_0", "s2_0", "s1_0"].map(function (id) { return shared.victimInsteadOf("front", Object.assign({}, flight, { id: id }), 1100); }).join();
      if (picks !== "back,,back") bad.push("피해 한 번을 여러 투사체가 나눠 씀 " + picks);
      var fall = function (alive, credited) { return new ReplayHitRecord({ init: { players: seats }, ev: [[0, "st/b1", pack(0, 0, 0)], [0, "st/r1", pack(120, 0, 0)], [1070, "st/r1", [120, 0, alive, 0, 40].join()], [1090, "st/b1", pack(0, credited, 0)]] }, read); };
      var second = Object.assign({}, flight, { id: "s2_0" }), fallen = fall(0, 40);
      var falls = [fallen.felledBy("front", flight, 1100), fallen.felledBy("front", second, 1110), fallen.felledBy("front", flight, 1120), fall(0, 40).felledBy("front", flight, 1400), fall(0, 0).felledBy("front", flight, 1100), fall(1, 40).felledBy("front", flight, 1100)].join();
      if (falls !== "true,false,true,false,false,false") bad.push("닿기 직전에 쓰러진 사람 " + falls);
      var folder = new ReplayFolder({ init: {}, d: 2000, ev: [[100, "shots/-a_b", { o: "sh" }], [120, "shots/-c", { o: "sh" }], [500, "shotClaims/-a_b_0", { v: "back" }]] });
      var before = folder.at(300).lists.map(function (w) { return w[0]; }).join(), after = folder.at(600).lists.map(function (w) { return w[0]; }).join();
      if (before !== "shots/-a_b,shots/-c" || after !== "shots/-c,shotClaims/-a_b_0") bad.push("건너뛰기 " + before + " → " + after);
      if (ReplayRecorder.ADDED.indexOf("shotClaims") < 0) bad.push("맞은 사람 기록을 녹화하지 않음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "판단 6가지, 닿기 직전에 쓰러진 사람에게서도 멈춤, 피해 한 번은 투사체 하나에만, 이미 맞은 투사체는 건너뛴 뒤 다시 터지지 않음");
    });

    runAsync(G, "다시보기 녹화 파일: gzip 으로 묶고 풀면 같은 내용이고, 원하는 시각으로 건너뛰면 그때 상태·최근 목록만 나오며, 잘린 파일·모르는 버전·빈 파일은 안내 종류로 구분되는가", async function (done) {
      var bad = [];
      var file = { v: 1, key: "m9", b: 1000, d: 9000, at: 1700000000000, build: "77", patch: "v7", init: { status: "playing", players: { a: { hp: 10 } }, kills: {} },
        ev: [[100, "players/a", { hp: 8 }], [200, "kills/k1", { k: "a", v: "b" }], [300, "shots/s1", { x: 1 }], [5000, "players/a", { hp: 3 }], [8000, "status", "ended"]] };
      var packed = await ReplayFormat.encode(file);
      if (packed.type !== ReplayStore.MIME || !packed.size) bad.push("묶음 " + packed.type);
      var back = await ReplayFormat.decode(packed);
      if (back.kind !== "ok" || JSON.stringify(back.file) !== JSON.stringify(file)) bad.push("왕복 " + back.kind);
      var folder = new ReplayFolder(file), mid = folder.at(4000), end = folder.at(9000);
      if (mid.base.players.a.hp !== 8 || mid.base.status !== "playing" || mid.next !== 3) bad.push("건너뛰기 상태 " + JSON.stringify([mid.base.players.a, mid.next]));
      var midLists = mid.lists.map(function (w) { return w[0]; }).join();
      if (midLists !== "kills/k1") bad.push("최근 목록 " + midLists);
      if (end.base.players.a.hp !== 3 || end.base.status !== "ended" || end.next !== 5) bad.push("끝 상태");
      var stale = new ReplayFolder(Object.assign({}, file, { init: { status: "countdown", effects: { old: { type: "curse", tgt: "a" } }, kills: { ok: { k: "a", v: "b" } } }, ev: [[100, "status", "playing"]] })).at(500);
      if (stale.lists.length || stale.base.effects || stale.base.kills) bad.push("앞 경기 효과가 섞임 " + JSON.stringify(stale.lists));
      var feeds = {}, saved = null, recorder = new ReplayRecorder({ real: function () { return Date.now(); }, canRecord: function () { return true; }, matchKey: function () { return "m"; }, build: function () { return "b"; }, patch: function () { return "p"; }, finished: function (f) { saved = f; } });
      recorder.watch({ child: function (name) { return name; } }, function (name, ev, fn) { feeds[name + ":" + ev] = fn; });
      var send = function (name, ev, key, v) { feeds[name + ":" + ev]({ key: key, val: function () { return v; } }); };
      send("status", "value", "status", "draft");
      send("effects", "child_added", "old", { type: "curse", tgt: "a" });
      send("players", "child_added", "a", { team: "blue" });
      send("status", "value", "status", "countdown");
      send("effects", "child_added", "fresh", { type: "curse", tgt: "b" });
      send("status", "value", "status", "ended");
      send("status", "value", "status", "lobby");
      if (!saved || (saved.init && saved.init.effects) || !saved.init.players || !saved.ev.some(function (e) { return e[1] === "effects/fresh"; })) bad.push("녹화 시작 자료 " + JSON.stringify(saved && saved.init));
      var bytes = new Uint8Array(await packed.arrayBuffer());
      var kinds = [
        (await ReplayFormat.decode(new Blob([bytes.slice(0, Math.floor(bytes.length / 2))]))).kind,
        (await ReplayFormat.decode(await ReplayFormat.encode(Object.assign({}, file, { v: 99 })))).kind,
        (await ReplayFormat.decode(new Blob([]))).kind,
        ReplayFormat.parse("hello").kind,
        ReplayFormat.parse(JSON.stringify({ v: 1, b: 0, d: 0, init: {}, ev: [] })).kind
      ].join();
      if (kinds !== "broken,newer,empty,broken,empty") bad.push("안내 종류 " + kinds);
      if (ReplayStore.forToken(function () { return Promise.resolve(""); }) === null && window.PORTAL_CONFIG && window.PORTAL_CONFIG.STORAGE_BUCKET) bad.push("저장소 주소");
      var shown = [], session = { myId: "pMine", room: null, players: {}, subs: [], unsubAll: function () {}, enterRoom: function () { session.players = {}; }, resetLocal: function () { session.players = {}; } };
      var port = new api.ACCOUNT.ReplayPort({ session: session, nick: { name: "나" }, clock: { stopBurst: function () {} }, screens: { showScreen: function (name) { shown.push(name); } } });
      port.enterSpectator("RPLAY");
      var viewing = session.myId, seat = session.players[viewing];
      port.enterSpectator("RPLAY");
      if (viewing === "pMine" || session.myId !== viewing || !seat || seat.team !== "spec" || session.players.pMine) bad.push("보는 중 내 번호 " + viewing);
      port.leave();
      if (session.myId !== "pMine" || shown.join() !== "start") bad.push("닫은 뒤 내 번호 " + session.myId);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "보는 동안은 관전용 번호(녹화 속 내 선수를 조종 캐릭터로 잡지 않음)·닫으면 원래 번호, gzip 왕복 같음, 4초로 건너뛰면 체력 8·처치 목록만(3초 지난 발사 빠짐), 끝 상태, 잘림·새 버전·빈 파일·글자·빈 기록 구분");
    });
  }
}

class ArcaTests {
  static GROUP = "아르카";
  static BASE_R = 150;
  constructor(api, kit) { this.api = api; this.kit = kit; this.y = kit.OPEN_Y.testfield; this.cx = 500; }
  foe(id, x, dy, char) { return { id: id, team: "red", char: char || "guardian", x: x, y: this.y + (dy || 0), gauge: this.api.GAUGE_MAX }; }
  ally(id, x, dy, char) { return { id: id, team: "blue", char: char || "guardian", x: x, y: this.y + (dy || 0), gauge: this.api.GAUGE_MAX }; }
  scene(list) { return this.kit.world("testfield", [{ id: "ak", team: "blue", char: "arca", x: 200, y: this.y, gauge: this.api.GAUGE_MAX }].concat(list)); }
  deploy(W, reach) { var api = this.api; api.useUlt(W.ent("ak"), 0, reach == null ? this.cx - 200 : reach); W.step(api.ULT.akDelay + this.kit.FRAME * 2); }
  inner() { return this.api.ULT.akR - this.api.BODY_R; }
  lost(E) { return E.maxHp - E.hp; }
  dist(E) { return Math.hypot(E.x - this.cx, E.y - this.y); }
  shotsOf(W, id) { return W.log.filter(function (p) { return p.path === "shots" && p.v.o === id; }).length; }
  innerOf(E) { return this.api.ULT.akR - E.hitR; }
  boosted(n) { return Math.round(n * (1 + this.api.CHARS.arca.impededBonus)); }
  register() {
    this.registerDeploy();
    this.registerEdge();
    this.registerPassive();
    this.registerStrike();
    this.registerMoves();
    this.registerEndAndChains();
  }
  registerDeploy() {
    var self = this, api = this.api, run = this.kit.run, G = ArcaTests.GROUP, U = api.ULT, cx = this.cx, E4 = 4;
    run(G, "결계가 펼쳐질 때: 안(" + (U.akR - E4) + ")의 적만 " + self.boosted(U.akDmg) + "(" + U.akDmg + " × 1.5) 피해·갇힘·" + Math.round((1 - U.akSlowMul) * 100) + "% 둔화, 밖(" + (U.akR + E4) + ")의 적·아군·해골은 아무 일 없음", function (done) {
      var W = self.scene([self.foe("in", cx + U.akR - E4), self.foe("out", cx - U.akR - E4), self.ally("al", cx, 30), self.foe("nc", 900, 0, "necro")]), bad = [];
      api.useUlt(W.ent("nc"), Math.PI); W.step(U.smRiseMs + 100);
      var minion = (W.ent("nc").minions || [])[0];
      if (!minion) { done("fail", "시험 준비 실패: 해골이 없음"); return; }
      minion.cdUntil = Infinity; minion.x = cx; minion.y = self.y - 20;
      var mHp = minion.hp;
      self.deploy(W);
      var inF = W.ent("in"), out = W.ent("out"), al = W.ent("al"), t = W.t();
      if (self.lost(inF) !== self.boosted(U.akDmg)) bad.push("안쪽 적 피해 " + self.lost(inF) + " (기대 " + self.boosted(U.akDmg) + ")");
      if (!api.BARRIERS.holds(inF, t)) bad.push("안쪽 적이 갇히지 않음");
      if (Math.abs(inF.slowMulAt(t) - U.akSlowMul) > 1e-9) bad.push("안쪽 적 이동 배율 " + inF.slowMulAt(t));
      if (self.lost(out) || out.barrierTrap || out.slowMulAt(t) !== 1) bad.push("바깥 적이 영향 받음(피해 " + self.lost(out) + ")");
      if (self.lost(al) || al.barrierTrap || al.slowMulAt(t) !== 1) bad.push("아군이 영향 받음");
      if (minion.hp !== mHp || minion.barrierTrap) bad.push("해골이 영향 받음(체력 " + mHp + " → " + minion.hp + ")");
      var binds = W.log.filter(function (p) { return p.path === "effects" && p.v.type === "barrierBind"; }).map(function (p) { return p.v.tgt; });
      if (binds.join(",") !== "in") bad.push("묶인 목록 " + binds.join(","));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "안쪽 적 " + self.boosted(U.akDmg) + " 피해·갇힘·이동 ×" + U.akSlowMul + ", 바깥 적·아군·해골 그대로, 묶인 목록은 안쪽 적 하나");
    });
    run(G, "방패병: 결계 중심을 향해 방패를 든 방패병은 갇히지만 펼쳐질 때 피해·즉발 공격을 막고, 등진 방패병은 맞는가", function (done) {
      var W = self.scene([self.foe("front", cx + 70, -40, "shielder"), self.foe("back", cx - 70, 40, "shielder")]), ak = W.ent("ak"), front = W.ent("front"), back = W.ent("back"), bad = [];
      api.useUlt(front, Math.atan2(-(-40), -70)); api.useUlt(back, Math.atan2(40, -70)); W.step(100);
      var f0 = front.hp, b0 = back.hp, cut = function (n) { return Math.round(n * (1 - (api.CHARS.shielder.takenCut || 0))); };
      self.deploy(W);
      if (!api.BARRIERS.holds(front, W.t()) || !api.BARRIERS.holds(back, W.t())) bad.push("방패병이 갇히지 않음");
      if (f0 - front.hp !== 0) bad.push("방패로 막아야 할 펼쳐질 때 피해 " + (f0 - front.hp));
      if (b0 - back.hp !== cut(self.boosted(U.akDmg))) bad.push("등진 방패병 피해 " + (b0 - back.hp));
      var f1 = front.hp, b1 = back.hp; ak.cdUntil = 0; api.fireBasic(ak, 0); W.frame(self.kit.FRAME);
      if (f1 - front.hp !== 0) bad.push("방패로 막아야 할 즉발 공격 피해 " + (f1 - front.hp));
      if (b1 - back.hp !== cut(self.boosted(api.CHARS.arca.dmg))) bad.push("등진 방패병 즉발 공격 피해 " + (b1 - back.hp));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "중심을 향한 방패: 갇힘·피해 0·즉발 0, 등진 방패병: 갇힘·" + cut(self.boosted(U.akDmg)) + "·" + cut(self.boosted(api.CHARS.arca.dmg)) + "(방패병 패시브 10% 감소 뒤)");
    });
    run(G, "나중에 들어온 적은 자유롭게 드나들고 갇힘·둔화·피해가 없는가", function (done) {
      var W = self.scene([self.foe("late", 900), self.foe("held", cx, 40)]), late = W.ent("late"), bad = [];
      self.deploy(W);
      late.x = cx; W.step(300);
      if (!api.FIELD.barriers.length) bad.push("갇힌 적이 있는데 결계가 사라짐");
      if (late.barrierTrap || self.lost(late) || late.slowMulAt(W.t()) !== 1) bad.push("들어오자 영향 받음");
      late.x = cx + U.akR + 60; W.frame(self.kit.FRAME);
      if (Math.abs(late.x - (cx + U.akR + 60)) > 1) bad.push("밖으로 나가지 못함 x " + Math.round(late.x));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "가운데까지 들어왔다가 결계 밖 " + (U.akR + 60) + " 으로 나감, 피해·둔화 없음");
    });
  }
  registerEdge() {
    var self = this, api = this.api, run = this.kit.run, G = ArcaTests.GROUP, U = api.ULT, cx = this.cx;
    run(G, "갇힌 적이 걸어서 끝에 닿으면 " + self.boosted(U.akEdgeDmg) + " 피해·" + api.secs(U.akStunMs) + " 기절과 함께 가운데로 끌려가고, 결계 밖으로 나가지 않는가", function (done) {
      var W = self.scene([self.foe("f", cx + 40)]), f = W.ent("f"), bad = [], maxD = 0, stunAt = 0, stunLen = 0, pullSeen = false, centeredAt = 0;
      self.deploy(W);
      var afterDeploy = self.lost(f);
      W.step(3000, self.kit.FRAME, function (t) {
        maxD = Math.max(maxD, self.dist(f));
        if (!stunAt && api.stunned(f, t)) { stunAt = t; stunLen = f.stunUntil - t; if (!api.BARRIERS.pulling(f, t)) bad.push("기절하는 순간 끌림이 시작되지 않음"); }
        if (api.BARRIERS.pulling(f, t)) pullSeen = true;
        if (stunAt && !centeredAt && self.dist(f) <= 6) { centeredAt = t; if (!api.stunned(f, t)) bad.push("기절이 끝난 뒤에야 가운데 도착"); }
        if (!stunAt) f.x += 5;
      });
      if (maxD > self.inner() + 1) bad.push("결계 밖으로 나감: 중심에서 " + Math.round(maxD) + " (한계 " + self.inner() + ")");
      if (self.lost(f) - afterDeploy !== self.boosted(U.akEdgeDmg)) bad.push("끝 닿음 피해 " + (self.lost(f) - afterDeploy));
      if (!stunAt || Math.abs(stunLen - U.akStunMs) > 40) bad.push("기절 " + Math.round(stunLen) + "ms (기대 " + U.akStunMs + ")");
      if (!pullSeen) bad.push("끌려가는 단계가 없음");
      if (self.dist(f) > 6) bad.push("가운데로 끌려가지 않음: 중심에서 " + Math.round(self.dist(f)));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "가장 멀리 " + Math.round(maxD) + "(한계 " + self.inner() + "), 피해 " + self.boosted(U.akEdgeDmg) + ", 기절 " + Math.round(stunLen) + "(게임 ms), 끝나고 중심에서 " + Math.round(self.dist(f)));
    });
  }
  registerPassive() {
    var self = this, api = this.api, run = this.kit.run, G = ArcaTests.GROUP, C = api.CHARS.arca;
    run(G, "패시브: CC 없는 적 " + C.dmg + ", 둔화·기절·사슬 끌림·블랙홀 끌림·밀려남·휩쓸림·갇힘 상태의 적은 각각 " + self.boosted(C.dmg) + ", 다른 캐릭터의 화상·독 틱은 그대로인가", function (done) {
      var bad = [], shown = [];
      var plain = self.scene([self.foe("f", 450)]);
      api.fireBasic(plain.ent("ak"), 0); plain.step(600);
      if (self.lost(plain.ent("f")) !== C.dmg) bad.push("CC 없는 적 투사체 피해 " + self.lost(plain.ent("f")));
      var cases = {
        "둔화": function (W, f) { api.afflict(f, { slowMs: 1000, slowMul: 0.8 }, "ak"); },
        "기절": function (W, f) { api.afflict(f, { stunMs: 1000 }, "ak"); },
        "사슬 끌림": function (W, f) { f.hookPull = { sx: f.x, sy: f.y, ux: -1, uy: 0, dist: 100, at: W.t(), owner: "ak", castX: 0, castY: 0, stunSet: 0, revealSet: 0 }; },
        "밀려남": function (W, f) { f.shove = { ux: 1, uy: 0, dist: 60, at: W.t(), done: 0 }; },
        "팬텀 휩쓸림": function (W, f) { f.phSweep = { sx: f.x, sy: f.y, ex: f.x + 40, ey: f.y, from: W.t(), to: W.t() + 300, owner: "ak" }; },
        "블랙홀 끌림": function (W, f) { var as = W.ent("as"); api.useUlt(as, Math.PI, 200); W.step(200); },
        "갇힘": function (W, f) { f.x = self.cx; self.deploy(W); W.step(200); }
      };
      Object.keys(cases).forEach(function (name) {
        var W = self.scene([self.foe("f", 450), self.ally("as", 850, 0, "astrologer")]), f = W.ent("f");
        cases[name](W, f);
        var before = f.hp;
        api.damage(f, C.dmg, "ak", 1, null);
        if (before - f.hp !== self.boosted(C.dmg)) bad.push(name + " " + (before - f.hp)); else shown.push(name);
      });
      var tick = self.scene([self.foe("f", 450), { id: "mg", team: "blue", char: "mage", x: 150, y: self.y + 60 }, { id: "th", team: "blue", char: "thrower", x: 150, y: self.y - 60 }]), tf = tick.ent("f");
      api.afflict(tf, { slowMs: 2000, slowMul: 0.7 }, "ak");
      var h0 = tf.hp; api.damage(tf, 10, "mg", false, "burn"); api.damage(tf, 10, "th", false, "poison");
      if (h0 - tf.hp !== 20) bad.push("둔화된 적의 화상·독 틱 합 " + (h0 - tf.hp) + " (기대 20)");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "CC 없음 " + C.dmg + ", " + shown.join("·") + " 각각 " + self.boosted(C.dmg) + ", 화상·독 틱 10+10 그대로");
    });
  }
  registerStrike() {
    var self = this, api = this.api, run = this.kit.run, G = ArcaTests.GROUP, U = api.ULT, C = api.CHARS.arca, cx = this.cx;
    run(G, "즉발 공격: 묶인 적 2명 + 나중에 들어온 적 + 밖 적일 때 묶인 2명만 " + self.boosted(C.dmg) + "씩 맞고 투사체는 없으며, 묶인 적이 모두 쓰러지면 다시 투사체인가", function (done) {
      var W = self.scene([self.foe("a", cx - 30), self.foe("b", cx + 30), self.foe("late", 950), self.foe("out", cx + 260)]), ak = W.ent("ak"), bad = [];
      self.deploy(W);
      W.ent("late").x = cx; W.step(100);
      var hp = {}; ["a", "b", "late", "out"].forEach(function (id) { hp[id] = W.ent(id).hp; });
      var shots0 = self.shotsOf(W, "ak"), strikes0 = W.pushesFrom("ak", "meleeHits").length;
      ak.cdUntil = 0; api.fireBasic(ak, 0); W.frame(self.kit.FRAME);
      var got = {}; ["a", "b", "late", "out"].forEach(function (id) { got[id] = hp[id] - W.ent(id).hp; });
      if (got.a !== self.boosted(C.dmg) || got.b !== self.boosted(C.dmg)) bad.push("묶인 적 피해 " + got.a + "·" + got.b);
      if (got.late || got.out) bad.push("늦게 온 적·밖 적이 맞음 " + got.late + "·" + got.out);
      if (self.shotsOf(W, "ak") !== shots0) bad.push("투사체가 나감");
      if (W.pushesFrom("ak", "meleeHits").length !== strikes0 + 1) bad.push("즉발 공격 신호 " + (W.pushesFrom("ak", "meleeHits").length - strikes0) + "번");
      api.damage(W.ent("a"), 9999, "ak", false, null); api.damage(W.ent("b"), 9999, "ak", false, null); W.frame(self.kit.FRAME);
      ak.cdUntil = 0; api.fireBasic(ak, 0); W.frame(self.kit.FRAME);
      if (self.shotsOf(W, "ak") !== shots0 + 1) bad.push("묶인 적이 쓰러진 뒤에도 투사체가 안 나감");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "묶인 2명 " + self.boosted(C.dmg) + "씩, 늦게 온 적·밖 적 0, 투사체 없음 → 묶인 적이 쓰러지자 투사체");
    });
    run(G, "즉발 공격: 결계가 끝나면 다시 투사체, 사거리 " + C.range + " 밖·벽 너머의 묶인 적도 맞는가", function (done) {
      var bad = [], W = self.scene([self.foe("a", cx)]), ak = W.ent("ak");
      self.deploy(W);
      ak.x = cx - C.range - 60; W.frame(self.kit.FRAME);
      var h0 = W.ent("a").hp; ak.cdUntil = 0; api.fireBasic(ak, 0); W.frame(self.kit.FRAME);
      if (h0 - W.ent("a").hp !== self.boosted(C.dmg)) bad.push("사거리 밖 묶인 적 피해 " + (h0 - W.ent("a").hp));
      W.step(U.akDur + 200);
      var shots0 = self.shotsOf(W, "ak"); ak.cdUntil = 0; api.fireBasic(ak, 0);
      if (self.shotsOf(W, "ak") !== shots0 + 1) bad.push("결계가 끝난 뒤 투사체가 안 나감");
      var q = self.kit.singleRowWall(), wallNote = "";
      if (!q) bad.push("시험 준비 실패: 한 줄 벽 없음");
      else {
        var below = q.y + q.h / 2 + api.BODY_R + 2, cy = below + 40, top = q.y - q.h / 2 - api.BODY_R - 2;
        var V = self.kit.world("testfield", [{ id: "ak", team: "blue", char: "arca", x: q.x, y: below + 100, gauge: api.GAUGE_MAX }, { id: "a", team: "red", char: "guardian", x: q.x, y: cy }]), vk = V.ent("ak"), va = V.ent("a");
        if (self.kit.blockedAt(q.x, below + 100) || self.kit.blockedAt(q.x, top)) bad.push("시험 준비 실패: 자리 막힘");
        api.useUlt(vk, -Math.PI / 2, 60); V.step(U.akDelay + self.kit.FRAME * 2);
        vk.x = q.x; vk.y = top; V.frame(self.kit.FRAME);
        if (api.losClear(vk.x, vk.y, va.x, va.y)) bad.push("시험 준비 실패: 벽이 가리지 않음");
        var v0 = va.hp; vk.cdUntil = 0; api.fireBasic(vk, -Math.PI / 2); V.frame(self.kit.FRAME);
        if (v0 - va.hp !== self.boosted(C.dmg)) bad.push("벽 너머 묶인 적 피해 " + (v0 - va.hp));
        wallNote = ", 벽 너머 " + (v0 - va.hp);
      }
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "사거리 밖 " + self.boosted(C.dmg) + wallNote + ", 결계가 끝나자 투사체");
    });
  }
  registerMoves() {
    var self = this, api = this.api, run = this.kit.run, G = ArcaTests.GROUP, U = api.ULT, cx = this.cx;
    var trapped = function (char) { return [self.foe("m", cx + 40, 0, char)]; };
    var cases = [
      { name: "자객 돌진", list: trapped("hitman"), act: function (W) { api.fireBasic(W.ent("m"), 0); } },
      { name: "결투가 찌르기", list: trapped("duelist"), act: function (W) { api.fireBasic(W.ent("m"), 0); } },
      { name: "대장장이 도약", list: trapped("blacksmith"), act: function (W) { api.useUlt(W.ent("m"), 0, 320); } },
      { name: "거신 도약", list: trapped("giant"), act: function (W) { api.useUlt(W.ent("m"), 0, 320); } },
      { name: "방패병 아군 도약", list: trapped("shielder").concat([self.foe("mate", cx + 260)]), act: function (W) { var m = W.ent("m"); api.useUlt(m, 0); W.step(100); m.cdUntil = 0; api.fireBasic(m, 0); } },
      { name: "팬텀 잔영섬", list: trapped("phantom"), act: function (W) { api.useUlt(W.ent("m"), 0); } },
      { name: "수문장 밀어내기", list: trapped("knight").concat([self.ally("gd", cx - 20, 0, "guardian")]), act: function (W) { api.useUlt(W.ent("gd"), 0); } },
      { name: "사슬 망령 끌림", list: trapped("knight").concat([self.ally("wr", cx + 400, 0, "wraith")]), act: function (W) { api.useUlt(W.ent("wr"), Math.PI); } },
      { name: "블랙홀 끌림", list: trapped("knight").concat([self.ally("as", cx + 420 + (U.akR - ArcaTests.BASE_R), 0, "astrologer")]), act: function (W) { api.useUlt(W.ent("as"), Math.PI, 200); } }
    ];
    run(G, "이동기·끌림이 결계 끝에서 멈추는가: " + cases.map(function (c) { return c.name; }).join("·"), function (done) {
      var bad = [], shown = [];
      cases.forEach(function (c) {
        var W = self.scene(c.list), m = W.ent("m"), maxD = 0, walled = null;
        self.deploy(W);
        if (!api.BARRIERS.holds(m, W.t())) { bad.push(c.name + ": 시험 준비 실패(갇히지 않음)"); return; }
        c.act(W);
        W.step(2500, self.kit.FRAME, function () { maxD = Math.max(maxD, self.dist(m)); if (!m.leap && !walled) walled = self.kit.blockedAt(m.x, m.y); });
        if (maxD > self.innerOf(m) + 1) bad.push(c.name + ": 밖으로 " + Math.round(maxD) + " (한계 " + self.innerOf(m) + ")");
        else if (maxD < self.innerOf(m) - 3) bad.push(c.name + ": 끝까지 가지 않음(" + Math.round(maxD) + ", 시험 준비 확인)");
        else shown.push(c.name + " " + Math.round(maxD));
        if (walled) bad.push(c.name + ": " + walled);
        if (m.dash || m.leap || m.shove || m.hookPull || m.phSweep) bad.push(c.name + ": 이동 상태가 안 끝남");
      });
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "모두 결계 끝(" + U.akR + " − 몸 반지름)에서 멈춤: " + shown.join(", "));
    });
    run(G, "팬텀 회귀: 결계에 갇힌 팬텀은 끝에서 회귀가 끝나고 원래 자리로 가지 않는가", function (done) {
      var W = self.kit.world("testfield", [{ id: "ak", team: "blue", char: "arca", x: 200, y: self.y, gauge: api.GAUGE_MAX }, { id: "m", team: "red", char: "phantom", x: 950, y: self.y, gauge: api.GAUGE_MAX }]), m = W.ent("m"), bad = [];
      api.useUlt(m, Math.PI);
      W.step(U.phWind + 400);
      if (!m.phantom || m.phantom.stage !== "free") { done("fail", "시험 준비 실패: 팬텀 단계 " + (m.phantom && m.phantom.stage)); return; }
      var land = { x: m.x, y: m.y };
      api.useUlt(W.ent("ak"), Math.atan2(land.y - self.y, land.x - 200), Math.hypot(land.x - 200, land.y - self.y));
      W.step(U.akDelay + 100);
      var trap = m.barrierTrap;
      if (!trap) { done("fail", "시험 준비 실패: 팬텀이 갇히지 않음"); return; }
      var maxD = 0;
      W.step(U.phStay + 800, self.kit.FRAME, function () { maxD = Math.max(maxD, Math.hypot(m.x - trap.x, m.y - trap.y)); });
      if (m.phantom) bad.push("회귀가 안 끝남(" + m.phantom.stage + ")");
      if (maxD > trap.lim + 1) bad.push("결계 밖으로 " + Math.round(maxD));
      if (m.x > trap.x + trap.r) bad.push("원래 자리 쪽으로 감 x " + Math.round(m.x));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "중심에서 " + Math.round(maxD) + " 에서 회귀가 끝남(원래 자리 x 950 으로 안 감)");
    });
  }
  registerEndAndChains() {
    var self = this, api = this.api, run = this.kit.run, G = ArcaTests.GROUP, U = api.ULT, cx = this.cx;
    run(G, api.secs(U.akDur) + " 뒤 결계가 사라지면 갇힘·둔화가 풀리고 자유롭게 나가며, 게이지는 그동안 차지 않는가", function (done) {
      var W = self.scene([self.foe("f", cx)]), f = W.ent("f"), ak = W.ent("ak"), bad = [];
      self.deploy(W);
      ak.gauge = 0; api.damage(f, 1, "ak", 1, null); W.frame(self.kit.FRAME);
      if (ak.gauge !== 0) bad.push("결계 중 게이지 " + ak.gauge);
      W.step(U.akDur + 200);
      if (api.BARRIERS.holds(f, W.t()) || f.barrierTrap) bad.push("갇힘이 남음");
      if (f.slowMulAt(W.t()) !== 1) bad.push("둔화가 남음 " + f.slowMulAt(W.t()));
      if (api.FIELD.barriers.length) bad.push("결계가 남음");
      f.x = cx + U.akR + 80; W.frame(self.kit.FRAME);
      if (Math.abs(f.x - (cx + U.akR + 80)) > 1) bad.push("밖으로 못 나감");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "끝나자 갇힘·둔화 해제, 결계 밖으로 이동, 결계 중 게이지 0 유지");
    });
    run(G, "갇힌 적이 없으면(펼쳐질 때 아무도 없거나 묶인 적이 모두 쓰러지면) 결계가 바로 사라지고 게이지가 다시 차는가", function (done) {
      var wait = api.BARRIERS.constructor.BIND_WAIT_MS, bad = [];
      var W = self.scene([self.foe("far", 900)]), ak = W.ent("ak");
      self.deploy(W);
      W.step(wait + self.kit.FRAME * 2);
      if (api.FIELD.barriers.length) bad.push("빈 결계가 " + api.secs(wait) + " 뒤에도 남음");
      ak.gauge = 0; api.damage(W.ent("far"), 1, "ak", 1, null); W.frame(self.kit.FRAME);
      if (!(ak.gauge > 0)) bad.push("빈 결계가 사라진 뒤 게이지 " + ak.gauge);
      var W2 = self.scene([self.foe("one", cx)]);
      self.deploy(W2);
      W2.step(wait + self.kit.FRAME * 2);
      if (!api.FIELD.barriers.length) bad.push("갇힌 적이 있는데 결계가 사라짐");
      api.damage(W2.ent("one"), 9999, "ak", false, null);
      W2.step(self.kit.FRAME * 3);
      if (api.FIELD.barriers.length) bad.push("묶인 적이 쓰러져도 결계가 남음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "빈 결계는 " + api.secs(wait) + " 뒤 사라지고 게이지가 참, 묶인 적이 쓰러지면 바로 사라짐");
    });
    run(G, "사슬: 묶인 적 수만큼 사슬이 한 InstancedMesh 에 그려지고, 그 적이 쓰러지거나 결계가 끝나면 사라지는가", function (done) {
      var W = self.scene([self.foe("a", cx - 40), self.foe("b", cx + 40, 30)]), bad = [], view = api.BARRIER_VIEW;
      self.deploy(W);
      var b = api.FIELD.barriers[0];
      if (!b) { done("fail", "결계 없음"); return; }
      view.render(b, W.t(), performance.now());
      var vis = b.vis, links = vis.links, meshes = 0;
      vis.group.traverse(function (o) { if (o.isInstancedMesh && o.geometry === links.mesh.geometry) meshes++; });
      if (links.lines !== 2) bad.push("사슬 " + links.lines + "개 (기대 2)");
      if (!links.mesh.isInstancedMesh || meshes !== 1) bad.push("사슬 메시 " + meshes + "개");
      if (links.mesh.count < 4) bad.push("고리 " + links.mesh.count + "개");
      api.damage(W.ent("a"), 9999, "ak", false, null);
      W.step(view.constructor.LOST_MS + 100);
      view.render(b, W.t(), performance.now());
      if (links.lines !== 1) bad.push("쓰러진 뒤 사슬 " + links.lines + "개 (기대 1)");
      var group = vis.group;
      W.step(U.akDur);
      if (api.FIELD.barriers.length || b.vis || group.parent) bad.push("결계가 끝나도 그림이 남음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "사슬 2개(InstancedMesh 1개), 쓰러진 적 사슬 사라짐, 끝나면 그림 회수");
    });
    this.kit.runAsync(G, "발사 지점: 아르카·마법사 투사체가 무기 끝에서, 헌터 볼트가 석궁 끝에서 나가고, 아르카·화염술사·점성술사에 시전 동작이 있는가 (몸에서 쏘는 캐릭터 목록도)", async function (done) {
      var W = self.scene([]), ak = W.ent("ak");
      for (var wait = 0; wait < 40 && !api.FIGHTER_VIEW.makeVis(ak, new api.THREE.Group()).kit; wait++) await new Promise(function (r) { setTimeout(r, 100); });
      var v = api.FIGHTER_VIEW.makeVis(ak, new api.THREE.Group()), bad = [];
      if (!v.kit) { done("info", "모델을 4초 안에 못 읽어 건너뜀"); return; }
      var hand = v.launchHand, staff = v.root.getObjectByName("mainhand");
      if (!hand || hand.parent !== staff) bad.push("발사 지점이 지팡이에 없음(" + (hand ? hand.name : "없음") + ")");
      if (!api.CHAR_TYPES.of("arca").hasSkillClip) bad.push("시전 동작 없음");
      var reach = [];
      ["mage", "frost", "druid", "necro", "marina", "astrologer"].forEach(function (c) {
        var M = api.CHAR_TYPES.of(c).constructor.MODEL, e = self.kit.world("testfield", [{ id: "p", team: "blue", char: c, x: 200, y: self.y }]).ent("p"), pv = api.FIGHTER_VIEW.makeVis(e, new api.THREE.Group());
        if (!pv.launchHand || pv.launchHand.parent !== pv.root.getObjectByName(M.launchTip)) { bad.push(c + " 발사 지점이 무기(" + M.launchTip + ") 끝에 없음"); return; }
        pv.root.updateMatrixWorld(true);
        var tipAt = pv.launchHand.getWorldPosition(new api.THREE.Vector3()), gripAt = pv.launchHand.parent.getWorldPosition(new api.THREE.Vector3());
        reach.push(c + " " + Math.round(tipAt.distanceTo(gripAt)));
        if (!(tipAt.distanceTo(gripAt) > 10)) bad.push(c + " 끝점이 손에서 떨어져 있지 않음(" + Math.round(tipAt.distanceTo(gripAt)) + ")");
      });
      ["mage", "astrologer"].forEach(function (c) { if (!api.CHAR_TYPES.of(c).hasSkillClip) bad.push(c + " 시전 동작 없음"); });
      var hv = api.FIGHTER_VIEW.makeVis(self.kit.world("testfield", [{ id: "p", team: "blue", char: "hunter", x: 200, y: self.y }]).ent("p"), new api.THREE.Group());
      if (!hv.launchHand || hv.launchHand.name !== "muzzle" || hv.launchHand.parent !== hv.root.getObjectByName("mainhand")) bad.push("헌터 볼트 발사 지점이 석궁 끝(muzzle)에 없음");
      else { hv.root.updateMatrixWorld(true); reach.push("헌터 석궁 " + Math.round(hv.launchHand.getWorldPosition(new api.THREE.Vector3()).distanceTo(hv.launchHand.parent.getWorldPosition(new api.THREE.Vector3())))); }
      var fromBody = api.CHAR_LIST.filter(function (c) { if (!api.CHARS[c] || /bot/.test(c)) return false; var e = self.kit.world("testfield", [{ id: "p", team: "blue", char: c, x: 200, y: self.y }]).ent("p"), pv = api.FIGHTER_VIEW.makeVis(e, new api.THREE.Group()); return pv.kit && !pv.launchHand; });
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "아르카·화염술사·얼음술사·드루이드·네크로·마리나·점성술사는 무기 끝, 헌터는 석궁 끝 고정점(손에서 끝까지 " + reach.join(", ") + "), 시전 동작 있음. 손·총구 고정점 없이 몸에서 나가는 캐릭터: " + (fromBody.join(", ") || "없음"));
    });
    run(G, "카드: 패시브·스킬 설명과 능력치 표가 수치에서 만들어지는가", function (done) {
      var bad = [], text = api.ultDesc("arca"), pas = api.passiveDesc("arca"), table = api.statTable("arca"), C = api.CHARS.arca;
      [U.akDmg + "의 피해", api.slowPct(U.akSlowMul), api.secs(U.akStunMs) + "간 기절", api.secs(U.akDur) + "간"].forEach(function (w) { if (text.indexOf(w) < 0) bad.push("스킬 설명에 '" + w + "' 없음"); });
      if (pas.indexOf(Math.round(C.impededBonus * 100) + "% 증가") < 0) bad.push("패시브 '" + pas + "'");
      ["<td>" + C.dmg + "</td>", "<td>" + C.range + "</td>", "<td>1.4초</td>", "<td>170</td>", "<td>결계</td>", "<td>" + C.hp + "</td>"].forEach(function (w) { if (table.indexOf(w) < 0) bad.push("표에 " + w + " 없음"); });
      if (/\.$/.test(text) || /\.$/.test(pas)) bad.push("설명 끝 마침표");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "패시브 '" + pas + "'");
    });
  }
}

class HunterTests {
  static GROUP = "헌터";
  static NEAR = 2;
  constructor(api, kit) { this.api = api; this.kit = kit; this.y = kit.OPEN_Y.testfield; }
  get C() { return this.api.CHARS.hunter; }
  get U() { return this.api.ULT; }
  foe(id, x, dy, char) { return { id: id, team: "red", char: char || "ranger", x: x, y: this.y + (dy || 0) }; }
  scene(list, x, y, gauge) { return this.kit.world("testfield", [{ id: "hn", team: "blue", char: "hunter", x: x == null ? 400 : x, y: y == null ? this.y : y, angle: 0, gauge: gauge || 0 }].concat(list || [])); }
  shots(W) { return W.log.filter(function (p) { return p.path === "shots" && p.v.o === "hn"; }).map(function (p) { return p.v; }); }
  rolls(W) { return W.log.filter(function (p) { return p.path === "effects" && p.v.type === "hunterRoll" && !p.v.cut; }).map(function (p) { return p.v; }); }
  rollMs() { return this.C.roll.ms; }
  near(a, b, gap) { return Math.abs(a - b) <= (gap == null ? HunterTests.NEAR : gap); }
  angleGap(a, b) { var d = Math.abs(a - b) % (Math.PI * 2); return d > Math.PI ? Math.PI * 2 - d : d; }
  lost(E) { return E.maxHp - E.hp; }
  fire(W, ang, manual, moveAng) { var hn = W.ent("hn"); hn.cdUntil = 0; this.api.fireBasic(hn, ang, manual ? 300 : undefined, moveAng); }
  register() {
    this.registerRolls();
    this.registerStops();
    this.registerSkill();
    this.registerEchoAndAura();
    this.registerPassive();
    this.registerCardAndBot();
  }
  registerRolls() {
    var self = this, api = this.api, run = this.kit.run, G = HunterTests.GROUP, C = this.C;
    run(G, "이동 중 수동 조준: 이동 방향으로 " + C.roll.dist + " 구르고, 사거리 안 적이 없으면 착지 후 입력 순간의 조준 방향으로 볼트 1발(구르는 중 조준을 돌려도 그대로)", function (done) {
      var W = self.scene([self.foe("far", 1000, 0)]), hn = W.ent("hn"), bad = [];
      self.fire(W, -Math.PI / 2, true, Math.PI);
      W.step(self.kit.FRAME * 3); hn.angle = 0;
      if (self.shots(W).length) bad.push("구르는 중에 볼트가 나감");
      W.step(self.rollMs() + 100);
      var shot = self.shots(W);
      if (!self.near(hn.x, 400 - C.roll.dist) || !self.near(hn.y, self.y)) bad.push("착지 (" + Math.round(hn.x) + ", " + Math.round(hn.y) + ")");
      if (shot.length !== 1) bad.push("볼트 " + shot.length + "발");
      else { if (Math.abs(shot[0].a - (-Math.PI / 2)) > 0.011) bad.push("쏜 방향 " + shot[0].a); if (shot[0].tg) bad.push("사거리 밖 적을 쫓음"); if (!self.near(shot[0].x, hn.x, 1.5) || !self.near(shot[0].y, hn.y, 1.5)) bad.push("쏜 자리가 착지 자리가 아님"); }
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "왼쪽으로 " + C.roll.dist + " 굴러 착지한 자리에서 위쪽(-90°)으로 1발, 조준 변경에 꺾이지 않음");
    });
    run(G, "멈춘 채 수동 조준: 조준 반대쪽으로 " + C.roll.dist + " 구르고 조준 방향으로 쏘는가", function (done) {
      var W = self.scene([]), hn = W.ent("hn"), bad = [];
      self.fire(W, 0, true, null);
      W.step(self.rollMs() + 100);
      var shot = self.shots(W);
      if (!self.near(hn.x, 400 - C.roll.dist) || !self.near(hn.y, self.y)) bad.push("착지 (" + Math.round(hn.x) + ", " + Math.round(hn.y) + ")");
      if (shot.length !== 1 || Math.abs(shot[0].a) > 0.011) bad.push("볼트 " + JSON.stringify(shot.map(function (s) { return s.a; })));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "오른쪽 조준 → 왼쪽으로 " + C.roll.dist + " 구른 뒤 오른쪽으로 1발");
    });
    run(G, "탭: 이동 중이면 이동 방향으로, 멈춰 있으면 가장 가까운 보이는 적의 반대쪽으로 구르고, 착지 순간 가장 가까운 보이는 적을 조준(은신 적은 기준·대상 아님)", function (done) {
      var bad = [], E = api.AUTO_AIM_ERR + 0.01;
      var W = self.scene([self.foe("seen", 700), self.foe("hid", 400, -200, "rogue")]), hn = W.ent("hn"), hid = W.ent("hid");
      hid.stealthUntil = W.t() + api.ULT.asDur;
      self.fire(W, 0, false, null);
      W.step(self.rollMs() + 100);
      var shot = self.shots(W);
      if (!self.near(hn.x, 400 - C.roll.dist) || !self.near(hn.y, self.y)) bad.push("멈춤 탭 착지 (" + Math.round(hn.x) + ", " + Math.round(hn.y) + ") — 보이는 적 반대쪽(왼쪽)이어야 함");
      if (shot.length !== 1 || Math.abs(shot[0].a) > E) bad.push("멈춤 탭 볼트 방향 " + (shot[0] ? shot[0].a : "없음") + " (보이는 적은 0°)");
      var W2 = self.scene([self.foe("seen", 700)]), hn2 = W2.ent("hn");
      self.fire(W2, Math.PI, false, 0);
      W2.step(self.rollMs() + 100);
      var shot2 = self.shots(W2), want = Math.atan2(self.y - hn2.y, 700 - hn2.x);
      if (!self.near(hn2.x, 400 + C.roll.dist) || !self.near(hn2.y, self.y)) bad.push("이동 탭 착지 (" + Math.round(hn2.x) + ", " + Math.round(hn2.y) + ") — 이동 방향(오른쪽, 적 쪽)이어야 함");
      if (shot2.length !== 1 || self.angleGap(shot2[0].a, want) > E) bad.push("이동 탭 볼트 방향 " + (shot2[0] ? shot2[0].a : "없음"));
      var W3 = self.scene([self.foe("far", 900)], 300), hn3 = W3.ent("hn"); hn3.angle = Math.PI / 2;
      self.fire(W3, Math.PI / 2, false, null);
      W3.step(self.rollMs() + 100);
      var shot3 = self.shots(W3);
      if (shot3.length !== 1 || Math.abs(shot3[0].a - Math.PI / 2) > 0.011) bad.push("사거리 밖 적만 있을 때 바라보던 방향이 아님 " + (shot3[0] ? shot3[0].a : ""));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "멈춤 탭: 은신 적은 무시하고 보이는 적 반대쪽으로 굴러 그 적에게, 이동 탭: 이동 방향으로 굴러 착지 자리에서 적에게, 사거리 밖 적만 있으면 바라보던 방향으로");
    });
    this.registerHoming();
  }
  boltsOf(owner) { var shots = this.api.MATCH.remoteShots || {}; return Object.keys(shots).map(function (k) { return shots[k]; }).filter(function (p) { return p.d.owner === owner; }); }
  registerHoming() {
    var self = this, api = this.api, run = this.kit.run, G = HunterTests.GROUP, C = this.C;
    run(G, "착지 사격 유도: 수동 조준이어도 사거리 안 가장 가까운 보이는 적(해골 병사 포함)을 쫓아 맞히는가", function (done) {
      var bad = [], W = self.scene([self.foe("nc", 1100, 0, "necro"), self.foe("f", 760)]), nc = W.ent("nc");
      nc.gauge = api.GAUGE_MAX; api.useUlt(nc, Math.PI); W.step(api.ULT.smRiseMs + 100);
      var m = (nc.minions || [])[0];
      if (!m) { done("fail", "시험 준비 실패: 해골 없음"); return; }
      (nc.minions || []).forEach(function (o, i) { o.x = 1100 + i * 30; o.y = self.y + 120; });
      m.x = 640; m.y = self.y; m.stunUntil = W.t() + 5000;
      var hp0 = m.hp;
      self.fire(W, Math.PI, true, null);
      W.step(self.rollMs() + 700);
      var shot = self.shots(W);
      if (shot.length !== 1) bad.push("볼트 " + shot.length + "발");
      else if (shot[0].tg !== m.id) bad.push("쫓는 대상 " + shot[0].tg + " (해골 " + m.id + ")");
      if (m.alive && m.hp >= hp0) bad.push("해골이 맞지 않음");
      if (W.ent("f").hp < W.ent("f").maxHp) bad.push("더 먼 적이 맞음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "왼쪽 조준이어도 오른쪽 가장 가까운 해골 병사를 쫓아 맞힘(더 먼 적은 안 맞음)");
    });
    run(G, "착지 사격 유도: 대상이 옆으로 달아나도 따라가 맞히는가", function (done) {
      var bad = [], W = self.scene([self.foe("f", 820)]), f = W.ent("f"), y0 = self.y, launched = false, fled = 0;
      self.fire(W, Math.PI, true, null);
      W.step(self.rollMs() + 20);
      W.step(600, self.kit.FRAME, function () { if (self.shots(W).length) launched = true; if (launched && f.hp === f.maxHp) { f.y += 3; fled = f.y - y0; } });
      var p = self.boltsOf("hn")[0];
      if (!launched || !p || !p.path) bad.push("유도 볼트가 안 나감");
      if (fled <= f.hitR + C.pr) bad.push("달아난 거리 " + fled + " — 곧은 볼트로도 맞는 거리");
      if (f.maxHp - f.hp !== C.dmg) bad.push("피해 " + (f.maxHp - f.hp));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "대상이 옆으로 " + Math.round(fled) + " 달아났지만 따라가 " + C.dmg + "의 피해");
    });
    run(G, "착지 사격 유도: 날아가는 중 대상이 죽으면 그 방향으로 곧게 날아가고, 은신 적만 있으면 조준 방향으로 쏘는가", function (done) {
      var bad = [], W = self.scene([self.foe("a", 760), self.foe("b", 820)]), a = W.ent("a"), b = W.ent("b");
      self.fire(W, Math.PI, true, null);
      W.step(self.rollMs() + 20);
      var shot = self.shots(W);
      if (shot.length !== 1 || shot[0].tg !== "a") bad.push("가까운 적 a 를 쫓지 않음");
      W.step(self.kit.FRAME * 2);
      api.damage(a, 9999, "nobody", 1, null);
      W.step(600);
      var p = self.boltsOf("hn")[0];
      if (!p || !p.lost) bad.push("대상이 죽었는데 계속 쫓음");
      if (b.maxHp - b.hp !== C.dmg) bad.push("곧게 날아가 뒤의 b 를 맞히지 않음(피해 " + (b.maxHp - b.hp) + ")");
      var W2 = self.scene([self.foe("hid", 700, 0, "rogue")]), hid = W2.ent("hid");
      hid.stealthUntil = W2.t() + api.ULT.asDur;
      self.fire(W2, 0, true, null);
      W2.step(self.rollMs() + 100);
      var shot2 = self.shots(W2);
      if (shot2.length !== 1 || shot2[0].tg || Math.abs(shot2[0].a) > 0.011) bad.push("은신 적만 있을 때 " + JSON.stringify(shot2));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "대상이 죽자 곧게 날아가 뒤의 적을 맞힘, 은신 적만 있으면 조준 방향(0°)으로 곧은 볼트");
    });
  }
  registerStops() {
    var self = this, api = this.api, run = this.kit.run, G = HunterTests.GROUP, C = this.C;
    run(G, "벽 앞에서 구르면 벽에서 멈추고 그 자리에서 쏘는가", function (done) {
      self.kit.world("testfield", []);
      var q = self.kit.singleRowWall(), y0 = q.y + q.h / 2 + api.BODY_R + 30, bad = [], worst = null;
      var W = self.scene([], q.x, y0), hn = W.ent("hn");
      self.fire(W, Math.PI / 2, true, -Math.PI / 2);
      W.step(self.rollMs() + 100, self.kit.FRAME, function () { var why = self.kit.blockedAt(hn.x, hn.y); if (why && !worst) worst = why; });
      var shot = self.shots(W), edge = q.y + q.h / 2 + api.BODY_R;
      if (worst) bad.push(worst);
      if (hn.y < edge - 2 || hn.y > y0 - 20) bad.push("멈춘 y " + Math.round(hn.y) + " (벽 앞 " + Math.round(edge) + ")");
      if (shot.length !== 1 || !self.near(shot[0].y, hn.y, 1.5)) bad.push("벽 앞에서 쏘지 않음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "벽에서 " + Math.round(y0 - edge) + " 떨어진 곳에서 위로 굴러 벽 앞 y≈" + Math.round(edge) + " 에서 멈춘 뒤 1발");
    });
    run(G, "아르카 결계에 갇힌 채 구르면 결계 끝에서 멈추는가(끝 닿음 기절로 그 공격은 취소)", function (done) {
      var W = self.scene([]), hn = W.ent("hn"), t = W.t(), lim = api.ULT.akR - hn.hitR, bad = [], far = 0, bx = 400 - 60 - (api.ULT.akR - ArcaTests.BASE_R);
      hn.barrierTrap = { owner: "nobody", bid: 1, x: bx, y: self.y, r: api.ULT.akR, until: t + 5000, lim: lim, edgeAt: 0, pull: null };
      self.fire(W, Math.PI, true, 0);
      W.step(self.rollMs() + 100, self.kit.FRAME, function () { far = Math.max(far, Math.hypot(hn.x - bx, hn.y - self.y)); });
      if (far > lim + 1) bad.push("결계 밖으로 " + Math.round(far) + " (한계 " + Math.round(lim) + ")");
      if (hn.roll) bad.push("구르기가 남음");
      if (self.shots(W).length) bad.push("기절했는데 볼트가 나감");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "중심에서 가장 멀리 " + Math.round(far) + "(한계 " + Math.round(lim) + ")에서 멈춤, 끝 닿음 기절로 공격 취소");
    });
    run(G, "구르는 중 기절·밀려남·사슬 끌림이면 구르기와 그 공격이 취소되는가", function (done) {
      var bad = [], cases = {
        "기절": function (W, hn) { api.afflict(hn, { stunMs: 500 }, "nobody"); },
        "밀려남": function (W, hn) { hn.shove = { ux: 0, uy: 1, dist: 40, at: W.t(), done: 0 }; },
        "사슬 끌림": function (W, hn) { hn.hookPull = { sx: hn.x, sy: hn.y, ux: 0, uy: 1, dist: 60, at: W.t(), owner: "nobody", castX: hn.x, castY: hn.y + 200, stunSet: 0, revealSet: 0 }; }
      };
      Object.keys(cases).forEach(function (name) {
        var W = self.scene([]), hn = W.ent("hn");
        self.fire(W, 0, true, Math.PI);
        W.step(self.kit.FRAME * 4);
        var x = hn.x;
        cases[name](W, hn);
        W.step(self.rollMs() + 300);
        if (hn.roll || self.shots(W).length) bad.push(name + ": 취소 안 됨");
        if (hn.x < x - 2) bad.push(name + ": 끊긴 뒤에도 계속 구름");
      });
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "세 경우 모두 구르기가 그 자리에서 끝나고 볼트가 나가지 않음");
    });
  }
  registerSkill() {
    var self = this, api = this.api, run = this.kit.run, G = HunterTests.GROUP, C = this.C, U = this.U;
    run(G, "스킬: " + api.secs(U.hnDur) + "간 공격 간격 " + api.secs(U.hnCd) + "·피해 " + Math.round(C.dmg * (1 + U.hnDmgRate)) + "(스킬 피해)·이동 +" + api.shownSpeed(U.hnSpeed) + ", 게이지 0, 끝나면 " + api.secs(C.cd) + "·" + C.dmg + "·" + api.shownSpeed(C.speed) + " 으로 돌아오는가", function (done) {
      var W = self.scene([self.foe("f", 700)], 400, null, api.GAUGE_MAX), hn = W.ent("hn"), f = W.ent("f"), bad = [];
      var base = api.speedOf(hn);
      hn.cdUntil = W.t() + C.cd;
      api.useUlt(hn, 0);
      if (hn.cdUntil > W.t()) bad.push("쓰는 순간 남은 간격 " + Math.round(hn.cdUntil - W.t()) + " (기대 0, 바로 기본 공격)");
      if (!self.near(api.speedOf(hn) - base, U.hnSpeed, 0.01)) bad.push("이동 증가 " + api.shownSpeed(api.speedOf(hn) - base));
      self.fire(W, 0, true, null);
      if (!self.near(hn.cdDur, U.hnCd, 0.5)) bad.push("공격 간격 " + api.secs(hn.cdDur));
      W.step(self.rollMs() + 700);
      var want = Math.round(C.dmg * (1 + U.hnDmgRate));
      if (self.lost(f) !== want) bad.push("피해 " + self.lost(f) + " (기대 " + want + ")");
      if (hn.skillDmg !== want) bad.push("스킬 피해 집계 " + hn.skillDmg);
      if (hn.gauge !== 0) bad.push("지속 중 게이지 " + hn.gauge);
      W.step(U.hnDur);
      var f0 = f.hp;
      hn.x = 400; hn.y = self.y;
      self.fire(W, 0, true, null);
      if (!self.near(hn.cdDur, C.cd, 0.5)) bad.push("끝난 뒤 간격 " + api.secs(hn.cdDur));
      W.step(self.rollMs() + 900);
      if (f0 - f.hp !== C.dmg) bad.push("끝난 뒤 피해 " + (f0 - f.hp));
      if (!self.near(api.speedOf(hn), base, 0.01)) bad.push("끝난 뒤 이동 " + api.shownSpeed(api.speedOf(hn)));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "스킬 중 간격 " + api.secs(U.hnCd) + "·피해 " + want + "(스킬 피해)·이동 +" + api.shownSpeed(U.hnSpeed) + "·게이지 0, 끝나면 " + api.secs(C.cd) + "·" + C.dmg + "·" + api.shownSpeed(base));
    });
    run(G, "스킬 은신: 구르는 " + api.secs(C.roll.ms) + " 동안만 적에게 안 보이고 쏘는 순간 보이며, 구르기가 끊기면 바로 보이는가(스킬 밖 구르기는 안 숨음)", function (done) {
      var W = self.scene([self.foe("f", 750)], 400, null, api.GAUGE_MAX), hn = W.ent("hn"), f = W.ent("f"), bad = [];
      self.fire(W, 0, true, null);
      W.step(self.kit.FRAME * 3);
      if (!api.visibleTo(hn, f, W.t())) bad.push("스킬 밖 구르기에서 숨음");
      W.step(self.rollMs());
      api.useUlt(hn, 0);
      hn.x = 400; hn.y = self.y;
      self.fire(W, 0, true, null);
      var hidden = 0, seen = 0, shotSeen = null;
      W.step(self.rollMs() + 100, self.kit.FRAME, function (t) {
        var vis = api.visibleTo(hn, f, t);
        if (hn.roll) { if (vis) seen++; else hidden++; }
        else if (shotSeen === null) shotSeen = vis;
      });
      if (seen || !hidden) bad.push("구르는 동안 보인 프레임 " + seen + "/" + (seen + hidden));
      if (!shotSeen) bad.push("쏘는 순간 안 보임");
      hn.x = 400; hn.y = self.y;
      self.fire(W, 0, true, null);
      W.step(self.kit.FRAME * 3);
      var hiddenBefore = !api.visibleTo(hn, f, W.t());
      api.afflict(hn, { stunMs: 300 }, "f"); W.frame(self.kit.FRAME);
      if (!hiddenBefore) bad.push("두 번째 구르기에서 숨지 않음");
      if (!api.visibleTo(hn, f, W.t())) bad.push("구르기가 끊겼는데 숨어 있음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "스킬 밖 구르기는 보임, 스킬 중 구르는 " + hidden + "프레임 모두 숨고 쏘는 순간 보임, 기절로 끊기면 바로 보임");
    });
  }
  registerEchoAndAura() {
    var self = this, api = this.api, run = this.kit.run, G = HunterTests.GROUP, C = this.C, V = api.HunterEchoView;
    run(G, "그림자 잔상: 스킬 중 구르기마다 시작 자리에 생겨 " + api.secs(V.LIFE_MS) + " 뒤 사라지고 헌터당 " + V.PER_HUNTER + "개를 넘지 않으며, 스킬 밖 구르기는 잔상이 없는가", function (done) {
      var W = self.scene([], 400, null, api.GAUGE_MAX), hn = W.ent("hn"), bad = [], echoes = function () { return api.FIELD.hunterEchoes.filter(function (r) { return r.e.owner === "hn"; }); };
      self.fire(W, 0, true, null); W.frame(self.kit.FRAME);
      if (echoes().length) bad.push("스킬 밖 구르기에 잔상");
      W.step(self.rollMs() + 100);
      api.useUlt(hn, 0);
      var sx = hn.x;
      self.fire(W, 0, true, null); W.frame(self.kit.FRAME);
      var first = echoes()[0];
      if (!first || !self.near(first.e.x, sx, 1)) bad.push("시작 자리 잔상 없음");
      var most = 0;
      for (var i = 0; i < 4; i++) { W.step(self.rollMs() + 20, self.kit.FRAME, function () { most = Math.max(most, echoes().length); }); self.fire(W, 0, true, null); }
      W.frame(self.kit.FRAME); most = Math.max(most, echoes().length);
      if (most > V.PER_HUNTER) bad.push("잔상 " + most + "개");
      W.step(V.LIFE_MS + self.rollMs() + 50);
      if (echoes().length) bad.push(api.secs(V.LIFE_MS) + " 뒤에도 잔상 " + echoes().length + "개");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "스킬 밖 0개, 스킬 중 시작 자리에 생기고 연속 구르기에도 최대 " + most + "개, " + api.secs(V.LIFE_MS) + " 뒤 0개");
    });
    this.kit.runAsync(G, "그림: 잔상은 미리 만든 " + V.PER_HUNTER + "개만 쓰고(게임 중 새 모델 0), 오라는 메시 2개 + 점 1개로 몸에 붙어 스킬 동안만 보이는가", async function (done) {
      var W = self.scene([], 400, null, api.GAUGE_MAX), hn = W.ent("hn"), view = api.HUNTER_ECHOES, bad = [];
      for (var wait = 0; wait < 40 && !api.FIGHTER_VIEW.makeVis(hn, new api.THREE.Group()).kit; wait++) await new Promise(function (r) { setTimeout(r, 100); });
      var v = api.FIGHTER_VIEW.makeVis(hn, new api.THREE.Group());
      if (!v.kit) { done("info", "모델을 4초 안에 못 읽어 건너뜀"); return; }
      view.dropAll(); view.prefill(V.PER_HUNTER);
      var built = view.built;
      api.useUlt(hn, 0);
      for (var i = 0; i < 5; i++) { self.fire(W, 0, true, null); W.frame(self.kit.FRAME); view.render(W.t(), performance.now()); W.step(self.rollMs() + 20); }
      view.render(W.t(), performance.now());
      var live = api.FIELD.hunterEchoes.filter(function (r) { return r.vis; }).length;
      if (view.built !== built) bad.push("게임 중 잔상 모델 " + (view.built - built) + "개 새로 만듦");
      if (live > V.PER_HUNTER) bad.push("그려진 잔상 " + live + "개");
      view.dropAll();
      var aura = v.skillAura && v.skillAura.vis, meshes = 0, points = 0;
      if (!aura) bad.push("오라 없음");
      else {
        aura.root.traverse(function (o) { if (o.isPoints) points++; else if (o.isMesh) meshes++; });
        if (meshes !== 2 || points !== 1) bad.push("오라 메시 " + meshes + "·점 " + points);
        var p = aura.root; while (p && p !== v.root) p = p.parent;
        if (!p) bad.push("오라가 몸 그룹에 붙지 않음(은신 때 함께 숨지 않음)");
        var now = performance.now();
        v.skillAura.update(api.CHAR_TYPES.of("hunter").skillAuraOn(hn, W.t()), now); v.skillAura.update(true, now + 200);
        if (!aura.root.visible) bad.push("스킬 중 오라가 안 보임");
        for (var off = 1; off <= 6; off++) v.skillAura.update(false, now + 200 + off * 100);
        if (aura.root.visible) bad.push("끝난 뒤 오라가 남음");
      }
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "구르기 5번에 새 모델 0·그려진 잔상 " + live + "개 이하, 오라 메시 2·점 1(몸 그룹에 붙음), 켜고 끄기 정상");
    });
  }
  registerPassive() {
    var self = this, api = this.api, run = this.kit.run, G = HunterTests.GROUP, C = this.C, U = this.U, H = C.hunt;
    run(G, "패시브: 처치·어시스트 각각 " + api.secs(H.ms) + "간 공격력 " + Math.round(H.dmgRate * 100) + "%(" + C.dmg + " → " + Math.round(C.dmg * (1 + H.dmgRate)) + ")·이동 +" + api.shownSpeed(H.speed) + ", 스킬과 겹치면 " + Math.round(C.dmg * (1 + H.dmgRate + U.hnDmgRate)) + "·+" + api.shownSpeed(H.speed + U.hnSpeed) + ", 다시 관여하면 시간만 새로, 해골 처치는 무효인가", function (done) {
      var bad = [], shot = function (W, x) { var f = W.ent("t" + x), h0 = f.hp; self.fire(W, 0, true, null); W.step(self.rollMs() + 800); return h0 - f.hp; };
      var W = self.scene([self.foe("v", 300, 200), self.foe("t1", 700), { id: "al", team: "blue", char: "knight", x: 300, y: self.y + 300 }, self.foe("v2", 300, 250)], 400, null, 0), hn = W.ent("hn"), base = api.speedOf(hn);
      W.ent("v2").x = 1000;
      api.damage(W.ent("v"), 9999, "hn", 1, null);
      var until = hn.huntUntil - W.t();
      if (!self.near(until, H.ms, 1)) bad.push("처치 뒤 지속 " + Math.round(until));
      if (!self.near(api.speedOf(hn) - base, H.speed, 0.01)) bad.push("처치 뒤 이동 +" + api.shownSpeed(api.speedOf(hn) - base));
      var hit1 = shot(W, 1), want1 = Math.round(C.dmg * (1 + H.dmgRate));
      if (hit1 !== want1) bad.push("처치 뒤 피해 " + hit1 + " (기대 " + want1 + ")");
      W.step(H.ms);
      if (hn.huntUntil > W.t()) bad.push(api.secs(H.ms) + " 뒤에도 남음");
      api.damage(W.ent("v2"), 5, "hn", 1, null); api.damage(W.ent("v2"), 9999, "al", 1, null);
      if (!(hn.huntUntil > W.t())) bad.push("어시스트로 안 켜짐");
      var t1 = hn.huntUntil; W.step(1000);
      var W2 = self.scene([self.foe("v3", 300, 200), self.foe("t1", 700)], 400, null, api.GAUGE_MAX), hn2 = W2.ent("hn"), base2 = api.speedOf(hn2);
      api.useUlt(hn2, 0);
      api.damage(W2.ent("v3"), 9999, "hn", 1, null);
      var both = Math.round(C.dmg * (1 + H.dmgRate + U.hnDmgRate));
      if (!self.near(api.speedOf(hn2) - base2, H.speed + U.hnSpeed, 0.01)) bad.push("겹친 이동 +" + api.shownSpeed(api.speedOf(hn2) - base2));
      var hit2 = shot(W2, 1);
      if (hit2 !== both) bad.push("겹친 피해 " + hit2 + " (기대 " + both + ")");
      var before = hn2.huntUntil; W2.step(1000);
      W2.room.ref.child("hits/hn").push({ d: 0, b: 0, t: W2.t(), as: 1 });
      if (!self.near(hn2.huntUntil - W2.t(), H.ms, 1) || hn2.huntUntil <= before) bad.push("다시 관여해도 시간이 새로 시작하지 않음");
      var W3 = self.scene([self.foe("nc", 800, 0, "necro")], 400, null, 0), hn3 = W3.ent("hn");
      W3.ent("nc").gauge = api.GAUGE_MAX; api.useUlt(W3.ent("nc"), Math.PI); W3.step(api.ULT.smRiseMs + 100);
      var minion = (W3.ent("nc").minions || [])[0];
      if (!minion) bad.push("시험 준비 실패: 해골 없음");
      else { api.damage(minion, 9999, "hn", 1, null); if (hn3.huntUntil > W3.t()) bad.push("해골 처치로 켜짐"); }
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "처치·어시스트 " + api.secs(H.ms) + "·피해 " + want1 + "·이동 +" + api.shownSpeed(H.speed) + ", 스킬과 겹쳐 " + both + "·+" + api.shownSpeed(H.speed + U.hnSpeed) + ", 다시 관여하면 시간만 새로, 해골 무효");
    });
  }
  registerCardAndBot() {
    var self = this, api = this.api, run = this.kit.run, G = HunterTests.GROUP, C = this.C, U = this.U, H = C.hunt;
    run(G, "카드: 기본 공격·패시브·스킬 설명과 능력치 표가 수치에서 만들어지는가", function (done) {
      var bad = [], basic = api.basicDesc("hunter"), pas = api.passiveDesc("hunter"), ult = api.ultDesc("hunter"), table = api.statTable("hunter");
      var wantBasic = "이동 방향으로 " + C.roll.dist + " 구른 뒤 가장 가까운 적을 쫓는 볼트로 " + C.dmg + "의 피해. 멈춰 있으면 조준 반대쪽으로 구름";
      var wantUlt = api.secs(U.hnDur) + "간 공격속도 " + Math.round((C.cd / U.hnCd - 1) * 100) + "%·공격력 " + Math.round(U.hnDmgRate * 100) + "%·이동속도 " + api.shownSpeed(U.hnSpeed) + " 증가. 지속 중 구르는 동안 은신";
      var wantPas = "기본 공격시 진행 방향으로 " + C.roll.dist + "만큼 구른 후 가장 가까운 적에게 유도 화살 발사. 처치 관여 시 " + api.secs(H.ms) + "간 공격력 " + Math.round(H.dmgRate * 100) + "%·이동속도 " + api.shownSpeed(H.speed) + " 증가";
      if (basic !== wantBasic) bad.push("기본 공격 '" + basic + "'");
      if (ult !== wantUlt) bad.push("스킬 '" + ult + "'");
      if (pas !== wantPas) bad.push("패시브 '" + pas + "'");
      if (ult !== "6초간 공격속도 50%·공격력 30%·이동속도 30 증가. 지속 중 구르는 동안 은신") bad.push("스킬 문구가 지시와 다름");
      ["<td>" + C.hp + "</td>", "<td>" + C.dmg + " / " + Math.round(C.dmg * (1 + U.hnDmgRate)) + "</td>", "<td>1.2 / 0.8초</td>", "<td>130</td>", "<td>" + C.range + "</td>", "<td>" + C.ultName + "</td>"].forEach(function (w) { if (table.indexOf(w) < 0) bad.push("표에 " + w + " 없음"); });
      if ([basic, ult, pas].some(function (s) { return /\.$/.test(s); })) bad.push("끝 마침표");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "스킬 '" + ult + "' / 패시브 '" + pas + "'");
    });
    run(G, "AI: 가까운 적은 뒤로, 먼 적은 옆으로 구르고(막히면 덜 막힌 옆), 사거리 안 적이 있으면 스킬을 쓰는가", function (done) {
      var bad = [], bot = api.HUNTER_BOT;
      var W = self.scene([self.foe("f", 600)], 400, null, 0), hn = W.ent("hn"), f = W.ent("f");
      var near = bot.rollAngle(hn, f, 200), far = bot.rollAngle(hn, f, 380);
      if (self.angleGap(near, Math.PI) > 0.01) bad.push("가까운 적에서 구르는 방향 " + near.toFixed(2));
      if (Math.abs(self.angleGap(far, 0) - Math.PI / 2) > 0.01) bad.push("먼 적에서 구르는 방향 " + far.toFixed(2));
      self.kit.world("testfield", []);
      var q = self.kit.singleRowWall(), Wq = self.scene([{ id: "f", team: "red", char: "knight", x: q.x, y: q.y + q.h / 2 + api.BODY_R + 30 + 150 }], q.x, q.y + q.h / 2 + api.BODY_R + 30, 0);
      var blocked = bot.rollAngle(Wq.ent("hn"), Wq.ent("f"), 150);
      if (Math.abs(self.angleGap(blocked, Math.PI / 2) - Math.PI / 2) > 0.01) bad.push("벽 쪽이 막혔는데 구르는 방향 " + blocked.toFixed(2));
      var W2 = self.scene([self.foe("f", 750)], 400, null, api.GAUGE_MAX), hn2 = W2.ent("hn");
      hn2.bot.seenAt = W2.t() - 2000;
      bot.act(hn2, W2.ent("f"), W2.t());
      if (!(hn2.buffUntil > W2.t())) bad.push("사거리 안 적이 있는데 스킬을 안 씀");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "가까운 적 → 뒤로, 먼 적 → 옆으로, 벽에 막힌 뒤쪽 → 옆으로, 사거리 안 적에 스킬 사용");
    });
  }
}

class ArrowLookTests {
  static GROUP = "화살 그림";
  static FRAMES = 24;
  static LAUNCHERS = ["ranger", "stormbow", "engineer", "thrower", "sniper", "hunter"];
  static TAILED = ["ranger", "stormbow", "sniper", "engineer"];
  constructor(api, kit) { this.api = api; this.kit = kit; }
  shot(c, extra) { return Object.assign({ x: 0, y: 0, team: "blue", owner: "", ownerCharacterType: c, r: 8, createdAt: 0 }, extra || {}); }
  build(c, extra) { var api = this.api, type = api.CHAR_TYPES.of(c), d = this.shot(c, extra), g = new api.THREE.Group(); type.projectileMesh(g, d); type.dressProjectile(g, d); return { g: g, type: type, d: d }; }
  play(v, ms, nowMs) { v.type.animateProjectile(v.g, { sp: 600, d: v.d }, ms, nowMs); }
  tailColors(g) { var list = []; g.traverse(function (o) { var u = o.material && o.material.uniforms; if (u && u.uBlade) list.push(u.uBlade.value.getHex()); }); return list; }
  register() {
    var self = this, api = this.api, run = this.kit.run, G = ArrowLookTests.GROUP;
    run(G, "궁수: 기본 화살도 난사 화살과 같은 주황 꼬리를 달고, 난사 화살에만 불꽃 오라(후광·심지·꼬리·도는 불씨 3개)가 붙어 움직이는가", function (done) {
      var basic = self.build("ranger"), volley = self.build("ranger", { isSkill: true }), bad = [], orange = 0xFF8A3D;
      if (self.tailColors(basic.g).indexOf(orange) < 0) bad.push("기본 화살 주황 꼬리 없음");
      if (self.tailColors(volley.g).indexOf(orange) < 0) bad.push("난사 화살 주황 꼬리 없음");
      if (basic.g.userData.volleyAura) bad.push("기본 화살에 오라");
      var aura = volley.g.userData.volleyAura;
      if (!aura) { done("fail", bad.concat("난사 화살 오라 없음").join(" / ")); return; }
      if (!aura.orbit || aura.orbit.children.length !== 3) bad.push("불씨 " + (aura.orbit ? aura.orbit.children.length : 0) + "개");
      self.play(volley, 50, 100); var turn = aura.orbit.rotation.x, wake = aura.wake.scale.x;
      self.play(volley, 200, 400);
      if (aura.orbit.rotation.x === turn) bad.push("불씨가 돌지 않음");
      if (!(aura.wake.scale.x > wake)) bad.push("꼬리가 늘지 않음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "기본·난사 모두 주황 꼬리, 난사만 오라(불씨 3개 회전·꼬리 " + Math.round(wake) + "→" + Math.round(aura.wake.scale.x) + ")");
    });
    run(G, "뇌전사수: 평상시 화살은 그대로이고, 과충전 화살만 곧은 꼬리 대신 깜빡이는 지그재그 번개가 보이며 깜빡임에 새 모양을 만들지 않는가", function (done) {
      var calm = self.build("stormbow"), charged = self.build("stormbow", { overcharged: true }), bad = [], seen = [];
      var a = calm.g.userData.storm, b = charged.g.userData.storm;
      if (!a || !b) { done("fail", "번개 그림 정보 없음"); return; }
      if (a.bolt.root.visible || !a.trail.visible || !a.spark.visible) bad.push("평상시 모습이 바뀜");
      if (!b.bolt.root.visible || b.trail.visible || b.spark.visible) bad.push("과충전 모습이 아님");
      for (var i = 0; i < ArrowLookTests.FRAMES; i++) { self.play(charged, i * 16, i * 16); if (seen.indexOf(b.bolt.glow.geometry) < 0) seen.push(b.bolt.glow.geometry); }
      if (seen.length < 2) bad.push("번개가 깜빡이지 않음");
      if (seen.length > 3) bad.push("번개 모양 " + seen.length + "개 생김");
      var other = self.build("stormbow", { overcharged: true });
      self.play(other, 0, 0); self.play(charged, 0, 0);
      if (other.g.userData.storm.bolt.glow.geometry !== b.bolt.glow.geometry) bad.push("화살마다 번개 모양을 새로 만듦");
      self.play(charged, 10, 0); var short = b.bolt.streak.scale.x; self.play(charged, 400, 0);
      if (!(b.bolt.streak.scale.x > short)) bad.push("번개가 활에서 뻗어 나가지 않음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "평상시 그대로, 과충전만 번개(모양 " + seen.length + "개 돌려 쓰기, 화살끼리 공유)");
    });
    this.kit.runAsync(G, "발사 지점: 원거리 딜러 투사체가 몸 가운데가 아니라 공격 모션에서 놓는 순간의 손·무기 끝(몸 앞, 손 높이)에서 나가는가", async function (done) {
      var kit = api.CHAR_TYPES.of("ranger").services.models.kit, bad = [], rows = [];
      for (var wait = 0; wait < 40 && !kit.ready; wait++) await new Promise(function (r) { setTimeout(r, 100); });
      if (!kit.ready) { done("info", "모델을 4초 안에 못 읽어 건너뜀"); return; }
      ArrowLookTests.LAUNCHERS.forEach(function (c) {
        var m = kit.muzzle[c];
        if (!m) { bad.push(api.CHARS[c].name + " 발사점 없음"); return; }
        rows.push(api.CHARS[c].name + " 앞 " + Math.round(m.x) + "·높이 " + Math.round(m.y));
        if (m.x < 10) bad.push(api.CHARS[c].name + " 몸 뒤·가운데(" + Math.round(m.x) + ")");
        if (m.y < 25 || m.y > 70) bad.push(api.CHARS[c].name + " 높이 " + Math.round(m.y));
      });
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : rows.join(", "));
    });
    run(G, "던지기 모션: 공학자·투척병은 와인드업을 건너뛰고 놓기 직전부터 재생하는가(던지는 손과 투사체가 같이 나감)", function (done) {
      var bad = [];
      ["engineer", "thrower"].forEach(function (c) { var clip = api.CHAR_TYPES.of(c).attackClip({}, { ultUntil: 0, atkAt: 1 }, 1); if (clip[0] !== "Throw" || !(clip[3] > 0.4 && clip[3] < 0.68)) bad.push(api.CHARS[c].name + " " + JSON.stringify(clip)); });
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "두 캐릭터 모두 놓기 직전부터 재생");
    });
    run(G, "꼬리: 궁수·뇌전사수·저격수·공학자 투사체 꼬리는 날아간 거리만큼 자라도록 등록되는가(처음부터 길면 등 뒤로 삐져나옴)", function (done) {
      var bad = [];
      ArrowLookTests.TAILED.forEach(function (c) { var v = self.build(c), tails = v.g.userData.tails; if (!tails || !tails.length) bad.push(api.CHARS[c].name + " 꼬리 등록 없음"); });
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : ArrowLookTests.TAILED.length + "명 모두 등록");
    });
    run(G, "헌터: 공용 오라로 바꾼 뒤에도 스킬 중 볼트만 오라가 보이고 후광이 맥박치는가", function (done) {
      var plain = self.build("hunter"), skill = self.build("hunter", { countsAsSkill: 1 }), bad = [];
      var p = plain.g.userData.hunterBolt, s = skill.g.userData.hunterBolt;
      if (!p || !s) { done("fail", "볼트 정보 없음"); return; }
      if (p.aura.root.visible) bad.push("평상시 볼트에 오라");
      if (!s.aura.root.visible) bad.push("스킬 볼트에 오라 없음");
      if (s.aura.root.children.length !== 3) bad.push("오라 조각 " + s.aura.root.children.length + "개");
      self.play(skill, 100, 0); var r0 = s.aura.halo.scale.y; self.play(skill, 100, 70);
      if (s.aura.halo.scale.y === r0) bad.push("후광이 맥박치지 않음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "평상시 오라 없음, 스킬 중 오라 3조각·맥박");
    });
  }
}
class GerrardTests {
  static GROUP = "제라드";
  static ROSTER_GROUP = "새 캐릭터 공개";
  static AUTO = "자동 난전";
  constructor(api, kit) { this.api = api; this.kit = kit; this.y = kit.OPEN_Y.testfield; }
  get C() { return this.api.CHARS.gerrard; }
  get U() { return this.api.GerrardType.ULT; }
  foe(id, x, dy, char) { return { id: id, team: "red", char: char || "warrior", x: x, y: this.y + (dy || 0) }; }
  mate(id, x, dy, char) { return { id: id, team: "blue", char: char || "warrior", x: x, y: this.y + (dy || 0) }; }
  scene(list, gauge) { return this.kit.world("testfield", [{ id: "ge", team: "blue", char: "gerrard", x: 400, y: this.y, angle: 0, gauge: gauge || 0 }].concat(list || [])); }
  lost(E) { return E.maxHp - E.hp; }
  fire(W, ang) { var ge = W.ent("ge"); ge.cdUntil = 0; this.api.fireBasic(ge, ang, 300); }
  smoke(W, ang, reach) { var ge = W.ent("ge"); ge.gauge = this.api.GAUGE_MAX; this.api.useUlt(ge, ang, reach); }
  smokes() { return this.api.FIELD.smokes || []; }
  register() {
    this.registerRoster();
    this.registerBasic();
    this.registerPassive();
    this.registerSmoke();
    this.registerBot();
  }
  registerRoster() {
    var self = this, api = this.api;
    this.kit.run(GerrardTests.ROSTER_GROUP, "제라드는 어느 반에서든 캐릭터 목록·능력치·뽑기에 나오는가", function (done) {
      var bad = [];
      if (!api.CHARS.gerrard) bad.push("능력치 표에 없음");
      if (api.CHAR_LIST.indexOf("gerrard") < 0) bad.push("캐릭터 목록에 없음");
      if (api.CHAR_TYPES.availableIds().indexOf("gerrard") < 0) bad.push("뽑을 수 있는 목록에 없음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "제라드가 목록·능력치·뽑기에 있음");
    });
  }
  registerBasic() {
    var self = this, api = this.api, run = this.kit.run, G = GerrardTests.GROUP, C = this.C;
    run(G, "가까운 적에게 산탄 " + C.pellets + "발이 모두 맞으면 " + C.dmg * C.pellets + "의 피해, 게이지는 알갱이마다 " + C.pelletGauge + "씩(" + C.pelletGauge * C.pellets + ") 오르는가", function (done) {
      var W = self.scene([self.foe("f", 520)]), ge = W.ent("ge"), f = W.ent("f"), bad = [];
      self.fire(W, 0); W.step(600);
      if (self.lost(f) !== C.dmg * C.pellets) bad.push("피해 " + self.lost(f));
      if (ge.gauge !== C.pelletGauge * C.pellets) bad.push("게이지 " + ge.gauge + " (기대 " + C.pelletGauge * C.pellets + ")");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "120 앞 적에게 " + C.pellets + "발 모두 적중 → " + self.lost(f) + ", 게이지 +" + ge.gauge);
    });
    run(G, "부채꼴(±" + Math.round(C.spread * 180 / Math.PI) + "°): 바깥 알갱이 방향의 적은 한 발만 맞고 게이지도 " + C.pelletGauge + "만 오르는가", function (done) {
      var dist = 250, side = Math.tan(C.spread) * dist, W = self.scene([self.foe("f", 400 + dist, side)]), f = W.ent("f"), ge = W.ent("ge"), bad = [];
      self.fire(W, 0); W.step(700);
      if (self.lost(f) !== C.dmg) bad.push("피해 " + self.lost(f));
      if (ge.gauge !== C.pelletGauge) bad.push("게이지 " + ge.gauge);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "앞 " + dist + "·옆 " + Math.round(side) + " 적이 바깥 알갱이 1발(" + C.dmg + ")만 맞음, 게이지 +" + ge.gauge);
    });
    run(G, "해골 병사도 산탄 알갱이에 맞고, 맞힌 알갱이마다 게이지가 오르는가", function (done) {
      var W = self.scene([{ id: "nc", team: "red", char: "necro", x: 400, y: self.y + 700, gauge: api.GAUGE_MAX }]), ge = W.ent("ge"), nc = W.ent("nc"), bad = [];
      api.useUlt(nc, -Math.PI / 2); W.step(api.ULT.smRiseMs + 50);
      if (!nc.minions || !nc.minions.length) { done("fail", "해골 병사가 나오지 않음"); return; }
      var M = nc.minions[0];
      nc.minions.forEach(function (m, i) { m.x = i ? 400 + i * 40 : 500; m.y = i ? self.y + 300 : self.y; m.cdUntil = Infinity; });
      var hp0 = M.hp; ge.gauge = 0;
      self.fire(W, 0); W.step(400);
      var lostM = hp0 - M.hp;
      if (lostM <= 0) bad.push("해골 병사가 안 맞음");
      if (lostM < Math.min(hp0, C.dmg * 2)) bad.push("해골 병사 피해 " + lostM + " (알갱이 여럿이 맞아야 함)");
      if (ge.gauge < C.pelletGauge * 2) bad.push("게이지 " + ge.gauge);
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "100 앞 해골 병사 체력 " + hp0 + " → " + M.hp + ", 게이지 +" + ge.gauge);
    });
    run(G, "알갱이는 관통하지 않고, 사거리 " + C.range + " 밖은 맞지 않는가", function (done) {
      var W = self.scene([self.foe("a", 560), self.foe("b", 640)]), a = W.ent("a"), b = W.ent("b"), bad = [];
      self.fire(W, 0); W.step(700);
      if (self.lost(a) !== C.dmg * C.pellets) bad.push("앞 적 피해 " + self.lost(a));
      if (self.lost(b)) bad.push("뒤 적이 맞음 " + self.lost(b));
      var W2 = self.scene([self.foe("far", 400 + C.range + 120)]), far = W2.ent("far");
      self.fire(W2, 0); W2.step(900);
      if (self.lost(far)) bad.push("사거리 밖 적 피해 " + self.lost(far));
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "앞 적만 " + C.dmg * C.pellets + ", 뒤 적·사거리 밖 적은 0");
    });
  }
  registerPassive() {
    var self = this, api = this.api, run = this.kit.run, G = GerrardTests.GROUP, C = this.C;
    run(G, "돌격 본능: 반경 " + C.rushR + " 안에 보이는 적이 있을 때만 이동속도가 오르는가(먼 적·은신 적·아군은 제외)", function (done) {
      var bad = [], type = api.CHAR_TYPES.of("gerrard");
      var W = self.scene([self.foe("n", 400 + C.rushR - 40)]), t = W.t();
      if (type.speedBonus(W.ent("ge"), t) !== C.rushSpeed) bad.push("가까운 적이 있어도 " + type.speedBonus(W.ent("ge"), t));
      var W2 = self.scene([self.foe("far", 400 + C.rushR + 80), self.mate("m", 450)]);
      if (type.speedBonus(W2.ent("ge"), W2.t())) bad.push("먼 적·아군만 있어도 빨라짐");
      var W3 = self.scene([self.foe("hid", 600, 0, "rogue")]), hid = W3.ent("hid");
      hid.stealthUntil = W3.t() + api.ULT.asDur; hid.x = 760;
      if (type.speedBonus(W3.ent("ge"), W3.t())) bad.push("은신 적에 반응함");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "가까운 적 → +" + C.rushSpeed + ", 먼 적·아군·은신 적 → 0");
    });
  }
  registerSmoke() {
    var self = this, api = this.api, run = this.kit.run, G = GerrardTests.GROUP, C = this.C, U = this.U;
    run(G, "연막탄: 날아간 뒤 반경 " + U.geR + " 안 적에게만 " + U.geDmg + "의 피해와 이동속도 감소, 아군은 그대로인가", function (done) {
      var bad = [], W = self.scene([self.foe("in", 700, 40), self.foe("out", 700, U.geR + 80), self.mate("m", 700, -40)]);
      var inF = W.ent("in"), out = W.ent("out"), m = W.ent("m"), fly = api.CHAR_TYPES.of("gerrard").flightMsOf(300);
      self.smoke(W, 0, 300);
      W.step(fly - 60);
      if (self.lost(inF)) bad.push("날아가는 중에 피해");
      W.step(160);
      if (self.lost(inF) !== U.geDmg) bad.push("안쪽 적 피해 " + self.lost(inF));
      if (self.lost(out)) bad.push("바깥 적 피해 " + self.lost(out));
      if (self.lost(m)) bad.push("아군 피해 " + self.lost(m));
      if (!inF.isSlowed(W.t())) bad.push("안쪽 적이 느려지지 않음");
      if (m.isSlowed(W.t())) bad.push("아군이 느려짐");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : Math.round(fly) + "ms 뒤 착탄: 안쪽 적 " + U.geDmg + " 피해·감속, 바깥 적·아군 그대로");
    });
    run(G, "연막 안의 적은 시야가 " + U.geSight + "로 좁아지고, 나온 뒤 " + Math.round(U.geLingerMs) + "ms 지나면 돌아오며, 아군 시야는 그대로인가", function (done) {
      var bad = [], W = self.scene([self.foe("in", 700), self.mate("near", 700 + U.geSight - 40, 0, "ranger"), self.mate("far2", 700, 260, "ranger")]);
      var inF = W.ent("in"), ge = W.ent("ge"), near = W.ent("near"), fly = api.CHAR_TYPES.of("gerrard").flightMsOf(300);
      self.smoke(W, 0, 300); W.step(fly + 100);
      var t = W.t();
      if (api.visibleTo(ge, inF, t)) bad.push("300 떨어진 제라드가 보임");
      if (!api.visibleTo(near, inF, t)) bad.push(U.geSight + " 안 아군이 안 보임");
      if (!api.visibleTo(inF, ge, t)) bad.push("제라드가 연막 안 적을 못 봄");
      inF.x = 700; inF.y = self.y + 600; W.step(U.geLingerMs - 150);
      if (api.visibleTo(W.ent("far2"), inF, W.t())) bad.push("나온 직후 바로 시야가 돌아옴");
      W.step(400);
      if (!api.visibleTo(W.ent("far2"), inF, W.t())) bad.push(Math.round(U.geLingerMs) + "ms 뒤에도 시야가 좁음");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "연막 안: 먼 적 안 보임·가까운 적 보임, 아군 시야 그대로, 나온 뒤 잠시 뒤 회복");
    });
    run(G, "연막이 있는 동안 게이지가 오르지 않고, 연막은 한 사람당 하나만 남으며, 탭하면 가장 가까운 적(없으면 발밑)에 떨어지는가", function (done) {
      var bad = [], W = self.scene([self.foe("f", 520)]), ge = W.ent("ge"), fly = api.CHAR_TYPES.of("gerrard").flightMsOf(300);
      self.smoke(W, 0, 300); W.step(fly + 300);
      self.fire(W, 0); W.step(500);
      if (ge.gauge) bad.push("연막 중 게이지 " + ge.gauge);
      W.step(U.geDur + 200);
      self.fire(W, 0); W.step(500);
      if (!ge.gauge) bad.push("연막이 끝났는데 게이지가 안 오름");
      self.smoke(W, 0, 300); W.step(100); self.smoke(W, Math.PI, null); W.step(100);
      var mine = self.smokes().filter(function (s) { return s.e.owner === "ge"; }), f = W.ent("f");
      if (mine.length !== 1) bad.push("연막 " + mine.length + "개");
      else if (Math.abs(mine[0].e.x - f.x) > 2 || Math.abs(mine[0].e.y - f.y) > 2) bad.push("탭 연막이 가장 가까운 적에게 안 감 (" + mine[0].e.x + ", " + mine[0].e.y + ")");
      var W2 = self.scene([]), ge2 = W2.ent("ge");
      self.smoke(W2, Math.PI, null); W2.step(100);
      var alone = self.smokes().filter(function (s) { return s.e.owner === "ge"; })[0];
      if (!alone || Math.abs(alone.e.x - ge2.x) > 2 || Math.abs(alone.e.y - ge2.y) > 2) bad.push("적이 없을 때 탭 연막이 발밑이 아님");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "연막 중 게이지 0 유지·끝난 뒤 다시 오름, 두 번째 연막이 첫 연막을 대신함, 탭 → 가장 가까운 적(없으면 발밑)");
    });
  }
  registerBot() {
    var self = this, api = this.api, run = this.kit.run, G = GerrardTests.GROUP;
    run(G, "AI: 게이지가 차면 아끼지 않고 사거리 " + this.U.geCast + " 안의 가장 가까운 적에게 연막을 쏘고, 그 밖이면 쏘지 않는가", function (done) {
      var bad = [], bot = api.GERRARD_BOT, W = self.scene([self.foe("far", 760, 80), self.foe("near", 600)]), ge = W.ent("ge"), near = W.ent("near"), far = W.ent("far");
      if (!bot.smokeWorthIt(ge, far)) bad.push("건강한 적에게 아낌");
      var spot = bot.smokeSpot(ge, far, W.t()), gap = Math.hypot(spot.x - near.x, spot.y - near.y);
      if (gap > 5) bad.push("가까운 적이 아닌 곳을 노림 (" + Math.round(gap) + " 떨어짐)");
      var W2 = self.scene([self.foe("out", 400 + self.U.geCast + 120)]);
      if (bot.smokeWorthIt(W2.ent("ge"), W2.ent("out"))) bad.push("사거리 밖 적에게 씀");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "대상이 먼 적이어도 가까운 적(200) 자리로 연막, 사거리 밖 적 → 쏘지 않음");
    });
    run(GerrardTests.AUTO,"AI 6명 60초 난전 — 강 맵 + 제라드 고정 (시드 3032)", function (done) {
      var r = self.kit.autoMelee("river", 60, 3032, "gerrard"), kinds = Object.keys(r.issues);
      done(kinds.length ? "fail" : "pass", "출전: " + r.list.map(function (e) { return api.CHARS[e.char].name; }).join("·") + " / 킬 " + r.kills + ", 궁극기 " + r.ults + "번" + (kinds.length ? " / " + kinds.map(function (k) { return k + " " + r.issues[k].n + "회 (" + r.issues[k].first + ")"; }).join(", ") : ""));
    });
  }
}

class AresTests {
  static GROUP = "아레스";
  static AUTO = "자동 난전";
  static ROSTER_GROUP = "새 캐릭터 공개";
  static AX = 400;
  constructor(api, kit) { this.api = api; this.kit = kit; this.y = kit.OPEN_Y.testfield; }
  get C() { return this.api.AresType.STATS; }
  get U() { return this.api.AresType.ULT; }
  get R() { return this.api.BODY_R; }
  get combo() { return this.api.ARES_COMBO; }
  foe(id, dx, dy, char) { return { id: id, team: "red", char: char || "warrior", x: AresTests.AX + dx, y: this.y + (dy || 0) }; }
  polar(id, dist, ang) { return this.foe(id, Math.cos(ang) * dist, Math.sin(ang) * dist); }
  mate(id, dx, dy, char) { return { id: id, team: "blue", char: char || "warrior", x: AresTests.AX + dx, y: this.y + (dy || 0) }; }
  scene(list, map) { return this.kit.world(map || "testfield", [{ id: "ar", team: "blue", char: "ares", x: AresTests.AX, y: this.y, angle: 0 }].concat(list || [])); }
  lost(E) { return E.maxHp - E.hp; }
  stunned(E, W) { return E.stunUntil > W.t(); }
  setStep(W, step) { var ar = W.ent("ar"); ar.aresNext = step; ar.aresLastAt = step === 1 ? 0 : W.t(); return ar; }
  swing(W, ang, reach, moveAng) { var ar = W.ent("ar"); ar.cdUntil = 0; this.api.fireBasic(ar, ang, reach, moveAng); W.step(this.C.windMs + 100); return ar; }
  strikes(W) { return W.log.filter(function (p) { return p.path === "meleeHits" && p.v.aresStep; }).map(function (p) { return p.v; }); }
  near(a, b, eps) { return Math.abs(a - b) <= (eps || 1); }
  verdict(done, bad, okText) { done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : okText); }
  register() {
    this.registerRoster();
    this.registerCombo();
    this.registerDirections();
    this.registerWindup();
    this.registerShapes();
    this.registerAirborne();
    this.registerGuards();
    this.registerLife();
    this.registerMarch();
    this.registerBot();
    this.registerAuto();
  }
  registerRoster() {
    var self = this, api = this.api;
    this.kit.run(AresTests.ROSTER_GROUP, "아레스는 어느 반에서든 캐릭터 목록·능력치·뽑기에 나오는가", function (done) {
      var bad = [];
      if (!api.CHARS.ares) bad.push("능력치 표에 없음");
      if (api.CHAR_LIST.indexOf("ares") < 0) bad.push("캐릭터 목록에 없음");
      if (api.CHAR_TYPES.availableIds().indexOf("ares") < 0) bad.push("뽑을 수 있는 목록에 없음");
      self.verdict(done, bad, "아레스가 목록·능력치·뽑기에 있음");
    });
  }
  registerCombo() {
    var self = this, api = this.api, run = this.kit.run, G = AresTests.GROUP, C = this.C;
    run(G, "기본 공격 단계가 1 → 2 → 3 → 1 로 돌고, 마지막 공격 뒤 " + C.comboMs / 1000 + "초가 지나면 1단으로, 죽으면 1단으로 돌아가는가", function (done) {
      var bad = [], W = self.scene([]), ar = W.ent("ar"), seen = [];
      for (var i = 0; i < 4; i++) { seen.push(self.combo.nextStep(ar, W.t())); self.swing(W, 0); W.step(C.cd); }
      if (seen.join("") !== "1231") bad.push("순서 " + seen.join("→"));
      self.swing(W, 0);
      W.step(C.comboMs - C.windMs - 100 - 100);
      if (self.combo.nextStep(ar, W.t()) !== 3) bad.push("제한 시간 직전 단계 " + self.combo.nextStep(ar, W.t()));
      W.step(200);
      if (self.combo.nextStep(ar, W.t()) !== 1) bad.push("제한 시간 뒤 단계 " + self.combo.nextStep(ar, W.t()));
      var W2 = self.scene([]), a2 = W2.ent("ar");
      self.swing(W2, 0); a2.hp = 1; api.damage(a2, 10, "x", false, null); W2.step(50);
      if (self.combo.nextStep(a2, W2.t()) !== 1 || a2.aresLastAt) bad.push("죽은 뒤 단계 " + self.combo.nextStep(a2, W2.t()));
      self.verdict(done, bad, "1→2→3→1, 제한 직전 유지·직후 1단, 죽으면 1단");
    });
  }
  registerDirections() {
    var self = this, run = this.kit.run, G = AresTests.GROUP, C = this.C;
    run(G, "1단: 멈춤 수동은 조준 방향 돌진·조준 방향 찍기, 이동 중 수동은 이동 방향 돌진·조준 방향 찍기", function (done) {
      var bad = [], W = self.scene([]), ar = W.ent("ar"), y0 = ar.y;
      self.swing(W, 0, 100, null);
      var s = self.strikes(W)[0];
      if (!self.near(ar.x, AresTests.AX + C.dashDist, 2) || !self.near(ar.y, y0, 2)) bad.push("멈춤 착지 " + Math.round(ar.x - AresTests.AX) + "," + Math.round(ar.y - y0));
      if (!s || !self.near(s.angle, 0, 0.01)) bad.push("멈춤 찍기 방향 " + (s && s.angle));
      var W2 = self.scene([]), a2 = W2.ent("ar");
      self.swing(W2, 0, 100, -Math.PI / 2);
      var s2 = self.strikes(W2)[0];
      if (!self.near(a2.x, AresTests.AX, 2) || !self.near(a2.y, y0 - C.dashDist, 2)) bad.push("이동 중 착지 " + Math.round(a2.x - AresTests.AX) + "," + Math.round(a2.y - y0));
      if (!s2 || !self.near(s2.angle, 0, 0.01)) bad.push("이동 중 찍기 방향 " + (s2 && s2.angle));
      self.verdict(done, bad, "멈춤: 오른쪽 " + C.dashDist + " 돌진 후 오른쪽 찍기 / 이동(위): 위로 " + C.dashDist + " 돌진 후 오른쪽 찍기");
    });
    run(G, "1단 탭: 이동 중이면 이동 방향으로 돌진하고 착지 순간 가장 가까운 적 쪽으로 다시 겨누는가", function (done) {
      var bad = [], W = self.scene([self.foe("f", 150, -300)]), ar = W.ent("ar"), f = W.ent("f");
      f.cdUntil = Infinity;
      self.swing(W, 0, undefined, -Math.PI / 2);
      var s = self.strikes(W)[0], want = Math.atan2(f.y - ar.y, f.x - ar.x);
      if (!self.near(self.y - ar.y, C.dashDist, 2)) bad.push("착지 " + Math.round(ar.y - self.y));
      if (!s || !self.near(s.angle, want, 0.05)) bad.push("찍기 방향 " + (s && s.angle) + " (기대 " + want.toFixed(2) + ")");
      self.verdict(done, bad, "위로 돌진 → 착지 자리에서 적 쪽(" + want.toFixed(2) + ")으로 찍기");
    });
    run(G, "2단은 1단처럼 돌진(이동 중이면 이동 방향), 3단은 수동·탭 모두 조준 방향(탭은 적 쪽, 적이 없으면 이동 방향, 멈춤이면 바라보는 방향)으로 돌진하는가", function (done) {
      var bad = [], W = self.scene([]), ar = self.setStep(W, 2), x0 = ar.x, y0 = ar.y;
      self.swing(W, 0, 100, -Math.PI / 2);
      if (!self.near(ar.x, x0, 2) || !self.near(y0 - ar.y, C.dashDist, 2)) bad.push("2단 이동 중 착지 " + Math.round(ar.x - x0) + "," + Math.round(ar.y - y0));
      var W2 = self.scene([]), a2 = self.setStep(W2, 2);
      self.swing(W2, 0, 100, null);
      if (!self.near(a2.x - AresTests.AX, C.dashDist, 2)) bad.push("2단 멈춤 착지 " + Math.round(a2.x - AresTests.AX));
      var W3 = self.scene([self.foe("f", -300, 0)]), a3 = self.setStep(W3, 3);
      W3.ent("f").cdUntil = Infinity;
      self.swing(W3, 0, undefined, -Math.PI / 2);
      if (!self.near(a3.x, AresTests.AX - C.dashDist, 2)) bad.push("3단 탭(적 왼쪽, 위로 이동) 착지 x " + Math.round(a3.x - AresTests.AX));
      var W4 = self.scene([]), a4 = self.setStep(W4, 3);
      self.swing(W4, 0, undefined, -Math.PI / 2);
      if (!self.near(self.y - a4.y, C.dashDist, 2)) bad.push("3단 탭(적 없음, 위로 이동) 착지 y " + Math.round(a4.y - self.y));
      var W5 = self.scene([]), a5 = self.setStep(W5, 3);
      self.swing(W5, Math.PI, undefined, null);
      if (!self.near(a5.x, AresTests.AX - C.dashDist, 2)) bad.push("3단 탭(적 없음, 멈춤, 왼쪽 바라봄) 착지 x " + Math.round(a5.x - AresTests.AX));
      var W6 = self.scene([]), a6 = self.setStep(W6, 3);
      self.swing(W6, 0, 100, -Math.PI / 2);
      if (!self.near(a6.x, AresTests.AX + C.dashDist, 2) || !self.near(a6.y, self.y, 2)) bad.push("3단 수동(이동 중) 착지 " + Math.round(a6.x - AresTests.AX) + "," + Math.round(a6.y - self.y));
      self.verdict(done, bad, "2단 돌진(이동·조준 방향), 3단: 탭 적 쪽 · 적 없으면 이동 방향 · 멈춤이면 바라보는 방향 · 수동은 조준 방향");
    });
    run(G, "돌진: 벽 앞에서는 짧아지고, 돌진 중 기절하면 그 자리에서 멈추고 찍기가 나가지 않는가", function (done) {
      var bad = [], q = null, map = null, api = self.api;
      api.MAP_IDS.some(function (m) { api.loadMapData(m); q = self.kit.singleRowWall(); map = m; return !!q; });
      if (!q) { done("fail", "한 줄짜리 벽을 찾지 못함"); return; }
      var below = q.y + q.h / 2 + self.R + 40, W = self.kit.world(map, [{ id: "ar", team: "blue", char: "ares", x: q.x, y: below }]), ar = W.ent("ar");
      self.swing(W, -Math.PI / 2, 100, null);
      if (!(below - ar.y < C.dashDist - 5)) bad.push("벽 앞 돌진 " + Math.round(below - ar.y));
      var W2 = self.scene([self.foe("f", 200)]), a2 = W2.ent("ar");
      a2.cdUntil = 0; self.api.fireBasic(a2, 0, 100, null); W2.step(self.kit.FRAME);
      a2.stunUntil = W2.t() + 500; W2.step(C.windMs + 100);
      if (self.strikes(W2).length) bad.push("기절했는데 찍기 나감");
      if (a2.aresWind) bad.push("예고가 남아 있음");
      if (a2.x - AresTests.AX > C.dashDist * 0.5) bad.push("기절 뒤에도 끝까지 감 " + Math.round(a2.x - AresTests.AX));
      self.verdict(done, bad, map + " 벽 앞 돌진 " + Math.round(below - ar.y) + ", 기절하면 " + Math.round(a2.x - AresTests.AX) + "에서 멈추고 찍기 없음");
    });
  }
  registerWindup() {
    var self = this, api = this.api, run = this.kit.run, G = AresTests.GROUP, C = this.C;
    run(G, "예고: 누르면 예고 효과(단계·방향·돌진)를 한 번 보내고 " + C.windMs + "ms 동안은 안 맞다가 그 뒤에 맞으며, 예고 중에는 걷지 못하는가", function (done) {
      var bad = [], W = self.scene([self.foe("f", 150)]), ar = self.setStep(W, 2), f = W.ent("f");
      ar.cdUntil = 0; api.fireBasic(ar, 0, 100, null);
      var fx = W.log.filter(function (p) { return p.path === "effects" && p.v.type === "aresWind"; }).map(function (p) { return p.v; });
      if (fx.length !== 1) bad.push("예고 효과 " + fx.length + "개");
      else if (fx[0].step !== 2 || fx[0].angle !== 0 || fx[0].windMs !== C.windMs || fx[0].dashAng !== 0 || fx[0].len !== C.dashDist) bad.push("예고 효과 내용 " + JSON.stringify(fx[0]));
      W.step(C.windMs - 50);
      if (self.lost(f)) bad.push("예고 중 피해 " + self.lost(f));
      if (!ar.type.isRooted(ar, W.t()) || !ar.type.cannotAttack(ar, W.t())) bad.push("예고 중 걷기·공격이 막히지 않음");
      f.x = ar.x + 100; f.y = ar.y;
      W.step(100);
      if (ar.type.isRooted(ar, W.t())) bad.push("타격 뒤에도 묶임");
      if (self.lost(f) !== C.dmg) bad.push("예고 뒤 피해 " + self.lost(f));
      var W1 = self.scene([]), a1 = W1.ent("ar");
      a1.cdUntil = 0; api.fireBasic(a1, 0, 100, Math.PI / 2 * -1);
      var e1 = W1.log.filter(function (p) { return p.path === "effects" && p.v.type === "aresWind"; })[0];
      if (!e1 || e1.v.step !== 1 || Math.abs(e1.v.dashAng + Math.PI / 2) > 0.01 || e1.v.len !== C.dashDist) bad.push("1단 예고 효과 " + JSON.stringify(e1 && e1.v));
      W1.step(C.dashMs + 50);
      if (!(Math.abs(self.y - a1.y - C.dashDist) < 2)) bad.push("돌진이 예고 안에 안 끝남 " + Math.round(self.y - a1.y));
      if (self.strikes(W1).length) bad.push("돌진 끝나자마자 찍음");
      self.verdict(done, bad, "예고 효과 1개, " + (C.windMs - 50) + "ms 피해 0·제자리, 그 뒤 " + C.dmg + ", 1단은 " + C.dashMs + "ms 안에 돌진 끝나고 예고가 끝날 때 찍음");
    });
  }
  registerShapes() {
    var self = this, run = this.kit.run, G = AresTests.GROUP, C = this.C;
    run(G, "1단: 착지 자리에서 길이 " + C.range + " 띠(몸 가장자리 기준) 안은 " + C.dmg + " 피해, 밖은 0", function (done) {
      var R = self.R, bad = [], reach = C.dashDist + C.range + R;
      var W = self.scene([self.foe("in", reach - 1, -45), self.foe("out", reach + 1, 45), self.foe("side", C.dashDist + 100, C.lineWidth / 2 + R + 1)]), inF = W.ent("in"), out = W.ent("out");
      self.swing(W, 0, 100, null);
      if (self.lost(inF) !== C.dmg) bad.push("끝 안쪽 피해 " + self.lost(inF));
      if (self.lost(out)) bad.push("끝 바깥 피해 " + self.lost(out));
      if (self.lost(W.ent("side"))) bad.push("옆 바깥 피해 " + self.lost(W.ent("side")));
      self.verdict(done, bad, "띠 끝 안 " + C.dmg + ", 끝 밖·옆 밖 0");
    });
    run(G, "2단: " + C.dashDist + " 돌진 뒤 착지 자리에서 반경 " + C.range + "·" + Math.round(C.fanArc * 180 / Math.PI) + "° 부채꼴 안은 맞고 반경 밖·뒤쪽은 안 맞는가", function (done) {
      var R = self.R, L = C.dashDist, bad = [], W = self.scene([self.foe("in", L + C.range + R - 1), self.foe("out", L - (C.range + R - 1) + 40, 0), self.foe("far", L, C.range + R + 1)]);
      self.setStep(W, 2); self.swing(W, 0, 100, null);
      if (self.lost(W.ent("in")) !== C.dmg) bad.push("앞 끝 피해 " + self.lost(W.ent("in")));
      if (self.lost(W.ent("out"))) bad.push("뒤 피해 " + self.lost(W.ent("out")));
      if (self.lost(W.ent("far"))) bad.push("옆 반경 밖 피해 " + self.lost(W.ent("far")));
      self.verdict(done, bad, "착지 자리 앞 " + (C.range + R - 1) + " 맞음, 뒤·옆 반경 밖 0");
    });
    run(G, "3단: 착지 자리 중심 반경 " + C.range + "(몸 가장자리 기준) 원 안은 모두 맞고(안쪽 에어본 구역 " + C.dmg + ", 나머지 " + C.outDmg + ") 밖은 0", function (done) {
      var R = self.R, land = C.dashDist, bad = [], W = self.scene([self.foe("a", land - (C.range + R - 1)), self.foe("b", land, C.range + R - 1), self.foe("in", land + C.airEdge - 30, 0), self.foe("out", land + C.range + R + 1)]);
      self.setStep(W, 3); self.swing(W, 0, 100, null);
      ["a", "b"].forEach(function (id) { if (self.lost(W.ent(id)) !== C.outDmg) bad.push(id + " 피해 " + self.lost(W.ent(id))); });
      if (self.lost(W.ent("in")) !== C.dmg) bad.push("안쪽 피해 " + self.lost(W.ent("in")));
      if (self.lost(W.ent("out"))) bad.push("밖 피해 " + self.lost(W.ent("out")));
      self.verdict(done, bad, "원 안 뒤·옆 " + C.outDmg + ", 안쪽 " + C.dmg + ", 밖 0");
    });
  }
  registerAirborne() {
    var self = this, api = this.api, run = this.kit.run, G = AresTests.GROUP, C = this.C;
    function airAt(step, place) {
      var W = self.scene(place), ar = self.setStep(W, step), got = {};
      self.swing(W, 0, 100, null);
      place.forEach(function (p) { var E = W.ent(p.id); got[p.id] = { dmg: self.lost(E), air: self.stunned(E, W) }; });
      return got;
    }
    run(G, "에어본 구역 경계: 1단 앞 " + (C.airEdge - 1) + "/" + (C.airEdge + 1) + ", 2단 바깥 " + (C.airEdge - 1) + "/" + (C.airEdge + 1) + ", 3단 안쪽 " + (C.airEdge - 1) + "/" + (C.airEdge + 1) + " — 구역 안 " + C.dmg + "·에어본, 구역 밖은 " + C.outDmg + " 피해만", function (done) {
      var bad = [], land = C.dashDist;
      var one = airAt(1, [self.foe("n", land + C.airEdge - 1), self.foe("f", land + C.airEdge + 1, 60)]);
      if (one.n.dmg !== C.outDmg || one.n.air) bad.push("1단 99: " + JSON.stringify(one.n));
      if (one.f.dmg !== C.dmg || !one.f.air) bad.push("1단 101: " + JSON.stringify(one.f));
      var two = airAt(2, [self.foe("n", land + Math.cos(-0.5) * (C.airEdge - 1), Math.sin(-0.5) * (C.airEdge - 1)), self.foe("f", land + Math.cos(0.5) * (C.airEdge + 1), Math.sin(0.5) * (C.airEdge + 1))]);
      if (two.n.dmg !== C.outDmg || two.n.air) bad.push("2단 99: " + JSON.stringify(two.n));
      if (two.f.dmg !== C.dmg || !two.f.air) bad.push("2단 101: " + JSON.stringify(two.f));
      var three = airAt(3, [self.foe("n", land + C.airEdge - 1), self.foe("f", land, C.airEdge + 1)]);
      if (three.n.dmg !== C.dmg || !three.n.air) bad.push("3단 99: " + JSON.stringify(three.n));
      if (three.f.dmg !== C.outDmg || three.f.air) bad.push("3단 101: " + JSON.stringify(three.f));
      self.verdict(done, bad, "1단 99 피해만·101 에어본, 2단 99 피해만·101 에어본, 3단 99 에어본·101 피해만");
    });
    run(G, "에어본은 " + C.airMs / 1000 + "초 기절이라 칼날 폭풍이 끊기고 군중 제어 기여로 세며, 연속으로 맞혀도 매번 뜨는가(보호 시간 없음)", function (done) {
      var bad = [], W = self.scene([self.foe("f", C.dashDist + C.airEdge + 50, 0, "dancer")]), ar = self.setStep(W, 2), f = W.ent("f"), t0;
      f.gauge = api.GAUGE_MAX; api.useUlt(f, Math.PI); W.step(50);
      var storming = f.isBladeStorming(W.t());
      t0 = W.t(); self.swing(W, 0, 100, null);
      if (!self.stunned(f, W)) bad.push("첫 에어본 없음");
      if (storming && f.isBladeStorming(W.t())) bad.push("칼날 폭풍이 안 끊김");
      if (!(ar.stunDealt > 0)) bad.push("군중 제어 기여 " + ar.stunDealt);
      W.step(C.airMs + 100);
      if (self.stunned(f, W)) bad.push("기절이 " + C.airMs + "ms 보다 김");
      self.setStep(W, 2); f.x = ar.x + C.dashDist + C.airEdge + 50; f.y = ar.y;
      self.swing(W, 0, 100, null);
      if (!self.stunned(f, W)) bad.push("두 번째 에어본 없음");
      self.verdict(done, bad, "기절 " + C.airMs + "ms, 칼날 폭풍 끊김, 기여 " + (ar.stunDealt || 0).toFixed(2) + "초, 연속 두 번 모두 뜸");
    });
  }
  registerGuards() {
    var self = this, api = this.api, run = this.kit.run, G = AresTests.GROUP, C = this.C;
    run(G, "방패병은 본인만 막고(피해·에어본·회복 0) 방패 뒤 적은 맞으며, 은신 적·부활 보호 중인 적은 안 맞고, 해골 병사는 맞고 뜨는가", function (done) {
      var bad = [], W = self.scene([self.foe("sh", 160, 0, "shielder"), self.foe("al", 250, 0), self.foe("hid", 220, 60, "rogue"), self.foe("pr", 200, -70), { id: "nc", team: "red", char: "necro", x: AresTests.AX, y: self.y + 700, gauge: api.GAUGE_MAX }]);
      var ar = W.ent("ar"), sh = W.ent("sh"), hid = W.ent("hid"), pr = W.ent("pr"), nc = W.ent("nc");
      api.useUlt(nc, -Math.PI / 2); W.step(api.ULT.smRiseMs + 50);
      if (!nc.minions || !nc.minions.length) { done("fail", "해골 병사가 나오지 않음"); return; }
      var M = nc.minions[0]; nc.minions.forEach(function (m, i) { m.x = i ? AresTests.AX + 700 + i * 40 : AresTests.AX + 60; m.y = i ? self.y + 500 : self.y + 110; m.cdUntil = Infinity; });
      var hp0 = M.hp;
      sh.gauge = api.GAUGE_MAX; api.useUlt(sh, Math.PI); sh.gauge = 0; sh.cdUntil = Infinity;
      W.step(400); ar.shove = null; ar.stunUntil = 0; ar.x = AresTests.AX; ar.y = self.y; sh.x = AresTests.AX + 160; sh.y = self.y; M.x = AresTests.AX + 40; M.y = self.y + 50; M.cdUntil = Infinity; hp0 = M.hp;
      hid.stealthUntil = W.t() + api.ULT.asDur; pr.protectUntil = W.t() + 5000;
      ar.hp = 100; var heal0 = ar.heal || 0;
      self.setStep(W, 2); ar.cdUntil = 0; api.fireBasic(ar, 0, 100, null);
      W.step(C.windMs - 40); M.x = AresTests.AX + 220; M.y = self.y + 50;
      W.step(140);
      var heal1 = ar.heal || 0;
      if (self.lost(sh)) bad.push("방패병 피해 " + self.lost(sh));
      if (self.stunned(sh, W)) bad.push("방패병 에어본");
      if (self.lost(W.ent("al")) !== C.dmg) bad.push("방패 뒤 적 피해 " + self.lost(W.ent("al")));
      if (self.lost(hid)) bad.push("은신 적 피해 " + self.lost(hid));
      if (self.lost(pr)) bad.push("보호 중 적 피해 " + self.lost(pr));
      if (hp0 - M.hp !== Math.min(hp0, C.dmg)) bad.push("해골 피해 " + (hp0 - M.hp));
      self.verdict(done, bad, "방패병 0·뒤 적 " + C.dmg + "·은신 0·보호 0·해골 " + C.dmg + " (회복 +" + (heal1 - heal0) + ")");
    });
    run(G, "게이지는 한 번 휘두를 때 여럿을 맞혀도 한 번만 오르고, 속박 중에는 세 단계 모두(모두 돌진) 못 쓰는가", function (done) {
      var bad = [], W1 = self.scene([self.foe("a", 150)]), one = self.setStep(W1, 2);
      one.gauge = 0; self.swing(W1, 0, 100, null);
      var W = self.scene([self.foe("a", 150), self.foe("b", 150, 60), self.foe("c", 150, -60)]), ar = self.setStep(W, 2);
      ar.gauge = 0; self.swing(W, 0, 100, null);
      if (ar.gauge !== one.gauge || !one.gauge) bad.push("게이지 여럿 " + ar.gauge + " / 하나 " + one.gauge);
      var W2 = self.scene([]), a2 = W2.ent("ar");
      a2.snareUntil = W2.t() + 3000;
      [1, 2, 3].forEach(function (step) { self.setStep(W2, step); var n0 = self.strikes(W2).length; self.swing(W2, 0, 100, null); var fired = self.strikes(W2).length > n0; if (fired) bad.push(step + "단 속박 중 나감"); });
      self.verdict(done, bad, "게이지 +" + ar.gauge + "(여럿·하나 같음), 속박 중에는 세 단계 모두 안 나감(모두 돌진)");
    });
  }
  registerLife() {
    var self = this, api = this.api, run = this.kit.run, G = AresTests.GROUP, C = this.C;
    run(G, "패시브: 실제로 깎인 피해의 " + C.lifeRate * 100 + "%(" + C.dmg + " → " + Math.round(C.dmg * C.lifeRate) + ")만큼 회복, 체력이 가득이면 0, 회복 감소를 따르는가", function (done) {
      var bad = [], W = self.scene([self.foe("f", 250)]), ar = self.setStep(W, 2);
      ar.hp = 100; var heal0 = ar.heal || 0;
      self.swing(W, 0, 100, null);
      if (ar.hp - 100 !== Math.round(C.dmg * C.lifeRate)) bad.push("회복 " + (ar.hp - 100));
      if ((ar.heal || 0) - heal0 !== Math.round(C.dmg * C.lifeRate)) bad.push("회복 집계 " + ((ar.heal || 0) - heal0));
      var W2 = self.scene([self.foe("f", 250)]), full = self.setStep(W2, 2), h2 = full.heal || 0;
      self.swing(W2, 0, 100, null);
      if ((full.heal || 0) !== h2 || full.hp !== full.maxHp) bad.push("가득일 때 회복 " + ((full.heal || 0) - h2));
      var W3 = self.scene([self.foe("f", 250)]), cut = self.setStep(W3, 2), f3 = W3.ent("f");
      f3.hp = 10; cut.hp = 100; self.swing(W3, 0, 100, null);
      if (cut.hp - 100 !== Math.round(10 * C.lifeRate)) bad.push("체력 10 적 처치 회복 " + (cut.hp - 100) + " (깎인 10 기준 " + Math.round(10 * C.lifeRate) + ")");
      self.verdict(done, bad, C.dmg + " 적중 → +" + Math.round(C.dmg * C.lifeRate) + ", 가득이면 0, 체력 10 남은 적 → +" + Math.round(10 * C.lifeRate));
    });
  }
  registerMarch() {
    var self = this, api = this.api, run = this.kit.run, G = AresTests.GROUP, C = this.C, U = this.U;
    run(G, "진군: " + U.arDur / 1000 + "초 동안 이동 속도 +" + "50·피해 " + Math.round(C.dmg * U.arDmgMul) + "·회복 " + U.arLifeRate * 100 + "%, 끝나면 되돌아오고 지속 중 게이지가 잠기며 기절해도 유지되는가", function (done) {
      var bad = [], W = self.scene([self.foe("f", 250)]), ar = W.ent("ar"), base = ar.speed(), f = W.ent("f");
      ar.gauge = api.GAUGE_MAX; api.useUlt(ar, 0); W.step(50);
      var fast = ar.speed();
      if (!(fast > base)) bad.push("이동 속도 " + base + " → " + fast);
      ar.stunUntil = W.t() + 300; W.step(400);
      if (!ar.type.marching(ar, W.t())) bad.push("기절 뒤 진군 끝남");
      self.setStep(W, 2); ar.hp = 100; ar.gauge = 0;
      self.swing(W, 0, 100, null);
      var want = Math.round(C.dmg * U.arDmgMul);
      if (self.lost(f) !== want) bad.push("피해 " + self.lost(f));
      if (ar.hp - 100 !== Math.round(want * U.arLifeRate)) bad.push("회복 " + (ar.hp - 100) + " (기대 " + Math.round(want * U.arLifeRate) + ")");
      if (ar.gauge) bad.push("지속 중 게이지 " + ar.gauge);
      W.step(U.arDur);
      if (ar.speed() !== base) bad.push("끝난 뒤 속도 " + ar.speed());
      f.hp = f.maxHp; self.setStep(W, 2); ar.hp = 100; f.x = ar.x + 250; f.y = ar.y;
      self.swing(W, 0, 100, null);
      if (self.lost(f) !== C.dmg) bad.push("끝난 뒤 피해 " + self.lost(f));
      if (ar.hp - 100 !== Math.round(C.dmg * C.lifeRate)) bad.push("끝난 뒤 회복 " + (ar.hp - 100));
      self.verdict(done, bad, "속도 " + Math.round(base) + " → " + Math.round(fast) + ", 피해 " + want + "·회복 +" + Math.round(want * U.arLifeRate) + ", 끝나면 " + C.dmg + "·+" + Math.round(C.dmg * C.lifeRate));
    });
  }
  registerBot() {
    var self = this, api = this.api, run = this.kit.run, G = AresTests.GROUP, C = this.C;
    run(G, "AI: 단계별 에어본 구역 거리에서 치고(3단 260 은 기다림), 이어 치기 시간이 1초 안쪽이면 구역 밖이어도 치는가", function (done) {
      var bad = [], bot = api.ARES_BOT;
      function planAt(step, dx, left) { var W = self.scene([self.foe("f", dx)]), ar = self.setStep(W, step); if (left != null) ar.aresLastAt = W.t() - (C.comboMs - left); ar.bot.aresWaitFrom = 0; return bot.plan(ar, W.ent("f"), W.t()); }
      if (!planAt(2, 200)) bad.push("2단 200 안 침");
      if (planAt(3, 260)) bad.push("3단 260(착지 뒤 160, 구역 밖) 바로 침");
      if (!planAt(3, 260, 500)) bad.push("3단 260 시간 끝나 가는데 안 침");
      if (!planAt(3, 160)) bad.push("3단 160 안 침");
      if (!planAt(1, 250)) bad.push("1단 250 안 침");
      self.verdict(done, bad, "2단 200 침, 3단 260 기다림·시간 0.5초 남으면 침, 3단 160 침, 1단 250 침");
    });
    run(G, "AI 진군: 게이지가 차고 체력 60% 이하에 300 안에 적이 있으면 쓰고, 체력이 많으면 아끼는가", function (done) {
      var bad = [], W = self.scene([self.foe("f", 200)]), ar = W.ent("ar"), f = W.ent("f");
      ar.gauge = api.GAUGE_MAX; ar.hp = ar.maxHp;
      if (api.ARES_BOT.wantsMarch(ar, f, W.t())) bad.push("체력 가득인데 씀");
      ar.hp = ar.maxHp * 0.5;
      if (!api.ARES_BOT.wantsMarch(ar, f, W.t())) bad.push("체력 50% 인데 안 씀");
      f.x = AresTests.AX + 500; f.hp = f.maxHp * 0.3; ar.hp = ar.maxHp;
      if (!api.ARES_BOT.wantsMarch(ar, f, W.t())) bad.push("약한 적이 멀리 도망가는데 안 씀");
      self.verdict(done, bad, "가득 아낌·50% 씀·약한 적 추격 때 씀");
    });
  }
  registerAuto() {
    var self = this, api = this.api;
    this.kit.run(AresTests.AUTO, "AI 6명 60초 난전 — 강 맵 + 아레스 고정 (시드 3034)", function (done) {
      var r = self.kit.autoMelee("river", 60, 3034, "ares"), kinds = Object.keys(r.issues);
      var roster = r.list.map(function (e) { return api.CHARS[e.char].name; }).join("·");
      done(kinds.length ? "fail" : "pass", "출전: " + roster + " / 킬 " + r.kills + ", 궁극기 " + r.ults + "번" +
        (kinds.length ? " / 규칙 위반: " + kinds.map(function (k) { return k + " " + r.issues[k].n + "번 (처음: " + r.issues[k].first + ")"; }).join("; ") : " / 규칙 위반 없음"));
    });
  }
}

class VictorTests {
  static GROUP = "빅터";
  static ROSTER_GROUP = "새 캐릭터 공개";
  static AUTO = "자동 난전";
  static VX = 400;
  static STORM_WORDS = /BoltFx|StormEffects|stormView|StormbowType|stormbow|overcharge|ocRate|k: "bolt"/;
  constructor(api, kit) { this.api = api; this.kit = kit; this.y = kit.OPEN_Y.testfield; }
  get C() { return this.api.CHARS.victor; }
  get U() { return this.api.VictorType.ULT; }
  get R() { return this.api.BODY_R; }
  get type() { return this.api.CHAR_TYPES.of("victor"); }
  foe(id, dx, dy, char) { return { id: id, team: "red", char: char || "warrior", x: VictorTests.VX + dx, y: this.y + (dy || 0) }; }
  mate(id, dx, dy, char) { return { id: id, team: "blue", char: char || "warrior", x: VictorTests.VX + dx, y: this.y + (dy || 0) }; }
  scene(list, map) { return this.kit.world(map || "testfield", [{ id: "vi", team: "blue", char: "victor", x: VictorTests.VX, y: this.y, angle: 0 }].concat(list || [])); }
  lost(E) { return E.maxHp - E.hp; }
  attack(W, ang) { var vi = W.ent("vi"); vi.cdUntil = 0; this.api.fireBasic(vi, ang || 0, 0); }
  awakenFully(W, foeIds) { var vi = this.awaken(W); W.step(this.U.vtBoltMs + this.U.vtRiseMs + 50); (foeIds || []).forEach(function (id) { W.ent(id).hp = W.ent(id).maxHp; }); return vi; }
  wallSpot() { var self = this, api = this.api, q = null, map = null, R = this.R;
    api.MAP_IDS.some(function (m) { api.loadMapData(m); q = self.kit.singleRowWall(); map = m; return !!q; });
    return q ? { map: map, x: q.x, below: q.y + q.h / 2 + R + 2, above: q.y - q.h / 2 - R - 2 } : null;
  }
  wallScene(spot) { return this.kit.world(spot.map, [{ id: "vi", team: "blue", char: "victor", x: spot.x, y: spot.below }, { id: "f", team: "red", char: "warrior", x: spot.x, y: spot.above }]); }
  strikes(W) { return W.log.filter(function (p) { return p.path === "meleeHits" && p.v.owner === "vi"; }).map(function (p) { return p.v; }); }
  awaken(W) { var vi = W.ent("vi"); vi.gauge = this.api.GAUGE_MAX; this.api.useUlt(vi, 0); return vi; }
  noRegen(W) { return function () { W.ent("vi").victorRegenNext = Infinity; }; }
  boltEffects(W) { return W.log.filter(function (p) { return p.path === "effects" && p.v.type === "victorAwake"; }); }
  verdict(done, bad, okText) { done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : okText); }
  register() {
    this.registerRoster();
    this.registerCode();
    this.registerSwing();
    this.registerSlam();
    this.registerHeal();
    this.registerBolt();
    this.registerForm();
    this.registerBot();
  }
  registerRoster() {
    var self = this, api = this.api;
    this.kit.run(VictorTests.ROSTER_GROUP, "빅터는 어느 반에서든 캐릭터 목록·능력치·뽑기에 나오는가", function (done) {
      var bad = [];
      if (!api.CHARS.victor) bad.push("능력치 표에 없음");
      if (api.CHAR_LIST.indexOf("victor") < 0) bad.push("캐릭터 목록에 없음");
      if (api.CHAR_TYPES.availableIds().indexOf("victor") < 0) bad.push("뽑을 수 있는 목록에 없음");
      self.verdict(done, bad, "빅터가 목록·능력치·뽑기에 있음");
    });
  }
  registerCode() {
    this.kit.runAsync(VictorTests.GROUP, "빅터 코드가 뇌전사수 그림·재질·풀(번개 화살·과충전·폭풍 효과)을 참조하지 않는가", async function (done) {
      var html = await fetch(location.pathname, { cache: "no-store" }).then(function (res) { return res.text(); });
      var blocks = html.match(/\n  class (Victor\w+|GroundSlamSystem)\b[\s\S]*?(?=\n  class )/g) || [], bad = [];
      blocks.forEach(function (b) { var m = VictorTests.STORM_WORDS.exec(b); if (m) bad.push(/class (\w+)/.exec(b)[1] + " 에 " + m[0]); });
      if (blocks.length < 10) bad.push("빅터 클래스가 " + blocks.length + "개만 보임");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "빅터 클래스 " + blocks.length + "개 모두 뇌전사수 코드를 쓰지 않음");
    });
  }
  registerSwing() {
    var self = this, api = this.api, run = this.kit.run, G = VictorTests.GROUP, C = this.C;
    run(G, "평상시 공격: 앞쪽 부채꼴 " + Math.round(C.arc * 180 / Math.PI) + "도·반경 " + C.range + " 안 적만 " + C.dmg + "의 피해, 바깥·옆·뒤는 0이고 공격 간격은 " + C.cd / 1000 + "초인가", function (done) {
      var R = self.R, W = self.scene([self.foe("in", C.range + R - 1), self.foe("side", 0, 80), self.foe("back", -80)]), vi = W.ent("vi"), bad = [];
      self.attack(W); W.step(300);
      if (self.lost(W.ent("in")) !== C.dmg) bad.push("앞 피해 " + self.lost(W.ent("in")));
      if (self.lost(W.ent("side"))) bad.push("옆 피해 " + self.lost(W.ent("side")));
      if (self.lost(W.ent("back"))) bad.push("뒤 피해 " + self.lost(W.ent("back")));
      if (Math.abs(vi.cdDur - C.cd) > 1) bad.push("공격 간격 " + vi.cdDur);
      var sent = self.strikes(W).pop();
      if (!sent || sent.vslam || sent.arc !== C.arc) bad.push("부채꼴 공격이 나가지 않음");
      if (self.type.rangeRingOf(vi, W.t())) bad.push("평상시에 발밑 원이 보임");
      var W2 = self.scene([self.foe("out", C.range + R + 1)]);
      self.attack(W2); W2.step(300);
      if (self.lost(W2.ent("out"))) bad.push("사거리 바깥 피해 " + self.lost(W2.ent("out")));
      self.verdict(done, bad, "앞 " + C.dmg + ", 옆·뒤·바깥 0, 간격 " + Math.round(vi.cdDur) + "ms");
    });
    run(G, "평상시 공격: 부채꼴 안 여러 적이 모두 맞아도 게이지는 한 번만 오르고, 벽 너머는 안 맞는가", function (done) {
      var bad = [], W1 = self.scene([self.foe("a", 100)]), one = W1.ent("vi");
      self.attack(W1); W1.step(300);
      var W = self.scene([self.foe("a", 100), self.foe("b", 90, 50), self.foe("c", 90, -50)]), vi = W.ent("vi");
      self.attack(W); W.step(300);
      ["a", "b", "c"].forEach(function (id) { if (self.lost(W.ent(id)) !== C.dmg) bad.push(id + " 피해 " + self.lost(W.ent(id))); });
      if (vi.gauge !== one.gauge || !one.gauge) bad.push("게이지 여럿 " + vi.gauge + " / 하나 " + one.gauge);
      var spot = self.wallSpot();
      if (!spot) bad.push("한 줄짜리 벽을 찾지 못함");
      else {
        var Ww = self.wallScene(spot);
        self.attack(Ww, -Math.PI / 2); Ww.step(300);
        if (self.lost(Ww.ent("f"))) bad.push("벽 너머 적 피해 " + self.lost(Ww.ent("f")));
      }
      self.verdict(done, bad, "적 3명 모두 " + C.dmg + ", 게이지 +" + vi.gauge + "(한 명일 때와 같음), 벽 너머 0");
    });
    run(G, "평상시 공격: 방패병이 막으면 방패병과 뒤 아군 모두 맞지 않는가", function (done) {
      var bad = [], W = self.scene([self.foe("sh", 60, 0, "shielder"), self.foe("al", 115, 0)]), sh = W.ent("sh");
      sh.gauge = api.GAUGE_MAX; api.useUlt(sh, Math.PI); sh.gauge = 0;
      self.attack(W); W.step(300);
      if (self.lost(sh)) bad.push("방패병 피해 " + self.lost(sh));
      if (self.lost(W.ent("al"))) bad.push("방패 뒤 적 피해 " + self.lost(W.ent("al")));
      self.verdict(done, bad, "방패병 0·뒤 적 0");
    });
  }
  registerSlam() {
    var self = this, api = this.api, run = this.kit.run, G = VictorTests.GROUP, C = this.C;
    run(G, "각성 중 내려찍기: 앞·옆·뒤 적과 해골 병사가 모두 맞는가", function (done) {
      var bad = [], ids = ["a", "b", "c"];
      var W = self.scene([self.foe("a", 120), self.foe("b", -100, 60), self.foe("c", 0, -110), { id: "nc", team: "red", char: "necro", x: VictorTests.VX, y: self.y + 700, gauge: api.GAUGE_MAX }]), nc = W.ent("nc");
      self.awakenFully(W, ids);
      api.useUlt(nc, -Math.PI / 2); W.step(api.ULT.smRiseMs + 50);
      if (!nc.minions || !nc.minions.length) { done("fail", "해골 병사가 나오지 않음"); return; }
      var M = nc.minions[0], hp0;
      nc.minions.forEach(function (m, i) { m.x = i ? VictorTests.VX + 600 + i * 40 : VictorTests.VX + 90; m.y = i ? self.y + 400 : self.y + 90; m.cdUntil = Infinity; });
      hp0 = M.hp;
      self.attack(W); W.step(300);
      ids.forEach(function (id) { if (self.lost(W.ent(id)) !== C.dmg) bad.push(id + " 피해 " + self.lost(W.ent(id))); });
      if (hp0 - M.hp !== Math.min(hp0, C.dmg)) bad.push("해골 병사 피해 " + (hp0 - M.hp));
      self.verdict(done, bad, "앞·옆·뒤 적 3명과 해골 모두 " + C.dmg);
    });
    run(G, "각성 중 내려찍기: 방패병은 본인만 막고 뒤 아군은 맞으며, 벽 너머도 맞고, 은신 적은 맞지 않는가", function (done) {
      var bad = [], W = self.scene([self.foe("sh", 60, 0, "shielder"), self.foe("al", 115, 0), self.foe("hid", -100, 0, "rogue")]), sh = W.ent("sh"), hid = W.ent("hid");
      self.awakenFully(W, ["sh", "al", "hid"]);
      sh.gauge = api.GAUGE_MAX; api.useUlt(sh, Math.PI); sh.gauge = 0;
      hid.stealthUntil = W.t() + api.ULT.asDur;
      self.attack(W); W.step(300);
      if (self.lost(sh)) bad.push("방패병 피해 " + self.lost(sh));
      if (self.lost(W.ent("al")) !== C.dmg) bad.push("방패 뒤 적 피해 " + self.lost(W.ent("al")));
      if (self.lost(hid)) bad.push("은신 적 피해 " + self.lost(hid));
      var spot = self.wallSpot();
      if (!spot) bad.push("한 줄짜리 벽을 찾지 못함");
      else {
        var Ww = self.wallScene(spot);
        self.awakenFully(Ww, ["f"]);
        self.attack(Ww); Ww.step(300);
        if (self.lost(Ww.ent("f")) !== C.dmg) bad.push("벽 너머 적 피해 " + self.lost(Ww.ent("f")));
        if (api.losClear(spot.x, spot.below, spot.x, spot.above)) bad.push("시험 위치 사이에 벽이 없음");
      }
      self.verdict(done, bad, "방패병 0·뒤 적 " + C.dmg + "·은신 적 0·벽 너머 " + C.dmg);
    });
  }
  registerHeal() {
    var self = this, api = this.api, run = this.kit.run, G = VictorTests.GROUP, C = this.C, U = this.U;
    run(G, "패시브: 1초마다 최대 체력의 " + C.regenRate * 100 + "%, 10초 동안 " + C.regenRate * 1000 + "% 회복하고 체력이 가득이면 회복이 0인가", function (done) {
      var bad = [], W = self.scene([]), vi = W.ent("vi"), FRAME = self.kit.FRAME;
      vi.hp = 200; var heal0 = vi.heal || 0;
      W.step(U.vtTick * 10 + FRAME * 2);
      var want = Math.round(vi.maxHp * C.regenRate) * 10;
      if (vi.hp - 200 !== want) bad.push("10초 회복 " + (vi.hp - 200) + " (기대 " + want + ")");
      var W2 = self.scene([]), full = W2.ent("vi"), healFull = full.heal || 0;
      W2.step(U.vtTick * 5);
      if ((full.heal || 0) !== healFull || full.hp !== full.maxHp) bad.push("가득일 때 회복 " + ((full.heal || 0) - healFull));
      self.verdict(done, bad, "체력 200 → " + vi.hp + "(+" + want + "), 가득이면 0 (회복 집계 +" + ((vi.heal || 0) - heal0) + ")");
    });
    run(G, "각성 회복: 잃은 체력의 " + U.vtHealRate * 100 + "%를 " + U.vtHealTicks + "번에 나눠 회복하고, 지속 중 새 피해는 저장값을 바꾸지 않으며, 잃은 체력이 0이면 0인가", function (done) {
      var bad = [], W = self.scene([]), vi = W.ent("vi"), stopRegen = self.noRegen(W);
      vi.hp = 200; stopRegen();
      var heal0 = vi.heal || 0, want = Math.round(300 * U.vtHealRate), ticks = [];
      self.awaken(W);
      W.step(U.vtBoltMs + U.vtTick * 1.5, null, stopRegen);
      vi.hp -= 100;
      W.step(U.vtTick * U.vtHealTicks, null, function (t) { stopRegen(); ticks.push(vi.heal || 0); });
      var got = (vi.heal || 0) - heal0;
      if (got !== want) bad.push("회복 합 " + got + " (기대 " + want + ")");
      if (vi.awakeHeal !== want) bad.push("저장값 " + vi.awakeHeal);
      var steps = ticks.filter(function (v, i) { return i && v !== ticks[i - 1]; }).length + 2;
      if (steps !== U.vtHealTicks) bad.push("회복 횟수 " + steps);
      var W2 = self.scene([]), full = W2.ent("vi"), stop2 = self.noRegen(W2), h2 = full.heal || 0;
      stop2(); self.awaken(W2); W2.step(U.vtBoltMs + U.vtDur, null, stop2);
      if ((full.heal || 0) !== h2) bad.push("잃은 체력 0인데 회복 " + ((full.heal || 0) - h2));
      self.verdict(done, bad, "잃은 300 → 저장 " + want + "을 " + U.vtHealTicks + "번에 회복(중간 피해 100 무관), 잃은 체력 0 → 0");
    });
  }
  registerBolt() {
    var self = this, api = this.api, run = this.kit.run, G = VictorTests.GROUP, C = this.C, U = this.U;
    run(G, "번개 피해막: 시전 " + Math.round(U.vtBoltMs) + "ms 뒤 한 번 떨어져 반경 " + U.vtBoltR + "(몸 가장자리 기준) 안 적만 " + U.vtBoltDmg + " 피해, 아군·본인·바깥 적은 0, 스킬 피해로 세고 게이지는 그대로인가", function (done) {
      var R = self.R, FRAME = self.kit.FRAME, bad = [];
      var W = self.scene([self.foe("in", U.vtBoltR + R - 1), self.foe("out", -(U.vtBoltR + R + 1)), self.mate("m", 0, 120)]), vi = W.ent("vi"), inF = W.ent("in");
      self.awaken(W);
      var skill0 = vi.skillDmg || 0, gauge0 = vi.gauge;
      W.step(U.vtBoltMs - FRAME * 2);
      if (self.lost(inF)) bad.push(Math.round(U.vtBoltMs) + "ms 전에 피해");
      W.step(FRAME * 4);
      if (self.lost(inF) !== U.vtBoltDmg) bad.push("안쪽(" + (U.vtBoltR - 1) + ") 피해 " + self.lost(inF));
      W.step(U.vtDur);
      if (self.lost(inF) !== U.vtBoltDmg) bad.push("두 번 이상 맞음 " + self.lost(inF));
      if (self.lost(W.ent("out"))) bad.push("바깥(" + (U.vtBoltR + 1) + ") 피해 " + self.lost(W.ent("out")));
      if (self.lost(W.ent("m"))) bad.push("아군 피해 " + self.lost(W.ent("m")));
      if (vi.hp < vi.maxHp) bad.push("본인 피해");
      if (Math.round((vi.skillDmg || 0) - skill0) !== U.vtBoltDmg) bad.push("스킬 피해 집계 " + ((vi.skillDmg || 0) - skill0));
      if (vi.gauge !== gauge0) bad.push("게이지 " + gauge0 + " → " + vi.gauge);
      if (self.boltEffects(W).length !== 1) bad.push("네트워크 효과 " + self.boltEffects(W).length + "개");
      self.verdict(done, bad, "299 → " + U.vtBoltDmg + "(한 번), 301·아군·본인 0, 스킬 피해 +" + U.vtBoltDmg + ", 게이지 그대로, 효과 1개");
    });
    run(G, "번개 피해막: 방패병은 본인만 막고 뒤 적은 맞으며, 은신 적은 빠지고, 해골은 맞고, 빅터가 기절해도 떨어지는가", function (done) {
      var bad = [], W = self.scene([self.foe("sh", 200, 0, "shielder"), self.foe("al", 280, 0), self.foe("hid", -150, 0, "rogue"), { id: "nc", team: "red", char: "necro", x: VictorTests.VX, y: self.y + 800, gauge: api.GAUGE_MAX }]);
      var vi = W.ent("vi"), sh = W.ent("sh"), hid = W.ent("hid"), nc = W.ent("nc");
      api.useUlt(nc, -Math.PI / 2); W.step(api.ULT.smRiseMs + 50);
      if (!nc.minions || !nc.minions.length) { done("fail", "해골 병사가 나오지 않음"); return; }
      var M = nc.minions[0];
      nc.minions.forEach(function (m, i) { m.x = i ? VictorTests.VX + 700 + i * 40 : VictorTests.VX - 60; m.y = i ? self.y + 500 : self.y - 200; m.cdUntil = Infinity; });
      var hp0 = M.hp;
      sh.gauge = api.GAUGE_MAX; api.useUlt(sh, Math.PI); sh.gauge = 0;
      hid.stealthUntil = W.t() + api.ULT.asDur;
      self.awaken(W); vi.stunUntil = W.t() + U.vtBoltMs + 1000;
      W.step(U.vtBoltMs + 200);
      if (self.lost(sh)) bad.push("방패병 피해 " + self.lost(sh));
      if (self.lost(W.ent("al")) !== U.vtBoltDmg) bad.push("방패 뒤 적 피해 " + self.lost(W.ent("al")));
      if (self.lost(hid)) bad.push("은신 적 피해 " + self.lost(hid));
      if (hp0 - M.hp !== Math.min(hp0, U.vtBoltDmg)) bad.push("해골 피해 " + (hp0 - M.hp));
      self.verdict(done, bad, "기절 중에도 번개: 방패병 0·뒤 적 " + U.vtBoltDmg + "·은신 0·해골 " + U.vtBoltDmg);
    });
    run(G, "번개 피해막은 벽에 막히지 않는가", function (done) {
      var q = null, map = null, bad = [];
      api.MAP_IDS.some(function (m) { api.loadMapData(m); q = self.kit.singleRowWall(); map = m; return !!q; });
      if (!q) { done("fail", "한 줄짜리 벽을 찾지 못함"); return; }
      var R = self.R, below = q.y + q.h / 2 + R + 2, above = q.y - q.h / 2 - R - 2;
      var W = self.kit.world(map, [{ id: "vi", team: "blue", char: "victor", x: q.x, y: below }, { id: "f", team: "red", char: "warrior", x: q.x, y: above }]);
      self.awaken(W); W.step(U.vtBoltMs + 200);
      if (self.lost(W.ent("f")) !== U.vtBoltDmg) bad.push("벽 너머 적 피해 " + self.lost(W.ent("f")));
      self.verdict(done, bad, map + " 벽 너머 적 " + U.vtBoltDmg);
    });
  }
  registerForm() {
    var self = this, api = this.api, run = this.kit.run, G = VictorTests.GROUP, C = this.C, U = this.U;
    run(G, "각성 중 내려찍기 반경 " + C.slamRadiusAwake + "(" + (C.slamRadiusAwake - 1) + " 맞음·" + (C.slamRadiusAwake + 1) + " 안 맞음), 몸 반지름이 커지고 " + U.vtDur / 1000 + "초 뒤 반경 " + C.range + " 부채꼴 공격으로 돌아오는가", function (done) {
      var R = self.R, bad = [], W = self.scene([]), vi = W.ent("vi"), type = self.type;
      self.awaken(W); W.step(U.vtBoltMs + U.vtRiseMs + 50);
      var t = W.t(), bigR = vi.hitR;
      if (type.basicRadius(vi, t) !== C.slamRadiusAwake) bad.push("각성 중 반경 " + type.basicRadius(vi, t));
      if (!(bigR > R)) bad.push("몸 반지름 " + bigR);
      var W2 = self.scene([self.foe("in", C.slamRadiusAwake + R - 1), self.foe("out", -(C.slamRadiusAwake + R + 1))]), v2 = W2.ent("vi");
      self.awaken(W2); W2.step(U.vtBoltMs + U.vtRiseMs + 50);
      var lin = self.lost(W2.ent("in")), lout = self.lost(W2.ent("out"));
      self.attack(W2); W2.step(300);
      if (self.lost(W2.ent("in")) - lin !== C.dmg) bad.push((C.slamRadiusAwake - 1) + " 피해 " + (self.lost(W2.ent("in")) - lin));
      if (self.lost(W2.ent("out")) - lout) bad.push((C.slamRadiusAwake + 1) + " 피해 " + (self.lost(W2.ent("out")) - lout));
      W.step(U.vtDur + U.vtReturnMs);
      t = W.t();
      if (type.basicRadius(vi, t) !== C.range) bad.push("끝난 뒤 반경 " + type.basicRadius(vi, t));
      if (vi.hitR !== R) bad.push("끝난 뒤 몸 반지름 " + vi.hitR);
      var W3 = self.scene([]);
      self.awaken(W3); W3.step(U.vtBoltMs + U.vtRiseMs + U.vtDur + U.vtReturnMs + 100);
      self.attack(W3);
      var last = self.strikes(W3).pop();
      if (!last || last.vslam || last.arc !== C.arc) bad.push("끝난 뒤 공격이 부채꼴이 아님");
      self.verdict(done, bad, "각성 중 반경 " + C.slamRadiusAwake + "·몸 " + bigR + ", " + (C.slamRadiusAwake - 1) + " 맞음·" + (C.slamRadiusAwake + 1) + " 안 맞음, 끝나면 " + C.range + "·몸 " + R);
    });
    run(G, "각성 중에는 게이지가 오르지 않고, 끝난 뒤 다시 오르는가", function (done) {
      var bad = [], W = self.scene([self.foe("f", 120)]), vi = W.ent("vi"), f = W.ent("f");
      f.hp = f.maxHp = 100000;
      self.awaken(W); W.step(U.vtBoltMs + U.vtRiseMs + 50);
      vi.gauge = 0; self.attack(W); W.step(300);
      if (vi.gauge) bad.push("각성 중 게이지 " + vi.gauge);
      W.step(U.vtDur);
      self.attack(W); W.step(300);
      if (!vi.gauge) bad.push("끝난 뒤 게이지가 안 오름");
      self.verdict(done, bad, "각성 중 0, 끝난 뒤 +" + vi.gauge);
    });
    run(G, "변신 중 죽으면 변신이 끝나고(몸 반지름·회복 멈춤), 부활하면 Medium 모습으로 돌아오는가", function (done) {
      var bad = [], R = self.R, W = self.scene([self.foe("fr", 900)]), vi = W.ent("vi"), type = self.type;
      vi.hp = 200; self.awaken(W); W.step(U.vtBoltMs + U.vtRiseMs + 50);
      api.damage(vi, 9999, "fr", false, "skill", null); W.step(100);
      if (vi.alive) { done("fail", "죽지 않음"); return; }
      if (vi.hitR !== R) bad.push("죽은 뒤 몸 반지름 " + vi.hitR);
      if (vi.awakeHealLeft) bad.push("죽은 뒤 남은 회복 " + vi.awakeHealLeft);
      W.step(api.RESPAWN_MS + 100);
      if (!vi.alive) bad.push("부활하지 않음");
      if (type.usesAltModel(vi, W.t()) || type.isGrown(vi, W.t()) || vi.hitR !== R) bad.push("부활 뒤에도 변신 상태");
      self.verdict(done, bad, "죽으면 몸 " + R + "·회복 멈춤, 부활 뒤 Medium");
    });
  }
  registerBot() {
    var self = this, api = this.api, run = this.kit.run, G = VictorTests.GROUP;
    run(G, "AI: 게이지가 가득이고 체력이 절반 이하일 때만 각성(체력 51%·게이지 덜 참이면 안 씀)", function (done) {
      var bad = [], bot = api.VICTOR_BOT, W = self.scene([self.foe("f", 900)]), vi = W.ent("vi"), half = vi.maxHp * api.VictorType.STATS.botUltHpRate;
      vi.gauge = api.GAUGE_MAX; vi.hp = half;
      if (!bot.wantsAwake(vi)) bad.push("50% 에서 안 씀");
      vi.hp = Math.ceil(vi.maxHp * 0.51);
      if (bot.wantsAwake(vi)) bad.push("51% 에서 씀");
      vi.hp = half; vi.gauge = api.GAUGE_MAX - 1;
      if (bot.wantsAwake(vi)) bad.push("게이지 덜 참인데 씀");
      vi.gauge = api.GAUGE_MAX;
      if (!bot.act(vi, W.t())) bad.push("act 가 쓰지 않음");
      if (!vi.buffUntil) bad.push("act 뒤 각성 안 됨");
      self.verdict(done, bad, "50%·가득 → 씀, 51% → 안 씀, 게이지 9 → 안 씀");
    });
    run(VictorTests.AUTO, "AI 6명 60초 난전 — 강 맵 + 빅터 고정 (시드 3033)", function (done) {
      var r = self.kit.autoMelee("river", 60, 3033, "victor"), kinds = Object.keys(r.issues);
      done(kinds.length ? "fail" : "pass", "출전: " + r.list.map(function (e) { return api.CHARS[e.char].name; }).join("·") + " / 킬 " + r.kills + ", 궁극기 " + r.ults + "번" + (kinds.length ? " / " + kinds.map(function (k) { return k + " " + r.issues[k].n + "회 (" + r.issues[k].first + ")"; }).join(", ") : ""));
    });
  }
}
class JupiterTests {
  static GROUP = "유피테르";
  static ROSTER_GROUP = "새 캐릭터 공개";
  static AUTO = "자동 난전";
  static JX = 120;
  static STORM_WORDS = /BoltFx|StormEffects|stormView|StormbowType|stormbow|overcharge|ocRate|k: "bolt"/;
  static GRID_STEP = 10;
  constructor(api, kit) { this.api = api; this.kit = kit; this.y = kit.OPEN_Y.testfield; }
  get C() { return this.api.CHARS.jupiter; }
  get U() { return this.api.JupiterType.ULT; }
  get R() { return this.api.BODY_R; }
  get type() { return this.api.CHAR_TYPES.of("jupiter"); }
  get FRAME() { return this.kit.FRAME; }
  foe(id, dx, dy, char) { return { id: id, team: "red", char: char || "warrior", x: JupiterTests.JX + dx, y: this.y + (dy || 0) }; }
  mate(id, dx, dy, char) { return { id: id, team: "blue", char: char || "warrior", x: JupiterTests.JX + dx, y: this.y + (dy || 0) }; }
  scene(list, map) { return this.kit.world(map || "testfield", [{ id: "ju", team: "blue", char: "jupiter", x: JupiterTests.JX, y: this.y, angle: 0 }].concat(list || [])); }
  lost(E) { return E.maxHp - E.hp; }
  tough(E) { E.hp = E.maxHp = 100000; return E; }
  reachOf(E) { return this.U.jpBoltR + (E.hitR || this.R) * 0.5; }
  bolt(W, x, y) { var ju = W.ent("ju"); ju.cdUntil = 0; this.api.fireBasic(ju, Math.atan2(y - ju.y, x - ju.x), Math.hypot(x - ju.x, y - ju.y)); }
  storm(W, ang) { var ju = W.ent("ju"); ju.gauge = this.api.GAUGE_MAX; this.api.useUlt(ju, ang || 0, this.type.zoneLength()); return W.t(); }
  strikeAt(t0, i) { var U = this.U; return t0 + U.jpFirstMs + (U.jpFarMs - U.jpFirstMs) * Math.pow(i / Math.max(1, U.jpRows - 1), U.jpFarCurve); }
  along(i) { return this.api.StormRows.rowAlong(i); }
  verdict(done, bad, okText) { done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : okText); }
  wallSpot() { var api = this.api, kit = this.kit, q = null, map = null;
    api.MAP_IDS.some(function (m) { api.loadMapData(m); q = kit.singleRowWall(); map = m; return !!q; });
    return q ? { q: q, map: map, below: q.y + q.h / 2 + this.R + 2, above: q.y - q.h / 2 - this.R - 2 } : null;
  }
  bushSpot() { var api = this.api, R = this.R;
    for (var i = 0; i < api.MAP_IDS.length; i++) {
      var m = api.MAP_IDS[i]; api.loadMapData(m);
      for (var y = 200; y < api.MH - 200; y += 20) for (var x = 300; x < api.MW - 300; x += 20)
        if (api.inBush(x, y) && api.inBush(x + R, y) && api.inBush(x - R, y) && api.inBush(x, y + R) && api.inBush(x, y - R)) return { map: m, x: x, y: y };
    }
    return null;
  }
  register() {
    this.registerRoster();
    this.registerCode();
    this.registerBasic();
    this.registerStorm();
    this.registerPassive();
    this.registerMark();
    this.registerBot();
  }
  registerRoster() {
    var self = this, api = this.api;
    this.kit.run(JupiterTests.ROSTER_GROUP, "유피테르는 어느 반에서든 캐릭터 목록·능력치·뽑기에 나오는가", function (done) {
      var bad = [];
      if (!api.CHARS.jupiter) bad.push("능력치 표에 없음");
      if (api.CHAR_LIST.indexOf("jupiter") < 0) bad.push("캐릭터 목록에 없음");
      if (api.CHAR_TYPES.availableIds().indexOf("jupiter") < 0) bad.push("뽑을 수 있는 목록에 없음");
      self.verdict(done, bad, "유피테르가 목록·능력치·뽑기에 있음");
    });
  }
  registerCode() {
    this.kit.runAsync(JupiterTests.GROUP, "유피테르 코드가 뇌전사수 그림·재질·풀(BoltFx·과충전·폭풍 효과)을 참조하지 않는가", async function (done) {
      var html = await fetch(location.pathname, { cache: "no-store" }).then(function (res) { return res.text(); });
      var blocks = html.match(/\n  class (Jupiter\w+|SkyBolt\w+|StormRows|ChargeMarkView)\b[\s\S]*?(?=\n  class )/g) || [], bad = [];
      blocks.forEach(function (b) { var m = JupiterTests.STORM_WORDS.exec(b); if (m) bad.push(/class (\w+)/.exec(b)[1] + " 에 " + m[0]); });
      if (blocks.length < 7) bad.push("유피테르 클래스가 " + blocks.length + "개만 보임");
      done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : "유피테르 클래스 " + blocks.length + "개 모두 뇌전사수 코드를 쓰지 않음");
    });
  }
  registerBasic() {
    var self = this, api = this.api, run = this.kit.run, G = JupiterTests.GROUP, C = this.C, U = this.U;
    run(G, "기본 공격: 조준한 곳에 " + U.jpFallMs / 1000 + "초 뒤 떨어져 반경 " + U.jpBoltR + "(+몸 반지름 절반) 안 적만 " + C.dmg + " 피해, 경계 1 바깥은 0, 기절 없음, 간격 " + C.cd / 1000 + "초인가", function (done) {
      var sx = JupiterTests.JX + 200, W0 = self.scene([self.foe("in", 0)]), reach = self.reachOf(W0.ent("in")), FRAME = self.FRAME, bad = [];
      var W = self.scene([self.foe("in", 200 + reach - 1), self.foe("out", 200 - reach - 1)]), ju = W.ent("ju"), inF = W.ent("in");
      self.bolt(W, sx, self.y);
      W.step(U.jpFallMs - FRAME * 2);
      if (self.lost(inF)) bad.push(U.jpFallMs + "ms 전에 피해");
      W.step(FRAME * 4);
      if (self.lost(inF) !== C.dmg) bad.push("안쪽 피해 " + self.lost(inF));
      if (self.lost(W.ent("out"))) bad.push("바깥 피해 " + self.lost(W.ent("out")));
      if (inF.stunUntil > W.t()) bad.push("기절이 걸림");
      if (Math.abs(ju.cdDur - C.cd) > 1) bad.push("공격 간격 " + ju.cdDur);
      self.verdict(done, bad, "중심에서 " + (reach - 1) + " → " + C.dmg + ", " + (reach + 1) + " → 0, " + U.jpFallMs + "ms 뒤 낙하, 기절 없음, 간격 " + Math.round(ju.cdDur) + "ms");
    });
    run(G, "기본 공격 조준: 끌어 조준하면 그곳에만 떨어지고, 눌러 쏘기는 사거리 끝 근처 적의 그 순간 자리에 떨어지되 쏜 뒤 피한 적은 따라가지 않고, 사거리 안 적이 없으면 바라보는 방향 사거리 끝에 떨어지는가", function (done) {
      var bad = [], W = self.scene([self.foe("f", 200)]), f = W.ent("f");
      self.bolt(W, JupiterTests.JX + 200, self.y - 200); W.step(U.jpFallMs + 200);
      if (self.lost(f)) bad.push("다른 곳 조준인데 피해 " + self.lost(f));
      var far = C.range - 20, W2 = self.scene([self.foe("f", far, 40)]), f2 = W2.ent("f"), ju = W2.ent("ju");
      ju.cdUntil = 0; api.fireBasic(ju, 0); W2.step(U.jpFallMs + 200);
      if (self.lost(f2) !== C.dmg) bad.push("눌러 쏘기가 " + far + " 거리 적에게 " + self.lost(f2));
      var W3 = self.scene([self.foe("f", far)]), f3 = W3.ent("f"), ju3 = W3.ent("ju");
      ju3.cdUntil = 0; api.fireBasic(ju3, 0); f3.y += self.reachOf(f3) + 60; W3.step(U.jpFallMs + 200);
      if (self.lost(f3)) bad.push("쏜 뒤 피한 적을 따라감 " + self.lost(f3));
      var W4 = self.scene([self.foe("f", C.range + 120)]), ju4 = W4.ent("ju"), out = self.type.boltSpot(ju4, Math.PI / 2), outGap = Math.hypot(out.x - ju4.x, out.y - ju4.y);
      if (Math.abs(outGap - C.range) > 0.5 || Math.abs(out.x - ju4.x) > 0.5) bad.push("사거리 밖 적만 있을 때 눌러 쏘기가 바라보는 방향 " + Math.round(outGap) + " 에 떨어짐");
      var near = self.type.boltSpot(ju3, 0, 15);
      if (Math.abs(near.x - ju3.x - 15) > 0.5) bad.push("15 거리 조준이 " + Math.round(near.x - ju3.x) + " 에 떨어짐");
      self.verdict(done, bad, "다른 곳 조준 → 0, 눌러 쏘기 → 사거리 " + far + " 거리 적 " + self.lost(f2) + ", 쏜 뒤 비켜선 적 0, 사거리 밖 적만 있으면 바라보는 방향 사거리 끝 " + C.range + ", 바로 앞 15 거리도 조준됨");
    });
    run(G, "기본 공격: 방패병 본인만 막고(막은 피해 집계) 방패 뒤 적은 맞으며, 은신 적은 맞고, 부활 보호 중인 적은 맞지 않는가", function (done) {
      var bad = [], W = self.scene([self.foe("sh", 200, 0, "shielder"), self.foe("al", 230, 0), self.foe("hid", 200, 260, "rogue"), self.foe("pr", 200, -260)]);
      var sh = W.ent("sh"), hid = W.ent("hid"), pr = W.ent("pr");
      sh.gauge = api.GAUGE_MAX; api.useUlt(sh, Math.PI); sh.gauge = 0;
      var blocked0 = sh.blocked || 0;
      hid.stealthUntil = W.t() + api.ULT.asDur;
      pr.protectUntil = W.t() + 3000;
      self.bolt(W, JupiterTests.JX + 200 - self.R - 10, self.y); W.step(U.jpFallMs + 100);
      self.bolt(W, JupiterTests.JX + 200, self.y + 260); W.step(C.cd);
      self.bolt(W, JupiterTests.JX + 200, self.y - 260); W.step(U.jpFallMs + 100);
      if (self.lost(sh)) bad.push("방패병 피해 " + self.lost(sh));
      if ((sh.blocked || 0) - blocked0 !== C.dmg) bad.push("방패병 막은 피해 " + ((sh.blocked || 0) - blocked0));
      if (self.lost(W.ent("al")) !== C.dmg) bad.push("방패 뒤 적 피해 " + self.lost(W.ent("al")));
      if (self.lost(hid) !== C.dmg) bad.push("은신 적 피해 " + self.lost(hid));
      if (self.lost(pr)) bad.push("부활 보호 적 피해 " + self.lost(pr));
      self.verdict(done, bad, "방패병 0(막은 피해 +" + C.dmg + ")·뒤 적 " + C.dmg + "·은신 적 " + C.dmg + "·부활 보호 0");
    });
    run(G, "기본 공격은 벽 너머와 풀숲 안 적에게도 떨어지는가", function (done) {
      var bad = [], w = self.wallSpot(), b = self.bushSpot(), notes = [];
      if (!w) bad.push("한 줄짜리 벽을 찾지 못함");
      else {
        var Ww = self.kit.world(w.map, [{ id: "ju", team: "blue", char: "jupiter", x: w.q.x, y: w.below + 120 }, { id: "f", team: "red", char: "warrior", x: w.q.x, y: w.above }]);
        self.bolt(Ww, w.q.x, w.above); Ww.step(U.jpFallMs + 200);
        if (self.lost(Ww.ent("f")) !== C.dmg) bad.push("벽 너머 적 피해 " + self.lost(Ww.ent("f")));
        if (api.losClear(w.q.x, w.below, w.q.x, w.above)) bad.push("시험 위치 사이에 벽이 없음");
        notes.push(w.map + " 벽 너머 " + self.lost(Ww.ent("f")));
      }
      if (!b) bad.push("풀숲을 찾지 못함");
      else {
        var Wb = self.kit.world(b.map, [{ id: "ju", team: "blue", char: "jupiter", x: b.x - 220, y: b.y }, { id: "f", team: "red", char: "warrior", x: b.x, y: b.y }]);
        if (!api.hiddenFrom(Wb.ent("f"), Wb.t())) bad.push("풀숲 적이 숨지 않음");
        self.bolt(Wb, b.x, b.y); Wb.step(U.jpFallMs + 200);
        if (self.lost(Wb.ent("f")) !== C.dmg) bad.push("풀숲 적 피해 " + self.lost(Wb.ent("f")));
        notes.push(b.map + " 풀숲 " + self.lost(Wb.ent("f")));
      }
      self.verdict(done, bad, notes.join(", "));
    });
    run(G, "기본 공격: 범위 안 여러 적이 모두 맞고 게이지는 한 번만 오르며, 해골 병사도 맞지만 대전은 붙지 않는가", function (done) {
      var W1 = self.scene([self.foe("a", 200)]), one = W1.ent("ju");
      self.bolt(W1, JupiterTests.JX + 200, self.y); W1.step(U.jpFallMs + 100);
      var W = self.scene([self.foe("a", 200), self.foe("b", 230, 20), self.foe("c", 170, -20), { id: "nc", team: "red", char: "necro", x: JupiterTests.JX, y: self.y + 700, gauge: api.GAUGE_MAX }]), ju = W.ent("ju"), nc = W.ent("nc"), bad = [];
      api.useUlt(nc, -Math.PI / 2); W.step(api.ULT.smRiseMs + 50);
      if (!nc.minions || !nc.minions.length) { done("fail", "해골 병사가 나오지 않음"); return; }
      var M = nc.minions[0];
      nc.minions.forEach(function (m, i) { m.x = i ? JupiterTests.JX + 700 + i * 40 : JupiterTests.JX + 200; m.y = i ? self.y + 400 : self.y + 30; m.cdUntil = Infinity; });
      var hp0 = M.hp; ju.gauge = 0;
      self.bolt(W, JupiterTests.JX + 200, self.y); W.step(U.jpFallMs + 100);
      ["a", "b", "c"].forEach(function (id) { if (self.lost(W.ent(id)) !== C.dmg) bad.push(id + " 피해 " + self.lost(W.ent(id))); });
      if (hp0 - M.hp !== Math.min(hp0, C.dmg)) bad.push("해골 병사 피해 " + (hp0 - M.hp));
      if (M.chargedUntil) bad.push("해골 병사에 대전");
      if (ju.gauge !== one.gauge || !one.gauge) bad.push("게이지 여럿 " + ju.gauge + " / 하나 " + one.gauge);
      self.verdict(done, bad, "적 3명·해골 모두 " + C.dmg + ", 해골 대전 없음, 게이지 +" + ju.gauge + "(한 명 맞혔을 때와 같음)");
    });
  }
  registerStorm() {
    var self = this, api = this.api, run = this.kit.run, G = JupiterTests.GROUP, C = this.C, U = this.U;
    run(G, "스킬 구역: 폭 W × " + this.type.zoneLength() + " 직사각형을 " + U.jpRows + "줄로 나눠(줄마다 번개 " + U.jpPerRow + "발 그림) 해일처럼 사각형 전체 + 몸 반지름이 맞고, 구역 밖은 맞지 않는가", function (done) {
      var SR = api.StormRows, bad = [], len = self.type.zoneLength(), wid = self.type.zoneWidth(), cx = api.MW / 2 - len / 2, cy = api.MH / 2, rows = SR.plan(cx, cy, 0), R = self.R;
      var e = { x: cx, y: cy, angle: 0 }, step = JupiterTests.GRID_STEP, n = 0, miss = 0, leak = 0;
      if (rows.length !== U.jpRows || rows.some(function (row) { return row.length !== U.jpPerRow; })) bad.push("배치 " + rows.map(function (row) { return row.length; }).join("·"));
      function anyRow(x, y) { var T = { x: x, y: y, hitR: R }; for (var i = 0; i < U.jpRows; i++) if (SR.inRow(T, e, i)) return true; return false; }
      for (var a = -R; a <= len + R; a += step) for (var s = -wid / 2 - R; s <= wid / 2 + R; s += step) { n++; if (!anyRow(cx + a, cy + s)) miss++; }
      [[-R - 2, 0], [len + R + 2, 0], [len / 2, wid / 2 + R + 2], [len / 2, -wid / 2 - R - 2]].forEach(function (p) { if (anyRow(cx + p[0], cy + p[1])) leak++; });
      if (miss) bad.push("구역 안 빈 곳 " + miss + "/" + n);
      if (leak) bad.push("구역 밖 " + leak + "곳이 맞음");
      if (Math.abs(SR.depth() * U.jpRows - len) > 0.5 || Math.abs(SR.halfWidth() * 2 - wid) > 0.5) bad.push("줄 크기 " + SR.depth() + "×" + SR.halfWidth() * 2);
      self.verdict(done, bad, "폭 " + wid + "·길이 " + len + ", 줄 깊이 " + SR.depth() + ", 격자 " + n + "곳 모두 맞음, 밖 4곳 0");
    });
    run(G, "스킬 시각: " + U.jpFirstMs / 1000 + "초 뒤 첫 줄, " + U.jpFarMs / 1000 + "초에 마지막 줄(같은 간격) " + U.jpRows + "줄, 맞으면 " + U.jpDmg + " 피해·" + U.jpStunMs / 1000 + "초 기절, 넉백·아군·본인 피해 없고 스킬 피해로 세는가", function (done) {
      var FRAME = self.FRAME, bad = [], W = self.scene([self.foe("r0", self.along(0)), self.foe("r5", self.along(U.jpRows - 1)), self.mate("m", self.along(2))]);
      var ju = W.ent("ju"), r0 = W.ent("r0"), r5 = W.ent("r5"), x0 = r0.x, y0 = r0.y, skill0 = ju.skillDmg || 0;
      var t0 = self.storm(W, 0);
      W.step(self.strikeAt(t0, 0) - t0 - FRAME * 2);
      if (self.lost(r0)) bad.push("첫 줄 시각 전에 피해");
      W.step(FRAME * 3);
      var hitAt = W.t();
      if (self.lost(r0) !== U.jpDmg) bad.push("첫 줄 피해 " + self.lost(r0));
      if (Math.abs(r0.stunUntil - self.strikeAt(t0, 0) - U.jpStunMs) > FRAME * 2) bad.push("기절 " + Math.round(r0.stunUntil - self.strikeAt(t0, 0)) + "ms");
      if (Math.hypot(r0.x - x0, r0.y - y0) > 0.5) bad.push("밀려남 " + Math.hypot(r0.x - x0, r0.y - y0).toFixed(1));
      W.step(self.strikeAt(t0, U.jpRows - 1) - W.t() - FRAME * 2);
      if (self.lost(r5)) bad.push("마지막 줄 시각 전에 피해");
      W.step(FRAME * 3);
      if (self.lost(r5) !== U.jpDmg) bad.push("마지막 줄 피해 " + self.lost(r5));
      W.step(500);
      if (self.lost(r0) !== U.jpDmg) bad.push("첫 줄 적이 다시 맞음 " + self.lost(r0));
      if (self.lost(W.ent("m"))) bad.push("아군 피해 " + self.lost(W.ent("m")));
      if (ju.hp < ju.maxHp) bad.push("본인 피해");
      if (Math.round((ju.skillDmg || 0) - skill0) !== U.jpDmg * 2) bad.push("스킬 피해 집계 " + ((ju.skillDmg || 0) - skill0));
      var times = []; for (var i = 0; i < U.jpRows; i++) times.push(((self.strikeAt(t0, i) - t0) / 1000).toFixed(2));
      self.verdict(done, bad, "줄 시각 " + times.join("/") + "초, 첫 줄 " + Math.round(hitAt - t0) + "ms 무렵 " + U.jpDmg + "·기절 " + U.jpStunMs + "ms, 넉백·아군·본인 0, 스킬 피해 +" + U.jpDmg * 2);
    });
    run(G, "스킬: 두 발 사이에서도, 줄을 따라가도 한 시전에서 " + U.jpMaxHits + "번만 맞고, 기절이 늘지 않는가", function (done) {
      var bad = [], FRAME = self.FRAME, side = (api.StormRows.colSide(0) + api.StormRows.colSide(1)) / 2;
      var W = self.scene([self.foe("mid", self.along(0), side), self.foe("run", self.along(0), api.StormRows.colSide(2))]), mid = W.ent("mid"), runner = self.tough(W.ent("run"));
      var t0 = self.storm(W, 0), hits = [], stun0 = 0;
      W.step(self.strikeAt(t0, U.jpRows - 1) - t0 + 300, null, function (t) {
        var row = 0; while (row < U.jpRows - 1 && t >= self.strikeAt(t0, row)) row++;
        runner.x = JupiterTests.JX + self.along(row); runner.y = self.y + api.StormRows.colSide(2);
        if (!stun0 && runner.stunUntil > t) stun0 = runner.stunUntil;
        if (hits[hits.length - 1] !== self.lost(runner)) hits.push(self.lost(runner));
      });
      if (self.lost(mid) !== U.jpDmg) bad.push("두 발 사이 적 피해 " + self.lost(mid) + "(한 번만이어야)");
      if (self.lost(runner) !== U.jpDmg * U.jpMaxHits) bad.push("줄마다 따라간 적 피해 " + self.lost(runner));
      if (runner.stunUntil !== stun0) bad.push("기절이 늘어남 " + Math.round(runner.stunUntil - stun0) + "ms");
      self.verdict(done, bad, "두 발 사이 " + U.jpDmg + "(한 번), 줄마다 따라간 적 " + self.lost(runner) + "(" + U.jpMaxHits + "번), 기절 연장 없음");
    });
    run(G, "스킬: 방패병 본인 몫만 막고 방패 뒤 적·은신 적·해골은 맞으며, 벽 너머도 맞는가", function (done) {
      var bad = [], W = self.scene([self.foe("sh", self.along(2) + self.R + 4, 0, "shielder"), self.foe("al", self.along(2) + self.R + 34, 0), self.foe("hid", self.along(1), api.StormRows.colSide(0), "rogue"), { id: "nc", team: "red", char: "necro", x: JupiterTests.JX, y: self.y + 800, gauge: api.GAUGE_MAX }]);
      var sh = W.ent("sh"), hid = W.ent("hid"), nc = W.ent("nc");
      api.useUlt(nc, -Math.PI / 2); W.step(api.ULT.smRiseMs + 50);
      if (!nc.minions || !nc.minions.length) { done("fail", "해골 병사가 나오지 않음"); return; }
      var M = nc.minions[0];
      nc.minions.forEach(function (m, i) { m.x = i ? JupiterTests.JX + 700 + i * 40 : JupiterTests.JX + self.along(4); m.y = i ? self.y + 500 : self.y; m.cdUntil = Infinity; });
      var hp0 = M.hp;
      sh.gauge = api.GAUGE_MAX; api.useUlt(sh, Math.PI); sh.gauge = 0;
      var blocked0 = sh.blocked || 0;
      hid.stealthUntil = W.t() + api.ULT.asDur * 3;
      var t0 = self.storm(W, 0);
      W.step(self.strikeAt(t0, U.jpRows - 1) - t0 + 200);
      if (self.lost(sh)) bad.push("방패병 피해 " + self.lost(sh));
      if (!((sh.blocked || 0) > blocked0)) bad.push("방패병 막은 피해 집계 없음");
      if (!(self.lost(W.ent("al")) >= U.jpDmg)) bad.push("방패 뒤 적 피해 " + self.lost(W.ent("al")));
      if (!(self.lost(hid) >= U.jpDmg)) bad.push("은신 적 피해 " + self.lost(hid));
      if (!(hp0 - M.hp >= Math.min(hp0, U.jpDmg))) bad.push("해골 피해 " + (hp0 - M.hp));
      var w = self.wallSpot(), wallNote = "";
      if (!w) bad.push("한 줄짜리 벽을 찾지 못함");
      else {
        var Ww = self.kit.world(w.map, [{ id: "ju", team: "blue", char: "jupiter", x: w.q.x, y: w.below + 30 }, { id: "f", team: "red", char: "warrior", x: w.q.x, y: w.above }]), t1;
        Ww.ent("ju").gauge = api.GAUGE_MAX; t1 = Ww.t(); api.useUlt(Ww.ent("ju"), -Math.PI / 2, self.type.zoneLength());
        Ww.step(self.strikeAt(t1, U.jpRows - 1) - t1 + 200);
        if (!(self.lost(Ww.ent("f")) >= U.jpDmg)) bad.push("벽 너머 적 피해 " + self.lost(Ww.ent("f")));
        wallNote = ", " + w.map + " 벽 너머 " + self.lost(Ww.ent("f"));
      }
      self.verdict(done, bad, "방패병 0(막은 피해 +" + Math.round((sh.blocked || 0) - blocked0) + ")·뒤 적 " + self.lost(W.ent("al")) + "·은신 " + self.lost(hid) + "·해골 " + (hp0 - M.hp) + wallNote);
    });
    run(G, "스킬: 준비 중에는 제자리·공격 불가, 마지막 줄까지 게이지가 잠기고 끝나면 다시 오르며, 시전자가 쓰러져도 남은 줄은 떨어지는가", function (done) {
      var bad = [], FRAME = self.FRAME, W = self.scene([self.foe("f", 200, 0)]), ju = W.ent("ju"), f = self.tough(W.ent("f")), type = self.type;
      var t0 = self.storm(W, Math.PI);
      W.step(FRAME * 2);
      if (!type.isRooted(ju, W.t())) bad.push("준비 중 움직일 수 있음");
      if (!type.cannotAttack(ju, W.t())) bad.push("준비 중 공격할 수 있음");
      W.step(self.strikeAt(t0, 0) - W.t() + FRAME * 2);
      if (type.isRooted(ju, W.t())) bad.push("첫 줄 뒤에도 묶임");
      ju.gauge = 0; self.bolt(W, f.x, f.y); W.step(U.jpFallMs + 100);
      if (!self.lost(f)) bad.push("첫 줄 뒤 기본 공격이 안 나감");
      if (ju.gauge) bad.push("시전 중 게이지 " + ju.gauge);
      W.step(Math.max(0, self.strikeAt(t0, U.jpRows - 1) - W.t()) + C.cd);
      var before = self.lost(f);
      self.bolt(W, f.x, f.y); W.step(U.jpFallMs + 100);
      if (self.lost(f) === before) bad.push("끝난 뒤 기본 공격 빗나감");
      if (!ju.gauge) bad.push("끝난 뒤 게이지가 안 오름");
      var W2 = self.scene([self.foe("last", self.along(U.jpRows - 1)), self.foe("killer", 500, 300)]), j2 = W2.ent("ju"), t2 = self.storm(W2, 0);
      W2.step(self.strikeAt(t2, 0) - t2 + FRAME * 2);
      api.damage(j2, 9999, "killer", false, "skill", null);
      W2.step(self.strikeAt(t2, U.jpRows - 1) - W2.t() + FRAME * 3);
      if (j2.alive) bad.push("시전자가 쓰러지지 않음");
      if (self.lost(W2.ent("last")) !== U.jpDmg) bad.push("쓰러진 뒤 마지막 줄 피해 " + self.lost(W2.ent("last")));
      self.verdict(done, bad, "준비 중 제자리·공격 불가, 시전 중 게이지 0 → 끝난 뒤 +" + ju.gauge + ", 쓰러진 뒤 마지막 줄 " + self.lost(W2.ent("last")));
    });
  }
  registerPassive() {
    var self = this, api = this.api, run = this.kit.run, G = JupiterTests.GROUP, C = this.C, U = this.U;
    run(G, "대전: 기본 공격에 맞으면 " + U.jpChargeMs / 1000 + "초 대전, 스킬 첫 적중 기절이 " + (U.jpStunMs + U.jpChargeStunBonusMs) / 1000 + "초가 되고 대전이 풀리며, 안 맞은 적은 " + U.jpStunMs / 1000 + "초인가", function (done) {
      var bad = [], FRAME = self.FRAME, side = api.StormRows.colSide(2), W = self.scene([self.foe("a", self.along(0), 0), self.foe("b", self.along(0), side)]), a = self.tough(W.ent("a")), b = self.tough(W.ent("b"));
      self.bolt(W, a.x, a.y); W.step(U.jpFallMs + FRAME * 2);
      var landed = W.t();
      if (self.lost(b)) bad.push("b 가 기본 공격에 맞음");
      if (!(a.chargedUntil > landed) || Math.abs(a.chargedUntil - (landed - FRAME * 2) - U.jpChargeMs) > FRAME * 3) bad.push("대전 끝 시각 " + Math.round(a.chargedUntil - landed) + "ms 뒤");
      if (b.chargedUntil > landed) bad.push("b 가 대전됨");
      var t0 = self.storm(W, 0);
      W.step(self.strikeAt(t0, 0) - t0 + FRAME * 2);
      var at = self.strikeAt(t0, 0), sa = a.stunUntil - at, sb = b.stunUntil - at;
      if (Math.abs(sa - U.jpStunMs - U.jpChargeStunBonusMs) > FRAME * 2) bad.push("대전 적 기절 " + Math.round(sa) + "ms");
      if (Math.abs(sb - U.jpStunMs) > FRAME * 2) bad.push("안 맞은 적 기절 " + Math.round(sb) + "ms");
      if (a.chargedUntil > W.t()) bad.push("스킬 적중 뒤에도 대전");
      self.verdict(done, bad, "대전 " + U.jpChargeMs + "ms, 스킬 기절 대전 " + Math.round(sa) + "ms / 보통 " + Math.round(sb) + "ms, 적중 뒤 대전 해제");
    });
    run(G, "대전: " + U.jpChargeMs / 1000 + "초가 지나면 보너스 없고, 대전 중 다시 맞으면 " + U.jpChargeMs / 1000 + "초가 새로 시작하는가", function (done) {
      var bad = [], FRAME = self.FRAME, W = self.scene([self.foe("a", self.along(0), 0)]), a = self.tough(W.ent("a"));
      self.bolt(W, a.x, a.y); W.step(U.jpFallMs + FRAME * 2);
      var first = a.chargedUntil;
      W.step(Math.max(C.cd, 1500));
      self.bolt(W, a.x, a.y); W.step(U.jpFallMs + FRAME * 2);
      if (!(a.chargedUntil > first + 1000)) bad.push("다시 맞아도 새로 시작 안 함 " + Math.round(a.chargedUntil - first));
      W.step(a.chargedUntil - W.t() + FRAME * 2);
      if (a.chargedUntil > W.t()) bad.push("시간이 지나도 대전");
      var t0 = self.storm(W, 0);
      W.step(self.strikeAt(t0, 0) - t0 + FRAME * 2);
      var s = a.stunUntil - self.strikeAt(t0, 0);
      if (Math.abs(s - U.jpStunMs) > FRAME * 2) bad.push("시간 지난 뒤 기절 " + Math.round(s) + "ms");
      self.verdict(done, bad, "다시 맞으면 +" + Math.round(a.chargedUntil - first) + "ms 연장 아닌 새 시작, 끝난 뒤 스킬 기절 " + Math.round(s) + "ms");
    });
  }
  registerMark() {
    var self = this, api = this.api, run = this.kit.run, G = JupiterTests.GROUP, U = this.U;
    run(G, "대전 마크: 대전 중에만 보이고(스킬 적중·시간 끝이면 사라짐), 해골·쓰러진 적에는 없으며, 그림은 미리 그린 한 장을 다시 쓰는가", function (done) {
      var bad = [], FRAME = self.FRAME, marks = api.CHARGE_MARKS, W = self.scene([self.foe("a", self.along(0)), self.foe("b", 600)]), a = self.tough(W.ent("a")), sprite = marks.sprite;
      if (marks.shows(a, W.t())) bad.push("맞기 전에 보임");
      self.bolt(W, a.x, a.y); W.step(U.jpFallMs + FRAME * 2);
      if (!marks.shows(a, W.t())) bad.push("대전 중 안 보임");
      if (marks.shows(W.ent("b"), W.t())) bad.push("안 맞은 적에 보임");
      if (marks.shows({ minion: true, alive: true, chargedUntil: W.t() + 1000 }, W.t())) bad.push("해골에 보임");
      if (marks.shows({ alive: false, chargedUntil: W.t() + 1000 }, W.t())) bad.push("쓰러진 적에 보임");
      var t0 = self.storm(W, 0);
      W.step(self.strikeAt(t0, 0) - t0 + FRAME * 2);
      if (marks.shows(a, W.t())) bad.push("스킬 적중 뒤에도 보임");
      marks.draw(100, 100); marks.draw(200, 100);
      if (marks.sprite !== sprite || !(sprite instanceof HTMLCanvasElement)) bad.push("그림을 새로 만듦");
      self.verdict(done, bad, "대전 중에만 보임, 스킬 적중에 사라짐, 해골·쓰러진 적 없음, 그림 한 장 재사용(" + sprite.width + "×" + sprite.height + ")");
    });
    run(G, "대전 마크: 상태 문자열의 현상금 앞 칸으로 다른 기기에 전해지고, 그 칸이 없는 옛 문자열은 대전 없음(0)으로 읽는가", function (done) {
      api.MATCH.stateByKey = {};
      var bad = [], W = self.scene([self.foe("a", 300)]), a = W.ent("a"), start = W.room.startAt, key = api.stKey("red", api.players().a.slot);
      a.chargedUntil = start + 2500;
      var s = api.packState(a);
      api.MATCH.stateByKey[key] = s;
      var o = api.stateOf(api.players().a);
      if (Math.abs(o.chargedUntil - a.chargedUntil) > 1) bad.push("새 문자열 " + (o.chargedUntil - start));
      api.MATCH.stateByKey[key] = s.split(",").slice(0, -2).join(",");
      var old = api.stateOf(api.players().a);
      if (old.chargedUntil !== 0) bad.push("옛 문자열 " + old.chargedUntil);
      a.chargedUntil = 0; api.MATCH.stateByKey[key] = api.packState(a);
      if (api.stateOf(api.players().a).chargedUntil !== 0) bad.push("대전 없음이 0 으로 안 풀림");
      api.MATCH.stateByKey = {};
      self.verdict(done, bad, "2500ms 뒤 끝 → 그대로 전달, 옛 문자열·대전 없음 → 0");
    });
  }
  registerBot() {
    var self = this, api = this.api, run = this.kit.run, G = JupiterTests.GROUP;
    run(G, "AI: 스킬은 적 2명 이상 들어오는 방향을 고르고, 혼자면 대전된 적에게만 쓰며, 벽 뒤 적도 후보에 넣는가", function (done) {
      var bad = [], bot = api.JUPITER_BOT, W = self.scene([self.foe("a", 200), self.foe("b", 400, 30), self.foe("c", 0, 250)]), ju = W.ent("ju"), t = W.t();
      var foes = ["a", "b", "c"].map(function (id) { return W.ent(id); });
      var ang = bot.bestStorm(ju, foes, t);
      if (ang === null || Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang))) > 0.3) bad.push("두 명 방향 " + ang);
      var solo = bot.bestStorm(ju, [W.ent("c")], t);
      if (solo !== null) bad.push("혼자인데 씀");
      W.ent("c").chargedUntil = t + 2000;
      var charged = bot.bestStorm(ju, [W.ent("c")], t);
      if (charged === null) bad.push("대전된 적에게 안 씀");
      var w = self.wallSpot(), wallNote = "";
      if (!w) bad.push("한 줄짜리 벽을 찾지 못함");
      else {
        var Ww = self.kit.world(w.map, [{ id: "ju", team: "blue", char: "jupiter", x: w.q.x, y: w.below + 40 }, { id: "f1", team: "red", char: "warrior", x: w.q.x - 20, y: w.above - 40 }, { id: "f2", team: "red", char: "warrior", x: w.q.x + 20, y: w.above - 160 }]);
        var wa = bot.bestStorm(Ww.ent("ju"), [Ww.ent("f1"), Ww.ent("f2")], Ww.t());
        if (wa === null) bad.push("벽 뒤 두 명을 후보로 안 봄");
        wallNote = ", " + w.map + " 벽 뒤 두 명 → " + (wa === null ? "안 씀" : "씀");
      }
      self.verdict(done, bad, "두 명 방향 " + (ang === null ? "없음" : ang.toFixed(2)) + ", 혼자 → 안 씀, 대전된 혼자 → 씀" + wallNote);
    });
    run(JupiterTests.AUTO, "AI 6명 60초 난전 — 강 맵 + 유피테르 고정 (시드 3034)", function (done) {
      var r = self.kit.autoMelee("river", 60, 3034, "jupiter"), kinds = Object.keys(r.issues);
      done(kinds.length ? "fail" : "pass", "출전: " + r.list.map(function (e) { return api.CHARS[e.char].name; }).join("·") + " / 킬 " + r.kills + ", 궁극기 " + r.ults + "번" + (kinds.length ? " / " + kinds.map(function (k) { return k + " " + r.issues[k].n + "회 (" + r.issues[k].first + ")"; }).join(", ") : ""));
    });
  }
}
class VegaTests {
  static GROUP = "베가";
  static AUTO = "자동 난전";
  static ROSTER_GROUP = "새 캐릭터 공개";
  static VX = 300;
  constructor(api, kit) { this.api = api; this.kit = kit; this.y = kit.OPEN_Y.testfield; }
  get C() { return this.api.VegaType.STATS; }
  get U() { return this.api.VegaType.ULT; }
  get R() { return this.api.BODY_R; }
  foe(id, dx, dy, char) { return { id: id, team: "red", char: char || "warrior", x: VegaTests.VX + dx, y: this.y + (dy || 0) }; }
  mate(id, dx, dy, char) { return { id: id, team: "blue", char: char || "warrior", x: VegaTests.VX + dx, y: this.y + (dy || 0) }; }
  scene(list, map) { return this.kit.world(map || "testfield", [{ id: "vg", team: "blue", char: "vega", x: VegaTests.VX, y: this.y, angle: 0 }].concat(list || [])); }
  lost(E) { return E.maxHp - E.hp; }
  shoot(W, ang, reach) { var vg = W.ent("vg"); vg.cdUntil = 0; this.api.fireBasic(vg, ang, reach); W.step(this.U.vgDelay + 100); return vg; }
  beams(W) { return W.log.filter(function (p) { return p.path === "meleeHits" && p.v.vgShot; }).map(function (p) { return p.v; }); }
  warns(W) { return W.log.filter(function (p) { return p.path === "effects" && p.v.type === "vegaBeam"; }).map(function (p) { return p.v; }); }
  gaugeHits(W) { return W.log.filter(function (p) { return p.path === "hits/vg" && p.v.b; }).map(function (p) { return p.v; }); }
  verdict(done, bad, okText) { done(bad.length ? "fail" : "pass", bad.length ? bad.join(" / ") : okText); }
  register() {
    this.registerRoster();
    this.registerShot();
    this.registerPierce();
    this.registerAim();
    this.registerFlight();
    this.registerBot();
    this.registerAuto();
  }
  registerRoster() {
    var self = this, api = this.api;
    this.kit.run(VegaTests.ROSTER_GROUP, "베가는 어느 반에서든 캐릭터 목록·능력치·뽑기에 나오는가", function (done) {
      var bad = [];
      if (!api.CHARS.vega) bad.push("능력치 표에 없음");
      if (api.CHAR_LIST.indexOf("vega") < 0) bad.push("캐릭터 목록에 없음");
      if (api.CHAR_TYPES.availableIds().indexOf("vega") < 0) bad.push("뽑을 수 있는 목록에 없음");
      self.verdict(done, bad, "베가가 목록·능력치·뽑기에 있음");
    });
  }
  registerShot() {
    var self = this, api = this.api, run = this.kit.run, G = VegaTests.GROUP, C = this.C, U = this.U;
    run(G, "땅: 쏘면 " + api.secs(U.vgDelay) + " 동안 경고 박스를 띄우고 제자리에 서 있다가 발사해 " + C.dmg + "의 피해를 주는가", function (done) {
      var bad = [], W = self.scene([self.foe("f", 300)]), vg = W.ent("vg"), f = W.ent("f"), x0 = vg.x;
      f.cdUntil = Infinity;
      vg.cdUntil = 0; api.fireBasic(vg, 0, 300);
      var warn = self.warns(W)[0];
      if (!warn || warn.fly || warn.len !== C.range || warn.w !== C.beamWidth) bad.push("경고 " + JSON.stringify(warn));
      if (!vg.type.isRooted(vg, W.t())) bad.push("조준 중 고정 아님");
      W.step(U.vgDelay - 50);
      if (self.beams(W).length) bad.push("예고 전에 발사");
      if (Math.abs(vg.x - x0) > 0.5) bad.push("조준 중 움직임 " + (vg.x - x0));
      W.step(150);
      var b = self.beams(W)[0];
      if (!b) bad.push("발사 안 됨");
      if (self.lost(f) !== C.dmg) bad.push("피해 " + self.lost(f));
      self.verdict(done, bad, api.secs(U.vgDelay) + " 뒤 발사, 피해 " + self.lost(f));
    });
    run(G, "땅 조준 중 기절하면 레이저가 취소되고, 적도 다친 아군도 없으면 탭해도 쏘지 않고 대기 시간도 쓰지 않는가", function (done) {
      var bad = [], W = self.scene([self.foe("f", 300)]), vg = W.ent("vg"), f = W.ent("f");
      f.cdUntil = Infinity;
      vg.cdUntil = 0; api.fireBasic(vg, 0, 300); W.step(100);
      vg.stunUntil = W.t() + 300; W.step(U.vgDelay + 100);
      if (self.beams(W).length || self.lost(f)) bad.push("기절했는데 발사됨");
      if (vg.vgShot) bad.push("조준 상태가 남음");
      var W2 = self.scene([]), v2 = W2.ent("vg");
      v2.cdUntil = 0; api.fireBasic(v2, 0);
      if (self.warns(W2).length || v2.cdUntil !== 0) bad.push("빈 곳 탭: 경고 " + self.warns(W2).length + ", 대기 " + v2.cdUntil);
      self.verdict(done, bad, "기절 → 취소, 빈 곳 탭 → 안 쏨·대기 없음");
    });
  }
  registerPierce() {
    var self = this, api = this.api, run = this.kit.run, G = VegaTests.GROUP, C = this.C, U = this.U, red = Math.round(C.dmg * (1 + U.vgPierceDmg));
    run(G, "관통: 앞 적은 " + C.dmg + ", 그 뒤 적은 " + red + "의 피해와 둔화를 받고, 기본 공격 게이지는 한 발에 한 번만 차는가", function (done) {
      var bad = [], W = self.scene([self.foe("a", 200), self.foe("b", 450)]), a = W.ent("a"), b = W.ent("b");
      a.cdUntil = b.cdUntil = Infinity;
      self.shoot(W, 0, 300);
      if (self.lost(a) !== C.dmg) bad.push("앞 적 " + self.lost(a));
      if (self.lost(b) !== red) bad.push("뒤 적 " + self.lost(b));
      if (a.isSlowed(W.t()) || !b.isSlowed(W.t())) bad.push("둔화 앞 " + a.isSlowed(W.t()) + " 뒤 " + b.isSlowed(W.t()));
      var swings = new Set(self.gaugeHits(W).map(function (h) { return h.s; }));
      if (swings.size !== 1) bad.push("게이지 발 수 " + swings.size);
      self.verdict(done, bad, "앞 " + self.lost(a) + " / 뒤 " + self.lost(b) + " + 둔화, 게이지 한 번");
    });
    run(G, "아군: 레이저에 맞은 다친 아군은 " + U.vgAllyHeal + " 회복하고, 그 뒤 적은 강화 피해를 받으며, 적이 없어도 회복이 게이지 적중이 되는가", function (done) {
      var bad = [], W = self.scene([self.mate("m", 150), self.foe("f", 400)]), m = W.ent("m"), f = W.ent("f");
      f.cdUntil = m.cdUntil = Infinity; m.hp = m.maxHp - 50;
      self.shoot(W, 0, 300);
      if (self.lost(m) !== 50 - U.vgAllyHeal) bad.push("아군 회복 " + (50 - self.lost(m)));
      if (self.lost(f) !== red) bad.push("아군 뒤 적 " + self.lost(f));
      var W2 = self.scene([self.mate("m", 200)]), m2 = W2.ent("m");
      m2.cdUntil = Infinity; m2.hp = m2.maxHp - 50;
      self.shoot(W2, 0);
      if (self.lost(m2) !== 50 - U.vgAllyHeal) bad.push("적 없을 때 탭 회복 " + (50 - self.lost(m2)));
      if (!self.gaugeHits(W2).length) bad.push("회복이 게이지 적중이 아님");
      self.verdict(done, bad, "아군 +" + U.vgAllyHeal + ", 뒤 적 " + self.lost(f) + ", 회복만으로도 게이지");
    });
    run(G, "벽: 벽 너머 적은 강화 피해를 받고, 은신한 적은 맞지 않으며 강화 지점도 되지 않는가", function (done) {
      var bad = [], api2 = self.api, q = null, map = null;
      api2.MAP_IDS.some(function (mm) { api2.loadMapData(mm); q = self.kit.singleRowWall(); map = mm; return !!q; });
      if (!q) { done("fail", "한 줄짜리 벽을 찾지 못함"); return; }
      var below = q.y + q.h / 2 + self.R + 40, above = q.y - q.h / 2 - self.R - 60;
      var W = self.kit.world(map, [{ id: "vg", team: "blue", char: "vega", x: q.x, y: below }, { id: "f", team: "red", char: "warrior", x: q.x, y: above }]), f = W.ent("f");
      f.cdUntil = Infinity;
      self.shoot(W, -Math.PI / 2, 200);
      if (self.lost(f) !== red) bad.push("벽 너머 " + self.lost(f));
      var W2 = self.scene([self.foe("s", 150), self.foe("f", 400)]), s = W2.ent("s"), f2 = W2.ent("f");
      s.cdUntil = f2.cdUntil = Infinity; s.stealthUntil = W2.t() + 5000;
      self.shoot(W2, 0, 300);
      if (self.lost(s)) bad.push("은신한 적이 맞음 " + self.lost(s));
      if (self.lost(f2) !== C.dmg) bad.push("은신 뒤 적 " + self.lost(f2));
      self.verdict(done, bad, map + " 벽 너머 " + red + ", 은신 무시·뒤 적 " + C.dmg);
    });
  }
  registerAim() {
    var self = this, api = this.api, run = this.kit.run, G = VegaTests.GROUP, U = this.U;
    run(G, "탭 조준: 가장 가까운 적을 맞추는 ±10° 안에서 적이 더 많이 맞는 방향을 고르는가", function (done) {
      var bad = [], W = self.scene([self.foe("a", 250, 0), self.foe("b", 450, 60)]), a = W.ent("a"), b = W.ent("b");
      a.cdUntil = b.cdUntil = Infinity;
      self.shoot(W, Math.PI);
      var beam = self.beams(W)[0];
      if (!beam) bad.push("발사 안 됨");
      if (!self.lost(a) || !self.lost(b)) bad.push("맞은 적 a " + self.lost(a) + " b " + self.lost(b));
      if (beam && Math.abs(beam.angle) > U.vgAimSpread + 1e-6) bad.push("각도 " + beam.angle);
      self.verdict(done, bad, "각도 " + (beam ? (beam.angle * 180 / Math.PI).toFixed(1) : "?") + "°, 두 적 모두 맞음");
    });
    run(G, "탭 조준: 적이 없으면 체력 비율이 가장 낮은 다친 아군 쪽으로 쏘는가", function (done) {
      var bad = [], W = self.scene([self.mate("m1", 200, 0), self.mate("m2", 0, 250)]), m1 = W.ent("m1"), m2 = W.ent("m2");
      m1.cdUntil = m2.cdUntil = Infinity; m1.hp = m1.maxHp - 20; m2.hp = m2.maxHp - 100;
      self.shoot(W, 0);
      var beam = self.beams(W)[0];
      if (!beam || Math.abs(beam.angle - Math.PI / 2) > 0.2) bad.push("각도 " + (beam && beam.angle));
      self.verdict(done, bad, "더 다친 아군 쪽(아래)으로 발사");
    });
  }
  registerFlight() {
    var self = this, api = this.api, run = this.kit.run, G = VegaTests.GROUP, C = this.C, U = this.U;
    run(G, "비행 모드: 반경 " + U.vgFlyR + " 적에게 " + U.vgFlyStunDmg + " 피해와 기절, " + api.secs(U.vgFlyMs) + "간 빨라지고 멈추지 않고 레이저를 쏘는가", function (done) {
      var bad = [], W = self.kit.world("testfield", [{ id: "vg", team: "blue", char: "vega", x: VegaTests.VX, y: self.y, gauge: api.GAUGE_MAX }, self.foe("n", 120), self.foe("far", 400, 100)]), vg = W.ent("vg"), n = W.ent("n"), far = W.ent("far");
      n.cdUntil = far.cdUntil = Infinity;
      var base = vg.speed();
      api.useUlt(vg, 0); W.step(50);
      if (self.lost(n) !== U.vgFlyStunDmg || !(n.stunUntil > W.t())) bad.push("가까운 적 " + self.lost(n) + " 기절 " + (n.stunUntil > W.t()));
      if (self.lost(far)) bad.push("먼 적이 맞음");
      if (!vg.type.flying(vg, W.t()) || !vg.type.ignoresTerrain(vg, W.t())) bad.push("비행 아님");
      if (!(vg.speed() > base)) bad.push("속도 " + base + "→" + vg.speed());
      vg.cdUntil = 0; api.fireBasic(vg, 0, 300);
      if (vg.type.isRooted(vg, W.t())) bad.push("비행 중 조준에 고정됨");
      var warn = self.warns(W)[0];
      if (!warn || !warn.fly || warn.fireAt - W.t() !== U.vgFlyDelay) bad.push("비행 경고 " + JSON.stringify(warn));
      W.step(U.vgFlyMs);
      if (vg.type.flying(vg, W.t())) bad.push("끝나지 않음");
      self.verdict(done, bad, "가까운 적 " + U.vgFlyStunDmg + "+기절, 속도 " + Math.round(base) + "→빠름, 비행 중 " + api.secs(U.vgFlyDelay) + " 발사");
    });
    run(G, "비행 모드: 벽 위를 지나가고, 끝날 때 벽 안이면 가까운 빈자리로 나오며, 기절하면 바로 내려오는가", function (done) {
      var bad = [], q = null, map = null;
      api.MAP_IDS.some(function (mm) { api.loadMapData(mm); q = self.kit.singleRowWall(); map = mm; return !!q; });
      if (!q) { done("fail", "한 줄짜리 벽을 찾지 못함"); return; }
      var W = self.kit.world(map, [{ id: "vg", team: "blue", char: "vega", x: q.x, y: q.y, gauge: api.GAUGE_MAX }]), vg = W.ent("vg");
      api.useUlt(vg, 0); vg.x = q.x; vg.y = q.y; api.resolve(vg);
      if (vg.x !== q.x || vg.y !== q.y) bad.push("비행 중 벽에서 밀려남");
      W.step(U.vgFlyMs + 100);
      api.resolve(vg);
      if (Math.abs(vg.x - q.x) < q.w / 2 && Math.abs(vg.y - q.y) < q.h / 2) bad.push("끝난 뒤 벽 안 " + Math.round(vg.x) + "," + Math.round(vg.y));
      var W2 = self.scene([]), v2 = W2.ent("vg");
      v2.gauge = api.GAUGE_MAX; api.useUlt(v2, 0); W2.step(100);
      v2.stunUntil = W2.t() + 500; W2.step(50);
      if (v2.type.flying(v2, W2.t())) bad.push("기절했는데 비행 유지");
      self.verdict(done, bad, map + " 벽 안에서 비행 → 끝나면 빈자리, 기절 → 즉시 착지");
    });
    run(G, "비행 모드: 연습장에서는 돌 테두리 밖으로 나가지 않고, 다른 맵은 원래 경계까지 날 수 있는가", function (done) {
      var bad = [], R = self.R, B = api.BOUND, spots = [[0, 0], [5000, 5000], [0, 5000], [5000, 0]];
      var W = self.kit.world("practice", [{ id: "vg", team: "blue", char: "vega", x: 450, y: 500, gauge: api.GAUGE_MAX }]), vg = W.ent("vg");
      api.useUlt(vg, 0); W.step(100);
      var got = spots.map(function (p) { vg.x = p[0]; vg.y = p[1]; api.resolve(vg); return [vg.x, vg.y]; });
      var xs = got.map(function (p) { return p[0]; }), ys = got.map(function (p) { return p[1]; });
      var ring = { l: Math.min.apply(null, xs) - R, r: Math.max.apply(null, xs) + R, t: Math.min.apply(null, ys) - R, b: Math.max.apply(null, ys) + R };
      if (ring.l !== api.MAP_X0 + api.TILE || ring.r !== B.r - api.TILE) bad.push("연습장 가로 " + ring.l + "~" + ring.r);
      if (ring.t <= api.MAP_Y0 + api.TILE * 4 || ring.b >= B.b - api.TILE * 4) bad.push("연습장 세로 " + ring.t + "~" + ring.b);
      api.MAP_IDS.forEach(function (m) {
        var W2 = self.kit.world(m, [{ id: "vg", team: "blue", char: "vega", x: 450, y: 500, gauge: api.GAUGE_MAX }]), v2 = W2.ent("vg");
        api.useUlt(v2, 0); W2.step(100);
        v2.x = 0; v2.y = 0; api.resolve(v2);
        if (v2.x !== B.l + R || v2.y !== B.t + R) bad.push(m + " 모서리 " + v2.x + "," + v2.y);
      });
      self.verdict(done, bad, "연습장 날 수 있는 곳 " + ring.l + "~" + ring.r + " × " + ring.t + "~" + ring.b + ", 다른 맵은 맵 끝까지");
    });
  }
  registerBot() {
    var self = this, api = this.api, run = this.kit.run, G = VegaTests.GROUP;
    run(G, "AI 피하기: 적 베가의 경고 박스 안에 있으면 옆으로 나가는 방향을 고르고, 경고가 없으면 이동 방향을 바꾸지 않는가", function (done) {
      var bad = [], W = self.scene([self.foe("f", 300, 10)]), f = W.ent("f"), dodge = api.VEGA_DODGE, held = { x: -1, y: 0 };
      f.cdUntil = Infinity; dodge.live = [];
      var before = dodge.steer(f, held, W.t());
      if (before !== held) bad.push("경고 없을 때 바뀜");
      var W2 = self.scene([self.foe("f", 300, 10)]), f2 = W2.ent("f"), v2 = W2.ent("vg");
      f2.cdUntil = Infinity; v2.cdUntil = 0; api.fireBasic(v2, 0, 300);
      var warn = self.warns(W2)[0];
      dodge.live = []; dodge.add(warn, W2.t());
      var out = dodge.steer(f2, held, W2.t());
      if (out === held || Math.abs(out.x) > 0.01 || out.y <= 0) bad.push("피하는 방향 " + JSON.stringify(out));
      dodge.live = [];
      self.verdict(done, bad, "경고 없음 → 그대로, 경고 안(아래쪽) → 아래로 피함");
    });
  }
  registerAuto() {
    var self = this, api = this.api;
    this.kit.run(VegaTests.AUTO, "AI 6명 60초 난전 — 강 맵 + 베가 고정 (시드 3034)", function (done) {
      var r = self.kit.autoMelee("river", 60, 3034, "vega"), kinds = Object.keys(r.issues);
      var roster = r.list.map(function (e) { return api.CHARS[e.char].name; }).join("·");
      done(kinds.length ? "fail" : "pass", "출전: " + roster + " / 킬 " + r.kills + ", 궁극기 " + r.ults + "번" +
        (kinds.length ? " / 규칙 위반: " + kinds.map(function (k) { return k + " " + r.issues[k].n + "번 (처음: " + r.issues[k].first + ")"; }).join("; ") : " / 규칙 위반 없음"));
    });
  }
}
