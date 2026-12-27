/* 대회 규정집(md)을 나눠 줄 A4 인쇄용 PDF 로 만든다: node tools/rulebook-print.js [--html 확인용.html]
   규정을 고칠 때는 md 만 고치고 이 도구를 다시 돌린다. md 의 글자가 하나라도 빠지면 만들지 않는다. */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { pathToFileURL } = require("url");

class RulebookParser {
  static CLAUSE = /^([①-⑳])\s*(.*)$/;
  static ARTICLE = /^\*\*(제\d+조(?:의\d+)?)\s*\(([^)]*)\)\*\*\s*(.*)$/;

  constructor(markdown, folder) {
    this.lines = markdown.replace(/\r/g, "").split("\n");
    this.folder = folder;
    this.at = 0;
    this.html = [];
    this.title = "";
    this.subtitle = "";
    this.inArticle = false;
  }

  parse() {
    while (this.at < this.lines.length) this.block();
    return { title: this.title, subtitle: this.subtitle, body: this.html.join("\n").replace(/<\/div>\n<div class="half">/g, "</div><div class=\"half\">") + "</section>" };
  }

  inline(text) {
    return text
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
      .replace(/`(.+?)`/g, "<span class='key'>$1</span>")
      .replace(/·/g, "\u2060·");
  }

  block() {
    const line = this.lines[this.at];
    const article = line.match(RulebookParser.ARTICLE);
    const clause = line.match(RulebookParser.CLAUSE);
    if (!line.trim() || line === "---") this.at++;
    else if (line.startsWith("# ")) this.heading(line.slice(2));
    else if (line.startsWith("## ")) this.section("chapter", line.slice(3));
    else if (line.startsWith("### ")) this.section("appendix", line.slice(4));
    else if (line.startsWith("|")) this.table();
    else if (/^- /.test(line)) this.list("ul", /^- /);
    else if (/^\s*\d+\. /.test(line)) this.list("ol", /^\s*\d+\. /);
    else if (line.startsWith("![")) this.picture(line);
    else if (article) this.push(`${this.closeArticle()}<div class="article"><h3><span>${article[1]}</span> ${article[2]}</h3>` + (article[3] ? `<p>${this.inline(article[3])}</p>` : ""));
    else if (clause) this.push(`<div class="clause"><i>${clause[1]}</i><div>${this.inline(clause[2])}</div></div>`);
    else if (/^\*\*[^*]+\*\*$/.test(line)) this.titledTable(line.slice(2, -2));
    else if (/^\*[^*]+\*$/.test(line)) this.push(`<h4>${line.slice(1, -1)}</h4>`);
    else this.push(`<p>${this.inline(line)}</p>`);
  }

  closeArticle() {
    const close = this.inArticle ? "</div>" : "";
    this.inArticle = true;
    return close;
  }

  push(html) { this.html.push(html); this.at++; }

  heading(title) {
    this.title = title;
    this.at++;
    while (!this.lines[this.at].trim()) this.at++;
    this.subtitle = this.lines[this.at++];
  }

  section(kind, title) {
    const close = (this.inArticle ? "</div>" : "") + (this.html.length ? "</section>" : "");
    this.inArticle = false;
    this.push(`${close}<section class="${kind}"><h2>${title}</h2>`);
  }

  take(pattern) {
    const taken = [];
    while (this.at < this.lines.length && pattern.test(this.lines[this.at])) taken.push(this.lines[this.at++]);
    return taken;
  }

  list(tag, mark) {
    this.html.push(`<${tag}>${this.take(mark).map((line) => `<li>${this.inline(line.replace(mark, ""))}</li>`).join("")}</${tag}>`);
  }

  table() {
    const [head, , ...rows] = this.take(/^\|/).map((line) => line.replace(/^\||\|\s*$/g, "").split("|").map((cell) => cell.trim()));
    const kinds = head.map((_, col) => (Math.max(...rows.map((row) => row[col].length)) > 18 ? "long" : "short"));
    const cells = (row, tag) => row.map((cell, col) => `<${tag} class="${kinds[col]}${cell === "블루" ? " blue" : cell === "레드" ? " red" : ""}">${this.inline(cell)}</${tag}>`).join("");
    this.html.push(`<table><thead><tr>${cells(head, "th")}</tr></thead><tbody>${rows.map((row) => `<tr>${cells(row, "td")}</tr>`).join("")}</tbody></table>`);
  }

  titledTable(title) {
    this.push(`<div class="half"><h4>${title}</h4>`);
    while (!this.lines[this.at].trim()) this.at++;
    this.table();
    this.html.push("</div>");
  }

  picture(line) {
    this.push(`<figure>${fs.readFileSync(path.join(this.folder, line.match(/\((.+)\)/)[1]), "utf8")}</figure>`);
  }
}

