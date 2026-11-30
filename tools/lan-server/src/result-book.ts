import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type LanCell = string | number | boolean;
export type LanRow = Record<string, LanCell>;
type LanSummary = { total: number; ok: number; failed: number; avg: number; p95: number; max: number };

export class LanResultBook {
  private static readonly COLUMNS: Array<[string, string, "text" | "number" | "flag"]> = [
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

  private readonly rows: LanRow[] = [];
  private readonly seen = new Map<string, string>();
  private fileBase = "";

  constructor(private readonly directory: string) {}

  begin(klass: string): void {
    this.rows.length = 0;
    this.seen.clear();
    const now = new Date();
    const two = (value: number) => String(value).padStart(2, "0");
    const stamp = now.getFullYear() + two(now.getMonth() + 1) + two(now.getDate()) + "-" + two(now.getHours()) + two(now.getMinutes()) + two(now.getSeconds());
    this.fileBase = stamp + "_" + klass;
  }

  add(key: string, raw: unknown, observed: Record<string, string>): void {
    if (!raw || typeof raw !== "object" || !("ok" in raw)) return;
    if (!this.fileBase) this.begin("direct");
    const reported = raw as Record<string, unknown>;
    const fingerprint = JSON.stringify(LanResultBook.COLUMNS.map(([field]) => reported[field]));
    if (this.seen.get(key) === fingerprint) return;
    this.seen.set(key, fingerprint);
    const source: Record<string, unknown> = { ...reported, ...observed };
    const row: LanRow = { key, time: new Date().toLocaleTimeString("ko-KR", { hour12: false }) };
    LanResultBook.COLUMNS.forEach(([field, , kind]) => {
      const value = source[field];
      if (kind === "flag") row[field] = value === true;
      else if (kind === "number") row[field] = Number(value) || 0;
      else row[field] = String(value ?? "").slice(0, 300);
    });
    this.rows.push(row);
    this.save();
  }

  latest(): LanRow[] {
    const byKey = new Map<LanCell, LanRow>();
    this.rows.forEach((row) => byKey.set(row.key, row));
    return Array.from(byKey.values());
  }

  byLoad(): Array<{ loadMs: number } & LanSummary> {
    const groups = new Map<number, Map<LanCell, LanRow>>();
    this.rows.filter((row) => Number(row.loadMs) > 0).forEach((row) => {
      const loadMs = Number(row.loadMs);
      const group = groups.get(loadMs) || new Map<LanCell, LanRow>();
      groups.set(loadMs, group.set(row.key, row));
    });
    return Array.from(groups.entries())
      .sort(([a], [b]) => b - a)
      .map(([loadMs, group]) => ({ loadMs, ...this.summarize(Array.from(group.values())) }));
  }

  summary(): LanSummary {
    return this.summarize(this.latest());
  }

  private summarize(rows: LanRow[]): LanSummary {
    const good = rows.filter((row) => row.ok);
    const largest = (field: string) => good.reduce((most, row) => Math.max(most, Number(row[field])), 0);
    const avg = good.length ? Math.round(good.reduce((sum, row) => sum + Number(row.avg), 0) / good.length) : 0;
    return { total: rows.length, ok: good.length, failed: rows.length - good.length, avg, p95: largest("p95"), max: largest("max") };
  }

  filePath(): string {
    return this.rows.length ? join(this.directory, this.fileBase + ".csv") : "";
  }

  private save(): void {
    mkdirSync(this.directory, { recursive: true });
    const header = ["시각", ...LanResultBook.COLUMNS.map(([, label]) => label)];
    const lines = this.rows.map((row) => [row.time, ...LanResultBook.COLUMNS.map(([field]) => row[field])].map(LanResultBook.escape).join(","));
    writeFileSync(join(this.directory, this.fileBase + ".csv"), "﻿" + [header.join(","), ...lines].join("\r\n"), "utf8");
    writeFileSync(join(this.directory, this.fileBase + ".json"), JSON.stringify({ summary: this.summary(), byLoad: this.byLoad(), rows: this.rows }, null, 2), "utf8");
  }

  private static escape(value: LanCell): string {
    const text = String(value);
    const safe = /^[=+\-@]/.test(text) ? "'" + text : text;
    return '"' + safe.replace(/"/g, '""') + '"';
  }
}
