"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanDesktop = void 0;
const node_child_process_1 = require("node:child_process");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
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
    networkNames() {
        const found = this.networkCommand();
        if (!found)
            return Promise.resolve({});
        return new Promise((resolve) => {
            (0, node_child_process_1.execFile)(found[0], found[1], { encoding: "utf8", timeout: 8000 }, (error, output) => resolve(error ? {} : this.parseNetworks(output)));
        });
    }
}
exports.LanDesktop = LanDesktop;
class LanWindowsDesktop extends LanDesktop {
    networkCommand() {
        const script = "[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-NetConnectionProfile | ForEach-Object { $_.InterfaceAlias + [char]9 + $_.Name }";
        return ["powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")]];
    }
    parseNetworks(output) {
        const names = {};
        output.split(/\r?\n/).forEach((line) => {
            const [adapter, name] = line.split("\t");
            if (adapter && name)
                names[adapter] = name.trim();
        });
        return names;
    }
    openCommand(url) {
        const chrome = this.chromePath();
        return chrome ? [chrome, [url]] : ["cmd", ["/c", "start", "", url]];
    }
    chromePath() {
        return [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA]
            .filter((folder) => !!folder)
            .map((folder) => (0, node_path_1.join)(folder, "Google", "Chrome", "Application", "chrome.exe"))
            .find((path) => (0, node_fs_1.existsSync)(path));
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
    networkCommand() {
        return ["networksetup", ["-getairportnetwork", "en0"]];
    }
    parseNetworks(output) {
        const found = /Network: (.+)/.exec(output);
        return found ? { en0: found[1].trim() } : {};
    }
    openCommand(url) {
        const installed = (0, node_fs_1.existsSync)("/Applications/Google Chrome.app");
        return ["open", installed ? ["-a", "Google Chrome", url] : [url]];
    }
    awakeCommand() {
        return ["caffeinate", ["-dims", "-w", String(process.pid)]];
    }
}
class LanOtherDesktop extends LanDesktop {
    networkCommand() {
        return null;
    }
    parseNetworks() {
        return {};
    }
    openCommand(url) {
        return ["xdg-open", [url]];
    }
    awakeCommand() {
        return null;
    }
}
