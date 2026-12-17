/**
 * The shared helper for class guards: tests that keep a whole class of bug out of pdd-kit's shipped code by making one
 * module the only way to do a risky thing, and failing CI on any other call site. Each class keeps one guard file,
 * `<class>.test.ts`, and its allowlist, `<class>.allow.json`, in this folder. The same file serves a repository that is
 * one package at its root (tests/class-guards/support) and one with its packages under packages/
 * (packages/core/test/class-guards/support).
 *
 * A rule finds hits in the shipped sources with ts-morph, whose type checker it may use. A hit fails unless the allowlist
 * holds it or, in a pull request's or merge group's run, the main it merges onto already had it (see `baseCommit`). So a
 * change can't add a hit, and a rule waiting to merge doesn't have to list each hit main gains meanwhile. Main's own runs
 * use the allowlist alone, so such a hit fails there until its class owner lists it with a reason or fixes it. A change
 * to the guards themselves (`guardFiles`) runs them with the allowlist alone too, as main's runs will once it merges, so a
 * new or changed guard can't merge with hits main's runs then fail on. A rule that holds everywhere (`everywhere`) uses
 * the allowlist alone in every run. An allowlist entry that allows more hits than remain fails too, so the allowlist can
 * only shrink.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, posix, relative, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { Node, Project, ts, type CompilerOptions, type FileSystemHost, type SourceFile } from "ts-morph";

/** One place a rule found: its file from the repository's root with `/`, the declaration it sits in, its line, its code. */
export type Hit = { file: string; symbol: string; line: number; text: string; detail?: string };

/**
 * A class rule: its id (such as `PL-1`), why the class matters, how to fix a hit, and how to find hits. `find` reads only
 * the project it's given, which may be the code as it stood at the run's base commit. With `everywhere`, every run is
 * decided by the allowlist alone, as main's own runs are: a hit the base commit already had fails a branch's or a pull
 * request's run too, so no change merges while the class has a hit anywhere that the list doesn't hold.
 */
export type GuardRule = { id: string; why: string; fix: string; find: (project: Project) => Hit[]; everywhere?: boolean };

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
  || file.startsWith("apps/") && file.includes("/skills/") || file.startsWith("scripts/tools/") || file.includes(".model/");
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
  return fromRoot(roots.get(project) ?? repositoryRoot, file.getFilePath());
}

/**
 * `path` from `root`, with `/` between names. A path that names the checkout through a link, as a Windows junction or
 * macOS's /var does, is read through the link, so one file has one name; a path outside the checkout starts with `../`.
 */
function fromRoot(root: string, path: string): string {
  const named = relative(root, path).split(sep).join("/");
  if (!named.startsWith("../")) return named;
  try {
    return relative(root, realpathSync(path)).split(sep).join("/");
  } catch {
    return named;
  }
}

/** Runs git in the repository and returns what it prints, or undefined when it fails. */
function git(...args: string[]): string | undefined {
  const run = spawnSync("git", args, { cwd: repositoryRoot, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  return run.status === 0 ? run.stdout : undefined;
}

/**
 * The commit a run compares its hits with: in a pull request's or merge group's run on GitHub Actions, the merge commit's
 * first parent, which is the main it merges onto (so the checkout needs a fetch depth of 2); elsewhere, where this branch
 * left origin/main. Undefined in any other run on GitHub Actions, such as a push to main or the nightly run, and when the
 * commit isn't in the checkout; then the allowlist alone decides.
 */
function baseCommit(): string | undefined {
  const merging = ["pull_request", "pull_request_target", "merge_group"].includes(process.env.GITHUB_EVENT_NAME ?? "");
  const named = process.env.GITHUB_ACTIONS !== "true" ? git("merge-base", "HEAD", "origin/main")?.trim() : merging ? "HEAD^1" : undefined;
  return named ? git("rev-parse", "--verify", "--quiet", `${named}^{commit}`)?.trim() || undefined : undefined;
}

/** The guards' folder, from the repository's root with `/`: the folder this file's `support` folder is in. */
const guardsFolder = relative(repositoryRoot, dirname(dirname(fileURLToPath(import.meta.url)))).split(sep).join("/");

/**
 * Whether a change to `path`, from the repository's root with `/`, changes what a guard finds: a file in the guards'
 * folder, as a guard, its allowlist or this helper, or one of the files they import by a relative path, transitively,
 * such as a rule list in src. Then a guard's hits at the base are not the hits of the guard that runs.
 */
const guardFiles: (path: string) => boolean = (() => {
  const files = new Set<string>();
  const visit = (file: string): void => {
    if (files.has(file)) return;
    // Read, not checked first: a path that is no file to read, missing or a folder, is no guard file.
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      return;
    }
    files.add(file);
    if (!/\.[cm]?[jt]s$/.test(file)) return;
    for (const [, imported] of text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)) visit(resolve(dirname(file), imported!));
  };
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(folder, entry.name));
      else visit(join(folder, entry.name));
    }
  };
  walk(join(repositoryRoot, guardsFolder));
  const named = new Set([...files].map(file => relative(repositoryRoot, file).split(sep).join("/")));
  return path => named.has(path) || path.startsWith(`${guardsFolder}/`);
})();

