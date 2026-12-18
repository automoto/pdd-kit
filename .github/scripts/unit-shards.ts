import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

import { lscTypeScript, moduleSpecifiers } from "../../packages/core/src/backends/lemmascript/trust.ts";
import { committedUnits } from "./unit-backends.ts";

/** The repository as the shards read it: its tracked files, by their paths from its top, and each one's text. */
export type Repository = { files: readonly string[]; read(path: string): string };

/**
 * The tracked files a tracked file's imports, re-exports and loads lead to.
 */
export type Targets = (file: string) => string[];

type Ts = NonNullable<ReturnType<typeof lscTypeScript>>;

/**
 * Where each tracked file's imports lead, as the trust gate finds them: the pinned lsc's own TypeScript compiler parses
 * every module the file names and resolves it with the nearest tsconfig.json's options and JavaScript allowed, so a
 * `./unit.js` that names `unit.ts` leads there. A workspace package's name leads to the file its package.json exports
 * under that subpath, as npm links it. Only tracked files count, by their paths from the repository's top.
 */
export function gateTargets(ts: Ts, repository: Repository, top: string = process.cwd()): Targets {
  const tracked = new Set(repository.files);
  const inRepository = (path: string) => relative(top, resolve(top, path)).split("\\").join("/");
  const host = {
    fileExists: (path: string) => tracked.has(inRepository(path)),
    readFile: (path: string) => (tracked.has(inRepository(path)) ? repository.read(inRepository(path)) : undefined),
  };
  const packages = repository.files.filter(path => /^(?:packages|apps)\/[^/]+\/package\.json$/.test(path)).flatMap(path => {
    const manifest = JSON.parse(repository.read(path)) as { name?: string; exports?: unknown; main?: string };
    return manifest.name ? [{ name: manifest.name, dir: dirname(path), exports: manifest.exports ?? manifest.main ?? "./index.js" }] : [];
  });
  // Every file a subpath's exports name, under any condition however nested, since Node and TypeScript each pick their own.
  const named = (target: unknown): string[] => typeof target === "string" ? [target] : target !== null && typeof target === "object" ? Object.values(target).flatMap(named) : [];
  const workspaceFiles = (specifier: string): string[] => {
    const workspace = packages.find(entry => specifier === entry.name || specifier.startsWith(`${entry.name}/`));
    if (workspace === undefined) return [];
    const subpath = specifier === workspace.name ? "." : `.${specifier.slice(workspace.name.length)}`;
    const exports = workspace.exports;
    const conditional = exports !== null && typeof exports === "object" && !Array.isArray(exports) && Object.keys(exports).every(key => !key.startsWith("."));
    const target = typeof exports === "string" || Array.isArray(exports) || conditional ? (subpath === "." ? exports : undefined) : (exports as Record<string, unknown> | null)?.[subpath];
    return named(target).map(path => inRepository(join(workspace.dir, path)));
  };
  const options = new Map<string, object>();
  // TypeScript resolves an import in the file's own mode, or in the mode its resolution-mode attribute names, and a mode
  // picks extensions and package conditions; this follows the file each mode leads to, so no mode lsc reads is left out.
  const compiler = ts as Ts & { ModuleKind: Record<string, number> };
  const resolveIn = ts.resolveModuleName as (name: string, containing: string, options: object, host: object, cache?: undefined, redirected?: undefined, mode?: number) => { resolvedModule?: { resolvedFileName: string } };
  const modes = [undefined, compiler.ModuleKind.ESNext, compiler.ModuleKind.CommonJS];
  return (file: string) => {
    const at = resolve(top, file);
    const config = ts.findConfigFile(dirname(at), host.fileExists) ?? "";
    let chosen = options.get(config);
    if (chosen === undefined) {
      const read = config ? ts.readConfigFile(config, host.readFile).config : undefined;
      chosen = { ...read === undefined ? {} : ts.parseJsonConfigFileContent(read, ts.sys, dirname(config)).options, allowJs: true };
      options.set(config, chosen);
    }
    const text = repository.read(file);
    return [...moduleSpecifiers(ts, at, text), ...typeImportSpecifiers(ts, at, text)].flatMap(specifier => {
      const resolved = modes.flatMap(mode => resolveIn(specifier, at, chosen, host, undefined, undefined, mode).resolvedModule?.resolvedFileName ?? []);
      return [...new Set([...resolved.map(inRepository), ...workspaceFiles(specifier)])].filter(path => tracked.has(path));
    });
  };
}

