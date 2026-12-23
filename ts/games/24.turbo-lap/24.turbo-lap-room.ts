type TurboRoomMode = "solo" | "team";
type TurboRoomTeam = "left" | "right" | "spec";
type TurboRacingTeam = "left" | "right";

interface TurboRoomPlayer { nickname: string; team: TurboRoomTeam; seat?: number; car: string; joinedAt?: number; bot?: boolean; loaded?: string; standInFor?: string }

interface TurboRacerLine {
  id: string; nick: string; team: TurboRacingTeam; seat: number; car: string;
  fin: number; prog: number; bot?: boolean; standInFor?: string; lastLegAt?: number;
  quit?: number; place?: number; points?: number;
}

interface TurboTeamScore { left: number; right: number }

interface TurboRaceVerdict { winnerTeam: TurboRacingTeam | null; winnerId: string | null; walkover: boolean; score: TurboTeamScore }

class TurboRoomRules {
  static readonly SEATS = 4;
  static readonly SPECTATORS = 1;
  static readonly MIN_SOLO = 2;
  static readonly POINTS = [10, 8, 6, 3];
  static readonly AFTER_FIRST_MS = 10000;
  static readonly NO_FINISH_MS = 300000;
  static readonly LAST_LEG = 0.125;
  static readonly TEAM_NAME: Record<TurboRoomTeam, string> = { left: "파랑 팀", right: "빨강 팀", spec: "관전" };

  static modeOf(value: unknown): TurboRoomMode { return value === "team" ? "team" : "solo"; }
  static teamOf(seat: number): TurboRacingTeam { return seat % 2 ? "right" : "left"; }
  static colorOf(team: TurboRoomTeam): TurboTeam { return team === "right" ? "red" : "blue"; }
  static needed(mode: TurboRoomMode): number { return mode === "team" ? TurboRoomRules.SEATS : TurboRoomRules.MIN_SOLO; }
}

class TurboSeats {
  private readonly taken: (string | null)[] = Array(TurboRoomRules.SEATS).fill(null);
  readonly watchers: string[];
  readonly overflow: string[] = [];

  constructor(private readonly players: Record<string, TurboRoomPlayer>) {
    const ids = Object.keys(players).filter(id => players[id]).sort((a, b) => (players[a].joinedAt || 0) - (players[b].joinedAt || 0) || (a < b ? -1 : 1));
    this.watchers = ids.filter(id => players[id].team === "spec");
    const waiting = ids.filter(id => players[id].team !== "spec" && !this.claim(id, players[id].seat));
    waiting.forEach(id => {
      const seat = this.freeSeat(players[id].team);
      if (seat === null) this.overflow.push(id); else this.taken[seat] = id;
    });
  }

  racers(): string[] { return this.taken.filter((id): id is string => id !== null); }
  at(seat: number): string | null { return this.taken[seat] || null; }
  seatOf(id: string): number { return this.taken.indexOf(id); }
  isRacing(id: string): boolean { return this.seatOf(id) >= 0; }
  hasWatcherRoom(): boolean { return this.watchers.length < TurboRoomRules.SPECTATORS; }

  freeSeat(prefer?: TurboRoomTeam): number | null {
    const free = this.taken.map((id, seat) => id === null ? seat : -1).filter(seat => seat >= 0);
    const liked = free.find(seat => TurboRoomRules.teamOf(seat) === prefer);
    return liked !== undefined ? liked : free.length ? free[0] : null;
  }

  canStart(mode: TurboRoomMode): boolean {
    const racers = this.racers();
    return racers.length >= TurboRoomRules.needed(mode) && racers.some(id => !this.players[id].bot);
  }

  private claim(id: string, seat: number | undefined): boolean {
    if (typeof seat !== "number" || !(seat >= 0 && seat < TurboRoomRules.SEATS) || seat % 1 || this.taken[seat] !== null) return false;
    this.taken[seat] = id;
    return true;
  }
}

class TurboReferee {
  static compare(a: TurboRacerLine, b: TurboRacerLine): number {
    if (!a.quit !== !b.quit) return a.quit ? 1 : -1;
    if (a.fin && b.fin) return a.fin - b.fin || (a.lastLegAt || 0) - (b.lastLegAt || 0) || b.seat - a.seat;
    if (a.fin || b.fin) return a.fin ? -1 : 1;
    return b.prog - a.prog || b.seat - a.seat;
  }

  static rank(lines: TurboRacerLine[]): TurboRacerLine[] {
    const ordered = lines.slice().sort(TurboReferee.compare), someoneFinished = ordered.some(line => line.fin > 0 && !line.quit);
    return ordered.map((line, i) => Object.assign({}, line, { place: i + 1, points: !line.quit && (line.fin || !someoneFinished) ? TurboRoomRules.POINTS[i] || 0 : 0 }));
  }

