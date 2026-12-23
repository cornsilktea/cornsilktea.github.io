export class LanClock {
  private offset = 0;

  now(): number {
    return Date.now() + this.offset;
  }

  ahead(): number {
    return this.offset;
  }

  align(serverStamp: number, sentAt: number, receivedAt: number): void {
    if (serverStamp > 0) this.offset = Math.round(serverStamp - (sentAt + receivedAt) / 2);
  }
}
