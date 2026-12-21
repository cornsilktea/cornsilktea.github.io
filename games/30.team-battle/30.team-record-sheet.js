"use strict";
/* =====================================================================
   30번 대표팀 기록지(2026-12-21 선생님 요청) — 교사 제어판(admin.html) 아레나 탭 전용

   왜: 대회 규정 제4조의2(다른 반 대표 선수들의 개인 통계 제공)에 따라 나눠 줄 인쇄물을 만든다.
   모양: A4 가로 한 장에 한 팀(3명). 선수마다 전체 성적 한 줄 + 많이 쓴 캐릭터 5종. 표는 내 통계 창과 같은 TeamBattleMyStatsTable 로 그린다.
   명단: 선생님이 칸에 적고 그 기기 localStorage 에만 남긴다. 학생 실명이므로 저장소에 넣지 않는다.
   읽기: 만들기를 누를 때만 classStats 1번 + 찾은 선수마다 users/<uid>/stats/teambattle 1번. 쓰기는 없다.
   ===================================================================== */
class TeamRoster {
    static parse(text) {
        const teams = text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "").flatMap((line) => TeamRoster.teamsOf(line));
        if (!teams.length)
            throw new Error("명단을 적어 주세요.");
        return teams;
    }
    static teamsOf(line) {
        const found = /^([1-5])반\s*(.*)$/.exec(line);
        const sides = found ? found[2].split("/") : [];
        if (!found || sides.length !== TeamRoster.TEAM_LABELS.length)
            throw new Error("이 줄을 읽지 못했습니다: " + line + " — \"1반 남 남 남 / 여 여 여\" 모양으로 적어 주세요.");
        return TeamRoster.TEAM_LABELS.map((label, at) => {
            const names = sides[at].split(/\s+/).filter((name) => name !== "").map((name) => (name === TeamRoster.VACANT ? "" : name));
            if (names.length > TeamRoster.TEAM_SIZE)
                throw new Error(found[1] + "반 " + label + "이 " + TeamRoster.TEAM_SIZE + "명보다 많습니다.");
            while (names.length < TeamRoster.TEAM_SIZE)
                names.push("");
            return { classNo: found[1], label, names };
        });
    }
}
TeamRoster.TEAM_SIZE = 3;
TeamRoster.TEAM_LABELS = ["남학생 팀", "여학생 팀"];
TeamRoster.VACANT = "?";
class TeamRecordFinder {
    constructor(classStats) {
        this.classStats = classStats;
    }
    bestGrade(teams) {
        const hits = (grade) => teams.reduce((sum, team) => sum + team.names.filter((name) => name !== "" && this.inClass(grade + "-" + team.classNo, name).length > 0).length, 0);
        return TeamRecordFinder.GRADES.reduce((best, grade) => (hits(grade) > hits(best) ? grade : best), TeamRecordFinder.GRADES[0]);
    }
    find(grade, classNo, name) {
        const own = this.inClass(grade + "-" + classNo, name);
        return own.length ? own : this.inClass(ClassStatsSummary.NONE, name);
    }
    inClass(classKey, name) {
        const students = this.classStats[classKey] || {};
        return Object.keys(students)
            .map((uid) => ({ uid, name: String((students[uid] || {}).n || "") }))
            .filter((student) => TeamRecordFinder.compact(student.name) === name || TeamBattleRepairNames.nickOf(student.name) === name);
    }
    static compact(accountName) {
        return accountName.replace(/\s+/g, "");
    }
}
TeamRecordFinder.GRADES = ["1", "2", "3"];
class TeamRecordLoader {
    constructor(io) {
        this.io = io;
    }
    async load(teams, chosenGrade) {
        const finder = new TeamRecordFinder(((await this.io.read("classStats")) || {}));
        const grade = chosenGrade || finder.bestGrade(teams);
        const pages = await Promise.all(teams.map(async (team) => ({
            title: grade + "학년 " + team.classNo + "반 " + team.label,
            players: await Promise.all(team.names.map((name) => this.playerOf(finder, grade, team.classNo, name)))
        })));
        return { grade, pages };
    }
    async playerOf(finder, grade, classNo, name) {
        if (!name)
            return { name: "", stats: null, note: "" };
        const accounts = finder.find(grade, classNo, name);
        if (accounts.length > 1)
            return { name, stats: null, note: "같은 이름의 계정이 " + accounts.length + "개입니다. 학번을 붙여 적어 주세요(예: 20104홍길동)." };
        if (!accounts.length)
            return { name, stats: null, note: "기록이 있는 계정을 찾지 못했습니다." };
        const stats = AccountStatsMath.normalize(await this.io.read("users/" + accounts[0].uid + "/stats/teambattle"));
        return { name: TeamBattleRepairNames.nickOf(accounts[0].name), stats, note: "" };
    }
}
class TeamRecordSheet {
    constructor(chars, madeAt) {
        this.chars = chars;
        this.madeAt = madeAt;
    }
    html(pages) {
        return "<!doctype html><html lang=\"ko\"><head><meta charset=\"utf-8\"><title>대표팀 기록지</title><style>" + TeamRecordSheet.STYLE + "</style></head><body>"
            + pages.map((page) => this.pageHtml(page)).join("") + "</body></html>";
    }
    pageHtml(page) {
        return "<div class=\"page\"><header><b>" + AccountHtml.esc(page.title) + "</b><span>30번 팀 배틀 아레나 · 대표 선수 기록 (규정 제4조의2)</span><time>" + this.dateText() + " 기준</time></header>"
            + page.players.map((player) => this.playerHtml(player)).join("")
            + "<footer>많이 쓴 캐릭터 순 · 승률 아래는 (승리 / 판 수), KDA 아래는 평균 (킬 / 데스 / 어시스트) · 대회 준비와 작전에만 사용합니다.</footer></div>";
    }
    playerHtml(player) {
        const used = player.stats ? this.usedChars(player.stats) : [];
        const shown = used.slice(0, TeamRecordSheet.TOP_CHARACTERS);
        const rows = player.stats && shown.length ? TeamBattleMyStatsTable.rowsHtml(AccountStatsTable.legacyRows(player.stats), shown) : "";
        return "<section><div class=\"player\"><b>" + (AccountHtml.esc(player.name) || "&nbsp;") + "</b>" + (player.stats ? this.summaryHtml(player.stats, used) : "") + "</div>"
            + "<table><thead>" + TeamBattleMyStatsTable.headHtml() + "</thead><tbody>" + rows + this.blankRows(TeamRecordSheet.TOP_CHARACTERS - shown.length) + "</tbody></table></section>";
    }
    usedChars(stats) {
        const picks = (char) => Number(stats.c?.[char.id]?.n) || 0;
        const wins = (char) => Number(stats.c?.[char.id]?.w) || 0;
        return this.chars.filter((char) => picks(char) > 0).sort((a, b) => picks(b) - picks(a) || wins(b) - wins(a));
    }
    summaryHtml(stats, used) {
        const rest = used.slice(TeamRecordSheet.TOP_CHARACTERS);
        const restPicks = rest.reduce((sum, char) => sum + (Number(stats.c?.[char.id]?.n) || 0), 0);
        const rate = (label, part, whole) => "<span>" + label + " <i>" + AccountHtml.percent(part, whole) + "</i></span>";
        return "<span>" + stats.g + "판 <i>" + stats.w + "승 " + stats.l + "패</i></span>" + rate("승률", stats.w, stats.g) + rate("블루", stats.bw, stats.bg)
            + rate("레드", stats.rw, stats.rg) + rate("MVP율", stats.m, stats.g) + (rest.length ? "<em>그 밖 " + rest.length + "종 " + restPicks + "판</em>" : "");
    }
    blankRows(count) {
        return ("<tr>" + "<td>&nbsp;<small></small></td>".repeat(TeamRecordSheet.COLUMN_COUNT) + "</tr>").repeat(Math.max(0, count));
    }
    dateText() {
        return this.madeAt.getFullYear() + ". " + (this.madeAt.getMonth() + 1) + ". " + this.madeAt.getDate() + ".";
    }
}
TeamRecordSheet.TOP_CHARACTERS = 5;
TeamRecordSheet.COLUMN_COUNT = 11;
TeamRecordSheet.STYLE = `
    @page { size: A4 landscape; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; background: #fff; color: #1B2B20; font-family: "Nanum Gothic", "Malgun Gothic", sans-serif; }
    .page { display: flex; flex-direction: column; justify-content: space-between; width: 297mm; height: 209.5mm; padding: 6mm 9mm; overflow: hidden; break-after: page; }
    .page:last-child { break-after: auto; }
    @media screen { .page { border-bottom: 1px dashed #8A978C; } }
    header { display: flex; align-items: baseline; gap: 12px; padding-bottom: 4px; border-bottom: 3px solid #24402F; }
    header b { font-size: 21px; }
    header span, header time { font-size: 12px; color: #5B6B5E; }
    header time { margin-left: auto; }
    .player { display: flex; align-items: center; gap: 14px; min-height: 28px; padding: 3px 10px; border-radius: 4px 4px 0 0; background: #24402F; color: #C9D2C3; font-size: 13px; }
    .player b { color: #fff; font-size: 16px; }
    .player i { color: #fff; font-style: normal; font-weight: 700; }
    .player em { margin-left: auto; font-size: 12px; font-style: normal; }
    table { width: 100%; border: 1px solid #C9D2C3; border-collapse: collapse; table-layout: fixed; white-space: nowrap; }
    th { padding: 2px; background: #EAF0E6; color: #3B4B40; font-size: 11px; line-height: 1.2; }
    th small { display: block; font-size: 9.5px; font-weight: 400; }
    td { padding: 1.5px 2px; border-top: 1px solid #E4E8DE; font-size: 13px; font-weight: 700; line-height: 1.15; text-align: center; }
    td small { display: block; min-height: 12px; color: #5B6B5E; font-size: 10.5px; font-weight: 400; }
    td:nth-child(2) b { color: #A6502A; }
    .nm { width: 11%; padding-left: 8px; text-align: left; }
    tr.grp { display: none; }
    footer { color: #5B6B5E; font-size: 10.5px; }`;
