# 교실 중계 서버 노트

제작 지시: [lan-relay-prompt.md](lan-relay-prompt.md). 지금은 **2단계(교사 화면과 로그인 확인)** 까지 만들었다(2026-11-30). 게임은 아직 하나도 연결하지 않았다. 30대 동시 실측은 아직이다.

## 2단계 — 교사 화면과 로그인 확인

- 교사 화면(`npm run lan`) 첫 화면은 접속 학생 목록(신호·이름·핑·지금 있는 곳·접속 시각)과 색별 인원. 예전 핑·부하 측정은 아래 `교실 확인` 접기 안.
- 핑: 2초마다 노트북↔태블릿, 최근 5개 중간값. 초록 40 이하·주황 41~100·빨강 100 초과 또는 3초 무응답·회색 화면 꺼짐/다른 앱·끊김은 1분 남김. 기준은 `roster.ts` 의 `LanSignalLevel`.
- 로그인: 연결 뒤 태블릿이 ID 토큰을 보내고 `LanTokenVerifier` 가 서명·만료·프로젝트·도메인·email_verified·신호 교환 계정과 같은지를 확인한다(교사 uid 는 도메인 예외). 통과해야 목록에 오르고 자료를 쓸 수 있다.
- 경로 제한: `games/<게임>/lan-routes.json` 의 `localRoots` 아래만 읽고 쓴다(서버는 켤 때 모두 읽음). `teacherOnly` 자리는 학생이 값을 넣거나 바꿀 수 없다(지우기는 됨). 30번 퍼즈 3칸이 여기 있다.
- 클라이언트는 `ts/common/lan-session.ts` 의 `LanClassroomLink`(연결·로그인·핑 응답·위치 알림, `use(database)`). 끊긴 뒤 자동 재연결은 3단계에서 넣는다.
- 확인 도구 태블릿 화면에 `로그인 확인` 줄이 생겼고, 교사 목록에 "확인 페이지"로 나온다. **실제 학교 계정 확인은 이 화면으로 노트북에서 본다.**

```powershell
node tools/lan-auth-check.js
```

## 1단계 — 어댑터와 서버

### 게임이 쓰는 데이터베이스 기능(30번 · match-kit · room-drop-recovery 조사, 2026-11-30)
| 기능 | 쓰는 곳 | 흉내 |
| --- | --- | --- |
| `ref`·`child` | 전부 | 됨 |
| `set`·`update`·`remove` | 방·선수·핑·상태, match-kit `ref("/").update` | 됨(update 는 Firebase 처럼 한 번에) |
| `push(값)` | `shots`·`meleeHits`·`effects`·`kills`·`hits/<id>` | 됨(Firebase 방식 키, 돌려준 값의 `key`·`then`) |
| `once("value")` | 방 입장·재접속·대기실 | 됨 |
| `on`·`off` (`value`·`child_added`·`child_changed`·`child_removed`) | 방 구독, 대기열 | 됨 |
| `transaction` | 방 만들기·밴픽·자리 바꾸기·대기열·대기실 | 됨(비교 후 교체, 100번까지 다시) |
| `onDisconnect().remove()`·`cancel()` | 선수·핑·대기열 | 됨. `onDisconnect().set` 은 안 써서 없음 |
| `.info/connected`·`.info/serverTimeOffset` | 재접속, 게임 시계 | 됨 |
| `snapshot.key`·`val()`·`exists()` | 전부 | 됨. `forEach`·`child`·정렬/제한 질의는 안 써서 없음 |
| `{".sv": "timestamp"}` | `PerfRecordSender`(Firebase 로 감) | 흉내에도 됨 |

### db 객체를 거치지 않는 REST 요청(3단계에서 처리)
| 곳 | 내용 | 할 일 |
| --- | --- | --- |
| `RoomSession.roomCodes` | `teambattle/rooms.json?shallow=true` | `LanDatabase.childKeys(경로)` 로 |
| `MatchPause.writeRoom` | 방에 퍼즈 `PATCH`(교사 토큰) | 어댑터 `update` 로. 교사만 되는 검사는 노트북에 넣었다(2단계 `teacherOnly`) |
| `PerfRecordSender.send` | `perfDiag` 저장 | Firebase 그대로 |
| `patch-notes.js` | `portal/patchNotes` 읽기 | Firebase 그대로 |
| 계정 통계(`account-match-kit`) | `users`·`classStats` | Firebase 그대로 |

