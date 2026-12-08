interface ChessSkillEntry {
  readonly skill: string;
  readonly text: string;
  readonly passive: string;
}

interface ChessItemEntry {
  readonly stats: string;
  readonly text: string;
}

class ChessUnitCodex {
  static readonly ENTRIES: Readonly<Record<ChessUnitId, ChessSkillEntry>> = {
    knight: { skill: "방어태세", text: "4초 동안 받는 피해 50% 감소. 끝나면 붙은 적 1 / 1.25 / 1.5초 기절.", passive: "받는 피해 매번 10 감소." },
    cleric: { skill: "성역의 기도", text: "4초 동안 아군 모두 초당 40 / 60 / 90 회복.", passive: "기본 공격으로 다친 아군 36 / 54 / 81 회복." },
    berserker: { skill: "광폭화", text: "5초 동안 공격력 +40 / 60 / 90%, 공격 속도 +40%. 때릴 때마다 18 / 27 / 41 회복.", passive: "체력 40% 아래에서 4초 동안 초당 체력 5% 회복(한 번)." },
    archer: { skill: "난사", text: "화살 6발을 흩뿌려 발마다 30 / 45 / 68 피해.", passive: "한 번에 두 발. 맞힐 때마다 공격 속도 +4%(최대 20%)." },
    lurker: { skill: "은신", text: "2초 동안 은신(공격받지 않음). 다음 공격 120 / 180 / 270 추가 피해.", passive: "은신 뒤 첫 공격은 기습 피해." },
    thrower: { skill: "독안개", text: "적 쪽에 반지름 2칸 독안개 5초. 초당 19 / 28 / 43 피해, 30% 둔화. 안의 아군 초당 9 / 14 / 20 회복.", passive: "기본 공격에 3초 독." },
    duelist: { skill: "연속 찌르기", text: "대상을 5번 찔러 번마다 48 / 72 / 108 피해.", passive: "먼 적에게 돌진. 찌를 때마다 12 / 18 / 27 회복." },
    warden: { skill: "밀어내기", text: "대상에게 100 / 150 / 225 피해, 1 / 1 / 2칸 밀어내기, 1.5초 20% 둔화.", passive: "기본 공격에 2초 20% 둔화." },
    assassin: { skill: "처형 칼날", text: "4칸 안 가장 먼 적에게 날아가 170 / 255 / 385 피해, 1.5초 기절.", passive: "" },
    druid: { skill: "생명의 숲", text: "아군 쪽에 반지름 1칸 숲 6초. 안의 아군 초당 36 / 54 / 81 회복.", passive: "기본 공격에 덩굴 0.5초 속박. 마나 초당 +3." },
    pyro: { skill: "메테오", text: "운석 낙하. 가운데 270 / 405 / 610, 둘레 200 / 300 / 450 피해, 1.5초 기절.", passive: "기본 공격에 4초 화상." },
    cryo: { skill: "얼음 폭풍", text: "대상 둘레 120 / 180 / 270 피해, 1.5 / 1.75 / 2초 빙결.", passive: "기본 공격에 2초 20% 둔화. 3번 쌓이면 1초 빙결." },
    lancer: { skill: "꿰뚫기", text: "앞 4칸 찌르기. 줄 위 적 모두 220 / 330 / 495 피해, 1.5초 기절.", passive: "전투마다 처음 받는 공격 한 번 막기." },
    engineer: { skill: "포탑 설치", text: "뒤쪽에 포탑 설치(최대 2개). 8초 동안 발마다 32 / 48 / 72 피해.", passive: "렌치 투척. 맞은 적을 포탑이 먼저 노림." },
    sniper: { skill: "강궁", text: "대상에게 400 / 600 / 900 피해 화살.", passive: "4칸 이상 먼 적에게 피해 +30%." },
    shaman: { skill: "영역전개", text: "150 / 225 / 340 피해 폭발 후 영역 전개(초당 0.5칸, 최대 3칸). 닿은 적 1초 기절.", passive: "공격에 저주. 3번 쌓이면 150 / 225 / 340 피해 폭발. 영역 안에서 공격은 최대 체력 12 / 15 / 18% 피해, 0.5초 기절." },
    smith: { skill: "내려찍기", text: "4칸 안 적에게 도약. 200 / 300 / 450 피해, 1초 기절.", passive: "기본 공격이 0.5초 뒤 내려찍혀 0.5초 기절." },
    chainwraith: { skill: "사슬 갈고리", text: "5칸 안 적 끌어당기기. 150 / 225 / 340 피해, 1.5초 기절.", passive: "마나 초당 +5." },
    victor: { skill: "각성", text: "8초 각성. 둘레 2칸 200 / 300 / 450 피해, 잃은 체력 50 / 60 / 70% 회복.", passive: "초당 체력 1% 회복. 각성 중 공격은 둘레 2칸 전체." },
    bladedancer: { skill: "칼날 폭풍", text: "4초 동안 칼날 회전. 둘레 적에게 번마다 70 / 105 / 160 피해.", passive: "기본 공격이 둘레 적에게 40% 튐." },
    astrologer: { skill: "가르강튀아", text: "별 낙하. 반지름 2칸 135 / 205 / 1000 피해, 1.5 / 2 / 4초 기절.", passive: "기본 공격이 대상 둘레 1칸에 퍼짐. 4번째 공격마다 1초 기절." },
    colossus: { skill: "골렘 강림", text: "6초 동안 골렘 변신. 240 / 360 / 1200 회복, 3칸 안 80 / 120 / 600 피해, 받는 피해 30% 감소.", passive: "" },
    marina: { skill: "해일", text: "앞 4칸 해일. 340 / 510 / 1500 피해, 1 / 1 / 2.5초 기절. 닿은 아군 60 / 90 / 300 회복.", passive: "기본 공격으로 다친 아군 48 / 72 / 300 회복." },
    phantom: { skill: "유령 돌진", text: "앞 4칸 관통 후 3초 뒤 복귀. 350 / 525 / 1750 피해, 1.5 / 1.5 / 3초 기절.", passive: "베기가 줄 위 적 관통. 때릴 때마다 이동 속도 증가(최대 10번)." }
  };

