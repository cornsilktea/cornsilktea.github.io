"use strict";
class TurboRunnerPicture {
    constructor(tex) {
        this.tex = tex;
    }
    picture() { return this.tex.scaledCanvas(768, 1024, 0.75, (c, w, h) => { this.sky(c, w, h); this.track(c, w, h); this.driver(c); this.words(c, w, h); }); }
    sky(c, w, h) {
        const sky = c.createLinearGradient(0, 0, 0, h * 0.62);
        sky.addColorStop(0, "#123E9C");
        sky.addColorStop(0.55, "#2C7BE0");
        sky.addColorStop(1, "#8FD8FF");
        c.fillStyle = sky;
        c.fillRect(0, 0, w, h);
        c.save();
        c.translate(w / 2, h * 0.5);
        for (let k = 0; k < 28; k++) {
            c.rotate(Math.PI / 14);
            c.fillStyle = k % 2 ? "rgba(255,236,150,0.5)" : "rgba(255,120,120,0.3)";
            c.beginPath();
            c.moveTo(0, 0);
            c.lineTo(900, -56);
            c.lineTo(900, 56);
            c.fill();
        }
        c.restore();
        const sun = c.createRadialGradient(w / 2, h * 0.46, 60, w / 2, h * 0.46, 310);
        sun.addColorStop(0, "#FFF6C8");
        sun.addColorStop(0.6, "#FFC94A");
        sun.addColorStop(1, "rgba(255,120,60,0)");
        c.fillStyle = sun;
        c.fillRect(0, 0, w, h * 0.7);
        c.fillStyle = "#17306E";
        [[20, 90], [96, 130], [168, 74], [540, 96], [612, 140], [690, 84]].forEach(([x, tall]) => { c.fillRect(x, h * 0.6 - tall, 62, tall); c.fillStyle = "#FFE08A"; for (let y = 14; y < tall - 10; y += 22)
            [10, 34].forEach(a => c.fillRect(x + a, h * 0.6 - tall + y, 12, 9)); c.fillStyle = "#17306E"; });
    }
    track(c, w, h) {
        const top = h * 0.6;
        c.fillStyle = "#B8402C";
        c.fillRect(0, top, w, h - top);
        c.strokeStyle = "#FFF3E0";
        c.lineWidth = 9;
        [-3.2, -1.9, -0.65, 0.65, 1.9, 3.2].forEach(lane => { c.beginPath(); c.moveTo(w / 2 + lane * 46, top); c.lineTo(w / 2 + lane * 250, h); c.stroke(); });
        for (let row = 0; row < 2; row++)
            for (let k = 0; k < 24; k++) {
                c.fillStyle = (k + row) % 2 ? "#FFFFFF" : "#15161C";
                c.fillRect(k * 32, top + row * 16, 32, 16);
            }
    }
    driver(c) {
        const limb = (points, wide, color) => { c.strokeStyle = color; c.lineWidth = wide; c.lineCap = c.lineJoin = "round"; c.beginPath(); points.forEach(([x, y], k) => { if (k)
            c.lineTo(x, y);
        else
            c.moveTo(x, y); }); c.stroke(); };
        const drawn = (grow, suit, trim, boot) => {
            limb([[352, 560], [300, 660], [330, 776]], 66 + grow, suit);
            limb([[330, 770], [292, 800]], 46 + grow, boot);
            limb([[416, 560], [470, 640], [420, 730]], 66 + grow, suit);
            limb([[420, 728], [470, 752]], 46 + grow, boot);
            limb([[384, 400], [384, 545]], 132 + grow, suit);
            limb([[322, 372], [236, 290], [204, 172]], 52 + grow, suit);
            limb([[446, 372], [532, 290], [564, 172]], 52 + grow, suit);
            limb([[202, 158], [198, 136]], 50 + grow, trim);
            limb([[566, 158], [570, 136]], 50 + grow, trim);
        };
        drawn(16, "#FFFFFF", "#FFFFFF", "#FFFFFF");
        c.fillStyle = "#FFFFFF";
        c.beginPath();
        c.arc(384, 262, 82, 0, 7);
        c.fill();
        drawn(0, "#E23A2E", "#20242E", "#20242E");
        c.fillStyle = "#FFFFFF";
        c.fillRect(318, 452, 132, 26);
        c.fillRect(372, 350, 24, 220);
        c.fillStyle = "#1E56C8";
        c.beginPath();
        c.arc(384, 262, 73, 0, 7);
        c.fill();
        c.fillStyle = "#FFFFFF";
        c.beginPath();
        c.ellipse(384, 212, 24, 22, 0, 0, 7);
        c.fill();
        c.fillStyle = "#12161F";
        c.beginPath();
        c.roundRect(326, 238, 116, 48, 22);
        c.fill();
        c.fillStyle = "rgba(160,220,255,0.75)";
        c.beginPath();
        c.roundRect(338, 244, 58, 14, 7);
        c.fill();
        c.save();
        c.translate(572, 130);
        c.rotate(0.16);
        c.fillStyle = "#C9A45A";
        c.fillRect(-5, -96, 10, 150);
        for (let a = 0; a < 5; a++)
            for (let b = 0; b < 4; b++) {
                c.fillStyle = (a + b) % 2 ? "#FFFFFF" : "#15161C";
                c.fillRect(5 + a * 24, -96 + b * 24, 24, 24);
            }
        c.restore();
    }
    words(c, w, h) {
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.lineJoin = "round";
        c.font = "bold 142px " + TurboTokyoSigns.FONT;
        c.strokeStyle = "#FFFFFF";
        c.lineWidth = 26;
        c.strokeText("ターボ", w / 2, h * 0.875);
        c.fillStyle = "#E0261C";
        c.fillText("ターボ", w / 2, h * 0.875);
        c.font = "bold 44px " + TurboTokyoSigns.FONT;
        c.lineWidth = 12;
        c.strokeText("TURBO LAP OSAKA", w / 2, h * 0.965);
        c.fillStyle = "#123E9C";
        c.fillText("TURBO LAP OSAKA", w / 2, h * 0.965);
        c.strokeStyle = "#FFE79A";
        c.lineWidth = 16;
        c.strokeRect(8, 8, w - 16, h - 16);
    }
}
class TurboCanalBridge {
    constructor(three, line, model) {
        this.three = three;
        this.line = line;
        this.model = model;
    }
    get stretch() { const { z0, z1, x0, x1 } = TurboJapanPlan.CANAL, over = this.line.points.map((s, i) => ({ s, i })).filter(({ s }) => s.p.x > x0 && s.p.x < x1 && s.p.z > z0 - 4 && s.p.z < z1 + 14); return [over[0].i, over[over.length - 1].i]; }
    dress() {
        const m = this.model, [from, to] = this.stretch, out = this.line.width / 2 + TurboCourseLine.SHOULDER + 0.75, step = Math.round(TurboCanalBridge.LAMP_M / this.line.step);
        [1, -1].forEach(side => {
            for (let i = from; i <= to; i++) {
                const a = this.line.edgeAt(i, side * out, 0), b = this.line.edgeAt(i + 1, side * out, 0);
                if (this.line.near(a.x, a.z, out - 0.6))
                    continue;
                m.rod([a.x, a.y - 0.9, a.z], [b.x, b.y - 0.9, b.z], 0.34, 0xB9A88E, 6);
                m.rod([a.x, a.y - 1.5, a.z], [b.x, b.y - 1.5, b.z], 0.16, 0x4FD8FF, 5);
            }
            for (let i = from + 1; i <= to; i += step) {
                const e = this.line.edgeAt(i, side * out, 0);
                if (this.line.near(e.x, e.z, out - 0.6))
                    continue;
                m.pillar(0.5, 0.42, 1.7, e.x, e.y - 0.4, e.z, 0xA89A84, 8);
                m.pillar(0.1, 0.08, 2.1, e.x, e.y + 1.3, e.z, 0x39414E, 6);
                m.ball(0.42, 0.42, 0.42, e.x, e.y + 3.7, e.z, 0xFFF0C4, 10);
            }
        });
        return m.shine(new this.three.Matrix4(), 0.9, 0.5);
    }
}
TurboCanalBridge.LAMP_M = 6.5;
