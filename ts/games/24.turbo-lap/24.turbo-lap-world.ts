interface TurboAtmosphere { near: number; far: number; camFar: number; paved: boolean; night?: boolean; day?: TurboDayPlan; nightAir?: { near: number; far: number } }

interface TurboLighting { name: string; onePerMaterial: boolean; under(work: () => void): void }

interface TurboNightScreen { render(dt: number): void; resize(width: number, height: number, pixelRatio: number): void; target(): Three<"WebGLRenderTarget"> | null }

interface TurboWorldParts {
  manager: Three<"LoadingManager">;
  textures: TurboTextureKit;
  grass: Three<"Material">;
  tabletLook: boolean;
  sunset: TurboSunset;
  loadHdr(url: string, done: (texture: Three<"DataTexture">) => void, failed: (error: unknown) => void): void;
  nightScreen(size: Three<"Vector2">): TurboNightScreen;
  retry(name: string, attempt: (fail: () => void) => void): void;
  nightChanged(on: boolean): void;
}

class TurboStage {
  static readonly EXPOSURE = 0.95;
  static readonly MIN_PIXEL_RATIO = 0.75;
  static readonly TOUCH_PIXEL_RATIO = 1.25;
  static readonly PHONE_PIXEL_RATIO = 2;
  static readonly PHONE_PIXELS = 1600000;
  static readonly IPHONE_MIN_PIXEL_RATIO = 1.5;
  readonly renderer: Three<"WebGLRenderer">;
  readonly view: HTMLCanvasElement;
  readonly smooth = SmoothScreen.start();
  readonly scene: Three<"Scene">;
  readonly camera: Three<"PerspectiveCamera">;
  static readonly MODEST_GPU = /intel|iris|uhd|radeon\(tm\) graphics|radeon graphics|swiftshader|basic render/i;
  static readonly TABLET_LOOK_GPU = /apple/i;
  static readonly MODEST_PIXELS = 2100000;
  static readonly DESKTOP_PIXELS = 3700000;
  static readonly DESKTOP_PIXEL_RATIO = 2;
  static readonly SOFT_EDGE = { start: "#if defined( SHADOWMAP_TYPE_PCF )", end: "#elif defined( SHADOWMAP_TYPE_PCF_SOFT )" };
  static readonly SHADOW_TAPS = [[0, 0], [-0.9, -0.4], [0.4, -0.9], [0.9, 0.4], [-0.4, 0.9]];
  readonly modest: boolean;
  readonly tabletLook: boolean;
  private sharpness = 1;

