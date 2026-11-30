import { LanNetworkInfo } from "./network-info";

export class LanObserver {
  constructor(private readonly network: LanNetworkInfo) {}

  describe(ip: string): Record<string, string> {
    const band = !ip.includes(".") || ip.endsWith(".local") ? "" : this.network.sameSubnet(ip) ? "같은 대역" : "다른 대역";
    return { ip, band, wifi: this.network.wifiText() };
  }
}
