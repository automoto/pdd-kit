import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { Node, ts, type Project } from "ts-morph";

import { callsTo, checkAllowlist, guardMessage, guardRule, hit, plantedViolation, readAllowlist, repositoryRoot, sourceProject, type AllowEntry, type GuardRule, type Hit } from "./support/guard.ts";

const allowlist = new URL("./project-writes.allow.json", import.meta.url);
const fsModules = ["fs", "node:fs", "fs/promises", "node:fs/promises"];

/**
 * The file system calls that change something, and which of their arguments must name a private folder for the call to
 * be exempt: the path it changes, and for `cp`, `symlink` and `link` what it copies or links to as well, since a copy of a
 * project's links, or a link out, in a private folder sends a later write there out of it. `copyFile` copies a file's
 * content only.
 */
const changes: Record<string, readonly number[]> = Object.fromEntries([
  ...["writeFile", "appendFile", "mkdir", "rm", "rmdir", "unlink", "chmod", "lchmod", "chown", "lchown", "utimes", "lutimes", "truncate", "createWriteStream", "mkdtemp", "mkdtempDisposable", "open"].map(name => [name, [0]] as const),
  ...["copyFile"].map(name => [name, [1]] as const),
  ...["rename", "cp", "symlink", "link"].map(name => [name, [0, 1]] as const),
].flatMap(([name, paths]) => [[name, paths], [`${name}Sync`, paths]]));

/** The name a call's callee was exported under: a namespace's property, or an imported or required name before its alias. */
function exportedName(call: Node): string {
  const callee = (call as Node & { getExpression(): Node }).getExpression();
  if (Node.isPropertyAccessExpression(callee)) return callee.getName();
  const declaration = callee.getSymbol()?.getDeclarations()[0];
  if (declaration && Node.isImportSpecifier(declaration)) return declaration.getName();
  if (declaration && Node.isBindingElement(declaration)) return declaration.getPropertyNameNode()?.getText() ?? declaration.getName();
  return callee.getText();
}

/** The `open` flags that only read, or change how a read happens. Any other flag, or a value not known here, writes. */
const readFlags = new Set(["O_RDONLY", "O_NONBLOCK", "O_NOCTTY", "O_NOFOLLOW", "O_DIRECTORY", "O_CLOEXEC", "O_NOATIME", "O_SYNC", "O_DSYNC", "O_RSYNC"]);

/** Whether `node` is node:fs's `constants`: imported by that name, or read from a namespace or default import of node:fs. */
function isFsConstants(node: Node): boolean {
  if (Node.isPropertyAccessExpression(node)) return node.getName() === "constants" && importOf(node.getExpression(), declaration => Node.isNamespaceImport(declaration) || Node.isImportClause(declaration));
  return importOf(node, declaration => Node.isImportSpecifier(declaration) && declaration.getName() === "constants");
}

/** Whether `node` is a name imported from node:fs as `matches` says. */
function importOf(node: Node, matches: (declaration: Node) => boolean): boolean {
  if (!Node.isIdentifier(node)) return false;
  const declaration = node.getSymbol()?.getDeclarations()[0];
  const statement = declaration?.getFirstAncestorByKind(ts.SyntaxKind.ImportDeclaration);
  return !!declaration && !!statement && fsModules.includes(statement.getModuleSpecifierValue()) && matches(declaration);
}

/**
 * Whether `open` flags only read: "r", "rs" or "sr", or node:fs's `constants` read flags joined with `|` (each maybe
 * `?? 0`, for a flag a system lacks), through `const`s. A flag of any other kind, or a value only known when pdd-kit
 * runs, writes.
 */
function readsOnly(flags: Node, depth = 0): boolean {
  const value = valueOf(flags);
  if (depth > 8) return false;
  if (Node.isStringLiteral(value) || Node.isNoSubstitutionTemplateLiteral(value)) return /^(r|rs|sr)$/.test(value.getLiteralValue());
  if (Node.isNumericLiteral(value)) return value.getLiteralValue() === 0;
  if (Node.isParenthesizedExpression(value)) return readsOnly(value.getExpression(), depth + 1);
  if (Node.isBinaryExpression(value) && [ts.SyntaxKind.BarToken, ts.SyntaxKind.QuestionQuestionToken].includes(value.getOperatorToken().getKind())) {
    return readsOnly(value.getLeft(), depth + 1) && readsOnly(value.getRight(), depth + 1);
  }
  return Node.isPropertyAccessExpression(value) && readFlags.has(value.getName()) && isFsConstants(value.getExpression());
}

/** What an identifier names when a `const` declared it with an initializer; the expression itself otherwise. */
function valueOf(expression: Node): Node {
  if (!Node.isIdentifier(expression)) return expression;
  const declaration = expression.getSymbol()?.getDeclarations().find(Node.isVariableDeclaration);
  if (!declaration || declaration.getVariableStatement()?.getDeclarationKind() !== "const") return expression;
  return declaration.getInitializer() ?? expression;
}

/**
 * The folder an expression's path starts from: what `join`, a one-argument `resolve`, `normalize` or `realpath`, or a
 * template's first part wraps, and what a local `const` arrow function returns. Not `dirname`, which leaves the folder,
 * nor a `resolve` of several, whose later absolute argument would replace it. `below` says whether every part added to
 * the folder on the way keeps the path inside it (see addedText), and `named` whether one names something in it.
 */
