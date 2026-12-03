interface EggScrambleMessage {
  readonly banner: string;
  readonly warning: boolean;
  readonly center: string;
}

class EggScrambleHudBuilder {
  private static readonly SPECTATOR_MESSAGE = "관전 중 · 다음 종목부터 함께해요";
  private static readonly CARRY_MESSAGE = "알을 들었어요! 내 둥지로 가져가요 · 대시는 못 써요";
  private static readonly GOLD_CARRY_MESSAGE = "금알(3점)을 들었어요! 내 둥지로 가져가요 · 대시는 못 써요";
  private static readonly ROBBED_MESSAGE = "내 둥지가 털렸어요! 3초 동안은 더 못 털어요";
  private static readonly LAST_SECONDS_MESSAGE = "10초 남았어요!";
  private static readonly FINISH_TEXT = "끝!";
  private static readonly LAST_SECONDS_MS = 10000;

  constructor(private readonly localId: string, private readonly match: EggScrambleMatch) {}

  build(now: number): HudModel {
    const board = this.match.board;
    const mine = this.match.arena.get(this.localId);
    const ids = this.match.arena.ids();
    const message = this.messageFor(now, mine !== null);
    const field = board.fieldEggs();
    return {
      rows: this.match.arena.all().slice().sort((a, b) => board.scoreOf(b.runner.id) - board.scoreOf(a.runner.id)).map((contestant) => this.rowOf(contestant)),
      summary: mine ? "내 점수 " + board.scoreOf(this.localId) + "점 · " + EggScrambleStandings.rankOf(board, ids, this.localId) + "위" : "알 모으기 관전 중",
      clock: this.clockText(now),
      footer: "맵 위 알 " + field.length + "개 · 금알 " + field.filter((egg) => egg.isGold()).length + "개",
      viewTargets: [],
      viewingId: null,
      cooldowns: mine ? [{ action: "dash", label: "대시", left: board.isCarrying(this.localId) ? 1 : mine.runner.dashCooldownLeft(now) }] : [],
      bannerHtml: message.banner,
      bannerWarning: message.warning,
      centerText: message.center,
      spectateButton: false
    };
  }

  private clockText(now: number): string {
    const left = Math.ceil(this.match.timeLeftMs(now) / 1000);
    return Math.floor(left / 60) + ":" + ("0" + (left % 60)).slice(-2);
  }

  private messageFor(now: number, playing: boolean): EggScrambleMessage {
    const startAt = this.match.startAt;
    if (now < startAt) return { banner: "", warning: false, center: String(Math.ceil((startAt - now) / 1000)) };
    if (this.match.timeLeftMs(now) <= 0) return { banner: "", warning: false, center: EggScrambleHudBuilder.FINISH_TEXT };
    if (!playing) return { banner: EggScrambleHudBuilder.SPECTATOR_MESSAGE, warning: false, center: "" };
    const carried = this.match.board.carriedBy(this.localId);
    if (carried) return { banner: carried.isGold() ? EggScrambleHudBuilder.GOLD_CARRY_MESSAGE : EggScrambleHudBuilder.CARRY_MESSAGE, warning: false, center: "" };
    const nest = this.match.board.nest(this.localId);
    if (nest && nest.isProtected(now)) return { banner: EggScrambleHudBuilder.ROBBED_MESSAGE, warning: true, center: "" };
    if (this.match.timeLeftMs(now) <= EggScrambleHudBuilder.LAST_SECONDS_MS) return { banner: EggScrambleHudBuilder.LAST_SECONDS_MESSAGE, warning: true, center: "" };
    return { banner: "", warning: false, center: "" };
  }

  private rowOf(contestant: EggScrambleContestant): HudRow {
    const participant = contestant.runner.participant;
    const board = this.match.board;
    const carried = board.carriedBy(participant.id);
    const departed = this.match.arena.isDeparted(participant.id) ? " (나감)" : "";
    return {
      id: participant.id,
      nick: participant.nick,
      slot: participant.slot,
      ai: participant.ai,
      dead: false,
      detail: board.scoreOf(participant.id) + "점" + (carried ? (carried.isGold() ? " · 금알" : " · 알") : "") + departed
    };
  }
}

