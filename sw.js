/* 홈 화면 아이콘을 앱처럼(주소창 없이) 열기 위한 서비스 워커입니다.

   그림·3D 모델 저장 (2026-12-18 선생님 결정)
   두 반(약 50대)이 32번 미니게임 모음을 한꺼번에 열었다가 GitHub Pages 가 학교 IP 하나에서 몰린 요청을 막아
   흰 화면에 "속도 제한 초과"가 떠서 20명쯤 들어오지 못했습니다. 32번은 한 번 열 때 우리 사이트 요청이 189번이고
   그중 112번이 3D 모델입니다(30번은 237번 중 209번).
   그래서 assets/(3D 모델)·img/(그림)는 한 번 받으면 태블릿 크롬의 이 사이트 전용 저장 공간(Cache Storage)에 두고
   다음부터 GitHub 에 묻지 않고 꺼내 씁니다. 게임 코드(HTML·JS·CSS)는 지금처럼 매번 받으므로 고친 내용은 바로 반영됩니다.

   ★ 이미 있는 그림·모델을 "같은 이름"으로 바꿔 올리면 학생 태블릿에는 예전 것이 남습니다.
     그때는 아래 AssetShelf.VERSION 숫자를 하나 올립니다(예전 저장분을 모두 지우고 새로 받음).
     새 이름의 파일을 더하거나, 코드에서 주소 뒤 ?v= 를 바꾸는 것은 새 파일로 취급되므로 올리지 않아도 됩니다.
     선생님 컴퓨터에서는 Ctrl+Shift+R 이 저장분을 건너뜁니다. */

class AssetShelf {
  static VERSION = 1;
  static NAME_PREFIX = "portal-assets-";
  static FOLDERS = ["assets/", "img/"];
  static LOCAL_HOSTS = ["localhost", "127.0.0.1"];

  constructor(scopeUrl) {
    this.scope = new URL(scopeUrl);
    this.name = AssetShelf.NAME_PREFIX + AssetShelf.VERSION;
    this.enabled = AssetShelf.LOCAL_HOSTS.indexOf(this.scope.hostname) < 0;
  }

  /* 저장 대상: 우리 사이트의 assets/·img/ 아래 GET 요청. Range 요청(동영상 일부 받기 등)은 응답이 일부뿐이라 저장하지 않는다.
     로컬 미리보기(localhost)에서는 저장하지 않는다 — 모델·그림을 고치며 확인할 때 예전 것이 보이지 않게. */
  keeps(request) {
    if (!this.enabled || request.method !== "GET" || request.headers.has("range")) return false;
    const url = new URL(request.url);
    if (url.origin !== this.scope.origin) return false;
    return AssetShelf.FOLDERS.some((folder) => url.pathname.startsWith(this.scope.pathname + folder));
  }

  /* 저장 공간에 문제가 생기면 그냥 인터넷에서 받는다 — 저장이 실패해도 게임은 지금처럼 열려야 하므로. */
  async respond(request) {
    let shelf = null;
    try {
      shelf = await caches.open(this.name);
      const kept = await shelf.match(request);
      if (kept) return kept;
    } catch (error) {
      shelf = null;
    }
    const response = await fetch(request);
    if (shelf && this.worthKeeping(response)) shelf.put(request, response.clone()).catch(() => undefined);
    return response;
  }

  /* 온전히 받은 파일(200)만 저장한다. 404·오류 화면·일부 응답이 남으면 다시 받을 기회가 사라지므로. */
  worthKeeping(response) {
    return response.status === 200 && response.type === "basic";
  }

  async dropOldVersions() {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(AssetShelf.NAME_PREFIX) && (name !== this.name || !this.enabled))
      .map((name) => caches.delete(name)));
  }
}

class PortalServiceWorker {
  constructor(worker) {
    this.worker = worker;
    this.shelf = new AssetShelf(worker.registration.scope);
  }

  listen() {
    this.worker.addEventListener("install", () => this.worker.skipWaiting());
    this.worker.addEventListener("activate", (event) => {
      event.waitUntil(this.shelf.dropOldVersions().catch(() => undefined).then(() => this.worker.clients.claim()));
    });
    this.worker.addEventListener("fetch", (event) => {
      if (this.shelf.keeps(event.request)) event.respondWith(this.shelf.respond(event.request));
      else event.respondWith(fetch(event.request));
    });
  }
}

new PortalServiceWorker(self).listen();
