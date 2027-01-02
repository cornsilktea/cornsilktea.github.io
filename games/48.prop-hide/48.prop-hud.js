"use strict";
class PhDom {
    static el(id) { return document.getElementById(id); }
    static esc(text) { return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
    static show(el, on) { if (el.hidden === on)
        el.hidden = !on; }
    static text(el, text) { if (el.textContent !== text)
        el.textContent = text; }
    static html(el, html) { if (el.innerHTML !== html)
        el.innerHTML = html; }
    static flag(el, name, on) { if (el.classList.contains(name) !== on)
        el.classList.toggle(name, on); }
}
class PhKeyboard {
    constructor() {
        this.held = new Set();
        this.onAct = () => undefined;
        window.addEventListener("keydown", (e) => this.down(e));
        window.addEventListener("keyup", (e) => { this.held.delete(PhKeyboard.keyOf(e)); });
        window.addEventListener("blur", () => this.held.clear());
    }
    static keyOf(e) { return PhKeyboard.MOVE[e.key] ? e.key : e.code; }
    down(e) {
        const target = e.target, key = PhKeyboard.keyOf(e);
        if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
            return;
        if (PhKeyboard.MOVE[key]) {
            e.preventDefault();
            this.held.add(key);
            return;
        }
        if (!e.repeat && e.code === "KeyK")
            this.onAct();
    }
    read() {
        let x = 0, z = 0;
        this.held.forEach((key) => { const move = PhKeyboard.MOVE[key]; if (move) {
            x += move[0];
            z += move[1];
        } });
        return { x: Math.sign(x), z: Math.sign(z) };
    }
}
PhKeyboard.MOVE = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
};
class PhJoystick {
    constructor(zone) {
        this.zone = zone;
        this.pointer = null;
        this.dx = 0;
        this.dy = 0;
        this.ox = 0;
        this.oy = 0;
        this.base = PhDom.el("joyBase");
        this.knob = PhDom.el("joyKnob");
        zone.addEventListener("pointerdown", (e) => this.press(e));
        zone.addEventListener("pointermove", (e) => { if (e.pointerId === this.pointer) {
            this.dx = e.clientX - this.ox;
            this.dy = e.clientY - this.oy;
            this.paint();
        } });
        zone.addEventListener("pointerup", (e) => { if (e.pointerId === this.pointer)
            this.reset(); });
        zone.addEventListener("pointercancel", (e) => { if (e.pointerId === this.pointer)
            this.reset(); });
    }
    press(e) {
        if (this.pointer !== null || !this.base.offsetWidth)
            return;
        const box = this.base.getBoundingClientRect(), ox = box.left + box.width / 2, oy = box.top + box.height / 2;
        if (Math.hypot(e.clientX - ox, e.clientY - oy) > box.width * 1.4)
            return;
        this.pointer = e.pointerId;
        this.ox = ox;
        this.oy = oy;
        this.dx = e.clientX - ox;
        this.dy = e.clientY - oy;
        try {
            this.zone.setPointerCapture(e.pointerId);
        }
        catch (error) {
            this.pointer = e.pointerId;
        }
        e.preventDefault();
        this.paint();
    }
    reset() { this.pointer = null; this.dx = this.dy = 0; this.paint(); }
    paint() {
        const r = this.base.offsetWidth / 2 || 60, d = Math.hypot(this.dx, this.dy), k = d > r ? r / d : 1;
        this.knob.style.transform = "translate(" + this.dx * k + "px," + this.dy * k + "px)";
        PhDom.flag(this.base, "on", this.pointer !== null);
    }
    read() { return this.pointer === null || Math.hypot(this.dx, this.dy) < PhJoystick.DEAD ? { x: 0, z: 0 } : { x: this.dx, z: this.dy }; }
}
PhJoystick.DEAD = 9;
class PhInput {
    constructor() {
        this.keyboard = new PhKeyboard();
        this.joystick = new PhJoystick(PhDom.el("touchZone"));
    }
    direction() { const stick = this.joystick.read(); return stick.x || stick.z ? stick : this.keyboard.read(); }
}
class PhPadButton {
    constructor(el, onPress) {
        this.el = el;
        this.name = el.querySelector(".padName");
        this.badge = el.querySelector(".padBadge");
        this.fill = el.querySelector(".padFill");
        el.addEventListener("pointerdown", (e) => { e.preventDefault(); onPress(); });
        el.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
    }
    role(role) { this.el.dataset.look = role; PhDom.text(this.name, PhWords.BUTTON[role]); }
    show(state) {
        PhDom.text(this.badge, state.badge);
        PhDom.flag(this.el, "dim", !state.ready);
        PhDom.flag(this.el, "hot", state.hot);
        const scale = "scaleY(" + (1 - Math.max(0, Math.min(1, state.fill))).toFixed(2) + ")";
        if (this.fill.style.transform !== scale)
            this.fill.style.transform = scale;
    }
}
class PhCatchFeed {
    constructor() {
        this.root = PhDom.el("feed");
    }
    add(hunter, prey) {
        const line = document.createElement("div");
        line.className = "feedLine";
        line.innerHTML = "<b>" + PhDom.esc(hunter) + "</b><i class=\"icoHammer\"></i><b class=\"prey\">" + PhDom.esc(prey) + "</b>";
        this.root.appendChild(line);
        while (this.root.childElementCount > PhCatchFeed.LIMIT)
            this.root.firstElementChild.remove();
        window.setTimeout(() => line.remove(), PhCatchFeed.KEEP_MS);
    }
    clear() { this.root.textContent = ""; }
}
PhCatchFeed.KEEP_MS = 5000;
PhCatchFeed.LIMIT = 2;
class PhStarGauge {
    constructor() {
        this.root = PhDom.el("starCells");
        this.number = PhDom.el("starNumber");
        this.shown = 0;
        this.root.innerHTML = "<i></i>".repeat(PhBalance.STAR_GOAL);
    }
    paint(score) {
        if (score !== this.shown) {
            this.root.classList.remove("up");
            void this.root.offsetWidth;
            if (score > this.shown)
                this.root.classList.add("up");
            this.shown = score;
        }
        Array.from(this.root.children).forEach((cell, k) => PhDom.flag(cell, "on", k < score));
        PhDom.text(this.number, score + "/" + PhBalance.STAR_GOAL);
    }
}
class PhBoltGauge {
    constructor() {
        this.root = PhDom.el("boltGauge");
        this.fill = PhDom.el("boltFill");
        this.seconds = PhDom.el("boltSeconds");
        PhDom.text(PhDom.el("boltName"), PhWords.BOLT);
    }
    paint(time) {
        const left = PhStorm.until(Math.max(0, time)), over = left === Infinity, scale = "scaleX(" + PhStorm.charge(time).toFixed(3) + ")";
        PhDom.flag(this.root, "over", over && !PhStorm.on(time));
        PhDom.flag(this.root, "soon", !over && left <= PhBalance.BOLT_WARNING);
        PhDom.flag(this.root, "strike", PhStorm.on(time));
        if (this.fill.style.transform !== scale)
            this.fill.style.transform = scale;
        PhDom.text(this.seconds, over ? "" : String(Math.ceil(left)));
    }
}
class PhLiveBoard {
    constructor() {
        this.root = PhDom.el("liveBoard");
        this.body = PhDom.el("liveBoardBody");
    }
    hide() { PhDom.show(this.root, false); }
    show(match, mySeat) {
        this.body.innerHTML = this.group("hunter", match, mySeat) + this.group("hider", match, mySeat);
        PhDom.show(this.root, true);
    }
    group(role, match, mySeat) {
        const [first, second] = PhWords.BOARD[role];
        return "<tr class=\"head " + role + "\"><th>" + PhWords.ROLE[role] + "</th><th>" + first + "</th><th>" + second + "</th></tr>" + match.seats.filter((seat) => seat.role === role).map((seat) => this.row(seat, mySeat)).join("");
    }
    row(seat, mySeat) {
        const [first, second] = seat.role === "hunter" ? [seat.catches, seat.misses] : [seat.stars, seat.caught];
        return "<tr class=\"" + (seat.index === mySeat ? "mine" : "") + "\"><td>" + PhDom.esc(seat.record.nick) + "</td><td>" + first + "</td><td>" + second + "</td></tr>";
    }
}
class PhMiniMap {
    constructor(mansion) {
        this.root = PhDom.el("miniMap");
        this.dots = [];
        this.used = 0;
        this.width = 0;
        this.height = 0;
        this.paintRooms(mansion);
        window.addEventListener("resize", () => { this.width = 0; });
    }
    paintRooms(mansion) {
        const canvas = this.root.querySelector("canvas"), c = canvas.getContext("2d"), scale = PhMiniMap.SCALE;
        canvas.width = PhMansion.HALF_X * 2 * scale;
        canvas.height = PhMansion.HALF_Z * 2 * scale;
        c.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
        const fill = (box, paint) => { c.fillStyle = paint; c.fillRect(box.x0, box.z0, box.x1 - box.x0, box.z1 - box.z0); };
        fill({ x0: -PhMansion.HALF_X, x1: PhMansion.HALF_X, z0: -PhMansion.HALF_Z, z1: PhMansion.HALF_Z }, "#8A7A8C");
        mansion.rooms.forEach((room) => fill(room.box, PhMiniMap.TINTS[room.name]));
        mansion.walls.forEach((wall) => fill({ x0: wall.x0 - 0.15, x1: wall.x1 + 0.15, z0: wall.z0 - 0.15, z1: wall.z1 + 0.15 }, "#E2C79A"));
    }
    show(on) { PhDom.show(this.root, on); this.width = 0; }
    measure() {
        if (!this.width) {
            this.width = this.root.clientWidth;
            this.height = this.root.clientHeight;
        }
        return this.width > 0;
    }
    put(look, x, z) {
        if (this.used >= this.dots.length) {
            this.dots.push(document.createElement("i"));
            this.root.appendChild(this.dots[this.used]);
        }
        const dot = this.dots[this.used++], at = "translate(" + ((x / PhMansion.HALF_X + 1) / 2 * this.width).toFixed(1) + "px," + ((z / PhMansion.HALF_Z + 1) / 2 * this.height).toFixed(1) + "px)";
        if (dot.className !== look)
            dot.className = look;
        if (dot.style.transform !== at)
            dot.style.transform = at;
        PhDom.show(dot, true);
    }
    paint(match, me, time) {
        if (!this.measure())
            return;
        this.used = 0;
        if (me.role === "hider")
            match.stars.forEach((star) => this.put("star", star.x, star.z));
        match.sparks.forEach((spark) => { if (time >= spark.t && time - spark.t < PhBalance.SPARK_SECONDS)
            this.put("spark", spark.x, spark.z); });
        match.seats.forEach((seat) => {
            if (seat === me || seat.role !== me.role || !seat.alive)
                return;
            const at = match.poseOf(seat);
            this.put("mate " + seat.role, at.x, at.z);
        });
        if (me.alive) {
            const at = match.poseOf(me);
            this.put("me", at.x, at.z);
        }
        for (let k = this.used; k < this.dots.length; k++)
            PhDom.show(this.dots[k], false);
    }
}
PhMiniMap.SCALE = 6;
PhMiniMap.TINTS = { study: "#6B5560", parlor: "#7A4B5E", bedroom: "#5F589A", dining: "#7B6450", hall: "#8A6658", treasure: "#625E80", kitchen: "#527480", foyer: "#75605A", greenhouse: "#4E7763" };
class PhFlashText {
    constructor(el) {
        this.el = el;
        this.timer = 0;
    }
    show(text, look, seconds) {
        window.clearTimeout(this.timer);
        this.el.className = "flashText " + look;
        this.el.textContent = text;
        this.el.hidden = false;
        void this.el.offsetWidth;
        this.el.classList.add("pop");
        this.timer = window.setTimeout(() => this.hide(), seconds * 1000);
    }
    hide() { window.clearTimeout(this.timer); this.el.hidden = true; }
}
class PhThunderClap {
    static samples(rate) {
        const out = new Float32Array(Math.floor(rate * PhThunderClap.SECONDS)), dull = Math.exp(-2 * Math.PI * 110 / rate), soft = Math.exp(-2 * Math.PI * 900 / rate);
        let deep = 0, deeper = 0, low = 0, peak = 0;
        for (let k = 0; k < out.length; k++) {
            const t = k / rate, white = Math.random() * 2 - 1;
            deep = deep * dull + white * (1 - dull);
            deeper = deeper * dull + deep * (1 - dull);
            low = low * soft + white * (1 - soft);
            out[k] = (white - low) * 0.75 * PhThunderClap.swell(PhThunderClap.CRACKS, t, 0.001) + (deep * 5 + deeper * 16) * PhThunderClap.swell(PhThunderClap.ROLLS, t, 0.07) * Math.min(1, (PhThunderClap.SECONDS - t) / 0.5);
            peak = Math.max(peak, Math.abs(out[k]));
        }
        return out.map((value) => value / peak * PhThunderClap.PEAK);
    }
    static swell(hits, t, rise) {
        return hits.reduce((sum, [at, size, fall]) => (t < at ? sum : sum + size * Math.min(1, (t - at) / rise) * Math.exp(-(t - at) / fall)), 0);
    }
    static buffer(context) {
        const samples = PhThunderClap.samples(context.sampleRate), buffer = context.createBuffer(1, samples.length, context.sampleRate);
        buffer.copyToChannel(samples, 0);
        return buffer;
    }
}
PhThunderClap.SECONDS = 1.3;
PhThunderClap.PEAK = 0.95;
PhThunderClap.CRACKS = [[0, 1, 0.03], [0.045, 0.6, 0.02], [0.09, 0.75, 0.05], [0.17, 0.35, 0.04]];
PhThunderClap.ROLLS = [[0.05, 1, 0.28], [0.4, 0.45, 0.25]];
class PhSound {
    constructor() {
        this.clap = null;
        this.context = null;
        this.noise = null;
        this.muted = false;
        window.addEventListener("pointerdown", () => this.wake());
        window.addEventListener("keydown", () => this.wake());
    }
    toggle() { this.muted = !this.muted; return this.muted; }
    wake() {
        if (this.context) {
            if (this.context.state === "suspended")
                void this.context.resume();
            return;
        }
        if (!window.AudioContext)
            return;
        this.context = new AudioContext();
        this.clap = PhThunderClap.buffer(this.context);
        this.noise = this.context.createBuffer(1, this.context.sampleRate * 0.5, this.context.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let k = 0; k < data.length; k++)
            data[k] = Math.random() * 2 - 1;
    }
    ready() { return this.muted || !this.context || this.context.state !== "running" ? null : this.context; }
    tone(from, to, seconds, type, volume, delay = 0) {
        const c = this.ready();
        if (!c)
            return;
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
    hiss(seconds, cutoff, volume) {
        const c = this.ready();
        if (!c || !this.noise)
            return;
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
    swing() { this.hiss(0.16, 2400, 0.12); }
    caught() { this.tone(170, 60, 0.18, "square", 0.16); this.hiss(0.25, 5200, 0.2); this.tone(520, 1180, 0.22, "triangle", 0.16, 0.14); }
    missed() { this.tone(260, 110, 0.22, "square", 0.1); this.hiss(0.12, 1600, 0.2); }
    morph() { this.tone(420, 900, 0.14, "sine", 0.14); this.hiss(0.12, 3600, 0.06); }
    star() { this.tone(880, 1320, 0.12, "triangle", 0.15); this.tone(1320, 1760, 0.2, "triangle", 0.13, 0.1); }
    thunder() {
        const c = this.ready();
        if (!c || !this.clap)
            return;
        const source = c.createBufferSource(), gain = c.createGain();
        source.buffer = this.clap;
        gain.gain.value = PhSound.THUNDER_VOLUME;
        source.connect(gain).connect(c.destination);
        source.start();
    }
    back() { this.tone(330, 660, 0.25, "sine", 0.14); }
    door() { this.tone(120, 70, 0.5, "sawtooth", 0.1); this.hiss(0.5, 900, 0.14); }
    tick() { this.tone(900, 900, 0.05, "sine", 0.08); }
    end(won) { (won ? [523, 659, 784, 1047] : [440, 392, 330, 262]).forEach((f, k) => this.tone(f, f, 0.24, "triangle", 0.16, k * 0.15)); }
}
PhSound.THUNDER_VOLUME = 0.2;
class PhWatchBar {
    constructor() {
        this.onPick = () => undefined;
        this.root = PhDom.el("watchBar");
        this.shown = "";
        this.root.addEventListener("click", (e) => {
            const button = e.target.closest("[data-seat]");
            if (button)
                this.onPick(Number(button.dataset.seat));
        });
    }
    hide() { PhDom.show(this.root, false); }
    show(match, watched) {
        const html = match.seats.filter((seat) => seat.role === "hunter").map((seat) => "<button type=\"button\" data-seat=\"" + seat.index + "\" class=\"" + (seat.index === watched ? "on" : "") + "\">" + PhDom.esc(seat.record.nick) + "</button>").join("");
        if (html !== this.shown) {
            this.shown = html;
            this.root.innerHTML = html;
        }
        PhDom.show(this.root, true);
    }
}
class PhResultPanel {
    constructor() {
        this.root = PhDom.el("resultBox");
    }
    hide() { PhDom.show(this.root, false); }
    show(view) {
        const { match, mySeat } = view, winner = match.winner || "hunter", awards = PhAwardJudge.of(match), won = mySeat < 0 ? null : match.seats[mySeat].role === winner, title = PhDom.el("resultTitle"), mine = PhDom.el("resultMine");
        PhDom.text(title, PhWords.WIN[winner]);
        title.dataset.role = winner;
        PhDom.text(mine, won === null ? "" : won ? PhWords.WON : PhWords.LOST);
        PhDom.flag(mine, "won", !!won);
        PhDom.html(PhDom.el("resultAwards"), this.award("furniture", awards.furniture, match) + this.award("rich", awards.rich, match) + this.award("sharp", awards.sharp, match));
        PhDom.html(PhDom.el("resultHunters"), this.rows("hunter", match, mySeat, (seat) => [String(seat.catches), String(seat.misses)]));
        PhDom.html(PhDom.el("resultHiders"), this.rows("hider", match, mySeat, (seat) => {
            const log = seat.log.at(match.endedAt);
            return [String(seat.stars), String(seat.caught), Math.round(log.longest) + "초", log.kind < 0 ? "—" : PhWords.kind(log.kind)];
        }));
        PhDom.show(this.root, true);
    }
    award(name, index, match) {
        if (index < 0)
            return "";
        const seat = match.seats[index], value = name === "furniture" ? Math.round(seat.log.at(match.endedAt).longest) + "초" : name === "rich" ? seat.stars + "개" : seat.catches + "번";
        return "<div class=\"award " + name + "\"><small>" + PhWords.AWARD[name] + "</small><b>" + PhDom.esc(seat.record.nick) + "</b><span>" + value + "</span></div>";
    }
    rows(role, match, mySeat, cells) {
        return match.seats.filter((seat) => seat.role === role).map((seat) => "<tr class=\"" + (seat.index === mySeat ? "me" : "") + "\"><td>" + PhDom.esc(seat.record.nick) + (seat.record.bot ? " <small>" + PhWords.BOT + "</small>" : "") + "</td>" + cells(seat).map((cell) => "<td>" + cell + "</td>").join("") + "</tr>").join("");
    }
}
class PhHud {
    constructor(mansion, onPress) {
        this.sound = new PhSound();
        this.feed = new PhCatchFeed();
        this.flash = new PhFlashText(PhDom.el("centerText"));
        this.board = new PhLiveBoard();
        this.watch = new PhWatchBar();
        this.result = new PhResultPanel();
        this.stars = new PhStarGauge();
        this.bolts = new PhBoltGauge();
        this.clock = PhDom.el("hudClock");
        this.count = PhDom.el("countBox");
        this.countName = PhDom.el("countName");
        this.countNumber = PhDom.el("countNumber");
        this.card = PhDom.el("roleCard");
        this.exposed = PhDom.el("exposed");
        this.introduced = false;
        this.map = new PhMiniMap(mansion);
        this.button = new PhPadButton(PhDom.el("btnAct"), onPress);
    }
    reset(playing) {
        ["hudTop", "controls", "feed"].forEach((id) => PhDom.show(PhDom.el(id), playing));
        this.map.show(playing);
        if (!playing)
            this.board.hide();
        this.watch.hide();
        this.result.hide();
        this.introduced = false;
        PhDom.text(PhDom.el("resultStreak"), "");
        [this.count, this.card, this.exposed].forEach((el) => PhDom.show(el, false));
        this.feed.clear();
        this.flash.hide();
    }
    introduce(role) {
        this.card.dataset.role = role;
        PhDom.text(PhDom.el("roleName"), PhWords.ROLE[role]);
        PhDom.text(PhDom.el("roleDuty"), PhWords.DUTY[role]);
        this.introduced = true;
        PhDom.show(this.card, true);
        this.button.role(role);
    }
    update(time, score, countdown) {
        const remain = Math.max(0, Math.ceil(PhBalance.MATCH_SECONDS - Math.max(0, time)));
        PhDom.text(this.clock, Math.floor(remain / 60) + ":" + String(remain % 60).padStart(2, "0"));
        PhDom.flag(this.clock, "late", remain <= PhBalance.LAST_SECONDS);
        this.stars.paint(score);
        this.bolts.paint(time);
        PhDom.show(this.card, this.introduced && time < 0);
        PhDom.show(this.count, !!countdown);
        if (!countdown)
            return;
        PhDom.text(this.countName, countdown.name);
        PhDom.text(this.countNumber, String(Math.max(1, countdown.seconds)));
    }
    expose(on) { PhDom.show(this.exposed, on); }
    showControls(on) { PhDom.show(PhDom.el("controls"), on); }
    finish(view) {
        this.result.show(view);
        PhDom.show(this.count, false);
        this.map.show(false);
    }
}
