"use strict";
class PhVersusBuilder {
    static card(raw) {
        const card = PhTallyMath.normalize(raw);
        return card.g > 0 ? card : null;
    }
    static fromCast(seats, people, myId) {
        const list = seats.map((seat) => {
            const person = people.get(seat.id);
            return { nick: seat.nick, ai: seat.bot, me: seat.id === myId, waiting: false, card: person ? PhVersusBuilder.card(person.vs) : null };
        });
        return { hunters: list.slice(0, PhBalance.HUNTERS), hiders: list.slice(PhBalance.HUNTERS), cast: true };
    }
    static waiting(expected, people, myId) {
        const list = [];
        people.forEach((person, id) => { if (!person.spectator)
            list.push({ nick: person.nick, ai: false, me: id === myId, waiting: false, card: PhVersusBuilder.card(person.vs) }); });
        Object.keys(expected).forEach((id) => { if (!people.has(id))
            list.push({ nick: expected[id], ai: false, me: false, waiting: true, card: null }); });
        return { hunters: [], hiders: list, cast: false };
    }
}
class PhVersusView {
    constructor(root) {
        this.root = root;
        this.shownKey = "";
    }
    reset() { this.shownKey = ""; this.root.textContent = ""; }
    render(lineup) {
        const key = JSON.stringify(lineup);
        if (key === this.shownKey)
            return;
        this.shownKey = key;
        this.root.innerHTML = lineup.cast
            ? "<div class=\"phv-sides\">" + this.side("hunter", lineup.hunters) + "<div class=\"phv-vs\">VS</div>" + this.side("hider", lineup.hiders) + "</div>"
            : "<div class=\"phv-wait\">" + lineup.hiders.map((seat, k) => this.seat(seat, null, k)).join("") + "</div>";
    }
    side(role, seats) {
        return "<div class=\"phv-side " + role + "\"><h2>" + PhWords.ROLE[role] + "</h2><div class=\"phv-list\">" + seats.map((seat, k) => this.seat(seat, role, k)).join("") + "</div></div>";
    }
    seat(seat, role, index) {
        return "<div class=\"phv-card" + (seat.me ? " me" : "") + (seat.waiting ? " waiting" : "") + "\" style=\"--i:" + index + "\"><b>" + (seat.ai ? "🤖 AI " : "") + PhDom.esc(seat.nick) + "</b>" + this.lines(seat, role) + "</div>";
    }
    lines(seat, role) {
        if (seat.waiting)
            return "<span>입장하는 중…</span>";
        if (seat.ai)
            return "<span>&nbsp;</span>";
        const card = seat.card;
        if (!card)
            return "<span>기록 없음</span>";
        const rate = (wins, games) => (games ? Math.round(wins / games * 100) + "%" : "—");
        const total = "승률 <em>" + rate(card.w, card.g) + "</em> <small>" + card.g + "판</small>";
        const mine = role === "hunter" ? "술래 <em>" + rate(card.ws, card.gs) + "</em>" : role === "hider" ? "도깨비 <em>" + rate(card.wh, card.gh) + "</em>" : "";
        return "<span>" + total + "</span>" + (mine ? "<span>" + mine + "</span>" : "");
    }
}
class PhVersusCurtain {
    constructor(root, source) {
        this.root = root;
        this.source = source;
        this.closeTimer = 0;
        this.fadeTimer = 0;
        this.view = new PhVersusView(root);
    }
    sync() {
        window.clearTimeout(this.closeTimer);
        if (this.source.phase() !== "lobby") {
            this.hide();
            return;
        }
        const at = this.source.castAt(), left = at ? at + PhVersusCurtain.SHOW_MS + PhVersusCurtain.SLACK_MS - this.source.now() : 0;
        const lineup = this.source.ticket() || left > 0 ? this.source.lineup() : null;
        if (!lineup) {
            this.hide();
            return;
        }
        this.show();
        this.view.render(lineup);
        if (!this.source.ticket())
            this.closeTimer = window.setTimeout(() => this.sync(), left);
    }
    show() {
        window.clearTimeout(this.fadeTimer);
        if (this.root.hidden || this.root.classList.contains("out"))
            this.view.reset();
        this.root.classList.remove("out");
        this.root.hidden = false;
    }
    hide() {
        if (this.root.hidden || this.root.classList.contains("out"))
            return;
        this.root.classList.add("out");
        this.fadeTimer = window.setTimeout(() => { this.root.hidden = true; this.root.classList.remove("out"); this.view.reset(); }, PhVersusCurtain.FADE_MS);
    }
}
PhVersusCurtain.SHOW_MS = 5000;
PhVersusCurtain.SLACK_MS = 3000;
PhVersusCurtain.FADE_MS = 350;
