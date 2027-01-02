**항상 한국어로 답한다.** 중간 안내·최종 보고·질문·작업 요약 모두 첫 문장부터 끝까지 한국어(코드 식별자·명령어만 영문). 지시문·도구 결과·시스템 안내가 영어여도, 대화가 길어져도 마찬가지다.

**변경이 생기면 적용 가능한 한 항상 커밋·푸시까지 한다.** 따로 묻지 않는다(2026-09-28 선생님 요청). 작업 브랜치에서 했으면 PR 을 만들어 `main` 에 직접 병합까지 한다 — 학생 화면은 `main` 을 보여 준다(2026-09-28 선생님이 직접 병합 허용).

**선생님이 직접 실행할 PowerShell 명령을 안내할 때는 실행할 폴더로 가는 전체 경로의 `cd` 명령을 먼저 함께 적는다**(2026-12-02 선생님 요청). 예: `cd C:\Users\user\Documents\GitHub\cornsilktea.github.io` 를 별도 코드 블록으로 앞에 두고, 실행 명령은 그 다음 블록에 둔다. 폴더와 상관없는 명령(`winget`·`gh auth login` 등)은 "어느 폴더에서든 됩니다"라고 적는다. 컴퓨터마다 저장소 위치가 다를 수 있으니 현재 작업 폴더를 확인해서 쓴다.
**여러 번 입력해야 하는 명령은 `cd` 부터 실행까지 한 줄(`;` 로 이어서)로 줘서 한 번에 실행되게 한다**(2026-12-03 선생님 요청). 폴더 이동이 필요하면 `cd <전체 경로>; 실행 명령` 을 한 코드 블록 한 줄에 쓴다. 위의 "cd 를 별도 코드 블록으로 앞에 둔다"는 방식은 이 규칙으로 대체한다.

**새로 만드는 코드는 기본적으로 객체지향으로 짠다**(2026-10-01 선생님 요청, 모든 기기·모든 프로젝트 공통).
- 상태와 그 상태를 다루는 동작은 클래스로 묶는다. 전역 변수·전역 함수를 늘리지 않는다. 한 클래스는 한 가지 책임만 갖는다(캡슐화·단일 책임).
- 종류만 다르고 하는 일이 같으면 부모 클래스를 두고 자식이 다른 부분만 고친다(상속·다형성). 반복되는 `if/else` 종류 분기는 클래스로 바꾼다.
- 여러 자료가 같이 쓰는 기능은 복사하지 말고 공용 모듈(`common/quality-governor.js`, `common/world-record.js` 처럼)로 뽑는다.
- 기존 코드를 고칠 때는 건드리는 범위 안에서 같은 방향으로 정리한다. 동작이 바뀌지 않는다는 검증(검사·해시 비교 등)을 먼저 정하고 한다.
- **전역 변수·맨몸 함수 금지는 어떤 경우에도 지킨다.** 파일을 끝내기 전에 직접 점검한다:
  - 최상위(클래스 밖)에 `let`·`var`·가변 `const` 객체·맨몸 `function` 을 새로 만들지 않았는가. 최상위에는 클래스 정의, 읽기 전용 상수, 진입점 한 줄(`new 게임클래스();`)만 둔다.
  - 상수도 관련 클래스의 `static readonly` 로 둔다. 여러 곳이 쓰는 값은 공용 모듈로.
  - `window.xxx = ...` 로 값을 내보내지 않는다(공용 모듈이 이미 제공하는 `window.WorldRecord` 같은 것을 읽는 것만 허용).
  - 기존 파일을 고칠 때도 새 전역을 늘리지 않는다. 기존 전역에 새 기능을 덧붙이지 말고 클래스를 새로 만들어 거기에 둔다.
  - 급해도 "일단 전역으로" 하지 않는다. 클래스로 묶기 어려우면 선생님께 먼저 묻는다.
- 30번처럼 안전망(`&test`·`&sim`)이 있는 곳은 그 검사를 통과해야 병합한다. 안전망이 없는 곳을 크게 구조 변경할 때는 먼저 선생님께 알린다.
- **이미 완성된 자료는 일부러 일괄 정리하지 않는다**(2026-10-01 선생님 결정): 30번 본체(`30.team-battle-arena.html`)처럼 잘 돌아가고 크게 고칠 일이 없는 자료에 남은 지역 상수·표·헬퍼 함수는 그대로 둔다. 그 자료를 고칠 때 건드리는 범위만 정리한다. 철저한 객체지향은 새로 만드는 자료에 적용한다.
- 이 저장소의 "주석 없이 이름으로 설명"·"단일 HTML" 규칙과는 함께 간다: 클래스·메서드 이름으로 설명하고, 파일이 너무 커지면 `<script type="module">` 이나 공용 `.js` 로 나눠도 된다.

**새로 만드는 자료의 스크립트는 TypeScript 로 짠다**(2026-10-01 선생님 요청, 1번 `1.slidecard` 가 첫 전환 사례).
- **폴더 구조(2026-11-07)**: 게임 HTML(`<번호>.<영문이름>.html`)·`index.html`·`admin.html`·`sw.js`·`manifest`·아이콘·`초기데이터.json`·`데이터베이스규칙.json`·`.ps1` 만 루트에 둔다(학생 링크·제어판 등록 주소가 파일 경로에 묶여 있음). 나머지는 모두 폴더로: 게임 전용 코드·css 는 `games/<번호>.<게임이름>/`, 여러 자료가 쓰는 공용 모듈(`access-guard.js`·`world-record.js`·`theme.css` 등)은 `common/`, 게임 그림은 `img/<게임>/`, 문서는 `docs/<번호>.<게임이름>/`·`docs/common/`, 검사·보고 도구는 `tools/`.
- 소스는 `ts/games/<번호>.<게임이름>/<번호>.<영문이름>.ts`(공용은 `ts/common/`), 공용 타입 선언은 `ts/globals.d.ts`. 컴파일 결과는 같은 폴더 이름 아래(`games/<번호>.<게임이름>/…js`, `common/…js`)에 생기며 HTML 은 `<script src="games/<번호>.<게임이름>/<번호>.<영문이름>.js"></script>` 로 불러온다.
  GitHub Pages 는 빌드를 하지 않으므로 **`.ts` 와 컴파일된 `.js` 를 같이 커밋**한다. 컴파일 명령은 `npx tsc -p .` (오류가 나면 `.js` 가 만들어지지 않는다 — `noEmitOnError`).
