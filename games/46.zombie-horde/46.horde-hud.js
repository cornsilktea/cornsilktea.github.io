"use strict";
class HordeRoundClock {
}
HordeRoundClock.ROUND_MS = 150000;
HordeRoundClock.HOLD_MS = 10000;
HordeRoundClock.RUSH_MS = 30000;
HordeRoundClock.BELL_LEFT_MS = [120000, 60000];
HordeRoundClock.BELL_ELAPSED_MS = HordeRoundClock.BELL_LEFT_MS.map((left) => HordeRoundClock.ROUND_MS - left);
class HordeHumanPing {
    static finalAt(elapsedMs) {
        return elapsedMs >= HordeHumanPing.FINAL_FROM_MS;
    }
    static activeAt(elapsedMs) {
        if (HordeHumanPing.finalAt(elapsedMs))
            return true;
        return elapsedMs >= HordeHumanPing.FIRST_MS && (elapsedMs - HordeHumanPing.FIRST_MS) % HordeHumanPing.PERIOD_MS < HordeHumanPing.SHOW_MS;
    }
    static fadeAt(elapsedMs) {
        if (HordeHumanPing.finalAt(elapsedMs))
            return 1 - (elapsedMs % HordeHumanPing.FINAL_PULSE_MS) / HordeHumanPing.FINAL_PULSE_MS;
        return 1 - ((elapsedMs - HordeHumanPing.FIRST_MS) % HordeHumanPing.PERIOD_MS) / HordeHumanPing.SHOW_MS;
    }
    static secondsUntilNext(elapsedMs) {
        const elapsed = Math.max(0, elapsedMs);
        const periodic = elapsed < HordeHumanPing.FIRST_MS ? HordeHumanPing.FIRST_MS - elapsed : HordeHumanPing.PERIOD_MS - ((elapsed - HordeHumanPing.FIRST_MS) % HordeHumanPing.PERIOD_MS);
        return Math.ceil(Math.max(0, Math.min(periodic, HordeHumanPing.FINAL_FROM_MS - elapsed)) / 1000);
    }
}
HordeHumanPing.PERIOD_MS = 20000;
HordeHumanPing.SHOW_MS = 3000;
HordeHumanPing.FIRST_MS = HordeRoundClock.HOLD_MS + 15000;
HordeHumanPing.FINAL_REVEAL_MS = 10000;
HordeHumanPing.FINAL_FROM_MS = HordeRoundClock.ROUND_MS - HordeHumanPing.FINAL_REVEAL_MS;
HordeHumanPing.FINAL_PULSE_MS = 1000;
class HordeRosterOrder {
    static sorted(rows) {
        return rows.slice().sort((a, b) => (HordeRosterOrder.RANK[a.role] - HordeRosterOrder.RANK[b.role]) || (a.since - b.since));
    }
}
HordeRosterOrder.RANK = { origin: 0, zombie: 1, human: 2 };
class HordeRosterView {
    constructor(box) {
        this.box = box;
        this.shownKey = "";
        this.nextAt = 0;
    }
    refresh(nowMs, readRows) {
        if (nowMs < this.nextAt)
            return;
        this.nextAt = nowMs + HordeRosterView.REFRESH_MS;
        this.render(HordeRosterOrder.sorted(readRows()));
    }
    reset() {
        this.nextAt = 0;
    }
    render(rows) {
        const key = JSON.stringify(rows.map((row) => [row.name, row.role, row.me]));
        if (key === this.shownKey)
            return;
        this.shownKey = key;
        this.box.textContent = "";
        this.box.classList.toggle("dense", rows.length >= HordeRosterView.DENSE_FROM);
        this.box.appendChild(HordeRosterView.summaryElement(rows));
        rows.forEach((row) => this.box.appendChild(HordeRosterView.rowElement(row)));
    }
    static summaryElement(rows) {
        const humans = rows.filter((row) => row.role === "human").length;
        const element = document.createElement("div");
        element.className = "zrSum";
        element.textContent = "🧑 인간 " + humans + " · 🧟 좀비 " + (rows.length - humans);
        return element;
    }
    static rowElement(row) {
        const element = document.createElement("div");
        element.className = "zrRow " + row.role + (row.me ? " me" : "");
        const name = document.createElement("span");
        name.className = "zrName";
        name.textContent = row.name;
        const role = document.createElement("span");
        role.className = "zrRole";
        role.textContent = "/ " + HordeRosterView.ROLE_LABELS[row.role];
        element.append(name, role);
        return element;
    }
}
HordeRosterView.REFRESH_MS = 200;
HordeRosterView.DENSE_FROM = 7;
HordeRosterView.ROLE_LABELS = { origin: "숙주좀비", zombie: "좀비", human: "인간" };
class HordeFloorSlab {
    constructor(y, area, holes) {
        this.y = y;
        this.area = area;
        this.holes = holes;
    }
    blocks(from, to) {
        if ((from.y - this.y) * (to.y - this.y) >= 0)
            return false;
        const k = (this.y - from.y) / (to.y - from.y);
        const x = from.x + (to.x - from.x) * k, z = from.z + (to.z - from.z) * k;
        return HordeFloorSlab.inside(this.area, x, z) && !this.holes.some((hole) => HordeFloorSlab.inside(hole, x, z));
    }
    static inside(rect, x, z) {
        return x >= rect.x0 && x <= rect.x1 && z >= rect.z0 && z <= rect.z1;
    }
}
class HordeBodySight {
    constructor(onScreen, boxesNear, slab) {
        this.onScreen = onScreen;
        this.boxesNear = boxesNear;
        this.slab = slab;
    }
    visiblePoints(eye, body) {
        const dx = body.x - eye.x, dz = body.z - eye.z, length = Math.hypot(dx, dz) || 1;
        const sideX = -dz / length, sideZ = dx / length, margin = HordeBodySight.MARGIN;
        const boxes = this.boxesNear(Math.min(eye.x, body.x) - margin, Math.max(eye.x, body.x) + margin, Math.min(eye.z, body.z) - margin, Math.max(eye.z, body.z) + margin);
        const spot = HordeBodySight.spot;
        let visible = 0;
        for (const point of HordeBodySight.BODY_POINTS) {
            spot.x = body.x + sideX * point[0];
            spot.y = body.y + point[1];
            spot.z = body.z + sideZ * point[0];
            if (this.onScreen(spot) && !this.slab.blocks(eye, spot) && !HordeBodySight.rayHitsAny(eye, spot, boxes))
                visible++;
        }
        return visible;
    }
    static rayHitsAny(from, to, boxes) {
        for (const box of boxes)
            if (HordeBodySight.rayHits(from, to, box))
                return true;
        return false;
    }
    static rayHits(from, to, box) {
        let enter = 0, leave = 1;
        const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
        if (Math.abs(dx) < 1e-9) {
            if (from.x < box.x0 || from.x > box.x1)
                return false;
        }
        else {
            const a = (box.x0 - from.x) / dx, b = (box.x1 - from.x) / dx;
            enter = Math.max(enter, Math.min(a, b));
            leave = Math.min(leave, Math.max(a, b));
            if (enter > leave)
                return false;
        }
        if (Math.abs(dy) < 1e-9) {
            if (from.y < box.y0 || from.y > box.y1)
                return false;
        }
        else {
            const a = (box.y0 - from.y) / dy, b = (box.y1 - from.y) / dy;
            enter = Math.max(enter, Math.min(a, b));
            leave = Math.min(leave, Math.max(a, b));
            if (enter > leave)
                return false;
        }
        if (Math.abs(dz) < 1e-9) {
            if (from.z < box.z0 || from.z > box.z1)
                return false;
        }
        else {
            const a = (box.z0 - from.z) / dz, b = (box.z1 - from.z) / dz;
            enter = Math.max(enter, Math.min(a, b));
            leave = Math.min(leave, Math.max(a, b));
            if (enter > leave)
                return false;
        }
        return enter < HordeBodySight.RAY_END;
    }
}
HordeBodySight.BODY_POINTS = [[0, 1.6], [0, 1.2], [-0.24, 1.12], [0.24, 1.12], [0, 0.8], [-0.12, 0.35], [0.12, 0.35]];
HordeBodySight.CHEST_HEIGHT = 1.1;
HordeBodySight.RAY_END = 0.995;
HordeBodySight.MARGIN = 0.4;
HordeBodySight.spot = { x: 0, y: 0, z: 0 };
class HordeNameTagRule {
    static distanceAt(fog, share) {
        return fog.near + (fog.far - fog.near) * share;
    }
    static withinRange(shown, distance, fog) {
        return distance <= HordeNameTagRule.distanceAt(fog, shown ? HordeNameTagRule.KEEP_FOG : HordeNameTagRule.SHOW_FOG);
    }
    static shows(shown, visiblePoints) {
        return visiblePoints >= (shown ? HordeNameTagRule.KEEP_POINTS : HordeNameTagRule.SHOW_POINTS);
    }
}
HordeNameTagRule.SHOW_POINTS = 5;
HordeNameTagRule.KEEP_POINTS = 4;
HordeNameTagRule.SHOW_FOG = 0.5;
HordeNameTagRule.KEEP_FOG = 0.6;
