type ChessSlot = { readonly kind: "board" | "bench"; readonly spot: number };
type ChessDropTarget = ChessSlot | { readonly kind: "sell" } | null;

class ChessSoloBoot {
  readonly lab: ChessLabBoot | null = null;
  private readonly three: ThreeBoot<ChessLabStep, ChessSoloApp> | null = null;

  constructor(importer: () => Promise<ThreeLibs>) {
    if (/[?&]lab\b/.test(location.search)) {
      document.body.classList.add("lab");
      this.lab = new ChessLabBoot(importer);
      return;
    }
    const gauge = ChessLabLoading.gauge();
    this.three = new ThreeBoot(gauge, "library", importer, (libs) => new ChessSoloApp(libs, gauge));
  }

  get app(): ChessSoloApp | null { return this.three ? this.three.started : null; }
}

class ChessCardStudio extends CharacterPortraitStudio {
  static readonly CARD_SIZE = 256;
  static readonly BODY_HALF = 0.56;
  static readonly LIFT = 0.04;

  constructor(private readonly cardThree: ThreeModule, renderer: Three<"WebGLRenderer">) {
    super(cardThree, renderer, ChessCardStudio.CARD_SIZE);
  }

  protected frame(root: Three<"Object3D">, camera: Three<"PerspectiveCamera">): void {
    const box = new this.cardThree.Box3().setFromObject(root), size = box.getSize(new this.cardThree.Vector3()), S = ChessCardStudio;
    const focus = box.getCenter(new this.cardThree.Vector3());
    const distance = size.y * S.BODY_HALF / Math.tan(CharacterPortraitStudio.FOV / 2 * Math.PI / 180) + size.z * 0.5;
    camera.position.set(focus.x, focus.y + size.y * S.LIFT, focus.z + distance);
    camera.lookAt(focus);
  }
}

class ChessCardPose {
  static readonly TURN = -0.45;
  static readonly MOMENT = 0.3;

  constructor(private readonly THREE: ThreeModule, private readonly kit: ArenaFighterKit) {}

  apply(model: Three<"Object3D">, look: ChessUnitLook): Three<"Object3D"> {
    const clip = (look.large ? this.kit.largeClips : this.kit.clips)[ChessModelMap.IDLE];
    model.rotation.y = ChessCardPose.TURN;
    if (clip) {
      const mixer = new this.THREE.AnimationMixer(model);
      mixer.clipAction(clip).play();
      mixer.update(ChessCardPose.MOMENT);
    }
    model.updateMatrixWorld(true);
    return model;
  }
}

class ChessUnitFaces {
  private readonly faces = new Map<ChessUnitId, string>();
  private readonly arts = new Map<ChessUnitId, string>();

  constructor(libs: ThreeLibs, kit: ArenaFighterKit, studio: CharacterPortraitStudio, cards: ChessCardStudio) {
    const pose = new ChessCardPose(libs.THREE, kit);
    for (const id of ChessUnitBook.IDS) {
      const look = ChessModelMap.lookOf(id);
      const make = (): Three<"Object3D"> => libs.SkeletonUtils.clone(kit.chars[look.model]);
      this.faces.set(id, studio.shoot("unit-" + id, make) || "");
      this.arts.set(id, cards.shoot("card-" + id, () => pose.apply(make(), look)) || "");
    }
  }

  of(id: ChessUnitId): string {
    return this.faces.get(id) || "";
  }

  art(id: ChessUnitId): string {
    return this.arts.get(id) || this.of(id);
  }
}

class ChessSoloWorld {
  static readonly LOOK_COUNT = 4;
  readonly stage: ChessLabStage;
  readonly quality: ChessLabQuality;
  shelf!: ChessPieceShelf;
  fx!: ChessFxDirector;
  bars!: ChessBarBatch;
  foeBars!: ChessBarBatch;
  prepBars!: ChessBarBatch;
  rankUp!: ChessRankUpFx;
  finisher!: ChessFinisherFx;
  players!: ChessLabPlayers;
  faces!: ChessUnitFaces;
  replay!: ChessReplay;
  backdrop!: ChessLoopReplay;
  readonly soloLooks: CharacterLook[] = [];
  playing = false;

  constructor(private readonly libs: ThreeLibs, canvas: HTMLCanvasElement) {
    SinglePassMaterials.enable(libs.THREE);
    this.stage = new ChessLabStage(libs.THREE, canvas);
    const touch = matchMedia("(pointer: coarse)").matches;
    this.quality = new ChessLabQuality(this.stage.renderer, this.stage.sun, touch, () => true);
  }

  async build(gauge: LoadGauge<ChessLabStep>): Promise<void> {
    const THREE = this.libs.THREE, scene = this.stage.scene;
    void gauge.phase("models");
    const assets = new ChessAssetShelf(this.libs, gauge);
    await assets.load(ChessUnitBook.IDS);
    void gauge.phase("players");
    const characters = new CharacterAssets(this.libs);
    characters.onProgress = (p) => gauge.count("players", p);
    await characters.load();
    void gauge.phase("board");
    new ChessBoardView(this.libs, assets, scene);
    this.shelf = new ChessPieceShelf(this.libs, assets.kit, scene);
    this.shelf.stock(ChessUnitBook.IDS, 2, ChessLineup.MINIONS + 2, ChessLineup.TURRETS + 2);
    const host = new ChessFxHost(THREE, scene, this.stage.renderer, () => this.quality.pixelRatio <= 1 && this.quality.touch);
    this.fx = new ChessFxDirector(THREE, scene, host);
    this.bars = new ChessBarBatch(THREE, scene, this.stage.camera);
    this.prepBars = new ChessBarBatch(THREE, scene, this.stage.camera);
    this.foeBars = new ChessBarBatch(THREE, scene, this.stage.camera);
    this.rankUp = new ChessRankUpFx(THREE, scene);
    this.finisher = new ChessFinisherFx(THREE, scene);
    const studio = new CharacterPortraitStudio(THREE, this.stage.renderer);
    const looks = [new PlayerProfile().look];
    while (looks.length < ChessSoloWorld.LOOK_COUNT) looks.push(CharacterLooks.random());
    this.soloLooks.push(...looks);
    this.players = new ChessLabPlayers(this.libs, characters, scene, studio, looks);
    this.faces = new ChessUnitFaces(this.libs, assets.kit, studio, new ChessCardStudio(THREE, this.stage.renderer));
    void gauge.phase("warm");
    this.warm();
    this.replay = new ChessReplay(this.shelf, this.fx, this.bars);
    this.backdrop = new ChessLoopReplay(this.shelf, this.fx, this.bars);
    this.quality.restore();
  }

