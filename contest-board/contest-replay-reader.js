"use strict";
class ContestReplayShelf {
    constructor(key) {
        this.key = key;
        this.saved = this.read();
    }
    get(matchId) {
        return this.saved[matchId] || null;
    }
    put(matchId, value) {
        this.saved[matchId] = value;
        try {
            localStorage.setItem(this.key, JSON.stringify(this.saved));
        }
        catch (error) {
            return;
        }
    }
    read() {
        try {
            const raw = JSON.parse(localStorage.getItem(this.key) || "{}");
            return raw && typeof raw === "object" ? raw : {};
        }
        catch (error) {
            return {};
        }
    }
}
class ContestReplayReader {
    constructor(shelfKey, act, buttonText, replays, changed) {
        this.act = act;
        this.buttonText = buttonText;
        this.replays = replays;
        this.changed = changed;
        this.failed = new Set();
        this.total = 0;
        this.done = 0;
        this.busy = false;
        this.shelf = new ContestReplayShelf(shelfKey);
    }
    savedOf(matchId) {
        return this.shelf.get(matchId);
    }
    async load(matches) {
        if (this.busy)
            return;
        const waiting = this.waiting(matches);
        this.failed.clear();
        this.busy = true;
        this.total = waiting.length;
        this.done = 0;
        this.changed();
        const work = async () => {
            for (let match = waiting.shift(); match; match = waiting.shift()) {
                await this.readOne(match);
                this.done += 1;
                this.changed();
            }
        };
        await Promise.all(Array.from({ length: ContestReplayReader.PARALLEL }, () => work()));
        this.busy = false;
        this.changed();
    }
    waiting(matches) {
        return matches.filter((match) => match.replay && !this.shelf.get(match.id));
    }
    async readOne(match) {
        try {
            const store = this.replays();
            const packed = store ? await store.download(match.id) : null;
            const decoded = packed ? await ReplayFormat.decode(packed) : null;
            const value = decoded && decoded.kind === "ok" ? this.measure(decoded.file, match) : null;
            if (value)
                this.shelf.put(match.id, value);
            else
                this.failed.add(match.id);
        }
        catch (error) {
            this.failed.add(match.id);
        }
    }
    footHtml(matches) {
        if (!matches.length)
            return "";
        if (this.busy)
            return '<p class="cb-hint" role="status">녹화 읽는 중… ' + this.done + " / " + this.total + "경기</p>";
        const waiting = this.waiting(matches).length;
        const missing = matches.filter((match) => !match.replay && !this.shelf.get(match.id)).length;
        const failed = matches.filter((match) => this.failed.has(match.id)).length;
        const counted = matches.length - waiting - missing;
        const parts = [matches.length + "경기 중 " + counted + "경기 계산"];
        if (missing)
            parts.push("녹화 없음 " + missing + "경기");
        if (failed)
            parts.push("읽지 못함 " + failed + "경기");
        const button = waiting ? '<button class="cb-btn cb-small" data-act="' + this.act + '">' + (failed ? "다시 읽기" : this.buttonText) + " (" + waiting + "경기)</button>" : "";
        return '<div class="cb-titlefoot"><small>' + parts.join(" · ") + "</small>" + button + "</div>";
    }
}
ContestReplayReader.PARALLEL = 4;
