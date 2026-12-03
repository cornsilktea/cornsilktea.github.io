export type LanLevel = "green" | "orange" | "red" | "gray" | "gone";

interface LanStudent {
  uid: string;
  name: string;
  address: string;
  connectedAt: number;
  samples: number[];
  rawPing: number | null;
  heardAt: number;
  hidden: boolean;
  resumedAt: number;
  place: string;
  goneAt: number;
}

export interface LanStudentRow {
  uid: string;
  name: string;
  address: string;
  level: LanLevel;
  ping: number | null;
  rawPing: number | null;
  silentMs: number;
  place: string;
  connectedAt: number;
}

export class LanSignalLevel {
  static readonly GOOD_MS = 40;
  static readonly WARN_MS = 100;
  static readonly SILENT_MS = 3000;
  static readonly KEEP_GONE_MS = 60000;
  static readonly SAMPLES = 5;
}

export class LanRoster {
  private readonly students = new Map<string, LanStudent>();

  join(connection: string, uid: string, name: string, address: string): void {
    const now = Date.now();
    this.students.set(connection, { uid, name, address, connectedAt: now, samples: [], rawPing: null, heardAt: now, hidden: false, resumedAt: 0, place: "", goneAt: 0 });
  }

  pong(uid: string, ms: number, sentAt: number): void {
    const student = this.students.get(uid);
    if (!student || !(ms >= 0)) return;
    student.heardAt = Date.now();
    if (student.hidden || sentAt < student.resumedAt) return;
    student.rawPing = ms;
    student.samples = [...student.samples, ms].slice(-LanSignalLevel.SAMPLES);
  }

  where(uid: string, place: string, hidden: boolean): void {
    const student = this.students.get(uid);
    if (!student) return;
    if (hidden && !student.hidden) this.forgetSamples(student);
    if (!hidden && student.hidden) student.resumedAt = Date.now();
    student.place = place.replace(/[\u0000-\u001f<>]/g, "").slice(0, 30);
    student.hidden = hidden;
  }

  leave(uid: string): void {
    const student = this.students.get(uid);
    if (student) student.goneAt = Date.now();
  }

  clear(): void {
    this.students.clear();
  }

  ping(uid: string): number | null {
    const student = this.students.get(uid);
    if (!student || !student.samples.length) return null;
    const sorted = student.samples.slice().sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  }

  rows(): LanStudentRow[] {
    const now = Date.now();
    this.students.forEach((student, uid) => {
      if (student.goneAt && now - student.goneAt > LanSignalLevel.KEEP_GONE_MS) this.students.delete(uid);
    });
    const chosen = new Map<string, [string, LanStudent]>();
    this.students.forEach((student, connection) => {
      const current = chosen.get(student.uid);
      if (!current || this.rank(student) > this.rank(current[1])) chosen.set(student.uid, [connection, student]);
    });
    return Array.from(chosen.values())
      .map(([connection, student]) => {
        const level = this.level(connection, student, now);
        const measurable = level !== "gone" && level !== "gray";
        return {
          uid: student.uid,
          name: student.name,
          address: student.address,
          level,
          ping: measurable ? this.ping(connection) : null,
          rawPing: measurable ? student.rawPing : null,
          silentMs: Math.max(0, now - student.heardAt),
          place: student.place,
          connectedAt: student.connectedAt
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  }

  private forgetSamples(student: LanStudent): void {
    student.samples = [];
    student.rawPing = null;
  }

  private rank(student: LanStudent): number {
    return (student.goneAt ? 0 : 4e15) + (student.hidden ? 0 : 2e15) + student.connectedAt;
  }

  private level(uid: string, student: LanStudent, now: number): LanLevel {
    if (student.goneAt) return "gone";
    if (student.hidden) return "gray";
    const ping = this.ping(uid);
    if (now - student.heardAt > LanSignalLevel.SILENT_MS || (ping !== null && ping > LanSignalLevel.WARN_MS)) return "red";
    return ping !== null && ping > LanSignalLevel.GOOD_MS ? "orange" : "green";
  }
}
