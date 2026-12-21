class ContestRecorderDraft {
  winner: string | null = null;
  kills: Record<string, string> = {};

  reset(): void {
    this.winner = null;
    this.kills = {};
  }
}

class ContestRecorderView {
  private selectedId: string | null = null;
  private forfeitFor: number | null = null;
  private readonly draft = new ContestRecorderDraft();
  private draftKey = "";

  constructor(private readonly root: HTMLElement, private readonly store: ContestBoardStore, private readonly isTeacher: boolean) {}

  start(): void {
    this.store.onChange(() => this.render());
    this.root.addEventListener("click", (event) => this.onClick(event));
    this.root.addEventListener("input", (event) => this.onInput(event));
    this.root.addEventListener("keydown", (event) => this.onKey(event));
    this.render();
  }

  private tournament(): ContestTournament | null {
    return this.store.tournament();
  }

  private activeId(tournament: ContestTournament): string | null {
    if (this.selectedId && tournament.matches[this.selectedId]) return this.selectedId;
    return ContestNextMatch.idOf(tournament);
  }

  private render(): void {
    const tournament = this.tournament();
    if (!tournament) {
      this.root.innerHTML = '<p class="cb-empty">' + ContestLoadNotice.text(this.store.loadState(), "아직 만들어진 대회가 없습니다. 선생님이 관리 화면에서 대회를 만들어야 합니다.") + "</p>";
      return;
    }
    const focused = document.activeElement as HTMLElement | null;
    const focusId = focused && this.root.contains(focused) ? focused.id : "";
    const id = this.activeId(tournament);
    this.root.innerHTML = this.headerHtml(tournament, id) + (id ? this.matchHtml(tournament, id) : '<p class="cb-empty">입력할 대전이 없습니다.</p>');
    if (focusId) (document.getElementById(focusId) as HTMLElement | null)?.focus();
  }

  private headerHtml(tournament: ContestTournament, activeId: string | null): string {
    const options = ContestSchedule.orderedIds(tournament).map((id) => {
      const teams = ContestMatchRules.teamsOf(tournament, id);
      const state = ContestMatchRules.stateOf(tournament.matches[id], teams);
      const mark = state.done ? "✔ " : "";
      return '<option value="' + id + '"' + (id === activeId ? " selected" : "") + ">" + mark + ContestHtml.escape(ContestLabels.matchTitle(tournament, id)) + " — " + ContestHtml.escape((teams.blue || "?") + " vs " + (teams.red || "?")) + "</option>";
    }).join("");
    const pending = this.store.pendingCount();
    const status = this.store.isConnected() ? "" : '<span class="cb-offline">연결 끊김' + (pending ? " · 전송 대기 " + pending + "건" : "") + "</span>";
    return (
      '<div class="cb-recbar"><label>대전 <select id="cb-match-select">' + options + "</select></label>" +
      '<span class="cb-stage">' + ContestLabels.stage(tournament) + "</span>" + status + "</div>"
    );
  }

  private matchHtml(tournament: ContestTournament, id: string): string {
    const match = tournament.matches[id];
    const teams = ContestMatchRules.teamsOf(tournament, id);
    if (!ContestMatchRules.isReady(teams)) return '<p class="cb-empty">앞 대전이 끝나면 이 대전의 반이 정해집니다.</p>';
    const state = ContestMatchRules.stateOf(match, teams);
    const score = ContestLabels.scoreText(state, teams);
    const start = !match.started && state.played === 0 ? '<button class="cb-btn cb-primary" data-act="start">대전 시작</button>' : "";
    const rows: string[] = [];
    for (let n = 1; n <= ContestMatchRules.maxGames(match); n++) {
      const exists = Boolean(match.games && match.games[ContestGameKeys.keyOf(n)]);
      if (exists) rows.push(this.savedGameHtml(match, teams, n));
      else if (state.nextGame === n) rows.push(this.newGameHtml(match, teams, n));
    }
    const done = state.done ? '<p class="cb-resultline">이 대전은 끝났습니다 — 승자 ' + ContestHtml.escape(state.winner || "") + ". 아래 경기를 눌러 고칠 수 있습니다.</p>" : "";
    return (
      '<div class="cb-card"><h2>' + ContestHtml.escape(ContestLabels.matchTitle(tournament, id)) + '</h2><p class="cb-big"><span class="cb-blue">' + ContestHtml.escape(teams.blue as string) + "</span> <b>" + score + '</b> <span class="cb-red">' + ContestHtml.escape(teams.red as string) + "</span></p>" +
      start + done + rows.join("") + "</div>"
    );
  }

