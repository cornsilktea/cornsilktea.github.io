"use strict";
/* 아이폰용 전체화면 안내. 아이폰 사파리에는 웹페이지를 전체화면으로 바꾸는 기능이 없어서(fullscreen-keeper.js 의 버튼도 나오지 않는다)
   같은 자리에 같은 모양의 버튼을 달고, 누르면 "홈 화면에 추가"하는 방법을 보여 준다. 홈 화면 아이콘으로 열면 주소창 없이 화면 전체로 열린다(2026-12-26).
   쓰는 법: <script charset="utf-8" src="common/home-screen-guide.js?v=…"></script> 를 <head> 에 넣고, 저절로 시작한다.
     - 전체화면을 지원하는 기기(안드로이드·PC·아이패드)와 이미 홈 화면 아이콘으로 연 화면에서는 아무것도 하지 않는다.
     - 안내를 열 때 window 에 "home-guide-open" 을 보낸다. 게임이 멈출 때 쓴다. */
class HomeScreenGuide {
    constructor() {
        this.button = document.createElement("button");
        this.panel = document.createElement("div");
    }
    static start() {
        if (!HomeScreenGuide.needed())
            return;
        const guide = new HomeScreenGuide();
        if (document.body)
            guide.mount();
        else
            document.addEventListener("DOMContentLoaded", () => guide.mount());
    }
    static needed() {
        const openedAsApp = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
        return /iPhone|iPod/.test(navigator.userAgent) && !document.documentElement.requestFullscreen && !openedAsApp;
    }
    mount() {
        const style = document.createElement("style");
        style.textContent = HomeScreenGuide.look();
        document.head.appendChild(style);
        this.button.type = "button";
        this.button.setAttribute("data-fullscreen-button", "");
        this.button.setAttribute("aria-label", "전체화면으로 하는 방법");
        this.button.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${HomeScreenGuide.EXPAND}"/></svg>`;
        this.panel.setAttribute("data-home-guide", "");
        this.panel.hidden = true;
        this.panel.innerHTML = `<section><h2>아이폰에서 전체화면으로 하기</h2><ol>${HomeScreenGuide.STEPS.map((step) => `<li>${step}</li>`).join("")}</ol><button type="button">확인</button></section>`;
        this.button.addEventListener("click", () => this.show(true));
        this.panel.querySelector("button")?.addEventListener("click", () => this.show(false));
        [this.button, this.panel].forEach((element) => HomeScreenGuide.KEPT_EVENTS.forEach((name) => element.addEventListener(name, (event) => event.stopPropagation())));
        document.body.append(this.button, this.panel);
    }
    show(open) {
        if (this.panel.hidden === !open)
            return;
        this.panel.hidden = !open;
        if (open)
            window.dispatchEvent(new Event(HomeScreenGuide.OPEN_EVENT));
    }
    static look() {
        return "[data-fullscreen-button]{position:fixed;top:calc(8px + env(safe-area-inset-top,0px));right:calc(8px + env(safe-area-inset-right,0px));z-index:2147481000;display:flex;align-items:center;justify-content:center;"
            + "width:32px;height:32px;margin:0;padding:0;box-sizing:border-box;border:1px solid rgba(255,255,255,.28);border-radius:6px;background:rgba(14,20,17,.62);color:#fff;touch-action:manipulation;-webkit-tap-highlight-color:transparent}"
            + "[data-fullscreen-button] svg{display:block;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}"
            + "[data-home-guide]{position:fixed;inset:0;z-index:2147481001;display:flex;align-items:center;justify-content:center;background:rgba(8,10,18,.94)}"
            + "[data-home-guide][hidden]{display:none}"
            + "[data-home-guide] section{width:290px;padding:14px 16px 16px;border-radius:12px;border-top:3px solid #D97B4F;background:rgba(18,22,32,.97);color:#fff;font-family:\"Nanum Gothic\",\"Malgun Gothic\",sans-serif;text-align:left}"
            + "[data-home-guide] h2{margin:0 0 8px;font-size:18px;color:#fff}[data-home-guide] ol{margin:0 0 12px;padding-left:22px;font-size:15px;line-height:1.9}"
            + "[data-home-guide] section button{display:block;width:100%;height:44px;border:0;border-radius:8px;background:#D97B4F;color:#fff;font:800 16px \"Nanum Gothic\",\"Malgun Gothic\",sans-serif}";
    }
}
HomeScreenGuide.OPEN_EVENT = "home-guide-open";
HomeScreenGuide.EXPAND = "M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4";
HomeScreenGuide.STEPS = ["사파리의 <b>공유</b> 버튼을 눌러요.", "<b>홈 화면에 추가</b>를 눌러요.", "홈 화면에 생긴 아이콘으로 열어요."];
/* 버튼과 안내를 누른 것이 게임 조작으로 전해지지 않게 한다 */
HomeScreenGuide.KEPT_EVENTS = ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click", "dblclick"];
HomeScreenGuide.start();
