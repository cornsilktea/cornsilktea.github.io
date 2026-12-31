class FaDom {
  static el<T extends HTMLElement = HTMLElement>(id: string): T { return document.getElementById(id) as T; }
  static esc(text: string): string { return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as Record<string, string>)[c]); }
  static show(el: HTMLElement, on: boolean): void { if (el.hidden === on) el.hidden = !on; }
  static text(el: HTMLElement, text: string): void { if (el.textContent !== text) el.textContent = text; }
  static html(el: HTMLElement, html: string): void { if (el.innerHTML !== html) el.innerHTML = html; }
  static flag(el: HTMLElement, name: string, on: boolean): void { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); }
}

class FaKeyboard {
  private static readonly MOVE: Readonly<Record<string, [number, number]>> = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
  };
  private readonly held = new Set<string>();
  onAct: () => void = () => undefined;
  onSide: (step: number) => void = () => undefined;

  constructor() {
    window.addEventListener("keydown", (e) => this.down(e));
    window.addEventListener("keyup", (e) => { this.held.delete(this.keyOf(e)); });
    window.addEventListener("blur", () => this.held.clear());
  }

  private keyOf(e: KeyboardEvent): string { return FaKeyboard.MOVE[e.key] ? e.key : e.code; }

  private down(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    const key = this.keyOf(e);
    if (FaKeyboard.MOVE[key]) {
      e.preventDefault();
      if (!this.held.has(key)) { this.held.add(key); if (FaKeyboard.MOVE[key][0]) this.onSide(FaKeyboard.MOVE[key][0]); }
      return;
    }
    if (e.repeat) return;
    if (e.code === "KeyK") this.onAct();
  }

  read(): { x: number; z: number } {
    let x = 0, z = 0;
    this.held.forEach((key) => { const move = FaKeyboard.MOVE[key]; if (move) { x += move[0]; z += move[1]; } });
    return { x: Math.sign(x), z: Math.sign(z) };
  }
}

class FaJoystick {
  static readonly DEAD = 9;
  private pointer: number | null = null;
  private dx = 0;
  private dy = 0;
  private ox = 0;
  private oy = 0;
  private readonly base = FaDom.el("joyBase");
  private readonly knob = FaDom.el("joyKnob");

  constructor(private readonly zone: HTMLElement) {
    zone.addEventListener("pointerdown", (e) => this.press(e));
    zone.addEventListener("pointermove", (e) => { if (e.pointerId === this.pointer) { this.dx = e.clientX - this.ox; this.dy = e.clientY - this.oy; this.paint(); } });
    zone.addEventListener("pointerup", (e) => { if (e.pointerId === this.pointer) this.reset(); });
    zone.addEventListener("pointercancel", (e) => { if (e.pointerId === this.pointer) this.reset(); });
  }

  private press(e: PointerEvent): void {
    if (this.pointer !== null || !this.base.offsetWidth || e.clientX > window.innerWidth * 0.5) return;
    const box = this.base.getBoundingClientRect();
    this.pointer = e.pointerId;
    this.ox = box.left + box.width / 2;
    this.oy = box.top + box.height / 2;
    if (Math.hypot(e.clientX - this.ox, e.clientY - this.oy) > box.width * 1.4) { this.pointer = null; return; }
    this.dx = e.clientX - this.ox;
    this.dy = e.clientY - this.oy;
    try { this.zone.setPointerCapture(e.pointerId); } catch (error) { this.pointer = e.pointerId; }
    e.preventDefault();
    this.paint();
  }

  reset(): void { this.pointer = null; this.dx = this.dy = 0; this.paint(); }

  private paint(): void {
    const r = this.base.offsetWidth / 2 || 60, d = Math.hypot(this.dx, this.dy), k = d > r ? r / d : 1;
    this.knob.style.transform = "translate(" + this.dx * k + "px," + this.dy * k + "px)";
    FaDom.flag(this.base, "on", this.pointer !== null);
  }

  read(): { x: number; z: number } { return this.pointer === null || Math.hypot(this.dx, this.dy) < FaJoystick.DEAD ? { x: 0, z: 0 } : { x: this.dx, z: this.dy }; }
}

