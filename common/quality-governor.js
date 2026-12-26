/* =====================================================================
   화질 자동 조절 (3D 자료 공용)  —  14·24·25·31번이 따로 갖고 있던 adaptQuality 를 한 곳으로 모은 것

   학생 기기(갤럭시탭 S7 등)에서 게임 중 프레임이 오래 느리면 화질 단계를 하나씩 낮춘다.

   사용법
     <script charset="utf-8" src="common/quality-governor.js"></script>
     const QG = QualityGovernor({
       steps: [ ...단계 함수... ],      // 앞에서부터 시도. 함수는 "낮췄으면 true, 더 낮출 게 없으면 false" 를 돌려준다.
                                        // true 를 돌려주는 동안 같은 단계가 반복된다(배율을 0.25씩 내리는 식).
       storageKey: "turbolap_quality_v1",  // 있으면 내린 횟수를 기기에 저장(없으면 저장 안 함)
       isPlaying: () => state === "race",  // 이 때만 프레임을 센다(생략하면 항상)
       slowSec: 0.022, slowLimit: 90        // 한 프레임이 slowSec 보다 느린 횟수가 slowLimit 을 넘으면 한 단계 내림
     });
     relaxOnRestore: 1                    // restore 때 저장된 횟수에서 이만큼 덜 내려 시작(일시적 렉으로 화질이 영영 고정되는 것을 막음, 기본 0)
     QG.restore(최소횟수?)  // 저장된 횟수만큼(또는 최소횟수만큼) 미리 내려 두고 시작 — 장면이 만들어진 뒤에 부른다
     QG.update(프레임초)      // 매 프레임 호출
     QG.lower()              // 즉시 한 단계 내림(내렸으면 true)

   아이폰·아이패드의 저전력 모드(2026-12-26): 이때는 브라우저가 화면을 초당 30번으로 묶어서, 화질을 아무리 낮춰도 빨라지지 않는다.
     30프레임에 고르게 묶여 있고 그보다 빠른 화면이 한 번도 없었으면(AppleFrameCap) 느린 것으로 세지 않는다.
     예전에 잘못 내려 저장된 단계가 남지 않게 애플 기기는 저장 이름도 따로 쓴다. 안드로이드·윈도우는 그대로다.

   한 장 건너뛰기 확인(2026-12-26, 아이폰·아이패드만): 달리는 중 뜨거워지면 iOS 가 도중에 30프레임으로 묶기도 해서, 위 판별만으로는 부족하다.
     게임이 매 프레임 update 다음에 QG.skipsDraw() 를 부르고 true 면 그 장은 그리지 않는다(부르는 게임만 이 확인을 쓴다).
     그리지 않은 장 다음 간격이 짧아지면 정말 느린 것이라 화질을 내리고, 그대로 30프레임이면 기기가 묶은 것이라 화질을 지킨다.
     QG.verdict 는 "" · "묶임" · "느림" — &fps 표시에 함께 나온다(PortalFpsMeter.linkNote).

   QualityGovernor.times(n, 함수)  — 함수를 최대 n 번만 적용하는 단계로 감싼다(한 번만이면 times(1, …))
   ===================================================================== */
