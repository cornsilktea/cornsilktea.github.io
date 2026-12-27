class ContestHtml {
  static escape(text: string): string {
    return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);
  }
}

class ContestLabels {
  static composition(gameNumber: number): string {
    if (gameNumber <= 2) return "여학생 팀";
    if (gameNumber <= 4) return "남학생 팀";
    return "혼성 팀";
  }

  static stage(tournament: ContestTournament): string {
    if (ContestStageGate.isFinished(tournament)) return "대회 종료";
    if (tournament.meta.stage === "playoff") return "플레이오프";
    return tournament.meta.leagueClosed ? "리그전 마감" : "리그전";
  }

  static matchTitle(tournament: ContestTournament, id: string): string {
    const match = tournament.matches[id];
    if (match.stage === "league") return match.day + "일차 " + match.order + "대전";
    return match.order === 4 ? "결승" : match.order + "대전";
  }

  static blueClassOf(teams: ContestTeams, gameNumber: number): string {
    return ContestMatchRules.sideOfTeam(gameNumber, teams, teams.blue as string) === "blue" ? (teams.blue as string) : (teams.red as string);
  }

  static scoreText(state: ContestMatchState, teams: ContestTeams): string {
    return (state.wins[teams.blue as string] || 0) + " : " + (state.wins[teams.red as string] || 0);
  }
}

class ContestTeamChip {
  static html(cls: string, side: "blue" | "red" | "neutral"): string {
    return '<span class="cb-chip cb-chip-' + side + '">' + ContestHtml.escape(cls) + "</span>";
  }
}

class ContestBoardTabNotice {
  private static readonly TITLE = "대회 전광판";
  private seen = "";

  update(tournament: ContestTournament | null, visible: boolean): void {
    const signature = tournament ? JSON.stringify([tournament.meta, tournament.matches]) : "";
    if (visible) {
      this.seen = signature;
      document.title = ContestBoardTabNotice.TITLE;
      return;
    }
    if (this.seen && signature && signature !== this.seen) document.title = "● 새 결과 — " + ContestBoardTabNotice.TITLE;
    if (!this.seen) this.seen = signature;
  }
}

class ContestStandingsTable {
  static html(tournament: ContestTournament): string {
    const rows = ContestStandings.compute(tournament);
    const body = rows.map((row) => {
      const finished = ContestStandingsTable.playedCount(tournament, row.cls);
      const note = row.disqualified ? '<span class="cb-badge cb-bad">실격</span>' : row.tied ? '<span class="cb-badge cb-tie">동률</span>' : "";
      const top = row.rank === 1 && !row.tied ? " cb-top" : "";
      return (
        '<tr class="' + top + '"><td class="cb-rank">' + row.rank + "</td>" +
        '<td class="cb-cls">' + ContestHtml.escape(row.cls) + note + '<small>' + finished + "/4대전</small></td>" +
        '<td class="cb-num cb-strong">' + row.wins + "승 " + row.losses + "패</td>" +
        '<td class="cb-num">' + ContestStandingsTable.signed(row.setDiff) + "</td>" +
        '<td class="cb-num">' + ContestStandingsTable.signed(row.scoreDiff) + "</td>" +
        '<td class="cb-num">' + row.scoreSum + "</td></tr>"
      );
    }).join("");
    return (
      '<table class="cb-table"><thead><tr><th>순위</th><th>반</th><th>승패</th><th>세트 득실</th><th>스코어 득실</th><th>스코어 합</th></tr></thead><tbody>' +
      body + "</tbody></table>"
    );
  }

  private static playedCount(tournament: ContestTournament, cls: string): number {
    return Object.keys(tournament.matches).filter((id) => {
      const match = tournament.matches[id];
      if (match.stage !== "league" || (match.blue !== cls && match.red !== cls)) return false;
      return ContestLeagueProgress.isFinished(tournament, id);
    }).length;
  }

  static signed(value: number): string {
    return value > 0 ? "+" + value : String(value);
  }
}

