import { DataChannel, PeerConnection } from "node-datachannel";
import { LanRoutes, LanStudentGuard } from "./access";
import { LanDataRelay, LanRelayMessage, LanRelaySession } from "./data-relay";
import { LanIdentity, LanTokenVerifier } from "./id-token";
import { LanRoster } from "./roster";
import { LanServerLoad } from "./server-load";
import { LanActivitySource } from "./student-activity";

export interface LanHubServices {
  udpPort: number;
  relay: LanDataRelay;
  roster: LanRoster;
  verifier: LanTokenVerifier;
  routes: LanRoutes;
  load: LanServerLoad;
}

interface LanPeerMessage {
  t?: string;
  at?: number;
  name?: unknown;
  token?: unknown;
  place?: unknown;
  hidden?: unknown;
  page?: unknown;
}

class LanClientPeer {
  private channel: DataChannel | null = null;
  private connection: PeerConnection;
  name = "";
  group = -1;
  data: LanRelaySession | null = null;
  identity: LanIdentity | null = null;
  signedUid = "";
  lastHeard = Date.now();
  onOpen: () => void = () => undefined;
  onMessage: (text: string) => void = () => undefined;
  onClose: () => void = () => undefined;

  constructor(readonly key: string, udpPort: number) {
    this.connection = new PeerConnection(key, { iceServers: [], enableIceUdpMux: true, portRangeBegin: udpPort, portRangeEnd: udpPort });
  }

  answer(offer: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("answer timeout")), 6000);
      this.connection.onGatheringStateChange((state) => {
        if (state !== "complete") return;
        clearTimeout(timer);
        const local = this.connection.localDescription();
        if (local) resolve(local.sdp);
        else reject(new Error("no local description"));
      });
      this.connection.onStateChange((state) => {
        if (state === "failed" || state === "closed") this.onClose();
      });
      this.connection.onDataChannel((channel) => {
        this.channel = channel;
        channel.onMessage((data) => this.onMessage(String(data)));
        channel.onClosed(() => this.onClose());
        this.onOpen();
      });
      this.connection.setRemoteDescription(offer, "offer");
    });
  }

  remoteAddress(): string {
    return this.connection.getSelectedCandidatePair()?.remote.address || "";
  }

  isOpen(): boolean {
    return !!this.channel && this.channel.isOpen();
  }

  send(text: string): void {
    if (this.channel && this.channel.isOpen()) this.channel.sendMessage(text);
  }

  sendMessage(message: object): void {
    this.send(JSON.stringify(message));
  }

  close(): void {
    this.onClose = () => undefined;
    this.data?.close();
    this.data = null;
    if (this.channel) this.channel.close();
    this.connection.close();
  }
}

export class LanPeerHub {
  private static readonly GROUP_SIZE = 6;
  private static readonly MAX_PEERS = 90;
  private static readonly MAX_PROBE_MESSAGE = 5000;
  private static readonly MAX_DATA_MESSAGE = 200000;
  private static readonly SILENCE_MS = 20000;
  private static readonly PING_MS = 2000;

  private readonly peers = new Map<string, LanClientPeer>();

  constructor(private readonly services: LanHubServices) {
    setInterval(() => this.beat(), LanPeerHub.PING_MS).unref();
  }

  async accept(key: string, offer: string, signedUid: string): Promise<string> {
    this.drop(key);
    if (this.peers.size >= LanPeerHub.MAX_PEERS) throw new Error("too many peers");
    const peer = new LanClientPeer(key, this.services.udpPort);
    this.peers.set(key, peer);
    peer.signedUid = signedUid;
    peer.onOpen = () => {
      peer.group = this.freeGroup();
      peer.lastHeard = Date.now();
    };
    peer.onMessage = (text) => this.services.load.timed(() => this.handle(peer, text));
    peer.onClose = () => this.drop(key);
    try {
      return await peer.answer(offer);
    } catch (error) {
      this.drop(key);
      throw error;
    }
  }

  addressOf(uid: string): string {
    const found = Array.from(this.peers.values()).find((peer) => peer.signedUid === uid && peer.isOpen());
    return found?.remoteAddress() || "";
  }

