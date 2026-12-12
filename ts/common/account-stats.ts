/* =====================================================================
   30번 팀 배틀 계정별 통계 · 최근 매치 (공용 뼈대 ts/common/account-match-kit.ts 를 이어 받은 30번 전용 부분)

   저장 위치(Realtime Database, 규칙은 데이터베이스규칙.json 의 users·classStats):
     users/<uid>/stats/teambattle   { g, w, l, bg, bw, rg, rw, m, ids/<matchKey>, c/<캐릭터> }
       g 유효한 판 수 · w 승 · l 패 · bg/bw 블루 판·승 · rg/rw 레드 판·승 · m MVP 수
       c/<캐릭터> = { n 판, w 승, bg, bw, rg, rw, m MVP 횟수, kn 킬·데스·어시스트 평균 분모,
                      k·d·a 평균 킬·데스·어시스트, dmg·hl·bl 평균 피해·회복·막은 피해, st·sl 평균 기절·둔화(초), swn·sw 둔화 점수(초 × 둔화율)를 센 판 수·평균(2026-11-24 추가, 화면은 sl 대신 이것을 보인다),
                      tkn·tk 평균 받은 피해의 판 수·평균(2026-12-02 추가 — 그 전 판은 없어서 n 과 따로 센다, 한 번도 안 쌓였으면 칸 자체를 쓰지 않는다),
                      scn·sc 평균 환산점수의 판 수·평균(2026-10-28 추가 — 그 전 판은 없어서 n 과 따로 센다),
                      skn·sk·skb 스킬 비율을 센 판 수·그 판들의 평균 스킬 피해·평균 전체 피해(2026-11-04 추가, 비율은 sk ÷ skb) }
       ids = 최근에 올린 경기 열쇠(같은 판을 두 번 올리지 않게, 최근 AccountKeyLedger.KEEP 개만)
     users/<uid>/recent/teambattle/<0~19>  최근 매치 20칸(값 배열, TeamBattleCodec) — 칸 이름 규칙으로도 20판을 넘지 못한다
     classStats/<학년-반|none>/<uid> { n 이름, g, w, m }  교사 화면 반별 승률 순위용 요약(교사만 읽음)

   집계 규칙(2026-10-26 선생님 결정)
     - 누적 통계: 대회모드이고 AI 가 한 명도 없던 경기, 또는 AI 포함 6명 경기에서 양 팀 모두 사람이 2명 이상인 경기(2026-11-09, TeamBattleStatsEligibility). 경기 절반 뒤에 나가면 패배, 절반 전에 나가면 기록 없음.
     - 최근 매치: 대회모드 경기면 AI 가 있어도 기록(절반 전에 나간 판은 없음).
     - MVP: 환산점수 최고점, 동점이면 모두 인정, 나간 사람과 처치·어시스트가 하나도 없는 사람은 후보에서 뺀다.
     - 승률·MVP율 같은 파생값은 저장하지 않고 화면에서 계산한다(TeamBattleRates).

   계산 클래스(TeamBattlePlan·AccountMvpJudge·TeamBattleCodec·TeamBattleRing·AccountStatsMath·AccountStatsTable·ClassStatsSummary)는
   화면도 통신도 모르는 순수 클래스라 30번 &test 가 직접 검사한다. 읽고 쓰는 것은 공용 AccountMatchStore 를 이어 받은
   AccountStatsStore 한 곳이며, TeamBattleProfile 이 30번만의 모양(게임 키·집계 대상·합산·값 배열)을 정한다.
   AccountDatabase 는 common/personal-records.js(로그인하면 common/account-login.js 가 불러옴)에 있다.
   ===================================================================== */

interface AccountPlayerLine {
  name: string;
  team: number;
  char: string;
  kills: number;
  deaths: number;
  assists: number;
  dmg: number;
  heal: number;
  blocked: number;
  stun: number;
  slow: number;
  slowWeight: number;
  skillDmg?: number;
  taken?: number;
  left: boolean;
  ai: boolean;
  /* 경기 보관소(TeamBattleArchive)에만 남는 값: 그 선수의 계정 uid(AI·비로그인은 빈 글자)와 반("1-5", 모르면 none) */
  uid?: string;
  cls?: string;
}

/* 교사가 대회모드 방에서 바꾼 반 이름(방 teamNames, "1반"~"5반" 또는 "기본") */
interface TeamBattleTeamNames {
  blue: string;
  red: string;
}

interface AccountMatchReport {
  matchId: string;
  mode: string;
  winnerTeam: number;
  myIndex: number;
  players: AccountPlayerLine[];
  score: number[];
  progress: number;
  iLeft: boolean;
  teamNames?: TeamBattleTeamNames | null;
  build?: number;
}

type StoredPlayerLine = Array<string | number>;

interface StoredRecentMatch extends AccountRecentHead {
  ai: number;
  me: number;
  s: number[];
  p: StoredPlayerLine[];
}

interface RecentMatchEntry extends AccountRecentHeadEntry {
  withAi: boolean;
  myIndex: number;
  score: number[];
  players: AccountPlayerLine[];
  teamNames?: TeamBattleTeamNames | null;
  replay?: boolean;
}

interface AccountCharNode {
  n: number; w: number; bg: number; bw: number; rg: number; rw: number; m: number;
  kn: number; k: number; d: number; a: number; dmg: number; hl: number; bl: number; st: number; sl: number;
  scn: number; sc: number; skn: number; sk: number; skb: number; swn: number; sw: number;
  tkn?: number; tk?: number;
}

interface AccountStatsNode {
  g: number; w: number; l: number; bg: number; bw: number; rg: number; rw: number; m: number;
  ids?: Record<string, number>;
  c?: Record<string, AccountCharNode>;
}

interface AccountMatchOutcome {
  key: string;
  win: boolean;
  side: number;
  mvp: boolean;
  at: number;
}

interface AccountStatsChange {
  node: AccountStatsNode;
  charId: string;
  addedKey: string;
  evictedKeys: string[];
}

interface ClassStatsRow {
  n: string;
  g: number;
  w: number;
  m: number;
}

interface AccountLegacyCharRow {
  picks: number; wins: number; draws: number; mvpCount: number; scPicks: number; mvpScore: number;
  kills: number; deaths: number; assist: number; kdPicks: number; asPicks: number; ccPicks: number;
  dmg: number; heal: number; block: number; stun: number; slow: number; skill: number; skillBase: number; swPicks: number; slowScore: number;
  tkPicks: number; taken: number;
}

class TeamBattleRates extends AccountRates {
  static mvpRate(node: AccountStatsNode | null): number | null {
    return node ? AccountRates.ratio(node.m, node.g) : null;
  }
}

/* MVP 는 한 명만 뽑는다(2026-12-02 선생님 결정, 공동 MVP 없음).
   조건: 끝까지 남았고 처치·어시스트가 있는 사람. 순서: 환산점수 → 승리한 팀 → 처치 → 입힌 피해 → 어시스트 → 이름 가나다순 */
