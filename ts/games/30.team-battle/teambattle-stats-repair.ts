/* =====================================================================
   30번 팀 배틀 계정 통계 정상화(2026-10-29 선생님 요청, 2026-11-02 반 별 통계 버튼으로 다시 붙임) — 교사 제어판(admin.html) 전용

   왜: 경기가 끝난 뒤 학생 기기가 자기 계정에 결과를 쓰기 전에 화면이 닫히면(← 목록으로·탭 닫기·태블릿 끄기)
       같은 판인데 몇 명만 기록되고 몇 명은 빠졌다. 게임 쪽은 ts/common/account-match-kit.ts 의 stash 로 고쳤고,
       이미 빠진 판은 다른 학생의 최근 20매치(users/<uid>/recent/teambattle)에 남은 그 판의 결과표로 되살린다.

   하는 일:
     1. users 전체를 한 번 읽어 모든 학생의 최근 매치를 경기 열쇠(id)로 묶는다.
     2. 그 판 결과표의 사람 줄마다 닉네임(계정 이름에서 학번을 떼고 4자, 게임과 같은 규칙)으로 학생을 찾는다.
        같은 닉네임이 여럿이면 그 판을 가진 학생들의 반과 같은 사람을 고르고, 그래도 여럿이면 건너뛴다(목록에 보임).
     3. 그 판이 최근 매치에도 통계 열쇠(ids)에도 없는 학생에게 게임과 같은 계산(AccountStatsMath·AccountMvpJudge)으로 더한다.
        누적 통계는 게임 규칙대로 AI 가 없던 판만, 최근 매치는 더 오래된 칸이 있을 때만 그 자리에 넣는다.
        다른 기기에서 "나감"으로 보인 학생은 게임 규칙(나가면 패배)대로 패배로 넣는다(선생님이 끌 수 있음).
     4. 반 별 통계(classStats)도 새 누적값으로 맞추고, 같은 판의 미리 적기(pending)가 남았으면 지운다.
   쓰기는 선생님 계정만 할 수 있다(데이터베이스규칙.json 의 stats·recent·pending 의 teambattle 교사 예외 — 콘솔 게시 필요).
   미리 보기 → 적용 순서이고, 적용 직전에 다시 읽어 그 사이 학생이 한 판을 더 해도 덮어쓰지 않는다.
   ===================================================================== */

interface TeamBattleRepairUserRaw {
  profile?: { name?: unknown; cls?: unknown };
  stats?: { teambattle?: unknown };
  recent?: { teambattle?: unknown };
  matches?: { teambattle?: unknown };
  pending?: { teambattle?: { id?: unknown } };
}

interface TeamBattleRepairHolder {
  uid: string;
  raw: StoredRecentMatch;
  entry: RecentMatchEntry;
}

interface TeamBattleRepairAddition {
  key: string;
  at: number;
  index: number;
  win: boolean;
  mvp: boolean;
  left: boolean;
  countsStats: boolean;
  intoRecent: boolean;
  pendingSame: boolean;
}

interface TeamBattleRepairSkip {
  name: string;
  key: string;
  reason: string;
}

interface TeamBattleRepairIo {
  read(path: string): Promise<unknown>;
  patch(values: Record<string, unknown>): Promise<void>;
}

interface TeamBattleArchiveIo extends TeamBattleRepairIo {
  keys(path: string): Promise<string[]>;
  query(path: string, params: string): Promise<unknown>;
  dropReplay?(key: string): Promise<void>;
}

/* 누적 통계에서 한 판을 되돌려 뺀다(AccountStatsMath.apply 의 거꾸로). 평균은 한 자리 반올림이라 아주 조금 어긋날 수 있다 */
class TeamBattleStatsReverter {
  static remove(raw: unknown, entry: RecentMatchEntry, key: string): { node: AccountStatsNode; charId: string } {
    const before = AccountStatsMath.normalize(raw);
    const me = entry.players[entry.myIndex];
    const blue = me.team === 0;
    const win = entry.win;
    const mvp = !me.left && new AccountMvpJudge((line) => TeamBattleScore.of(line)).isMvp(entry.players, entry.myIndex, RecentWinner.teamOf(entry));
    const down = (value: number, flag: boolean) => Math.max(0, value - (flag ? 1 : 0));
    const node: AccountStatsNode = {
      g: down(before.g, true), w: down(before.w, win), l: down(before.l, !win),
      bg: down(before.bg, blue), bw: down(before.bw, blue && win), rg: down(before.rg, !blue), rw: down(before.rw, !blue && win),
      m: down(before.m, mvp), ids: Object.assign({}, before.ids || {}), c: Object.assign({}, before.c || {})
    };
    delete node.ids![key];
    const reduced = TeamBattleStatsReverter.removeChar(node.c![me.char] || AccountStatsMath.emptyChar(), me, win, blue, mvp);
    if (reduced.n > 0) node.c![me.char] = reduced;
    else delete node.c![me.char];
    return { node, charId: me.char };
  }

