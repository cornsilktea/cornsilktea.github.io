interface ChessAccountPiece {
  unit: string;
  star: number;
  items: string[];
}

interface ChessAccountLine {
  name: string;
  rank: number;
  round: number;
  level: number;
  units: ChessAccountPiece[];
  traits: Array<[string, number]>;
  ai: boolean;
  left: boolean;
}

interface ChessAccountReport {
  matchId: string;
  myIndex: number;
  players: ChessAccountLine[];
  rerolls: number;
  threeStars: number;
  progress: number;
  iLeft: boolean;
  random: boolean;
}

interface ChessUnitStatNode {
  g: number; f: number; t: number; s: number; st: number;
  it: Record<string, number>;
}

interface ChessTraitStatNode {
  g: number; s: number;
}

interface ChessRandomUnitNode {
  g: number; f: number; s: number;
}

interface ChessRandomStatNode {
  g: number; f: number; s: number;
  u: Record<string, ChessRandomUnitNode>;
}

interface ChessAccountStatsNode {
  g: number; w: number; l: number; t2: number; r2: number; r3: number; r4: number;
  rk: number; er: number; lv: number; s3: number; rr: number;
  u: Record<string, ChessUnitStatNode>;
  tr: Record<string, ChessTraitStatNode>;
  rm: ChessRandomStatNode;
  ids: Record<string, number>;
}

interface ChessAccountEntry extends AccountRecentHeadEntry {
  withAi: boolean;
  myIndex: number;
  players: ChessAccountLine[];
}

class ChessAccountKeys {
  static readonly GAME = "arenachess";
  static readonly NUMBERS = ["g", "w", "l", "t2", "r2", "r3", "r4", "rk", "er", "lv", "s3", "rr"] as const;
  static readonly ID = /^[a-z]{1,20}$/;
  static readonly SEATS = 4;
  static readonly TOP_TWO = 2;
  static readonly RANKED_HUMANS = 2;
}

class ChessAccountPlan implements AccountMatchPlanBase {
  readonly recordsRecent: boolean;
  readonly countsStats: boolean;
  readonly win: boolean;

  constructor(report: ChessAccountReport) {
    const me = report.players[report.myIndex];
    const humans = report.players.filter((line) => !line.ai).length;
    this.recordsRecent = !!me && me.rank > 0 && !AccountForfeit.leftEarly(report.iLeft, report.progress);
    this.countsStats = this.recordsRecent && humans >= ChessAccountKeys.RANKED_HUMANS;
    this.win = !!me && !report.iLeft && me.rank === 1;
  }
}

class ChessAccountCodec {
  static readonly VERSION = 1;
  static readonly NAME_MAX = 20;
  static readonly CELLS = 8;

  static unitsText(units: readonly ChessAccountPiece[]): string {
    return units.map((piece) => piece.unit + ":" + piece.star + ":" + piece.items.join(".")).join(",");
  }

  static traitsText(traits: ReadonlyArray<[string, number]>): string {
    return traits.map((trait) => trait[0] + ":" + trait[1]).join(",");
  }

  static unitsFrom(text: unknown): ChessAccountPiece[] {
    if (typeof text !== "string" || !text) return [];
    return text.split(",").map((part) => part.split(":")).filter((cells) => ChessAccountKeys.ID.test(cells[0] || "")).map((cells) => ({
      unit: cells[0],
      star: Math.min(3, Math.max(1, Number(cells[1]) || 1)),
      items: (cells[2] || "").split(".").filter((item) => ChessAccountKeys.ID.test(item))
    }));
  }

  static traitsFrom(text: unknown): Array<[string, number]> {
    if (typeof text !== "string" || !text) return [];
    return text.split(",").map((part) => part.split(":")).filter((cells) => ChessAccountKeys.ID.test(cells[0] || "")).map((cells): [string, number] => [cells[0], Math.max(1, Number(cells[1]) || 1)]);
  }

