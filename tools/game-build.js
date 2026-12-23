/* 게임 버전 번호 올리기 — 학생 화면 자동 새로고침용(2026-12-23 선생님 요청). 설명: docs/common/auto-refresh.md
     node tools/game-build.js           내용이 바뀐 게임만 번호를 올린다(커밋 직전에, ?v= 까지 다 고친 뒤에 한 번)
     node tools/game-build.js --check   빠뜨린 게임이 있는지만 본다(푸시 전)
   게임 HTML 과 그 HTML 이 불러오는 우리 .js·.css 를 모두 합친 값(hash)이 build.json 에 적힌 것과 다르면 "바뀐 게임"이다.
   그래서 공용 common/*.js 를 고치면 그것을 쓰는 게임이 모두 함께 올라간다. 30번·45번은 따로 있는 도구가 맡는다. */
const fs = require("fs"), path = require("path"), crypto = require("crypto");

class GamePage {
  static TAG = /<script[^>]*src="common\/auto-refresh\.js[^>]*><\/script>/;
  static LOCAL = /(?:src|href)="((?:common|games)\/[^"?]+\.(?:js|css))(?:\?[^"]*)?"/g;

  constructor(root, file) { this.root = root; this.file = file; this.html = this.read(file); this.tag = (this.html.match(GamePage.TAG) || [""])[0]; }

  read(file) { return fs.readFileSync(path.join(this.root, file), "utf8").replace(/\r\n/g, "\n"); }
  setting(name) { return (this.tag.match(new RegExp("data-" + name + '="([^"]*)"')) || ["", ""])[1]; }

  get build() { return Number(this.setting("build")) || 0; }
  get buildFile() { return this.setting("file"); }
  /* HTML 이 부르는 파일 + 게임 폴더의 파일(코드에서 늦게 불러오는 것까지 놓치지 않으려고) */
  get parts() {
    const folder = path.posix.dirname(this.buildFile), own = fs.existsSync(path.join(this.root, folder)) ? fs.readdirSync(path.join(this.root, folder), { recursive: true }) : [];
    const mine = own.map(name => folder + "/" + name.replace(/\\/g, "/")).filter(name => /\.(js|css|json)$/.test(name) && name !== this.buildFile);
    return [...new Set([...[...this.html.matchAll(GamePage.LOCAL)].map(found => found[1]), ...mine])].sort();
  }

  recorded() { try { return JSON.parse(this.read(this.buildFile)); } catch (error) { return { build: 0, hash: "" }; } }

  hash() {
    const sum = crypto.createHash("sha256").update(this.html.replace(/data-build="\d*"/, ""));
    this.parts.forEach(part => sum.update("\n" + part + "\n" + this.read(part)));
    return sum.digest("hex").slice(0, 16);
  }

  problems() {
    if (!this.tag) return ["auto-refresh.js 줄이 없습니다"];
    const found = [], recorded = this.recorded(), before = this.html.slice(0, this.html.indexOf(this.tag));
    if (!before.includes("common/build-gate.js")) found.push("build-gate.js 가 auto-refresh.js 앞에 없습니다");
    if (!/^games\/[^/]+\/build\.json$/.test(this.buildFile)) found.push("data-file 이 games/<게임>/build.json 이 아닙니다: " + this.buildFile);
    if (!this.setting("buttons")) found.push("data-buttons 가 비었습니다");
    this.missingIds().forEach(id => found.push("없는 버튼·입력칸: #" + id));
    if (this.build !== recorded.build) found.push("번호가 다릅니다: 화면 " + this.build + " / build.json " + recorded.build);
    if (this.hash() !== recorded.hash) found.push("내용이 바뀌었는데 번호를 올리지 않았습니다 → node tools/game-build.js");
    return found;
  }

  missingIds() {
    const ids = ["buttons", "code"].flatMap(name => [...this.setting(name).matchAll(/#([\w-]+)/g)].map(found => found[1]));
    const text = this.html + this.parts.map(part => this.read(part)).join("\n");
    return ids.filter(id => !new RegExp("id=\\\\?[\"']" + id + "\\\\?[\"']").test(text));
  }

  bump(today) {
    const recorded = this.recorded();
    if (this.build && this.build === recorded.build && this.hash() === recorded.hash) return 0;
    const next = Math.max(today * 100 + 1, Math.max(this.build, recorded.build) + 1), source = fs.readFileSync(path.join(this.root, this.file), "utf8");
    fs.writeFileSync(path.join(this.root, this.file), source.replace(this.tag, () => this.tag.replace(/data-build="\d*"/, 'data-build="' + next + '"')));
    fs.writeFileSync(path.join(this.root, this.buildFile), JSON.stringify({ build: next, hash: this.hash() }) + "\n");
    return next;
  }
}

class GameBuilds {
  /* 24번부터는 모든 게임이 대상이다. 새 게임도 저절로 검사에 들어온다. 여기 적힌 번호만 뺀다 */
  static FIRST = 24;
  static EXEMPT = new Map([[26, "개인전"], [27, "개인전"], [28, "개인전"], [29, "개인전"], [30, "tools/team-battle-build.js"], [45, "tools/arena-war-make.js"]]);

  constructor(root) { this.root = root; }

  pages() {
    return fs.readdirSync(this.root).filter(file => /^\d+\..+\.html$/.test(file)).map(file => [parseInt(file, 10), file])
      .filter(([number]) => number >= GameBuilds.FIRST && !GameBuilds.EXEMPT.has(number)).sort((a, b) => a[0] - b[0]).map(([, file]) => new GamePage(this.root, file));
  }

  check() {
    const pages = this.pages(), bad = pages.map(page => [page.file, page.problems()]).filter(([, problems]) => problems.length);
    bad.forEach(([file, problems]) => problems.forEach(problem => console.error("문제 " + file + " — " + problem)));
    console.log("자동 새로고침: 게임 " + pages.length + "개 · 문제 " + bad.length);
    if (bad.length) process.exitCode = 1;
  }

  bump() {
    const now = new Date(), today = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    const raised = this.pages().filter(page => page.tag).map(page => [page.file, page.bump(today)]).filter(([, build]) => build);
    raised.forEach(([file, build]) => console.log(file + " → " + build));
    console.log(raised.length ? "번호를 올린 게임 " + raised.length + "개" : "바뀐 게임이 없습니다");
    this.check();
  }

  run(args) { if (args.includes("--check")) this.check(); else this.bump(); }
}

if (require.main === module) new GameBuilds(path.join(__dirname, "..")).run(process.argv.slice(2));
module.exports = { GamePage, GameBuilds };
