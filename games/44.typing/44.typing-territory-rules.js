"use strict";
class WordTerritoryRules {
    static catchupFactor(rank, strength) {
        return 1 + strength * (Math.max(1, Math.min(WordTerritoryRules.SEATS, rank)) - 1) / (WordTerritoryRules.SEATS - 1);
    }
}
WordTerritoryRules.RADIUS = 4;
WordTerritoryRules.SEATS = 4;
WordTerritoryRules.MATCH_MS = 60000;
WordTerritoryRules.WALL_MS = 10000;
WordTerritoryRules.SHIELD_MS = 7000;
WordTerritoryRules.SHORT_COUNT = 3;
WordTerritoryRules.ENCLOSE_MAX = 5;
WordTerritoryRules.STEAL_COUNT = 2;
WordTerritoryRules.STEAL_PER_RANK = 6;
WordTerritoryRules.METEOR_ENABLED = false;
WordTerritoryRules.METEOR_FIRST_MS = 20000;
WordTerritoryRules.METEOR_EVERY_MS = 20000;
WordTerritoryRules.METEOR_WARN_MS = 3000;
WordTerritoryRules.COMEBACK_LEFT_MS = 10000;
WordTerritoryRules.CATCHUP_EASY_RANK = 3;
WordTerritoryRules.LUCK_BOX_RATIO = 0.15;
WordTerritoryRules.LUCK_BOX_REFILL = 1;
WordTerritoryRules.LUCK_GOLD = 8;
WordTerritoryRules.LUCK_BOMB = 3;
WordTerritoryRules.LUCK_METEOR_MIN = 12;
WordTerritoryRules.LUCK_METEOR_MAX = 16;
WordTerritoryRules.LUCK_METEOR_EMPTY = 0;
WordTerritoryRules.LUCK_METEOR_CATCHUP = 12;
WordTerritoryRules.LUCK_CATCHUP = 8;
WordTerritoryRules.LUCK_SPREAD = 25;
WordTerritoryRules.LUCK_STEAL = 20;
WordTerritoryRules.LUCK_SHIELD = 20;
WordTerritoryRules.LUCK_SHORT = 20;
WordTerritoryRules.LUCK_MISS = 0;
class WordTerritoryRandom {
    constructor(seed) { this.state = (seed >>> 0) || 1; }
    next() {
        this.state = (this.state + 0x6d2b79f5) >>> 0;
        let t = this.state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    int(count) { return Math.floor(this.next() * count); }
    pick(list) { return list[this.int(list.length)]; }
    shuffle(list) {
        for (let i = list.length - 1; i > 0; i--) {
            const j = this.int(i + 1);
            const swap = list[i];
            list[i] = list[j];
            list[j] = swap;
        }
        return list;
    }
    weighted(entries) {
        const total = entries.reduce((sum, [, weight]) => sum + Math.max(0, weight), 0);
        let roll = this.next() * total;
        for (const [value, weight] of entries) {
            roll -= Math.max(0, weight);
            if (roll < 0)
                return value;
        }
        return entries[entries.length - 1][0];
    }
}
class WordTerritoryHex {
    constructor(radius) {
        this.radius = radius;
        this.q = [];
        this.r = [];
        this.neighbors = [];
        this.index = new Map();
        for (let q = -radius; q <= radius; q++) {
            for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) {
                this.index.set(q + "," + r, this.q.length);
                this.q.push(q);
                this.r.push(r);
            }
        }
        for (let i = 0; i < this.q.length; i++) {
            this.neighbors.push(WordTerritoryHex.DIRECTIONS.map(([dq, dr]) => this.at(this.q[i] + dq, this.r[i] + dr)).filter((n) => n >= 0));
        }
        this.corners = [[radius, -radius], [radius, 0], [-radius, radius], [-radius, 0]].map(([q, r]) => this.at(q, r));
    }
    get size() { return this.q.length; }
    at(q, r) { return this.index.get(q + "," + r) ?? -1; }
}
WordTerritoryHex.DIRECTIONS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
class WordTerritoryWordDeck {
    constructor(language, rng) {
        this.language = language;
        this.rng = rng;
        this.used = new Set();
        const length = (text) => Array.from(text).length;
        if (language === "ko") {
            const words = MeteorWordBank.KO_WORDS;
            const lines = MeteorWordBank.KO_LINES;
            const wallLines = lines.map((l) => l.replace(WordTerritoryWordDeck.SENTENCE_END, "")).filter((l) => length(l) <= 16);
            this.pools = { empty: words.filter((w) => length(w) <= 3), steal: words.filter((w) => length(w) >= 4), wall: wallLines };
            this.easyPools = { empty: words.filter((w) => length(w) === 2), steal: words.filter((w) => length(w) === 3), wall: words.filter((w) => length(w) >= 4) };
        }
        else {
            const words = MeteorWordBank.EN_WORDS;
            this.pools = { empty: words.filter((w) => w.length >= 3 && w.length <= 5), steal: words.filter((w) => w.length >= 6), wall: words.filter((w) => w.length >= 7) };
            this.easyPools = { empty: words.filter((w) => w.length <= 3), steal: words.filter((w) => w.length >= 4 && w.length <= 5), wall: words.filter((w) => w.length >= 6) };
        }
    }
    draw(tier, easy) {
        const pool = (easy ? this.easyPools : this.pools)[tier];
        for (let tries = 0; tries < 40; tries++) {
            const word = this.rng.pick(pool);
            if (this.used.has(word))
                continue;
            this.used.add(word);
            return word;
        }
        return this.rng.pick(pool);
    }
    release(word) { this.used.delete(word); }
}
WordTerritoryWordDeck.SENTENCE_END = /\.$/;
class WordTerritoryCell {
    constructor() {
        this.owner = -1;
        this.kind = "plain";
        this.word = "";
        this.easy = "";
        this.heldAt = 0;
        this.wall = false;
        this.home = false;
    }
}
class WordTerritoryMatch {
    constructor(language, seed) {
        this.language = language;
        this.seed = seed;
        this.board = new WordTerritoryHex(WordTerritoryRules.RADIUS);
        this.cells = [];
        this.seats = [];
        this.events = [];
        this.meteorCells = [];
        this.meteorAt = WordTerritoryRules.METEOR_FIRST_MS;
        this.ended = false;
        this.comebackDone = false;
        this.warned = false;
        this.rng = new WordTerritoryRandom(seed);
        this.deck = new WordTerritoryWordDeck(language, this.rng);
        for (let i = 0; i < this.board.size; i++)
            this.cells.push(new WordTerritoryCell());
        for (let s = 0; s < WordTerritoryRules.SEATS; s++)
            this.seats.push({ shieldUntil: 0, shortLeft: 0, claims: 0, keys: 0 });
        this.setup();
    }
    setup() {
        this.board.corners.forEach((corner, seat) => {
            const cell = this.cells[corner];
            cell.owner = seat;
            cell.home = true;
        });
        const free = this.rng.shuffle(this.cells.map((_, i) => i).filter((i) => !this.nearHome(i)));
        const take = (count, kind) => {
            for (let n = 0; n < count && free.length; n++)
                this.cells[free.pop()].kind = kind;
        };
        take(this.luckyTarget(), "lucky");
        take(WordTerritoryRules.LUCK_GOLD, "gold");
        take(WordTerritoryRules.LUCK_BOMB, "bomb");
        this.cells.forEach((cell) => this.rewordCell(cell));
    }
    luckyTarget() { return Math.round(this.board.size * WordTerritoryRules.LUCK_BOX_RATIO); }
    nearHome(index) {
        return this.board.corners.includes(index) || this.board.neighbors[index].some((n) => this.board.corners.includes(n));
    }
    tierOf(cell) {
        return cell.owner < 0 ? "empty" : cell.wall ? "wall" : "steal";
    }
    rewordCell(cell) {
        if (cell.word)
            this.deck.release(cell.word);
        if (cell.easy)
            this.deck.release(cell.easy);
        if (cell.home) {
            cell.word = cell.easy = "";
            return;
        }
        const tier = this.tierOf(cell);
        cell.word = this.deck.draw(tier, false);
        cell.easy = this.deck.draw(tier, true);
    }
    score(seat) {
        let total = 0;
        this.cells.forEach((cell) => { if (cell.owner === seat)
            total += cell.kind === "gold" ? 2 : 1; });
        return total;
    }
    scores() { return this.seats.map((_, seat) => this.score(seat)); }
    rankOf(seat, scores = this.scores()) {
        const mine = scores[seat];
        return 1 + scores.filter((value) => value > mine).length;
    }
    shielded(seat, now) { return seat >= 0 && this.seats[seat].shieldUntil > now; }
    visibleTo(seat, index) {
        const cell = this.cells[index];
        if (cell.owner === seat || cell.home)
            return false;
        return this.board.neighbors[index].some((n) => this.cells[n].owner === seat);
    }
    display(seat, index, scores = this.scores()) {
        if (!this.visibleTo(seat, index))
            return null;
        const cell = this.cells[index];
        const easy = this.rankOf(seat, scores) >= WordTerritoryRules.CATCHUP_EASY_RANK && WordTerritoryRules.LUCK_CATCHUP > 0;
        const text = easy ? cell.easy : cell.word;
        return this.seats[seat].shortLeft > 0 ? Array.from(text)[0] : text;
    }
    targets(seat) {
        const scores = this.scores();
        const list = [];
        for (let i = 0; i < this.cells.length; i++) {
            const text = this.display(seat, i, scores);
            if (text !== null)
                list.push({ index: i, text });
        }
        return list;
    }
    claim(seat, typed, now) {
        if (this.ended)
            return null;
        const text = typed.trim();
        if (!text)
            return null;
        const hit = this.targets(seat).filter((target) => target.text === text).map((target) => target.index).sort((a, b) => this.priority(b) - this.priority(a))[0];
        if (hit === undefined)
            return null;
        const cell = this.cells[hit];
        const from = cell.owner;
        if (from >= 0 && this.shielded(from, now))
            return this.emit({ kind: "blocked", at: now, seat, from, cells: [hit] });
        const state = this.seats[seat];
        if (state.shortLeft > 0)
            state.shortLeft--;
        state.claims++;
        state.keys += KeystrokeCounter.ofText(text);
        const kind = cell.kind;
        this.take(hit, seat, now);
        const event = this.emit({ kind: from >= 0 ? "steal" : "claim", at: now, seat, from, cells: [hit] });
        if (kind === "lucky") {
            cell.kind = "plain";
            this.refillLucky();
            this.rollLuck(seat, hit, now);
        }
        if (kind === "bomb") {
            cell.kind = "plain";
            this.blast(seat, hit, now);
        }
        this.encloseAround(seat, hit, now);
        return event;
    }
    priority(index) {
        const kind = this.cells[index].kind;
        return kind === "bomb" ? 3 : kind === "gold" ? 2 : kind === "lucky" ? 1 : 0;
    }
    emit(event) {
        this.events.push(event);
        return event;
    }
    take(index, seat, now) {
        const cell = this.cells[index];
        cell.owner = seat;
        cell.heldAt = now;
        cell.wall = false;
        this.rewordCell(cell);
    }
    release(index) {
        const cell = this.cells[index];
        cell.owner = -1;
        cell.wall = false;
        this.rewordCell(cell);
    }
    takeable(index, seat, now) {
        const cell = this.cells[index];
        return !cell.home && cell.owner !== seat && !this.shielded(cell.owner, now);
    }
    blast(seat, index, now) {
        const won = this.board.neighbors[index].filter((n) => this.takeable(n, seat, now));
        won.forEach((n) => this.take(n, seat, now));
        this.emit({ kind: "bomb", at: now, seat, from: -1, cells: won });
    }
    rollLuck(seat, index, now) {
        const factor = WordTerritoryRules.catchupFactor(this.rankOf(seat), WordTerritoryRules.LUCK_CATCHUP);
        const luck = this.rng.weighted([
            ["spread", WordTerritoryRules.LUCK_SPREAD * factor],
            ["steal", WordTerritoryRules.LUCK_STEAL * factor],
            ["shield", WordTerritoryRules.LUCK_SHIELD * factor],
            ["short", WordTerritoryRules.LUCK_SHORT * factor],
            ["miss", WordTerritoryRules.LUCK_MISS / factor]
        ]);
        const state = this.seats[seat];
        let cells = [];
        if (luck === "spread") {
            cells = this.board.neighbors[index].filter((n) => this.cells[n].owner < 0 && !this.cells[n].home);
            cells.forEach((n) => this.take(n, seat, now));
        }
        else if (luck === "steal") {
            const scores = this.scores();
            const mine = this.rankOf(seat, scores);
            const pool = this.cells.map((_, i) => i).filter((i) => this.takeable(i, seat, now) && this.cells[i].owner >= 0);
            const ahead = pool.filter((i) => this.rankOf(this.cells[i].owner, scores) < mine);
            cells = this.rng.shuffle(ahead.length ? ahead : pool).slice(0, WordTerritoryRules.STEAL_COUNT + WordTerritoryRules.STEAL_PER_RANK * (mine - 1));
            cells.forEach((n) => this.take(n, seat, now));
        }
        else if (luck === "shield")
            state.shieldUntil = now + WordTerritoryRules.SHIELD_MS;
        else if (luck === "short")
            state.shortLeft = WordTerritoryRules.SHORT_COUNT;
        this.emit({ kind: "luck", at: now, seat, from: -1, cells, luck });
    }
    refillLucky() {
        if (!WordTerritoryRules.LUCK_BOX_REFILL)
            return;
        const count = this.cells.filter((cell) => cell.kind === "lucky").length;
        if (count >= this.luckyTarget())
            return;
        const hidden = this.cells.map((_, i) => i).filter((i) => {
            const cell = this.cells[i];
            return cell.owner < 0 && cell.kind === "plain" && !cell.home && !this.board.neighbors[i].some((n) => this.cells[n].owner >= 0);
        });
        const pool = hidden.length ? hidden : this.cells.map((_, i) => i).filter((i) => this.cells[i].owner < 0 && this.cells[i].kind === "plain");
        if (pool.length)
            this.cells[this.rng.pick(pool)].kind = "lucky";
    }
    encloseAround(seat, index, now) {
        const won = [];
        this.board.neighbors[index].forEach((start) => {
            if (this.cells[start].owner === seat || won.includes(start))
                return;
            const region = this.pocket(seat, start);
            if (!region)
                return;
            region.filter((i) => this.takeable(i, seat, now)).forEach((i) => { this.take(i, seat, now); won.push(i); });
        });
        if (won.length)
            this.emit({ kind: "enclose", at: now, seat, from: -1, cells: won });
    }
    pocket(seat, start) {
        const seen = new Set([start]);
        const queue = [start];
        while (queue.length) {
            const current = queue.shift();
            if (this.cells[current].home)
                return null;
            for (const n of this.board.neighbors[current]) {
                if (seen.has(n) || this.cells[n].owner === seat)
                    continue;
                seen.add(n);
                if (seen.size > WordTerritoryRules.ENCLOSE_MAX)
                    return null;
                queue.push(n);
            }
        }
        return Array.from(seen);
    }
    tick(now) {
        if (this.ended)
            return;
        this.cells.forEach((cell) => {
            if (cell.owner >= 0 && !cell.home && !cell.wall && now - cell.heldAt >= WordTerritoryRules.WALL_MS) {
                cell.wall = true;
                this.rewordCell(cell);
            }
        });
        if (WordTerritoryRules.METEOR_ENABLED && this.meteorAt < WordTerritoryRules.MATCH_MS) {
            if (!this.warned && now >= this.meteorAt - WordTerritoryRules.METEOR_WARN_MS) {
                this.warned = true;
                const count = WordTerritoryRules.LUCK_METEOR_MIN + this.rng.int(WordTerritoryRules.LUCK_METEOR_MAX - WordTerritoryRules.LUCK_METEOR_MIN + 1);
                this.meteorCells = this.rng.shuffle(this.cells.map((_, i) => i).filter((i) => !this.cells[i].home)).slice(0, count);
                this.emit({ kind: "meteorWarn", at: now, seat: -1, from: -1, cells: this.meteorCells.slice() });
            }
            if (now >= this.meteorAt)
                this.dropMeteor(now);
        }
        if (!this.comebackDone && now >= WordTerritoryRules.MATCH_MS - WordTerritoryRules.COMEBACK_LEFT_MS) {
            this.comebackDone = true;
            this.giveComebackBombs(now);
        }
        if (now >= WordTerritoryRules.MATCH_MS) {
            this.ended = true;
            this.emit({ kind: "end", at: now, seat: -1, from: -1, cells: [] });
        }
    }
    dropMeteor(now) {
        const scores = this.scores();
        const weights = this.seats.map((_, seat) => [seat, WordTerritoryRules.catchupFactor(this.rankOf(seat, scores), WordTerritoryRules.LUCK_METEOR_CATCHUP)]);
        this.meteorCells.forEach((index) => {
            if (this.rng.next() < WordTerritoryRules.LUCK_METEOR_EMPTY)
                this.release(index);
            else
                this.take(index, this.rng.weighted(weights), now);
        });
        this.emit({ kind: "meteor", at: now, seat: -1, from: -1, cells: this.meteorCells.slice() });
        this.meteorCells = [];
        this.meteorAt += WordTerritoryRules.METEOR_EVERY_MS;
        this.warned = false;
    }
    giveComebackBombs(now) {
        const scores = this.scores();
        this.seats.forEach((_, seat) => {
            if (this.rankOf(seat, scores) < 3)
                return;
            const options = this.targets(seat).map((target) => target.index).filter((i) => this.cells[i].kind === "plain");
            if (!options.length)
                return;
            const index = this.rng.pick(options);
            this.cells[index].kind = "bomb";
            this.emit({ kind: "bombGift", at: now, seat, from: -1, cells: [index] });
        });
    }
    progressMark() {
        const walls = this.cells.filter((cell) => cell.wall).length;
        return this.events.length + "|" + walls + "|" + this.meteorAt + "|" + this.warned + "|" + this.comebackDone + "|" + this.ended;
    }
    standings() {
        const scores = this.scores();
        return this.seats.map((_, seat) => ({ seat, score: scores[seat], rank: this.rankOf(seat, scores) })).sort((a, b) => a.rank - b.rank || a.seat - b.seat);
    }
}
class WordTerritoryBot {
    constructor(seat, kpm, rng) {
        this.seat = seat;
        this.kpm = kpm;
        this.rng = rng;
        this.plan = null;
    }
    step(match, now) {
        if (match.ended)
            return null;
        if (!this.plan)
            this.plan = this.choose(match, now);
        if (!this.plan || now < this.plan.readyAt)
            return null;
        const plan = this.plan;
        this.plan = null;
        if (match.display(this.seat, plan.index) !== plan.text)
            return null;
        return match.claim(this.seat, plan.text, now);
    }
    choose(match, now) {
        const scores = match.scores();
        let best = null;
        let bestValue = -1;
        match.targets(this.seat).forEach((target) => {
            const cell = match.cells[target.index];
            if (cell.owner >= 0 && match.shielded(cell.owner, now))
                return;
            let value = cell.kind === "bomb" ? 3 : cell.kind === "gold" ? 2 : cell.kind === "lucky" ? 1.8 : 1;
            if (cell.owner >= 0)
                value += match.rankOf(cell.owner, scores) === 1 ? 0.6 : 0.3;
            const cost = KeystrokeCounter.ofText(target.text) + 1;
            const worth = value / cost * (0.75 + this.rng.next() * 0.5);
            if (worth > bestValue) {
                bestValue = worth;
                best = { index: target.index, text: target.text, readyAt: now + cost / this.kpm * 60000 + 400 + this.rng.next() * 500 };
            }
        });
        return best;
    }
}
WordTerritoryBot.LEVELS = { easy: 120, normal: 200, hard: 300 };
