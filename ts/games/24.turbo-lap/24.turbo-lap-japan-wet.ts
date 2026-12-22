interface TurboMirrorSpot { center: TurboPoint; shot: Three<"WebGLCubeRenderTarget"> }

class TurboWetMirror {
  static readonly SHOTS = 9;
  static readonly SIZE = 128;
  static readonly EYE_M = 2.6;
  static readonly ROOM_M = 34;
  static readonly RANGE = { from: 0.639, to: 1.02 };
  private readonly spots: TurboMirrorSpot[];
  private readonly surfaces: Three<"Mesh">[] = [];
  private readonly clock = { value: 0 };
  private readonly ripples: Three<"Texture">;
  private readonly calm = { value: 0 };
  private readonly sheltered: TurboObject[] = [];
  private taken = false;

  constructor(private readonly three: ThreeModule, tex: TurboTextureKit, private readonly line: TurboCourseLine) {
    const { SHOTS, SIZE, RANGE } = TurboWetMirror; this.ripples = TurboIslandSea.choppyNormal(tex);
    this.spots = Array.from({ length: SHOTS }, (_, k) => {
      const center = this.line.edgeAt(this.indexOf(RANGE.from + (RANGE.to - RANGE.from) * k / (SHOTS - 1)), 0, TurboWetMirror.EYE_M), shot = new three.WebGLCubeRenderTarget(SIZE, { type: three.HalfFloatType, generateMipmaps: true, minFilter: three.LinearMipmapLinearFilter });
      return { center, shot };
    });
  }

  addTo(group: TurboObject): void {
    const half = this.line.width / 2 - 0.05;
    for (let k = 0; k < this.spots.length - 1; k++) { const from = this.near(k), to = this.near(k + 1), mesh = new this.three.Mesh(this.strip(from, to, [half, half / 2, 0, -half / 2, -half]), this.material(k, k + 1, false)); this.addSurface(group, mesh); }
    const { x0, x1, z0, z1, level } = TurboJapanPlan.CANAL, last = this.spots.length - 1, water = new this.three.Mesh(this.canal([x0, Math.max(x0 + 1, this.spots[last - 1].center.x), x1], z0 - 1, z1, level), this.material(last - 1, last, true)); this.addSurface(group, water);
    group.add(this.shutter());
  }

  flow(seconds: number): void { this.clock.value = seconds % 3600; }

  keepOut(object: TurboObject): void { this.sheltered.push(object); }

  simplify(on: boolean): void { this.calm.value = on ? 1 : 0; }

  hide(): void { this.surfaces.slice(0, -1).forEach(mesh => { mesh.visible = false; }); }

  private addSurface(group: TurboObject, mesh: Three<"Mesh">): void { mesh.renderOrder = 4; this.surfaces.push(mesh); group.add(mesh); }

  private indexOf(progress: number): number { return Math.min(this.line.count - 1, Math.round(this.line.start + progress * (this.line.finish - this.line.start))); }

  private near(k: number): number { const { from, to } = TurboWetMirror.RANGE; return this.indexOf(from + (to - from) * k / (TurboWetMirror.SHOTS - 1)); }

  private strip(from: number, to: number, offsets: number[]): TurboGeometry {
    const spots: number[] = [], blends: number[] = [], index: number[] = [], across = offsets.length;
    for (let i = from; i <= to; i++) offsets.forEach(off => { const e = this.line.edgeAt(i, off, 0.074); spots.push(e.x, e.y, e.z); blends.push((i - from) / (to - from)); });
    for (let row = 0; row < to - from; row++) for (let k = 0; k < across - 1; k++) { const a = row * across + k, b = a + across; index.push(a, b, a + 1, a + 1, b, b + 1); }
    return this.surface(spots, blends, index);
  }

  private canal(columns: number[], z0: number, z1: number, y: number): TurboGeometry { return this.surface(columns.flatMap(x => [x, y, z0, x, y, z1]), [1, 1, 0, 0, 0, 0], [0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5]); }

  private surface(spots: number[], blends: number[], index: number[]): TurboGeometry {
    const geometry = new this.three.BufferGeometry(); geometry.setAttribute("position", new this.three.Float32BufferAttribute(spots, 3)); geometry.setAttribute("blend", new this.three.Float32BufferAttribute(blends, 1));
    return geometry.setIndex(index);
  }

