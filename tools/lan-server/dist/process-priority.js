"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanProcessPriority = void 0;
const node_os_1 = require("node:os");
class LanProcessPriority {
    raise() {
        try {
            (0, node_os_1.setPriority)(process.pid, node_os_1.constants.priority.PRIORITY_HIGH);
            return true;
        }
        catch {
            return false;
        }
    }
}
exports.LanProcessPriority = LanProcessPriority;
