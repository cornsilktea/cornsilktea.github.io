"use strict";
class TeamBattleRoleBook {
    static ordered() {
        const groupAt = (role) => TeamBattleRoleBook.GROUPS.findIndex((group) => group.id === role.group);
        return TeamBattleRoleBook.ROLES.slice().sort((a, b) => groupAt(a) - groupAt(b) || a.name.localeCompare(b.name, "ko"));
    }
}
TeamBattleRoleBook.GROUPS = [
    { id: "fighter", name: "전사", icon: "⚔️" },
    { id: "caster", name: "마법사", icon: "✨" },
    { id: "shooter", name: "원거리 딜러", icon: "🏹" },
    { id: "assassin", name: "암살자", icon: "🗡️" }
];
TeamBattleRoleBook.ROLES = [
    { id: "warrior", name: "광전사", icon: "🪓", group: "fighter", heal: true },
    { id: "knight", name: "기사", icon: "🛡️", group: "fighter", block: true },
    { id: "duelist", name: "결투가", icon: "🤺", group: "assassin", heal: true },
    { id: "blacksmith", name: "대장장이", icon: "🔨", group: "fighter" },
    { id: "guardian", name: "수문장", icon: "🏰", group: "fighter" },
    { id: "lancer", name: "창술사", icon: "🔱", group: "fighter" },
    { id: "giant", name: "거신", icon: "🗿", group: "fighter", heal: true, block: true },
    { id: "wraith", name: "사슬 망령", icon: "⛓️", group: "fighter" },
    { id: "bearer", name: "선봉장", icon: "🚩", group: "fighter", block: true },
    { id: "shielder", name: "방패병", icon: "🧱", group: "fighter", block: true },
    { id: "necro", name: "네크로", icon: "💀", group: "caster", block: true },
    { id: "frost", name: "얼음술사", icon: "❄️", group: "caster" },
    { id: "cleric", name: "클레릭", icon: "✝️", group: "caster", heal: true },
    { id: "mage", name: "화염술사", icon: "🔥", group: "caster" },
    { id: "druid", name: "드루이드", icon: "🌿", group: "caster", heal: true },
    { id: "astrologer", name: "점성술사", icon: "🌠", group: "caster" },
    { id: "marina", name: "마리나", icon: "🌊", group: "caster", heal: true },
    { id: "arca", name: "아르카", icon: "🏮", group: "caster" },
    { id: "hunter", name: "헌터", icon: "🌙", group: "shooter" },
    { id: "ranger", name: "궁수", icon: "🏹", group: "shooter" },
    { id: "sniper", name: "저격수", icon: "🎯", group: "shooter" },
    { id: "thrower", name: "투척병", icon: "🧪", group: "shooter", heal: true },
    { id: "stormbow", name: "뇌전사수", icon: "⚡", group: "shooter" },
    { id: "shaman", name: "주술사", icon: "👊", group: "shooter" },
    { id: "engineer", name: "공학자", icon: "🔧", group: "shooter" },
    { id: "dancer", name: "검무희", icon: "🌸", group: "assassin" },
    { id: "rogue", name: "은신자", icon: "🗡️", group: "assassin" },
    { id: "phantom", name: "팬텀", icon: "👻", group: "assassin" },
    { id: "hitman", name: "자객", icon: "🔪", group: "assassin" },
    { id: "gerrard", name: "제라드", icon: "💨", group: "shooter", since: 8 },
    { id: "vega", name: "베가", icon: "🛰️", group: "shooter", heal: true, since: 8 },
    { id: "jupiter", name: "유피테르", icon: "🌩️", group: "caster", since: 8 },
    { id: "victor", name: "빅터", icon: "👹", group: "fighter", heal: true, since: 8 },
    { id: "ares", name: "아레스", icon: "😈", group: "fighter", heal: true, since: 8 }
];
