"use strict";
class ContestStageControl {
    constructor(store, onPlayoffStarted = () => undefined) {
        this.store = store;
        this.onPlayoffStarted = onPlayoffStarted;
        this.running = false;
    }
    noteText(tournament) {
        const meta = tournament.meta;
        if (meta.stage !== "league")
            return "플레이오프를 진행하고 있습니다. 시드: " + ContestStageControl.seedText(meta.seeds || []);
        if (!meta.leagueClosed)
            return "리그전 " + ContestLeagueProgress.finishedCount(tournament) + "/" + ContestLeagueProgress.total(tournament) + "대전 완료";
        const tied = ContestRankDraw.tiedGroups(ContestStandings.compute(tournament));
        return "리그전이 마감되었습니다." + (tied.length ? " 상대 전적까지 같은 반: " + ContestStageControl.tiedText(tied) + " (플레이오프를 시작할 때 추첨합니다)" : " 순위가 모두 정해졌습니다.");
    }
    buttonsHtml(tournament) {
        const buttons = [];
        if (ContestStageGate.canClose(tournament))
            buttons.push('<button class="cb-btn cb-primary" data-act="close">리그전 마감</button>');
        if (ContestStageGate.canStartPlayoff(tournament))
            buttons.push('<button class="cb-btn" data-act="reopen">마감 취소</button>', '<button class="cb-btn cb-primary" data-act="playoff">플레이오프 시작</button>');
        return buttons.join(" ");
    }
    recorderCardHtml(tournament) {
        if (!ContestStageGate.isLeagueOver(tournament))
            return "";
        return '<section class="cb-stagecard"><h3>' + (tournament.meta.leagueClosed ? "플레이오프 준비" : "리그전이 모두 끝났습니다") + "</h3><p>" + ContestHtml.escape(this.noteText(tournament)) + "</p>" + '<div class="cb-actions">' + this.buttonsHtml(tournament) + "</div></section>";
    }
    handles(act) {
        return act !== null && ContestStageControl.ACTIONS.includes(act);
    }
    async run(act) {
        if (this.running)
            return;
        this.running = true;
        try {
            if (act === "close")
                await this.close();
            else if (act === "reopen")
                await this.store.save(this.base() + "/meta/leagueClosed", null);
            else if (act === "playoff")
                await this.startPlayoff();
        }
        finally {
            this.running = false;
        }
    }
    base() {
        return ContestBoardPaths.tournament(this.store.tournamentId());
    }
    async close() {
        if (!window.confirm("리그전을 마감할까요? 승리 수·득실이 모두 같은 반은 상대 전적으로 순위가 정해집니다."))
            return;
        await this.store.save(this.base() + "/meta/leagueClosed", true);
    }
    async startPlayoff() {
        const tournament = this.store.tournament();
        const tied = ContestRankDraw.tiedGroups(ContestStandings.compute(tournament));
        if (tied.length && !window.confirm(ContestStageControl.tiedText(tied) + "은 상대 전적까지 같습니다. 지금 추첨으로 순위를 정할까요?"))
            return;
        const seeds = ContestStageGate.seedsFrom(tournament);
        if (!window.confirm("플레이오프를 시작할까요?\n시드: " + ContestStageControl.seedText(seeds)))
            return;
        const updates = { "meta/seeds": seeds, "meta/stage": "playoff" };
        const matches = ContestPlayoff.startMatches();
        for (const id of Object.keys(matches))
            updates["matches/" + id] = matches[id];
        await this.store.saveTogether(this.base(), updates);
        this.onPlayoffStarted();
    }
    static failText(error) {
        const refused = error instanceof ContestWriteError && !error.isNetworkProblem();
        return refused ? "저장 권한이 없습니다. 로그인한 계정을 확인하고, 선생님께 새 데이터베이스 규칙을 게시했는지 물어보세요." : "인터넷 연결이 불안정해 저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.";
    }
    static seedText(seeds) {
        return seeds.map((cls, index) => index + 1 + "등 " + cls).join(", ");
    }
    static tiedText(tied) {
        return tied.map((group) => group.join("·")).join(" / ");
    }
}
ContestStageControl.ACTIONS = ["close", "reopen", "playoff"];
