/* 교사 화면의 학생별 상태(게임·매칭·밴픽·방·시간) 계산 검사. 먼저 npm run lan:build */
const fs = require("node:fs");
const path = require("node:path");
const { LanActivityReader, LanGameCatalog } = require("./lan-server/dist/student-activity");
const { LanRoster } = require("./lan-server/dist/roster");

class LanActivityUnit {
  static NOW = 1000000000;

  constructor() {
    this.failed = 0;
    this.catalog = new LanGameCatalog();
    this.catalog.add("30.team-battle", "팀 배틀 아레나", ["teambattle/rooms", "teambattle/parties", "matchQueue/teambattle"]);
    this.catalog.add("43.arena-chess", "아레나 체스", ["arenachess/rooms"]);
  }

  expect(label, actual, wanted) {
    const same = JSON.stringify(actual) === JSON.stringify(wanted);
    if (!same) this.failed++;
    console.log((same ? "통과 " : "실패 ") + label + (same ? "" : " → " + JSON.stringify(actual) + " (기대 " + JSON.stringify(wanted) + ")"));
  }

  reader(data, serverOffset = 0) {
    return new LanActivityReader({ read: (key) => data[key] ?? null, serverOffset }, this.catalog);
  }

  see(reader, source, at = 0) {
    const now = LanActivityUnit.NOW + at;
    const found = reader.readAll([{ connection: "a", page: "", place: "", paths: [], ...source }], now).get("a");
    return [found.game, found.phase, found.code, Math.floor((found.heldMs ?? now - found.since) / 1000)];
  }

  run() {
    const now = LanActivityUnit.NOW;
    const room = "teambattle/rooms/23981";
    const party = "teambattle/parties/38217";
    const at = (value) => this.reader({ [room]: value });
    const inRoom = { paths: [party, room + "/players", "matchQueue/teambattle"] };
    this.expect("게임중 시간·방 코드", this.see(at({ status: "playing", startAt: now - 72000 }), inRoom), ["팀 배틀 아레나", "play", "23981", 72]);
    this.expect("퍼즈한 시간 빼기", this.see(at({ status: "playing", startAt: now - 72000, pausedMs: 10000 }), inRoom)[3], 62);
    this.expect("퍼즈 중에는 멈춤", this.see(at({ status: "playing", startAt: now - 72000, pauseAt: now - 30000 }), inRoom)[3], 42);
    this.expect("시작 시각 전이면 곧 시작", this.see(at({ status: "playing", startAt: now + 3000 }), inRoom)[1], "soon");
    this.expect("노트북 시계가 달라도 같은 시간", this.see(this.reader({ [room]: { status: "playing", startAt: now + 5000 - 9000 } }, 5000), inRoom)[3], 9);
    this.expect("안쪽 판 시작 시각(38·32번)", [this.see(at({ status: "play", match: { startAt: now - 8000 } }), inRoom)[3], this.see(at({ status: "play", round: { startAt: now - 6000 } }), inRoom)[3]], [8, 6]);
    this.expect("대기실·결과", [this.see(at({ status: "lobby" }), inRoom)[1], this.see(at({ status: "roundEnd" }), inRoom)[1]], ["wait", "result"]);

    const data = { [room]: { status: "draft" }, [party]: { search: { since: now - 4000 } } };
    const reader = this.reader(data);
    this.expect("방이 팀 대기실보다 먼저", this.see(reader, inRoom), ["팀 배틀 아레나", "ban", "23981", 0]);
    this.expect("밴픽 시간은 바뀐 때부터", this.see(reader, inRoom, 15000)[3], 15);
    data[room] = null;
    this.expect("매칭 중 시간·코드", this.see(reader, inRoom, 0), ["팀 배틀 아레나", "match", "38217", 4]);
    data[party] = { members: 1 };
    this.expect("찾기 전에는 매칭 준비", this.see(reader, inRoom)[1], "ready");

    const chess = this.reader({ "arenachess/rooms/50001": { status: "play" } });
    this.see(chess, { paths: ["arenachess/rooms/50001"] });
    this.expect("시작 시각 없는 게임은 서버가 잼", this.see(chess, { paths: ["arenachess/rooms/50001"] }, 20000), ["아레나 체스", "play", "50001", 20]);

    const lobby = this.reader({});
    this.see(lobby, { place: "로비", page: "43.arena-chess.html" });
    this.expect("로비: 연 게임 이름과 머문 시간", this.see(lobby, { place: "로비", page: "43.arena-chess.html" }, 5000), ["아레나 체스", "lobby", "", 5]);
    this.expect("게임을 바꾸면 처음부터", this.see(lobby, { place: "로비", page: "30.team-battle-arena.html" }, 6000), ["팀 배틀 아레나", "lobby", "", 0]);
    this.expect("위치 글자로 대신", this.see(this.reader({}), { place: "대기방(코드 123)", page: "30.x.html" }), ["팀 배틀 아레나", "wait", "123", 0]);
    this.expect("목록·모르는 위치", [this.see(this.reader({}), { place: "목록" })[1], this.see(this.reader({}), { place: "확인 페이지" })[1]], ["list", "etc"]);

    this.checkRoster();
    this.checkTitles();
    console.log(this.failed ? this.failed + "건 실패" : "모두 통과");
    process.exit(this.failed ? 1 : 0);
  }

  checkRoster() {
    const roster = new LanRoster();
    roster.join("a", "uid1", "20101 가", "192.168.0.5");
    const activity = { game: "팀 배틀 아레나", phase: "play", code: "1", room: "r", since: Date.now() - 3000, heldMs: null };
    roster.follow(new Map([["a", activity]]));
    this.expect("접속 목록에 상태가 실림", roster.rows()[0].activity.seconds, 3);
    roster.leave("a");
    this.expect("끊긴 뒤에도 마지막 상태", [roster.rows()[0].level, roster.rows()[0].activity.phase], ["gone", "play"]);
  }

  checkTitles() {
    const games = path.join(__dirname, "..", "games");
    const missing = fs.readdirSync(games).filter((name) => {
      const file = path.join(games, name, "lan-routes.json");
      return fs.existsSync(file) && !JSON.parse(fs.readFileSync(file, "utf8")).title;
    });
    this.expect("모든 lan-routes.json 에 title", missing, []);
  }
}

new LanActivityUnit().run();
