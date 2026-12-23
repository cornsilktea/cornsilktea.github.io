"use strict";
class TurboRoomRules {
    static modeOf(value) { return value === "team" ? "team" : "solo"; }
    static teamOf(seat) { return seat % 2 ? "right" : "left"; }
    static colorOf(team) { return team === "right" ? "red" : "blue"; }
    static needed(mode) { return mode === "team" ? TurboRoomRules.SEATS : TurboRoomRules.MIN_SOLO; }
}
TurboRoomRules.SEATS = 4;
TurboRoomRules.SPECTATORS = 1;
TurboRoomRules.MIN_SOLO = 2;
TurboRoomRules.POINTS = [10, 8, 6, 3];
TurboRoomRules.AFTER_FIRST_MS = 10000;
TurboRoomRules.NO_FINISH_MS = 300000;
TurboRoomRules.LAST_LEG = 0.125;
TurboRoomRules.TEAM_NAME = { left: "파랑 팀", right: "빨강 팀", spec: "관전" };
class TurboSeats {
    constructor(players) {
        this.players = players;
        this.taken = Array(TurboRoomRules.SEATS).fill(null);
        this.overflow = [];
        const ids = Object.keys(players).filter(id => players[id]).sort((a, b) => (players[a].joinedAt || 0) - (players[b].joinedAt || 0) || (a < b ? -1 : 1));
        this.watchers = ids.filter(id => players[id].team === "spec");
        const waiting = ids.filter(id => players[id].team !== "spec" && !this.claim(id, players[id].seat));
        waiting.forEach(id => {
            const seat = this.freeSeat(players[id].team);
            if (seat === null)
                this.overflow.push(id);
            else
                this.taken[seat] = id;
        });
    }
    racers() { return this.taken.filter((id) => id !== null); }
    at(seat) { return this.taken[seat] || null; }
    seatOf(id) { return this.taken.indexOf(id); }
    isRacing(id) { return this.seatOf(id) >= 0; }
    hasWatcherRoom() { return this.watchers.length < TurboRoomRules.SPECTATORS; }
    freeSeat(prefer) {
        const free = this.taken.map((id, seat) => id === null ? seat : -1).filter(seat => seat >= 0);
        const liked = free.find(seat => TurboRoomRules.teamOf(seat) === prefer);
        return liked !== undefined ? liked : free.length ? free[0] : null;
    }
    canStart(mode) {
        const racers = this.racers();
        return racers.length >= TurboRoomRules.needed(mode) && racers.some(id => !this.players[id].bot);
    }
    claim(id, seat) {
        if (typeof seat !== "number" || !(seat >= 0 && seat < TurboRoomRules.SEATS) || seat % 1 || this.taken[seat] !== null)
            return false;
        this.taken[seat] = id;
        return true;
    }
}
class TurboReferee {
    static compare(a, b) {
        if (!a.quit !== !b.quit)
            return a.quit ? 1 : -1;
        if (a.fin && b.fin)
            return a.fin - b.fin || (a.lastLegAt || 0) - (b.lastLegAt || 0) || b.seat - a.seat;
        if (a.fin || b.fin)
            return a.fin ? -1 : 1;
        return b.prog - a.prog || b.seat - a.seat;
    }
    static rank(lines) {
        const ordered = lines.slice().sort(TurboReferee.compare), someoneFinished = ordered.some(line => line.fin > 0 && !line.quit);
        return ordered.map((line, i) => Object.assign({}, line, { place: i + 1, points: !line.quit && (line.fin || !someoneFinished) ? TurboRoomRules.POINTS[i] || 0 : 0 }));
    }
    static judge(mode, ranked, walkoverTeam, walkoverId) {
        const score = TurboReferee.score(ranked), first = ranked.find(line => !line.quit) || null;
        if (mode === "team") {
            const winnerTeam = walkoverTeam || (score.left === score.right ? null : score.left > score.right ? "left" : "right");
            return { winnerTeam, winnerId: null, walkover: !!walkoverTeam, score };
        }
        const winner = (walkoverId && ranked.find(line => line.id === walkoverId)) || first;
        return { winnerTeam: null, winnerId: winner ? winner.id : null, walkover: !!walkoverId, score };
    }
    static score(ranked) {
        const sum = (team) => ranked.reduce((total, line) => total + (line.team === team ? line.points || 0 : 0), 0);
        return { left: sum("left"), right: sum("right") };
    }
    static won(verdict, line) {
        return verdict.winnerTeam ? verdict.winnerTeam === line.team && !line.quit : verdict.winnerId === line.id;
    }
}
class TurboRaceRoster {
    constructor() {
        this.lines = new Map();
    }
    reset() { this.lines.clear(); }
    note(present, raceLaps, raceMs) {
        present.forEach(line => {
            const before = this.lines.get(line.id), prog = Math.max(0, +line.prog.toFixed(4));
            const lastLegAt = before && before.lastLegAt || (prog >= raceLaps - TurboRoomRules.LAST_LEG ? Math.round(raceMs) : 0);
            this.lines.set(line.id, Object.assign({}, line, { prog: Math.max(prog, line.fin ? raceLaps : 0), lastLegAt }));
        });
    }
    lineOf(id) { return this.lines.get(id) || null; }
    report(presentIds) {
        const present = new Set(presentIds), replaced = new Set([...this.lines.values()].map(line => line.standInFor).filter(Boolean));
        return [...this.lines.values()].filter(line => present.has(line.id) || line.fin || !replaced.has(line.id))
            .map(line => present.has(line.id) || line.fin ? line : Object.assign({}, line, { quit: 1 }));
    }
}
class TurboLeaveWatch {
    constructor() {
        this.started = [];
        this.byes = new Set();
        this.missingSince = new Map();
    }
    start(racers) { this.started = racers; this.missingSince.clear(); }
    hearByes(byes) { this.byes = new Set(Object.keys(byes || {})); }
    look(presentIds, now) {
        const present = new Set(presentIds), gone = [];
        let waiting = false;
        this.started.filter(racer => !racer.bot).forEach(({ id }) => {
            if (present.has(id)) {
                this.missingSince.delete(id);
                return;
            }
            if (!this.missingSince.has(id))
                this.missingSince.set(id, now);
            if (this.byes.has(id) || now - this.missingSince.get(id) >= TurboLeaveWatch.GRACE_MS)
                gone.push(id);
            else
                waiting = true;
        });
        return { gone, waiting };
    }
    teamWalkover(gone) {
        const humans = (team) => this.started.filter(racer => racer.team === team && !racer.bot).map(racer => racer.id), emptied = (team) => humans(team).length > 0 && humans(team).every(id => gone.indexOf(id) >= 0);
        if (!humans("left").length || !humans("right").length || emptied("left") === emptied("right"))
            return null;
        return emptied("left") ? "right" : "left";
    }
    soloWalkover(gone, presentIds) { return gone.length && this.started.length >= TurboRoomRules.MIN_SOLO && presentIds.length === 1 ? presentIds[0] : null; }
}
TurboLeaveWatch.GRACE_MS = 8000;
class TurboJudgeTurn {
    constructor() {
        this.overSince = null;
        this.lookedAt = null;
        this.wokeAt = -Infinity;
    }
    reset() { this.overSince = null; this.lookedAt = null; this.wokeAt = -Infinity; }
    look(now) {
        if (this.lookedAt !== null && now - this.lookedAt > TurboJudgeTurn.FROZEN_MS)
            this.wokeAt = now;
        this.lookedAt = now;
    }
    isMine(raceOver, order, now) {
        if (!raceOver) {
            this.overSince = null;
            return false;
        }
        if (this.overSince === null)
            this.overSince = now;
        if (order < 0 || now - this.wokeAt < TurboJudgeTurn.FROZEN_MS)
            return false;
        return now - this.overSince >= TurboJudgeTurn.waitOf(order);
    }
    static waitOf(order) {
        return order === 0 ? 0 : TurboJudgeTurn.HOST_SILENT_MS + (order - 1) * TurboJudgeTurn.NEXT_IN_LINE_MS;
    }
}
TurboJudgeTurn.HOST_SILENT_MS = 3000;
TurboJudgeTurn.NEXT_IN_LINE_MS = 1500;
TurboJudgeTurn.FROZEN_MS = 1500;