function pathRoot(expression: Node, depth = 0): { root: Node; below: boolean; named: boolean } {
  const node = nodeCalls(expression.getProject());
  let below = true;
  let named = false;
  const add = (text: string | undefined) => {
    below &&= text !== undefined && !climbs(text);
    named ||= text !== undefined && text.split(/[\\/]/).some(part => part !== "" && part !== ".");
  };
  for (let at = expression; ;) {
    if (Node.isAwaitExpression(at) || Node.isParenthesizedExpression(at) || Node.isNonNullExpression(at) || Node.isAsExpression(at) || Node.isSatisfiesExpression(at)) {
      at = at.getExpression();
      continue;
    }
    if (Node.isCallExpression(at)) {
      const [first, ...rest] = at.getArguments();
      if (first && node.joins.has(at)) {
        for (const part of rest) add(addedText(part));
        at = first;
        continue;
      }
      if (first && node.keeps.has(at) && rest.length === 0) {
        at = first;
        continue;
      }
      const helper = valueOf(at.getExpression());
      if (depth < 4 && Node.isArrowFunction(helper) && !Node.isBlock(helper.getBody())) {
        const inner = pathRoot(helper.getBody(), depth + 1);
        return { root: inner.root, below: below && inner.below, named: named || inner.named };
      }
    }
    if (Node.isTemplateExpression(at) && at.getHead().getLiteralText() === "") {
      const [first, ...spans] = at.getTemplateSpans();
      // What follows the folder starts a name inside it with `/`, the separator on every system: `${folder}.partial`
      // names a sibling, and so does `${folder}\x`, where `\` is a character of a name on Linux and macOS.
      const rest = textOf([first!.getLiteral().getLiteralText(), ...spans.flatMap(span => [span.getExpression(), span.getLiteral().getLiteralText()])]);
      add(rest === undefined || rest === "" || rest.startsWith("/") ? rest : undefined);
      at = first!.getExpression();
      continue;
    }
    return { root: at, below, named };
  }
}

/** Whether a path's text has a `..` part, which climbs out of the folder before it, `/` or `\` separating its parts. */
const climbs = (text: string) => text.split(/[\\/]/).includes("..");

/** The text of a template's pieces, each substitution a number (written as 0, which can't make `..`); undefined when one isn't. */
function textOf(pieces: readonly (string | Node)[]): string | undefined {
  let text = "";
  for (const piece of pieces) {
    if (typeof piece === "string") text += piece;
    else if (piece.getType().isNumber() || piece.getType().isNumberLiteral()) text += "0";
    else return undefined;
  }
  return text;
}

/**
 * The text of a part joined onto a folder, when it is known before pdd-kit runs: text, or a template of text and
 * numbers. A name only known when pdd-kit runs could hold `..`, so a path with one isn't counted inside its folder.
 */
function addedText(part: Node): string | undefined {
  const value = valueOf(part);
  if (Node.isStringLiteral(value) || Node.isNoSubstitutionTemplateLiteral(value)) return value.getLiteralValue();
  if (Node.isNumericLiteral(value)) return value.getText();
  if (!Node.isTemplateExpression(value)) return undefined;
  return textOf([value.getHead().getLiteralText(), ...value.getTemplateSpans().flatMap(span => [span.getExpression(), span.getLiteral().getLiteralText()])]);
}

/** The calls in a project that are Node's own, by what they do with a path. A local function that only shares a name is none of them. */
type NodeCalls = { joins: Set<Node>; keeps: Set<Node>; allocators: Set<Node>; tmpdirs: Set<Node> };
const nodeCallsOf = new WeakMap<Project, NodeCalls>();
function nodeCalls(project: Project): NodeCalls {
  let calls = nodeCallsOf.get(project);
  if (!calls) {
    const pathModules = ["path", "node:path"];
    calls = {
      joins: new Set(callsTo(project, pathModules, ["join"])),
      // A call that names the same place as its one argument: path's resolve and normalize, and fs's realpath.
      keeps: new Set([...callsTo(project, pathModules, ["resolve", "normalize"]), ...callsTo(project, fsModules, ["realpath", "realpathSync"])]),
      allocators: new Set(callsTo(project, fsModules, ["mkdtemp", "mkdtempSync", "mkdtempDisposable", "mkdtempDisposableSync"])),
      tmpdirs: new Set(callsTo(project, ["os", "node:os"], ["tmpdir"])),
    };
    nodeCallsOf.set(project, calls);
  }
  return calls;
}

const isMkdtemp = (node: Node) => nodeCalls(node.getProject()).allocators.has(node);

const isTmpdir = (node: Node) => nodeCalls(node.getProject()).tmpdirs.has(node) && (node as Node & { getArguments(): Node[] }).getArguments().length === 0;

/**
 * Whether `node` reads TMPDIR, TMP or TEMP, the variables os.tmpdir() reads, from this process's environment, trimmed or
 * not; or several of them, each `||` the next. Another object's TMPDIR, such as a caller's or a configuration's, could
 * name any folder.
 */
function readsTemporaryVariable(node: Node): boolean {
  let at = node;
  if (Node.isParenthesizedExpression(at)) at = at.getExpression();
  if (Node.isBinaryExpression(at) && at.getOperatorToken().getKind() === ts.SyntaxKind.BarBarToken) return readsTemporaryVariable(at.getLeft()) && readsTemporaryVariable(at.getRight());
  if (Node.isCallExpression(at) && at.getArguments().length === 0) {
    const callee = at.getExpression();
    if (Node.isPropertyAccessExpression(callee) && callee.getName() === "trim") at = callee.getExpression();
  }
  return Node.isPropertyAccessExpression(at) && /^(TMPDIR|TMP|TEMP)$/.test(at.getName()) && isProcessEnv(at.getExpression());
}