  static encode(report: ChessAccountReport, key: string, win: boolean): object {
    const me = report.players[report.myIndex];
    return Object.assign(AccountRecentHeadCodec.encode(ChessAccountCodec.VERSION, key, win), {
      pl: me ? me.rank : 0,
      ai: report.players.some((line) => line.ai) ? 1 : 0,
      me: report.myIndex,
      p: report.players.map((line) => [
        String(line.name || "").slice(0, ChessAccountCodec.NAME_MAX), AccountNumbers.count(line.rank), AccountNumbers.count(line.round), AccountNumbers.count(line.level),
        line.ai ? 1 : 0, line.left ? 1 : 0, ChessAccountCodec.unitsText(line.units), ChessAccountCodec.traitsText(line.traits)
      ])
    });
  }

  static decode(raw: unknown): ChessAccountEntry | null {
    const head = AccountRecentHeadCodec.decode(raw, ChessAccountCodec.VERSION);
    if (!head) return null;
    const stored = raw as { pl: number; ai: number; me: number; p: unknown };
    const players: ChessAccountLine[] = [];
    for (const item of AccountShape.list(stored.p)) {
      const cells = AccountShape.list(item);
      if (cells.length < ChessAccountCodec.CELLS || typeof cells[0] !== "string") return null;
      const n = (index: number) => Number(cells[index]) || 0;
      players.push({ name: String(cells[0]), rank: n(1), round: n(2), level: n(3), ai: n(4) === 1, left: n(5) === 1, units: ChessAccountCodec.unitsFrom(cells[6]), traits: ChessAccountCodec.traitsFrom(cells[7]) });
    }
    const myIndex = AccountNumbers.count(stored.me);
    if (!players.length || myIndex >= players.length) return null;
    const place = AccountNumbers.count(stored.pl) || players[myIndex].rank;
    return { id: head.id, at: head.at, win: head.win, place: place > 0 ? place : undefined, withAi: stored.ai === 1, myIndex, players };
  }
}

class ChessAccountMath {
  static empty(): ChessAccountStatsNode {
    return { g: 0, w: 0, l: 0, t2: 0, r2: 0, r3: 0, r4: 0, rk: 0, er: 0, lv: 0, s3: 0, rr: 0, u: {}, tr: {}, rm: ChessAccountMath.emptyRandom(), ids: {} };
  }

  static emptyRandom(): ChessRandomStatNode {
    return { g: 0, f: 0, s: 0, u: {} };
  }

  static counts(raw: unknown): Record<string, number> {
    const out: Record<string, number> = {};
    const slots = AccountShape.slots(raw);
    Object.keys(slots).forEach((key) => { if (ChessAccountKeys.ID.test(key)) out[key] = AccountNumbers.count(slots[key]); });
    return out;
  }

  static unitOf(raw: unknown): ChessUnitStatNode {
    const source = AccountShape.slots(raw);
    return { g: AccountNumbers.count(source.g), f: AccountNumbers.count(source.f), t: AccountNumbers.count(source.t), s: AccountNumbers.count(source.s), st: AccountNumbers.count(source.st), it: ChessAccountMath.counts(source.it) };
  }

  static traitOf(raw: unknown): ChessTraitStatNode {
    const source = AccountShape.slots(raw);
    return { g: AccountNumbers.count(source.g), s: AccountNumbers.count(source.s) };
  }

  static randomUnitOf(raw: unknown): ChessRandomUnitNode {
    const source = AccountShape.slots(raw);
    return { g: AccountNumbers.count(source.g), f: AccountNumbers.count(source.f), s: AccountNumbers.count(source.s) };
  }

  static mapOf<T>(raw: unknown, read: (value: unknown) => T): Record<string, T> {
    const out: Record<string, T> = {};
    const slots = AccountShape.slots(raw);
    Object.keys(slots).forEach((key) => { if (ChessAccountKeys.ID.test(key)) out[key] = read(slots[key]); });
    return out;
  }

