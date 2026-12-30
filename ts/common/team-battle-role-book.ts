/* 30번 직업 표(직업군 4개·직업 전체). 제어판 직업 통계(admin.html STATS_GAMES)와 대회 캐릭터 통계(contest-board)가 같이 쓴다(2026-12-30).
   30번 게임의 CHARS 와 같은 아이디·이름·아이콘(icon, 학생 개인 통계 표에 쓰임)·직업군(group)으로 둔다. 캐릭터가 새로 생기면 여기에도 한 줄 추가해야
   표에 나온다(데이터베이스규칙.json 의 teambattle/patchstats 허용 목록도 함께).
   표 순서는 게임의 CHAR_LIST 처럼 groups 순서 → 직업군 안에서 이름 가나다순으로 자동 정렬하므로 줄 순서는 상관없다.
   since 는 그 캐릭터가 처음 나온 패치 번호다(v8 부터 적음, 없으면 v7 이전). 대회 캐릭터 통계가 대회 패치에 있던 캐릭터만 보여 줄 때 쓰고 제어판은 쓰지 않는다.
   옛 직업(marksman·healer·tank·assassin) 통계는 데이터베이스에 남아 있지만 새 직업과 비교할 수 없어서 뺐다.
   회복은 광전사 광폭화(자기 회복)·투척병 독안개만 있다(게임의 CHARS heals 와 같게).
   막은 피해는 기사 방어태세·네크로 해골 병사가 받은 피해(3분의 1만)만 있다(게임의 CHARS blocks 와 같게). */
interface TeamBattleRoleGroup { id: string; name: string; icon: string; }

interface TeamBattleRole { id: string; name: string; icon: string; group: string; heal?: boolean; block?: boolean; since?: number; }

class TeamBattleRoleBook {
  static readonly GROUPS: ReadonlyArray<TeamBattleRoleGroup> = [
    { id: "fighter",  name: "전사", icon: "⚔️" },
    { id: "caster",   name: "마법사", icon: "✨" },
    { id: "shooter",  name: "원거리 딜러", icon: "🏹" },
    { id: "assassin", name: "암살자", icon: "🗡️" }
  ];

  static readonly ROLES: ReadonlyArray<TeamBattleRole> = [
    { id: "warrior",    name: "광전사", icon: "🪓", group: "fighter", heal: true },
    { id: "knight",     name: "기사", icon: "🛡️", group: "fighter", block: true },
    { id: "duelist",    name: "결투가", icon: "🤺", group: "assassin", heal: true },
    { id: "blacksmith", name: "대장장이", icon: "🔨", group: "fighter" },
    { id: "guardian",   name: "수문장", icon: "🏰", group: "fighter" },
    { id: "lancer",     name: "창술사", icon: "🔱", group: "fighter" },
    { id: "giant",      name: "거신", icon: "🗿", group: "fighter", heal: true, block: true },
    { id: "wraith",     name: "사슬 망령", icon: "⛓️", group: "fighter" },
    { id: "bearer",     name: "선봉장", icon: "🚩", group: "fighter", block: true },
    { id: "shielder",   name: "방패병", icon: "🧱", group: "fighter", block: true },
    { id: "necro",      name: "네크로", icon: "💀", group: "caster", block: true },
    { id: "frost",      name: "얼음술사", icon: "❄️", group: "caster" },
    { id: "cleric",     name: "클레릭", icon: "✝️", group: "caster", heal: true },
    { id: "mage",       name: "화염술사", icon: "🔥", group: "caster" },
    { id: "druid",      name: "드루이드", icon: "🌿", group: "caster", heal: true },
    { id: "astrologer", name: "점성술사", icon: "🌠", group: "caster" },
    { id: "marina",     name: "마리나", icon: "🌊", group: "caster", heal: true },
    { id: "arca",       name: "아르카", icon: "🏮", group: "caster" },
    { id: "hunter",     name: "헌터", icon: "🌙", group: "shooter" },
    { id: "ranger",     name: "궁수", icon: "🏹", group: "shooter" },
    { id: "sniper",     name: "저격수", icon: "🎯", group: "shooter" },
    { id: "thrower",    name: "투척병", icon: "🧪", group: "shooter", heal: true },
    { id: "stormbow",   name: "뇌전사수", icon: "⚡", group: "shooter" },
    { id: "shaman",     name: "주술사", icon: "👊", group: "shooter" },
    { id: "engineer",   name: "공학자", icon: "🔧", group: "shooter" },
    { id: "dancer",     name: "검무희", icon: "🌸", group: "assassin" },
    { id: "rogue",      name: "은신자", icon: "🗡️", group: "assassin" },
    { id: "phantom",    name: "팬텀", icon: "👻", group: "assassin" },
    { id: "hitman",     name: "자객", icon: "🔪", group: "assassin" },
    { id: "gerrard",    name: "제라드", icon: "💨", group: "shooter", since: 8 },
    { id: "vega",       name: "베가", icon: "🛰️", group: "shooter", heal: true, since: 8 },
    { id: "jupiter",    name: "유피테르", icon: "🌩️", group: "caster", since: 8 },
    { id: "victor",     name: "빅터", icon: "👹", group: "fighter", heal: true, since: 8 },
    { id: "ares",       name: "아레스", icon: "😈", group: "fighter", heal: true, since: 8 }
  ];

  static ordered(): TeamBattleRole[] {
    const groupAt = (role: TeamBattleRole): number => TeamBattleRoleBook.GROUPS.findIndex((group) => group.id === role.group);
    return TeamBattleRoleBook.ROLES.slice().sort((a, b) => groupAt(a) - groupAt(b) || a.name.localeCompare(b.name, "ko"));
  }
}
