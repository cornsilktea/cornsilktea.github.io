/* 30번 팀 배틀 아레나(30.team-battle-arena.html)에서 45번 15대15 아레나(45.arena-war.html)를 만든다.
   30번 파일은 읽기만 한다. 30번을 고친 뒤 45번에도 반영하려면: node tools/arena-war-make.js
   바꿀 곳이 30번에서 사라지면 "count 0 != 1" 오류로 멈춘다 — 그 줄을 30번의 새 모양에 맞게 고친다. 설명은 docs/45.arena-war/45.arena-war-notes.md */
const fs = require("fs");
const path = require("path");

class ArenaWarBuilder {
  static ROOT = path.join(__dirname, "..");
  static SOURCE = "30.team-battle-arena.html";
  static TARGET = "45.arena-war.html";

  constructor() {
    this.text = fs.readFileSync(path.join(ArenaWarBuilder.ROOT, ArenaWarBuilder.SOURCE), "utf8");
    this.nl = this.text.includes("\r\n") ? "\r\n" : "\n";
  }

  rep(from, to, count = 1) {
    const parts = this.text.split(from);
    if (parts.length - 1 !== count) throw new Error("count " + (parts.length - 1) + " != " + count + " for: " + from.slice(0, 80));
    this.text = parts.join(to);
  }

  /* 30번 CSS 주소의 ?v= 는 team-battle-build.js 가 올릴 때마다 바뀌므로 값을 적어 두지 않고 읽는다 */
  arenaStyleLink() {
    const found = this.text.match(/<link rel="stylesheet" href="games\/30\.team-battle\/30\.team-battle-arena\.css\?v=[^"]+">/);
    if (!found) throw new Error("30번 CSS 주소를 못 찾음");
    return found[0];
  }

  /* 캐릭터 전체 통계: 30번과 같은 패치 번호(StatsPatches.LIST 를 그대로 따라감)로, 경로만 arenawar/patchstats/<패치>. 45번이 생기기 전 패치(FIRST_PATCH 미만)는 뺀다 */
  static FIRST_PATCH = 7;

  patchStats() {
    const start = this.text.indexOf("  class StatsPatches {"), end = this.text.indexOf("];", start);
    if (start < 0 || end < 0) throw new Error("StatsPatches.LIST 를 못 찾음");
    const list = this.text.slice(start, end);
    const lines = list.split(this.nl).filter((line) => {
      const found = line.match(/\{ id: "v(\d+)", path: "teambattle\/[a-z]+\/[a-z0-9]+" \}/);
      return !found || Number(found[1]) >= ArenaWarBuilder.FIRST_PATCH;
    }).map((line) => line.replace('path: "teambattle/', 'path: "arenawar/'));
    const kept = lines.join(this.nl).replace(/,(\s*)$/, "$1");
    if (!/arenawar\/patchstats\/v\d+/.test(kept)) throw new Error("45번 패치 경로가 비었음");
    this.text = this.text.slice(0, start) + kept + this.text.slice(end);
    this.rep('return count.blue === 3 && count.red === 3 ? "" : "양 팀이 3명씩이 아니어서 통계에서 제외됐어요";',
      'return count.blue === count.red && count.blue >= ArenaWarSeats.STATS_TEAM_MIN ? "" : "양 팀 인원이 같고 " + ArenaWarSeats.STATS_TEAM_MIN + "명 이상이어야 통계에 들어가요";');
  }

  /* 30번 현상금(2026-12-21, 3연속 2점·5연속 3점)은 45번에서 끈다: 45번은 자기 현상금(killBounty, 2026-12-18 선생님 결정)을 쓰므로
     점수 칸(st 끝)·팀 점수 합산은 현상금 전 모양으로 되돌리고, 30번 장부는 services.bountyLedger 로 비켜 두고 단계를 비워 늘 1점·표시 없음이 되게 한다 */
  dropArenaBounty() {
    const nl = this.nl;
    this.rep("    static STEPS = [[5, 3], [3, 2]];", "    static STEPS = [];");
    this.rep("look, services.bounty.badgeOf(E.id));", "look);");
    this.rep("services.bounty.", "services.bountyLedger.", 4);
    this.rep("      services.bounty = new BountyLedger(services);", "      services.bountyLedger = new BountyLedger(services);");
    this.rep("services.netstate.relTime(E.chargedUntil), E.bountyOut || \"\"]).join(\",\");", "services.netstate.relTime(E.chargedUntil)]).join(\",\");");
    this.rep("          o.bountyOut = +f[NetState.STATE_EXTRA_AT + 13] || 0;" + nl, "");
    this.rep("        var deaths = BountyRule.conceded(e);", "        var deaths = +e.deaths || 0;");
    this.rep("deaths[seat.team] += BountyRule.conceded(services.netstate.stateOf({ team: seat.team, slot: seat.s }));", "deaths[seat.team] += +services.netstate.stateOf({ team: seat.team, slot: seat.s }).deaths || 0;");
    this.rep("        + services.killfeed.multiKillTag(streak) + services.killfeed.bountyTag(k));", "        + services.killfeed.multiKillTag(streak));");
    this.rep("      if (iKilled) services.myKillBanner.show(row.innerHTML, killerTeam, k.p);" + nl, "      if (iKilled) services.myKillBanner.show(row.innerHTML, killerTeam);" + nl);
    this.rep("      else if (k.p > BountyRule.BASE) services.streakBanner.showBounty(row.innerHTML, killerTeam, k.p, !!services.match.me && k.v === services.session.myId);" + nl, "");
    this.rep('        <span><b class="bountyDot">2</b> <b class="bountyDot p3">3</b></span><span>현상금 — 죽지 않고 3명 연속 처치한 적을 잡으면 2점, 5명 연속이면 3점</span>' + nl, "");
    this.rep("킬 스코어(현상금 포함)가 같으면", "킬 점수가 같으면");
  }