  constructor(private readonly three: ThreeModule, readonly touch: boolean) {
    this.tabletLook = touch || TurboStage.gpuNamed(TurboStage.TABLET_LOOK_GPU);
    this.renderer = this.makeRenderer({ antialias: !this.tabletLook, powerPreference: "high-performance", ...(this.smooth ? { canvas: this.smooth.surface } : {}) });
    this.view = this.smooth ? this.smooth.view : this.renderer.domElement;
    this.modest = this.tabletLook || this.sharesMemoryGpu();
    if (this.modest) this.readShadowsLightly();
    if (this.tabletLook) this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TurboStage.touchPixelRatio()));
    else this.fitPixels(window.innerWidth, window.innerHeight);
    this.view.id = "gl";
    document.body.insertBefore(this.view, document.body.firstChild);
    this.scene = new three.Scene();
    this.camera = new three.PerspectiveCamera(62, 1, 0.5, 1700);
  }

  makeRenderer(options: ConstructorParameters<ThreeModule["WebGLRenderer"]>[0]): Three<"WebGLRenderer"> {
    const renderer = new this.three.WebGLRenderer(options);
    renderer.outputColorSpace = this.three.SRGBColorSpace; renderer.toneMapping = this.three.ACESFilmicToneMapping; renderer.toneMappingExposure = TurboStage.EXPOSURE;
    return renderer;
  }

  private readShadowsLightly(): void {
    const chunks = this.three.ShaderChunk, name = "shadowmap_pars_fragment", whole = chunks[name], from = whole.indexOf(TurboStage.SOFT_EDGE.start), to = whole.indexOf(TurboStage.SOFT_EDGE.end);
    if (from < 0 || to < from) return;
    const taps = TurboStage.SHADOW_TAPS.map(([x, y]) => "texture2DCompare( shadowMap, shadowCoord.xy + texel * vec2( " + x.toFixed(2) + ", " + y.toFixed(2) + " ), shadowCoord.z )");
    chunks[name] = whole.slice(0, from) + TurboStage.SOFT_EDGE.start + "\n vec2 texel = shadowRadius / shadowMapSize;\n shadow = ( " + taps.join(" + ") + " ) / " + taps.length.toFixed(1) + ";\n" + whole.slice(to);
  }

  private static gpuNamed(pattern: RegExp): boolean {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return false;
    const info = gl.getExtension("WEBGL_debug_renderer_info"), named = !!info && pattern.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)));
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    return named;
  }

  private sharesMemoryGpu(): boolean {
    const gl = this.renderer.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info");
    return !!info && TurboStage.MODEST_GPU.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)));
  }

  private static touchPixelRatio(): number {
    if (!PhoneScreen.isPhone()) return TurboStage.TOUCH_PIXEL_RATIO;
    return Math.min(TurboStage.PHONE_PIXEL_RATIO, Math.sqrt(TurboStage.PHONE_PIXELS / (screen.width * screen.height)));
  }

  get shownSize(): { width: number; height: number } {
    return PhoneScreen.sizeOf(this.view);
  }

  fitPixels(width: number, height: number): void {
    if (this.tabletLook) return;
    const budget = Math.sqrt((this.modest ? TurboStage.MODEST_PIXELS : TurboStage.DESKTOP_PIXELS) / Math.max(1, width * height));
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TurboStage.DESKTOP_PIXEL_RATIO, budget) * this.sharpness);
  }

  sharpen(sharpness: number): void { this.sharpness = sharpness; }

  lowerResolution(): boolean {
    const ratio = this.renderer.getPixelRatio();
    const lowest = /iPhone/.test(navigator.userAgent) ? TurboStage.IPHONE_MIN_PIXEL_RATIO : TurboStage.MIN_PIXEL_RATIO;
    if (ratio <= lowest) return false;
    this.renderer.setPixelRatio(Math.max(lowest, ratio - 0.25));
    return true;
  }
}

class TurboDesktopQuality {
  static readonly SLOW_SEC = 0.022;
  static readonly SLOW_LIMIT = 30;
  static readonly PAUSE_SEC = 0.25;
  static readonly SHARPNESS_STEP = 0.1;
  static readonly MIN_SHARPNESS = 0.7;
  static readonly CAPPED_SEC = 1 / 30;
  static readonly CAPPED_SLACK_SEC = 0.003;
  static readonly CAPPED_SHARE = 0.85;
  private sharpness = 1;
  private slowFrames = 0;
  private seenFrames = 0;
  private cappedFrames = 0;
  private settled = false;

  constructor(private readonly stage: TurboStage, private readonly refit: () => void, private readonly isPlaying: () => boolean, private readonly effects: (() => boolean)[]) {}

  restore(): void {}

  update(frameSec: number): void {
    if (this.settled || !this.isPlaying() || frameSec > TurboDesktopQuality.PAUSE_SEC) return;
    this.seenFrames++;
    if (Math.abs(frameSec - TurboDesktopQuality.CAPPED_SEC) < TurboDesktopQuality.CAPPED_SLACK_SEC) this.cappedFrames++;
    if (frameSec > TurboDesktopQuality.SLOW_SEC) this.slowFrames++;
    else if (this.slowFrames > 0) this.slowFrames--;
    if (this.slowFrames <= TurboDesktopQuality.SLOW_LIMIT) return;
    const capped = this.cappedFrames / this.seenFrames > TurboDesktopQuality.CAPPED_SHARE;
    this.slowFrames = this.seenFrames = this.cappedFrames = 0;
    this.lighten(capped);
  }

  private lighten(capped: boolean): void {
    if (this.sharpness > TurboDesktopQuality.MIN_SHARPNESS + 0.001) this.show(this.sharpness - TurboDesktopQuality.SHARPNESS_STEP);
    else if (capped) { this.settled = true; this.show(1); }
    else this.settled = !this.effects.some(turnOff => turnOff());
  }

  private show(sharpness: number): void { this.sharpness = sharpness; this.stage.sharpen(sharpness); this.refit(); }
}

