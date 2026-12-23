type LanStudentLevel = "green" | "orange" | "red" | "gray" | "gone";
type LanStudentPhase = "list" | "lobby" | "wait" | "ready" | "match" | "ban" | "soon" | "play" | "result" | "etc";
type LanBoardFilter = "all" | "play" | "ban" | "match" | "wait" | "result" | "lobby" | "need";

interface LanStudentActivity {
  game: string;
  phase: LanStudentPhase;
  code: string;
  room: string;
  seconds: number;
}

interface LanStudentReport {
  uid: string;
  name: string;
  address: string;
  level: LanStudentLevel;
  ping: number | null;
  place: string;
  connectedAt: number;
  goneMs: number;
  activity: LanStudentActivity | null;
}

/* 이름은 학생 계정에서 온 글자라 항상 textContent 로만 넣는다 */
class LanBoardNode {
  static make(tag: string, className = "", ...children: Array<Node | string>): HTMLElement {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  }

  static clock(seconds: number): string {
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }
}

class LanStudentCard {
  private static readonly LABELS: Record<LanStudentPhase, string> = {
    list: "게임 목록", lobby: "로비", wait: "방 대기실", ready: "매칭 준비", match: "매칭 중", ban: "밴픽중", soon: "곧 시작", play: "게임중", result: "결과 화면", etc: "접속 중"
  };
  private static readonly TIMED: readonly LanStudentPhase[] = ["lobby", "match", "ban", "play"];
  private static readonly BUCKETS: Partial<Record<LanStudentPhase, LanBoardFilter>> = {
    play: "play", soon: "play", ban: "ban", match: "match", ready: "match", wait: "wait", result: "result"
  };
  private static readonly ROOM_ORDER: readonly LanStudentPhase[] = ["play", "ban", "soon", "match", "ready", "wait", "result", "lobby", "list", "etc"];

  readonly number: string;
  readonly name: string;
  readonly activity: LanStudentActivity;

  constructor(private readonly report: LanStudentReport) {
    const split = /^(\d{3,6})\s*(.*)$/.exec(report.name);
    this.number = split ? split[1] : "";
    this.name = split ? split[2] : report.name;
    this.activity = report.activity || { game: "", phase: "etc", code: "", room: "", seconds: 0 };
  }

  get gone(): boolean {
    return this.report.level === "gone";
  }

  get needsHelp(): boolean {
    return this.gone || this.report.level === "red";
  }

  get roomKey(): string {
    return this.activity.room || this.activity.game + "|" + this.activity.phase;
  }

  get roomOrder(): number {
    return LanStudentCard.ROOM_ORDER.indexOf(this.activity.phase);
  }

  get address(): string {
    return this.report.address || "-";
  }

  get joined(): string {
    return new Date(this.report.connectedAt).toLocaleTimeString("ko-KR", { hour12: false });
  }

  get label(): string {
    return (this.number + " " + this.name).trim();
  }

  matches(filter: LanBoardFilter): boolean {
    if (filter === "all") return true;
    if (filter === "need") return this.needsHelp;
    return !this.gone && (LanStudentCard.BUCKETS[this.activity.phase] || "lobby") === filter;
  }

  compare(other: LanStudentCard): number {
    if (!this.number !== !other.number) return this.number ? -1 : 1;
    return Number(this.number) - Number(other.number) || this.name.localeCompare(other.name, "ko");
  }

  who(): HTMLElement {
    const box = LanBoardNode.make("span");
    if (this.number) box.append(LanBoardNode.make("span", "no", this.number));
    box.append(LanBoardNode.make("b", "", this.name));
    return box;
  }

  status(): HTMLElement {
    if (this.gone) return LanBoardNode.make("span", "st off", "끊김(" + LanBoardNode.clock(Math.floor(this.report.goneMs / 1000)) + ")");
    return this.phaseTag(true);
  }

