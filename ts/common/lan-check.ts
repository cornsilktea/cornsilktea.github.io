interface LanCheckReport {
  ok: boolean;
  name: string;
  klass: string;
  mode: "pages" | "direct";
  cause: string;
  detail: string;
  sent: number;
  lost: number;
  avg: number;
  p95: number;
  max: number;
  connectMs: number;
  firebaseMs: number;
  loadMs: number;
  local: string;
  remote: string;
  permission: string;
  agent: string;
}

class LanPingStats {
  constructor(private readonly samples: number[]) {
    this.samples.sort((a, b) => a - b);
  }

  average(): number {
    if (!this.samples.length) return 0;
    return Math.round(this.samples.reduce((sum, value) => sum + value, 0) / this.samples.length);
  }

  percentile(ratio: number): number {
    if (!this.samples.length) return 0;
    return Math.round(this.samples[Math.min(this.samples.length - 1, Math.floor(this.samples.length * ratio))]);
  }

  max(): number {
    return this.percentile(1);
  }
}

class LanPingRun {
  static readonly SECONDS = 20;
  private static readonly PING_MS = 250;
  static readonly DEFAULT_LOAD_MS = 143;
  private static readonly LATE_WAIT_MS = 1500;
  private static readonly LOAD_TEXT = "x".repeat(140);

  private readonly samples: number[] = [];
  private sent = 0;

  constructor(private readonly peer: { send(message: object): void }, private readonly loadMs: number) {}

  receive(message: Record<string, unknown>): void {
    if (message.t === "q") this.samples.push(performance.now() - Number(message.at));
  }

  run(onProgress: (secondsLeft: number, lastMs: number) => void): Promise<{ sent: number; lost: number; stats: LanPingStats }> {
    return new Promise((resolve) => {
      const started = performance.now();
      const ping = setInterval(() => {
        this.sent++;
        this.peer.send({ t: "p", at: performance.now() });
        const left = Math.max(0, Math.ceil(LanPingRun.SECONDS - (performance.now() - started) / 1000));
        const last = this.samples.length ? Math.round(this.samples[this.samples.length - 1]) : 0;
        onProgress(left, last);
      }, LanPingRun.PING_MS);
      const load = setInterval(() => this.peer.send({ t: "l", pad: LanPingRun.LOAD_TEXT }), this.loadMs);
      setTimeout(() => {
        clearInterval(ping);
        clearInterval(load);
        setTimeout(() => resolve({ sent: this.sent, lost: Math.max(0, this.sent - this.samples.length), stats: new LanPingStats(this.samples.slice()) }), LanPingRun.LATE_WAIT_MS);
      }, LanPingRun.SECONDS * 1000);
    });
  }
}

class LanWakeLock {
  static hold(): void {
    const api = (navigator as unknown as { wakeLock?: { request(type: "screen"): Promise<unknown> } }).wakeLock;
    if (api) api.request("screen").catch(() => undefined);
  }
}

class LanPermissionProbe {
  private static readonly NAMES = ["local-network", "local-network-access"];

  static async describe(): Promise<string> {
    const found: string[] = [];
    for (const name of LanPermissionProbe.NAMES) {
      try {
        const status = await navigator.permissions.query({ name: name as PermissionName });
        found.push(name + "=" + status.state);
      } catch (error) {
        continue;
      }
    }
    return found.join(", ") || "없음";
  }
}

class LanCheckView {
  private readonly title = this.element("lcTitle");
  private readonly big = this.element("lcBig");
  private readonly note = this.element("lcNote");
  private readonly table = this.element("lcTable");
  private readonly retry = this.element("lcRetry") as HTMLButtonElement;
  private readonly links = this.element("lcLinks");
  private readonly nameRow = this.element("lcNameRow");
  private readonly nameInput = this.element("lcName") as HTMLInputElement;

  onRetry(listener: () => void): void {
    this.retry.addEventListener("click", listener);
  }

  askName(): void {
    this.nameRow.hidden = false;
  }

  typedName(): string {
    return this.nameInput.value.trim().slice(0, 20);
  }

  status(title: string, big: string, note: string): void {
    this.title.textContent = title;
    this.big.textContent = big;
    this.note.textContent = note;
  }