  private static unaverage(average: number, samplesNow: number, value: number): number {
    return samplesNow <= 1 ? 0 : Math.max(0, AccountNumbers.oneDecimal((average * samplesNow - value) / (samplesNow - 1)));
  }

  private static removeChar(before: AccountCharNode, line: AccountPlayerLine, win: boolean, blue: boolean, mvp: boolean): AccountCharNode {
    const un = TeamBattleStatsReverter.unaverage;
    const down = (value: number, flag: boolean) => Math.max(0, value - (flag ? 1 : 0));
    const skillKnown = line.skillDmg != null;
    const dealt = Math.max(0, Number(line.dmg) || 0);
    const takenKnown = line.taken != null && (before.tkn || 0) > 0;
    const node: AccountCharNode = {
      n: down(before.n, true), w: down(before.w, win), bg: down(before.bg, blue), bw: down(before.bw, blue && win),
      rg: down(before.rg, !blue), rw: down(before.rw, !blue && win), m: down(before.m, mvp),
      kn: down(before.kn, true),
      k: un(before.k, before.kn, AccountNumbers.count(line.kills)),
      d: un(before.d, before.kn, AccountNumbers.count(line.deaths)),
      a: un(before.a, before.kn, AccountNumbers.count(line.assists)),
      dmg: un(before.dmg, before.n, dealt),
      hl: un(before.hl, before.n, Math.max(0, Number(line.heal) || 0)),
      bl: un(before.bl, before.n, Math.max(0, Number(line.blocked) || 0)),
      st: un(before.st, before.n, Math.max(0, Number(line.stun) || 0)),
      sl: un(before.sl, before.n, Math.max(0, Number(line.slow) || 0)),
      scn: down(before.scn, true),
      sc: un(before.sc, before.scn, TeamBattleScore.of(line)),
      skn: down(before.skn, skillKnown),
      sk: skillKnown ? un(before.sk, before.skn, Math.max(0, Number(line.skillDmg) || 0)) : before.sk,
      skb: skillKnown ? un(before.skb, before.skn, dealt) : before.skb,
      swn: down(before.swn, before.swn > 0),
      sw: before.swn > 0 ? un(before.sw, before.swn, Math.max(0, Number(line.slowWeight) || 0)) : before.sw
    };
    const takenLeft = down(before.tkn || 0, takenKnown);
    if (takenLeft > 0) {
      node.tkn = takenLeft;
      node.tk = takenKnown ? un(before.tk || 0, before.tkn || 0, Math.max(0, Number(line.taken) || 0)) : before.tk || 0;
    }
    return node;
  }
}

interface TeamBattleBackoutPlan {
  node: AccountStatsNode;
  before: AccountStatsNode;
  removed: number;
  keysKnown: number;
  warnings: string[];
}

/* 한 학생의 누적 통계에서 최근 매치 칸에 남은 판들의 몫을 한 번 뺀다(2026-11-09 선생님 요청: 56판이 나온 조민성 학생 — 최근 20판이 한 번 더 더해진 것으로 보고 바로잡음).
   판 열쇠(ids)와 최근 매치 칸은 그대로 둔다(그 판들은 한 번은 센 것이 맞으므로 열쇠가 남아야 다시 세지 않는다). 새 집계 규칙에 들지 않는 판(AI 포함 등)은 애초에 안 세어서 빼지 않는다.
   가장 나중 판부터 거꾸로 빼서 이동 평균이 원래 순서의 거꾸로가 되게 한다. 평균은 한 자리 반올림 오차가 조금 남을 수 있다 */
class TeamBattleRecentBackout {
  constructor(private readonly statsRaw: unknown, private readonly entries: RecentMatchEntry[]) {}

  plan(): TeamBattleBackoutPlan {
    const before = AccountStatsMath.normalize(this.statsRaw);
    const counted = this.entries.filter((entry) => !!entry.id && TeamBattleStatsEligibility.counts(entry.players)).sort((a, b) => b.at - a.at);
    let node: AccountStatsNode = before;
    counted.forEach((entry) => { node = TeamBattleStatsReverter.remove(node, entry, entry.id).node; });
    node.ids = Object.assign({}, before.ids || {});
    const keysKnown = counted.filter((entry) => (before.ids || {})[entry.id] != null).length;
    return { node, before, removed: counted.length, keysKnown, warnings: this.warningsFor(before, counted.length, keysKnown) };
  }