  static judge(mode: TurboRoomMode, ranked: TurboRacerLine[], walkoverTeam: TurboRacingTeam | null, walkoverId: string | null): TurboRaceVerdict {
    const score = TurboReferee.score(ranked), first = ranked.find(line => !line.quit) || null;
    if (mode === "team") {
      const winnerTeam = walkoverTeam || (score.left === score.right ? null : score.left > score.right ? "left" : "right");
      return { winnerTeam, winnerId: null, walkover: !!walkoverTeam, score };
    }
    const winner = (walkoverId && ranked.find(line => line.id === walkoverId)) || first;
    return { winnerTeam: null, winnerId: winner ? winner.id : null, walkover: !!walkoverId, score };
  }

  static score(ranked: TurboRacerLine[]): TurboTeamScore {
    const sum = (team: TurboRacingTeam) => ranked.reduce((total, line) => total + (line.team === team ? line.points || 0 : 0), 0);
    return { left: sum("left"), right: sum("right") };
  }

  static won(verdict: TurboRaceVerdict, line: TurboRacerLine): boolean {
    return verdict.winnerTeam ? verdict.winnerTeam === line.team && !line.quit : verdict.winnerId === line.id;
  }
}

class TurboRaceRoster {
  private readonly lines = new Map<string, TurboRacerLine>();

  reset(): void { this.lines.clear(); }

  note(present: TurboRacerLine[], raceLaps: number, raceMs: number): void {
    present.forEach(line => {
      const before = this.lines.get(line.id), prog = Math.max(0, +line.prog.toFixed(4));
      const lastLegAt = before && before.lastLegAt || (prog >= raceLaps - TurboRoomRules.LAST_LEG ? Math.round(raceMs) : 0);
      this.lines.set(line.id, Object.assign({}, line, { prog: Math.max(prog, line.fin ? raceLaps : 0), lastLegAt }));
    });
  }

  lineOf(id: string): TurboRacerLine | null { return this.lines.get(id) || null; }

  report(presentIds: string[]): TurboRacerLine[] {
    const present = new Set(presentIds), replaced = new Set([...this.lines.values()].map(line => line.standInFor).filter(Boolean));
    return [...this.lines.values()].filter(line => present.has(line.id) || line.fin || !replaced.has(line.id))
      .map(line => present.has(line.id) || line.fin ? line : Object.assign({}, line, { quit: 1 }));
  }
}

class TurboLeaveWatch {
  static readonly GRACE_MS = 8000;
  private started: { id: string; team: TurboRacingTeam; bot: boolean }[] = [];
  private byes = new Set<string>();
  private readonly missingSince = new Map<string, number>();

  start(racers: { id: string; team: TurboRacingTeam; bot: boolean }[]): void { this.started = racers; this.missingSince.clear(); }

  hearByes(byes: Record<string, unknown> | null): void { this.byes = new Set(Object.keys(byes || {})); }

  look(presentIds: string[], now: number): { gone: string[]; waiting: boolean } {
    const present = new Set(presentIds), gone: string[] = [];
    let waiting = false;
    this.started.filter(racer => !racer.bot).forEach(({ id }) => {
      if (present.has(id)) { this.missingSince.delete(id); return; }
      if (!this.missingSince.has(id)) this.missingSince.set(id, now);
      if (this.byes.has(id) || now - this.missingSince.get(id)! >= TurboLeaveWatch.GRACE_MS) gone.push(id); else waiting = true;
    });
    return { gone, waiting };
  }

  teamWalkover(gone: string[]): TurboRacingTeam | null {
    const humans = (team: TurboRacingTeam) => this.started.filter(racer => racer.team === team && !racer.bot).map(racer => racer.id), emptied = (team: TurboRacingTeam) => humans(team).length > 0 && humans(team).every(id => gone.indexOf(id) >= 0);
    if (!humans("left").length || !humans("right").length || emptied("left") === emptied("right")) return null;
    return emptied("left") ? "right" : "left";
  }

  soloWalkover(gone: string[], presentIds: string[]): string | null { return gone.length && this.started.length >= TurboRoomRules.MIN_SOLO && presentIds.length === 1 ? presentIds[0] : null; }
}

class TurboJudgeTurn {
  static readonly HOST_SILENT_MS = 3000;
  static readonly NEXT_IN_LINE_MS = 1500;
  static readonly FROZEN_MS = 1500;
  private overSince: number | null = null;
  private lookedAt: number | null = null;
  private wokeAt = -Infinity;

  reset(): void { this.overSince = null; this.lookedAt = null; this.wokeAt = -Infinity; }

  look(now: number): void {
    if (this.lookedAt !== null && now - this.lookedAt > TurboJudgeTurn.FROZEN_MS) this.wokeAt = now;
    this.lookedAt = now;
  }

  isMine(raceOver: boolean, order: number, now: number): boolean {
    if (!raceOver) { this.overSince = null; return false; }
    if (this.overSince === null) this.overSince = now;
    if (order < 0 || now - this.wokeAt < TurboJudgeTurn.FROZEN_MS) return false;
    return now - this.overSince >= TurboJudgeTurn.waitOf(order);
  }

  static waitOf(order: number): number {
    return order === 0 ? 0 : TurboJudgeTurn.HOST_SILENT_MS + (order - 1) * TurboJudgeTurn.NEXT_IN_LINE_MS;
  }
}
