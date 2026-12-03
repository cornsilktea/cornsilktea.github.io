type LanStudentLevel = "green" | "orange" | "red" | "gray" | "gone";

interface LanTeacherState {
  klass: string;
  error: string;
  connected: number;
  students: Array<{ uid: string; name: string; address: string; level: LanStudentLevel; ping: number | null; place: string; connectedAt: number }>;
  addresses: Array<{ name: string; address: string; wifi: string }>;
  port: number;
  udpPort: number;
  visitors: Array<{ address: string; sameSubnet: boolean; time: string }>;
  summary: { total: number; ok: number; failed: number; avg: number; p95: number; max: number };
  byLoad: Array<{ loadMs: number; total: number; ok: number; failed: number; avg: number; p95: number; max: number }>;
  rows: Array<Record<string, string | number | boolean>>;
  file: string;
}

class LanStudentTable {
  private static readonly LABELS: Record<LanStudentLevel, string> = { green: "좋음", orange: "느림", red: "나쁨", gray: "화면 꺼짐·다른 앱", gone: "끊김" };

  constructor(private readonly summary: HTMLElement, private readonly body: HTMLElement) {}

  paint(students: LanTeacherState["students"]): void {
    const count = (level: LanStudentLevel) => students.filter((student) => student.level === level).length;
    this.summary.textContent = "접속 " + (students.length - count("gone")) + "명 · " +
      (Object.keys(LanStudentTable.LABELS) as LanStudentLevel[]).map((level) => LanStudentTable.LABELS[level] + " " + count(level)).join(" · ");
    this.body.textContent = "";
    students.forEach((student) => this.body.appendChild(this.row(student)));
  }

  private row(student: LanTeacherState["students"][number]): HTMLElement {
    const line = document.createElement("tr");
    const light = document.createElement("td");
    const dot = document.createElement("span");
    dot.className = "dot " + student.level;
    light.append(dot, LanStudentTable.LABELS[student.level]);
    line.appendChild(light);
    [student.name, student.address || "-", student.ping === null ? "--" : student.ping + "ms", student.place || "-", new Date(student.connectedAt).toLocaleTimeString("ko-KR", { hour12: false })].forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      line.appendChild(cell);
    });
    return line;
  }
}

class LanAutoStartRequest {
  private static readonly CLASS_KEY = "c";
  private static readonly AUTO_KEY = "auto";
  private readonly wanted: string;
  private readonly enabled: boolean;
  private used = false;

  constructor(search: string, private readonly options: HTMLSelectElement) {
    const query = new URLSearchParams(search);
    this.wanted = query.get(LanAutoStartRequest.CLASS_KEY) || "";
    this.enabled = query.get(LanAutoStartRequest.AUTO_KEY) === "1";
  }

  selectClass(): void {
    const known = Array.from(this.options.options).some((option) => option.value === this.wanted);
    if (known) this.options.value = this.wanted;
  }

  takeIfReady(loggedIn: boolean, serverStateKnown: boolean, running: boolean): boolean {
    if (!this.enabled || this.used || !loggedIn || !serverStateKnown) return false;
    this.used = true;
    return !running && this.options.value === this.wanted;
  }
}

class LanTeacherPage {
  private static readonly SITE = "https://cornsilktea.github.io/";
  private static readonly CHECK_PATH = "tools/lan-check.html?c=";
  private static readonly LIST_PATH = "index.html?c=";
  private static readonly CONTEST = "contest";
  private static readonly CONTEST_PATH = "contest.html?c=";
  private static readonly REFRESH_MS = 1000;
  private static readonly TOKEN_MS = 240000;
  private static readonly TOKEN_RETRY_MS = 10000;

  private readonly auth = new AccountAuthClient();
  private user: AuthUserSnapshot | null = null;
  private state: LanTeacherState | null = null;
  private shownLink = "";
  private shownCheckLink = "";
  private tokenSentAt = 0;

