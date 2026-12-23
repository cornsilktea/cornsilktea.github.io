"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LanStudentGuard = exports.LanRoutes = exports.LanOpenGuard = void 0;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const student_activity_1 = require("./student-activity");
class LanOpenGuard {
    allows() {
        return true;
    }
    mayWrite() {
        return true;
    }
}
exports.LanOpenGuard = LanOpenGuard;
class LanRoutes {
    shared;
    localRoots = [];
    teacherOnly = [];
    catalog = new student_activity_1.LanGameCatalog();
    constructor(root, shared) {
        this.shared = shared;
        const games = (0, node_path_1.join)(root, "games");
        (0, node_fs_1.readdirSync)(games)
            .filter((name) => (0, node_fs_1.existsSync)((0, node_path_1.join)(games, name, "lan-routes.json")))
            .forEach((name) => this.add(name, JSON.parse((0, node_fs_1.readFileSync)((0, node_path_1.join)(games, name, "lan-routes.json"), "utf8"))));
    }
    add(folder, routes) {
        const roots = (routes.localRoots || []).map((path) => this.shared.path.clean(path));
        this.localRoots.push(...roots);
        this.catalog.add(folder, routes.title || folder, roots);
        this.teacherOnly.push(...(routes.teacherOnly || []).map((path) => this.shared.path.clean(path).split("/")));
    }
}
exports.LanRoutes = LanRoutes;
class LanStudentGuard {
    routes;
    teacher;
    constructor(routes, teacher) {
        this.routes = routes;
        this.teacher = teacher;
    }
    allows(path) {
        return this.routes.localRoots.some((root) => this.routes.shared.path.covers(root, path));
    }
    mayWrite(writes, tree) {
        if (!writes.every(([path]) => this.allows(path)))
            return false;
        if (this.teacher)
            return true;
        const after = tree.copy();
        after.apply(writes);
        return writes.every(([path]) => this.routes.teacherOnly.every((pattern) => this.untouched(pattern, path, tree, after)));
    }
    untouched(pattern, path, before, after) {
        const parts = path ? path.split("/") : [];
        if (!parts.slice(0, pattern.length).every((part, index) => pattern[index] === "*" || pattern[index] === part))
            return true;
        return this.locations(pattern, parts.slice(0, pattern.length), after).every((location) => {
            const value = after.get(location);
            return value === null || this.routes.shared.tree.equal(value, before.get(location));
        });
    }
    locations(pattern, known, tree) {
        if (known.length === pattern.length)
            return [known.join("/")];
        const next = pattern[known.length];
        const choices = next === "*" ? this.routes.shared.tree.keys(tree.get(known.join("/"))) : [next];
        return choices.flatMap((key) => this.locations(pattern, [...known, key], tree));
    }
}
exports.LanStudentGuard = LanStudentGuard;
