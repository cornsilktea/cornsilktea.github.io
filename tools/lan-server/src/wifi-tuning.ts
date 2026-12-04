import { execFile } from "node:child_process";

export interface LanWifiSetting {
  keyword: string;
  label: string;
  wanted: string;
  wantedLabel: string;
}

export interface LanWifiFinding {
  label: string;
  wantedLabel: string;
  actual: string;
}

export class LanWifiTuning {
  static readonly OVERLAY_BEST = "ded574b5-45a0-4f42-8737-46345c09c238";

  static readonly SETTINGS: LanWifiSetting[] = [
    { keyword: "MIMOPowerSaveMode", label: "MIMO Power Save Mode", wanted: "3", wantedLabel: "No SMPS" },
    { keyword: "*PacketCoalescing", label: "Packet Coalescing", wanted: "0", wantedLabel: "Disabled" },
    { keyword: "RoamAggressiveness", label: "Roaming Aggressiveness", wanted: "0", wantedLabel: "1. Lowest" },
    { keyword: "RoamingPreferredBandType", label: "Preferred Band", wanted: "2", wantedLabel: "3. Prefer 5GHz band" },
    { keyword: "HumanProximityDetection", label: "Human Presence Detection", wanted: "1", wantedLabel: "Disabled" }
  ];

  private static readonly SCRIPT_HEAD = "[Console]::OutputEncoding = [Text.Encoding]::UTF8; $adapters = Get-NetAdapter -Physical | Where-Object { $_.PhysicalMediaType -eq 'Native 802.11' };";

  static isSupported(): boolean {
    return process.platform === "win32";
  }

  async check(): Promise<LanWifiFinding[] | null> {
    const output = await this.run(this.readScript(), 10000);
    if (output === null) return null;
    const values = new Map<string, string>();
    output.split(/\r?\n/).forEach((line) => {
      const [key, value] = line.split("\t");
      if (key && value !== undefined) values.set(key, value.trim());
    });
    if (!values.has("adapter")) return null;
    const findings: LanWifiFinding[] = [];
    LanWifiTuning.SETTINGS.forEach((setting) => {
      const actual = values.get(setting.keyword);
      if (actual !== undefined && actual !== setting.wanted) findings.push({ label: setting.label, wantedLabel: setting.wantedLabel, actual: this.describe(setting, actual) });
    });
    const overlay = values.get("overlay");
    if (overlay && overlay !== LanWifiTuning.OVERLAY_BEST) findings.push({ label: "전원 모드", wantedLabel: "최고 성능", actual: "최고 성능이 아님" });
    return findings;
  }

  async apply(): Promise<string[]> {
    const output = await this.run(this.applyScript(), 60000);
    return output === null ? ["적용 명령을 실행하지 못했습니다."] : output.split(/\r?\n/).filter((line) => line.trim());
  }

  private describe(setting: LanWifiSetting, actual: string): string {
    return "현재 값 " + actual;
  }

  private readScript(): string {
    const reads = LanWifiTuning.SETTINGS.map((setting) => "$p = Get-NetAdapterAdvancedProperty -Name $a.Name -RegistryKeyword '" + setting.keyword + "' -ErrorAction SilentlyContinue; if ($p) { '" + setting.keyword + "' + [char]9 + $p.RegistryValue[0] }").join("; ");
    return LanWifiTuning.SCRIPT_HEAD
      + " $a = $adapters | Select-Object -First 1; if ($a) { 'adapter' + [char]9 + $a.Name; " + reads + " };"
      + " $o = (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\User\\PowerSchemes' -ErrorAction SilentlyContinue).ActiveOverlayAcPowerScheme; if ($o) { 'overlay' + [char]9 + $o }";
  }

  private applyScript(): string {
    const sets = LanWifiTuning.SETTINGS.map((setting) => "Set-NetAdapterAdvancedProperty -Name $a.Name -RegistryKeyword '" + setting.keyword + "' -RegistryValue " + setting.wanted + " -ErrorAction Stop; '" + setting.label + " -> " + setting.wantedLabel + "'").join("; ");
    return LanWifiTuning.SCRIPT_HEAD
      + " $ErrorActionPreference = 'Stop'; try { powercfg /overlaysetactive OVERLAY_SCHEME_MAX; '전원 모드 -> 최고 성능'; foreach ($a in $adapters) { " + sets + " } } catch { '실패: ' + $_.Exception.Message }";
  }

  private run(script: string, timeoutMs: number): Promise<string | null> {
    return new Promise((resolve) => {
      execFile("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], { encoding: "utf8", timeout: timeoutMs }, (error, output) => resolve(error ? null : output));
    });
  }
}

export class LanWifiStartupCheck {
  static async report(): Promise<void> {
    if (!LanWifiTuning.isSupported()) return;
    const findings = await new LanWifiTuning().check();
    if (findings === null) return;
    if (!findings.length) {
      console.log("와이파이 절전 설정: 정상");
      return;
    }
    console.log("와이파이 절전 설정이 권장값과 다릅니다(핑이 느려질 수 있음):");
    findings.forEach((finding) => console.log("  - " + finding.label + ": " + finding.actual + " → " + finding.wantedLabel));
    console.log("바탕화면 '와이파이 설정.bat' 을 누르면 고쳐집니다(서버를 껐다 켜지 않아도 됩니다).");
  }
}
