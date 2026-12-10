/**
 * The shared helper for class guards: tests that keep a whole class of bug out of pdd-kit's shipped code by making one
 * module the only way to do a risky thing, and failing CI on any other call site. Each class keeps one guard file,
 * `<class>.test.ts`, and its allowlist, `<class>.allow.json`, in this folder. The same file serves a repository that is
 * one package at its root (tests/class-guards/support) and one with its packages under packages/
 * (packages/core/test/class-guards/support).
 *
 * A rule finds hits in the shipped sources with ts-morph, whose type checker it may use. A hit the allowlist doesn't hold
 * fails, and so does an allowlist entry that allows more hits than remain, so the allowlist can only shrink.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, posix, relative, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { Node, Project, ts, type CompilerOptions, type SourceFile } from "ts-morph";

/** One place a rule found: its file from the repository's root with `/`, the declaration it sits in, its line, its code. */
export type Hit = { file: string; symbol: string; line: number; text: string; detail?: string };

/** A class rule: its id (such as `PL-1`), why the class matters, how to fix a hit, and how to find hits. */
export type GuardRule = { id: string; why: string; fix: string; find: (project: Project) => Hit[] };

/** An allowlist entry: `count` hits of `rule` that `symbol` in `file` may keep for now, and why. */
export type AllowEntry = { rule: string; file: string; symbol: string; count: number; reason: string };

/** The repository's root: the nearest folder above this file that holds `.git`, a folder or, in a worktree, a file. */
export const repositoryRoot = (() => {
  for (let folder = dirname(fileURLToPath(import.meta.url)); ; folder = dirname(folder)) {
    if (existsSync(join(folder, ".git"))) return folder;
    if (dirname(folder) === folder) throw new Error("class guards run inside a git checkout of pdd-kit");
  }
})();

/** Whether the repository keeps its packages under packages/, or is one package at its root. */
const monorepo = existsSync(join(repositoryRoot, "packages", "core", "src"));

const code = "{ts,mts,cts,mjs,cjs,js}";

const isFolder = (path: string) => {
  try {
    return statSync(join(repositoryRoot, path)).isDirectory();
  } catch {
    return false;
  }
};

/**
 * What each package publishes, read from its package.json: each folder or code file its `files` names, and each `bin`.
 * The guards read every code file there, so a new shipped root is guarded without anyone listing it.
 */
function publishedPatterns(): string[] {
  const nested = (folder: string) => existsSync(join(repositoryRoot, folder)) ? readdirSync(join(repositoryRoot, folder)).map(name => `${folder}/${name}/package.json`) : [];
  const manifests = ["package.json", ...nested("packages"), ...nested("crates")];
  const patterns: string[] = [];
  for (const manifest of manifests) {
    if (!existsSync(join(repositoryRoot, manifest))) continue;
    const folder = dirname(manifest);
    const { files = [], bin = {} } = JSON.parse(readFileSync(join(repositoryRoot, manifest), "utf8")) as { files?: string[]; bin?: string | Record<string, string> };
    const named = [...files, ...typeof bin === "string" ? [bin] : Object.values(bin)];
    for (const entry of named.filter(entry => !entry.startsWith("!"))) {
      const path = posix.normalize(posix.join(folder, entry)).replace(/\/$/, "");
      if (isFolder(path)) patterns.push(`${path}/**/*.${code}`);
      else if (/\.[cm]?[jt]s$/.test(path)) patterns.push(path);
    }
  }
  return patterns;
}

/**
 * The production code the guards read: what the packages publish, plus code that runs in production without being
 * published. With packages under packages/, that's the agent plugins (their `.plugin-root` folders too, which a glob
 * skips unless named) and the release scripts; at a root package, the scripts and the deploy code installed on the
 * service's machines. Tests, declarations and generated files are left out.
 */
const shippedPatterns = [
  ...publishedPatterns(),
  ...monorepo ? [`apps/**/*.${code}`, `apps/*/.plugin-root/**/*.${code}`, `scripts/**/*.${code}`] : [`scripts/**/*.${code}`, `deploy/**/*.${code}`],
];