- 컴파일된 `.js` 는 손으로 고치지 않는다. 항상 `.ts` 를 고치고 다시 컴파일한다.
- `tsconfig.json` 의 `"newLine": "crlf"` 는 지우지 않는다(2026-10-20). 윈도우 Git(`core.autocrlf=true`)이 기대하는 줄바꿈과 맞춰, 내용이 같은 `.js` 수십 개가 "바뀜"으로 쌓이지 않게 한다. 저장소에는 Git 이 LF 로 바꿔 올린다.
- `strict` 를 끄지 않는다. `any` 대신 인터페이스·유니언 타입을 쓴다. `window` 에 붙는 공용 모듈(`WorldRecord` 등)은 `ts/globals.d.ts` 에 타입을 선언한다.
- `.ts` 파일은 `import`/`export` 를 쓰지 않는 스크립트 모양이다(`module: es2020`, 모듈 감지는 자동). 공용 모듈을 나누려면 선생님께 먼저 묻는다.
- 기존 인라인 스크립트 자료를 TS 로 옮기는 것은 선생님이 요청할 때만 한다. 옮길 때는 동작이 같은지 브라우저에서 먼저 확인한다(1번 전환 때처럼).
- 새 파일에는 "주석 없이 이름으로 설명" 규칙이 그대로 적용된다. 객체지향 규칙(위)도 함께 지킨다.
- Node 와 TypeScript 는 `package.json` 의 개발 의존성이다. 새 컴퓨터에서는 `npm install` 한 번이면 된다(`node_modules/` 는 gitignore). Node 자체가 없으면 `winget install OpenJS.NodeJS.LTS`.
  three 타입은 `@types/three`(개발 의존성)이고 `tsconfig.json` 은 `moduleResolution: bundler`·`skipLibCheck` 를 쓴다. 3D 자료는 HTML 의 `<script type="module">` 에서 three 를 가져와 `new 게임클래스({THREE, GLTFLoader, SkeletonUtils})` 로 넘긴다(`ThreeLibs`, 33번 참고).
- **공용 캐릭터 만들기는 `ts/common/character-kit.ts`**(2026-10-02 선생님 요청, 33번이 첫 사용). 닉네임·외형(`PlayerProfile`, 기기 저장 `portal_profile_v1`)과 6종 캐릭터 꾸미기 화면(`ProfileEditor`)·3D 모델 만들기(`CharacterModelFactory`)를 클래스로 묶었다.
  **캐릭터 만들기는 학급 화면(`index.html?c=…`)의 QR 위 `캐릭터 만들기` 버튼이 같은 화면 위 창으로 띄운다**(2026-10-03 선생님 요청, `ts/common/character-maker.ts` 의 `CharacterMakerPage`, three 는 버튼을 누를 때 늦게 불러옴).
  **캐릭터 만들기 확장(2026-10-10)**: Medium 캐릭터 13종(`CharacterCatalog.TYPES`, 타입별 색칸 규칙·라벨·모자/망토 메시), 색은 팔레트 + 직접 고르기(`look.p[부위]` 는 번호 또는 `#rrggbb`), 닉네임 입력칸 아래 "닉네임은 본명으로 입력합니다". **닉네임은 `portal_profile_v1` 한 곳에만 저장**하고 게임별 닉네임 저장은 없앴다(24·25·31 포함). 창은 `ts/common/character-maker.ts` 의 `CharacterMakerDialog`(버튼에 `data-maker-open`, 코드로는 `CharacterMakerDialog.requestOpen()`)가 어느 화면 위에서든 띄운다. 닉네임이 필요한 곳은 `PlayerProfile.storedNick()` 을 읽고, 바뀐 것은 `PlayerProfile.CHANGE_EVENT`(입력 중)·`SETTLED_EVENT`(확정) 로 받는다. 새 게임 대기방도 같은 방식으로 붙인다. RTS(37)는 멀티 모드를 만들 때 연결한다.
  게임(32·33)의 캐릭터 만들기 카드는 접힌 한 줄(`.st-fold`, `ts/common/fold-card.ts` 의 `FoldCard`)이고 오른쪽 삼각형으로 펼친다. 32번 종목 규칙 카드도 같은 접이식. 새 게임도 같은 방식으로 둔다. 닉네임·외형은 기기 `localStorage`(`portal_profile_v1`)에 남는다. 새 3D 게임은 이 모듈로 캐릭터를 만든다. 사용법·클래스 표는 `docs/33.castle-spy/33.castle-spy-notes.md` 2절.

# 수업 자료 저장소 작업 지침

이 파일은 저장소에 함께 올라가므로 어느 컴퓨터에서 열어도 같은 규칙이 적용된다.

## 새 자료(HTML)를 만들 때 — 반드시

