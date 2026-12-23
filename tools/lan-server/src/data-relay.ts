import { LanGuard, LanOpenGuard } from "./access";
import { LanClock } from "./clock";
import { LanJsonValue, LanSharedTree, LanTreeStore } from "./shared-tree";

export interface LanRelayMessage {
  t: "db";
  op: string;
  id?: number;
  path?: string;
  writes?: Array<[string, unknown]>;
  value?: unknown;
  expect?: unknown;
  sent?: number;
}

type LanResolvedWrite = [string, LanJsonValue];

export class LanRelaySession {
  private readonly subscriptions = new Set<string>();
  private disconnects = new Set<string>();
  private open = true;

  constructor(private readonly relay: LanDataRelay, private readonly deliver: (message: object) => void, readonly guard: LanGuard) {}

  receive(message: LanRelayMessage): void {
    if (!this.open || message.t !== "db") return;
    const path = this.relay.shared.path.clean(String(message.path || ""));
    if (message.op === "write") this.relay.write(this, Number(message.id), message.writes || []);
    else if (message.op !== "time" && message.op !== "unsub" && !this.guard.allows(path)) {
      if (message.op === "sub") this.send({ t: "db", op: "denied", path });
      else this.reply(message.id, { error: "허용되지 않은 경로: " + path });
    } else if (message.op === "sub") this.subscribe(path);
    else if (message.op === "unsub") this.subscriptions.delete(path);
    else if (message.op === "get") this.reply(message.id, { value: this.relay.tree.get(path) });
    else if (message.op === "keys") this.reply(message.id, { keys: this.relay.shared.tree.keys(this.relay.tree.get(path)) });
    else if (message.op === "cas") this.relay.compareAndSet(this, Number(message.id), path, message.expect, message.value);
    else if (message.op === "onDisconnect") {
      this.disconnects.add(path);
      this.reply(message.id, {});
    } else if (message.op === "cancelDisconnect") {
      this.disconnects.forEach((armed) => this.relay.shared.path.covers(path, armed) && this.disconnects.delete(armed));
      this.reply(message.id, {});
    } else if (message.op === "time") this.send({ t: "db", op: "time", sent: message.sent, now: this.relay.clock.now() });
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.relay.leave(this, Array.from(this.disconnects));
  }

  watching(): string[] {
    return Array.from(this.subscriptions);
  }

  forward(writes: LanResolvedWrite[]): void {
    const covers = this.relay.shared.path.covers;
    const paths = Array.from(this.subscriptions);
    const picked: LanResolvedWrite[] = [];
    writes.forEach(([path, value]) => {
      if (paths.some((subscribed) => covers(subscribed, path))) picked.push([path, value]);
      else paths.filter((subscribed) => covers(path, subscribed)).forEach((subscribed) => picked.push([subscribed, this.relay.tree.get(subscribed)]));
    });
    if (picked.length) this.send({ t: "db", op: "data", writes: picked });
  }

  reply(id: number | undefined, body: object): void {
    this.send({ t: "db", op: "result", id, ...body });
  }

  send(message: object): void {
    if (this.open) this.deliver(message);
  }

  private subscribe(path: string): void {
    this.subscriptions.add(path);
    this.send({ t: "db", op: "snapshot", path, value: this.relay.tree.get(path) });
  }
}

export class LanDataRelay {
  tree: LanTreeStore;
  private readonly sessions = new Set<LanRelaySession>();

  constructor(readonly shared: LanSharedTree, readonly clock: LanClock) {
    this.tree = shared.create();
  }

  join(deliver: (message: object) => void, guard: LanGuard = new LanOpenGuard()): LanRelaySession {
    const session = new LanRelaySession(this, deliver, guard);
    this.sessions.add(session);
    return session;
  }

  reset(): void {
    this.tree = this.shared.create();
  }

  write(origin: LanRelaySession, id: number, raw: Array<[string, unknown]>): void {
    const stamped = raw.some(([, value]) => this.shared.tree.hasServerValue(value));
    const writes = this.resolve(raw);
    if (!origin.guard.mayWrite(writes, this.tree)) {
      origin.send({ t: "db", op: "ack", id, error: "권한이 없는 쓰기" });
      return;
    }
    this.commit(writes, origin);
    origin.send({ t: "db", op: "ack", id, ...(stamped ? { writes } : {}) });
  }

  compareAndSet(origin: LanRelaySession, id: number, path: string, expect: unknown, value: unknown): void {
    const current = this.tree.get(path);
    if (!this.shared.tree.equal(current, this.shared.tree.normalize(expect ?? null, 0))) {
      origin.reply(id, { ok: false, value: current });
      return;
    }
    const writes = this.resolve([[path, value ?? null]]);
    if (!origin.guard.mayWrite(writes, this.tree)) {
      origin.reply(id, { error: "권한이 없는 쓰기" });
      return;
    }
    this.commit(writes, null);
    origin.reply(id, { ok: true, value: this.tree.get(path) });
  }

  leave(session: LanRelaySession, removals: string[]): void {
    this.sessions.delete(session);
    if (removals.length) this.commit(removals.map((path) => [path, null]), null);
  }

  private resolve(raw: Array<[string, unknown]>): LanResolvedWrite[] {
    const now = this.clock.now();
    return raw.map(([path, value]) => [this.shared.path.clean(String(path)), this.shared.tree.normalize(value, now)]);
  }

  private commit(writes: LanResolvedWrite[], except: LanRelaySession | null): void {
    this.tree.apply(writes);
    this.sessions.forEach((session) => session !== except && session.forward(writes));
  }
}
