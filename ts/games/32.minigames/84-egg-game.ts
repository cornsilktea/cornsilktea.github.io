class EggScrambleWorld {
  readonly grid: EggScrambleHexGrid;
  readonly obstacles: EggScrambleObstacles;
  readonly collision: EggScrambleCollision;
  readonly path: EggScrambleHexPath;
  readonly board: EggScrambleBoard;
  readonly arena: EggScrambleArena;
  readonly plan: EggScrambleSpawnPlan;
  readonly spawner: EggScrambleSpawner;
  readonly bounce: EggScrambleBounce;

  constructor(participants: readonly MatchParticipant[], seed: number, drivers: EggScrambleDriverFactory) {
    this.grid = new EggScrambleHexGrid(EggScrambleRules.RINGS, EggScrambleRules.TILE_RADIUS);
    this.obstacles = new EggScrambleObstacles(this.grid);
    this.collision = new EggScrambleCollision(this.grid, this.obstacles);
    this.path = new EggScrambleHexPath(this.grid, this.obstacles, this.collision);
    this.arena = new EggScrambleArena(participants, this.grid, this.collision, seed, drivers);
    this.board = new EggScrambleBoard(this.arena.ids());
    this.plan = new EggScrambleSpawnPlan(seed);
    this.spawner = new EggScrambleSpawner(this.grid, this.obstacles, seed);
    this.bounce = new EggScrambleBounce(this.collision, seed);
    this.spawner.placeStart(this.board);
  }

  nestSpots(): EggScrambleSpot[] {
    return this.arena.all().map((contestant) => this.arena.nestSpot(contestant.runner.id) as EggScrambleSpot);
  }

  situation(now: number): EggScrambleSituation {
    return { now, board: this.board, arena: this.arena, path: this.path };
  }

  advance(dt: number, now: number): void {
    this.arena.all().forEach((contestant) => contestant.runner.setCarrying(this.board.carriedBy(contestant.runner.id) !== null));
    const situation = this.situation(now);
    this.arena.all().forEach((contestant) => contestant.driver.advance(contestant.runner, dt, situation));
  }
}

interface EggScrambleMessage {
  readonly banner: string;
  readonly center: string;
}

class EggScrambleHudBuilder {
  private static readonly SPECTATOR_MESSAGE = "관전 중 · 다음 종목부터 함께해요";
  private static readonly CARRY_MESSAGE = "알을 들고 있어요! 내 둥지로 가요";
  private static readonly HINT_MESSAGE = "가운데 알을 주워 내 둥지에 넣어요 · 남의 둥지에서 알을 훔쳐요";
  private static readonly HINT_MS = 6000;
  private static readonly URGENT_MS = 10000;

  constructor(private readonly localId: string, private readonly startAt: number, private readonly world: EggScrambleWorld) {}

  build(now: number): HudModel {
    const board = this.world.board;
    const arena = this.world.arena;
    const ids = arena.ids();
    const started = now >= this.startAt;
    const leftMs = Math.max(0, this.startAt + EggScrambleRules.GAME_MS - now);
    const message = this.messageFor(now, started, leftMs);
    const mine = arena.get(this.localId);
    const field = board.field();
    return {
      rows: arena.all()
        .map((contestant) => this.rowOf(contestant, board))
        .sort((a, b) => board.scoreOf(b.id) - board.scoreOf(a.id)),
      summary: mine ? "내 점수 " + board.scoreOf(this.localId) + "점 (" + EggScrambleStandings.rankOf(board, ids, this.localId) + "위)" : "알 모으기",
      clock: started ? Math.floor(Math.ceil(leftMs / 1000) / 60) + ":" + ("0" + (Math.ceil(leftMs / 1000) % 60)).slice(-2) : "1:00",
      footer: "맵 위 알 " + field.length + "개" + (field.some((egg) => egg.isGold()) ? " · 금알 있음" : ""),
      viewTargets: [],
      viewingId: null,
      cooldowns: mine ? [{ action: "dash", label: "대시", left: mine.runner.dashCooldownLeft(now) }] : [],
      bannerHtml: message.banner,
      bannerWarning: false,
      centerText: message.center,
      spectateButton: false
    };
  }

