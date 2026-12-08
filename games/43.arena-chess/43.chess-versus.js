"use strict";
class ChessRankTally {
    constructor(games = 0, firsts = 0, rankSum = 0) {
        this.games = games;
        this.firsts = firsts;
        this.rankSum = rankSum;
    }
    static from(raw) {
        return new ChessRankTally(Number(raw?.g) || 0, Number(raw?.f) || 0, Number(raw?.s) || 0);
    }
    get empty() { return this.games <= 0; }
    get average() { return this.games ? this.rankSum / this.games : 0; }
    get firstRate() { return this.games ? this.firsts / this.games : 0; }
    get averageText() { return this.empty ? "-" : this.average.toFixed(1) + "등"; }
    get firstRateText() { return this.empty ? "-" : Math.round(this.firstRate * 100) + "%"; }
    add(rank) {
        this.games++;
        this.rankSum += rank;
        if (rank === 1)
            this.firsts++;
    }
    toData() {
        return { g: this.games, f: this.firsts, s: this.rankSum };
    }
}
class ChessUnitLedger {
    constructor(key = ChessUnitLedger.KEY) {
        this.key = key;
        this.tallies = new Map();
        try {
            const raw = JSON.parse(localStorage.getItem(key) || "{}");
            for (const id of ChessUnitBook.IDS)
                if (raw[id])
                    this.tallies.set(id, ChessRankTally.from(raw[id]));
        }
        catch (error) {
            this.tallies.clear();
        }
    }
    add(units, rank) {
        for (const unit of new Set(units)) {
            const tally = this.tallies.get(unit) || new ChessRankTally();
            tally.add(rank);
            this.tallies.set(unit, tally);
        }
        this.save();
    }
    adopt(rows) {
        this.tallies.clear();
        for (const id of ChessUnitBook.IDS)
            if (rows[id])
                this.tallies.set(id, ChessRankTally.from(rows[id]));
    }
    top() {
        return [...this.tallies.entries()]
            .map(([unit, tally]) => ({ unit, tally }))
            .sort((a, b) => b.tally.games - a.tally.games || a.tally.average - b.tally.average)
            .slice(0, ChessUnitLedger.TOP);
    }
    save() {
        const data = {};
        this.tallies.forEach((tally, unit) => { data[unit] = tally.toData(); });
        try {
            localStorage.setItem(this.key, JSON.stringify(data));
        }
        catch (error) {
            return;
        }
    }
}
ChessUnitLedger.KEY = "arenachess_units_v1";
ChessUnitLedger.TOP = 3;
class ChessRandomRecord {
    constructor() {
        this.units = new ChessUnitLedger(ChessRandomRecord.UNIT_KEY);
        let raw;
        try {
            raw = JSON.parse(localStorage.getItem(ChessRandomRecord.KEY) || "{}");
        }
        catch (error) {
            raw = undefined;
        }
        this.tally = ChessRankTally.from(raw);
    }
    add(rank, units) {
        this.tally.add(rank);
        this.units.add(units, rank);
        try {
            localStorage.setItem(ChessRandomRecord.KEY, JSON.stringify(this.tally.toData()));
        }
        catch (error) {
            return;
        }
    }
    adopt(data) {
        this.tally = ChessRankTally.from(data);
        this.units.adopt(data.u || {});
    }
    place() {
        return this.tally.empty ? null : { g: this.tally.games, s: this.tally.rankSum };
    }
    toSeat() {
        return { t: this.tally.toData(), u: this.units.top().map((row) => ({ id: row.unit, ...row.tally.toData() })) };
    }
    static tallyOf(data) {
        return data ? ChessRankTally.from(data.t) : null;
    }
    static unitsOf(data) {
        const rows = data && Array.isArray(data.u) ? data.u : [];
        return rows
            .filter((row) => ChessUnitBook.IDS.indexOf(row.id) >= 0)
            .slice(0, ChessUnitLedger.TOP)
            .map((row) => ({ unit: row.id, tally: ChessRankTally.from(row) }));
    }
}
ChessRandomRecord.KEY = "arenachess_random_v1";
ChessRandomRecord.UNIT_KEY = "arenachess_random_units_v1";
class ChessVersusCard {
    static build(seat) {
        const card = ChessDom.make("div", "vs-card" + (seat.me ? " me" : "") + (seat.botStyle ? " bot" : ""));
        const head = ChessDom.make("div", "vs-head");
        head.appendChild(ChessDom.img(seat.face, "vs-face"));
        const info = ChessDom.make("div", "vs-info");
        info.appendChild(ChessDom.make("div", "vs-name", seat.name));
        info.appendChild(ChessDom.make("div", "vs-tag", ChessVersusCard.tag(seat)));
        info.appendChild(ChessVersusCard.overall(seat));
        head.appendChild(info);
        card.appendChild(head);
        if (!seat.botStyle)
            card.appendChild(ChessVersusCard.units(seat));
        return card;
    }
    static tag(seat) {
        if (seat.botStyle)
            return "🤖 AI · " + ChessVersusCard.STYLE_LABELS[seat.botStyle];
        return seat.me ? "내 기록" : "";
    }
    static overall(seat) {
        const line = ChessDom.make("div", "vs-overall");
        if (!seat.tally) {
            line.appendChild(ChessDom.make("span", "vs-none", seat.botStyle ? "컴퓨터" : "기록 없음"));
            return line;
        }
        if (seat.tally.empty) {
            line.appendChild(ChessDom.make("span", "vs-none", "기록 없음"));
            return line;
        }
        line.appendChild(ChessVersusCard.stat("평균 등수", seat.tally.averageText));
        line.appendChild(ChessVersusCard.stat("우승 비율", seat.tally.firstRateText));
        line.appendChild(ChessDom.make("span", "vs-games", seat.tally.games + "판"));
        return line;
    }
    static stat(label, value) {
        const box = ChessDom.make("span", "vs-stat");
        box.appendChild(ChessDom.make("i", "", label));
        box.appendChild(ChessDom.make("b", "", value));
        return box;
    }
    static units(seat) {
        const list = ChessDom.make("div", "vs-units");
        for (let i = 0; i < ChessUnitLedger.TOP; i++) {
            const unit = seat.units[i];
            if (!unit) {
                list.appendChild(ChessDom.make("div", "vs-unit empty"));
                continue;
            }
            const row = ChessDom.make("div", "vs-unit");
            row.appendChild(ChessDom.img(unit.face, "vs-unit-face"));
            const text = ChessDom.make("div", "vs-unit-text");
            text.appendChild(ChessDom.make("b", "", unit.name));
            text.appendChild(ChessDom.make("span", "", "평균 " + unit.tally.averageText));
            text.appendChild(ChessDom.make("span", "", "우승 " + unit.tally.firstRateText));
            row.appendChild(text);
            list.appendChild(row);
        }
        return list;
    }
}
ChessVersusCard.STYLE_LABELS = { collector: "모으기형", grower: "성장형", synergy: "조합형" };
class ChessVersusCurtain {
    constructor() {
        this.root = ChessDom.byId("versusCurtain");
        this.grid = ChessDom.byId("vsGrid");
        this.left = 0;
        this.shown = 0;
        this.root.addEventListener("pointerdown", () => {
            if (this.shown >= ChessVersusCurtain.SKIP_AFTER)
                this.close();
        });
    }
    get open() { return !this.root.hidden; }
    show(seats) {
        this.grid.textContent = "";
        seats.forEach((seat) => this.grid.appendChild(ChessVersusCard.build(seat)));
        this.grid.appendChild(ChessDom.make("div", "vs-mark", "VS"));
        this.left = ChessVersusCurtain.SHOW_SECONDS;
        this.shown = 0;
        this.root.hidden = false;
    }
    update(dt) {
        if (!this.open)
            return;
        this.shown += dt;
        this.left -= dt;
        if (this.left <= 0)
            this.close();
    }
    close() {
        this.root.hidden = true;
    }
}
ChessVersusCurtain.SHOW_SECONDS = 4;
ChessVersusCurtain.SKIP_AFTER = 1.2;
