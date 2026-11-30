"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanPingLog = void 0;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
class LanPingLog {
    directory;
    roster;
    static EVERY_MS = 5000;
    constructor(directory, roster) {
        this.directory = directory;
        this.roster = roster;
    }
    write(klass) {
        const rows = this.roster.rows().filter((row) => row.level !== "gone");
        if (!klass || !rows.length)
            return;
        const now = new Date();
        const day = now.getFullYear() + String(now.getMonth() + 1).padStart(2, "0") + String(now.getDate()).padStart(2, "0");
        const file = (0, node_path_1.join)(this.directory, day + "_" + klass + "_ping.csv");
        (0, node_fs_1.mkdirSync)(this.directory, { recursive: true });
        if (!(0, node_fs_1.existsSync)(file))
            (0, node_fs_1.appendFileSync)(file, "\ufeff시각,이름,핑ms,신호,있는곳\r\n", "utf8");
        const time = now.toLocaleTimeString("ko-KR", { hour12: false });
        const quote = (value) => '"' + (/^[=+\-@]/.test(value) ? "'" + value : value).replace(/"/g, '""') + '"';
        (0, node_fs_1.appendFileSync)(file, rows.map((row) => [time, row.name, String(row.ping ?? ""), row.level, row.place].map(quote).join(",") + "\r\n").join(""), "utf8");
    }
}
exports.LanPingLog = LanPingLog;
