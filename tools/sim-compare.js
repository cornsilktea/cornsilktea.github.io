const fs = require("fs");
const path = require("path");

class ShardSet {
  constructor(dir, games, seed, count) {
    this.games = [];
    for (let i = 0; i < count; i++) {
      const file = path.join(dir, "sim-shard-" + games + "-" + seed + "-" + count + "-" + i + ".html");
      this.games = this.games.concat(JSON.parse(fs.readFileSync(file, "utf8")));
    }
  }
}

class CharacterTally {
  static FIELDS = ["dmg", "taken", "heal", "blocked", "kills", "deaths", "assists", "mvp", "gaugeFull"];

  constructor(id) {
    this.id = id;
    this.n = 0;
    this.wins = 0;
    this.draws = 0;
    this.sums = {};
    CharacterTally.FIELDS.forEach((key) => { this.sums[key] = 0; });
  }

  add(game, line) {
    this.n++;
    if (game.winner === "draw") this.draws++;
    else if (game.winner === line.team) this.wins++;
    CharacterTally.FIELDS.forEach((key) => { this.sums[key] += Number(line[key]) || 0; });
  }

  get decided() { return this.n - this.draws; }
  get winRate() { return this.decided ? this.wins / this.decided : 0; }
  mean(key) { return this.n ? this.sums[key] / this.n : 0; }
}

class RunSummary {
  constructor(games) {
    this.games = games;
    this.chars = {};
    this.blue = 0;
    this.red = 0;
    this.draws = 0;
    this.kills = 0;
    games.forEach((game) => {
      if (game.winner === "draw") this.draws++;
      else if (game.winner === "blue") this.blue++;
      else this.red++;
      this.kills += game.blue + game.red;
      game.chars.forEach((line) => {
        (this.chars[line.char] || (this.chars[line.char] = new CharacterTally(line.char))).add(game, line);
      });
    });
  }
}

class Html {
  static esc(text) {
    return String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }
}

class ComparisonReport {
  constructor(options) {
    this.options = options;
    this.before = options.before;
    this.after = options.after;
    this.names = options.names;
  }

  static pct(value) { return (value * 100).toFixed(1) + "%"; }
  static signed(value, digits, unit) { return (value > 0 ? "+" : "") + value.toFixed(digits) + (unit || ""); }

  significant(a, b) {
    const n = Math.min(a.decided, b.decided);
    const p = (a.winRate + b.winRate) / 2;
    const error = Math.sqrt(2 * p * (1 - p) / Math.max(1, n));
    return Math.abs(b.winRate - a.winRate) > 2 * error;
  }

  rows() {
    return Object.keys(this.before.chars).map((id) => {
      const a = this.before.chars[id], b = this.after.chars[id];
      const info = this.names[id] || { name: id, role: "?" };
      return { id, info, a, b, delta: b.winRate - a.winRate, significant: this.significant(a, b) };
    });
  }

  roleRows(rows) {
    const roles = {};
    rows.forEach((row) => {
      const r = roles[row.info.role] || (roles[row.info.role] = { gaugeA: 0, gaugeB: 0, winA: 0, winB: 0, count: 0, name: row.info.roleName || row.info.role });
      r.gaugeA += row.a.mean("gaugeFull"); r.gaugeB += row.b.mean("gaugeFull");
      r.winA += row.a.winRate; r.winB += row.b.winRate; r.count++;
    });
    return Object.keys(roles).map((key) => ({ key, ...roles[key] }));
  }

  cell(text, cls) { return "<td" + (cls ? ' class="' + cls + '"' : "") + ">" + text + "</td>"; }

  rowHtml(row) {
    const deltaClass = row.significant ? (row.delta > 0 ? "up" : "down") : "flat";
    const diff = (key, digits) => ComparisonReport.signed(row.b.mean(key) - row.a.mean(key), digits);
    return "<tr>" + this.cell(Html.esc(row.info.name), "nm") + this.cell(Html.esc(row.info.roleName || row.info.role), "nm")
      + this.cell(ComparisonReport.pct(row.a.winRate)) + this.cell(ComparisonReport.pct(row.b.winRate))
      + this.cell(ComparisonReport.signed(row.delta * 100, 1, "%p") + (row.significant ? " ●" : ""), deltaClass)
      + this.cell(row.a.mean("dmg").toFixed(0) + " → " + row.b.mean("dmg").toFixed(0))
      + this.cell(row.a.mean("taken").toFixed(0) + " → " + row.b.mean("taken").toFixed(0))
      + this.cell(diff("kills", 2)) + this.cell(diff("deaths", 2))
      + this.cell((row.a.mean("gaugeFull") * 100).toFixed(1) + "% → " + (row.b.mean("gaugeFull") * 100).toFixed(1) + "%")
      + "</tr>";
  }