  /* 역전 장치(2026-12-18 선생님 요청): 연속 킬 현상금(3킬 +2, 5킬 +3)과 마지막 20초 킬 점수 2배(현상금 포함 곱함).
     팀 점수 = 상대 선수들이 내준 점수(given) 합. given·연속 킬은 그 선수 기기가 정해 위치·상태(st) 끝 두 칸으로 보낸다 */
  killBounty() {
    const nl = this.nl;
    this.rep("  class KillFeed {", [
      "  class KillBounty {",
      "    static FINAL_MS = 20000;",
      "    static FINAL_MULT = 2;",
      "    static TIERS = [[5, 3], [3, 2]];",
      "    static RING = \"#FF8A1F\";",
      "    static RING_GAP = 3;",
      "    constructor(services) { this.services = services; this.announcedFor = 0; }",
      "    static bonusOf(streak) { for (var i = 0; i < KillBounty.TIERS.length; i++) if (streak >= KillBounty.TIERS[i][0]) return KillBounty.TIERS[i][1]; return 0; }",
      "    finalStartAt() { var services = this.services, room = services.session.room; return room && room.startAt ? room.startAt + services.timescale.matchMs - KillBounty.FINAL_MS * MatchRules.GAME_SPEED : Infinity; }",
      "    inFinal(t) { return t >= this.finalStartAt(); }",
      "    streakOf(E) { return Math.max(0, (E.kills || 0) - (E.streakBase || 0)); }",
      "    bonusFor(E) { return E.alive === false ? 0 : KillBounty.bonusOf(this.streakOf(E)); }",
      "    onDeath(T, t) { var bonus = KillBounty.bonusOf(this.streakOf(T)), worth = (1 + bonus) * (this.inFinal(t) ? KillBounty.FINAL_MULT : 1);",
      "      T.given = (T.given || 0) + worth; T.lastWorth = worth; T.lastBonus = bonus; T.streakBase = T.kills || 0; }",
      "    pointsTag(k) { var extra = (+k.p || 1) - 1;",
      "      return extra > 0 ? '<span class=\"kfBonus\">추가 +' + extra + \"점</span>\" : \"\"; }",
      "    drawRing(E, x0, top, bw, frameH) { var services = this.services, bonus = this.bonusFor(E);",
      "      if (!bonus) return;",
      "      var ctx = Canvases.overlayCtx, gap = KillBounty.RING_GAP, pulse = 0.65 + 0.35 * Math.sin(Date.now() / 160);",
      "      ctx.save(); ctx.globalAlpha *= pulse; ctx.lineWidth = 2.5; ctx.strokeStyle = KillBounty.RING;",
      "      services.hud.pill(x0 - 2 - gap, top - 2 - gap, bw + 4 + gap * 2, frameH + gap * 2, 5); ctx.stroke(); ctx.restore();",
      "      services.overlaySprites.drawOutlinedText(\"+\" + bonus, services.hudBars.look().statusFont, 3, KillBounty.RING, x0 + bw + 16, top + 3, \"middle\");",
      "    }",
      "    paintHud(st) { var services = this.services, room = services.session.room, timer = Dom.$(\"hudTimer\");",
      "      var on = st === \"playing\" && !!room && !services.overtime.active() && this.inFinal(services.clock.now());",
      "      timer.classList.toggle(\"x2\", on);",
      "      if (on && this.announcedFor !== room.startAt) { this.announcedFor = room.startAt; this.announce(); }",
      "    }",
      "    announce() { var banner = Dom.$(\"killBanner\");",
      "      Dom.setHtml(banner, '<span class=\"kbHead\">마지막 20초!</span>킬 점수 2배');",
      "      banner.className = \"\";",
      "      void banner.offsetWidth;",
      "      banner.className = \"show ot\";",
      "    }",
      "  }",
      "  class KillFeed {"].join(nl));
    this.rep("      services.overtime = new CupOvertime(services);", "      services.overtime = new CupOvertime(services);" + nl + "      services.bounty = new KillBounty(services);");
    this.rep("services.netstate.relTime(E.chargedUntil)]).join(\",\");", "services.netstate.relTime(E.chargedUntil), E.given || \"\", services.bounty.streakOf(E) || \"\"]).join(\",\");");
    this.rep("          o.chargedUntil = services.netstate.absTime(f[NetState.STATE_EXTRA_AT + 12]);",
      "          o.chargedUntil = services.netstate.absTime(f[NetState.STATE_EXTRA_AT + 12]);" + nl + "          o.given = +f[NetState.STATE_EXTRA_AT + 13] || 0; o.streak = +f[NetState.STATE_EXTRA_AT + 14] || 0;");
    this.rep("kills: s.kills || 0, assists: s.assists || 0,", "kills: s.kills || 0, given: s.given || 0, streakBase: (s.kills || 0) - (s.streak || 0), assists: s.assists || 0,");
    this.rep("        r.deaths = pos.deaths; r.diedAt = pos.diedAt;", "        r.deaths = pos.deaths; r.given = pos.given; r.streakBase = (pos.kills || 0) - (pos.streak || 0); r.diedAt = pos.diedAt;");
    this.rep("        var deaths = +e.deaths || 0;", "        var deaths = e.given != null ? +e.given || 0 : +e.deaths || 0;");
    this.rep("deaths[seat.team] += +services.netstate.stateOf({ team: seat.team, slot: seat.s }).deaths || 0;", "deaths[seat.team] += +services.netstate.stateOf({ team: seat.team, slot: seat.s }).given || 0;");
    this.rep("T.deaths++; T.diedAt = services.clock.now();", "T.deaths++; T.diedAt = services.clock.now(); services.bounty.onDeath(T, T.diedAt);");
    this.rep("k = { k: killer, v: T.id, t: t };", "k = { k: killer, v: T.id, t: t, p: T.lastWorth || 1, b: T.lastBonus || 0 };");
    this.rep("        + services.killfeed.multiKillTag(streak));", "        + services.killfeed.multiKillTag(streak) + services.bounty.pointsTag(k));");
    this.rep("      services.overtime.paintHud(st, s);", "      services.overtime.paintHud(st, s);" + nl + "      services.bounty.paintHud(st);");
    this.rep("      Canvases.overlayCtx.lineWidth = mine ? 2.5 : 1.5; Canvases.overlayCtx.strokeStyle = mine ? MeMarker.CSS : teamCss; Canvases.overlayCtx.stroke();",
      "      Canvases.overlayCtx.lineWidth = mine ? 2.5 : 1.5; Canvases.overlayCtx.strokeStyle = mine ? MeMarker.CSS : teamCss; Canvases.overlayCtx.stroke();" + nl + "      services.bounty.drawRing(E, x0, top, bw, frameH);");
  }

