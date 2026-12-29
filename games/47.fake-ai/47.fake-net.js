"use strict";
class FaRoomRules {
    static events(raw, matchId) {
        const book = raw && typeof raw === "object" ? raw[FaLogPath.key(matchId)] : null, list = [];
        if (!book)
            return list;
        const source = book;
        for (let k = 0; source[k]; k++)
            list.push(source[k]);
        return list;
    }
    static seats(raw) {
        if (!raw || typeof raw !== "object")
            return [];
        const source = raw;
        return Array.from({ length: FaBalance.SEATS }, (_, k) => source[k]).filter((s) => !!s).map((s) => ({ id: String(s.id), nick: String(s.nick || ""), bot: !!s.bot, look: s.look ? CharacterLooks.clean(s.look) : null }));
    }
}
FaRoomRules.ROOT = "fakeai/rooms";
FaRoomRules.PLAYERS = 8;
FaRoomRules.SPECTATORS = 3;
FaRoomRules.SPECTATOR_SLOT = 8;
FaRoomRules.RULES = { root: FaRoomRules.ROOT, seatCount: FaRoomRules.PLAYERS, spectatorSlot: FaRoomRules.SPECTATOR_SLOT, spectatorLimit: FaRoomRules.SPECTATORS };
FaRoomRules.VALUES = ["match", "log", "cast", "assign"];
FaRoomRules.CLEAN = { match: null, log: null, cast: null, st: null, in: null };
FaRoomRules.DRIVEN_PREFIX = "d";
class FaLogPath {
    static key(matchId) { return "m" + matchId; }
}
class FaRoomLink {
    constructor(session, backend, match, mySeat) {
        this.session = session;
        this.backend = backend;
        this.match = match;
        this.mySeat = mySeat;
        this.pressCount = Date.now();
    }
    get host() { return this.session.isHost() && this.session.values.has("log"); }
    time() { return (this.backend.now() - this.match.startAt) / 1000; }
    sendEvent(index, event) { this.session.ref.child("log/" + FaLogPath.key(this.match.id) + "/" + index).set(event); }
    sendPress(press) { this.pressCount++; this.session.writePress({ m: this.match.id, n: this.pressCount, p: press }); }
    sendState(raw) { this.session.writeState(raw); }
    sendDriven(seat, raw) { this.session.ref.child("st/" + FaRoomRules.DRIVEN_PREFIX + seat).set(raw); }
}
class FaPracticeLink {
    constructor(mySeat, speed = 1) {
        this.mySeat = mySeat;
        this.speed = speed;
        this.host = true;
        this.startedAt = performance.now() + FaBalance.INTRO_SECONDS * 1000;
    }
    time() { return (performance.now() - this.startedAt) / 1000 * this.speed; }
    sendEvent() { return; }
    sendPress() { return; }
    sendState() { return; }
    sendDriven() { return; }
}
class FaObserver {
    constructor() {
        this.people = new Map();
        this.robots = FaObserver.empty();
        this.before = [];
        this.answered = new Set();
        this.next = 0;
    }
    static empty() { return { count: 0, reactSum: 0, reacts: 0, turns: 0, still: 0, watched: 0 }; }
    watch(match, time, poseOf) {
        if (time < 1 || time < this.next || match.winner)
            return;
        this.next = time + FaObserver.STEP;
        const command = FaCommandPlan.activeAt(match.commands, time);
        match.bodies.forEach((body) => {
            if (!match.visible(body.slot, time - 0.3) || time < body.brokenUntil + 0.5) {
                delete this.before[body.slot];
                return;
            }
            const seat = body.owner >= 0 ? match.seats[body.owner] : null, tally = seat ? this.tallyOf(seat.index) : this.robots, pose = poseOf(body.slot), old = this.before[body.slot];
            if (seat && (seat.driven || time < seat.aliveSince + 0.5)) {
                delete this.before[body.slot];
                return;
            }
            tally.watched += FaObserver.STEP;
            if (pose.motion === FaMotion.IDLE)
                tally.still += FaObserver.STEP;
            if (old && old.owner === body.owner && old.dir !== pose.dir && pose.motion === FaMotion.WALK)
                tally.turns++;
            if (command)
                this.react(body, command, pose, time, tally);
            this.before[body.slot] = { dir: pose.dir, motion: pose.motion, owner: body.owner };
        });
    }
    react(body, command, pose, time, tally) {
        const key = command.index + ":" + body.slot + ":" + body.owner;
        if (this.answered.has(key))
            return;
        const obeyed = FaMap.zoneAt(pose.x, pose.z) === "yellow";
        if (obeyed && time - command.at < FaObserver.ALREADY_THERE) {
            this.answered.add(key);
            return;
        }
        if (!obeyed && time - command.at < FaCommandPlan.WINDOW - 0.2)
            return;
        this.answered.add(key);
        tally.reactSum += Math.min(FaCommandPlan.WINDOW, time - command.at);
        tally.reacts++;
    }
    tallyOf(seat) {
        let tally = this.people.get(seat);
        if (!tally) {
            tally = FaObserver.empty();
            this.people.set(seat, tally);
        }
        return tally;
    }
    static numbers(tally) {
        if (!tally || tally.watched < 3)
            return { react: null, turns: null, still: null };
        return { react: tally.reacts ? tally.reactSum / tally.reacts : null, turns: tally.turns / tally.watched * 10, still: tally.still / tally.watched * 100 };
    }
    person(seat) { return FaObserver.numbers(this.people.get(seat) || null); }
    crowd() { return FaObserver.numbers(this.robots); }
}
FaObserver.STEP = 0.1;
FaObserver.ALREADY_THERE = 0.3;
