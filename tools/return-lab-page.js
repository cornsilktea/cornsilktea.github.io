// 튕김 검사표의 조종 화면(tools/return-lab.js 가 만든 .claude/return-lab.html 에서 돈다).
// 이 화면이 가짜 서버 역할을 하며 끊긴 학생의 onDisconnect 를 대신 실행한다.
// 학생 세 명: H 팀장, M 같은 팀 친구(H 의 팀 대기실에 코드로 들어옴), O 상대 팀.
class LabSeat {
  static LOAD_MS = 60000;
  constructor(lab, who) {
    this.lab = lab; this.who = who;
    this.frame = document.createElement("iframe");
    const box = document.createElement("figure");
    box.append(who, this.frame);
    document.getElementById("seats").appendChild(box);
    this.open();
  }
  open() { this.frame.src = ".claude/return-student.html?c=test&who=" + this.who; }
  close() { this.frame.parentNode.remove(); }
  get window() { return this.frame.contentWindow; }
  get student() { return this.window.eval("LabStudent.current"); }
  get services() { return this.window.labServices; }
  get session() { return this.services.session; }
  get flow() { return this.services.randomMatch.flow; }
  get party() { return this.flow && this.flow.party; }
  get screen() { return this.services.screens.now; }
  get id() { return this.session.myId; }
  get isReady() { try { return !!this.window.TEAM_BATTLE_READY && !!this.services && !!this.services.backend.db; } catch (error) { return false; } }
  element(id) { return this.window.document.getElementById(id); }
  message() { const shown = ["startMsg", "partyNotice"].map((id) => this.element(id)).filter(Boolean).map((box) => box.textContent).join(" ").trim(); return shown; }
  // 옛 화면을 보고 통과로 판정하지 않게, 문서가 정말 바뀐 것을 확인한 뒤에 기다린다.
  async reopened(act, timeoutMs = 15000) {
    const before = this.window.performance.timeOrigin;
    act();
    await this.lab.until(this.who + " 화면 다시 열림", () => this.window.performance.timeOrigin !== before && this.window.location.href !== "about:blank", timeoutMs);
    await this.ready();
  }
  async ready() { await this.lab.until(this.who + " 화면 열림", () => this.isReady, LabSeat.LOAD_MS); }
  typeCode(code) { this.element("joinCode").value = code; this.element("btnJoin").click(); }

  // 밴픽 차례가 오면 바로 고르고, 다 고르면 준비를 누른다(holdReady 면 준비는 누르지 않는다).
  playDraft(holdReady) {
    if (!this.isReady || !this.session.room || this.session.room.status !== "draft" || LabSeat.isCut(this)) return;
    const draft = this.services.draft, now = this.session.room.draft;
    if (!now) return;
    if (draft.draftDone(now)) {
      if (!holdReady && draft.draftSideOf(now, this.id) && !(now.ready && now.ready[this.id])) draft.draftReady();
      return;
    }
    if (draft.draftWaiting(now, now.step).indexOf(this.id) >= 0) draft.draftPick(draft.draftLeft(now, this.id)[0]);
  }
  static isCut(seat) { return seat.window.eval("LabLine.current.offline || LabLine.current.dead"); }
}