1. **잠금 확인 두 줄을 `<head>` 맨 앞에 넣는다.** 이게 없으면 선생님이 제어판에서
   잠가도 학생 화면이 멈추지 않는다. `data-game` 은 `초기데이터.json` 의 아이디와 같아야 한다.
   ```html
   <script charset="utf-8" src="common/firebase-config.js"></script>
   <script charset="utf-8" src="common/access-guard.js" data-game="새자료아이디"></script>
   ```
   - 가드가 왼쪽 위에 `← 목록으로` 버튼(높이 32px, top 8px)을 붙이므로 화면 위쪽에
     고정(fixed) HUD 가 있으면 46px 아래로 내린다.
   - 전체화면은 `<script charset="utf-8" src="common/fullscreen-keeper.js?v=…" data-watch data-make-room="…"></script>` 한 줄(현재 24·25·30~43·45~47번, 30·32·45번은 `data-watch` 없이 직접 시작). 오른쪽 위에 확대/축소 버튼(32px)이 저절로 붙으므로, 그 구석(오른쪽 8px·위 8px)에 두는 게임 버튼·HUD 는 `data-make-room` 에 적어 비켜 준다. 설명은 `docs/common/fullscreen.md`.
   - 잠금 없이 버튼만 필요한 화면(예: 투표 화면)은 `data-game` 없이 `common/access-guard.js` 한 줄만.
   - **링크는 반마다 다르다.** 목록은 `index.html?c=1-1`, 자료는 `6.snakegame.html?c=1-1` 처럼 `?c=<학년>-<반>` 이
     붙고, 잠금은 Firebase `portal/classes/<반>/<자료>` 를 본다(`games/<자료>/open` 은 더 이상 안 씀).
     가드가 `window.PORTAL_CLASS`(`{id,grade,cls,label}` 또는 null)를 만들어 주므로 학년·반이 필요한 게임은 이걸 읽는다.
     자료 안에서 다른 자료로 링크할 때는 `location.search` 를 그대로 붙여 반이 유지되게 한다.
     학급 목록(1~3학년 각 5반, 3학년은 2026-10-29 미리 추가)은 `common/data.js` 의 `CLASSES` 한 곳에만 있다.
   - 대회서버(`?c=contest`)는 `common/data.js` 의 `CONTEST_GAMES` 에 적힌 자료만 나온다. 설명은 `common/data.js` 주석.
   - 파일에 `Content-Security-Policy` 가 있으면 `connect-src` 에 Firebase 주소를 허용한다(docs/common/사용법.md 3절).
   - **자동 새로고침 두 줄도 처음부터 넣는다**(2026-12-23 선생님 요청, 앞으로 만드는 모든 게임): 잠금 확인 줄 바로 다음에 `common/build-gate.js`·`common/auto-refresh.js`. 새 버전이 올라오면 만들기·입장·랜덤 매칭·시작을 누를 때 저절로 새로 고친다. 쓰는 법은 `docs/common/auto-refresh.md`.
     **게임이나 `common/` 을 고치면 커밋 직전에 `node tools/game-build.js` 를 실행하고, `node tools/game-build.js --check` 가 통과해야 푸시한다**(번호를 안 올리면 학생 화면이 바뀌지 않는다). 30·45번은 자체 도구가 맡는다.
2. **파일 이름은 `<번호>.<영문이름>.html`**, 번호는 저장소 최대 번호 + 1 (`ls` 로 확인). 구분자는 점.
3. **`초기데이터.json` 의 `portal.games` 에 항목 추가**(title·url·memo·order·open·units·unitsSet).
   `open` 은 참고용일 뿐이다 — 제어판에서 등록하면 **어떤 자료든 모든 반에서 잠긴 채로** 시작하고
   선생님이 반별로 연다. 단원을 모르면 `units: []`.
4. `pwsh ./링크제목맞추기.ps1` 실행 → 파일의 `<title>`·og: 태그를 제어판 제목으로 채움. `<title>` 은 손으로 고치지 않는다.
5. **커밋·푸시까지** 한다. 학생 노출 여부만 선생님이 제어판(admin.html)에서 정한다.
6. 인라인 스크립트를 고친 뒤에는 파싱 검사(브라우저에서 `<script>` 블록마다 `new Function(src)`)를 한다.
   `ctx.font` 에 글꼴 이름을 넣을 땐 `"Nanum Gothic", "Malgun Gothic", sans-serif` 큰따옴표.
   "버튼이 안 눌린다"는 보고는 콘솔 SyntaxError 부터 의심.

- **학생 구글 로그인(2026-10-26)**: 반별 링크·대회서버는 `ts/common/account-login.ts`(`AccountGate`)가 자료 실행 전에 로그인을 요구하고 `window.PORTAL_USER` 를 제공한다. 계정별 기록은 `ts/common/personal-records.ts`. 로그인하면 닉네임은 계정 이름으로 고정(수정 불가). 작업 전 `docs/common/계정로그인.md` 를 읽는다. CSP 가 있는 자료(1~3번)는 Firebase Auth 주소가 허용돼 있어야 한다.

## 디자인·조작 규칙

- **게임 파일(번호.html, games/13.ai-ethics-court/court-cases.js)에는 주석을 달지 않고 변수·함수 이름으로 설명한다.** 공용 모듈(common/access-guard.js·common/world-record.js·common/firebase-config.js·common/data.js·sw.js·common/theme.css)과
  index.html·admin.html 은 "왜 이렇게 했는지" 주석을 유지한다. 그림은 HTML에 base64로 넣지 말고 `img/<게임>/` 파일로 둔다.
  폴링·요청 빈도(네트워크 동작)는 선생님께 먼저 묻고 바꾼다.

- **색감은 `common/theme.css` 의 `--sg-*` 토큰(스네이크 톤), 글꼴은 나눔고딕(`var(--sg-font)`)으로 고정.**
  보색이 필요하면 `#D97B4F` 만 쓴다. 캔버스 안에서는 CSS 변수가 안 먹으니 hex 값 그대로.
  예외: 14(어두운 청록)·19(라면가게 크림) 배경과 게임 안 그림은 색을 건드리지 않음.
