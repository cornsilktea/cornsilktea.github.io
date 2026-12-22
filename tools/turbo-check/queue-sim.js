/* 24번 랜덤 매칭 시뮬레이션: node tools/turbo-check/queue-sim.js
   진짜 common/match-kit.js 로 학생들이 "대기 → 한 판 → 다시 대기"를 90분 되풀이할 때의 대기 시간, 다시 만난 비율, 평균 등수 차이, AI 자리를 옛 방식과 비교한다 */
const fs = require("fs"), path = require("path"), vm = require("vm");
const Kit = vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../common/match-kit.js"), "utf8") + ";({MkFillRoomMatcher,MkLooseRoomMatcher,MkMatcher,MkRecentRivals})", { console, Math, Date, window: {}, document: {} });

class Dice {
  constructor(seed) { this.state = seed; }
  next() { let t = this.state = (this.state + 0x6D2B79F5) | 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  between(low, high) { return low + (high - low) * this.next(); }
}

class Student {
  constructor(id, skill) { Object.assign(this, { id, skill, games: 0, places: 0, avoid: [], recent: [], owed: false, freeAt: 0, phase: "rest" }); }
  entry(at) { return { leader: this.id, people: { [this.id]: { nick: this.id, joinedAt: 0, place: this.games ? { g: this.games, s: this.places } : null } }, bots: 0, size: 1, at, claim: null, avoid: this.avoid, recent: this.recent, owed: this.owed }; }
}

class QueueDay {
  static MINUTES = 90;
  static AI_AFTER_MS = 120000;
  constructor(count, matcher, seed) {
    this.dice = new Dice(seed); this.matcher = matcher; this.entries = {};
    this.students = Array.from({ length: count }, (_, i) => new Student("s" + i, this.dice.next()));
    this.students.forEach(student => { student.freeAt = this.dice.between(0, 60000); });
    this.seen = { waits: [], seats: 0, metLast: 0, sameRoom: 0, gaps: [], rooms: 0, aiSeats: 0 };
  }
  run() {
    for (let now = 0; now < QueueDay.MINUTES * 60000; now += 500) {
      this.students.forEach(student => {
        if (student.freeAt > now || student.phase === "wait") return;
        if (student.phase === "race") { student.phase = "rest"; student.freeAt = now + this.dice.between(3000, 25000); this.entries[student.id].busyUntil = now + 25000; return; }
        student.phase = "wait"; this.entries[student.id] = student.entry(now);
      });
      for (let plan; (plan = this.matcher.plan(this.entries, now, () => this.dice.next()));) this.start(plan.groups.map(group => group.code), now);
      this.students.forEach(student => { if (student.phase === "wait" && now - this.entries[student.id].at > QueueDay.AI_AFTER_MS && !this.matcher.hasCompany(this.entries, now, student.id)) this.start([student.id], now); });
    }
    return this.seen;
  }
  start(ids, now) {
    const racers = ids.map(id => this.students.find(student => student.id === id)), seen = this.seen;
    seen.rooms++; seen.aiSeats += 4 - racers.length;
    const end = now + this.dice.between(125000, 160000), order = racers.slice().sort((a, b) => b.skill + this.dice.between(-0.25, 0.25) - a.skill);
    const rivals = racers.map(racer => ids.filter(id => id !== racer.id));
    if (racers.length > 1) racers.forEach((racer, i) => {
      seen.seats++;
      const again = rivals[i].filter(id => racer.avoid.includes(id)).length;
      seen.metLast += again; if (again === 3) seen.sameRoom++;
      racers.slice(i + 1).forEach(other => seen.gaps.push(Math.abs(racer.skill - other.skill)));
    });
    racers.forEach((racer, i) => {
      seen.waits.push((now - this.entries[racer.id].at) / 1000);
      if (racers.length > 1) { racer.games++; racer.places += order.indexOf(racer) + 1; }
      racer.recent = Kit.MkRecentRivals.push(racer.recent, rivals[i]); racer.avoid = rivals[i]; racer.owed = racers.length === 1;
      racer.phase = "race"; racer.freeAt = end;
      this.entries[racer.id] = { leader: racer.id, people: {}, size: 0, bots: 0, at: now, claim: null, busyUntil: now + 300000, owed: racer.owed };
    });
  }
}

class QueueReport {
  static WAITS = { 2: 20000, 3: 10000 };
  static TIMING = Object.assign({}, Kit.MkMatcher.TIMING, { rematchWaitMs: 150000, busyMs: 300000 });
  static SEEDS = 12;
  static line(count, name, make) {
    const all = { waits: [], seats: 0, metLast: 0, sameRoom: 0, gaps: [], rooms: 0, aiSeats: 0 };
    for (let seed = 1; seed <= QueueReport.SEEDS; seed++) { const day = new QueueDay(count, make(), seed * 977).run(); Object.keys(all).forEach(key => { all[key] = Array.isArray(all[key]) ? all[key].concat(day[key]) : all[key] + day[key]; }); }
    const waits = all.waits.sort((a, b) => a - b), mean = list => list.reduce((a, b) => a + b, 0) / list.length, percent = (a, b) => (100 * a / b).toFixed(1) + "%";
    return { 학생: count, 방식: name, 평균대기: mean(waits).toFixed(1), 상위10퍼: waits[Math.floor(waits.length * 0.9)].toFixed(0), 최대: waits[waits.length - 1].toFixed(0), "다시 만난 직전 상대(명)": (all.metLast / all.seats).toFixed(2), "네 명 그대로": percent(all.sameRoom, all.seats), 실력차: mean(all.gaps).toFixed(3), "판마다 AI": (all.aiSeats / all.rooms).toFixed(2) };
  }
  static main() {
    const common = [1, 4, 2, QueueReport.WAITS];
    const ways = [["전", () => new Kit.MkFillRoomMatcher(...common, QueueReport.TIMING)], ["점수만", () => new Kit.MkLooseRoomMatcher(...common, 0, QueueReport.TIMING)], ["점수+15초", () => new Kit.MkLooseRoomMatcher(...common, 15000, QueueReport.TIMING)]];
    console.table([4, 8, 12, 20, 25].flatMap(count => ways.map(([name, make]) => QueueReport.line(count, name, make))));
  }
}
QueueReport.main();
