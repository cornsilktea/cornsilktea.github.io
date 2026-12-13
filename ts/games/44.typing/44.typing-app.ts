class TypingDom {
  static byId<T extends HTMLElement = HTMLElement>(id: string): T {
    const element = document.getElementById(id);
    if (!element) throw new Error("missing #" + id);
    return element as T;
  }

  static make(tag: string, className: string, text = ""): HTMLElement {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }
}

class TypingScreen {
  constructor(readonly element: HTMLElement) {}
  show(): void { this.element.hidden = false; this.element.scrollTop = 0; }
  hide(): void { this.element.hidden = true; }
}

interface LongTextEndActions { again(): void; pick(): void }

class LongTextEndCard {
  private static readonly ARM_MS = 300;
  private armedAt = 0;

  constructor(private readonly screen: TypingScreen, private readonly actions: LongTextEndActions) {
    TypingDom.byId("resultAgain").addEventListener("click", () => actions.again());
    TypingDom.byId("resultPick").addEventListener("click", () => actions.pick());
    document.addEventListener("keydown", (event) => this.pressKey(event));
  }

  showFinished(title: string): void { this.open(title, true); }
  showStopped(title: string): void { this.open(title, false); }

  private open(title: string, finished: boolean): void {
    TypingDom.byId("resultTitle").textContent = title;
    TypingDom.byId("resultNew").hidden = true;
    TypingDom.byId("resultStats").hidden = !finished;
    TypingDom.byId("resultMsg").textContent = "";
    TypingDom.byId("resultMsg").hidden = !finished;
    this.screen.show();
    this.armedAt = performance.now() + LongTextEndCard.ARM_MS;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  private pressKey(event: KeyboardEvent): void {
    if (this.screen.element.hidden || event.repeat || event.isComposing || performance.now() < this.armedAt) return;
    if (event.key === "Enter") { event.preventDefault(); this.actions.again(); }
    else if (event.key === "Escape") { event.preventDefault(); this.actions.pick(); }
  }
}

class TypingAssessmentView {
  constructor(private readonly catalog: LongTextCatalog) {}

  summary(setup: TypingAssessmentSetup, bests: Readonly<Record<string, TypingBest>>, language: TypingLanguage): { average: TypingAverage; score: number | null } {
    const average = AssessmentAggregator.average(setup[language], bests);
    return { average, score: AssessmentScale.score(average.average, setup.scale[language]) };
  }

  averageText(setup: TypingAssessmentSetup, bests: Readonly<Record<string, TypingBest>>, language: TypingLanguage): string {
    if (!setup[language].length) return "평가 글 지정 전";
    const { average } = this.summary(setup, bests, language);
    return average.average === null ? "기록 없음 · 0/" + average.total + "편" : average.average + "타 · " + average.used + "/" + average.total + "편";
  }

  card(setup: TypingAssessmentSetup, bests: Readonly<Record<string, TypingBest>>, language: TypingLanguage): HTMLElement {
    const card = TypingDom.make("div", "st-card my-card");
    const head = TypingDom.make("div", "my-head");
    head.appendChild(TypingDom.make("h2", "", TypingLanguageLabel.NAMES[language]));
    const rule = setup.scale[language];
    const { average, score } = this.summary(setup, bests, language);
    const right = TypingDom.make("div", "my-sum");
    if (!setup[language].length) right.textContent = "선생님이 평가 글을 아직 정하지 않았어요";
    else {
      right.textContent = "평균 " + (average.average ?? "-") + "타 · " + average.used + "/" + average.total + "편";
      if (setup.reveal) right.textContent += " · 예상 " + (score ?? "-") + "점/" + rule.max;
    }
    head.appendChild(right);
    card.appendChild(head);
    setup[language].forEach((id) => {
      const best = bests[id];
      const row = TypingDom.make("div", "my-row" + (best ? "" : " empty"));
      row.appendChild(TypingDom.make("span", "", this.catalog.title(id)));
      row.appendChild(TypingDom.make("span", "", best ? best.kpm + "타 · " + best.accuracy.toFixed(1) + "%" : "기록 없음(평균 제외)"));
      card.appendChild(row);
    });
    return card;
  }
}

class TypingApp {
  private readonly catalog = new LongTextCatalog();
  private readonly assessment = new TypingAssessmentView(this.catalog);
  private readonly menu = new TypingScreen(TypingDom.byId("menuScreen"));
  private readonly picker = new TypingScreen(TypingDom.byId("pickScreen"));
  private readonly practiceScreen = new TypingScreen(TypingDom.byId("practiceScreen"));
  private readonly mine = new TypingScreen(TypingDom.byId("myScreen"));
  private readonly result = new TypingScreen(TypingDom.byId("resultScreen"));
  private readonly practice: LongTextPracticeView;
  private readonly endCard: LongTextEndCard;
  private readonly meteor = new MeteorArcade({ back: () => this.openMenu() });
  private readonly territoryAccount = new TerritoryAccount();
  private readonly territory = new WordTerritoryArena(this.territoryAccount, { back: () => this.openMenu() });
  private keeper: TypingRecordKeeper = new DeviceTypingRecords();
  private setup: TypingAssessmentSetup = TypingAssessmentRules.emptySetup();
  private language: TypingLanguage = "ko";
  private lastText: LongTextEntry | null = null;

