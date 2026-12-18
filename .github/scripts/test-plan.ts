import { execFileSync } from "node:child_process";
import { appendFileSync, globSync, readFileSync } from "node:fs";
import { basename, dirname, join, normalize } from "node:path";

/** The repository as the plan reads it: its tracked files, and each one's text. */
export type Repository = { files: readonly string[]; read(path: string): string };

/** Which tests a change runs: all of them, with the reason, or the ones whose dependencies the change touches. */
export type Selection = { full: true; reason: string } | { full: false; tests: string[] };

const code = /\.(?:ts|mts|cts|js|mjs|cjs)$/;

/** A test, or a file only tests use: the files it names are the scripts it runs and the data it reads. */
function testSide(path: string): boolean {
  return /(^|\/)tests?\//.test(path) || path.endsWith(".test.ts");
}

/** Prose no test or code reads: the docs folder and the top folder's Markdown. */
function documentation(path: string): boolean {
  return path.startsWith("docs/") || (!path.includes("/") && path.endsWith(".md"));
}

/** Whether a file lists a folder's entries, as a test does that reads every file under a folder, whatever it imports. */
function listsFolders(text: string): boolean {
  return /\b(?:readdir|readdirSync|opendir|opendirSync|glob|globSync)\b|\bls-files\b/.test(text);
}

/** The words inside a file's string literals that look like file names, such as "./worker.ts" or "SKILL.md". */
export function quotedMentions(text: string): Set<string> {
  const words = new Set<string>();
  for (const literal of text.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) for (const word of mentions(literal[2]!)) words.add(word);
  return words;
}

/**
 * package.json's test script, split into node's options and the quoted globs that name every test file. Throws when the
 * script names no quoted glob, or names a test file without quotes, which the plan would take for one of node's options.
 */
export function testCommand(packageJson: string): { flags: string[]; globs: string[] } {
  const script = (JSON.parse(packageJson) as { scripts?: { test?: string } }).scripts?.test ?? "";
  const words = [...script.matchAll(/"([^"]*)"|(\S+)/g)].map(match => ({ quoted: match[1] !== undefined, text: match[1] ?? match[2]! }));
  if (words[0]?.text !== "node") throw new Error(`package.json's test script doesn't start with node: ${script}`);
  const unquoted = words.find(word => !word.quoted && word.text.endsWith(".test.ts"));
  if (unquoted) throw new Error(`package.json's test script names ${unquoted.text} without quotes, so the plan can't tell it from node's options: quote it`);
  const globs = words.filter(word => word.quoted && word.text.endsWith(".test.ts")).map(word => word.text);
  if (globs.length === 0) throw new Error(`package.json's test script names no quoted *.test.ts glob, so the plan can't find the tests: ${script}`);
  const flags = words.slice(1).filter(word => !(word.quoted && word.text.endsWith(".test.ts"))).map(word => word.text);
  return { flags, globs };
}

/** The quoted globs in package.json's test script, which name every test file. */
export function testGlobs(packageJson: string): string[] {
  return testCommand(packageJson).globs;
}

