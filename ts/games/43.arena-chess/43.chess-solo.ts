type ChessDropTarget = { readonly kind: "board" | "bench"; readonly spot: number } | { readonly kind: "sell" } | null;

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
  players!: ChessLabPlayers;
  faces!: ChessUnitFaces;
  replay!: ChessReplay;
  backdrop!: ChessLoopReplay;
  playing = false;

  constructor(private readonly libs: ThreeLibs, canvas: HTMLCanvasElement) {
    SinglePassMaterials.enable(libs.THREE);
    this.stage = new ChessLabStage(libs.THREE, canvas);
    const touch = matchMedia("(pointer: coarse)").matches;
    this.quality = new ChessLabQuality(this.stage.renderer, this.stage.sun, touch, () => this.playing);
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
    const studio = new CharacterPortraitStudio(THREE, this.stage.renderer);
    const looks = [new PlayerProfile().look];
    while (looks.length < ChessSoloWorld.LOOK_COUNT) looks.push(CharacterLooks.random());
    this.players = new ChessLabPlayers(this.libs, characters, scene, studio, looks);
    this.faces = new ChessUnitFaces(this.libs, assets.kit, studio, new ChessCardStudio(THREE, this.stage.renderer));
    void gauge.phase("warm");
    this.warm();
    this.replay = new ChessReplay(this.shelf, this.fx, this.bars);
    this.backdrop = new ChessLoopReplay(this.shelf, this.fx, this.bars);
    this.quality.restore();
  }

  private warm(): void {
    const scene = this.stage.scene, roots = this.fx.warmRoots(), views = this.shelf.all();
    roots.forEach((root, i) => { root.position.set((i % 6 - 2.5) * 120, 0, Math.floor(i / 6) * 120); scene.add(root); });
    views.forEach((view, i) => { view.root.visible = true; view.root.position.set((i % 10 - 4.5) * 90, 0, (Math.floor(i / 10) - 3) * 90); scene.add(view.root); });
    this.stage.draw();
    for (const root of roots) root.removeFromParent();
    for (const view of views) { view.root.visible = false; view.root.removeFromParent(); }
  }
}

class ChessPrepBoard {
  static readonly STAR_RING: readonly number[] = [0xffffff, 0x7FA8E8, 0xDCE3EA, 0xFFC93C];
  static readonly STAR_SIZE: readonly number[] = [1, 1, 1.15, 1.3];
  static readonly PICKED = 0xD97B4F;
  static readonly LIFT = 34;
  private readonly views = new Map<number, { view: ChessPieceView; unit: ChessUnitId; star: ChessStar }>();
  private now = 0;
  private dragKey = -1;

  constructor(private readonly shelf: ChessPieceShelf) {}

  sync(p: ChessPlayer, selected: number): void {
    const keep = new Set<number>();
    for (const piece of p.board()) {
      keep.add(piece.key);
      let entry = this.views.get(piece.key);
      if (entry && (entry.unit !== piece.unit || entry.star !== piece.star)) {
        this.shelf.give(entry.view);
        this.views.delete(piece.key);
        entry = undefined;
      }
      if (!entry) {
        const view = this.shelf.take(piece.unit);
        if (!view) continue;
        view.enter(piece.key, 0, ChessBoardGeometry.spot(piece.spot), this.now);
        view.resize(ChessModelMap.sizeOf(piece.unit) * ChessPrepBoard.STAR_SIZE[piece.star]);
        entry = { view, unit: piece.unit, star: piece.star };
        this.views.set(piece.key, entry);
      }
      if (piece.key !== this.dragKey) entry.view.jump(ChessBoardGeometry.spot(piece.spot));
      entry.view.face(-Math.PI / 2);
      entry.view.tint(piece.key === selected ? ChessPrepBoard.PICKED : ChessPrepBoard.STAR_RING[piece.star]);
    }
    this.views.forEach((entry, key) => {
      if (keep.has(key)) return;
      this.shelf.give(entry.view);
      this.views.delete(key);
    });
  }

  carry(key: number, at: ChessWorldSpot | null): void {
    this.dragKey = at ? key : -1;
    const entry = this.views.get(key);
    if (entry && at) entry.view.lift(at, ChessPrepBoard.LIFT);
  }

  clear(): void {
    this.views.forEach((entry) => this.shelf.give(entry.view));
    this.views.clear();
    this.dragKey = -1;
  }

