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
        this.sources = [];
    }
    open(paths) {
        this.close();
        for (const path of paths) {
            const source = new EventSource(this.api.streamAddress(path));
            source.addEventListener("put", () => this.onSignal());
            source.addEventListener("patch", () => this.onSignal());
            this.sources.push(source);
        }
    }
    close() {
        for (const source of this.sources)
            source.close();
        this.sources = [];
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
    pendingCount() {
        return this.outbox.count();
    }
    start() {
        this.feed.open([ContestBoardPaths.CURRENT]);
        this.refresh();
        window.addEventListener("online", () => this.flushOutbox());
    }
    scheduleRefresh() {
        window.clearTimeout(this.refreshTimer);
        this.refreshTimer = window.setTimeout(() => this.refresh(), ContestBoardStore.REFRESH_DELAY_MS);
    }
    async refresh() {
        try {
            const id = await this.api.read(ContestBoardPaths.CURRENT);
            if (id !== this.currentId) {
                this.currentId = id;
                this.feed.open(id ? [ContestBoardPaths.CURRENT, ContestBoardPaths.tournament(id)] : [ContestBoardPaths.CURRENT]);
            }
            this.current = id ? ContestTournamentCodec.normalize(await this.api.read(ContestBoardPaths.tournament(id))) : null;
            this.connected = true;
        }
        catch (error) {
            this.connected = false;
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
