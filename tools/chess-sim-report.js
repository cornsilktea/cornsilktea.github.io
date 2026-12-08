// 43번 아레나 체스: chess-sim.js --json 결과(조정 전·후)를 읽어 탭·정렬 표가 있는 HTML 보고서를 만든다.
// 쓰는 법: node tools/chess-sim-report.js --after sim-reports/43-after.json [--before sim-reports/43-before.json] [--notes 패치노트.json] [--out sim-reports/43-report.html]
// 패치노트 JSON 모양: [{ "name": "결투가", "kind": "기물", "lines": [{ "label": "체력", "from": "400", "to": "450", "dir": "up" }] }]
// 판정 기준: 한 판 인원(지금 4명)의 가운데 순위(4명이면 2.5)가 보통. 0.3 이상 좋으면 초록(강함), 0.3 이상 나쁘면 빨강(약함). 맞대결은 55% 이상 초록, 40% 미만 빨강.
const fs = require("fs");
const path = require("path");
const load = require("./chess-load");

class ReportArgs {
  constructor(argv) {
    const get = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
    this.after = get("--after");
    this.before = get("--before");
    this.notes = get("--notes");
    this.out = get("--out") || "sim-reports/43-report.html";
    if (!this.after) throw new Error("--after 결과 JSON 이 필요합니다");
  }
}

class SimRun {
  constructor(file) {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    this.meta = raw.meta;
    this.s = raw.sheet;
    for (const key of ["unit", "trait", "combo", "style", "item", "duelRows", "monster"]) this.s[key] = new Map(this.s[key]);
  }

  get games() { return this.meta.games; }
  get players() { let n = 0; this.s.style.forEach((e) => { n += e.n; }); return Math.round(n / this.games); }
  get midRank() { return (this.players + 1) / 2; }
  static avg(list) { return list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0; }
  static quant(list, q) { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0; }

  tally(kind, key) {
    const e = this.s[kind].get(key);
    if (!e || !e.n) return null;
    return { n: e.n, first: e.top / e.n, top2: e.top2 / e.n, rank: e.sum / e.n, star: e.stars / e.n, pick: e.n / (this.games * this.players) };
  }

  duel(cost, unit) {
    const r = this.s.duelRows.get(cost + ":" + unit);
    return r && r.n ? { score: r.score / r.n, time: r.time / r.n } : null;
  }

  summary() {
    const s = this.s;
    const finished = s.duelTimes.filter((t) => t >= 0);
    const within = (sec) => finished.filter((t) => t <= sec).length / Math.max(1, s.duels);
    return {
      rounds: SimRun.avg(s.gameRounds), minutes: SimRun.avg(s.gameMinutes),
      minutes10: SimRun.quant(s.gameMinutes, 0.1), minutes90: SimRun.quant(s.gameMinutes, 0.9),
      duels: s.duels, draw: s.duelDraws / Math.max(1, s.duels), median: SimRun.quant(finished, 0.5),
      within15: within(15), within20: within(20),
      star2: s.star2 / this.games, star3: s.star3 / this.games, threeGames: s.gamesWithThree / this.games,
      threeByCost: s.threeByCost.map((v) => v / this.games)
    };
  }
}

class Html {
  static esc(text) { return String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); }
  static pct(v, digits = 1) { return v == null ? "-" : (100 * v).toFixed(digits) + "%"; }
  static num(v, digits = 2) { return v == null ? "-" : v.toFixed(digits); }

  static rankTone(rank, mid) { return rank == null ? "" : rank <= mid - 0.3 ? "good" : rank >= mid + 0.3 ? "bad" : ""; }
  static scoreTone(score) { return score == null ? "" : score >= 0.55 ? "good" : score < 0.4 ? "bad" : ""; }

  static delta(now, was, digits, unit, lowerIsBetter) {
    if (now == null || was == null) return { text: "-", value: 0, tone: "" };
    const d = now - was;
    const shown = unit === "%" ? (100 * d).toFixed(1) + "%p" : d.toFixed(digits);
    const better = lowerIsBetter ? d < 0 : d > 0;
    const tiny = Math.abs(d) < (unit === "%" ? 0.005 : 0.05);
    return { text: (d > 0 ? "+" : "") + shown, value: d, tone: tiny ? "" : better ? "up" : "down" };
  }

  static cell(text, sortValue, tone) {
    const v = sortValue == null ? "" : ' data-v="' + Html.esc(sortValue) + '"';
    return "<td" + v + (tone ? ' class="' + tone + '"' : "") + ">" + text + "</td>";
  }
}

