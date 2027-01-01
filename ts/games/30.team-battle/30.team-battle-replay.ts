type ReplayEvent = [number, string, LanJson];
type ReplaySubscribe = (ref: FirebaseRef, event: FirebaseEvent, listener: (snapshot: FirebaseSnapshot) => void) => void;

interface ReplayFile {
  v: number;
  key: string;
  b: number;
  d: number;
  at: number;
  build: string;
  patch: string;
  init: LanJson;
  ev: ReplayEvent[];
}

type ReplayDecoded =
  | { kind: "ok"; file: ReplayFile }
  | { kind: "newer" | "broken" | "empty" };

interface ReplayFighter {
  id: string;
  team: "blue" | "red";
  name: string;
  uid: string;
  x: number;
  y: number;
}

interface ReplayCameraFrame {
  lx: number;
  lz: number;
  dist: number;
}

interface ReplayKillMark {
  t: number;
  killer: string;
  victim: string;
}

interface ReplayRecordHost {
  canRecord(mode: string): boolean;
  real(): number;
  build(): string;
  patch(): string;
  matchKey(): string;
  finished(file: ReplayFile, room: ReplayRoomFacts): void;
}

interface ReplayRoomFacts {
  winner: string;
  host: string;
  players: Record<string, ReplaySeat>;
}

interface ReplaySeat {
  team?: string;
  isAI?: boolean;
  joinedAt?: number;
  nickname?: string;
  slot?: number;
  acct?: { u?: string };
}

interface ReplayHostPort {
  myId(): string;
  silent(): boolean;
  liveReal(): number;
  inRoom(): boolean;
  roomPath(code: string): string;
  useDatabase(db: FirebaseDatabase | null): void;
  enterSpectator(code: string): void;
  beginGame(): void;
  leave(): void;
  setClock(real: (() => number) | null): void;
  fighters(): ReplayFighter[];
  fullDist(): number;
  arenaSize(): { w: number; h: number };
  stage(): HTMLElement | null;
  sidePanelWidth(): number;
  build(): string;
  patch(): string;
  matchKey(): string;
  bodyFacts(packed: string): ReplayBodyFacts;
}

interface ReplayBodyFacts {
  x: number;
  y: number;
  alive: boolean;
  dealt: number;
  taken: number;
  blocked: number;
  shield: boolean;
}

interface ReplayHurt {
  t: number;
  amount: number;
  fatal: boolean;
  shotId: string;
}

interface ReplayPoint {
  x: number;
  y: number;
}

interface ReplayFlight {
  id: string;
  owner: string;
  team: string;
  elapsed: number;
  life: number;
  pace: number;
  at(elapsed: number): ReplayPoint;
  touches(from: ReplayPoint, to: ReplayPoint, targetId: string, spot: ReplayPoint): boolean;
}

class ReplayFormat {
  static readonly VERSION = 1;

  static async encode(file: ReplayFile): Promise<Blob> {
    const plain = new Blob([JSON.stringify(file)]);
    return new Response(plain.stream().pipeThrough(new CompressionStream("gzip"))).blob().then((blob) => new Blob([blob], { type: ReplayStore.MIME }));
  }

  static async decode(packed: Blob): Promise<ReplayDecoded> {
    if (!packed || !packed.size) return { kind: "empty" };
    let text = "";
    try {
      text = await new Response(packed.stream().pipeThrough(new DecompressionStream("gzip"))).text();
    } catch (error) {
      return { kind: "broken" };
    }
    return ReplayFormat.parse(text);
  }

  static parse(text: string): ReplayDecoded {
    if (!text) return { kind: "empty" };
    let raw: unknown = null;
    try {
      raw = JSON.parse(text);
    } catch (error) {
      return { kind: "broken" };
    }
    if (!raw || typeof raw !== "object") return { kind: "broken" };
    const file = raw as Partial<ReplayFile>;
    if (typeof file.v !== "number") return { kind: "broken" };
    if (file.v > ReplayFormat.VERSION) return { kind: "newer" };
    if (typeof file.b !== "number" || typeof file.d !== "number" || !Array.isArray(file.ev) || !file.init || typeof file.init !== "object") return { kind: "broken" };
    const events = file.ev.filter((item) => Array.isArray(item) && typeof item[0] === "number" && typeof item[1] === "string");
    if (!events.length && !file.d) return { kind: "empty" };
    return { kind: "ok", file: { v: file.v, key: String(file.key || ""), b: file.b, d: Math.max(0, file.d), at: Number(file.at) || 0, build: String(file.build || ""), patch: String(file.patch || ReplayClockText.FIRST_PATCH), init: file.init as LanJson, ev: events } };
  }
}

class ReplayRecorder {
  static readonly VALUES = ["mode", "teamNames", "map", "arena", "hostPlayerId", "startAt", "pauseAt", "resumeAt", "pausedMs", "winner", "overtimeAt", "bans", "endedAt", "final", "roster", "status"];
  static readonly CHANGING = ["players", "st"];
  static readonly ADDED = ["shots", "shotClaims", "meleeHits", "effects", "kills"];
  static readonly STATE_GAP_MS = 100;
  static readonly TAIL_MS = 2500;
  static readonly BEFORE_START = ["lobby", "draft"];

  private mirror = new LanTree();
  private events: ReplayEvent[] | null = null;
  private init: LanJson = null;
  private begin = 0;
  private key = "";
  private generation = 0;
  private endTimer = 0;
  private lastState = new Map<string, number>();
  private heldState = new Map<string, LanJson>();
  private stateTimers = new Map<string, number>();

  constructor(private readonly host: ReplayRecordHost) {}

  watch(ref: FirebaseRef, subscribe: ReplaySubscribe): void {
    this.stop();
    this.mirror = new LanTree();
    const generation = ++this.generation;
    const live = () => generation === this.generation;
    ReplayRecorder.VALUES.forEach((name) => subscribe(ref.child(name), "value", (snapshot) => { if (live()) this.onValue(name, snapshot.val()); }));
    ReplayRecorder.CHANGING.forEach((list) => {
      const changed = (snapshot: FirebaseSnapshot) => { if (live()) this.onChild(list, snapshot.key, snapshot.val()); };
      subscribe(ref.child(list), "child_added", changed);
      subscribe(ref.child(list), "child_changed", changed);
      subscribe(ref.child(list), "child_removed", (snapshot) => { if (live()) this.onChild(list, snapshot.key, null); });
    });
    ReplayRecorder.ADDED.forEach((list) => subscribe(ref.child(list), "child_added", (snapshot) => { if (live()) this.onChild(list, snapshot.key, snapshot.val()); }));
  }

  recording(): boolean {
    return !!this.events;
  }

  private onValue(name: string, value: unknown): void {
    const before = this.mirror.get("status");
    const normal = ReplayRecorder.normal(value);
    if (name === "status") this.statusChanging(typeof before === "string" ? before : "", typeof normal === "string" ? normal : "");
    this.mirror.set(name, normal);
    this.note(name, normal);
    if (name === "status" && normal === "ended" && this.events && !this.endTimer) {
      this.key = this.host.matchKey();
      this.endTimer = window.setTimeout(() => this.finish(), ReplayRecorder.TAIL_MS);
    }
  }

