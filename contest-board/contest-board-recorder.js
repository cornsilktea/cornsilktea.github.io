"use strict";
class ContestRecorderDraft {
    constructor() {
        this.kills = {};
    }
    reset() {
        this.kills = {};
    }
    scoreOf(classes) {
        const score = {};
        for (const cls of classes) {
            const text = this.kills[cls] || "";
            if (!text)
                return null;
            score[cls] = ContestGameEdit.normalKills(Number(text));
        }
        return score;
    }
    resultText(classes) {
        const score = this.scoreOf(classes);
        if (!score)
            return "두 반의 스코어를 넣으면 이긴 반이 정해집니다.";
        const record = ContestGameEdit.recordFromScore(score);
        return record ? "→ " + record.winner + " 승" : "스코어가 같습니다. 연장전까지 끝난 스코어를 넣으세요.";
    }
}
class ContestRecorderView {
    constructor(root, store, isTeacher) {
        this.root = root;
        this.store = store;
        this.isTeacher = isTeacher;
        this.selectedId = null;
        this.forfeitFor = null;
        this.draft = new ContestRecorderDraft();
        this.draftKey = "";
        this.stage = new ContestStageControl(store, () => this.showNextMatch());
    }
    start() {
        this.store.onChange(() => this.render());
        this.root.addEventListener("click", (event) => this.onClick(event));
        this.root.addEventListener("input", (event) => this.onInput(event));
        this.root.addEventListener("keydown", (event) => this.onKey(event));
        this.render();
    }
    tournament() {
        return this.store.tournament();
    }
    activeId(tournament) {
        if (this.selectedId && tournament.matches[this.selectedId])
            return this.selectedId;
        return ContestNextMatch.idOf(tournament);
    }
    render() {
        const tournament = this.tournament();
        if (!tournament) {
            this.root.innerHTML = '<p class="cb-empty">' + ContestLoadNotice.text(this.store.loadState(), "아직 만들어진 대회가 없습니다. 선생님이 관리 화면에서 대회를 만들어야 합니다.") + "</p>";
            return;
        }
        const focused = document.activeElement;
        const focusId = focused && this.root.contains(focused) ? focused.id : "";
        const id = this.activeId(tournament);
        const listScroll = this.root.querySelector(".cb-list")?.scrollTop || 0;
        this.root.innerHTML = this.headerHtml(tournament) + '<div class="cb-record">' + this.listHtml(tournament, id) + '<section class="cb-work">' + (id ? this.matchHtml(tournament, id) : '<p class="cb-empty">입력할 대전이 없습니다. 끝난 대전을 고치려면 목록에서 고르세요.</p>') + this.stage.recorderCardHtml(tournament, this.isTeacher) + "</section></div>";
        this.root.querySelector(".cb-list").scrollTop = listScroll;
        if (focusId)
            document.getElementById(focusId)?.focus();
    }
    headerHtml(tournament) {
        const pending = this.store.pendingCount();
        const status = this.store.isConnected() ? "" : '<p class="cb-warnbar" role="status">연결 끊김' + (pending ? " · 전송 대기 " + pending + "건 (연결되면 저절로 올라갑니다)" : "") + "</p>";
        return status + '<p class="cb-recstage"><span class="cb-stage">' + ContestLabels.stage(tournament) + "</span></p>";
    }
    listHtml(tournament, activeId) {
        const ids = ContestSchedule.orderedIds(tournament);
        const group = (title, picked) => (picked.length ? "<h3>" + title + "</h3>" + picked.map((id) => this.listItemHtml(tournament, id, id === activeId)).join("") : "");
        const league = (day) => ids.filter((id) => tournament.matches[id].stage === "league" && tournament.matches[id].day === day);
        const playoff = group("플레이오프", ids.filter((id) => tournament.matches[id].stage === "playoff"));
        return '<nav class="cb-list" aria-label="대전 고르기">' + playoff + group("리그전 1일차", league(1)) + group("리그전 2일차", league(2)) + "</nav>";
    }
    listItemHtml(tournament, id, active) {
        const match = tournament.matches[id];
        const teams = ContestMatchRules.teamsOf(tournament, id);
        const state = ContestMatchRules.stateOf(match, teams);
        const label = match.order === 4 && match.stage === "playoff" ? "결승" : match.order + "대전";
        const score = state.played > 0 ? ContestLabels.scoreText(state, teams) : "vs";
        return ('<button class="cb-item' + (active ? " cb-active" : "") + (state.done ? " cb-finished" : "") + '" data-act="pick" data-id="' + id + '"' + (active ? ' aria-current="true"' : "") + "><small>" + label + (state.done ? " ✔" : "") + "</small>" +
            "<span>" + ContestHtml.escape(teams.blue || "?") + " <b>" + score + "</b> " + ContestHtml.escape(teams.red || "?") + "</span></button>");
    }
    matchHtml(tournament, id) {
        const match = tournament.matches[id];
        const teams = ContestMatchRules.teamsOf(tournament, id);
        const title = '<h2 class="cb-rectitle">' + ContestHtml.escape(ContestLabels.matchTitle(tournament, id)) + "</h2>";
        if (!ContestMatchRules.isReady(teams))
            return title + '<p class="cb-empty">앞 대전이 끝나면 이 대전의 반이 정해집니다.</p>';
        const state = ContestMatchRules.stateOf(match, teams);
        const start = !match.started && state.played === 0 ? '<button class="cb-btn cb-primary cb-wide" data-act="start">대전 시작</button>' : "";
        const done = state.done ? '<p class="cb-donebar">' + ContestHtml.escape(state.winner || "") + " 승리로 끝난 대전입니다. 틀린 경기는 고치기를 누르세요.</p>" : "";
        const editing = this.draftKey ? Number(this.draftKey.replace("edit", "")) : 0;
        const formGame = editing || state.nextGame;
        return ('<div class="cb-rechead">' + title + '<p class="cb-recscore">' + ContestTeamChip.html(teams.blue, "neutral") + "<b>" + ContestLabels.scoreText(state, teams) + "</b>" + ContestTeamChip.html(teams.red, "neutral") + "</p></div>" +
            start + done + (formGame ? this.formHtml(teams, formGame, Boolean(editing)) : "") + this.savedGamesHtml(match, teams, editing) + this.clearHtml(match));
    }
    clearHtml(match) {
        if (!this.isTeacher || !Object.keys(match.games || {}).length)
            return "";
        return '<p class="cb-clear"><button class="cb-btn cb-danger" data-act="clear">이 대전 기록 모두 삭제</button></p>';
    }
    savedGamesHtml(match, teams, editing) {
        const rows = ContestGameKeys.listOf(match).map((n) => this.savedGameHtml(match, teams, n, n === editing)).join("");
        return rows ? '<h3 class="cb-savedtitle">입력한 경기</h3>' + rows : "";
    }
    savedGameHtml(match, teams, n, editing) {
        const record = match.games[ContestGameKeys.keyOf(n)];
        const [[blue], [red]] = this.sidesOf(teams, n);
        const score = ContestTeamChip.html(blue, "blue") + "<b>" + (record.kills[blue] ?? 0) + " : " + (record.kills[red] ?? 0) + "</b>" + ContestTeamChip.html(red, "red");
        const result = record.forfeit ? ContestHtml.escape(record.forfeit) + " 몰수패" : ContestHtml.escape(record.winner) + " 승";
        const remove = this.isTeacher ? '<button class="cb-btn" data-act="remove" data-game="' + n + '">삭제</button>' : "";
        return ('<div class="cb-saved-row' + (editing ? " cb-editing" : "") + '"><span class="cb-gname"><b>' + n + "경기</b><small>" + ContestLabels.composition(n) + '</small></span><span class="cb-gscore">' + score + '</span><span class="cb-gwin">' + result + "</span>" +
            '<span class="cb-gacts"><button class="cb-btn" data-act="edit" data-game="' + n + '">고치기</button>' + remove + "</span></div>");
    }
    sidesOf(teams, n) {
        const blueOfGame = ContestLabels.blueClassOf(teams, n);
        return [[blueOfGame, "블루"], [blueOfGame === teams.blue ? teams.red : teams.blue, "레드"]];
    }
    formHtml(teams, n, editing) {
        const sides = this.sidesOf(teams, n);
        const inputs = sides.map(([cls, side], index) => '<label class="cb-entry cb-entry-' + (index ? "red" : "blue") + '"><span>' + side + " <b>" + ContestHtml.escape(cls) + '</b></span><input id="cb-kill-' + cls + '" inputmode="numeric" autocomplete="off" maxlength="3" placeholder="0" data-cls="' + ContestHtml.escape(cls) + '" value="' + ContestHtml.escape(this.draft.kills[cls] || "") + '"></label>').join("<b>:</b>");
        const forfeit = this.forfeitFor === n ? '<div class="cb-forfeit">몰수패 반: ' + sides.map(([cls]) => '<button class="cb-btn cb-danger" data-act="forfeit-pick" data-game="' + n + '" data-cls="' + ContestHtml.escape(cls) + '">' + ContestHtml.escape(cls) + "</button>").join("") + ' <button class="cb-btn" data-act="forfeit-cancel">취소</button></div>' : "";
        const forfeitButton = this.isTeacher ? '<button class="cb-btn" data-act="forfeit" data-game="' + n + '">몰수</button>' : "";
        const cancel = editing ? '<button class="cb-btn" data-act="edit-cancel">취소</button>' : "";
        return ('<div class="cb-form" data-game="' + n + '"><h3>' + n + "경기 " + (editing ? "고치기" : "입력") + " <small>" + ContestLabels.composition(n) + '</small></h3><div class="cb-kills">' + inputs + "</div>" +
            '<p id="cb-result" class="cb-resultline" role="status">' + ContestHtml.escape(this.draft.resultText(sides.map(([cls]) => cls))) + "</p>" +
            '<div class="cb-actions"><button class="cb-btn cb-primary cb-wide" data-act="save" data-game="' + n + '">' + n + "경기 저장</button>" + cancel + forfeitButton + "</div>" + forfeit + "</div>");
    }
    pick(id) {
        this.selectedId = id;
        this.endEdit();
    }
    onInput(event) {
        const target = event.target;
        const cls = target.getAttribute("data-cls");
        if (!cls || target.tagName !== "INPUT")
            return;
        this.draft.kills[cls] = target.value.replace(/[^0-9]/g, "");
        if (target.value !== this.draft.kills[cls])
            target.value = this.draft.kills[cls];
        const inputs = Array.from(this.root.querySelectorAll(".cb-kills input"));
        const result = document.getElementById("cb-result");
        if (result)
            result.textContent = this.draft.resultText(inputs.map((input) => input.getAttribute("data-cls")));
    }
    onKey(event) {
        const target = event.target;
        if (event.key === "Enter" && target.tagName === "INPUT") {
            const form = target.closest(".cb-form");
            const empty = form ? Array.from(form.querySelectorAll("input")).find((input) => !input.value) : undefined;
            if (empty)
                empty.focus();
            else if (form)
                this.save(Number(form.getAttribute("data-game")));
        }
    }
    onClick(event) {
        const button = event.target.closest("button");
        if (!button)
            return;
        const act = button.getAttribute("data-act");
        const game = Number(button.getAttribute("data-game"));
        if (this.stage.handles(act))
            this.changeStage(act);
        else if (act === "pick")
            this.pick(button.getAttribute("data-id"));
        else if (act === "start")
            this.startMatch();
        else if (act === "save")
            this.save(game);
        else if (act === "forfeit") {
            this.forfeitFor = game;
            this.render();
        }
        else if (act === "forfeit-cancel") {
            this.forfeitFor = null;
            this.render();
        }
        else if (act === "forfeit-pick")
            this.forfeit(game, button.getAttribute("data-cls"));
        else if (act === "edit")
            this.beginEdit(game);
        else if (act === "edit-cancel")
            this.endEdit();
        else if (act === "remove")
            this.remove(game);
        else if (act === "clear")
            this.clearMatch();
    }
    showNextMatch() {
        this.selectedId = null;
        this.endEdit();
    }
    async changeStage(act) {
        try {
            await this.stage.run(act);
        }
        catch (error) {
            window.alert("저장하지 못했습니다. 교사 계정으로 로그인했는지 확인하세요.");
        }
    }
    endEdit() {
        this.draft.reset();
        this.draftKey = "";
        this.forfeitFor = null;
        this.render();
    }
    beginEdit(game) {
        const tournament = this.tournament();
        const id = tournament ? this.activeId(tournament) : null;
        if (!tournament || !id)
            return;
        const record = (tournament.matches[id].games || {})[ContestGameKeys.keyOf(game)];
        this.draft.reset();
        if (record) {
            for (const cls of Object.keys(record.kills))
                this.draft.kills[cls] = String(record.kills[cls]);
        }
        this.draftKey = "edit" + game;
        this.render();
    }
    async startMatch() {
        const tournament = this.tournament();
        const id = tournament ? this.activeId(tournament) : null;
        if (!tournament || !id)
            return;
        await this.store.save(ContestBoardPaths.tournament(this.store.tournamentId()) + "/matches/" + id + "/started", true);
    }
    async save(game) {
        const tournament = this.tournament();
        const id = tournament ? this.activeId(tournament) : null;
        if (!tournament || !id)
            return;
        const match = tournament.matches[id];
        const teams = ContestMatchRules.teamsOf(tournament, id);
        const score = this.draft.scoreOf(this.sidesOf(teams, game).map(([cls]) => cls));
        if (!score) {
            window.alert("두 반의 스코어를 모두 넣으세요.");
            return;
        }
        const record = ContestGameEdit.recordFromScore(score);
        if (!record) {
            window.alert("스코어가 같으면 저장할 수 없습니다. 연장전까지 끝난 스코어를 넣으세요.");
            return;
        }
        await this.commit(tournament, id, match, teams, game, record);
    }
    async forfeit(game, loser) {
        const tournament = this.tournament();
        const id = tournament ? this.activeId(tournament) : null;
        if (!tournament || !id)
            return;
        const teams = ContestMatchRules.teamsOf(tournament, id);
        const winner = loser === teams.blue ? teams.red : teams.blue;
        if (!window.confirm(loser + " 몰수패로 기록합니다. (" + loser + " 0 : 10 " + winner + ") 계속할까요?"))
            return;
        this.forfeitFor = null;
        await this.commit(tournament, id, tournament.matches[id], teams, game, ContestGameEdit.forfeitRecord(loser, winner));
    }
    async commit(tournament, id, match, teams, game, record) {
        if (!ContestGameEdit.canWrite(match, teams, game)) {
            window.alert("지금은 이 경기를 입력할 수 없습니다.");
            return;
        }
        const result = ContestGameEdit.apply(match, teams, game, record);
        let warning = "";
        if (result.removed.length)
            warning += "이 수정으로 대전이 " + result.removed.join("·") + "경기 전에 끝나, 그 뒤 경기 기록이 지워집니다.\n";
        if (match.stage === "playoff") {
            const cleared = ContestPlayoff.clearedGameCount(tournament, id, result.games);
            if (cleared > 0)
                warning += "뒤 대전 기록 " + cleared + "건이 지워집니다.\n";
        }
        if (warning && !window.confirm(warning + "계속할까요?"))
            return;
        const base = ContestBoardPaths.tournament(this.store.tournamentId());
        try {
            await this.store.save(base + "/matches/" + id + "/games", result.games);
            if (!match.started)
                await this.store.save(base + "/matches/" + id + "/started", true);
            if (warning && match.stage === "playoff")
                await this.clearDependents(tournament, id, result.games);
        }
        catch (error) {
            window.alert("저장하지 못했습니다. 로그인한 기록 담당 계정이 맞는지 확인하세요.");
            return;
        }
        this.draft.reset();
        this.draftKey = "";
        this.render();
    }
    async clearDependents(tournament, id, games) {
        if (ContestPlayoff.clearedGameCount(tournament, id, games) === 0)
            return;
        const base = ContestBoardPaths.tournament(this.store.tournamentId());
        for (const dependent of ContestPlayoff.dependentsOf(id)) {
            if (tournament.matches[dependent] && tournament.matches[dependent].games)
                await this.store.save(base + "/matches/" + dependent + "/games", null);
        }
    }
    async remove(game) {
        const tournament = this.tournament();
        const id = tournament ? this.activeId(tournament) : null;
        if (!tournament || !id)
            return;
        if (!window.confirm(game + "경기 기록을 삭제할까요? (재경기용)"))
            return;
        const games = ContestGameEdit.remove(tournament.matches[id], game);
        await this.store.save(ContestBoardPaths.tournament(this.store.tournamentId()) + "/matches/" + id + "/games", Object.keys(games).length ? games : null);
        this.endEdit();
    }
    async clearMatch() {
        const tournament = this.tournament();
        const id = tournament ? this.activeId(tournament) : null;
        if (!tournament || !id)
            return;
        const later = tournament.matches[id].stage === "playoff" ? ContestPlayoff.clearedGameCount(tournament, id, {}) : 0;
        const laterText = later > 0 ? "\n뒤 대전 기록 " + later + "건도 지워집니다." : "";
        if (!window.confirm(ContestLabels.matchTitle(tournament, id) + "의 경기 기록을 모두 삭제할까요? 되돌릴 수 없습니다." + laterText))
            return;
        this.selectedId = id;
        const base = ContestBoardPaths.tournament(this.store.tournamentId()) + "/matches/" + id;
        try {
            await this.store.save(base + "/games", null);
            await this.store.save(base + "/started", null);
            if (laterText)
                await this.clearDependents(tournament, id, {});
        }
        catch (error) {
            window.alert("삭제하지 못했습니다. 교사 계정으로 로그인했는지 확인하세요.");
            return;
        }
        this.endEdit();
    }
}