class ReportTab {
  constructor(id, title) { this.id = id; this.title = title; }
  body() { return ""; }
  render() { return '<section class="tab" id="tab-' + this.id + '"><h2>' + Html.esc(this.title) + "</h2>" + this.body() + "</section>"; }

  static table(head, rows, note) {
    const th = head.map((h, i) => '<th data-col="' + i + '">' + Html.esc(h) + "</th>").join("");
    return (note ? '<p class="note">' + note + "</p>" : "") + '<div class="wrap"><table class="sort"><thead><tr>' + th + "</tr></thead><tbody>" + rows.map((r) => "<tr>" + r + "</tr>").join("") + "</tbody></table></div>";
  }
}

class SummaryTab extends ReportTab {
  constructor(after, before) { super("summary", "전체 요약"); this.after = after; this.before = before; }

  card(label, now, was, fmt, lowerIsBetter) {
    const change = was == null ? "" : '<div class="was">조정 전 ' + fmt(was) + "</div>";
    return '<div class="card"><div class="lbl">' + label + '</div><div class="val">' + fmt(now) + "</div>" + change + "</div>";
  }

  body() {
    const a = this.after.summary();
    const b = this.before ? this.before.summary() : null;
    const pick = (k) => (b ? b[k] : null);
    const f1 = (v) => v.toFixed(1), f2 = (v) => v.toFixed(2), p = (v) => Html.pct(v);
    let html = '<div class="cards">';
    html += this.card("판 수", this.after.games, this.before ? this.before.games : null, (v) => v.toLocaleString() + "판");
    html += this.card("평균 라운드", a.rounds, pick("rounds"), f1);
    html += this.card("평균 판 길이", a.minutes, pick("minutes"), (v) => v.toFixed(1) + "분");
    html += this.card("대결 무승부", a.draw, pick("draw"), p);
    html += this.card("대결 15초 안 끝남", a.within15, pick("within15"), p);
    html += this.card("대결 중앙값", a.median, pick("median"), (v) => v.toFixed(1) + "초");
    html += this.card("2성 / 판", a.star2, pick("star2"), f1);
    html += this.card("3성 / 판", a.star3, pick("star3"), f2);
    html += this.card("3성이 나온 판", a.threeGames, pick("threeGames"), p);
    html += "</div>";
    html += '<p class="note">판 길이 10%~90%: ' + a.minutes10.toFixed(1) + "분 ~ " + a.minutes90.toFixed(1) + "분 · 3성 코스트별(판당) 1코 " + a.threeByCost[1].toFixed(2) + " · 2코 " + a.threeByCost[2].toFixed(2) + " · 3코 " + a.threeByCost[3].toFixed(3) + " · 4코 " + a.threeByCost[4].toFixed(3) + "</p>";
    html += "<h3>몬스터 라운드 승리 비율</h3>" + this.monsterTable();
    return html;
  }

  monsterTable() {
    const rows = [...this.after.s.monster].sort((x, y) => x[0] - y[0]).map(([round, e]) => {
      const now = e.win / e.n;
      const was = this.before && this.before.s.monster.get(round);
      const wasRate = was ? was.win / was.n : null;
      const d = Html.delta(now, wasRate, 1, "%", false);
      return Html.cell((round >= 18 ? "18~" : round) + "라운드", round) + Html.cell(Html.pct(now), now) + Html.cell(Html.pct(wasRate), wasRate) + Html.cell(d.text, d.value, d.tone) + Html.cell(e.n.toLocaleString(), e.n);
    });
    return ReportTab.table(["라운드", "승리 비율", "조정 전", "변화", "전투 수"], rows);
  }
}

class TallyTab extends ReportTab {
  constructor(id, title, kind, after, before, options) {
    super(id, title);
    this.kind = kind; this.after = after; this.before = before;
    this.label = options.label; this.min = options.min || 1; this.extraHead = options.extraHead || []; this.extra = options.extra || (() => []);
    this.note = options.note || "";
  }

  keys() { return [...this.after.s[this.kind].keys()].filter((k) => this.after.s[this.kind].get(k).n >= this.min); }

