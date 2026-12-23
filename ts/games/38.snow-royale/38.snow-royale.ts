type SnScreenName = "start" | "lobby" | "game" | "party";

class SnPlayOptions {
  readonly speed: number;
  readonly mode: SnMode;
  readonly seed: number;
  readonly offline: boolean;
  readonly watchOnly: boolean;
  readonly showNet: boolean;
  constructor(search: string) {
    const params = new URLSearchParams(search);
    this.speed = Math.max(0.25, Math.min(8, Number(params.get("speed")) || 1));
    this.mode = params.get("mode") === "solo" ? "solo" : "duos";
    this.seed = Number(params.get("seed")) || Math.floor(Math.random() * 1e9);
    this.watchOnly = params.has("watch");
    this.offline = params.has("offline") || this.watchOnly;
    this.showNet = params.has("net");
  }
}

class SnTimeText {
  static clock(seconds: number): string {
    const s = Math.max(0, Math.floor(seconds));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
}

class SnBotLooks {
  static make(seed: number): CharacterLook {
    const random = new SnSeededRandom(seed);
    const look = CharacterLooks.createDefault();
    look.c = random.int(CharacterCatalog.RANDOM_TYPE_COUNT);
    CharacterCatalog.COLOR_PARTS.forEach((part) => { look.p[part.key] = random.next() < 0.15 ? 0 : 1 + random.int(part.set.length); });
    return look;
  }
}

class SnSpectatorState {
  watched = 0;
  overview = false;
  private switchAt = -1;

  pick(num: number): void { this.watched = num; this.overview = false; this.switchAt = -1; }
  toggleOverview(): void { this.overview = !this.overview; }

  step(engine: SnEngine, delta: number): void {
    const n = engine.players.length;
    for (let k = 1; k <= n; k++) {
      const num = (this.watched + delta * k + n * 4) % n;
      if (engine.players[num].life !== "out") { this.pick(num); return; }
    }
  }

  follow(engine: SnEngine, nowMs: number): void {
    const p = engine.players[this.watched];
    if (!p || p.life !== "out") { this.switchAt = -1; return; }
    if (this.switchAt < 0) { this.switchAt = nowMs + 2000; return; }
    if (nowMs < this.switchAt) return;
    const mate = engine.teams[p.team].members.find((m) => m.life === "alive" || m.life === "down");
    const best = mate || engine.players.filter((m) => m.life === "alive").sort((a, b) => b.kills - a.kills)[0];
    if (best) this.pick(best.num);
    this.switchAt = -1;
  }

  startFrom(engine: SnEngine, me: SnPlayer | null): void {
    if (!me) { const first = engine.players.find((m) => m.life !== "out"); this.pick(first ? first.num : 0); return; }
    const mate = engine.teams[me.team].members.find((m) => m !== me && (m.life === "alive" || m.life === "down"));
    const killer = me.killedBy >= 0 ? engine.players[me.killedBy] : null;
    const target = mate || (killer && killer.life !== "out" ? killer : null) || engine.players.find((m) => m.life === "alive");
    this.pick(target ? target.num : me.num);
  }
}

abstract class SnMatchDriver {
  abstract readonly engine: SnEngine;
  abstract readonly source: SnSceneSource;
  abstract readonly myNum: number;
  abstract tick(dt: number, nowMs: number): SnEvent[];
  readonly online: boolean = false;
  dispose(): void { return; }
}

class SnOfflineDriver extends SnMatchDriver {
  readonly engine: SnEngine;
  readonly myNum: number;
  private carry = 0;
  constructor(mode: SnMode, seed: number, me: SnHumanSeat | null, controls: SnLocalControls, private readonly speed: number) {
    super();
    const teams = me ? SnRosterPlanner.fill(mode, [me]) : SnRosterPlanner.allBots(mode);
    this.engine = new SnEngine({ seed, mode, teams });
    let mine = -1;
    this.engine.players.forEach((p) => {
      if (p.bot) this.engine.attach(p.num, new SnBotBrain(seed * 31 + p.num * 7919 + 1));
      else { this.engine.attach(p.num, new SnLocalPilot(controls)); mine = p.num; }
    });
    this.myNum = mine;
  }
  get source(): SnSceneSource { return this.engine; }
  tick(dt: number): SnEvent[] {
    const events: SnEvent[] = [];
    this.carry += dt * this.speed;
    let steps = 0;
    while (this.carry >= SnGame.STEP && steps < 40) { this.carry -= SnGame.STEP; steps++; this.engine.update(SnGame.STEP).forEach((e) => events.push(e)); }
    return events;
  }
}

class SnHostDriver extends SnMatchDriver {
  readonly online = true;
  readonly engine: SnEngine;
  readonly myNum: number;
  readonly director: SnHostDirector;
  private carry = 0;
  /* inherited 가 있으면 방장이 사라져 이어받는 경우: 직전까지 화면에 맞춰 두던 엔진을 그대로 방장 엔진으로 쓴다. */
  constructor(match: SnMatchRecord, session: RkSession<SnPlayerRecord>, controls: SnLocalControls, meter: SnNetMeter, private readonly speed: number, inherited: SnClientDriver | null = null) {
    super();
    this.engine = inherited ? inherited.engine : new SnEngine({ seed: match.seed, mode: match.mode, teams: match.teams });
    if (inherited) SnHostSave.apply(this.engine, session.value<string>("hsave"));
    this.director = new SnHostDirector(this.engine, session, match, meter, inherited ? inherited.mirror.eventSeq : 0);
    let mine = -1;
    this.engine.players.forEach((p) => {
      if (p.bot) this.engine.attach(p.num, new SnBotBrain(match.seed * 31 + p.num * 7919 + 1));
      else if (p.id === session.myId) { this.engine.attach(p.num, new SnLocalPilot(controls)); mine = p.num; }
      else { const pilot = new SnRemotePilot(); this.engine.attach(p.num, pilot); this.director.remote.set(p.num, pilot); p.external = true; }
    });
    this.myNum = mine;
  }
  get source(): SnSceneSource { return this.engine; }
  receiveState(id: string, raw: string, nowMs: number): void {
    const p = this.engine.players.find((x) => x.id === id);
    if (p) this.director.receiveState(p.num, raw, nowMs);
  }
  playerLeft(id: string): void {
    const p = this.engine.players.find((x) => x.id === id);
    if (p && !p.bot) this.engine.disconnect(p.num);
  }
  tick(dt: number, nowMs: number): SnEvent[] {
    const events: SnEvent[] = [];
    this.carry += dt * this.speed;
    let steps = 0;
    while (this.carry >= SnGame.STEP && steps < 40) { this.carry -= SnGame.STEP; steps++; this.engine.update(SnGame.STEP).forEach((e) => events.push(e)); }
    this.director.collect(events);
    this.director.publish(nowMs);
    return events;
  }
}

class SnClientDriver extends SnMatchDriver {
  readonly online = true;
  readonly mirror: SnMirror;
  readonly myNum: number;
  private readonly body: SnLocalBody | null;
  constructor(readonly match: SnMatchRecord, private readonly session: RkSession<SnPlayerRecord>, private readonly controls: SnLocalControls, meter: SnNetMeter) {
    super();
    const teams = match.teams.flatMap((t) => t.members);
    this.myNum = teams.findIndex((m) => m.id === session.myId);
    this.mirror = new SnMirror(match, this.myNum);
    this.body = this.myNum >= 0 ? new SnLocalBody(this.mirror, this.myNum, session, meter) : null;
  }
  get engine(): SnEngine { return this.mirror.engine; }
  get source(): SnSceneSource { return this.mirror; }
  tick(dt: number, nowMs: number): SnEvent[] {
    const m = this.mirror, s = this.session;
    m.applySnap(s.value<string>("snap"), nowMs, true);
    m.applyWalls(s.value<string>("wall"));
    m.applyLoot(s.value<string>("loot"));
    const cleared = m.applySnowMap(s.value<string>("snowmap"));
    const events = m.takeEvents(s.value<string>("ev"));
    if (cleared.length) events.push({ t: "snow", tiles: cleared });
    m.applyEnd(s.value<SnEndRecord>("end"));
    m.advance(nowMs, dt);
    if (this.body) {
      const me = m.engine.players[this.myNum];
      const intent = this.controls.intent(true);
      this.body.step(intent, Math.min(0.1, dt));
      if (me) this.body.send(nowMs);
    }
    return events;
  }
}

class SnMatchView {
  private readonly spectator = new SnSpectatorState();
  private spectating = false;
  private shots = 0;
  private resultShown = false;

