# 캐릭터 도감 (2026-12-01, KayKit Complete Collection v8 + Santa·Prototype Pete·Character 마네킹)

파일 위치는 구글 드라이브 `내 드라이브\3d-assets\organized\` 기준(이 PC는 `C:\Users\USER\내 드라이브\3d-assets\organized\`). 사진: [characters-base.jpg](characters-base.jpg)(모험가·해골), [characters-mystery.jpg](characters-mystery.jpg)(미스터리 36테마, 폴더 이름 표시).

**공통**: 사람형 캐릭터는 모두 뼈 23개·같은 뼈 이름이라 동작 파일을 이름으로 연결한다. 텍스처는 glb 에 내장. 몸 크기는 두 종류 — **M**(키 2~3.5, `animations/rig-medium/`), **L**(키 4 안팎, `animations/rig-large/`). 뼈 길이로 확인했고, 동작을 입혀 화면으로 본 것은 아니다.
L 은 원거리·시전·도구 동작이 없다(대기·이동·구르기·근접·피격·죽음만).

## 1. 모험가 9 — `characters/adventurers/`, 소품 `models/adventurer-gear/`

| 캐릭터 | 몸 | 컨셉 | 전용 소품 |
|---|---|---|---|
| Knight | M | 기사 | 검·방패 |
| Barbarian | M | 전사(곰 모자) | 도끼·둥근 방패·술잔 |
| Barbarian_Large | L | 대형 전사 | `*_Large` 도끼·방패 |
| Ranger | M | 사냥꾼 | 활·화살·화살통 |
| Rogue / Rogue_Hooded | M | 도적 / 두건 도적 | 단검·석궁·연막탄 |
| Mage | M | 마법사 | 지팡이·완드·마법책 |
| Druid | M | 자연 마법사(사슴뿔) | `druid_staff`·물약 |
| Engineer | M | 공학자 | 렌치·`turret_base`·산탄총 |

색 변형: `textures/*_alt_A/B/C.png`.

## 2. 해골 6 — `characters/skeletons/`, 소품 `models/skeleton-gear/`

Warrior · Rogue · Minion · Mage · Necromancer (M), Skeleton_Golem (L). 색 변형 `textures/skeleton_texture_A/B.png`.

## 3. 미스터리 46 (36테마) — `characters/mystery/<폴더>/`, 소품 `models/mystery-gear/<폴더>/`

| 계열 | 폴더 (캐릭터, 몸) | 전용 소품 |
|---|---|---|
| 판타지 영웅 | `paladin`(투구 있음/없음, M) | 망치·방패·책·황금상 |
| | `cleric`(M) | 철퇴·방패·책·성수대 |
| | `lorekeeper`(노학자, M) | 지팡이·책 |
| | `avian-swordsman`(새 검사, M) | 검·훈련 허수아비 |
| | `plant-warrior`(식물 전사, M) | 활·창·방패 |
| | `tiefling`(뿔·꼬리, M) | 쌍검 |
| | `hoarder`(짐꾼 모험가, M) | 배낭·검 |
| 몬스터·악당 | `orc-raider`(M) | 곤봉·도끼·전쟁북 |
| | `orc-brute`(L) | 도끼·깃발 |
| | `black-knight`(L) | 대검·방패 |
| | `frostgolem`(얼음 골렘, L) | 도끼 |
| | `monstrosity`(프랑켄슈타인풍, L) | 쇠스랑·문짝 방패 |
| | `vampire`(M) | 검·잔·왕좌·보석 |
| | `werewolf`(사람/늑대 변신 2, M) | 도끼·통나무 |
| | `witch`(M) | 빗자루·가마솥·버섯·물약대 |
| 로봇·SF | `robot`(2종, M) | 충전대 |
| | `clanker`(고철 로봇, L) | – |
| | `4gtn`(대형 기체, 2종, L) | 카타나 |
| | `combat-mech`(메카, M) | 미니건·도끼 |
| | `space-ranger`(평상/비행 2, M) | 헬멧·제트팩·소총·칼 |
| 현대인 | `protagonists`(학생풍 남녀 2, M) | – |
| | `driver`(M) | 자동차·콘 |
| | `hiker`(M) | 텐트·물병 |
| | `farmers`(2종, M) | 쇠스랑·손수레·밭·작물 |
| | `survivalist`(M) | 방패·표지판·산탄총·배낭 |
| | `marksman`(위장복 탈착, M) | 소총 |
| | `action-figure`(M) | 총·수류탄·머리 교체 4 |
| 역사·특수 직업 | `caveman`(M) | 창·곤봉·모닥불 |
| | `ninja`(M) | 카타나·수리검 |
| | `superhero`(M) | 망토·레이저·착지 효과 |
| | `magical-girl`(M) | 요술봉 |
| 축제·장난감 | `clown`(M) | 풍선·풍선 강아지·저글링·망치 |
| | `animatronic`(곰 인형 2, M) | 기타 |
| | `monster-costume`(공룡 탈 / 괴수 2, M) | 부서진 건물 |
| | `helpers`(요정 도우미 2, M) | 장난감 작업대·사탕 지팡이 |
| | `toy-soldier`(호두까기 병정, M) | 총·나팔·선물 상자 |

색·스킨 변형은 각 폴더 `textures/` (공룡 탈·닌자·마법소녀 등).

## 4. 추가 팩·시험용

| 캐릭터 | 파일 | 비고 |
|---|---|---|
| Santa | `characters/santa/Santa.glb` (M) | 선물 5종 `models/santa-gear/` |
| Prototype Pete 1.1 | `characters/prototype-pete-1.1/PrototypePete.glb` (M) | 헬멧 마네킹, 새 뼈대 |
| Character (마네킹) | `characters/classic-mannequin/Character.glb` (M, 뼈 41개) | **동작 95개 내장**, 4색 텍스처 |
| Mannequin Medium / Large | `characters/mannequin/` | 동작 시험용(Medium 은 뼈 21개) |
| Prototype Pete 옛판 | `characters/prototype-pete/` + `animations/prototype-pete/` | 전용 동작 30개, 위 뼈대와 호환 안 됨 |

사람형 합계: 모험가 9 + 해골 6 + 미스터리 46 + Santa·Pete·마네킹 3 = **64** (시험용 제외).

## 5. 캐릭터로 쓸 수 있는 소품 (뼈 없음 — 통째로 움직이는 방식)

| 컨셉 | 파일 (`models/` 아래) |
|---|---|
| 눈사람 2 · 진저브레드맨 | `holiday/snowman_A·B`, `holiday/gingerbread_man` |
| 미믹 | `dungeon/chest_mimic`, `mixed-bag-2/book_mimic` |
| 닭 인형 2 | `mixed-bag/chicken_plushie_A·B` |
| 풍선 강아지 4색 | `mystery-gear/clown/balloon_dog_*` |
| 말 7종 | `medieval-hexagon/units/neutral/horse_A~G` (탈것) |
| 게임 말 | `boardgame/meeple_*`·`pawn_*`·`chess_*`, `medieval-hexagon/units/*/unit_*` |
| 표적 | `prototype/Dummy_Base`, `mystery-gear/avian-swordsman/Trainingdummy_Base` |
