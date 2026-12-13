"use strict";
class MeteorModeSpec {
    constructor(kind, language, key) {
        this.kind = kind;
        this.language = language;
        this.key = key;
    }
    get recordName() { return "typing" + this.key; }
    get storageKey() { return "typingmeteor_" + this.key + "_best_v1"; }
    get title() { return this.kind === "word" ? "낱말 운석" : "짧은 글 운석"; }
    static of(kind, language) {
        return MeteorModeSpec.ALL.find((spec) => spec.kind === kind && spec.language === language);
    }
}
MeteorModeSpec.ALL = [
    new MeteorModeSpec("word", "ko", "wordko"),
    new MeteorModeSpec("word", "en", "wordeng"),
    new MeteorModeSpec("sentence", "ko", "sentko"),
    new MeteorModeSpec("sentence", "en", "senteng")
];
class MeteorRandom {
    static range(min, max) { return min + Math.random() * (max - min); }
    static pick(list) { return list[Math.floor(Math.random() * list.length)]; }
    static angle() { return Math.random() * Math.PI * 2; }
}
class MeteorColors {
    static combo(multiplier) {
        return MeteorColors.COMBO[Math.min(MeteorColors.COMBO.length, Math.max(1, multiplier)) - 1];
    }
}
MeteorColors.FIRE = ["255,170,70", "255,110,40", "255,215,140"];
MeteorColors.SHIELD = "90,210,255";
MeteorColors.DANGER = "255,80,80";
MeteorColors.COMBO = ["255,150,60", "255,205,80", "90,225,255", "190,130,255", "255,140,210"];
MeteorColors.FONT = '"Nanum Gothic", "Malgun Gothic", sans-serif';
class GlowSprite {
    static of(rgb, hot = true) {
        const key = rgb + (hot ? "!" : "");
        const cached = GlowSprite.cache.get(key);
        if (cached)
            return cached;
        const sprite = document.createElement("canvas");
        sprite.width = sprite.height = GlowSprite.SIZE;
        const g = sprite.getContext("2d");
        const half = GlowSprite.SIZE / 2;
        const gradient = g.createRadialGradient(half, half, 0, half, half, half);
        if (hot)
            gradient.addColorStop(0, "rgba(255,255,240,1)");
        gradient.addColorStop(hot ? 0.16 : 0, "rgba(" + rgb + ",0.95)");
        gradient.addColorStop(0.45, "rgba(" + rgb + ",0.32)");
        gradient.addColorStop(1, "rgba(" + rgb + ",0)");
        g.fillStyle = gradient;
        g.fillRect(0, 0, GlowSprite.SIZE, GlowSprite.SIZE);
        GlowSprite.cache.set(key, sprite);
        return sprite;
    }
}
GlowSprite.cache = new Map();
GlowSprite.SIZE = 96;
class MeteorParticle {
    constructor() {
        this.x = 0;
        this.y = 0;
        this.vx = 0;
        this.vy = 0;
        this.life = 0;
        this.max = 1;
        this.size = 1;
        this.grow = 0;
        this.drag = 0;
        this.gravity = 0;
        this.spin = 0;
        this.angle = 0;
        this.alpha = 1;
        this.sprite = null;
        this.fill = "";
        this.additive = true;
    }
    assign(spec) {
        this.x = spec.x;
        this.y = spec.y;
        this.vx = spec.vx;
        this.vy = spec.vy;
        this.life = this.max = spec.life;
        this.size = spec.size;
        this.grow = spec.grow ?? 0;
        this.drag = spec.drag ?? 0;
        this.gravity = spec.gravity ?? 0;
        this.spin = spec.spin ?? 0;
        this.angle = MeteorRandom.angle();
        this.sprite = spec.sprite ?? null;
        this.fill = spec.fill ?? "";
        this.additive = spec.additive ?? true;
        this.alpha = spec.alpha ?? 1;
    }
    step(dt) {
        this.life -= dt;
        if (this.life <= 0)
            return false;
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
    constructor() {
        this.items = [];
        this.count = 0;
        for (let i = 0; i < ParticleField.MAX; i++)
            this.items.push(new MeteorParticle());
    }
    get size() { return this.count; }
    emit(spec) {
        if (this.count >= ParticleField.MAX)
            return;
        this.items[this.count++].assign(spec);
    }
    update(dt) {
        for (let i = 0; i < this.count; i++) {
            const particle = this.items[i];
            if (particle.step(dt))
                continue;
            this.count--;
            this.items[i] = this.items[this.count];
            this.items[this.count] = particle;
            i--;
        }
    }
    draw(ctx, additive) {
        ctx.globalCompositeOperation = additive ? "lighter" : "source-over";
        for (let i = 0; i < this.count; i++) {
            const p = this.items[i];
            if (p.additive !== additive)
                continue;
            const fade = p.life / p.max;
            ctx.globalAlpha = Math.min(1, fade * 1.4) * p.alpha;
            if (p.sprite) {
                const s = p.size;
                ctx.drawImage(p.sprite, p.x - s / 2, p.y - s / 2, s, s);
            }
            else {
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
ParticleField.MAX = 1400;
class Shockwave {
    constructor(x, y, from, to, duration, rgb, width) {
        this.x = x;
        this.y = y;
        this.from = from;
        this.to = to;
        this.duration = duration;
        this.rgb = rgb;
        this.width = width;
        this.life = duration;
    }
}
class LaserBeam {
    constructor(x1, y1, x2, y2, rgb) {
        this.x1 = x1;
        this.y1 = y1;
        this.x2 = x2;
        this.y2 = y2;
        this.rgb = rgb;
        this.life = LaserBeam.DURATION;
    }
}
LaserBeam.DURATION = 0.22;
class FloatingText {
    constructor(x, y, text, rgb, size, duration = 1.1) {
        this.x = x;
        this.y = y;
        this.text = text;
        this.rgb = rgb;
        this.size = size;
        this.duration = duration;
        this.life = duration;
    }
}
class MeteorEffects {
    constructor() {
        this.particles = new ParticleField();
        this.rings = [];
        this.beams = [];
        this.texts = [];
        this.trauma = 0;
        this.clock = 0;
        this.flashAlpha = 0;
        this.flashRgb = "255,255,255";
    }
    shake(amount) { this.trauma = Math.min(1, this.trauma + amount); }
    flash(rgb, alpha) {
        this.flashRgb = rgb;
        this.flashAlpha = Math.max(this.flashAlpha, alpha);
    }
    floatText(x, y, text, rgb, size, duration) {
        this.texts.push(new FloatingText(x, y, text, rgb, size, duration));
    }
    beam(x1, y1, x2, y2, rgb) {
        this.beams.push(new LaserBeam(x1, y1, x2, y2, rgb));
        this.particles.emit({ x: x1, y: y1, vx: 0, vy: 0, life: 0.18, size: 70, sprite: GlowSprite.of(rgb) });
        for (let i = 0; i < 6; i++) {
            const t = Math.random();
            this.particles.emit({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, vx: MeteorRandom.range(-40, 40), vy: MeteorRandom.range(-40, 40), life: MeteorRandom.range(0.15, 0.35), size: MeteorRandom.range(10, 18), sprite: GlowSprite.of(rgb) });
        }
    }
    explode(x, y, radius, rgb) {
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
    impact(x, y, radius) {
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
    cityBlast(width, groundY) {
        for (let n = 0; n < 7; n++) {
            const x = width * (0.1 + 0.8 * n / 6) + MeteorRandom.range(-30, 30);
            this.explode(x, groundY + MeteorRandom.range(-10, 30), MeteorRandom.range(30, 48), MeteorColors.DANGER);
        }
        this.shake(1);
        this.flash("255,220,190", 0.7);
    }
    trail(meteor, dt) {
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
    update(dt) {
        this.clock += dt;
        this.particles.update(dt);
        this.trauma = Math.max(0, this.trauma - dt * 1.5);
        this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);
        MeteorEffects.age(this.rings, dt);
        MeteorEffects.age(this.beams, dt);
        MeteorEffects.age(this.texts, dt);
        this.texts.forEach((text) => { text.y -= dt * 46; });
    }
    static age(list, dt) {
        for (let i = list.length - 1; i >= 0; i--) {
            const item = list[i];
            item.life -= dt;
            if (item.life <= 0)
                list.splice(i, 1);
        }
    }
    shakeOffset() {
        const power = this.trauma * this.trauma * 18;
        return { x: power * Math.sin(this.clock * 61.3), y: power * Math.cos(this.clock * 47.9) };
    }
    drawWorld(ctx) {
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
            [[16, 0.18], [7, 0.45], [2.2, 1]].forEach(([width, alpha]) => {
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
    drawOverlay(ctx, width, height) {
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
    constructor(text, x, y, r, vx, vy) {
        this.text = text;
        this.x = x;
        this.y = y;
        this.r = r;
        this.vx = vx;
        this.vy = vy;
        this.glowPhase = MeteorRandom.angle();
        this.alive = true;
        this.angle = MeteorRandom.angle();
        this.spin = MeteorRandom.range(-1.4, 1.4);
        this.trailBank = 0;
        this.labelWidth = 0;
        this.keys = KeystrokeCounter.ofText(text);
        this.sprite = Meteor.rock(r);
    }
    move(dt, width) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.angle += this.spin * dt;
        const margin = this.r + 8;
        if (this.x < margin || this.x > width - margin) {
            this.vx = -this.vx;
            this.x = Math.min(width - margin, Math.max(margin, this.x));
        }
    }
    static rock(r) {
        const size = Math.ceil(r * 2 + 6);
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const g = canvas.getContext("2d");
        const c = size / 2;
        const points = 13;
        g.beginPath();
        for (let i = 0; i < points; i++) {
            const a = (i / points) * Math.PI * 2;
            const rr = r * MeteorRandom.range(0.8, 1);
            if (i === 0)
                g.moveTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
            else
                g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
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
            g.beginPath();
            g.arc(cx, cy, cr, 0, Math.PI * 2);
            g.fill();
            g.strokeStyle = "rgba(200,180,160,0.35)";
            g.lineWidth = Math.max(1, cr * 0.25);
            g.beginPath();
            g.arc(cx - cr * 0.15, cy - cr * 0.15, cr, Math.PI * 0.9, Math.PI * 1.7);
            g.stroke();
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
class MeteorScene {
    constructor(canvas) {
        this.canvas = canvas;
        this.width = 0;
        this.height = 0;
        this.cityHeight = 100;
        this.skyTop = 0;
        this.dpr = 1;
        this.nebula = document.createElement("canvas");
        this.skyline = document.createElement("canvas");
        this.vignette = document.createElement("canvas");
        this.stars = [];
        this.ripples = [];
        this.clock = 0;
        this.turretAngle = -Math.PI / 2;
        this.turretAim = -Math.PI / 2;
        this.turretHeat = 0;
        this.ctx = canvas.getContext("2d");
        this.resize();
        window.addEventListener("resize", () => this.resize());
    }
    resize() {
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
    get turretX() { return this.width / 2; }
    get turretY() { return this.height - this.cityHeight * 0.55; }
    get domeRadiusX() { return this.width * 0.62; }
    get domeRadiusY() { return this.cityHeight + this.height * 0.12; }
    domeY(x) {
        const dx = (x - this.width / 2) / this.domeRadiusX;
        return this.height - this.domeRadiusY * Math.sqrt(Math.max(0, 1 - dx * dx));
    }
    cityTopY() { return this.height - this.cityHeight; }
    aim(x, y) {
        this.turretAim = Math.atan2(y - this.turretY, x - this.turretX);
        this.turretHeat = 1;
    }
    muzzle() {
        const length = this.cityHeight * 0.42;
        return { x: this.turretX + Math.cos(this.turretAngle) * length, y: this.turretY + Math.sin(this.turretAngle) * length };
    }
    ripple(x, y) { this.ripples.push({ x, y, life: 1 }); }
    update(dt) {
        this.clock += dt;
        this.stars.forEach((star) => {
            star.y += MeteorScene.LAYER_SPEED[star.layer] * dt;
            if (star.y > this.height) {
                star.y -= this.height;
                star.x = Math.random() * this.width;
            }
        });
        for (let i = this.ripples.length - 1; i >= 0; i--) {
            const ripple = this.ripples[i];
            ripple.life -= dt * 1.1;
            if (ripple.life <= 0)
                this.ripples.splice(i, 1);
        }
        let diff = this.turretAim - this.turretAngle;
        while (diff > Math.PI)
            diff -= Math.PI * 2;
        while (diff < -Math.PI)
            diff += Math.PI * 2;
        this.turretAngle += diff * Math.min(1, dt * 22);
        this.turretHeat = Math.max(0, this.turretHeat - dt * 3);
    }
    draw(game, input) {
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
        if (game.shields > 0)
            this.drawDome(game.shields);
        this.drawTurret();
        if (!game.demo)
            this.drawLabels(game, input);
        ctx.restore();
        ctx.drawImage(this.vignette, 0, 0, this.width, this.height);
        if (!game.demo)
            this.drawComboGlow(game);
        game.effects.drawOverlay(ctx, this.width, this.height);
        if (!game.demo)
            this.drawBanner(game);
    }
    drawStars() {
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
    drawMeteors(game) {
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
    drawCityLights() {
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
    drawDome(shields) {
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
        [[14, 0.12], [5, 0.32], [1.6, 0.9]].forEach(([width, alpha]) => {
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
    drawTurret() {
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
    drawLabels(game, input) {
        const ctx = this.ctx;
        const target = game.targetFor(input);
        const typed = input.trimStart();
        ctx.font = "800 " + game.fontPx + "px " + MeteorColors.FONT;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        game.meteors.forEach((meteor) => {
            if (!meteor.labelWidth)
                meteor.labelWidth = ctx.measureText(meteor.text).width;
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
            if (danger)
                ctx.strokeStyle = "rgba(255,90,90," + (0.55 + 0.45 * Math.sin(this.clock * 12)).toFixed(3) + ")";
            else
                ctx.strokeStyle = isTarget ? "#D97B4F" : "rgba(255,255,255,0.28)";
            ctx.stroke();
            const matched = isTarget ? MeteorScene.matchedPrefix(meteor.text, typed) : "";
            const textX = left + padX;
            if (matched) {
                ctx.fillStyle = "#FFB48A";
                ctx.fillText(matched, textX, y + 1);
                ctx.fillStyle = "#ffffff";
                ctx.fillText(meteor.text.slice(matched.length), textX + ctx.measureText(matched).width, y + 1);
            }
            else {
                ctx.fillStyle = danger ? "#ffd0d0" : "#ffffff";
                ctx.fillText(meteor.text, textX, y + 1);
            }
            if (isTarget)
                this.drawReticle(meteor);
        });
    }
    drawReticle(meteor) {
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
    drawComboGlow(game) {
        const level = game.multiplier;
        if (level <= 1)
            return;
        const ctx = this.ctx;
        const rgb = MeteorColors.combo(level);
        const pulse = 0.75 + 0.25 * Math.sin(this.clock * 5);
        ctx.globalCompositeOperation = "lighter";
        const edge = Math.min(this.width, this.height) * 0.18;
        const alpha = (0.05 + level * 0.035) * pulse;
        [["left", 0], ["right", this.width]].forEach(([, x]) => {
            const gradient = ctx.createLinearGradient(x, 0, x === 0 ? edge : this.width - edge, 0);
            gradient.addColorStop(0, "rgba(" + rgb + "," + alpha.toFixed(3) + ")");
            gradient.addColorStop(1, "rgba(" + rgb + ",0)");
            ctx.fillStyle = gradient;
            ctx.fillRect(x === 0 ? 0 : this.width - edge, 0, edge, this.height);
        });
        ctx.globalCompositeOperation = "source-over";
    }
    drawBanner(game) {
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
        if (!banner)
            return;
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
    static matchedPrefix(text, typed) {
        let length = 0;
        while (length < typed.length && length < text.length && text[length] === typed[length])
            length++;
        return text.slice(0, length);
    }
    static roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }
    makeCanvas(width, height) {
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(width * this.dpr);
        canvas.height = Math.round(height * this.dpr);
        const g = canvas.getContext("2d");
        g.scale(this.dpr, this.dpr);
        return [canvas, g];
    }
    paintNebula() {
        const [canvas, g] = this.makeCanvas(this.width, this.height);
        const sky = g.createLinearGradient(0, 0, 0, this.height);
        sky.addColorStop(0, "#050914");
        sky.addColorStop(0.6, "#0b1428");
        sky.addColorStop(1, "#1a1830");
        g.fillStyle = sky;
        g.fillRect(0, 0, this.width, this.height);
        const clouds = [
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
    paintSkyline() {
        const height = this.cityHeight + 20;
        const [canvas, g] = this.makeCanvas(this.width, height);
        const layers = [[0.75, "#16243a", "#0e1828", 0.18], [1, "#0c1626", "#060c16", 0.38]];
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
                        if (Math.random() > lit)
                            continue;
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
    paintVignette() {
        const [canvas, g] = this.makeCanvas(this.width, this.height);
        const r = Math.hypot(this.width, this.height) / 2;
        const shade = g.createRadialGradient(this.width / 2, this.height * 0.45, r * 0.45, this.width / 2, this.height * 0.45, r);
        shade.addColorStop(0, "rgba(0,0,0,0)");
        shade.addColorStop(1, "rgba(0,0,0,0.55)");
        g.fillStyle = shade;
        g.fillRect(0, 0, this.width, this.height);
        this.vignette = canvas;
    }
    seedStars() {
        this.stars.length = 0;
        const count = Math.round(this.width * this.height / 9000);
        for (let i = 0; i < count; i++) {
            const layer = i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0;
            this.stars.push({ x: Math.random() * this.width, y: Math.random() * this.height, size: MeteorRandom.range(0.8, 1.8) + layer * 0.5, layer, phase: MeteorRandom.angle() });
        }
    }
}
MeteorScene.LAYER_SPEED = [5, 12, 26];
class MeteorTypingGame {
    constructor(spec, scene, hooks, demo = false) {
        this.spec = spec;
        this.scene = scene;
        this.hooks = hooks;
        this.demo = demo;
        this.meteors = [];
        this.effects = new MeteorEffects();
        this.score = 0;
        this.combo = 0;
        this.bestCombo = 0;
        this.shields = MeteorTypingGame.SHIELDS;
        this.level = 1;
        this.elapsed = 0;
        this.over = false;
        this.banner = null;
        this.correctKeys = 0;
        this.wrongKeys = 0;
        this.typingSeconds = 0;
        this.typingSince = null;
        this.destroyed = 0;
        this.spawnTimer = 0.4;
        this.overTimer = 0;
        this.reported = false;
        this.recent = [];
        this.countdown = demo ? 0 : MeteorTypingGame.COUNTDOWN;
    }
    get multiplier() {
        return Math.min(MeteorTypingGame.MAX_MULTIPLIER, 1 + Math.floor(this.combo / MeteorTypingGame.COMBO_STEP));
    }
    get kpm() { return this.typingSeconds > 0.5 ? Math.round(this.correctKeys / (this.typingSeconds / 60)) : 0; }
    noteInput(hasText) {
        if (this.demo || this.over || this.countdown > 0)
            return;
        if (hasText && this.typingSince === null)
            this.typingSince = this.elapsed;
        else if (!hasText)
            this.closeTyping();
    }
    closeTyping() {
        if (this.typingSince === null)
            return;
        this.typingSeconds += Math.max(0, this.elapsed - this.typingSince);
        this.typingSince = null;
    }
    get accuracy() {
        const total = this.correctKeys + this.wrongKeys;
        return total ? Math.round(this.correctKeys / total * 1000) / 10 : 100;
    }
    result() {
        return { score: this.score, kpm: this.kpm, accuracy: this.accuracy, level: this.level, destroyed: this.destroyed, seconds: Math.round(this.elapsed), bestCombo: this.bestCombo };
    }
    update(dt) {
        this.effects.update(dt);
        if (this.banner) {
            this.banner.life -= dt;
            if (this.banner.life <= 0)
                this.banner = null;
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
            }
            else
                this.spawnTimer = 0.3;
        }
        this.meteors.forEach((meteor) => {
            meteor.move(dt, this.scene.width);
            this.effects.trail(meteor, dt);
            if (this.demo && meteor.y > this.scene.height * MeteorRandom.range(0.35, 0.6))
                this.destroy(meteor);
            else if (meteor.y + meteor.r * 0.6 >= this.groundAt(meteor.x))
                this.strikeCity(meteor);
        });
        for (let i = this.meteors.length - 1; i >= 0; i--)
            if (!this.meteors[i].alive)
                this.meteors.splice(i, 1);
    }
    submit(raw) {
        const text = raw.trim();
        if (!text || this.countdown > 0 || this.over)
            return "empty";
        this.closeTyping();
        const target = this.meteors.filter((meteor) => meteor.alive && meteor.text === text).sort((a, b) => b.y - a.y)[0];
        if (!target) {
            this.wrongKeys += KeystrokeCounter.ofText(text);
            if (this.combo >= MeteorTypingGame.COMBO_STEP)
                this.effects.floatText(this.scene.width / 2, this.scene.turretY - 70, "콤보 끊김", MeteorColors.DANGER, 26);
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
        if (multiplier > before)
            this.showBanner("콤보 ×" + multiplier, this.combo + "연속 명중!", MeteorColors.combo(multiplier));
        this.hooks.changed();
        return "hit";
    }
    targetFor(input) {
        const typed = input.trimStart();
        if (!typed)
            return null;
        let best = null;
        let bestLength = 0;
        this.meteors.forEach((meteor) => {
            const length = MeteorScene.matchedPrefix(meteor.text, typed).length;
            if (length === 0)
                return;
            if (length > bestLength || (length === bestLength && best && meteor.y > best.y)) {
                best = meteor;
                bestLength = length;
            }
        });
        return best;
    }
    groundAt(x) {
        return this.shields > 0 ? this.scene.domeY(x) : this.scene.cityTopY();
    }
    destroy(meteor) {
        meteor.alive = false;
        this.scene.aim(meteor.x, meteor.y);
        const muzzle = this.scene.muzzle();
        const rgb = this.demo ? MeteorColors.SHIELD : MeteorColors.combo(this.multiplier);
        this.effects.beam(muzzle.x, muzzle.y, meteor.x, meteor.y, rgb);
        this.effects.explode(meteor.x, meteor.y, meteor.r, rgb);
    }
    strikeCity(meteor) {
        meteor.alive = false;
        const y = this.groundAt(meteor.x);
        this.effects.impact(meteor.x, y, meteor.r);
        this.scene.ripple(meteor.x, y);
        this.shields = Math.max(0, this.shields - 1);
        if (this.shields === 0) {
            this.over = true;
            this.overTimer = MeteorTypingGame.OVER_SECONDS;
            this.effects.cityBlast(this.scene.width, this.scene.cityTopY());
            this.meteors.forEach((other) => { if (other.alive) {
                other.alive = false;
                this.effects.explode(other.x, other.y, other.r, MeteorColors.DANGER);
            } });
        }
        else if (this.shields === 1)
            this.showBanner("방어막 위험!", "마지막 방어막이에요", MeteorColors.DANGER);
        this.hooks.changed();
    }
    advanceLevel() {
        const level = 1 + Math.floor(this.elapsed / this.levelSeconds);
        if (level <= this.level)
            return;
        this.level = level;
        this.showBanner("LEVEL " + level, "운석이 더 빨라져요", "255,214,120");
        this.effects.flash("255,214,120", 0.12);
        this.hooks.changed();
    }
    showBanner(text, sub, rgb) {
        if (this.demo)
            return;
        this.banner = { text, sub, rgb, life: MeteorTypingGame.BANNER_SECONDS };
    }
    pickText() {
        const onScreen = new Set(this.meteors.map((meteor) => meteor.text));
        const list = this.pool();
        for (let tries = 0; tries < 20; tries++) {
            const text = MeteorRandom.pick(list);
            if (onScreen.has(text) || this.recent.includes(text))
                continue;
            this.remember(text);
            return text;
        }
        const text = MeteorRandom.pick(list);
        this.remember(text);
        return text;
    }
    remember(text) {
        this.recent.push(text);
        if (this.recent.length > MeteorTypingGame.RECENT)
            this.recent.shift();
    }
    spawn() {
        const text = this.pickText();
        const [minR, maxR] = this.radiusRange();
        const r = MeteorRandom.range(minR, maxR);
        const width = this.scene.width;
        const halfLabel = Math.min(width * 0.45, text.length * this.fontPx * (this.spec.language === "ko" ? 0.55 : 0.32) + 20);
        const margin = Math.max(r + 12, halfLabel);
        let x = MeteorRandom.range(margin, width - margin);
        for (let tries = 0; tries < 10; tries++) {
            const crowded = this.meteors.some((meteor) => meteor.y < this.scene.height * 0.3 && Math.abs(meteor.x - x) < halfLabel + (meteor.labelWidth / 2 || 60) + 10);
            if (!crowded)
                break;
            x = MeteorRandom.range(margin, width - margin);
        }
        const top = this.demo ? 0 : this.scene.skyTop;
        const distance = this.scene.domeY(x) - top + r;
        const vy = distance / this.fallSeconds(this.level) * MeteorRandom.range(0.9, 1.1);
        const vx = MeteorRandom.range(-1, 1) * vy * 0.08;
        this.meteors.push(new Meteor(text, x, top - r, r, vx, vy));
    }
}
MeteorTypingGame.SHIELDS = 5;
MeteorTypingGame.COUNTDOWN = 3;
MeteorTypingGame.BANNER_SECONDS = 1.6;
MeteorTypingGame.OVER_SECONDS = 2.4;
MeteorTypingGame.COMBO_STEP = 5;
MeteorTypingGame.MAX_MULTIPLIER = 5;
MeteorTypingGame.RECENT = 14;
class WordMeteorMode extends MeteorTypingGame {
    constructor() {
        super(...arguments);
        this.fontPx = 22;
        this.levelSeconds = WordMeteorMode.LEVEL_SECONDS;
    }
    spawnGap(level) { return Math.max(0.42, 1.9 * Math.pow(0.86, level - 1)); }
    fallSeconds(level) { return Math.max(3.2, 10.5 * Math.pow(0.9, level - 1)); }
    maxOnScreen(level) { return Math.min(12, 3 + level); }
    radiusRange() { return [16, 25]; }
    pool() { return this.spec.language === "ko" ? MeteorWordBank.KO_WORDS : MeteorWordBank.EN_WORDS; }
    spaceSubmits() { return this.spec.language === "en"; }
}
WordMeteorMode.LEVEL_SECONDS = 18;
class SentenceMeteorMode extends MeteorTypingGame {
    constructor() {
        super(...arguments);
        this.fontPx = 20;
        this.levelSeconds = SentenceMeteorMode.LEVEL_SECONDS;
    }
    spawnGap(level) { return Math.max(2.2, 6 * Math.pow(0.91, level - 1)); }
    fallSeconds(level) { return Math.max(9, 24 * Math.pow(0.93, level - 1)); }
    maxOnScreen(level) { return Math.min(5, 2 + Math.floor(level / 3)); }
    radiusRange() { return [24, 33]; }
    pool() { return this.spec.language === "ko" ? SentenceMeteorMode.KO_LINES : SentenceMeteorMode.EN_LINES; }
    spaceSubmits() { return false; }
    static withoutPeriods(lines) {
        return Array.from(new Set(lines.map((line) => line.replace(SentenceMeteorMode.PERIOD, "").replace(/\s+/g, " ").trim()).filter((line) => line.length > 0)));
    }
}
SentenceMeteorMode.PERIOD = /\./g;
SentenceMeteorMode.KO_LINES = SentenceMeteorMode.withoutPeriods(MeteorWordBank.KO_LINES);
SentenceMeteorMode.EN_LINES = SentenceMeteorMode.withoutPeriods(MeteorWordBank.EN_LINES);
SentenceMeteorMode.LEVEL_SECONDS = 20;
class MeteorGameFactory {
    static levelSeconds(kind) { return kind === "word" ? WordMeteorMode.LEVEL_SECONDS : SentenceMeteorMode.LEVEL_SECONDS; }
    static create(spec, scene, hooks, demo = false) {
        return spec.kind === "word" ? new WordMeteorMode(spec, scene, hooks, demo) : new SentenceMeteorMode(spec, scene, hooks, demo);
    }
}
class MeteorRecordBook {
    constructor(spec) {
        this.spec = spec;
        this.listeners = [];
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
    static points(value) { return Math.round(value).toLocaleString("ko-KR") + "점"; }
    static parse(raw) {
        if (!raw)
            return null;
        try {
            const value = JSON.parse(raw);
            if (typeof value.score !== "number" || !isFinite(value.score))
                return null;
            return { score: value.score, kpm: Number(value.kpm) || 0, accuracy: Number(value.accuracy) || 0, level: Number(value.level) || 1 };
        }
        catch {
            return null;
        }
    }
    onChange(listener) { this.listeners.push(listener); }
    notify() { this.listeners.forEach((listener) => listener()); }
    best() {
        try {
            return MeteorRecordBook.parse(localStorage.getItem(this.spec.storageKey));
        }
        catch {
            return null;
        }
    }
    offer(result) {
        const best = this.best();
        const improved = result.score > 0 && (!best || result.score > best.score);
        if (improved) {
            const record = { score: result.score, kpm: result.kpm, accuracy: result.accuracy, level: result.level };
            try {
                localStorage.setItem(this.spec.storageKey, JSON.stringify(record));
            }
            catch { }
            if (this.sync)
                this.sync.push();
        }
        if (this.world && result.score > 0)
            this.world.prompt(result.score);
        return improved;
    }
}
class MeteorRecordTiles {
    constructor(ids) {
        this.ids = ids;
    }
    render(book) {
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
    constructor() {
        this.score = TypingDom.byId("meteorScore");
        this.combo = TypingDom.byId("meteorCombo");
        this.level = TypingDom.byId("meteorLevel");
        this.kpm = TypingDom.byId("meteorKpm");
        this.shields = TypingDom.byId("meteorShields");
        this.shown = "";
    }
    render(game) {
        const key = [game.score, game.combo, game.level, game.shields, game.kpm].join("|");
        if (key === this.shown)
            return;
        this.shown = key;
        this.score.textContent = game.score.toLocaleString("ko-KR");
        this.combo.textContent = game.combo + " ×" + game.multiplier;
        this.combo.style.color = game.multiplier > 1 ? "rgb(" + MeteorColors.combo(game.multiplier) + ")" : "";
        this.level.textContent = String(game.level);
        this.kpm.textContent = String(game.kpm);
        this.shields.textContent = "";
        for (let i = 0; i < MeteorTypingGame.SHIELDS; i++)
            this.shields.appendChild(TypingDom.make("i", i < game.shields ? "on" : ""));
    }
}
class MeteorArcade {
    constructor(hooks) {
        this.hooks = hooks;
        this.startScreen = new TypingScreen(TypingDom.byId("meteorStart"));
        this.playScreen = new TypingScreen(TypingDom.byId("meteorPlay"));
        this.resultScreen = new TypingScreen(TypingDom.byId("meteorResult"));
        this.pauseLayer = new TypingScreen(TypingDom.byId("meteorPause"));
        this.input = TypingDom.byId("meteorInput");
        this.inputRow = TypingDom.byId("meteorInputRow");
        this.scene = new MeteorScene(TypingDom.byId("meteorCanvas"));
        this.hud = new MeteorHud();
        this.startTiles = new MeteorRecordTiles({ best: "meteorStartBest", bestSub: "meteorStartBestSub", cls: "meteorStartCls", clsWho: "meteorStartClsWho", world: "meteorStartWorld", worldWho: "meteorStartWorldWho" });
        this.resultTiles = new MeteorRecordTiles({ best: "meteorResBest", bestSub: "meteorResBestSub", cls: "meteorResCls", clsWho: "meteorResClsWho", world: "meteorResWorld", worldWho: "meteorResWorldWho" });
        this.books = new Map();
        this.kind = "word";
        this.language = "ko";
        this.game = null;
        this.frame = 0;
        this.last = 0;
        this.paused = false;
        this.pauseArmedAt = 0;
        this.composing = false;
        this.enterPending = false;
        this.bind();
    }
    get spec() { return MeteorModeSpec.of(this.kind, this.language); }
    book(spec = this.spec) {
        let book = this.books.get(spec.key);
        if (!book) {
            book = new MeteorRecordBook(spec);
            book.onChange(() => this.renderRecords());
            this.books.set(spec.key, book);
        }
        return book;
    }
    open(kind) {
        this.kind = kind;
        this.playScreen.show();
        this.resultScreen.hide();
        this.pauseLayer.hide();
        this.startDemo();
        this.renderStart();
        this.startScreen.show();
        this.runLoop();
    }
    close() {
        cancelAnimationFrame(this.frame);
        this.frame = 0;
        this.game = null;
        [this.startScreen, this.playScreen, this.resultScreen, this.pauseLayer].forEach((screen) => screen.hide());
    }
    bind() {
        document.querySelectorAll("[data-meteor-lang]").forEach((tab) => tab.addEventListener("click", () => {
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
        document.querySelectorAll("[data-meteor-back]").forEach((button) => button.addEventListener("click", () => { this.close(); this.hooks.back(); }));
        TypingDom.byId("meteorCanvas").addEventListener("pointerdown", () => this.focusInput());
        this.input.addEventListener("compositionstart", () => { this.composing = true; });
        this.input.addEventListener("compositionend", () => {
            this.composing = false;
            if (this.enterPending) {
                this.enterPending = false;
                this.submit();
            }
        });
        this.input.addEventListener("keydown", (event) => this.keydown(event));
        this.input.addEventListener("paste", (event) => event.preventDefault());
        this.input.addEventListener("drop", (event) => event.preventDefault());
        window.addEventListener("blur", () => { if (this.isPlaying())
            this.setPaused(true); });
        document.addEventListener("keydown", (event) => this.pauseKey(event));
    }
    keydown(event) {
        if (event.key === "Escape")
            return;
        const game = this.game;
        if (!game || game.demo)
            return;
        if (event.key === "Enter") {
            event.preventDefault();
            if (event.isComposing || this.composing) {
                this.enterPending = true;
                return;
            }
            this.submit();
            return;
        }
        if (event.key === " " && game.spaceSubmits() && !event.isComposing) {
            event.preventDefault();
            this.submit();
        }
    }
    pauseKey(event) {
        const game = this.game;
        if (!game || game.demo || game.over || this.playScreen.element.hidden || event.repeat)
            return;
        if (!this.paused) {
            if (event.key === "Escape") {
                event.preventDefault();
                this.setPaused(true);
            }
            return;
        }
        if (event.isComposing || performance.now() < this.pauseArmedAt)
            return;
        if (event.key === "Enter") {
            event.preventDefault();
            this.setPaused(false);
        }
        else if (event.key === "Escape") {
            event.preventDefault();
            this.backToStart();
        }
    }
    measureSky() {
        const hud = TypingDom.byId("meteorHud");
        this.scene.skyTop = hud.hidden ? 0 : Math.ceil(hud.getBoundingClientRect().bottom) + 4;
    }
    isPlaying() {
        return !!this.game && !this.game.demo && !this.game.over && !this.paused && !this.playScreen.element.hidden;
    }
    focusInput() {
        if (this.game && !this.game.demo && !this.paused)
            this.input.focus({ preventScroll: true });
    }
    submit() {
        const game = this.game;
        if (!game || game.demo || this.paused)
            return;
        const outcome = game.submit(this.input.value);
        if (outcome === "empty")
            return;
        this.input.value = "";
        this.inputRow.classList.remove("hit", "miss");
        void this.inputRow.offsetWidth;
        this.inputRow.classList.add(outcome);
    }
    setPaused(paused) {
        if (!this.game || this.game.demo)
            return;
        this.paused = paused;
        if (paused) {
            this.pauseArmedAt = performance.now() + MeteorArcade.PAUSE_ARM_MS;
            this.input.blur();
            this.pauseLayer.show();
        }
        else {
            this.pauseLayer.hide();
            this.last = performance.now();
            this.focusInput();
        }
    }
    startDemo() {
        this.game = MeteorGameFactory.create(this.spec, this.scene, { changed: () => undefined, ended: () => undefined }, true);
        this.paused = false;
        this.inputRow.hidden = true;
        TypingDom.byId("meteorHud").hidden = true;
        this.measureSky();
    }
    startRound() {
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
    backToStart() {
        this.resultScreen.hide();
        this.pauseLayer.hide();
        this.startDemo();
        this.renderStart();
        this.startScreen.show();
    }
    finish(spec, result) {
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
    renderStart() {
        const spec = this.spec;
        TypingDom.byId("meteorStartTitle").textContent = spec.title;
        document.querySelectorAll("[data-meteor-lang]").forEach((tab) => tab.classList.toggle("on", tab.dataset.meteorLang === this.language));
        const sentence = this.kind === "sentence";
        TypingDom.byId("meteorRuleWhat").textContent = sentence ? "속담과 짧은 문장이 적힌 운석이 내려와요. 문장을 띄어쓰기까지 똑같이 치고 Enter 를 누르면 레이저가 운석을 부숩니다." : "낱말이 적힌 운석이 내려와요. 낱말을 치고 Enter 를 누르면 레이저가 운석을 부숩니다(영어는 띄어쓰기로도 쏠 수 있어요).";
        TypingDom.byId("meteorKeySpace").hidden = sentence;
        TypingDom.byId("meteorRuleLevel").textContent = MeteorGameFactory.levelSeconds(this.kind) + "초마다 레벨이 올라 운석이 더 빠르고 많아져요.";
        this.renderRecords();
    }
    renderRecords() {
        const book = this.book();
        this.startTiles.render(book);
        if (!this.resultScreen.element.hidden)
            this.resultTiles.render(book);
    }
    renderHud() {
        if (this.game && !this.game.demo)
            this.hud.render(this.game);
    }
    runLoop() {
        if (this.frame)
            return;
        this.last = performance.now();
        const tick = (now) => {
            this.frame = requestAnimationFrame(tick);
            const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
            this.last = now;
            const game = this.game;
            if (!game)
                return;
            if (!this.paused) {
                game.update(dt);
                this.scene.update(dt);
                if (!game.demo)
                    this.renderHud();
            }
            this.scene.draw(game, this.input.value);
        };
        this.frame = requestAnimationFrame(tick);
    }
}
MeteorArcade.PAUSE_ARM_MS = 250;
