// 44번 긴 글 줄 나누기. 산문은 문장 끝에서 줄을 바꾸고, 한 줄에 안 들어가는 긴 문장은 고른 길이로 나눈다(끝에 두세 글자만 남지 않게).
// 시(줄이 원래 행인 글)는 행을 그대로 두고 너무 긴 행만 고르게 나눈다. 실행: node tools/typing-rewrap.js  (글 파일을 고쳐 쓰고 타수를 다시 센다)
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");
const { KeystrokeCounter } = vm.runInNewContext(fs.readFileSync(path.join(root, "games/44.typing/44.typing-core.js"), "utf8") + "\n;({KeystrokeCounter})", { Math, Set, Array, Number, String, Infinity, Object, JSON });

class LineWrapper {
  static WIDTH = { ko: 30, en: 56 };
  static PROSE = new Set(["ko-silence", "ko-buckwheat", "ko-luckyday", "ko-camellia", "ko-springspring", "ko-declaration", "ko-honggildong", "en-lastleaf", "en-magi", "en-happyprince", "en-selfishgiant", "en-gettysburg", "en-aesop", "en-alice", "en-declaration", "en-duckling"]);

  static len(text) { return Array.from(text).length; }

  static sentences(text) {
    return text.split(/(?<=[.!?。…]["'”’)]?)\s+/).map((s) => s.trim()).filter(Boolean);
  }

  static balanced(sentence, width) {
    const total = LineWrapper.len(sentence);
    const pieces = Math.ceil(total / width);
    if (pieces <= 1) return [sentence];
    const goal = total / pieces;
    const tooShort = (lines) => LineWrapper.len(lines[lines.length - 1]) < goal * 0.6 || lines.length > pieces;
    const withCommas = LineWrapper.split(sentence, width, pieces, goal, true);
    if (!tooShort(withCommas)) return withCommas;
    return LineWrapper.split(sentence, width, pieces, goal, false);
  }

  static split(sentence, width, pieces, goal, preferCommas) {
    const words = sentence.split(" ");
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const next = line ? line + " " + word : word;
      const remainingPieces = pieces - lines.length;
      const commaBreak = preferCommas && remainingPieces > 1 && /[,，]$/.test(line) && LineWrapper.len(line) >= goal * 0.65;
      if (line && (commaBreak || LineWrapper.len(next) > width || (remainingPieces > 1 && LineWrapper.len(next) > goal + LineWrapper.len(word) / 2))) { lines.push(line); line = word; }
      else line = next;
    });
    if (line) lines.push(line);
    return lines.some((l) => LineWrapper.len(l) > width) ? LineWrapper.greedy(words, width) : lines;
  }

  static greedy(words, width) {
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const next = line ? line + " " + word : word;
      if (line && LineWrapper.len(next) > width) { lines.push(line); line = word; } else line = next;
    });
    if (line) lines.push(line);
    return lines;
  }

  static prose(lines, width) {
    const out = [];
    let line = "";
    LineWrapper.sentences(lines.join(" ").replace(/\s+/g, " ")).forEach((sentence) => {
      const next = line ? line + " " + sentence : sentence;
      if (LineWrapper.len(next) <= width) { line = next; return; }
      if (line) out.push(line);
      line = "";
      const parts = LineWrapper.balanced(sentence, width);
      parts.slice(0, -1).forEach((part) => out.push(part));
      line = parts[parts.length - 1];
    });
    if (line) out.push(line);
    return out;
  }

  static verse(lines, width) {
    return lines.flatMap((line) => (LineWrapper.len(line) > width ? LineWrapper.balanced(line, width) : [line]));
  }
}

for (const lang of ["ko", "en"]) {
  const file = path.join(root, "games/44.typing/texts", lang + ".json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  list.forEach((text) => {
    const width = LineWrapper.WIDTH[lang];
    text.lines = LineWrapper.PROSE.has(text.id) ? LineWrapper.prose(text.lines, width) : LineWrapper.verse(text.lines, width);
    text.keystrokes = KeystrokeCounter.ofLines(text.lines);
    const shortest = Math.min(...text.lines.map(LineWrapper.len));
    const last = text.lines[text.lines.length - 1];
    console.log(text.id.padEnd(18), String(text.keystrokes).padStart(4) + "타", String(text.lines.length).padStart(3) + "줄", "가장 짧은 줄 " + shortest, "| 끝:", last.slice(-12));
  });
  fs.writeFileSync(file, JSON.stringify(list, null, 2) + "\n");
}
