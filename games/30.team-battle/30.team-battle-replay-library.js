"use strict";
class ReplayLibraryLoader {
    constructor(io) {
        this.io = io;
        this.matches = [];
        this.hasOlder = true;
        this.batches = 0;
    }
    reset() {
        this.matches = [];
        this.hasOlder = true;
        this.batches = 0;
    }
    get replayable() {
        return this.matches.filter((match) => match.replay);
    }
    get loadedBatches() {
        return this.batches;
    }
    static paramsBefore(oldestAt) {
        return 'orderBy="at"&startAt=' + ReplayLibraryLoader.FIRST_REPLAY_AT + "&limitToLast=" + ReplayLibraryLoader.BATCH + (oldestAt > 0 ? "&endAt=" + (oldestAt - 1) : "");
    }
    static decodeAll(raw) {
        const record = AccountShape.slots(raw);
        return Object.keys(record).map((key) => TeamBattleArchive.decode(record[key], key))
            .filter((match) => !!match)
            .sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
    }
    async loadMore() {
        if (!this.hasOlder)
            return 0;
        const oldest = this.matches.length ? this.matches[this.matches.length - 1].at : 0;
        const raw = await this.io.query(TeamBattleArchive.ROOT, ReplayLibraryLoader.paramsBefore(oldest));
        const count = Object.keys(AccountShape.slots(raw)).length;
        const known = {};
        this.matches.forEach((match) => { known[match.id] = true; });
        const fresh = ReplayLibraryLoader.decodeAll(raw).filter((match) => !known[match.id]);
        this.matches = this.matches.concat(fresh);
        this.hasOlder = count >= ReplayLibraryLoader.BATCH && oldest !== (this.matches.length ? this.matches[this.matches.length - 1].at : 0);
        this.batches++;
        return fresh.length;
    }
}
ReplayLibraryLoader.BATCH = 1000;
ReplayLibraryLoader.FIRST_REPLAY_AT = Date.UTC(2026, 11, 11, 15);
class ReplayCleaner {
    constructor(io) {
        this.io = io;
    }
    async findSmall() {
        const loader = new ReplayLibraryLoader(this.io);
        while (loader.hasOlder)
            await loader.loadMore();
        return loader.replayable.filter((match) => !ReplayKeepRule.keepsMatch(match));
    }
    async remove(matches, onProgress) {
        const result = { removed: 0, failed: 0 };
        let next = 0;
        const worker = async () => {
            while (next < matches.length) {
                if (await this.removeOne(matches[next++].id))
                    result.removed++;
                else
                    result.failed++;
                onProgress(result.removed + result.failed);
            }
        };
        await Promise.all(Array.from({ length: Math.min(ReplayCleaner.PARALLEL, matches.length) }, () => worker()));
        return result;
    }
    async removeOne(key) {
        try {
            await this.io.dropReplay(key);
            await this.io.patch({ [TeamBattleArchive.pathOf(key) + "/rp"]: null });
            return true;
        }
        catch (error) {
            return false;
        }
    }
}
ReplayCleaner.PARALLEL = 6;
class ReplayCleanerPanel {
    constructor(io, parts, ask, afterClean) {
        this.parts = parts;
        this.ask = ask;
        this.afterClean = afterClean;
        this.cleaner = new ReplayCleaner(io);
    }
    static confirmText(count) {
        return "사람이 1~2명만 뛴 경기의 다시보기 " + count + "개를 지울까요?\n경기 결과와 통계는 그대로 남고 다시보기만 사라집니다.\n지운 다시보기는 되돌릴 수 없습니다.";
    }
    static resultText(result) {
        return "다시보기 " + result.removed + "개를 지웠어요." + (result.failed ? " " + result.failed + "개는 지우지 못했어요. 버튼을 다시 눌러 주세요." : "");
    }
    bind() {
        this.parts.button.onclick = () => { void this.run(); };
    }
    async run() {
        this.parts.button.disabled = true;
        try {
            await this.clean();
        }
        catch (error) {
            this.say(ReplayCleanerPanel.FAILED);
        }
        finally {
            this.parts.button.disabled = false;
        }
    }
    async clean() {
        this.say(ReplayCleanerPanel.SEARCHING);
        const small = await this.cleaner.findSmall();
        if (!small.length) {
            this.say(ReplayCleanerPanel.NOTHING);
            return;
        }
        if (!this.ask(ReplayCleanerPanel.confirmText(small.length))) {
            this.say("");
            return;
        }
        const result = await this.cleaner.remove(small, (done) => this.say("지우는 중… " + done + " / " + small.length));
        this.say(ReplayCleanerPanel.resultText(result));
        await this.afterClean();
    }
    say(text) {
        this.parts.msg.textContent = text;
    }
}
ReplayCleanerPanel.SEARCHING = "지울 다시보기를 찾는 중…";
ReplayCleanerPanel.NOTHING = "사람이 1~2명만 뛴 다시보기가 없어요.";
ReplayCleanerPanel.FAILED = "경기 보관소를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.";
class ReplayLibraryFilter {
    constructor() {
        this.cls = "";
        this.char = "";
        this.text = "";
    }
    active() {
        return !!(this.cls || this.char || this.text.trim());
    }
    matches(match) {
        const players = match.players;
        if (this.cls && !players.some((line) => !line.ai && line.cls === this.cls))
            return false;
        if (this.char && !players.some((line) => line.char === this.char))
            return false;
        const text = this.text.trim();
        if (text && !players.some((line) => !line.ai && String(line.name || "").indexOf(text) >= 0))
            return false;
        return true;
    }
}
class ReplayLibraryRow {
    static teamName(match, team) {
        const chosen = match.teamNames ? (team === 0 ? match.teamNames.blue : match.teamNames.red) : "";
        if (chosen && chosen !== TeamBattleRecentBlock.DEFAULT_NAME)
            return chosen;
        return team === 0 ? "블루팀" : "레드팀";
    }
    static outcomeText(match) {
        return match.winner === 0 || match.winner === 1 ? ReplayLibraryRow.teamName(match, match.winner) + " 승" : "무승부";
    }
    static outcomeClass(match) {
        return match.winner === 0 ? "blue" : match.winner === 1 ? "red" : "draw";
    }
    static html(match, index, labelOf) {
        const esc = AccountHtml.esc;
        const side = (team) => match.players.filter((line) => line.team === team)
            .map((line) => (line.ai ? "🤖 " : "") + esc(line.name) + " <small>" + esc(labelOf(line.char)) + "</small>" + (line.left ? "(나감)" : "")).join(" · ");
        const replay = '<span class="rpl-replay" role="button" data-replay="' + index + '">' + ReplayLibraryRow.REPLAY_TEXT + "</span>";
        const share = '<span class="rpl-share" role="button" data-share="' + index + '">' + ReplayLibraryRow.SHARE_TEXT + "</span>";
        return '<div class="rpl-item ' + ReplayLibraryRow.outcomeClass(match) + '" data-match="' + index + '">'
            + '<span class="rpl-head"><b>' + esc(ReplayLibraryRow.outcomeText(match)) + "</b><small>" + esc(RecentBlockList.whenText(match.at)) + "</small></span>"
            + '<span class="rpl-score"><span class="b">' + match.score[0] + '</span> : <span class="r">' + match.score[1] + "</span></span>"
            + '<span class="rpl-teams"><span><i class="b">' + esc(ReplayLibraryRow.teamName(match, 0)) + "</i>" + side(0) + "</span>"
            + '<span><i class="r">' + esc(ReplayLibraryRow.teamName(match, 1)) + "</i>" + side(1) + "</span></span>"
            + '<span class="rpl-acts">' + replay + share + "</span></div>"
            + '<div class="rpl-sharebox" data-sharebox="' + index + '" hidden></div>'
            + '<div class="rpl-detail" data-detail="' + index + '" hidden></div>';
    }
}
ReplayLibraryRow.REPLAY_TEXT = "▶ 다시보기";
ReplayLibraryRow.SHARE_TEXT = "공유 링크";
class ReplayLibraryPager {
    static pageCount(total) {
        return Math.max(1, Math.ceil(total / ReplayLibraryPager.PAGE));
    }
    static slice(items, page) {
        return items.slice(page * ReplayLibraryPager.PAGE, (page + 1) * ReplayLibraryPager.PAGE);
    }
    static html(page, total) {
        const pages = ReplayLibraryPager.pageCount(total);
        if (pages <= 1)
            return "";
        const first = Math.max(0, page - ReplayLibraryPager.WINDOW), last = Math.min(pages - 1, page + ReplayLibraryPager.WINDOW);
        let html = '<button type="button" data-page="' + (page - 1) + '"' + (page <= 0 ? " disabled" : "") + ">이전</button>";
        if (first > 0)
            html += '<button type="button" data-page="0">1</button>' + (first > 1 ? "<span>…</span>" : "");
        for (let i = first; i <= last; i++)
            html += '<button type="button" data-page="' + i + '"' + (i === page ? ' class="on"' : "") + ">" + (i + 1) + "</button>";
        if (last < pages - 1)
            html += (last < pages - 2 ? "<span>…</span>" : "") + '<button type="button" data-page="' + (pages - 1) + '">' + pages + "</button>";
        html += '<button type="button" data-page="' + (page + 1) + '"' + (page >= pages - 1 ? " disabled" : "") + ">다음</button>";
        return html;
    }
}
ReplayLibraryPager.PAGE = 50;
ReplayLibraryPager.WINDOW = 4;
class ReplayLibraryPanel {
    constructor(io, parts, look) {
        this.parts = parts;
        this.look = look;
        this.filter = new ReplayLibraryFilter();
        this.picked = [];
        this.shown = [];
        this.page = 0;
        this.seq = 0;
        this.loading = false;
        this.failed = false;
        this.loader = new ReplayLibraryLoader(io);
    }
    bind() {
        ReplayLibraryPanel.ensureStyle();
        const parts = this.parts;
        parts.cls.innerHTML = '<option value="">반 ' + ReplayLibraryPanel.ALL + "</option>" + this.look.classes.map((item) => '<option value="' + AccountHtml.esc(item.id) + '">' + AccountHtml.esc(item.label) + "</option>").join("");
        parts.cls.onchange = () => { this.filter.cls = parts.cls.value; this.restart(); };
        parts.search.placeholder = ReplayLibraryPanel.SEARCH_PLACEHOLDER;
        parts.search.oninput = () => { this.filter.text = parts.search.value; this.restart(); };
        parts.refresh.onclick = () => { void this.reload(); };
        parts.older.onclick = () => { void this.loadOlder(); };
        parts.chars.onclick = (event) => {
            const chip = ReplayLibraryPanel.closest(event, "[data-char]");
            if (!chip)
                return;
            this.filter.char = chip.getAttribute("data-char") || "";
            this.paintChips();
            this.restart();
        };
        parts.pager.onclick = (event) => {
            const button = ReplayLibraryPanel.closest(event, "[data-page]");
            if (!button || button.disabled)
                return;
            this.page = Number(button.getAttribute("data-page")) || 0;
            this.paint();
            parts.list.scrollIntoView({ block: "start" });
        };
        parts.list.onclick = (event) => {
            const replay = ReplayLibraryPanel.closest(event, "[data-replay]");
            if (replay) {
                const match = this.shown[Number(replay.getAttribute("data-replay"))];
                if (match)
                    this.look.openReplay(match.id);
                return;
            }
            const share = ReplayLibraryPanel.closest(event, "[data-share]");
            if (share) {
                this.toggleShare(Number(share.getAttribute("data-share")));
                return;
            }
            const row = ReplayLibraryPanel.closest(event, "[data-match]");
            if (row)
                this.toggleDetail(Number(row.getAttribute("data-match")));
        };
        this.paintChips();
    }
    open() {
        if (!this.loader.loadedBatches && !this.loading)
            void this.reload();
    }
    async reload() {
        this.loader.reset();
        this.page = 0;
        await this.loadOlder();
    }
    async loadOlder() {
        if (this.loading)
            return;
        const seq = ++this.seq;
        this.loading = true;
        this.failed = false;
        this.paint();
        try {
            await this.loader.loadMore();
        }
        catch (error) {
            this.failed = true;
        }
        if (seq !== this.seq)
            return;
        this.loading = false;
        this.restart(true);
    }
    restart(keepPage = false) {
        this.picked = this.loader.replayable.filter((match) => this.filter.matches(match));
        if (!keepPage)
            this.page = 0;
        this.page = Math.min(this.page, ReplayLibraryPager.pageCount(this.picked.length) - 1);
        this.paint();
    }
    paintChips() {
        const all = '<button type="button" class="rpl-chip' + (this.filter.char ? "" : " on") + '" data-char="">캐릭터 ' + ReplayLibraryPanel.ALL + "</button>";
        this.parts.chars.innerHTML = all + this.look.chars.map((item) => '<button type="button" class="rpl-chip' + (this.filter.char === item.id ? " on" : "") + '" data-char="' + AccountHtml.esc(item.id) + '">' + AccountHtml.esc(item.label) + "</button>").join("");
    }
    summaryText() {
        const loaded = this.loader.replayable.length;
        if (this.loading)
            return ReplayLibraryPanel.LOADING;
        if (this.failed && !loaded)
            return ReplayLibraryPanel.FAILED;
        if (!loaded)
            return ReplayLibraryPanel.EMPTY;
        const head = this.filter.active() ? "불러온 다시보기 " + loaded + "개 중 조건에 맞는 경기 " + this.picked.length + "개" : "불러온 다시보기 " + loaded + "개";
        const tail = !this.picked.length ? " · " + ReplayLibraryPanel.NO_MATCH : " · " + (this.page + 1) + " / " + ReplayLibraryPager.pageCount(this.picked.length) + "쪽";
        return head + tail + (this.failed ? " · " + ReplayLibraryPanel.FAILED : "");
    }
    paint() {
        const parts = this.parts;
        parts.msg.textContent = this.summaryText();
        this.shown = ReplayLibraryPager.slice(this.picked, this.page);
        parts.list.innerHTML = this.loading ? "" : this.shown.map((match, index) => ReplayLibraryRow.html(match, index, (id) => this.look.labelOf(id))).join("");
        parts.pager.innerHTML = this.loading ? "" : ReplayLibraryPager.html(this.page, this.picked.length);
        parts.older.hidden = this.loading || !this.loader.hasOlder || !this.loader.matches.length;
        parts.older.textContent = this.filter.active() ? ReplayLibraryPanel.OLDER_SEARCH : ReplayLibraryPanel.OLDER;
        parts.refresh.disabled = this.loading;
    }
    toggleShare(index) {
        const holder = this.parts.list.querySelector('[data-sharebox="' + index + '"]');
        const match = this.shown[index];
        if (!holder || !match || !this.look.openShare)
            return;
        holder.hidden = !holder.hidden;
        if (!holder.hidden)
            this.look.openShare(match.id, holder);
    }
    toggleDetail(index) {
        const holder = this.parts.list.querySelector('[data-detail="' + index + '"]');
        const match = this.shown[index];
        if (!holder || !match)
            return;
        if (!holder.hidden) {
            holder.hidden = true;
            holder.innerHTML = "";
            return;
        }
        holder.innerHTML = "";
        holder.appendChild(this.look.boardOf(match));
        holder.hidden = false;
    }
    static closest(event, selector) {
        const target = event.target;
        return target && target.closest ? target.closest(selector) : null;
    }
    static ensureStyle() {
        if (document.getElementById(ReplayLibraryPanel.STYLE_ID))
            return;
        const style = document.createElement("style");
        style.id = ReplayLibraryPanel.STYLE_ID;
        style.textContent = ReplayLibraryPanel.STYLE;
        document.head.appendChild(style);
    }
}
ReplayLibraryPanel.LOADING = "경기 보관소를 불러오는 중…";
ReplayLibraryPanel.FAILED = "경기 보관소를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.";
ReplayLibraryPanel.EMPTY = "다시보기가 있는 경기가 없어요.";
ReplayLibraryPanel.NO_MATCH = "조건에 맞는 경기가 없어요.";
ReplayLibraryPanel.OLDER = "더 오래된 경기 불러오기";
ReplayLibraryPanel.OLDER_SEARCH = "더 오래된 경기에서도 찾기";
ReplayLibraryPanel.ALL = "전체";
ReplayLibraryPanel.SEARCH_PLACEHOLDER = "학생 이름 검색";
ReplayLibraryPanel.STYLE_ID = "rplStyle";
ReplayLibraryPanel.STYLE = [
    ".rpl-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0;}",
    ".rpl-chip{padding:4px 10px;border-radius:999px;border:1px solid rgba(127,127,127,.4);background:transparent;color:inherit;font:inherit;font-size:13px;font-weight:700;cursor:pointer;}",
    ".rpl-chip.on{background:#D97B4F;border-color:#D97B4F;color:#fff;}",
    ".rpl-list{display:flex;flex-direction:column;gap:6px;margin-top:8px;}",
    ".rpl-item{display:grid;grid-template-columns:120px 70px minmax(0,1fr) auto;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;border:2px solid transparent;cursor:pointer;}",
    ".rpl-item.blue{background:rgba(47,111,214,.14);border-color:rgba(47,111,214,.45);}",
    ".rpl-item.red{background:rgba(214,69,61,.12);border-color:rgba(214,69,61,.42);}",
    ".rpl-item.draw{background:rgba(127,127,127,.1);border-color:rgba(127,127,127,.35);}",
    ".rpl-head b{display:block;font-size:17px;font-weight:800;}",
    ".rpl-head small{display:block;font-size:12px;opacity:.75;}",
    ".rpl-score{font-size:18px;font-weight:800;white-space:nowrap;}",
    ".rpl-score .b,.rpl-teams .b{color:#2F6FD6;}.rpl-score .r,.rpl-teams .r{color:#D6453D;}",
    ".rpl-teams{display:flex;flex-direction:column;gap:2px;font-size:13px;font-weight:700;word-break:keep-all;}",
    ".rpl-teams i{font-style:normal;margin-right:6px;}",
    ".rpl-teams small{font-weight:400;opacity:.7;}",
    ".rpl-replay{padding:5px 12px;border-radius:999px;background:#D97B4F;color:#fff;font-size:13px;font-weight:800;white-space:nowrap;}",
    ".rpl-acts{display:flex;flex-direction:column;gap:5px;text-align:center;}",
    ".rpl-share{padding:4px 12px;border-radius:999px;border:1px solid #D97B4F;color:#D97B4F;font-size:13px;font-weight:800;white-space:nowrap;}",
    ".rpl-sharebox{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;border-radius:10px;border:1px solid rgba(217,123,79,.5);}",
    ".rpl-sharebox[hidden]{display:none;}",
    ".rpl-sharebox input{flex:1 1 320px;min-width:0;}",
    ".rpl-sharebox p{flex-basis:100%;margin:0;font-size:13px;}",
    ".rpl-detail{margin:0 0 6px;}",
    ".rpl-pager{display:flex;flex-wrap:wrap;gap:4px;justify-content:center;margin-top:10px;}",
    ".rpl-pager button.on{background:#D97B4F;color:#fff;border-color:#D97B4F;}",
    ".rpl-older{display:block;margin:10px auto 0;}",
    "@media (max-width:640px){.rpl-item{grid-template-columns:1fr auto;}.rpl-teams{grid-column:1 / -1;}}"
].join("\n");