  constructor(private readonly ui: SnGameUi, readonly driver: SnMatchDriver, looks: ReadonlyMap<number, CharacterLook>) {
    const scene = ui.scene, engine = driver.engine;
    this.spectating = driver.myNum < 0;
    this.spectator.pick(Math.max(0, driver.myNum));
    ui.results.hide();
    ui.controls.reset();
    ui.controls.setShotCounter(() => this.shots);
    scene.beginMatch(driver.source, looks, engine.snow.amount);
    scene.world.rig.snap();
    scene.world.playing = true;
    const me = driver.myNum >= 0 ? engine.players[driver.myNum] : null;
    const leader = !!me && engine.teams[me.team].leader === me;
    ui.bigMap.setPicking(leader, leader ? "낙하 지점을 누르세요" : "전체 지도", leader ? (x, z) => ui.controls.queueDrop(x, z) : null);
    ui.bigMap.setOpen(leader);
    if (me) ui.toast.show(leader ? "지도를 눌러 낙하 지점을 고르세요 (20초)" : "팀장이 낙하 지점을 고르는 중이에요", 4, performance.now(), true);
  }

  get me(): SnPlayer | null { return this.driver.myNum >= 0 ? this.driver.engine.players[this.driver.myNum] : null; }
  get isSpectating(): boolean { return this.spectating; }

  toggleMap(): void {
    const big = this.ui.bigMap, engine = this.driver.engine, me = this.me;
    const picking = !!me && me.life === "sky" && engine.teams[me.team].dropAt < 0 && engine.teams[me.team].leader === me;
    if (picking) return;
    big.setPicking(false, "전체 지도", null);
    big.setOpen(!big.open);
  }

  spectatorKey(code: string): void {
    if (!this.spectating) return;
    if (code === "ArrowRight" || code === "KeyD") this.spectator.step(this.driver.engine, 1);
    if (code === "ArrowLeft" || code === "KeyA") this.spectator.step(this.driver.engine, -1);
  }

  pickActor(x: number, y: number): void {
    if (!this.spectating) return;
    const num = this.ui.scene.pickActor(x, y);
    if (num >= 0) this.spectator.pick(num);
  }

  pickCard(num: number): void { this.spectator.pick(num); }
  toggleOverview(): void { this.spectator.toggleOverview(); }

  private onEvents(events: readonly SnEvent[], nowMs: number): void {
    const engine = this.driver.engine, ui = this.ui, myNum = this.driver.myNum, watched = this.spectator.watched;
    for (const ev of events) {
      if (ev.t === "shot" && ev.by === myNum) this.shots++;
      else if (ev.t === "noSnow" && ev.id === myNum) ui.toast.show("눈이 부족해요 — 눈 칸을 밟아 모으세요", 1.4, nowMs);
      else if (ev.t === "noWall" && ev.id === myNum) ui.toast.show("여기에는 벽을 세울 수 없어요", 1.4, nowMs);
      else if (ev.t === "storm") ui.toast.show(ev.what === "warn" ? "곧 " + ev.stage + "단계 눈보라가 줄어듭니다" : ev.what === "full" ? "눈보라가 섬을 덮었습니다" : ev.stage + "단계 눈보라가 줄어듭니다", 3, nowMs, true);
      else if (ev.t === "hit") {
        const to = engine.players[ev.to];
        if (!to || (ev.storm && ev.to !== watched)) continue;
        const kind = ev.storm ? "storm" : ev.by === watched ? "mine" : ev.to === watched ? "hurt" : "other";
        ui.numbers.add("-" + Math.round(ev.v), kind, to.x, engine.map.heightAt(to.x, to.z) + 2.1, to.z, nowMs);
      } else if (ev.t === "down" && ev.by === myNum && ev.by >= 0) ui.toast.show(engine.players[ev.id].nick + " 처치!", 2, nowMs, true);
      else if (ev.t === "down" && ev.id === myNum) ui.toast.show(engine.mode === "duos" && engine.players[ev.id].revivesUsed < SnBalance.REVIVE.max ? "얼어붙었어요! 아군이 부활시킬 수 있어요" : "얼어붙었어요!", 3, nowMs, true);
      else if (ev.t === "revive" && (ev.id === myNum || ev.by === myNum)) ui.toast.show(ev.id === myNum ? "부활했어요!" : engine.players[ev.id].nick + " 부활!", 2, nowMs, true);
      else if (ev.t === "crate" && ev.by === myNum && ev.taken) ui.toast.show(this.itemText(engine.crates[ev.i].item), 1.8, nowMs);
      else if (ev.t === "crate" && ev.by === myNum && !ev.taken) ui.toast.show("이미 같거나 더 좋은 것을 갖고 있어요 — 아군이 가져갈 수 있게 남겨 둡니다", 2, nowMs);
      else if (ev.t === "pile" && ev.by === myNum) ui.toast.show("눈 더미 +" + SnBalance.SNOW.pile, 1.2, nowMs);
      else if (ev.t === "drop" && this.me && ev.team === this.me.team) { ui.bigMap.setOpen(false); ui.bigMap.setPicking(false, "전체 지도", null); }
    }
  }

  private itemText(item: SnItem): string {
    if (item.kind === "cocoa") return "☕ 코코아! 체온 회복";
    if (item.kind === "big") return "⚪ 대형 눈덩이! 다음 공격은 굴리기";
    return SnHud.ICONS[SnGearRules.slotIndex(item.slot)] + " " + SnBalance.GRADE_NAMES[item.grade] + " " + SnHud.SLOT_NAMES[SnGearRules.slotIndex(item.slot)] + " 장착!";
  }

  private marks(engine: SnEngine, viewerTeam: number): SnMapMarks {
    const pointer = this.spectating ? this.spectator.watched : this.driver.myNum;
    const people = engine.players.filter((p) => (p.life !== "sky" || p.landAt >= 0) && p.life !== "out" && (viewerTeam < 0 || p.team === viewerTeam)).map((p) => ({
      x: p.x, z: p.z, yaw: p.yaw, color: SnPalette.teamColor(engine.mode, p.team), me: p.num === pointer, down: p.life === "down", nick: p.nick,
    }));
    const pins = engine.teams.filter((t) => t.dropAt >= 0 && engine.time < SnBalance.DROP.pickLimit + SnBalance.DROP.time && (viewerTeam < 0 || t.num === viewerTeam)).map((t) => ({ x: t.dropX, z: t.dropZ, color: SnPalette.teamColor(engine.mode, t.num) }));
    return { storm: engine.stormNow(), crates: engine.crates, people, pins };
  }

