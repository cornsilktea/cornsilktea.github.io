"use strict";
class SharedReplayStore extends ReplayStore {
    static forVisitor() {
        return SharedReplayStore.withToken(() => Promise.resolve(""));
    }
    static withToken(token) {
        const config = window.PORTAL_CONFIG;
        return config && config.STORAGE_BUCKET ? new SharedReplayStore(config.STORAGE_BUCKET, token) : null;
    }
    async exists(key) {
        const reply = await fetch(this.objectUrl(key), { cache: "no-store" });
        if (reply.status === 404)
            return false;
        if (!reply.ok)
            throw new Error("exists " + reply.status);
        return true;
    }
    nameOf(key) {
        return SharedReplayStore.PUBLIC_FOLDER + key + ".gz";
    }
}
SharedReplayStore.PUBLIC_FOLDER = "replays/shared/";
class SharedReplayAddress {
    static of(key, base) {
        return new URL(SharedReplayAddress.PAGE + encodeURIComponent(key), base).href;
    }
    static keyIn(search) {
        const found = /[?&]c=watch(?:&|$)/.test(search) ? SharedReplayAddress.KEY.exec(search) : null;
        return found ? decodeURIComponent(found[1]) : "";
    }
}
SharedReplayAddress.PAGE = "30.team-battle-arena.html?c=watch&share=";
SharedReplayAddress.KEY = /[?&]share=([^&#]+)/;
class ReplayNameVeil {
    constructor(file) {
        this.file = file;
        this.people = new Map();
        this.computers = new Set();
        this.secrets = new Set();
        this.aliases = new Map();
        this.visit("", file.init);
        file.ev.forEach(([, path, value]) => this.visit(path, value));
        this.nameEveryone();
    }
    static cover(file) {
        return new ReplayNameVeil(file).covered();
    }
    covered() {
        const safe = Object.assign({}, this.file, {
            key: "",
            init: this.hide("", this.file.init),
            ev: this.file.ev.filter(([, path]) => !ReplayNameVeil.isPrivate(path)).map(([t, path, value]) => [t, path, this.hide(path, value)])
        });
        const text = JSON.stringify(safe);
        if (Array.from(this.secrets).some((secret) => text.indexOf(secret) >= 0))
            throw new Error(ReplayNameVeil.LEAKED);
        return safe;
    }
    visit(path, value) {
        const parts = LanPath.split(path);
        if (parts.length < 2) {
            if (value && typeof value === "object")
                Object.keys(value).forEach((key) => { if (parts.length || key === "players" || key === "roster")
                    this.visit(LanPath.join(path, key), value[key]); });
            return;
        }
        if (parts.length === 2 && parts[0] === "players")
            this.meetSeat(parts[1], value);
        if (parts.length === 2 && parts[0] === "roster")
            this.meetRoster(parts[1], value);
    }
    meetSeat(id, seat) {
        if (!seat)
            return;
        this.meet(id, !!seat.isAI, String(seat.team || ""), Number(seat.slot) || 0, seat.nickname, seat.acct && seat.acct.u);
    }
    meetRoster(id, line) {
        if (!line)
            return;
        this.meet(id, !!line.ai, String(line.team || ""), Number(line.s) || 0, line.n, line.u);
    }
    meet(id, computer, team, slot, name, uid) {
        if (computer) {
            this.computers.add(id);
            return;
        }
        const known = this.people.get(id);
        const fighting = !!ReplayNameVeil.TEAM_LABEL[team];
        this.people.set(id, { id, team: fighting || !known ? team : known.team, slot: slot || (known ? known.slot : 0) });
        if (uid)
            this.secrets.add(String(uid));
        if (name && ReplayNameVeil.REAL_NAME.test(name))
            this.secrets.add(name);
    }
    nameEveryone() {
        const teams = new Map();
        this.people.forEach((person) => {
            const label = ReplayNameVeil.TEAM_LABEL[person.team] || ReplayNameVeil.GUEST_LABEL;
            teams.set(label, (teams.get(label) || []).concat(person));
        });
        teams.forEach((members, label) => {
            const taken = new Set(members.map((person) => person.slot).filter((slot) => slot > 0));
            let spare = 1;
            members.forEach((person) => {
                let number = person.slot;
                if (!number) {
                    while (taken.has(spare))
                        spare++;
                    number = spare;
                    taken.add(number);
                }
                this.aliases.set(person.id, label + " " + number);
            });
        });
    }
    hide(path, value) {
        const named = ReplayNameVeil.SEAT_NAME.exec(path) || ReplayNameVeil.ROSTER_NAME.exec(path);
        if (named && value !== null)
            return this.computers.has(named[1]) ? value : this.aliases.get(named[1]) || ReplayNameVeil.GUEST_LABEL;
        if (value === null || typeof value !== "object")
            return value;
        const safe = {};
        Object.keys(value).forEach((key) => {
            const inner = LanPath.join(path, key);
            if (!ReplayNameVeil.isPrivate(inner))
                safe[key] = this.hide(inner, value[key]);
        });
        return safe;
    }
    static isPrivate(path) {
        return ReplayNameVeil.PRIVATE_SEAT.test(path) || ReplayNameVeil.PRIVATE_ROSTER.test(path);
    }
}
ReplayNameVeil.TEAM_LABEL = { blue: "블루", red: "레드" };
ReplayNameVeil.GUEST_LABEL = "관전";
ReplayNameVeil.LEAKED = "leaked";
ReplayNameVeil.PRIVATE_SEAT = /^players\/[^/]+\/(?:acct|vs)(?:\/|$)/;
ReplayNameVeil.PRIVATE_ROSTER = /^roster\/[^/]+\/u$/;
ReplayNameVeil.SEAT_NAME = /^players\/([^/]+)\/nickname$/;
ReplayNameVeil.ROSTER_NAME = /^roster\/([^/]+)\/n$/;
ReplayNameVeil.REAL_NAME = /^[가-힣]{2,}$/;
class ReplaySharer {
    constructor(source, shared) {
        this.source = source;
        this.shared = shared;
    }
    isShared(key) {
        return this.shared.exists(key);
    }
    async share(key) {
        const packed = await this.source.download(key);
        const decoded = packed ? await ReplayFormat.decode(packed) : { kind: "empty" };
        if (decoded.kind !== "ok")
            throw new Error(ReplaySharer.NO_FILE);
        await this.shared.upload(key, await ReplayFormat.encode(ReplayNameVeil.cover(decoded.file)));
    }
    stop(key) {
        return this.shared.remove(key);
    }
}
ReplaySharer.NO_FILE = "no-file";
class ReplayShareBox {
    constructor(sharer, key, holder, base) {
        this.sharer = sharer;
        this.key = key;
        this.holder = holder;
        this.base = base;
    }
    open() {
        return this.run(ReplayShareBox.CHECKING, async () => {
            if (await this.sharer.isShared(this.key))
                this.paintShared(ReplayShareBox.READY);
            else
                this.paintOff(ReplayShareBox.OFF);
        });
    }
    make() {
        return this.run(ReplayShareBox.MAKING, async () => {
            await this.sharer.share(this.key);
            this.paintShared(ReplayShareBox.READY);
        });
    }
    stop() {
        return this.run(ReplayShareBox.STOPPING, async () => {
            await this.sharer.stop(this.key);
            this.paintOff(ReplayShareBox.STOPPED);
        });
    }
    static errorText(error) {
        const code = error instanceof Error ? error.message : "";
        if (code === ReplaySharer.NO_FILE)
            return ReplayShareBox.NO_FILE;
        if (code === ReplayNameVeil.LEAKED)
            return ReplayShareBox.LEAKED;
        return /^(?:exists|upload|remove) 40[13]$/.test(code) ? ReplayShareBox.NEEDS_RULE : ReplayShareBox.FAILED;
    }
    async run(waiting, work) {
        this.holder.innerHTML = ReplayShareBox.noteHtml(waiting);
        try {
            await work();
        }
        catch (error) {
            console.warn("replay share", error);
            this.holder.innerHTML = ReplayShareBox.noteHtml(ReplayShareBox.errorText(error));
        }
    }
    paintShared(note) {
        const address = AccountHtml.esc(SharedReplayAddress.of(this.key, this.base));
        this.holder.innerHTML = '<input type="text" readonly value="' + address + '"><button type="button" data-act="copy">주소 복사</button>'
            + '<button type="button" data-act="stop">공유 끝내기</button>' + ReplayShareBox.noteHtml(note);
        this.onPress("copy", () => this.copy());
        this.onPress("stop", () => this.stop());
    }
    paintOff(note) {
        this.holder.innerHTML = '<button type="button" data-act="make">공유 링크 만들기</button>' + ReplayShareBox.noteHtml(note);
        this.onPress("make", () => this.make());
    }
    async copy() {
        const field = this.holder.querySelector("input"), note = this.holder.querySelector("p");
        if (!field || !note)
            return;
        field.select();
        try {
            await navigator.clipboard.writeText(field.value);
            note.textContent = ReplayShareBox.COPIED;
        }
        catch (error) {
            note.textContent = ReplayShareBox.COPY_BY_HAND;
        }
    }
    onPress(act, work) {
        const button = this.holder.querySelector('[data-act="' + act + '"]');
        if (button)
            button.onclick = () => { void work(); };
    }
    static noteHtml(text) {
        return "<p>" + AccountHtml.esc(text) + "</p>";
    }
}
ReplayShareBox.CHECKING = "공유 중인지 확인하는 중…";
ReplayShareBox.MAKING = "이름을 가리고 공유 링크를 만드는 중…";
ReplayShareBox.STOPPING = "공유를 끝내는 중…";
ReplayShareBox.READY = "로그인 없이 누구나 볼 수 있는 주소예요. 학생 이름은 '블루 1', '레드 2'처럼 바뀌어 보입니다.";
ReplayShareBox.OFF = "공유하지 않는 경기예요. 공유 링크를 만들면 로그인 없이 누구나 볼 수 있어요. 학생 이름은 가려집니다.";
ReplayShareBox.STOPPED = "공유를 끝냈어요. 보냈던 주소는 이제 열리지 않습니다.";
ReplayShareBox.COPIED = "주소를 복사했어요.";
ReplayShareBox.COPY_BY_HAND = "주소를 길게 누르거나 Ctrl+C 로 복사해 주세요.";
ReplayShareBox.NEEDS_RULE = "Firebase 콘솔 → Storage → 규칙에 저장소규칙.txt 내용을 먼저 게시해 주세요.";
ReplayShareBox.NO_FILE = "이 경기는 다시보기 파일이 없어서 공유할 수 없어요.";
ReplayShareBox.LEAKED = "이름을 다 가리지 못해서 공유하지 않았어요.";
ReplayShareBox.FAILED = "처리하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.";
class SharedReplayCurtain {
    show(text, again) {
        const curtain = this.element();
        curtain.innerHTML = "<p>" + AccountHtml.esc(text) + "</p>" + (again ? '<button type="button" class="st-btn" style="width:auto;padding:12px 32px">' + SharedReplayCurtain.AGAIN + "</button>" : "");
        const button = curtain.querySelector("button");
        if (button)
            button.onclick = again;
    }
    hide() {
        const curtain = document.getElementById(SharedReplayCurtain.ID);
        if (curtain)
            curtain.remove();
    }
    element() {
        const found = document.getElementById(SharedReplayCurtain.ID);
        if (found)
            return found;
        const curtain = document.createElement("div");
        curtain.id = SharedReplayCurtain.ID;
        curtain.style.cssText = "position:fixed;inset:0;z-index:2000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;background:#101813;color:#F4F6F1;font-size:18px;font-weight:700;text-align:center;";
        document.body.appendChild(curtain);
        return curtain;
    }
}
SharedReplayCurtain.LOADING = "다시보기를 불러오는 중…";
SharedReplayCurtain.CLOSED = "다시보기를 닫았어요.";
SharedReplayCurtain.GONE = "공유가 끝났거나 없는 다시보기예요.";
SharedReplayCurtain.FAILED = "다시보기를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.";
SharedReplayCurtain.AGAIN = "다시 보기";
SharedReplayCurtain.ID = "rpShareCurtain";
class SharedReplayVisit {
    constructor(key, play) {
        this.key = key;
        this.play = play;
        this.curtain = new SharedReplayCurtain();
    }
    async start() {
        this.curtain.show(SharedReplayCurtain.LOADING, null);
        const store = SharedReplayStore.forVisitor();
        let decoded = { kind: "empty" };
        try {
            const packed = store ? await store.download(this.key) : null;
            if (packed)
                decoded = await ReplayFormat.decode(packed);
        }
        catch (error) {
            console.warn("shared replay", error);
            this.curtain.show(SharedReplayCurtain.FAILED, () => { void this.start(); });
            return;
        }
        if (decoded.kind === "ok")
            this.begin(decoded.file);
        else
            this.curtain.show(SharedReplayCurtain.GONE, null);
    }
    begin(file) {
        this.curtain.hide();
        this.play(file, () => this.curtain.show(SharedReplayCurtain.CLOSED, () => this.begin(file)));
    }
}
