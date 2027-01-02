type PhLoadStep = "library" | "characters" | "models" | "mansion";

class PhGame {
  static readonly LEAVE_CONFIRM_MS = 3000;
  private readonly touch = matchMedia("(pointer: coarse)").matches;
  private stage: PhStage | null = null;
  private profile: PlayerProfile | null = null;
  private editor: ProfileEditor | null = null;
  private backdrop: PhMenuBackdrop | null = null;
  private role: PhRole = "hider";
  private matchId = 0;
  private lastMs = 0;
  private leaveTimer = 0;
  runner: PhRunner | null = null;

  constructor(private readonly libs: ThreeLibs, private readonly gauge: LoadGauge<PhLoadStep>) {
    this.start().catch((error) => this.gauge.fail("불러오지 못했어요: " + LoadGauge.describe(error)));
  }

  get world(): PhWorldView | null { return this.stage ? this.stage.world : null; }

  private async start(): Promise<void> {
    const assets = new CharacterAssets(this.libs), library = new PhModelLibrary(this.libs), mansion = new PhMansion();
    assets.onProgress = (progress) => this.gauge.count("characters", progress);
    await assets.load();
    await library.load(new LoadCounter((counter) => this.gauge.count("models", counter)));
    await this.gauge.phase("mansion");
    const factory = new CharacterModelFactory(this.libs, assets), clips = new Map(assets.clips);
    library.clips.forEach((clip, name) => clips.set(name, clip));
    this.stage = { world: new PhWorldView(this.libs, PhDom.el<HTMLCanvasElement>("view"), this.touch, { library, factory, clips }, mansion), hud: new PhHud(mansion, () => this.act()), input: new PhInput(), mansion };
    this.stage.input.keyboard.onAct = () => this.act();
    this.backdrop = new PhMenuBackdrop(this.stage);
    this.profile = new PlayerProfile();
    this.editor = new ProfileEditor(this.libs, factory, assets, this.profile);
    FoldCard.bindAll(document);
    this.bind();
    document.body.classList.toggle("touch", this.touch);
    this.gauge.finish();
    this.toMenu();
    this.lastMs = performance.now();
    requestAnimationFrame((ms) => this.frame(ms));
  }

  private bind(): void {
    const on = (id: string, run: () => void): void => PhDom.el(id).addEventListener("click", run);
    on("btnPlayHider", () => this.play("hider"));
    on("btnPlayHunter", () => this.play("hunter"));
    on("btnAgain", () => this.play(this.role));
    on("btnResultLeave", () => this.toMenu());
    on("btnGameLeave", () => this.askLeave());
    on("btnMute", () => { if (this.stage) PhDom.text(PhDom.el("btnMute"), this.stage.hud.sound.toggle() ? "🔇" : "🔊"); });
  }

  private act(): void { if (this.runner) this.runner.act(); }

  private askLeave(): void {
    const button = PhDom.el("btnGameLeave");
    if (button.classList.contains("confirm")) { this.toMenu(); return; }
    button.classList.add("confirm");
    PhDom.text(button, "한 번 더");
    this.leaveTimer = window.setTimeout(() => this.calmLeave(), PhGame.LEAVE_CONFIRM_MS);
  }

  private calmLeave(): void {
    window.clearTimeout(this.leaveTimer);
    PhDom.el("btnGameLeave").classList.remove("confirm");
    PhDom.text(PhDom.el("btnGameLeave"), "나가기");
  }

  private showGame(on: boolean): void {
    this.calmLeave();
    PhDom.show(PhDom.el("startScreen"), !on);
    ["touchZone", "btnGameLeave", "btnMute"].forEach((id) => PhDom.show(PhDom.el(id), on));
    if (!this.editor) return;
    if (!on) this.editor.mount(PhDom.el("profileHost"));
    this.editor.setActive(!on);
  }

  private toMenu(): void {
    if (this.runner) this.runner.dispose();
    this.runner = null;
    this.showGame(false);
  }

  play(role: PhRole, seed: number = Math.floor(Math.random() * 4294967295)): void {
    if (!this.stage || !this.profile || !this.backdrop) return;
    if (this.runner) this.runner.dispose();
    this.backdrop.stop();
    this.role = role;
    this.showGame(true);
    const me: PhSeatRecord = { id: "me", nick: this.profile.nick || PhWords.ME, bot: false, look: this.profile.look }, seats = PhRoster.build([me], role === "hunter" ? ["me"] : []);
    const record: PhMatchRecord = { id: ++this.matchId, seed, startAt: 0, seats }, looks = seats.map((seat) => seat.look || CharacterLooks.random());
    this.runner = new PhRunner(this.stage, record, new PhPracticeLink(seats.findIndex((seat) => seat.id === "me"), () => performance.now() / 1000), looks);
  }

  private frame(ms: number): void {
    requestAnimationFrame((next) => this.frame(next));
    const dt = Math.max(0, (ms - this.lastMs) / 1000);
    this.lastMs = ms;
    if (this.runner) this.runner.frame();
    else if (this.backdrop) this.backdrop.frame(dt);
  }
}

class PhLoading {
  static readonly PHASES: Readonly<Record<PhLoadStep, LoadGaugePhase>> = {
    library: { at: 0.06, text: "그래픽 라이브러리 받는 중…" },
    characters: { at: 0.1, span: 0.4, text: "술래 부르는 중…" },
    models: { at: 0.5, span: 0.38, text: "가구 들여놓는 중…" },
    mansion: { at: 0.92, text: "촛불 켜는 중…" },
  };

  static gauge(): LoadGauge<PhLoadStep> { return new LoadGauge({ title: "유령의 집 준비 중", phases: PhLoading.PHASES }); }
}

class PhBoot {
  private readonly three: ThreeBoot<string, PhGame>;

  constructor(importer: () => Promise<ThreeLibs>) {
    const gauge = PhLoading.gauge();
    this.three = new ThreeBoot(gauge, "library", importer, (libs) => new PhGame(libs, gauge));
  }

  get game(): PhGame | null { return this.three.started; }
}
