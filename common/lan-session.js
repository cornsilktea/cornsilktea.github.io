"use strict";
class LanClassroomLink {
    constructor() {
        this.peer = new LanPeer();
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
        this.peer.onClose = () => {
            this.signedIn = false;
            this.database?.detach();
            this.onClose();
        };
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
    receive(message) {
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
            this.peer.send({ t: "where", place: this.place, hidden: document.hidden });
    }
}
LanClassroomLink.LOGIN_WAIT_MS = 8000;
LanClassroomLink.SILENT_MS = 5000;
LanClassroomLink.KEEP_AWAKE_MS = 150;
LanClassroomLink.QUIET_MS = 120;
