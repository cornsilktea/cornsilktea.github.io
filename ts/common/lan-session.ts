interface LanLoginResult {
  ok: boolean;
  reason: string;
}

class LanClassroomLink {
  private static readonly LOGIN_WAIT_MS = 8000;
  private static readonly SILENT_MS = 5000;
  private static readonly KEEP_AWAKE_MS = 150;
  private static readonly QUIET_MS = 120;

  private readonly peer = new LanPeer();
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
    this.peer.onClose = () => {
      this.signedIn = false;
      this.database?.detach();
      this.onClose();
    };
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

  private receive(message: Record<string, unknown>): void {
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
    if (this.signedIn) this.peer.send({ t: "where", place: this.place, hidden: document.hidden });
  }
}
