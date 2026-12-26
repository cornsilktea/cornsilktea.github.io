const fs = require("fs");
const path = require("path");

class TeamBattleBuild {
  static ROOT = path.join(__dirname, "..");
  static GAME = path.join(TeamBattleBuild.ROOT, "30.team-battle-arena.html");
  static FILE = path.join(TeamBattleBuild.ROOT, "games", "30.team-battle", "build.json");
  static PATTERN = /(class ArenaBuild \{\s*static NUMBER = )(\d+)(;)/;

  static STYLE_PATTERN = /(30\.team-battle-(?:arena|phone)\.css\?v=)([^"]+)(")/g;

  styleVersion() {
    const found = [...fs.readFileSync(TeamBattleBuild.GAME, "utf8").matchAll(TeamBattleBuild.STYLE_PATTERN)].map((match) => match[2]);
    if (found.length !== 2) throw new Error("30번 CSS 주소 두 개(arena·phone)의 ?v= 를 찾지 못했습니다.");
    return found[0] === found[1] ? found[0] : found.join(" · ");
  }

  inGame() {
    const found = fs.readFileSync(TeamBattleBuild.GAME, "utf8").match(TeamBattleBuild.PATTERN);
    if (!found) throw new Error("ArenaBuild.NUMBER 를 찾지 못했습니다.");
    return Number(found[2]);
  }

  inFile() {
    return Number(JSON.parse(fs.readFileSync(TeamBattleBuild.FILE, "utf8")).build);
  }

  next() {
    const now = new Date();
    const day = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    return Math.max(day * 100 + 1, Math.max(this.inGame(), this.inFile()) + 1);
  }

  bump() {
    const number = this.next();
    const game = fs.readFileSync(TeamBattleBuild.GAME, "utf8");
    fs.writeFileSync(TeamBattleBuild.GAME, game.replace(TeamBattleBuild.PATTERN, "$1" + number + "$3").replace(TeamBattleBuild.STYLE_PATTERN, "$1" + number + "$3"));
    fs.writeFileSync(TeamBattleBuild.FILE, '{ "build": ' + number + " }\n");
    console.log("빌드 번호: " + number);
  }

  check() {
    const game = this.inGame();
    const file = this.inFile();
    if (game !== file) {
      console.error("빌드 번호가 다릅니다: 게임 " + game + " / build.json " + file);
      process.exitCode = 1;
      return;
    }
    if (this.styleVersion() !== String(game)) {
      console.error("CSS 주소의 ?v= 가 빌드 번호와 다릅니다: " + this.styleVersion() + " / " + game);
      process.exitCode = 1;
      return;
    }
    console.log("빌드 번호 일치: " + game);
  }

  run(args) {
    if (args.includes("--check")) this.check();
    else this.bump();
  }
}

new TeamBattleBuild().run(process.argv.slice(2));
