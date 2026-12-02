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
    if (TeamNameSet.CLASS_CHOICES.indexOf(blue) < 0 || TeamNameSet.CLASS_CHOICES.indexOf(red) < 0 || blue === red) return null;
    return { blue, red };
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
    return this.cupMode && this.custom ? this.custom[side] : TeamNameSet.DEFAULTS[side];
  }

  shortOf(side: TeamSide): string {
    return this.cupMode && this.custom ? this.custom[side] : TeamNameSet.SHORT_DEFAULTS[side];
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
  static readonly NEED_OTHER = "상대 팀 반도 골라 주세요.";
  static readonly FAIL = "팀 이름을 바꾸지 못했어요.";
  private readonly pending: Partial<Record<TeamSide, string>> = {};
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
    if (label === TeamNameSet.DEFAULT_CHOICE) { this.commit(null); return; }
    if (TeamNameSet.CLASS_CHOICES.indexOf(label) < 0 || this.takenByOther(side) === label) return;
    const other = TeamNameSet.opposite(side);
    const stored = this.names.storedChoice();
    const otherLabel = stored ? stored[other] : this.pending[other];
    if (!otherLabel) {
      this.pending[side] = label;
      this.host.notify(TeamNamePicker.NEED_OTHER);
      this.refresh();
      return;
    }
    this.commit(side === "blue" ? { blue: label, red: otherLabel } : { blue: otherLabel, red: label });
  }

  private commit(choice: TeamNameChoice | null): void {
    this.opened = null;
    delete this.pending.blue;
    delete this.pending.red;
    this.host.commit(choice).catch(() => this.host.notify(TeamNamePicker.FAIL));
    this.refresh();
  }

  private takenByOther(side: TeamSide): string {
    const other = TeamNameSet.opposite(side);
    const stored = this.names.storedChoice();
    return (stored ? stored[other] : this.pending[other]) || "";
  }

  private selectedLabel(side: TeamSide): string {
    const stored = this.names.storedChoice();
    return (stored ? stored[side] : this.pending[side]) || TeamNameSet.DEFAULT_CHOICE;
  }

  private menuHtml(side: TeamSide): string {
    const taken = this.takenByOther(side);
    const selected = this.selectedLabel(side);
    return [TeamNameSet.DEFAULT_CHOICE].concat(TeamNameSet.CLASS_CHOICES.slice()).map((label) =>
      '<button type="button" data-team-choice="' + label + '"' + (label === selected ? ' class="on"' : "") + (label === taken ? " disabled" : "") + ">" + label + "</button>").join("");
  }

  private closeAndForget(): void {
    this.opened = null;
    delete this.pending.blue;
    delete this.pending.red;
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
      el.setAttribute("aria-label", names.of(el.getAttribute("data-team-aria") as TeamSide) + " 킬");
    });
  }
}