  constructor() {
    this.practice = new LongTextPracticeView(this.practiceScreen.element, {
      bestOf: (id) => this.keeper.best(id)?.kpm ?? null,
      finished: (text, result) => void this.finish(text, result),
      quit: (text) => this.endCard.showStopped(text.title)
    });
    this.endCard = new LongTextEndCard(this.result, {
      again: () => { if (this.lastText) this.startText(this.lastText); },
      pick: () => this.openPicker()
    });
    this.territoryAccount.bind();
    this.bind();
    void this.boot();
    if (WordTerritoryArena.hasSavedRoom()) this.openTerritory();
  }

  private bind(): void {
    TypingDom.byId("openLong").addEventListener("click", () => this.openPicker());
    TypingDom.byId("openMine").addEventListener("click", () => this.openMine());
    TypingDom.byId("openMeteorWord").addEventListener("click", () => this.openMeteor("word"));
    TypingDom.byId("openMeteorSentence").addEventListener("click", () => this.openMeteor("sentence"));
    TypingDom.byId("openTerritory").addEventListener("click", () => this.openTerritory());
    document.querySelectorAll<HTMLElement>("[data-back-menu]").forEach((button) => button.addEventListener("click", () => this.openMenu()));
    document.querySelectorAll<HTMLElement>("[data-lang]").forEach((tab) => tab.addEventListener("click", () => {
      this.language = tab.dataset.lang === "en" ? "en" : "ko";
      this.renderPicker();
    }));
    document.addEventListener("portal-user-changed", () => void this.reloadRecords());
  }

  private async boot(): Promise<void> {
    await Promise.all([this.catalog.load(), this.reloadSetup(), this.reloadRecords()]);
    this.renderMenu();
  }

  private async reloadSetup(): Promise<void> {
    this.setup = await TypingPublicData.setup();
  }

  private async reloadRecords(): Promise<void> {
    try { this.keeper = await TypingRecordFactory.create(); } catch { this.keeper = new DeviceTypingRecords(); await this.keeper.load(); }
    this.renderMenu();
    if (!this.picker.element.hidden) this.renderPicker();
  }

  private showOnly(screen: TypingScreen): void {
    [this.menu, this.picker, this.practiceScreen, this.mine, this.result].forEach((each) => { if (each !== screen) each.hide(); });
    screen.show();
  }

  private openMeteor(kind: MeteorKind): void {
    this.practice.stop();
    [this.menu, this.picker, this.practiceScreen, this.mine, this.result].forEach((each) => each.hide());
    this.territory.close();
    this.meteor.open(kind);
  }

  private openTerritory(): void {
    this.practice.stop();
    this.meteor.close();
    [this.menu, this.picker, this.practiceScreen, this.mine, this.result].forEach((each) => each.hide());
    this.territory.open();
  }

  private openMenu(): void {
    this.practice.stop();
    this.meteor.close();
    this.renderMenu();
    this.showOnly(this.menu);
  }

  private openPicker(): void {
    this.practice.stop();
    this.renderPicker();
    this.showOnly(this.picker);
  }

  private openMine(): void {
    void this.reloadSetup().then(() => this.renderMine());
    this.renderMine();
    this.showOnly(this.mine);
  }

  private renderMenu(): void {
    const bests = this.keeper.bests();
    TypingDom.byId("menuAvgKo").textContent = this.assessment.averageText(this.setup, bests, "ko");
    TypingDom.byId("menuAvgEn").textContent = this.assessment.averageText(this.setup, bests, "en");
    TypingDom.byId("menuLoginNote").hidden = this.keeper.signedIn;
  }

  private renderPicker(): void {
    document.querySelectorAll<HTMLElement>("[data-lang]").forEach((tab) => tab.classList.toggle("on", tab.dataset.lang === this.language));
    const designated = this.setup[this.language];
    const assessBox = TypingDom.byId("pickAssess");
    const restBox = TypingDom.byId("pickRest");
    assessBox.textContent = "";
    restBox.textContent = "";
    TypingDom.byId("pickAssessHead").hidden = designated.length === 0;
    TypingDom.byId("pickRestHead").textContent = designated.length ? "연습 글" : "글 고르기";
    this.catalog.list(this.language).forEach((text) => {
      const chosen = designated.includes(text.id);
      (chosen ? assessBox : restBox).appendChild(this.textCard(text, chosen));
    });
  }

