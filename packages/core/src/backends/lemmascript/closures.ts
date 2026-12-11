/**
 * What a closure may capture and still be translated to Lean as TypeScript means it. `lsc` 0.6.6 doesn't refuse a
 * closure over anything: in LemmaScript, tools/src/extract.ts lowers an arrow function with no look
 * at what it captures (tools/src has no capture analysis), and tools/src/lean-emit.ts emits it as a Lean
 * `fun`, which copies each captured value when the closure is made (`let f := fun x => x + n`). So for `let n = 1; const f = (x) => x + n; n = 5; return f(1);`
 * JavaScript returns 6 and Lean's `f 1` is 2, the Lean builds, and `//@ ensures \result === 2` proves. An array
 * pushed to after a closure reads its length does the same, and so does one pushed to through a call
 * (`const arr: number[] = []; const f = (k) => arr.length + k; push1(arr); return f(0);`: node returns 1, the Lean
 * builds and proves `\result === 0`), or through an alias, since Lean's `push1 arr` and `b.push(1)` change a copy.
 * Deciding which captured values change is undecidable from the syntax: a call, an alias or a module-level binding
 * hides the change. So the rule is structural and fails closed: a closure may capture only what can't change.
 *
 * A closure is an arrow function, or a `function` expression or declaration inside another function. In a SPOT file
 * (`<name>.test.ts`), a function handed to node:test's `test`, `it`, `describe` or `suite` by a module-scope statement
 * that is that call alone, and every function inside it, is no closure and no function here, unless the statement has
 * a `//@` annotation: lsc reads such a statement's arrow only when it carries `//@ verify`. The unit is refused when a closure
 * captures (and so mentions, and doesn't declare itself)
 *
 * - (a) a `let` or `var` binding, or a `for` loop variable declared with one,
 * - (b) a `const` binding whose initializer isn't a literal of a primitive type (a number, a string, `true` or
 *   `false`, a bigint, or a template with no `${}`) or that has none, as a `for ... of` variable and a destructured
 *   name don't,
 * - (c) any binding of module scope: a `const`, a function, a class, an import, whatever is declared outside every
 *   function, or
 * - (d) a parameter of an enclosing function that isn't annotated `number`, `string`, `boolean` or `bigint`: an
 *   array, an object, a union, an optional or rest parameter, a destructured one, or one with no annotation.
 *
 * Anything else a closure captures (a nested function, a class, a catch variable) is refused too. A closure that
 * captures only primitive `const` literals and its own parameters is the one that stays on LemmaScript: its Lean
 * meaning is its TypeScript meaning, as `lsc` 0.6.6 builds it.
 *
 * The rule reads the TypeScript with the compiler the pinned lsc carries (its ts-morph's `ts`), which parses the file as
 * lsc itself does, never the text (closures.mjs): the functions, declarations, loops, catch clauses, imports and
 * parameters give the bindings, and each identifier outside a type is a mention. It works by name, so it refuses more
 * than it must and never less: a closure captures a name when it mentions it and neither it nor a closure inside it
 * declares it, a property of the same name counts as a mention, and a name is bad when any binding of that name in an
 * enclosing function or at module scope is. A file the compiler can't read whole is refused too, and so is one that
 * holds what the rule doesn't classify (a `using` declaration, a `with` statement), and every file when the compiler
 * of the pinned lsc can't be loaded. A method of a class or an object literal isn't a function here, since
 * `lsc` 0.6.6 never generates Lean for one: tools/src/extract.ts lowers only spread, shorthand and `key: value`
 * properties of an object literal and drops a method; tools/src/extract.ts keeps a class only for its
 * `//@ verify` methods, and tools/src/lean-emit.ts refuses such a class ("Lean class support not yet
 * implemented"), which `lsc gen` reports and the unit falls back on.
 *
 * What the rule doesn't try is to read the value a binding holds.
 *
 * A name can also mean another binding in lsc's Lean than in TypeScript, and has. lsc releases before 0.6.15 dropped the
 * braces of a block that stands on its own, so its declarations stayed in scope after it: `const v = 1; { const v = 2; }
 * return v;` mirrored as `let v := 1; let v := 2; v`, and `//@ ensures \result === 2` proved while node returns 1. An
 * earlier lsc also declared a `for (let i …)` loop's counter in the scope around the loop, so after the loop the Lean's
 * `i` was the counter where TypeScript's is an outer `i`, the module's included. The pinned lsc renames the inner binding
 * in both (`v_2`, `i_2`). The check still refuses (`scope`) a block on its own that declares a name, a `for` counter
 * named like any binding around it, and any declaration that reuses a name of a scope around it inside a function, which
 * is stricter than what was shown wrong: a rule that no name in scope is declared again doesn't rest on lsc's renaming,
 * nor on its keeping `if`, `while`, `for…of` and closure bodies apart.
 *
 * Module-scope state is the same mistake one level up. `lsc` 0.6.6 translates a module-scope binding it can read as a
 * Lean `def` that never changes (an array, a `Map`, a `Set`, a function held in a `let`) and leaves the rest out (a
 * number held in a `let` or `var`, an object, an imported value, whose Lean then doesn't build), and `lsc gen` accepts
 * each with no warning. So `const log: number[] = []` with `record(n)` doing `push1(log, n); return
 * log.length;` proves `\result === 0` while node returns 1, a `Map` set through a call proves it never holds the key,
 * and `let pick = (x) => x; pick = (x) => x + 1;` proves `choose(x) === x` while node returns `x + 1`. A function
 * that isn't a closure (a `function` declaration or expression outside every function) may therefore mention, in a
 * value, only the module's functions (a `function` declaration, or a `const` bound to an arrow or a `function`
 * expression), its `const`s bound to a primitive literal, and imports of either from the repository that
 * `functionVerdict` and `importVerdict` vouch for: `lsc` 0.6.6 translates the module's own as the `def`s they are
 * (`const LIMIT = 10` becomes `def LIMIT : Int := 10`, and a proof of `\result <= 10` for a clamp to it goes through
 * while one of `\result <= 9` fails; where lsc mirrors the function as a pure `def` ahead of the constant, the Lean
 * doesn't build, which claims nothing, and so does an imported constant, which lsc leaves out). A mention of any
 * other module-scope binding (a `let` or `var`, any other `const`, an import the check can't vouch for, or a class,
 * enum or namespace used as a value) refuses the unit. A mention in a type (a `: T` annotation, a `<T>` list, the
 * type after `as` or `satisfies`) or in a string's text is no mention, for closures too, since TypeScript erases a
 * type, so a type-only import is never refused. A
 * name the function declares itself shadows the module's for its whole body only when it is a parameter, a `var`, or
 * a declaration that is a statement of the body itself; one declared in a block inside it doesn't hide the module's
 * binding beside that block, so the rule refuses the mention.
 *
 * An import the file states a contract for is the one import the check takes without its own contract: a
 * `//@ extern <name>` (or `//@ extern <name>.<member>`) on a function declaration of the same file, which lsc turns
 * into an opaque function whose contract is an axiom and to which it sends the call by that name
 * (tools/src/extract.ts, `externName`). The declaration is best a type-only `declare function`, which TypeScript
 * erases, so nothing ships for it. The contract is then a trusted piece the plan states, as an `external_body` is in
 * Verus; a mention of the import that no such contract names (another member of a namespace import, say) is still
 * refused. The opaque function is pure, as every one lsc writes, so an extern still states that the function keeps no
 * state of its own: a package's, whose code the check can't read, is taken on trust (the trust gate's account says
 * so), while one that leads to a TypeScript file of the repository is read there, and refused unless its function
 * uses no state of its own (`externVerdict`).
 */