  private messageFor(now: number, started: boolean, leftMs: number): EggScrambleMessage {
    if (!started) {
      const left = this.startAt - now;
      return { banner: "", center: left > 0 ? String(Math.ceil(left / 1000)) : "" };
    }
    const mine = this.world.arena.get(this.localId);
    if (!mine) return { banner: EggScrambleHudBuilder.SPECTATOR_MESSAGE, center: "" };
    if (mine.runner.carrying) return { banner: EggScrambleHudBuilder.CARRY_MESSAGE, center: "" };
    if (leftMs <= EggScrambleHudBuilder.URGENT_MS && leftMs > 0) return { banner: "", center: String(Math.ceil(leftMs / 1000)) };
    if (now - this.startAt < EggScrambleHudBuilder.HINT_MS) return { banner: EggScrambleHudBuilder.HINT_MESSAGE, center: "" };
    return { banner: "", center: "" };
  }

  private rowOf(contestant: EggScrambleContestant, board: EggScrambleBoard): HudRow {
    const runner = contestant.runner;
    const participant = runner.participant;
    return {
      id: runner.id,
      nick: participant.nick,
      slot: participant.slot,
      ai: participant.ai,
      dead: false,
      detail: board.scoreOf(runner.id) + "점" + (runner.carrying ? " · 운반" : "")
    };
  }
}

class EggScrambleGame extends MiniGame implements EggScrambleWireTarget, EggScrambleOutlet {
  private readonly stage: EggScrambleScene;
  private readonly camera: EggScrambleCamera;
  private readonly world: EggScrambleWorld;
  private readonly wire: EggScrambleWire;
  private readonly referee: EggScrambleReferee;
  private readonly map: EggScrambleMapView;
  private readonly views: EggScrambleRunnerViews;
  private readonly eggViews: EggScrambleEggViews;
  private readonly nestViews: EggScrambleNestViews;
  private readonly hudBuilder: EggScrambleHudBuilder;
  private readonly handlers: Readonly<Record<string, (key: string, value: unknown) => void>>;
  private lastPositionAt = 0;
  private concluded = false;

  constructor(context: MiniGameContext, assets: EggScrambleAssets) {
    super(context);
    this.stage = new EggScrambleScene(context.libs);
    this.camera = new EggScrambleCamera(this.stage.camera, context.env);
    this.world = new EggScrambleWorld(context.participants, context.seed, new EggScrambleDriverFactory(context.localId, context.movement, context.host, new MathRandomSource()));
    this.wire = new EggScrambleWire(context.wire);
    this.referee = new EggScrambleReferee(context.host, context.startAt, this.world.arena, this.world.board, this.world.plan, this.world.spawner, this.world.bounce, this);
    this.map = new EggScrambleMapView(context.libs, assets, this.stage.world, this.world.grid, this.world.obstacles, this.world.nestSpots());
    const kit = new FighterViewKit(context.libs, context.page, new NameTagFactory(context.libs, context.page));
    this.views = new EggScrambleRunnerViews(kit, context.characters.factory, context.characters.assets, this.stage.world);
    this.views.build(this.world.arena, context.looks);
    this.eggViews = new EggScrambleEggViews(context.libs, this.stage.world);
    this.nestViews = new EggScrambleNestViews(context.libs, this.stage.world, context.page);
    this.nestViews.build(this.world.arena, context.localId);
    this.hudBuilder = new EggScrambleHudBuilder(context.localId, context.startAt, this.world);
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
    if (now >= this.context.startAt && now < this.context.startAt + EggScrambleRules.GAME_MS + EggScrambleRules.END_GRACE_MS) {
      this.world.advance(dt, now);
      this.publishPositions(now);
    }
    this.referee.step(now);
    if (draw) this.draw(now, dt);
  }

  perform(action: string): void {
    const now = this.context.clock.now();
    const mine = this.world.arena.get(this.context.localId);
    if (action !== "dash" || !mine || now < this.context.startAt || now >= this.context.startAt + EggScrambleRules.GAME_MS) return;
    const axis = this.context.movement.axis();
    mine.runner.tryDash(now, axis.x, axis.z);
  }

