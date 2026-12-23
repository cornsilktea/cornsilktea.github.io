"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanActivityReader = exports.LanGameCatalog = void 0;
/* 게임 이름표. 게임마다 lan-routes.json 에 적힌 title 로 채워져 새 게임은 이 코드를 고치지 않아도 된다 */
class LanGameCatalog {
    byRoot = new Map();
    byNumber = new Map();
    add(folder, title, roots) {
        this.byNumber.set(folder.split(".")[0], title);
        roots.filter((root) => /\/(rooms|parties)$/.test(root)).forEach((root) => this.byRoot.set(root.split("/")[0], title));
    }
    has(root) {
        return this.byRoot.has(root);
    }
    ofRoot(root) {
        return this.byRoot.get(root) || root;
    }
    ofPage(page) {
        return this.byNumber.get(page.split(".")[0]) || "";
    }
}
exports.LanGameCatalog = LanGameCatalog;
/* 상태가 바뀐 시각을 서버가 직접 잰다. 게임마다 남기는 시각이 달라도 같은 방식으로 셀 수 있다 */
class LanPhaseTimer {
    seen = new Map();
    next = new Map();
    since(key, phase, now) {
        const before = this.next.get(key) || this.seen.get(key);
        const entry = before && before.phase === phase ? before : { phase, since: now };
        this.next.set(key, entry);
        return entry.since;
    }
    endRound() {
        this.seen = this.next;
        this.next = new Map();
    }
}
class LanActivityReader {
    world;
    catalog;
    static ROOM_PHASES = {
        lobby: "wait",
        draft: "ban",
        countdown: "soon",
        playing: "play",
        play: "play",
        ended: "result",
        roundEnd: "result",
        final: "result"
    };
    static PLACE_PHASES = { 목록: "list", 로비: "lobby", 대기방: "wait", 게임중: "play" };
    timer = new LanPhaseTimer();
    constructor(world, catalog) {
        this.world = world;
        this.catalog = catalog;
    }
    readAll(sources, now = Date.now()) {
        const found = new Map(sources.map((source) => [source.connection, this.read(source, now)]));
        this.timer.endRound();
        return found;
    }
    read(source, now) {
        /* 방에 들어가도 팀 대기실 구독은 남아 있으므로 방을 먼저 본다. 여러 방이면 나중에 연 것이 지금 방이다 */
        return this.group(source.paths, "rooms", (path, room) => this.room(path, room, now))
            || this.group(source.paths, "parties", (path, party) => this.party(path, party, now))
            || this.fromPlace(source, now);
    }
    group(paths, kind, make) {
        for (const path of paths.slice().reverse()) {
            const parts = path.split("/");
            if (parts.length < 3 || parts[1] !== kind || !this.catalog.has(parts[0]))
                continue;
            const root = parts.slice(0, 3).join("/");
            const value = this.world.read(root);
            if (value !== null)
                return make(root, value);
        }
        return null;
    }
    room(path, room, now) {
        const [root, , code] = path.split("/");
        const status = this.child(room, "status");
        const phase = LanActivityReader.ROOM_PHASES[typeof status === "string" ? status : ""] || "wait";
        const activity = { game: this.catalog.ofRoot(root), code, room: path, heldMs: null };
        if (phase !== "play")
            return { ...activity, phase, since: this.timer.since(path, phase, now) };
        const startAt = this.number(room, "startAt") || this.number(this.child(room, "match"), "startAt") || this.number(this.child(room, "round"), "startAt");
        if (!startAt)
            return { ...activity, phase, since: this.timer.since(path, phase, now) };
        const serverNow = now + this.world.serverOffset;
        if (serverNow < startAt)
            return { ...activity, phase: "soon", since: this.timer.since(path, "soon", now) };
        this.timer.since(path, phase, now);
        const paused = this.number(room, "pausedMs");
        const resumeAt = this.number(room, "resumeAt");
        const frozenAt = this.number(room, "pauseAt") || (serverNow < resumeAt ? resumeAt : 0);
        return { ...activity, phase, since: startAt + paused - this.world.serverOffset, heldMs: frozenAt ? Math.max(0, frozenAt - paused - startAt) : null };
    }
    party(path, party, now) {
        const [root, , code] = path.split("/");
        const searchAt = this.number(this.child(party, "search"), "since");
        const phase = searchAt ? "match" : "ready";
        const observed = this.timer.since(path, phase, now);
        return { game: this.catalog.ofRoot(root), phase, code, room: path, since: searchAt ? searchAt - this.world.serverOffset : observed, heldMs: null };
    }
    /* 방 자료를 못 찾을 때(로비·목록·다시 연결하는 순간)는 태블릿이 알려 준 위치를 쓴다 */
    fromPlace(source, now) {
        const phase = LanActivityReader.PLACE_PHASES[source.place.replace(/\(.*/, "")] || "etc";
        const code = /\(코드 (\w+)\)/.exec(source.place)?.[1] || "";
        return { game: this.catalog.ofPage(source.page), phase, code, room: "", since: this.timer.since("at:" + source.connection, phase + source.page, now), heldMs: null };
    }
    child(value, key) {
        return value !== null && typeof value === "object" ? value[key] ?? null : null;
    }
    number(value, key) {
        const found = this.child(value, key);
        return typeof found === "number" && Number.isFinite(found) ? found : 0;
    }
}
exports.LanActivityReader = LanActivityReader;
