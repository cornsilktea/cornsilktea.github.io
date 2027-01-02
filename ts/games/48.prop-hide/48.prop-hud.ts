class PhDom {
  static el<T extends HTMLElement = HTMLElement>(id: string): T { return document.getElementById(id) as T; }
  static esc(text: string): string { return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as Record<string, string>)[c]); }
  static show(el: HTMLElement, on: boolean): void { if (el.hidden === on) el.hidden = !on; }
  static text(el: HTMLElement, text: string): void { if (el.textContent !== text) el.textContent = text; }
  static flag(el: HTMLElement, name: string, on: boolean): void { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); }
}

class PhKeyboard {
  private static readonly MOVE: Readonly<Record<string, readonly [number, number]>> = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
  };
  private readonly held = new Set<string>();
  onAct: () => void = () => undefined;

  constructor() {
    window.addEventListener("keydown", (e) => this.down(e));
    window.addEventListener("keyup", (e) => { this.held.delete(PhKeyboard.keyOf(e)); });
    window.addEventListener("blur", () => this.held.clear());
  }

  private static keyOf(e: KeyboardEvent): string { return PhKeyboard.MOVE[e.key] ? e.key : e.code; }

  private down(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null, key = PhKeyboard.keyOf(e);
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    if (PhKeyboard.MOVE[key]) { e.preventDefault(); this.held.add(key); return; }
    if (!e.repeat && e.code === "KeyK") this.onAct();
  }

  read(): PhPoint {
    let x = 0, z = 0;
    this.held.forEach((key) => { const move = PhKeyboard.MOVE[key]; if (move) { x += move[0]; z += move[1]; } });
    return { x: Math.sign(x), z: Math.sign(z) };
  }
}

class PhJoystick {
  static readonly DEAD = 9;
  private pointer: number | null = null;
  private dx = 0;
  private dy = 0;
  private ox = 0;
  private oy = 0;
  private readonly base = PhDom.el("joyBase");
  private readonly knob = PhDom.el("joyKnob");

  constructor(private readonly zone: HTMLElement) {
    zone.addEventListener("pointerdown", (e) => this.press(e));
    zone.addEventListener("pointermove", (e) => { if (e.pointerId === this.pointer) { this.dx = e.clientX - this.ox; this.dy = e.clientY - this.oy; this.paint(); } });
    zone.addEventListener("pointerup", (e) => { if (e.pointerId === this.pointer) this.reset(); });
    zone.addEventListener("pointercancel", (e) => { if (e.pointerId === this.pointer) this.reset(); });
  }

  private press(e: PointerEvent): void {
    if (this.pointer !== null || !this.base.offsetWidth) return;
    const box = this.base.getBoundingClientRect(), ox = box.left + box.width / 2, oy = box.top + box.height / 2;
    if (Math.hypot(e.clientX - ox, e.clientY - oy) > box.width * 1.4) return;
    this.pointer = e.pointerId;
    this.ox = ox;
    this.oy = oy;
    this.dx = e.clientX - ox;
    this.dy = e.clientY - oy;
    try { this.zone.setPointerCapture(e.pointerId); } catch (error) { this.pointer = e.pointerId; }
    e.preventDefault();
    this.paint();
  }

  reset(): void { this.pointer = null; this.dx = this.dy = 0; this.paint(); }

  private paint(): void {
    const r = this.base.offsetWidth / 2 || 60, d = Math.hypot(this.dx, this.dy), k = d > r ? r / d : 1;
    this.knob.style.transform = "translate(" + this.dx * k + "px," + this.dy * k + "px)";
    PhDom.flag(this.base, "on", this.pointer !== null);
  }

  read(): PhPoint { return this.pointer === null || Math.hypot(this.dx, this.dy) < PhJoystick.DEAD ? { x: 0, z: 0 } : { x: this.dx, z: this.dy }; }
}

class PhInput {
  readonly keyboard = new PhKeyboard();
  readonly joystick = new PhJoystick(PhDom.el("touchZone"));