  update(dt: number): void {
    this.now += dt;
    this.views.forEach((entry) => entry.view.update(dt, this.now));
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

  cell(x: number, y: number): number {
    const at = this.ground(x, y);
    if (!at) return -1;
    let best = -1, bestDistance = ChessBoardGeometry.CELL * ChessGroundPicker.REACH;
    for (let cell = 0; cell < ChessHex.SIDE_CELLS; cell++) {
      const spot = ChessBoardGeometry.spot(cell), d = Math.hypot(spot.x - at.x, spot.z - at.z);
      if (d < bestDistance) { bestDistance = d; best = cell; }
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
  readonly fromBoard: boolean;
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
    ChessDom.byId("benchBar").addEventListener("pointerdown", (e) => this.downOnBench(e));
    ChessDom.byId("invPanel").addEventListener("pointerdown", (e) => this.downOnGear(e));
    window.addEventListener("pointermove", (e) => this.move(e));
    window.addEventListener("pointerup", (e) => this.up(e));
    window.addEventListener("pointercancel", () => this.cancel());
  }

  private downOnBoard(e: PointerEvent): void {
    const m = this.match();
    if (!m || this.hand) return;
    const cell = this.picker.cell(e.clientX, e.clientY);
    const piece = cell >= 0 ? m.shown.at("board", cell) : null;
    if (piece && m.boardOpen) this.grab(e, "piece", piece.key, true);
    else m.tapCell(cell);
  }

  private downOnBench(e: PointerEvent): void {
    const m = this.match(), slot = (e.target as HTMLElement).closest<HTMLElement>("[data-bench]");
    if (!m || this.hand || !slot || m.shown !== m.me) return;
    const piece = m.me.at("bench", Number(slot.dataset.bench));
    if (piece) this.grab(e, "piece", piece.key, false);
    else m.tapBench(Number(slot.dataset.bench));
  }

  private downOnGear(e: PointerEvent): void {
    const m = this.match(), chip = (e.target as HTMLElement).closest<HTMLElement>("[data-gear]");
    if (!m || this.hand || !chip) return;
    this.grab(e, "gear", Number(chip.dataset.gear), false);
  }

  private grab(e: PointerEvent, kind: "piece" | "gear", key: number, fromBoard: boolean): void {
    this.hand = { id: e.pointerId, kind, key, fromBoard, x0: e.clientX, y0: e.clientY, moved: false };
    e.preventDefault();
  }

  private move(e: PointerEvent): void {
    const hand = this.hand, m = this.match();
    if (!hand || hand.id !== e.pointerId || !m) return;
    if (!hand.moved && Math.hypot(e.clientX - hand.x0, e.clientY - hand.y0) < ChessPointerDesk.MOVE_PX) return;
    if (!hand.moved) {
      hand.moved = true;
      this.ghost.show(hand.fromBoard ? null : m.ghostOf(hand.kind, hand.key), e.clientX, e.clientY);
    }
    this.ghost.move(e.clientX, e.clientY);
    if (hand.kind === "piece") {
      if (hand.fromBoard) m.carry(hand.key, this.picker.ground(e.clientX, e.clientY));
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
      m.dropGear(hand.key, target && target.kind !== "sell" ? target : null);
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

  private target(x: number, y: number): ChessDropTarget {
    const under = document.elementFromPoint(x, y) as HTMLElement | null;
    if (!under) return null;
    const bench = under.closest<HTMLElement>("[data-bench]");
    if (bench) return { kind: "bench", spot: Number(bench.dataset.bench) };
    if (under.closest("#shopBar")) return { kind: "sell" };
    if (under !== this.canvas) return null;
    const cell = this.picker.cell(x, y);
    return cell >= 0 ? { kind: "board", spot: cell } : null;
  }
}

class ChessSoloPanels {
  readonly top: ChessTopBar;
  readonly hp: ChessHpBoard;
  readonly traits = new ChessTraitPanel();
  readonly inventory: ChessInventoryPanel;
  readonly bench = new ChessBenchBar();
  readonly shop: ChessShopBar;
  readonly info: ChessInfoCard;
  readonly orbs: ChessOrbPicker;
  readonly banner = new ChessBanner();
  readonly toast = new ChessToast();
  private readonly hud = ChessDom.byId("gameHud");

  constructor(commands: ChessSoloCommands) {
    this.top = new ChessTopBar(commands);
    this.hp = new ChessHpBoard(commands);
    this.inventory = new ChessInventoryPanel(commands);
    this.shop = new ChessShopBar(commands);
    this.info = new ChessInfoCard(commands);
    this.orbs = new ChessOrbPicker(commands);
  }

  set visible(on: boolean) {
    this.hud.hidden = !on;
    if (!on) this.orbs.close();
  }

  render(view: ChessSoloView): void {
    this.hp.render(view);
    this.traits.render(view.shown);
    this.inventory.render(view);
    this.bench.render(view);
    this.shop.render(view);
    this.info.render(view.selected >= 0 ? view.shown.find(view.selected) : null, view);
  }

  update(dt: number): void {
    this.banner.update(dt);
    this.toast.update(dt);
  }

  bottomHeight(): number {
    return ChessDom.byId("bottomDock").getBoundingClientRect().height;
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
    if (this.left <= 0) this.match.goTo(new ChessCombatState(this.match));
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
  private report!: ChessRoundReport;
  private after = 0;

  enter(): void {
    if (!this.match.botsDone) this.match.runBots();
    this.report = this.match.game.resolve();
    this.match.startFights(this.report);
    this.after = ChessCombatState.AFTER;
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
    return { label, fraction: 1 - Math.min(1, time / ChessBalance.COMBAT_SECONDS), skippable: false };
  }

  rewatch(): void {
    this.match.playFightOf(this.match.shown.id, this.report);
  }
}

class ChessResultState extends ChessMatchState {
  static readonly SECONDS = 1.8;
  private left = ChessResultState.SECONDS;

  constructor(match: ChessSoloMatch, private readonly report: ChessRoundReport) {
    super(match);
  }

  enter(): void {
    this.match.showResult(this.report);
  }

  update(dt: number): void {
    this.left -= dt;
    if (this.left > 0) return;
    if (!this.match.me.alive || this.match.game.over) this.match.goTo(new ChessOverState(this.match));
    else this.match.goTo(new ChessPrepState(this.match));
  }

  clock(): ChessClockInfo {
    return { label: "정산", fraction: this.left / ChessResultState.SECONDS, skippable: false };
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
  static line(report: ChessRoundReport, me: string, orbs: number): { text: string; tone: "win" | "loss" | "draw" | "info" } {
    const o = report.outcomes.find((x) => x.player === me);
    if (!o) return { text: "라운드 " + report.round + " 끝", tone: "info" };
    const hurt = o.damage > 0 ? "  −" + o.damage : "";
    const reward = orbs > 0 ? "  🎁" + orbs : "";
    if (report.kind === "monster") return o.outcome === "win" ? { text: "몬스터 처치!" + reward, tone: "win" } : { text: "몬스터에게 밀렸어요" + hurt + reward, tone: "loss" };
    if (o.outcome === "win") return { text: "승리!", tone: "win" };
    if (o.outcome === "loss") return { text: "패배" + hurt, tone: "loss" };
    return { text: "무승부" + hurt, tone: "draw" };
  }
}

class ChessSoloMatch implements ChessSoloView, ChessSoloCommands {
  static readonly ME = "me";
  static readonly BOT_NAMES: readonly string[] = ["AI 1", "AI 2", "AI 3"];
  static readonly SPOT_ME = 0;
  static readonly SPOT_FOE = 1;
  readonly game: ChessGame;
  private readonly bots: ChessBot[];
  private readonly prep: ChessPrepBoard;
  private state: ChessMatchState;
  private shownId: string = ChessSoloMatch.ME;
  private dirty = true;
  private lastFights: ChessRoundReport | null = null;
  private recorded = false;
  selected = -1;
  armedGear = -1;
  pickedMaterials: number[] = [];
  opponent: string | null = null;
  botsDone = false;

  constructor(readonly world: ChessSoloWorld, private readonly panels: ChessSoloPanels, private readonly record: ChessSoloRecord, private readonly rank: ChessRankScreen, level: ChessBotLevel) {
    const seed = (Math.random() * 0x7fffffff) >>> 0, rng = new ChessRng(seed ^ 0x5bd1e995);
    const seats: ChessSeat[] = [{ id: ChessSoloMatch.ME, name: PlayerProfile.storedNick() || "나", bot: false }];
    ChessSoloMatch.BOT_NAMES.forEach((name, i) => seats.push({ id: "ai" + (i + 1), name, bot: true }));
    this.game = new ChessGame(seed, seats);
    this.bots = seats.filter((s) => s.bot).map((s) => ChessBot.random(s.id, rng, level));
    this.prep = new ChessPrepBoard(world.shelf);
    this.state = new ChessPrepState(this);
    this.state.enter();
  }

  get me(): ChessPlayer { return this.game.player(ChessSoloMatch.ME); }
  get shown(): ChessPlayer { return this.game.player(this.shownId); }
  get fighting(): boolean { return this.game.phase === "combat"; }
  get boardOpen(): boolean { return this.state.showsBoard && this.shownId === ChessSoloMatch.ME && this.game.phase === "prep" && this.me.alive; }

  face(id: string): string {
    return this.world.players.faces[this.indexOf(id)] || "";
  }

  unitFace(id: ChessUnitId): string {
    return this.world.faces.of(id);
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
    for (const bot of this.bots) bot.act(this.game);
    this.dirty = true;
  }

  showPrep(): void {
    this.botsDone = false;
    this.opponent = null;
    this.world.replay.stop();
    this.panels.top.roundLine("라운드 " + this.game.round + " · " + (ChessRoundPlan.kind(this.game.round) === "monster" ? "몬스터" : "대전"));
    this.placeAvatars(this.shownId, null);
    this.dirty = true;
  }

  startFights(report: ChessRoundReport): void {
    this.panels.orbs.close();
    this.lastFights = report;
    this.prep.clear();
    this.playFightOf(this.shownId, report);
  }

  playFightOf(id: string, report: ChessRoundReport): void {
    const fight = report.fights.find((f) => f.home === id || (!f.ghost && f.away === id)) || report.fights.find((f) => f.home === ChessSoloMatch.ME);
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
    const fresh = report.kind === "monster" ? ChessRoundPlan.rewards(report.round) : 0;
    const line = ChessResultText.line(report, ChessSoloMatch.ME, fresh);
    this.panels.banner.flash(line.text, line.tone, ChessResultState.SECONDS);
    const o = report.outcomes.find((x) => x.player === this.shownId);
    const shownIndex = this.indexOf(this.shownId);
    if (o) this.world.players.cheer(shownIndex, o.outcome === "win");
    if (!this.me.alive && !this.recorded) this.recordRank();
    this.dirty = true;
  }

  showOver(): void {
    if (!this.recorded) this.recordRank();
    this.world.replay.stop();
    this.watch(ChessSoloMatch.ME);
  }

  fastForward(): void {
    let guard = 0;
    while (!this.game.over && guard++ < ChessBalance.MAX_ROUNDS * 2) {
      this.runBots();
      this.game.playRound();
    }
    this.rank.show(this, false);
    this.dirty = true;
  }

  update(dt: number): void {
    this.state.update(dt);
    if (this.state.showsBoard) {
      if (this.dirty) this.prep.sync(this.shown, this.shown === this.me ? this.selected : -1);
      this.prep.update(dt);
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
    this.world.replay.stop();
    this.panels.orbs.close();
  }

  buy(slot: number): void { this.act({ t: "buy", slot }); }
  reroll(): void { this.act({ t: "reroll" }); }
  levelUp(): void { this.act({ t: "xp" }); }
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
    this.state.skip();
  }

  watch(id: string): void {
    if (!this.game.players.some((p) => p.id === id)) return;
    this.shownId = id;
    this.selected = -1;
    this.armedGear = -1;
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

  ghostOf(kind: "piece" | "gear", key: number): HTMLElement | null {
    if (kind === "gear") {
      const gear = this.me.gears[key];
      return gear ? ChessDom.make("div", "chip gear", ChessUnitText.icon(gear)) : null;
    }
    const piece = this.me.find(key);
    return piece ? ChessDom.img(this.unitFace(piece.unit), "ghost-face") : null;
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
      this.act({ t: "equip", gear, key });
      return;
    }
    this.select(key);
  }

  tapCell(cell: number): void {
    if (cell >= 0 && this.selected >= 0 && this.shown === this.me && this.me.find(this.selected)) {
      this.moveTo(this.selected, { kind: "board", spot: cell });
      return;
    }
    if (this.selected >= 0 || this.armedGear >= 0) {
      this.selected = -1;
      this.armedGear = -1;
      this.dirty = true;
    }
  }

  tapBench(spot: number): void {
    if (this.selected >= 0 && this.me.find(this.selected)) this.moveTo(this.selected, { kind: "bench", spot });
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

  dropGear(index: number, target: ChessDropTarget): void {
    if (!target || target.kind === "sell") return;
    const piece = this.me.at(target.kind, target.spot);
    if (piece) this.act({ t: "equip", gear: index, key: piece.key });
  }

  private moveTo(key: number, target: { kind: "board" | "bench"; spot: number }): void {
    const piece = this.me.find(key);
    if (!piece) return;
    if (piece.zone === target.kind && piece.spot === target.spot) {
      this.dirty = true;
      return;
    }
    if (this.act({ t: "move", key, zone: target.kind, spot: target.spot })) this.selected = -1;
  }

  private act(req: ChessRequest): boolean {
    if (this.shownId !== ChessSoloMatch.ME) this.watch(ChessSoloMatch.ME);
    const reply = this.game.apply(ChessSoloMatch.ME, req);
    if (!reply.ok) this.panels.toast.say(reply.reason);
    this.dirty = true;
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
    this.recorded = true;
    const fresh = this.record.add(this.me.rank);
    this.rank.show(this, fresh);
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
      case "Space": m.watch(ChessSoloMatch.ME); break;
      case "Escape": m.tapCell(-1); break;
      default: return;
    }
    e.preventDefault();
  }
}

class ChessSoloApp {
  static readonly MENU_TURN_SPEED = 0.08;
  static readonly GAME_ZOOM = 0.96;
  private readonly world: ChessSoloWorld;
  private readonly record = new ChessSoloRecord();
  private panels!: ChessSoloPanels;
  private start!: ChessStartScreen;
  private rank!: ChessRankScreen;
  private match: ChessSoloMatch | null = null;
  private level: ChessBotLevel = "normal";
  private turn = 0;
  private last = 0;
  private lower = -1;

  constructor(private readonly libs: ThreeLibs, private readonly gauge: LoadGauge<ChessLabStep>) {
    this.world = new ChessSoloWorld(libs, ChessDom.byId<HTMLCanvasElement>("view"));
    void this.boot().catch((error: unknown) => gauge.fail("화면을 준비하지 못했어요: " + LoadGauge.describe(error)));
  }

  get current(): ChessSoloMatch | null { return this.match; }

  private async boot(): Promise<void> {
    await this.world.build(this.gauge);
    const relay = new ChessCommandRelay(() => this.match);
    this.panels = new ChessSoloPanels(relay);
    this.start = new ChessStartScreen((level) => this.begin(level));
    this.rank = new ChessRankScreen(() => this.match && this.match.fastForward(), () => this.begin(this.level), () => this.toMenu());
    new ChessPointerDesk(ChessDom.byId<HTMLCanvasElement>("view"), new ChessGroundPicker(this.libs.THREE, this.world.stage.camera, ChessDom.byId<HTMLCanvasElement>("view")), () => this.match);
    new ChessSoloKeys(() => this.match);
    ChessDom.byId("btnExit").addEventListener("click", () => {
      if (confirm("게임을 그만두고 처음 화면으로 갈까요?")) this.toMenu();
    });
    this.toMenu();
    this.gauge.finish();
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  private begin(level: ChessBotLevel): void {
    this.level = level;
    if (this.match) this.match.end();
    this.world.backdrop.stop();
    this.start.hide();
    this.rank.hide();
    this.panels.visible = true;
    this.world.playing = true;
    this.lower = -1;
    this.match = new ChessSoloMatch(this.world, this.panels, this.record, this.rank, level);
  }

  private toMenu(): void {
    if (this.match) this.match.end();
    this.match = null;
    this.world.playing = false;
    this.panels.visible = false;
    this.rank.hide();
    this.start.show(this.record);
    [0, 1, 2, 3].forEach((i) => this.world.players.stand(i, i < 2 ? i : -1));
    this.world.backdrop.next();
  }

  private aim(dt: number): void {
    if (!this.match) {
      this.turn += dt * ChessSoloApp.MENU_TURN_SPEED;
      this.world.stage.aim(this.turn, 1, 0);
      return;
    }
    const dock = Math.round(this.panels.bottomHeight()), lower = Math.round(dock * 0.45);
    if (lower !== this.lower) {
      this.lower = lower;
      document.documentElement.style.setProperty("--dock", dock + "px");
      this.world.stage.aim(0, ChessSoloApp.GAME_ZOOM, lower);
    }
  }

  private frame(t: number): void {
    requestAnimationFrame((next) => this.frame(next));
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    this.aim(dt);
    if (this.match) {
      this.match.update(dt);
      this.world.replay.update(dt);
      this.panels.update(dt);
    } else this.world.backdrop.update(dt);
    this.world.fx.update(dt, t);
    this.world.players.update(dt);
    this.world.stage.draw();
    this.world.quality.update(dt);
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
