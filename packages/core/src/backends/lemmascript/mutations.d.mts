/** Types for mutations.mjs, which mutations.ts runs and its tests import. */

/** Each rule a change or call can break. */
export type MutationRule = "changes" | "after-share" | "result-used" | "while-walked" | "unread-callee" | "unread-callback";

/** One change lsc's Lean doesn't follow, or one call the check can't read. */
export interface MutationProblem {
  line: number;
  /** The function it is in, as the file names it. */
  function: string;
  rule: MutationRule;
  /** For a change: the name changed, and what it is (a parameter, `this`, another name, or something a name holds). */
  name?: string;
  kind?: "parameter" | "this" | "other" | "held";
  /** The change or call, as written. */
  detail: string;
  /** The use that shares or walks the name before a change, or the function a call is handed. */
  by?: { text: string; line: number };
  /** For a call pdd-kit can't read: the file outside the unit's its callee is declared in, which the unit must take in. */
  from?: string;
  /** For a call pdd-kit can't read: whether an `//@ extern` line of the file names its callee. */
  extern?: true;
}

export const mutators: readonly string[];
export const nonAliasing: readonly string[];
export const sharing: readonly string[];

/** A function `lsc extract` reports: its name, and the line it starts on. */
export interface ExtractedFunction {
  name: string;
  line: number;
}

/** The changes and calls in `source`, read with `ts`, the TypeScript compiler API lsc carries, and `program`'s checker; `files` the unit's files by the program's names, `extracted` the functions lsc extracts from each, `externs` the names its `//@ extern` lines name. */
export function mutationProblems(ts: unknown, program: unknown, source: unknown, files: ReadonlySet<string>, extracted?: ReadonlyMap<string, readonly ExtractedFunction[]>, externs?: ReadonlySet<string>): MutationProblem[];
