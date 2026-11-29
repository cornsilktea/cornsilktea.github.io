import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export class LanConfig {
  readonly root = resolve(__dirname, "..", "..", "..");
  readonly httpPort = Number(process.env.LAN_PORT || 8787);
  readonly udpPort = Number(process.env.LAN_UDP_PORT || 8788);
  readonly openBrowser = !process.env.LAN_NO_OPEN;
  readonly resultDirectory = process.env.LAN_RESULTS || join(this.root, "lan-results");
  readonly dbUrl = (process.env.LAN_DB_URL || this.readDbUrl()).replace(/\/+$/, "");

  private readDbUrl(): string {
    const source = readFileSync(join(this.root, "common", "firebase-config.js"), "utf8");
    const found = /DB_URL:\s*"([^"]+)"/.exec(source);
    if (!found) throw new Error("common/firebase-config.js 에서 DB_URL 을 찾지 못했습니다.");
    return found[1];
  }
}
