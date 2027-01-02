/* 48번 사물 숨바꼭질: AI 가 왜 치고 왜 잡히는지 센다. node tools/prophide-botwatch.js [판수=30] [시작시드=1] [클래스.이름=값 …] */
const K = require("./prophide-load.js")();
process.argv.slice(4).forEach((change) => { const [, type, name, value] = /^(\w+)\.(\w+)=(.+)$/.exec(change); K[type][name] = JSON.parse(value); });

class PropHideBotWatch {
  constructor() { this.tally = new Map(); this.games = 0; this.time = 0; }

  count(label) { this.tally.set(label, (this.tally.get(label) || 0) + 1); }

  clue(hunter, body, time) {
    const mind = hunter.suspicion, base = mind.scores.get(body.kind + ":" + Math.round(body.pose.x * 20) + ":" + Math.round(body.pose.z * 20)) || 0;
    if (mind.hunches.has(body.id) || base >= 1) return "움직임";
    if (mind.ofBody(body, time) - base > 0.1) return "별 담은 자리";
    return base >= 0.9 ? "이상+새것" : base >= 0.5 ? "방에 안 어울림" : base >= 0.35 ? "전에 없던 것" : "심심해서";
  }

  play(seed) {
    let time = -K.PhBalance.INTRO_SECONDS;
    const record = { id: seed, seed: seed * 7919 + 1, startAt: 0, seats: K.PhRoster.build([], []) };
    const court = new K.PhCourt(record, { mySeat: -1, host: true, time: () => time, sendEvent() {}, sendPress() {}, sendState() {}, sendDriven() {} }, new K.PhMansion()), { match } = court, bots = court.crew.bots;
    const plain = court.referee.press.bind(court.referee);
    court.referee.press = (seat, press, at) => {
      if (press.k === "hit") {
        const body = match.bodies[press.b], why = this.clue(bots.get(seat), body, at), owner = body.owner;
        this.count((owner >= 0 ? "잡음 · " : "꽝 · ") + why);
        if (owner >= 0) {
          const bot = bots.get(owner), backAgo = at - (match.events.filter((event) => event.k === "back" && event.s === owner).map((event) => event.t).pop() || 0);
          this.count("잡힐 때 · " + (body.pose.still ? bot.gathering() ? "별 담는 중" : "멈춤" : "움직임") + " · " + bot.mood);
          if (backAgo < 8) this.count("돌아온 지 8초 안에 잡힘");
        }
      }
      plain(seat, press, at);
    };
    while (!match.winner && time < 100) {
      time += 1 / 30;
      court.advance(time, 1 / 30, 0, 0);
      match.seats.forEach((seat) => { if (seat.role === "hider" && seat.alive && time > 10) { this.time++; const body = match.bodies[seat.body]; if (!body.pose.still) this.count("~움직인 시간"); if (!body.pose.still && match.seats.some((one) => one.role === "hunter" && match.sees(one, body))) this.count("~술래 눈앞에서 움직인 시간"); } });
    }
    this.games++;
  }

  report() { [...this.tally].sort().forEach(([label, n]) => console.log(label.startsWith("~") ? label.slice(1) + " " + (n / this.time * 100).toFixed(1) + "%" : label + " " + (n / this.games).toFixed(2))); }
}

const watch = new PropHideBotWatch(), games = Number(process.argv[2]) || 30, first = Number(process.argv[3]) || 1;
for (let k = 0; k < games; k++) watch.play(first + k);
watch.report();
