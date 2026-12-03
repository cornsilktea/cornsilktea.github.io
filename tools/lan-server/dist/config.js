"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanConfig = void 0;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
class LanConfig {
    root = (0, node_path_1.resolve)(__dirname, "..", "..", "..");
    httpPort = Number(process.env.LAN_PORT || 8787);
    udpPort = Number(process.env.LAN_UDP_PORT || 8788);
    openBrowser = !process.env.LAN_NO_OPEN;
    autoClass = process.env.LAN_CLASS || "";
    adminUrl = "https://cornsilktea.github.io/admin.html";
    resultDirectory = process.env.LAN_RESULTS || (0, node_path_1.join)(this.root, "lan-results");
    dbUrl = (process.env.LAN_DB_URL || this.readDbUrl()).replace(/\/+$/, "");
    renewUrl = process.env.LAN_TOKEN_URL || "https://securetoken.googleapis.com/v1/token?key=" + this.readApiKey();
    readApiKey() {
        const source = (0, node_fs_1.readFileSync)((0, node_path_1.join)(this.root, "common", "firebase-config.js"), "utf8");
        const found = /API_KEY:\s*"([^"]+)"/.exec(source);
        if (!found)
            throw new Error("common/firebase-config.js 에서 API_KEY 를 찾지 못했습니다.");
        return found[1];
    }
    readDbUrl() {
        const source = (0, node_fs_1.readFileSync)((0, node_path_1.join)(this.root, "common", "firebase-config.js"), "utf8");
        const found = /DB_URL:\s*"([^"]+)"/.exec(source);
        if (!found)
            throw new Error("common/firebase-config.js 에서 DB_URL 을 찾지 못했습니다.");
        return found[1];
    }
}
exports.LanConfig = LanConfig;
