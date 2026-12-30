"use strict";
class ContestTitleCards {
    static html(links, tournament, streaks) {
        const players = new ContestPlayerTally(links, streaks).list();
        const foot = streaks.footHtml(ContestLinkList.matchesOf(links));
        return '<div class="cb-titles">' + ContestTitleBook.TITLES.map((title) => ContestTitleCards.cardHtml(title, title.rows(players, tournament), title instanceof ContestStreakTitle ? foot : "")).join("") + "</div>";
    }
    static cardHtml(title, rows, foot) {
        const winners = rows.filter((row) => row.top);
        const rest = rows.filter((row) => !row.top);
        const rule = title.ruleText() ? '<p class="cb-titlerule">' + title.ruleText() + "</p>" : "";
        const body = rows.length ? winners.map((row) => ContestTitleCards.winnerHtml(row)).join("") : '<p class="cb-hint">아직 없음</p>';
        const list = rest.length ? "<ol>" + rest.map((row) => ContestTitleCards.rowHtml(row)).join("") + "</ol>" : "";
        return '<section class="cb-titlecard"><h2>' + title.name + "</h2>" + body + list + rule + foot + "</section>";
    }
    static winnerHtml(row) {
        return '<div class="cb-titlewin"><span><b>' + ContestHtml.escape(row.player.name) + "</b> " + ContestTeamChip.html(row.player.cls, "neutral") + "</span><strong>" + row.value + "</strong><small>" + ContestHtml.escape(row.note) + "</small></div>";
    }
    static rowHtml(row) {
        return "<li><i>" + row.mark + "</i><span>" + ContestHtml.escape(row.player.name) + " <small>" + ContestHtml.escape(row.player.cls) + "</small></span><b>" + row.value + "</b><small>" + ContestHtml.escape(row.note) + "</small></li>";
    }
}
class ContestTitlesTab extends ContestRecordTab {
    constructor(changed) {
        super();
        this.id = "titles";
        this.name = "타이틀";
        this.streaks = new ContestStreakLoader(() => ReplayStore.current(), changed);
    }
    bodyHtml(links, tournament) {
        return ContestTitleCards.html(links, tournament, this.streaks);
    }
    sheet(links, tournament) {
        return new ContestTitlesSheet(tournament, links, this.streaks);
    }
    handlers(links) {
        return { streaks: () => { this.streaks.load(ContestLinkList.matchesOf(links)); } };
    }
    unreadText(matches) {
        const unread = matches.filter((match) => match.replay && !this.streaks.streaksOf(match.id)).length;
        return unread ? "연속 킬을 계산하지 않은 경기 " + unread + "개 (연속 킬 카드의 버튼으로 계산)" : "";
    }
}