  body() {
    const head = ["이름", ...this.extraHead, "채용 수", "채용률", "1등", "2등 안", "평균 순위", "순위 변화", "1등 변화"];
    const rows = this.keys().map((k) => {
      const t = this.after.tally(this.kind, k);
      const w = this.before ? this.before.tally(this.kind, k) : null;
      const dr = Html.delta(t.rank, w && w.rank, 2, "", true);
      const df = Html.delta(t.first, w && w.first, 1, "%", false);
      return Html.cell(Html.esc(this.label(k)), this.label(k)) + this.extra(k, t, w).join("") +
        Html.cell(t.n.toLocaleString(), t.n) + Html.cell(Html.pct(t.pick), t.pick) + Html.cell(Html.pct(t.first), t.first) +
        Html.cell(Html.pct(t.top2), t.top2) + Html.cell(Html.num(t.rank), t.rank, Html.rankTone(t.rank, this.after.midRank)) +
        Html.cell(dr.text, dr.value, dr.tone) + Html.cell(df.text, df.value, df.tone);
    });
    return ReportTab.table(head, rows, this.note);
  }
}

class DuelTab extends ReportTab {
  constructor(K, after, before) { super("duel", "같은 코스트 맞대결"); this.K = K; this.after = after; this.before = before; }

  body() {
    let html = '<p class="note">같은 코스트 기물끼리 2성 4명씩 맞붙인 결과입니다. 행 기물이 이긴 비율(무승부 0.5), 상대마다 ' + this.after.meta.duel + "판씩.</p>";
    for (const cost of [1, 2, 3, 4]) {
      const rows = this.K.ChessUnitBook.ofCost(cost).map((u) => {
        const r = this.after.duel(cost, u.id);
        const w = this.before ? this.before.duel(cost, u.id) : null;
        const d = Html.delta(r && r.score, w && w.score, 1, "%", false);
        return Html.cell(Html.esc(u.name), u.name) + Html.cell(Html.pct(r && r.score), r && r.score, Html.scoreTone(r && r.score)) +
          Html.cell(Html.pct(w && w.score), w && w.score) + Html.cell(d.text, d.value, d.tone) + Html.cell(r ? r.time.toFixed(1) + "초" : "-", r && r.time);
      });
      html += "<h3>" + cost + "코스트</h3>" + ReportTab.table(["기물", "이긴 비율", "조정 전", "변화", "평균 전투"], rows);
    }
    return html;
  }
}

class PatchTab extends ReportTab {
  constructor(notes) { super("patch", "패치 노트"); this.notes = notes; }

  body() {
    if (!this.notes.length) return '<p class="note">바뀐 수치가 없습니다.</p>';
    return this.notes.map((group) => {
      const lines = group.lines.map((l) => {
        const mark = l.dir === "up" ? '<span class="buff">▲</span>' : l.dir === "down" ? '<span class="nerf">▼</span>' : "";
        return "<li>" + Html.esc(l.label) + " " + Html.esc(l.from) + " → <b class=\"" + (l.dir === "up" ? "buff" : l.dir === "down" ? "nerf" : "") + '">' + Html.esc(l.to) + "</b> " + mark + "</li>";
      }).join("");
      return '<div class="patch"><h3>■ ' + Html.esc(group.name) + (group.kind ? ' <small>' + Html.esc(group.kind) + "</small>" : "") + "</h3><ul>" + lines + "</ul>" + (group.why ? '<p class="why">' + Html.esc(group.why) + "</p>" : "") + "</div>";
    }).join("");
  }
}

