/* 교실 서버 부하 재현 (2026-12-18)
   실제 수업 기록(11시 56분, 41명 접속 때 서버 CPU 100%)을 태블릿 없이 다시 만들기 위한 도구.
   진짜 교실 서버(tools/lan-server/dist/main.js)를 따로 띄우고, 가짜 학생을 실제 태블릿과 같은 방식
   (WebRTC 데이터 채널 → 로그인 토큰 → 방 구독 → 50ms 마다 자기 상태 쓰기, 1초마다 있는 곳 알림, 핑 응답)으로 붙인다.
   Firebase 는 가짜(이 파일의 LanLoadMockSite)라서 인터넷을 쓰지 않는다.

   사용법: node tools/lan-load-lab.js [학생 수 단계=10,20,30,40] [방 인원=8] [단계별 측정 초=20]
   결과: 단계마다 서버 CPU·처리 시간 표, 마지막 단계의 CPU 기록(무거운 함수 순위). 기록 원본은 .claude/lan-load/ */

const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { fork } = require("node:child_process");

class LanLoadSettings {
  static ROOT = path.join(__dirname, "..");
  static OUT = path.join(LanLoadSettings.ROOT, ".claude", "lan-load");
  static SITE_PORT = 8791;
  static SERVER_PORT = 28787;
  static SERVER_UDP_PORT = 28788;
  static KLASS = "1-1";
  static ROOM_ROOT = "teambattle/rooms";
  static SEND_MS = 50;
  static WHERE_MS = 1000;
  static EVENT_MS = 700;
  static SETTLE_MS = 8000;
  static STATE_FIELDS = 40;

  constructor(argv) {
    this.steps = String(argv[2] || "10,20,30,40").split(",").map(Number).filter((n) => n > 0);
    this.roomSize = Number(argv[3]) || 8;
    this.measureMs = (Number(argv[4]) || 20) * 1000;
  }
}

class LanLoadMockSite {
  constructor(port) {
    this.port = port;
    this.base = "http://localhost:" + port;
    this.tree = {};
    this.watchers = [];
    this.pair = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  }

  token(uid) {
    const now = Math.floor(Date.now() / 1000);
    const claims = { aud: "cornsilktea", iss: "https://securetoken.google.com/cornsilktea", sub: uid, iat: now, exp: now + 3600, email: uid + "@dongma.sen.ms.kr", email_verified: true, name: "10" + uid.replace(/\D/g, "").padStart(3, "0") + " 부하" };
    const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const body = part({ alg: "RS256", kid: "k1" }) + "." + part(claims);
    return body + "." + crypto.sign("RSA-SHA256", Buffer.from(body), this.pair.privateKey).toString("base64url");
  }

  get(parts) {
    return parts.reduce((node, key) => (node && node[key] !== undefined ? node[key] : null), this.tree);
  }

  set(parts, value) {
    let node = this.tree;
    parts.slice(0, -1).forEach((key) => (node = node[key] = node[key] || {}));
    if (value === null) delete node[parts[parts.length - 1]];
    else node[parts[parts.length - 1]] = value;
    this.watchers.forEach((watcher) => watcher.write("event: put\ndata: {}\n\n"));
  }

  handle(request, response) {
    const url = new URL(request.url, this.base);
    if (url.pathname === "/certs") return response.end(JSON.stringify({ k1: this.pair.publicKey.export({ type: "spki", format: "pem" }) }));
    if (url.pathname === "/renew") {
      response.statusCode = 400;
      return response.end("{}");
    }
    if (!url.pathname.startsWith("/db/")) {
      response.statusCode = 404;
      return response.end();
    }
    const parts = decodeURIComponent(url.pathname.slice(4)).replace(/\.json$/, "").split("/").filter(Boolean);
    if (request.headers.accept === "text/event-stream") {
      response.writeHead(200, { "Content-Type": "text/event-stream" });
      response.write("event: put\ndata: {}\n\n");
      this.watchers.push(response);
      return;
    }
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      if (request.method === "PUT") this.set(parts, JSON.parse(body.replace(/{".sv":"timestamp"}/g, String(Date.now()))));
      if (request.method === "DELETE") this.set(parts, null);
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify(request.method === "GET" ? this.get(parts) : JSON.parse(body || "null")));
    });
  }

  listen() {
    return new Promise((resolve) => http.createServer((request, response) => this.handle(request, response)).listen(this.port, resolve));
  }
}

class LanFakeStudent {
  static channelKit = null;

