interface TurboLobbyState {
  mode: TurboRoomMode;
  players: Record<string, TurboRoomPlayer>;
  seats: TurboSeats;
  myId: string;
  hostId: string | null;
  carLabel(id: string): string;
}

class TurboLobbyView {
  static readonly MODES: Record<TurboRoomMode, [string, string]> = { solo: ["개인전", "2~4명 · 1등이 승리"], team: ["2대2 팀전", "순위 점수 10·8·6·3"] };
  private drawn = "";

  constructor(private readonly modeBox: HTMLElement, private readonly seatBox: HTMLElement) {}

  render(state: TurboLobbyState): void {
    const html = [this.modesHtml(state), this.seatsHtml(state)], key = html.join("\n");
    if (key === this.drawn) return;
    this.drawn = key;
    [this.modeBox.innerHTML, this.seatBox.innerHTML] = html;
    this.seatBox.classList.toggle("team", state.mode === "team");
  }

  static hint(state: TurboLobbyState, courseName: string): string {
    const racers = state.seats.racers(), missing = TurboRoomRules.needed(state.mode) - racers.length;
    if (missing > 0) return (state.mode === "team" ? "팀전은 네 자리가 모두 차야 해요. " : "두 명 이상이어야 시작할 수 있어요. ") + "방 코드를 알려 주거나 방장이 🤖 AI를 추가하세요.";
    if (!state.seats.canStart(state.mode)) return "사람이 한 명은 선수 자리에 있어야 시작할 수 있어요.";
    return TurboLobbyView.MODES[state.mode][0] + " " + racers.length + "명 · " + courseName;
  }

  private modesHtml(state: TurboLobbyState): string {
    const host = state.hostId === state.myId;
    return (Object.keys(TurboLobbyView.MODES) as TurboRoomMode[]).map(mode => {
      const [name, note] = TurboLobbyView.MODES[mode];
      return '<button type="button" class="mapBtn' + (mode === state.mode ? " on" : "") + '" data-mode="' + mode + '"' + (host ? "" : " disabled") + ">" + name + "<small>" + note + "</small></button>";
    }).join("");
  }

  private seatsHtml(state: TurboLobbyState): string {
    const seats = Array.from({ length: TurboRoomRules.SEATS }, (_, seat) => this.seatHtml(state, seat)).join("");
    if (state.mode !== "team") return seats;
    return (["left", "right"] as const).map(team => '<div class="seatTeam ' + TurboRoomRules.colorOf(team) + '">' + TurboRoomRules.TEAM_NAME[team] + "</div>").join("") + seats;
  }

  private seatHtml(state: TurboLobbyState, seat: number): string {
    const id = state.seats.at(seat), host = state.hostId === state.myId, color = state.mode === "team" ? " " + TurboRoomRules.colorOf(TurboRoomRules.teamOf(seat)) : "";
    if (!id) {
      return '<div class="slot empty' + color + '"><span>빈 자리</span><div class="seatBtns"><button type="button" class="mini seatBtn" data-seat-move="' + seat + '">여기로</button>'
        + (host ? '<button type="button" class="mini seatBtn" data-bot-add="' + seat + '">🤖 AI</button>' : "") + "</div></div>";
    }
    const player = state.players[id], mine = id === state.myId;
    return '<div class="slot' + color + (mine ? " mine" : "") + '"><span class="seatName">' + (state.hostId === id ? "👑 " : "") + (player.bot ? "🤖 " : "") + AccountHtml.esc(player.nickname) + (mine ? " (나)" : "") + "</span>"
      + "<small>🚗 " + AccountHtml.esc(state.carLabel(player.car)) + "</small>" + (player.bot && host ? '<div class="seatBtns"><button type="button" class="mini seatBtn" data-bot-del="' + id + '">AI 빼기</button></div>' : "") + "</div>";
  }
}

class TurboResultView {
  constructor(private readonly table: HTMLElement, private readonly score: HTMLElement, private readonly message: HTMLElement) {}

  render(mode: TurboRoomMode, lines: TurboRacerLine[], verdict: TurboRaceVerdict | null, myId: string, progressText: (progress: number) => string): void {
    const team = mode === "team", finishes = lines.map(line => line.quit ? 0 : line.fin);
    this.table.innerHTML = lines.length ? lines.map(line => this.rowHtml(line, team, myId, finishes, progressText)).join("") : '<tr><td colspan="3">결과를 불러오는 중…</td></tr>';
    this.score.hidden = !team || !verdict;
    if (team && verdict) this.score.innerHTML = this.scoreHtml(verdict);
    this.message.textContent = verdict && lines.length ? TurboResultView.messageOf(mode, lines, verdict, myId) : "";
  }

  static messageOf(mode: TurboRoomMode, lines: TurboRacerLine[], verdict: TurboRaceVerdict, myId: string): string {
    const mine = lines.find(line => line.id === myId), why = verdict.walkover ? (mode === "team" ? "상대 팀이 모두 나가서 " : "모두 나가서 ") : "";
    if (mode === "team") {
      if (!verdict.winnerTeam) return "";
      const name = TurboRoomRules.TEAM_NAME[verdict.winnerTeam];
      return !mine ? "🏆 " + why + name + " 승리!" : TurboReferee.won(verdict, mine) ? "🏆 " + why + "우리 팀(" + name + ")이 이겼어요!" : "아쉽게 " + name + "이 이겼어요. 다시 도전해 보세요.";
    }
    const winner = lines.find(line => line.id === verdict.winnerId);
    if (mine && winner === mine) return "🏆 " + why + "승리했습니다!";
    if (mine) return "아쉽게 " + mine.place + "위! 다시 도전해 보세요.";
    return winner ? "🏆 " + why + "승리: " + winner.nick : "";
  }

  private scoreHtml(verdict: TurboRaceVerdict): string {
    const side = (team: TurboRacingTeam) => '<span class="' + TurboRoomRules.colorOf(team) + (verdict.winnerTeam === team ? " win" : "") + '"><small>' + TurboRoomRules.TEAM_NAME[team] + "</small><b>" + verdict.score[team] + "</b></span>";
    return side("left") + "<i>:</i>" + side("right");
  }

  private rowHtml(line: TurboRacerLine, team: boolean, myId: string, finishes: number[], progressText: (progress: number) => string): string {
    const dot = team ? '<span class="sideDot" style="background:' + TurboTeamPalette.of(TurboRoomRules.colorOf(line.team)) + '"></span>' : "";
    const record = line.quit ? '<em class="none">나감 · 패배</em>' : line.fin ? "<em>" + TurboLapClock.text(line.fin, finishes) + "</em>" : '<em class="none">미완주 · ' + progressText(line.prog) + "</em>";
    return "<tr" + (line.id === myId ? ' class="mine"' : "") + "><td>" + line.place + "위</td><td>" + dot + AccountHtml.esc(line.nick) + (line.id === myId ? " (나)" : "") + "</td><td>" + record + (team ? ' <b class="pts">+' + (line.points || 0) + "</b>" : "") + "</td></tr>";
  }
}