class ChessSimReportPage {
  static STYLE = `
:root{--bg:#1b2420;--panel:#25302b;--line:#3a4741;--text:#eef2ef;--dim:#9fb0a7;--accent:#D97B4F;--good:#4caf6e;--bad:#e05a5a}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:"Nanum Gothic","Malgun Gothic",sans-serif;font-size:14px}
header{padding:18px 24px;border-bottom:3px solid var(--accent)}h1{margin:0 0 4px;font-size:22px}header p{margin:0;color:var(--dim)}
nav{display:flex;flex-wrap:wrap;gap:6px;padding:12px 24px;position:sticky;top:0;background:var(--bg);z-index:2;border-bottom:1px solid var(--line)}
nav button{background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:8px;padding:7px 14px;font:inherit;cursor:pointer}
nav button.on{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:bold}
main{padding:16px 24px 40px}.tab{display:none}.tab.on{display:block}h2{margin:4px 0 12px}h3{margin:20px 0 8px;font-size:16px}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}
.card{background:var(--panel);border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:10px;padding:12px}
.lbl{color:var(--dim);font-size:12px}.val{font-size:22px;font-weight:bold;margin-top:4px}.was{color:var(--dim);font-size:12px;margin-top:2px}
.note{color:var(--dim);margin:6px 0 10px}
table{border-collapse:collapse;width:100%;background:var(--panel)}
th,td{padding:6px 10px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}th:first-child,td:first-child{text-align:left}
.wrap{overflow-x:auto;margin-bottom:8px;border-radius:10px}th{background:#2e3a34;cursor:pointer;user-select:none}th.asc::after{content:" ▲"}th.desc::after{content:" ▼"}
tr:hover td{background:#2c3832}td.good{color:var(--good);font-weight:bold}td.bad{color:var(--bad);font-weight:bold}
td.up{color:var(--good)}td.down{color:var(--bad)}
.patch{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px 16px;margin-bottom:10px}
.patch h3{margin:4px 0}.patch small{color:var(--dim);font-weight:normal}.patch ul{margin:6px 0;padding-left:20px}.patch li{margin:3px 0}
.buff{color:#ff6b6b}.nerf{color:#5aa0ff}.why{color:var(--dim);margin:4px 0 2px}
.legend span{display:inline-block;margin-right:14px}
@media(max-width:600px){header,main{padding-left:12px;padding-right:12px}nav{padding:8px 12px}th,td{padding:5px 7px;font-size:13px}.val{font-size:19px}}`;

  static SCRIPT = `
class ReportTabs{constructor(){this.buttons=[...document.querySelectorAll("nav button")];this.buttons.forEach(b=>b.addEventListener("click",()=>this.show(b.dataset.tab)));this.show(this.buttons[0].dataset.tab)}
show(id){this.buttons.forEach(b=>b.classList.toggle("on",b.dataset.tab===id));document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("on",t.id==="tab-"+id))}}
class SortableTable{constructor(table){this.table=table;this.heads=[...table.querySelectorAll("th")];this.heads.forEach((h,i)=>h.addEventListener("click",()=>this.sort(i,h)))}
sort(i,h){const asc=!h.classList.contains("asc");this.heads.forEach(x=>x.classList.remove("asc","desc"));h.classList.add(asc?"asc":"desc");const body=this.table.tBodies[0];
const key=r=>{const c=r.cells[i];const v=c.dataset.v;const n=parseFloat(v);return v!==""&&!isNaN(n)?n:(v||c.textContent)};
[...body.rows].sort((a,b)=>{const x=key(a),y=key(b);const r=typeof x==="number"&&typeof y==="number"?x-y:String(x).localeCompare(String(y),"ko");return asc?r:-r}).forEach(r=>body.appendChild(r))}}
new ReportTabs();document.querySelectorAll("table.sort").forEach(t=>new SortableTable(t));`;

  constructor(K, args) {
    this.K = K;
    this.after = new SimRun(args.after);
    this.before = args.before ? new SimRun(args.before) : null;
    this.notes = args.notes ? JSON.parse(fs.readFileSync(args.notes, "utf8")) : [];
  }