  private statusChanging(before: string, after: string): void {
    if (this.events && before === "ended" && after !== "ended") this.finish();
    if (after !== "countdown" || ReplayRecorder.BEFORE_START.indexOf(before) < 0) return;
    const mode = this.mirror.get("mode");
    if (!this.host.canRecord(typeof mode === "string" ? mode : "")) return;
    this.start();
  }

  private start(): void {
    this.clearStateTimers();
    this.begin = this.host.real();
    ReplayRecorder.ADDED.forEach((list) => this.mirror.set(list, null));
    this.init = this.mirror.get("");
    this.events = [];
    this.key = "";
  }

  private onChild(list: string, key: string, value: unknown): void {
    const path = list + "/" + key;
    const normal = ReplayRecorder.normal(value);
    this.mirror.set(path, normal);
    if (list === "st" && normal !== null) this.noteState(path, normal);
    else this.note(path, normal);
  }

  private noteState(path: string, value: LanJson): void {
    if (!this.events) return;
    const now = this.host.real(), last = this.lastState.get(path) || 0;
    if (now - last >= ReplayRecorder.STATE_GAP_MS) {
      this.heldState.delete(path);
      this.lastState.set(path, now);
      this.note(path, value);
      return;
    }
    this.heldState.set(path, value);
    if (this.stateTimers.has(path)) return;
    this.stateTimers.set(path, window.setTimeout(() => this.releaseState(path), ReplayRecorder.STATE_GAP_MS - (now - last)));
  }

  private releaseState(path: string): void {
    this.stateTimers.delete(path);
    if (!this.events || !this.heldState.has(path)) return;
    const value = this.heldState.get(path) as LanJson;
    this.heldState.delete(path);
    this.lastState.set(path, this.host.real());
    this.note(path, value);
  }

  private note(path: string, value: LanJson): void {
    if (!this.events) return;
    if (this.heldState.has(path)) this.heldState.delete(path);
    this.events.push([Math.max(0, Math.round(this.host.real() - this.begin)), path, value]);
  }

  private finish(): void {
    const events = this.events;
    window.clearTimeout(this.endTimer);
    this.endTimer = 0;
    this.clearStateTimers();
    this.events = null;
    if (!events) return;
    const file: ReplayFile = {
      v: ReplayFormat.VERSION, key: this.key || this.host.matchKey(), b: this.begin, d: events.length ? events[events.length - 1][0] : 0,
      at: Date.now(), build: this.host.build(), patch: this.host.patch(), init: this.init, ev: events
    };
    const plain = LanTree.plain(this.mirror.get("")) as Record<string, unknown> | null;
    const facts: ReplayRoomFacts = {
      winner: String(plain && plain.winner || ""),
      host: String(plain && plain.hostPlayerId || ""),
      players: ((plain && plain.players) || {}) as Record<string, ReplaySeat>
    };
    this.host.finished(file, facts);
  }

  private stop(): void {
    window.clearTimeout(this.endTimer);
    this.endTimer = 0;
    this.clearStateTimers();
    this.events = null;
  }

  private clearStateTimers(): void {
    this.stateTimers.forEach((timer) => window.clearTimeout(timer));
    this.stateTimers.clear();
    this.heldState.clear();
    this.lastState.clear();
  }

  static normal(value: unknown): LanJson {
    try {
      return LanTree.normalize(value === undefined ? null : value, 0);
    } catch (error) {
      return null;
    }
  }
}

class ReplayUploaderChoice {
  static readonly TEAMS = ["blue", "red"];

  static pick(players: Record<string, ReplaySeat>, host: string): string {
    const hostSeat = players[host];
    if (hostSeat && hostSeat.acct && hostSeat.acct.u) return host;
    const ready = Object.keys(players || {}).filter((id) => {
      const seat = players[id];
      return !!seat && !seat.isAI && ReplayUploaderChoice.TEAMS.indexOf(String(seat.team)) >= 0 && !!(seat.acct && seat.acct.u);
    }).sort((a, b) => (players[a].joinedAt || 0) - (players[b].joinedAt || 0));
    return ready[0] || "";
  }

  static decided(winner: string): boolean {
    return ReplayUploaderChoice.TEAMS.indexOf(winner) >= 0;
  }
}

class ReplayAudience {
  static humanCount(file: ReplayFile): number {
    const start = LanTree.plain(file.init) as { players?: Record<string, ReplaySeat> } | null;
    const seats: Array<[string, unknown]> = Object.entries((start && start.players) || {});
    file.ev.forEach(([, path, value]) => {
      const parts = path.split("/");
      if (parts.length === 2 && parts[0] === "players") seats.push([parts[1], value]);
    });
    return new Set(seats.filter(([, seat]) => ReplayAudience.isHumanFighter(seat as ReplaySeat | null)).map(([id]) => id)).size;
  }

  private static isHumanFighter(seat: ReplaySeat | null): boolean {
    return !!seat && !seat.isAI && ReplayUploaderChoice.TEAMS.indexOf(String(seat.team)) >= 0;
  }
}

class ReplayUploadJob {
  static readonly RETRY_MS = 5000;

  constructor(private readonly store: ReplayStore, private readonly markSaved: (key: string) => Promise<void>) {}

  async run(key: string, file: ReplayFile): Promise<boolean> {
    if (!key) return false;
    const blob = await ReplayFormat.encode(file);
    if (!(await this.twice(() => this.store.upload(key, blob)))) return false;
    return this.twice(() => this.markSaved(key));
  }

  private async twice(work: () => Promise<void>): Promise<boolean> {
    try {
      await work();
      return true;
    } catch (first) {
      await new Promise((resolve) => window.setTimeout(resolve, ReplayUploadJob.RETRY_MS));
      try {
        await work();
        return true;
      } catch (second) {
        return false;
      }
    }
  }
}

class ReplayTimeline {
  static marks(file: ReplayFile): ReplayKillMark[] {
    return file.ev.filter((event) => event[1].indexOf("kills/") === 0 && event[2] && typeof event[2] === "object").map((event) => {
      const kill = event[2] as { [key: string]: LanJson };
      return { t: event[0], killer: String(kill.k || ""), victim: String(kill.v || "") };
    });
  }
}

class ReplayFolder {
  static readonly LIST_WINDOW_MS: Record<string, number> = { shots: 3000, shotClaims: 3000, meleeHits: 5000, effects: 40000, kills: Number.POSITIVE_INFINITY };

  constructor(private readonly file: ReplayFile) {}

  at(position: number): { base: LanJson; lists: LanWrite[]; next: number } {
    const tree = new LanTree(this.file.init);
    const items = new Map<string, { t: number; value: LanJson }>();
    Object.keys(ReplayFolder.LIST_WINDOW_MS).forEach((list) => tree.set(list, null));
    let next = 0;
    const events = this.file.ev;
    while (next < events.length && events[next][0] <= position) {
      const [t, path, value] = events[next++];
      if (ReplayFolder.isList(path)) {
        if (value === null) items.delete(path);
        else items.set(path, { t, value });
      } else tree.set(path, value);
    }
    const lists: LanWrite[] = [], landed = ReplayFolder.landedShots(items.keys());
    items.forEach((item, path) => {
      if (landed.has(path)) return;
      if (position - item.t <= ReplayFolder.LIST_WINDOW_MS[path.split("/")[0]]) lists.push([path, item.value]);
    });
    return { base: tree.get(""), lists, next };
  }