  frame(dt: number, ms: number): void {
    const ui = this.ui, scene = ui.scene, controls = ui.controls, driver = this.driver, engine = driver.engine;
    const events = driver.tick(dt, ms);
    scene.applyEvents(events, ms);
    this.onEvents(events, ms);
    const me = this.me;
    if (me && !this.spectating && (me.life === "out" || engine.ended)) { this.spectating = true; this.spectator.startFrom(engine, me); }
    controls.enabled = !!me && (me.life === "alive" || (me.life === "sky" && me.landAt >= 0)) && !this.spectating;
    if (this.spectating) this.spectator.follow(engine, ms);
    const watchedNum = this.spectating ? this.spectator.watched : driver.myNum;
    const watched = engine.players[watchedNum] || null;
    const overview = this.spectating && this.spectator.overview;
    scene.showSilhouettesFor(overview ? -1 : watched ? watched.team : -1);
    scene.sync(driver.source, dt, ms);
    if (overview) scene.followEveryone(dt); else scene.followActor(watchedNum, dt);
    const rig = scene.world.rig;
    const dist = Math.hypot(rig.camera.position.x - rig.focusX, rig.camera.position.z - rig.focusZ, rig.camera.position.y - rig.focusY);
    scene.setFog(Math.max(75, dist * 1.4), Math.max(180, dist * 2.6));
    if (watched && !overview) scene.hideTreesAround(watched.x, watched.z, dt); else scene.props.fadePines(false, dt);
    this.updateAim(me);
    const storm = engine.stormNow();
    const edge = watched && watched.life === "alive" && !overview ? Math.hypot(watched.x - storm.x, watched.z - storm.z) - storm.r : -99;
    ui.hud.showFrost(edge > 0 ? 0.75 + Math.sin(ms / 180) * 0.1 : edge > -3 ? 0.25 : 0);
    scene.render(dt, edge > 0);
    this.drawHud(engine, watched, overview, me, ms);
  }

  private updateAim(me: SnPlayer | null): void {
    const ui = this.ui, angle = ui.controls.aimWorldAngle();
    if (!me || !ui.controls.enabled || angle === null) { ui.scene.aimGuide.hide(); return; }
    const y = ui.scene.map.heightAt(me.x, me.z);
    if (ui.controls.aimKind === "wall") {
      const engine = this.driver.engine, plan = engine.wallWorks.plan(me, angle);
      const w = plan ? plan.wall : engine.wallWorks.footprint(me, angle);
      ui.scene.aimGuide.showWall(w.x, y, w.z, w.yaw, w.halfX, !!plan);
      return;
    }
    ui.scene.aimGuide.show(ui.controls.aimKind, me.x, y, me.z, angle, me.bigBall ? SnBalance.BIG.distance * 0.5 : SnBalance.SHOT.range);
  }

  private drawHud(engine: SnEngine, watched: SnPlayer | null, overview: boolean, me: SnPlayer | null, ms: number): void {
    const ui = this.ui;
    const marks = this.marks(engine, this.spectating ? -1 : me ? me.team : -1);
    ui.hud.showTop(engine);
    ui.hud.showPlayer(engine, overview ? null : watched, this.spectating);
    ui.hud.showButtons(engine, me, !this.spectating && !!me && (me.life === "alive" || me.life === "sky"));
    SnDom.show(SnDom.el("touchZone"), !this.spectating);
    document.body.classList.toggle("spectating", this.spectating);
    const center = watched && !overview ? watched : null;
    ui.miniMap.draw(center ? center.x : ui.scene.world.rig.focusX, center ? center.z : ui.scene.world.rig.focusZ, marks);
    ui.bigMap.draw(marks);
    const allyViewer = overview ? null : watched;
    ui.allyPanel.render(engine, allyViewer);
    ui.allyPointers.render(engine, allyViewer, ui.scene.world);
    ui.specPanel.show(this.spectating);
    if (this.spectating) ui.specPanel.render(engine, this.spectator.watched, overview);
    if (me && me.life === "sky" && engine.teams[me.team].dropAt < 0 && engine.teams[me.team].leader === me) {
      SnDom.text(SnDom.el("bigMapTitle"), "낙하 지점을 누르세요 · " + Math.max(0, Math.ceil(SnBalance.DROP.pickLimit - engine.time)) + "초");
      if (!ui.bigMap.open) ui.bigMap.setOpen(true);
    }
    ui.toast.update(ms);
    ui.numbers.update(ui.scene.world, ms);
    const endReady = engine.ended && (!this.driver.online || engine.endAt > 0 || this.driver instanceof SnHostDriver);
    if (endReady && !this.resultShown) { this.resultShown = true; ui.results.show(engine, this.driver.myNum); }
  }

  dispose(): void {
    this.driver.dispose();
    this.ui.scene.clearMatch();
    this.ui.scene.world.playing = false;
    this.ui.toast.hide();
    this.ui.results.hide();
    this.ui.specPanel.show(false);
    this.ui.allyPanel.hide();
    this.ui.allyPointers.hide();
    this.ui.bigMap.setOpen(false);
    this.ui.scene.aimGuide.hide();
    SnDom.show(SnDom.el("controls"), false);
    SnDom.show(SnDom.el("hudMine"), false);
    document.body.classList.remove("spectating");
  }
}

class SnGameUi {
  readonly hud = new SnHud();
  readonly toast = new SnToast(SnDom.el("toast"));
  readonly results = new SnResultBoard();
  readonly specPanel = new SnSpectatorPanel();
  readonly bigMap: SnBigMap;
  readonly miniMap: SnMiniMap;
  readonly numbers = new SnDamageNumbers(SnDom.el("numLayer"));
  readonly allyPanel = new SnAllyPanel();
  readonly allyPointers = new SnAllyPointers();
  readonly controls: SnLocalControls;
  constructor(readonly scene: SnSceneView, onMapToggle: () => void) {
    const painter = new SnMapPainter(scene.map);
    this.bigMap = new SnBigMap(painter);
    this.miniMap = new SnMiniMap(painter, onMapToggle);
    this.controls = new SnLocalControls(() => 0);
  }
}

class SnLobbyView {
  onSeatClick: (slot: number) => void = () => undefined;
  constructor() {
    SnDom.el("lobbySeats").addEventListener("click", (e) => {
      const seat = (e.target as HTMLElement).closest("[data-slot]") as HTMLElement | null;
      if (seat) this.onSeatClick(Number(seat.dataset.slot));
    });
  }

