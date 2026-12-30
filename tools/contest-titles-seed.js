// 대회 타이틀 시험 자료: 끝난 리그전 1일차와 그 경기들의 보관소 기록을 만든다(contest-titles-unit.js · contest-board-lab.js 가 같이 쓴다).
class ContestTitlesSeed {
  static CREATED = Date.UTC(2026, 11, 28, 0);
  static CHARS = ["knight", "ranger", "mage"];

  static line(cls, name, team, k, d, a, dmg, extra = {}) {
    const x = Object.assign({ uid: "uid-" + cls + "-" + name, cls: cls ? "1-" + cls[0] : "none", left: 0, ai: 0, heal: 100, blocked: 50 }, extra);
    return [x.uid, x.cls, name, team, x.char || "knight", k, d, a, dmg, x.heal, x.blocked, 0, 0, x.left, x.ai, 0, 0, x.taken === undefined ? d * 400 + k * 90 : x.taken];
  }

  static match(at, blue, red, scoreBlue, scoreRed, options = {}) {
    const lines = [];
    [[blue, scoreBlue, scoreRed], [red, scoreRed, scoreBlue]].forEach(([cls, own, other], team) => {
      ["가", "나", "다"].forEach((letter, i) => {
        const kills = i === 0 ? own - Math.floor(own / 3) * 2 : Math.floor(own / 3);
        lines.push(ContestTitlesSeed.line(cls, cls[0] + "학생" + letter + (options.squad || ""), team, kills, Math.ceil(other / 3), i + 2, kills * 300 + i * 40, Object.assign({ char: ContestTitlesSeed.CHARS[(i + (options.turn || 0)) % 3] }, options.extra)));
      });
    });
    const match = { v: 2, at, mode: "cup", ai: 0, w: scoreBlue > scoreRed ? 0 : 1, s: [scoreBlue, scoreRed], p: lines };
    if (options.named !== false) match.tn = { blue, red };
    return Object.assign(match, options.head);
  }

  static replay(match, kills = null) {
    const players = {}, teams = ["blue", "red"];
    match.p.forEach((line, i) => { players["p" + i] = { nickname: line[2], team: teams[line[3]], acct: { u: line[0], k: line[1] } }; });
    const bans = ["hunter", match.w ? "mage" : "phantom"];
    const order = kills || match.p.flatMap((line, i) => Array.from({ length: line[5] }, (_, n) => [i, (i < 3 ? 3 : 0) + (n % 3)]));
    const ev = order.map(([killer, victim], n) => [1000 * (n + 1), "kills/k" + n, { k: "p" + killer, v: "p" + victim, t: n }]);
    return { v: 1, key: "", b: 1, d: 1000 * (ev.length + 1), at: match.at, build: "1", patch: "v7", init: { players, bans }, ev };
  }

  static fill(rules) {
    const tournament = JSON.parse(JSON.stringify(rules.ContestTournamentFactory.create("시험 대회", ContestTitlesSeed.CREATED)));
    const archive = {};
    let clock = ContestTitlesSeed.CREATED + 3600000;
    for (let order = 1; order <= 5; order++) {
      const match = tournament.matches["L1_" + order];
      match.started = true; match.games = {};
      for (let game = 1; game <= 3; game++) {
        const blue = game % 2 ? match.blue : match.red, red = game % 2 ? match.red : match.blue;
        const kills = { [match.blue]: 10 + order + game, [match.red]: 3 + game };
        match.games["g" + game] = { winner: match.blue, kills };
        archive["m" + order + game] = ContestTitlesSeed.match(clock, blue, red, kills[blue], kills[red], { squad: game > 2 ? "남" : "여", turn: order === 1 ? game : 0, head: { rp: 1 } });
        clock += 600000;
      }
    }
    return { tournament, archive };
  }
}
module.exports = { ContestTitlesSeed };
