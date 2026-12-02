interface CollectionSeatEntry {
  code: string;
  myId: string;
  record: Record<string, unknown>;
  savedAt: number;
  closed: boolean;
}

class CollectionSeatMemory {
  static readonly KEY = "minigames_seat_v1";
  static readonly KEEP_MS = 600000;
  static readonly LIVE_ELSEWHERE_MS = 30000;

  static adopt(resume: RoomResumeStore, now: number = Date.now()): string {
    if (!resume.read(now)) {
      const entry = CollectionSeatMemory.read(now);
      if (entry && CollectionSeatMemory.isAbandoned(entry, now)) resume.save(entry.code, entry.myId, entry.record);
    }
    return resume.identity();
  }

  static save(code: string, myId: string, record: Record<string, unknown>, closed: boolean, now: number = Date.now()): void {
    const entry: CollectionSeatEntry = { code, myId, record, savedAt: now, closed };
    try {
      localStorage.setItem(CollectionSeatMemory.KEY, JSON.stringify(entry));
    } catch (error) {
      return;
    }
  }

  static clear(): void {
    try {
      localStorage.removeItem(CollectionSeatMemory.KEY);
    } catch (error) {
      return;
    }
  }

  static read(now: number = Date.now()): CollectionSeatEntry | null {
    try {
      const raw = localStorage.getItem(CollectionSeatMemory.KEY);
      if (!raw) return null;
      const entry = JSON.parse(raw) as CollectionSeatEntry;
      if (!entry || !entry.code || !entry.myId || !entry.record || now - entry.savedAt > CollectionSeatMemory.KEEP_MS) return null;
      return entry;
    } catch (error) {
      return null;
    }
  }

  static isAbandoned(entry: CollectionSeatEntry, now: number): boolean {
    return entry.closed || now - entry.savedAt >= CollectionSeatMemory.LIVE_ELSEWHERE_MS;
  }
}