  spectateNext(): void {
    return;
  }

  receive(stream: string, key: string, value: unknown): void {
    const handler = this.handlers[stream];
    if (handler) handler(key, value);
  }

  receivePosition(key: string, value: unknown): void {
    const contestant = this.world.arena.get(key);
    const snapshot = EggScramblePositionCodec.decode(value);
    if (contestant && snapshot && !contestant.driver.simulatesHere()) contestant.runner.observe(snapshot);
  }

  receiveBoard(value: unknown): void {
    EggScrambleStateCodec.apply(this.world.board, value);
  }

  publishBoard(): void {
    this.wire.publishBoard(this.world.board);
  }

  playerDeparted(id: string): void {
    if (this.concluded) return;
    this.referee.departed(id, this.context.clock.now());
  }

  isOver(): boolean {
    return this.context.clock.now() >= this.context.startAt + EggScrambleRules.GAME_MS + EggScrambleRules.END_GRACE_MS;
  }

  ranking(): RankEntry[] {
    return EggScrambleStandings.ranking(this.world.board, this.world.arena.ids());
  }

  resultNotes(): Record<string, string> {
    const notes: Record<string, string> = {};
    this.world.arena.ids().forEach((id) => {
      const gold = this.world.board.goldOf(id);
      notes[id] = "알 " + this.world.board.eggCountOf(id) + "개" + (gold > 0 ? " (금알 " + gold + ")" : "");
    });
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
    this.views.clear();
    this.eggViews.dispose();
    this.nestViews.dispose();
    this.map.dispose();
    this.stage.releaseMaterials();
  }

  private publishPositions(now: number): void {
    if (now - this.lastPositionAt < CollectionNetPace.positionMs()) return;
    this.lastPositionAt = now;
    const values: Record<string, string> = {};
    let count = 0;
    this.world.arena.all().forEach((contestant) => {
      if (!contestant.driver.simulatesHere()) return;
      values[contestant.runner.id] = EggScramblePositionCodec.encode(contestant.runner, now);
      count++;
    });
    if (count > 0) this.wire.publishPositions(values);
  }

  private draw(now: number, dt: number): void {
    this.views.update(this.world.arena, now, dt);
    this.eggViews.update(this.world.board, this.world.arena, now);
    this.nestViews.update(this.world.board, now);
    this.camera.place();
    this.context.render.render(this.stage.scene, this.stage.camera);
  }
}

class EggScrambleDemoPlayers {
  private static readonly NAMES: readonly string[] = ["코코", "모모", "보리", "두부", "별이", "구름"];

  static build(): MatchParticipant[] {
    return EggScrambleDemoPlayers.NAMES.map((nick, slot) => ({ id: "demo" + slot, nick, ai: true, slot }));
  }
}

class EggScrambleBackdrop extends GameBackdrop {
  private static readonly ALWAYS_HOST: HostGate = { isHost: () => true };
  private static readonly NO_MOVEMENT: MovementSource = { axis: () => ({ x: 0, z: 0 }) };
  private static readonly START_LEAD_MS = 100;

  private readonly page = new Page();
  private readonly stage: EggScrambleScene;
  private readonly camera: EggScrambleCamera;
  private readonly participants = EggScrambleDemoPlayers.build();
  private readonly views: EggScrambleRunnerViews;
  private readonly eggViews: EggScrambleEggViews;
  private readonly nestViews: EggScrambleNestViews;
  private map: EggScrambleMapView;
  private world: EggScrambleWorld;
  private referee: EggScrambleReferee;
  private startAt = 0;

