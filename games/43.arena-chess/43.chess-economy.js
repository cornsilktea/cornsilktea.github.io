"use strict";
class ChessFightRecipe {
    constructor(home, away, seed) {
        this.home = home;
        this.away = away;
        this.seed = seed;
        this.gears = [];
    }
    combat(record) {
        const c = new ChessCombat([this.home, this.away], this.seed, record);
        this.gears.forEach((order, rank) => c.midGear(order, rank));
        return c;
    }
    standingAt(team, key, at) {
        const c = this.combat(false);
        while (!c.ended && c.time < at - 1e-9)
            c.tick(ChessBalance.TICK);
        if (c.ended)
            return "over";
        const f = c.pieceFighter(team, key);
        if (!f)
            return "absent";
        return f.alive ? "alive" : "dead";
    }
}
class ChessMidFight {
    static seat(report, id) {
        const index = report.fights.findIndex((f) => f.home === id || (!f.ghost && f.away === id));
        if (index < 0)
            return null;
        return { index, team: report.fights[index].home === id ? 0 : 1 };
    }
    static moment(at) {
        return Math.round(Math.max(0, at) * 1000) / 1000;
    }
}
class ChessPiece {
    constructor(key, unit, star, zone, spot, items = []) {
        this.key = key;
        this.unit = unit;
        this.star = star;
        this.zone = zone;
        this.spot = spot;
        this.items = items;
    }
    get cost() {
        return ChessUnitBook.get(this.unit).cost;
    }
    get copies() {
        return ChessBalance.STAR_COPIES[this.star];
    }
    sellValue() {
        return this.cost * this.copies;
    }
}
class ChessPool {
    constructor() {
        this.counts = new Map();
        for (const spec of ChessUnitBook.LIST)
            this.counts.set(spec.id, ChessBalance.POOL_COPIES[spec.cost]);
    }
    left(id) {
        return this.counts.get(id) ?? 0;
    }
    take(id, n = 1) {
        if (this.left(id) < n)
            return false;
        this.counts.set(id, this.left(id) - n);
        return true;
    }
    give(id, n = 1) {
        this.counts.set(id, this.left(id) + n);
    }
    draw(rng, level, banned = ChessPool.NONE) {
        const odds = ChessBalance.SHOP_ODDS[Math.min(level, ChessBalance.MAX_LEVEL)];
        let roll = rng.next(), cost = 1;
        for (let i = 0; i < odds.length; i++) {
            if (roll < odds[i]) {
                cost = i + 1;
                break;
            }
            roll -= odds[i];
            cost = i + 1;
        }
        for (const tryCost of ChessPool.fallbackOrder(cost)) {
            const pick = this.drawCost(rng, tryCost, banned);
            if (pick)
                return pick;
        }
        return null;
    }
    total() {
        let n = 0;
        for (const v of this.counts.values())
            n += v;
        return n;
    }
    drawCost(rng, cost, banned) {
        const units = ChessUnitBook.ofCost(cost).filter((u) => !banned.has(u.id));
        let sum = 0;
        for (const u of units)
            sum += this.left(u.id);
        if (sum <= 0)
            return null;
        let roll = rng.int(sum);
        for (const u of units) {
            roll -= this.left(u.id);
            if (roll < 0) {
                this.take(u.id);
                return u.id;
            }
        }
        return null;
    }
    static fallbackOrder(cost) {
        const order = [cost];
        for (let d = 1; d < 4; d++) {
            if (cost - d >= 1)
                order.push(cost - d);
            if (cost + d <= 4)
                order.push(cost + d);
        }
        return order;
    }
}
ChessPool.NONE = new Set();
class ChessShop {
    constructor() {
        this.slots = new Array(ChessBalance.SHOP_SLOTS).fill(null);
        this.locked = false;
    }
    refill(pool, rng, level, banned = ChessPool.NONE) {
        this.release(pool);
        for (let i = 0; i < this.slots.length; i++)
            this.slots[i] = pool.draw(rng, level, banned);
    }
    release(pool) {
        for (let i = 0; i < this.slots.length; i++) {
            const id = this.slots[i];
            if (id)
                pool.give(id);
            this.slots[i] = null;
        }
    }
}
class ChessMaterialSupply {
    constructor() {
        this.counts = new Map();
        this.total = 0;
    }
    draw(rng) {
        const open = ChessItemBook.MATERIALS.filter((id) => this.allows(id));
        const id = rng.pick(open.length ? open : ChessItemBook.MATERIALS);
        this.counts.set(id, (this.counts.get(id) ?? 0) + 1);
        this.total++;
        return id;
    }
    count(id) { return this.counts.get(id) ?? 0; }
    get received() { return this.total; }
    allows(id) {
        const after = this.count(id) + 1;
        return after <= Math.max(1, Math.floor((this.total + 1) * ChessMaterialSupply.SHARE_LIMIT));
    }
}
ChessMaterialSupply.SHARE_LIMIT = 0.4;
class ChessPlayerStats {
    constructor() {
        this.rerolls = 0;
        this.xpBought = 0;
        this.goldEarned = 0;
        this.starEvents = [];
        this.final = null;
        this.eliminatedRound = 0;
    }
}
class ChessPlayer {
    constructor(seat) {
        this.seat = seat;
        this.hp = ChessBalance.START_HP;
        this.gold = ChessBalance.START_GOLD;
        this.level = ChessBalance.START_LEVEL;
        this.xp = 0;
        this.streak = 0;
        this.rank = 0;
        this.roundStartHp = ChessBalance.START_HP;
        this.pieces = [];
        this.materials = [];
        this.gears = [];
        this.supply = new ChessMaterialSupply();
        this.shop = new ChessShop();
        this.stats = new ChessPlayerStats();
    }
    get id() { return this.seat.id; }
    get alive() { return this.rank === 0; }
    board() {
        return this.pieces.filter((p) => p.zone === "board");
    }
    bench() {
        return this.pieces.filter((p) => p.zone === "bench").sort((a, b) => a.spot - b.spot);
    }
    at(zone, spot) {
        return this.pieces.find((p) => p.zone === zone && p.spot === spot) ?? null;
    }
    find(key) {
        return this.pieces.find((p) => p.key === key) ?? null;
    }
    freeBench() {
        for (let i = 0; i < ChessBalance.BENCH_SLOTS; i++)
            if (!this.at("bench", i))
                return i;
        return -1;
    }
    freeBoardCells() {
        const used = new Set(this.board().map((p) => p.spot));
        const out = [];
        for (let i = 0; i < ChessHex.SIDE_CELLS; i++)
            if (!used.has(i))
                out.push(i);
        return out;
    }
    maxedUnits() {
        return new Set(this.pieces.filter((p) => p.star >= 3).map((p) => p.unit));
    }
    boardFull() {
        return this.board().length >= this.level;
    }
    xpToNext() {
        return ChessBalance.LEVEL_XP[this.level] ?? 0;
    }
    xpLeft() {
        return this.level >= ChessBalance.MAX_LEVEL ? 0 : Math.max(0, this.xpToNext() - this.xp);
    }
    levelCost() {
        return Math.ceil(this.xpLeft() * ChessBalance.XP_COST / ChessBalance.XP_BUY);
    }
    gainXp(amount) {
        if (this.level >= ChessBalance.MAX_LEVEL)
            return;
        this.xp += amount;
        while (this.level < ChessBalance.MAX_LEVEL && this.xp >= this.xpToNext()) {
            this.xp -= this.xpToNext();
            this.level++;
        }
        if (this.level >= ChessBalance.MAX_LEVEL)
            this.xp = 0;
    }
    traitTiers() {
        return ChessTraitBook.tiers(this.board().map((p) => p.unit));
    }
    army() {
        return this.board().sort((a, b) => a.spot - b.spot).map((p) => ({ unit: p.unit, star: p.star, items: [...p.items], cell: p.spot, key: p.key }));
    }
    snapshot() {
        const board = this.board();
        return {
            units: board.map((p) => ({ unit: p.unit, star: p.star, items: [...p.items] })),
            traits: [...ChessTraitBook.tiers(board.map((p) => p.unit))],
            level: this.level
        };
    }
}
class ChessPairing {
    constructor(rng) {
        this.rng = rng;
        this.block = [];
        this.roster = "";
        this.lastPair = "";
        this.soloTurn = 0;
    }
    next(alive) {
        const ids = [...alive].sort();
        if (ids.length === 2)
            return { pairs: [[ids[0], ids[1]]], ghosts: [] };
        if (ids.length === 3) {
            const solo = ids[this.soloTurn % 3];
            this.soloTurn++;
            const rest = ids.filter((id) => id !== solo);
            return { pairs: [[rest[0], rest[1]]], ghosts: [{ player: solo, copyOf: this.rng.pick(rest) }] };
        }
        if (ids.length !== 4)
            return { pairs: [], ghosts: [] };
        const roster = ids.join(",");
        if (roster !== this.roster || this.block.length === 0) {
            this.roster = roster;
            this.block = this.freshBlock(ids);
        }
        const matching = this.block.shift();
        this.lastPair = ChessPairing.keyOf(matching[matching.length - 1]);
        return { pairs: matching, ghosts: [] };
    }
    freshBlock(ids) {
        const [a, b, c, d] = ids;
        const all = [[[a, b], [c, d]], [[a, c], [b, d]], [[a, d], [b, c]]];
        for (let attempt = 0; attempt < 12; attempt++) {
            const order = this.rng.shuffle([...all]);
            if (!order[0].some((pair) => ChessPairing.keyOf(pair) === this.lastPair))
                return order;
        }
        return all;
    }
    static keyOf(pair) {
        return [...pair].sort().join("|");
    }
}
class ChessGame {
    constructor(seed, seats) {
        this.seed = seed;
        this.round = 0;
        this.phase = "prep";
        this.pool = new ChessPool();
        this.reports = [];
        this.gearStamp = 0;
        this.live = null;
        this.nextKey = 1;
        this.rng = new ChessRng(seed);
        this.pairing = new ChessPairing(new ChessRng(ChessRng.mix(seed, 77)));
        this.players = seats.map((seat) => new ChessPlayer(seat));
        const starters = this.rng.shuffle(ChessUnitBook.ofCost(1).map((u) => u.id)).slice(0, this.players.length);
        this.players.forEach((p, i) => {
            this.pool.take(starters[i]);
            p.pieces.push(new ChessPiece(this.nextKey++, starters[i], 1, "board", ChessFormation.openCell(p, ChessUnitBook.isFrontline(starters[i]))));
        });
        this.beginRound();
    }
    get over() { return this.phase === "done"; }
    alive() {
        return this.players.filter((p) => p.alive);
    }
    player(id) {
        const p = this.players.find((x) => x.id === id);
        if (!p)
            throw new Error("no player " + id);
        return p;
    }
    beginRound() {
        this.round++;
        this.phase = "prep";
        for (const p of this.alive()) {
            p.roundStartHp = p.hp;
            if (!p.shop.locked)
                p.shop.refill(this.pool, this.rng, p.level, p.maxedUnits());
            p.shop.locked = false;
        }
    }
    apply(id, req) {
        const p = this.player(id);
        if (this.phase === "done")
            return ChessGame.no("over");
        if (!p.alive)
            return ChessGame.no("out");
        const fighting = this.phase === "combat";
        switch (req.t) {
            case "buy": return this.buy(p, req.slot, fighting);
            case "sell": return this.sell(p, req.key, fighting);
            case "reroll": return this.reroll(p);
            case "xp": return this.buyXp(p);
            case "level": return this.levelUp(p);
            case "lock":
                p.shop.locked = req.on;
                return ChessGame.yes();
            case "move": return this.move(p, req.key, req.zone, req.spot, fighting);
            case "craft": return this.craft(p, req.a, req.b);
            case "equip": return fighting && req.at !== undefined ? this.equipMidFight(p, req.gear, req.key, req.at) : this.equip(p, req.gear, req.key);
        }
    }
    lockIn() {
        if (this.phase !== "prep")
            return;
        for (const p of this.alive()) {
            this.autoPlace(p);
        }
        this.phase = "combat";
    }
    resolve() {
        this.lockIn();
        const kind = ChessRoundPlan.kind(this.round);
        const fights = [];
        const outcomes = [];
        let index = 0;
        if (kind === "monster") {
            for (const p of this.alive()) {
                const fought = this.fight(new ChessSquadSide(p.army(), p.seat.name), new ChessMonsterSide(ChessRoundPlan.wave(this.round)), index++), result = fought.result;
                fights.push(this.log(kind, p.id, null, false, fought));
                const outcome = result.winner === 0 ? "win" : result.winner === 1 ? "loss" : "draw";
                outcomes.push({ player: p.id, opponent: null, ghost: false, outcome, damage: outcome === "win" ? 0 : result.survivors[1] });
            }
        }
        else {
            const plan = this.pairing.next(this.alive().map((p) => p.id));
            const stage = ChessRoundPlan.stageDamage(this.round);
            for (const [a, b] of plan.pairs) {
                const pa = this.player(a), pb = this.player(b);
                const fought = this.fight(new ChessSquadSide(pa.army(), pa.seat.name), new ChessSquadSide(pb.army(), pb.seat.name), index++), result = fought.result;
                fights.push(this.log(kind, a, b, false, fought));
                outcomes.push(ChessGame.duelOutcome(a, b, result, 0, stage, false));
                outcomes.push(ChessGame.duelOutcome(b, a, result, 1, stage, false));
            }
            for (const g of plan.ghosts) {
                const pa = this.player(g.player), pb = this.player(g.copyOf);
                const fought = this.fight(new ChessSquadSide(pa.army(), pa.seat.name), new ChessSquadSide(pb.army(), pb.seat.name), index++), result = fought.result;
                fights.push(this.log(kind, g.player, g.copyOf, true, fought));
                outcomes.push(ChessGame.duelOutcome(g.player, g.copyOf, result, 0, stage, true));
            }
        }
        this.live = this.report(kind, fights, outcomes);
        return this.live;
    }
    get fightReport() {
        return this.live;
    }
    report(kind, fights, outcomes) {
        const longest = fights.reduce((m, f) => Math.max(m, f.time), 0);
        const seconds = ChessRoundPlan.prepSeconds(this.round) + ChessBalance.TRANSITION_SECONDS + longest + ChessBalance.SETTLE_SECONDS;
        return { round: this.round, kind, fights, outcomes, eliminated: [], seconds };
    }
    refight(index) {
        const old = this.live;
        if (!old)
            return;
        const fight = old.fights[index], result = fight.recipe.combat(false).run();
        const fights = old.fights.map((f, i) => i === index ? this.log(f.kind, f.home, f.away, f.ghost, { result, recipe: f.recipe }) : f);
        const stage = ChessRoundPlan.stageDamage(this.round);
        const outcomes = old.outcomes.map((o) => {
            if (old.kind === "monster") {
                if (o.player !== fight.home)
                    return o;
                const outcome = result.winner === 0 ? "win" : result.winner === 1 ? "loss" : "draw";
                return { player: o.player, opponent: null, ghost: false, outcome, damage: outcome === "win" ? 0 : result.survivors[1] };
            }
            if (o.player === fight.home && o.opponent === fight.away && o.ghost === fight.ghost)
                return ChessGame.duelOutcome(fight.home, fight.away, result, 0, stage, fight.ghost);
            if (!fight.ghost && o.player === fight.away && o.opponent === fight.home && !o.ghost)
                return ChessGame.duelOutcome(fight.away, fight.home, result, 1, stage, false);
            return o;
        });
        this.live = this.report(old.kind, fights, outcomes);
        this.gearStamp++;
    }
    settle(given) {
        const report = this.live && this.live.round === given.round ? this.live : given;
        this.live = null;
        const fallen = [];
        for (const o of report.outcomes) {
            const p = this.player(o.player);
            p.hp -= o.damage;
            if (report.kind === "duel") {
                if (o.outcome === "win")
                    p.streak = p.streak > 0 ? p.streak + 1 : 1;
                else if (o.outcome === "loss")
                    p.streak = p.streak < 0 ? p.streak - 1 : -1;
            }
            let gold = ChessRoundPlan.income(this.round);
            if (report.kind === "duel" && o.outcome === "win") {
                gold += ChessBalance.WIN_BONUS;
                gold += ChessMercTrait.winGold(p.traitTiers().get("merc") ?? 0);
            }
            if (p.streak <= -ChessBalance.LOSS_STREAK_NEED)
                gold += ChessBalance.LOSS_STREAK_BONUS;
            p.gold += gold;
            p.stats.goldEarned += gold;
            p.gainXp(ChessBalance.XP_PER_ROUND);
            for (let i = 0; i < ChessRoundPlan.rewards(this.round); i++)
                p.materials.push(p.supply.draw(this.rng));
            if (p.hp <= 0)
                fallen.push(p);
        }
        this.eliminate(fallen);
        for (const p of this.alive())
            this.mergeAll(p, false);
        const done = { ...report, eliminated: fallen.map((p) => p.id) };
        this.reports.push(done);
        if (this.alive().length <= 1 || this.round >= ChessBalance.MAX_ROUNDS)
            this.finish();
        else
            this.beginRound();
        return done;
    }
    playRound() {
        return this.settle(this.resolve());
    }
    forfeit(id) {
        const p = this.players.find((x) => x.id === id);
        if (!p || !p.alive || this.over)
            return false;
        p.hp = 0;
        this.eliminate([p]);
        if (this.alive().length <= 1)
            this.finish();
        return true;
    }
    autoPlace(p) {
        while (!p.boardFull()) {
            const bench = p.bench();
            if (!bench.length)
                return;
            bench.sort((a, b) => b.star - a.star || b.cost - a.cost || b.items.length - a.items.length || a.spot - b.spot);
            const piece = bench[0];
            const cell = ChessFormation.openCell(p, ChessUnitBook.isFrontline(piece.unit));
            if (cell < 0)
                return;
            piece.zone = "board";
            piece.spot = cell;
        }
    }
    fight(home, away, index) {
        const recipe = new ChessFightRecipe(home, away, ChessRng.mix(this.seed, this.round, index));
        return { result: recipe.combat(false).run(), recipe };
    }
    log(kind, home, away, ghost, fought) {
        const result = fought.result;
        return { round: this.round, kind, home, away, ghost, winner: result.winner, time: result.time, survivors: result.survivors, result, recipe: fought.recipe };
    }
    static duelOutcome(me, foe, r, side, stage, ghost) {
        if (r.winner === -1)
            return { player: me, opponent: foe, ghost, outcome: "draw", damage: stage };
        if (r.winner === side)
            return { player: me, opponent: foe, ghost, outcome: "win", damage: 0 };
        return { player: me, opponent: foe, ghost, outcome: "loss", damage: stage + r.survivors[side === 0 ? 1 : 0] };
    }
    eliminate(fallen) {
        if (!fallen.length)
            return;
        fallen.sort((a, b) => b.roundStartHp - a.roundStartHp || b.hp - a.hp || this.players.indexOf(a) - this.players.indexOf(b));
        let rank = this.alive().length - fallen.length + 1;
        for (const p of fallen) {
            p.stats.final = p.snapshot();
            p.stats.eliminatedRound = this.round;
            p.rank = rank++;
            for (const piece of p.pieces)
                this.pool.give(piece.unit, piece.copies);
            p.pieces.length = 0;
            p.shop.release(this.pool);
        }
    }
    finish() {
        const left = this.alive().sort((a, b) => b.hp - a.hp);
        left.forEach((p, i) => {
            p.stats.final = p.snapshot();
            p.stats.eliminatedRound = this.round;
            p.rank = i + 1;
        });
        this.phase = "done";
    }
    buy(p, slot, fighting) {
        const id = p.shop.slots[slot];
        if (!id)
            return ChessGame.no("empty");
        const cost = ChessUnitBook.get(id).cost;
        if (p.gold < cost)
            return ChessGame.no("gold");
        const bench = p.freeBench();
        const boardCells = !fighting && !p.boardFull() ? p.freeBoardCells() : [];
        const merges = this.wouldMerge(p, id, fighting);
        if (bench < 0 && boardCells.length === 0 && !merges)
            return this.buyTrio(p, slot, fighting);
        p.gold -= cost;
        p.shop.slots[slot] = null;
        const piece = new ChessPiece(this.nextKey++, id, 1, "limbo", 0);
        p.pieces.push(piece);
        this.mergeAll(p, fighting);
        if (piece.zone === "limbo" && p.pieces.includes(piece)) {
            if (bench >= 0) {
                piece.spot = p.freeBench();
                piece.zone = "bench";
            }
            else {
                piece.spot = ChessFormation.openCell(p, ChessUnitBook.isFrontline(id));
                piece.zone = "board";
            }
        }
        return ChessGame.yes();
    }
    buyTrio(p, slot, fighting) {
        const id = p.shop.slots[slot];
        if (!id)
            return ChessGame.no("empty");
        const cost = ChessUnitBook.get(id).cost, owned = this.mergeable(p, id, fighting);
        const slots = p.shop.slots.map((x, i) => (x === id ? i : -1)).filter((i) => i >= 0).sort((a, b) => (a === slot ? -1 : b === slot ? 1 : a - b));
        const need = ChessGame.TRIO - owned;
        if (need !== ChessGame.TRIO_BUY || slots.length < need)
            return ChessGame.no("full");
        if (p.gold < cost * need)
            return ChessGame.no("gold");
        for (const i of slots.slice(0, need)) {
            p.gold -= cost;
            p.shop.slots[i] = null;
            p.pieces.push(new ChessPiece(this.nextKey++, id, 1, "limbo", 0));
        }
        this.mergeAll(p, fighting);
        return ChessGame.yes();
    }
    mergeable(p, id, fighting) {
        return p.pieces.filter((x) => x.unit === id && x.star === 1 && (!fighting || x.zone !== "board")).length;
    }
    wouldMerge(p, id, fighting) {
        return this.mergeable(p, id, fighting) >= ChessGame.TRIO - 1;
    }
    sell(p, key, fighting) {
        const piece = p.find(key);
        if (!piece)
            return ChessGame.no("missing");
        if (fighting && piece.zone === "board")
            return ChessGame.no("fighting");
        p.gold += piece.sellValue();
        this.pool.give(piece.unit, piece.copies);
        p.gears.push(...piece.items);
        p.pieces.splice(p.pieces.indexOf(piece), 1);
        return ChessGame.yes();
    }
    reroll(p) {
        if (p.gold < ChessBalance.REROLL_COST)
            return ChessGame.no("gold");
        p.gold -= ChessBalance.REROLL_COST;
        p.stats.rerolls++;
        p.shop.refill(this.pool, this.rng, p.level, p.maxedUnits());
        return ChessGame.yes();
    }
    buyXp(p) {
        if (p.level >= ChessBalance.MAX_LEVEL)
            return ChessGame.no("max");
        if (p.gold < ChessBalance.XP_COST)
            return ChessGame.no("gold");
        p.gold -= ChessBalance.XP_COST;
        p.stats.xpBought++;
        p.gainXp(ChessBalance.XP_BUY);
        return ChessGame.yes();
    }
    levelUp(p) {
        if (p.level >= ChessBalance.MAX_LEVEL)
            return ChessGame.no("max");
        const cost = p.levelCost();
        if (p.gold < cost)
            return ChessGame.no("gold");
        p.gold -= cost;
        p.stats.xpBought++;
        p.gainXp(p.xpLeft());
        return ChessGame.yes();
    }
    move(p, key, zone, spot, fighting) {
        const piece = p.find(key);
        if (!piece || piece.zone === "limbo")
            return ChessGame.no("missing");
        const limit = zone === "board" ? ChessHex.SIDE_CELLS : ChessBalance.BENCH_SLOTS;
        if (spot < 0 || spot >= limit)
            return ChessGame.no("spot");
        if (fighting && (zone === "board" || piece.zone === "board"))
            return ChessGame.no("fighting");
        const other = p.at(zone, spot);
        if (other === piece)
            return ChessGame.yes();
        if (!other && zone === "board" && piece.zone !== "board" && p.boardFull())
            return ChessGame.no("board-full");
        if (other) {
            other.zone = piece.zone;
            other.spot = piece.spot;
        }
        piece.zone = zone;
        piece.spot = spot;
        return ChessGame.yes();
    }
    craft(p, a, b) {
        if (a === b || !p.materials[a] || !p.materials[b])
            return ChessGame.no("materials");
        const gear = ChessItemBook.combine(p.materials[a], p.materials[b]);
        for (const i of [a, b].sort((x, y) => y - x))
            p.materials.splice(i, 1);
        p.gears.push(gear);
        return ChessGame.yes();
    }
    equip(p, gearIndex, key) {
        const gear = p.gears[gearIndex];
        const piece = p.find(key);
        if (!gear || !piece)
            return ChessGame.no("missing");
        if (piece.items.length >= ChessBalance.MAX_ITEMS)
            return ChessGame.no("items-full");
        piece.items.push(gear);
        p.gears.splice(gearIndex, 1);
        return ChessGame.yes();
    }
    equipMidFight(p, gearIndex, key, at) {
        const piece = p.find(key), live = this.live;
        if (!piece || piece.zone !== "board" || !live)
            return this.equip(p, gearIndex, key);
        const seat = ChessMidFight.seat(live, p.id);
        if (!seat)
            return this.equip(p, gearIndex, key);
        const moment = ChessMidFight.moment(at), recipe = live.fights[seat.index].recipe;
        const state = recipe.standingAt(seat.team, key, moment);
        if (state === "dead")
            return ChessGame.no("fallen");
        const reply = this.equip(p, gearIndex, key);
        if (!reply.ok || state !== "alive")
            return reply;
        recipe.gears.push({ team: seat.team, key, gear: piece.items[piece.items.length - 1], at: moment });
        this.refight(seat.index);
        return reply;
    }
    mergeAll(p, fighting) {
        for (let guard = 0; guard < 20; guard++) {
            const group = ChessMerge.findGroup(p, fighting);
            if (!group)
                return;
            ChessMerge.combine(p, group, this.rng);
            const result = group[0];
            if (result.star === 3 || result.star === 2)
                p.stats.starEvents.push({ player: p.id, unit: result.unit, star: result.star, round: this.round });
        }
    }
    static yes() { return { ok: true }; }
    static no(reason) { return { ok: false, reason }; }
}
ChessGame.TRIO = 3;
ChessGame.TRIO_BUY = 2;
class ChessMerge {
    static findGroup(p, fighting) {
        for (const star of [1, 2]) {
            for (const id of ChessUnitBook.IDS) {
                const group = p.pieces.filter((x) => x.unit === id && x.star === star && (!fighting || x.zone !== "board"));
                if (group.length >= 3)
                    return ChessMerge.order(group).slice(0, 3);
            }
        }
        return null;
    }
    static combine(p, group, rng) {
        const keeper = group[0];
        const others = group.slice(1);
        const spare = rng.shuffle(others.flatMap((x) => x.items));
        for (const x of others)
            x.items.length = 0;
        while (keeper.items.length < ChessBalance.MAX_ITEMS && spare.length)
            keeper.items.push(spare.shift());
        p.gears.push(...spare);
        keeper.star = (keeper.star + 1);
        if (keeper.zone === "limbo") {
            const bench = group.filter((x) => x.zone === "bench").sort((a, b) => a.spot - b.spot)[0];
            if (bench) {
                keeper.zone = "bench";
                keeper.spot = bench.spot;
            }
        }
        for (const x of others)
            p.pieces.splice(p.pieces.indexOf(x), 1);
    }
    static order(group) {
        const rank = (x) => (x.zone === "board" ? 0 : x.zone === "bench" ? 1 : 2);
        return [...group].sort((a, b) => rank(a) - rank(b) || (a.zone === "board" ? b.items.length - a.items.length : 0) || a.spot - b.spot || a.key - b.key);
    }
}
class ChessFormation {
    static openCell(p, front) {
        const used = new Set(p.board().map((x) => x.spot));
        const rows = front ? [3, 2, 1, 0] : [0, 1, 2, 3];
        for (const row of rows)
            for (const col of ChessFormation.FRONT_ORDER) {
                const cell = ChessHex.index(row, col);
                if (!used.has(cell))
                    return cell;
            }
        return -1;
    }
}
ChessFormation.FRONT_ORDER = [3, 2, 4, 1, 5, 0, 6];