class MvpRanking {
  static pick(players: AccountPlayerLine[], scoreOf: (line: AccountPlayerLine) => number, winnerTeam: number): number[] {
    let best = -1;
    players.forEach((line, index) => {
      if (line.left || line.kills + (line.assists || 0) <= 0) return;
      if (best < 0 || MvpRanking.beats(line, players[best], scoreOf, winnerTeam)) best = index;
    });
    return best < 0 ? [] : [best];
  }

  private static beats(a: AccountPlayerLine, b: AccountPlayerLine, scoreOf: (line: AccountPlayerLine) => number, winnerTeam: number): boolean {
    const steps: number[] = [
      scoreOf(a) - scoreOf(b),
      (a.team === winnerTeam ? 1 : 0) - (b.team === winnerTeam ? 1 : 0),
      a.kills - b.kills,
      Math.round(a.dmg) - Math.round(b.dmg),
      (a.assists || 0) - (b.assists || 0),
    ];
    for (const diff of steps) {
      if (diff !== 0) return diff > 0;
    }
    return a.name.localeCompare(b.name, "ko") < 0;
  }
}

class AccountMvpJudge {
  constructor(private readonly scoreOf: (line: AccountPlayerLine) => number) {}

  winners(players: AccountPlayerLine[], winnerTeam: number = -1): number[] {
    return MvpRanking.pick(players, this.scoreOf, winnerTeam);
  }

  isMvp(players: AccountPlayerLine[], index: number, winnerTeam: number = -1): boolean {
    return this.winners(players, winnerTeam).indexOf(index) >= 0;
  }
}

/* 누적 통계에 넣는 판인가(2026-11-09 선생님 결정): AI 가 없던 판, 또는 AI 를 포함해 모두 6명이고 양 팀 모두 사람이 2명 이상인 판 */
class TeamBattleStatsEligibility {
  static readonly FULL_ROOM = 6;
  static readonly MIN_HUMANS_PER_TEAM = 2;

  static counts(players: AccountPlayerLine[]): boolean {
    if (!players.some((line) => line.ai)) return true;
    if (players.length !== TeamBattleStatsEligibility.FULL_ROOM) return false;
    return [0, 1].every((team) => players.filter((line) => line.team === team && !line.ai).length >= TeamBattleStatsEligibility.MIN_HUMANS_PER_TEAM);
  }
}

class TeamBattlePlan implements AccountMatchPlanBase {
  static readonly CUP_MODE = "cup";
  static readonly FORFEIT_AT = AccountForfeit.AT;

  readonly recordsRecent: boolean;
  readonly countsStats: boolean;
  readonly win: boolean;
  readonly mvp: boolean;
  readonly withAi: boolean;

  constructor(report: AccountMatchReport, judge: AccountMvpJudge) {
    const me = report.players[report.myIndex];
    const leftEarly = AccountForfeit.leftEarly(report.iLeft, report.progress);
    this.withAi = report.players.some((line) => line.ai);
    this.recordsRecent = report.mode === TeamBattlePlan.CUP_MODE && !!me && !leftEarly && (report.winnerTeam === 0 || report.winnerTeam === 1 || report.iLeft);
    this.countsStats = this.recordsRecent && TeamBattleStatsEligibility.counts(report.players);
    this.win = !!me && !report.iLeft && me.team === report.winnerTeam;
    this.mvp = !!me && !report.iLeft && judge.isMvp(report.players, report.myIndex, report.winnerTeam);
  }
}

class TeamBattleCodec {
  static readonly VERSION = 1;
  static readonly NAME_MAX = 20;
  private static readonly FIELDS = 14;
  private static readonly SKILL_AT = 14;
  private static readonly TAKEN_AT = 15;

  static encode(report: AccountMatchReport, key: string, win: boolean): StoredRecentMatch {
    return Object.assign(AccountRecentHeadCodec.encode(TeamBattleCodec.VERSION, key, win), {
      ai: report.players.some((line) => line.ai) ? 1 : 0,
      me: report.myIndex,
      s: [AccountNumbers.count(report.score[0]), AccountNumbers.count(report.score[1])],
      p: report.players.map((line) => TeamBattleCodec.encodeLine(line))
    });
  }

  static encodeLine(line: AccountPlayerLine): StoredPlayerLine {
    const values: StoredPlayerLine = [
      String(line.name || "").slice(0, TeamBattleCodec.NAME_MAX), line.team === 1 ? 1 : 0, line.char,
      AccountNumbers.count(line.kills), AccountNumbers.count(line.deaths), AccountNumbers.count(line.assists),
      Math.max(0, AccountNumbers.whole(line.dmg)), Math.max(0, AccountNumbers.whole(line.heal)), Math.max(0, AccountNumbers.whole(line.blocked)),
      Math.max(0, AccountNumbers.oneDecimal(line.stun)), Math.max(0, AccountNumbers.oneDecimal(line.slow)),
      line.left ? 1 : 0, line.ai ? 1 : 0, Math.max(0, AccountNumbers.twoDecimals(line.slowWeight))
    ];
    if (line.skillDmg == null && line.taken == null) return values;
    values.push(Math.max(0, AccountNumbers.whole(line.skillDmg || 0)));
    if (line.taken != null) values.push(Math.max(0, AccountNumbers.whole(line.taken)));
    return values;
  }

  static decode(raw: unknown): RecentMatchEntry | null {
    const head = AccountRecentHeadCodec.decode(raw, TeamBattleCodec.VERSION);
    if (!head) return null;
    const stored = raw as StoredRecentMatch;
    const lines = AccountShape.list(stored.p).map((item) => TeamBattleCodec.decodeLine(item));
    if (!lines.length || lines.some((line) => !line)) return null;
    const players = lines as AccountPlayerLine[];
    const myIndex = AccountNumbers.count(stored.me);
    if (myIndex >= players.length) return null;
    const score = AccountShape.list(stored.s).map((value) => AccountNumbers.count(value));
    return {
      id: head.id,
      at: head.at,
      win: head.win,
      withAi: stored.ai === 1,
      myIndex,
      score: [score[0] || 0, score[1] || 0],
      players
    };
  }

  static decodeLine(raw: unknown): AccountPlayerLine | null {
    const item = AccountShape.list(raw);
    if (item.length < TeamBattleCodec.FIELDS - 1 || typeof item[2] !== "string") return null;
    const number = (index: number) => Number(item[index]) || 0;
    return {
      name: String(item[0] == null ? "" : item[0]), team: number(1) === 1 ? 1 : 0, char: String(item[2]),
      kills: number(3), deaths: number(4), assists: number(5), dmg: number(6), heal: number(7), blocked: number(8),
      stun: number(9), slow: number(10), left: number(11) === 1, ai: number(12) === 1, slowWeight: number(13),
      skillDmg: item.length > TeamBattleCodec.SKILL_AT ? number(TeamBattleCodec.SKILL_AT) : undefined,
      taken: item.length > TeamBattleCodec.TAKEN_AT ? number(TeamBattleCodec.TAKEN_AT) : undefined
    };
  }
}

