type TurboTexture = Three<"Texture">;
type TurboMaterial = Three<"MeshStandardMaterial">;
type TurboMaterialParams = import("three").MeshStandardMaterialParameters;
type TurboDraw = (context: CanvasRenderingContext2D, width: number, height: number) => void;

interface TurboTextureOptions {
  anisotropy: number;
  maxAnisotropy: number;
  manager: Three<"LoadingManager">;
  retry(name: string, manager: Three<"LoadingManager">, attempt: (fail: () => void) => void, giveUp: () => void): void;
}

class TurboRandom {
  static between(low: number, high: number): number { return low + Math.random() * (high - low); }
}

class TurboTextureKit {
  static readonly DIRECTORY = "img/turbo/hq/";

  private readonly redraws: Array<() => void> = [];

  constructor(private readonly three: ThreeModule, private readonly options: TurboTextureOptions) {}

  canvas(w: number, h: number, draw: TurboDraw, repeat?: number[]) {
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    draw(cv.getContext("2d")!, w, h);
    const t = new this.three.CanvasTexture(cv);
    if (repeat) { t.wrapS = t.wrapT = this.three.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    t.anisotropy = Math.min(4, this.options.anisotropy);
    return t;
  }

  worldUvMaterial(params: TurboMaterialParams, tile: number, macro: boolean) {
    const m = new this.three.MeshStandardMaterial(params);
    m.onBeforeCompile = sh => {
      sh.vertexShader = "varying vec2 vMacroUv;\n" + sh.vertexShader.replace("#include <uv_vertex>",
        "#include <uv_vertex>\n\tvec2 worldUv = (modelMatrix * vec4(position, 1.0)).xz / " + tile.toFixed(3) + ";\n" +
        "#ifdef USE_MAP\n\tvMapUv = worldUv;\n#endif\n#ifdef USE_NORMALMAP\n\tvNormalMapUv = worldUv;\n#endif\n#ifdef USE_ROUGHNESSMAP\n\tvRoughnessMapUv = worldUv;\n#endif\n\tvMacroUv = worldUv * 0.0713;");
      if (macro) sh.fragmentShader = "varying vec2 vMacroUv;\n" + sh.fragmentShader.replace("#include <map_fragment>",
        "#include <map_fragment>\n\t{ vec3 macroTex = texture2D(map, vMacroUv).rgb; diffuseColor.rgb *= clamp(0.35 + dot(macroTex, vec3(0.8, 1.6, 0.3)), 0.7, 1.35); }");
    };
    m.customProgramCacheKey = () => "worldUv" + tile + (macro ? "M" : "");
    return m;
  }

  photo(name: string, srgb?: boolean, fallbackColor?: string, dir?: string) {
    let made: TurboTexture | null = null;
    this.options.retry(name, this.options.manager, fail => {
      const loaded = new this.three.TextureLoader(this.options.manager).load((dir || TurboTextureKit.DIRECTORY) + name, got => {
        if (made && got !== made) { made.image = got.image; made.needsUpdate = true; }
      }, undefined, () => { console.warn("[turbolap] 고화질 텍스처를 못 불러옴:", name); fail(); });
      if (!made) made = loaded;
    }, () => {
      const cv = document.createElement("canvas"); cv.width = cv.height = 2;
      const c = cv.getContext("2d")!; c.fillStyle = fallbackColor || "#8080FF"; c.fillRect(0, 0, 2, 2);
      if (made) { made.image = cv; made.needsUpdate = true; }
    });
    const t = made as TurboTexture | null;
    if (!t) throw new Error(name);
    t.wrapS = t.wrapT = this.three.RepeatWrapping; t.anisotropy = Math.min(this.options.anisotropy, this.options.maxAnisotropy);
    if (srgb) t.colorSpace = this.three.SRGBColorSpace;
    return t;
  }

  srgbCanvas(w: number, h: number, draw: TurboDraw, repeat: number[]) { const t = this.canvas(w, h, draw, repeat); t.colorSpace = this.three.SRGBColorSpace; t.anisotropy = this.options.anisotropy; return t; }

  cityCanvas(w: number, h: number, draw: TurboDraw, linear?: boolean) {
    const t = this.canvas(w, h, draw, [1, 1]);
    if (!linear) t.colorSpace = this.three.SRGBColorSpace;
    t.anisotropy = this.options.anisotropy;
    return t;
  }

  scaledCanvas(w: number, h: number, scale: number, draw: TurboDraw, linear?: boolean) { return this.cityCanvas(Math.round(w * scale), Math.round(h * scale), c => { c.scale(scale, scale); draw(c, w, h); }, linear); }

  uploadedOnce(make: () => TurboTexture): TurboTexture {
    const texture = make(), emptied = () => { const canvas = texture.image as HTMLCanvasElement; canvas.width = canvas.height = 1; };
    texture.onUpdate = emptied; this.redraws.push(() => { texture.image = make().image; texture.needsUpdate = true; });
    return texture;
  }

  drawAgain(): void { this.redraws.forEach(redraw => redraw()); }

  heightNormal(w: number, h: number, heightAt: (x: number, y: number) => number, strength: number) {
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const c = cv.getContext("2d")!, img = c.createImageData(w, h), H = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = heightAt(x, y);
    const at = (x: number, y: number) => H[((y + h) % h) * w + ((x + w) % w)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), o = (y * w + x) * 4;
      img.data[o] = (-dx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    const t = new this.three.CanvasTexture(cv); t.wrapS = t.wrapT = this.three.RepeatWrapping; t.anisotropy = this.options.anisotropy;
    return t;
  }

  facadeMaterial(p: TurboMaterialParams, tileU: number, roofHex: number, tileV?: number) {
    const m = new this.three.MeshStandardMaterial(p), roof = new this.three.Color(roofHex), tv = tileV || tileU;
    m.onBeforeCompile = sh => {
      sh.uniforms.facadeRoof = { value: roof };
      sh.vertexShader = "varying float vFacadeRoof;\n" + sh.vertexShader.replace("#include <uv_vertex>",
        "#include <uv_vertex>\n\tmat4 facadeM = modelMatrix;\n#ifdef USE_INSTANCING\n\tfacadeM = modelMatrix * instanceMatrix;\n#endif\n" +
        "\tvec4 facadeW = facadeM * vec4(position, 1.0);\n\tvec3 facadeN = normalize(mat3(facadeM) * normal);\n\tvFacadeRoof = abs(facadeN.y);\n" +
        "\tvec2 facadeT = normalize(vec2(facadeN.z, -facadeN.x) + vec2(1e-5, 0.0));\n" +
        "\tvMapUv = vec2(dot(facadeW.xz, facadeT) / " + tileU.toFixed(2) + ", facadeW.y / " + tv.toFixed(2) + ");\n" +
        "#ifdef USE_NORMALMAP\n\tvNormalMapUv = vMapUv;\n#endif\n#ifdef USE_EMISSIVEMAP\n\tvEmissiveMapUv = vMapUv;\n#endif");
      sh.fragmentShader = "uniform vec3 facadeRoof;\nvarying float vFacadeRoof;\n" + sh.fragmentShader.replace("#include <map_fragment>",
        "#include <map_fragment>\n\tif (vFacadeRoof > 0.5) diffuseColor.rgb = facadeRoof;").replace("#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n\tif (vFacadeRoof > 0.5) totalEmissiveRadiance *= 0.0;");
    };
    m.customProgramCacheKey = () => "facade" + tileU + "_" + tv + "_" + roofHex + (p.emissiveMap ? "E" : "");
    return m;
  }

  plaque(text: string, bg: string, fg: string) {
    return this.cityCanvas(64, 160, (c, w, h) => {
      c.fillStyle = "#6E1F18"; c.fillRect(0, 0, w, h);
      c.fillStyle = bg; c.fillRect(5, 5, w - 10, h - 10);
      c.strokeStyle = fg; c.lineWidth = 2; c.strokeRect(8, 8, w - 16, h - 16);
      c.fillStyle = fg; c.font = "bold 38px serif"; c.textAlign = "center"; c.textBaseline = "middle";
      [...text].forEach((ch, i) => c.fillText(ch, w / 2, 32 + i * 47));
    });
  }

  waterNormal() {
    const k = Math.PI * 2 / 128;
    const t = this.heightNormal(128, 128, (x, y) => Math.sin((x * 2 + y) * k * 3) * 0.5 + Math.sin((x - y * 3) * k * 2) * 0.35 + Math.sin((x * 5 + y * 2) * k) * 0.25 + Math.sin((y * 7 - x) * k) * 0.15, 1.6);
    t.repeat.set(400, 7);
    return t;
  }

  litColor(palette: readonly string[]) { const c = new this.three.Color(palette[(Math.random() * palette.length) | 0]).multiplyScalar(TurboRandom.between(0.45, 1)); return "#" + c.getHexString(); }

  litCells(c: CanvasRenderingContext2D, cols: number, rows: number, w: number, h: number, rect: (x: number, y: number, w: number, h: number) => number[], p: number, palette: readonly string[], rowP?: number) {
    c.fillStyle = "#000"; c.fillRect(0, 0, w, h);
    for (let r = 0; r < rows; r++) {
      const rowOn = rowP === undefined || Math.random() < rowP;
      for (let k = 0; k < cols; k++) {
        if (!rowOn || Math.random() > p) continue;
        const [x, y, rw, rh] = rect(k * w / cols, r * h / rows, w / cols, h / rows);
        c.fillStyle = this.litColor(palette); c.fillRect(x, y, rw, rh);
      }
    }
  }

  readonly FAR_FACADE = { start: 220, blend: 60, nightAmbient: new this.three.Color(0.052, 0.065, 0.116) };

  unlitWhenFar(m: TurboMaterial) {
    const compileFacade = m.onBeforeCompile, facadeKey = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, renderer) => {
      compileFacade(sh, renderer);
      Object.assign(sh.uniforms, { farStart: { value: this.FAR_FACADE.start }, farBlend: { value: this.FAR_FACADE.blend }, farAmbient: { value: this.FAR_FACADE.nightAmbient } });
      sh.vertexShader = "varying float vViewDist;\n" + sh.vertexShader.replace("#include <fog_vertex>", "#include <fog_vertex>\n\tvViewDist = -mvPosition.z;");
      sh.fragmentShader = "uniform float farStart;\nuniform float farBlend;\nuniform vec3 farAmbient;\nvarying float vViewDist;\n" + sh.fragmentShader
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n\tvec3 farLook = diffuseColor.rgb * farAmbient + totalEmissiveRadiance;\n" +
          "\tif (vViewDist > farStart + farBlend) {\n\t\tvec3 outgoingLight = farLook;\n\t\t#include <opaque_fragment>\n\t\t#include <tonemapping_fragment>\n\t\t#include <colorspace_fragment>\n\t\t#include <fog_fragment>\n\t\treturn;\n\t}")
        .replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, farLook, smoothstep(farStart, farStart + farBlend, vViewDist));\n#include <opaque_fragment>");
    };
    m.customProgramCacheKey = () => facadeKey() + "far";
    return m;
  }
}

