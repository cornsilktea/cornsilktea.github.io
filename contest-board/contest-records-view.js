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
    static matchesOf(links) {
        return links.map((link) => link.match).filter((match) => match !== null);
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
class ContestRecordTab {
    gapTexts(links) {
        const care = links.filter((link) => ContestLinkList.needsCare(link)).length;
        return [care ? "연결되지 않은 경기 " + care + "개" : "", this.unreadText(ContestLinkList.matchesOf(links))].filter(Boolean);
    }
}
class ContestRecordsView {
    constructor(root, store, firstTab) {
        this.root = root;
        this.store = store;
        this.list = new ContestLinkList();
        this.links = [];
        this.loading = false;
        this.loadedFor = "";
        this.failed = false;
        this.loader = new ContestArchiveLoader(store);
        const changed = () => this.render();
        this.tabs = [new ContestTitlesTab(changed), new ContestCharsTab(changed)];
        this.current = this.tabOf(firstTab);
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
        this.root.innerHTML = this.tabsHtml() + this.statusHtml(links, tournament) + this.current.bodyHtml(links, tournament) + this.list.html(links, tournament);
    }
    tabOf(id) {
        return this.tabs.find((tab) => tab.id === id) || this.tabs[0];
    }
    tabsHtml() {
        return '<nav class="cb-tabs" aria-label="대회 기록 종류">' + this.tabs.map((tab) => '<button class="cb-item' + (tab === this.current ? " cb-active" : "") + '" data-act="tab" data-tab="' + tab.id + '" aria-pressed="' + (tab === this.current) + '">' + tab.name + "</button>").join("") + "</nav>";
    }
    openTab(id) {
        this.current = this.tabOf(id);
        const address = new URL(location.href);
        address.searchParams.set("view", this.current.id);
        history.replaceState(null, "", address);
        this.render();
        this.root.querySelector('[data-tab="' + this.current.id + '"]').focus();
    }
    printSheet() {
        const tournament = this.store.tournament();
        if (!tournament)
            return;
        const gaps = this.current.gapTexts(this.links);
        if (gaps.length && !window.confirm("아직 빠진 기록이 있습니다.\n" + gaps.map((gap) => "· " + gap).join("\n") + "\n\n이대로 저장할까요?"))
            return;
        this.current.sheet(this.links, tournament).print();
    }
    failHtml() {
        return this.failed ? '<p class="cb-fail" role="status">경기 기록을 읽지 못했습니다. 인터넷 연결과 로그인을 확인하고 다시 눌러 주세요.</p>' : "";
    }
    reloadHtml() {
        return '<button class="cb-btn" data-act="reload"' + (this.loading ? " disabled" : "") + ">" + (this.loading ? "읽는 중…" : "경기 기록 다시 읽기") + "</button>";
    }
    statusHtml(links, tournament) {
        const joined = links.filter((link) => link.match).length;
        const care = links.filter((link) => ContestLinkList.needsCare(link)).length;
        const out = links.length - joined - care;
        const text = "<b>" + ContestPatch.of(tournament).label + " 패치</b> 대회 · 입력한 " + links.length + "경기 중 <b>" + joined + "경기</b> 집계" + (care ? ' · <b class="cb-strong">' + care + "경기는 확인 필요</b> (맨 아래 경기 연결)" : "") + (out ? " · 몰수·제외 " + out + "경기" : "");
        const print = '<button class="cb-btn cb-primary" data-act="sheet">' + this.current.name + " PDF로 저장 (A4 1장)</button> ";
        return '<div class="cb-card cb-titlestatus"><p>' + text + "</p><div>" + print + this.reloadHtml() + "</div>" + this.failHtml() + "</div>";
    }
    onClick(event) {
        const button = event.target.closest("button");
        if (!button)
            return;
        const handlers = this.handlers(button);
        const act = button.getAttribute("data-act");
        if (act && handlers[act])
            handlers[act]();
    }
    handlers(button) {
        const key = button.getAttribute("data-key") || "";
        return {
            ...this.current.handlers(this.links),
            reload: () => { this.load(); },
            tab: () => this.openTab(button.getAttribute("data-tab") || ""),
            sheet: () => this.printSheet(),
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
