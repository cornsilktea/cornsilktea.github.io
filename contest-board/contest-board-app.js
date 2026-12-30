"use strict";
class ContestRoleResolver {
    constructor(store) {
        this.store = store;
    }
    async resolve() {
        let teacher = false;
        try {
            teacher = localStorage.getItem(ContestRoleResolver.TEACHER_KEY) === "1";
        }
        catch (error) {
            teacher = false;
        }
        const user = window.PORTAL_USER;
        const recorder = !teacher && user ? await this.store.readRecorderFlag(user.email) : false;
        return { teacher, recorder };
    }
}
ContestRoleResolver.TEACHER_KEY = "portal_teacher";
class ContestMenuView {
    constructor(root, roles) {
        this.root = root;
        this.roles = roles;
    }
    render() {
        const admin = this.roles.teacher ? '<a class="cb-menubtn" href="contest-board.html?c=contest&view=admin">관리<small>대회 만들기 · 기록 담당 · 마감 · 플레이오프 · 실격</small></a><a class="cb-menubtn" href="contest-board.html?c=contest&view=titles">타이틀 · 캐릭터 통계<small>대회 경기만 모은 타이틀 14종과 캐릭터별 승률 · 밴픽률 · PDF 저장</small></a>' : "";
        this.root.innerHTML =
            '<header class="cb-head"><h1>대회 관리</h1><a class="cb-back" href="contest.html">← 대회서버</a></header><div class="cb-menu">' +
                '<a class="cb-menubtn" href="contest-board.html?c=contest&view=record">기록 입력<small>경기마다 두 반의 스코어를 입력합니다</small></a>' +
                '<a class="cb-menubtn" href="contest-board.html?view=board" target="_blank" rel="noopener">전광판 보기 (새 탭)<small>서버 노트북 2번 탭으로 열어 두세요</small></a>' +
                admin + "</div>";
    }
}
class ContestBoardApp {
    constructor() {
        this.root = document.getElementById("cb-root");
        this.store = new ContestBoardStore();
    }
    start() {
        const view = new URLSearchParams(location.search).get(ContestBoardApp.VIEW_PARAM) || "menu";
        if (view === "board") {
            document.body.classList.add("cb-boardmode");
            this.store.start();
            new ContestBoardView(this.root, this.store).start();
            return;
        }
        if (!/[?&]c=contest(&|$)/.test(location.search)) {
            location.replace("contest-board.html?c=contest&view=" + encodeURIComponent(view));
            return;
        }
        this.store.start();
        this.whenSignedIn(() => this.openRoleView(view));
    }
    whenSignedIn(action) {
        if (window.PORTAL_USER) {
            action();
            return;
        }
        document.addEventListener(AccountGate.USER_EVENT, () => action(), { once: true });
    }
    async openRoleView(view) {
        const roles = await new ContestRoleResolver(this.store).resolve();
        if (!roles.teacher && !roles.recorder) {
            this.root.innerHTML = '<p class="cb-empty">대회 관리는 선생님과 기록 담당 학생만 쓸 수 있습니다. <a class="cb-back" href="contest.html">← 대회서버</a></p>';
            return;
        }
        if (view === "record") {
            this.root.innerHTML = '<header class="cb-head"><h1>기록 입력</h1><a class="cb-back" href="contest-board.html?c=contest">← 대회 관리</a></header><div id="cb-record"></div>';
            new ContestRecorderView(document.getElementById("cb-record"), this.store).start();
        }
        else if (view === "admin" && roles.teacher) {
            this.root.innerHTML = '<header class="cb-head"><h1>대회 관리 — 관리</h1><a class="cb-back" href="contest-board.html?c=contest">← 대회 관리</a></header><div id="cb-admin"></div>';
            new ContestAdminView(document.getElementById("cb-admin"), this.store).start();
        }
        else if (ContestBoardApp.RECORD_VIEWS.includes(view) && roles.teacher) {
            this.root.innerHTML = '<header class="cb-head"><h1>대회 기록</h1><a class="cb-back" href="contest-board.html?c=contest">← 대회 관리</a></header><div id="cb-records"></div>';
            new ContestRecordsView(document.getElementById("cb-records"), this.store, view).start();
        }
        else {
            new ContestMenuView(this.root, roles).render();
        }
    }
}
ContestBoardApp.VIEW_PARAM = "view";
ContestBoardApp.RECORD_VIEWS = ["titles", "chars"];
new ContestBoardApp().start();
