type ArenaSwatch = readonly [number, number, number, string, string];
type ArenaTriple = readonly [number, number, number];

interface ArenaModelPose { readonly clip: string; readonly sec: number; readonly node: string }
interface ArenaModelWear { readonly from: string; readonly part: string; readonly recolor?: readonly ArenaSwatch[] }
interface ArenaModelHalo { readonly on: string; readonly color: number; readonly r: number; readonly tube: number; readonly stars: number; readonly starSize: number; readonly rise: number; readonly tilt: number }
interface ArenaModelPonytail { readonly hair: string; readonly tie: string }

interface ArenaModelSpec {
  readonly file: string;
  readonly right?: string;
  readonly left?: string;
  readonly rightBuilt?: "trident";
  readonly recolor?: readonly ArenaSwatch[];
  readonly rightRecolor?: readonly ArenaSwatch[];
  readonly leftRecolor?: readonly ArenaSwatch[];
  readonly rightScale?: number;
  readonly leftScale?: number;
  readonly rightTurn?: number;
  readonly leftTurn?: number;
  readonly rightTilt?: number;
  readonly rightRot?: ArenaTriple;
  readonly leftRot?: ArenaTriple;
  readonly rightPos?: ArenaTriple;
  readonly leftPos?: ArenaTriple;
  readonly muzzle?: ArenaTriple;
  readonly hide?: readonly string[];
  readonly wear?: ArenaModelWear;
  readonly halo?: ArenaModelHalo;
  readonly ponytail?: ArenaModelPonytail;
  readonly scale?: number;
  readonly launchPose?: ArenaModelPose;
  readonly launchTip?: string;
  readonly portraitPlant?: boolean;
  readonly portraitForm?: string;
  readonly portraitClip?: string;
  readonly portraitTurn?: number;
  readonly portraitFit?: number;
  readonly portraitShiftX?: number;
  readonly portraitGripShift?: ArenaTriple;
  readonly portraitTiltIntoFrame?: boolean;
  readonly portraitLiftHeld?: readonly string[];
  readonly plantLean?: number;
  readonly plantShrink?: number;
  readonly plantTurn?: number;
  readonly plantTilt?: number;
  readonly plantAtHand?: boolean;
}

interface ArenaGltf { scene: Three<"Group">; animations: Three<"AnimationClip">[] }
type ArenaGltfLoad = (url: string) => Promise<ArenaGltf>;

interface ArenaFighterKit {
  chars: Record<string, Three<"Object3D">>;
  weapons: Record<string, Three<"Object3D">>;
  clips: Record<string, Three<"AnimationClip">>;
  largeClips: Record<string, Three<"AnimationClip">>;
}

interface ArenaFighterOrder {
  readonly ids: readonly string[];
  specOf(id: string): ArenaModelSpec | undefined;
  readonly extraWeapons?: readonly string[];
}

class ArenaModelBook {
  static readonly KIT_DIR = "assets/kaykit/";
  static readonly ANIMS = "animations/teambattle_anims.glb?v=hunter";
  static readonly LARGE_ANIMS = "animations/teambattle_large.glb?v=giant";
  static readonly THROW_CLIP = "Throw";
  static readonly THROW_RELEASE_SEC = 0.68;
  static readonly VERTEX_COLOR_PROPS: readonly string[] = ["Potion_1"];
  static readonly MINION: ArenaModelSpec = { file: "Skeleton_Minion", right: "Skeleton_Blade", scale: 0.9 };

