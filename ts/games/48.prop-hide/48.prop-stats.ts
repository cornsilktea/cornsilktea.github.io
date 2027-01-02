interface PhAccountLine {
  name: string;
  role: PhRole;
  stars: number;
  caught: number;
  longest: number;
  kind: number;
  held: number;
  catches: number;
  misses: number;
  left: boolean;
  ai: boolean;
}

interface PhAccountReport {
  matchId: string;
  myIndex: number;
  lines: PhAccountLine[];
  winner: PhRole | null;
  progress: number;
  iLeft: boolean;
  random: boolean;
}

interface PhRandomTally { g: number; w: number; gh: number; wh: number; gs: number; ws: number }

interface PhAccountNode extends PhRandomTally {
  l: number; st: number; ct: number; lg: number; hc: number; hm: number; bk: number; bs: number; tg: number;
  ids: Record<string, number>;
  rm: PhRandomTally;
}

interface PhAccountRecent extends AccountRecentHeadEntry {
  withAi: boolean;
  myIndex: number;
  winner: PhRole;
  lines: PhAccountLine[];
}

class PhAccountPlan implements AccountMatchPlanBase {
  readonly recordsRecent: boolean;
  readonly countsStats: boolean;
  readonly win: boolean;
  readonly withAi: boolean;
  readonly countsMain: boolean;
  readonly countsRandom: boolean;

  constructor(report: PhAccountReport) {
    const me = report.lines[report.myIndex];
    this.withAi = report.lines.some((line) => line.ai);
    this.recordsRecent = !!me && !AccountForfeit.leftEarly(report.iLeft, report.progress);
    this.countsMain = this.recordsRecent && !this.withAi;
    this.countsRandom = this.recordsRecent && report.random;
    this.countsStats = this.recordsRecent;
    this.win = !!me && !report.iLeft && report.winner === me.role;
  }
}

class PhTallyMath {
  static readonly NUMBERS = ["g", "w", "gh", "wh", "gs", "ws"] as const;

  static empty(): PhRandomTally { return { g: 0, w: 0, gh: 0, wh: 0, gs: 0, ws: 0 }; }

  static normalize(raw: unknown): PhRandomTally {
    const tally = PhTallyMath.empty();
    if (!raw || typeof raw !== "object") return tally;
    const source = raw as Record<string, unknown>;
    PhTallyMath.NUMBERS.forEach((key) => { tally[key] = AccountNumbers.count(source[key]); });
    return tally;
  }

  static add(before: PhRandomTally, role: PhRole, win: boolean): PhRandomTally {
    const one = win ? 1 : 0, hider = role === "hider";
    return { g: before.g + 1, w: before.w + one, gh: before.gh + (hider ? 1 : 0), wh: before.wh + (hider ? one : 0), gs: before.gs + (hider ? 0 : 1), ws: before.ws + (hider ? 0 : one) };
  }
}

class PhAccountCodec {
  static readonly VERSION = 1;
  static readonly NAME_MAX = 20;
  static readonly CELLS = 11;

  static encode(report: PhAccountReport, key: string, win: boolean): object {
    const mine = report.lines[report.myIndex], fallback: PhRole = (mine.role === "hider") === win ? "hider" : "hunter";
    return Object.assign(AccountRecentHeadCodec.encode(PhAccountCodec.VERSION, key, win), {
      ai: report.lines.some((line) => line.ai) ? 1 : 0,
      me: report.myIndex,
      wn: (report.winner || fallback) === "hider" ? 1 : 0,
      p: report.lines.map((line) => [
        String(line.name || "").slice(0, PhAccountCodec.NAME_MAX), line.role === "hunter" ? 1 : 0, AccountNumbers.count(line.stars), AccountNumbers.count(line.caught),
        AccountNumbers.whole(Math.max(0, line.longest)), AccountNumbers.count(line.catches), AccountNumbers.count(line.misses), line.left ? 1 : 0, line.ai ? 1 : 0,
        line.kind + 1, AccountNumbers.whole(Math.max(0, line.held))
      ])
    });
  }

