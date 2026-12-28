class FaWords {
  static readonly CAUGHT_IT = "적발!";
  static readonly WAS_ROBOT = "로봇이었다";
  static readonly EXPOSED = "들켰다!";
  static readonly ROLE: Readonly<Record<FaRole, string>> = { detective: "감별사", agent: "요원" };
  static readonly DUTY: Readonly<Record<FaRole, string>> = { detective: "숨은 요원 6명을 찾아라", agent: "들키지 말고 임무를 끝내라" };
  static readonly COMMAND: Readonly<Record<FaCommandKind, string>> = { cheer: "만세!", wave: "손 흔들어!", sit: "앉아!", pushup: "팔굽혀펴기!", gather: "노란 바닥으로 모여!" };
  static readonly GESTURE: Readonly<Record<FaCommandKind, string>> = { cheer: "만세", wave: "손 흔들기", sit: "앉기", pushup: "팔굽혀펴기", gather: "" };
  static readonly MINI: readonly string[] = ["나사 조이기", "눈금 맞추기", "전압 맞추기"];
  static readonly WIN: Readonly<Record<FaWinner, string>> = { a: "요원 승리", d: "감별사 승리" };
  static readonly WORK = "작업";
  static readonly HAMMER = "뿅망치";
  static readonly SCAN = "스캔";
  static readonly AUTO = "자동";
  static readonly BACK_IN = "초 뒤 복귀";
  static readonly DOOR = "문 열림";
  static readonly AWARD = { robot: "가장 로봇 같은 사람", sleuth: "명탐정", worker: "일꾼" } as const;
  static readonly WHY = "왜 들켰을까";
}