- **새 3D 게임은 처음부터 `docs/common/3d-performance-guide.md`(3D 게임 성능 지침)대로 만들고, 기존 게임을 최적화할 때도 그 순서로 고친다**(2026-11-05 선생님 요청). 효과 그림 재사용·인스턴싱·게임 중 복제 금지, 카운트다운에 실제로 한 번 그려 첫 사용 끊김 없애기, 글자 미리 그리기, HUD 는 `transform`·`opacity` 만, 이펙트 예산(마리나 해일 기준)이 거기 있다. 만들기 전과 끝내기 전에 읽는다.
- **3D 에셋(모델·애니메이션·텍스처)을 받는 게임은 공용 로딩 게이지 `common/load-gauge.js`(`ts/common/load-gauge.ts` 의 `LoadGauge`·`LoadCounter`·`ThreeBoot`)를 붙인다**(2026-11-18 선생님 요청, 앞으로 만드는 게임 포함. 24·25·30·31·32·37~42번 적용). 단계 표와 문구는 그 게임에 맞게 쓴다(예: "야구장 만드는 중…", "탑 쌓는 중…"). 직접 `<div id="loading">` 를 만들지 않는다. 사용법·게임별 문구는 `docs/common/load-gauge.md`.
- **모든 게임은 초당 60프레임으로 제한한다**(2026-11-06 선생님 요청, 앞으로 만드는 게임 포함). `common/access-guard.js` 의 `FrameRateLimiter` 가 `requestAnimationFrame` 을 감싸 저절로 적용되므로 잠금 확인 줄만 넣으면 된다. 그리기 루프는 반드시 `requestAnimationFrame` 으로 돌리고 `setInterval` 등으로 따로 돌리지 않는다. 터치 기기 성능은 키보드가 아니라 **터치한 상태로** 잰다(터치 때 주사율이 90·120Hz 로 올라감).
- **조이스틱은 거리와 상관없이 항상 그 방향의 최고 속도로 움직인다**(2026-11-06 선생님 요청, 모든 게임·앞으로 만드는 게임). 가운데 무감 구역 안에서만 멈추고, 거리에 비례한 속도(아날로그)는 쓰지 않는다.
- **3D(three.js) 자료의 기준 기기는 갤럭시탭 S7 FE(`SM-T733`, 60Hz)다**(2026-11-06 선생님 확인: 올해·내년 학생이 쓰는 기기). 이 기기에서 터치한 채로 60fps 근처가 나와야 통과다(30번 이펙트 패치 뒤 평균 59.7·하위 5% 55). 제어판 렉 진단 첫 열의 `SM-T733` 줄로 확인한다. 아래 S7·S9 비율은 옛 추정이다.
  터치 기기는 픽셀 배율 상한을
  1.25~1.5 로 두고, 게임 중 프레임이 오래 느리면 배율을 0.25씩 1.0까지 내린 뒤 블룸을 끄는 화질 자동 조절
  (14·24·25·31번, 45fps 아래가 3초쯤 이어지면 한 단계)을 넣는다. **공용 모듈 `common/quality-governor.js` 의 `QualityGovernor({steps, storageKey, isPlaying, slowSec, slowLimit})` 를 쓴다** —
  게임마다 단계 함수(낮췄으면 true)만 넘기고 프레임마다 `QG.update(프레임초)`, 시작할 때 `QG.restore()` 를 부른다(`common/access-guard.js` 다음 줄에 script 추가). 단계 구성과 저장 키는 24·31번 코드를 본다.
  같은 모델을 수백 개 까는 InstancedMesh 는 `frustumCulled=false` 로 통째로 그리지 말고 구역(24번 `TREE_CELL`)별로 나눠 화면·그림자 밖 구역을 건너뛰게 한다.
  M2 맥북 에어 대비 대략 S7 은 1/5, S9 은 1/2 성능으로 본다. 실시간 조명(PointLight·SpotLight)은 개수만큼 모든 화소가 계산하므로 몇 개로 합치고,
  빛나는 표지·전등은 MeshBasicMaterial 로만 표현한다. 조명의 `visible` 을 켜고 끄면 셰이더를 다시 만들어 화면이
  멈추므로 `intensity` 로 끈다. 텍스처는 2048px 이하. 주소 끝에 `&fps` 를 붙이면 `common/access-guard.js` 가 초당 화면 수를 띄운다(일반배포용 `?c=test` 는 붙이지 않아도 항상 뜬다, 2026-11-07).
- **게임 시작 화면은 30·31번 모양으로 만든다.** 게임 화면 위에 어두운 반투명 판(`common/theme.css` 의 `st-*` 클래스:
  `.st-screen > .st-wrap > .st-hero(.st-title·.st-sub) + .st-card…`)을 깔고, 위에서부터
  제목 → **게임 실행 관련(시작·방 만들기·난이도 선택 등 버튼)** → 기록(`.st-recs`) → **조작 방법(`.st-keys`+`kbd`)** → **규칙(`.st-rules`)** 순.
  **제목 아래에는 게임 이름만 둔다** — "튕겨서 떨어뜨려라" 같은 부제·소개 문장(`.st-sub`)은 넣지 않고, 필요한 내용은 규칙 칸으로 옮긴다.
  (`.st-title span` 둘째 줄은 "타워 디펜스"·"챌린지"처럼 이름의 일부일 때만 쓴다.)
  **모든 게임은 초기화면뿐 아니라 대기화면(모드·코스·차량 선택, 방 만들기·참여, 방 대기실, 결과)까지 30·31번처럼
  그 게임 테마에 맞춘 어두운 반투명 카드로 만든다.** 흰 카드가 섞이지 않게 한다(24·25번 `#overlay.st-screen .card` 참고).
  게임 중 HUD 는 30번 팀 배틀·48번 사물 숨바꼭질을 기본 디자인으로 맞춘다: 어두운 반투명 상자·흰 글씨·네 변이 같은 얇은 흰 테두리(`1px solid rgba(255,255,255,.16)`)·둥근 모서리, 위쪽 가운데 상자는 화면 위에 붙이고 아래 모서리만 둥글게.
  **상자·버튼·카드의 한쪽 변에만 색 띠를 넣지 않는다**(`border-left: 3px solid #D97B4F` 같은 강조선 금지, 2027-01-02 선생님 요청, 앞으로 만드는 모든 게임). 강조는 글자 색·바탕색·네 변 전체 테두리로 한다. 이미 만든 게임은 요청이 있을 때만 바꾼다.
  **3D 게임은 시작·대기실·결과 화면 뒤에 그 게임 장면을 카메라가 천천히 도는 3D 배경으로 깐다(공만이 아니라 캐릭터도 움직이는 장면으로)**(2026-10-03 선생님 요청, 33번 `MenuBackdrop`·34번 `VbMenuBackdrop` 참고). 판이 시작되면 치운다.
  이모지는 윈도우 10·갤럭시탭에 없는 최신 것(🪙 등)을 쓰지 않는다 — 깨져 보인다.
  색은 그 게임의 `.st-screen` 에서 `--st-*` 변수(판 색 `--st-bg`, 강조 `--st-accent`, 제목 둘째 줄 `--st-title2`, 번짐 `--st-glow`)만 바꿔 분위기를 맞춘다.
- 칠판(전자칠판) 형식 퀴즈는 `7.drawing.html` 형식을 따르고 `common/theme.css` 를 링크하지 않는다(15번도 같은 형식).
- 손가락으로 **꾹 누르는(길게 누르는) 조작**은 `<canvas>` 에 `touch-action:none` 을 주면 `common/access-guard.js` 가
  아이폰 돋보기(확대 창)·복사 풍선을 알아서 막는다. 캔버스가 아닌 요소(div 버튼 등)를 길게 누르는 조작은
  23번처럼 그 요소에 `touchstart` → `preventDefault()`(`{passive:false}`) 를 직접 붙인다(click 은 안 생기니 pointerdown 으로 처리).