class TeamRecordPanel {
    constructor(io, parts, chars) {
        this.io = io;
        this.parts = parts;
        this.chars = chars;
    }
    bind() {
        this.parts.roster.value = this.savedRoster();
        this.parts.roster.addEventListener("change", () => this.saveRoster());
        this.parts.make.addEventListener("click", () => { void this.make(); });
        this.parts.print.addEventListener("click", () => { this.parts.frame.contentWindow?.print(); });
    }
    async make() {
        this.saveRoster();
        this.parts.make.disabled = true;
        this.parts.print.disabled = true;
        this.parts.frame.hidden = true;
        this.say("기록을 불러오는 중…");
        try {
            const { grade, pages } = await new TeamRecordLoader(this.io).load(TeamRoster.parse(this.parts.roster.value), this.parts.grade.value);
            await this.show(new TeamRecordSheet(this.chars, new Date()).html(pages));
            this.parts.print.disabled = false;
            this.say(this.resultText(grade, pages));
        }
        catch (error) {
            this.say("만들지 못했습니다: " + (error instanceof Error ? error.message : String(error)));
        }
        finally {
            this.parts.make.disabled = false;
        }
    }
    show(html) {
        return new Promise((resolve) => {
            this.parts.frame.addEventListener("load", () => resolve(), { once: true });
            this.parts.frame.hidden = false;
            this.parts.frame.srcdoc = html;
        });
    }
    resultText(grade, pages) {
        const vacant = pages.reduce((sum, page) => sum + page.players.filter((player) => !player.name).length, 0);
        const notes = pages.flatMap((page) => page.players.filter((player) => player.note).map((player) => "⚠ " + page.title + " " + player.name + ": " + player.note));
        return [grade + "학년 " + pages.length + "장을 만들었습니다." + (vacant ? " 아직 정하지 않은 자리 " + vacant + "곳은 빈칸입니다." : "")].concat(notes).join("\n");
    }
    say(text) {
        this.parts.msg.textContent = text;
    }
    savedRoster() {
        try {
            return localStorage.getItem(TeamRecordPanel.STORAGE_KEY) || "";
        }
        catch {
            return "";
        }
    }
    saveRoster() {
        try {
            localStorage.setItem(TeamRecordPanel.STORAGE_KEY, this.parts.roster.value);
        }
        catch {
            return;
        }
    }
}
TeamRecordPanel.STORAGE_KEY = "teambattle_record_roster_v1";