import { readFile } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";

import { externContracts, fileFindings } from "./closures.mjs";
import type { Binding, Findings, FunctionLike, ImportOf } from "./closures.mjs";
import { resolveImport, tsconfigAliases } from "./imports.ts";
import { lscHome } from "./lsc-package.ts";
import { lscMorph } from "./mutations.ts";
import { printedPath } from "../../workflows/lib/printed-path.ts";

export { externContracts };

/** What is wrong with a file's closures and functions: a closure over state it can't be trusted with, a function that uses module-scope state, or a name lsc may tie to another binding (`scope`: a block on its own that declares one, or a declaration that hides one), on its line, or a file the check can't read whole, which can't be vouched for. `detail` has no file name and no final full stop. */
/**
 * One thing the check refuses. `contract` marks a finding about an imported function only because it carries a `//@`
 * contract the unit doesn't prove: the function is pure, and the axiom lsc writes for its contract is an assumption a
 * reader can state, which the trust gate's own import accounting carries (proved by a file it checks, or a TRUSTED
 * comment at the import). A finding about an impure import never has it, whatever else the import carries.
 */
export type ClosureProblem = { kind: "closure" | "module-state" | "scope" | "unreadable"; line: number; detail: string; contract?: true };

/** A file the check can't read whole: the TypeScript compiler reports a syntax error (`parse`), or the file holds what the rule doesn't classify. */
class Unreadable {
  readonly line: number;
  readonly reason: string;
  readonly parse: boolean;
  constructor(line: number, reason: string, parse: boolean) {
    this.line = line;
    this.reason = reason;
    this.parse = parse;
  }
}