  static readonly CHARACTERS: Readonly<Record<string, ArenaModelSpec>> = {
    warrior: { file: "Barbarian", right: "axe_B" },
    duelist: { file: "Rogue", right: "sword_D", recolor: [[1, 0, 1, "#FFFFFF", "#D6DAE2"], [1, 1, 1, "#FFFFFF", "#D6DAE2"], [0, 5, 1, "#D97B4F", "#9A4A28"], [0, 6, 1, "#F2F4F7", "#BFC5CE"], [2, 3, 1, "#2B2F36", "#15171B"], [1, 7, 1, "#F2F4F7", "#BFC5CE"], [2, 7, 1, "#F2F4F7", "#BFC5CE"]], ponytail: { hair: "#9B5A45", tie: "#FFFFFF" } },
    knight: { file: "Knight", right: "sword_1handed", left: "shield_badge_color", leftPos: [0, 0, 0.22] },
    ranger: { file: "Ranger", left: "bow_withString", leftTurn: Math.PI, launchPose: { clip: "Ranged_Bow_Release", sec: 0.02, node: "handslotl" } },
    mage: { file: "Mage", launchTip: "mainhand", portraitPlant: true, plantLean: 0.2, plantShrink: 0.68, right: "staff", recolor: [[1, 0, 2, "#D8342E", "#6A0E10"], [1, 7, 1, "#4A1012", "#1E0507"], [1, 2, 1, "#FF9A3A", "#C8401A"], [2, 1, 1, "#FF9A3A", "#C8401A"]], rightRecolor: [[2, 6, 1, "#FFD27A", "#E0341E"]] },
    rogue: { file: "Rogue_Hooded", right: "dagger", left: "dagger", recolor: [[1, 0, 1, "#3B2A55", "#150D22"], [1, 1, 1, "#241A38", "#0C0814"], [2, 1, 1, "#241A38", "#0C0814"], [2, 2, 1, "#6A3FA0", "#2A1250"]] },
    necro: { file: "Necromancer", launchTip: "mainhand", portraitPlant: true, plantTurn: Math.PI / 2, right: "Skeleton_Scythe" },
    sniper: { file: "Marksman", portraitClip: "Ranged_2H_Aiming", portraitTurn: -0.35, right: "Marksman_Rifle", rightTurn: Math.PI / 2, muzzle: [0, 0.14, 1.69] },
    thrower: { file: "Skeleton_Rogue", right: "Potion_1", rightScale: 2.2, launchPose: { clip: ArenaModelBook.THROW_CLIP, sec: ArenaModelBook.THROW_RELEASE_SEC, node: "handslotr" } },
    lancer: { file: "Barbarian", portraitPlant: true, right: "spear_A", rightScale: 1.35, hide: ["Barbarian_BearHat"], wear: { from: "knight", part: "Knight_Helmet" }, recolor: [[0, 1, 1, "#8A5A38", "#4A2C1A"], [0, 7, 1, "#5B7FB0", "#2E4468"]] },
    blacksmith: { file: "Engineer", portraitGripShift: [0, -0.25, 0], right: "hammer_A", hide: ["Engineer_Backpack"], recolor: [[0, 1, 1, "#3A2416", "#17100A"], [1, 0, 1, "#7A4E2D", "#3E2412"], [1, 3, 1, "#5A5F66", "#2E3136"], [0, 5, 1, "#F08A3A", "#9A3E14"], [1, 7, 1, "#4B413A", "#231D19"], [0, 7, 1, "#5C4636", "#2B2018"], [2, 1, 1, "#E8742A", "#8F3A0E"], [2, 7, 1, "#E8742A", "#8F3A0E"], [3, 0, 1, "#E8742A", "#8F3A0E"]] },
    shaman: { file: "Knight", right: "fistweapon_A", left: "fistweapon_A", rightScale: 1.35, leftScale: 1.35, hide: ["Knight_Helmet", "Knight_HelmetVisor", "Knight_Cape"], recolor: [[0, 1, 1, "#2E2C34", "#101014"], [0, 3, 1, "#3C3548", "#16121C"], [0, 4, 1, "#2A2532", "#0C0A10"], [0, 7, 1, "#3C3548", "#16121C"], [1, 2, 2, "#3C3548", "#141019"], [1, 7, 1, "#26222C", "#0B0A0E"], [0, 5, 2, "#D0303A", "#6A0E14"], [1, 5, 1, "#D0303A", "#6A0E14"], [2, 3, 1, "#D0303A", "#6A0E14"], [1, 6, 1, "#2A2630", "#121016"], [1, 1, 1, "#B01E28", "#5A0A10"], [2, 0, 1, "#B01E28", "#5A0A10"]], rightRecolor: [[1, 5, 1, "#4A4258", "#141019"], [1, 6, 1, "#3A3446", "#0E0C12"], [0, 2, 1, "#4A4258", "#141019"], [0, 3, 1, "#3A3446", "#0E0C12"], [0, 4, 1, "#D0303A", "#6A0E14"]], leftRecolor: [[1, 5, 1, "#4A4258", "#141019"], [1, 6, 1, "#3A3446", "#0E0C12"], [0, 2, 1, "#4A4258", "#141019"], [0, 3, 1, "#3A3446", "#0E0C12"], [0, 4, 1, "#D0303A", "#6A0E14"]] },
    cleric: { file: "Cleric", portraitPlant: true, plantLean: 0.3, right: "staff_D", left: "Cleric_Tome", recolor: [[1, 1, 2, "#FFFFFF", "#D8D0BE"], [0, 3, 1, "#FFFFFF", "#D8D0BE"], [1, 3, 1, "#FFE58A", "#E0B040"], [1, 7, 1, "#E0B24A", "#8F6A22"], [0, 6, 2, "#E0B24A", "#8F6A22"], [1, 0, 1, "#E0B24A", "#8F6A22"]] },
    hitman: { file: "Rogue_Hooded", right: "dagger_A", left: "dagger_A", recolor: [[1, 0, 1, "#3A3D46", "#16181D"], [1, 1, 1, "#9A2230", "#4A0E16"], [2, 1, 1, "#9A2230", "#4A0E16"]] },
    guardian: { file: "Knight", portraitPlant: true, right: "halberd", rightScale: 1.2, rightRot: [-0.35, 0.6, Math.PI / 2 - 0.45], rightPos: [0, 0, 0.2], left: "shield_D", leftScale: 0.8, leftPos: [0, 0, 0.22], recolor: [[0, 3, 1, "#1F4A2E", "#0E2417"], [1, 0, 1, "#1F4A2E", "#0E2417"], [2, 2, 1, "#1F4A2E", "#0E2417"], [1, 1, 1, "#E4EAEF", "#9AA4AC"], [1, 2, 2, "#C7D1D9", "#6E7880"]] },
    frost: { file: "Mage", launchTip: "mainhand", portraitPlant: true, plantLean: 0.2, plantShrink: 0.68, right: "staff_B_crystal", left: "spellbook_closed", recolor: [[1, 0, 1, "#F2F6FA", "#C9D6E2"], [1, 1, 1, "#8FD8F0", "#4FA9D9"], [1, 2, 1, "#8FD8F0", "#4FA9D9"], [2, 1, 1, "#8FD8F0", "#4FA9D9"], [0, 5, 1, "#F2F6FA", "#C9D6E2"]] },
    dancer: { file: "Mage", right: "Tiefling_Sword", left: "Tiefling_Sword", rightScale: 0.9, leftScale: 0.9, hide: ["Mage_Hat"], recolor: [[1, 0, 2, "#FFB7CC", "#E0708F"], [1, 2, 1, "#FFE9F0", "#F2A9BE"], [2, 1, 1, "#C8303A", "#8A1820"], [0, 5, 1, "#C8303A", "#8A1820"], [2, 0, 1, "#FFFFFF", "#F2D6DE"]], ponytail: { hair: "#1E1A22", tie: "#D97B4F" } },
    stormbow: { file: "Ranger", left: "bow_B_withString", leftTurn: -Math.PI / 2, launchPose: { clip: "Ranged_Bow_Release", sec: 0.02, node: "handslotl" }, recolor: [[0, 5, 2, "#4A82F0", "#1E44B0"], [1, 0, 1, "#FFE45C", "#E8A317"], [0, 3, 1, "#26304E", "#10152A"], [0, 7, 1, "#2A3A7A", "#141C40"], [0, 1, 1, "#FFF3B0", "#E6BE4E"], [2, 7, 1, "#FFD23F", "#C98A10"], [2, 3, 1, "#1C2448", "#0B0F22"], [1, 7, 1, "#27336A", "#111733"], [1, 1, 1, "#27336A", "#111733"]], leftRecolor: [[1, 6, 1, "#FFE45C", "#E0A01A"], [2, 4, 1, "#2A3A7A", "#141C40"], [3, 0, 1, "#8FE8FF", "#2A7BFF"], [2, 5, 3, "#26304E", "#10152A"]] },
    engineer: { file: "Engineer", right: "engineer_Wrench", launchPose: { clip: ArenaModelBook.THROW_CLIP, sec: ArenaModelBook.THROW_RELEASE_SEC, node: "handslotr" } },
    druid: { file: "Druid", launchTip: "mainhand", portraitPlant: true, right: "druid_staff" },
    astrologer: { file: "Mage", launchTip: "offhand", left: "spellbook_open", leftTurn: Math.PI, hide: ["Mage_Hat"], halo: { on: "Mage_Head", color: 0xD9A8FF, r: 0.42, tube: 0.035, stars: 3, starSize: 0.075, rise: 0.14, tilt: 0.3 }, recolor: [[1, 0, 2, "#2E2038", "#0A060F"], [1, 2, 1, "#C58BFF", "#6A2BC4"], [2, 1, 1, "#C58BFF", "#6A2BC4"], [0, 5, 1, "#C58BFF", "#6A2BC4"]], leftRecolor: [[1, 2, 1, "#C58BFF", "#6A2BC4"], [2, 1, 1, "#C58BFF", "#6A2BC4"]] },
    giant: { file: "Barbarian_Large", right: "Skeleton_Mace_Large", scale: 0.85, portraitFit: 0.82, portraitShiftX: 0.115 },
    wraith: { file: "Skeleton_Warrior" },
    bearer: { file: "Paladin_Banner", portraitPlant: true, right: "spear_A", rightScale: 1.35, rightRecolor: [[2, 7, 1, "#FFF0B0", "#EDB73F"], [2, 4, 1, "#FFF0B0", "#E0A83A"], [1, 6, 1, "#E8B44A", "#A9741F"], [3, 0, 1, "#FFF0B0", "#EDB73F"]] },
    dummy: { file: "Knight" },
    dummyAlly: { file: "Knight" },
    marina: { file: "Mage", launchTip: "mainhand", portraitPlant: true, plantAtHand: true, rightBuilt: "trident", rightScale: 1.2, rightRot: [0.4, -0.2, 0.95], hide: ["Mage_Hat"], recolor: [[1, 0, 1, "#1C7F8C", "#0F4A5C"], [1, 1, 1, "#173A63", "#0B1F3C"], [1, 2, 1, "#38B6C8", "#1B6F86"], [2, 1, 1, "#173A63", "#0B1F3C"], [0, 5, 1, "#38B6C8", "#1B6F86"]] },
    phantom: { file: "Ranger", right: "sword_2handed", rightScale: 0.8, launchPose: { clip: "Melee_1H_Attack_Slice_Horizontal", sec: 0.23, node: "handslotr" }, hide: ["Ranger_Head", "Ranger_Quiver"], wear: { from: "rogue", part: "RogueHooded_Head", recolor: [[1, 1, 1, "#EEF4F5", "#8FA4AE"], [2, 1, 1, "#DCE7EA", "#6F8590"], [1, 0, 1, "#141A1E", "#020304"], [0, 0, 1, "#D6E1E4", "#9DB0B6"], [0, 1, 1, "#AEBEC3", "#7A8D93"], [0, 5, 2, "#2A343C", "#10161A"], [0, 2, 1, "#3FD6C8", "#167E76"]] }, recolor: [[0, 5, 2, "#E9F1F2", "#5B6E7A"], [1, 0, 1, "#C9F4EE", "#4E8F8C"], [0, 3, 1, "#C3D2D6", "#56676F"], [0, 7, 1, "#7C8C95", "#36434C"], [0, 1, 1, "#D5E1E3", "#8C9FA5"], [2, 7, 1, "#BFC9CD", "#76838A"], [2, 3, 1, "#4A5862", "#212A31"], [1, 7, 1, "#3C4A54", "#1C242B"], [1, 1, 1, "#3C4A54", "#1C242B"], [0, 2, 1, "#161C20", "#030506"], [2, 1, 1, "#C9F4EE", "#4E8F8C"], [0, 0, 1, "#CBD8DC", "#90A3A9"]], rightRecolor: [[1, 2, 2, "#E4FFFB", "#7FD8CF"], [0, 3, 1, "#D8FBF6", "#6FC9C0"], [1, 1, 1, "#D8FBF6", "#6FC9C0"], [2, 0, 1, "#D8FBF6", "#6FC9C0"], [0, 4, 1, "#3A3F45", "#1E2226"], [0, 5, 2, "#3A3F45", "#1E2226"], [1, 5, 2, "#3A3F45", "#1E2226"], [1, 4, 1, "#AEB7BC", "#6C767C"], [1, 7, 1, "#3A3F45", "#1E2226"], [0, 7, 1, "#4A5056", "#24282C"]] },
    shielder: { file: "Knight", portraitLiftHeld: ["mainhand", "offhand"], right: "shield_square_color", rightScale: 1.6, rightPos: [0, 0, 0.28], left: "shield_square_color", leftScale: 1.6, leftPos: [0, 0, 0.28], recolor: [[0, 3, 1, "#6F8294", "#34404D"], [1, 0, 1, "#6F8294", "#34404D"], [2, 2, 1, "#6F8294", "#34404D"], [1, 1, 1, "#D7A75E", "#7E5527"], [1, 2, 2, "#C3CCD6", "#6D7A88"]] },
    arca: { file: "Mage", launchTip: "mainhand", portraitPlant: true, plantLean: 0.2, plantShrink: 0.68, right: "staff_B", left: "lantern", leftScale: 0.62, hide: ["Mage_Hat", "Mage_Head"], rightRecolor: [[2, 2, 1, "#FFE6A8", "#E0701E"], [1, 2, 1, "#F7D27A", "#B98A2A"]], wear: { from: "rogue", part: "RogueHooded_Head", recolor: [[1, 1, 1, "#6B3519", "#2E140A"], [2, 1, 1, "#C8641E", "#6A2C0C"], [1, 0, 1, "#F2C14E", "#A8761C"]] }, recolor: [[1, 0, 2, "#EE8A2C", "#9A460E"], [1, 7, 1, "#4A2614", "#1E0E06"], [1, 2, 1, "#F7D27A", "#B98A2A"], [2, 1, 1, "#F7D27A", "#B98A2A"], [0, 5, 1, "#5A2E16", "#261008"]] },
    hunter: { file: "Rogue", portraitTiltIntoFrame: true, right: "crossbow_1handed", rightTurn: Math.PI / 2, muzzle: [0, 0.1, 0.92], launchPose: { clip: "Ranged_1H_Shoot", sec: 0.12, node: "muzzle" }, recolor: [[1, 0, 1, "#2A3463", "#0F1433"], [1, 1, 1, "#2A3463", "#0F1433"], [2, 1, 1, "#26305A", "#0E1330"], [0, 5, 1, "#B3263D", "#5C0B1B"], [0, 6, 1, "#353B50", "#151824"], [0, 7, 1, "#C9D2DE", "#7C8798"], [2, 3, 1, "#252A3C", "#0D0F18"], [1, 7, 1, "#3A4466", "#181D33"], [2, 7, 1, "#3A4466", "#181D33"], [1, 5, 1, "#B3263D", "#5C0B1B"], [1, 6, 1, "#C9D2DE", "#7C8798"]], rightRecolor: [[0, 0, 8, "#3A3F52", "#161924"], [1, 0, 8, "#C9D2DE", "#6F7A8C"]] },
    gerrard: { file: "Survivalist", portraitClip: "Ranged_2H_Aiming", portraitTurn: -0.35, right: "shotgun", rightTurn: Math.PI / 2, muzzle: [0, 0.12, 0.9], launchPose: { clip: "Ranged_2H_Shoot", sec: 0.12, node: "muzzle" } },
    victor: { file: "Monster" },
    jupiter: { file: "Lorekeeper", launchTip: "mainhand", portraitPlant: true, right: "Lorekeeper_Staff", rightTurn: Math.PI,
      recolor: [[1, 3, 1, "#5E6884", "#2A3048"], [0, 3, 1, "#FFD93D", "#C79A12"], [0, 6, 1, "#2A2E40", "#101220"], [0, 5, 1, "#4A4F66", "#23273A"], [0, 7, 1, "#3A3F55", "#1A1D2B"], [1, 7, 1, "#FFD93D", "#C79A12"]],
      rightRecolor: [[0, 5, 1, "#9AA3BD", "#4A5270"], [0, 3, 1, "#FFD93D", "#C79A12"], [1, 1, 1, "#FFF7C2", "#FFD93D"], [1, 0, 1, "#FFF7C2", "#FFD93D"], [1, 5, 1, "#FFF7C2", "#FFD93D"]] },
    ares: { file: "Tiefling", right: "sword_2handed" },
    vega: { file: "SpaceRanger", portraitForm: "vegaFlight", portraitClip: "Vega_Hover", portraitTurn: -0.35, right: "SpaceRanger_Rifle", rightTurn: Math.PI / 2, muzzle: [0, 0.1, 1.12] }
  };

