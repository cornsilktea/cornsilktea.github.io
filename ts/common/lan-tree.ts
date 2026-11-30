type LanJson = null | boolean | number | string | { [key: string]: LanJson };
type LanWrite = [string, LanJson];

class LanPath {
  static split(path: string): string[] {
    return String(path || "").split("/").filter(Boolean);
  }

  static clean(path: string): string {
    return LanPath.split(path).join("/");
  }

  static join(base: string, child: string): string {
    return LanPath.clean(base + "/" + child);
  }

  static covers(outer: string, inner: string): boolean {
    return outer === "" || inner === outer || inner.startsWith(outer + "/");
  }

  static key(path: string): string {
    return LanPath.split(path).pop() || "";
  }
}

class LanTree {
  private static readonly INDEX = /^(0|[1-9]\d{0,8})$/;

  constructor(private root: LanJson = null) {}

  copy(): LanTree {
    return new LanTree(this.root);
  }

  get(path: string): LanJson {
    let node = this.root;
    for (const part of LanPath.split(path)) {
      node = LanTree.child(node, part);
      if (node === null) return null;
    }
    return node;
  }

  set(path: string, value: LanJson): void {
    this.root = LanTree.replaced(this.root, LanPath.split(path), value);
  }

  apply(writes: LanWrite[]): void {
    writes.forEach(([path, value]) => this.set(path, value));
  }

  static child(node: LanJson, key: string): LanJson {
    if (node === null || typeof node !== "object" || !Object.prototype.hasOwnProperty.call(node, key)) return null;
    return node[key];
  }

  static keys(node: LanJson): string[] {
    if (node === null || typeof node !== "object") return [];
    return Object.keys(node).sort(LanTree.compareKeys);
  }

  static compareKeys(a: string, b: string): number {
    const first = LanTree.INDEX.test(a);
    const second = LanTree.INDEX.test(b);
    if (first && second) return Number(a) - Number(b);
    if (first !== second) return first ? -1 : 1;
    return a < b ? -1 : a > b ? 1 : 0;
  }

  static equal(a: LanJson, b: LanJson): boolean {
    if (a === b) return true;
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && LanTree.equal(a[key], b[key]));
  }

  static normalize(input: unknown, now: number): LanJson {
    if (input === null) return null;
    if (typeof input === "boolean" || typeof input === "string") return input;
    if (typeof input === "number") {
      if (!Number.isFinite(input)) throw new Error("저장할 수 없는 숫자: " + input);
      return input;
    }
    if (typeof input !== "object") throw new Error("저장할 수 없는 값: " + typeof input);
    const source = input as Record<string, unknown>;
    if (source[".sv"] === "timestamp") return now;
    const result: { [key: string]: LanJson } = {};
    let filled = false;
    Object.keys(source).forEach((key) => {
      if (key === "__proto__") return;
      const value = LanTree.normalize(source[key], now);
      if (value === null) return;
      result[key] = value;
      filled = true;
    });
    return filled ? result : null;
  }

  static hasServerValue(input: unknown): boolean {
    if (input === null || typeof input !== "object") return false;
    const source = input as Record<string, unknown>;
    return source[".sv"] !== undefined || Object.keys(source).some((key) => LanTree.hasServerValue(source[key]));
  }

  static plain(node: LanJson): unknown {
    if (node === null || typeof node !== "object") return node;
    const keys = LanTree.keys(node);
    const dense = keys.every((key) => LanTree.INDEX.test(key)) && Number(keys[keys.length - 1]) < keys.length * 2;
    const result: Record<string, unknown> | unknown[] = dense ? new Array(Number(keys[keys.length - 1]) + 1).fill(null) : {};
    keys.forEach((key) => ((result as Record<string, unknown>)[key] = LanTree.plain(node[key])));
    return result;
  }

  private static replaced(node: LanJson, parts: string[], value: LanJson): LanJson {
    if (!parts.length) return value;
    const [head, ...rest] = parts;
    const current = LanTree.child(node, head);
    const next = LanTree.replaced(current, rest, value);
    if (next === current) return node;
    const result: { [key: string]: LanJson } = node !== null && typeof node === "object" ? { ...node } : {};
    if (next === null) delete result[head];
    else result[head] = next;
    return Object.keys(result).length ? result : null;
  }
}
