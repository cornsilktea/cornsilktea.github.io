import { networkInterfaces } from "node:os";

export interface LanAddress {
  name: string;
  address: string;
  netmask: string;
  wifi: string;
}

export class LanNetworkInfo {
  private static readonly VIRTUAL = /vethernet|virtualbox|vmware|loopback|docker|wsl|tailscale|zerotier|vpn/i;

  private names: Record<string, string> = {};

  constructor(private readonly readNames: () => Promise<Record<string, string>>) {}

  async refreshNames(): Promise<void> {
    this.names = await this.readNames();
  }

  wifiText(): string {
    return this.addresses().map((item) => item.wifi).filter((name) => name).join(", ");
  }

  addresses(): LanAddress[] {
    const found: LanAddress[] = [];
    Object.entries(networkInterfaces()).forEach(([name, list]) => {
      (list || []).forEach((item) => {
        if (item.family !== "IPv4" || item.internal || item.address.startsWith("169.254.")) return;
        if (!LanNetworkInfo.VIRTUAL.test(name)) found.push({ name, address: item.address, netmask: item.netmask, wifi: this.names[name] || "" });
      });
    });
    return found;
  }

  sameSubnet(client: string): boolean {
    const target = LanNetworkInfo.toNumber(client);
    return this.addresses().some((own) => {
      const mask = LanNetworkInfo.toNumber(own.netmask);
      return (LanNetworkInfo.toNumber(own.address) & mask) === (target & mask);
    });
  }

  private static toNumber(address: string): number {
    return address.split(".").reduce((total, part) => (total << 8) | Number(part), 0);
  }
}
