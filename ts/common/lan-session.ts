interface LanLoginResult {
  ok: boolean;
  reason: string;
}

/* 화면이 꺼진 사이 노트북이 연결을 정리해도 태블릿은 한참 모를 수 있어, 응답이 없으면 스스로 끊김으로 본다 */
class LanLinkWatch {
  private static readonly TICK_MS = 1000;
  private static readonly SILENCE_MS = 6000;
  private static readonly WAKE_REPLY_MS = 2500;
  private static readonly PAUSED_MS = 3000;

  private deadline = 0;
  private tickedAt = Date.now();

  constructor(private readonly active: () => boolean, private readonly probe: () => void, private readonly lost: () => void) {
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) this.wake();
    });
    setInterval(() => this.tick(), LanLinkWatch.TICK_MS);
  }

  heard(): void {
    this.deadline = Date.now() + LanLinkWatch.SILENCE_MS;
  }

  private wake(): void {
    this.deadline = Date.now() + LanLinkWatch.WAKE_REPLY_MS;
    this.probe();
  }

  private tick(): void {
    const now = Date.now();
    const paused = now - this.tickedAt > LanLinkWatch.PAUSED_MS;
    this.tickedAt = now;
    if (document.hidden || !this.active()) return;
    if (paused) this.wake();
    else if (now > this.deadline) this.lost();
  }
}

class LanClassroomLink {
  private static readonly LOGIN_WAIT_MS = 8000;
  private static readonly SILENT_MS = 5000;
  private static readonly KEEP_AWAKE_MS = 150;
  private static readonly QUIET_MS = 120;

  private readonly peer = new LanPeer();
  private readonly watch = new LanLinkWatch(() => this.signedIn, () => this.peer.send({ t: "k" }), () => this.drop());
  private database: LanDatabase | null = null;
  private loginReply: ((result: LanLoginResult) => void) | null = null;
  private place = "";
  private signedIn = false;
  private pingMs: number | null = null;
  private heardAt = 0;
  onMessage: (message: Record<string, unknown>) => void = () => undefined;
  onClose: () => void = () => undefined;
  keepAwake: () => boolean = () => false;

  constructor() {
    this.peer.onMessage = (message) => this.receive(message);
    this.peer.onClose = () => this.closed();
    document.addEventListener("visibilitychange", () => this.sendPlace());
    setInterval(() => {
      /* 절전 방지 신호는 방 안에서 보낼 자료가 없을 때만. 대기 중인 기기는 와이파이를 거의 쓰지 않는다 */
      if (this.signedIn && !document.hidden && this.keepAwake() && this.peer.quietFor() >= LanClassroomLink.QUIET_MS) this.peer.send({ t: "k" });
    }, LanClassroomLink.KEEP_AWAKE_MS);
  }

  async connect(signal: LanSignal): Promise<void> {
    this.signedIn = false;
    this.database?.detach();
    await this.peer.connect(signal);
    signal.clear().catch(() => undefined);
  }

  async login(token: string): Promise<LanLoginResult> {
    const result = await new Promise<LanLoginResult>((resolve) => {
      const timer = setTimeout(() => resolve({ ok: false, reason: "노트북이 로그인 확인에 응답하지 않음" }), LanClassroomLink.LOGIN_WAIT_MS);
      this.loginReply = (reply) => {
        clearTimeout(timer);
        resolve(reply);
      };
      this.peer.send({ t: "auth", token });
    });
    this.loginReply = null;
    this.signedIn = result.ok;
    if (result.ok) {
      this.watch.heard();
      this.sendPlace();
      this.database?.attach(this.peer);
    }
    return result;
  }

  use(database: LanDatabase): void {
    this.database = database;
    if (this.signedIn) database.attach(this.peer);
  }

  setPlace(place: string): void {
    this.place = place;
    this.sendPlace();
  }

  ping(): number | null {
    return this.signedIn && Date.now() - this.heardAt <= LanClassroomLink.SILENT_MS ? this.pingMs : null;
  }

  send(message: object): void {
    this.peer.send(message);
  }

  isOpen(): boolean {
    return this.peer.isOpen();
  }

  candidates(): LanCandidateSummary {
    return this.peer.candidates();
  }

  private drop(): void {
    this.peer.close();
    this.closed();
  }

  private closed(): void {
    this.signedIn = false;
    this.database?.detach();
    this.onClose();
  }

  private receive(message: Record<string, unknown>): void {
    this.watch.heard();
    if (message.t === "ping") {
      this.heardAt = Date.now();
      this.pingMs = typeof message.ms === "number" ? message.ms : null;
      this.peer.send({ t: "pong", at: message.at });
    } else if (message.t === "auth") {
      if (this.loginReply) this.loginReply({ ok: message.ok === true, reason: String(message.reason || "") });
    } else if (message.t === "k") {
      return;
    } else if (message.t === "db") {
      this.database?.receive(message as unknown as LanDbMessage);
    } else {
      this.onMessage(message);
    }
  }

  private sendPlace(): void {
    if (this.signedIn) this.peer.send({ t: "where", place: this.place, hidden: document.hidden, page: location.pathname.split("/").pop() || "" });
  }
}
