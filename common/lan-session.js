"use strict";
/* 화면이 꺼진 사이 노트북이 연결을 정리해도 태블릿은 한참 모를 수 있어, 응답이 없으면 스스로 끊김으로 본다 */
class LanLinkWatch {
    constructor(active, probe, lost) {
        this.active = active;
        this.probe = probe;
        this.lost = lost;
        this.deadline = 0;
        this.tickedAt = Date.now();
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden)
                this.wake();
        });
        setInterval(() => this.tick(), LanLinkWatch.TICK_MS);
    }
    heard() {
        this.deadline = Date.now() + LanLinkWatch.SILENCE_MS;
    }
    wake() {
        this.deadline = Date.now() + LanLinkWatch.WAKE_REPLY_MS;
        this.probe();
    }
    tick() {
        const now = Date.now();
        const paused = now - this.tickedAt > LanLinkWatch.PAUSED_MS;
        this.tickedAt = now;
        if (document.hidden || !this.active())
            return;
        if (paused)
            this.wake();
        else if (now > this.deadline)
            this.lost();
    }
}
LanLinkWatch.TICK_MS = 1000;
LanLinkWatch.SILENCE_MS = 6000;
LanLinkWatch.WAKE_REPLY_MS = 2500;
LanLinkWatch.PAUSED_MS = 3000;
class LanClassroomLink {
    constructor() {
        this.peer = new LanPeer();
        this.watch = new LanLinkWatch(() => this.signedIn, () => this.peer.send({ t: "k" }), () => this.drop());
        this.database = null;
        this.loginReply = null;
        this.place = "";
        this.signedIn = false;
        this.pingMs = null;
        this.heardAt = 0;
        this.onMessage = () => undefined;
        this.onClose = () => undefined;
        this.keepAwake = () => false;
        this.peer.onMessage = (message) => this.receive(message);
        this.peer.onClose = () => this.closed();
        document.addEventListener("visibilitychange", () => this.sendPlace());
        setInterval(() => {
            /* 절전 방지 신호는 방 안에서 보낼 자료가 없을 때만. 대기 중인 기기는 와이파이를 거의 쓰지 않는다 */
            if (this.signedIn && !document.hidden && this.keepAwake() && this.peer.quietFor() >= LanClassroomLink.QUIET_MS)
                this.peer.send({ t: "k" });
        }, LanClassroomLink.KEEP_AWAKE_MS);
    }
    async connect(signal) {
        this.signedIn = false;
        this.database?.detach();
        await this.peer.connect(signal);
        signal.clear().catch(() => undefined);
    }
    async login(token) {
        const result = await new Promise((resolve) => {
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
    use(database) {
        this.database = database;
        if (this.signedIn)
            database.attach(this.peer);
    }
    setPlace(place) {
        this.place = place;
        this.sendPlace();
    }
    ping() {
        return this.signedIn && Date.now() - this.heardAt <= LanClassroomLink.SILENT_MS ? this.pingMs : null;
    }
    send(message) {
        this.peer.send(message);
    }
    isOpen() {
        return this.peer.isOpen();
    }
    candidates() {
        return this.peer.candidates();
    }
    drop() {
        this.peer.close();
        this.closed();
    }
    closed() {
        this.signedIn = false;
        this.database?.detach();
        this.onClose();
    }
    receive(message) {
        this.watch.heard();
        if (message.t === "ping") {
            this.heardAt = Date.now();
            this.pingMs = typeof message.ms === "number" ? message.ms : null;
            this.peer.send({ t: "pong", at: message.at });
        }
        else if (message.t === "auth") {
            if (this.loginReply)
                this.loginReply({ ok: message.ok === true, reason: String(message.reason || "") });
        }
        else if (message.t === "k") {
            return;
        }
        else if (message.t === "db") {
            this.database?.receive(message);
        }
        else {
            this.onMessage(message);
        }
    }
    sendPlace() {
        if (this.signedIn)
            this.peer.send({ t: "where", place: this.place, hidden: document.hidden, page: location.pathname.split("/").pop() || "" });
    }
}
LanClassroomLink.LOGIN_WAIT_MS = 8000;
LanClassroomLink.SILENT_MS = 5000;
LanClassroomLink.KEEP_AWAKE_MS = 150;
LanClassroomLink.QUIET_MS = 120;
