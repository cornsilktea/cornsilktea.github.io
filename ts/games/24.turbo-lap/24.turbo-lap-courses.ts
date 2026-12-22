class TurboCourseCatalog {
  static readonly KEYS: readonly string[] = ["seoul", "singapore", "hongkong"];

  static readonly ALL: Record<string, TurboCourseDefinition> = {
    hongkong: {
      key: "hongkong", recKey: "hongkongwide", name: "홍콩", width: 15, laps: 1, open: true, samples: 1700,
      finish: [-470, 182],
      points: TurboCourseCatalog.descendFrom([
        [-200, 0, -905], [-60, 0, -900], [80, 0, -890], [165, 0, -868], [188, 0, -842], [160, 0, -820], [20, 0, -805], [-140, 0, -790],
        [-232, 0, -772], [-255, 0, -748], [-228, 0, -727], [-100, 0, -712], [20, 0, -697], [78, 0, -676], [90, 0, -645], [88, 0, -600],
        [85, 0, -555], [83, 0, -510], [82, 0, -460], [82, 0, -410], [88, 0, -360], [105, 0, -318]
      ], 235, 1).concat([
        [150, 0, -296], [195, 0, -284], [217, 1, -260], [222, 4, -218], [224, 9, -182], [225, 12, -120], [225, 12, 120], [224, 9, 182],
        [222, 4, 218], [216, 1, 250], [208, 0, 292], [180, 0, 328], [135, 0, 335], [105, 0, 310], [85, 0, 285], [60, 0, 276],
        [20, 0, 272], [-25, 0, 276], [-62, 0, 292], [-78, 0, 330], [-70, 0, 370], [-88, 0, 405], [-125, 0, 425], [-160, 0, 418],
        [-172, 0, 385], [-150, 0, 360], [-120, 0, 342], [-125, 0, 315], [-160, 0, 304], [-205, 0, 300], [-240, 0, 275], [-265, 0, 240],
        [-292, 0, 200], [-330, 0, 180], [-390, 0, 176], [-450, 0, 180], [-520, 0, 190], [-560, 0, 196]
      ])
    },
    singapore: {
      key: "singapore", recKey: "singaporewide", name: "싱가포르", width: 16, laps: 2, samples: 1000,
      points: [
        [-310, 0, 249], [-161, 0, 254], [0, 0, 254], [149, 0, 250], [267, 0, 223], [325, 0, 148], [298, 0, 62], [205, 0, 25], [99, 1, 42], [12, 4, 72],
        [-77, 7, 62], [-130, 7, 10], [-159, 4, -50], [-236, 1, -84], [-335, 0, -72], [-422, 0, -30], [-466, 0, 45], [-464, 0, 138], [-412, 0, 214]
      ]
    },
    seoul: {
      key: "seoul", recKey: "seoulwide", name: "서울", width: 16, laps: 2, samples: 1000,
      points: [
        [-230, 0, -30], [-120, 0, -30], [-30, 0, -32], [0, 0, -8], [40, 0, 8], [80, 0, -8], [110, 0, -32],
        [170, 0, -40], [240, 0, -42], [300, 0, -28], [340, 0, 10], [356, 2, 55], [360, 9, 95], [361, 12, 150],
        [361, 12, 205], [360, 9, 262], [356, 2, 302], [340, 0, 340], [305, 0, 385], [230, 0, 408], [120, 0, 410],
        [20, 0, 404], [-40, 0, 380], [-72, 0, 332], [-115, 0, 298], [-200, 0, 290], [-290, 0, 288], [-335, 2, 268],
        [-350, 9, 232], [-353, 12, 178], [-351, 9, 120], [-340, 2, 80], [-315, 0, 40], [-275, 0, 0]
      ]
    }
  };

  private static descendFrom(pts: number[][], yTop: number, yEnd: number): number[][] {
    const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
    const L = d[d.length - 1];
    return pts.map((p, i) => [p[0], yTop + (yEnd - yTop) * d[i] / L, p[2]]);
  }
}

class TurboMinimapFrame {
  static readonly SIZE = 300;
  static readonly PADDING = 22;
  readonly sc: number;
  private readonly left: number;
  private readonly top: number;

  constructor(line: TurboCourseLine) {
    const xs = line.points.map(s => s.p.x), zs = line.points.map(s => s.p.z), room = TurboMinimapFrame.SIZE - TurboMinimapFrame.PADDING * 2;
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    this.sc = Math.min(room / (x1 - x0), room / (z1 - z0));
    this.left = TurboMinimapFrame.SIZE / 2 - (x0 + x1) / 2 * this.sc; this.top = TurboMinimapFrame.SIZE / 2 - (z0 + z1) / 2 * this.sc;
  }

  mx(x: number): number { return this.left + x * this.sc; }

  mz(z: number): number { return this.top + z * this.sc; }
}

class TurboCityFactory {
  private readonly kit: TurboCityKit;
  private readonly makers: Record<string, (line: TurboCourseLine) => TurboScenery>;

  constructor(three: ThreeModule, mergeGeometries: TurboGeometryMerge, tex: TurboTextureKit, common: TurboCommonMaterials) {
    const shapes = new TurboShapes(three, mergeGeometries), kit = this.kit = { three, mergeGeometries, tex, shapes, common, trees: new TurboTreeKindMaker(three, shapes, common, mergeGeometries) };
    const seoul = new TurboSeoulMaterials(three, tex, common), hongkong = new TurboHongKongMaterials(three, tex, common, seoul), singapore = new TurboSingaporeMaterials(three, tex, common, seoul);
    this.makers = {
      seoul: line => new TurboSeoulScenery(kit, line, seoul),
      singapore: line => new TurboSingaporeScenery(kit, line, singapore),
      hongkong: line => new TurboHongKongScenery(kit, line, hongkong)
    };
  }

  make(key: string): TurboScenery { return this.makers[key](new TurboCourseLine(this.kit.three, TurboCourseCatalog.ALL[key])).construct(); }
}

class TurboCourseShelf {
  private readonly built = new Map<string, TurboScenery>();
  private shown: TurboScenery | null = null;

  constructor(private readonly scene: Three<"Scene">, private readonly factory: TurboCityFactory) {
    scene.onBeforeRender = () => { if (this.shown) this.shown.shadowOnly.forEach(object => { object.visible = false; }); };
  }

  get current(): TurboScenery | null { return this.shown; }

  show(key: string): TurboScenery | null {
    if (this.shown && this.shown.line.def.key === key) return null;
    if (this.shown) this.scene.remove(this.shown.group);
    let city = this.built.get(key);
    if (!city) this.built.set(key, city = this.factory.make(key));
    this.scene.add(city.group);
    return this.shown = city;
  }
}