  private warm(): void {
    const scene = this.stage.scene, roots = [...this.fx.warmRoots(), ...this.rankUp.warmRoots()], views = this.shelf.all();
    roots.forEach((root, i) => { root.position.set((i % 6 - 2.5) * 120, 0, Math.floor(i / 6) * 120); scene.add(root); });
    views.forEach((view, i) => { view.root.visible = true; view.root.position.set((i % 10 - 4.5) * 90, 0, (Math.floor(i / 10) - 3) * 90); scene.add(view.root); });
    this.finisher.showForWarm();
    this.stage.draw();
    for (const root of roots) root.removeFromParent();
    for (const view of views) { view.root.visible = false; view.root.removeFromParent(); }
    this.rankUp.settle();
    this.finisher.settle();
  }
}

class ChessStatPreview {
  static readonly SEED = 1;
  private readonly byKey = new Map<number, ChessFighter>();

  get(key: number): ChessFighter | null {
    return this.byKey.get(key) ?? null;
  }

  refresh(p: ChessPlayer): void {
    this.byKey.clear();
    const board = p.board().sort((a, b) => a.spot - b.spot);
    const bench = p.pieces.filter((x) => x.zone === "bench");
    this.read(board, new ChessSquadSide(board.map((x) => ChessStatPreview.army(x, x.spot)), ""));
    this.read(bench, new ChessBenchSide(bench.map((x, i) => ChessStatPreview.army(x, i)), ""));
  }

  private read(pieces: readonly ChessPiece[], side: ChessSide): void {
    if (!pieces.length) return;
    const combat = new ChessCombat([side, new ChessBenchSide([], "")], ChessStatPreview.SEED);
    pieces.forEach((piece, i) => {
      const f = combat.fighters[i];
      if (f) this.byKey.set(piece.key, f);
    });
  }

  static army(piece: ChessPiece, cell: number): ChessArmyPiece {
    return { unit: piece.unit, star: piece.star, items: [...piece.items], cell };
  }
}

interface ChessPrepEntry {
  readonly view: ChessPieceView;
  readonly unit: ChessUnitId;
  readonly star: ChessStar;
  items: readonly ChessGearId[];
}

class ChessPrepBoard {
  static readonly PICKED = 0xD97B4F;
  static readonly LIFT = 34;
  static readonly STILL: ChessBarSource = { hp: 1, maxHp: 1, mana: 0, manaMax: 1, shield: 0, team: 0 };
  readonly preview = new ChessStatPreview();
  private readonly views = new Map<number, ChessPrepEntry>();
  private readonly rows: ChessBarRow[] = [];
  private now = 0;
  private dragKey = -1;

  constructor(private readonly shelf: ChessPieceShelf, private readonly bars: ChessBarBatch) {}

  protected spotFor(piece: ChessPiece): ChessWorldSpot {
    return ChessBoardGeometry.zoneSpot(piece.zone, piece.spot);
  }

  protected get facing(): number { return -Math.PI / 2; }

  protected get barTeam(): ChessTeam { return 0; }

  protected ringOf(piece: ChessPiece, selected: number): number {
    return piece.key === selected ? ChessPrepBoard.PICKED : ChessStarRank.RING[piece.star];
  }

  sync(p: ChessPlayer, selected: number, benchOnly: boolean): void {
    this.preview.refresh(p);
    const keep = new Set<number>();
    for (const piece of p.pieces) {
      if (piece.zone === "limbo" || (benchOnly && piece.zone === "board")) continue;
      keep.add(piece.key);
      const entry = this.entryOf(piece);
      if (!entry) continue;
      const spot = this.spotFor(piece);
      if (piece.key !== this.dragKey) entry.view.settle(spot);
      entry.view.face(this.facing);
      entry.view.tint(this.ringOf(piece, selected));
      entry.items = piece.items;
    }
    this.views.forEach((entry, key) => {
      if (keep.has(key)) return;
      this.shelf.give(entry.view);
      this.views.delete(key);
    });
    this.rows.length = 0;
    this.views.forEach((entry, key) => this.rows.push({ view: entry.view, fighter: this.preview.get(key) ?? ChessPrepBoard.STILL, stars: entry.star, items: entry.items }));
  }

  spotOf(key: number): ChessWorldSpot | null {
    const entry = this.views.get(key);
    return entry ? entry.view.spot : null;
  }

  carry(key: number, at: ChessWorldSpot | null): void {
    this.dragKey = at ? key : -1;
    const entry = this.views.get(key);
    if (entry && at) entry.view.lift(at, ChessPrepBoard.LIFT);
  }

  clear(): void {
    this.views.forEach((entry) => this.shelf.give(entry.view));
    this.views.clear();
    this.rows.length = 0;
    this.bars.draw(this.rows);
    this.dragKey = -1;
  }

  update(dt: number): void {
    this.now += dt;
    this.views.forEach((entry) => entry.view.update(dt, this.now));
    this.bars.draw(this.rows, this.barTeam);
  }

  private entryOf(piece: ChessPiece): ChessPrepEntry | null {
    const entry = this.views.get(piece.key);
    if (entry && entry.unit === piece.unit && entry.star === piece.star) return entry;
    if (entry) {
      this.shelf.give(entry.view);
      this.views.delete(piece.key);
    }
    const view = this.shelf.takeOrMake(piece.unit);
    if (!view) return null;
    view.enter(piece.key, 0, this.spotFor(piece), this.now);
    view.resize(ChessStarRank.size(piece.unit, piece.star));
    const made: ChessPrepEntry = { view, unit: piece.unit, star: piece.star, items: piece.items };
    this.views.set(piece.key, made);
    return made;
  }
}

class ChessFoeBenchBoard extends ChessPrepBoard {
  private shownKey = "";

  protected spotFor(piece: ChessPiece): ChessWorldSpot {
    return ChessBoardGeometry.foeBenchSpot(piece.spot);
  }

  protected get facing(): number { return Math.PI / 2; }

  protected get barTeam(): ChessTeam { return 1; }

  protected ringOf(): number {
    return ChessPalette.TEAM[1];
  }

  show(foe: ChessPlayer | null): void {
    if (!foe) {
      if (this.shownKey) this.clear();
      this.shownKey = "";
      return;
    }
    this.shownKey = foe.id;
    this.sync(foe, -1, true);
  }
}

class ChessGroundPicker {
  static readonly REACH = 0.62;
  private readonly ray: Three<"Raycaster">;
  private readonly plane: Three<"Plane">;
  private readonly hit: Three<"Vector3">;
  private readonly ndc: Three<"Vector2">;

  constructor(private readonly THREE: ThreeModule, private readonly camera: Three<"PerspectiveCamera">, private readonly canvas: HTMLCanvasElement) {
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.hit = new THREE.Vector3();
    this.ndc = new THREE.Vector2();
  }

