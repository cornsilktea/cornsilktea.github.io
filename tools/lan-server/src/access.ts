import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { LanJsonValue, LanSharedTree, LanTreeStore } from "./shared-tree";

export interface LanGuard {
  allows(path: string): boolean;
  mayWrite(writes: Array<[string, LanJsonValue]>, tree: LanTreeStore): boolean;
}

export class LanOpenGuard implements LanGuard {
  allows(): boolean {
    return true;
  }

  mayWrite(): boolean {
    return true;
  }
}

export class LanRoutes {
  readonly localRoots: string[] = [];
  readonly teacherOnly: string[][] = [];

  constructor(root: string, readonly shared: LanSharedTree) {
    const games = join(root, "games");
    readdirSync(games)
      .map((name) => join(games, name, "lan-routes.json"))
      .filter((file) => existsSync(file))
      .forEach((file) => this.add(JSON.parse(readFileSync(file, "utf8")) as { localRoots?: string[]; teacherOnly?: string[] }));
  }

  private add(routes: { localRoots?: string[]; teacherOnly?: string[] }): void {
    this.localRoots.push(...(routes.localRoots || []).map((path) => this.shared.path.clean(path)));
    this.teacherOnly.push(...(routes.teacherOnly || []).map((path) => this.shared.path.clean(path).split("/")));
  }
}

export class LanStudentGuard implements LanGuard {
  constructor(private readonly routes: LanRoutes, private readonly teacher: boolean) {}

  allows(path: string): boolean {
    return this.routes.localRoots.some((root) => this.routes.shared.path.covers(root, path));
  }

  mayWrite(writes: Array<[string, LanJsonValue]>, tree: LanTreeStore): boolean {
    if (!writes.every(([path]) => this.allows(path))) return false;
    if (this.teacher) return true;
    const after = tree.copy();
    after.apply(writes);
    return writes.every(([path]) => this.routes.teacherOnly.every((pattern) => this.untouched(pattern, path, tree, after)));
  }

  private untouched(pattern: string[], path: string, before: LanTreeStore, after: LanTreeStore): boolean {
    const parts = path ? path.split("/") : [];
    if (!parts.slice(0, pattern.length).every((part, index) => pattern[index] === "*" || pattern[index] === part)) return true;
    return this.locations(pattern, parts.slice(0, pattern.length), after).every((location) => {
      const value = after.get(location);
      return value === null || this.routes.shared.tree.equal(value, before.get(location));
    });
  }

  private locations(pattern: string[], known: string[], tree: LanTreeStore): string[] {
    if (known.length === pattern.length) return [known.join("/")];
    const next = pattern[known.length];
    const choices = next === "*" ? this.routes.shared.tree.keys(tree.get(known.join("/"))) : [next];
    return choices.flatMap((key) => this.locations(pattern, [...known, key], tree));
  }
}