  /* 프레임 끊김 줄이기(2026-12-18 선생님 요청): 먼 적은 이름표·상태 글자 없이 체력바만, 가벼운 효과·피해 숫자 개수 상한, 실시간 표 1초마다, 킬 로그 높이 맞추기는 한 프레임에 한 번 */
  frameSaver() {
    const nl = this.nl;
    this.rep("  class KillBounty {", [
      "  class BarDetail {",
      "    static FAR = 650;",
      "    constructor(services) { this.services = services; }",
      "    far(E) { var me = this.services.match.me;",
      "      if (!me || E === me || E.team === me.team) return false;",
      "      return MathKit.hyp(E.x - me.x, E.y - me.y) > BarDetail.FAR; }",
      "  }",
      "  class FxBudget {",
      "    static LIGHT_KINDS = { spark: 1, boom: 1, smoke: 1, txt: 1 };",
      "    static LIGHT_MAX = 36;",
      "    static TEXT_MAX = 10;",
      "    constructor(services) { this.services = services; }",
      "    trim() { var services = this.services, list = services.match.fx, light = 0, text = 0, cut = {};",
      "      for (var i = list.length - 1; i >= 0; i--) { var f = list[i];",
      "        if (!FxBudget.LIGHT_KINDS[f.k]) continue;",
      "        light++; if (f.k === \"txt\") text++;",
      "        if (light > FxBudget.LIGHT_MAX || (f.k === \"txt\" && text > FxBudget.TEXT_MAX)) cut[i] = 1; }",
      "      if (!Object.keys(cut).length) return;",
      "      services.match.fx = list.filter(function (f, i) { if (cut[i]) services.fxView.dropFxMesh(f); return !cut[i]; }); }",
      "  }",
      "  class FeedFitter {",
      "    constructor(services) { this.services = services; this.pending = null; }",
      "    request(feed) { var self = this;",
      "      if (this.pending) return;",
      "      this.pending = feed;",
      "      requestAnimationFrame(function () { var target = self.pending; self.pending = null; if (target) self.services.killfeed.fitToScreen(target); }); }",
      "  }",
      "  class KillBounty {"].join(nl));
    this.rep("      services.bounty = new KillBounty(services);", "      services.bounty = new KillBounty(services);" + nl + "      services.barDetail = new BarDetail(services);" + nl + "      services.fxBudget = new FxBudget(services);" + nl + "      services.feedFitter = new FeedFitter(services);");
    this.rep("var mark = services.focusMarks.styleFor(E, services.clock.now()), charged = services.chargeMarks.shows(E, services.clock.now());",
      "var mark = services.focusMarks.styleFor(E, services.clock.now()), charged = services.chargeMarks.shows(E, services.clock.now()), far = services.barDetail.far(E);");
    this.rep("      services.hudBars.drawStatus(E, p.x, top", "      if (!far) services.hudBars.drawStatus(E, p.x, top");
    this.rep("      services.overlaySprites.drawNameTag(E.nickname || \"\", teamCss, mine, p.x, ny, look);", "      if (!far) services.overlaySprites.drawNameTag(E.nickname || \"\", teamCss, mine, p.x, ny, look);");
    this.rep(["        if (!alive) services.fxView.dropFxMesh(f);", "        return alive;", "      });"].join(nl),
      ["        if (!alive) services.fxView.dropFxMesh(f);", "        return alive;", "      });", "      services.fxBudget.trim();"].join(nl));
    this.rep("    static REFRESH_MS = 500;", "    static REFRESH_MS = 1000;");
    this.rep("      services.killfeed.fitToScreen(feed);", "      services.feedFitter.request(feed);");
  }