  static randomOf(raw: unknown): ChessRandomStatNode {
    const source = AccountShape.slots(raw);
    return { g: AccountNumbers.count(source.g), f: AccountNumbers.count(source.f), s: AccountNumbers.count(source.s), u: ChessAccountMath.mapOf(source.u, ChessAccountMath.randomUnitOf) };
  }

  static normalize(raw: unknown): ChessAccountStatsNode {
    const node = ChessAccountMath.empty();
    if (!raw || typeof raw !== "object") return node;
    const source = raw as Record<string, unknown>;
    ChessAccountKeys.NUMBERS.forEach((key) => { node[key] = AccountNumbers.count(source[key]); });
    node.u = ChessAccountMath.mapOf(source.u, ChessAccountMath.unitOf);
    node.tr = ChessAccountMath.mapOf(source.tr, ChessAccountMath.traitOf);
    node.rm = ChessAccountMath.randomOf(source.rm);
    const ids = AccountShape.slots(source.ids);
    Object.keys(ids).forEach((key) => { node.ids[key] = Number(ids[key]) || 0; });
    return node;
  }

  static distinctUnits(line: ChessAccountLine): Map<string, { star: number; items: Set<string> }> {
    const units = new Map<string, { star: number; items: Set<string> }>();
    line.units.forEach((piece) => {
      const known = units.get(piece.unit) || { star: 0, items: new Set<string>() };
      known.star = Math.max(known.star, piece.star);
      piece.items.forEach((item) => known.items.add(item));
      units.set(piece.unit, known);
    });
    return units;
  }

  static apply(raw: unknown, report: ChessAccountReport, key: string, at: number): { node: ChessAccountStatsNode; evicted: string[]; units: string[]; traits: string[] } | null {
    const before = ChessAccountMath.normalize(raw);
    if (before.ids[key] != null) return null;
    const me = report.players[report.myIndex];
    const rank = Math.min(ChessAccountKeys.SEATS, Math.max(1, AccountNumbers.count(me.rank)));
    const first = rank === 1, topTwo = rank <= ChessAccountKeys.TOP_TWO;
    const node: ChessAccountStatsNode = JSON.parse(JSON.stringify(before)) as ChessAccountStatsNode;
    node.g++;
    node.w += first ? 1 : 0;
    node.l += first ? 0 : 1;
    node.t2 += topTwo ? 1 : 0;
    node.r2 += rank === 2 ? 1 : 0;
    node.r3 += rank === 3 ? 1 : 0;
    node.r4 += rank === 4 ? 1 : 0;
    node.rk += rank;
    node.er += first ? 0 : AccountNumbers.count(me.round);
    node.lv += AccountNumbers.count(me.level);
    node.s3 += AccountNumbers.count(report.threeStars);
    node.rr += AccountNumbers.count(report.rerolls);
    const units = ChessAccountMath.distinctUnits(me);
    units.forEach((info, unit) => {
      const row = node.u[unit] || { g: 0, f: 0, t: 0, s: 0, st: 0, it: {} };
      row.g++;
      row.f += first ? 1 : 0;
      row.t += topTwo ? 1 : 0;
      row.s += rank;
      row.st += info.star;
      info.items.forEach((item) => { row.it[item] = (row.it[item] || 0) + 1; });
      node.u[unit] = row;
      if (report.random) {
        const pick = node.rm.u[unit] || { g: 0, f: 0, s: 0 };
        node.rm.u[unit] = { g: pick.g + 1, f: pick.f + (first ? 1 : 0), s: pick.s + rank };
      }
    });
    const traits = me.traits.map((trait) => trait[0]).filter((trait, index, all) => all.indexOf(trait) === index);
    traits.forEach((trait) => {
      const row = node.tr[trait] || { g: 0, s: 0 };
      node.tr[trait] = { g: row.g + 1, s: row.s + rank };
    });
    if (report.random) {
      node.rm.g++;
      node.rm.f += first ? 1 : 0;
      node.rm.s += rank;
    }
    node.ids[key] = at;
    const evicted = AccountKeyLedger.overflowKeys(node.ids);
    evicted.forEach((id) => { delete node.ids[id]; });
    return { node, evicted, units: [...units.keys()], traits };
  }
}