  private warningsFor(before: AccountStatsNode, removed: number, keysKnown: number): string[] {
    const warnings: string[] = [];
    if (before.g < removed) warnings.push("판 수(" + before.g + ")가 빼려는 판 수(" + removed + ")보다 적어 0 아래로는 내려가지 않게 막습니다");
    const charSum = Object.keys(before.c || {}).reduce((sum, id) => sum + (before.c![id].n || 0), 0);
    if (charSum !== before.g) warnings.push("캐릭터별 판 수 합(" + charSum + ")이 판 수(" + before.g + ")와 다릅니다");
    if (before.w + before.l !== before.g) warnings.push("승 + 패(" + (before.w + before.l) + ")가 판 수(" + before.g + ")와 다릅니다");
    if (keysKnown < removed) warnings.push("빼려는 " + removed + "판 중 " + (removed - keysKnown) + "판은 통계 열쇠(ids)에 없어 이 계정에서 센 판이 맞는지 확인되지 않습니다");
    return warnings;
  }
}

class TeamBattleRepairNames {
  static readonly NICK_MAX = 4;
  static readonly ADMIN_UIDS = ["use16pcii5RbEATuPtWhRDArmoj2", "HFcjiyXAl1YWzm3AyrZmzo4uMdG3"];

  /* 게임 닉네임 규칙: AccountPolicy.personName(학번 떼기) → PlayerProfile 닉네임 정리(제어 문자 빼고 4자) */
  static nickOf(accountName: string): string {
    const stripped = accountName.replace(/^\d+[\s._-]*/, "").trim() || accountName;
    return stripped.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, TeamBattleRepairNames.NICK_MAX);
  }

  static nameOf(user: TeamBattleRepairUserRaw): string {
    return typeof user.profile?.name === "string" ? user.profile.name : "";
  }

  static classOf(user: TeamBattleRepairUserRaw): string {
    return ClassStatsSummary.classKey(user.profile?.cls);
  }
}

class TeamBattleRepairMatch {
  readonly holders: TeamBattleRepairHolder[] = [];

  constructor(readonly key: string) {}

  add(holder: TeamBattleRepairHolder): void {
    this.holders.push(holder);
  }

  get source(): TeamBattleRepairHolder {
    return this.holders.filter((holder) => !holder.entry.players[holder.entry.myIndex].left)[0] || this.holders[0];
  }

  get at(): number {
    return Math.min(...this.holders.map((holder) => holder.entry.at || 0));
  }

  /* 나가지 않은 학생들의 승패 → 다른 기록(보관소·이긴 학생의 목록 줄)에 남은 이긴 팀 → 점수판 순으로 정한다. 정할 수 없으면 -1.
     나간 학생의 점수판은 나간 순간의 점수라 마지막에만 쓴다 */
  winnerTeam(knownWinner: number = -1): number {
    const votes = [0, 0];
    this.holders.forEach((holder) => {
      const me = holder.entry.players[holder.entry.myIndex];
      if (me.left) return;
      votes[holder.entry.win ? me.team : 1 - me.team]++;
    });
    if (votes[0] !== votes[1]) return votes[0] > votes[1] ? 0 : 1;
    if (knownWinner === 0 || knownWinner === 1) return knownWinner;
    const score = this.source.entry.score;
    return score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1;
  }

  heldBy(uid: string): boolean {
    return this.holders.some((holder) => holder.uid === uid);
  }

  holderClasses(users: Record<string, TeamBattleRepairUserRaw>): string[] {
    return this.holders.map((holder) => TeamBattleRepairNames.classOf(users[holder.uid] || {}));
  }
}

class TeamBattleRepairFix {
  readonly additions: TeamBattleRepairAddition[] = [];
  private node: AccountStatsNode | null = null;
  private readonly slots: Record<string, unknown>;
  private readonly newSlots: Record<string, StoredRecentMatch> = {};
  private readonly newRows: Record<string, StoredMatchRow> = {};
  private readonly added: Record<string, boolean> = {};

  constructor(readonly uid: string, private readonly user: TeamBattleRepairUserRaw) {
    this.slots = Object.assign({}, AccountShape.slots(user.recent?.teambattle));
  }

  get name(): string {
    return TeamBattleRepairNames.nameOf(this.user) || this.uid;
  }

  get statsNode(): AccountStatsNode | null {
    return this.node;
  }

  has(key: string): boolean {
    const ids = AccountStatsMath.normalize(this.user.stats?.teambattle).ids || {};
    if (ids[key] != null || (this.node && this.node.ids && this.node.ids[key] != null) || this.added[key]) return true;
    if (AccountShape.slots(this.user.matches?.teambattle)[key] != null) return true;
    return Object.keys(this.slots).some((slot) => (this.slots[slot] as AccountRecentHead | null)?.id === key);
  }

