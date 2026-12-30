# 대회 관리·전광판 — 구현 노트

설계는 `contest-board-proposal.md`. 이 파일은 만든 결과와 쓰는 법이다. (2026-12-10)

## 파일 지도
| 파일 | 역할 |
|---|---|
| `contest-board.html` | 화면 한 장(전광판·기록 입력·관리 메뉴). `?view=board|record|admin|menu`, 기록·관리·메뉴는 `?c=contest` 로 로그인 |
| `ts/contest-board/contest-board-rules.ts` | 화면을 모르는 순수 규칙(`ContestMatchRules`·`ContestStandings`·`ContestPlayoff`·`ContestTiebreakPlan`…) |
| `ts/contest-board/contest-board-api.ts` | 경로·Firebase REST(`ContestBoardApi`)·기록 담당 키 |
| `ts/contest-board/contest-board-store.ts` | 읽기(변경 알림 후 다시 읽기)·쓰기·끊김 대기열(`ContestOutbox`) |
| `ts/contest-board/contest-board-board.ts` | 전광판 화면(리그전·플레이오프)·새 결과 탭 제목 알림 |
| `ts/contest-board/contest-board-recorder.ts` | 기록 입력 화면 |
| `ts/contest-board/contest-board-admin.ts` | 관리 화면(대회 만들기·마감·플레이오프 시작·실격·기록 담당) |
| `ts/contest-board/contest-titles-rules.ts` | 타이틀 규칙(경기 찾기 `ContestGameLinker`·합산 `ContestPlayerTally`·타이틀 표 `ContestTitleBook`) |
| `ts/contest-board/contest-replay-reader.ts` | 다시보기 녹화에서 값 뽑기의 공통 부모(`ContestReplayReader`: 4개씩 받기·기기 저장·읽은 판 수 안내) |
| `ts/contest-board/contest-streaks.ts` | 연속 킬(녹화 읽기 `ContestStreakLoader`·계산 `ContestStreakCounter`·기기 저장 `ContestStreakShelf`) |
| `ts/contest-board/contest-records-view.ts` | `대회 기록` 화면(`ContestRecordsView`: 탭·경기 기록 읽기·경기 연결 고르기·PDF 버튼)과 탭의 부모 `ContestRecordTab` |
| `ts/contest-board/contest-titles-view.ts` | 타이틀 탭(`ContestTitlesTab`·카드 `ContestTitleCards`) |
| `ts/contest-board/contest-print-sheet.ts` | A4 한 장 출력의 부모 `ContestPrintSheet`(자식: `contest-titles-sheet.ts`·`contest-chars-sheet.ts`) |
| `ts/contest-board/contest-chars-rules.ts` | 캐릭터 통계 규칙(합산 `ContestCharTally`·한 줄 `ContestCharRow`·밴 목록 `ContestBanList`) |
| `ts/contest-board/contest-chars-view.ts` | 캐릭터 통계 탭(`ContestCharsTab`·표 `ContestCharTable`·밴 읽기 `ContestBanLoader`) |
| `ts/contest-board/contest-board-app.ts` | 시작점·메뉴·권한 판단 |
| `ts/contest-board/contest-entry.ts` | `contest.html` 의 `대회 관리` 버튼 표시 판단 |
| `contest-board/contest-board.css` | 화면 스타일(2026-12-27 HTML 에서 분리). 고치면 HTML 의 `?v=` 를 올린다 |
| `contest-board/*.js` | 컴파일 결과(손으로 고치지 않음) |

## 검사
```powershell
cd C:\Users\user\Documents\GitHub\cornsilktea.github.io; npx tsc -p .; node tools/contest-board-unit.js
```
- 규칙 검사 52건: 리그전 대진(블루·레드 2회씩, 연속 대전 없음), 3승 종료·5경기 열림, 동점 순서, 몰수 0:10, 실격 3-0, 상대 전적·추첨, 플레이오프 진출·수정 경고.
- 화면 시험: `node tools/contest-board-lab.js` 로 `.claude/contest-board-lab.html` 을 만들고 `http://localhost:8765/.claude/contest-board-lab.html?c=contest&view=admin&role=teacher` 를 연다(`role=teacher|recorder|none`, 가짜 메모리 DB 라 실제 Firebase 에 아무것도 안 보냄).