  static decode(raw: unknown): PhAccountRecent | null {
    const head = AccountRecentHeadCodec.decode(raw, PhAccountCodec.VERSION);
    if (!head) return null;
    const stored = raw as { ai: number; me: number; wn: number; p: unknown }, lines: PhAccountLine[] = [];
    for (const item of AccountShape.list(stored.p)) {
      const cells = AccountShape.list(item);
      if (cells.length < PhAccountCodec.CELLS || typeof cells[0] !== "string") return null;
      const n = (index: number): number => Number(cells[index]) || 0;
      lines.push({ name: String(cells[0]), role: n(1) === 1 ? "hunter" : "hider", stars: n(2), caught: n(3), longest: n(4), catches: n(5), misses: n(6), left: n(7) === 1, ai: n(8) === 1, kind: n(9) - 1, held: n(10) });
    }
    const myIndex = AccountNumbers.count(stored.me);
    if (!lines.length || myIndex >= lines.length) return null;
    return { id: head.id, at: head.at, win: head.win, withAi: stored.ai === 1, myIndex, winner: stored.wn === 1 ? "hider" : "hunter", lines };
  }
}

class PhAccountMath {
  static readonly NUMBERS = ["g", "w", "l", "gh", "wh", "gs", "ws", "st", "ct", "lg", "hc", "hm", "bk", "bs"] as const;

  static empty(): PhAccountNode { return Object.assign(PhTallyMath.empty(), { l: 0, st: 0, ct: 0, lg: 0, hc: 0, hm: 0, bk: 0, bs: 0, tg: 0, ids: {}, rm: PhTallyMath.empty() }); }

  static normalize(raw: unknown): PhAccountNode {
    const node = PhAccountMath.empty();
    if (!raw || typeof raw !== "object") return node;
    const source = raw as Record<string, unknown>;
    PhAccountMath.NUMBERS.forEach((key) => { node[key] = AccountNumbers.count(source[key]); });
    node.tg = AccountNumbers.count(source.tg);
    const ids = AccountShape.slots(source.ids);
    Object.keys(ids).forEach((key) => { node.ids[key] = Number(ids[key]) || 0; });
    node.rm = PhTallyMath.normalize(source.rm);
    return node;
  }

  static apply(raw: unknown, report: PhAccountReport, plan: PhAccountPlan, key: string, at: number): { node: PhAccountNode; evicted: string[] } | null {
    const before = PhAccountMath.normalize(raw), me = report.lines[report.myIndex];
    if (before.ids[key] != null) return null;
    const node: PhAccountNode = Object.assign({}, before, { ids: Object.assign({}, before.ids), tg: PhHunterTurn.next(before.tg, me.role) });
    if (plan.countsMain) {
      Object.assign(node, PhTallyMath.add(before, me.role, plan.win));
      node.l = before.l + (plan.win ? 0 : 1);
      node.st = before.st + AccountNumbers.count(me.stars);
      node.ct = before.ct + AccountNumbers.count(me.caught);
      node.lg = Math.max(before.lg, AccountNumbers.whole(Math.max(0, me.longest)));
      if (me.kind >= 0 && AccountNumbers.whole(me.held) > before.bs) { node.bk = me.kind + 1; node.bs = AccountNumbers.whole(me.held); }
      node.hc = before.hc + AccountNumbers.count(me.catches);
      node.hm = before.hm + AccountNumbers.count(me.misses);
    }
    if (plan.countsRandom) node.rm = PhTallyMath.add(before.rm, me.role, plan.win);
    node.ids[key] = at;
    const evicted = AccountKeyLedger.overflowKeys(node.ids);
    evicted.forEach((id) => { delete node.ids[id]; });
    return { node, evicted };
  }
}

class PhAccountProfile extends AccountGameProfile<PhAccountReport, PhAccountPlan, PhAccountNode, PhAccountRecent, null> {
  readonly gameKey = "prophide";
  private mainChanged = true;

