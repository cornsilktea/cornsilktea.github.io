"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanTeacherCredential = void 0;
class LanTeacherCredential {
    renewUrl;
    clock;
    static MARGIN_MS = 300000;
    static RETRY_MS = 10000;
    token = "";
    refresh = "";
    expiresAt = Infinity;
    triedAt = 0;
    pending = null;
    problem = "";
    constructor(renewUrl, clock) {
        this.renewUrl = renewUrl;
        this.clock = clock;
    }
    accept(token, refresh) {
        this.token = token;
        this.expiresAt = LanTeacherCredential.expiryOf(token);
        if (refresh)
            this.refresh = refresh;
        this.problem = "";
    }
    forget() {
        this.accept("", "");
        this.refresh = "";
        this.triedAt = 0;
    }
    value() {
        return this.token;
    }
    async keepFresh() {
        if (this.expiresAt - this.clock.now() < LanTeacherCredential.MARGIN_MS)
            await this.renew();
    }
    renew() {
        if (this.pending)
            return this.pending;
        if (!this.refresh || Date.now() - this.triedAt < LanTeacherCredential.RETRY_MS)
            return Promise.resolve(false);
        this.triedAt = Date.now();
        this.pending = this.exchange().finally(() => (this.pending = null));
        return this.pending;
    }
    async exchange() {
        const used = this.refresh;
        try {
            const response = await fetch(this.renewUrl, {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: used }).toString()
            });
            const reply = (await response.json());
            if (!response.ok || !reply.id_token)
                throw new Error(reply.error?.message || "HTTP " + response.status);
            if (this.refresh !== used)
                return false;
            this.accept(reply.id_token, reply.refresh_token || "");
            return true;
        }
        catch (error) {
            this.problem = "교사 로그인 자동 갱신 실패(" + (error instanceof Error ? error.message : String(error)) + ") · 교사 화면 탭을 열어 두세요";
            console.log("[login] " + this.problem);
            return false;
        }
    }
    static expiryOf(token) {
        try {
            const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
            return claims.exp ? claims.exp * 1000 : Infinity;
        }
        catch {
            return Infinity;
        }
    }
}
exports.LanTeacherCredential = LanTeacherCredential;
