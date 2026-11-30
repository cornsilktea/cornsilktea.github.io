import { LanClock } from "./clock";

interface LanRenewReply {
  id_token?: string;
  refresh_token?: string;
  error?: { message?: string };
}

export class LanTeacherCredential {
  private static readonly MARGIN_MS = 300000;
  private static readonly RETRY_MS = 10000;

  private token = "";
  private refresh = "";
  private expiresAt = Infinity;
  private triedAt = 0;
  private pending: Promise<boolean> | null = null;
  problem = "";

  constructor(private readonly renewUrl: string, private readonly clock: LanClock) {}

  accept(token: string, refresh: string): void {
    this.token = token;
    this.expiresAt = LanTeacherCredential.expiryOf(token);
    if (refresh) this.refresh = refresh;
    this.problem = "";
  }

  forget(): void {
    this.accept("", "");
    this.refresh = "";
    this.triedAt = 0;
  }

  value(): string {
    return this.token;
  }

  async keepFresh(): Promise<void> {
    if (this.expiresAt - this.clock.now() < LanTeacherCredential.MARGIN_MS) await this.renew();
  }

  renew(): Promise<boolean> {
    if (this.pending) return this.pending;
    if (!this.refresh || Date.now() - this.triedAt < LanTeacherCredential.RETRY_MS) return Promise.resolve(false);
    this.triedAt = Date.now();
    this.pending = this.exchange().finally(() => (this.pending = null));
    return this.pending;
  }

  private async exchange(): Promise<boolean> {
    const used = this.refresh;
    try {
      const response = await fetch(this.renewUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: used }).toString()
      });
      const reply = (await response.json()) as LanRenewReply;
      if (!response.ok || !reply.id_token) throw new Error(reply.error?.message || "HTTP " + response.status);
      if (this.refresh !== used) return false;
      this.accept(reply.id_token, reply.refresh_token || "");
      return true;
    } catch (error) {
      this.problem = "교사 로그인 자동 갱신 실패(" + (error instanceof Error ? error.message : String(error)) + ") · 교사 화면 탭을 열어 두세요";
      console.log("[login] " + this.problem);
      return false;
    }
  }

  private static expiryOf(token: string): number {
    try {
      const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")) as { exp?: number };
      return claims.exp ? claims.exp * 1000 : Infinity;
    } catch {
      return Infinity;
    }
  }
}
