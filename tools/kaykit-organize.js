const fs = require("fs");
const path = require("path");

class FileTree {
  static list(directory) {
    if (!fs.existsSync(directory)) return [];
    const files = [];
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) files.push(...FileTree.list(fullPath));
      else files.push(fullPath);
    }
    return files;
  }

  static folders(directory) {
    if (!fs.existsSync(directory)) return [];
    return fs.readdirSync(directory, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  }
}

class OrganizedOutput {
  constructor(root) {
    this.root = root;
    this.copied = 0;
    this.missing = [];
  }

  copyFile(source, relativeDestination) {
    const destination = path.join(this.root, relativeDestination);
    if (fs.existsSync(destination)) return;
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(source, destination);
    this.copied++;
  }

  copyTree(source, relativeDestination, include) {
    if (!fs.existsSync(source)) {
      this.missing.push(source);
      return;
    }
    for (const file of FileTree.list(source)) {
      if (include.test(path.basename(file))) this.copyFile(file, path.join(relativeDestination, path.relative(source, file)));
    }
  }
}

class PackJob {
  static MODEL_FILES = /\.(gltf|glb|bin|png|jpg)$/i;
  static IMAGE_FILES = /\.(png|jpg)$/i;

  constructor(collectionRoot, packFolder, slug) {
    this.source = path.join(collectionRoot, packFolder);
    this.slug = slug;
  }

  run(output) {
    this.copyModels(output);
    this.copyAlternateTextures(output);
    this.copyPreviews(output);
  }

  copyModels(output) {
    output.copyTree(path.join(this.source, "Assets", "gltf"), `models/${this.slug}`, PackJob.MODEL_FILES);
  }

  copyAlternateTextures(output) {
    for (const name of ["Textures", path.join("Assets", "textures")]) {
      const folder = path.join(this.source, name);
      if (fs.existsSync(folder)) output.copyTree(folder, `models/${this.slug}/textures`, PackJob.IMAGE_FILES);
    }
  }

  copyPreviews(output) {
    if (!fs.existsSync(this.source)) return;
    for (const name of fs.readdirSync(this.source)) {
      if (PackJob.IMAGE_FILES.test(name)) output.copyFile(path.join(this.source, name), `previews/${this.slug}/${name}`);
    }
  }
}

class ForestJob extends PackJob {
  copyModels(output) {
    const gltf = path.join(this.source, "Assets", "gltf");
    output.copyTree(path.join(gltf, "Color1"), `models/${this.slug}`, PackJob.MODEL_FILES);
    for (const name of fs.readdirSync(gltf)) {
      const fullPath = path.join(gltf, name);
      if (name === "Color1") continue;
      if (fs.statSync(fullPath).isDirectory()) output.copyTree(fullPath, `models/${this.slug}/${name}`, PackJob.MODEL_FILES);
      else output.copyFile(fullPath, `models/${this.slug}/${name}`);
    }
  }
}

class CharacterPackJob extends PackJob {
  constructor(collectionRoot, packFolder, slug, gearSlug, charactersFolder, assetsFolder) {
    super(collectionRoot, packFolder, slug);
    this.gearSlug = gearSlug;
    this.charactersFolder = charactersFolder;
    this.assetsFolder = assetsFolder;
  }

  copyModels(output) {
    output.copyTree(path.join(this.source, this.charactersFolder), `characters/${this.slug}`, /\.glb$/i);
    output.copyTree(path.join(this.source, this.assetsFolder), `models/${this.gearSlug}`, PackJob.MODEL_FILES);
  }

  copyAlternateTextures(output) {
    for (const name of ["Textures", "textures"]) {
      const folder = path.join(this.source, name);
      if (fs.existsSync(folder)) {
        output.copyTree(folder, `characters/${this.slug}/textures`, PackJob.IMAGE_FILES);
        return;
      }
    }
  }

  copyPreviews(output) {
    super.copyPreviews(output);
    const samples = path.join(this.source, "Samples");
    if (fs.existsSync(samples)) output.copyTree(samples, `previews/${this.slug}`, PackJob.IMAGE_FILES);
  }
}