  openCount(): number {
    return this.openPeers().length;
  }

  activitySources(): LanActivitySource[] {
    return Array.from(this.peers.values())
      .filter((peer) => !!peer.identity)
      .map((peer) => ({ connection: peer.key, ...this.services.roster.whereabouts(peer.key), paths: peer.data?.watching() || [] }));
  }

  startMeasuring(loadMs: number): number {
    const open = this.openPeers();
    open.forEach((peer) => peer.sendMessage({ t: "go", loadMs }));
    return open.length;
  }

  closeAll(): void {
    Array.from(this.peers.keys()).forEach((key) => this.drop(key));
  }

  private handle(peer: LanClientPeer, text: string): void {
    if (text.length > LanPeerHub.MAX_DATA_MESSAGE) return;
    peer.lastHeard = Date.now();
    let message: LanPeerMessage;
    try {
      message = JSON.parse(text);
    } catch {
      return;
    }
    if (message.t === "db") {
      this.data(peer, message as LanRelayMessage);
      return;
    }
    if (text.length > LanPeerHub.MAX_PROBE_MESSAGE) return;
    if (message.t === "k") peer.sendMessage({ t: "k" });
    else if (message.t === "p") peer.sendMessage({ t: "q", at: message.at });
    else if (message.t === "l") this.openPeers().filter((other) => other !== peer && other.group === peer.group).forEach((other) => other.send(text));
    else if (message.t === "hi") peer.name = String(message.name).slice(0, 40);
    else if (message.t === "auth") void this.authenticate(peer, String(message.token));
    else if (message.t === "pong" && peer.identity) this.services.roster.pong(peer.key, Date.now() - Number(message.at), Number(message.at));
    else if (message.t === "where" && peer.identity) this.services.roster.where(peer.key, String(message.place || ""), message.hidden === true, String(message.page || ""));
  }

  private async authenticate(peer: LanClientPeer, token: string): Promise<void> {
    try {
      if (!peer.signedUid) throw new Error("직접 확인 연결은 로그인할 수 없음");
      const identity = await this.services.verifier.verify(token);
      if (identity.uid !== peer.signedUid) throw new Error("접속 신청과 다른 계정");
      if (this.peers.get(peer.key) !== peer) return;
      if (!peer.identity) this.services.roster.join(peer.key, identity.uid, identity.name, peer.remoteAddress());
      peer.identity = identity;
      peer.sendMessage({ t: "auth", ok: true, name: identity.name });
      this.ping(peer);
    } catch (error) {
      peer.sendMessage({ t: "auth", ok: false, reason: error instanceof Error ? error.message : String(error) });
    }
  }

  private data(peer: LanClientPeer, message: LanRelayMessage): void {
    if (!peer.identity) return;
    if (!peer.data) {
      const guard = new LanStudentGuard(this.services.routes, peer.identity.teacher);
      peer.data = this.services.relay.join((reply) => peer.sendMessage(reply), guard);
    }
    peer.data.receive(message);
  }

  private ping(peer: LanClientPeer): void {
    if (peer.identity) peer.sendMessage({ t: "ping", at: Date.now(), ms: this.services.roster.ping(peer.key) });
  }

  private beat(): void {
    const limit = Date.now() - LanPeerHub.SILENCE_MS;
    this.peers.forEach((peer, key) => {
      if (!peer.identity) return;
      if (peer.lastHeard < limit) this.drop(key);
      else this.ping(peer);
    });
  }

  private freeGroup(): number {
    const sizes = new Map<number, number>();
    this.openPeers().forEach((peer) => sizes.set(peer.group, (sizes.get(peer.group) || 0) + 1));
    let group = 0;
    while ((sizes.get(group) || 0) >= LanPeerHub.GROUP_SIZE) group++;
    return group;
  }

  private openPeers(): LanClientPeer[] {
    return Array.from(this.peers.values()).filter((peer) => peer.isOpen());
  }

  private drop(key: string): void {
    const peer = this.peers.get(key);
    if (!peer) return;
    this.peers.delete(key);
    if (peer.identity) this.services.roster.leave(key);
    peer.close();
  }
}
