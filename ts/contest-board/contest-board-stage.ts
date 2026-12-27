class ContestStageControl {
  private static readonly ACTIONS = ["close", "reopen", "playoff"];
  private running = false;

  constructor(private readonly store: ContestBoardStore, private readonly onPlayoffStarted: () => void = () => undefined) {}

  noteText(tournament: ContestTournament): string {
    const meta = tournament.meta;
    if (meta.stage !== "league") return "플레이오프를 진행하고 있습니다. 시드: " + ContestStageControl.seedText(meta.seeds || []);
    if (!meta.leagueClosed) return "리그전 " + ContestLeagueProgress.finishedCount(tournament) + "/" + ContestLeagueProgress.total(tournament) + "대전 완료";
    const tied = ContestRankDraw.tiedGroups(ContestStandings.compute(tournament));
    return "리그전이 마감되었습니다." + (tied.length ? " 상대 전적까지 같은 반: " + ContestStageControl.tiedText(tied) + " (플레이오프를 시작할 때 추첨합니다)" : " 순위가 모두 정해졌습니다.");
  }

  buttonsHtml(tournament: ContestTournament): string {
    const buttons: string[] = [];
    if (ContestStageGate.canClose(tournament)) buttons.push('<button class="cb-btn cb-primary" data-act="close">리그전 마감</button>');
    if (ContestStageGate.canStartPlayoff(tournament)) buttons.push('<button class="cb-btn" data-act="reopen">마감 취소</button>', '<button class="cb-btn cb-primary" data-act="playoff">플레이오프 시작</button>');
    return buttons.join(" ");
  }

  recorderCardHtml(tournament: ContestTournament, isTeacher: boolean): string {
    if (!ContestStageGate.isLeagueOver(tournament)) return "";
    const action = isTeacher ? '<div class="cb-actions">' + this.buttonsHtml(tournament) + "</div>" : '<p class="cb-hint">리그전 마감과 플레이오프 시작은 선생님 계정에서 할 수 있습니다.</p>';
    return '<section class="cb-stagecard"><h3>' + (tournament.meta.leagueClosed ? "플레이오프 준비" : "리그전이 모두 끝났습니다") + "</h3><p>" + ContestHtml.escape(this.noteText(tournament)) + "</p>" + action + "</section>";
  }

  handles(act: string | null): boolean {
    return act !== null && ContestStageControl.ACTIONS.includes(act);
  }

  async run(act: string): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      if (act === "close") await this.close();
      else if (act === "reopen") await this.store.save(this.base() + "/meta/leagueClosed", null);
      else if (act === "playoff") await this.startPlayoff();
    } finally {
      this.running = false;
    }
  }

  private base(): string {
    return ContestBoardPaths.tournament(this.store.tournamentId() as string);
  }

  private async close(): Promise<void> {
    if (!window.confirm("리그전을 마감할까요? 승리 수·득실이 모두 같은 반은 상대 전적으로 순위가 정해집니다.")) return;
    await this.store.save(this.base() + "/meta/leagueClosed", true);
  }

  private async startPlayoff(): Promise<void> {
    const tournament = this.store.tournament() as ContestTournament;
    const tied = ContestRankDraw.tiedGroups(ContestStandings.compute(tournament));
    if (tied.length && !window.confirm(ContestStageControl.tiedText(tied) + "은 상대 전적까지 같습니다. 지금 추첨으로 순위를 정할까요?")) return;
    const seeds = ContestStageGate.seedsFrom(tournament);
    if (!window.confirm("플레이오프를 시작할까요?\n시드: " + ContestStageControl.seedText(seeds))) return;
    const base = this.base();
    await this.store.save(base + "/meta/seeds", seeds);
    const matches = ContestPlayoff.startMatches();
    for (const id of Object.keys(matches)) await this.store.save(base + "/matches/" + id, matches[id]);
    await this.store.save(base + "/meta/stage", "playoff");
    this.onPlayoffStarted();
  }

  private static seedText(seeds: string[]): string {
    return seeds.map((cls, index) => index + 1 + "등 " + cls).join(", ");
  }

  private static tiedText(tied: string[][]): string {
    return tied.map((group) => group.join("·")).join(" / ");
  }
}
