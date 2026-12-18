class ArenaWarPaths {
  static readonly GAME = "arenawar";
  static readonly ARCHIVE = "matchArchive/arenawar";
  static readonly LIST = "matches/arenawar";
  static readonly LEGACY = "recent/arenawar";
  static readonly STATS = "stats/arenawar";
  static readonly REPLAYS = "replays/arenawar/";
  static readonly REPLAY_PAGE = "45.arena-war.html?c=teacher&replay=";
  static readonly NAMES_MAX = 240;
  static readonly FULL_ROOM = 30;
  static readonly MIN_HUMANS_PER_TEAM = 6;
  static readonly VERSUS_PICKS = 10;

  static archiveOf(key: string): string {
    return ArenaWarPaths.ARCHIVE + "/" + key;
  }
}

class ArenaWarSeats {
  static readonly TEAM_MAX = 15;
  static readonly MAX_AI = 1;
  static readonly STATS_TEAM_MIN = 8;

  static countsForStats(players: AccountPlayerLine[]): boolean {
    if (players.filter((line) => line.ai).length > ArenaWarSeats.MAX_AI) return false;
    return [0, 1].every((team) => players.filter((line) => line.team === team && !line.ai).length >= ArenaWarPaths.MIN_HUMANS_PER_TEAM);
  }

  static split(count: number, random: () => number): number[] {
    const order: number[] = [];
    for (let index = 0; index < count; index++) order.push(index);
    for (let index = order.length - 1; index > 0; index--) {
      const swap = Math.floor(random() * (index + 1));
      [order[index], order[swap]] = [order[swap], order[index]];
    }
    const firstSide = count % 2 && random() < 0.5 ? Math.ceil(count / 2) : Math.floor(count / 2);
    const sides: number[] = new Array(count).fill(1);
    order.slice(0, firstSide).forEach((index) => { sides[index] = 0; });
    return sides;
  }
}

class ArenaWarMatchRules {
  static readonly CAPACITY = ArenaWarSeats.TEAM_MAX * 2;
  static readonly MIN_PEOPLE = 2;
  static readonly QUIET_MS = 15000;

  static waits(): Record<number, number> {
    const waits: Record<number, number> = {};
    for (let count = ArenaWarMatchRules.MIN_PEOPLE; count < ArenaWarMatchRules.CAPACITY; count++) waits[count] = ArenaWarMatchRules.QUIET_MS;
    return waits;
  }

  static matcher(timing: MkTiming): MkMatcher {
    const RandomTeams = class extends MkFillRoomMatcher {
      protected sides(count: number, random: () => number = Math.random): number[] {
        return ArenaWarSeats.split(count, random);
      }
    };
    return new RandomTeams(1, ArenaWarMatchRules.CAPACITY, ArenaWarMatchRules.MIN_PEOPLE, ArenaWarMatchRules.waits(), timing);
  }
}

class ArenaWarAccountSetup {
  static readonly SCRIPT_FLAG = "data-arena-war";

  static applyIfAsked(): void {
    const script = typeof document === "undefined" ? null : document.currentScript;
    if (script && script.hasAttribute(ArenaWarAccountSetup.SCRIPT_FLAG)) ArenaWarAccountSetup.apply();
  }

  static apply(): void {
    Object.assign(TeamBattleArchive, { ROOT: ArenaWarPaths.ARCHIVE, LIST_PATH: ArenaWarPaths.LIST, LEGACY_PATH: ArenaWarPaths.LEGACY, NAMES_MAX: ArenaWarPaths.NAMES_MAX });
    Object.assign(TeamBattleFilterSummary, { STATS_PATH: ArenaWarPaths.STATS });
    Object.assign(ReplayStore, { FOLDER: ArenaWarPaths.REPLAYS });
    Object.assign(TeamBattleStatsEligibility, { FULL_ROOM: ArenaWarPaths.FULL_ROOM, MIN_HUMANS_PER_TEAM: ArenaWarPaths.MIN_HUMANS_PER_TEAM, counts: ArenaWarSeats.countsForStats });
    if (typeof TeamBattleVersusCards !== "undefined") Object.assign(TeamBattleVersusCards, { SHARED_TOP: ArenaWarPaths.VERSUS_PICKS });
  }
}

class ArenaWarProfile extends TeamBattleProfile {
  constructor() {
    super();
    Object.assign(this, { gameKey: ArenaWarPaths.GAME });
  }

