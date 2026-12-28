# 전체화면 (공용 `common/fullscreen-keeper.js`)

소스는 `ts/common/fullscreen-keeper.ts`. 24·25·30~43·45~47번과 대회 관리(`contest-board.html`)가 쓴다.

```html
<script charset="utf-8" src="common/fullscreen-keeper.js?v=20261226a" data-watch data-make-room="#btnGameLeave, #hudRight"></script>
```

- `data-watch`: 바로 시작한다. 30·32·45번은 없이 불러오고 코드에서 `new FullscreenKeeper(document).watch()` 로 시작한다.
- `data-make-room`: 화면 오른쪽 위 구석에 있는 게임 버튼·HUD. 확대/축소 버튼 자리(40px)만큼 왼쪽으로 비켜 준다(`margin-right`). `right` 로 자리를 잡은 요소만 움직인다. 랜덤 매칭의 `.mk-leave` 는 저절로 포함된다.
- 주소에 `&test`·`&sim` 이 있으면 켜지 않는다.

## 동작

| 상황 | 결과 |
|---|---|
| 손가락으로 아무 곳이나 눌렀다 뗌 | 전체화면이 아니면 켜진다 |
| 두 번 탭 | 켜진 채로 있다(끄지 않는다) |
| 오른쪽 위 버튼 | 켜고 끈다. 직접 끄면 버튼을 다시 누를 때까지 저절로 켜지지 않는다 |
| 확인창·로그인 창·뒤로 가기로 풀림 | 다음 터치에 다시 켜진다 |
| 요청이 3번 연달아 실패 | 3초 쉬고 다음 터치에 다시 요청한다. 버튼은 쉬는 중에도 된다 |
| 마우스(PC) | 저절로 켜지지 않는다. 버튼이나 F11. 32번만 두 번 클릭도 된다 |
| 지원하지 않는 브라우저(아이폰) | 버튼이 나오지 않는다. 24번은 아래 안내 버튼이 대신 나온다 |

## 아이폰 (`common/home-screen-guide.js`, 2026-12-26)

아이폰 사파리에는 웹페이지를 전체화면으로 바꾸는 기능이 없다. 홈 화면에 추가한 아이콘으로 열면 주소창 없이 화면 전체로 열린다(시뮬레이터 iOS 26.5 에서 확인).
휴대폰 배치가 있는 게임은 `fullscreen-keeper.js` 다음 줄에 아래를 넣는다. 아이폰에서만 같은 자리에 같은 모양 버튼이 나오고, 누르면 추가하는 방법을 보여 준다. 홈 화면 아이콘으로 열었으면 나오지 않는다.

```html
<script charset="utf-8" src="common/home-screen-guide.js?v=20261226a"></script>
```

`<meta name="apple-mobile-web-app-capable" content="yes">` 와 `apple-touch-icon` 도 함께 넣는다. 안내를 열면 `window` 에 `home-guide-open` 이 오므로 게임을 멈출 때 쓴다. 지금은 24번만 쓴다.

## 바뀐 까닭 (2026-12-26 선생님 요청)

일부 학생 태블릿에서 전체화면이 되지 않았다. 예전 코드는 요청이 3번 실패하면 새로고침할 때까지 포기했고, 성공해도 실패 횟수를 지우지 않았다.
32번은 두 번 탭하면 첫 탭에 켜지고 두 번째 탭에 꺼졌다. 33~37번은 전체화면 코드가 없었다.
