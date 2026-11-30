type LanListener = (snapshot: FirebaseSnapshot) => void;

interface LanDbMessage {
  t: "db";
  op: string;
  id?: number;
  path?: string;
  writes?: LanWrite[];
  value?: LanJson;
  expect?: LanJson;
  ok?: boolean;
  keys?: string[];
  sent?: number;
  now?: number;
  error?: string;
}

interface LanDbTransport {
  send(message: object): void;
}

class LanSnapshot implements FirebaseSnapshot {
  readonly key: string;

  constructor(readonly ref: LanRef, private readonly node: LanJson) {
    this.key = ref.key;
  }

  val<T = unknown>(): T | null {
    return LanTree.plain(this.node) as T | null;
  }

  exists(): boolean {
    return this.node !== null;
  }
}

class LanListenerGroup {
  private static readonly CHILD_EVENTS = ["child_removed", "child_added", "child_changed"];

  private entries: Array<{ event: string; listener: LanListener; fresh: boolean }> = [];
  private last: LanJson | undefined = undefined;

  constructor(readonly path: string, private readonly refOf: (path: string) => LanRef) {}

  add(event: string, listener: LanListener): void {
    this.entries.push({ event, listener, fresh: true });
  }

  remove(event: string, listener?: LanListener): void {
    this.entries = this.entries.filter((entry) => entry.event !== event || (!!listener && entry.listener !== listener));
  }

  empty(): boolean {
    return !this.entries.length;
  }

  collect(now: LanJson, queue: Array<() => void>): void {
    const before = this.last;
    this.last = now;
    const changed = before !== undefined && !LanTree.equal(before, now);
    const fresh = this.entries.filter((entry) => entry.fresh);
    const seen = this.entries.filter((entry) => !entry.fresh);
    fresh.forEach((entry) => (entry.fresh = false));
    if (changed) this.differences(before as LanJson, now, seen, queue);
    this.initial(now, fresh, queue);
  }

  private initial(now: LanJson, entries: LanListenerGroup["entries"], queue: Array<() => void>): void {
    entries.forEach((entry) => {
      if (entry.event === "value") this.push(queue, entry, "", now);
      if (entry.event === "child_added") LanTree.keys(now).forEach((key) => this.push(queue, entry, key, LanTree.child(now, key)));
    });
  }

  private differences(before: LanJson, now: LanJson, entries: LanListenerGroup["entries"], queue: Array<() => void>): void {
    const oldKeys = LanTree.keys(before);
    const newKeys = LanTree.keys(now);
    const picked: Record<string, Array<[string, LanJson]>> = {
      child_removed: oldKeys.filter((key) => LanTree.child(now, key) === null).map((key) => [key, LanTree.child(before, key)]),
      child_added: newKeys.filter((key) => LanTree.child(before, key) === null).map((key) => [key, LanTree.child(now, key)]),
      child_changed: newKeys
        .filter((key) => LanTree.child(before, key) !== null && !LanTree.equal(LanTree.child(before, key), LanTree.child(now, key)))
        .map((key) => [key, LanTree.child(now, key)])
    };
    LanListenerGroup.CHILD_EVENTS.forEach((event) => {
      picked[event].forEach(([key, value]) => entries.filter((entry) => entry.event === event).forEach((entry) => this.push(queue, entry, key, value)));
    });
    entries.filter((entry) => entry.event === "value").forEach((entry) => this.push(queue, entry, "", now));
  }

  private push(queue: Array<() => void>, entry: LanListenerGroup["entries"][number], key: string, value: LanJson): void {
    queue.push(() => {
      if (this.entries.indexOf(entry) >= 0) entry.listener(new LanSnapshot(this.refOf(key ? LanPath.join(this.path, key) : this.path), value));
    });
  }
}

class LanEventHub {
  private readonly groups = new Map<string, LanListenerGroup>();
  private readonly queue: Array<() => void> = [];
  private draining = false;

  constructor(private readonly refOf: (path: string) => LanRef) {}

  group(path: string): LanListenerGroup {
    let found = this.groups.get(path);
    if (!found) this.groups.set(path, (found = new LanListenerGroup(path, this.refOf)));
    return found;
  }

  has(path: string): boolean {
    return this.groups.has(path);
  }

  paths(): string[] {
    return Array.from(this.groups.keys());
  }

  remove(path: string, event: string, listener?: LanListener): boolean {
    const found = this.groups.get(path);
    if (!found) return false;
    found.remove(event, listener);
    if (!found.empty()) return false;
    this.groups.delete(path);
    return true;
  }