## 선생님이 해야 하는 것
1. `데이터베이스규칙.json` 의 새 `contestBoard` 블록을 Firebase 콘솔에 **게시**한다(게시 전에는 쓰기가 막힌다).
2. 관리 화면에서 새 대회를 만들고(버튼 아래에 "✔ 새 대회를 만들었습니다"·지금 대회 이름·만든 시각이 나온다, 2026-12-21), 기록 담당 학생의 학교 이메일을 지정한다.
3. 서버 노트북에서 `전광판 보기(새 탭)`을 2번 탭으로 열어 두고, 경기 사이에 `Ctrl+2`, 다시 관전으로 `Ctrl+1`.

## 아직 못 한 것·알아둘 것
- 실제 구글 로그인·실제 Firebase·실제 갤럭시탭/노트북에서의 확인은 못 했다(가짜 DB 로만 시험).
- 입력 기록(누가·언제) 로그는 아직 없다.
- 실격 처리 때 이미 진행 중이던 대전의 기록 경기는 무시하고 3-0 으로 계산한다.
- 진행 중인 대전의 이미 입력된 경기는 승리 수는 대전이 끝나야 오르지만, 세트 득실·스코어는 입력 즉시 순위에 반영된다.
- 서버 노트북에서 전광판 탭을 열어 두는 것이 서버 부하(`_server.csv`)에 영향이 없는지는 대회 전에 확인해야 한다.

## 여러 탭을 열면 "대회가 없습니다"로 보이던 문제 (2026-12-21)
- Firebase REST 는 HTTP/1.1 이라 한 브라우저가 동시에 6개까지만 연결한다. 전에는 탭마다 실시간 연결(EventSource)을 2개씩 잡아 3탭이면 가득 차고, 그다음 읽기·쓰기가 끝없이 기다렸다. 화면은 읽지 못한 것을 "아직 만들어진 대회가 없습니다"로 보여 줬다.
- 지금은 `ContestLiveFeed` 가 `navigator.locks` 로 한 탭만 연결을 잡고 나머지 탭에는 `BroadcastChannel` 로 알린다(그 탭을 닫으면 다른 탭이 이어받음). 탭이 몇 개든 연결은 2개다. 이 화면에 탭마다 붙드는 연결을 새로 더하지 않는다.
- 읽기·쓰기는 8초 안에 답이 없으면 실패로 보고 5초 뒤 다시 읽는다. `ContestLoadNotice` 가 불러오는 중·읽지 못함·대회 없음을 나눠 보여 주고, 다 읽기 전에는 `새 대회 만들기` 가 눌리지 않는다.

## 기록 입력은 스코어만 (2026-12-21 선생님 요청, 설계서 3절의 "이긴 반 고르기"를 대체)
- 두 반의 킬 스코어만 넣으면 큰 쪽이 승(`ContestGameEdit.recordFromScore`). 이긴 반 버튼과 `1`/`2` 키는 없앴다. 대회모드는 연장전이라 동점이 없으므로 같은 스코어는 저장되지 않는다.
- (2026-12-27 바뀜) `몰수`·`삭제`·`이 대전 기록 모두 삭제`도 기록 담당 학생이 쓸 수 있다. 맨 아래 절 참고.
- 가운데 경기를 지우면 그 경기부터 다시 입력한다(빈 경기가 있는 동안은 대전이 끝난 것으로 보지 않음).

## 순위 기준 (2026-12-21 선생님 요청, 규정 제8조의3)
- 현상금(30번 노트 5-38)이 생겨 킬 수가 아니라 **킬 스코어**로 센다. 저장 자리 이름 `kills` 는 그대로 두었다(DB 규칙 변경 없음).
- 승리 수(`wins`) → 세트 득실(`setDiff`) → 스코어 득실(`scoreDiff`) → 스코어 합(`scoreSum`) → 상대 전적(`ContestHeadToHead`). 혼성 단판 타이브레이커는 없앴다.
- 세 반 이상이면 그 반들끼리의 승수로 가르고, 갈린 뒤 남은 반끼리 다시 본다. 끝까지 같으면 `플레이오프 시작` 때 추첨(`ContestRankDraw`)해 시드로 저장한다. 추첨은 제안한 처리이며 선생님이 바꿀 수 있다.