  /* 판 열쇠 장부(ids)는 최근 AccountKeyLedger.KEEP 개만 남아서, 장부가 찼는데 이 판이 가장 오래된 열쇠보다 오래됐으면 예전에 세고 밀려난 판일 수 있어 넣지 않는다 */
  agedOut(at: number): boolean {
    const ids = (this.node && this.node.ids) || AccountStatsMath.normalize(this.user.stats?.teambattle).ids || {};
    const times = Object.keys(ids).map((key) => Number(ids[key]) || 0);
    return times.length >= AccountKeyLedger.KEEP && at <= Math.min(...times);
  }

  /* 경기 보관소의 한 판에서 이 학생 줄을 채운다: 누적 통계(집계 규칙에 드는 판만)와 최근 매치 목록 줄. 옛 최근 20매치 칸에는 넣지 않는다 */
  addArchived(match: TeamBattleArchivedMatch, index: number): void {
    const line = match.players[index];
    const win = !line.left && line.team === match.winner;
    const mvp = !line.left && new AccountMvpJudge((player) => TeamBattleScore.of(player)).isMvp(match.players, index, match.winner);
    const countsStats = TeamBattleStatsEligibility.counts(match.players);
    if (countsStats) {
      const change = AccountStatsMath.apply(this.node || this.user.stats?.teambattle, line, { key: match.id, win, side: line.team, mvp, at: match.at });
      if (change) this.node = change.node;
    }
    this.added[match.id] = true;
    this.newRows[match.id] = TeamBattleArchive.rowOf(match.players, index, win, match.at);
    const pendingId = this.user.pending?.teambattle?.id;
    this.additions.push({ key: match.id, at: match.at, index, win, mvp, left: line.left, countsStats, intoRecent: false, pendingSame: pendingId === match.id });
  }

  /* 최근 20칸이 다 찼는데 이 판이 그보다 오래됐으면 예전에 이미 세고 밀려난 판일 수 있어 넣지 않는다(두 번 세지 않게) */
  fitsRecent(at: number): boolean {
    return this.slotFor(at) !== null;
  }

  add(match: TeamBattleRepairMatch, index: number, winnerTeam: number): void {
    const source = match.source;
    const line = source.entry.players[index];
    const left = line.left;
    const win = !left && line.team === winnerTeam;
    const mvp = !left && new AccountMvpJudge((player) => TeamBattleScore.of(player)).isMvp(source.entry.players, index, winnerTeam);
    const countsStats = TeamBattleStatsEligibility.counts(source.entry.players);
    const at = match.at;
    if (countsStats) {
      const change = AccountStatsMath.apply(this.node || this.user.stats?.teambattle, line, { key: match.key, win, side: line.team, mvp, at });
      if (change) this.node = change.node;
    }
    this.added[match.key] = true;
    const raw: StoredRecentMatch = Object.assign(JSON.parse(JSON.stringify(source.raw)) as StoredRecentMatch, { me: index, r: win ? 1 : 0, at });
    const slot = this.slotFor(at);
    if (slot !== null) {
      this.slots[slot] = raw;
      this.newSlots[slot] = raw;
    }
    const pendingId = this.user.pending?.teambattle?.id;
    this.additions.push({ key: match.key, at, index, win, mvp, left, countsStats, intoRecent: slot !== null, pendingSame: pendingId === match.key });
  }

  /* 새 집계 규칙(AI 포함 6명 + 양 팀 사람 2명 이상) 이전에 AI 판이라 빠졌던, 이 학생 최근 매치의 판들을 누적 통계에 센다 */
  catchUpOwnRecent(): void {
    const slots = AccountShape.slots(this.user.recent?.teambattle);
    Object.keys(slots)
      .map((slot) => TeamBattleCodec.decode(slots[slot]))
      .filter((entry): entry is RecentMatchEntry => !!entry && !!entry.id)
      .sort((a, b) => a.at - b.at)
      .forEach((entry) => {
        const ids = (this.node && this.node.ids) || AccountStatsMath.normalize(this.user.stats?.teambattle).ids || {};
        if (!entry.withAi || ids[entry.id] != null || !TeamBattleStatsEligibility.counts(entry.players)) return;
        const line = entry.players[entry.myIndex];
        const mvp = !line.left && new AccountMvpJudge((player) => TeamBattleScore.of(player)).isMvp(entry.players, entry.myIndex, RecentWinner.teamOf(entry));
        const win = !line.left && entry.win;
        const change = AccountStatsMath.apply(this.node || this.user.stats?.teambattle, line, { key: entry.id, win, side: line.team, mvp, at: entry.at });
        if (!change) return;
        this.node = change.node;
        this.additions.push({ key: entry.id, at: entry.at, index: entry.myIndex, win, mvp, left: line.left, countsStats: true, intoRecent: false, pendingSame: false });
      });
  }