class FaInput {
  readonly keyboard = new FaKeyboard();
  readonly joystick = new FaJoystick(FaDom.el("touchZone"));

  direction(): number {
    const stick = this.joystick.read(), keys = this.keyboard.read(), x = stick.x || stick.z ? stick.x : keys.x, z = stick.x || stick.z ? stick.z : keys.z;
    return x || z ? FaDir.nearest(x, z) : -1;
  }
}

class FaPadButton {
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

  show(state: { name: string; badge: string; ready: boolean; fill: number; hot: boolean; look: string }): void {
    FaDom.text(this.name, state.name);
    FaDom.text(this.badge, state.badge);
    FaDom.flag(this.el, "dim", !state.ready);
    FaDom.flag(this.el, "hot", state.hot);
    if (this.el.dataset.look !== state.look) this.el.dataset.look = state.look;
    const scale = "scaleY(" + (1 - Math.max(0, Math.min(1, state.fill))).toFixed(2) + ")";
    if (this.fill.style.transform !== scale) this.fill.style.transform = scale;
  }
}

class FaMiniPanel {
  static readonly FAIL_SECONDS = 0.55;
  private game: FrMiniGame | null = null;
  private kind = 0;
  private failedFor = 0;
  private readonly root = FaDom.el("mini");
  private readonly title = FaDom.el("miniTitle");
  private readonly views = [FaDom.el("miniMash"), FaDom.el("miniCenter"), FaDom.el("miniRing")];
  private readonly mash = FaDom.el("miniMashFill");
  private readonly bolt = FaDom.el("miniBolt");
  private readonly needle = FaDom.el("miniNeedle");
  private readonly green = FaDom.el("miniGreen");
  private readonly ring = FaDom.el("miniRingMove");
  private readonly target = FaDom.el("miniRingGoal");

  get open(): boolean { return !!this.game; }

  start(): void {
    this.kind = Math.floor(Math.random() * 3);
    this.game = FaMiniPanel.build(this.kind);
    this.failedFor = 0;
    FaDom.text(this.title, FaWords.MINI[this.kind]);
    this.views.forEach((view, k) => FaDom.show(view, k === this.kind));
    if (this.game instanceof FrCenterStop) { this.green.style.left = (50 - this.game.greenFraction * 50) + "%"; this.green.style.width = this.game.greenFraction * 100 + "%"; }
    if (this.game instanceof FrShrinkRing) this.target.style.transform = "scale(" + this.game.targetRadius + ")";
    FaDom.flag(this.root, "fail", false);
    FaDom.show(this.root, true);
    this.paint();
  }

  private static build(kind: number): FrMiniGame { return kind === 0 ? new FrMashGauge(10) : kind === 1 ? new FrCenterStop(0.3, 1) : new FrShrinkRing(0.14); }

  close(): void { this.game = null; FaDom.show(this.root, false); }

  press(): void { if (this.game && this.failedFor <= 0) { this.game.press(); this.bolt.classList.remove("hit"); void this.bolt.offsetWidth; this.bolt.classList.add("hit"); } }

  tick(dt: number): "none" | "done" | "missed" {
    if (!this.game) return "none";
    if (this.failedFor > 0) {
      this.failedFor -= dt;
      if (this.failedFor <= 0) this.start();
      return "none";
    }
    this.game.tick(dt);
    this.paint();
    if (this.game.state === "success") { this.close(); return "done"; }
    if (this.game.state === "fail") { this.failedFor = FaMiniPanel.FAIL_SECONDS; FaDom.flag(this.root, "fail", true); return "missed"; }
    return "none";
  }

  private paint(): void {
    const game = this.game;
    if (game instanceof FrMashGauge) { this.mash.style.transform = "scaleX(" + game.progress().toFixed(3) + ")"; this.bolt.style.rotate = Math.round(game.progress() * 540) + "deg"; }
    else if (game instanceof FrCenterStop) this.needle.style.transform = "translateX(" + (game.needle() * 100).toFixed(1) + "cqw)";
    else if (game instanceof FrShrinkRing) this.ring.style.transform = "scale(" + Math.max(0.05, game.radius()).toFixed(3) + ")";
  }
}

