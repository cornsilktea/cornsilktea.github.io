// 데이터베이스규칙.json 의 규칙을 흉내 내어 쓰기를 허용할지 판정한다(contest-live-lab.js·contest-rules-unit.js 가 쓴다).
// 실제 Firebase 가 아니라 규칙 글자를 자바스크립트로 읽는 흉내라, 게시한 뒤 실제 태블릿 확인은 따로 해야 한다.
const fs = require("fs"), path = require("path");

class RuleText {
  constructor(text) { this.text = text; }
  matches(pattern) { return pattern.test(this.text); }
  endsWith(tail) { return this.text.endsWith(tail); }
  toLowerCase() { return new RuleText(this.text.toLowerCase()); }
  replace(from, to) { return new RuleText(this.text.split(from).join(to)); }
  toString() { return this.text; }
}

class RuleSnapshot {
  constructor(tree, parts) { this.tree = tree; this.parts = parts; }
  raw() { return this.parts.reduce((node, key) => (node && typeof node === "object" && node[key] !== undefined ? node[key] : null), this.tree); }
  val() { return this.raw(); }
  exists() { return this.raw() !== null; }
  child(name) { return new RuleSnapshot(this.tree, this.parts.concat(String(name).split("/"))); }
  parent() { return new RuleSnapshot(this.tree, this.parts.slice(0, -1)); }
  isString() { return typeof this.raw() === "string"; }
  isNumber() { return typeof this.raw() === "number"; }
  isBoolean() { return typeof this.raw() === "boolean"; }
  hasChildren(names) { const node = this.raw(); return Boolean(node) && typeof node === "object" && names.every((name) => node[name] !== undefined && node[name] !== null); }
}

class RulesJudge {
  constructor(root) { this.rules = JSON.parse(fs.readFileSync(path.join(root, "데이터베이스규칙.json"), "utf8")).rules; }

  static written(tree, updates) {
    const next = JSON.parse(JSON.stringify(tree));
    for (const [parts, value] of updates) {
      const parent = parts.slice(0, -1).reduce((node, key) => (node[key] = node[key] && typeof node[key] === "object" ? node[key] : {}), next);
      if (value === null) delete parent[parts[parts.length - 1]]; else parent[parts[parts.length - 1]] = JSON.parse(JSON.stringify(value));
    }
    return next;
  }

  allows(tree, updates, auth) {
    const next = RulesJudge.written(tree, updates);
    return updates.every(([parts, value]) => this.canWrite(tree, next, parts, auth) && (value === null || this.isValid(tree, next, parts, auth)));
  }

  canWrite(tree, next, parts, auth) {
    return this.along(parts).some((step) => step.rule[".write"] !== undefined && this.judge(step.rule[".write"], tree, next, step, auth));
  }

  isValid(tree, next, parts, auth) {
    const steps = this.along(parts);
    if (!steps.every((step) => this.passes(step, tree, next, auth))) return false;
    return steps.length <= parts.length || this.childrenValid(steps[steps.length - 1], tree, next, auth);
  }

  childrenValid(step, tree, next, auth) {
    const node = new RuleSnapshot(next, step.parts).raw();
    if (!node || typeof node !== "object") return true;
    return Object.keys(node).every((key) => { const inner = this.enter(step, key); return !inner || (this.passes(inner, tree, next, auth) && this.childrenValid(inner, tree, next, auth)); });
  }

  passes(step, tree, next, auth) { return step.rule[".validate"] === undefined || this.judge(step.rule[".validate"], tree, next, step, auth); }

  along(parts) {
    const steps = [{ rule: this.rules, parts: [], names: {} }];
    for (const key of parts) { const inner = this.enter(steps[steps.length - 1], key); if (!inner) break; steps.push(inner); }
    return steps;
  }

  enter(step, key) {
    const wild = Object.keys(step.rule).find((name) => name.startsWith("$"));
    const rule = step.rule[key] !== undefined ? step.rule[key] : wild ? step.rule[wild] : null;
    if (!rule) return null;
    return { rule, parts: step.parts.concat(key), names: step.rule[key] === undefined ? Object.assign({}, step.names, { [wild]: key }) : step.names };
  }

  judge(rule, tree, next, step, auth) {
    if (typeof rule === "boolean") return rule;
    const source = rule.replace(/\.val\(\)\.matches\(/g, ".val().toString().matches(");
    const names = Object.keys(step.names);
    const wrapped = auth && { uid: auth.uid, token: { email: auth.email ? new RuleText(auth.email) : null, email_verified: true } };
    const run = new Function("auth", "root", "data", "newData", "now", ...names, "return (" + RulesJudge.withTextMatches(source) + ");");
    try {
      return run(wrapped, new RuleSnapshot(tree, []), new RuleSnapshot(tree, step.parts), new RuleSnapshot(next, step.parts), Date.now(), ...names.map((name) => new RuleText(step.names[name]))) === true;
    } catch (error) { return false; }
  }

  static withTextMatches(source) { return source.replace(/newData\.val\(\)\.toString\(\)\.matches\((\/.*?\/)\)/g, "$1.test(newData.val())"); }
}

module.exports = { RulesJudge };