/** What reading a file leaves for a file that imports from it. */
type Analysis = Findings & {
  importReason: (binding: Binding, extern?: string) => Promise<string | undefined>;
  /** Why the function an import binding leads to isn't pure, for an extern that leads through this file (`importVerdict` with `purity`). */
  purityReason: (binding: Binding) => Promise<string | undefined>;
};

/** Where imports are read: the TypeScript compiler, the repository root they must resolve inside and its tsconfig aliases, the unit's own files, whose `//@` contracts the unit proves, and the files read so far or being read. */
type Scope = { ts: unknown; root: string; aliases: Awaited<ReturnType<typeof tsconfigAliases>>; unit: ReadonlySet<string>; signal: AbortSignal; read: Map<string, Analysis | Unreadable>; reading: Set<string>; contracts: Set<string> };

/** Whether a finding's reason is one only an imported function's unproved contract gives (`ClosureProblem.contract`). */
const contractOnly = (scope: Scope, detail: string) => [...scope.contracts].some(why => detail.includes(why));

/**
 * Why the TypeScript in `file` has a closure that captures what it may not, or a function that uses module-scope
 * state, one plain sentence for each closure or function and name, or nothing when it has none. Its imports are read
 * inside `root` (the file's folder when none is given), and `unit` names the files the unit itself verifies. The
 * TypeScript is read with the compiler of the pinned lsc pdd-kit installed (`lscMorph`), which parses it as lsc does. When that
 * compiler can't be loaded, or fails on a file, the file is refused as unreadable.
 */
export async function closureProblems(file: string, signal: AbortSignal, where: { root?: string; unit?: readonly string[] } = {}): Promise<ClosureProblem[]> {
  const morph = lscMorph(lscHome());
  if (typeof morph === "string") return [{ kind: "unreadable", line: 1, detail: `can't be read for what its closures capture and its functions use, since the TypeScript compiler of the pinned lsc can't be loaded: ${morph}` }];
  let analysis: Analysis | Unreadable;
  let scope: Scope;
  try {
    const root = resolve(where.root ?? dirname(file));
    scope = { ts: morph.ts, root, aliases: await tsconfigAliases(root), unit: new Set((where.unit ?? []).map(path => resolve(root, path))), signal, read: new Map(), reading: new Set(), contracts: new Set() };
    analysis = await analyze(resolve(file), scope);
  } catch (error) {
    if (signal.aborted) throw error;
    return [{ kind: "unreadable", line: 1, detail: `can't be read for what its closures capture and its functions use, since the TypeScript compiler of the pinned lsc failed on it: ${error instanceof Error ? error.message : String(error)}` }];
  }
  if (analysis instanceof Unreadable) {
    const what = analysis.parse ? `can't be read whole by the TypeScript grammar (${analysis.reason}, from line ${analysis.line})` : `holds ${analysis.reason}, on line ${analysis.line}`;
    return [{ kind: "unreadable", line: analysis.line, detail: `${what}, so what its closures capture and its functions use can't be checked` }];
  }
  return [...analysis.problems, ...analysis.scoped].map(({ kind, line, detail }) => ({ kind, line, detail, ...kind === "module-state" && contractOnly(scope, detail) ? { contract: true as const } : {} }));
}

/** `file` read once per check, or why it can't be read whole. */
async function analyze(file: string, scope: Scope): Promise<Analysis | Unreadable> {
  const known = scope.read.get(file);
  if (known !== undefined) return known;
  scope.signal.throwIfAborted();
  scope.reading.add(file);
  let analysis: Analysis | Unreadable;
  try {
    const text = await readFile(file, "utf8").catch((error: unknown) => new Unreadable(1, `it can't be read: ${error instanceof Error ? error.message : String(error)}`, true));
    if (text instanceof Unreadable) analysis = text;
    else {
      const reasons = new Map<Binding, Map<string, Promise<string | undefined>>>();
      const once = (binding: Binding, key: string, reason: () => Promise<string | undefined>) => {
        const known = reasons.get(binding) ?? new Map<string, Promise<string | undefined>>();
        reasons.set(binding, known);
        if (!known.has(key)) known.set(key, reason());
        return known.get(key)!;
      };
      const importReason = (binding: Binding, extern?: string) => extern === undefined
        ? once(binding, "import", () => importVerdict(binding, file, scope))
        : once(binding, `extern ${extern}`, () => externVerdict(binding, file, scope, extern));
      const purityReason = (binding: Binding) => once(binding, "purity", () => importVerdict(binding, file, scope, true));
      const found = await fileFindings(scope.ts, file, text, importReason);
      analysis = "unreadable" in found ? new Unreadable(found.unreadable.line, found.unreadable.reason, found.unreadable.parse) : { ...found, importReason, purityReason };
    }
  } finally {
    scope.reading.delete(file);
  }
  scope.read.set(file, analysis);
  return analysis;
}