class TurboPhotoShelf {
  static readonly COLOR = ["facade_glass", "facade_mirror", "facade_office", "facade_concrete", "facade_brick", "night_blinds", "night_dense", "night_grid", "night_brown", "paving", "plaza", "concrete_light", "concrete", "brick", "stone_block"];
  static readonly LANDMARK = ["boc", "ckc", "ifc", "vd", "mbs_glass", "mbs_rear"];
  static readonly NORMAL = ["facade_office", "facade_concrete", "facade_brick", "paving", "plaza", "concrete_light", "concrete", "brick", "stone_block"];
  static readonly EMIT = ["night_blinds", "night_dense", "night_grid", "night_brown"];
  static readonly PREFETCH_DELAY_MS = 4000;
  static readonly DIRECTORY = "img/turbo/real/";
  private readonly files: Record<string, { file: string; srgb: boolean }> = {};
  private readonly loaded: Record<string, TurboTexture> = {};
  private prefetchQueued = false;

  constructor(private readonly textures: TurboTextureKit) {
    TurboPhotoShelf.COLOR.forEach(k => { this.files[k] = { file: k + "_color.jpg", srgb: true }; });
    TurboPhotoShelf.LANDMARK.forEach(k => { this.files["landmark_" + k] = { file: "landmark_" + k + ".jpg", srgb: true }; });
    TurboPhotoShelf.NORMAL.forEach(k => { this.files[k + "N"] = { file: k + "_normal.jpg", srgb: false }; });
    TurboPhotoShelf.EMIT.forEach(k => { this.files[k + "E"] = { file: k + "_emit.jpg", srgb: true }; });
  }
  get(key: string): TurboTexture {
    if (!this.loaded[key]) { const f = this.files[key]; this.loaded[key] = this.textures.photo(f.file, f.srgb, f.srgb ? "#707070" : "#8080FF", TurboPhotoShelf.DIRECTORY); }
    return this.loaded[key];
  }
  prefetchRestLater(): void {
    if (this.prefetchQueued) return;
    this.prefetchQueued = true;
    setTimeout(() => this.prefetchRest(), TurboPhotoShelf.PREFETCH_DELAY_MS);
  }
  private prefetchRest(): void {
    Object.keys(this.files).filter(k => !this.loaded[k]).forEach(k => {
      fetch(TurboPhotoShelf.DIRECTORY + this.files[k].file, { priority: "low" } as RequestInit).catch(() => {});
    });
  }
}

