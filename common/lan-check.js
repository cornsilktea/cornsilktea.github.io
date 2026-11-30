"use strict";
class LanPingStats {
    constructor(samples) {
        this.samples = samples;
        this.samples.sort((a, b) => a - b);
    }
    average() {
        if (!this.samples.length)
            return 0;
        return Math.round(this.samples.reduce((sum, value) => sum + value, 0) / this.samples.length);
    }
    percentile(ratio) {
        if (!this.samples.length)
            return 0;
        return Math.round(this.samples[Math.min(this.samples.length - 1, Math.floor(this.samples.length * ratio))]);
    }
    max() {
        return this.percentile(1);
    }
}
class LanPingRun {
    constructor(peer, loadMs) {
        this.peer = peer;
        this.loadMs = loadMs;
        this.samples = [];
        this.sent = 0;
    }
    receive(message) {
        if (message.t === "q")
            this.samples.push(performance.now() - Number(message.at));
    }
    run(onProgress) {
        return new Promise((resolve) => {
            const started = performance.now();
            const ping = setInterval(() => {
                this.sent++;
                this.peer.send({ t: "p", at: performance.now() });
                const left = Math.max(0, Math.ceil(LanPingRun.SECONDS - (performance.now() - started) / 1000));
                const last = this.samples.length ? Math.round(this.samples[this.samples.length - 1]) : 0;
                onProgress(left, last);
            }, LanPingRun.PING_MS);
            const load = setInterval(() => this.peer.send({ t: "l", pad: LanPingRun.LOAD_TEXT }), this.loadMs);
            setTimeout(() => {
                clearInterval(ping);
                clearInterval(load);
                setTimeout(() => resolve({ sent: this.sent, lost: Math.max(0, this.sent - this.samples.length), stats: new LanPingStats(this.samples.slice()) }), LanPingRun.LATE_WAIT_MS);
            }, LanPingRun.SECONDS * 1000);
        });
    }
}
LanPingRun.SECONDS = 20;
LanPingRun.PING_MS = 250;
LanPingRun.DEFAULT_LOAD_MS = 143;
LanPingRun.LATE_WAIT_MS = 1500;
LanPingRun.LOAD_TEXT = "x".repeat(140);
class LanWakeLock {
    static hold() {
        const api = navigator.wakeLock;
        if (api)
            api.request("screen").catch(() => undefined);
    }
}
class LanPermissionProbe {
    static async describe() {
        const found = [];
        for (const name of LanPermissionProbe.NAMES) {
            try {
                const status = await navigator.permissions.query({ name: name });
                found.push(name + "=" + status.state);
            }
            catch (error) {
                continue;
            }
        }
        return found.join(", ") || "없음";
    }
}
LanPermissionProbe.NAMES = ["local-network", "local-network-access"];
class LanCheckView {
    constructor() {
        this.title = this.element("lcTitle");
        this.big = this.element("lcBig");
        this.note = this.element("lcNote");
        this.table = this.element("lcTable");
        this.retry = this.element("lcRetry");
        this.links = this.element("lcLinks");
        this.nameRow = this.element("lcNameRow");
        this.nameInput = this.element("lcName");
    }
    onRetry(listener) {
        this.retry.addEventListener("click", listener);
    }
    askName() {
        this.nameRow.hidden = false;
    }
    typedName() {
        return this.nameInput.value.trim().slice(0, 20);
    }
    status(title, big, note) {
        this.title.textContent = title;
        this.big.textContent = big;
        this.note.textContent = note;
    }
    rows(rows) {
        this.table.textContent = "";
        rows.forEach(([label, value]) => {
            const row = document.createElement("tr");
            const head = document.createElement("th");
            const cell = document.createElement("td");
            head.textContent = label;
            cell.textContent = value;
            row.append(head, cell);
            this.table.appendChild(row);
        });
    }
    directLinks(urls) {
        this.links.textContent = "";
        if (!urls.length)
            return;
        const guide = document.createElement("p");
        guide.textContent = "원인 확인: 아래 버튼을 눌러 노트북 페이지가 열리는지 보세요.";
        this.links.appendChild(guide);
        urls.forEach((url) => {
            const link = document.createElement("a");
            link.href = url;
            link.textContent = "노트북 직접 열기 " + new URL(url).host;
            this.links.appendChild(link);
        });
    }
    busy(busy) {
        this.retry.disabled = busy;
    }
    element(id) {
        const found = document.getElementById(id);
        if (!found)
            throw new Error(id);
        return found;
    }
}
class LanCheckPage {
    constructor() {
        this.view = new LanCheckView();
        this.peer = new LanClassroomLink();
        this.login = "-";
        this.params = new URLSearchParams(location.search);
        this.direct = this.params.has("direct");
        this.klass = (this.direct ? this.params.get("klass") : this.params.get("c")) || "";
        this.signal = null;
        this.run = null;
        this.connectMs = 0;
        this.loadMs = LanPingRun.DEFAULT_LOAD_MS;
        this.busy = false;
    }
    start() {
        this.view.onRetry(() => void this.measure(true));
        this.peer.onMessage = (message) => this.receive(message);
        this.peer.onClose = () => this.view.status("연결이 끊겼어요", "--", "‘다시 재기’를 눌러 주세요.");
        if (this.direct) {
            this.signal = new LanDirectSignal();
            this.view.askName();
            this.view.status("노트북 페이지가 열렸어요", "준비", "이 화면이 보이면 같은 망에서 노트북에 닿습니다. 이름을 적고 ‘다시 재기’를 누르세요.");
            void this.measure(true);
            return;
        }
        if (!/^(?:[1-3]-[1-5]|contest)$/.test(this.klass)) {
            this.view.status("주소를 확인해 주세요", "--", "교사 화면의 QR 로 들어와야 합니다(?c=반).");
            this.view.busy(true);
            return;
        }
        this.view.status("로그인 확인 중", "--", "학교 구글 계정으로 로그인해 주세요.");
        document.addEventListener("portal-user-changed", () => this.onUser());
        this.onUser();
    }
    onUser() {
        const user = window.PORTAL_USER;
        const config = window.PORTAL_CONFIG;
        if (this.signal || !user || !config)
            return;
        this.signal = new LanFirebaseSignal(config.DB_URL, this.klass, user);
        void this.measure(true);
    }
    receive(message) {
        if (message.t === "go") {
            const wanted = Number(message.loadMs);
            if (wanted >= 20 && wanted <= 1000)
                this.loadMs = wanted;
            void this.measure(false);
            return;
        }
        if (this.run)
            this.run.receive(message);
    }
    async measure(reconnect) {
        const signal = this.signal;
        if (!signal || this.busy)
            return;
        this.busy = true;
        this.view.busy(true);
        this.view.directLinks([]);
        LanWakeLock.hold();
        const report = await this.blankReport();
        try {
            if (reconnect || !this.peer.isOpen())
                await this.connect(signal);
            report.connectMs = this.connectMs;
            this.peer.send({ t: "hi", name: report.name });
            report.loadMs = this.loadMs;
            this.run = new LanPingRun(this.peer, report.loadMs);
            const result = await this.run.run((left, last) => this.view.status("측정 중 " + left + "초 (전송 " + report.loadMs + "ms)", last ? last + "ms" : "--", "화면을 끄지 말고 기다려 주세요."));
            report.ok = result.sent > result.lost;
            report.sent = result.sent;
            report.lost = result.lost;
            report.avg = result.stats.average();
            report.p95 = result.stats.percentile(0.95);
            report.max = result.stats.max();
            if (!report.ok)
                report.cause = "연결은 됐지만 응답이 없음";
        }
        catch (error) {
            const code = error instanceof LanFailure ? error.code : "network";
            report.cause = LanCheckPage.FAILURES[code];
            report.detail = String(error.message || "");
            if (code === "ice-failed" && !this.direct)
                await this.offerDirectLinks();
        }
        const candidates = this.peer.candidates();
        report.local = candidates.local;
        report.remote = candidates.remote;
        await this.finish(signal, report);
        this.busy = false;
        this.view.busy(false);
    }
    async connect(signal) {
        this.view.status("노트북에 연결 중", "…", "");
        const started = performance.now();
        await this.peer.connect(signal);
        this.connectMs = Math.round(performance.now() - started);
        const user = window.PORTAL_USER;
        if (this.direct || !user)
            return;
        this.peer.setPlace("확인 페이지");
        const result = await this.peer.login(await user.getToken());
        this.login = result.ok ? "통과" : "실패: " + result.reason;
    }
    async finish(signal, report) {
        if (signal instanceof LanFirebaseSignal && report.cause !== LanCheckPage.FAILURES.rules) {
            report.firebaseMs = await signal.measureRoundTrip().catch(() => 0);
        }
        let saved = "교사 화면에 보냈어요";
        await signal.report(report).catch(() => {
            saved = "교사 화면에 보내지 못했어요. 이 화면을 보여 주세요";
        });
        if (report.ok)
            this.view.status("측정 끝", report.avg + "ms", saved);
        else
            this.view.status("실패", "✕", report.cause);
        this.view.rows([
            ["로그인 확인", this.login],
            ["평균 / 95% / 최대", report.ok ? report.avg + " / " + report.p95 + " / " + report.max + " ms" : "-"],
            ["부하 전송 간격", report.loadMs + " ms"],
            ["유실", report.ok ? report.lost + " / " + report.sent : "-"],
            ["지금 방식(Firebase) 왕복", report.firebaseMs ? report.firebaseMs + " ms" : "-"],
            ["연결에 걸린 시간", report.connectMs ? report.connectMs + " ms" : "-"],
            ["이 기기 후보", report.local || "-"],
            ["노트북 후보", report.remote || "-"],
            ["로컬 네트워크 권한", report.permission],
            ["저장", saved]
        ]);
    }
    async offerDirectLinks() {
        const config = window.PORTAL_CONFIG;
        const user = window.PORTAL_USER;
        if (!config || !user)
            return;
        const url = config.DB_URL.replace(/\/+$/, "") + "/lan/" + this.klass + "/server.json?auth=" + encodeURIComponent(await user.getToken());
        const notice = (await fetch(url).then((response) => response.json()).catch(() => null));
        if (!notice || !notice.ips)
            return;
        const urls = notice.ips
            .filter((ip) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip))
            .map((ip) => "http://" + ip + ":" + Number(notice.port) + "/tools/lan-check.html?direct&klass=" + this.klass);
        this.view.directLinks(urls);
    }
    async blankReport() {
        const user = window.PORTAL_USER;
        return {
            ok: false,
            name: (this.direct ? this.view.typedName() : user ? user.name : "") || "이름 없음",
            klass: this.klass,
            mode: this.direct ? "direct" : "pages",
            cause: "",
            detail: "",
            sent: 0,
            lost: 0,
            avg: 0,
            p95: 0,
            max: 0,
            connectMs: 0,
            firebaseMs: 0,
            loadMs: this.loadMs,
            local: "",
            remote: "",
            permission: await LanPermissionProbe.describe(),
            agent: navigator.userAgent.slice(0, 200)
        };
    }
}
LanCheckPage.FAILURES = {
    rules: "데이터베이스 규칙에 막힘(lan 규칙을 게시해야 합니다)",
    "server-off": "교사 노트북의 교실 확인이 꺼져 있음",
    "no-answer": "교사 노트북이 응답하지 않음",
    "ice-failed": "기기와 노트북 사이 직접 연결 실패(기기 간 통신 차단·UDP 차단·방화벽 가능)",
    network: "인터넷 또는 통신 오류",
    unsupported: "이 브라우저는 WebRTC 를 지원하지 않음"
};
new LanCheckPage().start();
