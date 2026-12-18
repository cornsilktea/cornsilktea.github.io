/* =====================================================================
   46번 좀비 아웃브레이크 30 계정 통계 · 최근 20매치 (31번 통계를 복사해 30명·미션 없음으로 고친 것, 게임 키 zombiehorde)

   집계 규칙(2026-12-18, 31번 규칙을 그대로 따르고 인원만 바꿈)
     - 대상: 온라인 방(방 만들기·코드 입장·랜덤 매칭). 관전자는 기록하지 않는다.
     - 개인 승패: 인간이 이기면 끝까지 생존한 시민이 승, 좀비가 이기면 숙주(판마다 최대 5명)만 승. 감염된 시민은 항상 패.
     - 화면의 승률: 시민 승률 = cw / cg, 좀비 승률 = pw / pg.
     - 인간 평균 생존 시간 = 인간으로 시작한 판의 생존 초 합계 ÷ 그런 판 수.
     - 감염 수: 내가 감염시킨 사람 수(room.players[].infectedBy, 한 판 최대 29). 누적 통계는 AI 가 전체의 1/5 이하인 판만(10명 판이면 AI 2명까지), 최근 매치는 AI 가 몇 명 섞여도 기록.
     - 미션은 없다(31번의 ms 칸 없음). 경기 절반 뒤에 나가면 패배, 절반 전에 나가면 기록 없음.

   저장:
     users/<uid>/stats/zombiehorde  { g, w, l, cg, cw, pg, pw, hg, hw, zg, zw, og 숙주 횟수, sv 끝까지 생존 횟수, ik 감염 합, mi 한 판 최다 감염, hs 인간 생존 초 합, ls 최장 생존 초, ids, rm }
     users/<uid>/recent/zombiehorde/<0~19>  { v, id, at, r, ai, me, w 0인간/1좀비, p [[닉네임, 0숙주/1감염/2생존, 생존 초, 감염 수, 나감 0/1, AI 0/1]] (최대 30줄) }
===================================================================== */

interface HordeRow {
  name: string;
  role: number;
  secs: number;
  infects: number;
  left: boolean;
  ai: boolean;
}

interface HordeReport {
  matchId: string;
  myIndex: number;
  rows: HordeRow[];
  winner: number;
  progress: number;
  iLeft: boolean;
  random?: boolean;
}

interface HordeRoleTally {
  cg: number; cw: number; pg: number; pw: number;
}

interface HordeRandomTally extends HordeRoleTally {
  g: number; w: number; hg: number; hw: number; zg: number; zw: number;
}

interface HordeStatsNode extends HordeRoleTally {
  g: number; w: number; l: number; hg: number; hw: number; zg: number; zw: number;
  og: number; sv: number; ik: number; mi: number; hs: number; ls: number;
  ids: Record<string, number>;
  rm: HordeRandomTally;
}

interface HordeRecentEntry extends AccountRecentHeadEntry {
  withAi: boolean;
  myIndex: number;
  winner: number;
  rows: HordeRow[];
}

class HordeRoles {
  static readonly ORIGIN = 0;
  static readonly INFECTED = 1;
  static readonly SURVIVED = 2;
  static readonly LABELS = ["숙주 좀비", "감염", "생존"];
  static readonly SECONDS_MAX = 180;
  static readonly INFECTS_MAX = 29;
  static readonly AI_SHARE_DIVISOR = 5;

  static countsInTotals(rows: readonly { ai: boolean }[]): boolean {
    return rows.filter((row) => row.ai).length <= Math.floor(rows.length / HordeRoles.AI_SHARE_DIVISOR);
  }
  static readonly NUMBER_KEYS = ["g", "w", "l", "cg", "cw", "pg", "pw", "hg", "hw", "zg", "zw", "og", "sv", "ik", "mi", "hs", "ls"] as const;

  static fromResult(result: string): number {
    return result === "origin" ? HordeRoles.ORIGIN : result === "infected" ? HordeRoles.INFECTED : HordeRoles.SURVIVED;
  }

  static wonBy(role: number, winner: number): boolean {
    return winner === 0 ? role === HordeRoles.SURVIVED : winner === 1 && role === HordeRoles.ORIGIN;
  }
}