  static of(id: ChessUnitId): ChessSkillEntry {
    return ChessUnitCodex.ENTRIES[id];
  }
}

class ChessTraitCodex {
  static readonly LINES: Readonly<Record<ChessTraitId, readonly string[]>> = {
    kingdom: ["아군 모두가 최대 체력 10% 보호막", "아군 모두 최대 체력 20% 보호막, 주는 피해 +10%", "아군 모두 최대 체력 35% 보호막, 주는 피해 +25%"],
    wild: ["야생 말 체력 +15%, 공격 속도 +10%", "야생 말 체력 +30%, 공격 속도 +20%", "야생 말 체력 +50%, 공격 속도 +35%"],
    elemental: ["원소 말의 스킬이 적을 5초 불태움(받는 회복 절반, 초당 체력 1%)", "스킬 화상 10초, 원소 말 스킬 피해 +15%"],
    undead: ["망령 말이 쓰러지면 그 자리에 해골 병사가 일어남", "해골 병사에 더해 전투 시작 때 골렘 소환(망령 말 체력 합의 22%)"],
    merc: ["대전에서 이기면 골드 +7", "대전에서 이기면 골드 +16"],
    guardian: ["수호자가 받는 피해 15% 감소", "수호자 받는 피해 30% 감소, 옆 아군도 10% 감소"],
    fighter: ["투사가 적을 쓰러뜨릴 때마다 공격력 +50%(이번 전투 동안 쌓임)", "투사가 적을 쓰러뜨릴 때마다 공격력 +110%(이번 전투 동안 쌓임)"],
    marksman: ["사수가 같은 적을 때릴수록 공격 속도 +6%씩(최대 5번)", "사수가 같은 적을 때릴수록 공격 속도 +10%씩(최대 5번)"],
    mage: ["마법사 스킬 피해 +15%", "마법사 스킬 피해 +30%"],
    assassin: ["체력 50% 아래 적에게 피해 +20%", "체력 50% 아래 적에게 피해 +45%"],
    healer: ["치유사가 주는 회복 +35%", "치유사가 주는 회복 +70%"]
  };

  static lines(id: ChessTraitId): readonly string[] {
    return ChessTraitCodex.LINES[id];
  }