  ground(x: number, y: number): ChessWorldSpot | null {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set((x - rect.left) / rect.width * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    return this.ray.ray.intersectPlane(this.plane, this.hit) ? { x: this.hit.x, z: this.hit.z } : null;
  }

  slot(x: number, y: number): ChessSlot | null {
    const at = this.ground(x, y);
    if (!at) return null;
    const G = ChessBoardGeometry;
    let best: ChessSlot | null = null, bestDistance = G.CELL * ChessGroundPicker.REACH;
    for (let cell = 0; cell < ChessHex.SIDE_CELLS; cell++) {
      const spot = G.spot(cell), d = Math.hypot(spot.x - at.x, spot.z - at.z);
      if (d < bestDistance) { bestDistance = d; best = { kind: "board", spot: cell }; }
    }
    for (let slot = 0; slot < ChessBalance.BENCH_SLOTS; slot++) {
      const spot = G.benchSpot(slot), d = Math.hypot(spot.x - at.x, spot.z - at.z);
      if (d < Math.min(bestDistance, G.BENCH_GAP * ChessGroundPicker.REACH)) { bestDistance = d; best = { kind: "bench", spot: slot }; }
    }
    return best;
  }
}

class ChessDragGhost {
  private readonly root = ChessDom.byId("dragGhost");

  show(html: HTMLElement | null, x: number, y: number): void {
    this.root.textContent = "";
    if (html) this.root.appendChild(html);
    this.root.hidden = !html;
    this.move(x, y);
  }

  move(x: number, y: number): void {
    this.root.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
  }

  hide(): void {
    this.root.hidden = true;
  }
}

interface ChessPointerHand {
  readonly id: number;
  readonly kind: "piece" | "gear";
  readonly key: number;
  readonly x0: number;
  readonly y0: number;
  moved: boolean;
}

class ChessPointerDesk {
  static readonly MOVE_PX = 8;
  private hand: ChessPointerHand | null = null;
  private readonly ghost = new ChessDragGhost();

  constructor(private readonly canvas: HTMLCanvasElement, private readonly picker: ChessGroundPicker, private readonly match: () => ChessSoloMatch | null) {
    canvas.addEventListener("pointerdown", (e) => this.downOnBoard(e));
    ChessDom.byId("invPanel").addEventListener("pointerdown", (e) => this.downOnGear(e));
    window.addEventListener("pointermove", (e) => this.move(e));
    window.addEventListener("pointerup", (e) => this.up(e));
    window.addEventListener("pointercancel", () => this.cancel());
  }

  private downOnBoard(e: PointerEvent): void {
    const m = this.match();
    if (!m || this.hand) return;
    const slot = this.picker.slot(e.clientX, e.clientY);
    if (!m.boardShown && (!slot || slot.kind === "board")) {
      m.tapFighter(this.picker.ground(e.clientX, e.clientY));
      return;
    }
    const piece = slot ? m.shown.at(slot.kind, slot.spot) : null;
    if (piece && m.canDrag(piece)) this.grab(e, "piece", piece.key);
    else if (piece) m.tapPiece(piece.key);
    else m.tapSlot(slot);
  }

  private downOnGear(e: PointerEvent): void {
    const m = this.match(), chip = (e.target as HTMLElement).closest<HTMLElement>("[data-gear]");
    if (!m || this.hand || !chip) return;
    this.grab(e, "gear", Number(chip.dataset.gear));
  }

  private grab(e: PointerEvent, kind: "piece" | "gear", key: number): void {
    this.hand = { id: e.pointerId, kind, key, x0: e.clientX, y0: e.clientY, moved: false };
    e.preventDefault();
  }

  private move(e: PointerEvent): void {
    const hand = this.hand, m = this.match();
    if (!hand || hand.id !== e.pointerId || !m) return;
    if (!hand.moved && Math.hypot(e.clientX - hand.x0, e.clientY - hand.y0) < ChessPointerDesk.MOVE_PX) return;
    if (!hand.moved) {
      hand.moved = true;
      this.ghost.show(hand.kind === "gear" ? m.ghostOf(hand.key) : null, e.clientX, e.clientY);
    }
    this.ghost.move(e.clientX, e.clientY);
    if (hand.kind === "piece") {
      m.carry(hand.key, this.picker.ground(e.clientX, e.clientY));
      m.hoverSell(this.target(e.clientX, e.clientY)?.kind === "sell" ? hand.key : -1);
    }
  }

  private up(e: PointerEvent): void {
    const hand = this.hand, m = this.match();
    if (!hand || hand.id !== e.pointerId) return;
    this.hand = null;
    this.ghost.hide();
    if (!m) return;
    if (hand.kind === "piece") {
      m.carry(hand.key, null);
      m.hoverSell(-1);
      if (hand.moved) m.dropPiece(hand.key, this.target(e.clientX, e.clientY));
      else m.tapPiece(hand.key);
    } else if (hand.moved) {
      const target = this.target(e.clientX, e.clientY);
      m.dropGear(hand.key, target && target.kind !== "sell" ? target : null, this.onCanvas(e.clientX, e.clientY) ? this.picker.ground(e.clientX, e.clientY) : null);
    } else m.armGear(hand.key);
  }

  private cancel(): void {
    const m = this.match();
    if (this.hand && m) {
      m.carry(this.hand.key, null);
      m.hoverSell(-1);
    }
    this.hand = null;
    this.ghost.hide();
  }

  private onCanvas(x: number, y: number): boolean {
    return document.elementFromPoint(x, y) === this.canvas;
  }

  private target(x: number, y: number): ChessDropTarget {
    const under = document.elementFromPoint(x, y) as HTMLElement | null;
    if (!under) return null;
    if (under.closest("#shopBar")) return { kind: "sell" };
    if (under !== this.canvas) return null;
    return this.picker.slot(x, y);
  }
}

class ChessSoloPanels {
  readonly top: ChessTopBar;
  readonly hp: ChessHpBoard;
  readonly tip = new ChessTipBox();
  readonly traits: ChessTraitPanel;
  readonly inventory: ChessInventoryPanel;
  readonly rankUp = new ChessRankUpPop();
  readonly shop: ChessShopBar;
  readonly info: ChessInfoCard;
  readonly orbs: ChessOrbPicker;
  readonly banner = new ChessBanner();
  readonly toast = new ChessToast();
  private readonly hud = ChessDom.byId("gameHud");

