// 30번 다시보기 공유 링크 검사: 이름·계정이 사본에 남지 않는지, 공유·끝내기가 공개 폴더만 건드리는지 본다.
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, "..");

class ReplayShareCheck {
  static FILES = ["common/match-kit.js", "common/account-match-kit.js", "common/account-stats.js", "common/lan-tree.js", "games/30.team-battle/30.team-battle-match-store.js", "games/30.team-battle/30.team-battle-replay.js", "games/30.team-battle/30.team-battle-shared-replay.js"];
  static NAMES = ["ReplayStore", "ReplayFormat", "ReplayNameVeil", "SharedReplayStore", "SharedReplayAddress", "ReplaySharer", "ReplayShareBox"];

  constructor() {
    this.passed = 0; this.failures = []; this.files = new Map(); this.requests = []; this.blocked = false;
    const storage = { getItem: () => null, setItem: () => undefined };
    const source = ReplayShareCheck.FILES.map((file) => fs.readFileSync(path.join(root, file), "utf8")).join("\n") + "\n;({" + ReplayShareCheck.NAMES.join(",") + "})";
    this.K = vm.runInNewContext(source, { Event, CustomEvent, localStorage: storage, console: { warn: () => undefined }, URL, Blob, Response, CompressionStream, DecompressionStream, fetch: (url, options) => this.reply(url, options || {}),
      window: { PORTAL_CONFIG: { STORAGE_BUCKET: "bucket" }, dispatchEvent: () => true, addEventListener: () => undefined, localStorage: storage, setTimeout } });
  }

  check(name, ok, detail) { if (ok) this.passed++; else this.failures.push(name + (detail === undefined ? "" : " — " + JSON.stringify(detail))); }

  async reply(url, options) {
    const method = options.method || "GET", found = /[?&]name=([^&]+)/.exec(url) || /\/o\/([^?]+)/.exec(url), name = decodeURIComponent(found[1]);
    this.requests.push({ method, name, signed: !!(options.headers && options.headers.Authorization) });
    if (this.blocked && name.startsWith("replays/shared/")) return new Response("", { status: 403 });
    if (method === "POST") { this.files.set(name, options.body); return new Response("{}"); }
    if (!this.files.has(name)) return new Response("", { status: 404 });
    if (method === "DELETE") { this.files.delete(name); return new Response(null, { status: 204 }); }
    return new Response(url.includes("alt=media") ? this.files.get(name) : "{}");
  }

  static sample() {
    const seat = (nickname, team, slot, uid) => ({ nickname, team, slot, isAI: false, characterType: "mage", acct: { u: uid, k: "1-3" }, vs: { g: 3, w: 2 } });
    return { v: 1, key: "28548_1", b: 1000, d: 5000, at: 1798596001592, build: "1", patch: "v8",
      init: { mode: "cup", teamNames: { blue: "1반", red: "3반" }, players: { a: seat("홍길동", "blue", 1, "uidAAAA"), b: seat("김철수", "red", 2, "uidBBBB"), c: { nickname: "AI 번개", team: "red", slot: 1, isAI: true }, w: seat("선생님", "spec", 0, "uidWWWW") }, st: { a: "1,2,3" } },
      ev: [[0, "roster", { a: { team: "blue", s: 1, n: "홍길동", c: "mage", ai: false }, b: { team: "red", s: 2, n: "김철수", c: "mage", ai: false }, c: { team: "red", s: 1, n: "AI 번개", ai: true }, z: { team: "blue", s: 3, n: "나간이", ai: false } }],
        [10, "players/a", seat("홍길동", "blue", 1, "uidAAAA")], [20, "players/d", seat("박늦게", "red", 3, "uidDDDD")], [30, "players/a/acct", { u: "uidAAAA" }],
        [40, "kills/k1", { k: "a", v: "b", t: 40 }], [50, "players/b", null], [60, "st/a", "4,5,6"]] };
  }

