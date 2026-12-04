// 사용: node tools/lan-ping-report.js lan-results/20261201_2-5_ping.csv [비교용 핑ms(기본 700)]
// 교실 서버가 5초마다 남기는 ping.csv(시각,이름,핑ms,신호,있는곳)를 읽어 지연 요약을 낸다.
const fs = require("fs");
const path = require("path");

class PingCsvReader {
  constructor(file) {
    this.file = file;
  }

  rows() {
    const text = fs.readFileSync(this.file, "utf8").replace(/^﻿/, "");
    const lines = text.split(/\r?\n/).filter((line) => line.trim());
    const first = this.cells(lines[0]);
    const hasHeader = !Number.isFinite(Number(first[2])) || first[2] === "";
    const header = hasHeader ? first : ["시각", "이름", "핑", "신호", "있는곳"];
    const column = (names) => header.findIndex((cell) => names.some((name) => cell.includes(name)));
    const index = { time: column(["시각", "time"]), name: column(["이름", "name"]), ping: column(["핑", "ping"]), level: column(["신호", "level"]), place: column(["있는", "place"]), raw: column(["원값", "raw"]) };
    if (index.time < 0 || index.name < 0 || index.ping < 0) throw new Error("머리줄을 못 알아봤습니다: " + header.join(" | "));
    return lines.slice(hasHeader ? 1 : 0).map((line) => {
      const cell = this.cells(line);
      const ping = cell[index.ping] === "" ? null : Number(cell[index.ping]);
      const place = index.place < 0 ? "" : cell[index.place].replace(/\(.*\)/, "");
      const rawText = index.raw < 0 ? "" : cell[index.raw];
      const raw = rawText === "" || rawText === undefined ? null : Number(rawText);
      return { time: cell[index.time], name: cell[index.name], ping: Number.isFinite(ping) ? ping : null, raw: Number.isFinite(raw) ? raw : null, level: index.level < 0 ? "" : cell[index.level], place };
    });
  }

  cells(line) {
    const result = [];
    let current = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') { current += '"'; i++; }
        else if (ch === '"') quoted = false;
        else current += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ",") { result.push(current); current = ""; }
      else current += ch;
    }
    result.push(current);
    return result;
  }
}

class Spread {
  constructor(values) {
    this.sorted = [...values].sort((a, b) => a - b);
  }

  get count() { return this.sorted.length; }

  at(fraction) {
    if (!this.count) return NaN;
    return this.sorted[Math.min(this.count - 1, Math.floor(fraction * this.count))];
  }

  mean() { return this.count ? this.sorted.reduce((a, b) => a + b, 0) / this.count : NaN; }

  share(test) { return this.count ? this.sorted.filter(test).length / this.count : NaN; }
}

class ServerLoadLog {
  constructor(file) {
    this.file = file;
    this.entries = this.read();
  }

  read() {
    if (!fs.existsSync(this.file)) return [];
    const cells = new PingCsvReader(this.file);
    const lines = fs.readFileSync(this.file, "utf8").replace(/^﻿/, "").split(/\r?\n/).filter((line) => line.trim()).slice(1);
    return lines.map((line) => {
      const cell = cells.cells(line);
      return { time: cell[0], lagP99: Number(cell[1]), lagMax: Number(cell[2]), cpu: Number(cell[3]), connected: Number(cell[4]), handleP99: Number(cell[5]), handleMax: Number(cell[6]), gcMax: Number(cell[7]) };
    });
  }

  at(time) {
    return this.entries.find((entry) => entry.time === time) || null;
  }

  describe(time) {
    const entry = this.at(time);
    return entry ? "서버 지연 99% " + entry.lagP99.toFixed(0) + "ms·최대 " + entry.lagMax.toFixed(0) + "ms, CPU " + entry.cpu.toFixed(0) + "%" : "서버 기록 없음";
  }