  constructor(commands: ChessSoloCommands, face: (id: ChessUnitId) => string) {
    this.top = new ChessTopBar(commands);
    this.hp = new ChessHpBoard(commands);
    this.traits = new ChessTraitPanel(this.tip);
    this.inventory = new ChessInventoryPanel(commands, this.tip);
    this.shop = new ChessShopBar(commands, this.tip, face);
    this.info = new ChessInfoCard(commands, this.tip);
    this.orbs = new ChessOrbPicker(commands);
  }

  set visible(on: boolean) {
    this.hud.hidden = !on;
    if (!on) {
      this.orbs.close();
      this.tip.hide();
    }
  }

  render(view: ChessSoloView): void {
    this.hp.render(view);
    this.traits.render(view.shown, view);
    this.inventory.render(view);
    this.shop.render(view);
    this.showInfo(view);
  }

  showInfo(view: ChessSoloView): void {
    this.info.render(view.selected >= 0 ? view.shown.find(view.selected) : null, view);
  }

  update(dt: number): void {
    this.rankUp.update(dt);
    this.banner.update(dt);
    this.toast.update(dt);
  }

  bottomHeight(): number {
    return ChessDom.byId("bottomDock").getBoundingClientRect().height;
  }
}

interface ChessMatchExits {
  again(): void;
  leave(): void;
  placed?(rank: number, units: readonly ChessUnitId[]): void;
  finished?(): void;
}

interface ChessRankButtons {
  readonly again: string;
  readonly leave: string;
  readonly fast: boolean;
}

abstract class ChessMatchDirector {
  abstract readonly myId: string;
  abstract readonly game: ChessGame;
  abstract readonly bots: readonly ChessBot[];
  readonly spectating: boolean = false;
  readonly keepsRecord: boolean = false;

  constructor(readonly exits: ChessMatchExits) {}

  abstract firstState(match: ChessSoloMatch): ChessMatchState;
  abstract submit(req: ChessRequest): ChessReply | null;
  abstract rankButtons(game: ChessGame): ChessRankButtons;
  update(dt: number): void {}
  end(): void {}
  seatRecord(id: string): ChessSeatRecordData | null { return null; }
  get skippable(): boolean { return false; }
  get canFastForward(): boolean { return false; }
  get exitQuestion(): string { return "게임을 그만두고 처음 화면으로 갈까요?"; }
}

class ChessSoloDirector extends ChessMatchDirector {
  static readonly ME = "me";
  static readonly BOT_NAMES: readonly string[] = ["AI 1", "AI 2", "AI 3"];
  readonly myId = ChessSoloDirector.ME;
  readonly game: ChessGame;
  readonly bots: readonly ChessBot[];
  readonly keepsRecord = true;
  private readonly mine = new ChessRandomRecord().toSeat();

  constructor(exits: ChessMatchExits, level: ChessBotLevel) {
    super(exits);
    const seed = (Math.random() * 0x7fffffff) >>> 0;
    const seats: ChessSeat[] = [{ id: ChessSoloDirector.ME, name: PlayerProfile.storedNick() || "나", bot: false }];
    ChessSoloDirector.BOT_NAMES.forEach((name, i) => seats.push({ id: "ai" + (i + 1), name, bot: true }));
    this.game = new ChessGame(seed, seats);
    this.bots = ChessBotRoster.build(seed, seats, level);
  }

  firstState(match: ChessSoloMatch): ChessMatchState {
    return new ChessPrepState(match);
  }

  seatRecord(id: string): ChessSeatRecordData | null {
    return id === this.myId ? this.mine : null;
  }

  submit(req: ChessRequest): ChessReply {
    return this.game.apply(this.myId, req);
  }

  rankButtons(game: ChessGame): ChessRankButtons {
    return { again: "다시 하기", leave: "처음 화면으로", fast: !game.over };
  }

  get skippable(): boolean { return true; }
  get canFastForward(): boolean { return true; }
}

class ChessBotRoster {
  static readonly SALT = 0x5bd1e995;

  static build(seed: number, seats: readonly ChessSeat[], level: ChessBotLevel): ChessBot[] {
    const rng = new ChessRng(seed ^ ChessBotRoster.SALT);
    return seats.filter((s) => s.bot).map((s) => ChessBot.random(s.id, rng, level));
  }
}

abstract class ChessMatchState {
  constructor(protected readonly match: ChessSoloMatch) {}

  enter(): void {}
  abstract update(dt: number): void;
  abstract clock(): ChessClockInfo;
  skip(): void {}
  rewatch(): void {}
  get showsBoard(): boolean { return false; }
}

class ChessPrepState extends ChessMatchState {
  static readonly BOT_DELAY = 1.2;
  private total = 0;
  private left = 0;
  private botsActed = false;

  enter(): void {
    this.total = this.left = ChessRoundPlan.prepSeconds(this.match.game.round);
    this.botsActed = false;
    this.match.showPrep();
  }

  update(dt: number): void {
    this.left -= dt;
    if (!this.botsActed && this.total - this.left >= ChessPrepState.BOT_DELAY) {
      this.botsActed = true;
      this.match.runBots();
    }
    if (this.left <= 0) {
      if (!this.match.botsDone) this.match.runBots();
      this.match.goTo(new ChessCombatState(this.match, this.match.game.resolve()));
    }
  }

  get showsBoard(): boolean { return true; }

  clock(): ChessClockInfo {
    return { label: "준비 " + Math.max(0, Math.ceil(this.left)) + "초", fraction: this.left / this.total, skippable: true };
  }

  skip(): void {
    if (!this.botsActed) this.match.runBots();
    this.botsActed = true;
    this.left = 0;
  }
}

class ChessCombatState extends ChessMatchState {
  static readonly AFTER = 1.4;
  protected after = ChessCombatState.AFTER;

  constructor(match: ChessSoloMatch, protected readonly report: ChessRoundReport) {
    super(match);
  }

  enter(): void {
    this.match.startFights(this.report);
  }

  update(dt: number): void {
    const replay = this.match.world.replay;
    if (replay.combat && !replay.ended) return;
    this.after -= dt;
    if (this.after <= 0) this.match.goTo(new ChessResultState(this.match, this.match.game.settle(this.report)));
  }

  clock(): ChessClockInfo {
    const combat = this.match.world.replay.combat, time = combat ? combat.time : 0;
    const label = combat && combat.ended ? "전투 끝" : "전투 " + Math.floor(time) + "초";
    const fraction = combat && !combat.timed ? 1 : 1 - Math.min(1, time / ChessBalance.COMBAT_SECONDS);
    return { label, fraction, skippable: false };
  }

  rewatch(): void {
    this.match.playFightOf(this.match.shown.id, this.report);
  }
}

class ChessResultState extends ChessMatchState {
  static readonly SECONDS = 1.8;
  protected left = ChessResultState.SECONDS;