  constructor(site, index, room, slot) {
    this.site = site;
    this.uid = "load" + index;
    this.room = room;
    this.slot = slot;
    this.nextId = 1;
    this.received = 0;
    this.latencies = [];
    this.timers = [];
  }

  static kit() {
    if (!LanFakeStudent.channelKit) LanFakeStudent.channelKit = require(path.join(LanLoadSettings.ROOT, "node_modules", "node-datachannel"));
    return LanFakeStudent.channelKit;
  }

  async connect() {
    const kit = LanFakeStudent.kit();
    this.connection = new kit.PeerConnection(this.uid, { iceServers: [] });
    const gathered = new Promise((resolve) => this.connection.onGatheringStateChange((state) => state === "complete" && resolve()));
    this.channel = this.connection.createDataChannel("lan", { ordered: true });
    const opened = new Promise((resolve) => this.channel.onOpen(resolve));
    await Promise.race([gathered, this.until(() => this.connection.gatheringState() === "complete")]);
    const offer = { id: crypto.randomBytes(6).toString("hex"), sdp: this.connection.localDescription().sdp };
    const slotUrl = this.site.base + "/db/lan/" + LanLoadSettings.KLASS + "/signal/" + this.uid + "/d1";
    await fetch(slotUrl + ".json", { method: "PUT", body: JSON.stringify({ id: offer.id, offer: offer.sdp }) });
    const answer = await this.waitForAnswer(slotUrl, offer.id);
    this.connection.setRemoteDescription(answer, "answer");
    await opened;
    const signedIn = new Promise((resolve) => (this.onSignedIn = resolve));
    this.channel.onMessage((text) => this.receive(String(text)));
    this.send({ t: "auth", token: this.site.token(this.uid) });
    await signedIn;
    await fetch(slotUrl + ".json", { method: "DELETE" });
  }

  async until(check) {
    while (!check()) await new Promise((resolve) => setTimeout(resolve, 50));
  }

  async waitForAnswer(slotUrl, id) {
    for (let tries = 0; tries < 100; tries++) {
      const answer = await (await fetch(slotUrl + "/answer.json")).json();
      if (answer && answer.id === id) return answer.sdp;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    throw new Error(this.uid + " 응답 없음");
  }

  receive(text) {
    this.received++;
    const message = JSON.parse(text);
    if (message.t === "b") message.m.forEach((inner) => this.handle(inner));
    else this.handle(message);
  }

  handle(message) {
    if (message.t === "auth" && message.ok) this.onSignedIn();
    else if (message.t === "ping") this.send({ t: "pong", at: message.at });
    else if (message.t === "db" && message.op === "data") this.measure(message.writes || []);
  }

  measure(writes) {
    const now = Date.now();
    writes.forEach(([, value]) => {
      const stamp = typeof value === "string" ? /,t(\d+)$/.exec(value) : null;
      if (stamp) this.latencies.push(now - Number(stamp[1]));
    });
  }

  takeMeasures() {
    const taken = { received: this.received, latencies: this.latencies };
    this.received = 0;
    this.latencies = [];
    return taken;
  }

  send(message) {
    if (this.channel.isOpen()) this.channel.sendMessage(JSON.stringify(message));
  }

  roomPath() {
    return LanLoadSettings.ROOM_ROOT + "/R" + this.room;
  }

  write(writes) {
    this.send({ t: "db", op: "write", id: this.nextId++, writes });
  }

  play() {
    this.send({ t: "db", op: "sub", path: this.roomPath() });
    this.write([[this.roomPath() + "/players/" + this.uid, { team: this.slot % 2 ? "b" : "a", slot: this.slot, nick: "부하" }]]);
    const jitter = Math.random() * LanLoadSettings.SEND_MS;
    setTimeout(() => this.every(LanLoadSettings.SEND_MS, () => this.write([[this.roomPath() + "/st/" + (this.slot % 2 ? "b" : "a") + this.slot, this.packedState()]])), jitter);
    this.every(LanLoadSettings.WHERE_MS, () => this.send({ t: "where", place: "game:R" + this.room, hidden: false }));
    this.every(LanLoadSettings.EVENT_MS, () => this.write([[this.roomPath() + "/ev/" + this.uid + "-" + this.nextId, { k: "hit", by: this.uid, x: Math.round(Math.random() * 2000), y: Math.round(Math.random() * 1200), at: Date.now() }]]));
  }

  every(ms, action) {
    this.timers.push(setInterval(action, ms));
  }

  packedState() {
    const fields = [];
    for (let i = 0; i < LanLoadSettings.STATE_FIELDS; i++) fields.push(i < 12 ? Math.round(Math.random() * 1800) : i % 3 ? "" : Math.round(Math.random() * 90));
    return fields.join(",") + ",t" + Date.now();
  }

  close() {
    this.timers.forEach(clearInterval);
    try {
      this.channel.close();
      this.connection.close();
    } catch {}
  }
}

class LanProfiledServerChild {
  run() {
    const inspector = require("node:inspector");
    const session = new inspector.Session();
    session.connect();
    session.post("Profiler.enable");
    process.on("message", (message) => {
      if (message.kind === "start-profile") session.post("Profiler.start", () => process.send({ kind: "profiling" }));
      if (message.kind === "stop-profile") {
        session.post("Profiler.stop", (error, result) => {
          fs.writeFileSync(message.file, JSON.stringify(result.profile));
          process.send({ kind: "profiled" });
        });
      }
    });
    require(process.env.LAN_LOAD_SERVER_MAIN || path.join(__dirname, "lan-server", "dist", "main.js"));
  }
}

class LanProfileReport {
  constructor(file) {
    this.profile = JSON.parse(fs.readFileSync(file, "utf8"));
    this.byId = new Map(this.profile.nodes.map((node) => [node.id, node]));
    const intervals = this.profile.timeDeltas || [];
    this.sampleMs = intervals.length ? intervals.reduce((a, b) => a + b, 0) / intervals.length / 1000 : 1;
    this.totalMs = (this.profile.endTime - this.profile.startTime) / 1000;
  }