  constructor(private readonly context: BackdropContext, private readonly assets: EggScrambleAssets, private readonly characters: CharacterSet) {
    super();
    this.stage = new EggScrambleScene(context.libs);
    this.camera = new EggScrambleCamera(this.stage.camera, context.env);
    const kit = new FighterViewKit(context.libs, this.page, new NameTagFactory(context.libs, this.page));
    this.views = new EggScrambleRunnerViews(kit, characters.factory, characters.assets, this.stage.world);
    this.eggViews = new EggScrambleEggViews(context.libs, this.stage.world);
    this.nestViews = new EggScrambleNestViews(context.libs, this.stage.world, this.page);
    this.world = this.newWorld();
    this.referee = this.newReferee();
    this.map = new EggScrambleMapView(context.libs, assets, this.stage.world, this.world.grid, this.world.obstacles, this.world.nestSpots());
    this.views.build(this.world.arena, new Map());
    this.nestViews.build(this.world.arena, "");
  }

  render(dt: number): void {
    const now = this.context.clock.now();
    if (now >= this.startAt + EggScrambleRules.GAME_MS) this.restart();
    this.world.advance(dt, now);
    this.referee.step(now);
    this.views.update(this.world.arena, now, dt);
    this.eggViews.update(this.world.board, this.world.arena, now);
    this.nestViews.update(this.world.board, now);
    this.camera.showcase(dt);
    this.context.render.render(this.stage.scene, this.stage.camera);
  }

  dispose(): void {
    this.views.clear();
    this.eggViews.dispose();
    this.nestViews.dispose();
    this.map.dispose();
    this.stage.releaseMaterials();
  }

  private newWorld(): EggScrambleWorld {
    const seed = this.context.clock.now() % 1000003;
    return new EggScrambleWorld(this.participants, seed, new EggScrambleDriverFactory("", EggScrambleBackdrop.NO_MOVEMENT, EggScrambleBackdrop.ALWAYS_HOST, new MathRandomSource()));
  }

  private newReferee(): EggScrambleReferee {
    this.startAt = this.context.clock.now() - EggScrambleBackdrop.START_LEAD_MS;
    return new EggScrambleReferee(EggScrambleBackdrop.ALWAYS_HOST, this.startAt, this.world.arena, this.world.board, this.world.plan, this.world.spawner, this.world.bounce, { publishBoard: () => undefined });
  }

  private restart(): void {
    this.world = this.newWorld();
    this.referee = this.newReferee();
    this.views.build(this.world.arena, new Map());
    this.nestViews.build(this.world.arena, "");
  }
}

class EggScrambleDefinition extends GameDefinition {
  readonly id = "eggscramble";
  readonly title = "알 모으기";
  readonly summary = "알을 날라 내 둥지에 모으고 남의 둥지에서 훔치는 1분 개인전";
  readonly keyHelp: readonly KeyHelp[] = [
    { keys: ["W", "A", "S", "D", "↑", "←", "↓", "→"], text: "이동" },
    { keys: ["K", "스페이스"], text: "대시 · 쿨타임 4초 · 알을 들면 못 써요" },
    { keys: ["태블릿"], text: "왼쪽 화면을 눌러 끌면 조이스틱, 오른쪽 아래 버튼으로 대시" }
  ];
  readonly rules: readonly string[] = [
    "맵 가운데에 <b>알</b>이 나타나요. 알은 한 번에 <b>하나</b>만 들 수 있고, 들면 조금 느려져요. 내 <b>둥지</b>에 넣으면 점수가 돼요. 보통 알은 1점, <b>금알은 3점</b>이에요.",
    "<b>남의 둥지</b>에 닿으면 알을 하나 훔쳐 와요. 1점짜리 알이 있으면 그것부터 가져오고, <b>금알만 남았을 때만</b> 금알을 가져와요. 빼앗긴 둥지는 3초 동안 지켜져요.",
    "<b>알을 안 든 사람</b>만 <b>대시</b>할 수 있어요. 알을 든 사람에게 대시로 부딪히면 알이 <b>튕겨 나가요</b>. 알을 든 사람은 대시할 수 없어요.",
    "알은 계속 새로 나타나요. 60초 뒤 <b>둥지의 알 점수가 높은 순서</b>로 순위가 정해져요. 맵 곳곳의 건초더미·집·풍차는 뚫을 수 없어요."
  ];

  private readonly assets: EggScrambleAssets;

  constructor(private readonly libs: ThreeLibs, private readonly characters: CharacterAssets, private readonly factory: CharacterModelFactory) {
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