### 경로 나누기
`new LanSplitDatabase(firebase.database(), lanDatabase, ["teambattle/rooms", "teambattle/parties", "matchQueue/teambattle"])` — 목록은 **게임이 넘긴다**.
목록 아래 경로와 `.info/*` 는 노트북, 나머지는 Firebase 객체를 그대로 돌려준다. 상위 경로(`/`·`teambattle`)는 `update` 만 되고 나눠 보낸다(통째 읽기·쓰기는 오류).

### 구조
| 파일 | 역할 |
| --- | --- |
| `ts/common/lan-tree.ts` | `LanPath`·`LanTree`(JSON 트리, 빈 값 정리, 배열 변환, 키 순서). **노트북 서버도 컴파일된 이 파일을 읽어 쓴다** |
| `ts/common/lan-database.ts` | `LanDatabase`(`firebase.database()` 모양)·`LanRef`·`LanEventHub`·`LanSplitDatabase`. 지시문의 "lan-link 에 둔다"와 달리 책임이 달라 파일을 나눴다 |
| `tools/lan-server/src/data-relay.ts` | `LanDataRelay`·`LanRelaySession`(트리·구독·onDisconnect·transaction) |
| `shared-tree.ts`·`clock.ts` | 공용 트리 불러오기, Firebase 서버 시각 보정(서버 알림을 쓸 때 돌아온 `.sv` 시각으로 20초마다) |

- 쓴 기기는 응답 전에 자기 변경을 본다: 서버가 확정한 트리 위에 아직 확인 안 된 쓰기를 얹어 보여 주고, 서버 확인(ack) 순서대로 확정한다. 동시 쓰기에도 모든 기기가 서버와 같아진다.
- 연결 방법: `database.attach({send})`, 받은 `t:"db"` 메시지는 `database.receive`, 끊기면 `database.detach()`. `LanPeer` 를 그대로 꽂는다. 끊긴 동안의 쓰기는 다시 붙으면 보낸다.
- 서버는 자료를 쓰던 연결이 20초 조용하면 끊는다(클라이언트는 5초마다 시각을 물어 살아 있음을 알림).
- 자료는 Firebase 신호 교환으로 붙은 연결만 쓸 수 있다(직접 확인 연결은 불가). `교실 확인 끄기`·서버 종료 때 비운다.

### 실제 Firebase 와 다른 점
- `transaction` 은 확정 전에 미리 보여 주지 않는다(Firebase 는 임시 값으로 이벤트를 먼저 낸다). 왕복 1~2번 뒤에 이벤트가 난다.
- 다시 연결할 때 응답을 못 받은 `transaction` 은 다시 계산하므로, 아주 드물게 두 번 반영될 수 있다.
- 규칙(`데이터베이스규칙.json`)의 값 검사를 하지 않는다.

### 검사
```powershell
node tools/lan-db-check.js
```
가짜 Firebase(`tools/fbmock.js`)와 같은 시나리오의 이벤트를 비교하고, 동시 쓰기·transaction·끊김·시각·경로 나누기를 본다. 가짜 Firebase 는 새 자식에도 `child_changed` 를 부르고 키를 정렬하지 않아, 그 두 가지는 실제 Firebase 동작을 기준으로 판정한다.
**실제 Firebase 와 나란히 비교한 것은 아니다.** 3단계에서 30번을 붙여 확인한다.

## 0단계 — 교실 확인 도구