  direction(): PhPoint { const stick = this.joystick.read(); return stick.x || stick.z ? stick : this.keyboard.read(); }
}

interface PhPadState { badge: string; ready: boolean; fill: number; hot: boolean }

class PhPadButton {
  private readonly name: HTMLElement;
  private readonly badge: HTMLElement;
  private readonly fill: HTMLElement;

  constructor(private readonly el: HTMLElement, onPress: () => void) {
    this.name = el.querySelector(".padName") as HTMLElement;
    this.badge = el.querySelector(".padBadge") as HTMLElement;
    this.fill = el.querySelector(".padFill") as HTMLElement;
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); onPress(); });
    el.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
  }

  role(role: PhRole): void { this.el.dataset.look = role; PhDom.text(this.name, PhWords.BUTTON[role]); }

  show(state: PhPadState): void {
    PhDom.text(this.badge, state.badge);
    PhDom.flag(this.el, "dim", !state.ready);
    PhDom.flag(this.el, "hot", state.hot);
    const scale = "scaleY(" + (1 - Math.max(0, Math.min(1, state.fill))).toFixed(2) + ")";
    if (this.fill.style.transform !== scale) this.fill.style.transform = scale;
  }
}

class PhCatchFeed {
  static readonly KEEP_MS = 5000;
  static readonly LIMIT = 4;
  private readonly root = PhDom.el("feed");

  add(hunter: string, prey: string): void {
    const line = document.createElement("div");
    line.className = "feedLine";
    line.innerHTML = "<b>" + PhDom.esc(hunter) + "</b><i class=\"icoHammer\"></i><b class=\"prey\">" + PhDom.esc(prey) + "</b>";
    this.root.appendChild(line);
    while (this.root.childElementCount > PhCatchFeed.LIMIT) (this.root.firstElementChild as HTMLElement).remove();
    window.setTimeout(() => line.remove(), PhCatchFeed.KEEP_MS);
  }

  clear(): void { this.root.textContent = ""; }
}

class PhFlashText {
  private timer = 0;
  constructor(private readonly el: HTMLElement) {}

  show(text: string, look: string, seconds: number): void {
    window.clearTimeout(this.timer);
    this.el.className = "flashText " + look;
    this.el.textContent = text;
    this.el.hidden = false;
    void this.el.offsetWidth;
    this.el.classList.add("pop");
    this.timer = window.setTimeout(() => this.hide(), seconds * 1000);
  }

  hide(): void { window.clearTimeout(this.timer); this.el.hidden = true; }
}

class PhSound {
  private context: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;

  constructor() {
    window.addEventListener("pointerdown", () => this.wake());
    window.addEventListener("keydown", () => this.wake());
  }

  toggle(): boolean { this.muted = !this.muted; return this.muted; }

  private wake(): void {
    if (this.context) { if (this.context.state === "suspended") void this.context.resume(); return; }
    if (!window.AudioContext) return;
    this.context = new AudioContext();
    this.noise = this.context.createBuffer(1, this.context.sampleRate * 0.5, this.context.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let k = 0; k < data.length; k++) data[k] = Math.random() * 2 - 1;
  }

  private ready(): AudioContext | null { return this.muted || !this.context || this.context.state !== "running" ? null : this.context; }