class MysteryCharacterJob {
  static CHARACTER_FOLDER = /^characters?$/i;
  static TEXTURE_FOLDER = /^(extra )?textures?$/i;

  constructor(source) {
    this.source = source;
    this.slug = path.basename(source).replace(/^.* - /, "").trim().toLowerCase().replace(/\s+/g, "-");
  }

  static all(collectionRoot) {
    const jobs = [];
    for (const series of FileTree.folders(collectionRoot).filter((name) => /Mystery Monthly/.test(name))) {
      const seriesRoot = path.join(collectionRoot, series);
      for (const month of FileTree.folders(seriesRoot).filter((name) => /^\d+ - /.test(name))) jobs.push(new MysteryCharacterJob(path.join(seriesRoot, month)));
    }
    return jobs;
  }

  run(output) {
    for (const folder of FileTree.folders(this.source)) {
      const fullPath = path.join(this.source, folder);
      if (MysteryCharacterJob.CHARACTER_FOLDER.test(folder)) this.copyCharacters(output, fullPath);
      else if (/^assets$/i.test(folder)) output.copyTree(path.join(fullPath, "gltf"), `models/mystery-gear/${this.slug}`, PackJob.MODEL_FILES);
      else if (MysteryCharacterJob.TEXTURE_FOLDER.test(folder)) output.copyTree(fullPath, `characters/mystery/${this.slug}/textures`, PackJob.IMAGE_FILES);
    }
    for (const name of fs.readdirSync(this.source)) {
      if (PackJob.IMAGE_FILES.test(name)) output.copyFile(path.join(this.source, name), `previews/mystery/${this.slug}-${name}`);
    }
  }

  copyCharacters(output, folder) {
    const gltf = path.join(folder, "gltf");
    output.copyTree(fs.existsSync(gltf) ? gltf : folder, `characters/mystery/${this.slug}`, PackJob.MODEL_FILES);
  }
}

class SinglePackJob {
  constructor(source, folders, licenseName) {
    this.source = source;
    this.folders = folders;
    this.licenseName = licenseName;
  }

  run(output) {
    for (const [from, to] of this.folders) output.copyTree(path.join(this.source, from), to, PackJob.MODEL_FILES);
    const license = path.join(this.source, "License.txt");
    if (fs.existsSync(license)) output.copyFile(license, `licenses/${this.licenseName}`);
  }
}

class OrganizePlan {
  constructor(downloadRoot) {
    this.downloadRoot = downloadRoot;
    this.collectionRoot = path.join(downloadRoot, "The Complete KayKit Collection v8", "The Complete KayKit Collection v8");
  }

  propPacks() {
    return [
      ["KayKit Block Bits 1.0", "blocks"],
      ["KayKit Board Game Bits 1.0", "boardgame"],
      ["KayKit City Builder Bits 1.0", "city"],
      ["KayKit Dungeon Pack 1.1", "dungeon"],
      ["KayKit Fantasy Weapons Bits 1.0", "weapons"],
      ["KayKit Furniture Bits 1.0", "furniture"],
      ["KayKit Halloween Bits 1.0", "halloween"],
      ["KayKit Holiday Bits 1.0", "holiday"],
      ["KayKit Medieval Hexagon Pack 1.0.1", "medieval-hexagon"],
      ["KayKit Mixed Bag 1", "mixed-bag"],
      ["KayKit Mixed Bag 2", "mixed-bag-2"],
      ["KayKit Platformer Pack 1.0", "platformer"],
      ["KayKit Prototype Bits 1.1", "prototype"],
      ["KayKit Resource Bits 1.0", "resources"],
      ["KayKit Restaurant Bits 1.0", "restaurant"],
      ["KayKit RPG Tools Bits 1.0", "rpg-tools"],
      ["KayKit Space Base Bits 1.0", "space-base"],
    ].map(([folder, slug]) => new PackJob(this.collectionRoot, folder, slug));
  }

