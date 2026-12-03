# KayKit 에셋 도감 (새 게임 만들 때 어느 에셋을 쓸지 찾는 곳)

에셋 보관 폴더: 구글 드라이브 `내 드라이브\3d-assets\organized` (2026-12-02 부터 모든 컴퓨터가 구글 드라이브 "파일 미러링"으로 같은 내용을 갖는다. 이 PC 경로는 `C:\Users\USER\내 드라이브\3d-assets\organized`, 컴퓨터마다 사용자 이름 부분만 다르다. KayKit 의 glTF 만 용도별로 정리. FBX·OBJ·원본 폴더는 지움 — 필요하면 다시 받는다). 저장소에는 게임에 쓰는 것만 `assets/kaykit/` 에 둔다.
**2026-12-01 에 KayKit Complete Collection v8(24팩, 유료 전체판) + Santa·Prototype Pete 1.1·Character(마네킹)으로 새로 정리했다.** 옛 무료판에만 있던 것(Medieval Builder 1.0, 옛 Prototype Pete 와 동작 30개, 팀 배틀 합친 동작)은 그대로 이어받았다.
캐릭터 전체 목록은 [characters.md](characters.md).

팩을 새로 받으면 `tools/kaykit-organize.js` 의 계획표(`OrganizePlan`)를 고쳐 정리한 뒤 도감을 만든다(끊어진 텍스처 연결 자동 검사).

```bash
node tools/kaykit-organize.js "C:\Users\user\Downloads" "새 정리 폴더" "옛 organized(이어받을 때만)"
node tools/kaykit-catalog.js "C:\Users\USER\내 드라이브\3d-assets\organized" assets\kaykit kaykit-catalog
```

## 찾는 법 (3단계)

1. **이 파일**에서 팩·용도를 고른다 (아래 2·5절).
2. **빠른 검색**: `node tools/kaykit-find.js 단어 [단어…]` — 이름·폴더·애니메이션 클립 이름에서 모든 단어가 들어간 모델을 `팩 | 파일 | 삼각형 | 크기 | KB` 로 보여 준다. 예: `node tools/kaykit-find.js melee stab`, `node tools/kaykit-find.js tree`.
3. **전체 이름표**: [names.md](names.md) — 팩·폴더별 모든 모델 이름과 애니메이션 클립 이름·길이. `*` 는 이미 저장소 `assets/kaykit/` 에 복사된 것. 삼각형·크기·재질 등 전체 자료는 `catalog.json`.

## 1. 쓰는 방법 (공통)

- 모든 팩은 **glTF** 를 쓴다(three.js `GLTFLoader`). 대부분 `.gltf` + `.bin` + 팩 공용 텍스처 PNG 한 장 조합이라 **`.gltf`·`.bin`·PNG 를 같은 폴더에 같이 복사**해야 한다. 캐릭터·애니메이션·Medieval Builder·Skeleton 은 `.glb` 한 파일.
- 소품 팩은 모델마다 색을 따로 칠하지 않고 **텍스처 한 장(색 칸 격자)** 을 공유한다(`dungeon_texture.png` 등). 같은 팩 모델끼리는 재질이 같아 한 번에 묶어 그리기 좋다.
- 모델은 전부 저폴리(대부분 수십~수백 삼각형, 캐릭터 5천~9천)라서 갤럭시탭 S7 에서도 수백 개 놓을 수 있다. 캐릭터는 한 장면에 수십 명 이하로.
- 라이선스: KayKit 팩 전부 CC0(Kay Lousberg). 출처 표기 의무 없음.
- `tools` 가 읽은 크기(`size`)는 모델 좌표 기준 가로×높이×깊이(단위는 대략 미터). 무기는 길이가 Y 축.

## 2. 팩 한눈에 보기

