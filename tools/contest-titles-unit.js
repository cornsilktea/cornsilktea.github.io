// 대회 타이틀(경기 찾기·합산) 검사. 실행: npx tsc -p . 다음 node tools/contest-titles-unit.js
const fs = require("fs"), vm = require("vm"), path = require("path");
const { ContestTitlesSeed: Seed } = require("./contest-titles-seed.js");

class ContestTitlesCheck {
  static NAMES = ["ContestPatch", "ContestTournamentFactory", "ContestStandings", "ContestGameLinker", "ContestPlayerTally", "ContestTitleBook", "ContestArchiveLoader", "TeamBattleArchive", "ContestBoardPaths", "ContestStreakCounter", "ContestStreakLoader", "ContestCharTally", "ContestCharTable", "ContestBanLoader", "ContestBanList", "ContestTitlesTab", "ContestCharsTab", "TeamBattleRoleBook", "TeamBattleScore"];

  constructor() {
    const root = path.join(__dirname, "..");
    const files = ["common/team-battle-role-book.js", "common/account-match-kit.js", "common/account-stats.js", "contest-board/contest-board-rules.js", "contest-board/contest-board-api.js", "contest-board/contest-board-board.js", "contest-board/contest-patch.js", "contest-board/contest-titles-rules.js", "games/30.team-battle/30.team-battle-match-store.js", "games/30.team-battle/30.team-battle-replay.js", "contest-board/contest-replay-reader.js", "contest-board/contest-streaks.js", "contest-board/contest-records-view.js", "contest-board/contest-print-sheet.js", "contest-board/contest-titles-sheet.js", "contest-board/contest-titles-view.js", "contest-board/contest-chars-rules.js", "contest-board/contest-chars-view.js", "contest-board/contest-chars-sheet.js"];
    const source = files.map((file) => fs.readFileSync(path.join(root, file), "utf8")).join("\n") + "\n;({" + ContestTitlesCheck.NAMES.join(",") + "})";
    this.kept = {};
    const page = { console, setTimeout, clearTimeout, document: { addEventListener() {} }, Response, Blob, CompressionStream, DecompressionStream, localStorage: { getItem: (key) => this.kept[key] || null, setItem: (key, value) => { this.kept[key] = value; } } };
    page.window = page;
    this.K = vm.runInNewContext(source, page);
    this.passed = 0; this.failed = [];
  }

  expect(name, got, want) {
    if (JSON.stringify(got) === JSON.stringify(want)) this.passed++; else this.failed.push(name + " — 결과 " + JSON.stringify(got) + " / 기대 " + JSON.stringify(want));
  }

  scene(change = () => undefined, streaks = { streaksOf: () => null }) {
    const seed = Seed.fill(this.K);
    change(seed.tournament, seed.archive);
    const matches = Object.keys(seed.archive).map((key) => this.K.TeamBattleArchive.decode(seed.archive[key], key));
    const links = new this.K.ContestGameLinker(matches).link(seed.tournament);
    const of = (id, game) => links.find((link) => link.played.matchId === id && link.played.game === game);
    const players = new this.K.ContestPlayerTally(links, streaks).list();
    const title = (name) => this.K.ContestTitleBook.TITLES.find((item) => item.name === name).rows(players, seed.tournament);
    return { links, of, players, title, tournament: seed.tournament };
  }