class ChessBoardRow {
  static readonly ROOT = "arenachess/board";

  static of(user: PortalUser, cls: unknown, node: ChessAccountStatsNode): Record<string, unknown> {
    const name = String(user.name || "학생").slice(0, AccountClassRank.NAME_MAX) || "학생";
    return { n: name, c: AccountClassRank.classKey(cls), g: node.g, u: JSON.parse(JSON.stringify(node.u)) };
  }
}

class ChessAccountProfile extends AccountGameProfile<ChessAccountReport, ChessAccountPlan, ChessAccountStatsNode, ChessAccountEntry, null> {
  readonly gameKey = ChessAccountKeys.GAME;

  matchIdOf(report: ChessAccountReport): string { return report.matchId; }
  rankFields(node: ChessAccountStatsNode): AccountRankFields { return { g: node.g, w: node.w, x: node.t2 }; }
  planOf(report: ChessAccountReport): ChessAccountPlan { return new ChessAccountPlan(report); }
  encodeRecent(report: ChessAccountReport, key: string, win: boolean): object { return ChessAccountCodec.encode(report, key, win); }
  decodeRecent(raw: unknown): ChessAccountEntry | null { return ChessAccountCodec.decode(raw); }
  normalizeStats(raw: unknown): ChessAccountStatsNode { return ChessAccountMath.normalize(raw); }

  extraPatch(user: PortalUser, extraRaw: unknown, node: ChessAccountStatsNode): Record<string, unknown> {
    const values = super.extraPatch(user, extraRaw, node);
    const admins = typeof AccountPolicy === "function" ? AccountPolicy.ADMIN_UIDS : [];
    if (admins.indexOf(user.uid) < 0) values[ChessBoardRow.ROOT + "/" + user.uid] = ChessBoardRow.of(user, extraRaw, node);
    return values;
  }

  applyStats(raw: unknown, report: ChessAccountReport, plan: ChessAccountPlan, key: string, at: number): AccountStatsChangeBase<ChessAccountStatsNode> | null {
    const change = ChessAccountMath.apply(raw, report, key, at);
    if (!change) return null;
    const node = change.node;
    const patch: Record<string, unknown> = {};
    ChessAccountKeys.NUMBERS.forEach((name) => { patch[name] = node[name]; });
    change.units.forEach((unit) => { patch["u/" + unit] = JSON.parse(JSON.stringify(node.u[unit])); });
    change.traits.forEach((trait) => { patch["tr/" + trait] = Object.assign({}, node.tr[trait]); });
    if (report.random) {
      patch["rm/g"] = node.rm.g;
      patch["rm/f"] = node.rm.f;
      patch["rm/s"] = node.rm.s;
      change.units.forEach((unit) => { patch["rm/u/" + unit] = Object.assign({}, node.rm.u[unit]); });
    }
    patch["ids/" + key] = node.ids[key];
    change.evicted.forEach((id) => { patch["ids/" + id] = null; });
    return { node, patch };
  }
}

class ChessAccountNames {
  static unit(id: string): string {
    const spec = ChessUnitBook.LIST.find((unit) => unit.id === id);
    return spec ? spec.name : id;
  }

  static cost(id: string): number {
    const spec = ChessUnitBook.LIST.find((unit) => unit.id === id);
    return spec ? spec.cost : 0;
  }

  static trait(id: string): string {
    const spec = ChessTraitBook.LIST.find((trait) => trait.id === id);
    return spec ? spec.icon + " " + spec.name : id;
  }

  static item(id: string): string {
    const spec = ChessItemBook.LIST.find((item) => item.id === id);
    return spec ? spec.icon : "";
  }

