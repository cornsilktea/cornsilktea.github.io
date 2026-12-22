interface SpectatorDraftMost {
  charId: string;
  name: string;
  face: string;
  games: number;
  wins: number;
}

type SpectatorDraftSeatState = "empty" | "waiting" | "turn" | "banned" | "picked";

interface SpectatorDraftSeat {
  nick: string;
  state: SpectatorDraftSeatState;
  label: string;
  pickId: string;
  pickName: string;
  pickFace: string;
  computer: boolean;
  mosts: SpectatorDraftMost[];
}

type SpectatorDraftBanState = "done" | "none" | "now" | "wait";

interface SpectatorDraftBan {
  state: SpectatorDraftBanState;
  charId: string;
  name: string;
  face: string;
}

interface SpectatorDraftSide {
  team: TeamSide;
  teamName: string;
  ban: SpectatorDraftBan;
  seats: SpectatorDraftSeat[];
  sharedBans?: string[];
}

class SpectatorDraftView {
  static readonly MOST_SHOWN = 4;
  private shownKey = "";
  private bannedIds: string[] = [];
  private pickedIds: string[] = [];

  constructor(private readonly root: HTMLElement) {}

  reset(): void {
    this.shownKey = "";
    this.root.textContent = "";
  }

  render(blue: SpectatorDraftSide, red: SpectatorDraftSide): void {
    const key = JSON.stringify([blue, red]);
    if (key === this.shownKey) return;
    this.shownKey = key;
    this.bannedIds = blue.sharedBans || [blue.ban.charId, red.ban.charId].filter((id) => !!id);
    this.pickedIds = blue.seats.concat(red.seats).map((seat) => seat.pickId).filter((id) => !!id);
    this.root.innerHTML = '<div class="sdv-vs">VS</div>' + this.sideHtml(blue) + this.sideHtml(red);
  }

  private sideHtml(side: SpectatorDraftSide): string {
    return '<section class="sdv-side ' + side.team + '">' + (side.sharedBans ? "" : this.headHtml(side)) + '<div class="sdv-rows">' + side.seats.map((seat) => this.seatHtml(seat)).join("") + "</div></section>";
  }

  private headHtml(side: SpectatorDraftSide): string {
    return '<div class="sdv-head"><span class="sdv-team">' + AccountHtml.esc(side.teamName) + "</span>" + this.banHtml(side.ban) + "</div>";
  }

  private banHtml(ban: SpectatorDraftBan): string {
    if (ban.state === "done") return '<span class="sdv-ban"><em>밴</em><span class="sdv-face banned">' + this.faceHtml(ban.face, ban.name) + "</span><b>" + AccountHtml.esc(ban.name) + "</b></span>";
    const text = ban.state === "none" ? "밴 없음" : ban.state === "now" ? "밴 고르는 중…" : "밴 대기";
    return '<span class="sdv-ban ' + ban.state + '"><em>밴</em><b>' + text + "</b></span>";
  }

  private seatHtml(seat: SpectatorDraftSeat): string {
    return '<div class="sdv-player">' + this.mostsHtml(seat) + this.slotHtml(seat) + "</div>";
  }

  private slotHtml(seat: SpectatorDraftSeat): string {
    const face = seat.state === "picked" ? '<span class="sdv-face">' + this.faceHtml(seat.pickFace, seat.pickName) + "</span>" : '<span class="sdv-face blank"></span>';
    return '<div class="sdv-slot ' + seat.state + '"><span class="sdv-nick">' + AccountHtml.esc(seat.nick) + '</span><span class="sdv-label">'
      + AccountHtml.esc(seat.label) + "</span>" + face + "</div>";
  }

  private mostsHtml(seat: SpectatorDraftSeat): string {
    if (seat.state === "empty") return '<div class="sdv-mosts"></div>';
    if (seat.computer) return '<div class="sdv-mosts"><span class="sdv-none">🤖 컴퓨터</span></div>';
    if (!seat.mosts.length) return '<div class="sdv-mosts"><span class="sdv-none">기록 없음</span></div>';
    return '<div class="sdv-mosts">' + seat.mosts.slice(0, SpectatorDraftView.MOST_SHOWN).map((most) => this.mostHtml(most, seat.pickId)).join("") + "</div>";
  }

  private mostState(charId: string, pickId: string): string {
    if (charId === pickId) return " hit";
    if (this.bannedIds.indexOf(charId) >= 0) return " banned";
    return this.pickedIds.indexOf(charId) >= 0 ? " taken" : "";
  }

  private mostHtml(most: SpectatorDraftMost, pickId: string): string {
    const rate = most.games ? Math.round(most.wins / most.games * 100) : 0;
    return '<div class="sdv-most' + this.mostState(most.charId, pickId) + '" title="' + AccountHtml.esc(most.name) + '"><span class="sdv-face">'
      + this.faceHtml(most.face, most.name) + "</span><b>" + AccountHtml.esc(most.name) + "</b><span class=\"sdv-rate\"><em>" + rate + "%</em><small>(" + most.wins + "/" + most.games + ")</small></span></div>";
  }

  private faceHtml(src: string, name: string): string {
    return '<img src="' + AccountHtml.esc(src) + '" alt="' + AccountHtml.esc(name) + '">';
  }
}
