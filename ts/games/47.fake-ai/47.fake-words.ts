class FaWords {
  static readonly CAUGHT_IT = "적발!";
  static readonly WAS_ROBOT = "로봇이었다";
  static readonly EXPOSED = "검거!";
  static readonly ROLE: Readonly<Record<FaRole, string>> = { detective: "감별사", agent: "요원" };
  static readonly DUTY: Readonly<Record<FaRole, string>> = { detective: "숨은 요원 6명을 찾아라", agent: "들키지 말고 임무를 끝내라" };
  static readonly COMMAND = "노란 바닥으로 모여!";
  static readonly MINI: readonly string[] = ["나사 조이기", "눈금 맞추기", "전압 맞추기"];
  static readonly WIN: Readonly<Record<FaWinner, string>> = { a: "요원 승리", d: "감별사 승리" };
  static readonly WORK = "작업";
  static readonly HAMMER = "뿅망치";
  static readonly NEARBY: readonly [string, string] = ["현재 ", "명이 근처에 있습니다"];
  static readonly SCAN = "탐지";
  static readonly BOARD: Readonly<Record<FaRole, readonly [string, string]>> = { detective: ["탐지", "오판"], agent: ["수행", "발각"] };
  static readonly BACK_IN = "초 뒤 복귀";
  static readonly DOOR = "감별사 출동";
  static readonly AWARD = { robot: "가장 로봇 같은 사람", sleuth: "명탐정", worker: "일꾼" } as const;
  static readonly WHY = "왜 검거됐을까";
}
