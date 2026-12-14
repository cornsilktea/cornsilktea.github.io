interface LongTextEntry {
  id: string;
  title: string;
  author: string;
  source: string;
  note: string;
  keystrokes: number;
  lines: string[];
}

interface TypingPracticeHooks {
  bestOf(textId: string): number | null;
  finished(text: LongTextEntry, result: TypingResult): void;
  quit(text: LongTextEntry): void;
}

class LongTextCatalog {
  static readonly LANGUAGES: readonly TypingLanguage[] = ["ko", "en"];
  private readonly lists: Record<TypingLanguage, LongTextEntry[]> = { ko: [], en: [] };

  async load(): Promise<void> {
    await Promise.all(LongTextCatalog.LANGUAGES.map(async (language) => {
      const response = await fetch("games/44.typing/texts/" + language + ".json?v=20261214a", { cache: "no-cache" });
      this.lists[language] = response.ok ? (await response.json()) as LongTextEntry[] : [];
    }));
  }

  list(language: TypingLanguage): readonly LongTextEntry[] { return this.lists[language]; }
  find(id: string): LongTextEntry | undefined { return this.lists.ko.concat(this.lists.en).find((text) => text.id === id); }
  title(id: string): string { return this.find(id)?.title ?? id; }
}

class TypingKeyFilter {
  private static readonly COUNTED = new Set(["Process", "Backspace", "Enter", "Unidentified"]);

  static counts(event: KeyboardEvent): boolean {
    if (!event.isTrusted || event.ctrlKey || event.metaKey || event.altKey) return false;
    return event.key.length === 1 || TypingKeyFilter.COUNTED.has(event.key);
  }

  static blocksInput(event: InputEvent): boolean {
    return event.inputType === "insertFromPaste" || event.inputType === "insertFromDrop" || event.inputType === "insertReplacementText" || event.inputType === "insertFromYank";
  }
}

class LongTextPracticeView {
  private static readonly BEFORE = 2;
  private static readonly AFTER = 3;
  private static readonly HUD_EVERY_MS = 200;
  private static readonly NUDGE_MS = 400;

  private session: TypingSession | null = null;
  private text: LongTextEntry | null = null;
  private lineIndex = 0;
  private composing = false;
  private enterPending = false;
  private settling = false;
  private waitingAtLineStart = false;
  private readonly input: HTMLInputElement;
  private readonly mirror: HTMLElement;
  private readonly target: HTMLElement;
  private readonly before: HTMLElement;
  private readonly after: HTMLElement;
  private readonly inputRow: HTMLElement;
  private lastHud = 0;
  private running = false;