class TurboSun {
  static readonly BOX = 36;
  static readonly DISTANCE = 150;
  readonly light: Three<"DirectionalLight">;
  readonly direction: Three<"Vector3">;
  readonly fixed: Three<"Vector3">;
  private readonly right: Three<"Vector3">;
  private readonly up: Three<"Vector3">;
  private readonly at: Three<"Vector3">;
  private readonly skyward: Three<"Vector3">;
  private readonly texel: number;
  private night = false;
  private casting = true;

  constructor(three: ThreeModule, scene: Three<"Scene">, mapSize: number) {
    const box = TurboSun.BOX;
    this.direction = new three.Vector3(0.45, 0.75, 0.35).normalize();
    this.fixed = this.direction.clone();
    this.right = new three.Vector3(); this.up = new three.Vector3(); this.at = new three.Vector3(); this.skyward = new three.Vector3(0, 1, 0);
    this.texel = box * 2 / mapSize;
    this.light = new three.DirectionalLight(0xFFF2DF, 3.0);
    this.light.castShadow = true; this.light.shadow.mapSize.set(mapSize, mapSize);
    Object.assign(this.light.shadow.camera, { left: -box, right: box, top: box, bottom: -box, near: 1, far: 320 });
    this.light.shadow.bias = -0.0004; this.light.shadow.normalBias = 0.04;
    scene.add(this.light); scene.add(this.light.target);
  }

  setSunset(sunset: TurboSunset): void { this.direction.copy(sunset.shadowDirection); this.light.color.copy(sunset.sunColor); this.light.intensity = sunset.sunPower; }

  setNight(on: boolean): void { this.direction.copy(this.fixed); this.light.color.setHex(on ? 0x9DB2FF : 0xFFF2DF); this.light.intensity = on ? 0.45 : 3.0; this.night = on; this.cast(this.casting); }

  get casts(): boolean { return this.casting; }

  cast(on: boolean): void { this.casting = on; this.light.castShadow = on && !this.night; }

  follow(x: number, y: number, z: number): void {
    this.right.crossVectors(this.skyward, this.direction).normalize(); this.up.crossVectors(this.direction, this.right);
    this.at.set(x, y, z);
    const a = this.snap(this.at.dot(this.right)), b = this.snap(this.at.dot(this.up)), c = this.at.dot(this.direction);
    this.at.copy(this.right).multiplyScalar(a).addScaledVector(this.up, b).addScaledVector(this.direction, c);
    this.light.target.position.copy(this.at);
    this.light.position.copy(this.at).addScaledVector(this.direction, TurboSun.DISTANCE);
  }

  private snap(value: number): number { return Math.round(value / this.texel) * this.texel; }
}

class TurboNightLights {
  readonly headlight: Three<"SpotLight">;
  readonly around: Three<"PointLight">;

  constructor(three: ThreeModule, scene: Three<"Scene">, private readonly tabletLook: boolean) {
    this.headlight = new three.SpotLight(0xFFF1DC, 90, 90, 0.42, 0.55, 1.1);
    this.around = new three.PointLight(0xFFF4E6, 40, 16, 1.6);
    this.headlight.visible = this.around.visible = false;
    scene.add(this.headlight); scene.add(this.headlight.target); scene.add(this.around);
  }

  turn(on: boolean): void { this.headlight.visible = on; this.around.visible = on && !this.tabletLook; }

  follow(x: number, y: number, z: number, h: number): void {
    const fx = -Math.sin(h), fz = -Math.cos(h);
    this.headlight.position.set(x + fx * 1.5, y + 1.6, z + fz * 1.5);
    this.headlight.target.position.set(x + fx * 30, y - 0.5, z + fz * 30); this.headlight.target.updateMatrixWorld();
    this.around.position.set(x + fx * 2.5, y + 4.5, z + fz * 2.5);
  }
}