  render(session: RkSession<SnPlayerRecord>, plan: RkSeatPlan): void {
    const mode = (session.value<string>("mode") === "solo" ? "solo" : "duos") as SnMode;
    SnDom.text(SnDom.el("lobbyCode"), session.code);
    SnDom.text(SnDom.el("lobbyMode"), mode === "duos" ? "팀전" : "개인전");
    const seats = plan.humanSeats(session.players);
    let html = "";
    for (let slot = 0; slot < SnRoomRules.SEATS; slot++) {
      const team = SnRoomRules.teamOfSlot(mode, slot), color = SnPalette.teamColor(mode, team);
      const id = seats[slot], record = id ? session.players.get(id) : null;
      const head = mode === "duos" && slot % 2 === 0 ? '<div class="seatTeam" style="background:' + color + '">' + SnBalance.TEAM_NAMES_DUOS[team] + "팀</div>" : "";
      html += head + '<div class="seat' + (record ? " taken" : "") + (id === session.myId ? " mine" : "") + '" data-slot="' + slot + '" style="border-color:' + color + '">' +
        (record ? SnDom.esc(record.nick) + (id === session.hostId ? " 👑" : "") : '<span class="empty">빈자리 · AI</span>') + "</div>";
    }
    SnDom.html(SnDom.el("lobbySeats"), html);
    const watchers = plan.spectators(session.players).map((id) => SnDom.esc((session.players.get(id) as SnPlayerRecord).nick));
    SnDom.html(SnDom.el("lobbySpectators"), watchers.length ? watchers.join(", ") : '<span class="empty">없음</span>');
    const humans = seats.filter((x) => x).length;
    const host = session.isHost();
    SnDom.show(SnDom.el("btnStart"), host);
    SnDom.show(SnDom.el("btnModeToggle"), host);
    SnDom.el<HTMLButtonElement>("btnStart").disabled = humans < 1;
    SnDom.text(SnDom.el("btnSeatMode"), session.isSpectator() ? "선수로 참가" : "관전자로 보기");
    const fill = SnRosterPlanner.fill(mode, seats.map((id, slot) => id ? { id, nick: "", team: SnRoomRules.teamOfSlot(mode, slot) } : null).filter((x): x is SnHumanSeat => !!x));
    const bots = fill.reduce((a, t) => a + t.members.filter((m) => m.bot).length, 0);
    SnDom.text(SnDom.el("lobbyHint"), host ? "사람 " + humans + "명 + AI " + bots + "명으로 시작해요." : "방장이 시작하길 기다려요…");
  }
}

class SnMenuBackdrop {
  static readonly STOPS: readonly SnPoint[] = [
    { x: 0, z: -4 }, { x: -37, z: 6 }, { x: -52, z: -26 }, { x: -20, z: -46 }, { x: 26, z: -50 }, { x: 54, z: 12 }, { x: 40, z: 18 }, { x: 0, z: 46 }, { x: -22, z: 28 },
  ];
  static readonly HOLD = 9;
  static readonly RADIUS = 30;
  static readonly HEIGHT = 20;
  static readonly SPIN = 0.06;
  private active = false;
  private angle = 0;
  private stop = 0;
  private holdLeft = SnMenuBackdrop.HOLD;
  private x = 0; private y = 2.4; private z = -4;

  constructor(private readonly scene: SnSceneView) {}

  stopTour(): void { this.active = false; }

  frame(dt: number): void {
    if (!this.active) { this.scene.showMenuWorld(); this.active = true; }
    this.holdLeft -= dt;
    if (this.holdLeft <= 0) { this.holdLeft = SnMenuBackdrop.HOLD; this.stop = (this.stop + 1) % SnMenuBackdrop.STOPS.length; }
    const target = SnMenuBackdrop.STOPS[this.stop], k = Math.min(1, dt * 0.45);
    this.x += (target.x - this.x) * k; this.z += (target.z - this.z) * k;
    this.y += (this.scene.map.heightAt(target.x, target.z) - this.y) * k;
    this.angle += dt * SnMenuBackdrop.SPIN;
    this.scene.world.rig.orbit(SnMenuBackdrop.RADIUS, SnMenuBackdrop.HEIGHT, this.angle, this.x, this.y, this.z);
    this.scene.render(dt, false);
  }
}
interface SnVersusScene {
  session: RkSession<SnPlayerRecord>;
  matched: boolean;
  mode: SnMode;
}

class SnVersusCurtain {
  static readonly SHOW_MS = 4500;
  static readonly ROOM_SLACK_MS = 3000;
  static readonly MIN_MS = 2000;
  static readonly FADE_MS = 350;
  static readonly RELOAD_MS = 6000;
  private readonly root = SnDom.el("versusCurtain");
  private readonly view = new SnVersusView(SnDom.el("snvBody"));
  private card: SnVersusCard | null = null;
  private stale = true;
  private loading = false;
  private shownAt = 0;
  private hideTimer = 0;
  private roomTimer = 0;
  private startTimer = 0;
  private hostTimer = 0;
  private assign: Record<string, number> | null = null;
  private screen: SnScreenName = "start";

  constructor(private readonly account: SnAccount, private readonly backend: RkBackend, private readonly myId: string, private readonly scene: () => SnVersusScene | null) {}

  loadMine(): void {
    if (!this.stale || this.loading) return;
    this.loading = true;
    this.account.loadStats().then((node) => { this.card = SnVersusCards.fromStats(node); this.stale = false; })
      .catch(() => undefined).then(() => { this.loading = false; });
  }

  matchEnded(): void {
    this.stale = true;
    window.setTimeout(() => this.loadMine(), SnVersusCurtain.RELOAD_MS);
  }

  seatExtra(): { vs?: SnVersusCard } {
    return this.card ? { vs: SnVersusCards.toRoom(this.card) } : {};
  }

  follow(screen: SnScreenName): void {
    this.screen = screen;
    window.clearTimeout(this.hideTimer);
    window.clearTimeout(this.roomTimer);
    const scene = this.scene();
    const lobby = screen === "lobby" && !!scene && scene.session.status === "lobby";
    const roomLeft = lobby && scene ? this.roomLeftMs(scene) : 0;
    if (lobby && scene && (scene.matched || roomLeft > 0)) {
      if (roomLeft > 0) this.roomTimer = window.setTimeout(() => this.follow(this.screen), roomLeft);
      this.show(scene);
      return;
    }
    if (this.root.hidden) return;
    if (screen !== "game") { this.hide(); return; }
    const left = this.shownAt + SnVersusCurtain.MIN_MS - performance.now();
    if (left > 0) this.hideTimer = window.setTimeout(() => this.hide(), left);
    else this.hide();
  }

  followAgain(): void {
    this.follow(this.screen);
  }

  refresh(): void {
    const scene = this.scene();
    if (this.root.hidden || !scene) return;
    this.view.render(scene.mode, SnVersusLineup.build(scene.mode, this.entrants(scene)));
  }

  hostStart(start: () => void): void {
    const scene = this.scene();
    if (!scene || scene.matched) { start(); return; }
    if (this.roomLeftMs(scene) > 0) return;
    const session = scene.session;
    session.writeValue("vsAt", this.backend.now());
    window.clearTimeout(this.hostTimer);
    this.hostTimer = window.setTimeout(() => { const now = this.scene(); if (now && now.session === session && session.status === "lobby") start(); }, SnVersusCurtain.SHOW_MS);
  }

  startAfterShow(start: () => void): void {
    const wait = this.root.hidden ? SnVersusCurtain.SHOW_MS : this.shownAt + SnVersusCurtain.SHOW_MS - performance.now();
    window.clearTimeout(this.startTimer);
    if (wait <= 0) { start(); return; }
    this.startTimer = window.setTimeout(() => { const scene = this.scene(); if (scene && scene.session.status === "lobby") start(); }, wait);
  }

  private roomLeftMs(scene: SnVersusScene): number {
    const vsAt = scene.session.value<number>("vsAt");
    if (scene.matched || !vsAt) return 0;
    return vsAt + SnVersusCurtain.SHOW_MS + SnVersusCurtain.ROOM_SLACK_MS - this.backend.now();
  }

