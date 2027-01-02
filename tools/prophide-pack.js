/* 48번 가구·장식 모델(assets/kaykit/prophide 의 gltf·bin·png)을 props.glb 하나로 묶는다. node tools/prophide-pack.js
   묶음 안의 모델 이름은 최상위 노드의 extras.model("dungeon/pillar" 처럼)에 있다. 이미 배포한 뒤 다시 묶으면 48.prop-views.ts 의 PROPS 주소 ?v= 를 올린다 */
const fs = require("fs"), path = require("path");

class PropPack {
  constructor(root) {
    this.root = root;
    this.chunks = [];
    this.size = 0;
    this.images = new Map();
    this.json = { asset: { version: "2.0", generator: "prophide-pack" }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], textures: [], images: [], samplers: [], accessors: [], bufferViews: [], buffers: [] };
  }

  files() { return fs.readdirSync(this.root, { withFileTypes: true }).filter((one) => one.isDirectory()).flatMap((dir) => fs.readdirSync(path.join(this.root, dir.name)).filter((name) => name.endsWith(".gltf")).map((name) => dir.name + "/" + name.slice(0, -5))); }

  bytes(data, extra = {}) {
    const pad = (4 - data.length % 4) % 4;
    this.json.bufferViews.push(Object.assign({ buffer: 0, byteOffset: this.size, byteLength: data.length }, extra));
    this.chunks.push(data, Buffer.alloc(pad));
    this.size += data.length + pad;
    return this.json.bufferViews.length - 1;
  }

  image(file) {
    if (!this.images.has(file)) { this.json.images.push({ name: path.basename(file, ".png"), mimeType: "image/png", bufferView: this.bytes(fs.readFileSync(file)) }); this.images.set(file, this.json.images.length - 1); }
    return this.images.get(file);
  }

  add(name) {
    const file = path.join(this.root, name + ".gltf"), from = JSON.parse(fs.readFileSync(file, "utf8")), folder = path.dirname(file), out = this.json, base = { node: out.nodes.length, mesh: out.meshes.length, material: out.materials.length, texture: out.textures.length, sampler: out.samplers.length, accessor: out.accessors.length };
    const buffers = from.buffers.map((buffer) => fs.readFileSync(path.join(folder, decodeURIComponent(buffer.uri))));
    const views = from.bufferViews.map((view) => { const start = view.byteOffset || 0, kept = { target: view.target }; if (view.byteStride) kept.byteStride = view.byteStride; return this.bytes(buffers[view.buffer].subarray(start, start + view.byteLength), kept); });
    from.accessors.forEach((one) => out.accessors.push(Object.assign({}, one, { bufferView: views[one.bufferView] })));
    (from.samplers || []).forEach((one) => out.samplers.push(one));
    (from.textures || []).forEach((one) => out.textures.push(Object.assign({}, one, { source: this.image(path.join(folder, decodeURIComponent(from.images[one.source].uri))) }, one.sampler === undefined ? {} : { sampler: base.sampler + one.sampler })));
    (from.materials || []).forEach((one) => out.materials.push(this.shift(one, base.texture)));
    from.meshes.forEach((mesh) => out.meshes.push(Object.assign({}, mesh, { primitives: mesh.primitives.map((one) => Object.assign({}, one, { indices: base.accessor + one.indices, material: base.material + one.material, attributes: Object.fromEntries(Object.entries(one.attributes).map(([key, value]) => [key, base.accessor + value])) })) })));
    from.nodes.forEach((node) => out.nodes.push(Object.assign({}, node, node.mesh === undefined ? {} : { mesh: base.mesh + node.mesh }, node.children ? { children: node.children.map((child) => base.node + child) } : {})));
    out.nodes.push({ name: name.replace("/", "_"), extras: { model: name }, children: from.scenes[from.scene || 0].nodes.map((node) => base.node + node) });
    out.scenes[0].nodes.push(out.nodes.length - 1);
  }

  shift(material, by) {
    const copy = JSON.parse(JSON.stringify(material)), walk = (value, key) => { if (!value || typeof value !== "object") return; if (/Texture$/.test(key)) value.index += by; Object.entries(value).forEach(([name, child]) => walk(child, name)); };
    walk(copy, "");
    return copy;
  }

  write(file) {
    const names = this.files();
    names.forEach((name) => this.add(name));
    if (!this.json.samplers.length) delete this.json.samplers;
    this.json.buffers.push({ byteLength: this.size });
    const text = Buffer.from(JSON.stringify(this.json)), head = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]), body = Buffer.concat(this.chunks), chunk = (data, kind) => { const lead = Buffer.alloc(8); lead.writeUInt32LE(data.length, 0); lead.write(kind, 4, "latin1"); return Buffer.concat([lead, data]); };
    const rest = Buffer.concat([chunk(head, "JSON"), chunk(body, "BIN\0")]), lead = Buffer.alloc(12);
    lead.write("glTF", 0, "latin1"); lead.writeUInt32LE(2, 4); lead.writeUInt32LE(12 + rest.length, 8);
    fs.writeFileSync(file, Buffer.concat([lead, rest]));
    console.log(names.length + "개 모델 · 그림 " + this.images.size + "장 · " + Math.round((12 + rest.length) / 1024) + "KB → " + file);
  }
}

new PropPack("assets/kaykit/prophide").write("assets/kaykit/prophide/props.glb");