  tabs() {
    const { ChessUnitBook, ChessTraitBook, ChessItemBook } = this.K;
    const { after, before } = this;
    const games = after.games;
    const costMean = (cost) => {
      const ranks = ChessUnitBook.ofCost(cost).map((u) => after.tally("unit", u.id)).filter(Boolean).map((t) => t.rank);
      return SimRun.avg(ranks);
    };
    const unitExtra = (k, t) => {
      const u = ChessUnitBook.get(k);
      const d = after.duel(u.cost, k);
      const gap = t.rank - costMean(u.cost);
      const gapTone = gap <= -0.2 ? "good" : gap >= 0.2 ? "bad" : "";
      return [Html.cell(u.cost, u.cost), Html.cell(Html.esc(ChessTraitBook.get(u.origin).name), ChessTraitBook.get(u.origin).name), Html.cell(Html.esc(ChessTraitBook.get(u.role).name), ChessTraitBook.get(u.role).name),
        Html.cell((gap > 0 ? "+" : "") + gap.toFixed(2), gap, gapTone), Html.cell(Html.num(t.star, 2), t.star), Html.cell(Html.pct(d && d.score), d && d.score, Html.scoreTone(d && d.score))];
    };
    return [
      new SummaryTab(after, before),
      new PatchTab(this.notes),
      new TallyTab("unit", "기물별 성적(최종 판에 있던 기물)", "unit", after, before, { label: (k) => ChessUnitBook.get(k).name, extraHead: ["코스트", "출신", "역할", "같은 코스트 대비", "평균 별", "맞대결"], extra: unitExtra, note: "평균 순위는 한 판 " + after.players + "명 중 순위(1등이 가장 좋음, 보통 " + after.midRank.toFixed(1) + "). 0.3 이상 좋으면 초록, 0.3 이상 나쁘면 빨강. 비싼 기물은 이긴 사람 판에 많이 남으므로 \"같은 코스트 대비\"(같은 코스트 기물들 평균 순위와의 차이, 음수가 강함)로 비교하세요. 같은 기물을 여러 개 가졌으면 한 번만 셉니다." }),
      new TallyTab("trait", "시너지 단계별 성적", "trait", after, before, { label: (k) => k, min: Math.max(10, Math.round(games * 0.002)), note: "최종 판에서 켜져 있던 시너지 단계마다 그 플레이어의 순위를 셉니다." }),
      new TallyTab("combo", "주 조합(가장 높은 시너지 2개)", "combo", after, before, { label: (k) => k, min: Math.max(10, Math.round(games * 0.01)), note: "판 수의 1% 넘게 나온 조합만 보여 줍니다." }),
      new TallyTab("item", "아이템(최종 판 장착)", "item", after, before, { label: (k) => ChessItemBook.label(k), min: 10 }),
      new TallyTab("style", "봇 성향", "style", after, before, { label: (k) => ({ collector: "모으기형", grower: "성장형", synergy: "조합형" })[k] || k }),
      new DuelTab(this.K, after, before)
    ];
  }

  render() {
    const tabs = this.tabs();
    const m = this.after.meta;
    const sub = "조정 후 " + m.games.toLocaleString() + "판" + (this.before ? " · 조정 전 " + this.before.games.toLocaleString() + "판" : "") + " · 씨앗 " + m.seed + " · 맞대결 상대마다 " + m.duel + "판 · " + new Date(m.at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" });
    return "<!DOCTYPE html><html lang=\"ko\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>43번 아레나 체스 밸런스 보고서</title><meta name=\"claude:search\" content=\"자동 대국 전략 게임의 밸런스 시뮬레이션 보고서입니다. 수치 조정 전후 각 만 판의 결과를 기물·시너지·조합·아이템·봇 성향·같은 코스트 맞대결 탭으로 나눠 보여 줍니다. 어두운 초록 바탕에 주황 강조선, 머리를 눌러 정렬하는 표와 초록·빨강 판정 색이 있습니다. 패치 노트 탭은 바뀐 수치를 이전에서 새 값으로 적습니다.\"><style>" + ChessSimReportPage.STYLE + "</style></head><body>" +
      "<header><h1>43번 아레나 체스 · 밸런스 시뮬레이션 보고서</h1><p>" + Html.esc(sub) + "</p><p class=\"legend\"><span>표 머리를 누르면 정렬</span><span style=\"color:#4caf6e\">초록: 강함·좋아짐</span><span style=\"color:#e05a5a\">빨강: 약함·나빠짐</span></p></header>" +
      "<nav>" + tabs.map((t) => '<button data-tab="' + t.id + '">' + Html.esc(t.title.replace(/\(.*\)/, "").trim()) + "</button>").join("") + "</nav>" +
      "<main>" + tabs.map((t) => t.render()).join("") + "</main><script>" + ChessSimReportPage.SCRIPT + "</script></body></html>";
  }

  save(out) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, this.render(), "utf8");
    console.log("보고서 저장: " + out);
  }

  static main(argv) {
    const args = new ReportArgs(argv);
    new ChessSimReportPage(load(), args).save(args.out);
  }
}

ChessSimReportPage.main(process.argv.slice(2));