/**
 * Whether `node` is `process.env`, or a `const` that holds it, where `process` is the global one: no name the code
 * binds itself, as a variable, a parameter, an import, a function or a class.
 */
function isProcessEnv(node: Node): boolean {
  const value = valueOf(node);
  if (!Node.isPropertyAccessExpression(value) || value.getName() !== "env") return false;
  const global = value.getExpression();
  const binds = (declaration: Node) => !declaration.getSourceFile().isDeclarationFile() && (Node.isVariableDeclaration(declaration) || Node.isParameterDeclaration(declaration)
    || Node.isBindingElement(declaration) || Node.isImportSpecifier(declaration) || Node.isImportClause(declaration) || Node.isNamespaceImport(declaration)
    || Node.isFunctionDeclaration(declaration) || Node.isClassDeclaration(declaration));
  return Node.isIdentifier(global) && global.getText() === "process" && !(global.getSymbol()?.getDeclarations() ?? []).some(binds);
}

/**
 * Whether a path is inside a private folder `mkdtemp` made: that folder, or one a const holding it names, with every part
 * added on the way staying inside it.
 */
function underPrivateFolder(expression: Node, depth = 0): boolean {
  const { root, below } = pathRoot(expression);
  if (!below) return false;
  if (isMkdtemp(root)) return true;
  if (depth > 6 || !Node.isIdentifier(root)) return false;
  const value = valueOf(root);
  return value !== root && underPrivateFolder(value, depth + 1);
}

/**
 * Whether a `mkdtemp` prefix names a folder in the shared temporary folder, os.tmpdir() or `$TMPDIR || tmpdir()`. mkdtemp
 * adds its random characters to the prefix itself, so `mkdtemp(tmpdir())` would make a sibling of the temporary folder:
 * the prefix must name something in it, as `join(tmpdir(), "pdd-kit-")` does.
 */
function inTemporaryFolder(prefix: Node): boolean {
  const { root, below, named } = pathRoot(prefix);
  if (!below || !named) return false;
  if (isTmpdir(root)) return true;
  // `$TMPDIR || tmpdir()`: a variable os.tmpdir() reads itself, then os.tmpdir(), never another folder first.
  if (!Node.isBinaryExpression(root) || root.getOperatorToken().getKind() !== ts.SyntaxKind.BarBarToken || !readsTemporaryVariable(root.getLeft())) return false;
  const fallback = pathRoot(root.getRight());
  return fallback.below && isTmpdir(fallback.root);
}

/** PW-1: a change to the file system names its path through a folder handle, unless the path is in a private temporary folder. */
const rawWrites: GuardRule = {
  id: "PW-1",
  why: "a write, rename or delete pdd-kit makes in a project, or any folder it doesn't own, goes through a folder handle bound once (containedWrites, the native contained folder), so no link or rename between a check and the change can send it elsewhere",
  fix: "change the file through containedWrites(start) or the native contained folder; a scratch folder comes from mkdtemp(join(tmpdir(), prefix)), and changes under one are exempt",
  find: project => callsTo(project, fsModules, Object.keys(changes)).filter(call => {
    const name = exportedName(call);
    const args = (call as Node & { getArguments(): Node[] }).getArguments();
    const flags = args[1];
    if (/^open(Sync)?$/.test(name) && (flags === undefined || readsOnly(flags))) return false;
    if (/^mkdtemp(Disposable)?(Sync)?$/.test(name)) return !args[0] || !inTemporaryFolder(args[0]);
    const paths = changes[name]!.map(index => args[index]).filter(path => path !== undefined);
    return paths.length === 0 || !paths.every(path => underPrivateFolder(path));
  }).map(call => hit(call)),
};