  private show(scene: SnVersusScene): void {
    if (this.root.hidden || this.root.classList.contains("out")) {
      this.shownAt = performance.now();
      this.view.reset();
      this.loadAssign(scene);
      SnDom.text(this.root.querySelector(".snv-head") as HTMLElement, scene.matched ? (scene.mode === "solo" ? "❄ 상대를 찾았어요!" : "❄ 상대 팀을 찾았어요!") : "❄ 곧 대결이 시작돼요!");
    }
    this.root.classList.remove("out");
    this.root.hidden = false;
    this.refresh();
  }

  private hide(): void {
    this.root.classList.add("out");
    this.hideTimer = window.setTimeout(() => { this.root.hidden = true; this.root.classList.remove("out"); }, SnVersusCurtain.FADE_MS);
  }

  private loadAssign(scene: SnVersusScene): void {
    this.assign = null;
    if (!scene.matched) return;
    const session = scene.session;
    session.ref.child("assign").once("value").then((snap) => {
      const now = this.scene();
      if (now && now.session === session) { this.assign = (snap.val() as Record<string, number> | null) || {}; this.refresh(); }
    }, () => undefined);
  }

  private entrants(scene: SnVersusScene): SnVersusEntrant[] {
    const list: SnVersusEntrant[] = [];
    scene.session.players.forEach((record, id) => {
      if (record.spectator || record.isBot || record.slot < 0 || record.slot >= SnRoomRules.SEATS) return;
      list.push({ id, slot: record.slot, nick: record.nick, me: id === this.myId, coming: false, card: SnVersusCards.fromRoom(record.vs) });
    });
    const assign = this.assign || {};
    if (scene.matched) Object.keys(assign).forEach((id) => {
      if (!scene.session.players.has(id)) list.push({ id, slot: Number(assign[id]) || 0, nick: "", me: false, coming: true, card: null });
    });
    return list;
  }
}

class SnGame {
  static readonly STEP = 1 / 30;
  static readonly STALL_MS = 250;
  static readonly WATCHDOG_MS = 100;
  private readonly options = new SnPlayOptions(location.search);
  private readonly backend = new RkBackend();
  private readonly directory = new RkDirectory<SnPlayerRecord>(this.backend, SnRoomRules.RULES);
  private readonly seatPlan = new RkSeatPlan(SnRoomRules.RULES);
  private readonly lobby = new SnLobbyView();
  private readonly meter = new SnNetMeter();
  private readonly myId = RkReloadResume.identity(SnRoomRules.RULES);
  private readonly touch = matchMedia("(pointer: coarse)").matches;
  private ui: SnGameUi | null = null;
  private profile: PlayerProfile | null = null;
  private editor: ProfileEditor | null = null;
  private backdrop: SnMenuBackdrop | null = null;
  private practice = false;
  private readonly account = new SnAccount();
  private readonly curtain = new SnVersusCurtain(this.account, this.backend, this.myId, () => this.versusScene());
  private session: RkSession<SnPlayerRecord> | null = null;
  private view: SnMatchView | null = null;
  private matchId = 0;
  private randomMode: SnMode = "duos";
  private readonly randoms = new Map<SnMode, MkRandomFlow>();
  private lastMs = 0;
  private seed: number;
  private readonly classroom = new SnClassroomRoute({
    inRoom: () => !!this.session,
    racing: () => !!this.session && this.session.status !== "lobby" && this.session.status !== "ended",
    code: () => (this.session ? this.session.code : ""),
    connectionLost: () => { if (this.session) this.leaveRoom("연결이 끊겼어요"); }
  });

  constructor(private readonly libs: ThreeLibs, private readonly gauge: LoadGauge<SnLoadStep>) {
    this.seed = this.options.seed;
    this.start().catch((error) => this.gauge.fail("불러오지 못했어요: " + LoadGauge.describe(error)));
  }

  private async start(): Promise<void> {
    const assets = new CharacterAssets(this.libs);
    assets.onProgress = (progress) => this.gauge.count("characters", progress);
    await assets.load();
    const library = new SnModelLibrary(this.libs);
    await library.load(assets.clips, new LoadCounter((counter) => this.gauge.count("models", counter)));
    await this.gauge.phase("village");
    const factory = new CharacterModelFactory(this.libs, assets);
    const canvas = SnDom.el<HTMLCanvasElement>("view");
    const scene = new SnSceneView(this.libs, canvas, this.touch, library, factory, SnMap.shared());
    const ui = new SnGameUi(scene, () => { if (this.view) this.view.toggleMap(); });
    this.ui = ui;
    this.profile = new PlayerProfile();
    this.editor = new ProfileEditor(this.libs, factory, assets, this.profile);
    this.editor.onChange(() => this.pushProfile());
    FoldCard.bindAll(document);
    this.backdrop = new SnMenuBackdrop(scene);
    ui.controls.onMapKey(() => { if (this.view) this.view.toggleMap(); });
    ui.controls.keyboard.onPress((code) => { if (this.view) this.view.spectatorKey(code); });
    canvas.addEventListener("pointerdown", (e) => { if (this.view) this.view.pickActor(e.clientX, e.clientY); });
    ui.specPanel.onPick((num) => { if (this.view) this.view.pickCard(num); });
    ui.specPanel.onOverview(() => { if (this.view) this.view.toggleOverview(); });
    document.body.classList.toggle("touch", this.touch);
    this.bindMenus();
    this.gauge.finish();
    window.addEventListener("pagehide", () => { if (this.session) this.session.removeMineOnUnload(); });
    if (!this.options.offline) await this.classroom.open(this.backend);
    if (this.options.offline) this.startOffline();
    else {
      this.showScreen("start"); this.updateStartButtons();
      RkReloadResume.resumeInto(this.backend, SnRoomRules.RULES, (code) => this.enterRoom(code, false));
    }
    this.lastMs = performance.now();
    requestAnimationFrame((ms) => this.frame(ms));
    window.setInterval(() => { const now = performance.now(); if (now - this.lastMs > SnGame.STALL_MS) this.step(now); }, SnGame.WATCHDOG_MS);
  }

  private bindMenus(): void {
    SnDom.el("btnCreateDuos").addEventListener("click", () => this.createRoom("duos"));
    SnDom.el("btnCreateSolo").addEventListener("click", () => this.createRoom("solo"));
    SnDom.el("btnRandomDuos").addEventListener("click", () => this.createParty("duos"));
    SnDom.el("btnRandomSolo").addEventListener("click", () => this.createParty("solo"));
    SnDom.el("btnPractice").addEventListener("click", () => { this.practice = true; this.startOffline(); });
    SnDom.el("btnJoin").addEventListener("click", () => this.joinRoom());
    SnDom.el("joinCode").addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") this.joinRoom(); });
    SnDom.el("btnStart").addEventListener("click", () => this.curtain.hostStart(() => this.startMatch()));
    SnDom.el("btnLeave").addEventListener("click", () => this.leaveRoom(""));
    SnDom.el("btnSeatMode").addEventListener("click", () => this.toggleSeatMode());
    SnDom.el("btnModeToggle").addEventListener("click", () => this.toggleMode());
    SnDom.el("btnAgain").addEventListener("click", () => this.afterResult());
    SnDom.el("btnResultLeave").addEventListener("click", () => this.leaveRoom(""));
    SnDom.el("btnGameLeave").addEventListener("click", () => this.askLeave());
    this.account.bind();
    this.curtain.loadMine();
    this.lobby.onSeatClick = (slot) => this.clickSeat(slot);
  }

  static readonly LEAVE_CONFIRM_MS = 3000;
  private leaveAskedAt = -1;

