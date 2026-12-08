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
    knight: { skill: "방어태세", text: "4초 동안 받는 피해가 50% 줄고, 끝나면 붙어 있는 적을 1 / 1.25 / 1.5초 기절시켜요.", passive: "받는 피해를 매번 10씩 막아요." },
    cleric: { skill: "성역의 기도", text: "4초 동안 아군 모두를 초당 24 / 36 / 54 회복해요.", passive: "기본 공격이 다친 아군을 36 / 54 / 81 회복해요." },
    berserker: { skill: "광폭화", text: "5초 동안 공격력 +40 / 60 / 90%, 공격 속도 +40%. 광폭화 중에는 때릴 때마다 18 / 27 / 41 회복해요.", passive: "체력이 40% 아래로 내려가면 4초 동안 초당 체력 5%를 회복해요(한 번)." },
    archer: { skill: "난사", text: "화살 6발을 흩뿌려 한 발마다 30 / 45 / 68 피해를 줘요.", passive: "한 번에 두 발을 쏘고, 맞힐 때마다 공격 속도가 4%씩 올라요(최대 20%)." },
    lurker: { skill: "은신", text: "2초 동안 숨어 공격받지 않고, 다음 공격이 120 / 180 / 270 추가 피해를 줘요.", passive: "은신이 끝난 첫 공격이 기습 피해를 줘요." },
    thrower: { skill: "독안개", text: "적 쪽에 반지름 2칸 독안개를 5초 깔아 초당 30 / 45 / 68 피해와 30% 둔화, 안에 있는 아군은 초당 9 / 14 / 20 회복해요.", passive: "기본 공격이 3초 동안 독을 남겨요." },
    duelist: { skill: "연속 찌르기", text: "대상을 5번 찔러 한 번마다 55 / 83 / 124 피해를 줘요.", passive: "멀리 있는 적에게 달려들어 찌르고, 찌를 때마다 12 / 18 / 27 회복해요." },
    warden: { skill: "밀어내기", text: "대상에게 100 / 150 / 225 피해를 주고 1 / 1 / 2칸 밀어내며 1.5초 동안 20% 둔화시켜요.", passive: "기본 공격이 2초 동안 20% 둔화시켜요." },
    assassin: { skill: "처형 칼날", text: "4칸 안에서 가장 먼 적에게 날아가 150 / 225 / 340 피해와 1.5초 기절을 줘요.", passive: "" },
    druid: { skill: "생명의 숲", text: "아군 쪽에 반지름 1칸 숲을 6초 만들어 안에 있는 아군을 초당 36 / 54 / 81 회복해요.", passive: "기본 공격이 덩굴로 0.5초 묶고, 마나가 초당 3씩 차요." },
    pyro: { skill: "메테오", text: "운석을 떨어뜨려 가운데 300 / 450 / 675, 둘레 200 / 300 / 450 피해와 1.5초 기절을 줘요.", passive: "기본 공격이 4초 동안 불태워요." },
    cryo: { skill: "얼음 폭풍", text: "대상 둘레에 120 / 180 / 270 피해를 주고 1.5 / 1.75 / 2초 얼려요.", passive: "기본 공격이 2초 동안 20% 둔화, 3번 쌓이면 1초 얼려요." },
    lancer: { skill: "꿰뚫기", text: "앞으로 4칸을 찔러 줄 위 적 모두에게 220 / 330 / 500 피해와 1.5초 기절을 줘요.", passive: "전투마다 처음 받는 공격 한 번을 막아요." },
    engineer: { skill: "포탑 설치", text: "뒤쪽에 포탑을 세워 8초 동안 한 발에 38 / 56 / 84 피해로 쏴요(최대 2개).", passive: "렌치를 던져 맞힌 적을 포탑이 먼저 노려요." },
    sniper: { skill: "강궁", text: "대상에게 450 / 675 / 1000 피해를 주는 화살을 쏴요.", passive: "4칸 이상 떨어진 적에게 피해가 30% 더 들어가요." },
    shaman: { skill: "영역전개", text: "150 / 225 / 340 피해로 터지며 영역을 펼쳐 초당 0.5칸씩 3칸까지 넓혀요. 닿은 적은 1초 기절해요.", passive: "공격이 저주를 남기고 3번 쌓이면 150 / 225 / 340 피해로 터져요. 영역 안에서는 공격이 최대 체력 12 / 15 / 18% 피해와 0.5초 기절을 줘요." },
    smith: { skill: "내려찍기", text: "4칸 안 적에게 뛰어올라 200 / 300 / 450 피해와 1초 기절을 줘요.", passive: "기본 공격이 0.5초 뒤 내려찍혀 0.5초 기절시켜요." },
    chainwraith: { skill: "사슬 갈고리", text: "5칸 안 적을 끌어당겨 150 / 225 / 340 피해와 1.5초 기절을 줘요.", passive: "마나가 초당 5씩 차요." },
    victor: { skill: "각성", text: "8초 동안 각성해 둘레 2칸에 200 / 300 / 450 피해를 주고 잃은 체력의 50 / 60 / 70%를 회복해요.", passive: "초당 체력 1%를 회복하고, 각성 중에는 공격이 둘레 2칸을 모두 때려요." },
    bladedancer: { skill: "칼날 폭풍", text: "4초 동안 칼날을 돌려 둘레 적을 한 번에 60 / 90 / 135씩 베어요.", passive: "기본 공격이 둘레 적에게 40% 튀어요." },
    astrologer: { skill: "가르강튀아", text: "별을 떨어뜨려 반지름 2칸에 170 / 255 / 1000 피해와 1.5 / 2 / 4초 기절을 줘요.", passive: "기본 공격이 대상 둘레 1칸에 퍼지고, 4번째 공격마다 1초 기절시켜요." },
    colossus: { skill: "골렘 강림", text: "6초 동안 골렘이 되어 240 / 360 / 1200 회복, 3칸 안에 80 / 120 / 600 피해를 퍼뜨리고 받는 피해가 30% 줄어요.", passive: "" },
    marina: { skill: "해일", text: "앞 4칸에 해일을 일으켜 300 / 450 / 1500 피해와 1 / 1 / 2.5초 기절, 닿은 아군은 60 / 90 / 300 회복해요.", passive: "기본 공격이 다친 아군을 48 / 72 / 300 회복해요." },
    phantom: { skill: "유령 돌진", text: "앞 4칸을 꿰뚫고 3초 뒤 돌아오며 350 / 525 / 1750 피해와 1.5 / 1.5 / 3초 기절을 줘요.", passive: "베기가 줄 위 적을 꿰뚫고, 때릴 때마다 이동 속도가 쌓여요(최대 10)." }
  };

  static of(id: ChessUnitId): ChessSkillEntry {
    return ChessUnitCodex.ENTRIES[id];
  }
}

