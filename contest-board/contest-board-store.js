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
        this.sources = [];
        this.paths = [];
        this.leading = false;
    }
    start() {
        if (!this.channel || !navigator.locks) {
            this.lead();
            return;
        }
        this.channel.addEventListener("message", () => this.onSignal());
        navigator.locks.request(ContestLiveFeed.SHARED_NAME, () => {
            this.lead();
            return new Promise(() => undefined);
        }).catch(() => this.lead());
    }
    watch(paths) {
        this.paths = paths;
        if (this.leading)
            this.connect();
    }
    lead() {
        this.leading = true;
        this.connect();
    }
    connect() {
        for (const source of this.sources)
            source.close();
        this.sources = this.paths.map((path) => {
            const source = new EventSource(this.api.streamAddress(path));
            source.addEventListener("put", () => this.announce());
            source.addEventListener("patch", () => this.announce());
            return source;
        });
    }
    announce() {
        this.onSignal();
        this.channel?.postMessage("changed");
    }
}
ContestLiveFeed.SHARED_NAME = "contest-board-feed";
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
        return { meta: Object.assign({}, raw.meta, { seeds }), classes, matches };
    }
}
