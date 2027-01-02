class PhWords {
  static readonly ROLE: Readonly<Record<PhRole, string>> = { hunter: "술래", hider: "도깨비" };
  static readonly ME = "나";
  static readonly DUTY: Readonly<Record<PhRole, string>> = { hunter: "물건으로 변한 도깨비를 잡아라", hider: "들키지 말고 별 15개를 모아라" };
  static readonly BUTTON: Readonly<Record<PhRole, string>> = { hunter: "뿅망치", hider: "변신" };
  static readonly MISSED = "꽝!";
  static readonly DOOR = "술래 출발";
  static readonly BOLT = "번개";
  static readonly BACK = "복귀";
  static readonly GOT_STAR = "별 +1";
  static readonly BOARD: Readonly<Record<PhRole, readonly [string, string]>> = { hunter: ["잡기", "꽝"], hider: ["별", "잡힘"] };
  static readonly WIN: Readonly<Record<PhRole, string>> = { hunter: "술래 승리", hider: "도깨비 승리" };
  static readonly STARS = "별";
}