| 폴더 | 모델 | 내용 | 이럴 때 쓴다 |
|---|---|---|---|
| `models/adventurer-gear` | 58 | 모험가 무기·방패·물약·포탑 받침 | 캐릭터 손에 들리는 소품 |
| `models/skeleton-gear` | 19 | 해골 무기·방패·화살 | 적 장비 |
| `models/mystery-gear/<테마>` | 139 | 미스터리 캐릭터 전용 소품(풍선·가마솥·텐트·왕좌·손수레 등) | 테마 장식·무기 |
| `models/santa-gear` | 5 | 선물 5종 | 겨울 이벤트 |
| `models/dungeon` | 283 | 벽·바닥·계단·기둥·문·횃불·상자·미믹 상자·가구 | 던전·성·미로 |
| `models/forest-nature` | 1588 | 나무·덤불·바위·풀. 루트가 Color1(202), Color2~8 은 하위 폴더 | 숲·들판 배경, 계절별 색 |
| `models/platformer` | 525 | 발판·함정·톱날·대포·깃발·별·컨베이어·파이프. blue/green/red/yellow/neutral (새 팩) | 장애물 코스·점프 게임·타워 클라임 |
| `models/medieval-hexagon` | 404 | 육각 타일·팀 색 건물·**units(말·배·대포·투석기·깃발)**·자연·소품 | 팀 점령·전략 |
| `models/medieval-builder` | 226 | 육각·정사각 타일과 건물(옛 무료판, 전체판에는 없음) | 타일 맵·타워 디펜스 |
| `models/boardgame` | 243 | 주사위·말·체스·카드·토큰·도미노 | 보드게임 |
| `models/restaurant` | 226 | 주방 가구·그릇·음식 재료 단계별 | 요리·식당 |
| `models/holiday` | 138 | 선물·트리·눈사람·진저브레드 집·기차 | 겨울 이벤트 |
| `models/resources` | 132 | 광물·목재·천·연료·부품 | 채집·건설 |
| `models/halloween` | 102 | 호박·묘비·관·울타리·해골 | 공포 스테이지 |
| `models/prototype` | 85 | 회색 기본 도형·표적·허수아비 | 프로토타입·사격장 |
| `models/furniture` | 74 | 침대·소파·책장·램프·러그 | 방 꾸미기 |
| `models/city` | 73 | 건물·도로·자동차·신호등 | 도시·자동차 |
| `models/rpg-tools` | 69 | 망치·톱·곡괭이·지도·나침반 | 제작·보물찾기 |
| `models/space-base` | 69 | 기지 모듈·착륙선·트럭·태양광 | 우주 기지 |
| `models/mixed-bag` | 59 | 기타·타코·우산·서커스 천막·닭 인형 | 이벤트·수집품 |
| `models/blocks` | 58 | 마인크래프트식 블록 | 블록 샌드박스 |
| `models/mixed-bag-2` | 50 | 고양이 헤드폰·게이머 의자·곰덫·거미줄·미믹 책·귀신의 집 | 장식·함정 |
| `models/weapons` | 48 | 판타지 검·도끼·활·창·망치·방패 | 무기 아이템 |
| `characters/` | 사람형 64 | [characters.md](characters.md) | 주인공·아군·적 |
| `animations/` | 16 | Rig_Medium 8·Rig_Large 6·팀 배틀 합본·옛 Pete | 4절 |

다른 색 텍스처는 각 폴더의 `textures/` 에 있다. 팩 사진은 `organized/previews/<팩>/`.

## 3. 캐릭터 (움직이는 것)

사람형 64종의 목록·전용 소품·몸 크기는 [characters.md](characters.md).
**뼈대**: 모든 캐릭터가 뼈 23개·같은 이름(마네킹 2종 제외). 뼈 길이로 Medium(아래팔 0.242, 엉덩이 0.406)과 Large(아래팔 0.581, 엉덩이 1.041)가 갈린다. Large = Barbarian_Large·Skeleton_Golem·Black Knight·Frost Golem·Orc Brute·Monstrosity·Clanker·4GTN 2종. Large 에는 `animations/rig-large/` 만 쓴다(Medium 동작을 입히면 팔다리 길이가 어긋남).
저장소에 없는 캐릭터는 `.glb` 한 파일만 복사하면 된다(텍스처 내장).

## 4. 애니메이션 — 클립이 들어 있는 파일

Rig_Medium 계열 8개 파일은 `organized/animations/rig-medium/` 에 있다(저장소 `assets/kaykit/animations/` 에는 게임이 쓰는 `teambattle_anims.glb` 만 둠). 클립 이름·길이 전체는 [names.md](names.md) 맨 위.