class HordePlan implements AccountMatchPlanBase {
  readonly recordsRecent: boolean;
  readonly countsStats: boolean;
  readonly win: boolean;
  readonly withAi: boolean;
  readonly countsMain: boolean;
  readonly countsRandom: boolean;

  constructor(report: HordeReport) {
    const me = report.rows[report.myIndex];
    this.withAi = report.rows.some((row) => row.ai);
    this.recordsRecent = !!me && !AccountForfeit.leftEarly(report.iLeft, report.progress) && (report.winner === 0 || report.winner === 1 || report.iLeft);
    this.countsMain = this.recordsRecent && HordeRoles.countsInTotals(report.rows);
    this.countsRandom = this.recordsRecent && !!report.random;
    this.countsStats = this.countsMain || this.countsRandom;
    this.win = !!me && !report.iLeft && HordeRoles.wonBy(me.role, report.winner);
  }
}

class HordeCodec {
  static readonly VERSION = 1;
  static readonly NAME_MAX = 20;

  static encode(report: HordeReport, key: string, win: boolean): object {
    return Object.assign(AccountRecentHeadCodec.encode(HordeCodec.VERSION, key, win), {
      ai: report.rows.some((row) => row.ai) ? 1 : 0,
      me: report.myIndex,
      w: report.winner === 1 ? 1 : 0,
      p: report.rows.map((row) => [
        String(row.name || "").slice(0, HordeCodec.NAME_MAX), Math.min(2, AccountNumbers.count(row.role)),
        Math.min(HordeRoles.SECONDS_MAX, AccountNumbers.count(row.secs)), Math.min(HordeRoles.INFECTS_MAX, AccountNumbers.count(row.infects)), row.left ? 1 : 0, row.ai ? 1 : 0
      ])
    });
  }

  static decode(raw: unknown): HordeRecentEntry | null {
    const head = AccountRecentHeadCodec.decode(raw, HordeCodec.VERSION);
    if (!head) return null;
    const stored = raw as { ai: number; me: number; w: number; p: unknown };
    const rows: HordeRow[] = [];
    for (const item of AccountShape.list(stored.p)) {
      const cells = AccountShape.list(item);
      if (cells.length < 6 || typeof cells[0] !== "string") return null;
      rows.push({ name: String(cells[0]), role: Math.min(2, AccountNumbers.count(cells[1])), secs: AccountNumbers.count(cells[2]), infects: AccountNumbers.count(cells[3]), left: Number(cells[4]) === 1, ai: Number(cells[5]) === 1 });
    }
    const myIndex = AccountNumbers.count(stored.me);
    if (!rows.length || myIndex >= rows.length) return null;
    return { id: head.id, at: head.at, win: head.win && rows[myIndex].role !== HordeRoles.INFECTED, withAi: stored.ai === 1, myIndex, winner: stored.w === 1 ? 1 : 0, rows };
  }
}

class HordeRoleTallyMath {
  static readonly KEYS = ["cg", "cw", "pg", "pw"] as const;

  static empty(): HordeRoleTally {
    return { cg: 0, cw: 0, pg: 0, pw: 0 };
  }

  static normalize(raw: unknown): HordeRoleTally {
    const tally = HordeRoleTallyMath.empty();
    if (!raw || typeof raw !== "object") return tally;
    const source = raw as Record<string, unknown>;
    HordeRoleTallyMath.KEYS.forEach((key) => { tally[key] = AccountNumbers.count(source[key]); });
    return tally;
  }

  static add(before: HordeRoleTally, role: number, win: boolean): HordeRoleTally {
    const origin = role === HordeRoles.ORIGIN;
    return {
      cg: before.cg + (origin ? 0 : 1), cw: before.cw + (!origin && win ? 1 : 0),
      pg: before.pg + (origin ? 1 : 0), pw: before.pw + (origin && win ? 1 : 0)
    };
  }
}

class HordeRandomTallyMath {
  static readonly NUMBERS = ["g", "w", "hg", "hw", "zg", "zw", "cg", "cw", "pg", "pw"] as const;