  static readonly FORMS: Readonly<Record<string, ArenaModelSpec>> = {
    giantGolem: { file: "Skeleton_Golem", right: "Skeleton_Mace_Large", scale: 0.85 },
    victorLarge: { file: "Monstrosity", right: "Monstrosity_Pitchfork_Large", left: "Monstrosity_BarndoorShield_Large", scale: 0.85 },
    vegaFlight: { file: "SpaceRanger_FlightMode", right: "SpaceRanger_Rifle", rightTurn: Math.PI / 2, muzzle: [0, 0.1, 1.12] }
  };

  static charUrl(spec: ArenaModelSpec): string {
    return ArenaModelBook.KIT_DIR + "characters/" + spec.file + ".glb";
  }

  static propUrl(name: string): string {
    return ArenaModelBook.KIT_DIR + "props/" + name + ".gltf";
  }

  static weaponsOf(specs: readonly ArenaModelSpec[]): string[] {
    const names: string[] = [];
    for (const spec of specs) for (const w of [spec.right, spec.left]) if (w && names.indexOf(w) < 0) names.push(w);
    return names;
  }
}

class ArenaModelStyle {
  static readonly SKIN_COLS = 8;
  static readonly SKIN_ROWS = 4;
  static readonly PONYTAIL = { x: 0, y: 0.62, z: -0.6, tieR: 0.12, tailLen: 0.8, tailTop: 0.13, tailTip: 0.03, tilt: 0.45 };

