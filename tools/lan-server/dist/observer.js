"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanObserver = void 0;
class LanObserver {
    network;
    constructor(network) {
        this.network = network;
    }
    describe(ip) {
        const band = !ip.includes(".") || ip.endsWith(".local") ? "" : this.network.sameSubnet(ip) ? "같은 대역" : "다른 대역";
        return { ip, band, wifi: this.network.wifiText() };
    }
}
exports.LanObserver = LanObserver;
