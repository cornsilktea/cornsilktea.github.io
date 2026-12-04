// 사용: node tools/lan-ping-unit.js  (먼저 npm run lan:build)
// 교실 서버의 핑 정리(화면 꺼짐·늦은 응답), 원값·무응답초 열, 서버 부하 기록을 검사한다.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { LanRoster } = require("./lan-server/dist/roster");
const { LanPingLog } = require("./lan-server/dist/ping-log");
const { LanServerLoad } = require("./lan-server/dist/server-load");

class PingUnitCheck {
  constructor() {
    this.failed = 0;
  }

  ok(name, condition, detail) {
    if (!condition) this.failed++;
    console.log((condition ? "통과 " : "실패 ") + name + (detail === undefined ? "" : " — " + detail));
  }

  rosterRules() {
    const roster = new LanRoster();
    roster.join("c1", "u1", "10101가나다", "1.1.1.1");
    const now = Date.now();
    [30, 50, 40].forEach((ms) => roster.pong("c1", ms, now));
    let row = roster.rows()[0];
    this.ok("평소: 5개 중간값과 원값", row.ping === 40 && row.rawPing === 40 && row.level === "green", row.ping + "/" + row.rawPing);
    roster.where("c1", "목록", true);
    row = roster.rows()[0];
    this.ok("화면 꺼짐: 핑·원값 비움, 신호 gray", row.ping === null && row.rawPing === null && row.level === "gray");
    roster.pong("c1", 2500, now);
    this.ok("꺼진 동안 온 늦은 응답은 표본에 안 넣음", roster.rows()[0].ping === null);
    roster.where("c1", "목록", false);
    roster.pong("c1", 6000, now - 6000);
    this.ok("켜기 전에 보낸 핑의 늦은 응답은 버림", roster.rows()[0].ping === null && roster.rows()[0].rawPing === null);
    roster.pong("c1", 20, Date.now());
    row = roster.rows()[0];
    this.ok("켠 뒤 보낸 핑은 다시 표본이 됨", row.ping === 20 && row.rawPing === 20 && row.level === "green", row.ping + "/" + row.rawPing);
    this.ok("무응답 시간이 0에 가까움", row.silentMs < 1000, row.silentMs + "ms");
  }

  async logFiles() {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "lan-ping-unit-"));
    const roster = new LanRoster();
    roster.join("c1", "u1", "=수식", "1.1.1.1");
    roster.pong("c1", 33, Date.now());
    roster.join("c2", "u2", "학생둘", "1.1.1.2");
    roster.where("c2", "목록", true);
    const load = new LanServerLoad();
    load.timed(() => { const end = Date.now() + 5; while (Date.now() < end); });
    load.timed(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 300));
    new LanPingLog(directory, roster, load).write("1-1");
    const files = fs.readdirSync(directory).sort();
    this.ok("파일 두 개: ping·server", files.length === 2 && files[0].endsWith("_ping.csv") && files[1].endsWith("_server.csv"), files.join(", "));
    const ping = fs.readFileSync(path.join(directory, files[0]), "utf8").split("\r\n").filter(Boolean);
    this.ok("핑 머리줄에 원값·무응답초", ping[0].includes("원값ms") && ping[0].includes("무응답초"), ping[0]);
    this.ok("수식 막기 + 원값 33", ping[1].includes("'=수식") && ping[1].split(",")[5] === '"33"', ping[1]);
    this.ok("화면 꺼진 학생은 핑·원값 칸이 비어 있음", /,"",\"gray\",\"목록\",\"\",/.test(ping[2]), ping[2]);
    const server = fs.readFileSync(path.join(directory, files[1]), "utf8").split("\r\n").filter(Boolean);
    this.ok("서버 기록 한 줄: 접속수 2", server.length === 2 && server[1].split(",")[4] === '"2"', server[1]);
    this.ok("서버 지연·CPU 는 숫자", server[1].split(",").slice(1, 4).every((cell) => Number.isFinite(Number(cell.replace(/"/g, "")))), server[1]);
    const cells = server[1].split(",").map((cell) => Number(cell.replace(/"/g, "")));
    this.ok("처리 시간 열: 99%·최대·GC 가 숫자이고 최대는 3ms 이상", server[0].includes("처리최대ms") && cells.slice(5, 8).every(Number.isFinite) && cells[6] >= 3, server[1]);
    fs.rmSync(directory, { recursive: true, force: true });
  }

  async run() {
    this.rosterRules();
    await this.logFiles();
    console.log(this.failed ? this.failed + "개 실패" : "모두 통과");
    process.exit(this.failed ? 1 : 0);
  }
}

new PingUnitCheck().run();