  constructor(match: ChessSoloMatch, protected readonly report: ChessRoundReport) {
    super(match);
  }

  enter(): void {
    this.match.showResult(this.report);
  }

  update(dt: number): void {
    this.left -= dt;
    if (this.left > 0) return;
    if (this.match.finished) this.match.goTo(new ChessOverState(this.match));
    else this.match.goTo(new ChessPrepState(this.match));
  }

  clock(): ChessClockInfo {
    return { label: "정산", fraction: Math.max(0, this.left) / ChessResultState.SECONDS, skippable: false };
  }
}

class ChessOverState extends ChessMatchState {
  enter(): void {
    this.match.showOver();
  }

  update(): void {}

  get showsBoard(): boolean { return true; }

  clock(): ChessClockInfo {
    return { label: this.match.game.over ? "게임 끝" : "탈락", fraction: 0, skippable: false };
  }
}

class ChessResultText {
  static monster(o: ChessPlayerOutcome, orbs: number): { text: string; tone: "win" | "loss" } {
    const reward = orbs > 0 ? " · 🎁 보상 " + orbs + "개" : "";
    if (o.outcome === "win") return { text: "몬스터 처치!" + reward, tone: "win" };
    const hurt = o.damage > 0 ? " · 체력 −" + o.damage : "";
    return { text: "몬스터를 다 잡지 못했어요" + hurt + reward, tone: "loss" };
  }

  static line(report: ChessRoundReport, me: string, orbs: number): { text: string; tone: "win" | "loss" | "draw" | "info" } {
    const o = report.outcomes.find((x) => x.player === me);
    if (!o) return { text: "라운드 " + report.round + " 끝", tone: "info" };
    const hurt = o.damage > 0 ? "  −" + o.damage : "";
    const reward = orbs > 0 ? " · 🎁 보급 " + orbs + "개" : "";
    if (report.kind === "monster") return ChessResultText.monster(o, orbs);
    if (o.outcome === "win") return { text: "승리!" + reward, tone: "win" };
    if (o.outcome === "loss") return { text: "패배" + hurt + reward, tone: "loss" };
    return { text: "무승부" + hurt + reward, tone: "draw" };
  }
}

class ChessSoloMatch implements ChessSoloView, ChessSoloCommands {
  static readonly SPOT_ME = 0;
  static readonly SPOT_FOE = 1;
  static readonly THROW_CLIP = "Throw";
  static readonly THROW_SECONDS = 1.0;
  static readonly HIT_SECONDS = 0.8;
  static readonly INSPECT_SECONDS = 0.25;
  readonly game: ChessGame;
  private readonly prep: ChessPrepBoard;
  private readonly foeBenchBoard: ChessFoeBenchBoard;
  private state: ChessMatchState;
  private shownId: string;
  private dirty = true;
  private lastFights: ChessRoundReport | null = null;
  private recorded = false;
  private starSeen = 0;
  private inspectClock = 0;
  inspected: ChessFighter | null = null;
  selected = -1;
  armedGear = -1;
  pickedMaterials: number[] = [];
  opponent: string | null = null;
  botsDone = false;

  constructor(readonly world: ChessSoloWorld, private readonly panels: ChessSoloPanels, private readonly record: ChessSoloRecord, private readonly rank: ChessRankScreen, readonly director: ChessMatchDirector) {
    this.game = director.game;
    this.shownId = director.myId;
    this.prep = new ChessPrepBoard(world.shelf, world.prepBars);
    this.foeBenchBoard = new ChessFoeBenchBoard(world.shelf, world.foeBars);
    this.state = director.firstState(this);
    this.state.enter();
  }

  get myId(): string { return this.director.myId; }
  get me(): ChessPlayer { return this.game.player(this.director.myId); }
  get finished(): boolean { return !this.me.alive || this.game.over; }
  get shown(): ChessPlayer { return this.game.player(this.shownId); }
  get fighting(): boolean { return this.game.phase === "combat"; }
  get boardShown(): boolean { return this.state.showsBoard; }
  private get foeBench(): ChessPlayer | null {
    const id = this.opponent;
    return id && !this.state.showsBoard && this.game.players.some((p) => p.id === id) ? this.game.player(id) : null;
  }
  get boardOpen(): boolean { return this.state.showsBoard && this.shownId === this.myId && this.game.phase === "prep" && this.me.alive && !this.director.spectating; }

  versusSeats(): ChessVersusSeat[] {
    return this.game.players.map((p) => {
      const bot = this.director.bots.find((b) => b.id === p.id), mine = p.id === this.myId && !this.director.spectating;
      const record = bot ? null : this.director.seatRecord(p.id);
      const units = ChessRandomRecord.unitsOf(record).map((row) => ({ name: ChessUnitBook.get(row.unit).name, face: this.world.faces.of(row.unit), tally: row.tally }));
      return { name: p.seat.name, face: this.face(p.id), me: mine, botStyle: bot ? bot.style.name : null, tally: bot ? null : ChessRandomRecord.tallyOf(record) || new ChessRankTally(), units };
    });
  }

  face(id: string): string {
    return this.world.players.faces[this.indexOf(id)] || "";
  }

  unitFace(id: ChessUnitId): string {
    return this.world.faces.of(id);
  }

  preview(key: number): ChessFighter | null {
    return this.prep.preview.get(key);
  }

  unitArt(id: ChessUnitId): string {
    return this.world.faces.art(id);
  }

  goTo(state: ChessMatchState): void {
    this.state = state;
    state.enter();
    this.dirty = true;
  }

  runBots(): void {
    this.botsDone = true;
    for (const bot of this.director.bots) bot.act(this.game);
    this.dirty = true;
  }

  refresh(): void {
    this.dirty = true;
  }

  say(reason: string | undefined): void {
    this.panels.toast.say(reason);
  }

  showPrep(): void {
    this.botsDone = false;
    this.opponent = null;
    this.inspected = null;
    this.world.replay.stop();
    this.panels.top.roundLine("라운드 " + this.game.round + " · " + (ChessRoundPlan.kind(this.game.round) === "monster" ? "몬스터" : "대전"));
    this.placeAvatars(this.shownId, null);
    this.dirty = true;
  }

  startFights(report: ChessRoundReport): void {
    this.panels.orbs.close();
    this.lastFights = report;
    this.playFightOf(this.shownId, report);
  }

