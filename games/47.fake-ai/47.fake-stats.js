"use strict";
class FaAccountPlan {
    constructor(report) {
        const me = report.lines[report.myIndex];
        this.withAi = report.lines.some((line) => line.ai);
        this.recordsRecent = !!me && !AccountForfeit.leftEarly(report.iLeft, report.progress);
        this.countsMain = this.recordsRecent && !this.withAi;
        this.countsRandom = this.recordsRecent && report.random;
        this.countsStats = this.recordsRecent;
        this.win = !!me && !report.iLeft && report.winner === (me.role === "agent" ? "a" : "d");
    }
}
class FaTallyMath {
    static empty() { return { g: 0, w: 0, ga: 0, wa: 0, gd: 0, wd: 0 }; }
    static normalize(raw) {
        const tally = FaTallyMath.empty();
        if (!raw || typeof raw !== "object")
            return tally;
        const source = raw;
        FaTallyMath.NUMBERS.forEach((key) => { tally[key] = AccountNumbers.count(source[key]); });
        return tally;
    }
    static add(before, role, win) {
        const one = win ? 1 : 0, agent = role === "agent";
        return { g: before.g + 1, w: before.w + one, ga: before.ga + (agent ? 1 : 0), wa: before.wa + (agent ? one : 0), gd: before.gd + (agent ? 0 : 1), wd: before.wd + (agent ? 0 : one) };
    }
}
FaTallyMath.NUMBERS = ["g", "w", "ga", "wa", "gd", "wd"];
class FaAccountCodec {
    static encode(report, key, win) {
        const mine = report.lines[report.myIndex], fallback = (mine.role === "agent") === win ? "a" : "d";
        return Object.assign(AccountRecentHeadCodec.encode(FaAccountCodec.VERSION, key, win), {
            ai: report.lines.some((line) => line.ai) ? 1 : 0,
            me: report.myIndex,
            wn: (report.winner || fallback) === "a" ? 1 : 0,
            p: report.lines.map((line) => [
                String(line.name || "").slice(0, FaAccountCodec.NAME_MAX), line.role === "detective" ? 1 : 0, AccountNumbers.count(line.tasks), AccountNumbers.count(line.caught),
                AccountNumbers.whole(Math.max(0, line.longest)), AccountNumbers.count(line.catches), AccountNumbers.count(line.misses), line.left ? 1 : 0, line.ai ? 1 : 0
            ])
        });
    }
    static decode(raw) {
        const head = AccountRecentHeadCodec.decode(raw, FaAccountCodec.VERSION);
        if (!head)
            return null;
        const stored = raw, lines = [];
        for (const item of AccountShape.list(stored.p)) {
            const cells = AccountShape.list(item);
            if (cells.length < FaAccountCodec.CELLS || typeof cells[0] !== "string")
                return null;
            const n = (index) => Number(cells[index]) || 0;
            lines.push({ name: String(cells[0]), role: n(1) === 1 ? "detective" : "agent", tasks: n(2), caught: n(3), longest: n(4), catches: n(5), misses: n(6), left: n(7) === 1, ai: n(8) === 1 });
        }
        const myIndex = AccountNumbers.count(stored.me);
        if (!lines.length || myIndex >= lines.length)
            return null;
        return { id: head.id, at: head.at, win: head.win, withAi: stored.ai === 1, myIndex, winner: stored.wn === 1 ? "a" : "d", lines };
    }
}
FaAccountCodec.VERSION = 1;
FaAccountCodec.NAME_MAX = 20;
FaAccountCodec.CELLS = 9;
class FaAccountMath {
    static empty() { return Object.assign(FaTallyMath.empty(), { l: 0, tk: 0, ct: 0, lg: 0, hc: 0, hm: 0, dg: 0, ids: {}, rm: FaTallyMath.empty() }); }
    static normalize(raw) {
        const node = FaAccountMath.empty();
        if (!raw || typeof raw !== "object")
            return node;
        const source = raw;
        FaAccountMath.NUMBERS.forEach((key) => { node[key] = AccountNumbers.count(source[key]); });
        node.dg = AccountNumbers.count(source.dg);
        const ids = AccountShape.slots(source.ids);
        Object.keys(ids).forEach((key) => { node.ids[key] = Number(ids[key]) || 0; });
        node.rm = FaTallyMath.normalize(source.rm);
        return node;
    }
    static apply(raw, report, plan, key, at) {
        const before = FaAccountMath.normalize(raw), me = report.lines[report.myIndex];
        if (before.ids[key] != null)
            return null;
        const node = Object.assign({}, before, { ids: Object.assign({}, before.ids), dg: FaDetectiveTurn.next(before.dg, me.role) });
        if (plan.countsMain) {
            Object.assign(node, FaTallyMath.add(before, me.role, plan.win));
            node.l = before.l + (plan.win ? 0 : 1);
            node.tk = before.tk + AccountNumbers.count(me.tasks);
            node.ct = before.ct + AccountNumbers.count(me.caught);
            node.lg = Math.max(before.lg, AccountNumbers.whole(Math.max(0, me.longest)));
            node.hc = before.hc + AccountNumbers.count(me.catches);
            node.hm = before.hm + AccountNumbers.count(me.misses);
        }
        if (plan.countsRandom)
            node.rm = FaTallyMath.add(before.rm, me.role, plan.win);
        node.ids[key] = at;
        const evicted = AccountKeyLedger.overflowKeys(node.ids);
        evicted.forEach((id) => { delete node.ids[id]; });
        return { node, evicted };
    }
}
FaAccountMath.NUMBERS = ["g", "w", "l", "ga", "wa", "gd", "wd", "tk", "ct", "lg", "hc", "hm"];
class FaAccountProfile extends AccountGameProfile {
    constructor() {
        super(...arguments);
        this.gameKey = "fakeai";
        this.mainChanged = true;
    }
    matchIdOf(report) { return report.matchId; }
    rankFields(node) { return { g: node.g, w: node.w, x: node.tk }; }
    extraPatch(user, extraRaw, node) { return this.mainChanged ? super.extraPatch(user, extraRaw, node) : {}; }
    planOf(report) { return new FaAccountPlan(report); }
    encodeRecent(report, key, win) { return FaAccountCodec.encode(report, key, win); }
    decodeRecent(raw) { return FaAccountCodec.decode(raw); }
    normalizeStats(raw) { return FaAccountMath.normalize(raw); }
    applyStats(raw, report, plan, key, at) {
        const change = FaAccountMath.apply(raw, report, plan, key, at);
        if (!change)
            return null;
        this.mainChanged = plan.countsMain;
        const node = change.node, patch = { dg: node.dg };
        if (plan.countsMain)
            FaAccountMath.NUMBERS.forEach((name) => { patch[name] = node[name]; });
        if (plan.countsRandom)
            patch.rm = Object.assign({}, node.rm);
        patch["ids/" + key] = node.ids[key];
        change.evicted.forEach((id) => { patch["ids/" + id] = null; });
        return { node, patch };
    }
}
class FaAccountView {
    constructor() {
        this.title = "AI인 척하기";
        this.emptyRecent = "아직 기록된 온라인 경기가 없어요.";
    }
    statsHtml(node) {
        const s = node || FaAccountMath.empty();
        return AccountHtml.record(s.g, s.w, s.l)
            + AccountHtml.grid([
                ["요원 승률", s.ga ? AccountHtml.percent(s.wa, s.ga) : "—"],
                ["감별사 승률", s.gd ? AccountHtml.percent(s.wd, s.gd) : "—"],
                ["최장 생존", s.lg + "초"],
                ["뿅망치 적중률", s.hc + s.hm ? AccountHtml.percent(s.hc, s.hc + s.hm) : "—"]
            ])
            + AccountHtml.table(["항목", "합계", "판당 평균"], [
                ["임무 (요원)", String(s.tk), AccountHtml.average(s.tk, s.ga, 1)],
                ["검거된 횟수 (요원)", String(s.ct), AccountHtml.average(s.ct, s.ga, 1)],
                ["적발 (감별사)", String(s.hc), AccountHtml.average(s.hc, s.gd, 1)],
                ["오판 (감별사)", String(s.hm), AccountHtml.average(s.hm, s.gd, 1)]
            ])
            + '<div class="asd-sec">봇 없이 사람끼리 한 온라인 경기만 세요.</div>';
    }
    blockBodyHtml(entry) {
        const me = entry.lines[entry.myIndex];
        return FaWords.ROLE[me.role] + "<br>" + (me.role === "agent" ? "임무 " + me.tasks + " · 검거 " + me.caught + " · 최장 " + me.longest + "초" : "적발 " + me.catches + " · 오판 " + me.misses);
    }
    resultTitle(entry) { return FaWords.WIN[entry.winner]; }
    resultHtml(entry) {
        const row = (line, index, cells) => {
            const list = [(line.ai ? "🤖 " : "") + AccountHtml.esc(line.name) + (index === entry.myIndex ? " (나)" : "")].concat(cells);
            return index === entry.myIndex ? list.map((cell) => '<b class="asd-result-mine">' + cell + "</b>") : list;
        };
        const pick = (role, cells) => entry.lines.map((line, index) => ({ line, index })).filter((one) => one.line.role === role).map((one) => row(one.line, one.index, cells(one.line)));
        return AccountHtml.table(["감별사", "적발", "오판"], pick("detective", (l) => [String(l.catches), String(l.misses)]))
            + AccountHtml.table(["요원", "임무", "검거", "최장 생존"], pick("agent", (l) => [String(l.tasks), String(l.caught), l.longest + "초"]));
    }
}
class FaReportBuilder {
    static of(matchId, match, mySeat, progress, iLeft, random, time) {
        const lines = match.seats.map((seat) => ({
            name: seat.record.nick, role: seat.role, tasks: seat.tasks, caught: seat.caught, catches: seat.catches, misses: seat.misses, ai: seat.record.bot,
            longest: Math.round(Math.max(seat.longest, seat.body >= 0 && !match.winner ? time - seat.aliveSince : 0)), left: iLeft && seat.index === mySeat
        }));
        return { matchId, myIndex: mySeat, lines, winner: match.winner, progress, iLeft, random };
    }
}
class FaAccount extends AccountGameAccount {
    constructor() { super(new FaAccountProfile(), new FaAccountView()); }
}
class FaTurnMemory {
    constructor(account) {
        this.account = account;
        this.node = null;
        this.loaded = false;
        this.counted = 0;
    }
    async load() {
        if (this.loaded)
            return;
        try {
            this.node = await this.account.loadStats();
            this.loaded = true;
        }
        catch (error) {
            this.node = null;
        }
    }
    uid() { return window.PORTAL_USER ? window.PORTAL_USER.uid : "-"; }
    local() {
        try {
            const saved = JSON.parse(localStorage.getItem(FaTurnMemory.KEY) || "null");
            return saved && saved.uid === this.uid() && Date.now() - saved.at < FaTurnMemory.FRESH_MS ? AccountNumbers.count(saved.gap) : null;
        }
        catch (error) {
            return null;
        }
    }
    gap() {
        const local = this.local();
        return local !== null ? local : this.node ? this.node.dg : 0;
    }
    card() { return this.node && this.node.rm.g > 0 ? Object.assign({}, this.node.rm) : null; }
    played(matchId, role) {
        if (this.counted === matchId)
            return false;
        this.counted = matchId;
        const gap = FaDetectiveTurn.next(this.gap(), role);
        try {
            localStorage.setItem(FaTurnMemory.KEY, JSON.stringify({ uid: this.uid(), gap, at: Date.now(), id: matchId }));
        }
        catch (error) {
            return true;
        }
        return true;
    }
    alreadyCounted(matchId) {
        try {
            const saved = JSON.parse(localStorage.getItem(FaTurnMemory.KEY) || "null");
            if (saved && saved.id === matchId)
                this.counted = matchId;
        }
        catch (error) {
            return;
        }
    }
    note(report) {
        const plan = new FaAccountPlan(report);
        if (!window.PORTAL_USER || !this.loaded || !plan.countsStats)
            return;
        const change = FaAccountMath.apply(this.node, report, plan, AccountMatchKey.of(report.matchId), Date.now());
        if (change)
            this.node = change.node;
    }
}
FaTurnMemory.KEY = "fakeai_turn_v1";
FaTurnMemory.FRESH_MS = 12 * 3600000;