  private static landedShots(paths: Iterable<string>): Set<string> {
    const claims = ReplayHitRecord.CLAIMS;
    return new Set(Array.from(paths).filter((path) => path.indexOf(claims) === 0).map((path) => "shots/" + path.slice(claims.length, path.lastIndexOf("_"))));
  }

  static isList(path: string): boolean {
    return Object.prototype.hasOwnProperty.call(ReplayFolder.LIST_WINDOW_MS, path.split("/")[0]);
  }
}

class ReplayBodyTrack {
  static readonly GLIDE_MS = 250;
  static readonly JUMP_DISTANCE = 250;

  readonly hurts: ReplayHurt[] = [];
  readonly dealt: Array<{ t: number; amount: number }> = [];
  readonly guards: number[] = [];
  private readonly states: Array<{ t: number; facts: ReplayBodyFacts }> = [];

  constructor(readonly id: string, readonly team: string) {}

  add(t: number, facts: ReplayBodyFacts): void {
    const last = this.states[this.states.length - 1];
    if (last) {
      const before = last.facts;
      if (facts.taken > before.taken) this.hurts.push({ t, amount: facts.taken - before.taken, fatal: before.alive && !facts.alive, shotId: "" });
      if (facts.dealt > before.dealt) this.dealt.push({ t, amount: facts.dealt - before.dealt });
      if (facts.blocked > before.blocked || (before.shield && !facts.shield)) this.guards.push(t);
    }
    this.states.push({ t, facts });
  }

  spotAt(t: number): ReplayPoint | null {
    const index = this.indexAt(t);
    if (index < 0) return null;
    const from = this.states[index], to = this.states[index + 1];
    if (!to) return from.facts;
    const start = Math.max(from.t, to.t - ReplayBodyTrack.GLIDE_MS), dx = to.facts.x - from.facts.x, dy = to.facts.y - from.facts.y;
    if (t <= start || Math.hypot(dx, dy) > ReplayBodyTrack.JUMP_DISTANCE) return from.facts;
    const share = (t - start) / (to.t - start);
    return { x: from.facts.x + dx * share, y: from.facts.y + dy * share };
  }

  aliveAt(t: number): boolean {
    const index = this.indexAt(t);
    return index >= 0 && this.states[index].facts.alive;
  }

  private indexAt(t: number): number {
    let low = 0, high = this.states.length - 1;
    if (high < 0 || t < this.states[0].t) return -1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.states[middle].t <= t) low = middle;
      else high = middle - 1;
    }
    return low;
  }
}

class ReplayHitRecord {
  static readonly CLAIMS = "shotClaims/";
  static readonly STEP_MS = 16;
  static readonly LEADS_MS = [20, 60, 100, 140];
  static readonly TOUCHED_BEFORE_MS = 250;
  static readonly TOUCHED_AFTER_MS = 450;
  static readonly STRUCK_BEFORE_MS = 20;
  static readonly STRUCK_AFTER_MS = 260;
  static readonly USUAL_LAG_MS = 90;
  static readonly CREDIT_BEFORE_MS = 120;
  static readonly CREDIT_AFTER_MS = 700;
  static readonly CREDIT_SHARE = 0.5;

  private readonly claims = new Map<string, string>();
  private readonly tracks = new Map<string, ReplayBodyTrack>();

  constructor(file: ReplayFile, read: (packed: string) => ReplayBodyFacts) {
    const bySeat = new Map<string, ReplayBodyTrack>();
    const start = LanTree.plain(file.init) as { players?: Record<string, ReplaySeat>; st?: Record<string, unknown> } | null;
    Object.entries((start && start.players) || {}).forEach(([id, seat]) => this.seat(bySeat, id, seat));
    Object.entries((start && start.st) || {}).forEach(([key, packed]) => this.note(bySeat, key, 0, packed, read));
    file.ev.forEach(([t, path, value]) => {
      const [list, key, deeper] = path.split("/");
      if (!key || deeper || value === null) return;
      if (list === "players") this.seat(bySeat, key, value as ReplaySeat);
      else if (list === "st") this.note(bySeat, key, t, value, read);
      else if (list === "shotClaims") this.claims.set(key, String((value as { v?: LanJson }).v || ""));
    });
  }

  victimInsteadOf(touchedId: string, flight: ReplayFlight, now: number): string {
    const claimed = this.claims.get(flight.id);
    if (claimed) return claimed === touchedId ? "" : claimed;
    const touched = this.tracks.get(touchedId), owner = this.tracks.get(flight.owner);
    if (!touched || !owner || this.wasStruck(touched, owner, flight, now)) return "";
    let victim = "", closest: { hurt: ReplayHurt; gap: number } | null = null;
    for (const track of this.tracks.values()) {
      if (track.id === touchedId || track.team === flight.team) continue;
      const strike = this.strikeOn(track, owner, flight, now);
      if (strike && (!closest || strike.gap < closest.gap)) { closest = strike; victim = track.id; }
    }
    if (closest) closest.hurt.shotId = flight.id;
    return victim;
  }

  felledBy(fallenId: string, flight: ReplayFlight, now: number): boolean {
    const claimed = this.claims.get(flight.id);
    if (claimed) return claimed === fallenId;
    const fallen = this.tracks.get(fallenId), owner = this.tracks.get(flight.owner);
    if (!fallen || !owner) return false;
    const blow = fallen.hurts.find((hurt) => hurt.fatal && hurt.t <= now && hurt.t >= now - ReplayHitRecord.TOUCHED_BEFORE_MS && this.isFreeFor(hurt, flight) && this.credited(owner, hurt));
    if (blow) blow.shotId = flight.id;
    return !!blow;
  }

  private seat(bySeat: Map<string, ReplayBodyTrack>, id: string, seat: ReplaySeat): void {
    if (!seat || !seat.slot || ReplayUploaderChoice.TEAMS.indexOf(String(seat.team)) < 0) return;
    const team = String(seat.team), track = this.tracks.get(id) || new ReplayBodyTrack(id, team);
    this.tracks.set(id, track);
    bySeat.set(team.charAt(0) + seat.slot, track);
  }

  private note(bySeat: Map<string, ReplayBodyTrack>, key: string, t: number, packed: unknown, read: (packed: string) => ReplayBodyFacts): void {
    const track = bySeat.get(key);
    if (track && typeof packed === "string") track.add(t, read(packed));
  }

  private wasStruck(track: ReplayBodyTrack, owner: ReplayBodyTrack, flight: ReplayFlight, now: number): boolean {
    const near = (t: number) => t >= now - ReplayHitRecord.TOUCHED_BEFORE_MS && t <= now + ReplayHitRecord.TOUCHED_AFTER_MS;
    const hurts = track.hurts.filter((hurt) => near(hurt.t) && this.credited(owner, hurt));
    const own = hurts.filter((hurt) => this.isFreeFor(hurt, flight)).sort((a, b) => Math.abs(a.t - now) - Math.abs(b.t - now))[0];
    if (own) own.shotId = flight.id;
    return hurts.length > 0 || track.guards.some(near);
  }

  private isFreeFor(hurt: ReplayHurt, flight: ReplayFlight): boolean {
    return !hurt.shotId || hurt.shotId === flight.id;
  }