  playFightOf(id: string, report: ChessRoundReport): void {
    const fight = report.fights.find((f) => f.home === id || (!f.ghost && f.away === id)) || report.fights.find((f) => f.home === this.myId);
    if (!fight) {
      this.world.replay.stop();
      return;
    }
    const flip: ChessTeam = fight.home === id ? 0 : 1;
    const foe = flip === 0 ? fight.away : fight.home;
    this.opponent = foe;
    this.world.replay.play(fight.recipe.combat(true), flip, ChessBalance.TRANSITION_SECONDS);
    this.panels.top.roundLine("라운드 " + report.round + " · " + (report.kind === "monster" ? "몬스터" : (fight.ghost && flip === 0 ? "유령 " : "") + (foe ? this.game.player(foe).seat.name : "")));
    this.placeAvatars(id, foe);
    this.dirty = true;
  }

  showResult(report: ChessRoundReport): void {
    const fresh = ChessRoundPlan.rewards(report.round);
    const line = ChessResultText.line(report, this.myId, fresh);
    this.panels.banner.flash(line.text, line.tone, ChessResultState.SECONDS);
    const o = report.outcomes.find((x) => x.player === this.shownId);
    if (o && !this.throwFinisher(o, report)) this.world.players.cheer(this.indexOf(this.shownId), o.outcome === "win");
    if (!this.me.alive && !this.recorded) this.recordRank();
    this.dirty = true;
  }

  private throwFinisher(o: ChessPlayerOutcome, report: ChessRoundReport): boolean {
    const foeId = this.opponent;
    if (report.kind === "monster" || !foeId || (o.outcome !== "win" && o.outcome !== "loss")) return false;
    const won = o.outcome === "win", flip = this.world.replay.flip;
    const me = this.indexOf(this.shownId), foe = this.indexOf(foeId);
    const thrower = won ? me : foe, target = won ? foe : me;
    const players = this.world.players, from = players.spotOf(thrower), to = players.spotOf(target);
    if (!from || !to) return false;
    const fx = this.world.finisher, count = this.world.replay.survivors((won ? flip : 1 - flip) as ChessTeam, fx.spots);
    const foeOutcome = report.outcomes.find((x) => x.player === foeId);
    const damage = won ? (o.ghost || !foeOutcome ? count : foeOutcome.damage) : o.damage;
    fx.start(count, from, to, damage, () => players.act(thrower, ChessSoloMatch.THROW_CLIP, ChessSoloMatch.THROW_SECONDS, to), () => players.act(target, ChessModelMap.HIT, ChessSoloMatch.HIT_SECONDS, from));
    return true;
  }

  showOver(): void {
    if (!this.recorded) this.recordRank();
    if (this.game.over && !this.director.spectating && this.director.exits.finished) this.director.exits.finished();
    this.world.replay.stop();
    this.watch(this.game.over || this.me.alive ? this.myId : this.leaderId());
  }

  private leaderId(): string {
    const alive = this.game.alive().sort((a, b) => b.hp - a.hp);
    return alive.length ? alive[0].id : this.myId;
  }

  fastForward(): void {
    if (!this.director.canFastForward) return;
    let guard = 0;
    while (!this.game.over && guard++ < ChessBalance.MAX_ROUNDS * 2) {
      this.runBots();
      this.game.playRound();
    }
    this.showRank(false);
    this.dirty = true;
  }

  private showRank(fresh: boolean): void {
    this.panels.tip.hide();
    this.rank.show(this, fresh, this.director.rankButtons(this.game));
  }

  update(dt: number): void {
    this.state.update(dt);
    this.watchStars();
    if (this.dirty) {
      this.prep.sync(this.shown, this.shown === this.me ? this.selected : -1, !this.state.showsBoard);
      this.foeBenchBoard.show(this.foeBench);
    }
    this.prep.update(dt);
    this.foeBenchBoard.update(dt);
    this.inspectClock -= dt;
    if (this.inspected && !this.dirty && this.inspectClock <= 0) {
      this.inspectClock = ChessSoloMatch.INSPECT_SECONDS;
      if (!this.inspected.alive || !this.fighting) this.inspected = null;
      this.panels.showInfo(this);
    }
    if (this.dirty) {
      this.dirty = false;
      this.cleanSelection();
      this.panels.render(this);
    }
    this.panels.top.clock(this.state.clock());
  }

  end(): void {
    this.prep.clear();
    this.foeBenchBoard.clear();
    this.world.replay.stop();
    this.panels.orbs.close();
    this.director.end();
  }

  buy(slot: number): void { this.act({ t: "buy", slot }); }
  reroll(): void { this.act({ t: "reroll" }); }
  levelUp(): void { this.act({ t: "level" }); }
  lock(): void { this.act({ t: "lock", on: !this.me.shop.locked }); }

  sell(key: number): void {
    if (this.act({ t: "sell", key }) && this.selected === key) this.selected = -1;
  }

  sellSelected(): void {
    if (this.selected >= 0 && this.shown === this.me) this.sell(this.selected);
  }

  select(key: number): void {
    this.selected = this.selected === key ? -1 : key;
    this.dirty = true;
  }

  pickMaterial(index: number): void {
    const at = this.pickedMaterials.indexOf(index);
    if (at >= 0) this.pickedMaterials.splice(at, 1);
    else this.pickedMaterials = [...this.pickedMaterials, index].slice(-2);
    this.armedGear = -1;
    this.dirty = true;
  }

  craft(): void {
    const [a, b] = this.pickedMaterials;
    if (a === undefined || b === undefined) {
      this.panels.toast.say("materials");
      return;
    }
    this.pickedMaterials = [];
    this.act({ t: "craft", a, b });
  }

  openOrb(): void {
    const offer = this.me.orbs[0];
    if (offer) this.panels.orbs.show(offer);
  }

  chooseOrb(choice: number): void {
    this.act({ t: "orb", index: 0, choice });
    this.panels.orbs.close();
  }

  skipPrep(): void {
    if (this.director.skippable) this.state.skip();
  }

  watch(id: string): void {
    if (!this.game.players.some((p) => p.id === id)) return;
    this.shownId = id;
    this.selected = -1;
    this.armedGear = -1;
    this.inspected = null;
    if (this.fighting) this.state.rewatch();
    else {
      this.prep.clear();
      this.placeAvatars(id, null);
    }
    this.dirty = true;
  }

  cycleWatch(step: number): void {
    const list = this.game.players, at = list.findIndex((p) => p.id === this.shownId);
    this.watch(list[(at + step + list.length) % list.length].id);
  }

  ghostOf(gearIndex: number): HTMLElement | null {
    const gear = this.me.gears[gearIndex];
    return gear ? ChessDom.make("div", "chip gear", ChessUnitText.icon(gear)) : null;
  }

  canDrag(piece: ChessPiece): boolean {
    return this.shown === this.me && this.me.alive && !!this.me.find(piece.key) && (piece.zone === "bench" || this.boardOpen);
  }