  private material(a: number, b: number, water: boolean): Three<"ShaderMaterial"> {
    const { three } = this;
    return new three.ShaderMaterial({
      transparent: !water, depthWrite: water, side: three.DoubleSide, blending: water ? three.NormalBlending : three.AdditiveBlending, defines: water ? { CANAL: 1 } : a ? {} : { FIRST: 1 },
      uniforms: { shotA: { value: this.spots[a].shot.texture }, shotB: { value: this.spots[b].shot.texture }, eyeA: { value: this.spots[a].center }, eyeB: { value: this.spots[b].center }, ripples: { value: this.ripples }, clock: this.clock, calm: this.calm },
      vertexShader: `
        attribute float blend;
        varying float vBlend;
        varying vec3 vSpot;
        void main() { vBlend = blend; vSpot = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform samplerCube shotA;
        uniform samplerCube shotB;
        uniform vec3 eyeA;
        uniform vec3 eyeB;
        uniform sampler2D ripples;
        uniform float clock;
        uniform float calm;
        varying float vBlend;
        varying vec3 vSpot;
        vec3 seen(samplerCube shot, vec3 eye, vec3 way, float blur) {
          vec3 from = vSpot - eye; float ahead = dot(from, way), room = ${(TurboWetMirror.ROOM_M ** 2).toFixed(1)};
          float reach = -ahead + sqrt(max(0.0, ahead * ahead - dot(from, from) + max(room, dot(from, from) * 1.2)));
          return min(textureLod(shot, from + way * reach, blur).rgb, vec3(3.0));
        }
        vec3 mirror(vec3 way, float blur) { return mix(seen(shotA, eyeA, way, blur), seen(shotB, eyeB, way, blur), vBlend); }
        void main() {
          vec3 look = vSpot - cameraPosition; float far = length(look); look /= far;
          #ifdef CANAL
            vec2 tilt = (texture2D(ripples, vSpot.xz * 0.05 + vec2(clock * 0.012, clock * 0.008)).xy + texture2D(ripples, vSpot.zx * 0.13 - clock * 0.014).xy - 1.0) * 0.22;
            float pool = 1.0;
          #else
            float patches = texture2D(ripples, vSpot.xz * 0.013).x + (texture2D(ripples, vSpot.zx * 0.047).y - 0.5) * 0.5;
            float pool = smoothstep(0.4, 0.62, patches);
            vec2 tilt = (texture2D(ripples, vSpot.xz * 0.31).xy - 0.5) * mix(0.11, 0.015, pool);
          #endif
          vec3 way = reflect(look, normalize(vec3(tilt.x, 1.0, tilt.y))); way.y = max(0.015, way.y);
          float blur = mix(2.4, 0.6, pool);
          vec3 color;
          if (calm > 0.5) color = vBlend < 0.5 ? seen(shotA, eyeA, way, blur + 0.6) : seen(shotB, eyeB, way, blur + 0.6);
          else color = mirror(way, blur) * 0.6 + mirror(normalize(way * vec3(1.0, 1.9, 1.0)), blur + 0.8) * 0.4;
          float glance = 0.12 + 0.88 * pow(1.0 - clamp(-look.y, 0.0, 1.0), 4.0);
          color *= glance * mix(0.55, 1.0, pool) * exp(-far * 0.004);
          #ifdef CANAL
            color = color * 1.25 + vec3(0.006, 0.012, 0.024);
          #endif
          #ifdef FIRST
            color *= smoothstep(0.0, 0.22, vBlend);
          #endif
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
  }

  private shutter(): Three<"Mesh"> {
    const { three } = this, trigger = new three.Mesh(new three.PlaneGeometry(0.001, 0.001), new three.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); trigger.frustumCulled = false; trigger.renderOrder = -9;
    trigger.onBeforeRender = (renderer, scene) => { if (!this.taken) { this.taken = true; this.shoot(renderer as Three<"WebGLRenderer">, scene as Three<"Scene">); } };
    return trigger;
  }

  private shoot(renderer: Three<"WebGLRenderer">, scene: Three<"Scene">): void {
    const shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; const away = [...this.surfaces, ...this.sheltered].filter(object => object.visible); away.forEach(object => { object.visible = false; });
    this.spots.forEach(({ center, shot }) => { const eye = new this.three.CubeCamera(0.5, 420, shot); eye.position.copy(center); eye.update(renderer, scene); });
    away.forEach(object => { object.visible = true; }); renderer.shadowMap.autoUpdate = shadows;
  }
}
