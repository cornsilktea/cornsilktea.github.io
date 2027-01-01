"use strict";
class TeamBattleMatchFilter {
    constructor() {
        this.char = "";
        this.text = "";
    }
    static charCounts(rows) {
        const counts = {};
        rows.forEach((row) => { counts[row.c] = (counts[row.c] || 0) + 1; });
        return Object.keys(counts).map((char) => ({ char, count: counts[char] })).sort((a, b) => b.count - a.count || (a.char < b.char ? -1 : 1));
    }
    active() {
        return !!this.char || !!this.text.trim();
    }
    matches(row) {
        if (this.char && row.c !== this.char)
            return false;
        const word = TeamBattleMatchFilter.squeeze(this.text).slice(0, TeamBattleArchive.NAME_CHARS);
        if (!word)
            return true;
        return row.n.split(",").some((name) => TeamBattleMatchFilter.squeeze(name).indexOf(word) >= 0);
    }
    static squeeze(text) {
        return String(text || "").replace(/\s+/g, "").toLowerCase();
    }
}
class TeamBattleFilterSummary {
    constructor(node) {
        this.node = node;
    }
    static from(raw) {
        return new TeamBattleFilterSummary(raw && typeof raw === "object" ? raw : null);
    }
    text(filter) {
        if (filter.text.trim())
            return "";
        const count = this.countOf(filter.char);
        if (!count || count.games <= 0)
            return "";
        const rate = Math.round(count.mvps / count.games * 1000) / 10;
        return count.wins + "승 " + count.losses + "패 · MVP " + count.mvps + "회(" + rate + "%)";
    }
    countOf(char) {
        const node = this.node;
        if (!node)
            return null;
        const num = (value) => Math.max(0, Math.floor(Number(value) || 0));
        if (!char) {
            const games = num(node.g), wins = num(node.w);
            return { games, wins, losses: "l" in node ? num(node.l) : Math.max(0, games - wins), mvps: num(node.m) };
        }
        const chars = node.c && typeof node.c === "object" ? node.c : {};
        const one = chars[char] && typeof chars[char] === "object" ? chars[char] : null;
        if (!one)
            return null;
        const games = num(one.n), wins = num(one.w);
        return { games, wins, losses: Math.max(0, games - wins), mvps: num(one.m) };
    }
}
TeamBattleFilterSummary.STATS_PATH = "stats/teambattle";
class TeamBattleMatchLibrary {
    constructor(source) {
        this.source = source;
        this.rows = [];
        this.summary = TeamBattleFilterSummary.from(null);
        this.legacy = {};
        this.cache = {};
    }
    async load() {
        const readStats = this.source.readStats ? this.source.readStats().catch(() => null) : Promise.resolve(null);
        const [listRaw, legacyRaw, statsRaw] = await Promise.all([this.source.readList(), this.source.readLegacy().catch(() => null), readStats]);
        this.summary = TeamBattleFilterSummary.from(statsRaw);
        const rows = TeamBattleArchive.rows(listRaw);
        const listed = {};
        rows.forEach((row) => { listed[row.key] = true; });
        const unlisted = [];
        TeamBattleRing.entries(legacyRaw).forEach((entry) => {
            this.legacy[entry.id] = entry;
            if (!listed[entry.id])
                unlisted.push(entry);
        });
        const shownLegacy = TeamBattleMatchLibrary.SHOWS_LEGACY ? unlisted : [];
        this.rows = rows.concat(shownLegacy.map((entry) => TeamBattleArchive.legacyRow(entry)))
            .sort((a, b) => b.at - a.at || (a.key < b.key ? 1 : -1));
        this.moveLegacy(unlisted);
        return this.rows;
    }
    async entries(rows) {
        const found = new Array(rows.length).fill(null);
        let next = 0;
        const worker = async () => {
            while (next < rows.length) {
                const index = next++;
                found[index] = await this.entryOf(rows[index]);
            }
        };
        const workers = [];
        for (let i = 0; i < Math.min(TeamBattleMatchLibrary.PARALLEL, rows.length); i++)
            workers.push(worker());
        await Promise.all(workers);
        return found.filter((entry) => !!entry);
    }
    async entryOf(row) {
        if (row.key in this.cache)
            return this.cache[row.key];
        let entry = null;
        try {
            const match = TeamBattleArchive.decode(await this.source.readMatch(row.key), row.key);
            entry = match ? TeamBattleArchive.entryOf(match, row, this.source.uid) : null;
        }
        catch (error) {
            entry = null;
        }
        if (entry && !entry.at)
            entry.at = row.at;
        if (entry)
            entry.win = row.r === 1;
        const result = entry || (TeamBattleMatchLibrary.SHOWS_LEGACY ? this.legacy[row.key] : null) || null;
        this.cache[row.key] = result;
        return result;
    }
    moveLegacy(unlisted) {
        const write = this.source.writeRoot;
        if (!write || !unlisted.length)
            return;
        const uid = this.source.uid;
        unlisted.forEach((entry) => {
            write({ [TeamBattleArchive.pathOf(entry.id)]: TeamBattleArchive.fromLegacy(entry, uid) }).catch(() => undefined);
        });
        const rows = {};
        unlisted.forEach((entry) => {
            rows[TeamBattleArchive.listAddress(uid, entry.id)] = TeamBattleArchive.rowOf(entry.players, entry.myIndex, entry.win, entry.at);
        });
        write(rows).catch(() => undefined);
    }
}
TeamBattleMatchLibrary.PARALLEL = 6;
TeamBattleMatchLibrary.SHOWS_LEGACY = false;
class TeamBattleCharPicker {
    constructor(look) {
        this.look = look;
    }
    buttonHtml(chosen, count) {
        if (!chosen)
            return TeamBattleCharPicker.TITLE + " ▾";
        return this.faceHtml(chosen) + AccountHtml.esc(this.look.labelOf(chosen).name) + " <small>" + count + "</small> ▾";
    }
    panelHtml(counts, chosen) {
        const groups = [];
        counts.forEach((item) => {
            const group = this.look.groupOf ? this.look.groupOf(item.char) : TeamBattleCharPicker.OTHER;
            let slot = groups.find((g) => g.group.id === group.id);
            if (!slot) {
                slot = { group, items: [] };
                groups.push(slot);
            }
            slot.items.push(item);
        });
        groups.sort((a, b) => a.group.order - b.group.order);
        const heads = groups.map((slot) => "<th>" + AccountHtml.esc(slot.group.name) + "</th>").join("");
        const cells = groups.map((slot) => '<td><div class="tbm-cell">' + slot.items.map((item) => this.chipHtml(item, chosen)).join("") + "</div></td>").join("");
        return '<div class="tbm-pop-head"><b>' + TeamBattleCharPicker.TITLE + '</b><button type="button" class="tbm-pop-close" data-picker-close>' + TeamBattleCharPicker.CLOSE + "</button></div>"
            + '<table class="tbm-groups"><thead><tr>' + heads + "</tr></thead><tbody><tr>" + cells + "</tr></tbody></table>";
    }
    chipHtml(item, chosen) {
        return '<button type="button" class="tbm-chip' + (chosen === item.char ? " on" : "") + '" data-char="' + AccountHtml.esc(item.char) + '">'
            + this.faceHtml(item.char) + AccountHtml.esc(this.look.labelOf(item.char).name) + " <small>" + item.count + "</small></button>";
    }
    faceHtml(char) {
        const face = this.look.faceOf(char);
        return face ? '<img alt="" src="' + AccountHtml.esc(face) + '">' : "";
    }
}
TeamBattleCharPicker.TITLE = "캐릭터 필터";
TeamBattleCharPicker.CLOSE = "닫기";
TeamBattleCharPicker.OTHER = { id: "", name: "기타", order: 99 };
class TeamBattleMatchBrowser {
    constructor(parts, look, onPick, onReplay = null) {
        this.parts = parts;
        this.look = look;
        this.onPick = onPick;
        this.onReplay = onReplay;
        this.library = null;
        this.filter = new TeamBattleMatchFilter();
        this.shown = [];
        this.picked = [];
        this.seq = 0;
        this.searchTimer = 0;
        this.loadedRows = 0;
        TeamBattleMatchBrowser.ensureStyle();
        this.picker = new TeamBattleCharPicker(look);
        parts.list.onclick = (event) => {
            const target = event.target;
            const replay = target && target.closest ? target.closest("[data-replay]") : null;
            if (replay && this.onReplay) {
                const picked = this.shown[Number(replay.getAttribute("data-replay"))];
                if (picked)
                    this.onReplay(picked);
                return;
            }
            const button = target && target.closest ? target.closest("[data-recent]") : null;
            if (!button)
                return;
            const entry = this.shown[Number(button.getAttribute("data-recent"))];
            if (entry)
                this.onPick(entry);
        };
        parts.more.onclick = () => { this.showMore(); };
        parts.filter.onclick = (event) => {
            const target = event.target;
            if (!target || !target.closest)
                return;
            if (target.closest("[data-picker]")) {
                this.togglePicker();
                return;
            }
            if (target.closest("[data-picker-close]")) {
                this.showPicker(false);
                return;
            }
            const chip = target.closest("[data-char]");
            if (!chip)
                return;
            this.filter.char = chip.getAttribute("data-char") || "";
            this.showPicker(false);
            this.paintChips();
            this.restart();
        };
    }
    open(source, notReady) {
        const seq = ++this.seq;
        this.reset();
        if (!source) {
            this.setMessage(notReady);
            return;
        }
        const library = new TeamBattleMatchLibrary(source);
        this.library = library;
        this.setMessage(TeamBattleMatchBrowser.LOADING);
        library.load().then(() => {
            if (seq !== this.seq)
                return;
            this.buildFilter();
            this.restart();
        }).catch(() => { if (seq === this.seq)
            this.setMessage(TeamBattleMatchBrowser.FAILED); });
    }
    showMessage(text) {
        ++this.seq;
        this.reset();
        this.setMessage(text);
    }
    reset() {
        this.library = null;
        this.filter.char = "";
        this.filter.text = "";
        this.shown = [];
        this.loadedRows = 0;
        this.picked = [];
        window.clearTimeout(this.searchTimer);
        this.parts.filter.innerHTML = "";
        this.parts.list.innerHTML = "";
        this.parts.more.hidden = true;
    }
    setMessage(text) {
        this.parts.msg.textContent = text;
    }
    buildFilter() {
        const library = this.library;
        if (!library || !library.rows.length) {
            this.parts.filter.innerHTML = "";
            return;
        }
        this.parts.filter.innerHTML = '<div class="tbm-bar"><button type="button" class="tbm-chip tbm-all" data-char=""></button><button type="button" class="tbm-chip tbm-pick" data-picker aria-haspopup="true"></button><span class="tbm-sum"></span>'
            + '<input class="tbm-search" type="search" autocomplete="off" placeholder="' + AccountHtml.esc(TeamBattleMatchBrowser.SEARCH_PLACEHOLDER) + '"></div><div class="tbm-pop" hidden></div>';
        const box = this.parts.filter.querySelector("input");
        if (box)
            box.oninput = () => {
                window.clearTimeout(this.searchTimer);
                this.searchTimer = window.setTimeout(() => { this.filter.text = box.value; this.restart(); }, TeamBattleMatchBrowser.SEARCH_DELAY_MS);
            };
        this.paintChips();
    }
    paintChips() {
        const library = this.library, root = this.parts.filter;
        const all = root.querySelector(".tbm-all"), pick = root.querySelector(".tbm-pick"), pop = root.querySelector(".tbm-pop");
        if (!library || !all || !pick || !pop)
            return;
        const counts = TeamBattleMatchFilter.charCounts(library.rows);
        const chosen = counts.find((item) => item.char === this.filter.char);
        all.classList.toggle("on", !this.filter.char);
        all.innerHTML = TeamBattleMatchBrowser.ALL + " <small>" + library.rows.length + "</small>";
        pick.classList.toggle("on", !!this.filter.char);
        pick.innerHTML = this.picker.buttonHtml(this.filter.char, chosen ? chosen.count : 0);
        pop.innerHTML = this.picker.panelHtml(counts, this.filter.char);
    }
    togglePicker() {
        const pop = this.parts.filter.querySelector(".tbm-pop");
        if (pop)
            this.showPicker(pop.hasAttribute("hidden"));
    }
    showPicker(open) {
        const pop = this.parts.filter.querySelector(".tbm-pop"), pick = this.parts.filter.querySelector(".tbm-pick");
        if (pop)
            pop.hidden = !open;
        if (pick)
            pick.setAttribute("aria-expanded", open ? "true" : "false");
    }
    restart() {
        const library = this.library;
        if (!library)
            return;
        ++this.seq;
        this.picked = library.rows.filter((row) => this.filter.matches(row));
        this.paintSummary(library);
        this.shown = [];
        this.loadedRows = 0;
        this.parts.list.innerHTML = "";
        this.parts.more.hidden = true;
        if (!library.rows.length) {
            this.setMessage(TeamBattleMatchBrowser.EMPTY);
            return;
        }
        if (!this.picked.length) {
            this.setMessage(TeamBattleMatchBrowser.NO_MATCH);
            return;
        }
        this.setMessage("");
        this.showMore();
    }
    paintSummary(library) {
        const box = this.parts.filter.querySelector(".tbm-sum");
        if (box)
            box.textContent = library.summary.text(this.filter);
    }
    showMore() {
        const library = this.library;
        if (!library)
            return;
        const seq = this.seq;
        const start = this.loadedRows;
        const rows = this.picked.slice(start, start + TeamBattleMatchBrowser.PAGE);
        if (!rows.length) {
            this.parts.more.hidden = true;
            return;
        }
        this.parts.more.disabled = true;
        this.parts.more.textContent = TeamBattleMatchBrowser.LOADING;
        library.entries(rows).then((entries) => {
            if (seq !== this.seq)
                return;
            this.loadedRows += rows.length;
            this.shown = this.shown.concat(entries);
            this.parts.list.innerHTML = TeamBattleRecentBlock.listHtml(this.shown, (id) => this.look.labelOf(id), !!this.onReplay);
            this.paintMore();
        }).catch(() => { if (seq === this.seq)
            this.setMessage(TeamBattleMatchBrowser.FAILED); });
    }
    paintMore() {
        const left = this.picked.length - this.loadedRows;
        this.parts.more.disabled = false;
        this.parts.more.hidden = left <= 0;
        this.parts.more.textContent = "더 보기 (" + left + "경기 남음)";
    }
    static ensureStyle() {
        if (typeof document === "undefined" || document.getElementById(TeamBattleMatchBrowser.STYLE_ID))
            return;
        const style = document.createElement("style");
        style.id = TeamBattleMatchBrowser.STYLE_ID;
        style.textContent = TeamBattleMatchBrowser.STYLE;
        document.head.appendChild(style);
    }
}
TeamBattleMatchBrowser.PAGE = 20;
TeamBattleMatchBrowser.SEARCH_DELAY_MS = 250;
TeamBattleMatchBrowser.EMPTY = "아직 기록된 대회모드 경기가 없어요.";
TeamBattleMatchBrowser.NO_MATCH = "조건에 맞는 경기가 없어요.";
TeamBattleMatchBrowser.LOADING = "불러오는 중…";
TeamBattleMatchBrowser.FAILED = "최근 매치를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.";
TeamBattleMatchBrowser.ALL = "전체";
TeamBattleMatchBrowser.SEARCH_PLACEHOLDER = "같이 뛴 사람 이름 검색";
TeamBattleMatchBrowser.STYLE_ID = "tbmStyle";
TeamBattleMatchBrowser.STYLE = [
    ".tbm-filter{margin:8px 0 10px;}",
    ".tbm-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;}",
    ".tbm-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 10px 4px 4px;border-radius:999px;border:1px solid rgba(238,242,238,.25);background:rgba(255,255,255,.06);color:#EEF2EE;font:inherit;font-size:13px;font-weight:700;cursor:pointer;}",
    ".tbm-chip.tbm-all{padding-left:10px;}",
    ".tbm-chip img{width:26px;height:26px;border-radius:50%;object-fit:cover;background:rgba(0,0,0,.3);}",
    ".tbm-chip small{font-size:11px;color:#A3B0A6;}",
    ".tbm-chip.on{background:#D97B4F;border-color:#D97B4F;color:#fff;}",
    ".tbm-chip.on small{color:#FBE3D6;}",
    ".tbm-chip.tbm-pick{padding-left:10px;}",
    ".tbm-chip.tbm-pick:has(img){padding-left:4px;}",
    ".tbm-sum{margin-left:4px;font-size:13px;font-weight:700;color:#C9D3CB;white-space:nowrap;}",
    ".tbm-sum:empty{display:none;}",
    ".tbm-search{margin-left:auto;flex:0 1 220px;min-width:140px;box-sizing:border-box;padding:8px 12px;border-radius:8px;border:1px solid rgba(238,242,238,.3);background:rgba(0,0,0,.3);color:#EEF2EE;font:inherit;font-size:14px;}",
    ".tbm-search::placeholder{color:#8E9A91;}",
    ".tbm-pop{margin-top:8px;width:max-content;max-width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid rgba(238,242,238,.25);background:#1B231F;color:#EEF2EE;box-shadow:0 6px 20px rgba(0,0,0,.35);}",
    ".tbm-pop[hidden]{display:none;}",
    ".tbm-pop-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px;font-size:15px;}",
    ".tbm-pop-close{padding:4px 12px;border-radius:8px;border:1px solid rgba(238,242,238,.3);background:rgba(255,255,255,.06);color:inherit;font:inherit;font-size:13px;font-weight:700;cursor:pointer;}",
    ".tbm-groups{border-collapse:collapse;}",
    ".tbm-groups th{padding:0 10px 6px;text-align:left;white-space:nowrap;font-size:13px;color:#D97B4F;border-bottom:1px solid rgba(238,242,238,.12);}",
    ".tbm-groups td{padding:8px 10px 0;vertical-align:top;}",
    ".tbm-groups th:first-child,.tbm-groups td:first-child{padding-left:0;}",
    ".tbm-groups th+th,.tbm-groups td+td{border-left:1px solid rgba(238,242,238,.12);}",
    ".tbm-cell{display:flex;flex-wrap:wrap;gap:6px;}",
    ".tbm-cell .tbm-chip{white-space:nowrap;}",
    "@media (max-width:640px){.tbm-search{flex-basis:100%;margin-left:0;}}",
    ".tbm-more{display:block;width:100%;margin-top:10px;}"
].join("\n");
class ReplayKeepRule {
    static keeps(humanCount) {
        return humanCount >= ReplayKeepRule.MIN_HUMANS;
    }
    static keepsMatch(match) {
        return ReplayKeepRule.keeps(match.players.filter((line) => !line.ai).length);
    }
}
ReplayKeepRule.MIN_HUMANS = 3;
class ReplayStore {
    constructor(bucket, token) {
        this.bucket = bucket;
        this.token = token;
    }
    static current() {
        const user = window.PORTAL_USER;
        return user ? ReplayStore.forToken(() => user.getToken()) : null;
    }
    static forToken(token) {
        const config = window.PORTAL_CONFIG;
        return config && config.STORAGE_BUCKET ? new ReplayStore(config.STORAGE_BUCKET, token) : null;
    }
    static fileName(key) {
        return ReplayStore.FOLDER + key + ".gz";
    }
    async upload(key, blob) {
        const url = ReplayStore.HOST + this.bucket + "/o?uploadType=media&name=" + encodeURIComponent(this.nameOf(key));
        const reply = await fetch(url, { method: "POST", headers: await this.headers({ "Content-Type": ReplayStore.MIME }), body: blob });
        if (!reply.ok)
            throw new Error("upload " + reply.status);
    }
    async download(key) {
        const reply = await fetch(this.objectUrl(key) + "?alt=media", { headers: await this.headers({}) });
        if (reply.status === 404)
            return null;
        if (!reply.ok)
            throw new Error("download " + reply.status);
        return reply.blob();
    }
    async remove(key) {
        const reply = await fetch(this.objectUrl(key), { method: "DELETE", headers: await this.headers({}) });
        if (!reply.ok && reply.status !== 404)
            throw new Error("remove " + reply.status);
    }
    nameOf(key) {
        return ReplayStore.fileName(key);
    }
    objectUrl(key) {
        return ReplayStore.HOST + this.bucket + "/o/" + encodeURIComponent(this.nameOf(key));
    }
    async headers(extra) {
        const token = await this.token();
        return token ? Object.assign({ Authorization: "Firebase " + token }, extra) : extra;
    }
}
ReplayStore.HOST = "https://firebasestorage.googleapis.com/v0/b/";
ReplayStore.FOLDER = "replays/teambattle/";
ReplayStore.MIME = "application/gzip";
