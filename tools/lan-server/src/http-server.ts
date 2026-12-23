import { readFile } from "node:fs/promises";
import { createServer, IncomingMessage, Server, ServerResponse } from "node:http";
import { extname, join } from "node:path";
import { LanConfig } from "./config";
import { LanDataRelay } from "./data-relay";
import { LanFirebaseRoom } from "./firebase-room";
import { LanNetworkInfo } from "./network-info";
import { LanObserver } from "./observer";
import { LanPeerHub } from "./peer-hub";
import { LanResultBook } from "./result-book";
import { LanRoster } from "./roster";

export interface LanServices {
  config: LanConfig;
  network: LanNetworkInfo;
  hub: LanPeerHub;
  book: LanResultBook;
  room: LanFirebaseRoom;
  relay: LanDataRelay;
  roster: LanRoster;
}

class LanHttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export class LanHttpServer {
  private static readonly PUBLIC_FILES: Record<string, string> = {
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
  private static readonly TEACHER_FILES: Record<string, string> = {
    "/": "tools/lan-server/teacher.html",
    "/common/lan-teacher-board.js": "common/lan-teacher-board.js",
    "/common/lan-teacher.js": "common/lan-teacher.js",
    "/common/qrcode.js": "common/qrcode.js"
  };
  private static readonly TYPES: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8"
  };
  private static readonly MAX_BODY = 100000;

  private readonly server: Server = createServer((request, response) => void this.handle(request, response));
  private readonly visitors = new Map<string, { address: string; sameSubnet: boolean; time: string }>();

  constructor(private readonly services: LanServices) {}

  listen(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.server.once("error", reject);
      this.server.listen(this.services.config.httpPort, "0.0.0.0", () => resolve());
    });
  }

  close(): void {
    this.server.close();
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    try {
      const path = new URL(request.url || "/", "http://localhost").pathname;
      if (request.method === "GET") await this.get(request, response, path);
      else if (request.method === "POST") await this.post(request, response, path);
      else throw new LanHttpError(405, "method");
    } catch (error) {
      const status = error instanceof LanHttpError ? error.status : 500;
      this.json(response, status, { error: error instanceof Error ? error.message : String(error) });
    }
  }

  private async get(request: IncomingMessage, response: ServerResponse, path: string): Promise<void> {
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
    if (!file) throw new LanHttpError(404, "not found");
    if (path === "/tools/lan-check.html") this.rememberVisitor(request);
    const content = await readFile(join(this.services.config.root, file));
    response.writeHead(200, { "Content-Type": LanHttpServer.TYPES[extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
    response.end(content);
  }

  private async post(request: IncomingMessage, response: ServerResponse, path: string): Promise<void> {
    if (!String(request.headers["content-type"]).startsWith("application/json")) throw new LanHttpError(415, "json only");
    if (path.startsWith("/api/direct/")) {
      this.json(response, 200, await this.direct(request, path, await this.body(request)));
      return;
    }
    this.requireTeacher(request);
    if (request.headers.origin !== "http://localhost:" + this.services.config.httpPort) throw new LanHttpError(403, "origin");
    this.json(response, 200, await this.command(path, await this.body(request)));
  }

  private async direct(request: IncomingMessage, path: string, body: Record<string, unknown>): Promise<object> {
    const key = "direct-" + this.clientAddress(request);
    if (path === "/api/direct/offer") {
      const sdp = await this.services.hub.accept(key + "-" + String(body.id).slice(0, 8), String(body.sdp), "");
      return { id: body.id, sdp };
    }
    if (path === "/api/direct/report") {
      this.services.book.add(key, body, new LanObserver(this.services.network).describe(this.clientAddress(request)));
      return {};
    }
    throw new LanHttpError(404, "not found");
  }

  private async command(path: string, body: Record<string, unknown>): Promise<object> {
    const room = this.services.room;
    const token = String(body.token || "");
    const refresh = String(body.refresh || "");
    if (path === "/api/start") {
      const klass = String(body.klass);
      if (!/^(?:[1-3]-[1-5]|contest)$/.test(klass) || !token) throw new LanHttpError(400, "반과 로그인이 필요합니다.");
      this.services.book.begin(klass);
      this.services.roster.clear();
      this.visitors.clear();
      await room.start(klass, token, refresh);
    } else if (path === "/api/token") {
      room.refreshToken(token, refresh);
    } else if (path === "/api/stop") {
      await room.stop();
      this.services.hub.closeAll();
      this.services.relay.reset();
      this.services.roster.clear();
    } else if (path === "/api/go") {
      const loadMs = Number(body.loadMs);
      if (!(loadMs >= 20 && loadMs <= 1000)) throw new LanHttpError(400, "전송 간격이 잘못됐습니다.");
      return { started: this.services.hub.startMeasuring(loadMs) };
    } else {
      throw new LanHttpError(404, "not found");
    }
    return this.state();
  }

  private state(): object {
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

  private rememberVisitor(request: IncomingMessage): void {
    const address = this.clientAddress(request);
    if (address === "127.0.0.1" || address === "::1") return;
    this.visitors.set(address, { address, sameSubnet: this.services.network.sameSubnet(address), time: new Date().toLocaleTimeString("ko-KR", { hour12: false }) });
  }

  private clientAddress(request: IncomingMessage): string {
    return (request.socket.remoteAddress || "").replace(/^::ffff:/, "");
  }

  private requireTeacher(request: IncomingMessage): void {
    const address = this.clientAddress(request);
    const loopback = address === "127.0.0.1" || address === "::1";
    const port = this.services.config.httpPort;
    const host = request.headers.host || "";
    if (!loopback || (host !== "localhost:" + port && host !== "127.0.0.1:" + port)) throw new LanHttpError(403, "teacher only");
  }

  private async body(request: IncomingMessage): Promise<Record<string, unknown>> {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request) {
      size += (chunk as Buffer).length;
      if (size > LanHttpServer.MAX_BODY) throw new LanHttpError(413, "too large");
      chunks.push(chunk as Buffer);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as Record<string, unknown>;
    } catch {
      throw new LanHttpError(400, "bad json");
    }
  }

  private json(response: ServerResponse, status: number, body: object): void {
    response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    response.end(JSON.stringify(body));
  }
}