type TurboCurbLook = { readonly blocks: readonly string[]; readonly joint: string; readonly grain: number; readonly mark?: string };

class TurboCurbStones {
  static readonly STEEL: TurboCurbLook = { blocks: ["#7E8790", "#747D86"], joint: "#3F464D", grain: 0.1, mark: "#E8B23A" };
  static readonly CORAL: TurboCurbLook = { blocks: ["#D8CDB4", "#C9BCA0"], joint: "#8A7C64", grain: 0.18 };
  static readonly BASALT: TurboCurbLook = { blocks: ["#5C534D", "#4C4540"], joint: "#241F1C", grain: 0.3 };
  static readonly GRANITE: TurboCurbLook = { blocks: ["#A9ABA6", "#989B95"], joint: "#5C625A", grain: 0.22 };
  static readonly TUNNEL: TurboCurbLook = { blocks: ["#C9CCCB", "#BEC2C1"], joint: "#6B7070", grain: 0.12, mark: "#F2C230" };
  private readonly made = new Map<TurboCurbLook, TurboMaterial>();

  constructor(private readonly three: ThreeModule, private readonly textures: TurboTextureKit, private readonly normalMap: Three<"Texture">) {}

  get(look: TurboCurbLook): TurboMaterial {
    const ready = this.made.get(look); if (ready) return ready;
    const stone = new this.three.MeshStandardMaterial({ map: this.paint(look), normalMap: this.normalMap, normalScale: new this.three.Vector2(0.5, 0.5), roughness: 0.8 });
    this.made.set(look, stone); return stone;
  }

