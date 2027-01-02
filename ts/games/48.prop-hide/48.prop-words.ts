class PhWords {
  static readonly ROLE: Readonly<Record<PhRole, string>> = { hunter: "술래", hider: "숨는 사람" };
  static readonly ME = "나";
  static readonly DUTY: Readonly<Record<PhRole, string>> = { hunter: "변신한 사람을 찾아 별을 막아라", hider: "물건인 척 별 15개를 모아라" };
  static readonly BUTTON: Readonly<Record<PhRole, string>> = { hunter: "뿅망치", hider: "변신" };
  static readonly CAUGHT = "적발!";
  static readonly MISSED = "헛침";
  static readonly EXPOSED = "잡혔다";
  static readonly DOOR = "술래 출발";
  static readonly BOLT = "번개";
  static readonly BACK = "복귀";
  static readonly GOT_STAR = "별 +1";
  static readonly BOARD: Readonly<Record<PhRole, readonly [string, string]>> = { hunter: ["적발", "헛침"], hider: ["별", "잡힘"] };
  static readonly WIN: Readonly<Record<PhRole, string>> = { hunter: "술래 승리", hider: "숨는 팀 승리" };
  static readonly STARS = "별";
}
