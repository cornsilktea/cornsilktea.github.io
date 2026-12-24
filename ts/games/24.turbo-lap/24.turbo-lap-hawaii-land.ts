interface TurboLandGrid {
  readonly frame: TurboLandFrame; readonly cell: number; readonly columns: number; readonly rows: number;
  valueAt(column: number, row: number): number;
  paintAt?(x: number, z: number, height: number): number[];
  openAt?(x: number, z: number): boolean;
}

interface TurboSeaBed { readonly frame: TurboLandFrame; heightAt(x: number, z: number): number }

class TurboHeightField implements TurboLandGrid {
  readonly columns: number;
  readonly rows: number;
  readonly cell: number;
  private readonly values: Int16Array;

  constructor(readonly frame: TurboLandFrame, encoded: string) {
    this.cell = frame.cell; this.columns = Math.ceil(frame.width / frame.cell) + 1; this.rows = Math.ceil(frame.depth / frame.cell) + 1;
    const text = atob(encoded), bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    this.values = new Int16Array(bytes.buffer);
  }

  valueAt(column: number, row: number): number {
    return this.values[Math.max(0, Math.min(this.rows - 1, row)) * this.columns + Math.max(0, Math.min(this.columns - 1, column))] / TurboHawaiiHeights.SCALE;
  }

  sample(x: number, z: number): number {
    const u = (x - this.frame.x) / this.cell, v = (z - this.frame.z) / this.cell, column = Math.floor(u), row = Math.floor(v), a = u - column, b = v - row;
    const near = this.valueAt(column, row) * (1 - a) + this.valueAt(column + 1, row) * a, far = this.valueAt(column, row + 1) * (1 - a) + this.valueAt(column + 1, row + 1) * a;
    return near * (1 - b) + far * b;
  }
}

class TurboIslandLand implements TurboSeaBed {
  readonly frame = TurboHawaiiPlan.ISLAND;
  readonly field = new TurboHeightField(TurboHawaiiPlan.ISLAND, TurboHawaiiHeights.ISLAND);
  readonly far = new TurboHeightField(TurboHawaiiPlan.FAR, TurboHawaiiHeights.FAR);

  heightAt(x: number, z: number): number { return this.field.sample(x, z); }

  slopeAt(x: number, z: number): number {
    const reach = this.field.cell;
    return Math.hypot(this.heightAt(x + reach, z) - this.heightAt(x - reach, z), this.heightAt(x, z + reach) - this.heightAt(x, z - reach)) / (reach * 2);
  }

  onDrySlope(x: number, z: number): boolean { const slope = TurboHawaiiPlan.DRY_SLOPE; return Math.hypot(x - slope.x, z - slope.z) < slope.from + 60 && this.heightAt(x, z) > 14; }

  nearStreet(x: number, z: number, reach: number): boolean {
    return TurboHawaiiPlan.STREETS.some(street => street.some((point, i) => i > 0 && TurboIslandLand.gap(street[i - 1], point, x, z) < reach));
  }

  onTerrace(x: number, z: number, pad: number): boolean { const t = TurboHawaiiPlan.HOTEL_TERRACE; return x > t.x0 - pad && x < t.x1 + pad && z > t.z0 - pad && z < t.z1 + pad; }

  private static gap([ax, az]: number[], [bx, bz]: number[], x: number, z: number): number {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t);
  }

  static smooth(value: number, from: number, to: number): number { const k = Math.max(0, Math.min(1, (value - from) / (to - from))); return k * k * (3 - 2 * k); }
}

class TurboLandMesh {
  static readonly CHUNK_CELLS = 24;
  static readonly HIDDEN_BELOW = -3;

  constructor(private readonly three: ThreeModule, private readonly field: TurboLandGrid, private readonly material: TurboMaterialSlot, private readonly chunkCells = TurboLandMesh.CHUNK_CELLS) {}

  build(group: TurboObject, shaded: boolean): void {
    const size = this.chunkCells;
    for (let row = 0; row < this.field.rows - 1; row += size) for (let column = 0; column < this.field.columns - 1; column += size) {
      const geometry = this.chunk(column, row, Math.min(this.field.columns - 1, column + size), Math.min(this.field.rows - 1, row + size));
      if (!geometry) continue;
      const mesh = new this.three.Mesh(geometry, this.material); mesh.receiveShadow = shaded; mesh.renderOrder = TurboScenery.DRAW_LAST; group.add(mesh);
    }
  }

