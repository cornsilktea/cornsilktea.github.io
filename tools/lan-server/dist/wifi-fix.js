"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const wifi_tuning_1 = require("./wifi-tuning");
class LanWifiFixApp {
    async run() {
        if (!wifi_tuning_1.LanWifiTuning.isSupported()) {
            console.log("윈도우에서만 쓸 수 있습니다.");
            return;
        }
        console.log("와이파이 절전 설정을 적용하는 중… (와이파이가 몇 초 끊겼다 다시 연결됩니다)");
        const lines = await new wifi_tuning_1.LanWifiTuning().apply();
        lines.forEach((line) => console.log(line));
        const findings = await new wifi_tuning_1.LanWifiTuning().check();
        if (findings === null)
            console.log("다시 확인하지 못했습니다.");
        else if (!findings.length)
            console.log("확인 완료: 모든 설정이 권장값입니다.");
        else
            findings.forEach((finding) => console.log("아직 다름: " + finding.label + " (" + finding.actual + ") → " + finding.wantedLabel));
    }
}
new LanWifiFixApp().run().catch((error) => console.log(String(error.message || error)));