  dispatch(read: (path: string) => LanJson | undefined): void {
    Array.from(this.groups.values())
      .sort((a, b) => LanPath.split(b.path).length - LanPath.split(a.path).length)
      .forEach((group) => {
        const value = read(group.path);
        if (value !== undefined) group.collect(value, this.queue);
      });
    this.drain();
  }

  private drain(): void {
    if (this.draining) return;
    this.draining = true;
    while (this.queue.length) {
      const next = this.queue.shift() as () => void;
      try {
        next();
      } catch (error) {
        setTimeout(() => {
          throw error;
        }, 0);
      }
    }
    this.draining = false;
  }
}

class LanPushId {
  private static readonly CHARS = "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz";
  private lastTime = 0;
  private tail: number[] = [];

  next(now: number): string {
    const repeated = now === this.lastTime;
    this.lastTime = now;
    let time = now;
    let head = "";
    for (let i = 0; i < 8; i++) {
      head = LanPushId.CHARS.charAt(time % 64) + head;
      time = Math.floor(time / 64);
    }
    if (!repeated) this.tail = Array.from({ length: 12 }, () => Math.floor(Math.random() * 64));
    else this.increment();
    return head + this.tail.map((index) => LanPushId.CHARS.charAt(index)).join("");
  }

  private increment(): void {
    let i = this.tail.length - 1;
    while (i >= 0 && this.tail[i] === 63) this.tail[i--] = 0;
    if (i >= 0) this.tail[i]++;
  }
}

class LanRef implements FirebaseRef {
  readonly key: string;

  constructor(private readonly database: LanDatabase, readonly path: string) {
    this.key = LanPath.key(path);
  }

  child(path: string): LanRef {
    return new LanRef(this.database, LanPath.join(this.path, path));
  }

  get parent(): LanRef | null {
    return this.path ? new LanRef(this.database, LanPath.split(this.path).slice(0, -1).join("/")) : null;
  }

  set(value: unknown): Promise<void> {
    return this.database.write([[this.path, value]]);
  }

  update(values: Record<string, unknown>): Promise<void> {
    return this.database.write(Object.keys(values).map((key) => [LanPath.join(this.path, key), values[key]] as [string, unknown]));
  }

  remove(): Promise<void> {
    return this.set(null);
  }

  push(value?: unknown): Promise<unknown> & LanRef {
    const made = this.child(this.database.newKey());
    const done = value === undefined ? Promise.resolve() : made.set(value);
    const settled = done.then(() => new LanRef(this.database, made.path));
    settled.catch(() => undefined);
    return Object.assign(new LanRef(this.database, made.path), {
      then: settled.then.bind(settled),
      catch: settled.catch.bind(settled),
      finally: settled.finally.bind(settled),
      [Symbol.toStringTag]: "LanRef"
    }) as unknown as Promise<unknown> & LanRef;
  }

  once(_event: "value"): Promise<FirebaseSnapshot> {
    return this.database.read(this.path).then((value) => new LanSnapshot(this, value));
  }

  on(event: FirebaseEvent, listener: LanListener): LanListener {
    this.database.listen(this.path, event, listener);
    return listener;
  }

  off(event: FirebaseEvent, listener?: LanListener): void {
    this.database.unlisten(this.path, event, listener);
  }

  transaction(update: (current: unknown) => unknown): Promise<FirebaseTransactionResult> {
    return this.database.transact(this.path, update).then(({ committed, value }) => ({ committed, snapshot: new LanSnapshot(this, value) }));
  }

  onDisconnect(): FirebaseDisconnectHandle {
    return {
      remove: () => this.database.armDisconnect(this.path),
      cancel: () => this.database.cancelDisconnect(this.path)
    };
  }
}

class LanDatabase implements FirebaseDatabase {
  private static readonly HEARTBEAT_MS = 5000;
  private static readonly TRANSACTION_TRIES = 100;

  private readonly confirmed = new LanTree();
  private view = new LanTree();
  private readonly info = new LanTree({ info: { connected: false, serverTimeOffset: 0 } });
  private pending: Array<{ id: number; writes: LanWrite[]; raw: Array<[string, unknown]> }> = [];
  private readonly requests = new Map<number, { message: LanDbMessage; resolve: (reply: LanDbMessage) => void }>();
  private readonly loaded = new Set<string>();
  private readonly events = new LanEventHub((path) => new LanRef(this, path));
  private readonly pushIds = new LanPushId();
  private readonly turns = new Map<string, Promise<unknown>>();
  private transport: LanDbTransport | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private sequence = 0;
  private offset = 0;

  ref(path: string): LanRef {
    return new LanRef(this, LanPath.clean(path));
  }

