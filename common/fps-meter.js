"use strict";
class PortalFpsMeter {
    constructor() {
        this.meter = document.createElement("div");
        this.tail = null;
        this.pingSource = null;
        this.noteSource = null;
        this.frames = 0;
        this.worst = 0;
        this.last = 0;
        this.windowStart = 0;
        this.started = false;
    }
    static shared() {
        return PortalFpsMeter.instance || (PortalFpsMeter.instance = new PortalFpsMeter());
    }
    static askedByAddress(search) {
        return /[?&]fps(?:[=&]|$)/.test(search) || /^\?c=test(?:server)?(?:&|$)/.test(search);
    }
    linkNote(source) {
        this.noteSource = source;
    }
    linkPing(source) {
        this.pingSource = source;
    }
    show() {
        if (this.started)
            return;
        this.started = true;
        if (document.readyState === "loading")
            document.addEventListener("DOMContentLoaded", () => this.build());
        else
            this.build();
    }
    build() {
        this.meter.setAttribute("data-fps-meter", "");
        this.meter.style.cssText = [
            "position:fixed", "z-index:2147483000", "height:18px", "padding:0 8px", "background:rgba(0,0,0,0.72)", "color:#fff",
            "border-radius:4px 4px 0 0", "font:600 11px/18px 'Nanum Gothic','NanumGothic','나눔고딕','Malgun Gothic','맑은 고딕',sans-serif",
            "font-variant-numeric:tabular-nums", "pointer-events:none"
        ].join(";");
        document.body.appendChild(this.meter);
        const besideScoreboard = !!document.querySelector("[data-fps-beside]");
        this.meter.style.top = besideScoreboard ? "2px" : "8px";
        this.meter.style.left = besideScoreboard ? "var(--fps-beside-left, calc(50% + 138px))" : "auto";
        this.meter.style.right = besideScoreboard ? "auto" : "calc(50% + 109px)";
        this.last = this.windowStart = performance.now();
        requestAnimationFrame((now) => this.tick(now));
    }
    tick(now) {
        const gap = now - this.last;
        this.last = now;
        this.frames++;
        if (gap > this.worst)
            this.worst = gap;
        if (now - this.windowStart >= PortalFpsMeter.WINDOW_MS)
            this.paint(now);
        requestAnimationFrame((next) => this.tick(next));
    }
    paint(now) {
        const fps = Math.round((this.frames * 1000) / (now - this.windowStart));
        this.meter.textContent = this.pingSource ? "FPS " + fps + ", PING " + (this.pingSource() ?? "--") : "FPS " + fps + " · 최저 " + Math.round(1000 / this.worst) + (this.noteSource ? this.noteSource() : "");
        this.meter.style.color = fps >= 50 ? "#7CFC9A" : fps >= 30 ? "#FFE27A" : "#FF7A7A";
        this.placeTail();
        this.frames = 0;
        this.worst = 0;
        this.windowStart = now;
    }
    tailText() {
        const match = /^\?c=([^&]*)(.*)$/.exec(location.search);
        const rest = match ? match[2] : location.search.replace(/^\?/, "&");
        const extra = rest.split("&").filter((part) => part && !/^fps(=|$)/.test(part));
        return extra.length ? (match ? "&" + match[1] : "") + rest : "";
    }
    placeTail() {
        const text = PortalFpsMeter.askedByAddress(location.search) ? this.tailText() : "";
        if (!text)
            return;
        if (!this.tail) {
            this.tail = document.createElement("div");
            this.tail.setAttribute("data-fps-tail", "");
            document.body.appendChild(this.tail);
        }
        this.tail.style.cssText = this.meter.style.cssText;
        this.tail.textContent = text;
        const rect = this.meter.getBoundingClientRect();
        this.tail.style.top = rect.bottom + 2 + "px";
        this.tail.style.right = "auto";
        this.tail.style.left = rect.left + "px";
    }
}
PortalFpsMeter.instance = null;
PortalFpsMeter.WINDOW_MS = 1000;
if (PortalFpsMeter.askedByAddress(location.search))
    PortalFpsMeter.shared().show();