class FaGaugeBar {
  private readonly cells: HTMLElement[] = [];
  private readonly number = FaDom.el("gaugeNumber");
  private readonly layer = FaDom.el("gaugeFx");
  private shown = 0;

  constructor() {
    const box = FaDom.el("gaugeCells");
    box.style.gridTemplateColumns = "repeat(" + FaBalance.GAUGE + ", 1fr)";
    for (let k = 0; k < FaBalance.GAUGE; k++) { const cell = document.createElement("i"); box.appendChild(cell); this.cells.push(cell); }
  }

  reset(): void { this.shown = 0; this.paint(); this.layer.textContent = ""; }

  set(value: number): void {
    if (value === this.shown) return;
    const change = value - this.shown;
    this.shown = value;
    this.paint();
    const tag = document.createElement("b");
    tag.textContent = (change > 0 ? "+" : "") + change;
    tag.className = change > 0 ? "up" : "down";
    tag.style.left = Math.min(96, Math.max(4, value / FaBalance.GAUGE * 100)) + "%";
    tag.addEventListener("animationend", () => tag.remove());
    this.layer.replaceChildren(tag);
  }

  private paint(): void {
    this.cells.forEach((cell, k) => FaDom.flag(cell, "on", k < this.shown));
    FaDom.text(this.number, this.shown + "/" + FaBalance.GAUGE);
  }
}

class FaScanGauge {
  private readonly root = FaDom.el("scanGauge");
  private readonly fill = FaDom.el("scanFill");
  private readonly seconds = FaDom.el("scanSeconds");

  constructor() { FaDom.text(FaDom.el("scanName"), FaWords.SCAN); }

  paint(time: number): void {
    const next = FaRadar.nextAt(time), left = next === null ? 0 : next - Math.max(0, time);
    FaDom.flag(this.root, "over", next === null);
    this.fill.style.transform = "scaleX(" + (next === null ? 0 : Math.max(0, 1 - left / FaBalance.SCAN_EVERY)).toFixed(3) + ")";
    FaDom.text(this.seconds, next === null ? "" : String(Math.ceil(left)));
    FaDom.flag(this.root, "soon", next !== null && left <= 3);
  }
}

class FaLiveBoard {
  private readonly root = FaDom.el("liveBoard");
  private readonly body = FaDom.el("liveBoardBody");

  hide(): void { FaDom.show(this.root, false); }

  show(match: FaMatch, mySeat: number): void {
    FaDom.html(this.body, this.group("detective", match, mySeat) + this.group("agent", match, mySeat));
    FaDom.show(this.root, true);
  }

  private group(role: FaRole, match: FaMatch, mySeat: number): string {
    const [first, second] = FaWords.BOARD[role];
    return "<tr class=\"head " + role + "\"><th>" + FaWords.ROLE[role] + "</th><th>" + first + "</th><th>" + second + "</th></tr>"
      + match.seats.filter((seat) => seat.role === role).map((seat) => this.row(seat, mySeat)).join("");
  }

  private row(seat: FaSeat, mySeat: number): string {
    const [first, second] = seat.role === "detective" ? [seat.catches, seat.misses] : [seat.tasks, seat.caught];
    return "<tr class=\"" + seat.role + (seat.index === mySeat ? " mine" : "") + "\"><td>" + FaDom.esc(seat.record.nick) + "</td><td>" + first + "</td><td>" + second + "</td></tr>";
  }
}

class FaKillFeed {
  static readonly KEEP_MS = 5000;
  static readonly LIMIT = 4;
  private readonly root = FaDom.el("feed");

  add(hunter: string, prey: string | null): void {
    const line = document.createElement("div");
    line.className = "feedLine " + (prey === null ? "miss" : "catch");
    line.innerHTML = "<b>" + FaDom.esc(hunter) + "</b><i class=\"icoHammer\"></i>" + (prey === null ? "<i class=\"icoRobot\"></i>" : "<b class=\"prey\">" + FaDom.esc(prey) + "</b>");
    this.root.appendChild(line);
    while (this.root.childElementCount > FaKillFeed.LIMIT) (this.root.firstElementChild as HTMLElement).remove();
    window.setTimeout(() => line.remove(), FaKillFeed.KEEP_MS);
  }

