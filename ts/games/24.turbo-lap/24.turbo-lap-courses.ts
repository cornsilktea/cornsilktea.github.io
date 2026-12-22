class TurboCourseCatalog {
  static readonly ALL: Record<string, TurboCourseDefinition> = {
    japan: {
      key: "japan", recKey: "japan", name: "도쿄–오사카", width: 15, laps: 1, open: true, samples: 1950, botPace: 1.1, menuOnStreet: true, roundM: 5, detail: 3,
      finish: [-1279, 401],
      points: [
        [966, 4, -634], [966, 4, -575], [966, 4, -515], [966, 4, -457], [959, 4, -438], [939, 4, -431], [902, 4, -430], [876, 4, -420], [858, 4, -400], [832, 4, -391],
        [804, 4, -391], [778, 4, -391], [761, 4, -384], [754, 4, -367], [761, 4, -350], [778, 4, -343], [812, 4, -343], [841, 4, -343], [854, 4, -338], [860, 4, -325],
        [854, 4, -312], [841, 4, -307], [806, 4, -307], [778, 4, -303], [759, 4, -285], [735, 4, -276], [713, 4, -264], [704, 4, -238], [703, 4.6, -205], [704, 5.8, -175],
        [710, 8, -140], [729, 10.5, -112], [758, 13, -104], [784, 15, -121], [792, 17, -151], [780, 18.5, -180], [750, 19, -197], [708, 19.5, -201], [658, 20, -177], [618, 20.5, -136],
        [578, 21, -96], [520, 21.5, -79], [466, 22, -55], [429, 22.5, -7], [388, 23.5, 44], [331, 25, 70], [267, 26, 74], [193, 25, 74], [115, 23, 70], [46, 21, 52],
        [-14, 19.2, 24], [-78, 17.7, 11], [-152, 16.2, 9], [-228, 14.8, 7], [-297, 13.6, -7], [-345, 12.8, -44], [-378, 12, -92], [-423, 11.2, -129], [-481, 10.3, -136], [-538, 9.3, -116],
        [-584, 8.3, -72], [-617, 7.3, -13], [-637, 6.4, 44], [-642, 5.9, 78], [-632, 5.5, 108], [-616, 5.1, 134], [-614, 4.8, 164], [-630, 4.5, 192], [-648, 4.2, 220], [-656, 4, 254],
        [-677, 4, 304], [-728, 4, 336], [-774, 4, 331], [-809, 4, 310], [-827, 4, 280], [-831, 4, 240], [-832, 4, 155], [-839, 4, 138], [-856, 4, 131], [-873, 4, 138],
        [-880, 4, 155], [-881, 4, 208], [-888, 4, 234], [-909, 4, 243], [-940, 4, 243], [-964, 4, 251], [-974, 4, 274], [-975, 4, 310], [-975, 4, 350], [-975, 4, 390], [-975, 4, 430], [-976, 4, 464],
        [-983, 4, 484], [-1000, 4, 493], [-1025, 4, 494], [-1050, 4, 493], [-1070, 4, 485], [-1080, 4.1, 468], [-1082, 4.8, 449], [-1082, 5.2, 434], [-1084, 4.8, 419], [-1093, 4.3, 406],
        [-1110, 4, 401], [-1160, 4, 401], [-1220, 4, 401], [-1280, 4, 401], [-1340, 4, 401], [-1405, 4, 401]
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

  static readonly KEYS: readonly string[] = ["seoul", "singapore", "hongkong", "hawaii", "japan"];

  static readonly TRIAL_KEYS: readonly string[] = [];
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