| 파일 | 클립 수 | 들어 있는 동작 |
|---|---|---|
| `Rig_Medium_General` | 15 | 대기(Idle_A/B)·피격(Hit_A/B)·죽음(Death_A/B + 쓰러진 자세)·상호작용·줍기·던지기·아이템 사용·등장(Spawn_Air/Ground) |
| `Rig_Medium_MovementBasic` | 11 | 걷기(Walking_A/B/C)·달리기(Running_A/B)·점프 5단계(Start·Idle·Land·Full_Short/Long) |
| `Rig_Medium_MovementAdvanced` | 13 | 웅크리기·기어가기·살금살금(Sneaking)·**구르기/회피 4방향(Dodge)**·옆걸음 달리기(Strafe)·뒤로 걷기·활/소총 든 채 달리기 |
| `Rig_Medium_CombatMelee` | 22 | 한손 베기/찌르기/점프 베기, 양손 베기/회전/찌르기, 쌍검, **막기(Block·Blocking·Block_Hit)**, 맨손 펀치/발차기 |
| `Rig_Medium_CombatRanged` | 20 | 권총·소총 조준/발사/장전, **활(당기기·조준·놓기)**, **마법(Raise·Shoot·Spellcasting·Summon)** |
| `Rig_Medium_Simulation` | 14 | 환호(Cheering)·손 흔들기·앉기/일어나기(의자·바닥)·눕기·팔굽혀펴기·윗몸일으키기 |
| `Rig_Medium_Tools` | 29 | 도끼질·삽질·곡괭이·망치질·톱질·**낚시 7단계**·자물쇠 따기·작업(Work_A~C)·물건 들기(Holding_A~C) |
| `Rig_Medium_Special` | 15 | 스켈레톤 전용(깨어남·죽음·부활·배회·도발)과 실험용 변신 |
| `teambattle_anims.glb` (`organized/animations/combined/`) | 약 40 | 30번 팀 배틀이 위 파일에서 골라 합친 것 |
| `organized/animations/prototype-pete/KayKit_AnimatedCharacter_v1.2.glb` | 30 | PrototypePete 전용: Idle·Walk·Run·Jump·Roll·Dash 4방향·Attack 계열·Block·Shoot·Dance·Cheer·Wave·Climbing·PickUp·Throw·Defeat 등 |

### Rig_Large (2026-10-10 추가, `organized/animations/rig-large/`) — 골렘·대형 바바리안용

| 파일 | 클립 수 | 들어 있는 동작 |
|---|---|---|
| `Rig_Large_General` | 6 | 대기(Idle_A·Idle_B 6초)·피격(Hit_A)·죽음(Death_A) |
| `Rig_Large_MovementBasic` | 3 | 걷기(Walking_A)·달리기(Running_A) |
| `Rig_Large_MovementAdvanced` | 5 | 구르기/회피 4방향(Dodge) |
| `Rig_Large_CombatMelee` | 16 | 한손 베기·찌르기, 양손 공격·**내려치기(Melee_2H_Slam 2.8초)**·양손 대기, 막기 5종, 쌍검, 맨손 대기·펀치·발차기·**강타(Melee_Unarmed_Smash 3.5초)** |
| `Rig_Large_Simulation` | 2 | 근육 자랑(Flexing 4.3초) |
| `Rig_Large_Special` | 2 | 변신 시험(EXPERIMENTAL_Large_Transform) |

**Medium 에는 있고 Large 에는 없는 것**: 원거리 전투(활·총·마법), 도구(Tools), 상호작용·줍기, 등장(Spawn), 죽음 B·피격 B, 걷기 B/C·달리기 B, 구르기 외 이동(웅크리기·옆걸음). 큰 병사는 근접 전투·이동·피격·죽음만 쓰면 되므로 부족하지 않지만, **대형 캐릭터에게 원거리·시전 동작은 줄 수 없다.**
EXTRA 팩 두 개 안의 `Animations/` 는 Rig_Medium·Rig_Large 의 General·MovementBasic 두 파일만 든 사본이라 따로 쓸 필요 없다(Character Animations 1.1 에 전부 들어 있음, 같은 크기로 확인).

