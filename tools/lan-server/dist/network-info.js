"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanNetworkInfo = void 0;
const node_os_1 = require("node:os");
class LanNetworkInfo {
    readNames;
    static VIRTUAL = /vethernet|virtualbox|vmware|loopback|docker|wsl|tailscale|zerotier|vpn/i;
    names = {};
    constructor(readNames) {
        this.readNames = readNames;
    }
    async refreshNames() {
        this.names = await this.readNames();
    }
    wifiText() {
        return this.addresses().map((item) => item.wifi).filter((name) => name).join(", ");
    }
    addresses() {
        const found = [];
        Object.entries((0, node_os_1.networkInterfaces)()).forEach(([name, list]) => {
            (list || []).forEach((item) => {
                if (item.family !== "IPv4" || item.internal || item.address.startsWith("169.254."))
                    return;
                if (!LanNetworkInfo.VIRTUAL.test(name))
                    found.push({ name, address: item.address, netmask: item.netmask, wifi: this.names[name] || "" });
            });
        });
        return found;
    }
    sameSubnet(client) {
        const target = LanNetworkInfo.toNumber(client);
        return this.addresses().some((own) => {
            const mask = LanNetworkInfo.toNumber(own.netmask);
            return (LanNetworkInfo.toNumber(own.address) & mask) === (target & mask);
        });
    }
    static toNumber(address) {
        return address.split(".").reduce((total, part) => (total << 8) | Number(part), 0);
    }
}
exports.LanNetworkInfo = LanNetworkInfo;
