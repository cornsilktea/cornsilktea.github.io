/* 시험용 자동 조작: 요원은 임무를 하고, 감별사는 가까운 로봇을 따라가 때린다 */
window.Driver = class {
  constructor(game, opt = {}) { this.g = game; this.opt = opt; this.path = []; this.log = []; this.max = 0; game.stage.input.direction = () => this.dir(); this.timer = setInterval(() => this.think(), 60); }
  get r() { return this.g.runner; }
  dir() {
    const r = this.r; if (!r || !r.pilot || r.link.time() < 0) return -1;
    const p = r.pilot.pose; if (this.hold) return -1;
    while (this.path.length && Math.hypot(this.path[0].x - p.x, this.path[0].z - p.z) < 0.35) this.path.shift();
    return this.path.length ? r.stageDir ? 0 : this.near(this.path[0].x - p.x, this.path[0].z - p.z) : -1;
  }
  near(x, z) { const a = Math.atan2(x, z); return ((Math.round(a / (Math.PI / 8)) % 16) + 16) % 16; }
  go(to) { const r = this.r, p = r.pilot.pose; this.path = r.match.field.groundAt(r.link.time()).navigator.route({ x: p.x, z: p.z }, to, null, null) || []; }
  think() {
    const r = this.r; if (!r || !r.pilot || r.ended) return; const t = r.link.time(); if (t < 0) return;
    const agent = r.pilot.goal !== undefined;
    if (agent) {
      if (!r.pilot.alive || r.pilot.handover) return;
      const st = r.match.map.stations[r.pilot.goal], m = r.stage.hud.mini;
      const cmd = window.eval("FaCommandPlan").activeAt(r.match.commands, t); if (cmd && this.opt.obey !== false && t > cmd.at + 0.5) { this.hold = false; if (this.gathered !== cmd.index) { this.gathered = cmd.index; this.go(r.match.map.plazaSpot(r.pilot.random)); } return; }
      if (m.open) { this.hold = true; const g = m.game; const k = m.kind; if (k === 0 || (k === 1 && Math.abs(g.needle() - 0.5) < 0.1) || (k === 2 && Math.abs(g.radius() - g.targetRadius) < 0.08)) r.act(); return; }
      if (r.pilot.workingSince < 0 && this.hold) this.hold = false;
      if (!st) return;
      const spot = this.spot && this.spotGoal === r.pilot.goal ? this.spot : (this.spotGoal = r.pilot.goal, this.spot = r.match.map.workSpot(st, r.pilot.random));
      if (r.pilot.atGoal()) { this.path = []; if (this.opt.work !== false) { this.hold = true; r.act(); } }
      else if (!this.path.length) this.go(spot);
    } else {
      if (!this.path.length || Math.random() < 0.02) { const b = r.match.bodies[Math.floor(Math.random() * 30)]; const p = r.match.pose(b.slot, t); this.go({ x: p.x, z: p.z }); }
      if (r.pilot.ring >= 0 && Math.random() < 0.05) { const before = r.pilot.swings; r.act(); if (r.pilot.swings > before) this.log.push(+t.toFixed(1)); }
    }
  }
};

window.errs = () => [...new Set(__errors)].slice(0, 5);
window.until = (test, ms) => new Promise((r) => { const t0 = performance.now(), i = setInterval(() => { let ok = false; try { ok = test(); } catch (e) { ok = false; } if (ok || performance.now() - t0 > ms) { clearInterval(i); r(ok); } }, 30); });