/**
 * The modules a file names in import types, `import("…").T` and `typeof import("…")`, in its code and its JSDoc, and in
 * JSDoc `@import` tags: TypeScript, and so lsc, reads them as it reads an import, but they are types and comments, not
 * import declarations or calls.
 */
function typeImportSpecifiers(ts: Ts, file: string, text: string): string[] {
  const kind = ts.SyntaxKind;
  const found: string[] = [];
  const visit = (node: { kind: number; argument?: { literal?: { kind: number; text: string } }; moduleSpecifier?: { kind: number; text: string }; jsDoc?: unknown[] }) => {
    const literal = node.kind === kind.ImportType ? node.argument?.literal : node.kind === kind.JSDocImportTag ? node.moduleSpecifier : undefined;
    if (literal !== undefined && (literal.kind === kind.StringLiteral || literal.kind === kind.NoSubstitutionTemplateLiteral)) found.push(literal.text);
    for (const doc of node.jsDoc ?? []) visit(doc as never);
    ts.forEachChild(node as never, visit as never);
  };
  visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true) as never);
  return found;
}

/** Resolve imports on demand. Grouping and change detection share one plan's answers, never a later plan's. */
function importsOf(tracked: ReadonlySet<string>, targets: Targets): Targets {
  const edges = new Map<string, string[]>();
  return file => {
    if (!tracked.has(file) || !/\.(?:[cm]?ts|[cm]?js|tsx|jsx)$/.test(file)) return [];
    let found = edges.get(file);
    if (found === undefined) {
      found = [...new Set(targets(file))];
      edges.set(file, found);
    }
    return found;
  };
}

/**
 * Committed units, each by its TypeScript source, grouped so that a unit and every unit it imports from share a group,
 * and so on through those units' own imports. The trust gate takes a function a unit imports as proved only when it
 * checks the file the import names, so a trust gate run over one group finds every proof the group's units import. A
 * unit that reaches another only through a module that isn't a unit, or by naming its file, imports no proof from it.
 */
export function unitGroups(units: readonly string[], targets: Targets): string[][] {
  const group = new Map(units.map(unit => [unit, unit]));
  const find = (unit: string): string => {
    const parent = group.get(unit)!;
    if (parent === unit) return unit;
    const root = find(parent);
    group.set(unit, root);
    return root;
  };
  for (const unit of units) {
    for (const imported of targets(unit)) if (group.has(imported)) group.set(find(imported), find(unit));
  }
  const groups = new Map<string, string[]>();
  for (const unit of units) groups.set(find(unit), [...(groups.get(find(unit)) ?? []), unit]);
  return [...groups.values()];
}

/** Seconds each unit's proof steps took on one runner, by the unit as `unitGroups` names it. */
export type UnitTimes = ReadonlyMap<string, number>;

/** The committed timings file each runner reads its part by, beside this script. */
export const unitTimesFile = join(import.meta.dirname, "lemmascript-unit-times.json");

/**
 * The timings file's seconds by unit: a JSON object whose every value is a positive finite number. Anything else is
 * refused, so a broken file stops the runners rather than spreading the units by guesses.
 */
