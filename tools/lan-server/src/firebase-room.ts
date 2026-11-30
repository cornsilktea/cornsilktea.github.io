import { LanClock } from "./clock";
import { LanNetworkInfo } from "./network-info";
import { LanObserver } from "./observer";
import { LanPeerHub } from "./peer-hub";
import { LanResultBook } from "./result-book";
import { LanTeacherCredential } from "./teacher-credential";

interface LanOfferSlot {
  id?: string;
  offer?: string;
  answer?: unknown;
}

interface LanNodeSnapshot {
  signal?: Record<string, Record<string, LanOfferSlot>>;
  report?: Record<string, unknown>;
}

export class LanFirebaseRoom {
  private static readonly NOTICE_MS = 20000;
  private static readonly RECONNECT_MS = 2000;

  private klass = "";
  private abort: AbortController | null = null;
  private notice: NodeJS.Timeout | null = null;
  private readonly answered = new Set<string>();
  private reading = false;
  private again = false;
  error = "";

  constructor(
    private readonly dbUrl: string,
    private readonly hub: LanPeerHub,
    private readonly book: LanResultBook,
    private readonly network: LanNetworkInfo,
    private readonly port: number,
    private readonly clock: LanClock,
    private readonly credential: LanTeacherCredential
  ) {}

  activeClass(): string {
    return this.klass;
  }

  problem(): string {
    return this.error || this.credential.problem;
  }

  async start(klass: string, token: string, refresh: string): Promise<void> {
    await this.stop();
    this.klass = klass;
    this.credential.accept(token, refresh);
    this.error = "";
    this.answered.clear();
    try {
      await this.request("DELETE", "");
      await this.publishNotice();
    } catch (error) {
      this.klass = "";
      this.credential.forget();
      throw error;
    }
    this.notice = setInterval(() => void this.publishNotice().catch((error) => this.remember(error)), LanFirebaseRoom.NOTICE_MS);
    this.abort = new AbortController();
    void this.watch(this.abort.signal);
  }

  refreshToken(token: string, refresh: string): void {
    if (this.klass) this.credential.accept(token, refresh);
  }

  async stop(): Promise<void> {
    if (!this.klass) return;
    if (this.notice) clearInterval(this.notice);
    this.notice = null;
    this.abort?.abort();
    this.abort = null;
    await this.announce("DELETE").catch((error) => this.remember(error));
    await this.request("DELETE", "").catch((error) => this.remember(error));
    this.klass = "";
    this.credential.forget();
  }

  private async publishNotice(): Promise<void> {
    const sentAt = Date.now();
    const saved = (await this.request("PUT", "server", { at: { ".sv": "timestamp" }, ips: this.network.addresses().map((item) => item.address), port: this.port })) as { at?: unknown } | null;
    this.clock.align(Number(saved?.at) || 0, sentAt, Date.now());
    await this.announce("PUT", { at: { ".sv": "timestamp" } });
    this.error = "";
  }

  private async watch(signal: AbortSignal): Promise<void> {
    while (!signal.aborted) {
      try {
        const response = await this.authorized(() => this.url(""), { headers: { Accept: "text/event-stream" }, signal });
        if (!response.ok || !response.body) {
          const reason = (await response.text().catch(() => "")).slice(0, 120);
          throw new Error("연결 신청 실시간 읽기 실패(HTTP " + response.status + " " + reason + ") · 2초마다 직접 읽는 중");
        }
        this.error = "";
        void this.read();
        const decoder = new TextDecoder();
        let buffered = "";
        for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
          buffered += decoder.decode(chunk, { stream: true });
          const events = buffered.split("\n\n");
          buffered = events.pop() || "";
          if (events.some((event) => /^event: ?auth_revoked/m.test(event))) break;
          if (events.some((event) => /^event: ?(put|patch)/m.test(event))) void this.read();
        }
      } catch (error) {
        if (!signal.aborted) {
          this.remember(error);
          void this.read();
        }
      }
      if (!signal.aborted) await new Promise((resolve) => setTimeout(resolve, LanFirebaseRoom.RECONNECT_MS));
    }
  }

  private async read(): Promise<void> {
    if (this.reading) {
      this.again = true;
      return;
    }
    this.reading = true;
    try {
      do {
        this.again = false;
        const snapshot = (await this.request("GET", "")) as LanNodeSnapshot | null;
        Object.entries(snapshot?.report || {}).forEach(([uid, report]) => this.book.add(uid, report, new LanObserver(this.network).describe(this.hub.addressOf(uid))));
        Object.entries(snapshot?.signal || {}).forEach(([uid, devices]) => {
          Object.entries(devices || {}).forEach(([device, slot]) => void this.answer(uid, device, slot));
        });
      } while (this.again);
    } catch (error) {
      this.remember(error);
    }
    this.reading = false;
  }

  private async answer(uid: string, device: string, slot: LanOfferSlot): Promise<void> {
    if (!slot || !slot.id || !slot.offer || slot.answer || this.answered.has(slot.id)) return;
    this.answered.add(slot.id);
    try {
      const sdp = await this.hub.accept(uid + ":" + device, slot.offer, uid);
      await this.request("PUT", "signal/" + encodeURIComponent(uid) + "/" + encodeURIComponent(device) + "/answer", { id: slot.id, sdp });
    } catch (error) {
      this.remember(error);
    }
  }

  private async announce(method: string, body?: object): Promise<void> {
    const url = () => this.dbUrl + "/portal/classes/" + this.klass + "/_lan.json?auth=" + encodeURIComponent(this.credential.value());
    const response = await this.authorized(url, { method, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!response.ok) throw new Error("교실 서버 알림을 쓰지 못함(HTTP " + response.status + ")");
  }

  private url(path: string): string {
    const tail = path ? "/" + path : "";
    return this.dbUrl + "/lan/" + this.klass + tail + ".json?auth=" + encodeURIComponent(this.credential.value());
  }

  private async request(method: string, path: string, body?: unknown): Promise<unknown> {
    const response = await this.authorized(() => this.url(path), { method, body: body === undefined ? undefined : JSON.stringify(body) });
    if (response.status === 401 || response.status === 403) {
      throw new Error("데이터베이스 권한 거부 — 규칙 게시와 교사 계정 로그인을 확인하세요.");
    }
    if (!response.ok) throw new Error("Firebase HTTP " + response.status);
    return response.json();
  }

  private async authorized(url: () => string, init: RequestInit): Promise<Response> {
    await this.credential.keepFresh();
    const response = await fetch(url(), init);
    if (response.status !== 401 || !(await this.credential.renew())) return response;
    return fetch(url(), init);
  }

  private remember(error: unknown): void {
    this.error = error instanceof Error ? error.message : String(error);
    console.log("[firebase] " + this.error);
  }
}
