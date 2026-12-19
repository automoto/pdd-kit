/**
 * Changes to an array or object that `lsc` 0.6.6's Lean doesn't follow, and the rule pdd-kit keeps changes to instead.
 *
 * lsc gives every array and object value semantics: a binding copies (`let mut b : Array Int := b`), a callee changes
 * its own copy of what it's handed, and no two names share an object. TypeScript shares objects by reference. So a
 * change made through one name is invisible, in the Lean, to every other name for the same object: a second parameter
 * the caller passed the same array as, a local alias, the caller after the call. Each of these builds a proof of a
 * postcondition node falsifies:
 *
 * - `b.push(1)` with `a` and `b` the same array, then `a.length` read: proves the length unchanged;
 * - `b[0] = v` through another name, then `a[0]` read; `other.set(k, v)` with `m` the same map, then `m.has(k)` read;
 * - a callee pushing to its parameter (`add(xs)`), then the caller reading `xs.length`;
 * - a push through a second parameter, then a union bound from the first array's last element.
 *
 * (A record field write, `p.x = …`, fails at `lake build` in 0.6.6, which claims nothing, but the rule refuses it too.)
 *
 * So a function may change only an array or object it makes itself, and only while no other name can reach it.
 * mutations.mjs reads the TypeScript with the compiler lsc carries and refuses:
 *
 * - a change (a property or element write, a compound assignment, `++`/`--`, `delete`, a destructuring or `for…of`
 *   target, a mutating method such as `push`, `set` or `sort`) to anything but a fresh name: a `const` or `let` bound in
 *   its function to an object or array literal, or the standard library's `new Map`/`Set`/`Array`, changed straight
 *   through that name, never through something it holds;
 * - a change to a fresh name after a use that shares it can run (handed to a call, stored, bound to another name, a
 *   callback-taking or view-returning method), or while a `for…of` walks it, or through `set`, `add`, `sort`,
 *   `reverse`, `fill` or `copyWithin` with the result used, since they return the object itself;
 * - a call to anything but a function declared in the unit's files, an `//@ extern`, `Math.*`, `Array.isArray`,
 *   `String.fromCharCode`, or a standard-library string, number, array, map or set method: a function value, an
 *   interface's method, a function from another file, `Object.assign`, `Reflect.set` or `.call` may change any object
 *   it reaches; and a standard-library method handed a function that isn't written in place or declared in the unit.
 *
 * It runs wherever the soundness checks beside it run (soundness.ts): the backend's resolution (`supports()`), `pdd-kit
 * tool lemmascript report`, and the trust gate, which fails a unit it refuses.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

import { externContracts } from "./closures.mjs";
import { lscHome, lscPackage } from "./lsc-package.ts";
import { mutationProblems, type ExtractedFunction, type MutationProblem } from "./mutations.mjs";
import { lscPin } from "./pins.ts";
import { shownPath } from "../../workflows/lib/repository-paths.ts";

/** The slice of ts-morph this file touches: the project lsc reads a file into, and the TypeScript compiler it carries. */
export type Morph = {
  ts: { ScriptTarget: { ESNext: number }; findConfigFile(from: string, exists: (path: string) => boolean): string | undefined; sys: { fileExists(path: string): boolean }; computedOptions?: Readonly<Record<string, { computeValue(options: object): unknown }>> };
  Project: new (options: object) => {
    addSourceFileAtPath(path: string): unknown;
    getSourceFile(path: string): unknown;
    resolveSourceFileDependencies(): unknown;
    getCompilerOptions(): object;
    getProgram(): { compilerObject: LscProgram };
  };
};
/** The slice of a TypeScript program this file and accessors.ts touch; the .mjs checks read the rest. */
type LscProgram = { getSourceFile(name: string): { fileName: string } | undefined; getTypeChecker(): unknown };

/**
 * The ts-morph of the pinned lemmascript package pdd-kit installed in `folder`, the package `runLsc` runs, read by
 * lsc-package.ts's `lscPackage`; or why there is none.
 */
export function lscMorph(folder: string): Morph | string {
  const why = (error: unknown) => error instanceof Error ? error.message : String(error);
  let found: { entry: string; morph: string };
  try {
    found = lscPackage(lscPin.version, folder);
  } catch (error) {
    return why(error);
  }
  try {
    return createRequire(found.entry)(found.morph) as Morph;
  } catch (error) {
    return `the ts-morph of the pinned lsc, ${found.morph}, doesn't load: ${why(error)}`;
  }
}

