"use strict";
class TeamNameSet {
    constructor() {
        this.custom = null;
        this.cupMode = false;
        this.listeners = [];
    }
    static shared() {
        if (!TeamNameSet.instance)
            TeamNameSet.instance = new TeamNameSet();
        return TeamNameSet.instance;
    }
    static opposite(side) {
        return side === "blue" ? "red" : "blue";
    }
    static parse(raw) {
        if (!raw || typeof raw !== "object")
            return null;
        const source = raw;
        const blue = source.blue;
        const red = source.red;
        if (typeof blue !== "string" || typeof red !== "string")
            return null;
        if (TeamNameSet.CLASS_CHOICES.indexOf(blue) < 0 || TeamNameSet.CLASS_CHOICES.indexOf(red) < 0 || blue === red)
            return null;
        return { blue, red };
    }
    onChange(listener) {
        this.listeners.push(listener);
    }
    sync(raw, cupMode) {
        const next = TeamNameSet.parse(raw);
        const same = this.cupMode === cupMode && JSON.stringify(this.custom) === JSON.stringify(next);
        this.custom = next;
        this.cupMode = cupMode;
        if (!same)
            this.listeners.forEach((listener) => listener());
    }
    reset() {
        this.sync(null, false);
    }
    of(side) {
        return this.cupMode && this.custom ? this.custom[side] : TeamNameSet.DEFAULTS[side];
    }
    shortOf(side) {
        return this.cupMode && this.custom ? this.custom[side] : TeamNameSet.SHORT_DEFAULTS[side];
    }
    storedChoice() {
        return this.custom ? { blue: this.custom.blue, red: this.custom.red } : null;
    }
    winText(side) {
        return this.of(side) + " 승리!";
    }
    static swapped(choice) {
        return choice ? { blue: choice.red, red: choice.blue } : null;
    }
}
TeamNameSet.PATH = "teamNames";
TeamNameSet.DEFAULT_CHOICE = "기본";
TeamNameSet.CLASS_CHOICES = ["1반", "2반", "3반", "4반", "5반"];
TeamNameSet.DEFAULTS = { blue: "블루팀", red: "레드팀" };
TeamNameSet.SHORT_DEFAULTS = { blue: "블루", red: "레드" };
TeamNameSet.SIDES = ["blue", "red"];
TeamNameSet.instance = null;
class TeamNamePicker {
    constructor(names, host) {
        this.names = names;
        this.host = host;
        this.pending = {};
        this.opened = null;
    }
    bind() {
        document.addEventListener("click", (event) => this.onDocumentClick(event.target));
    }
    refresh() {
        const allowed = this.host.canEdit();
        if (!allowed)
            this.closeAndForget();
        TeamNameSet.SIDES.forEach((side) => {
            const toggle = this.toggleOf(side);
            const menu = this.menuOf(side);
            if (toggle)
                toggle.hidden = !allowed;
            if (!menu)
                return;
            menu.hidden = !allowed || this.opened !== side;
            if (!menu.hidden)
                menu.innerHTML = this.menuHtml(side);
        });
    }
    onDocumentClick(target) {
        if (!target || !target.closest)
            return;
        const toggle = target.closest("[data-team-pick]");
        const choice = target.closest("[data-team-choice]");
        if (choice && choice.parentElement) {
            this.choose(choice.parentElement.getAttribute("data-team-menu"), choice.getAttribute("data-team-choice") || "");
            return;
        }
        if (toggle) {
            const side = toggle.getAttribute("data-team-pick");
            this.opened = this.opened === side ? null : side;
            this.refresh();
            return;
        }
        if (!target.closest("[data-team-menu]") && this.opened) {
            this.opened = null;
            this.refresh();
        }
    }
    choose(side, label) {
        if (!this.host.canEdit() || (TeamNameSet.SIDES.indexOf(side) < 0))
            return;
        if (label === TeamNameSet.DEFAULT_CHOICE) {
            this.commit(null);
            return;
        }
        if (TeamNameSet.CLASS_CHOICES.indexOf(label) < 0 || this.takenByOther(side) === label)
            return;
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
    commit(choice) {
        this.opened = null;
        delete this.pending.blue;
        delete this.pending.red;
        this.host.commit(choice).catch(() => this.host.notify(TeamNamePicker.FAIL));
        this.refresh();
    }
    takenByOther(side) {
        const other = TeamNameSet.opposite(side);
        const stored = this.names.storedChoice();
        return (stored ? stored[other] : this.pending[other]) || "";
    }
    selectedLabel(side) {
        const stored = this.names.storedChoice();
        return (stored ? stored[side] : this.pending[side]) || TeamNameSet.DEFAULT_CHOICE;
    }
    menuHtml(side) {
        const taken = this.takenByOther(side);
        const selected = this.selectedLabel(side);
        return [TeamNameSet.DEFAULT_CHOICE].concat(TeamNameSet.CLASS_CHOICES.slice()).map((label) => '<button type="button" data-team-choice="' + label + '"' + (label === selected ? ' class="on"' : "") + (label === taken ? " disabled" : "") + ">" + label + "</button>").join("");
    }
    closeAndForget() {
        this.opened = null;
        delete this.pending.blue;
        delete this.pending.red;
    }
    toggleOf(side) {
        return document.querySelector('[data-team-pick="' + side + '"]');
    }
    menuOf(side) {
        return document.querySelector('[data-team-menu="' + side + '"]');
    }
}
TeamNamePicker.NEED_OTHER = "상대 팀 반도 골라 주세요.";
TeamNamePicker.FAIL = "팀 이름을 바꾸지 못했어요.";
class TeamNameLabels {
    static refresh(names) {
        document.querySelectorAll("[data-team-name]").forEach((el) => {
            el.textContent = names.of(el.getAttribute("data-team-name"));
        });
        document.querySelectorAll("[data-team-aria]").forEach((el) => {
            el.setAttribute("aria-label", names.of(el.getAttribute("data-team-aria")) + " 킬");
        });
    }
}