  print() {
    console.log("== 서버(노트북) 부하 — 서버 지연은 노트북 프로그램이 늦게 반응한 시간 ==");
    if (!this.entries.length) {
      console.log("서버 기록 파일이 없습니다(예전 기록이거나 파일이 없음): " + path.basename(this.file));
      console.log("");
      return;
    }
    const lag = new Spread(this.entries.map((entry) => entry.lagMax));
    const cpu = new Spread(this.entries.map((entry) => entry.cpu));
    console.log("기록 " + this.entries.length + "번(5초마다)  서버 지연 최대값: 중앙 " + PingReport.ms(lag.at(0.5)) + ", 95% " + PingReport.ms(lag.at(0.95)) + ", 최대 " + PingReport.ms(lag.at(1)) + "  CPU: 중앙 " + PingReport.ms(cpu.at(0.5)).replace("ms", "%") + ", 최대 " + PingReport.ms(cpu.at(1)).replace("ms", "%"));
    const handled = this.entries.filter((entry) => Number.isFinite(entry.handleMax));
    if (handled.length) {
      const handleMax = new Spread(handled.map((entry) => entry.handleMax));
      const gc = new Spread(handled.map((entry) => entry.gcMax));
      console.log("실제 처리 시간(메시지 하나를 서버가 처리한 시간, 타이머 한계 없음): 5초 최대값 중앙 " + handleMax.at(0.5).toFixed(2) + "ms, 95% " + handleMax.at(0.95).toFixed(2) + "ms, 최대 " + handleMax.at(1).toFixed(2) + "ms  GC 정지 최대 " + gc.at(1).toFixed(1) + "ms");
    }
    const worst = [...this.entries].sort((a, b) => b.lagMax - a.lagMax).slice(0, 5);
    worst.forEach((entry) => console.log(entry.time + "  서버 지연 최대 " + entry.lagMax.toFixed(0) + "ms, 99% " + entry.lagP99.toFixed(0) + "ms, CPU " + entry.cpu.toFixed(0) + "%, 접속 " + entry.connected + "명"));
    console.log("서버 지연이 100ms 안팎 이상이면 노트북 쪽 원인, 거의 0이면 와이파이 쪽 원인으로 봅니다. (윈도우 타이머 한계로 서버 지연은 평소에도 10~16ms 나옵니다. 실제 처리 시간이 더 정확합니다.)");
    console.log("");
  }
}

class PingReport {
  constructor(rows, internetPing, serverLoad) {
    this.rows = rows;
    this.internetPing = internetPing;
    this.serverLoad = serverLoad;
    this.measured = rows.filter((row) => row.ping !== null);
  }

  static GAME_PLACE = "게임중";

  static ms(value) { return Number.isFinite(value) ? Math.round(value) + "ms" : "-"; }

  static percent(value) { return Number.isFinite(value) ? (value * 100).toFixed(1) + "%" : "-"; }

  summaryLine(label, rows) {
    const spread = new Spread(rows.map((row) => row.ping));
    return [label.padEnd(14), String(spread.count).padStart(5), PingReport.ms(spread.at(0.5)).padStart(7), PingReport.ms(spread.mean()).padStart(7), PingReport.ms(spread.at(0.95)).padStart(7), PingReport.ms(spread.at(0.99)).padStart(7), PingReport.ms(spread.at(1)).padStart(7), PingReport.percent(spread.share((ms) => ms <= 40)).padStart(7), PingReport.percent(spread.share((ms) => ms > 100)).padStart(7)].join(" ");
  }

  header(first) {
    return [first.padEnd(14), "표본".padStart(5), "중앙".padStart(7), "평균".padStart(7), "95%".padStart(7), "99%".padStart(7), "최대".padStart(7), "≤40".padStart(7), ">100".padStart(7)].join(" ");
  }

  group(keyOf) {
    const groups = new Map();
    this.measured.forEach((row) => {
      const key = keyOf(row);
      groups.set(key, [...(groups.get(key) || []), row]);
    });
    return [...groups.entries()];
  }