  rows(rows: Array<[string, string]>): void {
    this.table.textContent = "";
    rows.forEach(([label, value]) => {
      const row = document.createElement("tr");
      const head = document.createElement("th");
      const cell = document.createElement("td");
      head.textContent = label;
      cell.textContent = value;
      row.append(head, cell);
      this.table.appendChild(row);
    });
  }

  directLinks(urls: string[]): void {
    this.links.textContent = "";
    if (!urls.length) return;
    const guide = document.createElement("p");
    guide.textContent = "원인 확인: 아래 버튼을 눌러 노트북 페이지가 열리는지 보세요.";
    this.links.appendChild(guide);
    urls.forEach((url) => {
      const link = document.createElement("a");
      link.href = url;
      link.textContent = "노트북 직접 열기 " + new URL(url).host;
      this.links.appendChild(link);
    });
  }

  busy(busy: boolean): void {
    this.retry.disabled = busy;
  }

  private element(id: string): HTMLElement {
    const found = document.getElementById(id);
    if (!found) throw new Error(id);
    return found;
  }
}

class LanCheckPage {
  private static readonly FAILURES: Record<LanFailureCode, string> = {
    rules: "데이터베이스 규칙에 막힘(lan 규칙을 게시해야 합니다)",
    "server-off": "교사 노트북의 교실 확인이 꺼져 있음",
    "no-answer": "교사 노트북이 응답하지 않음",
    "ice-failed": "기기와 노트북 사이 직접 연결 실패(기기 간 통신 차단·UDP 차단·방화벽 가능)",
    network: "인터넷 또는 통신 오류",
    unsupported: "이 브라우저는 WebRTC 를 지원하지 않음"
  };

  private readonly view = new LanCheckView();
  private readonly peer = new LanClassroomLink();
  private login = "-";
  private readonly params = new URLSearchParams(location.search);
  private readonly direct = this.params.has("direct");
  private readonly klass = (this.direct ? this.params.get("klass") : this.params.get("c")) || "";
  private signal: LanSignal | null = null;
  private run: LanPingRun | null = null;
  private connectMs = 0;
  private loadMs = LanPingRun.DEFAULT_LOAD_MS;
  private busy = false;

  start(): void {
    this.view.onRetry(() => void this.measure(true));
    this.peer.onMessage = (message) => this.receive(message);
    this.peer.onClose = () => this.view.status("연결이 끊겼어요", "--", "‘다시 재기’를 눌러 주세요.");
    if (this.direct) {
      this.signal = new LanDirectSignal();
      this.view.askName();
      this.view.status("노트북 페이지가 열렸어요", "준비", "이 화면이 보이면 같은 망에서 노트북에 닿습니다. 이름을 적고 ‘다시 재기’를 누르세요.");
      void this.measure(true);
      return;
    }
    if (!/^(?:[1-3]-[1-5]|contest)$/.test(this.klass)) {
      this.view.status("주소를 확인해 주세요", "--", "교사 화면의 QR 로 들어와야 합니다(?c=반).");
      this.view.busy(true);
      return;
    }
    this.view.status("로그인 확인 중", "--", "학교 구글 계정으로 로그인해 주세요.");
    document.addEventListener("portal-user-changed", () => this.onUser());
    this.onUser();
  }

  private onUser(): void {
    const user = window.PORTAL_USER;
    const config = window.PORTAL_CONFIG;
    if (this.signal || !user || !config) return;
    this.signal = new LanFirebaseSignal(config.DB_URL, this.klass, user);
    void this.measure(true);
  }

  private receive(message: Record<string, unknown>): void {
    if (message.t === "go") {
      const wanted = Number(message.loadMs);
      if (wanted >= 20 && wanted <= 1000) this.loadMs = wanted;
      void this.measure(false);
      return;
    }
    if (this.run) this.run.receive(message);
  }

