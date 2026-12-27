// 32번 방을 가짜 Firebase 와 교실 서버에서 똑같이 돌려 값과 순서를 비교하고, 위치 전송 간격을 계산한다: node tools/minigames-lan-unit.js
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { LanWorld, MockWorld, settle } = require("./lan-db-check.js");

class MiniGamesCode {
  static ROOT = path.join(__dirname, "..");
  static FILES = ["common/character-kit.js", "games/32.minigames/last-tile/10-foundation.js", "games/32.minigames/last-tile/15-browser-env.js", "games/32.minigames/last-tile/20-rules.js", "games/32.minigames/last-tile/110-network.js", "games/32.minigames/10-contracts.js", "games/32.minigames/last-tile/98-scores.js", "games/32.minigames/40-session.js", "games/32.minigames/42-lan-route.js"];

  static load(classroom) {
    const source = MiniGamesCode.FILES.map((file) => fs.readFileSync(path.join(MiniGamesCode.ROOT, file), "utf8")).join("\n");
    const shelf = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
    const context = vm.createContext({ setTimeout, clearTimeout, setInterval, clearInterval, console, localStorage: shelf, window: { localStorage: shelf }, LanClassroom: { shared: () => ({ usingClassroom: () => classroom }) } });
    return vm.runInContext(source + "\n;({ RoomBackend, CollectionSession, CollectionDirectory, CollectionDirector, CollectionNetPace, CollectionRules, TournamentScores, TokenSource, RandomRange })", context);
  }
}

class SeededRandom {
  constructor(seed) { this.state = seed; }
  next() { this.state = (this.state * 16807) % 2147483647; return this.state / 2147483647; }
}

class TestEnv {
  portalConfig() { return null; }
  firebaseApi() { return null; }
  afterMs(ms, action) { setTimeout(action, ms); }
}

class QuietListener {
  constructor() { this.left = []; this.closedBy = []; }
  playersChanged() {}
  hostChanged() {}
  statusChanged() {}
  roundChanged() {}
  resultsChanged() {}
  winsChanged() {}
  playerLeft(id) { this.left.push(id); }
  closed(message) { this.closedBy.push(message); }
}

class RoomRecorder {
  static VALUES = ["status", "hostPlayerId", "plan", "round", "nextAt", "results", "wins"];
  static CHILDREN = ["child_added", "child_changed", "child_removed"];

  constructor(database, root) {
    this.logs = {};
    RoomRecorder.VALUES.forEach((name) => this.watch(database.ref(root + "/" + name), name, "value"));
    RoomRecorder.CHILDREN.forEach((event) => this.watch(database.ref(root + "/players"), "players " + event, event));
  }

  watch(ref, name, event) {
    const log = (this.logs[name] = []);
    ref.on(event, (snapshot) => {
      const line = (event === "value" ? "" : snapshot.key + "=") + JSON.stringify(RoomRecorder.steady(snapshot.val()));
      if (log[log.length - 1] !== line) log.push(line);
    });
  }

  static steady(value) {
    if (Array.isArray(value)) return value.map(RoomRecorder.steady);
    if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().filter((key) => key !== "look").map((key) => [key, /At$/.test(key) ? "<시각>" : RoomRecorder.steady(value[key])]));
    return typeof value === "number" && value > 1e12 ? "<시각>" : value;
  }

  static plainKeys(line) {
    const value = JSON.parse(line);
    return JSON.stringify(Array.isArray(value) ? Object.fromEntries(value.map((item, key) => [key, item]).filter(([, item]) => item !== null)) : value);
  }
}

class RoomPlayer {
  constructor(code, client, id, order) {
    this.code = code; this.client = client; this.id = id; this.order = order;
    this.env = new TestEnv();
    this.backend = new code.RoomBackend(this.env);
    this.backend.useDatabase(client.database, () => Promise.resolve([]));
    this.random = new code.RandomRange(new SeededRandom(1000 + order));
    this.directory = new code.CollectionDirectory(this.backend, this.env, new code.TokenSource(this.random));
    this.listener = new QuietListener();
  }