## 전광판이 리그전에 머물던 문제와 화면 전면 수정 (2026-12-27 선생님 보고·요청)
- **증상**: `플레이오프 시작` 을 눌러 DB 의 `meta/stage` 는 `playoff` 인데 열려 있던 전광판은 리그전 그대로였다. 알림은 한 탭만 받아 나눠 주는데, 그 연결이 끊긴 표시 없이 죽으면 어느 탭도 알아채지 못했고 탭을 다시 봐도 다시 읽지 않았다. 시험 서버에서 연결을 멈춰 같은 증상을 재현했다. 선생님 노트북에서 정확히 무엇이 연결을 멈췄는지는 확인하지 못했다.
- **고침**(`ContestLiveFeed`): 탭을 다시 보거나 인터넷이 돌아오면 바로 다시 읽고 그 탭이 연결을 새로 맡는다. Firebase 가 30초마다 보내는 `keep-alive` 가 75초 동안 없으면 다시 연결한다(살아 있는지는 기기 안에서 15초마다 확인하고, 이때 Firebase 요청은 없다). 같은 브라우저에서 저장하면 다른 탭에 바로 알린다. 주기적 읽기는 넣지 않았다.
- **승점 삭제**: 승점은 승리 수와 항상 같아서 순위표와 코드(`points`)에서 뺐다. 순위 결과는 같다. 규정집 제8조의3 과 인쇄본도 `승리 수` 로 바꿨다.
- **전광판 크기**: 모든 크기를 `--u`(화면 폭 1%와 높이 1.8% 중 작은 값)로 잡아 1024×768~1920×1080 에서 스크롤 없이 한 화면을 채운다.
- **플레이오프 대진표**(`ContestBracketMap`·`ContestPlayoffView`): 카드 위치와 선 좌표를 같은 백분율로 적는다. 카드를 옮기면 `LINES` 도 같이 고친다. 승자가 정해진 선은 금색으로 굵어진다.
- **기록 입력**: 왼쪽에서 대전을 고르고 오른쪽 큰 칸에 스코어를 넣는다. 저장 규칙은 그대로다.
- **시험**: `node tools/contest-live-lab.js` 를 켜고 `http://localhost:8792/contest-board.html?view=board` 와 `?c=contest&view=record` 를 여러 탭으로 연다. 실제 연결 방식이고 Firebase 에는 쓰지 않는다. `/lab/stall?on=1` 을 열면 죽은 연결을 흉내 낸다.
- **리그전 전광판 단순하게**(같은 날 선생님 요청): 오른쪽(지금 대전·일차별 대진)은 처음에 접혀 있고 위쪽 `대진표 펼치기` 로 연다(`ContestScheduleFold`, 새로고침하면 다시 접힘). 순위표 아래의 완료 수·순위 기준 줄은 없앴고, 글자와 칸을 줄였다.
- **파랑·빨강의 뜻**(같은 날 선생님 결정): 두 색은 **그 경기의 실제 진영**에만 쓴다(스코어 입력 칸, 입력한 경기, `다음 n경기` 안내). 진영은 경기마다 바뀌므로 대전 전체의 세트 스코어·일차별 대진·플레이오프 대진표는 중립색(`cb-chip-neutral`)이다.
- **기록 입력창에서 마감·플레이오프 시작**(같은 날 선생님 요청): 리그전 10대전이 모두 끝나면 기록 입력창 아래에 `리그전 마감` → `마감 취소`·`플레이오프 시작` 이 나온다. 관리 창과 같은 `ContestStageControl`(`contest-board-stage.ts`)을 쓴다.
- 순위표 반 이름 아래의 `3/4대전` 표시도 없앴다(같은 날 선생님 요청).

## 기록 담당 학생이 태블릿에서 진행을 모두 맡는다 (2026-12-27 선생님 결정)
- 기록 입력창의 모든 버튼(스코어·고치기·몰수·삭제·대전 시작·마감·마감 취소·플레이오프 시작)이 기록 담당 학생에게도 나온다. 대회 만들기·기록 담당 지정·실격은 교사 관리 창에만 있다.
- **`데이터베이스규칙.json` 을 Firebase 콘솔에 다시 게시해야** 학생의 마감·플레이오프 시작이 저장된다. 학생은 리그전일 때만 마감·취소·시작할 수 있고, 시작한 뒤 되돌리거나 시드·대진·대회 이름을 바꾸지 못한다.
- 플레이오프 시작은 시드·대전 4개·단계를 `saveTogether`(PATCH) 한 번에 저장한다. 중간에 끊겨 반만 바뀌는 일이 없고, 연결이 나쁘면 아무것도 바뀌지 않은 채 다시 누르라고 알린다(전송 대기함에 넣지 않는다).
- 검사: `node tools/contest-rules-unit.js`(규칙 흉내), 시험 서버 `node tools/contest-live-lab.js` 에서 `&role=student`.

