class ContestArchiveLoader {
  private static readonly BATCH = 300;
  private static readonly DAY_MS = 86400000;
  private static readonly KOREA_MS = 9 * 3600000;
  private readonly byId = new Map<string, TeamBattleArchivedMatch>();

  constructor(private readonly store: ContestBoardStore) {}

  matches(): TeamBattleArchivedMatch[] {
    return Array.from(this.byId.values());
  }

  static dayStartOf(at: number): number {
    return Math.floor((at + ContestArchiveLoader.KOREA_MS) / ContestArchiveLoader.DAY_MS) * ContestArchiveLoader.DAY_MS - ContestArchiveLoader.KOREA_MS;
  }

  async load(tournamentCreatedAt: number): Promise<void> {
    const from = ContestArchiveLoader.dayStartOf(tournamentCreatedAt);
    const found = new Map<string, TeamBattleArchivedMatch>();
    const seen = new Set<string>();
    let until = 0;
    for (;;) {
      const raw = await this.store.readArchive(from, until, ContestArchiveLoader.BATCH);
      const keys = Object.keys(raw).filter((key) => !seen.has(key));
      for (const key of keys) {
        seen.add(key);
        const match = TeamBattleArchive.decode(raw[key], key);
        if (match) found.set(key, match);
      }
      const oldest = Math.min(...Object.keys(raw).map((key) => Number((raw[key] as { at?: number }).at) || from));
      if (!keys.length || Object.keys(raw).length < ContestArchiveLoader.BATCH) break;
      until = oldest;
    }
    this.byId.clear();
    found.forEach((match, key) => this.byId.set(key, match));
  }
}

class ContestTitleCards {
  static html(links: ContestLinkedGame[], tournament: ContestTournament, streaks: ContestStreakLoader): string {
    const players = new ContestPlayerTally(links, streaks).list();
    const foot = streaks.footHtml(ContestTitleCards.matchesOf(links));
    return '<div class="cb-titles">' + ContestTitleBook.TITLES.map((title) => ContestTitleCards.cardHtml(title, title.rows(players, tournament), title instanceof ContestStreakTitle ? foot : "")).join("") + "</div>";
  }

