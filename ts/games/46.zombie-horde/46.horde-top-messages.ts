// 위쪽 가운데 안내 글씨를 하나씩 차례로 보여 준다. 먼저 나온 글씨의 시간이 끝난 뒤에 다음 글씨가 나오고, 시간이 없는 글씨(카운트다운 숫자)는 바로 바꾼다.
class HordeTopMessages {
  private queue: Array<{ text: string; small: string; ms: number; red: boolean }> = [];
  private busyUntil = 0;
  private timer = 0;

  constructor(private readonly render: (text: string, small: string, red: boolean) => void, private readonly now: () => number) {}

  post(text: string, small: string, ms: number, red: boolean): void {
    if (!text) { this.clear(); return; }
    if (!ms) { this.queue = []; window.clearTimeout(this.timer); this.busyUntil = 0; this.render(text, small, red); return; }
    if (this.now() < this.busyUntil) { this.queue.push({ text, small, ms, red }); return; }
    this.show({ text, small, ms, red });
  }

  clear(): void {
    this.queue = [];
    this.busyUntil = 0;
    window.clearTimeout(this.timer);
    this.render("", "", false);
  }

  private show(item: { text: string; small: string; ms: number; red: boolean }): void {
    this.render(item.text, item.small, item.red);
    this.busyUntil = this.now() + item.ms;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.next(), item.ms);
  }

  private next(): void {
    const item = this.queue.shift();
    if (item) { this.show(item); return; }
    this.busyUntil = 0;
    this.render("", "", false);
  }
}
