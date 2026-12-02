"use strict";
class CollectionFullscreen {
    constructor(doc, inGame) {
        this.doc = doc;
        this.inGame = inGame;
        this.fails = 0;
        this.askedInThisGame = false;
    }
    watch() {
        if (/[?&](test|sim)(&|$)/.test(location.search))
            return;
        this.doc.addEventListener("dblclick", (event) => this.onDoubleClick(event), true);
        this.doc.addEventListener("click", (event) => this.onClick(event), true);
        this.doc.addEventListener("pointerup", (event) => this.onRelease(event), true);
        this.doc.addEventListener("fullscreenerror", () => { this.fails++; });
    }
    supported() {
        return !!this.doc.documentElement.requestFullscreen && this.fails < CollectionFullscreen.MAX_FAILS;
    }
    isOn() {
        return !!this.doc.fullscreenElement;
    }
    enter() {
        if (this.isOn() || !this.supported())
            return;
        try {
            const asked = this.doc.documentElement.requestFullscreen({ navigationUI: "hide" });
            if (asked && asked.catch)
                asked.catch(() => { this.fails++; });
        }
        catch (error) {
            this.fails++;
        }
    }
    leave() {
        if (this.isOn() && this.doc.exitFullscreen)
            this.doc.exitFullscreen().catch(() => undefined);
    }
    isTextField(target) {
        const element = target;
        return !!element && !!element.tagName && CollectionFullscreen.TEXT_TAGS.indexOf(element.tagName) >= 0;
    }
    onDoubleClick(event) {
        if (this.isTextField(event.target))
            return;
        if (this.isOn())
            this.leave();
        else
            this.enter();
    }
    onClick(event) {
        const element = event.target;
        if (!element || !element.closest)
            return;
        const entering = CollectionFullscreen.ENTRY_BUTTON_IDS.some((id) => !!element.closest("#" + id));
        if (entering)
            this.enter();
    }
    onRelease(event) {
        if (event.pointerType === "touch") {
            this.enter();
            return;
        }
        if (!this.inGame()) {
            this.askedInThisGame = false;
            return;
        }
        if (this.askedInThisGame)
            return;
        this.askedInThisGame = true;
        this.enter();
    }
}
CollectionFullscreen.MAX_FAILS = 3;
CollectionFullscreen.ENTRY_BUTTON_IDS = ["btnPractice", "btnCreate", "btnRandom", "btnJoin", "btnStart"];
CollectionFullscreen.TEXT_TAGS = ["INPUT", "TEXTAREA", "SELECT"];
