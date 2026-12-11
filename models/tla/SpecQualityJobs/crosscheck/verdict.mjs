// What one replayed trace of SpecQualityJobs says, and the checks around it: the harness reads `pdd-kit tool tla tlc`'s
// exit and the outcome line TLC's run of the trace spec printed, and the proved rules in
// packages/core/src/backends/tla/replay-rules.ts decide each trace's verdict and count the ones that didn't agree. It
// also checks the harness's settings, each saved run's shape, and the summary the differential reads.
import { workerCount } from "../../../../packages/core/src/backends/mutate-job-rules.ts";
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

/** The verdict of one trace from what `pdd-kit tool tla tlc` printed on its standard output. */
export function verdictOf(stdout) {
  const { kind, violated } = tlcResult(stdout);
  return traceVerdict(kind, violated, traceEnd);
}

const firstLines = text => text.trim().split("\n").slice(0, 3).join(" ");

/**
 * The verdict of one trace from a whole run of `pdd-kit tool tla tlc`, as `verdictOf` reads its standard output. A run
 * that exited 0 or 1 is judged by the outcome on its first line, since #597's wrapper exits 1 for a counterexample; any
 * other exit, a signal or a first line that isn't an outcome judged nothing. Its standard error is diagnostics, never the
 * outcome. `detail` says why an error is one.
 */
export function runVerdict({ stdout, stderr, code, signal }) {
  if (signal) return { verdict: "error", detail: `pdd-kit tool tla tlc was stopped by ${signal}: ${firstLines(stderr || stdout)}` };
  if (code !== 0 && code !== 1) return { verdict: "error", detail: `pdd-kit tool tla tlc exited ${code}: ${firstLines(stderr || stdout)}` };
  if (!isOutcome(stdout)) return { verdict: "error", detail: `pdd-kit tool tla tlc printed no outcome first: ${firstLines(stdout) || firstLines(stderr) || "no output"}` };
  const verdict = verdictOf(stdout);
  return verdict === "error" ? { verdict, detail: firstLines(stdout) || firstLines(stderr) || "no output" } : { verdict, detail: "" };
}

/** Whether the first line of what `pdd-kit tool tla tlc` printed is an outcome: PASS, COUNTEREXAMPLE, UNCHECKED or ERROR. */
const isOutcome = stdout => /^(?:PASS:|COUNTEREXAMPLE:|UNCHECKED|ERROR)/.test(stdout.split("\n", 1)[0] ?? "");

/**
 * A whole-number setting from the environment: `fallback` when it is unset or empty, else its decimal digits read as a
 * safe integer of at least `least`, and undefined when it is anything else, which the harness refuses before it runs.
 */
export function wholeSetting(text, fallback, least) {
  if (text === undefined || text === "") return fallback;
  if (!/^[0-9]+$/.test(text)) return undefined;
  const value = Number(text);
  return Number.isSafeInteger(value) && value >= least ? value : undefined;
}

/** Why the harness's settings can't run together, or "": a recording-only run records afresh, and a saved file replays old runs. */
export function settingsProblem({ recordOnly, recorded }) {
  return recordOnly && recorded !== undefined ? "PDD_RECORD_ONLY records afresh and PDD_RECORDED replays saved runs, so they can't be set together" : "";
}

/** The verdicts of a replay of `planned` traces: those given, then an error for each planned trace that gave none, so a trace that never ran is never counted as checked. */
export function plannedVerdicts(verdicts, planned) {
  return [...verdicts, ...Array.from({ length: Math.max(0, planned - verdicts.length) }, () => "error")];
}

/**
 * The harness's exit status: 1 when any trace ended in an error, or a replay judged no trace at all, which the replay
 * can't vouch for; else 0. A disagreement is a result the summary reports, not a failure of the run.
 */
export function exitCodeOf({ recordOnly, verdicts, errors }) {
  return errors > 0 || (!recordOnly && verdicts.length === 0) ? 1 : 0;
}

/**
 * The harness's last line. A replay that judged at least one trace prints the summary `pdd-kit tool tla differential`
 * reads, {"cases", "edge_cases", "disagreements", "replayed", "examples"}, with the disagreements disagreementCount gives
 * and, as replayed, the traces TLC judged (agrees or disagrees), which the differential credits only when they are every
 * case and edge case. A run that only recorded (for coverage), or a replay that judged no trace, checked nothing, so it
 * prints a line with no cases and no disagreements, which the differential refuses as a replay's summary.
 */
export function summaryLine({ recordOnly, cases, edgeCases, recorded, verdicts, errors, examples }) {
  if (recordOnly) return JSON.stringify({ recording_only: true, recorded, errors });
  if (verdicts.length === 0) return JSON.stringify({ replayed: 0, errors });
  const replayed = verdicts.filter(verdict => verdict === "agrees" || verdict === "disagrees").length;
  return JSON.stringify({ cases, edge_cases: edgeCases, disagreements: disagreementCount(verdicts), replayed, examples });
}