  static itemName(id: string): string {
    const spec = ChessItemBook.LIST.find((item) => item.id === id);
    return spec ? spec.icon + " " + spec.name : id;
  }

  static stars(star: number): string {
    return "★".repeat(Math.min(3, Math.max(1, star)));
  }

  static piece(piece: ChessAccountPiece): string {
    return AccountHtml.esc(ChessAccountNames.unit(piece.unit)) + '<small class="ch-acc-star">' + ChessAccountNames.stars(piece.star) + "</small>" + piece.items.map((item) => ChessAccountNames.item(item)).join("");
  }

  static topItems(items: Record<string, number>, count: number): string {
    const top = Object.keys(items).sort((a, b) => items[b] - items[a]).slice(0, count);
    return top.length ? top.map((item) => AccountHtml.esc(ChessAccountNames.itemName(item))).join("<br>") : "—";
  }
}

class ChessAccountView implements AccountDialogView<ChessAccountStatsNode, ChessAccountEntry> {
  static readonly TOP_UNITS = 6;
  static readonly TOP_TRAITS = 5;
  readonly title = "아레나 체스";
  readonly emptyRecent = "아직 기록된 온라인 경기가 없어요.";

  statsHtml(node: ChessAccountStatsNode | null): string {
    const s = node || ChessAccountMath.empty();
    const units = Object.keys(s.u).sort((a, b) => s.u[b].g - s.u[a].g || s.u[a].s / s.u[a].g - s.u[b].s / s.u[b].g).slice(0, ChessAccountView.TOP_UNITS);
    const traits = Object.keys(s.tr).sort((a, b) => s.tr[b].g - s.tr[a].g || s.tr[a].s / s.tr[a].g - s.tr[b].s / s.tr[b].g).slice(0, ChessAccountView.TOP_TRAITS);
    return '<div class="asd-record"><b>' + s.g + "</b>판 <b>" + s.w + "</b>번 1등<small> · 1등 비율 " + AccountHtml.percent(s.w, s.g) + "</small></div>"
      + AccountHtml.grid([
        ["평균 순위", s.g ? AccountHtml.average(s.rk, s.g, 2) + "등" : "—"],
        ["2등 안", s.t2 + "번 (" + AccountHtml.percent(s.t2, s.g) + ")"],
        ["등수 분포", s.w + " / " + s.r2 + " / " + s.r3 + " / " + s.r4],
        ["평균 탈락 라운드", s.l ? AccountHtml.average(s.er, s.l, 1) : "—"],
        ["평균 레벨", AccountHtml.average(s.lv, s.g, 1)],
        ["★3 만든 횟수", String(s.s3)],
        ["판당 새로고침", AccountHtml.average(s.rr, s.g, 1)]
      ])
      + '<div class="asd-sec">자주 쓴 기물</div>'
      + (units.length ? AccountHtml.table(["기물", "판", "1등", "평균 순위"], units.map((unit) => {
        const row = s.u[unit];
        return [AccountHtml.esc(ChessAccountNames.unit(unit)), String(row.g), row.f + "번", AccountHtml.average(row.s, row.g, 2) + "등"];
      })) : '<div class="asd-sec">아직 기록이 없어요.</div>')
      + '<div class="asd-sec">자주 켠 시너지</div>'
      + (traits.length ? AccountHtml.table(["시너지", "판", "평균 순위"], traits.map((trait) => {
        const row = s.tr[trait];
        return [AccountHtml.esc(ChessAccountNames.trait(trait)), String(row.g), AccountHtml.average(row.s, row.g, 2) + "등"];
      })) : '<div class="asd-sec">아직 기록이 없어요.</div>')
      + '<div class="asd-sec">사람이 2명 이상 함께한 온라인 판만 세요. 등수 분포는 1등 / 2등 / 3등 / 4등 횟수예요.</div>';
  }

