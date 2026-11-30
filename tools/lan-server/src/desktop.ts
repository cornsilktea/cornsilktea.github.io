import { ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

export abstract class LanDesktop {
  private awake: ChildProcess | null = null;

  static current(): LanDesktop {
    if (process.platform === "win32") return new LanWindowsDesktop();
    if (process.platform === "darwin") return new LanMacDesktop();
    return new LanOtherDesktop();
  }

  openUrl(url: string): void {
    const [command, args] = this.openCommand(url);
    spawn(command, args, { stdio: "ignore", detached: true }).on("error", () => console.log("브라우저를 직접 열어 주세요: " + url));
  }

  keepAwake(): boolean {
    const found = this.awakeCommand();
    if (!found) return false;
    this.awake = spawn(found[0], found[1], { stdio: "ignore" });
    this.awake.on("error", () => console.log("잠자기 방지를 켜지 못했습니다. 전원 설정에서 잠자기를 꺼 주세요."));
    return true;
  }

  release(): void {
    this.awake?.kill();
    this.awake = null;
  }

  protected abstract openCommand(url: string): [string, string[]];
  protected abstract awakeCommand(): [string, string[]] | null;
}

class LanWindowsDesktop extends LanDesktop {
  protected openCommand(url: string): [string, string[]] {
    const chrome = this.chromePath();
    return chrome ? [chrome, [url]] : ["cmd", ["/c", "start", "", url]];
  }

  private chromePath(): string | undefined {
    return [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA]
      .filter((folder): folder is string => !!folder)
      .map((folder) => join(folder, "Google", "Chrome", "Application", "chrome.exe"))
      .find((path) => existsSync(path));
  }

  protected awakeCommand(): [string, string[]] {
    const script = [
      "$api = Add-Type -Name Power -Namespace Lan -PassThru -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint flags);'",
      "while (Get-Process -Id " + process.pid + " -ErrorAction SilentlyContinue) { [void]$api::SetThreadExecutionState(2147483651); Start-Sleep -Seconds 20 }"
    ].join("; ");
    return ["powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")]];
  }
}

class LanMacDesktop extends LanDesktop {
  protected openCommand(url: string): [string, string[]] {
    const installed = existsSync("/Applications/Google Chrome.app");
    return ["open", installed ? ["-a", "Google Chrome", url] : [url]];
  }

  protected awakeCommand(): [string, string[]] {
    return ["caffeinate", ["-dims", "-w", String(process.pid)]];
  }
}

class LanOtherDesktop extends LanDesktop {
  protected openCommand(url: string): [string, string[]] {
    return ["xdg-open", [url]];
  }

  protected awakeCommand(): null {
    return null;
  }
}
