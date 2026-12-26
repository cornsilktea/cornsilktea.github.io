class CollectionFullscreen {
  private static readonly ENTRY_BUTTONS = "#btnPractice, #btnCreate, #btnRandom, #btnJoin, #btnStart";
  private static readonly NOT_FOR_DOUBLE_CLICK = "input, textarea, select, [data-fullscreen-button]";

  private readonly keeper: FullscreenKeeper;
  private askedInThisGame = false;
  private lastPointer = "";

  constructor(private readonly doc: Document, private readonly inGame: () => boolean) {
    this.keeper = new FullscreenKeeper(doc);
  }

  watch(): void {
    if (/[?&](test|sim)(&|$)/.test(location.search)) return;
    this.keeper.watch();
    this.doc.addEventListener("pointerup", (event) => this.onRelease(event), true);
    this.doc.addEventListener("click", (event) => this.onClick(event), true);
    this.doc.addEventListener("dblclick", (event) => this.onDoubleClick(event), true);
  }

  private isOver(target: EventTarget | null, selector: string): boolean {
    return target instanceof Element && !!target.closest(selector);
  }

  private onDoubleClick(event: MouseEvent): void {
    if (this.lastPointer === "mouse" && !this.isOver(event.target, CollectionFullscreen.NOT_FOR_DOUBLE_CLICK)) this.keeper.toggle();
  }

  private onClick(event: MouseEvent): void {
    if (this.lastPointer === "mouse" && this.isOver(event.target, CollectionFullscreen.ENTRY_BUTTONS)) this.keeper.enter();
  }

  private onRelease(event: PointerEvent): void {
    this.lastPointer = event.pointerType;
    if (event.pointerType !== "mouse") return;
    if (!this.inGame()) {
      this.askedInThisGame = false;
      return;
    }
    if (this.askedInThisGame || this.isOver(event.target, "[data-fullscreen-button]")) return;
    this.askedInThisGame = true;
    this.keeper.enter();
  }
}
