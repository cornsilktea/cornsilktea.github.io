const http = require("node:http");
const path = require("node:path");
const crypto = require("node:crypto");
const { LanClock } = require("./lan-server/dist/clock.js");
const { LanSharedTree } = require("./lan-server/dist/shared-tree.js");
const { LanDataRelay } = require("./lan-server/dist/data-relay.js");
const { LanRoutes, LanStudentGuard } = require("./lan-server/dist/access.js");
const { LanSchoolPolicy, LanTokenVerifier } = require("./lan-server/dist/id-token.js");
const { LanRoster } = require("./lan-server/dist/roster.js");

const ROOT = path.join(__dirname, "..");

class FakeGoogle {
  constructor() {
    this.pair = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    this.server = http.createServer((request, response) => {
      response.end(JSON.stringify({ k1: this.pair.publicKey.export({ type: "spki", format: "pem" }) }));
    });
  }

  async start() {
    await new Promise((resolve) => this.server.listen(0, "127.0.0.1", resolve));
    process.env.LAN_CERT_URL = "http://127.0.0.1:" + this.server.address().port;
  }

  token(changes = {}, key = this.pair.privateKey) {
    const now = Math.floor(Date.now() / 1000);
    const claims = { aud: "cornsilktea", iss: "https://securetoken.google.com/cornsilktea", sub: "student1", iat: now - 10, exp: now + 3600, email: "s1@dongma.sen.ms.kr", email_verified: true, name: "10101 가나다", ...changes };
    const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const body = part({ alg: "RS256", kid: "k1" }) + "." + part(claims);
    return body + "." + crypto.sign("RSA-SHA256", Buffer.from(body), key).toString("base64url");
  }
}

class LanAuthCheck {
  constructor() {
    this.failures = 0;
  }

  expect(name, actual, wanted) {
    const same = JSON.stringify(actual) === JSON.stringify(wanted);
    if (!same) this.failures++;
    console.log((same ? "통과 " : "실패 ") + name + (same ? "" : " 기대 " + JSON.stringify(wanted) + " 실제 " + JSON.stringify(actual)));
  }

  async tokens() {
    const google = new FakeGoogle();
    await google.start();
    const policy = new LanSchoolPolicy(ROOT);
    this.expect("로그인 설정 읽기", [policy.domain, policy.projectId, policy.adminUids.length], ["dongma.sen.ms.kr", "cornsilktea", 2]);
    const verifier = new LanTokenVerifier(policy, new LanClock());
    const accept = async (token) => verifier.verify(token).then((id) => [id.uid, id.name, id.teacher], (error) => error.message);
    this.expect("학교 계정 통과", await accept(google.token()), ["student1", "10101 가나다", false]);
    this.expect("교사 계정은 도메인 예외", await accept(google.token({ sub: policy.adminUids[0], email: "t@gmail.com" })), [policy.adminUids[0], "10101 가나다", true]);
    this.expect("다른 도메인 거부", await accept(google.token({ email: "x@gmail.com" })), "학교 계정이 아님");
    this.expect("이메일 미확인 거부", await accept(google.token({ email_verified: false })), "학교 계정이 아님");
    this.expect("만료 거부", await accept(google.token({ exp: Math.floor(Date.now() / 1000) - 1 })), "로그인 시간이 만료됨");
    this.expect("다른 프로젝트 거부", await accept(google.token({ aud: "other" })), "다른 프로젝트의 로그인");
    const forged = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
    this.expect("위조 서명 거부", await accept(google.token({}, forged)), "서명이 맞지 않음");
    google.server.close();
  }