/** The test code: suites, their support, and each test beside the code it tests. */
const testPatterns = monorepo
  ? [`tests/**/*.${code}`, `packages/*/test/**/*.${code}`, "packages/*/src/**/*.test.ts", `apps/*/test/**/*.${code}`]
  : [`tests/**/*.${code}`, "src/**/*.test.ts"];

/** Files generated from other sources, which their sources' guards already cover. */
const generated = new Set([
  "src/backends/trust-kit/body.mjs",
  "src/backends/verus/trust-gate-body.mjs",
  "packages/core/src/backends/trust-kit/body.mjs",
  "packages/core/src/backends/verus/trust-gate-body.mjs",
]);

/**
 * Left out of both projects: generated files, installed packages, workflows' generated gate, declarations, fixtures,
 * skills' vendored copies, and the tool set's build scripts (scripts/tools), which run only on GitHub-hosted runners in
 * their own staging folders, never in a user's project or on a user's machine: a release archive leaves them out
 * (scripts/release-archive.mjs).
 */
const leftOut = (file: string) =>
  generated.has(file) || /(^|\/)node_modules\//.test(file) || file.startsWith(".github/") || /\.d\.[cm]?ts$/.test(file) || file.includes("/fixtures/")
  || file.startsWith("apps/") && file.includes("/skills/") || file.startsWith("scripts/tools/");
const testFile = (file: string) => /\.test\.[cm]?[jt]s$/.test(file) || /(^|\/)tests?\//.test(file);

/** The compiler options the guards read with: the repository's tsconfig, with JavaScript read too and nothing emitted. */
const compilerOptions: CompilerOptions = { allowJs: true, checkJs: false, noEmit: true };

/** Where each project's files are named from, so a hit names its file the same way in a real or an in-memory project. */
const roots = new WeakMap<Project, string>();

/**
 * Reads the files `patterns` name. A pattern with no wildcard is one file, added on its own: as a glob, ts-morph would
 * walk every folder under the file's own folder, which for a root file such as index.ts is the whole checkout, and a
 * build removing a folder under target/ during that walk fails the read.
 */
