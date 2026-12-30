abstract class ContestPrintSheet {
  private static readonly LARGEST_PX = 13;
  private static readonly SMALLEST_PX = 5;
  private static readonly STEP_PX = 0.25;

  constructor(protected readonly tournament: ContestTournament, protected readonly links: ContestLinkedGame[]) {}

  protected abstract readonly name: string;

  protected abstract bodyHtml(): string;

  print(): void {
    const sheet = document.createElement("article");
    sheet.className = "cb-sheet";
    sheet.innerHTML = this.html(new Date());
    document.body.appendChild(sheet);
    ContestPrintSheet.fit(sheet);
    const pageTitle = document.title;
    document.title = this.tournament.meta.title + " " + this.name;
    window.addEventListener("afterprint", () => {
      document.title = pageTitle;
      sheet.remove();
    }, { once: true });
    window.print();
  }

  private html(now: Date): string {
    const joined = ContestLinkList.matchesOf(this.links).length;
    return (
      "<header><h1>" + ContestHtml.escape(this.tournament.meta.title) + " <span>" + this.name + "</span></h1><p>" + ContestPatch.of(this.tournament).label + " 패치 · 입력한 " + this.links.length + "경기 중 " + joined + "경기 집계 · " +
      now.toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" }) + " 기준</p></header>" + this.bodyHtml()
    );
  }

  private static fit(sheet: HTMLElement): void {
    let size = ContestPrintSheet.LARGEST_PX;
    sheet.style.fontSize = size + "px";
    while (size > ContestPrintSheet.SMALLEST_PX && (sheet.scrollHeight > sheet.clientHeight || sheet.scrollWidth > sheet.clientWidth)) {
      size -= ContestPrintSheet.STEP_PX;
      sheet.style.fontSize = size + "px";
    }
  }
}
