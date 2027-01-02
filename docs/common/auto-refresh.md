# 자동 새로고침 (모든 게임 공통)

2026-12-23 선생님 요청. 새 버전을 올리면 학생이 직접 새로고침하지 않아도 저절로 바뀐다.
24·25·31~44·46·47·48번은 공용 모듈 `ts/common/auto-refresh.ts` 를 쓴다. 30번(`ArenaBuild`·`RoomBuilds`)과 45번은 같은 `BuildGate` 를 쓰는 자체 기능이 있다.

## 학생에게 보이는 모습

1. `만들기`·`입장`·`랜덤 매칭`·`매칭 시작`·`시작` 버튼을 누르면 그때만 `games/<게임>/build.json` 을 한 번 읽는다.
2. 더 새로운 번호가 있으면 "새 버전이 나와서 화면을 새로 고쳐요…" 를 띄우고 새로고침한다.
3. 새 화면에는 적어 둔 방 코드가 그대로 있고 "새 버전으로 바꿨어요. 하려던 버튼을 다시 눌러 주세요." 가 뜬다.

- 경기 도중에는 확인하지 않는다. 시간을 정해 두고 계속 묻지도 않는다.
- 2.5초 안에 못 읽으면 그냥 진행한다. 같은 번호로 60초 안에 두 번 새로고침하지 않는다(배포가 퍼지는 중일 때 되풀이 방지).

## 새 게임에 붙이기

`<head>` 의 `access-guard.js` 바로 다음에 두 줄을 넣는다(`?v=` 는 다른 게임의 값과 같게).

```html
<script charset="utf-8" src="common/build-gate.js?v=20261130a"></script>
<script charset="utf-8" src="common/auto-refresh.js?v=20261223a" data-build="0" data-file="games/<번호>.<게임이름>/build.json" data-buttons="#btnCreate, #btnRandom, #btnJoin, #btnStart" data-code="#joinCode"></script>
```

- `data-buttons`: 한 판을 시작하거나 방에 들어가는 버튼만. 경기 도중 버튼, 방에 머문 채 누르는 `다시 하기` 는 넣지 않는다.
- `data-code`: 방 코드 입력칸. 방이 없는 게임은 뺀다.
- 코드로 만드는 버튼은 `button.dataset.buildCheck = ""` 로 표시한다(41번 방의 `시작`). 랜덤 매칭 대기실의 `매칭 시작` 은 저절로 포함된다.
- 두 명 이상이 한 팀으로 랜덤 매칭하는 게임은 `MkFlowOptions` 에 `clientVersion: AutoRefresh.buildNumber()` 를 넣는다(25·34·35·38·39번). 팀에 옛 화면인 학생이 있으면 이름을 보여 주고 시작을 막는다.

그다음 `node tools/game-build.js` 를 실행하면 번호와 `build.json` 이 만들어진다.

## 고친 뒤 순서

1. 고치고, 컴파일하고, `?v=` 를 올린다.
2. 커밋 직전에 `node tools/game-build.js` — 내용이 바뀐 게임만 번호가 오른다. `common/` 파일을 고치면 그것을 쓰는 게임이 모두 오른다.
3. `node tools/game-build.js --check` 가 통과해야 푸시한다. 번호를 안 올린 게임, 없는 버튼 이름, 이 두 줄이 빠진 새 게임을 찾아낸다.

번호(`data-build`)와 `build.json` 은 손으로 고치지 않는다. 두 브랜치를 합치다 충돌하면 아무 쪽이나 고른 뒤 도구를 다시 실행한다.
26~29번은 개인전이라 빼 두었다. 붙이려면 두 줄을 넣고 `tools/game-build.js` 의 `EXEMPT` 에서 지운다.

## 한계

- 이 기능이 들어가기 전에 열어 둔 화면은 확인할 줄을 모르므로 한 번은 직접 새로고침해야 한다.
- 학생들이 이미 방 대기실에 모여 있을 때 새 버전이 올라오면, `시작` 을 누른 방장만 새로 바뀐다. 30번처럼 방 안의 옛 버전 학생을 찾아 시작을 막지는 않는다.
