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
        if (this.channel)
            this.channel.close();
        this.connection.close();
    }
}
class LanPeerHub {
    udpPort;
    static GROUP_SIZE = 6;
    static MAX_PEERS = 90;
    static MAX_MESSAGE = 2000;
    peers = new Map();
    constructor(udpPort) {
        this.udpPort = udpPort;
    }
    async accept(key, offer) {
        this.drop(key);
        if (this.peers.size >= LanPeerHub.MAX_PEERS)
            throw new Error("too many peers");
        const peer = new LanClientPeer(key, this.udpPort);
        this.peers.set(key, peer);
        peer.onOpen = () => (peer.group = this.freeGroup());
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
        if (text.length > LanPeerHub.MAX_MESSAGE)
            return;
        let message;
        try {
            message = JSON.parse(text);
        }
        catch {
            return;
        }
        if (message.t === "p")
            peer.send(JSON.stringify({ t: "q", at: message.at }));
        else if (message.t === "l")
            this.openPeers().filter((other) => other !== peer && other.group === peer.group).forEach((other) => other.send(text));
        else if (message.t === "hi")
            peer.name = String(message.name).slice(0, 40);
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
