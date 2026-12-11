// What one replayed trace says, from how `pdd-kit tool tla tlc` ended its run of TraceSetupProtocol's trace spec, and
// what a replay of many says: this file reads the command's exit and TLC's outcome line, and the proved rules in
// packages/core/src/backends/tla/replay-rules.ts decide the verdict and count the disagreements.
import { disagreementCount, traceVerdict } from "../../../../packages/core/src/backends/tla/replay-rules.ts";

/** The trace spec's invariant that the trace is unfinished: TLC reporting it violated means the model took every step. */
export const traceEnd = "TraceUnfinished";

/**
 * The outcome `pdd-kit tool tla tlc` printed as the first line of its standard output (PASS, COUNTEREXAMPLE, UNCHECKED
 * or ERROR), and the invariant a counterexample names. A first line that is none of these is an error: the command
 * prints its outcome first, so anything else means it didn't judge the run.
 */
export function tlcResult(stdout) {
  const line = stdout.split("\n", 1)[0] ?? "";
  const kind = line.startsWith("PASS:") ? "pass" : line.startsWith("COUNTEREXAMPLE:") ? "counterexample" : line.startsWith("UNCHECKED,") ? "unchecked" : "error";
  const violated = kind === "counterexample" ? /^COUNTEREXAMPLE: invariant (\S+) is violated\b/.exec(line)?.[1] ?? "" : "";
  return { kind, violated };
}

const firstLines = text => text.trim().split("\n").slice(0, 3).join(" ");

/** Whether `line` is an outcome `pdd-kit tool tla tlc` prints first: one that starts with PASS:, COUNTEREXAMPLE:, UNCHECKED or ERROR. */
const isOutcome = line => /^(PASS:|COUNTEREXAMPLE:|UNCHECKED|ERROR)/.test(line);

/**
 * The verdict of one trace from a whole run of `pdd-kit tool tla tlc`: `agrees`, `disagrees` or `error`, as
 * replay-rules.ts's traceVerdict decides it. A run that exited 0 or 1 is judged by the outcome on its first line, since
 * #597's wrapper exits 1 for a counterexample; any other exit, a signal or a first line that isn't an outcome judged
 * nothing. Standard error is diagnostics, never the outcome. `detail` says why an error is one.
 */
export function runVerdict({ stdout, stderr, code, signal }) {
  if (signal) return { verdict: "error", detail: `pdd-kit tool tla tlc was stopped by ${signal}: ${firstLines(stderr || stdout)}` };
  if (code !== 0 && code !== 1) return { verdict: "error", detail: `pdd-kit tool tla tlc exited ${code}: ${firstLines(stderr || stdout)}` };
  if (!isOutcome(stdout.split("\n", 1)[0] ?? "")) return { verdict: "error", detail: `pdd-kit tool tla tlc printed no outcome first: ${firstLines(stdout) || firstLines(stderr) || "no output"}` };
  const { kind, violated } = tlcResult(stdout);
  const verdict = traceVerdict(kind, violated, traceEnd);
  return verdict === "error" ? { verdict, detail: firstLines(stdout) || firstLines(stderr) || "no output" } : { verdict, detail: "" };
}

/**
 * The replay's disagreements, as replay-rules.ts's disagreementCount counts them: every planned trace that didn't
 * agree, so one that disagreed, ended in an error or never ran (no verdict in `verdicts`).
 */
export function disagreementsOf(planned, verdicts) {
  return disagreementCount(planned.map(name => verdicts.get(name) ?? "error"));
}
