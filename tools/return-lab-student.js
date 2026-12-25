// 튕김 검사표(tools/return-lab.js)가 30번 시험 사본의 맨 앞에 넣는 코드. 학생 한 명(?who=)의 저장소·연결·계정을 흉내 낸다.
// fbmock 은 그대로 두고, 끊김에 필요한 것(전선 끊기·onDisconnect·.info/connected)만 여기서 덮는다.
class LabLine extends EventTarget {
  static current = null;
  static Native = window.BroadcastChannel;

  constructor(name) {
    super();
    this.channel = new LabLine.Native(name + window.parent.returnLab.lane);
    this.offline = false;
    this.dead = false;
    this.incoming = [];
    this.outgoing = [];
    this.onmessage = null;
    // 진짜 Firebase 는 서버 자료가 올 때까지 읽기를 기다린다. fbmock 은 바로 "비어 있음"으로 답하므로 처음 자료(tree)가 온 뒤에 읽게 한다.
    this.synced = false;
    this.whenSynced = new Promise((resolve) => { this.markSynced = resolve; });
    this.channel.onmessage = (event) => { if (this.offline) this.incoming.push(event.data); else this.deliver(event.data); };
    LabLine.current = this;
  }

  deliver(data) {
    if (this.onmessage && !this.dead) this.onmessage({ data });
    if (data.t === "tree" && !this.synced) { this.synced = true; this.markSynced(); }
  }
  postMessage(data) {
    if (this.dead) return;
    if (this.offline) this.outgoing.push(data); else this.channel.postMessage(data);
  }
  cut() { this.offline = true; }
  restore() {
    this.offline = false;
    this.incoming.splice(0).forEach((data) => this.deliver(data));
    this.outgoing.splice(0).forEach((data) => this.channel.postMessage(data));
  }
}

class LabStudent {
  static current = null;
  static SHARED_KEYS = ["getItem", "setItem", "removeItem"];

  constructor() {
    this.who = new URLSearchParams(location.search).get("who") || "H";
    this.lineId = this.who + "-" + Math.random().toString(36).slice(2, 9);
    this.lab = window.parent.returnLab;
    this.connectedListeners = [];
    this.frozen = false;
    this.errors = [];
    LabStudent.current = this;
  }

  prepare() {
    this.separateStorage();
    window.BroadcastChannel = LabLine;
    window.requestAnimationFrame = (callback) => setTimeout(() => callback(performance.now()), 200);
    window.cancelAnimationFrame = (id) => clearTimeout(id);
    window.confirm = () => true;
    window.alert = () => undefined;
    window.addEventListener("error", (event) => this.errors.push(String(event.message)));
    window.addEventListener("unhandledrejection", (event) => this.errors.push(String(event.reason && event.reason.message || event.reason)));
    window.addEventListener("pagehide", () => this.lab.lineClosed(this.lineId));
    this.answerDatabaseFetch();
  }

  // iframe 끼리는 저장소를 함께 쓰므로 학생 이름을 앞에 붙여 나눈다. 갑자기 꺼진 화면은 더는 저장하지 못한다.
  separateStorage() {
    const student = this, plain = {};
    LabStudent.SHARED_KEYS.forEach((name) => { plain[name] = Storage.prototype[name]; });
    Storage.prototype.getItem = function (key) { return plain.getItem.call(this, student.lab.shelfOf(student.who) + key); };
    Storage.prototype.setItem = function (key, value) { if (!student.frozen) plain.setItem.call(this, student.lab.shelfOf(student.who) + key, value); };
    Storage.prototype.removeItem = function (key) { if (!student.frozen) plain.removeItem.call(this, student.lab.shelfOf(student.who) + key); };
  }

  // 계정 기록(REST)도 가짜 서버 나무에 읽고 쓴다. 진짜 데이터베이스로는 한 건도 나가지 않는다.
  answerDatabaseFetch() {
    const plain = window.fetch.bind(window);
    window.fetch = async (input, init = {}) => {
      const url = String(input && input.url || input);
      if (!/^https?:/.test(url) || url.startsWith(location.origin)) return plain(input, init);
      const config = window.PORTAL_CONFIG;
      const base = config ? String(config.DB_URL).replace(/\/+$/, "") : "";
      if (!base || !url.startsWith(base)) return new Response("null", { status: 404 });
      const path = decodeURIComponent(url.slice(base.length).split("?")[0].replace(/\.json$/, ""));
      const ref = firebase.database().ref(path);
      if (LabLine.current.offline || LabLine.current.dead) throw new TypeError("Failed to fetch");
      const method = String(init.method || "GET").toUpperCase();
      if (method === "GET") return new Response(JSON.stringify((await ref.once("value")).val()), { status: 200 });
      const body = init.body ? JSON.parse(init.body) : null;
      if (method === "PATCH") await ref.update(body); else await ref.set(method === "DELETE" ? null : body);
      return new Response("null", { status: 200 });
    };
  }

  attachDatabase() {
    const student = this, prototype = Object.getPrototypeOf(firebase.database().ref("x"));
    const plainOn = prototype.on;
    ["once", "transaction"].forEach((name) => {
      const plain = prototype[name];
      prototype[name] = function (...args) { return LabLine.current.synced ? plain.apply(this, args) : LabLine.current.whenSynced.then(() => plain.apply(this, args)); };
    });
    const early = new Set();
    prototype.onDisconnect = function () {
      const path = this.path;
      return {
        remove: () => { student.lab.promise(student.lineId, path, null); return Promise.resolve(); },
        set: (value) => { student.lab.promise(student.lineId, path, value); return Promise.resolve(); },
        cancel: () => { student.lab.forget(student.lineId, path); return Promise.resolve(); }
      };
    };
    prototype.on = function (event, listener) {
      if (this.path !== ".info/connected") {
        if (LabLine.current.synced) return plainOn.call(this, event, listener);
        early.add(listener);
        LabLine.current.whenSynced.then(() => { if (early.delete(listener)) plainOn.call(this, event, listener); });
        return listener;
      }
      student.connectedListeners.push(listener);
      setTimeout(() => listener(student.connectedSnapshot()), 0);
      return listener;
    };
    const plainOff = prototype.off;
    prototype.off = function (event, listener) {
      if (this.path === ".info/connected") student.connectedListeners = student.connectedListeners.filter((other) => other !== listener);
      else if (!early.delete(listener)) plainOff.call(this, event, listener);
    };
    firebase.apps = [];
  }

  signIn() {
    const nick = this.lab.nickOf(this.who);
    window.PORTAL_USER = { uid: "uid" + this.who, email: "", name: nick, nick, getToken: () => Promise.resolve("lab") };
  }

  connectedSnapshot() { const on = !LabLine.current.offline; return { key: "connected", val: () => on, exists: () => true }; }
  tellConnected() { this.connectedListeners.slice().forEach((listener) => listener(this.connectedSnapshot())); }

  loseLine() { LabLine.current.cut(); this.tellConnected(); this.lab.lineClosed(this.lineId); }
  regainLine() { LabLine.current.offline = false; this.tellConnected(); LabLine.current.restore(); }

  // 브라우저가 통째로 꺼진 것처럼: 나가는 길에 아무것도 저장하거나 보내지 못한다.
  dieSuddenly() { this.frozen = true; LabLine.current.dead = true; }
}

new LabStudent().prepare();
