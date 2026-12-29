"use strict";
class ContestOutbox {
    load() {
        try {
            const raw = localStorage.getItem(ContestOutbox.KEY);
            return raw ? JSON.parse(raw) : [];
        }
        catch (error) {
            return [];
        }
    }
    save(items) {
        try {
            localStorage.setItem(ContestOutbox.KEY, JSON.stringify(items));
        }
        catch (error) {
            return;
        }
    }
    push(item) {
        const items = this.load().filter((existing) => existing.path !== item.path);
        items.push(item);
        this.save(items);
    }
    count() {
        return this.load().length;
    }
}
ContestOutbox.KEY = "contest_board_outbox_v1";
class ContestLiveFeed {
    constructor(api, onSignal) {
        this.api = api;
        this.onSignal = onSignal;
        this.channel = "BroadcastChannel" in window ? new BroadcastChannel(ContestLiveFeed.SHARED_NAME) : null;
        this.shared = Boolean(this.channel && navigator.locks);
        this.sources = [];
        this.paths = [];
        this.leading = false;
        this.turn = 0;
        this.waiting = null;
        this.lastSign = Date.now();
    }
    start() {
        this.channel?.addEventListener("message", (event) => this.hear(event.data));
        document.addEventListener("visibilitychange", () => { if (!document.hidden)
            this.wake(); });
        window.addEventListener("online", () => this.wake());
        window.setInterval(() => this.checkSilence(), ContestLiveFeed.CHECK_MS);
        if (!this.shared)
            this.lead();
        else
            this.requestLead(!document.hidden);
    }
    watch(paths) {
        this.paths = paths;
        if (this.leading)
            this.connect();
    }
    tellSaved() {
        this.send("saved");
    }
    wake() {
        this.onSignal();
        if (this.leading)
            this.connect();
        else
            this.requestLead(true);
    }
    checkSilence() {
        if (Date.now() - this.lastSign < ContestLiveFeed.SILENCE_LIMIT_MS)
            return;
        if (!this.leading && document.hidden)
            return;
        this.lastSign = Date.now();
        this.wake();
    }
    hear(message) {
        if (message !== "saved")
            this.lastSign = Date.now();
        if (message !== "alive")
            this.onSignal();
    }
    requestLead(steal) {
        const turn = ++this.turn;
        this.waiting?.abort();
        this.waiting = steal ? null : new AbortController();
        const options = this.waiting ? { signal: this.waiting.signal } : { steal: true };
        navigator.locks.request(ContestLiveFeed.SHARED_NAME, options, () => {
            if (turn !== this.turn)
                return undefined;
            this.waiting = null;
            this.lead();
            return new Promise(() => undefined);
        }).catch(() => {
            if (turn !== this.turn)
                return;
            this.resign();
            this.requestLead(false);
        });
    }
    lead() {
        this.leading = true;
        this.connect();
    }
    resign() {
        this.leading = false;
        this.lastSign = Date.now();
        this.disconnect();
    }
    disconnect() {
        for (const source of this.sources)
            source.close();
        this.sources = [];
    }
    connect() {
        this.disconnect();
        this.lastSign = Date.now();
        this.sources = this.paths.map((path) => {
            const source = new EventSource(this.api.streamAddress(path));
            source.addEventListener("put", () => this.announce());
            source.addEventListener("patch", () => this.announce());
            source.addEventListener("keep-alive", () => this.confirmAlive());
            source.addEventListener("error", () => { if (source.readyState === EventSource.CLOSED)
                this.lastSign = 0; });
            return source;
        });
    }
    confirmAlive() {
        this.lastSign = Date.now();
        this.send("alive");
    }
    announce() {
        this.lastSign = Date.now();
        this.onSignal();
        this.send("changed");
    }
    send(message) {
        this.channel?.postMessage(message);
    }
}
ContestLiveFeed.SHARED_NAME = "contest-board-feed";
ContestLiveFeed.CHECK_MS = 15000;
ContestLiveFeed.SILENCE_LIMIT_MS = 75000;
class ContestLoadNotice {
    static text(state, whenEmpty) {
        if (state === "loading")
            return "대회 자료를 불러오는 중입니다…";
        if (state === "failed")
            return "대회 자료를 읽지 못했습니다. 인터넷 연결을 확인하세요. 저절로 다시 시도합니다.";
        return whenEmpty;
    }
}
class ContestBoardStore {
    constructor() {
        this.api = new ContestBoardApi(window.PORTAL_CONFIG.DB_URL);
        this.outbox = new ContestOutbox();
        this.listeners = [];
        this.feed = new ContestLiveFeed(this.api, () => this.scheduleRefresh());
        this.refreshTimer = 0;
        this.retryTimer = 0;
        this.currentId = null;
        this.current = null;
        this.connected = true;
        this.loaded = false;
        this.refreshOrder = 0;
        this.rereadTimer = 0;
    }
    onChange(listener) {
        this.listeners.push(listener);
    }
    tournamentId() {
        return this.currentId;
    }
    tournament() {
        return this.current;
    }
    isConnected() {
        return this.connected;
    }
    loadState() {
        if (this.loaded)
            return "ready";
        return this.connected ? "loading" : "failed";
    }
    pendingCount() {
        return this.outbox.count();
    }
    start() {
        this.feed.watch([ContestBoardPaths.CURRENT]);
        this.feed.start();
        this.refresh();
        window.addEventListener("online", () => this.flushOutbox());
    }
    scheduleRefresh() {
        window.clearTimeout(this.refreshTimer);
        this.refreshTimer = window.setTimeout(() => this.refresh(), ContestBoardStore.REFRESH_DELAY_MS);
    }
    async refresh() {
        const order = ++this.refreshOrder;
        window.clearTimeout(this.rereadTimer);
        try {
            const id = await this.api.read(ContestBoardPaths.CURRENT);
            const tournament = id ? ContestTournamentCodec.normalize(await this.api.read(ContestBoardPaths.tournament(id))) : null;
            if (order !== this.refreshOrder)
                return;
            const moved = id !== this.currentId;
            this.currentId = id;
            this.current = tournament;
            this.connected = true;
            this.loaded = true;
            if (moved)
                this.feed.watch(id ? [ContestBoardPaths.CURRENT, ContestBoardPaths.tournament(id)] : [ContestBoardPaths.CURRENT]);
        }
        catch (error) {
            if (order !== this.refreshOrder)
                return;
            this.connected = false;
            this.rereadTimer = window.setTimeout(() => this.refresh(), ContestBoardStore.RETRY_MS);
        }
        this.notify();
    }
    notify() {
        for (const listener of this.listeners)
            listener();
    }
    async token() {
        const user = window.PORTAL_USER;
        if (!user)
            throw new ContestWriteError(401);
        return user.getToken();
    }
    async save(path, value) {
        try {
            await this.api.put(path, value, await this.token());
            this.connected = true;
            this.feed.tellSaved();
        }
        catch (error) {
            const retryable = !(error instanceof ContestWriteError) || error.isNetworkProblem() || error.status === 0;
            if (!retryable)
                throw error;
            this.outbox.push({ path, value, at: Date.now() });
            this.connected = false;
            this.armRetry();
        }
        this.scheduleRefresh();
        this.notify();
    }
    async saveTogether(path, updates) {
        await this.api.patch(path, updates, await this.token());
        this.connected = true;
        this.feed.tellSaved();
        this.scheduleRefresh();
        this.notify();
    }
    armRetry() {
        if (this.retryTimer)
            return;
        this.retryTimer = window.setTimeout(() => {
            this.retryTimer = 0;
            this.flushOutbox();
        }, ContestBoardStore.RETRY_MS);
    }
    async flushOutbox() {
        const items = this.outbox.load();
        if (!items.length)
            return;
        const left = [];
        for (const item of items) {
            try {
                await this.api.put(item.path, item.value, await this.token());
            }
            catch (error) {
                left.push(item);
            }
        }
        this.outbox.save(left);
        if (left.length < items.length)
            this.feed.tellSaved();
        if (left.length)
            this.armRetry();
        this.scheduleRefresh();
        this.notify();
    }
    async readRecorderFlag(email) {
        try {
            return (await this.api.read(ContestBoardPaths.recorder(email), await this.token())) === true;
        }
        catch (error) {
            return false;
        }
    }
    async readArchive(from, until, limit) {
        return (await this.api.readRange(TeamBattleArchive.ROOT, "at", from, until, limit, await this.token())) || {};
    }
    async readRecorders() {
        try {
            const map = await this.api.read(ContestBoardPaths.recorders(), await this.token());
            return map ? Object.keys(map).map((key) => ContestRecorderKey.emailOf(key)) : [];
        }
        catch (error) {
            return [];
        }
    }
}
ContestBoardStore.REFRESH_DELAY_MS = 250;
ContestBoardStore.RETRY_MS = 5000;
class ContestTournamentCodec {
    static normalize(raw) {
        if (!raw || !raw.meta)
            return null;
        const classes = Array.isArray(raw.classes) ? raw.classes.filter((cls) => typeof cls === "string") : ContestRulesConfig.CLASSES.slice();
        const seeds = raw.meta.seeds ? Object.keys(raw.meta.seeds).map((key) => raw.meta.seeds[key]) : undefined;
        const matches = {};
        for (const id of Object.keys(raw.matches || {})) {
            const match = raw.matches[id];
            matches[id] = Object.assign({}, match, { games: match.games || {} });
        }
        return { meta: Object.assign({}, raw.meta, { seeds }), classes, matches, links: raw.links || {} };
    }
}
