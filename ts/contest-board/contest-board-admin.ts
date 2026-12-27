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
  private readonly stage: ContestStageControl;

  constructor(private readonly root: HTMLElement, private readonly store: ContestBoardStore) {
    this.stage = new ContestStageControl(store);
  }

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
    this.root.innerHTML = this.createHtml() + (tournament ? this.stageHtml(tournament) + this.disqualifyHtml(tournament) : "") + this.recordersHtml();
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
    const buttons = this.stage.buttonsHtml(tournament);
    return (
      '<div class="cb-card"><h2>' + ContestHtml.escape(tournament.meta.title) + ' · ' + ContestLabels.stage(tournament) + "</h2><p>" + ContestHtml.escape(this.stage.noteText(tournament)) + "</p>" +
      (buttons ? "<p>" + buttons + "</p>" : "<p class=\"cb-hint\">지금 누를 수 있는 단계 버튼이 없습니다.</p>") + "</div>"
    );
  }

  private classOptions(tournament: ContestTournament): string {
    return tournament.classes.map((cls) => '<option value="' + ContestHtml.escape(cls) + '">' + ContestHtml.escape(cls) + "</option>").join("");
  }

  private disqualifyHtml(tournament: ContestTournament): string {
    const out = Object.keys(tournament.meta.disqualified || {}).filter((cls) => (tournament.meta.disqualified as Record<string, boolean>)[cls]);
    const list = out.length ? out.map((cls) => ContestHtml.escape(cls) + ' <button class="cb-btn cb-small" data-act="undisq" data-cls="' + ContestHtml.escape(cls) + '">실격 취소</button>').join(" · ") : "없음";
    return (
      '<div class="cb-card"><h2>실격 처리</h2><p>실격 반의 남은 대전은 상대 3-0 승, 스코어 0 대 0으로 계산됩니다.</p><p>현재 실격: ' + list + "</p>" +
      '<label>반 <select id="cb-disq">' + this.classOptions(tournament) + '</select></label> <button class="cb-btn cb-danger" data-act="disq">실격 처리</button></div>'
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
      close: () => this.stage.run("close"),
      reopen: () => this.stage.run("reopen"),
      playoff: () => this.stage.run("playoff"),
      disq: () => this.save(this.base() + "/meta/disqualified/" + this.input("cb-disq"), true),
      undisq: () => this.save(this.base() + "/meta/disqualified/" + (button.getAttribute("data-cls") as string), null),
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
