interface HordeMissionSlot {
  index: number;
  mission: ZombieMission;
  done: boolean;
}

class HordeMissionBoard {
  static readonly FLOOR_ORDER: ReadonlyArray<number> = [1, 0, 1, 0, 1];
  static readonly COUNT = HordeMissionBoard.FLOOR_ORDER.length;

  static pick(seed: number, sites: readonly ZombieMissionSite[]): ZombieMissionPick[] {
    return ZombieMissionCatalog.pick(seed, sites, HordeMissionBoard.FLOOR_ORDER);
  }

  static decodeDone(raw: unknown, count: number): boolean[] {
    const marks = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
    const done: boolean[] = [];
    for (let i = 0; i < count; i++) done.push(!!marks[String(i)]);
    return done;
  }

  static slots(missions: readonly ZombieMission[], done: readonly boolean[]): HordeMissionSlot[] {
    return missions.map((mission, index) => ({ index, mission, done: !!done[index] }));
  }

  static open(missions: readonly ZombieMission[], done: readonly boolean[]): HordeMissionSlot[] {
    return HordeMissionBoard.slots(missions, done).filter((slot) => !slot.done);
  }

  static doneCount(missions: readonly ZombieMission[], done: readonly boolean[]): number {
    return HordeMissionBoard.slots(missions, done).filter((slot) => slot.done).length;
  }

  static complete(missions: readonly ZombieMission[], done: readonly boolean[]): boolean {
    return missions.length > 0 && HordeMissionBoard.doneCount(missions, done) >= missions.length;
  }

  static humansWin(survivors: number, missions: readonly ZombieMission[], done: readonly boolean[]): boolean {
    return survivors > 0 && (missions.length === 0 || HordeMissionBoard.complete(missions, done));
  }

  static clearText(doneCount: number, total: number): string {
    return "미션 " + doneCount + " / " + total + " 완료";
  }
}