  patch(): Record<string, unknown> {
    const values: Record<string, unknown> = {};
    const root = "users/" + this.uid + "/";
    if (this.node) {
      values[root + "stats/teambattle"] = this.node;
      if (TeamBattleRepairNames.ADMIN_UIDS.indexOf(this.uid) < 0) {
        const classKey = TeamBattleRepairNames.classOf(this.user);
        values["classStats/" + classKey + "/" + this.uid] = ClassStatsSummary.build(this.name, this.node);
        if (classKey !== ClassStatsSummary.NONE) values["classStats/" + ClassStatsSummary.NONE + "/" + this.uid] = null;
      }
    }
    Object.keys(this.newSlots).forEach((slot) => { values[root + "recent/teambattle/" + slot] = this.newSlots[slot]; });
    Object.keys(this.newRows).forEach((key) => { values[TeamBattleArchive.listAddress(this.uid, key)] = this.newRows[key]; });
    if (this.additions.some((addition) => addition.pendingSame)) values[root + "pending/teambattle"] = null;
    return values;
  }

  /* 빈 칸이 있으면 그 칸, 없으면 이 판보다 오래된 판 중 가장 오래된 칸. 모두 더 새로우면 최근 매치에는 넣지 않는다 */
  private slotFor(at: number): string | null {
    let oldest: string | null = null;
    let oldestAt = Infinity;
    for (let slot = 0; slot < RecentMatchRing.SLOTS; slot++) {
      const entry = this.slots[String(slot)] as AccountRecentHead | undefined;
      if (!entry) return String(slot);
      const entryAt = typeof entry.at === "number" ? entry.at : 0;
      if (entryAt < oldestAt) {
        oldestAt = entryAt;
        oldest = String(slot);
      }
    }
    return oldestAt < at ? oldest : null;
  }
}

class TeamBattleRepairPlan {
  readonly matches: TeamBattleRepairMatch[] = [];
  readonly fixes: TeamBattleRepairFix[] = [];
  readonly skips: TeamBattleRepairSkip[] = [];
  agedOutLines = 0;
  archiveMatches = 0;

  get partialMatches(): number {
    const keys = new Set<string>();
    this.fixes.forEach((fix) => fix.additions.forEach((addition) => keys.add(addition.key)));
    this.skips.forEach((skip) => keys.add(skip.key));
    return keys.size;
  }

  get addedLines(): TeamBattleRepairAddition[] {
    return ([] as TeamBattleRepairAddition[]).concat(...this.fixes.map((fix) => fix.additions));
  }

  patch(): Record<string, unknown> {
    return Object.assign({}, ...this.fixes.map((fix) => fix.patch()));
  }
}

/* 최근 20매치 밖에 남은 이긴 팀(2026-12-21, "이긴 팀을 알 수 없음"으로 멈추던 문제): 경기 보관소의 이긴 팀(w)과,
   이긴 학생의 최근 매치 목록 줄(r:1 — 나간 학생은 늘 0 이라 1 이면 그 학생 팀이 이긴 것이 확실하다)을 본다 */
class TeamBattleWinnerBook {
  private readonly archived: Record<string, number> = {};

  constructor(private readonly users: Record<string, TeamBattleRepairUserRaw>, archive: TeamBattleArchivedMatch[]) {
    archive.forEach((match) => { this.archived[match.id] = match.winner; });
  }

  winnerOf(match: TeamBattleRepairMatch): number {
    const stored = this.archived[match.key];
    if (stored === 0 || stored === 1) return stored;
    const players = match.source.entry.players;
    for (const uid of Object.keys(this.users)) {
      const row = TeamBattleArchive.decodeRow(match.key, AccountShape.slots(this.users[uid]?.matches?.teambattle)[match.key]);
      const line = row && row.r === 1 ? players[row.i] : undefined;
      if (line && !line.ai && line.char === row!.c) return line.team;
    }
    return -1;
  }
}

class TeamBattleRepairPlanner {
  constructor(private readonly includeLeft: boolean) {}

