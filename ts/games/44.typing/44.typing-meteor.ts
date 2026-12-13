type MeteorKind = "word" | "sentence";
type MeteorSubmitOutcome = "hit" | "miss" | "empty";

interface MeteorBest { score: number; kpm: number; accuracy: number; level: number }
interface MeteorRoundResult extends MeteorBest { destroyed: number; seconds: number; bestCombo: number }
interface MeteorGameHooks { changed(): void; ended(result: MeteorRoundResult): void }

class MeteorModeSpec {
  static readonly ALL: readonly MeteorModeSpec[] = [
    new MeteorModeSpec("word", "ko", "wordko"),
    new MeteorModeSpec("word", "en", "wordeng"),
    new MeteorModeSpec("sentence", "ko", "sentko"),
    new MeteorModeSpec("sentence", "en", "senteng")
  ];

  constructor(readonly kind: MeteorKind, readonly language: TypingLanguage, readonly key: string) {}

  get recordName(): string { return "typing" + this.key; }
  get storageKey(): string { return "typingmeteor_" + this.key + "_best_v1"; }
  get title(): string { return this.kind === "word" ? "낱말 운석" : "짧은 글 운석"; }

  static of(kind: MeteorKind, language: TypingLanguage): MeteorModeSpec {
    return MeteorModeSpec.ALL.find((spec) => spec.kind === kind && spec.language === language) as MeteorModeSpec;
  }
}

class MeteorRandom {
  static range(min: number, max: number): number { return min + Math.random() * (max - min); }
  static pick<T>(list: readonly T[]): T { return list[Math.floor(Math.random() * list.length)] as T; }
  static angle(): number { return Math.random() * Math.PI * 2; }
}

class MeteorColors {
  static readonly FIRE: readonly string[] = ["255,170,70", "255,110,40", "255,215,140"];
  static readonly SHIELD = "90,210,255";
  static readonly DANGER = "255,80,80";
  static readonly COMBO: readonly string[] = ["255,150,60", "255,205,80", "90,225,255", "190,130,255", "255,140,210"];
  static readonly FONT = '"Nanum Gothic", "Malgun Gothic", sans-serif';

  static combo(multiplier: number): string {
    return MeteorColors.COMBO[Math.min(MeteorColors.COMBO.length, Math.max(1, multiplier)) - 1] as string;
  }
}

class GlowSprite {
  private static readonly cache = new Map<string, HTMLCanvasElement>();
  private static readonly SIZE = 96;

  static of(rgb: string, hot = true): HTMLCanvasElement {
    const key = rgb + (hot ? "!" : "");
    const cached = GlowSprite.cache.get(key);
    if (cached) return cached;
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = GlowSprite.SIZE;
    const g = sprite.getContext("2d") as CanvasRenderingContext2D;
    const half = GlowSprite.SIZE / 2;
    const gradient = g.createRadialGradient(half, half, 0, half, half, half);
    if (hot) gradient.addColorStop(0, "rgba(255,255,240,1)");
    gradient.addColorStop(hot ? 0.16 : 0, "rgba(" + rgb + ",0.95)");
    gradient.addColorStop(0.45, "rgba(" + rgb + ",0.32)");
    gradient.addColorStop(1, "rgba(" + rgb + ",0)");
    g.fillStyle = gradient;
    g.fillRect(0, 0, GlowSprite.SIZE, GlowSprite.SIZE);
    GlowSprite.cache.set(key, sprite);
    return sprite;
  }
}

interface ParticleSpec {
  x: number; y: number; vx: number; vy: number; life: number; size: number;
  grow?: number; drag?: number; gravity?: number; spin?: number;
  sprite?: HTMLCanvasElement; fill?: string; additive?: boolean; alpha?: number;
}

class MeteorParticle {
  x = 0; y = 0; vx = 0; vy = 0; life = 0; max = 1; size = 1; grow = 0; drag = 0; gravity = 0; spin = 0; angle = 0; alpha = 1;
  sprite: HTMLCanvasElement | null = null;
  fill = "";
  additive = true;

  assign(spec: ParticleSpec): void {
    this.x = spec.x; this.y = spec.y; this.vx = spec.vx; this.vy = spec.vy;
    this.life = this.max = spec.life; this.size = spec.size;
    this.grow = spec.grow ?? 0; this.drag = spec.drag ?? 0; this.gravity = spec.gravity ?? 0;
    this.spin = spec.spin ?? 0; this.angle = MeteorRandom.angle();
    this.sprite = spec.sprite ?? null; this.fill = spec.fill ?? "";
    this.additive = spec.additive ?? true; this.alpha = spec.alpha ?? 1;
  }

  step(dt: number): boolean {
    this.life -= dt;
    if (this.life <= 0) return false;
    const damp = Math.max(0, 1 - this.drag * dt);
    this.vx *= damp;
    this.vy = this.vy * damp + this.gravity * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.size = Math.max(0.5, this.size + this.grow * dt);
    this.angle += this.spin * dt;
    return true;
  }
}

class ParticleField {
  static readonly MAX = 1400;
  private readonly items: MeteorParticle[] = [];
  private count = 0;

  constructor() {
    for (let i = 0; i < ParticleField.MAX; i++) this.items.push(new MeteorParticle());
  }

  get size(): number { return this.count; }

  emit(spec: ParticleSpec): void {
    if (this.count >= ParticleField.MAX) return;
    (this.items[this.count++] as MeteorParticle).assign(spec);
  }

  update(dt: number): void {
    for (let i = 0; i < this.count; i++) {
      const particle = this.items[i] as MeteorParticle;
      if (particle.step(dt)) continue;
      this.count--;
      this.items[i] = this.items[this.count] as MeteorParticle;
      this.items[this.count] = particle;
      i--;
    }
  }

