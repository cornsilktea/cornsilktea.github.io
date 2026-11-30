"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanPeerHub = void 0;
const node_datachannel_1 = require("node-datachannel");
class LanClientPeer {
    key;
    channel = null;
    connection;
    name = "";
    group = -1;
    data = null;
    lastHeard = Date.now();
    mayUseData = false;
    onOpen = () => undefined;
    onMessage = () => undefined;
    onClose = () => undefined;
    constructor(key, udpPort) {
        this.key = key;
        this.connection = new node_datachannel_1.PeerConnection(key, { iceServers: [], enableIceUdpMux: true, portRangeBegin: udpPort, portRangeEnd: udpPort });
    }
    answer(offer) {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error("answer timeout")), 6000);
            this.connection.onGatheringStateChange((state) => {
                if (state !== "complete")
                    return;
                clearTimeout(timer);
                const local = this.connection.localDescription();
                if (local)
                    resolve(local.sdp);
                else
                    reject(new Error("no local description"));
            });
            this.connection.onStateChange((state) => {
                if (state === "failed" || state === "closed")
                    this.onClose();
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
    remoteAddress() {
        return this.connection.getSelectedCandidatePair()?.remote.address || "";
    }
    isOpen() {
        return !!this.channel && this.channel.isOpen();
    }
    send(text) {
        if (this.channel && this.channel.isOpen())
            this.channel.sendMessage(text);
    }
    close() {
        this.onClose = () => undefined;
        this.data?.close();
        this.data = null;
        if (this.channel)
            this.channel.close();
        this.connection.close();
    }
}
class LanPeerHub {
    udpPort;
    relay;
    static GROUP_SIZE = 6;
    static MAX_PEERS = 90;
    static MAX_PROBE_MESSAGE = 2000;
    static MAX_DATA_MESSAGE = 200000;
    static SILENCE_MS = 20000;
    static SWEEP_MS = 2000;
    peers = new Map();
    constructor(udpPort, relay) {
        this.udpPort = udpPort;
        this.relay = relay;
        setInterval(() => this.dropSilent(), LanPeerHub.SWEEP_MS).unref();
    }
    async accept(key, offer, withData) {
        this.drop(key);
        if (this.peers.size >= LanPeerHub.MAX_PEERS)
            throw new Error("too many peers");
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
        }
        catch (error) {
            this.drop(key);
            throw error;
        }
    }
    addressOf(key) {
        return this.peers.get(key)?.remoteAddress() || "";
    }
    openCount() {
        return this.openPeers().length;
    }
    startMeasuring(loadMs) {
        const open = this.openPeers();
        open.forEach((peer) => peer.send(JSON.stringify({ t: "go", loadMs })));
        return open.length;
    }
    closeAll() {
        Array.from(this.peers.keys()).forEach((key) => this.drop(key));
    }
    handle(peer, text) {
        if (text.length > LanPeerHub.MAX_DATA_MESSAGE)
            return;
        peer.lastHeard = Date.now();
        let message;
        try {
            message = JSON.parse(text);
        }
        catch {
            return;
        }
        if (message.t === "db") {
            if (peer.mayUseData && !peer.data)
                peer.data = this.relay.join((reply) => peer.send(JSON.stringify(reply)));
            peer.data?.receive(message);
            return;
        }
        if (text.length > LanPeerHub.MAX_PROBE_MESSAGE)
            return;
        if (message.t === "p")
            peer.send(JSON.stringify({ t: "q", at: message.at }));
        else if (message.t === "l")
            this.openPeers().filter((other) => other !== peer && other.group === peer.group).forEach((other) => other.send(text));
        else if (message.t === "hi")
            peer.name = String(message.name).slice(0, 40);
    }
    dropSilent() {
        const limit = Date.now() - LanPeerHub.SILENCE_MS;
        this.peers.forEach((peer, key) => {
            if (peer.data && peer.lastHeard < limit)
                this.drop(key);
        });
    }
    freeGroup() {
        const sizes = new Map();
        this.openPeers().forEach((peer) => sizes.set(peer.group, (sizes.get(peer.group) || 0) + 1));
        let group = 0;
        while ((sizes.get(group) || 0) >= LanPeerHub.GROUP_SIZE)
            group++;
        return group;
    }
    openPeers() {
        return Array.from(this.peers.values()).filter((peer) => peer.isOpen());
    }
    drop(key) {
        const peer = this.peers.get(key);
        if (!peer)
            return;
        this.peers.delete(key);
        peer.close();
    }
}
exports.LanPeerHub = LanPeerHub;