  finding() {
    const base = this.scene();
    this.expect("모든 경기를 자동으로 찾음", base.links.map((link) => link.status + ":" + link.match.id), [1, 2, 3, 4, 5].flatMap((o) => [1, 2, 3].map((g) => "auto:m" + o + g)));
    this.expect("진영이 바뀐 2경기도 반을 바르게 읽음", Array.from(base.of("L1_1", 2).sides), ["2반", "1반"]);

    const swapped = this.scene((t, a) => { a.m11 = Seed.match(a.m11.at, "2반", "1반", 4, 12, { squad: "여" }); });
    this.expect("진영을 거꾸로 앉아도 반 기준으로 찾음", swapped.of("L1_1", 1).status, "auto");

    const noise = this.scene((t, a) => {
      a.random = Seed.match(a.m11.at - 9000, "1반", "2반", 12, 4, { head: { mode: "random" } });
      a.withAi = Seed.match(a.m11.at - 8000, "1반", "2반", 12, 4, { head: { ai: 1 } });
      a.guess = Seed.match(a.m11.at - 7000, "1반", "2반", 12, 4, { named: false });
    });
    this.expect("대회모드가 아닌 판·AI 판·반 이름 없는 연습 판보다 지정한 판을 고름", noise.of("L1_1", 1).match.id, "m11");

    const twice = this.scene((t, a) => { a.practice = Seed.match(a.m11.at - 9000, "1반", "2반", 12, 4); });
    this.expect("똑같은 판이 둘이면 고르게 함", [twice.of("L1_1", 1).status, twice.of("L1_1", 1).candidates.slice(0, 2).map((m) => m.id).sort()], ["choose", ["m11", "practice"]]);

    const picked = this.scene((t, a) => { a.practice = Seed.match(a.m11.at - 9000, "1반", "2반", 12, 4); t.links = { L1_1: { g1: "m11" } }; });
    this.expect("고른 판을 씀", [picked.of("L1_1", 1).status, picked.of("L1_1", 1).match.id], ["picked", "m11"]);

    const unnamed = this.scene((t, a) => { delete a.m11.tn; });
    this.expect("반 이름이 없으면 선수 반으로 추정", [unnamed.of("L1_1", 1).status, unnamed.of("L1_1", 1).match.id], ["guessed", "m11"]);

    const stale = this.scene((t, a) => { a.m11.tn = { blue: "4반", red: "5반" }; });
    this.expect("반 이름을 안 바꾼 판은 선수 반을 믿음", [stale.of("L1_1", 1).status, stale.of("L1_1", 1).match.id], ["guessed", "m11"]);

    const lost = this.scene((t, a) => { delete a.m11; });
    this.expect("기록이 없으면 없다고 함", [lost.of("L1_1", 1).status, lost.of("L1_1", 1).match], ["missing", null]);

    const typo = this.scene((t) => { t.matches.L1_1.games.g1.kills["1반"] = 13; });
    this.expect("스코어를 잘못 적은 경기는 확인 필요로 두고 후보에 보임", [typo.of("L1_1", 1).status, typo.of("L1_1", 1).candidates.some((m) => m.id === "m11")], ["missing", true]);

    const out = this.scene((t) => { t.matches.L1_1.games.g1 = { winner: "1반", kills: { "1반": 10, "2반": 0 }, forfeit: "2반" }; t.links = { L1_2: { g1: "none" } }; });
    this.expect("몰수와 제외한 경기는 집계하지 않음", [out.of("L1_1", 1).status, out.of("L1_2", 1).status, out.links.filter((l) => l.match).length], ["forfeit", "skipped", 13]);

    const same = this.scene((t, a) => {
      t.matches.L1_1.games.g2.kills = { "1반": 12, "2반": 4 };
      a.m12 = Seed.match(a.m12.at, "2반", "1반", 4, 12, { squad: "여" });
    });
    this.expect("스코어가 같은 두 경기는 시간 순서로 하나씩", [same.of("L1_1", 1).match.id, same.of("L1_1", 2).match.id], ["m11", "m12"]);
  }

  totals() {
    const { players, title, links } = this.scene();
    const allKills = links.reduce((sum, link) => sum + link.match.score[0] + link.match.score[1], 0);
    this.expect("합계 킬이 모든 판의 합과 같음", players.reduce((sum, p) => sum + p.kills, 0), allKills);
    this.expect("경기마다 MVP 한 명", players.reduce((sum, p) => sum + p.mvps, 0), 15);
    const best = Math.max(...players.map((p) => p.kills));
    this.expect("최다 킬 1위", title("최다 킬")[0].value, best + "킬");
    this.expect("같은 값이면 모두 1위", title("경기당 회복량").every((row) => row.rank === 1), true);

    const regular = players.filter((p) => p.games * 2 >= Math.max(...players.map((q) => q.games)));
    this.expect("경기당 피해량은 합계를 경기 수로 나눈 순위", title("경기당 피해량")[0].value, Math.max(...regular.map((p) => Math.round(p.dmg / p.games))).toLocaleString("ko-KR"));
    const burst = this.scene((t, a) => { Object.assign(a.m13.p[0], { 0: "one", 2: "한판만", 8: 99999 }); });
    this.expect("한 판만 크게 넣은 선수는 경기당 순위에서 뺌", burst.title("경기당 피해량").some((row) => row.player.name === "한판만"), false);

    const blank = this.scene((t, a) => { a.m12.p.forEach((line) => { line[0] = ""; }); });
    this.expect("계정 번호가 빠진 판도 같은 학생으로 합침", blank.players.length, players.length);

    const kda = this.scene((t, a) => { a.m13.p[0][2] = "한판만"; a.m13.p[0][0] = "one"; a.m13.p[0][5] = 90; a.m13.p[0][6] = 0; });
    this.expect("한 경기 최다 킬은 경기 이름을 보여 줌", [kda.title("한 경기 최다 킬")[0].player.name, kda.title("한 경기 최다 킬")[0].note], ["한판만", "1일차 1대전 3경기"]);
    this.expect("너무 적게 뛴 선수는 KDA에서 뺌", kda.title("최고 KDA").some((row) => row.player.name === "한판만"), false);
    this.expect("경기가 없으면 타이틀도 없음", this.scene((t, a) => { Object.keys(a).forEach((k) => delete a[k]); }).title("최다 킬").length, 0);
  }