  checkVeil() {
    const before = ReplayShareCheck.sample(), safe = this.K.ReplayNameVeil.cover(before), text = JSON.stringify(safe);
    this.check("이름·계정·반·전적이 남지 않는다", !/홍길동|김철수|선생님|나간이|박늦게|uid|acct|"vs"|1-3|28548/.test(text), text);
    this.check("선수는 팀과 자리 번호로 부른다", safe.init.players.a.nickname === "블루 1" && safe.init.players.b.nickname === "레드 2" && safe.init.players.w.nickname === "관전 1", safe.init.players);
    this.check("명단과 나중에 들어온 선수도 같은 규칙", safe.ev[0][2].a.n === "블루 1" && safe.ev[0][2].z.n === "블루 3" && safe.ev[2][2].nickname === "레드 3", safe.ev);
    this.check("AI 이름은 그대로", safe.init.players.c.nickname === "AI 번개" && safe.ev[0][2].c.n === "AI 번개");
    this.check("경기 내용은 그대로", JSON.stringify(safe.ev.slice(-3)) === JSON.stringify(before.ev.slice(-3)) && safe.init.st.a === "1,2,3" && safe.init.players.a.characterType === "mage" && safe.init.teamNames.blue === "1반");
    this.check("원본은 바뀌지 않는다", JSON.stringify(before) === JSON.stringify(ReplayShareCheck.sample()));
    const hidden = ReplayShareCheck.sample();
    hidden.ev.push([70, "kills/k2", { k: "a", memo: "홍길동 처치" }]);
    let message = "";
    try { this.K.ReplayNameVeil.cover(hidden); } catch (error) { message = error.message; }
    this.check("모르는 자리에 이름이 있으면 공유하지 않는다", message === this.K.ReplayNameVeil.LEAKED, message);
  }

  async checkSharing() {
    const K = this.K, token = () => Promise.resolve("t"), source = K.ReplayStore.forToken(token), shared = K.SharedReplayStore.withToken(token), sharer = new K.ReplaySharer(source, shared);
    await source.upload("k1", await K.ReplayFormat.encode(ReplayShareCheck.sample()));
    this.check("처음에는 공유 안 됨", !(await sharer.isShared("k1")));
    await sharer.share("k1");
    this.check("사본은 공개 폴더에", this.files.has("replays/shared/k1.gz") && this.files.has("replays/teambattle/k1.gz") && await sharer.isShared("k1"));
    this.requests = [];
    const opened = await K.ReplayFormat.decode(await K.SharedReplayStore.forVisitor().download("k1"));
    this.check("방문자는 로그인 표 없이 받는다", opened.kind === "ok" && opened.file.init.players.a.nickname === "블루 1" && this.requests.length === 1 && !this.requests[0].signed, this.requests);
    await sharer.stop("k1");
    this.check("공유 끝내기는 사본만 지운다", !this.files.has("replays/shared/k1.gz") && this.files.has("replays/teambattle/k1.gz"));
    const failure = async (work) => { try { await work(); return ""; } catch (error) { return K.ReplayShareBox.errorText(error); } };
    this.check("파일이 없으면 만들지 않는다", await failure(() => sharer.share("none")) === K.ReplayShareBox.NO_FILE);
    this.blocked = true;
    this.check("규칙 게시 전에는 게시 안내", await failure(() => sharer.isShared("k1")) === K.ReplayShareBox.NEEDS_RULE, await failure(() => sharer.isShared("k1")));
  }

  checkAddress() {
    const address = this.K.SharedReplayAddress.of("28548_1", "https://cornsilktea.github.io/admin.html");
    this.check("공유 주소", address === "https://cornsilktea.github.io/30.team-battle-arena.html?c=watch&share=28548_1", address);
    this.check("주소에서 열쇠 읽기", this.K.SharedReplayAddress.keyIn(new URL(address).search) === "28548_1" && this.K.SharedReplayAddress.keyIn("?c=1-1&share=28548_1") === "");
  }

  async run() {
    this.checkVeil(); await this.checkSharing(); this.checkAddress();
    console.log("통과 " + this.passed + " / " + (this.passed + this.failures.length));
    this.failures.forEach((failure) => console.log("실패: " + failure));
    process.exit(this.failures.length ? 1 : 0);
  }
}
new ReplayShareCheck().run();
