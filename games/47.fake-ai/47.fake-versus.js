"use strict";
class FaVersusBuilder {
    static card(raw) {
        const card = FaTallyMath.normalize(raw);
        return card.g > 0 ? card : null;
    }
    static fromCast(seats, people, myId) {
        const list = seats.map((seat) => {
            const person = people.get(seat.id);
            return { nick: seat.nick, ai: seat.bot, me: seat.id === myId, waiting: false, card: person ? FaVersusBuilder.card(person.vs) : null };
        });
        return { detectives: list.slice(0, FaBalance.DETECTIVES), agents: list.slice(FaBalance.DETECTIVES), cast: true };
    }
    static waiting(expected, people, myId) {
        const list = [];
        people.forEach((person, id) => { if (!person.spectator)
            list.push({ nick: person.nick, ai: false, me: id === myId, waiting: false, card: FaVersusBuilder.card(person.vs) }); });
        Object.keys(expected).forEach((id) => { if (!people.has(id))
            list.push({ nick: expected[id], ai: false, me: false, waiting: true, card: null }); });
        return { detectives: [], agents: list, cast: false };
    }
}
class FaVersusView {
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
            ? "<div class=\"fav-sides\">" + this.side("detective", lineup.detectives) + "<div class=\"fav-vs\">VS</div>" + this.side("agent", lineup.agents) + "</div>"
            : "<div class=\"fav-wait\">" + lineup.agents.map((seat, k) => this.seat(seat, null, k)).join("") + "</div>";
    }
    side(role, seats) {
        return "<div class=\"fav-side " + role + "\"><h2>" + FaWords.ROLE[role] + "</h2><div class=\"fav-list\">" + seats.map((seat, k) => this.seat(seat, role, k)).join("") + "</div></div>";
    }
    seat(seat, role, index) {
        return "<div class=\"fav-card" + (seat.me ? " me" : "") + (seat.waiting ? " waiting" : "") + "\" style=\"--i:" + index + "\"><b>" + (seat.ai ? "🤖 AI " : "") + FaDom.esc(seat.nick) + "</b>" + this.lines(seat, role) + "</div>";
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
        const mine = role === "detective" ? "감별사 <em>" + rate(card.wd, card.gd) + "</em>" : role === "agent" ? "요원 <em>" + rate(card.wa, card.ga) + "</em>" : "";
        return "<span>" + total + "</span>" + (mine ? "<span>" + mine + "</span>" : "");
    }
}
class FaVersusCurtain {
    constructor(root, source) {
        this.root = root;
        this.source = source;
        this.closeTimer = 0;
        this.fadeTimer = 0;
        this.view = new FaVersusView(root);
    }
    sync() {
        window.clearTimeout(this.closeTimer);
        if (this.source.phase() !== "lobby") {
            this.hide();
            return;
        }
        const at = this.source.castAt(), left = at ? at + FaVersusCurtain.SHOW_MS + FaVersusCurtain.SLACK_MS - this.source.now() : 0;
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
        this.fadeTimer = window.setTimeout(() => { this.root.hidden = true; this.root.classList.remove("out"); this.view.reset(); }, FaVersusCurtain.FADE_MS);
    }
}
FaVersusCurtain.SHOW_MS = 5000;
FaVersusCurtain.SLACK_MS = 3000;
FaVersusCurtain.FADE_MS = 350;
