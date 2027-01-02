class PhWords {
  static readonly ROLE: Readonly<Record<PhRole, string>> = { hunter: "술래", hider: "숨는 사람" };
  static readonly DUTY: Readonly<Record<PhRole, string>> = { hunter: "물건으로 변신한 6명을 찾아라", hider: "물건인 척 숨어라" };
  static readonly BUTTON: Readonly<Record<PhRole, string>> = { hunter: "뿅망치", hider: "변신" };
  static readonly CAUGHT = "적발!";
  static readonly MISSED = "헛침";
  static readonly EXPOSED = "잡혔다";
  static readonly DOOR = "술래 입장";
  static readonly LEFT = "남은 사람";
  static readonly WIN: Readonly<Record<PhRole, string>> = { hunter: "술래 승리", hider: "숨는 팀 승리" };
  static readonly FOUND: readonly [string, string] = ["6명 중 ", "명 적발"];
}
