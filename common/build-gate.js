"use strict";
class BuildGate {
    constructor(options) {
        this.options = options;
        this.checking = false;
        this.reloading = false;
        this.caughtUp = 0;
    }
    static behind(holders, newest) {
        return holders.filter((holder) => holder.build < newest).map((holder) => holder.name);
    }
    run(action, keep = () => "") {
        if (this.checking || this.reloading)
            return;
        this.checking = true;
        this.latest().then((latest) => {
            this.checking = false;
            if (!this.reloadFor(latest, keep))
                action();
        });
    }
    catchUp(seen, keep = () => "") {
        if (seen <= this.options.build || seen <= this.caughtUp || this.reloading)
            return;
        this.caughtUp = seen;
        this.latest().then((latest) => this.reloadFor(latest, keep));
    }
    /* 새로 고치기 직전에 맡겨 둔 글자(입장하려던 코드 등)를 한 번만 돌려준다 */
    restored() {
        const memo = this.memo();
        if (!memo || memo.target > this.options.build || Date.now() - memo.at > BuildGate.AGAIN_MS)
            return null;
        this.forget();
        return memo.kept;
    }
    /* 인터넷이 느리거나 파일을 못 읽으면 지금 빌드로 본다. 검사 때문에 게임을 못 하게 되면 안 된다 */
    latest() {
        const current = this.options.build;
        if (location.protocol === "file:" || !window.fetch)
            return Promise.resolve(current);
        const read = fetch(this.options.url + "?t=" + Date.now(), { cache: "no-store" })
            .then((response) => (response.ok ? response.json() : null))
            .then((data) => Number(data && data.build) || current);
        const timeout = new Promise((resolve) => setTimeout(() => resolve(current), BuildGate.WAIT_MS));
        return Promise.race([read, timeout]).catch(() => current);
    }
    reloadFor(latest, keep) {
        if (latest <= this.options.build)
            return false;
        const memo = this.memo();
        if (memo && memo.target === latest && Date.now() - memo.at < BuildGate.AGAIN_MS)
            return false;
        if (!this.remember({ target: latest, at: Date.now(), kept: keep() }))
            return false;
        this.reloading = true;
        this.options.notify(BuildGate.NOTICE);
        setTimeout(() => location.reload(), BuildGate.NOTICE_MS);
        return true;
    }
    memo() {
        try {
            return JSON.parse(sessionStorage.getItem(this.options.storageKey) || "null");
        }
        catch (error) {
            return null;
        }
    }
    /* 적어 둘 수 없는 기기는 새로 고침이 끝없이 반복될 수 있어 새로 고치지 않는다 */
    remember(memo) {
        try {
            sessionStorage.setItem(this.options.storageKey, JSON.stringify(memo));
            return true;
        }
        catch (error) {
            return false;
        }
    }
    forget() {
        try {
            sessionStorage.removeItem(this.options.storageKey);
        }
        catch (error) {
            return;
        }
    }
}
BuildGate.WAIT_MS = 2500;
/* 방금 새로 고쳤는데도 옛 코드면 배포가 아직 퍼지는 중이다. 계속 새로 고치지 않고 그대로 진행시킨다 */
BuildGate.AGAIN_MS = 60000;
BuildGate.NOTICE_MS = 1200;
BuildGate.NOTICE = "새 버전이 나와서 화면을 새로 고쳐요…";
