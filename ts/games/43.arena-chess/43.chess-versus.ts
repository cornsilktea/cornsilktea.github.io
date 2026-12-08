interface ChessRankTallyData {
  g: number;
  f: number;
  s: number;
}

class ChessRankTally {
  constructor(public games = 0, public firsts = 0, public rankSum = 0) {}

  static from(raw: Partial<ChessRankTallyData> | undefined): ChessRankTally {
    return new ChessRankTally(Number(raw?.g) || 0, Number(raw?.f) || 0, Number(raw?.s) || 0);
  }

  get empty(): boolean { return this.games <= 0; }
  get average(): number { return this.games ? this.rankSum / this.games : 0; }
  get firstRate(): number { return this.games ? this.firsts / this.games : 0; }
  get averageText(): string { return this.empty ? "-" : this.average.toFixed(1) + "등"; }
  get firstRateText(): string { return this.empty ? "-" : Math.round(this.firstRate * 100) + "%"; }

  add(rank: number): void {
    this.games++;
    this.rankSum += rank;
    if (rank === 1) this.firsts++;
  }

  toData(): ChessRankTallyData {
    return { g: this.games, f: this.firsts, s: this.rankSum };
  }
}

interface ChessUnitTallyRow {
  readonly unit: ChessUnitId;
  readonly tally: ChessRankTally;
}

class ChessUnitLedger {
  static readonly KEY = "arenachess_units_v1";
  static readonly TOP = 3;
  private readonly tallies = new Map<ChessUnitId, ChessRankTally>();

  constructor(private readonly key: string = ChessUnitLedger.KEY) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "{}") as Record<string, Partial<ChessRankTallyData>>;
      for (const id of ChessUnitBook.IDS) if (raw[id]) this.tallies.set(id, ChessRankTally.from(raw[id]));
    } catch (error) {
      this.tallies.clear();
    }
  }

  add(units: readonly ChessUnitId[], rank: number): void {
    for (const unit of new Set(units)) {
      const tally = this.tallies.get(unit) || new ChessRankTally();
      tally.add(rank);
      this.tallies.set(unit, tally);
    }
    this.save();
  }

  adopt(rows: Readonly<Record<string, Partial<ChessRankTallyData>>>): void {
    this.tallies.clear();
    for (const id of ChessUnitBook.IDS) if (rows[id]) this.tallies.set(id, ChessRankTally.from(rows[id]));
  }

  top(): ChessUnitTallyRow[] {
    return [...this.tallies.entries()]
      .map(([unit, tally]) => ({ unit, tally }))
      .sort((a, b) => b.tally.games - a.tally.games || a.tally.average - b.tally.average)
      .slice(0, ChessUnitLedger.TOP);
  }

  private save(): void {
    const data: Record<string, ChessRankTallyData> = {};
    this.tallies.forEach((tally, unit) => { data[unit] = tally.toData(); });
    try {
      localStorage.setItem(this.key, JSON.stringify(data));
    } catch (error) {
      return;
    }
  }
}

interface ChessUnitRecordData {
  readonly id: string;
  readonly g: number;
  readonly f: number;
  readonly s: number;
}

interface ChessSeatRecordData {
  readonly t: ChessRankTallyData;
  readonly u?: readonly ChessUnitRecordData[];
}

class ChessRandomRecord {
  static readonly KEY = "arenachess_random_v1";
  static readonly UNIT_KEY = "arenachess_random_units_v1";
  readonly units = new ChessUnitLedger(ChessRandomRecord.UNIT_KEY);
  tally: ChessRankTally;

  constructor() {
    let raw: Partial<ChessRankTallyData> | undefined;
    try {
      raw = JSON.parse(localStorage.getItem(ChessRandomRecord.KEY) || "{}") as Partial<ChessRankTallyData>;
    } catch (error) {
      raw = undefined;
    }
    this.tally = ChessRankTally.from(raw);
  }

  add(rank: number, units: readonly ChessUnitId[]): void {
    this.tally.add(rank);
    this.units.add(units, rank);
    try {
      localStorage.setItem(ChessRandomRecord.KEY, JSON.stringify(this.tally.toData()));
    } catch (error) {
      return;
    }
  }

  adopt(data: Partial<ChessRankTallyData> & { u?: Readonly<Record<string, Partial<ChessRankTallyData>>> }): void {
    this.tally = ChessRankTally.from(data);
    this.units.adopt(data.u || {});
  }

  place(): MkPlaceRecord | null {
    return this.tally.empty ? null : { g: this.tally.games, s: this.tally.rankSum };
  }

  toSeat(): ChessSeatRecordData {
    return { t: this.tally.toData(), u: this.units.top().map((row) => ({ id: row.unit, ...row.tally.toData() })) };
  }

  static tallyOf(data: ChessSeatRecordData | null): ChessRankTally | null {
    return data ? ChessRankTally.from(data.t) : null;
  }

