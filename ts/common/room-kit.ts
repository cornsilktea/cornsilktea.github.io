interface RkPlayerRecord {
  nick: string;
  isBot: boolean;
  joinedAt: number;
  slot: number;
  look: CharacterLook;
  spectator?: boolean;
}

interface RkRoomRules {
  root: string;
  seatCount: number;
  spectatorSlot: number;
  seatOrder?: readonly number[];
  spectatorLimit?: number;
}

interface RkJoinOutcome { ok: boolean; message: string }

class RkDom {
  static byId<T extends HTMLElement = HTMLElement>(id: string): T {
    return document.getElementById(id) as T;
  }

  static show(element: HTMLElement, visible: boolean): void {
    element.hidden = !visible;
  }

  static setText(element: HTMLElement, text: string): void {
    if (element.textContent !== text) element.textContent = text;
  }

  static escape(text: string): string {
    const table: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
    return String(text).replace(/[&<>"]/g, (character) => table[character]);
  }
}

class RkBackend {
  private current: FirebaseDatabase | null = null;
  private localKeys: ((root: string) => Promise<string[]> | null) | null = null;
  private serverOffset = 0;

  constructor() {
    const config = window.PORTAL_CONFIG;
    try {
      if (window.firebase && config && config.isReady()) {
        window.firebase.initializeApp({ apiKey: config.API_KEY, authDomain: config.AUTH_DOMAIN, databaseURL: config.DB_URL.replace(/\/+$/, "") });
        this.current = window.firebase.database();
      }
    } catch (error) {
      this.current = null;
    }
    if (this.current) {
      this.current.ref(".info/serverTimeOffset").on("value", (snapshot) => {
        this.serverOffset = snapshot.val<number>() || 0;
      });
    }
  }

  get database(): FirebaseDatabase | null {
    return this.current;
  }

  /* 교실 서버(노트북)에 연결한 게임이 경로 나누기 데이터베이스로 바꿔 끼운다. 쓰지 않는 게임은 그대로다. */
  useDatabase(database: FirebaseDatabase | null, localKeys?: (root: string) => Promise<string[]> | null): void {
    this.current = database;
    this.localKeys = localKeys || null;
  }

  roomKeys(root: string): Promise<string[]> | null {
    return this.localKeys ? this.localKeys(root) : null;
  }

  now(): number {
    return Date.now() + this.serverOffset;
  }

  databaseUrl(): string {
    return window.PORTAL_CONFIG ? window.PORTAL_CONFIG.DB_URL.replace(/\/+$/, "") : "";
  }
}

class RkLabelFactory {
  constructor(private readonly libs: ThreeLibs) {}

  create(text: string, color: string): Three<"Sprite"> {
    const THREE = this.libs.THREE;
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const context = canvas.getContext("2d") as CanvasRenderingContext2D;
    context.font = '800 34px "Nanum Gothic", "Malgun Gothic", sans-serif';
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.lineWidth = 8;
    context.strokeStyle = "rgba(10,12,20,.85)";
    context.strokeText(text, 128, 34, 232);
    context.fillStyle = color;
    context.fillText(text, 128, 34, 232);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
    sprite.scale.set(2.6, 0.65, 1);
    return sprite;
  }
}

class RkSeatPlan {
  constructor(private readonly rules: RkRoomRules) {}

  humanSeats(players: ReadonlyMap<string, RkPlayerRecord>): Array<string | null> {
    const seats: Array<string | null> = [];
    for (let slot = 0; slot < this.rules.seatCount; slot++) seats.push(null);
    players.forEach((record, id) => {
      if (!record.isBot && !record.spectator && record.slot >= 0 && record.slot < this.rules.seatCount) seats[record.slot] = id;
    });
    return seats;
  }

  spectators(players: ReadonlyMap<string, RkPlayerRecord>): string[] {
    const ids: string[] = [];
    players.forEach((record, id) => { if (record.spectator) ids.push(id); });
    return ids;
  }

  freeSeat(players: ReadonlyMap<string, RkPlayerRecord>): number {
    const seats = this.humanSeats(players);
    if (!this.rules.seatOrder) return seats.indexOf(null);
    const open = this.rules.seatOrder.find((slot) => seats[slot] === null);
    return open === undefined ? -1 : open;
  }

  swapUpdates(players: ReadonlyMap<string, RkPlayerRecord>, first: number, second: number): Record<string, number> {
    const seats = this.humanSeats(players);
    const updates: Record<string, number> = {};
    if (seats[first]) updates["players/" + seats[first] + "/slot"] = second;
    if (seats[second]) updates["players/" + seats[second] + "/slot"] = first;
    return updates;
  }

  matchSeats(match: { seats: Record<string, string> } | null): Array<string | null> {
    const seats: Array<string | null> = [];
    for (let slot = 0; slot < this.rules.seatCount; slot++) seats.push(match && match.seats ? match.seats["s" + slot] || null : null);
    return seats;
  }
}

/* 새로고침·탭 복원 뒤 같은 방·같은 아이디로 돌아오는 규칙(모든 매칭 게임 공통). 게임은 두 줄만 쓴다:
   myId 를 RkReloadResume.identity(규칙) 로 만들고, 에셋을 다 불러온 뒤 RkReloadResume.rejoinCode(백엔드, 규칙) 가 코드를 주면 enterRoom(code, false, "") 한다.
   저장·지우기·경기 중 자리 유지는 RkSession 이 알아서 한다. */
class RkReloadResume {
  static store(rules: RkRoomRules): RoomResumeStore {
    return new RoomResumeStore(rules.root);
  }

  static identity(rules: RkRoomRules): string {
    return RkReloadResume.store(rules).identity();
  }

  /* 에셋을 다 불러온 직후 한 줄로 부른다: 저장된 방이 남아 있으면 enter(코드)로 다시 들어간다. 실패해도 시작 화면은 그대로 쓸 수 있다. */
  static resumeInto(backend: RkBackend, rules: RkRoomRules, enter: (code: string) => void): void {
    RkReloadResume.rejoinCode(backend, rules).then((code) => { if (code) enter(code); }).catch(() => RkReloadResume.store(rules).clear());
  }

  static async rejoinCode(backend: RkBackend, rules: RkRoomRules): Promise<string | null> {
    const store = RkReloadResume.store(rules);
    if (!backend.database || !store.read()) return null;
    const code = await store.rejoin(backend.database as FirebaseDatabase, rules.root);
    if (!code) store.clear();
    return code;
  }
}

class RkSession<P extends RkPlayerRecord> {
  /* 경기 중 누가 방에서 사라져도 이 시간 안에 돌아오면 자리를 그대로 둔다(새로고침 복구). 지나면 그때 나간 것으로 처리한다. */
  static readonly REJOIN_GRACE_MS = 20000;
  private readonly resume: RoomResumeStore;
  private readonly pendingRemovals = new Map<string, number>();
  private readonly lastStates = new Map<string, string>();
  readonly players = new Map<string, P>();
  readonly values = new Map<string, unknown>();
  hostId: string | null = null;
  hostLoaded = false;
  status = "lobby";
  onChange: (kind: string) => void = () => undefined;
  onRemoteState: (id: string, raw: string) => void = () => undefined;
  onPress: (id: string, record: unknown) => void = () => undefined;
  onPlayerRemoved: (id: string) => void = () => undefined;
  onClosed: (message: string) => void = () => undefined;
  onHostTakeover: () => void = () => undefined;
  readonly ref: FirebaseRef;
  private subscriptions: Array<{ ref: FirebaseRef; event: FirebaseEvent; listener: (snapshot: FirebaseSnapshot) => void }> = [];
  private leaving = false;
  private readonly succession: RoomHostSuccession;
  private readonly database: FirebaseDatabase;
  private readonly dropRecovery: RoomDropRecovery;

  constructor(
    backend: RkBackend,
    readonly rules: RkRoomRules,
    readonly code: string,
    readonly myId: string,
    private readonly hosting: boolean,
    private readonly valueNames: readonly string[]
  ) {
    this.ref = (backend.database as FirebaseDatabase).ref(rules.root + "/" + code);
    this.database = backend.database as FirebaseDatabase;
    this.resume = RkReloadResume.store(rules);
    this.succession = new RoomHostSuccession({
      myId: () => this.myId,
      players: () => this.players,
      hostId: () => this.hostId,
      hostLoaded: () => this.hostLoaded,
      leaving: () => this.leaving,
      ref: () => this.ref
    });
    this.dropRecovery = new RoomDropRecovery({
      myId: () => this.myId,
      room: () => this.ref,
      leaving: () => this.leaving,
      exit: (message) => this.onClosed(message),
      subscribe: (ref, event, listener) => this.subscribe(ref, event, listener),
      returnRecord: (saved) => saved,
      afterReturn: () => { this.armDisconnect(); this.onChange("players"); }
    }, this.database, ["players", "st", "in"]);
  }

  value<T>(name: string): T | null {
    const value = this.values.get(name);
    return value === undefined ? null : (value as T);
  }

  isHost(): boolean {
    return this.hostId === this.myId;
  }

  me(): P | null {
    return this.players.get(this.myId) || null;
  }

  isSpectator(): boolean {
    const record = this.me();
    return !!record && !!record.spectator;
  }

  connect(): void {
    this.armDisconnect();
    this.resume.keepFresh(() => (this.leaving ? null : { code: this.code, myId: this.myId, record: this.mineAsRecord() }));
    this.subscribe(this.database.ref(".info/connected"), "value", (snapshot) => {
      if (snapshot.val<boolean>() === true && !this.leaving) this.armDisconnect();
    });
    const playersRef = this.ref.child("players");
    this.subscribe(playersRef, "child_added", (snapshot) => this.setPlayer(snapshot));
    this.subscribe(playersRef, "child_changed", (snapshot) => this.setPlayer(snapshot));
    this.subscribe(playersRef, "child_removed", (snapshot) => this.removePlayer(snapshot));
    this.watchValue("hostPlayerId", (value) => {
      const before = this.hostId;
      this.hostId = (value as string) || null;
      this.hostLoaded = true;
      this.succession.check();
      if (before !== null && before !== this.myId && this.hostId === this.myId && this.status !== "lobby") this.onHostTakeover();
      this.onChange("host");
    });
    this.watchValue("status", (value) => {
      if (value === null) {
        if (!this.leaving) this.onClosed("방이 종료되었어요.");
        return;
      }
      this.status = value as string;
      this.onChange("status");
    });
    this.valueNames.forEach((name) => {
      this.watchValue(name, (value) => {
        this.values.set(name, value);
        this.onChange(name);
      });
    });
    const stateRef = this.ref.child("st");
    const onState = (snapshot: FirebaseSnapshot) => {
      const raw = snapshot.val();
      if (typeof raw === "string" && snapshot.key !== this.myId) {
        this.lastStates.set(snapshot.key, raw);
        this.onRemoteState(snapshot.key, raw);
      }
    };
    this.subscribe(stateRef, "child_added", onState);
    this.subscribe(stateRef, "child_changed", onState);
    const pressRef = this.ref.child("in");
    const onPressSnapshot = (snapshot: FirebaseSnapshot) => {
      const record = snapshot.val();
      if (record && snapshot.key !== this.myId) this.onPress(snapshot.key, record);
    };
    this.subscribe(pressRef, "child_added", onPressSnapshot);
    this.subscribe(pressRef, "child_changed", onPressSnapshot);
  }

  pushProfile(record: Pick<RkPlayerRecord, "nick" | "look">): void {
    if (this.players.has(this.myId)) this.ref.child("players/" + this.myId).update({ nick: record.nick, look: record.look });
  }

  writeState(raw: string, id: string = this.myId): void {
    if (id === this.myId) this.rememberOwnState(raw);
    this.ref.child("st/" + id).set(raw);
  }

  /* 내가 마지막으로 보낸 위치 글자를 탭에 적어 둔다. 새로고침 뒤 경기 화면을 만들 때 savedOwnState() 로 꺼내 그 자리에서 이어 간다. */
  private rememberOwnState(raw: string): void {
    try {
      sessionStorage.setItem(this.poseKey(), JSON.stringify({ code: this.code, match: this.matchTag(), raw, savedAt: Date.now() }));
    } catch (error) {
      return;
    }
  }

  /* 판이 바뀌면 옛 위치를 쓰지 않도록 현재 판 번호를 함께 적는다. */
  private matchTag(): number {
    const match = this.value<{ id?: number }>("match");
    return match && typeof match.id === "number" ? match.id : 0;
  }

  private poseKey(): string {
    return this.rules.root + "_pose_v1";
  }

  savedOwnState(): string | null {
    try {
      const saved = JSON.parse(sessionStorage.getItem(this.poseKey()) || "null") as { code: string; match: number; raw: string; savedAt: number } | null;
      if (!saved || saved.code !== this.code || saved.match !== this.matchTag() || Date.now() - saved.savedAt > RoomResumeStore.RESUME_MS) return null;
      return saved.raw;
    } catch (error) {
      return null;
    }
  }

  writePress(record: unknown): void {
    this.ref.child("in/" + this.myId).set(record);
  }

  writeValue(name: string, value: unknown): void {
    this.ref.child(name).set(value);
  }

  /* 경기 화면이 늦게 만들어져 놓친 다른 사람들의 마지막 위치를 다시 넣어 준다(새로고침한 사람이 모두 시작 위치로 보이는 것을 막는다). */
  replayStates(): void {
    this.lastStates.forEach((raw, id) => this.onRemoteState(id, raw));
  }

  private mineAsRecord(): Record<string, unknown> | null {
    return (this.players.get(this.myId) as unknown as Record<string, unknown>) || null;
  }

  private saveResume(): void {
    this.resume.save(this.code, this.myId, this.mineAsRecord());
  }

  private forgetResume(): void {
    this.resume.clear();
    try { sessionStorage.removeItem(this.poseKey()); } catch (error) { /* 저장소를 못 쓰면 무시 */ }
    this.pendingRemovals.forEach((timer) => window.clearTimeout(timer));
    this.pendingRemovals.clear();
  }

  leave(): void {
    this.forgetResume();
    this.leaving = true;
    this.unsubscribeAll();
    this.cancelDisconnect();
    this.succession.cancel();
    if (this.isHost()) this.succession.handOver();
    this.removeMine();
  }

  silentClose(): void {
    this.forgetResume();
    this.leaving = true;
    this.succession.cancel();
    this.unsubscribeAll();
    this.cancelDisconnect();
  }

  removeMineOnUnload(): void {
    this.saveResume();
    if (this.isHost()) this.succession.handOver();
    this.removeMine();
  }

  private removeMine(): void {
    try {
      this.ref.child("players/" + this.myId).remove();
      this.ref.child("st/" + this.myId).remove();
      this.ref.child("in/" + this.myId).remove();
    } catch (error) {
      return;
    }
  }

  private cancelDisconnect(): void {
    try {
      this.ref.child("players/" + this.myId).onDisconnect().cancel();
      this.ref.child("st/" + this.myId).onDisconnect().cancel();
      this.ref.child("in/" + this.myId).onDisconnect().cancel();
    } catch (error) {
      return;
    }
  }

  private watchValue(path: string, apply: (value: unknown) => void): void {
    this.subscribe(this.ref.child(path), "value", (snapshot) => apply(snapshot.val()));
  }

  private subscribe(ref: FirebaseRef, event: FirebaseEvent, listener: (snapshot: FirebaseSnapshot) => void): void {
    ref.on(event, listener);
    this.subscriptions.push({ ref, event, listener });
  }

  private unsubscribeAll(): void {
    this.subscriptions.forEach((entry) => {
      try { entry.ref.off(entry.event, entry.listener); } catch (error) { return; }
    });
    this.subscriptions = [];
  }

  private armDisconnect(): void {
    this.ref.child("players/" + this.myId).onDisconnect().remove();
    this.ref.child("st/" + this.myId).onDisconnect().remove();
    this.ref.child("in/" + this.myId).onDisconnect().remove();
  }

  private setPlayer(snapshot: FirebaseSnapshot): void {
    const record = snapshot.val<P>();
    if (!record) return;
    record.look = CharacterLooks.clean(record.look);
    this.players.set(snapshot.key, record);
    this.cancelPendingRemoval(snapshot.key);
    if (snapshot.key === this.myId) this.saveResume();
    this.onChange("players");
  }

  private cancelPendingRemoval(id: string): void {
    const timer = this.pendingRemovals.get(id);
    if (timer === undefined) return;
    window.clearTimeout(timer);
    this.pendingRemovals.delete(id);
  }

  private removePlayer(snapshot: FirebaseSnapshot): void {
    if (snapshot.key === this.myId && !this.leaving) {
      this.dropRecovery.recover(snapshot.val<Record<string, unknown>>() || this.mineAsRecord());
      return;
    }
    const id = snapshot.key;
    const record = this.players.get(id);
    const humanInMatch = !!record && !record.isBot && this.status !== "lobby" && !this.leaving;
    if (!humanInMatch) {
      this.finishRemoval(id);
      return;
    }
    this.cancelPendingRemoval(id);
    this.pendingRemovals.set(id, window.setTimeout(() => {
      this.pendingRemovals.delete(id);
      this.finishRemoval(id);
    }, RkSession.REJOIN_GRACE_MS));
  }

  private finishRemoval(id: string): void {
    this.players.delete(id);
    this.lastStates.delete(id);
    this.succession.check();
    this.onPlayerRemoved(id);
    this.onChange("players");
  }
}

class RkDirectory<P extends RkPlayerRecord> {
  private static readonly STALE_EMPTY_MS = 60000;
  private static readonly STALE_OLD_MS = 6 * 3600000;
  private static readonly NO_ROOM = "그런 방이 없어요. 코드를 확인해 주세요.";
  private readonly seats: RkSeatPlan;

  constructor(private readonly backend: RkBackend, private readonly rules: RkRoomRules) {
    this.seats = new RkSeatPlan(rules);
  }

  async create(myId: string, record: P, extra: Record<string, unknown> = {}, taken: (code: string) => Promise<boolean> = async () => false): Promise<string | null> {
    await this.sweep();
    const database = this.backend.database as FirebaseDatabase;
    for (let attempt = 0; attempt < 9; attempt++) {
      const code = String(10000 + Math.floor(Math.random() * 90000));
      if (await taken(code)) continue;
      const room = Object.assign({}, extra, { status: "lobby", hostPlayerId: myId, createdAt: this.backend.now(), players: { [myId]: record } });
      const result = await database.ref(this.rules.root + "/" + code).transaction((current) => (current !== null ? undefined : room));
      if (result.committed) return code;
    }
    return null;
  }

  async join(code: string, myId: string, record: P, asSpectator: boolean, useAssigned: boolean = false): Promise<RkJoinOutcome> {
    const room = (this.backend.database as FirebaseDatabase).ref(this.rules.root + "/" + code);
    const [statusSnapshot, assignedSnapshot] = await Promise.all([
      room.child("status").once("value"),
      useAssigned ? room.child("assign/" + myId).once("value") : Promise.resolve(null)
    ]);
    const lobby = statusSnapshot.val<string>() === "lobby";
    const assigned = assignedSnapshot ? assignedSnapshot.val<number>() : null;
    /* 자리 고르기와 쓰기를 한 transaction 으로 묶는다. 따로 하면 같은 순간 입장한 두 사람이 같은 빈자리를 골라 한 자리에 겹친다.
       값이 null 이면 그대로 돌려준다 — Firebase 는 처음에 캐시(null 일 수 있음)로 부르므로 여기서 멈추면 서버 값으로 다시 부르지 않는다. */
    let outcome: RkJoinOutcome = { ok: false, message: RkDirectory.NO_ROOM };
    const result = await room.child("players").transaction((current) => {
      const players = current as Record<string, P> | null;
      if (!players) {
        outcome = { ok: false, message: RkDirectory.NO_ROOM };
        return current;
      }
      const map = new Map<string, P>(Object.keys(players).filter((id) => id !== myId).map((id) => [id, players[id]] as [string, P]));
      if (![...map.values()].some((player) => !player.isBot)) {
        outcome = { ok: false, message: RkDirectory.NO_ROOM };
        return undefined;
      }
      const seat = assigned !== null && !this.seats.humanSeats(map)[assigned] ? assigned : this.seats.freeSeat(map);
      const spectate = asSpectator || !lobby || seat < 0;
      if (spectate && this.seats.spectators(map).length >= (this.rules.spectatorLimit || 1)) {
        outcome = { ok: false, message: "관전 자리가 이미 찼어요. 다음 판에 들어와 주세요." };
        return undefined;
      }
      const reason = !spectate || asSpectator ? "" : lobby ? "선수 자리가 가득 차서 관전으로 들어왔어요." : "경기 중이라 관전으로 들어왔어요.";
      outcome = { ok: true, message: reason };
      const mine = spectate ? { slot: this.rules.spectatorSlot, spectator: true } : { slot: seat, spectator: false };
      return Object.assign({}, players, { [myId]: Object.assign({}, record, mine) });
    });
    if (outcome.ok && !result.committed) return { ok: false, message: RkDirectory.NO_ROOM };
    return outcome;
  }

  private async sweep(): Promise<void> {
    try {
      const local = this.backend.roomKeys(this.rules.root);
      let codes: string[];
      if (local) codes = await local;
      else {
        const base = this.backend.databaseUrl();
        const response = await fetch(base + "/" + this.rules.root + ".json?shallow=true");
        codes = response.ok ? Object.keys((await response.json()) || {}) : [];
      }
      const now = this.backend.now();
      const database = this.backend.database as FirebaseDatabase;
      const updates: Record<string, null> = {};
      await Promise.all(codes.map(async (code) => {
        const room = database.ref(this.rules.root + "/" + code);
        const [created, players] = await Promise.all([room.child("createdAt").once("value"), room.child("players").once("value")]);
        const age = now - (created.val<number>() || 0);
        const map = players.val<Record<string, P>>() || {};
        const hasHuman = Object.keys(map).some((id) => !map[id].isBot);
        if ((!hasHuman && age > RkDirectory.STALE_EMPTY_MS) || age > RkDirectory.STALE_OLD_MS) updates[code] = null;
      }));
      if (Object.keys(updates).length) await database.ref(this.rules.root).update(updates);
    } catch (error) {
      return;
    }
  }
}

interface RkMatchPort<P extends RkPlayerRecord> {
  myRecord(): P;
  enterTicketRoom(code: string, hosting: boolean): Promise<boolean>;
  leaveRoomQuietly(): void;
  startMatch(): void;
  showParty(): void;
  showStart(message: string): void;
  presentIds(): string[];
  // 매칭 구간에 쓰는 내 기록(예: 43번 평균 등수 place). 없는 게임은 닉네임·외형만 대기열에 올라간다.
  memberExtra?(): Pick<MkMember, "rate" | "place">;
}

interface RkRandomPlan<P extends RkPlayerRecord> {
  backend: RkBackend;
  directory: RkDirectory<P>;
  rules: RkRoomRules;
  myId: string;
  options: MkFlowOptions;
  assign: (plan: MkMatchPlan) => Record<string, number>;
  port: RkMatchPort<P>;
  screen: HTMLElement;
  mount: HTMLElement;
}

class RkMatchHooks<P extends RkPlayerRecord> implements MkGameHooks {
  codeTaken: (code: string) => Promise<boolean> = async () => false;

  constructor(private readonly plan: RkRandomPlan<P>) {}

  member(): MkMember {
    const record = this.plan.port.myRecord();
    const base: MkMember = { nick: record.nick, joinedAt: record.joinedAt, look: record.look };
    return this.plan.port.memberExtra ? Object.assign(base, this.plan.port.memberExtra()) : base;
  }

  async create(match: MkMatchPlan): Promise<MkRoomMade | null> {
    const assign = this.plan.assign(match);
    const record = this.plan.port.myRecord();
    record.slot = assign[this.plan.myId] === undefined ? 0 : assign[this.plan.myId];
    const code = await this.plan.directory.create(this.plan.myId, record, { assign, matchId: match.matchId }, this.codeTaken);
    return code ? { room: code, host: this.plan.myId } : null;
  }

  async discard(made: MkRoomMade): Promise<void> {
    await (this.plan.backend.database as FirebaseDatabase).ref(this.plan.rules.root + "/" + made.room).remove();
  }

  enterRoom(ticket: MkTicket, hosting: boolean): Promise<boolean> {
    return this.plan.port.enterTicketRoom(ticket.room, hosting);
  }

  leaveRoom(): void {
    this.plan.port.leaveRoomQuietly();
  }

  startMatch(): void {
    this.plan.port.startMatch();
  }

  showParty(): void {
    this.plan.port.showParty();
  }

  showStart(message: string): void {
    this.plan.port.showStart(message);
  }

  presentIds(): string[] {
    return this.plan.port.presentIds();
  }

  static humanIds(players: ReadonlyMap<string, RkPlayerRecord>): string[] {
    return Array.from(players.keys()).filter((id) => !(players.get(id) as RkPlayerRecord).isBot);
  }
}

class RkRandomSetup {
  static create<P extends RkPlayerRecord>(plan: RkRandomPlan<P>): MkRandomFlow {
    const hooks = new RkMatchHooks<P>(plan);
    const panel = new MkPartyPanel(plan.screen, plan.mount, plan.options);
    const flow = new MkRandomFlow(plan.backend.database as FirebaseDatabase, plan.backend, plan.myId, plan.options, hooks, panel);
    hooks.codeTaken = (code) => flow.codeTaken(code);
    return flow;
  }
}