  private askLeave(): void {
    const button = SnDom.el("btnGameLeave"), now = performance.now();
    if (this.leaveAskedAt >= 0 && now - this.leaveAskedAt < SnGame.LEAVE_CONFIRM_MS) { this.resetLeave(); this.forfeitIfLate(); this.leaveRoom(""); return; }
    this.leaveAskedAt = now;
    button.classList.add("confirm");
    SnDom.text(button, this.forfeitApplies() ? MkForfeit.TAP_AGAIN : "한 번 더 누르면 나가요");
    window.setTimeout(() => { if (performance.now() - this.leaveAskedAt >= SnGame.LEAVE_CONFIRM_MS - 50) this.resetLeave(); }, SnGame.LEAVE_CONFIRM_MS);
  }

  private matchProgress(): number {
    if (!this.view || !this.session || this.session.status !== "playing") return 0;
    const engine = this.view.driver.engine, rows = SnBalance.STORM_ROWS;
    const byOut = engine.teams.filter((t) => t.out).length / Math.max(1, engine.teams.length);
    return MkForfeit.clamp(Math.max(byOut, engine.time / rows[rows.length - 1].start));
  }

  private forfeitApplies(): boolean {
    const flow = this.random();
    return (!!flow && flow.forfeitApplies(this.matchProgress())) || this.onlineForfeitApplies();
  }

  private onlineForfeitApplies(): boolean {
    const view = this.view;
    return !!this.session && !!view && this.session.status === "playing" && view.driver.myNum >= 0 && (this.inRandomMatch() || this.matchProgress() >= AccountForfeit.AT);
  }

  private inRandomMatch(): boolean {
    const flow = this.random();
    return !!flow && !!flow.ticket();
  }

  private matchKey(session: RkSession<SnPlayerRecord>, match: SnMatchRecord): string {
    const flow = this.random(), ticket = flow ? flow.ticket() : null;
    return ticket ? ticket.matchId : session.code + "_" + match.id + "_" + match.seed;
  }

  private recordForfeit(): void {
    const report = this.leaveReport();
    if (report) this.account.record(report);
  }

  private leaveReport(): SnAccountReport | null {
    const session = this.session, view = this.view;
    const match = session ? session.value<SnMatchRecord>("match") : null;
    if (!session || !view || !match || !this.onlineForfeitApplies()) return null;
    return SnReportBuilder.fromEngine(this.matchKey(session, match), view.driver.engine, view.driver.myNum, AccountForfeit.progressOnLeave(this.inRandomMatch(), this.matchProgress()), this.inRandomMatch());
  }

  private forfeitReport(): SnAccountReport | null {
    return this.inRandomMatch() ? this.leaveReport() : null;
  }

  private forfeitIfLate(): void {
    this.recordForfeit();
    const flow = this.random();
    if (flow) flow.forfeitIfLate(this.matchProgress());
  }

  private resetLeave(): void {
    this.leaveAskedAt = -1;
    const button = SnDom.el("btnGameLeave");
    button.classList.remove("confirm");
    SnDom.text(button, this.practice || this.options.offline ? "나가기" : "방 나가기");
  }

  private versusScene(): SnVersusScene | null {
    const session = this.session;
    if (!session || this.practice || this.options.offline) return null;
    const matched = this.inRandomMatch();
    return { session, matched, mode: matched ? this.randomMode : (session.value<string>("mode") === "solo" ? "solo" : "duos") };
  }

  private showScreen(name: SnScreenName): void {
    this.curtain.follow(name);
    SnDom.show(SnDom.el("btnGameLeave"), name === "game");
    this.resetLeave();
    SnDom.show(SnDom.el("startScreen"), name === "start");
    SnDom.show(SnDom.el("lobbyScreen"), name === "lobby");
    SnDom.show(SnDom.el("partyScreen"), name === "party");
    SnDom.show(SnDom.el("partyMountSolo"), this.randomMode === "solo");
    SnDom.show(SnDom.el("partyMountDuos"), this.randomMode === "duos");
    SnDom.show(SnDom.el("hudTop"), name === "game");
    SnDom.show(SnDom.el("mapDock"), name === "game");
    if (name !== "game") { SnDom.show(SnDom.el("controls"), false); SnDom.show(SnDom.el("hudMine"), false); SnDom.show(SnDom.el("touchZone"), false); }
    const editor = this.editor;
    if (!editor) return;
    if (name === "game") { editor.setActive(false); return; }
    editor.mount(SnDom.el(name === "start" ? "profileHost" : name === "party" ? "partyProfileHost" : "lobbyProfileHost"));
    editor.setActive(true);
  }

  private pushProfile(): void {
    const profile = this.profile;
    if (this.session && profile) this.session.pushProfile({ nick: profile.nickOrDefault(), look: profile.look });
    this.randoms.forEach((flow) => flow.updateMe());
  }

  private randomFor(mode: SnMode): MkRandomFlow {
    const existing = this.randoms.get(mode);
    if (existing) return existing;
    const flow = SnRandomSetup.create(mode, this.backend, this.directory, this.myId, new AccountStatsOpener(() => this.account.openStats(), this.account.pendingGuard(() => this.forfeitReport())), {
      myRecord: () => this.myRecord(),
      enterTicketRoom: (code, hosting) => this.enterTicketRoom(mode, code, hosting),
      leaveRoomQuietly: () => this.leaveRoomQuietly(),
      startMatch: () => this.curtain.startAfterShow(() => this.startMatch()),
      showParty: () => { this.randomMode = mode; this.showScreen("party"); flow.render(); },
      showStart: (message) => { this.showScreen("start"); this.startMessage(message); },
      presentIds: () => (this.session ? RkMatchHooks.humanIds(this.session.players) : [])
    });
    this.randoms.set(mode, flow);
    return flow;
  }

  private random(): MkRandomFlow | null {
    return this.randoms.get(this.randomMode) || null;
  }

  private inParty(): boolean {
    const flow = this.random();
    return !!flow && flow.inParty();
  }

  private async createParty(mode: SnMode): Promise<void> {
    if (!this.backend.database) return;
    this.startMessage("");
    this.randomMode = mode;
    try {
      this.startMessage(await this.randomFor(mode).create());
    } catch (error) {
      this.startMessage("랜덤 매칭 방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)");
    }
  }

  private async enterTicketRoom(mode: SnMode, code: string, hosting: boolean): Promise<boolean> {
    this.randomMode = mode;
    if (!hosting) {
      const outcome = await this.directory.join(code, this.myId, this.myRecord(), false, true).catch(() => null);
      if (!outcome || !outcome.ok) return false;
    }
    this.enterRoom(code, hosting);
    if (hosting) (this.session as RkSession<SnPlayerRecord>).writeValue("mode", mode);
    SnDom.text(SnDom.el("lobbyNotice"), "매칭됐어요! 곧 시작해요.");
    SnDom.el("lobbyScreen").classList.add("matched");
    return true;
  }

  private leaveRoomQuietly(): void {
    if (this.session) this.session.leave();
    if (this.session) this.session.silentClose();
    this.session = null;
    if (this.view) { this.view.dispose(); this.view = null; }
    this.matchId = 0;
    SnDom.el("lobbyScreen").classList.remove("matched");
  }