/** Files whose change can change any file's types: TypeScript's settings, the package manifests and lockfile, declarations. */
const typeInput = (path: string) => /(^|\/)(tsconfig[^/]*\.json|package\.json|package-lock\.json)$/.test(path) || /\.d\.[cm]?ts$/.test(path);

/** The first of `paths` git can't show as it stood at `base`, as in a clone missing objects, or undefined when it can show them all. */
function unshowable(base: string, paths: readonly string[]): string | undefined {
  if (paths.length === 0) return undefined;
  const check = spawnSync("git", ["cat-file", "--batch-check"], { cwd: repositoryRoot, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, input: paths.map(path => `${base}:${path}\n`).join("") });
  const lines = check.status === 0 ? check.stdout.split("\n") : [];
  return paths.find((_, at) => !/^[0-9a-f]+ /.test(lines[at] ?? "") || (lines[at] ?? "").endsWith(" missing"));
}

/** Each file the working tree changed since `base`, with git's letter for how (A, M, D, T), or why the base can't be read. */
type Changes = { status: Map<string, string> } | { refusal: string };

const changesSince = new Map<string, Changes>();

/**
 * The files changed since `base`, untracked ones as added. A refusal when git can't list them, since reading the current
 * files as the base's would pass every new hit, or when one of them decides the code's types, since the base's files
 * would then be read with the change's types.
 */
function changes(base: string): Changes {
  const cached = changesSince.get(base);
  if (cached) return cached;
  const diff = git("diff", "--name-status", "--no-renames", "-z", base, "--");
  const untracked = git("ls-files", "--others", "--exclude-standard", "-z");
  let found: Changes;
  if (diff === undefined || untracked === undefined) found = { refusal: `git couldn't list the files changed since ${base.slice(0, 12)}` };
  else {
    const status = new Map<string, string>();
    const fields = diff.split("\0");
    for (let at = 0; at + 1 < fields.length; at += 2) {
      const [change, path] = [fields[at], fields[at + 1]];
      if (change && path) status.set(path, change);
    }
    for (const added of untracked.split("\0")) if (added) status.set(added, "A");
    const typing = [...status.keys()].find(typeInput);
    const guarding = [...status.keys()].find(guardFiles);
    const unshown = typing || guarding ? undefined : unshowable(base, [...status].filter(([, change]) => change !== "A").map(([path]) => path));
    found = typing ? { refusal: `${typing} changed since ${base.slice(0, 12)}, so the code there can't be read with its own types` }
      : guarding ? { refusal: `${guarding}, a class guard's own file, changed since ${base.slice(0, 12)}, so a hit the base had there isn't one this version of the guards allowed, and main's own runs, which use the allowlist alone, would fail on it` }
      : unshown ? { refusal: `git can't show ${unshown} as it stood at ${base.slice(0, 12)}` }
      : { status };
  }
  changesSince.set(base, found);
  return found;
}

const baseTexts = new Map<string, string | undefined>();

/** The text of `path`, from the repository's root, at `base`; undefined when it wasn't there or git can't show it. */
function textAt(base: string, path: string): string | undefined {
  const key = `${base}:${path}`;
  if (!baseTexts.has(key)) baseTexts.set(key, git("show", key));
  return baseTexts.get(key);
}