  private credited(owner: ReplayBodyTrack, hurt: ReplayHurt): boolean {
    return owner.dealt.some((dealt) => dealt.t >= hurt.t - ReplayHitRecord.CREDIT_BEFORE_MS && dealt.t <= hurt.t + ReplayHitRecord.CREDIT_AFTER_MS && dealt.amount >= hurt.amount * ReplayHitRecord.CREDIT_SHARE);
  }

  private strikeOn(track: ReplayBodyTrack, owner: ReplayBodyTrack, flight: ReplayFlight, now: number): { hurt: ReplayHurt; gap: number } | null {
    let best: { hurt: ReplayHurt; gap: number } | null = null;
    for (const lead of ReplayHitRecord.LEADS_MS) {
      const contact = this.contactAt(track, flight, now, lead);
      if (contact === null) continue;
      for (const hurt of track.hurts) {
        const late = hurt.t - contact, gap = Math.abs(late - ReplayHitRecord.USUAL_LAG_MS);
        if (late < -ReplayHitRecord.STRUCK_BEFORE_MS || late > ReplayHitRecord.STRUCK_AFTER_MS || !this.isFreeFor(hurt, flight) || !this.credited(owner, hurt)) continue;
        if (!best || gap < best.gap) best = { hurt, gap };
      }
    }
    return best;
  }

  private contactAt(track: ReplayBodyTrack, flight: ReplayFlight, now: number, lead: number): number | null {
    let from = flight.at(0);
    for (let elapsed = 0; elapsed < flight.life + ReplayHitRecord.STEP_MS; elapsed += ReplayHitRecord.STEP_MS) {
      const reached = Math.min(elapsed, flight.life), to = flight.at(reached), t = now + (reached - flight.elapsed) / flight.pace;
      const spot = track.spotAt(t + lead);
      if (spot && track.aliveAt(t) && flight.touches(from, to, track.id, spot)) return t;
      from = to;
    }
    return null;
  }
}

class ReplayFreeCamera {
  static readonly NEAR = 0.35;
  static readonly FAR = 1.15;
  static readonly ZOOM_STEP = 1.12;
  static readonly PAN_PER_PIXEL = 1.4;

  lx = 0;
  lz = 0;
  dist = 0;
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;

  constructor(private readonly port: ReplayHostPort, private readonly isOn: () => boolean) {}

  reset(from: ReplayCameraFrame | null): void {
    const size = this.port.arenaSize();
    this.lx = from ? from.lx : size.w / 2;
    this.lz = from ? from.lz : size.h / 2;
    this.dist = from ? from.dist : this.port.fullDist();
    this.clamp();
  }

  frame(): ReplayCameraFrame {
    if (!this.dist) this.reset(null);
    return { lx: this.lx, lz: this.lz, dist: this.dist };
  }

  zoom(direction: number): void {
    this.dist *= direction > 0 ? 1 / ReplayFreeCamera.ZOOM_STEP : ReplayFreeCamera.ZOOM_STEP;
    this.clamp();
  }

  bind(stage: HTMLElement): void {
    stage.addEventListener("pointerdown", (event) => {
      if (!this.isOn()) return;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      this.pinch = this.spread();
    });
    stage.addEventListener("pointermove", (event) => {
      if (!this.isOn() || !this.pointers.has(event.pointerId)) return;
      const before = this.pointers.get(event.pointerId) as { x: number; y: number };
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.pointers.size >= 2) {
        const spread = this.spread();
        if (this.pinch > 0 && spread > 0) this.dist *= this.pinch / spread;
        this.pinch = spread;
      } else {
        const scale = this.dist / Math.max(1, window.innerHeight) * ReplayFreeCamera.PAN_PER_PIXEL;
        this.lx -= (event.clientX - before.x) * scale;
        this.lz -= (event.clientY - before.y) * scale;
      }
      this.clamp();
    });
    const lift = (event: PointerEvent) => { this.pointers.delete(event.pointerId); this.pinch = this.spread(); };
    stage.addEventListener("pointerup", lift);
    stage.addEventListener("pointercancel", lift);
    stage.addEventListener("wheel", (event) => {
      if (!this.isOn()) return;
      event.preventDefault();
      this.zoom(event.deltaY < 0 ? 1 : -1);
    }, { passive: false });
  }

  private spread(): number {
    const points = Array.from(this.pointers.values());
    if (points.length < 2) return 0;
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  }

  private clamp(): void {
    const size = this.port.arenaSize(), full = this.port.fullDist() || this.dist || 1;
    this.lx = Math.min(size.w, Math.max(0, this.lx));
    this.lz = Math.min(size.h, Math.max(0, this.lz));
    this.dist = Math.min(full * ReplayFreeCamera.FAR, Math.max(full * ReplayFreeCamera.NEAR, this.dist || full));
  }
}

class ReplayViewPicker {
  static readonly AUTO = "auto";
  static readonly FREE = "free";
  static readonly FOLLOW_RATIO = 0.55;

  mode = ReplayViewPicker.AUTO;
  readonly free: ReplayFreeCamera;

  constructor(private readonly port: ReplayHostPort) {
    this.free = new ReplayFreeCamera(port, () => this.mode === ReplayViewPicker.FREE);
  }

  followed(): string {
    return this.mode === ReplayViewPicker.AUTO || this.mode === ReplayViewPicker.FREE ? "" : this.mode;
  }

  pick(mode: string): void {
    if (mode === ReplayViewPicker.FREE && this.mode !== ReplayViewPicker.FREE) this.free.reset(this.frame());
    this.mode = mode;
  }

  pickIndex(index: number): void {
    const fighter = this.ordered()[index];
    if (fighter) this.pick(fighter.id);
  }

  ordered(): ReplayFighter[] {
    const fighters = this.port.fighters();
    return fighters.filter((f) => f.team === "blue").concat(fighters.filter((f) => f.team === "red"));
  }

  frame(): ReplayCameraFrame | null {
    if (this.mode === ReplayViewPicker.FREE) return this.free.frame();
    if (this.mode === ReplayViewPicker.AUTO) return null;
    const fighter = this.port.fighters().filter((f) => f.id === this.mode)[0];
    if (!fighter) return null;
    return { lx: fighter.x, lz: fighter.y, dist: this.port.fullDist() * ReplayViewPicker.FOLLOW_RATIO };
  }

}

class ReplayClockText {
  static readonly FIRST_PATCH = "v7";

  static of(ms: number): string {
    const total = Math.max(0, Math.floor(ms / 1000));
    const seconds = total % 60;
    return Math.floor(total / 60) + ":" + (seconds < 10 ? "0" : "") + seconds;
  }

  static dateOf(at: number): string {
    if (!at) return "";
    const date = new Date(at), two = (n: number) => (n < 10 ? "0" : "") + n;
    return date.getFullYear() + "." + two(date.getMonth() + 1) + "." + two(date.getDate()) + " " + two(date.getHours()) + ":" + two(date.getMinutes());
  }

}

