import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { LanRoster } from "./roster";
import { LanServerLoad } from "./server-load";

export class LanPingLog {
  static readonly EVERY_MS = 5000;
  private static readonly PING_HEADER = "시각,이름,핑ms,신호,있는곳,원값ms,무응답초";
  private static readonly SERVER_HEADER = "시각,서버지연99ms,서버지연최대ms,CPU%,접속수,처리99ms,처리최대ms,GC최대ms";

  constructor(private readonly directory: string, private readonly roster: LanRoster, private readonly load: LanServerLoad) {}

  write(klass: string): void {
    const load = this.load.take();
    const rows = this.roster.rows().filter((row) => row.level !== "gone");
    if (!klass || !rows.length) return;
    const now = new Date();
    const day = now.getFullYear() + String(now.getMonth() + 1).padStart(2, "0") + String(now.getDate()).padStart(2, "0");
    const time = now.toLocaleTimeString("ko-KR", { hour12: false });
    const pingLines = rows.map((row) => [time, row.name, String(row.ping ?? ""), row.level, row.place, String(row.rawPing ?? ""), String(Math.floor(row.silentMs / 1000))].map(LanPingLog.quote).join(","));
    this.append(join(this.directory, day + "_" + klass + "_ping.csv"), LanPingLog.PING_HEADER, pingLines);
    const serverLine = [time, load.lagP99Ms.toFixed(1), load.lagMaxMs.toFixed(1), load.cpuPercent.toFixed(0), String(rows.length), load.handleP99Ms.toFixed(2), load.handleMaxMs.toFixed(2), load.gcMaxMs.toFixed(1)].map(LanPingLog.quote).join(",");
    this.append(join(this.directory, day + "_" + klass + "_server.csv"), LanPingLog.SERVER_HEADER, [serverLine]);
  }

  private append(file: string, header: string, lines: string[]): void {
    mkdirSync(this.directory, { recursive: true });
    if (!existsSync(file)) appendFileSync(file, "﻿" + header + "\r\n", "utf8");
    appendFileSync(file, lines.join("\r\n") + "\r\n", "utf8");
  }

  private static quote(value: string): string {
    return '"' + (/^[=+\-@]/.test(value) ? "'" + value : value).replace(/"/g, '""') + '"';
  }
}