class TeamBattleRing extends RecentMatchRing {
  static entries(stored: unknown): RecentMatchEntry[] {
    return RecentMatchRing.decodeAll(stored, TeamBattleCodec.decode);
  }
}

interface StoredArchiveMatch {
  v: number;
  at: unknown;
  mode: string;
  ai: number;
  w: number;
  s: number[];
  tn?: TeamBattleTeamNames;
  build?: number;
  rp?: number;
  p: StoredPlayerLine[];
}

interface TeamBattleArchivedMatch {
  id: string;
  at: number;
  mode: string;
  withAi: boolean;
  winner: number;
  score: number[];
  teamNames: TeamBattleTeamNames | null;
  build: number;
  replay: boolean;
  players: AccountPlayerLine[];
}

interface StoredMatchRow {
  at: unknown;
  c: string;
  n: string;
  i: number;
  r: number;
}

interface TeamBattleMatchRow {
  key: string;
  at: number;
  c: string;
  n: string;
  i: number;
  r: number;
}

/* 경기 보관소(2026-12-11 선생님 요청, 노트 5-2b). 학생마다 20칸만 남던 최근 20매치 대신 학교 전체가 함께 쓰는
   matchArchive/teambattle/<열쇠> 에 최근 KEEP 경기를 한 판에 한 번만 남기고, 학생마다 users/<uid>/matches/teambattle/<열쇠> 에
   작은 목록 줄(언제·내 캐릭터·같이 뛴 사람 이름·내 줄 번호·승패)을 둔다. 목록 줄만 읽어 필터·검색을 하고, 결과표에 필요한 기록은
   보관소에서 보이는 판만 받는다.
   teambattle 아래는 누구나 읽게 열려 있어서(.read true) 로그인한 계정만 읽게 하려고 보관소를 따로 matchArchive 아래에 둔다.
   보관소 쓰기는 "새로만"(규칙 !data.exists())이라 그 판의 로그인한 기기가 모두 보내도 처음 하나만 남는다. 그래서 계정 PATCH 와
   섞지 않고 따로 보낸다(AccountGameProfile.sideWrites) — 섞으면 이미 있는 판 하나 때문에 내 통계까지 거부된다.
   한 줄 = [uid, 반, ...최근 매치와 같은 14~16칸]. 한 학생 기준이 아니므로 승패(r)·내 줄(me) 대신 이긴 팀(w)을 남긴다. */
class TeamBattleArchive {
  static readonly ROOT = "matchArchive/teambattle";
  static readonly LIST_PATH = "matches/teambattle";
  static readonly LEGACY_PATH = "recent/teambattle";
  static readonly KEEP = 10000;
  static readonly VERSION = 2;
  static readonly LEGACY_VERSION = 1;
  static readonly NAMES_MAX = 80;
  static readonly NAME_CHARS = 5;
  static readonly CHAR_MAX = 20;
  static readonly UID_MAX = 40;
  static readonly MODE_MAX = 12;
  static readonly LINE_HEAD = 2;
  static readonly TEAM_NAME = /^([1-5]반|기본)$/;

  static pathOf(key: string): string {
    return TeamBattleArchive.ROOT + "/" + key;
  }

  static listAddress(uid: string, key: string): string {
    return "users/" + uid + "/" + TeamBattleArchive.LIST_PATH + "/" + key;
  }

  static archivable(report: AccountMatchReport): boolean {
    return !report.iLeft && report.mode === TeamBattlePlan.CUP_MODE && (report.winnerTeam === 0 || report.winnerTeam === 1) && !!report.players[report.myIndex];
  }

  /* 경기가 끝난 기기가 계정 PATCH 다음에 따로 보내는 쓰기: 내 목록 줄은 언제나, 보관소는 끝까지 남은 판만(나간 사람의 부분 기록이 먼저 들어가지 않게) */
  static sideWrites(user: PortalUser, report: AccountMatchReport, key: string, win: boolean): Record<string, unknown>[] {
    if (!report.players[report.myIndex]) return [];
    const now = { ".sv": "timestamp" };
    const writes: Record<string, unknown>[] = [{ [TeamBattleArchive.listAddress(user.uid, key)]: TeamBattleArchive.rowOf(report.players, report.myIndex, win, now) }];
    if (TeamBattleArchive.archivable(report)) writes.push({ [TeamBattleArchive.pathOf(key)]: TeamBattleArchive.encode(TeamBattleArchive.withOwner(report, user.uid), now) });
    return writes;
  }

  static withOwner(report: AccountMatchReport, uid: string): AccountMatchReport {
    const players = report.players.map((line, index) => (index === report.myIndex && !line.uid ? Object.assign({}, line, { uid }) : line));
    return Object.assign({}, report, { players });
  }

  static encode(report: AccountMatchReport, at: unknown): StoredArchiveMatch {
    const stored: StoredArchiveMatch = {
      v: TeamBattleArchive.VERSION,
      at,
      mode: String(report.mode || "").slice(0, TeamBattleArchive.MODE_MAX),
      ai: report.players.some((line) => line.ai) ? 1 : 0,
      w: report.winnerTeam === 0 || report.winnerTeam === 1 ? report.winnerTeam : -1,
      s: [AccountNumbers.count(report.score[0]), AccountNumbers.count(report.score[1])],
      p: report.players.map((line) => TeamBattleArchive.encodeLine(line))
    };
    const names = TeamBattleArchive.teamNamesOf(report.teamNames);
    if (names) stored.tn = names;
    if (AccountNumbers.count(report.build) > 0) stored.build = AccountNumbers.count(report.build);
    return stored;
  }

  static encodeLine(line: AccountPlayerLine): StoredPlayerLine {
    const head: StoredPlayerLine = [String(line.uid || "").slice(0, TeamBattleArchive.UID_MAX), ClassStatsSummary.classKey(line.cls)];
    return head.concat(TeamBattleCodec.encodeLine(line));
  }

  static teamNamesOf(raw: unknown): TeamBattleTeamNames | null {
    const names = raw as Partial<TeamBattleTeamNames> | null;
    if (!names || typeof names !== "object") return null;
    const blue = String(names.blue || ""), red = String(names.red || "");
    return TeamBattleArchive.TEAM_NAME.test(blue) && TeamBattleArchive.TEAM_NAME.test(red) && blue !== red ? { blue, red } : null;
  }