class ContestScheduleList {
  static html(tournament: ContestTournament): string {
    const ids = ContestSchedule.orderedIds(tournament).filter((id) => tournament.matches[id].stage !== "playoff");
    const nextId = ContestNextMatch.idOf(tournament);
    const days = [1, 2].map((day) => ContestScheduleList.dayHtml(tournament, ids.filter((id) => tournament.matches[id].day === day), day, nextId));
    return '<div class="cb-days">' + days.join("") + "</div>";
  }

  private static dayHtml(tournament: ContestTournament, ids: string[], day: number, nextId: string | null): string {
    return '<div class="cb-day"><h3>' + day + "일차</h3>" + ids.map((id) => ContestScheduleList.rowHtml(tournament, id, nextId)).join("") + "</div>";
  }

  private static rowHtml(tournament: ContestTournament, id: string, nextId: string | null): string {
    const match = tournament.matches[id];
    const teams = ContestMatchRules.teamsOf(tournament, id);
    const state = ContestMatchRules.stateOf(match, teams);
    const virtual = ContestStandings.virtualWinner(tournament, match);
    const finished = state.done || Boolean(virtual);
    const playing = !finished && (id === nextId);
    const status = finished ? '<span class="cb-st cb-done">끝남</span>' : playing ? '<span class="cb-st cb-live">진행 중</span>' : '<span class="cb-st cb-wait">예정</span>';
    const score = virtual ? "3 : 0*" : state.played > 0 || state.done ? ContestLabels.scoreText(state, teams) : "-";
    const winner = virtual || state.winner;
    const team = (cls: string | null | undefined, place: "first" | "second"): string => '<span class="cb-' + place + (winner ? (winner === cls ? " cb-winner" : " cb-loser") : "") + '">' + ContestHtml.escape(cls || "?") + "</span>";
    return '<div class="cb-row' + (playing ? " cb-now" : "") + '">' + team(teams.blue, "first") + '<b class="cb-vs">' + score + "</b>" + team(teams.red, "second") + status + "</div>";
  }
}

class ContestNextGameText {
  static of(tournament: ContestTournament): { title: string; composition: string; blue: string; red: string } | null {
    const id = ContestNextMatch.idOf(tournament);
    if (!id) return null;
    const teams = ContestMatchRules.teamsOf(tournament, id);
    const game = ContestMatchRules.stateOf(tournament.matches[id], teams).nextGame || 1;
    const blue = ContestLabels.blueClassOf(teams, game);
    return { title: ContestLabels.matchTitle(tournament, id) + " " + game + "경기", composition: ContestLabels.composition(game), blue, red: (blue === teams.blue ? teams.red : teams.blue) as string };
  }
}

class ContestCurrentCard {
  static html(tournament: ContestTournament): string {
    const id = ContestNextMatch.idOf(tournament);
    const next = ContestNextGameText.of(tournament);
    if (!id || !next) return '<div class="cb-current"><p class="cb-current-title">리그전 경기가 모두 끝났습니다</p></div>';
    const teams = ContestMatchRules.teamsOf(tournament, id);
    const state = ContestMatchRules.stateOf(tournament.matches[id], teams);
    return (
      '<div class="cb-current"><p class="cb-current-title">지금 ' + ContestHtml.escape(ContestLabels.matchTitle(tournament, id)) + "</p>" +
      '<p class="cb-current-score">' + ContestTeamChip.html(teams.blue as string, "neutral") + "<b>" + ContestLabels.scoreText(state, teams) + "</b>" + ContestTeamChip.html(teams.red as string, "neutral") + "</p>" +
      '<p class="cb-current-next">다음 ' + (state.nextGame || 1) + "경기 · " + next.composition + " · " + ContestTeamChip.html("블루 " + next.blue, "blue") + " " + ContestTeamChip.html("레드 " + next.red, "red") + "</p></div>"
    );
  }
}

class ContestScheduleFold {
  private static readonly ACTION = "schedule-fold";
  private open = false;

