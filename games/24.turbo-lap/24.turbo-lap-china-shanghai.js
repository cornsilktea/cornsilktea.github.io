"use strict";
class TurboShanghaiPictures {
    constructor(tex) {
        this.tex = tex;
    }
    stone(lit) {
        return this.tex.cityCanvas(256, 256, (c, w, h) => {
            const wash = c.createLinearGradient(0, h, 0, 0);
            wash.addColorStop(0, lit ? "#C98A3A" : "#B7A27E");
            wash.addColorStop(0.5, lit ? "#7E5426" : "#A8956F");
            wash.addColorStop(1, lit ? "#B97E34" : "#B7A27E");
            c.fillStyle = wash;
            c.fillRect(0, 0, w, h);
            for (let x = 0; x < w; x += 64) {
                c.fillStyle = lit ? "#E0A24A" : "#CDB98F";
                c.fillRect(x, 0, 12, h);
                for (let y = 0; y < h; y += 64) {
                    c.fillStyle = "#1A140E";
                    c.fillRect(x + 22, y + 14, 30, 38);
                    c.fillStyle = (x * 3 + y * 5) % 7 < 4 ? "#FFDD9A" : "#5A3E1E";
                    c.fillRect(x + 25, y + 17, 24, 32);
                }
            }
            c.fillStyle = lit ? "#F2BE66" : "#DCCBA2";
            c.fillRect(0, 0, w, 8);
            c.fillRect(0, 128, w, 6);
        });
    }
    tower(lit) {
        return this.tex.cityCanvas(256, 512, (c, w, h) => {
            c.fillStyle = lit ? "#04060C" : "#141B2A";
            c.fillRect(0, 0, w, h);
            for (let y = 0; y < h; y += 16)
                for (let x = 0; x < w; x += 16) {
                    if (Math.random() < 0.42)
                        continue;
                    c.globalAlpha = 0.35 + Math.random() * 0.65;
                    c.fillStyle = TurboShanghaiPictures.GLOW[Math.floor(Math.random() * TurboShanghaiPictures.GLOW.length)];
                    c.fillRect(x + 2, y + 3, 12, 9);
                }
            c.globalAlpha = 1;
        });
    }
    ball() {
        return this.tex.cityCanvas(512, 256, (c, w, h) => {
            const glow = c.createLinearGradient(0, 0, 0, h);
            glow.addColorStop(0, "#7A1E8C");
            glow.addColorStop(0.5, "#FF4F9A");
            glow.addColorStop(1, "#6A2BB8");
            c.fillStyle = glow;
            c.fillRect(0, 0, w, h);
            for (let y = 8; y < h; y += 20)
                for (let x = (y / 20 | 0) % 2 * 12; x < w; x += 24) {
                    c.fillStyle = (x + y) % 3 ? "#FFC3E2" : "#FFFFFF";
                    c.beginPath();
                    c.arc(x, y, 3.2, 0, 7);
                    c.fill();
                }
            c.fillStyle = "#FFE9A8";
            c.fillRect(0, h / 2 - 9, w, 18);
        });
    }
}
TurboShanghaiPictures.GLOW = ["#FFD58A", "#FFE6B0", "#CFE4FF", "#8FD0FF", "#FFC27A"];
class TurboPearlTower {
    constructor(three, model) {
        this.three = three;
        this.model = model;
    }
    body() {
        const { apart, thick, tall } = TurboPearlTower.LEGS;
        this.model.pillar(30, 27, 7, 0, -2, 0, 0x9DA6B8, 24);
        for (let k = 0; k < 3; k++) {
            const a = k * Math.PI * 2 / 3, x = Math.cos(a), z = Math.sin(a);
            this.model.pillar(thick, thick, tall, x * apart * 0.72, 0, z * apart * 0.72, 0xC9D2E6, 12);
            this.model.rod([x * 34, 0, z * 34], [x * 11, 52, z * 11], 2.4, 0xAEB8CE, 8);
        }
        this.model.pillar(4.4, 3.2, 44, 0, 172, 0, 0xC9D2E6, 12);
        this.model.pillar(1.8, 0.4, TurboPearlTower.TOP - 220, 0, 220, 0, 0xF0D8E8, 8);
        return this.model.take();
    }
    balls() { return TurboPearlTower.BALLS.map(([r, y]) => new this.three.SphereGeometry(r, 28, 18).translate(0, y, 0)); }
    belts() { return [84, 98, 112, 126, 140, 154].map(y => new this.three.CylinderGeometry(14.2, 14.2, 1.6, 24, 1, true).translate(0, y, 0)); }
}
TurboPearlTower.LEGS = { apart: 13, thick: 4, tall: 172 };
TurboPearlTower.BALLS = [[17, 58], [14.5, 172], [5.5, 216]];
TurboPearlTower.TOP = 300;