  static decode(raw: unknown, key: string): TeamBattleArchivedMatch | null {
    const stored = raw as Partial<StoredArchiveMatch> | null;
    if (!stored || typeof stored !== "object" || stored.v !== TeamBattleArchive.VERSION) return null;
    const lines = AccountShape.list(stored.p).map((item) => TeamBattleArchive.decodeLine(item));
    if (!lines.length || lines.some((line) => !line)) return null;
    const score = AccountShape.list(stored.s).map((value) => AccountNumbers.count(value));
    const winner = Number(stored.w);
    return {
      id: key,
      at: typeof stored.at === "number" ? stored.at : 0,
      mode: String(stored.mode || ""),
      withAi: stored.ai === 1,
      winner: winner === 0 || winner === 1 ? winner : -1,
      score: [score[0] || 0, score[1] || 0],
      teamNames: TeamBattleArchive.teamNamesOf(stored.tn),
      build: AccountNumbers.count(stored.build),
      replay: stored.rp === 1,
      players: lines as AccountPlayerLine[]
    };
  }

  static decodeLine(raw: unknown): AccountPlayerLine | null {
    const item = AccountShape.list(raw);
    const line = TeamBattleCodec.decodeLine(item.slice(TeamBattleArchive.LINE_HEAD));
    if (!line) return null;
    line.uid = String(item[0] == null ? "" : item[0]);
    line.cls = ClassStatsSummary.classKey(item[1]);
    return line;
  }

  /* 같이 뛴 사람 이름(내 이름·AI 빼고)을 쉼표로 — 이름 검색이 이 글자만 보고 거른다 */
  static namesOf(players: AccountPlayerLine[], myIndex: number): string {
    return players.filter((line, index) => index !== myIndex && !line.ai)
      .map((line) => String(line.name || "").replace(/[,\s]+/g, "").slice(0, TeamBattleArchive.NAME_CHARS)).filter((name) => !!name)
      .join(",").slice(0, TeamBattleArchive.NAMES_MAX);
  }

  static rowOf(players: AccountPlayerLine[], myIndex: number, win: boolean, at: unknown): StoredMatchRow {
    return { at, c: String(players[myIndex].char || "").slice(0, TeamBattleArchive.CHAR_MAX), n: TeamBattleArchive.namesOf(players, myIndex), i: myIndex, r: win ? 1 : 0 };
  }

  static decodeRow(key: string, raw: unknown): TeamBattleMatchRow | null {
    const row = raw as Partial<StoredMatchRow> | null;
    if (!row || typeof row !== "object" || typeof row.c !== "string") return null;
    return { key, at: typeof row.at === "number" ? row.at : 0, c: row.c, n: typeof row.n === "string" ? row.n : "", i: AccountNumbers.count(row.i), r: row.r === 1 ? 1 : 0 };
  }

  /* 목록 줄 전체를 최신순으로 */
  static rows(raw: unknown): TeamBattleMatchRow[] {
    const record = AccountShape.slots(raw);
    return Object.keys(record).map((key) => TeamBattleArchive.decodeRow(key, record[key]))
      .filter((row): row is TeamBattleMatchRow => !!row)
      .sort((a, b) => b.at - a.at || (a.key < b.key ? 1 : -1));
  }

  /* 보관소 한 판을 그 학생의 최근 매치 한 칸으로: 내 줄은 uid → 목록 줄의 번호 → 같은 캐릭터 순으로 찾고, 승패는 목록 줄을 믿는다 */
  static entryOf(match: TeamBattleArchivedMatch, row: TeamBattleMatchRow | null, uid: string): RecentMatchEntry | null {
    let myIndex = uid ? match.players.findIndex((line) => line.uid === uid) : -1;
    if (myIndex < 0 && row && row.i < match.players.length && match.players[row.i].char === row.c) myIndex = row.i;
    if (myIndex < 0 && row) myIndex = match.players.findIndex((line) => !line.ai && line.char === row.c);
    if (myIndex < 0) return null;
    const me = match.players[myIndex];
    const win = row ? row.r === 1 : !me.left && me.team === match.winner;
    return { id: match.id, at: match.at, win, withAi: match.withAi, myIndex, score: match.score.slice(), players: match.players, teamNames: match.teamNames, replay: match.replay };
  }

  /* 옛 최근 20매치 한 칸 → 보관소 기록(옛 칸에는 다른 선수 uid·반이 없어 빈 값, 이긴 팀은 내 승패로 거꾸로 셈 — 내가 나간 판은 모름) */
  static fromLegacy(entry: RecentMatchEntry, uid: string): StoredArchiveMatch {
    const me = entry.players[entry.myIndex];
    const winner = me.left ? -1 : entry.win ? me.team : 1 - me.team;
    const players = entry.players.map((line, index) => Object.assign({}, line, { uid: index === entry.myIndex ? uid : "", cls: ClassStatsSummary.NONE }));
    return TeamBattleArchive.encode({ matchId: entry.id, mode: TeamBattlePlan.CUP_MODE, winnerTeam: winner, myIndex: entry.myIndex, players, score: entry.score, progress: 1, iLeft: me.left }, entry.at);
  }

  static legacyRow(entry: RecentMatchEntry): TeamBattleMatchRow {
    const row = TeamBattleArchive.rowOf(entry.players, entry.myIndex, entry.win, entry.at);
    return { key: entry.id, at: entry.at, c: row.c, n: row.n, i: row.i, r: row.r };
  }
}

class AccountStatsMath {
  static readonly IDS_KEEP = AccountKeyLedger.KEEP;

  static empty(): AccountStatsNode {
    return { g: 0, w: 0, l: 0, bg: 0, bw: 0, rg: 0, rw: 0, m: 0 };
  }

  static emptyChar(): AccountCharNode {
    return { n: 0, w: 0, bg: 0, bw: 0, rg: 0, rw: 0, m: 0, kn: 0, k: 0, d: 0, a: 0, dmg: 0, hl: 0, bl: 0, st: 0, sl: 0, scn: 0, sc: 0, skn: 0, sk: 0, skb: 0, swn: 0, sw: 0, tkn: 0, tk: 0 };
  }

  static normalize(raw: unknown): AccountStatsNode {
    const node = AccountStatsMath.empty();
    if (!raw || typeof raw !== "object") return node;
    const source = raw as Record<string, unknown>;
    (["g", "w", "l", "bg", "bw", "rg", "rw", "m"] as const).forEach((key) => { node[key] = AccountNumbers.count(source[key]); });
    const ids = AccountShape.slots(source.ids);
    node.ids = {};
    Object.keys(ids).forEach((key) => { node.ids![key] = Number(ids[key]) || 0; });
    const chars = AccountShape.slots(source.c);
    node.c = {};
    Object.keys(chars).forEach((key) => { node.c![key] = AccountStatsMath.normalizeChar(chars[key]); });
    return node;
  }

  static normalizeChar(raw: unknown): AccountCharNode {
    const node = AccountStatsMath.emptyChar();
    const source = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    (Object.keys(node) as Array<keyof AccountCharNode>).forEach((key) => { node[key] = Number(source[key]) || 0; });
    return node;
  }

