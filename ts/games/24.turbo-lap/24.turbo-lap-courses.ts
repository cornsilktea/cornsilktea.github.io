class TurboCourseCatalog {
  static readonly ALL: Record<string, TurboCourseDefinition> = {
    japan: {
      key: "japan", recKey: "japan", name: "도쿄–오사카", width: 15, laps: 1, open: true, samples: 1960,
      finish: [-1555, 442],
      points: [
        [966, 4, -699], [966, 4, -644], [966, 4, -561], [966, 4, -497], [966, 4, -457], [959, 4, -438], [939, 4, -431], [892, 4, -431], [855, 4, -431], [835, 4, -423],
        [828, 4, -404], [828, 4, -354], [828, 4, -310], [821, 4, -291], [801, 4, -283], [764, 4, -283], [730, 4, -283], [711, 4, -276], [704, 4, -257], [703, 4.3, -212],
        [704, 5.6, -175], [710, 8, -140], [729, 10.5, -112], [758, 13, -104], [784, 15, -121], [792, 17, -151], [780, 18.5, -180], [750, 19, -197], [708, 19, -201], [658, 19, -177],
        [618, 19, -136], [578, 19, -96], [520, 19, -79], [466, 19, -55], [429, 19, -7], [388, 20, 44], [331, 22, 70], [267, 25, 74], [193, 26, 74], [115, 23, 70],
        [46, 18, 52], [-14, 13, 24], [-78, 9, 11], [-156, 6, 9], [-267, 5, 9], [-377, 5, 9], [-488, 6, 7], [-557, 9, -7], [-605, 13, -44], [-638, 17, -92],
        [-683, 21, -129], [-741, 22, -136], [-798, 21, -116], [-844, 19, -72], [-877, 16, -13], [-897, 12, 52], [-906, 8, 116], [-909, 5, 184], [-913, 4, 247], [-935, 4, 304],
        [-988, 4, 335], [-1043, 4, 318], [-1080, 4, 270], [-1091, 4, 217], [-1092, 4, 166], [-1099, 4, 145], [-1119, 4, 138], [-1161, 4, 138], [-1199, 4, 138], [-1218, 4, 145],
        [-1225, 4, 165], [-1225, 4, 208], [-1225, 4, 249], [-1233, 4, 269], [-1252, 4, 276], [-1281, 4, 276], [-1307, 4, 276], [-1327, 4, 283], [-1334, 4, 303], [-1334, 4, 361],
        [-1334, 4, 415], [-1341, 4, 434], [-1361, 4, 442], [-1426, 4, 442], [-1500, 4, 442], [-1573, 4, 442], [-1642, 4, 442]
      ]
    },
    hawaii: {
      key: "hawaii", recKey: "hawaii", name: "하와이", width: 14, laps: 1, open: true, samples: 1960, botPace: 1.08,
      finish: [-430, -270],
      points: [
        [-640, 124, 196], [-585, 119.9, 211], [-530, 111.2, 226], [-475, 102.6, 240], [-420, 94.1, 250], [-374, 86.6, 268], [-362, 82.5, 292], [-388, 77.6, 312], [-440, 69.6, 308],
        [-485, 62.3, 326], [-478, 56.7, 362], [-425, 48.5, 372], [-375, 40.7, 385], [-355, 33.9, 425], [-390, 25.8, 465], [-450, 16.2, 485], [-490, 7.7, 525], [-470, 4, 575],
        [-420, 4, 592], [-340, 4, 594], [-250, 4, 594], [-160, 4, 594], [-95, 4, 590], [-50, 6, 560], [-45, 9, 510], [0, 13, 478], [50, 16, 500],
        [75, 19, 548], [125, 24, 565], [170, 29, 540], [185, 34, 500], [235, 40, 475], [285, 46, 500], [335, 52, 520], [385, 58, 495], [395, 63, 440],
        [440, 68, 410], [490, 73, 425], [535, 77, 400], [535, 80, 350], [485, 83, 322], [430, 85, 326], [392, 86, 304], [404, 85, 268], [460, 82, 258],
        [515, 77, 240], [528, 71, 190], [488, 64, 155], [430, 57, 150], [395, 49, 110], [420, 41, 60], [470, 33, 30], [468, 25, -25], [415, 18, -50],
        [360, 13, -35], [310, 9, -55], [295, 6, -105], [250, 5, -140], [195, 5, -125], [150, 5, -155], [125, 4, -205], [70, 4, -225], [15, 4, -205],
        [-35, 4, -225], [-80, 4, -265], [-140, 4, -272], [-220, 4, -270], [-310, 4, -270], [-390, 4, -270], [-460, 4, -270], [-510, 4, -270]
      ]
    },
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

  static readonly KEYS: readonly string[] = ["seoul", "singapore", "hongkong", "hawaii"];

  static readonly TRIAL_KEYS: readonly string[] = ["japan"];
  static readonly TRIAL_MARK = "newcourse";

  static keysFor(search: string): string[] { return TurboCourseCatalog.KEYS.concat(new URLSearchParams(search).has(TurboCourseCatalog.TRIAL_MARK) ? TurboCourseCatalog.TRIAL_KEYS : []); }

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

  constructor(three: ThreeModule, mergeGeometries: TurboGeometryMerge, tex: TurboTextureKit, common: TurboCommonMaterials, sunset: TurboSunset) {
    const shapes = new TurboShapes(three, mergeGeometries), kit = this.kit = { three, mergeGeometries, tex, shapes, common, trees: new TurboTreeKindMaker(three, shapes, common, mergeGeometries) };
    const seoul = new TurboSeoulMaterials(three, tex, common), hongkong = new TurboHongKongMaterials(three, tex, common, seoul), singapore = new TurboSingaporeMaterials(three, tex, common, seoul);
    const hawaii = new TurboHawaiiMaterials(three, tex, common), japan = new TurboJapanMaterials(three, tex, common);
    this.makers = {
      japan: line => new TurboJapanScenery(kit, line, japan, sunset),
      hawaii: line => new TurboHawaiiScenery(kit, line, hawaii, sunset),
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
