"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanPingLog = void 0;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
class LanPingLog {
    directory;
    roster;
    load;
    static EVERY_MS = 5000;
    static PING_HEADER = "시각,이름,핑ms,신호,있는곳,원값ms,무응답초";
    static SERVER_HEADER = "시각,서버지연99ms,서버지연최대ms,CPU%,접속수,처리99ms,처리최대ms,GC최대ms";
    constructor(directory, roster, load) {
        this.directory = directory;
        this.roster = roster;
        this.load = load;
    }
    write(klass) {
        const load = this.load.take();
        const rows = this.roster.rows().filter((row) => row.level !== "gone");
        if (!klass || !rows.length)
            return;
        const now = new Date();
        const day = now.getFullYear() + String(now.getMonth() + 1).padStart(2, "0") + String(now.getDate()).padStart(2, "0");
        const time = now.toLocaleTimeString("ko-KR", { hour12: false });
        const pingLines = rows.map((row) => [time, row.name, String(row.ping ?? ""), row.level, row.place, String(row.rawPing ?? ""), String(Math.floor(row.silentMs / 1000))].map(LanPingLog.quote).join(","));
        this.append((0, node_path_1.join)(this.directory, day + "_" + klass + "_ping.csv"), LanPingLog.PING_HEADER, pingLines);
        const serverLine = [time, load.lagP99Ms.toFixed(1), load.lagMaxMs.toFixed(1), load.cpuPercent.toFixed(0), String(rows.length), load.handleP99Ms.toFixed(2), load.handleMaxMs.toFixed(2), load.gcMaxMs.toFixed(1)].map(LanPingLog.quote).join(",");
        this.append((0, node_path_1.join)(this.directory, day + "_" + klass + "_server.csv"), LanPingLog.SERVER_HEADER, [serverLine]);
    }
    append(file, header, lines) {
        (0, node_fs_1.mkdirSync)(this.directory, { recursive: true });
        if (!(0, node_fs_1.existsSync)(file))
            (0, node_fs_1.appendFileSync)(file, "﻿" + header + "\r\n", "utf8");
        (0, node_fs_1.appendFileSync)(file, lines.join("\r\n") + "\r\n", "utf8");
    }
    static quote(value) {
        return '"' + (/^[=+\-@]/.test(value) ? "'" + value : value).replace(/"/g, '""') + '"';
    }
}
exports.LanPingLog = LanPingLog;