class ReplayControls {
  static readonly STYLE_ID = "rpStyle";
  static readonly IDLE_MS = 2500;
  static readonly JUMP_MS = 5000;
  static readonly KILL_LEAD_MS = 2000;
  static readonly VIEWS_GAP_PX = 12;
  static readonly SPEEDS = [0.25, 0.5, 1, 2, 4];
  static readonly STYLE = [
    "#rpBar{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:40;width:min(760px,calc(100vw - 2*var(--rp-side,0px) - 24px));box-sizing:border-box;padding:10px 14px 12px;border-radius:12px;background:rgba(16,24,19,.86);border:1px solid rgba(255,255,255,.14);border-top:3px solid #D97B4F;color:#EEF2EE;font:700 14px/1.3 var(--sg-font);transition:opacity .35s;user-select:none;-webkit-user-select:none;touch-action:none;}",
    "#rpBar.dim{opacity:.12;}",
    "#rpBar.hide{opacity:0;pointer-events:none;}",
    "#rpBar .rp-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}",
    "#rpBar button{min-width:38px;height:34px;padding:0 10px;border-radius:8px;border:1px solid rgba(238,242,238,.25);background:rgba(255,255,255,.08);color:#EEF2EE;font:inherit;cursor:pointer;}",
    "#rpBar button.on{background:#D97B4F;border-color:#D97B4F;color:#fff;}",
    "#rpBar .rp-time{min-width:92px;text-align:center;font-variant-numeric:tabular-nums;}",
    "#rpBar .rp-grow{flex:1;}",
    "#rpViews{position:fixed;z-index:40;display:flex;gap:10px;box-sizing:border-box;}",
    "#rpViews[hidden]{display:none;}",
    "#rpViews button{flex:1;height:52px;border-radius:12px;border:2px solid rgba(214,69,61,.55);background:rgba(16,24,19,.86);color:#EEF2EE;font:800 18px/1 var(--sg-font);cursor:pointer;}",
    "#rpViews button:hover{filter:brightness(1.15);}",
    "#rpViews button.on{outline:3px solid #D97B4F;outline-offset:-3px;}",
    "body.rp-on .specPanel{bottom:92px;}",
    "@media (max-width:900px){#rpViews{gap:6px;}#rpViews button{height:34px;font-size:13px;border-radius:8px;}body.rp-on .specPanel{bottom:68px;}}",
    "@media (max-height:500px){#rpBar{bottom:6px;padding:6px 8px 4px;font-size:12px;}#rpBar .rp-row{gap:4px;flex-wrap:nowrap;}#rpBar button{min-width:28px;height:28px;padding:0 5px;border-radius:6px;}#rpBar .rp-time{min-width:70px;}}",
    "@media (max-height:500px) and (max-width:760px){#rpBar [data-speed='0.25'],#rpBar [data-speed='4']{display:none;}}",
    "#rpTrack{position:relative;height:22px;margin:8px 2px 2px;cursor:pointer;}",
    "#rpTrack .rp-rail{position:absolute;left:0;right:0;top:9px;height:5px;border-radius:3px;background:rgba(255,255,255,.18);}",
    "#rpTrack .rp-fill{position:absolute;left:0;top:9px;height:5px;border-radius:3px;background:#D97B4F;}",
    "#rpTrack .rp-knob{position:absolute;top:4px;width:14px;height:14px;margin-left:-7px;border-radius:50%;background:#fff;box-shadow:0 0 0 2px #D97B4F;}",
    "#rpTrack .rp-dot{position:absolute;top:2px;width:8px;height:8px;margin-left:-4px;border-radius:50%;background:#C3CCC5;opacity:.75;}",
    "#rpTrack .rp-dot.kill{background:#F2D06B;opacity:1;width:11px;height:11px;margin-left:-5.5px;top:0;}",
    "#rpTrack .rp-dot.death{background:#FF7A70;opacity:1;width:11px;height:11px;margin-left:-5.5px;top:0;}",
    "#rpTip{position:absolute;bottom:26px;transform:translateX(-50%);padding:4px 8px;border-radius:6px;background:rgba(0,0,0,.85);color:#fff;font-size:12px;white-space:nowrap;pointer-events:none;}",
    "#rpNote{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:60;max-width:calc(100% - 40px);padding:18px 22px;border-radius:12px;background:rgba(16,24,19,.94);border:1px solid rgba(255,255,255,.16);border-top:3px solid #D97B4F;color:#EEF2EE;font:700 16px/1.6 var(--sg-font);text-align:center;}",
    "#rpNote button{margin-top:12px;}",
    "body.rp-on #btnSpecFollow{display:none!important;}",
    "body.rp-on .spCard{pointer-events:auto;cursor:pointer;}",
    "body.rp-on .spCard:hover{filter:brightness(1.15);}",
    "#specL[data-rp-pick='1'] .spCard:nth-child(1),#specL[data-rp-pick='2'] .spCard:nth-child(2),#specL[data-rp-pick='3'] .spCard:nth-child(3),#specR[data-rp-pick='1'] .spCard:nth-child(1),#specR[data-rp-pick='2'] .spCard:nth-child(2),#specR[data-rp-pick='3'] .spCard:nth-child(3){outline:3px solid #D97B4F;outline-offset:-3px;}"
  ].join("\n");

  private bar: HTMLDivElement | null = null;
  private views: HTMLDivElement | null = null;
  private idleTimer = 0;
  private dragging = false;
  private dragPos = 0;

  constructor(private readonly session: ReplaySession) {}

  show(): void {
    ReplayControls.ensureStyle();
    if (!this.bar) this.build();
    const bar = this.bar as HTMLDivElement;
    bar.hidden = false;
    bar.classList.remove("hide", "dim");
    (this.views as HTMLDivElement).hidden = false;
    document.body.classList.add("rp-on");
    this.paintDots();
    this.wake();
  }

  hide(): void {
    if (this.bar) this.bar.hidden = true;
    if (this.views) this.views.hidden = true;
    document.body.classList.remove("rp-on");
    window.clearTimeout(this.idleTimer);
    ["specL", "specR"].forEach((id) => { const panel = document.getElementById(id); if (panel) panel.removeAttribute("data-rp-pick"); });
  }

  paint(): void {
    const bar = this.bar;
    if (!bar || bar.hidden) return;
    const session = this.session, length = session.length(), position = this.dragging ? this.dragPos : Math.min(session.position(), length);
    const ratio = length ? Math.min(1, position / length) : 0;
    (bar.querySelector(".rp-fill") as HTMLElement).style.width = (ratio * 100) + "%";
    (bar.querySelector(".rp-knob") as HTMLElement).style.left = (ratio * 100) + "%";
    (bar.querySelector(".rp-time") as HTMLElement).textContent = ReplayClockText.of(position) + " / " + ReplayClockText.of(length);
    (bar.querySelector("[data-rp='play']") as HTMLElement).textContent = session.playing() ? "⏸" : "▶";
    bar.querySelectorAll("[data-speed]").forEach((button) => button.classList.toggle("on", Number(button.getAttribute("data-speed")) === session.speed));
    this.paintPick();
    this.paintViews();
  }

  refreshDots(): void {
    this.paintDots();
  }

