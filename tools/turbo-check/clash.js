class TurboVoxels {
  constructor(size) { this.size = size; this.cells = new Map(); }
  key(x, y, z) { const s = this.size; return (Math.floor(x / s) + 8192) * 268435456 + (Math.floor(y / s) + 512) * 16384 + Math.floor(z / s) + 8192; }
  put(x, y, z, owner) { const key = this.key(x, y, z); if (!this.cells.has(key)) this.cells.set(key, owner); }
  at(x, y, z) { return this.cells.get(this.key(x, y, z)); }
}

class TurboClash {
  static STEP_M = 0.4;
  static GROUND_FLAT = 0.6;

  constructor(course) { this.course = course; this.group = TL.scene.children.find(child => child.userData.forest); this.points = TL.S; this.beds = new Map(); this.points.forEach((s, at) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const key = this.bed(s.p.x + a * 10, s.p.z + b * 10); if (!this.beds.has(key)) this.beds.set(key, []); this.beds.get(key).push(at); } }); this.group.updateMatrixWorld(true); }

  bed(x, z) { return Math.floor(x / 10) * 10000 + Math.floor(z / 10); }

  static looks(material) { return [material.map && material.map.uuid, material.color && material.color.getHexString(), material.vertexColors, material.side].join(); }

  static label(material, names) { const own = [].concat(material)[0]; return names.get(own) || names.get(TurboClash.looks(own)) || "이름없음"; }

  names(materials) { const names = new Map(); Object.keys(materials || {}).forEach(name => [].concat(materials[name]).forEach(m => { if (!m || !m.isMaterial) return; names.set(m, name); if (!names.has(TurboClash.looks(m))) names.set(TurboClash.looks(m), name); })); return names; }

  *triangles(mesh) {
    const { index, attributes: { position } } = mesh.geometry, count = index ? index.count : position.count, vector = mesh.position.clone(), place = mesh.matrixWorld.clone(), own = mesh.matrixWorld.clone();
    for (let copy = 0; copy < (mesh.isInstancedMesh ? mesh.count : 1); copy++) {
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(copy, own); place.multiplyMatrices(mesh.matrixWorld, own); }
      const seen = new Float32Array(position.count * 3); for (let k = 0; k < position.count; k++) { vector.fromBufferAttribute(position, k).applyMatrix4(place); seen[k * 3] = vector.x; seen[k * 3 + 1] = vector.y; seen[k * 3 + 2] = vector.z; }
      for (let k = 0; k < count; k += 3) yield [0, 1, 2].map(n => { const at = (index ? index.getX(k + n) : k + n) * 3; return [seen[at], seen[at + 1], seen[at + 2]]; });
    }
  }

  static samples([a, b, c], step, use) {
    const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), n = Math.min(400, Math.max(1, Math.ceil(Math.max(far(a, b), far(b, c), far(a, c)) / step)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; use(a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v); }
  }

  nearRoad(triangle, reach) {
    const xs = triangle.map(p => p[0]), zs = triangle.map(p => p[2]), x0 = Math.min(...xs) - reach, x1 = Math.max(...xs) + reach, z0 = Math.min(...zs) - reach, z1 = Math.max(...zs) + reach;
    for (let x = x0; x < x1 + 10; x += 10) for (let z = z0; z < z1 + 10; z += 10) if (this.beds.has(this.bed(x, z))) return true;
    return false;
  }

  onRoad(x, y, z) {
    let best, near = 400; (this.beds.get(this.bed(x, z)) || []).forEach(at => { const s = this.points[at]; const dx = s.p.x - x, dz = s.p.z - z, d = dx * dx + dz * dz; if (d < near && Math.abs(s.p.y - y) < 6) { near = d; best = { s, at }; } });
    if (!best) return undefined; const across = (x - best.s.p.x) * best.s.n.x + (z - best.s.p.z) * best.s.n.z; return { across: Math.abs(across), high: y - best.s.p.y, lim: best.s.lim, at: best.at };
  }

  corridor(names, skip) {
    const found = {};
    this.group.traverse(mesh => {
      if (!mesh.isMesh || !mesh.visible || mesh.geometry.attributes.position.count > 400000) return; const name = TurboClash.label(mesh.material, names); if (skip.includes(name)) return;
      for (const triangle of this.triangles(mesh)) {
        if (!this.nearRoad(triangle, 9)) continue;
        TurboClash.samples(triangle, 1, (x, y, z) => { const road = this.onRoad(x, y, z); if (!road || road.high < TurboClash.GROUND_FLAT || road.high > 3.6 || road.across > (road.lim || 7) + 0.9) return; const entry = found[name] = found[name] || { count: 0, first: [] }; entry.count++; if (entry.first.length < 4 && entry.first.every(spot => Math.abs(spot[0] - road.at) > 12)) entry.first.push([road.at, +road.across.toFixed(1), +road.high.toFixed(1)]); });
      }
    });
    return found;
  }

  trees(names, skip) {
    const { trees, kinds } = this.group.userData.forest, solid = new TurboVoxels(TurboClash.STEP_M), near = new Map(), room = (x, z) => Math.floor(x / 14) + "," + Math.floor(z / 14);
    trees.forEach(tree => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) near.set(room(tree.x + a * 14, tree.z + b * 14), true); });
    this.group.traverse(mesh => {
      if (!mesh.isMesh) return; const name = TurboClash.label(mesh.material, names); if (skip.includes(name)) return;
      for (const triangle of this.triangles(mesh)) { if (!triangle.some(p => near.has(room(p[0], p[2]))) && Math.hypot(triangle[0][0] - triangle[1][0], triangle[0][2] - triangle[1][2]) < 12) continue; TurboClash.samples(triangle, TurboClash.STEP_M * 0.9, (x, y, z) => { if (near.has(room(x, z))) solid.put(x, y, z, name); }); }
    });
    const report = {}; let clean = 0;
    trees.forEach(tree => {
      const { foliage, trunk } = kinds[tree.kind], hits = {}, vector = this.group.position.clone();
      [foliage, trunk].forEach(shape => { const { position } = shape.attributes; for (let k = 0; k + 2 < position.count; k += 3) { const corner = [0, 1, 2].map(n => { vector.fromBufferAttribute(position, shape.index ? shape.index.getX(k + n) : k + n).applyMatrix4(tree.matrix); return [vector.x, vector.y, vector.z]; }); TurboClash.samples(corner, 0.5, (x, y, z) => { const owner = solid.at(x, y, z); if (owner) hits[owner] = (hits[owner] || 0) + 1; }); } });
      if (!Object.keys(hits).length) { clean++; return; }
      Object.keys(hits).forEach(owner => { const entry = report[owner] = report[owner] || { trees: 0, spots: [] }; entry.trees++; if (entry.spots.length < 5) entry.spots.push([tree.kind, Math.round(tree.x), Math.round(tree.y), Math.round(tree.z), hits[owner]]); });
    });
    return { 나무: trees.length, 깨끗: clean, 겹침: report };
  }
}
