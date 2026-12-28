/* =====================================================================
   학생 구글 로그인 (공용 모듈)

   반별 링크(?c=1-1 …)와 대회서버(?c=contest)로 들어오면 자료가 실행되기 전에 구글 로그인을 요구한다.
   배포용(?c=test)·학생배포용(?c=student)·?c= 없는 링크는 지금처럼 로그인 없이 열린다.
   common/access-guard.js 가 이 파일을 불러오고(index.html·contest.html 은 script 한 줄로 직접), 로그인이 끝나야 잠금 확인을 이어 간다.

   로그인하면
     window.PORTAL_USER = { uid, email, name, nick, getToken() }   (로그아웃 전·로그인 전에는 null/없음)
       name = 구글 계정 이름("20104 홍길동"), nick = 학번을 뗀 이름("홍길동", 닉네임·신기록 이름에 씀)
     document 에 "portal-user-changed" 이벤트
   를 가드가 PORTAL_CLASS 를 만들어 주는 것처럼 제공한다. getToken() 은 데이터베이스 REST 요청의 ?auth= 에 붙일 ID 토큰이다.
   로그인 정보는 SDK 가 기기에 보관하므로 한 번 로그인하면 다음부터는 화면이 바로 열린다.

   학교 계정만 받는다: 이메일이 @dongma.sen.ms.kr 이고 구글이 확인한(email_verified) 계정.
   로그인 창의 hd 는 계정 고르기 힌트일 뿐이므로, 진짜 막는 곳은 데이터베이스규칙.json 의 users 규칙이다.
   ===================================================================== */

interface AuthUserSnapshot {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isAnonymous?: boolean;
  displayName: string | null;
  getIdToken(): Promise<string>;
}

interface AuthErrorLike {
  code?: string;
}

interface AuthSdk {
  initializeApp(config: { apiKey: string; authDomain: string }, name: string): unknown;
  getAuth(app: unknown): unknown;
  GoogleAuthProvider: new () => { setCustomParameters(parameters: Record<string, string>): void };
  signInWithPopup(auth: unknown, provider: unknown): Promise<unknown>;
  signInWithRedirect(auth: unknown, provider: unknown): Promise<void>;
  signInAnonymously(auth: unknown): Promise<unknown>;
  onAuthStateChanged(auth: unknown, listener: (user: AuthUserSnapshot | null) => void): () => void;
  signOut(auth: unknown): Promise<void>;
}

class AccountPolicy {
  static readonly DOMAIN = "dongma.sen.ms.kr";
  static readonly ADMIN_UIDS = ["use16pcii5RbEATuPtWhRDArmoj2", "HFcjiyXAl1YWzm3AyrZmzo4uMdG3"];
  static readonly LOGIN_CLASS_PATTERN = /[?&]c=(?:[1-3]-[1-5]|contest|teacher)(?:&|$)/;
  /* 30번 다시보기 주소(?c=test&replay=열쇠, 2026-12-12). 파일이 로그인한 계정만 읽는 Storage 에 있어서
     배포용 링크라도 replay= 가 붙으면 로그인부터 받는다 */
  static readonly LOGIN_REPLAY_PATTERN = /[?&]replay=[^&]/;

  static requiresLogin(search: string): boolean {
    return AccountPolicy.LOGIN_CLASS_PATTERN.test(search) || AccountPolicy.LOGIN_REPLAY_PATTERN.test(search);
  }

  /* 40번(동마의 숲)만 배포용 링크(?c=test)에서 로그인 없이 익명 계정으로 들어온다(2026-10-30 선생님 결정).
     익명 계정은 학교 이메일이 없어서 데이터베이스규칙.json 의 users·records 등 다른 쓰기가 모두 막히고, forest/test_1 만 쓸 수 있다. */
  static readonly GUEST_GAME = "dongmaforest";
  static readonly GUEST_LINK_PATTERN = /[?&]c=test(?:&|$)/;

  static allowsGuest(search: string, gameId: string): boolean {
    return gameId === AccountPolicy.GUEST_GAME && AccountPolicy.GUEST_LINK_PATTERN.test(search);
  }

  /* 대회서버 목록(contest.html)은 ?c= 없이 열면 로그인을 요구하지 않는다. 그래도 이미 로그인한 기기인지는 조용히 확인해야
     기록 담당 학생에게 '대회 관리' 버튼이 보인다(2026-12-28). script 태그의 data-account-optional 이 그 표시다. */
  private static readonly OPTIONAL_LOGIN_SELECTOR = "script[data-account-optional]";
  static readonly OPTIONAL_LOGIN_ADDRESS = "?c=contest";

  static checksQuietly(): boolean {
    return !!document.querySelector(AccountPolicy.OPTIONAL_LOGIN_SELECTOR);
  }

