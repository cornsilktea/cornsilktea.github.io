"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanHttpServer = void 0;
const promises_1 = require("node:fs/promises");
const node_http_1 = require("node:http");
const node_path_1 = require("node:path");
const observer_1 = require("./observer");
class LanHttpError extends Error {
    status;
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
class LanHttpServer {
    services;
    static PUBLIC_FILES = {
        "/tools/lan-check.html": "tools/lan-check.html",
        "/common/theme.css": "common/theme.css",
        "/common/firebase-config.js": "common/firebase-config.js",
        "/common/account-login.js": "common/account-login.js",
        "/common/lan-link.js": "common/lan-link.js",
        "/common/lan-check.js": "common/lan-check.js",
        "/common/lan-tree.js": "common/lan-tree.js",
        "/common/lan-database.js": "common/lan-database.js",
        "/common/lan-session.js": "common/lan-session.js"
    };
    static TEACHER_FILES = {
        "/": "tools/lan-server/teacher.html",
        "/common/lan-teacher-board.js": "common/lan-teacher-board.js",
        "/common/lan-teacher.js": "common/lan-teacher.js",
        "/common/qrcode.js": "common/qrcode.js"
    };
    static TYPES = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8"
    };
    static MAX_BODY = 100000;
    server = (0, node_http_1.createServer)((request, response) => void this.handle(request, response));
    visitors = new Map();
    constructor(services) {
        this.services = services;
    }
    listen() {
        return new Promise((resolve, reject) => {
            this.server.once("error", reject);
            this.server.listen(this.services.config.httpPort, "0.0.0.0", () => resolve());
        });
    }
    close() {
        this.server.close();
    }
    async handle(request, response) {
        try {
            const path = new URL(request.url || "/", "http://localhost").pathname;
            if (request.method === "GET")
                await this.get(request, response, path);
            else if (request.method === "POST")
                await this.post(request, response, path);
            else
                throw new LanHttpError(405, "method");
        }
        catch (error) {
            const status = error instanceof LanHttpError ? error.status : 500;
            this.json(response, status, { error: error instanceof Error ? error.message : String(error) });
        }
    }
    async get(request, response, path) {
        if (path === "/api/state") {
            this.requireTeacher(request);
            this.json(response, 200, this.state());
            return;
        }
        let file = LanHttpServer.PUBLIC_FILES[path];
        if (!file && LanHttpServer.TEACHER_FILES[path]) {
            this.requireTeacher(request);
            file = LanHttpServer.TEACHER_FILES[path];
        }
        if (!file)
            throw new LanHttpError(404, "not found");
        if (path === "/tools/lan-check.html")
            this.rememberVisitor(request);
        const content = await (0, promises_1.readFile)((0, node_path_1.join)(this.services.config.root, file));
        response.writeHead(200, { "Content-Type": LanHttpServer.TYPES[(0, node_path_1.extname)(file)] || "application/octet-stream", "Cache-Control": "no-store" });
        response.end(content);
    }
    async post(request, response, path) {
        if (!String(request.headers["content-type"]).startsWith("application/json"))
            throw new LanHttpError(415, "json only");
        if (path.startsWith("/api/direct/")) {
            this.json(response, 200, await this.direct(request, path, await this.body(request)));
            return;
        }
        this.requireTeacher(request);
        if (request.headers.origin !== "http://localhost:" + this.services.config.httpPort)
            throw new LanHttpError(403, "origin");
        this.json(response, 200, await this.command(path, await this.body(request)));
    }
    async direct(request, path, body) {
        const key = "direct-" + this.clientAddress(request);
        if (path === "/api/direct/offer") {
            const sdp = await this.services.hub.accept(key + "-" + String(body.id).slice(0, 8), String(body.sdp), "");
            return { id: body.id, sdp };
        }
        if (path === "/api/direct/report") {
            this.services.book.add(key, body, new observer_1.LanObserver(this.services.network).describe(this.clientAddress(request)));
            return {};
        }
        throw new LanHttpError(404, "not found");
    }
    async command(path, body) {
        const room = this.services.room;
        const token = String(body.token || "");
        const refresh = String(body.refresh || "");
        if (path === "/api/start") {
            const klass = String(body.klass);
            if (!/^(?:[1-3]-[1-5]|contest)$/.test(klass) || !token)
                throw new LanHttpError(400, "반과 로그인이 필요합니다.");
            this.services.book.begin(klass);
            this.services.roster.clear();
            this.visitors.clear();
            await room.start(klass, token, refresh);
        }
        else if (path === "/api/token") {
            room.refreshToken(token, refresh);
        }
        else if (path === "/api/stop") {
            await room.stop();
            this.services.hub.closeAll();
            this.services.relay.reset();
            this.services.roster.clear();
        }
        else if (path === "/api/go") {
            const loadMs = Number(body.loadMs);
            if (!(loadMs >= 20 && loadMs <= 1000))
                throw new LanHttpError(400, "전송 간격이 잘못됐습니다.");
            return { started: this.services.hub.startMeasuring(loadMs) };
        }
        else {
            throw new LanHttpError(404, "not found");
        }
        return this.state();
    }
    state() {
        return {
            klass: this.services.room.activeClass(),
            error: this.services.room.problem(),
            connected: this.services.hub.openCount(),
            students: this.services.roster.rows(),
            addresses: this.services.network.addresses(),
            port: this.services.config.httpPort,
            udpPort: this.services.config.udpPort,
            visitors: Array.from(this.visitors.values()),
            summary: this.services.book.summary(),
            byLoad: this.services.book.byLoad(),
            rows: this.services.book.latest(),
            file: this.services.book.filePath()
        };
    }
    rememberVisitor(request) {
        const address = this.clientAddress(request);
        if (address === "127.0.0.1" || address === "::1")
            return;
        this.visitors.set(address, { address, sameSubnet: this.services.network.sameSubnet(address), time: new Date().toLocaleTimeString("ko-KR", { hour12: false }) });
    }
    clientAddress(request) {
        return (request.socket.remoteAddress || "").replace(/^::ffff:/, "");
    }
    requireTeacher(request) {
        const address = this.clientAddress(request);
        const loopback = address === "127.0.0.1" || address === "::1";
        const port = this.services.config.httpPort;
        const host = request.headers.host || "";
        if (!loopback || (host !== "localhost:" + port && host !== "127.0.0.1:" + port))
            throw new LanHttpError(403, "teacher only");
    }
    async body(request) {
        const chunks = [];
        let size = 0;
        for await (const chunk of request) {
            size += chunk.length;
            if (size > LanHttpServer.MAX_BODY)
                throw new LanHttpError(413, "too large");
            chunks.push(chunk);
        }
        try {
            return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        }
        catch {
            throw new LanHttpError(400, "bad json");
        }
    }
    json(response, status, body) {
        response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        response.end(JSON.stringify(body));
    }
}
exports.LanHttpServer = LanHttpServer;
