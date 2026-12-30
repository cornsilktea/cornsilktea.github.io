class ContestBanLoader extends ContestReplayReader<string[]> implements ContestBanSource {
  constructor(replays: () => ReplayStore | null, changed: () => void) {
    super("contest_bans_v1", "bans", "녹화에서 밴 기록 읽기", replays, changed);
  }

  bansOf(matchId: string): string[] | null {
    return this.savedOf(matchId);
  }

  protected measure(file: ReplayFile): string[] {
    return ContestBanList.of(file);
  }
}

class ContestCharTable {
  private static readonly COLUMNS: ReadonlyArray<readonly [string, string]> = [
    ["직업", ""], ["승률", "승리 수 / 픽 수"], ["밴픽률", "(밴 + 픽) / 게임 수"], ["KDA", "(킬 + 어시스트) / 데스"], ["평균 피해량", "(스킬 비율)"],
    ["평균 회복량", ""], ["평균 막은 피해", ""], ["평균 받은 피해", ""], ["평균 기절", ""], ["평균 둔화 점수", "초 × 둔화율"], ["평균 MVP 점수", ""]
  ];

  static html(tally: ContestCharTally): string {
    const head = ContestCharTable.COLUMNS.map(([name, note]) => "<th>" + name + (note ? "<small>" + note + "</small>" : "") + "</th>").join("");
    const rows = tally.rows();
    const body = TeamBattleRoleBook.GROUPS.map((group) => {
      const title = '<tr class="cb-chargroup"><td colspan="' + ContestCharTable.COLUMNS.length + '">' + group.icon + " " + group.name + "</td></tr>";
      return title + rows.filter((row) => row.role.group === group.id).map((row) => ContestCharTable.rowHtml(row, tally)).join("");
    }).join("");
    return "<table><thead><tr>" + head + "</tr></thead><tbody>" + body + "</tbody></table>";
  }

  static sidesText(tally: ContestCharTally): string {
    return "진영 승률: 레드 " + ContestCharTable.percent(tally.redWins, tally.games) + " · 블루 " + ContestCharTable.percent(tally.blueWins, tally.games) + " (" + tally.games + "경기)";
  }

  static outsideText(tally: ContestCharTally): string {
    if (!tally.outsidePicks && !tally.outsideBans) return "";
    return tally.patch.label + "에 없던 캐릭터 기록(픽 " + tally.outsidePicks + "번, 밴 " + tally.outsideBans + "번)은 표에서 뺐습니다.";
  }

  static percent(part: number, whole: number): string {
    return whole ? ((part / whole) * 100).toFixed(1) + "%" : "-";
  }

  private static rowHtml(row: ContestCharRow, tally: ContestCharTally): string {
    const cells = [
      ContestCharTable.pair(ContestCharTable.percent(row.wins, row.picks), "(" + row.wins + " / " + row.picks + ")"),
      ContestCharTable.banPick(row, tally),
      ContestCharTable.kda(row),
      ContestCharTable.damage(row),
      row.role.heal ? ContestCharTable.whole(row.heal) : "-",
      row.role.block ? ContestCharTable.whole(row.blocked) : "-",
      ContestCharTable.whole(row.taken),
      ContestCharTable.tenth(row.stun, "초"),
      ContestCharTable.tenth(row.slow, ""),
      ContestCharTable.whole(row.mvp)
    ];
    return "<tr><td>" + row.role.name + "</td>" + cells.map((cell) => "<td>" + cell + "</td>").join("") + "</tr>";
  }

  private static pair(main: string, small: string): string {
    return "<b>" + main + "</b><small>" + small + "</small>";
  }

  private static banPick(row: ContestCharRow, tally: ContestCharTally): string {
    if (!tally.banGames) return ContestCharTable.pair("-", "(픽 " + row.picks + " / " + tally.games + ")");
    return ContestCharTable.pair(ContestCharTable.percent(row.bans + row.banKnownPicks, tally.banGames), "(밴 " + row.bans + " + 픽 " + row.banKnownPicks + " / " + tally.banGames + ")");
  }