  static currentGameId(): string {
    const script = document.querySelector("script[data-game]");
    return script ? script.getAttribute("data-game") || "" : "";
  }

  static accepts(user: AuthUserSnapshot): boolean {
    if (AccountPolicy.ADMIN_UIDS.indexOf(user.uid) >= 0) return true;
    const email = (user.email || "").toLowerCase();
    return user.emailVerified && email.endsWith("@" + AccountPolicy.DOMAIN);
  }

  static displayName(user: AuthUserSnapshot): string {
    const raw = user.displayName || (user.email || "").split("@")[0] || "학생";
    return raw.replace(/[\u0000-\u001f<>]/g, "").trim() || "학생";
  }

  /* 학생 계정 이름은 "20104 홍길동"처럼 학번이 앞에 붙는다. 닉네임(최대 4자)·신기록 이름에는 학번을 떼고 이름만 쓴다.
     학번만 있거나 숫자를 떼면 아무것도 안 남으면 원래 이름을 그대로 쓴다. 교사 화면 순위표처럼 학번이 필요한 곳은 name 을 쓴다. */
  static personName(name: string): string {
    const stripped = name.replace(/^\d+[\s._-]*/, "").trim();
    return stripped || name;
  }
}

class AccountAuthClient {
  private static readonly SDK_DIRECTORY = "https://www.gstatic.com/firebasejs/10.12.0/";
  private static readonly APP_NAME = "portal-account";

  private sdk: AuthSdk | null = null;
  private auth: unknown = null;

  async prepare(): Promise<void> {
    const config = window.PORTAL_CONFIG;
    if (!config || !config.isReady() || config.API_KEY.indexOf("여기에") >= 0) {
      throw new Error("config");
    }
    const appUrl = AccountAuthClient.SDK_DIRECTORY + "firebase-app.js";
    const authUrl = AccountAuthClient.SDK_DIRECTORY + "firebase-auth.js";
    const appModule = (await import(appUrl)) as Pick<AuthSdk, "initializeApp">;
    const authModule = (await import(authUrl)) as Omit<AuthSdk, "initializeApp">;
    this.sdk = { ...authModule, initializeApp: appModule.initializeApp };
    const app = this.sdk.initializeApp({ apiKey: config.API_KEY, authDomain: config.AUTH_DOMAIN }, AccountAuthClient.APP_NAME);
    this.auth = this.sdk.getAuth(app);
  }

  watch(listener: (user: AuthUserSnapshot | null) => void): void {
    this.requireSdk().onAuthStateChanged(this.auth, listener);
  }

  async signIn(): Promise<void> {
    const sdk = this.requireSdk();
    const provider = new sdk.GoogleAuthProvider();
    provider.setCustomParameters({ hd: AccountPolicy.DOMAIN, prompt: "select_account" });
    try {
      await sdk.signInWithPopup(this.auth, provider);
    } catch (error) {
      const code = (error as AuthErrorLike).code || "";
      const popupUnavailable = code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment";
      if (!popupUnavailable) throw error;
      await sdk.signInWithRedirect(this.auth, provider);
    }
  }

  signInAsGuest(): Promise<unknown> {
    return this.requireSdk().signInAnonymously(this.auth);
  }

  signOut(): Promise<void> {
    return this.requireSdk().signOut(this.auth);
  }

  private requireSdk(): AuthSdk {
    if (!this.sdk) throw new Error("sdk");
    return this.sdk;
  }
}

class AccountLoginScreen {
  private static readonly FONT = "'Nanum Gothic','Malgun Gothic','맑은 고딕',sans-serif";

  private readonly overlay = document.createElement("div");
  private readonly title = document.createElement("p");
  private readonly description = document.createElement("p");
  private readonly button = document.createElement("button");
  private readonly message = document.createElement("p");

  constructor(onLoginClick: () => void) {
    this.overlay.setAttribute("data-account-login", "1");
    this.overlay.style.cssText = [
      "position:fixed", "top:0", "right:0", "bottom:0", "left:0", "z-index:2147483000",
      "display:flex", "align-items:center", "justify-content:center", "padding:24px",
      "background:#F4F6F1", "color:#1B2B20", "text-align:center", "visibility:visible",
      "font-family:" + AccountLoginScreen.FONT
    ].join(";");
    const box = document.createElement("div");
    box.style.cssText = "background:#fff;border:1px solid #C9D2C3;border-radius:4px;padding:28px 24px;max-width:360px;width:100%;box-sizing:border-box";
    this.title.style.cssText = "font-size:18px;font-weight:700;margin:0 0 8px";
    this.description.style.cssText = "font-size:14px;color:#5B6B5E;margin:0 0 18px;line-height:1.6";
    this.button.type = "button";
    this.button.style.cssText = "width:100%;height:46px;font:inherit;font-size:15px;font-weight:700;border-radius:4px;cursor:pointer;" +
      "border:1px solid #24402F;background:#24402F;color:#fff";
    this.button.addEventListener("click", onLoginClick);
    this.message.style.cssText = "font-size:13px;color:#B33951;font-weight:700;margin:12px 0 0;line-height:1.5;min-height:18px";
    [this.title, this.description, this.button, this.message].forEach((part) => box.appendChild(part));
    this.overlay.appendChild(box);
  }