  constructor(readonly THREE: ThreeModule) {}

  lambertize<T extends Three<"Object3D">>(root: T, keepVertexColors?: boolean): T {
    const THREE = this.THREE;
    const made = new Map<Three<"Material">, Three<"MeshLambertMaterial">>();
    root.traverse((o) => {
      const mesh = o as Three<"Mesh">;
      if (!mesh.isMesh) return;
      const src = mesh.material as Three<"MeshStandardMaterial">;
      let m = made.get(src);
      if (!m) {
        m = new THREE.MeshLambertMaterial({ map: src.map, emissiveMap: src.emissiveMap, color: src.color, side: src.side, vertexColors: !!keepVertexColors && !!src.vertexColors });
        if (src.emissive && src.emissive.getHex() !== 0) { m.color.setHex(0x000000); m.emissive.copy(src.emissive); m.emissiveIntensity = src.emissiveIntensity; }
        if (src.alphaTest > 0 || src.transparent) { m.alphaTest = src.alphaTest; m.transparent = src.transparent; m.userData.cutout = true; }
        made.set(src, m);
      }
      mesh.material = m;
    });
    return root;
  }

  recolorSkin(root: Three<"Object3D">, swatches: readonly ArenaSwatch[]): void {
    const THREE = this.THREE;
    const first = root.getObjectByProperty("isMesh", true) as Three<"Mesh">;
    const src = ((first.material as Three<"MeshLambertMaterial">).map as Three<"Texture">).image as CanvasImageSource & { width: number; height: number };
    const cv = document.createElement("canvas"); cv.width = src.width; cv.height = src.height;
    const g = cv.getContext("2d") as CanvasRenderingContext2D, cw = cv.width / ArenaModelStyle.SKIN_COLS, ch = cv.height / ArenaModelStyle.SKIN_ROWS;
    g.drawImage(src, 0, 0);
    for (const sw of swatches) {
      const x = sw[1] * cw, y = sw[0] * ch, grad = g.createLinearGradient(0, y, 0, y + ch);
      grad.addColorStop(0, sw[3]); grad.addColorStop(1, sw[4]);
      g.fillStyle = grad; g.fillRect(x, y, cw * sw[2], ch);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace;
    const done = new Set<Three<"Material">>();
    root.traverse((o) => {
      const mesh = o as Three<"Mesh">;
      if (!mesh.isMesh) return;
      const mat = mesh.material as Three<"MeshLambertMaterial">;
      if (done.has(mat)) return;
      done.add(mat); mat.map = tex; mat.needsUpdate = true;
    });
  }

  recolorProp(prop: Three<"Object3D">, swatches: readonly ArenaSwatch[]): void {
    prop.traverse((o) => { const mesh = o as Three<"Mesh">; if (mesh.isMesh) mesh.material = (mesh.material as Three<"Material">).clone(); });
    this.recolorSkin(prop, swatches);
  }

  wearPart(root: Three<"Object3D">, donor: Three<"Object3D">, partName: string, swatches?: readonly ArenaSwatch[]): void {
    const THREE = this.THREE;
    const part = (donor.getObjectByName(partName) as Three<"SkinnedMesh">).clone();
    if (swatches) this.recolorProp(part, swatches);
    part.bind(new THREE.Skeleton(part.skeleton.bones.map((b) => root.getObjectByName(b.name) as Three<"Bone">), part.skeleton.boneInverses), part.bindMatrix);
    part.visible = true;
    (root.getObjectByProperty("isSkinnedMesh", true) as Three<"Object3D">).parent!.add(part);
  }

  attachHalo(root: Three<"Object3D">, spec: ArenaModelHalo): void {
    const THREE = this.THREE;
    root.updateMatrixWorld(true);
    const head = root.getObjectByName("head") as Three<"Object3D">, box = new THREE.Box3().setFromObject(root.getObjectByName(spec.on) as Three<"Object3D">, true);
    const group = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(spec.r, spec.tube, 8, 40), new THREE.MeshLambertMaterial({ color: spec.color }));
    ring.rotation.x = Math.PI / 2; group.add(ring);
    for (let k = 0; k < spec.stars; k++) {
      const a = k * Math.PI * 2 / spec.stars + 0.4, star = new THREE.Mesh(new THREE.OctahedronGeometry(spec.starSize), new THREE.MeshLambertMaterial({ color: 0xFFFFFF }));
      star.position.set(Math.cos(a) * spec.r, 0, Math.sin(a) * spec.r); group.add(star);
    }
    const headTurn = new THREE.Quaternion(); head.getWorldQuaternion(headTurn);
    group.quaternion.copy(headTurn.invert()); group.rotateX(spec.tilt);
    const at = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y + spec.rise, (box.min.z + box.max.z) / 2 - 0.04);
    head.worldToLocal(at); group.position.copy(at);
    head.add(group);
  }

  attachPonytail(root: Three<"Object3D">, spec: ArenaModelPonytail): void {
    const THREE = this.THREE;
    const head = root.getObjectByName("head"); if (!head) return;
    const hairMat = new THREE.MeshLambertMaterial({ color: spec.hair }), tieMat = new THREE.MeshLambertMaterial({ color: spec.tie });
    const tail = new THREE.Group(), pt = ArenaModelStyle.PONYTAIL;
    const tie = new THREE.Mesh(new THREE.SphereGeometry(pt.tieR, 10, 8), tieMat);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(pt.tailTop * 1.15, 10, 8), hairMat); bun.position.y = -pt.tieR * 0.8;
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(pt.tailTop, pt.tailTip, pt.tailLen, 8), hairMat); strand.position.y = -pt.tieR - pt.tailLen / 2;
    tail.add(tie, bun, strand);
    tail.position.set(pt.x, pt.y, pt.z); tail.rotation.x = pt.tilt;
    head.add(tail);
  }
}

