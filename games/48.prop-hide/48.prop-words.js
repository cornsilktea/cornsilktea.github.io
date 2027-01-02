"use strict";
class PhWords {
    static kind(index) { return PhKinds.LIST[index] ? PhWords.KINDS[PhKinds.LIST[index].name] : ""; }
}
PhWords.ROLE = { hunter: "술래", hider: "도깨비" };
PhWords.ME = "나";
PhWords.DUTY = { hunter: "물건으로 변한 도깨비를 잡아라", hider: "들키지 말고 별 12개를 모아라" };
PhWords.BUTTON = { hunter: "뿅망치", hider: "변신" };
PhWords.MISSED = "꽝!";
PhWords.DOOR = "술래 출발";
PhWords.BOLT = "번개";
PhWords.BACK = "복귀";
PhWords.GOT_STAR = "별 +1";
PhWords.BOARD = { hunter: ["잡기", "꽝"], hider: ["별", "잡힘"] };
PhWords.WIN = { hunter: "술래 승리", hider: "도깨비 승리" };
PhWords.WON = "승리";
PhWords.LOST = "패배";
PhWords.BOT = "AI";
PhWords.AWARD = { furniture: "최고의 가구", rich: "별 부자", sharp: "눈썰미" };
PhWords.KINDS = {
    bookcase: "책장", desk: "책상", books: "책 묶음", mimic: "이빨 책", couch: "소파", armchair: "안락의자", lowtable: "낮은 탁자", mirror: "거울", bed: "침대", dresser: "서랍장", lamp: "스탠드", table: "식탁", chair: "의자",
    fridge: "냉장고", oven: "오븐", jar: "항아리", chest: "보물 상자", trunk: "여행 가방", barrel: "나무통", throne: "왕좌", cactus: "선인장", bonsai: "분재", pumpkin: "호박", jack: "호박 등", candle: "촛대", lantern: "등불", pillar: "기둥",
};
