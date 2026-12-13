"use strict";
class TypingPublicData {
    static async read(path) {
        const config = window.PORTAL_CONFIG;
        if (!config || !config.isReady())
            return null;
        try {
            const response = await fetch(config.DB_URL.replace(/\/+$/, "") + "/" + path + ".json", { cache: "no-store" });
            return response.ok ? (await response.json()) : null;
        }
        catch {
            return null;
        }
    }
    static async setup() {
        return TypingAssessmentRules.setupFrom(await TypingPublicData.read("portal/typing"));
    }
}
class TypingServerUnreachable extends Error {
}
class TypingRecordServer {
    constructor(user) {
        this.user = user;
    }
    get url() {
        const base = window.PORTAL_CONFIG?.FUNCTIONS_URL ?? "";
        return base ? base.replace(/\/+$/, "") + "/" + TypingRecordServer.FUNCTION : "";
    }
    async submit(textId, log, classHint) {
        if (!this.url)
            throw new TypingServerUnreachable("no server");
        let response;
        try {
            response = await fetch(this.url, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: "Bearer " + await this.user.getToken() },
                body: JSON.stringify({ data: { textId, log, classHint } })
            });
        }
        catch (error) {
            throw new TypingServerUnreachable(String(error instanceof Error ? error.message : error));
        }
        const body = await response.json().catch(() => null);
        if (response.ok && body?.result)
            return body.result;
        if (response.status === 404 || !body?.error)
            throw new TypingServerUnreachable("HTTP " + response.status);
        throw new Error(body.error.message || body.error.status || "HTTP " + response.status);
    }
}
TypingRecordServer.FUNCTION = "submitTypingRecord";
class TypingRecordKeeper {
    constructor() {
        this.ledger = new TypingLedger();
    }
    bests() { return this.ledger.bests; }
    best(textId) { return this.ledger.bests[textId]; }
    recent(language) { return this.ledger.recent[language]; }
    classBest(_textId) { return Promise.resolve(null); }
    worldBest(textId) { return TypingPublicData.read("typingWorldBest/" + textId); }
}
class DeviceTypingRecords extends TypingRecordKeeper {
    get signedIn() { return false; }
    async load() {
        try {
            this.ledger = TypingLedger.from(JSON.parse(localStorage.getItem(DeviceTypingRecords.STORAGE_KEY) || "{}"), null, null);
        }
        catch {
            this.ledger = new TypingLedger();
        }
    }
    async save(attempt) {
        const result = this.ledger.absorb(attempt);
        try {
            localStorage.setItem(DeviceTypingRecords.STORAGE_KEY, JSON.stringify({ best: this.ledger.bests, recent: { ko: this.ledger.recent.ko.map(TypingAttemptCodec.encode), en: this.ledger.recent.en.map(TypingAttemptCodec.encode) } }));
        }
        catch { }
        return { ...result, saved: false, classBest: null, failure: "", attempt };
    }
}
DeviceTypingRecords.STORAGE_KEY = "typing_best_v1";
class AccountTypingRecords extends TypingRecordKeeper {
    constructor(user, database) {
        super();
        this.user = user;
        this.database = database;
        this.server = new TypingRecordServer(user);
    }
    get signedIn() { return true; }
    get classHint() { return window.PORTAL_CLASS?.id ?? ""; }
    get classId() { return TypingClassId.of(this.user.name, this.classHint); }
    async load() {
        const [mine, review, board] = await Promise.all([
            this.database.read("typing").catch(() => null),
            this.database.readRoot("typingReview/" + this.user.uid).catch(() => null),
            this.database.readRoot("typingBoard/" + this.classId + "/" + this.user.uid).catch(() => null)
        ]);
        this.ledger = TypingLedger.from(mine, review, board);
    }
    async save(attempt, log) {
        try {
            const reply = await this.server.submit(attempt.textId, log, this.classHint);
            const confirmed = TypingAttemptCodec.decode(reply.attempt);
            this.ledger.absorbWatched(confirmed);
            return { counted: reply.counted, newBest: reply.newBest, previousBest: reply.previousBest, saved: true, classBest: reply.classBest, failure: "", attempt: confirmed, worldBest: reply.worldBest };
        }
        catch (error) {
            if (!(error instanceof TypingServerUnreachable)) {
                return { counted: false, newBest: false, previousBest: this.best(attempt.textId)?.kpm ?? null, saved: false, classBest: null, failure: error instanceof Error ? error.message : String(error), attempt };
            }
        }
        return this.saveDirect(attempt);
    }
    async saveDirect(attempt) {
        const now = Date.now();
        const result = this.ledger.absorbWatched(attempt);
        let failure = "";
        try {
            await this.database.updateRoot(this.ledger.writes(this.user.uid, this.classId, this.user.name, attempt, result, now));
        }
        catch (error) {
            failure = String(error instanceof Error ? error.message : error);
        }
        const classBest = result.counted && !failure ? await this.offerClassBest(attempt) : null;
        return { ...result, saved: !failure, classBest, failure, attempt };
    }
    async classBest(textId) {
        if (this.classId === TypingClassId.NONE)
            return null;
        return this.database.readRoot("typingClassBest/" + this.classId + "/" + textId).catch(() => null);
    }
    async offerClassBest(attempt) {
        const current = await this.classBest(attempt.textId);
        if (this.classId === TypingClassId.NONE || (current && current.t >= attempt.kpm))
            return current;
        const row = { t: attempt.kpm, n: this.user.nick || AccountName.person(this.user.name), u: this.user.uid };
        try {
            await this.database.updateRoot({ ["typingClassBest/" + this.classId + "/" + attempt.textId]: row });
            return row;
        }
        catch {
            return current;
        }
    }
}
class TypingRecordFactory {
    static async create() {
        const user = window.PORTAL_USER;
        const keeper = user && typeof AccountDatabase === "function" ? new AccountTypingRecords(user, new AccountDatabase(user)) : new DeviceTypingRecords();
        await keeper.load();
        return keeper;
    }
}
