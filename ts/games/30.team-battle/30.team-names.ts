type TeamSide = "blue" | "red";

interface TeamNameChoice {
  blue: string;
  red: string;
}

class TeamNameSet {
  static readonly PATH = "teamNames";
  static readonly DEFAULT_CHOICE = "기본";
  static readonly CLASS_CHOICES: readonly string[] = ["1반", "2반", "3반", "4반", "5반"];
  static readonly DEFAULTS: Readonly<Record<TeamSide, string>> = { blue: "블루팀", red: "레드팀" };
  static readonly SHORT_DEFAULTS: Readonly<Record<TeamSide, string>> = { blue: "블루", red: "레드" };
  static readonly SIDES: readonly TeamSide[] = ["blue", "red"];
  private static instance: TeamNameSet | null = null;

  private custom: TeamNameChoice | null = null;
  private cupMode = false;
  private readonly listeners: Array<() => void> = [];

  static shared(): TeamNameSet {
    if (!TeamNameSet.instance) TeamNameSet.instance = new TeamNameSet();
    return TeamNameSet.instance;
  }

  static opposite(side: TeamSide): TeamSide {
    return side === "blue" ? "red" : "blue";
  }

  static parse(raw: unknown): TeamNameChoice | null {
    if (!raw || typeof raw !== "object") return null;
    const source = raw as Record<string, unknown>;
    const blue = source.blue;
    const red = source.red;
    if (typeof blue !== "string" || typeof red !== "string") return null;
    if (!TeamNameSet.isChoice(blue) || !TeamNameSet.isChoice(red)) return null;
    if (blue === red) return null;
    return { blue, red };
  }

  static isChoice(label: string): boolean {
    return label === TeamNameSet.DEFAULT_CHOICE || TeamNameSet.CLASS_CHOICES.indexOf(label) >= 0;
  }

  private customLabel(side: TeamSide): string | null {
    const label = this.cupMode && this.custom ? this.custom[side] : TeamNameSet.DEFAULT_CHOICE;
    return label === TeamNameSet.DEFAULT_CHOICE ? null : label;
  }

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  sync(raw: unknown, cupMode: boolean): void {
    const next = TeamNameSet.parse(raw);
    const same = this.cupMode === cupMode && JSON.stringify(this.custom) === JSON.stringify(next);
    this.custom = next;
    this.cupMode = cupMode;
    if (!same) this.listeners.forEach((listener) => listener());
  }

  reset(): void {
    this.sync(null, false);
  }

  of(side: TeamSide): string {
    return this.customLabel(side) || TeamNameSet.DEFAULTS[side];
  }

  classLabel(side: TeamSide): string {
    return this.customLabel(side) || "";
  }

  shortOf(side: TeamSide): string {
    return this.customLabel(side) || TeamNameSet.SHORT_DEFAULTS[side];
  }

  storedChoice():TeamNameChoice | null {
    return this.custom ? { blue: this.custom.blue, red: this.custom.red } : null;
  }

  winText(side: TeamSide): string {
    return this.of(side) + " 승리!";
  }

  static swapped(choice: TeamNameChoice | null): TeamNameChoice | null {
    return choice ? { blue: choice.red, red: choice.blue } : null;
  }
}

interface TeamNameHost {
  canEdit(): boolean;
  commit(choice: TeamNameChoice | null): Promise<unknown>;
  notify(message: string): void;
}

class TeamNamePicker {
  static readonly FAIL = "팀 이름을 바꾸지 못했어요.";
  private opened: TeamSide | null = null;

  constructor(private readonly names: TeamNameSet, private readonly host: TeamNameHost) {}

  bind(): void {
    document.addEventListener("click", (event) => this.onDocumentClick(event.target as Element | null));
  }

  refresh(): void {
    const allowed = this.host.canEdit();
    if (!allowed) this.closeAndForget();
    TeamNameSet.SIDES.forEach((side) => {
      const toggle = this.toggleOf(side);
      const menu = this.menuOf(side);
      if (toggle) toggle.hidden = !allowed;
      if (!menu) return;
      menu.hidden = !allowed || this.opened !== side;
      if (!menu.hidden) menu.innerHTML = this.menuHtml(side);
    });
  }

