"use strict";
class PhAccountPlan {
    constructor(report) {
        const me = report.lines[report.myIndex];
        this.withAi = report.lines.some((line) => line.ai);
        this.recordsRecent = !!me && !AccountForfeit.leftEarly(report.iLeft, report.progress);
        this.countsMain = this.recordsRecent && !this.withAi;
        this.countsRandom = this.recordsRecent && report.random;
        this.countsStats = this.recordsRecent;
        this.win = !!me && !report.iLeft && report.winner === me.role;
    }
}
class PhTallyMath {
    static empty() { return { g: 0, w: 0, gh: 0, wh: 0, gs: 0, ws: 0 }; }
    static normalize(raw) {
        const tally = PhTallyMath.empty();
        if (!raw || typeof raw !== "object")
            return tally;
        const source = raw;
        PhTallyMath.NUMBERS.forEach((key) => { tally[key] = AccountNumbers.count(source[key]); });
        return tally;
    }
    static add(before, role, win) {
        const one = win ? 1 : 0, hider = role === "hider";
        return { g: before.g + 1, w: before.w + one, gh: before.gh + (hider ? 1 : 0), wh: before.wh + (hider ? one : 0), gs: before.gs + (hider ? 0 : 1), ws: before.ws + (hider ? 0 : one) };
    }
}
PhTallyMath.NUMBERS = ["g", "w", "gh", "wh", "gs", "ws"];
class PhAccountCodec {
    static encode(report, key, win) {
        const mine = report.lines[report.myIndex], fallback = (mine.role === "hider") === win ? "hider" : "hunter";
        return Object.assign(AccountRecentHeadCodec.encode(PhAccountCodec.VERSION, key, win), {
            ai: report.lines.some((line) => line.ai) ? 1 : 0,
            me: report.myIndex,
            wn: (report.winner || fallback) === "hider" ? 1 : 0,
            p: report.lines.map((line) => [
                String(line.name || "").slice(0, PhAccountCodec.NAME_MAX), line.role === "hunter" ? 1 : 0, AccountNumbers.count(line.stars), AccountNumbers.count(line.caught),
                AccountNumbers.whole(Math.max(0, line.longest)), AccountNumbers.count(line.catches), AccountNumbers.count(line.misses), line.left ? 1 : 0, line.ai ? 1 : 0,
                line.kind + 1, AccountNumbers.whole(Math.max(0, line.held))
            ])
        });
    }
    static decode(raw) {
        const head = AccountRecentHeadCodec.decode(raw, PhAccountCodec.VERSION);
        if (!head)
            return null;
        const stored = raw, lines = [];
        for (const item of AccountShape.list(stored.p)) {
            const cells = AccountShape.list(item);
            if (cells.length < PhAccountCodec.CELLS || typeof cells[0] !== "string")
                return null;
            const n = (index) => Number(cells[index]) || 0;
            lines.push({ name: String(cells[0]), role: n(1) === 1 ? "hunter" : "hider", stars: n(2), caught: n(3), longest: n(4), catches: n(5), misses: n(6), left: n(7) === 1, ai: n(8) === 1, kind: n(9) - 1, held: n(10) });
        }
        const myIndex = AccountNumbers.count(stored.me);
        if (!lines.length || myIndex >= lines.length)
            return null;
        return { id: head.id, at: head.at, win: head.win, withAi: stored.ai === 1, myIndex, winner: stored.wn === 1 ? "hider" : "hunter", lines };
    }
}
PhAccountCodec.VERSION = 1;
PhAccountCodec.NAME_MAX = 20;
PhAccountCodec.CELLS = 11;
class PhAccountMath {
    static empty() { return Object.assign(PhTallyMath.empty(), { l: 0, st: 0, ct: 0, lg: 0, hc: 0, hm: 0, bk: 0, bs: 0, tg: 0, ids: {}, rm: PhTallyMath.empty() }); }
    static normalize(raw) {
        const node = PhAccountMath.empty();
        if (!raw || typeof raw !== "object")
            return node;
        const source = raw;
        PhAccountMath.NUMBERS.forEach((key) => { node[key] = AccountNumbers.count(source[key]); });
        node.tg = AccountNumbers.count(source.tg);
        const ids = AccountShape.slots(source.ids);
        Object.keys(ids).forEach((key) => { node.ids[key] = Number(ids[key]) || 0; });
        node.rm = PhTallyMath.normalize(source.rm);
        return node;
    }
    static apply(raw, report, plan, key, at) {
        const before = PhAccountMath.normalize(raw), me = report.lines[report.myIndex];
        if (before.ids[key] != null)
            return null;
        const node = Object.assign({}, before, { ids: Object.assign({}, before.ids), tg: PhHunterTurn.next(before.tg, me.role) });
        if (plan.countsMain) {
            Object.assign(node, PhTallyMath.add(before, me.role, plan.win));
            node.l = before.l + (plan.win ? 0 : 1);
            node.st = before.st + AccountNumbers.count(me.stars);
            node.ct = before.ct + AccountNumbers.count(me.caught);
            node.lg = Math.max(before.lg, AccountNumbers.whole(Math.max(0, me.longest)));
            if (me.kind >= 0 && AccountNumbers.whole(me.held) > before.bs) {
                node.bk = me.kind + 1;
                node.bs = AccountNumbers.whole(me.held);
            }
            node.hc = before.hc + AccountNumbers.count(me.catches);
            node.hm = before.hm + AccountNumbers.count(me.misses);
        }
        if (plan.countsRandom)
            node.rm = PhTallyMath.add(before.rm, me.role, plan.win);
        node.ids[key] = at;
        const evicted = AccountKeyLedger.overflowKeys(node.ids);
        evicted.forEach((id) => { delete node.ids[id]; });
        return { node, evicted };
    }
}
PhAccountMath.NUMBERS = ["g", "w", "l", "gh", "wh", "gs", "ws", "st", "ct", "lg", "hc", "hm", "bk", "bs"];
class PhAccountProfile extends AccountGameProfile {
    constructor() {
        super(...arguments);
        this.gameKey = "prophide";
        this.mainChanged = true;
    }
    matchIdOf(report) { return report.matchId; }
    rankFields(node) { return { g: node.g, w: node.w, x: node.st }; }
    extraPatch(user, extraRaw, node) { return this.mainChanged ? super.extraPatch(user, extraRaw, node) : {}; }
    planOf(report) { return new PhAccountPlan(report); }
    encodeRecent(report, key, win) { return PhAccountCodec.encode(report, key, win); }
    decodeRecent(raw) { return PhAccountCodec.decode(raw); }
    normalizeStats(raw) { return PhAccountMath.normalize(raw); }
    applyStats(raw, report, plan, key, at) {
        const change = PhAccountMath.apply(raw, report, plan, key, at);
        if (!change)
            return null;
        this.mainChanged = plan.countsMain;
        const node = change.node, patch = { tg: node.tg };
        if (plan.countsMain)
            PhAccountMath.NUMBERS.forEach((name) => { patch[name] = node[name]; });
        if (plan.countsRandom)
            patch.rm = Object.assign({}, node.rm);
        patch["ids/" + key] = node.ids[key];
        change.evicted.forEach((id) => { patch["ids/" + id] = null; });
        return { node, patch };
    }
}
class PhAccountView {
    constructor() {
        this.title = "사물 숨바꼭질";
        this.emptyRecent = "아직 기록된 온라인 경기가 없어요.";
    }
    statsHtml(node) {
        const s = node || PhAccountMath.empty();
        return AccountHtml.record(s.g, s.w, s.l)
            + AccountHtml.grid([
                ["도깨비 승률", s.gh ? AccountHtml.percent(s.wh, s.gh) : "—"],
                ["술래 승률", s.gs ? AccountHtml.percent(s.ws, s.gs) : "—"],
                ["최장 생존", s.lg + "초"],
                ["가장 오래 버틴 물건", s.bk ? PhWords.kind(s.bk - 1) + " " + s.bs + "초" : "—"],
                ["뿅망치 적중률", s.hc + s.hm ? AccountHtml.percent(s.hc, s.hc + s.hm) : "—"]
            ])
            + AccountHtml.table(["항목", "합계", "판당 평균"], [
                ["모은 별 (도깨비)", String(s.st), AccountHtml.average(s.st, s.gh, 1)],
                ["잡힌 횟수 (도깨비)", String(s.ct), AccountHtml.average(s.ct, s.gh, 1)],
                ["잡기 (술래)", String(s.hc), AccountHtml.average(s.hc, s.gs, 1)],
                ["꽝 (술래)", String(s.hm), AccountHtml.average(s.hm, s.gs, 1)]
            ])
            + '<div class="asd-sec">봇 없이 사람끼리 한 온라인 경기만 세요.</div>';
    }
    blockBodyHtml(entry) {
        const me = entry.lines[entry.myIndex];
        return PhWords.ROLE[me.role] + "<br>" + (me.role === "hider" ? "별 " + me.stars + " · 잡힘 " + me.caught + " · 최장 " + me.longest + "초" : "잡기 " + me.catches + " · 꽝 " + me.misses);
    }
    resultTitle(entry) { return PhWords.WIN[entry.winner]; }
    resultHtml(entry) {
        const row = (line, index, cells) => {
            const list = [(line.ai ? "🤖 " : "") + AccountHtml.esc(line.name) + (index === entry.myIndex ? " (나)" : "")].concat(cells);
            return index === entry.myIndex ? list.map((cell) => '<b class="asd-result-mine">' + cell + "</b>") : list;
        };
        const pick = (role, cells) => entry.lines.map((line, index) => ({ line, index })).filter((one) => one.line.role === role).map((one) => row(one.line, one.index, cells(one.line)));
        return AccountHtml.table(["술래", "잡기", "꽝"], pick("hunter", (l) => [String(l.catches), String(l.misses)]))
            + AccountHtml.table(["도깨비", "별", "잡힘", "최장 생존", "오래 버틴 물건"], pick("hider", (l) => [String(l.stars), String(l.caught), l.longest + "초", l.kind < 0 ? "—" : PhWords.kind(l.kind)]));
    }
}
class PhReportBuilder {
    static of(matchId, match, mySeat, progress, iLeft, random, time) {
        const lines = match.seats.map((seat) => {
            const log = seat.log.at(time);
            return { name: seat.record.nick, role: seat.role, stars: seat.stars, caught: seat.caught, catches: seat.catches, misses: seat.misses, ai: seat.record.bot, longest: Math.round(log.longest), kind: log.kind, held: Math.round(log.seconds), left: iLeft && seat.index === mySeat };
        });
        return { matchId, myIndex: mySeat, lines, winner: match.winner, progress, iLeft, random };
    }
}
class PhAccount extends AccountGameAccount {
    constructor() { super(new PhAccountProfile(), new PhAccountView()); }
}
class PhTurnMemory {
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
            const saved = JSON.parse(localStorage.getItem(PhTurnMemory.KEY) || "null");
            return saved && saved.uid === this.uid() && Date.now() - saved.at < PhTurnMemory.FRESH_MS ? AccountNumbers.count(saved.gap) : null;
        }
        catch (error) {
            return null;
        }
    }
    gap() {
        const local = this.local();
        return local !== null ? local : this.node ? this.node.tg : 0;
    }
    card() { return this.node && this.node.rm.g > 0 ? Object.assign({}, this.node.rm) : null; }
    played(matchId, role) {
        if (this.counted === matchId)
            return false;
        this.counted = matchId;
        const gap = PhHunterTurn.next(this.gap(), role);
        try {
            localStorage.setItem(PhTurnMemory.KEY, JSON.stringify({ uid: this.uid(), gap, at: Date.now(), id: matchId }));
        }
        catch (error) {
            return true;
        }
        return true;
    }
    alreadyCounted(matchId) {
        try {
            const saved = JSON.parse(localStorage.getItem(PhTurnMemory.KEY) || "null");
            if (saved && saved.id === matchId)
                this.counted = matchId;
        }
        catch (error) {
            return;
        }
    }
    note(report) {
        const plan = new PhAccountPlan(report);
        if (!window.PORTAL_USER || !this.loaded || !plan.countsStats)
            return;
        const change = PhAccountMath.apply(this.node, report, plan, AccountMatchKey.of(report.matchId), Date.now());
        if (change)
            this.node = change.node;
    }
}
PhTurnMemory.KEY = "prophide_turn_v1";
PhTurnMemory.FRESH_MS = 12 * 3600000;
