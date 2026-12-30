"use strict";
class ContestTitlesSheet extends ContestPrintSheet {
    constructor(tournament, links, streaks) {
        super(tournament, links);
        this.streaks = streaks;
        this.name = "타이틀";
    }
    bodyHtml() {
        const players = new ContestPlayerTally(this.links, this.streaks).list();
        return '<div class="cb-sheetgrid">' + ContestTitleBook.TITLES.map((title) => ContestTitlesSheet.cardHtml(title, title.rows(players, this.tournament))).join("") + "</div>";
    }
    static cardHtml(title, rows) {
        const list = rows.length ? "<ol>" + rows.map((row) => ContestTitlesSheet.rowHtml(row)).join("") + "</ol>" : "<p>기록 없음</p>";
        return "<section><h2>" + title.name + "</h2>" + list + (title.ruleText() ? "<p>" + title.ruleText() + "</p>" : "") + "</section>";
    }
    static rowHtml(row) {
        const cls = row.mark === row.player.cls ? "" : " <small>" + ContestHtml.escape(row.player.cls) + "</small>";
        return "<li" + (row.top ? ' class="cb-sheettop"' : "") + "><i>" + row.mark + "</i><span>" + ContestHtml.escape(row.player.name) + cls + "</span><b>" + row.value + "</b><small>" + ContestHtml.escape(row.note) + "</small></li>";
    }
}
