import { constants, setPriority } from "node:os";

export class LanProcessPriority {
  raise(): boolean {
    try {
      setPriority(process.pid, constants.priority.PRIORITY_HIGH);
      return true;
    } catch {
      return false;
    }
  }
}
