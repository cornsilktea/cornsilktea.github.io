const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");

class LanPlayLab {
  static ROOT = path.join(__dirname, "..");
  static SITE_PORT = 8790;
  static SERVER_PORT = 29787;
  static SERVER_UDP_PORT = 29788;
  static KLASS = process.argv[2] || "1-1";
  static TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".png": "image/png" };

  constructor() {
    this.tree = {};
    this.watchers = [];
    this.remoteLog = [];
    this.pair = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    this.base = "http://localhost:" + LanPlayLab.SITE_PORT;
  }

  token(uid) {
    const now = Math.floor(Date.now() / 1000);
    const claims = { aud: "cornsilktea", iss: "https://securetoken.google.com/cornsilktea", sub: uid, iat: now, exp: now + 3600, email: uid + "@dongma.sen.ms.kr", email_verified: true, name: "1010" + uid.slice(-1) + " 시험" };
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

  page(name) {
    const stub = `<script>
window.PORTAL_CONFIG={DB_URL:"${this.base}/db",API_KEY:"x",AUTH_DOMAIN:"x",isReady:()=>true,dbPath:(p)=>"${this.base}/db/portal/"+p+".json"};
(()=>{const u=new URLSearchParams(location.search).get("u")||"1";
const k="${LanPlayLab.KLASS}";
window.PORTAL_CLASS={id:k,grade:k==="contest"?0:+k[0],cls:k==="contest"?0:+k[2],label:k,contest:k==="contest"};
const teacherUid="use16pcii5RbEATuPtWhRDArmoj2";
if(u==="t")window.AccountPolicy=class{static ADMIN_UIDS=[teacherUid]};
const myUid=u==="t"?teacherUid:"uid"+u;
const me={uid:myUid,email:"u@dongma.sen.ms.kr",name:"1010"+u+" 시험",nick:"시험"+u,getToken:()=>fetch("${this.base}/token/"+myUid).then(r=>r.text())};
const late=+new URLSearchParams(location.search).get("late")||0;
if(late)setTimeout(()=>{window.PORTAL_USER=me;document.dispatchEvent(new CustomEvent("portal-user-changed"))},late);else window.PORTAL_USER=me;
const poll=()=>fetch("${this.base}/db/portal/classes/${LanPlayLab.KLASS}/_lan.json").then(r=>r.json()).then(v=>{window.PORTAL_LAN=v;document.dispatchEvent(new CustomEvent("portal-lan"))});
addEventListener("load",()=>{poll();setInterval(poll,3000)});})();
</script>
<script charset="utf-8" src="common/personal-records.js"></script>`;
    const source = fs.readFileSync(path.join(LanPlayLab.ROOT, name), "utf8");
    const loadsSdkByTag = /<script src="https:\/\/www\.gstatic\.com\/firebasejs\/[^"]*firebase-app\.js"><\/script>/.test(source);
    const mockForLateLoaders = loadsSdkByTag ? "" : '<script src="tools/fbmock.js"></script>';
    return source
      .replace(/<script[^>]*common\/firebase-config\.js[^>]*><\/script>/, stub + mockForLateLoaders)
      .replace(/<script[^>]*common\/access-guard\.js[^>]*><\/script>/, "")
      .replace(/<script[^>]*common\/account-login\.js[^>]*><\/script>/, "")
      .replace(/<script src="https:\/\/www\.gstatic\.com\/firebasejs\/[^"]*firebase-app\.js"><\/script>/, '<script src="tools/fbmock.js"></script>')
      .replace(/<script src="https:\/\/www\.gstatic\.com\/firebasejs\/[^"]*firebase-database\.js"><\/script>/, "");
  }

  handle(request, response) {
    const url = new URL(request.url, this.base);
    response.setHeader("Access-Control-Allow-Origin", "*");
    response.setHeader("Access-Control-Allow-Methods", "GET,PUT,POST,PATCH,DELETE");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type");
    response.setHeader("Cache-Control", "no-store");
    if (request.method === "OPTIONS") return response.end();
    if (url.pathname === "/certs") return response.end(JSON.stringify({ k1: this.pair.publicKey.export({ type: "spki", format: "pem" }) }));
    if (url.pathname.startsWith("/token/")) return response.end(this.token(url.pathname.slice(7)));
    if (url.pathname === "/lab/remote") return response.end(JSON.stringify(this.remoteLog));
    if (url.pathname.startsWith("/db/")) return this.database(request, response, url);
    const name = decodeURIComponent(url.pathname.slice(1));
    const file = path.join(LanPlayLab.ROOT, name);
    if (!file.startsWith(LanPlayLab.ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.statusCode = 404;
      return response.end();
    }
    response.setHeader("Content-Type", LanPlayLab.TYPES[path.extname(file)] || "application/octet-stream");
    response.end(name.endsWith(".html") ? this.page(name) : fs.readFileSync(file));
  }

  database(request, response, url) {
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
      if (request.method !== "GET" && parts[0] !== "lan" && parts[0] !== "portal") this.remoteLog.push(request.method + " " + parts.join("/") + (request.method === "PATCH" ? " " + body.slice(0, 600) : ""));
      if (request.method === "PUT") {
        body = body.replace(/{".sv":"timestamp"}/g, String(Date.now()));
        this.set(parts, JSON.parse(body));
      }
      if (request.method === "DELETE") this.set(parts, null);
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify(request.method === "GET" ? this.get(parts) : JSON.parse(body || "null")));
    });
  }

  async start() {
    await new Promise((resolve) => http.createServer((request, response) => this.handle(request, response)).listen(LanPlayLab.SITE_PORT, resolve));
    const server = spawn("node", [path.join(__dirname, "lan-server", "dist", "main.js")], {
      env: { ...process.env, LAN_PORT: String(LanPlayLab.SERVER_PORT), LAN_UDP_PORT: String(LanPlayLab.SERVER_UDP_PORT), LAN_NO_OPEN: "1", LAN_DB_URL: this.base + "/db", LAN_CERT_URL: this.base + "/certs", LAN_RESULTS: fs.mkdtempSync(path.join(os.tmpdir(), "lan-lab-")) },
      stdio: "inherit"
    });
    process.on("exit", () => server.kill());
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const local = "http://localhost:" + LanPlayLab.SERVER_PORT;
    const started = await fetch(local + "/api/start", { method: "POST", headers: { "Content-Type": "application/json", Origin: local }, body: JSON.stringify({ klass: LanPlayLab.KLASS, token: "teacher" }) });
    const page = process.argv[3] || "30.team-battle-arena.html";
    console.log("교실 서버 켜기 " + started.status + " · " + this.base + "/" + page + "?c=" + LanPlayLab.KLASS + "&u=1");
  }
}

new LanPlayLab().start();