class ChessTraitCodex {
  static readonly LINES: Readonly<Record<ChessTraitId, readonly string[]>> = {
    kingdom: ["아군 모두가 최대 체력 10% 보호막", "아군 모두가 최대 체력 20% 보호막", "아군 모두가 최대 체력 35% 보호막"],
    wild: ["야생 말 체력 +15%", "야생 말 체력 +30%", "야생 말 체력 +50%"],
    elemental: ["원소 말이 마나 30을 더 갖고 시작", "시작 마나에 더해, 아군이 스킬을 쓸 때마다 원소 말 마나 +10"],
    undead: ["망령 말이 쓰러지면 붙어 있는 적 1초 기절", "기절에 더해 쓰러질 때 해골 병사도 하나 불러냄"],
    merc: ["이기면 골드 +2, 용병 공격력 +15%", "이기면 골드 +2, 용병 공격력 +45%"],
    guardian: ["수호자가 받는 피해 15% 감소", "수호자 받는 피해 30% 감소, 옆 아군도 10% 감소"],
    fighter: ["투사가 준 피해의 20%만큼 회복", "투사가 준 피해의 40%만큼 회복"],
    marksman: ["사수 공격 속도 +20%", "사수 공격 속도 +45%"],
    mage: ["마법사 스킬 피해 +20%", "마법사 스킬 피해 +50%"],
    assassin: ["체력 50% 아래 적에게 피해 +20%", "체력 50% 아래 적에게 피해 +45%"],
    healer: ["아군이 받는 회복 +30%", "회복 +30%, 5초마다 아군 모두 최대 체력 5% 회복"]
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
    sword: { stats: "공격력 +10%", text: "재료예요. 다른 재료와 합쳐 완성 아이템을 만들어요." },
    gem: { stats: "주는 피해 +10%", text: "재료예요. 다른 재료와 합쳐 완성 아이템을 만들어요." },
    shield: { stats: "받는 피해 −10%", text: "재료예요. 다른 재료와 합쳐 완성 아이템을 만들어요." },
    belt: { stats: "체력 +10%", text: "재료예요. 다른 재료와 합쳐 완성 아이템을 만들어요." },
    greatsword: { stats: "공격력 +60% · 주는 피해 +10%", text: "아주 강한 한 방을 위한 검이에요." },
    tome: { stats: "주는 피해 +30%", text: "기본 공격과 스킬 피해가 모두 커져요." },
    bulwark: { stats: "받는 피해 −40%", text: "앞줄을 버티게 해 주는 단단한 방패예요." },
    giantheart: { stats: "체력 +50%", text: "전투 중 초당 체력 2%를 회복해요." },
    stormblade: { stats: "공격력 +10% · 주는 피해 +10%", text: "때릴 때마다 공격 속도가 6%씩 올라요(최대 60%)." },
    shadowmail: { stats: "공격력 +10% · 받는 피해 −10%", text: "체력이 50% 아래가 되면 한 번, 2초 동안 숨어서 피해를 받지 않고 나쁜 효과를 지워요." },
    waraxe: { stats: "공격력 +30% · 체력 +30%", text: "공격과 체력을 함께 올려 줘요." },
    crystal: { stats: "주는 피해 +10% · 받는 피해 −10%", text: "마나 절반을 갖고 시작하고, 공격할 때마다 마나 +5." },
    flameorb: { stats: "주는 피해 +10% · 체력 +10%", text: "공격이 10초 동안 불태워 초당 최대 체력 1% 피해를 줘요." },
    flameshield: { stats: "받는 피해 −10% · 체력 +10%", text: "시작할 때 가장 가까운 적을, 그 뒤 2초마다 붙어 있는 적을 불태워요." }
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

  static skillBlock(id: ChessUnitId): HTMLElement {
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
    box.appendChild(ChessDom.make("small", "tip-note", "숫자는 ★1 / ★2 / ★3"));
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