  private readonly login = this.element<HTMLButtonElement>("ltLogin");
  private readonly userText = this.element("ltUser");
  private readonly klass = this.element<HTMLSelectElement>("ltClass");
  private readonly startButton = this.element<HTMLButtonElement>("ltStart");
  private readonly stopButton = this.element<HTMLButtonElement>("ltStop");
  private readonly goButton = this.element<HTMLButtonElement>("ltGo");
  private readonly error = this.element("ltError");
  private readonly load = this.element<HTMLSelectElement>("ltLoad");
  private readonly students = new LanStudentTable(this.element("ltStudentSummary"), this.element("ltStudents"));
  private readonly autoStart = new LanAutoStartRequest(location.search, this.klass);

  start(): void {
    this.klass.add(new Option("대회서버", LanTeacherPage.CONTEST));
    [1, 2, 3].forEach((grade) => [1, 2, 3, 4, 5].forEach((cls) => this.klass.add(new Option(grade + "학년 " + cls + "반", grade + "-" + cls))));
    this.autoStart.selectClass();
    this.login.addEventListener("click", () => void this.attempt(() => this.auth.signIn()));
    this.startButton.addEventListener("click", () => void this.startServer());
    this.stopButton.addEventListener("click", () => void this.attempt(() => this.command("/api/stop", {})));
    this.goButton.addEventListener("click", () => void this.attempt(() => this.command("/api/go", { loadMs: Number(this.load.value) })));
    void this.attempt(async () => {
      await this.auth.prepare();
      this.auth.watch((user) => this.onUser(user));
      this.login.disabled = false;
    });
    setInterval(() => void this.refresh(), LanTeacherPage.REFRESH_MS);
    setInterval(() => void this.renewToken(), LanTeacherPage.TOKEN_MS);
  }

  private startServer(): Promise<void> {
    return this.attempt(async () => this.command("/api/start", { klass: this.klass.value, token: await this.token(), refresh: this.refreshKey() }));
  }

  private startFromAddressIfRequested(): void {
    const running = !!this.state && !!this.state.klass;
    if (this.autoStart.takeIfReady(!!this.user, !!this.state, running)) void this.startServer();
  }

  private async renewToken(): Promise<void> {
    const user = this.user as (AuthUserSnapshot & { getIdToken(force: boolean): Promise<string> }) | null;
    if (!user || !this.state || !this.state.klass) return;
    this.tokenSentAt = Date.now();
    await this.attempt(async () => this.command("/api/token", { token: await user.getIdToken(true), refresh: this.refreshKey() }));
  }

  private onUser(user: AuthUserSnapshot | null): void {
    const teacher = !!user && AccountPolicy.ADMIN_UIDS.indexOf(user.uid) >= 0;
    this.user = teacher ? user : null;
    this.userText.textContent = !user ? "로그인하지 않음" : teacher ? (user.email || "") + " 로그인됨" : "교사 계정이 아닙니다. 다시 로그인해 주세요.";
    this.paintButtons();
    this.startFromAddressIfRequested();
  }

  private token(): Promise<string> {
    if (!this.user) return Promise.reject(new Error("교사 계정으로 로그인해 주세요."));
    return this.user.getIdToken();
  }

  private refreshKey(): string {
    return (this.user as (AuthUserSnapshot & { refreshToken?: string }) | null)?.refreshToken || "";
  }

  private async attempt(action: () => Promise<unknown>): Promise<void> {
    this.error.textContent = "";
    try {
      await action();
    } catch (error) {
      this.error.textContent = error instanceof Error ? error.message : String(error);
    }
  }

