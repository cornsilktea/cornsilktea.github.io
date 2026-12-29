"use strict";
class ContestRecorderKey {
    static of(email) {
        return email.trim().toLowerCase().replace(/\./g, ",");
    }
    static emailOf(key) {
        return key.replace(/,/g, ".");
    }
}
class ContestBoardPaths {
    static tournament(id) {
        return ContestBoardPaths.ROOT + "/tournaments/" + id;
    }
    static recorder(email) {
        return ContestBoardPaths.ROOT + "/recorders/" + ContestRecorderKey.of(email);
    }
    static recorders() {
        return ContestBoardPaths.ROOT + "/recorders";
    }
}
ContestBoardPaths.ROOT = "contestBoard";
ContestBoardPaths.CURRENT = "contestBoard/current";
class ContestWriteError extends Error {
    constructor(status) {
        super("write " + status);
        this.status = status;
    }
    isNetworkProblem() {
        return this.status === 0 || this.status >= 500;
    }
}
class ContestBoardApi {
    constructor(dbUrl) {
        this.dbUrl = dbUrl;
    }
    async request(address, options) {
        const limit = new AbortController();
        const timer = window.setTimeout(() => limit.abort(), ContestBoardApi.TIMEOUT_MS);
        try {
            return await fetch(address, Object.assign({ signal: limit.signal }, options));
        }
        finally {
            window.clearTimeout(timer);
        }
    }
    address(path, token) {
        const base = this.dbUrl.replace(/\/+$/, "") + "/" + path + ".json";
        return token ? base + "?auth=" + encodeURIComponent(token) : base;
    }
    streamAddress(path) {
        return this.address(path, null);
    }
    async read(path, token = null) {
        const response = await this.request(this.address(path, token), { cache: "no-store" });
        if (!response.ok)
            throw new Error(String(response.status));
        return (await response.json());
    }
    async readRange(path, orderBy, from, until, limit, token) {
        const range = "&orderBy=" + encodeURIComponent(JSON.stringify(orderBy)) + "&startAt=" + from + (until ? "&endAt=" + until : "") + "&limitToLast=" + limit;
        const response = await this.request(this.address(path, token) + range, { cache: "no-store" });
        if (!response.ok)
            throw new Error(String(response.status));
        return (await response.json());
    }
    async put(path, value, token) {
        await this.write("PUT", path, value, token);
    }
    async patch(path, updates, token) {
        await this.write("PATCH", path, updates, token);
    }
    async write(method, path, value, token) {
        const response = await this.request(this.address(path, token) + "&print=silent", {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(value)
        });
        if (!response.ok)
            throw new ContestWriteError(response.status);
    }
}
ContestBoardApi.TIMEOUT_MS = 8000;