  draw(ctx: CanvasRenderingContext2D, additive: boolean): void {
    ctx.globalCompositeOperation = additive ? "lighter" : "source-over";
    for (let i = 0; i < this.count; i++) {
      const p = this.items[i] as MeteorParticle;
      if (p.additive !== additive) continue;
      const fade = p.life / p.max;
      ctx.globalAlpha = Math.min(1, fade * 1.4) * p.alpha;
      if (p.sprite) {
        const s = p.size;
        ctx.drawImage(p.sprite, p.x - s / 2, p.y - s / 2, s, s);
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.fill;
        ctx.beginPath();
        ctx.moveTo(-p.size, -p.size * 0.6);
        ctx.lineTo(p.size * 0.9, -p.size * 0.8);
        ctx.lineTo(p.size * 0.6, p.size * 0.9);
        ctx.lineTo(-p.size * 0.8, p.size * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
}

class Shockwave {
  life: number;
  constructor(readonly x: number, readonly y: number, readonly from: number, readonly to: number, readonly duration: number, readonly rgb: string, readonly width: number) {
    this.life = duration;
  }
}

class LaserBeam {
  life = LaserBeam.DURATION;
  static readonly DURATION = 0.22;
  constructor(readonly x1: number, readonly y1: number, readonly x2: number, readonly y2: number, readonly rgb: string) {}
}

class FloatingText {
  life: number;
  constructor(readonly x: number, public y: number, readonly text: string, readonly rgb: string, readonly size: number, readonly duration = 1.1) {
    this.life = duration;
  }
}

class MeteorEffects {
  readonly particles = new ParticleField();
  private readonly rings: Shockwave[] = [];
  private readonly beams: LaserBeam[] = [];
  private readonly texts: FloatingText[] = [];
  private trauma = 0;
  private clock = 0;
  private flashAlpha = 0;
  private flashRgb = "255,255,255";

  shake(amount: number): void { this.trauma = Math.min(1, this.trauma + amount); }

  flash(rgb: string, alpha: number): void {
    this.flashRgb = rgb;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  floatText(x: number, y: number, text: string, rgb: string, size: number, duration?: number): void {
    this.texts.push(new FloatingText(x, y, text, rgb, size, duration));
  }

  beam(x1: number, y1: number, x2: number, y2: number, rgb: string): void {
    this.beams.push(new LaserBeam(x1, y1, x2, y2, rgb));
    this.particles.emit({ x: x1, y: y1, vx: 0, vy: 0, life: 0.18, size: 70, sprite: GlowSprite.of(rgb) });
    for (let i = 0; i < 6; i++) {
      const t = Math.random();
      this.particles.emit({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, vx: MeteorRandom.range(-40, 40), vy: MeteorRandom.range(-40, 40), life: MeteorRandom.range(0.15, 0.35), size: MeteorRandom.range(10, 18), sprite: GlowSprite.of(rgb) });
    }
  }

  explode(x: number, y: number, radius: number, rgb: string): void {
    const fire = GlowSprite.of("255,190,90");
    this.particles.emit({ x, y, vx: 0, vy: 0, life: 0.28, size: radius * 7, grow: radius * 6, sprite: GlowSprite.of("255,235,190") });
    this.particles.emit({ x, y, vx: 0, vy: 0, life: 0.5, size: radius * 4, grow: radius * 4, sprite: GlowSprite.of(rgb), alpha: 0.8 });
    const sparks = 26 + Math.round(radius);
    for (let i = 0; i < sparks; i++) {
      const a = MeteorRandom.angle();
      const speed = MeteorRandom.range(160, 560);
      this.particles.emit({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 60, life: MeteorRandom.range(0.35, 0.85), size: MeteorRandom.range(6, 13), drag: 2.4, gravity: 300, sprite: Math.random() < 0.5 ? fire : GlowSprite.of(rgb) });
    }
    for (let i = 0; i < 14; i++) {
      const a = MeteorRandom.angle();
      const speed = MeteorRandom.range(30, 150);
      this.particles.emit({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: MeteorRandom.range(0.6, 1.2), size: MeteorRandom.range(radius * 0.9, radius * 1.7), grow: -radius * 0.8, drag: 1.6, sprite: GlowSprite.of(MeteorRandom.pick(MeteorColors.FIRE), false) });
    }
    for (let i = 0; i < 8; i++) {
      const a = MeteorRandom.angle();
      const speed = MeteorRandom.range(20, 80);
      this.particles.emit({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 20, life: MeteorRandom.range(0.9, 1.6), size: MeteorRandom.range(radius * 1.2, radius * 2), grow: radius * 2.2, drag: 1.2, sprite: GlowSprite.of("70,66,78", false), additive: false, alpha: 0.5 });
    }
    for (let i = 0; i < 9; i++) {
      const a = MeteorRandom.angle();
      const speed = MeteorRandom.range(120, 380);
      this.particles.emit({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 80, life: MeteorRandom.range(0.6, 1.1), size: MeteorRandom.range(2.5, radius * 0.28), gravity: 520, spin: MeteorRandom.range(-9, 9), fill: Math.random() < 0.5 ? "#5b4a40" : "#3a2f2a", additive: false });
    }
    this.rings.push(new Shockwave(x, y, radius * 0.6, radius * 4.4, 0.45, rgb, 5));
    this.rings.push(new Shockwave(x, y, radius * 0.4, radius * 2.8, 0.25, "255,250,235", 2.5));
    this.shake(0.16 + radius * 0.004);
  }

  impact(x: number, y: number, radius: number): void {
    this.particles.emit({ x, y, vx: 0, vy: 0, life: 0.4, size: radius * 9, grow: radius * 8, sprite: GlowSprite.of(MeteorColors.DANGER) });
    for (let i = 0; i < 46; i++) {
      const a = -Math.PI * MeteorRandom.range(0.05, 0.95);
      const speed = MeteorRandom.range(180, 640);
      this.particles.emit({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: MeteorRandom.range(0.4, 1.0), size: MeteorRandom.range(7, 15), drag: 2, gravity: 420, sprite: GlowSprite.of(i % 3 === 0 ? MeteorColors.SHIELD : MeteorRandom.pick(MeteorColors.FIRE)) });
    }
    for (let i = 0; i < 12; i++) {
      this.particles.emit({ x: x + MeteorRandom.range(-radius, radius), y, vx: MeteorRandom.range(-60, 60), vy: MeteorRandom.range(-90, -20), life: MeteorRandom.range(1.2, 2.2), size: MeteorRandom.range(radius * 1.5, radius * 2.6), grow: radius * 2.4, drag: 1, sprite: GlowSprite.of("60,56,66", false), additive: false, alpha: 0.6 });
    }
    this.rings.push(new Shockwave(x, y, radius, radius * 7, 0.7, MeteorColors.SHIELD, 6));
    this.rings.push(new Shockwave(x, y, radius * 0.5, radius * 4, 0.4, MeteorColors.DANGER, 4));
    this.shake(0.6);
    this.flash(MeteorColors.DANGER, 0.32);
  }

  cityBlast(width: number, groundY: number): void {
    for (let n = 0; n < 7; n++) {
      const x = width * (0.1 + 0.8 * n / 6) + MeteorRandom.range(-30, 30);
      this.explode(x, groundY + MeteorRandom.range(-10, 30), MeteorRandom.range(30, 48), MeteorColors.DANGER);
    }
    this.shake(1);
    this.flash("255,220,190", 0.7);
  }

  trail(meteor: Meteor, dt: number): void {
    meteor.trailBank += dt * (meteor.r > 26 ? 90 : 70);
    while (meteor.trailBank >= 1) {
      meteor.trailBank -= 1;
      const r = meteor.r;
      this.particles.emit({
        x: meteor.x + MeteorRandom.range(-r * 0.45, r * 0.45), y: meteor.y - r * 0.15,
        vx: -meteor.vx * 0.25 + MeteorRandom.range(-14, 14), vy: -meteor.vy * 0.2 + MeteorRandom.range(-10, 10),
        life: MeteorRandom.range(0.32, 0.7), size: MeteorRandom.range(r * 1.0, r * 1.8), grow: -r * 1.4,
        sprite: GlowSprite.of(MeteorRandom.pick(MeteorColors.FIRE), false), alpha: 0.85
      });
      if (Math.random() < 0.12) {
        this.particles.emit({ x: meteor.x + MeteorRandom.range(-r * 0.3, r * 0.3), y: meteor.y - r * 0.6, vx: MeteorRandom.range(-10, 10), vy: -meteor.vy * 0.1, life: MeteorRandom.range(0.9, 1.5), size: r * 1.2, grow: r * 1.6, sprite: GlowSprite.of("80,76,88", false), additive: false, alpha: 0.28 });
      }
    }
  }

  update(dt: number): void {
    this.clock += dt;
    this.particles.update(dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.5);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);
    MeteorEffects.age(this.rings, dt);
    MeteorEffects.age(this.beams, dt);
    MeteorEffects.age(this.texts, dt);
    this.texts.forEach((text) => { text.y -= dt * 46; });
  }

  private static age(list: { life: number }[], dt: number): void {
    for (let i = list.length - 1; i >= 0; i--) {
      const item = list[i] as { life: number };
      item.life -= dt;
      if (item.life <= 0) list.splice(i, 1);
    }
  }

  shakeOffset(): { x: number; y: number } {
    const power = this.trauma * this.trauma * 18;
    return { x: power * Math.sin(this.clock * 61.3), y: power * Math.cos(this.clock * 47.9) };
  }

  drawWorld(ctx: CanvasRenderingContext2D): void {
    this.particles.draw(ctx, false);
    this.particles.draw(ctx, true);
    ctx.globalCompositeOperation = "lighter";
    this.rings.forEach((ring) => {
      const t = 1 - ring.life / ring.duration;
      const eased = 1 - Math.pow(1 - t, 3);
      ctx.globalAlpha = (1 - t) * 0.9;
      ctx.strokeStyle = "rgba(" + ring.rgb + ",1)";
      ctx.lineWidth = ring.width * (1 - t) + 0.5;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.from + (ring.to - ring.from) * eased, 0, Math.PI * 2);
      ctx.stroke();
    });
    this.beams.forEach((beam) => {
      const fade = beam.life / LaserBeam.DURATION;
      ([[16, 0.18], [7, 0.45], [2.2, 1]] as const).forEach(([width, alpha]) => {
        ctx.globalAlpha = fade * alpha;
        ctx.strokeStyle = alpha === 1 ? "rgba(255,255,245,1)" : "rgba(" + beam.rgb + ",1)";
        ctx.lineWidth = width * (0.5 + fade * 0.5);
        ctx.beginPath();
        ctx.moveTo(beam.x1, beam.y1);
        ctx.lineTo(beam.x2, beam.y2);
        ctx.stroke();
      });
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  drawOverlay(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    this.texts.forEach((text) => {
      const t = 1 - text.life / text.duration;
      const pop = t < 0.15 ? 0.6 + t / 0.15 * 0.5 : 1.1 - Math.min(0.1, (t - 0.15));
      ctx.globalAlpha = Math.min(1, text.life / text.duration * 2.2);
      ctx.font = "800 " + Math.round(text.size * pop) + "px " + MeteorColors.FONT;
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(6,10,16,0.85)";
      ctx.strokeText(text.text, text.x, text.y);
      ctx.fillStyle = "rgb(" + text.rgb + ")";
      ctx.fillText(text.text, text.x, text.y);
    });
    ctx.globalAlpha = 1;
    if (this.flashAlpha > 0.01) {
      ctx.fillStyle = "rgba(" + this.flashRgb + "," + this.flashAlpha.toFixed(3) + ")";
      ctx.fillRect(0, 0, width, height);
    }
  }
}

class Meteor {
  readonly keys: number;
  readonly sprite: HTMLCanvasElement;
  readonly glowPhase = MeteorRandom.angle();
  alive = true;
  angle = MeteorRandom.angle();
  readonly spin = MeteorRandom.range(-1.4, 1.4);
  trailBank = 0;
  labelWidth = 0;

  constructor(readonly text: string, public x: number, public y: number, readonly r: number, public vx: number, readonly vy: number) {
    this.keys = KeystrokeCounter.ofText(text);
    this.sprite = Meteor.rock(r);
  }

  move(dt: number, width: number): void {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.angle += this.spin * dt;
    const margin = this.r + 8;
    if (this.x < margin || this.x > width - margin) {
      this.vx = -this.vx;
      this.x = Math.min(width - margin, Math.max(margin, this.x));
    }
  }

  static rock(r: number): HTMLCanvasElement {
    const size = Math.ceil(r * 2 + 6);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d") as CanvasRenderingContext2D;
    const c = size / 2;
    const points = 13;
    g.beginPath();
    for (let i = 0; i < points; i++) {
      const a = (i / points) * Math.PI * 2;
      const rr = r * MeteorRandom.range(0.8, 1);
      if (i === 0) g.moveTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
      else g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
    }
    g.closePath();
    const body = g.createRadialGradient(c - r * 0.35, c - r * 0.4, r * 0.1, c, c, r * 1.05);
    body.addColorStop(0, "#a8968a");
    body.addColorStop(0.55, "#5e4f47");
    body.addColorStop(1, "#2a211e");
    g.fillStyle = body;
    g.fill();
    g.save();
    g.clip();
    for (let i = 0; i < 5; i++) {
      const cx = c + MeteorRandom.range(-r * 0.55, r * 0.55);
      const cy = c + MeteorRandom.range(-r * 0.55, r * 0.55);
      const cr = MeteorRandom.range(r * 0.1, r * 0.26);
      g.fillStyle = "rgba(30,22,20,0.55)";
      g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(200,180,160,0.35)";
      g.lineWidth = Math.max(1, cr * 0.25);
      g.beginPath(); g.arc(cx - cr * 0.15, cy - cr * 0.15, cr, Math.PI * 0.9, Math.PI * 1.7); g.stroke();
    }
    const heat = g.createLinearGradient(0, c - r * 0.2, 0, c + r);
    heat.addColorStop(0, "rgba(255,120,40,0)");
    heat.addColorStop(1, "rgba(255,140,50,0.75)");
    g.fillStyle = heat;
    g.fillRect(0, 0, size, size);
    g.restore();
    return canvas;
  }
}

interface MeteorStar { x: number; y: number; size: number; layer: number; phase: number }
interface DomeRipple { x: number; y: number; life: number }

class MeteorScene {
  static readonly LAYER_SPEED: readonly number[] = [5, 12, 26];
  readonly ctx: CanvasRenderingContext2D;
  width = 0;
  height = 0;
  cityHeight = 100;
  skyTop = 0;
  private dpr = 1;
  private nebula: HTMLCanvasElement = document.createElement("canvas");
  private skyline: HTMLCanvasElement = document.createElement("canvas");
  private vignette: HTMLCanvasElement = document.createElement("canvas");
  private readonly stars: MeteorStar[] = [];
  private readonly ripples: DomeRipple[] = [];
  private clock = 0;
  private turretAngle = -Math.PI / 2;
  private turretAim = -Math.PI / 2;
  private turretHeat = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize(): void {
    this.dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.width = Math.max(320, window.innerWidth);
    this.height = Math.max(400, window.innerHeight);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = this.width + "px";
    this.canvas.style.height = this.height + "px";
    this.cityHeight = Math.max(70, Math.min(130, this.height * 0.13));
    this.paintNebula();
    this.paintSkyline();
    this.paintVignette();
    this.seedStars();
  }

  get turretX(): number { return this.width / 2; }
  get turretY(): number { return this.height - this.cityHeight * 0.55; }
  get domeRadiusX(): number { return this.width * 0.62; }
  get domeRadiusY(): number { return this.cityHeight + this.height * 0.12; }

  domeY(x: number): number {
    const dx = (x - this.width / 2) / this.domeRadiusX;
    return this.height - this.domeRadiusY * Math.sqrt(Math.max(0, 1 - dx * dx));
  }

  cityTopY(): number { return this.height - this.cityHeight; }

  aim(x: number, y: number): void {
    this.turretAim = Math.atan2(y - this.turretY, x - this.turretX);
    this.turretHeat = 1;
  }

  muzzle(): { x: number; y: number } {
    const length = this.cityHeight * 0.42;
    return { x: this.turretX + Math.cos(this.turretAngle) * length, y: this.turretY + Math.sin(this.turretAngle) * length };
  }

  ripple(x: number, y: number): void { this.ripples.push({ x, y, life: 1 }); }

  update(dt: number): void {
    this.clock += dt;
    this.stars.forEach((star) => {
      star.y += (MeteorScene.LAYER_SPEED[star.layer] as number) * dt;
      if (star.y > this.height) { star.y -= this.height; star.x = Math.random() * this.width; }
    });
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const ripple = this.ripples[i] as DomeRipple;
      ripple.life -= dt * 1.1;
      if (ripple.life <= 0) this.ripples.splice(i, 1);
    }
    let diff = this.turretAim - this.turretAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.turretAngle += diff * Math.min(1, dt * 22);
    this.turretHeat = Math.max(0, this.turretHeat - dt * 3);
  }

  draw(game: MeteorTypingGame, input: string): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.drawImage(this.nebula, 0, 0, this.width, this.height);
    this.drawStars();
    const shake = game.effects.shakeOffset();
    ctx.save();
    ctx.translate(shake.x, shake.y);
    this.drawMeteors(game);
    game.effects.drawWorld(ctx);
    ctx.drawImage(this.skyline, 0, this.height - this.skyline.height / this.dpr, this.width, this.skyline.height / this.dpr);
    this.drawCityLights();
    if (game.shields > 0) this.drawDome(game.shields);
    this.drawTurret();
    if (!game.demo) this.drawLabels(game, input);
    ctx.restore();
    ctx.drawImage(this.vignette, 0, 0, this.width, this.height);
    if (!game.demo) this.drawComboGlow(game);
    game.effects.drawOverlay(ctx, this.width, this.height);
    if (!game.demo) this.drawBanner(game);
  }

  private drawStars(): void {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = "lighter";
    const sprite = GlowSprite.of("190,215,255");
    this.stars.forEach((star) => {
      const twinkle = 0.55 + 0.45 * Math.sin(this.clock * (1.5 + star.layer) + star.phase);
      ctx.globalAlpha = twinkle * (0.35 + star.layer * 0.25);
      const s = star.size * (star.layer === 2 ? 5 : 3.5);
      ctx.drawImage(sprite, star.x - s / 2, star.y - s / 2, s, s);
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  private drawMeteors(game: MeteorTypingGame): void {
    const ctx = this.ctx;
    game.meteors.forEach((meteor) => {
      const R = meteor.r * 2.9;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.5 + 0.15 * Math.sin(this.clock * 7 + meteor.glowPhase);
      ctx.drawImage(GlowSprite.of("255,110,40", false), meteor.x - R, meteor.y - R * 0.95, R * 2, R * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.save();
      ctx.translate(meteor.x, meteor.y);
      ctx.rotate(meteor.angle);
      ctx.drawImage(meteor.sprite, -meteor.sprite.width / 2, -meteor.sprite.height / 2);
      ctx.restore();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.7;
      const hot = meteor.r * 1.7;
      ctx.drawImage(GlowSprite.of("255,200,120"), meteor.x - hot / 2, meteor.y + meteor.r * 0.45 - hot / 2, hot, hot);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    });
  }

  private drawCityLights(): void {
    const ctx = this.ctx;
    const top = this.cityTopY();
    ctx.globalCompositeOperation = "lighter";
    const sprite = GlowSprite.of("255,60,60");
    for (let i = 0; i < 9; i++) {
      const blink = Math.sin(this.clock * 2.2 + i * 1.7) > 0.4 ? 1 : 0.15;
      const x = this.width * (0.06 + i * 0.11);
      ctx.globalAlpha = blink * 0.9;
      ctx.drawImage(sprite, x - 7, top + (i % 3) * 9 - 7, 14, 14);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  private drawDome(shields: number): void {
    const ctx = this.ctx;
    const rgb = shields <= 1 ? MeteorColors.DANGER : MeteorColors.SHIELD;
    const strength = 0.4 + 0.6 * shields / MeteorTypingGame.SHIELDS;
    const flicker = shields <= 1 ? 0.6 + 0.4 * Math.sin(this.clock * 18) : 1;
    const cx = this.width / 2;
    const rx = this.domeRadiusX;
    const ry = this.domeRadiusY;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const fill = ctx.createLinearGradient(0, this.height - ry, 0, this.height);
    fill.addColorStop(0, "rgba(" + rgb + "," + (0.16 * strength * flicker).toFixed(3) + ")");
    fill.addColorStop(1, "rgba(" + rgb + ",0)");
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(cx, this.height, rx, ry, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ([[14, 0.12], [5, 0.32], [1.6, 0.9]] as const).forEach(([width, alpha]) => {
      ctx.strokeStyle = "rgba(" + rgb + "," + (alpha * strength * flicker).toFixed(3) + ")";
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.ellipse(cx, this.height, rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    });
    const sweep = (this.clock * 0.35) % 1;
    const start = Math.PI + sweep * Math.PI;
    ctx.strokeStyle = "rgba(255,255,255," + (0.5 * strength).toFixed(3) + ")";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, this.height, rx, ry, 0, start, Math.min(Math.PI * 2, start + 0.18));
    ctx.stroke();
    this.ripples.forEach((ripple) => {
      const t = 1 - ripple.life;
      ctx.strokeStyle = "rgba(" + MeteorColors.SHIELD + "," + (ripple.life * 0.9).toFixed(3) + ")";
      ctx.lineWidth = 3 * ripple.life + 0.5;
      ctx.beginPath();
      ctx.ellipse(ripple.x, ripple.y, 20 + t * 220, 8 + t * 60, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.restore();
  }

  private drawTurret(): void {
    const ctx = this.ctx;
    const x = this.turretX;
    const y = this.turretY;
    const size = this.cityHeight * 0.22;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.turretAngle);
    const barrel = ctx.createLinearGradient(0, -size * 0.3, 0, size * 0.3);
    barrel.addColorStop(0, "#9fb6c4");
    barrel.addColorStop(1, "#3a4b57");
    ctx.fillStyle = barrel;
    ctx.fillRect(0, -size * 0.22, size * 1.9, size * 0.44);
    ctx.fillStyle = "rgba(255,190,120," + (0.25 + this.turretHeat * 0.75).toFixed(3) + ")";
    ctx.fillRect(size * 1.55, -size * 0.24, size * 0.38, size * 0.48);
    ctx.restore();
    const base = ctx.createRadialGradient(x - size * 0.3, y - size * 0.4, size * 0.1, x, y, size * 1.1);
    base.addColorStop(0, "#c9d6de");
    base.addColorStop(1, "#2b3942");
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.arc(x, y, size, Math.PI, Math.PI * 2);
    ctx.lineTo(x + size * 1.3, y + size * 0.6);
    ctx.lineTo(x - size * 1.3, y + size * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.5 + this.turretHeat * 0.5;
    const glow = size * 2.2;
    ctx.drawImage(GlowSprite.of(MeteorColors.SHIELD), x - glow / 2, y - size * 0.4 - glow / 2, glow, glow);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  private drawLabels(game: MeteorTypingGame, input: string): void {
    const ctx = this.ctx;
    const target = game.targetFor(input);
    const typed = input.trimStart();
    ctx.font = "800 " + game.fontPx + "px " + MeteorColors.FONT;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    game.meteors.forEach((meteor) => {
      if (!meteor.labelWidth) meteor.labelWidth = ctx.measureText(meteor.text).width;
      const padX = 12;
      const w = meteor.labelWidth + padX * 2;
      const h = game.fontPx + 14;
      const x = Math.min(this.width - w / 2 - 8, Math.max(w / 2 + 8, meteor.x));
      const y = meteor.y + meteor.r + h / 2 + 6;
      const left = x - w / 2;
      const danger = (this.domeY(meteor.x) - meteor.y) < this.height * 0.2;
      const isTarget = meteor === target;
      ctx.fillStyle = isTarget ? "rgba(40,22,12,0.88)" : "rgba(8,16,22,0.8)";
      MeteorScene.roundRect(ctx, left, y - h / 2, w, h, h / 2);
      ctx.fill();
      ctx.lineWidth = isTarget ? 2.5 : 1.5;
      if (danger) ctx.strokeStyle = "rgba(255,90,90," + (0.55 + 0.45 * Math.sin(this.clock * 12)).toFixed(3) + ")";
      else ctx.strokeStyle = isTarget ? "#D97B4F" : "rgba(255,255,255,0.28)";
      ctx.stroke();
      const matched = isTarget ? MeteorScene.matchedPrefix(meteor.text, typed) : "";
      const textX = left + padX;
      if (matched) {
        ctx.fillStyle = "#FFB48A";
        ctx.fillText(matched, textX, y + 1);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(meteor.text.slice(matched.length), textX + ctx.measureText(matched).width, y + 1);
      } else {
        ctx.fillStyle = danger ? "#ffd0d0" : "#ffffff";
        ctx.fillText(meteor.text, textX, y + 1);
      }
      if (isTarget) this.drawReticle(meteor);
    });
  }

  private drawReticle(meteor: Meteor): void {
    const ctx = this.ctx;
    const r = meteor.r + 10 + Math.sin(this.clock * 8) * 2;
    ctx.save();
    ctx.translate(meteor.x, meteor.y);
    ctx.rotate(this.clock * 1.8);
    ctx.strokeStyle = "rgba(255,170,110,0.9)";
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, r, i * Math.PI / 2 + 0.25, i * Math.PI / 2 + 1.1);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawComboGlow(game: MeteorTypingGame): void {
    const level = game.multiplier;
    if (level <= 1) return;
    const ctx = this.ctx;
    const rgb = MeteorColors.combo(level);
    const pulse = 0.75 + 0.25 * Math.sin(this.clock * 5);
    ctx.globalCompositeOperation = "lighter";
    const edge = Math.min(this.width, this.height) * 0.18;
    const alpha = (0.05 + level * 0.035) * pulse;
    ([["left", 0], ["right", this.width]] as const).forEach(([, x]) => {
      const gradient = ctx.createLinearGradient(x, 0, x === 0 ? edge : this.width - edge, 0);
      gradient.addColorStop(0, "rgba(" + rgb + "," + alpha.toFixed(3) + ")");
      gradient.addColorStop(1, "rgba(" + rgb + ",0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(x === 0 ? 0 : this.width - edge, 0, edge, this.height);
    });
    ctx.globalCompositeOperation = "source-over";
  }

  private drawBanner(game: MeteorTypingGame): void {
    const ctx = this.ctx;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (game.countdown > 0) {
      const number = Math.ceil(game.countdown);
      const t = number - game.countdown;
      const scale = 1.6 - Math.min(0.6, t * 1.4);
      ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
      ctx.font = "800 " + Math.round(120 * scale) + "px " + MeteorColors.FONT;
      ctx.lineWidth = 8;
      ctx.strokeStyle = "rgba(6,10,16,0.8)";
      ctx.strokeText(String(number), this.width / 2, this.height * 0.42);
      ctx.fillStyle = "#FFB48A";
      ctx.fillText(String(number), this.width / 2, this.height * 0.42);
      ctx.globalAlpha = 1;
      return;
    }
    const banner = game.banner;
    if (!banner) return;
    const t = 1 - banner.life / MeteorTypingGame.BANNER_SECONDS;
    const scale = t < 0.12 ? 0.6 + t / 0.12 * 0.5 : 1.1 - Math.min(0.1, t - 0.12);
    ctx.globalAlpha = Math.min(1, banner.life * 2.4);
    const y = this.height * 0.3;
    const sweep = ctx.createLinearGradient(0, y, this.width, y);
    sweep.addColorStop(0, "rgba(" + banner.rgb + ",0)");
    sweep.addColorStop(0.5, "rgba(" + banner.rgb + ",0.22)");
    sweep.addColorStop(1, "rgba(" + banner.rgb + ",0)");
    ctx.fillStyle = sweep;
    ctx.fillRect(0, y - 46, this.width, 92);
    ctx.font = "800 " + Math.round(54 * scale) + "px " + MeteorColors.FONT;
    ctx.lineWidth = 7;
    ctx.strokeStyle = "rgba(6,10,16,0.85)";
    ctx.strokeText(banner.text, this.width / 2, y - 6);
    ctx.fillStyle = "rgb(" + banner.rgb + ")";
    ctx.fillText(banner.text, this.width / 2, y - 6);
    if (banner.sub) {
      ctx.font = "800 20px " + MeteorColors.FONT;
      ctx.fillStyle = "#ffffff";
      ctx.fillText(banner.sub, this.width / 2, y + 32);
    }
    ctx.globalAlpha = 1;
  }

  static matchedPrefix(text: string, typed: string): string {
    let length = 0;
    while (length < typed.length && length < text.length && text[length] === typed[length]) length++;
    return text.slice(0, length);
  }

  static roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  private makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * this.dpr);
    canvas.height = Math.round(height * this.dpr);
    const g = canvas.getContext("2d") as CanvasRenderingContext2D;
    g.scale(this.dpr, this.dpr);
    return [canvas, g];
  }

  private paintNebula(): void {
    const [canvas, g] = this.makeCanvas(this.width, this.height);
    const sky = g.createLinearGradient(0, 0, 0, this.height);
    sky.addColorStop(0, "#050914");
    sky.addColorStop(0.6, "#0b1428");
    sky.addColorStop(1, "#1a1830");
    g.fillStyle = sky;
    g.fillRect(0, 0, this.width, this.height);
    const clouds: readonly [number, number, number, string][] = [
      [0.2, 0.25, 0.45, "70,60,150"], [0.78, 0.18, 0.4, "30,110,140"], [0.55, 0.55, 0.5, "120,50,110"], [0.1, 0.7, 0.35, "40,80,150"], [0.9, 0.62, 0.3, "150,70,60"]
    ];
    clouds.forEach(([fx, fy, fr, rgb]) => {
      const r = fr * Math.max(this.width, this.height);
      const blob = g.createRadialGradient(fx * this.width, fy * this.height, 0, fx * this.width, fy * this.height, r);
      blob.addColorStop(0, "rgba(" + rgb + ",0.32)");
      blob.addColorStop(0.5, "rgba(" + rgb + ",0.1)");
      blob.addColorStop(1, "rgba(" + rgb + ",0)");
      g.fillStyle = blob;
      g.fillRect(0, 0, this.width, this.height);
    });
    for (let i = 0; i < 260; i++) {
      g.fillStyle = "rgba(220,230,255," + MeteorRandom.range(0.15, 0.5).toFixed(2) + ")";
      g.fillRect(Math.random() * this.width, Math.random() * this.height * 0.85, 1, 1);
    }
    this.nebula = canvas;
  }

  private paintSkyline(): void {
    const height = this.cityHeight + 20;
    const [canvas, g] = this.makeCanvas(this.width, height);
    const layers: readonly [number, string, string, number][] = [[0.75, "#16243a", "#0e1828", 0.18], [1, "#0c1626", "#060c16", 0.38]];
    layers.forEach(([scale, top, bottom, lit]) => {
      let x = -10;
      while (x < this.width + 10) {
        const w = MeteorRandom.range(26, 74) * scale;
        const h = this.cityHeight * MeteorRandom.range(0.32, 1) * scale;
        const y = height - h;
        const body = g.createLinearGradient(0, y, 0, height);
        body.addColorStop(0, top);
        body.addColorStop(1, bottom);
        g.fillStyle = body;
        g.fillRect(x, y, w - 3, h);
        for (let wy = y + 6; wy < height - 6; wy += 9) {
          for (let wx = x + 5; wx < x + w - 8; wx += 8) {
            if (Math.random() > lit) continue;
            g.fillStyle = Math.random() < 0.8 ? "rgba(255,210,130,0.85)" : "rgba(150,220,255,0.8)";
            g.fillRect(wx, wy, 3, 4);
          }
        }
        x += w;
      }
    });
    const haze = g.createLinearGradient(0, 0, 0, height);
    haze.addColorStop(0, "rgba(90,210,255,0)");
    haze.addColorStop(1, "rgba(90,160,255,0.12)");
    g.fillStyle = haze;
    g.fillRect(0, 0, this.width, height);
    this.skyline = canvas;
  }

  private paintVignette(): void {
    const [canvas, g] = this.makeCanvas(this.width, this.height);
    const r = Math.hypot(this.width, this.height) / 2;
    const shade = g.createRadialGradient(this.width / 2, this.height * 0.45, r * 0.45, this.width / 2, this.height * 0.45, r);
    shade.addColorStop(0, "rgba(0,0,0,0)");
    shade.addColorStop(1, "rgba(0,0,0,0.55)");
    g.fillStyle = shade;
    g.fillRect(0, 0, this.width, this.height);
    this.vignette = canvas;
  }

  private seedStars(): void {
    this.stars.length = 0;
    const count = Math.round(this.width * this.height / 9000);
    for (let i = 0; i < count; i++) {
      const layer = i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0;
      this.stars.push({ x: Math.random() * this.width, y: Math.random() * this.height, size: MeteorRandom.range(0.8, 1.8) + layer * 0.5, layer, phase: MeteorRandom.angle() });
    }
  }
}

interface MeteorBanner { text: string; sub: string; rgb: string; life: number }

abstract class MeteorTypingGame {
  static readonly SHIELDS = 5;
  static readonly COUNTDOWN = 3;
  static readonly BANNER_SECONDS = 1.6;
  static readonly OVER_SECONDS = 2.4;
  static readonly COMBO_STEP = 5;
  static readonly MAX_MULTIPLIER = 5;
  static readonly RECENT = 14;

  readonly meteors: Meteor[] = [];
  readonly effects = new MeteorEffects();
  score = 0;
  combo = 0;
  bestCombo = 0;
  shields = MeteorTypingGame.SHIELDS;
  level = 1;
  elapsed = 0;
  countdown: number;
  over = false;
  banner: MeteorBanner | null = null;
  private correctKeys = 0;
  private wrongKeys = 0;
  private typingSeconds = 0;
  private typingSince: number | null = null;
  private destroyed = 0;
  private spawnTimer = 0.4;
  private overTimer = 0;
  private reported = false;
  private readonly recent: string[] = [];

  abstract readonly fontPx: number;
  abstract readonly levelSeconds: number;
  protected abstract spawnGap(level: number): number;
  protected abstract fallSeconds(level: number): number;
  protected abstract maxOnScreen(level: number): number;
  protected abstract radiusRange(): readonly [number, number];
  protected abstract pool(): readonly string[];
  abstract spaceSubmits(): boolean;

  constructor(readonly spec: MeteorModeSpec, protected readonly scene: MeteorScene, private readonly hooks: MeteorGameHooks, readonly demo = false) {
    this.countdown = demo ? 0 : MeteorTypingGame.COUNTDOWN;
  }

  get multiplier(): number {
    return Math.min(MeteorTypingGame.MAX_MULTIPLIER, 1 + Math.floor(this.combo / MeteorTypingGame.COMBO_STEP));
  }

  get kpm(): number { return this.typingSeconds > 0.5 ? Math.round(this.correctKeys / (this.typingSeconds / 60)) : 0; }

  noteInput(hasText: boolean): void {
    if (this.demo || this.over || this.countdown > 0) return;
    if (hasText && this.typingSince === null) this.typingSince = this.elapsed;
    else if (!hasText) this.closeTyping();
  }

  private closeTyping(): void {
    if (this.typingSince === null) return;
    this.typingSeconds += Math.max(0, this.elapsed - this.typingSince);
    this.typingSince = null;
  }

  get accuracy(): number {
    const total = this.correctKeys + this.wrongKeys;
    return total ? Math.round(this.correctKeys / total * 1000) / 10 : 100;
  }

  result(): MeteorRoundResult {
    return { score: this.score, kpm: this.kpm, accuracy: this.accuracy, level: this.level, destroyed: this.destroyed, seconds: Math.round(this.elapsed), bestCombo: this.bestCombo };
  }

  update(dt: number): void {
    this.effects.update(dt);
    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
    }
    if (this.countdown > 0) {
      this.countdown = Math.max(0, this.countdown - dt);
      return;
    }
    if (this.over) {
      this.overTimer -= dt;
      if (this.overTimer <= 0 && !this.reported) {
        this.reported = true;
        this.hooks.ended(this.result());
      }
      return;
    }
    this.elapsed += dt;
    this.advanceLevel();
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      if (this.meteors.length < this.maxOnScreen(this.level)) {
        this.spawn();
        this.spawnTimer = this.spawnGap(this.level) * MeteorRandom.range(0.8, 1.2);
      } else this.spawnTimer = 0.3;
    }
    this.meteors.forEach((meteor) => {
      meteor.move(dt, this.scene.width);
      this.effects.trail(meteor, dt);
      if (this.demo && meteor.y > this.scene.height * MeteorRandom.range(0.35, 0.6)) this.destroy(meteor);
      else if (meteor.y + meteor.r * 0.6 >= this.groundAt(meteor.x)) this.strikeCity(meteor);
    });
    for (let i = this.meteors.length - 1; i >= 0; i--) if (!(this.meteors[i] as Meteor).alive) this.meteors.splice(i, 1);
  }

  submit(raw: string): MeteorSubmitOutcome {
    const text = raw.trim();
    if (!text || this.countdown > 0 || this.over) return "empty";
    this.closeTyping();
    const target = this.meteors.filter((meteor) => meteor.alive && meteor.text === text).sort((a, b) => b.y - a.y)[0];
    if (!target) {
      this.wrongKeys += KeystrokeCounter.ofText(text);
      if (this.combo >= MeteorTypingGame.COMBO_STEP) this.effects.floatText(this.scene.width / 2, this.scene.turretY - 70, "콤보 끊김", MeteorColors.DANGER, 26);
      this.combo = 0;
      this.hooks.changed();
      return "miss";
    }
    const before = this.multiplier;
    this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const multiplier = this.multiplier;
    const gained = target.keys * multiplier;
    this.score += gained;
    this.correctKeys += target.keys;
    this.destroyed++;
    this.destroy(target);
    this.effects.floatText(target.x, target.y - target.r - 14, "+" + gained + (multiplier > 1 ? "  ×" + multiplier : ""), MeteorColors.combo(multiplier), 24 + multiplier * 3);
    if (multiplier > before) this.showBanner("콤보 ×" + multiplier, this.combo + "연속 명중!", MeteorColors.combo(multiplier));
    this.hooks.changed();
    return "hit";
  }

  targetFor(input: string): Meteor | null {
    const typed = input.trimStart();
    if (!typed) return null;
    let best: Meteor | null = null;
    let bestLength = 0;
    this.meteors.forEach((meteor) => {
      const length = MeteorScene.matchedPrefix(meteor.text, typed).length;
      if (length === 0) return;
      if (length > bestLength || (length === bestLength && best && meteor.y > best.y)) { best = meteor; bestLength = length; }
    });
    return best;
  }

  private groundAt(x: number): number {
    return this.shields > 0 ? this.scene.domeY(x) : this.scene.cityTopY();
  }

  private destroy(meteor: Meteor): void {
    meteor.alive = false;
    this.scene.aim(meteor.x, meteor.y);
    const muzzle = this.scene.muzzle();
    const rgb = this.demo ? MeteorColors.SHIELD : MeteorColors.combo(this.multiplier);
    this.effects.beam(muzzle.x, muzzle.y, meteor.x, meteor.y, rgb);
    this.effects.explode(meteor.x, meteor.y, meteor.r, rgb);
  }

  private strikeCity(meteor: Meteor): void {
    meteor.alive = false;
    const y = this.groundAt(meteor.x);
    this.effects.impact(meteor.x, y, meteor.r);
    this.scene.ripple(meteor.x, y);
    this.shields = Math.max(0, this.shields - 1);
    if (this.shields === 0) {
      this.over = true;
      this.overTimer = MeteorTypingGame.OVER_SECONDS;
      this.effects.cityBlast(this.scene.width, this.scene.cityTopY());
      this.meteors.forEach((other) => { if (other.alive) { other.alive = false; this.effects.explode(other.x, other.y, other.r, MeteorColors.DANGER); } });
    } else if (this.shields === 1) this.showBanner("방어막 위험!", "마지막 방어막이에요", MeteorColors.DANGER);
    this.hooks.changed();
  }

  private advanceLevel(): void {
    const level = 1 + Math.floor(this.elapsed / this.levelSeconds);
    if (level <= this.level) return;
    this.level = level;
    this.showBanner("LEVEL " + level, "운석이 더 빨라져요", "255,214,120");
    this.effects.flash("255,214,120", 0.12);
    this.hooks.changed();
  }

  private showBanner(text: string, sub: string, rgb: string): void {
    if (this.demo) return;
    this.banner = { text, sub, rgb, life: MeteorTypingGame.BANNER_SECONDS };
  }

  private pickText(): string {
    const onScreen = new Set(this.meteors.map((meteor) => meteor.text));
    const list = this.pool();
    for (let tries = 0; tries < 20; tries++) {
      const text = MeteorRandom.pick(list);
      if (onScreen.has(text) || this.recent.includes(text)) continue;
      this.remember(text);
      return text;
    }
    const text = MeteorRandom.pick(list);
    this.remember(text);
    return text;
  }

  private remember(text: string): void {
    this.recent.push(text);
    if (this.recent.length > MeteorTypingGame.RECENT) this.recent.shift();
  }

  private spawn(): void {
    const text = this.pickText();
    const [minR, maxR] = this.radiusRange();
    const r = MeteorRandom.range(minR, maxR);
    const width = this.scene.width;
    const halfLabel = Math.min(width * 0.45, text.length * this.fontPx * (this.spec.language === "ko" ? 0.55 : 0.32) + 20);
    const margin = Math.max(r + 12, halfLabel);
    let x = MeteorRandom.range(margin, width - margin);
    for (let tries = 0; tries < 10; tries++) {
      const crowded = this.meteors.some((meteor) => meteor.y < this.scene.height * 0.3 && Math.abs(meteor.x - x) < halfLabel + (meteor.labelWidth / 2 || 60) + 10);
      if (!crowded) break;
      x = MeteorRandom.range(margin, width - margin);
    }
    const top = this.demo ? 0 : this.scene.skyTop;
    const distance = this.scene.domeY(x) - top + r;
    const vy = distance / this.fallSeconds(this.level) * MeteorRandom.range(0.9, 1.1);
    const vx = MeteorRandom.range(-1, 1) * vy * 0.08;
    this.meteors.push(new Meteor(text, x, top - r, r, vx, vy));
  }
}

class WordMeteorMode extends MeteorTypingGame {
  static readonly LEVEL_SECONDS = 18;
  readonly fontPx = 22;
  readonly levelSeconds = WordMeteorMode.LEVEL_SECONDS;
  protected spawnGap(level: number): number { return Math.max(0.42, 1.9 * Math.pow(0.86, level - 1)); }
  protected fallSeconds(level: number): number { return Math.max(3.2, 10.5 * Math.pow(0.9, level - 1)); }
  protected maxOnScreen(level: number): number { return Math.min(12, 3 + level); }
  protected radiusRange(): readonly [number, number] { return [16, 25]; }
  protected pool(): readonly string[] { return this.spec.language === "ko" ? MeteorWordBank.KO_WORDS : MeteorWordBank.EN_WORDS; }
  spaceSubmits(): boolean { return this.spec.language === "en"; }
}

class SentenceMeteorMode extends MeteorTypingGame {
  static readonly PERIOD = /\./g;
  static readonly KO_LINES: readonly string[] = SentenceMeteorMode.withoutPeriods(MeteorWordBank.KO_LINES);
  static readonly EN_LINES: readonly string[] = SentenceMeteorMode.withoutPeriods(MeteorWordBank.EN_LINES);
  static readonly LEVEL_SECONDS = 20;
  readonly fontPx = 20;
  readonly levelSeconds = SentenceMeteorMode.LEVEL_SECONDS;
  protected spawnGap(level: number): number { return Math.max(2.2, 6 * Math.pow(0.91, level - 1)); }
  protected fallSeconds(level: number): number { return Math.max(9, 24 * Math.pow(0.93, level - 1)); }
  protected maxOnScreen(level: number): number { return Math.min(5, 2 + Math.floor(level / 3)); }
  protected radiusRange(): readonly [number, number] { return [24, 33]; }
  protected pool(): readonly string[] { return this.spec.language === "ko" ? SentenceMeteorMode.KO_LINES : SentenceMeteorMode.EN_LINES; }
  spaceSubmits(): boolean { return false; }

  static withoutPeriods(lines: readonly string[]): string[] {
    return Array.from(new Set(lines.map((line) => line.replace(SentenceMeteorMode.PERIOD, "").replace(/\s+/g, " ").trim()).filter((line) => line.length > 0)));
  }
}

class MeteorGameFactory {
  static levelSeconds(kind: MeteorKind): number { return kind === "word" ? WordMeteorMode.LEVEL_SECONDS : SentenceMeteorMode.LEVEL_SECONDS; }

  static create(spec: MeteorModeSpec, scene: MeteorScene, hooks: MeteorGameHooks, demo = false): MeteorTypingGame {
    return spec.kind === "word" ? new WordMeteorMode(spec, scene, hooks, demo) : new SentenceMeteorMode(spec, scene, hooks, demo);
  }
}

class MeteorRecordBook {
  readonly world: WorldRecordHandle | null;
  private readonly sync: { push(): void } | null;
  private readonly listeners: (() => void)[] = [];

  constructor(readonly spec: MeteorModeSpec) {
    const factory = window.WorldRecord;
    this.world = factory ? factory(spec.recordName, { lower: false, format: (value) => MeteorRecordBook.points(value) }) : null;
    if (this.world) {
      this.world.onChange(() => this.notify());
      void this.world.load();
    }
    this.sync = factory && factory.syncBest && factory.betterOf
      ? factory.syncBest(spec.recordName, { storageKey: spec.storageKey, merge: factory.betterOf((raw) => MeteorRecordBook.parse(raw)?.score ?? null, false), onApply: () => this.notify() })
      : null;
  }

  static points(value: number): string { return Math.round(value).toLocaleString("ko-KR") + "점"; }

  static parse(raw: string | null): MeteorBest | null {
    if (!raw) return null;
    try {
      const value = JSON.parse(raw) as Partial<MeteorBest>;
      if (typeof value.score !== "number" || !isFinite(value.score)) return null;
      return { score: value.score, kpm: Number(value.kpm) || 0, accuracy: Number(value.accuracy) || 0, level: Number(value.level) || 1 };
    } catch { return null; }
  }

  onChange(listener: () => void): void { this.listeners.push(listener); }

  private notify(): void { this.listeners.forEach((listener) => listener()); }

  best(): MeteorBest | null {
    try { return MeteorRecordBook.parse(localStorage.getItem(this.spec.storageKey)); } catch { return null; }
  }

  offer(result: MeteorRoundResult): boolean {
    const best = this.best();
    const improved = result.score > 0 && (!best || result.score > best.score);
    if (improved) {
      const record: MeteorBest = { score: result.score, kpm: result.kpm, accuracy: result.accuracy, level: result.level };
      try { localStorage.setItem(this.spec.storageKey, JSON.stringify(record)); } catch { }
      if (this.sync) this.sync.push();
    }
    if (this.world && result.score > 0) this.world.prompt(result.score);
    return improved;
  }
}

class MeteorRecordTiles {
  constructor(private readonly ids: { best: string; bestSub: string; cls: string; clsWho: string; world: string; worldWho: string }) {}

  render(book: MeteorRecordBook): void {
    const best = book.best();
    TypingDom.byId(this.ids.best).textContent = best ? MeteorRecordBook.points(best.score) : "-";
    TypingDom.byId(this.ids.bestSub).textContent = best ? best.kpm + "타 · " + best.accuracy.toFixed(1) + "% · LV " + best.level : "아직 기록 없음";
    const world = book.world;
    TypingDom.byId(this.ids.world).textContent = world && world.rec ? world.text() : "-";
    TypingDom.byId(this.ids.worldWho).textContent = world && world.rec ? world.who() : world && !world.loaded ? "불러오는 중…" : "아직 기록 없음";
    const cls = world ? world.cls : null;
    if (!cls) {
      TypingDom.byId(this.ids.cls).textContent = "-";
      TypingDom.byId(this.ids.clsWho).textContent = "반 링크로 들어오면 보여요";
      return;
    }
    TypingDom.byId(this.ids.cls).textContent = cls.rec ? cls.text() : "-";
    TypingDom.byId(this.ids.clsWho).textContent = cls.rec ? cls.who() : cls.loaded ? "아직 기록 없음" : "불러오는 중…";
  }
}

class MeteorHud {
  private readonly score = TypingDom.byId("meteorScore");
  private readonly combo = TypingDom.byId("meteorCombo");
  private readonly level = TypingDom.byId("meteorLevel");
  private readonly kpm = TypingDom.byId("meteorKpm");
  private readonly shields = TypingDom.byId("meteorShields");
  private shown = "";

  render(game: MeteorTypingGame): void {
    const key = [game.score, game.combo, game.level, game.shields, game.kpm].join("|");
    if (key === this.shown) return;
    this.shown = key;
    this.score.textContent = game.score.toLocaleString("ko-KR");
    this.combo.textContent = game.combo + " ×" + game.multiplier;
    this.combo.style.color = game.multiplier > 1 ? "rgb(" + MeteorColors.combo(game.multiplier) + ")" : "";
    this.level.textContent = String(game.level);
    this.kpm.textContent = String(game.kpm);
    this.shields.textContent = "";
    for (let i = 0; i < MeteorTypingGame.SHIELDS; i++) this.shields.appendChild(TypingDom.make("i", i < game.shields ? "on" : ""));
  }
}

class MeteorArcade {
  private static readonly PAUSE_ARM_MS = 250;
  private readonly startScreen = new TypingScreen(TypingDom.byId("meteorStart"));
  private readonly playScreen = new TypingScreen(TypingDom.byId("meteorPlay"));
  private readonly resultScreen = new TypingScreen(TypingDom.byId("meteorResult"));
  private readonly pauseLayer = new TypingScreen(TypingDom.byId("meteorPause"));
  private readonly input = TypingDom.byId<HTMLInputElement>("meteorInput");
  private readonly inputRow = TypingDom.byId("meteorInputRow");
  private readonly scene = new MeteorScene(TypingDom.byId<HTMLCanvasElement>("meteorCanvas"));
  private readonly hud = new MeteorHud();
  private readonly startTiles = new MeteorRecordTiles({ best: "meteorStartBest", bestSub: "meteorStartBestSub", cls: "meteorStartCls", clsWho: "meteorStartClsWho", world: "meteorStartWorld", worldWho: "meteorStartWorldWho" });
  private readonly resultTiles = new MeteorRecordTiles({ best: "meteorResBest", bestSub: "meteorResBestSub", cls: "meteorResCls", clsWho: "meteorResClsWho", world: "meteorResWorld", worldWho: "meteorResWorldWho" });
  private readonly books = new Map<string, MeteorRecordBook>();
  private kind: MeteorKind = "word";
  private language: TypingLanguage = "ko";
  private game: MeteorTypingGame | null = null;
  private frame = 0;
  private last = 0;
  private paused = false;
  private pauseArmedAt = 0;
  private composing = false;
  private enterPending = false;

  constructor(private readonly hooks: { back(): void }) {
    this.bind();
  }

  private get spec(): MeteorModeSpec { return MeteorModeSpec.of(this.kind, this.language); }

  private book(spec = this.spec): MeteorRecordBook {
    let book = this.books.get(spec.key);
    if (!book) {
      book = new MeteorRecordBook(spec);
      book.onChange(() => this.renderRecords());
      this.books.set(spec.key, book);
    }
    return book;
  }

  open(kind: MeteorKind): void {
    this.kind = kind;
    this.playScreen.show();
    this.resultScreen.hide();
    this.pauseLayer.hide();
    this.startDemo();
    this.renderStart();
    this.startScreen.show();
    this.runLoop();
  }

  close(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.game = null;
    [this.startScreen, this.playScreen, this.resultScreen, this.pauseLayer].forEach((screen) => screen.hide());
  }

  private bind(): void {
    document.querySelectorAll<HTMLElement>("[data-meteor-lang]").forEach((tab) => tab.addEventListener("click", () => {
      this.language = tab.dataset.meteorLang === "en" ? "en" : "ko";
      this.renderStart();
    }));
    TypingDom.byId("meteorGo").addEventListener("click", () => this.startRound());
    TypingDom.byId("meteorAgain").addEventListener("click", () => this.startRound());
    TypingDom.byId("meteorToStart").addEventListener("click", () => this.backToStart());
    TypingDom.byId("meteorResume").addEventListener("click", () => this.setPaused(false));
    TypingDom.byId("meteorQuit").addEventListener("click", () => this.backToStart());
    this.input.addEventListener("input", () => this.game?.noteInput(this.input.value.trim().length > 0));
    window.addEventListener("resize", () => this.measureSky());
    document.querySelectorAll<HTMLElement>("[data-meteor-back]").forEach((button) => button.addEventListener("click", () => { this.close(); this.hooks.back(); }));
    TypingDom.byId("meteorCanvas").addEventListener("pointerdown", () => this.focusInput());
    this.input.addEventListener("compositionstart", () => { this.composing = true; });
    this.input.addEventListener("compositionend", () => {
      this.composing = false;
      if (this.enterPending) { this.enterPending = false; this.submit(); }
    });
    this.input.addEventListener("keydown", (event) => this.keydown(event));
    this.input.addEventListener("paste", (event) => event.preventDefault());
    this.input.addEventListener("drop", (event) => event.preventDefault());
    window.addEventListener("blur", () => { if (this.isPlaying()) this.setPaused(true); });
    document.addEventListener("keydown", (event) => this.pauseKey(event));
  }

  private keydown(event: KeyboardEvent): void {
    if (event.key === "Escape") return;
    const game = this.game;
    if (!game || game.demo) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (event.isComposing || this.composing) { this.enterPending = true; return; }
      this.submit();
      return;
    }
    if (event.key === " " && game.spaceSubmits() && !event.isComposing) {
      event.preventDefault();
      this.submit();
    }
  }

  private pauseKey(event: KeyboardEvent): void {
    const game = this.game;
    if (!game || game.demo || game.over || this.playScreen.element.hidden || event.repeat) return;
    if (!this.paused) {
      if (event.key === "Escape") { event.preventDefault(); this.setPaused(true); }
      return;
    }
    if (event.isComposing || performance.now() < this.pauseArmedAt) return;
    if (event.key === "Enter") { event.preventDefault(); this.setPaused(false); }
    else if (event.key === "Escape") { event.preventDefault(); this.backToStart(); }
  }

  private measureSky(): void {
    const hud = TypingDom.byId("meteorHud");
    this.scene.skyTop = hud.hidden ? 0 : Math.ceil(hud.getBoundingClientRect().bottom) + 4;
  }

  private isPlaying(): boolean {
    return !!this.game && !this.game.demo && !this.game.over && !this.paused && !this.playScreen.element.hidden;
  }

  private focusInput(): void {
    if (this.game && !this.game.demo && !this.paused) this.input.focus({ preventScroll: true });
  }

  private submit(): void {
    const game = this.game;
    if (!game || game.demo || this.paused) return;
    const outcome = game.submit(this.input.value);
    if (outcome === "empty") return;
    this.input.value = "";
    this.inputRow.classList.remove("hit", "miss");
    void this.inputRow.offsetWidth;
    this.inputRow.classList.add(outcome);
  }

  private setPaused(paused: boolean): void {
    if (!this.game || this.game.demo) return;
    this.paused = paused;
    if (paused) {
      this.pauseArmedAt = performance.now() + MeteorArcade.PAUSE_ARM_MS;
      this.input.blur();
      this.pauseLayer.show();
    } else { this.pauseLayer.hide(); this.last = performance.now(); this.focusInput(); }
  }

  private startDemo(): void {
    this.game = MeteorGameFactory.create(this.spec, this.scene, { changed: () => undefined, ended: () => undefined }, true);
    this.paused = false;
    this.inputRow.hidden = true;
    TypingDom.byId("meteorHud").hidden = true;
    this.measureSky();
  }

  private startRound(): void {
    const spec = this.spec;
    this.game = MeteorGameFactory.create(spec, this.scene, { changed: () => this.renderHud(), ended: (result) => this.finish(spec, result) });
    this.paused = false;
    this.startScreen.hide();
    this.resultScreen.hide();
    this.pauseLayer.hide();
    this.inputRow.hidden = false;
    TypingDom.byId("meteorHud").hidden = false;
    this.measureSky();
    TypingDom.byId("meteorModeTag").textContent = spec.title + " · " + TypingLanguageLabel.NAMES[spec.language];
    this.input.value = "";
    this.renderHud();
    this.last = performance.now();
    this.focusInput();
    this.runLoop();
  }

  private backToStart(): void {
    this.resultScreen.hide();
    this.pauseLayer.hide();
    this.startDemo();
    this.renderStart();
    this.startScreen.show();
  }

  private finish(spec: MeteorModeSpec, result: MeteorRoundResult): void {
    const book = this.book(spec);
    const improved = book.offer(result);
    TypingDom.byId("meteorResTitle").textContent = spec.title + " · " + TypingLanguageLabel.NAMES[spec.language];
    TypingDom.byId("meteorResNew").hidden = !improved;
    TypingDom.byId("meteorResScore").textContent = MeteorRecordBook.points(result.score);
    TypingDom.byId("meteorResKpm").textContent = result.kpm + "타";
    TypingDom.byId("meteorResAccuracy").textContent = result.accuracy.toFixed(1) + "%";
    TypingDom.byId("meteorResLevel").textContent = "LV " + result.level;
    TypingDom.byId("meteorResMsg").textContent = "운석 " + result.destroyed + "개 격추 · 최대 콤보 " + result.bestCombo + " · " + Math.floor(result.seconds / 60) + "분 " + (result.seconds % 60) + "초 버텼어요.";
    this.resultTiles.render(book);
    this.inputRow.hidden = true;
    this.input.blur();
    this.resultScreen.show();
  }

  private renderStart(): void {
    const spec = this.spec;
    TypingDom.byId("meteorStartTitle").textContent = spec.title;
    document.querySelectorAll<HTMLElement>("[data-meteor-lang]").forEach((tab) => tab.classList.toggle("on", tab.dataset.meteorLang === this.language));
    const sentence = this.kind === "sentence";
    TypingDom.byId("meteorRuleWhat").textContent = sentence ? "속담과 짧은 문장이 적힌 운석이 내려와요. 문장을 띄어쓰기까지 똑같이 치고 Enter 를 누르면 레이저가 운석을 부숩니다." : "낱말이 적힌 운석이 내려와요. 낱말을 치고 Enter 를 누르면 레이저가 운석을 부숩니다(영어는 띄어쓰기로도 쏠 수 있어요).";
    TypingDom.byId("meteorKeySpace").hidden = sentence;
    TypingDom.byId("meteorRuleLevel").textContent = MeteorGameFactory.levelSeconds(this.kind) + "초마다 레벨이 올라 운석이 더 빠르고 많아져요.";
    this.renderRecords();
  }

  private renderRecords(): void {
    const book = this.book();
    this.startTiles.render(book);
    if (!this.resultScreen.element.hidden) this.resultTiles.render(book);
  }

  private renderHud(): void {
    if (this.game && !this.game.demo) this.hud.render(this.game);
  }

  private runLoop(): void {
    if (this.frame) return;
    this.last = performance.now();
    const tick = (now: number): void => {
      this.frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      const game = this.game;
      if (!game) return;
      if (!this.paused) {
        game.update(dt);
        this.scene.update(dt);
        if (!game.demo) this.renderHud();
      }
      this.scene.draw(game, this.input.value);
    };
    this.frame = requestAnimationFrame(tick);
  }
}