  constructor(private readonly root: HTMLElement, private readonly hooks: TypingPracticeHooks) {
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
    this.part("practiceText").addEventListener("pointerdown", (event) => { if (event.target !== this.input) { event.preventDefault(); this.input.focus(); } });
    window.addEventListener("blur", () => this.session?.noteBlur());
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.session?.noteBlur(); });
  }

  start(text: LongTextEntry): void {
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

  private make(tag: string, className: string): HTMLElement {
    const element = document.createElement(tag);
    element.className = className;
    return element;
  }

  private makeInput(): HTMLInputElement {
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

  private get targetLength(): number { return this.text ? Array.from(this.text.lines[this.lineIndex] ?? "").length : 0; }
  private get onLastLine(): boolean { return !!this.text && this.lineIndex === this.text.lines.length - 1; }

  stop(): void {
    this.running = false;
    this.session = null;
  }

  private abandon(): void {
    const text = this.text;
    this.stop();
    this.input.value = "";
    this.input.blur();
    if (text) this.hooks.quit(text);
  }

  private part(id: string): HTMLElement {
    const element = this.root.querySelector<HTMLElement>("#" + id);
    if (!element) throw new Error("missing #" + id);
    return element;
  }

  private tick(): void {
    if (!this.running) return;
    this.updateHud(false);
    requestAnimationFrame(() => this.tick());
  }

  private updateHud(force: boolean): void {
    const session = this.session;
    if (!session) return;
    const now = performance.now();
    if (!force && now - this.lastHud < LongTextPracticeView.HUD_EVERY_MS) return;
    this.lastHud = now;
    const progress = session.progress(now, this.composing ? 1 : 0);
    this.part("hudKpm").textContent = String(progress.kpm);
    this.part("hudAccuracy").textContent = progress.accuracy.toFixed(1) + "%";
    this.part("hudProgress").textContent = Math.round(progress.progress * 100) + "%";
    this.part("hudBar").style.transform = "scaleX(" + progress.progress.toFixed(3) + ")";
    const seconds = Math.floor(progress.elapsedMs / 1000);
    this.part("hudTime").textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }

  private render(): void {
    const text = this.text;
    const session = this.session;
    if (!text || !session) return;
    this.before.textContent = "";
    this.after.textContent = "";
    for (let i = Math.max(0, this.lineIndex - LongTextPracticeView.BEFORE); i < this.lineIndex; i++) this.before.appendChild(this.doneLine(text.lines[i], session.typedLine(i)));
    for (let i = this.lineIndex + 1; i <= Math.min(text.lines.length - 1, this.lineIndex + LongTextPracticeView.AFTER); i++) this.after.appendChild(this.lineOf("line-text next", text.lines[i]));
    this.target.textContent = text.lines[this.lineIndex];
    this.paint(this.mirror, text.lines[this.lineIndex], this.input.value, this.composing);
    if (document.activeElement !== this.input) this.input.focus();
  }

  private lineOf(className: string, content: string): HTMLElement {
    const line = document.createElement("div");
    line.className = className;
    line.textContent = content;
    return line;
  }

  private doneLine(target: string, typed: string): HTMLElement {
    const group = document.createElement("div");
    group.className = "line-group done";
    group.appendChild(this.lineOf("line-text target", target));
    const mirror = this.lineOf("line-text typed", "");
    this.paint(mirror, target, typed, false);
    group.appendChild(mirror);
    return group;
  }

  private bindInput(): void {
    const input = this.input;
    input.addEventListener("keydown", (event) => {
      if (!this.session) return;
      if (event.key === "Escape") { event.preventDefault(); this.abandon(); return; }
      if (TypingKeyFilter.counts(event)) this.session.pressKey(performance.now());
      if (event.key !== "Enter") return;
      event.preventDefault();
      if (event.isComposing || this.composing) { this.enterPending = true; return; }
      this.pressEnter();
    });
    input.addEventListener("beforeinput", (event) => { if (TypingKeyFilter.blocksInput(event)) event.preventDefault(); });
    ["paste", "drop", "contextmenu", "dragover"].forEach((name) => input.addEventListener(name, (event) => event.preventDefault()));
    input.addEventListener("compositionstart", () => { this.composing = true; });
    input.addEventListener("compositionend", () => {
      this.composing = false;
      if (this.settling) return;
      this.changed();
      if (this.enterPending) { this.enterPending = false; this.pressEnter(); }
    });
    input.addEventListener("input", () => this.changed());
  }

  private pressEnter(): void {
    if (!this.session || !this.text) return;
    if (this.waitingAtLineStart && !this.input.value) { this.waitingAtLineStart = false; return; }
    if (Array.from(this.input.value).length >= this.targetLength) { this.advance(""); return; }
    this.nudge();
  }

  private nudge(): void {
    this.inputRow.classList.remove("nudge");
    void this.inputRow.offsetWidth;
    this.inputRow.classList.add("nudge");
    setTimeout(() => this.inputRow.classList.remove("nudge"), LongTextPracticeView.NUDGE_MS);
  }

  private changed(): void {
    const session = this.session;
    const text = this.text;
    if (!session || !text) return;
    session.begin(performance.now());
    const target = text.lines[this.lineIndex];
    if (this.waitingAtLineStart && this.input.value) this.leaveLineStart(target);
    const limit = this.targetLength;
    const chars = Array.from(this.input.value);
    if (!this.composing && chars.length > limit) {
      const head = chars.slice(0, limit).join("");
      this.input.value = head;
      session.setLine(this.lineIndex, head);
      if (head === target) { this.advance(chars.slice(limit).join("").replace(/^ /, "")); return; }
      this.nudge();
    } else session.setLine(this.lineIndex, this.input.value);
    if (this.input.value === target) {
      if (this.composing) this.settleComposition();
      else this.advance("");
      return;
    }
    this.paint(this.mirror, target, this.input.value, this.composing);
    this.updateHud(true);
  }

  private leaveLineStart(target: string): void {
    this.waitingAtLineStart = false;
    if (this.input.value.startsWith(" ") && !target.startsWith(" ")) this.input.value = this.input.value.slice(1);
  }

  private settleComposition(): void {
    this.settling = true;
    this.input.blur();
    this.input.focus();
    this.settling = false;
    this.composing = false;
    this.changed();
  }

  private paint(mirror: HTMLElement, target: string, typed: string, composing: boolean): void {
    const goal = Array.from(target);
    const chars = Array.from(typed);
    mirror.textContent = "";
    chars.forEach((char, index) => {
      const span = document.createElement("span");
      span.textContent = char;
      if (composing && index === chars.length - 1) span.className = "pend";
      else span.className = char === goal[index] ? "ok" : "bad";
      mirror.appendChild(span);
    });
  }

  private advance(carry: string): void {
    const session = this.session;
    const text = this.text;
    if (!session || !text || !session.started) return;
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
    if (next) session.setLine(this.lineIndex, next);
    this.render();
    this.updateHud(true);
  }
}
