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
        if (!TeamNameSet.isChoice(blue) || !TeamNameSet.isChoice(red))
            return null;
        if (blue === red)
            return null;
        return { blue, red };
    }
    static isChoice(label) {
        return label === TeamNameSet.DEFAULT_CHOICE || TeamNameSet.CLASS_CHOICES.indexOf(label) >= 0;
    }
    customLabel(side) {
        const label = this.cupMode && this.custom ? this.custom[side] : TeamNameSet.DEFAULT_CHOICE;
        return label === TeamNameSet.DEFAULT_CHOICE ? null : label;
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
        return this.customLabel(side) || TeamNameSet.DEFAULTS[side];
    }
    classLabel(side) {
        return this.customLabel(side) || "";
    }
    shortOf(side) {
        return this.customLabel(side) || TeamNameSet.SHORT_DEFAULTS[side];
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
        if (!TeamNameSet.isChoice(label))
            return;
        const other = this.labelOf(TeamNameSet.opposite(side));
        if (label !== TeamNameSet.DEFAULT_CHOICE && label === other)
            return;
        const choice = side === "blue" ? { blue: label, red: other } : { blue: other, red: label };
        this.commit(choice.blue === TeamNameSet.DEFAULT_CHOICE && choice.red === TeamNameSet.DEFAULT_CHOICE ? null : choice);
    }
    commit(choice) {
        this.opened = null;
        this.host.commit(choice).catch(() => this.host.notify(TeamNamePicker.FAIL));
        this.refresh();
    }
    labelOf(side) {
        const stored = this.names.storedChoice();
        return stored ? stored[side] : TeamNameSet.DEFAULT_CHOICE;
    }
    takenByOther(side) {
        const taken = this.labelOf(TeamNameSet.opposite(side));
        return taken === TeamNameSet.DEFAULT_CHOICE ? "" : taken;
    }
    selectedLabel(side) {
        return this.labelOf(side);
    }
    menuHtml(side) {
        const taken = this.takenByOther(side);
        const selected = this.selectedLabel(side);
        return [TeamNameSet.DEFAULT_CHOICE].concat(TeamNameSet.CLASS_CHOICES.slice()).map((label) => '<button type="button" data-team-choice="' + label + '"' + (label === selected ? ' class="on"' : "") + (label === taken ? " disabled" : "") + ">" + label + "</button>").join("");
    }
    closeAndForget() {
        this.opened = null;
    }
    toggleOf(side) {
        return document.querySelector('[data-team-pick="' + side + '"]');
    }
    menuOf(side) {
        return document.querySelector('[data-team-menu="' + side + '"]');
    }
}
TeamNamePicker.FAIL = "팀 이름을 바꾸지 못했어요.";
class TeamNameLabels {
    static refresh(names) {
        document.querySelectorAll("[data-team-name]").forEach((el) => {
            el.textContent = names.of(el.getAttribute("data-team-name"));
        });
        document.querySelectorAll("[data-team-aria]").forEach((el) => {
            el.setAttribute("aria-label", names.of(el.getAttribute("data-team-aria")) + " 킬 스코어");
        });
        document.querySelectorAll("[data-team-class]").forEach((el) => {
            const label = names.classLabel(el.getAttribute("data-team-class"));
            el.textContent = label;
            el.hidden = !label;
        });
        const hasBlue = !!names.classLabel("blue");
        const hasRed = !!names.classLabel("red");
        document.documentElement.classList.toggle("tbClassBlue", hasBlue);
        document.documentElement.classList.toggle("tbClassRed", hasRed);
        const scoreboard = document.getElementById("hudTop");
        if (!scoreboard)
            return;
        scoreboard.classList.toggle("hasClassBlue", hasBlue);
        scoreboard.classList.toggle("hasClassRed", hasRed);
    }
}
