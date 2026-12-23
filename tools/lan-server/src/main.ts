import { LanRoutes } from "./access";
import { LanClock } from "./clock";
import { LanConfig } from "./config";
import { LanDataRelay } from "./data-relay";
import { LanDesktop } from "./desktop";
import { LanFirebaseRoom } from "./firebase-room";
import { LanHttpServer } from "./http-server";
import { LanSchoolPolicy, LanTokenVerifier } from "./id-token";
import { LanNetworkInfo } from "./network-info";
import { LanPeerHub } from "./peer-hub";
import { LanProcessPriority } from "./process-priority";
import { LanPingLog } from "./ping-log";
import { LanResultBook } from "./result-book";
import { LanRoster } from "./roster";
import { LanServerLoad } from "./server-load";
import { LanJsonValue, LanSharedTree } from "./shared-tree";
import { LanActivityReader, LanActivityWorld } from "./student-activity";
import { LanTeacherCredential } from "./teacher-credential";
import { LanWifiStartupCheck } from "./wifi-tuning";

class LanRelayWorld implements LanActivityWorld {
  constructor(private readonly relay: LanDataRelay, private readonly clock: LanClock) {}

  get serverOffset(): number {
    return this.clock.ahead();
  }

  read(path: string): LanJsonValue {
    return this.relay.tree.get(path);
  }
}

class LanServerApp {
  private static readonly NAME_REFRESH_MS = 15000;
  private static readonly ACTIVITY_MS = 1000;

  private readonly config = new LanConfig();
  private readonly desktop = LanDesktop.current();
  private readonly network = new LanNetworkInfo(() => this.desktop.networkNames());
  private readonly clock = new LanClock();
  private readonly shared = new LanSharedTree(this.config.root);
  private readonly relay = new LanDataRelay(this.shared, this.clock);
  private readonly roster = new LanRoster();
  private readonly load = new LanServerLoad();
  private readonly routes = new LanRoutes(this.config.root, this.shared);
  private readonly hub = new LanPeerHub({
    udpPort: this.config.udpPort,
    relay: this.relay,
    roster: this.roster,
    verifier: new LanTokenVerifier(new LanSchoolPolicy(this.config.root), this.clock),
    routes: this.routes,
    load: this.load
  });
  private readonly activities = new LanActivityReader(new LanRelayWorld(this.relay, this.clock), this.routes.catalog);
  private readonly book = new LanResultBook(this.config.resultDirectory);
  private readonly room = new LanFirebaseRoom(
    this.config.dbUrl,
    this.hub,
    this.book,
    this.network,
    this.config.httpPort,
    this.clock,
    new LanTeacherCredential(this.config.renewUrl, this.clock)
  );
  private readonly http = new LanHttpServer({ config: this.config, network: this.network, hub: this.hub, book: this.book, room: this.room, relay: this.relay, roster: this.roster });
  private stopping = false;

  async start(): Promise<void> {
    await this.http.listen();
    await this.network.refreshNames();
    setInterval(() => void this.network.refreshNames(), LanServerApp.NAME_REFRESH_MS);
    setInterval(() => this.roster.follow(this.activities.readAll(this.hub.activitySources())), LanServerApp.ACTIVITY_MS);
    const pingLog = new LanPingLog(this.config.resultDirectory, this.roster, this.load);
    setInterval(() => pingLog.write(this.room.activeClass()), LanPingLog.EVERY_MS);
    const url = "http://localhost:" + this.config.httpPort + "/";
    console.log("교실 서버 화면이 열렸습니다: " + url);
    console.log("노트북 주소: " + (this.network.addresses().map((item) => item.address + " (" + (item.wifi || item.name) + ")").join(", ") || "와이파이에 연결해 주세요"));
    console.log("방화벽 창이 뜨면 공용·개인 네트워크 모두 허용하세요. 끝낼 때는 Ctrl+C.");
    console.log(new LanProcessPriority().raise() ? "서버 프로그램 우선순위: 높음" : "서버 프로그램 우선순위를 올리지 못했습니다(그대로 동작합니다).");
    void LanWifiStartupCheck.report();
    if (this.desktop.keepAwake()) console.log("실행 중에는 노트북이 잠자기에 들지 않습니다(덮개는 닫지 마세요).");
    if (this.config.openBrowser) {
      this.desktop.openUrl(this.config.autoClass ? url + "?c=" + encodeURIComponent(this.config.autoClass) + "&auto=1" : url);
      if (this.config.autoClass) this.desktop.openUrl(this.config.adminUrl);
    }
    ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"].forEach((signal) => process.on(signal, () => void this.stop()));
  }

  private async stop(): Promise<void> {
    if (this.stopping) return;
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

new LanServerApp().start().catch((error: NodeJS.ErrnoException) => {
  console.log(error.code === "EADDRINUSE" ? "이미 켜져 있습니다(포트 사용 중). 먼저 켠 창을 닫아 주세요." : String(error.message || error));
  process.exit(1);
});