class ArenaTrident {
  static readonly LENGTH = 1.73;
  static readonly GRIP = 0.25;
  static readonly TIP_Y = ArenaTrident.LENGTH - ArenaTrident.GRIP + 0.59;
  static readonly SHAFT_COLOR = 0x1F4E8C;
  static readonly BLADE_COLOR = 0x38B6E8;
  static readonly JEWEL_COLOR = 0xCDEFFF;

  static build(THREE: ThreeModule): Three<"Group"> {
    const g = new THREE.Group(), shaftMat = new THREE.MeshLambertMaterial({ color: ArenaTrident.SHAFT_COLOR }), bladeMat = new THREE.MeshLambertMaterial({ color: ArenaTrident.BLADE_COLOR });
    const part = (geo: Three<"Mesh">["geometry"], mat: Three<"Material">, x: number, y: number): Three<"Mesh"> => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, 0); g.add(m); return m; };
    const top = ArenaTrident.LENGTH - ArenaTrident.GRIP, forkR = 0.2, tube = 0.035;
    part(new THREE.CylinderGeometry(0.035, 0.035, ArenaTrident.LENGTH, 8), shaftMat, 0, ArenaTrident.LENGTH / 2 - ArenaTrident.GRIP);
    const fork = part(new THREE.TorusGeometry(forkR, tube, 6, 12, Math.PI), bladeMat, 0, top);
    fork.rotation.x = 0; fork.rotation.z = Math.PI;
    fork.position.y = top + forkR - 0.02;
    const bladeY = top + forkR - 0.02, side = new THREE.ConeGeometry(0.06, 0.38, 6), middle = new THREE.ConeGeometry(0.07, 0.62, 6);
    part(side, bladeMat, -forkR, bladeY + 0.19);
    part(side, bladeMat, forkR, bladeY + 0.19);
    part(middle, bladeMat, 0, top + 0.28);
    part(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshLambertMaterial({ color: ArenaTrident.JEWEL_COLOR }), 0, top - 0.06);
    return g;
  }
}