class TurboWorld {
  static readonly ATMOSPHERE: Record<string, TurboAtmosphere> = {
    hawaii: { near: 600, far: 6500, camFar: 9000, paved: true, day: TurboDayPlans.HAWAII },
    china: { near: 600, far: 6500, camFar: 9000, paved: true, day: TurboDayPlans.CHINA, nightAir: { near: 220, far: 2300 } },
    japan: { near: 600, far: 6500, camFar: 9000, paved: true, day: TurboDayPlans.JAPAN, nightAir: { near: 220, far: 2300 } },
    seoul: { near: 350, far: 3300, camFar: 4200, paved: true },
    hongkong: { near: 260, far: 2600, camFar: 4200, paved: true, night: true },
    singapore: { near: 330, far: 2700, camFar: 3600, paved: false }
  };
  static readonly PLAIN: TurboAtmosphere = { near: 280, far: 1600, camFar: 1700, paved: false };
  readonly sun: TurboSun;
  night = false;
  private air: TurboAtmosphere = TurboWorld.PLAIN;
  private readonly dome: TurboSunsetDome;
  bloom: boolean;
  private readonly fog: Three<"Fog">;
  private readonly hemisphere: Three<"HemisphereLight">;
  private readonly ground: Three<"Mesh">;
  private readonly nightFog: Three<"Color">;
  private nightLights: TurboNightLights | null = null;
  private nightScreen: TurboNightScreen | null = null;
  private nightSky: Three<"Texture"> | null = null;
  private daySky: Three<"Texture"> | null = null;
  private dayFog: Three<"Color"> | null = null;
  private hdr: Three<"DataTexture"> | null = null;
  private waitingForHdr: ((hdr: Three<"DataTexture">) => void)[] = [];

  constructor(private readonly three: ThreeModule, private readonly stage: TurboStage, private readonly parts: TurboWorldParts) {
    const { scene, renderer } = stage;
    this.bloom = !parts.tabletLook;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = stage.modest ? three.PCFShadowMap : three.PCFSoftShadowMap;
    scene.background = new three.Color(0xA9C6E2);
    scene.fog = this.fog = new three.Fog(0xC9D9E8, 280, 1600);
    this.nightFog = new three.Color(0x1A2238);
    this.hemisphere = new three.HemisphereLight(0xD8E8FF, 0x55703F, 0.45); scene.add(this.hemisphere);
    this.sun = new TurboSun(three, scene, stage.modest ? 1024 : 2048);
    this.ground = new three.Mesh(new three.PlaneGeometry(9000, 9000), parts.grass);
    this.ground.rotation.x = -Math.PI / 2; this.ground.position.y = -0.05; this.ground.receiveShadow = true; scene.add(this.ground);
    this.dome = new TurboSunsetDome(three, parts.sunset); scene.add(this.dome.mesh);
    this.loadSkyLight();
    this.loadSkyPicture();
  }

  get nightTarget(): Three<"WebGLRenderTarget"> | null { return this.night && this.nightScreen ? this.nightScreen.target() : null; }

  showCourse(key: string): void {
    const air = this.air = TurboWorld.ATMOSPHERE[key] || TurboWorld.PLAIN;
    this.stage.camera.far = air.camFar;
    this.ground.visible = !air.paved;
    this.stage.camera.updateProjectionMatrix();
    if (air.day) this.parts.sunset.follow(air.day);
    if (this.turnsNight) this.prepareNight();
    this.turnSky(!!air.night);
  }

  passDay(progress: number, dt: number): void {
    const day = this.air.day;
    if (!day) return;
    this.parts.sunset.glideTo(progress, dt);
    const night = progress >= day.nightFrom;
    if (night !== this.night) this.turnSky(night);
    if (!night) this.wearSunset();
  }

  underOtherSky(work: () => void): void {
    if (!this.turnsNight) return;
    const night = this.night;
    this.turnSky(!night); work(); this.turnSky(night);
  }

  underPlainSun(work: () => void): void {
    if (this.mayDropShadows) this.underSky(false, () => { this.sun.cast(false); work(); this.sun.cast(true); });
  }

  lightings(): TurboLighting[] {
    const sky = (night: boolean) => ({ name: night ? "night" : "day", onePerMaterial: false, under: (work: () => void) => this.underSky(night, work) });
    const plain = { name: "plain", onePerMaterial: true, under: (work: () => void) => this.underPlainSun(work) };
    return (this.turnsNight ? [sky(false), sky(true)] : [sky(this.night)]).concat(this.mayDropShadows ? plain : []);
  }

  private underSky(night: boolean, work: () => void): void { if (this.night === night) work(); else this.underOtherSky(work); }

