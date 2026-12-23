/* 학생이 새로고침하지 않아도 새 버전이 저절로 적용되게 하는 공용 모듈(2026-12-23 선생님 요청, 30번의 자동 새로고침을 모든 게임으로).
   HTML 의 access-guard 줄 바로 다음에 두 줄만 넣는다. 게임 코드는 고치지 않는다.

     <script charset="utf-8" src="common/build-gate.js?v=…"></script>
     <script charset="utf-8" src="common/auto-refresh.js?v=…" data-build="2026122301" data-file="games/24.turbo-lap/build.json"
       data-buttons="#btnCreate, #btnJoin, #btnStart" data-code="#joinCode"></script>

   data-buttons : 누를 때 새 버전이 나왔는지 확인할 버튼(만들기·입장·랜덤 매칭·시작). 경기 도중에 누르는 버튼은 넣지 않는다.
   data-code    : 방 코드 입력칸(없는 게임은 뺀다). 새로 고친 뒤에도 적힌 코드가 남는다. Enter 로 입장할 때도 확인한다.
   코드로 만드는 버튼이라 id 가 없으면 `button.dataset.buildCheck = ""` 로 표시한다. 랜덤 매칭 팀 대기실의 매칭 시작 버튼은 저절로 포함된다.
   data-build 와 build.json 은 손으로 고치지 않고 `node tools/game-build.js` 가 올린다.

   버튼을 누를 때만 build.json 을 한 번 읽는다(주기적으로 묻지 않는다). 2.5초 안에 못 읽으면 그냥 진행한다. */
class AutoRefresh {
  private static readonly ALWAYS = "[data-build-check], .mk-match";
  private static readonly NOTICE_ID = "autoRefreshNotice";
  private static readonly DONE_TEXT = "새 버전으로 바꿨어요. 하려던 버튼을 다시 눌러 주세요.";
  private static readonly DONE_MS = 5000;
  private static readonly CODE_LENGTH = 40;
  private static current: AutoRefresh | null = null;

  private readonly gate: BuildGate;
  private readonly buttons: string;
  private passing = false;

  private constructor(private readonly setting: DOMStringMap, readonly build: number) {
    this.gate = new BuildGate({ url: setting.file || "", build, storageKey: "auto_refresh_v1:" + setting.file, notify: (text) => this.say(text) });
    this.buttons = [setting.buttons, AutoRefresh.ALWAYS].filter(Boolean).join(", ");
  }

  static start(script: HTMLOrSVGScriptElement | null): void {
    const setting = script instanceof HTMLScriptElement ? script.dataset : null, build = Number(setting && setting.build) || 0;
    if (!setting || !setting.file || !build) return;
    AutoRefresh.current = new AutoRefresh(setting, build);
    AutoRefresh.current.listen();
  }

  /* 이 화면이 불러온 버전. 랜덤 매칭 팀 대기실이 서로 다른 버전끼리 시작하지 않게 비교할 때 쓴다(match-kit 의 MkVersionGate) */
  static buildNumber(): number | undefined {
    return AutoRefresh.current ? AutoRefresh.current.build : undefined;
  }

  private listen(): void {
    window.addEventListener("click", (event) => this.onClick(event), true);
    window.addEventListener("keydown", (event) => this.onKey(event), true);
    if (document.readyState === "complete") this.restore();
    else window.addEventListener("load", () => this.restore());
  }

  private onClick(event: MouseEvent): void {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>(this.buttons) : null;
    if (!button || this.passing) return;
    this.hold(event, () => button.click());
  }

  private onKey(event: KeyboardEvent): void {
    const input = event.target;
    if (this.passing || event.key !== "Enter" || event.isComposing || !input || input !== this.codeInput()) return;
    this.hold(event, () => input.dispatchEvent(new KeyboardEvent("keydown", { key: event.key, code: event.code, bubbles: true, cancelable: true })));
  }

  /* 누른 것을 잠시 붙잡아 두고, 지금 버전이 최신이면 그대로 다시 눌러 준다. 게임은 확인이 있었는지 모른다 */
  private hold(event: Event, again: () => void): void {
    event.preventDefault();
    event.stopImmediatePropagation();
    this.gate.run(() => {
      this.passing = true;
      try { again(); } finally { this.passing = false; }
    }, () => this.codeToKeep());
  }

  private codeInput(): HTMLInputElement | null {
    return this.setting.code ? document.querySelector<HTMLInputElement>(this.setting.code) : null;
  }

  private codeToKeep(): string {
    const input = this.codeInput();
    return input ? input.value.trim().slice(0, AutoRefresh.CODE_LENGTH) : "";
  }

  private restore(): void {
    const code = this.gate.restored(), input = this.codeInput();
    if (code === null) return;
    if (input && code && !input.value) {
      input.value = code;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    this.say(AutoRefresh.DONE_TEXT, AutoRefresh.DONE_MS);
  }

  private say(text: string, hideAfterMs = 0): void {
    let box = document.getElementById(AutoRefresh.NOTICE_ID);
    if (!box) {
      box = document.createElement("div");
      box.id = AutoRefresh.NOTICE_ID;
      box.setAttribute("role", "status");
      box.style.cssText = "position:fixed;left:50%;top:56px;transform:translateX(-50%);z-index:2147483000;width:max-content;max-width:88vw;box-sizing:border-box;padding:14px 22px;border-radius:12px;border-left:5px solid #D97B4F;background:rgba(18,22,30,.94);color:#fff;font:700 18px/1.5 \"Nanum Gothic\",\"Malgun Gothic\",sans-serif;text-align:center;pointer-events:none";
      document.body.appendChild(box);
    }
    const shown = box;
    shown.textContent = text;
    if (hideAfterMs) setTimeout(() => shown.remove(), hideAfterMs);
  }
}
AutoRefresh.start(document.currentScript);
