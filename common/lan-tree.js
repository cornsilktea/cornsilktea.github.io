"use strict";
class LanPath {
    static split(path) {
        return String(path || "").split("/").filter(Boolean);
    }
    static clean(path) {
        return LanPath.split(path).join("/");
    }
    static join(base, child) {
        return LanPath.clean(base + "/" + child);
    }
    static covers(outer, inner) {
        return outer === "" || inner === outer || inner.startsWith(outer + "/");
    }
    static key(path) {
        return LanPath.split(path).pop() || "";
    }
}
class LanTree {
    constructor(root = null) {
        this.root = root;
    }
    copy() {
        return new LanTree(this.root);
    }
    get(path) {
        let node = this.root;
        for (const part of LanPath.split(path)) {
            node = LanTree.child(node, part);
            if (node === null)
                return null;
        }
        return node;
    }
    set(path, value) {
        this.root = LanTree.replaced(this.root, LanPath.split(path), value);
    }
    apply(writes) {
        writes.forEach(([path, value]) => this.set(path, value));
    }
    static child(node, key) {
        if (node === null || typeof node !== "object" || !Object.prototype.hasOwnProperty.call(node, key))
            return null;
        return node[key];
    }
    static keys(node) {
        if (node === null || typeof node !== "object")
            return [];
        return Object.keys(node).sort(LanTree.compareKeys);
    }
    static compareKeys(a, b) {
        const first = LanTree.INDEX.test(a);
        const second = LanTree.INDEX.test(b);
        if (first && second)
            return Number(a) - Number(b);
        if (first !== second)
            return first ? -1 : 1;
        return a < b ? -1 : a > b ? 1 : 0;
    }
    static equal(a, b) {
        if (a === b)
            return true;
        if (a === null || b === null || typeof a !== "object" || typeof b !== "object")
            return false;
        const keys = Object.keys(a);
        return keys.length === Object.keys(b).length && keys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && LanTree.equal(a[key], b[key]));
    }
    static normalize(input, now) {
        if (input === null)
            return null;
        if (typeof input === "boolean" || typeof input === "string")
            return input;
        if (typeof input === "number") {
            if (!Number.isFinite(input))
                throw new Error("저장할 수 없는 숫자: " + input);
            return input;
        }
        if (typeof input !== "object")
            throw new Error("저장할 수 없는 값: " + typeof input);
        const source = input;
        if (source[".sv"] === "timestamp")
            return now;
        const result = {};
        let filled = false;
        Object.keys(source).forEach((key) => {
            if (key === "__proto__")
                return;
            const value = LanTree.normalize(source[key], now);
            if (value === null)
                return;
            result[key] = value;
            filled = true;
        });
        return filled ? result : null;
    }
    static hasServerValue(input) {
        if (input === null || typeof input !== "object")
            return false;
        const source = input;
        return source[".sv"] !== undefined || Object.keys(source).some((key) => LanTree.hasServerValue(source[key]));
    }
    static plain(node) {
        if (node === null || typeof node !== "object")
            return node;
        const keys = LanTree.keys(node);
        const dense = keys.every((key) => LanTree.INDEX.test(key)) && Number(keys[keys.length - 1]) < keys.length * 2;
        const result = dense ? new Array(Number(keys[keys.length - 1]) + 1).fill(null) : {};
        keys.forEach((key) => (result[key] = LanTree.plain(node[key])));
        return result;
    }
    static replaced(node, parts, value) {
        if (!parts.length)
            return value;
        const [head, ...rest] = parts;
        const current = LanTree.child(node, head);
        const next = LanTree.replaced(current, rest, value);
        if (next === current)
            return node;
        const result = node !== null && typeof node === "object" ? { ...node } : {};
        if (next === null)
            delete result[head];
        else
            result[head] = next;
        return Object.keys(result).length ? result : null;
    }
}
LanTree.INDEX = /^(0|[1-9]\d{0,8})$/;
