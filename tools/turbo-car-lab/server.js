"use strict";
const fs = require("fs");
const http = require("http");
const path = require("path");

class TurboCarLabServer {
  static PORT = Number(process.env.PORT) || 8796;
  static ROOT = path.resolve(__dirname, "..", "..");
  static OUTPUTS = /^(porsche|valkyrie|chiron)-lite\.glb$/;
  static TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary" };

  start() {
    http.createServer((request, response) => this.handle(request, response)).listen(TurboCarLabServer.PORT, "127.0.0.1");
    console.log("http://localhost:" + TurboCarLabServer.PORT + "/tools/turbo-car-lab/index.html");
  }

  handle(request, response) {
    const url = new URL(request.url, "http://localhost");
    if (request.method === "POST" && url.pathname === "/__save-car") return this.save(url.searchParams.get("name") || "", request, response);
    const file = path.join(TurboCarLabServer.ROOT, decodeURIComponent(url.pathname));
    if (!file.startsWith(TurboCarLabServer.ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { response.writeHead(404).end(); return; }
    response.writeHead(200, { "Content-Type": TurboCarLabServer.TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
    fs.createReadStream(file).pipe(response);
  }

  save(name, request, response) {
    if (!TurboCarLabServer.OUTPUTS.test(name)) { response.writeHead(400).end(); return; }
    const chunks = [];
    request.on("data", chunk => chunks.push(chunk));
    request.on("end", () => {
      const bytes = Buffer.concat(chunks);
      fs.writeFileSync(path.join(TurboCarLabServer.ROOT, "img", "turbo", name), bytes);
      response.writeHead(200).end(String(bytes.length));
    });
  }
}

new TurboCarLabServer().start();
