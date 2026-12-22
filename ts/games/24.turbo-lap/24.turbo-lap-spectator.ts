interface TurboWatchedRacer {
  id: string;
  metres: number;
  finished: boolean;
}

interface TurboDuel {
  key: string;
  front: string;
  back: string;
  gap: number;
  forLead: boolean;
}

class TurboSpectatorDirector {
  static readonly OPENING_SEC = 3;
  static readonly CLOSE_M = 25;
  static readonly STAY_CLOSE_M = 40;
  static readonly FINAL_STRETCH_M = 150;
  static readonly FINAL_CLOSE_M = 60;
  static readonly HOLD_MS = 8000;
  static readonly SUSTAIN_MS = 2000;
  static readonly LEAD_HOLD_MS = 4000;
  static readonly LEAD_SUSTAIN_MS = 1000;
  static readonly SWAP_SUSTAIN_MS = 3000;
  static readonly SWAP_GAP_M = 6;
  static readonly AFTER_FINISH_MS = 2000;
  private pinnedId: string | null = null;
  private followedId: string | null = null;
  private duelKey = "";
  private switchedAt = -Infinity;
  private candidateKey = "";
  private candidateSince = 0;
  private overtakenSince: number | null = null;
  private finishedSince: number | null = null;

  get automatic(): boolean { return this.pinnedId === null; }

  reset(): void {
    this.pinnedId = null; this.followedId = null; this.duelKey = ""; this.switchedAt = -Infinity;
    this.forgetPending();
  }

  pin(id: string): void { this.pinnedId = id; }

  resumeAutomatic(): void { this.reset(); }

  update(ranking: TurboWatchedRacer[], openingId: string | null, trackMetres: number, raceSec: number, nowMs: number): string | null {
    if (this.pinnedId !== null) {
      if (ranking.some(racer => racer.id === this.pinnedId)) { this.followedId = this.pinnedId; return this.pinnedId; }
      this.resumeAutomatic();
    }
    if (!ranking.length) return null;
    if (raceSec < TurboSpectatorDirector.OPENING_SEC && ranking.some(racer => racer.id === openingId)) { this.followedId = openingId; return openingId; }
    const duels = this.duelsOf(ranking), wanted = this.chooseDuel(duels, ranking, trackMetres);
    if (!wanted) return this.followedId = this.followedId && ranking.some(racer => racer.id === this.followedId) ? this.followedId : ranking[0].id;
    if (this.mustLeave(ranking, nowMs)) this.moveTo(wanted, nowMs, false);
    else if (wanted.key === this.duelKey) { this.candidateKey = ""; this.followOvertaken(wanted, nowMs); }
    else this.considerMove(wanted, nowMs);
    return this.followedId;
  }

  private duelsOf(ranking: TurboWatchedRacer[]): TurboDuel[] {
    const racing = ranking.map((racer, place) => ({ racer, place })).filter(entry => !entry.racer.finished);
    if (racing.length === 1) { const only = racing[0].racer.id; return [{ key: only, front: only, back: only, gap: Infinity, forLead: false }]; }
    return racing.slice(1).map((entry, index) => {
      const front = racing[index], ids = [front.racer.id, entry.racer.id];
      return { key: ids.slice().sort().join("|"), front: ids[0], back: ids[1], gap: Math.max(0, front.racer.metres - entry.racer.metres), forLead: front.place === 0 };
    });
  }

  private chooseDuel(duels: TurboDuel[], ranking: TurboWatchedRacer[], trackMetres: number): TurboDuel | null {
    if (!duels.length) return null;
    const lead = duels.find(duel => duel.forLead), current = duels.find(duel => duel.key === this.duelKey);
    const finalStretch = trackMetres - ranking[0].metres < TurboSpectatorDirector.FINAL_STRETCH_M;
    if (lead && lead.gap <= Math.max(this.closeLimit(lead), finalStretch ? TurboSpectatorDirector.FINAL_CLOSE_M : 0)) return lead;
    if (current && current.gap <= this.closeLimit(current)) return current;
    const nearest = duels.reduce((best, duel) => duel.gap < best.gap ? duel : best);
    return nearest.gap <= TurboSpectatorDirector.CLOSE_M || !current ? nearest : current;
  }

  private closeLimit(duel: TurboDuel): number { return duel.key === this.duelKey ? TurboSpectatorDirector.STAY_CLOSE_M : TurboSpectatorDirector.CLOSE_M; }

  private mustLeave(ranking: TurboWatchedRacer[], nowMs: number): boolean {
    const followed = ranking.find(racer => racer.id === this.followedId);
    if (!followed) return true;
    if (!followed.finished) { this.finishedSince = null; return false; }
    if (this.finishedSince === null) this.finishedSince = nowMs;
    return nowMs - this.finishedSince >= TurboSpectatorDirector.AFTER_FINISH_MS;
  }

  private considerMove(wanted: TurboDuel, nowMs: number): void {
    if (this.finishedSince !== null) return;
    if (this.candidateKey !== wanted.key) { this.candidateKey = wanted.key; this.candidateSince = nowMs; }
    const hold = wanted.forLead ? TurboSpectatorDirector.LEAD_HOLD_MS : TurboSpectatorDirector.HOLD_MS;
    const sustain = wanted.forLead ? TurboSpectatorDirector.LEAD_SUSTAIN_MS : TurboSpectatorDirector.SUSTAIN_MS;
    if (nowMs - this.switchedAt >= hold && nowMs - this.candidateSince >= sustain) this.moveTo(wanted, nowMs, true);
  }

  private moveTo(duel: TurboDuel, nowMs: number, mayStay: boolean): void {
    this.duelKey = duel.key;
    this.forgetPending();
    if (mayStay && (this.followedId === duel.front || this.followedId === duel.back)) return;
    this.followedId = duel.back;
    this.switchedAt = nowMs;
  }

  private followOvertaken(duel: TurboDuel, nowMs: number): void {
    if (this.followedId === duel.back || duel.gap < TurboSpectatorDirector.SWAP_GAP_M) { this.overtakenSince = null; return; }
    if (this.overtakenSince === null) this.overtakenSince = nowMs;
    if (nowMs - this.overtakenSince >= TurboSpectatorDirector.SWAP_SUSTAIN_MS && nowMs - this.switchedAt >= TurboSpectatorDirector.HOLD_MS) this.moveTo(duel, nowMs, false);
  }

  private forgetPending(): void { this.candidateKey = ""; this.overtakenSince = null; this.finishedSince = null; }
}