  phaseTag(withTime: boolean): HTMLElement {
    const { phase, seconds, code } = this.activity;
    const label = phase === "etc" && this.report.place ? this.report.place : LanStudentCard.LABELS[phase];
    const inside = [withTime && LanStudentCard.TIMED.includes(phase) ? LanBoardNode.clock(seconds) : "", code].filter((text) => !!text);
    return LanBoardNode.make("span", "st " + phase, label + (inside.length ? "(" + inside.join(", ") + ")" : ""));
  }

  signal(): HTMLElement {
    const { level, ping } = this.report;
    const text = level === "gone" ? "끊김" : level === "gray" ? "화면 꺼짐" : ping !== null ? ping + "ms" : level === "red" ? "응답 없음" : "--";
    return LanBoardNode.make("span", "sig " + level, text);
  }

  trouble(): string {
    return this.label + " · " + (this.gone ? "끊김" : this.report.ping === null ? "응답 없음" : "신호 나쁨");
  }
}

class LanTeacherBoard {
  private static readonly FILTERS: ReadonlyArray<readonly [LanBoardFilter, string]> = [
    ["all", "전체"], ["play", "게임중"], ["ban", "밴픽중"], ["match", "매칭"], ["wait", "방 대기실"], ["result", "결과 화면"], ["lobby", "로비"], ["need", "확인 필요"]
  ];
  private static readonly TWO_TABLES_FROM = 15;

  private readonly wide = matchMedia("(min-width:1100px)");
  private readonly counts = new Map<LanBoardFilter, { button: HTMLElement; number: HTMLElement }>();
  private readonly byNumber = this.element("ltByNumber");
  private readonly byRoom = this.element("ltByRoom");
  private readonly more = this.element("ltMore");
  private readonly need = this.element("ltNeed");
  private readonly tables = this.element("ltTables");
  private readonly rooms = this.element("ltRooms");
  private cards: LanStudentCard[] = [];
  private filter: LanBoardFilter = "all";
  private grouped = false;
  private detailed = false;
  private needText = "";

  constructor() {
    LanTeacherBoard.FILTERS.forEach(([filter, label]) => this.addCount(filter, label));
    this.byNumber.addEventListener("click", () => this.change(() => (this.grouped = false)));
    this.byRoom.addEventListener("click", () => this.change(() => (this.grouped = true)));
    this.more.addEventListener("click", () => this.change(() => (this.detailed = !this.detailed)));
    this.wide.addEventListener("change", () => this.draw());
    this.draw();
  }

  paint(reports: LanStudentReport[]): void {
    this.cards = reports.map((report) => new LanStudentCard(report)).sort((a, b) => a.compare(b));
    this.draw();
  }

  private addCount(filter: LanBoardFilter, label: string): void {
    const number = LanBoardNode.make("b", "", "0");
    const button = LanBoardNode.make("button", filter, number, label);
    button.setAttribute("type", "button");
    button.addEventListener("click", () => this.change(() => (this.filter = this.filter === filter ? "all" : filter)));
    this.element("ltCounts").append(button);
    this.counts.set(filter, { button, number });
  }

  private change(apply: () => void): void {
    apply();
    this.draw();
  }

  private draw(): void {
    this.counts.forEach(({ button, number }, filter) => {
      number.textContent = String(this.cards.filter((card) => card.matches(filter)).length);
      this.press(button, this.filter === filter);
    });
    this.press(this.byNumber, !this.grouped);
    this.press(this.byRoom, this.grouped);
    this.press(this.more, this.detailed);
    this.drawNeed();
    const shown = this.cards.filter((card) => card.matches(this.filter));
    this.tables.hidden = this.grouped;
    this.rooms.hidden = !this.grouped;
    if (this.grouped) this.drawRooms(shown);
    else this.drawTables(shown);
  }