  static apply(raw: unknown, line: AccountPlayerLine, outcome: AccountMatchOutcome): AccountStatsChange | null {
    const before = AccountStatsMath.normalize(raw);
    const ids = before.ids || {};
    if (ids[outcome.key] != null) return null;
    const blue = outcome.side === 0;
    const node: AccountStatsNode = {
      g: before.g + 1,
      w: before.w + (outcome.win ? 1 : 0),
      l: before.l + (outcome.win ? 0 : 1),
      bg: before.bg + (blue ? 1 : 0),
      bw: before.bw + (blue && outcome.win ? 1 : 0),
      rg: before.rg + (blue ? 0 : 1),
      rw: before.rw + (!blue && outcome.win ? 1 : 0),
      m: before.m + (outcome.mvp ? 1 : 0),
      ids: Object.assign({}, ids),
      c: Object.assign({}, before.c || {})
    };
    node.ids![outcome.key] = outcome.at;
    const evictedKeys = AccountKeyLedger.overflowKeys(node.ids!);
    evictedKeys.forEach((key) => { delete node.ids![key]; });
    node.c![line.char] = AccountStatsMath.applyChar(node.c![line.char] || AccountStatsMath.emptyChar(), line, outcome);
    return { node, charId: line.char, addedKey: outcome.key, evictedKeys };
  }

  static applyChar(before: AccountCharNode, line: AccountPlayerLine, outcome: AccountMatchOutcome): AccountCharNode {
    const blue = outcome.side === 0;
    const n = before.n;
    const kn = before.kn;
    const skillKnown = line.skillDmg != null;
    const dealt = Math.max(0, Number(line.dmg) || 0);
    const takenKnown = line.taken != null;
    const takenBefore = before.tkn || 0;
    const node: AccountCharNode = {
      n: n + 1,
      w: before.w + (outcome.win ? 1 : 0),
      bg: before.bg + (blue ? 1 : 0),
      bw: before.bw + (blue && outcome.win ? 1 : 0),
      rg: before.rg + (blue ? 0 : 1),
      rw: before.rw + (!blue && outcome.win ? 1 : 0),
      m: before.m + (outcome.mvp ? 1 : 0),
      kn: kn + 1,
      k: AccountNumbers.runningAverage(before.k, kn, AccountNumbers.count(line.kills)),
      d: AccountNumbers.runningAverage(before.d, kn, AccountNumbers.count(line.deaths)),
      a: AccountNumbers.runningAverage(before.a, kn, AccountNumbers.count(line.assists)),
      dmg: AccountNumbers.runningAverage(before.dmg, n, Math.max(0, Number(line.dmg) || 0)),
      hl: AccountNumbers.runningAverage(before.hl, n, Math.max(0, Number(line.heal) || 0)),
      bl: AccountNumbers.runningAverage(before.bl, n, Math.max(0, Number(line.blocked) || 0)),
      st: AccountNumbers.runningAverage(before.st, n, Math.max(0, Number(line.stun) || 0)),
      sl: AccountNumbers.runningAverage(before.sl, n, Math.max(0, Number(line.slow) || 0)),
      scn: before.scn + 1,
      sc: AccountNumbers.runningAverage(before.sc, before.scn, TeamBattleScore.of(line)),
      skn: before.skn + (skillKnown ? 1 : 0),
      sk: skillKnown ? AccountNumbers.runningAverage(before.sk, before.skn, Math.max(0, Number(line.skillDmg) || 0)) : before.sk,
      skb: skillKnown ? AccountNumbers.runningAverage(before.skb, before.skn, dealt) : before.skb,
      swn: before.swn + 1,
      sw: AccountNumbers.runningAverage(before.sw, before.swn, Math.max(0, Number(line.slowWeight) || 0))
    };
    if (takenKnown || takenBefore > 0) {
      node.tkn = takenBefore + (takenKnown ? 1 : 0);
      node.tk = takenKnown ? AccountNumbers.runningAverage(before.tk || 0, takenBefore, Math.max(0, Number(line.taken) || 0)) : before.tk || 0;
    }
    return node;
  }
}

class AccountStatsTable {
  static legacyRows(node: AccountStatsNode | null): Record<string, AccountLegacyCharRow> {
    const rows: Record<string, AccountLegacyCharRow> = {};
    const chars = (node && node.c) || {};
    Object.keys(chars).forEach((id) => {
      const c = chars[id];
      rows[id] = {
        picks: c.n, wins: c.w, draws: 0, mvpCount: c.m, scPicks: c.scn, mvpScore: c.sc,
        kills: c.k, deaths: c.d, assist: c.a, kdPicks: c.kn, asPicks: c.kn, ccPicks: c.n,
        dmg: c.dmg, heal: c.hl, block: c.bl, stun: c.st, slow: c.sl, skill: c.sk, skillBase: c.skb, swPicks: c.swn, slowScore: c.sw,
        tkPicks: c.tkn || 0, taken: c.tk || 0
      };
    });
    return rows;
  }
}

class TeamBattleSkillShare {
  static label(skill: unknown, base: unknown): string {
    const total = Number(base) || 0;
    return total > 0 ? "(" + Math.min(100, Math.round((Number(skill) || 0) / total * 100)) + "%)" : "";
  }

  static cellHtml(value: string | number, skill: unknown, base: unknown): string {
    const label = TeamBattleSkillShare.label(skill, base);
    return label ? "<td><b>" + value + "</b><small>" + label + "</small></td>" : "<td>" + value + "</td>";
  }
}

interface TeamBattleTableChar {
  id: string; name: string; icon: string; group: string; heals: boolean; blocks: boolean;
}

class TeamBattleMyStatsTable {
  private static readonly COLUMNS: ReadonlyArray<readonly [string, string]> = [
    ["승률", "승리 수 / 판 수"], ["MVP", "MVP 횟수 / 판 수"], ["KDA", "(킬 + 어시스트) / 데스"],
    ["평균 피해량", "(스킬 비율)"], ["평균 회복량", ""], ["평균 막은 피해", ""], ["평균 받은 피해", ""], ["평균 기절", ""], ["평균 둔화 점수", "초 × 둔화율"], ["평균 MVP 점수", ""]
  ];
  private static readonly COLUMN_COUNT = TeamBattleMyStatsTable.COLUMNS.length + 1;
  private static readonly EMPTY = "아직 집계된 경기가 없어요.";

  static headHtml(): string {
    return '<tr><th class="nm">캐릭터</th>' + TeamBattleMyStatsTable.COLUMNS.map((column) => "<th>" + column[0] + (column[1] ? "<small>" + column[1] + "</small>" : "") + "</th>").join("") + "</tr>";
  }

