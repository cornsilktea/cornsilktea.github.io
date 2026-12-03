interface CollectionRandomPort {
  member(): MkMember;
  createMatchedRoom(matchId: string): Promise<string | null>;
  discardRoom(code: string): Promise<void>;
  enterTicketRoom(code: string, hosting: boolean): Promise<boolean>;
  leaveRoomQuietly(): void;
  startCollection(): void;
  showParty(): void;
  showStart(message: string): void;
  presentIds(): string[];
}

interface MatchedResultInfo {
  matched(): boolean;
  streakText(): string;
}

class CollectionMatchHooks implements MkGameHooks {
  constructor(private readonly port: CollectionRandomPort, private readonly myId: string) {}

  member(): MkMember {
    return this.port.member();
  }

  async create(plan: MkMatchPlan): Promise<MkRoomMade | null> {
    const code = await this.port.createMatchedRoom(plan.matchId);
    return code ? { room: code, host: this.myId } : null;
  }

  discard(made: MkRoomMade): Promise<void> {
    return this.port.discardRoom(made.room);
  }

  enterRoom(ticket: MkTicket, hosting: boolean): Promise<boolean> {
    return this.port.enterTicketRoom(ticket.room, hosting);
  }

  leaveRoom(): void {
    this.port.leaveRoomQuietly();
  }

  startMatch(): void {
    this.port.startCollection();
  }

  showParty(): void {
    this.port.showParty();
  }

  presentIds(): string[] {
    return this.port.presentIds();
  }

  showStart(message: string): void {
    this.port.showStart(message);
  }
}

class CollectionFinalOutcome {
  static of(scores: TournamentScores, memberIds: readonly string[]): MkOutcome | null {
    const mine = memberIds.filter((id) => scores.ids().indexOf(id) >= 0);
    if (!mine.length) return null;
    const rank = Math.min(...mine.map((id) => 1 + scores.ids().filter((other) => scores.total(other) > scores.total(id)).length));
    return { result: rank === 1 ? "win" : "lose", rank, of: scores.ids().length };
  }
}

class CollectionRandomMatch implements MatchedResultInfo {
  static readonly PARTY_LIMIT = 1;
  static readonly STATS_KEY = "minigames";
  static readonly HOLD_FROM = 4;
  static readonly WAIT_MS_BY_COUNT: Readonly<Record<number, number>> = { 4: 75000, 5: 30000, 7: 20000, 8: 10000 };

  readonly flow: MkRandomFlow | null = null;

  constructor(database: FirebaseDatabase | null, clock: MkClock, myId: string, port: CollectionRandomPort, screen: HTMLElement, mount: HTMLElement) {
    if (!database) return;
    const options: MkFlowOptions = {
      gameRoot: "minigames",
      queue: "minigames",
      partyLimit: CollectionRandomMatch.PARTY_LIMIT,
      matcher: new MkBalancedRoomMatcher(CollectionRandomMatch.PARTY_LIMIT, CollectionRules.MAX_PLAYERS, CollectionRandomMatch.HOLD_FROM, CollectionRandomMatch.WAIT_MS_BY_COUNT),
      solo: true,
      intro: "매칭 시작을 누르면 학생 " + CollectionRandomMatch.HOLD_FROM + "명 이상이 모여야 시작해요. 5~" + CollectionRules.MAX_PLAYERS + "명이 모이도록 조금 더 기다려요.",
      showRank: true,
      stats: new RandomMatchAccount(CollectionRandomMatch.STATS_KEY, "미니게임 랜덤 매칭 통계", true)
    };
    this.flow = new MkRandomFlow(database, clock, myId, options, new CollectionMatchHooks(port, myId), new MkPartyPanel(screen, mount, options));
  }

  inParty(): boolean {
    return !!this.flow && this.flow.inParty();
  }

  matched(): boolean {
    return !!this.flow && this.flow.hasTicket();
  }

  versusMatch(): CollectionVersusMatch | null {
    const ticket = this.flow ? this.flow.ticket() : null;
    return this.flow && ticket ? { allyIds: this.flow.memberIds(), expect: ticket.expect } : null;
  }

  streakText(): string {
    return this.flow ? this.flow.endHint() : "";
  }

  async codeTaken(code: string): Promise<boolean> {
    return this.flow ? this.flow.codeTaken(code).catch(() => false) : false;
  }

  reportFinal(scores: TournamentScores, onStreak: () => void): string {
    const flow = this.flow;
    const ticket = flow ? flow.ticket() : null;
    if (!flow || !ticket) return "";
    const outcome = CollectionFinalOutcome.of(scores, flow.memberIds());
    if (!outcome) return "";
    flow.matchEnded(outcome, onStreak);
    return ticket.matchId;
  }
}