  plan(users: Record<string, TeamBattleRepairUserRaw>, archive: TeamBattleArchivedMatch[] = []): TeamBattleRepairPlan {
    const plan = new TeamBattleRepairPlan();
    const byKey = this.collect(users);
    const byNick = this.nickIndex(users);
    const fixes: Record<string, TeamBattleRepairFix> = {};
    const winners = new TeamBattleWinnerBook(users, archive);
    plan.matches.push(...Object.keys(byKey).map((key) => byKey[key]).sort((a, b) => a.at - b.at));
    plan.matches.forEach((match) => {
      const winnerTeam = match.winnerTeam(winners.winnerOf(match));
      match.source.entry.players.forEach((line, index) => {
        if (line.ai || match.holders.some((holder) => holder.entry.myIndex === index)) return;
        const uid = this.findUid(line.name, match, byNick, users);
        const skip = (reason: string) => plan.skips.push({ name: line.name, key: match.key, reason });
        if (!uid.length) return skip("계정을 찾지 못함(로그인하지 않았거나 닉네임이 다름)");
        if (uid.length > 1) return skip("같은 닉네임 학생이 " + uid.length + "명이라 누구인지 정할 수 없음");
        if (match.heldBy(uid[0])) return;
        if (line.left && !this.includeLeft) return skip("중간에 나감(패배로 넣지 않기로 함)");
        const fix = fixes[uid[0]] = fixes[uid[0]] || new TeamBattleRepairFix(uid[0], users[uid[0]]);
        if (fix.has(match.key)) return;
        if (!fix.fitsRecent(match.at)) { plan.agedOutLines++; return; }
        if (winnerTeam < 0 && !line.left) return skip(RecentBlockList.whenText(match.at) + " 판: 끝까지 한 학생의 기록이 하나도 없어 이긴 팀을 알 수 없음(채울 수 없음)");
        fix.add(match, index, winnerTeam);
      });
    });
    this.fillFromArchive(plan, archive, users, fixes);
    Object.keys(users).forEach((uid) => {
      const fix = fixes[uid] = fixes[uid] || new TeamBattleRepairFix(uid, users[uid] || {});
      fix.catchUpOwnRecent();
    });
    plan.fixes.push(...Object.keys(fixes).map((uid) => fixes[uid]).filter((fix) => fix.additions.length > 0));
    return plan;
  }

  /* 경기 보관소 줄에는 선수마다 uid 가 있어 닉네임으로 찾지 않고 바로 그 학생에게 채운다(uid 가 빈 옛 줄은 위의 최근 20매치 방식이 맡는다) */
  private fillFromArchive(plan: TeamBattleRepairPlan, archive: TeamBattleArchivedMatch[], users: Record<string, TeamBattleRepairUserRaw>, fixes: Record<string, TeamBattleRepairFix>): void {
    archive.slice().sort((a, b) => a.at - b.at).forEach((match) => {
      if (match.winner !== 0 && match.winner !== 1) return;
      match.players.forEach((line, index) => {
        if (line.ai || !line.uid || !users[line.uid]) return;
        const fix = fixes[line.uid] = fixes[line.uid] || new TeamBattleRepairFix(line.uid, users[line.uid]);
        if (fix.has(match.id)) return;
        if (fix.agedOut(match.at)) { plan.agedOutLines++; return; }
        fix.addArchived(match, index);
      });
      plan.archiveMatches++;
    });
  }

  private collect(users: Record<string, TeamBattleRepairUserRaw>): Record<string, TeamBattleRepairMatch> {
    const byKey: Record<string, TeamBattleRepairMatch> = {};
    Object.keys(users).forEach((uid) => {
      const slots = AccountShape.slots(users[uid]?.recent?.teambattle);
      Object.keys(slots).forEach((slot) => {
        const entry = TeamBattleCodec.decode(slots[slot]);
        if (!entry || !entry.id) return;
        const match = byKey[entry.id] = byKey[entry.id] || new TeamBattleRepairMatch(entry.id);
        match.add({ uid, raw: slots[slot] as StoredRecentMatch, entry });
      });
    });
    return byKey;
  }

  private nickIndex(users: Record<string, TeamBattleRepairUserRaw>): Record<string, string[]> {
    const index: Record<string, string[]> = {};
    Object.keys(users).forEach((uid) => {
      const name = TeamBattleRepairNames.nameOf(users[uid] || {});
      if (!name) return;
      const nick = TeamBattleRepairNames.nickOf(name);
      (index[nick] = index[nick] || []).push(uid);
    });
    return index;
  }

  /* 같은 닉네임이 여럿이면 이미 그 판을 가진 학생은 빼고, 그 판 학생들의 반과 같은 사람만 남긴다 */
  private findUid(name: string, match: TeamBattleRepairMatch, byNick: Record<string, string[]>, users: Record<string, TeamBattleRepairUserRaw>): string[] {
    const candidates = byNick[String(name || "").trim()] || [];
    if (candidates.length <= 1) return candidates;
    const notHolding = candidates.filter((uid) => !match.heldBy(uid));
    if (notHolding.length <= 1) return notHolding.length ? notHolding : candidates.slice(0, 1);
    const classes = match.holderClasses(users);
    const sameClass = notHolding.filter((uid) => classes.indexOf(TeamBattleRepairNames.classOf(users[uid] || {})) >= 0);
    return sameClass.length ? sameClass : notHolding;
  }
}

interface TeamBattleArchiveUpkeep {
  matches: TeamBattleArchivedMatch[];
  moved: number;
  pruned: number;
}

