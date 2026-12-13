"use strict";
class LongTextCatalog {
    constructor() {
        this.lists = { ko: [], en: [] };
    }
    async load() {
        await Promise.all(LongTextCatalog.LANGUAGES.map(async (language) => {
            const response = await fetch("games/44.typing/texts/" + language + ".json?v=20261213a", { cache: "no-cache" });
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
        this.input = null;
        this.mirror = null;
        this.lastHud = 0;
        this.running = false;
        this.part("practiceQuit").addEventListener("click", () => { this.stop(); this.hooks.quit(); });
        this.part("practiceText").addEventListener("pointerdown", (event) => { if (event.target !== this.input) {
            event.preventDefault();
            this.input?.focus();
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
        this.part("practiceTitle").textContent = text.title + " · " + text.author;
        this.part("practiceNote").textContent = "약 " + text.keystrokes + "타 · " + text.note;
        const best = this.hooks.bestOf(text.id);
        this.part("hudBest").textContent = best === null ? "-" : String(best);
        this.render();
        this.updateHud(true);
        this.running = true;
        requestAnimationFrame(() => this.tick());
    }
    stop() {
        this.running = false;
        this.session = null;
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
        const box = this.part("practiceText");
        box.textContent = "";
        const from = Math.max(0, this.lineIndex - LongTextPracticeView.BEFORE);
        const to = Math.min(text.lines.length - 1, this.lineIndex + LongTextPracticeView.AFTER);
        for (let i = from; i <= to; i++) {
            if (i < this.lineIndex)
                box.appendChild(this.doneLine(text.lines[i], session.typedLine(i)));
            else if (i === this.lineIndex)
                box.appendChild(this.currentLine(text.lines[i]));
            else
                box.appendChild(this.lineOf("line-text next", text.lines[i]));
        }
        this.input?.focus();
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
    currentLine(target) {
        const group = document.createElement("div");
        group.className = "line-group current";
        group.appendChild(this.lineOf("line-text target", target));
        const row = document.createElement("div");
        row.className = "input-row";
        const mirror = this.lineOf("line-text typed", "");
        const input = document.createElement("input");
        input.className = "line-text line-input";
        input.type = "text";
        input.autocomplete = "off";
        input.spellcheck = false;
        input.setAttribute("autocorrect", "off");
        input.setAttribute("autocapitalize", "off");
        input.setAttribute("aria-label", "이 줄을 입력하세요");
        input.value = this.session?.typedLine(this.lineIndex) ?? "";
        row.append(mirror, input);
        group.appendChild(row);
        this.input = input;
        this.mirror = mirror;
        this.bindInput(input, target);
        this.paint(mirror, target, input.value, false);
        return group;
    }
    bindInput(input, target) {
        const targetLength = Array.from(target).length;
        input.addEventListener("keydown", (event) => {
            if (TypingKeyFilter.counts(event))
                this.session?.pressKey(performance.now());
            if (event.key === "Enter" && !event.isComposing && !this.composing) {
                event.preventDefault();
                this.commit();
            }
        });
        input.addEventListener("beforeinput", (event) => { if (TypingKeyFilter.blocksInput(event))
            event.preventDefault(); });
        ["paste", "drop", "contextmenu", "dragover"].forEach((name) => input.addEventListener(name, (event) => event.preventDefault()));
        input.addEventListener("compositionstart", () => { this.composing = true; });
        input.addEventListener("compositionend", () => { this.composing = false; this.changed(input, target, targetLength); });
        input.addEventListener("input", () => this.changed(input, target, targetLength));
    }
    changed(input, target, targetLength) {
        const session = this.session;
        if (!session)
            return;
        session.begin(performance.now());
        const chars = Array.from(input.value);
        if (!this.composing && chars.length > targetLength) {
            input.value = chars.slice(0, targetLength).join("");
            session.setLine(this.lineIndex, input.value);
            this.commit(chars.slice(targetLength).join("").replace(/^ /, ""));
            return;
        }
        session.setLine(this.lineIndex, input.value);
        if (this.mirror)
            this.paint(this.mirror, target, input.value, this.composing);
        this.updateHud(true);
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
    commit(carry = "") {
        const session = this.session;
        const text = this.text;
        if (!session || !text || !this.input)
            return;
        if (!session.started)
            return;
        session.setLine(this.lineIndex, this.input.value);
        const done = session.commitLine(this.lineIndex, performance.now());
        if (done) {
            this.updateHud(true);
            const result = session.result();
            this.stop();
            this.hooks.finished(text, result);
            return;
        }
        this.lineIndex++;
        if (carry)
            session.setLine(this.lineIndex, Array.from(carry).slice(0, Array.from(text.lines[this.lineIndex]).length).join(""));
        this.render();
        this.updateHud(true);
    }
}
LongTextPracticeView.BEFORE = 2;
LongTextPracticeView.AFTER = 3;
LongTextPracticeView.HUD_EVERY_MS = 200;