  all(): TurboMaterial[] { return [...this.made.values()]; }

  private paint(look: TurboCurbLook): Three<"Texture"> {
    return this.textures.srgbCanvas(64, 128, (c, w, h) => {
      look.blocks.forEach((hex, k) => { c.fillStyle = hex; c.fillRect(0, k * h / 2, w, h / 2); });
      for (let i = 0; i < 420; i++) { c.fillStyle = (i % 3 ? "rgba(20,18,16," : "rgba(255,255,250,") + TurboRandom.between(0.02, look.grain).toFixed(2) + ")"; c.fillRect(TurboRandom.between(0, w), TurboRandom.between(0, h), TurboRandom.between(1, 4), TurboRandom.between(1, 4)); }
      c.fillStyle = look.joint; look.blocks.forEach((_, k) => c.fillRect(0, k * h / 2, w, 3));
      if (look.mark) { c.fillStyle = look.mark; c.fillRect(w * 0.3, h * 0.2, w * 0.4, h * 0.09); }
    }, [1, 1]);
  }
}

class TurboCommonMaterials {
  readonly curbStones: TurboCurbStones;
  readonly grass: TurboMaterial;
  readonly asphalt: TurboMaterial;
  readonly line: TurboMaterial;
  readonly curb: TurboMaterial;
  readonly checker: TurboMaterial;
  readonly beam: TurboMaterial;
  readonly armco: TurboMaterial;
  readonly post: TurboMaterial;
  readonly pole: TurboMaterial;
  readonly bark: TurboMaterial;
  readonly leaves: TurboMaterial;
  readonly palmLeaves: TurboMaterial;
  readonly real: TurboPhotoShelf;
  endWall: TurboMaterial | null = null;

