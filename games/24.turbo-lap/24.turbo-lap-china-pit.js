"use strict";
class TurboPitPictures {
    constructor(tex) {
        this.tex = tex;
    }
    trodden() {
        return this.tex.cityCanvas(1024, 512, (c, w, h) => {
            const across = c.createLinearGradient(0, 0, w, 0);
            [[0, "#6B4A30"], [0.17, "#76543A"], [0.2, "#A27A54"], [0.5, "#B08960"], [0.8, "#A27A54"], [0.83, "#76543A"], [1, "#6B4A30"]].forEach(([at, color]) => across.addColorStop(at, color));
            c.fillStyle = across;
            c.fillRect(0, 0, w, h);
            [0.31, 0.39, 0.61, 0.69].forEach(at => { const rut = c.createLinearGradient((at - 0.022) * w, 0, (at + 0.022) * w, 0); rut.addColorStop(0, "rgba(74,48,28,0)"); rut.addColorStop(0.5, "rgba(74,48,28,0.5)"); rut.addColorStop(1, "rgba(74,48,28,0)"); c.fillStyle = rut; c.fillRect((at - 0.022) * w, 0, 0.044 * w, h); });
            for (let k = 0; k < 2600; k++)
                this.speck(c, w, h, k);
            for (let k = 0; k < 26; k++)
                this.crack(c, w, h);
        });
    }
    bareLedge() {
        return this.tex.cityCanvas(512, 512, (c, w, h) => {
            const across = c.createLinearGradient(0, 0, w, 0);
            [[0, "#A27A54"], [0.5, "#B08960"], [1, "#A27A54"]].forEach(([at, color]) => across.addColorStop(at, color));
            c.fillStyle = across;
            c.fillRect(0, 0, w, h);
            [0.215, 0.335, 0.665, 0.785].forEach(at => { const x = at * w, rut = c.createLinearGradient(x - 17, 0, x + 17, 0); rut.addColorStop(0, "rgba(74,48,28,0)"); rut.addColorStop(0.5, "rgba(74,48,28,0.5)"); rut.addColorStop(1, "rgba(74,48,28,0)"); c.fillStyle = rut; c.fillRect(x - 17, 0, 34, h); });
            for (let k = 0; k < 1300; k++)
                this.speck(c, w, h, k);
            for (let k = 0; k < 13; k++)
                this.crack(c, w, h);
        });
    }
    warning() {
        return this.tex.cityCanvas(512, 256, (c, w, h) => {
            c.fillStyle = "#F2C230";
            c.fillRect(0, 0, w, h);
            c.strokeStyle = "#2A1A10";
            c.lineWidth = 14;
            c.strokeRect(14, 14, w - 28, h - 28);
            c.fillStyle = "#2A1A10";
            c.beginPath();
            c.moveTo(110, 56);
            c.lineTo(182, 196);
            c.lineTo(38, 196);
            c.closePath();
            c.fill();
            c.fillStyle = "#F2C230";
            c.fillRect(102, 100, 16, 52);
            c.fillRect(102, 164, 16, 16);
            c.fillStyle = "#2A1A10";
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.font = 'bold 66px "Nanum Gothic", "Malgun Gothic", sans-serif';
            c.fillText("난간 없음", 342, 100);
            c.font = 'bold 44px "Nanum Gothic", "Malgun Gothic", sans-serif';
            c.fillText("떨어짐 주의", 342, 172);
        });
    }
    edging(ground, odd, even) {
        return this.tex.cityCanvas(128, 256, (c, w, h) => {
            c.fillStyle = ground;
            c.fillRect(0, 0, w, h);
            for (let k = 0; k < 4; k++) {
                c.fillStyle = k % 2 ? odd : even;
                c.fillRect(6, k * h / 4 + 4, w - 12, h / 4 - 8);
            }
        });
    }
    speck(c, w, h, k) {
        const x = Math.random() * w, y = Math.random() * h, r = 0.8 + Math.random() * (k % 9 ? 3 : 12);
        c.fillStyle = k % 9 === 0 ? "rgba(92,62,38,0.14)" : k % 2 ? "rgba(214,178,132,0.35)" : "rgba(62,40,24,0.35)";
        c.beginPath();
        c.ellipse(x, y, r, r * 0.8, 0, 0, 7);
        c.fill();
    }
    crack(c, w, h) {
        let x = Math.random() * w, y = 60 + Math.random() * (h - 120);
        c.strokeStyle = "rgba(58,36,20,0.45)";
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(x, y);
        for (let k = 0; k < 6; k++) {
            x += (Math.random() - 0.5) * 34;
            y += (Math.random() - 0.5) * 20;
            c.lineTo(x, y);
        }
        c.stroke();
    }
}
TurboPitPictures.TILE_M = 14;
TurboPitPictures.LEDGE_HALF_M = 8.4;
class TurboWarriorPit {
    constructor(three, line, from, to) {
        this.three = three;
        this.line = line;
        this.from = from;
        this.to = to;
        const { ledge } = line.def;
        this.ledge = ledge ? [line.indexAt(ledge.from), line.indexAt(ledge.to)] : [];
    }
    sunk(i) {
        if (!this.ledge.length)
            return 0;
        const outside = Math.max(0, this.ledge[0] - i, i - this.ledge[1]) * this.line.step;
        return TurboLedgeFall.DEPTH_M * (1 - TurboIslandLand.smooth(outside, 0, TurboWarriorPit.SINK_M));
    }
    bank() {
        const [first, last] = this.ledge, reach = Math.ceil(TurboWarriorPit.SINK_M / this.line.step), positions = [], index = [], wide = TurboWarriorPit.SHOULDER_HALF_M, bare = TurboPitPictures.LEDGE_HALF_M;
        const run = (a, b, off) => Array.from({ length: b - a + 1 }, (_, k) => [a + k, off]);
        [1, -1].forEach(side => [run(first - reach, first, wide), [[first, wide], [first, bare]], run(first, last, bare), [[last, bare], [last, wide]], run(last, last + reach, wide)].forEach(part => {
            const start = positions.length / 3;
            part.forEach(([i, off]) => [0.05, -this.sunk(i) - 0.2].forEach(up => { const e = this.line.edgeAt(i, side * off, up); positions.push(e.x, e.y, e.z); }));
            for (let k = 0; k < part.length - 1; k++) {
                const a = start + k * 2;
                index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
            }
        }));
        return this.finished(positions, index);
    }
    signs() {
        const { before, off, up } = TurboWarriorPit.SIGNS;
        return before.flatMap(metres => [1, -1].map(side => { const i = this.ledge[0] - Math.round(metres / this.line.step), s = this.line.points[i]; return { spot: this.line.edgeAt(i, side * off, up), yaw: Math.atan2(-s.t.x, -s.t.z) }; }));
    }
    opened(i) {
        const inside = Math.min(i - this.from, this.to - i) * this.line.step;
        return TurboIslandLand.smooth(inside, TurboWarriorPit.NARROW_M, TurboWarriorPit.NARROW_M + TurboWarriorPit.WIDEN_M);
    }
    shell() {
        const positions = [], index = [], across = TurboWarriorPit.ARCH + 3;
        for (let i = this.from; i <= this.to; i++)
            this.outline(this.opened(i), this.sunk(i)).forEach(([side, up]) => { const e = this.line.edgeAt(i, side, up); positions.push(e.x, e.y, e.z); });
        for (let row = 0; row < this.to - this.from; row++)
            for (let k = 0; k < across - 1; k++) {
                const a = row * across + k, b = a + across;
                index.push(a, b, a + 1, a + 1, b, b + 1);
            }
        return this.finished(positions, index);
    }
    floor() {
        const positions = [], index = [];
        for (let i = this.from; i <= this.to; i++) {
            const { half } = this.sizeAt(i);
            [half, -half].forEach(side => { const e = this.line.edgeAt(i, side, -this.sunk(i) - 0.12); positions.push(e.x, e.y, e.z); });
        }
        for (let row = 0; row < this.to - this.from; row++) {
            const a = row * 2;
            index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
        }
        return this.finished(positions, index);
    }
    lamps() {
        const positions = [], index = [];
        for (let i = this.from + 2; i < this.to - 3; i += 6)
            [1, -1].forEach(side => {
                const { half, wall, rise } = this.sizeAt(i), first = positions.length / 3, off = half * 0.42, up = wall + rise * Math.sqrt(1 - 0.42 * 0.42) - 0.3;
                [[i, off], [i, off + 0.7], [i + 2, off], [i + 2, off + 0.7]].forEach(([at, x]) => { const e = this.line.edgeAt(at, side * x, up); positions.push(e.x, e.y, e.z); });
                index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
            });
        return this.finished(positions, index);
    }
    warriors() {
        const { first, apart, count, every } = TurboWarriorPit.ROWS, places = [];
        for (let i = this.from; i <= this.to; i += every) {
            if (this.opened(i) < 0.999 || (i - this.from) % TurboWarriorPit.TRENCH_EVERY < every)
                continue;
            const s = this.line.points[i], yaw = Math.atan2(-s.t.x, -s.t.z);
            [1, -1].forEach(side => { for (let row = 0; row < count; row++)
                places.push({ spot: this.line.edgeAt(i, side * (first + row * apart), -0.1 - this.sunk(i)), yaw }); });
        }
        return places;
    }
    sizeAt(i) {
        const { MOUTH, HALL } = TurboWarriorPit, t = this.opened(i), mix = (a, b) => a + (b - a) * t;
        return { half: mix(MOUTH.half, HALL.half), wall: mix(MOUTH.wall, HALL.wall), rise: mix(MOUTH.rise, HALL.rise) };
    }
    outline(t, sunk) {
        const { MOUTH, HALL, ARCH } = TurboWarriorPit, mix = (a, b) => a + (b - a) * t, half = mix(MOUTH.half, HALL.half), wall = mix(MOUTH.wall, HALL.wall), rise = mix(MOUTH.rise, HALL.rise), points = [[half, -0.4 - sunk], [half, wall]];
        for (let k = 1; k < ARCH; k++) {
            const angle = Math.PI * k / ARCH;
            points.push([Math.cos(angle) * half, wall + Math.sin(angle) * rise]);
        }
        return points.concat([[-half, wall], [-half, -0.4 - sunk]]);
    }
    finished(positions, index) {
        const geometry = new this.three.BufferGeometry();
        geometry.setAttribute("position", new this.three.Float32BufferAttribute(positions, 3));
        geometry.setIndex(index);
        geometry.computeVertexNormals();
        return geometry;
    }
}
TurboWarriorPit.MOUTH = { half: 12.6, wall: 4.2, rise: 5.2 };
TurboWarriorPit.HALL = { half: 33, wall: 7.5, rise: 5 };
TurboWarriorPit.NARROW_M = 62;
TurboWarriorPit.WIDEN_M = 55;
TurboWarriorPit.ARCH = 18;
TurboWarriorPit.ROWS = { first: 17, apart: 3.4, count: 4, every: 2 };
TurboWarriorPit.TRENCH_EVERY = 14;
TurboWarriorPit.SINK_M = 20;
TurboWarriorPit.SIGNS = { before: [55, 6], off: 14.4, up: 3.4 };
TurboWarriorPit.SHOULDER_HALF_M = 12.6;
