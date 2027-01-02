# 교실 중계 서버 노트

제작 지시: [lan-relay-prompt.md](lan-relay-prompt.md). 지금은 **4단계(전송 간격·보간 지연 줄이기)** 까지 만들었다(2026-11-30). 30번과 반 목록·대회서버 화면이 교실 서버에 연결된다. 태블릿 6대 경기 확인이 남았다.

## 4단계 — 소수 대회용 서버 (2026-11-30 선생님 결정)

방향: 반 전체(20명 이상)가 아니라 **대회에 쓰는 소수 접속 서버**로 쓴다. **태블릿 6대로 경기가 적절히 되면 목표 달성**으로 본다.

| 값 | 평소(Firebase) | 교실 서버 |
| --- | --- | --- |
| 위치 전송 간격 | 143ms | 50ms |
| 원격 보간 지연(최소) | 180ms(최대 320) | 75ms(최대 320, 신호가 늦으면 저절로 늘어남) |
| 보간 여유(도착 간격 90% 값에 더함) | 40ms | 25ms |

- **2026-11-30 50ms 시험**: 처음 값은 66ms·100ms·40ms(렉 진단 `lag26-lan`, 아래 6대 결과). 선생님 요청으로 50·75·25 로 바꿨고 렉 진단은 `lag26-lan50`. 순간이동이 늘거나 끊김이 느껴지면 `NetPace.CLASSROOM` 을 `(66, 100, 40, "-lan")` 로 되돌린다.

- 두 값은 30번의 `NetPace`(`FIREBASE`·`CLASSROOM`) 한 곳에 있고 `LanClassroom.shared().usingClassroom()` 으로 고른다.
- 대회서버: 교사 화면 반 목록 맨 위 `대회서버`(켜자마자 선택돼 있고, `교실 서버 켜기`를 눌러야 켜진다) → QR 은 `contest.html?c=contest`, 알림은 `portal/classes/contest/_lan`. `?c=` 없이 연 대회서버 화면은 알림이 살아 있으면 `?c=contest` 로 옮겨 간다(로그인해야 연결되므로).
- 교사 화면 `교실 확인` 을 펼치면 확인 페이지 QR 이 나온다. 부하 간격 기본값은 50ms(교실 서버 경기와 같음).

### 태블릿 6대 확인 순서
1. 서버를 켜고(대회서버 또는 반) 6대를 확인 페이지 QR 로 연결 → `50ms` 로 `모두 동시에 다시 재기`. 95% 100ms 이하면 통과.
2. 6대를 QR 로 들어오게 해 30번 3대3을 2판 이상. 화면의 `PING` 과 끊김·순간이동 체감, 제어판 렉 진단 `lag26-lan50` 줄을 본다.

### 태블릿 6대 실제 경기 결과 (2026-11-30, 대회서버, 3대3 5판 + 관전 1대)
| 렉 진단(SM-T733) | 교실 서버 `contest · lag26-lan` 32건 | 같은 날 Firebase `2-3 · lag26` 57건 |
| --- | --- | --- |
| 위치 도착 간격 중앙 / 95% / 최대 | 67 / 89 / 337ms | 146 / 199 / 1171ms |
| 순간이동/분 | 0.1 | 1.2 |
| RTT 중앙 / 최대 | 29 / 1393ms | 202 / 2417ms |
| 평균 FPS / 하위 5% | 59.7 / 52.9 | 59.6 / 52.7 |

태블릿↔노트북 핑(5초 기록)은 경기 중 중앙 약 15ms, 40ms 초과는 약 2%(6대가 같은 순간 57~65ms 한 번). 비교 대상은 반·시간·인원이 달라 같은 조건 비교는 아니다. **6대 목표는 수치로는 달성.** 30명 접속(대기 화면 꺼짐) 상태와 대회 장소 와이파이는 아직 안 쟀다.

## 3단계 — 30번 연결