## 대회서버 주소에 `?c=contest` 가 없어도 `대회 관리` 버튼이 보인다 (2026-12-28)
- 반 고르기의 대회서버 버튼과 QR 은 `contest.html`(`?c=` 없음)이라 로그인 확인이 돌지 않아, 지정한 학생에게도 버튼이 나오지 않았다.
- `contest.html` 의 `common/account-login.js` 태그에 `data-account-optional` 을 달아, 로그인을 요구하지 않고 이미 로그인한 기기인지만 확인한다. 로그인하지 않은 기기에는 오른쪽 위에 `로그인` 버튼이 나온다.

## 전체화면 버튼 (2026-12-28 선생님 요청)
- 메뉴·기록 입력·관리·전광판 모두 오른쪽 위에 공용 전체화면 버튼(`common/fullscreen-keeper.js`)이 있다. 태블릿은 아무 곳이나 누르면 저절로 켜지고, 화면을 옮겨 풀려도 다음 터치에 다시 켜진다. 머리 줄(`.cb-head`)은 버튼 자리만큼 비켜 준다.

## 대회 기록 화면 (2026-12-30 선생님 요청으로 통합)
- `대회 관리` → `타이틀 · 캐릭터 통계`(교사만). 한 화면의 탭 두 개이고, 옛 주소 `view=titles`·`view=chars` 는 그 탭을 연다. 탭을 바꾸면 주소도 바뀐다. 경기 기록은 화면을 열 때 한 번만 읽어 두 탭이 함께 쓴다.
- `경기 연결` 목록은 두 탭 모두 맨 아래에 있다. `… PDF로 저장 (A4 1장)` 은 지금 열린 탭을 출력한다. 연결되지 않은 경기, 계산하지 않은 연속 킬, 읽지 않은 밴이 있으면 먼저 묻는다.
- **대회 패치**(2026-12-30 선생님 요청, `contest-patch.ts` 의 `ContestPatch`): 대회를 만든 시각(`meta.createdAt`)에 열려 있던 30번 패치를 그 대회의 패치로 본다(진행 중에 새 패치가 나와도 바뀌지 않음. 2026년 12월 대회는 v7). 화면 위쪽과 두 PDF 머리글에 적는다. 캐릭터 통계는 역할표의 `since`(처음 나온 패치)로 걸러 그 패치에 있던 캐릭터만 보여 주고(v7 29명, v8 34명), 없던 캐릭터가 기록에 있으면 뺀 횟수를 알린다. **30번 새 패치를 열면 `ContestPatch.LIST` 에 시작 시각 한 줄을 더한다**(빠뜨리면 `contest-titles-unit.js` 가 실패한다).
- 탭을 더하려면 `ContestRecordTab` 자식과 `ContestPrintSheet` 자식을 만들고 `ContestRecordsView` 의 `tabs` 에 넣는다.

