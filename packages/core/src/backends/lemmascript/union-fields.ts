/**
 * Reads of a discriminated union's fields that `lsc` 0.6.6 translates wrong, so a proof holds that the TypeScript
 * falsifies, and the allowlist pdd-kit keeps them to instead.
 *
 * lsc's Lean reads a union field through a `match` on one variant, and gives every other variant the field type's
 * default (tools/src/lean-emit.ts:471-487), on the assumption that "the source guards every such access with a
 * discriminator test". It picks that variant from its own narrowing (tools/src/resolve.ts:994-1005,
 * tools/src/transform.ts:761-783), which has holes. Each of these builds and proves a postcondition node falsifies:
 *
 * - a field every variant carries, read with no test of the tag: `return s.name` proves `\result === ""` for a square;
 * - a narrowed name shadowed later (`const s = other`, a lambda's `s =>`, `for (const s of xs)`): lsc keeps the outer
 *   narrowing and reads the new value from the wrong variant;
 * - a narrowed name reassigned (`s = other`): lsc hoists the field read above the assignment and keeps the old value;
 * - a `forall` or `exists` in a clause that rebinds the name: lsc substitutes the outer field into the quantifier;
 * - a union parameter destructured in the signature (`({ name }: Shape)`): lsc drops which variant it was;
 * - a clause read of a field only some variants carry, with no guard: TypeScript never checks a `//@` line.
 *
 * So pdd-kit doesn't trust lsc's narrowing. union-fields.mjs reads the TypeScript with the compiler lsc carries and
 * allows a union field read only where all of this holds:
 *
 * - the union is bound once in its outermost function, as a parameter or a `const`: never reassigned, never shadowed
 *   (a nested declaration, a lambda or loop variable, a catch variable), never copied anywhere but into a call, and no
 *   field of it is ever written;
 * - the read is `name.field` (or `name["field"]`) on that name, within the read's own function, where lsc 0.6.6 itself
 *   narrows (tools/src/condition-facts.ts:352-389): in the true branch of an `if`, `?:` or `&&` on
 *   `name.tag === "literal"`, in a `switch (name.tag)` case nothing falls into, or after an early return or throw on
 *   `name.tag !== "literal"` with no `else`. The test is strict, its discriminant (a property whose string literal
 *   differs in every member) is on the left, and its literal is exactly one member's, on the right;
 * - a discriminant read (`s.kind`) is always allowed;
 * - every node that can run, in execution order, from the entry of the function the union is bound in to the read (its
 *   parameters' defaults and a `const`'s initializer included) is on a short allow-list of
 *   forms that can't write: an identifier, a literal, a property read, a unary, binary, logical or conditional operator
 *   (no assignment, `++` or `--`), a call lsc lowers to a pure expression (`Math.*`, `xs.includes(s)`, ...), a `const`
 *   of a name, and the statements that only hold others (`if`, `switch`, `return`, a block, `while`, `for`). Anything
 *   else, from an assignment, a destructuring, a call or `new` to a `let` or a form pdd-kit doesn't recognise, can
 *   change the union at runtime through any name for its object while lsc's Lean keeps it as it was. A loop that holds
 *   the read counts whole, and a branch that always returns or throws first doesn't count.
 *
 * It always refuses a union parameter destructured in its signature, any destructuring of a union, a union as a loop
 * variable, a `forall` or `exists` over a union, a quantifier that rebinds a union's name, and a clause read of a
 * union field with no `name.tag === "literal"` before it in the clause (`==>`, `&&` or the true branch of `?:`); clauses
 * come from lsc's own Typed IR, the parse it proves. It refuses a union read in a clause that holds after the body has
 * run (an `ensures`, a loop invariant, an `assert`) when the body has any node outside the allow-list, and a write to a
 * field of a union through any expression, its tag included. The allow-list covers a union read through a member path
 * (`o.u.kind`) too; a field read through one is refused anyway.
 *
 * A union's discriminant is the one lsc's own declaration of it names: the declaration named as the union's type alias,
 * whose variants' tags are the members' literals. A union with no such declaration, or more than one, has no tag.
 *
 * A second layer reads the Lean IR lsc generated itself: any read of a field several variants carry that lsc didn't pin to
 * one variant, or whose type differs by variant, is refused too. A pinned read is tied to the allowed reads of its own
 * function, name, union and field, and so is an unpinned read of a field one variant alone carries, which lsc's Lean
 * reads from that variant. Its IR keeps no source position, so those reads must all pick one variant, the one
 * lsc pinned; otherwise it is refused. So a test the allowlist takes but lsc doesn't narrow, or narrows to another
 * variant, still can't pass.
 *
 * The lsc whose TypeScript compiler and pipeline are asked is the one `lsc gen` runs: the pinned lemmascript package
 * pdd-kit installed in its tools folder (lsc-package.ts `lscPackage`), never an `lsc` on PATH. And the Lean that
 * pipeline emits must be the Lean `gen` wrote, byte for byte, so the clauses checked are the ones that Lean proves. The
 * check runs only for a file whose types, as `lsc info --typed` reports them, include a discriminated union or an alias.
 *
 * Its scope is the backend's resolution (`supports()`) and `pdd-kit tool lemmascript report`, like the closure,
 * default, module-state and warning checks beside it: the trust gate (`lemmascriptTrust` and the CI gate) doesn't run
 * any of them yet, so a unit already on LemmaScript keeps proving there until it does.
 */
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { processFailure, runProcess } from "../../workflows/lib/processes.ts";
import { lscPin, runLsc, type LscReport } from "./lsc.ts";
import { lscHome, lscPackage } from "./lsc-package.ts";
import type { UnionProblem } from "./union-fields.mjs";

