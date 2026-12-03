"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanServerLoad = void 0;
const node_perf_hooks_1 = require("node:perf_hooks");
class LanServerLoad {
    static RESOLUTION_MS = 10;
    static NS_PER_MS = 1e6;
    histogram = (0, node_perf_hooks_1.monitorEventLoopDelay)({ resolution: LanServerLoad.RESOLUTION_MS });
    lastCpu = process.cpuUsage();
    lastAt = process.hrtime.bigint();
    constructor() {
        this.histogram.enable();
    }
    take() {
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
    lateness(nanoseconds) {
        if (!(nanoseconds > 0) || nanoseconds > 1e15)
            return 0;
        return Math.max(0, nanoseconds / LanServerLoad.NS_PER_MS - LanServerLoad.RESOLUTION_MS);
    }
}
exports.LanServerLoad = LanServerLoad;
