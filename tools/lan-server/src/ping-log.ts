import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { LanRoster } from "./roster";

export class LanPingLog {
  static readonly EVERY_MS = 5000;

  constructor(private readonly directory: string, private readonly roster: LanRoster) {}

  write(klass: string): void {
    const rows = this.roster.rows().filter((row) => row.level !== "gone");
    if (!klass || !rows.length) return;
    const now = new Date();
    const day = now.getFullYear() + String(now.getMonth() + 1).padStart(2, "0") + String(now.getDate()).padStart(2, "0");
    const file = join(this.directory, day + "_" + klass + "_ping.csv");
    mkdirSync(this.directory, { recursive: true });
    if (!existsSync(file)) appendFileSync(file, "\ufeff시각,이름,핑ms,신호,있는곳\r\n", "utf8");
    const time = now.toLocaleTimeString("ko-KR", { hour12: false });
    const quote = (value: string) => '"' + (/^[=+\-@]/.test(value) ? "'" + value : value).replace(/"/g, '""') + '"';
    appendFileSync(file, rows.map((row) => [time, row.name, String(row.ping ?? ""), row.level, row.place].map(quote).join(",") + "\r\n").join(""), "utf8");
  }
}
