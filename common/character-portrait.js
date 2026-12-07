"use strict";
class CharacterPortraitStudio {
    constructor(THREE, renderer, size = CharacterPortraitStudio.SIZE) {
        this.THREE = THREE;
        this.renderer = renderer;
        this.size = size;
        this.cache = new Map();
        this.target = null;
        this.scene = null;
        this.camera = null;
        this.pixels = null;
        this.sheet = null;
        this.keptColor = new THREE.Color();
    }
    shoot(key, make) {
        const cached = this.cache.get(key);
        if (cached)
            return cached;
        try {
            const url = this.render(make());
            this.cache.set(key, url);
            return url;
        }
        catch (error) {
            return null;
        }
    }
    forget() {
        this.cache.clear();
    }
    frame(root, camera) {
        const THREE = this.THREE, S = CharacterPortraitStudio;
        const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
        const focus = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y - size.y * S.HEAD_DROP, (box.min.z + box.max.z) / 2);
        const distance = size.y * S.HEAD_HALF / Math.tan(S.FOV / 2 * Math.PI / 180) + size.z * 0.5;
        camera.position.set(focus.x + distance * S.SIDE_SHIFT, focus.y + size.y * S.LIFT, focus.z + distance);
        camera.lookAt(focus);
    }
    prepare() {
        if (this.target)
            return;
        const THREE = this.THREE, size = this.size, light = CharacterPortraitStudio.LIGHT;
        const target = new THREE.WebGLRenderTarget(size, size, { samples: CharacterPortraitStudio.SAMPLES });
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
        this.sheet = canvas.getContext("2d", { willReadFrequently: true });
    }
    render(root) {
        this.prepare();
        const scene = this.scene, camera = this.camera;
        scene.add(root);
        try {
            root.updateMatrixWorld(true);
            this.frame(root, camera);
            this.capture(scene, camera);
        }
        finally {
            scene.remove(root);
        }
        return this.toImage();
    }
    capture(scene, camera) {
        const renderer = this.renderer, target = this.target, before = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
        renderer.getClearColor(this.keptColor);
        try {
            renderer.setRenderTarget(target);
            renderer.setClearColor(0x000000, 0);
            renderer.clear();
            renderer.render(scene, camera);
            renderer.readRenderTargetPixels(target, 0, 0, this.size, this.size, this.pixels);
        }
        finally {
            renderer.setRenderTarget(before);
            renderer.setClearColor(this.keptColor, alpha);
        }
    }
    toImage() {
        const size = this.size, pixels = this.pixels, sheet = this.sheet, image = sheet.createImageData(size, size), row = size * 4;
        for (let y = 0; y < size; y++)
            image.data.set(pixels.subarray((size - 1 - y) * row, (size - y) * row), y * row);
        sheet.putImageData(image, 0, 0);
        return sheet.canvas.toDataURL("image/png");
    }
}
CharacterPortraitStudio.SIZE = 160;
CharacterPortraitStudio.SAMPLES = 4;
CharacterPortraitStudio.LIGHT = { sky: 0xfff6e4, ground: 0x5a6a50, skyIntensity: 1.4, sun: 0xffefd2, sunIntensity: 1.3 };
CharacterPortraitStudio.FOV = 26;
CharacterPortraitStudio.HEAD_DROP = 0.24;
CharacterPortraitStudio.HEAD_HALF = 0.42;
CharacterPortraitStudio.SIDE_SHIFT = 0.18;
CharacterPortraitStudio.LIFT = 0.04;
