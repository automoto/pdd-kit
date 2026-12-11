/** Types for union-fields.mjs, which union-fields.ts runs and its tests import. */

/** Each rule a union read or binding can break. */
export type UnionRule = "after-call" | "clause-after-call" | "lean-unpinned" | "lean-types-differ" | "lean-undeclared" | "lean-unmatched" | "lean-ambiguous" | "unnarrowed" | "through-expression" | "computed" | "shadowed" | "reassigned" | "mutated" | "not-const" | "loop-variable" | "aliased" | "destructured-parameter" | "destructured" | "quantifier-over-union" | "quantifier-shadows" | "clause-unnarrowed" | "clause-through-expression";

/** One union read or binding outside the allowlist. */
export interface UnionProblem {
  /** The source line, for a problem in code; a clause's problem has none, and takes its function's. */
  line?: number;
  /** The function it is in, as the file names it, or "the module". */
  function: string;
  rule: UnionRule;
  /** The union-typed name involved, when there is one. */
  name?: string;
  field?: string;
  /** The union's type, as TypeScript or lsc names it. */
  union?: string;
  /** The union's discriminant, as lsc's declaration of it names it, when there is one. */
  tag?: string;
  /** What else the rule needs to say: the expression read through, what a value was copied into, or the call a read can follow, as `` `text` on line N ``. */
  detail?: string;
  /** For a rule on lsc's Lean: the variants that carry the field, and the one the Lean reads it from. */
  variants?: string[];
  reads?: string;
}

/** A union field read an allowlist took: its outermost function, the name it reads through, the union's declaration, the field, and the variant its test picks. */
export interface AllowedRead {
  function: string;
  receiver: string;
  union: string;
  field: string;
  variant: string;
}

export const rules: readonly UnionRule[];

/** The code problems in `source`, read with `ts`, the TypeScript compiler API lsc's ts-morph carries, `program`'s checker, and lsc's Typed IR `typeDecls`: a union's one declaration there, named as its alias, names its discriminant. `lsc.pure` holds the ids of lsc's builtins that change nothing. Each outermost function's first node outside the allow-list, or null, goes into `functionEffects`. */
export function codeProblems(ts: unknown, program: unknown, source: unknown, typeDecls?: readonly unknown[], allowed?: AllowedRead[], lsc?: { pure: readonly string[] }, functionEffects?: Map<string, string | null>): UnionProblem[];

/** The clause problems in lsc's Typed IR `functions`, given the module's `typeDecls`. */
export function clauseProblems(functions: readonly unknown[], typeDecls: readonly unknown[], allowed?: AllowedRead[], functionEffects?: ReadonlyMap<string, string | null>): UnionProblem[];

/** The reads in lsc's Lean IR `decls` that its Lean reads through a fallback for some variant, given the module's `typeDecls`. */
export function leanProblems(decls: unknown, typeDecls: readonly unknown[], allowed?: readonly AllowedRead[]): UnionProblem[];

/** The ids of lsc's builtins (its `BUILTINS` table) it lowers to a pure expression whose result can't hold an argument. */
export function pureBuiltins(builtins: Record<string, unknown>): string[];

/** The union reads and bindings in a file outside the allowlist, and the Lean the pinned lsc's pipeline emits for it by file name; or why the pipeline couldn't be run. */
export function unionProbe(entry: string, dist: string, morphFile: string, file: string): Promise<{ problems: UnionProblem[]; lean: Record<string, string> } | { problem: string }>;