### 처음 한 번
1. Firebase 콘솔 → Realtime Database → 규칙에 `데이터베이스규칙.json` 을 게시한다(`lan` 칸 추가분). 게시 전에는 태블릿에 "데이터베이스 규칙에 막힘", 교사 화면에 "권한 거부"가 뜬다.
2. 교실에 들고 갈 노트북에서 저장소를 받고(`git pull`) `npm install` 을 한 번 실행한다(Node 필요).
3. 처음 실행할 때 윈도우 방화벽 창이 뜨면 **개인·공용 네트워크 모두 허용**한다(학교 와이파이는 보통 "공용").
   창이 안 뜨거나 예전에 취소했다면 관리자 PowerShell 에서 아래를 실행하고, 방화벽 인바운드 규칙에 node 의 "차단" 규칙이 있으면 지운다(차단이 허용보다 우선).

```powershell
New-NetFirewallRule -DisplayName "교실서버" -Direction Inbound -Program (Get-Command node).Source -Action Allow -Profile Any
```

### 교실에서
1. 노트북을 그 반 와이파이에 연결하고 `npm run lan` → 크롬에 교사 화면(`http://localhost:8787/`)이 열린다(크롬이 없으면 기본 브라우저).
2. `교사 계정 로그인` → 반 선택 → `교실 확인 켜기` → QR 과 주소(`https://cornsilktea.github.io/tools/lan-check.html?c=<반>`)가 나온다.
3. **태블릿 1대 먼저**: QR 로 열고 학교 계정 로그인 → 저절로 20초 측정 → 교사 화면에 한 줄이 생긴다.
4. **30대**: 모두 연 뒤 `모두 동시에 다시 재기`. 이 값이 판단 기준이다(처음 자동 측정은 서로 시점이 달라 부하가 덜하다).
5. `끄기` → Ctrl+C. 결과는 `lan-results/<날짜-시각>_<반>.csv`·`.json`(학생 이름이 있어 커밋하지 않음, gitignore).

### 측정하는 것
- 핑: 250ms 마다 태블릿 → 노트북 → 태블릿 왕복, 20초.
- 부하: 측정 중 143ms 마다 150바이트를 보내고 서버가 같은 묶음(접속 순서대로 6명)에게 중계 — 30번 전송량 흉내.
- 부하 전송 간격은 교사 화면에서 143(지금)·100·66·50·33ms 중 고르고 `모두 동시에 다시 재기`를 누를 때 적용된다(처음 자동 측정은 143ms). 표 위에 간격별 비교가 나온다. 4단계에서 줄일 값은 아직 정하지 않았으므로 이 측정으로 정한다. 보간 지연(180ms)은 이 도구가 재지 않는다.
- Firebase 왕복: 지금 방식과 비교할 값(태블릿 → 싱가포르 쓰기 왕복 5번의 중간값).
- 유실, 연결에 걸린 시간, 양쪽 후보 주소, 로컬 네트워크 권한 상태, 브라우저.

- 교사 화면 위에는 노트북의 와이파이 이름(윈도우의 네트워크 프로필 이름, 15초마다 다시 읽음), 표에는 기기 IP 와 노트북 대비 대역이 나온다. **태블릿의 와이파이 이름은 웹페이지가 알 수 없다.** 대역은 노트북 서브넷 마스크 기준이고, "다른 대역"이어도 학교 망이 이어 주면 연결된다.
- 2026-11-30 3-1 실측(태블릿 1대씩): 평균 20~23ms, 95% 34~43ms, 최대 38~319ms, 유실 0. Firebase 왕복 94~216ms. 다른 이름의 와이파이에서도 연결됐다. 30대 측정은 아직.

### 실패했을 때 읽는 법
| 태블릿에 뜨는 것 | 뜻 / 할 일 |
| --- | --- |
| 데이터베이스 규칙에 막힘 | 규칙 게시 |
| 교사 노트북의 교실 확인이 꺼져 있음 | 교사 화면에서 켜기, 반이 같은지 확인. 태블릿 시계가 몇 분 틀려도 이렇게 뜬다 |
| 교사 노트북이 응답하지 않음 | 서버 창이 살아 있는지, 노트북 인터넷 확인 |
| 직접 연결 실패 | 화면의 `노트북 직접 열기` 버튼을 누른다 ↓ |

`노트북 직접 열기`(노트북이 직접 주는 `http://<노트북 IP>:8787/...` 페이지) 결과:

