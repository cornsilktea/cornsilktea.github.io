export type LanLevel = "green" | "orange" | "red" | "gray" | "gone";

interface LanStudent {
  name: string;
  connectedAt: number;
  samples: number[];
  heardAt: number;
  hidden: boolean;
  place: string;
  goneAt: number;
}

export interface LanStudentRow {
  uid: string;
  name: string;
  level: LanLevel;
  ping: number | null;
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

  join(uid: string, name: string): void {
    const now = Date.now();
    this.students.set(uid, { name, connectedAt: now, samples: [], heardAt: now, hidden: false, place: "", goneAt: 0 });
  }

  pong(uid: string, ms: number): void {
    const student = this.students.get(uid);
    if (!student || !(ms >= 0)) return;
    student.heardAt = Date.now();
    student.samples = [...student.samples, ms].slice(-LanSignalLevel.SAMPLES);
  }

  where(uid: string, place: string, hidden: boolean): void {
    const student = this.students.get(uid);
    if (!student) return;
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
    return Array.from(this.students.entries())
      .map(([uid, student]) => {
        const level = this.level(uid, student, now);
        const ping = level === "gone" ? null : this.ping(uid);
        return { uid, name: student.name, level, ping, place: student.place, connectedAt: student.connectedAt };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  }

  private level(uid: string, student: LanStudent, now: number): LanLevel {
    if (student.goneAt) return "gone";
    if (student.hidden) return "gray";
    const ping = this.ping(uid);
    if (now - student.heardAt > LanSignalLevel.SILENT_MS || (ping !== null && ping > LanSignalLevel.WARN_MS)) return "red";
    return ping !== null && ping > LanSignalLevel.GOOD_MS ? "orange" : "green";
  }
}
