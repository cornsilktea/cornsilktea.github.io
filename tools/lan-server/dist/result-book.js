"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanResultBook = void 0;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
class LanResultBook {
    directory;
    static COLUMNS = [
        ["name", "이름", "text"],
        ["klass", "반", "text"],
        ["mode", "방식", "text"],
        ["ip", "기기IP", "text"],
        ["band", "대역", "text"],
        ["wifi", "노트북와이파이", "text"],
        ["loadMs", "부하간격ms", "number"],
        ["ok", "성공", "flag"],
        ["avg", "평균ms", "number"],
        ["p95", "95%ms", "number"],
        ["max", "최대ms", "number"],
        ["lost", "유실", "number"],
        ["sent", "보냄", "number"],
        ["firebaseMs", "Firebase왕복ms", "number"],
        ["connectMs", "연결ms", "number"],
        ["cause", "실패원인", "text"],
        ["detail", "상세", "text"],
        ["local", "기기후보", "text"],
        ["remote", "노트북후보", "text"],
        ["permission", "권한", "text"],
        ["agent", "브라우저", "text"]
    ];
    rows = [];
    seen = new Map();
    fileBase = "";
    constructor(directory) {
        this.directory = directory;
    }
    begin(klass) {
        this.rows.length = 0;
        this.seen.clear();
        const now = new Date();
        const two = (value) => String(value).padStart(2, "0");
        const stamp = now.getFullYear() + two(now.getMonth() + 1) + two(now.getDate()) + "-" + two(now.getHours()) + two(now.getMinutes()) + two(now.getSeconds());
        this.fileBase = stamp + "_" + klass;
    }
    add(key, raw, observed) {
        if (!raw || typeof raw !== "object" || !("ok" in raw))
            return;
        if (!this.fileBase)
            this.begin("direct");
        const reported = raw;
        const fingerprint = JSON.stringify(LanResultBook.COLUMNS.map(([field]) => reported[field]));
        if (this.seen.get(key) === fingerprint)
            return;
        this.seen.set(key, fingerprint);
        const source = { ...reported, ...observed };
        const row = { key, time: new Date().toLocaleTimeString("ko-KR", { hour12: false }) };
        LanResultBook.COLUMNS.forEach(([field, , kind]) => {
            const value = source[field];
            if (kind === "flag")
                row[field] = value === true;
            else if (kind === "number")
                row[field] = Number(value) || 0;
            else
                row[field] = String(value ?? "").slice(0, 300);
        });
        this.rows.push(row);
        this.save();
    }
    latest() {
        const byKey = new Map();
        this.rows.forEach((row) => byKey.set(row.key, row));
        return Array.from(byKey.values());
    }
    byLoad() {
        const groups = new Map();
        this.rows.filter((row) => Number(row.loadMs) > 0).forEach((row) => {
            const loadMs = Number(row.loadMs);
            const group = groups.get(loadMs) || new Map();
            groups.set(loadMs, group.set(row.key, row));
        });
        return Array.from(groups.entries())
            .sort(([a], [b]) => b - a)
            .map(([loadMs, group]) => ({ loadMs, ...this.summarize(Array.from(group.values())) }));
    }
    summary() {
        return this.summarize(this.latest());
    }
    summarize(rows) {
        const good = rows.filter((row) => row.ok);
        const largest = (field) => good.reduce((most, row) => Math.max(most, Number(row[field])), 0);
        const avg = good.length ? Math.round(good.reduce((sum, row) => sum + Number(row.avg), 0) / good.length) : 0;
        return { total: rows.length, ok: good.length, failed: rows.length - good.length, avg, p95: largest("p95"), max: largest("max") };
    }
    filePath() {
        return this.rows.length ? (0, node_path_1.join)(this.directory, this.fileBase + ".csv") : "";
    }
    save() {
        (0, node_fs_1.mkdirSync)(this.directory, { recursive: true });
        const header = ["시각", ...LanResultBook.COLUMNS.map(([, label]) => label)];
        const lines = this.rows.map((row) => [row.time, ...LanResultBook.COLUMNS.map(([field]) => row[field])].map(LanResultBook.escape).join(","));
        (0, node_fs_1.writeFileSync)((0, node_path_1.join)(this.directory, this.fileBase + ".csv"), "﻿" + [header.join(","), ...lines].join("\r\n"), "utf8");
        (0, node_fs_1.writeFileSync)((0, node_path_1.join)(this.directory, this.fileBase + ".json"), JSON.stringify({ summary: this.summary(), byLoad: this.byLoad(), rows: this.rows }, null, 2), "utf8");
    }
    static escape(value) {
        const text = String(value);
        const safe = /^[=+\-@]/.test(text) ? "'" + text : text;
        return '"' + safe.replace(/"/g, '""') + '"';
    }
}
exports.LanResultBook = LanResultBook;