  static rowsHtml(rows: Record<string, AccountLegacyCharRow>, chars: TeamBattleTableChar[]): string {
    let lastGroup: string | null = null;
    let html = "";
    chars.forEach((char) => {
      const row = rows[char.id];
      if (!row || !(Number(row.picks) > 0)) return;
      if (char.group !== lastGroup) {
        lastGroup = char.group;
        html += '<tr class="grp"><td colspan="' + TeamBattleMyStatsTable.COLUMN_COUNT + '">' + AccountHtml.esc(char.group) + "</td></tr>";
      }
      html += '<tr><td class="nm"><span style="display:inline-block;width:1.6em;text-align:center">' + AccountHtml.esc(char.icon) + "</span>" + AccountHtml.esc(char.name) + "</td>" + TeamBattleMyStatsTable.cellsHtml(row, char) + "</tr>";
    });
    return html || '<tr><td colspan="' + TeamBattleMyStatsTable.COLUMN_COUNT + '">' + TeamBattleMyStatsTable.EMPTY + "</td></tr>";
  }

  private static cellsHtml(row: AccountLegacyCharRow, char: TeamBattleTableChar): string {
    const picks = Number(row.picks) || 0;
    const wins = Number(row.wins) || 0;
    const mvps = Number(row.mvpCount) || 0;
    const blockedKnown = Number(row.ccPicks) > 0;
    return "<td><b>" + (wins / picks * 100).toFixed(1) + "%</b><small>(" + wins + " / " + picks + ")</small></td>"
      + "<td><b>" + mvps + "</b><small>(" + mvps + " / " + picks + "판)</small></td>"
      + TeamBattleMyStatsTable.kdaCell(row)
      + TeamBattleSkillShare.cellHtml(Math.round(Number(row.dmg) || 0), row.skill, row.skillBase)
      + "<td>" + (char.heals ? Math.round(Number(row.heal) || 0) : "-") + "</td>"
      + "<td>" + (blockedKnown && char.blocks ? Math.round(Number(row.block) || 0) : "-") + "</td>"
      + "<td>" + (Number(row.tkPicks) > 0 ? Math.round(Number(row.taken) || 0) : "-") + "</td>"
      + "<td>" + (blockedKnown ? (Number(row.stun) || 0).toFixed(1) + "초" : "-") + "</td>"
      + "<td>" + (Number(row.swPicks) > 0 ? (Number(row.slowScore) || 0).toFixed(1) : "-") + "</td>"
      + "<td>" + (Number(row.scPicks) > 0 ? Math.round(Number(row.mvpScore) || 0) : "-") + "</td>";
  }

  private static kdaCell(row: AccountLegacyCharRow): string {
    if (!(Number(row.kdPicks) > 0)) return "<td>-</td>";
    const kills = Number(row.kills) || 0;
    const deaths = Number(row.deaths) || 0;
    const assists = Number(row.asPicks) > 0 ? Number(row.assist) || 0 : 0;
    const ratio = deaths > 0 ? ((kills + assists) / deaths).toFixed(2) : "Perfect";
    return "<td><b>" + ratio + "</b><small>(" + kills.toFixed(1) + " / " + deaths.toFixed(1) + " / " + (Number(row.asPicks) > 0 ? assists.toFixed(1) : "-") + ")</small></td>";
  }
}

class ClassStatsSummary {
  static readonly NONE = "none";
  static readonly CLASS_PATTERN = /^[1-3]-[1-5]$/;
  static readonly NAME_MAX = 40;

  static classKey(cls: unknown): string {
    return typeof cls === "string" && ClassStatsSummary.CLASS_PATTERN.test(cls) ? cls : ClassStatsSummary.NONE;
  }

  static build(name: string, node: AccountStatsNode): ClassStatsRow {
    return { n: String(name || "학생").slice(0, ClassStatsSummary.NAME_MAX) || "학생", g: node.g, w: node.w, m: node.m };
  }
}

class TeamBattleProfile extends AccountGameProfile<AccountMatchReport, TeamBattlePlan, AccountStatsNode, RecentMatchEntry, AccountMvpJudge> {
  static readonly CLASS_PATH = "profile/cls";
  static readonly CLASS_STATS_ROOT = "classStats";

  readonly gameKey = "teambattle";

  matchIdOf(report: AccountMatchReport): string {
    return report.matchId;
  }

  planOf(report: AccountMatchReport, judge: AccountMvpJudge): TeamBattlePlan {
    return new TeamBattlePlan(report, judge);
  }

  /* 미리 적기 칸에는 나간 판의 패배뿐 아니라 끝난 판의 진짜 결과(stash)도 남으므로 MVP 를 결과 창과 같은 점수로 판정한다 */
  abandonedContext(): AccountMvpJudge {
    return new AccountMvpJudge((line) => TeamBattleScore.of(line));
  }

  encodeRecent(report: AccountMatchReport, key: string, win: boolean): object {
    return TeamBattleCodec.encode(report, key, win);
  }

  decodeRecent(raw: unknown): RecentMatchEntry | null {
    return TeamBattleCodec.decode(raw);
  }

  normalizeStats(raw: unknown): AccountStatsNode {
    return AccountStatsMath.normalize(raw);
  }

  applyStats(raw: unknown, report: AccountMatchReport, plan: TeamBattlePlan, key: string, at: number): AccountStatsChangeBase<AccountStatsNode> | null {
    const me = report.players[report.myIndex];
    const change = AccountStatsMath.apply(raw, me, { key, win: plan.win, side: me.team, mvp: plan.mvp, at });
    return change ? { node: change.node, patch: this.statsPatch(change) } : null;
  }

  extraReadPath(): string | null {
    return TeamBattleProfile.CLASS_PATH;
  }

  sideWrites(user: PortalUser, report: AccountMatchReport, key: string, plan: TeamBattlePlan): Record<string, unknown>[] {
    return TeamBattleArchive.sideWrites(user, report, key, plan.win);
  }

  /* 선생님 계정은 반별 순위에 넣지 않는다. 반이 정해진 학생은 미분류(none) 칸의 옛 요약을 함께 지운다 */
  extraPatch(user: PortalUser, cls: unknown, node: AccountStatsNode): Record<string, unknown> {
    const values: Record<string, unknown> = {};
    const admins = typeof AccountPolicy === "function" ? AccountPolicy.ADMIN_UIDS : [];
    if (admins.indexOf(user.uid) >= 0) return values;
    const classKey = ClassStatsSummary.classKey(cls);
    const root = TeamBattleProfile.CLASS_STATS_ROOT + "/";
    values[root + classKey + "/" + user.uid] = ClassStatsSummary.build(user.name, node);
    if (classKey !== ClassStatsSummary.NONE) values[root + ClassStatsSummary.NONE + "/" + user.uid] = null;
    return values;
  }