const outcomes = ["killed", "survived", "unviable", "timeout", "error"];
const settled = ["killed", "survived", "unviable"];
const reasons = ["none", "survivor", "budget", "sample"];
const isWhole = (value, least) => Number.isSafeInteger(value) && value >= least;
const isBoolean = value => typeof value === "boolean";
/** Whether `object`'s own keys are exactly `keys`. */
const hasKeys = (object, keys) => object !== null && typeof object === "object" && Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key));

/** Each log entry's fields, and whether a value is one TraceSpecQualityJobs.tla reads, by its kind. */
const schema = {
  start: { w: value => isWhole(value, 1), p: value => isWhole(value, 0), late: isBoolean },
  rerun: { w: value => isWhole(value, 1), p: value => isWhole(value, 0), late: isBoolean },
  cancel: { late: isBoolean },
  report: {
    positions: value => Array.isArray(value) && value.every(position => isWhole(position, 0)),
    outcomes: value => Array.isArray(value) && value.every(outcome => outcomes.includes(outcome)),
    stopped: value => reasons.includes(value),
    jobs: value => isWhole(value, 1),
    late: isBoolean,
  },
  failed: { late: isBoolean },
};

/** Whether `entry` is a log entry of a kind TraceSpecQualityJobs.tla reads, with exactly that kind's fields, each of the right type. */
export function wellFormedEntry(entry) {
  if (entry === null || typeof entry !== "object" || typeof entry.k !== "string" || !Object.hasOwn(schema, entry.k)) return false;
  const fields = schema[entry.k];
  return hasKeys(entry, ["k", ...Object.keys(fields)]) && Object.entries(fields).every(([key, ok]) => ok(entry[key]));
}

/** An entry as a TLA+ record, each of its kind's fields written explicitly: only from a well-formed entry. */
export function tlaEntry(entry) {
  if (!wellFormedEntry(entry)) throw new Error(`a log entry TraceSpecQualityJobs.tla can't read: ${JSON.stringify(entry)}`);
  const value = field => {
    const v = entry[field];
    if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
    if (typeof v === "number") return String(v);
    if (typeof v === "string") return JSON.stringify(v);
    return `<<${v.map(item => (typeof item === "number" ? String(item) : JSON.stringify(item))).join(", ")}>>`;
  };
  return `[${["k", ...Object.keys(schema[entry.k])].map(field => `${field} |-> ${field === "k" ? JSON.stringify(entry.k) : value(field)}`).join(", ")}]`;
}

/**
 * Why a saved recording can't be replayed for a script, or "": it must hold a log of well-formed entries that ends with
 * the run's report or its failure after SIGINT, and the constants of a run of that script, `expected`: its tried and
 * planned mutants, whether it iterates or has a budget, outcomes reused from the cache only in an iteration run, each
 * for its own position, and the workers workerCount gives for the script's jobs and those reused outcomes.
 */
export function savedRunProblem(saved, expected) {
  if (!hasKeys(saved, ["constants", "log"]) || !Array.isArray(saved.log)) return "it holds no log of entries";
  if (!saved.log.every(wellFormedEntry)) return "its log has an entry TraceSpecQualityJobs.tla can't read";
  const last = saved.log.at(-1);
  if (last === undefined || (last.k !== "report" && last.k !== "failed") || saved.log.slice(0, -1).some(entry => entry.k === "report" || entry.k === "failed")) {
    return "its log doesn't end with the run's report or its failure, once";
  }
  const c = saved.constants;
  if (!hasKeys(c, ["W", "N", "Planned", "Iterating", "Budgeted", "Cached"]) || !isWhole(c.W, 1) || !isWhole(c.N, 0) || !isWhole(c.Planned, c.N) || !isBoolean(c.Iterating) || !isBoolean(c.Budgeted)
      || !Array.isArray(c.Cached) || !c.Cached.every(each => hasKeys(each, ["position", "outcome"]) && isWhole(each.position, 0) && each.position < c.N && settled.includes(each.outcome))) {
    return "its constants aren't a run's";
  }
  for (const key of ["N", "Planned", "Iterating", "Budgeted"]) if (c[key] !== expected[key]) return `its ${key} isn't the script's`;
  if (!c.Iterating && c.Cached.length > 0) return "it reuses cached outcomes in a full run, which never reads the cache";
  if (new Set(c.Cached.map(each => each.position)).size !== c.Cached.length) return "it reuses two cached outcomes for one position";
  if (c.W !== workerCount(expected.jobs, c.N, c.Cached.length)) return "its workers aren't the ones the script's jobs and its cached outcomes give";
  return "";
}