  static unitsOf(data: ChessSeatRecordData | null): ChessUnitTallyRow[] {
    const rows = data && Array.isArray(data.u) ? data.u : [];
    return rows
      .filter((row) => (ChessUnitBook.IDS as readonly string[]).indexOf(row.id) >= 0)
      .slice(0, ChessUnitLedger.TOP)
      .map((row) => ({ unit: row.id as ChessUnitId, tally: ChessRankTally.from(row) }));
  }
}

interface ChessVersusUnit {
  readonly name: string;
  readonly face: string;
  readonly tally: ChessRankTally;
}

interface ChessVersusSeat {
  readonly name: string;
  readonly face: string;
  readonly me: boolean;
  readonly botStyle: ChessBotStyleName | null;
  readonly tally: ChessRankTally | null;
  readonly units: readonly ChessVersusUnit[];
}

class ChessVersusCard {
  static readonly STYLE_LABELS: Readonly<Record<ChessBotStyleName, string>> = { collector: "모으기형", grower: "성장형", synergy: "조합형" };

  static build(seat: ChessVersusSeat): HTMLElement {
    const card = ChessDom.make("div", "vs-card" + (seat.me ? " me" : "") + (seat.botStyle ? " bot" : ""));
    const head = ChessDom.make("div", "vs-head");
    head.appendChild(ChessDom.img(seat.face, "vs-face"));
    const info = ChessDom.make("div", "vs-info");
    info.appendChild(ChessDom.make("div", "vs-name", seat.name));
    info.appendChild(ChessDom.make("div", "vs-tag", ChessVersusCard.tag(seat)));
    info.appendChild(ChessVersusCard.overall(seat));
    head.appendChild(info);
    card.appendChild(head);
    if (!seat.botStyle) card.appendChild(ChessVersusCard.units(seat));
    return card;
  }

  private static tag(seat: ChessVersusSeat): string {
    if (seat.botStyle) return "🤖 AI · " + ChessVersusCard.STYLE_LABELS[seat.botStyle];
    return seat.me ? "내 기록" : "";
  }

  private static overall(seat: ChessVersusSeat): HTMLElement {
    const line = ChessDom.make("div", "vs-overall");
    if (!seat.tally) {
      line.appendChild(ChessDom.make("span", "vs-none", seat.botStyle ? "컴퓨터" : "기록 없음"));
      return line;
    }
    if (seat.tally.empty) {
      line.appendChild(ChessDom.make("span", "vs-none", "기록 없음"));
      return line;
    }
    line.appendChild(ChessVersusCard.stat("평균 등수", seat.tally.averageText));
    line.appendChild(ChessVersusCard.stat("우승 비율", seat.tally.firstRateText));
    line.appendChild(ChessDom.make("span", "vs-games", seat.tally.games + "판"));
    return line;
  }

  private static stat(label: string, value: string): HTMLElement {
    const box = ChessDom.make("span", "vs-stat");
    box.appendChild(ChessDom.make("i", "", label));
    box.appendChild(ChessDom.make("b", "", value));
    return box;
  }

  private static units(seat: ChessVersusSeat): HTMLElement {
    const list = ChessDom.make("div", "vs-units");
    for (let i = 0; i < ChessUnitLedger.TOP; i++) {
      const unit = seat.units[i];
      if (!unit) {
        list.appendChild(ChessDom.make("div", "vs-unit empty"));
        continue;
      }
      const row = ChessDom.make("div", "vs-unit");
      row.appendChild(ChessDom.img(unit.face, "vs-unit-face"));
      const text = ChessDom.make("div", "vs-unit-text");
      text.appendChild(ChessDom.make("b", "", unit.name));
      text.appendChild(ChessDom.make("span", "", "평균 " + unit.tally.averageText));
      text.appendChild(ChessDom.make("span", "", "우승 " + unit.tally.firstRateText));
      row.appendChild(text);
      list.appendChild(row);
    }
    return list;
  }
}

class ChessVersusCurtain {
  static readonly SHOW_SECONDS = 4;
  static readonly SKIP_AFTER = 1.2;
  private readonly root = ChessDom.byId("versusCurtain");
  private readonly grid = ChessDom.byId("vsGrid");
  private left = 0;
  private shown = 0;

  constructor() {
    this.root.addEventListener("pointerdown", () => {
      if (this.shown >= ChessVersusCurtain.SKIP_AFTER) this.close();
    });
  }

  get open(): boolean { return !this.root.hidden; }

  show(seats: readonly ChessVersusSeat[]): void {
    this.grid.textContent = "";
    seats.forEach((seat) => this.grid.appendChild(ChessVersusCard.build(seat)));
    this.grid.appendChild(ChessDom.make("div", "vs-mark", "VS"));
    this.left = ChessVersusCurtain.SHOW_SECONDS;
    this.shown = 0;
    this.root.hidden = false;
  }

  update(dt: number): void {
    if (!this.open) return;
    this.shown += dt;
    this.left -= dt;
    if (this.left <= 0) this.close();
  }

  close(): void {
    this.root.hidden = true;
  }
}
