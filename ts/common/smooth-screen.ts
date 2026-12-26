/* 아이폰 크롬 60프레임(2026-12-26 선생님 요청). 아이폰 크롬은 저전력 모드가 아닌데도 화면 갱신 신호(requestAnimationFrame)를 초당 30번으로 묶는다(사파리는 60).
   제한은 페이지의 주 스레드에만 걸리므로, 박자는 작업자(Worker)의 시계로 받고 그린 그림은 작업자를 거쳐 화면에 올린다.
   (tools/iphone-frame-lab.html 의 5번 방식 — 선생님 아이폰 크롬에서 부드러운 것을 확인)
   쓰는 법: const smooth = SmoothScreen.start();   // 아이폰 크롬이 아니면 null → 하던 대로 그린다
     smooth.surface  — WebGLRenderer 의 canvas 로 넘긴다(화면에 보이지 않음)
     smooth.view     — 화면에 넣을 canvas. 크기는 CSS 로 정한다
     smooth.present() — 한 장을 다 그린 뒤 부른다
     smooth.addLayer() — 위에 겹치는 투명한 2D 캔버스를 하나 더 만든다(30번 이름표·체력 막대). present() 가 모든 층을 같은 순간에 올려서 서로 어긋나지 않는다
   start() 는 window.requestAnimationFrame 을 작업자 박자로 바꾸므로, 그리기 루프는 고치지 않아도 된다.
   글자·버튼(HTML)은 여전히 30번 갱신된다. 주소에 &smooth 를 붙이면 다른 기기에서도 켜고(시험용), &nosmooth 를 붙이면 끈다. */
class SmoothLayer {
  readonly view = document.createElement("canvas");
  readonly surface = new OffscreenCanvas(300, 150);

  constructor(readonly seeThrough: boolean) {}

  get empty(): boolean { return !this.surface.width || !this.surface.height; }
}

class SmoothScreen {
  private static readonly FORCED = /[?&]smooth(?:[=&]|$)/;
  private static readonly REFUSED = /[?&]nosmooth(?:[=&]|$)/;
  private static readonly FAILED_KEY = "smooth_screen_failed_v1";
  private static readonly FIRST_ID = 1e9;
  private static readonly TOO_SOON_MS = 8;
  private static readonly MAX_WAITING = 2;
  private static readonly STUCK_MS = 500;
  private static readonly GIVE_UP_MS = 4000;
  private static readonly WORKER = `
    let next = performance.now();
    const screens = [];
    const beat = () => { postMessage("beat"); next = Math.max(next + 1000 / 60, performance.now()); setTimeout(beat, next - performance.now()); };
    onmessage = event => {
      const { view, seeThrough, pictures } = event.data;
      if (view) { screens.push(view.getContext("bitmaprenderer", { alpha: seeThrough })); if (screens.length === 1) beat(); return; }
      pictures.forEach((picture, index) => screens[index].transferFromImageBitmap(picture)); postMessage("shown");
    };`;

  private readonly base = new SmoothLayer(false);
  readonly view = this.base.view;
  readonly surface = this.base.surface;
  private readonly layers: SmoothLayer[] = [];
  private readonly worker = new Worker(URL.createObjectURL(new Blob([SmoothScreen.WORKER], { type: "text/javascript" })));
  private readonly callbacks = new Map<number, FrameRequestCallback>();
  private lastId = SmoothScreen.FIRST_ID;
  private lastBeat = 0;
  private waiting = 0;
  private lastSent = 0;
  private everShown = false;
  private givingUp = 0;

  static start(): SmoothScreen | null {
    if (!SmoothScreen.wanted() || !SmoothScreen.supported()) return null;
    const screen = new SmoothScreen();
    screen.connect();
    return screen;
  }

  private static wanted(): boolean {
    if (SmoothScreen.REFUSED.test(location.search) || sessionStorage.getItem(SmoothScreen.FAILED_KEY)) return false;
    return SmoothScreen.FORCED.test(location.search) || (/iPhone/.test(navigator.userAgent) && /CriOS/.test(navigator.userAgent));
  }

  private static supported(): boolean {
    if (typeof OffscreenCanvas !== "function" || typeof Worker !== "function" || !HTMLCanvasElement.prototype.transferControlToOffscreen) return false;
    const probe = new OffscreenCanvas(1, 1).getContext("webgl2");
    probe?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!probe;
  }

  addLayer(): SmoothLayer {
    const layer = new SmoothLayer(true);
    this.attach(layer);
    return layer;
  }

  present(): void {
    if (this.layers.some((layer) => layer.empty)) return;
    const pictures = this.layers.map((layer) => layer.surface.transferToImageBitmap());
    this.waiting++;
    this.lastSent = performance.now();
    this.worker.postMessage({ pictures }, pictures);
    if (!this.everShown && !this.givingUp) this.givingUp = window.setTimeout(() => this.giveUp(), SmoothScreen.GIVE_UP_MS);
  }

  private connect(): void {
    const pageCancel = window.cancelAnimationFrame.bind(window);
    this.worker.onmessage = (event: MessageEvent<string>) => { if (event.data === "shown") this.noteShown(); else this.beat(); };
    this.attach(this.base);
    window.requestAnimationFrame = (callback) => { this.callbacks.set(++this.lastId, callback); return this.lastId; };
    window.cancelAnimationFrame = (id) => { if (!this.callbacks.delete(id) && id < SmoothScreen.FIRST_ID) pageCancel(id); };
  }

  private attach(layer: SmoothLayer): void {
    const view = layer.view.transferControlToOffscreen();
    this.layers.push(layer);
    this.worker.postMessage({ view, seeThrough: layer.seeThrough }, [view]);
  }

  private noteShown(): void {
    this.waiting = Math.max(0, this.waiting - 1);
    if (this.everShown) return;
    this.everShown = true;
    window.clearTimeout(this.givingUp);
  }

  private beat(): void {
    const now = performance.now();
    if (document.hidden || now - this.lastBeat < SmoothScreen.TOO_SOON_MS) return;
    if (this.waiting >= SmoothScreen.MAX_WAITING && now - this.lastSent < SmoothScreen.STUCK_MS) return;
    if (now - this.lastSent >= SmoothScreen.STUCK_MS) this.waiting = 0;
    this.lastBeat = now;
    const due = [...this.callbacks.keys()];
    due.forEach((id) => {
      const callback = this.callbacks.get(id);
      if (!callback) return;
      this.callbacks.delete(id);
      try { callback(now); } catch (error) { setTimeout(() => { throw error; }, 0); }
    });
  }

  /* 첫 장이 화면에 오르지 않으면 이 탭에서는 끄고 하던 방식으로 다시 연다 */
  private giveUp(): void {
    if (this.everShown || document.hidden) { this.givingUp = 0; return; }
    sessionStorage.setItem(SmoothScreen.FAILED_KEY, "1");
    location.reload();
  }
}
