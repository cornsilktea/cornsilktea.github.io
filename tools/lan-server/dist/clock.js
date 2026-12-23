"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanClock = void 0;
class LanClock {
    offset = 0;
    now() {
        return Date.now() + this.offset;
    }
    ahead() {
        return this.offset;
    }
    align(serverStamp, sentAt, receivedAt) {
        if (serverStamp > 0)
            this.offset = Math.round(serverStamp - (sentAt + receivedAt) / 2);
    }
}
exports.LanClock = LanClock;