  blockBodyHtml(entry: ChessAccountEntry): string {
    const me = entry.players[entry.myIndex];
    return (me.rank > 0 ? me.rank + "등" : "탈락 전") + "/" + entry.players.length + "명 · 라운드 " + me.round + " · 레벨 " + me.level + (entry.withAi ? " · 🤖" : "")
      + "<br>" + (me.units.length ? me.units.map((piece) => ChessAccountNames.piece(piece)).join(" · ") : "기물 없음");
  }

  resultTitle(entry: ChessAccountEntry): string {
    const rank = entry.players[entry.myIndex].rank;
    return rank === 1 ? "1등! 🏆" : rank + "등";
  }

  resultHtml(entry: ChessAccountEntry): string {
    const order = entry.players.map((p, index) => ({ p, index })).sort((a, b) => ((a.p.rank || 0) - (b.p.rank || 0)) || (a.index - b.index));
    const rows = order.map((item) => {
      const p = item.p;
      const cells = [
        p.rank > 0 ? p.rank + "등" : "생존",
        (p.ai ? "🤖 " : "") + AccountHtml.esc(p.name) + (item.index === entry.myIndex ? " (나)" : "") + (p.left ? " · 나감" : ""),
        String(p.round), String(p.level),
        p.units.length ? p.units.map((piece) => ChessAccountNames.piece(piece)).join("<br>") : "—",
        p.traits.length ? p.traits.map((trait) => AccountHtml.esc(ChessAccountNames.trait(trait[0])) + " " + trait[1]).join("<br>") : "—"
      ];
      return item.index === entry.myIndex ? cells.map((cell) => '<b class="asd-result-mine">' + cell + "</b>") : cells;
    });
    return AccountHtml.table(["순위", "이름", "라운드", "레벨", "최종 기물", "시너지"], rows);
  }
}

class ChessReportBuilder {
  static line(game: ChessGame, p: ChessPlayer, left: boolean): ChessAccountLine {
    const board = p.stats.final || p.snapshot();
    return {
      name: p.seat.name,
      rank: p.rank,
      round: p.alive ? game.round : p.stats.eliminatedRound,
      level: board.level,
      units: board.units.map((piece) => ({ unit: piece.unit, star: piece.star, items: [...piece.items] })),
      traits: board.traits.map((trait): [string, number] => [trait[0], trait[1]]),
      ai: !!p.seat.bot,
      left
    };
  }

  static progress(game: ChessGame): number {
    const seats = game.players.length;
    return seats > 1 ? (seats - game.alive().length) / (seats - 1) : 1;
  }

  static placed(matchId: string, game: ChessGame, myId: string, random: boolean): ChessAccountReport {
    const me = game.player(myId);
    return {
      matchId,
      myIndex: game.players.indexOf(me),
      players: game.players.map((p) => ChessReportBuilder.line(game, p, false)),
      rerolls: me.stats.rerolls,
      threeStars: me.stats.starEvents.filter((event) => event.star === 3).length,
      progress: 1,
      iLeft: false,
      random
    };
  }

  static left(matchId: string, game: ChessGame, myId: string, random: boolean): ChessAccountReport {
    const report = ChessReportBuilder.placed(matchId, game, myId, random);
    const mine = report.players[report.myIndex];
    mine.rank = game.alive().length;
    mine.left = true;
    report.progress = AccountForfeit.progressOnLeave(random, ChessReportBuilder.progress(game));
    report.iLeft = true;
    return report;
  }
}

class ChessAccount extends AccountGameAccount<ChessAccountReport, ChessAccountPlan, ChessAccountStatsNode, ChessAccountEntry> {
  constructor() {
    super(new ChessAccountProfile(), new ChessAccountView());
  }
}

interface ChessGlobalUnitRow {
  unit: string;
  g: number; f: number; t: number; s: number; st: number;
  it: Record<string, number>;
}

class ChessGlobalBoard {
  static readonly MIN_GAMES = 5;
  readonly rows: ChessGlobalUnitRow[];
  readonly games: number;
  readonly students: number;

