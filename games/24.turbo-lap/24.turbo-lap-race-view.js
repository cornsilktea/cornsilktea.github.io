"use strict";
class TurboTeamPalette {
    static of(team) { return team ? TurboTeamPalette.TEAMS[team] : TurboTeamPalette.SOLO; }
    static underLight(team) { return team ? TurboTeamPalette.UNDER_LIGHTS[team] : undefined; }
}
TurboTeamPalette.SOLO = "#2A2F45";
TurboTeamPalette.TEAMS = { blue: "#1F6FE0", red: "#D93A2B" };
TurboTeamPalette.UNDER_LIGHTS = { blue: "#3D8BFF", red: "#FF4A3A" };
class TurboNameTag {
    constructor(three) {
        this.canvas = document.createElement("canvas");
        this.drawn = "";
        this.canvas.width = TurboNameTag.WIDTH;
        this.canvas.height = TurboNameTag.HEIGHT;
        this.texture = new three.CanvasTexture(this.canvas);
        this.texture.colorSpace = three.SRGBColorSpace;
        this.material = new three.SpriteMaterial({ map: this.texture, transparent: true, depthWrite: false, fog: false, toneMapped: false });
        this.sprite = new three.Sprite(this.material);
        this.sprite.center.set(0.5, 0);
        this.sprite.renderOrder = 5;
    }
    place(car, distance) {
        this.sprite.visible = distance < TurboNameTag.HIDE_FROM_M;
        if (!this.sprite.visible)
            return;
        this.draw(car);
        const height = Math.min(TurboNameTag.MAX_HEIGHT_M, Math.max(TurboNameTag.MIN_HEIGHT_M, distance * TurboNameTag.SIZE_PER_M));
        this.sprite.scale.set(height * TurboNameTag.WIDTH / TurboNameTag.HEIGHT, height, 1);
        this.sprite.position.set(car.x, car.y + TurboNameTag.LIFT_M, car.z);
        this.material.opacity = Math.min(1, (TurboNameTag.HIDE_FROM_M - distance) / (TurboNameTag.HIDE_FROM_M - TurboNameTag.FADE_FROM_M));
    }
    dispose() { this.texture.dispose(); this.material.dispose(); }
    draw(car) {
        const key = car.team + "|" + car.name;
        if (this.drawn === key)
            return;
        this.drawn = key;
        const context = this.canvas.getContext("2d"), w = TurboNameTag.WIDTH, h = TurboNameTag.HEIGHT;
        context.clearRect(0, 0, w, h);
        const font = this.fittingFont(context, car.name, w - 56), plate = Math.min(w - 8, context.measureText(car.name).width + 52), left = (w - plate) / 2;
        context.font = font;
        context.beginPath();
        context.roundRect(left, 6, plate, h - 30, 14);
        context.moveTo(w / 2 - 13, h - 25);
        context.lineTo(w / 2, h - 6);
        context.lineTo(w / 2 + 13, h - 25);
        context.fillStyle = TurboTeamPalette.of(car.team);
        context.fill();
        context.beginPath();
        context.roundRect(left, 6, plate, h - 30, 14);
        context.lineWidth = 4;
        context.strokeStyle = "rgba(255,255,255,0.92)";
        context.stroke();
        context.fillStyle = "#FFFFFF";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(car.name, w / 2, 41);
        this.texture.needsUpdate = true;
    }
    fittingFont(context, name, room) {
        let size = TurboNameTag.FONT_PX;
        do {
            context.font = "800 " + size + "px \"Nanum Gothic\", \"Malgun Gothic\", sans-serif";
            size -= 4;
        } while (context.measureText(name).width > room && size >= TurboNameTag.MIN_FONT_PX);
        return context.font;
    }
}
TurboNameTag.WIDTH = 384;
TurboNameTag.HEIGHT = 96;
TurboNameTag.FONT_PX = 46;
TurboNameTag.MIN_FONT_PX = 26;
TurboNameTag.LIFT_M = 1.25;
TurboNameTag.SIZE_PER_M = 0.046;
TurboNameTag.MIN_HEIGHT_M = 0.62;
TurboNameTag.MAX_HEIGHT_M = 5;
TurboNameTag.FADE_FROM_M = 160;
TurboNameTag.HIDE_FROM_M = 220;
class TurboNameTags {
    constructor(three, scene) {
        this.three = three;
        this.scene = scene;
        this.tags = new Map();
    }
    update(cars, camera) {
        const shown = new Set(cars.map(car => car.id));
        this.tags.forEach((tag, id) => { if (!shown.has(id))
            this.remove(id, tag); });
        cars.forEach(car => this.tagOf(car.id).place(car, Math.hypot(camera.position.x - car.x, camera.position.y - car.y, camera.position.z - car.z)));
    }
    clear() { this.tags.forEach((tag, id) => this.remove(id, tag)); }
    tagOf(id) {
        let tag = this.tags.get(id);
        if (!tag) {
            tag = new TurboNameTag(this.three);
            this.tags.set(id, tag);
            this.scene.add(tag.sprite);
        }
        return tag;
    }
    remove(id, tag) { this.scene.remove(tag.sprite); tag.dispose(); this.tags.delete(id); }
}
class TurboSettledPlaces {
    constructor() {
        this.order = [];
        this.gaps = new Map();
        this.gapsAt = -Infinity;
        this.aheadSince = new Map();
    }
    clear() { this.order = []; this.gaps.clear(); this.gapsAt = -Infinity; this.aheadSince.clear(); }
    update(ranking, nowMs) {
        const place = new Map(ranking.map((racer, index) => [racer.id, index])), racers = new Map(ranking.map(racer => [racer.id, racer]));
        const kept = this.order.filter(id => racers.has(id));
        ranking.forEach((racer, index) => { if (!kept.includes(racer.id))
            kept.splice(index, 0, racer.id); });
        this.noteOvertakes(kept, place, nowMs);
        const changed = this.settle(kept, racers, place, nowMs) || kept.length !== this.order.length;
        this.order = kept;
        if (changed || nowMs - this.gapsAt >= TurboSettledPlaces.GAP_REFRESH_MS)
            this.measureGaps(racers, nowMs);
        return kept;
    }
    gapOf(id) { return this.gaps.get(id) || 0; }
    noteOvertakes(order, place, nowMs) {
        order.forEach((front, index) => order.slice(index + 1).forEach(back => {
            const key = back + ">" + front;
            if (place.get(back) > place.get(front))
                this.aheadSince.delete(key);
            else if (!this.aheadSince.has(key))
                this.aheadSince.set(key, nowMs);
        }));
    }
    settle(order, racers, place, nowMs) {
        let changed = false;
        for (let pass = 1; pass < order.length; pass++)
            for (let at = 1; at < order.length; at++) {
                const front = racers.get(order[at - 1]), back = racers.get(order[at]);
                if (place.get(back.id) > place.get(front.id) || !this.accepted(front, back, nowMs))
                    continue;
                order[at - 1] = back.id;
                order[at] = front.id;
                changed = true;
                this.aheadSince.delete(back.id + ">" + front.id);
            }
        return changed;
    }
    accepted(front, back, nowMs) {
        const since = this.aheadSince.get(back.id + ">" + front.id);
        return back.finished || back.metres - front.metres >= TurboSettledPlaces.CLEAR_LEAD_M || (since !== undefined && nowMs - since >= TurboSettledPlaces.HOLD_MS);
    }
    measureGaps(racers, nowMs) {
        const lead = racers.get(this.order[0]);
        this.gapsAt = nowMs;
        racers.forEach(racer => this.gaps.set(racer.id, lead ? Math.max(0, Math.round(lead.metres - racer.metres)) : 0));
    }
}
TurboSettledPlaces.HOLD_MS = 1200;
TurboSettledPlaces.CLEAR_LEAD_M = 15;
TurboSettledPlaces.GAP_REFRESH_MS = 500;
class TurboRaceBoard {
    constructor(box) {
        this.box = box;
        this.rows = new Map();
        this.time = this.append(box, "div", "rbTime");
        this.list = this.append(box, "div", "rbList");
    }
    show(visible, spectating) {
        this.box.hidden = !visible;
        this.box.classList.toggle("spectating", spectating);
        this.time.hidden = !spectating;
    }
    clear() { this.rows.forEach(row => row.remove()); this.rows.clear(); }
    render(rows, timeText) {
        const live = new Set(rows.map(row => row.id));
        this.rows.forEach((element, id) => { if (!live.has(id)) {
            element.remove();
            this.rows.delete(id);
        } });
        this.write(this.time, timeText);
        this.list.style.height = rows.length * TurboRaceBoard.ROW_PX + "px";
        rows.forEach((row, index) => this.renderRow(row, index));
    }
    renderRow(row, index) {
        const element = this.rows.get(row.id) || this.addRow(row.id), [place, strip, name, detail] = [...element.children];
        element.classList.toggle("mine", row.mine);
        element.classList.toggle("first", index === 0);
        const top = "translateY(" + index * TurboRaceBoard.ROW_PX + "px)";
        if (element.style.transform !== top)
            element.style.transform = top;
        strip.hidden = !row.team;
        if (row.team)
            strip.style.background = TurboTeamPalette.of(row.team);
        this.write(place, String(index + 1));
        this.write(name, row.name);
        this.write(detail, row.detail);
    }
    addRow(id) {
        const element = this.append(this.list, "div", "rbRow");
        [["b", "rbPlace"], ["i", "rbTeam"], ["span", "rbName"], ["small", "rbDetail"]].forEach(([tag, name]) => this.append(element, tag, name));
        this.rows.set(id, element);
        return element;
    }
    append(parent, tag, className) {
        const element = document.createElement(tag);
        element.className = className;
        parent.appendChild(element);
        return element;
    }
    write(element, text) { if (element.textContent !== text)
        element.textContent = text; }
}
TurboRaceBoard.ROW_PX = 34;