### 수업 때 순서
1. 노트북을 반 와이파이에 연결 → 저장소 폴더에서 `node tools/lan-server/dist/main.js` → 교사 로그인 → 반 → `교실 서버 켜기`.
2. 학생은 평소처럼 반 링크(QR)로 들어온다. 이미 열어 둔 화면은 10초 안에 저절로 새로 열린다(방 안에 있으면 나온 뒤).
3. 학생 화면 위에 `FPS nn, PING nn` 이 보이면 연결된 것. 교사 화면 목록에 이름·핑·있는 곳이 나온다.
4. 끝나면 `교실 서버 끄기` → 모두 Firebase 방식으로 돌아간다 → PowerShell `Ctrl+C`.
   - 윈도우 PowerShell 에서 `npm.cmd run lan` 으로 켜면 `Ctrl+C` 뒤에 `Terminate batch job (Y/N)?` 가 떠서 `y` 를 눌러야 한다(npm.cmd 가 배치 파일이라서). 위처럼 `node` 로 직접 켜면 묻지 않는다(2026-12-03). `npm run lan` 은 같은 명령이라 그대로 써도 된다.
   - 노트북에 Windows "스마트 앱 컨트롤"이 켜져 있으면 `node-datachannel` 이 `Application Control policy has blocked this file` 로 막힌다. 끄면(다시 켤 수 없음) 해결된다(2026-12-03).

### 한 번에 켜기 (2026-12-03)
- 바탕화면 `서버 1-1.bat` … `서버 3-5.bat`, `서버 대회.bat` (16개, 저장소 밖). 각 파일은 PowerShell 창을 열어 `LAN_CLASS=<반>` 을 지정하고 `git pull` → 서버 실행까지 한다.
- 서버는 `LAN_CLASS` 가 있으면 크롬에 교사 화면 `http://localhost:8787/?c=<반>&auto=1` 과 제어판(`admin.html`)을 함께 연다.
- 교사 화면(`LanAutoStartRequest`)은 주소의 반을 고르고, **교사 계정으로 로그인된 상태이고 서버가 아직 꺼져 있으면** `교실 서버 켜기`를 한 번 자동으로 누른다. 로그인이 안 되어 있으면 로그인 후 자동으로 켜진다. 이미 켜져 있으면 건드리지 않는다.
- 로그인된 상태에서 실제로 자동 켜기가 되는지는 수업 전 한 번 확인한다(반 자동 선택까지만 시험함).

### 언제 교실 서버를 쓰나
- 반 링크(`?c=1-1` …)나 대회서버(`?c=contest`)이고 `portal/classes/<반>/_lan = {at}` 이 150초 안에 갱신됐을 때만. 배포용·집은 그대로.
- 30번은 `access-guard.js` 의 `data-lan` 표시로 **잠금 확인 요청 하나에서** 알림까지 읽는다(요청 수 같음, 응답은 반 전체 값이라 조금 크다). 목록 화면은 원래 반 값을 통째로 읽던 요청에서 꺼낸다.
- 알림은 있는데 연결 실패: "교실 서버에 연결 못함 · 다시 시도"(Firebase 로 넘기지 않음).
- 교사가 끄면: 방 안이면 "연결이 끊겼어요" 뒤 시작 화면, 그 뒤 새로 열려 Firebase.
- 연결만 끊기면(화면 꺼짐 등) 보이는 동안 15초까지 다시 붙는다. 붙으면 게임의 기존 재접속 처리가 이어진다.
- **노트북 서버가 경기 중 꺼졌다 다시 켜져도 방은 복구하지 않는다**(메모리만). 복구가 필요하면 서버가 방 자료를 파일에 저장하는 방법이 있는데, 선생님 결정이 필요하다.

