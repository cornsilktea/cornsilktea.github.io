class ContestEntryButton {
  constructor(private readonly link: HTMLElement) {}

  start(): void {
    if (this.isTeacherDevice()) {
      this.link.hidden = false;
      return;
    }
    if (window.PORTAL_USER) this.checkRecorder();
    else document.addEventListener(AccountGate.USER_EVENT, () => this.checkRecorder(), { once: true });
  }

  private isTeacherDevice(): boolean {
    try {
      return localStorage.getItem("portal_teacher") === "1";
    } catch (error) {
      return false;
    }
  }

  private async checkRecorder(): Promise<void> {
    const user = window.PORTAL_USER;
    const config = window.PORTAL_CONFIG;
    if (!user || !config) return;
    try {
      const api = new ContestBoardApi(config.DB_URL);
      const flag = await api.read<boolean>(ContestBoardPaths.recorder(user.email), await user.getToken());
      if (flag === true) this.link.hidden = false;
    } catch (error) {
      return;
    }
  }
}

new ContestEntryButton(document.getElementById("boardLink") as HTMLElement).start();
