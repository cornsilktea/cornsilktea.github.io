"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanRoster = exports.LanSignalLevel = void 0;
class LanSignalLevel {
    static GOOD_MS = 40;
    static WARN_MS = 100;
    static SILENT_MS = 3000;
    static KEEP_GONE_MS = 60000;
    static SAMPLES = 5;
}
exports.LanSignalLevel = LanSignalLevel;
class LanRoster {
    students = new Map();
    join(connection, uid, name, address) {
        const now = Date.now();
        this.students.set(connection, { uid, name, address, connectedAt: now, samples: [], rawPing: null, heardAt: now, hidden: false, resumedAt: 0, place: "", page: "", activity: null, goneAt: 0 });
    }
    pong(uid, ms, sentAt) {
        const student = this.students.get(uid);
        if (!student || !(ms >= 0))
            return;
        student.heardAt = Date.now();
        if (student.hidden || sentAt < student.resumedAt)
            return;
        student.rawPing = ms;
        student.samples = [...student.samples, ms].slice(-LanSignalLevel.SAMPLES);
    }
    where(uid, place, hidden, page = "") {
        const student = this.students.get(uid);
        if (!student)
            return;
        if (hidden && !student.hidden)
            this.forgetSamples(student);
        if (!hidden && student.hidden)
            student.resumedAt = Date.now();
        student.place = place.replace(/[\u0000-\u001f<>]/g, "").slice(0, 30);
        student.page = page.replace(/[^0-9A-Za-z.\-]/g, "").slice(0, 60);
        student.hidden = hidden;
    }
    whereabouts(connection) {
        const student = this.students.get(connection);
        return { place: student?.place || "", page: student?.page || "" };
    }
    /* 끊긴 학생은 목록에 없으므로 마지막에 하던 일이 그대로 남는다 */
    follow(activities) {
        activities.forEach((activity, connection) => {
            const student = this.students.get(connection);
            if (student && !student.goneAt)
                student.activity = activity;
        });
    }
    leave(uid) {
        const student = this.students.get(uid);
        if (student)
            student.goneAt = Date.now();
    }
    clear() {
        this.students.clear();
    }
    ping(uid) {
        const student = this.students.get(uid);
        if (!student || !student.samples.length)
            return null;
        const sorted = student.samples.slice().sort((a, b) => a - b);
        return sorted[Math.floor(sorted.length / 2)];
    }
    rows() {
        const now = Date.now();
        this.students.forEach((student, uid) => {
            if (student.goneAt && now - student.goneAt > LanSignalLevel.KEEP_GONE_MS)
                this.students.delete(uid);
        });
        const chosen = new Map();
        this.students.forEach((student, connection) => {
            const current = chosen.get(student.uid);
            if (!current || this.rank(student) > this.rank(current[1]))
                chosen.set(student.uid, [connection, student]);
        });
        return Array.from(chosen.values())
            .map(([connection, student]) => {
            const level = this.level(connection, student, now);
            const measurable = level !== "gone" && level !== "gray";
            return {
                uid: student.uid,
                name: student.name,
                address: student.address,
                level,
                ping: measurable ? this.ping(connection) : null,
                rawPing: measurable ? student.rawPing : null,
                silentMs: Math.max(0, now - student.heardAt),
                place: student.place,
                connectedAt: student.connectedAt,
                goneMs: student.goneAt ? now - student.goneAt : 0,
                activity: this.activity(student, now)
            };
        })
            .sort((a, b) => a.name.localeCompare(b.name, "ko"));
    }
    activity(student, now) {
        if (!student.activity)
            return null;
        const { game, phase, code, room, since, heldMs } = student.activity;
        return { game, phase, code, room, seconds: Math.max(0, Math.floor((heldMs ?? now - since) / 1000)) };
    }
    forgetSamples(student) {
        student.samples = [];
        student.rawPing = null;
    }
    rank(student) {
        return (student.goneAt ? 0 : 4e15) + (student.hidden ? 0 : 2e15) + student.connectedAt;
    }
    level(uid, student, now) {
        if (student.goneAt)
            return "gone";
        if (student.hidden)
            return "gray";
        const ping = this.ping(uid);
        if (now - student.heardAt > LanSignalLevel.SILENT_MS || (ping !== null && ping > LanSignalLevel.WARN_MS))
            return "red";
        return ping !== null && ping > LanSignalLevel.GOOD_MS ? "orange" : "green";
    }
}
exports.LanRoster = LanRoster;
