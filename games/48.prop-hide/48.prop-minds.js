"use strict";
class PhNature {
    constructor(random) {
        this.react = random.between(0.3, 0.8);
        this.bold = random.next();
        this.sharp = random.between(0.6, 1);
    }
}
class PhSuspicion {
    constructor(match, random, nature) {
        this.match = match;
        this.random = random;
        this.nature = nature;
        this.scores = new Map();
        this.glimpses = new Map();
        this.hunches = new Map();
        this.heard = new Set();
        this.sparks = [];
        this.lead = null;
        this.studied = match.mansion.rooms.map(() => 0);
        this.visited = match.mansion.rooms.map(() => -Infinity);
    }
    static spot(body) { return body.kind + ":" + Math.round(body.pose.x * 20) + ":" + Math.round(body.pose.z * 20); }
    lastVisit(room) { return this.visited[room]; }
    look(from, seen, time, step, bolt) {
        this.hear(time);
        for (const body of seen)
            this.examine(from, body, time, bolt);
        this.hunches.forEach((hunch, id) => {
            const last = this.glimpses.get(id);
            if (time - last.at <= PhSuspicion.LINKED_SECONDS)
                return;
            if (time - hunch.at < 2)
                this.lead = { x: last.x, z: last.z, at: time };
            this.hunches.delete(id);
        });
        const room = this.match.mansion.roomAt(from.x, from.z);
        if (room) {
            this.studied[room.index] += step;
            this.visited[room.index] = time;
        }
    }
    hear(time) {
        for (const spark of this.match.sparks)
            if (!this.heard.has(spark)) {
                this.heard.add(spark);
                this.sparks.push(spark);
                this.lead = { x: spark.x, z: spark.z, at: time };
            }
        this.sparks = this.sparks.filter((spark) => time - spark.t < PhSuspicion.SPARK_MEMORY);
    }
    examine(from, body, time, bolt) {
        const { x, z, still } = body.pose, before = this.glimpses.get(body.id), linked = !!before && time - before.at <= PhSuspicion.LINKED_SECONDS;
        const moved = !still || (linked && !!before && (before.kind !== body.kind || Math.hypot(before.x - x, before.z - z) > 0.05));
        this.glimpses.set(body.id, { kind: body.kind, x, z, at: time });
        if (moved && this.random.chance(this.noticing(from, body, bolt))) {
            const hunch = this.hunches.get(body.id);
            if (hunch)
                hunch.at = time;
            else
                this.hunches.set(body.id, { since: time, at: time });
        }
        if (!still)
            return;
        const spot = PhSuspicion.spot(body), known = this.scores.get(spot);
        if (this.hunches.has(body.id))
            this.scores.set(spot, Math.max(known || 0, PhSuspicion.MOVED));
        else if (known === undefined)
            this.scores.set(spot, this.firstThought(body));
    }
    noticing(from, body, bolt) {
        if (bolt)
            return PhSuspicion.BOLT_NOTICE * this.nature.sharp;
        const far = Math.min(1, Math.hypot(body.pose.x - from.x, body.pose.z - from.z) / PhBalance.HUNTER_SIGHT);
        return (PhSuspicion.NOTICE_NEAR + (PhSuspicion.NOTICE_FAR - PhSuspicion.NOTICE_NEAR) * far) * this.nature.sharp;
    }
    firstThought(body) {
        const room = this.match.mansion.roomAt(body.pose.x, body.pose.z);
        let score = this.random.between(0, 0.15);
        if (!room)
            return score;
        if (!PhLayout.belongs(room.name, body.kind) && this.random.chance(PhSuspicion.SPOT_STRANGE * this.nature.sharp))
            score += PhSuspicion.STRANGE;
        if (this.studied[room.index] >= PhSuspicion.STUDY_SECONDS && this.random.chance(PhSuspicion.SPOT_FRESH * this.nature.sharp))
            score += PhSuspicion.FRESH;
        return score;
    }
    ofBody(body, time) {
        const hunch = this.hunches.get(body.id), ready = !!hunch && time - hunch.since >= this.nature.react;
        if (!body.pose.still)
            return ready ? PhSuspicion.MOVED : 0;
        const base = this.scores.get(PhSuspicion.spot(body)) || 0;
        if (hunch && !ready)
            return 0;
        return base + (base >= 0 && this.sparks.some((spark) => PhSpace.gap(body.solid.box, spark.x, spark.z) < PhSuspicion.SPARK_REACH) ? PhSuspicion.SPARK : 0);
    }
    settle(body, score) { this.hunches.delete(body.id); this.scores.set(PhSuspicion.spot(body), score); }
}
PhSuspicion.LINKED_SECONDS = 0.5;
PhSuspicion.STUDY_SECONDS = 1.6;
PhSuspicion.NOTICE_NEAR = 0.15;
PhSuspicion.NOTICE_FAR = 0.03;
PhSuspicion.BOLT_NOTICE = 0.12;
PhSuspicion.MOVED = 1;
PhSuspicion.STRANGE = 0.55;
PhSuspicion.FRESH = 0.4;
PhSuspicion.SPARK = 0.4;
PhSuspicion.SPARK_REACH = 1.8;
PhSuspicion.SPARK_MEMORY = 10;
PhSuspicion.SPOT_STRANGE = 0.35;
PhSuspicion.SPOT_FRESH = 0.35;
class PhAlarm {
    constructor(match, seat, nature) {
        this.match = match;
        this.seat = seat;
        this.nature = nature;
        this.shadows = new Map();
        this.exposedAt = -Infinity;
    }
    reset() { this.shadows.clear(); this.exposedAt = -Infinity; }
    look(pose, time) {
        for (const hunter of this.match.seats) {
            if (hunter.role !== "hunter")
                continue;
            const at = this.match.hunterPose(hunter.index);
            if (!this.match.sight.seesPoint(pose, this.seat.body, PhBalance.HIDER_SIGHT, at.x, at.z))
                continue;
            const before = this.shadows.get(hunter.index), far = Math.hypot(at.x - pose.x, at.z - pose.z) || 0.01;
            const since = before && time - before.at <= PhAlarm.LINKED_SECONDS ? before.since : time;
            const facing = (Math.sin(at.yaw) * (pose.x - at.x) + Math.cos(at.yaw) * (pose.z - at.z)) / far;
            this.shadows.set(hunter.index, { x: at.x, z: at.z, at: time, since, far, facing: at.still ? 0 : facing, stunned: time < hunter.stunUntil });
            if (!pose.still && far < PhBalance.HUNTER_SIGHT)
                this.exposedAt = time;
        }
    }
    nearest(time) {
        let best = null;
        this.shadows.forEach((one) => { if (time - one.at <= PhAlarm.LINKED_SECONDS && time - one.since >= this.nature.react && (!best || one.far < best.far))
            best = one; });
        return best;
    }
    mood(time, urgent) {
        const near = this.nearest(time);
        if (!near)
            return this.fresh(time) && !urgent ? "still" : "free";
        if (near.stunned)
            return "free";
        if (near.far < PhAlarm.FLEE_FAR && near.facing > 0.5 && time - this.exposedAt < PhAlarm.EXPOSED_SECONDS && this.escape(near))
            return "flee";
        const safe = (near.facing < -0.2 ? PhAlarm.BEHIND_FAR : PhAlarm.SAFE_FAR) - PhAlarm.BOLD_STEP * this.nature.bold - (urgent ? 2 : 0);
        return near.far > safe ? "free" : "still";
    }
    escape(near) {
        const here = this.match.poseOf(this.seat), room = this.match.mansion.roomAt(here.x, here.z);
        if (!room)
            return null;
        return this.match.mansion.doorsOf(room.index).find((door) => Math.hypot(door.x - here.x, door.z - here.z) * PhAlarm.HEAD_START < Math.min(near.far + 1, Math.hypot(door.x - near.x, door.z - near.z))) || null;
    }
    fresh(time) {
        const hold = PhAlarm.HOLD_SECONDS * (1.3 - this.nature.bold);
        return Array.from(this.shadows.values()).some((one) => time - one.at < hold && time - one.since >= this.nature.react && one.far < PhAlarm.SAFE_FAR && one.facing > -0.2);
    }
    worry(at, time) {
        let worst = 0;
        this.shadows.forEach((one) => { const age = time - one.at; if (age < PhAlarm.MEMORY_SECONDS)
            worst = Math.max(worst, (1 - age / PhAlarm.MEMORY_SECONDS) * Math.max(0, 1 - Math.hypot(one.x - at.x, one.z - at.z) / 12)); });
        return worst;
    }
}
PhAlarm.LINKED_SECONDS = 0.5;
PhAlarm.HOLD_SECONDS = 4;
PhAlarm.SAFE_FAR = 15;
PhAlarm.BEHIND_FAR = 12;
PhAlarm.BOLD_STEP = 3;
PhAlarm.FLEE_FAR = 6.5;
PhAlarm.EXPOSED_SECONDS = 2.5;
PhAlarm.HEAD_START = 1.5;
PhAlarm.MEMORY_SECONDS = 6;
class PhStarChoice {
    constructor(match, seat, alarm, nature) {
        this.match = match;
        this.seat = seat;
        this.alarm = alarm;
        this.nature = nature;
    }
    pick(from, random, time, urgent, waited) {
        let best = null, least = urgent ? Infinity : PhStarChoice.LIMIT + waited * PhStarChoice.LONGING;
        for (const star of this.match.stars) {
            const far = Math.hypot(star.x - from.x, star.z - from.z), cost = far + random.between(0, PhStarChoice.WANDER) + this.alarm.worry(star, time) * PhStarChoice.WORRY * (1.2 - 0.6 * this.nature.bold) + (this.taken(star, far) ? PhStarChoice.MATE : 0);
            if (cost < least) {
                best = star;
                least = cost;
            }
        }
        return best;
    }
    taken(star, far) {
        return this.match.seats.some((mate) => {
            if (mate.role !== "hider" || mate === this.seat || !mate.alive)
                return false;
            const at = this.match.poseOf(mate), gap = Math.hypot(at.x - star.x, at.z - star.z);
            return gap < far && gap < PhStarChoice.MATE_NEAR;
        });
    }
}
PhStarChoice.WANDER = 5;
PhStarChoice.WORRY = 40;
PhStarChoice.MATE = 14;
PhStarChoice.MATE_NEAR = 6;
PhStarChoice.LIMIT = 42;
PhStarChoice.LONGING = 4;