  /* 랜덤 매칭(2026-12-18 선생님 요청): 터보 랩처럼 혼자 들어가 기다리면, 기다리는 학생들을 최대 15대15 한 방에 모으고 팀은 무작위.
     인원이 홀수면 적은 팀에 AI 1명(AI 는 최대 1명). 마지막 학생이 들어온 뒤 15초 동안 더 오는 사람이 없거나 30명이 차면 시작 */
  randomMatch() {
    const nl = this.nl;
    this.rep("    static PARTY_LIMIT = MatchRules.TEAM_MAX;" + nl + "    static SIDE_TEAMS = [\"blue\", \"red\"];", "    static PARTY_LIMIT = 1;" + nl + "    static SIDE_TEAMS = [\"blue\", \"red\"];");
    this.rep("playedOnly: true, partyLimit: ArenaRandomMatch.PARTY_LIMIT, matcher: new MkVersusMatcher(ArenaRandomMatch.PARTY_LIMIT, ArenaRandomMatch.MATCHER_TIMING),",
      "playedOnly: true, solo: true, partyLimit: ArenaRandomMatch.PARTY_LIMIT, matcher: ArenaWarMatchRules.matcher(ArenaRandomMatch.MATCHER_TIMING),");
    this.rep('intro: "팀을 짜고(빈 자리는 🤖 AI 추가) 매칭 시작을 누르면 아무 팀과 3대3 대회모드로 만나요. 맵은 무작위예요."',
      'intro: "매칭 시작을 누르면 기다리는 학생들과 한 방에 모여 팀이 무작위로 나뉘어요(최대 15대15, 인원이 홀수면 🤖 AI 1명). 마지막 학생이 들어오고 15초 동안 더 오는 사람이 없으면 시작해요. 맵은 무작위예요."');
    this.rep('this.seats.innerHTML = "<h3>우리 팀</h3>" + this.slotRows(', 'this.seats.innerHTML = "<h3>랜덤 매칭</h3>" + this.slotRows(');
    this.rep('waiting > 0 ? "👥 지금 " + waiting + "개 팀이 기다리는 중" : "👥 지금 기다리는 팀이 없어요"', 'waiting > 0 ? "👥 지금 " + waiting + "명이 기다리는 중" : "👥 지금 기다리는 학생이 없어요"');
    const head = "    create(plan) { var services = this.services, myId = services.session.myId;" + nl;
    const tail = "      var obj = { mode: \"cup\", map: arena, arena: arena, status: \"lobby\"";
    const start = this.text.indexOf(head), end = this.text.indexOf(tail, start);
    if (start < 0 || end < 0 || this.text.indexOf(head, start + 1) >= 0) throw new Error("ArenaRandomMatch.create 를 못 찾음");
    this.text = this.text.slice(0, start) + [
      "    create(plan) { var services = this.services, myId = services.session.myId;",
      "      var t = services.clock.now(), arena = MapCatalog.IDS[plan.seed % MapCatalog.IDS.length], assign = {}, players = {}, count = { blue: 0, red: 0 };",
      "      plan.groups.forEach(function (g) {",
      "        var team = ArenaRandomMatch.SIDE_TEAMS[g.side];",
      "        MkSeatAssign.peopleOf(g).slice(0, ArenaRandomMatch.PARTY_LIMIT).forEach(function (id) {",
      "          if (count[team] >= MatchRules.TEAM_MAX) return;",
      "          assign[id] = team; count[team]++;",
      "          if (id === myId) players[myId] = Object.assign(services.session.newPlayer(team, t, players), services.versus.seatExtra());",
      "        });",
      "      });",
      "      var short = count.blue < count.red ? \"blue\" : (count.red < count.blue ? \"red\" : null);",
      "      for (var n = 0; short && n < Math.min(ArenaWarSeats.MAX_AI, Math.abs(count.blue - count.red)); n++) {",
      "        var free = services.charTypes.list.filter(function (c) { return !services.roster.takenInMatch(players, short, c); });",
      "        players[\"ai\" + Math.random().toString(36).slice(2, 10)] = { nickname: services.roster.freeAiName(players), isAI: true, team: short, characterType: MathKit.pick(free.length ? free : services.charTypes.list), joinedAt: t + n };",
      "      }",
      ""].join(nl) + this.text.slice(end);
  }