  html() {
    const rows = this.rows().sort((x, y) => x.info.role.localeCompare(y.info.role) || y.delta - x.delta);
    const sorted = rows.slice().sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
    const topMoves = sorted.slice(0, 8).map((r) => Html.esc(r.info.name) + " " + ComparisonReport.signed(r.delta * 100, 1, "%p")).join(", ");
    const total = (run) => run.blue + run.red + run.draws;
    const cards = [["판 수", total(this.before) + " / " + total(this.after)], ["무승부", this.before.draws + " → " + this.after.draws], ["블루 승", this.before.blue + " → " + this.after.blue], ["레드 승", this.before.red + " → " + this.after.red], ["판당 처치(양 팀 합)", (this.before.kills / total(this.before)).toFixed(2) + " → " + (this.after.kills / total(this.after)).toFixed(2)]];
    const sig = rows.filter((r) => r.significant).length;
    return "<!doctype html><html lang=\"ko\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + Html.esc(this.options.title) + "</title><style>"
      + "body{margin:0;background:#F4F1E8;color:#23302A;font-family:'Nanum Gothic','Malgun Gothic',sans-serif}#app{max-width:1280px;margin:0 auto;padding:20px 16px 48px}"
      + "h1{font-size:22px;margin:0 0 4px}.sub{color:#5B6B62;font-size:13px;margin-bottom:14px;line-height:1.6}"
      + ".cards{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:16px}.card{background:#fff;border-radius:10px;padding:10px 14px;min-width:120px;box-shadow:0 1px 3px rgba(0,0,0,.08)}.card b{display:block;font-size:18px}.card span{font-size:12px;color:#5B6B62}"
      + "h2{font-size:17px;margin:22px 0 8px}.wrap{overflow-x:auto;background:#fff;border-radius:10px;box-shadow:0 1px 3px rgba(0,0,0,.08)}table{border-collapse:collapse;width:100%;font-size:13px;white-space:nowrap}"
      + "th,td{padding:7px 9px;text-align:right;border-bottom:1px solid #E6E1D3}th{background:#EEF2EC}td.nm,th.nm{text-align:left}.up{color:#1B7F3B;font-weight:700}.down{color:#B5402A;font-weight:700}.flat{color:#6B766F}"
      + ".note{font-size:12px;color:#5B6B62;margin-top:8px;line-height:1.7}</style></head><body><div id=\"app\"><h1>" + Html.esc(this.options.title) + "</h1><div class=\"sub\">" + this.options.subtitle + "</div>"
      + "<div class=\"cards\">" + cards.map((c) => "<div class=\"card\"><b>" + c[1] + "</b><span>" + c[0] + "</span></div>").join("") + "</div>"
      + "<h2>요약</h2><div class=\"note\">승률 변화가 큰 순서: " + topMoves + ". 통계적으로 의미 있는 변화(● 표시)는 " + sig + "명 / " + rows.length + "명입니다.</div>"
      + "<h2>캐릭터별 비교 (이전 → 이후)</h2><div class=\"wrap\"><table><thead><tr><th class=\"nm\">캐릭터</th><th class=\"nm\">직업군</th><th>승률 이전</th><th>승률 이후</th><th>차이</th><th>판당 피해</th><th>판당 받은 피해</th><th>처치 차</th><th>쓰러짐 차</th><th>게이지 가득 찬 시간 비율</th></tr></thead><tbody>"
      + rows.map((r) => this.rowHtml(r)).join("") + "</tbody></table></div>"
      + "<h2>직업군 평균</h2><div class=\"wrap\"><table><thead><tr><th class=\"nm\">직업군</th><th>승률 이전</th><th>승률 이후</th><th>게이지 가득 찬 시간 이전</th><th>이후</th></tr></thead><tbody>"
      + this.roleRows(rows).map((r) => "<tr>" + this.cell(Html.esc(r.name), "nm") + this.cell(ComparisonReport.pct(r.winA / r.count)) + this.cell(ComparisonReport.pct(r.winB / r.count)) + this.cell((r.gaugeA / r.count * 100).toFixed(1) + "%") + this.cell((r.gaugeB / r.count * 100).toFixed(1) + "%") + "</tr>").join("") + "</tbody></table></div>"
      + "<div class=\"note\">" + this.options.notes.map((n) => "· " + n).join("<br>") + "</div></div></body></html>";
  }
}

class CompareCommand {
  static run(argv) {
    const [dir, base, after, namesFile, out, title] = argv;
    const spec = (text) => text.split(",").map(Number);
    const [bg, bs, bc] = spec(base), [ag, as, ac] = spec(after);
    const before = new RunSummary(new ShardSet(dir, bg, bs, bc).games);
    const afterRun = new RunSummary(new ShardSet(dir, ag, as, ac).games);
    const summary = JSON.parse(fs.readFileSync(namesFile, "utf8"));
    const names = {};
    summary.rows.forEach((row) => { names[row.id] = { name: row.name, role: row.role, roleName: summary.roles[row.role] ? summary.roles[row.role].name : row.role }; });
    const report = new ComparisonReport({
      before, after: afterRun, names, title: title || "30번 시뮬레이션 비교",
      subtitle: "같은 시드(" + bs + ")·같은 맵 순서·약한 조합 회피 설정으로 5,000판씩. 이전 = 고치기 전 코드, 이후 = 고친 코드.",
      notes: [
        "승률은 무승부를 뺀 값입니다. ● 는 같은 판 수끼리 비교했을 때 차이가 오차(2배 표준오차)보다 큰 경우입니다.",
        "같은 시드로 돌려도 한 번의 행동이 달라지면 이후 판이 달라지므로, ●가 없는 승률 차이는 우연한 흔들림으로 봅니다.",
        "게이지 가득 찬 시간 비율은 경기 중 스킬 게이지가 최대(10)였던 시간의 비율입니다.",
        "시뮬레이션은 AI 기준 수치이고 사람 경기와 다릅니다."
      ].concat(process.env.EXTRA_NOTES ? process.env.EXTRA_NOTES.split("|") : [])
    });
    fs.writeFileSync(out, report.html(), "utf8");
    return out;
  }
}

if (require.main === module) {
  console.log("saved " + CompareCommand.run(process.argv.slice(2)));
}
