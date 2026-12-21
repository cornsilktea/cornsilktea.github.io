/* 30번 대표팀 기록지(ts/games/30.team-battle/30.team-record-sheet.ts) 검사: node tools/team-record-unit.js [--html 저장할파일]
   선수 이름과 기록은 모두 지어낸 것이다. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const FILES = ["common/account-match-kit.js", "common/account-stats.js", "games/30.team-battle/teambattle-stats-repair.js", "games/30.team-battle/30.team-record-sheet.js"];
const ROOT = path.join(__dirname, "..");
const source = FILES.map((file) => fs.readFileSync(path.join(ROOT, file), "utf8")).join("\n");
const context = vm.createContext({ console, window: {}, document: { addEventListener() {} }, localStorage: { getItem: () => null, setItem() {} } });
const kit = vm.runInContext(source + "\n;({ TeamRoster, TeamRecordLoader, TeamRecordSheet })", context);

class FakeSchool {
  static ROLE_IDS = ["warrior", "knight", "mage", "ranger", "sniper", "rogue", "phantom"];
  static ROSTER = "1반 가하나 가두리 가세찬 / 나하나 나두리 나세찬\n2반 다하나 다두리 ? / 라하나 라두리 라세찬";

  constructor() {
    this.reads = [];
    this.classStats = { "2-1": {}, "2-2": {}, "1-1": { other: { n: "10101 가하나", g: 3 } }, none: { lost: { n: "20299 라세찬", g: 9 } } };
    [["2-1", ["가하나", "가두리", "나하나", "나두리", "나세찬"]], ["2-2", ["다하나", "다두리", "라하나", "라두리"]]].forEach(([cls, names]) => {
      names.forEach((name, at) => { this.classStats[cls][name] = { n: "2" + cls[2] + "0" + (at + 1) + " " + name, g: 10 }; });
    });
    this.classStats["2-2"].twin = { n: "20250 라두리", g: 1 };
  }

  async read(where) {
    this.reads.push(where);
    if (where === "classStats") return this.classStats;
    const c = {};
    FakeSchool.ROLE_IDS.forEach((id, at) => { c[id] = { n: 100 + at * 5, w: 50, m: 12, bg: 50, bw: 25, rg: 50, rw: 25, kn: 100, k: 10.5, d: 10.4, a: 11.2, dmg: 12345, hl: 1234, bl: 1234, st: 12.3, sl: 9, scn: 100, sc: 1234, skn: 100, sk: 6000, skb: 12345, swn: 100, sw: 12.3, tkn: 100, tk: 12345 }; });
    return { g: 805, w: 350, l: 455, bg: 400, bw: 180, rg: 405, rw: 170, m: 84, c };
  }
}

class Checks {
  constructor() { this.failed = 0; this.passed = 0; }

  that(label, ok) {
    if (ok) this.passed++; else { this.failed++; console.log("실패: " + label); }
  }

  throws(label, work) {
    let thrown = false;
    try { work(); } catch { thrown = true; }
    this.that(label, thrown);
  }
}

class TeamRecordUnit {
  async run() {
    const checks = new Checks(), school = new FakeSchool();
    const teams = kit.TeamRoster.parse(FakeSchool.ROSTER);
    checks.that("한 반에 남녀 두 팀", teams.length === 4 && teams[0].label === "남학생 팀" && teams[1].label === "여학생 팀");
    checks.that("? 는 빈자리", teams[2].names[2] === "");
    checks.throws("빗금이 없는 줄은 거절", () => kit.TeamRoster.parse("1반 가 나 다"));
    checks.throws("4명은 거절", () => kit.TeamRoster.parse("1반 가 나 다 라 / 마"));
    const { grade, pages } = await new kit.TeamRecordLoader(school).load(teams, "");
    checks.that("학년 자동 찾기", grade === "2");
    checks.that("다른 학년 동명이인은 읽지 않음", !school.reads.some((where) => where.includes("/other/")));
    checks.that("기록 없는 선수는 안내", pages[0].players[2].stats === null && pages[0].players[2].note !== "");
    checks.that("같은 반 동명이인은 비우고 안내", pages[3].players[1].stats === null && pages[3].players[1].note.includes("2개"));
    checks.that("반이 없는 계정도 찾음", pages[3].players[2].stats !== null);
    const numbered = await new kit.TeamRecordLoader(school).load(kit.TeamRoster.parse("2반 다하나 / 20250라두리"), "2");
    checks.that("학번으로 동명이인 고르기", numbered.pages[1].players[0].stats !== null && numbered.pages[1].players[0].name === "라두리");
    const chars = FakeSchool.ROLE_IDS.map((id) => ({ id, name: "캐릭터" + id.slice(0, 2), icon: "🏹", group: "전사", heals: true, blocks: true }));
    const html = new kit.TeamRecordSheet(chars, new Date(2026, 11, 21)).html(pages);
    checks.that("팀마다 한 장", html.split('<div class="page">').length - 1 === 4);
    checks.that("선수마다 다섯 줄", html.split("<tr>").length - 1 === 12 * 6);
    checks.that("많이 쓴 순서", html.indexOf("캐릭터ph") < html.indexOf("캐릭터ro"));
    checks.that("그 밖 캐릭터", html.includes("그 밖 2종 205판"));
    const at = process.argv.indexOf("--html");
    if (at > 0) fs.writeFileSync(process.argv[at + 1], html);
    console.log("통과 " + checks.passed + " · 실패 " + checks.failed);
    process.exitCode = checks.failed ? 1 : 0;
  }
}

void new TeamRecordUnit().run();