export function readUnitTimes(text: string): Map<string, number> {
  const read: unknown = JSON.parse(text);
  if (read === null || typeof read !== "object" || Array.isArray(read)) throw new Error("the timings file isn't a JSON object of seconds by unit");
  const times = new Map<string, number>();
  for (const [unit, seconds] of Object.entries(read)) {
    if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) throw new Error(`the timings file gives ${unit} ${JSON.stringify(seconds)}, not a positive number of seconds`);
    times.set(unit, seconds);
  }
  return times;
}

/**
 * Each unit's seconds: its measured time, or for a unit with none, such as a new one, the mean of the measured ones;
 * with nothing measured, every unit counts 1, so the runners share the units by count.
 */
export function unitSeconds(times: UnitTimes): (unit: string) => number {
  const measured = [...times.values()];
  const fallback = measured.length === 0 ? 1 : measured.reduce((sum, seconds) => sum + seconds, 0) / measured.length;
  return unit => times.get(unit) ?? fallback;
}

/**
 * Groups spread over `total` runners by their units' seconds: the longest group first, each to the runner with the
 * least time so far, the first such runner on a tie. A group is never split, since its units prove together.
 */
export function runnerParts(groups: readonly (readonly string[])[], total: number, seconds: (unit: string) => number = () => 1): string[][] {
  const parts: string[][] = Array.from({ length: total }, () => []);
  const loads: number[] = parts.map(() => 0);
  const cost = (group: readonly string[]) => group.reduce((sum, unit) => sum + seconds(unit), 0);
  const order = groups.map(group => ({ group, cost: cost(group), first: [...group].sort()[0]! }));
  for (const { group, cost } of order.sort((left, right) => right.cost - left.cost || right.group.length - left.group.length || left.first.localeCompare(right.first))) {
    const least = loads.indexOf(Math.min(...loads));
    parts[least]!.push(...group);
    loads[least]! += cost;
  }
  return parts;
}

/**
 * Why the runners' `parts` don't hold each of `units` exactly once, or undefined when they do: a unit no runner proves
 * would pass unproved, and one on two runners would prove twice what one runner's time was measured for.
 */
export function coverageProblem(parts: readonly (readonly string[])[], units: readonly string[]): string | undefined {
  const chosen = new Set(units);
  const runners = new Map<string, number[]>();
  const problems: string[] = [];
  parts.forEach((part, index) => {
    for (const unit of part) {
      if (!chosen.has(unit)) problems.push(`runner ${index + 1} holds ${unit}, which isn't a unit to prove`);
      runners.set(unit, [...(runners.get(unit) ?? []), index + 1]);
    }
  });
  for (const unit of units) {
    const on = runners.get(unit) ?? [];
    if (on.length === 0) problems.push(`no runner proves ${unit}`);
    else if (on.length > 1) problems.push(`${unit} is on runners ${on.slice(0, -1).join(", ")} and ${on.at(-1)}`);
  }
  return problems.length === 0 ? undefined : problems.join("; ");
}

/** Each tracked `.def.lean`'s unit: the TypeScript file beside it, or with none, the `.def.lean` itself. */
function unitOf(tracked: ReadonlySet<string>, file: string): string {
  const source = `${file.slice(0, -".def.lean".length)}.ts`;
  return tracked.has(source) ? source : file;
}

/** One runner's part: its units, the generated files that name them, and the seconds they were measured at. */
export type RunnerPart = { units: string[]; generated: string[]; seconds: number };

/**
 * Each unit's weight for the check that `pdd-kit tool backend` takes every unit (unit-backends.ts): how many files it
 * reads for the unit, its source, its test and the units they import, as `committedUnits` lists them, since each file
 * costs about the same. A unit's test weighs nothing of its own, since it is read with its unit, and so does a
 * generated file with no TypeScript file beside it, which the check reads no unit for.
 */
export function backendWeights(repository: Repository): (unit: string) => number {
  const weights = new Map(committedUnits(repository).units.map(unit => [unit.files[0]!, unit.files.length]));
  return unit => weights.get(unit) ?? 0;
}

