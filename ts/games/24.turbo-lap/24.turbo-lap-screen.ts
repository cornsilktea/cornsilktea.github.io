interface TurboMapDot { x: number; z: number; color: string; alpha: number }

class TurboSpeedLines {
  static readonly FROM_RATIO = 0.45;
  static readonly STEADY = 26;
  private readonly context: CanvasRenderingContext2D;
  private painted = false;

  constructor(private readonly canvas: HTMLCanvasElement) { this.context = canvas.getContext("2d")!; }

  resize(width: number, height: number): void { this.canvas.width = width; this.canvas.height = height; this.painted = false; }

  clear(): void { if (this.painted) this.context.clearRect(0, 0, this.canvas.width, this.canvas.height); this.painted = false; }

  draw(ratio: number, surge = 0, flash = 0): void {
    this.clear();
    const c = this.context, w = this.canvas.width, h = this.canvas.height, amount = (ratio - TurboSpeedLines.FROM_RATIO) / (1 - TurboSpeedLines.FROM_RATIO), reach = Math.hypot(w, h) * 0.5;
    c.lineCap = "round";
    if (amount > 0) {
      c.strokeStyle = "rgba(255,255,255," + (0.55 * amount).toFixed(2) + ")";
      for (let i = 0; i < TurboSpeedLines.STEADY; i++) this.streak(i / TurboSpeedLines.STEADY * Math.PI * 2 + Math.sin(i * 7.3) * 0.1, (0.18 + Math.random() * 0.22) * amount, 1.5 + Math.random() * 2.5, reach);
    }
    if (surge > 0.02) {
      c.strokeStyle = "rgba(255,255,255," + (0.9 * surge).toFixed(2) + ")";
      for (let i = Math.round(5 * surge); i > 0; i--) this.streak(Math.random() * Math.PI * 2, 0.3 + Math.random() * 0.45 * surge, 2 + Math.random() * 5 * surge, reach);
    }
    const glow = Math.max(flash, surge * 0.35);
    if (glow > 0.02) this.edge(glow, reach);
  }

  private streak(angle: number, length: number, width: number, reach: number): void {
    const c = this.context, cx = this.canvas.width / 2, cy = this.canvas.height * 0.45, from = reach * (1 - length), to = reach * 1.05;
    c.lineWidth = width;
    c.beginPath(); c.moveTo(cx + Math.cos(angle) * from, cy + Math.sin(angle) * from); c.lineTo(cx + Math.cos(angle) * to, cy + Math.sin(angle) * to); c.stroke();
    this.painted = true;
  }

  private edge(strength: number, reach: number): void {
    const c = this.context, cx = this.canvas.width / 2, cy = this.canvas.height * 0.45, glow = c.createRadialGradient(cx, cy, reach * 0.45, cx, cy, reach);
    glow.addColorStop(0, "rgba(255,255,255,0)"); glow.addColorStop(1, "rgba(255,255,255," + (0.12 * strength).toFixed(2) + ")");
    c.fillStyle = glow; c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.painted = true;
  }
}

class TurboMinimap {
  static readonly SIZE = 300;
  static readonly INK = "#1B2B20";
  static readonly MINE = "#D97B4F";
  private readonly context: CanvasRenderingContext2D;
  private readonly track = document.createElement("canvas");
  private frame: TurboMinimapFrame | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.context = canvas.getContext("2d")!;
    this.track.width = this.track.height = TurboMinimap.SIZE;
  }

  showCourse(line: TurboCourseLine): void { this.frame = new TurboMinimapFrame(line); this.drawTrack(line, this.frame); }

  draw(me: { x: number; z: number; h: number } | null, dots: TurboMapDot[]): void {
    const c = this.context;
    if (!this.frame) return;
    c.clearRect(0, 0, TurboMinimap.SIZE, TurboMinimap.SIZE);
    c.lineCap = c.lineJoin = "round";
    c.drawImage(this.track, 0, 0);
    dots.forEach(dot => this.dot(this.frame!, dot));
    if (me) this.arrow(this.frame, me);
  }

  private drawTrack(line: TurboCourseLine, frame: TurboMinimapFrame): void {
    const c = this.track.getContext("2d")!, last = line.open ? line.count - 1 : line.count, points = line.points;
    c.clearRect(0, 0, TurboMinimap.SIZE, TurboMinimap.SIZE);
    c.lineCap = c.lineJoin = "round";
    c.beginPath();
    for (let i = 0; i <= last; i += (i + 4 > last && i < last ? last - i : 4)) { const p = points[i % line.count].p; if (i === 0) c.moveTo(frame.mx(p.x), frame.mz(p.z)); else c.lineTo(frame.mx(p.x), frame.mz(p.z)); }
    if (!line.open) c.closePath();
    c.strokeStyle = TurboMinimap.INK; c.lineWidth = line.width * frame.sc + 6; c.stroke();
    c.strokeStyle = "#7A7E8C"; c.lineWidth = line.width * frame.sc; c.stroke();
    const f = points[line.open ? line.finish : 2], half = line.width / 2;
    c.strokeStyle = "#FFFFFF"; c.lineWidth = 4;
    c.beginPath(); c.moveTo(frame.mx(f.p.x + f.n.x * half), frame.mz(f.p.z + f.n.z * half)); c.lineTo(frame.mx(f.p.x - f.n.x * half), frame.mz(f.p.z - f.n.z * half)); c.stroke();
  }

  private dot(frame: TurboMinimapFrame, dot: TurboMapDot): void {
    const c = this.context, x = frame.mx(dot.x), z = frame.mz(dot.z);
    c.globalAlpha = dot.alpha; c.fillStyle = dot.color; c.strokeStyle = "#FFFFFF"; c.lineWidth = 3;
    c.beginPath(); c.arc(x, z, 10, 0, Math.PI * 2); c.fill(); c.stroke();
    c.strokeStyle = TurboMinimap.INK; c.lineWidth = 2;
    c.beginPath(); c.arc(x, z, 12, 0, Math.PI * 2); c.stroke();
    c.globalAlpha = 1;
  }

  private arrow(frame: TurboMinimapFrame, me: { x: number; z: number; h: number }): void {
    const c = this.context, x = frame.mx(me.x), z = frame.mz(me.z), hx = -Math.sin(me.h), hz = -Math.cos(me.h), r = 13;
    c.fillStyle = TurboMinimap.MINE; c.strokeStyle = TurboMinimap.INK; c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x + hx * r, z + hz * r);
    c.lineTo(x - hx * r * 0.6 + hz * r * 0.7, z - hz * r * 0.6 - hx * r * 0.7);
    c.lineTo(x - hx * r * 0.3, z - hz * r * 0.3);
    c.lineTo(x - hx * r * 0.6 - hz * r * 0.7, z - hz * r * 0.6 + hx * r * 0.7);
    c.closePath(); c.fill(); c.stroke();
  }
}