  clear(): void { this.root.textContent = ""; }
}

class FaFlashText {
  private timer = 0;
  constructor(private readonly el: HTMLElement) {}

  show(text: string, look: string, seconds: number): void {
    window.clearTimeout(this.timer);
    this.el.className = "flashText " + look;
    this.el.textContent = text;
    this.el.hidden = false;
    void this.el.offsetWidth;
    this.el.classList.add("pop");
    if (isFinite(seconds)) this.timer = window.setTimeout(() => this.hide(), seconds * 1000);
  }

  hide(): void { window.clearTimeout(this.timer); this.el.hidden = true; }
}

class FaSound {
  static readonly BEAT = 0.25;
  private static readonly BASS: readonly number[] = [110, 0, 110, 131, 0, 110, 98, 0, 87, 0, 87, 98, 0, 87, 98, 104];
  private static readonly LEAD: readonly number[] = [0, 440, 0, 523, 0, 0, 494, 0, 0, 349, 0, 440, 0, 392, 0, 0];
  private context: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;
  private nextBeat = 0;
  private step = 0;

  constructor() {
    const wake = (): void => this.wake();
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
  }

  toggle(): boolean { this.muted = !this.muted; return this.muted; }

  private wake(): void {
    if (this.context) { if (this.context.state === "suspended") this.context.resume(); return; }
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

  music(time: number, fast: boolean): void {
    const c = this.ready();
    if (!c || time < 0) return;
    if (this.nextBeat < c.currentTime - 0.3) this.nextBeat = c.currentTime + 0.05;
    while (this.nextBeat < c.currentTime + 0.15) {
      const delay = Math.max(0, this.nextBeat - c.currentTime), bass = FaSound.BASS[this.step % 16], lead = FaSound.LEAD[this.step % 16];
      if (bass) this.tone(bass, bass * 0.98, 0.2, "triangle", 0.07, delay);
      if (lead) this.tone(lead, lead, 0.12, "square", 0.012, delay);
      this.step++;
      this.nextBeat += FaSound.BEAT * (fast ? 0.66 : 1);
    }
  }

  swing(): void { this.hiss(0.16, 2400, 0.12); }
  caught(loud: boolean): void { const v = loud ? 1 : 0.45; this.tone(170, 60, 0.18, "square", 0.16 * v); this.hiss(0.25, 5200, 0.2 * v); this.tone(520, 1180, 0.22, "triangle", 0.16 * v, 0.14); }
  clang(loud: boolean): void { const v = loud ? 1 : 0.45; [1180, 1770, 2490].forEach((f) => this.tone(f, f * 0.96, 0.5, "triangle", 0.09 * v)); this.hiss(0.06, 7000, 0.14 * v); }
  taskDone(): void { this.tone(660, 660, 0.09, "sine", 0.16); this.tone(990, 990, 0.16, "sine", 0.16, 0.09); }
  miniMiss(): void { this.tone(190, 130, 0.16, "sawtooth", 0.07); }
  tap(): void { this.tone(330, 260, 0.05, "square", 0.05); }
  flash(): void { this.tone(1400, 900, 0.25, "sine", 0.06); }
  siren(): void { [0, 0.22, 0.44].forEach((d) => this.tone(740, 990, 0.18, "square", 0.07, d)); }
  scan(): void { this.tone(500, 1500, 0.45, "sine", 0.1); }
  gate(): void { this.tone(120, 70, 0.5, "sawtooth", 0.1); this.hiss(0.5, 900, 0.14); }
  tick(): void { this.tone(900, 900, 0.05, "sine", 0.08); }
  end(won: boolean): void { (won ? [523, 659, 784, 1047] : [440, 392, 330, 262]).forEach((f, k) => this.tone(f, f, 0.24, "triangle", 0.16, k * 0.15)); }
}

interface FaResultView { mySeat: number; match: FaMatch; observer: FaObserver; streak: string }

class FaResultPanel {
  private readonly root = FaDom.el("resultBox");