  extras() {
    const calm = this.scene((t, a) => { Object.values(a).forEach((m) => m.p.forEach((line) => { if (line[2] === "1학생나여") line[6] = 0; })); });
    const fewest = calm.title("경기당 최소 데스");
    this.expect("데스가 0인 선수가 최소 데스 1위", [fewest[0].player.name, fewest[0].value], ["1학생나여", "0.00데스"]);
    this.expect("데스가 적은 순서", fewest.every((row, i) => !i || fewest[i - 1].player.deaths / fewest[i - 1].player.games <= row.player.deaths / row.player.games), true);
    const once = this.scene((t, a) => { Object.assign(a.m13.p[0], { 0: "one", 2: "한판만", 6: 0 }); });
    this.expect("한 판만 뛴 선수는 최소 데스에서 뺌", once.title("경기당 최소 데스").some((row) => row.player.name === "한판만"), false);

    const old = this.scene((t, a) => { a.m11.p.forEach((line) => { line.length = 17; }); a.m12.p.forEach((line) => { line[17] = 5000; }); });
    const hurt = old.players.find((p) => p.name === "1학생가여");
    this.expect("받은 피해가 없는 옛 판은 0이 아니라 빼고 나눔", [hurt.games - hurt.takenGames, old.title("경기당 받은 피해").length > 0], [1, true]);

    const burst = this.scene((t, a) => { Object.assign(a.m13.p[0], { 0: "one", 2: "한판만", 8: 99999 }); });
    this.expect("한 경기 최다 피해량은 한 판만 뛰어도 받음", [burst.title("한 경기 최다 피해량")[0].player.name, burst.title("한 경기 최다 피해량")[0].value, burst.title("한 경기 최다 피해량")[0].note], ["한판만", "99,999", "1일차 1대전 3경기"]);

    const many = this.scene((t, a) => { Object.values(a).forEach((m, i) => m.p.forEach((line) => { line[4] = line[2] === "1학생가여" ? "c" + i : "knight"; })); });
    const versatile = many.title("만능 플레이어")[0];
    this.expect("다른 캐릭터 수를 셈(같은 캐릭터는 한 번)", [versatile.player.name, versatile.value, many.title("만능 플레이어")[1].value], ["1학생가여", versatile.player.games + "종", "1종"]);

    const base = this.scene();
    const rows = base.title("반별 최다 MVP");
    const top = (cls) => Math.max(...base.players.filter((p) => p.cls === cls).map((p) => p.mvps));
    this.expect("반마다 MVP가 가장 많은 선수", rows.map((row) => [row.mark, row.player.cls, row.player.mvps]), rows.map((row) => [row.mark, row.mark, top(row.mark)]));
    this.expect("반이 겹치지 않음", new Set(rows.map((row) => row.mark)).size, rows.length);
    const rule = this.K.ContestTitleBook.TITLES.find((item) => item.name === "반별 최다 MVP");
    const twin = (name, kills) => Object.assign({}, base.players[0], { key: name, name, cls: "1반", mvps: 2, kills, assists: 0, deaths: 1 });
    this.expect("MVP 횟수가 같으면 KDA로 가림", rule.rows([twin("낮음", 3), twin("높음", 9)], base.tournament).map((row) => row.player.name), ["높음"]);
  }