class EggScrambleGame extends MiniGame implements EggScrambleWireTarget, EggScrambleOutlet {
  private readonly match: EggScrambleMatch;
  private readonly stage: EggScrambleStage;
  private readonly wire: EggScrambleWire;
  private readonly hudBuilder: EggScrambleHudBuilder;
  private readonly handlers: Readonly<Record<string, (key: string, value: unknown) => void>>;
  private lastPositionAt = 0;
  private concluded = false;

  constructor(context: MiniGameContext, assets: EggScrambleAssets) {
    super(context);
    this.wire = new EggScrambleWire(context.wire);
    this.match = new EggScrambleMatch(context.seed, context.startAt, context.participants, context.localId, context.movement, context.host, new MathRandomSource(), this);
    this.stage = new EggScrambleStage(context.libs, context.page, context.env, assets, context.characters, this.match, context.looks, context.localId);
    this.hudBuilder = new EggScrambleHudBuilder(context.localId, this.match);
    this.handlers = EggScrambleWire.handlers(this);
  }

  streams(): readonly WireStream[] {
    return EggScrambleWire.streams();
  }

  controls(): ControlSpec {
    return {
      stick: true,
      buttons: [{ action: "dash", label: "대시", codes: ["KeyK", "Space"], color: "rgba(76, 141, 255, .8)", rightPx: 28, bottomPx: 40 }]
    };
  }

  startAt(): number {
    return this.context.startAt;
  }

  tick(dt: number, draw: boolean): void {
    const now = this.context.clock.now();
    this.match.advance(dt, now);
    if (now >= this.context.startAt && this.match.timeLeftMs(now) > 0) this.publishPositions(now);
    if (!draw) return;
    this.stage.cameraRig.place();
    this.stage.draw(this.context.render, now, dt);
  }

  perform(action: string): void {
    const now = this.context.clock.now();
    const mine = this.match.arena.get(this.context.localId);
    if (action !== "dash" || !mine || now < this.context.startAt || this.match.timeLeftMs(now) <= 0) return;
    const axis = this.context.movement.axis();
    mine.runner.tryDash(now, axis.x, axis.z, this.match.board.isCarrying(this.context.localId));
  }

  spectateNext(): void {
    return;
  }

  receive(stream: string, key: string, value: unknown): void {
    const handler = this.handlers[stream];
    if (handler) handler(key, value);
  }

  receivePosition(key: string, value: unknown): void {
    const contestant = this.match.arena.get(key);
    const snapshot = EggScramblePositionCodec.decode(value);
    if (contestant && snapshot && !contestant.driver.simulatesHere()) contestant.runner.observe(snapshot);
  }

  receiveBoard(value: unknown): void {
    EggScrambleStateCodec.apply(this.match.board, value);
  }

  publishBoard(board: EggScrambleBoard): void {
    this.wire.publishBoard(board);
  }

  playerDeparted(id: string): void {
    if (this.concluded || id === this.context.localId) return;
    if (this.match.arena.markDeparted(id)) this.match.referee.departed(id, this.context.clock.now());
  }

  isOver(): boolean {
    return this.match.isOver(this.context.clock.now());
  }

  ranking(): RankEntry[] {
    return this.match.ranking();
  }

  resultNotes(): Record<string, string> {
    const notes: Record<string, string> = {};
    this.match.arena.ids().forEach((id) => { notes[id] = "알 " + this.match.board.eggCountOf(id) + "개"; });
    return notes;
  }

  hud(now: number): HudModel {
    return this.hudBuilder.build(now);
  }

  conclude(): void {
    this.concluded = true;
  }

  dispose(): void {
    this.concluded = true;
    this.stage.dispose();
  }

  private publishPositions(now: number): void {
    if (now - this.lastPositionAt < CollectionNetPace.positionMs()) return;
    this.lastPositionAt = now;
    const values: Record<string, string> = {};
    let count = 0;
    this.match.arena.all().forEach((contestant) => {
      if (!contestant.driver.simulatesHere()) return;
      values[contestant.runner.id] = EggScramblePositionCodec.encode(contestant.runner, now);
      count++;
    });
    if (count > 0) this.wire.publishPositions(values);
  }
}

