# Cloud Functions (서버 계산)

## 들어 있는 함수

| 함수 | 지역 | 하는 일 |
|---|---|---|
| `submitTypingRecord` | asia-northeast3(서울) | 44번 타자 연습 기록을 받아, 서버에 있는 같은 원문으로 키 기록을 다시 계산한 뒤 계정 기록·반 요약·우리 반 최고를 쓴다. 학생은 이 경로들을 직접 쓸 수 없다(데이터베이스규칙.json). |

- 계산 코드는 게임과 같은 `ts/games/44.typing/44.typing-core.ts` 를 빌드할 때 함께 컴파일해 쓴다(따로 복사하지 않음).
- 긴 글 원문은 빌드할 때 `games/44.typing/texts/*.json` 을 `functions/shared/` 로 복사한다. **글을 고치면 함수도 다시 배포**해야 서버가 새 글로 계산한다.
- 검사: `cd functions; npm install; npm run compile` 뒤 저장소 루트에서 `node tools/typing-server-unit.js`(가짜 DB, 배포 불필요).

## 처음 배포(한 번만)

1. Firebase CLI 설치(어느 폴더에서든): `npm install -g firebase-tools`
2. 로그인(어느 폴더에서든, 브라우저가 열림): `firebase login`
3. 배포(저장소 폴더에서): `cd <저장소 경로>; firebase deploy --only functions`
4. 배포가 끝난 **뒤에** `데이터베이스규칙.json` 을 Firebase 콘솔에 게시한다. 순서가 바뀌면 함수가 없는 동안 학생 기록이 저장되지 않는다.

배포 전에는 학생 화면이 함수에 닿지 못하면 예전처럼 직접 저장한다(규칙을 잠그기 전까지만 동작).

## 다시 배포

`cd <저장소 경로>; firebase deploy --only functions` — 함수 코드나 긴 글을 바꿨을 때.
