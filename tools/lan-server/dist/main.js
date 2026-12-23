"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const access_1 = require("./access");
const clock_1 = require("./clock");
const config_1 = require("./config");
const data_relay_1 = require("./data-relay");
const desktop_1 = require("./desktop");
const firebase_room_1 = require("./firebase-room");
const http_server_1 = require("./http-server");
const id_token_1 = require("./id-token");
const network_info_1 = require("./network-info");
const peer_hub_1 = require("./peer-hub");
const process_priority_1 = require("./process-priority");
const ping_log_1 = require("./ping-log");
const result_book_1 = require("./result-book");
const roster_1 = require("./roster");
const server_load_1 = require("./server-load");
const shared_tree_1 = require("./shared-tree");
const student_activity_1 = require("./student-activity");
const teacher_credential_1 = require("./teacher-credential");
const wifi_tuning_1 = require("./wifi-tuning");
class LanRelayWorld {
    relay;
    clock;
    constructor(relay, clock) {
        this.relay = relay;
        this.clock = clock;
    }
    get serverOffset() {
        return this.clock.ahead();
    }
    read(path) {
        return this.relay.tree.get(path);
    }
}
class LanServerApp {
    static NAME_REFRESH_MS = 15000;
    static ACTIVITY_MS = 1000;
    config = new config_1.LanConfig();
    desktop = desktop_1.LanDesktop.current();
    network = new network_info_1.LanNetworkInfo(() => this.desktop.networkNames());
    clock = new clock_1.LanClock();
    shared = new shared_tree_1.LanSharedTree(this.config.root);
    relay = new data_relay_1.LanDataRelay(this.shared, this.clock);
    roster = new roster_1.LanRoster();
    load = new server_load_1.LanServerLoad();
    routes = new access_1.LanRoutes(this.config.root, this.shared);
    hub = new peer_hub_1.LanPeerHub({
        udpPort: this.config.udpPort,
        relay: this.relay,
        roster: this.roster,
        verifier: new id_token_1.LanTokenVerifier(new id_token_1.LanSchoolPolicy(this.config.root), this.clock),
        routes: this.routes,
        load: this.load
    });
    activities = new student_activity_1.LanActivityReader(new LanRelayWorld(this.relay, this.clock), this.routes.catalog);
    book = new result_book_1.LanResultBook(this.config.resultDirectory);
    room = new firebase_room_1.LanFirebaseRoom(this.config.dbUrl, this.hub, this.book, this.network, this.config.httpPort, this.clock, new teacher_credential_1.LanTeacherCredential(this.config.renewUrl, this.clock));
    http = new http_server_1.LanHttpServer({ config: this.config, network: this.network, hub: this.hub, book: this.book, room: this.room, relay: this.relay, roster: this.roster });
    stopping = false;
    async start() {
        await this.http.listen();
        await this.network.refreshNames();
        setInterval(() => void this.network.refreshNames(), LanServerApp.NAME_REFRESH_MS);
        setInterval(() => this.roster.follow(this.activities.readAll(this.hub.activitySources())), LanServerApp.ACTIVITY_MS);
        const pingLog = new ping_log_1.LanPingLog(this.config.resultDirectory, this.roster, this.load);
        setInterval(() => pingLog.write(this.room.activeClass()), ping_log_1.LanPingLog.EVERY_MS);
        const url = "http://localhost:" + this.config.httpPort + "/";
        console.log("교실 서버 화면이 열렸습니다: " + url);
        console.log("노트북 주소: " + (this.network.addresses().map((item) => item.address + " (" + (item.wifi || item.name) + ")").join(", ") || "와이파이에 연결해 주세요"));
        console.log("방화벽 창이 뜨면 공용·개인 네트워크 모두 허용하세요. 끝낼 때는 Ctrl+C.");
        console.log(new process_priority_1.LanProcessPriority().raise() ? "서버 프로그램 우선순위: 높음" : "서버 프로그램 우선순위를 올리지 못했습니다(그대로 동작합니다).");
        void wifi_tuning_1.LanWifiStartupCheck.report();
        if (this.desktop.keepAwake())
            console.log("실행 중에는 노트북이 잠자기에 들지 않습니다(덮개는 닫지 마세요).");
        if (this.config.openBrowser) {
            this.desktop.openUrl(this.config.autoClass ? url + "?c=" + encodeURIComponent(this.config.autoClass) + "&auto=1" : url);
            if (this.config.autoClass)
                this.desktop.openUrl(this.config.adminUrl);
        }
        ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"].forEach((signal) => process.on(signal, () => void this.stop()));
    }
    async stop() {
        if (this.stopping)
            return;
        this.stopping = true;
        console.log("끄는 중…");
        await this.room.stop();
        this.hub.closeAll();
        this.relay.reset();
        this.roster.clear();
        this.http.close();
        this.desktop.release();
        process.exit(0);
    }
}
new LanServerApp().start().catch((error) => {
    console.log(error.code === "EADDRINUSE" ? "이미 켜져 있습니다(포트 사용 중). 먼저 켠 창을 닫아 주세요." : String(error.message || error));
    process.exit(1);
});