/**
 * A file system that reads the checkout as it stood at `base`: each file `status` says changed since then reads as it was
 * there, and each file added since doesn't exist. Every other file, and everything in node_modules, reads as it is. So
 * TypeScript resolves the base's imports, those outside the guards' files too, to the base's own files.
 */
function baseFileSystem(base: string, status: Map<string, string>): FileSystemHost {
  const real = new Project().getFileSystem();
  const changed = (path: string) => {
    const name = fromRoot(repositoryRoot, path);
    return name.startsWith("../") || name.split("/").includes("node_modules") || !status.has(name) ? undefined : name;
  };
  const read = (path: string) => {
    const name = changed(path);
    if (name === undefined) return undefined;
    const text = status.get(name) === "A" ? undefined : textAt(base, name);
    if (text === undefined) throw new Error(`${name} isn't in the base commit ${base.slice(0, 12)}, or git can't show it`);
    return text;
  };
  const exists = (path: string) => {
    const name = changed(path);
    return name === undefined ? undefined : status.get(name) !== "A" && textAt(base, name) !== undefined;
  };
  return {
    readFileSync: (path, encoding) => read(path) ?? real.readFileSync(path, encoding),
    readFile: async (path, encoding) => read(path) ?? real.readFile(path, encoding),
    fileExistsSync: path => exists(path) ?? real.fileExistsSync(path),
    fileExists: async path => exists(path) ?? real.fileExists(path),
    isCaseSensitive: () => real.isCaseSensitive(),
    delete: path => real.delete(path),
    deleteSync: path => real.deleteSync(path),
    readDirSync: path => real.readDirSync(path),
    writeFile: (path, text) => real.writeFile(path, text),
    writeFileSync: (path, text) => real.writeFileSync(path, text),
    mkdir: path => real.mkdir(path),
    mkdirSync: path => real.mkdirSync(path),
    move: (from, to) => real.move(from, to),
    moveSync: (from, to) => real.moveSync(from, to),
    copy: (from, to) => real.copy(from, to),
    copySync: (from, to) => real.copySync(from, to),
    directoryExists: path => real.directoryExists(path),
    directoryExistsSync: path => real.directoryExistsSync(path),
    realpathSync: path => real.realpathSync(path),
    getCurrentDirectory: () => real.getCurrentDirectory(),
    glob: patterns => real.glob(patterns),
    globSync: patterns => real.globSync(patterns),
  };
}

const asOfBase = new Map<() => Project, Map<string, Project>>();

/**
 * `read`'s project as it stood at `base`, given the files `status` says changed since: each changed file holds its text
 * there instead, each added file is left out, and each removed code file is put back for the others' types (it has no
 * hit to compare with). It reads through `baseFileSystem`, so what its files import is the base's too. A changed file
 * git can't show is left out, so its hits count as new.
 */
