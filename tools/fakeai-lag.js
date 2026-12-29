const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const K = require("./fakeai-load.js")();

class LagLab {
  constructor(profile, seed, mirror) {
    this.profile = profile;
    this.random = new K.FaRandom(seed);
    this.map = LagLab.map || (LagLab.map = new K.FaMap());
    this.navigator = LagLab.navigator || (LagLab.navigator = new K.FaNavigator(this.map));
    const seats = K.FaRoster.build(Array.from({ length: 8 }, (_, k) => ({ id: "h" + k, nick: "h" + k, bot: false })), ["h0", "h1"]);
    this.match = new K.FaMatch({ id: 1, seed, startAt: 0, seats }, { pose: () => null }, { map: this.map, navigator: this.navigator });
    this.feed = new K.FaCrowdFeed(this.match);
    this.feed.timing = profile.timing;
    if (!mirror) this.feed.copyLag = () => {};
    this.bodies = this.match.bodies.map((b) => ({ slot: b.slot, human: b.owner >= 0, freeze: 0, burst: 0, walk: 0, turns: 0, before: null, shift: 0 }));
    this.people = this.match.seats.filter((s) => s.role === "agent").map((s) => {
      const body = this.match.bodies[s.body];
      return { seat: s.index, plan: this.match.planFrom({ at: 0, x: body.entry.x, z: body.entry.z, dir: body.entry.dir, seed: K.FaRandom.mix(seed, 100 + body.slot), goal: -1, bot: false, broken: 0 }), next: this.random.next() * 0.1, queue: [], free: 0, clock: this.random.between(-0.06, 0.06), frame: this.random.next() * 0.016 };
    });
  }

  latency() {
    const p = this.profile, tail = -Math.log(1 - this.random.next()) * p.jitter;
    return p.base + tail + (this.random.chance(p.stallChance) ? this.random.between(p.stall[0], p.stall[1]) : 0);
  }

  send(person, time) {
    if (time < person.next) return;
    person.next = Math.max(person.next + this.profile.timing.send, time);
    const pose = person.plan.at(time), arrive = Math.max(person.free, time + this.latency());
    person.free = arrive;
    person.queue.push({ arrive, raw: K.FaStateCodec.encode(Object.assign({ t: time + person.clock }, pose)) });
  }

  run(seconds) {
    const dt = 1 / 60;
    for (let t = 0; t < seconds; t += dt) {
      this.people.forEach((person) => {
        this.send(person, t);
        while (person.queue.length && person.queue[0].arrive <= t) this.feed.receive(person.seat, person.queue.shift().raw, t);
      });
      this.bodies.forEach((b) => this.watch(b, this.feed.bodyPose(b.slot, t), dt, t));
    }
    return this.bodies;
  }

  watch(b, pose, dt, t) {
    const now = { x: pose.x, z: pose.z, motion: pose.motion };
    if (b.before && t > 3) {
      const speed = Math.hypot(now.x - b.before.x, now.z - b.before.z) / dt;
      if (now.motion === K.FaMotion.WALK) {
        b.walk += dt;
        if (speed < 0.4) b.freeze += dt;
      }
      if (speed > K.FaPace.ROBOT * 1.3) b.burst += dt;
    }
    b.before = now;
  }

  static score(b) { return (b.freeze + b.burst) / Math.max(1, b.walk); }

  static judge(name, profile, mirror, games) {
    let right = 0, pairs = 0, human = 0, robot = 0, humans = 0, robots = 0;
    for (let g = 0; g < games; g++) {
      const bodies = new LagLab(profile, 500 + g * 31, mirror).run(60), a = bodies.filter((b) => b.human), c = bodies.filter((b) => !b.human);
      a.forEach((h) => { human += LagLab.score(h); humans++; c.forEach((r) => { pairs++; const d = LagLab.score(h) - LagLab.score(r); right += d > 1e-9 ? 1 : Math.abs(d) <= 1e-9 ? 0.5 : 0; }); });
      c.forEach((r) => { robot += LagLab.score(r); robots++; });
    }
    console.log(name.padEnd(26) + " 끊김만 보고 사람을 고를 확률 " + (100 * right / pairs).toFixed(1) + "% (50%면 구별 불가) · 걷는 시간 중 끊김 사람 " + (100 * human / humans).toFixed(2) + "% / AI " + (100 * robot / robots).toFixed(2) + "%");
    return right / pairs;
  }

  static cases() {
    const good = { base: 0.02, jitter: 0.008, stallChance: 0.0005, stall: [0.1, 0.3] }, busy = { base: 0.03, jitter: 0.02, stallChance: 0.003, stall: [0.1, 0.5] };
    const wan = { base: 0.08, jitter: 0.03, stallChance: 0.004, stall: [0.15, 0.6] };
    return [["교실 서버", good, "CLASSROOM"], ["교실 서버(혼잡)", busy, "CLASSROOM"], ["인터넷", wan, "INTERNET"]];
  }

  static async main() {
    const results = await Promise.all(LagLab.cases().map((_, index) => new Promise((done, fail) => {
      const worker = new Worker(__filename, { workerData: index });
      worker.on("message", done);
      worker.on("error", fail);
    })));
    const ok = results.every((r) => Math.abs(r - 0.5) < 0.12);
    console.log(ok ? "통과: 사람과 AI 의 끊김을 구별할 수 없음(50±12%)" : "실패");
    process.exitCode = ok ? 0 : 1;
  }

  static work(index) {
    const [name, profile, timing] = LagLab.cases()[index], full = Object.assign({ timing: K.FaTiming[timing] }, profile);
    LagLab.judge(name + " 따라 하기 없음", full, false, 4);
    parentPort.postMessage(LagLab.judge(name, full, true, 24));
  }
}

if (isMainThread) LagLab.main();
else LagLab.work(workerData);