class RulebookPage {
  static CSS = `
@page { size: A4; margin: 14mm 17mm 15mm;
  @bottom-left { content: "팀 배틀 아레나 e스포츠 대회 규정집"; font-family: "Malgun Gothic", sans-serif; font-size: 8pt; color: #666; }
  @bottom-right { content: counter(page) " / " counter(pages); font-family: "Malgun Gothic", sans-serif; font-size: 8pt; color: #666; } }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 9.8pt/1.5 "Malgun Gothic", "Nanum Gothic", sans-serif; color: #1c1c1c; word-break: keep-all; overflow-wrap: anywhere; }
header { border-top: 3px solid #2f5d3a; border-bottom: 1px solid #2f5d3a; padding: 4mm 0 3.5mm; margin-bottom: 4mm; text-align: center; }
h1 { margin: 0 0 1.5mm; font-size: 20pt; line-height: 1.3; }
header p { margin: 0; font-size: 9.5pt; color: #444; }
h2 { margin: 5mm 0 2mm; padding: 1mm 3mm; font-size: 12.5pt; line-height: 1.4; background: #e8f0e4; border-left: 4px solid #2f5d3a; break-after: avoid; }
section:first-of-type h2 { margin-top: 0; }
h3 { margin: 2.8mm 0 .6mm; font-size: 10.5pt; line-height: 1.5; break-after: avoid; }
h3 span { color: #2f5d3a; margin-right: 1mm; }
h4 { margin: 2.5mm 0 1mm; font-size: 10pt; break-after: avoid; }
p { margin: 0 0 1mm; orphans: 2; widows: 2; }
.clause { display: flex; gap: 1.6mm; margin: 0 0 .7mm; break-inside: avoid; }
.clause i { flex: none; font-style: normal; }
ul, ol { margin: 1mm 0 1.5mm; padding-left: 6mm; }
.chapter ol { padding-left: 10mm; }
li { margin-bottom: .5mm; break-inside: avoid; }
.key { border: 1px solid #999; border-radius: 3px; padding: 0 1mm; font-size: 9pt; }
table { width: 100%; margin: 2mm 0 2.5mm; border-collapse: collapse; font-size: 9.3pt; line-height: 1.45; break-inside: avoid; break-before: avoid; }
th, td { border: 1px solid #8b958a; padding: .75mm 2mm; text-align: center; }
th { background: #eef2ec; }
td.long { text-align: left; }
td.short { white-space: nowrap; }
th.blue { background: #dbe8f7; } th.red { background: #f9dcdc; }
figure { margin: 2mm 0; break-inside: avoid; text-align: center; }
figure svg { width: 78%; height: auto; }
.article, .appendix { break-inside: avoid; }
.chapter + .appendix { break-before: page; }
.chapter + .appendix h2 { margin-top: 0; }
.half { display: inline-block; width: 48.5%; vertical-align: top; }
.half + .half { margin-left: 3%; }
.appendix th, .appendix td { padding-top: .5mm; padding-bottom: .5mm; }
`;

  constructor(book) { this.book = book; }

  html() {
    const { title, subtitle, body } = this.book;
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${title}</title><style>${RulebookPage.CSS}</style></head><body><header><h1>${title}</h1><p>${subtitle}</p></header>${body}</body></html>`;
  }
}

class RulebookPrinter {
  static FOLDER = path.join(__dirname, "..", "docs", "30.team-battle");
  static SOURCE = path.join(RulebookPrinter.FOLDER, "30.team-battle-tournament-rules.md");
  static PDF = path.join(RulebookPrinter.FOLDER, "30.team-battle-tournament-rules.pdf");
  static BROWSERS = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];

  run(htmlCopy) {
    const markdown = fs.readFileSync(RulebookPrinter.SOURCE, "utf8");
    const html = new RulebookPage(new RulebookParser(markdown, RulebookPrinter.FOLDER).parse()).html();
    this.assertSameWords(markdown, html);
    if (htmlCopy) fs.writeFileSync(htmlCopy, html);
    this.print(html);
    console.log("만듦:", RulebookPrinter.PDF, fs.statSync(RulebookPrinter.PDF).size, "바이트");
  }

  assertSameWords(markdown, html) {
    const bare = (text) => text.replace(/[\s*`|#()\-\u2060]/g, "");
    const wanted = bare(markdown.replace(/^!\[.*$/gm, "").replace(/^\s*(\d+\.|-) /gm, "").replace(/^[|\- ]+$/gm, ""));
    const made = bare(html.replace(/^[\s\S]*?<body>/, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&amp;/g, "&"));
    if (wanted === made) return;
    let at = 0;
    while (wanted[at] === made[at]) at++;
    throw new Error(`규정집 글자가 다름: "${wanted.slice(at - 10, at + 30)}" / "${made.slice(at - 10, at + 30)}"`);
  }

  print(html) {
    const browser = RulebookPrinter.BROWSERS.find((file) => fs.existsSync(file));
    if (!browser) throw new Error("크롬이나 엣지가 없음");
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "rulebook-"));
    const page = path.join(work, "rulebook.html");
    fs.writeFileSync(page, html);
    execFileSync(browser, ["--headless", "--disable-gpu", "--no-pdf-header-footer", `--user-data-dir=${path.join(work, "profile")}`, `--print-to-pdf=${RulebookPrinter.PDF}`, pathToFileURL(page).href], { stdio: "ignore", timeout: 60000 });
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
}

new RulebookPrinter().run(process.argv[2] === "--html" ? process.argv[3] : "");
