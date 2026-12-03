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
        this.students.set(connection, { uid, name, address, connectedAt: now, samples: [], rawPing: null, heardAt: now, hidden: false, resumedAt: 0, place: "", goneAt: 0 });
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
    where(uid, place, hidden) {
        const student = this.students.get(uid);
        if (!student)
            return;
        if (hidden && !student.hidden)
            this.forgetSamples(student);
        if (!hidden && student.hidden)
            student.resumedAt = Date.now();
        student.place = place.replace(/[\u0000-\u001f<>]/g, "").slice(0, 30);
        student.hidden = hidden;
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
                connectedAt: student.connectedAt
            };
        })
            .sort((a, b) => a.name.localeCompare(b.name, "ko"));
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
