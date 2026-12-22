"use strict";
class HordeMissionBoard {
    static pick(seed, sites) {
        return ZombieMissionCatalog.pick(seed, sites, HordeMissionBoard.FLOOR_ORDER);
    }
    static decodeDone(raw, count) {
        const marks = raw && typeof raw === "object" ? raw : {};
        const done = [];
        for (let i = 0; i < count; i++)
            done.push(!!marks[String(i)]);
        return done;
    }
    static slots(missions, done) {
        return missions.map((mission, index) => ({ index, mission, done: !!done[index] }));
    }
    static open(missions, done) {
        return HordeMissionBoard.slots(missions, done).filter((slot) => !slot.done);
    }
    static doneCount(missions, done) {
        return HordeMissionBoard.slots(missions, done).filter((slot) => slot.done).length;
    }
    static complete(missions, done) {
        return missions.length > 0 && HordeMissionBoard.doneCount(missions, done) >= missions.length;
    }
    static humansWin(survivors, missions, done) {
        return survivors > 0 && (missions.length === 0 || HordeMissionBoard.complete(missions, done));
    }
    static clearText(doneCount, total) {
        return "미션 " + doneCount + " / " + total + " 완료";
    }
}
HordeMissionBoard.FLOOR_ORDER = [1, 0, 1, 0, 1];
HordeMissionBoard.COUNT = HordeMissionBoard.FLOOR_ORDER.length;