  private statsPatch(change: AccountStatsChange): Record<string, unknown> {
    const values: Record<string, unknown> = {};
    const node = change.node;
    (["g", "w", "l", "bg", "bw", "rg", "rw", "m"] as const).forEach((key) => { values[key] = node[key]; });
    values["c/" + change.charId] = node.c![change.charId];
    values["ids/" + change.addedKey] = node.ids![change.addedKey];
    change.evictedKeys.forEach((key) => { values["ids/" + key] = null; });
    return values;
  }
}

class AccountStatsStore extends AccountMatchStore<AccountMatchReport, TeamBattlePlan, AccountStatsNode, RecentMatchEntry, AccountMvpJudge> {
  constructor(database: AccountDatabaseLike, user: PortalUser) {
    super(database, user, new TeamBattleProfile());
  }

  /* 로그인 전이거나 common/personal-records.js 가 아직 안 불렸으면 null — 화면은 안내 문구를 보인다 */
  static open(): AccountStatsStore | null {
    const user = window.PORTAL_USER;
    if (!user || typeof AccountDatabase !== "function") return null;
    return new AccountStatsStore(new AccountDatabase(user), user);
  }
}

interface TeamBattleCharLabel {
  name: string;
  heals: boolean;
  blocks: boolean;
}

/* 결과 창 환산점수 식(30번 ResultBoard.mvpScore 와 같은 식 — &test 가 둘이 같은 값을 내는지 본다).
   최근 매치 목록·교사 화면은 저장된 줄로 다시 계산한다(점수는 저장하지 않음, 5-2b).
   2026-10-29 v3 패치에서 어시스트 50→80·회복 1→0.7·기절 60→40·둔화 40→20 으로 바꿨다(선생님 결정).
   지난 경기 계정 통계는 그때 제어판 도구로 새 식에 맞춰 다시 셌다(도구는 쓰고 나서 지움, git 기록에 있음).
   2026-11-28 입힌 피해·회복·막은 피해를 모두 1당 0.5점으로 바꿨고(선생님 결정) v7 경기 기록만 고쳤다 */
class TeamBattleScore {
  static readonly KILL = 100;
  static readonly ASSIST = 80;
  static readonly DEATH = 100;
  static readonly DAMAGE = 0.5;
  static readonly HEAL = 0.5;
  static readonly BLOCK = 0.5;
  static readonly STUN_PER_SEC = 40;
  static readonly SLOW_PER_SEC = 20;

  static of(line: AccountPlayerLine): number {
    return line.kills * TeamBattleScore.KILL + (line.assists || 0) * TeamBattleScore.ASSIST
      + Math.round(Math.round(line.dmg) * TeamBattleScore.DAMAGE) + Math.round(Math.round(line.heal || 0) * TeamBattleScore.HEAL)
      + Math.round(Math.round(line.blocked || 0) * TeamBattleScore.BLOCK)
      + Math.round(AccountNumbers.oneDecimal(line.stun) * TeamBattleScore.STUN_PER_SEC)
      + Math.round(AccountNumbers.twoDecimals(line.slowWeight) * TeamBattleScore.SLOW_PER_SEC)
      - line.deaths * TeamBattleScore.DEATH;
  }

  /* 결과 창의 MVP 표시와 같은 규칙(MvpRanking) */
  static shownMvp(players: AccountPlayerLine[], winnerTeam: number = -1): number[] {
    return MvpRanking.pick(players, (line) => TeamBattleScore.of(line), winnerTeam);
  }
}

class RecentWinner {
  static teamOf(entry: RecentMatchEntry): number {
    const mine = entry.players[entry.myIndex].team;
    return entry.win ? mine : 1 - mine;
  }
}

/* 최근 매치 한 판에서 내 쪽 요약: 환산점수와 그 판 전체 순위, MVP(계정 통계와 같은 AccountMvpJudge), 우리·상대 팀 처치 */
class TeamBattleMatchSummary {
  readonly me: AccountPlayerLine;
  readonly score: number;
  readonly rank: number;
  readonly mvp: boolean;
  readonly ours: number;
  readonly theirs: number;

  constructor(readonly entry: RecentMatchEntry) {
    this.me = entry.players[entry.myIndex];
    this.score = TeamBattleScore.of(this.me);
    this.rank = 1 + entry.players.filter((line) => TeamBattleScore.of(line) > this.score).length;
    this.mvp = !this.me.left && new AccountMvpJudge((line) => TeamBattleScore.of(line)).isMvp(entry.players, entry.myIndex, RecentWinner.teamOf(entry));
    this.ours = entry.score[this.me.team] || 0;
    this.theirs = entry.score[1 - this.me.team] || 0;
  }
}

/* 최근 매치 목록 위 한 줄 요약: "9승 5패 · MVP 3번 · 평균 환산점수 812" */
class TeamBattleRecentDigest {
  static text(entries: RecentMatchEntry[]): string {
    if (!entries.length) return "";
    const summaries = entries.map((entry) => new TeamBattleMatchSummary(entry));
    const wins = entries.filter((entry) => entry.win).length;
    const mvps = summaries.filter((summary) => summary.mvp).length;
    const average = Math.round(summaries.reduce((sum, summary) => sum + summary.score, 0) / summaries.length);
    return wins + "승 " + (entries.length - wins) + "패 · MVP " + mvps + "번 · 평균 환산점수 " + average;
  }
}

/* 최근 20매치 블록(30번 게임 창과 교사 제어판이 같이 쓴다, 2026-10-28 선생님 요청). 승패를 크게, 내 캐릭터·K/D/A,
   환산점수와 그 판 순위·MVP, 우리:상대 처치, 두 팀 명단을 한 블록에. 모양은 처음 그릴 때 <style id="tbrStyle"> 로 한 번 넣는다 */