  showLoading(): void {
    this.paint("로그인 준비 중", "잠시만 기다려 주세요.", "");
    this.button.style.display = "none";
    this.message.textContent = "";
  }

  showLogin(message: string): void {
    this.paint("수업 자료 로그인", "학교 구글 계정(@" + AccountPolicy.DOMAIN + ")으로 로그인해 주세요.", "Google 계정으로 로그인");
    this.button.style.display = "block";
    this.button.disabled = false;
    this.message.textContent = message;
  }

  showError(message: string): void {
    this.paint("로그인을 시작하지 못했어요", "인터넷 연결을 확인하고 다시 열어 주세요.", "");
    this.button.style.display = "none";
    this.message.textContent = message;
  }

  disableButton(): void {
    this.button.disabled = true;
  }

  hide(): void {
    this.overlay.remove();
  }

  private paint(title: string, description: string, buttonText: string): void {
    this.title.textContent = title;
    this.description.textContent = description;
    this.button.textContent = buttonText;
    if (!this.overlay.isConnected) document.documentElement.appendChild(this.overlay);
  }
}

class AccountChip {
  private readonly chip = document.createElement("button");

  constructor(onClick: () => void) {
    this.chip.type = "button";
    this.chip.setAttribute("data-account-chip", "1");
    this.chip.style.cssText = [
      "position:fixed", "top:calc(8px + env(safe-area-inset-top, 0px))", "right:10px", "z-index:2147482000",
      "height:32px", "max-width:60vw", "padding:0 12px", "box-sizing:border-box", "border-radius:6px",
      "font-size:13px", "font-weight:600", "line-height:1", "cursor:pointer", "white-space:nowrap",
      "overflow:hidden", "text-overflow:ellipsis",
      "border:1px solid rgba(255,255,255,0.18)", "background:rgba(0,0,0,0.45)", "color:rgba(255,255,255,0.9)",
      "font-family:'Nanum Gothic','Malgun Gothic','맑은 고딕',sans-serif"
    ].join(";");
    this.chip.addEventListener("click", onClick);
  }

  show(name: string): void {
    this.paint(name + " · 로그아웃");
  }

  showLogin(): void {
    this.paint("로그인");
  }

  private paint(text: string): void {
    this.chip.textContent = text;
    if (!this.chip.isConnected) document.body.appendChild(this.chip);
  }
}

/* 로그아웃 버튼은 목록 화면(index.html "정보 수업용 링크 모음"·contest.html 대회서버 목록)에서만 보인다(2026-10-29 선생님 요청 — 게임 시작 화면에서도 거슬려서 뺐다).
   목록 화면은 common/account-login.js 를 부르는 script 태그에 data-account-chip="always" 를 단다. 그 밖의 자료(게임·퀴즈)는 버튼을 아예 만들지 않는다.
   예전에는 게임 시작 화면(data-account-home)에서도 보였다 — 그 표시는 남아 있어도 이제 아무 일도 하지 않는다. */
class AccountChipPlacement {
  private static readonly LIST_PAGE_SELECTOR = "script[data-account-chip='always']";

  static onListPage(): boolean {
    return !!document.querySelector(AccountChipPlacement.LIST_PAGE_SELECTOR);
  }
}

class AccountNickWriter {
  private static readonly STORAGE_KEY = "portal_profile_v1";
  private static readonly CHANGE_EVENT = "portal-profile-changed";
  private static readonly SETTLED_EVENT = "portal-profile-settled";

  write(name: string): void {
    try {
      const stored = localStorage.getItem(AccountNickWriter.STORAGE_KEY);
      const data = (stored ? JSON.parse(stored) : {}) as { nick?: string; look?: unknown };
      if (data.nick === name) return;
      data.nick = name;
      localStorage.setItem(AccountNickWriter.STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      return;
    }
    document.dispatchEvent(new CustomEvent(AccountNickWriter.CHANGE_EVENT));
    document.dispatchEvent(new CustomEvent(AccountNickWriter.SETTLED_EVENT));
  }
}

class AccountGate {
  static readonly USER_EVENT = "portal-user-changed";
  private static readonly RECORDS_SCRIPT = "common/personal-records.js";