class EggScrambleBackdrop extends GameBackdrop {
  private static readonly DEMO_NAMES: readonly string[] = ["코코", "모모", "보리", "두부", "별이", "구름"];
  private static readonly START_DELAY_MS = 300;

  private readonly page = new Page();
  private readonly random = new MathRandomSource();
  private match: EggScrambleMatch;
  private stage: EggScrambleStage;

  constructor(private readonly context: BackdropContext, private readonly assets: EggScrambleAssets, private readonly characters: CharacterSet) {
    super();
    this.match = this.createMatch();
    this.stage = this.createStage();
  }

  render(dt: number): void {
    const now = this.context.clock.now();
    this.match.advance(Math.min(dt, 0.05), now);
    this.stage.cameraRig.showcase(dt);
    this.stage.draw(this.context.render, now, dt);
    if (this.match.isOver(now)) this.restart();
  }

  dispose(): void {
    this.stage.dispose();
  }

  private restart(): void {
    this.stage.dispose();
    this.match = this.createMatch();
    this.stage = this.createStage();
  }

  private createMatch(): EggScrambleMatch {
    const participants: MatchParticipant[] = EggScrambleBackdrop.DEMO_NAMES.map((nick, slot) => ({ id: "demo" + slot, nick, ai: true, slot }));
    const still: MovementSource = { axis: () => ({ x: 0, z: 0 }) };
    const seed = Math.floor(this.random.next() * 1e9);
    return new EggScrambleMatch(seed, this.context.clock.now() + EggScrambleBackdrop.START_DELAY_MS, participants, "", still, { isHost: () => true }, this.random, new EggScrambleSilentOutlet());
  }

  private createStage(): EggScrambleStage {
    const looks = new Map<string, CharacterLook>();
    this.match.arena.ids().forEach((id) => looks.set(id, CharacterLooks.random()));
    return new EggScrambleStage(this.context.libs, this.page, this.context.env, this.assets, this.characters, this.match, looks, "");
  }
}

class EggScrambleDefinition extends GameDefinition {
  readonly id = "eggscramble";
  readonly title = "알 모으기";
  readonly summary = "가운데에서 알을 주워 내 둥지로 나르고, 남의 둥지도 털어 오는 농장 개인전";
  readonly keyHelp: readonly KeyHelp[] = [
    { keys: ["W", "A", "S", "D", "↑", "←", "↓", "→"], text: "이동" },
    { keys: ["K", "스페이스"], text: "대시 · 쿨타임 4초 · 알을 들면 못 씀" },
    { keys: ["태블릿"], text: "왼쪽 아래 조이스틱으로 이동, 오른쪽 아래 버튼으로 대시" }
  ];
  readonly rules: readonly string[] = [
    "알은 <b>맵 가운데</b>에 나와요. 닿으면 저절로 주워요. <b>한 번에 하나</b>만 들 수 있고, 들면 조금 느려져요.",
    "알을 <b>내 둥지</b>로 가져가면 점수! 보통 알은 <b>1점</b>, 반짝이는 <b>금알은 3점</b>이에요. 둥지는 알 2개를 가지고 시작해요.",
    "<b>남의 둥지</b>에 닿으면 알 하나를 훔쳐 와요. 1점 알이 있으면 1점 알부터, 금알만 남았을 때만 금알을 가져가요. 털린 둥지는 <b>3초</b> 동안 방패로 지켜져요.",
    "알을 안 든 사람이 <b>대시</b>로 알 든 사람과 부딪히면 그 알이 튕겨 나가요. 알을 든 사람은 대시를 못 써요.",
    "<b>60초</b>가 끝났을 때 둥지 점수가 많은 순서로 순위가 정해져요."
  ];

  private readonly assets: EggScrambleAssets;

  constructor(libs: ThreeLibs, private readonly characters: CharacterAssets, private readonly factory: CharacterModelFactory) {
    super();
    this.assets = new EggScrambleAssets(libs);
  }

  preload(): Promise<void> {
    return this.assets.load();
  }

  create(context: MiniGameContext): MiniGame {
    return new EggScrambleGame(context, this.assets);
  }

  createBackdrop(context: BackdropContext): GameBackdrop {
    return new EggScrambleBackdrop(context, this.assets, { assets: this.characters, factory: this.factory });
  }
}
