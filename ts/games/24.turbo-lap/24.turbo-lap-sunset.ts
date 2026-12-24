interface TurboSunsetUniforms {
  [name: string]: { value: unknown };
  sunDirection: { value: Three<"Vector3"> };
  dusk: { value: number };
  skyPicture: { value: Three<"Texture"> | null };
  dayHaze: { value: Three<"Color"> };
}

class TurboSunset {
  static readonly NOON_AZIMUTH = 118 * Math.PI / 180;
  static readonly FINISH_AZIMUTH = 180.5 * Math.PI / 180;
  static readonly PICTURE_SUN_AZIMUTH = 34 * Math.PI / 180;
  static readonly LOWEST_SHADOW = 14 * Math.PI / 180;
  static readonly GLIDE_PER_SEC = 2.4;
  static readonly JUMP = 0.08;
  static readonly SKY_GLSL = `
    uniform vec3 sunDirection;
    uniform float dusk;
    uniform vec3 dayHaze;
    vec3 duskSky(vec3 dir) {
      float height = clamp(dir.y, 0.0, 1.0);
      float facing = dot(normalize(dir.xz + vec2(1e-5)), normalize(sunDirection.xz)) * 0.5 + 0.5;
      vec3 low = mix(vec3(0.46, 0.27, 0.36), vec3(1.0, 0.36, 0.09), facing * facing);
      vec3 middle = mix(vec3(0.23, 0.19, 0.36), vec3(0.78, 0.31, 0.22), facing * facing);
      vec3 high = vec3(0.075, 0.105, 0.27);
      vec3 sky = mix(low, middle, smoothstep(0.0, 0.2, height));
      return mix(sky, high, smoothstep(0.12, 0.72, height));
    }
    vec3 hazeAt(vec3 dir) { return mix(dayHaze, duskSky(vec3(dir.x, 0.02, dir.z)), dusk); }
  `;

  static readonly SKY_GLOW = [3.89, 4.07, 4.5];
  static readonly GROUND_GLOW = [0.5, 0.58, 0.82];
  readonly skyGlow = { value: 0.9 };
  readonly uniforms: TurboSunsetUniforms;
  readonly shadowDirection: Three<"Vector3">;
  readonly sunColor: Three<"Color">;
  readonly skyLight: Three<"Color">;
  readonly groundLight: Three<"Color">;
  readonly fog: Three<"Color">;
  sunPower = 3;
  ambient = 0.45;
  reflection = 0.9;
  private phase = 0;
  private hours = TurboDayPlans.HAWAII.hours;
  private readonly later: Three<"Color">;

  constructor(private readonly three: ThreeModule) {
    this.shadowDirection = new three.Vector3(); this.later = new three.Color();
    this.sunColor = new three.Color(); this.skyLight = new three.Color(); this.groundLight = new three.Color(); this.fog = new three.Color();
    this.uniforms = { sunDirection: { value: new three.Vector3() }, dusk: { value: 0 }, skyPicture: { value: null }, dayHaze: { value: new three.Color(0xBCD0E4) } };
    this.settle(0);
  }

  follow(plan: TurboDayPlan): void { this.hours = plan.hours; this.settle(0); }

  glideTo(phase: number, dt: number): void {
    const away = phase - this.phase, { GLIDE_PER_SEC, JUMP } = TurboSunset;
    this.settle(Math.abs(away) > JUMP ? phase : this.phase + away * Math.min(1, dt * GLIDE_PER_SEC));
  }

  settle(phase: number): void {
    const now = this.phase = Math.max(0, Math.min(1, phase)), hours = this.hours;
    const next = Math.max(1, hours.findIndex(hour => hour.at >= now)), a = hours[next - 1], b = hours[next], k = (now - a.at) / (b.at - a.at);
    const between = (from: number, to: number) => from + (to - from) * k;
    const elevation = between(a.elevation, b.elevation) * Math.PI / 180, azimuth = TurboSunset.NOON_AZIMUTH + (TurboSunset.FINISH_AZIMUTH - TurboSunset.NOON_AZIMUTH) * now;
    this.aim(this.uniforms.sunDirection.value, azimuth, elevation);
    this.aim(this.shadowDirection, azimuth, Math.max(TurboSunset.LOWEST_SHADOW, elevation));
    this.uniforms.dusk.value = between(a.dusk, b.dusk);
    this.sunPower = between(a.sunPower, b.sunPower); this.ambient = between(a.ambient, b.ambient); this.reflection = this.skyGlow.value = between(a.reflection, b.reflection);
    this.blend(this.sunColor, a.sunColor, b.sunColor, k); this.blend(this.skyLight, a.skyLight, b.skyLight, k);
    this.blend(this.groundLight, a.groundLight, b.groundLight, k); this.blend(this.fog, a.fog, b.fog, k);
  }