  private savedGameHtml(match: ContestMatchData, teams: ContestTeams, n: number): string {
    const record = (match.games as Record<string, ContestGameRecord>)[ContestGameKeys.keyOf(n)];
    const kills = (teams.blue as string) + " " + (record.kills[teams.blue as string] ?? 0) + " : " + (record.kills[teams.red as string] ?? 0) + " " + (teams.red as string);
    const forfeit = record.forfeit ? " · 몰수패 " + ContestHtml.escape(record.forfeit) : "";
    const remove = this.isTeacher ? ' <button class="cb-btn cb-small" data-act="remove" data-game="' + n + '">삭제</button>' : "";
    const editing = this.draftKey === "edit" + n;
    const edit = editing ? this.formHtml(match, teams, n) : ' <button class="cb-btn cb-small" data-act="edit" data-game="' + n + '">고치기</button>';
    return (
      '<div class="cb-game"><div class="cb-gline"><b>' + n + "경기</b> · " + ContestLabels.composition(match, n) + " · 승 " + ContestHtml.escape(record.winner) + " · " + ContestHtml.escape(kills) + forfeit + edit + remove + "</div></div>"
    );
  }

  private newGameHtml(match: ContestMatchData, teams: ContestTeams, n: number): string {
    return '<div class="cb-game cb-newgame"><div class="cb-gline"><b>' + n + "경기 입력</b> · " + ContestLabels.composition(match, n) + "</div>" + this.formHtml(match, teams, n) + "</div>";
  }

  private formHtml(match: ContestMatchData, teams: ContestTeams, n: number): string {
    const blueOfGame = ContestLabels.blueClassOf(teams, n);
    const sides: Array<[string, string]> = [[blueOfGame, "블루"], [blueOfGame === teams.blue ? (teams.red as string) : (teams.blue as string), "레드"]];
    const winners = sides.map(([cls, side], index) => '<button class="cb-btn cb-win' + (this.draft.winner === cls ? " cb-picked" : "") + '" data-act="winner" data-cls="' + ContestHtml.escape(cls) + '" title="키 ' + (index + 1) + '">' + side + " " + ContestHtml.escape(cls) + "</button>").join("");
    const inputs = sides.map(([cls, side]) => '<label>' + side + " " + ContestHtml.escape(cls) + ' 킬 <input id="cb-kill-' + cls + '" inputmode="numeric" data-cls="' + ContestHtml.escape(cls) + '" value="' + ContestHtml.escape(this.draft.kills[cls] || "") + '"></label>').join("");
    const forfeit = this.forfeitFor === n ? '<div class="cb-forfeit">몰수패 반: ' + sides.map(([cls]) => '<button class="cb-btn cb-danger" data-act="forfeit-pick" data-game="' + n + '" data-cls="' + ContestHtml.escape(cls) + '">' + ContestHtml.escape(cls) + "</button>").join("") + ' <button class="cb-btn" data-act="forfeit-cancel">취소</button></div>' : "";
    return (
      '<div class="cb-form" data-game="' + n + '"><div class="cb-wins">이긴 반 ' + winners + '</div><div class="cb-kills">' + inputs + "</div>" +
      '<div class="cb-actions"><button class="cb-btn cb-primary" data-act="save" data-game="' + n + '">저장</button> <button class="cb-btn" data-act="forfeit" data-game="' + n + '">몰수</button></div>' + forfeit + "</div>"
    );
  }

