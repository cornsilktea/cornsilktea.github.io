"use strict";
/* 아이폰에서 게임 중 화면이 확대되거나 돋보기가 뜨는 것을 막는다(2026-12-26 선생님 요청). 이 파일을 넣으면 저절로 켜진다.
     - 두 번 탭·두 손가락 확대: 사파리는 viewport 의 user-scalable=no 를 따르지 않아서 touch-action 과 gesturestart 로 막는다. 밀어서 넘기기는 그대로 된다.
     - 톡 치고 꾹 눌러 뜨는 돋보기: touchstart 를 막아야만 사라진다. 막으면 click 이 생기지 않으므로, 손가락을 직접 다루는 곳(touch-action:none — 조이스틱·화살표·공격 버튼)에서만 막는다. */
class PhoneTouchGuard {
    static start() {
        if (!/iPhone|iPod/.test(navigator.userAgent))
            return;
        const style = document.createElement("style");
        style.textContent = PhoneTouchGuard.LOOK;
        document.head.appendChild(style);
        const firm = { capture: true, passive: false };
        window.addEventListener("gesturestart", (event) => event.preventDefault(), firm);
        window.addEventListener("touchstart", (event) => { if (event.cancelable && PhoneTouchGuard.isHandledByGame(event.target))
            event.preventDefault(); }, firm);
    }
    static isHandledByGame(target) {
        for (let element = target instanceof Element ? target : null; element; element = element.parentElement) {
            if (element.matches("button,a,input,textarea,select,label"))
                return false;
            if (getComputedStyle(element).touchAction === "none")
                return true;
        }
        return false;
    }
}
PhoneTouchGuard.LOOK = "html,body{touch-action:pan-x pan-y}";
PhoneTouchGuard.start();
