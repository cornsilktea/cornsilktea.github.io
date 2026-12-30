class ContestTitleCards {
  static html(links: ContestLinkedGame[], tournament: ContestTournament, streaks: ContestStreakLoader): string {
    const players = new ContestPlayerTally(links, streaks).list();
    const foot = streaks.footHtml(ContestLinkList.matchesOf(links));
    return '<div class="cb-titles">' + ContestTitleBook.TITLES.map((title) => ContestTitleCards.cardHtml(title, title.rows(players, tournament), title instanceof ContestStreakTitle ? foot : "")).join("") + "</div>";
  }

  private static cardHtml(title: ContestTitle, rows: ContestTitleRow[], foot: string): string {
    const winners = rows.filter((row) => row.top);
    const rest = rows.filter((row) => !row.top);
    const rule = title.ruleText() ? '<p class="cb-titlerule">' + title.ruleText() + "</p>" : "";
    const body = rows.length ? winners.map((row) => ContestTitleCards.winnerHtml(row)).join("") : '<p class="cb-hint">아직 없음</p>';
    const list = rest.length ? "<ol>" + rest.map((row) => ContestTitleCards.rowHtml(row)).join("") + "</ol>" : "";
    return '<section class="cb-titlecard"><h2>' + title.name + "</h2>" + body + list + rule + foot + "</section>";
  }

  private static winnerHtml(row: ContestTitleRow): string {
    return '<div class="cb-titlewin"><span><b>' + ContestHtml.escape(row.player.name) + "</b> " + ContestTeamChip.html(row.player.cls, "neutral") + "</span><strong>" + row.value + "</strong><small>" + ContestHtml.escape(row.note) + "</small></div>";
  }

  private static rowHtml(row: ContestTitleRow): string {
    return "<li><i>" + row.mark + "</i><span>" + ContestHtml.escape(row.player.name) + " <small>" + ContestHtml.escape(row.player.cls) + "</small></span><b>" + row.value + "</b><small>" + ContestHtml.escape(row.note) + "</small></li>";
  }
}

class ContestTitlesTab extends ContestRecordTab {
  readonly id = "titles";
  readonly name = "타이틀";
  private readonly streaks: ContestStreakLoader;

  constructor(changed: () => void) {
    super();
    this.streaks = new ContestStreakLoader(() => ReplayStore.current(), changed);
  }

  bodyHtml(links: ContestLinkedGame[], tournament: ContestTournament): string {
    return ContestTitleCards.html(links, tournament, this.streaks);
  }

  sheet(links: ContestLinkedGame[], tournament: ContestTournament): ContestPrintSheet {
    return new ContestTitlesSheet(tournament, links, this.streaks);
  }

  handlers(links: ContestLinkedGame[]): Record<string, () => void> {
    return { streaks: () => { this.streaks.load(ContestLinkList.matchesOf(links)); } };
  }

  protected unreadText(matches: TeamBattleArchivedMatch[]): string {
    const unread = matches.filter((match) => match.replay && !this.streaks.streaksOf(match.id)).length;
    return unread ? "연속 킬을 계산하지 않은 경기 " + unread + "개 (연속 킬 카드의 버튼으로 계산)" : "";
  }
}