// 튕기는 방식. away 는 튕긴 뒤 돌아올 때까지의 시간이다.
class LabBreak {
  constructor(name, options = {}) { this.name = name; this.dropMs = options.dropMs === undefined ? 200 : options.dropMs; }
  async run(seat) { seat.lab.dropDelay = this.dropMs; await this.act(seat); }
  rejoinCode() { return ""; }
}
class ReloadBreak extends LabBreak {
  async act(seat) { await seat.reopened(() => seat.window.location.reload()); }
}
class SuddenBreak extends LabBreak {
  async act(seat) { await seat.reopened(() => { seat.student.dieSuddenly(); seat.window.location.reload(); }); }
}
class GraphicsBreak extends LabBreak {
  async act(seat) {
    const canvases = Array.from(seat.window.document.querySelectorAll("canvas"));
    const gl = canvases.map((canvas) => canvas.getContext("webgl2")).filter(Boolean)[0];
    await seat.reopened(() => gl.getExtension("WEBGL_lose_context").loseContext());
  }
}
class LineBreak extends LabBreak {
  async act(seat) { seat.student.loseLine(); await seat.lab.sleep(6000); seat.student.regainLine(); }
}
class NewTabBreak extends LabBreak {
  async act(seat) {
    const code = seat.party && !seat.session.room ? seat.party.code : seat.session.room.code;
    seat.student.dieSuddenly();
    seat.lab.clearTab(seat.who);
    await seat.reopened(() => seat.window.location.reload());
    await seat.lab.sleep(2500);
    if (!seat.session.room && !seat.services.randomMatch.inParty()) seat.typeCode(code);
  }
}
// 크롬이 통째로 꺼졌다가 다시 열림: 탭 저장소는 사라지고 기기 저장소만 남으며, 코드는 입력하지 않는다.
class BrowserBreak extends LabBreak {
  async act(seat) {
    seat.student.dieSuddenly();
    seat.lab.clearTab(seat.who);
    await seat.reopened(() => seat.window.location.reload());
  }
}
class LeaveBreak extends LabBreak {
  async act(seat) {
    if (seat.session.room) seat.session.leaveRoom(); else seat.element("btnLeaveParty").click();
    await seat.lab.sleep(1200);
    await seat.reopened(() => seat.window.location.reload());
  }
}

// 튕기는 단계. reach 는 앞 단계에서 이 단계까지 데려간다.
class LabStage {
  constructor(name, reach, inMatch, holdReady) { this.name = name; this.reach = reach; this.inMatch = inMatch; this.holdReady = !!holdReady; }
  prepare(lab) { return lab.makeParties(); }
}
// 랜덤 매칭이 아니라 "게임 만들기"로 연 방. 팀 대기실 없이 바로 방에 들어간다.
class PlainRoomStage extends LabStage {
  constructor(name, mateTeam) { super(name, (lab) => lab.openPlainRoom(mateTeam), false); }
  prepare() { return Promise.resolve(); }
}

class ReturnLab {
  static NICKS = { H: "가팀장", M: "나친구", O: "다상대" };
  static ROOMS = "teambattle/rooms";
  static STAGES = [
    new LabStage("팀 대기실", async () => undefined, false),
    new LabStage("찾는 중", (lab) => lab.search(lab.H), false),
    new LabStage("매칭 화면", (lab) => lab.toRoom("lobby"), true),
    new LabStage("밴픽", (lab) => lab.toRoom("draft"), true),
    new LabStage("준비", (lab) => lab.toPicked(), true, true),
    new LabStage("경기", (lab) => lab.toRoom("playing"), true),
    new LabStage("결과", (lab) => lab.toResult(), true),
    new PlainRoomStage("일반 방 대기", "red"),
    new PlainRoomStage("일반 방 관전", "spec")
  ];
  static BREAKS = [new ReloadBreak("새로고침"), new SuddenBreak("갑자기 꺼짐"), new SuddenBreak("늦게 끊김", { dropMs: 9000 }), new LineBreak("인터넷 끊김", { dropMs: 800 }),
    new GraphicsBreak("3D 꺼짐"), new NewTabBreak("새 탭에서 코드"), new BrowserBreak("크롬 껐다 켬"), new LeaveBreak("직접 나가기")];
  static ROLES = [["H", "팀장"], ["M", "팀원"]];

  constructor(query) {
    this.only = query.get("only"); this.lane = Number(query.get("lane")) || 0; this.lanes = Number(query.get("lanes")) || 1;
    this.lines = {}; this.seats = {}; this.results = []; this.dropDelay = 200; this.poking = false; this.holdReady = false; this.done = false;
  }
  shelfOf(who) { return this.lane + who + ":"; }
  static get server() { return firebase.database(); }
  get H() { return this.seats.H; }
  get M() { return this.seats.M; }
  get O() { return this.seats.O; }
  nickOf(who) { return ReturnLab.NICKS[who]; }
  sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
  say(text) { document.getElementById("now").textContent = text; }
  tree(path) { return path.split("/").reduce((node, key) => (node && typeof node === "object" ? node[key] : null), window.__fbTree()); }

