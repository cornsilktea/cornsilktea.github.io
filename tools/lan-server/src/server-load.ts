import { monitorEventLoopDelay } from "node:perf_hooks";

export interface LanLoadSample {
  lagP99Ms: number;
  lagMaxMs: number;
  cpuPercent: number;
}

export class LanServerLoad {
  private static readonly RESOLUTION_MS = 10;
  private static readonly NS_PER_MS = 1e6;

  private readonly histogram = monitorEventLoopDelay({ resolution: LanServerLoad.RESOLUTION_MS });
  private lastCpu = process.cpuUsage();
  private lastAt = process.hrtime.bigint();

  constructor() {
    this.histogram.enable();
  }

  take(): LanLoadSample {
    const now = process.hrtime.bigint();
    const elapsedMicros = Number(now - this.lastAt) / 1000;
    const cpu = process.cpuUsage(this.lastCpu);
    const sample = {
      lagP99Ms: this.lateness(this.histogram.percentile(99)),
      lagMaxMs: this.lateness(this.histogram.max),
      cpuPercent: elapsedMicros > 0 ? ((cpu.user + cpu.system) / elapsedMicros) * 100 : 0
    };
    this.histogram.reset();
    this.lastCpu = process.cpuUsage();
    this.lastAt = now;
    return sample;
  }

  private lateness(nanoseconds: number): number {
    if (!(nanoseconds > 0) || nanoseconds > 1e15) return 0;
    return Math.max(0, nanoseconds / LanServerLoad.NS_PER_MS - LanServerLoad.RESOLUTION_MS);
  }
}