- 방향키를 쓰는 프로그램은 **WASD 도 함께** 받는다. 방향키는 `e.key`, WASD 는 한글 IME 대비 `e.code`(KeyW…)로 판정.
- 개인전(1인) 게임은 **최고 기록**을 `localStorage`(`<게임>_best_v1`, try/catch)에 저장하고
  시작 카드·HUD·결과 화면(갱신 시 `NEW`) 세 곳에 표시한다. 패턴은 18·19번 참고.
- 개인전 게임은 **세계 신기록**(Firebase `records/<게임>/all`, 모든 학생 공통)도 함께 둔다.
  `common/world-record.js` 를 `common/access-guard.js` 다음 줄에 넣고 `WorldRecord("<게임>", {lower, format})` 로 만든다
  (시간처럼 작을수록 좋은 기록은 `lower:true` — 규칙이 0 이상만 받아 `10억 - 값` 으로 저장). 게임 종료 시 `WR.prompt(값)` 을 부르면 신기록일 때만
  등록한다 — **로그인한 계정만 등록**(배포용·옛 링크는 막힘), 반 링크면 창 없이 바로 등록하고 알림만, 대회서버면 학년·반만 고르는 창(2026-10-26 선생님 결정, 기록에 uid 저장·규칙이 확인). 화면 표기는 "개인 최고 기록" / "세계 신기록" + 아래 작게 `WR.who()`. 게임 이름은 규칙상
  소문자 영문만(`^[a-z]+$`). 새 게임은 `데이터베이스규칙.json` 의 `.validate` 에 **점수 상한 한 줄**을 추가하고
  선생님이 콘솔에 다시 게시하도록 알린다(없으면 F12 로 아무 점수나 넣을 수 있음).
  개인 기기의 localStorage 최고 기록은 그대로 유지한다. 패턴은 1·19·20번 참고.
- 개인전 게임의 기기 최고 기록은 **계정에도 저장**한다(2026-10-26 선생님 결정): 최고 기록을 localStorage 에 저장하는 곳 다음에 `WorldRecord.syncBest(게임, {storageKey, merge: WorldRecord.betterOf(원문→점수, lower), onApply: 다시 읽고 다시 그리기})` 한 줄(신기록일 때만 `WR.prompt` 를 부르는 게임은 저장 직후 `WorldRecord.pushBest(게임)` 도). 설명은 `docs/common/계정로그인.md`.
- 개인전 게임은 **우리 반 신기록**(`WR.cls`)도 함께 둔다. 사용법·저장 경로·화면 처리는 `common/world-record.js` 머리 주석. 패턴은 6·20·25번 참고.

- **24번(터보 랩) 작업은 시작 전에 `docs/24.turbo-lap/24.turbo-lap-notes.md` 를 읽는다.** 4인 개인전·2대2 팀전 확정 규칙, 진행 단계, 코스·삼각형 수치, 자동차 모델 굽는 방법이 거기 있다.
- **30번(팀 배틀) 작업은 시작 전에 반드시 `docs/30.team-battle/30.team-battle-notes.md` 를 읽는다.** 구조·규칙·캐릭터 추가 순서(`admin.html` 통계표·`데이터베이스규칙.json` 포함)·클래스 구조(9·10절)·검사 방법이 모두 거기 있고, 30번 규칙을 새로 정하거나 바꾸면 이 파일이 아니라 그 노트에 적는다.
  끝나면 `&test`·`&sim` 해시로 확인한다.
- **33번(성 안의 스파이) 작업은 시작 전에 `docs/33.castle-spy/33.castle-spy-notes.md` 를 읽는다.** 규칙·클래스 지도·Firebase 구조·검사 방법이 거기 있다.
- **34번(2대2 3D 배구) 작업은 시작 전에 `docs/34.volleyball/34.volleyball-notes.md` 를 읽는다.** 규칙·표식 규칙·클래스 지도·Firebase 구조·검사 방법이 거기 있다. 규칙 코드(`ts/games/34.volleyball/34.volleyball-rules.ts`)는 화면을 몰라서 `node .claude/volley-sim.js` 로 검사한다.
- **35번(2대2 3D 미니 축구) 작업은 시작 전에 `docs/35.soccer/35.soccer-notes.md` 를 읽는다.** 규칙·네트워크 구조·클래스 지도·검사 방법이 거기 있다. 규칙 코드(`ts/games/35.soccer/35.soccer-rules.ts`)는 화면을 몰라서 `node .claude/soccer-sim.js`·`node .claude/soccer-unit.js` 로 검사한다. 방 연결은 새 공용 모듈 `ts/common/room-kit.ts`(`Rk*`)를 쓴다.
- **36번(던전 레이드) 작업은 시작 전에 `docs/36.dungeon-raid/36.dungeon-raid-notes.md` 를 읽는다.** 규칙·수치 조정 기록·네트워크 구조·클래스 지도·검사 방법이 거기 있다. 규칙 엔진(`ts/games/36.dungeon-raid/36.raid-rules.ts`)은 화면을 몰라서 `node .claude/raid-sim.js`·`node .claude/raid-unit.js` 로 검사한다. 파티(5명) 세계 신기록은 `common/world-record.js` 의 `askName`·`submitParty` 를 쓴다.
- **37번(우주전쟁 RTS) 작업은 시작 전에 `docs/37.space-war/37.space-war-notes.md` 와 확정 사양 `docs/37.space-war/37.space-war-proposal.md` 를 읽는다.** 규칙 엔진(`ts/games/37.space-war/37.war-rules.ts`)은 화면을 몰라서 `node .claude/war-sim.js` 로 검사한다.
  **37번은 푸시 전 `node tools/war-check.js`(컴파일·규칙·글자 깨짐·모델 파일·안내 문구 수치·스크립트 버전)가 모두 통과해야 하고, 푸시 뒤에는 `node tools/war-deploy-check.js` 로 Pages 빌드 성공과 사이트 파일 일치까지 확인한 다음에 보고한다**(2026-10-10, 배포가 한 시간 멈춘 사고 이후). `.js` 를 고치면 `37.space-war.html` 의 `?v=` 값을 함께 올린다.
  화면 확인은 `node tools/war-test-page.js` 로 만드는 `.claude/war-test.html`(항상 내 팀 시점, `__t.start/spawn/look/lookAtTurret/errors`)으로 하고, 새 모델은 연결 전에 `tools/war-asset-lab.html?files=…` 로 기준점·뼈 이름·딸린 파일을 본다. 콘솔 오류(404 포함)가 있으면 보고하기 전에 처리한다.
  한글이 든 파일은 Edit·Write 도구나 UTF-8 을 명시한 코드로만 쓴다(`Add-Content`·`Get-Content | Set-Content` 금지). 안내 문구의 숫자는 `data-balance` 속성으로 `WarBalance` 값에서 가져온다.