  onKey(event: KeyboardEvent): boolean {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return false;
    const session = this.session, code = event.code, key = event.key;
    if (key === " " || code === "Space") session.toggle();
    else if (key === "ArrowLeft" || code === "KeyA") session.jump(-ReplayControls.JUMP_MS);
    else if (key === "ArrowRight" || code === "KeyD") session.jump(ReplayControls.JUMP_MS);
    else if (key === "ArrowUp" || code === "KeyW") this.shiftSpeed(1);
    else if (key === "ArrowDown" || code === "KeyS") this.shiftSpeed(-1);
    else if (/^Digit[1-6]$/.test(code) || /^Numpad[1-6]$/.test(code)) session.view.pickIndex(Number(code.slice(-1)) - 1);
    else if (code === "Digit7" || code === "Numpad7") session.view.pick(ReplayViewPicker.FREE);
    else if (code === "Digit0" || code === "Numpad0" || key === "Escape") session.view.pick(ReplayViewPicker.AUTO);
    else if (key === "+" || key === "=" || code === "NumpadAdd") session.view.free.zoom(1);
    else if (key === "-" || key === "_" || code === "NumpadSubtract") session.view.free.zoom(-1);
    else return false;
    this.wake();
    this.paint();
    return true;
  }

  onCardClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    const card = target && target.closest ? target.closest(".spCard") : null;
    if (!card || !card.parentElement) return;
    const panel = card.parentElement, index = Array.prototype.indexOf.call(panel.children, card) as number;
    const team = panel.id === "specL" ? "blue" : panel.id === "specR" ? "red" : "";
    const fighter = this.session.view.ordered().filter((f) => f.team === team)[index];
    if (fighter) this.session.view.pick(fighter.id);
    this.wake();
    this.paint();
  }

  onStageTouch(): void {
    const bar = this.bar;
    if (!bar) return;
    if (bar.classList.contains("hide") || bar.classList.contains("dim")) this.wake();
    else { bar.classList.add("hide"); window.clearTimeout(this.idleTimer); }
  }

  wake(): void {
    const bar = this.bar;
    if (!bar) return;
    bar.classList.remove("hide", "dim");
    window.clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(() => { if (!this.dragging) bar.classList.add("dim"); }, ReplayControls.IDLE_MS);
  }

  setSide(px: number): void {
    if (this.bar) this.bar.style.setProperty("--rp-side", px + "px");
  }

  private shiftSpeed(step: number): void {
    const speeds = ReplayControls.SPEEDS, index = speeds.indexOf(this.session.speed);
    this.session.speed = speeds[Math.max(0, Math.min(speeds.length - 1, (index < 0 ? 1 : index) + step))];
  }

  private build(): void {
    const bar = document.createElement("div");
    bar.id = "rpBar";
    bar.innerHTML =
      '<div class="rp-row">' +
      '<button type="button" data-rp="start" title="처음으로">⏮</button>' +
      '<button type="button" data-rp="back" title="5초 뒤로">−5</button>' +
      '<button type="button" data-rp="play" title="재생/일시정지">▶</button>' +
      '<button type="button" data-rp="ahead" title="5초 앞으로">+5</button>' +
      '<span class="rp-time"></span><span class="rp-grow"></span>' +
      ReplayControls.SPEEDS.map((speed) => '<button type="button" data-speed="' + speed + '">' + speed + "×</button>").join("") +
      "</div>" +
      '<div id="rpTrack"><div class="rp-rail"></div><div class="rp-fill"></div><div class="rp-dots"></div><div class="rp-knob"></div></div>';
    document.body.appendChild(bar);
    this.bar = bar;
    bar.addEventListener("pointerdown", () => this.wake());
    bar.addEventListener("pointermove", () => this.wake());
    bar.addEventListener("click", (event) => {
      const target = event.target as HTMLElement | null;
      const button = target && target.closest ? target.closest("button") : null;
      if (!button) return;
      const session = this.session, action = button.getAttribute("data-rp"), speed = button.getAttribute("data-speed");
      if (speed) session.speed = Number(speed);
      else if (action === "start") session.restart();
      else if (action === "back") session.jump(-ReplayControls.JUMP_MS);
      else if (action === "ahead") session.jump(ReplayControls.JUMP_MS);
      else if (action === "play") session.toggle();
      button.blur();
      this.paint();
    });
    this.bindTrack(bar.querySelector("#rpTrack") as HTMLElement);
    this.buildViews();
  }

  private buildViews(): void {
    const views = document.createElement("div");
    views.id = "rpViews";
    views.innerHTML = '<button type="button" data-view="' + ReplayViewPicker.FREE + '">자유 시점</button><button type="button" data-view="' + ReplayViewPicker.AUTO + '">자동 추적</button>';
    document.body.appendChild(views);
    this.views = views;
    views.addEventListener("click", (event) => {
      const target = event.target as HTMLElement | null;
      const button = target && target.closest ? target.closest("button") : null;
      if (!button) return;
      this.session.view.pick(button.getAttribute("data-view") || ReplayViewPicker.AUTO);
      button.blur();
      this.paint();
    });
  }

  private paintViews(): void {
    const views = this.views, panel = document.getElementById("specR");
    if (!views) return;
    const cards = panel && !panel.hidden ? panel.querySelectorAll(".spCard") : null;
    const last = cards && cards.length ? cards[cards.length - 1] as HTMLElement : null;
    views.style.visibility = last ? "visible" : "hidden";
    if (last) {
      const box = last.getBoundingClientRect();
      views.style.left = box.left + "px";
      views.style.top = (box.bottom + ReplayControls.VIEWS_GAP_PX) + "px";
      views.style.width = box.width + "px";
    }
    const mode = this.session.view.mode;
    views.querySelectorAll("[data-view]").forEach((button) => button.classList.toggle("on", button.getAttribute("data-view") === mode));
  }

  private bindTrack(track: HTMLElement): void {
    const at = (event: PointerEvent) => {
      const box = track.getBoundingClientRect();
      return Math.max(0, Math.min(1, (event.clientX - box.left) / Math.max(1, box.width))) * this.session.length();
    };
    track.addEventListener("pointerdown", (event) => {
      const target = event.target as HTMLElement | null;
      if (target && target.classList.contains("rp-dot") && target.hasAttribute("data-t")) {
        this.session.seek(Math.max(0, Number(target.getAttribute("data-t")) - ReplayControls.KILL_LEAD_MS));
        this.paint();
        return;
      }
      this.dragging = true;
      this.dragPos = at(event);
      try { track.setPointerCapture(event.pointerId); } catch (error) { this.dragging = true; }
      this.paint();
    });
    track.addEventListener("pointermove", (event) => {
      if (this.dragging) { this.dragPos = at(event); this.paint(); return; }
      this.showTip(event.target as HTMLElement | null, track);
    });
    const release = () => {
      if (!this.dragging) return;
      this.dragging = false;
      this.session.seek(this.dragPos);
      this.paint();
    };
    track.addEventListener("pointerup", release);
    track.addEventListener("pointercancel", release);
    track.addEventListener("pointerleave", () => this.hideTip());
  }

  private showTip(target: HTMLElement | null, track: HTMLElement): void {
    if (!target || !target.hasAttribute("data-tip")) { this.hideTip(); return; }
    let tip = document.getElementById("rpTip");
    if (!tip) { tip = document.createElement("div"); tip.id = "rpTip"; track.appendChild(tip); }
    tip.textContent = target.getAttribute("data-tip") || "";
    tip.style.left = target.style.left;
  }

  private hideTip(): void {
    const tip = document.getElementById("rpTip");
    if (tip) tip.remove();
  }

  private paintDots(): void {
    const bar = this.bar;
    if (!bar) return;
    const holder = bar.querySelector(".rp-dots") as HTMLElement, session = this.session, length = session.length() || 1;
    const names = new Map<string, string>();
    session.view.ordered().forEach((fighter) => names.set(fighter.id, fighter.name));
    const picked = session.view.followed();
    holder.innerHTML = session.kills().map((mark) => {
      const kind = picked && mark.killer === picked ? " kill" : picked && mark.victim === picked ? " death" : "";
      const text = (names.get(mark.killer) || "?") + " → " + (names.get(mark.victim) || "?") + " · " + ReplayClockText.of(mark.t);
      return '<span class="rp-dot' + kind + '" data-t="' + mark.t + '" data-tip="' + AccountHtml.esc(text) + '" style="left:' + Math.min(100, mark.t / length * 100) + '%"></span>';
    }).join("");
  }

  private paintPick(): void {
    const picked = this.session.view.followed(), ordered = this.session.view.ordered();
    const fighter = ordered.filter((f) => f.id === picked)[0];
    const left = document.getElementById("specL"), right = document.getElementById("specR");
    [left, right].forEach((panel) => { if (panel) panel.removeAttribute("data-rp-pick"); });
    if (!fighter) return;
    const index = ordered.filter((f) => f.team === fighter.team).indexOf(fighter) + 1;
    const panel = fighter.team === "blue" ? left : right;
    if (panel) panel.setAttribute("data-rp-pick", String(index));
    if (this.lastPicked !== picked) { this.lastPicked = picked; this.paintDots(); }
  }

  private lastPicked = "";

  static ensureStyle(): void {
    if (document.getElementById(ReplayControls.STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = ReplayControls.STYLE_ID;
    style.textContent = ReplayControls.STYLE;
    document.head.appendChild(style);
  }
}

class ReplayNotice {
  static show(text: string, closable: boolean): void {
    ReplayControls.ensureStyle();
    let note = document.getElementById("rpNote");
    if (!note) { note = document.createElement("div"); note.id = "rpNote"; document.body.appendChild(note); }
    note.innerHTML = AccountHtml.esc(text) + (closable ? '<br><button type="button" class="st-btn">확인</button>' : "");
    const button = note.querySelector("button");
    if (button) button.onclick = () => ReplayNotice.hide();
  }

  static hide(): void {
    const note = document.getElementById("rpNote");
    if (note) note.remove();
  }
}

class ReplaySession {
  static readonly CODE = "replay";
  static readonly TAIL_MS = 8000;
  static readonly STEP_MAX_MS = 100;

  speed = 1;
  readonly view: ReplayViewPicker;
  private file: ReplayFile | null = null;
  private marks: ReplayKillMark[] = [];
  private hits: ReplayHitRecord | null = null;
  private pos = 0;
  private cursor = 0;
  private paused = false;
  private db: LanDatabase | null = null;
  private readonly controls: ReplayControls;

  constructor(private readonly port: ReplayHostPort, private readonly onClose: () => void) {
    this.view = new ReplayViewPicker(port);
    this.controls = new ReplayControls(this);
  }

  active(): boolean {
    return !!this.file;
  }

  length(): number {
    return this.file ? this.file.d : 0;
  }

  position(): number {
    return this.pos;
  }

  playing(): boolean {
    return !!this.file && !this.paused && this.pos < this.length() + ReplaySession.TAIL_MS;
  }

  kills(): ReplayKillMark[] {
    return this.marks;
  }

  victimInsteadOf(touchedId: string, flight: ReplayFlight): string {
    return this.hits ? this.hits.victimInsteadOf(touchedId, flight, this.pos) : "";
  }

  felledBy(fallenId: string, flight: ReplayFlight): boolean {
    return !!this.hits && this.hits.felledBy(fallenId, flight, this.pos);
  }

  get controlsView(): ReplayControls {
    return this.controls;
  }

  begin(file: ReplayFile, followUid: string): void {
    this.file = file;
    this.marks = ReplayTimeline.marks(file);
    this.hits = new ReplayHitRecord(file, (packed) => this.port.bodyFacts(packed));
    this.speed = 1;
    this.paused = false;
    this.view.pick(ReplayViewPicker.AUTO);
    this.seek(0);
    this.controls.show();
    if (followUid) {
      const mine = this.view.ordered().filter((fighter) => fighter.uid === followUid)[0];
      if (mine) this.view.pick(mine.id);
    }
    this.controls.refreshDots();
    this.controls.paint();
  }

  step(frameMs: number): number {
    if (!this.file || !this.db) return 1;
    if (this.paused) { this.controls.paint(); return 0; }
    const end = this.length() + ReplaySession.TAIL_MS;
    this.pos = Math.min(end, this.pos + Math.min(Math.max(0, frameMs), ReplaySession.STEP_MAX_MS) * this.speed);
    this.feed();
    if (this.pos >= end) this.paused = true;
    this.controls.paint();
    return this.speed;
  }

  seek(position: number): void {
    const file = this.file;
    if (!file) return;
    this.pos = Math.max(0, Math.min(this.length() + ReplaySession.TAIL_MS, position));
    const folded = new ReplayFolder(file).at(this.pos), port = this.port, root = port.roomPath(ReplaySession.CODE);
    port.setClock(() => file.b + this.pos);
    const db = new LanDatabase();
    db.ref(root).on("child_removed", () => undefined);
    this.db = db;
    port.useDatabase(db);
    port.enterSpectator(ReplaySession.CODE);
    db.receive({ t: "db", op: "snapshot", path: root, value: folded.base });
    port.beginGame();
    if (folded.lists.length) db.receive({ t: "db", op: "data", writes: folded.lists.map((write) => [root + "/" + write[0], write[1]] as LanWrite) });
    this.cursor = folded.next;
    if (this.pos >= this.length() + ReplaySession.TAIL_MS) this.paused = true;
  }

  jump(delta: number): void {
    this.seek(this.pos + delta);
  }

  restart(): void {
    this.paused = false;
    this.seek(0);
  }

  toggle(): void {
    if (!this.file) return;
    if (this.paused && this.pos >= this.length() + ReplaySession.TAIL_MS) { this.restart(); return; }
    this.paused = !this.paused;
  }

  cameraFrame(): ReplayCameraFrame | null {
    return this.file ? this.view.frame() : null;
  }

  close(): void {
    if (!this.file) return;
    this.file = null;
    this.db = null;
    this.controls.hide();
    this.port.leave();
    this.port.useDatabase(null);
    this.port.setClock(null);
    this.onClose();
  }

  private feed(): void {
    const file = this.file, db = this.db;
    if (!file || !db) return;
    const root = this.port.roomPath(ReplaySession.CODE), writes: LanWrite[] = [];
    while (this.cursor < file.ev.length && file.ev[this.cursor][0] <= this.pos) {
      const event = file.ev[this.cursor++];
      writes.push([root + "/" + event[1], event[2]]);
    }
    if (writes.length) db.receive({ t: "db", op: "data", writes });
  }
}

class ArenaReplayCenter {
  static readonly LOAD_TEXT = "다시보기를 불러오는 중…";
  static readonly MISSING_TEXT = "이 경기는 다시보기 파일이 없어요.";
  static readonly NEWER_TEXT = "새 버전에서 만든 다시보기예요. 화면을 새로 고친 뒤 다시 열어 주세요.";
  static readonly BROKEN_TEXT = "다시보기 파일이 손상되어 열 수 없어요.";
  static readonly FAILED_TEXT = "다시보기를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.";
  static readonly LOGIN_TEXT = "다시보기는 학교 계정으로 로그인해야 볼 수 있어요.";
  static readonly BUSY_TEXT = "방에서 나온 뒤에 다시보기를 열어 주세요.";
  static readonly URL_KEY = /[?&]replay=([^&#]+)/;
  static readonly USER_EVENT = "portal-user-changed";

  readonly recorder: ReplayRecorder;
  readonly session: ReplaySession;
  private opening = 0;
  private afterClose: (() => void) | null = null;

  constructor(private readonly port: ReplayHostPort, private readonly markSaved: (key: string) => Promise<void>) {
    this.recorder = new ReplayRecorder({
      canRecord: (mode) => mode === "cup" && !!window.PORTAL_USER && !port.silent(),
      real: () => port.liveReal(),
      build: () => port.build(),
      patch: () => port.patch(),
      matchKey: () => port.matchKey(),
      finished: (file, facts) => { this.uploadIfMine(file, facts); }
    });
    this.session = new ReplaySession(port, () => this.closed());
  }

  active(): boolean {
    return this.session.active();
  }

  step(frameMs: number): number {
    if (!this.active()) return 1;
    const pace = this.session.step(frameMs);
    this.session.controlsView.setSide(this.port.sidePanelWidth());
    this.paintEndButtons();
    return pace;
  }

  cameraFrame(): ReplayCameraFrame | null {
    return this.session.cameraFrame();
  }

  victimInsteadOf(touchedId: string, flight: ReplayFlight): string {
    return this.active() ? this.session.victimInsteadOf(touchedId, flight) : "";
  }

  felledBy(fallenId: string, flight: ReplayFlight): boolean {
    return this.active() && this.session.felledBy(fallenId, flight);
  }

  watchRoom(ref: FirebaseRef, subscribe: ReplaySubscribe): void {
    if (this.active()) return;
    this.recorder.watch(ref, subscribe);
  }

  bind(): void {
    document.addEventListener("keydown", (event) => {
      if (!this.active()) return;
      if (this.session.controlsView.onKey(event)) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
    document.addEventListener("click", (event) => {
      if (!this.active()) return;
      const target = event.target as HTMLElement | null;
      const button = target && target.closest ? target.closest("#btnAgain, #btnLeaveEnd, #btnLeaveGame") : null;
      if (button) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (button.id === "btnAgain") this.session.restart();
        else this.session.close();
        return;
      }
      if (target && target.closest && target.closest(".spCard")) this.session.controlsView.onCardClick(event);
    }, true);
    const stage = this.port.stage();
    if (stage) {
      this.session.view.free.bind(stage);
      stage.addEventListener("pointerdown", (event) => { if (this.active() && event.pointerType === "touch") this.session.controlsView.onStageTouch(); });
      stage.addEventListener("pointermove", (event) => { if (this.active() && event.pointerType !== "touch") this.session.controlsView.wake(); });
    }
  }

  paintEndButtons(): void {
    if (!this.active()) return;
    const again = document.getElementById("btnAgain");
    if (again && again.textContent !== "다시 보기") again.textContent = "다시 보기";
    ["btnLeaveEnd", "btnLeaveGame"].forEach((id) => {
      const leave = document.getElementById(id) as HTMLButtonElement | null;
      if (!leave) return;
      if (leave.textContent !== "닫기") leave.textContent = "닫기";
      if (leave.disabled) leave.disabled = false;
    });
  }

  tagText(file: ReplayFile): string {
    return "다시보기 · 패치 " + file.patch + " · " + ReplayClockText.dateOf(file.at);
  }

  async open(key: string, followUid: string, afterClose?: () => void): Promise<void> {
    if (this.active()) return;
    this.afterClose = afterClose || null;
    if (this.port.inRoom()) { ReplayNotice.show(ArenaReplayCenter.BUSY_TEXT, true); return; }
    const store = ReplayStore.current();
    if (!store) { ReplayNotice.show(ArenaReplayCenter.LOGIN_TEXT, true); return; }
    const opening = ++this.opening;
    ReplayNotice.show(ArenaReplayCenter.LOAD_TEXT, false);
    let decoded: ReplayDecoded;
    try {
      const blob = await store.download(key);
      decoded = blob ? await ReplayFormat.decode(blob) : { kind: "empty" };
    } catch (error) {
      console.warn("replay download", error);
      if (opening === this.opening) ReplayNotice.show(ArenaReplayCenter.FAILED_TEXT, true);
      return;
    }
    if (opening !== this.opening) return;
    if (decoded.kind !== "ok") {
      ReplayNotice.show(decoded.kind === "newer" ? ArenaReplayCenter.NEWER_TEXT : decoded.kind === "broken" ? ArenaReplayCenter.BROKEN_TEXT : ArenaReplayCenter.MISSING_TEXT, true);
      return;
    }
    ReplayNotice.hide();
    try {
      this.play(decoded.file, followUid);
    } catch (error) {
      console.warn("replay play", error);
      this.session.close();
      ReplayNotice.show(ArenaReplayCenter.BROKEN_TEXT, true);
    }
  }

  play(file: ReplayFile, followUid: string): void {
    this.session.begin(file, followUid);
    const tag = document.getElementById("hudRoomCode");
    if (tag) tag.textContent = this.tagText(file);
    this.paintEndButtons();
  }

  private closed(): void {
    const after = this.afterClose;
    this.afterClose = null;
    if (after) after();
  }

  private openShared(key: string): void {
    void new SharedReplayVisit(key, (file, afterClose) => {
      this.afterClose = afterClose;
      try {
        this.play(file, "");
      } catch (error) {
        console.warn("replay play", error);
        this.session.close();
      }
    }).start();
  }

  openFromAddress(): void {
    const shared = SharedReplayAddress.keyIn(location.search);
    if (shared) { this.openShared(shared); return; }
    const found = ArenaReplayCenter.URL_KEY.exec(location.search);
    if (!found) return;
    const key = decodeURIComponent(found[1]);
    if (window.PORTAL_USER) { this.open(key, ""); return; }
    const once = () => {
      if (!window.PORTAL_USER) return;
      document.removeEventListener(ArenaReplayCenter.USER_EVENT, once);
      this.open(key, "");
    };
    document.addEventListener(ArenaReplayCenter.USER_EVENT, once);
  }

  private uploadIfMine(file: ReplayFile, facts: ReplayRoomFacts): void {
    if (!ReplayUploaderChoice.decided(facts.winner)) return;
    if (!ReplayKeepRule.keeps(ReplayAudience.humanCount(file))) return;
    if (ReplayUploaderChoice.pick(facts.players, facts.host) !== this.port.myId()) return;
    if (!file.ev.length || !file.key) return;
    const store = ReplayStore.current();
    if (!store) return;
    new ReplayUploadJob(store, this.markSaved).run(file.key, file).catch(() => false);
  }
}
