"use strict";
class ContestPatch {
    constructor(number, startedAt) {
        this.number = number;
        this.startedAt = startedAt;
    }
    static of(tournament) {
        return ContestPatch.LIST.filter((patch) => patch.startedAt <= tournament.meta.createdAt).pop() || ContestPatch.LIST[0];
    }
    get label() {
        return "v" + this.number;
    }
    roles() {
        return TeamBattleRoleBook.ordered().filter((role) => (role.since || 0) <= this.number);
    }
}
ContestPatch.LIST = [
    new ContestPatch(7, Date.UTC(2026, 10, 26, 7, 15)),
    new ContestPatch(8, Date.UTC(2026, 11, 30, 4, 46))
];
