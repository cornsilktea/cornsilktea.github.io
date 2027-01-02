/* 48번 사물 숨바꼭질: 심판 기기에서 한 번에 오래 걸리는 계산 찾기. node tools/prophide-hitch.js [판수=6] [시작시드=1]
   마지막 줄 지문은 봇 판의 모든 일(기록)과 끝 위치로 만든다. 속도만 고쳤다면 지문이 그대로여야 한다 */
const crypto = require("crypto");
const K = require("./prophide-load.js")();

class PropHideStopwatch {
  constructor() { this.kinds = new Map(); }

  watch(type, method, label) {
    const plain = type.prototype[method], spent = [], clock = this;
    this.kinds.set(label, spent);
    type.prototype[method] = function (...args) {
      const from = clock.now();
      try { return plain.apply(this, args); } finally { spent.push(clock.now() - from); }
    };
  }

  now() { return Number(process.hrtime.bigint()) / 1e6; }

  report() {
    this.kinds.forEach((spent, label) => {
      if (!spent.length) return;
      const order = spent.slice().sort((a, b) => a - b), at = (part) => order[Math.min(order.length - 1, Math.floor(order.length * part))].toFixed(2);
      console.log(label.padEnd(14) + " " + String(order.length).padStart(6) + "번 · 가운데 " + at(0.5) + "ms · 하위1% " + at(0.99) + "ms · 최장 " + at(1) + "ms");
    });
  }
}

const games = Number(process.argv[2]) || 6, first = Number(process.argv[3]) || 1, watch = new PropHideStopwatch(), print = crypto.createHash("sha1");
watch.watch(K.PhReferee, "hang", "별 놓기");
watch.watch(K.PhReferee, "welcomeBack", "복귀 확인");
watch.watch(K.PhReturner, "pick", "복귀 자리");
watch.watch(K.PhNavigator, "route", "봇 길 찾기");
watch.watch(K.PhGround, "settle", "멈출 자리");
watch.watch(K.PhCourt, "advance", "한 프레임 전체");
for (let game = 0; game < games; game++) {
  const seed = first + game;
  let time = -K.PhBalance.INTRO_SECONDS;
  const record = { id: seed, seed: seed * 7919 + 1, startAt: 0, seats: K.PhRoster.build([], []) };
  const court = new K.PhCourt(record, { mySeat: -1, host: true, time: () => time, sendEvent() {}, sendPress() {}, sendState() {}, sendDriven() {} }, new K.PhMansion());
  while (!court.match.winner && time < 100) { time += 1 / 30; court.advance(time, 1 / 30, 0, 0); }
  print.update(JSON.stringify([court.match.events, court.match.bodies.map((body) => body.pose)]));
}
watch.report();
console.log("지문 " + print.digest("hex").slice(0, 16));
