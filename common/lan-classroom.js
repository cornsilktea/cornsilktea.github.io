"use strict";
class LanOverlay {
    constructor(onRetry) {
        this.box = document.createElement("div");
        this.text = document.createElement("p");
        this.detail = document.createElement("p");
        this.button = document.createElement("button");
        this.box.setAttribute("data-lan-overlay", "");
        this.box.style.cssText = "position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147482500;display:flex;flex-direction:column;align-items:center;justify-content:center;" +
            "gap:12px;padding:24px;text-align:center;background:rgba(14,20,17,0.92);color:#fff;font-family:'Nanum Gothic','Malgun Gothic',sans-serif";
        this.text.style.cssText = "font-size:20px;font-weight:700;margin:0";
        this.detail.style.cssText = "font-size:13px;margin:0;color:#A3B0A6";
        this.button.type = "button";
        this.button.textContent = "다시 시도";
        this.button.style.cssText = "font:700 16px 'Nanum Gothic','Malgun Gothic',sans-serif;height:46px;padding:0 28px;border-radius:6px;border:1px solid #D97B4F;background:#D97B4F;color:#fff";
        this.button.addEventListener("click", onRetry);
        this.box.append(this.text, this.detail, this.button);
    }
    show(text, detail, retry) {
        this.text.textContent = text;
        this.detail.textContent = detail;
        this.button.style.display = retry ? "block" : "none";
        if (!this.box.isConnected)
            document.body.appendChild(this.box);
    }
    hide() {
        this.box.remove();
    }
}
class LanClassroom {
    constructor() {
        this.overlay = new LanOverlay(() => void this.retry());
        this.link = null;
        this.signal = null;
        this.database = null;
        this.remote = null;
        this.options = { routes: null, place: "" };
        this.ready = null;
        this.local = false;
        this.connected = false;
        this.connecting = false;
        this.gaveUp = false;
        this.downSince = 0;
        this.shownAt = 0;
        this.place = "";
        this.klass = "";
        this.leaving = false;
    }
    static shared() {
        return LanClassroom.instance || (LanClassroom.instance = new LanClassroom());
    }
    usingClassroom() {
        return this.local;
    }
    open(remote, options, ready) {
        const found = LanClassroom.CLASS_PATTERN.exec(location.search);
        if (!found || (location.protocol !== "http:" && location.protocol !== "https:")) {
            ready(remote);
            return;
        }
        this.klass = found[1];
        this.remote = remote;
        this.options = options;
        this.place = options.place;
        this.ready = ready;
        document.addEventListener("portal-lan", () => this.decide());
        document.addEventListener("portal-user-changed", () => this.decide());
        setInterval(() => this.decide(), LanClassroom.WATCH_MS);
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden)
                this.shownAt = this.downSince = Date.now();
        });
        this.decide();
    }
    setPlace(place) {
        this.place = place;
        this.link?.setPlace(place);
    }
    serverAnnounced() {
        const notice = window.PORTAL_LAN;
        return !!notice && !!notice.at && Date.now() - notice.at < LanClassroom.NOTICE_FRESH_MS;
    }
    decide() {
        if (window.PORTAL_LAN === undefined || !window.PORTAL_USER)
            return;
        const announced = this.serverAnnounced();
        if (!this.local && this.ready) {
            if (announced) {
                this.local = true;
                void this.retry();
            }
            else {
                this.finish(this.remote);
            }
            return;
        }
        if (this.leaving)
            return;
        const busy = !!this.options.busy && this.options.busy();
        if (!this.local) {
            if (announced && !busy)
                location.reload();
            return;
        }
        /* 화면을 껐다 켠 직후에는 알림 시각이 낡아 보이므로, 새로 읽을 시간을 준 뒤에 판단한다 */
        const woke = !document.hidden && Date.now() - this.shownAt > LanClassroom.WAKE_GRACE_MS;
        if (!window.PORTAL_LAN || (!announced && !this.connected && woke)) {
            if (!busy)
                location.reload();
            else if (!this.connected)
                this.backToStart();
            return;
        }
        if (!this.connected && !this.gaveUp && !this.ready)
            this.recover();
    }
    backToStart() {
        this.leaving = true;
        this.options.lost?.();
        this.overlay.show("연결이 끊겼어요", "교실 서버가 꺼졌어요. 시작 화면으로 돌아갑니다.", false);
        setTimeout(() => location.reload(), LanClassroom.NOTICE_MS);
    }
    finish(database) {
        const ready = this.ready;
        this.ready = null;
        ready?.(database);
    }
    recover() {
        if (document.hidden) {
            this.downSince = Date.now();
            return;
        }
        if (Date.now() - this.downSince > LanClassroom.GIVE_UP_MS) {
            this.gaveUp = true;
            this.options.lost?.();
            this.overlay.show("연결이 끊겼어요", LanClassroom.FAILED, true);
            return;
        }
        if (!this.connecting)
            void this.reconnect();
    }
    async retry() {
        if (this.connecting)
            return;
        this.overlay.show("교실 서버에 연결 중", "", false);
        try {
            await this.connect();
        }
        catch (error) {
            this.overlay.show(LanClassroom.FAILED, error instanceof Error ? error.message : "", true);
            return;
        }
        if (this.gaveUp) {
            location.reload();
            return;
        }
        this.overlay.hide();
        if (!this.ready)
            return;
        try {
            this.finish(await this.splitDatabase());
        }
        catch (error) {
            this.overlay.show(LanClassroom.FAILED, "설정 파일을 읽지 못함", true);
        }
    }
    async reconnect() {
        try {
            await this.connect();
        }
        catch (error) {
            await new Promise((resolve) => setTimeout(resolve, LanClassroom.RETRY_MS));
        }
    }
    async connect() {
        const user = window.PORTAL_USER;
        const config = window.PORTAL_CONFIG;
        if (!user || !config)
            throw new Error("로그인이 필요합니다");
        this.connecting = true;
        try {
            if (!this.link)
                this.link = this.createLink();
            if (!this.signal)
                this.signal = new LanFirebaseSignal(config.DB_URL, this.klass, user);
            await this.link.connect(this.signal);
            this.link.setPlace(this.place);
            const result = await this.link.login(await user.getToken());
            if (!result.ok)
                throw new Error(result.reason);
            this.connected = true;
        }
        catch (error) {
            if (error instanceof LanFailure)
                throw new Error(LanClassroom.describe(error.code));
            throw error;
        }
        finally {
            this.connecting = false;
        }
    }
    createLink() {
        const link = new LanClassroomLink();
        this.database = new LanDatabase();
        link.use(this.database);
        link.keepAwake = () => !!this.options.busy && this.options.busy();
        link.onClose = () => {
            this.connected = false;
            this.downSince = Date.now();
        };
        this.showMeter(link);
        return link;
    }
    async splitDatabase() {
        const database = this.database;
        if (!this.options.routes || !this.remote)
            return database;
        const response = await fetch(this.options.routes, { cache: "no-store" });
        const routes = (await response.json());
        return new LanSplitDatabase(this.remote, database, routes.localRoots);
    }
    showMeter(link) {
        const attach = () => {
            PortalFpsMeter.shared().linkPing(() => link.ping());
            PortalFpsMeter.shared().show();
        };
        if (typeof PortalFpsMeter === "function") {
            attach();
            return;
        }
        let script = document.querySelector("script[data-fps-meter-script]");
        if (!script) {
            script = document.createElement("script");
            script.charset = "utf-8";
            script.src = "common/fps-meter.js";
            script.setAttribute("data-fps-meter-script", "");
            document.head.appendChild(script);
        }
        script.addEventListener("load", attach);
    }
    static describe(code) {
        if (code === "server-off")
            return "선생님 컴퓨터의 교실 서버가 꺼져 있어요";
        if (code === "rules")
            return "데이터베이스 규칙에 막힘";
        if (code === "ice-failed")
            return "같은 와이파이인지 확인해 주세요";
        return "응답이 없어요";
    }
}
LanClassroom.instance = null;
LanClassroom.CLASS_PATTERN = /[?&]c=([1-3]-[1-5]|contest)(?:&|$)/;
LanClassroom.NOTICE_FRESH_MS = 150000;
LanClassroom.RETRY_MS = 1500;
LanClassroom.GIVE_UP_MS = 15000;
LanClassroom.WATCH_MS = 1000;
LanClassroom.NOTICE_MS = 2500;
LanClassroom.WAKE_GRACE_MS = 12000;
LanClassroom.FAILED = "교실 서버에 연결 못함";