  private reportEnd(session: RkSession<SnPlayerRecord>): void {
    const flow = this.random(), match = session.value<SnMatchRecord>("match"), end = session.value<SnEndRecord>("end");
    if (match && end && end.match === match.id) this.account.record(SnReportBuilder.fromEnd(this.matchKey(session, match), match, end, this.myId, this.inRandomMatch()));
    const ticket = flow ? flow.ticket() : null;
    if (!flow || !ticket || !match || !end || end.match !== match.id) return;
    const team = match.teams.findIndex((t) => t.members.some((m) => m.id === this.myId));
    if (team < 0) return;
    const rank = end.ranks[team];
    const showStreak = () => SnDom.text(SnDom.el("resultStreak"), flow.endHint());
    showStreak();
    flow.matchEnded({ result: rank === 1 ? "win" : "lose", rank, of: match.teams.length }, showStreak);
    this.curtain.matchEnded();
  }

  private updateStartButtons(): void {
    const ok = !!this.backend.database;
    ["btnCreateDuos", "btnCreateSolo", "btnJoin"].forEach((id) => { SnDom.el<HTMLButtonElement>(id).disabled = !ok; });
    if (!ok) this.startMessage("온라인 연결을 할 수 없어요. (common/firebase-config.js·인터넷 확인)");
  }

  private startMessage(text: string): void { SnDom.text(SnDom.el("startMsg"), text); }

  private myRecord(): SnPlayerRecord {
    const profile = this.profile as PlayerProfile;
    return Object.assign({ nick: profile.nickOrDefault(), isBot: false, joinedAt: this.backend.now(), slot: 0, look: profile.look, spectator: false }, this.curtain.seatExtra());
  }

  private async createRoom(mode: SnMode): Promise<void> {
    if (!this.backend.database) return;
    this.startMessage("");
    try {
      const code = await this.directory.create(this.myId, this.myRecord(), {}, (taken) => this.randomFor("duos").codeTaken(taken));
      if (!code) { this.startMessage("방을 만들지 못했어요. 다시 눌러 주세요."); return; }
      this.enterRoom(code, true);
      (this.session as RkSession<SnPlayerRecord>).writeValue("mode", mode);
    } catch (error) {
      this.startMessage("방을 만들지 못했어요. (데이터베이스 규칙을 확인해 주세요)");
    }
  }

  private async joinRoom(): Promise<void> {
    if (!this.backend.database) return;
    const code = SnDom.el<HTMLInputElement>("joinCode").value.replace(/\D/g, "");
    if (code.length !== 5) { this.startMessage("방 코드 5자리를 입력해 주세요."); return; }
    this.startMessage("");
    try {
      const party = await this.randomFor("duos").tryJoin(code);
      if (party.handled) {
        this.randomMode = "duos";
        this.startMessage(party.message);
        return;
      }
      const outcome = await this.directory.join(code, this.myId, this.myRecord(), false);
      if (outcome.ok) { this.enterRoom(code, false); SnDom.text(SnDom.el("lobbyNotice"), outcome.message); }
      else this.startMessage(outcome.message);
    } catch (error) {
      this.startMessage("방을 불러오지 못했어요.");
    }
  }

  private enterRoom(code: string, hosting: boolean): void {
    SnDom.text(SnDom.el("hudRoomCode"), "방 코드 " + code);
    SnDom.el<HTMLInputElement>("joinCode").value = code;
    const session = new RkSession<SnPlayerRecord>(this.backend, SnRoomRules.RULES, code, this.myId, hosting, SnRoomRules.VALUES);
    this.session = session;
    session.onChange = (kind) => this.onSessionChange(kind);
    session.onRemoteState = (id, raw) => { if (this.view && this.view.driver instanceof SnHostDriver) this.view.driver.receiveState(id, raw, performance.now()); };
    session.onPlayerRemoved = (id) => { if (this.view && this.view.driver instanceof SnHostDriver) this.view.driver.playerLeft(id); };
    session.onClosed = (message) => this.exitToStart(message);
    session.onHostTakeover = () => this.continueAsNewHost();
    session.connect();
    this.showScreen("lobby");
    this.lobby.render(session, this.seatPlan);
  }

  private onSessionChange(kind: string): void {
    const session = this.session;
    if (!session) return;
    if (!this.view && (kind === "players" || kind === "host" || kind === "status" || kind === "mode")) this.lobby.render(session, this.seatPlan);
    if (kind === "status" || kind === "match" || kind === "players") this.syncPhase();
    const flow = this.random();
    if (flow && (kind === "players" || kind === "host" || kind === "status")) flow.roomChanged(this.seatPlan.humanSeats(session.players).filter((id) => !!id).length, session.isHost(), session.status === "lobby");
    if (flow && kind === "match") flow.armMatch();
    if (kind === "end" || kind === "status") this.reportEnd(session);
    if (kind === "vsAt") this.curtain.followAgain();
    if (kind === "players" || kind === "mode") this.curtain.refresh();
  }

  private syncPhase(): void {
    const session = this.session, ui = this.ui;
    if (!session || !ui) return;
    const match = session.value<SnMatchRecord>("match");
    if (session.status === "lobby") {
      if (this.view) { this.view.dispose(); this.view = null; }
      this.showScreen("lobby");
      this.lobby.render(session, this.seatPlan);
      return;
    }
    if ((session.status === "playing" || session.status === "ended") && match && match.id !== this.matchId && session.me()) {
      if (this.view) this.view.dispose();
      this.matchId = match.id;
      const looks = this.looksOf(match, session);
      const driver = session.isHost() ? new SnHostDriver(match, session, ui.controls, this.meter, this.options.speed) : new SnClientDriver(match, session, ui.controls, this.meter);
      if (this.backdrop) this.backdrop.stopTour();
    this.view = new SnMatchView(ui, driver, looks);
      this.showScreen("game");
      const flow = this.random(), matched = !!flow && flow.hasTicket();
      SnDom.show(SnDom.el("btnAgain"), session.isHost() && !matched);
      SnDom.text(SnDom.el("btnAgain"), "대기실로");
      SnDom.show(SnDom.el("btnResultLeave"), true);
      SnDom.text(SnDom.el("btnResultLeave"), matched ? (this.randomMode === "solo" ? "랜덤 매칭 대기실로" : "팀 대기실로") : "방 나가기");
      SnDom.text(SnDom.el("resultStreak"), "");
    }
  }

  private looksOf(match: SnMatchRecord, session: RkSession<SnPlayerRecord>): Map<number, CharacterLook> {
    const looks = new Map<number, CharacterLook>();
    match.teams.flatMap((t) => t.members).forEach((m, num) => {
      const record = session.players.get(m.id);
      looks.set(num, record && !m.bot ? record.look : SnBotLooks.make(match.seed + num * 97));
    });
    return looks;
  }

  /* 방장이 사라졌을 때: 진행 중인 판이면 직전 화면 상태(스냅샷·벽·상자·눈·방장 장부)를 이어받아 계속하고, 이어받을 수 없으면 대기실로 돌린다. */
  private continueAsNewHost(): void {
    const session = this.session, ui = this.ui, view = this.view;
    if (!session || !ui) return;
    if (session.status === "ended") return;
    const match = session.value<SnMatchRecord>("match");
    if (view && match && view.driver instanceof SnClientDriver && view.driver.mirror.received && view.driver.match.id === match.id) {
      const inherited = view.driver;
      view.dispose();
      const driver = new SnHostDriver(match, session, ui.controls, this.meter, this.options.speed, inherited);
      this.view = new SnMatchView(ui, driver, this.looksOf(match, session));
      return;
    }
    session.ref.update({ status: "lobby", match: null, st: null, snap: null, wall: null, loot: null, snowmap: null, ev: null, end: null, hsave: null });
  }

