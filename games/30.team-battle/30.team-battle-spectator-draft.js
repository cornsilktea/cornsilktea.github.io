"use strict";
class SpectatorDraftView {
    constructor(root) {
        this.root = root;
        this.shownKey = "";
    }
    reset() {
        this.shownKey = "";
        this.root.textContent = "";
    }
    render(blue, red) {
        const key = JSON.stringify([blue, red]);
        if (key === this.shownKey)
            return;
        this.shownKey = key;
        this.root.innerHTML = '<div class="sdv-vs">VS</div>' + this.sideHtml(blue) + this.sideHtml(red);
    }
    sideHtml(side) {
        return '<section class="sdv-side ' + side.team + '"><div class="sdv-head"><span class="sdv-team">' + AccountHtml.esc(side.teamName) + "</span>"
            + this.banHtml(side.ban) + '</div><div class="sdv-rows">' + side.seats.map((seat) => this.seatHtml(seat)).join("") + "</div></section>";
    }
    banHtml(ban) {
        if (ban.state === "done")
            return '<span class="sdv-ban"><em>밴</em><span class="sdv-face banned">' + this.faceHtml(ban.face, ban.name) + "</span><b>" + AccountHtml.esc(ban.name) + "</b></span>";
        const text = ban.state === "none" ? "밴 없음" : ban.state === "now" ? "밴 고르는 중…" : "밴 대기";
        return '<span class="sdv-ban ' + ban.state + '"><em>밴</em><b>' + text + "</b></span>";
    }
    seatHtml(seat) {
        return '<div class="sdv-player">' + this.mostsHtml(seat) + this.slotHtml(seat) + "</div>";
    }
    slotHtml(seat) {
        const face = seat.state === "picked" ? '<span class="sdv-face">' + this.faceHtml(seat.pickFace, seat.pickName) + "</span>" : '<span class="sdv-face blank"></span>';
        return '<div class="sdv-slot ' + seat.state + '"><span class="sdv-nick">' + AccountHtml.esc(seat.nick) + '</span><span class="sdv-label">'
            + AccountHtml.esc(seat.label) + "</span>" + face + "</div>";
    }
    mostsHtml(seat) {
        if (seat.state === "empty")
            return '<div class="sdv-mosts"></div>';
        if (seat.computer)
            return '<div class="sdv-mosts"><span class="sdv-none">🤖 컴퓨터</span></div>';
        if (!seat.mosts.length)
            return '<div class="sdv-mosts"><span class="sdv-none">기록 없음</span></div>';
        return '<div class="sdv-mosts">' + seat.mosts.slice(0, SpectatorDraftView.MOST_SHOWN).map((most) => this.mostHtml(most, seat.pickId)).join("") + "</div>";
    }
    mostHtml(most, pickId) {
        const rate = most.games ? Math.round(most.wins / most.games * 100) : 0;
        return '<div class="sdv-most' + (most.charId === pickId ? " hit" : "") + '" title="' + AccountHtml.esc(most.name) + '"><span class="sdv-face">'
            + this.faceHtml(most.face, most.name) + "</span><b>" + AccountHtml.esc(most.name) + "</b><span class=\"sdv-rate\"><em>" + rate + "%</em><small>(" + most.games + "판)</small></span></div>";
    }
    faceHtml(src, name) {
        return '<img src="' + AccountHtml.esc(src) + '" alt="' + AccountHtml.esc(name) + '">';
    }
}
SpectatorDraftView.MOST_SHOWN = 4;