### 코드
| 파일 | 역할 |
| --- | --- |
| `ts/common/lan-classroom.ts` | `LanClassroom`(알림 판단·연결·재연결·`LanOverlay` 안내·경로 나누기 데이터베이스 만들기). 게임은 `open(remote, {routes, place, busy, lost}, ready)` 하나만 부른다 |
| `ts/common/fps-meter.ts` | `PortalFpsMeter`. 예전 `access-guard.js` 안의 FPS 표시를 옮김. `&fps`·`?c=test` 모습은 그대로, 교실 서버 연결 때만 "FPS, PING" |
| 30번 | `ClassroomRoute`(연결 시작), 방 목록 `childKeys`, 퍼즈는 `room.ref.update`, 렉 진단 `v` 에 `-lan` |

- 대기 중 와이파이 절전 대책: **방(팀 대기실) 안에 있고 150ms 동안 보낸 것이 없을 때만** 작은 신호를 주고받는다(`LanClassroomLink.keepAwake`, 2026-11-30). 시작 화면·목록에서 기다리는 기기는 2초 핑 확인 정도만 쓰므로, 교사 화면에 대기 기기의 핑이 높게(느림) 보일 수 있다. 대회 때 대기 학생은 화면을 꺼 두고 차례에 켠다. 켠 직후 12초는 알림 시각이 낡아도 새로 고치지 않고 다시 연결한다.
- **화면이 꺼진 뒤 다시 붙기**(2026-11-30 실제 태블릿에서 발견): 서버는 20초 조용하면 연결을 정리하는데 태블릿은 그 사실을 모를 수 있다. `LanLinkWatch` 가 화면을 켜면 바로 신호를 보내 2.5초 안에 답이 없으면(평소에는 6초 조용하면) 끊고 다시 연결한다.
- 한 학생이 목록·게임 탭을 함께 열 수 있어 연결 신청 칸은 `signal/<uid>/<기기 연결>` 이고, 교사 목록은 보이는 연결 하나로 합친다.

### 2026-11-30 첫 수업 시험에서 나온 문제
- 20대 동시 부하: 평균 250ms·95% 약 700ms. 같은 반 Firebase 실제 경기(렉 진단) 핑 중앙값 202ms·위치 간격 95% 199ms 보다 나쁘다. **지금 상태로 수업에 쓰지 않는다.** 다음 후보: 노트북→태블릿 모아 보내기(쓰기 확인 응답 얹기), 절전 신호는 조용할 때만, 노트북 유선 연결. 통과 기준 95% 100ms 이하.
- 교사 화면 `HTTP 401` 뒤 끊긴 학생이 다시 붙지 못함. 인증을 강제로 새로 받게 하고, 실시간 읽기가 실패하면 2초마다 직접 읽게 고쳤다. **401 의 실제 원인은 확정하지 못했다.**

### 교사 로그인 갱신 (2026-11-30)
- 교사 화면이 켤 때 로그인 토큰과 **갱신 정보(refresh token)** 를 노트북 서버에 넘긴다(노트북 자신 + 같은 출처 요청만 받음). 서버(`teacher-credential.ts` 의 `LanTeacherCredential`)가 만료 5분 전이나 401 일 때 구글(securetoken)에서 직접 새로 받는다. 교사 화면 탭을 닫아도 된다.
- 갱신 정보는 **메모리에만** 둔다. 파일·화면 상태·로그에 남기지 않고, `끄기`·종료 때 버린다.
- 갱신이 실패하면 교사 화면에 "교사 로그인 자동 갱신 실패(…)" 가 뜬다. 그때는 탭을 열어 두면 예전처럼 4분마다 탭이 새 토큰을 넘긴다.
- 가짜 서버 검사는 통과. **실제 구글 계정으로 1시간 넘게 켜 두는 확인은 아직.**

- 교사 목록의 "지금 있는 곳"(2026-11-30): `목록`(반 목록·대회서버 화면) · `로비`(30번 시작 화면) · `대기방(코드 N)`(방 대기실·밴픽·팀 대기실) · `게임중(코드 N)`(카운트다운~결과창). 30번 `ClassroomRoute.followPlace` 가 1초마다 확인한다. `기기 IP` 칸은 서버가 보는 태블릿 주소다. 와이파이 이름은 브라우저가 알려 주지 않아 표시할 수 없다.

