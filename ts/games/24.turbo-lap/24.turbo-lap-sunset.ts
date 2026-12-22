interface TurboDaylight {
  at: number;
  elevation: number;
  dusk: number;
  sunColor: number;
  sunPower: number;
  skyLight: number;
  groundLight: number;
  ambient: number;
  reflection: number;
  fog: number;
}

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
  static readonly HOURS: readonly TurboDaylight[] = [
    { at: 0, elevation: 58, dusk: 0, sunColor: 0xFFF2DF, sunPower: 3.0, skyLight: 0xD8E8FF, groundLight: 0x6F7350, ambient: 0.45, reflection: 0.9, fog: 0xBCD0E4 },
    { at: 0.46, elevation: 44, dusk: 0.04, sunColor: 0xFFEFD6, sunPower: 3.0, skyLight: 0xD8E8FF, groundLight: 0x6F7350, ambient: 0.45, reflection: 0.88, fog: 0xBCD0E4 },
    { at: 0.62, elevation: 27, dusk: 0.3, sunColor: 0xFFD9A0, sunPower: 2.9, skyLight: 0xD6DCF2, groundLight: 0x756A4C, ambient: 0.6, reflection: 0.75, fog: 0xCFC9CC },
    { at: 0.78, elevation: 14, dusk: 0.68, sunColor: 0xFFB56A, sunPower: 2.6, skyLight: 0xCDBFE0, groundLight: 0x7A5C48, ambient: 1.0, reflection: 0.52, fog: 0xD8AE9C },
    { at: 0.9, elevation: 6.5, dusk: 0.9, sunColor: 0xFF9750, sunPower: 2.3, skyLight: 0xC4A8D6, groundLight: 0x7C5046, ambient: 1.3, reflection: 0.4, fog: 0xD6937C },
    { at: 1, elevation: 2.3, dusk: 1, sunColor: 0xFF8440, sunPower: 2.1, skyLight: 0xBE9CCF, groundLight: 0x7A4844, ambient: 1.4, reflection: 0.34, fog: 0xCB8070 }
  ];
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
  private readonly later: Three<"Color">;

  constructor(private readonly three: ThreeModule) {
    this.shadowDirection = new three.Vector3(); this.later = new three.Color();
    this.sunColor = new three.Color(); this.skyLight = new three.Color(); this.groundLight = new three.Color(); this.fog = new three.Color();
    this.uniforms = { sunDirection: { value: new three.Vector3() }, dusk: { value: 0 }, skyPicture: { value: null }, dayHaze: { value: new three.Color(0xBCD0E4) } };
    this.settle(0);
  }

  glideTo(phase: number, dt: number): void { this.settle(this.phase + (phase - this.phase) * Math.min(1, dt * TurboSunset.GLIDE_PER_SEC)); }

  settle(phase: number): void {
    const now = this.phase = Math.max(0, Math.min(1, phase)), hours = TurboSunset.HOURS;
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