  static members(id: ChessTraitId): ChessUnitSpec[] {
    return ChessUnitBook.LIST.filter((spec) => spec.origin === id || spec.role === id).slice().sort((a, b) => a.cost - b.cost);
  }
}

class ChessItemCodex {
  static readonly ENTRIES: Readonly<Record<ChessItemId, ChessItemEntry>> = {
    sword: { stats: "공격력 +10%", text: "재료. 다른 재료와 합치면 완성 아이템." },
    gem: { stats: "주는 피해 +10%", text: "재료. 다른 재료와 합치면 완성 아이템." },
    shield: { stats: "받는 피해 −10%", text: "재료. 다른 재료와 합치면 완성 아이템." },
    belt: { stats: "체력 +10%", text: "재료. 다른 재료와 합치면 완성 아이템." },
    greatsword: { stats: "공격력 +60% · 주는 피해 +10%", text: "강한 한 방." },
    tome: { stats: "주는 피해 +30%", text: "기본 공격·스킬 피해 증가." },
    bulwark: { stats: "받는 피해 −40%", text: "앞줄 버티기." },
    giantheart: { stats: "체력 +50%", text: "전투 중 초당 체력 2% 회복." },
    stormblade: { stats: "공격력 +10% · 주는 피해 +10%", text: "때릴 때마다 공격 속도 +6%(최대 60%)." },
    shadowmail: { stats: "공격력 +10% · 받는 피해 −10%", text: "체력 50% 아래에서 한 번, 2초 은신(피해 무시)·나쁜 효과 제거." },
    waraxe: { stats: "공격력 +30% · 체력 +30%", text: "공격·체력 함께 증가." },
    crystal: { stats: "주는 피해 +10% · 받는 피해 −10%", text: "마나 절반을 갖고 시작하고, 공격할 때마다 마나 +5." },
    flameorb: { stats: "주는 피해 +10% · 체력 +10%", text: "공격에 10초 화상(초당 최대 체력 1% 피해)." },
    flameshield: { stats: "받는 피해 −10% · 체력 +10%", text: "시작 시 가장 가까운 적, 이후 2초마다 붙은 적에게 화상." }
  };

  static of(id: ChessItemId): ChessItemEntry {
    return ChessItemCodex.ENTRIES[id];
  }

  static recipeOf(id: ChessItemId): readonly [ChessMaterialId, ChessMaterialId] | null {
    for (const a of ChessItemBook.MATERIALS) for (const b of ChessItemBook.MATERIALS) if (ChessItemBook.combine(a, b) === id) return [a, b];
    return null;
  }
}

class ChessTipBox {
  static readonly MARGIN = 8;
  private readonly root = ChessDom.byId("tipBox");

  constructor() {
    document.addEventListener("pointerdown", (e) => {
      const target = e.target as HTMLElement;
      if (!this.root.hidden && !this.root.contains(target) && !target.closest("[data-tip]")) this.hide();
    }, true);
  }

  get open(): boolean { return !this.root.hidden; }

  show(anchor: HTMLElement, body: HTMLElement): void {
    this.root.textContent = "";
    this.root.appendChild(body);
    this.root.hidden = false;
    const at = anchor.getBoundingClientRect(), box = this.root.getBoundingClientRect(), M = ChessTipBox.MARGIN;
    const left = Math.max(M, Math.min(innerWidth - box.width - M, at.left + at.width / 2 - box.width / 2));
    const above = at.top - box.height - M;
    const top = above >= M ? above : Math.min(innerHeight - box.height - M, at.bottom + M);
    this.root.style.left = Math.round(left) + "px";
    this.root.style.top = Math.round(Math.max(M, top)) + "px";
  }

  hide(): void {
    this.root.hidden = true;
  }
}

class ChessCodexCard {
  static unit(id: ChessUnitId, face: string): HTMLElement {
    const spec = ChessUnitBook.get(id), box = ChessDom.make("div", "tip-unit");
    const head = ChessDom.make("div", "tip-head");
    head.appendChild(ChessDom.img(face, "tip-face"));
    const title = ChessDom.make("div");
    title.appendChild(ChessDom.make("b", "", spec.name));
    title.appendChild(ChessDom.make("small", "", spec.cost + "골드 · " + ChessUnitText.traits(id)));
    head.appendChild(title);
    box.appendChild(head);
    box.appendChild(ChessCodexCard.skillBlock(id));
    return box;
  }

