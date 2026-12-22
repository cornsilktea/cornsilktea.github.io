interface HordeStartStep {
  people: number;
  waitMs: number;
}

class HordeThresholdMatcher extends MkFreeForAllMatcher {
  static readonly STEPS: readonly HordeStartStep[] = [{ people: 10, waitMs: 30000 }, { people: 20, waitMs: 10000 }];
  static readonly FEWEST = Math.min(...HordeThresholdMatcher.STEPS.map((step) => step.people));
  static readonly LONGEST_WAIT_MS = Math.max(...HordeThresholdMatcher.STEPS.map((step) => step.waitMs));
  private arrivals: number[] = [];

  constructor(partyLimit: number, capacity: number) {
    super(partyLimit, capacity, MkMatcher.TIMING, Infinity, HordeThresholdMatcher.FEWEST, HordeThresholdMatcher.LONGEST_WAIT_MS);
  }

  static startAt(arrivals: readonly number[], capacity: number): number | null {
    const sorted = arrivals.slice().sort((a, b) => a - b);
    if (sorted.length >= capacity) return sorted[capacity - 1];
    const moments = HordeThresholdMatcher.STEPS.filter((step) => sorted.length >= step.people).map((step) => sorted[step.people - 1] + step.waitMs);
    return moments.length ? Math.min(...moments) : null;
  }

  protected pick(ready: Array<[string, MkQueueEntry]>, context: MkPickContext): Array<[string, MkQueueEntry]> | null {
    this.arrivals = [];
    ready.forEach(([, entry]) => { for (let seat = 0; seat < entry.size; seat++) this.arrivals.push(entry.at + this.timing.settleMs); });
    return super.pick(ready, context);
  }

  protected mayStart(total: number, gatheredAt: number, context: MkPickContext): boolean {
    const startAt = HordeThresholdMatcher.startAt(this.arrivals, this.capacity);
    return startAt !== null && context.now >= startAt;
  }

  nextCheck(entries: MkQueueMap | null, now: number): number | null {
    let next = super.nextCheck(entries, now);
    Object.keys(entries || {}).forEach((code) => {
      const entry = (entries as MkQueueMap)[code];
      if (!entry || MkMatcher.isSign(entry)) return;
      HordeThresholdMatcher.STEPS.forEach((step) => {
        const moment = entry.at + this.timing.settleMs + step.waitMs + 1;
        if (moment > now && (next === null || moment < next)) next = moment;
      });
    });
    return next;
  }
}