function asOf(read: () => Project, base: string, status: Map<string, string>): Project {
  const projects = asOfBase.get(read) ?? new Map<string, Project>();
  asOfBase.set(read, projects);
  const cached = projects.get(base);
  if (cached) return cached;
  const current = read();
  const project = new Project({ tsConfigFilePath: join(repositoryRoot, "tsconfig.json"), skipAddingFilesFromTsConfig: true, compilerOptions, fileSystem: baseFileSystem(base, status) });
  roots.set(project, repositoryRoot);
  for (const file of current.getSourceFiles()) {
    const path = repositoryPath(current, file);
    const change = status.get(path);
    // A file outside the checkout has no status git can give, so it's left out and its hits count as new.
    if (change === "A" || path.startsWith("../")) continue;
    const text = change === undefined ? file.getFullText() : textAt(base, path);
    if (text !== undefined) project.createSourceFile(file.getFilePath(), text, { overwrite: true });
  }
  for (const [path, change] of status) {
    if (change !== "D" || !/\.[cm]?[jt]s$/.test(path)) continue;
    const text = textAt(base, path);
    if (text !== undefined) project.createSourceFile(join(repositoryRoot, path), text, { overwrite: true });
  }
  projects.set(base, project);
  return project;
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
 * Compares a rule's hits with its allowlist entries and, if given, the hits its base commit had. A base hit carries over
 * to one hit with the same code and detail in the same file and declaration, wherever its line moved, and to no other.
 * An entry allows the hits the base didn't already have, up to its count less the base's hits there. It reports each
 * hit beyond those (NEW), and each entry that allows more hits than remain (STALE), so the list only shrinks.
 * `fromBase` counts the hits the base carried that the list alone wouldn't have allowed.
 */
export function checkAllowlist(rule: string, hits: readonly Hit[], allowlist: URL, base: readonly Hit[] = []): { problems: string[]; allowed: number; fromBase: number } {
  const entries = readAllowlist(rule, allowlist);
  const key = (file: string, symbol: string) => `${file}\u0000${symbol}`;
  const same = (found: Hit) => `${found.text}\u0000${found.detail ?? ""}`;
  const before = new Map<string, string[]>();
  for (const found of base) before.set(key(found.file, found.symbol), [...before.get(key(found.file, found.symbol)) ?? [], same(found)]);
  const allowed = new Map<string, AllowEntry>();
  for (const entry of entries) {
    assert.ok(!allowed.has(key(entry.file, entry.symbol)), `${fileURLToPath(allowlist)} has two entries for ${rule} in ${entry.file} ${entry.symbol}`);
    allowed.set(key(entry.file, entry.symbol), entry);
  }
  const grouped = new Map<string, Hit[]>();
  for (const found of hits) grouped.set(key(found.file, found.symbol), [...grouped.get(key(found.file, found.symbol)) ?? [], found]);
  const problems: string[] = [];
  let fromBase = 0;
  for (const [at, found] of [...grouped].sort(([a], [b]) => a.localeCompare(b))) {
    const listed = allowed.get(at)?.count ?? 0;
    const earlier = before.get(at) ?? [];
    const unclaimed = [...earlier];
    const fresh: Hit[] = [];
    for (const one of [...found].sort((a, b) => a.line - b.line)) {
      const match = unclaimed.indexOf(same(one));
      if (match >= 0) unclaimed.splice(match, 1);
      else fresh.push(one);
    }
    const spare = Math.max(0, listed - earlier.length);
    fromBase += Math.max(0, found.length - fresh.length + Math.min(fresh.length, spare) - listed);
    for (const one of fresh.slice(spare)) {
      problems.push(`NEW    ${rule}  ${one.file}:${one.line} in ${one.symbol}: ${one.text}${one.detail ? ` (${one.detail})` : ""}`);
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
  return { problems, allowed: entries.reduce((sum, entry) => sum + entry.count, 0), fromBase };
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
    let { problems, allowed, fromBase } = checkAllowlist(rule.id, hits, allowlist);
    let compared = "";
    // The base commit is read only when the allowlist alone would fail a hit, so a passing run costs nothing more.
    if (rule.everywhere) compared = `${rule.id} holds everywhere, so the allowlist alone decides in every run: a hit the base commit already had fails too.`;
    else if (problems.some(problem => problem.startsWith("NEW"))) {
      const base = baseCommit();
      const since = base === undefined ? undefined : changes(base);
      if (base && since && "status" in since) {
        const { status } = since;
        ({ problems, allowed, fromBase } = checkAllowlist(rule.id, hits, allowlist, reads.flatMap(one => rule.find(asOf(one, base, status)))));
        compared = `Compared with ${base.slice(0, 12)}, the run's base commit: a hit it already had is allowed, so a NEW hit is one this change adds.`;
      } else {
        const why = since && "refusal" in since ? `Not compared with the run's base commit: ${since.refusal}.` : "This run has no base commit to compare with.";
        compared = `${why} So the allowlist alone decides: list each hit with a reason, or fix it.`;
      }
    }
    t.diagnostic(`${rule.id}: ${hits.length} hit(s) in the ${sources}, ${allowed} allowed by the list${fromBase ? `, ${fromBase} more that the base commit already had` : ""}`);
    assert.equal(problems.length, 0, [guardMessage(rule, problems, allowlist), compared].filter(Boolean).join("\n"));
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