  carry(key: number, at: ChessWorldSpot | null): void {
    this.prep.carry(key, at);
    if (!at) this.dirty = true;
  }

  hoverSell(key: number): void {
    const piece = key >= 0 ? this.me.find(key) : null;
    this.panels.shop.selling(piece ? piece.sellValue() : null);
  }

  tapPiece(key: number): void {
    if (this.armedGear >= 0 && this.shown === this.me) {
      const gear = this.armedGear;
      this.armedGear = -1;
      this.equipTo(gear, key);
      return;
    }
    this.inspected = null;
    this.select(key);
  }

  tapSlot(slot: ChessSlot | null): void {
    if (slot && this.selected >= 0 && this.shown === this.me && this.me.find(this.selected)) {
      this.moveTo(this.selected, slot);
      return;
    }
    if (this.selected >= 0 || this.armedGear >= 0 || this.inspected) {
      this.selected = -1;
      this.armedGear = -1;
      this.inspected = null;
      this.dirty = true;
    }
  }

  tapFighter(at: ChessWorldSpot | null): void {
    const fighter = at ? this.world.replay.pickAt(at) : null;
    if (fighter && this.armedGear >= 0) {
      const piece = this.pieceOf(fighter), gear = this.armedGear;
      this.armedGear = -1;
      if (piece) this.equipTo(gear, piece.key);
      else this.panels.toast.say("not-mine");
      this.dirty = true;
      return;
    }
    if (!fighter) {
      this.tapSlot(null);
      return;
    }
    this.inspected = fighter === this.inspected ? null : fighter;
    this.selected = -1;
    this.dirty = true;
  }

  armGear(index: number): void {
    this.armedGear = this.armedGear === index ? -1 : index;
    this.pickedMaterials = [];
    this.dirty = true;
  }

  dropPiece(key: number, target: ChessDropTarget): void {
    if (!target) {
      this.dirty = true;
      return;
    }
    if (target.kind === "sell") this.sell(key);
    else this.moveTo(key, target);
  }

  dropGear(index: number, target: ChessDropTarget, at: ChessWorldSpot | null): void {
    if (!this.boardShown && (!target || target.kind === "board")) {
      const fighter = at ? this.world.replay.pickAt(at) : null, piece = fighter ? this.pieceOf(fighter) : null;
      if (piece) this.equipTo(index, piece.key);
      else if (fighter) this.panels.toast.say("not-mine");
      return;
    }
    if (!target || target.kind === "sell") return;
    const piece = this.me.at(target.kind, target.spot);
    if (piece) this.equipTo(index, piece.key);
  }

  private equipTo(gear: number, key: number): void {
    const piece = this.me.find(key);
    if (this.act({ t: "equip", gear, key }) && piece && piece.zone === "board" && this.fighting) this.panels.toast.say("next-fight");
  }

  private pieceOf(fighter: ChessFighter): ChessPiece | null {
    if (this.shown !== this.me || fighter.team !== this.world.replay.flip || fighter.summon) return null;
    const start = this.world.replay.startOf(fighter.uid);
    if (start < 0) return null;
    const piece = this.me.at("board", ChessHex.sideToCombat(start, fighter.team));
    return piece && piece.unit === fighter.spec.id ? piece : null;
  }

  private watchStars(): void {
    const events = this.me.stats.starEvents;
    while (this.starSeen < events.length) {
      const event = events[this.starSeen++];
      const star = event.star as ChessStar, piece = this.me.pieces.find((x) => x.unit === event.unit && x.star === star);
      this.panels.rankUp.show(ChessUnitBook.get(event.unit).name, star, this.unitFace(event.unit));
      if (piece && this.shown === this.me && (this.state.showsBoard || piece.zone === "bench")) this.world.rankUp.play(ChessBoardGeometry.zoneSpot(piece.zone, piece.spot), star);
    }
  }

  private moveTo(key: number, target: ChessSlot): void {
    const piece = this.me.find(key);
    if (!piece) return;
    if (piece.zone === target.kind && piece.spot === target.spot) {
      this.dirty = true;
      return;
    }
    if (this.act({ t: "move", key, zone: target.kind, spot: target.spot })) this.selected = -1;
  }

  private act(req: ChessRequest): boolean {
    if (this.director.spectating) {
      this.panels.toast.say("watching");
      return false;
    }
    if (!this.me.alive) {
      this.panels.toast.say("out");
      return false;
    }
    if (this.shownId !== this.myId) {
      this.watch(this.myId);
      return false;
    }
    const reply = this.director.submit(req);
    this.dirty = true;
    if (!reply) return true;
    if (!reply.ok) this.panels.toast.say(reply.reason);
    return reply.ok;
  }

  private cleanSelection(): void {
    if (this.selected >= 0 && !this.shown.find(this.selected)) this.selected = -1;
    if (this.armedGear >= this.me.gears.length) this.armedGear = -1;
    this.pickedMaterials = this.pickedMaterials.filter((i) => i < this.me.materials.length);
  }

  private indexOf(id: string): number {
    return this.game.players.findIndex((p) => p.id === id);
  }

  private placeAvatars(shownId: string, foe: string | null): void {
    this.game.players.forEach((p, i) => {
      const spot = p.id === shownId ? ChessSoloMatch.SPOT_ME : p.id === foe ? ChessSoloMatch.SPOT_FOE : -1;
      this.world.players.stand(i, spot);
      this.world.players.cheer(i, false);
    });
  }

  private recordRank(): void {
    if (this.director.spectating && !this.game.over) return;
    this.recorded = true;
    const final = this.me.stats.final, units = final ? final.units.map((u) => u.unit) : [];
    if (!this.director.spectating && this.director.exits.placed) this.director.exits.placed(this.me.rank, units);
    this.showRank(this.director.keepsRecord ? this.record.add(this.me.rank, units) : false);
  }
}

class ChessSoloKeys {
  constructor(private readonly match: () => ChessSoloMatch | null) {
    window.addEventListener("keydown", (e) => this.press(e));
  }

  private press(e: KeyboardEvent): void {
    const m = this.match();
    if (!m || e.repeat) return;
    switch (e.code) {
      case "KeyJ": m.reroll(); break;
      case "KeyK": m.levelUp(); break;
      case "KeyL": m.sellSelected(); break;
      case "KeyQ": m.cycleWatch(-1); break;
      case "KeyE": m.cycleWatch(1); break;
      case "Space": m.watch(m.myId); break;
      case "Escape": m.tapSlot(null); break;
      default: return;
    }
    e.preventDefault();
  }
}

class ChessSoloApp {
  static readonly MENU_TURN_SPEED = 0.08;
  static readonly GAME_ZOOM = 1.06;
  static readonly DOCK_LIFT = 0.8;
  static readonly FIGHT_ZOOM = 1.2;
  static readonly FIGHT_LIFT = 0.5;
  static readonly CAMERA_EASE = 4;
  private readonly world: ChessSoloWorld;
  private readonly record = new ChessSoloRecord();
  private panels!: ChessSoloPanels;
  private start!: ChessStartScreen;
  private rank!: ChessRankScreen;
  private match: ChessSoloMatch | null = null;
  private room: ChessRoomController | null = null;
  private readonly versus = new ChessVersusCurtain();
  private level: ChessBotLevel = "normal";
  private turn = 0;
  private last = 0;
  private lower = -1;
  private fightMix = 0;

