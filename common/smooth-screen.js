"use strict";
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
    constructor(seeThrough) {
        this.seeThrough = seeThrough;
        this.view = document.createElement("canvas");
        this.surface = new OffscreenCanvas(300, 150);
    }
    get empty() { return !this.surface.width || !this.surface.height; }
}
class SmoothScreen {
    constructor() {
        this.base = new SmoothLayer(false);
        this.view = this.base.view;
        this.surface = this.base.surface;
        this.layers = [];
        this.worker = new Worker(URL.createObjectURL(new Blob([SmoothScreen.WORKER], { type: "text/javascript" })));
        this.callbacks = new Map();
        this.lastId = SmoothScreen.FIRST_ID;
        this.lastBeat = 0;
        this.waiting = 0;
        this.lastSent = 0;
        this.everShown = false;
        this.givingUp = 0;
    }
    static start() {
        if (!SmoothScreen.wanted() || !SmoothScreen.supported())
            return null;
        const screen = new SmoothScreen();
        screen.connect();
        return screen;
    }
    static wanted() {
        if (SmoothScreen.REFUSED.test(location.search) || sessionStorage.getItem(SmoothScreen.FAILED_KEY))
            return false;
        return SmoothScreen.FORCED.test(location.search) || (/iPhone/.test(navigator.userAgent) && /CriOS/.test(navigator.userAgent));
    }
    static supported() {
        if (typeof OffscreenCanvas !== "function" || typeof Worker !== "function" || !HTMLCanvasElement.prototype.transferControlToOffscreen)
            return false;
        const probe = new OffscreenCanvas(1, 1).getContext("webgl2");
        probe?.getExtension("WEBGL_lose_context")?.loseContext();
        return !!probe;
    }
    addLayer() {
        const layer = new SmoothLayer(true);
        this.attach(layer);
        return layer;
    }
    present() {
        if (this.layers.some((layer) => layer.empty))
            return;
        const pictures = this.layers.map((layer) => layer.surface.transferToImageBitmap());
        this.waiting++;
        this.lastSent = performance.now();
        this.worker.postMessage({ pictures }, pictures);
        if (!this.everShown && !this.givingUp)
            this.givingUp = window.setTimeout(() => this.giveUp(), SmoothScreen.GIVE_UP_MS);
    }
    connect() {
        const pageCancel = window.cancelAnimationFrame.bind(window);
        this.worker.onmessage = (event) => { if (event.data === "shown")
            this.noteShown();
        else
            this.beat(); };
        this.attach(this.base);
        window.requestAnimationFrame = (callback) => { this.callbacks.set(++this.lastId, callback); return this.lastId; };
        window.cancelAnimationFrame = (id) => { if (!this.callbacks.delete(id) && id < SmoothScreen.FIRST_ID)
            pageCancel(id); };
    }
    attach(layer) {
        const view = layer.view.transferControlToOffscreen();
        this.layers.push(layer);
        this.worker.postMessage({ view, seeThrough: layer.seeThrough }, [view]);
    }
    noteShown() {
        this.waiting = Math.max(0, this.waiting - 1);
        if (this.everShown)
            return;
        this.everShown = true;
        window.clearTimeout(this.givingUp);
    }
    beat() {
        const now = performance.now();
        if (document.hidden || now - this.lastBeat < SmoothScreen.TOO_SOON_MS)
            return;
        if (this.waiting >= SmoothScreen.MAX_WAITING && now - this.lastSent < SmoothScreen.STUCK_MS)
            return;
        if (now - this.lastSent >= SmoothScreen.STUCK_MS)
            this.waiting = 0;
        this.lastBeat = now;
        const due = [...this.callbacks.keys()];
        due.forEach((id) => {
            const callback = this.callbacks.get(id);
            if (!callback)
                return;
            this.callbacks.delete(id);
            try {
                callback(now);
            }
            catch (error) {
                setTimeout(() => { throw error; }, 0);
            }
        });
    }
    /* 첫 장이 화면에 오르지 않으면 이 탭에서는 끄고 하던 방식으로 다시 연다 */
    giveUp() {
        if (this.everShown || document.hidden) {
            this.givingUp = 0;
            return;
        }
        sessionStorage.setItem(SmoothScreen.FAILED_KEY, "1");
        location.reload();
    }
}
SmoothScreen.FORCED = /[?&]smooth(?:[=&]|$)/;
SmoothScreen.REFUSED = /[?&]nosmooth(?:[=&]|$)/;
SmoothScreen.FAILED_KEY = "smooth_screen_failed_v1";
SmoothScreen.FIRST_ID = 1e9;
SmoothScreen.TOO_SOON_MS = 8;
SmoothScreen.MAX_WAITING = 2;
SmoothScreen.STUCK_MS = 500;
SmoothScreen.GIVE_UP_MS = 4000;
SmoothScreen.WORKER = `
    let next = performance.now();
    const screens = [];
    const beat = () => { postMessage("beat"); next = Math.max(next + 1000 / 60, performance.now()); setTimeout(beat, next - performance.now()); };
    onmessage = event => {
      const { view, seeThrough, pictures } = event.data;
      if (view) { screens.push(view.getContext("bitmaprenderer", { alpha: seeThrough })); if (screens.length === 1) beat(); return; }
      pictures.forEach((picture, index) => screens[index].transferFromImageBitmap(picture)); postMessage("shown");
    };`;