(function (root) {
  var MAX_FRAME_SEC = 0.25;

  function times(limit, applyOnce) {
    var used = 0;
    return function () {
      if (used >= limit || applyOnce() === false) return false;
      used++;
      return true;
    };
  }

  class AppleFrameCap {
    static CAPPED_SEC = 1 / 30;
    static SLACK_SEC = 0.004;
    static FAST_SEC = 0.025;
    static FAST_NEEDED = 20;
    static WINDOW = 60;
    static SHARE = 0.8;
    static onApple() {
      if (typeof navigator === "undefined") return false;
      return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    }
    constructor() { this.enabled = AppleFrameCap.onApple(); this.fastFrames = 0; this.recent = []; }
    note(frameSec) {
      if (!this.enabled) return;
      if (frameSec < AppleFrameCap.FAST_SEC) this.fastFrames++;
      this.recent.push(Math.abs(frameSec - AppleFrameCap.CAPPED_SEC) < AppleFrameCap.SLACK_SEC);
      if (this.recent.length > AppleFrameCap.WINDOW) this.recent.shift();
    }
    holds() {
      if (!this.enabled || this.fastFrames >= AppleFrameCap.FAST_NEEDED) return false;
      return this.recent.filter(Boolean).length >= this.recent.length * AppleFrameCap.SHARE;
    }
  }

  class DrawSkipTrial {
    static SKIPS = 5;
    static NEEDED = 3;
    static GAP_FRAMES = 12;
    static FAST_SEC = 0.025;
    static REST_FRAMES = 450;
    constructor() { this.running = false; this.wait = 0; this.skipping = false; this.judging = false; this.tried = 0; this.fast = 0; this.rest = 0; this.verdict = ""; }
    begin() { this.running = true; this.wait = 1; this.skipping = this.judging = false; this.tried = this.fast = 0; }
    note(frameSec) {
      if (this.rest > 0) this.rest--;
      if (!this.running) return false;
      if (this.judging) { this.judging = false; this.tried++; if (frameSec < DrawSkipTrial.FAST_SEC) this.fast++; }
      if (this.tried >= DrawSkipTrial.SKIPS) return this.finish();
      if (--this.wait <= 0) { this.wait = DrawSkipTrial.GAP_FRAMES; this.skipping = true; }
      return false;
    }
    finish() {
      var slow = this.fast >= DrawSkipTrial.NEEDED;
      this.running = false;
      this.verdict = slow ? "느림" : "묶임";
      this.rest = slow ? 0 : DrawSkipTrial.REST_FRAMES;
      return slow;
    }
    takeSkip() { if (!this.skipping) return false; this.skipping = false; this.judging = true; return true; }
  }

  function QualityGovernor(options) {
    var steps = options.steps;
    var frameCap = new AppleFrameCap();
    var trial = null;
    var storageKey = options.storageKey ? options.storageKey + (frameCap.enabled ? "_apple2" : "") : null;
    var isPlaying = options.isPlaying || function () { return true; };
    var slowSec = options.slowSec;
    var slowLimit = options.slowLimit;
    var relaxOnRestore = options.relaxOnRestore || 0;
    var slowFrames = 0;
    var stepsTaken = 0;

    function saveSteps() {
      if (!storageKey) return;
      try { localStorage.setItem(storageKey, String(stepsTaken)); } catch (e) {}
    }

    function savedSteps() {
      if (!storageKey) return 0;
      try { return Math.max(0, parseInt(localStorage.getItem(storageKey), 10) || 0); } catch (e) { return 0; }
    }

    function lower() {
      for (var i = 0; i < steps.length; i++) {
        if (steps[i]()) {
          stepsTaken++;
          saveSteps();
          return true;
        }
      }
      return false;
    }

    function restore(minimumSteps) {
      var target = Math.max(savedSteps() - relaxOnRestore, minimumSteps || 0);
      for (var k = 0; k < target && lower(); k++);
      if (relaxOnRestore > 0) saveSteps();
    }

    function update(frameSec) {
      if (frameSec > MAX_FRAME_SEC) return;
      frameCap.note(frameSec);
      if (trial && trial.note(frameSec)) { slowFrames = 0; if (!lower()) trial.rest = Infinity; return; }
      if (!isPlaying()) return;
      if (trial && (trial.running || trial.rest > 0)) return;
      if (frameSec > slowSec && (trial || !frameCap.holds())) slowFrames++;
      else if (slowFrames > 0) slowFrames--;
      if (slowFrames <= slowLimit) return;
      slowFrames = 0;
      if (trial) trial.begin();
      else lower();
    }

    function skipsDraw() {
      if (!frameCap.enabled) return false;
      if (!trial) trial = new DrawSkipTrial();
      return trial.takeSkip();
    }

    return {
      update: update,
      lower: lower,
      restore: restore,
      skipsDraw: skipsDraw,
      get verdict() { return trial ? trial.verdict : ""; },
      get stepsTaken() { return stepsTaken; }
    };
  }

  QualityGovernor.times = times;
  root.QualityGovernor = QualityGovernor;
  if (typeof module !== "undefined" && module.exports) module.exports = QualityGovernor;
})(typeof window !== "undefined" ? window : globalThis);
