class ContestHtml {
  static escape(text: string): string {
    return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);
  }
}

class ContestLabels {
  static composition(match: ContestMatchData, gameNumber: number): string {
    if (match.stage === "tiebreak") return "혼성 팀 단판";
    if (gameNumber <= 2) return "여학생 팀";
    if (gameNumber <= 4) return "남학생 팀";
    return "혼성 팀";
  }

  static stage(tournament: ContestTournament): string {
    if (ContestStageGate.isFinished(tournament)) return "대회 종료";
    if (tournament.meta.stage === "playoff") return "플레이오프";
    return tournament.meta.leagueClosed ? "리그전 마감 · 동률 확인 중" : "리그전";
  }

  static matchTitle(tournament: ContestTournament, id: string): string {
    const match = tournament.matches[id];
    if (match.stage === "league") return match.day + "일차 " + match.order + "대전";
    if (match.stage === "tiebreak") return "타이브레이커";
    return ["①", "②", "③", "④"][match.order - 1] + " " + (match.order === 4 ? "결승" : match.order + "대전");
  }

  static blueClassOf(teams: ContestTeams, gameNumber: number): string {
    return ContestMatchRules.sideOfTeam(gameNumber, teams, teams.blue as string) === "blue" ? (teams.blue as string) : (teams.red as string);
  }

  static scoreText(state: ContestMatchState, teams: ContestTeams): string {
    return (state.wins[teams.blue as string] || 0) + " : " + (state.wins[teams.red as string] || 0);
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
    const total = ContestLeagueProgress.total(tournament);
    const body = rows.map((row) => {
      const finished = ContestStandingsTable.playedCount(tournament, row.cls);
      const note = row.disqualified ? '<span class="cb-badge cb-bad">실격</span>' : row.tied ? '<span class="cb-badge cb-tie">동률</span>' : "";
      const top = row.rank === 1 && !row.tied ? " cb-top" : "";
      return (
        '<tr class="' + top + '"><td class="cb-rank">' + row.rank + "</td>" +
        '<td class="cb-cls">' + ContestHtml.escape(row.cls) + note + '<small>' + finished + "/4대전</small></td>" +
        '<td class="cb-num cb-strong">' + row.points + "</td>" +
        '<td class="cb-num">' + row.wins + "-" + row.losses + "</td>" +
        '<td class="cb-num">' + ContestStandingsTable.signed(row.gameDiff) + "</td>" +
        '<td class="cb-num">' + ContestStandingsTable.signed(row.killDiff) + "</td>" +
        '<td class="cb-num">' + row.kills + "</td></tr>"
      );
    }).join("");
    return (
      '<table class="cb-table"><thead><tr><th>순위</th><th>반</th><th>승점</th><th>승-패</th><th>포인트 득실</th><th>킬 득실</th><th>킬 수</th></tr></thead><tbody>' +
      body + "</tbody></table><p class=\"cb-foot\">" + ContestLeagueProgress.finishedCount(tournament) + "/" + total + "대전 완료 · 동점 순서: 승점 → 포인트 득실 → 킬 득실 → 킬 수 → 혼성 단판</p>"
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
    const tiebreaks = ids.filter((id) => tournament.matches[id].stage === "tiebreak");
    const extra = tiebreaks.length ? '<div class="cb-day"><h3>타이브레이커</h3>' + tiebreaks.map((id) => ContestScheduleList.rowHtml(tournament, id, nextId)).join("") + "</div>" : "";
    return '<div class="cb-days">' + days.join("") + extra + "</div>";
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
    return (
      '<div class="cb-row' + (playing ? " cb-now" : "") + '"><span class="cb-blue">' + ContestHtml.escape(teams.blue || "?") + '</span><span class="cb-vs">' + score +
      '</span><span class="cb-red">' + ContestHtml.escape(teams.red || "?") + "</span>" + status + "</div>"
    );
  }
}

class ContestCurrentCard {
  static html(tournament: ContestTournament): string {
    const id = ContestNextMatch.idOf(tournament);
    if (!id) return '<div class="cb-card cb-now-card"><h2>지금 대전</h2><p class="cb-big">남은 대전이 없습니다</p></div>';
    const match = tournament.matches[id];
    const teams = ContestMatchRules.teamsOf(tournament, id);
    const state = ContestMatchRules.stateOf(match, teams);
    const nextGame = state.nextGame || 1;
    const blueNext = ContestLabels.blueClassOf(teams, nextGame);
    const redNext = blueNext === teams.blue ? teams.red : teams.blue;
    return (
      '<div class="cb-card cb-now-card"><h2>' + ContestHtml.escape(ContestLabels.matchTitle(tournament, id)) + "</h2>" +
      '<p class="cb-big"><span class="cb-blue">' + ContestHtml.escape(teams.blue || "") + '</span> <b>' + ContestLabels.scoreText(state, teams) + '</b> <span class="cb-red">' + ContestHtml.escape(teams.red || "") + "</span></p>" +
      '<p class="cb-next">다음 ' + nextGame + "경기 · " + ContestLabels.composition(match, nextGame) + " · 블루 " + ContestHtml.escape(blueNext) + " / 레드 " + ContestHtml.escape(redNext || "") + "</p></div>"
    );
  }
}

class ContestLeagueView {
  static html(tournament: ContestTournament): string {
    return (
      '<div class="cb-league"><section class="cb-left">' + ContestStandingsTable.html(tournament) + "</section>" +
      '<section class="cb-right">' + ContestCurrentCard.html(tournament) + ContestScheduleList.html(tournament) + "</section></div>"
    );
  }
}

class ContestPlayoffView {
  static html(tournament: ContestTournament): string {
    const resolved = ContestPlayoff.resolve(tournament);
    const nextId = ContestNextMatch.idOf(tournament);
    const champion = ContestPlayoff.champion(tournament);
    const cards = ContestPlayoff.IDS.map((id) => ContestPlayoffView.card(tournament, id, resolved[id], nextId));
    const seeds = (tournament.meta.seeds || []).map((cls, index) => (index + 1) + "등 " + ContestHtml.escape(cls)).join(" · ");
    const banner = champion ? '<div class="cb-champion">🏆 우승 ' + ContestHtml.escape(champion) + "</div>" : "";
    return (
      '<div class="cb-playoff"><p class="cb-seeds">리그전 최종 순위 · ' + seeds + "</p>" + banner +
      '<div class="cb-bracket"><div class="cb-c1">' + cards[0] + '</div><div class="cb-c2">' + cards[1] + cards[2] + '</div><div class="cb-c3">' + cards[3] + "</div></div></div>"
    );
  }

