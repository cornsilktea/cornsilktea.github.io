interface FaVersusSeat { nick: string; ai: boolean; me: boolean; waiting: boolean; card: FaRandomTally | null }
interface FaVersusLineup { detectives: FaVersusSeat[]; agents: FaVersusSeat[]; cast: boolean }

class FaVersusBuilder {
  static card(raw: unknown): FaRandomTally | null {
    const card = FaTallyMath.normalize(raw);
    return card.g > 0 ? card : null;
  }

  static fromCast(seats: readonly FaSeatRecord[], people: ReadonlyMap<string, FaPlayerRecord>, myId: string): FaVersusLineup {
    const list = seats.map((seat) => {
      const person = people.get(seat.id);
      return { nick: seat.nick, ai: seat.bot, me: seat.id === myId, waiting: false, card: person ? FaVersusBuilder.card(person.vs) : null };
    });
    return { detectives: list.slice(0, FaBalance.DETECTIVES), agents: list.slice(FaBalance.DETECTIVES), cast: true };
  }

  static waiting(expected: Readonly<Record<string, string>>, people: ReadonlyMap<string, FaPlayerRecord>, myId: string): FaVersusLineup {
    const list: FaVersusSeat[] = [];
    people.forEach((person, id) => { if (!person.spectator) list.push({ nick: person.nick, ai: false, me: id === myId, waiting: false, card: FaVersusBuilder.card(person.vs) }); });
    Object.keys(expected).forEach((id) => { if (!people.has(id)) list.push({ nick: expected[id], ai: false, me: false, waiting: true, card: null }); });
    return { detectives: [], agents: list, cast: false };
  }
}

class FaVersusView {
  private shownKey = "";

  constructor(private readonly root: HTMLElement) {}

  reset(): void { this.shownKey = ""; this.root.textContent = ""; }

  render(lineup: FaVersusLineup): void {
    const key = JSON.stringify(lineup);
    if (key === this.shownKey) return;
    this.shownKey = key;
    this.root.innerHTML = lineup.cast
      ? "<div class=\"fav-sides\">" + this.side("detective", lineup.detectives) + "<div class=\"fav-vs\">VS</div>" + this.side("agent", lineup.agents) + "</div>"
      : "<div class=\"fav-wait\">" + lineup.agents.map((seat, k) => this.seat(seat, null, k)).join("") + "</div>";
  }

  private side(role: FaRole, seats: readonly FaVersusSeat[]): string {
    return "<div class=\"fav-side " + role + "\"><h2>" + FaWords.ROLE[role] + "</h2><div class=\"fav-list\">" + seats.map((seat, k) => this.seat(seat, role, k)).join("") + "</div></div>";
  }

  private seat(seat: FaVersusSeat, role: FaRole | null, index: number): string {
    return "<div class=\"fav-card" + (seat.me ? " me" : "") + (seat.waiting ? " waiting" : "") + "\" style=\"--i:" + index + "\"><b>" + (seat.ai ? "🤖 AI " : "") + FaDom.esc(seat.nick) + "</b>" + this.lines(seat, role) + "</div>";
  }

  private lines(seat: FaVersusSeat, role: FaRole | null): string {
    if (seat.waiting) return "<span>입장하는 중…</span>";
    if (seat.ai) return "<span>&nbsp;</span>";
    const card = seat.card;
    if (!card) return "<span>기록 없음</span>";
    const rate = (wins: number, games: number): string => (games ? Math.round(wins / games * 100) + "%" : "—");
    const total = "승률 <em>" + rate(card.w, card.g) + "</em> <small>" + card.g + "판</small>";
    const mine = role === "detective" ? "감별사 <em>" + rate(card.wd, card.gd) + "</em>" : role === "agent" ? "요원 <em>" + rate(card.wa, card.ga) + "</em>" : "";
    return "<span>" + total + "</span>" + (mine ? "<span>" + mine + "</span>" : "");
  }
}

interface FaVersusSource {
  phase(): "none" | "lobby" | "playing";
  ticket(): boolean;
  castAt(): number;
  lineup(): FaVersusLineup | null;
  now(): number;
}

class FaVersusCurtain {
  static readonly SHOW_MS = 5000;
  static readonly SLACK_MS = 3000;
  static readonly FADE_MS = 350;
  private readonly view: FaVersusView;
  private closeTimer = 0;
  private fadeTimer = 0;

  constructor(private readonly root: HTMLElement, private readonly source: FaVersusSource) { this.view = new FaVersusView(root); }

  sync(): void {
    window.clearTimeout(this.closeTimer);
    if (this.source.phase() !== "lobby") { this.hide(); return; }
    const at = this.source.castAt(), left = at ? at + FaVersusCurtain.SHOW_MS + FaVersusCurtain.SLACK_MS - this.source.now() : 0;
    const lineup = this.source.ticket() || left > 0 ? this.source.lineup() : null;
    if (!lineup) { this.hide(); return; }
    this.show();
    this.view.render(lineup);
    if (!this.source.ticket()) this.closeTimer = window.setTimeout(() => this.sync(), left);
  }

  private show(): void {
    window.clearTimeout(this.fadeTimer);
    if (this.root.hidden || this.root.classList.contains("out")) this.view.reset();
    this.root.classList.remove("out");
    this.root.hidden = false;
  }

  private hide(): void {
    if (this.root.hidden || this.root.classList.contains("out")) return;
    this.root.classList.add("out");
    this.fadeTimer = window.setTimeout(() => { this.root.hidden = true; this.root.classList.remove("out"); this.view.reset(); }, FaVersusCurtain.FADE_MS);
  }
}
