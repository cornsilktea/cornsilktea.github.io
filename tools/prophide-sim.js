/* 48번 사물 숨바꼭질: 봇 8명이 한 판을 끝까지 하는 시뮬레이션. node tools/prophide-sim.js [판수=40] [시작시드=1] */
const K = require("./prophide-load.js")();

class PropHideSim {
  constructor(seed) {
    this.time = -K.PhBalance.INTRO_SECONDS;
    const record = { id: seed, seed: seed * 7919 + 1, startAt: 0, seats: K.PhRoster.build([], []) };
    this.court = new K.PhCourt(record, { mySeat: -1, host: true, time: () => this.time, sendEvent() {}, sendPress() {} }, new K.PhMansion());
    this.frozen = new Map(this.court.match.bodies.filter((body) => body.owner < 0).map((body) => [body.id, JSON.stringify(body.pose)]));
    this.faults = new Set();
  }

  inspect() {
    const { match } = this.court, { mansion, ground } = match;
    for (const body of match.bodies) {
      if (![body.pose.x, body.pose.z, body.pose.yaw].every(Number.isFinite)) this.faults.add("좌표가 숫자가 아님");
      if (body.owner < 0 && JSON.stringify(body.pose) !== this.frozen.get(body.id)) this.faults.add("진짜 물건이 움직임");
      if (body.owner >= 0 && !body.gone && body.pose.still && !mansion.roomAt(body.pose.x, body.pose.z)) this.faults.add("사람 물건이 방 밖에 멈춤");
    }
    if (!ground.gatesOpen) match.seats.forEach((seat) => { const at = match.poseOf(seat), room = mansion.roomAt(at.x, at.z), inHall = !!room && room.index === K.PhMansion.HALL; if (inHall !== (seat.role === "hunter")) this.faults.add("문 열리기 전에 홀을 드나듦"); });
  }

  run() {
    const dt = 1 / 30, { match } = this.court;
    let frame = 0;
    while (!match.winner && this.time < 100) { this.time += dt; this.court.advance(this.time, dt, 0, 0); if (++frame % 10 === 0) this.inspect(); }
    const count = (kind) => match.events.filter((event) => event.k === kind).length;
    if (!match.winner) this.faults.add("판이 끝나지 않음");
    return { winner: match.winner, end: match.endedAt, caught: count("catch"), miss: count("miss"), morph: count("morph"), faults: [...this.faults] };
  }
}

const games = Number(process.argv[2]) || 40, first = Number(process.argv[3]) || 1, began = Date.now(), results = [];
for (let k = 0; k < games; k++) results.push(new PropHideSim(first + k).run());
const mean = (key) => (results.reduce((sum, one) => sum + one[key], 0) / games).toFixed(1), faults = results.flatMap((one, k) => one.faults.map((fault) => "시드 " + (first + k) + ": " + fault));
console.log(games + "판 · 술래 승 " + results.filter((one) => one.winner === "hunter").length + " · 평균 적발 " + mean("caught") + " · 헛침 " + mean("miss") + " · 변신 " + mean("morph") + " · 끝난 시각 " + mean("end") + "초 · " + ((Date.now() - began) / 1000).toFixed(1) + "s");
faults.slice(0, 20).forEach((fault) => console.log("오류 " + fault));
console.log(faults.length ? "실패 " + faults.length : "통과");
process.exitCode = faults.length ? 1 : 0;