  matchIdOf(report: PhAccountReport): string { return report.matchId; }
  rankFields(node: PhAccountNode): AccountRankFields { return { g: node.g, w: node.w, x: node.st }; }
  extraPatch(user: PortalUser, extraRaw: unknown, node: PhAccountNode): Record<string, unknown> { return this.mainChanged ? super.extraPatch(user, extraRaw, node) : {}; }
  planOf(report: PhAccountReport): PhAccountPlan { return new PhAccountPlan(report); }
  encodeRecent(report: PhAccountReport, key: string, win: boolean): object { return PhAccountCodec.encode(report, key, win); }
  decodeRecent(raw: unknown): PhAccountRecent | null { return PhAccountCodec.decode(raw); }
  normalizeStats(raw: unknown): PhAccountNode { return PhAccountMath.normalize(raw); }

  applyStats(raw: unknown, report: PhAccountReport, plan: PhAccountPlan, key: string, at: number): AccountStatsChangeBase<PhAccountNode> | null {
    const change = PhAccountMath.apply(raw, report, plan, key, at);
    if (!change) return null;
    this.mainChanged = plan.countsMain;
    const node = change.node, patch: Record<string, unknown> = { tg: node.tg };
    if (plan.countsMain) PhAccountMath.NUMBERS.forEach((name) => { patch[name] = node[name]; });
    if (plan.countsRandom) patch.rm = Object.assign({}, node.rm);
    patch["ids/" + key] = node.ids[key];
    change.evicted.forEach((id) => { patch["ids/" + id] = null; });
    return { node, patch };
  }
}

class PhAccountView implements AccountDialogView<PhAccountNode, PhAccountRecent> {
  readonly title = "사물 숨바꼭질";
  readonly emptyRecent = "아직 기록된 온라인 경기가 없어요.";

  statsHtml(node: PhAccountNode | null): string {
    const s = node || PhAccountMath.empty();
    return AccountHtml.record(s.g, s.w, s.l)
      + AccountHtml.grid([
        ["도깨비 승률", s.gh ? AccountHtml.percent(s.wh, s.gh) : "—"],
        ["술래 승률", s.gs ? AccountHtml.percent(s.ws, s.gs) : "—"],
        ["최장 생존", s.lg + "초"],
        ["가장 오래 버틴 물건", s.bk ? PhWords.kind(s.bk - 1) + " " + s.bs + "초" : "—"],
        ["뿅망치 적중률", s.hc + s.hm ? AccountHtml.percent(s.hc, s.hc + s.hm) : "—"]
      ])
      + AccountHtml.table(["항목", "합계", "판당 평균"], [
        ["모은 별 (도깨비)", String(s.st), AccountHtml.average(s.st, s.gh, 1)],
        ["잡힌 횟수 (도깨비)", String(s.ct), AccountHtml.average(s.ct, s.gh, 1)],
        ["잡기 (술래)", String(s.hc), AccountHtml.average(s.hc, s.gs, 1)],
        ["꽝 (술래)", String(s.hm), AccountHtml.average(s.hm, s.gs, 1)]
      ])
      + '<div class="asd-sec">봇 없이 사람끼리 한 온라인 경기만 세요.</div>';
  }

  blockBodyHtml(entry: PhAccountRecent): string {
    const me = entry.lines[entry.myIndex];
    return PhWords.ROLE[me.role] + "<br>" + (me.role === "hider" ? "별 " + me.stars + " · 잡힘 " + me.caught + " · 최장 " + me.longest + "초" : "잡기 " + me.catches + " · 꽝 " + me.misses);
  }

  resultTitle(entry: PhAccountRecent): string { return PhWords.WIN[entry.winner]; }