  pickRate() {
    this.rep('<div class="statsTop"><h3>캐릭터 통계</h3>', '<div class="statsTop"><h3>15대15 캐릭터 통계</h3>');
    this.rep("<th>밴픽률<small>(밴 + 픽) / 게임 수</small></th>", "<th>픽률<small>픽 / (게임 수 × 2팀)</small></th>");
    this.rep('return "<td><b>" + services.statsView.statsPct(bans + picks, games) + "</b><small>(밴 " + bans + " + 픽 " + picks + " / " + games + ")</small></td>";',
      'return "<td><b>" + services.statsView.statsPct(picks, games * 2) + "</b><small>(픽 " + picks + " / " + games + "×2)</small></td>";');
  }

  accountAndReplay() {
    this.rep('<script charset="utf-8" src="games/30.team-battle/30.team-battle-versus.js?v=20261210a"></script>',
      '<script charset="utf-8" src="games/30.team-battle/30.team-battle-versus.js?v=20261210a"></script>' + this.nl + '<script charset="utf-8" src="games/45.arena-war/45.arena-war.js?v=3" data-arena-war></script>');
    this.rep("AccountStatsStore.open()", "ArenaWarStatsStore.open()", 4);
    this.rep("loadMine() { var self = this, store = ArenaWarStatsStore.open();", "loadMine() { var self = this, store = AccountStatsStore.open();");
    this.rep("this.view = new TeamBattleVersusView(", "this.view = new ArenaWarVersusView(");
  }