  characterJobs() {
    const root = this.collectionRoot;
    return [
      new ForestJob(root, "KayKit Forest Nature Pack 1.0", "forest-nature"),
      new CharacterPackJob(root, "KayKit Adventurers 2.0", "adventurers", "adventurer-gear", "Characters/gltf", "Assets/gltf"),
      new CharacterPackJob(root, "KayKit Skeletons 1.1", "skeletons", "skeleton-gear", "characters/gltf", "assets/gltf"),
      ...MysteryCharacterJob.all(root),
    ];
  }

  singlePacks() {
    const root = this.collectionRoot;
    const download = (name) => path.join(this.downloadRoot, name);
    return [
      new SinglePackJob(path.join(root, "KayKit Character Animations 1.1"), [
        ["Animations/gltf/Rig_Medium", "animations/rig-medium"],
        ["Animations/gltf/Rig_Large", "animations/rig-large"],
        ["Mannequin Character/characters", "characters/mannequin"],
      ], "KayKit-CharacterAnimations.txt"),
      new SinglePackJob(download("Santa_1.1"), [["characters", "characters/santa"], ["assets/gltf", "models/santa-gear"], ["textures", "characters/santa/textures"]], "KayKit-Santa.txt"),
      new SinglePackJob(download("PrototypePete_1.1"), [["gltf", "characters/prototype-pete-1.1"]], "KayKit-PrototypePete.txt"),
      new SinglePackJob(download("Character (Mannequin)"), [["gltf", "characters/classic-mannequin"], ["textures", "characters/classic-mannequin/textures"]], "KayKit-CharacterMannequin.txt"),
    ];
  }

  jobs() {
    return [...this.propPacks(), ...this.characterJobs(), ...this.singlePacks()];
  }

  run(output) {
    for (const job of this.jobs()) job.run(output);
    output.copyFile(path.join(this.collectionRoot, "License.txt"), "licenses/KayKit-CC0.txt");
  }
}

class LegacyCarryOver {
  static FOLDERS = ["models", "characters", "animations"];

  constructor(previousRoot) {
    this.previousRoot = previousRoot;
  }

  run(output) {
    const carried = new Map();
    for (const folder of LegacyCarryOver.FOLDERS) {
      for (const file of FileTree.list(path.join(this.previousRoot, folder))) {
        const relative = path.relative(this.previousRoot, file);
        if (path.basename(file) === "desktop.ini" || fs.existsSync(path.join(output.root, relative))) continue;
        output.copyFile(file, relative);
        const parent = path.dirname(relative);
        carried.set(parent, (carried.get(parent) || 0) + 1);
      }
    }
    for (const [folder, count] of carried) console.log(`  옛 정리본에서 이어받음: ${folder} ${count}개`);
  }
}

class ReferenceChecker {
  constructor(root) {
    this.root = root;
  }

  run() {
    const models = FileTree.list(this.root).filter((file) => file.toLowerCase().endsWith(".gltf"));
    const broken = [];
    for (const file of models) {
      const json = JSON.parse(fs.readFileSync(file, "utf8"));
      for (const item of [...(json.buffers || []), ...(json.images || [])]) {
        if (!item.uri || item.uri.startsWith("data:")) continue;
        if (!fs.existsSync(path.join(path.dirname(file), decodeURIComponent(item.uri)))) broken.push(`${path.relative(this.root, file)} -> ${item.uri}`);
      }
    }
    console.log(`.gltf ${models.length}개 검사, 끊어진 연결 ${broken.length}개`);
    for (const line of broken.slice(0, 20)) console.log("  " + line);
  }
}

class OrganizeCommand {
  run(downloadRoot, outputRoot, previousRoot) {
    const output = new OrganizedOutput(outputRoot);
    new OrganizePlan(downloadRoot).run(output);
    if (previousRoot) new LegacyCarryOver(previousRoot).run(output);
    console.log(`복사한 파일 ${output.copied}개, 없는 원본 폴더 ${output.missing.length}개`);
    for (const line of output.missing) console.log("  없음: " + line);
    new ReferenceChecker(outputRoot).run();
  }
}

new OrganizeCommand().run(process.argv[2], process.argv[3], process.argv[4]);