  resultHtml(entry: PhAccountRecent): string {
    const row = (line: PhAccountLine, index: number, cells: string[]): string[] => {
      const list = [(line.ai ? "🤖 " : "") + AccountHtml.esc(line.name) + (index === entry.myIndex ? " (나)" : "")].concat(cells);
      return index === entry.myIndex ? list.map((cell) => '<b class="asd-result-mine">' + cell + "</b>") : list;
    };
    const pick = (role: PhRole, cells: (line: PhAccountLine) => string[]): string[][] => entry.lines.map((line, index) => ({ line, index })).filter((one) => one.line.role === role).map((one) => row(one.line, one.index, cells(one.line)));
    return AccountHtml.table(["술래", "잡기", "꽝"], pick("hunter", (l) => [String(l.catches), String(l.misses)]))
      + AccountHtml.table(["도깨비", "별", "잡힘", "최장 생존", "오래 버틴 물건"], pick("hider", (l) => [String(l.stars), String(l.caught), l.longest + "초", l.kind < 0 ? "—" : PhWords.kind(l.kind)]));
  }
}

class PhReportBuilder {
  static of(matchId: string, match: PhMatch, mySeat: number, progress: number, iLeft: boolean, random: boolean, time: number): PhAccountReport {
    const lines = match.seats.map((seat) => {
      const log = seat.log.at(time);
      return { name: seat.record.nick, role: seat.role, stars: seat.stars, caught: seat.caught, catches: seat.catches, misses: seat.misses, ai: seat.record.bot, longest: Math.round(log.longest), kind: log.kind, held: Math.round(log.seconds), left: iLeft && seat.index === mySeat };
    });
    return { matchId, myIndex: mySeat, lines, winner: match.winner, progress, iLeft, random };
  }
}

class PhAccount extends AccountGameAccount<PhAccountReport, PhAccountPlan, PhAccountNode, PhAccountRecent> {
  constructor() { super(new PhAccountProfile(), new PhAccountView()); }
}

class PhTurnMemory {
  static readonly KEY = "prophide_turn_v1";
  static readonly FRESH_MS = 12 * 3600000;
  private node: PhAccountNode | null = null;
  private loaded = false;
  private counted = 0;

  constructor(private readonly account: PhAccount) {}

  async load(): Promise<void> {
    if (this.loaded) return;
    try { this.node = await this.account.loadStats(); this.loaded = true; } catch (error) { this.node = null; }
  }

  private uid(): string { return window.PORTAL_USER ? window.PORTAL_USER.uid : "-"; }

  private local(): number | null {
    try {
      const saved = JSON.parse(localStorage.getItem(PhTurnMemory.KEY) || "null") as { uid: string; gap: number; at: number } | null;
      return saved && saved.uid === this.uid() && Date.now() - saved.at < PhTurnMemory.FRESH_MS ? AccountNumbers.count(saved.gap) : null;
    } catch (error) { return null; }
  }

  gap(): number {
    const local = this.local();
    return local !== null ? local : this.node ? this.node.tg : 0;
  }

  card(): PhRandomTally | null { return this.node && this.node.rm.g > 0 ? Object.assign({}, this.node.rm) : null; }

  played(matchId: number, role: PhRole): boolean {
    if (this.counted === matchId) return false;
    this.counted = matchId;
    const gap = PhHunterTurn.next(this.gap(), role);
    try { localStorage.setItem(PhTurnMemory.KEY, JSON.stringify({ uid: this.uid(), gap, at: Date.now(), id: matchId })); } catch (error) { return true; }
    return true;
  }

  alreadyCounted(matchId: number): void {
    try {
      const saved = JSON.parse(localStorage.getItem(PhTurnMemory.KEY) || "null") as { id?: number } | null;
      if (saved && saved.id === matchId) this.counted = matchId;
    } catch (error) { return; }
  }

  note(report: PhAccountReport): void {
    const plan = new PhAccountPlan(report);
    if (!window.PORTAL_USER || !this.loaded || !plan.countsStats) return;
    const change = PhAccountMath.apply(this.node, report, plan, AccountMatchKey.of(report.matchId), Date.now());
    if (change) this.node = change.node;
  }
}
