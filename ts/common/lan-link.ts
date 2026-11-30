interface LanDescription {
  id: string;
  sdp: string;
}

interface LanCandidateSummary {
  local: string;
  remote: string;
}

type LanFailureCode = "rules" | "server-off" | "no-answer" | "ice-failed" | "network" | "unsupported";

class LanFailure extends Error {
  constructor(readonly code: LanFailureCode, detail: string = "") {
    super(detail);
  }
}

abstract class LanSignal {
  abstract exchange(offer: LanDescription): Promise<string>;
  abstract report(report: object): Promise<void>;

  async clear(): Promise<void> {
    return;
  }

  protected static pause(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

class LanFirebaseSignal extends LanSignal {
  private static readonly ANSWER_WAIT_MS = 15000;
  private static readonly ANSWER_POLL_MS = 700;
  private static readonly NOTICE_STALE_MS = 150000;

  private readonly device = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  constructor(private readonly dbUrl: string, private readonly klass: string, private readonly user: PortalUser) {
    super();
  }

  async exchange(offer: LanDescription): Promise<string> {
    const notice = (await this.request("GET", "server")) as { at?: number } | null;
    if (!notice || !notice.at || Date.now() - notice.at > LanFirebaseSignal.NOTICE_STALE_MS) throw new LanFailure("server-off");
    await this.request("PUT", this.signalPath(), { id: offer.id, offer: offer.sdp });
    const until = Date.now() + LanFirebaseSignal.ANSWER_WAIT_MS;
    while (Date.now() < until) {
      await LanSignal.pause(LanFirebaseSignal.ANSWER_POLL_MS);
      const answer = (await this.request("GET", this.signalPath() + "/answer")) as LanDescription | null;
      if (answer && answer.id === offer.id) return answer.sdp;
    }
    throw new LanFailure("no-answer");
  }

  async report(report: object): Promise<void> {
    await this.request("PUT", "report/" + this.user.uid, report);
  }

  async clear(): Promise<void> {
    await this.request("DELETE", this.signalPath());
  }

  async measureRoundTrip(): Promise<number> {
    const samples: number[] = [];
    for (let i = 0; i < 6; i++) {
      const start = performance.now();
      await this.request("PUT", "report/" + this.user.uid + "/probe", i);
      if (i > 0) samples.push(performance.now() - start);
    }
    samples.sort((a, b) => a - b);
    return Math.round(samples[Math.floor(samples.length / 2)]);
  }

  private signalPath(): string {
    return "signal/" + this.user.uid + "/" + this.device;
  }

  private async request(method: string, path: string, body?: unknown): Promise<unknown> {
    const token = await this.user.getToken();
    const url = this.dbUrl.replace(/\/+$/, "") + "/lan/" + this.klass + "/" + path + ".json?auth=" + encodeURIComponent(token);
    let response: Response;
    try {
      response = await fetch(url, { method, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
    } catch (error) {
      throw new LanFailure("network", String(error));
    }
    if (response.status === 401 || response.status === 403) throw new LanFailure("rules");
    if (!response.ok) throw new LanFailure("network", "HTTP " + response.status);
    return response.json();
  }
}

class LanDirectSignal extends LanSignal {
  async exchange(offer: LanDescription): Promise<string> {
    const answer = (await this.post("/api/direct/offer", offer)) as LanDescription;
    return answer.sdp;
  }

  async report(report: object): Promise<void> {
    await this.post("/api/direct/report", report);
  }

  private async post(path: string, body: object): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    } catch (error) {
      throw new LanFailure("network", String(error));
    }
    if (!response.ok) throw new LanFailure("no-answer", "HTTP " + response.status);
    return response.json();
  }
}

class LanPeer {
  private static readonly GATHER_WAIT_MS = 3000;
  private static readonly OPEN_WAIT_MS = 12000;

  private connection: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private offerSdp = "";
  private answerSdp = "";
  private sentAt = 0;
  onMessage: (message: Record<string, unknown>) => void = () => undefined;
  onClose: () => void = () => undefined;

  async connect(signal: LanSignal): Promise<void> {
    if (typeof RTCPeerConnection === "undefined") throw new LanFailure("unsupported");
    this.close();
    const connection = new RTCPeerConnection({ iceServers: [] });
    const channel = connection.createDataChannel("lan", { ordered: true });
    this.connection = connection;
    this.channel = channel;
    channel.onmessage = (event) => this.onMessage(JSON.parse(String(event.data)) as Record<string, unknown>);
    await connection.setLocalDescription(await connection.createOffer());
    await this.gathered(connection);
    this.offerSdp = connection.localDescription ? connection.localDescription.sdp : "";
    this.answerSdp = await signal.exchange({ id: LanPeer.randomId(), sdp: this.offerSdp });
    await connection.setRemoteDescription({ type: "answer", sdp: this.answerSdp });
    await this.opened(connection, channel);
    channel.onclose = () => this.onClose();
  }

  isOpen(): boolean {
    return !!this.channel && this.channel.readyState === "open";
  }

  send(message: object): void {
    if (!this.channel || this.channel.readyState !== "open") return;
    this.channel.send(JSON.stringify(message));
    this.sentAt = Date.now();
  }

  quietFor(): number {
    return Date.now() - this.sentAt;
  }

  close(): void {
    if (this.channel) this.channel.onclose = null;
    if (this.connection) this.connection.close();
    this.channel = null;
    this.connection = null;
  }

  candidates(): LanCandidateSummary {
    return { local: LanPeer.summarize(this.offerSdp), remote: LanPeer.summarize(this.answerSdp) };
  }

  static randomId(): string {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  private static summarize(sdp: string): string {
    const found: string[] = [];
    sdp.split(/\r?\n/).forEach((line) => {
      const match = /^a=candidate:\S+ \d+ (\S+) \d+ (\S+) \d+ typ (\S+)/.exec(line);
      if (!match) return;
      const address = match[2].endsWith(".local") ? "mDNS(.local)" : match[2];
      const text = match[3] + " " + match[1].toLowerCase() + " " + address;
      if (found.indexOf(text) < 0) found.push(text);
    });
    return found.join(", ");
  }

  private gathered(connection: RTCPeerConnection): Promise<void> {
    if (connection.iceGatheringState === "complete") return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        connection.removeEventListener("icegatheringstatechange", check);
        resolve();
      };
      const check = () => {
        if (connection.iceGatheringState === "complete") done();
      };
      const timer = setTimeout(done, LanPeer.GATHER_WAIT_MS);
      connection.addEventListener("icegatheringstatechange", check);
    });
  }

  private opened(connection: RTCPeerConnection, channel: RTCDataChannel): Promise<void> {
    return new Promise((resolve, reject) => {
      if (channel.readyState === "open") {
        resolve();
        return;
      }
      const fail = () => {
        clearTimeout(timer);
        reject(new LanFailure("ice-failed", "ice=" + connection.iceConnectionState));
      };
      const timer = setTimeout(fail, LanPeer.OPEN_WAIT_MS);
      channel.onopen = () => {
        clearTimeout(timer);
        resolve();
      };
      connection.addEventListener("connectionstatechange", () => {
        if (connection.connectionState === "failed") fail();
      });
    });
  }
}
