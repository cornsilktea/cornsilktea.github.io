"use strict";
class LanSnapshot {
    constructor(ref, node) {
        this.ref = ref;
        this.node = node;
        this.key = ref.key;
    }
    val() {
        return LanTree.plain(this.node);
    }
    exists() {
        return this.node !== null;
    }
}
class LanListenerGroup {
    constructor(path, refOf) {
        this.path = path;
        this.refOf = refOf;
        this.entries = [];
        this.last = undefined;
    }
    add(event, listener) {
        this.entries.push({ event, listener, fresh: true });
    }
    remove(event, listener) {
        this.entries = this.entries.filter((entry) => entry.event !== event || (!!listener && entry.listener !== listener));
    }
    empty() {
        return !this.entries.length;
    }
    collect(now, queue) {
        const before = this.last;
        this.last = now;
        const changed = before !== undefined && !LanTree.equal(before, now);
        const fresh = this.entries.filter((entry) => entry.fresh);
        const seen = this.entries.filter((entry) => !entry.fresh);
        fresh.forEach((entry) => (entry.fresh = false));
        if (changed)
            this.differences(before, now, seen, queue);
        this.initial(now, fresh, queue);
    }
    initial(now, entries, queue) {
        entries.forEach((entry) => {
            if (entry.event === "value")
                this.push(queue, entry, "", now);
            if (entry.event === "child_added")
                LanTree.keys(now).forEach((key) => this.push(queue, entry, key, LanTree.child(now, key)));
        });
    }
    differences(before, now, entries, queue) {
        const oldKeys = LanTree.keys(before);
        const newKeys = LanTree.keys(now);
        const picked = {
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
    push(queue, entry, key, value) {
        queue.push(() => {
            if (this.entries.indexOf(entry) >= 0)
                entry.listener(new LanSnapshot(this.refOf(key ? LanPath.join(this.path, key) : this.path), value));
        });
    }
}
LanListenerGroup.CHILD_EVENTS = ["child_removed", "child_added", "child_changed"];
class LanEventHub {
    constructor(refOf) {
        this.refOf = refOf;
        this.groups = new Map();
        this.queue = [];
        this.draining = false;
    }
    group(path) {
        let found = this.groups.get(path);
        if (!found)
            this.groups.set(path, (found = new LanListenerGroup(path, this.refOf)));
        return found;
    }
    has(path) {
        return this.groups.has(path);
    }
    paths() {
        return Array.from(this.groups.keys());
    }
    remove(path, event, listener) {
        const found = this.groups.get(path);
        if (!found)
            return false;
        found.remove(event, listener);
        if (!found.empty())
            return false;
        this.groups.delete(path);
        return true;
    }
    dispatch(read) {
        Array.from(this.groups.values())
            .sort((a, b) => LanPath.split(b.path).length - LanPath.split(a.path).length)
            .forEach((group) => {
            const value = read(group.path);
            if (value !== undefined)
                group.collect(value, this.queue);
        });
        this.drain();
    }
    drain() {
        if (this.draining)
            return;
        this.draining = true;
        while (this.queue.length) {
            const next = this.queue.shift();
            try {
                next();
            }
            catch (error) {
                setTimeout(() => {
                    throw error;
                }, 0);
            }
        }
        this.draining = false;
    }
}
class LanPushId {
    constructor() {
        this.lastTime = 0;
        this.tail = [];
    }
    next(now) {
        const repeated = now === this.lastTime;
        this.lastTime = now;
        let time = now;
        let head = "";
        for (let i = 0; i < 8; i++) {
            head = LanPushId.CHARS.charAt(time % 64) + head;
            time = Math.floor(time / 64);
        }
        if (!repeated)
            this.tail = Array.from({ length: 12 }, () => Math.floor(Math.random() * 64));
        else
            this.increment();
        return head + this.tail.map((index) => LanPushId.CHARS.charAt(index)).join("");
    }
    increment() {
        let i = this.tail.length - 1;
        while (i >= 0 && this.tail[i] === 63)
            this.tail[i--] = 0;
        if (i >= 0)
            this.tail[i]++;
    }
}
LanPushId.CHARS = "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz";
class LanRef {
    constructor(database, path) {
        this.database = database;
        this.path = path;
        this.key = LanPath.key(path);
    }
    child(path) {
        return new LanRef(this.database, LanPath.join(this.path, path));
    }
    get parent() {
        return this.path ? new LanRef(this.database, LanPath.split(this.path).slice(0, -1).join("/")) : null;
    }
    set(value) {
        return this.database.write([[this.path, value]]);
    }
    update(values) {
        return this.database.write(Object.keys(values).map((key) => [LanPath.join(this.path, key), values[key]]));
    }
    remove() {
        return this.set(null);
    }
    push(value) {
        const made = this.child(this.database.newKey());
        const done = value === undefined ? Promise.resolve() : made.set(value);
        const settled = done.then(() => new LanRef(this.database, made.path));
        settled.catch(() => undefined);
        return Object.assign(new LanRef(this.database, made.path), {
            then: settled.then.bind(settled),
            catch: settled.catch.bind(settled),
            finally: settled.finally.bind(settled),
            [Symbol.toStringTag]: "LanRef"
        });
    }
    once(_event) {
        return this.database.read(this.path).then((value) => new LanSnapshot(this, value));
    }
    on(event, listener) {
        this.database.listen(this.path, event, listener);
        return listener;
    }
    off(event, listener) {
        this.database.unlisten(this.path, event, listener);
    }
    transaction(update) {
        return this.database.transact(this.path, update).then(({ committed, value }) => ({ committed, snapshot: new LanSnapshot(this, value) }));
    }
    onDisconnect() {
        return {
            remove: () => this.database.armDisconnect(this.path),
            cancel: () => this.database.cancelDisconnect(this.path)
        };
    }
}
class LanDatabase {
    constructor() {
        this.confirmed = new LanTree();
        this.view = new LanTree();
        this.info = new LanTree({ info: { connected: false, serverTimeOffset: 0 } });
        this.pending = [];
        this.requests = new Map();
        this.loaded = new Set();
        this.events = new LanEventHub((path) => new LanRef(this, path));
        this.pushIds = new LanPushId();
        this.turns = new Map();
        this.transport = null;
        this.heartbeat = null;
        this.sequence = 0;
        this.offset = 0;
    }
    ref(path) {
        return new LanRef(this, LanPath.clean(path));
    }
    attach(transport) {
        this.detach();
        this.transport = transport;
        this.sendTime();
        this.heartbeat = setInterval(() => this.sendTime(), LanDatabase.HEARTBEAT_MS);
        this.events.paths().filter((path) => !this.isInfo(path)).forEach((path) => this.send({ t: "db", op: "sub", path }));
        this.pending.forEach((entry) => this.send({ t: "db", op: "write", id: entry.id, writes: entry.raw }));
        this.requests.forEach((request) => this.send(request.message));
        this.setInfo("connected", true);
    }
    detach() {
        if (!this.transport)
            return;
        this.transport = null;
        if (this.heartbeat !== null)
            clearInterval(this.heartbeat);
        this.heartbeat = null;
        this.loaded.clear();
        this.setInfo("connected", false);
    }
    receive(message) {
        if (message.t !== "db")
            return;
        if (message.op === "data")
            this.confirmed.apply(message.writes || []);
        else if (message.op === "snapshot")
            this.takeSnapshot(message.path || "", message.value);
        else if (message.op === "ack")
            this.acknowledge(message);
        else if (message.op === "denied")
            console.warn("교실 서버에서 읽을 수 없는 경로: " + message.path);
        else if (message.op === "result") {
            this.settle(message);
            return;
        }
        else if (message.op === "time") {
            this.offset = Math.round(Number(message.now) - (Number(message.sent) + Date.now()) / 2);
            this.setInfo("serverTimeOffset", this.offset);
            return;
        }
        this.refresh();
    }
    serverNow() {
        return Date.now() + this.offset;
    }
    newKey() {
        return this.pushIds.next(this.serverNow());
    }
    write(raw) {
        const now = this.serverNow();
        const writes = raw.map(([path, value]) => [path, LanTree.normalize(value, now)]);
        const sent = raw.map(([path, value], index) => [path, LanTree.hasServerValue(value) ? value : writes[index][1]]);
        const id = ++this.sequence;
        this.pending.push({ id, writes, raw: sent });
        const done = new Promise((resolve, reject) => this.requests.set(id, { message: { t: "db", op: "noop" }, resolve: (reply) => (reply.error ? reject(new Error(reply.error)) : resolve()) }));
        done.catch(() => undefined);
        this.send({ t: "db", op: "write", id, writes: sent });
        this.refresh();
        return done;
    }
    read(path) {
        const known = this.valueAt(path);
        if (known !== undefined)
            return Promise.resolve(known);
        return this.request({ t: "db", op: "get", path }).then((reply) => reply.value);
    }
    childKeys(path) {
        return this.request({ t: "db", op: "keys", path: LanPath.clean(path) }).then((reply) => reply.keys || []);
    }
    listen(path, event, listener) {
        const first = !this.events.has(path);
        this.events.group(path).add(event, listener);
        if (first && !this.isInfo(path))
            this.send({ t: "db", op: "sub", path });
        this.refresh();
    }
    unlisten(path, event, listener) {
        if (!this.events.remove(path, event, listener) || this.isInfo(path))
            return;
        this.loaded.delete(path);
        this.send({ t: "db", op: "unsub", path });
    }
    transact(path, update) {
        const previous = this.turns.get(path) || Promise.resolve();
        const mine = previous.catch(() => undefined).then(() => this.compareAndRetry(path, update));
        this.turns.set(path, mine);
        return mine;
    }
    async compareAndRetry(path, update) {
        let current = await this.read(path);
        for (let attempt = 0; attempt < LanDatabase.TRANSACTION_TRIES; attempt++) {
            const result = update(LanTree.plain(current));
            if (result === undefined)
                return { committed: false, value: current };
            const value = LanTree.normalize(result, this.serverNow());
            const reply = await this.request({ t: "db", op: "cas", path, expect: current, value });
            if (reply.ok)
                return { committed: true, value: reply.value };
            current = reply.value;
        }
        throw new Error("transaction: 다시 시도 횟수 초과");
    }
    armDisconnect(path) {
        return this.request({ t: "db", op: "onDisconnect", path }).then(() => undefined);
    }
    cancelDisconnect(path) {
        return this.request({ t: "db", op: "cancelDisconnect", path }).then(() => undefined);
    }
    request(message) {
        const id = ++this.sequence;
        const full = { ...message, id };
        return new Promise((resolve, reject) => {
            this.requests.set(id, { message: full, resolve: (reply) => (reply.error ? reject(new Error(reply.error)) : resolve(reply)) });
            this.send(full);
        });
    }
    settle(reply) {
        const request = this.requests.get(Number(reply.id));
        if (!request)
            return;
        this.requests.delete(Number(reply.id));
        request.resolve(reply);
    }
    acknowledge(message) {
        const entry = this.pending.find((item) => item.id === message.id);
        if (!entry)
            return;
        this.pending = this.pending.filter((item) => item !== entry);
        if (!message.error)
            this.confirmed.apply(message.writes || entry.writes);
        this.refresh();
        this.settle(message);
    }
    takeSnapshot(path, value) {
        if (!this.events.has(path))
            return;
        this.confirmed.set(path, value);
        this.loaded.add(path);
    }
    refresh() {
        const view = this.confirmed.copy();
        this.pending.forEach((entry) => view.apply(entry.writes));
        this.view = view;
        this.events.dispatch((path) => this.valueAt(path));
    }
    valueAt(path) {
        if (this.isInfo(path))
            return this.info.get(path.slice(1));
        for (const covered of Array.from(this.loaded)) {
            if (LanPath.covers(covered, path))
                return this.view.get(path);
        }
        return undefined;
    }
    setInfo(name, value) {
        this.info.set("info/" + name, value);
        this.refresh();
    }
    isInfo(path) {
        return path === ".info" || path.startsWith(".info/");
    }
    sendTime() {
        this.send({ t: "db", op: "time", sent: Date.now() });
    }
    send(message) {
        if (this.transport && message.op !== "noop")
            this.transport.send(message);
    }
}
LanDatabase.HEARTBEAT_MS = 5000;
LanDatabase.TRANSACTION_TRIES = 100;
class LanMixedRef {
    constructor(router, path) {
        this.router = router;
        this.path = path;
    }
    child(path) {
        return this.router.ref(LanPath.join(this.path, path));
    }
    update(values) {
        const local = {};
        const remote = {};
        Object.keys(values).forEach((key) => {
            const full = LanPath.join(this.path, key);
            if (this.router.isLocal(full))
                local[full] = values[key];
            else if (this.router.holdsLocal(full))
                throw new Error("교실 서버 경로를 통째로 덮을 수 없습니다: " + full);
            else
                remote[full] = values[key];
        });
        const jobs = [];
        if (Object.keys(local).length)
            jobs.push(this.router.local.ref("/").update(local));
        if (Object.keys(remote).length)
            jobs.push(this.router.remote.ref("/").update(remote));
        return Promise.all(jobs).then(() => undefined);
    }
    set(value) {
        return this.plain().set(value);
    }
    remove() {
        return this.plain().remove();
    }
    push(value) {
        return this.plain().push(value);
    }
    once(event) {
        return this.plain().once(event);
    }
    on(event, listener) {
        return this.plain().on(event, listener);
    }
    off(event, listener) {
        this.plain().off(event, listener);
    }
    transaction(update) {
        return this.plain().transaction(update);
    }
    onDisconnect() {
        return this.plain().onDisconnect();
    }
    plain() {
        throw new Error("교실 서버 경로와 Firebase 경로가 섞인 곳은 update 만 쓸 수 있습니다: " + (this.path || "/"));
    }
}
class LanSplitDatabase {
    constructor(remote, local, localRoots) {
        this.remote = remote;
        this.local = local;
        this.roots = localRoots.map((root) => LanPath.clean(root));
    }
    ref(path) {
        const clean = LanPath.clean(path);
        if (clean === ".info" || clean.startsWith(".info/") || this.isLocal(clean))
            return this.local.ref(clean);
        if (this.holdsLocal(clean))
            return new LanMixedRef(this, clean);
        return this.remote.ref(path);
    }
    isLocal(path) {
        return this.roots.some((root) => LanPath.covers(root, path));
    }
    holdsLocal(path) {
        return this.roots.some((root) => LanPath.covers(path, root));
    }
}
