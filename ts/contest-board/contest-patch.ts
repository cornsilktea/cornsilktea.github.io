class ContestPatch {
  static readonly LIST: ReadonlyArray<ContestPatch> = [
    new ContestPatch(7, Date.UTC(2026, 10, 26, 7, 15)),
    new ContestPatch(8, Date.UTC(2026, 11, 30, 4, 46))
  ];

  private constructor(readonly number: number, readonly startedAt: number) {}

  static of(tournament: ContestTournament): ContestPatch {
    return ContestPatch.LIST.filter((patch) => patch.startedAt <= tournament.meta.createdAt).pop() || ContestPatch.LIST[0];
  }

  get label(): string {
    return "v" + this.number;
  }

  roles(): TeamBattleRole[] {
    return TeamBattleRoleBook.ordered().filter((role) => (role.since || 0) <= this.number);
  }
}