### 통신 기록이 남는 곳
| 기록 | 위치 |
| --- | --- |
| 방·경기 자료 | 노트북 메모리뿐. 서버를 끄면 사라짐 |
| 접속 학생 핑 | 노트북 `lan-results/<날짜>_<반>_ping.csv`, 5초마다(시각·이름·핑·신호·있는 곳·원값·무응답초). 핑은 최근 5개 중간값, 원값은 방금 잰 값. 화면이 꺼진(gray) 학생은 핑·원값을 비운다. 화면이 꺼진 동안과 켜기 전에 보낸 핑의 늦은 응답은 표본에 넣지 않는다(2026-12-03) |
| 서버(노트북) 부하 | 노트북 `lan-results/<날짜>_<반>_server.csv`, 같은 시각(시각·서버 지연 99%·최대·CPU%·접속수). 서버 지연은 노트북 프로그램이 늦게 반응한 시간이라, 학생 핑이 같이 오르면 노트북 쪽 원인, 서버 지연이 거의 0이면 와이파이 쪽 원인으로 본다 |
| 서버 실제 처리 시간 | `_server.csv` 끝에 `처리99ms`·`처리최대ms`(`LanPeerHub` 가 메시지 하나를 처리한 시간, `LanServerLoad.timed`)와 `GC최대ms`(가비지 수거 정지)를 5초마다 남긴다(2026-12-04). 이 노트북에서 8초간 놀고 있는 Node 의 5ms 타이머가 중앙 16.6ms 간격으로만 울려서, `서버지연99ms` 의 10~16ms 는 윈도우 타이머 한계(약 15.6ms)로 보인다. 실제 처리 시간 열이 그 한계 없이 서버가 일으킨 지연을 보여 준다. 이전 기록과 열 위치가 같아(접속수 다음에 추가) 보고서는 예전 파일도 읽는다 |
| 서버 우선순위 | 서버가 켜질 때 `LanProcessPriority`(`tools/lan-server/src/process-priority.ts`)가 자기 프로세스를 "높음"으로 올린다(관리자 권한 불필요, 2026-12-04). 서버 지연이 12~16ms 로 일정한 것을 줄이려는 시험이라 효과는 `_server.csv` 의 서버지연99ms 로 비교한다 |
| 노트북 와이파이 설정 | 서버를 켤 때 한 번 `LanWifiStartupCheck`(`tools/lan-server/src/wifi-tuning.ts`)가 와이파이 어댑터의 절전 값(MIMO Power Save Mode=No SMPS·Packet Coalescing=Disabled·Roaming Aggressiveness=1. Lowest·Preferred Band=5GHz·Human Presence Detection=Disabled)과 전원 모드(최고 성능)를 읽어 권장값과 다르면 경고 줄만 띄운다(고치지는 않음, 윈도우만, 1~2초, 값은 `LanWifiTuning.SETTINGS` 한 곳). 고치려면 바탕화면 `와이파이 설정.bat`(저장소 밖)을 누른다: 관리자 권한 창에서 `tools/lan-server/dist/wifi-fix.js` 가 적용하고 다시 확인한다(2026-12-04, 인텔 AX211 기준, 이 키워드가 없는 어댑터는 건너뜀) |
| 보고서 | `node tools/lan-ping-report.js <ping.csv>` 가 같은 이름의 `_server.csv` 를 함께 읽는다. `--raw` 는 중간값 대신 원값으로 계산, `--students-only` 는 이름이 학번(숫자)으로 시작하지 않는 계정(교사)을 뺀다. 바탕화면 `핑 검사.bat`(저장소 밖, `서버 대회.bat` 옆)을 누르면 `git pull` 후 학생 기록이 20줄 이상인 가장 최근 `_ping.csv` 를 골라 보고서를 내고 클립보드에 복사한다(채팅에 Ctrl+V). 검사는 `node tools/lan-ping-unit.js`(먼저 `npm run lan:build`) |
| 경기별 렉 진단 | 지금처럼 Firebase `perfDiag/teambattle/<날짜>`, 제어판 렉 진단. 교실 서버 판은 `v` 가 `lag26-lan` (핑 `rtt50`, 위치 도착 간격 `st50`·`st95`) |
| 확인 페이지 측정 | 노트북 `lan-results/<시각>_<반>.csv` |
| 통계·최근 매치·순위 | 지금처럼 Firebase |

