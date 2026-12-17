// The replay's two judgements, apart from its runs so tests/install-lock-replay.test.ts can pin them: the verdict a run
// of TLC's wrapper gives a trace, and how an install's process ended.

/**
 * The verdict on a trace from a run of `pdd-kit tool tla tlc` on its MCTrace: "agrees" when the first line it printed is
 * a counterexample to TraceUnfinished, a behavior of the model that does the whole log; "disagrees" when that line is
 * PASS; and otherwise "error: ...", no verdict. A run that exited 0 or 1 is judged by the outcome on its first line,
 * since #597's wrapper exits 1 for a counterexample; any other exit, a signal or a first line that isn't an outcome judged
 * nothing. Its stderr is never read for a verdict.
 */
export function traceVerdict({ code, signal, stdout, stderr }) {
  const first = stdout.split("\n")[0] ?? "";
  const lines = text => text.trim().split("\n").slice(0, 2).join(" ");
  if (signal !== null) return `error: pdd-kit tool tla tlc was stopped by ${signal}: ${first} ${lines(stderr)}`.trimEnd();
  if (code !== 0 && code !== 1) return `error: pdd-kit tool tla tlc exited ${code}: ${first} ${lines(stderr)}`.trimEnd();
  if (!/^(?:PASS:|COUNTEREXAMPLE:|UNCHECKED|ERROR)/.test(first)) return `error: pdd-kit tool tla tlc printed no outcome first: ${first || lines(stderr)}`.trimEnd();
  if (/^COUNTEREXAMPLE: invariant TraceUnfinished is violated\b/.test(first)) return "agrees";
  if (/^PASS: /.test(first)) return "disagrees";
  return `error: ${first}`;
}

/**
 * How an install's process ended: "killed" when the replay killed it and SIGKILL ended it; "returned" when it exited 0
 * having printed that it returned the tool; "stopped" when it exited 0 having printed that it stopped, and it had a time
 * limit; and otherwise undefined, an install that failed.
 */
export function installOutcome({ sentKill, timed, code, signal, out }) {
  if (signal !== null) return sentKill && signal === "SIGKILL" ? "killed" : undefined;
  if (code !== 0) return undefined;
  if (out === "returned") return "returned";
  if (out === "stopped" && timed) return "stopped";
  return undefined;
}