  paths() {
    const shared = new LanSharedTree(ROOT);
    const routes = new LanRoutes(ROOT, shared);
    const relay = new LanDataRelay(shared, new LanClock());
    const open = (teacher) => {
      const inbox = [];
      const session = relay.join((message) => inbox.push(message), new LanStudentGuard(routes, teacher));
      let id = 0;
      const send = (message) => {
        inbox.length = 0;
        session.receive({ t: "db", id: ++id, ...message });
        return inbox.find((reply) => reply.op === "ack" || reply.op === "result" || reply.op === "denied" || reply.op === "snapshot");
      };
      return { write: (writes) => !send({ op: "write", writes }).error, send };
    };
    const student = open(false);
    const teacher = open(true);
    this.expect("방 경로 쓰기 허용", student.write([["teambattle/rooms/1", { status: "lobby" }]]), true);
    this.expect("대기열 경로 허용", student.write([["matchQueue/teambattle/2", { at: 1 }]]), true);
    this.expect("통계 경로 쓰기 거부", student.write([["teambattle/patchstats/v7", { matches: 1 }]]), false);
    this.expect("허용·비허용이 섞이면 모두 거부", [student.write([["teambattle/rooms/1/map", "a"], ["users/x", 1]]), relay.tree.get("teambattle/rooms/1/map")], [false, null]);
    this.expect("통계 경로 읽기 거부", student.send({ op: "get", path: "users/x" }).error !== undefined, true);
    this.expect("상위 경로 구독 거부", student.send({ op: "sub", path: "teambattle" }).op, "denied");
    this.expect("학생의 퍼즈 거부", student.write([["teambattle/rooms/1/pauseAt", 5]]), false);
    this.expect("방 통째 쓰기에 끼운 퍼즈 거부", student.write([["teambattle/rooms/1", { status: "playing", pauseAt: 5 }]]), false);
    this.expect("상위 transaction 으로 끼운 퍼즈 거부", student.send({ op: "cas", path: "teambattle/rooms/2", expect: null, value: { resumeAt: 9 } }).error !== undefined, true);
    this.expect("학생의 퍼즈 값 비우기는 허용", student.write([["teambattle/rooms/1/pauseAt", null]]), true);
    this.expect("교사 퍼즈 허용", teacher.write([["teambattle/rooms/1/pauseAt", 5]]), true);
    this.expect("퍼즈 중에도 학생의 다른 쓰기 허용", student.write([["teambattle/rooms/1/status", "playing"]]), true);
    this.expect("퍼즈 중 방 전체 갱신(값 그대로) 허용", student.write([["teambattle/rooms/1", { status: "ended", pauseAt: 5 }]]), true);
  }

  async roster() {
    const roster = new LanRoster();
    roster.join("a", "a", "10101 가");
    roster.join("b", "b", "10102 나");
    [30, 35, 500, 32, 31].forEach((ms) => roster.pong("a", ms));
    [60, 70, 65].forEach((ms) => roster.pong("b", ms));
    this.expect("핑은 최근 5개의 중간값, 색", roster.rows().map((row) => [row.ping, row.level]), [[32, "green"], [65, "orange"]]);
    roster.where("a", "방 12345", true);
    roster.leave("b");
    this.expect("화면 꺼짐은 회색, 나가면 끊김으로 남김", roster.rows().map((row) => [row.level, row.place]), [["gray", "방 12345"], ["gone", ""]]);
    roster.join("a:tab2", "a", "10101 가");
    roster.where("a:tab2", "게임", false);
    this.expect("한 학생의 연결이 여럿이면 보이는 쪽 한 줄", roster.rows().map((row) => [row.uid, row.place]), [["a", "게임"], ["b", ""]]);
    roster.leave("a:tab2");
    const realNow = Date.now;
    Date.now = () => realNow() + 61000;
    this.expect("끊김은 1분 뒤 사라짐", roster.rows().map((row) => row.uid), ["a"]);
    Date.now = realNow;
  }

  async run() {
    await this.tokens();
    this.paths();
    await this.roster();
    console.log(this.failures ? "실패 " + this.failures + "건" : "모두 통과");
    process.exit(this.failures ? 1 : 0);
  }
}

new LanAuthCheck().run();