  hide(): void { FaDom.show(this.root, false); }

  show(view: FaResultView): void {
    const { match } = view, awards = FaAwardJudge.of(match), won = view.mySeat >= 0 ? (FaBalance.roleOf(view.mySeat) === "agent") === (match.winner === "a") : null;
    const title = FaDom.el("resultTitle");
    FaDom.text(title, FaWords.WIN[match.winner || "d"]);
    title.className = match.winner === "a" ? "agentWin" : "detectiveWin";
    FaDom.text(FaDom.el("resultMine"), won === null ? "" : won ? "승리" : "패배");
    FaDom.el("resultMine").className = won ? "won" : "lost";
    FaDom.html(FaDom.el("resultAwards"), this.award("robot", awards.robot, match) + this.award("sleuth", awards.sleuth, match) + this.award("worker", awards.worker, match));
    FaDom.html(FaDom.el("resultDetectives"), match.seats.filter((s) => s.role === "detective").map((s) => "<tr class=\"" + (s.index === view.mySeat ? "me" : "") + "\"><td>" + this.name(s) + "</td><td>" + s.catches + "</td><td>" + s.misses + "</td></tr>").join(""));
    const crowd = view.observer.crowd();
    FaDom.html(FaDom.el("resultAgents"), match.seats.filter((s) => s.role === "agent").map((s) => this.agentRow(s, view, crowd)).join("")
      + "<tr class=\"crowd\"><td>AI 평균</td><td></td><td></td><td></td>" + this.numbers(crowd, crowd) + "</tr>");
    FaDom.text(FaDom.el("resultStreak"), view.streak);
    FaDom.show(this.root, true);
  }

  private name(seat: FaSeat): string { return FaDom.esc(seat.record.nick) + (seat.record.bot ? " <small>봇</small>" : ""); }

  private award(kind: keyof typeof FaWords.AWARD, seat: number, match: FaMatch): string {
    if (seat < 0) return "";
    const s = match.seats[seat], value = kind === "robot" ? Math.round(s.longest) + "초" : kind === "sleuth" ? s.catches + "명" : s.tasks + "개";
    return "<div class=\"award " + kind + "\"><small>" + FaWords.AWARD[kind] + "</small><b>" + FaDom.esc(s.record.nick) + "</b><span>" + value + "</span></div>";
  }

  private agentRow(seat: FaSeat, view: FaResultView, crowd: ReturnType<FaObserver["crowd"]>): string {
    return "<tr class=\"" + (seat.index === view.mySeat ? "me" : "") + "\"><td>" + this.name(seat) + "</td><td>" + seat.tasks + "</td><td>" + seat.caught + "</td><td>" + Math.round(seat.longest) + "초</td>" + this.numbers(view.observer.person(seat.index), crowd) + "</tr>";
  }

  private numbers(own: ReturnType<FaObserver["crowd"]>, crowd: ReturnType<FaObserver["crowd"]>): string {
    const cell = (value: number | null, base: number | null, digits: number, unit: string, slack: number): string => {
      if (value === null) return "<td>-</td>";
      const odd = own !== crowd && base !== null && (value > base * (1 + slack) || value < base * (1 - slack));
      return "<td" + (odd ? " class=\"odd\"" : "") + ">" + value.toFixed(digits) + unit + "</td>";
    };
    return cell(own.react, crowd.react, 1, "초", 0.5) + cell(own.turns, crowd.turns, 1, "번", 0.45) + cell(own.still, crowd.still, 0, "%", 0.6);
  }
}

class FaHud {
  readonly gauge = new FaGaugeBar();
  readonly radar = new FaScanGauge();
  readonly board = new FaLiveBoard();
  readonly feed = new FaKillFeed();
  readonly center = new FaFlashText(FaDom.el("centerText"));
  readonly sound = new FaSound();
  readonly mini = new FaMiniPanel();
  readonly result = new FaResultPanel();
  readonly pad: FaPadButton;
  onWatch: (seat: number) => void = () => undefined;
  private readonly clock = FaDom.el("hudClock");
  private readonly command = FaDom.el("command");
  private readonly role = FaDom.el("roleCard");
  private readonly scan = FaDom.el("scanTag");
  private readonly exposed = FaDom.el("exposed");
  private shownCommand = -1;