  private async command(path: string, body: object): Promise<void> {
    const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!response.ok) throw new Error(((await response.json()) as { error: string }).error);
    await this.refresh();
  }

  private async refresh(): Promise<void> {
    try {
      this.state = (await (await fetch("/api/state")).json()) as LanTeacherState;
    } catch (error) {
      this.error.textContent = "노트북 서버가 꺼졌습니다. npm run lan 을 다시 실행하세요.";
      return;
    }
    this.paint(this.state);
    this.startFromAddressIfRequested();
    if (/401|403|권한/.test(this.state.error) && Date.now() - this.tokenSentAt > LanTeacherPage.TOKEN_RETRY_MS) void this.renewToken();
  }

  private paintButtons(): void {
    const running = !!this.state && !!this.state.klass;
    this.startButton.disabled = !this.user || running;
    this.klass.disabled = running;
    this.stopButton.disabled = !running;
    this.goButton.disabled = !running;
  }

  private paint(state: LanTeacherState): void {
    this.paintButtons();
    if (state.klass) this.klass.value = state.klass;
    if (state.error) this.error.textContent = state.error;
    this.element("ltNetwork").textContent =
      (state.addresses.map((item) => "노트북 와이파이: " + (item.wifi || "이름 확인 못함") + " · 주소 " + item.address + " (" + item.name + ")").join(" / ") || "와이파이 연결 없음") +
      " · TCP " + state.port + " · UDP " + state.udpPort + " · 지금 연결 " + state.connected + "대";
    this.paintShare(state.klass);
    this.students.paint(state.students);
    const summary = state.summary;
    this.element("ltSummary").textContent = summary.total
      ? "측정 " + summary.total + "대 · 성공 " + summary.ok + " · 실패 " + summary.failed + " · 평균 " + summary.avg + "ms · 95%(가장 나쁜 기기) " + summary.p95 + "ms · 최대 " + summary.max + "ms"
      : "";
    this.element("ltCompare").textContent = state.byLoad
      .map((item) => "전송 " + item.loadMs + "ms → " + item.total + "대(실패 " + item.failed + ") 평균 " + item.avg + " · 95% " + item.p95 + " · 최대 " + item.max + "ms")
      .join("\n");
    this.paintRows(state.rows);
    this.element("ltVisitors").textContent = state.visitors.length
      ? "노트북 페이지를 직접 연 기기: " + state.visitors.map((item) => item.address + (item.sameSubnet ? " (같은 망)" : " (다른 망)") + " " + item.time).join(", ")
      : "";
    this.element("ltFile").textContent = state.file ? "결과 파일: " + state.file : "";
  }

  private paintShare(klass: string): void {
    this.element("ltShare").hidden = !klass;
    this.element("ltCheckShare").hidden = !klass;
    this.element("ltCheckHint").hidden = !!klass;
    if (!klass) return;
    const listPath = klass === LanTeacherPage.CONTEST ? LanTeacherPage.CONTEST_PATH : LanTeacherPage.LIST_PATH;
    this.element("ltShareLabel").textContent = klass === LanTeacherPage.CONTEST ? "태블릿에서 열 주소(대회서버)" : "태블릿에서 열 주소(반 목록)";
    this.shownLink = this.paintQr("ltQr", "ltLink", LanTeacherPage.SITE + listPath + klass, this.shownLink);
    this.shownCheckLink = this.paintQr("ltCheckQr", "ltCheckLink", LanTeacherPage.SITE + LanTeacherPage.CHECK_PATH + klass, this.shownCheckLink);
  }

  private paintQr(canvasId: string, textId: string, link: string, shown: string): string {
    if (link === shown) return shown;
    this.element(textId).textContent = link;
    const qr = (window as unknown as { QR: { draw(canvas: HTMLElement, text: string, options: { size: number; margin: number }): void } }).QR;
    qr.draw(this.element(canvasId), link, { size: 200, margin: 4 });
    return link;
  }

  private paintRows(rows: LanTeacherState["rows"]): void {
    const body = this.element("ltRows");
    body.textContent = "";
    rows.forEach((row) => {
      const line = document.createElement("tr");
      if (!row.ok) line.className = "fail";
      const ms = (value: unknown) => (value ? value + "ms" : "-");
      const note = row.ok ? String(row.local) : String(row.cause) + (row.local ? " / " + row.local : "");
      [row.time, row.name, row.mode === "direct" ? "직접" : "Pages", row.ip ? row.ip + (row.band ? " (" + row.band + ")" : "") : "-", row.loadMs ? row.loadMs + "ms" : "-", ms(row.avg), ms(row.p95), ms(row.max), row.ok ? row.lost + "/" + row.sent : "-", ms(row.firebaseMs), ms(row.connectMs), note].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = String(value);
        line.appendChild(cell);
      });
      body.appendChild(line);
    });
  }

  private element<T extends HTMLElement = HTMLElement>(id: string): T {
    const found = document.getElementById(id);
    if (!found) throw new Error(id);
    return found as T;
  }
}

new LanTeacherPage().start();
