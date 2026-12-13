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
  quit(): void;
}

class LongTextCatalog {
  static readonly LANGUAGES: readonly TypingLanguage[] = ["ko", "en"];
  private readonly lists: Record<TypingLanguage, LongTextEntry[]> = { ko: [], en: [] };

  async load(): Promise<void> {
    await Promise.all(LongTextCatalog.LANGUAGES.map(async (language) => {
      const response = await fetch("games/44.typing/texts/" + language + ".json?v=20261213a", { cache: "no-cache" });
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

  private session: TypingSession | null = null;
  private text: LongTextEntry | null = null;
  private lineIndex = 0;
  private composing = false;
  private input: HTMLInputElement | null = null;
  private mirror: HTMLElement | null = null;
  private lastHud = 0;
  private running = false;

  constructor(private readonly root: HTMLElement, private readonly hooks: TypingPracticeHooks) {
    this.part("practiceQuit").addEventListener("click", () => { this.stop(); this.hooks.quit(); });
    this.part("practiceText").addEventListener("pointerdown", (event) => { if (event.target !== this.input) { event.preventDefault(); this.input?.focus(); } });
    window.addEventListener("blur", () => this.session?.noteBlur());
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.session?.noteBlur(); });
  }

  start(text: LongTextEntry): void {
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

  stop(): void {
    this.running = false;
    this.session = null;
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
    const box = this.part("practiceText");
    box.textContent = "";
    const from = Math.max(0, this.lineIndex - LongTextPracticeView.BEFORE);
    const to = Math.min(text.lines.length - 1, this.lineIndex + LongTextPracticeView.AFTER);
    for (let i = from; i <= to; i++) {
      if (i < this.lineIndex) box.appendChild(this.doneLine(text.lines[i], session.typedLine(i)));
      else if (i === this.lineIndex) box.appendChild(this.currentLine(text.lines[i]));
      else box.appendChild(this.lineOf("line-text next", text.lines[i]));
    }
    this.input?.focus();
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

  private currentLine(target: string): HTMLElement {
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

  private bindInput(input: HTMLInputElement, target: string): void {
    const targetLength = Array.from(target).length;
    input.addEventListener("keydown", (event) => {
      if (TypingKeyFilter.counts(event)) this.session?.pressKey(performance.now());
      if (event.key === "Enter" && !event.isComposing && !this.composing) { event.preventDefault(); this.commit(); }
    });
    input.addEventListener("beforeinput", (event) => { if (TypingKeyFilter.blocksInput(event)) event.preventDefault(); });
    ["paste", "drop", "contextmenu", "dragover"].forEach((name) => input.addEventListener(name, (event) => event.preventDefault()));
    input.addEventListener("compositionstart", () => { this.composing = true; });
    input.addEventListener("compositionend", () => { this.composing = false; this.changed(input, target, targetLength); });
    input.addEventListener("input", () => this.changed(input, target, targetLength));
  }

  private changed(input: HTMLInputElement, target: string, targetLength: number): void {
    const session = this.session;
    if (!session) return;
    session.begin(performance.now());
    const chars = Array.from(input.value);
    if (!this.composing && chars.length > targetLength) {
      input.value = chars.slice(0, targetLength).join("");
      session.setLine(this.lineIndex, input.value);
      this.commit(chars.slice(targetLength).join("").replace(/^ /, ""));
      return;
    }
    session.setLine(this.lineIndex, input.value);
    if (this.mirror) this.paint(this.mirror, target, input.value, this.composing);
    this.updateHud(true);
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

  private commit(carry = ""): void {
    const session = this.session;
    const text = this.text;
    if (!session || !text || !this.input) return;
    if (!session.started) return;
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
    if (carry) session.setLine(this.lineIndex, Array.from(carry).slice(0, Array.from(text.lines[this.lineIndex]).length).join(""));
    this.render();
    this.updateHud(true);
  }
}
