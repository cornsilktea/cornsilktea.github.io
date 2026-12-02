"use strict";
class CollectionSeatMemory {
    static adopt(resume, now = Date.now()) {
        if (!resume.read(now)) {
            const entry = CollectionSeatMemory.read(now);
            if (entry && CollectionSeatMemory.isAbandoned(entry, now))
                resume.save(entry.code, entry.myId, entry.record);
        }
        return resume.identity();
    }
    static save(code, myId, record, closed, now = Date.now()) {
        const entry = { code, myId, record, savedAt: now, closed };
        try {
            localStorage.setItem(CollectionSeatMemory.KEY, JSON.stringify(entry));
        }
        catch (error) {
            return;
        }
    }
    static clear() {
        try {
            localStorage.removeItem(CollectionSeatMemory.KEY);
        }
        catch (error) {
            return;
        }
    }
    static read(now = Date.now()) {
        try {
            const raw = localStorage.getItem(CollectionSeatMemory.KEY);
            if (!raw)
                return null;
            const entry = JSON.parse(raw);
            if (!entry || !entry.code || !entry.myId || !entry.record || now - entry.savedAt > CollectionSeatMemory.KEEP_MS)
                return null;
            return entry;
        }
        catch (error) {
            return null;
        }
    }
    static isAbandoned(entry, now) {
        return entry.closed || now - entry.savedAt >= CollectionSeatMemory.LIVE_ELSEWHERE_MS;
    }
}
CollectionSeatMemory.KEY = "minigames_seat_v1";
CollectionSeatMemory.KEEP_MS = 600000;
CollectionSeatMemory.LIVE_ELSEWHERE_MS = 30000;
