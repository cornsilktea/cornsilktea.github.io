"use strict";
class LanFailure extends Error {
    constructor(code, detail = "") {
        super(detail);
        this.code = code;
    }
}
class LanSignal {
    async clear() {
        return;
    }
    static pause(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
}
class LanFirebaseSignal extends LanSignal {
    constructor(dbUrl, klass, user) {
        super();
        this.dbUrl = dbUrl;
        this.klass = klass;
        this.user = user;
        this.device = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    }
    async exchange(offer) {
        const notice = (await this.request("GET", "server"));
        if (!notice || !notice.at || Date.now() - notice.at > LanFirebaseSignal.NOTICE_STALE_MS)
            throw new LanFailure("server-off");
        await this.request("PUT", this.signalPath(), { id: offer.id, offer: offer.sdp });
        const until = Date.now() + LanFirebaseSignal.ANSWER_WAIT_MS;
        while (Date.now() < until) {
            await LanSignal.pause(LanFirebaseSignal.ANSWER_POLL_MS);
            const answer = (await this.request("GET", this.signalPath() + "/answer"));
            if (answer && answer.id === offer.id)
                return answer.sdp;
        }
        throw new LanFailure("no-answer");
    }
    async report(report) {
        await this.request("PUT", "report/" + this.user.uid, report);
    }
    async clear() {
        await this.request("DELETE", this.signalPath());
    }
    async measureRoundTrip() {
        const samples = [];
        for (let i = 0; i < 6; i++) {
            const start = performance.now();
            await this.request("PUT", "report/" + this.user.uid + "/probe", i);
            if (i > 0)
                samples.push(performance.now() - start);
        }
        samples.sort((a, b) => a - b);
        return Math.round(samples[Math.floor(samples.length / 2)]);
    }
    signalPath() {
        return "signal/" + this.user.uid + "/" + this.device;
    }
    async request(method, path, body) {
        const token = await this.user.getToken();
        const url = this.dbUrl.replace(/\/+$/, "") + "/lan/" + this.klass + "/" + path + ".json?auth=" + encodeURIComponent(token);
        let response;
        try {
            response = await fetch(url, { method, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
        }
        catch (error) {
            throw new LanFailure("network", String(error));
        }
        if (response.status === 401 || response.status === 403)
            throw new LanFailure("rules");
        if (!response.ok)
            throw new LanFailure("network", "HTTP " + response.status);
        return response.json();
    }
}
LanFirebaseSignal.ANSWER_WAIT_MS = 15000;
LanFirebaseSignal.ANSWER_POLL_MS = 700;
LanFirebaseSignal.NOTICE_STALE_MS = 150000;
class LanDirectSignal extends LanSignal {
    async exchange(offer) {
        const answer = (await this.post("/api/direct/offer", offer));
        return answer.sdp;
    }
    async report(report) {
        await this.post("/api/direct/report", report);
    }
    async post(path, body) {
        let response;
        try {
            response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        }
        catch (error) {
            throw new LanFailure("network", String(error));
        }
        if (!response.ok)
            throw new LanFailure("no-answer", "HTTP " + response.status);
        return response.json();
    }
}
class LanPeer {
    constructor() {
        this.connection = null;
        this.channel = null;
        this.offerSdp = "";
        this.answerSdp = "";
        this.sentAt = 0;
        this.onMessage = () => undefined;
        this.onClose = () => undefined;
    }
    async connect(signal) {
        if (typeof RTCPeerConnection === "undefined")
            throw new LanFailure("unsupported");
        this.close();
        const connection = new RTCPeerConnection({ iceServers: [] });
        const channel = connection.createDataChannel("lan", { ordered: true });
        this.connection = connection;
        this.channel = channel;
        channel.onmessage = (event) => this.onMessage(JSON.parse(String(event.data)));
        await connection.setLocalDescription(await connection.createOffer());
        await this.gathered(connection);
        this.offerSdp = connection.localDescription ? connection.localDescription.sdp : "";
        this.answerSdp = await signal.exchange({ id: LanPeer.randomId(), sdp: this.offerSdp });
        await connection.setRemoteDescription({ type: "answer", sdp: this.answerSdp });
        await this.opened(connection, channel);
        channel.onclose = () => this.onClose();
    }
    isOpen() {
        return !!this.channel && this.channel.readyState === "open";
    }
    send(message) {
        if (!this.channel || this.channel.readyState !== "open")
            return;
        this.channel.send(JSON.stringify(message));
        this.sentAt = Date.now();
    }
    quietFor() {
        return Date.now() - this.sentAt;
    }
    close() {
        if (this.channel)
            this.channel.onclose = null;
        if (this.connection)
            this.connection.close();
        this.channel = null;
        this.connection = null;
    }
    candidates() {
        return { local: LanPeer.summarize(this.offerSdp), remote: LanPeer.summarize(this.answerSdp) };
    }
    static randomId() {
        return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    }
    static summarize(sdp) {
        const found = [];
        sdp.split(/\r?\n/).forEach((line) => {
            const match = /^a=candidate:\S+ \d+ (\S+) \d+ (\S+) \d+ typ (\S+)/.exec(line);
            if (!match)
                return;
            const address = match[2].endsWith(".local") ? "mDNS(.local)" : match[2];
            const text = match[3] + " " + match[1].toLowerCase() + " " + address;
            if (found.indexOf(text) < 0)
                found.push(text);
        });
        return found.join(", ");
    }
    gathered(connection) {
        if (connection.iceGatheringState === "complete")
            return Promise.resolve();
        return new Promise((resolve) => {
            const done = () => {
                clearTimeout(timer);
                connection.removeEventListener("icegatheringstatechange", check);
                resolve();
            };
            const check = () => {
                if (connection.iceGatheringState === "complete")
                    done();
            };
            const timer = setTimeout(done, LanPeer.GATHER_WAIT_MS);
            connection.addEventListener("icegatheringstatechange", check);
        });
    }
    opened(connection, channel) {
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
                if (connection.connectionState === "failed")
                    fail();
            });
        });
    }
}
LanPeer.GATHER_WAIT_MS = 3000;
LanPeer.OPEN_WAIT_MS = 12000;