  /* 화면 낭독기가 1초마다 같은 말을 되풀이하지 않게 내용이 바뀔 때만 다시 쓴다 */
  private drawNeed(): void {
    const troubles = this.cards.filter((card) => card.needsHelp).map((card) => card.trouble());
    const text = troubles.join("\n");
    this.need.hidden = !troubles.length;
    if (text === this.needText) return;
    this.needText = text;
    this.need.replaceChildren(LanBoardNode.make("b", "", "확인 필요"), ...troubles.map((trouble) => LanBoardNode.make("span", "", trouble)));
  }

  private drawTables(shown: LanStudentCard[]): void {
    const two = this.wide.matches && !this.detailed && shown.length >= LanTeacherBoard.TWO_TABLES_FROM;
    const half = two ? Math.ceil(shown.length / 2) : shown.length;
    const scrolled = this.tables.querySelector(".scroll")?.scrollLeft || 0;
    this.tables.classList.toggle("two", two);
    this.tables.replaceChildren(...(shown.length ? [shown.slice(0, half), shown.slice(half)].filter((part) => part.length).map((part) => this.table(part)) : [this.empty()]));
    const box = this.tables.querySelector(".scroll");
    if (box && scrolled) box.scrollLeft = scrolled;
  }

  private table(cards: LanStudentCard[]): HTMLElement {
    const titles = ["학번·이름", "지금 상태", "게임", "신호", ...(this.detailed ? ["기기 IP", "접속 시각"] : [])];
    const head = LanBoardNode.make("thead", "", LanBoardNode.make("tr", "", ...titles.map((title) => LanBoardNode.make("th", "", title))));
    return LanBoardNode.make("div", "scroll", LanBoardNode.make("table", "", head, LanBoardNode.make("tbody", "", ...cards.map((card) => this.row(card)))));
  }

  private row(card: LanStudentCard): HTMLElement {
    const extra = this.detailed ? [LanBoardNode.make("td", "", card.address), LanBoardNode.make("td", "", card.joined)] : [];
    return LanBoardNode.make("tr", card.needsHelp ? "bad" : "",
      LanBoardNode.make("td", "", card.who()), LanBoardNode.make("td", "", card.status()), LanBoardNode.make("td", "game", card.activity.game), LanBoardNode.make("td", "", card.signal()), ...extra);
  }

  private drawRooms(shown: LanStudentCard[]): void {
    const groups = new Map<string, LanStudentCard[]>();
    shown.forEach((card) => groups.set(card.roomKey, [...(groups.get(card.roomKey) || []), card]));
    const sections = Array.from(groups.values()).sort((a, b) => a[0].roomOrder - b[0].roomOrder).map((cards) => this.section(cards));
    this.rooms.replaceChildren(...(sections.length ? sections : [this.empty()]));
  }

  /* 먼저 끊긴 학생은 옛 상태로 남아 있으므로 제목은 접속 중인 학생의 것을 쓴다 */
  private section(cards: LanStudentCard[]): HTMLElement {
    const lead = cards.find((card) => !card.gone) || cards[0];
    const together = !!lead.activity.room;
    const items = cards.flatMap((card) => {
      const right = LanBoardNode.make("span", "right", ...(together || card.gone ? [] : [card.phaseTag(true)]), card.signal());
      const line = LanBoardNode.make("li", "", card.who(), right);
      return this.detailed ? [line, LanBoardNode.make("li", "", LanBoardNode.make("span", "no", card.address), LanBoardNode.make("span", "no", card.joined + " 접속"))] : [line];
    });
    return LanBoardNode.make("section", "", LanBoardNode.make("h2", "", lead.activity.game || "게임 밖", lead.phaseTag(together)), LanBoardNode.make("ul", "", ...items));
  }

  private empty(): HTMLElement {
    return LanBoardNode.make("p", "empty", this.cards.length ? "지금 이 상태인 학생이 없습니다." : "아직 접속한 학생이 없습니다.");
  }

  private press(button: HTMLElement, pressed: boolean): void {
    button.setAttribute("aria-pressed", String(pressed));
  }

  private element(id: string): HTMLElement {
    const found = document.getElementById(id);
    if (!found) throw new Error(id);
    return found;
  }
}