/* 교사 🔄 새로고침이 경기 보관소(2026-12-11, 노트 5-2b)를 돌보는 일:
   1. 학생이 최근 매치 창을 아직 안 열어 옛 최근 20매치 칸에만 남은 판을 보관소·목록 줄로 한꺼번에 옮긴다(같은 판을 가진 학생들의 uid 를 모두 채워서).
   2. 보관소가 KEEP 경기를 넘으면 오래된 것부터 지운다(넘친 만큼만 at 순으로 읽음). 다시보기 녹화가 있던 판(rp:1)은 Storage 파일도 지운다(2026-12-12).
   3. 빠진 판 채우기에 쓸 최근 REPAIR_WINDOW 경기를 읽는다. 장부(ids)가 20개만 남아 그보다 오래된 판은 어차피 채울 수 없다.
   교사 쓰기는 규칙상 이미 있는 판도 덮을 수 있으므로 보관소에 있는 열쇠는 절대 다시 쓰지 않는다. 규칙(.indexOn at)이 게시되기 전이면 2·3 은 조용히 건너뛴다. */
class TeamBattleArchiveKeeper {
  static readonly REPAIR_WINDOW = 1000;

  constructor(private readonly io: TeamBattleArchiveIo) {}

  async upkeep(users: Record<string, TeamBattleRepairUserRaw>): Promise<TeamBattleArchiveUpkeep> {
    const keys = await this.io.keys(TeamBattleArchive.ROOT).catch(() => null);
    if (!keys) return { matches: [], moved: 0, pruned: 0 };
    const moves = TeamBattleArchiveKeeper.legacyMoves(users, keys);
    if (Object.keys(moves.values).length) await this.io.patch(moves.values);
    const pruned = await this.prune(keys.length + moves.archived);
    return { matches: await this.recent(), moved: moves.archived, pruned };
  }

  static legacyMoves(users: Record<string, TeamBattleRepairUserRaw>, archiveKeys: string[]): { values: Record<string, unknown>; archived: number } {
    const values: Record<string, unknown> = {};
    const known: Record<string, boolean> = {};
    archiveKeys.forEach((key) => { known[key] = true; });
    const holders: Record<string, Array<{ uid: string; entry: RecentMatchEntry }>> = {};
    Object.keys(users).forEach((uid) => {
      const listed = AccountShape.slots(users[uid]?.matches?.teambattle);
      TeamBattleRing.entries(users[uid]?.recent?.teambattle).forEach((entry) => {
        if (!entry.id || listed[entry.id] != null) return;
        values[TeamBattleArchive.listAddress(uid, entry.id)] = TeamBattleArchive.rowOf(entry.players, entry.myIndex, entry.win, entry.at);
        (holders[entry.id] = holders[entry.id] || []).push({ uid, entry });
      });
    });
    let archived = 0;
    Object.keys(holders).forEach((key) => {
      if (known[key]) return;
      const group = holders[key];
      const first = group.filter((holder) => !holder.entry.players[holder.entry.myIndex].left)[0] || group[0];
      const stored = TeamBattleArchive.fromLegacy(first.entry, first.uid);
      group.forEach((holder) => {
        const line = stored.p[holder.entry.myIndex];
        if (holder.entry.players.length === stored.p.length && line && !line[0]) line[0] = holder.uid;
      });
      values[TeamBattleArchive.pathOf(key)] = stored;
      archived++;
    });
    return { values, archived };
  }

  private async prune(count: number): Promise<number> {
    const over = count - TeamBattleArchive.KEEP;
    if (over <= 0) return 0;
    const oldest = AccountShape.slots(await this.io.query(TeamBattleArchive.ROOT, 'orderBy="at"&limitToFirst=' + over).catch(() => null));
    const values: Record<string, unknown> = {};
    Object.keys(oldest).forEach((key) => { values[TeamBattleArchive.pathOf(key)] = null; });
    if (Object.keys(values).length) await this.io.patch(values);
    await this.dropReplays(oldest);
    return Object.keys(values).length;
  }

  private async dropReplays(oldest: Record<string, unknown>): Promise<void> {
    const drop = this.io.dropReplay;
    if (!drop) return;
    const keys = Object.keys(oldest).filter((key) => (oldest[key] as { rp?: number } | null)?.rp === 1);
    await Promise.all(keys.map((key) => drop.call(this.io, key).catch(() => undefined)));
  }

  private async recent(): Promise<TeamBattleArchivedMatch[]> {
    const raw = AccountShape.slots(await this.io.query(TeamBattleArchive.ROOT, 'orderBy="at"&limitToLast=' + TeamBattleArchiveKeeper.REPAIR_WINDOW).catch(() => null));
    return Object.keys(raw).map((key) => TeamBattleArchive.decode(raw[key], key)).filter((match): match is TeamBattleArchivedMatch => !!match);
  }
}

