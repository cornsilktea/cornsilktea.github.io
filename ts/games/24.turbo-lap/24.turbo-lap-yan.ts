class TurboYanMountains {
  static readonly FRAME: TurboLandFrame = { x: -420, z: -420, width: 2700, depth: 1140, cell: 12 };
  static readonly DIRECTORY = "img/turbo/china/";
  static readonly BAKE = 1;
  static readonly FALLBACK = "#6A6238";
  static readonly CANOPY = { scale: 1 / 34, floor: 0.3, gain: 2 };
  private readonly field = new TurboHeightField(TurboYanMountains.FRAME, TurboYanHeights.GRID);

  riseAt(x: number, z: number): number {
    const { x: left, z: top, width, depth } = TurboYanMountains.FRAME;
    return x < left || z < top || x > left + width || z > top + depth ? 0 : this.field.sample(x, z);
  }

  static cover(three: ThreeModule, tex: TurboTextureKit): TurboMaterial {
    const { FRAME, DIRECTORY, BAKE, FALLBACK } = TurboYanMountains, land = TurboChinaPlan.LAND, tall = land.depth / FRAME.depth;
    return new TurboBakedLand(three, tex, DIRECTORY, BAKE, FALLBACK).material("yan", TurboYanMountains.canopy(tex), texture => { texture.repeat.set(land.width / FRAME.width, tall); texture.offset.set(0, 1 - tall); texture.anisotropy = 8; }, TurboYanMountains.CANOPY);
  }

  private static canopy(tex: TurboTextureKit): TurboTexture {
    return tex.srgbCanvas(512, 512, (c, w) => {
      c.fillStyle = "#4C4840"; c.fillRect(0, 0, w, w);
      const dab = (x: number, y: number, r: number, tone: string) => { c.fillStyle = tone; [0, w, -w].forEach(dx => [0, w, -w].forEach(dy => { if (x + dx < -r || y + dy < -r || x + dx > w + r || y + dy > w + r) return; c.beginPath(); c.arc(x + dx, y + dy, r, 0, 6.28); c.fill(); })); };
      for (let k = 0; k < 210; k++) {
        const x = Math.random() * w, y = Math.random() * w, wide = TurboRandom.between(15, 34), base = TurboRandom.between(105, 205), warm = TurboRandom.between(-16, 18);
        dab(x + wide * 0.3, y + wide * 0.3, wide * 0.95, "rgba(30,28,24,0.5)");
        for (let n = 0; n < 46; n++) { const a = Math.random() * 6.28, out = wide * Math.sqrt(Math.random()), up = (Math.cos(a) + Math.sin(a)) * out / wide, level = base - up * 42 - n % 3 * 16; dab(x + Math.cos(a) * out, y + Math.sin(a) * out, TurboRandom.between(2, 5.5), "rgba(" + [level + warm, level, level - warm].map(Math.round).join(",") + ",0.9)"); }
      }
    }, [1, 1]);
  }
}

class TurboFarRidges {
  static readonly BEHIND = [0.99997, 0.99998, 0.99999];
  static readonly CENTER = { x: 600, z: 200 };
  static readonly STEPS = 150;
  static readonly SWEEP = [Math.PI * 0.72, Math.PI * 2.36];
  static readonly LAYERS = [
    { out: 1750, base: 90, tall: 230, rough: 9, shift: 3, lit: [0.17, 0.19, 0.15], dim: [0.085, 0.105, 0.1] },
    { out: 2600, base: 190, tall: 340, rough: 7, shift: 21, lit: [0.2, 0.25, 0.27], dim: [0.13, 0.17, 0.2] },
    { out: 3700, base: 330, tall: 460, rough: 5.5, shift: 47, lit: [0.29, 0.37, 0.45], dim: [0.22, 0.29, 0.37] }
  ];
  static readonly SLOPE = [[0, 1], [0.05, 0.78], [0.1, 0.5], [0.17, 0]];

  constructor(private readonly three: ThreeModule, private readonly noise: TurboLandNoise) {}

  static unclipped(material: TurboMaterial, layer: number): TurboMaterial {
    material.onBeforeCompile = shader => { shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n\tgl_Position.z = min(gl_Position.z, gl_Position.w * " + TurboFarRidges.BEHIND[layer] + ");"); };
    material.customProgramCacheKey = () => "farRidge" + layer;
    return material;
  }

  build(): TurboGeometry[] { return TurboFarRidges.LAYERS.map(layer => this.range(layer)); }

  private range({ out, base, tall, rough, shift, lit, dim }: typeof TurboFarRidges.LAYERS[number]): TurboGeometry {
    const { CENTER, STEPS, SWEEP, SLOPE } = TurboFarRidges, positions: number[] = [], colors: number[] = [], index: number[] = [], across = SLOPE.length, crest = (k: number) => base + tall * this.crestAt(k / STEPS * rough * 2 + shift, shift);
    for (let k = 0; k <= STEPS; k++) {
      const angle = SWEEP[0] + (SWEEP[1] - SWEEP[0]) * k / STEPS, fade = TurboIslandLand.smooth(Math.min(k, STEPS - k), 0, 26);
      SLOPE.forEach(([near, share], row) => {
        const spur = share && share < 1 ? (this.noise.at(k * 0.55 + row * 1.7, shift, row) - 0.5) * 0.34 : 0, away = out * (1 - near + spur * 0.05), high = crest(k) * fade * Math.max(0, share + spur), sun = TurboIslandLand.smooth((crest(k + 0.6) - crest(k - 0.6)) / tall * 6 + spur * 3, -0.7, 0.7);
        positions.push(CENTER.x + Math.cos(angle) * away, TurboChinaPlan.DAY_PLAIN.y - 2 + high, CENTER.z + Math.sin(angle) * away); colors.push(...lit.map((value, c) => dim[c] + (value - dim[c]) * sun));
        if (k < STEPS && row < across - 1) { const a = k * across + row; index.push(a, a + 1, a + across, a + across, a + 1, a + across + 1); }
      });
    }
    const geometry = new this.three.BufferGeometry().setAttribute("position", new this.three.Float32BufferAttribute(positions, 3)).setAttribute("color", new this.three.Float32BufferAttribute(colors, 3)).setIndex(index);
    return geometry.setAttribute("normal", new this.three.Float32BufferAttribute(positions.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  }

  private crestAt(at: number, own: number): number { return [[1, 0.62], [2.7, 0.26], [6.1, 0.12]].reduce((sum, [fine, share]) => sum + share * (1 - Math.abs(this.noise.at(at * fine, own, 1) - 0.5) * 2.6), 0); }
}
