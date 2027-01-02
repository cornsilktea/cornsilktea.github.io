class PhRoomPaths {
  static readonly GAME = "prophide";
  static readonly ROOMS = "prophide/rooms";
  static readonly PARTIES = "prophide/parties";
  static readonly QUEUE = "matchQueue/prophide";
  static readonly ROUTES = "games/48.prop-hide/lan-routes.json";

  static room(code: string): string { return PhRoomPaths.ROOMS + "/" + code; }
  static log(code: string, matchId: number, index: number): string { return PhRoomPaths.room(code) + "/log/m" + matchId + "/" + index; }
  static state(code: string, playerId: string): string { return PhRoomPaths.room(code) + "/st/" + playerId; }
  static press(code: string, playerId: string): string { return PhRoomPaths.room(code) + "/in/" + playerId; }
}

interface PhLink {
  readonly mySeat: number;
  readonly host: boolean;
  time(): number;
  sendEvent(index: number, event: PhEvent): void;
  sendPress(press: PhPress): void;
}

class PhPracticeLink implements PhLink {
  readonly host = true;
  private readonly startedAt: number;

  constructor(readonly mySeat: number, private readonly clock: () => number) { this.startedAt = clock() + PhBalance.INTRO_SECONDS; }

  time(): number { return this.clock() - this.startedAt; }
  sendEvent(): void { return; }
  sendPress(): void { return; }
}

class PhCourt implements PhPoseSource {
  readonly match: PhMatch;
  private readonly referee: PhReferee | null;
  private readonly crew: PhBotCrew | null;
  private readonly gliders = new Map<number, PhGlider>();
  private readonly walkers = new Map<number, PhWalker>();
  private readonly gather = new PhGather();
  hold: PhHold | null = null;
  onEvent: (event: PhEvent) => void = () => undefined;

  constructor(readonly record: PhMatchRecord, private readonly link: PhLink, mansion: PhMansion) {
    this.match = new PhMatch(record, this, mansion);
    this.match.onEvent = (event) => this.happened(event);
    this.referee = link.host ? new PhReferee(this.match, (event) => link.sendEvent(this.match.events.length - 1, event)) : null;
    const seat = link.mySeat >= 0 ? this.match.seats[link.mySeat] : null;
    if (seat && seat.role === "hunter") this.walkers.set(seat.index, new PhWalker(this.match, seat));
    if (seat && seat.role === "hider") this.gliders.set(seat.index, new PhGlider(this.match, seat));
    this.crew = link.host ? new PhBotCrew(this.match, (index, press, time) => this.judge(index, press, time), record.seed) : null;
  }

  seatPose(seat: number): PhPose | null {
    const mine = this.walkers.get(seat) || this.gliders.get(seat);
    return mine ? mine.pose : this.crew ? this.crew.pose(seat) : null;
  }

  private judge(seat: number, press: PhPress, time: number): void { if (this.referee) this.referee.press(seat, press, time); }

  private happened(event: PhEvent): void {
    if (event.k === "morph") {
      const glider = this.gliders.get(event.s);
      if (glider) glider.refit();
      if (this.crew) this.crew.refit(event.s);
    }
    if (event.k === "back") this.settleBack(event.s);
    this.onEvent(event);
  }

  private settleBack(index: number): void {
    const pose = this.match.bodies[this.match.seats[index].body].pose, glider = this.gliders.get(index);
    if (glider) glider.warp(pose);
    if (this.crew) this.crew.warp(index, pose, this.link.time());
  }

  press(press: PhPress): void {
    if (this.referee) this.referee.press(this.link.mySeat, press, this.link.time());
    else this.link.sendPress(press);
  }

  advance(time: number, dt: number, dx: number, dz: number): void {
    const match = this.match;
    if (match.winner) return;
    const steps = Math.max(1, Math.ceil(dt / 0.034)), part = dt / steps;
    for (let k = 1; k <= steps && !match.winner; k++) {
      const at = time - dt + part * k;
      match.refresh(at);
      this.steer(at, part, dx, dz);
      if (this.crew) this.crew.tick(at, part);
      this.hold = this.holding(at);
      if (this.referee) this.referee.tick(at);
    }
    match.refresh(time);
  }

  private holding(time: number): PhHold | null {
    const seat = this.link.mySeat < 0 ? null : this.match.seats[this.link.mySeat];
    return seat && seat.role === "hider" ? this.gather.track(this.match, seat, time) : null;
  }

  private steer(time: number, dt: number, dx: number, dz: number): void {
    const seat = this.link.mySeat < 0 ? null : this.match.seats[this.link.mySeat];
    if (!seat || time < 0) return;
    const walker = this.walkers.get(seat.index), glider = this.gliders.get(seat.index);
    if (walker) { if (time < PhBalance.HIDE_SECONDS || time < seat.stunUntil) walker.stop(); else walker.step(dx, dz, dt); }
    if (glider && seat.alive) glider.step(dx, dz, dt);
  }
}
