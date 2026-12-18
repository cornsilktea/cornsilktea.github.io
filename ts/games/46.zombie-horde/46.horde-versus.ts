type HordeVersusSeat =
  | { kind: "ai" }
  | { kind: "coming" }
  | { kind: "empty" }
  | { kind: "player"; nick: string; me: boolean; zombie: boolean; card: HordeRoleTally | null };

interface HordeVersusHuman {
  nick: string;
  me: boolean;
  zombie: boolean;
  card: HordeRoleTally | null;
}

class HordeVersusCards {
  static fromStats(node: HordeStatsNode | null): HordeRoleTally | null {
    return node ? HordeVersusCards.fromRoom(node.rm) : null;
  }

  static toRoom(card: HordeRoleTally): HordeRoleTally {
    return HordeRoleTallyMath.normalize(card);
  }

  static fromRoom(raw: unknown): HordeRoleTally | null {
    const tally = HordeRoleTallyMath.normalize(raw);
    return tally.cg || tally.pg ? tally : null;
  }
}

class HordeVersusLineup {
  static build(humans: readonly HordeVersusHuman[], capacity: number, matched: boolean, expected: number, fillWithAi: boolean = matched): HordeVersusSeat[] {
    const seats: HordeVersusSeat[] = humans.slice(0, capacity).map((human) => ({ kind: "player", nick: human.nick, me: human.me, zombie: human.zombie, card: human.card }));
    const coming = matched ? Math.max(0, Math.min(capacity, expected) - seats.length) : 0;
    while (seats.length < capacity && seats.length < humans.length + coming) seats.push({ kind: "coming" });
    while (seats.length < capacity) seats.push(fillWithAi ? { kind: "ai" } : { kind: "empty" });
    return seats;
  }
}

class HordeVersusView {
  static readonly ENTER_MS = 1200;
  static readonly WIDE_FROM = 5;
  static readonly CROWD_FROM = 7;
  static readonly STEP_SEC = 0.08;
  static readonly CROWD_STEP_SEC = 0.02;
  private shownKey = "";

  constructor(private readonly root: HTMLElement) {}

  reset(): void {
    this.shownKey = "";
    this.root.textContent = "";
  }

  render(seats: readonly HordeVersusSeat[]): void {
    const key = JSON.stringify(seats);
    if (key === this.shownKey) return;
    const animate = !this.shownKey;
    this.shownKey = key;
    this.root.classList.toggle("zv-enter", animate);
    const crowd = seats.length >= HordeVersusView.CROWD_FROM;
    const step = crowd ? HordeVersusView.CROWD_STEP_SEC : HordeVersusView.STEP_SEC;
    const cells = seats.map((seat, index) => '<div class="zv-cell" style="--zv-delay:' + (index * step).toFixed(2) + 's">' + this.seatHtml(seat) + "</div>");
    const layout = crowd ? " crowd" : seats.length >= HordeVersusView.WIDE_FROM ? " wide" : "";
    this.root.innerHTML = '<div class="zv-arena' + layout + '">' + cells.join("") + "</div>";
    if (animate) window.setTimeout(() => this.root.classList.remove("zv-enter"), HordeVersusView.ENTER_MS);
  }

  private seatHtml(seat: HordeVersusSeat): string {
    const blank = '<span class="zv-line">&nbsp;</span>';
    if (seat.kind === "ai") return '<div class="zv-seat ai"><b>🤖 AI</b><span class="zv-line">컴퓨터</span>' + blank + "</div>";
    if (seat.kind === "coming") return '<div class="zv-seat waiting"><b>입장하는 중…</b>' + blank + blank + "</div>";
    if (seat.kind === "empty") return '<div class="zv-seat empty"><b>빈 자리</b>' + blank + blank + "</div>";
    return '<div class="zv-seat' + (seat.me ? " me" : "") + (seat.zombie ? " zombie" : "") + '"><b>' + (seat.zombie ? "🧟 " : "") + AccountHtml.esc(seat.nick) + (seat.me ? " <small>(나)</small>" : "") + "</b>" + this.cardHtml(seat.card) + "</div>";
  }

  private cardHtml(card: HordeRoleTally | null): string {
    if (!card) return '<span class="zv-line"><em>기록 없음</em></span><span class="zv-line">&nbsp;</span>';
    return this.rateLine("좀비", card.pw, card.pg) + this.rateLine("시민", card.cw, card.cg);
  }

  private rateLine(label: string, wins: number, games: number): string {
    return '<span class="zv-line">' + label + " <em>" + HordeVersusView.percent(wins, games) + "</em> <small>" + wins + "승 " + (games - wins) + "패</small></span>";
  }

  private static percent(part: number, total: number): string {
    return total ? Math.round(part / total * 100) + "%" : "—";
  }
}
