"use strict";
class ContestStreakCounter {
    static of(file, players) {
        const marks = ReplayTimeline.marks(file);
        const seats = ContestStreakCounter.seatsOf(file);
        const seatIds = players.map((line) => ContestStreakCounter.seatOf(seats, line));
        const kills = players.reduce((sum, line) => sum + line.kills, 0);
        if ((!marks.length && kills > 0) || players.some((line, index) => line.kills > 0 && !seatIds[index]))
            return null;
        const running = new Map();
        const best = new Map();
        for (const mark of marks) {
            running.set(mark.victim, 0);
            const killer = seats.get(mark.killer), victim = seats.get(mark.victim);
            if (!killer || !victim || killer.team === victim.team)
                continue;
            const streak = (running.get(mark.killer) || 0) + 1;
            running.set(mark.killer, streak);
            best.set(mark.killer, Math.max(streak, best.get(mark.killer) || 0));
        }
        return seatIds.map((id) => best.get(id) || 0);
    }
    static seatsOf(file) {
        const seats = new Map();
        const first = (file.init.players) || {};
        Object.keys(first).forEach((id) => seats.set(id, first[id]));
        for (const [, path, value] of file.ev) {
            const parts = path.split("/");
            if (parts[0] === "players" && parts.length === 2 && value && typeof value === "object")
                seats.set(parts[1], value);
        }
        return seats;
    }
    static seatOf(seats, line) {
        const mates = Array.from(seats.keys()).filter((id) => seats.get(id).team === ReplayUploaderChoice.TEAMS[line.team]);
        const sameAccount = mates.find((id) => !!line.uid && (seats.get(id).acct || {}).u === line.uid);
        return sameAccount || mates.find((id) => String(seats.get(id).nickname || "").trim() === line.name.trim()) || "";
    }
}
class ContestStreakLoader extends ContestReplayReader {
    constructor(replays, changed) {
        super("contest_streaks_v1", "streaks", "녹화 읽고 계산하기", replays, changed);
    }
    streaksOf(matchId) {
        return this.savedOf(matchId);
    }
    measure(file, match) {
        return ContestStreakCounter.of(file, match.players);
    }
}
