// 튕김 검사표를 화면 없는 크롬 여러 개로 나눠 동시에 돌리고 결과를 모은다.
//   node tools/return-lab.js; node tools/return-lab-run.js [동시에 몇 개] [only 낱말]
// 크롬을 따로 띄우는 까닭: 한 크롬은 3D 화면을 16개까지만 허용해서, 한 탭에 많이 겹치면 검사와 상관없이 3D 가 꺼진다.
const fs = require("fs"), http = require("http"), os = require("os"), path = require("path");
const { spawn } = require("child_process");

class LabFileServer {
  static TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
  constructor(root) { this.root = root; this.server = http.createServer((request, response) => this.answer(request, response)); }
  answer(request, response) {
    const file = path.join(this.root, decodeURIComponent(new URL(request.url, "http://localhost").pathname));
    if (!file.startsWith(this.root)) { response.writeHead(403).end(); return; }
    fs.readFile(file, (error, data) => {
      response.writeHead(error ? 404 : 200, { "Content-Type": LabFileServer.TYPES[path.extname(file).toLowerCase()] || "application/octet-stream" });
      response.end(error ? "" : data);
    });
  }
  async open() { await new Promise((resolve) => this.server.listen(0, "127.0.0.1", resolve)); return this.server.address().port; }
  close() { this.server.close(); this.server.closeAllConnections(); }
}

class LabChrome {
  static PROGRAM = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((file) => fs.existsSync(file));
  constructor(url) { this.url = url; this.calls = new Map(); this.nextId = 0; }
  async open() {
    this.profile = fs.mkdtempSync(path.join(os.tmpdir(), "return-lab-"));
    this.process = spawn(LabChrome.PROGRAM, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + this.profile, "--no-first-run", "--mute-audio", "--window-size=1500,1000",
      "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", this.url], { stdio: ["ignore", "ignore", "pipe"] });
    const port = await new Promise((resolve, reject) => {
      this.process.stderr.on("data", (text) => { const found = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(String(text)); if (found) resolve(found[1]); });
      this.process.once("exit", () => reject(new Error("크롬이 바로 꺼짐")));
    });
    let page = null;
    while (!page) page = (await (await fetch("http://127.0.0.1:" + port + "/json")).json()).find((target) => target.type === "page");
    this.socket = new WebSocket(page.webSocketDebuggerUrl);
    this.socket.onmessage = (event) => { const reply = JSON.parse(event.data), done = this.calls.get(reply.id); if (done) { this.calls.delete(reply.id); done(reply.result); } };
    await new Promise((resolve) => { this.socket.onopen = resolve; });
  }
  async ask(expression) {
    const id = ++this.nextId;
    const reply = await new Promise((resolve) => { this.calls.set(id, resolve); this.socket.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, returnByValue: true } })); });
    return reply && reply.result ? reply.result.value : undefined;
  }
  async close() {
    const gone = new Promise((resolve) => this.process.once("exit", resolve));
    this.socket.send(JSON.stringify({ id: ++this.nextId, method: "Browser.close" }));
    await gone;
    fs.rmSync(this.profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
}

class ReturnLabRun {
  static LOOK = 'window.returnLab ? JSON.stringify({ done: returnLab.done, results: returnLab.results, now: document.getElementById("now").textContent }) : ""';
  constructor(lanes, only) { this.lanes = lanes; this.only = only; this.failed = 0; this.passed = 0; }
  async lane(port, lane) {
    const chrome = new LabChrome("http://127.0.0.1:" + port + "/.claude/return-lab.html?lanes=" + this.lanes + "&lane=" + lane + (this.only ? "&only=" + encodeURIComponent(this.only) : ""));
    await chrome.open();
    let shown = 0;
    for (;;) {
      const look = JSON.parse(await chrome.ask(ReturnLabRun.LOOK) || "null");
      if (look) { look.results.slice(shown).forEach((result) => this.print(result)); shown = look.results.length; }
      if (look && look.done) break;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    await chrome.close();
  }
  print(result) {
    if (result.wrong.length) this.failed++; else this.passed++;
    console.log((result.wrong.length ? "✗ " : "○ ") + result.name + " (" + result.seconds + "초)" + (result.wrong.length ? " — " + result.wrong.join(", ") : "") + (result.errors.length ? " [오류 " + result.errors.join(" | ") + "]" : ""));
  }
  async run() {
    const files = new LabFileServer(path.join(__dirname, "..")), port = await files.open();
    await Promise.all(Array.from({ length: this.lanes }, (_, lane) => this.lane(port, lane)));
    files.close();
    console.log("통과 " + this.passed + " / 실패 " + this.failed);
    process.exitCode = this.failed ? 1 : 0;
  }
}

new ReturnLabRun(Number(process.argv[2]) || 4, process.argv[3] || "").run();
