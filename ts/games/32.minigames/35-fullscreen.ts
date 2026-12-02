class CollectionFullscreen {
  private static readonly MAX_FAILS = 3;
  private static readonly ENTRY_BUTTON_IDS: readonly string[] = ["btnPractice", "btnCreate", "btnRandom", "btnJoin", "btnStart"];
  private static readonly TEXT_TAGS: readonly string[] = ["INPUT", "TEXTAREA", "SELECT"];

  private fails = 0;
  private askedInThisGame = false;

  constructor(private readonly doc: Document, private readonly inGame: () => boolean) {}

  watch(): void {
    if (/[?&](test|sim)(&|$)/.test(location.search)) return;
    this.doc.addEventListener("dblclick", (event) => this.onDoubleClick(event), true);
    this.doc.addEventListener("click", (event) => this.onClick(event), true);
    this.doc.addEventListener("pointerup", (event) => this.onRelease(event), true);
    this.doc.addEventListener("fullscreenerror", () => { this.fails++; });
  }

  private supported(): boolean {
    return !!this.doc.documentElement.requestFullscreen && this.fails < CollectionFullscreen.MAX_FAILS;
  }

  private isOn(): boolean {
    return !!this.doc.fullscreenElement;
  }

  private enter(): void {
    if (this.isOn() || !this.supported()) return;
    try {
      const asked = this.doc.documentElement.requestFullscreen({ navigationUI: "hide" });
      if (asked && asked.catch) asked.catch(() => { this.fails++; });
    } catch (error) {
      this.fails++;
    }
  }

  private leave(): void {
    if (this.isOn() && this.doc.exitFullscreen) this.doc.exitFullscreen().catch(() => undefined);
  }

  private isTextField(target: EventTarget | null): boolean {
    const element = target as HTMLElement | null;
    return !!element && !!element.tagName && CollectionFullscreen.TEXT_TAGS.indexOf(element.tagName) >= 0;
  }

  private onDoubleClick(event: MouseEvent): void {
    if (this.isTextField(event.target)) return;
    if (this.isOn()) this.leave();
    else this.enter();
  }

  private onClick(event: MouseEvent): void {
    const element = event.target as HTMLElement | null;
    if (!element || !element.closest) return;
    const entering = CollectionFullscreen.ENTRY_BUTTON_IDS.some((id) => !!element.closest("#" + id));
    if (entering) this.enter();
  }

  private onRelease(event: PointerEvent): void {
    if (event.pointerType === "touch") {
      this.enter();
      return;
    }
    if (!this.inGame()) {
      this.askedInThisGame = false;
      return;
    }
    if (this.askedInThisGame) return;
    this.askedInThisGame = true;
    this.enter();
  }
}
