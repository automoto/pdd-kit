/** Types for faithful.mjs, which faithful.ts runs and its tests import. */

/** One entry of faithful-subset.json: the syntax kinds it admits, under the rule in faithful.mjs with its id. */
export interface FaithfulEntry {
  readonly id: string;
  readonly kinds: readonly string[];
  /** What it admits, in words. */
  readonly construct: string;
  /** The differential test family that backs it. */
  readonly family: string;
  /** Whether it admits a node of lsc's typed IR of a `//@` clause, by the IR's kinds, rather than a TypeScript node. */
  readonly clause?: boolean;
  /** The lsc commit the family was run at. */
  readonly checkedAt: string;
}

/** faithful-subset.json: the lsc it was checked at, the value domain its promise holds on, and its entries. */
export interface FaithfulSubset {
  readonly lsc: { readonly version: string; readonly commit: string };
  readonly domain: string;
  /** The fewest cases a family runs for each entry it backs. */
  readonly minimumCases: number;
  readonly entries: readonly FaithfulEntry[];
}

/** A node outside the subset: its line (none when the whole file is refused), the entry or syntax kind, and why. */
export interface FaithfulProblem {
  readonly line?: number;
  readonly construct: string;
  readonly detail: string;
}

/** A `//@` annotation a faithful verdict rests on: `requires`, `invariant`, or `ensures` with the callee whose it is, and its text. */
export interface FaithfulAnnotation {
  readonly kind: string;
  /** The annotation's text, as written after `//@ <kind>`. */
  readonly text: string;
  readonly callee?: string;
}

/** A node the subset admits only because `//@` annotations hold: its line, the entry, the annotations that together are enough, and why. */
export interface FaithfulAssumption {
  readonly line: number;
  readonly construct: string;
  readonly annotations: readonly FaithfulAnnotation[];
  readonly detail: string;
}

/** The version and commit of an lsc release. */
export interface LscRelease {
  readonly version: string;
  readonly commit: string;
}

/** The nodes of `source` that no entry of `subset` admits, read with `ts`, the TypeScript compiler API lsc carries, and `program`'s checker; every node, when `pin` isn't the lsc `subset` was checked at. */
export function faithfulProblems(ts: unknown, program: unknown, source: unknown, subset: FaithfulSubset, pin: LscRelease): FaithfulProblem[];

/** A read in a `//@` clause outside the subset: the function and the clause (`requires`, `ensures`, `invariant`, `assert`) it is in, its number among that function's clauses of its kind, the read as text, the entry, and why. None of the function's fields is there when the whole file is refused. */
export interface ClauseProblem {
  readonly function?: string;
  readonly clause?: string;
  readonly index?: number;
  readonly read?: string;
  readonly construct: string;
  readonly detail: string;
}

/** The reads in the `//@` clauses of `info`, lsc's typed IR of a file (`lsc info --typed --bodies`, parsed), that no clause entry of `subset` admits; every clause, when `pin` isn't the lsc `subset` was checked at. */
export function clauseProblems(info: unknown, subset: FaithfulSubset, pin: LscRelease): ClauseProblem[];

/** How many clauses lsc's typed IR makes of a `//@` clause's text: one per part of a `&&` chain at its top. */
export function conjunctCount(text: string): number;

/** Why lsc's typed IR (`info`) can't be read, or doesn't hold every clause lsc extract's functions (`extracted`) read; nothing when they agree. */
export function clauseEvidenceProblems(info: unknown, extracted: unknown): ClauseProblem[];

/** The nodes of `source` the subset admits only because a `//@ requires` or a callee's `//@ ensures` holds, each naming it. */
export function faithfulAssumptions(ts: unknown, program: unknown, source: unknown, subset: FaithfulSubset, pin: LscRelease): FaithfulAssumption[];