  record(others, spectator) {
    const used = new Set(Array.from(others.values()).map((item) => item.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    const record = { nick: "선수" + this.order, isAI: false, joinedAt: 1000 + this.order, slot: spectator ? this.code.CollectionRules.SPECTATOR_SLOT : slot, look: null };
    if (spectator) record.spectator = true;
    return record;
  }

  create() { return this.directory.create(this.id, this.record(new Map(), false), false); }
  join(code) { return this.directory.join(code, this.id, (others, spectator) => this.record(others, spectator)); }

  enter(code) {
    this.session = new this.code.CollectionSession(this.backend, this.env, code, this.id, false, this.listener);
    const catalog = { ids: () => ["a", "b", "c", "d", "e", "f"], find: (id) => ({ id }) };
    this.director = new this.code.CollectionDirector(this.session, catalog, this.random);
    this.session.connect();
  }
}

class RoomScenario {
  static async play(world, code, dropHost) {
    const [host, second, third, watcher] = ["p_host", "p_two", "p_three", "p_watch"].map((id, order) => new RoomPlayer(code, world.client(), id, order));
    await settle();
    const roomCode = await host.create();
    await settle();
    const root = code.CollectionRules.ROOM_ROOT + "/" + roomCode;
    const recorder = new RoomRecorder(watcher.client.database, root);
    await settle();
    host.enter(roomCode);
    await settle();
    const joined = [];
    for (const player of [second, third]) { joined.push((await player.join(roomCode)).ok); player.enter(roomCode); await settle(); }
    third.session.switchSeat(); await settle();
    third.session.switchSeat(); await settle();
    host.director.startCollection(); await settle(80);
    const started = second.session.round && second.session.round.roster.length;
    for (const round of [1, 2, 3]) {
      const roster = host.session.round.roster.slice();
      const game = { isOver: () => true, ranking: () => roster.map((id, index) => ({ id, rank: index + 1 })), participants: () => roster.map((id) => ({ id, nick: id })), resultNotes: () => ({}) };
      host.director.tick(game); await settle();
      if (round < 3) { host.director.startRound(round + 1, host.session.plan); await settle(); }
    }
    const scores = new code.TournamentScores(second.session.resultsRecord());
    const winners = scores.winnerIds().slice();
    host.director.backToLobby(); await settle();
    await dropHost(host, second, root); await settle(80);
    const outcome = { joined, started, winners, newHost: second.session.hostId, secondIsHost: second.session.isHost(), thirdSees: third.session.hostId, left: second.listener.left.filter((id) => id === "p_host"), closed: second.listener.closedBy };
    return { logs: recorder.logs, outcome };
  }
}

class PaceTable {
  static FRAME_MS = 1000 / 60;

  static measure(limitMs, jitterMs, seed) {
    const random = new SeededRandom(seed), gaps = [];
    let last = 0;
    for (let frame = 1; frame <= 60000; frame++) {
      const now = Math.floor(frame * PaceTable.FRAME_MS + (random.next() * 2 - 1) * jitterMs);
      if (now - last < limitMs) continue;
      gaps.push(now - last);
      last = now;
    }
    const sorted = gaps.sort((a, b) => a - b), at = (share) => sorted[Math.floor((sorted.length - 1) * share)];
    return { mean: sorted.reduce((sum, gap) => sum + gap, 0) / sorted.length, median: at(0.5), p95: at(0.95), max: at(1) };
  }
}

class MiniGamesLanUnit {
  constructor() { this.passed = 0; this.failed = 0; }

  expect(name, actual, wanted) {
    const same = JSON.stringify(actual) === JSON.stringify(wanted);
    if (same) this.passed += 1; else { this.failed += 1; console.log("실패 " + name + "\n  가짜 Firebase " + JSON.stringify(wanted) + "\n  교실 서버     " + JSON.stringify(actual)); }
  }