고를 때 참고: 이름 끝이 `_Pose` 인 것은 길이 0초짜리 정지 자세, `T-Pose` 는 기준 자세. `Attack` 류는 1~2초, 죽음 B·소환(Summon)·낚시·곡괭이처럼 긴 것은 2.5~6초.

## 5. 게임 아이디어 → 에셋 바로 찾기

| 만들 게임 | 캐릭터·애니메이션 | 배경·소품 |
|---|---|---|
| 던전 탐험 / 방 탈출 | 모험가 + General·Movement·CombatMelee | Dungeon Pack(벽·바닥·계단·상자·열쇠) |
| 팀 점령 / 전략 | 모험가 + CombatMelee·Ranged | Medieval Hexagon(색별 건물·육각 타일), Forest Nature |
| 타일 맵 / 타워 디펜스 | 스켈레톤(적) | Medieval Builder 타일, Hexagon 건물 |
| 요리 / 식당 | 모험가 + Tools·Simulation | Restaurant Bits(주방·재료 단계별), Furniture |
| 보드게임 / 주사위 / 도미노 | (필요 없음) | BoardGameBits |
| 서바이벌 / 채집 / 낚시 | 모험가 + Tools(낚시·벌목·채굴) | Forest Nature, ResourceBits, RPGToolsBits |
| 공포 / 할로윈 | 스켈레톤 + Special | HalloweenBits, Dungeon |
| 함정·미믹 던전 / 귀신의 집 | 모험가 + 스켈레톤 | Mixed Bag 2(곰덫·거미줄·미믹 책·위자 보드·유령 토트백·haunted_manor), Halloween Bits, Dungeon |
| 겨울 / 선물 / 기차 | 모험가 + Simulation(환호) | Holiday Bits |
| 도시 / 자동차 | (자동차는 City Builder 5대) | City Builder Bits |
| 우주 기지 | 모험가 | Space Base Bits |
| 모험가 vs 해골 군단 RTS (우주전쟁 컨셉 변경안) | 모험가 9종 + 해골 6종(Warrior·Rogue·Minion·Mage·Necromancer·Golem), 대형은 Rig_Large | Dungeon Pack·Halloween Bits(납골당·묘비)·Medieval Hexagon(색별 건물)·Forest Nature, 포탑은 `turret_base` |
| 사격 / 활쏘기 | 모험가(Ranger) + CombatRanged | Prototype Bits(표적·벽), FantasyWeaponsBits(활·화살) |
| 블록 샌드박스 | 모험가 | BlockBits |
| 장애물 코스 / 프로토타입 | 모험가·Protagonists + MovementBasic·Advanced | Platformer(발판·함정), Prototype Bits |
| 집 꾸미기 | 모험가 + Simulation(앉기·눕기) | Furniture Bits |

## 6. 주의할 점

- 크기가 팩마다 다르다: KayKit 캐릭터 약 2m, 골렘·대형 바바리안은 4m 대. 쓰기 전에 `kaykit-find.js` 가 보여 주는 크기를 확인해 배율을 정한다.

- 색 변형 텍스처는 `characters/*/textures/` 에 있다. 소품 `.gltf` 는 `.bin`·PNG 와 함께 복사한다.
- 손에 쥐는 소품은 캐릭터 파일에 정해져 있지 않다(`handslot.r/l` 뼈에 따로 붙인다).
- **저장소에 없는 것은 `organized` 에서 복사**한다: `.gltf` 는 `.bin`·텍스처 PNG 도 함께(폴더째). 복사 위치는 기존 구조(`assets/kaykit/dungeon|medieval|props|characters|animations|textures`)를 따른다.
- `assets/kaykit/props/` 는 여러 팩의 소품을 섞어 둔 곳이라 같은 이름이 다른 팩에도 있을 수 있다(예: `wall`, `coin`, `table_medium`). names.md 의 `*` 는 이름만 비교한 표시다.
- FBX·OBJ·DAE 는 지웠다(웹에서는 glTF 만 씀). 블렌더 등에서 원본이 필요하면 KayKit 에서 팩을 다시 받는다.
- 3D 게임 성능·화질 자동 조절·메뉴 배경 규칙은 `CLAUDE.md` 의 3D 항목을 따른다.