  promise(lineId, path, value) { (this.lines[lineId] = this.lines[lineId] || {})[path] = value; }
  forget(lineId, path) { if (this.lines[lineId]) delete this.lines[lineId][path]; }
  lineClosed(lineId) {
    const drops = this.lines[lineId] || {};
    delete this.lines[lineId];
    setTimeout(() => Object.keys(drops).forEach((path) => ReturnLab.server.ref(path).set(drops[path])), this.dropDelay);
  }

  clearTab(who) { Object.keys(sessionStorage).filter((key) => key.startsWith(this.shelfOf(who))).forEach((key) => sessionStorage.removeItem(key)); }
  clearDevice(who) { this.clearTab(who); Object.keys(localStorage).filter((key) => key.startsWith(this.shelfOf(who))).forEach((key) => localStorage.removeItem(key)); }

  async until(label, test, timeoutMs = 30000) {
    const end = performance.now() + timeoutMs;
    for (;;) {
      let value = false;
      try { value = test(); } catch (error) { value = false; }
      if (value) return value;
      if (performance.now() > end) throw new Error("기다리다 끝남: " + label);
      await this.sleep(100);
    }
  }

  async setUp(stage) {
    Object.values(this.seats).forEach((seat) => seat.close());
    this.seats = {}; this.dropDelay = 200; this.holdReady = false;
    await this.sleep(700);
    this.lines = {};
    ReturnLab.server.ref("").set({});
    Object.keys(ReturnLab.NICKS).forEach((who) => {
      this.clearDevice(who);
      localStorage.setItem(this.shelfOf(who) + "portal_profile_v1", JSON.stringify({ nick: this.nickOf(who) }));
      this.seats[who] = new LabSeat(this, who);
    });
    for (const seat of Object.values(this.seats)) await seat.ready();
    await stage.prepare(this);
  }
  async makeParties() {
    this.H.services.randomMatch.open();
    this.O.services.randomMatch.open();
    await this.until("팀 대기실 만들기", () => this.H.party && this.O.party && this.H.party.code && this.H.party.members().length === 1);
    this.partyCode = this.H.party.code;
    this.M.typeCode(this.partyCode);
    await this.until("친구 입장", () => this.H.party.members().length === 2 && this.M.party && this.M.party.members().length === 2);
    this.H.party.setBots(1); this.O.party.setBots(2);
    await this.sleep(300);
  }

  async openPlainRoom(mateTeam) {
    this.H.session.createRoom();
    await this.until("방 만들기", () => this.H.session.room && this.H.session.players[this.H.id]);
    this.roomCode = this.H.session.room.code;
    for (const seat of [this.M, this.O]) { seat.typeCode(this.roomCode); await this.until("방 입장", () => seat.session.room && seat.session.players[seat.id]); }
    if (mateTeam === "spec") this.M.element("btnSpec").click();
    await this.until("자리", () => this.H.session.players[this.M.id].team === mateTeam);
    await this.sleep(400);
    this.plainTeams = { H: this.H.session.players[this.H.id].team, M: mateTeam };
  }

  async search(seat) {
    await this.until("매칭 단추", () => !seat.window.document.querySelector(".mk-match").disabled);
    seat.window.document.querySelector(".mk-match").click();
    await this.until("찾는 중 표시", () => !!seat.party.searching() || !!seat.session.room);
  }
  room() { return this.tree(ReturnLab.ROOMS + "/" + this.roomCode); }
  async matched() {
    await this.search(this.H);
    await this.search(this.O);
    await this.until("매칭", () => [this.H, this.M, this.O].every((seat) => seat.session.room && seat.session.players[seat.id] && seat.flow.ticket()), 60000);
    this.roomCode = this.H.session.room.code;
    this.team = this.H.session.players[this.H.id].team;
    this.firstIds = { H: this.H.id, M: this.M.id };
  }
  async toRoom(status) {
    await this.matched();
    await this.until("방 상태 " + status, () => this.room().status === status, 90000);
    if (status !== "lobby") await this.sleep(status === "playing" ? 1500 : 700);
  }
  async toPicked() { await this.toRoom("draft"); await this.until("다 고름", () => this.H.services.draft.draftDone(this.room().draft), 60000); }
  async finish() {
    const other = this.team === "blue" ? "red" : "blue";
    ReturnLab.server.ref(ReturnLab.ROOMS + "/" + this.roomCode).update({ winner: this.team, final: { [this.team]: 3, [other]: 1, reason: "검사" }, endedAt: Date.now(), status: "ended" });
  }
  async toResult() { await this.toRoom("playing"); await this.finish(); await this.sleep(700); }

