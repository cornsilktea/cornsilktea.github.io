"use strict";
class ContestArchiveLoader {
    constructor(store) {
        this.store = store;
        this.byId = new Map();
    }
    matches() {
        return Array.from(this.byId.values());
    }
    static dayStartOf(at) {
        return Math.floor((at + ContestArchiveLoader.KOREA_MS) / ContestArchiveLoader.DAY_MS) * ContestArchiveLoader.DAY_MS - ContestArchiveLoader.KOREA_MS;
    }
    async load(tournamentCreatedAt) {
        const from = ContestArchiveLoader.dayStartOf(tournamentCreatedAt);
        const found = new Map();
        const seen = new Set();
        let until = 0;
        for (;;) {
            const raw = await this.store.readArchive(from, until, ContestArchiveLoader.BATCH);
            const keys = Object.keys(raw).filter((key) => !seen.has(key));
            for (const key of keys) {
                seen.add(key);
                const match = TeamBattleArchive.decode(raw[key], key);
                if (match)
                    found.set(key, match);
            }
            const oldest = Math.min(...Object.keys(raw).map((key) => Number(raw[key].at) || from));
            if (!keys.length || Object.keys(raw).length < ContestArchiveLoader.BATCH)
                break;
            until = oldest;
        }
        this.byId.clear();
        found.forEach((match, key) => this.byId.set(key, match));
    }
}
ContestArchiveLoader.BATCH = 300;
ContestArchiveLoader.DAY_MS = 86400000;
ContestArchiveLoader.KOREA_MS = 9 * 3600000;
class ContestTitleCards {
    static html(links, tournament, streaks) {
        const players = new ContestPlayerTally(links, streaks).list();
        const foot = streaks.footHtml(ContestTitleCards.matchesOf(links));
        return '<div class="cb-titles">' + ContestTitleBook.TITLES.map((title) => ContestTitleCards.cardHtml(title, title.rows(players, tournament), title instanceof ContestStreakTitle ? foot : "")).join("") + "</div>";
    }
    static matchesOf(links) {
        return links.map((link) => link.match).filter((match) => match !== null);
    }
    static cardHtml(title, rows, foot) {
        const winners = rows.filter((row) => row.top);
        const rest = rows.filter((row) => !row.top);
        const rule = title.ruleText() ? '<p class="cb-titlerule">' + title.ruleText() + "</p>" : "";
        const body = rows.length ? winners.map((row) => ContestTitleCards.winnerHtml(row)).join("") : '<p class="cb-hint">아직 없음</p>';
        const list = rest.length ? "<ol>" + rest.map((row) => ContestTitleCards.rowHtml(row)).join("") + "</ol>" : "";
        return '<section class="cb-titlecard"><h2>' + title.name + "</h2>" + body + list + rule + foot + "</section>";
    }
    static winnerHtml(row) {
        return '<div class="cb-titlewin"><span><b>' + ContestHtml.escape(row.player.name) + "</b> " + ContestTeamChip.html(row.player.cls, "neutral") + "</span><strong>" + row.value + "</strong><small>" + ContestHtml.escape(row.note) + "</small></div>";
    }
    static rowHtml(row) {
        return "<li><i>" + row.mark + "</i><span>" + ContestHtml.escape(row.player.name) + " <small>" + ContestHtml.escape(row.player.cls) + "</small></span><b>" + row.value + "</b><small>" + ContestHtml.escape(row.note) + "</small></li>";
    }
}
class ContestLinkList {
    constructor() {
        this.showAll = false;
        this.openKey = "";
    }
    static keyOf(link) {
        return link.played.matchId + "/" + ContestGameKeys.keyOf(link.played.game);
    }
    static needsCare(link) {
        return link.status === "choose" || link.status === "missing";
    }
    toggleAll() {
        this.showAll = !this.showAll;
    }
    toggle(key) {
        this.openKey = this.openKey === key ? "" : key;
    }
    close() {
        this.openKey = "";
    }
    html(links, tournament) {
        if (!links.length)
            return "";
        const shown = this.showAll ? links : links.filter((link) => ContestLinkList.needsCare(link) || ContestLinkList.keyOf(link) === this.openKey);
        const button = '<button class="cb-btn cb-small" data-act="all">' + (this.showAll ? "확인할 경기만 보기" : "모든 경기 보기") + "</button>";
        const rows = shown.map((link) => this.rowHtml(link, tournament)).join("") || '<p class="cb-hint">확인할 경기가 없습니다.</p>';
        return '<div class="cb-card cb-links"><h2>경기 연결 ' + button + "</h2>" + rows + "</div>";
    }
    rowHtml(link, tournament) {
        const { played } = link;
        const key = ContestLinkList.keyOf(link);
        const [label, tone] = ContestLinkList.LABELS[link.status];
        const open = key === this.openKey;
        const change = link.status === "forfeit" ? "" : '<button class="cb-btn cb-small" data-act="open" data-key="' + key + '" aria-expanded="' + open + '">' + (open ? "닫기" : link.match ? "바꾸기" : "고르기") + "</button>";
        return ('<div class="cb-linkrow"><b>' + ContestMatchName.of(tournament, played.matchId) + " " + played.game + "경기</b><span>" + ContestLinkList.scoreHtml([played.blue, played.red], [played.record.kills[played.blue], played.record.kills[played.red]]) +
            '</span><span class="cb-st ' + tone + '">' + label + "</span><small>" + (link.match ? ContestLinkList.whenText(link.match.at) + ContestLinkList.differenceText(link) : "") + "</small>" + change + "</div>" + (open ? this.choicesHtml(link, key) : ""));
    }
    static differenceText(link) {
        const match = link.match;
        return ContestArchiveReader.sameScore(match, link.sides, link.played) ? "" : " · 스코어가 다름 (" + match.score[0] + " : " + match.score[1] + ")";
    }
    choicesHtml(link, key) {
        const choices = link.candidates.map((match) => this.choiceHtml(match, link, key)).join("") || '<p class="cb-hint">두 반이나 스코어가 맞는 판을 찾지 못했습니다. 경기 기록이 저장되지 않았을 수 있습니다.</p>';
        const reset = link.status === "picked" || link.status === "skipped" ? '<button class="cb-btn cb-small" data-act="auto" data-key="' + key + '">자동으로 되돌리기</button> ' : "";
        const skip = link.status === "skipped" ? "" : '<button class="cb-btn cb-small" data-act="skip" data-key="' + key + '">이 경기는 집계에서 빼기</button>';
        return '<div class="cb-choices">' + choices + "<p>" + reset + skip + "</p></div>";
    }
    choiceHtml(match, link, key) {
        const sides = ContestArchiveReader.sidesOf(match);
        const classes = sides ? sides.classes : ["블루", "레드"];
        const team = (number) => ContestHtml.escape(match.players.filter((line) => line.team === number).map((line) => line.name).join(", "));
        const chosen = match === link.match;
        return ('<button class="cb-choice' + (chosen ? " cb-chosen" : "") + '" data-act="choose" data-key="' + key + '" data-match="' + ContestHtml.escape(match.id) + '"><b>' + ContestLinkList.whenText(match.at) + "</b><span>" +
            ContestLinkList.scoreHtml(classes, match.score) + "</span><small>" + team(0) + " / " + team(1) + "</small>" + (chosen ? "<em>지금 연결됨</em>" : "") + "</button>");
    }
    static scoreHtml(classes, score) {
        return ContestTeamChip.html(classes[0], "blue") + " <b>" + score[0] + " : " + score[1] + "</b> " + ContestTeamChip.html(classes[1], "red");
    }
    static whenText(at) {
        return new Date(at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
    }
}
ContestLinkList.LABELS = {
    auto: ["찾음", "cb-done"],
    guessed: ["찾음 (선수 반으로 추정)", "cb-done"],
    picked: ["직접 고름", "cb-done"],
    choose: ["고르기 필요", "cb-live"],
    missing: ["기록 없음", "cb-live"],
    skipped: ["제외함", "cb-wait"],
    forfeit: ["몰수 (선수 기록 없음)", "cb-wait"]
};
class ContestLinkedGamesView {
    constructor(root, store) {
        this.root = root;
        this.store = store;
        this.links = [];
        this.loading = false;
        this.loadedFor = "";
        this.failed = false;
        this.loader = new ContestArchiveLoader(store);
    }
    careHtml() {
        return "";
    }
    toolsHtml() {
        return "";
    }
    start() {
        this.store.onChange(() => this.onStoreChange());
        this.root.addEventListener("click", (event) => this.onClick(event));
        this.onStoreChange();
    }
    onStoreChange() {
        const id = this.store.tournamentId();
        if (this.store.tournament() && id && id !== this.loadedFor) {
            this.loadedFor = id;
            this.load();
            return;
        }
        this.render();
    }
    async load() {
        const tournament = this.store.tournament();
        if (!tournament || this.loading)
            return;
        this.loading = true;
        this.failed = false;
        this.render();
        try {
            await this.loader.load(tournament.meta.createdAt);
        }
        catch (error) {
            this.failed = true;
        }
        this.loading = false;
        this.render();
    }
    render() {
        const tournament = this.store.tournament();
        if (!tournament) {
            this.root.innerHTML = '<p class="cb-empty">' + ContestLoadNotice.text(this.store.loadState(), "아직 만들어진 대회가 없습니다.") + "</p>";
            return;
        }
        const matches = this.loader.matches();
        if (!matches.length && (this.loading || this.failed)) {
            this.root.innerHTML = this.loading ? '<p class="cb-empty">경기 기록을 불러오는 중입니다…</p>' : '<div class="cb-card">' + this.failHtml() + this.reloadHtml() + "</div>";
            return;
        }
        const links = new ContestGameLinker(matches).link(tournament);
        this.links = links;
        this.root.innerHTML = this.statusHtml(links) + this.bodyHtml(links, tournament);
    }
    failHtml() {
        return this.failed ? '<p class="cb-fail" role="status">경기 기록을 읽지 못했습니다. 인터넷 연결과 로그인을 확인하고 다시 눌러 주세요.</p>' : "";
    }
    reloadHtml() {
        return '<button class="cb-btn" data-act="reload"' + (this.loading ? " disabled" : "") + ">" + (this.loading ? "읽는 중…" : "경기 기록 다시 읽기") + "</button>";
    }
    statusHtml(links) {
        const joined = links.filter((link) => link.match).length;
        const care = links.filter((link) => ContestLinkList.needsCare(link)).length;
        const out = links.length - joined - care;
        const text = "입력한 " + links.length + "경기 중 <b>" + joined + "경기</b> 집계" + (care ? ' · <b class="cb-strong">' + care + "경기는 확인 필요</b>" + this.careHtml() : "") + (out ? " · 몰수·제외 " + out + "경기" : "");
        return '<div class="cb-card cb-titlestatus"><p>' + text + "</p><div>" + this.toolsHtml() + this.reloadHtml() + "</div>" + this.failHtml() + "</div>";
    }
    onClick(event) {
        const button = event.target.closest("button");
        if (!button)
            return;
        const handlers = Object.assign({ reload: () => { this.load(); } }, this.handlers(button));
        const act = button.getAttribute("data-act");
        if (act && handlers[act])
            handlers[act]();
    }
}
class ContestTitlesView extends ContestLinkedGamesView {
    constructor() {
        super(...arguments);
        this.list = new ContestLinkList();
        this.streaks = new ContestStreakLoader(() => ReplayStore.current(), () => this.render());
    }
    bodyHtml(links, tournament) {
        return ContestTitleCards.html(links, tournament, this.streaks) + this.list.html(links, tournament);
    }
    toolsHtml() {
        return '<button class="cb-btn cb-primary" data-act="sheet">PDF로 저장 (A4 1장)</button> ';
    }
    printSheet() {
        const tournament = this.store.tournament();
        if (!tournament)
            return;
        const matches = ContestTitleCards.matchesOf(this.links);
        const care = this.links.filter((link) => ContestLinkList.needsCare(link)).length;
        const uncounted = matches.filter((match) => match.replay && !this.streaks.streaksOf(match.id)).length;
        const gaps = [care ? "· 연결되지 않은 경기 " + care + "개" : "", uncounted ? "· 연속 킬을 계산하지 않은 경기 " + uncounted + "개 (연속 킬 카드의 버튼으로 계산)" : ""].filter(Boolean);
        if (gaps.length && !window.confirm("아직 빠진 기록이 있습니다.\n" + gaps.join("\n") + "\n\n이대로 저장할까요?"))
            return;
        new ContestTitlesSheet(tournament, this.links, this.streaks).print();
    }
    handlers(button) {
        const key = button.getAttribute("data-key") || "";
        return {
            sheet: () => this.printSheet(),
            streaks: () => { this.streaks.load(ContestTitleCards.matchesOf(this.links)); },
            all: () => { this.list.toggleAll(); this.render(); },
            open: () => { this.list.toggle(key); this.render(); },
            choose: () => this.saveLink(key, button.getAttribute("data-match")),
            skip: () => this.saveLink(key, ContestGameLinker.SKIP),
            auto: () => this.saveLink(key, null)
        };
    }
    saveLink(key, value) {
        this.list.close();
        this.store.save(ContestBoardPaths.tournament(this.store.tournamentId()) + "/links/" + key, value)
            .catch(() => window.alert("저장하지 못했습니다. 교사 계정으로 로그인했는지 확인하세요."));
    }
}