  private static card(tournament: ContestTournament, id: string, teams: ContestTeams, nextId: string | null): string {
    const match = tournament.matches[id];
    const sources: Record<string, [string, string]> = { P1: ["4등", "5등"], P2: ["1등", "1대전 승자"], P3: ["2등", "3등"], P4: ["2대전 승자", "3대전 승자"] };
    const state = ContestMatchRules.stateOf(match, teams);
    const blueName = teams.blue || sources[id][0];
    const redName = teams.red || sources[id][1];
    const blueWins = teams.blue ? state.wins[teams.blue] || 0 : "";
    const redWins = teams.red ? state.wins[teams.red] || 0 : "";
    const live = id === nextId;
    const winClass = (cls: string | null): string => (state.winner && state.winner === cls ? " cb-win" : "");
    return (
      '<div class="cb-pcard' + (live ? " cb-now" : "") + (id === ContestPlayoff.FINAL_ID ? " cb-final" : "") + '"><h4>' + ContestHtml.escape(ContestLabels.matchTitle(tournament, id)) + (state.done ? ' <span class="cb-st cb-done">끝남</span>' : live ? ' <span class="cb-st cb-live">진행 중</span>' : "") + "</h4>" +
      '<div class="cb-pside cb-blue' + winClass(teams.blue) + '"><span>블루 ' + ContestHtml.escape(blueName) + "</span><b>" + blueWins + "</b></div>" +
      '<div class="cb-pside cb-red' + winClass(teams.red) + '"><span>레드 ' + ContestHtml.escape(redName) + "</span><b>" + redWins + "</b></div></div>"
    );
  }
}

class ContestBoardView {
  private readonly notice = new ContestBoardTabNotice();

  constructor(private readonly root: HTMLElement, private readonly store: ContestBoardStore) {}

  start(): void {
    this.store.onChange(() => this.render());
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
    const head = '<header class="cb-head"><h1>' + ContestHtml.escape(tournament.meta.title) + "</h1><span class=\"cb-stage\">" + ContestLabels.stage(tournament) + "</span>" + offline + "</header>";
    const body = tournament.meta.stage === "league" ? ContestLeagueView.html(tournament) : ContestPlayoffView.html(tournament);
    return head + body;
  }
}