  peek(): void {
    const { renderer, scene, camera } = this.stage, target = this.bloom ? this.nightTarget : null;
    renderer.setRenderTarget(target as Parameters<typeof renderer.setRenderTarget>[0]); renderer.setScissorTest(!target); renderer.setScissor(0, 0, 8, 8);
    renderer.render(scene, camera);
    renderer.setScissorTest(false); renderer.setRenderTarget(null);
  }

  private get mayDropShadows(): boolean { return this.stage.modest && this.sun.casts && (!this.night || this.turnsNight); }

  private get turnsNight(): boolean { return !!this.air.day && this.air.day.nightFrom < 1; }

  private get evening(): boolean { return !!this.air.day && !this.night; }

  private turnSky(night: boolean): void {
    const reach = night && this.air.nightAir || this.air;
    this.fog.near = reach.near; this.fog.far = reach.far;
    this.setNight(night);
    this.dome.turn(this.evening);
    if (!this.evening) return;
    this.stage.scene.background = null;
    this.wearSunset();
  }

  private wearSunset(): void {
    const sunset = this.parts.sunset;
    this.sun.setSunset(sunset); this.fog.color.copy(sunset.fog);
    this.hemisphere.color.copy(sunset.skyLight); this.hemisphere.groundColor.copy(sunset.groundLight); this.hemisphere.intensity = sunset.ambient;
    this.stage.scene.environmentIntensity = sunset.reflection;
  }

  lightCar(x: number, y: number, z: number, h: number): void {
    this.sun.follow(x, y, z);
    if (this.night && this.nightLights) this.nightLights.follow(x, y, z, h);
  }

  show(dt: number): void {
    this.render(dt);
    this.stage.smooth?.present();
  }

  render(dt: number): void {
    if (this.night && this.bloom && this.nightScreen) this.nightScreen.render(dt);
    else this.stage.renderer.render(this.stage.scene, this.stage.camera);
  }

  resize(width: number, height: number): void {
    this.stage.fitPixels(width, height); this.stage.renderer.setSize(width, height, false); this.stage.camera.aspect = width / height; this.stage.camera.updateProjectionMatrix();
    if (this.nightScreen) this.nightScreen.resize(width, height, this.stage.renderer.getPixelRatio());
  }

  dropShadows(): boolean {
    const had = this.sun.casts;
    this.sun.cast(false);
    return had;
  }

  dropBloom(): boolean { const had = this.bloom; this.bloom = false; return had; }

  whenHdr(use: (hdr: Three<"DataTexture">) => void): void { if (this.hdr) use(this.hdr); else this.waitingForHdr.push(use); }

  environmentFor(renderer: Three<"WebGLRenderer">, hdr: Three<"DataTexture">): Three<"Texture"> {
    const generator = new this.three.PMREMGenerator(renderer), texture = generator.fromEquirectangular(hdr).texture;
    generator.dispose();
    return texture;
  }

  relight(): void { if (this.hdr) this.stage.scene.environment = this.environmentFor(this.stage.renderer, this.hdr); }

  private setNight(on: boolean): void {
    const { scene, renderer } = this.stage;
    this.night = on;
    if (on) this.prepareNight();
    scene.background = on ? this.nightSky : this.daySky || scene.background;
    this.fog.color.copy(on ? this.nightFog : this.dayFog || this.fog.color);
    this.hemisphere.color.setHex(on ? 0x6479B0 : 0xD8E8FF); this.hemisphere.groundColor.setHex(on ? 0x2A2630 : 0x55703F); this.hemisphere.intensity = on ? 0.55 : 0.45;
    this.sun.setNight(on);
    scene.environmentIntensity = this.environmentStrength();
    renderer.toneMappingExposure = on ? 0.9 : TurboStage.EXPOSURE;
    if (this.nightLights) this.nightLights.turn(on);
    this.parts.nightChanged(on);
  }

  private environmentStrength(): number { return this.evening ? this.parts.sunset.reflection : this.night ? 0.12 : 0.9; }

  private prepareNight(): void {
    if (this.nightScreen) return;
    const size = new this.three.Vector2(); this.stage.renderer.getSize(size);
    this.nightScreen = this.parts.nightScreen(size);
    this.nightScreen.resize(size.x, size.y, this.stage.renderer.getPixelRatio());
    this.nightLights = new TurboNightLights(this.three, this.stage.scene, this.parts.tabletLook);
    this.nightSky = this.paintNightSky();
  }

