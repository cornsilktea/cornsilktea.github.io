type TurboGlowPool = import("three").WebGLRenderTarget<import("three").Texture>;

class TurboSoftGlow implements TurboNightScreen {
  static readonly SHRINK = [4, 12];
  static readonly BRIGHT_FROM = 0.72;
  static readonly STRENGTH = [0.42, 0.5];
  private readonly picture: Three<"Vector2">;
  private readonly corner: Three<"Vector2">;
  private readonly room: Three<"Scene">;
  private readonly eye: Three<"OrthographicCamera">;
  private readonly sheet: Three<"Mesh">;
  private readonly bright: Three<"ShaderMaterial">;
  private readonly blur: Three<"ShaderMaterial">;
  private readonly add: Three<"ShaderMaterial">;
  private readonly pools: TurboGlowPool[][];
  private seen: Three<"FramebufferTexture"> | null = null;

  constructor(private readonly three: ThreeModule, private readonly renderer: Three<"WebGLRenderer">, private readonly scene: Three<"Scene">, private readonly camera: Three<"Camera">) {
    this.picture = new three.Vector2(); this.corner = new three.Vector2(); this.room = new three.Scene(); this.eye = new three.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.pools = TurboSoftGlow.SHRINK.map(() => [0, 1].map(() => new three.WebGLRenderTarget(4, 4, { depthBuffer: false })));
    this.bright = this.pass({ from: { value: null }, texel: { value: new three.Vector2() } }, `
      vec3 sum = texture2D(from, vUv + texel * vec2(-1.0, -1.0)).rgb + texture2D(from, vUv + texel * vec2(1.0, -1.0)).rgb + texture2D(from, vUv + texel * vec2(-1.0, 1.0)).rgb + texture2D(from, vUv + texel * vec2(1.0, 1.0)).rgb;
      sum *= 0.25; float top = max(sum.r, max(sum.g, sum.b));
      gl_FragColor = vec4(sum * smoothstep(${TurboSoftGlow.BRIGHT_FROM.toFixed(2)}, 1.0, top), 1.0);`);
    this.blur = this.pass({ from: { value: null }, texel: { value: new three.Vector2() } }, `
      vec3 sum = texture2D(from, vUv).rgb * 0.227;
      sum += (texture2D(from, vUv + texel * 1.385).rgb + texture2D(from, vUv - texel * 1.385).rgb) * 0.316;
      sum += (texture2D(from, vUv + texel * 3.231).rgb + texture2D(from, vUv - texel * 3.231).rgb) * 0.0703;
      gl_FragColor = vec4(sum, 1.0);`);
    this.add = this.pass({ near: { value: this.pools[0][0].texture }, wide: { value: this.pools[1][0].texture } }, `
      gl_FragColor = vec4(texture2D(near, vUv).rgb * ${TurboSoftGlow.STRENGTH[0].toFixed(2)} + texture2D(wide, vUv).rgb * ${TurboSoftGlow.STRENGTH[1].toFixed(2)}, 1.0);`);
    this.add.blending = three.AdditiveBlending; this.add.transparent = true;
    this.sheet = new three.Mesh(new three.PlaneGeometry(2, 2), this.bright); this.sheet.frustumCulled = false; this.room.add(this.sheet);
  }

  target(): null { return null; }

  render(): void {
    const { renderer } = this, [near, wide] = this.pools, wiping = renderer.autoClear;
    renderer.render(this.scene, this.camera);
    if (!this.seen) return;
    renderer.copyFramebufferToTexture(this.seen, this.corner);
    this.draw(this.bright, this.seen, near[0], this.picture.x, this.picture.y);
    this.soften(near); this.draw(this.blur, near[0].texture, wide[0], near[0].width / 2, Infinity); this.soften(wide); this.soften(wide);
    renderer.setRenderTarget(null); renderer.autoClear = false; this.sheet.material = this.add; renderer.render(this.room, this.eye); renderer.autoClear = wiping;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.picture.set(Math.floor(width * pixelRatio), Math.floor(height * pixelRatio));
    if (this.seen) this.seen.dispose();
    this.seen = new this.three.FramebufferTexture(this.picture.x, this.picture.y); this.seen.minFilter = this.seen.magFilter = this.three.LinearFilter; this.seen.generateMipmaps = false;
    this.pools.forEach((pair, k) => pair.forEach(pool => pool.setSize(Math.max(2, Math.round(this.picture.x / TurboSoftGlow.SHRINK[k])), Math.max(2, Math.round(this.picture.y / TurboSoftGlow.SHRINK[k])))));
  }

  private soften(pair: TurboGlowPool[]): void { this.draw(this.blur, pair[0].texture, pair[1], pair[0].width, Infinity); this.draw(this.blur, pair[1].texture, pair[0], Infinity, pair[0].height); }

  private draw(material: Three<"ShaderMaterial">, from: Three<"Texture">, into: TurboGlowPool, width: number, height: number): void {
    material.uniforms.from.value = from; (material.uniforms.texel.value as Three<"Vector2">).set(1 / width, 1 / height); this.sheet.material = material;
    this.renderer.setRenderTarget(into); this.renderer.render(this.room, this.eye);
  }

  private pass(uniforms: Record<string, { value: unknown }>, work: string): Three<"ShaderMaterial"> {
    return new this.three.ShaderMaterial({
      uniforms, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: "varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: Object.keys(uniforms).map(name => "uniform " + (name === "texel" ? "vec2 " : "sampler2D ") + name + ";").join("\n") + "\nvarying vec2 vUv;\nvoid main() {" + work + "\n}"
    });
  }
}