const probe = fileURLToPath(new URL("union-fields.mjs", import.meta.url));

/** Whether lsc's own types for `file`, a path from `root`, include a discriminated union or an alias, which may be one; an `lsc info` that fails counts as yes. */
export async function declaresUnion(file: string, root: string, signal: AbortSignal): Promise<boolean> {
  const run = await runLsc(["info", "--typed", file], root, signal);
  if (!run.ok) return true;
  try {
    const decls = (JSON.parse(run.stdout) as { typeDecls?: { kind?: unknown }[] }).typeDecls;
    return !Array.isArray(decls) || decls.some(decl => decl?.kind === "discriminated-union" || decl?.kind === "alias");
  } catch {
    return true;
  }
}

/** Why one problem is refused, beginning with its function. */
function detail(problem: UnionProblem): string {
  const where = problem.function === "the module" ? "the module" : `\`${problem.function}\``;
  const union = problem.union ?? "a union";
  const name = problem.name ?? "the value";
  const proof = "so a proof can hold that the TypeScript falsifies";
  const tag = problem.tag ?? "<tag>";
  switch (problem.rule) {
    case "lean-unpinned":
      return `${where}'s Lean, as lsc generated it, reads ${problem.field}, which ${problem.variants?.join(" and ") ?? "several variants"} carry, from ${problem.reads} and gives the other variants the default: lsc didn't narrow this read to one variant, whatever the TypeScript tests, ${proof}. Test the tag where lsc narrows: \`x.${tag} === "..."\` in an if, ?: or &&, a switch on the tag, or an early return after \`x.${tag} !== "..."\``;
    case "lean-types-differ":
      return `${where}'s Lean reads ${problem.field}, which ${problem.variants?.join(" and ") ?? "several variants"} carry with different types, from ${problem.reads}. lsc pins such a read by its type when no test pins it, and its Lean doesn't tell that apart, so pdd-kit can't tell the Lean reads the right variant. Give ${problem.field} the same type in every variant, a name of its own in each, or keep it outside the union`;
    case "lean-unmatched":
      return `${where}'s Lean, as lsc generated it, reads ${problem.field} from ${problem.reads}${problem.name === undefined ? " through an expression lsc made" : ` through ${problem.name}`}, and no test pdd-kit checked on ${problem.name ?? "a name"} picks ${problem.reads} for that read, so pdd-kit can't tell the Lean follows the TypeScript. Read ${problem.field} from a parameter or const where \`x.${tag} === "${problem.reads}"\` holds, in an if, ?: or &&, a switch case, or after an early return`;
    case "lean-ambiguous":
      return `${where}'s Lean, as lsc generated it, reads ${problem.field} from ${problem.reads} through ${name}, but ${where} reads ${problem.field} from ${name} under tests that pick ${problem.detail ?? "different variants"}, and lsc's Lean doesn't say which read is which, so pdd-kit can't tie this one to its test. Read ${problem.field} from ${name} under one variant in each function: move the reads for the other variants into a function of their own`;
    case "lean-undeclared":
      return `${where}'s Lean reads ${problem.field} through a ${union} whose declaration lsc didn't report, and gives some variant the default for it. Narrow the union to one variant before the read`;
    case "unnarrowed":
      return `${where} reads ${problem.field} from ${name}, a ${union}, outside a test of its tag lsc narrows on. lsc's Lean reads a field from one variant and gives the others its default unless the read sits where \`${name}.${tag} === "..."\` holds, ${proof}. Read it in the true branch of an if, ?: or && on that test, in a switch case on the tag, or after an early return on \`${name}.${tag} !== "..."\``;
    case "through-expression":
      return `${where} reads ${problem.field} through ${problem.detail ?? "an expression"}, a ${union}, not through a name narrowed by a test of its tag, ${proof}. Bind the value to a const, test its tag, then read the field`;
    case "computed":
      return `${where} reads a field of ${name}, a ${union}, by a computed key, which no test of the tag narrows. Read it by its name`;
    case "shadowed":
      return `${where} binds ${name} more than once, and one of them is a ${union}: a nested declaration, a lambda, loop or catch variable reuses the name. lsc keeps a narrowing of one ${name} for the other, ${proof}. Rename one`;
    case "reassigned":
      return `${where} assigns to ${name}, a ${union}. lsc keeps the fields it read from the old value, ${proof}. Bind the new value to a const of its own`;
    case "after-call":
      return `${where} reads ${problem.field ?? "a field"} from ${name}, a ${union}, after ${problem.detail ?? "a statement"}, which can run first and isn't a simple read, a pure call or a const of one. It can change ${name} at runtime, through ${name} or another name for the same object, while lsc's Lean keeps ${name} as it was, ${proof}. Read the union's fields before any such statement`;
    case "clause-after-call":
      return `${where}'s clause reads ${problem.field ?? "a field"} from ${name}, a ${union}, after the body has run ${problem.detail ?? "a statement"}, which isn't a simple read, a pure call or a const of one. It can change ${name} at runtime, through ${name} or another name for the same object, while lsc's Lean keeps ${name} as it was, so the clause can hold in Lean while the TypeScript breaks it. Read the union only in a requires, or keep the body to such reads`;
    case "mutated":
      return `${where} writes to a field of ${name}, a ${union}. A test of the tag holds only while the value doesn't change, and lsc's Lean doesn't follow the write, ${proof}. Build a new value and bind it to a const of its own`;
    case "not-const":
      return `${where} binds ${name}, a ${union}, with let or var. Only a parameter or a const may hold a union whose fields are read: bind it with const`;
    case "loop-variable":
      return `${where} iterates over ${union} values as ${name}. lsc may read a narrowed outer value in the loop, ${proof}. Pass each value to a function that takes it as a parameter`;
    case "aliased":
      return `${where} copies ${name}, a ${union}, into ${problem.detail === "an object literal" ? "an object literal" : "another binding or value"}. A test of the tag on one name doesn't narrow the copy in lsc's Lean. Read the fields from ${name} itself`;
    case "destructured-parameter":
      return `${where} destructures a ${union} parameter in its signature. lsc flattens it to the fields and drops which variant it was, ${proof}. Take the union as a named parameter and read its fields after a test of its tag`;
    case "destructured":
      return `${where} destructures a ${union}. lsc reads each field from one variant, ${proof}. Read the fields from a named const after a test of its tag`;
    case "quantifier-over-union":
      return `${where}'s //@ clause quantifies over ${union} with forall or exists, as ${name}. lsc's Lean reads the bound value's fields from one variant, ${proof}. Quantify over an index or another type`;
    case "quantifier-shadows":
      return `${where}'s //@ clause binds ${name} in a forall or exists, the name of a ${union} parameter. lsc substitutes the parameter's narrowed fields into the quantifier, ${proof}. Rename the bound variable`;
    case "clause-unnarrowed":
      return `${where}'s //@ clause reads ${problem.field} from ${name}, a ${union}, with no test of its tag before it. TypeScript doesn't check a //@ line, and lsc's Lean gives the other variants the default, ${proof}. Guard the read, as in \`${name}.${tag} === "..." ==> ...\``;
    case "clause-through-expression":
      return `${where}'s //@ clause reads ${problem.field} through an expression whose type is ${union}, not a name a test of the tag narrows, ${proof}. Read it from a parameter after a test of its tag`;
  }
}