  mvpTies() {
    const base = this.scene();
    this.expect("이긴 경기 수를 셈", base.players.reduce((sum, p) => sum + p.wins, 0), base.links.reduce((sum, link) => sum + link.match.players.filter((line) => line.team === link.match.winner).length, 0));
    const rule = this.K.ContestTitleBook.TITLES.find((item) => item.name === "MVP 최다");
    const twin = (name, change) => Object.assign({}, base.players[0], { key: name, name, cls: "1반", mvps: 3, games: 6, wins: 3 }, change);
    const order = (...players) => rule.rows(players, base.tournament).map((row) => row.rank + row.player.name);
    const table = this.K.ContestStandings.compute(base.tournament);
    const high = table[0], low = table[table.length - 1];
    this.expect("시험 순위표의 첫 반과 끝 반은 순위가 다름", high.rank < low.rank, true);
    this.expect("MVP 횟수가 먼저", order(twin("가", { games: 3, wins: 3 }), twin("나", { mvps: 4, wins: 0 })), ["1나", "2가"]);
    this.expect("횟수가 같으면 경기 수가 적은 선수(승률이 낮아도)", order(twin("가", { wins: 6 }), twin("나", { games: 5, wins: 0 })), ["1나", "2가"]);
    this.expect("경기 수도 같으면 승률(팀 순위가 낮아도)", order(twin("가", { cls: high.cls }), twin("나", { cls: low.cls, wins: 4 })), ["1나", "2가"]);
    this.expect("승률도 같으면 팀 순위", order(twin("가", { cls: low.cls }), twin("나", { cls: high.cls })), ["1나", "2가"]);
    this.expect("네 가지가 모두 같으면 공동 순위", order(twin("가"), twin("나"), twin("다", { mvps: 1 })), ["1가", "1나", "3다"]);
    this.expect("비고에 가린 기준을 보여 줌", rule.rows([twin("가", { cls: high.cls })], base.tournament)[0].note, "6경기 · 승률 50% · 팀 " + high.rank + "위");
  }

  async streaks() {
    const scene = this.scene();
    const match = scene.of("L1_1", 1).match;
    const raw = Seed.fill(this.K).archive.m11;
    const count = (kills) => Array.from(this.K.ContestStreakCounter.of(Seed.replay(raw, kills), match.players) || ["없음"]);
    this.expect("쓰러지면 연속 킬이 끊김", count([[0, 3], [0, 4], [3, 0], [0, 3], [0, 4], [0, 5], [3, 1]]), [3, 0, 0, 1, 0, 0]);
    this.expect("같은 팀 처치는 세지 않음", count([[0, 1], [0, 3]]), [1, 0, 0, 0, 0, 0]);
    this.expect("처치가 하나도 없는 녹화는 못 읽은 것으로 둠", count([]), ["없음"]);
    const stranger = Seed.replay(raw); delete stranger.init.players.p0;
    this.expect("선수를 찾지 못한 녹화도 못 읽은 것으로 둠", this.K.ContestStreakCounter.of(stranger, match.players), null);
    const guest = Seed.replay(raw, [[0, 3], [0, 4]]); delete guest.init.players.p0.acct;
    this.expect("계정 번호가 없으면 이름으로 찾음", this.K.ContestStreakCounter.of(guest, match.players)[0], 2);

    const asked = [];
    const pack = (file) => new Response(new Blob([JSON.stringify(file)]).stream().pipeThrough(new CompressionStream("gzip"))).blob();
    let broken = true;
    const store = { download: async (key) => { asked.push(key); if (key === "m12" && broken) throw new Error("끊김"); return pack(Seed.replay(Seed.fill(this.K).archive[key])); } };
    const matches = scene.links.map((link) => link.match);
    matches[2].replay = false;
    const loader = new this.K.ContestStreakLoader(() => store, () => undefined);
    await loader.load(matches);
    this.expect("녹화가 있는 판만 한 번씩 읽음", [asked.length, asked.includes("m13")], [14, false]);
    this.expect("읽지 못한 판과 녹화 없는 판을 알려 줌", ["15경기 중 13경기 계산", "녹화 없음 1경기", "읽지 못함 1경기", "다시 읽기 (1경기)"].every((text) => loader.footHtml(matches).includes(text)), true);
    broken = false; asked.length = 0;
    await loader.load(matches);
    this.expect("다시 읽을 때는 못 읽은 판만", asked, ["m12"]);
    asked.length = 0;
    const reopened = new this.K.ContestStreakLoader(() => store, () => undefined);
    await reopened.load(matches);
    this.expect("한 번 계산한 판은 다시 받지 않음", asked.length, 0);
    const best = this.scene(undefined, reopened).title("한 경기 최다 연속 킬")[0];
    this.expect("연속 킬 타이틀에 값과 경기가 나옴", [/^\d+연속$/.test(best.value), /경기$/.test(best.note)], [true, true]);
  }