| 결과 | 가장 그럴듯한 원인 |
| --- | --- |
| 페이지가 안 열림 | AP 격리(기기끼리 통신 차단), 노트북과 태블릿이 다른 망, 방화벽 TCP 차단 |
| 열리고 측정도 됨 | Pages(https)에서만 막힘 → 크롬의 로컬 네트워크 권한 의심 |
| 열리지만 측정 실패 | UDP 차단(교실 AP 또는 노트북 방화벽, UDP 8788) |

교사 화면 아래 "노트북 페이지를 직접 연 기기"에 IP 와 같은 망 여부가 나온다.

### 크롬 "로컬 네트워크 접근" 권한(2026-11-30 검색)
- Chrome 142 부터 공개 사이트 → 로컬 망 요청에 권한 창이 생겼다(fetch 등). 이후 WebSocket·WebTransport 로 넓어졌다.
- **WebRTC 가 대상이라는 발표·버전은 찾지 못했다.** [크롬 블로그](https://developer.chrome.com/blog/local-network-access)(2025-06 작성)는 WebRTC 는 아직 아니며 "곧" 넣겠다고만 적었다([crbug 421223919](https://issues.chromium.org/issues/421223919), 내용은 로그인 필요라 확인 못함).
- 그래서 태블릿 실측으로 확인한다. 권한 창이 뜨면 문구를 적어 두고, 결과의 "권한" 칸을 본다. 나중에 크롬 업데이트로 창이 생길 수 있다.
- `.local`(mDNS) 후보: 태블릿 크롬은 자기 주소를 `.local` 이름으로 숨긴다. 노트북 IP 는 그대로 알려 주므로 태블릿이 먼저 노트북에 닿으면 연결된다(이 PC 크롬 엔진에서 확인).

### 구조
| 파일 | 역할 |
| --- | --- |
| `ts/common/lan-link.ts` | `LanPeer`(WebRTC 데이터 채널, STUN·TURN 없음), `LanSignal` → `LanFirebaseSignal`(`lan/<반>/signal/<uid>`)·`LanDirectSignal`(노트북에 직접), `LanFailure` |
| `ts/common/lan-check.ts` + `tools/lan-check.html` | 태블릿 확인 페이지 |
| `ts/common/lan-teacher.ts` + `tools/lan-server/teacher.html` | 교사 화면 |
| `tools/lan-server/src/` | `LanHttpServer`·`LanPeerHub`(node-datachannel)·`LanFirebaseRoom`(서버 알림·연결 정보 교환·결과 읽기)·`LanResultBook`·`LanDesktop`(브라우저 열기·잠자기 방지, 윈도우/맥)·`LanNetworkInfo` |

- Firebase: `lan/<반>/server`(켜짐·갱신 시각·노트북 IP, 20초마다), `signal/<uid>`(offer·answer, 연결되면 지움), `report/<uid>`(결과). 켜고 끌 때 `lan/<반>` 을 비운다.
- 서버에는 서비스 계정 키가 없다. 교사 화면에서 로그인한 ID 토큰을 노트북 서버에 넘겨 REST 로 읽고 쓴다(5분마다 갱신, 교사 화면 탭을 닫지 않는다).
- 교사 기능(`/`, `/api/*` 중 direct 아닌 것)은 노트북 자신(localhost)만. 직접 확인 경로(`/api/direct/*`)는 같은 망 누구나(시험 도구라 로그인 없음).
- 1단계에서 로그인 확인(ID 토큰 검사)과 데이터베이스 흉내를 더한다. 지금 확인 도구는 `signal/<uid>` 규칙으로만 본인을 확인한다.

### 컴파일·검사
```powershell
npx tsc -p .
```
```powershell
npm run lan:build
```
```powershell
node tools/lan-server-check.js
```
검사는 가짜 Firebase 와 가상 태블릿 31대(Node)로 접근 제한·신호 교환·결과 저장·묶음 중계·끄기를 본다.

### 아직 확인하지 못한 것
- 실제 Firebase(규칙 게시 전)·교사 로그인·학생 로그인 경로, 실제 태블릿, 교실 AP, 맥에서의 실행.