  constructor(private readonly libs: ThreeLibs, private readonly gauge: LoadGauge<ChessLabStep>) {
    this.world = new ChessSoloWorld(libs, ChessDom.byId<HTMLCanvasElement>("view"));
    void this.boot().catch((error: unknown) => gauge.fail("화면을 준비하지 못했어요: " + LoadGauge.describe(error)));
  }

  get current(): ChessSoloMatch | null { return this.match; }
  private get live(): ChessSoloMatch | null { return this.versus.open ? null : this.match; }

  private async boot(): Promise<void> {
    await this.world.build(this.gauge);
    const relay = new ChessCommandRelay(() => this.live);
    this.panels = new ChessSoloPanels(relay, (id) => this.world.faces.of(id));
    this.start = new ChessStartScreen((level) => this.begin(level));
    this.rank = new ChessRankScreen(() => this.match && this.match.fastForward(), () => this.match && this.match.director.exits.again(), () => this.match && this.match.director.exits.leave());
    new ChessPointerDesk(ChessDom.byId<HTMLCanvasElement>("view"), new ChessGroundPicker(this.libs.THREE, this.world.stage.camera, ChessDom.byId<HTMLCanvasElement>("view")), () => this.live);
    new ChessSoloKeys(() => this.live);
    new ChessFullscreenDoor();
    ChessDom.byId("btnExit").addEventListener("click", () => {
      const match = this.match;
      if (match && confirm(match.director.exitQuestion)) match.director.exits.leave();
    });
    this.room = new ChessRoomController(this, () => this.start.level);
    this.toMenu();
    this.gauge.finish();
    this.room.resume();
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  private begin(level: ChessBotLevel): void {
    this.level = level;
    if (this.room) this.room.quit();
    this.world.soloLooks[0] = new PlayerProfile().look;
    this.world.soloLooks.forEach((look, i) => this.world.players.dress(i, look));
    this.play(new ChessSoloDirector({ again: () => this.begin(this.level), leave: () => this.toMenu() }, level));
  }

  play(director: ChessMatchDirector): void {
    if (this.match) this.match.end();
    this.world.backdrop.stop();
    this.start.hide();
    this.rank.hide();
    this.panels.visible = true;
    this.world.playing = true;
    this.lower = -1;
    this.fightMix = 0;
    this.match = new ChessSoloMatch(this.world, this.panels, this.record, this.rank, director);
    this.versus.show(this.match.versusSeats());
  }

  dressSeat(index: number, look: CharacterLook): void {
    this.world.players.dress(index, look);
  }

  seatFace(index: number): string {
    return this.world.players.faces[index] || "";
  }

  closeRank(): void {
    this.rank.hide();
  }

  toMenu(showStart: boolean = true): void {
    if (this.match) this.match.end();
    this.match = null;
    this.versus.close();
    this.world.playing = false;
    this.panels.visible = false;
    this.rank.hide();
    if (showStart) this.start.show(this.record);
    else this.start.hide();
    [0, 1, 2, 3].forEach((i) => this.world.players.stand(i, i < 2 ? i : -1));
    this.world.backdrop.next();
  }

  private aim(dt: number): void {
    if (!this.match) {
      this.turn += dt * ChessSoloApp.MENU_TURN_SPEED;
      this.world.stage.aim(this.turn, 1, 0);
      return;
    }
    const A = ChessSoloApp, goal = this.match.fighting ? 1 : 0, before = this.fightMix;
    this.fightMix = goal > before ? Math.min(goal, before + dt * A.CAMERA_EASE) : Math.max(goal, before - dt * A.CAMERA_EASE);
    const dock = Math.round(this.panels.bottomHeight()), mix = this.fightMix;
    const lower = Math.round(dock * (A.DOCK_LIFT + (A.FIGHT_LIFT - A.DOCK_LIFT) * mix));
    if (lower !== this.lower || mix !== before) {
      this.lower = lower;
      document.documentElement.style.setProperty("--dock", dock + "px");
      this.world.stage.aim(0, A.GAME_ZOOM + (A.FIGHT_ZOOM - A.GAME_ZOOM) * mix, lower);
    }
  }

  private frame(t: number): void {
    requestAnimationFrame((next) => this.frame(next));
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    this.aim(dt);
    if (this.match) this.match.director.update(dt);
    if (this.match && this.versus.open) this.versus.update(dt);
    else if (this.match) {
      this.match.update(dt);
      this.world.replay.update(dt);
      this.panels.update(dt);
    } else this.world.backdrop.update(dt);
    this.world.fx.update(dt, t);
    this.world.rankUp.update(dt);
    this.world.finisher.update(dt);
    this.world.players.update(dt);
    this.world.stage.draw();
    this.world.quality.update(dt);
  }
}

class ChessFullscreenDoor {
  static readonly OPENERS = "#btnStart, #btnAgain, #btnCreate, #btnRandom, #btnJoin, #btnRoomStart";

  constructor() {
    const Keeper = window.FullscreenKeeper;
    if (!Keeper || !matchMedia("(pointer: coarse)").matches) return;
    document.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest(ChessFullscreenDoor.OPENERS)) new Keeper(document).enter();
    }, true);
  }
}

class ChessCommandRelay implements ChessSoloCommands {
  constructor(private readonly match: () => ChessSoloMatch | null) {}

  buy(slot: number): void { this.match()?.buy(slot); }
  reroll(): void { this.match()?.reroll(); }
  levelUp(): void { this.match()?.levelUp(); }
  lock(): void { this.match()?.lock(); }
  sell(key: number): void { this.match()?.sell(key); }
  select(key: number): void { this.match()?.select(key); }
  pickMaterial(index: number): void { this.match()?.pickMaterial(index); }
  craft(): void { this.match()?.craft(); }
  openOrb(): void { this.match()?.openOrb(); }
  chooseOrb(choice: number): void { this.match()?.chooseOrb(choice); }
  skipPrep(): void { this.match()?.skipPrep(); }
  watch(id: string): void { this.match()?.watch(id); }
}