  private chunk(c0: number, r0: number, c1: number, r1: number): TurboGeometry | null {
    const field = this.field, frame = field.frame, across = c1 - c0 + 1, positions: number[] = [], normals: number[] = [], uvs: number[] = [], colors: number[] = [], index: number[] = [], normal = new this.three.Vector3();
    for (let row = r0; row <= r1; row++) for (let column = c0; column <= c1; column++) {
      const x = column * field.cell, z = row * field.cell;
      normal.set(field.valueAt(column - 1, row) - field.valueAt(column + 1, row), field.cell * 2, field.valueAt(column, row - 1) - field.valueAt(column, row + 1)).normalize();
      positions.push(frame.x + x, field.valueAt(column, row), frame.z + z); normals.push(normal.x, normal.y, normal.z); uvs.push(x / frame.width, 1 - z / frame.depth);
      if (field.paintAt) colors.push(...field.paintAt(frame.x + x, frame.z + z, field.valueAt(column, row)));
    }
    for (let row = r0; row < r1; row++) for (let column = c0; column < c1; column++) {
      const A = field.valueAt(column, row), B = field.valueAt(column + 1, row), C = field.valueAt(column, row + 1), D = field.valueAt(column + 1, row + 1);
      if (Math.max(A, B, C, D) < TurboLandMesh.HIDDEN_BELOW) continue;
      if (field.openAt && field.openAt(frame.x + (column + 0.5) * field.cell, frame.z + (row + 0.5) * field.cell)) continue;
      const a = (row - r0) * across + column - c0, b = a + 1, c = a + across, d = c + 1;
      if (Math.abs(A - D) < Math.abs(B - C)) index.push(a, c, d, a, d, b); else index.push(a, c, b, b, c, d);
    }
    if (!index.length) return null;
    const geometry = new this.three.BufferGeometry();
    geometry.setAttribute("position", new this.three.Float32BufferAttribute(positions, 3)); geometry.setAttribute("normal", new this.three.Float32BufferAttribute(normals, 3)); geometry.setAttribute("uv", new this.three.Float32BufferAttribute(uvs, 2));
    if (colors.length) geometry.setAttribute("color", new this.three.Float32BufferAttribute(colors, 3));
    return geometry.setIndex(index);
  }
}

class TurboBakedLand {
  static readonly GRAIN = { scale: 0.17, floor: 0.1, gain: 1.28 };

  constructor(private readonly three: ThreeModule, private readonly tex: TurboTextureKit, private readonly directory: string, private readonly version: number, private readonly fallback: string) {}

  static grain(tex: TurboTextureKit): TurboTexture {
    return tex.srgbCanvas(256, 256, (c, w, h) => {
      c.fillStyle = "#D8D8D8"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 5200; i++) { const light = Math.random() < 0.5; c.fillStyle = (light ? "rgba(255,255,255," : "rgba(70,70,70,") + TurboRandom.between(0.05, 0.22).toFixed(2) + ")"; const s = TurboRandom.between(1, 5); c.fillRect(TurboRandom.between(0, w), TurboRandom.between(0, h), s, s); }
    }, [1, 1]);
  }

  material(name: string, grain: TurboTexture | null, lay: (texture: TurboTexture) => void = () => {}, { scale, floor, gain } = TurboBakedLand.GRAIN): TurboMaterial {
    const picture = (kind: string, srgb: boolean, plain: string) => { const texture = this.tex.photo(name + "_" + kind + ".jpg?v=" + this.version, srgb, plain, this.directory); lay(texture); return texture; };
    const material = new this.three.MeshStandardMaterial({ map: picture("color", true, this.fallback), normalMap: picture("light", false, "#80FF80"), normalMapType: this.three.ObjectSpaceNormalMap, roughness: 1 });
    if (!grain) return material;
    material.onBeforeCompile = shader => {
      shader.uniforms.grain = { value: grain };
      shader.vertexShader = "varying vec2 vGrain;\n" + shader.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\n\tvGrain = (modelMatrix * vec4(position, 1.0)).xz * " + scale.toFixed(4) + ";");
      shader.fragmentShader = "uniform sampler2D grain;\nvarying vec2 vGrain;\n" + shader.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n\tdiffuseColor.rgb *= " + floor.toFixed(3) + " + " + gain.toFixed(3) + " * texture2D(grain, vGrain).r;");
    };
    material.customProgramCacheKey = () => "bakedLand" + scale + "/" + floor + "/" + gain;
    return material;
  }
}

class TurboIslandSea {
  static readonly SPAN = 22000;
  static readonly CHART = 256;
  static readonly DEEP_AT = 9;
  readonly mesh: Three<"Mesh">;
  private readonly clock = { value: 0 };

