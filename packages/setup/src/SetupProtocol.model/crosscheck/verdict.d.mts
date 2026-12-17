/** The trace spec's invariant that the trace is unfinished. */
export const traceEnd: string;
/** The outcome `pdd-kit tool tla tlc` printed as its first line, and the invariant a counterexample names. */
export function tlcResult(stdout: string): { kind: string; violated: string };
/** The verdict of one trace from a whole run of `pdd-kit tool tla tlc`, with why an error is one. */
export function runVerdict(run: { stdout: string; stderr: string; code: number | null; signal: string | null }): { verdict: string; detail: string };
/** The replay's disagreements: every planned trace that didn't agree, one with no verdict included. */
export function disagreementsOf(planned: string[], verdicts: Map<string, string>): number;