  build() {
    this.rep('data-game="teambattle"', 'data-game="arenawar"');
    const arenaStyle = this.arenaStyleLink();
    this.rep(arenaStyle, arenaStyle + this.nl + '<link rel="stylesheet" href="games/45.arena-war/45.arena-war.css?v=9">');
    this.rep('<h1 class="titleMain"><span class="tb">팀</span> 배틀 <span class="tr">아레나</span></h1>',
      '<h1 class="titleMain"><span class="tb">11</span> 대 <span class="tr">11</span> 아레나 대전</h1>');
    
    this.rep("    static MW = 900;\n".replace(/\n/g, this.nl) + "    static MH = 1350;" + this.nl + "    static BOUND = { l: 50, r: 850, t: 50, b: 1300 };",
      "    static MW = 1700;" + this.nl + "    static MH = 2650;" + this.nl + "    static BOUND = { l: 50, r: 1650, t: 50, b: 2600 };");
    this.rep("    static TEAM_MAX = 3;", "    static TEAM_MAX = 15;");
    this.rep('{ id: "cup", name: "대회모드" },', '{ id: "cup", name: "드래프트 모드" },');

    this.rep("    static SPAWN_X = [250, 450, 650];",
      "    static SPAWN_X = [220, 400, 580, 760, 940, 1120, 1300, 1480, 310, 490, 670, 850, 1030, 1210, 1390];" + this.nl + "    static FRONT_ROW = 8;" + this.nl + "    static BACK_ROW_GAP = 90;");
    this.rep("      var x = ArenaMap.SPAWN_X[slot - 1], map = MapCatalog.of(arena || services.arenaMap.id), sy = (map && map.spawnY) || ArenaMap.SPAWN_Y;" + this.nl +
      "      return { x: team === \"blue\" ? ArenaSize.MW - x : x, y: sy[team], angle: team === \"blue\" ? Math.PI / 2 : -Math.PI / 2 };",
      "      var x = ArenaMap.SPAWN_X[(slot - 1) % ArenaMap.SPAWN_X.length], map = MapCatalog.of(arena || services.arenaMap.id), sy = (map && map.spawnY) || ArenaMap.SPAWN_Y;" + this.nl +
      "      var back = slot > ArenaMap.FRONT_ROW ? ArenaMap.BACK_ROW_GAP * (team === \"blue\" ? 1 : -1) : 0;" + this.nl +
      "      return { x: team === \"blue\" ? ArenaSize.MW - x : x, y: sy[team] + back, angle: team === \"blue\" ? Math.PI / 2 : -Math.PI / 2 };");
    this.rep("    fullMap(half) {" + this.nl + "      return half.concat(",
      "    fullMap(source) {" + this.nl + "      var half = WideArenaRows.widen(source);" + this.nl + "      return half.concat(");
    this.rep("  class ArenaMap {", [
      "  class WideArenaRows {",
      "    static SCALE = 2;",
      "    static widen(half) {",
      "      var out = [];",
      "      half.forEach(function (row) {",
      "        var wide = row.split(\"\").map(function (ch) { return ch + ch; }).join(\"\");",
      "        for (var i = 0; i < WideArenaRows.SCALE; i++) out.push(wide);",
      "      });",
      "      return out;",
      "    }",
      "  }",
      "  class ArenaMap {"].join(this.nl));
    this.rep("spawnY: { blue: 375, red: ArenaSize.MH - 375 }", "spawnY: { blue: 750, red: ArenaSize.MH - 750 }");

    this.rep("present.map(function (id) { return { id: id, p: services.session.players[id] }; }).concat(absent.map(function (a) { return { id: a.id, p: null, n: a.n }; })).slice(0, 3)",
      "present.map(function (id) { return { id: id, p: services.session.players[id] }; }).concat(absent.map(function (a) { return { id: a.id, p: null, n: a.n }; })).slice(0, MatchRules.TEAM_MAX)");
    this.rep("        var ids = services.session.teamIds(team), h = \"\";" + this.nl + "        for (var i = 0; i < 3; i++) {",
      "        var ids = services.session.teamIds(team), h = \"\";" + this.nl + "        for (var i = 0; i < MatchRules.TEAM_MAX; i++) {");
    this.rep("      return Object.keys(ps || {}).some(function (id) { return id !== except && ps[id] && services.roster.isPlayingTeam(ps[id].team) && ps[id].characterType === c; });",
      "      return Object.keys(ps || {}).some(function (id) { return id !== except && ps[id] && ps[id].team === team && ps[id].characterType === c; });");
    this.rep("this.matchMs = 90000 * MatchRules.GAME_SPEED;", "this.matchMs = 150000 * MatchRules.GAME_SPEED;");

    this.rep('    static ROOT = "teambattle/rooms";', '    static ROOT = "arenawar/rooms";');
    this.rep('    static RESUME_KEY = TrialServer.storageKey("tba_resume_v1");', '    static RESUME_KEY = "arw_resume_v1";');
    this.rep('    static SEAT_KEY = TrialServer.storageKey("tba_seat_v1");', '    static SEAT_KEY = "arw_seat_v1";');
    this.rep('    static LIFE_KEY = TrialServer.storageKey("tba_life_v1");', '    static LIFE_KEY = "arw_life_v1";');
    this.rep('    static NOTE_KEY = TrialServer.storageKey("tba_return_v1");', '    static NOTE_KEY = "arw_return_v1";');
    this.rep('    static RELOAD_KEY = "tba_gl_reload_v1";', '    static RELOAD_KEY = "arw_gl_reload_v1";');
    this.rep('    static FILE = "games/30.team-battle/build.json";', '    static FILE = "games/45.arena-war/build.json";');
    this.rep('    static MEMO_KEY = "tba_build_v1";', '    static MEMO_KEY = "arw_build_v1";');
    this.rep('    static HIDDEN_QUEUE = "teambattle_testserver";', '    static HIDDEN_QUEUE = "arenawar_testserver";');
    this.rep('    static PATH = "perfDiag/teambattle/";', '    static PATH = "perfDiag/arenawar/";');
    this.rep('    static STORAGE_KEY = "teambattle_quality_v2";', '    static STORAGE_KEY = "arenawar_quality_v1";');
    this.rep('gameRoot: "teambattle", queue: CharacterRegistry.hiddenUnlocked() ? CharacterRegistry.HIDDEN_QUEUE : "teambattle"',
      'gameRoot: "arenawar", queue: CharacterRegistry.hiddenUnlocked() ? CharacterRegistry.HIDDEN_QUEUE : "arenawar"');
    this.rep('new PatchNoteNotice("teambattle", "팀 배틀 아레나")', 'new PatchNoteNotice("teambattle", "15대15 아레나 대전")');
    this.rep('    static ROUTES = "games/30.team-battle/lan-routes.json";', '    static ROUTES = "games/45.arena-war/lan-routes.json";');
    this.accountAndReplay();
    this.patchStats();
    this.pickRate();
    this.dropArenaBounty();
    this.killBounty();
    this.frameSaver();
    this.randomMatch();

    this.rep('<h1 class="titleMain"><span class="tb">11</span> 대 <span class="tr">11</span> 아레나 대전</h1>', '<h1 class="titleMain"><span class="tb">15</span>대<span class="tr">15</span> 아레나</h1>');
    this.rep('{ name: "아레나 전경", orbit: true, center: [450, 0, 675], radius: 1350, height: 850, arc: [1.1, 1.95] }', '{ name: "아레나 전경", orbit: true, center: [850, 0, 1325], radius: 2600, height: 1600, arc: [1.1, 1.95] }');
    this.rep('{ name: "중앙 대치", from: [110, 100, 930], to: [790, 100, 930], lookFrom: [380, 60, 675], lookTo: [520, 60, 675] }', '{ name: "중앙 대치", from: [210, 100, 1830], to: [1490, 100, 1830], lookFrom: [720, 60, 1325], lookTo: [980, 60, 1325] }');
    this.rep('{ name: "블루 팀", from: [660, 140, 730], to: [560, 115, 710], lookFrom: [450, 55, 575], lookTo: [450, 50, 575] }', '{ name: "블루 팀", from: [1250, 140, 1430], to: [1060, 115, 1390], lookFrom: [850, 55, 1130], lookTo: [850, 50, 1130] }');
    this.rep('{ name: "레드 팀", from: [240, 140, 620], to: [340, 115, 640], lookFrom: [450, 55, 775], lookTo: [450, 50, 775] }', '{ name: "레드 팀", from: [450, 140, 1220], to: [640, 115, 1260], lookFrom: [850, 55, 1520], lookTo: [850, 50, 1520] }');
    this.rep('{ name: "풀숲", bush: true, from: [420, 170, 530], to: [360, 130, 600], lookFrom: [200, 30, 675], lookTo: [200, 30, 675] }', '{ name: "풀숲", bush: true, from: [790, 170, 1040], to: [680, 130, 1180], lookFrom: [380, 30, 1325], lookTo: [380, 30, 1325] }');
    this.rep('{ name: "하늘에서 본 아레나", orbit: true, center: [450, 0, 675], radius: 300, height: 1750, arc: [0.2, 0.9] }', '{ name: "하늘에서 본 아레나", orbit: true, center: [850, 0, 1325], radius: 560, height: 3300, arc: [0.2, 0.9] }');
    this.rep('static STILL_SHOT = { name: "아레나 전경", orbit: true, center: [450, 0, 675], radius: 1350, height: 850, arc: [1.5, 1.5] };', 'static STILL_SHOT = { name: "아레나 전경", orbit: true, center: [850, 0, 1325], radius: 2600, height: 1600, arc: [1.5, 1.5] };');
    this.buildNumber();

    this.rep("<title>팀 배틀 아레나</title>", "<title>15대15 아레나</title>");
    this.rep('<meta property="og:title" content="팀 배틀 아레나">', '<meta property="og:title" content="15대15 아레나">');
    this.text = this.text.replace(/<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="팀 배틀 아레나를 15대15로 늘린 대규모 팀 대전(교실 노트북 서버 전용, 한 서버에 한 경기만) / 맵 2배 크기, 경기 시간 2분 30초 / 같은 팀 안에서만 캐릭터 중복 금지 / 드래프트 모드(밴 없음) / 계정 통계·다시보기는 45번 따로 모음">');
    this.rep('<meta property="og:url" content="https://cornsilktea.github.io/30.team-battle-arena.html">', '<meta property="og:url" content="https://cornsilktea.github.io/45.arena-war.html">');

    this.draftMode();
    this.leaderboard();
    this.classroomPace();
  }

  draftMode() {
    const nl = this.nl;
    /* 30번 테스트서버의 시험 수치·동시 밴은 45번에서 쓰지 않는다 */
    this.rep("static AVAILABLE = true;", "static AVAILABLE = false;");
    this.rep('<div class="dfTitle">🏆 대회모드<span class="dfTitleTail">', '<div class="dfTitle">🏆 드래프트 모드<span class="dfTitleTail">');
    this.rep("  class Draft {", [
      "  class DraftOrder {",
      "    static PLAN = [[\"b\", 3], [\"r\", 6], [\"b\", 6], [\"r\", 6], [\"b\", 6], [\"r\", 3]];",
      "    static steps() {",
      "      var used = { b: 0, r: 0 };",
      "      return DraftOrder.PLAN.map(function (part) {",
      "        var keys = [];",
      "        for (var i = 0; i < part[1]; i++) keys.push(part[0] + (++used[part[0]]));",
      "        return { keys: keys };",
      "      });",
      "    }",
      "    static seatNumbers() { var list = []; for (var n = 1; n <= MatchRules.TEAM_MAX; n++) list.push(n); return list; }",
      "    static label(keys) { var first = keys[0].slice(1), last = keys[keys.length - 1].slice(1); return keys.length > 1 ? first + \"~\" + last : first; }",
      "  }",
      "  class Draft {"].join(nl));
    this.rep('static STEPS = [{ keys: ["b1"], ban: true }, { keys: ["r1"], ban: true }, { keys: ["b1"] }, { keys: ["r1", "r2"] }, { keys: ["b2", "b3"] }, { keys: ["r3"] }];', "static STEPS = DraftOrder.steps();");
    this.rep("static SHOWN_MS = 15000;", "static SHOWN_MS = 20000;");
    this.rep("static STEP_MS = 16000;", "static STEP_MS = 21000;");
    this.rep("ids.slice(0, 3).forEach(function (id, i) { seq[", "ids.slice(0, MatchRules.TEAM_MAX).forEach(function (id, i) { seq[");
    this.rep("return [1, 2, 3].map(function (n) { return side + n; })", "return DraftOrder.seatNumbers().map(function (n) { return side + n; })");
    this.rep("var seats = [1, 2, 3].map(function (i) { return self.spectatorSeat(", "var seats = DraftOrder.seatNumbers().map(function (i) { return self.spectatorSeat(");
    this.rep("for (var i = 1; i <= 3; i++) {", "for (var i = 1; i <= MatchRules.TEAM_MAX; i++) {", 2);
    this.rep('return side + (S.ban ? "밴" : S.keys.map(function (k) { return k.charAt(1); }).join("·"));', 'return side + (S.ban ? "밴" : DraftOrder.label(S.keys));');
    this.rep('" " + k.charAt(1) + "번"; }', '" " + k.slice(1) + "번"; }');
    this.rep("Number(seat.charAt(1))", "Number(seat.slice(1))", 2);
    this.rep("Number(k.charAt(1))", "Number(k.slice(1))");
    this.rep("if (fighters >= 2) return DraftAiPicker.SHOOTER;", "if (fighters >= Math.max(2, Math.round(order * 0.4))) return DraftAiPicker.SHOOTER;");
    this.rep("    draftTaken(d) {" + nl + "      var picks = d.picks || {};" + nl + "      return Object.keys(picks || {}).map(function (id) { return picks[id]; });",
      "    draftTaken(d) { var services = this.services;" + nl + "      var picks = d.picks || {}, side = d.step < Draft.STEPS.length ? services.draft.stepSide(d.step) : null;" + nl +
      "      return Object.keys(picks || {}).filter(function (id) { return !side || services.draft.draftSideOf(d, id) === side; }).map(function (id) { return picks[id]; });");
  }

  leaderboard() {
    const nl = this.nl;
    this.rep("  class LiveScoreboard {", [
      "  class KillLeaders {",
      "    static COUNT = 6;",
      "    static top(rows) {",
      "      return rows.slice().sort(function (a, b) { return (b.ent.kills - a.ent.kills) || (b.ent.dmg - a.ent.dmg); }).slice(0, KillLeaders.COUNT);",
      "    }",
      "  }",
      "  class LiveScoreboard {"].join(nl));
    this.rep('var mine = services.session.myId, redStarted = false, html = "";' + nl + "      services.resultBoard.roster.rows().forEach(function (row) {",
      'var mine = services.session.myId, redStarted = true, html = "";' + nl + "      KillLeaders.top(services.resultBoard.roster.rows()).forEach(function (row) {");
    this.rep('services.liveBoard.update(!practice); Dom.show(Dom.$("specL"), spec); Dom.show(Dom.$("specR"), spec);' + nl + "      if (spec) {",
      'services.liveBoard.update(!practice); Dom.show(Dom.$("specL"), false); Dom.show(Dom.$("specR"), false);' + nl + "      if (false) {");
    this.rep("specPanelW() { var services = this.services; if (services.projectorView.active) return services.projectorView.panelWidth(); return services.cameraRig.w > 900 ? 340 : 150; }", "specPanelW() { return 0; }");
  }

  classroomPace() {
    this.rep('static CLASSROOM = new NetPace(50, 75, 25, "-lan50");', 'static CLASSROOM = new NetPace(100, 150, 30, "-lan100");');
  }

  /* 45번 빌드 번호 = max(30번 번호, games/45.arena-war/build.json). 30번이 번호를 올리면 45번도 따라 올라가 옛 화면이 새 방에 못 들어온다.
     45번만 고칠 때는 build.json 을 손으로 올리고 다시 만든다 */
  static BUILD_FILE = "games/45.arena-war/build.json";

  buildNumber() {
    const found = this.text.match(/static NUMBER = (\d+);/);
    if (!found) throw new Error("ArenaBuild.NUMBER 를 못 찾음");
    const own = Number(JSON.parse(fs.readFileSync(path.join(ArenaWarBuilder.ROOT, ArenaWarBuilder.BUILD_FILE), "utf8")).build) || 0;
    this.number = Math.max(Number(found[1]), own);
    this.rep(found[0], "static NUMBER = " + this.number + ";");
  }

  run(checkOnly) {
    this.build();
    if (checkOnly) { this.check(); return; }
    this.save();
  }

  /* --check: 지금 30번으로 다시 만든 결과가 저장된 45번과 같은지(30번만 고치고 45번을 안 만들었으면 실패) */
  check() {
    const saved = fs.readFileSync(path.join(ArenaWarBuilder.ROOT, ArenaWarBuilder.TARGET), "utf8");
    if (saved !== this.text) { console.log("45번이 30번보다 오래됐어요. node tools/arena-war-make.js 로 다시 만드세요."); process.exit(1); }
    console.log("45번이 30번과 맞음");
  }

  save() {
    fs.writeFileSync(path.join(ArenaWarBuilder.ROOT, ArenaWarBuilder.TARGET), this.text);
    fs.writeFileSync(path.join(ArenaWarBuilder.ROOT, ArenaWarBuilder.BUILD_FILE), JSON.stringify({ build: this.number }, null, 1).replace(/\n\s*/g, " ") + "\n");
    console.log("ok", this.text.length);
  }
}

new ArenaWarBuilder().run(process.argv.includes("--check"));