  attach(transport: LanDbTransport): void {
    this.detach();
    this.transport = transport;
    this.sendTime();
    this.heartbeat = setInterval(() => this.sendTime(), LanDatabase.HEARTBEAT_MS);
    this.events.paths().filter((path) => !this.isInfo(path)).forEach((path) => this.send({ t: "db", op: "sub", path }));
    this.pending.forEach((entry) => this.send({ t: "db", op: "write", id: entry.id, writes: entry.raw as LanWrite[] }));
    this.requests.forEach((request) => this.send(request.message));
    this.setInfo("connected", true);
  }

  detach(): void {
    if (!this.transport) return;
    this.transport = null;
    if (this.heartbeat !== null) clearInterval(this.heartbeat);
    this.heartbeat = null;
    this.loaded.clear();
    this.setInfo("connected", false);
  }

  receive(message: LanDbMessage): void {
    if (message.t !== "db") return;
    if (message.op === "data") this.confirmed.apply(message.writes || []);
    else if (message.op === "snapshot") this.takeSnapshot(message.path || "", message.value as LanJson);
    else if (message.op === "ack") this.acknowledge(message);
    else if (message.op === "denied") console.warn("교실 서버에서 읽을 수 없는 경로: " + message.path);
    else if (message.op === "result") {
      this.settle(message);
      return;
    } else if (message.op === "time") {
      this.offset = Math.round(Number(message.now) - (Number(message.sent) + Date.now()) / 2);
      this.setInfo("serverTimeOffset", this.offset);
      return;
    }
    this.refresh();
  }

  serverNow(): number {
    return Date.now() + this.offset;
  }

  newKey(): string {
    return this.pushIds.next(this.serverNow());
  }

  write(raw: Array<[string, unknown]>): Promise<void> {
    const now = this.serverNow();
    const writes = raw.map(([path, value]) => [path, LanTree.normalize(value, now)] as LanWrite);
    const sent = raw.map(([path, value], index) => [path, LanTree.hasServerValue(value) ? value : writes[index][1]] as [string, unknown]);
    const id = ++this.sequence;
    this.pending.push({ id, writes, raw: sent });
    const done = new Promise<void>((resolve, reject) =>
      this.requests.set(id, { message: { t: "db", op: "noop" }, resolve: (reply) => (reply.error ? reject(new Error(reply.error)) : resolve()) })
    );
    done.catch(() => undefined);
    this.send({ t: "db", op: "write", id, writes: sent as LanWrite[] });
    this.refresh();
    return done;
  }

  read(path: string): Promise<LanJson> {
    const known = this.valueAt(path);
    if (known !== undefined) return Promise.resolve(known);
    return this.request({ t: "db", op: "get", path }).then((reply) => reply.value as LanJson);
  }

  childKeys(path: string): Promise<string[]> {
    return this.request({ t: "db", op: "keys", path: LanPath.clean(path) }).then((reply) => reply.keys || []);
  }

  listen(path: string, event: string, listener: LanListener): void {
    const first = !this.events.has(path);
    this.events.group(path).add(event, listener);
    if (first && !this.isInfo(path)) this.send({ t: "db", op: "sub", path });
    this.refresh();
  }

  unlisten(path: string, event: string, listener?: LanListener): void {
    if (!this.events.remove(path, event, listener) || this.isInfo(path)) return;
    this.loaded.delete(path);
    this.send({ t: "db", op: "unsub", path });
  }

  transact(path: string, update: (current: unknown) => unknown): Promise<{ committed: boolean; value: LanJson }> {
    const previous = this.turns.get(path) || Promise.resolve();
    const mine = previous.catch(() => undefined).then(() => this.compareAndRetry(path, update));
    this.turns.set(path, mine);
    return mine;
  }

  private async compareAndRetry(path: string, update: (current: unknown) => unknown): Promise<{ committed: boolean; value: LanJson }> {
    let current = await this.read(path);
    for (let attempt = 0; attempt < LanDatabase.TRANSACTION_TRIES; attempt++) {
      const result = update(LanTree.plain(current));
      if (result === undefined) return { committed: false, value: current };
      const value = LanTree.normalize(result, this.serverNow());
      const reply = await this.request({ t: "db", op: "cas", path, expect: current, value });
      if (reply.ok) return { committed: true, value: reply.value as LanJson };
      current = reply.value as LanJson;
    }
    throw new Error("transaction: 다시 시도 횟수 초과");
  }

  armDisconnect(path: string): Promise<void> {
    return this.request({ t: "db", op: "onDisconnect", path }).then(() => undefined);
  }

  cancelDisconnect(path: string): Promise<void> {
    return this.request({ t: "db", op: "cancelDisconnect", path }).then(() => undefined);
  }