interface ArenaHookAuraParts { readonly arcs: Three<"Mesh">["geometry"]; readonly glow: Three<"SphereGeometry">; readonly arcMat: Three<"MeshBasicMaterial">; readonly glowMat: Three<"MeshBasicMaterial"> }

class ArenaHookAura {
  static readonly NAME = "hookAura";
  static readonly CENTER: ArenaTriple = [0, 0.98, 0];
  static readonly RING_R = 0.34;
  static readonly ARCS = 6;
  static readonly STEPS = 3;
  static readonly STEP_LEN = 0.11;
  static readonly THICK = 0.016;
  static readonly GLOW_R = 0.24;
  static readonly ARC_COLOR = 0xFFEB80;
  static readonly GLOW_COLOR = 0xFFD93D;
  static readonly ARC_ALPHA = 0.85;
  static readonly GLOW_ALPHA = 0.2;
  private static shared: ArenaHookAuraParts | null = null;

  private static jitter(seed: number): number { const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) - 0.5; }

  private static arcPoints(i: number): number[][] {
    const A = ArenaHookAura, start = (i / A.ARCS) * Math.PI * 2 + A.jitter(i) * 0.6, pts: number[][] = [];
    let ang = start, r = A.RING_R;
    pts.push([Math.cos(ang) * r, Math.sin(ang) * r, A.jitter(i + 40) * 0.06]);
    for (let s = 1; s <= A.STEPS; s++) {
      ang += (0.35 + A.jitter(i * 7 + s) * 0.5) * (i % 2 ? 1 : -1);
      r += A.STEP_LEN * (0.3 + A.jitter(i * 13 + s) * 0.9);
      pts.push([Math.cos(ang) * r, Math.sin(ang) * r, A.jitter(i * 3 + s + 90) * 0.12]);
    }
    return pts;
  }

  private static mergeArcs(THREE: ThreeModule): Three<"Mesh">["geometry"] {
    const A = ArenaHookAura, chunks: Float32Array[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < A.ARCS; i++) {
      const pts = A.arcPoints(i);
      for (let s = 1; s < pts.length; s++) {
        a.fromArray(pts[s - 1]); b.fromArray(pts[s]);
        const len = a.distanceTo(b), box = new THREE.BoxGeometry(A.THICK, len, A.THICK);
        const dir = b.clone().sub(a).normalize(), mid = a.clone().add(b).multiplyScalar(0.5);
        box.applyMatrix4(new THREE.Matrix4().compose(mid, new THREE.Quaternion().setFromUnitVectors(up, dir), new THREE.Vector3(1, 1, 1)));
        const flat = box.toNonIndexed();
        chunks.push(flat.attributes.position.array as Float32Array);
        box.dispose(); flat.dispose();
      }
    }
    const total = chunks.reduce((n, c) => n + c.length, 0), out = new Float32Array(total);
    let at = 0;
    for (const c of chunks) { out.set(c, at); at += c.length; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(out, 3));
    return geo;
  }

  private static parts(THREE: ThreeModule): ArenaHookAuraParts {
    const A = ArenaHookAura;
    if (A.shared) return A.shared;
    const glowy = (color: number, opacity: number): Three<"MeshBasicMaterial"> => new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: opacity, blending: THREE.AdditiveBlending, depthWrite: false });
    return A.shared = { arcs: A.mergeArcs(THREE), glow: new THREE.SphereGeometry(A.GLOW_R, 10, 8), arcMat: glowy(A.ARC_COLOR, A.ARC_ALPHA), glowMat: glowy(A.GLOW_COLOR, A.GLOW_ALPHA) };
  }

  static attach(THREE: ThreeModule, held: Three<"Object3D">): Three<"Group"> {
    const A = ArenaHookAura, P = A.parts(THREE), g = new THREE.Group();
    g.name = A.NAME;
    g.position.fromArray(A.CENTER);
    const arcs = new THREE.Mesh(P.arcs, P.arcMat), glow = new THREE.Mesh(P.glow, P.glowMat);
    arcs.name = "arcs"; arcs.frustumCulled = false; glow.frustumCulled = false;
    arcs.renderOrder = glow.renderOrder = 3;
    g.add(glow); g.add(arcs);
    held.add(g);
    return g;
  }

  static flicker(g: Three<"Object3D">, nowMs: number, on: boolean): void {
    g.visible = on;
    if (!on) return;
    const arcs = g.children[1], wave = Math.sin(nowMs / 53) + Math.sin(nowMs / 137 + 1.3);
    arcs.visible = wave > -0.9;
    arcs.rotation.z = Math.floor(nowMs / 90) * 1.7;
    arcs.scale.setScalar(0.85 + 0.2 * Math.abs(Math.sin(nowMs / 71)));
    g.children[0].scale.setScalar(0.9 + 0.15 * Math.sin(nowMs / 160));
  }
}