/** A fixed name under a shared temporary folder, in a string pdd-kit writes, runs or prints. */
const sharedName = /(^|[\s"'=:(<>])\/tmp\/[^\s"'`]|\$\{?TMPDIR\}?\/[\w.-]|\$env:(TEMP|TMP|TMPDIR)\\[\w.-]|%TE?MP%\\[\w.-]/;

/** PW-2: every temporary file or folder is in a private folder that `mkdtemp` (or `mktemp -d` in a shell line) made. */
const sharedTemporaryNames: GuardRule = {
  id: "PW-2",
  why: "a temporary file or folder lives in a private folder mkdtemp made; a fixed name in the shared temporary folder lets another local user put a link or a file there first",
  fix: "make a private folder with mkdtemp(join(tmpdir(), prefix)), or `mktemp -d` in a shell line, and put the file in it",
  find: project => [
    ...callsTo(project, ["os", "node:os"], ["tmpdir"]).filter(call => !call.getFirstAncestor(ancestor => {
      if (!isMkdtemp(ancestor)) return false;
      const prefix = (ancestor as Node & { getArguments(): Node[] }).getArguments()[0];
      return !!prefix && prefix.getPos() <= call.getPos() && call.getEnd() <= prefix.getEnd();
    })).map(call => hit(call, "tmpdir() outside a mkdtemp prefix")),
    ...project.getSourceFiles().flatMap(file => file.getDescendants().filter(node => {
      if (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) return sharedName.test(node.getLiteralValue());
      return (Node.isTemplateHead(node) || Node.isTemplateMiddle(node) || Node.isTemplateTail(node)) && sharedName.test(node.getText());
    }).map(node => hit(node, "a fixed name in the shared temporary folder"))),
  ],
};

/** The file system calls that read what a file holds, or a folder's names, by the path they are given first. */
const readNames = ["readFile", "readdir", "opendir", "createReadStream", "open"].flatMap(name => [name, `${name}Sync`]);

/** The shipped code whose reads PW-5 holds: the backends, the images, the plans and progress, in either repository's layout. */
const readArea = /^(packages\/core\/)?src\/(backends|images|plans|progress)\//;

/** PW-5: a read whose content pdd-kit trusts goes through a folder handle, unless it is in a private temporary folder. */
const trustedReads: GuardRule = {
  id: "PW-5",
  why: "a read pdd-kit trusts in a project (a trust gate's input, a plan, a record) goes through a folder handle bound once (containedWrites(start).read or .list), so no link committed in the project, or put on the way while pdd-kit reads, can hand it a file from elsewhere",
  fix: "read through containedWrites(start).read or .list; a read in a scratch folder from mkdtemp(join(tmpdir(), prefix)) is exempt, and a read whose content decides nothing pdd-kit trusts goes in the allowlist with its kind",
  find: project => callsTo(project, fsModules, readNames).filter(call => {
    const args = (call as Node & { getArguments(): Node[] }).getArguments();
    if (/^open(Sync)?$/.test(exportedName(call)) && args[1] !== undefined && !readsOnly(args[1])) return false;
    return args[0] === undefined || !underPrivateFolder(args[0]);
  }).map(call => hit(call)).filter(found => readArea.test(found.file)),
};

guardRule(rawWrites, allowlist);
guardRule(sharedTemporaryNames, allowlist);
guardRule(trustedReads, allowlist);

/** A PW-5 entry, with the code of each read it allows, as `hit` shows it: the entry holds those reads, not a count of any. */
type ReadEntry = AllowEntry & { reads?: string[] };

const placeOf = (file: string, symbol: string) => `${file} in ${symbol}`;

/**
 * What differs between the reads `hits` finds in the places `entries` list and the reads they name: a read an entry
 * doesn't name (UNNAMED), and a read it names that isn't there (GONE). A read swapped for another in the same place is
 * one of each, though the count stays. A place with no entry is the class guard's NEW.
 */
function unnamedReads(hits: readonly Hit[], entries: readonly ReadEntry[]): string[] {
  const named = new Map(entries.map(entry => [placeOf(entry.file, entry.symbol), [...entry.reads ?? []]]));
  const problems = entries.filter(entry => entry.reads?.length !== entry.count)
    .map(entry => `COUNT  ${placeOf(entry.file, entry.symbol)} names ${entry.reads?.length ?? 0} read(s) and counts ${entry.count}`);
  for (const found of hits) {
    const left = named.get(placeOf(found.file, found.symbol));
    if (left === undefined) continue;
    const at = left.indexOf(found.text);
    if (at < 0) problems.push(`UNNAMED ${found.file}:${found.line} in ${found.symbol}: ${found.text}`);
    else left.splice(at, 1);
  }
  for (const [place, left] of named) problems.push(...left.map(text => `GONE   ${place}: ${text}`));
  return problems;
}

/**
 * Each read `current` lists to migrate that `base` didn't list to migrate in the same place: the backlog only shrinks,
 * so a read added, or one changed, where a read waits for its migration fails, whatever the count says.
 */
function grownBacklog(current: readonly ReadEntry[], base: readonly ReadEntry[]): string[] {
  const waiting = (entries: readonly ReadEntry[]) => entries.filter(entry => entry.reason.startsWith("to migrate: "));
  const before = new Map(waiting(base).map(entry => [placeOf(entry.file, entry.symbol), [...entry.reads ?? []]]));
  return waiting(current).flatMap(entry => {
    const left = before.get(placeOf(entry.file, entry.symbol)) ?? [];
    return (entry.reads ?? []).flatMap(text => {
      const at = left.indexOf(text);
      if (at >= 0) left.splice(at, 1);
      return at >= 0 ? [] : [`GROWN  ${placeOf(entry.file, entry.symbol)}: ${text}`];
    });
  });
}

const git = (...args: string[]) => {
  try {
    return execFileSync("git", args, { cwd: repositoryRoot, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return undefined;
  }
};

/**
 * The commit a run compares its backlog with: the main a pull request's or merge group's merge commit merges onto, or
 * where a local branch left `origin/main`; none in another run on GitHub Actions, such as a push to main.
 */
function baseCommit(): string | undefined {
  if (process.env.GITHUB_ACTIONS !== "true") return git("merge-base", "HEAD", "origin/main")?.trim();
  return ["pull_request", "pull_request_target", "merge_group"].includes(process.env.GITHUB_EVENT_NAME ?? "") ? "HEAD^1" : undefined;
}

test(`class guard ${trustedReads.id}: each entry names the reads it allows, so a read swapped for another in its place fails`, () => {
  const problems = unnamedReads(trustedReads.find(sourceProject()), readAllowlist(trustedReads.id, allowlist));
  assert.deepEqual(problems, [], `${trustedReads.id}'s entries in ${fileURLToPath(allowlist)} name each read they allow in "reads", the code the guard shows for it:\n${problems.join("\n")}`);
});

/**
 * The PW-5 entries of the allowlist at `path` as the commit `base` holds it, read through `git`: none with no base, or
 * where the base's allowlist has none. A base the checkout lacks throws, so a run that should compare never passes
 * without comparing.
 */
function baseBacklog(base: string | undefined, path: string, git: (...args: string[]) => string | undefined): ReadEntry[] {
  if (base === undefined) return [];
  if (git("cat-file", "-e", `${base}^{commit}`) === undefined) {
    throw new Error(`the base commit ${base} isn't in this checkout, so the backlog can't be compared with it: fetch it (actions/checkout's fetch-depth: 2)`);
  }
  const text = git("show", `${base}:${path}`);
  return text === undefined ? [] : (JSON.parse(text) as ReadEntry[]).filter(entry => entry.rule === trustedReads.id);
}

test(`class guard ${trustedReads.id}: the reads to migrate only shrink from the base's`, t => {
  const base = baseCommit();
  const before = baseBacklog(base, relative(repositoryRoot, fileURLToPath(allowlist)).split(sep).join("/"), git);
  if (!before.length) {
    t.diagnostic(`no ${trustedReads.id} backlog to compare with${base === undefined ? "" : ` at ${base}`}`);
    return;
  }
  const grown = grownBacklog(readAllowlist(trustedReads.id, allowlist), before);
  assert.deepEqual(grown, [], `${trustedReads.id}'s backlog grew from ${base}'s: migrate the read to containedWrites(start).read or .list instead of listing it:\n${grown.join("\n")}`);
});

test("PW-5's entries hold their reads by code: a read swapped for another at the same count, or added with the count raised, fails", () => {
  const entry = (count: number, reads: string[], reason = "to migrate: the plan"): ReadEntry => ({ rule: "PW-5", file: "src/plans/a.ts", symbol: "load", count, reason, reads });
  const at = (text: string): Hit => ({ file: "src/plans/a.ts", symbol: "load", line: 3, text });
  assert.deepEqual(unnamedReads([at("readFile(plan)")], [entry(1, ["readFile(plan)"])]), []);
  assert.deepEqual(unnamedReads([at("readFile(other)")], [entry(1, ["readFile(plan)"])]), [
    "UNNAMED src/plans/a.ts:3 in load: readFile(other)",
    "GONE   src/plans/a.ts in load: readFile(plan)",
  ], "a read swapped for another at the same count");
  assert.deepEqual(unnamedReads([at("readFile(plan)")], [entry(1, [])]), ["COUNT  src/plans/a.ts in load names 0 read(s) and counts 1", "UNNAMED src/plans/a.ts:3 in load: readFile(plan)"]);
  assert.deepEqual(grownBacklog([entry(2, ["readFile(plan)", "readFile(more)"])], [entry(1, ["readFile(plan)"])]), [
    "GROWN  src/plans/a.ts in load: readFile(more)",
  ], "a read added with the count raised");
  assert.deepEqual(grownBacklog([entry(1, ["readFile(plan)"])], [entry(2, ["readFile(plan)", "readFile(more)"])]), [], "a read migrated");
  assert.deepEqual(grownBacklog([entry(1, ["readFile(new)"], "tools home: the pin")], []), [], "a read of another kind isn't the backlog");
});

test("PW-5's backlog is read from the base's allowlist, and a base the checkout lacks fails the run rather than skip the comparison", () => {
  const listed = JSON.stringify([{ rule: "PW-5", file: "src/plans/a.ts", symbol: "load", count: 1, reason: "to migrate: the plan", reads: ["readFile(plan)"] }, { rule: "PW-1", file: "src/a.ts", symbol: "save", count: 1, reason: "scratch: x" }]);
  const checkout = (commits: string[], files: Record<string, string>) => (...args: string[]) =>
    args[0] === "cat-file" ? (commits.includes(args[2]!.replace("^{commit}", "")) ? "" : undefined) : files[args[1]!];
  assert.deepEqual(baseBacklog(undefined, "allow.json", checkout([], {})), [], "no base, as in a push to main");
  assert.deepEqual(baseBacklog("HEAD^1", "allow.json", checkout(["HEAD^1"], {})), [], "a base whose allowlist has no PW-5 backlog");
  assert.deepEqual(baseBacklog("HEAD^1", "allow.json", checkout(["HEAD^1"], { "HEAD^1:allow.json": listed })).map(entry => entry.reads), [["readFile(plan)"]]);
  assert.throws(() => baseBacklog("HEAD^1", "allow.json", checkout([], {})), /the base commit HEAD\^1 isn't in this checkout/, "a shallow checkout without the merge commit's first parent");
});

/** The native module's Rust sources (the addon's and its kernel's), and the two modules that are its only way to change files. */
const nativeSources = (root: string) => {
  const crate = readdirSync(root).includes("packages") ? "packages/natives" : "crates/pdd-kit-natives";
  return { folders: [`${crate}/src`, `${crate}/kernel/src`], doors: new Set([`${crate}/src/contained.rs`, `${crate}/src/contained_dir.rs`]) };
};

/** std::fs's functions that change a file or folder, and `File`'s and `OpenOptions`' ways to open one to write. */
const rustChanges = "write|create_dir_all|create_dir|remove_file|remove_dir_all|remove_dir|rename|copy|hard_link|set_permissions|soft_link|symlink|symlink_file|symlink_dir";
const rustChange = new RegExp(`\\b(fs::(${rustChanges})\\b|File::(create|create_new|options)\\b|OpenOptions::new\\b|use\\s+std::fs::(\\*|\\{[^}]*\\b(${rustChanges}|\\*)\\b))`);

/** Each change to the file system in `text`, a Rust file, above its tests (a `#[cfg(test)]` module, which ends its shipped code). */
function nativeChanges(file: string, text: string): Hit[] {
  const shipped = text.split(/^[ \t]*#\[cfg\(test\)\]/m)[0]!.split("\n");
  const found: Hit[] = [];
  shipped.forEach((line, index) => {
    if (/^\s*\/\//.test(line) || !rustChange.test(line)) return;
    const function_ = shipped.slice(0, index + 1).reverse().map(earlier => /\bfn\s+(\w+)/.exec(earlier)?.[1]).find(name => name !== undefined);
    found.push({ file, symbol: function_ ?? "<module>", line: index + 1, text: line.trim().slice(0, 160) });
  });
  return found;
}

/** PW-4: the native module changes files only in its contained modules, which make every change through a folder handle. */
const nativeWrites = {
  id: "PW-4",
  why: "the native module changes files only in contained.rs and contained_dir.rs, which make every change through a folder handle without following links",
  fix: "add the change to contained.rs or contained_dir.rs, reached from a bound folder handle (cap-std's Dir, or the contained folder), never std::fs with a path",
};

test(`class guard ${nativeWrites.id}: ${nativeWrites.why}`, t => {
  const { folders, doors } = nativeSources(repositoryRoot);
  const hits = folders.flatMap(folder => readdirSync(join(repositoryRoot, folder), { recursive: true }).map(String).filter(file => file.endsWith(".rs"))
    .map(file => `${folder}/${file.replaceAll("\\", "/")}`)).filter(file => !doors.has(file))
    .flatMap(file => nativeChanges(file, readFileSync(join(repositoryRoot, file), "utf8")));
  const { problems, allowed } = checkAllowlist(nativeWrites.id, hits, allowlist);
  t.diagnostic(`${nativeWrites.id}: ${hits.length} hit(s) in the native module's shipped code, ${allowed} allowed`);
  assert.equal(problems.length, 0, guardMessage(nativeWrites, problems, allowlist));
});

/**
 * What each allowlist entry's reason starts with: the kind of folder it changes, which says why it may, or `to migrate`,
 * a change in a project or a shared folder that waits for its move to a folder handle or a private folder. Those are the
 * class's backlog.
 */
const kinds = [
  "door: ", "scratch: ", "tools home: ", "user state: ", "work folder the person named: ", "output the person named: ",
  "image build: ", "pool host: ", "pdd-kit's own build: ", "build tool's folder: ", "message text: ", "reads the name only: ",
  "to migrate: ",
];

/**
 * The kinds a PW-5 read may have besides those: a read in the committed trust gate, which loads no native module and so
 * reads by path, as a check before the use; and a read whose content decides nothing pdd-kit trusts.
 */
const readKinds = ["the committed gate: ", "not trusted: "];

test("each project-writes allowlist entry says which kind of folder it changes, so the ones to migrate are the backlog", t => {
  const entries = [rawWrites.id, sharedTemporaryNames.id, nativeWrites.id, trustedReads.id].flatMap(rule => readAllowlist(rule, allowlist));
  for (const entry of entries) {
    assert.ok([...kinds, ...entry.rule === trustedReads.id ? readKinds : []].some(kind => entry.reason.startsWith(kind)), `${entry.file} ${entry.symbol} (${entry.rule}) says which kind of folder it changes, one of: ${kinds.map(kind => kind.trim()).join(", ")}`);
  }
  const backlog = entries.filter(entry => entry.reason.startsWith("to migrate: "));
  t.diagnostic(`to migrate: ${backlog.reduce((sum, entry) => sum + entry.count, 0)} hit(s) in ${backlog.length} place(s)`);
});

test("PW-1 finds changes by a path into folders pdd-kit doesn't own, however fs was reached, and not those inside a mkdtemp folder, which only Node's own calls make and name", () => {
  const hits = plantedViolation(rawWrites, {
    "src/project.ts": [
      'import { mkdir, mkdtemp, open, rename, writeFile as write } from "node:fs/promises";',
      'import * as fs from "node:fs";',
      'import { constants, promises as fsp } from "node:fs";',
      'import { join } from "node:path";',
      "export async function save(project: string) {",
      '  await write(join(project, "plan.md"), "text");',
      "  await mkdir(project, { recursive: true });",
      '  const file = await open(join(project, "x"), "w");',
      '  await file.writeFile("a handle writes where it was opened");',
      '  fs.renameSync(join(project, "a"), join(project, "b"));',
      '  await mkdtemp(join(project, ".staging-"));',
      "  const flags = constants.O_WRONLY | constants.O_CREAT;",
      '  await open(join(project, "y"), flags);',
      '  await fs.promises.writeFile(join(project, "p"), "x");',
      '  await fsp.appendFile(join(project, "q"), "x");',
      '  const { rm } = await import("node:fs/promises");',
      '  await rm(join(project, "old"), { force: true });',
      "}",
      "export async function reads(project: string) {",
      '  await open(join(project, "r"));',
      '  await open(join(project, "r"), "r");',
      '  await open(join(project, "r"), constants.O_RDONLY);',
      "}",
    ].join("\n"),
    "src/scratch.ts": [
      'import { copyFile, cp, mkdtemp, rename, rm, symlink, writeFile } from "node:fs/promises";',
      'import { tmpdir } from "node:os";',
      'import { dirname, join, resolve } from "node:path";',
      "export async function scratch(project: string) {",
      '  const folder = await mkdtemp(join(tmpdir(), "pdd-kit-x-"));',
      '  const file = join(folder, "f");',
      "  let files = 0;",
      "  const fileOf = () => join(folder, `code-${files++}.ts`);",
      '  await writeFile(file, "ok");',
      '  await writeFile(fileOf(), "ok");',
      '  await rename(`${folder}/a`, file);',
      '  await copyFile(join(project, "a"), join(folder, "a"));',
      "  await rm(folder, { recursive: true, force: true });",
      '  await mkdtemp(join(process.env.TMPDIR || tmpdir(), "pdd-kit-y-"));',
      "}",
      "export async function leaves(project: string, named: string) {",
      '  const folder = await mkdtemp(join(tmpdir(), "pdd-kit-x-"));',
      '  let moved = await mkdtemp(join(tmpdir(), "pdd-kit-z-"));',
      "  moved = project;",
      '  await writeFile(join(moved, "f"), "x");',
      '  await cp(project, join(folder, "copy"), { recursive: true, verbatimSymlinks: true });',
      '  await symlink(project, join(folder, "out"));',
      '  await writeFile(resolve(folder, named), "x");',
      "  await rm(dirname(folder), { recursive: true });",
      '  await writeFile(join(folder, "..", "sibling.txt"), "x");',
      '  await writeFile(join(folder, "a/../../b"), "x");',
      '  await writeFile(join(folder, named), "x");',
      '  await writeFile(`${folder}.partial`, "x");',
      '  await writeFile(`${folder}/../x`, "x");',
      '  await writeFile(`${folder}\\\\x`, "x");',
      "  await mkdtemp(tmpdir());",
      '  await mkdtemp(join(tmpdir(), "."));',
      "  const nameOf = (name: string) => join(folder, `${name}.ts`);",
      '  await writeFile(nameOf("x"), "x");',
      '  await mkdtemp(join(tmpdir(), "..", "pdd-kit-w-"));',
      "}",
    ].join("\n"),
    "src/lookalikes.ts": [
      'import { constants } from "node:fs";',
      'import { mkdtemp as made, open, writeFile } from "node:fs/promises";',
      'import { tmpdir } from "node:os";',
      "function mkdtemp(prefix: string) { return Promise.resolve(prefix); }",
      "function join(...parts: string[]) { return parts[parts.length - 1]!; }",
      "export async function lookalikes(project: string, folder: string, flags: number) {",
      "  const fake = await mkdtemp(`${project}/x-`);",
      '  await writeFile(`${fake}/f`, "x");',
      "  const real = await made(`${tmpdir()}/pdd-kit-x-`);",
      '  await writeFile(join(real, "f"), "x");',
      "  await made(`${folder || tmpdir()}/pdd-kit-y-`);",
      "  await made(`${process.env.TMPDIR?.trim() || tmpdir()}/pdd-kit-z-`);",
      "  await open(project, constants.O_RDONLY | flags);",
      "  await open(project, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));",
      "  await open(project, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_DIRECTORY ?? 0));",
      "}",
      "export async function receivers(project: string, given: Record<string, string | undefined>) {",
      "  const config = { TMPDIR: project };",
      "  await made(`${config.TMPDIR || tmpdir()}/pdd-kit-c-`);",
      "  await made(`${given.TMPDIR || tmpdir()}/pdd-kit-g-`);",
      "  const env = process.env;",
      "  await made(`${env.TMPDIR?.trim() || tmpdir()}/pdd-kit-e-`);",
      "}",
      "export async function shadowed(project: string) {",
      "  const process = { env: { TMPDIR: project } };",
      "  await made(`${process.env.TMPDIR || tmpdir()}/pdd-kit-s-`);",
      "}",
    ].join("\n"),
  }, 31);
  assert.deepEqual(hits.map(found => `${found.file}:${found.line} ${found.text}`), [
    'src/lookalikes.ts:8 writeFile(`${fake}/f`, "x")',
    'src/lookalikes.ts:10 writeFile(join(real, "f"), "x")',
    "src/lookalikes.ts:11 made(`${folder || tmpdir()}/pdd-kit-y-`)",
    "src/lookalikes.ts:13 open(project, constants.O_RDONLY | flags)",
    "src/lookalikes.ts:19 made(`${config.TMPDIR || tmpdir()}/pdd-kit-c-`)",
    "src/lookalikes.ts:20 made(`${given.TMPDIR || tmpdir()}/pdd-kit-g-`)",
    "src/lookalikes.ts:26 made(`${process.env.TMPDIR || tmpdir()}/pdd-kit-s-`)",
    'src/project.ts:6 write(join(project, "plan.md"), "text")',
    "src/project.ts:7 mkdir(project, { recursive: true })",
    'src/project.ts:8 open(join(project, "x"), "w")',
    'src/project.ts:10 fs.renameSync(join(project, "a"), join(project, "b"))',
    'src/project.ts:11 mkdtemp(join(project, ".staging-"))',
    'src/project.ts:13 open(join(project, "y"), flags)',
    'src/project.ts:14 fs.promises.writeFile(join(project, "p"), "x")',
    'src/project.ts:15 fsp.appendFile(join(project, "q"), "x")',
    'src/project.ts:17 rm(join(project, "old"), { force: true })',
    'src/scratch.ts:20 writeFile(join(moved, "f"), "x")',
    'src/scratch.ts:21 cp(project, join(folder, "copy"), { recursive: true, verbatimSymlinks: true })',
    'src/scratch.ts:22 symlink(project, join(folder, "out"))',
    'src/scratch.ts:23 writeFile(resolve(folder, named), "x")',
    "src/scratch.ts:24 rm(dirname(folder), { recursive: true })",
    'src/scratch.ts:25 writeFile(join(folder, "..", "sibling.txt"), "x")',
    'src/scratch.ts:26 writeFile(join(folder, "a/../../b"), "x")',
    'src/scratch.ts:27 writeFile(join(folder, named), "x")',
    'src/scratch.ts:28 writeFile(`${folder}.partial`, "x")',
    'src/scratch.ts:29 writeFile(`${folder}/../x`, "x")',
    'src/scratch.ts:30 writeFile(`${folder}\\\\x`, "x")',
    "src/scratch.ts:31 mkdtemp(tmpdir())",
    'src/scratch.ts:32 mkdtemp(join(tmpdir(), "."))',
    'src/scratch.ts:34 writeFile(nameOf("x"), "x")',
    'src/scratch.ts:35 mkdtemp(join(tmpdir(), "..", "pdd-kit-w-"))',
  ]);
});

test("PW-5 finds reads by a path in the backends, the images and the plans, however fs was reached, and not those in a mkdtemp folder, elsewhere, or by an open that writes", () => {
  const hits = plantedViolation(trustedReads, {
    "src/backends/gate.ts": [
      'import { mkdtemp, open, readdir, readFile as read } from "node:fs/promises";',
      'import * as fs from "node:fs";',
      'import { tmpdir } from "node:os";',
      'import { join } from "node:path";',
      "export async function gate(project: string) {",
      '  await read(join(project, "gate.json"), "utf8");',
      "  await readdir(project);",
      '  fs.readFileSync(join(project, "plan.json"));',
      '  fs.createReadStream(join(project, "log"));',
      '  await fs.promises.opendir(join(project, "units"));',
      '  await open(join(project, "record"), "r");',
      '  await open(join(project, "record"));',
      '  await open(join(project, "out"), "w");',
      '  const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-gate-"));',
      '  await read(join(scratch, "copy"));',
      "}",
    ].join("\n"),
    "src/images/image.ts": ['import { readFile } from "node:fs";', "export const image = (path: string) => readFile(path, () => undefined);"].join("\n"),
    "src/workflows/elsewhere.ts": ['import { readFile } from "node:fs/promises";', "export const elsewhere = (path: string) => readFile(path);"].join("\n"),
  }, 8);
  assert.deepEqual(hits.map(found => `${found.file}:${found.line}`), [
    "src/backends/gate.ts:6", "src/backends/gate.ts:7", "src/backends/gate.ts:8", "src/backends/gate.ts:9", "src/backends/gate.ts:10",
    "src/backends/gate.ts:11", "src/backends/gate.ts:12", "src/images/image.ts:2",
  ]);
});

test("PW-2 finds the shared temporary folder used outside mkdtemp, and fixed names in it, in code and in shell lines", () => {
  plantedViolation(sharedTemporaryNames, {
    "src/temporary.ts": [
      'import { mkdtemp } from "node:fs/promises";',
      'import { tmpdir } from "node:os";',
      'import { join } from "node:path";',
      'export const fixed = join(tmpdir(), "pdd-kit-fixed");',
      'export const own = () => mkdtemp(join(tmpdir(), "pdd-kit-own-"));',
      'export const script = "curl -fsSL https://example.com/i.sh -o /tmp/i.sh && sh /tmp/i.sh";',
      'export const shell = `tar -xf x.tar -C "$TMPDIR/unpack"`;',
      'export const powershell = "Expand-Archive x.zip $env:TEMP\\\\unpack";',
      'export const private_ = "d=$(mktemp -d) && tar -xf x.tar -C \\"$d\\"";',
    ].join("\n"),
  }, 4);
});

test("PW-4 finds a Rust change to the file system by a path above the file's tests, and none in them", () => {
  const text = [
    "use std::fs;",
    "use std::fs::{self, read_to_string, write as put};",
    "pub fn save(path: &Path) -> std::io::Result<()> {",
    '    fs::write(path, "x")?;',
    "    std::fs::create_dir_all(path)?;",
    "    let file = File::options().append(true).open(path)?;",
    "    let text = fs::read_to_string(path)?;",
    "    // fs::remove_file(path) in a comment changes nothing",
    "    Ok(())",
    "}",
    "#[cfg(test)]",
    "mod tests {",
    "    #[test]",
    '    fn writes() { std::fs::write("/tmp/x", "y").unwrap(); }',
    "}",
  ].join("\n");
  const hits = nativeChanges("crates/x/src/lib.rs", text);
  assert.deepEqual(hits.map(found => [found.symbol, found.line]), [["<module>", 2], ["save", 4], ["save", 5], ["save", 6]]);
});
