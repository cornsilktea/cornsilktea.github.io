"use strict";
/* 아이폰에서 게임 중 화면이 확대되거나 돋보기가 뜨는 것을 막는다(2026-12-26 선생님 요청). 이 파일을 넣으면 저절로 켜진다.
     - 두 번 탭·두 손가락 확대: 사파리는 viewport 의 user-scalable=no 를 따르지 않아서 touch-action 으로 막는다. 밀어서 넘기기는 그대로 된다.
       html·body 에만 주면 스크롤되는 상자 안쪽까지 닿지 않으므로 모든 요소에 준다(:where 라서 게임이 따로 정한 값이 우선). gesturestart 를 막는 것은 이미 확대가 시작된 뒤라 소용없다(시뮬레이터에서 확인).
     - 톡 치고 꾹 눌러 뜨는 돋보기: touchstart 를 막아야만 사라진다. 막으면 click 이 생기지 않으므로, 손가락을 직접 다루는 곳(touch-action:none — 조이스틱·화살표·공격 버튼)에서만 막는다. */
class PhoneTouchGuard {
    static start() {
        if (!/iPhone|iPod/.test(navigator.userAgent))
            return;
        const style = document.createElement("style");
        style.textContent = PhoneTouchGuard.LOOK;
        document.head.appendChild(style);
        window.addEventListener("touchstart", (event) => { if (event.cancelable && PhoneTouchGuard.isHandledByGame(event.target))
            event.preventDefault(); }, { capture: true, passive: false });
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
PhoneTouchGuard.LOOK = ":where(*){touch-action:pan-x pan-y}";
PhoneTouchGuard.start();