  private async measure(reconnect: boolean): Promise<void> {
    const signal = this.signal;
    if (!signal || this.busy) return;
    this.busy = true;
    this.view.busy(true);
    this.view.directLinks([]);
    LanWakeLock.hold();
    const report = await this.blankReport();
    try {
      if (reconnect || !this.peer.isOpen()) await this.connect(signal);
      report.connectMs = this.connectMs;
      this.peer.send({ t: "hi", name: report.name });
      report.loadMs = this.loadMs;
      this.run = new LanPingRun(this.peer, report.loadMs);
      const result = await this.run.run((left, last) => this.view.status("측정 중 " + left + "초 (전송 " + report.loadMs + "ms)", last ? last + "ms" : "--", "화면을 끄지 말고 기다려 주세요."));
      report.ok = result.sent > result.lost;
      report.sent = result.sent;
      report.lost = result.lost;
      report.avg = result.stats.average();
      report.p95 = result.stats.percentile(0.95);
      report.max = result.stats.max();
      if (!report.ok) report.cause = "연결은 됐지만 응답이 없음";
    } catch (error) {
      const code: LanFailureCode = error instanceof LanFailure ? error.code : "network";
      report.cause = LanCheckPage.FAILURES[code];
      report.detail = String((error as Error).message || "");
      if (code === "ice-failed" && !this.direct) await this.offerDirectLinks();
    }
    const candidates = this.peer.candidates();
    report.local = candidates.local;
    report.remote = candidates.remote;
    await this.finish(signal, report);
    this.busy = false;
    this.view.busy(false);
  }

  private async connect(signal: LanSignal): Promise<void> {
    this.view.status("노트북에 연결 중", "…", "");
    const started = performance.now();
    await this.peer.connect(signal);
    this.connectMs = Math.round(performance.now() - started);
    const user = window.PORTAL_USER;
    if (this.direct || !user) return;
    this.peer.setPlace("확인 페이지");
    const result = await this.peer.login(await user.getToken());
    this.login = result.ok ? "통과" : "실패: " + result.reason;
  }

  private async finish(signal: LanSignal, report: LanCheckReport): Promise<void> {
    if (signal instanceof LanFirebaseSignal && report.cause !== LanCheckPage.FAILURES.rules) {
      report.firebaseMs = await signal.measureRoundTrip().catch(() => 0);
    }
    let saved = "교사 화면에 보냈어요";
    await signal.report(report).catch(() => {
      saved = "교사 화면에 보내지 못했어요. 이 화면을 보여 주세요";
    });
    if (report.ok) this.view.status("측정 끝", report.avg + "ms", saved);
    else this.view.status("실패", "✕", report.cause);
    this.view.rows([
      ["로그인 확인", this.login],
      ["평균 / 95% / 최대", report.ok ? report.avg + " / " + report.p95 + " / " + report.max + " ms" : "-"],
      ["부하 전송 간격", report.loadMs + " ms"],
      ["유실", report.ok ? report.lost + " / " + report.sent : "-"],
      ["지금 방식(Firebase) 왕복", report.firebaseMs ? report.firebaseMs + " ms" : "-"],
      ["연결에 걸린 시간", report.connectMs ? report.connectMs + " ms" : "-"],
      ["이 기기 후보", report.local || "-"],
      ["노트북 후보", report.remote || "-"],
      ["로컬 네트워크 권한", report.permission],
      ["저장", saved]
    ]);
  }

  private async offerDirectLinks(): Promise<void> {
    const config = window.PORTAL_CONFIG;
    const user = window.PORTAL_USER;
    if (!config || !user) return;
    const url = config.DB_URL.replace(/\/+$/, "") + "/lan/" + this.klass + "/server.json?auth=" + encodeURIComponent(await user.getToken());
    const notice = (await fetch(url).then((response) => response.json()).catch(() => null)) as { ips?: string[]; port?: number } | null;
    if (!notice || !notice.ips) return;
    const urls = notice.ips
      .filter((ip) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip))
      .map((ip) => "http://" + ip + ":" + Number(notice.port) + "/tools/lan-check.html?direct&klass=" + this.klass);
    this.view.directLinks(urls);
  }

  private async blankReport(): Promise<LanCheckReport> {
    const user = window.PORTAL_USER;
    return {
      ok: false,
      name: (this.direct ? this.view.typedName() : user ? user.name : "") || "이름 없음",
      klass: this.klass,
      mode: this.direct ? "direct" : "pages",
      cause: "",
      detail: "",
      sent: 0,
      lost: 0,
      avg: 0,
      p95: 0,
      max: 0,
      connectMs: 0,
      firebaseMs: 0,
      loadMs: this.loadMs,
      local: "",
      remote: "",
      permission: await LanPermissionProbe.describe(),
      agent: navigator.userAgent.slice(0, 200)
    };
  }
}

new LanCheckPage().start();
