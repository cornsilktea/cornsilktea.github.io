"use strict";
const fs = require("fs");
const path = require("path");

class TurboCheckPage {
  static ROOT = path.resolve(__dirname, "..", "..");
  static make(output) {
    const html = fs.readFileSync(path.join(TurboCheckPage.ROOT, "24.turbo-lap.html"), "utf8");
    const page = html.replace(/<script[^>]*access-guard\.js[^>]*><\/script>/, "").replace("<head>", '<head><base href="/"><script src="tools/turbo-check/page.js"></script>');
    const target = path.join(TurboCheckPage.ROOT, ".claude", output);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, page);
    console.log("/.claude/" + output + "?c=test");
  }
}

TurboCheckPage.make(process.argv[2] || "turbo-check.html");