  private aim(target: Three<"Vector3">, azimuth: number, elevation: number): void { target.set(Math.cos(elevation) * Math.cos(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.sin(azimuth)); }

  private blend(target: Three<"Color">, from: number, to: number, k: number): void { target.setHex(from).lerp(this.later.setHex(to), k); }
}

class TurboSunsetMatte extends TurboMatte {
  protected readonly name = "sunset";

  constructor(three: ThreeModule, private readonly sunset: TurboSunset, keep: ReadonlySet<Three<"Material">>) { super(three, keep); }

  protected light(shader: { fragmentShader: string; uniforms: Record<string, unknown> }): void {
    shader.uniforms.skyGlow = this.sunset.skyGlow;
    shader.fragmentShader = "uniform float skyGlow;\n" + shader.fragmentShader.replace("#include <lights_fragment_begin>",
      "#include <lights_fragment_begin>\n\tirradiance += skyGlow * mix(vec3(" + TurboSunset.GROUND_GLOW + "), vec3(" + TurboSunset.SKY_GLOW + "), pow(0.5 + 0.5 * dot(normal, viewMatrix[1].xyz), 2.0));");
  }
}

class TurboSunsetDome {
  static readonly RADIUS = 1000;
  readonly mesh: Three<"Mesh">;

  constructor(three: ThreeModule, sunset: TurboSunset) {
    const material = new three.ShaderMaterial({
      uniforms: sunset.uniforms, side: three.BackSide, depthWrite: false, toneMapped: false, fog: false,
      vertexShader: `
        varying vec3 vDirection;
        void main() {
          vDirection = position;
          vec4 seen = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
          gl_Position = seen.xyww;
        }`,
      fragmentShader: TurboSunset.SKY_GLSL + `
        uniform sampler2D skyPicture;
        varying vec3 vDirection;
        void main() {
          vec3 dir = normalize(vDirection);
          float around = fract((atan(dir.z, dir.x) - ${(TurboSunset.NOON_AZIMUTH - TurboSunset.PICTURE_SUN_AZIMUTH).toFixed(4)}) / 6.2831853 + 0.5);
          vec3 picture = textureLod(skyPicture, vec2(around, asin(max(dir.y, 0.004)) / 3.1415927 + 0.5), 0.0).rgb;
          float bright = max(picture.r, max(picture.g, picture.b)), pale = min(picture.r, min(picture.g, picture.b)) / max(bright, 0.001);
          float cloud = smoothstep(0.42, 0.9, pale) * smoothstep(0.02, 0.14, dir.y);
          float toSun = max(dot(dir, sunDirection), 0.0);
          vec3 lit = mix(vec3(0.34, 0.2, 0.3), vec3(1.0, 0.42, 0.2), pow(toSun, 3.0) * 0.8 + 0.2) * (0.35 + bright * 0.8);
          vec3 evening = mix(duskSky(dir), lit, cloud * 0.72);
          vec3 color = mix(picture, evening, dusk);
          float ownSun = smoothstep(0.1, 0.5, dusk);
          float halo = pow(toSun, 40.0) * 0.34 + pow(toSun, 420.0) * 0.4;
          color += vec3(1.0, 0.5, 0.18) * halo * ownSun;
          color = mix(color, mix(vec3(1.0, 0.93, 0.74), vec3(1.0, 0.72, 0.34), dusk), smoothstep(0.99925, 0.99945, toSun) * ownSun);
          color = mix(hazeAt(dir), color, smoothstep(0.0, 0.028, dir.y));
          gl_FragColor = vec4(min(color, vec3(1.0)), 1.0);
          #include <colorspace_fragment>
        }`
    });
    this.mesh = new three.Mesh(new three.SphereGeometry(TurboSunsetDome.RADIUS, 32, 20), material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = TurboScenery.DRAW_LAST + 1; this.mesh.visible = false;
  }

  turn(on: boolean): void { this.mesh.visible = on; }
}