  isOpen(): boolean {
    return this.open;
  }

  bind(root: HTMLElement, redraw: () => void): void {
    root.addEventListener("click", (event) => {
      if (!(event.target as HTMLElement).closest('[data-act="' + ContestScheduleFold.ACTION + '"]')) return;
      this.open = !this.open;
      redraw();
      (root.querySelector('[data-act="' + ContestScheduleFold.ACTION + '"]') as HTMLElement | null)?.focus();
    });
  }

  buttonHtml(): string {
    return '<button class="cb-btn cb-fold" data-act="' + ContestScheduleFold.ACTION + '" aria-expanded="' + this.open + '">' + (this.open ? "대진표 접기 ▶" : "◀ 대진표 펼치기") + "</button>";
  }
}

class ContestLeagueView {
  static html(tournament: ContestTournament, scheduleOpen: boolean): string {
    const schedule = scheduleOpen ? '<section class="cb-right">' + ContestCurrentCard.html(tournament) + ContestScheduleList.html(tournament) + "</section>" : "";
    return '<div class="cb-league' + (scheduleOpen ? " cb-opened" : "") + '"><section class="cb-left">' + ContestStandingsTable.html(tournament) + "</section>" + schedule + "</div>";
  }
}

interface ContestBracketSlot {
  left: number;
  top: number;
  blueSource: string;
  redSource: string;
}

interface ContestBracketLine {
  from: string;
  points: string;
}

class ContestBracketMap {
  static readonly CARD_WIDTH = 27;
  static readonly CARD_HEIGHT = 41;
  static readonly SLOTS: Readonly<Record<string, ContestBracketSlot>> = {
    P1: { left: 0, top: 13.5, blueSource: "4등", redSource: "5등" },
    P2: { left: 36.5, top: 0, blueSource: "1등", redSource: "1대전 승자" },
    P3: { left: 36.5, top: 57, blueSource: "2등", redSource: "3등" },
    P4: { left: 73, top: 41, blueSource: "2대전 승자", redSource: "3대전 승자" }
  };
  static readonly LINES: ReadonlyArray<ContestBracketLine> = [
    { from: "P1", points: "27,34 36.5,34" },
    { from: "P2", points: "63.5,20.5 68.25,20.5 68.25,57.5 73,57.5" },
    { from: "P3", points: "63.5,77.5 68.25,77.5 68.25,73.5 73,73.5" },
    { from: "P4", points: "86.5,41 86.5,27" }
  ];
}

class ContestPlayoffView {
  static html(tournament: ContestTournament): string {
    const resolved = ContestPlayoff.resolve(tournament);
    const nextId = ContestNextMatch.idOf(tournament);
    const cards = ContestPlayoff.IDS.map((id) => ContestPlayoffView.card(tournament, id, resolved[id], nextId)).join("");
    return '<div class="cb-bracket">' + ContestPlayoffView.lines(tournament, resolved) + cards + ContestPlayoffView.champion(tournament) + ContestPlayoffView.seeds(tournament) + "</div>";
  }

  private static lines(tournament: ContestTournament, resolved: Record<string, ContestTeams>): string {
    const drawn = ContestBracketMap.LINES.map((line) => {
      const match = tournament.matches[line.from];
      const decided = Boolean(match && ContestMatchRules.stateOf(match, resolved[line.from]).winner);
      return { decided, html: '<polyline class="' + (decided ? "cb-line-on" : "cb-line") + '" points="' + line.points + '"/>' };
    });
    const ordered = drawn.filter((line) => !line.decided).concat(drawn.filter((line) => line.decided));
    return '<svg class="cb-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + ordered.map((line) => line.html).join("") + "</svg>";
  }

  private static champion(tournament: ContestTournament): string {
    const champion = ContestPlayoff.champion(tournament);
    return '<div class="cb-champion' + (champion ? " cb-crowned" : "") + '"><small>' + (champion ? "🏆 우승" : "우승") + "</small><b>" + ContestHtml.escape(champion || "?") + "</b></div>";
  }

