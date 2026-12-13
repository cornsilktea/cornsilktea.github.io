"use strict";
class WordTerritoryPalette {
    static color(seat) {
        return seat >= 0 ? WordTerritoryPalette.SEAT_COLORS[seat] : WordTerritoryPalette.EMPTY;
    }
}
WordTerritoryPalette.SEAT_COLORS = ["#4FA3E0", "#E0644F", "#5FBF6A", "#E8BE4A"];
WordTerritoryPalette.SEAT_DARK = ["#20506f", "#6f2a20", "#2a5c30", "#6e5718"];
WordTerritoryPalette.EMPTY = "#1b2f37";
WordTerritoryPalette.EMPTY_EDGE = "#2c4852";
WordTerritoryPalette.HIDDEN_TEXT = "rgba(255,255,255,.0)";
WordTerritoryPalette.TARGET_EDGE = "#FFD27A";
WordTerritoryPalette.SHIELD = "#7fe3ff";
WordTerritoryPalette.METEOR = "#ff6b4a";
WordTerritoryPalette.FONT = '"Nanum Gothic", "Malgun Gothic", sans-serif';
WordTerritoryPalette.EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
class WordTerritoryLayout {
    constructor(board) {
        this.board = board;
        this.x = [];
        this.y = [];
        this.size = 10;
    }
    fit(width, height, top, bottom, focus) {
        const usable = Math.max(100, height - top - bottom);
        const room = focus === 0.5 ? width - 24 : Math.min(width - 24, 2 * Math.min(width * focus, width * (1 - focus)) - 24);
        this.size = Math.max(12, Math.min(room / WordTerritoryLayout.WIDTH_UNITS, usable / WordTerritoryLayout.HEIGHT_UNITS));
        const cx = width * focus, cy = top + usable / 2;
        for (let i = 0; i < this.board.size; i++) {
            const q = this.board.q[i], r = this.board.r[i];
            this.x[i] = cx + this.size * 1.5 * q;
            this.y[i] = cy + this.size * WordTerritoryLayout.SQRT3 * (r + q / 2);
        }
    }
    trace(context, index, scale) {
        const cx = this.x[index], cy = this.y[index], s = this.size * scale;
        context.beginPath();
        for (let k = 0; k < 6; k++) {
            const angle = Math.PI / 3 * k;
            const px = cx + s * Math.cos(angle), py = cy + s * Math.sin(angle);
            if (k === 0)
                context.moveTo(px, py);
            else
                context.lineTo(px, py);
        }
        context.closePath();
    }
}
WordTerritoryLayout.SQRT3 = Math.sqrt(3);
WordTerritoryLayout.WIDTH_UNITS = 14;
WordTerritoryLayout.HEIGHT_UNITS = 9 * Math.sqrt(3);
class WordTerritoryEffects {
    constructor() {
        this.list = [];
        this.pulse = new Map();
    }
    add(kind, cell, color, now, life, text = "") {
        this.list.push({ kind, cell, color, start: now, life, text });
        if (this.list.length > 160)
            this.list.splice(0, this.list.length - 160);
    }
    claim(cells, color, now) {
        cells.forEach((cell, order) => {
            this.add("pop", cell, color, now + order * 40, 520);
            this.pulse.set(cell, now + order * 40);
        });
    }
    meteor(cells, now) {
        cells.forEach((cell, order) => {
            this.add("streak", cell, WordTerritoryPalette.METEOR, now + order * 50, 650);
            this.add("flash", cell, "#fff6d8", now + order * 50 + 300, 500);
            this.pulse.set(cell, now + order * 50 + 300);
        });
    }
    clear() {
        this.list.length = 0;
        this.pulse.clear();
    }
    draw(context, layout, now) {
        for (let i = this.list.length - 1; i >= 0; i--) {
            const fx = this.list[i];
            const p = (now - fx.start) / fx.life;
            if (p >= 1) {
                this.list.splice(i, 1);
                continue;
            }
            if (p < 0)
                continue;
            const x = layout.x[fx.cell], y = layout.y[fx.cell], s = layout.size;
            context.save();
            if (fx.kind === "pop") {
                context.globalAlpha = 1 - p;
                context.strokeStyle = fx.color;
                context.lineWidth = 3 + 3 * (1 - p);
                layout.trace(context, fx.cell, 0.7 + 0.7 * p);
                context.stroke();
            }
            else if (fx.kind === "flash") {
                context.globalAlpha = 0.85 * (1 - p);
                context.fillStyle = fx.color;
                layout.trace(context, fx.cell, 0.95 + 0.3 * p);
                context.fill();
            }
            else if (fx.kind === "streak") {
                const head = Math.min(1, p / 0.5);
                const fromX = x + s * 4, fromY = y - s * 7;
                const hx = fromX + (x - fromX) * head, hy = fromY + (y - fromY) * head;
                const gradient = context.createLinearGradient(fromX, fromY, hx, hy);
                gradient.addColorStop(0, "rgba(255,107,74,0)");
                gradient.addColorStop(1, "rgba(255,220,160,.95)");
                context.globalAlpha = p < 0.5 ? 1 : 1 - (p - 0.5) * 2;
                context.strokeStyle = gradient;
                context.lineWidth = 4;
                context.lineCap = "round";
                context.beginPath();
                context.moveTo(fromX + (hx - fromX) * 0.4, fromY + (hy - fromY) * 0.4);
                context.lineTo(hx, hy);
                context.stroke();
                context.fillStyle = "#fff3c4";
                context.beginPath();
                context.arc(hx, hy, 5, 0, Math.PI * 2);
                context.fill();
            }
            else {
                context.globalAlpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
                context.font = "900 " + Math.round(Math.max(14, s * 0.42)) + "px " + WordTerritoryPalette.FONT;
                context.textAlign = "center";
                context.textBaseline = "middle";
                context.lineWidth = 5;
                context.strokeStyle = "rgba(5,12,16,.9)";
                const ly = y - s * 0.6 - p * s * 0.9;
                context.strokeText(fx.text, x, ly);
                context.fillStyle = fx.color;
                context.fillText(fx.text, x, ly);
            }
            context.restore();
        }
    }
}
class WordTerritoryTextFit {
    static lines(context, text, width, start, smallest) {
        for (let font = start; font >= smallest; font--) {
            context.font = "800 " + font + "px " + WordTerritoryPalette.FONT;
            if (context.measureText(text).width <= width)
                return { font, lines: [text] };
        }
        for (let font = start; font >= smallest; font--) {
            context.font = "800 " + font + "px " + WordTerritoryPalette.FONT;
            const split = WordTerritoryTextFit.wrap(context, text, width);
            if (split.length * font * 1.15 <= width * 0.95 && split.every((line) => context.measureText(line).width <= width))
                return { font, lines: split };
        }
        context.font = "800 " + smallest + "px " + WordTerritoryPalette.FONT;
        return { font: smallest, lines: WordTerritoryTextFit.wrap(context, text, width) };
    }
    static wrap(context, text, width) {
        const words = text.split(" ");
        const lines = [];
        let line = "";
        for (const word of words) {
            const next = line ? line + " " + word : word;
            if (line && context.measureText(next).width > width) {
                lines.push(line);
                line = word;
            }
            else
                line = next;
        }
        if (line)
            lines.push(line);
        const broken = [];
        lines.forEach((piece) => {
            let rest = Array.from(piece);
            while (rest.length && context.measureText(rest.join("")).width > width) {
                let cut = rest.length - 1;
                while (cut > 1 && context.measureText(rest.slice(0, cut).join("")).width > width)
                    cut--;
                broken.push(rest.slice(0, cut).join(""));
                rest = rest.slice(cut);
            }
            if (rest.length)
                broken.push(rest.join(""));
        });
        return broken;
    }
}
class WordTerritoryBoardPainter {
    constructor(canvas, board, margins) {
        this.canvas = canvas;
        this.margins = margins;
        this.effects = new WordTerritoryEffects();
        this.width = 0;
        this.height = 0;
        this.ratio = 1;
        this.fitCache = new Map();
        this.focus = 0.5;
        this.context = canvas.getContext("2d");
        this.layout = new WordTerritoryLayout(board);
    }
    aside(on) {
        const focus = on ? WordTerritoryBoardPainter.ASIDE_FOCUS : 0.5;
        if (focus === this.focus)
            return;
        this.focus = focus;
        this.width = 0;
    }
    resize() {
        const rect = this.canvas.getBoundingClientRect();
        const ratio = Math.min(2, window.devicePixelRatio || 1);
        const width = Math.max(1, Math.round(rect.width)), height = Math.max(1, Math.round(rect.height));
        if (width === this.width && height === this.height && ratio === this.ratio)
            return;
        this.width = width;
        this.height = height;
        this.ratio = ratio;
        this.canvas.width = Math.round(width * ratio);
        this.canvas.height = Math.round(height * ratio);
        const narrow = width < 760;
        const focus = width >= WordTerritoryBoardPainter.ASIDE_MIN_WIDTH ? this.focus : 0.5;
        this.layout.fit(width, height, narrow ? this.margins.top + 40 : this.margins.top, this.margins.bottom, focus);
        this.fitCache.clear();
    }
    paint(state, now) {
        this.resize();
        const context = this.context, layout = this.layout;
        context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
        context.clearRect(0, 0, this.width, this.height);
        const match = state.match;
        const scores = match.scores();
        const typed = state.typed.trim();
        for (let i = 0; i < match.cells.length; i++)
            this.paintCell(state, i, now, scores, typed);
        this.paintMeteorWarning(match, now);
        this.effects.draw(context, layout, now);
        if (state.countdown > 0)
            this.paintCountdown(state.countdown);
    }
    paintCell(state, index, now, scores, typed) {
        const context = this.context, layout = this.layout, match = state.match;
        const cell = match.cells[index];
        const pulseAt = this.effects.pulse.get(index);
        let scale = 0.94;
        if (pulseAt !== undefined) {
            const p = (now - pulseAt) / 450;
            if (p >= 1)
                this.effects.pulse.delete(index);
            else if (p >= 0)
                scale *= 1 + 0.16 * Math.sin(p * Math.PI);
        }
        layout.trace(context, index, scale);
        context.fillStyle = cell.owner >= 0 ? (cell.wall || cell.home ? WordTerritoryPalette.SEAT_DARK[cell.owner] : WordTerritoryPalette.color(cell.owner)) : WordTerritoryPalette.EMPTY;
        context.fill();
        if (cell.owner >= 0 && (cell.wall || cell.home)) {
            context.lineWidth = Math.max(3, layout.size * 0.14);
            context.strokeStyle = WordTerritoryPalette.color(cell.owner);
            layout.trace(context, index, scale * 0.86);
            context.stroke();
        }
        else if (cell.owner < 0) {
            context.lineWidth = 1.5;
            context.strokeStyle = WordTerritoryPalette.EMPTY_EDGE;
            context.stroke();
        }
        if (cell.owner >= 0 && match.shielded(cell.owner, Math.max(0, state.clock))) {
            context.save();
            context.globalAlpha = 0.55 + 0.35 * Math.sin(now / 160);
            context.setLineDash([6, 5]);
            context.lineWidth = 3;
            context.strokeStyle = WordTerritoryPalette.SHIELD;
            layout.trace(context, index, scale * 0.98);
            context.stroke();
            context.restore();
        }
        const text = state.viewer >= 0 ? match.display(state.viewer, index, scores) : null;
        const target = text !== null && typed.length > 0 && text.startsWith(typed);
        if (target || index === state.pending) {
            context.save();
            context.lineWidth = text === typed || index === state.pending ? 4.5 : 3;
            context.strokeStyle = index === state.pending ? "#ffffff" : WordTerritoryPalette.TARGET_EDGE;
            context.shadowColor = WordTerritoryPalette.TARGET_EDGE;
            context.shadowBlur = 12;
            layout.trace(context, index, scale);
            context.stroke();
            context.restore();
        }
        this.paintMark(cell, index, text !== null);
        if (cell.home)
            this.paintHome(cell, index);
        if (text !== null)
            this.paintWord(text, index, cell, typed);
    }
    paintMark(cell, index, hasWord) {
        const mark = cell.kind === "lucky" ? "❓" : cell.kind === "gold" ? "⭐" : cell.kind === "bomb" ? "💥" : "";
        if (!mark)
            return;
        const context = this.context, s = this.layout.size;
        context.font = Math.round(s * (hasWord ? 0.34 : 0.62)) + "px " + WordTerritoryPalette.EMOJI_FONT;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(mark, this.layout.x[index], this.layout.y[index] - (hasWord ? s * 0.52 : 0));
    }
    paintHome(cell, index) {
        const context = this.context, s = this.layout.size, x = this.layout.x[index], y = this.layout.y[index];
        context.fillStyle = WordTerritoryPalette.color(cell.owner);
        context.beginPath();
        context.moveTo(x, y - s * 0.42);
        context.lineTo(x + s * 0.36, y - s * 0.08);
        context.lineTo(x + s * 0.24, y - s * 0.08);
        context.lineTo(x + s * 0.24, y + s * 0.3);
        context.lineTo(x - s * 0.24, y + s * 0.3);
        context.lineTo(x - s * 0.24, y - s * 0.08);
        context.lineTo(x - s * 0.36, y - s * 0.08);
        context.closePath();
        context.fill();
    }
    paintWord(text, index, cell, typed) {
        const context = this.context, s = this.layout.size;
        const width = s * (cell.wall ? 1.62 : 1.55);
        const key = text + "|" + Math.round(s);
        let fit = this.fitCache.get(key);
        if (!fit) {
            fit = WordTerritoryTextFit.lines(context, text, width, Math.round(s * 0.44), Math.max(9, Math.round(s * 0.24)));
            this.fitCache.set(key, fit);
        }
        context.font = "800 " + fit.font + "px " + WordTerritoryPalette.FONT;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.lineJoin = "round";
        const x = this.layout.x[index], y = this.layout.y[index] + (cell.kind !== "plain" ? s * 0.12 : 0);
        const lineHeight = fit.font * 1.15;
        const top = y - (fit.lines.length - 1) * lineHeight / 2;
        fit.lines.forEach((line, n) => {
            const ly = top + n * lineHeight;
            context.lineWidth = 4;
            context.strokeStyle = "rgba(6,14,18,.92)";
            context.strokeText(line, x, ly);
            context.fillStyle = cell.owner >= 0 ? "#fff4e6" : "#ffffff";
            context.fillText(line, x, ly);
        });
        if (fit.lines.length === 1 && typed && text.startsWith(typed)) {
            const full = context.measureText(text).width;
            const done = context.measureText(typed).width;
            context.fillStyle = WordTerritoryPalette.TARGET_EDGE;
            context.textAlign = "left";
            context.fillText(typed, x - full / 2, top);
            context.fillRect(x - full / 2, top + fit.font * 0.62, done, 2);
        }
    }
    paintMeteorWarning(match, now) {
        if (!match.meteorCells.length)
            return;
        const context = this.context;
        context.save();
        context.globalAlpha = 0.5 + 0.45 * Math.sin(now / 110);
        context.strokeStyle = WordTerritoryPalette.METEOR;
        context.lineWidth = 3.5;
        match.meteorCells.forEach((index) => {
            this.layout.trace(context, index, 0.8);
            context.stroke();
        });
        context.restore();
    }
    paintCountdown(value) {
        const context = this.context;
        context.save();
        context.fillStyle = "rgba(4,10,14,.45)";
        context.fillRect(0, 0, this.width, this.height);
        context.font = "900 " + Math.round(Math.min(this.width, this.height) * 0.22) + "px " + WordTerritoryPalette.FONT;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.lineWidth = 10;
        context.strokeStyle = "rgba(0,0,0,.6)";
        context.strokeText(String(value), this.width / 2, this.height / 2);
        context.fillStyle = "#FFB48A";
        context.fillText(String(value), this.width / 2, this.height / 2);
        context.restore();
    }
}
WordTerritoryBoardPainter.ASIDE_FOCUS = 0.7;
WordTerritoryBoardPainter.ASIDE_MIN_WIDTH = 1000;
class WordTerritoryEventText {
    static luckLabel(event) {
        const luck = event.luck || "miss";
        if (luck === "spread" || luck === "steal")
            return WordTerritoryEventText.LUCK_TEXT[luck] + " +" + event.cells.length;
        return WordTerritoryEventText.LUCK_TEXT[luck];
    }
    static feed(event, name) {
        const who = event.seat >= 0 ? name(event.seat) : "";
        switch (event.kind) {
            case "steal": return who + " → " + name(event.from) + " 땅 빼앗음";
            case "enclose": return who + " 둘러싸기 +" + event.cells.length + "칸";
            case "luck": return "❓ " + who + " 행운: " + WordTerritoryEventText.luckLabel(event);
            case "bomb": return "💥 " + who + " 폭탄! +" + event.cells.length + "칸";
            case "meteorWarn": return "☄️ 3초 뒤 별똥별이 떨어져요!";
            case "meteor": return "☄️ 별똥별! " + event.cells.length + "칸의 주인이 바뀌었어요";
            case "bombGift": return "💥 " + who + "에게 대역전 폭탄!";
            case "blocked": return "🛡 " + name(event.from) + "의 방패에 막혔어요";
            default: return null;
        }
    }
}
WordTerritoryEventText.LUCK_TEXT = { spread: "주변 땅 차지", steal: "앞선 친구 땅 빼앗기", shield: "방패 7초", short: "다음 3번 한 글자", miss: "꽝" };
class WordTerritoryScoreboard {
    constructor(root) {
        this.root = root;
        this.shown = "";
    }
    show(rows) {
        const html = rows.map((row) => '<div class="tr-row' + (row.me ? " me" : "") + (row.left ? " left" : "") + '"><b>' + row.rank + '</b><i style="background:' + WordTerritoryPalette.color(row.seat) + '"></i><span>'
            + (row.bot ? "🤖 " : "") + AccountHtml.esc(row.name) + "</span><em>" + row.score + "칸</em><small>" + row.kpm + "타</small></div>").join("");
        if (html === this.shown)
            return;
        this.shown = html;
        this.root.innerHTML = html;
    }
    clear() {
        this.shown = "";
        this.root.textContent = "";
    }
}
class WordTerritoryFeed {
    constructor(root) {
        this.root = root;
        this.lines = [];
    }
    push(text, color) {
        this.lines.push({ text, at: performance.now(), color });
        while (this.lines.length > WordTerritoryFeed.KEEP)
            this.lines.shift();
        this.render();
    }
    update() {
        const now = performance.now();
        const before = this.lines.length;
        while (this.lines.length && now - this.lines[0].at > WordTerritoryFeed.LIFE_MS)
            this.lines.shift();
        if (this.lines.length !== before)
            this.render();
    }
    clear() {
        this.lines.length = 0;
        this.render();
    }
    render() {
        this.root.textContent = "";
        this.lines.forEach((line) => {
            const row = TypingDom.make("div", "tr-feed-line", line.text);
            row.style.borderLeftColor = line.color;
            this.root.appendChild(row);
        });
    }
}
WordTerritoryFeed.KEEP = 4;
WordTerritoryFeed.LIFE_MS = 9000;
class WordTerritoryEndBanner {
    constructor(root) {
        this.root = root;
        this.timer = 0;
    }
    show(title, sub, done) {
        window.clearTimeout(this.timer);
        this.root.innerHTML = "<b>" + AccountHtml.esc(title) + "</b><small>" + AccountHtml.esc(sub) + "</small>";
        this.root.hidden = false;
        this.root.classList.remove("on");
        void this.root.offsetWidth;
        this.root.classList.add("on");
        this.timer = window.setTimeout(() => { this.hide(); done(); }, WordTerritoryEndBanner.SHOW_MS);
    }
    hide() {
        window.clearTimeout(this.timer);
        this.root.hidden = true;
        this.root.classList.remove("on");
    }
}
WordTerritoryEndBanner.SHOW_MS = 2600;
