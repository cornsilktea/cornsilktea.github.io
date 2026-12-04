import { PerformanceObserver, constants, monitorEventLoopDelay } from "node:perf_hooks";

export interface LanLoadSample {
  lagP99Ms: number;
  lagMaxMs: number;
  cpuPercent: number;
  handleP99Ms: number;
  handleMaxMs: number;
  gcMaxMs: number;
}

export class LanServerLoad {
  private static readonly RESOLUTION_MS = 10;
  private static readonly NS_PER_MS = 1e6;
  private static readonly MAX_HANDLE_SAMPLES = 20000;

  private readonly histogram = monitorEventLoopDelay({ resolution: LanServerLoad.RESOLUTION_MS });
  private lastCpu = process.cpuUsage();
  private lastAt = process.hrtime.bigint();
  private handleMs: number[] = [];
  private gcMaxMs = 0;

  constructor() {
    this.histogram.enable();
    this.watchGarbageCollection();
  }

  timed(work: () => void): void {
    const started = process.hrtime.bigint();
    try {
      work();
    } finally {
      if (this.handleMs.length < LanServerLoad.MAX_HANDLE_SAMPLES) this.handleMs.push(Number(process.hrtime.bigint() - started) / LanServerLoad.NS_PER_MS);
    }
  }

  take(): LanLoadSample {
    const now = process.hrtime.bigint();
    const elapsedMicros = Number(now - this.lastAt) / 1000;
    const cpu = process.cpuUsage(this.lastCpu);
    const handled = [...this.handleMs].sort((a, b) => a - b);
    const sample = {
      lagP99Ms: this.lateness(this.histogram.percentile(99)),
      lagMaxMs: this.lateness(this.histogram.max),
      cpuPercent: elapsedMicros > 0 ? ((cpu.user + cpu.system) / elapsedMicros) * 100 : 0,
      handleP99Ms: handled.length ? handled[Math.min(handled.length - 1, Math.floor(handled.length * 0.99))] : 0,
      handleMaxMs: handled.length ? handled[handled.length - 1] : 0,
      gcMaxMs: this.gcMaxMs
    };
    this.histogram.reset();
    this.handleMs = [];
    this.gcMaxMs = 0;
    this.lastCpu = process.cpuUsage();
    this.lastAt = now;
    return sample;
  }

  private watchGarbageCollection(): void {
    try {
      new PerformanceObserver((list) => {
        list.getEntries().forEach((entry) => {
          if (entry.entryType === "gc" && entry.duration > this.gcMaxMs) this.gcMaxMs = entry.duration;
        });
      }).observe({ entryTypes: ["gc"] });
    } catch {
      this.gcMaxMs = 0;
    }
  }

  private lateness(nanoseconds: number): number {
    if (!(nanoseconds > 0) || nanoseconds > 1e15) return 0;
    return Math.max(0, nanoseconds / LanServerLoad.NS_PER_MS - LanServerLoad.RESOLUTION_MS);
  }
}
