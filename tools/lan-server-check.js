const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const { PeerConnection, cleanup } = require("node-datachannel");

class MockFirebase {
  constructor() {
    this.pair = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    this.tree = {};
    this.watchers = [];
    this.validAuth = "";
    this.renewals = [];
    this.server = http.createServer((request, response) => this.handle(request, response));
  }

  listen() {
    return new Promise((resolve) => this.server.listen(0, "127.0.0.1", () => resolve(this.server.address().port)));
  }

  get(parts) {
    return parts.reduce((node, key) => (node && node[key] !== undefined ? node[key] : null), this.tree);
  }

  set(parts, value) {
    let node = this.tree;
    parts.slice(0, -1).forEach((key) => (node = node[key] = node[key] || {}));
    const last = parts[parts.length - 1];
    if (value === null) delete node[last];
    else node[last] = value;
    this.watchers.forEach((watcher) => watcher.write("event: put\ndata: {}\n\n"));
  }

  token(uid) {
    const now = Math.floor(Date.now() / 1000);
    const claims = { aud: "cornsilktea", iss: "https://securetoken.google.com/cornsilktea", sub: uid, iat: now, exp: now + 600, email: "a@dongma.sen.ms.kr", email_verified: true, name: "10101 가나다" };
    const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const body = part({ alg: "RS256", kid: "k1" }) + "." + part(claims);
    return body + "." + crypto.sign("RSA-SHA256", Buffer.from(body), this.pair.privateKey).toString("base64url");
  }

  renew(request, response) {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      const used = new URLSearchParams(body).get("refresh_token");
      this.renewals.push(used);
      const good = used.startsWith("good");
      response.writeHead(good ? 200 : 400, { "Content-Type": "application/json" });
      response.end(JSON.stringify(good ? { id_token: this.renewed, refresh_token: used + "+", expires_in: "3600" } : { error: { message: "INVALID_REFRESH_TOKEN" } }));
    });
  }

  handle(request, response) {
    if (request.url === "/certs") {
      response.end(JSON.stringify({ k1: this.pair.publicKey.export({ type: "spki", format: "pem" }) }));
      return;
    }
    if (request.url === "/renew") {
      this.renew(request, response);
      return;
    }
    const auth = new URL(request.url, "http://x").searchParams.get("auth");
    if (this.validAuth && auth !== this.validAuth) {
      response.writeHead(401);
      response.end('{"error":"Auth token is expired"}');
      return;
    }
    const parts = new URL(request.url, "http://x").pathname.replace(/\.json$/, "").split("/").filter(Boolean);
    if (request.headers.accept === "text/event-stream") {
      if (this.refuseStream) {
        response.writeHead(401);
        response.end('{"error":"Permission denied"}');
        return;
      }
      response.writeHead(200, { "Content-Type": "text/event-stream" });
      response.write("event: put\ndata: {}\n\n");
      this.watchers.push(response);
      return;
    }
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      if (request.method === "PUT") this.set(parts, JSON.parse(body));
      if (request.method === "DELETE") this.set(parts, null);
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(request.method === "GET" ? this.get(parts) : JSON.parse(body || "null")));
    });
  }
}

class FakeTablet {
  constructor() {
    this.connection = new PeerConnection("tablet", { iceServers: [] });
    this.samples = [];
    this.loadReceived = 0;
    this.goReceived = 0;
  }

  async connect(exchange) {
    const offer = await new Promise((resolve) => {
      this.connection.onGatheringStateChange((state) => state === "complete" && resolve(this.connection.localDescription().sdp));
      this.channel = this.connection.createDataChannel("lan");
    });
    const opened = new Promise((resolve, reject) => {
      this.channel.onOpen(resolve);
      setTimeout(() => reject(new Error("open timeout")), 10000);
    });
    this.channel.onMessage((data) => {
      const message = JSON.parse(String(data));
      if (message.t === "db" && this.database) this.database.receive(message);
      if (message.t === "auth" && this.onAuth) this.onAuth(message);
      if (message.t === "ping") this.send({ t: "pong", at: message.at });
      if (message.t === "q") this.samples.push(Date.now() - message.at);
      if (message.t === "l") this.loadReceived++;
      if (message.t === "go") this.goReceived++;
    });
    this.connection.setRemoteDescription(await exchange(offer), "answer");
    await opened;
  }