  private readonly client = new AccountAuthClient();
  private readonly screen = new AccountLoginScreen(() => this.requestSignIn());
  private readonly chip = new AccountChip(() => this.onChipClick());
  private readonly nickWriter = new AccountNickWriter();
  private readonly hideStyle = document.createElement("style");
  private readonly nickSettingStyle = document.createElement("style");
  private published = false;

  start(): void {
    const isWebPage = location.protocol === "http:" || location.protocol === "https:";
    if (isWebPage && AccountPolicy.allowsGuest(location.search, AccountPolicy.currentGameId())) { this.whenDocumentReady(() => this.beginGuest()); return; }
    if (!isWebPage) return;
    if (!AccountPolicy.requiresLogin(location.search)) {
      if (AccountPolicy.checksQuietly()) this.whenDocumentReady(() => this.beginQuietly());
      return;
    }
    this.hideStyle.textContent = "body{visibility:hidden !important}";
    (document.head || document.documentElement).appendChild(this.hideStyle);
    this.whenDocumentReady(() => this.begin());
  }

  private begin(): void {
    this.screen.showLoading();
    this.client.prepare()
      .then(() => this.client.watch((user) => this.onUser(user)))
      .catch(() => this.screen.showError("로그인 도구를 불러오지 못했습니다."));
  }

  private beginQuietly(): void {
    this.client.prepare()
      .then(() => this.client.watch((user) => this.onQuietUser(user)))
      .catch(() => undefined);
  }

  private onQuietUser(user: AuthUserSnapshot | null): void {
    if (user && AccountPolicy.accepts(user)) this.publish(user);
    else this.chip.showLogin();
  }

  private onChipClick(): void {
    if (window.PORTAL_USER) this.requestSignOut();
    else location.replace(location.pathname + AccountPolicy.OPTIONAL_LOGIN_ADDRESS);
  }

  private beginGuest(): void {
    this.client.prepare()
      .then(() => this.client.watch((user) => this.onGuestUser(user)))
      .catch(() => undefined);
  }

  private onGuestUser(user: AuthUserSnapshot | null): void {
    if (!user) { this.client.signInAsGuest().catch(() => undefined); return; }
    if (user.isAnonymous) {
      window.PORTAL_GUEST = { uid: user.uid, email: "", name: "", getToken: () => user.getIdToken() };
      document.dispatchEvent(new CustomEvent(AccountGate.USER_EVENT));
      return;
    }
    if (AccountPolicy.accepts(user)) { this.publish(user); return; }
    this.client.signOut().then(() => this.client.signInAsGuest()).catch(() => undefined);
  }

  private onUser(user: AuthUserSnapshot | null): void {
    if (!user) {
      this.screen.showLogin("");
      return;
    }
    if (!AccountPolicy.accepts(user)) {
      this.client.signOut().then(() => {
        this.screen.showLogin("학교 계정(@" + AccountPolicy.DOMAIN + ")으로만 로그인할 수 있어요.");
      });
      return;
    }
    this.publish(user);
  }

  private publish(user: AuthUserSnapshot): void {
    const name = AccountPolicy.displayName(user);
    const nick = AccountPolicy.personName(name);
    window.PORTAL_USER = { uid: user.uid, email: user.email || "", name, nick, getToken: () => user.getIdToken() };
    this.nickWriter.write(nick);
    this.hideNickSettingButtons();
    this.screen.hide();
    this.hideStyle.remove();
    if (AccountChipPlacement.onListPage()) this.chip.show(name);
    if (!this.published) this.loadRecordsModule();
    this.published = true;
    document.dispatchEvent(new CustomEvent(AccountGate.USER_EVENT));
  }

  private hideNickSettingButtons(): void {
    this.nickSettingStyle.textContent = "[data-nick-setting]{display:none !important}";
    if (!this.nickSettingStyle.isConnected) document.head.appendChild(this.nickSettingStyle);
  }

  private requestSignIn(): void {
    this.screen.disableButton();
    this.client.signIn().catch((error) => {
      const code = (error as AuthErrorLike).code || "";
      const closedByUser = code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request";
      this.screen.showLogin(closedByUser ? "" : "로그인하지 못했어요. 다시 눌러 주세요.");
    });
  }

  private requestSignOut(): void {
    this.client.signOut().then(() => location.reload());
  }

  private loadRecordsModule(): void {
    const current = document.querySelector("script[src*='common/account-login.js']") as HTMLScriptElement | null;
    const script = document.createElement("script");
    script.charset = "utf-8";
    script.src = current ? current.src.replace("common/account-login.js", AccountGate.RECORDS_SCRIPT) : AccountGate.RECORDS_SCRIPT;
    document.head.appendChild(script);
  }

  private whenDocumentReady(action: () => void): void {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", action);
    else action();
  }
}

new AccountGate().start();