/**
 * Every runner's part, as `runnerUnits` describes it, and why the runners prove what they do, the lightest part first,
 * or with `heaviestFirst` the heaviest. The Lean steps' parts go lightest first, so runner 1, which also runs the faithful
 * subset's evidence, has the least Lean work; the backend check's parts go heaviest first, so the runner with the most
 * Lean work has the least of that check. It throws when the parts don't hold each chosen unit exactly once (see
 * `coverageProblem`).
 */
export function runnerPlan(repository: Repository, total: number, targets: Targets, changed?: readonly Change[], seconds: (unit: string) => number = () => 1, heaviestFirst = false): { generated: string[]; parts: RunnerPart[]; why: string } {
  const tracked = new Set(repository.files);
  const generated = repository.files.filter(file => file.endsWith(".def.lean"));
  const units = generated.map(file => unitOf(tracked, file));
  const resolveImports = importsOf(tracked, targets);
  let groups = unitGroups(units, resolveImports);
  let why = "every unit";
  if (changed !== undefined) {
    const orphan = units.find(unit => unit.endsWith(".def.lean"));
    const everything = provesEverything(changed) ?? (orphan === undefined ? undefined : `${orphan} has no TypeScript file beside it, which the steps below check its source by, so the change can't be read against it`);
    if (everything !== undefined) why = `every unit: ${everything}`;
    else {
      const touched = touchedUnits(repository, units, changed.map(change => change.path), resolveImports);
      if (typeof touched === "string") why = `every unit: ${touched}`;
      else {
        groups = groups.filter(group => group.some(unit => touched.has(unit)));
        why = `the ${groups.flat().length} units in the groups the change touches`;
      }
    }
  }
  const load = (part: readonly string[]) => part.reduce((sum, unit) => sum + seconds(unit), 0);
  const parts = runnerParts(groups, total, seconds).map((part, place) => ({ part, place, load: load(part) })).sort((left, right) => (heaviestFirst ? right.load - left.load : left.load - right.load) || left.place - right.place).map(entry => entry.part);
  const problem = coverageProblem(parts, groups.flat());
  if (problem !== undefined) throw new Error(`The runners' parts don't hold each unit to prove exactly once: ${problem}`);
  return {
    generated,
    parts: parts.map(part => {
      const held = new Set(part);
      return { units: part, generated: generated.filter(file => held.has(unitOf(tracked, file))), seconds: part.reduce((sum, unit) => sum + seconds(unit), 0) };
    }),
    why,
  };
}

/**
 * The units runner `shard` of `total` proves, as the generated files that name them: each tracked `.def.lean` names the
 * unit of the TypeScript file beside it, and one with no TypeScript file beside it stands alone. With `changed`, a
 * pull request's change, the runners share only the groups that hold a unit it touches (see `touchedUnits`), unless
 * it needs every unit proved; without, they share every group, by their units' `seconds` (see `runnerParts`). Either
 * way the runners' parts together hold each chosen `.def.lean` just once.
 */
export function runnerUnits(repository: Repository, shard: number, total: number, targets: Targets, changed?: readonly Change[], seconds?: (unit: string) => number): { generated: string[]; mine: Set<string>; why: string } {
  const { generated, parts, why } = runnerPlan(repository, total, targets, changed, seconds);
  return { generated, mine: new Set(parts[shard - 1]!.generated), why };
}

/**
 * A file a pull request changed, whether it deleted it, and, for a TypeScript or JavaScript file, whether it declares
 * globally before or after the change (see `declaresGlobally`).
 */
export type Change = { path: string; deleted: boolean; global?: boolean };

/**
 * Why a pull request's change needs every unit proved, or undefined when only the units it touches do: it changes CI,
 * the trust gate, the trust ledger or the backends that write and check the proofs, a Lake package's setup, the installed dependencies
 * or TypeScript's configuration; it deletes a TypeScript, JavaScript or Lean file, which a unit may have read; or it
 * changes a file that declares globally, which lsc reads with every unit, import or not.
 */
