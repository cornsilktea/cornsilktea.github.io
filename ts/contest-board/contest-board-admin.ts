class ContestCreateStatus {
  private saving = false;
  private message = "";
  private failed = false;

  isSaving(): boolean {
    return this.saving;
  }

  begin(): void {
    this.saving = true;
    this.message = "";
    this.failed = false;
  }

  finish(message: string, failed: boolean): void {
    this.saving = false;
    this.message = message;
    this.failed = failed;
  }

  buttonHtml(ready: boolean): string {
    return '<button class="cb-btn cb-primary" data-act="create"' + (this.saving || !ready ? " disabled" : "") + ">" + (this.saving ? "만드는 중…" : "새 대회 만들기") + "</button>";
  }

  messageHtml(): string {
    return this.message ? '<p class="' + (this.failed ? "cb-fail" : "cb-saved") + '" role="status">' + ContestHtml.escape(this.message) + "</p>" : "";
  }

  currentHtml(tournament: ContestTournament | null, state: ContestLoadState): string {
    if (state !== "ready") return '<p class="cb-fail">' + ContestLoadNotice.text(state, "") + "</p>";
    if (!tournament) return "<p>지금 대회: <b>아직 없음</b></p>";
    return (
      "<p>지금 대회: <b>" + ContestHtml.escape(tournament.meta.title) + "</b> (" + ContestCreateStatus.timeText(tournament.meta.createdAt) + "에 만듦)</p>" +
      '<p><a class="cb-btn" href="contest-board.html?c=contest&view=record">기록 입력</a> <a class="cb-btn" href="contest-board.html?view=board" target="_blank" rel="noopener">전광판 보기 (새 탭)</a></p>'
    );
  }

  static timeText(at: number): string {
    return new Date(at).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
}

class ContestAdminView {
  private recorders: string[] = [];
  private readonly createStatus = new ContestCreateStatus();

  constructor(private readonly root: HTMLElement, private readonly store: ContestBoardStore) {}

  start(): void {
    this.store.onChange(() => this.render());
    this.root.addEventListener("click", (event) => this.onClick(event));
    this.loadRecorders();
    this.render();
  }

  private async loadRecorders(): Promise<void> {
    this.recorders = await this.store.readRecorders();
    this.render();
  }

  private base(): string {
    return ContestBoardPaths.tournament(this.store.tournamentId() as string);
  }

  private render(): void {
    const tournament = this.store.tournament();
    const focused = document.activeElement as HTMLElement | null;
    const keep = focused && this.root.contains(focused) && focused.tagName === "INPUT" ? { id: focused.id, value: (focused as HTMLInputElement).value } : null;
    this.root.innerHTML = this.createHtml() + (tournament ? this.stageHtml(tournament) + this.disqualifyHtml(tournament) + this.tiebreakHtml(tournament) : "") + this.recordersHtml();
    if (keep && keep.id) {
      const input = document.getElementById(keep.id) as HTMLInputElement | null;
      if (input) { input.value = keep.value; input.focus(); }
    }
  }

  private createHtml(): string {
    return (
      '<div class="cb-card"><h2>대회 만들기</h2><p>새 대회를 만들면 전광판이 새 대회를 보여 줍니다. 이전 대회 자료는 지워지지 않습니다.</p>' +
      '<label>대회 이름 <input id="cb-title" value="학급 대항 e스포츠 대회"></label> ' + this.createStatus.buttonHtml(this.store.loadState() === "ready") + this.createStatus.messageHtml() + this.createStatus.currentHtml(this.store.tournament(), this.store.loadState()) + "</div>"
    );
  }

  private stageHtml(tournament: ContestTournament): string {
    const unresolved = ContestTiebreakPlan.unresolvedGroups(ContestStandings.compute(tournament));
    const finished = ContestLeagueProgress.finishedCount(tournament);
    const total = ContestLeagueProgress.total(tournament);
    const closeNote = tournament.meta.leagueClosed ? "리그전이 마감되었습니다." + (unresolved.length ? " 동률: " + unresolved.map((group) => group.join("·")).join(" / ") : " 동률이 없습니다.") : "리그전 " + finished + "/" + total + "대전 완료";
    const buttons: string[] = [];
    if (ContestStageGate.canClose(tournament)) buttons.push('<button class="cb-btn cb-primary" data-act="close">리그전 마감</button>');
    if (tournament.meta.leagueClosed && tournament.meta.stage === "league") buttons.push('<button class="cb-btn" data-act="reopen">마감 취소</button>');
    if (ContestStageGate.canStartPlayoff(tournament)) buttons.push('<button class="cb-btn cb-primary" data-act="playoff">플레이오프 시작</button>');
    return (
      '<div class="cb-card"><h2>' + ContestHtml.escape(tournament.meta.title) + ' · ' + ContestLabels.stage(tournament) + "</h2><p>" + closeNote + "</p>" +
      (buttons.length ? "<p>" + buttons.join(" ") + "</p>" : "<p class=\"cb-hint\">지금 누를 수 있는 단계 버튼이 없습니다.</p>") + "</div>"
    );
  }

  private classOptions(tournament: ContestTournament): string {
    return tournament.classes.map((cls) => '<option value="' + ContestHtml.escape(cls) + '">' + ContestHtml.escape(cls) + "</option>").join("");
  }

  private disqualifyHtml(tournament: ContestTournament): string {
    const out = Object.keys(tournament.meta.disqualified || {}).filter((cls) => (tournament.meta.disqualified as Record<string, boolean>)[cls]);
    const list = out.length ? out.map((cls) => ContestHtml.escape(cls) + ' <button class="cb-btn cb-small" data-act="undisq" data-cls="' + ContestHtml.escape(cls) + '">실격 취소</button>').join(" · ") : "없음";
    return (
      '<div class="cb-card"><h2>실격 처리</h2><p>실격 반의 남은 대전은 상대 3-0 승, 킬·데스 0 대 0으로 계산됩니다.</p><p>현재 실격: ' + list + "</p>" +
      '<label>반 <select id="cb-disq">' + this.classOptions(tournament) + '</select></label> <button class="cb-btn cb-danger" data-act="disq">실격 처리</button></div>'
    );
  }

  private tiebreakHtml(tournament: ContestTournament): string {
    if (!tournament.meta.leagueClosed) return "";
    return (
      '<div class="cb-card"><h2>타이브레이커 대전 직접 추가</h2><p>동률이 3개 반 이상이면 여기서 한 대전씩 만듭니다. 진영은 리그전 1경기 진영의 반대로 자동 배정됩니다.</p>' +
      '<label>반 A <select id="cb-tb-a">' + this.classOptions(tournament) + '</select></label> <label>반 B <select id="cb-tb-b">' + this.classOptions(tournament) + '</select></label> <button class="cb-btn" data-act="tiebreak">대전 추가</button></div>'
    );
  }

  private recordersHtml(): string {
    const list = this.recorders.length ? this.recorders.map((email) => ContestHtml.escape(email) + ' <button class="cb-btn cb-small" data-act="unrecorder" data-email="' + ContestHtml.escape(email) + '">해제</button>').join("<br>") : "아직 없습니다";
    return (
      '<div class="cb-card"><h2>기록 담당 학생</h2><p>학생의 학교 이메일을 입력하면 그 계정에 <b>대회 관리</b> 버튼이 보이고 기록을 입력할 수 있습니다.</p><p>' + list + "</p>" +
      '<label>이메일 <input id="cb-email" placeholder="학번@dongma.sen.ms.kr"></label> <button class="cb-btn cb-primary" data-act="recorder">지정</button></div>'
    );
  }

  private input(id: string): string {
    return ((document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null)?.value || "").trim();
  }

  private onClick(event: Event): void {
    const button = (event.target as HTMLElement).closest("button") as HTMLElement | null;
    if (!button) return;
    const act = button.getAttribute("data-act");
    const handlers: Record<string, () => Promise<void>> = {
      create: () => this.create(),
      close: () => this.closeLeague(),
      reopen: () => this.save(this.base() + "/meta/leagueClosed", null),
      playoff: () => this.startPlayoff(),
      disq: () => this.save(this.base() + "/meta/disqualified/" + this.input("cb-disq"), true),
      undisq: () => this.save(this.base() + "/meta/disqualified/" + (button.getAttribute("data-cls") as string), null),
      tiebreak: () => this.addTiebreak(),
      recorder: () => this.addRecorder(),
      unrecorder: () => this.removeRecorder(button.getAttribute("data-email") as string)
    };
    if (act && handlers[act]) handlers[act]().catch(() => window.alert("저장하지 못했습니다. 교사 계정으로 로그인했는지 확인하세요."));
  }

  private async save(path: string, value: unknown): Promise<void> {
    await this.store.save(path, value);
  }

  private async create(): Promise<void> {
    if (this.createStatus.isSaving()) return;
    const title = this.input("cb-title") || "학급 대항 e스포츠 대회";
    if (this.store.tournament() && !window.confirm("지금 진행 중인 대회가 있습니다. 새 대회로 전광판을 바꿀까요? (이전 자료는 남습니다)")) return;
    const now = Date.now();
    const id = "t" + now;
    this.createStatus.begin();
    this.render();
    try {
      await this.save(ContestBoardPaths.tournament(id), ContestTournamentFactory.create(title, now));
      await this.save(ContestBoardPaths.CURRENT, id);
      await this.store.refresh();
      const waiting = this.store.pendingCount() > 0;
      this.createStatus.finish(waiting ? "인터넷이 끊겨 아직 저장하지 못했습니다. 연결되면 저절로 저장됩니다." : "✔ 새 대회를 만들었습니다: " + title + " (" + ContestCreateStatus.timeText(now) + ")", waiting);
    } catch (error) {
      this.createStatus.finish("대회를 만들지 못했습니다. 교사 계정으로 로그인했는지 확인하세요.", true);
    }
    this.render();
  }

  private async closeLeague(): Promise<void> {
    const tournament = this.store.tournament() as ContestTournament;
    if (!window.confirm("리그전을 마감할까요? 마감하면 순위가 확정되고 동률은 타이브레이커로 갑니다.")) return;
    await this.save(this.base() + "/meta/leagueClosed", true);
    const closed = Object.assign({}, tournament, { meta: Object.assign({}, tournament.meta, { leagueClosed: true }) });
    const groups = ContestTiebreakPlan.unresolvedGroups(ContestStandings.compute(closed));
    let order = Object.keys(tournament.matches).filter((id) => tournament.matches[id].stage === "tiebreak").length;
    for (const group of groups) {
      if (group.length !== 2) { window.alert(group.join("·") + " 는 3개 반 이상 동률입니다. 아래 '타이브레이커 대전 직접 추가'로 대전을 만드세요."); continue; }
      order += 1;
      await this.save(this.base() + "/matches/" + ContestTiebreakPlan.idOf(group[0], group[1]), ContestTiebreakPlan.matchFor(tournament, group[0], group[1], order));
    }
  }

  private async addTiebreak(): Promise<void> {
    const tournament = this.store.tournament() as ContestTournament;
    const a = this.input("cb-tb-a");
    const b = this.input("cb-tb-b");
    if (!a || !b || a === b) { window.alert("서로 다른 두 반을 고르세요."); return; }
    const order = Object.keys(tournament.matches).filter((id) => tournament.matches[id].stage === "tiebreak").length + 1;
    await this.save(this.base() + "/matches/" + ContestTiebreakPlan.idOf(a, b), ContestTiebreakPlan.matchFor(tournament, a, b, order));
  }

  private async startPlayoff(): Promise<void> {
    const tournament = this.store.tournament() as ContestTournament;
    const seeds = ContestStageGate.seedsFrom(tournament);
    if (!window.confirm("플레이오프를 시작할까요?\n시드: " + seeds.map((cls, index) => (index + 1) + "등 " + cls).join(", "))) return;
    await this.save(this.base() + "/meta/seeds", seeds);
    const matches = ContestPlayoff.startMatches();
    for (const id of Object.keys(matches)) await this.save(this.base() + "/matches/" + id, matches[id]);
    await this.save(this.base() + "/meta/stage", "playoff");
  }

  private async addRecorder(): Promise<void> {
    const email = this.input("cb-email").toLowerCase();
    if (!/^[^@\s]+@dongma\.sen\.ms\.kr$/.test(email)) { window.alert("학교 이메일(@dongma.sen.ms.kr)을 입력하세요."); return; }
    await this.save(ContestBoardPaths.recorder(email), true);
    await this.loadRecorders();
  }

  private async removeRecorder(email: string): Promise<void> {
    await this.save(ContestBoardPaths.recorder(email), null);
    await this.loadRecorders();
  }
}
