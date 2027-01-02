/* 48번 시험용 자동 조작: 사람 자리를 봇 머리로 움직인다. 누름은 사람과 똑같이 통신 창구로 보낸다 */
window.PropDriver = class {
  constructor(win) {
    this.game = win.__boot.game;
    this.way = { x: 0, z: 0 };
    this.goal = null;
    this.game.stage.input.direction = () => this.direction();
    this.timer = setInterval(() => this.think(), 150);
  }

  stop() { clearInterval(this.timer); this.game.stage.input.direction = () => ({ x: 0, z: 0 }); }

  direction() {
    const runner = this.game.runner;
    if (!runner || !this.path || !this.path.length) return { x: 0, z: 0 };
    const at = runner.match.poseOf(runner.me);
    while (this.path.length && Math.hypot(this.path[0].x - at.x, this.path[0].z - at.z) < 0.4) this.path.shift();
    return this.path.length ? { x: this.path[0].x - at.x, z: this.path[0].z - at.z } : { x: 0, z: 0 };
  }

  go(to) { const runner = this.game.runner, at = runner.match.poseOf(runner.me); this.path = new (window.eval("PhNavigator"))(runner.match.ground).route({ x: at.x, z: at.z }, to, runner.me.body) || []; }

  think() {
    const runner = this.game.runner;
    if (!runner || runner.spectating || runner.ended || runner.link.time() < 0 || !runner.me.alive) return;
    const { match } = runner, me = runner.me, at = match.poseOf(me);
    if (me.role === "hunter") {
      if (!this.path || !this.path.length) { const body = match.bodies[Math.floor(Math.random() * match.bodies.length)]; this.go(body.pose); }
      if (Math.random() < 0.06) runner.act();
      return;
    }
    const star = match.stars.slice().sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
    if (!star) { if (Math.random() < 0.05) runner.act(); return; }
    if (this.goal !== star) { this.goal = star; this.go(star); }
    if (Math.hypot(star.x - at.x, star.z - at.z) < 1.3) this.path = [];
    else if (!this.path.length) this.go(star);
  }
};