  private request(message: LanDbMessage): Promise<LanDbMessage> {
    const id = ++this.sequence;
    const full: LanDbMessage = { ...message, id };
    return new Promise((resolve, reject) => {
      this.requests.set(id, { message: full, resolve: (reply) => (reply.error ? reject(new Error(reply.error)) : resolve(reply)) });
      this.send(full);
    });
  }

  private settle(reply: LanDbMessage): void {
    const request = this.requests.get(Number(reply.id));
    if (!request) return;
    this.requests.delete(Number(reply.id));
    request.resolve(reply);
  }

  private acknowledge(message: LanDbMessage): void {
    const entry = this.pending.find((item) => item.id === message.id);
    if (!entry) return;
    this.pending = this.pending.filter((item) => item !== entry);
    if (!message.error) this.confirmed.apply(message.writes || entry.writes);
    this.refresh();
    this.settle(message);
  }

  private takeSnapshot(path: string, value: LanJson): void {
    if (!this.events.has(path)) return;
    this.confirmed.set(path, value);
    this.loaded.add(path);
  }

  private refresh(): void {
    const view = this.confirmed.copy();
    this.pending.forEach((entry) => view.apply(entry.writes));
    this.view = view;
    this.events.dispatch((path) => this.valueAt(path));
  }

  private valueAt(path: string): LanJson | undefined {
    if (this.isInfo(path)) return this.info.get(path.slice(1));
    for (const covered of Array.from(this.loaded)) {
      if (LanPath.covers(covered, path)) return this.view.get(path);
    }
    return undefined;
  }

  private setInfo(name: string, value: boolean | number): void {
    this.info.set("info/" + name, value);
    this.refresh();
  }

  private isInfo(path: string): boolean {
    return path === ".info" || path.startsWith(".info/");
  }

  private sendTime(): void {
    this.send({ t: "db", op: "time", sent: Date.now() });
  }

  private send(message: LanDbMessage): void {
    if (this.transport && message.op !== "noop") this.transport.send(message);
  }
}

class LanMixedRef implements FirebaseRef {
  constructor(private readonly router: LanSplitDatabase, private readonly path: string) {}

  child(path: string): FirebaseRef {
    return this.router.ref(LanPath.join(this.path, path));
  }

  update(values: Record<string, unknown>): Promise<void> {
    const local: Record<string, unknown> = {};
    const remote: Record<string, unknown> = {};
    Object.keys(values).forEach((key) => {
      const full = LanPath.join(this.path, key);
      if (this.router.isLocal(full)) local[full] = values[key];
      else if (this.router.holdsLocal(full)) throw new Error("교실 서버 경로를 통째로 덮을 수 없습니다: " + full);
      else remote[full] = values[key];
    });
    const jobs: Promise<void>[] = [];
    if (Object.keys(local).length) jobs.push(this.router.local.ref("/").update(local));
    if (Object.keys(remote).length) jobs.push(this.router.remote.ref("/").update(remote));
    return Promise.all(jobs).then(() => undefined);
  }

  set(value: unknown): Promise<void> {
    return this.plain().set(value);
  }

  remove(): Promise<void> {
    return this.plain().remove();
  }

  push(value: unknown): Promise<unknown> {
    return this.plain().push(value);
  }

  once(event: "value"): Promise<FirebaseSnapshot> {
    return this.plain().once(event);
  }

  on(event: FirebaseEvent, listener: LanListener): LanListener {
    return this.plain().on(event, listener);
  }

  off(event: FirebaseEvent, listener: LanListener): void {
    this.plain().off(event, listener);
  }

  transaction(update: (current: unknown) => unknown): Promise<FirebaseTransactionResult> {
    return this.plain().transaction(update);
  }

  onDisconnect(): FirebaseDisconnectHandle {
    return this.plain().onDisconnect();
  }

  private plain(): FirebaseRef {
    throw new Error("교실 서버 경로와 Firebase 경로가 섞인 곳은 update 만 쓸 수 있습니다: " + (this.path || "/"));
  }
}

class LanSplitDatabase implements FirebaseDatabase {
  private readonly roots: string[];

  constructor(readonly remote: FirebaseDatabase, readonly local: LanDatabase, localRoots: readonly string[]) {
    this.roots = localRoots.map((root) => LanPath.clean(root));
  }

  ref(path: string): FirebaseRef {
    const clean = LanPath.clean(path);
    if (clean === ".info" || clean.startsWith(".info/") || this.isLocal(clean)) return this.local.ref(clean);
    if (this.holdsLocal(clean)) return new LanMixedRef(this, clean);
    return this.remote.ref(path);
  }

  isLocal(path: string): boolean {
    return this.roots.some((root) => LanPath.covers(root, path));
  }

  holdsLocal(path: string): boolean {
    return this.roots.some((root) => LanPath.covers(path, root));
  }
}
