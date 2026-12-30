"use strict";
class ContestPrintSheet {
    constructor(tournament, links) {
        this.tournament = tournament;
        this.links = links;
    }
    print() {
        const sheet = document.createElement("article");
        sheet.className = "cb-sheet";
        sheet.innerHTML = this.html(new Date());
        document.body.appendChild(sheet);
        ContestPrintSheet.fit(sheet);
        const pageTitle = document.title;
        document.title = this.tournament.meta.title + " " + this.name;
        window.addEventListener("afterprint", () => {
            document.title = pageTitle;
            sheet.remove();
        }, { once: true });
        window.print();
    }
    html(now) {
        const joined = ContestLinkList.matchesOf(this.links).length;
        return ("<header><h1>" + ContestHtml.escape(this.tournament.meta.title) + " <span>" + this.name + "</span></h1><p>" + ContestPatch.of(this.tournament).label + " 패치 · 입력한 " + this.links.length + "경기 중 " + joined + "경기 집계 · " +
            now.toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" }) + " 기준</p></header>" + this.bodyHtml());
    }
    static fit(sheet) {
        let size = ContestPrintSheet.LARGEST_PX;
        sheet.style.fontSize = size + "px";
        while (size > ContestPrintSheet.SMALLEST_PX && (sheet.scrollHeight > sheet.clientHeight || sheet.scrollWidth > sheet.clientWidth)) {
            size -= ContestPrintSheet.STEP_PX;
            sheet.style.fontSize = size + "px";
        }
    }
}
ContestPrintSheet.LARGEST_PX = 13;
ContestPrintSheet.SMALLEST_PX = 5;
ContestPrintSheet.STEP_PX = 0.25;
