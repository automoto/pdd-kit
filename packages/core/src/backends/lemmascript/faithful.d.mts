/** Types for faithful.mjs, which faithful.ts runs and its tests import. */

/** One entry of faithful-subset.json: the syntax kinds it admits, under the rule in faithful.mjs with its id. */
export interface FaithfulEntry {
  readonly id: string;
  readonly kinds: readonly string[];
  /** What it admits, in words. */
  readonly construct: string;
  /** The differential test family that backs it. */
  readonly family: string;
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

/** The version and commit of an lsc release. */
export interface LscRelease {
  readonly version: string;
  readonly commit: string;
}

/** The nodes of `source` that no entry of `subset` admits, read with `ts`, the TypeScript compiler API lsc carries, and `program`'s checker; every node, when `pin` isn't the lsc `subset` was checked at. */
export function faithfulProblems(ts: unknown, program: unknown, source: unknown, subset: FaithfulSubset, pin: LscRelease): FaithfulProblem[];
