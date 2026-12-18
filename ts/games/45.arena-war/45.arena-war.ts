class ArenaWarPaths {
  static readonly GAME = "arenawar";
  static readonly ARCHIVE = "matchArchive/arenawar";
  static readonly LIST = "matches/arenawar";
  static readonly LEGACY = "recent/arenawar";
  static readonly STATS = "stats/arenawar";
  static readonly REPLAYS = "replays/arenawar/";
  static readonly REPLAY_PAGE = "45.arena-war.html?c=teacher&replay=";
  static readonly NAMES_MAX = 240;
  static readonly FULL_ROOM = 22;
  static readonly MIN_HUMANS_PER_TEAM = 6;
  static readonly VERSUS_PICKS = 10;

  static archiveOf(key: string): string {
    return ArenaWarPaths.ARCHIVE + "/" + key;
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
    Object.assign(TeamBattleStatsEligibility, { FULL_ROOM: ArenaWarPaths.FULL_ROOM, MIN_HUMANS_PER_TEAM: ArenaWarPaths.MIN_HUMANS_PER_TEAM });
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
  static readonly SEATS = 11;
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
    this.root.innerHTML = '<div class="tbv-map">🗺️ ' + AccountHtml.esc(mapName) + "</div>"
      + '<div class="tbv-arena arw-vs">' + this.sideHtml("blue", blue, names)
      + '<div class="tbv-vs"><span class="tbv-spark"></span><b>VS</b></div>'
      + this.sideHtml("red", red, names) + "</div>";
    if (animate) window.setTimeout(() => this.root.classList.remove("tbv-enter"), ArenaWarVersusView.ENTER_MS);
  }

  private sideHtml(team: "blue" | "red", seats: TeamBattleVersusSlot[], names: TeamNameSet): string {
    const rows: string[] = [];
    for (let i = 0; i < ArenaWarVersusView.SEATS; i++) rows.push(this.rowHtml(seats[i] || null));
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
