"use strict";
class TurboPauseMenu {
    constructor(parts, host) {
        this.parts = parts;
        this.host = host;
        this.heldSince = null;
        parts.button.addEventListener("click", () => { parts.button.blur(); this.open(); });
        parts.box.addEventListener("click", event => this.onClick(event));
    }
    get holding() { return this.heldSince !== null; }
    follow(battle) {
        const label = battle ? "메뉴" : "일시정지";
        this.parts.button.title = label;
        this.parts.button.setAttribute("aria-label", label);
        this.parts.button.querySelector("path")?.setAttribute("d", battle ? TurboPauseMenu.MENU_ICON : TurboPauseMenu.PAUSE_ICON);
        this.parts.title.textContent = label;
        this.parts.box.classList.toggle("battle", battle);
    }
    open() {
        if (!this.parts.box.hidden)
            return;
        this.parts.box.hidden = false;
        if (this.host.isBattle())
            return;
        this.heldSince = performance.now();
        this.host.held();
    }
    close() {
        this.parts.box.hidden = true;
        if (this.heldSince === null)
            return;
        const heldMs = performance.now() - this.heldSince;
        this.heldSince = null;
        this.host.resumed(heldMs);
    }
    onClick(event) {
        const choice = event.target instanceof Element ? event.target.closest("[data-pause]")?.dataset.pause : undefined;
        if (!choice)
            return;
        this.close();
        if (choice !== "resume")
            this.host.chosen(choice);
    }
}
TurboPauseMenu.PAUSE_ICON = "M7 4v12M13 4v12";
TurboPauseMenu.MENU_ICON = "M4 5.5h12M4 10h12M4 14.5h12";
class TurboPhoneScreen {
    constructor(canvas, onResize) {
        this.onResize = onResize;
        const watcher = new ResizeObserver(() => { this.markNotch(); this.onResize(); });
        watcher.observe(document.documentElement);
        watcher.observe(canvas);
        document.documentElement.classList.toggle(TurboPhoneScreen.PHONE_CLASS, TurboPhoneScreen.isPhone());
        this.markNotch();
        document.addEventListener("fullscreenchange", () => this.keepLandscape());
    }
    static isPhone() {
        return navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < TurboPhoneScreen.SHORT_SIDE_PX;
    }
    markNotch() {
        const wide = document.documentElement.clientWidth, longSide = Math.max(screen.width, screen.height);
        const cleared = TurboPhoneScreen.isPhone() && wide > TurboPhoneScreen.SHORT_SIDE_PX && wide <= longSide - TurboPhoneScreen.NOTCH_PX;
        document.documentElement.classList.toggle(TurboPhoneScreen.NOTCH_CLEARED_CLASS, cleared);
    }
    keepLandscape() {
        if (!document.fullscreenElement || !TurboPhoneScreen.isPhone())
            return;
        const orientation = screen.orientation;
        orientation?.lock?.("landscape").catch(() => undefined);
    }
}
TurboPhoneScreen.SHORT_SIDE_PX = 500;
TurboPhoneScreen.NOTCH_PX = 50;
TurboPhoneScreen.PHONE_CLASS = "phone";
TurboPhoneScreen.NOTCH_CLEARED_CLASS = "notchCleared";
