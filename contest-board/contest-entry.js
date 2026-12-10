"use strict";
class ContestEntryButton {
    constructor(link) {
        this.link = link;
    }
    start() {
        if (this.isTeacherDevice()) {
            this.link.hidden = false;
            return;
        }
        if (window.PORTAL_USER)
            this.checkRecorder();
        else
            document.addEventListener(AccountGate.USER_EVENT, () => this.checkRecorder(), { once: true });
    }
    isTeacherDevice() {
        try {
            return localStorage.getItem("portal_teacher") === "1";
        }
        catch (error) {
            return false;
        }
    }
    async checkRecorder() {
        const user = window.PORTAL_USER;
        const config = window.PORTAL_CONFIG;
        if (!user || !config)
            return;
        try {
            const api = new ContestBoardApi(config.DB_URL);
            const flag = await api.read(ContestBoardPaths.recorder(user.email), await user.getToken());
            if (flag === true)
                this.link.hidden = false;
        }
        catch (error) {
            return;
        }
    }
}
new ContestEntryButton(document.getElementById("boardLink")).start();
