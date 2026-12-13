// 배포에는 functions 폴더만 올라가므로, 44번 긴 글 원문을 functions/shared/ 로 복사해 서버가 같은 글로 다시 계산하게 한다.
const fs = require("fs");
const path = require("path");

const from = path.join(__dirname, "..", "..", "games", "44.typing", "texts");
const to = path.join(__dirname, "..", "shared", "typing-texts");
fs.mkdirSync(to, { recursive: true });
for (const name of ["ko.json", "en.json"]) fs.copyFileSync(path.join(from, name), path.join(to, name));
console.log("긴 글 원문 복사:", to);
