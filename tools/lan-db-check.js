const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { LanDataRelay } = require("./lan-server/dist/data-relay.js");
const { LanSharedTree } = require("./lan-server/dist/shared-tree.js");
const { LanClock } = require("./lan-server/dist/clock.js");

const ROOT = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const settle = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));

class LanWire {
  constructor(relay, database, delay) {
    this.relay = relay;
    this.database = database;
    this.delay = delay;
    this.queues = { up: Promise.resolve(), down: Promise.resolve() };
    this.alive = false;
  }

  deliver(direction, action) {
    const wait = new Promise((resolve) => setTimeout(resolve, this.delay()));
    this.queues[direction] = Promise.all([this.queues[direction], wait]).then(action);
  }

  connect() {
    this.alive = true;
    const generation = (this.generation = (this.generation || 0) + 1);
    const current = () => this.alive && this.generation === generation;
    this.session = this.relay.join((message) => {
      const copy = JSON.stringify(message);
      this.deliver("down", () => current() && this.database.receive(JSON.parse(copy)));
    });
    const session = this.session;
    this.database.attach({
      send: (message) => {
        const copy = JSON.stringify(message);
        this.deliver("up", () => current() && session.receive(JSON.parse(copy)));
      }
    });
  }

  disconnect() {
    this.alive = false;
    this.session.close();
    this.database.detach();
  }
}

class LanWorld {
  constructor(delay = () => 0) {
    this.relay = new LanDataRelay(new LanSharedTree(ROOT), new LanClock());
    this.delay = delay;
    this.wires = [];
    this.source = read("common/lan-tree.js") + "\n" + read("common/lan-database.js") + "\n;({ LanDatabase, LanSplitDatabase, LanTree })";
  }

  client() {
    const context = vm.createContext({ setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, Symbol, console });
    const types = vm.runInContext(this.source, context);
    const database = new types.LanDatabase();
    const wire = new LanWire(this.relay, database, this.delay);
    this.wires.push(wire);
    wire.connect();
    return { database, wire, types };
  }

  close() {
    this.wires.forEach((wire) => wire.alive && wire.disconnect());
  }
}

class MockWorld {
  constructor() {
    this.channels = [];
    this.source = read("tools/fbmock.js");
  }

  client() {
    const channels = this.channels;
    class Channel {
      constructor() {
        channels.push(this);
      }

      postMessage(message) {
        const copy = JSON.stringify(message);
        channels.filter((other) => other !== this).forEach((other) => setTimeout(() => other.onmessage && other.onmessage({ data: JSON.parse(copy) }), 0));
      }
    }
    const window = {};
    vm.runInContext(this.source, vm.createContext({ window, BroadcastChannel: Channel, location: { search: "" }, URLSearchParams, setTimeout, Date, Math, JSON, Object, Promise, String }));
    return { database: window.firebase.database() };
  }
}

class Recorder {
  constructor() {
    this.logs = {};
  }

  watch(database, name, refPath, event) {
    const log = (this.logs[name + " " + event] = []);
    const listener = (snapshot) => log.push(snapshot.key + "=" + JSON.stringify(snapshot.val()));
    database.ref(refPath).on(event, listener);
    return listener;
  }
}

class LanDbCheck {
  constructor() {
    this.failures = 0;
  }

  expect(name, actual, wanted) {
    const same = JSON.stringify(actual) === JSON.stringify(wanted);
    if (!same) this.failures++;
    console.log((same ? "통과 " : "실패 ") + name + (same ? "" : "\n    기대 " + JSON.stringify(wanted) + "\n    실제 " + JSON.stringify(actual)));
  }

  async scenario(world) {
    const writer = world.client().database;
    const reader = world.client().database;
    const records = new Recorder();
    for (const [who, database] of [["쓴 쪽", writer], ["받는 쪽", reader]]) {
      records.watch(database, who + " 선수", "teambattle/rooms/11111/players", "child_added");
      records.watch(database, who + " 선수", "teambattle/rooms/11111/players", "child_changed");
      records.watch(database, who + " 선수", "teambattle/rooms/11111/players", "child_removed");
      records.watch(database, who + " 상태", "teambattle/rooms/11111/status", "value");
      records.watch(database, who + " 방", "teambattle/rooms/11111", "value");
    }
    await settle();
    const room = writer.ref("teambattle/rooms").child("11111");
    const step = async (action) => {
      await action();
      await settle();
    };
    await step(() => room.set({ status: "lobby", players: { p1: { nickname: "가", team: "blue" } }, bans: ["a", "b"] }));
    await step(() => room.child("players/p2").set({ nickname: "나", team: "red" }));
    await step(() => room.child("players/p2/team").set("blue"));
    await step(() => room.child("players/p2/team").set("blue"));
    await step(() => room.update({ status: "draft" }));
    await step(() => room.child("status").set("playing"));
    await step(() => room.child("players").child("p1").remove());
    await step(() => room.child("players").push({ nickname: "AI" }));
    await step(() => room.child("status").transaction((current) => (current === "playing" ? "ended" : undefined)));
    await step(() => room.child("status").transaction(() => undefined));
    await step(() => room.remove());
    const late = (await reader.ref("teambattle/rooms/11111/status").once("value")).val();
    const logs = {};
    Object.keys(records.logs).forEach((name) => (logs[name] = records.logs[name].map((line) => line.replace(/-[-\w]{8,}/g, "<key>"))));
    return { logs, late };
  }

