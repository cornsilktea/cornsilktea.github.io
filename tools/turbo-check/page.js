class TurboSeed {
  static install() {
    const unseeded = Math.random; localStorage.removeItem("turbolap_course_v1");
    TurboSeed.reset(); Error.stackTraceLimit = 3;
    Math.random = () => TurboSeed.askedByThree() ? unseeded() : TurboSeed.next();
  }
  static askedByThree() { return (new Error().stack.split("\n")[3] || "").includes("three.module"); }
  static reset() { TurboSeed.state = 20261222; }
  static next() { let t = TurboSeed.state = (TurboSeed.state + 0x6D2B79F5) | 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
}

class TurboHash {
  constructor() { this.value = 2166136261; }
  add(input) { const text = String(input); for (let i = 0; i < text.length; i++) this.value = Math.imul(this.value ^ text.charCodeAt(i), 16777619); return this; }
  numbers(list) { for (let i = 0; i < list.length; i++) this.value = Math.imul(this.value ^ Math.round(list[i] * 1000), 16777619); return this; }
  toString() { return (this.value >>> 0).toString(16); }
}

class TurboCheck {
  static COURSES = ["seoul", "singapore", "hongkong", "hawaii", "japan", "china"];
  static DYNAMIC = 35048;
  static IMAGE_WAIT_MS = 2500;
  static WATCHED = ["type", "transparent", "opacity", "side", "metalness", "roughness", "envMapIntensity", "emissiveIntensity", "alphaTest", "depthWrite", "vertexColors", "blending"];
  static ready() { return typeof TL !== "undefined" && TL.carFactory.model("porscheblue").ready; }

  material(hash, material) {
    [].concat(material).forEach(m => {
      TurboCheck.WATCHED.forEach(name => hash.add(name + m[name]));
      ["color", "emissive"].forEach(name => { if (m[name]) hash.add(m[name].getHexString()); });
      ["map", "normalMap", "emissiveMap", "alphaMap", "roughnessMap"].forEach(name => { const t = m[name]; hash.add(name + (t ? [t.wrapS, t.repeat.x, t.repeat.y, t.colorSpace, t.anisotropy].join() : "-")); if (t && t.image && t.image.getContext && t.image.width) hash.numbers(t.image.getContext("2d").getImageData(0, 0, t.image.width, t.image.height).data); });
    });
  }

  async scene(course) {
    TurboSeed.reset(); TL.setTrack(course);
    await new Promise(resolve => setTimeout(resolve, TurboCheck.IMAGE_WAIT_MS));
    const group = TL.scene.children.find(child => child.userData.forest), shape = new TurboHash(), look = new TurboHash(), done = new Set(), S = TL.S;
    let meshes = 0, triangles = 0;
    group.updateMatrixWorld(true);
    group.traverse(o => {
      shape.add(o.type).numbers(o.matrixWorld.elements);
      if (!o.isMesh || (o.isInstancedMesh && o.instanceMatrix.usage === TurboCheck.DYNAMIC)) return;
      meshes++; const g = o.geometry; triangles += (g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) / 3 * (o.isInstancedMesh ? o.count : 1);
      if (!done.has(g)) { done.add(g); Object.keys(g.attributes).forEach(name => shape.add(name).numbers(g.attributes[name].array)); if (g.index) shape.numbers(g.index.array); }
      if (o.isInstancedMesh) { shape.numbers(o.instanceMatrix.array); if (o.instanceColor) shape.numbers(o.instanceColor.array); }
      look.add([o.castShadow, o.receiveShadow, o.frustumCulled, o.renderOrder].join());
      if (!done.has(o.material)) { done.add(o.material); this.material(look, o.material); }
    });
    const line = new TurboHash(); S.forEach(s => line.numbers([s.p.x, s.p.y, s.p.z, s.n.x, s.n.z, s.lim || 0]));
    return { 조각: meshes, 삼각형: Math.round(triangles), 모양: String(shape), 재질: String(look), 길: String(line) };
  }

  looks(course) { const seen = new Map(); TL.scene.children.find(child => child.userData.forest).traverse(o => [].concat(o.material || []).forEach(m => { if (seen.has(m)) return; const hash = new TurboHash(); this.material(hash, m); seen.set(m, String(hash) + ":" + (m.map && m.map.image && m.map.image.width) + ":" + (m.map && m.map.image && !!m.map.image.getContext) + ":" + m.color.getHexString() + ":" + m.metalness + ":" + m.roughness); })); return [...seen.values()]; }

  static async all() { window.requestAnimationFrame = () => 0; await new Promise(resolve => setTimeout(resolve, 200)); const check = new TurboCheck(), out = {}; for (const course of TurboCheck.COURSES) out[course] = await check.scene(course); return out; }
}

TurboSeed.install();
