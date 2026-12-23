import { LanJsonValue } from "./shared-tree";

export type LanPhase = "list" | "lobby" | "wait" | "ready" | "match" | "ban" | "soon" | "play" | "result" | "etc";

/* 학생이 지금 하는 일. room 은 같은 방 학생을 묶는 열쇠(방 경로), heldMs 는 퍼즈로 멈춘 시간일 때만 값이 있다 */
export interface LanActivity {
  game: string;
  phase: LanPhase;
  code: string;
  room: string;
  since: number;
  heldMs: number | null;
}

export interface LanActivitySource {
  connection: string;
  page: string;
  place: string;
  paths: string[];
}

export interface LanActivityWorld {
  read(path: string): LanJsonValue;
  serverOffset: number;
}

/* 게임 이름표. 게임마다 lan-routes.json 에 적힌 title 로 채워져 새 게임은 이 코드를 고치지 않아도 된다 */
export class LanGameCatalog {
  private readonly byRoot = new Map<string, string>();
  private readonly byNumber = new Map<string, string>();

  add(folder: string, title: string, roots: string[]): void {
    this.byNumber.set(folder.split(".")[0], title);
    roots.filter((root) => /\/(rooms|parties)$/.test(root)).forEach((root) => this.byRoot.set(root.split("/")[0], title));
  }

  has(root: string): boolean {
    return this.byRoot.has(root);
  }

  ofRoot(root: string): string {
    return this.byRoot.get(root) || root;
  }

  ofPage(page: string): string {
    return this.byNumber.get(page.split(".")[0]) || "";
  }
}

/* 상태가 바뀐 시각을 서버가 직접 잰다. 게임마다 남기는 시각이 달라도 같은 방식으로 셀 수 있다 */
class LanPhaseTimer {
  private seen = new Map<string, { phase: string; since: number }>();
  private next = new Map<string, { phase: string; since: number }>();

  since(key: string, phase: string, now: number): number {
    const before = this.next.get(key) || this.seen.get(key);
    const entry = before && before.phase === phase ? before : { phase, since: now };
    this.next.set(key, entry);
    return entry.since;
  }

  endRound(): void {
    this.seen = this.next;
    this.next = new Map();
  }
}

export class LanActivityReader {
  private static readonly ROOM_PHASES: Record<string, LanPhase> = {
    lobby: "wait",
    draft: "ban",
    countdown: "soon",
    playing: "play",
    play: "play",
    ended: "result",
    roundEnd: "result",
    final: "result"
  };
  private static readonly PLACE_PHASES: Record<string, LanPhase> = { 목록: "list", 로비: "lobby", 대기방: "wait", 게임중: "play" };

  private readonly timer = new LanPhaseTimer();

  constructor(private readonly world: LanActivityWorld, private readonly catalog: LanGameCatalog) {}

  readAll(sources: LanActivitySource[], now = Date.now()): Map<string, LanActivity> {
    const found = new Map(sources.map((source) => [source.connection, this.read(source, now)]));
    this.timer.endRound();
    return found;
  }

  private read(source: LanActivitySource, now: number): LanActivity {
    /* 방에 들어가도 팀 대기실 구독은 남아 있으므로 방을 먼저 본다. 여러 방이면 나중에 연 것이 지금 방이다 */
    return this.group(source.paths, "rooms", (path, room) => this.room(path, room, now))
      || this.group(source.paths, "parties", (path, party) => this.party(path, party, now))
      || this.fromPlace(source, now);
  }

  private group(paths: string[], kind: string, make: (path: string, value: LanJsonValue) => LanActivity): LanActivity | null {
    for (const path of paths.slice().reverse()) {
      const parts = path.split("/");
      if (parts.length < 3 || parts[1] !== kind || !this.catalog.has(parts[0])) continue;
      const root = parts.slice(0, 3).join("/");
      const value = this.world.read(root);
      if (value !== null) return make(root, value);
    }
    return null;
  }

  private room(path: string, room: LanJsonValue, now: number): LanActivity {
    const [root, , code] = path.split("/");
    const status = this.child(room, "status");
    const phase = LanActivityReader.ROOM_PHASES[typeof status === "string" ? status : ""] || "wait";
    const activity = { game: this.catalog.ofRoot(root), code, room: path, heldMs: null };
    if (phase !== "play") return { ...activity, phase, since: this.timer.since(path, phase, now) };
    const startAt = this.number(room, "startAt") || this.number(this.child(room, "match"), "startAt") || this.number(this.child(room, "round"), "startAt");
    if (!startAt) return { ...activity, phase, since: this.timer.since(path, phase, now) };
    const serverNow = now + this.world.serverOffset;
    if (serverNow < startAt) return { ...activity, phase: "soon", since: this.timer.since(path, "soon", now) };
    this.timer.since(path, phase, now);
    const paused = this.number(room, "pausedMs");
    const resumeAt = this.number(room, "resumeAt");
    const frozenAt = this.number(room, "pauseAt") || (serverNow < resumeAt ? resumeAt : 0);
    return { ...activity, phase, since: startAt + paused - this.world.serverOffset, heldMs: frozenAt ? Math.max(0, frozenAt - paused - startAt) : null };
  }

  private party(path: string, party: LanJsonValue, now: number): LanActivity {
    const [root, , code] = path.split("/");
    const searchAt = this.number(this.child(party, "search"), "since");
    const phase = searchAt ? "match" : "ready";
    const observed = this.timer.since(path, phase, now);
    return { game: this.catalog.ofRoot(root), phase, code, room: path, since: searchAt ? searchAt - this.world.serverOffset : observed, heldMs: null };
  }

  /* 방 자료를 못 찾을 때(로비·목록·다시 연결하는 순간)는 태블릿이 알려 준 위치를 쓴다 */
  private fromPlace(source: LanActivitySource, now: number): LanActivity {
    const phase = LanActivityReader.PLACE_PHASES[source.place.replace(/\(.*/, "")] || "etc";
    const code = /\(코드 (\w+)\)/.exec(source.place)?.[1] || "";
    return { game: this.catalog.ofPage(source.page), phase, code, room: "", since: this.timer.since("at:" + source.connection, phase + source.page, now), heldMs: null };
  }

  private child(value: LanJsonValue, key: string): LanJsonValue {
    return value !== null && typeof value === "object" ? value[key] ?? null : null;
  }

  private number(value: LanJsonValue, key: string): number {
    const found = this.child(value, key);
    return typeof found === "number" && Number.isFinite(found) ? found : 0;
  }
}
