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
 * Its scope is the backend's resolution (`supports()`) and `pdd-kit tool lemmascript report`, like the other soundness
 * checks beside it; the trust gate doesn't run any of them yet.
 */
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";

import { programOnPath } from "../path-program.ts";
import { externContracts } from "./closures.mjs";
import { lscPin } from "./lsc.ts";
import { mutationProblems, type ExtractedFunction, type MutationProblem } from "./mutations.mjs";
import { lscEntry } from "./union-fields.mjs";

/** The slice of ts-morph this file touches: the project lsc reads a file into, and the TypeScript compiler it carries. */
type Morph = {
  ts: { ScriptTarget: { ESNext: number }; findConfigFile(from: string, exists: (path: string) => boolean): string | undefined; sys: { fileExists(path: string): boolean } };
  Project: new (options: object) => {
    addSourceFileAtPath(path: string): unknown;
    getSourceFile(path: string): unknown;
    resolveSourceFileDependencies(): unknown;
    getProgram(): { compilerObject: LscProgram };
  };
};
/** The slice of a TypeScript program this file and accessors.ts touch; the .mjs checks read the rest. */
type LscProgram = { getSourceFile(name: string): { fileName: string } | undefined; getTypeChecker(): unknown };

/**
 * The ts-morph of the lemmascript package behind the `lsc` that `runLsc` runs, the one in PATH's absolute folders
 * (`programOnPath`), tied to it at the pin as union-fields.mjs's `lscEntry` ties it (npm's link on Linux and macOS; on
 * Windows nothing ties them); or why there is none. It must resolve inside that package, or inside the node_modules
 * folder that holds it, where npm puts the package's own dependencies, never from a folder above them.
 */
export function lscMorph(env: NodeJS.ProcessEnv): Morph | string {
  const lsc = programOnPath("lsc", env);
  let entry: string;
  try {
    entry = lscEntry(lscPin.version, { PATH: lsc === undefined ? "" : dirname(lsc) }).entry;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  const pkg = dirname(dirname(dirname(entry)));
  const install = basename(dirname(pkg)) === "node_modules" ? dirname(pkg) : pkg;
  const load = createRequire(entry);
  let found: string;
  try {
    found = realpathSync(load.resolve("ts-morph"));
  } catch {
    return `the lemmascript package the lsc on PATH runs, ${pkg}, carries no ts-morph`;
  }
  const inside = relative(install, found);
  if (inside === "" || inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside)) return `the lsc on PATH would load ts-morph from ${found}, outside its own install, ${install}`;
  try {
    return load("ts-morph") as Morph;
  } catch (error) {
    return `the ts-morph of the lsc on PATH, ${found}, doesn't load: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/** Why one problem is refused, beginning with its function. */
function detail(problem: MutationProblem): string {
  const where = `\`${problem.function}\``;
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
      return `${where} calls \`${problem.detail}\`, which pdd-kit can't read: a function value, an interface's method, a function lsc doesn't translate in the unit's files (one imported from outside them, or in a namespace), or a standard-library function that may change what it reaches. lsc's Lean treats the call as changing nothing, so a proof can hold what the TypeScript falsifies. Call only functions declared in the unit's files, \`Math.*\`, and string, number, array, map and set methods`;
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
 * way. The program is the one lsc reads `file` in.
 */
export function changeProblems(file: string, unit: ReadonlyMap<string, readonly ExtractedFunction[] | undefined>, externs: ReadonlySet<string>, env: NodeJS.ProcessEnv = process.env): { line?: number; detail: string }[] {
  const morph = lscMorph(env);
  if (typeof morph === "string") return [{ detail: `can't be read for changes lsc's Lean doesn't follow, since the TypeScript compiler of the pinned lsc can't be loaded: ${morph}` }];
  const path = resolve(file);
  const files = new Map([...unit].map(([other, lines]) => [resolve(other), lines] as const).filter(([other]) => existsSync(other)));
  if (!existsSync(path)) return [{ detail: "can't be read for changes lsc's Lean doesn't follow" }];
  if (!files.has(path)) files.set(path, undefined);
  try {
    return problemsIn(morph, path, files, externs);
  } catch (error) {
    return [{ detail: `can't be read for changes lsc's Lean doesn't follow: ${error instanceof Error ? error.message : String(error)}` }];
  }
}

/**
 * lsc's own program for `path`, as its runFile loads it (tools/src/source-projects.ts): the nearest tsconfig.json with
 * the files it names, and the file with what it imports only when that project leaves it out; or strict ESNext with the
 * ESNext library, then the file and what it imports. `also`'s files and what they import join it, when a check needs
 * the unit's other files beside it.
 */
export function lscProgram(morph: Morph, path: string, also: readonly string[] = []): LscProgram {
  const tsConfigFilePath = morph.ts.findConfigFile(dirname(path), other => morph.ts.sys.fileExists(other));
  const project = tsConfigFilePath === undefined
    ? new morph.Project({ compilerOptions: { strict: true, target: morph.ts.ScriptTarget.ESNext, lib: ["lib.esnext.d.ts"] } })
    : new morph.Project({ tsConfigFilePath });
  // A file the configured project leaves out comes in with what it imports, as SourceProjects adds it.
  const left = [path, ...also].filter(file => tsConfigFilePath === undefined || project.getSourceFile(file) === undefined);
  for (const file of left) project.addSourceFileAtPath(file);
  if (left.length) project.resolveSourceFileDependencies();
  return project.getProgram().compilerObject;
}

function problemsIn(morph: Morph, path: string, unit: ReadonlyMap<string, readonly ExtractedFunction[] | undefined>, externs: ReadonlySet<string>): { line?: number; detail: string }[] {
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
    .map(problem => ({ line: problem.line, detail: detail(problem) }));
}
