interface TerritoryAccountLine {
  name: string;
  rank: number;
  cells: number;
  kpm: number;
  claims: number;
  steals: number;
  left: boolean;
  ai: boolean;
}

interface TerritoryAccountReport {
  matchId: string;
  language: TypingLanguage;
  myIndex: number;
  players: TerritoryAccountLine[];
  progress: number;
  iLeft: boolean;
  random: boolean;
}

interface TerritoryRandomTally { g: number; f: number; s: number; k: number }

interface TerritoryAccountStatsNode {
  g: number; w: number; l: number; t2: number; rk: number; cl: number; kp: number; st: number; ko: number; en: number; mc: number;
  rm: TerritoryRandomTally;
  ids: Record<string, number>;
}

interface TerritoryAccountEntry extends AccountRecentHeadEntry {
  withAi: boolean;
  language: TypingLanguage;
  myIndex: number;
  players: TerritoryAccountLine[];
}

class TerritoryAccountKeys {
  static readonly GAME = "typingterritory";
  static readonly NUMBERS = ["g", "w", "l", "t2", "rk", "cl", "kp", "st", "ko", "en", "mc"] as const;
  static readonly RANDOM_NUMBERS = ["g", "f", "s", "k"] as const;
  static readonly RANKED_HUMANS = 2;
  static readonly TOP_TWO = 2;
  static readonly MAX_KPM = 1500;
}

class TerritoryAccountPlan implements AccountMatchPlanBase {
  readonly recordsRecent: boolean;
  readonly countsStats: boolean;
  readonly win: boolean;

  constructor(report: TerritoryAccountReport) {
    const me = report.players[report.myIndex];
    const humans = report.players.filter((line) => !line.ai).length;
    this.recordsRecent = !!me && me.rank > 0 && !AccountForfeit.leftEarly(report.iLeft, report.progress);
    this.countsStats = this.recordsRecent && humans >= TerritoryAccountKeys.RANKED_HUMANS;
    this.win = !!me && !report.iLeft && me.rank === 1;
  }
}

class TerritoryAccountCodec {
  static readonly VERSION = 1;
  static readonly NAME_MAX = 20;
  static readonly CELLS = 8;

  static encode(report: TerritoryAccountReport, key: string, win: boolean): object {
    const me = report.players[report.myIndex];
    return Object.assign(AccountRecentHeadCodec.encode(TerritoryAccountCodec.VERSION, key, win), {
      pl: me ? Math.min(4, AccountNumbers.count(me.rank)) : 0,
      ai: report.players.some((line) => line.ai) ? 1 : 0,
      me: report.myIndex,
      lg: report.language === "en" ? 1 : 0,
      p: report.players.map((line) => [
        String(line.name || "").slice(0, TerritoryAccountCodec.NAME_MAX) || "?",
        Math.min(4, Math.max(1, AccountNumbers.count(line.rank))),
        Math.min(200, AccountNumbers.count(line.cells)),
        Math.min(TerritoryAccountKeys.MAX_KPM, AccountNumbers.whole(Math.max(0, line.kpm))),
        Math.min(500, AccountNumbers.count(line.claims)),
        Math.min(500, AccountNumbers.count(line.steals)),
        line.left ? 1 : 0,
        line.ai ? 1 : 0
      ])
    });
  }

  static decode(raw: unknown): TerritoryAccountEntry | null {
    const head = AccountRecentHeadCodec.decode(raw, TerritoryAccountCodec.VERSION);
    if (!head) return null;
    const stored = raw as { ai: number; me: number; lg: number; pl: number; p: unknown };
    const players: TerritoryAccountLine[] = [];
    for (const item of AccountShape.list(stored.p)) {
      const cells = AccountShape.list(item);
      if (cells.length < TerritoryAccountCodec.CELLS || typeof cells[0] !== "string") return null;
      const n = (index: number) => Number(cells[index]) || 0;
      players.push({ name: String(cells[0]), rank: n(1), cells: n(2), kpm: n(3), claims: n(4), steals: n(5), left: n(6) === 1, ai: n(7) === 1 });
    }
    const myIndex = AccountNumbers.count(stored.me);
    if (!players.length || myIndex >= players.length) return null;
    const place = AccountNumbers.count(stored.pl) || (players[myIndex] as TerritoryAccountLine).rank;
    return { id: head.id, at: head.at, win: head.win, place, withAi: stored.ai === 1, language: stored.lg === 1 ? "en" : "ko", myIndex, players };
  }
}

class TerritoryAccountMath {
  static empty(): TerritoryAccountStatsNode {
    return { g: 0, w: 0, l: 0, t2: 0, rk: 0, cl: 0, kp: 0, st: 0, ko: 0, en: 0, mc: 0, rm: TerritoryAccountMath.emptyTally(), ids: {} };
  }

