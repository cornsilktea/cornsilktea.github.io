"use strict";
class LongTextCatalog {
    constructor() {
        this.lists = { ko: [], en: [] };
    }
    async load() {
        await Promise.all(LongTextCatalog.LANGUAGES.map(async (language) => {
            const response = await fetch("games/44.typing/texts/" + language + ".json?v=20261214a", { cache: "no-cache" });
            this.lists[language] = response.ok ? (await response.json()) : [];
        }));
    }
    list(language) { return this.lists[language]; }
    find(id) { return this.lists.ko.concat(this.lists.en).find((text) => text.id === id); }
    title(id) { return this.find(id)?.title ?? id; }
}
LongTextCatalog.LANGUAGES = ["ko", "en"];
class TypingKeyFilter {
    static counts(event) {
        if (!event.isTrusted || event.ctrlKey || event.metaKey || event.altKey)
            return false;
        return event.key.length === 1 || TypingKeyFilter.COUNTED.has(event.key);
    }
    static blocksInput(event) {
        return event.inputType === "insertFromPaste" || event.inputType === "insertFromDrop" || event.inputType === "insertReplacementText" || event.inputType === "insertFromYank";
    }
}
TypingKeyFilter.COUNTED = new Set(["Process", "Backspace", "Enter", "Unidentified"]);
class LongTextPracticeView {
    constructor(root, hooks) {
        this.root = root;
        this.hooks = hooks;
        this.session = null;
        this.text = null;
        this.lineIndex = 0;
        this.composing = false;
        this.enterPending = false;
        this.settling = false;
        this.waitingAtLineStart = false;
        this.lastHud = 0;
        this.running = false;
        this.before = this.make("div", "lines-before");
        const current = this.make("div", "line-group current");
        this.target = this.make("div", "line-text target");
        this.inputRow = this.make("div", "input-row");
        this.mirror = this.make("div", "line-text typed");
        this.input = this.makeInput();
        this.inputRow.append(this.mirror, this.input);
        current.append(this.target, this.inputRow);
        this.after = this.make("div", "lines-after");
        this.part("practiceText").append(this.before, current, this.after);
        this.bindInput();
        this.part("practiceQuit").addEventListener("click", () => this.abandon());
        this.part("practiceText").addEventListener("pointerdown", (event) => { if (event.target !== this.input) {
            event.preventDefault();
            this.input.focus();
        } });
        window.addEventListener("blur", () => this.session?.noteBlur());
        document.addEventListener("visibilitychange", () => { if (document.hidden)
            this.session?.noteBlur(); });
    }
    start(text) {
        this.text = text;
        this.session = new TypingSession(text.lines);
        this.lineIndex = 0;
        this.composing = false;
        this.enterPending = false;
        this.settling = false;
        this.waitingAtLineStart = false;
        this.input.value = "";
        this.part("practiceTitle").textContent = text.title + " · " + text.author;
        this.part("practiceNote").textContent = "약 " + text.keystrokes + "타 · " + text.note;
        const best = this.hooks.bestOf(text.id);
        this.part("hudBest").textContent = best === null ? "-" : String(best);
        this.render();
        this.updateHud(true);
        this.running = true;
        requestAnimationFrame(() => this.tick());
    }
    make(tag, className) {
        const element = document.createElement(tag);
        element.className = className;
        return element;
    }
    makeInput() {
        const input = document.createElement("input");
        input.className = "line-text line-input";
        input.type = "text";
        input.autocomplete = "off";
        input.spellcheck = false;
        input.setAttribute("autocorrect", "off");
        input.setAttribute("autocapitalize", "off");
        input.setAttribute("aria-label", "이 줄을 입력하세요");
        return input;
    }
    get targetLength() { return this.text ? Array.from(this.text.lines[this.lineIndex] ?? "").length : 0; }
    get onLastLine() { return !!this.text && this.lineIndex === this.text.lines.length - 1; }
    stop() {
        this.running = false;
        this.session = null;
    }
    abandon() {
        const text = this.text;
        this.stop();
        this.input.value = "";
        this.input.blur();
        if (text)
            this.hooks.quit(text);
    }
    part(id) {
        const element = this.root.querySelector("#" + id);
        if (!element)
            throw new Error("missing #" + id);
        return element;
    }
    tick() {
        if (!this.running)
            return;
        this.updateHud(false);
        requestAnimationFrame(() => this.tick());
    }
    updateHud(force) {
        const session = this.session;
        if (!session)
            return;
        const now = performance.now();
        if (!force && now - this.lastHud < LongTextPracticeView.HUD_EVERY_MS)
            return;
        this.lastHud = now;
        const progress = session.progress(now, this.composing ? 1 : 0);
        this.part("hudKpm").textContent = String(progress.kpm);
        this.part("hudAccuracy").textContent = progress.accuracy.toFixed(1) + "%";
        this.part("hudProgress").textContent = Math.round(progress.progress * 100) + "%";
        this.part("hudBar").style.transform = "scaleX(" + progress.progress.toFixed(3) + ")";
        const seconds = Math.floor(progress.elapsedMs / 1000);
        this.part("hudTime").textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    }
    render() {
        const text = this.text;
        const session = this.session;
        if (!text || !session)
            return;
        this.before.textContent = "";
        this.after.textContent = "";
        for (let i = Math.max(0, this.lineIndex - LongTextPracticeView.BEFORE); i < this.lineIndex; i++)
            this.before.appendChild(this.doneLine(text.lines[i], session.typedLine(i)));
        for (let i = this.lineIndex + 1; i <= Math.min(text.lines.length - 1, this.lineIndex + LongTextPracticeView.AFTER); i++)
            this.after.appendChild(this.lineOf("line-text next", text.lines[i]));
        this.target.textContent = text.lines[this.lineIndex];
        this.paint(this.mirror, text.lines[this.lineIndex], this.input.value, this.composing);
        if (document.activeElement !== this.input)
            this.input.focus();
    }
    lineOf(className, content) {
        const line = document.createElement("div");
        line.className = className;
        line.textContent = content;
        return line;
    }
    doneLine(target, typed) {
        const group = document.createElement("div");
        group.className = "line-group done";
        group.appendChild(this.lineOf("line-text target", target));
        const mirror = this.lineOf("line-text typed", "");
        this.paint(mirror, target, typed, false);
        group.appendChild(mirror);
        return group;
    }
    bindInput() {
        const input = this.input;
        input.addEventListener("keydown", (event) => {
            if (!this.session)
                return;
            if (event.key === "Escape") {
                event.preventDefault();
                this.abandon();
                return;
            }
            if (TypingKeyFilter.counts(event))
                this.session.pressKey(performance.now());
            if (event.key !== "Enter")
                return;
            event.preventDefault();
            if (event.isComposing || this.composing) {
                this.enterPending = true;
                return;
            }
            this.pressEnter();
        });
        input.addEventListener("beforeinput", (event) => { if (TypingKeyFilter.blocksInput(event))
            event.preventDefault(); });
        ["paste", "drop", "contextmenu", "dragover"].forEach((name) => input.addEventListener(name, (event) => event.preventDefault()));
        input.addEventListener("compositionstart", () => { this.composing = true; });
        input.addEventListener("compositionend", () => {
            this.composing = false;
            if (this.settling)
                return;
            this.changed();
            if (this.enterPending) {
                this.enterPending = false;
                this.pressEnter();
            }
        });
        input.addEventListener("input", () => this.changed());
    }
    pressEnter() {
        if (!this.session || !this.text)
            return;
        if (this.waitingAtLineStart && !this.input.value) {
            this.waitingAtLineStart = false;
            return;
        }
        if (Array.from(this.input.value).length >= this.targetLength) {
            this.advance("");
            return;
        }
        this.nudge();
    }
    nudge() {
        this.inputRow.classList.remove("nudge");
        void this.inputRow.offsetWidth;
        this.inputRow.classList.add("nudge");
        setTimeout(() => this.inputRow.classList.remove("nudge"), LongTextPracticeView.NUDGE_MS);
    }
    changed() {
        const session = this.session;
        const text = this.text;
        if (!session || !text)
            return;
        session.begin(performance.now());
        const target = text.lines[this.lineIndex];
        if (this.waitingAtLineStart && this.input.value)
            this.leaveLineStart(target);
        const limit = this.targetLength;
        const chars = Array.from(this.input.value);
        if (!this.composing && chars.length > limit) {
            const head = chars.slice(0, limit).join("");
            this.input.value = head;
            session.setLine(this.lineIndex, head);
            if (head === target) {
                this.advance(chars.slice(limit).join("").replace(/^ /, ""));
                return;
            }
            this.nudge();
        }
        else
            session.setLine(this.lineIndex, this.input.value);
        if (this.input.value === target) {
            if (this.composing)
                this.settleComposition();
            else
                this.advance("");
            return;
        }
        this.paint(this.mirror, target, this.input.value, this.composing);
        this.updateHud(true);
    }
    leaveLineStart(target) {
        this.waitingAtLineStart = false;
        if (this.input.value.startsWith(" ") && !target.startsWith(" "))
            this.input.value = this.input.value.slice(1);
    }
    settleComposition() {
        this.settling = true;
        this.input.blur();
        this.input.focus();
        this.settling = false;
        this.composing = false;
        this.changed();
    }
    paint(mirror, target, typed, composing) {
        const goal = Array.from(target);
        const chars = Array.from(typed);
        mirror.textContent = "";
        chars.forEach((char, index) => {
            const span = document.createElement("span");
            span.textContent = char;
            if (composing && index === chars.length - 1)
                span.className = "pend";
            else
                span.className = char === goal[index] ? "ok" : "bad";
            mirror.appendChild(span);
        });
    }
    advance(carry) {
        const session = this.session;
        const text = this.text;
        if (!session || !text || !session.started)
            return;
        session.setLine(this.lineIndex, this.input.value);
        const done = session.commitLine(this.lineIndex, performance.now());
        if (done) {
            this.updateHud(true);
            const result = session.result();
            this.stop();
            this.input.value = "";
            this.hooks.finished(text, result);
            return;
        }
        this.lineIndex++;
        const next = Array.from(carry).slice(0, this.targetLength).join("");
        this.input.value = next;
        this.waitingAtLineStart = !next;
        if (next)
            session.setLine(this.lineIndex, next);
        this.render();
        this.updateHud(true);
    }
}
LongTextPracticeView.BEFORE = 2;
LongTextPracticeView.AFTER = 3;
LongTextPracticeView.HUD_EVERY_MS = 200;
LongTextPracticeView.NUDGE_MS = 400;
