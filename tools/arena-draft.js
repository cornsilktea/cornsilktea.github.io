const fs = require("fs");
const path = require("path");

class ArenaStatsBlock {
  static of(html, name) { return name.includes(".") ? new ArenaClassFieldBlock(html, name) : new ArenaStatsBlock(html, name); }
  constructor(html, name) {
    this.html = html;
    this.name = name;
    this.start = this.findStart();
    if (this.start < 0) throw new Error("찾지 못했어요: " + name);
    this.end = html.indexOf("};", this.start);
  }
  findStart() { return this.html.indexOf('static STATS = { name: "' + this.name + '"'); }
  get text() { return this.html.slice(this.start, this.end); }
  withValue(text, key, value) {
    const rule = new RegExp("(^|[^A-Za-z])(" + key + "): (-?[0-9.]+)");
    const found = text.match(rule);
    if (!found) throw new Error(this.name + " 에 " + key + " 값이 없어요");
    return { text: text.replace(rule, "$1$2: " + value), before: Number(found[3]) };
  }
  patched(changes, log) {
    let text = this.text;
    for (const [key, value] of Object.entries(changes)) {
      const step = this.withValue(text, key, value);
      text = step.text;
      log.push(this.name + " " + key + " " + step.before + " → " + value);
    }
    return this.html.slice(0, this.start) + text + this.html.slice(this.end);
  }
}

class ArenaClassFieldBlock extends ArenaStatsBlock {
  findStart() {
    const [className, field] = this.name.split(".");
    const classAt = this.html.indexOf("class " + className + " ");
    if (classAt < 0) return -1;
    const fieldAt = this.html.indexOf("static " + field + " = {", classAt);
    const nextClass = this.html.indexOf("\n  class ", classAt + 1);
    return fieldAt < 0 || (nextClass > 0 && fieldAt > nextClass) ? -1 : fieldAt;
  }
}

class ArenaDraftBuilder {
  static SOURCE = "30.team-battle-arena.html";
  static TARGET = "30.team-battle-arena.draft.html";
  constructor(root, draftFile) {
    this.root = root;
    this.draft = JSON.parse(fs.readFileSync(draftFile, "utf8"));
  }
  build() {
    let html = fs.readFileSync(path.join(this.root, ArenaDraftBuilder.SOURCE), "utf8");
    const log = [];
    for (const [name, changes] of Object.entries(this.draft.stats)) html = ArenaStatsBlock.of(html, name).patched(changes, log);
    fs.writeFileSync(path.join(this.root, ArenaDraftBuilder.TARGET), html, "utf8");
    return log;
  }
}

class ArenaDraftCli {
  static run(args) {
    const root = path.resolve(__dirname, "..");
    const draftFile = path.resolve(root, args[0] || "docs/30.team-battle/30.team-battle-balance-draft.json");
    const log = new ArenaDraftBuilder(root, draftFile).build();
    console.log(log.join("\n"));
    console.log("만든 사본: " + ArenaDraftBuilder.TARGET + " (커밋하지 않음, 시뮬레이션: ?c=test&sim)");
  }
}

ArenaDraftCli.run(process.argv.slice(2));
