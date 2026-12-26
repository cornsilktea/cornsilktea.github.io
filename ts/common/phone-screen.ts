/* 휴대폰 화면 맞춤(2026-12-26, 24·30번). 게임 그림(캔버스) 크기를 실제로 보이는 크기에 맞춘다.
   아이폰은 휴대폰을 돌린 직후 innerWidth 가 세로 값으로 남아 그림이 작게 나온다. 그래서 캔버스가 실제로 차지한 크기를 쓰고, 그 크기가 바뀔 때마다 알린다.
   쓰는 법: new PhoneScreen(캔버스, 크기를_다시_맞추는_함수). 캔버스는 CSS 로 화면 전체(width·height 100%)를 차지해야 한다.
     - <html> 에 붙는 이름: phone(휴대폰), notchCleared(브라우저가 이미 노치를 비켜 준 화면 — 좌우 여백을 또 두지 않는다)
     - 안드로이드는 전체화면이 되면 가로로 고정한다. */
interface LockableOrientation { lock?(orientation: string): Promise<void> }

class PhoneScreen {
  static readonly SHORT_SIDE_PX = 500;
  static readonly NOTCH_PX = 50;
  static readonly PHONE_CLASS = "phone";
  static readonly NOTCH_CLEARED_CLASS = "notchCleared";

  constructor(canvas: HTMLElement, private readonly onResize: () => void) {
    document.documentElement.classList.toggle(PhoneScreen.PHONE_CLASS, PhoneScreen.isPhone());
    this.markNotch();
    document.addEventListener("fullscreenchange", () => this.keepLandscape());
    if (!window.ResizeObserver) return;
    const watcher = new ResizeObserver(() => { this.markNotch(); this.onResize(); });
    watcher.observe(document.documentElement);
    watcher.observe(canvas);
  }

  static isPhone(): boolean {
    return navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < PhoneScreen.SHORT_SIDE_PX;
  }

  static sizeOf(canvas: HTMLElement): { width: number; height: number } {
    if (!PhoneScreen.isPhone()) return { width: window.innerWidth, height: window.innerHeight };
    return { width: canvas.clientWidth || window.innerWidth, height: canvas.clientHeight || window.innerHeight };
  }

  private markNotch(): void {
    const wide = document.documentElement.clientWidth, longSide = Math.max(screen.width, screen.height);
    const cleared = PhoneScreen.isPhone() && wide > PhoneScreen.SHORT_SIDE_PX && wide <= longSide - PhoneScreen.NOTCH_PX;
    document.documentElement.classList.toggle(PhoneScreen.NOTCH_CLEARED_CLASS, cleared);
  }

  private keepLandscape(): void {
    if (!document.fullscreenElement || !PhoneScreen.isPhone()) return;
    const orientation = screen.orientation as unknown as LockableOrientation | undefined;
    orientation?.lock?.("landscape").catch(() => undefined);
  }
}