  print() {
    const all = new Spread(this.measured.map((row) => row.ping));
    const noAnswer = this.rows.length - this.measured.length;
    const names = new Set(this.rows.map((row) => row.name));
    console.log("== 전체 ==");
    console.log("기록 " + this.rows.length + "줄, 핑 있는 표본 " + this.measured.length + ", 응답 없음 " + noAnswer + ", 학생 " + names.size + "명");
    console.log(this.header("구분"));
    console.log(this.summaryLine("전체", this.measured));
    console.log("");
    this.printLevels();
    this.printPlaces();
    this.printStudents();
    this.printBursts();
    this.serverLoad.print();
    this.printVerdict(all);
  }

  printLevels() {
    console.log("== 신호 색 비율(표본 기준) ==");
    this.group((row) => row.level || "(없음)").sort((a, b) => b[1].length - a[1].length).forEach(([level, rows]) => {
      console.log(level.padEnd(8) + String(rows.length).padStart(6) + "  " + PingReport.percent(rows.length / this.measured.length));
    });
    console.log("");
  }

  printPlaces() {
    console.log("== 있는 곳별 ==");
    console.log(this.header("있는 곳"));
    this.group((row) => row.place || "(없음)").sort((a, b) => b[1].length - a[1].length).forEach(([place, rows]) => console.log(this.summaryLine(place.slice(0, 12), rows)));
    console.log("");
  }

  printStudents() {
    const inGame = this.measured.filter((row) => row.place === PingReport.GAME_PLACE);
    const byName = new Map();
    inGame.forEach((row) => byName.set(row.name, [...(byName.get(row.name) || []), row]));
    const students = [...byName.entries()].filter(([, rows]) => rows.length >= 5);
    console.log("== 학생별(게임중만, 95% 나쁜 순, 전원 " + students.length + "명) ==");
    console.log(["이름".padEnd(14), "표본".padStart(5), "중앙".padStart(7), "평균".padStart(7), "≤40".padStart(7), "≤100".padStart(7), "95%".padStart(7), "99%".padStart(7), "최대".padStart(7)].join(" "));
    students.sort((a, b) => new Spread(b[1].map((row) => row.ping)).at(0.95) - new Spread(a[1].map((row) => row.ping)).at(0.95)).forEach(([name, rows]) => {
      const spread = new Spread(rows.map((row) => row.ping));
      console.log([name.slice(0, 8).padEnd(14), String(spread.count).padStart(5), PingReport.ms(spread.at(0.5)).padStart(7), PingReport.ms(spread.mean()).padStart(7), PingReport.percent(spread.share((ms) => ms <= 40)).padStart(7), PingReport.percent(spread.share((ms) => ms <= 100)).padStart(7), PingReport.ms(spread.at(0.95)).padStart(7), PingReport.ms(spread.at(0.99)).padStart(7), PingReport.ms(spread.at(1)).padStart(7)].join(" "));
    });
    console.log("");
  }

  printBursts() {
    const bySecond = this.group((row) => row.time);
    const slow = bySecond.map(([time, rows]) => ({ time, count: rows.length, slow: rows.filter((row) => row.ping > 100).length, worst: Math.max(...rows.map((row) => row.ping)) })).filter((tick) => tick.slow >= 3).sort((a, b) => b.slow - a.slow).slice(0, 10);
    console.log("== 같은 순간 여러 명이 100ms 넘은 때(3명 이상, 교실 와이파이·노트북 의심) ==");
    if (!slow.length) console.log("없음");
    slow.forEach((tick) => console.log(tick.time + "  " + tick.slow + "/" + tick.count + "명 느림, 최악 " + PingReport.ms(tick.worst) + "  (" + this.serverLoad.describe(tick.time) + ")"));
    console.log("");
  }

