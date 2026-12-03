const E = require("./egg-load.js")();

class EggWorld {
  constructor(count, seed, options = {}) {
    this.rules = E.EggScrambleRules;
    this.grid = new E.EggScrambleHexGrid(E.EggScrambleRules.RINGS, E.EggScrambleRules.TILE_RADIUS);
    this.obstacles = new E.EggScrambleObstacles(this.grid);
    this.collision = new E.EggScrambleCollision(this.grid, this.obstacles);
    this.path = new E.EggScrambleHexPath(this.grid, this.obstacles, this.collision);
    const participants = [];
    for (let i = 0; i < count; i++) participants.push({ id: "p" + i, nick: "p" + i, ai: options.allAi !== false, slot: i });
    this.host = { isHost: () => true };
    const drivers = new E.EggScrambleDriverFactory("none", { axis: () => ({ x: 0, z: 0 }) }, this.host, new E.MathRandomSource());
    this.arena = new E.EggScrambleArena(participants, this.grid, this.collision, seed, drivers);
    this.board = new E.EggScrambleBoard(this.arena.ids());
    this.plan = new E.EggScrambleSpawnPlan(seed);
    this.spawner = new E.EggScrambleSpawner(this.grid, this.obstacles, seed);
    this.bounce = new E.EggScrambleBounce(this.collision, seed);
    this.published = 0;
    this.startAt = 1000;
    this.referee = new E.EggScrambleReferee(this.host, this.startAt, this.arena, this.board, this.plan, this.spawner, this.bounce, { publishBoard: () => { this.published++; } });
    this.spawner.placeStart(this.board);
    this.now = this.startAt;
  }

  runner(id) { return this.arena.get(id).runner; }

  situation() { return { now: this.now, board: this.board, arena: this.arena, path: this.path }; }

  tick(dtMs = 16) {
    this.now += dtMs;
    this.arena.all().forEach((c) => c.runner.setCarrying(this.board.carriedBy(c.runner.id) !== null));
    const situation = this.situation();
    this.arena.all().forEach((c) => c.driver.advance(c.runner, dtMs / 1000, situation));
    this.referee.step(this.now);
  }

  stepReferee() {
    this.arena.all().forEach((c) => c.runner.setCarrying(this.board.carriedBy(c.runner.id) !== null));
    this.referee.step(this.now);
  }

  place(id, x, z) {
    const r = this.runner(id);
    r.x = x;
    r.z = z;
  }
}

module.exports = { E, EggWorld };