  constructor(raw: unknown) {
    const tally = new Map<string, ChessGlobalUnitRow>();
    let games = 0, students = 0;
    const board = AccountShape.slots(raw);
    Object.keys(board).forEach((uid) => {
      const entry = AccountShape.slots(board[uid]);
      const played = AccountNumbers.count(entry.g);
      if (!played) return;
      games += played;
      students++;
      const units = ChessAccountMath.mapOf(entry.u, ChessAccountMath.unitOf);
      Object.keys(units).forEach((unit) => {
        const row = tally.get(unit) || { unit, g: 0, f: 0, t: 0, s: 0, st: 0, it: {} };
        const add = units[unit];
        row.g += add.g; row.f += add.f; row.t += add.t; row.s += add.s; row.st += add.st;
        Object.keys(add.it).forEach((item) => { row.it[item] = (row.it[item] || 0) + add.it[item]; });
        tally.set(unit, row);
      });
    });
    this.games = games;
    this.students = students;
    this.rows = ChessUnitBook.LIST.map((spec) => tally.get(spec.id) || { unit: spec.id, g: 0, f: 0, t: 0, s: 0, st: 0, it: {} })
      .sort((a, b) => b.g - a.g || ChessAccountNames.cost(a.unit) - ChessAccountNames.cost(b.unit));
  }

  html(): string {
    if (!this.games) return '<div class="asd-sec">아직 모인 기록이 없어요. 사람이 2명 이상 함께한 온라인 판이 끝나면 쌓여요.</div>';
    const rows = this.rows.map((row) => {
      const thin = row.g < ChessGlobalBoard.MIN_GAMES;
      const rate = (part: number) => (thin ? "—" : AccountHtml.percent(part, row.g));
      return [
        AccountHtml.esc(ChessAccountNames.unit(row.unit)) + '<small class="ch-acc-cost"> ' + ChessAccountNames.cost(row.unit) + "골드</small>",
        AccountHtml.percent(row.g, this.games),
        rate(row.f),
        rate(row.t),
        thin ? "—" : AccountHtml.average(row.s, row.g, 2) + "등",
        thin ? "—" : AccountHtml.average(row.st, row.g, 2),
        thin ? "—" : ChessAccountNames.topItems(row.it, 2)
      ];
    });
    return '<div class="asd-sec">학생 ' + this.students + "명 · " + this.games + "판을 모았어요. 선택률은 끝난 판에서 그 기물이 마지막 판 위에 있던 비율이에요. "
      + ChessGlobalBoard.MIN_GAMES + "판보다 적게 쓰인 기물은 비율을 숨겨요.</div>"
      + AccountHtml.table(["기물", "선택률", "1등 비율", "2등 안", "평균 순위", "평균 별", "자주 낀 아이템"], rows);
  }
}

class ChessGlobalBoardDialog {
  static readonly STYLE_ID = "chGlobalStyle";
  static readonly STYLE = [
    "#chGlobal{position:fixed;inset:0;z-index:4000;display:flex;align-items:center;justify-content:center;background:rgba(4,8,16,.72);font-family:var(--sg-font, \"Nanum Gothic\", sans-serif)}",
    "#chGlobal[hidden]{display:none}",
    "#chGlobal .chg-box{width:min(940px,94vw);max-height:88vh;display:flex;flex-direction:column;background:rgba(14,20,32,.96);border:1px solid rgba(255,255,255,.14);border-radius:16px;color:#fff;box-shadow:0 12px 40px rgba(0,0,0,.5)}",
    "#chGlobal .chg-head{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.1)}",
    "#chGlobal .chg-head b{flex:1;font-size:18px}",
    "#chGlobal .chg-close{border:0;border-radius:10px;padding:8px 14px;background:#c0392b;color:#fff;font:inherit;font-weight:700;cursor:pointer}",
    "#chGlobal .chg-body{overflow:auto;padding:12px 16px 16px}",
    "#chGlobal .asd-table{width:100%;border-collapse:collapse;font-size:14px}",
    "#chGlobal .asd-table th,#chGlobal .asd-table td{padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.08);text-align:center;vertical-align:middle}",
    "#chGlobal .asd-table th{position:sticky;top:-12px;background:rgba(14,20,32,.98);color:#ffd9a8}",
    "#chGlobal .asd-table td:first-child{text-align:left;white-space:nowrap}",
    "#chGlobal .asd-sec{margin:4px 0 10px;color:rgba(255,255,255,.75);font-size:13px;line-height:1.5}",
    "#chGlobal .ch-acc-cost{color:rgba(255,255,255,.55)}"
  ].join("\n");
  private readonly root: HTMLElement;
  private readonly body: HTMLElement;