  async compareRooms() {
    const lanWorld = new LanWorld();
    const lan = await RoomScenario.play(lanWorld, MiniGamesCode.load(true), async (host) => host.client.wire.disconnect());
    lanWorld.close();
    const mock = await RoomScenario.play(new MockWorld(), MiniGamesCode.load(false), async (host, second, root) => { host.session.silentClose(); await second.client.database.ref(root + "/players/p_host").remove(); });
    this.expect("진행 결과", lan.outcome, mock.outcome);
    this.expect("방장이 끊기면 다음 사람이 방장", [lan.outcome.newHost, lan.outcome.thirdSees, lan.outcome.left], ["p_two", "p_two", ["p_host"]]);
    for (const name of Object.keys(mock.logs)) {
      if (name === "players child_changed") {
        this.expect("바뀐 선수 알림은 가짜에서도 같은 차례로 나옴(가짜는 새 선수와 중간 값도 알림)", MiniGamesLanUnit.followed(lan.logs[name], mock.logs[name]), lan.logs[name]);
        this.expect("자리 바꾸기 알림은 한 번에 하나씩", lan.logs[name].length, 2);
        continue;
      }
      const known = name === "results";
      const wanted = known ? mock.logs[name].map(RoomRecorder.plainKeys) : mock.logs[name];
      this.expect(name + " 이벤트", known ? lan.logs[name].map(RoomRecorder.plainKeys) : lan.logs[name], wanted);
    }
    console.log("알려진 차이: results/1 만 있을 때 교실 서버는 " + (lan.logs.results.find((line) => line.startsWith("[null")) ? "[null, {…}]" : "객체") + ", 실제 Firebase SDK 는 빈 구멍 배열");
  }

  static followed(lines, longer) {
    let at = -1;
    return lines.filter((line) => { const next = longer.indexOf(line, at + 1); if (next < 0) return false; at = next; return true; });
  }

  scoreShapes() {
    const { TournamentScores } = MiniGamesCode.load(true);
    const round = (first, second) => ({ kind: "a", ranks: { [first]: 1, [second]: 2 }, names: { [first]: first, [second]: second } });
    const hole = []; hole[1] = round("x", "y"); hole[2] = round("x", "y");
    const wanted = new TournamentScores({ 1: hole[1], 2: hole[2] }).winnerIds();
    this.expect("null 로 채운 배열도 같은 우승자", new TournamentScores([null, hole[1], hole[2]]).winnerIds(), wanted);
    this.expect("빈 구멍 배열도 같은 우승자", new TournamentScores(hole).winnerIds(), wanted);
  }

  pace() {
    const { CollectionNetPace } = MiniGamesCode.load(true);
    const limit = CollectionNetPace.positionMs();
    this.expect("교실 서버 위치·묶음 간격 상수", [limit, CollectionNetPace.batchMs()], [50, 50]);
    for (const jitter of [0, 1, 3]) {
      const result = PaceTable.measure(limit, jitter, 7);
      console.log("전송 간격 " + limit + "ms, 화면 60번/초, 흔들림 ±" + jitter + "ms → 평균 " + result.mean.toFixed(1) + " · 중앙 " + result.median + " · 95% " + result.p95 + " · 최대 " + result.max + "ms");
      this.expect("간격이 50~72ms 안(흔들림 " + jitter + ")", result.median >= 50 && result.max <= 72, true);
    }
  }

  async run() {
    this.scoreShapes();
    this.pace();
    await this.compareRooms();
    console.log((this.failed ? "실패 " + this.failed + "건 · " : "") + "32번 교실 서버 비교 검사 통과 " + this.passed + "건");
    process.exit(this.failed ? 1 : 0);
  }
}

new MiniGamesLanUnit().run();