  extraPatch(user: PortalUser, cls: unknown, node: AccountStatsNode): Record<string, unknown> {
    return AccountClassRank.patch(ArenaWarPaths.GAME, user, cls, { g: node.g, w: node.w, x: node.m });
  }
}

class ArenaWarStatsStore extends AccountMatchStore<AccountMatchReport, TeamBattlePlan, AccountStatsNode, RecentMatchEntry, AccountMvpJudge> {
  constructor(database: AccountDatabaseLike, user: PortalUser) {
    super(database, user, new ArenaWarProfile());
  }

  static open(): ArenaWarStatsStore | null {
    const user = window.PORTAL_USER;
    if (!user || typeof AccountDatabase !== "function") return null;
    return new ArenaWarStatsStore(new AccountDatabase(user), user);
  }
}

class ArenaWarVersusView {
  static readonly ENTER_MS = 1200;
  static readonly SEATS = ArenaWarSeats.TEAM_MAX;
  static readonly MIN_ROWS = 3;
  private shownKey = "";

  constructor(private readonly root: HTMLElement, private readonly look: TeamBattleVersusLook) {}

  reset(): void {
    this.shownKey = "";
    this.root.textContent = "";
  }

  render(mapName: string, blue: TeamBattleVersusSlot[], red: TeamBattleVersusSlot[], names: TeamNameSet = TeamNameSet.shared()): void {
    const key = JSON.stringify([mapName, blue, red, names.of("blue"), names.of("red")]);
    if (key === this.shownKey) return;
    const animate = !this.shownKey;
    this.shownKey = key;
    this.root.classList.toggle("tbv-enter", animate);
    const rows = Math.max(ArenaWarVersusView.MIN_ROWS, this.usedRows(blue), this.usedRows(red));
    this.root.innerHTML = '<div class="tbv-map">🗺️ ' + AccountHtml.esc(mapName) + "</div>"
      + '<div class="tbv-arena arw-vs" style="--arw-n:' + rows + '">' + this.sideHtml("blue", blue, names, rows)
      + '<div class="tbv-vs"><span class="tbv-spark"></span><b>VS</b></div>'
      + this.sideHtml("red", red, names, rows) + "</div>";
    if (animate) window.setTimeout(() => this.root.classList.remove("tbv-enter"), ArenaWarVersusView.ENTER_MS);
  }

  private usedRows(seats: TeamBattleVersusSlot[]): number {
    let used = 0;
    seats.slice(0, ArenaWarVersusView.SEATS).forEach((seat, index) => { if (seat !== "empty") used = index + 1; });
    return used;
  }

  private sideHtml(team: "blue" | "red", seats: TeamBattleVersusSlot[], names: TeamNameSet, count: number): string {
    const rows: string[] = [];
    for (let i = 0; i < count; i++) rows.push(this.rowHtml(seats[i] || null));
    return '<div class="tbv-side ' + team + '"><div class="tbv-team">' + AccountHtml.esc(names.of(team)) + '</div><div class="arw-rows">' + rows.join("") + "</div></div>";
  }

  private rowHtml(seat: TeamBattleVersusSlot): string {
    if (seat === "empty") return '<div class="arw-row waiting"><b>빈 자리</b><span class="arw-picks">' + this.faceHtml("") + "</span></div>";
    if (!seat) return '<div class="arw-row waiting"><b>입장하는 중…</b><span class="arw-picks">' + this.faceHtml("") + "</span></div>";
    const picks = !seat.ai && seat.card ? seat.card.top.map((pick) => pick.c) : [];
    const label = seat.ai ? "🤖 " + seat.nick : seat.nick;
    const faces = picks.length ? picks.map((c) => this.faceHtml(c)).join("") : this.faceHtml("");
    return '<div class="arw-row' + (seat.me ? " me" : "") + '"><b>' + AccountHtml.esc(label) + '</b><span class="arw-picks">' + faces + "</span></div>";
  }

  private faceHtml(charId: string): string {
    if (!charId) return '<i class="arw-face empty"></i>';
    const name = this.look.nameOf(charId);
    return '<i class="arw-face" title="' + AccountHtml.esc(name) + '"><img src="' + AccountHtml.esc(this.look.faceOf(charId)) + '" alt="' + AccountHtml.esc(name) + '"></i>';
  }
}

ArenaWarAccountSetup.applyIfAsked();