/** Why one problem is refused, beginning with its function. */
function detail(problem: MutationProblem, root: string): string {
  const where = `\`${problem.function}\``;
  const besideOf = (other: string) => shownPath(root, other);
  const copy = "lsc's Lean changes a copy, so every other name for the same array or object (the caller's, another parameter, an alias) keeps the old value there, and a proof can hold what the TypeScript falsifies";
  const fix = "Change only an array or object the function makes itself (`const out: number[] = []`), straight through its name, before anything else can reach it";
  switch (problem.rule) {
    case "changes": {
      const what = problem.kind === "parameter" ? `${problem.name}, a parameter` : problem.kind === "this" ? "this" : problem.kind === "held" ? `what ${problem.name} holds` : `${problem.name}, which another name may also hold`;
      return `${where} changes ${what}, with \`${problem.detail}\`. ${copy}. ${fix}`;
    }
    case "after-share":
      return `${where} changes ${problem.name} with \`${problem.detail}\` after \`${problem.by?.text}\` on line ${problem.by?.line} lets another name reach it, which can run first. ${copy}. Make every change before ${problem.name} is handed on`;
    case "result-used":
      return `${where} uses \`${problem.detail}\` as a value, and lsc's Lean carries a change to ${problem.name} only through a statement of its own: here it drops it (\`const n = out.push(1)\` leaves \`out\` as it was), and \`set\`, \`add\` and \`sort\` return ${problem.name} itself besides. Make the change a statement of its own`;
    case "while-walked":
      return `${where} changes ${problem.name} with \`${problem.detail}\` while \`for (… of ${problem.by?.text})\` on line ${problem.by?.line} walks it: the loop sees the change in TypeScript and walks a copy in lsc's Lean. Collect the changes in a new array and apply them after the loop`;
    case "unread-callee":
      return `${where} calls \`${problem.detail}\`, which pdd-kit can't read: a function value, an interface's method, a function lsc doesn't translate in the unit's files (one imported from outside them, or in a namespace), or a standard-library function that may change what it reaches. lsc's Lean treats the call as changing nothing, so a proof can hold what the TypeScript falsifies. Call only functions declared in the unit's files, \`Math.*\`, and string, number, array, map and set methods${problem.from === undefined ? "" : `. \`${problem.detail}\` calls a function of ${besideOf(problem.from)}, a file outside the unit's${problem.extern ? ", which its `//@ extern` line doesn't vouch for: an extern covers only a package's function, whose code pdd-kit can't read" : ""}: add ${besideOf(problem.from)} to the files the unit and its trust gate check, so pdd-kit reads its body`}`;
    case "unread-callback":
      return `${where} hands \`${problem.by?.text}\` to \`${problem.detail}\`, a value that may be a function pdd-kit can't read (a function value, \`any\`, a generic, or a cast, which can make any value pass for another): the call may run it, and lsc's Lean treats the call as changing nothing. Write the function in place, name one declared in the unit's files, or hand it plain data with no cast`;
  }
}

/**
 * The changes lsc's Lean doesn't follow, and the calls pdd-kit can't read, in `file`, with each line and the reason; one
 * problem with no line when the check can't run (the TypeScript compiler of the pinned lsc can't be loaded, or the file
 * can't be read). `unit` holds the unit's files, `file` among them, each with the functions lsc extracts from it, by
 * the name and line `lsc extract` reports; a file with none given counts every function at its top. A function lsc
 * doesn't extract, in `file` or another of the unit's files, isn't read, even on the line of one it does, and a call to
 * it is refused. `externs` are the names `lsc extract` reports as `file`'s externs; a call to one is taken on trust only
 * when an `//@ extern` line of `file` names it too, since lsc reports an imported function it makes opaque the same
 * way. The program is the one lsc reads `file` in. A file the reasons name is shown from `root`, the repository's top.
 */
export function changeProblems(file: string, unit: ReadonlyMap<string, readonly ExtractedFunction[] | undefined>, externs: ReadonlySet<string>, folder = lscHome(), root = dirname(resolve(file))): { line?: number; detail: string }[] {
  const morph = lscMorph(folder);
  if (typeof morph === "string") return [{ detail: `can't be read for changes lsc's Lean doesn't follow, since the TypeScript compiler of the pinned lsc can't be loaded: ${morph}` }];
  const path = resolve(file);
  const files = new Map([...unit].map(([other, lines]) => [resolve(other), lines] as const).filter(([other]) => existsSync(other)));
  if (!existsSync(path)) return [{ detail: "can't be read for changes lsc's Lean doesn't follow" }];
  if (!files.has(path)) files.set(path, undefined);
  try {
    return problemsIn(morph, path, files, externs, root);
  } catch (error) {
    return [{ detail: `can't be read for changes lsc's Lean doesn't follow: ${error instanceof Error ? error.message : String(error)}` }];
  }
}

type Project = InstanceType<Morph["Project"]>;

/**
 * The projects of `withSharedLscPrograms`'s work: for each lsc installation's ts-morph, one per tsconfig.json and set of
 * compiler options over it, so two installations' checks never share a program their compilers didn't make.
 */