  static empty(): HordeRandomTally {
    return Object.assign({ g: 0, w: 0, hg: 0, hw: 0, zg: 0, zw: 0 }, HordeRoleTallyMath.empty());
  }

  static normalize(raw: unknown): HordeRandomTally {
    const tally = HordeRandomTallyMath.empty();
    if (!raw || typeof raw !== "object") return tally;
    const source = raw as Record<string, unknown>;
    HordeRandomTallyMath.NUMBERS.forEach((key) => { tally[key] = AccountNumbers.count(source[key]); });
    return tally;
  }

  static add(before: HordeRandomTally, report: HordeReport, win: boolean): HordeRandomTally {
    const me = report.rows[report.myIndex];
    const startedHuman = me.role !== HordeRoles.ORIGIN;
    const endedZombie = me.role !== HordeRoles.SURVIVED;
    return Object.assign({
      g: before.g + 1, w: before.w + (win ? 1 : 0),
      hg: before.hg + (startedHuman ? 1 : 0), hw: before.hw + (startedHuman && report.winner === 0 ? 1 : 0),
      zg: before.zg + (endedZombie ? 1 : 0), zw: before.zw + (endedZombie && report.winner === 1 ? 1 : 0)
    }, HordeRoleTallyMath.add(before, me.role, win));
  }
}

class HordeStatsMath {
  static empty(): HordeStatsNode {
    return Object.assign({ g: 0, w: 0, l: 0, hg: 0, hw: 0, zg: 0, zw: 0, og: 0, sv: 0, ik: 0, mi: 0, hs: 0, ls: 0, ids: {}, rm: HordeRandomTallyMath.empty() }, HordeRoleTallyMath.empty());
  }

  static normalize(raw: unknown): HordeStatsNode {
    const node = HordeStatsMath.empty();
    if (!raw || typeof raw !== "object") return node;
    const source = raw as Record<string, unknown>;
    HordeRoles.NUMBER_KEYS.forEach((key) => { node[key] = AccountNumbers.count(source[key]); });
    const ids = AccountShape.slots(source.ids);
    Object.keys(ids).forEach((key) => { node.ids[key] = Number(ids[key]) || 0; });
    node.rm = HordeRandomTallyMath.normalize(source.rm);
    return node;
  }

  static apply(raw: unknown, report: HordeReport, win: boolean, key: string, at: number): { node: HordeStatsNode; evicted: string[] } | null {
    const before = HordeStatsMath.normalize(raw);
    if (before.ids[key] != null) return null;
    const me = report.rows[report.myIndex];
    const startedHuman = me.role !== HordeRoles.ORIGIN;
    const endedZombie = me.role !== HordeRoles.SURVIVED;
    const secs = Math.min(HordeRoles.SECONDS_MAX, AccountNumbers.count(me.secs));
    const infects = Math.min(HordeRoles.INFECTS_MAX, AccountNumbers.count(me.infects));
    const rm = report.random ? HordeRandomTallyMath.add(before.rm, report, win) : before.rm;
    const node: HordeStatsNode = !HordeRoles.countsInTotals(report.rows) ? Object.assign({}, before, { ids: Object.assign({}, before.ids), rm }) : Object.assign({
      g: before.g + 1, w: before.w + (win ? 1 : 0), l: before.l + (win ? 0 : 1),
      hg: before.hg + (startedHuman ? 1 : 0), hw: before.hw + (startedHuman && report.winner === 0 ? 1 : 0),
      zg: before.zg + (endedZombie ? 1 : 0), zw: before.zw + (endedZombie && report.winner === 1 ? 1 : 0),
      og: before.og + (me.role === HordeRoles.ORIGIN ? 1 : 0), sv: before.sv + (me.role === HordeRoles.SURVIVED ? 1 : 0),
      ik: before.ik + infects, mi: Math.max(before.mi, infects),
      hs: before.hs + (startedHuman ? secs : 0), ls: Math.max(before.ls, startedHuman ? secs : 0),
      ids: Object.assign({}, before.ids), rm
    }, HordeRoleTallyMath.add(before, me.role, win));
    node.ids[key] = at;
    const evicted = AccountKeyLedger.overflowKeys(node.ids);
    evicted.forEach((id) => { delete node.ids[id]; });
    return { node, evicted };
  }
}

