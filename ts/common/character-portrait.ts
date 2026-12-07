type CharacterPortraitTarget = import("three").WebGLRenderTarget<import("three").Texture>;

interface CharacterPortraitLight {
  readonly sky: number;
  readonly ground: number;
  readonly skyIntensity: number;
  readonly sun: number;
  readonly sunIntensity: number;
}

class CharacterPortraitStudio {
  static readonly SIZE = 160;
  static readonly SAMPLES = 4;
  static readonly LIGHT: CharacterPortraitLight = { sky: 0xfff6e4, ground: 0x5a6a50, skyIntensity: 1.4, sun: 0xffefd2, sunIntensity: 1.3 };
  static readonly FOV = 26;
  static readonly HEAD_DROP = 0.24;
  static readonly HEAD_HALF = 0.42;
  static readonly SIDE_SHIFT = 0.18;
  static readonly LIFT = 0.04;

  private readonly cache = new Map<string, string>();
  private target: CharacterPortraitTarget | null = null;
  private scene: Three<"Scene"> | null = null;
  private camera: Three<"PerspectiveCamera"> | null = null;
  private pixels: Uint8Array | null = null;
  private sheet: CanvasRenderingContext2D | null = null;
  private readonly keptColor: Three<"Color">;

  constructor(private readonly THREE: ThreeModule, private readonly renderer: Three<"WebGLRenderer">, private readonly size: number = CharacterPortraitStudio.SIZE) {
    this.keptColor = new THREE.Color();
  }

  shoot(key: string, make: () => Three<"Object3D">): string | null {
    const cached = this.cache.get(key);
    if (cached) return cached;
    try {
      const url = this.render(make());
      this.cache.set(key, url);
      return url;
    } catch (error) {
      return null;
    }
  }

  forget(): void {
    this.cache.clear();
  }

  protected frame(root: Three<"Object3D">, camera: Three<"PerspectiveCamera">): void {
    const THREE = this.THREE, S = CharacterPortraitStudio;
    const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
    const focus = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y - size.y * S.HEAD_DROP, (box.min.z + box.max.z) / 2);
    const distance = size.y * S.HEAD_HALF / Math.tan(S.FOV / 2 * Math.PI / 180) + size.z * 0.5;
    camera.position.set(focus.x + distance * S.SIDE_SHIFT, focus.y + size.y * S.LIFT, focus.z + distance);
    camera.lookAt(focus);
  }

  private prepare(): void {
    if (this.target) return;
    const THREE = this.THREE, size = this.size, light = CharacterPortraitStudio.LIGHT;
    const target: CharacterPortraitTarget = new THREE.WebGLRenderTarget(size, size, { samples: CharacterPortraitStudio.SAMPLES });
    target.texture.colorSpace = THREE.SRGBColorSpace;
    this.target = target;
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(light.sky, light.ground, light.skyIntensity));
    const sun = new THREE.DirectionalLight(light.sun, light.sunIntensity);
    sun.position.set(-2, 4, 5);
    this.scene.add(sun);
    this.camera = new THREE.PerspectiveCamera(CharacterPortraitStudio.FOV, 1, 0.05, 50);
    this.pixels = new Uint8Array(size * size * 4);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    this.sheet = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  }

  private render(root: Three<"Object3D">): string {
    this.prepare();
    const scene = this.scene as Three<"Scene">, camera = this.camera as Three<"PerspectiveCamera">;
    scene.add(root);
    try {
      root.updateMatrixWorld(true);
      this.frame(root, camera);
      this.capture(scene, camera);
    } finally {
      scene.remove(root);
    }
    return this.toImage();
  }

  private capture(scene: Three<"Scene">, camera: Three<"PerspectiveCamera">): void {
    const renderer = this.renderer, target = this.target as CharacterPortraitTarget, before = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.keptColor);
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, this.size, this.size, this.pixels as Uint8Array);
    } finally {
      renderer.setRenderTarget(before);
      renderer.setClearColor(this.keptColor, alpha);
    }
  }

  private toImage(): string {
    const size = this.size, pixels = this.pixels as Uint8Array, sheet = this.sheet as CanvasRenderingContext2D, image = sheet.createImageData(size, size), row = size * 4;
    for (let y = 0; y < size; y++) image.data.set(pixels.subarray((size - 1 - y) * row, (size - y) * row), y * row);
    sheet.putImageData(image, 0, 0);
    return sheet.canvas.toDataURL("image/png");
  }
}