  private onInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    if (target.id === "cb-match-select") {
      this.selectedId = (target as unknown as HTMLSelectElement).value;
      this.draft.reset();
      this.draftKey = "";
      this.render();
      return;
    }
    const cls = target.getAttribute("data-cls");
    if (cls && target.tagName === "INPUT") this.draft.kills[cls] = target.value.replace(/[^0-9]/g, "");
  }

  private onKey(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (target.tagName !== "INPUT" && target.tagName !== "SELECT" && (event.key === "1" || event.key === "2")) {
      const picked = this.root.querySelectorAll('[data-act="winner"]')[Number(event.key) - 1];
      if (picked) this.pickWinner(picked.getAttribute("data-cls") as string);
      return;
    }
    if (event.key === "Enter" && target.tagName === "INPUT") {
      const form = target.closest(".cb-form") as HTMLElement | null;
      if (form) this.save(Number(form.getAttribute("data-game")));
    }
  }

  private onClick(event: Event): void {
    const button = (event.target as HTMLElement).closest("button") as HTMLElement | null;
    if (!button) return;
    const act = button.getAttribute("data-act");
    const game = Number(button.getAttribute("data-game"));
    if (act === "start") this.startMatch();
    else if (act === "winner") this.pickWinner(button.getAttribute("data-cls") as string);
    else if (act === "save") this.save(game);
    else if (act === "forfeit") { this.forfeitFor = game; this.render(); }
    else if (act === "forfeit-cancel") { this.forfeitFor = null; this.render(); }
    else if (act === "forfeit-pick") this.forfeit(game, button.getAttribute("data-cls") as string);
    else if (act === "edit") this.beginEdit(game);
    else if (act === "remove") this.remove(game);
  }

  private pickWinner(cls: string): void {
    this.draft.winner = cls;
    this.render();
  }

  private beginEdit(game: number): void {
    const tournament = this.tournament();
    const id = tournament ? this.activeId(tournament) : null;
    if (!tournament || !id) return;
    const record = (tournament.matches[id].games || {})[ContestGameKeys.keyOf(game)];
    this.draft.reset();
    if (record) {
      this.draft.winner = record.winner;
      for (const cls of Object.keys(record.kills)) this.draft.kills[cls] = String(record.kills[cls]);
    }
    this.draftKey = "edit" + game;
    this.render();
  }

  private async startMatch(): Promise<void> {
    const tournament = this.tournament();
    const id = tournament ? this.activeId(tournament) : null;
    if (!tournament || !id) return;
    await this.store.save(ContestBoardPaths.tournament(this.store.tournamentId() as string) + "/matches/" + id + "/started", true);
  }

  private async save(game: number): Promise<void> {
    const tournament = this.tournament();
    const id = tournament ? this.activeId(tournament) : null;
    if (!tournament || !id) return;
    const match = tournament.matches[id];
    const teams = ContestMatchRules.teamsOf(tournament, id);
    if (!this.draft.winner) { window.alert("이긴 반을 먼저 고르세요."); return; }
    const blueOfGame = ContestLabels.blueClassOf(teams, game);
    const redOfGame = blueOfGame === teams.blue ? (teams.red as string) : (teams.blue as string);
    const kills: Record<string, number> = {};
    kills[blueOfGame] = ContestGameEdit.normalKills(Number(this.draft.kills[blueOfGame] || 0));
    kills[redOfGame] = ContestGameEdit.normalKills(Number(this.draft.kills[redOfGame] || 0));
    await this.commit(tournament, id, match, teams, game, { winner: this.draft.winner, kills });
  }

  private async forfeit(game: number, loser: string): Promise<void> {
    const tournament = this.tournament();
    const id = tournament ? this.activeId(tournament) : null;
    if (!tournament || !id) return;
    const teams = ContestMatchRules.teamsOf(tournament, id);
    const winner = loser === teams.blue ? (teams.red as string) : (teams.blue as string);
    if (!window.confirm(loser + " 몰수패로 기록합니다. (" + loser + " 0킬 · " + winner + " 10킬) 계속할까요?")) return;
    this.forfeitFor = null;
    await this.commit(tournament, id, tournament.matches[id], teams, game, ContestGameEdit.forfeitRecord(loser, winner));
  }

  private async commit(tournament: ContestTournament, id: string, match: ContestMatchData, teams: ContestTeams, game: number, record: ContestGameRecord): Promise<void> {
    if (!ContestGameEdit.canWrite(match, teams, game)) { window.alert("지금은 이 경기를 입력할 수 없습니다."); return; }
    const result = ContestGameEdit.apply(match, teams, game, record);
    let warning = "";
    if (result.removed.length) warning += "이 수정으로 대전이 " + result.removed.join("·") + "경기 전에 끝나, 그 뒤 경기 기록이 지워집니다.\n";
    if (match.stage === "playoff") {
      const cleared = ContestPlayoff.clearedGameCount(tournament, id, result.games);
      if (cleared > 0) warning += "뒤 대전 기록 " + cleared + "건이 지워집니다.\n";
    }
    if (warning && !window.confirm(warning + "계속할까요?")) return;
    const base = ContestBoardPaths.tournament(this.store.tournamentId() as string);
    try {
      await this.store.save(base + "/matches/" + id + "/games", result.games);
      if (!match.started) await this.store.save(base + "/matches/" + id + "/started", true);
      if (warning && match.stage === "playoff") await this.clearDependents(tournament, id, result.games);
    } catch (error) {
      window.alert("저장하지 못했습니다. 로그인한 기록 담당 계정이 맞는지 확인하세요.");
      return;
    }
    this.draft.reset();
    this.draftKey = "";
    this.render();
  }

  private async clearDependents(tournament: ContestTournament, id: string, games: Record<string, ContestGameRecord>): Promise<void> {
    if (ContestPlayoff.clearedGameCount(tournament, id, games) === 0) return;
    const base = ContestBoardPaths.tournament(this.store.tournamentId() as string);
    for (const dependent of ContestPlayoff.dependentsOf(id)) {
      if (tournament.matches[dependent] && tournament.matches[dependent].games) await this.store.save(base + "/matches/" + dependent + "/games", null);
    }
  }

  private async remove(game: number): Promise<void> {
    const tournament = this.tournament();
    const id = tournament ? this.activeId(tournament) : null;
    if (!tournament || !id) return;
    if (!window.confirm(game + "경기 기록을 삭제할까요? (재경기용)")) return;
    const games = ContestGameEdit.remove(tournament.matches[id], game);
    await this.store.save(ContestBoardPaths.tournament(this.store.tournamentId() as string) + "/matches/" + id + "/games", Object.keys(games).length ? games : null);
  }
}