class HordeProfile extends AccountGameProfile<HordeReport, HordePlan, HordeStatsNode, HordeRecentEntry, null> {
  readonly gameKey = "zombiehorde";
  private mainChanged = true;

  matchIdOf(report: HordeReport): string { return report.matchId; }
  rankFields(node: HordeStatsNode): AccountRankFields { return { g: node.g, w: node.w, x: node.ik, y: node.mi, extra: { cg: node.cg, cw: node.cw, pg: node.pg, pw: node.pw } }; }
  extraPatch(user: PortalUser, extraRaw: unknown, node: HordeStatsNode): Record<string, unknown> { return this.mainChanged ? super.extraPatch(user, extraRaw, node) : {}; }
  planOf(report: HordeReport): HordePlan { return new HordePlan(report); }
  encodeRecent(report: HordeReport, key: string, win: boolean): object { return HordeCodec.encode(report, key, win); }
  decodeRecent(raw: unknown): HordeRecentEntry | null { return HordeCodec.decode(raw); }
  normalizeStats(raw: unknown): HordeStatsNode { return HordeStatsMath.normalize(raw); }

  applyStats(raw: unknown, report: HordeReport, plan: HordePlan, key: string, at: number): AccountStatsChangeBase<HordeStatsNode> | null {
    const change = HordeStatsMath.apply(raw, report, plan.win, key, at);
    if (!change) return null;
    this.mainChanged = plan.countsMain;
    const node = change.node;
    const patch: Record<string, unknown> = {};
    if (plan.countsMain) HordeRoles.NUMBER_KEYS.forEach((name) => { patch[name] = node[name]; });
    if (plan.countsRandom) patch.rm = Object.assign({}, node.rm);
    patch["ids/" + key] = node.ids[key];
    change.evicted.forEach((id) => { patch["ids/" + id] = null; });
    return { node, patch };
  }
}

class HordeStatsView implements AccountDialogView<HordeStatsNode, HordeRecentEntry> {
  readonly title = "좀비 아웃브레이크 30";
  static readonly PILL_CLASSES = ["origin", "infected", "survived"];
  readonly emptyRecent = "아직 기록된 온라인 경기가 없어요.";

  statsHtml(node: HordeStatsNode | null): string {
    const s = node || HordeStatsMath.empty();
    return AccountHtml.grid([
        ["좀비 승률", AccountHtml.percent(s.pw, s.pg) + " (" + s.pw + "/" + s.pg + ")"],
        ["시민 승률", AccountHtml.percent(s.cw, s.cg) + " (" + s.cw + "/" + s.cg + ")"],
        ["시민 평균 생존", s.hg ? AccountHtml.average(s.hs, s.hg, 1) + "초" : "—"],
        ["최장 생존", s.ls ? s.ls + "초" : "—"],
        ["감염시킨 수 합계", String(s.ik)],
        ["한 판 최다 감염", String(s.mi)],
        ["숙주 좀비", s.og + "번"],
        ["끝까지 생존", s.sv + "번"]
      ])
      + '<div class="asd-sec">좀비 승률은 숙주 좀비로 시작한 판, 시민 승률은 시민으로 시작한 판만 세요. 감염된 시민은 패배예요. AI 가 전체의 5분의 1 이하인 판만 셉니다(10명 판이면 AI 2명까지).</div>';
  }

  blockBodyHtml(entry: HordeRecentEntry): string {
    const me = entry.rows[entry.myIndex];
    const secs = me.role === HordeRoles.ORIGIN ? "" : " · 생존 " + me.secs + "초";
    return HordeRoles.LABELS[me.role] + secs + (me.infects ? " · 감염시킴 " + me.infects : "") + " · " + (entry.winner === 0 ? "인간 승리" : "좀비 승리");
  }

  resultTitle(entry: HordeRecentEntry): string {
    return entry.winner === 0 ? "인간 승리!" : "좀비 승리!";
  }