  static skillBlock(id: ChessUnitId, starNote: boolean = true): HTMLElement {
    const spec = ChessUnitBook.get(id), entry = ChessUnitCodex.of(id), box = ChessDom.make("div", "tip-skill");
    const name = ChessDom.make("div", "tip-skill-name");
    name.appendChild(ChessDom.make("b", "", "스킬 · " + entry.skill));
    name.appendChild(ChessDom.make("span", "tip-mana", "마나 " + spec.mana0 + "/" + spec.manaMax));
    box.appendChild(name);
    box.appendChild(ChessDom.make("p", "", entry.text));
    if (entry.passive) {
      box.appendChild(ChessDom.make("div", "tip-skill-name", "패시브"));
      box.appendChild(ChessDom.make("p", "", entry.passive));
    }
    if (starNote) box.appendChild(ChessDom.make("small", "tip-note", "숫자는 ★1 / ★2 / ★3"));
    return box;
  }

  static trait(id: ChessTraitId, count: number, face: (id: ChessUnitId) => string): HTMLElement {
    const spec = ChessTraitBook.get(id), tier = ChessTraitBook.tier(id, count), box = ChessDom.make("div", "tip-trait");
    box.appendChild(ChessDom.make("b", "tip-title", spec.icon + " " + spec.name + "  " + count));
    ChessTraitCodex.lines(id).forEach((line, i) => {
      const row = ChessDom.make("div", "tip-tier" + (i + 1 === tier ? " on" : count >= spec.steps[i] ? " met" : ""));
      row.appendChild(ChessDom.make("span", "tip-step", "(" + spec.steps[i] + ")"));
      row.appendChild(ChessDom.make("span", "", line));
      box.appendChild(row);
    });
    const faces = ChessDom.make("div", "tip-members");
    for (const member of ChessTraitCodex.members(id)) {
      const cell = ChessDom.make("span", "tip-member");
      cell.style.setProperty("--cost", ChessCostLook.color(member.cost));
      cell.appendChild(ChessDom.img(face(member.id)));
      cell.appendChild(ChessDom.make("small", "", member.name));
      faces.appendChild(cell);
    }
    box.appendChild(faces);
    return box;
  }

  static item(id: ChessItemId): HTMLElement {
    const entry = ChessItemCodex.of(id), box = ChessDom.make("div", "tip-item");
    box.appendChild(ChessDom.make("b", "tip-title", ChessUnitText.icon(id) + " " + ChessItemBook.label(id)));
    box.appendChild(ChessDom.make("div", "tip-stats", entry.stats));
    box.appendChild(ChessDom.make("p", "", entry.text));
    const recipe = ChessItemCodex.recipeOf(id);
    if (recipe) box.appendChild(ChessDom.make("small", "tip-note", "조합: " + ChessUnitText.icon(recipe[0]) + ChessItemBook.label(recipe[0]) + " + " + ChessUnitText.icon(recipe[1]) + ChessItemBook.label(recipe[1])));
    return box;
  }

  static odds(level: number): HTMLElement {
    const box = ChessDom.make("div", "tip-odds"), table = ChessDom.make("table");
    box.appendChild(ChessDom.make("b", "tip-title", "레벨별 상점 확률"));
    const head = ChessDom.make("tr");
    head.appendChild(ChessDom.make("th", "", "Lv"));
    for (let cost = 1; cost <= 4; cost++) {
      const cell = ChessDom.make("th", "", cost + "골드");
      cell.style.color = ChessCostLook.color(cost);
      head.appendChild(cell);
    }
    table.appendChild(head);
    for (let lv = 1; lv <= ChessBalance.MAX_LEVEL; lv++) {
      const row = ChessDom.make("tr", lv === level ? "on" : "");
      row.appendChild(ChessDom.make("td", "", String(lv)));
      ChessBalance.SHOP_ODDS[lv].forEach((odds) => row.appendChild(ChessDom.make("td", "", odds > 0 ? Math.round(odds * 100) + "%" : "-")));
      table.appendChild(row);
    }
    box.appendChild(table);
    return box;
  }
}