class ArenaModelDresser {
  constructor(private readonly style: ArenaModelStyle) {}

  dress(m: Three<"Object3D">, spec: ArenaModelSpec, kit: ArenaFighterKit): void {
    const style = this.style, THREE = style.THREE;
    if (spec.recolor) style.recolorSkin(m, spec.recolor);
    if (spec.wear) style.wearPart(m, kit.chars[spec.wear.from], spec.wear.part, spec.wear.recolor);
    if (spec.right || spec.rightBuilt) {
      const held = spec.rightBuilt ? ArenaTrident.build(THREE) : kit.weapons[spec.right as string].clone();
      held.name = "mainhand";
      if (spec.rightRecolor) style.recolorProp(held, spec.rightRecolor);
      if (spec.rightScale) held.scale.setScalar(spec.rightScale);
      if (spec.rightTurn) held.rotation.y = spec.rightTurn;
      if (spec.rightTilt) held.rotation.z = spec.rightTilt;
      if (spec.rightRot) held.rotation.set(spec.rightRot[0], spec.rightRot[1], spec.rightRot[2]);
      if (spec.rightPos) held.position.fromArray(spec.rightPos);
      if (spec.muzzle) { const muzzle = new THREE.Object3D(); muzzle.name = "muzzle"; muzzle.position.fromArray(spec.muzzle); held.add(muzzle); }
      (m.getObjectByName("handslotr") as Three<"Object3D">).add(held);
    }
    if (spec.left) {
      const offhand = kit.weapons[spec.left].clone();
      offhand.name = "offhand";
      if (spec.leftRecolor) style.recolorProp(offhand, spec.leftRecolor);
      if (spec.leftTurn) offhand.rotation.y = spec.leftTurn;
      if (spec.leftRot) offhand.rotation.set(spec.leftRot[0], spec.leftRot[1], spec.leftRot[2]);
      if (spec.leftScale) offhand.scale.setScalar(spec.leftScale);
      if (spec.leftPos) offhand.position.fromArray(spec.leftPos);
      (m.getObjectByName("handslotl") as Three<"Object3D">).add(offhand);
    }
    if (spec.ponytail) style.attachPonytail(m, spec.ponytail);
    if (spec.halo) style.attachHalo(m, spec.halo);
    for (const part of spec.hide || []) { const o = m.getObjectByName(part); if (o) o.visible = false; }
  }
}

interface ArenaTextureDef { readonly source?: number; readonly sampler?: number }
interface ArenaImageDef { readonly name?: string; readonly uri?: string; readonly bufferView?: number }
interface ArenaTextureJson { readonly textures: readonly ArenaTextureDef[]; readonly images: readonly ArenaImageDef[]; readonly samplers?: readonly object[] }
type ArenaGltfLoader = InstanceType<GLTFLoaderClass>;
type ArenaGltfParser = Parameters<Parameters<ArenaGltfLoader["register"]>[0]>[0];
type ArenaSharedTexture = Three<"Texture"> | null;

class ArenaImageBytes {
  private readonly known: Uint8Array[] = [];
  private readonly byUrl = new Map<string, Promise<number>>();

  idOf(parser: ArenaGltfParser, image: ArenaImageDef): Promise<number> {
    if (image.bufferView !== undefined) return (parser.getDependency("bufferView", image.bufferView) as Promise<ArrayBuffer>).then((bytes) => this.numberOf(new Uint8Array(bytes)));
    const url = new URL(image.uri || "", new URL(parser.options.path, document.baseURI)).href;
    const asked = this.byUrl.get(url);
    if (asked) return asked;
    const asking = this.fetchBytes(url).then((bytes) => this.numberOf(bytes));
    this.byUrl.set(url, asking);
    asking.catch(() => { this.byUrl.delete(url); });
    return asking;
  }

  private async fetchBytes(url: string): Promise<Uint8Array> {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error("그림을 받지 못함: " + answer.status);
    return new Uint8Array(await answer.arrayBuffer());
  }

  private numberOf(bytes: Uint8Array): number {
    const found = this.known.findIndex((other) => ArenaImageBytes.same(other, bytes));
    return found >= 0 ? found : this.known.push(bytes) - 1;
  }

  static same(a: Uint8Array, b: Uint8Array): boolean {
    return a.length === b.length && a.every((value, i) => value === b[i]);
  }
}

class ArenaColorSheets {
  static readonly NAMES: ReadonlySet<string> = new Set([
    "knight_texture", "barbarian_texture", "monstrosity_texture_A", "tiefling_texture", "ranger_texture", "mage_texture", "rogue_texture",
    "lorekeeper_texture", "cleric_texture", "engineer_texture", "druid_texture", "skeleton_texture", "skeleton_texture_A", "monstercostume_texture_A",
    "paladin_texture_A", "marksman_texture", "halloweenbits_texture", "hexagons_medieval", "forest_texture", "holiday_bits_texture",
    "weapons_bits_texture", "restaurantbits_texture", "dungeon_texture", "tools_bits_texture", "resource_bits_texture"
  ]);