  constructor(three: ThreeModule, tex: TurboTextureKit, land: TurboSeaBed, sunset: TurboSunset) {
    const { x, z, width, depth } = land.frame, ripples = TurboIslandSea.choppyNormal(tex);
    const material = new three.ShaderMaterial({
      toneMapped: false,
      uniforms: Object.assign({
        clock: this.clock, ripples: { value: ripples }, chart: { value: TurboIslandSea.depthChart(three, land) },
        chartFrame: { value: new three.Vector4(x, z, 1 / width, 1 / depth) }
      }, sunset.uniforms),
      vertexShader: `
        varying vec3 vSpot;
        void main() { vec4 spot = modelMatrix * vec4(position, 1.0); vSpot = spot.xyz; gl_Position = projectionMatrix * viewMatrix * spot; }`,
      fragmentShader: TurboSunset.SKY_GLSL + `
        uniform float clock;
        uniform sampler2D ripples;
        uniform sampler2D chart;
        uniform vec4 chartFrame;
        varying vec3 vSpot;
        void main() {
          vec3 look = vSpot - cameraPosition;
          float far = length(look);
          look /= far;
          vec2 wide = texture2D(ripples, mat2(0.8, 0.6, -0.6, 0.8) * vSpot.xz * 0.0043 + vec2(clock * 0.006, clock * 0.004)).xy;
          vec2 fine = texture2D(ripples, vSpot.xz * 0.019 - vec2(clock * 0.011, clock * -0.008)).xy;
          vec2 tilt = (wide + fine - 1.0) * 0.55 / (1.0 + far * 0.004);
          vec3 up = normalize(vec3(tilt.x, 1.0, tilt.y));
          vec3 mirrored = reflect(look, up); mirrored.y = abs(mirrored.y);
          vec2 at = (vSpot.xz - chartFrame.xy) * chartFrame.zw;
          float inChart = step(0.0, at.x) * step(at.x, 1.0) * step(0.0, at.y) * step(at.y, 1.0);
          float deep = mix(1.0, texture2D(chart, clamp(at, 0.0, 1.0)).r, inChart);
          vec3 body = mix(vec3(0.10, 0.56, 0.55), vec3(0.008, 0.085, 0.25), smoothstep(0.08, 0.95, deep));
          body = mix(body, body * vec3(0.55, 0.36, 0.42), dusk);
          float glance = 0.03 + mix(0.5, 0.8, dusk) * pow(1.0 - max(dot(-look, up), 0.0), 5.0);
          vec3 above = mix(mix(dayHaze, vec3(0.13, 0.27, 0.62), smoothstep(0.0, 0.5, mirrored.y)), duskSky(mirrored), dusk);
          vec3 color = mix(body, above, glance);
          float toSun = max(dot(mirrored, sunDirection), 0.0);
          color += mix(vec3(0.9), vec3(1.0, 0.52, 0.2), dusk) * (pow(toSun, 260.0) * 0.9 + pow(toSun, 34.0) * 0.3 * dusk);
          float wash = 0.10 + 0.045 * sin(clock * 0.9 + (wide.x + wide.y) * 9.0);
          float foam = smoothstep(wash, wash - 0.05, deep) * smoothstep(0.25, 0.75, fine.x + wide.y * 0.6);
          float swell = fract(deep * 4.2 + clock * 0.045 + (wide.x - 0.5) * 0.5);
          float crest = smoothstep(0.0, 0.03, swell) * smoothstep(0.2, 0.05, swell) * smoothstep(0.17, 0.28, deep) * smoothstep(0.92, 0.6, deep);
          foam = max(foam, crest * smoothstep(0.46, 0.62, wide.y * 0.75 + fine.y * 0.25 + 0.04));
          color = mix(color, mix(vec3(0.93, 0.97, 0.98), vec3(0.95, 0.66, 0.52), dusk), foam * 0.8);
          color = mix(color, hazeAt(look), smoothstep(2200.0, 9000.0, far) * mix(0.6, 1.0, dusk));
          gl_FragColor = vec4(min(color, vec3(1.0)), 1.0);
          #include <colorspace_fragment>
        }`
    });
    this.mesh = new three.Mesh(new three.PlaneGeometry(TurboIslandSea.SPAN, TurboIslandSea.SPAN).rotateX(-Math.PI / 2), material);
    this.mesh.position.y = TurboHawaiiPlan.SEA_LEVEL; this.mesh.frustumCulled = false; this.mesh.renderOrder = TurboScenery.DRAW_LAST;
  }

  flow(seconds: number): void { this.clock.value = seconds % 3600; }

  static choppyNormal(tex: TurboTextureKit): Three<"Texture"> {
    const size = 256, lattice = Array.from({ length: 64 * 64 }, () => Math.random());
    const layer = (x: number, y: number, cells: number) => {
      const u = x / size * cells, v = y / size * cells, column = Math.floor(u), row = Math.floor(v), a = TurboIslandLand.smooth(u - column, 0, 1), b = TurboIslandLand.smooth(v - row, 0, 1);
      const at = (c: number, r: number) => lattice[(r % cells) * 64 + (c % cells)];
      return (at(column, row) * (1 - a) + at(column + 1, row) * a) * (1 - b) + (at(column, row + 1) * (1 - a) + at(column + 1, row + 1) * a) * b;
    };
    return tex.heightNormal(size, size, (x, y) => layer(x, y, 9) * 2.6 + layer(x, y, 21) * 1.2 + layer(x, y, 47) * 0.5, 3);
  }

  private static depthChart(three: ThreeModule, land: TurboSeaBed): Three<"DataTexture"> {
    const size = TurboIslandSea.CHART, { x, z, width, depth } = land.frame, data = new Uint8Array(size * size * 4);
    for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
      const below = TurboHawaiiPlan.SEA_LEVEL - land.heightAt(x + (column + 0.5) / size * width, z + (row + 0.5) / size * depth);
      data[(row * size + column) * 4] = Math.max(0, Math.min(1, below / TurboIslandSea.DEEP_AT)) * 255;
    }
    const chart = new three.DataTexture(data, size, size); chart.magFilter = chart.minFilter = three.LinearFilter; chart.needsUpdate = true;
    return chart;
  }
}