  constructor(private readonly database: () => FirebaseDatabase | null) {
    ChessGlobalBoardDialog.addStyle();
    this.root = document.createElement("div");
    this.root.id = "chGlobal";
    this.root.hidden = true;
    const box = document.createElement("div");
    box.className = "chg-box";
    const head = document.createElement("div");
    head.className = "chg-head";
    const title = document.createElement("b");
    title.textContent = "🌐 전체 기물 통계";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "chg-close";
    close.textContent = "닫기";
    close.addEventListener("click", () => this.close());
    head.append(title, close);
    this.body = document.createElement("div");
    this.body.className = "chg-body";
    box.append(head, this.body);
    this.root.append(box);
    this.root.addEventListener("click", (e) => { if (e.target === this.root) this.close(); });
    document.body.append(this.root);
  }

  static addStyle(): void {
    if (document.getElementById(ChessGlobalBoardDialog.STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = ChessGlobalBoardDialog.STYLE_ID;
    style.textContent = ChessGlobalBoardDialog.STYLE;
    document.head.append(style);
  }

  bind(button: HTMLElement): void {
    button.addEventListener("click", () => this.open());
  }

  open(): void {
    this.root.hidden = false;
    const database = this.database();
    if (!database) {
      this.body.innerHTML = '<div class="asd-sec">서버에 연결하지 못했어요.</div>';
      return;
    }
    this.body.innerHTML = '<div class="asd-sec">불러오는 중…</div>';
    database.ref(ChessBoardRow.ROOT).once("value").then((snapshot) => {
      this.body.innerHTML = new ChessGlobalBoard(snapshot.val()).html();
    }).catch(() => {
      this.body.innerHTML = '<div class="asd-sec">기록을 불러오지 못했어요.</div>';
    });
  }

  close(): void {
    this.root.hidden = true;
  }
}

class ChessMatchRecorder {
  private key = "";
  private game: ChessGame | null = null;
  private myId = "";
  private random = false;
  private done = false;

  constructor(private readonly account: ChessAccount) {}

  begin(key: string, game: ChessGame, myId: string, random: boolean): void {
    this.key = key;
    this.game = game;
    this.myId = myId;
    this.random = random;
    this.done = false;
  }

  placed(): void {
    const game = this.game;
    if (!game || this.done) return;
    if (game.over) {
      this.finish();
      return;
    }
    this.account.stash(ChessReportBuilder.placed(this.key, game, this.myId, this.random));
  }

  finish(): void {
    const game = this.game;
    if (!game || this.done || !game.over) return;
    this.done = true;
    this.account.record(ChessReportBuilder.placed(this.key, game, this.myId, this.random));
  }

  leave(): void {
    const report = this.current();
    this.game = null;
    if (!report) return;
    this.done = true;
    this.account.record(report);
  }

  keep(): void {
    const report = this.current();
    if (report) this.account.stash(report);
  }

  current(): ChessAccountReport | null {
    const game = this.game;
    if (!game || this.done) return null;
    const me = game.player(this.myId);
    return me.alive ? ChessReportBuilder.left(this.key, game, this.myId, this.random) : ChessReportBuilder.placed(this.key, game, this.myId, this.random);
  }
}
