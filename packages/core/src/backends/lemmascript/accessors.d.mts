/** Types for accessors.mjs, which accessors.ts runs and its tests import. */

/** What a refused construct is. */
export type AccessorKind = "getter" | "setter" | "auto-accessor" | "global" | "module-this" | "name" | "computed-call" | "dynamic-key" | "key-argument" | "key-function";

/**
 * Why a node stops `Math`'s results counting as numbers: it takes hold of the global object (`global-hold`), writes a
 * member of `Math` (`math-write`), uses `Math` other than to read a member by its name (`math-value`), may reach
 * `Math` as a member of another object (`math-reach`), or hands an object that may hold it to a call that can change
 * its members (`math-handed`).
 */
export type MathLoss = "global-hold" | "math-write" | "math-value" | "math-reach" | "math-handed";

/** One construct in a file that could define or redefine a property on an object. */
export interface AccessorProblem {
  line: number;
  kind: AccessorKind;
  /** The construct, as written (an accessor as `get name`). */
  text: string;
  /** For a key that would be a number but for it: the first node of the program that stops `Math`'s results counting as numbers, by file name, line and text, and why. */
  held?: { file: string; line: number; text: string; reason: MathLoss };
}

export const pureObjectCalls: readonly string[];
export const reachingGlobals: readonly string[];
export const definingNames: readonly string[];
export const numericMath: readonly string[];

/**
 * Everything in `source`, a file of `program`, which `ts`, the TypeScript compiler API lsc carries, made, that could
 * define or redefine a property on an object. `unit` is the unit's source files, whose calls, and those of the files
 * they import, decide which keys are numbers by how they are built; every own file of the program when left out.
 */
export function accessorProblems(ts: unknown, program: unknown, source: unknown, unit?: readonly unknown[]): AccessorProblem[];
