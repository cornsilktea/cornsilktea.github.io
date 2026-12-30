class ContestTitlesSheet {
  private static readonly LARGEST_PX = 13;
  private static readonly SMALLEST_PX = 5;
  private static readonly STEP_PX = 0.25;

  constructor(private readonly tournament: ContestTournament, private readonly links: ContestLinkedGame[], private readonly streaks: ContestStreakLoader) {}

  print(): void {
    const sheet = document.createElement("article");
    sheet.className = "cb-sheet";
    sheet.innerHTML = this.html(new Date());
    document.body.appendChild(sheet);
    ContestTitlesSheet.fit(sheet);
    const pageTitle = document.title;
    document.title = this.tournament.meta.title + " 타이틀";
    window.addEventListener("afterprint", () => {
      document.title = pageTitle;
      sheet.remove();
    }, { once: true });
    window.print();
  }

  html(now: Date): string {
    const players = new ContestPlayerTally(this.links, this.streaks).list();
    const cards = ContestTitleBook.TITLES.map((title) => ContestTitlesSheet.cardHtml(title, title.rows(players, this.tournament))).join("");
    const joined = ContestTitleCards.matchesOf(this.links).length;
    return (
      "<header><h1>" + ContestHtml.escape(this.tournament.meta.title) + " <span>타이틀</span></h1><p>입력한 " + this.links.length + "경기 중 " + joined + "경기 집계 · " +
      now.toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" }) + ' 기준</p></header><div class="cb-sheetgrid">' + cards + "</div>"
    );
  }

  private static cardHtml(title: ContestTitle, rows: ContestTitleRow[]): string {
    const list = rows.length ? "<ol>" + rows.map((row) => ContestTitlesSheet.rowHtml(row)).join("") + "</ol>" : "<p>기록 없음</p>";
    return "<section><h2>" + title.name + "</h2>" + list + (title.ruleText() ? "<p>" + title.ruleText() + "</p>" : "") + "</section>";
  }

  private static rowHtml(row: ContestTitleRow): string {
    const cls = row.mark === row.player.cls ? "" : " <small>" + ContestHtml.escape(row.player.cls) + "</small>";
    return "<li" + (row.top ? ' class="cb-sheettop"' : "") + "><i>" + row.mark + "</i><span>" + ContestHtml.escape(row.player.name) + cls + "</span><b>" + row.value + "</b><small>" + ContestHtml.escape(row.note) + "</small></li>";
  }

  private static fit(sheet: HTMLElement): void {
    let size = ContestTitlesSheet.LARGEST_PX;
    sheet.style.fontSize = size + "px";
    while (size > ContestTitlesSheet.SMALLEST_PX && (sheet.scrollHeight > sheet.clientHeight || sheet.scrollWidth > sheet.clientWidth)) {
      size -= ContestTitlesSheet.STEP_PX;
      sheet.style.fontSize = size + "px";
    }
  }
}