  label(node) {
    const frame = node.callFrame;
    const file = frame.url ? path.basename(frame.url.replace(/^file:\/\/\/?/, "")) : "";
    return (frame.functionName || "(익명)") + (file ? " " + file + ":" + (frame.lineNumber + 1) : "");
  }

  selfTop(count) {
    const totals = new Map();
    this.profile.nodes.forEach((node) => totals.set(this.label(node), (totals.get(this.label(node)) || 0) + (node.hitCount || 0) * this.sampleMs));
    return [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, count);
  }

  inclusiveTop(count) {
    const parentOf = new Map();
    this.profile.nodes.forEach((node) => (node.children || []).forEach((child) => parentOf.set(child, node.id)));
    const totals = new Map();
    this.profile.nodes.forEach((node) => {
      const self = (node.hitCount || 0) * this.sampleMs;
      if (!self) return;
      const seen = new Set();
      for (let id = node.id; id !== undefined; id = parentOf.get(id)) {
        const name = this.label(this.byId.get(id));
        if (seen.has(name)) continue;
        seen.add(name);
        totals.set(name, (totals.get(name) || 0) + self);
      }
    });
    return [...totals.entries()].filter(([name]) => !/^\((root|program|idle|garbage collector)\)/.test(name)).sort((a, b) => b[1] - a[1]).slice(0, count);
  }

  idleMs() {
    return this.profile.nodes.filter((node) => node.callFrame.functionName === "(idle)").reduce((sum, node) => sum + (node.hitCount || 0) * this.sampleMs, 0);
  }

  print() {
    const percent = (ms) => ((ms / this.totalMs) * 100).toFixed(1) + "%";
    console.log("\n== CPU 기록 " + (this.totalMs / 1000).toFixed(1) + "초 (쉬는 시간 " + percent(this.idleMs()) + ") ==");
    console.log("-- 자기 시간(그 함수 안에서만 쓴 시간) 상위 --");
    this.selfTop(18).forEach(([name, ms]) => console.log(percent(ms).padStart(7) + "  " + name));
    console.log("-- 포함 시간(그 함수가 부른 것까지) 상위 --");
    this.inclusiveTop(25).forEach(([name, ms]) => console.log(percent(ms).padStart(7) + "  " + name));
  }
}

class LanLoadLab {
  constructor(settings) {
    this.settings = settings;
    this.site = new LanLoadMockSite(LanLoadSettings.SITE_PORT);
    this.students = [];
    this.results = fs.mkdtempSync(path.join(os.tmpdir(), "lan-load-"));
  }

