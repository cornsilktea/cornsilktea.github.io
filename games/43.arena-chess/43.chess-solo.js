"use strict";
class ChessSoloBoot {
    constructor(importer) {
        this.lab = null;
        this.three = null;
        if (/[?&]lab\b/.test(location.search)) {
            document.body.classList.add("lab");
            this.lab = new ChessLabBoot(importer);
            return;
        }
        const gauge = ChessLabLoading.gauge();
        this.three = new ThreeBoot(gauge, "library", importer, (libs) => new ChessSoloApp(libs, gauge));
    }
    get app() { return this.three ? this.three.started : null; }
}
class ChessCardStudio extends CharacterPortraitStudio {
    constructor(cardThree, renderer) {
        super(cardThree, renderer, ChessCardStudio.CARD_SIZE);
        this.cardThree = cardThree;
    }
    frame(root, camera) {
        const box = new this.cardThree.Box3().setFromObject(root), size = box.getSize(new this.cardThree.Vector3()), S = ChessCardStudio;
        const focus = box.getCenter(new this.cardThree.Vector3());
        const distance = size.y * S.BODY_HALF / Math.tan(CharacterPortraitStudio.FOV / 2 * Math.PI / 180) + size.z * 0.5;
        camera.position.set(focus.x, focus.y + size.y * S.LIFT, focus.z + distance);
        camera.lookAt(focus);
    }
}
ChessCardStudio.CARD_SIZE = 256;
ChessCardStudio.BODY_HALF = 0.56;
ChessCardStudio.LIFT = 0.04;
class ChessCardPose {
    constructor(THREE, kit) {
        this.THREE = THREE;
        this.kit = kit;
    }
    apply(model, look) {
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
ChessCardPose.TURN = -0.45;
ChessCardPose.MOMENT = 0.3;
class ChessUnitFaces {
    constructor(libs, kit, studio, cards) {
        this.faces = new Map();
        this.arts = new Map();
        const pose = new ChessCardPose(libs.THREE, kit);
        for (const id of ChessUnitBook.IDS) {
            const look = ChessModelMap.lookOf(id);
            const make = () => libs.SkeletonUtils.clone(kit.chars[look.model]);
            this.faces.set(id, studio.shoot("unit-" + id, make) || "");
            this.arts.set(id, cards.shoot("card-" + id, () => pose.apply(make(), look)) || "");
        }
    }
    of(id) {
        return this.faces.get(id) || "";
    }
    art(id) {
        return this.arts.get(id) || this.of(id);
    }
}
class ChessSoloWorld {
    constructor(libs, canvas) {
        this.libs = libs;
        this.soloLooks = [];
        this.playing = false;
        SinglePassMaterials.enable(libs.THREE);
        this.stage = new ChessLabStage(libs.THREE, canvas);
        const touch = matchMedia("(pointer: coarse)").matches;
        this.quality = new ChessLabQuality(this.stage.renderer, this.stage.sun, touch, () => true);
    }
    async build(gauge) {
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
        while (looks.length < ChessSoloWorld.LOOK_COUNT)
            looks.push(CharacterLooks.random());
        this.soloLooks.push(...looks);
        this.players = new ChessLabPlayers(this.libs, characters, scene, studio, looks);
        this.faces = new ChessUnitFaces(this.libs, assets.kit, studio, new ChessCardStudio(THREE, this.stage.renderer));
        void gauge.phase("warm");
        this.warm();
        this.replay = new ChessReplay(this.shelf, this.fx, this.bars);
        this.backdrop = new ChessLoopReplay(this.shelf, this.fx, this.bars);
        this.quality.restore();
    }
    warm() {
        const scene = this.stage.scene, roots = [...this.fx.warmRoots(), ...this.rankUp.warmRoots()], views = this.shelf.all();
        roots.forEach((root, i) => { root.position.set((i % 6 - 2.5) * 120, 0, Math.floor(i / 6) * 120); scene.add(root); });
        views.forEach((view, i) => { view.root.visible = true; view.root.position.set((i % 10 - 4.5) * 90, 0, (Math.floor(i / 10) - 3) * 90); scene.add(view.root); });
        this.finisher.showForWarm();
        this.stage.draw();
        for (const root of roots)
            root.removeFromParent();
        for (const view of views) {
            view.root.visible = false;
            view.root.removeFromParent();
        }
        this.rankUp.settle();
        this.finisher.settle();
    }
}
ChessSoloWorld.LOOK_COUNT = 4;
class ChessStatPreview {
    constructor() {
        this.byKey = new Map();
    }
    get(key) {
        return this.byKey.get(key) ?? null;
    }
    refresh(p) {
        this.byKey.clear();
        const board = p.board().sort((a, b) => a.spot - b.spot);
        const bench = p.pieces.filter((x) => x.zone === "bench");
        this.read(board, new ChessSquadSide(board.map((x) => ChessStatPreview.army(x, x.spot)), ""));
        this.read(bench, new ChessBenchSide(bench.map((x, i) => ChessStatPreview.army(x, i)), ""));
    }
    read(pieces, side) {
        if (!pieces.length)
            return;
        const combat = new ChessCombat([side, new ChessBenchSide([], "")], ChessStatPreview.SEED);
        pieces.forEach((piece, i) => {
            const f = combat.fighters[i];
            if (f)
                this.byKey.set(piece.key, f);
        });
    }
    static army(piece, cell) {
        return { unit: piece.unit, star: piece.star, items: [...piece.items], cell };
    }
}
ChessStatPreview.SEED = 1;
class ChessPrepBoard {
    constructor(shelf, bars) {
        this.shelf = shelf;
        this.bars = bars;
        this.preview = new ChessStatPreview();
        this.views = new Map();
        this.rows = [];
        this.now = 0;
        this.dragKey = -1;
    }
    spotFor(piece) {
        return ChessBoardGeometry.zoneSpot(piece.zone, piece.spot);
    }
    get facing() { return -Math.PI / 2; }
    get barTeam() { return 0; }
    ringOf(piece, selected) {
        return piece.key === selected ? ChessPrepBoard.PICKED : ChessStarRank.RING[piece.star];
    }
    sync(p, selected, benchOnly) {
        this.preview.refresh(p);
        const keep = new Set();
        for (const piece of p.pieces) {
            if (piece.zone === "limbo" || (benchOnly && piece.zone === "board"))
                continue;
            keep.add(piece.key);
            const entry = this.entryOf(piece);
            if (!entry)
                continue;
            const spot = this.spotFor(piece);
            if (piece.key !== this.dragKey)
                entry.view.settle(spot);
            entry.view.face(this.facing);
            entry.view.tint(this.ringOf(piece, selected));
            entry.items = piece.items;
        }
        this.views.forEach((entry, key) => {
            if (keep.has(key))
                return;
            this.shelf.give(entry.view);
            this.views.delete(key);
        });
        this.rows.length = 0;
        this.views.forEach((entry, key) => this.rows.push({ view: entry.view, fighter: this.preview.get(key) ?? ChessPrepBoard.STILL, stars: entry.star, items: entry.items }));
    }
    spotOf(key) {
        const entry = this.views.get(key);
        return entry ? entry.view.spot : null;
    }
    carry(key, at) {
        this.dragKey = at ? key : -1;
        const entry = this.views.get(key);
        if (entry && at)
            entry.view.lift(at, ChessPrepBoard.LIFT);
    }
    clear() {
        this.views.forEach((entry) => this.shelf.give(entry.view));
        this.views.clear();
        this.rows.length = 0;
        this.bars.draw(this.rows);
        this.dragKey = -1;
    }
    update(dt) {
        this.now += dt;
        this.views.forEach((entry) => entry.view.update(dt, this.now));
        this.bars.draw(this.rows, this.barTeam);
    }
    entryOf(piece) {
        const entry = this.views.get(piece.key);
        if (entry && entry.unit === piece.unit && entry.star === piece.star)
            return entry;
        if (entry) {
            this.shelf.give(entry.view);
            this.views.delete(piece.key);
        }
        const view = this.shelf.takeOrMake(piece.unit);
        if (!view)
            return null;
        view.enter(piece.key, 0, this.spotFor(piece), this.now);
        view.resize(ChessStarRank.size(piece.unit, piece.star));
        const made = { view, unit: piece.unit, star: piece.star, items: piece.items };
        this.views.set(piece.key, made);
        return made;
    }
}
ChessPrepBoard.PICKED = 0xD97B4F;
ChessPrepBoard.LIFT = 34;
ChessPrepBoard.STILL = { hp: 1, maxHp: 1, mana: 0, manaMax: 1, shield: 0, team: 0 };
class ChessFoeBenchBoard extends ChessPrepBoard {
    constructor() {
        super(...arguments);
        this.shownKey = "";
    }
    spotFor(piece) {
        return ChessBoardGeometry.foeBenchSpot(piece.spot);
    }
    get facing() { return Math.PI / 2; }
    get barTeam() { return 1; }
    ringOf() {
        return ChessPalette.TEAM[1];
    }
    show(foe) {
        if (!foe) {
            if (this.shownKey)
                this.clear();
            this.shownKey = "";
            return;
        }
        this.shownKey = foe.id;
        this.sync(foe, -1, true);
    }
}
class ChessGroundPicker {
    constructor(THREE, camera, canvas) {
        this.THREE = THREE;
        this.camera = camera;
        this.canvas = canvas;
        this.ray = new THREE.Raycaster();
        this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        this.hit = new THREE.Vector3();
        this.ndc = new THREE.Vector2();
    }
    ground(x, y) {
        const rect = this.canvas.getBoundingClientRect();
        this.ndc.set((x - rect.left) / rect.width * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
        this.ray.setFromCamera(this.ndc, this.camera);
        return this.ray.ray.intersectPlane(this.plane, this.hit) ? { x: this.hit.x, z: this.hit.z } : null;
    }
    slot(x, y) {
        const at = this.ground(x, y);
        if (!at)
            return null;
        const G = ChessBoardGeometry;
        let best = null, bestDistance = G.CELL * ChessGroundPicker.REACH;
        for (let cell = 0; cell < ChessHex.SIDE_CELLS; cell++) {
            const spot = G.spot(cell), d = Math.hypot(spot.x - at.x, spot.z - at.z);
            if (d < bestDistance) {
                bestDistance = d;
                best = { kind: "board", spot: cell };
            }
        }
        for (let slot = 0; slot < ChessBalance.BENCH_SLOTS; slot++) {
            const spot = G.benchSpot(slot), d = Math.hypot(spot.x - at.x, spot.z - at.z);
            if (d < Math.min(bestDistance, G.BENCH_GAP * ChessGroundPicker.REACH)) {
                bestDistance = d;
                best = { kind: "bench", spot: slot };
            }
        }
        return best;
    }
}
ChessGroundPicker.REACH = 0.62;
class ChessDragGhost {
    constructor() {
        this.root = ChessDom.byId("dragGhost");
    }
    show(html, x, y) {
        this.root.textContent = "";
        if (html)
            this.root.appendChild(html);
        this.root.hidden = !html;
        this.move(x, y);
    }
    move(x, y) {
        this.root.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
    }
    hide() {
        this.root.hidden = true;
    }
}
class ChessPointerDesk {
    constructor(canvas, picker, match) {
        this.canvas = canvas;
        this.picker = picker;
        this.match = match;
        this.hand = null;
        this.ghost = new ChessDragGhost();
        canvas.addEventListener("pointerdown", (e) => this.downOnBoard(e));
        ChessDom.byId("invPanel").addEventListener("pointerdown", (e) => this.downOnGear(e));
        window.addEventListener("pointermove", (e) => this.move(e));
        window.addEventListener("pointerup", (e) => this.up(e));
        window.addEventListener("pointercancel", () => this.cancel());
    }
    downOnBoard(e) {
        const m = this.match();
        if (!m || this.hand)
            return;
        const slot = this.picker.slot(e.clientX, e.clientY);
        if (!m.boardShown && (!slot || slot.kind === "board")) {
            m.tapFighter(this.picker.ground(e.clientX, e.clientY));
            return;
        }
        const piece = slot ? m.shown.at(slot.kind, slot.spot) : null;
        if (piece && m.canDrag(piece))
            this.grab(e, "piece", piece.key);
        else if (piece)
            m.tapPiece(piece.key);
        else
            m.tapSlot(slot);
    }
    downOnGear(e) {
        const m = this.match(), chip = e.target.closest("[data-gear]");
        if (!m || this.hand || !chip)
            return;
        this.grab(e, "gear", Number(chip.dataset.gear));
    }
    grab(e, kind, key) {
        this.hand = { id: e.pointerId, kind, key, x0: e.clientX, y0: e.clientY, moved: false };
        e.preventDefault();
    }
    move(e) {
        const hand = this.hand, m = this.match();
        if (!hand || hand.id !== e.pointerId || !m)
            return;
        if (!hand.moved && Math.hypot(e.clientX - hand.x0, e.clientY - hand.y0) < ChessPointerDesk.MOVE_PX)
            return;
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
    up(e) {
        const hand = this.hand, m = this.match();
        if (!hand || hand.id !== e.pointerId)
            return;
        this.hand = null;
        this.ghost.hide();
        if (!m)
            return;
        if (hand.kind === "piece") {
            m.carry(hand.key, null);
            m.hoverSell(-1);
            if (hand.moved)
                m.dropPiece(hand.key, this.target(e.clientX, e.clientY));
            else
                m.tapPiece(hand.key);
        }
        else if (hand.moved) {
            const target = this.target(e.clientX, e.clientY);
            m.dropGear(hand.key, target && target.kind !== "sell" ? target : null, this.onCanvas(e.clientX, e.clientY) ? this.picker.ground(e.clientX, e.clientY) : null);
        }
        else
            m.armGear(hand.key);
    }
    cancel() {
        const m = this.match();
        if (this.hand && m) {
            m.carry(this.hand.key, null);
            m.hoverSell(-1);
        }
        this.hand = null;
        this.ghost.hide();
    }
    onCanvas(x, y) {
        return document.elementFromPoint(x, y) === this.canvas;
    }
    target(x, y) {
        const under = document.elementFromPoint(x, y);
        if (!under)
            return null;
        if (under.closest("#shopBar"))
            return { kind: "sell" };
        if (under !== this.canvas)
            return null;
        return this.picker.slot(x, y);
    }
}
ChessPointerDesk.MOVE_PX = 8;
class ChessSoloPanels {
    constructor(commands, face) {
        this.tip = new ChessTipBox();
        this.rankUp = new ChessRankUpPop();
        this.banner = new ChessBanner();
        this.toast = new ChessToast();
        this.hud = ChessDom.byId("gameHud");
        this.top = new ChessTopBar(commands);
        this.hp = new ChessHpBoard(commands);
        this.traits = new ChessTraitPanel(this.tip);
        this.inventory = new ChessInventoryPanel(commands, this.tip);
        this.shop = new ChessShopBar(commands, this.tip, face);
        this.info = new ChessInfoCard(commands, this.tip);
        this.orbs = new ChessOrbPicker(commands);
    }
    set visible(on) {
        this.hud.hidden = !on;
        if (!on) {
            this.orbs.close();
            this.tip.hide();
        }
    }
    render(view) {
        this.hp.render(view);
        this.traits.render(view.shown, view);
        this.inventory.render(view);
        this.shop.render(view);
        this.showInfo(view);
    }
    showInfo(view) {
        this.info.render(view.selected >= 0 ? view.shown.find(view.selected) : null, view);
    }
    update(dt) {
        this.rankUp.update(dt);
        this.banner.update(dt);
        this.toast.update(dt);
    }
    bottomHeight() {
        return ChessDom.byId("bottomDock").getBoundingClientRect().height;
    }
}
class ChessMatchDirector {
    constructor(exits) {
        this.exits = exits;
        this.spectating = false;
        this.keepsRecord = false;
    }
    update(dt) { }
    end() { }
    seatRecord(id) { return null; }
    get skippable() { return false; }
    get canFastForward() { return false; }
    get exitQuestion() { return "게임을 그만두고 처음 화면으로 갈까요?"; }
}
class ChessSoloDirector extends ChessMatchDirector {
    constructor(exits, level) {
        super(exits);
        this.myId = ChessSoloDirector.ME;
        this.keepsRecord = true;
        this.mine = new ChessRandomRecord().toSeat();
        const seed = (Math.random() * 0x7fffffff) >>> 0;
        const seats = [{ id: ChessSoloDirector.ME, name: PlayerProfile.storedNick() || "나", bot: false }];
        ChessSoloDirector.BOT_NAMES.forEach((name, i) => seats.push({ id: "ai" + (i + 1), name, bot: true }));
        this.game = new ChessGame(seed, seats);
        this.bots = ChessBotRoster.build(seed, seats, level);
    }
    firstState(match) {
        return new ChessPrepState(match);
    }
    seatRecord(id) {
        return id === this.myId ? this.mine : null;
    }
    submit(req) {
        return this.game.apply(this.myId, req);
    }
    rankButtons(game) {
        return { again: "다시 하기", leave: "처음 화면으로", fast: !game.over };
    }
    get skippable() { return true; }
    get canFastForward() { return true; }
}
ChessSoloDirector.ME = "me";
ChessSoloDirector.BOT_NAMES = ["AI 1", "AI 2", "AI 3"];
class ChessBotRoster {
    static build(seed, seats, level) {
        const rng = new ChessRng(seed ^ ChessBotRoster.SALT);
        return seats.filter((s) => s.bot).map((s) => ChessBot.random(s.id, rng, level));
    }
}
ChessBotRoster.SALT = 0x5bd1e995;
class ChessMatchState {
    constructor(match) {
        this.match = match;
    }
    enter() { }
    skip() { }
    rewatch() { }
    get showsBoard() { return false; }
}
class ChessPrepState extends ChessMatchState {
    constructor() {
        super(...arguments);
        this.total = 0;
        this.left = 0;
        this.botsActed = false;
    }
    enter() {
        this.total = this.left = ChessRoundPlan.prepSeconds(this.match.game.round);
        this.botsActed = false;
        this.match.showPrep();
    }
    update(dt) {
        this.left -= dt;
        if (!this.botsActed && this.total - this.left >= ChessPrepState.BOT_DELAY) {
            this.botsActed = true;
            this.match.runBots();
        }
        if (this.left <= 0) {
            if (!this.match.botsDone)
                this.match.runBots();
            this.match.goTo(new ChessCombatState(this.match, this.match.game.resolve()));
        }
    }
    get showsBoard() { return true; }
    clock() {
        return { label: "준비 " + Math.max(0, Math.ceil(this.left)) + "초", fraction: this.left / this.total, skippable: true };
    }
    skip() {
        if (!this.botsActed)
            this.match.runBots();
        this.botsActed = true;
        this.left = 0;
    }
}
ChessPrepState.BOT_DELAY = 1.2;
class ChessCombatState extends ChessMatchState {
    constructor(match, report) {
        super(match);
        this.report = report;
        this.after = ChessCombatState.AFTER;
    }
    enter() {
        this.match.startFights(this.report);
    }
    update(dt) {
        const replay = this.match.world.replay;
        if (replay.combat && !replay.ended)
            return;
        this.after -= dt;
        if (this.after <= 0)
            this.match.goTo(new ChessResultState(this.match, this.match.game.settle(this.report)));
    }
    clock() {
        const combat = this.match.world.replay.combat, time = combat ? combat.time : 0;
        const label = combat && combat.ended ? "전투 끝" : "전투 " + Math.floor(time) + "초";
        const fraction = combat && !combat.timed ? 1 : 1 - Math.min(1, time / ChessBalance.COMBAT_SECONDS);
        return { label, fraction, skippable: false };
    }
    rewatch() {
        this.match.playFightOf(this.match.shown.id, this.report);
    }
}
ChessCombatState.AFTER = 1.4;
class ChessResultState extends ChessMatchState {
    constructor(match, report) {
        super(match);
        this.report = report;
        this.left = ChessResultState.SECONDS;
    }
    enter() {
        this.match.showResult(this.report);
    }
    update(dt) {
        this.left -= dt;
        if (this.left > 0)
            return;
        if (this.match.finished)
            this.match.goTo(new ChessOverState(this.match));
        else
            this.match.goTo(new ChessPrepState(this.match));
    }
    clock() {
        return { label: "정산", fraction: Math.max(0, this.left) / ChessResultState.SECONDS, skippable: false };
    }
}
ChessResultState.SECONDS = 1.8;
class ChessOverState extends ChessMatchState {
    enter() {
        this.match.showOver();
    }
    update() { }
    get showsBoard() { return true; }
    clock() {
        return { label: this.match.game.over ? "게임 끝" : "탈락", fraction: 0, skippable: false };
    }
}
class ChessResultText {
    static monster(o, orbs) {
        const reward = orbs > 0 ? " · 🎁 보상 " + orbs + "개" : "";
        if (o.outcome === "win")
            return { text: "몬스터 처치!" + reward, tone: "win" };
        const hurt = o.damage > 0 ? " · 체력 −" + o.damage : "";
        return { text: "몬스터를 다 잡지 못했어요" + hurt + reward, tone: "loss" };
    }
    static line(report, me, orbs) {
        const o = report.outcomes.find((x) => x.player === me);
        if (!o)
            return { text: "라운드 " + report.round + " 끝", tone: "info" };
        const hurt = o.damage > 0 ? "  −" + o.damage : "";
        const reward = orbs > 0 ? " · 🎁 보급 " + orbs + "개" : "";
        if (report.kind === "monster")
            return ChessResultText.monster(o, orbs);
        if (o.outcome === "win")
            return { text: "승리!" + reward, tone: "win" };
        if (o.outcome === "loss")
            return { text: "패배" + hurt + reward, tone: "loss" };
        return { text: "무승부" + hurt + reward, tone: "draw" };
    }
}
class ChessSoloMatch {
    constructor(world, panels, record, rank, director) {
        this.world = world;
        this.panels = panels;
        this.record = record;
        this.rank = rank;
        this.director = director;
        this.dirty = true;
        this.lastFights = null;
        this.recorded = false;
        this.starSeen = 0;
        this.inspectClock = 0;
        this.inspected = null;
        this.selected = -1;
        this.armedGear = -1;
        this.pickedMaterials = [];
        this.opponent = null;
        this.botsDone = false;
        this.game = director.game;
        this.shownId = director.myId;
        this.prep = new ChessPrepBoard(world.shelf, world.prepBars);
        this.foeBenchBoard = new ChessFoeBenchBoard(world.shelf, world.foeBars);
        this.state = director.firstState(this);
        this.state.enter();
    }
    get myId() { return this.director.myId; }
    get me() { return this.game.player(this.director.myId); }
    get finished() { return !this.me.alive || this.game.over; }
    get shown() { return this.game.player(this.shownId); }
    get fighting() { return this.game.phase === "combat"; }
    get boardShown() { return this.state.showsBoard; }
    get foeBench() {
        const id = this.opponent;
        return id && !this.state.showsBoard && this.game.players.some((p) => p.id === id) ? this.game.player(id) : null;
    }
    get boardOpen() { return this.state.showsBoard && this.shownId === this.myId && this.game.phase === "prep" && this.me.alive && !this.director.spectating; }
    versusSeats() {
        return this.game.players.map((p) => {
            const bot = this.director.bots.find((b) => b.id === p.id), mine = p.id === this.myId && !this.director.spectating;
            const record = bot ? null : this.director.seatRecord(p.id);
            const units = ChessRandomRecord.unitsOf(record).map((row) => ({ name: ChessUnitBook.get(row.unit).name, face: this.world.faces.of(row.unit), tally: row.tally }));
            return { name: p.seat.name, face: this.face(p.id), me: mine, botStyle: bot ? bot.style.name : null, tally: bot ? null : ChessRandomRecord.tallyOf(record) || new ChessRankTally(), units };
        });
    }
    face(id) {
        return this.world.players.faces[this.indexOf(id)] || "";
    }
    unitFace(id) {
        return this.world.faces.of(id);
    }
    preview(key) {
        return this.prep.preview.get(key);
    }
    unitArt(id) {
        return this.world.faces.art(id);
    }
    goTo(state) {
        this.state = state;
        state.enter();
        this.dirty = true;
    }
    runBots() {
        this.botsDone = true;
        for (const bot of this.director.bots)
            bot.act(this.game);
        this.dirty = true;
    }
    refresh() {
        this.dirty = true;
    }
    say(reason) {
        this.panels.toast.say(reason);
    }
    showPrep() {
        this.botsDone = false;
        this.opponent = null;
        this.inspected = null;
        this.world.replay.stop();
        this.panels.top.roundLine("라운드 " + this.game.round + " · " + (ChessRoundPlan.kind(this.game.round) === "monster" ? "몬스터" : "대전"));
        this.placeAvatars(this.shownId, null);
        this.dirty = true;
    }
    startFights(report) {
        this.panels.orbs.close();
        this.lastFights = report;
        this.playFightOf(this.shownId, report);
    }
    playFightOf(id, report) {
        const fight = report.fights.find((f) => f.home === id || (!f.ghost && f.away === id)) || report.fights.find((f) => f.home === this.myId);
        if (!fight) {
            this.world.replay.stop();
            return;
        }
        const flip = fight.home === id ? 0 : 1;
        const foe = flip === 0 ? fight.away : fight.home;
        this.opponent = foe;
        this.world.replay.play(fight.recipe.combat(true), flip, ChessBalance.TRANSITION_SECONDS);
        this.panels.top.roundLine("라운드 " + report.round + " · " + (report.kind === "monster" ? "몬스터" : (fight.ghost && flip === 0 ? "유령 " : "") + (foe ? this.game.player(foe).seat.name : "")));
        this.placeAvatars(id, foe);
        this.dirty = true;
    }
    showResult(report) {
        const fresh = ChessRoundPlan.rewards(report.round);
        const line = ChessResultText.line(report, this.myId, fresh);
        this.panels.banner.flash(line.text, line.tone, ChessResultState.SECONDS);
        const o = report.outcomes.find((x) => x.player === this.shownId);
        if (o && !this.throwFinisher(o, report))
            this.world.players.cheer(this.indexOf(this.shownId), o.outcome === "win");
        if (!this.me.alive && !this.recorded)
            this.recordRank();
        this.dirty = true;
    }
    throwFinisher(o, report) {
        const foeId = this.opponent;
        if (report.kind === "monster" || !foeId || (o.outcome !== "win" && o.outcome !== "loss"))
            return false;
        const won = o.outcome === "win", flip = this.world.replay.flip;
        const me = this.indexOf(this.shownId), foe = this.indexOf(foeId);
        const thrower = won ? me : foe, target = won ? foe : me;
        const players = this.world.players, from = players.spotOf(thrower), to = players.spotOf(target);
        if (!from || !to)
            return false;
        const fx = this.world.finisher, count = this.world.replay.survivors((won ? flip : 1 - flip), fx.spots);
        const foeOutcome = report.outcomes.find((x) => x.player === foeId);
        const damage = won ? (o.ghost || !foeOutcome ? count : foeOutcome.damage) : o.damage;
        fx.start(count, from, to, damage, () => players.act(thrower, ChessSoloMatch.THROW_CLIP, ChessSoloMatch.THROW_SECONDS, to), () => players.act(target, ChessModelMap.HIT, ChessSoloMatch.HIT_SECONDS, from));
        return true;
    }
    showOver() {
        if (!this.recorded)
            this.recordRank();
        if (this.game.over && !this.director.spectating && this.director.exits.finished)
            this.director.exits.finished();
        this.world.replay.stop();
        this.watch(this.game.over || this.me.alive ? this.myId : this.leaderId());
    }
    leaderId() {
        const alive = this.game.alive().sort((a, b) => b.hp - a.hp);
        return alive.length ? alive[0].id : this.myId;
    }
    fastForward() {
        if (!this.director.canFastForward)
            return;
        let guard = 0;
        while (!this.game.over && guard++ < ChessBalance.MAX_ROUNDS * 2) {
            this.runBots();
            this.game.playRound();
        }
        this.showRank(false);
        this.dirty = true;
    }
    showRank(fresh) {
        this.panels.tip.hide();
        this.rank.show(this, fresh, this.director.rankButtons(this.game));
    }
    update(dt) {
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
            if (!this.inspected.alive || !this.fighting)
                this.inspected = null;
            this.panels.showInfo(this);
        }
        if (this.dirty) {
            this.dirty = false;
            this.cleanSelection();
            this.panels.render(this);
        }
        this.panels.top.clock(this.state.clock());
    }
    end() {
        this.prep.clear();
        this.foeBenchBoard.clear();
        this.world.replay.stop();
        this.panels.orbs.close();
        this.director.end();
    }
    buy(slot) { this.act({ t: "buy", slot }); }
    reroll() { this.act({ t: "reroll" }); }
    levelUp() { this.act({ t: "level" }); }
    lock() { this.act({ t: "lock", on: !this.me.shop.locked }); }
    sell(key) {
        if (this.act({ t: "sell", key }) && this.selected === key)
            this.selected = -1;
    }
    sellSelected() {
        if (this.selected >= 0 && this.shown === this.me)
            this.sell(this.selected);
    }
    select(key) {
        this.selected = this.selected === key ? -1 : key;
        this.dirty = true;
    }
    pickMaterial(index) {
        const at = this.pickedMaterials.indexOf(index);
        if (at >= 0)
            this.pickedMaterials.splice(at, 1);
        else
            this.pickedMaterials = [...this.pickedMaterials, index].slice(-2);
        this.armedGear = -1;
        this.dirty = true;
    }
    craft() {
        const [a, b] = this.pickedMaterials;
        if (a === undefined || b === undefined) {
            this.panels.toast.say("materials");
            return;
        }
        this.pickedMaterials = [];
        this.act({ t: "craft", a, b });
    }
    openOrb() {
        const offer = this.me.orbs[0];
        if (offer)
            this.panels.orbs.show(offer);
    }
    chooseOrb(choice) {
        this.act({ t: "orb", index: 0, choice });
        this.panels.orbs.close();
    }
    skipPrep() {
        if (this.director.skippable)
            this.state.skip();
    }
    watch(id) {
        if (!this.game.players.some((p) => p.id === id))
            return;
        this.shownId = id;
        this.selected = -1;
        this.armedGear = -1;
        this.inspected = null;
        if (this.fighting)
            this.state.rewatch();
        else {
            this.prep.clear();
            this.placeAvatars(id, null);
        }
        this.dirty = true;
    }
    cycleWatch(step) {
        const list = this.game.players, at = list.findIndex((p) => p.id === this.shownId);
        this.watch(list[(at + step + list.length) % list.length].id);
    }
    ghostOf(gearIndex) {
        const gear = this.me.gears[gearIndex];
        return gear ? ChessDom.make("div", "chip gear", ChessUnitText.icon(gear)) : null;
    }
    canDrag(piece) {
        return this.shown === this.me && this.me.alive && !!this.me.find(piece.key) && (piece.zone === "bench" || this.boardOpen);
    }
    carry(key, at) {
        this.prep.carry(key, at);
        if (!at)
            this.dirty = true;
    }
    hoverSell(key) {
        const piece = key >= 0 ? this.me.find(key) : null;
        this.panels.shop.selling(piece ? piece.sellValue() : null);
    }
    tapPiece(key) {
        if (this.armedGear >= 0 && this.shown === this.me) {
            const gear = this.armedGear;
            this.armedGear = -1;
            this.equipTo(gear, key);
            return;
        }
        this.inspected = null;
        this.select(key);
    }
    tapSlot(slot) {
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
    tapFighter(at) {
        const fighter = at ? this.world.replay.pickAt(at) : null;
        if (fighter && this.armedGear >= 0) {
            const piece = this.pieceOf(fighter), gear = this.armedGear;
            this.armedGear = -1;
            if (piece)
                this.equipTo(gear, piece.key);
            else
                this.panels.toast.say("not-mine");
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
    armGear(index) {
        this.armedGear = this.armedGear === index ? -1 : index;
        this.pickedMaterials = [];
        this.dirty = true;
    }
    dropPiece(key, target) {
        if (!target) {
            this.dirty = true;
            return;
        }
        if (target.kind === "sell")
            this.sell(key);
        else
            this.moveTo(key, target);
    }
    dropGear(index, target, at) {
        if (!this.boardShown && (!target || target.kind === "board")) {
            const fighter = at ? this.world.replay.pickAt(at) : null, piece = fighter ? this.pieceOf(fighter) : null;
            if (piece)
                this.equipTo(index, piece.key);
            else if (fighter)
                this.panels.toast.say("not-mine");
            return;
        }
        if (!target || target.kind === "sell")
            return;
        const piece = this.me.at(target.kind, target.spot);
        if (piece)
            this.equipTo(index, piece.key);
    }
    equipTo(gear, key) {
        const piece = this.me.find(key);
        if (this.act({ t: "equip", gear, key }) && piece && piece.zone === "board" && this.fighting)
            this.panels.toast.say("next-fight");
    }
    pieceOf(fighter) {
        if (this.shown !== this.me || fighter.team !== this.world.replay.flip || fighter.summon)
            return null;
        const start = this.world.replay.startOf(fighter.uid);
        if (start < 0)
            return null;
        const piece = this.me.at("board", ChessHex.sideToCombat(start, fighter.team));
        return piece && piece.unit === fighter.spec.id ? piece : null;
    }
    watchStars() {
        const events = this.me.stats.starEvents;
        while (this.starSeen < events.length) {
            const event = events[this.starSeen++];
            const star = event.star, piece = this.me.pieces.find((x) => x.unit === event.unit && x.star === star);
            this.panels.rankUp.show(ChessUnitBook.get(event.unit).name, star, this.unitFace(event.unit));
            if (piece && this.shown === this.me && (this.state.showsBoard || piece.zone === "bench"))
                this.world.rankUp.play(ChessBoardGeometry.zoneSpot(piece.zone, piece.spot), star);
        }
    }
    moveTo(key, target) {
        const piece = this.me.find(key);
        if (!piece)
            return;
        if (piece.zone === target.kind && piece.spot === target.spot) {
            this.dirty = true;
            return;
        }
        if (this.act({ t: "move", key, zone: target.kind, spot: target.spot }))
            this.selected = -1;
    }
    act(req) {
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
        if (!reply)
            return true;
        if (!reply.ok)
            this.panels.toast.say(reply.reason);
        return reply.ok;
    }
    cleanSelection() {
        if (this.selected >= 0 && !this.shown.find(this.selected))
            this.selected = -1;
        if (this.armedGear >= this.me.gears.length)
            this.armedGear = -1;
        this.pickedMaterials = this.pickedMaterials.filter((i) => i < this.me.materials.length);
    }
    indexOf(id) {
        return this.game.players.findIndex((p) => p.id === id);
    }
    placeAvatars(shownId, foe) {
        this.game.players.forEach((p, i) => {
            const spot = p.id === shownId ? ChessSoloMatch.SPOT_ME : p.id === foe ? ChessSoloMatch.SPOT_FOE : -1;
            this.world.players.stand(i, spot);
            this.world.players.cheer(i, false);
        });
    }
    recordRank() {
        if (this.director.spectating && !this.game.over)
            return;
        this.recorded = true;
        const final = this.me.stats.final, units = final ? final.units.map((u) => u.unit) : [];
        if (!this.director.spectating && this.director.exits.placed)
            this.director.exits.placed(this.me.rank, units);
        this.showRank(this.director.keepsRecord ? this.record.add(this.me.rank, units) : false);
    }
}
ChessSoloMatch.SPOT_ME = 0;
ChessSoloMatch.SPOT_FOE = 1;
ChessSoloMatch.THROW_CLIP = "Throw";
ChessSoloMatch.THROW_SECONDS = 1.0;
ChessSoloMatch.HIT_SECONDS = 0.8;
ChessSoloMatch.INSPECT_SECONDS = 0.25;
class ChessSoloKeys {
    constructor(match) {
        this.match = match;
        window.addEventListener("keydown", (e) => this.press(e));
    }
    press(e) {
        const m = this.match();
        if (!m || e.repeat)
            return;
        switch (e.code) {
            case "KeyJ":
                m.reroll();
                break;
            case "KeyK":
                m.levelUp();
                break;
            case "KeyL":
                m.sellSelected();
                break;
            case "KeyQ":
                m.cycleWatch(-1);
                break;
            case "KeyE":
                m.cycleWatch(1);
                break;
            case "Space":
                m.watch(m.myId);
                break;
            case "Escape":
                m.tapSlot(null);
                break;
            default: return;
        }
        e.preventDefault();
    }
}
class ChessSoloApp {
    constructor(libs, gauge) {
        this.libs = libs;
        this.gauge = gauge;
        this.record = new ChessSoloRecord();
        this.match = null;
        this.room = null;
        this.versus = new ChessVersusCurtain();
        this.level = "normal";
        this.turn = 0;
        this.last = 0;
        this.lower = -1;
        this.fightMix = 0;
        this.world = new ChessSoloWorld(libs, ChessDom.byId("view"));
        void this.boot().catch((error) => gauge.fail("화면을 준비하지 못했어요: " + LoadGauge.describe(error)));
    }
    get current() { return this.match; }
    get live() { return this.versus.open ? null : this.match; }
    async boot() {
        await this.world.build(this.gauge);
        const relay = new ChessCommandRelay(() => this.live);
        this.panels = new ChessSoloPanels(relay, (id) => this.world.faces.of(id));
        this.start = new ChessStartScreen((level) => this.begin(level));
        this.rank = new ChessRankScreen(() => this.match && this.match.fastForward(), () => this.match && this.match.director.exits.again(), () => this.match && this.match.director.exits.leave());
        new ChessPointerDesk(ChessDom.byId("view"), new ChessGroundPicker(this.libs.THREE, this.world.stage.camera, ChessDom.byId("view")), () => this.live);
        new ChessSoloKeys(() => this.live);
        new ChessFullscreenDoor();
        ChessDom.byId("btnExit").addEventListener("click", () => {
            const match = this.match;
            if (match && confirm(match.director.exitQuestion))
                match.director.exits.leave();
        });
        this.room = new ChessRoomController(this, () => this.start.level);
        this.toMenu();
        this.gauge.finish();
        this.room.resume();
        this.last = performance.now();
        requestAnimationFrame((t) => this.frame(t));
    }
    begin(level) {
        this.level = level;
        if (this.room)
            this.room.quit();
        this.world.soloLooks[0] = new PlayerProfile().look;
        this.world.soloLooks.forEach((look, i) => this.world.players.dress(i, look));
        this.play(new ChessSoloDirector({ again: () => this.begin(this.level), leave: () => this.toMenu() }, level));
    }
    play(director) {
        if (this.match)
            this.match.end();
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
    dressSeat(index, look) {
        this.world.players.dress(index, look);
    }
    seatFace(index) {
        return this.world.players.faces[index] || "";
    }
    closeRank() {
        this.rank.hide();
    }
    toMenu(showStart = true) {
        if (this.match)
            this.match.end();
        this.match = null;
        this.versus.close();
        this.world.playing = false;
        this.panels.visible = false;
        this.rank.hide();
        if (showStart)
            this.start.show(this.record);
        else
            this.start.hide();
        [0, 1, 2, 3].forEach((i) => this.world.players.stand(i, i < 2 ? i : -1));
        this.world.backdrop.next();
    }
    aim(dt) {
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
    frame(t) {
        requestAnimationFrame((next) => this.frame(next));
        const dt = Math.min(0.1, (t - this.last) / 1000);
        this.last = t;
        this.aim(dt);
        if (this.match)
            this.match.director.update(dt);
        if (this.match && this.versus.open)
            this.versus.update(dt);
        else if (this.match) {
            this.match.update(dt);
            this.world.replay.update(dt);
            this.panels.update(dt);
        }
        else
            this.world.backdrop.update(dt);
        this.world.fx.update(dt, t);
        this.world.rankUp.update(dt);
        this.world.finisher.update(dt);
        this.world.players.update(dt);
        this.world.stage.draw();
        this.world.quality.update(dt);
    }
}
ChessSoloApp.MENU_TURN_SPEED = 0.08;
ChessSoloApp.GAME_ZOOM = 1.06;
ChessSoloApp.DOCK_LIFT = 0.8;
ChessSoloApp.FIGHT_ZOOM = 1.2;
ChessSoloApp.FIGHT_LIFT = 0.5;
ChessSoloApp.CAMERA_EASE = 4;
class ChessFullscreenDoor {
    constructor() {
        const Keeper = window.FullscreenKeeper;
        if (!Keeper || !matchMedia("(pointer: coarse)").matches)
            return;
        document.addEventListener("click", (e) => {
            if (e.target.closest(ChessFullscreenDoor.OPENERS))
                new Keeper(document).enter();
        }, true);
    }
}
ChessFullscreenDoor.OPENERS = "#btnStart, #btnAgain, #btnCreate, #btnRandom, #btnJoin, #btnRoomStart";
class ChessCommandRelay {
    constructor(match) {
        this.match = match;
    }
    buy(slot) { this.match()?.buy(slot); }
    reroll() { this.match()?.reroll(); }
    levelUp() { this.match()?.levelUp(); }
    lock() { this.match()?.lock(); }
    sell(key) { this.match()?.sell(key); }
    select(key) { this.match()?.select(key); }
    pickMaterial(index) { this.match()?.pickMaterial(index); }
    craft() { this.match()?.craft(); }
    openOrb() { this.match()?.openOrb(); }
    chooseOrb(choice) { this.match()?.chooseOrb(choice); }
    skipPrep() { this.match()?.skipPrep(); }
    watch(id) { this.match()?.watch(id); }
}
