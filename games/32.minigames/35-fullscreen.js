"use strict";
class CollectionFullscreen {
    constructor(doc, inGame) {
        this.doc = doc;
        this.inGame = inGame;
        this.askedInThisGame = false;
        this.lastPointer = "";
        this.keeper = new FullscreenKeeper(doc);
    }
    watch() {
        if (/[?&](test|sim)(&|$)/.test(location.search))
            return;
        this.keeper.watch();
        this.doc.addEventListener("pointerup", (event) => this.onRelease(event), true);
        this.doc.addEventListener("click", (event) => this.onClick(event), true);
        this.doc.addEventListener("dblclick", (event) => this.onDoubleClick(event), true);
    }
    isOver(target, selector) {
        return target instanceof Element && !!target.closest(selector);
    }
    onDoubleClick(event) {
        if (this.lastPointer === "mouse" && !this.isOver(event.target, CollectionFullscreen.NOT_FOR_DOUBLE_CLICK))
            this.keeper.toggle();
    }
    onClick(event) {
        if (this.lastPointer === "mouse" && this.isOver(event.target, CollectionFullscreen.ENTRY_BUTTONS))
            this.keeper.enter();
    }
    onRelease(event) {
        this.lastPointer = event.pointerType;
        if (event.pointerType !== "mouse")
            return;
        if (!this.inGame()) {
            this.askedInThisGame = false;
            return;
        }
        if (this.askedInThisGame || this.isOver(event.target, "[data-fullscreen-button]"))
            return;
        this.askedInThisGame = true;
        this.keeper.enter();
    }
}
CollectionFullscreen.ENTRY_BUTTONS = "#btnPractice, #btnCreate, #btnRandom, #btnJoin, #btnStart";
CollectionFullscreen.NOT_FOR_DOUBLE_CLICK = "input, textarea, select, [data-fullscreen-button]";
