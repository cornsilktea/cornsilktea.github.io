"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanServerLoad = void 0;
const node_perf_hooks_1 = require("node:perf_hooks");
class LanServerLoad {
    static RESOLUTION_MS = 10;
    static NS_PER_MS = 1e6;
    static MAX_HANDLE_SAMPLES = 20000;
    histogram = (0, node_perf_hooks_1.monitorEventLoopDelay)({ resolution: LanServerLoad.RESOLUTION_MS });
    lastCpu = process.cpuUsage();
    lastAt = process.hrtime.bigint();
    handleMs = [];
    gcMaxMs = 0;
    constructor() {
        this.histogram.enable();
        this.watchGarbageCollection();
    }
    timed(work) {
        const started = process.hrtime.bigint();
        try {
            work();
        }
        finally {
            if (this.handleMs.length < LanServerLoad.MAX_HANDLE_SAMPLES)
                this.handleMs.push(Number(process.hrtime.bigint() - started) / LanServerLoad.NS_PER_MS);
        }
    }
    take() {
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
    watchGarbageCollection() {
        try {
            new node_perf_hooks_1.PerformanceObserver((list) => {
                list.getEntries().forEach((entry) => {
                    if (entry.entryType === "gc" && entry.duration > this.gcMaxMs)
                        this.gcMaxMs = entry.duration;
                });
            }).observe({ entryTypes: ["gc"] });
        }
        catch {
            this.gcMaxMs = 0;
        }
    }
    lateness(nanoseconds) {
        if (!(nanoseconds > 0) || nanoseconds > 1e15)
            return 0;
        return Math.max(0, nanoseconds / LanServerLoad.NS_PER_MS - LanServerLoad.RESOLUTION_MS);
    }
}
exports.LanServerLoad = LanServerLoad;