const shown = (scope: Scope, file: string) => relative(scope.root, file).split(sep).join("/");

/**
 * Whether `fn`, imported from `file`, is what lsc's translation of an import says. `lsc` 0.6.6 translates an imported
 * function as an `opaque` Lean function of its arguments and its `//@` contract as an `axiom` (`import { next } from
 * "./helpers"` becomes `opaque next : Int`, and `//@ ensures \result >= 0` on an imported `clampCount` becomes `axiom
 * clampCount_spec (n : Int) : (clampCount n ≥ 0)`). So `next` that counts calls proves `next() - next() === 0` while
 * node returns -1, and a false contract proves whatever the importer claims from it. An imported function is
 * therefore faithful only when it uses no state of its own (the same check as the unit's own functions, in its file)
 * and carries no contract the unit doesn't prove (none, or one in a file of the unit). With `purity`, for an extern,
 * whose own `//@` contract and types stand in for the function's, only the first matters.
 */
function functionVerdict(analysis: Analysis, fn: FunctionLike, file: string, scope: Scope, label: string, purity = false): { why?: string; contract?: true } {
  const path = shown(scope, file);
  const owns = analysis.problemsIn(fn);
  // Its own findings make it impure unless each is only an import's unproved contract, which leaves it pure.
  const own = purity ? owns.find(problem => !contractOnly(scope, problem.detail)) : owns[0];
  if (purity && own === undefined) return {};
  if (own !== undefined) return { ...owns.every(problem => contractOnly(scope, problem.detail)) ? { contract: true as const } : {}, why: `whose \`${label}\` in ${printedPath(path)} isn't a function of its arguments alone (line ${own.line}: ${own.detail.split(". ")[0]}), while lsc translates an imported function as an opaque Lean function of its arguments` };
  const typed = analysis.typed(fn);
  if (typed.length) {
    const given = typed.map(entry => `${entry.name === "\\result" ? "its result" : `its parameter \`${entry.name}\``} the type \`${entry.type}\` (line ${entry.line})`).join(" and ");
    return { why: `whose \`${label}\` in ${printedPath(path)} gives ${given} with a \`//@ type\` line, which the importing file's Lean drops: lsc writes an opaque \`${label}\` over the types TypeScript declares, and its \`//@\` contract as an axiom over every value of them, values the proof never covered, which can prove anything (upstream LemmaScript#469). Drop the \`//@ type\` line and state the bound as a \`//@ requires\`, or don't import the function` };
  }
  if (analysis.annotated(fn) && !scope.unit.has(file)) return { contract: true, why: `whose \`${label}\` in ${printedPath(path)} carries a \`//@\` contract, which lsc turns into an axiom of the importing file's Lean that nothing in this unit proves: add ${printedPath(path)} to the unit` };
  return {};
}

/** Whether `file` exports `name` as something another module may use: nothing when it doesn't export it, `{}` when it may, and why not otherwise; with `purity`, as `functionVerdict` reads it for an extern. */
async function exportVerdict(file: string, name: string, scope: Scope, purity = false): Promise<{ why?: string; contract?: true } | undefined> {
  const path = shown(scope, file);
  if (scope.reading.has(file)) return { why: `which leads back to ${printedPath(path)} through an import cycle the check doesn't follow` };
  const analysis = await analyze(file, scope);
  if (analysis instanceof Unreadable) return { why: analysis.parse ? `whose ${printedPath(path)} the TypeScript grammar can't read whole` : `whose ${printedPath(path)} holds ${analysis.reason}` };
  const { found, stars } = analysis.exportOf(name);
  if (found === undefined) {
    for (const star of stars) {
      const target = await resolveImport(star, file, scope.root, scope.aliases);
      if (target === undefined) return { why: `which ${printedPath(path)} may re-export from \`${star}\`, which doesn't lead to a TypeScript file of the repository` };
      const verdict = await exportVerdict(target, name, scope, purity);
      if (verdict !== undefined) return verdict;
    }
    return undefined;
  }
  if ("why" in found) return { why: `which ${printedPath(path)} exports ${found.why}` };
  if ("reexport" in found) {
    const target = await resolveImport(found.reexport.specifier, file, scope.root, scope.aliases);
    if (target === undefined) return { why: `which ${printedPath(path)} re-exports from \`${found.reexport.specifier}\`, which doesn't lead to a TypeScript file of the repository` };
    return await exportVerdict(target, found.reexport.name, scope, purity) ?? { why: `which ${printedPath(path)} re-exports from ${printedPath(shown(scope, target))}, which doesn't export it in a form the check can follow` };
  }
  if ("fn" in found) return functionVerdict(analysis, found.fn, file, scope, name, purity);
  const binding = found.binding;
  const fn = analysis.functionOf(binding);
  if (fn !== undefined) return functionVerdict(analysis, fn, file, scope, binding.name, purity);
  if (binding.kind === "const" && binding.primitive) return {};
  if (binding.kind === "import") {
    const why = purity ? await analysis.purityReason(binding) : await analysis.importReason(binding);
    return why === undefined ? {} : { ...scope.contracts.has(why) ? { contract: true as const } : {}, why: `which ${printedPath(path)} imports in turn, ${why}` };
  }
  if (binding.kind === "let" || binding.kind === "var") return { why: `which ${printedPath(path)} declares as a \`${binding.kind}\` on line ${binding.line}, so that module may reassign it` };
  if (binding.kind === "const") return { why: `which ${printedPath(path)} declares on line ${binding.line} as a \`const\` whose value isn't a primitive literal or a function` };
  return { why: `which ${printedPath(path)} declares as a ${binding.kind} on line ${binding.line}, used here as a value` };
}

