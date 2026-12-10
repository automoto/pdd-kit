/** The trace spec's invariant that the trace is unfinished. */
export const traceEnd: string;
/** The outcome `pdd-kit tool tla tlc` printed as its first line, and the invariant a counterexample names. */
export function tlcResult(stdout: string): { kind: string; violated: string };
/** The verdict of one trace, as replay-rules.ts's traceVerdict decides it. */
export function verdictOf(stdout: string): string;
/** The verdict of one trace from a whole run of `pdd-kit tool tla tlc`, with why an error is one. */
export function runVerdict(run: { stdout: string; stderr: string; code: number | null; signal: string | null }): { verdict: string; detail: string };
/** A whole-number setting from the environment, or undefined when it isn't one of at least `least`. */
export function wholeSetting(text: string | undefined, fallback: number, least: number): number | undefined;
/** The verdicts of a replay of `planned` traces, with an error for each planned trace that gave none. */
export function plannedVerdicts(verdicts: string[], planned: number): string[];
/** The harness's exit status. */
export function exitCodeOf(run: { recordOnly: boolean; verdicts: string[]; errors: number }): number;
/** The harness's last line: a replay's summary, or a recording-only line the differential refuses. */
export function summaryLine(run: { recordOnly: boolean; cases: number; edgeCases: number; recorded: number; verdicts: string[]; errors: number; examples: unknown[] }): string;
/** Why a saved run can't be replayed for `script`, or "" when it is a whole run of that scenario. */
export function savedRunProblem(saved: unknown, script: { roots: unknown; steps: { k: string; [field: string]: unknown }[] }): string;
/** Why the harness's settings can't go together, or "". */
export function settingsProblem(settings: { recordOnly: boolean; recorded: string | undefined }): string;
/** How a call's path resolves, as McpRoots' PathKinds names it. */
export const pathKinds: string[];
/** Whether `event` is a log event of the shape TraceMcpRoots.tla reads. */
export function wellFormedEvent(event: unknown): boolean;
/** A well-formed event as a TLA+ record, from its kind's known fields only. */
export function tlaEvent(event: { k: string; [field: string]: unknown }): string;
