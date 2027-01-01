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
    async share(key) {
        if (await this.shared.exists(key))
            return;
        const packed = await this.source.download(key);
        const decoded = packed ? await ReplayFormat.decode(packed) : { kind: "empty" };
        if (decoded.kind !== "ok")
            throw new Error(ReplaySharer.NO_FILE);
        await this.shared.upload(key, await ReplayFormat.encode(ReplayNameVeil.cover(decoded.file)));
    }
}
ReplaySharer.NO_FILE = "no-file";
class ReplayShareButton {
    constructor(sharer, button, note) {
        this.sharer = sharer;
        this.button = button;
        this.note = note;
    }
    async press(key, base) {
        if (this.button.getAttribute("aria-busy") === "true")
            return;
        this.button.setAttribute("aria-busy", "true");
        this.say("");
        this.button.textContent = ReplayShareButton.MAKING;
        const address = SharedReplayAddress.of(key, base);
        const copied = ReplayShareButton.copy(address);
        try {
            await this.sharer.share(key);
            if (await copied)
                await this.flashCopied();
            else
                this.say(ReplayShareButton.COPY_BY_HAND + address);
        }
        catch (error) {
            console.warn("replay share", error);
            this.say(ReplayShareButton.errorText(error));
        }
        this.button.textContent = ReplayShareButton.IDLE;
        this.button.removeAttribute("aria-busy");
    }
    static errorText(error) {
        const code = error instanceof Error ? error.message : "";
        if (code === ReplaySharer.NO_FILE)
            return ReplayShareButton.NO_FILE;
        if (code === ReplayNameVeil.LEAKED)
            return ReplayShareButton.LEAKED;
        return /^(?:exists|upload) 40[13]$/.test(code) ? ReplayShareButton.NEEDS_RULE : ReplayShareButton.FAILED;
    }
    static async copy(address) {
        try {
            await navigator.clipboard.writeText(address);
            return true;
        }
        catch (error) {
            return false;
        }
    }
    async flashCopied() {
        this.button.textContent = ReplayShareButton.COPIED;
        await new Promise((resolve) => window.setTimeout(resolve, ReplayShareButton.SHOW_MS));
    }
    say(text) {
        this.note.textContent = text;
        this.note.hidden = !text;
    }
}
ReplayShareButton.IDLE = "🔗 공유 링크";
ReplayShareButton.MAKING = "만드는 중…";
ReplayShareButton.COPIED = "✓ 복사했어요";
ReplayShareButton.SHOW_MS = 2500;
ReplayShareButton.COPY_BY_HAND = "자동으로 복사하지 못했어요. 이 주소를 직접 복사해 주세요: ";
ReplayShareButton.NEEDS_RULE = "Firebase 콘솔 → Storage → 규칙에 저장소규칙.txt 내용을 먼저 게시해 주세요. 방금 복사된 주소는 아직 열리지 않습니다.";
ReplayShareButton.NO_FILE = "이 경기는 다시보기 파일이 없어서 공유할 수 없어요.";
ReplayShareButton.LEAKED = "이름을 다 가리지 못해서 공유하지 않았어요.";
ReplayShareButton.FAILED = "공유 링크를 만들지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.";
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