## 대회 타이틀 (2026-12-29 선생님 요청)
- 주소 `?c=contest&view=titles`. 14종을 5위까지 보여 주고, 같은 값이면 모두 같은 순위다.
- 순위 기준(같은 날 선생님 결정): 킬·어시스트·MVP 는 대회 **총합**, 피해량·회복량·막은 피해는 **경기당**, KDA 는 총합으로 계산, 한 경기 최다 킬은 가장 많이 넣은 한 판이다. KDA 는 가장 많이 뛴 선수의 절반 이상 경기를 뛴 선수만 센다. 경기당 3종에도 같은 제한을 둔 것은 한 판만 뛴 선수가 1위가 되는 일을 막으려는 제안이다(`ContestRegularTitle`).
- **MVP 최다의 동수 기준**(같은 날 선생님 결정): 횟수 → 경기 수가 적은 선수 → 승률 → 팀 순위(리그 순위표). 넷이 모두 같을 때만 공동 순위다. 승률은 연결된 30번 경기의 승패로 센다. 반별 최다 MVP 는 그대로 KDA 로 가린다.
- 추가 6종(같은 날 선생님 요청): 반별 최다 MVP(반마다 한 명, 횟수가 같으면 KDA), 경기당 최소 데스·경기당 받은 피해(절반 이상 출전 제한), 한 경기 최다 피해량, 한 경기 최다 연속 킬, 만능 플레이어(한 판 이상 쓴 캐릭터 종류). 받은 피해가 저장되지 않은 옛 판은 0으로 보지 않고 그 판을 빼고 나눈다.
- **연속 킬**은 보관소에 없어서 다시보기 녹화(Storage `replays/teambattle/<열쇠>.gz`)의 처치 순서로 센다. 쓰러지면 0으로 돌아가고 같은 팀 처치는 세지 않는다(30번 현상금과 같은 기준). 카드의 `녹화 읽고 계산하기` 를 누를 때만 아직 계산하지 않은 판을 한 번에 4개씩 받고, 결과는 그 기기 `localStorage`(`contest_streaks_v1`)에 남겨 다시 받지 않는다. 녹화가 없거나 읽지 못한 판 수를 카드에 적는다.
- **PDF로 저장**(2026-12-30 선생님 요청, `contest-titles-sheet.ts`): 14종을 A4 세로 한 장(`.cb-sheet`)으로 짜서 브라우저 인쇄 창을 연다. 공동 순위가 많으면 한 장에 들어갈 때까지 글자를 줄인다. 연결되지 않은 경기나 계산하지 않은 연속 킬이 있으면 먼저 묻는다. 학생 이름이 있으므로 PDF 를 저장소에 올리지 않는다.
- 30번은 고치지 않았다. 대회에 입력한 경기마다 30번 경기 보관소(`matchArchive/teambattle`)에서 **두 반과 스코어가 같은 대회모드 판**을 찾는다. AI 가 있는 판과 무승부는 뺀다. 한 판은 한 경기에만 연결한다.
- 반은 방에서 정한 팀 이름으로 읽고, 선수들의 실제 반이 다르면 선수 반을 믿는다(`찾음 (선수 반으로 추정)`).
- 스코어까지 같은 판이 더 있으면 `고르기 필요`, 없으면 `기록 없음`이다. 둘 다 집계에 넣지 않고 화면 아래 `경기 연결` 에서 선생님이 고른다. 몰수 경기는 선수 기록이 없다.
- 고른 것은 `contestBoard/tournaments/<대회>/links/<대전>/<g번호>` 에 보관소 열쇠 또는 `none`(집계에서 빼기)으로 저장한다. 교사만 쓸 수 있고 **DB 규칙은 바뀌지 않았다**.
- 보관소는 화면을 열 때 한 번, `경기 기록 다시 읽기` 를 누를 때 한 번 읽는다(대회 만든 날 0시부터, 300판씩). 주기적으로 읽지 않는다.
- 검사: `node tools/contest-titles-unit.js`. 화면 시험은 `contest-board-lab.html?c=contest&view=titles&role=teacher&seed=titles`(시험 자료는 `tools/contest-titles-seed.js`).
- 실제 Firebase 의 대회 기록으로는 아직 확인하지 못했다.

## 대회 캐릭터 통계 (2026-12-30 선생님 요청)
- 주소 `?c=contest&view=chars`. 대회에 입력한 경기 중 30번 판과 연결된 것만으로 제어판 직업 통계와 같은 표를 만든다. 연결은 타이틀 탭과 같은 것을 쓴다.
- 직업 목록·순서는 제어판과 같은 `common/team-battle-role-book.js` 를 읽는다. 단, **대회 패치에 있던 캐릭터만** 나온다(아래).
- **밴은 보관소에 없다.** `녹화에서 밴 기록 읽기` 를 누를 때만 다시보기 녹화에서 읽고, 결과는 그 기기 `localStorage`(`contest_bans_v1`)에 남긴다. 읽기 전에는 밴픽률이 `-` 이고, 읽은 뒤에는 녹화를 읽은 경기만으로 밴픽률을 계산한다. 다른 칸은 연결된 경기 전부로 계산한다.
- DB 규칙은 바뀌지 않았다. 검사는 `node tools/contest-titles-unit.js`, 화면 시험은 `contest-board-lab.html?c=contest&view=chars&role=teacher&seed=titles`.
- 실제 대회 자료의 수치는 교사 로그인이 필요해 만들 때 확인하지 못했다.