  private static seeds(tournament: ContestTournament): string {
    const items = (tournament.meta.seeds || []).map((cls, index) => "<li><span>" + (index + 1) + "등</span><b>" + ContestHtml.escape(cls) + "</b></li>").join("");
    return '<div class="cb-seeds"><h3>리그전 순위</h3><ol>' + items + "</ol></div>";
  }

  private static card(tournament: ContestTournament, id: string, teams: ContestTeams, nextId: string | null): string {
    const slot = ContestBracketMap.SLOTS[id];
    const state = ContestMatchRules.stateOf(tournament.matches[id], teams);
    const live = id === nextId;
    const status = state.done ? '<span class="cb-st cb-done">끝남</span>' : live ? '<span class="cb-st cb-live">진행 중</span>' : '<span class="cb-st cb-wait">예정</span>';
    return (
      '<div class="cb-pcard' + (live ? " cb-now" : "") + (id === ContestPlayoff.FINAL_ID ? " cb-final" : "") + '" style="left:' + slot.left + "%;top:" + slot.top + '%"><h4>' + ContestHtml.escape(ContestLabels.matchTitle(tournament, id)) + status + "</h4>" +
      ContestPlayoffView.team(teams.blue, slot.blueSource, state) + ContestPlayoffView.team(teams.red, slot.redSource, state) + "</div>"
    );
  }

  private static team(cls: string | null, source: string, state: ContestMatchState): string {
    const outcome = state.winner ? (state.winner === cls ? " cb-winner" : " cb-loser") : "";
    const name = cls ? "<b>" + ContestHtml.escape(cls) + "</b><small>" + source + "</small>" : '<b class="cb-unknown">' + source + "</b>";
    return '<div class="cb-pside' + outcome + '"><span class="cb-pname">' + name + '</span><span class="cb-pscore">' + (cls ? state.wins[cls] || 0 : "") + "</span></div>";
  }
}

class ContestBoardView {
  private readonly notice = new ContestBoardTabNotice();
  private readonly scheduleFold = new ContestScheduleFold();

  constructor(private readonly root: HTMLElement, private readonly store: ContestBoardStore) {}

  start(): void {
    this.store.onChange(() => this.render());
    this.scheduleFold.bind(this.root, () => this.render());
    document.addEventListener("visibilitychange", () => this.render());
    this.render();
  }

  private render(): void {
    const visible = !document.hidden;
    const tournament = this.store.tournament();
    this.notice.update(tournament, visible);
    if (!visible) return;
    this.root.innerHTML = this.html(tournament);
  }

  private html(tournament: ContestTournament | null): string {
    const offline = this.store.isConnected() ? "" : '<span class="cb-offline">연결 끊김 · 마지막 화면</span>';
    if (!tournament) return '<header class="cb-head"><h1>대회 전광판</h1>' + offline + '</header><p class="cb-empty">' + ContestLoadNotice.text(this.store.loadState(), "아직 만들어진 대회가 없습니다.") + "</p>";
    const head = '<header class="cb-head"><h1>' + ContestHtml.escape(tournament.meta.title) + "</h1><span class=\"cb-stage\">" + ContestLabels.stage(tournament) + "</span>" + this.nextHtml(tournament) + offline + (tournament.meta.stage === "league" ? this.scheduleFold.buttonHtml() : "") + "</header>";
    const body = tournament.meta.stage === "league" ? ContestLeagueView.html(tournament, this.scheduleFold.isOpen()) : ContestPlayoffView.html(tournament);
    return head + body;
  }

  private nextHtml(tournament: ContestTournament): string {
    const next = tournament.meta.stage === "league" ? null : ContestNextGameText.of(tournament);
    if (!next) return "";
    return '<span class="cb-headnext">다음 ' + ContestHtml.escape(next.title) + " · " + next.composition + " · " + ContestTeamChip.html("블루 " + next.blue, "blue") + " " + ContestTeamChip.html("레드 " + next.red, "red") + "</span>";
  }
}