  private static kda(row: ContestCharRow): string {
    if (!row.picks) return "-";
    const average = (total: number): string => (total / row.picks).toFixed(1);
    return ContestCharTable.pair(row.deaths ? ((row.kills + row.assists) / row.deaths).toFixed(2) : "Perfect", "(" + average(row.kills) + " / " + average(row.deaths) + " / " + average(row.assists) + ")");
  }

  private static damage(row: ContestCharRow): string {
    const share = TeamBattleSkillShare.label(row.skill, row.skillBase);
    return share ? ContestCharTable.pair(ContestCharTable.whole(row.dmg), share) : ContestCharTable.whole(row.dmg);
  }

  private static whole(average: ContestAverage): string {
    const value = average.value();
    return value === null ? "-" : String(Math.round(value));
  }

  private static tenth(average: ContestAverage, unit: string): string {
    const value = average.value();
    return value === null ? "-" : value.toFixed(1) + unit;
  }
}

class ContestCharsTab extends ContestRecordTab {
  private static readonly NOTES: ReadonlyArray<string> = [
    "대회 기록에 입력했고 30번 경기 기록과 연결된 경기만 집계합니다. 몰수 경기와 집계에서 뺀 경기는 들어가지 않습니다.",
    "대회를 만든 날의 30번 패치에 있던 캐릭터만 보여 줍니다.",
    "게임 수는 모든 직업이 같습니다. 픽 수가 적은 직업은 한두 판 결과에 승률이 크게 달라집니다.",
    "밴은 다시보기 녹화에서 읽습니다. 녹화를 읽은 경기만으로 밴픽률을 계산하므로 게임 수가 전체 경기 수보다 적을 수 있습니다.",
    "스킬 비율은 입힌 피해 중 기본 공격이 아닌 피해의 비율입니다.",
    "평균 MVP 점수는 결과 화면의 환산 점수를 판마다 평균 낸 값입니다.",
    "둔화 점수는 적에게 새로 건 둔화 시간(초) × 둔화율의 합입니다."
  ];
  readonly id = "chars";
  readonly name = "캐릭터 통계";
  private readonly bans: ContestBanLoader;

  constructor(changed: () => void) {
    super();
    this.bans = new ContestBanLoader(() => ReplayStore.current(), changed);
  }

  bodyHtml(links: ContestLinkedGame[], tournament: ContestTournament): string {
    const matches = ContestLinkList.matchesOf(links);
    const tally = new ContestCharTally(matches, this.bans, ContestPatch.of(tournament));
    const outside = ContestCharTable.outsideText(tally);
    return (
      '<section class="cb-chars"><h2>' + ContestHtml.escape(tournament.meta.title) + " — 직업 통계 (대회 경기 · " + tally.patch.label + " 패치)</h2><p>" + ContestCharTable.sidesText(tally) + "</p>" + (outside ? '<p class="cb-strong">' + outside + "</p>" : "") + this.bans.footHtml(matches) +
      ContestCharTable.html(tally) + "<ul>" + ContestCharsTab.NOTES.map((note) => "<li>" + note + "</li>").join("") + "</ul></section>"
    );
  }

  sheet(links: ContestLinkedGame[], tournament: ContestTournament): ContestPrintSheet {
    return new ContestCharsSheet(tournament, links, this.bans);
  }

  handlers(links: ContestLinkedGame[]): Record<string, () => void> {
    return { bans: () => { this.bans.load(ContestLinkList.matchesOf(links)); } };
  }

  protected unreadText(matches: TeamBattleArchivedMatch[]): string {
    const unread = matches.filter((match) => match.replay && !this.bans.bansOf(match.id)).length;
    return unread ? "밴을 읽지 않은 경기 " + unread + "개 (표 위의 버튼으로 읽기)" : "";
  }
}