/** Why a change to this file runs every test, or undefined when its dependents can be found. */
export function sharedGround(path: string): string | undefined {
  const name = basename(path);
  if (["package.json", "package-lock.json", "npm-shrinkwrap.json", ".npmrc", ".nvmrc"].includes(name)) return `${path} changes the installed dependencies`;
  if (/^tsconfig.*\.json$/.test(name)) return `${path} changes how TypeScript reads every file`;
  if (path.startsWith(".github/")) return `${path} is CI's own`;
  if (path.startsWith("packages/natives/") && !/\/test\/[^/]+\.test\.ts$/.test(path)) return `${path} is the native module, which tests reach without importing its source`;
  if (/(^|\/)tests?\//.test(path) && !path.endsWith(".test.ts")) return `${path} is shared by tests`;
  return undefined;
}

/** The module specifiers a file imports, re-exports or loads, when they are written as string literals. */
export function specifiers(text: string): string[] {
  const found = new Set<string>();
  for (const pattern of [
    /\bfrom\s*(["'])([^"'\n]+)\1/g,
    /\bimport\s*(["'])([^"'\n]+)\1/g,
    /\bimport\s*\(\s*(["'])([^"'\n]+)\1\s*\)/g,
    /\brequire\s*\(\s*(["'])([^"'\n]+)\1\s*\)/g,
    /\bnew\s+URL\s*\(\s*(["'])(\.[^"'\n]*)\1\s*,\s*import\.meta\.url\s*\)/g,
  ]) for (const match of text.matchAll(pattern)) found.add(match[2]!);
  return [...found];
}

/** Every word in a file that looks like a file name with an extension, such as pdd-kit.mjs or SKILL.md. */
export function mentions(text: string): Set<string> {
  return new Set(text.match(/[A-Za-z0-9_@+-][A-Za-z0-9_.@+-]*\.[A-Za-z0-9]+/g) ?? []);
}

type Workspace = { name: string; dir: string; exports: unknown };

function workspaces(repository: Repository): Workspace[] {
  return repository.files
    .filter(path => /^(packages|apps)\/[^/]+\/package\.json$/.test(path))
    .map(path => {
      const manifest = JSON.parse(repository.read(path)) as { name?: string; exports?: unknown; main?: string };
      return { name: manifest.name ?? "", dir: dirname(path), exports: manifest.exports ?? manifest.main ?? "./index.js" };
    })
    .filter(workspace => workspace.name !== "");
}

function exportTarget(exports: unknown, subpath: string): string | undefined {
  if (typeof exports === "string") return subpath === "." ? exports : undefined;
  if (exports === null || typeof exports !== "object") return undefined;
  const entry = (exports as Record<string, unknown>)[subpath];
  if (typeof entry === "string") return entry;
  if (entry !== null && typeof entry === "object") {
    for (const condition of ["node", "import", "default", "types"]) {
      const target = (entry as Record<string, unknown>)[condition];
      if (typeof target === "string") return target;
    }
  }
  return undefined;
}

/** Read each code file once, resolving its imports while its text is at hand. */
function* modules(repository: Repository) {
  const tracked = new Set(repository.files);
  const packages = workspaces(repository);
  const resolve = (from: string, specifier: string): string[] => {
    if (specifier.startsWith(".")) {
      const base = normalize(join(dirname(from), specifier)).split("\\").join("/");
      for (const candidate of [base, `${base}.ts`, `${base}.mts`, `${base}.js`, `${base}.mjs`, `${base}/index.ts`, `${base}/index.js`]) if (tracked.has(candidate)) return [candidate];
      return [];
    }
    const workspace = packages.find(entry => specifier === entry.name || specifier.startsWith(`${entry.name}/`));
    if (!workspace) return [];
    const subpath = specifier === workspace.name ? "." : `.${specifier.slice(workspace.name.length)}`;
    const target = exportTarget(workspace.exports, subpath);
    if (target === undefined) return [];
    const path = normalize(join(workspace.dir, target)).split("\\").join("/");
    return tracked.has(path) ? [path] : [];
  };
  for (const path of repository.files) {
    if (!code.test(path)) continue;
    const text = repository.read(path);
    yield { path, text, out: new Set(specifiers(text).flatMap(specifier => resolve(path, specifier))) };
  }
}

/** Each code file's imports, re-exports and loads, resolved to tracked files. */
export function imports(repository: Repository): Map<string, Set<string>> {
  const edges = new Map<string, Set<string>>();
  for (const { path, out } of modules(repository)) edges.set(path, out);
  return edges;
}

/** Tests also depend on files they name and can list folders through a shared helper. */
function graph(repository: Repository) {
  const byName = new Map<string, string[]>();
  for (const path of repository.files) byName.set(basename(path), [...(byName.get(basename(path)) ?? []), path]);
  const edges = new Map<string, Set<string>>();
  const listing = new Set<string>();
  for (const { path, text, out } of modules(repository)) {
    const test = testSide(path);
    if (test && listsFolders(text)) listing.add(path);
    for (const word of test ? mentions(text) : quotedMentions(text)) for (const target of byName.get(word) ?? []) if (target !== path) out.add(target);
    edges.set(path, out);
  }
  return { edges, listing };
}

/**
 * The tests a change can affect. Every test runs when the change touches shared ground, or a file no test reaches
 * through imports or names, since then the plan can't tell which test reads it. Otherwise each test that depends on a
 * changed file runs, and so does every test that lists a folder's files, such as a class guard or a check of every doc,
 * since the plan can't tell which folders it reads.
 */
export function affectedTests(repository: Repository, tests: readonly string[], changed: readonly string[]): Selection {
  if (changed.length === 0) return { full: true, reason: "the change lists no files" };
  for (const path of changed) {
    const reason = sharedGround(path);
    if (reason !== undefined) return { full: true, reason };
  }
  const { edges, listing } = graph(repository);
  // Walk from all tests together. Set iteration visits newly added files once, even through cycles.
  const reached = new Set(tests);
  const dependents = new Map<string, string[]>();
  for (const path of reached) {
    for (const target of edges.get(path) ?? []) {
      reached.add(target);
      const readers = dependents.get(target) ?? [];
      readers.push(path);
      dependents.set(target, readers);
    }
  }
  const unread = changed.find(path => !documentation(path) && !reached.has(path));
  if (unread !== undefined) return { full: true, reason: `no test reaches ${unread} through its imports or the files it names` };
  // Walk back to the tests that reach a changed file or a helper that lists a folder.
  const affected = new Set([...changed, ...listing]);
  for (const path of affected) for (const reader of dependents.get(path) ?? []) affected.add(reader);
  // The test globs can also find untracked tests. They have no edges but can still list folders.
  for (const test of tests) {
    if (!edges.has(test) && testSide(test) && code.test(test) && listsFolders(repository.read(test))) affected.add(test);
  }
  return { full: false, tests: tests.filter(test => affected.has(test)) };
}

/** How many runners share a list of test files: one per `perShard` files, at least one and at most `most`. */
export function shardCount(files: number, perShard: number, most: number): number {
  return Math.min(most, Math.max(1, Math.ceil(files / perShard)));
}

function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function paths(text: string): string[] {
  return text.split("\0").filter(path => path !== "");
}

/** A change as `git diff --name-status -z` lists it: a status, then its path; undefined when git can't list it. */
function listedChanges(): { path: string; deleted: boolean }[] | undefined {
  try {
    const fields = paths(git("diff", "--name-status", "--no-renames", "-z", "HEAD^1", "HEAD"));
    const changes: { path: string; deleted: boolean }[] = [];
    for (let index = 0; index + 1 < fields.length; index += 2) changes.push({ path: fields[index + 1]!, deleted: fields[index]!.startsWith("D") });
    return changes;
  } catch {
    return undefined;
  }
}

async function main(): Promise<void> {
  const event = process.env.GITHUB_EVENT_NAME ?? "";
  const files = paths(git("ls-files", "-z"));
  const repository: Repository = { files, read: path => readFileSync(path, "utf8") };
  const tests = [...new Set(testGlobs(readFileSync("package.json", "utf8")).flatMap(pattern => globSync(pattern)))].sort();
  if (tests.length === 0) throw new Error("package.json's test globs match no file, so there is nothing to test");
  const pullRequest = event === "pull_request";
  const prLegs = await import("./pr-legs.ts");
  const listed = pullRequest ? listedChanges() : undefined;
  const { lscTypeScript } = await import("../../packages/core/src/backends/lemmascript/trust.ts");
  const changes = listed === undefined ? undefined : prLegs.markGlobal(listed, path => readFileSync(path, "utf8"), path => {
    try {
      return git("show", `HEAD^1:${path}`);
    } catch {
      return undefined;
    }
  }, lscTypeScript());
  const selection: Selection = pullRequest
    ? changes === undefined ? { full: true, reason: "git can't list what the pull request changes" } : affectedTests(repository, tests, changes.map(change => change.path))
    : { full: true, reason: `a ${event || "local"} run tests everything` };
  const chosen = selection.full ? tests : selection.tests;
  const legs = (os: string, node: string, perShard: number, most: number) => {
    const shards = shardCount(chosen.length, perShard, most);
    return Array.from({ length: shards }, (_, index) => ({ os, node, shard: index + 1, shards }));
  };
  const diff = (() => {
    try {
      return git("diff", "--no-renames", "--no-color", "-U0", "HEAD^1", "HEAD");
    } catch {
      return undefined;
    }
  })();
  const windows = pullRequest ? prLegs.windowsTests(changes, diff) : `a ${event || "local"} run tests on every platform`;
  const lemmascript = pullRequest ? prLegs.lemmascriptRunnerCount(repository, changes) : { count: prLegs.lemmascriptRunners.full, why: `a ${event || "local"} run proves every unit` };
  const clauses = pullRequest ? prLegs.clausePlan(repository, changes) : { runners: prLegs.clauseRunners.full, why: `a ${event || "local"} run reads every unit` };
  const outputs = {
    tests: JSON.stringify(chosen),
    ubuntu: JSON.stringify(legs("ubuntu-latest", "24", 15, 8)),
    more: JSON.stringify([
      ...legs("ubuntu-latest", "current", 30, 4),
      ...legs("macos-latest", "24", 60, 2),
      ...windows === undefined ? [] : legs("windows-latest", "24", 10, 10),
    ]),
    "lemmascript-runners": String(lemmascript.count),
    "lemmascript-shards": JSON.stringify(Array.from({ length: lemmascript.count }, (_, index) => index + 1)),
    "clause-units": clauses.units === undefined ? "" : JSON.stringify(clauses.units),
    "clause-runners": String(clauses.runners),
    "clause-shards": JSON.stringify(Array.from({ length: clauses.runners }, (_, index) => index + 1)),
  };
  console.log(selection.full ? `${selection.reason}: all ${tests.length} test files` : `${chosen.length} of ${tests.length} test files depend on a changed file`);
  for (const test of chosen) console.log(`  ${test}`);
  console.log(windows === undefined ? "Windows test runners: none, since no line the change adds or removes names a platform." : `Windows test runners: ${windows}.`);
  console.log(`LemmaScript runners: ${lemmascript.count}, since ${lemmascript.why}.`);
  console.log(`Clause check runners: ${clauses.runners}, reading ${clauses.why}.`);
  const output = process.env.GITHUB_OUTPUT;
  if (output) appendFileSync(output, Object.entries(outputs).map(([key, value]) => `${key}=${value}\n`).join(""));
}

if (import.meta.main) main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
