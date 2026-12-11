import { readTlcConfig, tlcConfigGaps } from "./config.ts";
import { isCompletionLine, isDepthFirstLine, isErrorLine, isSimulationLine, isSymmetryLivenessWarning, isTraceHeader, tlcVerdict, uncheckedReasons as uncheckedReasonCodes, type TlcSeen } from "./tlc-outcome-rules.ts";
import { printedText } from "../../workflows/lib/printed-path.ts";

/** One state of a TLC trace: its number, the action that reached it (`Initial predicate` for the first) with where TLC says that action is, and each variable's value as TLC printed it. */
export interface TlcStep {
  index: number;
  action: string;
  location?: string;
  variables: Record<string, string>;
}

/** How a liveness counterexample ends: the behavior stutters forever in its last state, or loops back to an earlier state by an action. */
export type TlcLoop = { kind: "stuttering" } | { kind: "back-to"; state: number; action: string; location?: string };

/**
 * What one TLC run found. `pass` only when TLC explored every reachable state of the model it was given and found no
 * error; `counterexample` when it found a violation, with the trace as steps; `unchecked` when it stopped before
 * exploring them all (a bound, a stop, simulation, a timeout) or checked a property in a way that may miss a violation;
 * `error` when it couldn't check at all (a parse error, a bad configuration, an evaluation error). Only a pass is a
 * checked property, and it holds only for the constants and constraints of its configuration.
 */
export type TlcOutcome =
  | { kind: "pass"; generated: number; distinct: number; depth?: number }
  | { kind: "counterexample"; violation: string; steps: TlcStep[]; loop?: TlcLoop }
  | { kind: "unchecked"; reasons: string[] }
  | { kind: "error"; message: string; steps: TlcStep[] };

const finalStatistics = /^(\d+) states generated, (\d+) distinct states found, (\d+) states left on queue\.$/;
const lastStatistics = (lines: readonly string[]) => lines.map(line => finalStatistics.exec(line)).filter(match => match !== null).at(-1);
const initialViolation = /^Error: Invariant (.+) is violated by the initial state:$/;
const violations: readonly [RegExp, (match: RegExpExecArray) => string][] = [
  [initialViolation, match => `invariant ${match[1]} is violated by an initial state`],
  [/^Error: Invariant (.+) is violated\.$/, match => `invariant ${match[1]} is violated`],
  [/^Error: Action property (.+) is violated\.$/, match => `action property ${match[1]} is violated`],
  [/^Error: Temporal properties were violated\.$/, () => "temporal properties are violated"],
  [/^Error: Deadlock reached\.$/, () => "a deadlock is reached"],
];
const stateHeader = /^State (\d+): (.*)$/;
const backTo = /^Back to state (\d+): (.*)$/;

/** An action as TLC names it in a trace, `<Next line 6, col 9 to line 6, col 29 of module Counter>`, split into its name and where it is. */
function actionOf(text: string): { action: string; location?: string } {
  const inner = text.trim().replace(/^<(.*)>$/, "$1");
  const at = /^(.*?) (line \d+, col \d+ to line \d+, col \d+ of module \S+)$/.exec(inner);
  return at === null ? { action: inner } : { action: at[1]!, location: at[2]! };
}

/** The variables of one state's block: `x = 0` alone, or one `/\ x = 0` line per variable, a long value carrying on over the lines after it. */
function variablesOf(lines: readonly string[]): Record<string, string> {
  const variables: Record<string, string> = {};
  let current: string | undefined;
  for (const line of lines) {
    const assignment = /^(?:\/\\ )?([A-Za-z_][A-Za-z0-9_]*) = (.*)$/.exec(line);
    if (assignment !== null && (line.startsWith("/\\ ") || current === undefined)) {
      current = assignment[1]!;
      variables[current] = assignment[2]!;
    } else if (current !== undefined) {
      variables[current] = `${variables[current]}\n${line}`;
    }
  }
  return variables;
}

/** The state TLC printed right after saying an initial state violates an invariant, which it gives with no `State 1:` header. */
function initialStateOf(lines: readonly string[], start: number): TlcStep[] {
  const block: string[] = [];
  for (let index = start + 1; index < lines.length && lines[index] !== ""; index++) block.push(lines[index]!);
  return [{ index: 1, action: "Initial predicate", variables: variablesOf(block) }];
}

