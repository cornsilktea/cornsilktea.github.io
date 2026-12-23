/* 24번 방 규칙(자리·순위·점수·나감) 검사: node tools/turbo-check/room-unit.js */
const fs = require("fs"), path = require("path"), vm = require("vm");

class RoomCheck {
  constructor() {
    const file = path.join(__dirname, "../../games/24.turbo-lap/24.turbo-lap-room.js");
    Object.assign(this, vm.runInNewContext(fs.readFileSync(file, "utf8") + ";({TurboRoomRules,TurboSeats,TurboReferee,TurboRaceRoster,TurboLeaveWatch,TurboJudgeTurn})"));
    this.failed = 0; this.passed = 0;
  }
  is(name, got, want) { if (JSON.stringify(got) === JSON.stringify(want)) this.passed++; else { this.failed++; console.log("실패:", name, "\n  나온 값", JSON.stringify(got), "\n  바란 값", JSON.stringify(want)); } }
  line(id, seat, fin, prog = 1, more = {}) { return Object.assign({ id, nick: id, team: seat % 2 ? "right" : "left", seat, car: "", fin, prog }, more); }
  seats() {
    const p = (team, seat, joinedAt, bot) => ({ nickname: "x", team, seat, car: "", joinedAt, bot });
    let s = new this.TurboSeats({ a: p("left", 0, 1), b: p("right", 3, 2), w: p("spec", undefined, 3) });
    this.is("자리 순서", s.racers(), ["a", "b"]); this.is("빈자리", s.freeSeat(), 1); this.is("팀에 맞는 빈자리", s.freeSeat("left"), 2); this.is("관전", [s.watchers, s.hasWatcherRoom()], [["w"], false]);
    s = new this.TurboSeats({ late: p("left", 0, 5), early: p("left", 0, 1) });
    this.is("같은 자리는 먼저 온 사람", [s.at(0), s.at(2)], ["early", "late"]);
    s = new this.TurboSeats({ a: p("left", undefined, 1), b: p("right", undefined, 2) });
    this.is("자리 번호가 없는 예전 기록", [s.at(0), s.at(1)], ["a", "b"]);
    s = new this.TurboSeats(Object.fromEntries("abcde".split("").map((id, i) => [id, p("left", i < 4 ? i : 2, i)])));
    this.is("다섯째는 넘침", [s.racers(), s.overflow], [["a", "b", "c", "d"], ["e"]]);
    const make = (n, bots) => new this.TurboSeats(Object.fromEntries("abcd".slice(0, n).split("").map((id, i) => [id, p("left", i, i, i < bots)])));
    this.is("시작 조건", [make(1, 0).canStart("solo"), make(2, 0).canStart("solo"), make(2, 2).canStart("solo"), make(3, 0).canStart("team"), make(4, 3).canStart("team"), make(4, 4).canStart("team")], [false, true, false, false, true, false]);
  }
  ranks() {
    const { TurboReferee: R } = this, ids = lines => R.rank(lines).map(line => line.id).join("");
    this.is("완주 시간 순", ids([this.line("a", 0, 200), this.line("b", 1, 100), this.line("c", 2, 0, 0.9), this.line("d", 3, 0, 0.95)]), "badc");
    this.is("같은 시간은 마지막 구간", ids([this.line("a", 0, 100, 1, { lastLegAt: 50 }), this.line("b", 1, 100, 1, { lastLegAt: 40 })]), "ba");
    this.is("그것도 같으면 뒤에서 출발한 사람", ids([this.line("a", 0, 100, 1, { lastLegAt: 40 }), this.line("c", 2, 100, 1, { lastLegAt: 40 })]), "ca");
    this.is("나간 사람은 맨 뒤", ids([this.line("a", 0, 0, 0.9, { quit: 1 }), this.line("b", 1, 0, 0.1)]), "ba");
  }
  points() {
    const { TurboReferee: R } = this, orders = [];
    const mix = (rest, done) => { if (!rest.length) orders.push(done); rest.forEach((x, i) => mix(rest.filter((_, j) => j !== i), done.concat(x))); };
    mix([0, 1, 2, 3], []);
    let ties = 0, middle = 0;
    orders.forEach(order => { for (let finishers = 0; finishers <= 4; finishers++) {
      const lines = order.map((seat, i) => this.line("p" + seat, seat, i < finishers ? 100 + i : 0, 1 - i / 10)), ranked = R.rank(lines), verdict = R.judge("team", ranked, null, null);
      if (!verdict.winnerTeam) ties++;
      if (finishers === 4 && order[0] % 2 === order[3] % 2 && verdict.winnerTeam !== ranked[0].team) middle++;
    } });
    this.is("팀전 무승부 없음(모든 순서 × 완주 0~4명)", ties, 0); this.is("1·4등 팀은 진다", middle, 8);
    const ranked = R.rank([this.line("a", 0, 100), this.line("b", 1, 0, 0.9), this.line("c", 2, 0, 0.8), this.line("d", 3, 120)]);
    this.is("10초 안에 못 들어오면 0점", ranked.map(line => line.points), [10, 8, 0, 0]);
    this.is("아무도 못 들어오면 거리 순 점수", R.rank([0, 1, 2, 3].map(i => this.line("p" + i, i, 0, i / 10))).map(line => line.points), [10, 8, 6, 3]);
    this.is("개인전 1등 승리", R.judge("solo", ranked, null, null).winnerId, "a");
    this.is("상대 팀이 모두 나감", R.judge("team", ranked, "right", null).winnerTeam, "right");
    this.is("혼자 남음", R.judge("solo", R.rank([this.line("a", 0, 0, 0.5, { quit: 1 }), this.line("b", 1, 0, 0.1)]), null, "b"), { winnerTeam: null, winnerId: "b", walkover: true, score: { left: 0, right: 10 } });
  }
  leaving() {
    const watch = new this.TurboLeaveWatch(), racer = (id, seat, bot = false) => ({ id, team: seat % 2 ? "right" : "left", bot });
    watch.start([racer("a", 0), racer("b", 1), racer("c", 2), racer("d", 3)]);
    this.is("잠깐 끊김은 기다림", watch.look(["a", "b", "c"], 1000), { gone: [], waiting: true });
    this.is("돌아오면 없던 일", watch.look(["a", "b", "c", "d"], 5000), { gone: [], waiting: false });
    watch.look(["a", "b", "c"], 6000);
    this.is("8초 뒤 나간 것으로", watch.look(["a", "b", "c"], 14000), { gone: ["d"], waiting: false });
    watch.hearByes({ b: "right" });
    this.is("나가기를 누르면 바로", watch.look(["a", "c"], 14001).gone, ["b", "d"]);
    this.is("한 팀이 모두 나감", [watch.teamWalkover(["d"]), watch.teamWalkover(["b", "d"]), watch.teamWalkover(["a", "b", "c", "d"])], [null, "left", null]);
    this.is("개인전은 혼자 남을 때만", [watch.soloWalkover(["d"], ["a", "b"]), watch.soloWalkover(["b", "d"], ["a"])], [null, "a"]);
    watch.start([racer("a", 0), racer("x", 1, true), racer("y", 2, true), racer("z", 3, true)]);
    this.is("상대가 AI 뿐이면 부전승 없음", watch.teamWalkover([]), null);
  }
  roster() {
    const roster = new this.TurboRaceRoster();
    roster.note([this.line("a", 0, 0, 1.2), this.line("b", 1, 0, 1.9), this.line("c", 2, 5000, 2)], 2, 4000);
    this.is("마지막 구간 시각", [roster.lineOf("a").lastLegAt, roster.lineOf("b").lastLegAt], [0, 4000]);
    roster.note([this.line("a", 0, 0, 1.3), this.line("bot", 1, 0, 1.95, { standInFor: "b", bot: true })], 2, 6000);
    this.is("완주하고 나가면 기록 유지, 대신 달리는 AI 가 있으면 한 줄", roster.report(["a", "bot"]).map(line => [line.id, line.fin, line.quit || 0]), [["a", 0, 0], ["c", 5000, 0], ["bot", 0, 0]]);
    this.is("그냥 나가면 나감", roster.report(["bot"]).map(line => [line.id, line.quit || 0]), [["a", 1], ["c", 0], ["bot", 0]]);
  }
  judging() {
    const make = () => new this.TurboJudgeTurn(), at = (turn, over, order, now) => { turn.look(now); return turn.isMine(over, order, now); };
    const until = (order, limit, over = () => true) => { const turn = make(); for (let now = 0; now <= limit; now += 100) if (at(turn, over(now), order, now)) return now; return -1; };
    this.is("방장은 바로 판정", until(0, 1000), 0);
    this.is("방장이 멈추면 3초 뒤 다음 사람, 그다음은 1.5초씩 뒤", [until(1, 9000), until(2, 9000), until(3, 9000)], [3000, 4500, 6000]);
    this.is("순서를 모르면 판정 안 함", until(-1, 20000), -1);
    this.is("끝날 때가 아니면 다시 센다", until(1, 9000, now => now < 2000 || now >= 4000), 7000);
    const woken = make(); at(woken, false, 0, 0);
    this.is("멈췄다 깨어난 방장은 새 소식을 받을 때까지 기다림", [at(woken, true, 0, 20000), at(woken, true, 0, 21000), at(woken, true, 0, 21500)], [false, false, true]);
  }
  run() { this.judging(); this.seats(); this.ranks(); this.points(); this.leaving(); this.roster(); console.log("통과 " + this.passed + " · 문제 " + this.failed); process.exit(this.failed ? 1 : 0); }
}
new RoomCheck().run();