const sharedProjects = new AsyncLocalStorage<WeakMap<Morph, Map<string, Project>>>();

/**
 * Runs `work` with one lsc program per tsconfig.json and set of compiler options over it for every check inside it,
 * where each check would otherwise load its own: for a caller that checks many units of a tree that doesn't change while
 * it runs, such as CI's check of every committed unit or one `report`. A check of a file its tsconfig.json's project
 * leaves out still loads a program of its own.
 */
export function withSharedLscPrograms<T>(work: () => Promise<T>): Promise<T> {
  return sharedProjects.run(new WeakMap(), work);
}

/**
 * lsc's own program for `path`, as its runFile loads it (tools/src/source-projects.ts): the nearest tsconfig.json with
 * the files it names, and the file with what it imports only when that project leaves it out; or strict ESNext with the
 * ESNext library, then the file and what it imports. `also`'s files and what they import join it, when a check needs
 * the unit's other files beside it. `options` are compiler options set over the project's own. Inside
 * `withSharedLscPrograms`, a tsconfig.json's project that holds them all is loaded once for each set of options, and
 * options the project already has in effect, such as `strictNullChecks` under `strict`, read the project's own.
 */
export function lscProgram(morph: Morph, path: string, also: readonly string[] = [], options: Record<string, unknown> = {}): LscProgram {
  const tsConfigFilePath = morph.ts.findConfigFile(dirname(path), other => morph.ts.sys.fileExists(other));
  const scope = tsConfigFilePath === undefined ? undefined : sharedProjects.getStore();
  if (scope !== undefined && tsConfigFilePath !== undefined) {
    const shared = scope.get(morph) ?? new Map<string, Project>();
    scope.set(morph, shared);
    const loaded = sharedProject(morph, shared, tsConfigFilePath, options);
    if ([path, ...also].every(file => loaded.getSourceFile(file) !== undefined)) return loaded.getProgram().compilerObject;
  }
  const project = tsConfigFilePath === undefined
    ? new morph.Project({ compilerOptions: { strict: true, target: morph.ts.ScriptTarget.ESNext, lib: ["lib.esnext.d.ts"], ...options } })
    : new morph.Project({ tsConfigFilePath, compilerOptions: options });
  // A file the configured project leaves out comes in with what it imports, as SourceProjects adds it.
  const left = [path, ...also].filter(file => tsConfigFilePath === undefined || project.getSourceFile(file) === undefined);
  for (const file of left) project.addSourceFileAtPath(file);
  if (left.length) project.resolveSourceFileDependencies();
  return project.getProgram().compilerObject;
}

/** The shared project of `tsConfigFilePath` with `options` over it: the project's own when it already has every one in effect. */
function sharedProject(morph: Morph, shared: Map<string, Project>, tsConfigFilePath: string, options: Record<string, unknown>): Project {
  const load = (key: string, compilerOptions: Record<string, unknown>) => {
    const project = shared.get(key) ?? new morph.Project({ tsConfigFilePath, compilerOptions });
    shared.set(key, project);
    return project;
  };
  const own = load(JSON.stringify([tsConfigFilePath]), {});
  const entries = Object.entries(options);
  if (!entries.length) return own;
  const ownOptions = own.getCompilerOptions();
  const held = new Map(Object.entries(ownOptions));
  const computed = morph.ts.computedOptions === undefined ? undefined : new Map(Object.entries(morph.ts.computedOptions));
  const inEffect = (name: string) => computed?.get(name)?.computeValue(ownOptions) ?? held.get(name);
  if (entries.every(([name, value]) => inEffect(name) === value)) return own;
  entries.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return load(JSON.stringify([tsConfigFilePath, entries]), options);
}

function problemsIn(morph: Morph, path: string, unit: ReadonlyMap<string, readonly ExtractedFunction[] | undefined>, externs: ReadonlySet<string>, root: string): { line?: number; detail: string }[] {
  const program = lscProgram(morph, path);
  const source = program.getSourceFile(path);
  if (source === undefined) return [{ detail: "can't be read for changes lsc's Lean doesn't follow" }];
  const names = new Set<string>();
  const extracted = new Map<string, readonly ExtractedFunction[]>();
  for (const [other, functions] of unit) {
    const name = program.getSourceFile(other)?.fileName;
    if (name === undefined) continue;
    names.add(name);
    if (functions !== undefined) extracted.set(name, functions);
  }
  const declared = externContracts(readFileSync(path, "utf8"));
  return mutationProblems(morph.ts, program, source, names, extracted, new Set([...externs].filter(name => declared.has(name))))
    .sort((a, b) => a.line - b.line)
    .map(problem => ({ line: problem.line, detail: detail(problem, root) }));
}