/** The trace TLC printed after one of its trace headers: each state with its action and variables, and the loop a liveness counterexample ends in. */
function traceOf(lines: readonly string[]): { steps: TlcStep[]; loop?: TlcLoop } {
  const initial = lines.findIndex(line => initialViolation.test(line));
  if (initial !== -1) return { steps: initialStateOf(lines, initial) };
  const start = lines.findIndex(isTraceHeader);
  if (start === -1) return { steps: [] };
  const steps: TlcStep[] = [];
  let loop: TlcLoop | undefined;
  let index = start + 1;
  while (index < lines.length) {
    const line = lines[index]!;
    const state = stateHeader.exec(line);
    const back = backTo.exec(line);
    if (back !== null) {
      loop = { kind: "back-to", state: Number(back[1]), ...actionOf(back[2]!) };
      break;
    }
    if (state === null) {
      if (line === "" || steps.length === 0) {
        index++;
        continue;
      }
      break;
    }
    if (state[2]!.trim() === "Stuttering") {
      loop = { kind: "stuttering" };
      break;
    }
    const block: string[] = [];
    index++;
    while (index < lines.length && lines[index] !== "" && !stateHeader.test(lines[index]!) && !backTo.test(lines[index]!)) block.push(lines[index++]!);
    steps.push({ index: Number(state[1]), ...actionOf(state[2]!), variables: variablesOf(block) });
  }
  return loop === undefined ? { steps } : { steps, loop };
}

/** What TLC said went wrong: each `Error:` line that isn't a trace header, and the lines of a parser's `*** Errors` block. */
function errorMessage(lines: readonly string[]): string {
  const message: string[] = [];
  lines.forEach((line, index) => {
    if (isErrorLine(line)) message.push(line.slice("Error: ".length));
    if (/^\*\*\* Errors: \d+$/.test(line)) {
      for (let next = index + 1; next < lines.length && !lines[next]!.startsWith("Starting..."); next++) if (lines[next]!.trim()) message.push(lines[next]!.trim());
    }
  });
  return message.join("\n");
}

export interface TlcRunFacts {
  /** TLC's exit code; null when it was killed. */
  exitCode?: number | null;
  /** Whether a timeout stopped it. */
  timedOut?: boolean;
  /** The configuration it checked, so a configuration that checks nothing, or checks liveness under symmetry, is not taken for a pass. */
  config?: string;
  /** The options TLC ran with, such as `-deadlock`, which turns deadlock checking off whatever the configuration says. */
  options?: readonly string[];
}

const symmetryLiveness = "the temporal properties were checked under symmetry, where TLC may miss a liveness violation: check them in a configuration without SYMMETRY";
const checksNothing = "the configuration names no invariant and no property and deadlock checking is off, so TLC checked nothing";

const errorsBlock = (line: string) => /^\*\*\* Errors: \d+$/.test(line);

/** What the TLC rule reads of a run: what it printed, how it ended, and what its configuration checks. */
function seenOf(lines: readonly string[], facts: TlcRunFacts): TlcSeen {
  const statistics = lastStatistics(lines);
  const config = facts.config === undefined ? undefined : readTlcConfig(facts.config);
  const gaps = config === undefined ? [] : tlcConfigGaps({ ...config, checkDeadlock: config.checkDeadlock && !facts.options?.includes("-deadlock") });
  return {
    violation: violations.some(([pattern]) => lines.some(line => pattern.test(line))),
    error: lines.some(isErrorLine) || lines.some(errorsBlock),
    completed: lines.some(isCompletionLine),
    counted: statistics !== undefined,
    leftOnQueue: statistics === undefined ? 0 : Number(statistics[3]),
    simulation: lines.some(isSimulationLine),
    depthFirst: lines.some(isDepthFirstLine),
    timedOut: facts.timedOut === true,
    livenessUnderSymmetry: gaps.includes("liveness-under-symmetry") || lines.some(isSymmetryLivenessWarning),
    checksNothing: gaps.includes("checks-nothing"),
    failedExit: facts.exitCode !== undefined && facts.exitCode !== 0,
  };
}

