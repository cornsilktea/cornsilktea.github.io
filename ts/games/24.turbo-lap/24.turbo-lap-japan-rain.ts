class TurboDrizzle {
  static readonly COUNT = 1100;
  static readonly BOX = { x: 44, y: 20, z: 44 };
  static readonly SHY_OF_TUNNEL_M = 400;
  readonly mesh: Three<"Mesh">;
  private readonly clock = { value: 0 };
  private readonly rush: { value: Three<"Vector3"> };
  private readonly seenFrom: Three<"Vector3">;
  private seenAt = 0;

  constructor(three: ThreeModule, mouth: TurboCoursePoint) {
    const { COUNT, BOX } = TurboDrizzle, spots: number[] = [], corners: number[] = [], index: number[] = [];
    for (let k = 0; k < COUNT; k++) { const spot = [Math.random() * BOX.x, Math.random() * BOX.y, Math.random() * BOX.z], speed = TurboRandom.between(0.8, 1.25), first = k * 4; [[-1, 0], [1, 0], [-1, 1], [1, 1]].forEach(([side, end]) => { spots.push(...spot); corners.push(side, end, speed); }); index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2); }
    const geometry = new three.BufferGeometry(); geometry.setAttribute("position", new three.Float32BufferAttribute(spots, 3)); geometry.setAttribute("corner", new three.Float32BufferAttribute(corners, 3)); geometry.setIndex(index);
    this.rush = { value: new three.Vector3() }; this.seenFrom = new three.Vector3();
    this.mesh = new three.Mesh(geometry, new three.ShaderMaterial({
      transparent: true, depthWrite: false, side: three.DoubleSide, blending: three.AdditiveBlending, toneMapped: false,
      uniforms: { clock: this.clock, rush: this.rush, mouth: { value: mouth.p.clone() }, outward: { value: mouth.t.clone() } },
      vertexShader: `
        attribute vec3 corner;
        uniform float clock;
        uniform vec3 rush;
        uniform vec3 mouth;
        uniform vec3 outward;
        varying float vShow;
        varying float vAcross;
        void main() {
          vec3 box = vec3(${BOX.x.toFixed(1)}, ${BOX.y.toFixed(1)}, ${BOX.z.toFixed(1)}), fall = vec3(1.6, -15.0, 1.1) * corner.z;
          vec3 center = cameraPosition - box * 0.5, spot = center + mod(position + fall * clock - center, box);
          vec3 streak = (fall - rush * 0.55) * 0.032;
          vec4 head = viewMatrix * vec4(spot, 1.0), tail = viewMatrix * vec4(spot - streak, 1.0), here = mix(head, tail, corner.y);
          vec2 way = tail.xy / min(-0.3, tail.z) - head.xy / min(-0.3, head.z), aside = normalize(vec2(-way.y, way.x) + vec2(1e-5, 0.0));
          float far = max(0.3, -here.z); here.xy += aside * corner.x * max(0.009, far * 0.0011);
          vec3 outside = spot - mouth; float sheltered = step(dot(outside, outward), 1.0) * step(length(outside), ${TurboDrizzle.SHY_OF_TUNNEL_M.toFixed(1)});
          vShow = (1.0 - sheltered) * smoothstep(1.2, 4.0, far) * smoothstep(${(BOX.z / 2).toFixed(1)}, 9.0, far) * (1.0 - corner.y * 0.85);
          vAcross = corner.x;
          gl_Position = projectionMatrix * here;
        }`,
      fragmentShader: `
        varying float vShow;
        varying float vAcross;
        void main() { gl_FragColor = vec4(vec3(0.62, 0.74, 0.95) * vShow * (1.0 - vAcross * vAcross) * 0.55, 1.0); }`
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = TurboScenery.DRAW_LAST + 2;
    this.mesh.onBeforeRender = (_renderer, _scene, camera) => this.feelRush(camera);
  }

  fall(seconds: number): void { this.clock.value = seconds % 600; }

  thin(share: number): void { this.mesh.geometry.setDrawRange(0, Math.round(TurboDrizzle.COUNT * share) * 6); this.mesh.visible = share > 0; }

  private feelRush(camera: Three<"Camera">): void {
    const now = this.clock.value, passed = now - this.seenAt, moved = camera.position.clone().sub(this.seenFrom); this.seenFrom.copy(camera.position); this.seenAt = now;
    if (passed > 0.001 && passed < 0.2 && moved.length() < 20) this.rush.value.lerp(moved.divideScalar(passed).clampLength(0, 60), 0.25);
  }
}
