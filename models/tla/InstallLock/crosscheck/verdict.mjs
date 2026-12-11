// The replay's two judgements, apart from its runs so tests/install-lock-replay.test.ts can pin them: the verdict a run
// of TLC's wrapper gives a trace, and how an install's process ended.

/**
 * The verdict on a trace from a run of `pdd-kit tool tla tlc` on its MCTrace: "agrees" when the wrapper exited 0 and the
 * first line it printed is a counterexample to TraceUnfinished, a behavior of the model that does the whole log;
 * "disagrees" when it exited 0 and that line is PASS; and otherwise "error: ...", no verdict. Its stderr is never read
 * for a verdict.
 */
export function traceVerdict({ code, signal, stdout, stderr }) {
  const first = stdout.split("\n")[0];
  if (code !== 0 || signal !== null) return `error: TLC's wrapper exited ${code ?? signal}: ${first} ${stderr.split("\n").slice(0, 2).join(" ")}`.trimEnd();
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