  static matchesOf(links: ContestLinkedGame[]): TeamBattleArchivedMatch[] {
    return links.map((link) => link.match).filter((match): match is TeamBattleArchivedMatch => match !== null);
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

class ContestLinkList {
  private static readonly LABELS: Record<ContestLinkStatus, readonly [string, string]> = {
    auto: ["찾음", "cb-done"],
    guessed: ["찾음 (선수 반으로 추정)", "cb-done"],
    picked: ["직접 고름", "cb-done"],
    choose: ["고르기 필요", "cb-live"],
    missing: ["기록 없음", "cb-live"],
    skipped: ["제외함", "cb-wait"],
    forfeit: ["몰수 (선수 기록 없음)", "cb-wait"]
  };
  private showAll = false;
  private openKey = "";

  static keyOf(link: ContestLinkedGame): string {
    return link.played.matchId + "/" + ContestGameKeys.keyOf(link.played.game);
  }

  static needsCare(link: ContestLinkedGame): boolean {
    return link.status === "choose" || link.status === "missing";
  }

  toggleAll(): void {
    this.showAll = !this.showAll;
  }

  toggle(key: string): void {
    this.openKey = this.openKey === key ? "" : key;
  }

  close(): void {
    this.openKey = "";
  }

  html(links: ContestLinkedGame[], tournament: ContestTournament): string {
    if (!links.length) return "";
    const shown = this.showAll ? links : links.filter((link) => ContestLinkList.needsCare(link) || ContestLinkList.keyOf(link) === this.openKey);
    const button = '<button class="cb-btn cb-small" data-act="all">' + (this.showAll ? "확인할 경기만 보기" : "모든 경기 보기") + "</button>";
    const rows = shown.map((link) => this.rowHtml(link, tournament)).join("") || '<p class="cb-hint">확인할 경기가 없습니다.</p>';
    return '<div class="cb-card cb-links"><h2>경기 연결 ' + button + "</h2>" + rows + "</div>";
  }

  private rowHtml(link: ContestLinkedGame, tournament: ContestTournament): string {
    const { played } = link;
    const key = ContestLinkList.keyOf(link);
    const [label, tone] = ContestLinkList.LABELS[link.status];
    const open = key === this.openKey;
    const change = link.status === "forfeit" ? "" : '<button class="cb-btn cb-small" data-act="open" data-key="' + key + '" aria-expanded="' + open + '">' + (open ? "닫기" : link.match ? "바꾸기" : "고르기") + "</button>";
    return (
      '<div class="cb-linkrow"><b>' + ContestMatchName.of(tournament, played.matchId) + " " + played.game + "경기</b><span>" + ContestLinkList.scoreHtml([played.blue, played.red], [played.record.kills[played.blue], played.record.kills[played.red]]) +
      '</span><span class="cb-st ' + tone + '">' + label + "</span><small>" + (link.match ? ContestLinkList.whenText(link.match.at) + ContestLinkList.differenceText(link) : "") + "</small>" + change + "</div>" + (open ? this.choicesHtml(link, key) : "")
    );
  }

  private static differenceText(link: ContestLinkedGame): string {
    const match = link.match as TeamBattleArchivedMatch;
    return ContestArchiveReader.sameScore(match, link.sides as [string, string], link.played) ? "" : " · 스코어가 다름 (" + match.score[0] + " : " + match.score[1] + ")";
  }

  private choicesHtml(link: ContestLinkedGame, key: string): string {
    const choices = link.candidates.map((match) => this.choiceHtml(match, link, key)).join("") || '<p class="cb-hint">두 반이나 스코어가 맞는 판을 찾지 못했습니다. 경기 기록이 저장되지 않았을 수 있습니다.</p>';
    const reset = link.status === "picked" || link.status === "skipped" ? '<button class="cb-btn cb-small" data-act="auto" data-key="' + key + '">자동으로 되돌리기</button> ' : "";
    const skip = link.status === "skipped" ? "" : '<button class="cb-btn cb-small" data-act="skip" data-key="' + key + '">이 경기는 집계에서 빼기</button>';
    return '<div class="cb-choices">' + choices + "<p>" + reset + skip + "</p></div>";
  }

  private choiceHtml(match: TeamBattleArchivedMatch, link: ContestLinkedGame, key: string): string {
    const sides = ContestArchiveReader.sidesOf(match);
    const classes: [string, string] = sides ? sides.classes : ["블루", "레드"];
    const team = (number: number): string => ContestHtml.escape(match.players.filter((line) => line.team === number).map((line) => line.name).join(", "));
    const chosen = match === link.match;
    return (
      '<button class="cb-choice' + (chosen ? " cb-chosen" : "") + '" data-act="choose" data-key="' + key + '" data-match="' + ContestHtml.escape(match.id) + '"><b>' + ContestLinkList.whenText(match.at) + "</b><span>" +
      ContestLinkList.scoreHtml(classes, match.score) + "</span><small>" + team(0) + " / " + team(1) + "</small>" + (chosen ? "<em>지금 연결됨</em>" : "") + "</button>"
    );
  }

  private static scoreHtml(classes: readonly string[], score: readonly number[]): string {
    return ContestTeamChip.html(classes[0], "blue") + " <b>" + score[0] + " : " + score[1] + "</b> " + ContestTeamChip.html(classes[1], "red");
  }

  private static whenText(at: number): string {
    return new Date(at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  }
}

abstract class ContestLinkedGamesView {
  protected links: ContestLinkedGame[] = [];
  private readonly loader: ContestArchiveLoader;
  private loading = false;
  private loadedFor = "";
  private failed = false;

  constructor(private readonly root: HTMLElement, protected readonly store: ContestBoardStore) {
    this.loader = new ContestArchiveLoader(store);
  }

  protected abstract bodyHtml(links: ContestLinkedGame[], tournament: ContestTournament): string;

  protected abstract handlers(button: HTMLElement): Record<string, () => void>;

  protected careHtml(): string {
    return "";
  }

  protected toolsHtml(): string {
    return "";
  }

  start(): void {
    this.store.onChange(() => this.onStoreChange());
    this.root.addEventListener("click", (event) => this.onClick(event));
    this.onStoreChange();
  }

  private onStoreChange(): void {
    const id = this.store.tournamentId();
    if (this.store.tournament() && id && id !== this.loadedFor) {
      this.loadedFor = id;
      this.load();
      return;
    }
    this.render();
  }

  private async load(): Promise<void> {
    const tournament = this.store.tournament();
    if (!tournament || this.loading) return;
    this.loading = true;
    this.failed = false;
    this.render();
    try {
      await this.loader.load(tournament.meta.createdAt);
    } catch (error) {
      this.failed = true;
    }
    this.loading = false;
    this.render();
  }

  protected render(): void {
    const tournament = this.store.tournament();
    if (!tournament) {
      this.root.innerHTML = '<p class="cb-empty">' + ContestLoadNotice.text(this.store.loadState(), "아직 만들어진 대회가 없습니다.") + "</p>";
      return;
    }
    const matches = this.loader.matches();
    if (!matches.length && (this.loading || this.failed)) {
      this.root.innerHTML = this.loading ? '<p class="cb-empty">경기 기록을 불러오는 중입니다…</p>' : '<div class="cb-card">' + this.failHtml() + this.reloadHtml() + "</div>";
      return;
    }
    const links = new ContestGameLinker(matches).link(tournament);
    this.links = links;
    this.root.innerHTML = this.statusHtml(links) + this.bodyHtml(links, tournament);
  }

  private failHtml(): string {
    return this.failed ? '<p class="cb-fail" role="status">경기 기록을 읽지 못했습니다. 인터넷 연결과 로그인을 확인하고 다시 눌러 주세요.</p>' : "";
  }

  private reloadHtml(): string {
    return '<button class="cb-btn" data-act="reload"' + (this.loading ? " disabled" : "") + ">" + (this.loading ? "읽는 중…" : "경기 기록 다시 읽기") + "</button>";
  }

  private statusHtml(links: ContestLinkedGame[]): string {
    const joined = links.filter((link) => link.match).length;
    const care = links.filter((link) => ContestLinkList.needsCare(link)).length;
    const out = links.length - joined - care;
    const text = "입력한 " + links.length + "경기 중 <b>" + joined + "경기</b> 집계" + (care ? ' · <b class="cb-strong">' + care + "경기는 확인 필요</b>" + this.careHtml() : "") + (out ? " · 몰수·제외 " + out + "경기" : "");
    return '<div class="cb-card cb-titlestatus"><p>' + text + "</p><div>" + this.toolsHtml() + this.reloadHtml() + "</div>" + this.failHtml() + "</div>";
  }

  private onClick(event: Event): void {
    const button = (event.target as HTMLElement).closest("button") as HTMLElement | null;
    if (!button) return;
    const handlers: Record<string, () => void> = Object.assign({ reload: () => { this.load(); } }, this.handlers(button));
    const act = button.getAttribute("data-act");
    if (act && handlers[act]) handlers[act]();
  }
}

class ContestTitlesView extends ContestLinkedGamesView {
  private readonly list = new ContestLinkList();
  private readonly streaks = new ContestStreakLoader(() => ReplayStore.current(), () => this.render());

  protected bodyHtml(links: ContestLinkedGame[], tournament: ContestTournament): string {
    return ContestTitleCards.html(links, tournament, this.streaks) + this.list.html(links, tournament);
  }

  protected toolsHtml(): string {
    return '<button class="cb-btn cb-primary" data-act="sheet">PDF로 저장 (A4 1장)</button> ';
  }

  private printSheet(): void {
    const tournament = this.store.tournament();
    if (!tournament) return;
    const matches = ContestTitleCards.matchesOf(this.links);
    const care = this.links.filter((link) => ContestLinkList.needsCare(link)).length;
    const uncounted = matches.filter((match) => match.replay && !this.streaks.streaksOf(match.id)).length;
    const gaps = [care ? "· 연결되지 않은 경기 " + care + "개" : "", uncounted ? "· 연속 킬을 계산하지 않은 경기 " + uncounted + "개 (연속 킬 카드의 버튼으로 계산)" : ""].filter(Boolean);
    if (gaps.length && !window.confirm("아직 빠진 기록이 있습니다.\n" + gaps.join("\n") + "\n\n이대로 저장할까요?")) return;
    new ContestTitlesSheet(tournament, this.links, this.streaks).print();
  }

  protected handlers(button: HTMLElement): Record<string, () => void> {
    const key = button.getAttribute("data-key") || "";
    return {
      sheet: () => this.printSheet(),
      streaks: () => { this.streaks.load(ContestTitleCards.matchesOf(this.links)); },
      all: () => { this.list.toggleAll(); this.render(); },
      open: () => { this.list.toggle(key); this.render(); },
      choose: () => this.saveLink(key, button.getAttribute("data-match")),
      skip: () => this.saveLink(key, ContestGameLinker.SKIP),
      auto: () => this.saveLink(key, null)
    };
  }

  private saveLink(key: string, value: string | null): void {
    this.list.close();
    this.store.save(ContestBoardPaths.tournament(this.store.tournamentId() as string) + "/links/" + key, value)
      .catch(() => window.alert("저장하지 못했습니다. 교사 계정으로 로그인했는지 확인하세요."));
  }
}