/* 2026-11-02 선생님 요청으로 반 별 통계의 새로고침 옆 버튼 하나로 다시 붙였다: 누르면 빠진 판을 찾아 표로 보이고, 확인 창에서 '확인'을 누를 때만 채운다.
   중간에 나간 학생은 게임 규칙대로 패배로 넣는다 */
class TeamBattleRepairPanel {
  private busy = false;

  constructor(private readonly io: TeamBattleRepairIo, private readonly ids: { run: string; msg: string; box: string }, private readonly onApplied: () => void) {}

  bind(): void {
    this.el(this.ids.run).addEventListener("click", () => { void this.run(); });
  }

  private el<T extends HTMLElement>(id: string): T {
    return document.getElementById(id) as T;
  }

  private say(text: string): void {
    this.el(this.ids.msg).textContent = text;
  }

  private async load(): Promise<TeamBattleRepairPlan> {
    const users = (await this.io.read("users")) as Record<string, TeamBattleRepairUserRaw> | null;
    return new TeamBattleRepairPlanner(true).plan(users || {});
  }

  private async run(): Promise<void> {
    if (this.busy) return;
    const button = this.el<HTMLButtonElement>(this.ids.run);
    this.busy = true;
    button.disabled = true;
    this.say("학생 기록을 읽어 빠진 판을 찾는 중…");
    try {
      const plan = await this.load();
      this.render(plan);
      if (!plan.fixes.length) { this.say("빠진 기록이 없습니다."); return; }
      if (!confirm("학생 " + plan.fixes.length + "명의 30번 통계에 빠진 판 " + plan.addedLines.length + "개를 채워 넣을까요?\n(아래 표에 학생과 판이 나와 있습니다)")) {
        this.say("채우지 않았습니다. 아래 표는 미리 보기입니다.");
        return;
      }
      this.say("다시 읽고 채우는 중…");
      const fresh = await this.load();
      const values = fresh.patch();
      if (Object.keys(values).length) await this.io.patch(values);
      this.render(fresh);
      this.say("채웠습니다: 학생 " + fresh.fixes.length + "명, 판 " + fresh.addedLines.length + "개.");
      this.onApplied();
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      this.say("정상화하지 못했습니다(" + text + "). 데이터베이스규칙.json 을 Firebase 콘솔에 다시 게시했는지 확인해 주세요.");
    } finally {
      this.busy = false;
      button.disabled = false;
    }
  }

  private render(plan: TeamBattleRepairPlan): void {
    const added = plan.addedLines;
    const closed = added.filter((addition) => addition.pendingSame).length;
    const left = added.filter((addition) => addition.left).length;
    const summary = "최근 매치에 남은 판 " + plan.matches.length + "개 중 " + plan.partialMatches + "개에서 기록이 빠진 학생이 있습니다. " +
      "채울 학생 " + plan.fixes.length + "명 · 판 " + added.length + "개(누적 통계 " + added.filter((addition) => addition.countsStats).length + " · 최근 매치 " + added.filter((addition) => addition.intoRecent).length + ")" +
      (closed ? " · 그중 " + closed + "개는 판이 끝난 뒤 결과를 쓰기 전에 화면이 닫힌 흔적(미리 적기)이 남아 있음" : "") +
      (left ? " · 다른 기기에서 '나감'으로 보인 판 " + left + "개는 패배로 넣음" : "") +
      (plan.skips.length ? " · 건너뜀 " + plan.skips.length + "줄" : "") +
      (plan.agedOutLines ? " · 최근 20매치보다 오래된 " + plan.agedOutLines + "줄은 이미 센 판으로 보고 문제 없음 처리" : "");
    if (!plan.fixes.length && !plan.skips.length) {
      this.el(this.ids.box).innerHTML = "";
      return;
    }
    const rows = plan.fixes.map((fix) => {
      const list = fix.additions.map((addition) => RecentBlockList.whenText(addition.at) + " " + (addition.win ? "승" : "패") + (addition.mvp ? "·MVP" : "") + (addition.left ? "(나감)" : "") + (addition.countsStats ? "" : "(AI 판)")).join(", ");
      return "<tr><td>" + AccountHtml.esc(fix.name) + "</td><td>" + fix.additions.length + "</td><td>" + AccountHtml.esc(list) + "</td></tr>";
    });
    const skipRows = plan.skips.map((skip) => "<tr><td>" + AccountHtml.esc(skip.name) + "</td><td>-</td><td>" + AccountHtml.esc(skip.reason) + "</td></tr>");
    this.el(this.ids.box).innerHTML = "<p>" + AccountHtml.esc(summary) + "</p>" +
      (rows.length || skipRows.length ? "<table><thead><tr><th>학생</th><th>판</th><th>채울 판 / 건너뛴 까닭</th></tr></thead><tbody>" + rows.join("") + skipRows.join("") + "</tbody></table>" : "");
  }
}