### 여러 창 검사
```powershell
node tools/lan-play-lab.js
node tools/lan-play-lab.js contest
```
가짜 Firebase 와 노트북 서버를 띄운다. `http://localhost:8790/30.team-battle-arena.html?c=1-1&u=1` 과 `&u=2` 를 두 창에 연다(`localStorage` 의 `portal_profile_v1` 에 닉네임 필요). 실제 Firebase 에는 아무것도 보내지 않는다.

### 많은 학생 부하 재현 (2026-12-18)
```powershell
node tools/lan-load-lab.js 10,20,30,40,50 8 20
```
진짜 서버를 띄우고 가짜 학생을 태블릿과 같은 방식(WebRTC 데이터 채널·로그인 토큰·방 구독·50ms 상태 쓰기·0.7초마다 사건 쓰기·1초 위치 알림·핑 응답)으로 단계마다 늘려 붙인다. 인자는 학생 수 단계, 방 인원, 단계별 측정 초. 단계마다 `_server.csv` 의 CPU·처리 시간을 표로 내고, 마지막 단계는 서버 CPU 기록(`.claude/lan-load/server-<명>.cpuprofile`, 크롬 개발자 도구 Performance 에서도 열림)의 무거운 함수 순위를 찍는다.

수업 기록(12-18 11시 56분, 41명 접속 때 CPU 96~106%·서버 지연 99% 72~118ms)을 이 노트북(Core Ultra 5 225U)에서 재현했다. 방 인원 8명:

| 학생 | CPU 평균 | CPU 최대 | 처리 99% |
| ---: | ---: | ---: | ---: |
| 10 | 26% | 31% | 1.66ms |
| 20 | 52% | 58% | 1.70ms |
| 30 | 68% | 83% | 1.76ms |
| 40 | 90% | 93% | 1.97ms |
| 50 | 91% | 94% | 1.85ms |

- CPU% 는 `process.cpuUsage()` 라 WebRTC 라이브러리의 다른 스레드(암호화·전송)까지 합친 값이다. 학생 수에 거의 비례해 늘고 40명에서 한 코어 분량에 닿는다.
- 50명일 때 JS 스레드는 41% 만 바쁘고, 그 바쁜 시간의 약 70%(전체의 29.5%)가 `LanClientPeer.send` → `DataChannel.sendMessage`(node-datachannel 네이티브, 메시지 한 통마다 SCTP·DTLS 암호화·UDP 전송을 부르는 스레드에서 바로 함) 안이다. 프로필에는 이름이 `(익명)`·`hasMedia` 처럼 잘못 붙어 나온다.
- 그다음이 자료 나무 경로 복사 `LanTree.replaced` 5%(쓰기마다 두 번: `LanStudentGuard.mayWrite` 의 복사본 + 실제 반영), 구독 비교 `covers` 2%, `forward` 0.5%. 구독 비교·JSON 만들기는 작다.
- 보내는 통 수 ≈ 학생 × 초당 쓰기(약 21) × (방 인원 − 1 + 쓰기 확인 1). 50명·8인 방이면 초당 약 8,500통. 그래서 개선은 "보내는 통 수 줄이기"(받는 사람마다 짧은 시간의 쓰기를 한 통으로 묶고 쓰기 확인도 얹기)가 가장 크고, 구독 색인·JSON 한 번 만들기는 효과가 작다.