  constructor(onAct: () => void) {
    this.pad = new FaPadButton(FaDom.el("btnAct"), onAct);
    FaDom.el("watchBar").addEventListener("click", (e) => {
      const button = (e.target as HTMLElement).closest("[data-seat]") as HTMLElement | null;
      if (button) this.onWatch(Number(button.dataset.seat));
    });
  }

  reset(playing: boolean): void {
    this.gauge.reset();
    this.board.hide();
    this.feed.clear();
    this.center.hide();
    this.mini.close();
    this.result.hide();
    this.shownCommand = -1;
    [this.command, this.role, this.scan, this.exposed, FaDom.el("watchBar")].forEach((el) => FaDom.show(el, false));
    FaDom.show(FaDom.el("hudTop"), playing);
    FaDom.show(FaDom.el("controls"), playing);
    FaDom.show(FaDom.el("feed"), playing);
  }

  time(seconds: number): void {
    const left = Math.max(0, Math.ceil(FaBalance.MATCH_SECONDS - Math.max(0, seconds)));
    FaDom.text(this.clock, Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0"));
    FaDom.flag(this.clock, "late", left <= FaBalance.LAST_SECONDS);
    this.radar.paint(seconds);
  }

  roleCard(role: FaRole | null, left: number): void {
    FaDom.show(this.role, !!role && left > 0);
    if (!role || left <= 0) return;
    if (this.role.dataset.role !== role) {
      this.role.dataset.role = role;
      FaDom.html(this.role, "<b>" + FaWords.ROLE[role] + "</b><span>" + FaWords.DUTY[role] + "</span>");
    }
  }

  order(command: FaCommand | null): boolean {
    const index = command ? command.index : -1;
    if (index === this.shownCommand) return false;
    this.shownCommand = index;
    FaDom.show(this.command, !!command);
    if (command) { FaDom.text(this.command, FaWords.COMMAND); this.command.classList.remove("pop"); void this.command.offsetWidth; this.command.classList.add("pop"); }
    return !!command;
  }

  nearby(count: number | null): void {
    FaDom.show(this.scan, count !== null);
    if (count !== null) FaDom.html(this.scan, FaWords.NEARBY[0] + "<b>" + count + "</b>" + FaWords.NEARBY[1]);
  }

  exposure(left: number): void {
    FaDom.show(this.exposed, left > 0);
    if (left > 0) FaDom.html(this.exposed, "<b>" + FaWords.EXPOSED + "</b><span>" + Math.ceil(left) + FaWords.BACK_IN + "</span>");
  }

  gateCount(left: number): void {
    const el = FaDom.el("gateCount");
    FaDom.show(el, left > 0);
    if (left > 0) FaDom.html(el, "<small>" + FaWords.DOOR + "</small><b>" + Math.ceil(left) + "</b>");
  }

  watching(names: readonly string[], picked: number): void {
    const bar = FaDom.el("watchBar");
    FaDom.show(bar, true);
    FaDom.show(FaDom.el("controls"), false);
    FaDom.html(bar, names.map((name, k) => "<button type=\"button\" data-seat=\"" + k + "\" class=\"" + (k === picked ? "on" : "") + "\">" + FaDom.esc(name) + "</button>").join(""));
  }

  charges(count: number, progress: number, visible: boolean): void {
    const el = FaDom.el("chargeTag");
    FaDom.show(el, visible);
    if (visible) FaDom.html(el, Array.from({ length: FaBalance.CHARGES }, (_, k) => "<i class=\"icoHammer " + (k < count ? "on" : "") + "\"></i>").join("") + (count < FaBalance.CHARGES ? "<span>" + Math.ceil((1 - progress) * FaBalance.CHARGE_SECONDS) + "</span>" : ""));
  }
}