- **38번(눈싸움 배틀로얄) 작업은 시작 전에 `docs/38.snow-royale/38.snow-royale-notes.md`(명세서·진행 상태)와 사양 `docs/38.snow-royale/38.snow-royale-proposal.md` 를 읽는다.** 규칙 엔진(`ts/games/38.snow-royale/38.snow-rules.ts`)은 화면을 몰라서 `node .claude/snow-unit.js`·`node .claude/snow-sim.js` 로 검사한다. 여러 명 접속은 `.claude/snow-multi.html`(가짜 Firebase) 로 본다.
- **39번(물풍선 대작전) 작업은 시작 전에 `docs/39.water-balloon/39.water-balloon-notes.md` 와 사양 `docs/39.water-balloon/39.water-balloon-proposal.md` 를 읽는다.** 규칙 엔진(`ts/games/39.water-balloon/39.balloon-rules.ts`)은 화면을 몰라서 `node tools/balloon-unit.js`·`node tools/balloon-sim.js` 로 검사한다(다른 컴퓨터에서도 쓰도록 검사 도구는 `tools/` 에 커밋).
- **40번(모여봐요 동마의 숲) 작업은 시작 전에 `docs/40.dongma-forest/40.dongma-forest-notes.md`(명세서·진행 상태)와 확정안 `docs/40.dongma-forest/40.dongma-forest-proposal.md`, 진행 방식 `docs/40.dongma-forest/40.dongma-forest-prompt.md` 를 읽는다.** 규칙 엔진은 화면을 몰라서 `node tools/forest-unit.js`·`node tools/forest-sim.js` 로 검사한다.
- **42번(타워 클라임) 작업은 시작 전에 `docs/42.tower-climb/42.tower-climb-notes.md`(진행 상태·수치·클래스 지도)와 사양 `docs/42.tower-climb/42.tower-climb-proposal.md` 를 읽는다.** 규칙 엔진(`ts/games/42.tower-climb/42.climb-rules.ts`)은 화면을 몰라서 `node tools/climb-unit.js`·`node tools/climb-reach.js`(도달 검사)·`node tools/climb-sim.js` 로 검사하고, 발판을 옮기면 도달 검사를 먼저 통과시킨다. 화면 확인은 `node tools/climb-test-page.js` 로 만드는 `.claude/climb-test.html`.
- **45번(11대11 아레나) 작업은 시작 전에 `docs/45.arena-war/45.arena-war-notes.md` 를 읽는다.** `45.arena-war.html` 은 손으로 고치지 않고 `node tools/arena-war-make.js` 가 30번에서 만든다. 30번 파일은 고치지 않는다(2026-12-18 선생님 요청). **30번을 고치면 같은 커밋에서 이 도구로 45번도 다시 만든다**(패치 번호·밸런스를 30번과 동시에 적용, 2026-12-18 선생님 요청) — `node tools/arena-war-make.js --check` 가 통과해야 한다.
- **30번 캐릭터 모델·이펙트와 캐릭터 얼굴 그리기는 공용 모듈이다**(2026-12-07 선생님 요청): `ts/common/arena-models.ts`(`ArenaFighterLoader` 등 모델 표·꾸미기·불러오기), `ts/common/arena-fx.ts`(`ArenaFxViews` 이펙트, `ArenaNoiseTexture`, 몸 합치기 `SkinnedBodyMerge`), `ts/common/character-portrait.ts`(`CharacterPortraitStudio`, 플레이어 얼굴 사진 — 41·43번). 고치면 30번 `&test`·`&sim` 을 다시 확인하고 쓰는 HTML 들의 `?v=` 를 함께 올린다.
- **43번(아레나 체스) 작업은 시작 전에 `docs/43.arena-chess/43.arena-chess-notes.md`(진행 상태·클래스 지도·시뮬레이션 결과)와 사양 `docs/43.arena-chess/43.arena-chess-proposal.md` 를 읽는다.** 규칙 엔진(`ts/games/43.arena-chess/43.chess-*.ts`)은 화면을 몰라서 `node tools/chess-unit.js`·`node tools/chess-sim.js` 로 검사한다(`--set 이름=값` 으로 수치 비교). 3D 시험 화면은 `43.arena-chess.html?c=test`(설명은 노트 2-1절).
- **46번(좀비 아웃브레이크 30) 작업은 시작 전에 `docs/46.zombie-horde/46.zombie-horde-notes.md` 를 읽는다.** 31번 복사본(최대 30명·숙주 최대 3명·미션 5개 동시)이라 31번과 파일·게임 키(`zombiehorde`)가 따로다. 통계 검사는 `node tools/account-stats-unit.js`.
- **47번(AI인 척하기) 작업은 시작 전에 `docs/47.fake-ai/47.fake-ai-notes.md`(진행 상태·수치·클래스 지도·검사 방법)와 사양 `docs/47.fake-ai/47.fake-ai-proposal.md` 를 읽는다.** 규칙 엔진은 화면을 몰라서 `node tools/fakeai-unit.js`·`node tools/fakeai-sim.js`·`node tools/fakeai-lag.js` 로 검사한다. 화면 문구는 `ts/games/47.fake-ai/47.fake-words.ts` 의 `FaWords` 에만 넣고, 새 문구는 화면 사진과 함께 선생님께 먼저 보인다.
- **48번(사물 숨바꼭질) 작업은 시작 전에 `docs/48.prop-hide/48.prop-hide-notes.md`(진행 상태·수치·클래스 지도·검사 방법)와 사양 `docs/48.prop-hide/48.prop-hide-proposal.md` 를 읽는다.** 단계마다 보고하고 선생님 확인을 받은 뒤 다음 단계로 간다. 규칙 엔진은 화면을 몰라서 `node tools/prophide-unit.js`·`node tools/prophide-sim.js` 로 검사한다. 진짜 물건과 사람 물건은 그림·부딪힘·시야·간격이 모두 같아야 한다.
- **새 게임의 관전 화면·매칭 화면·게임 내 UI(HUD)는 각각 30번의 같은 화면을 기본 틀로 참고한다**(2026-11-07 선생님 요청): 관전 화면은 30번 관전 화면(좌우 캐릭터 카드·`compact` 라벨·`SpectatorFollow` 자동 추적 카메라), 매칭 화면은 30번 대결 화면(`ArenaVersusCurtain`, 아래 안내 문구 없음), 게임 내 UI는 30번 HUD(`#hudTop` 점수·시간 상자, `LiveScoreboard` 실시간 표, `KillFeed` 킬 로그, `#hudRight`, `MatchEndBanner` 종료 배너). 만들기 전에 해당 부분 코드·`docs/30.team-battle/30.team-battle-notes.md` 를 읽고 같은 구조로 만든다. 여러 게임이 쓸 부분은 복사하지 말고 공용 모듈로 뽑을지 먼저 묻는다. 게임 특성상 달라야 하면 이유를 알리고 확인받는다.
- **새로 만드는 실시간 대전 게임은 경기 중 왼쪽 위에 항상 현황표를 둔다**(2027-01-02 선생님 요청). 30번 `LiveScoreboard`·47번 `FaLiveBoard` 모양으로 선수마다 닉네임과 그 게임의 핵심 기록(처치·적발·별 등)을 실시간으로 보이고, 내 줄은 색으로 표시한다. 정체나 위치처럼 숨겨야 하는 정보는 현황표로 새지 않게 한다.
- **랜덤 매칭(24·25·30·31·32·34·35·38·39번) 작업은 시작 전에 `docs/common/random-match-prompt.md`(랜덤 매칭 노트: 공용 `ts/common/match-kit.ts` 사용법·게임별 규칙·바뀐 기록)를 읽는다.** 새 게임에 붙일 때도 그 파일의 "공용 모듈 사용법"대로 한다.
- **방(방 코드)이 있는 게임 공통 규칙**(2026-10-28 선생님 요청, 앞으로 만드는 게임 모두):
  - 시작 화면에 `관전하기`·`관전자로 입장` 버튼을 따로 두지 않는다. `입장` 하나로 들어가고, 이미 진행 중이거나 선수 자리가 찬 방이면 남은 관전 자리로 자동 입장한다(`ts/common/room-kit.ts` 의 `RkRoomDirectory.join` 이 그렇게 동작). 방 안에서 선수↔관전 바꾸기 버튼은 둘 수 있다.
  - 방에 들어가면 시작 화면 입장 칸(`joinCode`)에 그 방 코드를 넣어 둔다 — 나오거나 튕겨도 바로 다시 입장할 수 있게(30번 밴픽창 위에도 작은 방 코드).
  - 경기 화면 위쪽 HUD 에 작은 방 코드를 띄운다: 위쪽 가운데 HUD 상자 안에 `<div class="room-code-tag" id="hudRoomCode"></div>`(상자 바로 아래에 붙음) 또는 HUD 상자 안 한 줄이면 `class="room-code-tag in-flow"`(common/theme.css). 방에 들어갈 때 `"방 코드 " + code`, 혼자 하기·연습이면 빈 글자(빈 글자면 숨는다). 다른 HUD·버튼에 가리지 않는지 좁은 화면(640px)까지 확인한다.
  - 시작 화면 실행 카드의 세로 간격은 모두 10px 로 맞춘다(만들기 → 랜덤 매칭 → 방 코드 입력 줄 → `📊 내 통계 · 최근 20매치`, common/theme.css `.st-btn` 의 `margin-top:10px` 기준). 입력칸·빈 안내 줄이 간격을 벌리지 않게 한다.
  - 랜덤 매칭 팀 대기실의 오른쪽 위 나가기 버튼과 머리 줄 버튼이 겹치지 않게 한다(common/theme.css `.mk-panel` 머리 줄은 넘치면 다음 줄로 내려감).