### 다른 게임에 붙일 때
`games/<게임>/lan-routes.json`(노트북 경로·교사 전용) → 게임 HTML 에 lan 스크립트 다섯 개와 `data-lan` → db 를 만든 곳에서 `LanClassroom.shared().open(...)`. 그 게임의 REST 요청 중 방 자료를 읽고 쓰는 것은 어댑터로 바꾼다. `snapshot`·`ref` 에서 흉내에 없는 멤버를 쓰는지 먼저 확인한다(30번의 `snapshot.ref.parent` 를 1단계 조사에서 놓쳤었다).
24·25·31·38번 사례(2026-12-03, 지시문 `lan-relay-games-prompt.md`): 게임마다 `games/<게임>/lan-routes.json` 과 `<번호>.<게임>-lan.ts`(`…ClassroomRoute` 연결·위치 알림, `…NetPace` 전송 간격 한 곳). 교실 서버일 때 위치 전송 50ms, 보간은 24번 75ms(여유 25ms)·25번 100ms·31번 75ms(봇 50ms), 38번은 방장 스냅샷까지 50ms(보간 그대로). 24·25번은 `connectDb()` 안에서, 31번은 DB 대입을 연결 뒤(`dbReady`)로 미루고, 38번은 공용 `RkBackend.useDatabase`/`roomKeys` 로 끼운다(room-kit 쓰는 게임은 `?v=` 올림). 콜백 형태 `transaction(fn, callback)` 은 어댑터가 받지 않으므로 `.then` 형태로 쓴다(31번 미션). 검사용 `tools/lan-play-lab.js <반> <게임.html>`. 새로 고침 재접속·방장 승계·서버 중단("연결이 끊겼어요")은 24·25·31·38번 모두 두 창으로 확인함(2026-12-03). 결과·통계 저장은 25번(결과 화면 뒤 `users/<uid>/pending/fpsbattle` 에 두 사람 몫이 Firebase 로 나감)·31번(`users/<uid>/recent/zombieoutbreak` 최근 매치)에서 확인함 — 통계는 방 db 가 아니라 `AccountDatabase`(Firebase)로 가고 보고서는 화면 안 자료로 만들어서 교실 서버와 무관하다. 랩은 `PATCH` 본문도 `/lab/remote` 에 남긴다. 아직 못 한 것: 태블릿 실측, 38번 결과 저장(숨은 창에서는 판이 거의 안 흘러 끝까지 못 돌림), 24번 결과 저장, 31번 미션 횟수, 랜덤 매칭 방.
32번 사례(2026-12-03): 경로 설정 `games/32.minigames/lan-routes.json`, 앱 시작 전에 `LanClassroom.open` 으로 db 를 정한다. 숫자 키 자료(`results/1`)는 어댑터가 `null` 칸 배열로 주므로 읽는 쪽이 `null` 을 건너뛴다. 자세한 내용은 `docs/32.minigames/32.minigames-notes.md`.
43번 사례(2026-12-08): 순서 로그(lockstep)라 전송 간격 상수가 없다. `ChessClassroomRoute` 가 38번처럼 `RkBackend.useDatabase`/`roomKeys` 로 끼우고, 방 만들기·입장 전에 연결을 기다린다. 등록 전(잠금 줄에 `data-game` 없음)에는 반 링크에서 `PORTAL_LAN` 을 기다리다 멈추지 않도록 연결을 건너뛴다 — 5단계 등록 때 저절로 켜짐. 4창 시험(구매·새로고침 복귀·방장 승계·서버 중단)과 Firebase 쓰기 0건 확인. 자세한 내용은 `docs/43.arena-chess/43.arena-chess-notes.md` 2-13.
46번 사례(2026-12-18, 좀비 30명): 31번과 같은 방식(`HordeClassroomRoute`, `games/46.zombie-horde/lan-routes.json` = `zombiehorde/rooms`·`parties`·`matchQueue/zombiehorde`, 전송 간격 31번과 같음). `node tools/lan-play-lab.js 1-1 46.zombie-horde.html` 두 창 시험(방 자료 Firebase 쓰기 0건·코드 입장·사람 2+AI 8 판 시작·두 창 명단 일치·서버 끄면 "연결이 끊겼어요")을 했다. 30명 실측은 아직.
47번 사례(2026-12-29, AI인 척하기): 사건 순서 기록(`log`)은 43번처럼, 사람 위치만 따로 50ms 로 보낸다(보간 100ms — 끊김이 사람 티가 되지 않게 75ms 보다 길게). `FaClassroomRoute` 가 `games/47.fake-ai/lan-routes.json`(`fakeai/rooms`·`parties`·`matchQueue/fakeai`)으로 끼운다. 두 창 시험(`tools/lan-play-lab.js` + `.claude/fakeai-lan-two.html`)에서 방 자료 Firebase 쓰기 0건·한 판 끝까지 점수 일치·방장 새로고침 때 교체와 원래 자리 복귀·서버 끄면 두 창 모두 첫 화면으로 돌아감을 확인했다(콘솔 오류 없음). 태블릿 실측은 아직. HUD 가 넓어 공용 `FPS, PING` 표시는 경기 중 게이지 아래로 옮긴다(`47.fake-ai.html` 의 `[data-fps-meter]`).
48번 사례(2027-01-02, 사물 숨바꼭질): 47번과 같은 구조·같은 간격(50ms, 보간 100ms). `PhClassroomRoute` 가 `games/48.prop-hide/lan-routes.json`(`prophide/rooms`·`parties`·`matchQueue/prophide`)으로 끼운다. 두 창 시험(`.claude/prophide-lan-two.html`)에서 방 자료 Firebase 쓰기 0건, 방장 새로고침 때 교체와 원래 자리 복귀, 경기 중 서버를 끄면 약 21초 뒤 두 창 모두 "연결이 끊겼어요"와 시작 화면, 서버를 다시 켜고 `다시 시도`를 누르면 다시 방을 만들고 들어가는 것을 확인했다(콘솔 오류 없음). 태블릿 실측은 아직.
44번 사례(2026-12-14, 낱말 영토전): 43번과 같은 순서 로그 방식이라 전송 간격 상수가 없다. `WordTerritoryClassroomRoute` 가 `games/44.typing/lan-routes.json`(`typingterritory/rooms`·`parties`·`matchQueue/typingterritory`)으로 끼운다. 가짜 Firebase 4창 시험(한 판 끝까지 점수 일치·방장 승계·새로고침 복귀)과 `node tools/lan-play-lab.js 1-1 44.typing.html` 두 창 시험(방이 Firebase 에 안 생김·한 판 진행·새로고침 복귀·서버 끄면 첫 화면으로, 콘솔 오류 없음)을 했다. 태블릿 실측은 아직. 자세한 내용은 `docs/44.typing/44.typing-notes.md` 2절.