class TeamBattleRecentBlock {
  static readonly CLASS = "tbr-item";
  static readonly DEFAULT_NAME = "기본";
  private static readonly STYLE_ID = "tbrStyle";
  private static readonly STYLE = [
    ".rmItem.tbr-item{display:grid;grid-template-columns:104px minmax(0,1.15fr) minmax(0,1fr) minmax(0,1fr);grid-template-areas:'head me score kills' 'head teams teams teams';align-items:center;gap:6px 14px;width:100%;padding:12px 14px;border-radius:10px;border:2px solid transparent;text-align:left;color:#EEF2EE;font:inherit;cursor:pointer;box-sizing:border-box;}",
    ".rmItem.tbr-item.win{background:rgba(47,111,214,.24);border-color:rgba(111,168,255,.6);}",
    ".rmItem.tbr-item.lose{background:rgba(214,69,61,.22);border-color:rgba(255,122,112,.55);}",
    ".rmItem.tbr-item.draw{background:rgba(255,255,255,.08);border-color:rgba(238,242,238,.45);}",
    ".rmItem.tbr-item:hover{filter:brightness(1.15);}",
    ".rmItem.tbr-item .rmHead{grid-area:head;}",
    ".rmItem.tbr-item .rmHead b{display:block;font-size:28px;font-weight:800;line-height:1.15;}",
    ".rmItem.tbr-item.win .rmHead b{color:#8DB8FF;}",
    ".rmItem.tbr-item.lose .rmHead b{color:#FF9A92;}",
    ".rmItem.tbr-item .rmHead small{display:block;font-size:12px;color:#C3CCC5;}",
    ".tbr-col{display:block;min-width:0;}",
    ".tbr-me{grid-area:me;}.tbr-score{grid-area:score;}.tbr-kills{grid-area:kills;}",
    ".tbr-col i{display:block;font-style:normal;font-size:11px;font-weight:700;color:#A3B0A6;}",
    ".tbr-col b{font-size:21px;font-weight:800;color:#F4F1E8;white-space:nowrap;}",
    ".tbr-col em{display:block;font-style:normal;font-size:14px;font-weight:800;color:#DCE3DD;}",
    ".tbr-col em small{font-size:11px;font-weight:700;color:#A3B0A6;}",
    ".tbr-score b{color:#F2D06B;}",
    ".tbr-mvp{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;background:#F2D06B;color:#3A2A00;font-size:12px;font-weight:800;vertical-align:3px;}",
    ".tbr-kills .b{color:#8DB8FF;}.tbr-kills .r{color:#FF9A92;}",
    ".tbr-teams{grid-area:teams;display:flex;flex-wrap:wrap;gap:2px 18px;font-size:13px;font-weight:700;color:#DCE3DD;word-break:keep-all;}",
    ".tbr-teams i{font-style:normal;font-size:11px;color:#A3B0A6;margin-right:6px;}",
    ".tbr-teams .mine{color:#F2D06B;}.tbr-teams .ai{color:#FFCF5A;}",
    ".tbr-replay{margin-left:auto;padding:3px 12px;border-radius:999px;background:#D97B4F;color:#fff;font-size:13px;font-weight:800;white-space:nowrap;}",
    ".tbr-replay:hover{filter:brightness(1.12);}",
    ".tbr-replay.none{background:rgba(255,255,255,.08);color:#8E9A91;font-weight:700;}",
    "@media (max-width:640px){.rmItem.tbr-item{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-areas:'head head head' 'me score kills' 'teams teams teams';}.rmItem.tbr-item .rmHead b{display:inline;margin-right:8px;}.rmItem.tbr-item .rmHead small{display:inline;}}"
  ].join("\n");

  /* replayable 이면 명단 줄 끝에 "▶ 다시보기"(녹화가 있는 판) 또는 흐린 "다시보기 없음" 을 붙인다(2026-12-12, 30번 다시보기 2단계).
     칸 전체가 이미 <button> 이라 안에 버튼을 또 넣지 못해서 data-replay 를 단 span 으로 두고, 누르기는 목록 쪽이 먼저 가로챈다 */
  static listHtml(entries: RecentMatchEntry[], labelOf: (charId: string) => TeamBattleCharLabel, replayable: boolean = false): string {
    TeamBattleRecentBlock.ensureStyle();
    return RecentBlockList.html(entries, (entry, index) => TeamBattleRecentBlock.bodyHtml(entry, labelOf, replayable ? index : -1), TeamBattleRecentBlock.CLASS);
  }

  static readonly REPLAY_TEXT = "▶ 다시보기";
  static readonly NO_REPLAY_TEXT = "다시보기 없음";

  private static replayHtml(entry: RecentMatchEntry, index: number): string {
    if (index < 0) return "";
    return entry.replay ? '<span class="tbr-replay" role="button" data-replay="' + index + '">' + TeamBattleRecentBlock.REPLAY_TEXT + "</span>" : '<span class="tbr-replay none">' + TeamBattleRecentBlock.NO_REPLAY_TEXT + "</span>";
  }

  private static bodyHtml(entry: RecentMatchEntry, labelOf: (charId: string) => TeamBattleCharLabel, replayIndex: number): string {
    const summary = new TeamBattleMatchSummary(entry);
    const me = summary.me;
    const ourClass = me.team === 0 ? "b" : "r";
    const theirClass = me.team === 0 ? "r" : "b";
    return '<span class="tbr-col tbr-me"><i>내 캐릭터</i><b>' + AccountHtml.esc(labelOf(me.char).name) + "</b>"
      + "<em>" + me.kills + " / " + me.deaths + " / " + me.assists + " <small>처치·쓰러짐·어시스트</small></em></span>"
      + '<span class="tbr-col tbr-score"><i>환산점수</i><b>' + summary.score + "</b>" + (summary.mvp ? '<span class="tbr-mvp">🏆 MVP</span>' : "")
      + "<em>" + entry.players.length + "명 중 " + summary.rank + "위" + (me.left ? " · 나감" : "") + "</em></span>"
      + '<span class="tbr-col tbr-kills"><i>팀 처치</i><b><span class="' + ourClass + '">' + summary.ours + '</span> : <span class="' + theirClass + '">' + summary.theirs + "</span></b>"
      + "<em>우리 " + AccountHtml.esc(TeamBattleRecentBlock.teamName(entry, me.team)) + " : 상대</em></span>"
      + '<span class="tbr-teams"><span><i>우리 팀</i>' + TeamBattleRecentBlock.namesHtml(entry, me.team) + "</span>"
      + "<span><i>상대 팀</i>" + TeamBattleRecentBlock.namesHtml(entry, 1 - me.team) + "</span>"
      + (entry.withAi && !TeamBattleStatsEligibility.counts(entry.players) ? '<span class="ai">🤖 AI 포함 · 내 통계 제외</span>' : "") + TeamBattleRecentBlock.replayHtml(entry, replayIndex) + "</span>";
  }

  /* 반 이름을 붙인 판이면 "3반", 아니면 옛 그대로 "블루팀"·"레드팀" */
  static teamName(entry: RecentMatchEntry, team: number): string {
    const chosen = entry.teamNames ? (team === 0 ? entry.teamNames.blue : entry.teamNames.red) : "";
    if (chosen && chosen !== TeamBattleRecentBlock.DEFAULT_NAME) return chosen;
    return team === 0 ? "블루팀" : "레드팀";
  }

  private static namesHtml(entry: RecentMatchEntry, team: number): string {
    return entry.players.map((line, index) => ({ line, index })).filter((item) => item.line.team === team).map((item) => {
      const text = (item.line.ai ? "🤖 " : "") + AccountHtml.esc(item.line.name) + (item.line.left ? "(나감)" : "");
      return item.index === entry.myIndex ? '<span class="mine">' + text + "</span>" : text;
    }).join(" · ");
  }

  private static ensureStyle(): void {
    if (typeof document === "undefined" || document.getElementById(TeamBattleRecentBlock.STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = TeamBattleRecentBlock.STYLE_ID;
    style.textContent = TeamBattleRecentBlock.STYLE;
    document.head.appendChild(style);
  }
}
