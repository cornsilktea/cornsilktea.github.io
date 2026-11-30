import { LanClock } from "./clock";
import { LanConfig } from "./config";
import { LanDataRelay } from "./data-relay";
import { LanDesktop } from "./desktop";
import { LanFirebaseRoom } from "./firebase-room";
import { LanHttpServer } from "./http-server";
import { LanNetworkInfo } from "./network-info";
import { LanPeerHub } from "./peer-hub";
import { LanResultBook } from "./result-book";
import { LanSharedTree } from "./shared-tree";

class LanServerApp {
  private static readonly NAME_REFRESH_MS = 15000;

  private readonly config = new LanConfig();
  private readonly desktop = LanDesktop.current();
  private readonly network = new LanNetworkInfo(() => this.desktop.networkNames());
  private readonly clock = new LanClock();
  private readonly relay = new LanDataRelay(new LanSharedTree(this.config.root), this.clock);
  private readonly hub = new LanPeerHub(this.config.udpPort, this.relay);
  private readonly book = new LanResultBook(this.config.resultDirectory);
  private readonly room = new LanFirebaseRoom(
    this.config.dbUrl,
    this.hub,
    this.book,
    this.network,
    this.config.httpPort,
    this.clock
  );
  private readonly http = new LanHttpServer({ config: this.config, network: this.network, hub: this.hub, book: this.book, room: this.room, relay: this.relay });
  private stopping = false;

  async start(): Promise<void> {
    await this.http.listen();
    await this.network.refreshNames();
    setInterval(() => void this.network.refreshNames(), LanServerApp.NAME_REFRESH_MS);
    const url = "http://localhost:" + this.config.httpPort + "/";
    console.log("교실 확인 도구가 켜졌습니다: " + url);
    console.log("노트북 주소: " + (this.network.addresses().map((item) => item.address + " (" + (item.wifi || item.name) + ")").join(", ") || "와이파이에 연결해 주세요"));
    console.log("방화벽 창이 뜨면 공용·개인 네트워크 모두 허용하세요. 끝낼 때는 Ctrl+C.");
    if (this.desktop.keepAwake()) console.log("실행 중에는 노트북이 잠자기에 들지 않습니다(덮개는 닫지 마세요).");
    if (this.config.openBrowser) this.desktop.openUrl(url);
    ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"].forEach((signal) => process.on(signal, () => void this.stop()));
  }

  private async stop(): Promise<void> {
    if (this.stopping) return;
    this.stopping = true;
    console.log("끄는 중…");
    await this.room.stop();
    this.hub.closeAll();
    this.relay.reset();
    this.http.close();
    this.desktop.release();
    process.exit(0);
  }
}

new LanServerApp().start().catch((error: NodeJS.ErrnoException) => {
  console.log(error.code === "EADDRINUSE" ? "이미 켜져 있습니다(포트 사용 중). 먼저 켠 창을 닫아 주세요." : String(error.message || error));
  process.exit(1);
});