  private onDocumentClick(target: Element | null): void {
    if (!target || !target.closest) return;
    const toggle = target.closest("[data-team-pick]");
    const choice = target.closest("[data-team-choice]");
    if (choice && choice.parentElement) {
      this.choose(choice.parentElement.getAttribute("data-team-menu") as TeamSide, choice.getAttribute("data-team-choice") || "");
      return;
    }
    if (toggle) {
      const side = toggle.getAttribute("data-team-pick") as TeamSide;
      this.opened = this.opened === side ? null : side;
      this.refresh();
      return;
    }
    if (!target.closest("[data-team-menu]") && this.opened) {
      this.opened = null;
      this.refresh();
    }
  }

  private choose(side: TeamSide, label: string): void {
    if (!this.host.canEdit() || (TeamNameSet.SIDES.indexOf(side) < 0)) return;
    if (!TeamNameSet.isChoice(label)) return;
    const other = this.labelOf(TeamNameSet.opposite(side));
    if (label !== TeamNameSet.DEFAULT_CHOICE && label === other) return;
    const choice = side === "blue" ? { blue: label, red: other } : { blue: other, red: label };
    this.commit(choice.blue === TeamNameSet.DEFAULT_CHOICE && choice.red === TeamNameSet.DEFAULT_CHOICE ? null : choice);
  }

  private commit(choice: TeamNameChoice | null): void {
    this.opened = null;
    this.host.commit(choice).catch(() => this.host.notify(TeamNamePicker.FAIL));
    this.refresh();
  }

  private labelOf(side: TeamSide): string {
    const stored = this.names.storedChoice();
    return stored ? stored[side] : TeamNameSet.DEFAULT_CHOICE;
  }

  private takenByOther(side: TeamSide): string {
    const taken = this.labelOf(TeamNameSet.opposite(side));
    return taken === TeamNameSet.DEFAULT_CHOICE ? "" : taken;
  }

  private selectedLabel(side: TeamSide): string {
    return this.labelOf(side);
  }

  private menuHtml(side: TeamSide): string {
    const taken = this.takenByOther(side);
    const selected = this.selectedLabel(side);
    return [TeamNameSet.DEFAULT_CHOICE].concat(TeamNameSet.CLASS_CHOICES.slice()).map((label) =>
      '<button type="button" data-team-choice="' + label + '"' + (label === selected ? ' class="on"' : "") + (label === taken ? " disabled" : "") + ">" + label + "</button>").join("");
  }

  private closeAndForget(): void {
    this.opened = null;
  }

  private toggleOf(side: TeamSide): HTMLElement | null {
    return document.querySelector('[data-team-pick="' + side + '"]');
  }

  private menuOf(side: TeamSide): HTMLElement | null {
    return document.querySelector('[data-team-menu="' + side + '"]');
  }
}

class TeamNameLabels {
  static refresh(names: TeamNameSet): void {
    document.querySelectorAll("[data-team-name]").forEach((el) => {
      el.textContent = names.of(el.getAttribute("data-team-name") as TeamSide);
    });
    document.querySelectorAll("[data-team-aria]").forEach((el) => {
      el.setAttribute("aria-label", names.of(el.getAttribute("data-team-aria") as TeamSide) + " 킬 스코어");
    });
    document.querySelectorAll("[data-team-class]").forEach((el) => {
      const label = names.classLabel(el.getAttribute("data-team-class") as TeamSide);
      el.textContent = label;
      (el as HTMLElement).hidden = !label;
    });
    const hasBlue = !!names.classLabel("blue");
    const hasRed = !!names.classLabel("red");
    document.documentElement.classList.toggle("tbClassBlue", hasBlue);
    document.documentElement.classList.toggle("tbClassRed", hasRed);
    const scoreboard = document.getElementById("hudTop");
    if (!scoreboard) return;
    scoreboard.classList.toggle("hasClassBlue", hasBlue);
    scoreboard.classList.toggle("hasClassRed", hasRed);
  }
}
