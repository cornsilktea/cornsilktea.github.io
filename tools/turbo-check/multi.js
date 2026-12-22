/* 24번 여러 명 접속 시험: 한 화면에 게임을 여러 칸(iframe)으로 열고 가짜 Firebase 와 가상 시계로 이어 한 판을 몇 초에 돌린다.
   쓰는 법: node tools/turbo-check/make-multi.js → tools/turbo-car-lab/server.js 로 .claude/turbo-multi.html 을 열고 콘솔에서 multi.* 호출.
   실제 데이터베이스에는 아무것도 쓰지 않는다 */
class FakeServer {
  static LATENCY_MS = 50;
  constructor(now) { this.now = now; this.tree = {}; this.listeners = []; this.queue = []; this.writes = 0; this.denied = []; }
  static parts(path) { return path.split("/").filter(Boolean); }
  read(path, tree = this.tree) { return FakeServer.parts(path).reduce((node, key) => node == null || typeof node !== "object" ? null : node[key] === undefined ? null : node[key], tree); }
  copy(value) { return value == null ? null : FakeServer.asFirebase(JSON.parse(JSON.stringify(value))); }
  static asFirebase(value) {
    if (value === null || typeof value !== "object") return value;
    const keys = Object.keys(value), out = {}; keys.forEach(key => { out[key] = FakeServer.asFirebase(value[key]); });
    return keys.length && keys.every((key, i) => key === String(i)) ? Object.values(out) : out;
  }
  static prune(value) {
    if (value === null || value === undefined) return null;
    if (typeof value !== "object") return value;
    const out = {}; Object.keys(value).forEach(key => { const v = FakeServer.prune(value[key]); if (v !== null) out[key] = v; });
    return Object.keys(out).length ? out : null;
  }
  check(path, value) {
    const team = /players\/[^/]+\/team$/, state = /\/st\/[^/]+$/, name = /players\/[^/]+\/nickname$/;
    if (value === null) return;
    if (typeof value === "object") { Object.keys(value).forEach(key => this.check(path + "/" + key, value[key])); return; }
    if ((team.test(path) && !/^(left|right|spec)$/.test(value)) || (state.test(path) && String(value).length > 120) || (name.test(path) && !(String(value).length >= 1 && String(value).length <= 12))) this.denied.push(path + "=" + value);
    if (typeof value === "number" && !isFinite(value)) this.denied.push(path + "=" + value);
  }
  write(client, raw) {
    const changes = {}; Object.keys(raw).forEach(path => { changes[FakeServer.parts(path).join("/")] = raw[path]; });
    this.writes++;
    const touched = Object.keys(changes), related = this.listeners.filter(l => touched.some(path => path === l.path || path.startsWith(l.path + "/") || l.path.startsWith(path + "/")));
    const before = related.map(l => this.copy(this.read(l.path)));
    touched.forEach(path => {
      const value = FakeServer.prune(this.copy(changes[path])), keys = FakeServer.parts(path), last = keys.pop();
      this.check(path, value);
      let node = this.tree; keys.forEach(key => { if (node[key] == null || typeof node[key] !== "object") node[key] = {}; node = node[key]; });
      if (value === null) delete node[last]; else node[last] = value;
    });
    this.tree = FakeServer.prune(this.tree) || {};
    related.forEach((l, i) => this.notify(l, before[i], this.copy(this.read(l.path)), l.client === client));
  }
  notify(l, before, after, own) {
    const send = (key, value) => { if (own) l.fn(FakeServer.snap(key, value)); else this.queue.push({ due: this.now() + FakeServer.LATENCY_MS, l, key, value }); };
    if (l.event === "value") { if (JSON.stringify(before) !== JSON.stringify(after)) send(FakeServer.parts(l.path).pop(), after); return; }
    const a = before && typeof before === "object" ? before : {}, b = after && typeof after === "object" ? after : {};
    if (l.event === "child_added") Object.keys(b).forEach(key => { if (!(key in a)) send(key, b[key]); });
    if (l.event === "child_removed") Object.keys(a).forEach(key => { if (!(key in b)) send(key, a[key]); });
    if (l.event === "child_changed") Object.keys(b).forEach(key => { if (key in a && JSON.stringify(a[key]) !== JSON.stringify(b[key])) send(key, b[key]); });
  }
  deliver() { const now = this.now(); while (this.queue.length && this.queue[0].due <= now) { const { l, key, value } = this.queue.shift(); if (this.listeners.includes(l)) l.fn(FakeServer.snap(key, value)); } }
  static snap(key, value) { return { key, val: () => value, exists: () => value !== null, forEach: fn => Object.keys(value || {}).forEach(k => fn(FakeServer.snap(k, value[k]))), hasChild: k => !!value && k in value }; }
}
class FakeClient {
  constructor(server) { this.server = server; this.onGone = new Map(); this.gone = false; }
  database() { return { ref: path => this.ref(path || "") }; }
  drop() { this.gone = true; this.server.listeners = this.server.listeners.filter(l => l.client !== this); const changes = {}; this.onGone.forEach((value, path) => { changes[path] = value; }); if (Object.keys(changes).length) this.server.write(this, changes); }
  ref(raw) {
    const path = FakeServer.parts(raw).join("/"), server = this.server, client = this, put = changes => { if (!client.gone) server.write(client, changes); return Promise.resolve(); };
    const special = path === ".info/serverTimeOffset" ? 0 : path === ".info/connected" ? true : undefined;
    return {
      key: FakeServer.parts(path).pop() || null, toString: () => path,
      child: next => client.ref(path + "/" + next), ref: next => client.ref(next),
      set: value => put({ [path]: value }), remove: () => put({ [path]: null }),
      update: value => put(Object.fromEntries(Object.keys(value).map(key => [path + "/" + key, value[key]]))),
      push: value => { const next = client.ref(path + "/k" + Math.random().toString(36).slice(2)); if (value !== undefined) next.set(value); return next; },
      once: () => Promise.resolve(FakeServer.snap(FakeServer.parts(path).pop(), special !== undefined ? special : server.copy(server.read(path)))),
      transaction: change => { const next = change(server.copy(server.read(path))), committed = next !== undefined; if (committed) put({ [path]: next }); return Promise.resolve({ committed, snapshot: FakeServer.snap("", committed ? next : server.read(path)) }); },
      on: (event, fn) => {
        if (special !== undefined) { fn(FakeServer.snap("", special)); return fn; }
        const listener = { path, event, fn, client }, now = server.copy(server.read(path)); server.listeners.push(listener);
        if (event === "value") setTimeout(() => fn(FakeServer.snap(FakeServer.parts(path).pop(), now)), 0);
        else if (event === "child_added") setTimeout(() => Object.keys(now || {}).forEach(key => fn(FakeServer.snap(key, now[key]))), 0);
        return fn;
      },
      off: (event, fn) => { server.listeners = server.listeners.filter(l => !(l.client === client && l.path === path && (!event || l.event === event) && (!fn || l.fn === fn))); },
      onDisconnect: () => ({ remove: () => { client.onGone.set(path, null); return Promise.resolve(); }, set: value => { client.onGone.set(path, value); return Promise.resolve(); }, cancel: () => { client.onGone.delete(path); return Promise.resolve(); } }),
      orderByChild() { return this; }, orderByKey() { return this; }, limitToFirst() { return this; }, limitToLast() { return this; }, equalTo() { return this; }
    };
  }
}
class TurboMulti {
  constructor(box) { this.box = box; this.offset = 0; this.players = {}; this.server = new FakeServer(() => this.now()); this.errors = []; this.real = performance.now.bind(performance); this.epoch = Date.now() - this.real(); setInterval(() => { if (!this.fast) this.step(0); }, 50); }
  now() { return this.real() + this.offset; }
  wait(ms) { return new Promise(done => setTimeout(done, ms)); }
  async open(name, draw = false) {
    const frame = document.createElement("iframe"), client = new FakeClient(this.server);
    frame.dataset.who = name; frame.src = "/.claude/turbo-multi-child.html?c=test&who=" + encodeURIComponent(name); window.multiClients = Object.assign(window.multiClients || {}, { [name]: client });
    this.box.appendChild(frame);
    const player = this.players[name] = { name, frame, client, draw, get m() { return frame.contentWindow.__m; }, get doc() { return frame.contentDocument; } };
    while (!player.m || !player.m.courseWarmup.isWarm(player.m.courseKey)) await this.wait(100);
    if (!draw) { player.m.world.render = () => {}; frame.style.display = "none"; }
    return player;
  }
  step(ms) {
    this.offset += ms; this.server.deliver();
    Object.values(this.players).forEach(p => { if (p.m && !p.client.gone) { if (p.m.state === "race" && p.drive !== false) this.steer(p); p.m.tick(this.now()); } });
  }
  steer(p) {
    const m = p.m, P = m.P, S = m.S, keys = m.keys, ahead = d => { const j = P.ci + Math.round(d / m.SEG); return m.OPEN ? Math.min(m.N - 1, j) : (j + m.N) % m.N; };
    const a = S[ahead(10 + Math.abs(P.v) * 0.45)].p; let e = Math.atan2(-(a.x - P.x), -(a.z - P.z)) - P.h; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI;
    keys.left = e > 0.03; keys.right = e < -0.03; keys.up = p.idle !== true; keys.down = Math.abs(e) > 0.35 && P.v > 24;
  }
  async run(seconds, until = () => false) {
    this.fast = true; const drawn = Object.values(this.players).filter(p => p.draw).map(p => [p.m.world, p.m.world.render]); drawn.forEach(([world]) => { world.render = () => {}; });
    try { for (let i = 0; i < seconds * 60; i++) { this.step(1000 / 60); if (i % 3 === 0) await Promise.resolve(); if (i % 60 === 0) { await this.wait(0); } if (until()) return +(i / 60).toFixed(1); } } finally { this.fast = false; drawn.forEach(([world, render]) => { world.render = render; }); }
    return -1;
  }
  text(name, id) { const e = this.players[name].doc.getElementById(id); return e ? e.innerText.replace(/\s+/g, " ").trim() : null; }
  click(name, selector) { const e = this.players[name].doc.querySelector(selector); if (!e) throw new Error("없음 " + selector); if (e.disabled) throw new Error("꺼짐 " + selector); e.click(); }
  only(name, pixelRatio = 1) { Object.values(this.players).forEach(p => { p.frame.style.display = p.name === name ? "block" : "none"; }); const p = this.players[name]; p.m.renderer.setPixelRatio(pixelRatio); p.frame.contentWindow.dispatchEvent(new Event("resize")); }
  async host(name) { this.click(name, "#btnCreate"); for (let i = 0; i < 80 && !this.players[name].m.BT.ref; i++) await this.wait(100); await this.wait(200); return this.code = this.players[name].m.BT.code; }
  async join(name) { this.players[name].doc.getElementById("joinCode").value = this.code; this.click(name, "#btnJoin"); for (let i = 0; i < 80 && !this.players[name].m.BT.ref; i++) await this.wait(100); await this.wait(250); }
  async begin(name) { const button = this.players[name].doc.getElementById("btnBStart"); for (let i = 0; i < 300 && button.disabled; i++) await this.wait(100); this.click(name, "#btnBStart"); for (let i = 0; i < 150 && this.players[name].m.BT.status === "lobby"; i++) await this.wait(100); await this.wait(200); return this.players[name].m.BT.status; }
  view() { return Object.values(this.players).filter(p => !p.client.gone).map(p => { const m = p.m; return { 누구: p.name, 상태: m.BT.status + "/" + m.state, 방장: m.BT.host === m.BT.myId, 관전: m.BT.spec, 선수: m.racerIds().map(id => m.BT.players[id].nickname), 완주: m.P.fin }; }); }
  result(name) { return { 메시지: this.text(name, "bDoneMsg"), 점수: this.text(name, "bDoneScore"), 표: this.text(name, "bDoneRows") }; }
}
window.multi = new TurboMulti(document.getElementById("box"));