  private tone(from: number, to: number, seconds: number, type: OscillatorType, volume: number, delay: number = 0): void {
    const c = this.ready();
    if (!c) return;
    const t = c.currentTime + delay, osc = c.createOscillator(), gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + seconds);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + seconds);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  private hiss(seconds: number, cutoff: number, volume: number): void {
    const c = this.ready();
    if (!c || !this.noise) return;
    const t = c.currentTime, source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
    source.buffer = this.noise;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, t);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + seconds);
    source.connect(filter).connect(gain).connect(c.destination);
    source.start(t);
    source.stop(t + seconds + 0.02);
  }

  swing(): void { this.hiss(0.16, 2400, 0.12); }
  caught(): void { this.tone(170, 60, 0.18, "square", 0.16); this.hiss(0.25, 5200, 0.2); this.tone(520, 1180, 0.22, "triangle", 0.16, 0.14); }
  missed(): void { this.tone(260, 110, 0.22, "square", 0.1); this.hiss(0.12, 1600, 0.2); }
  morph(): void { this.tone(420, 900, 0.14, "sine", 0.14); this.hiss(0.12, 3600, 0.06); }
  door(): void { this.tone(120, 70, 0.5, "sawtooth", 0.1); this.hiss(0.5, 900, 0.14); }
  tick(): void { this.tone(900, 900, 0.05, "sine", 0.08); }
  end(won: boolean): void { (won ? [523, 659, 784, 1047] : [440, 392, 330, 262]).forEach((f, k) => this.tone(f, f, 0.24, "triangle", 0.16, k * 0.15)); }
}

class PhHud {
  readonly sound = new PhSound();
  readonly feed = new PhCatchFeed();
  readonly flash = new PhFlashText(PhDom.el("centerText"));
  readonly button: PhPadButton;
  private readonly clock = PhDom.el("hudClock");
  private readonly pips = PhDom.el("hudPips");
  private readonly door = PhDom.el("doorCount");
  private readonly doorNumber = PhDom.el("doorNumber");
  private readonly card = PhDom.el("roleCard");
  private readonly exposed = PhDom.el("exposed");
  private readonly result = PhDom.el("resultBox");

  constructor(onPress: () => void) {
    this.button = new PhPadButton(PhDom.el("btnAct"), onPress);
    this.pips.innerHTML = "<i></i>".repeat(PhBalance.HIDERS);
    PhDom.text(PhDom.el("hudLeftName"), PhWords.LEFT);
    PhDom.text(PhDom.el("doorName"), PhWords.DOOR);
    PhDom.text(this.exposed, PhWords.EXPOSED);
  }

  reset(playing: boolean): void {
    ["hudTop", "controls", "feed"].forEach((id) => PhDom.show(PhDom.el(id), playing));
    [this.door, this.card, this.exposed, this.result].forEach((el) => PhDom.show(el, false));
    this.feed.clear();
    this.flash.hide();
  }

  introduce(role: PhRole): void {
    this.card.dataset.role = role;
    PhDom.text(PhDom.el("roleName"), PhWords.ROLE[role]);
    PhDom.text(PhDom.el("roleDuty"), PhWords.DUTY[role]);
    PhDom.show(this.card, true);
    this.button.role(role);
  }

  update(time: number, left: number): void {
    const remain = Math.max(0, Math.ceil(PhBalance.MATCH_SECONDS - Math.max(0, time))), wait = Math.ceil(PhBalance.HIDE_SECONDS - time);
    PhDom.text(this.clock, Math.floor(remain / 60) + ":" + String(remain % 60).padStart(2, "0"));
    PhDom.flag(this.clock, "late", remain <= PhBalance.LAST_SECONDS);
    Array.from(this.pips.children).forEach((pip, k) => PhDom.flag(pip as HTMLElement, "on", k < left));
    PhDom.show(this.card, time < 0);
    PhDom.show(this.door, time >= 0 && wait > 0);
    PhDom.text(this.doorNumber, String(Math.max(1, wait)));
  }

  expose(on: boolean): void { PhDom.show(this.exposed, on); }
  showControls(on: boolean): void { PhDom.show(PhDom.el("controls"), on); }

  finish(winner: PhRole, found: number): void {
    const title = PhDom.el("resultTitle");
    PhDom.text(title, PhWords.WIN[winner]);
    title.dataset.role = winner;
    PhDom.text(PhDom.el("resultFound"), PhWords.FOUND[0] + found + PhWords.FOUND[1]);
    PhDom.show(this.result, true);
    PhDom.show(this.door, false);
  }
}
