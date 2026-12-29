// 대회 관리 데이터베이스 규칙 검사: node tools/contest-rules-unit.js
const fs = require("fs"), path = require("path"), vm = require("vm");
const { RulesJudge } = require("./contest-rules-judge.js");

class ContestRulesCheck {
  static TEACHER = { uid: "use16pcii5RbEATuPtWhRDArmoj2", email: "teacher@example.test" };
  static RECORDER = { uid: "s1", email: "10101@dongma.sen.ms.kr" };
  static STUDENT = { uid: "s2", email: "10102@dongma.sen.ms.kr" };
  static SEEDS = ["4반", "1반", "3반", "5반", "2반"];

  constructor() {
    const root = path.join(__dirname, "..");
    this.judge = new RulesJudge(root);
    this.rules = vm.runInNewContext(fs.readFileSync(path.join(root, "contest-board", "contest-board-rules.js"), "utf8") + ";({ContestTournamentFactory,ContestPlayoff})");
    this.passed = 0; this.failed = 0;
  }

  tree(meta) {
    const tournament = JSON.parse(JSON.stringify(this.rules.ContestTournamentFactory.create("검사", 1700000000000)));
    Object.assign(tournament.meta, meta);
    if (meta.stage === "playoff") Object.assign(tournament.matches, JSON.parse(JSON.stringify(this.rules.ContestPlayoff.startMatches())));
    return { contestBoard: { current: "t1700000000000", recorders: { "10101@dongma,sen,ms,kr": true }, tournaments: { t1700000000000: tournament } } };
  }

  playoffStart() {
    const updates = { "meta/seeds": ContestRulesCheck.SEEDS, "meta/stage": "playoff" };
    const matches = this.rules.ContestPlayoff.startMatches();
    for (const id of Object.keys(matches)) updates["matches/" + id] = matches[id];
    return updates;
  }

  expect(name, wanted, meta, who, updates) {
    const list = Object.entries(updates).map(([key, value]) => [("contestBoard/tournaments/t1700000000000/" + key).split("/"), value]);
    const got = this.judge.allows(this.tree(meta), list, who);
    if (got === wanted) this.passed += 1; else { this.failed += 1; console.log("실패: " + name + " (기대 " + wanted + ")"); }
  }

  run() {
    const { TEACHER, RECORDER, STUDENT } = ContestRulesCheck;
    const league = { stage: "league" }, closed = { stage: "league", leagueClosed: true }, playoff = { stage: "playoff", leagueClosed: true, seeds: ContestRulesCheck.SEEDS };
    const game = { g1: { winner: "1반", kills: { "1반": 12, "2반": 7 } } };
    const forfeit = { g1: { winner: "1반", kills: { "1반": 10, "2반": 0 }, forfeit: "2반" } };
    for (const [who, name] of [[TEACHER, "교사"], [RECORDER, "기록 담당"]]) {
      this.expect(name + " 스코어 저장", true, league, who, { "matches/L1_1/games": game });
      this.expect(name + " 몰수", true, league, who, { "matches/L1_1/games": forfeit });
      this.expect(name + " 기록 삭제", true, league, who, { "matches/L1_1/games": null });
      this.expect(name + " 대전 시작 표시 삭제", true, league, who, { "matches/L1_1/started": null });
      this.expect(name + " 마감", true, league, who, { "meta/leagueClosed": true });
      this.expect(name + " 마감 취소", true, closed, who, { "meta/leagueClosed": null });
      this.expect(name + " 플레이오프 시작", true, closed, who, this.playoffStart());
      this.expect(name + " 플레이오프 스코어", true, playoff, who, { "matches/P1/games": game });
    }
    this.expect("일반 학생 마감", false, league, STUDENT, { "meta/leagueClosed": true });
    this.expect("일반 학생 플레이오프 시작", false, closed, STUDENT, this.playoffStart());
    this.expect("일반 학생 스코어", false, league, STUDENT, { "matches/L1_1/games": game });
    this.expect("로그인 안 함", false, league, null, { "meta/leagueClosed": true });
    this.expect("마감 전 플레이오프 시작", false, league, RECORDER, this.playoffStart());
    this.expect("플레이오프 중 다시 시작", false, playoff, RECORDER, this.playoffStart());
    this.expect("플레이오프 중 마감 취소", false, playoff, RECORDER, { "meta/leagueClosed": null });
    this.expect("플레이오프를 리그전으로 되돌리기", false, playoff, RECORDER, { "meta/stage": "league" });
    this.expect("플레이오프 중 시드 바꾸기", false, playoff, RECORDER, { "meta/seeds": ContestRulesCheck.SEEDS });
    this.expect("플레이오프 대전 지우기", false, playoff, RECORDER, { "matches/P1": null });
    this.expect("리그전 대진 바꾸기", false, closed, RECORDER, { "matches/L1_1/blue": "5반" });
    this.expect("리그전 대전 지우기", false, closed, RECORDER, { "matches/L1_1": null });
    this.expect("대회 이름 바꾸기", false, league, RECORDER, { "meta/title": "장난" });
    this.expect("실격 처리", false, league, RECORDER, { "meta/disqualified/1반": true });
    this.expect("이상한 시드", false, closed, RECORDER, Object.assign(this.playoffStart(), { "meta/seeds": ["9반", "1반", "2반", "3반", "4반"] }));
    const link = { "links/L1_1/g1": "m1" };
    this.expect("교사 타이틀 경기 연결", true, league, TEACHER, link);
    this.expect("기록 담당 타이틀 경기 연결", false, league, RECORDER, link);
    this.expect("일반 학생 타이틀 경기 연결", false, league, STUDENT, link);
    this.expect("교사 실격 처리", true, league, TEACHER, { "meta/disqualified/1반": true });
    console.log((this.failed ? "실패 " + this.failed + "건, " : "") + "대회 데이터베이스 규칙 검사 통과 " + this.passed + "건");
    process.exitCode = this.failed ? 1 : 0;
  }
}

new ContestRulesCheck().run();