/** Why a run that found no error still leaves its properties unchecked: TLC stopped before exploring every state, or checked in a way that may miss a violation. */
function uncheckedReasons(seen: TlcSeen, facts: TlcRunFacts): string[] {
  const said: Record<string, string> = {
    "timeout": "a timeout stopped TLC before it finished",
    "simulation": "TLC ran in simulation mode, which samples behaviors up to a depth and never explores the whole state space",
    "depth-first": "TLC ran an iterative-deepening search, which stops at its depth bound",
    "not-completed": "TLC never printed \"Model checking completed. No error has been found.\", so it stopped before it explored every reachable state",
    "not-counted": "TLC printed no final count of the states it generated, found and left on its queue, so nothing shows it explored every reachable state",
    "left-on-queue": `TLC stopped with ${seen.leftOnQueue} states left on its queue, so those states and every state after them were never explored`,
    "liveness-under-symmetry": symmetryLiveness,
    "checks-nothing": checksNothing,
    "failed-exit": `TLC exited ${facts.exitCode ?? "by signal"} without naming a violation or an error`,
  };
  return uncheckedReasonCodes(seen).map(code => said[code]!);
}

/**
 * What a TLC run found, from what it printed. A violation TLC names is a counterexample with its trace; any other
 * `Error:` is an error; a run that names neither is a pass only when TLC says it completed with no state left on its
 * queue and printed its final count of states, ran neither simulation nor a depth-bounded search, and didn't check
 * liveness under symmetry; when the configuration is given, its own reading (not TLC's warnings, which `-nowarning`
 * silences) decides whether it checks liveness under symmetry or checks nothing at all. Everything else is unchecked, never a pass.
 */
export function parseTlcOutput(output: string, facts: TlcRunFacts = {}): TlcOutcome {
  const lines = output.split(/\r?\n/).map(line => line.trimEnd());
  const seen = seenOf(lines, facts);
  const verdict = tlcVerdict(seen);
  if (verdict === "counterexample") {
    for (const [pattern, name] of violations) {
      const match = lines.map(line => pattern.exec(line)).find(found => found !== null);
      if (match) return { kind: "counterexample", violation: name(match), ...traceOf(lines) };
    }
  }
  if (verdict === "error") return { kind: "error", message: errorMessage(lines), steps: traceOf(lines).steps };
  const statistics = lastStatistics(lines);
  if (verdict !== "pass" || statistics === undefined) return { kind: "unchecked", reasons: uncheckedReasons(seen, facts) };
  const depth = lines.map(line => /^The depth of the complete state graph search is (\d+)\.$/.exec(line)).filter(match => match !== null).at(-1);
  return { kind: "pass", generated: Number(statistics[1]), distinct: Number(statistics[2]), ...depth ? { depth: Number(depth[1]) } : {} };
}

// Each name, value, action and place is TLC's text, which a person reads, so each control in it is written as \u{…}.
const stepLine = (step: TlcStep) => {
  const values = Object.entries(step.variables).map(([name, value]) => `${printedText(name)} = ${printedText(value.replace(/\s*\n\s*/g, " "))}`).join(", ");
  return `  ${step.index}. ${printedText(step.action)}${step.location ? ` (${printedText(step.location)})` : ""}: ${values}`;
};

/** A TLC outcome as lines for a person or an agent to read: the verdict word first, then its states, its trace or its reasons. */
export function describeTlcOutcome(outcome: TlcOutcome): string {
  switch (outcome.kind) {
    case "pass":
      return `PASS: TLC explored all ${outcome.distinct} distinct reachable states (${outcome.generated} generated${outcome.depth === undefined ? "" : `, depth ${outcome.depth}`}) and found no violation. This holds for the configuration's constants and constraints only.`;
    case "counterexample": {
      const loop = outcome.loop === undefined ? [] : outcome.loop.kind === "stuttering" ? ["  then it stutters forever"] : [`  then ${printedText(outcome.loop.action)} goes back to state ${outcome.loop.state}, forever`];
      return [`COUNTEREXAMPLE: ${printedText(outcome.violation)}, by this trace:`, ...outcome.steps.map(stepLine), ...loop].join("\n");
    }
    case "unchecked":
      return ["UNCHECKED, never proved:", ...outcome.reasons.map(reason => `  - ${reason}`)].join("\n");
    case "error":
      return [`ERROR: TLC couldn't check this: ${printedText(outcome.message) || "no message"}`, ...outcome.steps.length ? ["  The trace up to the error:", ...outcome.steps.map(stepLine)] : []].join("\n");
  }
}
