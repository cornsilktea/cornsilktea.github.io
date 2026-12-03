"use strict";
class LanStudentTable {
    constructor(summary, body) {
        this.summary = summary;
        this.body = body;
    }
    paint(students) {
        const count = (level) => students.filter((student) => student.level === level).length;
        this.summary.textContent = "접속 " + (students.length - count("gone")) + "명 · " +
            Object.keys(LanStudentTable.LABELS).map((level) => LanStudentTable.LABELS[level] + " " + count(level)).join(" · ");
        this.body.textContent = "";
        students.forEach((student) => this.body.appendChild(this.row(student)));
    }
    row(student) {
        const line = document.createElement("tr");
        const light = document.createElement("td");
        const dot = document.createElement("span");
        dot.className = "dot " + student.level;
        light.append(dot, LanStudentTable.LABELS[student.level]);
        line.appendChild(light);
        [student.name, student.address || "-", student.ping === null ? "--" : student.ping + "ms", student.place || "-", new Date(student.connectedAt).toLocaleTimeString("ko-KR", { hour12: false })].forEach((value) => {
            const cell = document.createElement("td");
            cell.textContent = value;
            line.appendChild(cell);
        });
        return line;
    }
}
LanStudentTable.LABELS = { green: "좋음", orange: "느림", red: "나쁨", gray: "화면 꺼짐·다른 앱", gone: "끊김" };
class LanAutoStartRequest {
    constructor(search, options) {
        this.options = options;
        this.used = false;
        const query = new URLSearchParams(search);
        this.wanted = query.get(LanAutoStartRequest.CLASS_KEY) || "";
        this.enabled = query.get(LanAutoStartRequest.AUTO_KEY) === "1";
    }
    selectClass() {
        const known = Array.from(this.options.options).some((option) => option.value === this.wanted);
        if (known)
            this.options.value = this.wanted;
    }
    takeIfReady(loggedIn, serverStateKnown, running) {
        if (!this.enabled || this.used || !loggedIn || !serverStateKnown)
            return false;
        this.used = true;
        return !running && this.options.value === this.wanted;
    }
}
LanAutoStartRequest.CLASS_KEY = "c";
LanAutoStartRequest.AUTO_KEY = "auto";
class LanTeacherPage {
    constructor() {
        this.auth = new AccountAuthClient();
        this.user = null;
        this.state = null;
        this.shownLink = "";
        this.shownCheckLink = "";
        this.tokenSentAt = 0;
        this.login = this.element("ltLogin");
        this.userText = this.element("ltUser");
        this.klass = this.element("ltClass");
        this.startButton = this.element("ltStart");
        this.stopButton = this.element("ltStop");
        this.goButton = this.element("ltGo");
        this.error = this.element("ltError");
        this.load = this.element("ltLoad");
        this.students = new LanStudentTable(this.element("ltStudentSummary"), this.element("ltStudents"));
        this.autoStart = new LanAutoStartRequest(location.search, this.klass);
    }
    start() {
        this.klass.add(new Option("대회서버", LanTeacherPage.CONTEST));
        [1, 2, 3].forEach((grade) => [1, 2, 3, 4, 5].forEach((cls) => this.klass.add(new Option(grade + "학년 " + cls + "반", grade + "-" + cls))));
        this.autoStart.selectClass();
        this.login.addEventListener("click", () => void this.attempt(() => this.auth.signIn()));
        this.startButton.addEventListener("click", () => void this.startServer());
        this.stopButton.addEventListener("click", () => void this.attempt(() => this.command("/api/stop", {})));
        this.goButton.addEventListener("click", () => void this.attempt(() => this.command("/api/go", { loadMs: Number(this.load.value) })));
        void this.attempt(async () => {
            await this.auth.prepare();
            this.auth.watch((user) => this.onUser(user));
            this.login.disabled = false;
        });
        setInterval(() => void this.refresh(), LanTeacherPage.REFRESH_MS);
        setInterval(() => void this.renewToken(), LanTeacherPage.TOKEN_MS);
    }
    startServer() {
        return this.attempt(async () => this.command("/api/start", { klass: this.klass.value, token: await this.token(), refresh: this.refreshKey() }));
    }
    startFromAddressIfRequested() {
        const running = !!this.state && !!this.state.klass;
        if (this.autoStart.takeIfReady(!!this.user, !!this.state, running))
            void this.startServer();
    }
    async renewToken() {
        const user = this.user;
        if (!user || !this.state || !this.state.klass)
            return;
        this.tokenSentAt = Date.now();
        await this.attempt(async () => this.command("/api/token", { token: await user.getIdToken(true), refresh: this.refreshKey() }));
    }
    onUser(user) {
        const teacher = !!user && AccountPolicy.ADMIN_UIDS.indexOf(user.uid) >= 0;
        this.user = teacher ? user : null;
        this.userText.textContent = !user ? "로그인하지 않음" : teacher ? (user.email || "") + " 로그인됨" : "교사 계정이 아닙니다. 다시 로그인해 주세요.";
        this.paintButtons();
        this.startFromAddressIfRequested();
    }
    token() {
        if (!this.user)
            return Promise.reject(new Error("교사 계정으로 로그인해 주세요."));
        return this.user.getIdToken();
    }
    refreshKey() {
        return this.user?.refreshToken || "";
    }
    async attempt(action) {
        this.error.textContent = "";
        try {
            await action();
        }
        catch (error) {
            this.error.textContent = error instanceof Error ? error.message : String(error);
        }
    }
    async command(path, body) {
        const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (!response.ok)
            throw new Error((await response.json()).error);
        await this.refresh();
    }
    async refresh() {
        try {
            this.state = (await (await fetch("/api/state")).json());
        }
        catch (error) {
            this.error.textContent = "노트북 서버가 꺼졌습니다. npm run lan 을 다시 실행하세요.";
            return;
        }
        this.paint(this.state);
        this.startFromAddressIfRequested();
        if (/401|403|권한/.test(this.state.error) && Date.now() - this.tokenSentAt > LanTeacherPage.TOKEN_RETRY_MS)
            void this.renewToken();
    }
    paintButtons() {
        const running = !!this.state && !!this.state.klass;
        this.startButton.disabled = !this.user || running;
        this.klass.disabled = running;
        this.stopButton.disabled = !running;
        this.goButton.disabled = !running;
    }
    paint(state) {
        this.paintButtons();
        if (state.klass)
            this.klass.value = state.klass;
        if (state.error)
            this.error.textContent = state.error;
        this.element("ltNetwork").textContent =
            (state.addresses.map((item) => "노트북 와이파이: " + (item.wifi || "이름 확인 못함") + " · 주소 " + item.address + " (" + item.name + ")").join(" / ") || "와이파이 연결 없음") +
                " · TCP " + state.port + " · UDP " + state.udpPort + " · 지금 연결 " + state.connected + "대";
        this.paintShare(state.klass);
        this.students.paint(state.students);
        const summary = state.summary;
        this.element("ltSummary").textContent = summary.total
            ? "측정 " + summary.total + "대 · 성공 " + summary.ok + " · 실패 " + summary.failed + " · 평균 " + summary.avg + "ms · 95%(가장 나쁜 기기) " + summary.p95 + "ms · 최대 " + summary.max + "ms"
            : "";
        this.element("ltCompare").textContent = state.byLoad
            .map((item) => "전송 " + item.loadMs + "ms → " + item.total + "대(실패 " + item.failed + ") 평균 " + item.avg + " · 95% " + item.p95 + " · 최대 " + item.max + "ms")
            .join("\n");
        this.paintRows(state.rows);
        this.element("ltVisitors").textContent = state.visitors.length
            ? "노트북 페이지를 직접 연 기기: " + state.visitors.map((item) => item.address + (item.sameSubnet ? " (같은 망)" : " (다른 망)") + " " + item.time).join(", ")
            : "";
        this.element("ltFile").textContent = state.file ? "결과 파일: " + state.file : "";
    }
    paintShare(klass) {
        this.element("ltShare").hidden = !klass;
        this.element("ltCheckShare").hidden = !klass;
        this.element("ltCheckHint").hidden = !!klass;
        if (!klass)
            return;
        const listPath = klass === LanTeacherPage.CONTEST ? LanTeacherPage.CONTEST_PATH : LanTeacherPage.LIST_PATH;
        this.element("ltShareLabel").textContent = klass === LanTeacherPage.CONTEST ? "태블릿에서 열 주소(대회서버)" : "태블릿에서 열 주소(반 목록)";
        this.shownLink = this.paintQr("ltQr", "ltLink", LanTeacherPage.SITE + listPath + klass, this.shownLink);
        this.shownCheckLink = this.paintQr("ltCheckQr", "ltCheckLink", LanTeacherPage.SITE + LanTeacherPage.CHECK_PATH + klass, this.shownCheckLink);
    }
    paintQr(canvasId, textId, link, shown) {
        if (link === shown)
            return shown;
        this.element(textId).textContent = link;
        const qr = window.QR;
        qr.draw(this.element(canvasId), link, { size: 200, margin: 4 });
        return link;
    }
    paintRows(rows) {
        const body = this.element("ltRows");
        body.textContent = "";
        rows.forEach((row) => {
            const line = document.createElement("tr");
            if (!row.ok)
                line.className = "fail";
            const ms = (value) => (value ? value + "ms" : "-");
            const note = row.ok ? String(row.local) : String(row.cause) + (row.local ? " / " + row.local : "");
            [row.time, row.name, row.mode === "direct" ? "직접" : "Pages", row.ip ? row.ip + (row.band ? " (" + row.band + ")" : "") : "-", row.loadMs ? row.loadMs + "ms" : "-", ms(row.avg), ms(row.p95), ms(row.max), row.ok ? row.lost + "/" + row.sent : "-", ms(row.firebaseMs), ms(row.connectMs), note].forEach((value) => {
                const cell = document.createElement("td");
                cell.textContent = String(value);
                line.appendChild(cell);
            });
            body.appendChild(line);
        });
    }
    element(id) {
        const found = document.getElementById(id);
        if (!found)
            throw new Error(id);
        return found;
    }
}
LanTeacherPage.SITE = "https://cornsilktea.github.io/";
LanTeacherPage.CHECK_PATH = "tools/lan-check.html?c=";
LanTeacherPage.LIST_PATH = "index.html?c=";
LanTeacherPage.CONTEST = "contest";
LanTeacherPage.CONTEST_PATH = "contest.html?c=";
LanTeacherPage.REFRESH_MS = 1000;
LanTeacherPage.TOKEN_MS = 240000;
LanTeacherPage.TOKEN_RETRY_MS = 10000;
new LanTeacherPage().start();