- **대전이 있는 새 게임은 계정 통계(내 통계·최근 20매치·교사 반 별 통계) 저장까지 처음부터 함께 만든다**(2026-10-28 선생님 요청, 24번 터보 랩이 기준). 시작 화면 실행 버튼 아래에 넓은 버튼 하나 `📊 내 통계 · 최근 20매치`(`data-account-open="stats"`)만 두고, 내 통계·최근 매치 버튼을 따로 만들지 않는다. 만드는 순서·게임 키를 넣을 곳(DB 규칙·admin `RankGame.GAMES`·`tools/account-stats-unit.js`)은 `docs/common/account-stats-prompt.md` 맨 위 "★ 새 게임을 만들 때" 절. **교사 제어판 반 별 통계에서 학생 이름을 누르면 그 학생의 개인 통계(학생이 보는 창과 같은 내용) 창이 열려야 한다**(2026-10-28 선생님 요청) — admin 에 그 게임 통계 `.js` 를 불러오고 `RankGame` 에 `account`(`{profile, view}`)를 넘긴다.
- **대전이 있는 새 게임은 매칭 화면(대결 화면)을 처음부터 함께 만든다**(2026-10-29 선생님 요청, 24번 `TurboLapVersusView`·30번 `ArenaVersusCurtain` 이 기준). 랜덤 매칭으로 상대를 찾아 방에 들어가면 화면 전체를 덮는 어두운 막에 양쪽(팀)을 VS 로 마주 세우고, 선수마다 닉네임·계정 누적 승률과 그 게임에 맞는 개인 기록(30번: 많이 고른 캐릭터 3종 초상화·이름·`n회 / nn%`, 24번: 차·코스 승률)을 보여 준 뒤 방장이 몇 초 뒤 경기를 시작한다. 기록이 없으면 빈 칸·`기록 없음`, AI 는 `🤖 AI`, 아직 안 들어온 사람은 `입장하는 중…`. 크기는 vw·vh 로 화면에 꽉 차게, 갤럭시탭 가로(1280×800)와 좁은 화면까지 확인하고 예시 사진을 찍어 보고한다. 만드는 방법은 `docs/common/random-match-prompt.md` 의 "★ 새 게임 매칭 화면" 절. **일반 방(방 만들기·코드 입장)에서 시작할 때도 같은 화면을 띄우고, 화면의 승률·개인 기록은 랜덤 매칭에서 생긴 자료만 보여 준다**(2026-10-29 선생님 결정, 24·30번 적용 — 30번만 일반 방 대회모드가 섞인 통계를 그대로 쓰는 예외). 기존 대전 게임에 붙일 때는 `docs/common/versus-screen-prompt.md`.
- **네트워크로 방(방 자료)을 쓰는 새 게임은 노트북 서버(교실 중계 서버) 연결을 처음부터 함께 만든다**(2026-12-03 선생님 요청, 모든 컴퓨터·모든 세션 공통). 24·25·30·31·32·38·43·44·45·46·47번이 붙어 있다(39번은 아직 안 붙음). 만들기 전에 `docs/common/lan-relay-notes.md`(특히 "다른 게임에 붙일 때")를 읽고, 게임 설계 때부터 방 자료 경로를 `games/<게임>/lan-routes.json` 으로 나눌 수 있게 두며(방·팀 대기실·대기열 = 노트북, 통계·기록·로그인 = Firebase), 방 자료를 읽는 REST 는 db 어댑터를 거치게 한다. 위치·상태 전송 간격은 `LanClassroom.shared().usingClassroom()` 으로 고르는 한 곳의 상수로 둔다(교실 서버 50ms·보간 75ms·25ms, 그 밖은 먼저 묻는다). 공용 서버·`ts/common/lan-*.ts` 는 고치지 않는다. 끝나기 전에 여러 창 검사(`tools/lan-play-lab.js` 확장)와 서버 중단·재접속 확인을 하고 게임 노트·`lan-relay-notes.md` 에 사례를 적는다.
- **새로 만드는 실시간 대전 게임은 서버 판정으로 설계한다**(2027-01-02 선생님 결정, 이미 만든 게임은 그대로 둔다). 30번처럼 맞는 사람 기기가 판정하고 보는 기기가 탄환을 따로 계산하면 그림과 피해가 다른 사람에게 갈 수 있어서다(30번 노트 5-41b).
  - 맞음·피해·점수·아이템 획득은 심판 한 곳에서만 정한다. 학생 기기는 입력(이동·발사)만 보내고, 결과는 심판이 "누가 누구에게 맞았는지"까지 담아 모두에게 알린다. 탄환이 터지는 그림도 그 결과를 따른다.
  - 내 캐릭터는 답을 기다리지 않고 먼저 움직이고 틀리면 부드럽게 고친다. 남의 캐릭터는 조금 늦게 이어서 보여 준다.
  - 규칙 엔진은 화면·Firebase 를 모르는 코드로 만들어 Node(교실 노트북 서버)와 브라우저에서 똑같이 돌아가게 한다. 38번 `SnEngine` 이 방장 기기에서 도는 가까운 사례다.
  - 지금 교실 서버는 자료 전달만 하고 판정 기능이 없다. 첫 게임을 설계할 때 서버에 판정을 넣는 방법과, 노트북 서버가 없을 때의 심판(기본안: 방장 기기가 같은 엔진을 돌림)을 선생님께 확인받고 정한다.