function readProject(patterns: readonly string[], keep: (file: string) => boolean): Project {
  const project = new Project({ tsConfigFilePath: join(repositoryRoot, "tsconfig.json"), skipAddingFilesFromTsConfig: true, compilerOptions });
  for (const pattern of patterns) {
    if (/[*?{[]/.test(pattern)) project.addSourceFilesAtPaths(join(repositoryRoot, pattern));
    else project.addSourceFileAtPathIfExists(join(repositoryRoot, pattern));
  }
  roots.set(project, repositoryRoot);
  for (const file of project.getSourceFiles()) if (!keep(repositoryPath(project, file))) project.removeSourceFile(file);
  return project;
}

let shipped: Project | undefined;
let tests: Project | undefined;

/** A ts-morph Project, type checker included, over the production code (see `shippedPatterns`); built once per test process. */
export function sourceProject(): Project {
  return shipped ??= readProject(shippedPatterns, file => !leftOut(file) && !testFile(file));
}

/** A ts-morph Project over the test code (see `testPatterns`), fixtures left out; for rules about the tests themselves. */
export function testProject(): Project {
  return tests ??= readProject(testPatterns, file => !leftOut(file) && testFile(file));
}

function repositoryPath(project: Project, file: SourceFile): string {
  return relative(roots.get(project) ?? repositoryRoot, file.getFilePath()).split(sep).join("/");
}

/** The declaration `node` sits in, outermost first and joined by `.`, such as `runGit` or `Planner.attach`; `<module>` at top level. */
export function enclosingSymbol(node: Node): string {
  const names: string[] = [];
  for (let at: Node | undefined = node.getParent(); at; at = at.getParent()) {
    const name = declaredName(at);
    if (name) names.unshift(name);
  }
  return names.length ? names.join(".") : "<module>";
}

function declaredName(node: Node): string | undefined {
  if (Node.isFunctionDeclaration(node) || Node.isClassDeclaration(node) || Node.isMethodDeclaration(node) || Node.isGetAccessorDeclaration(node) || Node.isSetAccessorDeclaration(node)) return node.getName();
  if (Node.isConstructorDeclaration(node)) return "constructor";
  if ((Node.isVariableDeclaration(node) || Node.isPropertyAssignment(node) || Node.isPropertyDeclaration(node)) && isFunctionLike(node.getInitializer())) return node.getName();
  return undefined;
}

const isFunctionLike = (node: Node | undefined) => !!node && (Node.isArrowFunction(node) || Node.isFunctionExpression(node) || Node.isClassExpression(node));

/** A hit at `node`, with its code on one line and cut to 160 characters. */
export function hit(node: Node, detail?: string): Hit {
  const text = node.getText().replace(/\s+/g, " ").trim();
  return {
    file: repositoryPath(node.getSourceFile().getProject(), node.getSourceFile()),
    symbol: enclosingSymbol(node),
    line: node.getStartLineNumber(),
    text: text.length > 160 ? `${text.slice(0, 159)}…` : text,
    ...detail === undefined ? {} : { detail },
  };
}

/** What a name or an expression stands for, when it comes from a module: the module, and the export it names if not the whole module. */
type ModuleValue = { module: string; export?: string };

const isFs = (module: string) => module === "fs" || module === "node:fs";

/** Whether `node` is Node's own `require`, not a local name that only shares the spelling. */
const isRequire = (node: Node) =>
  Node.isIdentifier(node) && node.getText() === "require" && (node.getSymbol()?.getDeclarations() ?? []).every(declaration => declaration.getSourceFile().isDeclarationFile());

/** The module a `require("m")`, `import("m")` or `await import("m")` loads, through any parentheses. */
function loadedModule(node: Node): string | undefined {
  if (Node.isParenthesizedExpression(node) || Node.isAwaitExpression(node)) return loadedModule(node.getExpression());
  if (!Node.isCallExpression(node)) return undefined;
  const callee = node.getExpression();
  if (!(isRequire(callee) || callee.getKind() === ts.SyntaxKind.ImportKeyword)) return undefined;
  const [first] = node.getArguments();
  return first && Node.isStringLiteral(first) ? first.getLiteralValue() : undefined;
}

/** One export of `module` bound to a name; `promises` from node:fs is the whole of fs/promises. */
const exported = (module: string, name: string): ModuleValue => name === "promises" && isFs(module) ? { module: `${module}/promises` } : { module, export: name };

/** The declarations in `file` that bind a module or one of its exports: imports, and requires or dynamic imports assigned to names. */
function moduleBindings(file: SourceFile): Map<Node, ModuleValue> {
  const bindings = new Map<Node, ModuleValue>();
  for (const declaration of file.getImportDeclarations()) {
    const module = declaration.getModuleSpecifierValue();
    for (const named of declaration.getNamedImports()) bindings.set(named, exported(module, named.getName()));
    const namespace = declaration.getNamespaceImport();
    if (namespace) bindings.set(namespace.getParentOrThrow(), { module });
    const defaulted = declaration.getDefaultImport();
    if (defaulted) bindings.set(defaulted.getParentOrThrow(), { module });
  }
  for (const variable of file.getDescendantsOfKind(ts.SyntaxKind.VariableDeclaration)) {
    const initializer = variable.getInitializer();
    const module = initializer && loadedModule(initializer);
    if (!module) continue;
    const name = variable.getNameNode();
    if (Node.isIdentifier(name)) bindings.set(variable, { module });
    else if (Node.isObjectBindingPattern(name)) {
      for (const element of name.getElements()) bindings.set(element, exported(module, element.getPropertyNameNode()?.getText() ?? element.getName()));
    }
  }
  return bindings;
}

/** What `node` stands for, followed through the binding its names resolve to (never their spelling), or undefined. */
function moduleValue(node: Node, bindings: Map<Node, ModuleValue>): ModuleValue | undefined {
  if (Node.isParenthesizedExpression(node) || Node.isAwaitExpression(node)) return moduleValue(node.getExpression(), bindings);
  if (Node.isIdentifier(node)) {
    const declaration = node.getSymbol()?.getDeclarations()[0];
    return declaration ? bindings.get(declaration) : undefined;
  }
  if (Node.isPropertyAccessExpression(node)) {
    const owner = moduleValue(node.getExpression(), bindings);
    return owner && owner.export === undefined ? exported(owner.module, node.getName()) : undefined;
  }
  const module = loadedModule(node);
  return module ? { module } : undefined;
}

/**
 * The calls in `project` to functions exported by any of `modules` under any of `names`. A callee is followed to the
 * declaration its name resolves to, so a local function or parameter that only shares a name is never one. It finds
 * `import { spawn } …` and `import { spawn as run } …`; `import * as cp …` or a default import, then `cp.spawn(…)`;
 * `require(…)` or `await import(…)` assigned to a name or destructured, or called on at once; and, for node:fs,
 * `promises` reached as `fs.promises`, imported by name, or destructured. A call through a value passed between
 * modules, or re-exported by another module, is not followed.
 */
export function callsTo(project: Project, modules: readonly string[], names: readonly string[]): Node[] {
  const found: Node[] = [];
  const wanted = new Set(names);
  for (const file of project.getSourceFiles()) {
    const bindings = moduleBindings(file);
    file.forEachDescendant(node => {
      if (!Node.isCallExpression(node)) return;
      const value = moduleValue(node.getExpression(), bindings);
      if (value?.export !== undefined && modules.includes(value.module) && wanted.has(value.export)) found.push(node);
    });
  }
  return found;
}

/** The entries for `rule` in the allowlist at `allowlist`, checked for shape: none when the file doesn't exist. */
export function readAllowlist(rule: string, allowlist: URL): AllowEntry[] {
  if (!existsSync(allowlist)) return [];
  const entries: unknown = JSON.parse(readFileSync(allowlist, "utf8"));
  assert.ok(Array.isArray(entries), `${fileURLToPath(allowlist)} holds a JSON array of { rule, file, symbol, count, reason }`);
  for (const entry of entries as AllowEntry[]) {
    const where = `${fileURLToPath(allowlist)}: ${JSON.stringify(entry)}`;
    assert.ok(typeof entry.rule === "string" && typeof entry.file === "string" && typeof entry.symbol === "string", `${where} names its rule, file and symbol`);
    assert.ok(Number.isInteger(entry.count) && entry.count >= 1, `${where} allows a whole number of hits from 1`);
    assert.ok(typeof entry.reason === "string" && entry.reason.trim().length > 0, `${where} says why`);
  }
  return (entries as AllowEntry[]).filter(entry => entry.rule === rule);
}

/**
 * Compares a rule's hits with its allowlist entries. It reports each hit in a file and symbol with no entry, or more hits
 * there than its entry allows (NEW), and each entry that allows more hits than remain (STALE), so the list only shrinks.
 */
export function checkAllowlist(rule: string, hits: readonly Hit[], allowlist: URL): { problems: string[]; allowed: number } {
  const entries = readAllowlist(rule, allowlist);
  const key = (file: string, symbol: string) => `${file}\u0000${symbol}`;
  const allowed = new Map<string, AllowEntry>();
  for (const entry of entries) {
    assert.ok(!allowed.has(key(entry.file, entry.symbol)), `${fileURLToPath(allowlist)} has two entries for ${rule} in ${entry.file} ${entry.symbol}`);
    allowed.set(key(entry.file, entry.symbol), entry);
  }
  const grouped = new Map<string, Hit[]>();
  for (const found of hits) grouped.set(key(found.file, found.symbol), [...grouped.get(key(found.file, found.symbol)) ?? [], found]);
  const problems: string[] = [];
  for (const [at, found] of [...grouped].sort(([a], [b]) => a.localeCompare(b))) {
    const count = allowed.get(at)?.count ?? 0;
    if (found.length > count) {
      for (const one of found.sort((a, b) => a.line - b.line).slice(count)) {
        problems.push(`NEW    ${rule}  ${one.file}:${one.line} in ${one.symbol}: ${one.text}${one.detail ? ` (${one.detail})` : ""}`);
      }
    }
  }
  for (const entry of entries) {
    const remaining = grouped.get(key(entry.file, entry.symbol))?.length ?? 0;
    if (remaining < entry.count) {
      problems.push(remaining === 0
        ? `STALE  ${rule}  ${entry.file} in ${entry.symbol}: no hit remains, so remove its entry`
        : `STALE  ${rule}  ${entry.file} in ${entry.symbol}: ${remaining} hit(s) remain where ${entry.count} are allowed, so lower its count to ${remaining}`);
    }
  }
  return { problems, allowed: entries.reduce((sum, entry) => sum + entry.count, 0) };
}

/** What a failing rule prints: the problems, why the rule exists, how to fix a hit, and how to allow one that truly can't. */
export function guardMessage(rule: Pick<GuardRule, "id" | "why" | "fix">, problems: readonly string[], allowlist: URL): string {
  return [
    `class guard ${rule.id}: ${rule.why}`,
    ...problems,
    `Fix: ${rule.fix}`,
    `Only a hit that truly can't follow the rule may be allowed, in ${relative(repositoryRoot, fileURLToPath(allowlist)).split(sep).join("/")}, as`,
    `{ "rule": "${rule.id}", "file": "<file>", "symbol": "<symbol>", "count": <hits>, "reason": "<why>" }. The list only shrinks.`,
  ].join("\n");
}

/**
 * Registers a test that fails on any hit of `rule` that `allowlist` doesn't hold, or on a stale entry. The rule reads the
 * production code; with `read` set to `testProject`, the tests themselves; or with `[sourceProject, testProject]`, both,
 * in one test against one allowlist that holds the hits of both.
 */
export function guardRule(rule: GuardRule, allowlist: URL, read: (() => Project) | readonly (() => Project)[] = sourceProject): void {
  const reads = typeof read === "function" ? [read] : read;
  const sources = `${reads.map(one => one === testProject ? "test" : "shipped").join(" and ")} sources`;
  test(`class guard ${rule.id} (${sources}): ${rule.why}`, t => {
    const hits = reads.flatMap(one => rule.find(one()));
    const { problems, allowed } = checkAllowlist(rule.id, hits, allowlist);
    t.diagnostic(`${rule.id}: ${hits.length} hit(s) in the ${sources}, ${allowed} allowed`);
    assert.equal(problems.length, 0, guardMessage(rule, problems, allowlist));
  });
}

/** An in-memory project with the guards' compiler options, holding `files` (paths from the repository's root) and nothing else. */
export function plantedProject(files: Record<string, string>): Project {
  const root = resolve("/repository");
  const project = new Project({
    useInMemoryFileSystem: true,
    compilerOptions: {
      ...compilerOptions,
      strict: true,
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      allowImportingTsExtensions: true,
    },
  });
  for (const [file, text] of Object.entries(files)) project.createSourceFile(join(root, file), text);
  roots.set(project, root);
  return project;
}

/** Runs `rule` on `files` planted in an in-memory project and asserts it finds `expected` hits; returns them. */
export function plantedViolation(rule: GuardRule, files: Record<string, string>, expected: number): Hit[] {
  const hits = rule.find(plantedProject(files));
  assert.equal(hits.length, expected, `${rule.id} on the planted files found ${hits.length} hit(s), not ${expected}:\n${hits.map(found => `${found.file}:${found.line} ${found.text}`).join("\n")}`);
  return hits;
}
