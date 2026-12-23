"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanDataRelay = exports.LanRelaySession = void 0;
const access_1 = require("./access");
class LanRelaySession {
    relay;
    deliver;
    guard;
    subscriptions = new Set();
    disconnects = new Set();
    open = true;
    constructor(relay, deliver, guard) {
        this.relay = relay;
        this.deliver = deliver;
        this.guard = guard;
    }
    receive(message) {
        if (!this.open || message.t !== "db")
            return;
        const path = this.relay.shared.path.clean(String(message.path || ""));
        if (message.op === "write")
            this.relay.write(this, Number(message.id), message.writes || []);
        else if (message.op !== "time" && message.op !== "unsub" && !this.guard.allows(path)) {
            if (message.op === "sub")
                this.send({ t: "db", op: "denied", path });
            else
                this.reply(message.id, { error: "허용되지 않은 경로: " + path });
        }
        else if (message.op === "sub")
            this.subscribe(path);
        else if (message.op === "unsub")
            this.subscriptions.delete(path);
        else if (message.op === "get")
            this.reply(message.id, { value: this.relay.tree.get(path) });
        else if (message.op === "keys")
            this.reply(message.id, { keys: this.relay.shared.tree.keys(this.relay.tree.get(path)) });
        else if (message.op === "cas")
            this.relay.compareAndSet(this, Number(message.id), path, message.expect, message.value);
        else if (message.op === "onDisconnect") {
            this.disconnects.add(path);
            this.reply(message.id, {});
        }
        else if (message.op === "cancelDisconnect") {
            this.disconnects.forEach((armed) => this.relay.shared.path.covers(path, armed) && this.disconnects.delete(armed));
            this.reply(message.id, {});
        }
        else if (message.op === "time")
            this.send({ t: "db", op: "time", sent: message.sent, now: this.relay.clock.now() });
    }
    close() {
        if (!this.open)
            return;
        this.open = false;
        this.relay.leave(this, Array.from(this.disconnects));
    }
    watching() {
        return Array.from(this.subscriptions);
    }
    forward(writes) {
        const covers = this.relay.shared.path.covers;
        const paths = Array.from(this.subscriptions);
        const picked = [];
        writes.forEach(([path, value]) => {
            if (paths.some((subscribed) => covers(subscribed, path)))
                picked.push([path, value]);
            else
                paths.filter((subscribed) => covers(path, subscribed)).forEach((subscribed) => picked.push([subscribed, this.relay.tree.get(subscribed)]));
        });
        if (picked.length)
            this.send({ t: "db", op: "data", writes: picked });
    }
    reply(id, body) {
        this.send({ t: "db", op: "result", id, ...body });
    }
    send(message) {
        if (this.open)
            this.deliver(message);
    }
    subscribe(path) {
        this.subscriptions.add(path);
        this.send({ t: "db", op: "snapshot", path, value: this.relay.tree.get(path) });
    }
}
exports.LanRelaySession = LanRelaySession;
class LanDataRelay {
    shared;
    clock;
    tree;
    sessions = new Set();
    constructor(shared, clock) {
        this.shared = shared;
        this.clock = clock;
        this.tree = shared.create();
    }
    join(deliver, guard = new access_1.LanOpenGuard()) {
        const session = new LanRelaySession(this, deliver, guard);
        this.sessions.add(session);
        return session;
    }
    reset() {
        this.tree = this.shared.create();
    }
    write(origin, id, raw) {
        const stamped = raw.some(([, value]) => this.shared.tree.hasServerValue(value));
        const writes = this.resolve(raw);
        if (!origin.guard.mayWrite(writes, this.tree)) {
            origin.send({ t: "db", op: "ack", id, error: "권한이 없는 쓰기" });
            return;
        }
        this.commit(writes, origin);
        origin.send({ t: "db", op: "ack", id, ...(stamped ? { writes } : {}) });
    }
    compareAndSet(origin, id, path, expect, value) {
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
    leave(session, removals) {
        this.sessions.delete(session);
        if (removals.length)
            this.commit(removals.map((path) => [path, null]), null);
    }
    resolve(raw) {
        const now = this.clock.now();
        return raw.map(([path, value]) => [this.shared.path.clean(String(path)), this.shared.tree.normalize(value, now)]);
    }
    commit(writes, except) {
        this.tree.apply(writes);
        this.sessions.forEach((session) => session !== except && session.forward(writes));
    }
}
exports.LanDataRelay = LanDataRelay;