  async start() {
    fs.mkdirSync(LanLoadSettings.OUT, { recursive: true });
    await this.site.listen();
    this.server = fork(__filename, ["--server-child"], {
      env: { ...process.env, LAN_PORT: String(LanLoadSettings.SERVER_PORT), LAN_UDP_PORT: String(LanLoadSettings.SERVER_UDP_PORT), LAN_NO_OPEN: "1", LAN_DB_URL: this.site.base + "/db", LAN_CERT_URL: this.site.base + "/certs", LAN_TOKEN_URL: this.site.base + "/renew", LAN_RESULTS: this.results },
      stdio: ["ignore", "ignore", "inherit", "ipc"]
    });
    process.on("exit", () => this.server.kill());
    await this.sleep(2500);
    const local = "http://localhost:" + LanLoadSettings.SERVER_PORT;
    const started = await fetch(local + "/api/start", { method: "POST", headers: { "Content-Type": "application/json", Origin: local }, body: JSON.stringify({ klass: LanLoadSettings.KLASS, token: "teacher" }) });
    if (!started.ok) throw new Error("교실 서버 켜기 실패 " + started.status + " " + (await started.text()));
    console.log("교실 서버 켜짐 · 방 인원 " + this.settings.roomSize + " · 단계 " + this.settings.steps.join("→") + "명 · 단계별 측정 " + this.settings.measureMs / 1000 + "초");
    const rows = [];
    for (const [index, count] of this.settings.steps.entries()) {
      await this.growTo(count);
      await this.sleep(LanLoadSettings.SETTLE_MS);
      const last = index === this.settings.steps.length - 1;
      if (last) await this.ask({ kind: "start-profile" }, "profiling");
      this.students.forEach((student) => student.takeMeasures());
      const since = Date.now();
      await this.sleep(this.settings.measureMs);
      rows.push(this.summarize(count, since));
      if (last) {
        const file = path.join(LanLoadSettings.OUT, "server-" + count + ".cpuprofile");
        await this.ask({ kind: "stop-profile", file }, "profiled");
        this.profileFile = file;
      }
    }
    this.printTable(rows);
    if (this.profileFile) new LanProfileReport(this.profileFile).print();
    this.students.forEach((student) => student.close());
    this.server.kill();
    process.exit(0);
  }

  async growTo(count) {
    while (this.students.length < count) {
      const index = this.students.length;
      const student = new LanFakeStudent(this.site, index, Math.floor(index / this.settings.roomSize), (index % this.settings.roomSize) + 1);
      await student.connect();
      student.play();
      this.students.push(student);
    }
  }

  summarize(count, since) {
    const file = fs.readdirSync(this.results).find((name) => name.endsWith("_server.csv"));
    const lines = file ? fs.readFileSync(path.join(this.results, file), "utf8").trim().split(/\r?\n/).slice(1) : [];
    const today = new Date();
    const recent = lines.map((line) => line.split(",").map((cell) => cell.replace(/^"|"$/g, ""))).filter(([time]) => {
      const [h, m, s] = (time.match(/\d+/g) || []).map(Number);
      return new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, m, s).getTime() >= since;
    });
    const column = (index) => recent.map((row) => Number(row[index])).filter(Number.isFinite);
    const average = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : NaN);
    const maximum = (values) => (values.length ? Math.max(...values) : NaN);
    const measures = this.students.map((student) => student.takeMeasures());
    const perSecond = measures.reduce((sum, taken) => sum + taken.received, 0) / ((Date.now() - since) / 1000);
    const latencies = measures.flatMap((taken) => taken.latencies).sort((a, b) => a - b);
    const rank = (share) => (latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * share))] : NaN);
    return { count, samples: recent.length, cpu: average(column(3)), cpuMax: maximum(column(3)), lagMax: maximum(column(2)), handle99: average(column(5)), perSecond, delay50: rank(0.5), delay95: rank(0.95), delay99: rank(0.99) };
  }

  printTable(rows) {
    console.log("\n| 학생 | 표본 | CPU 평균 | CPU 최대 | 서버지연 최대 | 처리 99% | 학생이 받은 통/초 | 상태 도착 지연 중앙 | 95% | 99% |");
    console.log("| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
    rows.forEach((row) => console.log("| " + [row.count, row.samples, row.cpu.toFixed(0) + "%", row.cpuMax.toFixed(0) + "%", row.lagMax.toFixed(0) + "ms", row.handle99.toFixed(2) + "ms", row.perSecond.toFixed(0), row.delay50 + "ms", row.delay95 + "ms", row.delay99 + "ms"].join(" | ") + " |"));
  }

  ask(message, reply) {
    return new Promise((resolve) => {
      const listener = (answer) => {
        if (answer.kind !== reply) return;
        this.server.off("message", listener);
        resolve();
      };
      this.server.on("message", listener);
      this.server.send(message);
    });
  }

  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

if (process.argv[2] === "--server-child") new LanProfiledServerChild().run();
else new LanLoadLab(new LanLoadSettings(process.argv)).start().catch((error) => {
  console.error(error);
  process.exit(1);
});