  printing() {
    const { links, tournament } = this.scene();
    links[0].match.replay = false;
    links[1].match = null;
    links[1].status = "missing";
    const now = new Date(2026, 11, 30);
    const titles = new this.K.ContestTitlesTab(() => undefined), chars = new this.K.ContestCharsTab(() => undefined);
    const care = "연결되지 않은 경기 1개";
    this.expect("타이틀 PDF 전에 빠진 기록을 알림", Array.from(titles.gapTexts(links)), [care, "연속 킬을 계산하지 않은 경기 13개 (연속 킬 카드의 버튼으로 계산)"]);
    this.expect("캐릭터 통계 PDF 전에 빠진 기록을 알림", Array.from(chars.gapTexts(links)), [care, "밴을 읽지 않은 경기 13개 (표 위의 버튼으로 읽기)"]);
    const titlesSheet = titles.sheet(links, tournament).html(now), charsSheet = chars.sheet(links, tournament).html(now);
    this.expect("두 PDF 모두 집계 경기 수를 적음", [titlesSheet, charsSheet].map((html) => html.includes("입력한 15경기 중 14경기 집계")), [true, true]);
    this.expect("타이틀 PDF 는 모든 타이틀을 담음", titlesSheet.split("<section>").length - 1, this.K.ContestTitleBook.TITLES.length);
    this.expect("캐릭터 통계 PDF 는 v7 에 있던 직업만 담음", this.K.TeamBattleRoleBook.ROLES.filter((role) => !charsSheet.includes("<td>" + role.name + "</td>")).map((role) => role.name), ["제라드", "베가", "유피테르", "빅터", "아레스"]);
    this.expect("두 PDF 모두 패치를 적음", [titlesSheet, charsSheet].map((html) => html.includes("v7 패치 · ")), [true, true]);
  }

  async chars() {
    const scene = this.scene();
    const patch = this.K.ContestPatch.of(scene.tournament);
    const matches = scene.links.map((link) => link.match);
    const lines = matches.flatMap((match) => match.players.map((line) => ({ line, match })));
    const knights = lines.filter(({ line }) => line.char === "knight");
    const wins = knights.filter(({ line, match }) => line.team === match.winner).length;
    const sum = (key) => knights.reduce((total, { line }) => total + line[key], 0);
    const empty = new this.K.ContestCharTally(matches, { bansOf: () => null }, patch);
    const knight = empty.rows().find((row) => row.role.id === "knight");
    this.expect("픽·승리·KDA 재료가 직접 센 값과 같음", [knight.picks, knight.wins, knight.kills, knight.deaths, knight.assists], [knights.length, wins, sum("kills"), sum("deaths"), sum("assists")]);
    this.expect("모든 직업 픽의 합은 경기 수 × 6", empty.rows().reduce((total, row) => total + row.picks, 0), matches.length * 6);
    this.expect("평균 피해와 MVP 점수", [knight.dmg.value(), knight.mvp.value()], [sum("dmg") / knights.length, knights.reduce((total, { line }) => total + this.K.TeamBattleScore.of(line), 0) / knights.length]);
    this.expect("진영 승리의 합은 경기 수", empty.blueWins + empty.redWins, matches.length);
    const untaken = this.scene((t, a) => { a.m11.p.forEach((line) => { line.length = 17; }); }).links.map((link) => link.match);
    const kept = untaken.flatMap((match) => match.players).filter((line) => line.char === "knight" && line.taken !== undefined);
    this.expect("받은 피해가 없는 판은 빼고 평균", new this.K.ContestCharTally(untaken, { bansOf: () => null }, patch).rows().find((row) => row.role.id === "knight").taken.value(), kept.reduce((total, line) => total + line.taken, 0) / kept.length);
    this.expect("녹화를 읽기 전에는 밴픽률을 비움", this.K.ContestCharTable.html(empty).includes("<b>-</b><small>(픽 " + knight.picks + " / 15)</small>"), true);

    const seed = Seed.fill(this.K), asked = [];
    const store = { download: async (key) => { asked.push(key); return new Response(new Blob([JSON.stringify(Seed.replay(seed.archive[key]))]).stream().pipeThrough(new CompressionStream("gzip"))).blob(); } };
    matches[0].replay = false;
    const loader = new this.K.ContestBanLoader(() => store, () => undefined);
    await loader.load(matches);
    const read = new this.K.ContestCharTally(matches, loader, patch);
    const row = (id) => read.rows().find((item) => item.role.id === id);
    this.expect("녹화를 읽은 판만 밴픽률에 셈", [asked.length, read.banGames, row("hunter").bans, row("knight").banKnownPicks], [14, 14, 14, matches.slice(1).flatMap((m) => m.players).filter((line) => line.char === "knight").length]);
    this.expect("밴만 된 직업의 밴픽률", this.K.ContestCharTable.html(read).includes("<b>100.0%</b><small>(밴 14 + 픽 0 / 14)</small>"), true);
    this.expect("경기 중 들어온 밴도 읽고 끝난 뒤 지워진 값은 무시", Array.from(this.K.ContestBanList.of({ init: {}, ev: [[0, "bans", { 0: "hunter", 1: "none" }], [9, "bans", null]] })), ["hunter"]);
    this.expect("직업 순서는 직업군 → 가나다", read.rows().slice(0, 3).map((item) => item.role.name), ["거신", "광전사", "기사"]);
  }