/** Why the Lean `lsc gen` wrote, `generated` by path, isn't what the pipeline emitted, `emitted` by file name; undefined when they are the same files, byte for byte. */
function unlike(generated: ReadonlyMap<string, string>, emitted: Readonly<Record<string, string>>): string | undefined {
  const written = new Map([...generated].map(([path, text]) => [basename(path), text]));
  const names = [...new Set([...written.keys(), ...Object.keys(emitted)])].sort();
  const differ = names.filter(name => written.get(name) !== emitted[name]);
  return differ.length ? `the Lean lsc gen wrote isn't what that pipeline emits (${differ.join(", ")}), so the lsc gen ran isn't the one asked` : undefined;
}

/**
 * The union reads and bindings in `file`, a path from `root`, outside the allowlist, each with its line (a clause's is
 * its function's, from `report`); or, when the pinned lsc can't be asked or its Lean isn't `generated`, the Lean `lsc
 * gen` wrote for `file` by path, one problem saying why.
 */
export async function unionFieldProblems(file: string, root: string, report: LscReport, generated: ReadonlyMap<string, string>, signal: AbortSignal): Promise<{ line?: number; detail: string }[]> {
  const asked = (why: string) => [{ detail: `it reads a discriminated union, and the pinned lsc, whose TypeScript compiler and pipeline say which of its reads are safe, can't be asked: ${why}` }];
  // The pinned package's files, found here where pdd-kit's own modules load, and handed to the probe, which runs as a
  // plain Node.js script.
  let lsc: { entry: string; dist: string; morph: string };
  try {
    lsc = lscPackage(lscPin.version, lscHome());
  } catch (error) {
    return asked(error instanceof Error ? error.message : String(error));
  }
  const result = await runProcess([process.execPath, probe, lsc.entry, lsc.dist, lsc.morph, resolve(root, file)], { cwd: root, signal });
  const failure = processFailure(result);
  let answer: { problems?: UnionProblem[]; lean?: Record<string, string>; problem?: string } | undefined;
  try {
    answer = failure === undefined ? JSON.parse(result.stdout) as typeof answer : undefined;
  } catch {
    answer = undefined;
  }
  const why = answer?.problems === undefined || answer.lean === undefined ? failure ?? answer?.problem ?? "it printed no answer" : unlike(generated, answer.lean);
  if (why !== undefined || answer?.problems === undefined) return asked(why ?? "it printed no answer");
  const lines = new Map(report.functions.map(entry => [entry.name, entry.line]));
  return answer.problems
    .map(problem => ({ line: problem.line ?? lines.get(problem.function), detail: detail(problem) }))
    .sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
}
