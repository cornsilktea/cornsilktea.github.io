class ContestCharsSheet extends ContestPrintSheet {
  private static readonly NOTES = "평균은 한 판 기준. 밴픽률은 녹화에서 밴을 읽은 경기만으로 계산. 스킬 비율은 입힌 피해 중 기본 공격이 아닌 피해. 둔화 점수는 건 둔화 시간(초) × 둔화율의 합. 몰수·제외 경기는 빠짐.";
  protected readonly name = "캐릭터 통계";

  constructor(tournament: ContestTournament, links: ContestLinkedGame[], private readonly bans: ContestBanSource) {
    super(tournament, links);
  }

  protected bodyHtml(): string {
    const tally = new ContestCharTally(ContestLinkList.matchesOf(this.links), this.bans, ContestPatch.of(this.tournament));
    const outside = ContestCharTable.outsideText(tally);
    return '<div class="cb-sheetchars"><p>' + ContestCharTable.sidesText(tally) + "</p>" + ContestCharTable.html(tally) + "<p>" + ContestCharsSheet.NOTES + (outside ? " " + outside : "") + "</p></div>";
  }
}