  openDatabase() {
    const source = ["lan-tree.js", "lan-database.js"].map((file) => fs.readFileSync(path.join(__dirname, "..", "common", file), "utf8")).join("\n");
    const context = vm.createContext({ setTimeout, setInterval, clearInterval });
    const types = vm.runInContext(source + "\n;({ LanDatabase })", context);
    this.database = new types.LanDatabase();
    this.database.attach({ send: (message) => this.send(message) });
    return this.database;
  }

  login(token) {
    return new Promise((resolve) => {
      this.onAuth = resolve;
      this.send({ t: "auth", token });
    });
  }

  send(message) {
    this.channel.sendMessage(JSON.stringify(message));
  }
}

class LanServerCheck {
  constructor() {
    this.failures = 0;
    this.port = 18787;
    this.results = fs.mkdtempSync(path.join(os.tmpdir(), "lan-check-"));
    this.base = "http://localhost:" + this.port;
  }

  expect(name, condition, detail = "") {
    if (!condition) this.failures++;
    console.log((condition ? "통과 " : "실패 ") + name + (detail ? " — " + detail : ""));
  }

  async post(route, body, origin = this.base) {
    const response = await fetch(this.base + route, { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }

  async state() {
    return (await fetch(this.base + "/api/state")).json();
  }

  pause(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async run() {
    const mock = new MockFirebase();
    const mockPort = await mock.listen();
    const server = spawn("node", [path.join(__dirname, "lan-server", "dist", "main.js")], {
      env: { ...process.env, LAN_PORT: String(this.port), LAN_UDP_PORT: "18788", LAN_NO_OPEN: "1", LAN_RESULTS: this.results, LAN_DB_URL: "http://127.0.0.1:" + mockPort, LAN_CERT_URL: "http://127.0.0.1:" + mockPort + "/certs", LAN_TOKEN_URL: "http://127.0.0.1:" + mockPort + "/renew" },
      stdio: "inherit"
    });
    try {
      await this.pause(1500);
      await this.checkGuards();
      await this.checkFirebaseSignal(mock);
      await this.checkLoad();
      await this.checkStop(mock);
      await this.checkRefusedStream(mock);
      await this.checkContest(mock);
      await this.checkRenewal(mock);
    } finally {
      server.kill();
      cleanup();
      mock.server.closeAllConnections();
      mock.server.close();
      fs.rmSync(this.results, { recursive: true, force: true });
    }
    console.log(this.failures ? "실패 " + this.failures + "건" : "모두 통과");
    process.exit(this.failures ? 1 : 0);
  }

  async checkGuards() {
    const foreign = await this.post("/api/start", { klass: "1-1", token: "t" }, "https://example.com");
    this.expect("다른 사이트의 요청 거부", foreign.status === 403);
    const lan = Object.values(os.networkInterfaces()).flat().find((item) => item.family === "IPv4" && !item.internal);
    if (lan) {
      const remote = await fetch("http://" + lan.address + ":" + this.port + "/api/state");
      this.expect("교사 기능은 노트북 자신만", remote.status === 403, String(remote.status));
      const page = await fetch("http://" + lan.address + ":" + this.port + "/tools/lan-check.html");
      this.expect("확인 페이지는 망 안에서 열림", page.status === 200, lan.address);
    }
    const secret = await fetch(this.base + "/package.json");
    this.expect("목록에 없는 파일은 주지 않음", secret.status === 404);
  }

  async checkFirebaseSignal(mock) {
    const started = await this.post("/api/start", { klass: "1-1", token: "t" });
    this.expect("교실 확인 켜기", started.status === 200 && started.body.klass === "1-1");
    this.expect("서버 알림 기록", !!mock.get(["lan", "1-1", "server"]) && !!mock.get(["portal", "classes", "1-1", "_lan"]));
    const tablet = new FakeTablet();
    await tablet.connect(async (offer) => {
      mock.set(["lan", "1-1", "signal", "uid1", "d1"], { id: "a1", offer });
      for (let i = 0; i < 50; i++) {
        await this.pause(100);
        const answer = mock.get(["lan", "1-1", "signal", "uid1", "d1", "answer"]);
        if (answer) return answer.sdp;
      }
      throw new Error("no answer");
    });
    tablet.send({ t: "p", at: Date.now() });
    await this.pause(300);
    this.expect("Firebase 신호 교환으로 연결·핑", tablet.samples.length === 1, tablet.samples[0] + "ms");
    const wrong = await tablet.login(mock.token("someone-else"));
    this.expect("남의 로그인 정보 거부", wrong.ok === false, wrong.reason);
    const right = await tablet.login(mock.token("uid1"));
    this.expect("학교 계정 로그인 확인", right.ok === true, right.name);
    tablet.send({ t: "where", place: "방 12345", hidden: false });
    await this.pause(4500);
    const student = (await this.state()).students[0];
    this.expect("접속 목록: 이름·핑·위치·색", !!student && student.name === "10101 가나다" && student.ping !== null && student.place === "방 12345" && student.level === "green", JSON.stringify(student));
    const database = tablet.openDatabase();
    const big = "x".repeat(30000);
    await database.ref("teambattle/rooms/12345").set({ status: "lobby", note: big, at: { ".sv": "timestamp" } });
    const note = (await database.ref("teambattle/rooms/12345/note").once("value")).val();
    this.expect("실제 WebRTC 로 방 자료 쓰고 읽기(30KB)", note === big);
    const stranger = new FakeTablet();
    await stranger.connect(async (offer) => (await this.post("/api/direct/offer", { id: "stranger", sdp: offer })).body.sdp);
    let answered = false;
    stranger.openDatabase().ref("teambattle/rooms/12345/status").once("value").then(() => (answered = true));
    await this.pause(500);
    this.expect("직접 확인 연결은 자료를 못 읽음", !answered);
    const denied = await database.ref("users/uid1/x").set(1).then(() => "허용", () => "거부");
    this.expect("목록 밖 경로 쓰기 거부(WebRTC)", denied === "거부");
    database.detach();
    stranger.database.detach();
    stranger.connection.close();
    await this.pause(1000);
    mock.set(["lan", "1-1", "report", "uid1"], { ok: true, name: "=시험", klass: "1-1", mode: "pages", avg: 9, p95: 12, max: 20, sent: 80, lost: 0 });
    await this.pause(500);
    const state = await this.state();
    this.expect("결과 모으기", state.summary.ok === 1 && state.rows[0].avg === 9);
    this.expect("기기 IP·대역 기록", !!state.rows[0].ip && !!state.rows[0].band, state.rows[0].ip + " " + state.rows[0].band);
    const csv = fs.readFileSync(state.file, "utf8");
    this.expect("CSV 저장·수식 막기", csv.includes("\"'=시험\""));
  }

  async checkLoad() {
    const tablets = Array.from({ length: 30 }, () => new FakeTablet());
    await Promise.all(tablets.map((tablet, index) => tablet.connect(async (offer) => (await this.post("/api/direct/offer", { id: "t" + String(index).padStart(6, "0"), sdp: offer })).body.sdp)));
    const go = await this.post("/api/go", { loadMs: 33 });
    this.expect("30대 동시 연결 + 동시 측정 신호", go.body.started === 31, "연결 " + go.body.started + "대");
    for (let step = 0; step < 40; step++) {
      tablets.forEach((tablet) => {
        tablet.send({ t: "p", at: Date.now() });
        tablet.send({ t: "l", pad: "x".repeat(140) });
      });
      await this.pause(33);
    }
    await this.pause(500);
    const samples = tablets.flatMap((tablet) => tablet.samples).sort((a, b) => a - b);
    this.expect("부하 중 핑 유실 없음", samples.length === 1200, samples.length + "/1200, 중간 " + samples[600] + "ms, 최대 " + samples[samples.length - 1] + "ms");
    const received = tablets.map((tablet) => tablet.loadReceived);
    this.expect("같은 묶음(6명)에게만 중계", Math.max(...received) === 200 && received.every((count) => count % 40 === 0), received.join(","));
  }

  async checkRefusedStream(mock) {
    mock.refuseStream = true;
    await this.post("/api/start", { klass: "1-1", token: "t" });
    const tablet = new FakeTablet();
    await tablet.connect(async (offer) => {
      mock.set(["lan", "1-1", "signal", "uid9", "d9"], { id: "z9", offer });
      for (let i = 0; i < 80; i++) {
        await this.pause(100);
        const answer = mock.get(["lan", "1-1", "signal", "uid9", "d9", "answer"]);
        if (answer) return answer.sdp;
      }
      throw new Error("no answer");
    });
    const state = await this.state();
    this.expect("실시간 읽기가 401 이어도 직접 읽어 연결", state.connected === 1 && state.error.includes("401"), state.error);
    await this.post("/api/stop", {});
  }

  async checkContest(mock) {
    mock.refuseStream = false;
    const started = await this.post("/api/start", { klass: "contest", token: "t" });
    this.expect("대회서버로 켜기", started.status === 200 && started.body.klass === "contest" && !!mock.get(["portal", "classes", "contest", "_lan"]), JSON.stringify(started.body.error));
    await this.post("/api/stop", {});
    this.expect("대회서버 끄면 알림 삭제", !mock.get(["portal", "classes", "contest", "_lan"]));
  }

  async checkRenewal(mock) {
    mock.renewed = mock.token("teacher");
    mock.validAuth = mock.renewed;
    const expired = await this.post("/api/start", { klass: "1-1", token: "old", refresh: "good1" });
    this.expect("401 이면 서버가 직접 갱신해 다시 보냄", expired.status === 200 && !expired.body.error && mock.renewals.join() === "good1", JSON.stringify([expired.body.error, mock.renewals]));
    this.expect("상태에 갱신 정보를 내보내지 않음", !JSON.stringify(await this.state()).includes("good1"));
    await this.post("/api/stop", {});
    mock.validAuth = "";
    mock.renewals = [];
    const soon = "x." + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 60 })).toString("base64url") + ".x";
    await this.post("/api/start", { klass: "1-1", token: soon, refresh: "good2" });
    this.expect("만료 5분 전이면 미리 갱신", mock.renewals.join() === "good2", mock.renewals.join());
    await this.post("/api/stop", {});
    mock.renewals = [];
    mock.validAuth = "nobody";
    const refused = await this.post("/api/start", { klass: "1-1", token: "old", refresh: "bad" });
    this.expect("갱신도 거절되면 켜지 않고 알림", refused.status === 500 && mock.renewals.join() === "bad", JSON.stringify(refused.body));
    const without = await this.post("/api/start", { klass: "1-1", token: "old" });
    this.expect("끈 뒤에는 갱신 정보를 버림", without.status === 500 && mock.renewals.length === 1, mock.renewals.join());
    mock.validAuth = "";
  }

  async checkStop(mock) {
    await this.post("/api/stop", {});
    this.expect("끄면 Firebase 자료 지움", mock.get(["lan", "1-1"]) === null && mock.get(["portal", "classes", "1-1", "_lan"]) === null);
    this.expect("끄면 연결 모두 닫음", (await this.state()).connected === 0);
  }
}

new LanServerCheck().run();
