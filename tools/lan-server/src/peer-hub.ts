import { DataChannel, PeerConnection } from "node-datachannel";
import { LanDataRelay, LanRelayMessage, LanRelaySession } from "./data-relay";

class LanClientPeer {
  private channel: DataChannel | null = null;
  private connection: PeerConnection;
  name = "";
  group = -1;
  data: LanRelaySession | null = null;
  lastHeard = Date.now();
  mayUseData = false;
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
  private static readonly MAX_PROBE_MESSAGE = 2000;
  private static readonly MAX_DATA_MESSAGE = 200000;
  private static readonly SILENCE_MS = 20000;
  private static readonly SWEEP_MS = 2000;

  private readonly peers = new Map<string, LanClientPeer>();

  constructor(private readonly udpPort: number, private readonly relay: LanDataRelay) {
    setInterval(() => this.dropSilent(), LanPeerHub.SWEEP_MS).unref();
  }

  async accept(key: string, offer: string, withData: boolean): Promise<string> {
    this.drop(key);
    if (this.peers.size >= LanPeerHub.MAX_PEERS) throw new Error("too many peers");
    const peer = new LanClientPeer(key, this.udpPort);
    this.peers.set(key, peer);
    peer.onOpen = () => {
      peer.group = this.freeGroup();
      peer.lastHeard = Date.now();
      peer.mayUseData = withData;
    };
    peer.onMessage = (text) => this.handle(peer, text);
    peer.onClose = () => this.drop(key);
    try {
      return await peer.answer(offer);
    } catch (error) {
      this.drop(key);
      throw error;
    }
  }

  addressOf(key: string): string {
    return this.peers.get(key)?.remoteAddress() || "";
  }

  openCount(): number {
    return this.openPeers().length;
  }

  startMeasuring(loadMs: number): number {
    const open = this.openPeers();
    open.forEach((peer) => peer.send(JSON.stringify({ t: "go", loadMs })));
    return open.length;
  }

  closeAll(): void {
    Array.from(this.peers.keys()).forEach((key) => this.drop(key));
  }

  private handle(peer: LanClientPeer, text: string): void {
    if (text.length > LanPeerHub.MAX_DATA_MESSAGE) return;
    peer.lastHeard = Date.now();
    let message: { t?: string; at?: number; name?: unknown };
    try {
      message = JSON.parse(text);
    } catch {
      return;
    }
    if (message.t === "db") {
      if (peer.mayUseData && !peer.data) peer.data = this.relay.join((reply) => peer.send(JSON.stringify(reply)));
      peer.data?.receive(message as LanRelayMessage);
      return;
    }
    if (text.length > LanPeerHub.MAX_PROBE_MESSAGE) return;
    if (message.t === "p") peer.send(JSON.stringify({ t: "q", at: message.at }));
    else if (message.t === "l") this.openPeers().filter((other) => other !== peer && other.group === peer.group).forEach((other) => other.send(text));
    else if (message.t === "hi") peer.name = String(message.name).slice(0, 40);
  }

  private dropSilent(): void {
    const limit = Date.now() - LanPeerHub.SILENCE_MS;
    this.peers.forEach((peer, key) => {
      if (peer.data && peer.lastHeard < limit) this.drop(key);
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
    peer.close();
  }
}
