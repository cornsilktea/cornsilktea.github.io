"use strict";
class HordeVersusCards {
    static fromStats(node) {
        return node ? HordeVersusCards.fromRoom(node.rm) : null;
    }
    static toRoom(card) {
        return HordeRoleTallyMath.normalize(card);
    }
    static fromRoom(raw) {
        const tally = HordeRoleTallyMath.normalize(raw);
        return tally.cg || tally.pg ? tally : null;
    }
}
class HordeVersusLineup {
    static build(humans, capacity, matched, expected, fillWithAi = matched) {
        const seats = humans.slice(0, capacity).map((human) => ({ kind: "player", nick: human.nick, me: human.me, zombie: human.zombie, card: human.card }));
        const coming = matched ? Math.max(0, Math.min(capacity, expected) - seats.length) : 0;
        while (seats.length < capacity && seats.length < humans.length + coming)
            seats.push({ kind: "coming" });
        while (seats.length < capacity)
            seats.push(fillWithAi ? { kind: "ai" } : { kind: "empty" });
        return seats;
    }
}
class HordeVersusView {
    constructor(root) {
        this.root = root;
        this.shownKey = "";
    }
    reset() {
        this.shownKey = "";
        this.root.textContent = "";
    }
    render(seats) {
        const key = JSON.stringify(seats);
        if (key === this.shownKey)
            return;
        const animate = !this.shownKey;
        this.shownKey = key;
        this.root.classList.toggle("zv-enter", animate);
        const crowd = seats.length >= HordeVersusView.CROWD_FROM;
        const step = crowd ? HordeVersusView.CROWD_STEP_SEC : HordeVersusView.STEP_SEC;
        const cells = seats.map((seat, index) => '<div class="zv-cell" style="--zv-delay:' + (index * step).toFixed(2) + 's">' + this.seatHtml(seat) + "</div>");
        const layout = crowd ? " crowd" : seats.length >= HordeVersusView.WIDE_FROM ? " wide" : "";
        this.root.innerHTML = '<div class="zv-arena' + layout + '">' + cells.join("") + "</div>";
        if (animate)
            window.setTimeout(() => this.root.classList.remove("zv-enter"), HordeVersusView.ENTER_MS);
    }
    seatHtml(seat) {
        const blank = '<span class="zv-line">&nbsp;</span>';
        if (seat.kind === "ai")
            return '<div class="zv-seat ai"><b>🤖 AI</b><span class="zv-line">컴퓨터</span>' + blank + "</div>";
        if (seat.kind === "coming")
            return '<div class="zv-seat waiting"><b>입장하는 중…</b>' + blank + blank + "</div>";
        if (seat.kind === "empty")
            return '<div class="zv-seat empty"><b>빈 자리</b>' + blank + blank + "</div>";
        return '<div class="zv-seat' + (seat.me ? " me" : "") + (seat.zombie ? " zombie" : "") + '"><b>' + (seat.zombie ? "🧟 " : "") + AccountHtml.esc(seat.nick) + (seat.me ? " <small>(나)</small>" : "") + "</b>" + this.cardHtml(seat.card) + "</div>";
    }
    cardHtml(card) {
        if (!card)
            return '<span class="zv-line"><em>기록 없음</em></span><span class="zv-line">&nbsp;</span>';
        return this.rateLine("좀비", card.pw, card.pg) + this.rateLine("시민", card.cw, card.cg);
    }
    rateLine(label, wins, games) {
        return '<span class="zv-line">' + label + " <em>" + HordeVersusView.percent(wins, games) + "</em> <small>" + wins + "승 " + (games - wins) + "패</small></span>";
    }
    static percent(part, total) {
        return total ? Math.round(part / total * 100) + "%" : "—";
    }
}
HordeVersusView.ENTER_MS = 1200;
HordeVersusView.WIDE_FROM = 5;
HordeVersusView.CROWD_FROM = 7;
HordeVersusView.STEP_SEC = 0.08;
HordeVersusView.CROWD_STEP_SEC = 0.02;
