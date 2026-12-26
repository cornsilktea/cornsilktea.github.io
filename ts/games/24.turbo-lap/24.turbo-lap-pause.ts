type TurboPauseChoice = "resume" | "again" | "map" | "home" | "leave";

interface TurboPauseParts { box: HTMLElement; title: HTMLElement; button: HTMLElement }
interface TurboPauseHost {
  isBattle(): boolean;
  held(): void;
  resumed(heldMs: number): void;
  chosen(choice: Exclude<TurboPauseChoice, "resume">): void;
}

class TurboPauseMenu {
  static readonly PAUSE_ICON = "M7 4v12M13 4v12";
  static readonly MENU_ICON = "M4 5.5h12M4 10h12M4 14.5h12";
  private heldSince: number | null = null;

  constructor(private readonly parts: TurboPauseParts, private readonly host: TurboPauseHost) {
    parts.button.addEventListener("click", () => { parts.button.blur(); this.open(); });
    parts.box.addEventListener("click", event => this.onClick(event));
  }

  get holding(): boolean { return this.heldSince !== null; }

  follow(battle: boolean): void {
    const label = battle ? "메뉴" : "일시정지";
    this.parts.button.title = label;
    this.parts.button.setAttribute("aria-label", label);
    this.parts.button.querySelector("path")?.setAttribute("d", battle ? TurboPauseMenu.MENU_ICON : TurboPauseMenu.PAUSE_ICON);
    this.parts.title.textContent = label;
    this.parts.box.classList.toggle("battle", battle);
  }

  open(): void {
    if (!this.parts.box.hidden) return;
    this.parts.box.hidden = false;
    if (this.host.isBattle()) return;
    this.heldSince = performance.now();
    this.host.held();
  }

  close(): void {
    this.parts.box.hidden = true;
    if (this.heldSince === null) return;
    const heldMs = performance.now() - this.heldSince;
    this.heldSince = null;
    this.host.resumed(heldMs);
  }

  private onClick(event: MouseEvent): void {
    const choice = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-pause]")?.dataset.pause as TurboPauseChoice | undefined : undefined;
    if (!choice) return;
    this.close();
    if (choice !== "resume") this.host.chosen(choice);
  }
}

interface TurboLockableOrientation { lock?(orientation: string): Promise<void> }

class TurboPhoneScreen {
  static readonly SHORT_SIDE_PX = 500;
  static readonly NOTCH_PX = 50;
  static readonly PHONE_CLASS = "phone";
  static readonly NOTCH_CLEARED_CLASS = "notchCleared";

  constructor(canvas: HTMLElement, private readonly onResize: () => void) {
    const watcher = new ResizeObserver(() => { this.markNotch(); this.onResize(); });
    watcher.observe(document.documentElement);
    watcher.observe(canvas);
    document.documentElement.classList.toggle(TurboPhoneScreen.PHONE_CLASS, TurboPhoneScreen.isPhone());
    this.markNotch();
    document.addEventListener("fullscreenchange", () => this.keepLandscape());
  }

  static isPhone(): boolean {
    return navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < TurboPhoneScreen.SHORT_SIDE_PX;
  }

  private markNotch(): void {
    const wide = document.documentElement.clientWidth, longSide = Math.max(screen.width, screen.height);
    const cleared = TurboPhoneScreen.isPhone() && wide > TurboPhoneScreen.SHORT_SIDE_PX && wide <= longSide - TurboPhoneScreen.NOTCH_PX;
    document.documentElement.classList.toggle(TurboPhoneScreen.NOTCH_CLEARED_CLASS, cleared);
  }

  private keepLandscape(): void {
    if (!document.fullscreenElement || !TurboPhoneScreen.isPhone()) return;
    const orientation = screen.orientation as unknown as TurboLockableOrientation | undefined;
    orientation?.lock?.("landscape").catch(() => undefined);
  }
}