  private paintNightSky(): Three<"Texture"> {
    const texture = this.parts.textures.canvas(2048, 1024, (c, w, h) => {
      const sky = c.createLinearGradient(0, 0, 0, h);
      [[0, "#02040C"], [0.36, "#08112A"], [0.49, "#2A2F52"], [0.53, "#4A3A4E"], [0.6, "#10131E"], [1, "#05060A"]].forEach(([at, color]) => sky.addColorStop(at as number, color as string));
      c.fillStyle = sky; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { const y = Math.pow(Math.random(), 1.6) * h * 0.46; c.fillStyle = "rgba(255,255,255," + TurboGroundFx.between(0.15, 0.8).toFixed(2) + ")"; c.fillRect(TurboGroundFx.between(0, w), y, 1, 1); }
      const moon = c.createRadialGradient(w * 0.62, h * 0.2, 2, w * 0.62, h * 0.2, 26);
      moon.addColorStop(0, "#FFFBEA"); moon.addColorStop(0.45, "#FFF3C8"); moon.addColorStop(1, "rgba(255,243,200,0)");
      c.fillStyle = moon; c.beginPath(); c.arc(w * 0.62, h * 0.2, 26, 0, Math.PI * 2); c.fill();
    });
    return this.asSky(texture);
  }

  private asSky<Sky extends Three<"Texture">>(texture: Sky): Sky { texture.mapping = this.three.EquirectangularReflectionMapping; texture.colorSpace = this.three.SRGBColorSpace; texture.generateMipmaps = false; texture.minFilter = this.three.LinearFilter; return texture; }

  private loadSkyLight(): void {
    this.parts.retry("sky_1k.hdr", fail => this.parts.loadHdr(TurboTextureKit.DIRECTORY + "sky_1k.hdr", hdr => {
      hdr.mapping = this.three.EquirectangularReflectionMapping;
      this.sun.fixed.copy(this.brightestDirection(hdr));
      if (!this.evening) this.sun.direction.copy(this.sun.fixed);
      this.hdr = hdr;
      this.stage.scene.environment = this.environmentFor(this.stage.renderer, hdr); this.stage.scene.environmentIntensity = this.environmentStrength();
      this.waitingForHdr.forEach(use => use(hdr)); this.waitingForHdr = [];
    }, error => { console.warn("[turbolap] 하늘 HDRI를 못 불러옴:", error); fail(); }));
  }

  private loadSkyPicture(): void {
    this.parts.retry("sky.jpg?v=2", fail => new this.three.TextureLoader(this.parts.manager).load(TurboTextureKit.DIRECTORY + "sky.jpg?v=2", texture => {
      this.daySky = this.asSky(texture); this.dayFog = this.horizonColor(texture.image as HTMLImageElement);
      this.parts.sunset.uniforms.skyPicture.value = texture;
      if (!this.night && !this.evening) { this.stage.scene.background = texture; this.fog.color.copy(this.dayFog); }
    }, undefined, () => { console.warn("[turbolap] 하늘 배경을 못 불러옴"); fail(); }));
  }

  private brightestDirection(texture: Three<"DataTexture">): Three<"Vector3"> {
    const { data, width, height } = texture.image as unknown as { data: Uint16Array | Float32Array; width: number; height: number };
    const read = data instanceof Uint16Array ? (at: number) => this.three.DataUtils.fromHalfFloat(data[at]) : (at: number) => data[at];
    let best = -1, bx = 0, by = 0;
    for (let y = 0; y < height / 2; y++) for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4, light = read(at) + read(at + 1);
      if (light > best) { best = light; bx = x; by = y; }
    }
    const lat = (0.5 - (by + 0.5) / height) * Math.PI, lon = ((bx + 0.5) / width - 0.5) * Math.PI * 2;
    return new this.three.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)).normalize();
  }

  private horizonColor(image: HTMLImageElement): Three<"Color"> {
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 64;
    const context = canvas.getContext("2d")!; context.drawImage(image, 0, 0, 64, 64);
    const row = context.getImageData(0, 30, 64, 1).data, sum = [0, 0, 0];
    for (let i = 0; i < row.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += row[i + k];
    return new this.three.Color().setRGB(sum[0] / 64 / 255, sum[1] / 64 / 255, sum[2] / 64 / 255, this.three.SRGBColorSpace);
  }
}
