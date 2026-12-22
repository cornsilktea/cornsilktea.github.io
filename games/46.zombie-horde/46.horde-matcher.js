"use strict";
class HordeThresholdMatcher extends MkFreeForAllMatcher {
    constructor(partyLimit, capacity) {
        super(partyLimit, capacity, MkMatcher.TIMING, Infinity, HordeThresholdMatcher.FEWEST, HordeThresholdMatcher.LONGEST_WAIT_MS);
        this.arrivals = [];
    }
    static startAt(arrivals, capacity) {
        const sorted = arrivals.slice().sort((a, b) => a - b);
        if (sorted.length >= capacity)
            return sorted[capacity - 1];
        const moments = HordeThresholdMatcher.STEPS.filter((step) => sorted.length >= step.people).map((step) => sorted[step.people - 1] + step.waitMs);
        return moments.length ? Math.min(...moments) : null;
    }
    pick(ready, context) {
        this.arrivals = [];
        ready.forEach(([, entry]) => { for (let seat = 0; seat < entry.size; seat++)
            this.arrivals.push(entry.at + this.timing.settleMs); });
        return super.pick(ready, context);
    }
    mayStart(total, gatheredAt, context) {
        const startAt = HordeThresholdMatcher.startAt(this.arrivals, this.capacity);
        return startAt !== null && context.now >= startAt;
    }
    nextCheck(entries, now) {
        let next = super.nextCheck(entries, now);
        Object.keys(entries || {}).forEach((code) => {
            const entry = entries[code];
            if (!entry || MkMatcher.isSign(entry))
                return;
            HordeThresholdMatcher.STEPS.forEach((step) => {
                const moment = entry.at + this.timing.settleMs + step.waitMs + 1;
                if (moment > now && (next === null || moment < next))
                    next = moment;
            });
        });
        return next;
    }
}
HordeThresholdMatcher.STEPS = [{ people: 10, waitMs: 30000 }, { people: 20, waitMs: 10000 }];
HordeThresholdMatcher.FEWEST = Math.min(...HordeThresholdMatcher.STEPS.map((step) => step.people));
HordeThresholdMatcher.LONGEST_WAIT_MS = Math.max(...HordeThresholdMatcher.STEPS.map((step) => step.waitMs));
