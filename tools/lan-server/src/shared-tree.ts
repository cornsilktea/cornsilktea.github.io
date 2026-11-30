import { readFileSync } from "node:fs";
import { join } from "node:path";

export type LanJsonValue = null | boolean | number | string | { [key: string]: LanJsonValue };

export interface LanTreeStore {
  get(path: string): LanJsonValue;
  apply(writes: Array<[string, LanJsonValue]>): void;
  copy(): LanTreeStore;
}

interface LanTreeRules {
  new (): LanTreeStore;
  keys(node: LanJsonValue): string[];
  equal(a: LanJsonValue, b: LanJsonValue): boolean;
  normalize(input: unknown, now: number): LanJsonValue;
  hasServerValue(input: unknown): boolean;
}

interface LanPathRules {
  clean(path: string): string;
  covers(outer: string, inner: string): boolean;
}

export class LanSharedTree {
  readonly tree: LanTreeRules;
  readonly path: LanPathRules;

  constructor(root: string) {
    const source = readFileSync(join(root, "common", "lan-tree.js"), "utf8");
    const loaded = new Function(source + "\nreturn { tree: LanTree, path: LanPath };")() as { tree: LanTreeRules; path: LanPathRules };
    this.tree = loaded.tree;
    this.path = loaded.path;
  }

  create(): LanTreeStore {
    return new this.tree();
  }
}