  static canonical(line) {
    const at = line.indexOf("=");
    const sorted = (value) =>
      value && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])]))
        : value;
    return line.slice(0, at + 1) + JSON.stringify(sorted(JSON.parse(line.slice(at + 1))));
  }

  async compareWithMock() {
    const lan = new LanWorld();
    const mine = await this.scenario(lan);
    lan.close();
    const mock = await this.scenario(new MockWorld());
    Object.keys(mock.logs).forEach((name) => {
      const lanLines = mine.logs[name].map(LanDbCheck.canonical);
      const mockLines = mock.logs[name].map(LanDbCheck.canonical);
      if (name.endsWith("child_changed")) {
        this.expect("바뀐 자식만 child_changed(가짜는 새 자식에도 부름): " + name, lanLines, ['p2={"nickname":"나","team":"blue"}']);
      } else if (name.endsWith("child_removed")) {
        this.expect("같은 자식이 지워짐(함께 지울 때는 키 순서): " + name, lanLines.slice().sort(), mockLines.slice().sort());
      } else {
        this.expect("가짜 Firebase 와 같은 이벤트 순서: " + name, lanLines, mockLines);
      }
    });
    this.expect("지운 뒤 once", mine.late, mock.late);
  }

  async ownWrites() {
    const world = new LanWorld(() => 30);
    const { database } = world.client();
    const seen = [];
    database.ref("g/a").on("value", (snapshot) => seen.push(snapshot.val()));
    await settle(150);
    database.ref("g/a").set(1);
    this.expect("자기 변경은 응답 전에 바로 보임", seen, [null, 1]);
    await settle(150);
    this.expect("서버 응답 뒤 중복 이벤트 없음", seen, [null, 1]);
    const order = [];
    database.ref("g").on("child_changed", (snapshot) => order.push("부모 " + snapshot.key));
    database.ref("g/a").on("value", () => order.push("자식"));
    await settle(150);
    order.length = 0;
    database.ref("g/a").set(2);
    this.expect("깊은 곳 이벤트가 먼저", order, ["자식", "부모 a"]);
    world.close();
  }

  async atomicUpdate() {
    const world = new LanWorld();
    const writer = world.client().database;
    const reader = world.client().database;
    const seen = [];
    reader.ref("r").on("value", (snapshot) => seen.push(snapshot.val()));
    await settle();
    await writer.ref("r").update({ "a/x": 1, b: 2 });
    await writer.ref("/").update({ "r/a/x": null, "r/c": 3 });
    await settle();
    this.expect("update 는 한 번에(Firebase 동작)", seen, [null, { a: { x: 1 }, b: 2 }, { b: 2, c: 3 }]);
    this.expect("배열처럼 생긴 자료는 배열로", await writer.ref("arr").set(["x", "y"]).then(() => reader.ref("arr").once("value")).then((s) => s.val()), ["x", "y"]);
    world.close();
  }

  async races() {
    const world = new LanWorld(() => Math.random() * 8);
    const clients = [world.client(), world.client(), world.client()].map((item) => item.database);
    clients.forEach((database) => database.ref("race").on("value", () => undefined));
    await settle(60);
    const jobs = [];
    for (let i = 0; i < 40; i++) {
      clients.forEach((database, index) => {
        jobs.push(database.ref("race/count").transaction((current) => (current || 0) + 1));
        if (i % 3 === index) jobs.push(database.ref("race/last").set(index + ":" + i));
        if (i % 7 === index) jobs.push(database.ref("race/list/" + (i % 4)).set(i % 2 ? null : index));
      });
    }
    await Promise.all(jobs);
    await settle(200);
    const truth = JSON.stringify(world.relay.tree.get("race"));
    const views = [];
    for (const database of clients) views.push(JSON.stringify((await database.ref("race").once("value")).val() && database["view"].get("race")));
    this.expect("동시 transaction 120번 모두 반영", world.relay.tree.get("race/count"), 120);
    this.expect("동시 쓰기 뒤 모든 기기가 서버와 같음", views, [truth, truth, truth]);
    world.close();
  }

  async disconnects() {
    const world = new LanWorld();
    const player = world.client();
    const host = world.client().database;
    const connected = [];
    player.database.ref(".info/connected").on("value", (snapshot) => connected.push(snapshot.val()));
    const gone = [];
    host.ref("d/players").on("child_removed", (snapshot) => gone.push(snapshot.key));
    const me = player.database.ref("d/players/me");
    await me.set({ n: 1 });
    await me.onDisconnect().remove();
    const other = player.database.ref("d/ping/me");
    await other.set(1);
    await other.onDisconnect().remove();
    await other.onDisconnect().cancel();
    await settle();
    player.wire.disconnect();
    await settle();
    this.expect("끊기면 onDisconnect 삭제", gone, ["me"]);
    this.expect("cancel 한 것은 남음", (await host.ref("d/ping/me").once("value")).val(), 1);
    const offline = player.database.ref("d/offline").set("later");
    player.wire.connect();
    await offline;
    await settle();
    this.expect("끊긴 동안 쓴 것은 다시 연결되면 전달", (await host.ref("d/offline").once("value")).val(), "later");
    this.expect(".info/connected 변화", connected, [true, false, true]);
    world.close();
  }

  async misc() {
    const world = new LanWorld();
    world.relay.clock.align(Date.now() + 5000, Date.now(), Date.now());
    const database = world.client().database;
    const offsets = [];
    database.ref(".info/serverTimeOffset").on("value", (snapshot) => offsets.push(snapshot.val()));
    await settle();
    this.expect("서버 시각 보정값", Math.abs(offsets[offsets.length - 1] - 5000) < 100, true);
    database.ref("t/at").set({ ".sv": "timestamp" });
    await settle();
    const stamp = (await database.ref("t/at").once("value")).val();
    this.expect("서버 시각 자리표시자", Math.abs(stamp - (Date.now() + 5000)) < 300, true);
    const keys = [];
    for (let i = 0; i < 200; i++) keys.push(database.ref("k").push(i).key);
    this.expect("push 키는 만든 순서대로 정렬", keys.slice().sort(), keys);
    await settle();
    this.expect("방 목록 얕은 읽기", (await database.childKeys("k")).length, 200);
    const calls = [];
    const listener = (snapshot) => calls.push(snapshot.val());
    database.ref("o").on("value", listener);
    await settle();
    database.ref("o").off("value", listener);
    await database.ref("o").set(1);
    await settle();
    this.expect("off 뒤에는 부르지 않음", calls, [null]);
    world.close();
  }

  async snapshotRefs() {
    const world = new LanWorld();
    const database = world.client().database;
    const seen = [];
    database.ref("teambattle/rooms/1/hits/me").on("child_added", (snapshot) => {
      seen.push([snapshot.ref.parent.key, snapshot.ref.key === snapshot.key]);
      snapshot.ref.remove();
    });
    database.ref("teambattle/rooms/1/status").on("value", (snapshot) => seen.push([snapshot.ref.key, snapshot.ref.parent.key]));
    await settle();
    database.ref("teambattle/rooms/1/hits/me").push({ d: 3 });
    await settle();
    this.expect("snapshot.ref·parent·remove", [seen, world.relay.tree.get("teambattle/rooms/1/hits")], [[["status", "1"], ["me", true]], null]);
    world.close();
  }

  async split() {
    const world = new LanWorld();
    const { database, types } = world.client();
    const remoteCalls = [];
    const remote = { ref: (p) => ({ update: (v) => (remoteCalls.push([p, v]), Promise.resolve()), where: "remote:" + p }) };
    const both = new types.LanSplitDatabase(remote, database, ["teambattle/rooms", "teambattle/parties", "matchQueue/teambattle"]);
    this.expect("방 경로는 노트북", both.ref("teambattle/rooms/1").path, "teambattle/rooms/1");
    this.expect("통계 경로는 Firebase", both.ref("teambattle/patchstats/v7").where, "remote:teambattle/patchstats/v7");
    await both.ref("/").update({ "teambattle/parties/1/search": 1, "users/u/x": 2 });
    await settle();
    this.expect("섞인 update 는 나눠 보냄", [world.relay.tree.get("teambattle/parties/1/search"), JSON.stringify(remoteCalls)], [1, JSON.stringify([["/", { "users/u/x": 2 }]])]);
    this.expect("상위 경로 통째 읽기는 막음", (() => { try { both.ref("teambattle").once("value"); return "허용"; } catch { return "막음"; } })(), "막음");
    world.close();
  }

  async run() {
    for (const part of ["compareWithMock", "ownWrites", "atomicUpdate", "races", "disconnects", "misc", "snapshotRefs", "split"]) await this[part]();
    console.log(this.failures ? "실패 " + this.failures + "건" : "모두 통과");
    process.exit(this.failures ? 1 : 0);
  }
}

if (require.main === module) new LanDbCheck().run();

module.exports = { LanWorld, MockWorld, settle };
