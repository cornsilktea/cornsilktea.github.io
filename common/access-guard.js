/* =====================================================================
   수업 자료 접근 가드
   각 수업 자료 HTML의 <head> 맨 앞에 아래 두 줄을 넣어 사용합니다.

     <script src="common/firebase-config.js"></script>
     <script src="common/access-guard.js" data-game="slidecard"></script>

   data-game 값(slug)이 교사용 화면에 등록된 자료 아이디와 같아야 합니다.
   이 두 줄만 넣으면 잠금 확인과 '목록으로' 버튼이 함께 붙습니다.

   잠금 없이 '목록으로' 버튼만 필요한 화면(예: 투표 화면)은
   data-game 없이 common/access-guard.js 한 줄만 넣으면 됩니다.
   ===================================================================== */
(function () {
  "use strict";

  /* ---------- 모든 자료 초당 60장 제한 (2026-11-06 선생님 요청) ----------
     갤럭시탭은 화면을 터치하면 주사율이 90·120Hz 로 올라갑니다. 제한 없이 그 속도를 따라 그리면
     제때 못 끝낸 장이 섞여 간격이 들쭉날쭉해집니다(S9 에서 터치만 해도 최저 30~45, 60Hz 로 두면 60/60).
     이 파일은 모든 자료의 맨 앞에서 실행되므로 여기서 requestAnimationFrame 을 감싸면
     게임마다 고치지 않아도, 앞으로 만드는 게임에도 저절로 적용되고 &fps 표시도 실제로 그린 장수를 셉니다.
     다음 그릴 시각을 1/60초씩 더해 가므로 90Hz 처럼 나누어떨어지지 않는 화면에서도 평균 60장이 됩니다. */
  class FrameRateLimiter {
    constructor(nativeRequest) { this.nativeRequest = nativeRequest; this.pending = new Map(); this.lastId = 0; this.scheduled = false; this.nextDrawAt = 0; }
    isDue(now) {
      if (now < this.nextDrawAt - FrameRateLimiter.EARLY_MS) return false;
      this.nextDrawAt = now - this.nextDrawAt > FrameRateLimiter.TARGET_MS ? now + FrameRateLimiter.TARGET_MS : this.nextDrawAt + FrameRateLimiter.TARGET_MS;
      return true;
    }
    request(callback) { this.lastId++; this.pending.set(this.lastId, callback); this.schedule(); return this.lastId; }
    cancel(id) { this.pending.delete(id); }
    schedule() {
      if (this.scheduled) return;
      this.scheduled = true;
      var limiter = this;
      this.nativeRequest(function (now) { limiter.onNativeFrame(now); });
    }
    onNativeFrame(now) {
      this.scheduled = false;
      if (!this.pending.size) return;
      if (!this.isDue(now)) { this.schedule(); return; }
      var limiter = this, ids = Array.from(this.pending.keys());
      ids.forEach(function (id) {
        var callback = limiter.pending.get(id);
        if (!callback) return;
        limiter.pending.delete(id);
        try { callback(now); } catch (err) { setTimeout(function () { throw err; }, 0); }
      });
    }
  }
  FrameRateLimiter.TARGET_MS = 1000 / 60;
  FrameRateLimiter.EARLY_MS = 2;
  window.PortalFrameRateLimiter = FrameRateLimiter;
  if (typeof window.requestAnimationFrame === "function") {
    var frameLimiter = new FrameRateLimiter(window.requestAnimationFrame.bind(window));
    window.requestAnimationFrame = function (callback) { return frameLimiter.request(callback); };
    window.cancelAnimationFrame = function (id) { frameLimiter.cancel(id); };
  }

  /* ---------- 구형 전자칠판·태블릿 브라우저 대응 ----------
     이 파일은 모든 수업 자료의 <head> 맨 앞에서 실행되므로,
     오래된 브라우저에 없는 기능을 여기서 한 번만 채워 넣습니다.

     ctx.roundRect() 는 2022년 무렵(Chrome 99)에 추가된 기능이라
     구형 기기에는 없습니다. 없으면 캔버스를 그리다 오류가 나서
     화면이 검게(또는 비어) 나옵니다. 없을 때만 같은 동작을 만들어 넣습니다. */
  if (typeof CanvasRenderingContext2D !== "undefined" &&
      !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      if (typeof r === "undefined") { r = 0; }
      if (r && r.length) { r = r[0]; }          /* 배열로 넘어와도 첫 값만 사용 */
      if (typeof r === "object") { r = r.x || 0; }
      var max = Math.min(Math.abs(w), Math.abs(h)) / 2;
      if (r > max) { r = max; }
      if (r < 0) { r = 0; }
      this.moveTo(x + r, y);
      this.lineTo(x + w - r, y);
      this.quadraticCurveTo(x + w, y, x + w, y + r);
      this.lineTo(x + w, y + h - r);
      this.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      this.lineTo(x + r, y + h);
      this.quadraticCurveTo(x, y + h, x, y + h - r);
      this.lineTo(x, y + r);
      this.quadraticCurveTo(x, y, x + r, y);
      this.closePath();
    };
  }

  /* ---------- 태블릿·휴대폰 길게 누르기 대응 ----------
     손가락으로 꾹 누르면 기기가 '글자 복사·선택' 동작으로 받아들여
     복사 풍선이 뜨거나 화면이 파랗게 선택됩니다. 모든 수업 자료에서
     이를 막습니다. 글자를 직접 입력하는 칸(input·textarea 등)은 예외입니다. */
  var touchStyle = document.createElement("style");
  touchStyle.textContent =
    "html,body{-webkit-touch-callout:none;-webkit-user-select:none;-moz-user-select:none;user-select:none;" +
    "-webkit-tap-highlight-color:transparent;}" +
    "input,textarea,select,[contenteditable],[contenteditable] *{-webkit-user-select:text;-moz-user-select:text;user-select:text;}" +
    "img,canvas,svg{-webkit-user-drag:none;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;}";
  (document.head || document.documentElement).appendChild(touchStyle);

  /* 아이폰(iOS 17 이후 사파리)은 user-select:none 을 줘도 캔버스를 꾹 누르면
     글자 선택용 '돋보기(확대 창)'를 띄웁니다. pointerdown 의 preventDefault 로는
     안 막히고, touchstart 에서 preventDefault 를 해야만 막힙니다.
     단 touchstart 를 막으면 그 자리의 click 이 안 생기므로, 게임이 직접 손가락을
     다루겠다고 선언한(touch-action:none) <canvas> 에서만 막습니다. */
  var lastPointerTouch = false;
  window.addEventListener("pointerdown", function (e) {
    lastPointerTouch = (e.pointerType === "touch" || e.pointerType === "pen");
  }, true);
  window.addEventListener("touchstart", function (e) {
    lastPointerTouch = true;
    var t = e.target;
    if (!t || !t.tagName || t.tagName.toLowerCase() !== "canvas") return;
    if (!e.cancelable) return;
    var ta = "";
    try { ta = getComputedStyle(t).touchAction || ""; } catch (err) { ta = ""; }
    if (ta === "none") e.preventDefault();
  }, { capture: true, passive: false });
  /* 손가락·펜으로 길게 눌러 뜨는 메뉴만 막고, 마우스 오른쪽 클릭은 그대로 둡니다. */
  window.addEventListener("contextmenu", function (e) {
    if (!lastPointerTouch) return;
    var t = e.target;
    if (t && t.closest && t.closest("input,textarea,[contenteditable]")) return;
    e.preventDefault();
  }, true);
  window.addEventListener("selectstart", function (e) {
    if (!lastPointerTouch) return;
    var t = e.target;
    if (t && t.closest && t.closest("input,textarea,[contenteditable]")) return;
    e.preventDefault();
  }, true);

  var script = document.currentScript;
  var slug = script ? script.getAttribute("data-game") : null;

  /* 자료 아이디를 바꾼 직후(예: drowing → drawing)에도 화면이 멈추지 않도록,
     새 아이디로 못 찾으면 예전 아이디로 한 번 더 찾아봅니다.
     제어판의 '자료 아이디 정리'를 누르면 이 줄은 더 이상 쓰이지 않습니다. */
  var legacySlug = script ? script.getAttribute("data-game-legacy") : null;

  /* ---------- 학급 ----------
     반마다 링크가 다릅니다: 목록은 index.html?c=1-1, 자료는 6.snakegame.html?c=1-1.
     잠금도 반마다 따로 두므로(제어판 → 반 버튼), 주소의 ?c= 값이 어느 반인지 알려 줍니다.
     게임에서도 window.PORTAL_CLASS 로 읽을 수 있습니다({ id:"1-1", grade:1, cls:1, label:"1학년 1반" } 또는 null).
     배포용 링크(?c=test)는 선생님·지인 테스트용 열한 번째 반입니다: 잠금은 portal/classes/test 를 보고,
     PORTAL_CLASS 는 { id:"test", grade:0, cls:0, label:"일반배포용", test:true } 가 되며
     세계·반 신기록은 등록하지 않습니다(common/world-record.js 가 test 를 보고 막음).
     학생배포용 링크(?c=student)도 똑같이 동작하되 잠금은 portal/classes/student 를 따로 봅니다(student:true 도 붙음).
     테스트서버(?c=testserver)도 같은 식으로 동작하며 잠금은 portal/classes/testserver 를 따로 봅니다(testserver:true 도 붙음, 2026-12-04). */
  var classMatch = /[?&]c=([1-3])-([1-5])(?:&|$)/.exec(location.search);
  var klass = classMatch ? {
    id: classMatch[1] + "-" + classMatch[2],
    grade: parseInt(classMatch[1], 10),
    cls: parseInt(classMatch[2], 10),
    label: classMatch[1] + "학년 " + classMatch[2] + "반"      /* 1학년 1반 */
  } : (/[?&]c=test(?:&|$)/.test(location.search)
    ? { id: "test", grade: 0, cls: 0, label: "일반배포용", test: true }
    : /[?&]c=student(?:&|$)/.test(location.search)
    ? { id: "student", grade: 0, cls: 0, label: "학생배포용", test: true, student: true }
    : /[?&]c=contest(?:&|$)/.test(location.search)
    ? { id: "contest", grade: 0, cls: 0, label: "대회서버", contest: true }
    : /[?&]c=testserver(?:&|$)/.test(location.search)
    ? { id: "testserver", grade: 0, cls: 0, label: "테스트서버", test: true, testserver: true }
    : /[?&]c=teacher(?:&|$)/.test(location.search)
    ? { id: "teacher", grade: 0, cls: 0, label: "교사용", test: true, teacher: true }
    : /[?&]c=watch(?:&|$)/.test(location.search)
    ? { id: "watch", grade: 0, cls: 0, label: "다시보기 공유", test: true, watch: true }
    : null);
  /* 교사용 링크(?c=teacher, 2026-12-12): 제어판에서 30번 다시보기를 열 때 쓴다. 배포용(?c=test) 주소가 선생님 화면에 드러나
     학생에게 알려지지 않도록 따로 두었다. 잠금 값(portal/classes)은 보지 않고, 로그인한 계정이 선생님 계정일 때만 열린다.
     학생이 이 주소를 알아도 로그인 뒤 막힌다. 기록 등록은 배포용처럼 막는다(test:true). 선생님 uid 는 account-login.ts 의 ADMIN_UIDS 와 같다. */
  var TEACHER_UIDS = ["use16pcii5RbEATuPtWhRDArmoj2", "HFcjiyXAl1YWzm3AyrZmzo4uMdG3"];
  /* 공유 링크(?c=watch&share=열쇠, 2027-01-01): 선생님이 제어판에서 고른 30번 다시보기 한 판만 로그인 없이 보여 준다.
     잠금 값은 보지 않고, 30번이면서 share= 가 있을 때만 열린다. 그 밖의 자료에 ?c=watch 를 붙이면 잠긴다.
     화면은 다시보기만 나오고 시작 화면·방은 가려진다(30.team-battle-shared-replay.ts 의 SharedReplayCurtain). */
  window.PORTAL_CLASS = klass;
  /* 대회서버(?c=contest)에서 들어온 자료는 반 목록이 아니라 대회서버 화면(contest.html)으로 돌아갑니다 */
  var homeHref = !klass ? "index.html"
    : klass.contest ? "contest.html"
    : "index.html?c=" + klass.id;

  /* ---------- 구글 로그인 ----------
     반별 링크와 대회서버는 학교 구글 계정으로 로그인해야 자료가 열립니다(배포용·학생배포용은 로그인 없음).
     로그인 화면과 계정 정보(window.PORTAL_USER)는 common/account-login.js 가 맡고, 이 가드는 그 파일을 불러온 뒤
     로그인이 끝날 때까지 잠금 확인을 미룹니다(로그인하면 "portal-user-changed" 이벤트로 이어 감).
     file:// 미리보기는 common/account-login.js 가 알아서 건너뜁니다. */
  var loginRequired = !!klass && (!klass.test || !!klass.teacher);
  var loginScript = null;
  /* 40번(동마의 숲) 배포용 링크는 로그인을 요구하지 않지만 익명 계정이 필요해서 같은 파일을 불러온다(2026-10-30) */
  var guestLink = !!script && script.getAttribute("data-game") === "dongmaforest" && /[?&]c=test(?:&|$)/.test(location.search);
  if ((loginRequired || guestLink) && script && script.src) {
    loginScript = document.createElement("script");
    loginScript.charset = "utf-8";
    loginScript.src = script.src.replace("common/access-guard.js", "common/account-login.js");
    (document.head || document.documentElement).appendChild(loginScript);
  }

  /* ---------- Firebase 사용량 재기 ----------
     common/usage-meter.js 가 이 쪽 이후의 Firebase 요청·웹소켓 바이트를 세어 판이 끝날 때(portal-round-end 이벤트)
     usageDaily/<날짜>/<자료> 에 더한다. 제어판 '사용량' 탭에서 본다. 처음 요청부터 세도록 동기로 불러온다. */
  if (script && script.src && slug && document.readyState === "loading") {
    document.write('<script charset="utf-8" src="' + script.src.replace("common/access-guard.js", "common/usage-meter.js") + '"><\/script>');
  }

  /* 버튼이 화면 배경에서 튀지 않게, 뒤 배경이 밝으면 옅은 어두운 판·어두운 글씨,
     어두우면 옅은 밝은 판·밝은 글씨로 칠합니다. 배경을 못 알아내면 어두운 쪽으로 봅니다. */
  function pageBackgroundIsLight() {
    var els = [document.body, document.documentElement];
    for (var i = 0; i < els.length; i++) {
      var m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(getComputedStyle(els[i]).backgroundColor || "");
      if (!m || (m[4] !== undefined && +m[4] < 0.5)) continue;
      return (0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3]) / 255 > 0.6;
    }
    return false;
  }
  /* 글꼴마다 글자 위아래 여백이 달라 가운데 맞춘 글씨가 위로 쏠려 보이므로,
     한글 글자 잉크의 중심을 재서 글자 칸을 버튼 한가운데로 옮깁니다.
     화살표는 글꼴 대신 그림(svg)으로 그려 다른 글꼴이 줄 높이를 흔들지 못하게 합니다. */
  function centerHomeLabel(label) {
    try {
      var cs = getComputedStyle(label), size = parseFloat(cs.fontSize);
      var c = document.createElement("canvas").getContext("2d");
      c.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
      var m = c.measureText(label.textContent);
      if (m.fontBoundingBoxAscent === undefined || m.actualBoundingBoxAscent === undefined) return;
      var baseline = (size - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
      label.style.top = (size / 2 - (baseline - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2)) + "px";
    } catch (e) {}
  }
  function paintHomeButton(home) {
    centerHomeLabel(home.querySelector("span"));
    var light = pageBackgroundIsLight();
    home.style.background = light ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.14)";
    home.style.color = light ? "rgba(27,43,32,0.78)" : "rgba(255,255,255,0.86)";
    home.style.border = "1px solid " + (light ? "rgba(0,0,0,0.10)" : "rgba(255,255,255,0.18)");
  }

  /* ---------- 목록으로 돌아가는 버튼 ----------
     학생 기기는 전체화면으로 열려 있어 브라우저 뒤로가기가 없습니다.
     그래서 모든 수업 자료 화면 왼쪽 위에 목록으로 가는 버튼을 띄웁니다. */
  /* 2026-11-03 선생님 요청: '목록으로' 버튼은 모든 자료에서 띄우지 않는다(화면 위쪽을 쓰도록). 나가기는 각 자료의 자체 버튼을 쓴다. */
  function addHomeButton() {
    if (true) return;
    if (document.querySelector("[data-guard-home]")) return;

    /* 자료 화면을 가리지 않도록 본문 위쪽에 자리를 만들고, 그 자리에 버튼을 띄웁니다. */
    var space = document.createElement("style");
    space.textContent =
      "body{padding-top:calc(46px + env(safe-area-inset-top, 0px)) !important;}" +
      "[data-guard-home]{display:inline-flex;}";
    (document.head || document.documentElement).appendChild(space);

    var home = document.createElement("a");
    home.setAttribute("data-guard-home", "1");
    home.href = homeHref;
    var arrow = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    arrow.setAttribute("width", "14"); arrow.setAttribute("height", "10"); arrow.setAttribute("viewBox", "0 0 14 10");
    arrow.setAttribute("aria-hidden", "true"); arrow.style.cssText = "flex:none;display:block";
    var shaft = document.createElementNS("http://www.w3.org/2000/svg", "path");
    shaft.setAttribute("d", "M13 5H2M5.5 1.5L2 5l3.5 3.5"); shaft.setAttribute("fill", "none");
    shaft.setAttribute("stroke", "currentColor"); shaft.setAttribute("stroke-width", "1.7");
    shaft.setAttribute("stroke-linecap", "round"); shaft.setAttribute("stroke-linejoin", "round");
    arrow.appendChild(shaft);
    var label = document.createElement("span");
    label.textContent = "목록으로";   /* 목록으로 */
    label.style.cssText = "position:relative;display:block;line-height:1";
    home.appendChild(arrow); home.appendChild(label);
    home.style.cssText = [
      "position:fixed",
      "top:calc(8px + env(safe-area-inset-top, 0px))",
      "left:10px",
      "z-index:2147483000",
      "align-items:center",
      "justify-content:center",
      "height:32px",
      "padding:0 12px",
      "gap:5px",
      "box-sizing:border-box",
      "border-radius:6px",
      "font-size:13px",
      "font-weight:600",
      "line-height:1",
      "text-decoration:none",
      "-webkit-tap-highlight-color:transparent",
      "font-family:'Nanum Gothic','Malgun Gothic','맑은 고딕',sans-serif"
    ].join(";");
    paintHomeButton(home);
    window.addEventListener("load", function () { paintHomeButton(home); setTimeout(function () { paintHomeButton(home); }, 1200); });
    document.body.appendChild(home);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { paintHomeButton(home); });
  }

  /* 저작권 표시는 게임 화면을 가리지 않도록 여기서 붙이지 않습니다.
     반 선택·구조도·리스트 보기(index.html)와 제어판(admin.html)에만 있습니다. */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", addHomeButton);
  } else {
    addHomeButton();
  }

  /* ---------- 주소 끝에 ?fps (또는 &fps) 를 붙이면 초당 화면 수 표시 ----------
     학생 태블릿에서 자료가 부드럽게 도는지 수업 전에 확인하려고 둡니다.
     1초 평균과 그 1초 동안 가장 느렸던 순간을 함께 보여 줍니다.
     30 아래로 자주 떨어지면 그 기기에서는 버벅인다고 느낍니다. */
  /* 일반배포용 주소(?c=test)는 &fps 를 붙이지 않아도 항상 보여 줍니다(2026-11-07 선생님 요청). 다른 반 주소는 &fps 가 있어야 합니다. */
  /* 표시 코드는 common/fps-meter.js 의 PortalFpsMeter 에 있습니다(교실 서버 화면의 "FPS, PING" 과 함께 씁니다, 2026-11-30). */
  if ((/[?&]fps(?:[=&]|$)/.test(location.search) || /^\?c=(?:test|testserver)(?:&|$)/.test(location.search)) && script && script.src) {
    var fpsScript = document.createElement("script");
    fpsScript.charset = "utf-8";
    fpsScript.src = script.src.replace("common/access-guard.js", "common/fps-meter.js");
    fpsScript.setAttribute("data-fps-meter-script", "");
    (document.head || document.documentElement).appendChild(fpsScript);
  }

  /* data-game 이 없으면 잠금 확인은 하지 않고 버튼만 붙입니다. */
  if (!slug) return;

  /* 인터넷 주소로 열었을 때만 잠금을 검사합니다.
     (내 컴퓨터에서 파일을 직접 열어보는 file:// 미리보기는 그대로 실행) */
  if (location.protocol !== "http:" && location.protocol !== "https:") return;

  var cfg = window.PORTAL_CONFIG || {};
  var POLL = (cfg.POLL_SECONDS || 10) * 1000;

  /* data-lan 이 붙은 자료(30번)는 반 값을 통째로 읽어, 같은 요청으로 교실 서버 알림(_lan)까지 받습니다(요청 수는 같음, 2026-11-30). */
  var wantsLanNotice = !!script && script.hasAttribute("data-lan");
  function readOpen(read, id) {
    if (!wantsLanNotice) return read("classes/" + klass.id + "/" + id);
    return read("classes/" + klass.id).then(function (values) {
      window.PORTAL_LAN = (values && values._lan) || null;
      document.dispatchEvent(new CustomEvent("portal-lan"));
      return !!values && values[id] === true;
    });
  }

  var locked = true;          /* 판정 전에는 무조건 잠금 */
  var played = false;         /* 한 번이라도 자료가 열렸는지 */
  var overlay = null;
  var keepAlive = null;

  /* ---------- 화면 가리기 ---------- */
  var hideStyle = document.createElement("style");
  hideStyle.textContent = "body{visibility:hidden !important}";
  (document.head || document.documentElement).appendChild(hideStyle);

  function makeOverlay() {
    if (overlay && overlay.isConnected) return overlay;
    overlay = document.createElement("div");
    overlay.setAttribute("data-guard", "1");
    overlay.style.cssText = [
      "position:fixed", "top:0; right:0; bottom:0; left:0", "z-index:2147483647",
      "display:flex", "flex-direction:column",
      "align-items:center", "justify-content:center", "gap:14px",
      "background:#F4F6F1", "color:#1B2B20", "text-align:center",
      "padding:24px", "visibility:visible",
      "font-family:'Nanum Gothic','Malgun Gothic','맑은 고딕',sans-serif"
    ].join(";");
    document.documentElement.appendChild(overlay);
    return overlay;
  }

  function paint(icon, title, desc, showHome) {
    var el = makeOverlay();
    el.innerHTML = "";
    var box = document.createElement("div");
    box.style.cssText = "background:#fff;border:1px solid #C9D2C3;border-radius:4px;" +
      "padding:28px 24px;max-width:360px;width:100%";
    box.appendChild(txt("div", icon, "font-size:40px;line-height:1;margin-bottom:12px"));
    box.appendChild(txt("p", title, "font-size:18px;font-weight:600;margin:0 0 6px"));
    box.appendChild(txt("p", desc, "font-size:14px;color:#5B6B5E;margin:0;line-height:1.6"));
    if (showHome) {
      var a = document.createElement("a");
      a.href = homeHref;
      a.textContent = "목록으로 돌아가기";
      a.style.cssText = "display:block;margin-top:18px;padding:10px 14px;border:1.5px solid #24402F;" +
        "border-radius:4px;text-decoration:none;color:#1B2B20;font-size:14px;background:#fff";
      box.appendChild(a);
    }
    el.appendChild(box);
  }

  function txt(tag, text, css) {
    var n = document.createElement(tag);
    n.textContent = text;
    n.style.cssText = css;
    return n;
  }

  /* ---------- 잠금/해제 ---------- */
  function lock(icon, title, desc) {
    locked = true;
    if (!hideStyle.isConnected) (document.head || document.documentElement).appendChild(hideStyle);
    paint(icon, title, desc, true);
    if (!keepAlive) keepAlive = setInterval(function () {
      if (!locked) return;
      if (!hideStyle.isConnected) (document.head || document.documentElement).appendChild(hideStyle);
      if (!overlay || !overlay.isConnected) paint(icon, title, desc, true);
    }, 1000);
  }

  function unlock() {
    locked = false;
    played = true;
    if (keepAlive) { clearInterval(keepAlive); keepAlive = null; }
    if (hideStyle.isConnected) hideStyle.remove();
    if (overlay && overlay.isConnected) overlay.remove();
    overlay = null;
  }

  /* 잠긴 동안에는 키보드 입력이 자료에 닿지 않게 막습니다. */
  ["keydown", "keypress", "keyup"].forEach(function (type) {
    window.addEventListener(type, function (e) {
      if (locked) { e.stopImmediatePropagation(); e.preventDefault(); }
    }, true);
  });

  /* ---------- 상태 확인 ----------
     잠금은 반마다 따로입니다: portal/classes/<반>/<자료> 가 true 일 때만 열립니다.
     자료 정보(games/<자료>)는 제목을 맞추고 등록 여부를 확인하는 데만 쓰므로 처음 한 번만 읽습니다. */
  var gameId = null;          /* 실제로 등록된 자료 아이디(예전 아이디로 찾았으면 그 이름) */

  function check() {
    if (loginRequired && !window.PORTAL_USER) return;
    if (!cfg.isReady || !cfg.isReady()) {
      lock("🔧", "설정이 아직 끝나지 않았어요",
           "common/firebase-config.js 에 주소와 키를 넣어야 수업 자료를 열 수 있습니다.");
      return;
    }
    if (!klass) {
      lock("🏫", "학년·반이 정해지지 않았어요",
           "전자칠판의 QR 코드를 찍거나, 목록 화면에서 우리 반을 고른 뒤 들어와 주세요.");
      return;
    }
    if (klass.teacher) {
      if (TEACHER_UIDS.indexOf(window.PORTAL_USER.uid) >= 0) unlock();
      else lock("🔒", "선생님 계정만 열 수 있는 주소예요",
                "우리 반 링크로 들어와 주세요.");
      return;
    }
    if (klass.watch) {
      if (slug === "teambattle" && /[?&]share=[^&]/.test(location.search)) unlock();
      else lock("🔒", "다시보기 공유 전용 주소예요", "받은 공유 링크를 그대로 열어 주세요.");
      return;
    }
    function read(path) {
      return fetch(cfg.dbPath(path), { cache: "no-store" })
        .then(function (r) {
          if (!r.ok) throw new Error(r.status);
          return r.json();
        });
    }

    var meta = gameId
      ? Promise.resolve(gameId)
      : read("games/" + slug)
          .then(function (game) {
            if (game) return { id: slug, game: game };
            if (!legacySlug) return null;
            return read("games/" + legacySlug).then(function (g2) { return g2 ? { id: legacySlug, game: g2 } : null; });
          })
          .then(function (found) {
            if (!found) return null;
            var game = found.game;
            /* 탭 제목과 브라우저 공유 제목은 제어판에서 적은 제목을 따릅니다.
               (카카오톡 등 링크 미리보기는 파일 안의 <title>을 읽으므로
                링크제목맞추기.ps1 로 따로 맞춥니다.) */
            if (game.title && document.title !== game.title) {
              document.title = game.title;
              var og = document.querySelector("meta[property=\"og:title\"]");
              if (og) og.setAttribute("content", game.title);
            }
            gameId = found.id;
            return gameId;
          });

    meta
      .then(function (id) {
        if (!id) {
          lock("🔒", "아직 등록되지 않은 자료예요",
               "선생님 화면에서 이 자료를 등록하면 열립니다.");
          return null;
        }
        return readOpen(read, id).then(function (open) {
          if (open === true) {
            unlock();
          } else if (played) {
            lock("✋", "선생님이 종료했어요",
                 "지금은 계속할 수 없어요. 다시 열리면 이어서 할 수 있어요.");
          } else {
            lock("🔒", klass.label + "은 아직 열리지 않았어요",
                 "수업 시간에 선생님이 열어주면 바로 시작할 수 있어요.");
          }
        });
      })
      .catch(function () {
        lock("📡", "연결을 확인하는 중이에요",
             "인터넷 연결을 확인해 주세요. 연결되면 자동으로 열립니다.");
      });
  }

  if (loginScript) {
    loginScript.onerror = function () {
      lock("📡", "로그인 도구를 불러오지 못했어요", "인터넷 연결을 확인하고 다시 열어 주세요.");
    };
  }
  document.addEventListener("portal-user-changed", check);

  check();
  setInterval(check, POLL);
})();
