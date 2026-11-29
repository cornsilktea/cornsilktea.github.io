"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanDesktop = void 0;
const node_child_process_1 = require("node:child_process");
class LanDesktop {
    awake = null;
    static current() {
        if (process.platform === "win32")
            return new LanWindowsDesktop();
        if (process.platform === "darwin")
            return new LanMacDesktop();
        return new LanOtherDesktop();
    }
    openUrl(url) {
        const [command, args] = this.openCommand(url);
        (0, node_child_process_1.spawn)(command, args, { stdio: "ignore", detached: true }).on("error", () => console.log("브라우저를 직접 열어 주세요: " + url));
    }
    keepAwake() {
        const found = this.awakeCommand();
        if (!found)
            return false;
        this.awake = (0, node_child_process_1.spawn)(found[0], found[1], { stdio: "ignore" });
        this.awake.on("error", () => console.log("잠자기 방지를 켜지 못했습니다. 전원 설정에서 잠자기를 꺼 주세요."));
        return true;
    }
    release() {
        this.awake?.kill();
        this.awake = null;
    }
}
exports.LanDesktop = LanDesktop;
class LanWindowsDesktop extends LanDesktop {
    openCommand(url) {
        return ["cmd", ["/c", "start", "", url]];
    }
    awakeCommand() {
        const script = [
            "$api = Add-Type -Name Power -Namespace Lan -PassThru -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint flags);'",
            "while (Get-Process -Id " + process.pid + " -ErrorAction SilentlyContinue) { [void]$api::SetThreadExecutionState(2147483651); Start-Sleep -Seconds 20 }"
        ].join("; ");
        return ["powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")]];
    }
}
class LanMacDesktop extends LanDesktop {
    openCommand(url) {
        return ["open", [url]];
    }
    awakeCommand() {
        return ["caffeinate", ["-dims", "-w", String(process.pid)]];
    }
}
class LanOtherDesktop extends LanDesktop {
    openCommand(url) {
        return ["xdg-open", [url]];
    }
    awakeCommand() {
        return null;
    }
}