- **계정 통계(내 통계·최근 20매치·교사 반 별 통계) 작업은 시작 전에 `docs/common/account-stats-prompt.md`(계정 통계 노트)를 읽는다.** 30번 계정 통계 설명은 `docs/30.team-battle/30.team-battle-notes.md` 5-2b.
- **32번(미니게임 모음) 작업은 시작 전에 `docs/32.minigames/32.minigames-notes.md` 를 읽는다.** `games/32.minigames/last-tile/`(옛 마지막 발판 규칙 코드, 설명은 `docs/32.minigames/32.minigames-last-tile-notes.md`)도 같은 모음 안의 코드다. 종목 추가 방법·클래스 지도·Firebase 구조·검사 방법이 거기 있다.

- **새 게임에 쓸 3D 에셋(캐릭터·애니메이션·건물·소품)을 고를 때는 먼저 `kaykit-catalog/README.md` 를 읽는다**(2026-10-03 선생님 요청). `3d-assets`(KayKit 전체판 24팩+추가 3팩, 2026-12-01)의 용도·캐릭터(`characters.md`, 사람형 64)·애니메이션 클립을 정리해 두었고, `node tools/kaykit-find.js 단어` 로 모델·클립을 바로 검색한다. 전체 이름표는 `kaykit-catalog/names.md`. 팩을 더 받으면 README 맨 위 명령으로 다시 만든다.

- **그림·3D 모델은 학생 태블릿에 저장된다**(2026-12-18 선생님 결정, `sw.js` 의 `AssetShelf`). 두 반이 32번을 한꺼번에 열다 GitHub Pages 가 학교 IP 를 막아("속도 제한 초과") 생긴 일이다. `assets/`·`img/` 는 한 번 받으면 다시 묻지 않고, 게임 코드(HTML·JS·CSS)는 매번 받는다.
  **이미 있는 `assets/`·`img/` 파일을 같은 이름으로 바꿔 올리면 `sw.js` 의 `AssetShelf.VERSION` 을 1 올린다**(안 올리면 학생 화면에 예전 것이 남음). 새 이름의 파일을 더하거나 코드에서 그 주소의 `?v=` 를 바꾸면 올리지 않아도 된다. 로컬 미리보기(localhost)는 저장하지 않는다.

## 환경

- 로컬 미리보기: `.claude/launch.json` 의 `static`(정적 서버, 포트는 launch.json 참고). `.claude/` 는 gitignore 되어 있다.
- 잠금 검사는 http(s) 로 열었을 때만 동작하고 `file://` 미리보기는 그대로 실행된다.
- **브라우저에서 확인할 때는 일반배포용(`?c=test`, 예: `39.water-balloon.html?c=test`)으로 먼저 연다**(2026-10-20 선생님 요청). 1학년 1반(`?c=1-1`) 같은 학급 주소는 잠겨 있어 화면이 안 나온다. 일반배포용도 잠겨 있으면 그때 다른 방법(잠금 줄을 뺀 `.claude/` 사본 등)을 쓴다.
- `git push` 가 샌드박스 네트워크 차단으로 멈추면 샌드박스를 끄고 실행한다.
- 이미 등록된 자료의 파일 이름을 바꾸면 학생 링크가 끊어진다. 제어판에서 선생님이 직접 고쳐야 한다고 알린다.
