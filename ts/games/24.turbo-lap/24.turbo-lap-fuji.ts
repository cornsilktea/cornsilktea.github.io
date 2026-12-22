class TurboFuji {
  static readonly DIRECTORY = "img/turbo/japan/";
  static readonly BAKE = 2;
  static readonly SHAPE = { radius: 2300, height: 930, rim: 118, curve: 1750, sideCrater: { angle: 1.02, at: 0.33, size: 165 } };
  static readonly RINGS = 60;
  static readonly SIDES = 180;
  static readonly HEIGHT_SCALE = 20;
  static readonly WHOLE_RINGS = 9;
  static readonly FACING = 0.42;
  static readonly HIDDEN_COS = -0.4;
  static readonly GLOW_FROM = [0.2, 0.52, 0.95];
  static readonly ROAD_SIDE = { sunk: 90, fromX: -900, fromZ: -420, fade: 130 };
  static readonly HAZE = { base: 0.36, top: 0.08, high: 480 };

  constructor(private readonly three: ThreeModule, private readonly tex: TurboTextureKit, private readonly sunset: TurboSunset) {}

  static ringAt(ring: number): number { const t = ring / TurboFuji.RINGS; return t * (0.32 + 0.68 * t); }

  build(): Three<"Mesh"> {
    const mesh = new this.three.Mesh(this.geometry(), this.material());
    mesh.position.set(TurboJapanPlan.FUJI.x, TurboJapanPlan.PLAIN - 4, TurboJapanPlan.FUJI.z);
    return mesh;
  }

  private geometry(): TurboGeometry {
    const { RINGS, SIDES, SHAPE, HEIGHT_SCALE } = TurboFuji, text = atob(TurboFujiHeights.RINGS_AND_SIDES), bytes = new Uint8Array(text.length); for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    const heights = new Int16Array(bytes.buffer), positions: number[] = [], uvs: number[] = [], index: number[] = [];
    for (let ring = 0; ring <= RINGS; ring++) for (let side = 0; side <= SIDES; side++) {
      const out = TurboFuji.ringAt(ring), angle = side / SIDES * Math.PI * 2, c = Math.cos(angle) * out, s = Math.sin(angle) * out;
      positions.push(c * SHAPE.radius, heights[ring * SIDES + side % SIDES] / HEIGHT_SCALE - this.sunkAt(c * SHAPE.radius, s * SHAPE.radius), s * SHAPE.radius); uvs.push(c * 0.5 + 0.5, 0.5 - s * 0.5);
    }
    for (let ring = 0; ring < RINGS; ring++) for (let side = 0; side < SIDES; side++) { if (ring > TurboFuji.WHOLE_RINGS && Math.cos(side / SIDES * Math.PI * 2 - TurboFuji.FACING) < TurboFuji.HIDDEN_COS) continue; const a = ring * (SIDES + 1) + side, b = a + SIDES + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
    const geometry = new this.three.BufferGeometry();
    geometry.setAttribute("position", new this.three.Float32BufferAttribute(positions, 3)); geometry.setAttribute("uv", new this.three.Float32BufferAttribute(uvs, 2));
    return geometry.setIndex(index);
  }

  private sunkAt(x: number, z: number): number { const { FUJI } = TurboJapanPlan, { sunk, fromX, fromZ, fade } = TurboFuji.ROAD_SIDE, smooth = TurboIslandLand.smooth; return sunk * smooth(x + FUJI.x, fromX, fromX + fade) * smooth(z + FUJI.z, fromZ, fromZ + fade); }

  private material(): Three<"ShaderMaterial"> {
    const photo = (name: string, color: boolean, plain: string) => this.tex.photo(name + "?v=" + TurboFuji.BAKE, color, plain, TurboFuji.DIRECTORY), { base, top, high } = TurboFuji.HAZE, glow = TurboFuji.GLOW_FROM.map(value => value.toFixed(3)).join();
    return new this.three.ShaderMaterial({
      uniforms: { picture: { value: photo("fuji_color.jpg", true, "#6B6B60") }, bumps: { value: photo("fuji_light.jpg", false, "#80FF80") }, haze: { value: this.sunset.fog }, dusk: this.sunset.uniforms.dusk },
      vertexShader: `
        varying vec2 vUv;
        varying float vHigh;
        void main() { vUv = uv; vHigh = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform sampler2D picture;
        uniform sampler2D bumps;
        uniform vec3 haze;
        uniform float dusk;
        varying vec2 vUv;
        varying float vHigh;
        void main() {
          vec3 normal = normalize(texture2D(bumps, vUv).rgb * 2.0 - 1.0);
          float lit = max(dot(normal, normalize(vec3(${glow}))), 0.0), open = normal.y * 0.5 + 0.5;
          vec3 sunny = mix(vec3(1.0, 0.95, 0.86) * 1.75, vec3(1.0, 0.5, 0.33) * 1.75, dusk), shade = mix(vec3(0.36, 0.45, 0.62), vec3(0.34, 0.3, 0.5), dusk);
          vec3 color = texture2D(picture, vUv).rgb * (sunny * pow(lit, 1.25) + shade * open);
          color = mix(color, haze, mix(${base.toFixed(2)}, ${top.toFixed(2)}, smoothstep(0.0, ${high.toFixed(1)}, vHigh)));
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
  }
}