  private startMatch(): void {
    const session = this.session;
    if (!session || !session.isHost() || session.status !== "lobby") return;
    const mode = (session.value<string>("mode") === "solo" ? "solo" : "duos") as SnMode;
    const seats = this.seatPlan.humanSeats(session.players);
    const humans: SnHumanSeat[] = [];
    seats.forEach((id, slot) => { if (id) humans.push({ id, nick: (session.players.get(id) as SnPlayerRecord).nick, team: SnRoomRules.teamOfSlot(mode, slot) }); });
    if (!humans.length) return;
    const match: SnMatchRecord = { id: 1 + Math.floor(Math.random() * 1e9), seed: Math.floor(Math.random() * 1e9), mode, teams: SnRosterPlanner.fill(mode, humans), startAt: this.backend.now() };
    session.ref.update({ match, status: "playing", st: null, snap: null, wall: null, loot: null, snowmap: null, ev: null, end: null, hsave: null });
  }

  private afterResult(): void {
    if (this.options.offline || this.practice) { this.seed++; this.startOffline(); return; }
    const session = this.session;
    if (!session || !session.isHost()) return;
    session.ref.update({ status: "lobby", match: null, st: null, snap: null, wall: null, loot: null, snowmap: null, ev: null, end: null, hsave: null });
  }

  private toggleSeatMode(): void {
    const session = this.session;
    if (!session || session.status !== "lobby") return;
    if (session.isSpectator()) {
      const seat = this.seatPlan.freeSeat(session.players);
      if (seat >= 0) session.ref.child("players/" + session.myId).update({ slot: seat, spectator: false });
    } else session.ref.child("players/" + session.myId).update({ slot: SnRoomRules.SPECTATOR_SLOT, spectator: true });
  }

  private toggleMode(): void {
    const session = this.session;
    if (!session || !session.isHost() || session.status !== "lobby") return;
    session.writeValue("mode", session.value<string>("mode") === "solo" ? "duos" : "solo");
  }

  private clickSeat(slot: number): void {
    const session = this.session;
    if (!session || session.status !== "lobby") return;
    if (this.seatPlan.humanSeats(session.players)[slot]) return;
    session.ref.child("players/" + session.myId).update({ slot, spectator: false });
  }

  private leaveRoom(message: string): void {
    if (this.options.offline) { const cls = new URLSearchParams(location.search).get("c"); location.href = location.pathname + (cls ? "?c=" + encodeURIComponent(cls) : ""); return; }
    if (this.practice) {
      this.practice = false;
      if (this.view) { this.view.dispose(); this.view = null; }
      this.showScreen("start");
      return;
    }
    if (this.inParty()) { (this.random() as MkRandomFlow).backToParty(message); return; }
    if (this.session) this.session.leave();
    this.exitToStart(message);
  }

  private exitToStart(message: string): void {
    if (this.session) this.session.silentClose();
    this.session = null;
    if (this.view) { this.view.dispose(); this.view = null; }
    this.matchId = 0;
    SnDom.el("lobbyScreen").classList.remove("matched");
    if (this.inParty()) { (this.random() as MkRandomFlow).backToParty(message); return; }
    this.showScreen("start");
    this.startMessage(message);
  }

  private startOffline(): void {
    SnDom.text(SnDom.el("hudRoomCode"), "");
    const ui = this.ui as SnGameUi, profile = this.profile as PlayerProfile;
    if (this.view) this.view.dispose();
    const me: SnHumanSeat | null = this.options.watchOnly ? null : { id: "me", nick: profile.nickOrDefault(), team: 0 };
    const driver = new SnOfflineDriver(this.options.mode, this.seed, me, ui.controls, this.options.speed);
    const looks = new Map<number, CharacterLook>();
    driver.engine.players.forEach((p) => looks.set(p.num, p.bot ? SnBotLooks.make(this.seed + p.num * 97) : profile.look));
    if (this.backdrop) this.backdrop.stopTour();
    this.view = new SnMatchView(ui, driver, looks);
    this.showScreen("game");
    SnDom.text(SnDom.el("btnAgain"), "다시 하기");
    SnDom.show(SnDom.el("btnAgain"), true);
    SnDom.text(SnDom.el("btnResultLeave"), "나가기");
  }

  private frame(ms: number): void {
    requestAnimationFrame((next) => this.frame(next));
    this.step(ms);
  }

  private step(ms: number): void {
    const dt = Math.min(0.1, Math.max(0, (ms - this.lastMs) / 1000));
    this.lastMs = ms;
    const ui = this.ui;
    if (!ui) return;
    const backdrop = this.backdrop as SnMenuBackdrop;
    if (this.view) this.view.frame(dt, ms);
    else backdrop.frame(dt);
    this.meter.tick(ms);
    if (this.options.showNet) SnDom.text(SnDom.el("netMeter"), (this.meter.rate / 1024).toFixed(1) + " KB/s");
  }
}

class SnRandomSetup {
  static readonly CAPACITY = 6;
  static readonly DUOS_TEAMS = 3;

  static create(mode: SnMode, backend: RkBackend, directory: RkDirectory<SnPlayerRecord>, myId: string, stats: MkStatsLink, port: RkMatchPort<SnPlayerRecord>): MkRandomFlow {
    const solo = mode === "solo", perTeam = solo ? 1 : 2;
    return RkRandomSetup.create<SnPlayerRecord>({
      backend, directory, myId, port,
      rules: SnRoomRules.RULES,
      options: {
        gameRoot: "snowroyale",
        queue: "snowroyale_" + mode,
        clientVersion: AutoRefresh.buildNumber(),
        partyLimit: perTeam,
        matcher: new MkFreeForAllMatcher(perTeam, SnRandomSetup.CAPACITY, MkMatcher.TIMING, solo ? SnRandomSetup.CAPACITY : SnRandomSetup.DUOS_TEAMS),
        intro: solo ? "매칭 시작을 누르면 다른 학생들과 개인전으로 만나요. 모자란 자리는 AI가 채워요." : "매칭 시작을 누르면 다른 팀들과 팀전(2명씩 최대 3팀)으로 만나요. 모자란 자리는 AI가 채워요.",
        showRank: true,
        stats,
        solo
      },
      assign: (plan) => MkSeatAssign.bySide(plan, perTeam),
      screen: SnDom.el("partyScreen"),
      mount: SnDom.el(solo ? "partyMountSolo" : "partyMountDuos")
    });
  }
}

type SnLoadStep = "library" | "characters" | "models" | "village";

class SnLoading {
  static readonly PHASES: Readonly<Record<SnLoadStep, LoadGaugePhase>> = {
    library: { at: 0.06, text: "그래픽 라이브러리 받는 중…" },
    characters: { at: 0.1, span: 0.35, text: "캐릭터 파일 받는 중…" },
    models: { at: 0.45, span: 0.4, text: "눈 덮인 마을 건물 받는 중…" },
    village: { at: 0.9, text: "눈싸움 마을 만드는 중…" },
  };

  static gauge(): LoadGauge<SnLoadStep> {
    return new LoadGauge({ title: "눈싸움장 준비 중", phases: SnLoading.PHASES });
  }
}

class SnBoot {
  private readonly three: ThreeBoot<string, SnGame>;

  constructor(importer: () => Promise<ThreeLibs>) {
    const gauge = SnLoading.gauge();
    this.three = new ThreeBoot(gauge, "library", importer, (libs) => new SnGame(libs, gauge));
  }

  get game(): SnGame | null { return this.three.started; }
}
