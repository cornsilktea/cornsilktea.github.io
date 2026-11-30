/* 열어 둔 화면이 옛 코드인지 사이트의 빌드 번호 파일과 비교해 저절로 새로 고친다.
   학생이 새로고침하지 않고 경기를 시작해 서로 다른 코드로 한 판을 하는 일을 막으려는 것(2026-11-30 선생님 요청).
   비교는 버튼을 누를 때와 더 새 빌드를 쓰는 사람을 봤을 때만 한다(주기적으로 묻지 않는다). */
interface BuildGateOptions {
  url: string;
  build: number;
  storageKey: string;
  notify: (text: string) => void;
}

interface BuildHolder {
  name: string;
  build: number;
}

interface BuildGateMemo {
  target: number;
  at: number;
  kept: string;
}

class BuildGate {
  private static readonly WAIT_MS = 2500;
  /* 방금 새로 고쳤는데도 옛 코드면 배포가 아직 퍼지는 중이다. 계속 새로 고치지 않고 그대로 진행시킨다 */
  private static readonly AGAIN_MS = 60000;
  private static readonly NOTICE_MS = 1200;
  private static readonly NOTICE = "새 버전이 나와서 화면을 새로 고쳐요…";

  private checking = false;
  private reloading = false;
  private caughtUp = 0;

  constructor(private readonly options: BuildGateOptions) {}

  static behind(holders: BuildHolder[], newest: number): string[] {
    return holders.filter((holder) => holder.build < newest).map((holder) => holder.name);
  }

  run(action: () => void, keep: () => string = () => ""): void {
    if (this.checking || this.reloading) return;
    this.checking = true;
    this.latest().then((latest) => {
      this.checking = false;
      if (!this.reloadFor(latest, keep)) action();
    });
  }

  catchUp(seen: number, keep: () => string = () => ""): void {
    if (seen <= this.options.build || seen <= this.caughtUp || this.reloading) return;
    this.caughtUp = seen;
    this.latest().then((latest) => this.reloadFor(latest, keep));
  }

  /* 새로 고치기 직전에 맡겨 둔 글자(입장하려던 코드 등)를 한 번만 돌려준다 */
  restored(): string | null {
    const memo = this.memo();
    if (!memo || memo.target > this.options.build || Date.now() - memo.at > BuildGate.AGAIN_MS) return null;
    this.forget();
    return memo.kept;
  }

  /* 인터넷이 느리거나 파일을 못 읽으면 지금 빌드로 본다. 검사 때문에 게임을 못 하게 되면 안 된다 */
  private latest(): Promise<number> {
    const current = this.options.build;
    if (location.protocol === "file:" || !window.fetch) return Promise.resolve(current);
    const read = fetch(this.options.url + "?t=" + Date.now(), { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { build?: unknown } | null) => Number(data && data.build) || current);
    const timeout = new Promise<number>((resolve) => setTimeout(() => resolve(current), BuildGate.WAIT_MS));
    return Promise.race([read, timeout]).catch(() => current);
  }

  private reloadFor(latest: number, keep: () => string): boolean {
    if (latest <= this.options.build) return false;
    const memo = this.memo();
    if (memo && memo.target === latest && Date.now() - memo.at < BuildGate.AGAIN_MS) return false;
    if (!this.remember({ target: latest, at: Date.now(), kept: keep() })) return false;
    this.reloading = true;
    this.options.notify(BuildGate.NOTICE);
    setTimeout(() => location.reload(), BuildGate.NOTICE_MS);
    return true;
  }

  private memo(): BuildGateMemo | null {
    try {
      return JSON.parse(sessionStorage.getItem(this.options.storageKey) || "null") as BuildGateMemo | null;
    } catch (error) {
      return null;
    }
  }

  /* 적어 둘 수 없는 기기는 새로 고침이 끝없이 반복될 수 있어 새로 고치지 않는다 */
  private remember(memo: BuildGateMemo): boolean {
    try {
      sessionStorage.setItem(this.options.storageKey, JSON.stringify(memo));
      return true;
    } catch (error) {
      return false;
    }
  }

  private forget(): void {
    try {
      sessionStorage.removeItem(this.options.storageKey);
    } catch (error) {
      return;
    }
  }
}
