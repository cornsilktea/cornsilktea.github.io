/* 전체화면을 켜 두고, 오른쪽 위에 확대/축소 버튼(글씨 없는 작은 정사각형)을 다는 공용 모듈.
   쓰는 법: <script charset="utf-8" src="common/fullscreen-keeper.js?v=…" data-watch data-make-room="#btnLeave, #hudRight"></script>
     data-watch      : 바로 시작한다. 없으면 게임이 new FullscreenKeeper(document).watch() 로 시작한다(30·32·45번).
     data-make-room  : 화면 오른쪽 위 구석에 있던 게임 버튼·HUD. 버튼 자리만큼 왼쪽으로 비켜 준다.
   브라우저는 사용자가 누른 순간에만 전체화면을 허용하므로, 터치는 손을 뗄 때마다(전체화면이 아닐 때) 다시 요청한다.
   예전에는 3번 실패하면 새로고침할 때까지 포기해서 일부 태블릿이 계속 작은 화면으로 남았다(2026-12-26).
   지금은 포기하지 않는다. 연달아 실패하면 잠깐 쉬었다가 다음 터치에 다시 요청하고, 버튼은 쉬는 중에도 바로 요청한다.
   축소 버튼으로 직접 끄면 다시 확대 버튼을 누를 때까지 저절로 켜지 않는다.
   마우스는 저절로 켜지 않는다(버튼이나 F11). 전체화면을 지원하지 않는 브라우저(아이폰)에는 버튼도 나오지 않는다. */
class FullscreenKeeper {
  private static readonly FAILS_BEFORE_REST = 3;
  private static readonly REST_MS = 3000;
  private static readonly ANSWER_WAIT_MS = 1500;
  private static readonly SILENT_PAGE = /[?&](test|sim)(&|$)/;
  private static readonly TAG = document.currentScript;

  private failsInRow = 0;
  private restUntil = 0;
  private askedAt = -Infinity;
  private closedByUser = false;
  private button: FullscreenButton | null = null;

  constructor(private readonly doc: Document) {}

  static startFromTag(): void {
    if (FullscreenKeeper.TAG?.hasAttribute("data-watch") && !FullscreenKeeper.SILENT_PAGE.test(location.search)) new FullscreenKeeper(document).watch();
  }

  supported(): boolean {
    return !!this.doc.documentElement.requestFullscreen && this.doc.fullscreenEnabled !== false;
  }

  isOn(): boolean {
    return !!this.doc.fullscreenElement;
  }

  watch(): void {
    if (!this.supported()) return;
    this.doc.addEventListener("pointerup", (event) => this.onRelease(event), true);
    this.button = new FullscreenButton(this.doc, FullscreenKeeper.TAG?.getAttribute("data-make-room") || "", () => this.toggle());
    this.button.mount();
    this.doc.addEventListener("fullscreenchange", () => this.button?.show(this.isOn()));
  }

  enter(): void {
    if (this.isOn() || !this.supported() || performance.now() - this.askedAt < FullscreenKeeper.ANSWER_WAIT_MS) return;
    this.askedAt = performance.now();
    this.ask().then(() => this.onAnswer(true), () => this.onAnswer(false));
  }

  toggle(): void {
    this.closedByUser = this.isOn();
    if (this.closedByUser) this.doc.exitFullscreen().catch(() => undefined);
    else this.enter();
  }

  private async ask(): Promise<void> {
    await this.doc.documentElement.requestFullscreen({ navigationUI: "hide" });
  }

  private onAnswer(entered: boolean): void {
    this.askedAt = -Infinity;
    this.failsInRow = entered ? 0 : this.failsInRow + 1;
    this.restUntil = this.failsInRow >= FullscreenKeeper.FAILS_BEFORE_REST ? performance.now() + FullscreenKeeper.REST_MS : 0;
  }

  private onRelease(event: PointerEvent): void {
    if (event.pointerType === "mouse" || this.closedByUser || this.button?.contains(event.target) || performance.now() < this.restUntil) return;
    this.enter();
  }
}

class FullscreenButton {
  private static readonly SIZE_PX = 32;
  private static readonly EDGE_PX = 8;
  private static readonly EXPAND = "M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4";
  private static readonly SHRINK = "M6 2v4H2M14 6h-4V2M10 14v-4h4M2 10h4v4";
  /* 랜덤 매칭 대기실의 나가기 버튼은 여러 게임이 같이 쓰므로 게임마다 적지 않는다 */
  private static readonly SHARED_CORNER = ".mk-leave";
  /* 버튼을 누른 것이 게임의 공격·시점 조작으로 전해지지 않게 한다 */
  private static readonly KEPT_EVENTS: readonly string[] = ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click", "dblclick"];

  private readonly element: HTMLButtonElement;
  private readonly shape: SVGPathElement;

  constructor(private readonly doc: Document, private readonly corner: string, private readonly onPress: () => void) {
    this.element = doc.createElement("button");
    this.shape = doc.createElementNS("http://www.w3.org/2000/svg", "path");
  }

  mount(): void {
    const icon = this.doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 16 16");
    icon.setAttribute("aria-hidden", "true");
    icon.appendChild(this.shape);
    this.element.type = "button";
    this.element.tabIndex = -1;
    this.element.setAttribute("data-fullscreen-button", "");
    this.element.appendChild(icon);
    FullscreenButton.KEPT_EVENTS.forEach((name) => this.element.addEventListener(name, (event) => event.stopPropagation()));
    this.element.addEventListener("click", () => { this.element.blur(); this.onPress(); });
    this.show(!!this.doc.fullscreenElement);
    if (this.doc.body) this.place();
    else this.doc.addEventListener("DOMContentLoaded", () => this.place());
  }

  show(isOn: boolean): void {
    this.shape.setAttribute("d", isOn ? FullscreenButton.SHRINK : FullscreenButton.EXPAND);
    this.element.setAttribute("aria-label", isOn ? "전체화면 끄기" : "전체화면 켜기");
  }

  contains(target: EventTarget | null): boolean {
    return target instanceof Node && this.element.contains(target);
  }

  private place(): void {
    const style = this.doc.createElement("style");
    style.textContent = this.look() + this.roomForCorner();
    this.doc.head.appendChild(style);
    this.doc.body.appendChild(this.element);
  }

  private look(): string {
    const { SIZE_PX, EDGE_PX } = FullscreenButton;
    return `[data-fullscreen-button]{position:fixed;top:calc(${EDGE_PX}px + env(safe-area-inset-top,0px));right:calc(${EDGE_PX}px + env(safe-area-inset-right,0px));`
      + `z-index:2147481000;display:flex;align-items:center;justify-content:center;width:${SIZE_PX}px;height:${SIZE_PX}px;min-width:0;min-height:0;margin:0;padding:0;box-sizing:border-box;`
      + "border:1px solid rgba(255,255,255,.28);border-radius:6px;background:rgba(14,20,17,.62);color:#fff;cursor:pointer;pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent}"
      + "[data-fullscreen-button] svg{display:block;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}";
  }

  private roomForCorner(): string {
    const selectors = [this.corner, FullscreenButton.SHARED_CORNER].filter(Boolean).join(",");
    return `${selectors}{margin-right:${FullscreenButton.SIZE_PX + FullscreenButton.EDGE_PX}px !important}`;
  }
}

FullscreenKeeper.startFromTag();