  patches() {
    const Patch = this.K.ContestPatch;
    const at = (createdAt) => Patch.of({ meta: { createdAt } });
    const v8 = Date.UTC(2026, 11, 30, 4, 46);
    this.expect("대회를 만든 때의 패치", [Seed.CREATED, v8 - 1, v8, 0].map((time) => at(time).label), ["v7", "v7", "v8", "v7"]);
    this.expect("패치마다 직업 수", [at(Seed.CREATED).roles().length, at(v8).roles().length], [29, 34]);
    const game = fs.readFileSync(path.join(__dirname, "..", "30.team-battle-arena.html"), "utf8");
    const newest = [...game.matchAll(/id: "v(\d+)", path: "teambattle\/patchstats/g)].map((found) => Number(found[1])).pop();
    this.expect("30번의 최신 패치가 대회 패치 표에 있음", Patch.LIST[Patch.LIST.length - 1].number, newest);
    const scene = this.scene((t, a) => { a.m11.p[0][4] = "ares"; });
    const tally = new this.K.ContestCharTally(scene.links.map((link) => link.match), { bansOf: () => ["vega"] }, at(Seed.CREATED));
    this.expect("그 패치에 없던 캐릭터는 표에서 빼고 알림", [tally.rows().some((row) => row.role.id === "ares"), this.K.ContestCharTable.outsideText(tally)], [false, "v7에 없던 캐릭터 기록(픽 1번, 밴 15번)은 표에서 뺐습니다."]);
  }

  async paging() {
    const all = Array.from({ length: 650 }, (_, i) => ["k" + i, Object.assign(Seed.match(Seed.CREATED + Math.floor(i / 2) * 1000, "1반", "2반", 5, 3))]);
    let reads = 0;
    const store = { readArchive: async (from, until, limit) => { reads++; return Object.fromEntries(all.filter(([, m]) => m.at >= from && (!until || m.at <= until)).slice(-limit)); } };
    const loader = new this.K.ContestArchiveLoader(store);
    await loader.load(Seed.CREATED);
    this.expect("나눠 읽어도 빠지는 판이 없음", [loader.matches().length, reads], [650, 3]);
    this.expect("대회를 만든 날 0시(한국)부터 읽음", this.K.ContestArchiveLoader.dayStartOf(Date.UTC(2026, 11, 28, 3)), Date.UTC(2026, 11, 27, 15));
  }

  async run() {
    this.finding();
    this.totals();
    this.extras();
    this.mvpTies();
    this.printing();
    this.patches();
    await this.streaks();
    await this.chars();
    await this.paging();
    this.failed.forEach((line) => console.log(" ✗ " + line));
    console.log("대회 타이틀 검사: 통과 " + this.passed + "건, 실패 " + this.failed.length + "건");
    if (this.failed.length) process.exit(1);
  }
}

new ContestTitlesCheck().run();
