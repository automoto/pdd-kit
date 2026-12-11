// What one replayed trace says, from how `pdd-kit tool tla tlc` ended its run of the trace spec: this file reads the
// command's exit and TLC's outcome line, and the proved rule in packages/core/src/backends/tla/replay-rules.ts decides
// the verdict from them.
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

/** The verdict of one trace from what `pdd-kit tool tla tlc` printed: `agrees`, `disagrees` or `error`, as replay-rules.ts's traceVerdict decides it. */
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
 * reads, {"cases", "edge_cases", "disagreements", "replayed", "examples"}, with the disagreements disagreementCount
 * gives and, as replayed, the traces TLC judged (agrees or disagrees), which the differential credits only when they
 * are every case and edge case. A run that only recorded (for coverage), or a replay that judged no trace, checked
 * nothing, so it prints a line with no cases and no disagreements, which the differential refuses as a replay's summary.
 */
export function summaryLine({ recordOnly, cases, edgeCases, recorded, verdicts, errors, examples }) {
  if (recordOnly) return JSON.stringify({ recording_only: true, recorded, errors });
  if (verdicts.length === 0) return JSON.stringify({ replayed: 0, errors });
  const replayed = verdicts.filter(verdict => verdict === "agrees" || verdict === "disagrees").length;
  return JSON.stringify({ cases, edge_cases: edgeCases, disagreements: disagreementCount(verdicts), replayed, examples });
}

/** The events a run of `script` logs on the client's side, in order: its initialize, each notification, call, answer, error and re-initialize. A cancel depends on timing, so it isn't counted. */
function clientEvents(script) {
  const events = [{ k: "init", roots: script.roots }];
  let calls = 0;
  for (const step of script.steps) {
    if (step.k === "notify") events.push({ k: "notify" });
    else if (step.k === "call") events.push({ k: "call", c: `c${++calls}`, valid: step.valid, t: step.t, pk: step.pk ?? (step.t === "out" ? "outside" : "inside") });
    else if (step.k === "error") events.push({ k: "error", r: step.r });
    else if (step.k === "answer") events.push({ k: "answer", r: step.r, folders: step.folders });
    else if (step.k === "reinit") events.push({ k: "init", roots: step.roots });
  }
  return events;
}

const clientKinds = new Set(["init", "notify", "call", "error", "answer"]);

/**
 * Why `saved`, a run PDD_RECORDED holds for `script`, can't be replayed, or "" when it has the shape of a whole run of
 * that scenario: the server exited 0, every event is one TraceMcpRoots.tla reads, the client's events match the
 * scenario's sequence field by field, and it has the close and ends with the end a finished recording logs. An empty or
 * partial log, or another scenario's, is refused rather than judged. This checks the sequence and its end markers; it
 * doesn't establish that the file came from a recording.
 */
export function savedRunProblem(saved, script) {
  if (saved === null || typeof saved !== "object" || !Array.isArray(saved.log)) return "it holds no log of events";
  if (saved.code !== 0) return "its server didn't exit 0";
  if (!saved.log.every(wellFormedEvent)) return "its log has an event TraceMcpRoots.tla can't read";
  if (!Number.isSafeInteger(saved.calls) || saved.calls < 0 || !Number.isSafeInteger(saved.requests) || saved.requests < -1) return "it doesn't count its calls and requests";
  const log = saved.log;
  // A finished recording logs the client's close, then whatever the server still answered, then the end.
  const ends = log.at(-1)?.k === "end" && log.slice(0, -1).some(event => event?.k === "close");
  if (!ends) return "its log doesn't end with the close and the end a finished recording logs";
  // Events compare by their kind's fields, as tlaEvent writes them, never by the order of an object's members.
  const logged = log.filter(event => clientKinds.has(event.k)).map(tlaEvent);
  const expected = clientEvents(script).map(event => (wellFormedEvent(event) ? tlaEvent(event) : JSON.stringify(event)));
  if (logged.length !== expected.length || logged.some((event, at) => event !== expected[at])) return "its log doesn't have the client's events this scenario gives";
  return "";
}

/** The settings that can't go together: a recording-only run records afresh, so it can't take saved runs too. "" when they can. */
export function settingsProblem({ recordOnly, recorded }) {
  return recordOnly && recorded !== undefined ? "PDD_RECORD_ONLY records afresh and PDD_RECORDED replays saved runs, so they can't be set together" : "";
}

/** How a call's path resolves, as McpRoots' PathKinds names it. */
export const pathKinds = ["inside", "missingInside", "outside", "missingUnderOutsideLink", "danglingToOutside", "danglingToInside", "loop"];
const isOneOf = values => value => values.includes(value);
const isBoolean = value => typeof value === "boolean";
const isCount = value => Number.isSafeInteger(value) && value >= 1;
const isCall = value => typeof value === "string" && /^c[1-9][0-9]{0,8}$/.test(value);
/** Whether `object`'s own keys are exactly `keys`. */
const hasKeys = (object, keys) => Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key));

/** Each event's fields, and whether a value is one TraceMcpRoots.tla knows, by its kind. */
const schema = {
  init: { roots: isBoolean },
  notify: {},
  call: { c: isCall, valid: isBoolean, t: isOneOf(["f1", "f2", "out"]), pk: isOneOf(pathKinds) },
  cancel: { c: isCall },
  answer: { r: isCount, folders: value => Array.isArray(value) && value.every(isOneOf(["f1", "f2"])) && new Set(value).size === value.length },
  error: { r: isCount },
  request: { r: isCount },
  response: { c: isCall, kind: isOneOf(["ok", "invalid", "noFolder", "outside", "error"]) },
  close: {},
  end: {},
};

/** Whether `event` is a log event of the shape TraceMcpRoots.tla reads: a known kind, exactly its fields, and a value it knows in each. */
export function wellFormedEvent(event) {
  if (event === null || typeof event !== "object" || Array.isArray(event) || !Object.hasOwn(schema, event.k)) return false;
  const fields = schema[event.k];
  return hasKeys(event, ["k", ...Object.keys(fields)]) && Object.entries(fields).every(([name, known]) => known(event[name]));
}

/**
 * A well-formed event as a TLA+ record, written from its kind's known fields only: each value is a boolean, a whole
 * number, one of a fixed few strings, or a set of them, so JSON's quoting is TLA+'s.
 */
export function tlaEvent(event) {
  const field = name => {
    const value = event[name];
    if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
    if (typeof value === "number") return String(value);
    if (Array.isArray(value)) return `{${value.map(item => JSON.stringify(item)).join(", ")}}`;
    return JSON.stringify(value);
  };
  return `[${["k", ...Object.keys(schema[event.k])].map(name => `${name} |-> ${name === "k" ? JSON.stringify(event.k) : field(name)}`).join(", ")}]`;
}