## 2단계 — 교사 화면과 로그인 확인

- 교사 화면(`node tools/lan-server/dist/main.js`) 첫 화면은 학생별 현황판(아래 "학생별 현황판"). 예전 핑·부하 측정은 아래 `교실 확인` 접기 안.
- 핑: 2초마다 노트북↔태블릿, 최근 5개 중간값. 초록 40 이하·주황 41~100·빨강 100 초과 또는 3초 무응답·회색 화면 꺼짐/다른 앱·끊김은 1분 남김. 기준은 `roster.ts` 의 `LanSignalLevel`.
- 로그인: 연결 뒤 태블릿이 ID 토큰을 보내고 `LanTokenVerifier` 가 서명·만료·프로젝트·도메인·email_verified·신호 교환 계정과 같은지를 확인한다(교사 uid 는 도메인 예외). 통과해야 목록에 오르고 자료를 쓸 수 있다.
- 경로 제한: `games/<게임>/lan-routes.json` 의 `localRoots` 아래만 읽고 쓴다(서버는 켤 때 모두 읽음). `teacherOnly` 자리는 학생이 값을 넣거나 바꿀 수 없다(지우기는 됨). 30번 퍼즈 3칸이 여기 있다.
- 클라이언트는 `ts/common/lan-session.ts` 의 `LanClassroomLink`(연결·로그인·핑 응답·위치 알림, `use(database)`). 끊긴 뒤 자동 재연결은 3단계에서 넣는다.
- 확인 도구 태블릿 화면에 `로그인 확인` 줄이 생겼고, 교사 목록에 "확인 페이지"로 나온다. **실제 학교 계정 확인은 이 화면으로 노트북에서 본다.**

