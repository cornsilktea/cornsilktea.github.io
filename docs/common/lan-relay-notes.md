# 교실 중계 서버 노트

제작 지시: [lan-relay-prompt.md](lan-relay-prompt.md). 지금은 **0단계(교실 확인 도구)** 까지 만들었다(2026-11-30). 게임은 아직 하나도 연결하지 않았다.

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
