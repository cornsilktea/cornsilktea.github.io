"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanSharedTree = void 0;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
class LanSharedTree {
    tree;
    path;
    constructor(root) {
        const source = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "common", "lan-tree.js"), "utf8");
        const loaded = new Function(source + "\nreturn { tree: LanTree, path: LanPath };")();
        this.tree = loaded.tree;
        this.path = loaded.path;
    }
    create() {
        return new this.tree();
    }
}
exports.LanSharedTree = LanSharedTree;
