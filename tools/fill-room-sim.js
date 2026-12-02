// 32번 한 방 매칭(MkFillRoomMatcher)이 4명에서 바로 시작하지 않고 5~6명이 되도록 기다리는지 확인한다. 실행: node tools/fill-room-sim.js
const vm = require("vm"), fs = require("fs"), path = require("path");
const K = vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "common/match-kit.js"), "utf8") + ";({MkFillRoomMatcher,MkMatcher})", {});
const matcher = new K.MkFillRoomMatcher(1, 6, 4, { 4: 75000, 5: 30000 });
const queue = (arrivals) => { const entries = {}; arrivals.forEach((at, index) => { entries["p" + index] = { size: 1, at }; }); return entries; };
const startedWith = (arrivals, now) => { const plan = matcher.plan(queue(arrivals), now, () => 0.3); return plan ? plan.groups.length : 0; };
let failed = 0;
const expect = (label, actual, wanted) => { const ok = actual === wanted; if (!ok) failed++; console.log((ok ? "✓ " : "✗ ") + label + " → " + actual + "명" + (ok ? "" : " (기대 " + wanted + "명)")); };
expect("3명은 시작 안 함", startedWith([0, 0, 0], 300000), 0);
expect("4명, 마지막이 들어온 지 40초", startedWith([0, 0, 0, 0], 43000), 0);
expect("4명, 오래 기다린 사람들 + 방금 들어온 4번째(2초)", startedWith([0, 0, 0, 100000], 102000), 0);
expect("4명, 마지막이 들어온 지 80초", startedWith([0, 0, 0, 0], 80000), 4);
expect("4명이 오래 있었고 5번째가 막 들어옴(아직 준비 중)", startedWith([0, 0, 0, 0, 200000], 201000), 0);
expect("5명, 마지막이 들어온 지 20초", startedWith([0, 0, 0, 0, 0], 23000), 0);
expect("5명, 마지막이 들어온 지 40초", startedWith([0, 0, 0, 0, 0], 40000), 5);
expect("6명은 바로 시작", startedWith([0, 0, 0, 0, 0, 0], 4000), 6);
expect("7명이면 6명으로 시작", startedWith([0, 0, 0, 0, 0, 0, 0], 4000), 6);
console.log(failed ? "실패 " + failed + "개" : "모두 통과");
process.exit(failed ? 1 : 0);
