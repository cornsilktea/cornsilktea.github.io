"use strict";
class PhoneScreen {
    constructor(canvas, onResize) {
        this.onResize = onResize;
        document.documentElement.classList.toggle(PhoneScreen.PHONE_CLASS, PhoneScreen.isPhone());
        this.markNotch();
        document.addEventListener("fullscreenchange", () => this.keepLandscape());
        if (!window.ResizeObserver)
            return;
        const watcher = new ResizeObserver(() => { this.markNotch(); this.onResize(); });
        watcher.observe(document.documentElement);
        watcher.observe(canvas);
    }
    static isPhone() {
        return navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < PhoneScreen.SHORT_SIDE_PX;
    }
    static sizeOf(canvas) {
        if (!PhoneScreen.isPhone())
            return { width: window.innerWidth, height: window.innerHeight };
        return { width: canvas.clientWidth || window.innerWidth, height: canvas.clientHeight || window.innerHeight };
    }
    markNotch() {
        const wide = document.documentElement.clientWidth, longSide = Math.max(screen.width, screen.height);
        const cleared = PhoneScreen.isPhone() && wide > PhoneScreen.SHORT_SIDE_PX && wide <= longSide - PhoneScreen.NOTCH_PX;
        document.documentElement.classList.toggle(PhoneScreen.NOTCH_CLEARED_CLASS, cleared);
    }
    keepLandscape() {
        if (!document.fullscreenElement || !PhoneScreen.isPhone())
            return;
        const orientation = screen.orientation;
        orientation?.lock?.("landscape").catch(() => undefined);
    }
}
PhoneScreen.SHORT_SIDE_PX = 500;
PhoneScreen.NOTCH_PX = 50;
PhoneScreen.PHONE_CLASS = "phone";
PhoneScreen.NOTCH_CLEARED_CLASS = "notchCleared";