  private textCard(text: LongTextEntry, chosen: boolean): HTMLElement {
    const card = TypingDom.make("button", "text-card" + (chosen ? " chosen" : ""));
    card.setAttribute("type", "button");
    card.appendChild(TypingDom.make("b", "", (chosen ? "★ " : "") + text.title));
    card.appendChild(TypingDom.make("span", "", text.author));
    const best = this.keeper.best(text.id);
    card.appendChild(TypingDom.make("small", "", best ? best.kpm + "타 · " + best.accuracy.toFixed(1) + "%" : "기록 없음"));
    card.addEventListener("click", () => this.startText(text));
    return card;
  }

  private startText(text: LongTextEntry): void {
    this.lastText = text;
    this.showOnly(this.practiceScreen);
    this.practice.start(text);
  }

  private renderMine(): void {
    const box = TypingDom.byId("myCards");
    box.textContent = "";
    const bests = this.keeper.bests();
    LongTextCatalog.LANGUAGES.forEach((language) => box.appendChild(this.assessment.card(this.setup, bests, language)));
    TypingDom.byId("myLoginNote").hidden = this.keeper.signedIn;
  }

  private async finish(text: LongTextEntry, result: TypingResult): Promise<void> {
    const attempt: TypingAttempt = { key: AttemptKey.make(Date.now()), textId: text.id, kpm: result.kpm, accuracy: result.accuracy, at: Date.now(), rhythm: result.rhythm, keystrokes: result.keystrokes, blurs: result.blurs };
    this.endCard.showFinished(text.title);
    TypingDom.byId("resultKpm").textContent = String(result.kpm);
    TypingDom.byId("resultAccuracy").textContent = result.accuracy.toFixed(1) + "%";
    TypingDom.byId("resultBest").textContent = "…";
    TypingDom.byId("resultClass").textContent = "…";
    TypingDom.byId("resultClassWho").textContent = "";
    TypingDom.byId("resultWorld").textContent = "…";
    TypingDom.byId("resultWorldWho").textContent = "";
    TypingDom.byId("resultMsg").textContent = "기록 저장 중…";
    const outcome = await this.keeper.save(attempt, result.log);
    if (outcome.attempt.kpm !== result.kpm || outcome.attempt.accuracy !== result.accuracy) {
      TypingDom.byId("resultKpm").textContent = String(outcome.attempt.kpm);
      TypingDom.byId("resultAccuracy").textContent = outcome.attempt.accuracy.toFixed(1) + "%";
    }
    const best = this.keeper.best(text.id);
    TypingDom.byId("resultBest").textContent = best ? String(best.kpm) : "-";
    TypingDom.byId("resultNew").hidden = !outcome.newBest;
    const classBest = outcome.classBest ?? (this.keeper.signedIn ? await this.keeper.classBest(text.id) : null);
    TypingDom.byId("resultClass").textContent = classBest ? String(classBest.t) : "-";
    TypingDom.byId("resultClassWho").textContent = classBest ? classBest.n : "";
    const worldBest = outcome.worldBest ?? await this.keeper.worldBest(text.id);
    TypingDom.byId("resultWorld").textContent = worldBest ? String(worldBest.t) : "-";
    TypingDom.byId("resultWorldWho").textContent = worldBest ? "(" + TypingClassLabel.who(worldBest) + ")" : "";
    TypingDom.byId("resultMsg").textContent = this.outcomeMessage(result, outcome);
  }

  private outcomeMessage(result: TypingResult, outcome: TypingSaveOutcome): string {
    if (result.blurs > TypingAssessmentRules.MAX_BLURS) return "연습 중 다른 창으로 " + result.blurs + "번 나가서 이번 기록은 최고 기록에 들어가지 않아요.";
    if (result.kpm > TypingAssessmentRules.MAX_KPM[TypingAssessmentRules.languageOf(this.lastText?.id ?? "")]) return "사람이 낼 수 없는 속도라 이번 기록은 최고 기록에 들어가지 않아요.";
    if (result.accuracy < TypingAssessmentRules.MIN_ACCURACY) return "정확도 " + TypingAssessmentRules.MIN_ACCURACY + "% 이상이어야 수행평가에 반영돼요.";
    if (!this.keeper.signedIn) return "로그인하지 않아 이 기기에만 저장했어요.";
    if (!outcome.saved) return "기록을 저장하지 못했어요(" + outcome.failure + "). 인터넷 연결을 확인해 주세요.";
    return outcome.newBest ? "새 최고 기록이에요! 계정에 저장했어요." : "계정에 저장했어요.";
  }
}

new TypingApp();
