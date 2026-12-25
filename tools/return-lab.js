// 튕김 검사표: 30번에서 단계마다 튕기고 돌아오는 일을 가짜 서버로 재현한다(2026-12-25).
//   node tools/return-lab.js  → .claude/return-lab.html(조종 화면)·.claude/return-student.html(학생 화면 사본)을 만든다.
//   정적 서버로 http://localhost:<포트>/.claude/return-lab.html 을 열면 표 전체를 차례로 돌린다.
//   주소 끝에 ?only=draft 처럼 적으면 이름에 그 글자가 든 줄만 돌린다. 결과는 returnLab.results.
// 단계·방식·판정은 tools/return-lab-page.js, 학생 한 명의 저장소·연결 흉내는 tools/return-lab-student.js.
const fs = require("fs"), path = require("path");

class ReturnLabFiles {
  static GAME = "30.team-battle-arena.html";
  static HEAD = '<base href="../">\n<script src="tools/return-lab-student.js"></script>\n<script src="tools/fbmock.js"></script>\n<script>LabStudent.current.attachDatabase();</script>\n';
  static SERVICES = "var services = new ServiceBuilder().build();";
  static GUARD = /(<script[^>]*src="common\/access-guard\.js")( data-game="[^"]*")([^>]*><\/script>)/;

  constructor(root) { this.root = root; this.out = path.join(root, ".claude"); }

  replaceOnce(text, from, to) {
    if (text.split(from).length !== 2) throw new Error("바꿀 곳이 한 군데가 아님: " + from);
    return text.replace(from, () => to);
  }

  student() {
    let html = fs.readFileSync(path.join(this.root, ReturnLabFiles.GAME), "utf8");
    html = html.replace(/<script[^>]*src="https:\/\/www\.gstatic\.com\/firebasejs\/[^"]*"[^>]*><\/script>\r?\n?/g, "");
    if (/gstatic\.com\/firebasejs/.test(html)) throw new Error("진짜 Firebase SDK 줄이 남아 있음");
    if (!ReturnLabFiles.GUARD.test(html)) throw new Error("잠금 확인 줄을 찾지 못함");
    html = html.replace(ReturnLabFiles.GUARD, '$1$3\n<script src="common/personal-records.js"></script>\n<script>LabStudent.current.signIn();</script>');
    html = html.replace(/<head>\r?\n/, "<head>\n" + ReturnLabFiles.HEAD);
    return this.replaceOnce(html, ReturnLabFiles.SERVICES, ReturnLabFiles.SERVICES + " window.labServices = services;");
  }

  page() {
    return '<!DOCTYPE html>\n<html lang="ko"><head><meta charset="utf-8"><title>튕김 검사표</title><base href="../">\n' +
      "<style>body{margin:0;background:#17201d;color:#eee;font:14px 'Nanum Gothic','Malgun Gothic',sans-serif}#seats{display:flex;gap:6px;padding:6px}" +
      "#seats figure{margin:0;flex:1}#seats iframe{width:100%;height:300px;border:0;background:#000}pre{padding:8px;white-space:pre-wrap;margin:0}</style></head>" +
      '<body><div id="seats"></div><pre id="now"></pre><pre id="table"></pre>\n<script>window.BroadcastChannel=class extends BroadcastChannel{constructor(name){super(name+(Number(new URLSearchParams(location.search).get("lane"))||0))}}</script>\n<script src="tools/fbmock.js"></script>\n<script src="tools/return-lab-page.js"></script>\n</body></html>\n';
  }

  write() {
    fs.mkdirSync(this.out, { recursive: true });
    fs.writeFileSync(path.join(this.out, "return-student.html"), this.student());
    fs.writeFileSync(path.join(this.out, "return-lab.html"), this.page());
    console.log("만들었습니다: .claude/return-lab.html, .claude/return-student.html");
  }
}

new ReturnLabFiles(path.join(__dirname, "..")).write();