  poke() {
    if (!this.poking) return;
    Object.values(this.seats).forEach((seat) => { try { seat.playDraft(this.holdReady); } catch (error) { /* 다시 여는 중인 화면 */ } });
  }

  // 돌아온 학생이 있어야 할 곳과 그 뒤 기록을 본다. 틀린 점을 글로 돌려준다.
  async check(stage, way, who) {
    const wrong = [], seat = this.seats[who], mate = this.seats[who === "H" ? "M" : "H"];
    const expect = async (label, test, ms = 12000) => { try { await this.until(label, test, ms); return true; } catch (error) { wrong.push(label); return false; } };
    if (way instanceof LeaveBreak) {
      await this.sleep(3000);
      if (seat.session.room) wrong.push("직접 나갔는데 방으로 끌려감");
      return wrong;
    }
    if (stage instanceof PlainRoomStage) { await this.checkPlainRoom(expect, seat, who); return wrong; }
    if (!stage.inMatch) { await this.checkParty(expect, seat, mate, wrong); return wrong; }
    if (stage.name !== "결과") {
      const seated = await expect("원래 방의 원래 팀 자리로 못 돌아감", () => {
        const me = seat.session.room && seat.session.room.code === this.roomCode && seat.session.players[seat.id];
        return !!me && me.team === this.team;
      });
      if (!seated) { wrong.push("(지금 화면 " + seat.screen + ", 안내 \"" + seat.message() + "\")"); return wrong; }
      await expect("화면이 방 상태와 다름", () => ({ lobby: "lobby", draft: "draft" }[this.room().status] || "game") === seat.screen);
      if (this.room().status === "lobby") await expect("매칭 화면(VS)이 안 뜸", () => !seat.element("versusCurtain").hidden, 3000);
      await expect("경기가 시작되지 않음", () => ["countdown", "playing"].indexOf(this.room().status) >= 0, 90000);
      await expect("경기 명단에 없음", () => { const mine = this.room().roster[seat.id]; return mine && !mine.ai && mine.team === this.team; }, 3000);
      const twins = Object.values(this.room().roster || {}).filter((entry) => entry.n === this.nickOf(who)).length;
      if (twins !== 1) wrong.push("명단에 같은 학생이 " + twins + "명");
      await expect("경기 상태가 안 됨", () => this.room().status === "playing", 15000);
      await this.sleep(1500);
      await this.finish();
      await expect("결과 화면이 안 나옴", () => !seat.element("endOv").hidden && seat.screen === "game");
    }
    await this.sleep(6000);
    this.checkRecords(wrong, who);
    this.checkRecords(wrong, who === "H" ? "M" : "H");
    [mate, seat].forEach((one) => { if (one.session.room) one.element("btnLeaveEnd").click(); });
    await this.checkParty(expect, seat, mate, wrong);
    return wrong;
  }
  async checkPlainRoom(expect, seat, who) {
    const good = await expect("방으로 못 돌아감", () => seat.screen === "lobby" && seat.session.room && seat.session.room.code === this.roomCode && !!seat.session.players[seat.id]);
    if (!good) return;
    await this.sleep(this.dropDelay > 5000 ? 5000 : 500);
    await expect("원래 팀이 아님", () => this.room().players[seat.id].team === this.plainTeams[who]);
    await expect("세 명이 아님", () => { const names = Object.values(this.room().players).map((player) => player.nickname).sort(); return names.length === 3 && new Set(names).size === 3; });
    await expect("방장이 없음", () => !!this.room().players[this.room().hostPlayerId]);
  }
  async checkParty(expect, seat, mate, wrong) {
    const good = await expect("팀 대기실로 못 돌아감", () => seat.screen === "party" && seat.party && seat.party.code === this.partyCode);
    if (!good) { wrong.push("(지금 화면 " + seat.screen + ", 방 " + (seat.session.room ? seat.session.room.code + " " + seat.session.room.status : "없음") + ", 안내 \"" + seat.message() + "\")"); return; }
    await expect("팀 대기실에 둘이 함께 있지 않음", () => { const people = Object.values(this.tree(seat.flow.paths.parties + "/" + this.partyCode + "/members") || {}).map((member) => member.nick).sort(); return people.length === 2 && people[0] !== people[1]; });
    await expect("친구 화면이 팀 대기실이 아님", () => mate.screen === "party");
    await expect("팀장이 없음", () => { const record = this.tree(seat.flow.paths.parties + "/" + this.partyCode); return !!record.members[record.leaderId]; });
  }
  checkRecords(wrong, who) {
    const user = this.tree("users/uid" + who) || {}, name = who === "H" ? "팀장" : "팀원";
    const recent = Object.values((user.recent || {}).teambattle || {});
    if (recent.length !== 1) wrong.push(name + " 전적 " + recent.length + "건");
    else if (recent[0].r !== 1) wrong.push(name + " 이긴 판이 패배로 남음");
    const streak = (user.streak || {}).teambattle || {};
    if (streak.n !== 1 || streak.p) wrong.push(name + " 연승 " + JSON.stringify(streak));
  }