  static emptyTally(): TerritoryRandomTally {
    return { g: 0, f: 0, s: 0, k: 0 };
  }

  static tallyOf(raw: unknown): TerritoryRandomTally {
    const tally = TerritoryAccountMath.emptyTally();
    if (!raw || typeof raw !== "object") return tally;
    const source = raw as Record<string, unknown>;
    TerritoryAccountKeys.RANDOM_NUMBERS.forEach((key) => { tally[key] = AccountNumbers.count(source[key]); });
    return tally;
  }

  static normalize(raw: unknown): TerritoryAccountStatsNode {
    const node = TerritoryAccountMath.empty();
    if (!raw || typeof raw !== "object") return node;
    const source = raw as Record<string, unknown>;
    TerritoryAccountKeys.NUMBERS.forEach((key) => { node[key] = AccountNumbers.count(source[key]); });
    node.rm = TerritoryAccountMath.tallyOf(source.rm);
    const ids = AccountShape.slots(source.ids);
    Object.keys(ids).forEach((key) => { node.ids[key] = Number(ids[key]) || 0; });
    return node;
  }

  static apply(raw: unknown, report: TerritoryAccountReport, win: boolean, key: string, at: number): { node: TerritoryAccountStatsNode; evicted: string[] } | null {
    const before = TerritoryAccountMath.normalize(raw);
    if (before.ids[key] != null) return null;
    const me = report.players[report.myIndex] as TerritoryAccountLine;
    const rank = Math.min(4, Math.max(1, AccountNumbers.count(me.rank)));
    const cells = Math.min(200, AccountNumbers.count(me.cells));
    const kpm = Math.min(TerritoryAccountKeys.MAX_KPM, AccountNumbers.whole(Math.max(0, me.kpm)));
    const rm = report.random ? { g: before.rm.g + 1, f: before.rm.f + (win ? 1 : 0), s: before.rm.s + rank, k: before.rm.k + kpm } : before.rm;
    const node: TerritoryAccountStatsNode = {
      g: before.g + 1, w: before.w + (win ? 1 : 0), l: before.l + (win ? 0 : 1),
      t2: before.t2 + (!report.iLeft && rank <= TerritoryAccountKeys.TOP_TWO ? 1 : 0), rk: before.rk + rank,
      cl: before.cl + cells, kp: before.kp + kpm, st: before.st + Math.min(500, AccountNumbers.count(me.steals)),
      ko: before.ko + (report.language === "en" ? 0 : 1), en: before.en + (report.language === "en" ? 1 : 0),
      mc: Math.max(before.mc, cells), rm, ids: Object.assign({}, before.ids)
    };
    node.ids[key] = at;
    const evicted = AccountKeyLedger.overflowKeys(node.ids);
    evicted.forEach((id) => { delete node.ids[id]; });
    return { node, evicted };
  }
}

class TerritoryAccountProfile extends AccountGameProfile<TerritoryAccountReport, TerritoryAccountPlan, TerritoryAccountStatsNode, TerritoryAccountEntry, null> {
  readonly gameKey = TerritoryAccountKeys.GAME;

  matchIdOf(report: TerritoryAccountReport): string { return report.matchId; }
  rankFields(node: TerritoryAccountStatsNode): AccountRankFields { return { g: node.g, w: node.w, x: node.g ? Math.round(node.kp / node.g) : 0 }; }
  planOf(report: TerritoryAccountReport): TerritoryAccountPlan { return new TerritoryAccountPlan(report); }
  encodeRecent(report: TerritoryAccountReport, key: string, win: boolean): object { return TerritoryAccountCodec.encode(report, key, win); }
  decodeRecent(raw: unknown): TerritoryAccountEntry | null { return TerritoryAccountCodec.decode(raw); }
  normalizeStats(raw: unknown): TerritoryAccountStatsNode { return TerritoryAccountMath.normalize(raw); }

  applyStats(raw: unknown, report: TerritoryAccountReport, plan: TerritoryAccountPlan, key: string, at: number): AccountStatsChangeBase<TerritoryAccountStatsNode> | null {
    const change = TerritoryAccountMath.apply(raw, report, plan.win, key, at);
    if (!change) return null;
    const node = change.node;
    const patch: Record<string, unknown> = {};
    TerritoryAccountKeys.NUMBERS.forEach((name) => { patch[name] = node[name]; });
    if (report.random) TerritoryAccountKeys.RANDOM_NUMBERS.forEach((name) => { patch["rm/" + name] = node.rm[name]; });
    patch["ids/" + key] = node.ids[key];
    change.evicted.forEach((id) => { patch["ids/" + id] = null; });
    return { node, patch };
  }
}