```powershell
node tools/lan-auth-check.js
```

### 학생별 현황판 (2026-12-23 선생님 요청)
- 표: 학번·이름 / 지금 상태 / 게임 / 신호. 표기는 `게임중(1:12, 23981)`(시간, 방 코드)·`밴픽중(0:15, 40716)`·`매칭 중(0:04, 38217)`(팀 코드)·`매칭 준비(코드)`·`방 대기실(코드)`·`곧 시작(코드)`·`결과 화면(코드)`·`로비(3:40)`·`게임 목록`·`끊김(0:12)`. **처음에는 항상 학번순**이고 `방별`·`자세히`(기기 IP·접속 시각)로 바꾼다. 위 인원 칸을 누르면 그 상태만 보인다. 번호 없는 계정은 맨 뒤.
- 확인 필요 = 끊김 + 빨강(100ms 초과 또는 응답 없음). `곧 시작`은 게임중, `매칭 준비`는 매칭, `게임 목록`·확인 페이지는 로비 칸에 센다.
- 상태는 **노트북 서버가 이미 가진 방 자료로** 1초마다 계산한다(`student-activity.ts` 의 `LanActivityReader`). 태블릿이 더 보내는 것은 위치 알림(`where`)에 붙는 연 파일 이름(`page`, 로비 학생의 게임 이름용) 한 칸뿐이고 횟수는 그대로다.
  - 그 학생이 구독 중인 `<게임>/rooms/<코드>` 가 먼저, 없으면 `<게임>/parties/<코드>`, 둘 다 없으면 태블릿이 알린 위치.
  - 게임중 시간은 방의 `startAt`(38번 `match.startAt`, 32번 `round.startAt`)에서, 30·45번은 퍼즈 시간을 뺀다. 매칭 시간은 `search.since`. 나머지는 서버가 상태가 바뀐 때부터 잰다.
- **새 게임은 `lan-routes.json` 에 `"title"`(제어판 제목)을 적고** 방 `status` 를 lobby·draft·countdown·playing(play)·ended(roundEnd·final) 중에서 쓰면 저절로 나온다. 다른 이름을 쓰면 `LanActivityReader.ROOM_PHASES` 에 한 줄 더한다(모르는 이름은 방 대기실로 보인다).
- 한계: 43·44번은 시작 시각이 방에 없어 서버가 본 때부터 재고, 끝난 뒤에도 방 상태가 바뀔 때까지 게임중으로 보인다. **24번 타임어택은 로비로 보인다**(2026-12-23 선생님 결정으로 보류).
- 화면 코드: `ts/common/lan-teacher-board.ts`(`LanStudentCard` 한 학생, `LanTeacherBoard` 표·방별 카드). 검사: `node tools/lan-activity-unit.js`.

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
| `snapshot.key`·`val()`·`exists()`·`ref`(`parent`·`remove`) | 전부, `ref` 는 30번 `DamageResolver` | 됨(`ref` 는 3단계에서 추가). `forEach`·`child`·정렬/제한 질의는 안 써서 없음 |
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
1. 노트북을 그 반 와이파이에 연결하고 `node tools/lan-server/dist/main.js` → 크롬에 교사 화면(`http://localhost:8787/`)이 열린다(크롬이 없으면 기본 브라우저).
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
