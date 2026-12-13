interface TypingTeacherIo {
  read(path: string): Promise<unknown>;
  patch(values: Record<string, unknown>): Promise<void>;
}

interface TypingStudentLine {
  uid: string;
  cls: string;
  row: TypingBoardRow;
  number: StudentNumber | null;
  person: string;
}

interface TypingAlert {
  student: TypingStudentLine;
  key: string;
  language: TypingLanguage;
  average: number;
  best: number;
  textId: string;
  at: number;
  reasons: string;
}

class TypingTeacherClasses {
  static readonly NONE = "none";

  static list(): { id: string; label: string }[] {
    const classes: { id: string; label: string }[] = [];
    for (let grade = 1; grade <= 3; grade++) for (let cls = 1; cls <= 5; cls++) classes.push({ id: grade + "-" + cls, label: grade + "-" + cls });
    return classes.concat([{ id: TypingTeacherClasses.NONE, label: "미분류" }]);
  }
}

class TypingTeacherDom {
  static make(tag: string, text = "", className = ""): HTMLElement {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  static button(text: string, onClick: () => void): HTMLButtonElement {
    const button = TypingTeacherDom.make("button", text) as HTMLButtonElement;
    button.type = "button";
    button.addEventListener("click", onClick);
    return button;
  }

  static dialog(title: string): { box: HTMLElement; body: HTMLElement; close: () => void } {
    const shade = TypingTeacherDom.make("div");
    shade.style.cssText = "position:fixed;inset:0;z-index:200;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px;";
    const box = TypingTeacherDom.make("div");
    box.style.cssText = "background:var(--sg-panel,#fff);color:var(--sg-ink,#222);border-radius:10px;max-width:720px;width:100%;max-height:86vh;overflow:auto;padding:18px 20px;box-shadow:0 10px 40px rgba(0,0,0,.3);";
    const head = TypingTeacherDom.make("div");
    head.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;";
    head.appendChild(TypingTeacherDom.make("h3", title));
    const close = (): void => shade.remove();
    head.appendChild(TypingTeacherDom.button("닫기", close));
    const body = TypingTeacherDom.make("div");
    box.append(head, body);
    shade.appendChild(box);
    shade.addEventListener("click", (event) => { if (event.target === shade) close(); });
    document.body.appendChild(shade);
    return { box, body, close };
  }

  static when(at: number): string {
    const date = new Date(at);
    return (date.getMonth() + 1) + "/" + date.getDate() + " " + String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
  }
}

class TypingCsv {
  static download(name: string, rows: (string | number)[][]): void {
    const text = "﻿" + rows.map((row) => row.map((cell) => { const value = String(cell); return /[",\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value; }).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }
}

class TypingTeacherPanel {
  private readonly catalog = new LongTextCatalog();
  private setup: TypingAssessmentSetup = TypingAssessmentRules.emptySetup();
  private review: Record<string, Record<string, string>> = {};
  private cls = "";
  private students: TypingStudentLine[] = [];
  private mode: "score" | "alert" = "score";
  private opened = false;
  private readonly subs = TypingTeacherDom.make("div", "", "tool-subs");
  private readonly grid = TypingTeacherDom.make("div", "", "class-grid");
  private readonly bar = TypingTeacherDom.make("div", "", "actions");
  private readonly msg = TypingTeacherDom.make("p", "", "msg");
  private readonly table = TypingTeacherDom.make("div", "", "stats-box");

  constructor(private readonly io: TypingTeacherIo, private readonly body: HTMLElement, private readonly toggle: HTMLElement) {}

  bind(): void {
    this.toggle.addEventListener("click", () => {
      const open = this.body.hidden;
      this.body.hidden = !open;
      this.toggle.textContent = open ? "접기" : "펼치기";
      this.toggle.setAttribute("aria-expanded", open ? "true" : "false");
      if (open && !this.opened) void this.firstOpen();
    });
  }

  private async firstOpen(): Promise<void> {
    this.opened = true;
    this.body.append(this.subs, this.grid, this.bar, this.msg, this.table);
    this.renderSubs();
    this.say("불러오는 중…");
    await Promise.all([this.catalog.load(), this.loadSetup(), this.loadReview()]);
    this.renderGrid();
    this.renderBar();
    this.say("반을 고르면 그 반 학생의 점수표가 나옵니다.");
  }

  private say(text: string): void { this.msg.textContent = text; }

  private async loadSetup(): Promise<void> { this.setup = TypingAssessmentRules.setupFrom(await this.io.read("portal/typing")); }
  private async loadReview(): Promise<void> { this.review = (await this.io.read("typingReview") as Record<string, Record<string, string>> | null) ?? {}; }

  private renderSubs(): void {
    this.subs.textContent = "";
    ([["score", "수행평가 점수표"], ["alert", "확인 필요"]] as const).forEach(([mode, label]) => {
      const button = TypingTeacherDom.button(label, () => { this.mode = mode; this.renderSubs(); void this.showMode(); });
      button.classList.toggle("on", this.mode === mode);
      button.setAttribute("aria-pressed", this.mode === mode ? "true" : "false");
      this.subs.appendChild(button);
    });
  }

  private async showMode(): Promise<void> {
    this.grid.style.display = this.mode === "score" ? "" : "none";
    this.renderBar();
    this.table.textContent = "";
    if (this.mode === "alert") await this.renderAlerts();
    else if (this.cls) await this.loadClass(this.cls);
  }

  private renderGrid(): void {
    this.grid.textContent = "";
    TypingTeacherClasses.list().forEach((item) => {
      const button = TypingTeacherDom.button("", () => void this.loadClass(item.id));
      button.appendChild(TypingTeacherDom.make("span", item.label));
      button.setAttribute("aria-pressed", item.id === this.cls ? "true" : "false");
      this.grid.appendChild(button);
    });
  }

  private renderBar(): void {
    this.bar.textContent = "";
    if (this.mode === "score") {
      this.bar.append(
        TypingTeacherDom.button("평가 글 지정", () => this.openPicker()),
        TypingTeacherDom.button("점수표 설정", () => this.openScale()),
        TypingTeacherDom.button("🔄 새로고침", () => { if (this.cls) void this.loadClass(this.cls); }),
        TypingTeacherDom.button("CSV 내려받기", () => this.downloadCsv())
      );
      const label = TypingTeacherDom.make("label");
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = this.setup.reveal;
      check.addEventListener("change", () => void this.saveSetup({ ...this.setup, reveal: check.checked }, check.checked ? "학생에게 예상 점수를 보여 줍니다." : "학생에게 점수를 숨겼습니다."));
      label.append(check, document.createTextNode(" 학생에게 예상 점수 공개"));
      this.bar.appendChild(label);
    } else {
      this.bar.appendChild(TypingTeacherDom.button("🔄 새로고침", () => void this.renderAlerts()));
    }
  }

  private studentsOf(cls: string, rows: Record<string, TypingBoardRow> | null): TypingStudentLine[] {
    return Object.entries(rows ?? {}).filter(([, row]) => row && typeof row.n === "string").map(([uid, row]) => ({ uid, cls, row, number: StudentNumber.parse(row.n), person: AccountName.person(row.n) }))
      .sort((a, b) => (a.number?.number ?? 99) - (b.number?.number ?? 99) || a.person.localeCompare(b.person, "ko"));
  }

  private async loadClass(cls: string): Promise<void> {
    this.cls = cls;
    this.renderGrid();
    this.say("읽는 중…");
    try {
      await Promise.all([this.loadSetup(), this.loadReview()]);
      this.students = this.studentsOf(cls, await this.io.read("typingBoard/" + cls) as Record<string, TypingBoardRow> | null);
      this.renderTable();
      this.say(this.setupLine() + " · 학생 " + this.students.length + "명");
    } catch (error) {
      this.say("읽지 못했습니다(" + (error instanceof Error ? error.message : String(error)) + "). 데이터베이스규칙.json 을 Firebase 콘솔에 게시했는지 확인해 주세요.");
    }
  }

  private setupLine(): string {
    const part = (language: TypingLanguage): string => TypingLanguageLabel.NAMES[language] + " " + (this.setup[language].length ? this.setup[language].map((id) => this.catalog.title(id)).join(", ") : "미지정");
    return "평가 글 — " + part("ko") + " / " + part("en");
  }

  private bestsOf(student: TypingStudentLine): Record<string, TypingBest> {
    const bests: Record<string, TypingBest> = {};
    Object.entries(student.row.b ?? {}).forEach(([textId, kpm]) => { bests[textId] = { key: "", kpm: Number(kpm) || 0, accuracy: 100, at: 0 }; });
    return bests;
  }

  private scoreOf(student: TypingStudentLine, language: TypingLanguage): { cells: string; average: TypingAverage; score: number | null } {
    const bests = this.bestsOf(student);
    const average = AssessmentAggregator.average(this.setup[language], bests);
    const cells = this.setup[language].map((id) => bests[id] ? String(bests[id].kpm) : "-").join(" ");
    return { cells, average, score: AssessmentScale.score(average.average, this.setup.scale[language]) };
  }

  private renderTable(): void {
    this.table.textContent = "";
    if (!this.students.length) { this.table.appendChild(TypingTeacherDom.make("p", "이 반에는 아직 긴 글 연습 기록이 없습니다.", "msg")); return; }
    const table = document.createElement("table");
    const head = document.createElement("tr");
    ["번호", "이름", "한글 5편 최고", "한글 평균", "점수", "영어 5편 최고", "영어 평균", "점수", "합계", ""].forEach((title) => head.appendChild(TypingTeacherDom.make("th", title)));
    table.appendChild(head);
    const alerts = new Set(this.alertsOf(this.students).map((alert) => alert.student.uid));
    this.students.forEach((student) => {
      const tr = document.createElement("tr");
      const ko = this.scoreOf(student, "ko");
      const en = this.scoreOf(student, "en");
      const name = TypingTeacherDom.make("td", student.person, "rank-name");
      name.style.cssText = "cursor:pointer;color:#D97B4F;text-decoration:underline;";
      name.addEventListener("click", () => void this.openStudent(student));
      const total = ko.score === null && en.score === null ? "-" : String((ko.score ?? 0) + (en.score ?? 0));
      [student.number ? String(student.number.number) : "-"].forEach((text) => tr.appendChild(TypingTeacherDom.make("td", text)));
      tr.appendChild(name);
      [ko.cells || "-", ko.average.average === null ? "-" : ko.average.average + " (" + ko.average.used + ")", ko.score === null ? "-" : String(ko.score),
        en.cells || "-", en.average.average === null ? "-" : en.average.average + " (" + en.average.used + ")", en.score === null ? "-" : String(en.score), total,
        alerts.has(student.uid) ? "⚠ 확인 필요" : ""].forEach((text) => tr.appendChild(TypingTeacherDom.make("td", text)));
      table.appendChild(tr);
    });
    this.table.appendChild(table);
    this.table.appendChild(TypingTeacherDom.make("p", "평균 옆 괄호는 평균에 들어간 편수(정확도 92% 이상 기록이 있는 지정 글 수)입니다. 이름을 누르면 그 학생의 최근 기록이 나옵니다.", "hint"));
  }

  private rowsCsv(): (string | number)[][] {
    const rows: (string | number)[][] = [["반", "번호", "이름", "한글 평균", "한글 편수", "한글 점수", "영어 평균", "영어 편수", "영어 점수", "합계"]];
    this.students.forEach((student) => {
      const ko = this.scoreOf(student, "ko");
      const en = this.scoreOf(student, "en");
      rows.push([student.cls, student.number?.number ?? "", student.person, ko.average.average ?? "", ko.average.used, ko.score ?? "", en.average.average ?? "", en.average.used, en.score ?? "", (ko.score ?? 0) + (en.score ?? 0)]);
    });
    return rows;
  }

  private downloadCsv(): void {
    if (!this.students.length) { this.say("먼저 반을 골라 주세요."); return; }
    TypingCsv.download("타자수행평가_" + this.cls + ".csv", this.rowsCsv());
  }

  private alertsOf(students: readonly TypingStudentLine[]): TypingAlert[] {
    const alerts: TypingAlert[] = [];
    students.forEach((student) => {
      const reviewed = this.review[student.uid] ?? {};
      Object.entries(student.row.s ?? {}).forEach(([key, row]) => {
        if (reviewed[key]) return;
        const language = TypingAssessmentRules.languageOf(row.x);
        const labels = row.r.split(",").map((code) => CheatSuspicionAnalyzer.LABELS[code as TypingSuspicion] ?? code).join(", ");
        alerts.push({ student, key, language, average: row.v || (language === "ko" ? student.row.ka : student.row.ea) || 0, best: row.t, textId: row.x, at: row.at, reasons: labels });
      });
      LongTextCatalog.LANGUAGES.forEach((language) => {
        const average = (language === "ko" ? student.row.ka : student.row.ea) ?? 0;
        const entries = Object.entries(student.row.b ?? {}).filter(([textId]) => TypingAssessmentRules.languageOf(textId) === language);
        if (!entries.length) return;
        const [textId, best] = entries.reduce((a, b) => (b[1] > a[1] ? b : a));
        const key = "d" + language + best;
        const sameRecordFlagged = Object.values(student.row.s ?? {}).some((row) => row.x === textId && row.t === best);
        if (reviewed[key] || sameRecordFlagged || !CheatSuspicionAnalyzer.bestVersusAverage(best, average)) return;
        alerts.push({ student, key, language, average, best, textId, at: 0, reasons: CheatSuspicionAnalyzer.LABELS.double });
      });
    });
    return alerts.sort((a, b) => b.at - a.at);
  }

  private async renderAlerts(): Promise<void> {
    this.table.textContent = "";
    this.say("모든 반 기록을 읽는 중…");
    try {
      await this.loadReview();
      const board = (await this.io.read("typingBoard") as Record<string, Record<string, TypingBoardRow>> | null) ?? {};
      const students = Object.entries(board).flatMap(([cls, rows]) => this.studentsOf(cls, rows));
      const alerts = this.alertsOf(students);
      this.say(alerts.length ? "확인이 필요한 기록 " + alerts.length + "건" : "확인이 필요한 기록이 없습니다.");
      alerts.forEach((alert) => this.table.appendChild(this.alertRow(alert)));
    } catch (error) {
      this.say("읽지 못했습니다(" + (error instanceof Error ? error.message : String(error)) + ").");
    }
  }

  private alertRow(alert: TypingAlert): HTMLElement {
    const row = TypingTeacherDom.make("div");
    row.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--sg-line-mid,#ddd);";
    const who = alert.student.number ? alert.student.number.label + " " + alert.student.person : (alert.student.cls === "none" ? "미분류 " : alert.student.cls + "반 ") + alert.student.person;
    const when = alert.at ? ", " + TypingTeacherDom.when(alert.at) : "";
    const text = TypingTeacherDom.make("span", who + " · " + TypingLanguageLabel.NAMES[alert.language] + " · 평균 " + alert.average + "타 · 최고 " + alert.best + "타(" + this.catalog.title(alert.textId) + when + ") · 확인 필요");
    text.style.cssText = "flex:1 1 320px;";
    const why = TypingTeacherDom.make("small", alert.reasons);
    why.style.cssText = "display:block;color:var(--sg-ink-soft,#888);";
    text.appendChild(why);
    row.append(text,
      TypingTeacherDom.button("기록 보기", () => void this.openStudent(alert.student)),
      TypingTeacherDom.button("정상 처리", () => void this.decide(alert, "ok", row)),
      TypingTeacherDom.button("기록 무효", () => void this.decide(alert, "void", row)));
    return row;
  }

  private async decide(alert: TypingAlert, verdict: "ok" | "void", row: HTMLElement): Promise<void> {
    if (verdict === "void" && !confirm(alert.student.person + " 학생의 " + alert.best + "타 기록을 평가에서 뺄까요? (기록은 지우지 않고 무효로 표시합니다)")) return;
    try {
      const values: Record<string, unknown> = { ["typingReview/" + alert.student.uid + "/" + alert.key]: verdict };
      if (verdict === "void") Object.assign(values, await this.voidPatch(alert));
      await this.io.patch(values);
      (this.review[alert.student.uid] ??= {})[alert.key] = verdict;
      row.remove();
      this.say(verdict === "ok" ? "정상 처리했습니다." : "무효 처리했습니다. 학생이 다음에 접속하면 최고 기록이 다시 계산됩니다.");
    } catch (error) {
      this.say("저장하지 못했습니다(" + (error instanceof Error ? error.message : String(error)) + ").");
    }
  }

  private async voidPatch(alert: TypingAlert): Promise<Record<string, unknown>> {
    const typing = await this.io.read("users/" + alert.student.uid + "/typing") as { best?: Record<string, TypingBest>; recent?: Record<string, unknown> } | null;
    const voided = new Set(Object.entries(this.review[alert.student.uid] ?? {}).filter(([, v]) => v === "void").map(([k]) => k).concat([alert.key]));
    const recent = TypingAttemptCodec.list(typing?.recent?.[alert.language]);
    const textId = alert.textId;
    const best = typing?.best?.[textId];
    const pool = recent.filter((attempt) => attempt.textId === textId);
    if (best && !pool.some((attempt) => attempt.key === best.key)) pool.push({ key: best.key, textId, kpm: best.kpm, accuracy: best.accuracy, at: best.at, rhythm: { events: 0, meanMs: 0, sdMs: 0, minMs: 0 }, keystrokes: 0, blurs: 0 });
    const fallback = alert.key.startsWith("d") ? AssessmentAggregator.bestFrom(pool.filter((attempt) => attempt.kpm !== alert.best), voided) : AssessmentAggregator.bestFrom(pool, voided);
    const path = "typingBoard/" + alert.student.cls + "/" + alert.student.uid + "/b/" + textId;
    if (alert.key.startsWith("d") && best) (this.review[alert.student.uid] ??= {})[best.key] = "void";
    const extra: Record<string, unknown> = { [path]: fallback ? fallback.kpm : null };
    if (alert.key.startsWith("d") && best) extra["typingReview/" + alert.student.uid + "/" + best.key] = "void";
    return extra;
  }

  private async openStudent(student: TypingStudentLine): Promise<void> {
    const { body } = TypingTeacherDom.dialog((student.number ? student.number.label + " " : "") + student.person + " · 긴 글 연습 기록");
    body.textContent = "읽는 중…";
    try {
      const typing = await this.io.read("users/" + student.uid + "/typing") as { best?: Record<string, TypingBest>; recent?: Record<string, unknown> } | null;
      body.textContent = "";
      LongTextCatalog.LANGUAGES.forEach((language) => {
        body.appendChild(TypingTeacherDom.make("h4", TypingLanguageLabel.NAMES[language] + " 최근 기록"));
        const list = TypingAttemptCodec.list(typing?.recent?.[language]);
        if (!list.length) { body.appendChild(TypingTeacherDom.make("p", "기록 없음", "hint")); return; }
        const table = document.createElement("table");
        const head = document.createElement("tr");
        ["날짜", "글", "타수", "정확도", "키 간격(평균±편차)", "누른 키/정타 키", "창 이탈"].forEach((title) => head.appendChild(TypingTeacherDom.make("th", title)));
        table.appendChild(head);
        list.forEach((attempt) => {
          const tr = document.createElement("tr");
          [TypingTeacherDom.when(attempt.at), this.catalog.title(attempt.textId), String(attempt.kpm), attempt.accuracy.toFixed(1) + "%", attempt.rhythm.meanMs + "±" + attempt.rhythm.sdMs + "ms", attempt.rhythm.events + "/" + attempt.keystrokes, String(attempt.blurs)]
            .forEach((text) => tr.appendChild(TypingTeacherDom.make("td", text)));
          if (this.review[student.uid]?.[attempt.key] === "void") tr.style.textDecoration = "line-through";
          table.appendChild(tr);
        });
        body.appendChild(table);
      });
    } catch (error) {
      body.textContent = "읽지 못했습니다(" + (error instanceof Error ? error.message : String(error)) + ").";
    }
  }

  private openPicker(): void {
    const { body, close } = TypingTeacherDom.dialog("평가 글 지정 (언어별 5편)");
    const chosen: Record<TypingLanguage, Set<string>> = { ko: new Set(this.setup.ko), en: new Set(this.setup.en) };
    const counters: Partial<Record<TypingLanguage, HTMLElement>> = {};
    LongTextCatalog.LANGUAGES.forEach((language) => {
      const title = TypingTeacherDom.make("h4", TypingLanguageLabel.NAMES[language] + " ");
      const counter = TypingTeacherDom.make("span", chosen[language].size + "/5");
      counters[language] = counter;
      title.appendChild(counter);
      body.appendChild(title);
      const grid = TypingTeacherDom.make("div");
      grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:4px 12px;margin-bottom:12px;";
      this.catalog.list(language).forEach((text) => {
        const label = TypingTeacherDom.make("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = chosen[language].has(text.id);
        box.addEventListener("change", () => {
          if (box.checked) chosen[language].add(text.id); else chosen[language].delete(text.id);
          counter.textContent = chosen[language].size + "/5";
        });
        label.append(box, document.createTextNode(" " + text.title));
        grid.appendChild(label);
      });
      body.appendChild(grid);
    });
    const note = TypingTeacherDom.make("p", "언어마다 정확히 5편을 고르거나(평가 시작), 하나도 고르지 않으면(평가 전) 저장할 수 있습니다. 저장하면 학생 화면에 바로 ★ 수행평가 글로 보입니다.", "hint");
    body.appendChild(note);
    body.appendChild(TypingTeacherDom.button("저장", () => {
      const bad = LongTextCatalog.LANGUAGES.filter((language) => chosen[language].size !== 0 && chosen[language].size !== 5);
      if (bad.length) { note.textContent = bad.map((language) => TypingLanguageLabel.NAMES[language]).join("·") + " 글을 5편으로 맞춰 주세요."; return; }
      const order = (language: TypingLanguage): string[] => this.catalog.list(language).map((text) => text.id).filter((id) => chosen[language].has(id));
      void this.saveSetup({ ...this.setup, ko: order("ko"), en: order("en") }, "평가 글을 저장했습니다.").then(() => { close(); if (this.cls) void this.loadClass(this.cls); });
    }));
  }

  private openScale(): void {
    const { body, close } = TypingTeacherDom.dialog("점수표 설정");
    const fields: { language: TypingLanguage; field: keyof TypingScaleRule; input: HTMLInputElement }[] = [];
    const names: Record<keyof TypingScaleRule, string> = { max: "만점", top: "만점 기준 타수", step: "1점 내려가는 간격(타)", min: "최저점" };
    LongTextCatalog.LANGUAGES.forEach((language) => {
      body.appendChild(TypingTeacherDom.make("h4", TypingLanguageLabel.NAMES[language]));
      const row = TypingTeacherDom.make("div");
      row.style.cssText = "display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px;";
      (Object.keys(names) as (keyof TypingScaleRule)[]).forEach((field) => {
        const label = TypingTeacherDom.make("label", names[field] + " ");
        const input = document.createElement("input");
        input.type = "number";
        input.min = "1";
        input.style.width = "80px";
        input.value = String(this.setup.scale[language][field]);
        label.appendChild(input);
        row.appendChild(label);
        fields.push({ language, field, input });
      });
      body.appendChild(row);
    });
    body.appendChild(TypingTeacherDom.make("p", "예: 만점 20 · 기준 300타 · 간격 10타 · 최저 10점 → 300타 이상 20점, 290~299타 19점 … 209타 이하 10점.", "hint"));
    body.appendChild(TypingTeacherDom.button("저장", () => {
      const scale = { ko: { ...this.setup.scale.ko }, en: { ...this.setup.scale.en } };
      fields.forEach(({ language, field, input }) => { const value = Math.round(Number(input.value)); if (value > 0) scale[language][field] = value; });
      void this.saveSetup({ ...this.setup, scale }, "점수표를 저장했습니다.").then(() => { close(); if (this.cls) this.renderTable(); });
    }));
  }

  private async saveSetup(next: TypingAssessmentSetup, done: string): Promise<void> {
    try {
      await this.io.patch({ "portal/typing": { ko: next.ko, en: next.en, scale: next.scale, reveal: next.reveal, at: Date.now() } });
      this.setup = next;
      this.say(done);
    } catch (error) {
      this.say("저장하지 못했습니다(" + (error instanceof Error ? error.message : String(error)) + ").");
    }
  }
}