  static includes(image: ArenaImageDef): boolean {
    const file = (image.uri || "").split(/[?#]/)[0].split("/").pop() || "";
    return ArenaColorSheets.NAMES.has(image.name || "") || ArenaColorSheets.NAMES.has(file.replace(/\.[^.]+$/, ""));
  }
}

class ArenaTextureShrinker {
  static readonly BIG_SIDE = 1024;
  static readonly BOARD_SHORT_SIDE = 1080;
  static readonly DETAIL_DIVISOR = 2;
  static readonly SHEET_DIVISOR = 4;
  private readonly shrunk = new WeakMap<object, Promise<void>>();

  constructor(private readonly active: boolean) {}

  static forDevice(): ArenaTextureShrinker {
    const touch = !!window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    return new ArenaTextureShrinker(touch && Math.min(screen.width, screen.height) < ArenaTextureShrinker.BOARD_SHORT_SIDE);
  }

  async shrink(texture: Three<"Texture">, image: ArenaImageDef): Promise<void> {
    if (!this.active) return;
    const asked = this.shrunk.get(texture.source);
    if (asked) return asked;
    const work = this.divide(texture, ArenaColorSheets.includes(image) ? ArenaTextureShrinker.SHEET_DIVISOR : ArenaTextureShrinker.DETAIL_DIVISOR);
    this.shrunk.set(texture.source, work);
    return work;
  }

  private async divide(texture: Three<"Texture">, divisor: number): Promise<void> {
    const image: unknown = texture.image;
    if (typeof ImageBitmap === "undefined" || !(image instanceof ImageBitmap) || Math.max(image.width, image.height) < ArenaTextureShrinker.BIG_SIDE) return;
    try {
      texture.image = await createImageBitmap(image, { resizeWidth: Math.round(image.width / divisor), resizeHeight: Math.round(image.height / divisor), resizeQuality: "medium", premultiplyAlpha: "none", colorSpaceConversion: "none" });
      image.close();
    } catch { return; }
  }
}

class ArenaTexturePool {
  static readonly PLUGIN = "ARENA_TEXTURE_POOL";
  private readonly bytes = new ArenaImageBytes();
  private readonly shared = new Map<string, Promise<ArenaSharedTexture>>();

  constructor(private readonly shrinker: ArenaTextureShrinker = ArenaTextureShrinker.forDevice()) {}

  attach<L extends ArenaGltfLoader>(loader: L): L {
    loader.register((parser) => ({ name: ArenaTexturePool.PLUGIN, loadTexture: (index: number) => this.take(parser, index) }));
    return loader;
  }

  private take(parser: ArenaGltfParser, index: number): Promise<Three<"Texture">> | null {
    const json = parser.json as ArenaTextureJson, def = json.textures[index];
    if (def.source === undefined) return null;
    return this.pick(parser, index, def.source, json) as Promise<Three<"Texture">>;
  }

  private async pick(parser: ArenaGltfParser, index: number, source: number, json: ArenaTextureJson): Promise<ArenaSharedTexture> {
    const sampler = json.textures[index].sampler;
    let key: string;
    try {
      key = await this.bytes.idOf(parser, json.images[source]) + ":" + JSON.stringify(sampler === undefined || !json.samplers ? {} : json.samplers[sampler]);
    } catch { return this.decode(parser, index, source); }
    const ready = this.shared.get(key);
    if (ready) return ready;
    const making = this.decode(parser, index, source).then((texture) => {
      if (!texture) this.shared.delete(key);
      return texture;
    });
    this.shared.set(key, making);
    return making;
  }

  private async decode(parser: ArenaGltfParser, index: number, source: number): Promise<ArenaSharedTexture> {
    const texture = await parser.loadTextureImage(index, source, parser.textureLoader) as ArenaSharedTexture;
    if (texture) await this.shrinker.shrink(texture, (parser.json as ArenaTextureJson).images[source]);
    return texture;
  }
}

class ArenaFighterLoader {
  private readonly dresser: ArenaModelDresser;

  constructor(private readonly style: ArenaModelStyle, private readonly load: ArenaGltfLoad) {
    this.dresser = new ArenaModelDresser(style);
  }

  static withDonors(ids: readonly string[], specOf: (id: string) => ArenaModelSpec | undefined): string[] {
    const out: string[] = [];
    const add = (id: string): void => {
      if (out.indexOf(id) >= 0) return;
      const spec = specOf(id);
      if (spec && spec.wear) add(spec.wear.from);
      out.push(id);
    };
    ids.forEach(add);
    return out;
  }

  fill(kit: ArenaFighterKit, order: ArenaFighterOrder): Promise<void> {
    const style = this.style, load = this.load;
    const ids = ArenaFighterLoader.withDonors(order.ids, (id) => order.specOf(id));
    const specs = ids.map((id) => {
      const spec = order.specOf(id);
      if (!spec) throw new Error("모델 설정이 없는 캐릭터: " + id);
      return spec;
    });
    const weapons = ArenaModelBook.weaponsOf(specs);
    for (const w of order.extraWeapons || []) if (weapons.indexOf(w) < 0) weapons.push(w);
    const jobs: Promise<void>[] = [
      load(ArenaModelBook.KIT_DIR + ArenaModelBook.ANIMS).then((g) => { for (const clip of g.animations) kit.clips[clip.name] = clip; }),
      load(ArenaModelBook.KIT_DIR + ArenaModelBook.LARGE_ANIMS).then((g) => { for (const clip of g.animations) kit.largeClips[clip.name] = clip; })
    ];
    for (const w of weapons) jobs.push(load(ArenaModelBook.propUrl(w)).then((g) => { kit.weapons[w] = style.lambertize(g.scene, ArenaModelBook.VERTEX_COLOR_PROPS.indexOf(w) >= 0); }));
    ids.forEach((id, i) => { jobs.push(load(ArenaModelBook.charUrl(specs[i])).then((g) => { kit.chars[id] = style.lambertize(g.scene); })); });
    return Promise.all(jobs).then(() => {
      ids.forEach((id, i) => this.dresser.dress(kit.chars[id], specs[i], kit));
    });
  }
}