  cases() {
    const list = [];
    ReturnLab.STAGES.forEach((stage) => ReturnLab.BREAKS.forEach((way) => ReturnLab.ROLES.forEach(([who, role]) => list.push({ stage, way, who, name: stage.name + " · " + way.name + " · " + role }))));
    return list;
  }
  async runCase({ stage, way, who, name }) {
    const started = performance.now();
    let wrong;
    try {
      this.say(name + " … 준비");
      await this.setUp(stage);
      this.holdReady = stage.holdReady; this.poking = true;
      await stage.reach(this);
      this.say(name + " … 튕김");
      await way.run(this.seats[who]);
      this.holdReady = false;
      this.say(name + " … 확인");
      wrong = await this.check(stage, way, who);
    } catch (error) { wrong = ["검사 멈춤: " + error.message]; }
    this.poking = false;
    const errors = Object.values(this.seats).reduce((all, seat) => { try { return all.concat(seat.student.errors); } catch (error) { return all; } }, []);
    this.results.push({ name, wrong, errors: errors.slice(0, 3), seconds: Math.round((performance.now() - started) / 1000) });
    this.show();
  }
  show() {
    const failed = this.results.filter((result) => result.wrong.length).length;
    document.getElementById("table").textContent = "통과 " + (this.results.length - failed) + " / 실패 " + failed + "\n" +
      this.results.map((result) => (result.wrong.length ? "✗ " : "○ ") + result.name + (result.wrong.length ? " — " + result.wrong.join(", ") : "") + (result.errors.length ? "  [오류 " + result.errors.join(" | ") + "]" : "") + " (" + result.seconds + "초)").join("\n");
  }
  async run() {
    setInterval(() => this.poke(), 300);
    const asked = this.cases().filter((item) => !this.only || this.only.split(",").some((word) => word.split("+").every((part) => item.name.indexOf(part) >= 0)));
    for (const one of asked.filter((item, index) => index % this.lanes === this.lane)) await this.runCase(one);
    this.done = true; this.say("끝");
  }
}

// ?lanes=3 이면 같은 화면을 세 줄로 겹쳐 검사를 나눠 돈다(숨은 탭은 시계가 느려져서 탭으로는 나누지 않는다).
class ReturnLabLanes {
  constructor(count) {
    this.frames = Array.from({ length: count }, (_, lane) => {
      const frame = document.createElement("iframe");
      frame.src = ".claude/return-lab.html" + location.search + "&lane=" + lane;
      frame.style.cssText = "width:100%;height:320px;border:0";
      document.body.appendChild(frame);
      return frame;
    });
  }
  get labs() { return this.frames.map((frame) => frame.contentWindow.returnLab); }
  get done() { return this.labs.every((lab) => lab && lab.done); }
  get results() { return this.labs.reduce((all, lab) => all.concat(lab ? lab.results : []), []); }
}

const labQuery = new URLSearchParams(location.search);
if (Number(labQuery.get("lanes")) > 1 && !labQuery.has("lane")) window.returnLab = new ReturnLabLanes(Number(labQuery.get("lanes")));
else { window.returnLab = new ReturnLab(labQuery); if (window.returnLab.only !== "none") window.returnLab.run(); }