export function provesEverything(changed: readonly Change[]): string | undefined {
  for (const { path, deleted, global } of changed) {
    const name = path.split("/").at(-1)!;
    if (deleted && /\.(?:[cm]?[jt]sx?|lean)$/.test(path)) return `it deletes ${path}, which this tree's imports can no longer show a unit reading`;
    if (global) return `${path} declares globally, before or after the change, and lsc reads what it declares with every unit`;
    if (path.startsWith(".github/")) return `${path} is CI's own`;
    if (/(?:^|\/)src\/backends\/(?:trust-kit|lemmascript|lean|lean-kit)\//.test(path)) return `${path} is in the trust gate or the backends that write and check the proofs`;
    if (/(?:^|\/)src\/trust\//.test(path)) return `${path} is in the trust ledger, which the trust gate and the backends judge every unit's account by`;
    if (["lakefile.lean", "lakefile.toml", "lean-toolchain", "lake-manifest.json"].includes(name)) return `${path} sets up a Lake package`;
    if (["package.json", "package-lock.json", "npm-shrinkwrap.json"].includes(name)) return `${path} changes the installed dependencies`;
    if (/^tsconfig.*\.json$/.test(name)) return `${path} changes how TypeScript, and so lsc, reads every file`;
  }
  return undefined;
}

/**
 * The units a change touches: a unit whose own files changed, its TypeScript file or a Lean file named after it; a
 * unit whose TypeScript imports, however deep, reach a changed file, since lsc reads what
 * a unit imports; a unit a changed file imports; and, however deep, a unit whose Lean files import a touched unit's
 * Lean modules. A string, why every unit is touched, when a changed Lean file is named after no unit.
 */
export function touchedUnits(repository: Repository, units: readonly string[], changed: readonly string[], targets: Targets): Set<string> | string {
  // Each Lean file's unit is the one with the longest name it starts with, so `x.test.def.lean` is x.test's, not x's.
  const owner = new Map<string, { unit: string; stem: string }>();
  for (const unit of units) {
    const stems = [unit.replace(/\.[cm]?ts$/, "").replace(/\.def\.lean$/, "")];
    for (const file of repository.files) {
      if (!file.endsWith(".lean")) continue;
      for (const stem of stems) if (file.startsWith(`${stem}.`) && stem.length > (owner.get(file)?.stem.length ?? -1)) owner.set(file, { unit, stem });
    }
  }
  const touched = new Set<string>();
  const changedSet = new Set(changed);
  for (const path of changed) {
    if (!path.endsWith(".lean")) continue;
    const unit = owner.get(path)?.unit;
    if (unit === undefined) return `${path} is a Lean file named after no unit`;
    touched.add(unit);
  }
  for (const unit of units) {
    const reached = new Set([unit]);
    const next = [unit];
    while (next.length > 0) for (const target of targets(next.pop()!)) if (!reached.has(target)) { reached.add(target); next.push(target); }
    if ([...reached].some(path => changedSet.has(path))) touched.add(unit);
  }
  // A changed file that imports a unit touches it: the trust gate checks that nothing outside the tests imports a test
  // file that holds a refuted SPOT, among everything else it reads of each unit.
  const unitSet = new Set(units);
  for (const path of changed) for (const target of targets(path)) if (unitSet.has(target)) touched.add(target);
  // A unit whose Lean files import a touched unit's Lean files, directly or through other Lean files, is touched too, and
  // so on, since its proofs build on them. Lean finds module `A.«b.c»` at A/b.c.lean under a library's source folder, so
  // an import leads to each tracked Lean file whose path ends so. Only files the units' own Lean files reach count.
  const leanFiles = repository.files.filter(file => file.endsWith(".lean"));
  const importers = new Map<string, Set<string>>();
  const reached = new Set(owner.keys());
  const pending = [...owner.keys()];
  while (pending.length > 0) {
    const file = pending.pop()!;
    const header = leanHeaderImports(repository.read(file));
    if (header === undefined) return `${file}'s header can't be read for its imports`;
    for (const parts of header) {
      const tail = `${parts.join("/")}.lean`;
      for (const imported of leanFiles.filter(other => other === tail || other.endsWith(`/${tail}`))) {
        importers.set(imported, (importers.get(imported) ?? new Set()).add(file));
        if (!reached.has(imported)) { reached.add(imported); pending.push(imported); }
      }
    }
  }
  const filesOf = (unit: string) => [...owner].filter(([, entry]) => entry.unit === unit).map(([file]) => file);
  const next = [...touched].flatMap(filesOf);
  const seen = new Set(next);
  while (next.length > 0) {
    for (const importer of importers.get(next.pop()!) ?? []) {
      if (seen.has(importer)) continue;
      seen.add(importer);
      next.push(importer);
      const unit = owner.get(importer)?.unit;
      if (unit !== undefined && !touched.has(unit)) { touched.add(unit); for (const file of filesOf(unit)) if (!seen.has(file)) { seen.add(file); next.push(file); } }
    }
  }
  return touched;
}

/**
 * The modules a Lean file's header imports, each as its name's parts, read as the pinned Lean reads a header
 * (Lean/Parser/Module.lean, and `whitespace` in Lean/Parser/Basic.lean): past spaces, newlines, `--` comments and nested
 * `/- -/` comments, an optional `module`, an optional `prelude`, then each `import`, with `public`, then `meta`, before it
 * and `all` after it, and one name, whose parts are plain identifiers or «escaped» ones joined by dots. Undefined when
 * the header holds anything this reader can't account for: a tab or a lone carriage return, a comment or escape that
 * never ends, a name with any other character; or when, after the header, a line starts as an import does, commented out
 * or not.
 */
export function leanHeaderImports(text: string): string[][] | undefined {
  const source = text.replaceAll("\r\n", "\n");
  let at = 0;
  // Lean's whitespace and comments; false where Lean refuses them, at a tab or a lone carriage return, or when a block
  // comment never ends. `/--` and `/-!` start doc comments, which are tokens, not whitespace; after any other `/-`, Lean
  // steps over one character unread, then counts `/-` and `-/`.
  const blank = (): boolean => {
    for (;;) {
      if (source[at] === "\t" || source[at] === "\r") return false;
      if (source[at] === " " || source[at] === "\n") at++;
      else if (source.startsWith("--", at)) at = source.includes("\n", at) ? source.indexOf("\n", at) : source.length;
      else if (source.startsWith("/-", at) && source[at + 2] !== "-" && source[at + 2] !== "!") {
        at += 3;
        for (let depth = 1; depth > 0;) {
          if (at >= source.length) return false;
          if (source.startsWith("-/", at)) { depth--; at += 2; } else if (source.startsWith("/-", at)) { depth++; at += 2; } else at++;
        }
      } else return true;
    }
  };
  const plain = /[A-Za-z_][A-Za-z0-9_'!?]*/y;
  // Whether `word` stands here as a whole token, which it then passes: no dot or other identifier character goes on.
  const keyword = (word: string): boolean => {
    plain.lastIndex = at;
    const after = source[at + word.length] ?? " ";
    if (plain.exec(source)?.[0] !== word || after === "." || after === "«" || after > "\x7f") return false;
    at += word.length;
    return true;
  };
  const name = (): string[] | undefined => {
    const parts: string[] = [];
    for (;;) {
      if (source[at] === "«") {
        const end = source.indexOf("»", at + 1);
        if (end === -1) return undefined;
        parts.push(source.slice(at + 1, end));
        at = end + 1;
      } else {
        plain.lastIndex = at;
        const part = plain.exec(source)?.[0];
        if (part === undefined) return undefined;
        parts.push(part);
        at += part.length;
      }
      if (source[at] !== ".") break;
      at++;
    }
    return (source[at] ?? " ") > "\x7f" ? undefined : parts;
  };
  const names: string[][] = [];
  if (!blank() || (keyword("module") && !blank()) || (keyword("prelude") && !blank())) return undefined;
  for (;;) {
    const start = at;
    if ((keyword("public") && !blank()) || (keyword("meta") && !blank())) return undefined;
    if (!keyword("import")) { at = start; break; }
    if (!blank() || (keyword("all") && !blank())) return undefined;
    const imported = name();
    if (imported === undefined || !blank()) return undefined;
    names.push(imported);
  }
  return /^[ \t]*(?:(?:public|private|meta)[ \t]+)*import\b/m.test(source.slice(at)) ? undefined : names;
}

/**
 * Whether a TypeScript or JavaScript file declares what every file of its project sees, as TypeScript, and so lsc,
 * reads it: the file is a script, with no top-level import or export, so all it declares is global; or it holds
 * `declare global`, a `declare module "…"` (an ambient module or an augmentation of one), `export as namespace`, or any
 * `/// <…>` directive, such as a reference or no-default-lib, which change what the whole program loads. True too when
 * the file doesn't parse cleanly, since then what it declares can't be told.
 */
export function declaresGlobally(ts: Ts, file: string, text: string): boolean {
  const compiler = ts as Ts & { isExternalModule(file: unknown): boolean; NodeFlags: Record<string, number> };
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true) as unknown as Record<string, unknown>;
  const errors = tree.parseDiagnostics as readonly unknown[] | undefined;
  if (errors === undefined || errors.length > 0 || !compiler.isExternalModule(tree)) return true;
  // Any triple-slash directive, as the parser records it (a reference to a file, a types package or a lib, an AMD
  // dependency or module name, no-default-lib; a missing record counts), or anywhere in the text as `///` then `<`.
  const records = ["referencedFiles", "typeReferenceDirectives", "libReferenceDirectives", "amdDependencies"].map(field => tree[field]);
  if (records.some(record => !Array.isArray(record) || record.length > 0) || tree.moduleName !== undefined || tree.hasNoDefaultLib !== false) return true;
  if (/\/\/\/\s*</.test(text)) return true;
  const kind = ts.SyntaxKind;
  const declares = (node: { kind: number; flags: number; name?: { kind: number } }): boolean =>
    (node.kind === kind.ModuleDeclaration && ((node.flags & compiler.NodeFlags.GlobalAugmentation!) !== 0 || node.name?.kind === kind.StringLiteral)) ||
    node.kind === kind.NamespaceExportDeclaration ||
    (ts.forEachChild(node as never, child => (declares(child as never) ? true : undefined)) ?? false);
  return declares(tree as never);
}

/**
 * A pull request's changes from `git diff --name-status -z`'s fields, each TypeScript or JavaScript file marked global
 * when it declares globally at the head (`head` reads it) or, unless the change added it, at the base (`base`).
 */
export function changesOf(ts: Ts, fields: readonly string[], head: (path: string) => string, base: (path: string) => string): Change[] {
  const changes: Change[] = [];
  for (let index = 0; index + 1 < fields.length; index += 2) {
    const [status, path] = [fields[index]!, fields[index + 1]!];
    const deleted = status === "D";
    const sides = /\.[cm]?[jt]sx?$/.test(path) && !deleted ? [head(path), ...status === "A" ? [] : [base(path)]] : [];
    changes.push({ path, deleted, global: sides.some(text => declaresGlobally(ts, path, text)) });
  }
  return changes;
}

/**
 * The files a pull request's merge commit changes from its base, the commit's first parent, which a checkout two
 * commits deep holds; undefined when git can't tell, so every unit is proved.
 */
function pullRequestChange(ts: Ts): Change[] | undefined {
  try {
    const out = execFileSync("git", ["diff", "--name-status", "--no-renames", "-z", "HEAD^1", "HEAD"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
    const base = (path: string) => execFileSync("git", ["cat-file", "blob", `HEAD^1:${path}`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    return changesOf(ts, out, path => readFileSync(path, "utf8"), base);
  } catch (error) {
    console.log(`git can't tell what the pull request changed (${(error as Error).message.split("\n")[0]}), so every unit is proved.`);
    return undefined;
  }
}

/** A runner's place, `SHARD/TOTAL`, both whole numbers from 1, with SHARD at most TOTAL; undefined for anything else. */
export function runnerPlace(text: string): { shard: number; total: number } | undefined {
  const match = /^(\d+)\/(\d+)$/.exec(text);
  if (!match) return undefined;
  const [shard, total] = [Number(match[1]), Number(match[2])];
  return shard >= 1 && total >= 1 && shard <= total ? { shard, total } : undefined;
}

function main(argv: readonly string[]): number {
  const place = runnerPlace(argv[0] ?? "");
  const touched = argv[1] === "--touched";
  if (!place || argv.length > (touched ? 2 : 1)) {
    console.error("usage: unit-shards.ts SHARD/TOTAL [--touched], two whole numbers from 1 with SHARD at most TOTAL");
    return 2;
  }
  const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
  const ts = lscTypeScript();
  if (ts === undefined) {
    console.error("The pinned lsc isn't on PATH, so its TypeScript compiler can't find the units' imports as the trust gate does: install the pinned lemmascript package first.");
    return 1;
  }
  const repository: Repository = { files, read: path => readFileSync(path, "utf8") };
  // With --touched, a pull request proves the units its change touches; anything else, or a change that can't be read,
  // proves them all.
  const changed = touched && process.env.GITHUB_EVENT_NAME === "pull_request" ? pullRequestChange(ts) : undefined;
  // Without --touched the part is the one the backend check takes, shared by what that check reads, heaviest first; with
  // it, the part the Lean steps prove, shared by the seconds their proofs took, lightest first (see `runnerPlan`).
  const seconds = touched ? unitSeconds(readUnitTimes(readFileSync(unitTimesFile, "utf8"))) : backendWeights(repository);
  const { generated, parts, why } = runnerPlan(repository, place.total, gateTargets(ts, repository), changed, seconds, !touched);
  const part = parts[place.shard - 1]!;
  const mine = new Set(part.generated);
  const longest = Math.max(...parts.map(other => other.seconds));
  console.log(`The runners ${touched ? "prove" : "check"} ${why}.`);
  if (touched) console.log(`Runner ${place.shard} of ${place.total} proves ${mine.size} of the ${generated.length} units' generated files, measured at ${Math.round(part.seconds)} s; the longest runner's part was measured at ${Math.round(longest)} s:`);
  else console.log(`Runner ${place.shard} of ${place.total} checks ${mine.size} of the ${generated.length} units' generated files with pdd-kit tool backend, ${part.seconds} files to read; the most any runner reads is ${longest}:`);
  for (const file of mine) console.log(`  ${file}`);
  const others = generated.filter(file => !mine.has(file));
  if (others.length > 0) execFileSync("git", ["--literal-pathspecs", "rm", "--cached", "--quiet", "--", ...others]);
  const kept = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(file => file.endsWith(".def.lean"));
  const missing = [...mine].filter(file => !kept.includes(file));
  const extra = kept.filter(file => !mine.has(file));
  if (missing.length > 0 || extra.length > 0) {
    console.error(`The index doesn't hold exactly this runner's part: missing ${JSON.stringify(missing)}, extra ${JSON.stringify(extra)}`);
    return 1;
  }
  return 0;
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