class TerritoryAccountView implements AccountDialogView<TerritoryAccountStatsNode, TerritoryAccountEntry> {
  readonly title = "낱말 영토전";
  readonly emptyRecent = "아직 기록된 영토전 경기가 없어요.";

  statsHtml(node: TerritoryAccountStatsNode | null): string {
    const s = node || TerritoryAccountMath.empty();
    return AccountHtml.record(s.g, s.w, s.l)
      + AccountHtml.grid([
        ["1위 횟수", s.w + "번 (" + AccountHtml.percent(s.w, s.g) + ")"],
        ["평균 순위", s.g ? AccountHtml.average(s.rk, s.g, 2) + "위" : "—"],
        ["평균 타수", s.g ? AccountHtml.average(s.kp, s.g, 0) + "타" : "—"],
        ["2위 안", s.t2 + "번 (" + AccountHtml.percent(s.t2, s.g) + ")"],
        ["평균 칸 수", s.g ? AccountHtml.average(s.cl, s.g, 1) + "칸" : "—"],
        ["한 판 최다 칸", s.mc + "칸"],
        ["빼앗은 칸", s.st + "칸 (판당 " + AccountHtml.average(s.st, s.g, 1) + ")"],
        ["한글 / 영어", s.ko + "판 / " + s.en + "판"]
      ])
      + '<div class="asd-sec">사람이 2명 이상 함께한 영토전만 세요. AI 와만 한 판은 최근 20매치에만 남아요. 1위가 승리예요.</div>';
  }

  blockBodyHtml(entry: TerritoryAccountEntry): string {
    const me = entry.players[entry.myIndex] as TerritoryAccountLine;
    return (entry.language === "en" ? "영어" : "한글") + " · " + me.cells + "칸 · " + me.kpm + "타" + (me.steals ? " · 빼앗기 " + me.steals : "") + (entry.withAi ? " · AI 포함" : "");
  }

  resultTitle(entry: TerritoryAccountEntry): string {
    const me = entry.players[entry.myIndex] as TerritoryAccountLine;
    return me.left ? "중간에 나감" : me.rank === 1 ? "1위! 🏆" : me.rank + "위";
  }

  resultHtml(entry: TerritoryAccountEntry): string {
    return TerritoryResultTable.html(entry.players, entry.myIndex);
  }
}

class TerritoryResultTable {
  static html(players: readonly TerritoryAccountLine[], myIndex: number): string {
    const order = players.map((line, index) => ({ line, index })).sort((a, b) => a.line.rank - b.line.rank || a.index - b.index);
    const rows = order.map(({ line, index }) => {
      const cells = [line.rank + "위", (line.ai ? "🤖 " : "") + AccountHtml.esc(line.name) + (index === myIndex ? " (나)" : "") + (line.left ? " · 나감" : ""), line.cells + "칸", line.kpm + "타", String(line.claims), String(line.steals)];
      return index === myIndex ? cells.map((cell) => '<b class="asd-result-mine">' + cell + "</b>") : cells;
    });
    return AccountHtml.table(["순위", "이름", "땅", "타수", "차지", "빼앗기"], rows);
  }
}

class TerritoryReportBuilder {
  static build(matchId: string, match: WordTerritoryMatch, names: readonly string[], bots: readonly boolean[], mySeat: number, now: number, iLeft: boolean, random: boolean, leftSeats: ReadonlySet<number>): TerritoryAccountReport {
    const standings = match.standings();
    const minutes = Math.max(1 / 60, Math.min(now, WordTerritoryRules.MATCH_MS) / 60000);
    const players = match.seats.map((state, seat) => {
      const stand = standings.find((row) => row.seat === seat);
      return {
        name: names[seat] || "?", rank: stand ? stand.rank : 4, cells: stand ? stand.score : 0, kpm: Math.round(state.keys / minutes),
        claims: state.claims, steals: TerritoryReportBuilder.steals(match, seat), left: leftSeats.has(seat) || (seat === mySeat && iLeft), ai: !!bots[seat]
      };
    });
    return { matchId, language: match.language, myIndex: mySeat, players, progress: Math.min(1, now / WordTerritoryRules.MATCH_MS), iLeft, random };
  }

  static steals(match: WordTerritoryMatch, seat: number): number {
    return match.events.filter((event) => event.kind === "steal" && event.seat === seat).length;
  }
}

class TerritoryAccount extends AccountGameAccount<TerritoryAccountReport, TerritoryAccountPlan, TerritoryAccountStatsNode, TerritoryAccountEntry> {
  constructor() {
    super(new TerritoryAccountProfile(), new TerritoryAccountView());
  }
}