class TurboHeldText {
  static readonly HOLD_SEC = 0.6;
  private text = "";
  private left = 0;

  next(text: string, dt: number): string {
    if (text) { this.text = text; this.left = TurboHeldText.HOLD_SEC; }
    else if ((this.left -= dt) <= 0) this.text = "";
    return this.text;
  }
}

interface TurboCameraSubject { x: number; y: number; z: number; h: number; v: number; fall?: TurboLedgeFall }

class TurboChaseCamera {
  static readonly BACK = 8.5;
  static readonly UP = 3.9;
  static readonly LERP = 7;
  static readonly FOV = 66;
  static readonly FOV_SPEED = 16;
  static readonly FOV_SURGE = 14;
  static readonly CUT_M = 60;
  static readonly MENU = { away: 26, up: 9, look: 4 };
  static readonly MENU_STREET = { away: 6.5, up: 3.2, look: 1.6 };
  private readonly target: Three<"Vector3">;
  private readonly look: Three<"Vector3">;
  private shake = 0;
  private menuAngle = 0;

  constructor(three: ThreeModule, private readonly camera: Three<"PerspectiveCamera">) { this.target = new three.Vector3(); this.look = new three.Vector3(); }

  shakeAtLeast(amount: number): void { this.shake = Math.max(this.shake, amount); }
  shakeExactly(amount: number): void { this.shake = amount; }

  snapTo(car: TurboCameraSubject): void {
    this.camera.position.set(car.x + Math.sin(car.h) * TurboChaseCamera.BACK, car.y + TurboChaseCamera.UP, car.z + Math.cos(car.h) * TurboChaseCamera.BACK);
    this.setFov(TurboChaseCamera.FOV);
  }

  circle(car: TurboCameraSubject, dt: number, street?: boolean): void {
    const { away, up, look } = street ? TurboChaseCamera.MENU_STREET : TurboChaseCamera.MENU;
    this.menuAngle += dt * 0.2;
    this.camera.position.set(car.x + Math.cos(this.menuAngle) * away, car.y + up, car.z + Math.sin(this.menuAngle) * away);
    this.camera.lookAt(car.x, car.y + look, car.z);
  }

  follow(car: TurboCameraSubject, surge: number, dt: number): void {
    const fx = -Math.sin(car.h), fz = -Math.cos(car.h), ratio = Math.min(1, Math.abs(car.v) / TurboDriveRules.MAX_SPEED), position = this.camera.position, roadY = car.y + (car.fall ? car.fall.drop : 0);
    const back = TurboChaseCamera.BACK - ratio * 0.8 + surge * 1.2, up = TurboChaseCamera.UP - ratio * 0.8 - surge * 0.3;
    this.target.set(car.x - fx * back, roadY + up, car.z - fz * back);
    if (this.target.distanceTo(position) > TurboChaseCamera.CUT_M) position.copy(this.target);
    position.lerp(this.target, 1 - Math.exp(-TurboChaseCamera.LERP * dt));
    if (this.shake > 0) { this.shake -= dt; this.jolt(0.3, this.shake * 3); }
    if (surge > 0.02) this.jolt(0.04, surge);
    this.look.set(car.x + fx * (4 + ratio * 8), car.y + 1.2, car.z + fz * (4 + ratio * 8));
    this.camera.lookAt(this.look);
    this.setFov(TurboChaseCamera.FOV + ratio * ratio * TurboChaseCamera.FOV_SPEED + surge * TurboChaseCamera.FOV_SURGE);
  }

  private jolt(range: number, strength: number): void {
    this.camera.position.x += TurboGroundFx.between(-range, range) * strength;
    this.camera.position.y += TurboGroundFx.between(-range, range) * strength;
  }

  private setFov(fov: number): void { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
}