  resultHtml(entry: HordeRecentEntry): string {
    const order = entry.rows.map((row, index) => ({ row, index })).sort((a, b) => (b.row.secs - a.row.secs) || (a.index - b.index));
    const body = order.map((item) => {
      const row = item.row, mine = item.index === entry.myIndex;
      const pill = '<span class="asd-pill ' + HordeStatsView.PILL_CLASSES[row.role] + '">' + HordeRoles.LABELS[row.role] + "</span>";
      const cells = [(row.ai ? "🤖 " : "") + AccountHtml.esc(row.name) + (mine ? " (나)" : ""), pill, row.role === HordeRoles.ORIGIN ? "-" : row.secs + "초", String(row.infects)];
      return '<tr class="' + (mine ? "asd-me" : "") + '">' + cells.map((cell) => "<td>" + cell + "</td>").join("") + "</tr>";
    }).join("");
    return '<table class="asd-table"><thead><tr>' + ["닉네임", "결과", "생존 시간", "감염"].map((head) => "<th>" + head + "</th>").join("") + "</tr></thead><tbody>" + body + "</tbody></table>";
  }
}

interface HordeOriginCandidate {
  id: string;
  gap: number;
}

class HordeOriginRotation {
  static readonly COOLDOWN = 3;
  static readonly GAP_CAP = 12;
  static readonly UNKNOWN_GAP = HordeOriginRotation.COOLDOWN;

  static gapOf(recent: readonly HordeRecentEntry[]): number {
    if (!recent.length) return HordeOriginRotation.UNKNOWN_GAP;
    const newestFirst = recent.slice().sort((a, b) => b.at - a.at);
    let gap = 0;
    for (const entry of newestFirst) {
      if (entry.rows[entry.myIndex].role === HordeRoles.ORIGIN) break;
      gap++;
    }
    return Math.min(HordeOriginRotation.GAP_CAP, gap);
  }

  static gapFromRoom(raw: unknown): number {
    const gap = Number(raw);
    return Number.isFinite(gap) && gap >= 0 ? Math.min(HordeOriginRotation.GAP_CAP, Math.floor(gap)) : HordeOriginRotation.UNKNOWN_GAP;
  }

  static nextGap(gap: number, wasOrigin: boolean): number {
    return wasOrigin ? 0 : Math.min(HordeOriginRotation.GAP_CAP, gap + 1);
  }

  static pickMany(candidates: readonly HordeOriginCandidate[], count: number, random: () => number): string[] {
    const left = candidates.slice(), picked: string[] = [];
    while (picked.length < count && left.length) {
      const id = HordeOriginRotation.pick(left, random);
      picked.push(id);
      left.splice(left.findIndex((item) => item.id === id), 1);
    }
    return picked;
  }

  static pick(candidates: readonly HordeOriginCandidate[], random: () => number): string {
    const eligible = candidates.filter((item) => item.gap >= HordeOriginRotation.COOLDOWN);
    if (eligible.length) return HordeOriginRotation.weighted(eligible, random);
    const longest = Math.max(...candidates.map((item) => item.gap));
    const tied = candidates.filter((item) => item.gap === longest);
    return tied[Math.floor(random() * tied.length)].id;
  }

  private static weighted(eligible: readonly HordeOriginCandidate[], random: () => number): string {
    const weights = eligible.map((item) => Math.min(item.gap, HordeOriginRotation.GAP_CAP) - HordeOriginRotation.COOLDOWN + 1);
    let roll = random() * weights.reduce((sum, weight) => sum + weight, 0);
    for (let index = 0; index < eligible.length; index++) {
      roll -= weights[index];
      if (roll < 0) return eligible[index].id;
    }
    return eligible[eligible.length - 1].id;
  }
}

class HordeAccount extends AccountGameAccount<HordeReport, HordePlan, HordeStatsNode, HordeRecentEntry> {
  constructor() {
    super(new HordeProfile(), new HordeStatsView());
  }

  loadHostGap(): Promise<number> {
    return this.loadRecent().then(HordeOriginRotation.gapOf, () => HordeOriginRotation.UNKNOWN_GAP);
  }
}
