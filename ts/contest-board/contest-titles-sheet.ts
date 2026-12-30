class ContestTitlesSheet extends ContestPrintSheet {
  protected readonly name = "타이틀";

  constructor(tournament: ContestTournament, links: ContestLinkedGame[], private readonly streaks: ContestStreakLoader) {
    super(tournament, links);
  }

  protected bodyHtml(): string {
    const players = new ContestPlayerTally(this.links, this.streaks).list();
    return '<div class="cb-sheetgrid">' + ContestTitleBook.TITLES.map((title) => ContestTitlesSheet.cardHtml(title, title.rows(players, this.tournament))).join("") + "</div>";
  }

  private static cardHtml(title: ContestTitle, rows: ContestTitleRow[]): string {
    const list = rows.length ? "<ol>" + rows.map((row) => ContestTitlesSheet.rowHtml(row)).join("") + "</ol>" : "<p>기록 없음</p>";
    return "<section><h2>" + title.name + "</h2>" + list + (title.ruleText() ? "<p>" + title.ruleText() + "</p>" : "") + "</section>";
  }

  private static rowHtml(row: ContestTitleRow): string {
    const cls = row.mark === row.player.cls ? "" : " <small>" + ContestHtml.escape(row.player.cls) + "</small>";
    return "<li" + (row.top ? ' class="cb-sheettop"' : "") + "><i>" + row.mark + "</i><span>" + ContestHtml.escape(row.player.name) + cls + "</span><b>" + row.value + "</b><small>" + ContestHtml.escape(row.note) + "</small></li>";
  }
}