/**
 * Why a function may not use the import `binding` of `file` in a value, or nothing when it may: a type-only import, or
 * a function or a primitive `const` literal that a TypeScript file of the repository exports as one, found through a
 * relative path or a tsconfig `paths` alias and through any re-exports, whose function passes `functionVerdict`. A
 * package, a namespace import, an `export let` or `var`, and an export the check can't follow are refused. With
 * `purity`, for an extern that leads through `file`, the function need only be pure (`functionVerdict`).
 */
async function importVerdict(binding: Binding, file: string, scope: Scope, purity = false): Promise<string | undefined> {
  const from: ImportOf | undefined = binding.from;
  if (from === undefined) return `an import on line ${binding.line} in a form the check can't read`;
  if (from.typeOnly) return undefined;
  const where = `imported on line ${binding.line} from \`${from.specifier}\``;
  if (from.name === "*") return `${where} as a whole module, whose members the check doesn't follow`;
  const target = await resolveImport(from.specifier, file, scope.root, scope.aliases);
  if (target === undefined) return `${where}, which no relative path or tsconfig \`paths\` alias leads to a TypeScript file of the repository, so its code can't be read`;
  const verdict = await exportVerdict(target, from.name, scope, purity);
  if (verdict === undefined) return `${where}, which ${shown(scope, target)} doesn't export in a form the check can follow`;
  if (verdict.why === undefined) return undefined;
  const why = `${where}, ${verdict.why}`;
  if (verdict.contract) scope.contracts.add(why);
  return why;
}

/**
 * Why a function may not use the import `binding` of `file` where an `//@ extern` line names it (`member` when the line
 * names `<binding>.<member>`, else `""`), or nothing when it may. lsc takes the extern's contract as an axiom, which the
 * TRUSTED comment above it states, and the function as an opaque Lean function of its arguments: pure, changing neither
 * its arguments nor any other state. For a package, whose code the check can't read, the trust gate's account says so
 * and the extern is taken on trust. An import that leads to a TypeScript file of the repository is read there instead,
 * and refused unless the function it leads to uses no state of its own (whether it changes its arguments is the change
 * check's, mutations.ts), as is one whose module or member can't be told.
 */
async function externVerdict(binding: Binding, file: string, scope: Scope, member: string): Promise<string | undefined> {
  const specifier = binding.from?.specifier ?? binding.required;
  const where = `imported on line ${binding.line}${specifier === undefined ? "" : ` from \`${specifier}\``}, which an \`//@ extern\` line names`;
  if (specifier === undefined) return `${where}, in a form the check can't read, so it can't tell a package's function from one of the repository that keeps state`;
  if (binding.from?.typeOnly) return undefined;
  const target = await resolveImport(specifier, file, scope.root, scope.aliases);
  if (target === undefined) return undefined;
  const name = binding.from === undefined || binding.from.name === "*" ? member : binding.from.name;
  if (name === "") return `${where} as a whole module of the repository, whose members the check doesn't follow`;
  const verdict = await exportVerdict(target, name, scope, true);
  if (verdict === undefined) return `${where}, which ${shown(scope, target)} doesn't export in a form the check can follow`;
  return verdict.why === undefined ? undefined : `${where}, ${verdict.why}`;
}