  constructor(three: ThreeModule, textures: TurboTextureKit) {
    const asphaltNormal = textures.photo("asphalt_normal.jpg");
    this.curbStones = new TurboCurbStones(three, textures, asphaltNormal);
    this.grass = textures.worldUvMaterial({ map: textures.photo("grass_color.jpg", true, "#5E8C3A"), normalMap: textures.photo("grass_normal.jpg"), roughness: 0.95, color: 0xE8F0DC }, 3.4, true);
    this.asphalt = textures.worldUvMaterial({ map: textures.photo("asphalt_color.jpg", true, "#2E3034"), normalMap: asphaltNormal, roughnessMap: textures.photo("asphalt_rough.jpg", false, "#E6E6E6"), roughness: 1, color: new three.Color(2.1, 2.1, 2.15) }, 4.5, false);
    this.line = new three.MeshStandardMaterial({ color: 0xEDEDE8, roughness: 0.7 });
    const curbTex = textures.srgbCanvas(64, 128, (c, w, h) => {
      c.fillStyle = "#C3241E"; c.fillRect(0, 0, w, h / 2);
      c.fillStyle = "#EDEDE7"; c.fillRect(0, h / 2, w, h / 2);
      for (let i = 0; i < 260; i++) { c.fillStyle = "rgba(40,30,25," + TurboRandom.between(0.03, 0.12).toFixed(2) + ")"; c.fillRect(TurboRandom.between(0, w), TurboRandom.between(0, h), TurboRandom.between(1, 3), TurboRandom.between(1, 3)); }
      const edge = c.createLinearGradient(0, 0, w, 0); edge.addColorStop(0, "rgba(0,0,0,0.18)"); edge.addColorStop(0.12, "rgba(0,0,0,0)"); edge.addColorStop(0.88, "rgba(0,0,0,0)"); edge.addColorStop(1, "rgba(0,0,0,0.18)");
      c.fillStyle = edge; c.fillRect(0, 0, w, h);
    }, [1, 1]);
    this.curb = new three.MeshStandardMaterial({ map: curbTex, normalMap: asphaltNormal, normalScale: new three.Vector2(0.35, 0.35), roughness: 0.5 });
    const drawChecks: TurboDraw = (c, w, h) => { const n = 8, s = w / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { c.fillStyle = (x + y) % 2 ? "#1A1A1A" : "#F2F2F2"; c.fillRect(x * s, y * s, s, s); } };
    this.checker = new three.MeshStandardMaterial({ map: textures.srgbCanvas(128, 128, drawChecks, [1, 1]), roughness: 0.65 });
    this.beam = new three.MeshStandardMaterial({ map: textures.srgbCanvas(128, 128, drawChecks, [3.1, 0.25]), roughness: 0.5, metalness: 0.1 });
    this.armco = new three.MeshStandardMaterial({ color: 0xC6CCD4, metalness: 0.85, roughness: 0.3, side: three.DoubleSide });
    this.post = new three.MeshStandardMaterial({ color: 0x80878F, metalness: 0.7, roughness: 0.42 });
    this.pole = new three.MeshStandardMaterial({ color: 0xE6E6E6, metalness: 0.4, roughness: 0.35 });
    this.bark = new three.MeshStandardMaterial({ map: textures.photo("bark_color.jpg", true, "#5A4636"), normalMap: textures.photo("bark_normal.jpg"), roughness: 0.95 });
    const leafMap = textures.photo("leaves_color.jpg", true, "#8FA060"), leafNormal = textures.photo("leaves_normal.jpg");
    leafMap.repeat.set(3, 3); leafNormal.repeat.set(3, 3);
    this.leaves = new three.MeshStandardMaterial({ map: leafMap, normalMap: leafNormal, roughness: 0.88 });
    this.palmLeaves = this.leaves.clone(); this.palmLeaves.side = three.DoubleSide;
    this.real = new TurboPhotoShelf(textures);
  }
}
