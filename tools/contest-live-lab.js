// 대회 전광판 실시간 시험 서버. 실행: node tools/contest-live-lab.js [포트] → http://localhost:8792/contest-board.html?view=board
// 실제 Firebase 대신 이 프로그램의 메모리에 저장하고, 진짜 EventSource 연결로 알린다. 여러 탭·창을 열어 볼 수 있다.
// /lab/stall?on=1 은 연결을 끊지 않은 채 알림만 멈춘다(절전·와이파이 전환 뒤 죽은 연결 흉내). 그 뒤 새로 붙은 연결은 정상이다.
const fs = require("fs"), http = require("http"), path = require("path"), vm = require("vm");

class LabDatabase {
  constructor() { this.tree = {}; }
  read(parts) { return parts.reduce((node, key) => (node && typeof node === "object" && node[key] !== undefined ? node[key] : null), this.tree); }
  write(parts, value) {
    const last = parts[parts.length - 1];
    const parent = parts.slice(0, -1).reduce((node, key) => (node[key] = node[key] && typeof node[key] === "object" ? node[key] : {}), this.tree);
    if (value === null) delete parent[last]; else parent[last] = value;
  }
}

class LabStreams {
  static KEEP_ALIVE_MS = 30000;
  constructor(database) {
    this.database = database; this.clients = new Set(); this.reads = 0;
    setInterval(() => this.each((client) => client.response.write("event: keep-alive\ndata: null\n\n")), LabStreams.KEEP_ALIVE_MS);
  }
  open(parts, response) {
    const client = { key: parts.join("/"), response, stalled: false };
    response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
    response.write("event: put\ndata: " + JSON.stringify({ path: "/", data: this.database.read(parts) }) + "\n\n");
    this.clients.add(client);
    response.on("close", () => this.clients.delete(client));
  }
  each(action) { for (const client of this.clients) if (!client.stalled) action(client); }
  changed(parts) {
    const key = parts.join("/");
    this.each((client) => { if (key.startsWith(client.key) || client.key.startsWith(key)) client.response.write('event: put\ndata: {"path":"/","data":null}\n\n'); });
  }
  stall() { for (const client of this.clients) client.stalled = true; }
}

class LabSeed {
  static fill(database, root) {
    const rules = fs.readFileSync(path.join(root, "contest-board", "contest-board-rules.js"), "utf8");
    const tournament = vm.runInNewContext(rules + ';ContestTournamentFactory.create("시험 대회", 1700000000000)');
    const data = JSON.parse(JSON.stringify(tournament));
    for (const match of Object.values(data.matches)) {
      match.started = true; match.games = {};
      for (const number of [1, 2, 3]) match.games["g" + number] = { winner: match.blue, kills: { [match.blue]: 10 + number, [match.red]: 5 } };
    }
    data.meta.leagueClosed = true;
    database.write(["contestBoard", "current"], "t1700000000000");
    database.write(["contestBoard", "tournaments", "t1700000000000"], data);
  }
}

class LabServer {
  static TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
  static STUBS = {
    "/common/firebase-config.js": 'window.PORTAL_CONFIG={DB_URL:location.origin+"/db/"};',
    "/common/account-login.js": 'class AccountGate{static USER_EVENT="portal-user"}localStorage.setItem("portal_teacher","1");window.PORTAL_USER={uid:"t",email:"teacher@example.test",name:"교사",getToken:()=>Promise.resolve("lab")};'
  };
  constructor(root, port) {
    this.root = root; this.database = new LabDatabase(); this.streams = new LabStreams(this.database);
    LabSeed.fill(this.database, root);
    http.createServer((request, response) => this.answer(request, response)).listen(port, "127.0.0.1", () => console.log("http://localhost:" + port + "/contest-board.html?view=board"));
  }
  answer(request, response) {
    const address = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    if (address === "/lab/stall") { this.streams.stall(); return response.end("stalled " + this.streams.clients.size); }
    if (address === "/lab/status") return response.end(JSON.stringify({ streams: [...this.streams.clients].map((c) => c.key + (c.stalled ? " (멈춤)" : "")), reads: this.streams.reads }));
    if (address.startsWith("/db/")) return this.answerDatabase(request, response, address.slice(4).replace(/\.json$/, "").split("/"));
    const file = path.join(this.root, address);
    response.setHeader("Content-Type", (LabServer.TYPES[path.extname(file)] || "application/octet-stream") + "; charset=utf-8");
    if (LabServer.STUBS[address]) return response.end(LabServer.STUBS[address]);
    if (!file.startsWith(this.root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.statusCode = 404; return response.end(); }
    fs.createReadStream(file).pipe(response);
  }
  answerDatabase(request, response, parts) {
    if ((request.headers.accept || "").includes("text/event-stream")) return this.streams.open(parts, response);
    if (request.method === "GET") { this.streams.reads += 1; response.setHeader("Content-Type", "application/json"); return response.end(JSON.stringify(this.database.read(parts))); }
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => { this.database.write(parts, JSON.parse(body)); this.streams.changed(parts); response.statusCode = 204; response.end(); });
  }
}

new LabServer(path.join(__dirname, ".."), Number(process.argv[2]) || 8792);