  printVerdict(all) {
    const median = all.at(0.5);
    const p95 = all.at(0.95);
    console.log("== 비교 ==");
    console.log("인터넷 핑 " + this.internetPing + "ms  →  교실 서버 중앙 " + PingReport.ms(median) + " (약 " + (this.internetPing / median).toFixed(0) + "배 빠름), 95% " + PingReport.ms(p95));
    console.log("통과 기준(docs/common/lan-relay-notes.md): 95% 100ms 이하 → " + (p95 <= 100 ? "통과" : "미달"));
    console.log("같은 반 Firebase 실제 경기 핑 중앙값 기록: 202ms");
  }
}

class ClipboardCopy {
  constructor() {
    this.lines = [];
    this.print = console.log.bind(console);
  }

  start() {
    console.log = (...parts) => {
      const line = parts.join(" ");
      this.lines.push(line);
      this.print(line);
    };
  }

  finish() {
    console.log = this.print;
    if (process.platform !== "win32") return this.print("(클립보드 복사는 윈도우에서만 됩니다)");
    const result = require("child_process").spawnSync("clip", { input: Buffer.from("﻿" + this.lines.join("\r\n"), "utf16le") });
    this.print(result.status === 0 ? "\n>> 위 결과를 클립보드에 복사했습니다. 채팅에 붙여넣기(Ctrl+V) 하세요." : "\n>> 클립보드 복사에 실패했습니다. 화면을 직접 복사하세요.");
  }
}

class PingReportMain {
  static run(argv) {
    const copy = new ClipboardCopy();
    copy.start();
    PingReportMain.report(argv);
    copy.finish();
  }

  static report(argv) {
    const excluded = (argv.find((arg) => arg.startsWith("--exclude=")) || "").replace("--exclude=", "").split(",").filter(Boolean);
    const positional = argv.filter((arg) => !arg.startsWith("--"));
    const file = positional[0];
    if (!file) {
      console.log("사용: node tools/lan-ping-report.js <ping.csv 경로> [비교용 핑ms] [--exclude=이름,이름] [--places=게임중,대기방] [--raw] [--students-only]");
      console.log("회색(화면 꺼짐) 표본은 늘 뺍니다. 노트북에서 접속한 교사 계정은 --exclude 로 뺍니다.");
      process.exit(1);
    }
    const useRaw = argv.includes("--raw");
    const all = new PingCsvReader(path.resolve(file)).rows().map((row) => (useRaw ? { ...row, ping: row.raw } : row));
    if (useRaw) console.log("원값 모드: 5개 중간값이 아니라 잰 값 그대로 계산(원값 열이 없는 예전 기록은 표본이 0)");
    const onlyPlaces = (argv.find((arg) => arg.startsWith("--places=")) || "").replace("--places=", "").split(",").filter(Boolean);
    const studentsOnly = argv.includes("--students-only");
    const isStudent = (row) => !studentsOnly || /^\d/.test(row.name);
    const rows = all.filter((row) => row.level !== "gray" && !excluded.includes(row.name) && isStudent(row) && (!onlyPlaces.length || onlyPlaces.includes(row.place)));
    if (studentsOnly) console.log("학생만 계산: 이름이 학번(숫자)으로 시작하지 않는 계정(교사 등) " + all.filter((row) => !isStudent(row)).length + "줄 제외");
    if (onlyPlaces.length) console.log("있는 곳 필터: " + onlyPlaces.join(", ") + "만 계산");
    console.log("빼낸 표본: 회색(화면 꺼짐) " + all.filter((row) => row.level === "gray").length + "줄, 제외 이름 " + all.filter((row) => excluded.includes(row.name)).length + "줄\n");
    new PingReport(rows, Number(positional[1]) || 700, new ServerLoadLog(path.resolve(file).replace(/_ping\.csv$/, "_server.csv"))).print();
  }
}

PingReportMain.run(process.argv.slice(2));
